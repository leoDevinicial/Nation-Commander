import { describe, expect, it } from 'vitest';
import { TICK_RATE, TOWED, UNITS, towedCrew, towedLayTicks, unitWeapon } from '../sim/config.ts';
import { UNIT_ERA } from '../sim/eras.ts';
import { Simulation } from '../sim/Simulation.ts';
import { FogMemory, makeSnapshot } from '../sim/snapshot.ts';
import type { SimEvent, Unit } from '../sim/types.ts';
import { flatMap } from './helpers.ts';

/** Obuseiro Rebocado (19/12): montar antes de atirar, desmontar antes de andar, setor do moderno e guarnição pela vida. */
function setup(era?: 3) {
  const sim = new Simulation({
    map: flatMap(60),
    playerCount: 2,
    startingUnits: [],
    startingResources: { supplies: 900, food: 900, wood: 500, stone: 500, iron: 500, oil: 500, coal: 500, diamond: 0, jade: 0 },
  });
  const cs = sim.map.cellSize;
  const gun = sim.addUnit('towed_artillery', 0, { x: 20 * cs, y: 30 * cs });
  if (era) gun.era = era;
  sim.setWar(0, 1, true);
  return { sim, cs, gun };
}

const run = (sim: Simulation, ticks: number) => {
  for (let i = 0; i < ticks; i++) sim.step();
};

/** Alvo parado e sem arma: uma fazenda inimiga com vida de sobra (perto: na visão e no alcance). */
function farmAt(sim: Simulation, cx: number, cy: number) {
  const farm = sim.addBuilding('farm', 1, { cx, cy }, 1);
  farm.hp = farm.maxHp = 1e6;
  return farm;
}

const shotsBy = (events: SimEvent[], u: Unit) => events.filter((e) => e.type === 'shot' && e.attackerId === u.id).length;

