import { describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import type { CutDetail } from '../shared/kap/telemetry.ts';
import { decodedMessages } from '../shared/net/delta.ts';
import type { ServerMessage } from '../shared/protocol.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';
import { Connection } from './Connection.ts';
import { handleClose, handleMessage, type HandlerDeps } from './handler.ts';
import { analyze } from './kap/analyze.ts';
import { DropNotes } from './kap/dropNotes.ts';
import { NetworkGuard } from './kac/network.ts';
import { MemoryMatchStore } from './matchStore.ts';
import { parseClientMessage } from './messages.ts';
import { buildInsights, type DiagRow, type MatchRow } from './insights.ts';
import type { Room } from './Room.ts';
import { RoomManager } from './RoomManager.ts';
import type { ClientDiagRecord, MatchRecord } from './supabase.ts';

/** 26/12: volta direta à partida em até 10 minutos e registro de cada queda na hora (`docs/QUEDAS_E_RECONEXAO.md`). */
const MIN = 60_000;

function fakeConn() {
  const sent: ServerMessage[] = [];
  const dec = decodedMessages<ServerMessage>();
  const ws = { readyState: 1, OPEN: 1, send: (s: string) => void ((m) => m && sent.push(m))(dec(JSON.parse(s) as ServerMessage)), close: vi.fn(), terminate: vi.fn() };
  const conn = new Connection(ws as unknown as WebSocket);
  return { conn, sent, last: <T extends ServerMessage['t']>(t: T) => sent.filter((m) => m.t === t).at(-1) as Extract<ServerMessage, { t: T }> | undefined };
}
type Fake = ReturnType<typeof fakeConn>;

function setup() {
  const now = { t: Date.parse('2026-12-26T12:00:00Z') };
  const store = new MemoryMatchStore(() => now.t);
  const rows: (ClientDiagRecord & { created_at: string })[] = [];
  const records: MatchRecord[] = [];
  const notes = new DropNotes(async (r) => (rows.push({ ...r, created_at: new Date(now.t).toISOString() }), true));
  const rooms = new RoomManager(
    { reconnectGraceMs: MIN, reconnectGracePvpMs: 3 * MIN, reconnectAwayMs: 10 * MIN, lobbyGraceMs: 90_000, record: async (r) => (records.push(r), true), onDrop: (n) => notes.push(n), autoLoop: false, seed: 5, now: () => now.t },
    10,
    store,
  );
  const deps: HandlerDeps = { rooms, allowGuests: false, sessions: new Map(), network: new NetworkGuard(), verify: async (token) => ({ id: token.slice(3), name: token.slice(3) }) };
  const send = (c: Fake, raw: object) => handleMessage(c.conn, parseClientMessage(JSON.stringify(raw))!, deps);
  const hello = async (id: string) => {
    const c = fakeConn();
    await send(c, { t: 'hello', protocol: PROTOCOL_VERSION, token: `ok-${id}` });
    return c;
  };
  const drop = (c: Fake, code = 1006, cause = 'conexão perdida') => {
    c.conn.closeCode = code;
    c.conn.closeCause = cause;
    handleClose(c.conn, deps);
  };
  const wait = async (room: Room, ms: number) => {
    now.t += ms;
    (room as unknown as { onLoop(): void }).onLoop();
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1));
  };
  const solo = async (mode = 'sandbox') => {
    const a = await hello('ana');
    await send(a, { t: 'create_room', mode, countryId: 'BRA' });
    await send(a, { t: 'start' });
    const room = rooms.get(a.last('room')!.room!.code)!;
    for (let i = 0; i < 20; i++) room.advance();
    return { a, room };
  };
  const duo = async () => {
    const a = await hello('ana');
    const b = await hello('bia');
    await send(a, { t: 'create_room', mode: 'pvp', countryId: 'BRA' });
    const code = a.last('room')!.room!.code;
    await send(b, { t: 'join_room', code, countryId: 'USA' });
    await send(b, { t: 'set_ready', ready: true });
    await send(a, { t: 'start' });
    const room = rooms.get(code)!;
    expect(room.status).toBe('playing');
    return { a, b, room };
  };
  return { now, store, rows, records, rooms, deps, send, hello, drop, wait, solo, duo };
}
const cuts = (rows: ClientDiagRecord[]) => rows.map((r) => JSON.parse(r.detail!) as CutDetail).filter((d) => d.ev === 'cut');

describe('volta direta à partida', () => {
  it.each(['sandbox', 'vs_ai', 'tutorial'])('%s: 9 min e meio fora, entra direto e do mesmo ponto; depois de 10, partidas salvas', async (mode) => {
    const s = setup();
    const { a, room } = await s.solo(mode);
    const tick = room.tick;
    s.drop(a);
    await s.wait(room, 9.5 * MIN);
    expect(room.tick).toBe(tick);
    const b = await s.hello('ana');
    expect(b.last('match_start')).toBeDefined();
    expect(b.last('suspended')).toBeUndefined();
    expect(room.paused).toBe(false);
    expect(room.sim!.players[0]!.defeated).toBe(false);

    s.drop(b);
    await s.wait(room, 10 * MIN + 1);
    if (mode === 'tutorial') return;
    expect((await s.hello('ana')).last('suspended')).toMatchObject({ auto: true });
  });

  it('entre humanos, com alguém jogando, o prazo continua 3 min', async () => {
    const s = setup();
    const { b, room } = await s.duo();
    s.drop(b);
    await s.wait(room, 3 * MIN - 1);
    expect(room.status).toBe('playing');
    await s.wait(room, 2);
    expect(room.status).toBe('ended');
  });

  it('caíram todos: a partida espera, e quem volta primeiro não faz o outro perder na hora', async () => {
    const s = setup();
    const { a, b, room } = await s.duo();
    s.drop(b);
    await s.wait(room, 2 * MIN); // com a Ana ainda jogando: sobra 1 min à Bia
    s.drop(a);
    const tick = room.tick;
    await s.wait(room, 6 * MIN);
    expect(room.tick).toBe(tick);
    const a2 = await s.hello('ana');
    expect(a2.last('match_start')).toBeDefined();
    await s.wait(room, MIN - 1000);
    expect(room.status).toBe('playing');
    // a Ana piscar não dá prazo novo à Bia
    s.drop(a2);
    await s.hello('ana');
    await s.wait(room, 2000);
    expect(room.status).toBe('ended');
  });

  it('servidor reiniciou: a partida contra a IA também espera 10 min pela volta', async () => {
    const s = setup();
    const { room } = await s.solo('vs_ai');
    const code = room.code;
    await s.rooms.shutdown();
    s.rooms.remove(room);
    const restored = await s.rooms.findOrRestore('ana');
    expect(restored?.code).toBe(code);
    await s.wait(restored!, 9 * MIN);
    expect((await s.hello('ana')).last('match_start')).toBeDefined();
  });
});

