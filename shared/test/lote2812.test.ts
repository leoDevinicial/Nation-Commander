import { describe, expect, it } from 'vitest';
import { parseCommand } from '../sim/commands.ts';
import { TICK_RATE, type BuildingType, type UnitType } from '../sim/config.ts';
import { POWER, REFINERY_POWER } from '../sim/power.ts';
import { Simulation } from '../sim/Simulation.ts';
import { FogMemory, makeSnapshot } from '../sim/snapshot.ts';
import type { Building, Cell } from '../sim/types.ts';
import { TEST_START, flatMap } from './helpers.ts';

/** Lote de 28/12 (3.5.4): visão do próprio território, blindado de 1914 e refinaria gerando energia. */
const run = (s: Simulation, ticks: number) => {
  for (let i = 0; i < ticks; i++) s.step();
};
const force = (s: Simulation, type: BuildingType, cell: Cell): Building =>
  (s as unknown as { addBuilding: (t: BuildingType, o: number, c: Cell, p: number) => Building }).addBuilding(type, 0, cell, 1);

describe('visão do próprio território', () => {
  /** Uma célula do país 0 fora do alcance da visão de tudo o que é dele. */
  function blindSpot(s: Simulation) {
    const cs = s.map.cellSize;
    for (let i = 0; i < s.territory.length; i++) {
      if (s.territory[i] !== 0) continue;
      const p = { x: ((i % s.map.width) + 0.5) * cs, y: (Math.floor(i / s.map.width) + 0.5) * cs };
      if ([...s.entities.values()].every((e) => e.owner !== 0 || Math.hypot(e.pos.x - p.x, e.pos.y - p.y) > s.sightOf(e) + 1)) return p;
    }
    return null;
  }
  const setup = () => {
    const s = new Simulation({ map: flatMap(60), playerCount: 2, startingUnits: [] });
    force(s, 'tower', { cx: 12, cy: 12 });
    s.step();
    // o território inteiro em volta: garante terra própria longe de qualquer construção
    for (let y = 0; y < 34; y++) for (let x = 0; x < 34; x++) s.territory[y * s.map.width + x] = 0;
    return s;
  };

  it('mostra a tropa inimiga dentro dele, mesmo longe das construções, e não fora dele', () => {
    const s = setup();
    const p = blindSpot(s)!;
    expect(p).not.toBeNull();
    const foe = s.addUnit('infantry', 1, p);
    const away = s.addUnit('infantry', 1, { x: 80, y: 40 });
    s.setWar(0, 1, true);
    const ids = makeSnapshot(s, [], { slot: 0, memory: new FogMemory() }).units.map((u) => u.id);
    expect(ids).toContain(foe.id);
    expect(s.territory[20 * s.map.width + 40]).not.toBe(0);
    expect(ids).not.toContain(away.id);
  });

  it('o espião continua escondido', () => {
    const s = setup();
    const spy = s.addUnit('spy', 1, blindSpot(s)!);
    expect(s.canSee(0, spy)).toBe(false);
  });
});

describe('blindado de 1914', () => {
  const duel = (countries: string[], type: UnitType, n: number) => {
    const s = new Simulation({ map: flatMap(60), playerCount: 2, startingUnits: [] });
    s.countries = countries;
    s.setWar(0, 1, true);
    const car = s.addUnit('apc', 0, { x: 40, y: 60 });
    const foes = Array.from({ length: n }, (_, i) => s.addUnit(type, 1, { x: 58, y: 60 + (i - n / 2) * 1.4 }));
    s.applyCommand(0, { type: 'attack_move', unitIds: [car.id], x: 58, y: 60 });
    s.applyCommand(1, { type: 'attack_move', unitIds: foes.map((f) => f.id), x: 40, y: 60 });
    for (let t = 0; t < 90 * TICK_RATE && car.hp > 0 && foes.some((f) => f.hp > 0); t++) s.step();
    return car.hp > 0;
  };
  it('vence um soldado e perde para três; o de hoje segue igual', () => {
    expect(duel(['W1-GBR', 'W1-DEU'], 'infantry', 1)).toBe(true);
    expect(duel(['W1-GBR', 'W1-DEU'], 'infantry', 3)).toBe(false);
    expect(duel(['BRA', 'ARG'], 'infantry', 3)).toBe(true);
  });
});

describe('refinaria como usina', () => {
  function setup() {
    const s = new Simulation({ map: flatMap(), playerCount: 2, startingUnits: [], startingResources: { ...TEST_START, oil: 100, coal: 0 }, power: true });
    const r = force(s, 'refinery', { cx: 8, cy: 6 });
    const b = force(s, 'barracks', { cx: 6, cy: 6 });
    s.applyCommand(0, { type: 'set_workers', buildingId: r.id, count: 3 });
    run(s, POWER.everyTicks + 1);
    return { s, r, b };
  }

  it('sem carvão, gera energia, acende o quartel, queima óleo e para de refinar', () => {
    const { s, r, b } = setup();
    expect(s.isPowered(b)).toBe(false);
    expect(s.applyCommand(0, { type: 'refinery_power', buildingId: r.id, on: true })).toBeNull();
    run(s, POWER.everyTicks + 1);
    expect(s.powerGen(r)).toBeCloseTo(REFINERY_POWER.gen);
    expect(s.isPowered(b)).toBe(true);
    const oil = s.players[0]!.resources.oil;
    run(s, 30 * TICK_RATE);
    expect(s.players[0]!.resources.oil).toBeLessThan(oil);
    expect(s.players[0]!.goods?.fuel ?? 0).toBe(0);
    const mine = makeSnapshot(s, [], { slot: 0, memory: new FogMemory() }).buildings.find((x) => x.id === r.id)!;
    expect(mine.generating).toBe(true);
    // sem óleo, para
    s.players[0]!.resources.oil = 0;
    run(s, POWER.everyTicks + 1);
    expect(s.isPowered(b)).toBe(false);
    // de volta ao refino
    expect(s.applyCommand(0, { type: 'refinery_power', buildingId: r.id, on: false })).toBeNull();
    expect(s.powerGen(r)).toBe(0);
  });

  it('só o dono manda, só numa refinaria, e o pedido é validado', () => {
    const { s, r, b } = setup();
    expect(s.applyCommand(1, { type: 'refinery_power', buildingId: r.id, on: true })).toMatch(/inválido/);
    expect(s.applyCommand(0, { type: 'refinery_power', buildingId: b.id, on: true })).toMatch(/refinaria/);
    expect(parseCommand({ type: 'refinery_power', buildingId: r.id, on: 1 })).toBeNull();
    expect(parseCommand({ type: 'refinery_power', buildingId: r.id, on: true })).toEqual({ type: 'refinery_power', buildingId: r.id, on: true });
  });

  it('continua gerando depois de salvar e reabrir', () => {
    const { s, r } = setup();
    s.applyCommand(0, { type: 'refinery_power', buildingId: r.id, on: true });
    const back = Simulation.deserialize(JSON.parse(JSON.stringify(s.serialize())));
    expect(back.buildings.find((x) => x.id === r.id)!.generating).toBe(true);
  });
});
