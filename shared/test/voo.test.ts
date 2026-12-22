import { describe, expect, it } from 'vitest';
import { HOWITZER_FLIGHT, SHOT_SPEED, TORPEDO_SECONDS, shotImpacts } from '../sim/ballistics.ts';
import { TICK_RATE, UNITS, type UnitType } from '../sim/config.ts';
import { Simulation } from '../sim/Simulation.ts';
import type { Entity } from '../sim/types.ts';
import { flatMap } from './helpers.ts';

/** O dano entra quando o tiro chega, não no disparo (22/12, `ballistics.ts`). */
const setup = () => {
  const sim = new Simulation({ map: flatMap(60), playerCount: 2, startingUnits: [] });
  sim.setWar(0, 1, true);
  return sim;
};
/** Roda até o primeiro tiro de `id`; devolve o tick do disparo e a distância. */
const untilShot = (sim: Simulation, id: number) => {
  for (let i = 0; i < 400; i++) {
    sim.step();
    const s = sim.drainEvents().find((e) => e.type === 'shot' && e.attackerId === id);
    if (s && s.type === 'shot') return { tick: s.tick, d: Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) };
  }
  throw new Error('não atirou');
};
const duel = (type: UnitType, distance: number) => {
  const sim = setup();
  const a = sim.addUnit(type, 0, { x: 30, y: 30 });
  const t = sim.addUnit('scout', 1, { x: 30 + distance, y: 30 });
  t.hp = t.maxHp = 1e6;
  sim.applyCommand(0, { type: 'attack', unitIds: [a.id], targetId: t.id });
  return { sim, a, t };
};
const full = (e: Entity) => e.hp === e.maxHp;

describe('tempo de voo dos tiros', () => {
  for (const [type, start, seconds] of [
    ['infantry', 5, (d) => d / SHOT_SPEED.rifle],
    ['at_infantry', 6, (d) => d / SHOT_SPEED.rocket],
    ['tank', 7, (d) => d / SHOT_SPEED.apfsds],
    ['artillery', 14, (d) => HOWITZER_FLIGHT.base + d / HOWITZER_FLIGHT.speed],
  ] as [UnitType, number, (d: number) => number][])
    it(`${type}: a vida só cai depois do voo desenhado, e sem demora`, () => {
      const { sim, a, t } = duel(type, start);
      const fired = untilShot(sim, a.id);
      let hit = 0;
      for (; full(t) && hit < 60; hit++) sim.step();
      expect(sim.tick - fired.tick).toBe(hit);
      expect(hit / TICK_RATE).toBeGreaterThanOrEqual(seconds(fired.d));
      expect(hit / TICK_RATE).toBeLessThanOrEqual(seconds(fired.d) + 0.25);
    });

  it('toda arma espera pelo menos um tick; o blindado reparte o dano em três e soma o mesmo', () => {
    for (const type of Object.keys(UNITS) as UnitType[]) for (const n of shotImpacts(type, 4)) expect(n).toBeGreaterThanOrEqual(1);
    expect(shotImpacts('submarine', 3)[0]! / TICK_RATE).toBeGreaterThanOrEqual(TORPEDO_SECONDS);
    expect(shotImpacts(null, 10)).toHaveLength(1);
    const { sim, a, t } = duel('apc', 5);
    untilShot(sim, a.id);
    a.cooldown = 1000;
    const seen = new Set<number>();
    for (let i = 0; i < 30; i++) {
      sim.step();
      seen.add(t.hp);
    }
    expect(seen.size).toBe(4);
    expect(t.maxHp - t.hp).toBeCloseTo(UNITS.apc.weapon.damage * (UNITS.apc.weapon.vsInfantry ?? 1) * (UNITS.scout.armor === 'vehicle' ? (UNITS.apc.weapon.vsVehicle ?? 1) : 1));
  });

  it('o tiro vale mesmo se quem atirou morrer; com a paz no meio do voo, não fere', () => {
    const one = duel('artillery', 14);
    untilShot(one.sim, one.a.id);
    one.sim.entities.delete(one.a.id);
    for (let i = 0; i < 40; i++) one.sim.step();
    expect(full(one.t)).toBe(false);

    const two = duel('artillery', 14);
    untilShot(two.sim, two.a.id);
    two.sim.setWar(0, 1, false);
    for (let i = 0; i < 40; i++) two.sim.step();
    expect(full(two.t)).toBe(true);
  });

  it('partida salva com o tiro no ar: o dano chega no mesmo tick', () => {
    const { sim, a, t } = duel('artillery', 14);
    untilShot(sim, a.id);
    const copy = Simulation.deserialize(JSON.parse(JSON.stringify(sim.serialize())));
    for (let i = 0; i < 40; i++) {
      sim.step();
      copy.step();
      expect(copy.entities.get(t.id)!.hp).toBe(t.hp);
    }
    expect(full(t)).toBe(false);
  });
});