describe('registro da queda na hora', () => {
  const kap = (rows: DiagRow[], now: number, matches: never[] = []) => analyze({ profiles: [], matches, players: [], diags: rows }, now)[7].network;

  it('grava na queda, sem esperar a volta, com o motivo e o tempo de partida', async () => {
    const s = setup();
    const { a, room } = await s.solo();
    s.now.t += 65_000;
    await s.send(a, { t: 'away', on: true });
    s.drop(a);
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0]).toMatchObject({ user_id: 'ana', in_match: true, kind: 'perf', room_code: room.code });
    expect(cuts(s.rows)[0]).toMatchObject({ s: 65, code: 1006, hid: 'now', mode: 'sandbox', n: 1 });
    expect(s.rows[0]!.detail!.length).toBeLessThanOrEqual(600);
    const n = kap(s.rows as DiagRow[], s.now.t + 1000);
    expect(n).toMatchObject({ drops: 1, neverBack: 1 });
    expect(n.causes[0]!.id).toBe('queda-segundo-plano');
    // e entra no gráfico por dia, mesmo sem partida no histórico
    const i = buildInsights({ profiles: [], matches: [], players: [], plays: [], diags: s.rows as DiagRow[], feedback: [], signups: [] }, s.now.t + 1000);
    expect(i.series.at(-1)!.drops).toBe(1);
  });

  it('a volta fecha a queda com o tempo fora', async () => {
    const s = setup();
    const { a, room } = await s.solo();
    s.drop(a);
    await s.wait(room, 97_000);
    await s.hello('ana');
    expect(s.rows).toHaveLength(2);
    const n = kap(s.rows as DiagRow[], s.now.t + 1000);
    expect(n).toMatchObject({ drops: 1, neverBack: 0 });
    expect(n.causes[0]!.avgOff).toBe(97);
  });

  it('a mesma queda no relatório da partida e no relato do navegador conta uma vez', async () => {
    const s = setup();
    const { b, room } = await s.duo();
    s.drop(b);
    await s.wait(room, 3 * MIN + 1);
    const rec = s.records[0]!;
    const conn = rec.report.connection as NonNullable<MatchRow['conn']>;
    const at = conn[0]!.events![0]!.at;
    expect(cuts(s.rows)[0]!.at).toBe(at);
    const match = { id: 'm', started_at: rec.started_at, ended_at: rec.ended_at, duration_seconds: 180, mode: 'pvp', end_reason: 'disconnect', game_version: '3.0.3', conn };
    const players = [{ match_id: 'm', slot: conn[0]!.slot, player_id: 'bia', is_ai: false, country_id: 'USA', result: 'loss' }];
    const own: DiagRow = {
      kind: 'perf',
      detail: JSON.stringify({ ev: 'drop', how: 'close', code: 1006, age: 30, quiet: 10, off: 200_000, tries: 3 }),
      device: null,
      game_version: '3.0.3',
      created_at: new Date(Date.parse(at) + 200_000).toISOString(),
      user_id: 'bia',
      guest: false,
    };
    const input = { profiles: [], matches: [match], players, plays: [], diags: [...(s.rows as DiagRow[]), own], feedback: [], signups: [] };
    expect(analyze(input, s.now.t + 5 * MIN)[7].network.drops).toBe(1);
    expect(buildInsights(input, s.now.t + 5 * MIN).series.at(-1)!.drops).toBe(1);
  });

  it('o navegador não consegue inventar uma queda, e quem cai sem parar não enche o banco', async () => {
    const fake = (ev: string) => parseClientMessage(JSON.stringify({ t: 'client_diag', kind: 'perf', detail: JSON.stringify({ ev, at: 'x' }) }));
    expect(fake('cut')).toBeNull();
    expect(fake('back')).toBeNull();
    expect(fake('drop')).not.toBeNull();
    expect(parseClientMessage('{"t":"away","on":1}')).toBeNull();
    const s = setup();
    let { a } = await s.solo();
    for (let i = 0; i < 60; i++) {
      s.drop(a);
      s.now.t += 1000;
      a = await s.hello('ana');
    }
    expect(cuts(s.rows)).toHaveLength(40);
  });

  it('banco fora do ar não atrapalha a partida, e o desligamento espera o que está a caminho', async () => {
    let free = () => {};
    const notes = new DropNotes(() => new Promise((_, no) => (free = () => no(new Error('fora')))));
    notes.push({ userId: 'ana', name: 'ana', room: 'ABCDE', inMatch: true, detail: { ev: 'back', at: new Date(0).toISOString() } });
    let done = false;
    const end = notes.drain().then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    free();
    await end;
  });
});
