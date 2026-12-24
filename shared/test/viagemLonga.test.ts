import { describe, expect, it } from 'vitest';
import { Simulation } from '../sim/Simulation.ts';
import { TacticalAI } from '../sim/TacticalAI.ts';
import { generateMatchMap } from '../sim/matchMap.ts';
import { findPath } from '../sim/pathfinding/AStar.ts';
import { NO_OWNER } from '../sim/territory.ts';

const europe = (a: string, b: string, seed = 3) => {
  const countries = [`W1-${a}`, `W1-${b}`];
  const sim = new Simulation({ map: generateMatchMap(seed, { nations: 2, type: 'europe', countries }), playerCount: 2 });
  sim.countries = countries;
  sim.eras = true;
  return sim;
};

describe('viagens longas e encontro no mapa Europa (24/12)', () => {
  it('navios em grupo aceitam uma rota que passa do orçamento da busca comum, sempre pela água', () => {
    const sim = europe('AUS', 'DEU');
    const g = sim.grid;
    const W = sim.map.width;
    g.naval = true;
    const sea: number[] = [];
    for (let i = 0; i < W * sim.map.height; i += 37) if (g.isPassable(i % W, Math.floor(i / W))) sea.push(i);
    const cell = (i: number) => ({ cx: i % W, cy: Math.floor(i / W) });
    const from = cell(sea[0]!);
    const to = sea.map(cell).find((c) => !findPath(g, from, c, { maxExpanded: 6000 }) && findPath(g, from, c));
    g.naval = false;
    expect(to).toBeDefined();
    const at = sim.grid.cellCenter(from);
    const ships = [0, 1, 2].map(() => sim.addUnit('transport_ship', 0, { ...at }));
    const goal = sim.grid.cellCenter(to!);
    expect(sim.applyCommand(0, { type: 'move', unitIds: ships.map((s) => s.id), x: goal.x, y: goal.y })).toBeNull();
    g.naval = true;
    for (const s of ships) {
      expect(s.order.kind).toBe('move');
      const end = g.worldToCell(s.path[s.path.length - 1]!);
      expect(Math.hypot(end.cx - to!.cx, end.cy - to!.cy)).toBeLessThan(12);
      for (const p of s.path) {
        const c = g.worldToCell(p);
        expect(g.isPassable(c.cx, c.cy)).toBe(true);
      }
    }
    g.naval = false;
  });

  it('no jogo normal, 40 tropas juntas atravessam os mapas grandes por terra e chegam ao mesmo lugar', () => {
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

  it('a IA manda um navio parado à costa de quem ainda não encontrou, sem entrar no território dele', () => {
    const sim = europe('AUS', 'DEU');
    const ai = new TacticalAI(0);
    const coast = sim.coastNear(sim.hqOf(0)!.pos)!;
    const ship = sim.addUnit('transport_ship', 0, { ...coast });
    expect(sim.hasMet(0, 1)).toBe(false);
    const move = ai.think(sim).find((c) => c.type === 'move' && c.unitIds.includes(ship.id));
    expect(move?.type).toBe('move');
    if (move?.type !== 'move') return;
    const c = sim.grid.worldToCell(move);
    expect([NO_OWNER, 0]).toContain(sim.territoryOwner(c.cx, c.cy) ?? NO_OWNER);
    const foe = sim.hqOf(1)!.pos;
    expect(Math.hypot(move.x - foe.x, move.y - foe.y)).toBeLessThan(Math.hypot(coast.x - foe.x, coast.y - foe.y));
    expect(sim.applyCommand(0, move)).toBeNull();
    expect(ship.order.kind).toBe('move');
  });
});
