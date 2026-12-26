import { describe, expect, it } from 'vitest';
import { AIRCRAFT_TYPES, type AircraftType } from '../sim/air.ts';
import { BUILDINGS, MILITARY_RESEARCH, TICK_RATE, MILITARY_RESEARCH_IDS, UNITS, militaryResearchBlocker, researchLabelIn, unitLabelIn, type BuildingType, type UnitType } from '../sim/config.ts';
import { DIFFICULTIES, difficultyText } from '../sim/difficulty.ts';
import { NOT_1914, type EpochWar } from '../sim/epochArsenal.ts';
import { BUILDING_ERA, NEVER, UNIT_ERA, aircraftEra, buildingEra, researchEra, unitEra } from '../sim/eras.ts';
import { checkProduce } from '../sim/production.ts';
import { Simulation, type NationalLink } from '../sim/Simulation.ts';
import { TacticalAI } from '../sim/TacticalAI.ts';
import { MODS, MOD_IDS, modText } from '../sim/modernization.ts';
import { planUpgrade } from '../sim/upgrades.ts';
import { NationalSimulation } from '../strategic/NationalSimulation.ts';
import { TECH_IDS, researchBlocker, techLabel, type TechId } from '../strategic/technologies.ts';
import { flatMap } from './helpers.ts';

const units = Object.keys(UNITS) as UnitType[];

function match(epoch: EpochWar) {
  const sim = new Simulation({ map: flatMap(48), playerCount: 2, startingUnits: [] });
  sim.eras = true;
  sim.countries = epoch ? (epoch === 2 ? ['W2-GBR', 'W2-DEU'] : ['W1-GBR', 'W1-DEU']) : ['BRA', 'ARG'];
  return sim;
}

const produce = (unit: UnitType, epoch: EpochWar, research: readonly string[] = MILITARY_RESEARCH_IDS) =>
  checkProduce(unit, {
    buildingType: UNITS[unit].producedBy,
    level: 5,
    spec: null,
    progress: 1,
    queueLength: 0,
    resources: { supplies: 9999, food: 9999, wood: 9999, stone: 9999, iron: 9999, oil: 9999, coal: 9999, diamond: 0, jade: 0 },
    recruits: 50,
    popTotal: 10,
    popCap: 200,
    techs: TECH_IDS,
    militaryResearch: research,
    era: 1,
    epoch,
  }).blocker;

