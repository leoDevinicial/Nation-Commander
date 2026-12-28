import { describe, expect, it } from 'vitest';
import { BUILDINGS, OFFSHORE, TICK_RATE, Terrain, UNITS, type BuildingType } from '../sim/config.ts';
import { generateMatchMap } from '../sim/matchMap.ts';
import { FUEL_PLANT, POWER_GEN } from '../sim/power.ts';
import { Simulation, type NationalLink } from '../sim/Simulation.ts';
import type { Building, Cell, MapData } from '../sim/types.ts';
import { buildingDayUsd } from '../strategic/treasury.ts';
import { BUILDING_TECHS, TEST_START, flatMap } from './helpers.ts';

/** Petróleo no mar e termelétrica a combustível (3.6.0, docs/PETROLEO_NO_MAR_E_ENERGIA.md). */

const HOME: Cell = { cx: 12, cy: 6 };
const FAR: Cell = { cx: 30, cy: 24 };

/** Mar a leste da base do jogador 0 (a base inimiga fica na outra margem). */
function seaMap(): MapData {
  const m = flatMap(48, (set) => {
    for (let y = 0; y < 48; y++) for (let x = 9; x < 40; x++) set(x, y, Terrain.Water);
  });
  return { ...m, resourceNodes: [{ cx: 5, cy: 9 }], seaNodes: [HOME, FAR] };
}

const run = (s: Simulation, ticks: number) => {
  for (let i = 0; i < ticks; i++) s.step();
};

function sim(over: { war?: boolean; power?: boolean } = {}) {
  const s = new Simulation({ map: seaMap(), playerCount: 2, startingUnits: [], allAtWar: over.war ?? true, startingResources: { ...TEST_START, coal: 200 }, ...(over.power ? { power: true } : {}) });
  s.hqOf(0)!.level = 3;
  s.players[0]!.citizens = 40;
  s.players[0]!.resources.iron = 500;
  s.players[0]!.resources.supplies = 900;
  return s;
}

const add = (s: Simulation, type: BuildingType, slot: number, cell: Cell): Building => {
  const b = s.addBuilding(type, slot, cell, 1);
  b.workers = b.workerTarget = BUILDINGS[type].workers ?? 0;
  return b;
};
const own = (s: Simulation, c: Cell, slot: number) => {
  for (let y = c.cy - 1; y < c.cy + 3; y++) for (let x = c.cx - 1; x < c.cx + 3; x++) s.territory[y * s.map.width + x] = slot;
};

