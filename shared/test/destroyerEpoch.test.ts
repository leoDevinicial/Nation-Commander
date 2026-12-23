import { describe, expect, it } from 'vitest';
import { DEPTH_CHARGE, shotImpacts } from '../sim/ballistics.ts';
import { TICK_RATE, Terrain, UNITS } from '../sim/config.ts';
import { Simulation } from '../sim/Simulation.ts';
import { canHit } from '../sim/targeting.ts';
import type { SimEvent } from '../sim/types.ts';
import { flatMap } from './helpers.ts';

/** Mapa 48×48 com mar a leste; contratorpedeiro da nação 0 a `gap` células do submarino da nação 1. */
function hunt(epoch: boolean, gap = 5) {
  const map = flatMap(48, (set) => {
    for (let y = 0; y < 48; y++) for (let x = 20; x < 48; x++) if (!(y > 38 && x > 38)) set(x, y, Terrain.Water);
  });
  map.spawns = [
    { cx: 6, cy: 6 },
    { cx: 43, cy: 43 },
  ];
  const sim = new Simulation({ map, playerCount: 2, startingUnits: [] });
  sim.countries = epoch ? ['W1-GBR', 'W1-DEU'] : ['BRA', 'ARG'];
  sim.setWar(0, 1, true);
  const ship = sim.addUnit('frigate', 0, sim.grid.cellCenter({ cx: 26, cy: 15 }));
  const sub = sim.addUnit('submarine', 1, sim.grid.cellCenter({ cx: 26 + gap, cy: 15 }));
  const shots: Extract<SimEvent, { type: 'shot' }>[] = [];
  const run = (seconds: number, stop = () => false) => {
    let t = 0;
    for (; t < seconds * TICK_RATE && !stop(); t++) {
      sim.step();
      for (const e of sim.drainEvents()) if (e.type === 'shot') shots.push(e);
    }
    return t / TICK_RATE;
  };
  return { sim, ship, sub, shots, run };
}

describe('contratorpedeiro (Primeira Grande Guerra)', () => {
  it('só no modo a fragata atinge o submarino; o encouraçado e as torres seguem sem alcançá-lo', () => {
    const { sub } = hunt(true);
    expect(canHit('frigate', sub, true)).toBe(true);
    expect(canHit('frigate', sub)).toBe(false);
    expect(canHit('battleship', sub, true)).toBe(false);
    expect(canHit(null, sub, true)).toBe(false);
  });

  it('persegue o submarino, chega perto, dá o bordo e o afunda; sobra vida', () => {
    const { ship, sub, shots, run, sim } = hunt(true);
    const secs = run(60, () => sub.hp <= 0);
    expect(sub.hp).toBeLessThanOrEqual(0);
    expect(ship.hp).toBeGreaterThan(UNITS.frigate.maxHp * 0.2);
    expect(secs).toBeGreaterThan(8);
    const depth = shots.filter((s) => s.depth);
    expect(depth.length).toBeGreaterThan(2);
    for (const s of depth) {
      expect(s.attackerId).toBe(ship.id);
      expect(Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y)).toBeLessThanOrEqual(DEPTH_CHARGE.range + UNITS.submarine.radius + 0.6);
    }
    // bordo voltado para o alvo: o rumo fica de través
    const last = depth.at(-1)!;
    const aim = Math.atan2(last.to.y - last.from.y, last.to.x - last.from.x);
    expect(Math.abs(Math.cos(ship.facing - aim))).toBeLessThan(0.35);
    expect(sim.greatWar).toBe(true);
  });

  it('no jogo de hoje a fragata continua sem atingir o submarino', () => {
    const { sub, shots, run } = hunt(false);
    run(12);
    expect(sub.hp).toBe(UNITS.submarine.maxHp);
    expect(shots.some((s) => s.depth)).toBe(false);
  });

  it('o dano entra na explosão, dois segundos depois do lançamento', () => {
    expect(shotImpacts('frigate', 3, true, true)).toEqual([DEPTH_CHARGE.flight * TICK_RATE + 1]);
    expect(shotImpacts('frigate', 3, true)[0]).not.toBe(DEPTH_CHARGE.flight * TICK_RATE + 1);
  });
});
