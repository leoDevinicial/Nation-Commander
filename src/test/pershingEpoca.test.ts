import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { SAMPLES } from '../game/audio/AudioService.ts';
import { PERSHING_LOOP } from '../game/render/models/epochPershing.ts';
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

describe('T26 Pershing (Segunda Grande Guerra)', () => {
  it('é o tanque de 1939 para todos os países; o de 1914 e o do jogo normal não mudam', () => {
    const normal = unitModelKey('tank', 1);
    setEpochArmies(['BRA', 'W1-USA', 'W2-USA', 'W2-DEU']);
    expect(unitModelKey('tank', 1, 0)).toBe(normal);
    expect(unitModelKey('tank', 1, 1)).toBe('tank~w1');
    expect(unitModelKey('tank', 1, 2)).toBe('tank~w2');
    expect(unitModel('tank', 1, 2)).toBe(unitModel('tank', 1, 3));
    // a tropa de um país de 1914 que avança de era passa a usar o de 1939
    expect(unitModelKey('tank', 2, 1)).toBe('tank~w2');
    expect(VEHICLE_PROFILES[vehicleClass('tank', 1, 'tank~w2')!].drive).toBe('tracks');
  });

  it('cabe no orçamento, pisa no chão e a esteira não fura o para-lama', () => {
    setEpochArmies(['W2-USA']);
    const m = unitModel('tank', 1, 0);
    const loop = m.motion.treads!.loop!;
    let n = tris(loop.plate) * loop.path.count * 2;
    for (const l of [m.hull, m.turret!, m.guns![0]!.layers]) n += tris(l.body) + tris(l.accent) + tris(l.glass);
    for (const w of m.motion.wheels) n += tris(w.geo) * w.at.length;
    expect(n).toBeLessThanOrEqual(6900);
    const ys = loop.path.pts.map((p) => p[1]);
    expect(Math.min(...ys)).toBeGreaterThan(0.03);
    expect(Math.min(...ys)).toBeLessThan(0.06 * m.size!);
    expect(boxOf(m.hull.body).min.y).toBeGreaterThan(Math.min(...ys));
    // face de fora das placas (com a garra) abaixo do para-lama e atrás do arco dele
    const thick = -boxOf(loop.plate).min.y;
    expect(Math.max(...ys) + thick).toBeLessThan(0.51 * m.size!);
    expect(Math.max(...loop.path.pts.map((p) => p[0])) + thick).toBeLessThan(boxOf(m.hull.body).max.x);
    // cor da nação de cima (torre) e dos lados (casco)
    expect(tris(m.turret!.accent)).toBeGreaterThan(0);
    expect(tris(m.hull.accent)).toBeGreaterThan(0);
  });

  it('o tiro sai da ponta do cano e a volta da esteira fecha', () => {
    setEpochArmies(['W2-USA']);
    const g = unitModel('tank', 1, 0).guns![0]!;
    const tip = boxOf(g.layers.body).max.x;
    expect(g.muzzle[0]).toBeGreaterThanOrEqual(tip);
    expect(g.muzzle[0] - tip).toBeLessThan(0.03);
    expect(PERSHING_LOOP.count * PERSHING_LOOP.pitch).toBeCloseTo(PERSHING_LOOP.length, 9);
  });

  it('atira para a frente da torre, na altura do cano', () => {
    setEpochArmies(['W2-USA']);
    const v = new UnitVisual(1, 'tank', 0, true, 1);
    const cam = new THREE.PerspectiveCamera();
    for (let i = 0; i < 30; i++) v.update(1 / 60, false, 0, 1, false, cam);
    const at = new THREE.Vector3();
    const dir = new THREE.Vector3();
    v.fireGun(at, dir);
    expect(at.x).toBeCloseTo(2.15 * v.model.size!, 1);
    expect(at.y).toBeCloseTo(0.825 * v.model.size!, 1);
    expect(dir.x).toBeGreaterThan(0.99);
  });

  it('aceita as melhorias sem peças de 1914 no lugar errado, e tem os sons gravados', () => {
    setEpochArmies(['W2-USA']);
    const v = new UnitVisual(1, 'tank', 0, true, 1);
    const count = () => {
      let k = 0;
      v.group.traverse(() => k++);
      return k;
    };
    const before = count();
    v.setEquipment(['digital_radio', 'composite_armor'], false);
    expect(count()).toBe(before);
    expect(SAMPLES.pershing_gun).toBeDefined();
    expect(SAMPLES.pershing_go).toBeDefined();
  });
});
