import { describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import { decodedMessages } from '../shared/net/delta.ts';
import { TICK_RATE } from '../shared/sim/config.ts';
import type { SimEvent } from '../shared/sim/types.ts';
import type { Simulation } from '../shared/sim/Simulation.ts';
import type { ServerMessage } from '../shared/protocol.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';
import { Connection } from './Connection.ts';
import { handleClose, handleMessage, type HandlerDeps } from './handler.ts';
import { NetworkGuard } from './kac/network.ts';
import { type MatchStore } from './matchStore.ts';
import { parseClientMessage } from './messages.ts';
import { RoomManager } from './RoomManager.ts';
import type { MatchRecord } from './supabase.ts';

/**
 * Diário da partida (27/12, `docs/DIARIO_DA_PARTIDA.md`): o caminho inteiro pelo servidor. O que é segredo nunca chega a quem
 * não é o dono antes do fim, nem na volta de uma queda.
 */
function fakeConn() {
  const sent: ServerMessage[] = [];
  const dec = decodedMessages<ServerMessage>();
  const ws = {
    readyState: 1,
    OPEN: 1,
    send: (s: string) => void ((m) => m && sent.push(m))(dec(JSON.parse(s) as ServerMessage)),
    close: vi.fn(),
    terminate: vi.fn(),
  };
  const conn = new Connection(ws as unknown as WebSocket);
  return {
    conn,
    ws,
    sent,
    last: <T extends ServerMessage['t']>(t: T) => sent.filter((m) => m.t === t).at(-1) as Extract<ServerMessage, { t: T }> | undefined,
  };
}
type Fake = ReturnType<typeof fakeConn>;

function setup(opts: { store?: MatchStore; now?: { t: number }; serverId?: string; lobbyGraceMs?: number } = {}) {
  const now = opts.now ?? { t: 1_000_000 };
  const records: MatchRecord[] = [];
  const rooms = new RoomManager(
    {
      reconnectGraceMs: 60_000,
      reconnectGracePvpMs: 180_000,
      lobbyGraceMs: opts.lobbyGraceMs ?? 90_000,
      record: async (r) => (records.push(r), true),
      autoLoop: false,
      seed: 5,
      now: () => now.t,
    },
    10,
    opts.store ?? null,
  );
  rooms.serverId = opts.serverId ?? '';
  const deps: HandlerDeps = {
    rooms,
    allowGuests: false,
    sessions: new Map(),
    network: new NetworkGuard(),
    verify: async (token) => ({ id: token.slice(3), name: token.slice(3) }),
  };
  const send = (c: Fake, raw: object) => {
    const msg = parseClientMessage(JSON.stringify(raw));
    if (!msg) throw new Error('mensagem inválida no teste');
    return handleMessage(c.conn, msg, deps);
  };
  const hello = async (id: string, extra: object = {}) => {
    const c = fakeConn();
    await send(c, { t: 'hello', protocol: PROTOCOL_VERSION, token: `ok-${id}`, ...extra });
    return c;
  };
  return { rooms, deps, records, send, hello, now };
}

async function pvp(env: ReturnType<typeof setup>) {
  const a = await env.hello('ana');
  const b = await env.hello('bia');
  await env.send(a, { t: 'create_room', mode: 'pvp', countryId: 'BRA' });
  const code = a.last('room')!.room!.code;
  await env.send(b, { t: 'join_room', code, countryId: 'ARG' });
  await env.send(b, { t: 'set_ready', ready: true });
  await env.send(a, { t: 'start' });
  const room = env.rooms.get(code)!;
  return { a, b, room };
}

const news = (c: Fake) => c.sent.flatMap((m) => (m.t === 'news' ? m.facts : []));

describe('diário da partida pelo servidor', () => {
  it('notícia pública chega aos dois entre 1 e 2 minutos depois; a base de foguetes, só ao dono; no fim, todos leem', async () => {
    const env = setup();
    const { a, b, room } = await pvp(env);
    const r = room as unknown as { sim: Simulation; stepChronicle(e: SimEvent[]): void };
    const from = r.sim.tick;
    r.stepChronicle([
      { type: 'world', kind: 'war', slot: 0, other: 1 },
      { type: 'world', kind: 'project', phase: 'completed', slot: 0, buildingType: 'missile_silo' },
    ] as unknown as SimEvent[]);
    let first = 0;
    for (let s = 1; s <= 200; s++) {
      r.sim.tick = from + s * TICK_RATE;
      r.stepChronicle([]);
      if (!first && news(b).length) first = s;
    }
    expect(first).toBeGreaterThanOrEqual(60);
    expect(first).toBeLessThanOrEqual(120);
    expect(news(a).map((f) => f.k)).toEqual(['war', 'silo']);
    expect(news(b).map((f) => f.k)).toEqual(['war']);
    expect(JSON.stringify(b.sent.filter((m) => m.t === 'news'))).not.toContain('silo');

    // quem volta de uma queda recebe o arquivo, também sem o segredo do outro
    handleClose(b.conn, env.deps);
    const b2 = await env.hello('bia');
    const back = b2.last('news')!;
    expect(back.all).toBe(true);
    expect(back.facts.map((f) => f.k)).toEqual(['war']);
    expect(b2.last('legends')).toMatchObject({ all: true, list: [] });

    await env.send(a, { t: 'surrender' });
    await vi.waitFor(() => expect(b2.last('match_end')).toBeDefined());
    expect(b2.last('match_end')!.end.chronicle!.facts.map((f) => f.k)).toEqual(expect.arrayContaining(['war', 'silo']));
  });

  it('render-se depois de derrotado recebe uma resposta, e a partida dos outros segue (28/12)', async () => {
    const env = setup();
    const { a, room } = await pvp(env);
    const r = room as unknown as { sim: Simulation };
    r.sim.players[0]!.defeated = true;
    await env.send(a, { t: 'surrender' });
    expect(a.last('cmd_rejected')!.reason).toMatch(/já foi derrotado/);
    expect(a.last('match_end')).toBeUndefined();
  });
});
