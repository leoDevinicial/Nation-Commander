import { describe, expect, it } from 'vitest';
import { BUILDINGS, SPY, TICK_RATE, type UnitType } from '../sim/config.ts';
import { parseCommand } from '../sim/commands.ts';
import { Simulation, type NationalLink } from '../sim/Simulation.ts';
import { FogMemory, makeSnapshot } from '../sim/snapshot.ts';
import { SPRING, SPRING_OCCUPANT, springCenter, springSite } from '../sim/spring.ts';
import { NO_OWNER } from '../sim/territory.ts';
import type { SimEvent } from '../sim/types.ts';
import { BUILDING_TECHS, flatMap } from './helpers.ts';

/** Fonte Central (2.1.0, `docs/FONTE_CENTRAL.md`): posse por presença, comida, manutenção e o que cada um vê. */

const SIZE = 60;

function setup(opts: { war?: boolean; players?: number } = {}) {
  const map = flatMap(SIZE);
  map.spring = springSite(SIZE);
  if (opts.players === 3) map.spawns.push({ cx: 3, cy: SIZE - 4 });
  const sim = new Simulation({ map, playerCount: opts.players ?? 2, startingUnits: [], startingResources: { supplies: 500, food: 0, wood: 500, stone: 500, iron: 500, oil: 500, coal: 0, diamond: 0, jade: 0 } });
  if (opts.war) sim.setWar(0, 1, true);
  const cs = sim.map.cellSize;
  const c = springCenter(map.spring);
  const events: SimEvent[] = [];
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * TICK_RATE; i++) {
      sim.step();
      events.push(...sim.drainEvents());
    }
  };
  /** Tropa a `gap` células da borda do círculo do bloco, no ângulo `a`. */
  const at = (type: UnitType, slot: number, gap: number, a = 0) => {
    const r = SPRING.size / 2 + gap;
    return sim.addUnit(type, slot, { x: (c.x + Math.cos(a) * r) * cs, y: (c.y + Math.sin(a) * r) * cs });
  };
  return { sim, cs, c, events, run, at };
}

/** Fixa as tropas no lugar (sem andar nem perseguir): a regra é de presença. */
function freeze(sim: Simulation) {
  for (const u of sim.units) {
    u.order = { kind: 'idle' };
    u.hold = true;
  }
}

const springEvents = (events: SimEvent[]) => events.filter((e): e is Extract<SimEvent, { type: 'spring' }> => e.type === 'spring');