describe('obuseiro rebocado', () => {
  it('existe desde a Guerra Fria, sai da fábrica sem pesquisa e tem as duas variantes pela era', () => {
    expect(UNIT_ERA.towed_artillery).toBe(1);
    expect(UNITS.towed_artillery.producedBy).toBe('factory');
    expect(UNITS.towed_artillery.requires).toBeUndefined();
    expect(unitWeapon('towed_artillery', 1)).toBe(UNITS.towed_artillery.weapon);
    expect(unitWeapon('towed_artillery', 2)).toBe(UNITS.towed_artillery.weapon);
    expect(unitWeapon('towed_artillery', 3)).toBe(TOWED.modern.weapon);
    expect(unitWeapon('towed_artillery', 3).range).toBeGreaterThan(UNITS.towed_artillery.weapon.range);
    expect(towedLayTicks(3)).toBeLessThan(towedLayTicks(1));
  });

  it('monta antes do primeiro tiro e só então atira', () => {
    const { sim, gun } = setup();
    farmAt(sim, 22, 29);
    const L = towedLayTicks(gun.era);
    let firstShot = -1;
    for (let t = 1; t <= L + 20 && firstShot < 0; t++) {
      sim.step();
      if (shotsBy(sim.drainEvents(), gun)) firstShot = t;
    }
    expect(firstShot).toBeGreaterThanOrEqual(L);
    expect(gun.lay).toBe(L);
    expect(gun.activity).toBe('attacking');
    // o snapshot mostra a peça montada (1) e o rumo da carreta
    const view = makeSnapshot(sim, [], { slot: 1, memory: new FogMemory() }).units.find((u) => u.id === gun.id)!;
    expect(view.lay).toBe(1);
    expect(view.aim).toBeTypeOf('number');
  });

  it('desmonta antes de andar e não é empurrado enquanto montado', () => {
    const { sim, cs, gun } = setup();
    farmAt(sim, 22, 29);
    const L = towedLayTicks(gun.era);
    run(sim, L + 5);
    expect(gun.lay).toBe(L);
    // tropa própria encostada: quem sai do lugar é ela
    const pal = sim.addUnit('apc', 0, { x: gun.pos.x + 0.3, y: gun.pos.y });
    const before = { ...gun.pos };
    run(sim, 10);
    expect(gun.pos).toEqual(before);
    expect(Math.hypot(pal.pos.x - gun.pos.x, pal.pos.y - gun.pos.y)).toBeGreaterThan(0.3);
    expect(sim.applyCommand(0, { type: 'move', unitIds: [gun.id], x: 20 * cs, y: 50 * cs })).toBeNull();
    run(sim, L - 2);
    expect(gun.pos).toEqual(before);
    expect(gun.lay).toBeLessThan(0);
    run(sim, 10);
    expect(gun.lay).toBeUndefined();
    expect(gun.pos.y).toBeGreaterThan(before.y);
  });

  it('o clássico gira 360° montado; o moderno desmonta para virar a carreta', () => {
    for (const era of [undefined, 3] as const) {
      const { sim, gun } = setup(era);
      const east = farmAt(sim, 22, 29);
      const L = towedLayTicks(gun.era);
      run(sim, L + 5);
      expect(gun.lay).toBe(L);
      // alvo atrás da peça: o leste some e aparece um a oeste
      east.hp = 0;
      sim.step();
      farmAt(sim, 16, 29);
      sim.drainEvents();
      if (era === 3) {
        // fora do setor de ±45°: desmonta e monta de novo virado para o alvo, sem atirar no meio
        run(sim, 2 * L - 2);
        expect(shotsBy(sim.drainEvents(), gun)).toBe(0);
        run(sim, 10);
        expect(gun.lay).toBe(L);
        expect(Math.abs(Math.cos(gun.aim!) + 1)).toBeLessThan(0.05);
      } else {
        // a recarga do último tiro pode levar até 4,5 s; depois atira sem desmontar
        run(sim, 5 * TICK_RATE);
        expect(shotsBy(sim.drainEvents(), gun)).toBeGreaterThan(0);
        expect(gun.lay).toBe(L);
      }
    }
  });

  it('com menos guarnição (menos vida), a recarga fica mais lenta; o reparo devolve a guarnição', () => {
    expect(towedCrew(1, 1)).toEqual({ crew: 3, mul: 1 });
    expect(towedCrew(1, 0.2).crew).toBe(1);
    expect(towedCrew(3, 1).crew).toBe(4);
    expect(towedCrew(3, 0.6)).toEqual({ crew: 3, mul: 1.2 });
    const count = (hpFrac: number) => {
      const { sim, gun } = setup();
      gun.hp = gun.maxHp * hpFrac;
      farmAt(sim, 22, 29);
      run(sim, towedLayTicks(gun.era) + 2);
      sim.drainEvents();
      run(sim, 60 * TICK_RATE);
      return shotsBy(sim.drainEvents(), gun);
    };
    const full = count(1);
    const low = count(0.2);
    expect(low).toBeLessThan(full);
    expect(full / low).toBeCloseTo(TOWED.classic.crew[2]!.mul, 0);
  });

  it('parado sem ordem, montado, não desmonta para perseguir quem saiu do alcance', () => {
    const { sim, cs, gun } = setup();
    // um explorador próprio enxerga longe; o alvo começa no alcance e se afasta
    sim.addUnit('scout', 0, { x: 25 * cs, y: 30 * cs });
    const foe = sim.addUnit('engineer', 1, { x: 26 * cs, y: 31 * cs });
    foe.hp = foe.maxHp = 1e6;
    const L = towedLayTicks(gun.era);
    run(sim, L + 5);
    expect(gun.lay).toBe(L);
    foe.pos = { x: 45 * cs, y: 31 * cs };
    foe.order = { kind: 'idle' };
    const at = { ...gun.pos };
    run(sim, 3 * TICK_RATE);
    expect(gun.pos).toEqual(at);
    expect(gun.lay).toBe(L);
  });
});
