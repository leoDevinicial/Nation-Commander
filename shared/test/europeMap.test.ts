import { describe, expect, it } from 'vitest';
import { GREAT_WAR_COUNTRIES } from '../data/countries.ts';
import { reachable } from '../sim/MapGen.ts';
import { BUILDINGS, Terrain } from '../sim/config.ts';
import { europeStarts, navalStart } from '../sim/europeMap.ts';
import { claimableCells } from '../sim/gathering.ts';
import { MAP_TYPES, generateMatchMap, mapSizeFor } from '../sim/matchMap.ts';
import { Simulation } from '../sim/Simulation.ts';
import type { MapData } from '../sim/types.ts';

const W1 = (...c: string[]) => c.map((x) => `W1-${x}`);
const SETS = [W1('DEU', 'GBR'), W1('AUH', 'SRB'), W1('FRA', 'DEU', 'RUS', 'OTT'), W1('SRB', 'GRC', 'BGR', 'ROU', 'ALB', 'OTT'), W1('GBR', 'DEU', 'ITA', 'AUH', 'RUS', 'USA'), W1('PRT', 'BRA', 'AUS', 'THA', 'CHN', 'JPN'), W1('BEL', 'FIN', 'POL', 'CAN'), W1('ESP', 'FRA', 'PRT', 'GBR')];
const make = (seed: number, countries: string[]) => generateMatchMap(seed, { nations: countries.length, type: 'europe', countries });

/** O maior corpo de água (o mar aberto). */
function openSea(m: MapData): Set<number> {
  const W = m.width;
  const seen = new Uint8Array(m.terrain.length);
  let best: number[] = [];
  for (let s = 0; s < m.terrain.length; s++) {
    if (seen[s] || m.terrain[s] !== Terrain.Water) continue;
    const comp = [s];
    seen[s] = 1;
    for (let q = 0; q < comp.length; q++) {
      const i = comp[q]!;
      for (const nb of [i % W ? i - 1 : -1, (i + 1) % W ? i + 1 : -1, i - W, i + W])
        if (nb >= 0 && nb < m.terrain.length && !seen[nb] && m.terrain[nb] === Terrain.Water) {
          seen[nb] = 1;
          comp.push(nb);
        }
    }
    if (comp.length > best.length) best = comp;
  }
  return new Set(best);
}

