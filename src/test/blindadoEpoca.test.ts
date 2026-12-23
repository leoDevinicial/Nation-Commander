import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { contactsFor, VEHICLE_PROFILES, vehicleClass } from '../game/render/vehicleMotion.ts';

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;
const boxOf = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

describe('Delaunay-Belleville (Primeira Grande Guerra)', () => {
  it('é o mesmo carro para todos os países da época, e o blindado do jogo normal não muda', () => {
    const normal = unitModelKey('apc', 1);
    setEpochArmies(['BRA', 'W1-DEU', 'W1-GBR']);
    expect(unitModelKey('apc', 1, 0)).toBe(normal);
    expect(unitModelKey('apc', 1, 1)).toBe('apc~w1');
    expect(unitModel('apc', 1, 1)).toBe(unitModel('apc', 1, 2));
    expect(vehicleClass('apc', 1, normal)).toBe('apc');
    expect(vehicleClass('apc', 1, 'apc~w1')).toBe('armored_car');
  });

  it('cabe no orçamento, roda no chão e só a frente esterça', () => {
    setEpochArmies(['W1-FRA']);
    const m = unitModel('apc', 1, 0);
    let n = 0;
    for (const l of [m.hull, m.turret!, m.guns![0]!.layers]) n += tris(l.body) + tris(l.accent) + tris(l.glass);
    for (const w of m.motion.wheels) n += tris(w.geo) * w.at.length;
    expect(n).toBeLessThanOrEqual(6500);
    const at = m.motion.wheels.flatMap((w) => w.at);
    expect(at).toHaveLength(4);
    for (const w of m.motion.wheels) {
      const b = boxOf(w.geo);
      expect(w.kind).toBe('tire');
      expect(w.at[0]![1] + b.min.y).toBeCloseTo(0, 2);
      expect(b.max.y).toBeCloseTo(w.r, 2);
    }
    expect(boxOf(m.hull.body).min.y).toBeGreaterThan(0.1);
    const steer = contactsFor(
      at.map((a) => ({ x: a[0], z: a[2] })),
      VEHICLE_PROFILES.armored_car.steerAxles,
    );
    for (const c of steer) expect(c.steer > 0).toBe(c.x > 0);
    expect(tris(m.turret!.accent)).toBeGreaterThan(0);
    expect(tris(m.hull.accent)).toBeGreaterThan(0);
  });

  it('o tiro sai da ponta do cano, em rajada', () => {
    setEpochArmies(['W1-FRA']);
    const m = unitModel('apc', 1, 0);
    const g = m.guns![0]!;
    const tip = boxOf(g.layers.body).max.x;
    expect(m.shot).toBe('autocannon');
    expect(g.muzzle[0]).toBeGreaterThanOrEqual(tip);
    expect(g.muzzle[0] - tip).toBeLessThan(0.03);
  });
});
