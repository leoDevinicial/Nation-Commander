import { describe, expect, it } from 'vitest';
import { BUILDINGS, GEM_DEPOSIT_AMOUNT, GEM_PLUNDER, TICK_RATE, type BuildingType } from '../shared/sim/config.ts';
import { MAP_TYPES, generateMatchMap } from '../shared/sim/matchMap.ts';
import { Simulation } from '../shared/sim/Simulation.ts';
import { GEM_MARKET, REF_PRICE, TRADE, gemCycle, type TradeLink } from '../shared/sim/trade.ts';
import { TacticalAI } from '../shared/sim/TacticalAI.ts';
import type { Building, Cell, GemNode, MapData } from '../shared/sim/types.ts';
import { NationalSimulation } from '../shared/strategic/NationalSimulation.ts';
import { MAP_APPROVAL } from '../shared/strategic/params.ts';
import { TREASURY, buildingDayUsd, treasuryDay } from '../shared/strategic/treasury.ts';
import { treasuryInputs } from './Room.ts';
import { TEST_START, flatMap } from '../shared/test/helpers.ts';

/** Diamante e jade (2.5.0, ideia de CommanderChad; docs/DIAMANTES_E_JADE.md). */

const JADE: GemNode = { cx: 6, cy: 10, gem: 'jade' };
const DIAMOND: GemNode = { cx: 11, cy: 9, gem: 'diamond' };

function gemMap(): MapData {
  return { ...flatMap(48), gemNodes: [JADE, DIAMOND] };
}

const run = (s: Simulation, ticks: number) => {
  for (let i = 0; i < ticks; i++) s.step();
};

function sim(map = gemMap()) {
  const s = new Simulation({ map, playerCount: 2, startingUnits: [], allAtWar: false, startingResources: TEST_START });
  s.hqOf(0)!.level = 2;
  return s;
}

function build(s: Simulation, type: BuildingType, cell: Cell): Building {
  expect(s.applyCommand(0, { type: 'build', buildingType: type, cx: cell.cx, cy: cell.cy })).toBeNull();
  const b = s.buildings.filter((x) => x.type === type && x.owner === 0).at(-1)!;
  run(s, b.buildTicks + 1);
  b.workers = BUILDINGS[type].workers!;
  b.workerTarget = b.workers;
  s.players[0]!.citizens = Math.max(s.players[0]!.citizens, 30);
  return b;
}

function link() {
  const ledger: { slot: number; usd: number; kind: string }[] = [];
  const l: TradeLink = {
    atWar: () => false,
    sanctioned: () => false,
    spendable: () => 100e6,
    pay: (slot, usd, kind) => ledger.push({ slot, usd, kind }),
    partnerName: (id) => `Jogador ${id + 1}`,
  };
  return { ledger, link: l };
}

describe('jazidas no mapa', () => {
  it('toda nação tem um veio de jade e há chaminés de diamante na terra entre elas, sem tocar o petróleo', () => {
    for (const type of MAP_TYPES)
      for (const n of [2, 4]) {
        const m = generateMatchMap(11, { nations: n, type });
        const gems = m.gemNodes ?? [];
        expect(gems.filter((g) => g.gem === 'jade').length, `${type}/${n}`).toBeGreaterThanOrEqual(n);
        expect(gems.filter((g) => g.gem === 'diamond').length, `${type}/${n}`).toBeGreaterThanOrEqual(1);
        for (const g of gems) for (const o of m.resourceNodes) expect(Math.max(Math.abs(g.cx - o.cx), Math.abs(g.cy - o.cy)), `${type}/${n}`).toBeGreaterThanOrEqual(2);
        // determinístico pela semente
        expect(generateMatchMap(11, { nations: n, type }).gemNodes).toEqual(gems);
      }
  });

  it('as jazidas viram depósitos finitos depois das de petróleo (ids antigos não mudam)', () => {
    const s = sim();
    const gems = s.deposits.deposits.filter((d) => d.gem);
    expect(gems.map((d) => [d.gem, d.initial])).toEqual([
      ['jade', GEM_DEPOSIT_AMOUNT.jade],
      ['diamond', GEM_DEPOSIT_AMOUNT.diamond],
    ]);
    expect(Math.min(...gems.map((d) => d.id))).toBeGreaterThan(Math.max(...s.deposits.deposits.filter((d) => !d.gem).map((d) => d.id)));
  });
});

