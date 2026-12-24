import { describe, expect, it } from 'vitest';
import { Simulation } from '../sim/Simulation.ts';
import { generateMatchMap } from '../sim/matchMap.ts';
import { findPath } from '../sim/pathfinding/AStar.ts';

describe('viagens longas (24/12)', () => {
  it('40 tropas juntas atravessam os mapas grandes por terra e chegam ao mesmo lugar', () => {
    for (const type of ['ocean', 'continental'] as const) {
      const sim = new Simulation({ map: generateMatchMap(3, { nations: 6, type }), playerCount: 6, allAtWar: true });
      const g = sim.grid;
      const from = g.cellCenter(sim.map.spawns[0]!);
      const goal = g.cellCenter(sim.map.spawns[3]!);
      const troops = Array.from({ length: 40 }, (_, i) => sim.addUnit('infantry', 0, { x: from.x + (i % 7), y: from.y + Math.floor(i / 7) }));
      expect(findPath(g, g.nearestPassable(sim.map.spawns[0]!, 8)!, g.nearestPassable(sim.map.spawns[3]!, 8)!, { maxExpanded: 6000 })).toBeNull();
      expect(sim.applyCommand(0, { type: 'move', unitIds: troops.map((u) => u.id), x: goal.x, y: goal.y })).toBeNull();
      for (const u of troops) {
        expect(u.order.kind).toBe('move');
        const end = u.path[u.path.length - 1]!;
        expect(Math.hypot(end.x - goal.x, end.y - goal.y) / sim.map.cellSize).toBeLessThan(20);
      }
    }
  });
});
