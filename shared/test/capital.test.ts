import { describe, expect, it } from 'vitest';
import { CAPITAL, TICK_RATE } from '../sim/config.ts';
import { Simulation } from '../sim/Simulation.ts';
import { FogMemory, makeSnapshot } from '../sim/snapshot.ts';
import { TacticalAI } from '../sim/TacticalAI.ts';
import type { Command } from '../sim/commands.ts';
import type { Unit } from '../sim/types.ts';
import { flatMap } from './helpers.ts';

/** Capital ocupada e domínio terrestre (05/12). */
function setup() {
  const sim = new Simulation({ map: flatMap(60), playerCount: 2, startingUnits: [], groundRule: true });
  sim.setWar(0, 1, true);
  const hq = sim.hqOf(1)!;
  const cs = sim.map.cellSize;
  return { sim, hq, cs };
}
const run = (sim: Simulation, s: number) => {
  for (let i = 0; i < s * TICK_RATE; i++) sim.step();
};

describe('capital e domínio terrestre', () => {
  it('sem infantaria inimiga por perto, o QG não cai (míssil, avião, artilharia deixam com 1 de vida)', () => {
    const { sim, hq } = setup();
    sim.damageBuilding(hq, hq.hp + 5000, 0);
    sim.step();
    expect(hq.hp).toBe(1);
    expect(sim.players[1]!.defeated).toBe(false);
  });

  it('com infantaria e o dono ainda lutando: capital ocupada por 3 min, o prazo aparece para os dois; vencido, eliminado', () => {
    const { sim, hq, cs } = setup();
    sim.addUnit('infantry', 0, { x: hq.pos.x + 3 * cs, y: hq.pos.y });
    // o dono ainda tem uma tropa longe da capital
    sim.addUnit('infantry', 1, { x: 5 * cs, y: 5 * cs });
    sim.damageBuilding(hq, hq.hp + 5000, 0);
    sim.step();
    expect(hq.fallenUntil).toBeDefined();
    expect(sim.players[1]!.defeated).toBe(false);
    const left = (slot: number) => makeSnapshot(sim, [], { slot, memory: new FogMemory() }).players.find((p) => p.slot === 1)?.capitalLeft;
    expect(left(1)).toBeGreaterThan(CAPITAL.fallSeconds - 5);
    expect(left(0)).toBeGreaterThan(CAPITAL.fallSeconds - 5);
    run(sim, CAPITAL.fallSeconds + 2);
    expect(sim.players[1]!.defeated).toBe(true);
  });

  it('tropas do dono voltam e não há infantaria inimiga em volta: a capital é retomada', () => {
    const { sim, hq, cs } = setup();
    const inv = sim.addUnit('infantry', 0, { x: hq.pos.x + 3 * cs, y: hq.pos.y });
    const mine = sim.addUnit('tank', 1, { x: 5 * cs, y: 5 * cs });
    sim.damageBuilding(hq, hq.hp + 5000, 0);
    sim.step();
    expect(hq.fallenUntil).toBeDefined();
    inv!.hp = 0;
    mine!.pos = { x: hq.pos.x - 3 * cs, y: hq.pos.y };
    run(sim, 2);
    expect(hq.fallenUntil).toBeUndefined();
    expect(hq.hp).toBeGreaterThan(1);
    run(sim, CAPITAL.fallSeconds + 2);
    expect(sim.players[1]!.defeated).toBe(false);
  });

  it('sem tropas nem cidades, o QG derrubado elimina na hora (como antes)', () => {
    const { sim, hq, cs } = setup();
    sim.addUnit('infantry', 0, { x: hq.pos.x + 3 * cs, y: hq.pos.y });
    sim.damageBuilding(hq, hq.hp + 5000, 0);
    sim.step();
    expect(sim.players[1]!.defeated).toBe(true);
  });

  it('prefeitura também só muda de dono com infantaria inimiga por perto', () => {
    const { sim, hq, cs } = setup();
    const hall = sim.addBuilding('city_hall', 1, { cx: hq.cell.cx + 12, cy: hq.cell.cy }, 1);
    sim.damageBuilding(hall, hall.hp + 5000, 0);
    expect(hall.owner).toBe(1);
    expect(hall.hp).toBe(1);
    sim.addUnit('infantry', 0, { x: hall.pos.x + 3 * cs, y: hall.pos.y });
    sim.damageBuilding(hall, 50, 0);
    expect(hall.owner).toBe(0);
  });

  it('IA: a infantaria ociosa vai ocupar o QG inimigo em 1 de vida e fica lá (não volta para casa)', () => {
    const { sim, hq, cs } = setup();
    sim.difficulty = 'hard'; // no Fácil e no Normal, só depois da hora da conquista (28/12)
    sim.damageBuilding(hq, hq.hp + 5000, 0);
    sim.step();
    expect(hq.hp).toBe(1);
    const inf = sim.addUnit('infantry', 0, { x: hq.pos.x + 20 * cs, y: hq.pos.y });
    const tank = sim.addUnit('tank', 0, { x: hq.pos.x + 21 * cs, y: hq.pos.y });
    sim.canSee = () => true;
    const ai = new TacticalAI(0) as unknown as { planHold(sim: Simulation, army: Unit[], committed: Set<number>, cmds: Command[]): void };
    const committed = new Set<number>();
    const cmds: Command[] = [];
    ai.planHold(sim, [inf, tank], committed, cmds);
    expect(cmds).toEqual([{ type: 'attack_move', unitIds: [inf.id], x: hq.pos.x, y: hq.pos.y }]);
    expect(committed.has(inf.id)).toBe(true);
  });
});