describe('obra e extração', () => {
  it('cada extração só vai na jazida do seu tipo; nada mais ocupa a jazida', () => {
    const s = sim();
    expect(s.placementError(0, 'jade_quarry', { cx: 8, cy: 6 })).toMatch(/veio de jade/);
    expect(s.placementError(0, 'diamond_mine', JADE)).toMatch(/Veio de jade: aqui só cabe/);
    expect(s.placementError(0, 'jade_quarry', DIAMOND)).toMatch(/kimberlito: aqui só cabe/);
    expect(s.placementError(0, 'house', JADE)).toMatch(/Veio de jade/);
    expect(s.placementError(0, 'oil_well', DIAMOND)).toMatch(/kimberlito/);
    expect(s.placementError(0, 'jade_quarry', JADE)).toBeNull();
    s.hqOf(0)!.level = 1;
    expect(s.placementError(0, 'diamond_mine', DIAMOND)).not.toBeNull();
  });

  it('extrai, segue rendendo com o cofre cheio e esgota a jazida (reserva não é riqueza infinita)', () => {
    const s = sim();
    const q = build(s, 'jade_quarry', JADE);
    const before = s.players[0]!.resources.jade;
    run(s, TICK_RATE * 10);
    const got = s.players[0]!.resources.jade - before;
    expect(got).toBeGreaterThan(0);
    expect(got).toBeLessThanOrEqual(BUILDINGS.jade_quarry.gather!.ratePerCell * 10 * 1.5 + 0.01);
    // cofre cheio (3.6.0): nada passa da capacidade, mas a extração segue, porque a renda do dia vem dela
    const d = s.deposits.deposits[q.depositId!]!;
    s.players[0]!.resources.jade = s.capacity(0).jade;
    const left = d.remaining;
    run(s, TICK_RATE * 5);
    expect(q.status).toBe('ok');
    expect(s.players[0]!.resources.jade).toBe(s.capacity(0).jade);
    expect(d.remaining).toBeLessThan(left);
    // jazida no fim: esgota e para
    d.remaining = 0.5;
    run(s, TICK_RATE * 5);
    expect(d.remaining).toBe(0);
    expect(q.status).toBe('depleted');
  });
});

describe('caixa: operação e preço no país', () => {
  it('a mina paga a operação; parada paga só uma fração', () => {
    const s = sim();
    const m = build(s, 'diamond_mine', DIAMOND);
    run(s, TICK_RATE);
    expect(m.status).toBe('ok');
    expect(treasuryInputs(s, 0).operations).toBe(BUILDINGS.diamond_mine.opUsd);
    m.workers = 0;
    m.workerTarget = 0;
    run(s, TICK_RATE);
    expect(m.status).toBe('no_workers');
    expect(treasuryInputs(s, 0).operations).toBeCloseTo(BUILDINGS.diamond_mine.opUsd! * TREASURY.idleOpShare, 6);
    const day = treasuryDay(treasuryInputs(s, 0), { scale: 1, productivity: 0, tradeGrowthPct: 0 });
    expect(day.expense.find((l) => l.key === 'mining_ops')?.usd).toBe(Math.round(BUILDINGS.diamond_mine.opUsd! * TREASURY.idleOpShare));
  });

  it('rendem por dia mais que um poço de petróleo, mesmo sem exportar (3.6.0); vender lá fora é um extra', () => {
    const d = BUILDINGS.diamond_mine;
    const j = BUILDINGS.jade_quarry;
    const day = (t: BuildingType) => buildingDayUsd(t, { era: 2, scale: 1 }).net;
    expect(day('oil_well')).toBeGreaterThan(0);
    expect(day('jade_quarry')).toBeGreaterThan(day('oil_well') * 1.15);
    expect(day('diamond_mine')).toBeGreaterThan(day('jade_quarry') * 1.1);
    expect(REF_PRICE.diamond * TRADE.worldSellMul).toBeGreaterThan(0);
    // identidades opostas: diamante com pouca gente e muita máquina, jade com muitos empregos
    expect(j.workers!).toBeGreaterThan(d.workers! * 2);
    expect(d.opUsd!).toBeGreaterThanOrEqual(j.opUsd! * 3);
  });
});

