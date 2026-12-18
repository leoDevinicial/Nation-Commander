import { describe, expect, it } from 'vitest';
import { Terrain, type BuildingType } from '../sim/config.ts';
import {
  ARCH,
  ARCH_STYLE_COOLDOWN_TICKS,
  archCap,
  archDefaultStyle,
  archEffectiveStyle,
  archStep,
  archStyleValid,
  archTarget,
  type ArchInput,
  type ArchState,
} from '../sim/architecture.ts';
import { Simulation } from '../sim/Simulation.ts';
import { parseCommand } from '../sim/commands.ts';
import { buildingEffects, compareEffects } from '../sim/upgrades.ts';
import { FogMemory, makeSnapshot } from '../sim/snapshot.ts';
import { ZONING } from '../sim/zoning.ts';
import type { Building, Cell } from '../sim/types.ts';
import { BUILDING_TECHS, TEST_START, flatMap } from './helpers.ts';

const run = (sim: Simulation, ticks: number) => {
  for (let i = 0; i < ticks; i++) sim.step();
};

const input = (o: Partial<ArchInput> = {}): ArchInput => ({ services: 0, jobs: 0, gov: 0, honor: false, era: 1, infra: 1, education: 1, level: 1, type: 'house', ...o });
const full = { services: 3, jobs: 200, gov: 40, honor: true };

function setup(infra = 1) {
  const s = new Simulation({ map: flatMap(40), playerCount: 2, startingUnits: [], startingResources: { ...TEST_START } });
  s.national = {
    techs: () => [...BUILDING_TECHS],
    infrastructureIndex: () => infra,
    humanCapitalIndex: () => 1,
    stability: () => 50,
    worksFundUsd: () => 1e12,
    chargeWorks: () => true,
    refundWorks: () => undefined,
    approval: () => 70,
    growth: () => 3,
    authoritarian: () => 0,
  };
  return s;
}
const force = (s: Simulation, type: BuildingType, cell: Cell, owner = 0): Building =>
  (s as unknown as { addBuilding: (t: BuildingType, o: number, c: Cell, p: number) => Building }).addBuilding(type, owner, cell, 1);

/** Delegacia, escola e hospital ao lado do QG do jogador 0. */
function services(s: Simulation) {
  const hq = s.hqOf(0)!;
  force(s, 'police_station', { cx: hq.cell.cx - 4, cy: hq.cell.cy });
  force(s, 'hospital', { cx: hq.cell.cx - 4, cy: hq.cell.cy - 3 });
  force(s, 'school', { cx: hq.cell.cx + 4, cy: hq.cell.cy - 3 });
}

