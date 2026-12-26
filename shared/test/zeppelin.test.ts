import { describe, expect, it } from 'vitest';
import { AIR, AIRCRAFT, FLIGHT_SIGHT, ZEPPELIN } from '../sim/air.ts';
import { parseCommand } from '../sim/commands.ts';
import { BUILDINGS, TICK_RATE } from '../sim/config.ts';
import { NOT_1914, notInWar } from '../sim/epochArsenal.ts';
import { Simulation } from '../sim/Simulation.ts';
import { airView } from '../sim/snapshot.ts';
import type { SimEvent } from '../sim/types.ts';
import { flatMap } from './helpers.ts';

/** Duas nações de 1914 em guerra, com o hangar de zepelins pronto e um prédio inimigo conhecido a `gap` células. */
function match(o: { epoch?: boolean; gap?: number; enemyBase?: boolean } = {}) {
  const sim = new Simulation({ map: flatMap(96), playerCount: 2, startingUnits: [] });
  sim.eras = true;
  sim.countries = o.epoch === false ? ['BRA', 'ARG'] : ['W1-GBR', 'W1-DEU'];
  sim.formalWar = (a, b) => a !== b;
  sim.hostile = (a, b) => a !== b;
  for (const p of sim.players) {
    p.recruits = 50;
    for (const k of Object.keys(p.resources) as (keyof typeof p.resources)[]) p.resources[k] = 100_000;
  }
  const base = sim.addBuilding(o.epoch === false ? 'airbase' : 'airship_hangar', 0, { cx: 20, cy: 60 }, 1);
  const gap = o.gap ?? 25;
  const target = sim.addBuilding('warehouse', 1, { cx: 20 + gap, cy: 60 }, 1);
  const foe = o.enemyBase ? sim.addBuilding('airbase', 1, { cx: 20 + gap + 6, cy: 66 }, 1) : null;
  const events: SimEvent[] = [];
  const run = (secs: number, until?: () => boolean) => {
    for (let i = 0; i < secs * TICK_RATE; i++) {
      sim.step();
      events.push(...sim.drainEvents());
      if (until?.()) return true;
    }
    return false;
  };
  const ship = () => {
    expect(sim.air.build(0, base.id, 'zeppelin')).toBeNull();
    const a = sim.air.aircraft.at(-1)!;
    a.state = 'ready';
    return a;
  };
  // descoberto, como depois de uma patrulha
  (sim.air as unknown as { known: Record<number, Set<number>> }).known[0] = new Set([target.id]);
  return { sim, base, target, foe, events, run, ship };
}