describe('alvo de disputa (3.6.0)', () => {
  it('quem destrói a mina leva parte das gemas do dono, com aviso só para os dois', () => {
    const s = new Simulation({ map: gemMap(), playerCount: 2, startingUnits: [], allAtWar: true, startingResources: TEST_START });
    s.hqOf(0)!.level = 2;
    const m = build(s, 'diamond_mine', DIAMOND);
    s.players[0]!.resources.diamond = 30;
    s.players[1]!.resources.diamond = 0;
    s.drainEvents();
    s.damageBuilding(m, m.hp + 1, 1);
    const got = Math.floor(30 * GEM_PLUNDER);
    expect(s.players[1]!.resources.diamond).toBe(got);
    expect(s.players[0]!.resources.diamond).toBe(30 - got);
    const e = s.drainEvents().filter((x) => x.type === 'plunder');
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ owner: 1, from: 0, amount: got, kept: got });
  });
});

describe('mercado mundial das gemas', () => {
  it('ciclo determinístico: o diamante oscila muito, o jade pouco', () => {
    let dMin = Infinity;
    let dMax = 0;
    let jMin = Infinity;
    let jMax = 0;
    for (let day = 0; day < 1000; day += 5) {
      const d = gemCycle('diamond', day, 42).cycle;
      const j = gemCycle('jade', day, 42).cycle;
      dMin = Math.min(dMin, d);
      dMax = Math.max(dMax, d);
      jMin = Math.min(jMin, j);
      jMax = Math.max(jMax, j);
    }
    expect(dMax - dMin).toBeGreaterThan(0.6);
    expect(jMax - jMin).toBeLessThan(0.2);
    expect(gemCycle('diamond', 123, 42)).toEqual(gemCycle('diamond', 123, 42));
  });

  it('vender derruba o preço para todos, que se recupera devagar; limite diário pequeno', () => {
    const s = sim();
    const { link: l } = link();
    s.setTradeLink(l);
    s.addBuilding('market', 0, { cx: 10, cy: 14 }, 1);
    s.addBuilding('market', 1, { cx: 34, cy: 34 }, 1);
    s.players[0]!.resources.diamond = 40;
    const before = s.trade.worldQuote(1, 'diamond').sell;
    const cap = GEM_MARKET.dailyUnits.diamond;
    expect(s.applyCommand(0, { type: 'trade_world', side: 'sell', resource: 'diamond', quantity: cap + 1, mode: 'road' })).toMatch(/Quantidade/);
    expect(s.applyCommand(0, { type: 'trade_world', side: 'sell', resource: 'diamond', quantity: cap, mode: 'road' })).toBeNull();
    const after = s.trade.worldQuote(1, 'diamond').sell;
    expect(after).toBeLessThan(before * (1 - cap / GEM_MARKET.diamond.depth) + 1);
    expect(s.applyCommand(0, { type: 'trade_world', side: 'sell', resource: 'diamond', quantity: 1, mode: 'road' })).toMatch(/só negocia mais 0/);
    run(s, TICK_RATE * 60);
    expect(s.trade.gemPressure.diamond!).toBeLessThan(cap * 0.6);
    expect(s.trade.gemPressure.diamond!).toBeGreaterThan(0);
  });
});