describe('arquitetura evolutiva (regra)', () => {
  it('a cidade decide o estágio e a era é só o teto: nada sobe pela passagem do tempo', () => {
    // cidade vazia: estágio 1 em qualquer era
    for (const era of [1, 2, 3, 4]) expect(archTarget(input({ era }))).toBe(1);
    // cidade completa: o teto da era segura
    expect(archTarget(input({ ...full, era: 1 }))).toBe(2);
    expect(archTarget(input({ ...full, era: 2 }))).toBe(3);
    expect(archTarget(input({ ...full, era: 3 }))).toBe(4);
    expect(archTarget(input({ ...full, era: 4 }))).toBe(5);
    expect([1, 2, 3, 4].map((e) => archCap(e))).toEqual([2, 3, 4, 5]);
    // serviços e empregos sobem o estágio; o investimento e o nível do prédio também pesam
    const mid = input({ services: 2, jobs: 60, gov: 12, era: 4 });
    expect(archTarget(mid)).toBeGreaterThan(1);
    expect(archTarget({ ...mid, infra: 1.6 })).toBeGreaterThanOrEqual(archTarget({ ...mid, infra: 0.5 }));
    expect(archTarget({ ...mid, level: 7 })).toBeGreaterThan(archTarget(mid));
    // escola usa o capital humano
    const school = input({ ...mid, type: 'school' });
    expect(archTarget({ ...school, education: 1.5 })).toBeGreaterThanOrEqual(archTarget({ ...school, education: 0.5 }));
  });

  it('histerese: nasce no alvo, sobe um estágio por vez depois de alguns ciclos e demora mais para cair', () => {
    const s: ArchState = {};
    expect(archStep(s, 3)).toBe(true);
    expect(s.arch).toBe(3);
    for (let i = 0; i < ARCH.riseEvals - 1; i++) expect(archStep(s, 5)).toBe(false);
    expect(archStep(s, 5)).toBe(true);
    expect(s.arch).toBe(4);
    // oscilação não acumula
    archStep(s, 5);
    archStep(s, 4);
    expect(s.archHold).toBe(0);
    for (let i = 0; i < ARCH.fallEvals - 1; i++) expect(archStep(s, 1)).toBe(false);
    expect(archStep(s, 1)).toBe(true);
    expect(s.arch).toBe(3);
  });

  it('na partida: prédio novo nasce no estágio da cidade, sobe com serviços (com reforma) e o snapshot mostra a todos', () => {
    const s = setup();
    s.players[0]!.era = 4;
    const hq = s.hqOf(0)!;
    const house = force(s, 'house', { cx: hq.cell.cx + 4, cy: hq.cell.cy + 3 });
    expect(house.arch).toBe(1);
    services(s);
    run(s, ZONING.everyTicks * 2);
    expect(house.arch).toBe(1); // ainda na histerese
    run(s, ZONING.everyTicks * (ARCH.riseEvals * 4 + 2));
    expect(house.arch!).toBeGreaterThan(1);
    expect(house.archParts![0]).toBeGreaterThan(0);
    // casa nova na mesma cidade já nasce no estágio dela
    const late = force(s, 'house', { cx: hq.cell.cx + 6, cy: hq.cell.cy + 3 });
    expect(late.arch).toBe(archTarget(s.archInputOf(late)));
    // o dono recebe estágio e pontuação; o rival (com satélite, vendo tudo) recebe o estágio, não a pontuação
    const mine = makeSnapshot(s, [], { slot: 0, memory: new FogMemory() }).buildings.find((b) => b.id === house.id)!;
    expect(mine.arch).toBe(house.arch);
    expect(mine.archParts).toBeDefined();
    s.players[1]!.satellite = { tick: 0 };
    run(s, 1);
    const seen = makeSnapshot(s, [], { slot: 1, memory: new FogMemory() }).buildings.find((b) => b.id === house.id)!;
    expect(seen.arch).toBe(house.arch);
    expect(seen.archParts).toBeUndefined();
  });

  it('o estágio não muda nenhuma regra: mesma vida, mesma produção, mesmo custo', () => {
    const a = setup();
    const b = setup();
    a.players[0]!.era = 4;
    b.players[0]!.era = 4;
    services(a);
    services(b);
    const hq = a.hqOf(0)!;
    // em b a arquitetura fica desligada: o resto da partida tem de ser igual
    (b as unknown as { updateArchitecture: () => void }).updateArchitecture = () => undefined;
    const fa = force(a, 'farm', { cx: hq.cell.cx + 4, cy: hq.cell.cy + 3 });
    const fb = force(b, 'farm', { cx: hq.cell.cx + 4, cy: hq.cell.cy + 3 });
    run(a, ZONING.everyTicks * 30);
    run(b, ZONING.everyTicks * 30);
    expect(fa.arch).not.toBe(fb.arch);
    expect(fa.maxHp).toBe(fb.maxHp);
    expect(a.players[0]!.resources).toEqual(b.players[0]!.resources);
    expect(a.players[0]!.citizens).toBe(b.players[0]!.citizens);
  });

  it('lotes residenciais recebem o estágio da cidade', () => {
    const s = setup();
    s.players[0]!.era = 4;
    services(s);
    const hq = s.hqOf(0)!;
    const W = s.map.width;
    const y = hq.cell.cy + 4;
    const below: number[] = [];
    for (let x = hq.cell.cx - 2; x < hq.cell.cx + 8; x++) {
      s.map.terrain[y * W + x] = Terrain.Road;
      s.roads.push({ i: y * W + x, owner: 0 });
      if (s.grid.occupant(x, y + 1) === 0) below.push((y + 1) * W + x);
    }
    s.applyCommand(0, { type: 'zone_tax', kind: 'res', pct: 0 });
    s.applyCommand(0, { type: 'zone_paint', cells: below, kind: 'res' });
    run(s, ZONING.everyTicks * 150);
    const lots = [...s.zones.lots.values()].filter((l) => l.kind === 'res');
    expect(lots.length).toBeGreaterThan(0);
    for (const l of lots) expect(l.arch).toBeGreaterThanOrEqual(1);
    const snap = makeSnapshot(s, [], { slot: 0, memory: new FogMemory() });
    expect(snap.zoning!.lots.length % 10).toBe(0);
  });

  it('estilo: sorteio pela célula, validação e opção bloqueada voltando ao sorteio', () => {
    expect(archDefaultStyle(3, 7, 5)).toEqual(archDefaultStyle(3, 7, 5));
    const many = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(archDefaultStyle(i, i * 3, 5))));
    expect(many.size).toBeGreaterThan(5);
    // estágio 1 só libera a primeira fachada e o primeiro telhado verde não
    expect(archStyleValid({ f: 2, r: 0, p: 0 }, 1)).toBe(false);
    expect(archStyleValid({ f: 2, r: 2, p: 3 }, 5)).toBe(true);
    expect(archStyleValid({ f: 0, r: 0, p: 9 }, 5)).toBe(false);
    expect(archStyleValid({ f: 0, r: 0, p: 0, x: 1 }, 5)).toBe(false);
    expect(archStyleValid({ f: 0.5, r: 0, p: 0 }, 5)).toBe(false);
    const eff = archEffectiveStyle(1, 1, 1, { f: 2, r: 2, p: 3 });
    expect(eff).toEqual(archDefaultStyle(1, 1, 1));
  });

  it('set_style: só o dono, só prédio da arquitetura, só opção liberada, com intervalo; vai no snapshot e no salvamento', () => {
    const s = setup();
    const hq = s.hqOf(0)!;
    const house = force(s, 'house', { cx: hq.cell.cx + 4, cy: hq.cell.cy + 3 });
    const rival = force(s, 'house', { cx: 30, cy: 30 }, 1);
    const barracks = force(s, 'barracks', { cx: hq.cell.cx - 5, cy: hq.cell.cy + 3 });
    house.arch = 5;
    rival.arch = 5;
    // forma: três números inteiros, nada a mais
    expect(parseCommand({ type: 'set_style', buildingIds: [house.id], style: { f: 1, r: 1, p: 1, x: 2 } })).toBeNull();
    expect(parseCommand({ type: 'set_style', buildingIds: [house.id], style: { f: '1', r: 1, p: 1 } })).toBeNull();
    expect(parseCommand({ type: 'set_style', buildingIds: [], style: { f: 1, r: 1, p: 1 } })).toBeNull();
    // dono pela conexão: o jogador 1 não troca a casa do 0, nem o 0 a do 1; quartel não tem estilo
    expect(s.applyCommand(1, { type: 'set_style', buildingIds: [house.id], style: { f: 1, r: 1, p: 1 } })).not.toBeNull();
    expect(s.applyCommand(0, { type: 'set_style', buildingIds: [rival.id, barracks.id], style: { f: 1, r: 1, p: 1 } })).not.toBeNull();
    expect(house.style).toBeUndefined();
    expect(rival.style).toBeUndefined();
    expect(barracks.style).toBeUndefined();
    // opção inexistente e opção não liberada no estágio
    expect(s.applyCommand(0, { type: 'set_style', buildingIds: [house.id], style: { f: 1, r: 1, p: 7 } })).not.toBeNull();
    house.arch = 1;
    expect(s.applyCommand(0, { type: 'set_style', buildingIds: [house.id], style: { f: 2, r: 0, p: 0 } })).not.toBeNull();
    house.arch = 5;
    expect(s.applyCommand(0, { type: 'set_style', buildingIds: [house.id], style: { f: 2, r: 2, p: 3 } })).toBeNull();
    expect(house.style).toEqual({ f: 2, r: 2, p: 3 });
    // intervalo por prédio
    expect(s.applyCommand(0, { type: 'set_style', buildingIds: [house.id], style: { f: 0, r: 0, p: 0 } })).not.toBeNull();
    run(s, ARCH_STYLE_COOLDOWN_TICKS);
    // a arquitetura reavalia o estágio; o pedido vale para o estágio que a casa tiver agora
    house.arch = 5;
    expect(s.applyCommand(0, { type: 'set_style', buildingIds: [house.id], style: { f: 0, r: 0, p: 1 } })).toBeNull();
    // o snapshot leva o estilo a quem vê o prédio
    const snap = makeSnapshot(s, [], { slot: 0, memory: new FogMemory() }).buildings.find((b) => b.id === house.id)!;
    expect(snap.style).toEqual({ f: 0, r: 0, p: 1 });
    // salvar e carregar mantém estágio e estilo
    const back = Simulation.deserialize(s.serialize());
    const again = back.entities.get(house.id) as Building;
    expect(again.style).toEqual({ f: 0, r: 0, p: 1 });
    expect(again.arch).toBe(house.arch);
  });

  it('fase 6: a escola tem melhorias com efeito real (mais conhecimento por nível)', () => {
    expect(buildingEffects('school', 1).knowledgeMul).toBe(1);
    expect(buildingEffects('school', 3).knowledgeMul).toBeCloseTo(1.4);
    expect(buildingEffects('school', 5).knowledgeMul).toBeCloseTo(1.8);
    expect(buildingEffects('farm', 5).knowledgeMul).toBe(1);
    const gain = compareEffects('school', buildingEffects('school', 1), buildingEffects('school', 2)).find((g) => g.key === 'knowledge');
    expect(gain).toMatchObject({ before: 100, after: 120 });
    // na partida: duas escolas iguais, uma no nível 5, formam conhecimento na proporção
    const run1 = (level: number) => {
      const s = setup();
      const hq = s.hqOf(0)!;
      const school = force(s, 'school', { cx: hq.cell.cx + 4, cy: hq.cell.cy - 3 });
      school.level = level;
      school.workers = buildingEffects('school', level).workers;
      const k0 = s.players[0]!.knowledge ?? 0;
      run(s, 100);
      return (s.players[0]!.knowledge ?? 0) - k0;
    };
    const base = run1(1);
    const hq = 0.05 * 5; // o QG forma conhecimento sozinho
    expect((run1(5) - hq) / (base - hq)).toBeCloseTo(1.8, 1);
  });
});
