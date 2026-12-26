import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { BAR_FIRE, SHOT_SPEED, shotImpacts } from '../../shared/sim/ballistics.ts';
import { TICK_RATE, UNITS, type UnitType } from '../../shared/sim/config.ts';
import { GREAT_WAR_NATIONS, greatWarId, secondWarPaths } from '../../shared/data/greatWar.ts';
import { barRifle, EPOCH_UNIFORMS, epochArmy, garandRifle, mosinRifle, panzerschreck, setEpochArmies, stg44, type EpochHelmet } from '../game/render/models/epochSoldier.ts';
import { SPY_LOOKS } from '../game/render/models/epochSpy.ts';
import { PartBuilder } from '../game/render/models/kit.ts';
import { LEG, recruitMotion, stillSoldiers, WEAPON_PROFILES } from '../game/render/models/soldiers.ts';
import { disposeUnitModels, recruitModel, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';

const FOOT = (Object.keys(UNITS) as UnitType[]).filter((t) => UNITS[t].armor === 'infantry');
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;
const total = (t: UnitType, era: number, owner?: number) =>
  stillSoldiers(unitModel(t, era, owner).motion.soldiers!).reduce((n, p) => n + tris(p.layers.body) + tris(p.layers.accent) + tris(p.layers.glass), 0);

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

describe('infantaria da Grande Guerra', () => {
  it('cada país tem o capacete combinado', () => {
    const want: Record<EpochHelmet, string[]> = {
      stahlhelm: ['DEU', 'AUH', 'BGR'],
      brodie: ['GBR', 'USA', 'CAN', 'PRT'],
      adrian: ['FRA', 'ITA', 'BEL', 'ROU', 'GRC', 'SRB'],
      papakha: ['RUS', 'FIN'],
      kabalak: ['OTT'],
      slouch: ['AUS'],
      rogatywka: ['POL'],
      kepi: ['JPN', 'BRA', 'CHN', 'THA', 'ESP'],
      felt: ['ALB'],
      pot: [],
      knit: [], // só o explorador de 1939
    };
    for (const [h, list] of Object.entries(want)) for (const c of list) expect(epochArmy(`W1-${c}`)?.helmet, c).toBe(h);
    expect(Object.values(want).flat()).toHaveLength(24);
  });

  it('todo país das duas etapas tem farda própria, não a de reserva', () => {
    for (const n of GREAT_WAR_NATIONS) {
      expect(EPOCH_UNIFORMS[1][n.stages[0].key], n.id).toBeDefined();
      for (const p of secondWarPaths(n)) expect(EPOCH_UNIFORMS[2][p.key], p.key).toBeDefined();
      expect(epochArmy(greatWarId(1, n.stages[0].key), 2)!.key).toBe(`w2-${n.stages[1].key}`);
    }
    expect(epochArmy('BRA')).toBeNull();
  });

  it('o jogo normal não muda; na época a farda segue o dono, e o espião só tem a dele em 1939', () => {
    const before = FOOT.map((t) => unitModelKey(t, 1));
    expect(FOOT.map((t) => unitModelKey(t, 1, 0))).toEqual(before);
    setEpochArmies(['BRA', 'W1-DEU', 'W1-FRA']);
    expect(unitModelKey('infantry', 1, 0)).toBe(unitModelKey('infantry', 1));
    expect(unitModelKey('infantry', 1, 1)).not.toBe(unitModelKey('infantry', 1, 2));
    expect(unitModelKey('infantry', 1, 1)).not.toBe(unitModelKey('infantry', 2, 1));
    expect(unitModelKey('spy', 1, 1)).toBe(unitModelKey('spy', 1));
    expect(unitModelKey('mbt', 1, 1)).toBe(unitModelKey('mbt', 1));
    expect(recruitModel(1)).not.toBe(recruitModel(2));
    expect(recruitMotion().soldiers.length).toBeGreaterThan(0);
  });

  it('espião de 1939: roupa de cada país, sem camuflagem, com a cor da nação e no orçamento', () => {
    const paths = GREAT_WAR_NATIONS.flatMap((n) => secondWarPaths(n).map((p) => p.key));
    for (const k of paths) expect(SPY_LOOKS[k], k).toBeDefined();
    expect(new Set(Object.values(SPY_LOOKS).map((l) => l.hat)).size).toBe(3);
    setEpochArmies(paths.map((k) => greatWarId(2, k)));
    expect(new Set(paths.map((_, o) => unitModelKey('spy', 1, o))).size).toBe(paths.length);
    paths.forEach((k, o) => {
      expect(total('spy', 1, o), k).toBeLessThanOrEqual(6300);
      const m = unitModel('spy', 1, o).motion.soldiers!;
      const all = stillSoldiers(m);
      expect(all.reduce((n, p) => n + tris(p.layers.accent), 0), k).toBeGreaterThan(20);
      for (const p of all) {
        const camo = p.layers.body.getAttribute('aCamo');
        if (camo) for (let i = 0; i < camo.count; i++) expect(camo.getX(i)).toBe(0);
      }
    });
  }, 30_000);

  it('cabe no orçamento, tem a cor da nação, não é camuflada e pisa no chão', () => {
    setEpochArmies(['W1-FRA', 'W1-AUS', 'W1-RUS']);
    for (const t of FOOT)
      for (const era of [1, 2])
        for (const o of [0, 1, 2]) {
          expect(total(t, era, o), `${t} ${era} ${o}`).toBeLessThanOrEqual(6300);
          if (t === 'spy') continue;
          const box = new THREE.Box3();
          for (const p of stillSoldiers(unitModel(t, era, o).motion.soldiers!)) {
            const camo = p.layers.body.getAttribute('aCamo');
            // só os trajes camuflados do atirador (atiradorEpoca.test.ts)
            if (camo && t !== 'sniper') for (let i = 0; i < camo.count; i++) expect(camo.getX(i)).toBe(0);
            const g = p.layers.body.clone().applyMatrix4(p.matrix);
            g.computeBoundingBox();
            box.union(g.boundingBox!);
          }
          // a sonda do engenheiro toca o chão; o resto fica sobre a sola
          expect(box.min.y, `${t}`).toBeGreaterThan(t === 'engineer' ? -0.32 : -0.02);
          const m = unitModel(t, era, o).motion.soldiers!;
          expect(m.soldiers.every((s) => tris(m.parts[s.head]!.accent) > 0)).toBe(true);
        }
    expect(LEG.sole).toBeGreaterThan(0);
  });

  it('a boca do fuzil fica na ponta do cano', () => {
    setEpochArmies(['W1-GBR']);
    for (const t of ['infantry', 'at_infantry', 'sniper', 'special_forces', 'engineer'] as UnitType[])
      for (const era of [1, 2]) {
        const m = unitModel(t, era, 0).motion.soldiers!;
        const def = m.soldiers.find((s) => s.weapon.kick > 0)!;
        const g = m.parts[def.arms]!.body;
        g.computeBoundingBox();
        expect(Math.abs(g.boundingBox!.max.x - def.muzzle[0]), `${t} ${era}`).toBeLessThan(0.03);
      }
  });

  it('a Infantaria de 1939 leva a STG44: automática, sem ferrolho, com o carregador comprido; em 1914, o ferrolho', () => {
    setEpochArmies(['W2-GBR', 'W1-GBR']);
    const armed = (t: UnitType, o: number) => unitModel(t, 1, o).motion.soldiers!;
    for (const s of armed('infantry', 0).soldiers) {
      expect(s.weapon).toBe(WEAPON_PROFILES.assault);
      expect(s.bolt).toBeUndefined();
    }
    for (const s of armed('infantry', 1).soldiers) {
      expect(s.weapon).toBe(WEAPON_PROFILES.rifle);
      expect(s.bolt).toBeDefined();
    }
    // o país de 1914 que avança de era troca de arma
    expect(unitModel('infantry', 2, 1).motion.soldiers!.soldiers[0]!.weapon).toBe(WEAPON_PROFILES.assault);
    const b = new PartBuilder();
    const muzzle = stg44(b, [0, 0, 0]);
    const g = b.build();
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    expect(max.x).toBeCloseTo(muzzle[0], 2);
    // 0,94 m de comprimento; o carregador desce bem abaixo do punho
    expect(max.x - min.x).toBeGreaterThan(0.57);
    expect(max.x - min.x).toBeLessThan(0.62);
    expect(min.y).toBeLessThan(-0.16);
    expect(tris(g)).toBeLessThan(560);
  });

  it('as Forças Especiais de 1939 levam a BAR: automática, comprida, com o carregador reto', () => {
    setEpochArmies(['W2-GBR', 'W1-GBR']);
    for (const s of unitModel('special_forces', 1, 0).motion.soldiers!.soldiers) {
      expect(s.weapon).toBe(WEAPON_PROFILES.bar);
      expect(s.bolt).toBeUndefined();
    }
    expect(unitModel('special_forces', 1, 1).motion.soldiers!.soldiers[0]!.weapon).toBe(WEAPON_PROFILES.rifle);
    const b = new PartBuilder();
    const muzzle = barRifle(b, [0, 0, 0]);
    const g = b.build();
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    // 1.194 mm na escala do soldado; o carregador desce menos que o da STG44
    expect(max.x - min.x).toBeCloseTo(0.728, 1);
    expect(max.x).toBeCloseTo(muzzle[0], 2);
    expect(min.y).toBeLessThan(-0.09);
    expect(min.y).toBeGreaterThan(-0.13);
    expect(tris(g)).toBeLessThan(560);
  });

  it('a BAR atira sem parar: uma rajada emenda na seguinte', () => {
    const last = (BAR_FIRE.rounds - 1) * BAR_FIRE.gap;
    const pause = UNITS.special_forces.weapon.cooldown - last;
    expect(pause).toBeGreaterThan(0.08);
    expect(pause).toBeLessThan(BAR_FIRE.gap * 1.3);
  });

  it('o antitanque de 1939 leva o Panzerschreck, com o municiador atrás; em 1914, o fuzil de ferrolho', () => {
    setEpochArmies(['W2-GBR', 'W1-GBR']);
    const men = unitModel('at_infantry', 1, 0).motion.soldiers!.soldiers;
    expect(men.map((s) => s.weapon)).toEqual([WEAPON_PROFILES.schreck, WEAPON_PROFILES.schreck, WEAPON_PROFILES.semi]);
    expect(men.every((s) => !s.bolt)).toBe(true);
    expect(unitModel('at_infantry', 1, 1).motion.soldiers!.soldiers[0]!.weapon).toBe(WEAPON_PROFILES.at);
    const b = new PartBuilder();
    const muzzle = panzerschreck(b);
    const g = b.build();
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    // 1,64 m na escala do soldado, mais o aro de trás; o escudo cobre o rosto, à esquerda do tubo
    expect(max.x - min.x).toBeCloseTo(1.03, 1);
    expect(max.x).toBeCloseTo(muzzle[0], 2);
    expect(min.z).toBeLessThan(-0.05);
    expect(tris(g)).toBeLessThan(900);
  });

  it('os engenheiros de 1939 levam o M1, semiautomático; em 1914, o ferrolho', () => {
    setEpochArmies(['W2-GBR', 'W1-GBR']);
    const armed = (o: number) => unitModel('engineer', 1, o).motion.soldiers!.soldiers.filter((s) => s.weapon.kick > 0);
    expect(armed(0)).toHaveLength(2);
    for (const s of armed(0)) {
      expect(s.weapon).toBe(WEAPON_PROFILES.semi);
      expect(s.bolt).toBeUndefined();
    }
    for (const s of armed(1)) expect(s.weapon).toBe(WEAPON_PROFILES.rifle);
    const b = new PartBuilder();
    const muzzle = garandRifle(b, [0, 0, 0]);
    const g = b.build();
    g.computeBoundingBox();
    expect(g.boundingBox!.max.x - g.boundingBox!.min.x).toBeCloseTo(0.673, 1);
    expect(g.boundingBox!.max.x).toBeCloseTo(muzzle[0], 2);
    expect(tris(g)).toBeLessThan(560);
  });

  it('o atirador de 1939 leva o Mosin-Nagant 91/30 com a luneta, e a mão chega à bola do ferrolho', () => {
    setEpochArmies(['W2-GBR', 'W1-GBR']);
    const shooter = (o: number) => unitModel('sniper', 1, o).motion.soldiers!.soldiers.find((s) => s.weapon.kick > 0)!;
    const b = new PartBuilder();
    const muzzle = mosinRifle(b, [0, 0, 0]);
    const g = b.build();
    g.computeBoundingBox();
    // 1.232 mm na escala do soldado, com a luneta acima do cano
    expect(g.boundingBox!.max.x - g.boundingBox!.min.x).toBeCloseTo(0.79, 1);
    expect(g.boundingBox!.max.x).toBeCloseTo(muzzle[0], 2);
    expect(g.boundingBox!.max.y).toBeGreaterThan(0.055);
    expect(tris(g)).toBeLessThan(560);
    expect(shooter(0).bolt!.lift).toBeGreaterThan(0);
    // 1914 segue com o Mannlicher, de ferrolho reto
    expect(shooter(1).bolt!.lift).toBe(0);
    expect(shooter(0).muzzle[0]).not.toBeCloseTo(shooter(1).muzzle[0], 3);
  });

  it('o antitanque atira bala: o dano chega na velocidade do fuzil', () => {
    const [bala] = shotImpacts('at_infantry', 10, 1);
    const [foguete] = shotImpacts('at_infantry', 10);
    expect(bala!).toBeLessThan(foguete!);
    // em 1939 é foguete de novo, na velocidade do de hoje
    expect(shotImpacts('at_infantry', 10, 2)).toEqual([foguete]);
    expect(bala! / TICK_RATE).toBeGreaterThanOrEqual(10 / SHOT_SPEED.rifle);
    expect(shotImpacts('infantry', 10, 1)).toEqual(shotImpacts('infantry', 10));
  });
});
