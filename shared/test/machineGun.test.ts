import { describe, expect, it } from 'vitest';
import { MG_BURST, shotImpacts } from '../sim/ballistics.ts';
import { MACHINE_GUN, TICK_RATE, UNITS, emptyStockpile, layTicks } from '../sim/config.ts';
import { checkProduce } from '../sim/production.ts';
import { Simulation } from '../sim/Simulation.ts';
import { makeSnapshot } from '../sim/snapshot.ts';
import type { Unit } from '../sim/types.ts';
import { flatMap } from './helpers.ts';

/** Equipe de Metralhadora (23/12, só na Grande Guerra): monta antes de atirar, cobre um setor e perde para quem dá a volta. */
const L = layTicks('machine_gun', 1);
const run = (sim: Simulation, ticks: number) => {
  for (let i = 0; i < ticks; i++) sim.step();
};
function setup(epoch = true) {
  const sim = new Simulation({ map: flatMap(60), playerCount: 2, startingUnits: [] });
  sim.countries = epoch ? ['W1-GBR', 'W1-DEU'] : ['BRA', 'ARG'];
  sim.setWar(0, 1, true);
  const cs = sim.map.cellSize;
  const mg = sim.addUnit('machine_gun', 0, { x: 30 * cs, y: 30 * cs });
  return { sim, mg };
}
/** `n` infantarias que avançam do leste contra a metralhadora; devolve quem sobrou. */
function assault(facing: number, ready: boolean, n: number) {
  const { sim, mg } = setup();
  mg.facing = facing;
  if (ready) run(sim, 7 * TICK_RATE);
  const foes = Array.from({ length: n }, (_, i) => sim.addUnit('infantry', 1, { x: mg.pos.x + 14, y: mg.pos.y + (i - n / 2) * 1.1 }));
  sim.applyCommand(1, { type: 'attack_move', unitIds: foes.map((f) => f.id), x: mg.pos.x, y: mg.pos.y });
  for (let t = 0; t < 40 * TICK_RATE && mg.hp > 0 && foes.some((f) => f.hp > 0); t++) sim.step();
  return { mg: mg.hp > 0, foes: foes.filter((f) => f.hp > 0).length };
}

describe('equipe de metralhadora', () => {
  it('só existe na Grande Guerra', () => {
    const { sim, mg } = setup(false);
    (sim as unknown as { sandbox: object }).sandbox = { slots: [0], instant: true, aiActive: false, reveal: true };
    const ask = { type: 'sandbox_spawn', unitType: 'machine_gun', x: mg.pos.x, y: mg.pos.y, count: 1, enemy: false, maxed: false } as const;
    expect(sim.applyCommand(0, ask)).toContain('Grande Guerra');
    sim.countries = ['W1-GBR', 'W1-DEU'];
    expect(sim.applyCommand(0, ask)).toBeNull();
  });

  it('sai da base militar, só na Grande Guerra', () => {
    const ask = (epoch: boolean) =>
      checkProduce('machine_gun', {
        buildingType: 'barracks',
        level: 1,
        spec: null,
        progress: 1,
        queueLength: 0,
        resources: Object.fromEntries(Object.keys(emptyStockpile()).map((k) => [k, 9999])) as ReturnType<typeof emptyStockpile>,
        recruits: 50,
        popTotal: 10,
        popCap: 200,
        techs: [],
        militaryResearch: [],
        era: 1,
        epoch,
      } as Parameters<typeof checkProduce>[1]).blocker;
    expect(ask(true)).toBeNull();
    expect(ask(false)).toContain('Grande Guerra');
  });

  it('parada, monta sozinha virada para a frente; para andar, desmonta antes', () => {
    const { sim, mg } = setup();
    mg.facing = 1;
    run(sim, MACHINE_GUN.settleSeconds * TICK_RATE + L + 2);
    expect(mg.lay).toBe(L);
    expect(mg.aim).toBe(1);
    expect(makeSnapshot(sim, []).units.find((u) => u.id === mg.id)!.lay).toBe(1);
    const x = mg.pos.x;
    sim.applyCommand(0, { type: 'move', unitIds: [mg.id], x: x + 10, y: mg.pos.y });
    run(sim, 3);
    expect(mg.lay).toBeLessThan(0);
    expect(mg.pos.x).toBe(x);
    run(sim, Math.round(L * MACHINE_GUN.pack) + 6);
    expect(mg.lay).toBeUndefined();
    expect(mg.pos.x).toBeGreaterThan(x);
  });

  it('não atira antes de montar, e vira o tripé para o alvo fora do setor', () => {
    const { sim, mg } = setup();
    const farm = sim.addBuilding('farm', 1, { cx: 32, cy: 29 }, 1);
    farm.hp = farm.maxHp = 1e6;
    const shots = (u: Unit) => sim.drainEvents().filter((e) => e.type === 'shot' && e.attackerId === u.id).length;
    run(sim, L - 2);
    expect(shots(mg)).toBe(0);
    run(sim, 20);
    expect(shots(mg)).toBeGreaterThan(0);
    // prédio só do outro lado: ergue, vira e volta a atirar mais depressa do que montando do zero
    farm.hp = 0;
    const back = sim.addBuilding('farm', 1, { cx: 26, cy: 29 }, 1);
    back.hp = back.maxHp = 1e6;
    sim.applyCommand(0, { type: 'attack', unitIds: [mg.id], targetId: back.id });
    run(sim, 3);
    expect(mg.lay).toBeLessThan(L);
    expect(mg.lay).toBeGreaterThanOrEqual(Math.round(L * MACHINE_GUN.turnTo));
    run(sim, L);
    expect(mg.lay).toBe(L);
    expect(Math.cos(mg.aim!)).toBeLessThan(-0.7);
  });

  it('montada segura três infantarias de frente, mas cai de surpresa, pelo lado ou para muitas', () => {
    expect(assault(0, true, 3)).toEqual({ mg: true, foes: 0 });
    expect(assault(Math.PI / 2, true, 3).mg).toBe(false);
    expect(assault(0, false, 3).mg).toBe(false);
    expect(assault(0, true, 5).mg).toBe(false);
  });

  it('o dano entra em partes ao longo da rajada; quase não fere veículo', () => {
    const hits = shotImpacts('machine_gun', 8, true);
    expect(hits).toHaveLength(MG_BURST.hits);
    expect((hits.at(-1)! - hits[0]!) / TICK_RATE).toBeLessThan(MG_BURST.rounds * MG_BURST.gap);
    expect(UNITS.machine_gun.weapon.cooldown).toBeGreaterThan(MG_BURST.rounds * MG_BURST.gap);
    expect(UNITS.machine_gun.weapon.vsVehicle).toBeLessThan(UNITS.infantry.weapon.vsVehicle!);
  });
});
