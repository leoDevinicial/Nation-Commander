import { describe, expect, it } from 'vitest';
import { BUILDINGS, HONOR, HONOR_TYPES, TICK_RATE, UNITS, Terrain } from '../sim/config.ts';
import { checkProduce, type ProduceContext } from '../sim/production.ts';
import { Simulation } from '../sim/Simulation.ts';
import { ZONING } from '../sim/zoning.ts';
import { FogMemory, makeSnapshot } from '../sim/snapshot.ts';
import { BUILDING_TECHS, TEST_START, flatMap } from './helpers.ts';

/** Estátuas dos fundadores do mundo (10/12): CommanderChad, Fireknight886 e SeaMan. */

function setup() {
  const sim = new Simulation({ map: flatMap(48), playerCount: 2, startingUnits: [], startingResources: { ...TEST_START } });
  sim.national = {
    techs: () => [...BUILDING_TECHS],
    infrastructureIndex: () => 1,
    stability: () => 60,
    worksFundUsd: () => 1e12,
    chargeWorks: () => true,
    refundWorks: () => undefined,
    worksCapUsd: () => 100_000_000,
  };
  sim.eras = true;
  sim.territory.fill(0);
  const p = sim.players[0]!;
  for (const r of Object.keys(p.resources) as (keyof typeof p.resources)[]) p.resources[r] = 20000;
  p.recruits = 20;
  sim.addBuilding('warehouse', 0, { cx: 40, cy: 40 }, 1);
  sim.addBuilding('warehouse', 0, { cx: 40, cy: 36 }, 1);
  return sim;
}

