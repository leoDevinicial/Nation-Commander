import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { WIRBELWIND_LOOP } from '../game/render/models/epochWirbelwind.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import { VEHICLE_PROFILES, vehicleClass } from '../game/render/vehicleMotion.ts';

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;
const boxOf = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

describe('Krupp-Daimler (Primeira Grande Guerra)', () => {
  it('é o mesmo caminhão para todos os países da época, e a antiaérea do jogo normal não muda', () => {
    const normal = unitModelKey('mobile_aa', 1);
    setEpochArmies(['BRA', 'W1-DEU', 'W1-GBR']);
    expect(unitModelKey('mobile_aa', 1, 0)).toBe(normal);
    expect(unitModelKey('mobile_aa', 1, 1)).toBe('mobile_aa~w1');
    expect(unitModel('mobile_aa', 1, 1)).toBe(unitModel('mobile_aa', 1, 2));
    expect(vehicleClass('mobile_aa', 1, normal)).toBe('aa_tracked');
    expect(vehicleClass('mobile_aa', 1, 'mobile_aa~w1')).toBe('aa_truck');
  });

  it('cabe no orçamento, roda no chão e mostra a cor da nação', () => {
    setEpochArmies(['W1-DEU']);
    const m = unitModel('mobile_aa', 1, 0);
    let n = 0;
    for (const l of [m.hull, m.turret!, m.guns![0]!.layers]) n += tris(l.body) + tris(l.accent) + tris(l.glass);
    for (const w of m.motion.wheels) {
      n += tris(w.geo) * w.at.length;
      expect(w.at[0]![1] + boxOf(w.geo).min.y).toBeCloseTo(0, 2);
    }
    expect(n).toBeLessThanOrEqual(6500);
    expect(tris(m.hull.accent)).toBeGreaterThan(0);
  });

  it('o canhão descansa apontado para o céu e abaixa para atirar no chão, sem bater no caminhão', () => {
    setEpochArmies(['W1-DEU']);
    const v = new UnitVisual(1, 'mobile_aa', 0, true);
    const pos = new THREE.Vector3();
    const cam = new THREE.PerspectiveCamera();
    const dir = new THREE.Vector3();
    const run = (aim: number | null) => {
      for (let i = 0; i < 180; i++) v.update(1 / 60, false, aim, 1, false, cam);
      v.group.updateMatrixWorld(true);
      v.fireGun(pos, dir);
    };
    run(null);
    expect(dir.y).toBeGreaterThan(0.5);
    run(0);
    expect(Math.abs(dir.y)).toBeLessThan(0.1);
    const g = v.model.guns![0]!;
    const axis = v.model.turretPivot[1] + g.pivot[1];
    expect(axis - 0.08).toBeGreaterThan(boxOf(v.model.hull.body).max.y - 0.12);
    v.dispose();
  });
});

describe('Flakpanzer IV Wirbelwind (Segunda Grande Guerra)', () => {
  const run = (v: UnitVisual, aim: number | null, steps = 240) => {
    const cam = new THREE.PerspectiveCamera();
    for (let i = 0; i < steps; i++) v.update(1 / 60, false, aim, 1, false, cam);
    v.group.updateMatrixWorld(true);
  };

  it('é a antiaérea de 1939 para todos os países, sobre lagartas; a de 1914 não muda', () => {
    setEpochArmies(['BRA', 'W1-DEU', 'W2-GBR', 'W2-SUN']);
    expect(unitModelKey('mobile_aa', 1, 1)).toBe('mobile_aa~w1');
    expect(unitModelKey('mobile_aa', 2, 1)).toBe('mobile_aa~w2');
    expect(unitModelKey('mobile_aa', 1, 2)).toBe('mobile_aa~w2');
    expect(unitModel('mobile_aa', 1, 2)).toBe(unitModel('mobile_aa', 1, 3));
    expect(VEHICLE_PROFILES[vehicleClass('mobile_aa', 1, 'mobile_aa~w2')!].drive).toBe('tracks');
  });

  it('cabe no orçamento, pisa no chão e a esteira não fura o para-lama', () => {
    setEpochArmies(['W2-DEU']);
    const m = unitModel('mobile_aa', 1, 0);
    const loop = m.motion.treads!.loop!;
    let n = tris(loop.plate) * loop.path.count * 2;
    for (const l of [m.hull, m.turret!, ...m.guns!.map((g) => g.layers)]) n += tris(l.body) + tris(l.accent) + tris(l.glass);
    for (const w of m.motion.wheels) n += tris(w.geo) * w.at.length;
    expect(n).toBeLessThanOrEqual(6900);
    const ys = loop.path.pts.map((p) => p[1]);
    const thick = -boxOf(loop.plate).min.y;
    expect(Math.min(...ys)).toBeGreaterThan(0.03);
    expect(Math.min(...ys)).toBeLessThan(0.06 * m.size!);
    expect(Math.max(...ys) + thick).toBeLessThan(0.501 * m.size!);
    expect(WIRBELWIND_LOOP.count * WIRBELWIND_LOOP.pitch).toBeCloseTo(WIRBELWIND_LOOP.length, 9);
    // oito rodas de apoio por lado
    expect(m.motion.wheels.filter((w) => w.kind === 'road').map((w) => w.at.length)).toEqual([8, 8]);
    expect(tris(m.turret!.accent)).toBeGreaterThan(0);
    expect(tris(m.hull.accent)).toBeGreaterThan(0);
  });

  it('os quatro canos atiram um de cada vez, da própria boca', () => {
    setEpochArmies(['W2-DEU']);
    const v = new UnitVisual(1, 'mobile_aa', 0, true);
    expect(v.model.shot).toBe('quad');
    expect(v.model.guns).toHaveLength(4);
    run(v, 0);
    const at = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const seen = new Set<string>();
    for (let i = 0; i < 4; i++) {
      v.fireGun(at, dir);
      expect(Math.abs(dir.y)).toBeLessThan(0.1);
      seen.add(`${at.z > 0},${at.y > 0.855 * v.model.size!}`);
    }
    expect(seen.size).toBe(4);
    for (const g of v.model.guns!) expect(g.muzzle[0]).toBeGreaterThanOrEqual(boxOf(g.layers.body).max.x);
    v.dispose();
  });

  it('descansa apontado para o céu, abaixa contra alvo no chão e fica erguido contra o zepelim', () => {
    setEpochArmies(['W2-DEU']);
    const v = new UnitVisual(1, 'mobile_aa', 0, true);
    const at = new THREE.Vector3();
    const dir = new THREE.Vector3();
    run(v, null);
    v.fireGun(at, dir);
    expect(dir.y).toBeGreaterThan(0.4);
    run(v, 0.6);
    v.fireGun(at, dir);
    expect(Math.abs(dir.y)).toBeLessThan(0.1);
    v.aimHigh = true;
    run(v, 0.6);
    v.fireGun(at, dir);
    expect(dir.y).toBeGreaterThan(0.4);
    expect(Math.atan2(dir.z, dir.x)).toBeCloseTo(0.6, 1);
    v.dispose();
  });
});
