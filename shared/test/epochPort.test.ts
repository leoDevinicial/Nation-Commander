import { describe, expect, it } from 'vitest';
import { GREAT_WAR_COUNTRIES } from '../data/countries.ts';
import { TICK_RATE, Terrain, sizeIn, sizeOf } from '../sim/config.ts';
import { generateMatchMap } from '../sim/matchMap.ts';
import { Simulation, type NationalLink } from '../sim/Simulation.ts';
import { makeSnapshot } from '../sim/snapshot.ts';
import { BUILDING_TECHS, flatMap } from './helpers.ts';

/** Prédios maiores na Grande Guerra (23/12): porto de 4×4 células e Base Militar de 3×3; no jogo normal segue 2×2 (`sizeIn`, `sizeOf`). */
function coast(countries: string[]) {
  const map = flatMap(48, (set) => {
    for (let y = 0; y < 48; y++) for (let x = 24; x < 48; x++) set(x, y, Terrain.Water);
  });
  map.spawns = [
    { cx: 6, cy: 6 },
    { cx: 6, cy: 40 },
  ];
  const sim = new Simulation({ map, playerCount: 2, startingUnits: [] });
  sim.countries = countries;
  const link: NationalLink = {
    techs: () => [...BUILDING_TECHS, 'naval_logistics'],
    infrastructureIndex: () => 1,
    stability: () => 60,
    worksFundUsd: () => 1e12,
    chargeWorks: () => true,
    refundWorks: () => undefined,
  };
  sim.national = link;
  for (let cy = 0; cy < 48; cy++) for (let cx = 0; cx < 48; cx++) sim.territory[cy * 48 + cx] = cx <= 34 && cy < 30 ? 0 : -1;
  const p = sim.players[0]!;
  for (const r of Object.keys(p.resources) as (keyof typeof p.resources)[]) p.resources[r] = 3000;
  return sim;
}
const W1 = ['W1-FRA', 'W1-DEU'];
const cells = (sim: Simulation, id: number) => {
  let n = 0;
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) if (sim.grid.occupant(x, y) === id) n++;
  return n;
};

describe('prédios maiores na Grande Guerra', () => {
  it('ocupa 4×4 na época e 2×2 no jogo normal', () => {
    for (const [countries, side] of [
      [W1, 4],
      [['FRA', 'DEU'], 2],
    ] as const) {
      const sim = coast([...countries]);
      const cell = { cx: 24 - side, cy: 14 };
      expect(sim.applyCommand(0, { type: 'build', buildingType: 'port', ...cell })).toBeNull();
      const port = sim.buildings.find((b) => b.type === 'port')!;
      expect(sizeOf(port)).toBe(side);
      expect(port.pos).toEqual({ x: (cell.cx + side / 2) * 2, y: (cell.cy + side / 2) * 2 });
      expect(cells(sim, port.id)).toBe(side * side);
      // o snapshot só leva o tamanho quando difere do padrão
      const snap = makeSnapshot(sim, []).buildings.find((b) => b.id === port.id)!;
      expect(snap.size).toBe(side === 4 ? 4 : undefined);
      expect(sizeOf(snap)).toBe(side);
      // nada entra em cima dele, nem na última célula do canto
      expect(sim.placementError(0, 'house', { cx: cell.cx + side - 2, cy: cell.cy + side - 1 })).toBe('Local ocupado');
      // salvar e reabrir guarda o tamanho e a ocupação
      const back = Simulation.deserialize(sim.serialize());
      const again = back.buildings.find((b) => b.type === 'port')!;
      expect(sizeOf(again)).toBe(side);
      expect(cells(back, again.id)).toBe(side * side);
    }
  });

  it('a Base Militar ocupa 3×3 na época e 2×2 no jogo normal, e a infantaria sai para fora dela', () => {
    for (const [countries, side] of [
      [W1, 3],
      [['FRA', 'DEU'], 2],
    ] as const) {
      const sim = coast([...countries]);
      expect(sim.applyCommand(0, { type: 'build', buildingType: 'barracks', cx: 14, cy: 14 })).toBeNull();
      expect(sizeOf(sim.buildings.find((b) => b.type === 'barracks')!)).toBe(side);
      const base = sim.addBuilding('barracks', 0, { cx: 14, cy: 20 }, 1);
      expect(cells(sim, base.id)).toBe(side * side);
      sim.players[0]!.recruits = 10;
      expect(sim.applyCommand(0, { type: 'produce', buildingId: base.id, unitType: 'infantry' })).toBeNull();
      for (let i = 0; i < 60 * TICK_RATE; i++) sim.step();
      const u = sim.units.find((x) => x.type === 'infantry')!;
      const c = sim.grid.worldToCell(u.pos);
      expect(sim.grid.occupant(c.cx, c.cy)).not.toBe(base.id);
    }
  });

  it('o navio sai pela água e o terreno é liberado quando o porto cai', () => {
    const sim = coast(W1);
    const port = sim.addBuilding('port', 0, { cx: 20, cy: 14 }, 1);
    expect(sim.applyCommand(0, { type: 'produce', buildingId: port.id, unitType: 'fishing_boat' })).toBeNull();
    for (let i = 0; i < 45 * TICK_RATE; i++) sim.step();
    const boat = sim.units.find((u) => u.type === 'fishing_boat')!;
    const c = sim.grid.worldToCell(boat.pos);
    expect(sim.grid.terrainAt(c.cx, c.cy)).toBe(Terrain.Water);
    expect(sim.applyCommand(0, { type: 'demolish', buildingId: port.id })).toBeNull();
    for (let i = 0; i < 2 * TICK_RATE; i++) sim.step();
    expect(cells(sim, port.id)).toBe(0);
  });

  it('no mapa Europa, o porto grande cabe em quase toda costa inicial em que o pequeno caberia', () => {
    const ids = GREAT_WAR_COUNTRIES.map((c) => c.id);
    let coasts = 0;
    let big = 0;
    for (let k = 0; k < ids.length; k += 6) {
      const set = ids.slice(k, k + 6);
      const m = generateMatchMap(3, { nations: set.length, type: 'europe', countries: set });
      const sim = new Simulation({ map: m, playerCount: set.length });
      sim.national = { techs: () => [...BUILDING_TECHS, 'naval_logistics'], infrastructureIndex: () => 1, stability: () => 60, worksFundUsd: () => 1e12, chargeWorks: () => true, refundWorks: () => undefined };
      const spots = (slot: number) => {
        const s = m.spawns[slot]!;
        for (let y = s.cy - 16; y <= s.cy + 16; y++) for (let x = s.cx - 16; x <= s.cx + 16; x++) if (sim.placementError(slot, 'port', { cx: x, cy: y }) === null) return true;
        return false;
      };
      set.forEach((_, slot) => {
        for (const r of Object.keys(sim.players[slot]!.resources) as 'wood'[]) sim.players[slot]!.resources[r] = 3000;
        sim.countries = ['FRA'];
        const small = spots(slot);
        sim.countries = set;
        if (small) coasts++;
        if (spots(slot)) big++;
      });
    }
    // medido em 23/12 com 8 sementes: 106 e 91 de 184 bases; nas outras, amplia-se a fronteira até o mar antes
    expect(coasts).toBeGreaterThan(8);
    expect(big / coasts).toBeGreaterThan(0.75);
    expect(sizeIn('port', true)).toBe(4);
  }, 60_000);
});
