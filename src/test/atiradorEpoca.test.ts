import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitType } from '../../shared/sim/config.ts';
import { PAINTED, SWAMP } from '../game/render/models/epochCloth.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { stillSoldiers } from '../game/render/models/soldiers.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;
/** Vértices com o acabamento de pano dado: lona pintada (1914) ou Sumpfmuster 43 (1939). */
const cloth = (t: UnitType, era: number, owner: number, finish: number) => {
  let n = 0;
  const m = unitModel(t, era, owner).motion.soldiers!;
  for (const g of [...m.parts.map((p) => p.body), ...m.legs.flatMap((l) => [l.thigh, l.shin])]) {
    const camo = g.getAttribute('aCamo');
    if (camo) for (let i = 0; i < camo.count; i++) if (finish === SWAMP ? camo.getX(i) <= SWAMP : camo.getX(i) === PAINTED) n++;
  }
  return n;
};
const painted = (t: UnitType, era: number, owner: number) => cloth(t, era, owner, PAINTED);
const swamp = (t: UnitType, era: number, owner: number) => cloth(t, era, owner, SWAMP);

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

describe('trajes camuflados do atirador da Grande Guerra', () => {
  it('é o mesmo para todos os países, só na Primeira Guerra e só no atirador', () => {
    setEpochArmies(['W1-FRA', 'W1-DEU', 'W2-FRA', 'BRA']);
    expect(unitModelKey('sniper', 1, 0)).toBe(unitModelKey('sniper', 1, 1));
    expect(painted('sniper', 1, 0)).toBeGreaterThan(2000);
    // a estampa de 1939 não entra em 1914; jogo normal e outras tropas sem nenhuma das duas
    expect(swamp('sniper', 1, 0)).toBe(0);
    for (const f of [painted, swamp]) expect(f('sniper', 1, 3)).toBe(0);
    expect(unitModelKey('sniper', 1, 3)).toBe(unitModelKey('sniper', 1));
    for (const t of ['infantry', 'special_forces', 'scout'] as UnitType[]) for (const o of [0, 2]) for (const f of [painted, swamp]) expect(f(t, 1, o), t).toBe(0);
  });

  it('em 1939 veste o Tarnhemd em Sumpfmuster 43, com a calça e as botas de cada país', () => {
    setEpochArmies(['W2-DEU', 'W2-GBR', 'W1-FRA']);
    expect(swamp('sniper', 1, 0)).toBeGreaterThan(2000);
    // quem começou em 1914 troca de traje na virada
    expect(swamp('sniper', 2, 2)).toBeGreaterThan(2000);
    const m = unitModel('sniper', 1, 0).motion.soldiers!;
    expect(m.soldiers.every((s) => s.kneel)).toBe(true);
    expect(m.soldiers.find((s) => s.weapon.kick > 0)!.bolt!.lift).toBeGreaterThan(0);
    for (const s of m.soldiers) for (const i of [s.torso, s.head, ...s.upper]) expect(tris(m.parts[i]!.accent)).toBeGreaterThan(0);
    expect(stillSoldiers(m).reduce((n, p) => n + tris(p.layers.body) + tris(p.layers.accent), 0)).toBeLessThanOrEqual(6300);
    // a túnica é a mesma; a calça segue a farda
    const color = (o: number, g: (x: NonNullable<ReturnType<typeof unitModel>['motion']['soldiers']>) => THREE.BufferGeometry) =>
      Array.from(g(unitModel('sniper', 1, o).motion.soldiers!).getAttribute('color').array as Float32Array);
    expect(color(0, (x) => x.parts[x.soldiers[0]!.torso]!.body)).toEqual(color(1, (x) => x.parts[x.soldiers[0]!.torso]!.body));
    expect(color(0, (x) => x.legs[0]!.shin)).not.toEqual(color(1, (x) => x.legs[0]!.shin));
  });

  it('em 1939 o rosto é facetado e sem feições: só pele e barba, sem nada por cima', () => {
    setEpochArmies(['W2-DEU']);
    const m = unitModel('sniper', 1, 0).motion.soldiers!;
    const g = m.parts[m.soldiers[0]!.head]!.body;
    const c = g.getAttribute('color');
    const p = g.getAttribute('position');
    const finish = g.getAttribute('aCamo');
    const hue = (r: number, gr: number, b: number) => [gr / r, b / r];
    const tones = ['#b28c62', '#7a583d'].map((h) => new THREE.Color(h)).map((t) => hue(t.r, t.g, t.b));
    // o que não é pano na cabeça é só o rosto: 4 fileiras de 4 planos, todos em tom de pele ou de barba (mais escuro sob o queixo)
    let face = 0;
    for (let i = 0; i < p.count; i++) {
      if (finish.getX(i) < -0.5) continue;
      face++;
      const h = hue(c.getX(i), c.getY(i), c.getZ(i));
      expect(tones.some((t) => Math.abs(t[0]! - h[0]!) + Math.abs(t[1]! - h[1]!) < 0.06)).toBe(true);
    }
    expect(face).toBe(4 * 4 * 6);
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
    setEpochArmies(['W1-FRA', 'W2-DEU']);
    for (const p of [0, 1].flatMap((o) => stillSoldiers(unitModel('sniper', 1, o).motion.soldiers!))) {
      const g = p.layers.body;
      const n = g.getAttribute('position').count;
      for (const k of ['normal', 'color']) expect(g.getAttribute(k).count).toBe(n);
      for (const k of ['position', 'normal', 'color']) expect((g.getAttribute(k).array as Float32Array).every(Number.isFinite), k).toBe(true);
    }
  });
});