describe('aprovação contextual', () => {
  const nat = (social: number, gems: { jadeWorkers: number; diamondMines: number }) => {
    const n = new NationalSimulation([{ slot: 0, countryId: 'BRA' }], 3, 'parity');
    n.attachTheater({ resources: () => null, spend: () => {}, setWar: () => {}, stats: () => ({ buildings: {}, military: 0, workers: 0, food: 0, gems }) });
    n.nation(0)!.areas = { ...n.nation(0)!.areas!, social };
    n.stepDay();
    return n.nation(0)!.approvalFactors;
  };

  it('o jade emprega e agrada; o diamante agrada ou divide conforme a Assistência', () => {
    const neutral = nat(100, { jadeWorkers: 10, diamondMines: 1 });
    expect(neutral.find((f) => f.key === 'jade_jobs')?.value).toBeCloseTo(Math.min(MAP_APPROVAL.jadeMax, 10 * MAP_APPROVAL.jadePerWorker), 2);
    expect(neutral.some((f) => f.key.startsWith('diamond'))).toBe(false);
    expect(nat(80, { jadeWorkers: 0, diamondMines: 2 }).find((f) => f.key === 'diamond_concentrated')?.value).toBeCloseTo(-4, 2);
    expect(nat(120, { jadeWorkers: 0, diamondMines: 1 }).find((f) => f.key === 'diamond_shared')?.value).toBeCloseTo(MAP_APPROVAL.diamondShared, 2);
  });
});

describe('IA e salvamento', () => {
  it('a IA vende gemas em lotes pequenos quando o preço está bom, e guarda quando está ruim', () => {
    const s = sim();
    const { link: l } = link();
    s.setTradeLink(l);
    s.addBuilding('market', 0, { cx: 10, cy: 14 }, 1);
    s.players[0]!.resources.diamond = 30;
    const dayOf = (good: boolean) => {
      for (let d = 1; d < 2000; d++) {
        const c = gemCycle('diamond', d, s.map.seed).cycle;
        if (good ? c > 1.25 : c < 0.8) return d;
      }
      throw new Error('sem dia');
    };
    const sells = () => {
      const ai = new TacticalAI(0);
      const cmds: { type: string; resource?: string; quantity?: number }[] = [];
      (ai as unknown as { planTrade: (s: Simulation, m: Building[], c: unknown[]) => void }).planTrade(s, s.buildings.filter((b) => b.owner === 0), cmds);
      return cmds.filter((c) => c.type === 'trade_world' && c.resource === 'diamond');
    };
    s.tick = dayOf(false) * TICK_RATE;
    expect(sells()).toEqual([]);
    s.tick = dayOf(true) * TICK_RATE;
    const out = sells();
    expect(out.length).toBe(1);
    expect(out[0]!.quantity).toBeLessThanOrEqual(8);
  });

  it('salva e reabre com estoques, pressão do mercado e jazidas; salvamento antigo abre com zero', () => {
    const s = sim();
    s.players[0]!.resources.jade = 17;
    s.trade.gemPressure.diamond = 9;
    const copy = Simulation.deserialize(s.serialize());
    expect(copy.players[0]!.resources.jade).toBe(17);
    expect(copy.trade.gemPressure.diamond).toBe(9);
    expect(copy.map.gemNodes).toEqual([JADE, DIAMOND]);
    // antes da 2.5.0: sem os campos novos
    const old = JSON.parse(s.serialize()) as { players: { resources: Record<string, number> }[]; trade: Record<string, unknown> };
    for (const p of old.players) {
      delete p.resources.diamond;
      delete p.resources.jade;
    }
    delete old.trade.gemPressure;
    const back = Simulation.deserialize(JSON.stringify(old));
    expect(back.players[0]!.resources.diamond).toBe(0);
    expect(back.players[0]!.resources.jade).toBe(0);
    expect(back.trade.gemPressure).toEqual({});
  });
});
