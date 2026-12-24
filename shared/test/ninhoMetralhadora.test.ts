import { describe, expect, it } from 'vitest';
import { BUILDINGS, TICK_RATE, UNITS, type UnitType } from '../sim/config.ts';
import { Simulation } from '../sim/Simulation.ts';
import type { SimEvent } from '../sim/types.ts';
import { flatMap, TEST_START } from './helpers.ts';

/** Um ninho pronto em (30, 30) e uma tropa inimiga a `dx`, `dy` células dele. */
function match(type: UnitType, dx: number, dy: number, epoch = true) {
  const sim = new Simulation({ map: flatMap(64), playerCount: 2, startingUnits: [], allAtWar: true, startingResources: TEST_START });
  sim.eras = true;
  sim.countries = epoch ? ['W1-GBR', 'W1-DEU'] : ['BRA', 'ARG'];
  const nest = sim.addBuilding('mg_nest', 0, { cx: 30, cy: 30 }, 1);
  const cs = sim.map.cellSize;
  const foe = sim.addUnit(type, 1, { x: nest.pos.x + dx * cs, y: nest.pos.y + dy * cs });
  const run = (secs: number) => {
    const shots: SimEvent[] = [];
    for (let i = 0; i < secs * TICK_RATE; i++) {
      sim.step();
      shots.push(...sim.drainEvents().filter((e) => e.type === 'shot' && e.attackerId === nest.id));
    }
    return shots;
  };
  return { sim, nest, foe, run };
}

describe('Ninho de Metralhadora (Grande Guerra)', () => {
  it('só existe no modo', () => {
    expect(match('infantry', 20, 20, false).sim.placementError(0, 'mg_nest', { cx: 10, cy: 10 })).toMatch(/Grande Guerra/);
    expect(match('infantry', 20, 20).sim.placementError(0, 'mg_nest', { cx: 10, cy: 10 }) ?? '').not.toMatch(/Grande Guerra/);
  });

  it('usa a arma da equipe móvel e atira para todos os lados, sem montar', () => {
    expect(BUILDINGS.mg_nest.weapon).toEqual(UNITS.machine_gun.weapon);
    for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]] as const) expect(match('infantry', dx, dy).run(1).length).toBeGreaterThan(0);
  });

  it('derruba infantaria e quase não fere veículo', () => {
    const hurt = (type: UnitType) => {
      const m = match(type, 3, 0);
      const full = m.foe.hp;
      m.run(1.5);
      return full - m.foe.hp;
    };
    const foot = hurt('infantry');
    const tank = hurt('tank');
    expect(foot).toBeGreaterThan(30);
    expect(tank).toBeGreaterThan(0);
    expect(tank).toBeLessThan(foot * 0.25);
  });
});
