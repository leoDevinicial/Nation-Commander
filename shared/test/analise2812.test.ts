import { describe, expect, it } from 'vitest';
import type { Command } from '../sim/commands.ts';
import { Terrain, TICK_RATE, type BuildingType, type UnitType } from '../sim/config.ts';
import { Simulation, type NationalLink } from '../sim/Simulation.ts';
import { TacticalAI } from '../sim/TacticalAI.ts';
import type { Building, Cell } from '../sim/types.ts';
import { ASSAULT_MAX_TICKS, ASSAULT_STALE_TICKS, openOperation, stepOperation, type StaffContext } from '../sim/warStaff.ts';
import { ZONING } from '../sim/zoning.ts';
import { TREASURY, treasuryDay, type TreasuryInputs } from '../strategic/treasury.ts';
import { BUILDING_TECHS, TEST_START, flatMap } from './helpers.ts';

/** Lote de 28/12 (3.5.4), segunda parte: o que a análise de duas partidas longas mostrou. */
const force = (s: Simulation, type: BuildingType, owner: number, cell: Cell): Building =>
  (s as unknown as { addBuilding: (t: BuildingType, o: number, c: Cell, p: number) => Building }).addBuilding(type, owner, cell, 1);

describe('mina com o ferro cheio', () => {
  function mining(coal: number) {
    const map = flatMap(32, (set) => {
      for (let y = 10; y < 14; y++) for (let x = 8; x < 12; x++) set(x, y, Terrain.Ore);
    });
    const s = new Simulation({ map, playerCount: 2, startingUnits: [], startingResources: TEST_START });
    const mine = force(s, 'mine', 0, { cx: 6, cy: 10 });
    mine.claims = [10 * 32 + 8, 11 * 32 + 8, 12 * 32 + 8];
    mine.workers = 6;
    const p = s.players[0]!;
    p.resources.iron = s.capacity(0).iron;
    p.resources.coal = coal;
    for (let i = 0; i < 60 * TICK_RATE; i++) s.step();
    return { s, mine, p };
  }
  it('continua tirando carvão e segue avisando que o armazém está cheio', () => {
    const { s, mine, p } = mining(0);
    expect(mine.status).toBe('storage_full');
    expect(p.resources.iron).toBe(s.capacity(0).iron);
    expect(p.resources.coal).toBeGreaterThan(0);
    const ev = s.drainEvents().find((e) => e.type === 'production_halted' && e.id === mine.id);
    expect(ev).toMatchObject({ owner: 0, reason: 'storage_full' });
    expect((ev as { rate?: number }).rate).toBeGreaterThan(0);
  });
  it('o carvão também respeita o próprio teto', () => {
    const cap = new Simulation({ map: flatMap(), playerCount: 2, startingUnits: [] }).capacity(0).coal;
    expect(mining(cap - 1).p.resources.coal).toBe(cap);
  });
});

