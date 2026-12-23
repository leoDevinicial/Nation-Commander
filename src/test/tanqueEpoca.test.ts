import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { FT17_LOOP } from '../game/render/models/epochTank.ts';
import { loopPoint, platePose } from '../game/render/models/trackLoop.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { VEHICLE_PROFILES, vehicleClass } from '../game/render/vehicleMotion.ts';

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;
const boxOf = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

describe('Renault FT-17 (Primeira Grande Guerra)', () => {
  it('é o mesmo carro para todos os países da época, e o tanque do jogo normal não muda', () => {
    const normal = unitModelKey('tank', 1);
    setEpochArmies(['BRA', 'W1-DEU', 'W1-FRA']);
    expect(unitModelKey('tank', 1, 0)).toBe(normal);
    expect(unitModelKey('tank', 1, 1)).toBe('tank~w1');
    expect(unitModel('tank', 1, 1)).toBe(unitModel('tank', 1, 2));
    expect(unitModel('tank', 1, 0).shot).toBe('apfsds');
    expect(unitModel('tank', 1, 1).shot).toBe('light_gun');
    expect(vehicleClass('tank', 1, unitModelKey('tank', 1, 0))).toBe('tank');
    expect(VEHICLE_PROFILES[vehicleClass('tank', 1, 'tank~w1')!].drive).toBe('tracks');
  });

  it('cabe no orçamento, pisa no chão e é menor que o tanque de hoje', () => {
    setEpochArmies(['W1-FRA']);
    const m = unitModel('tank', 1, 0);
    const loop = m.motion.treads!.loop!;
    let n = tris(loop.plate) * loop.path.count * 2;
    for (const l of [m.hull, m.turret!, m.guns![0]!.layers]) n += tris(l.body) + tris(l.accent) + tris(l.glass);
    for (const w of m.motion.wheels) n += tris(w.geo) * w.at.length;
    expect(n).toBeLessThanOrEqual(6500);
    // a face de baixo das placas fica no chão (as garras cravam um pouco) e nada do casco desce abaixo dela
    const low = Math.min(...loop.path.pts.map((p) => p[1]));
    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(0.06);
    expect(boxOf(m.hull.body).min.y).toBeGreaterThan(low);
    expect(loop.z + boxOf(loop.plate).max.z).toBeLessThan(0.62 + 0.15);
    // cor da nação de cima (torre) e dos lados (casco)
    expect(tris(m.turret!.accent)).toBeGreaterThan(0);
    expect(tris(m.hull.accent)).toBeGreaterThan(0);
  });

  it('o tiro sai da ponta do cano', () => {
    setEpochArmies(['W1-FRA']);
    const g = unitModel('tank', 1, 0).guns![0]!;
    const tip = boxOf(g.layers.body).max.x;
    expect(g.muzzle[0]).toBeGreaterThanOrEqual(tip);
    expect(g.muzzle[0] - tip).toBeLessThan(0.03);
  });

  it('a esteira fecha a volta, sem buraco entre as placas, e as de baixo ficam paradas no chão', () => {
    const l = FT17_LOOP;
    expect(l.count * l.pitch).toBeCloseTo(l.length, 9);
    const pose = { x: 0, y: 0, angle: 0 };
    for (const travel of [0, 0.05, 3.21, -7.4])
      for (let i = 0; i < l.count; i++) {
        platePose(l, i, travel, pose);
        const end = loopPoint(l, i * l.pitch - travel + l.pitch, { x: 0, y: 0 });
        // a ponta da placa chega ao pino (a corda na curva é um pouco mais curta que o passo)
        const reach = Math.hypot(end.x - pose.x, end.y - pose.y) * 2;
        expect(reach).toBeGreaterThan(l.pitch * 0.95);
        expect(reach).toBeLessThanOrEqual(l.pitch + 1e-9);
      }
    // placa no ramo de baixo: o carro anda d para a frente e ela recua d no referencial do carro
    const low = Math.min(...l.pts.map((p) => p[1]));
    const a = { x: 0, y: 0, angle: 0 };
    let i = 0;
    for (; i < l.count; i++) {
      platePose(l, i, 0, a);
      if (Math.abs(a.y - low) < 1e-6 && Math.abs(a.x) < 0.1) break;
    }
    platePose(l, i, 0.05, pose);
    expect(pose.x - a.x).toBeCloseTo(-0.05, 6);
    expect(pose.y).toBeCloseTo(a.y, 6);
  });
});
