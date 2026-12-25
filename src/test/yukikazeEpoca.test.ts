import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { yukikaze } from '../game/render/models/epochYukikaze.ts';
import type { ModelLayers } from '../game/render/models/kit.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';

const cam = new THREE.PerspectiveCamera();
const tris = (l: ModelLayers) => [l.body, l.accent, l.glass].reduce((n, g) => n + (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3, 0);

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

describe('contratorpedeiro Yukikaze (1939)', () => {
  it('três torres duplas, duas chaminés e a cor da nação, dentro do orçamento', () => {
    const m = yukikaze();
    expect(m.funnels).toHaveLength(2);
    expect(m.battery.mounts).toHaveLength(3);
    expect(m.battery.muzzles).toHaveLength(2);
    for (const l of [m.hull, m.battery.house]) expect(l.accent.getAttribute('position').count).toBeGreaterThan(0);
    expect(tris(m.hull) + 3 * (tris(m.battery.house) + tris(m.battery.guns))).toBeLessThan(7000);
    // a torre de cima atira por sobre a de baixo
    const [, x, y] = m.battery.mounts;
    m.battery.house.body.computeBoundingBox();
    expect(x!.at[1] + m.battery.gunPivot[1]).toBeGreaterThan(y!.at[1] + m.battery.house.body.boundingBox!.max.y);
  });

  it('é o mesmo para todos os países em 1939; o de 1914 e o do jogo normal não mudam', () => {
    setEpochArmies(['BRA', 'W1-GBR', 'W2-JPN', 'W2-DEU']);
    expect(unitModelKey('frigate', 1, 0)).not.toContain('~');
    expect(unitModelKey('frigate', 1, 1)).toBe('frigate~w1');
    expect(unitModelKey('frigate', 1, 2)).toBe('frigate~w2');
    expect(unitModel('frigate', 1, 2)).toBe(unitModel('frigate', 1, 3));
    expect(unitModel('frigate', 1, 2)).not.toBe(unitModel('frigate', 1, 1));
  });

  it('pelo través atiram as três torres, sempre apontadas para o alvo', () => {
    setEpochArmies(['W2-JPN']);
    for (let a = -Math.PI; a < Math.PI; a += Math.PI / 6) {
      const v = new UnitVisual(1, 'frigate', 0, true, 1);
      for (let t = 0; t < 5; t += 0.05) v.update(0.05, false, a, 1, false, cam);
      const on = v.batteriesOn(a);
      expect(on.length).toBeGreaterThan(0);
      if (Math.abs(Math.abs(a) - Math.PI / 2) < 0.01) expect(on).toHaveLength(3);
      const pos = new THREE.Vector3();
      const dir = new THREE.Vector3();
      for (const i of on) {
        v.fireBattery(i, 0, pos, dir);
        expect(dir.x * Math.cos(a) + dir.z * Math.sin(a), `rumo ${a.toFixed(2)} torre ${i}`).toBeGreaterThan(0.85);
      }
    }
  });
});
