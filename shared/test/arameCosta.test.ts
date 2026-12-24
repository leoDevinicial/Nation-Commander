import { describe, expect, it } from 'vitest';
import { BUILDINGS, TICK_RATE, UNITS, WIRE, type UnitType } from '../sim/config.ts';
import { Simulation } from '../sim/Simulation.ts';
import { Terrain } from '../sim/config.ts';
import { flatMap, TEST_START } from './helpers.ts';

function war(map = flatMap(64)) {
  const sim = new Simulation({ map, playerCount: 2, startingUnits: [], allAtWar: true, startingResources: TEST_START });
  sim.eras = true;
  sim.countries = ['W1-GBR', 'W1-DEU'];
  return sim;
}

/** Quanto a tropa anda em `secs` segundos atravessando (ou não) uma faixa de arame do jogador 0. */
function cross(type: UnitType, owner: 0 | 1, wire: boolean, secs = 4) {
  const sim = war();
  const cs = sim.map.cellSize;
  // faixa larga: dar a volta sai mais caro que atravessar
  const cells = wire ? Array.from({ length: 41 }, (_, i) => sim.addBuilding('barbed_wire', 0, { cx: 30, cy: 12 + i }, 1)) : [];
  const u = sim.addUnit(type, owner, { x: 29.8 * cs, y: 32.5 * cs });
  sim.applyCommand(owner, { type: 'move', unitIds: [u.id], x: 36 * cs, y: 32.5 * cs });
  const x0 = u.pos.x;
  for (let i = 0; i < secs * TICK_RATE; i++) sim.step();
  return { went: u.pos.x - x0, sim, u, cells };
}

describe('Arame Farpado (Grande Guerra)', () => {
  it('segura a infantaria inimiga sem fechar a passagem; a própria passa', () => {
    const free = cross('infantry', 1, false, 1.5).went;
    const foe = cross('infantry', 1, true, 1.5).went;
    const own = cross('infantry', 0, true, 1.5).went;
    expect(foe).toBeGreaterThan(0.3);
    expect(foe).toBeLessThan(free * 0.45);
    expect(own).toBeGreaterThan(foe * 1.5);
    expect(cross('infantry', 1, true, 14).went).toBeGreaterThan(2 * 2);
  });

  it('o tanque inimigo esmaga a célula por onde passa; o próprio, não', () => {
    const foe = cross('tank', 1, true, 8);
    expect(foe.sim.buildings.filter((b) => b.type === 'barbed_wire').length).toBeLessThan(foe.cells.length);
    expect(foe.went).toBeGreaterThan(8);
    const own = cross('tank', 0, true, 8);
    expect(own.sim.buildings.filter((b) => b.type === 'barbed_wire').length).toBe(own.cells.length);
  });

  it('ninguém gasta bala nele sozinho e o limite por nação vale', () => {
    const sim = war();
    const w = sim.addBuilding('barbed_wire', 0, { cx: 30, cy: 30 }, 1);
    sim.addUnit('infantry', 1, { x: w.pos.x + 4, y: w.pos.y });
    for (let i = 0; i < 5 * TICK_RATE; i++) sim.step();
    expect(w.hp).toBe(w.maxHp);
    for (let i = 1; i < BUILDINGS.barbed_wire.perNation!; i++) sim.addBuilding('barbed_wire', 0, { cx: i % 60, cy: 50 + Math.floor(i / 60) }, 1);
    expect(sim.placementError(0, 'barbed_wire', { cx: 10, cy: 10 })).toMatch(/limite de 60/);
    expect(WIRE.footMul).toBeLessThan(WIRE.ownMul);
  });

  it('a célula volta a ser livre quando o arame cai, e o salvamento guarda a passagem', () => {
    const sim = war();
    const w = sim.addBuilding('barbed_wire', 0, { cx: 30, cy: 30 }, 1);
    expect(sim.grid.isPassable(30, 30)).toBe(true);
    const back = Simulation.deserialize(sim.serialize());
    expect(back.grid.isPassable(30, 30)).toBe(true);
    expect(back.grid.occupant(30, 30)).toBe(w.id);
    w.hp = 0;
    sim.step();
    expect(sim.grid.occupant(30, 30)).toBe(0);
    expect(sim.grid.wire.size).toBe(0);
  });
});

describe('Canhão de Costa (Grande Guerra)', () => {
  const coast = () => {
    const map = flatMap(64);
    for (let y = 0; y < 64; y++) for (let x = 34; x < 64; x++) map.terrain[y * 64 + x] = Terrain.Water;
    const sim = war(map);
    const gun = sim.addBuilding('coast_gun', 0, { cx: 31, cy: 30 }, 1);
    return { sim, gun, cs: map.cellSize };
  };

  it('atira em navio, nunca em tropa nem em submarino', () => {
    const hurt = (type: UnitType, dx: number) => {
      const { sim, gun, cs } = coast();
      const foe = sim.addUnit(type, 1, { x: gun.pos.x + dx * cs, y: gun.pos.y });
      const full = foe.hp;
      for (let i = 0; i < 6 * TICK_RATE; i++) sim.step();
      return full - foe.hp;
    };
    expect(hurt('frigate', 7)).toBeGreaterThan(100);
    expect(hurt('submarine', 7)).toBe(0);
    expect(hurt('infantry', -5)).toBe(0);
  });

  it('alcança mais que o contratorpedeiro e menos que o encouraçado; só na beira do mar', () => {
    const r = BUILDINGS.coast_gun.weapon!.range;
    expect(r).toBeGreaterThan(UNITS.frigate.weapon.range);
    expect(r).toBeLessThan(UNITS.battleship.weapon.range);
    const { sim } = coast();
    sim.territory.fill(0);
    for (const k of ['stone', 'iron', 'supplies', 'wood'] as const) sim.players[0]!.resources[k] = 5000;
    expect(sim.placementError(0, 'coast_gun', { cx: 10, cy: 10 })).toMatch(/margem da água/);
    expect(sim.placementError(0, 'coast_gun', { cx: 32, cy: 20 })).toBeNull();
  });
});
