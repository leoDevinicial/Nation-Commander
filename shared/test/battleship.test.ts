import { describe, expect, it } from 'vitest';
import { TICK_RATE, Terrain, UNITS, emptyStockpile, type UnitType } from '../sim/config.ts';
import { checkProduce } from '../sim/production.ts';
import { Simulation } from '../sim/Simulation.ts';
import { canHit } from '../sim/targeting.ts';
import { flatMap } from './helpers.ts';

const run = (sim: Simulation, seconds: number) => {
  for (let i = 0; i < seconds * TICK_RATE; i++) sim.step();
};

/** Mapa 48×48 com mar a leste; `epoch` decide se a partida é da Grande Guerra. */
function sea(epoch: boolean) {
  const map = flatMap(48, (set) => {
    for (let y = 0; y < 48; y++) for (let x = 20; x < 48; x++) if (!(y > 38 && x > 38)) set(x, y, Terrain.Water);
  });
  map.spawns = [
    { cx: 6, cy: 6 },
    { cx: 43, cy: 43 },
  ];
  const sim = new Simulation({ map, playerCount: 2, startingUnits: [] });
  sim.countries = epoch ? ['W1-GBR', 'W1-DEU'] : ['BRA', 'ARG'];
  sim.setWar(0, 1, true);
  const at = (cx: number, cy: number) => sim.grid.cellCenter({ cx, cy });
  return { sim, at };
}

const port = (epoch?: boolean) =>
  checkProduce('battleship', {
    buildingType: 'port',
    level: 5,
    spec: null,
    progress: 1,
    queueLength: 0,
    resources: Object.fromEntries(Object.keys(emptyStockpile()).map((k) => [k, 9999])) as ReturnType<typeof emptyStockpile>,
    recruits: 50,
    popTotal: 10,
    popCap: 200,
    techs: ['naval_warfare'],
    militaryResearch: [],
    era: 1,
    ...(epoch === undefined ? {} : { epoch }),
  } as Parameters<typeof checkProduce>[1]).blocker;

describe('encouraçado (só na Grande Guerra)', () => {
  it('o servidor só aceita produzir numa partida da Grande Guerra', () => {
    expect(port(true)).toBeNull();
    expect(port(false)).toContain('Grande Guerra');
    expect(port()).toContain('Grande Guerra');
    expect(sea(true).sim.greatWar).toBe(true);
    expect(sea(false).sim.greatWar).toBe(false);
  });

  it('é o navio mais lento do jogo, custa mais que duas fragatas e atira mais longe', () => {
    const sum = (t: UnitType) => Object.values(UNITS[t].cost).reduce((a, b) => a + (b ?? 0), 0);
    expect(sum('battleship')).toBeGreaterThan(sum('frigate') * 2);
    expect(UNITS.battleship.speed).toBeLessThan(UNITS.aircraft_carrier.speed);
    expect(UNITS.battleship.weapon.range).toBeGreaterThan(UNITS.frigate.weapon.range);
  });

  it('afunda navio e bombardeia a costa, mas não alcança o submarino, que o fere', () => {
    const { sim, at } = sea(true);
    const ship = sim.addUnit('battleship', 0, at(28, 20));
    const frigate = sim.addUnit('frigate', 1, at(34, 20));
    const sub = sim.addUnit('submarine', 1, at(30, 24));
    expect(canHit('battleship', frigate)).toBe(true);
    expect(canHit('battleship', sim.hqOf(1)!)).toBe(true);
    expect(canHit('battleship', sub)).toBe(false);
    run(sim, 45);
    expect(frigate.hp).toBeLessThanOrEqual(0);
    expect(sub.hp).toBe(sub.maxHp);
    expect(ship.hp).toBeLessThan(ship.maxHp);
  });
});

describe('navio no Sandbox', () => {
  const spawn = (epoch: boolean, unitType: UnitType) => {
    const { sim, at } = sea(epoch);
    (sim as unknown as { sandbox: object }).sandbox = { slots: [0], instant: true, aiActive: false, reveal: true };
    const p = at(26, 20);
    const err = sim.applyCommand(0, { type: 'sandbox_spawn', unitType, x: p.x, y: p.y, count: 1, enemy: false, maxed: false });
    return { err, unit: sim.units.find((u) => u.type === unitType), sim };
  };

  it('nasce na água', () => {
    const { err, unit, sim } = spawn(false, 'frigate');
    expect(err).toBeNull();
    const c = sim.grid.worldToCell(unit!.pos);
    expect(sim.map.terrain[c.cy * sim.map.width + c.cx]).toBe(Terrain.Water);
  });

  it('o encouraçado é recusado fora da Grande Guerra', () => {
    expect(spawn(false, 'battleship').err).toContain('Grande Guerra');
    expect(spawn(true, 'battleship').err).toBeNull();
  });
});