describe('arsenal da Primeira Grande Guerra', () => {
  it('as tropas de 1914 saem na era 1, com a pesquisa delas', () => {
    for (const u of ['infantry', 'sniper', 'at_infantry', 'engineer', 'spy', 'tank', 'apc', 'mobile_aa', 'towed_artillery', 'battleship', 'submarine', 'frigate'] as UnitType[]) expect(produce(u, true), u).toBeNull();
    expect(produce('tank', true, [])).toMatch(/pesquisa/);
    expect(produce('sniper', true, [])).toMatch(/pesquisa/);
  });

  it('o que não existia em 1914 é recusado, mesmo com tudo pesquisado', () => {
    for (const u of ['mbt', 'rocket_artillery', 'artillery', 'special_forces', 'missile_submarine', 'aircraft_carrier'] as UnitType[]) expect(produce(u, true), u).toBe(NOT_1914);
    const sim = match(true);
    for (const b of ['missile_silo', 'nuclear_plant', 'space_center', 'solar_farm', 'iron_dome'] as BuildingType[]) expect(sim.placementError(0, b, { cx: 10, cy: 10 }), b).toBe(NOT_1914);
    for (const b of ['airbase', 'research_center', 'residential'] as BuildingType[]) expect(sim.placementError(0, b, { cx: 10, cy: 10 }) ?? '', b).not.toMatch(/era|1914/i);
    expect((['fighter', 'bomber', 'zeppelin', 'drone', 'airlifter', 'recon'] as AircraftType[]).map((a) => aircraftEra(a, true) < NEVER)).toEqual([true, true, true, false, false, true]);
  });

  it('cada pesquisa militar oferecida libera uma tropa da época; as outras não existem', () => {
    const open = MILITARY_RESEARCH_IDS.filter((id) => researchEra(id, UNITS, true) < NEVER);
    expect([...open].sort()).toEqual(['antitank_weapons', 'combat_engineering', 'mobile_air_defense', 'special_operations', 'tracked_armor']);
    // todas alcançáveis em ordem, sem depender de uma que não existe
    const done: string[] = [];
    for (let i = 0; i < 5; i++) for (const id of open) if (!done.includes(id) && militaryResearchBlocker(id, done, 3, 1, true) === null) done.push(id);
    expect(done).toHaveLength(open.length);
    expect(militaryResearchBlocker('rocket_systems', done, 3, 1, true)).toBe(NOT_1914);
  });

  it('todo prédio e tropa liberados têm a pesquisa nacional ao alcance', () => {
    const done: TechId[] = [];
    for (let i = 0; i < 8; i++) for (const id of TECH_IDS) if (researchBlocker(id, done, { era: 1, epoch: true }) === null) done.push(id);
    expect(done).toContain('military_aviation');
    for (const t of ['nuclear_weapons', 'ballistic_missiles', 'cruise_missiles', 'telecom_5g'] as TechId[]) expect(done).not.toContain(t);
    for (const b of (Object.keys(BUILDINGS) as BuildingType[]).filter((x) => buildingEra(x, true) < NEVER)) if (BUILDINGS[b].requiresTech) expect(done, b).toContain(BUILDINGS[b].requiresTech);
    for (const u of units.filter((x) => unitEra(x, true) < NEVER)) if (UNITS[u].requiresTech) expect(done, u).toContain(UNITS[u].requiresTech);
  });

  it('1939 abre o lança-foguetes, as Forças Especiais e a Base de Foguetes V-2, e nada do que veio depois da guerra', () => {
    for (const u of ['rocket_artillery', 'special_forces', 'tank', 'towed_artillery', 'machine_gun'] as UnitType[]) expect(produce(u, 2), u).toBeNull();
    for (const u of ['mbt', 'artillery', 'missile_submarine', 'aircraft_carrier'] as UnitType[]) expect(produce(u, 2), u).toMatch(/Segunda Grande Guerra/);
    const sim = match(2);
    expect(sim.placementError(0, 'missile_silo', { cx: 10, cy: 10 }) ?? '').not.toMatch(/Não existe/);
    for (const b of ['nuclear_plant', 'space_center', 'iron_dome'] as BuildingType[]) expect(sim.placementError(0, b, { cx: 10, cy: 10 }), b).toMatch(/Segunda Grande Guerra/);
    // toda pesquisa oferecida sai em ordem, e cada peça nova tem a pesquisa ao alcance
    const open = MILITARY_RESEARCH_IDS.filter((id) => researchEra(id, UNITS, 2) < NEVER);
    expect(open).toContain('rocket_systems');
    const mil: string[] = [];
    for (let i = 0; i < 8; i++) for (const id of open) if (!mil.includes(id) && militaryResearchBlocker(id, mil, 3, 1, 2) === null) mil.push(id);
    expect(mil).toHaveLength(open.length);
    const done: TechId[] = [];
    for (let i = 0; i < 8; i++) for (const id of TECH_IDS) if (researchBlocker(id, done, { era: 1, epoch: 2 }) === null) done.push(id);
    expect(done).toContain('ballistic_missiles');
    for (const t of ['nuclear_weapons', 'cruise_missiles', 'telecom_5g'] as TechId[]) expect(done).not.toContain(t);
    for (const u of units.filter((x) => unitEra(x, 2) < NEVER)) if (UNITS[u].requiresTech) expect(done, u).toContain(UNITS[u].requiresTech);
  });

  it('o servidor recusa a pesquisa nuclear em 1914 e o jogo de hoje não muda', () => {
    const old = new NationalSimulation(
      [
        { slot: 0, countryId: 'W1-GBR' },
        { slot: 1, countryId: 'W1-DEU' },
      ],
      1,
    );
    const now = new NationalSimulation(
      [
        { slot: 0, countryId: 'BRA' },
        { slot: 1, countryId: 'ARG' },
      ],
      1,
    );
    expect(old.setResearch(0, 'nuclear_weapons')).toBe(NOT_1914);
    expect(old.setResearch(0, 'military_aviation')).toBeNull();
    expect(now.setResearch(0, 'digital_comms')).toBeNull();
    expect(now.setResearch(0, 'military_aviation')).toMatch(/Requer/);
    for (const u of units) expect(unitEra(u)).toBe(UNIT_ERA[u]);
    for (const b of Object.keys(BUILDINGS) as BuildingType[]) expect(buildingEra(b)).toBe(BUILDING_ERA[b] ?? 1);
    expect(produce('tank', false)).toMatch(/Pós-Guerra Fria/);
    expect(AIRCRAFT_TYPES.every((a) => aircraftEra(a) >= 3)).toBe(true);
  });

  it('a IA monta o avião de reconhecimento e os biplanos, e ataca o alvo que já viu', () => {
    const sim = new Simulation({ map: flatMap(36), playerCount: 2, startingUnits: [] });
    sim.countries = ['W1-GBR', 'W1-DEU'];
    const techs = ['military_aviation', 'logistics', 'rapid_training'];
    sim.national = { techs: () => techs, infrastructureIndex: () => 1, stability: () => 60, worksFundUsd: () => 1e9, chargeWorks: () => true, refundWorks: () => {} } as NationalLink;
    sim.difficulty = 'hard';
    sim.setWar(0, 1, true);
    for (const p of sim.players) {
      for (const r of Object.keys(p.resources) as (keyof typeof p.resources)[]) p.resources[r] = 3000;
      p.oilReserve = 3000;
      p.recruits = 10;
    }
    const base = sim.addBuilding('airbase', 1, { cx: 24, cy: 22 }, 1);
    const target = sim.addBuilding('factory', 0, { cx: 8, cy: 8 }, 1);
    base.level = 2;
    sim.air.known[1] = new Set([target.id]);
    const ai = new TacticalAI(1);
    const done: string[] = [];
    for (let t = 0; t < 320; t++) {
      for (const c of ai.think(sim)) if (sim.applyCommand(1, c) === null) done.push(c.type === 'air_mission' ? `missão:${c.mission}` : c.type === 'build_aircraft' ? c.aircraftType : c.type);
      for (let i = 0; i < TICK_RATE; i++) sim.step();
    }
    expect(done).toContain('fighter');
    expect(done).toContain('bomber');
    expect(done).toContain('recon');
    expect(done).toContain('missão:strike');
  }, 30_000);

  it('melhoria de prédio usa o nome de 1914 e para no nível 6, sem falar em avanço de era', () => {
    const plan = (epoch: boolean, type: BuildingType, level: number) =>
      planUpgrade({ type, level, spec: null, progress: 1, upgrading: false }, { ...match(epoch).upgradeWorld(0), techs: [] });
    const label = (epoch: boolean) => plan(epoch, 'tower', 3).requirements.find((r) => r.key === 'tech:guided_munitions')?.label;
    expect(label(false)).toBe('Pesquisa: Munição guiada');
    expect(label(true)).toBe('Pesquisa: Munição de núcleo de aço');
    expect(plan(true, 'factory', 5).toLevel).toBe(6);
    expect(plan(true, 'factory', 6).blocker).toBe('Nível máximo (6) atingido');
    expect(plan(false, 'factory', 6).blocker).toMatch(/próxima era/);
    expect(plan(true, 'airbase', 2).gains.some((g) => g.key === 'fighterGen')).toBe(false);
  });

  it('melhoria de tropa: todas as pesquisas são alcançáveis, com nome de 1914 e o mesmo efeito do jogo', () => {
    const modern = /guiad|digital|térmic|compost|balístic|laser|cerâmica|radar|robó/i;
    const done: TechId[] = [];
    for (let i = 0; i < 8; i++) for (const id of TECH_IDS) if (researchBlocker(id, done, { era: 1, epoch: true }) === null) done.push(id);
    for (const id of MOD_IDS) {
      expect(done, id).toContain(MODS[id].tech);
      const t = modText(id, true);
      expect(`${t.label} ${t.description} ${techLabel(MODS[id].tech, true)}`, id).not.toMatch(modern);
    }
    for (const id of done) expect(techLabel(id, true), id).not.toMatch(modern);
    expect(techLabel('digital_comms')).toBe('Comunicações digitais');

    // a tropa melhora de verdade na instalação, com os mesmos números
    const run = (epoch: boolean) => {
      const sim = match(epoch);
      const techs: string[] = [];
      sim.national = { techs: () => techs, infrastructureIndex: () => 1, stability: () => 60, worksFundUsd: () => 1e9, chargeWorks: () => true, refundWorks: () => {} } as unknown as NationalLink;
      for (const r of Object.keys(sim.players[0]!.resources) as (keyof (typeof sim.players)[0]['resources'])[]) sim.players[0]!.resources[r] = 3000;
      const f = sim.addBuilding('factory', 0, { cx: 10, cy: 10 }, 1);
      const u = sim.addUnit('tank', 0, { x: f.pos.x + 6, y: f.pos.y });
      const refused = sim.applyCommand(0, { type: 'modernize', unitIds: [u.id], mod: 'composite_armor' });
      techs.push('composite_armor');
      const ok = sim.applyCommand(0, { type: 'modernize', unitIds: [u.id], mod: 'composite_armor' });
      const before = u.maxHp;
      for (let t = 0; t < 40 * TICK_RATE; t++) sim.step();
      return { refused, ok, mods: u.mods, gain: u.maxHp / before };
    };
    const old = run(true);
    expect(old.refused).toMatch(/Aços de proteção/);
    expect(old.ok).toBeNull();
    expect(old.mods).toEqual(['composite_armor']);
    expect(old.gain).toBeCloseTo(run(false).gain, 5);
  });
});

describe('Nomes de 1914 nas mensagens do servidor (24/12)', () => {
  it('a recusa cita a tropa e a pesquisa pelo nome que a tela mostra', () => {
    expect(unitLabelIn('frigate', true)).toBe('Contratorpedeiro');
    expect(unitLabelIn('frigate')).toBe(UNITS.frigate.label);
    expect(unitLabelIn('infantry', true)).toBe(UNITS.infantry.label);
    expect(researchLabelIn('special_operations', true)).toBe('Atiradores e espionagem');
    expect(researchLabelIn('special_operations')).toBe(MILITARY_RESEARCH.special_operations.label);
  });
  it('a dificuldade não fala em mísseis', () => {
    for (const d of DIFFICULTIES) expect(difficultyText(d, true)).not.toMatch(/míss|nuclear/i);
  });
});
