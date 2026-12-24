import { describe, expect, it } from 'vitest';
import { Terrain } from '../sim/config.ts';
import { generateMatchMap } from '../sim/matchMap.ts';
import { connectedRegions, findPath } from '../sim/pathfinding/AStar.ts';
import { Grid } from '../sim/pathfinding/Grid.ts';
import { Simulation } from '../sim/Simulation.ts';
import { TacticalAI } from '../sim/TacticalAI.ts';
import { TEST_START, flatMap } from './helpers.ts';

/** Uma montanha de 5 colunas atravessada de lado a lado, com um depósito de mata depois dela. */
const mountainMap = () =>
  flatMap(32, (set) => {
    for (let cy = 6; cy <= 12; cy++) for (let cx = 6; cx <= 10; cx++) set(cx, cy, cy === 11 && cx < 9 ? Terrain.Ore : Terrain.Rock);
    for (let cy = 16; cy <= 18; cy++) for (let cx = 6; cx <= 12; cx++) set(cx, cy, Terrain.Forest);
  });

describe('salvar e reabrir (24/12)', () => {
  it('um túnel que parte a montanha em duas não troca os depósitos ao reabrir', () => {
    const sim = new Simulation({ map: mountainMap(), playerCount: 2, startingResources: { ...TEST_START, stone: 5000 } });
    sim.players[0]!.resources.stone = 5000;
    sim.territory.fill(0);
    const before = sim.deposits.deposits.map((d) => [d.id, d.terrain, d.cells.length, d.maxSites]);
    for (const cy of [9, 11]) {
      const cells = Array.from({ length: 7 }, (_, k) => ({ cx: 5 + k, cy }));
      expect(sim.applyCommand(0, { type: 'build_road', cells })).toBeNull();
    }
    const again = Simulation.deserialize(sim.serialize());
    expect(again.deposits.deposits.map((d) => [d.id, d.terrain, d.cells.length, d.maxSites])).toEqual(before);
    expect([...again.deposits.cellDeposit]).toEqual([...sim.deposits.cellDeposit]);
    expect(again.deposits.deposits.map((d) => d.remaining)).toEqual(sim.deposits.deposits.map((d) => d.remaining));
    expect(again.map.terrain).toEqual(sim.map.terrain);
    expect(again.serialize()).toBe(sim.serialize());
    // o minério do túnel segue fora do veio mesmo depois de demolir a estrada
    const ore = 11 * 32 + 6;
    expect(sim.applyCommand(0, { type: 'demolish', cells: [ore] })).toBeNull();
    const third = Simulation.deserialize(sim.serialize());
    expect(third.map.terrain[ore]).toBe(Terrain.Ore);
    expect(third.deposits.cellDeposit[ore]).toBe(-1);
  });

  it('a partida reaberta continua igual à original, com fronteira, lotes e indústrias', () => {
    const sim = new Simulation({ map: generateMatchMap(5, { nations: 2, type: 'desert' }), playerCount: 2, allAtWar: true });
    sim.eras = true;
    sim.setMet(0, 1);
    const play = (s: Simulation, ais: TacticalAI[], until: number): string[] => {
      const log: string[] = [];
      while (s.tick < until && !s.ended) {
        if (s.tick % 20 === 0) for (const ai of ais) for (const c of ai.think(s)) log.push(`${s.tick} ${ai.slot} ${JSON.stringify(c)} ${s.applyCommand(ai.slot, c)}`);
        s.step();
        for (const e of s.drainEvents()) log.push(JSON.stringify(e));
      }
      return log;
    };
    const brains = () => [new TacticalAI(0), new TacticalAI(1)];
    play(sim, brains(), 9_600);
    const copy = Simulation.deserialize(sim.serialize());
    expect(copy.serialize()).toBe(sim.serialize());
    const a = play(sim, brains(), 10_200);
    const b = play(copy, brains(), 10_200);
    expect(b).toEqual(a);
    expect(copy.serialize()).toBe(sim.serialize());
  }, 30_000);
});

describe('regiões ligadas da grade (24/12)', () => {
  it('dizem o mesmo que a busca de caminho até o fim', () => {
    const map = generateMatchMap(2, { nations: 4, type: 'islands' });
    for (const naval of [false, true]) {
      const g = new Grid(map.width, map.height, map.cellSize, [...map.terrain]);
      g.naval = naval;
      for (let i = 0; i < 40; i++) g.setOccupied({ cx: (i * 37) % map.width, cy: (i * 53) % map.height }, 3, i + 1);
      const labels = connectedRegions(g);
      let found = 0;
      let none = 0;
      for (let i = 0; i < 24; i++) {
        const a = g.nearestPassable({ cx: (i * 41 + 7) % map.width, cy: (i * 67 + 3) % map.height }, 40);
        const b = g.nearestPassable({ cx: (i * 97 + 60) % map.width, cy: (i * 31 + 50) % map.height }, 40);
        if (!a || !b) continue;
        const path = findPath(g, a, b);
        if (path) found++;
        else none++;
        expect(labels[g.index(a.cx, a.cy)] === labels[g.index(b.cx, b.cy)]).toBe(!!path);
      }
      expect(found).toBeGreaterThan(0);
      if (!naval) expect(none).toBeGreaterThan(0);
    }
  }, 20_000);
});