describe('IA sem caixa', () => {
  function poor(usd: number) {
    const sim = new Simulation({ map: flatMap(40), playerCount: 2, startingUnits: [] });
    const link: NationalLink = { techs: () => BUILDING_TECHS, infrastructureIndex: () => 1, stability: () => 60, worksFundUsd: () => usd, chargeWorks: () => usd > 0, refundWorks: () => {} };
    sim.national = link;
    sim.setWar(0, 1, true);
    sim.difficulty = 'hard'; // sem teto de exército (28/12)
    const p = sim.players[0]!;
    for (const r of Object.keys(p.resources) as (keyof typeof p.resources)[]) p.resources[r] = 700;
    p.recruits = 6;
    force(sim, 'barracks', 0, { cx: 9, cy: 9 });
    for (let i = 0; i < 14; i++) sim.addUnit('infantry', 0, { x: 24 + (i % 8), y: 30 + Math.floor(i / 8) });
    const ai = new TacticalAI(0);
    const cmds: Command[] = [];
    for (let t = 0; t < 90; t++) {
      for (const c of ai.think(sim)) {
        sim.applyCommand(0, c);
        cmds.push(c);
      }
      for (let i = 0; i < TICK_RATE; i++) sim.step();
    }
    return { sim, cmds };
  }
  const formed = (cmds: Command[]) => cmds.filter((c) => c.type === 'produce' && (['infantry', 'recruit', 'engineer'] as (UnitType | 'recruit')[]).includes(c.unitType as UnitType)).length;

  it('sobe o imposto, manda erguer o Terminal Comercial e não forma tropa além do exército mínimo', () => {
    const { sim, cmds } = poor(0);
    expect(sim.zones.taxOf(0).res).toBeGreaterThan(ZONING.taxDefault);
    expect(cmds.some((c) => c.type === 'build' && c.buildingType === 'market')).toBe(true);
    expect(formed(cmds)).toBe(0);
  }, 30_000);
  it('com caixa, segue como antes: imposto parado e tropas saindo', () => {
    const { sim, cmds } = poor(1e9);
    expect(sim.zones.taxOf(0).res).toBe(ZONING.taxDefault);
    expect(formed(cmds)).toBeGreaterThan(0);
  }, 30_000);
});

describe('prazo do assalto (Grande Guerra)', () => {
  function assault() {
    const sim = new Simulation({ map: flatMap(120), playerCount: 2, startingUnits: [], allAtWar: true });
    sim.countries = ['W1-GBR', 'W1-DEU'];
    sim.difficulty = 'easy';
    const home = sim.hqOf(0)!.pos;
    const wave = Array.from({ length: 6 }, (_, i) => sim.addUnit('infantry', 0, { x: 60 + i, y: 60 }));
    const c: StaffContext = { sim, slot: 0, home, strength: () => 10, committed: new Set() };
    const op = openOperation(c, wave, { pos: sim.hqOf(1)!.pos, slot: 1 }, []);
    op.phase = 'assault';
    op.since = sim.tick;
    const at = (ticks: number) => {
      (sim as { tick: number }).tick = op.since + ticks;
      const cmds: Command[] = [];
      return { op: stepOperation(c, op, [], cmds, () => undefined), cmds };
    };
    return { c, op, at };
  }
  it('sem derrubar nada, volta para casa; antes do prazo, segue atacando (até no Fácil, que nunca recua)', () => {
    const { at } = assault();
    expect(at(1).op!.phase).toBe('assault');
    expect(at(ASSAULT_STALE_TICKS - TICK_RATE).op!.phase).toBe('assault');
    const end = at(ASSAULT_STALE_TICKS + TICK_RATE * 2);
    expect(end.op!.phase).toBe('withdraw');
    expect(end.cmds.some((c) => c.type === 'move')).toBe(true);
  });
  it('avançando, dura no máximo o prazo total; a tropa desembarcada fica onde está', () => {
    const { c, op, at } = assault();
    at(1);
    op.gain = op.since + ASSAULT_MAX_TICKS;
    expect(at(ASSAULT_MAX_TICKS - 1).op!.phase).toBe('assault');
    c.stand = true;
    expect(at(ASSAULT_MAX_TICKS + 1).op).toBeNull();
  });
});

describe('dinheiro que o armazém cheio deixa de render', () => {
  const quiet: TreasuryInputs = { production: { wood: 4 }, infantry: 0, vehicles: 0, aircraft: 0, energy: 0, buildingCells: 0, roads: 0, services: 0 };
  const ctx = { scale: 1, productivity: 0, tradeGrowthPct: 0 };
  it('aparece no extrato por recurso e não muda a conta do dia', () => {
    const day = treasuryDay({ ...quiet, capped: { iron: 2 } }, ctx);
    expect(day.capped).toEqual({ iron: 2 * TREASURY.price.iron });
    const same = treasuryDay(quiet, ctx);
    expect(day.net).toBe(same.net);
    expect(same.capped).toBeUndefined();
  });
});
