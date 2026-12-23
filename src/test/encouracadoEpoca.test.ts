import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { minasGeraes } from '../game/render/models/epochBattleship.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import type { ModelLayers } from '../game/render/models/kit.ts';

const cam = new THREE.PerspectiveCamera();
const tris = (l: ModelLayers) => [l.body, l.accent, l.glass].reduce((n, g) => n + (g.getAttribute('position')?.count ?? 0) / 3, 0);

describe('encouraçado da Primeira Grande Guerra', () => {
  afterEach(() => setEpochArmies([]));

  it('tem seis torres duplas, duas chaminés e a cor da nação, dentro do orçamento', () => {
    const m = minasGeraes();
    expect(m.battery.mounts).toHaveLength(6);
    expect(m.battery.muzzles).toHaveLength(2);
    expect(m.funnels).toHaveLength(2);
    expect(tris({ ...m.battery.house, body: m.battery.house.accent } as ModelLayers)).toBeGreaterThan(0);
    // é o maior modelo do modo: um navio só, com seis torres que giram
    expect(tris(m.hull) + 6 * (tris(m.battery.house) + tris(m.battery.guns))).toBeLessThan(7600);
  });

  /** Deixa as torres girarem até o alvo no rumo `aim` (navio com a proa em +x). */
  const swing = (aim: number | null, seconds = 6): UnitVisual => {
    setEpochArmies(['W1-DEU']);
    const v = new UnitVisual(1, 'battleship', 0, true, 1);
    v.renderPos.set(0, 0);
    for (let t = 0; t < seconds; t += 0.05) v.update(0.05, false, aim, 1, false, cam);
    return v;
  };

  it('pelo través atiram cinco torres; pela proa, as duas da frente e a de bordo voltada para ela', () => {
    expect(swing(Math.PI / 2).batteriesOn(Math.PI / 2)).toHaveLength(5);
    expect(swing(-Math.PI / 2).batteriesOn(-Math.PI / 2)).toHaveLength(5);
    const bow = swing(0).batteriesOn(0);
    expect(bow).toContain(0);
    expect(bow).toContain(1);
    expect(bow).not.toContain(4);
    expect(bow).not.toContain(5);
  });

  it('os canos apontam para o alvo na hora do tiro e sempre há uma torre para atirar', () => {
    for (let a = -Math.PI; a < Math.PI; a += Math.PI / 6) {
      const v = swing(a);
      const pos = new THREE.Vector3();
      const dir = new THREE.Vector3();
      const on = v.batteriesOn(a);
      expect(on.length).toBeGreaterThan(0);
      for (const i of on) {
        v.fireBattery(i, 0, pos, dir);
        expect(dir.x * Math.cos(a) + dir.z * Math.sin(a), `rumo ${a.toFixed(2)} torre ${i}`).toBeGreaterThan(0.9);
        expect(pos.y).toBeGreaterThan(0.3);
      }
    }
  });

  it('solta fumaça das duas chaminés', () => {
    setEpochArmies(['W1-DEU']);
    const v = new UnitVisual(1, 'battleship', 0, true, 1);
    v.renderPos.set(0, 0);
    const xs = new Set<number>();
    v.smoke = (x) => xs.add(Math.round(x * 2));
    for (let i = 0; i < 40; i++) v.update(0.05, false, null, 1, false, cam);
    expect(xs.size).toBeGreaterThanOrEqual(2);
  });
});
