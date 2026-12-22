import { describe, expect, it } from 'vitest';
import { SNIPER, TICK_RATE, UNITS } from '../sim/config.ts';
import { Simulation } from '../sim/Simulation.ts';
import { checkProduce } from '../sim/production.ts';
import { FogMemory, makeSnapshot } from '../sim/snapshot.ts';
import { flatMap } from './helpers.ts';

/** Sniper (17/12): camuflagem parado, revelado pelo tiro, alvos preferidos, observador, limite e fuzil antimaterial. */
function setup() {
  const sim = new Simulation({ map: flatMap(60), playerCount: 2, startingUnits: [], startingResources: { supplies: 900, food: 900, wood: 500, stone: 500, iron: 500, oil: 500, coal: 500, diamond: 0, jade: 0 } });
  const cs = sim.map.cellSize;
  const sniper = sim.addUnit('sniper', 0, { x: 20 * cs, y: 30 * cs });
  return { sim, cs, sniper };
}

const run = (sim: Simulation, seconds: number) => {
  for (let i = 0; i < seconds * TICK_RATE; i++) sim.step();
};

describe('sniper', () => {
  it('parado, some para o inimigo; só de perto (ou por um explorador) ele é visto', () => {
    const { sim, cs, sniper } = setup();
    // infantaria inimiga a 4 células: dentro da visão dela, fora do raio de detecção
    const watcher = sim.addUnit('infantry', 1, { x: 24 * cs, y: 30 * cs });
    expect(sim.canSee(1, sniper)).toBe(true);
    run(sim, SNIPER.camoSeconds + 0.5);
    expect(sim.camouflaged(sniper)).toBe(true);
    expect(sim.canSee(1, sniper)).toBe(false);
    expect(sim.canSee(0, sniper)).toBe(true);
    expect(makeSnapshot(sim, [], { slot: 1, memory: new FogMemory() }).units.some((u) => u.id === sniper.id)).toBe(false);
    expect(makeSnapshot(sim, [], { slot: 0, memory: new FogMemory() }).units.find((u) => u.id === sniper.id)?.camo).toBe(true);
    // colado: visto
    watcher.pos = { x: 21.5 * cs, y: 30 * cs };
    sim.step();
    expect(sim.canSee(1, sniper)).toBe(true);
    // explorador a 4 células: visto (alcance de detecção maior)
    watcher.hp = 0;
    sim.step();
    sim.addUnit('scout', 1, { x: 24 * cs, y: 30 * cs });
    sim.step();
    expect(sim.camouflaged(sniper)).toBe(true);
    expect(sim.canSee(1, sniper)).toBe(true);
  });

  it('andando, não se camufla', () => {
    const { sim, cs, sniper } = setup();
    sim.addUnit('infantry', 1, { x: 24 * cs, y: 30 * cs });
    expect(sim.applyCommand(0, { type: 'move', unitIds: [sniper.id], x: 20 * cs, y: 50 * cs })).toBeNull();
    run(sim, SNIPER.camoSeconds + 1);
    expect(sim.camouflaged(sniper)).toBe(false);
  });

  it('o tiro o revela por alguns segundos; dois tiros derrubam um soldado', () => {
    const { sim, cs, sniper } = setup();
    run(sim, SNIPER.camoSeconds + 0.5);
    expect(sim.camouflaged(sniper)).toBe(true);
    sim.setWar(0, 1, true);
    // a 5 células: no alcance do fuzil e na visão da infantaria, longe do fuzil dela
    const foe = sim.addUnit('infantry', 1, { x: 25 * cs, y: 30 * cs });
    run(sim, 0.5); // o tiro sai e chega (22/12: o dano entra no impacto)
    expect(foe.hp).toBeLessThan(UNITS.infantry.maxHp);
    expect(foe.hp).toBeGreaterThan(0);
    expect(sim.camouflaged(sniper)).toBe(false);
    expect(sim.canSee(1, sniper)).toBe(true);
    run(sim, UNITS.sniper.weapon.cooldown + 0.5);
    expect(foe.hp <= 0 || !sim.entities.has(foe.id)).toBe(true);
  });

  it('prefere alvos valiosos e deixa os veículos por último', () => {
    const { sim, cs, sniper } = setup();
    sim.setWar(0, 1, true);
    const near = sim.addUnit('infantry', 1, { x: 24 * cs, y: 30 * cs });
    const engineer = sim.addUnit('engineer', 1, { x: 25.5 * cs, y: 30 * cs });
    expect(sim.acquireTarget(sniper.pos, 0, 30, 0, 'sniper')?.id).toBe(engineer.id);
    // a infantaria comum, para qualquer outra tropa, continua sendo a mais perto
    expect(sim.acquireTarget(sniper.pos, 0, 30, 0, 'infantry')?.id).toBe(near.id);
    engineer.hp = 0;
    near.pos = { x: 25 * cs, y: 30 * cs };
    sim.addUnit('apc', 1, { x: 22 * cs, y: 30 * cs });
    expect(sim.acquireTarget(sniper.pos, 0, 30, 0, 'sniper')?.id).toBe(near.id);
  });

  it('sem o observador (metade da vida), enxerga menos', () => {
    const { sim, sniper } = setup();
    expect(sim.sightOf(sniper)).toBe(UNITS.sniper.sight);
    sniper.hp = UNITS.sniper.maxHp * 0.4;
    expect(sim.sightOf(sniper)).toBe(SNIPER.woundedSight);
  });

  it('quase não fere veículos; o fuzil antimaterial do Futuro Próximo fere mais', () => {
    const { sim, cs, sniper } = setup();
    sim.setWar(0, 1, true);
    const apc = sim.addUnit('apc', 1, { x: 26 * cs, y: 30 * cs });
    apc.order = { kind: 'move', target: { ...apc.pos } } as typeof apc.order;
    run(sim, 0.5);
    const era3 = UNITS.apc.maxHp - apc.hp;
    expect(era3).toBeCloseTo(UNITS.sniper.weapon.damage * (UNITS.sniper.weapon.vsVehicle ?? 1), 0);
    apc.hp = UNITS.apc.maxHp;
    sniper.era = 4;
    run(sim, UNITS.sniper.weapon.cooldown + 0.4);
    expect(UNITS.apc.maxHp - apc.hp).toBeCloseTo(UNITS.sniper.weapon.damage * SNIPER.antiMaterialVsVehicle, 0);
  });

  it(`limite de ${SNIPER.maxPerNation} por nação, contando a fila`, () => {
    const base = {
      buildingType: 'barracks' as const,
      level: 1,
      spec: null,
      progress: 1,
      queueLength: 0,
      resources: { supplies: 9999, food: 9999, wood: 0, stone: 0, iron: 9999, oil: 0, coal: 0, diamond: 0, jade: 0 },
      recruits: 9,
      popTotal: 0,
      popCap: 99,
      techs: null,
      militaryResearch: ['special_operations' as const],
      era: 3 as const,
    };
    expect(checkProduce('sniper', { ...base, snipers: SNIPER.maxPerNation - 1 }).blocker).toBeNull();
    expect(checkProduce('sniper', { ...base, snipers: SNIPER.maxPerNation }).blocker).toMatch(/Limite/);
    expect(checkProduce('sniper', { ...base, era: 2, snipers: 0 }).blocker).toMatch(/Requer/);
    const { sim, cs } = setup();
    sim.addUnit('sniper', 0, { x: 10 * cs, y: 10 * cs });
    expect(sim.sniperCount(0)).toBe(2);
    expect(sim.sniperCount(1)).toBe(0);
  });
});
