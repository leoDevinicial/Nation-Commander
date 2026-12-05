import { describe, expect, it } from 'vitest';
import { BUILDINGS, REPAIR, TICK_RATE, type BuildingType } from '../sim/config.ts';
import { parseCommand } from '../sim/commands.ts';
import { Simulation } from '../sim/Simulation.ts';
import { FogMemory, makeSnapshot } from '../sim/snapshot.ts';
import type { Building, Cell } from '../sim/types.ts';
import { TEST_START, flatMap } from './helpers.ts';

/** Reparo por cidadãos (05/12). */
const run = (sim: Simulation, seconds: number) => {
  for (let i = 0; i < seconds * TICK_RATE; i++) sim.step();
};

function setup(citizens = 10) {
  const s = new Simulation({ map: flatMap(), playerCount: 2, startingUnits: [], startingResources: { ...TEST_START } });
  s.players[0]!.citizens = citizens;
  return s;
}

/** Edifício pronto, sem pagar nem checar o terreno. */
function ready(s: Simulation, type: BuildingType, cell: Cell): Building {
  const b = (s as unknown as { addBuilding: (t: BuildingType, o: number, c: Cell, p: number) => Building }).addBuilding(type, 0, cell, 1);
  s.staff(0);
  return b;
}

/** Segundos para a vida inteira voltar com 4 cidadãos. */
const fullSeconds = (t: BuildingType) => Math.max(REPAIR.minSeconds, BUILDINGS[t].buildSeconds * REPAIR.timeFrac);

describe('reparo por cidadãos', () => {
  it('cidadãos selecionados consertam no ritmo de 1/4 cada e pagam pelo que consertam', () => {
    const s = setup();
    const b = ready(s, 'house', { cx: 6, cy: 6 });
    b.hp = b.maxHp / 2;
    const wood = s.players[0]!.resources.wood;
    expect(s.applyCommand(0, { type: 'repair', buildingId: b.id, count: 2 })).toBeNull();
    expect(b.repairers).toBe(2);
    expect(s.population(0).builders).toBe(2);
    run(s, 4);
    const perSecond = ((b.maxHp / fullSeconds('house')) * 2) / REPAIR.max;
    expect(b.hp).toBeCloseTo(b.maxHp / 2 + perSecond * 4, 3);
    if (BUILDINGS.house.cost.wood) expect(s.players[0]!.resources.wood).toBeLessThan(wood);
  });

  it('chega à vida cheia, avisa o dono e devolve os cidadãos', () => {
    const s = setup();
    const b = ready(s, 'house', { cx: 6, cy: 6 });
    b.hp = b.maxHp * 0.9;
    s.applyCommand(0, { type: 'repair', buildingId: b.id, count: 4 });
    expect(b.repairers).toBe(4);
    let done = false;
    for (let i = 0; i < (fullSeconds('house') + 2) * TICK_RATE; i++) {
      s.step();
      if (s.drainEvents().some((e) => e.type === 'repaired' && e.id === b.id)) done = true;
    }
    expect(done).toBe(true);
    expect(b.hp).toBe(b.maxHp);
    expect(b.repairers).toBe(0);
    expect(b.repairTarget).toBe(0);
    expect(s.population(0).builders ?? 0).toBe(0);
  });

  it('até 4 por edifício: pedidos somam e param no limite; 0 encerra', () => {
    const s = setup();
    const b = ready(s, 'house', { cx: 6, cy: 6 });
    b.hp = 10;
    s.applyCommand(0, { type: 'repair', buildingId: b.id, count: 3 });
    s.applyCommand(0, { type: 'repair', buildingId: b.id, count: 3 });
    expect(b.repairTarget).toBe(REPAIR.max);
    expect(b.repairers).toBe(REPAIR.max);
    expect(parseCommand({ type: 'repair', buildingId: b.id, count: 5 })).toBeNull();
    s.applyCommand(0, { type: 'repair', buildingId: b.id, count: 0 });
    expect(b.repairers).toBe(0);
  });

  it('sem recursos o reparo espera (e o dono vê o motivo)', () => {
    const s = setup();
    const b = ready(s, 'house', { cx: 6, cy: 6 });
    b.hp = 10;
    s.applyCommand(0, { type: 'repair', buildingId: b.id, count: 4 });
    for (const r of Object.keys(s.players[0]!.resources) as (keyof typeof s.players[0]['resources'])[]) s.players[0]!.resources[r] = 0;
    run(s, 3);
    expect(b.hp).toBe(10);
    const snap = makeSnapshot(s, [], { slot: 0, memory: new FogMemory() }).buildings.find((x) => x.id === b.id)!;
    expect(snap.repairStalled).toBe(true);
    expect(snap.repairers).toBe(4);
    // o inimigo não vê o reparo
    const foe = makeSnapshot(s, [], { slot: 1, memory: new FogMemory() }).buildings.find((x) => x.id === b.id);
    expect(foe?.repairers).toBeUndefined();
  });

  it('recusa obra em andamento, edifício inteiro, edifício alheio e capital ocupada', () => {
    const s = setup();
    const b = ready(s, 'house', { cx: 6, cy: 6 });
    expect(s.applyCommand(0, { type: 'repair', buildingId: b.id, count: 2 })).toMatch(/não está danificado/);
    b.hp = 5;
    expect(s.applyCommand(1, { type: 'repair', buildingId: b.id, count: 2 })).toMatch(/inválido/);
    b.progress = 0.5;
    expect(s.applyCommand(0, { type: 'repair', buildingId: b.id, count: 2 })).toMatch(/em obra/);
    const hq = s.hqOf(0)!;
    hq.hp = 1;
    hq.fallenUntil = s.tick + 100;
    expect(s.applyCommand(0, { type: 'repair', buildingId: hq.id, count: 2 })).toMatch(/Capital ocupada/);
  });

  it('sem cidadão livre nem empregado, ninguém repara', () => {
    const s = setup(0);
    const b = ready(s, 'house', { cx: 6, cy: 6 });
    b.hp = 5;
    expect(s.applyCommand(0, { type: 'repair', buildingId: b.id, count: 2 })).toMatch(/Nenhum cidadão/);
  });
});
