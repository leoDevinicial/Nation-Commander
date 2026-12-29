import { describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import type { ServerMessage } from '../shared/protocol.ts';
import { decodedMessages } from '../shared/net/delta.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';
import { TICK_RATE, UNITS } from '../shared/sim/config.ts';
import { OPENING, OPENING_STEPS, type OpeningStep } from '../shared/skirmish/opening.ts';
import { Connection } from './Connection.ts';
import { handleMessage, type HandlerDeps } from './handler.ts';
import { NetworkGuard } from './kac/network.ts';
import { MemoryMatchStore } from './matchStore.ts';
import { parseClientMessage } from './messages.ts';
import { RoomManager } from './RoomManager.ts';

async function opening(extra: object = { opening: true }) {
  const sent: ServerMessage[] = [];
  const dec = decodedMessages<ServerMessage>();
  const ws = { readyState: 1, OPEN: 1, send: (s: string) => void ((m) => m && sent.push(m))(dec(JSON.parse(s) as ServerMessage)), close: vi.fn() } as unknown as WebSocket;
  const conn = new Connection(ws);
  const now = { t: 0 };
  const rooms = new RoomManager({ reconnectGraceMs: 1000, record: async () => true, autoLoop: false, now: () => now.t }, 10, new MemoryMatchStore(() => now.t));
  const deps: HandlerDeps = { rooms, allowGuests: false, sessions: new Map(), network: new NetworkGuard(), verify: async (t) => ({ id: t, name: 'Teste' }) };
  const send = (raw: object) => handleMessage(conn, parseClientMessage(JSON.stringify(raw))!, deps);
  const last = <T extends ServerMessage['t']>(t: T) => sent.filter((m) => m.t === t).at(-1) as Extract<ServerMessage, { t: T }>;
  await send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'u1' });
  await send({ t: 'create_room', mode: 'skirmish', countryId: 'BRA', ...extra });
  const room = rooms.get(last('room').room!.code)!;
  const sim = room.sim!;
  const view = () => last('skirmish').view;
  /** Anda até o passo mudar (ou o prazo acabar) e devolve o passo novo. */
  const until = (step: OpeningStep | undefined, secs: number, each?: () => void) => {
    const end = sim.tick + secs * TICK_RATE;
    while (view().opening?.step !== step && sim.tick < end) {
      room.advance();
      each?.();
    }
    return view().opening?.step;
  };
  const attack = () => {
    const mark = view().marks[0];
    if (sim.tick % (4 * TICK_RATE) || !mark) return;
    const mine = sim.units.filter((u) => u.owner === 0 && UNITS[u.type].weapon);
    sim.applyCommand(0, { type: 'attack_move', unitIds: mine.map((u) => u.id), ...mark });
  };
  return { room, sim, send, view, until, attack };
}

describe('abertura jogável', () => {
  it('só existe quando pedida, e só na Batalha Rápida', async () => {
    const { view } = await opening({});
    expect(view().opening).toBeUndefined();
    const msg = (o: object) => parseClientMessage(JSON.stringify({ t: 'create_room', countryId: 'BRA', ...o }));
    expect(msg({ mode: 'skirmish', opening: true })).toMatchObject({ opening: true });
    expect(msg({ mode: 'vs_ai', opening: true })).not.toHaveProperty('opening');
    expect(msg({ mode: 'skirmish', opening: 'sim' })).not.toHaveProperty('opening');
  });

  it('quem segue as ordens passa por todos os passos em cerca de um minuto e a batalha continua da segunda onda', async () => {
    const { room, sim, send, view, until, attack } = await opening();
    expect(view().opening).toMatchObject({ step: 'scene' });
    expect(view().opening!.scene).not.toBeNull();
    // aparelho lento: enquanto a cena não aparece, a patrulha espera
    const foe = () => sim.units.filter((u) => u.owner === 1).map((u) => `${u.pos.x},${u.pos.y}`).join();
    const before = foe();
    for (let i = 0; i < 20 * TICK_RATE; i++) room.advance();
    expect(view().opening!.step).toBe('scene');
    expect(foe()).toBe(before);
    const start = sim.tick;
    await send({ t: 'tutorial', fact: 'scene_on' });
    for (let i = 0; i < 10 * TICK_RATE; i++) room.advance();
    expect(foe()).not.toBe(before);
    await send({ t: 'tutorial', skip: 'step' });
    expect(until('order', 2)).toBe('order');
    // pedido fora de hora não pula a ordem
    await send({ t: 'tutorial', fact: 'camera_moved' });
    await send({ t: 'tutorial', skip: 'step' });
    room.advance();
    expect(view().opening!.step).toBe('order');
    expect(until('look', 60, attack)).toBe('look');
    await send({ t: 'tutorial', fact: 'camera_moved' });
    expect(until('reinforce', 2)).toBe('reinforce');
    expect(view().opening!.progress).toEqual({ have: 0, need: OPENING.reinforce });
    const barracks = sim.buildings.find((b) => b.owner === 0 && b.type === 'barracks')!;
    expect(view().marks[0]).toMatchObject({ x: Math.round(barracks.pos.x), y: Math.round(barracks.pos.y) });
    for (let i = 0; i < OPENING.reinforce; i++) sim.applyCommand(0, { type: 'produce', buildingId: barracks.id, unitType: 'infantry' });
    expect(until('stand', 3)).toBe('stand');
    expect(until('choice', 90, attack)).toBe('choice');
    expect((sim.tick - start) / TICK_RATE).toBeLessThan(110);
    // a escolha espera o tempo que for: nenhuma onda chega enquanto a pessoa lê
    for (let i = 0; i < 60 * TICK_RATE; i++) room.advance();
    expect(view().opening!.step).toBe('choice');
    expect(sim.units.some((u) => u.owner === 1 && UNITS[u.type].speed > 0 && Math.hypot(u.pos.x - barracks.pos.x, u.pos.y - barracks.pos.y) < 30)).toBe(false);
    await send({ t: 'tutorial', skip: 'step' });
    expect(until(undefined, 2)).toBeUndefined();
    expect(view()).toMatchObject({ phase: 'hold', wave: 1 });
    for (let i = 0; i < 20 * TICK_RATE && view().wave < 2; i++) room.advance();
    expect(view().wave).toBe(2);
  }, 30_000);

  it('quem não faz nada chega ao fim sozinho, com a base de pé', async () => {
    const { sim, view, until } = await opening();
    const steps = [view().opening!.step];
    for (const s of OPENING_STEPS.slice(1)) steps.push(until(s, OPENING.loadMax + 60)!);
    expect(steps).toEqual([...OPENING_STEPS]);
    const hq = sim.buildings.find((b) => b.owner === 0 && b.type === 'hq')!;
    expect(hq.hp / hq.maxHp).toBeGreaterThan(0.8);
  }, 30_000);
});
