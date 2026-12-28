import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../sim/config.ts';
import type { Command } from '../sim/commands.ts';
import { DIFFICULTIES, DIFFICULTY, armyCeiling, raidingOnly, type Difficulty } from '../sim/difficulty.ts';
import { Simulation } from '../sim/Simulation.ts';
import { TacticalAI } from '../sim/TacticalAI.ts';
import { flatMap } from './helpers.ts';

/** Justiça da IA (28/12, `docs/IA_JUSTA.md`). */
const MIN = 60 * TICK_RATE;
type Inner = { raid: { slot: number; razed: number } | null; attacking: boolean; lastWaveTick: number; offensives: number };

function field(d: Difficulty, minute: number, troops: number) {
  const sim = new Simulation({ map: flatMap(120), playerCount: 2, startingUnits: [], allAtWar: true });
  sim.difficulty = d;
  sim.tick = minute * MIN;
  const home = sim.hqOf(0)!.pos;
  const army = Array.from({ length: troops }, (_, i) => sim.addUnit('infantry', 0, { x: home.x + 6 + (i % 8), y: home.y + 7 + Math.floor(i / 8) }));
  const ai = new TacticalAI(0);
  return { sim, army, ai, inner: ai as unknown as Inner };
}
const far = (cmds: Command[], at: { x: number; y: number }) => cmds.find((c) => c.type === 'attack_move' && Math.hypot(c.x - at.x, c.y - at.y) < 6);

describe('IA justa no Fácil e no Normal', () => {
  it('teto do exército: cresce com o tempo, menor no Fácil, e não existe no Difícil nem no Brutal', () => {
    for (const m of [5, 15, 30, 60]) expect(armyCeiling('easy', m * MIN)).toBeLessThan(armyCeiling('normal', m * MIN));
    expect(armyCeiling('normal', 600 * MIN)).toBe(DIFFICULTY.normal.army!.max);
    for (const d of ['hard', 'brutal'] as const) {
      expect(armyCeiling(d, MIN)).toBe(Infinity);
      expect(raidingOnly(d, 0)).toBe(false);
    }
    // a guarnição do preparo cabe no teto
    for (const d of DIFFICULTIES) expect(armyCeiling(d, DIFFICULTY[d].prepMinutes * MIN)).toBeGreaterThanOrEqual(DIFFICULTY[d].prepGarrison);
  });

  it('no teto, a IA não forma mais tropa', () => {
    const made = (troops: number) => {
      const { sim, ai } = field('normal', 15, troops);
      const p = sim.players[0]!;
      for (const r of Object.keys(p.resources) as (keyof typeof p.resources)[]) p.resources[r] = 700;
      p.recruits = 4;
      const b = sim.addBuilding('barracks', 0, { cx: 30, cy: 30 }, 1);
      b.workers = 4;
      return ai.think(sim).filter((c) => c.type === 'produce' && c.buildingId === b.id).length;
    };
    expect(made(5)).toBeGreaterThan(0);
    expect(made(armyCeiling('normal', 15 * MIN))).toBe(0);
  });

  it('jogo normal: a primeira ofensiva é pequena, mesmo com muita tropa em casa', () => {
    const wave = (d: Difficulty) => {
      const { sim, ai } = field(d, 16, 30);
      const c = far(ai.think(sim), sim.hqOf(1)!.pos);
      return c?.type === 'attack_move' ? c.unitIds.length : 0;
    };
    expect(wave('easy')).toBe(5);
    expect(wave('normal')).toBe(6);
    expect(wave('hard')).toBeGreaterThan(20);
  });

  it('incursão: derrubou o combinado, volta para casa e descansa; depois da hora da conquista, continua', () => {
    const run = (minute: number) => {
      const { sim, ai, inner, army } = field('normal', minute, 12);
      expect(far(ai.think(sim), sim.hqOf(1)!.pos)).toBeTruthy();
      expect(inner.raid?.slot).toBe(1);
      const foe = sim.hqOf(1)!.pos;
      for (const u of army.slice(0, 6)) u.pos = { x: foe.x - 12, y: foe.y };
      sim.players[0]!.stats.structuresDestroyed += DIFFICULTY.normal.raids!.razes;
      const home = sim.hqOf(0)!.pos;
      const back = ai.think(sim).find((c) => c.type === 'move' && Math.hypot(c.x - home.x, c.y - home.y) < 25 && c.unitIds.includes(army[0]!.id));
      return { back: !!back, raid: inner.raid };
    };
    expect(run(16)).toEqual({ back: true, raid: null });
    expect(run(DIFFICULTY.normal.raids!.conquestMinutes + 1).back).toBe(false);
  });

  it('a incursão em curso sobrevive ao salvamento', () => {
    const { sim, ai } = field('normal', 16, 12);
    ai.think(sim);
    const again = new TacticalAI(0);
    again.load(JSON.parse(JSON.stringify(ai.toSave())) as never);
    expect(again.toSave()).toEqual(ai.toSave());
    expect(again.toSave().raid?.slot).toBe(1);
  });
});
