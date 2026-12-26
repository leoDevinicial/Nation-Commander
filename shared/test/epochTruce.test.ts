import { describe, expect, it } from 'vitest';
import { EPOCH_CLOCK, turnsByTime } from '../sim/epochClock.ts';
import { CAPITAL, TICK_RATE } from '../sim/config.ts';
import { Simulation } from '../sim/Simulation.ts';
import { makeSnapshot } from '../sim/snapshot.ts';
import { flatMap } from './helpers.ts';

function match() {
  const sim = new Simulation({ map: flatMap(64), playerCount: 2, startingUnits: [] });
  sim.countries = ['W1-GBR', 'W1-DEU'];
  const home = sim.addBuilding('hq', 0, { cx: 10, cy: 10 }, 1);
  const foe = sim.addBuilding('hq', 1, { cx: 50, cy: 50 }, 1);
  sim.setWar(0, 1, true);
  sim.step();
  return { sim, home, foe };
}
const run = (sim: Simulation, seconds: number) => {
  for (let i = 0; i < seconds * TICK_RATE; i++) sim.step();
};

describe('armistício da Grande Guerra', () => {
  it('cai em 11 de novembro de 1918, depois do aviso, e só nas partidas de verdade', () => {
    const day = (tick: number) => new Date(Date.UTC(1914, 6, 28) + (tick / TICK_RATE) * 86_400_000).toISOString().slice(0, 10);
    expect(day(EPOCH_CLOCK.armisticeTick)).toBe('1918-11-11');
    expect(day(EPOCH_CLOCK.noticeTick)).toBe('1918-03-21');
    expect(['pvp', 'vs_ai', 'sandbox', 'tutorial'].map(turnsByTime)).toEqual([true, true, false, false]);
  });

  it('na trégua ninguém atira; quando ela acaba, a luta volta sozinha', () => {
    const { sim } = match();
    const a = sim.addUnit('infantry', 0, { x: 0, y: 0 });
    const b = sim.addUnit('infantry', 1, { x: 8, y: 0 });
    run(sim, 2);
    expect(a.hp + b.hp).toBeLessThan(a.maxHp + b.maxHp);
    sim.startTruce(10 * TICK_RATE);
    const hp = [a.hp, b.hp];
    expect(sim.applyCommand(0, { type: 'attack', unitIds: [a.id], targetId: b.id })).toBeNull();
    run(sim, 9);
    expect([a.hp, b.hp]).toEqual(hp);
    expect(a.order.kind).toBe('attack');
    expect(makeSnapshot(sim, []).truceUntil).toBe(sim.truceUntil);
    run(sim, 3);
    expect(b.hp).toBeLessThan(hp[1]!);
    expect(makeSnapshot(sim, []).truceUntil).toBeUndefined();
  });

  it('ninguém entra em terra inimiga, mas a ordem fica guardada; em casa anda-se à vontade', () => {
    const { sim, home, foe } = match();
    const c = sim.grid.worldToCell(foe.pos);
    // da beira de fora até a capital inimiga
    let k = 0;
    while (sim.territoryOwner(c.cx - k, c.cy) === 1) k++;
    const u = sim.addUnit('infantry', 0, sim.grid.cellCenter({ cx: c.cx - k - 3, cy: c.cy }));
    const mine = sim.addUnit('infantry', 0, { x: home.pos.x + 14, y: home.pos.y });
    const at = { ...mine.pos };
    sim.startTruce(30 * TICK_RATE);
    sim.applyCommand(0, { type: 'move', unitIds: [u.id], x: foe.pos.x - 10, y: foe.pos.y });
    sim.applyCommand(0, { type: 'move', unitIds: [mine.id], x: at.x, y: at.y + 16 });
    run(sim, 28);
    const cell = sim.grid.worldToCell(u.pos);
    expect(sim.territoryOwner(cell.cx, cell.cy)).not.toBe(1);
    expect(u.order.kind).toBe('move');
    expect(Math.hypot(mine.pos.x - at.x, mine.pos.y - at.y)).toBeGreaterThan(12);
    run(sim, 14);
    const later = sim.grid.worldToCell(u.pos);
    expect(sim.territoryOwner(later.cx, later.cy)).toBe(1);
  });

  it('quem já está em terra inimiga pode sair', () => {
    const { sim, home, foe } = match();
    const u = sim.addUnit('infantry', 0, { x: foe.pos.x - 14, y: foe.pos.y });
    sim.startTruce(60 * TICK_RATE);
    sim.applyCommand(0, { type: 'move', unitIds: [u.id], x: home.pos.x, y: home.pos.y });
    run(sim, 30);
    const c = sim.grid.worldToCell(u.pos);
    expect(sim.territoryOwner(c.cx, c.cy)).not.toBe(1);
  });

  it('a reconstrução cura tudo, menos a capital ocupada e a obra pela metade; o prazo da capital espera', () => {
    const { sim, home, foe } = match();
    const u = sim.addUnit('tank', 0, { x: 0, y: 0 });
    const work = sim.addBuilding('house', 0, { cx: 16, cy: 10 }, 0.4);
    sim.addUnit('infantry', 1, { x: 30, y: 30 });
    u.hp = 5;
    home.hp = 40;
    const half = work.hp;
    foe.hp = 1;
    foe.fallenUntil = sim.tick + CAPITAL.fallSeconds * TICK_RATE;
    const left = foe.fallenUntil - sim.tick;
    sim.startTruce(5 * TICK_RATE);
    sim.rebuild();
    expect([u.hp, home.hp]).toEqual([u.maxHp, home.maxHp]);
    expect(work.hp).toBe(half);
    expect(foe.hp).toBe(1);
    run(sim, 4);
    expect(foe.fallenUntil! - sim.tick).toBe(left);
  });

  it('salvar no meio da trégua guarda o tempo que falta', () => {
    const { sim } = match();
    sim.startTruce(12 * TICK_RATE);
    const back = Simulation.deserialize(sim.serialize());
    expect(back.truceUntil).toBe(sim.truceUntil);
    expect(back.truce).toBe(true);
  });
});