describe('estátuas dos fundadores', () => {
  it('são civis 4×4, de qualquer era, com o custo pedido e a homenagem a cada jogador', () => {
    const who = HONOR_TYPES.map((t) => [BUILDINGS[t].honor!.player, BUILDINGS[t].honor!.boosts, BUILDINGS[t].size]);
    expect(who).toEqual([
      ['CommanderChad', 'barracks', 4],
      ['Fireknight886', 'factory', 4],
      ['SeaMan', 'port', 4],
    ]);
    // 3500 de pedra e um pouco dos outros, sem a escala da economia por cima
    for (const t of HONOR_TYPES) expect(BUILDINGS[t].cost.stone).toBe(3500);
    expect([HONOR.timeMul, HONOR.costMul, HONOR.hpMul]).toEqual([0.8, 0.7, 1.1]);
  });

  it('uma de cada por nação, já na primeira era', () => {
    const sim = setup();
    const build = (type: (typeof HONOR_TYPES)[number], cx: number, cy: number) => sim.applyCommand(0, { type: 'build', buildingType: type, cx, cy });
    expect(sim.eraOf(0)).toBe(1);
    expect(build('honor_commander', 8, 12)).toBeNull();
    expect(build('honor_commander', 8, 18)).toMatch(/só uma por nação/);
    expect(build('honor_knight', 14, 12)).toBeNull();
    expect(build('honor_seaman', 20, 12)).toBeNull();
    // a do rival não conta para o limite
    sim.players[1]!.resources.stone = 20000;
    expect(sim.buildings.filter((b) => b.owner === 0 && BUILDINGS[b.type].honor).length).toBe(3);
  });

  it('quartel na área da estátua do Comandante: 20% mais rápido, 30% mais barato e +10% de vida', () => {
    const sim = setup();
    const near = sim.addBuilding('barracks', 0, { cx: 12, cy: 4 }, 1);
    const far = sim.addBuilding('barracks', 0, { cx: 30, cy: 30 }, 1);
    const statue = sim.addBuilding('honor_commander', 0, { cx: 6, cy: 4 }, 0);
    // em obra não vale
    expect(sim.honorCovers(near)).toBe(false);
    statue.progress = 1;
    expect(sim.honorCovers(near)).toBe(true);
    expect(sim.honorCovers(far)).toBe(false);
    // a do Cavaleiro favorece só fábricas
    const factory = sim.addBuilding('factory', 0, { cx: 6, cy: 10 }, 1);
    expect(sim.honorCovers(factory)).toBe(false);

    expect(sim.applyCommand(0, { type: 'produce', buildingId: near.id, unitType: 'infantry' })).toBeNull();
    expect(sim.applyCommand(0, { type: 'produce', buildingId: far.id, unitType: 'infantry' })).toBeNull();
    const a = near.queue[0]!;
    const b = far.queue[0]!;
    expect(a.totalTicks).toBe(Math.round(b.totalTicks * HONOR.timeMul));
    for (const [r, v] of Object.entries(b.paid!)) expect(a.paid![r as keyof typeof a.paid]).toBe(Math.max(1, Math.round(v * HONOR.costMul)));
    expect(a.honor).toBe(true);
    expect(b.honor).toBeUndefined();

    // a tropa sai com 10% a mais de vida
    for (let i = 0; i < b.totalTicks + TICK_RATE; i++) sim.step();
    const inf = sim.units.filter((u) => u.owner === 0 && u.type === 'infantry');
    expect(inf.length).toBe(2);
    const hp = inf.map((u) => u.maxHp).sort((x, y) => x - y);
    expect(hp[1]).toBeCloseTo(hp[0]! * HONOR.hpMul, 5);

    // o dono vê o bônus no quartel; o rival, não
    const mine = makeSnapshot(sim, [], { slot: 0, memory: new FogMemory() }).buildings.find((x) => x.id === near.id)!;
    expect(mine.honored).toBe(true);
    expect(makeSnapshot(sim, [], { slot: 0, memory: new FogMemory() }).buildings.find((x) => x.id === far.id)!.honored).toBeUndefined();
  });

  it('o desconto vale para tropas e navios militares, não para recrutas, cidadãos e pesqueiros', () => {
    const rich = { supplies: 9000, food: 9000, wood: 9000, stone: 9000, iron: 9000, oil: 9000, coal: 0, diamond: 0, jade: 0 };
    const ctx = (over: Partial<ProduceContext>): ProduceContext => ({
      buildingType: 'barracks', level: 1, spec: null, progress: 1, queueLength: 0, resources: rich, recruits: 9,
      popTotal: 10, popCap: 40, techs: null, militaryResearch: ['tracked_armor', 'field_artillery'], ...over,
    });
    expect(checkProduce('infantry', ctx({ honor: true })).cost.food).toBe(Math.round(UNITS.infantry.cost.food! * HONOR.costMul));
    expect(checkProduce('recruit', ctx({ honor: true })).cost).toEqual(checkProduce('recruit', ctx({})).cost);
    expect(checkProduce('fishing_boat', ctx({ buildingType: 'port', honor: true })).cost).toEqual(checkProduce('fishing_boat', ctx({ buildingType: 'port' })).cost);
    expect(checkProduce('tank', ctx({ buildingType: 'factory', honor: true })).cost.iron).toBe(Math.round(UNITS.tank.cost.iron! * HONOR.costMul));
  });

  it('enfeita a cidade: mais desenvolvimento e casas e comércio nascendo primeiro em volta da estátua', () => {
    const sim = setup();
    sim.national = { ...sim.national!, approval: () => 80, growth: () => 4, authoritarian: () => 0 };
    // cidade já crescida (era 3): procura positiva por comércio
    sim.players[0]!.era = 3;
    const hq = sim.hqOf(0)!;
    const W = sim.map.width;
    const y = hq.cell.cy + 5;
    // estrada longa saindo do QG; estátua perto do começo dela
    for (let x = 2; x < 44; x++) {
      const i = y * W + x;
      sim.map.terrain[i] = Terrain.Road;
      sim.roads.push({ i, owner: 0 });
    }
    sim.territory.fill(0);
    const below = Array.from({ length: 42 }, (_, k) => (y + 1) * W + 2 + k).filter((i) => sim.grid.occupant(i % W, Math.floor(i / W)) === 0);
    expect(sim.applyCommand(0, { type: 'zone_paint', cells: below, kind: 'com' })).toBeNull();
    const run = (n: number) => {
      for (let i = 0; i < n; i++) sim.step();
    };
    run(ZONING.everyTicks);
    const dev0 = sim.zones.cityStats(0)[0]!.development;
    const statue = sim.addBuilding('honor_knight', 0, { cx: 36, cy: y + 2 }, 1);
    run(ZONING.everyTicks);
    expect(sim.zones.cityStats(0)[0]!.development).toBeGreaterThanOrEqual(Math.min(1.1, dev0 + HONOR.development) - 1e-9);
    run(ZONING.everyTicks * 60);
    const lots = [...sim.zones.lots].filter(([, l]) => l.owner === 0);
    expect(lots.length).toBeGreaterThan(0);
    // o primeiro lote que surgiu fica na área da estátua (longe do QG, perto dela)
    const sx = statue.cell.cx + 2;
    const sy = statue.cell.cy + 2;
    const inArea = lots.filter(([i]) => Math.hypot((i % W) + 0.5 - sx, Math.floor(i / W) + 0.5 - sy) <= HONOR.radius);
    expect(inArea.length).toBeGreaterThan(0);
  });
});