describe('Fonte Central: regra', () => {
  it('o bloco ocupa a grade, fica fora de qualquer território e ninguém constrói perto', () => {
    const { sim } = setup();
    const s = sim.map.spring!;
    expect(sim.grid.occupant(s.cx, s.cy)).toBe(SPRING_OCCUPANT);
    expect(sim.grid.isPassable(s.cx + 3, s.cy + 3)).toBe(false);
    for (const i of sim.spring.neutral) expect(sim.territory[i]).toBe(NO_OWNER);
    // mesmo com o território empurrado até lá, a área volta a ser de todos
    sim.setModifiers(0, { territoryMul: 50 });
    sim.step();
    for (const i of sim.spring.neutral) expect(sim.territory[i]).toBe(NO_OWNER);
    expect(sim.territory[2 * SIZE + 2]).toBe(0);
    expect(sim.placementError(0, 'house', { cx: s.cx - 2, cy: s.cy })).toMatch(/Fonte Central/);
  });

  it('um lado sozinho toma a posse em 30 s e a fonte rende comida', () => {
    const { sim, run, at, events } = setup();
    at('infantry', 0, 1);
    freeze(sim);
    run(SPRING.captureSeconds - 1);
    expect(sim.spring.owner).toBe(-1);
    expect(sim.spring.state).toBe('capturing');
    run(2);
    expect(sim.spring.owner).toBe(0);
    expect(springEvents(events).find((e) => e.phase === 'captured')?.owner).toBe(0);
    const got = sim.spring.delivered;
    run(10);
    // 2,4/s por 10 s (o estoque cabe nos silos do QG; a manutenção das tropas sai à parte)
    expect(sim.spring.delivered - got).toBeCloseTo(SPRING.foodPerSecond * 10, 0);
  });

  it('o espião e os navios não contam; quem sai, desfaz a captura no mesmo ritmo', () => {
    const { sim, run, at } = setup();
    at('spy', 0, 1);
    freeze(sim);
    run(SPRING.captureSeconds + 2);
    expect(sim.spring.owner).toBe(-1);
    expect(sim.spring.state).toBe('idle');
    const u = at('infantry', 1, 2);
    freeze(sim);
    run(10);
    expect(sim.spring.progress).toBe(10 * TICK_RATE);
    u.pos = { x: 2 * sim.map.cellSize, y: 30 * sim.map.cellSize };
    run(5);
    expect(sim.spring.progress).toBe(5 * TICK_RATE);
    run(6);
    expect(sim.spring.progress).toBe(0);
    expect(sim.spring.claimant).toBe(-1);
  });

  it('dono presente segura; inimigo em guerra junto disputa (sem comida); sozinho, toma', () => {
    const { sim, run, at, events } = setup({ war: false });
    const mine = at('infantry', 0, 1);
    freeze(sim);
    run(SPRING.captureSeconds + 1);
    expect(sim.spring.owner).toBe(0);
    // em paz: a outra nação ao lado não disputa
    at('infantry', 1, 1, Math.PI);
    freeze(sim);
    run(5);
    expect(sim.spring.state).toBe('held');
    expect(sim.spring.producing).toBe(true);
    // em guerra: disputada, para de render e o dono é avisado (só ele)
    sim.setWar(0, 1, true);
    events.length = 0;
    run(2);
    expect(sim.spring.state).toBe('contested');
    expect(sim.spring.producing).toBe(false);
    const warn = springEvents(events).find((e) => e.phase === 'threatened');
    expect(warn?.owner).toBe(0);
    expect(makeSnapshot(sim, [warn!], { slot: 1, memory: new FogMemory() }).events).toHaveLength(0);
    expect(makeSnapshot(sim, [warn!], { slot: 0, memory: new FogMemory() }).events).toHaveLength(1);
    const got = sim.spring.delivered;
    run(5);
    expect(sim.spring.delivered).toBe(got);
    // o dono sai: o inimigo sozinho toma
    mine.pos = { x: 2 * sim.map.cellSize, y: 2 * sim.map.cellSize };
    run(SPRING.captureSeconds + 1);
    expect(sim.spring.owner).toBe(1);
    expect(springEvents(events).find((e) => e.phase === 'captured' && e.owner === 1)?.prev).toBe(0);
  });

  it('com duas nações em guerra e sem dono, ninguém avança; aliados tomam juntos', () => {
    const { sim, run, at } = setup({ players: 3 });
    at('infantry', 0, 1);
    at('infantry', 1, 1, Math.PI);
    at('infantry', 1, 2, Math.PI);
    freeze(sim);
    sim.setWar(0, 1, true);
    run(SPRING.captureSeconds + 2);
    expect(sim.spring.state).toBe('contested');
    expect(sim.spring.owner).toBe(-1);
    // fim da guerra e aliança: o lado com mais tropas fica com ela
    sim.setWar(0, 1, false);
    sim.setAlliance(0, 1, true);
    run(SPRING.captureSeconds + 1);
    expect(sim.spring.owner).toBe(1);
  });

  it('manutenção: só com dono e por quem está em guerra com ele; cidadãos aceleram; proteção depois', () => {
    const { sim, run, at, events } = setup();
    expect(sim.spring.strike(1, 'missile')).toBe(false); // sem dono, nada
    at('infantry', 0, 1);
    freeze(sim);
    run(SPRING.captureSeconds + 1);
    expect(sim.spring.strike(1, 'missile')).toBe(false); // em paz, nada
    sim.setWar(0, 1, true);
    expect(sim.spring.strike(0, 'missile')).toBe(false); // nunca a própria
    expect(sim.spring.strike(1, 'missile')).toBe(true);
    expect(sim.spring.producing).toBe(false);
    expect(springEvents(sim.drainEvents()).find((e) => e.phase === 'maintenance')).toMatchObject({ cause: 'missile', by: 1, owner: 0 });
    // sem equipe: o tempo cheio (180 s)
    run(SPRING.maintSeconds - 2);
    expect(sim.spring.maint).toBeGreaterThan(0);
    run(3);
    expect(sim.spring.maint).toBe(0);
    expect(springEvents(events).some((e) => e.phase === 'restored')).toBe(true);
    // proteção: novo ataque não pega por 60 s
    expect(sim.spring.strike(1, 'missile')).toBe(false);
    run(SPRING.guardSeconds + 1);
    // ogiva: 420 s; com quatro cidadãos, três vezes mais rápido
    expect(sim.spring.strike(1, 'nuclear')).toBe(true);
    sim.players[0]!.citizens = 10;
    expect(parseCommand({ type: 'spring_crew', count: 4 })).toEqual({ type: 'spring_crew', count: 4 });
    expect(parseCommand({ type: 'spring_crew', count: 9 })).toBeNull();
    expect(sim.applyCommand(1, { type: 'spring_crew', count: 4 })).toMatch(/não é sua/);
    expect(sim.applyCommand(0, { type: 'spring_crew', count: 4 })).toBeNull();
    expect(sim.spring.crew).toBe(4);
    expect(sim.population(0).idle).toBe(6);
    run(Math.ceil(SPRING.nuclearSeconds / 3) + 1);
    expect(sim.spring.maint).toBe(0);
    // a equipe volta ao trabalho quando acaba
    run(1);
    expect(sim.spring.crew).toBe(0);
    expect(sim.population(0).idle).toBe(10);
  });

  it('míssil no bloco: precisa de guerra com o dono; no impacto, manutenção (o bloco não sofre dano)', () => {
    const { sim, c, cs, at, run } = setup();
    at('infantry', 0, 1);
    freeze(sim);
    run(SPRING.captureSeconds + 1);
    const st = { fund: 1e12 };
    const link: NationalLink = {
      techs: () => [...BUILDING_TECHS, 'guided_munitions', 'ballistic_missiles'],
      infrastructureIndex: () => 1,
      stability: () => 60,
      worksFundUsd: () => st.fund,
      chargeWorks: () => true,
      refundWorks: () => undefined,
    };
    sim.national = link;
    const p = sim.players[1]!;
    for (const r of Object.keys(p.resources) as (keyof typeof p.resources)[]) p.resources[r] = 2000;
    let silo = null;
    for (let cy = 46; cy < 58 && !silo; cy++)
      for (let cx = 44; cx < 58 && !silo; cx++)
        if (sim.applyCommand(1, { type: 'build', buildingType: 'missile_silo', cx, cy }) === null) silo = sim.buildings.find((b) => b.type === 'missile_silo')!;
    expect(silo).toBeTruthy();
    run(BUILDINGS.missile_silo.buildSeconds + 1);
    sim.air.silo(silo!.id).missiles = 1;
    const target = { x: c.x * cs, y: c.y * cs };
    const tc = sim.grid.worldToCell(target);
    (sim.explored[1] ??= new Uint8Array(SIZE * SIZE))[tc.cy * SIZE + tc.cx] = 1;
    expect(sim.applyCommand(1, { type: 'missile_prepare', buildingId: silo!.id, ...target })).toMatch(/Fonte Central/);
    sim.setWar(0, 1, true);
    expect(sim.applyCommand(1, { type: 'missile_prepare', buildingId: silo!.id, ...target })).toBeNull();
    const l = sim.air.launches[0]!;
    // o dono da fonte é o alvo (alerta e interceptação)
    expect(l.targetOwner).toBe(0);
    run(15);
    expect(sim.applyCommand(1, { type: 'missile_authorize', launchId: l.id })).toBeNull();
    run(10 + l.flightTicks / TICK_RATE);
    expect(l.state).toBe('impact');
    expect(sim.spring.maint).toBeGreaterThan(0);
    expect(sim.spring.cause).toBe('missile');
    expect(sim.spring.owner).toBe(0);
  });

  it('espião: só contra dono em guerra; ao lado do bloco, manutenção anônima e o espião é consumido', () => {
    const { sim, run, at, events } = setup();
    at('infantry', 0, 1);
    freeze(sim);
    run(SPRING.captureSeconds + 1);
    const spy = at('spy', 1, 1, Math.PI);
    expect(parseCommand({ type: 'spy_spring', unitId: spy.id })).toEqual({ type: 'spy_spring', unitId: spy.id });
    expect(sim.applyCommand(1, { type: 'spy_spring', unitId: spy.id })).toMatch(/guerra/);
    expect(sim.applyCommand(0, { type: 'spy_spring', unitId: spy.id })).toMatch(/Espião inválido/);
    sim.setWar(0, 1, true);
    expect(sim.applyCommand(1, { type: 'spy_spring', unitId: spy.id })).toBeNull();
    run(SPY.sabotageSeconds + 2);
    expect(sim.spring.maint).toBeGreaterThan(0);
    expect(sim.spring.cause).toBe('sabotage');
    const ev = springEvents(events).find((e) => e.phase === 'maintenance')!;
    expect(ev.by).toBeUndefined();
    expect(sim.entities.has(spy.id)).toBe(false);
  });

  it('snapshot: dono e manutenção para todos; a disputa só para quem vê; equipe só para o dono', () => {
    const { sim, run, at } = setup({ war: true });
    at('infantry', 0, 1);
    freeze(sim);
    run(SPRING.captureSeconds + 1);
    sim.spring.strike(1, 'missile');
    sim.players[0]!.citizens = 4;
    sim.applyCommand(0, { type: 'spring_crew', count: 2 });
    const far = makeSnapshot(sim, [], { slot: 1, memory: new FogMemory() }).spring!;
    expect(far.owner).toBe(0);
    expect(far.maint).toBeGreaterThan(0);
    expect(far.cause).toBe('missile');
    expect(far.state).toBeUndefined();
    expect(far.crew).toBeUndefined();
    const own = makeSnapshot(sim, [], { slot: 0, memory: new FogMemory() }).spring!;
    expect(own.state).toBe('held');
    expect(own.crew).toBe(2);
    expect(own.crewTarget).toBe(2);
    // mapas sem a fonte não levam o campo
    const plain = new Simulation({ map: flatMap(32), playerCount: 2, startingUnits: [] });
    expect(makeSnapshot(plain, []).spring).toBeUndefined();
  });

  it('salvar e carregar continua igual', () => {
    const { sim, run, at } = setup({ war: true });
    at('infantry', 0, 1);
    at('infantry', 1, 3, Math.PI);
    freeze(sim);
    run(12);
    const copy = Simulation.deserialize(sim.serialize());
    expect(copy.grid.occupant(sim.map.spring!.cx, sim.map.spring!.cy)).toBe(SPRING_OCCUPANT);
    for (let i = 0; i < 40 * TICK_RATE; i++) {
      sim.step();
      copy.step();
    }
    expect(copy.spring.toSave()).toEqual(sim.spring.toSave());
  });
});