describe('campos de petróleo no mar', () => {
  it('existem só nos mapas com mar, ao menos um por nação, na água e iguais para a mesma semente', () => {
    for (const type of ['ocean', 'islands'] as const)
      for (const n of [2, 4]) {
        const m = generateMatchMap(7, { nations: n, type });
        expect(m.seaNodes!.length, `${type}/${n}`).toBeGreaterThanOrEqual(n);
        for (const c of m.seaNodes!)
          for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) expect(m.terrain[(c.cy + dy) * m.width + c.cx + dx]).toBe(Terrain.Water);
        expect(generateMatchMap(7, { nations: n, type }).seaNodes).toEqual(m.seaNodes);
      }
    expect(generateMatchMap(7, { nations: 2, type: 'desert' }).seaNodes ?? []).toEqual([]);
  });

  it('pede Porto pronto; nas próprias águas basta ele; fora, um navio por perto', () => {
    const s = sim();
    own(s, HOME, 0);
    expect(s.buildBlocker(0, 'oil_platform')).toMatch(/Porto/);
    add(s, 'port', 0, { cx: 6, cy: 13 });
    own(s, HOME, 0);
    expect(s.placementError(0, 'oil_platform', HOME)).toBeNull();
    expect(s.placementError(0, 'oil_platform', { cx: 20, cy: 20 })).toMatch(/campo de petróleo no mar|leve um navio/);
    expect(s.placementError(0, 'oil_platform', FAR)).toMatch(/leve um navio/);
    s.addUnit('transport_ship', 0, { x: (FAR.cx - 3) * s.map.cellSize, y: FAR.cy * s.map.cellSize });
    expect(s.placementError(0, 'oil_platform', FAR)).toBeNull();
    // água de um país em paz com o meu não é de ninguém mais; em guerra, vale
    own(s, FAR, 1);
    expect(s.placementError(0, 'oil_platform', FAR)).toBeNull();
    const calm = sim({ war: false });
    add(calm, 'port', 0, { cx: 6, cy: 13 });
    calm.addUnit('transport_ship', 0, { x: (FAR.cx - 3) * calm.map.cellSize, y: FAR.cy * calm.map.cellSize });
    own(calm, FAR, 1);
    expect(calm.placementError(0, 'oil_platform', FAR)).toMatch(/Águas de outra nação/);
  });

  it('nada de terra vai no mar e o poço comum não vai no campo do mar', () => {
    const s = sim();
    own(s, HOME, 0);
    expect(s.placementError(0, 'oil_well', HOME)).not.toBeNull();
    expect(s.placementError(0, 'house', HOME)).not.toBeNull();
  });

  it('extrai para qualquer tanque do país, rende mais que o poço e o campo acaba', () => {
    const s = sim();
    add(s, 'port', 0, { cx: 6, cy: 13 });
    const p = add(s, 'oil_platform', 0, FAR);
    run(s, TICK_RATE);
    expect(p.status).toBe('no_tank');
    add(s, 'oil_tank', 0, { cx: 2, cy: 12 });
    const before = s.players[0]!.resources.oil;
    run(s, TICK_RATE * 10);
    expect(p.status).toBe('ok');
    expect(s.players[0]!.resources.oil).toBeGreaterThan(before + 30);
    expect(s.deposits.deposits[p.depositId!]!.initial).toBe(OFFSHORE.deposit);
    expect(buildingDayUsd('oil_platform', { era: 2, scale: 1 }).net).toBeGreaterThan(buildingDayUsd('oil_well', { era: 2, scale: 1 }).net);
  });

  it('o navio contorna a plataforma e o submarino a acerta', () => {
    const s = sim();
    add(s, 'oil_platform', 1, FAR);
    const cs = s.map.cellSize;
    const ship = s.addUnit('frigate', 0, { x: (FAR.cx - 6) * cs, y: (FAR.cy + 1) * cs });
    expect(s.applyCommand(0, { type: 'move', unitIds: [ship.id], x: (FAR.cx + 8) * cs, y: (FAR.cy + 1) * cs })).toBeNull();
    let inside = 0;
    for (let i = 0; i < TICK_RATE * 40; i++) {
      s.step();
      if (ship.pos.x > FAR.cx * cs && ship.pos.x < (FAR.cx + 2) * cs && ship.pos.y > FAR.cy * cs && ship.pos.y < (FAR.cy + 2) * cs) inside++;
    }
    expect(inside).toBe(0);
  });

  it('o submarino acerta a plataforma', () => {
    const s = sim();
    const p = add(s, 'oil_platform', 1, FAR);
    const cs = s.map.cellSize;
    const sub = s.addUnit('submarine', 0, { x: (FAR.cx - 4) * cs, y: (FAR.cy + 1) * cs });
    run(s, 2);
    const hp = p.hp;
    expect(UNITS.submarine.submarine).toBeTruthy();
    expect(s.applyCommand(0, { type: 'attack', unitIds: [sub.id], targetId: p.id })).toBeNull();
    run(s, TICK_RATE * 20);
    expect(p.hp).toBeLessThan(hp);
  });

  it('partida salva sem os campos do mar abre normalmente', () => {
    const s = sim();
    const copy = Simulation.deserialize(s.serialize());
    expect(copy.map.seaNodes).toEqual([HOME, FAR]);
    const old = JSON.parse(s.serialize()) as { map: Record<string, unknown> };
    delete old.map.seaNodes;
    expect(() => run(Simulation.deserialize(JSON.stringify(old)), 20)).not.toThrow();
  });
});

