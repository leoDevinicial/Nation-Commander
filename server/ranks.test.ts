import { describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import { decodedMessages } from '../shared/net/delta.ts';
import type { ServerMessage } from '../shared/protocol.ts';
import { rankProgress, type RankResult } from '../shared/rank.ts';
import { TICK_RATE } from '../shared/sim/config.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';
import { Connection } from './Connection.ts';
import { handleMessage, type HandlerDeps } from './handler.ts';
import { NetworkGuard } from './kac/network.ts';
import { parseClientMessage } from './messages.ts';
import { RankBook, rankDesk, type RankBackend, type RankRow } from './ranks.ts';
import { RoomManager } from './RoomManager.ts';
import type { MatchRecord } from './supabase.ts';

const T0 = Date.parse('2026-12-01T12:00:00Z');
const H = 3600_000;

/** Partidas gravadas em memória, no mesmo contrato do Supabase. */
function memory() {
  const rows: RankRow[] = [];
  const backend: RankBackend = {
    load: async (since) => rows.filter((r) => !since || r.createdAt >= since).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
  const player = (slot: number, userId: string | null, result: RankResult, isAI = false) => ({ slot, userId, isAI, result, activity: 50 });
  const add = (id: string, at: number, players: RankRow['players'], p: Partial<RankRow> = {}) =>
    rows.push({
      id,
      createdAt: new Date(at).toISOString(),
      endedAt: new Date(at).toISOString(),
      seconds: 3600,
      verdict: null,
      tournament: false,
      rank: null,
      players,
      ...p,
    });
  /** Grava como o `recordMatch` faria. */
  const record = (now: () => number) => async (r: MatchRecord) => {
    rows.push({
      id: `m${rows.length}`,
      createdAt: new Date(now()).toISOString(),
      endedAt: r.ended_at,
      seconds: r.duration_seconds,
      verdict: r.report.integrity?.verdict ?? null,
      tournament: !!r.report.tournament,
      rank: r.report.rank ?? null,
      players: r.players.map((x) => ({
        slot: x.slot,
        userId: x.player_id,
        isAI: x.is_ai,
        result: x.result,
        activity: x.stats.unitsProduced + x.stats.structuresBuilt,
      })),
    });
    return true;
  };
  return { rows, backend, player, add, record };
}

describe('livro das patentes', () => {
  it('conta as partidas de antes das patentes e ignora contra a IA, convidado e partida do aparelho', async () => {
    const db = memory();
    const { player } = db;
    db.add('1', T0, [player(0, 'a', 'win'), player(1, 'b', 'loss')]);
    db.add('2', T0 + 24 * H, [player(0, 'a', 'win'), player(1, null, 'loss', true)]);
    db.add('3', T0 + 48 * H, [player(0, 'a', 'win'), player(1, null, 'loss')]);
    db.add('4', T0 + 72 * H, [player(0, 'a', 'win'), player(1, 'b', 'loss')], {
      verdict: 'local',
    });
    const book = new RankBook(db.backend, () => T0 + 100 * H);
    expect(book.view('a')).toBeNull();
    await book.sync();
    expect(book.view('a')).toMatchObject({
      exp: 100,
      games: 1,
      wins: 1,
      rest: 'full',
    });
    expect(book.view('b')).toMatchObject({ exp: 40, games: 1, wins: 0 });
    expect(book.rankOf('a')).toBe(1);
    expect(book.view('quem-nunca-jogou')).toMatchObject({ exp: 0, games: 0 });
  });

  it('reler não soma duas vezes, e as regras de hoje não mudam o que já foi dado', async () => {
    const db = memory();
    const { player } = db;
    db.add('1', T0, [player(0, 'a', 'win'), player(1, 'b', 'loss')], {
      rank: {
        v: 1,
        players: [
          { slot: 0, team: null, stay: 3600, quit: false, exp: 777 },
          { slot: 1, team: null, stay: 3600, quit: false, exp: 33 },
        ],
      },
    });
    const book = new RankBook(db.backend, () => T0 + H);
    await Promise.all([book.sync(), book.sync(), book.sync()]);
    expect(book.view('a')!.exp).toBe(777);
    // gravada pelo outro servidor, com a hora um pouco antes da última lida
    db.add('0', T0 - 60_000, [player(0, 'a', 'loss'), player(1, 'c', 'win')]);
    await book.sync();
    expect(book.view('a')!.exp).toBe(817);
    expect(book.view('b')!.exp).toBe(33);
  });

  it('banco fora do ar: fica como estava e volta a ler depois', async () => {
    const db = memory();
    db.add('1', T0, [db.player(0, 'a', 'win'), db.player(1, 'b', 'loss')]);
    let down = true;
    const book = new RankBook(
      {
        load: async (s) => (down ? Promise.reject(new Error('fora')) : db.backend.load(s)),
      },
      () => T0,
    );
    expect(await book.sync()).toBe(false);
    expect(book.rankOf('a')).toBeNull();
    down = false;
    expect(await book.sync()).toBe(true);
    expect(book.view('a')!.exp).toBe(100);
  });

  it('descanso numa janela corrida: não há hora certa para voltar', async () => {
    const db = memory();
    for (let i = 0; i < 5; i++) db.add(String(i), T0 + i * H, [db.player(0, 'a', 'loss'), db.player(1, `x${i}`, 'win')]);
    let now = T0 + 4 * H;
    const book = new RankBook(db.backend, () => now);
    await book.sync();
    expect(book.view('a')!.exp).toBe(40 * 3 + 20);
    expect(book.view('a')!.recent.map((r) => r.exp)).toEqual([0, 20, 40, 40, 40]);
    expect(book.view('a')!.rest).toBe('rest');
    now = T0 + 18.5 * H;
    expect(book.view('a')!.rest).toBe('half');
    now = T0 + 19.5 * H;
    expect(book.view('a')!.rest).toBe('full');
  });
});

function fakeConn() {
  const sent: ServerMessage[] = [];
  const dec = decodedMessages<ServerMessage>();
  const ws = {
    readyState: 1,
    OPEN: 1,
    send: (s: string) => void ((m) => m && sent.push(m))(dec(JSON.parse(s) as ServerMessage)),
    close: vi.fn(),
  } as unknown as WebSocket;
  const conn = new Connection(ws);
  return {
    conn,
    sent,
    last: <T extends ServerMessage['t']>(t: T) => sent.filter((m) => m.t === t).at(-1) as Extract<ServerMessage, { t: T }> | undefined,
  };
}

function server(opts: { save?: boolean } = {}) {
  const now = { t: T0 };
  const db = memory();
  const book = new RankBook(db.backend, () => now.t);
  const ranks = rankDesk(book, 200);
  const sessions = new Map<string, Connection>();
  const records: MatchRecord[] = [];
  const save = db.record(() => now.t);
  const rooms = new RoomManager(
    {
      reconnectGraceMs: 1000,
      record: async (r) => (records.push(r), opts.save === false ? false : save(r)),
      autoLoop: false,
      seed: 5,
      now: () => now.t,
      ranks,
      onRank: (u, m) => sessions.get(u)?.send(m),
    },
    10,
  );
  const deps: HandlerDeps = {
    rooms,
    allowGuests: true,
    sessions,
    network: new NetworkGuard(),
    ranks,
    verify: async (token) => ({ id: token, name: token }),
  };
  const send = (c: Connection, raw: object) => {
    const msg = parseClientMessage(JSON.stringify(raw));
    if (!msg) throw new Error('mensagem inválida no teste');
    return handleMessage(c, msg, deps);
  };
  const login = async (name: string | null) => {
    const c = fakeConn();
    await send(c.conn, {
      t: 'hello',
      protocol: PROTOCOL_VERSION,
      token: name,
      ...(name ? {} : { guestName: 'Visita' }),
    });
    await vi.waitFor(() => expect(c.last('rank')).toBeDefined());
    return c;
  };
  /** Partida em andamento entre os jogadores dados, com `minutes` de jogo e todos ativos. */
  const play = async (players: Awaited<ReturnType<typeof login>>[], minutes: number) => {
    const [host, ...others] = players;
    await send(host!.conn, { t: 'create_room', mode: 'pvp', countryId: 'BRA' });
    const code = host!.last('room')!.room!.code;
    if (players.length > 2) await send(host!.conn, { t: 'set_room', maxPlayers: players.length });
    for (const [i, o] of others.entries()) {
      await send(o.conn, {
        t: 'join_room',
        code,
        countryId: ['ARG', 'USA'][i]!,
      });
      await send(o.conn, { t: 'set_ready', ready: true });
    }
    const lobby = host!.last('room')!.room!;
    await send(host!.conn, { t: 'start' });
    const room = rooms.get(code)!;
    room.sim!.tick = minutes * 60 * TICK_RATE;
    for (const p of room.sim!.players) p.stats.structuresBuilt = 30;
    return { code, room, lobby };
  };
  return { now, db, book, rooms, records, send, login, play };
}

describe('patentes na partida', () => {
  it('fim entre jogadores: os dois ganham, a patente nova chega e o outro só a vê como insígnia', async () => {
    const s = server();
    const a = await s.login('ana');
    const b = await s.login('beto');
    expect(a.last('rank')).toEqual({
      t: 'rank',
      view: { exp: 0, games: 0, wins: 0, rest: 'full', recent: [] },
    });
    const { lobby } = await s.play([a, b], 30);
    expect(lobby.players.map((p) => p.rank)).toEqual([0, 0]);
    await s.send(b.conn, { t: 'surrender' });
    await vi.waitFor(() => expect(b.last('rank')!.gain).toBeDefined());
    expect(a.last('rank')).toMatchObject({
      view: { exp: 100, wins: 1 },
      gain: {
        before: 0,
        exp: 100,
        parts: [
          { k: 'presence', exp: 40 },
          { k: 'win', exp: 60 },
        ],
      },
    });
    expect(b.last('rank')).toMatchObject({
      view: { exp: 40 },
      gain: { exp: 40 },
    });
    expect(s.records[0]!.report.rank!.players.map((p) => [p.slot, p.quit, p.exp])).toEqual([
      [0, false, 100],
      [1, true, 40],
    ]);
    // o nível de habilidade não sai do servidor, nem no que fica gravado
    expect(JSON.stringify([a.sent.filter((m) => m.t === 'rank'), s.records[0]!.report.rank])).not.toMatch(/skill|rating/i);
    expect(rankProgress(a.last('rank')!.view!.exp).rank.index).toBe(1);
    // sala pública seguinte: a lista mostra a patente de quem está lá
    await s.send(a.conn, { t: 'leave_room' });
    await s.send(a.conn, {
      t: 'create_room',
      mode: 'pvp',
      countryId: 'BRA',
      isPublic: true,
    });
    expect(s.rooms.listPublic()[0]!.ranks).toEqual([1]);
  });

  it('contra a IA não mexe na patente, e convidado não tem patente', async () => {
    const s = server();
    const g = await s.login(null);
    expect(g.last('rank')).toEqual({ t: 'rank', view: null });
    const a = await s.login('ana');
    const { lobby } = await s.play([a, g], 30);
    expect(lobby.players.map((p) => p.rank)).toEqual([0, undefined]);
    await s.send(g.conn, { t: 'surrender' });
    await vi.waitFor(() => expect(a.last('rank')!.gain).toBeDefined());
    expect(a.last('rank')).toMatchObject({
      view: { exp: 0 },
      gain: { exp: 0, skip: 'rival' },
    });
    const c = await s.login('caio');
    await s.send(c.conn, { t: 'create_room', mode: 'vs_ai', countryId: 'BRA' });
    await s.send(c.conn, { t: 'start' });
    await s.send(c.conn, { t: 'surrender' });
    await vi.waitFor(() => expect(c.last('match_end')).toBeDefined());
    expect(s.records.at(-1)!.report.rank).toBeUndefined();
    expect(c.last('rank')!.gain).toBeUndefined();
  });

  it('partida que o banco não gravou: nada muda, e o jogador fica sabendo', async () => {
    const s = server({ save: false });
    const a = await s.login('ana');
    const b = await s.login('beto');
    await s.play([a, b], 30);
    await s.send(b.conn, { t: 'surrender' });
    await vi.waitFor(() => expect(a.last('rank')!.gain).toBeDefined());
    expect(a.last('rank')).toMatchObject({
      view: { exp: 0 },
      gain: { exp: 0, unsaved: true },
    });
  });

  it('quem se rende e volta ao menu recebe a patente quando a partida dos outros acaba, pelo tempo que ficou', async () => {
    const s = server();
    const [a, b, c] = [await s.login('ana'), await s.login('beto'), await s.login('caio')];
    const { room } = await s.play([a, b, c], 10);
    await s.send(c.conn, { t: 'surrender' });
    await s.send(c.conn, { t: 'leave_room' });
    expect(c.last('rank')!.gain).toBeUndefined();
    // o tempo de saída sobrevive a um reinício do servidor
    expect(room.toSave()!.quitAt).toEqual([[2, 10 * 60 * TICK_RATE]]);
    room.sim!.tick = 50 * 60 * TICK_RATE;
    await s.send(b.conn, { t: 'surrender' });
    await vi.waitFor(() => expect(c.last('rank')!.gain).toBeDefined());
    expect(c.last('rank')!.gain!.exp).toBe(20);
    expect(b.last('rank')!.gain!.exp).toBe(40);
    expect(a.last('rank')!.gain!.exp).toBe(120);
  });

  it('o cliente só pede a própria patente: nada do que ele mande muda a conta', async () => {
    const s = server();
    const a = await s.login('ana');
    expect(parseClientMessage(JSON.stringify({ t: 'rank', exp: 9999, userId: 'beto' }))).toEqual({ t: 'rank' });
    await s.send(a.conn, { t: 'rank', exp: 9999, view: { exp: 9999 } });
    expect(a.last('rank')!.view!.exp).toBe(0);
  });
});
