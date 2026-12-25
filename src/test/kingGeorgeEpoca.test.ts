import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { turretOf } from '../game/render/models/epochBattleship.ts';
import { kingGeorgeV } from '../game/render/models/epochKingGeorgeV.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import type { ModelLayers } from '../game/render/models/kit.ts';

const cam = new THREE.PerspectiveCamera();
const tris = (l: ModelLayers) => [l.body, l.accent, l.glass].reduce((n, g) => n + (g.getAttribute('position')?.count ?? 0) / 3, 0);

describe('encouraçado King George V (1939)', () => {
  afterEach(() => {
    setEpochArmies([]);
    disposeUnitModels();
  });

  it('tem dez canhões em três torres, duas chaminés e a cor da nação, dentro do orçamento', () => {
    const m = kingGeorgeV();
    const parts = m.battery.mounts.map((t) => turretOf(m.battery, t));
    expect(parts.map((p) => p.muzzles.length)).toEqual([4, 2, 4]);
    expect(m.funnels).toHaveLength(2);
    for (const l of [m.hull, ...parts.map((p) => p.house)]) expect(l.accent.getAttribute('position').count).toBeGreaterThan(0);
    expect(tris(m.hull) + parts.reduce((n, p) => n + tris(p.house) + tris(p.guns), 0)).toBeLessThan(7600);
    // a dupla atira por cima da quádrupla da proa
    const [a, b] = m.battery.mounts;
    parts[0]!.house.body.computeBoundingBox();
    expect(b!.at[1] + m.battery.gunPivot[1]).toBeGreaterThan(a!.at[1] + parts[0]!.house.body.boundingBox!.max.y + 0.03);
  });

  it('é o mesmo para todos os países em 1939, e o de 1914 segue o Minas Geraes', () => {
    setEpochArmies(['W1-GBR', 'W2-GBR', 'W2-JPN']);
    expect(unitModelKey('battleship', 1, 0)).toBe('battleship~w1');
    expect(unitModelKey('battleship', 1, 1)).toBe('battleship~w2');
    expect(unitModel('battleship', 1, 1)).toBe(unitModel('battleship', 1, 2));
    expect(unitModel('battleship', 1, 0).battery!.mounts).toHaveLength(6);
  });

  const swing = (aim: number): UnitVisual => {
    setEpochArmies(['W2-GBR']);
    const v = new UnitVisual(1, 'battleship', 0, true, 1);
    v.renderPos.set(0, 0);
    for (let t = 0; t < 6; t += 0.05) v.update(0.05, false, aim, 1, false, cam);
    return v;
  };

  it('pelo través atiram as três torres, pela proa as duas da frente e pela popa a de trás', () => {
    expect(swing(Math.PI / 2).batteriesOn(Math.PI / 2)).toHaveLength(3);
    expect(swing(-Math.PI / 2).batteriesOn(-Math.PI / 2)).toHaveLength(3);
    expect(swing(0).batteriesOn(0).sort()).toEqual([0, 1]);
    expect(swing(Math.PI).batteriesOn(Math.PI)).toEqual([2]);
  });

  it('cada cano aponta para o alvo e sai de um lugar diferente', () => {
    for (let a = -Math.PI; a < Math.PI; a += Math.PI / 6) {
      const v = swing(a);
      for (const i of v.batteriesOn(a)) {
        const at = new Set<string>();
        for (let k = 0; k < v.barrelsOf(i); k++) {
          const pos = new THREE.Vector3();
          const dir = new THREE.Vector3();
          v.fireBattery(i, k, pos, dir);
          expect(dir.x * Math.cos(a) + dir.z * Math.sin(a), `rumo ${a.toFixed(2)} torre ${i}`).toBeGreaterThan(0.9);
          // o navio assenta 0,25 abaixo do nível do mundo: a boca fica meio metro de jogo acima da água
          expect(pos.y + 0.25).toBeGreaterThan(0.5);
          at.add(`${pos.x.toFixed(3)},${pos.z.toFixed(3)}`);
        }
        expect(at.size).toBe(i === 1 ? 2 : 4);
      }
    }
  });
});