describe('termelétrica a combustível', () => {
  const plant = (s: Simulation) => s.buildings.find((b) => b.type === 'coal_plant' && b.owner === 0)!;
  const national = (techs: string[]): NationalLink => ({ techs: () => techs, infrastructureIndex: () => 1, stability: () => 60, worksFundUsd: () => 1e9, chargeWorks: () => true, refundWorks: () => {} });

  it('a melhoria pede a pesquisa de refino', () => {
    const s = sim({ power: true });
    s.national = national(BUILDING_TECHS.filter((t) => t !== 'oil_refining'));
    expect(s.upgradePlan(plant(s), null).requirements.some((r) => !r.met && /pesquisa/i.test(r.label))).toBe(true);
    s.national = national(BUILDING_TECHS);
    expect(s.upgradePlan(plant(s), null).requirements.some((r) => !r.met && /pesquisa/i.test(r.label))).toBe(false);
  });

  it('gera muito mais, gasta o Combustível aos poucos e volta ao carvão quando ele acaba', () => {
    const s = sim({ power: true });
    const b = plant(s);
    const gen = () => s.powerInfo[0]!.supply;
    run(s, TICK_RATE * 2);
    expect(gen()).toBe(POWER_GEN.coal_plant!.gen);
    b.level = FUEL_PLANT.level;
    s.players[0]!.goods = { fuel: 50, steel: 0 };
    for (const [x, y] of [[2, 8], [5, 8]] as const) add(s, 'barracks', 0, { cx: x, cy: y });
    const coal = s.players[0]!.resources.coal;
    run(s, TICK_RATE * 60);
    expect(gen()).toBe(FUEL_PLANT.gen);
    expect(s.players[0]!.goods!.fuel).toBeLessThan(50);
    expect(s.players[0]!.goods!.fuel).toBeGreaterThan(20);
    expect(s.players[0]!.resources.coal).toBeGreaterThanOrEqual(coal);
    s.players[0]!.goods!.fuel = 0;
    run(s, TICK_RATE * 2);
    expect(gen()).toBe(POWER_GEN.coal_plant!.gen);
    // com umas gotas não religa (a luz piscaria); com um pouco guardado, sim
    s.players[0]!.goods!.fuel = FUEL_PLANT.restart - 4;
    run(s, TICK_RATE * 2);
    expect(gen()).toBe(POWER_GEN.coal_plant!.gen);
    s.players[0]!.goods!.fuel = FUEL_PLANT.restart + 4;
    run(s, TICK_RATE * 2);
    expect(gen()).toBe(FUEL_PLANT.gen);
  });

  it('com a rede apertada, a Refinaria que abastece a usina é a última a ficar sem luz', () => {
    const s = sim({ power: true });
    for (const [x, y] of [[2, 8], [5, 8], [2, 11], [5, 11], [2, 14], [5, 14], [2, 17], [5, 17], [2, 20]] as const) add(s, 'barracks', 0, { cx: x, cy: y });
    for (let y = 4; y < 24; y++) { s.roads.push({ i: y * s.map.width + 1, owner: 0 }); s.map.terrain[y * s.map.width + 1] = Terrain.Road; }
    const ref = add(s, 'refinery', 0, { cx: 5, cy: 20 });
    run(s, TICK_RATE * 2);
    expect(s.powerInfo[0]!.supply).toBeLessThan(s.powerInfo[0]!.demand);
    expect(s.hasLight(ref)).toBe(false);
    plant(s).level = FUEL_PLANT.level;
    run(s, TICK_RATE * 2);
    expect(s.hasLight(ref)).toBe(true);
  });
});
