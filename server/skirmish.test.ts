import { NetworkGuard } from './kac/network.ts';
import { decodedMessages } from '../shared/net/delta.ts';
import { describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import type { ServerMessage } from '../shared/protocol.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';
import { TICK_RATE, UNITS } from '../shared/sim/config.ts';
import { SKIRMISH, SKIRMISH_TEXT } from '../shared/skirmish/script.ts';
import { EN } from '../src/i18n/en.ts';
import { ES } from '../src/i18n/es.ts';
import { FR } from '../src/i18n/fr.ts';
import { Connection } from './Connection.ts';
import { handleMessage, type HandlerDeps } from './handler.ts';
import { MemoryMatchStore } from './matchStore.ts';
import { parseClientMessage } from './messages.ts';
import { RoomManager } from './RoomManager.ts';
import type { MatchRecord } from './supabase.ts';

async function battle() {
  const sent: ServerMessage[] = [];
  const dec = decodedMessages<ServerMessage>();
  const ws = { readyState: 1, OPEN: 1, send: (s: string) => void ((m) => m && sent.push(m))(dec(JSON.parse(s) as ServerMessage)), close: vi.fn() } as unknown as WebSocket;
  const conn = new Connection(ws);
  const last = <T extends ServerMessage['t']>(t: T) => sent.filter((m) => m.t === t).at(-1) as Extract<ServerMessage, { t: T }> | undefined;
  const now = { t: 0 };
  const records: MatchRecord[] = [];
  const rooms = new RoomManager({ reconnectGraceMs: 1000, record: async (r) => (records.push(r), true), autoLoop: false, now: () => now.t }, 10, new MemoryMatchStore(() => now.t));
  const deps: HandlerDeps = { rooms, allowGuests: false, sessions: new Map(), network: new NetworkGuard(), verify: async (t) => ({ id: t, name: 'Teste' }) };
  const send = (raw: object) => handleMessage(conn, parseClientMessage(JSON.stringify(raw))!, deps);
  await send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'u1' });
  await send({ t: 'create_room', mode: 'skirmish', countryId: 'BRA' });
  const room = rooms.get(last('room')!.room!.code)!;
  return { room, sim: room.sim!, last, send, records, view: () => last('skirmish')!.view };
}

describe('Primeira Batalha', () => {
  it('começa sem sala, com base e tropas dos dois lados, em guerra e fora do salvamento', async () => {
    const { room, sim, last, view } = await battle();
    expect(last('match_start')!.match.mode).toBe('skirmish');
    expect(sim.hostile(0, 1)).toBe(true);
    const count = Object.values(SKIRMISH.army).reduce((a, n) => a + n, 0);
    expect(sim.units.filter((u) => u.owner === 0)).toHaveLength(count);
    for (const t of ['barracks', 'factory', 'airbase', 'tower']) expect(sim.buildings.some((b) => b.owner === 0 && b.type === t && b.progress >= 1)).toBe(true);
    expect(view()).toMatchObject({ phase: 'hold', wave: 0, waves: SKIRMISH.waves.length, title: 'Segure a base' });
    expect(room.toSave()).toBeNull();
  });

  it('ninguém nasce em cima de outro nem fora do chão firme', async () => {
    const { sim } = await battle();
    for (const u of sim.units) {
      const c = sim.grid.worldToCell(u.pos);
      expect(sim.footprintFree(c, 1)).toBe(true);
      for (const o of sim.units) if (o !== u) expect(Math.hypot(o.pos.x - u.pos.x, o.pos.y - u.pos.y)).toBeGreaterThan(1.5);
    }
  });

  it('quem dá ordens segura as ondas, contra-ataca e vence em menos de 10 minutos; nada vai para o histórico', async () => {
    const { room, sim, view, last, records } = await battle();
    const phases = new Set<string>();
    while (!sim.ended && sim.tick < 10 * 60 * TICK_RATE) {
      room.advance();
      phases.add(view().phase);
      const mark = view().marks[0];
      if (sim.tick % (6 * TICK_RATE) || !mark) continue;
      const mine = sim.units.filter((u) => u.owner === 0 && UNITS[u.type].weapon).slice(0, 60);
      if (mine.length) sim.applyCommand(0, { type: 'attack_move', unitIds: mine.map((u) => u.id), ...mark });
    }
    expect([...phases]).toEqual(['hold', 'push', 'finish']);
    expect(sim.winner).toBe(0);
    await vi.waitFor(() => expect(last('match_end')).toBeDefined());
    expect(records).toHaveLength(0);
  }, 30_000);

  it('os caças da base abrem o contra-ataque', async () => {
    const { room, sim, view } = await battle();
    // cada onda cai na hora em que aparece
    while (view().phase === 'hold' && sim.tick < 5 * 60 * TICK_RATE) {
      for (const u of sim.units) if (u.owner === 1 && view().wave > 0 && u.order.kind !== 'idle') sim.damageUnit(u, 1e6, 0);
      room.advance();
    }
    expect(view().phase).toBe('push');
    expect(sim.air.missions.filter((m) => m.owner === 0 && m.kind === 'strike').length).toBeGreaterThan(0);
  }, 30_000);

  it('todo texto da batalha tem tradução', () => {
    const texts: string[] = [T.ready, ...T.wave, T.rest, T.push, T.finish].flatMap((t): string[] => [t.title, t.text]).concat(Object.values(T.news));
    for (const t of texts) for (const d of [EN, ES, FR]) expect(d[t], t).toBeTruthy();
  });
});
const T = SKIRMISH_TEXT;