describe('mapa Europa (Grande Guerra)', () => {
  it('é o maior mapa do jogo para qualquer número de nações e só existe na época', () => {
    for (const n of [2, 3, 4, 5, 6]) for (const t of MAP_TYPES) expect(mapSizeFor(n, 'europe')).toBeGreaterThan(mapSizeFor(n, t));
    expect(MAP_TYPES).not.toContain('europe');
  });

  it('todo país tem terra fértil para umas seis fazendas perto da base', () => {
    for (const c of ['OTT', 'AUS', 'ITA', 'FRA', 'CAN', 'GRC'])
      for (const seed of [4, 9]) {
        const m = make(seed, W1(c, 'DEU'));
        const s = m.spawns[0]!;
        let n = 0;
        for (let dy = -15; dy <= 15; dy++) for (let dx = -15; dx <= 15; dx++) if (Math.hypot(dx, dy) <= 15 && m.terrain[(s.cy + dy) * m.width + s.cx + dx] === Terrain.Fertile) n++;
        expect(n, `${c} semente ${seed}`).toBeGreaterThanOrEqual(45);
      }
  });

  it('cada país começa na sua região; vizinhos apertados cedem com folga entre as bases', () => {
    expect(europeStarts(W1('GBR', 'DEU'))).toEqual(['britain', 'germany']);
    expect(europeStarts(W1('DEU', 'FRA', 'GBR', 'RUS'))).toEqual(['germany', 'france', 'britain', 'petersburg']);
    expect(europeStarts(W1('ITA', 'OTT'))).toEqual(['italy', 'anatolia']);
    expect(europeStarts(W1('ESP', 'FRA'))).toEqual(['iberia', 'france']);
    // a Áustria-Hungria fica em casa e a Sérvia recua
    expect(europeStarts(W1('AUH', 'SRB'))[0]).toBe('adriatic');
    for (const a of GREAT_WAR_COUNTRIES) for (const b of GREAT_WAR_COUNTRIES) if (a !== b) expect(new Set(europeStarts([a.id, b.id])).size).toBe(2);
  });

  it('todas as bases têm mar aberto por perto, ligado ao das outras, e as do continente europeu se alcançam a pé', () => {
    for (const set of SETS)
      for (const seed of [1, 42]) {
        const m = make(seed, set);
        const tag = `${set.join()} seed ${seed}`;
        const sea = openSea(m);
        expect(sea.size / m.terrain.length, tag).toBeGreaterThan(0.3);
        expect(sea.size / m.terrain.length, tag).toBeLessThan(0.5);
        const starts = europeStarts(set);
        m.spawns.forEach((s, i) => {
          let near = 0;
          for (let y = -26; y <= 26; y++) for (let x = -26; x <= 26; x++) if (x * x + y * y <= 26 * 26 && s.cx + x >= 0 && s.cx + x < m.width && sea.has((s.cy + y) * m.width + s.cx + x)) near++;
          expect(near, `${tag}: mar perto de ${starts[i]}`).toBeGreaterThan(40);
          for (const o of m.spawns) if (o !== s) expect(Math.hypot(o.cx - s.cx, o.cy - s.cy), tag).toBeGreaterThan(34);
        });
        const apart = new Set(['britain', 'maghreb', 'egypt', 'anatolia']);
        const land = m.spawns.filter((_, i) => !apart.has(starts[i]!));
        const r = reachable(m, land[0]!);
        for (const s of land) expect(r.has(s.cy * m.width + s.cx), `${tag}: ${s.cx},${s.cy}`).toBe(true);
      }
  }, 20_000);

  it('começo igual para todos: coleta cheia, petróleo, jade e uma riqueza neutra por nação', () => {
    for (const set of SETS) {
      const m = make(5, set);
      const sim = new Simulation({ map: m, playerCount: set.length });
      set.forEach((_, slot) => {
        const hq = sim.hqOf(slot)!;
        for (const t of ['farm', 'sawmill', 'quarry', 'mine'] as const) {
          let best = 0;
          for (let dy = -13; dy <= 13; dy++)
            for (let dx = -13; dx <= 13; dx++) {
              const cell = { cx: hq.cell.cx + dx, cy: hq.cell.cy + dy };
              const err = sim.placementError(slot, t, cell);
              if (err && err !== 'Recursos insuficientes') continue;
              best = Math.max(best, claimableCells(sim.map, t, cell, new Set(), (i) => sim.territory[i] === slot).length);
            }
          expect(best, `${set[slot]}: ${t}`).toBeGreaterThanOrEqual(BUILDINGS[t].gather!.maxCells);
        }
        const near = (list: { cx: number; cy: number }[]) => list.filter((c) => Math.hypot(c.cx - hq.cell.cx, c.cy - hq.cell.cy) < 20).length;
        expect(near(m.resourceNodes), set[slot]).toBeGreaterThanOrEqual(2);
        expect(near(m.gemNodes!), set[slot]).toBeGreaterThanOrEqual(1);
      });
      expect(m.gemNodes!.filter((g) => g.gem === 'diamond')).toHaveLength(set.length);
      expect(m.resourceNodes.length).toBeGreaterThanOrEqual(set.length * 3);
      const all = [...m.resourceNodes, ...m.gemNodes!];
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(Math.max(Math.abs(a.cx - b.cx), Math.abs(a.cy - b.cy))).toBeGreaterThanOrEqual(2)));
    }
  }, 60_000);

  it('determinístico pela semente; a IA na ilha pensa em marinha', () => {
    const a = make(9, SETS[4]!);
    expect(make(9, SETS[4]!)).toEqual(a);
    expect(make(10, SETS[4]!).terrain).not.toEqual(a.terrain);
    expect(navalStart(a, 0)).toBe(true);
    expect(navalStart(a, 1)).toBe(false);
  });
});
