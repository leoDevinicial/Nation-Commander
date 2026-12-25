import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitType } from '../../shared/sim/config.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import type { ModelLayers } from '../game/render/models/kit.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import { VEHICLE_PROFILES, vehicleClass } from '../game/render/vehicleMotion.ts';

/** Humber, 10,5 cm leFH 18M e U-boat Tipo XXI: os três modelos de 1939 de 25/12. */

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;
const all = (l: ModelLayers) => tris(l.body) + tris(l.accent) + tris(l.glass);
const boxOf = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);
const cam = new THREE.PerspectiveCamera();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

describe('veículos de 1939', () => {
  it('são os mesmos para todos os países em 1939; os de 1914 e os do jogo normal não mudam', () => {
    setEpochArmies(['BRA', 'W1-GBR', 'W2-GBR', 'W2-DEU']);
    for (const type of ['apc', 'towed_artillery', 'submarine'] as UnitType[]) {
      expect(unitModelKey(type, 1, 0)).not.toContain('~');
      expect(unitModelKey(type, 1, 1)).toBe(`${type}~w1`);
      expect(unitModelKey(type, 1, 2)).toBe(`${type}~w2`);
      expect(unitModel(type, 1, 2)).toBe(unitModel(type, 1, 3));
      expect(unitModel(type, 1, 2)).not.toBe(unitModel(type, 1, 1));
    }
    for (const type of ['apc', 'towed_artillery'] as UnitType[]) expect(VEHICLE_PROFILES[vehicleClass(type, 1, `${type}~w2`)!].steerAxles).toBe(1);
  });

  it('Humber: cabe no orçamento, roda no chão e atira da ponta do cano', () => {
    setEpochArmies(['W2-GBR']);
    const m = unitModel('apc', 1, 0);
    const gun = m.guns![0]!;
    let n = all(m.hull) + all(m.turret!) + all(gun.layers);
    for (const w of m.motion.wheels) {
      n += tris(w.geo) * w.at.length;
      expect(w.at[0]![1] + boxOf(w.geo).min.y).toBeCloseTo(0, 1);
    }
    expect(n).toBeLessThanOrEqual(6500);
    expect(m.motion.wheels.flatMap((w) => w.at)).toHaveLength(4);
    expect(m.shot).toBe('autocannon');
    const tip = boxOf(gun.layers.body).max.x;
    expect(gun.muzzle[0]).toBeGreaterThanOrEqual(tip);
    expect(gun.muzzle[0] - tip).toBeLessThan(0.03);
    expect(tris(m.turret!.accent)).toBeGreaterThan(0);
    expect(tris(m.hull.accent)).toBeGreaterThan(0);
  });

  it('leFH 18M: peça e caminhão no orçamento, com a cor da nação', () => {
    setEpochArmies(['W2-DEU']);
    const m = unitModel('towed_artillery', 1, 0);
    const g = m.towed!.gun;
    let gun = g.wheels.tires.reduce((n, t) => n + tris(t), 0);
    for (const l of [g.base, g.upper.layers, g.cradle.layers, g.barrel.layers, g.ammo, ...g.trails.map((t) => t.layers)]) gun += all(l);
    expect(gun).toBeLessThanOrEqual(6000);
    expect(all(m.hull) + m.motion.wheels.reduce((n, w) => n + tris(w.geo) * w.at.length, 0)).toBeLessThanOrEqual(6000);
    for (const l of [m.hull, g.upper.layers, g.barrel.layers]) expect(tris(l.accent)).toBeGreaterThan(0);
  });

  it('leFH 18M: monta sobre as próprias rodas e gira a carreta quando o alvo sai do setor do cano', () => {
    setEpochArmies(['W2-DEU']);
    const v = new UnitVisual(1, 'towed_artillery', 0, true);
    const rig = (v as unknown as { towed: { wheels: THREE.Mesh[]; trails: THREE.Group[]; carriage: THREE.Group; muzzleWorld(p: THREE.Vector3, d: THREE.Vector3): void } }).towed;
    const run = (seconds: number, aim: number | null) => {
      for (let i = 0; i < seconds * 60; i++) v.update(1 / 60, false, aim, 1, false, cam);
      v.group.updateMatrixWorld(true);
    };
    const floor = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o, true).min.y;
    run(1, null);
    // na marcha as pás vão erguidas
    for (const t of rig.trails) expect(floor(t)).toBeGreaterThan(0.05);
    v.setLay(1, 0);
    run(14, 0);
    for (const o of [...rig.wheels, ...rig.trails]) expect(floor(o)).toBeCloseTo(0, 1);
    const heading = () => {
      const p = new THREE.Vector3();
      const d = new THREE.Vector3();
      rig.muzzleWorld(p, d);
      return Math.atan2(d.z, d.x);
    };
    expect(Math.abs(heading())).toBeLessThan(0.05);
    for (const aim of [0.3, 2.6, -1.4]) {
      run(6, aim);
      expect(Math.abs(wrap(heading() - aim))).toBeLessThan(0.06);
    }
    // desmontada, as pernas voltam ao gancho do caminhão
    v.setLay(-0.01, 0);
    run(16, null);
    v.setLay(undefined, undefined);
    run(4, null);
    for (const t of rig.trails) expect(floor(t)).toBeGreaterThan(0.05);
    v.dispose();
  });

  it('Tipo XXI: comprido e fino, casco fechado, viaja na superfície e mergulha para atacar', () => {
    setEpochArmies(['W2-DEU']);
    const m = unitModel('submarine', 1, 0);
    expect(all(m.hull)).toBeLessThan(6000);
    expect(tris(m.hull.accent)).toBeGreaterThan(0);
    const size = boxOf(m.hull.body).getSize(new THREE.Vector3());
    expect(size.x / size.z).toBeGreaterThan(7.5);
    expect(size.x).toBeLessThan(4.3);
    const v = new UnitVisual(1, 'submarine', 0, true);
    const sail = (seconds: number, aim: number | null) => {
      for (let t = 0; t < seconds; t += 0.05) {
        v.renderPos.x += 0.15;
        v.update(0.05, true, aim, 1, false, cam);
      }
      return v.group.position.y;
    };
    const cruise = sail(8, null);
    expect(sail(8, 0)).toBeLessThan(cruise - 0.25);
    expect(sail(14, null)).toBeGreaterThan(cruise - 0.25);
    v.dispose();
  });
});
