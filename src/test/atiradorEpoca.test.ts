import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitType } from '../../shared/sim/config.ts';
import { PAINTED } from '../game/render/models/epochSniper.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { stillSoldiers } from '../game/render/models/soldiers.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;
/** Vértices de lona pintada no modelo. */
const painted = (t: UnitType, era: number, owner?: number) => {
  let n = 0;
  const m = unitModel(t, era, owner).motion.soldiers!;
  for (const g of [...m.parts.map((p) => p.body), ...m.legs.flatMap((l) => [l.thigh, l.shin])]) {
    const camo = g.getAttribute('aCamo');
    if (camo) for (let i = 0; i < camo.count; i++) if (camo.getX(i) === PAINTED) n++;
  }
  return n;
};

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

describe('traje camuflado do atirador de 1914', () => {
  it('é o mesmo para todos os países, só na Primeira Guerra e só no atirador', () => {
    setEpochArmies(['W1-FRA', 'W1-DEU', 'W2-FRA', 'BRA']);
    expect(unitModelKey('sniper', 1, 0)).toBe(unitModelKey('sniper', 1, 1));
    expect(painted('sniper', 1, 0)).toBeGreaterThan(2000);
    // 1939, jogo normal e as outras tropas de 1914: nada de lona pintada
    expect(painted('sniper', 1, 2)).toBe(0);
    expect(painted('sniper', 2, 0)).toBe(0);
    expect(painted('sniper', 1, 3)).toBe(0);
    expect(unitModelKey('sniper', 1, 3)).toBe(unitModelKey('sniper', 1));
    for (const t of ['infantry', 'special_forces', 'scout'] as UnitType[]) expect(painted(t, 1, 0), t).toBe(0);
  });

  it('segue ajoelhando, com o fuzil de ferrolho reto, a cor da nação e o orçamento da tropa', () => {
    setEpochArmies(['W1-FRA']);
    const m = unitModel('sniper', 1, 0).motion.soldiers!;
    expect(m.soldiers).toHaveLength(2);
    expect(m.soldiers.every((s) => s.kneel)).toBe(true);
    expect(m.soldiers.find((s) => s.weapon.kick > 0)!.bolt!.lift).toBe(0);
    for (const s of m.soldiers) for (const i of [s.head, ...s.upper]) expect(tris(m.parts[i]!.accent)).toBeGreaterThan(0);
    expect(stillSoldiers(m).reduce((n, p) => n + tris(p.layers.body) + tris(p.layers.accent), 0)).toBeLessThanOrEqual(6300);
  });

  it('as peças têm medidas válidas e as mesmas camadas do material', () => {
    setEpochArmies(['W1-FRA']);
    for (const p of stillSoldiers(unitModel('sniper', 1, 0).motion.soldiers!)) {
      const g = p.layers.body;
      const n = g.getAttribute('position').count;
      for (const k of ['normal', 'color']) expect(g.getAttribute(k).count).toBe(n);
      for (const k of ['position', 'normal', 'color']) expect((g.getAttribute(k).array as Float32Array).every(Number.isFinite), k).toBe(true);
    }
  });
});
