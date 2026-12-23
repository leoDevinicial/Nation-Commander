import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import { vehicleClass } from '../game/render/vehicleMotion.ts';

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