describe('zepelim', () => {
  it('só existe na Grande Guerra, sai do Hangar de Zepelins e vai até dois por nação', () => {
    const today = match({ epoch: false });
    expect(today.sim.air.buildBlocker(0, today.base.id, 'zeppelin')).toMatch(/Grande Guerra/);
    expect(today.sim.placementError(0, 'airship_hangar', { cx: 40, cy: 40 })).toMatch(/Grande Guerra/);
    const { sim, base, ship } = match();
    expect(sim.air.buildBlocker(0, base.id, 'drone')).toBe(NOT_1914);
    // cada prédio com o seu: a base aérea não faz zepelim e o hangar não faz avião
    const field = sim.addBuilding('airbase', 0, { cx: 8, cy: 60 }, 1);
    field.level = 5;
    expect(sim.air.buildBlocker(0, field.id, 'zeppelin')).toMatch(/Hangar de Zepelins/);
    expect(sim.air.buildBlocker(0, field.id, 'fighter')).toBeNull();
    expect(sim.air.buildBlocker(0, base.id, 'fighter')).toMatch(/só constrói zepelins/);
    // projeto: um por nação
    expect(sim.placementError(0, 'airship_hangar', { cx: 40, cy: 40 })).toMatch(/só um por nação/);
    expect(BUILDINGS.airship_hangar.project).toBeDefined();
    ship();
    ship();
    expect(sim.air.buildBlocker(0, base.id, 'zeppelin')).toMatch(/Limite de 2/);
    expect(sim.air.missionBlocker(0, base.id, sim.air.aircraft.map((a) => a.id), 'recon', { x: 40, y: 40 })).toMatch(/sozinho/);
  });

  it('hangar destruído: o que está guardado se perde, o que está voando volta e não tem onde pousar', () => {
    const { sim, base, events, run, ship } = match();
    ship();
    const away = ship();
    expect(sim.air.launchMission(0, base.id, [away.id], 'recon', { x: base.pos.x + 30, y: base.pos.y })).toBeNull();
    run(3);
    base.hp = 0;
    run(1);
    expect(sim.air.aircraft.map((a) => a.id)).toEqual([away.id]);
    run(120, () => !sim.air.aircraft.length);
    expect(events.filter((e) => e.type === 'aircraft_lost')).toHaveLength(2);
  });

  it('fica sobre o alvo, solta as bombas em passagens e volta para a base', () => {
    const { sim, base, target, events, run, ship } = match();
    const a = ship();
    target.hp = target.maxHp = 5000;
    expect(sim.air.launchMission(0, base.id, [a.id], 'strike', { buildingId: target.id })).toBeNull();
    const m = sim.air.missions[0]!;
    expect(run(90, () => m.state === 'over')).toBe(true);
    const over = sim.tick;
    expect(airView(sim, 0).flights[0]).toMatchObject({ plane: 'zeppelin', state: 'over', vx: 0, hull: 1 });
    expect(run(60, () => m.state === 'returning')).toBe(true);
    expect((sim.tick - over) / TICK_RATE).toBeCloseTo(ZEPPELIN.passes * ZEPPELIN.passSeconds, 0);
    const drops = events.filter((e) => e.type === 'air_strike');
    expect(drops).toHaveLength(ZEPPELIN.passes);
    expect(drops.every((e) => e.type === 'air_strike' && e.airship === m.id)).toBe(true);
    // na diplomacia, o bombardeio inteiro é um ataque só
    expect(drops.filter((e) => e.type === 'air_strike' && !e.repeat)).toHaveLength(1);
    expect(target.hp).toBeLessThan(5000 - 600);
    // continua de onde estava (sem salto) e termina em manutenção
    expect(Math.hypot(sim.air.missionPos(m).x - target.pos.x, sim.air.missionPos(m).y - target.pos.y)).toBeLessThan(1);
    expect(run(90, () => a.state === 'maintenance')).toBe(true);
  });

  it('se o alvo cai, passa ao prédio inimigo ao lado; sem nenhum, volta mais cedo', () => {
    const { sim, base, target, events, run, ship } = match();
    const other = sim.addBuilding('house', 1, { cx: target.cell.cx + 5, cy: target.cell.cy }, 1);
    target.hp = other.hp = 1;
    const a = ship();
    sim.air.launchMission(0, base.id, [a.id], 'strike', { buildingId: target.id });
    const m = sim.air.missions[0]!;
    run(90, () => m.state === 'over');
    const over = sim.tick;
    run(60, () => m.state === 'returning');
    expect(events.filter((e) => e.type === 'air_strike').length).toBeGreaterThan(0);
    // os dois caíram (o que sobra do inimigo está longe do alvo)
    expect(sim.buildings.filter((b) => (b.id === target.id || b.id === other.id) && b.hp > 0).map((b) => b.type)).toEqual([]);
    expect((sim.tick - over) / TICK_RATE).toBeLessThan(ZEPPELIN.passes * ZEPPELIN.passSeconds);
  });

  it('em patrulha, revela o mapa embaixo dele por todo o caminho', () => {
    const { sim, base, run, ship } = match({ gap: 60 });
    const a = ship();
    const p = { x: base.pos.x + 50, y: base.pos.y };
    expect(sim.air.launchMission(0, base.id, [a.id], 'recon', p)).toBeNull();
    const m = sim.air.missions[0]!;
    run(10);
    const mid = sim.air.missionPos(m);
    expect(sim.air.flightSights()[0]).toMatchObject({ owner: 0, sight: FLIGHT_SIGHT.zeppelin });
    expect(mid.x).toBeGreaterThan(base.pos.x + 20);
    run(60, () => m.state === 'over');
    run(ZEPPELIN.patrolSeconds - 3);
    expect(m.state).toBe('over');
    expect(run(5, () => m.state === 'returning')).toBe(true);
    expect(m.result!.text).toMatch(/Patrulha/);
  });

  it('a antiaérea atira nele o tempo todo e precisa de vários acertos; a manutenção conserta o casco', () => {
    const { sim, base, target, events, run, ship } = match();
    const a = ship();
    for (let i = 0; i < 6; i++) sim.addUnit('mobile_aa', 1, { x: target.pos.x + 2 + i, y: target.pos.y + 4 });
    sim.air.launchMission(0, base.id, [a.id], 'strike', { buildingId: target.id });
    run(120, () => sim.air.missions[0]!.state === 'done');
    const shots = events.filter((e) => e.type === 'flak');
    const hits = shots.filter((e) => e.type === 'flak' && e.hit);
    expect(shots.length).toBeGreaterThan(10);
    expect(hits).toHaveLength(ZEPPELIN.hull);
    expect(events.filter((e) => e.type === 'aircraft_lost')).toHaveLength(1);
    expect(sim.air.aircraft).toHaveLength(0);

    const b = ship();
    b.hull = 2;
    b.state = 'maintenance';
    b.timer = 2;
    run(1);
    expect(b.state).toBe('ready');
    expect(b.hull).toBeUndefined();
  });

  it('caças prontos do inimigo decolam sozinhos quando ele aparece, e podem derrubá-lo em ondas', () => {
    const { sim, base, target, foe, events, run, ship } = match({ enemyBase: true });
    const a = ship();
    for (let i = 0; i < 4; i++) {
      expect(sim.air.build(1, foe!.id, 'fighter')).toBeNull();
      sim.air.aircraft.at(-1)!.state = 'ready';
    }
    sim.air.launchMission(0, base.id, [a.id], 'strike', { buildingId: target.id });
    const z = sim.air.missions[0]!;
    expect(run(60, () => sim.air.missions.some((m) => m.kind === 'intercept'))).toBe(true);
    const chase = sim.air.missions.find((m) => m.kind === 'intercept')!;
    expect(chase).toMatchObject({ owner: 1, chase: z.id });
    expect(chase.aircraft).toHaveLength(4);
    expect(run(30, () => sim.air.engaged(z.id))).toBe(true);
    // uma onda de cada vez
    expect(sim.air.missions.filter((m) => m.kind === 'intercept' && m.state === 'outbound')).toHaveLength(1);
    run(8);
    const hurt = !sim.air.aircraft.includes(a) || (a.hull ?? ZEPPELIN.hull) < ZEPPELIN.hull;
    expect(hurt).toBe(true);
    expect(events.some((e) => e.type === 'dogfight' && e.owner === 1)).toBe(true);
    // os que sobraram voltam e entram em manutenção
    run(40);
    expect(sim.air.aircraft.filter((x) => x.type === 'fighter' && x.state === 'mission' && x.missionId === chase.id)).toHaveLength(0);
  });

  it('a missão em curso sobrevive ao salvamento; a interceptação nunca vem de um comando', () => {
    const { sim, base, target, run, ship } = match();
    const a = ship();
    sim.air.launchMission(0, base.id, [a.id], 'strike', { buildingId: target.id });
    run(90, () => sim.air.missions[0]!.state === 'over');
    a.hull = 3;
    const save = sim.air.toSave();
    sim.air.load(save);
    expect(sim.air.missions[0]!.state).toBe('over');
    expect(airView(sim, 0).flights[0]!.hull).toBe(0.6);
    expect(parseCommand({ type: 'air_mission', buildingId: 1, aircraftIds: [1], mission: 'intercept', x: 1, y: 1 })).toBeNull();
    expect(AIR.hangarPerBase).toBe(4);
  });

  it('1939: os zepelins saem de serviço com parte do custo de volta, o hangar fica de pé sem produzir e não dá para erguer outro', () => {
    const { sim, base, events, run, ship } = match();
    ship();
    const away = ship();
    expect(sim.air.launchMission(0, base.id, [away.id], 'recon', { x: base.pos.x + 30, y: base.pos.y })).toBeNull();
    run(3);
    const works = sim.addBuilding('airship_hangar', 1, { cx: 70, cy: 20 }, 0.5);
    const p = sim.players[0]!;
    p.resources.iron = p.resources.oil = p.resources.supplies = 0;
    const pilots = p.recruits;
    sim.changeCountry(0, 'W2-GBR');
    sim.changeCountry(1, 'W2-DEU');
    sim.retireAirships();
    expect(sim.air.aircraft).toEqual([]);
    expect(sim.air.missions).toEqual([]);
    expect(p.recruits).toBe(pilots + 2);
    expect(p.resources.iron).toBe(2 * Math.floor(AIRCRAFT.zeppelin.cost.iron! * ZEPPELIN.retireRefund));
    run(1);
    expect(events.filter((e) => e.type === 'airships_retired')).toMatchObject([
      { owner: 0, count: 2, works: false },
      { owner: 1, count: 0, works: true },
    ]);
    // o hangar pronto continua, sem gente e sem produzir; a obra pela metade saiu
    expect(sim.entities.get(base.id)).toMatchObject({ workers: 0, workerTarget: 0 });
    expect(sim.entities.get(works.id)).toBeUndefined();
    expect(sim.air.buildBlocker(0, base.id, 'zeppelin')).toBe(notInWar(2));
    expect(sim.placementError(1, 'airship_hangar', { cx: 40, cy: 20 })).toBe(notInWar(2));
    expect(sim.demolishBuilding(0, base.id)).toBeNull();
  });
});
