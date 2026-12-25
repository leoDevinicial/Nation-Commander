import { describe, expect, it, vi } from 'vitest';
import { BUILDINGS, projectOf, type BuildingType } from '../sim/config.ts';
import { Simulation, type NationalLink } from '../sim/Simulation.ts';
import type { SimEvent } from '../sim/types.ts';
import { flatMap } from './helpers.ts';

// o arsenal de 1939 ainda não abriu: aqui o silo é liberado para provar a regra inteira
// (`setup.ts` já carregou as regras: recarrega para a troca valer)
vi.hoisted(() => vi.resetModules());
vi.mock('../sim/epochArsenal.ts', async (original) => {
  const m = await original<typeof import('../sim/epochArsenal.ts')>();
  return { ...m, inBuildings1914: (b: BuildingType) => b === 'missile_silo' || m.inBuildings1914(b) };
});

function match(countries: string[], fund = 1e9) {
  const sim = new Simulation({ map: flatMap(64), playerCount: 2, startingUnits: [] });
  sim.countries = countries;
  for (const p of sim.players) for (const k of Object.keys(p.resources) as (keyof typeof p.resources)[]) p.resources[k] = 100_000;
  const paid: number[] = [];
  sim.national = {
    techs: () => ['ballistic_missiles'],
    worksCapUsd: () => 1e9,
    worksFundUsd: () => fund,
    chargeWorks: (_: number, usd: number) => (paid.push(usd), true),
  } as unknown as NationalLink;
  sim.addBuilding('hq', 0, { cx: 10, cy: 10 }, 1);
  sim.step();
  sim.drainEvents();
  const build = (cx: number) => sim.applyCommand(0, { type: 'build', buildingType: 'missile_silo', cx, cy: 15 });
  return { sim, paid, build };
}
const announced = (e: SimEvent[]) => e.filter((x) => x.type === 'world' && x.kind === 'project');

describe('silo de mísseis como Grande Projeto em 1939', () => {
  it('em 1939: um por nação, pago pelo caixa, obra longa e anunciada a todos', () => {
    const { sim, paid, build } = match(['W2-GBR', 'W2-DEU']);
    expect(build(10)).toBeNull();
    expect(paid).toEqual([0.3e9]);
    expect(announced(sim.drainEvents())).toHaveLength(1);
    expect(sim.buildings.at(-1)!.size).toBe(4);
    const silo = sim.buildings.find((b) => b.type === 'missile_silo')!;
    const common = match(['BRA', 'ARG']).sim.addBuilding('missile_silo', 0, { cx: 10, cy: 15 }, 0);
    expect(silo.buildTicks).toBeGreaterThan(common.buildTicks * 2);
    expect(build(14)).toMatch(/Base de Foguetes V-2: só um por nação/);
    expect(match(['W2-GBR', 'W2-DEU'], 1e6).build(10)).toMatch(/Caixa do país sem saldo para o Grande Projeto/);
  });

  it('nada derruba o V-2 em voo; no jogo normal o míssil ainda cai', () => {
    const fire = (countries: string[]) => {
      const { sim } = match(countries);
      const silo = sim.addBuilding('missile_silo', 0, { cx: 10, cy: 15 }, 1);
      const target = sim.addBuilding('hq', 1, { cx: 40, cy: 40 }, 1);
      // móveis: não dependem da rede elétrica
      const aa = [-8, -7, 7, 8].map((d) => sim.addUnit('mobile_aa', 1, { x: target.pos.x + d, y: target.pos.y }));
      sim.setWar(0, 1, true);
      sim.air.known[0] = new Set([target.id]);
      const seen = { impact: 0, intercepted: 0 };
      for (let k = 0; k < 15; k++) {
        target.hp = target.maxHp;
        for (const u of aa) {
          u.hp = u.maxHp;
          if (!sim.entities.has(u.id)) throw new Error('antiaérea perdida');
        }
        sim.air.silo(silo.id).missiles = 1;
        expect(sim.applyCommand(0, { type: 'missile_prepare', buildingId: silo.id, x: target.pos.x, y: target.pos.y })).toBeNull();
        const l = sim.air.launches.at(-1)!;
        for (let i = 0; i < 2000 && l.state === 'preparing'; i++) sim.step();
        expect(sim.applyCommand(0, { type: 'missile_authorize', launchId: l.id })).toBeNull();
        for (let i = 0; i < 2000 && !(l.state in seen); i++) sim.step();
        seen[l.state as keyof typeof seen]++;
      }
      return { sim, silo, target, seen };
    };
    const v2 = fire(['W2-GBR', 'W2-DEU']);
    expect(v2.seen).toEqual({ impact: 15, intercepted: 0 });
    expect(fire(['BRA', 'ARG']).seen.intercepted).toBeGreaterThan(0);
    // a defesa que resta: destruir a base antes do lançamento
    v2.sim.air.silo(v2.silo.id).missiles = 1;
    expect(v2.sim.applyCommand(0, { type: 'missile_prepare', buildingId: v2.silo.id, x: v2.target.pos.x, y: v2.target.pos.y })).toBeNull();
    v2.silo.hp = 0;
    v2.sim.step();
    v2.sim.step();
    expect(v2.sim.air.launches.at(-1)!.state).toBe('aborted');
  });

  it('no jogo normal segue construção militar comum, e em 1914 não é projeto', () => {
    const { sim, paid, build } = match(['BRA', 'ARG']);
    expect(build(10)).toBeNull();
    expect(build(14)).toBeNull();
    expect(paid).not.toContain(0.3e9);
    expect(announced(sim.drainEvents())).toHaveLength(0);
    expect(projectOf('missile_silo')).toBeUndefined();
    expect(projectOf('missile_silo', 1)).toBeUndefined();
    // os Grandes Projetos de sempre valem em qualquer guerra
    for (const w of [0, 1, 2] as const) expect(projectOf('nuclear_plant', w)).toBe(BUILDINGS.nuclear_plant.project);
  });
});
