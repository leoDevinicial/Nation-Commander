import { describe, expect, it } from 'vitest';
import type { Command } from '../sim/commands.ts';
import { TICK_RATE, type UnitType } from '../sim/config.ts';
import { Simulation } from '../sim/Simulation.ts';
import type { Unit, Vec2 } from '../sim/types.ts';
import { landOperation, openOperation, STAFF, stepOperation, type Operation, type StaffContext } from '../sim/warStaff.ts';
import { TacticalAI } from '../sim/TacticalAI.ts';
import { flatMap } from './helpers.ts';

/** Campo aberto com um exército (vaga 0) longe do QG inimigo (vaga 1), na Grande Guerra. */
function field(kinds: UnitType[]) {
  const sim = new Simulation({ map: flatMap(120), playerCount: 2, startingUnits: [], allAtWar: true });
  sim.countries = ['W1-GBR', 'W1-DEU'];
  sim.difficulty = 'normal';
  const foe = sim.hqOf(1)!;
  const home = sim.hqOf(0)!.pos;
  const wave = kinds.map((t, i) => sim.addUnit(t, 0, { x: home.x + 10 + (i % 5) * 1.5, y: home.y + 10 + Math.floor(i / 5) * 1.5 }));
  const c: StaffContext = { sim, slot: 0, home, strength: () => 10, committed: new Set() };
  return { sim, foe, home, wave, c };
}
const place = (us: readonly Unit[], at: Vec2) => us.forEach((u, i) => ((u.pos.x = at.x + (i % 4)), (u.pos.y = at.y + Math.floor(i / 4)), (u.order = { kind: 'idle' })));
const INF = (n: number): UnitType[] => Array.from({ length: n }, () => 'infantry');

describe('estado-maior da IA (Grande Guerra)', () => {
  it('reúne a onda antes das defesas, abre a barragem com a artilharia e só então manda o grosso', () => {
    const { sim, foe, wave, c } = field([...INF(8), 'artillery', 'artillery']);
    const cmds: Command[] = [];
    let op: Operation | null = openOperation(c, wave, { pos: foe.pos, slot: 1 }, cmds);
    expect(op.phase).toBe('gather');
    expect(Math.hypot(op.stage.x - foe.pos.x, op.stage.y - foe.pos.y)).toBeGreaterThan(20);
    expect(cmds).toMatchObject([{ type: 'attack_move', x: op.stage.x, y: op.stage.y }]);
    // ainda longe do ponto: continua reunindo
    op = stepOperation(c, op, [], [], () => undefined);
    expect(op!.phase).toBe('gather');
    place(wave, op!.stage);
    let strikes = 0;
    op = stepOperation(c, op!, [], [], () => strikes++);
    expect(op!.phase).toBe('barrage');
    expect(strikes).toBe(1);
    // sem alvo ao alcance, o prazo da barragem acaba e o assalto sai sem levar as peças junto
    (sim as { tick: number }).tick += TICK_RATE * 60;
    const go: Command[] = [];
    op = stepOperation(c, op!, [], go, () => undefined);
    expect(op!.phase).toBe('assault');
    const main = go.find((x) => x.type === 'attack_move' && x.x === foe.pos.x)!;
    const guns = wave.filter((u) => u.type === 'artillery').map((u) => u.id);
    expect((main as { unitIds: number[] }).unitIds.some((id) => guns.includes(id))).toBe(false);
  });

  it('com gente bastante, um terço dá a volta pelo flanco; no Fácil, nunca', () => {
    const big = field(INF(15));
    const op = openOperation(big.c, big.wave, { pos: big.foe.pos, slot: 1 }, []);
    expect(op.flank).not.toBeNull();
    expect(op.flankers).toHaveLength(5);
    big.sim.difficulty = 'easy';
    expect(openOperation(big.c, big.wave, { pos: big.foe.pos, slot: 1 }, []).flank).toBeNull();
    expect(STAFF.easy.withdrawBelow).toBe(0);
  });

  it('vencida na frente, recua para casa; a tropa desembarcada não tem para onde recuar', () => {
    const { sim, foe, home, wave, c } = field(INF(8));
    const op = openOperation(c, wave, { pos: foe.pos, slot: 1 }, []);
    const spot = { x: 60, y: 60 };
    place(wave, spot);
    op.phase = 'assault';
    for (let i = 0; i < 14; i++) sim.addUnit('infantry', 1, { x: spot.x + 6, y: spot.y + i * 0.6 });
    for (const u of wave.slice(2)) sim.entities.delete(u.id);
    sim.step();
    const beach = landOperation(c, wave.slice(0, 2), foe.pos, 1);
    beach.power = 80;
    beach.phase = 'assault';
    expect(stepOperation({ ...c, stand: true }, beach, [], [], () => undefined)!.phase).toBe('assault');
    const cmds: Command[] = [];
    expect(stepOperation(c, op, [], cmds, () => undefined)!.phase).toBe('withdraw');
    expect(cmds).toContainEqual(expect.objectContaining({ type: 'move', x: home.x, y: home.y }));
  });

  it('a operação sobrevive ao salvamento da partida', () => {
    const { foe, wave, c } = field(INF(6));
    const ai = new TacticalAI(0) as unknown as { op: Operation | null; toSave(): never; load(s: never): void };
    expect(ai.op).toBeNull();
    ai.op = openOperation(c, wave, { pos: foe.pos, slot: 1 }, []);
    const saved = JSON.parse(JSON.stringify(ai.toSave())) as never;
    const again = new TacticalAI(0) as unknown as typeof ai;
    again.load(saved);
    expect(again.op).toEqual(ai.op);
  });
});
