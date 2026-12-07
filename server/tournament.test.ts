import { describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import { decodedMessages } from '../shared/net/delta.ts';
import type { ServerMessage } from '../shared/protocol.ts';
import { nextTournament, previousTournamentDay, scheduledOfDay, startOfDay, TOURNAMENT, zonedDay } from '../shared/tournament.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';
import { Connection } from './Connection.ts';
import { handleMessage, type HandlerDeps } from './handler.ts';
import { NetworkGuard } from './kac/network.ts';
import { parseClientMessage } from './messages.ts';
import { RoomManager } from './RoomManager.ts';
import { TournamentDesk, type TournamentBackend } from './tournament.ts';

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
  return { conn, sent, last: <T extends ServerMessage['t']>(t: T) => sent.filter((m) => m.t === t).at(-1) as Extract<ServerMessage, { t: T }> | undefined };
}

/** Inscrições num "banco" em memória (o mesmo contrato do Supabase). */
function memoryBackend() {
  const rows: { day: string; userId: string; name: string }[] = [];
  const backend: TournamentBackend = {
    load: async (day) => rows.filter((r) => r.day === day).map((r) => ({ userId: r.userId, name: r.name })),
    add: async (day, userId, name) => {
      if (!rows.some((r) => r.day === day && r.userId === userId)) rows.push({ day, userId, name });
      return true;
    },
    remove: async (day, userId) => {
      const i = rows.findIndex((r) => r.day === day && r.userId === userId);
      if (i >= 0) rows.splice(i, 1);
      return true;
    },
    winners: async () => [],
  };
  return { rows, backend };
}

function server(now: { t: number }, backend: TournamentBackend | null = null) {
  const rooms = new RoomManager({ reconnectGraceMs: 1000, record: async () => true, autoLoop: false, seed: 11, now: () => now.t }, 20, null);
  const deps: HandlerDeps = {
    rooms,
    allowGuests: true,
    sessions: new Map(),
    network: new NetworkGuard(),
    verify: async (token) => (token.startsWith('ok-') ? { id: token.slice(3), name: token.slice(3) } : null),
  };
  const desk = new TournamentDesk({ rooms, sessions: deps.sessions, backend, now: () => now.t, random: () => 0.2 });
  deps.tournament = desk;
  const send = (c: Connection, raw: object) => {
    const msg = parseClientMessage(JSON.stringify(raw));
    if (!msg) throw new Error(`mensagem inválida no teste: ${JSON.stringify(raw)}`);
    return handleMessage(c, msg, deps);
  };
  const login = async (name: string) => {
    const c = fakeConn();
    await send(c.conn, { t: 'hello', protocol: PROTOCOL_VERSION, token: `ok-${name}` });
    return c;
  };
  return { rooms, desk, send, login, deps };
}

// 7 de dezembro de 2026: 20h em Washington (horário de inverno, UTC−5) = 01:00 UTC do dia 8; a partida começa às 20h05
const SCHED = Date.parse('2026-12-08T01:00:00Z');
const START = Date.parse('2026-12-08T01:05:00Z');

describe('horário do torneio diário', () => {
  it('20h de Washington com e sem horário de verão, e o dia certo antes e depois do início', () => {
    expect(scheduledOfDay('2026-12-07')).toBe(SCHED);
    expect(startOfDay('2026-12-07')).toBe(START);
    expect(scheduledOfDay('2026-07-04')).toBe(Date.parse('2026-07-05T00:00:00Z'));
    // troca do horário de verão nos EUA (14/03/2027 e 07/11/2027)
    expect(scheduledOfDay('2027-03-14')).toBe(Date.parse('2027-03-15T00:00:00Z'));
    expect(scheduledOfDay('2027-11-07')).toBe(Date.parse('2027-11-08T01:00:00Z'));
    // de manhã: o de hoje, ainda em inscrição
    let n = nextTournament(Date.parse('2026-12-07T15:00:00Z'));
    expect([n.day, n.phase, n.scheduledAt, n.startsAt, n.lateUntil]).toEqual(['2026-12-07', 'signup', SCHED, START, Date.parse('2026-12-08T01:12:00Z')]);
    // 15 min antes do horário (19h45): sala aberta; às 20h ainda aberta (tolerância até 20h05)
    n = nextTournament(SCHED - TOURNAMENT.openBeforeMs);
    expect([n.day, n.phase]).toEqual(['2026-12-07', 'open']);
    expect(nextTournament(START - 1).phase).toBe('open');
    // 20h05: a partida começa; até 20h12 ainda dá para entrar no lugar de um bot
    n = nextTournament(START);
    expect([n.day, n.phase]).toEqual(['2026-12-07', 'late']);
    // 20h12: passa para o de amanhã; o "último" é o de hoje
    n = nextTournament(START + TOURNAMENT.lateJoinMs);
    expect([n.day, n.phase]).toEqual(['2026-12-08', 'signup']);
    expect(previousTournamentDay(START)).toBe('2026-12-07');
    expect(previousTournamentDay(START - 1)).toBe('2026-12-06');
    // 00:30 UTC do dia 8 ainda é dia 7 em Washington
    expect(zonedDay(Date.parse('2026-12-08T00:30:00Z'))).toBe('2026-12-07');
  });
});

describe('torneio diário', () => {
  it('inscrição e desistência pelo menu, guardadas no banco e vistas por todos no menu', async () => {
    const now = { t: Date.parse('2026-12-07T15:00:00Z') };
    const db = memoryBackend();
    const s = server(now, db.backend);
    const ana = await s.login('ana');
    const bia = await s.login('bia');
    await s.send(bia.conn, { t: 'tournament' });
    expect(bia.last('tournament')!.info).toMatchObject({ day: '2026-12-07', phase: 'signup', count: 0, signedUp: false, startsAt: START });

    await s.send(ana.conn, { t: 'tournament_signup', on: true });
    expect(ana.last('tournament')!.info).toMatchObject({ count: 1, signedUp: true, names: ['ana'] });
    // quem está no menu vê a lista mudar
    expect(bia.last('tournament')!.info).toMatchObject({ count: 1, signedUp: false });
    expect(db.rows).toEqual([{ day: '2026-12-07', userId: 'ana', name: 'ana' }]);

    // um servidor novo (reinício) lê a lista do banco
    const s2 = server(now, db.backend);
    const ana2 = await s2.login('ana');
    await s2.send(ana2.conn, { t: 'tournament' });
    expect(ana2.last('tournament')!.info).toMatchObject({ count: 1, signedUp: true });

    await s.send(ana.conn, { t: 'tournament_signup', on: false });
    expect(ana.last('tournament')!.info).toMatchObject({ count: 0, signedUp: false });
    expect(db.rows).toEqual([]);
  });

  it('com o banco fora do ar (ou sem a tabela), a inscrição vale na memória e junta com o banco quando ele volta', async () => {
    const now = { t: Date.parse('2026-12-07T15:00:00Z') };
    const db = memoryBackend();
    let down = true;
    const flaky: TournamentBackend = {
      ...db.backend,
      load: async (day) => {
        if (down) throw new Error('relation "public.tournament_signups" does not exist');
        return db.backend.load(day);
      },
      add: async (day, userId, name) => !down && db.backend.add(day, userId, name),
    };
    const s = server(now, flaky);
    const ana = await s.login('ana');
    await s.send(ana.conn, { t: 'tournament_signup', on: true });
    expect(ana.last('error')).toBeUndefined();
    expect(ana.last('tournament')!.info).toMatchObject({ count: 1, signedUp: true });
    // outro servidor gravou a bia enquanto este não conseguia ler
    await db.backend.add('2026-12-07', 'bia', 'bia');
    down = false;
    now.t += 61_000;
    await s.desk.tick();
    expect(ana.last('tournament')!.info).toMatchObject({ count: 2, signedUp: true });
    expect(db.rows.map((r) => r.userId).sort()).toEqual(['ana', 'bia']);
  });

  it('a sala só abre 15 min antes; a sala do torneio não aceita entrada por código nem mudança do anfitrião', async () => {
    const now = { t: SCHED - TOURNAMENT.openBeforeMs - 60_000 };
    const s = server(now);
    const ana = await s.login('ana');
    await s.send(ana.conn, { t: 'tournament_enter', countryId: 'BRA' });
    expect(ana.last('error')!.message).toMatch(/abre 15 minutos antes/);

    now.t = SCHED - TOURNAMENT.openBeforeMs + 1000;
    await s.send(ana.conn, { t: 'tournament_enter', countryId: 'BRA' });
    const room = ana.last('room')!.room!;
    expect(room.tournament).toEqual({ day: '2026-12-07', startsAt: START });
    expect(room.name).toBe('Torneio 07/12 · Sala 1');
    // entrou sem se inscrever antes: fica inscrita
    await s.send(ana.conn, { t: 'tournament' });
    expect(ana.last('tournament')!.info).toMatchObject({ signedUp: true, phase: 'open' });

    // nada de iniciar, mudar o mapa ou pôr bots: o servidor decide
    await s.send(ana.conn, { t: 'start' });
    expect(ana.last('error')!.message).toMatch(/começa sozinha/);
    await s.send(ana.conn, { t: 'add_bot' });
    expect(ana.last('error')!.message).toMatch(/bots entram sozinhos/);
    await s.send(ana.conn, { t: 'set_room', mapType: 'desert', maxPlayers: 6 });
    expect(s.rooms.get(room.code)!.mapType).toBe('random');
    expect(s.rooms.get(room.code)!.maxPlayers).toBe(TOURNAMENT.maxPerRoom);

    // quem tem só o código não entra
    const intruso = await s.login('zeca');
    await s.send(intruso.conn, { t: 'join_room', code: room.code, countryId: 'ARG' });
    expect(intruso.last('error')!.message).toMatch(/torneio/);
    expect(s.rooms.get(room.code)!.humanCount).toBe(1);

    // a sala esvaziou e fechou: a próxima volta a ser a "Sala 1", e quem entra não recebe o aviso de "sala abriu"
    await s.send(ana.conn, { t: 'leave_room' });
    expect(s.rooms.get(room.code)).toBeUndefined();
    await s.send(intruso.conn, { t: 'tournament' });
    intruso.sent.length = 0;
    await s.send(intruso.conn, { t: 'tournament_enter', countryId: 'ARG' });
    expect(intruso.last('room')!.room!.name).toBe('Torneio 07/12 · Sala 1');
    const order = intruso.sent.map((m) => m.t).filter((t) => t === 'room' || t === 'tournament');
    expect(order[0]).toBe('room');
    expect(order.at(-1)).toBe('tournament');
  });

  it('divide em salas de até 4 e, no horário, completa com bots e começa sem esperar ninguém', async () => {
    const now = { t: START - 5 * 60_000 };
    const s = server(now);
    const names = ['ana', 'bia', 'caio', 'dani', 'edu'];
    const players = [];
    for (const n of names) {
      const p = await s.login(n);
      await s.send(p.conn, { t: 'tournament_enter', countryId: 'BRA' });
      players.push(p);
    }
    const codes = [...new Set(players.map((p) => p.last('room')!.room!.code))];
    expect(codes).toHaveLength(2);
    const [first, second] = codes.map((c) => s.rooms.get(c)!);
    expect(first!.humanCount).toBe(4);
    expect(second!.humanCount).toBe(1);
    expect(second!.name).toBe('Torneio 07/12 · Sala 2');

    // antes do horário, nada começa
    await s.desk.tick();
    expect(first!.status).toBe('lobby');

    now.t = START;
    await s.desk.tick();
    expect(first!.status).toBe('playing');
    expect(second!.status).toBe('playing');
    // a sala com um só comandante ganhou bots até 3 nações; a de 4 não precisou
    expect(second!.players.filter((p) => p.isAI)).toHaveLength(TOURNAMENT.minNations - 1);
    expect(first!.players.some((p) => p.isAI)).toBe(false);

    // regras fixas: só eliminação; IA sorteada entre Fácil e Normal (o sorteio do teste dá Fácil)
    expect(second!.victoryMode).toBe('elimination');
    expect(second!.difficulty).toBe('easy');

    // 20h05–20h12: o cartão segue no torneio de hoje (entrada no lugar de bot); depois, o de amanhã
    await s.send(players[0]!.conn, { t: 'tournament' });
    expect(players[0]!.last('tournament')!.info).toMatchObject({ day: '2026-12-07', phase: 'late' });
    now.t = START + TOURNAMENT.lateJoinMs;
    await s.desk.tick();
    await s.send(players[0]!.conn, { t: 'tournament' });
    expect(players[0]!.last('tournament')!.info).toMatchObject({ day: '2026-12-08', phase: 'signup', count: 0 });
  });

  it('quem chega até 7 min depois do início assume o país de um bot; sem bot, ou depois disso, não entra', async () => {
    const now = { t: START - 60_000 };
    const s = server(now);
    const ana = await s.login('ana');
    await s.send(ana.conn, { t: 'tournament_enter', countryId: 'BRA' });
    const room = s.rooms.get(ana.last('room')!.room!.code)!;
    now.t = START;
    await s.desk.tick();
    expect(room.status).toBe('playing');
    const bots = room.players.filter((p) => p.isAI);
    expect(bots).toHaveLength(2);
    const target = bots[0]!;

    // atrasada: entra na partida em andamento, no lugar do primeiro bot, com o país dele
    now.t = START + 3 * 60_000;
    const bia = await s.login('bia');
    await s.send(bia.conn, { t: 'tournament_enter', countryId: 'ARG' });
    expect(bia.last('error')).toBeUndefined();
    const start = bia.last('match_start')!.match;
    expect(start.yourSlot).toBe(target.slot);
    const seat = room.players.find((p) => p.slot === target.slot)!;
    expect(seat).toMatchObject({ isAI: false, userId: 'bia', name: 'bia', countryId: target.countryId });
    expect(room.players.filter((p) => p.isAI)).toHaveLength(1);
    // a IA daquele país parou (tática e nacional) e a diplomacia não o trata mais como bot
    const inner = room as unknown as { ais: { slot: number }[]; nationalAIs: { slot: number }[]; national: { bots: Set<number> } };
    expect(inner.ais.some((x) => x.slot === target.slot)).toBe(false);
    expect(inner.nationalAIs.some((x) => x.slot === target.slot)).toBe(false);
    expect(inner.national.bots.has(target.slot)).toBe(false);
    // ela já conta como inscrita
    await s.send(bia.conn, { t: 'tournament' });
    expect(bia.last('tournament')!.info).toMatchObject({ phase: 'late', signedUp: true });

    // o segundo atrasado pega o outro bot; o terceiro não acha mais nenhum
    const caio = await s.login('caio');
    await s.send(caio.conn, { t: 'tournament_enter', countryId: 'ARG' });
    expect(caio.last('match_start')).toBeDefined();
    const dani = await s.login('dani');
    await s.send(dani.conn, { t: 'tournament_enter', countryId: 'ARG' });
    expect(dani.last('error')!.message).toMatch(/já têm comandante/);
    expect(room.players.every((p) => !p.isAI)).toBe(true);

    // depois de 20h12 a entrada fecha (vale o torneio de amanhã)
    now.t = START + TOURNAMENT.lateJoinMs;
    await s.desk.tick();
    const edu = await s.login('edu');
    await s.send(edu.conn, { t: 'tournament_enter', countryId: 'ARG' });
    expect(edu.last('error')!.message).toMatch(/abre 15 minutos antes/);
  });

  it('quem está numa partida não entra; quem está num lobby comum sai dele e entra no torneio', async () => {
    const now = { t: START - 60_000 };
    const s = server(now);
    const ana = await s.login('ana');
    await s.send(ana.conn, { t: 'create_room', mode: 'pvp', countryId: 'BRA' });
    const lobby = ana.last('room')!.room!.code;
    await s.send(ana.conn, { t: 'tournament_enter', countryId: 'BRA' });
    const room = ana.last('room')!.room!;
    expect(room.code).not.toBe(lobby);
    expect(room.tournament).toBeTruthy();
    expect(s.rooms.get(lobby)).toBeUndefined();

    const bia = await s.login('bia');
    await s.send(bia.conn, { t: 'create_room', mode: 'vs_ai', countryId: 'ARG' });
    await s.send(bia.conn, { t: 'start' });
    await s.send(bia.conn, { t: 'tournament_enter', countryId: 'ARG' });
    expect(bia.last('error')!.message).toMatch(/partida atual/);
  });

  it('o resultado de cada sala aparece como "último torneio" no cartão', async () => {
    const now = { t: START + 3600_000 };
    const s = server(now);
    s.desk.recordResult('2026-12-07', ['ana']);
    s.desk.recordResult('2026-12-07', ['IA']);
    const bia = await s.login('bia');
    await s.send(bia.conn, { t: 'tournament' });
    expect(bia.last('tournament')!.info.last).toEqual({ day: '2026-12-07', winners: ['ana', 'IA'] });
  });

  it('sem o torneio (partida local no navegador), o pedido de inscrição recebe um aviso', async () => {
    const now = { t: START - 3600_000 };
    const s = server(now);
    delete s.deps.tournament;
    const ana = await s.login('ana');
    await s.send(ana.conn, { t: 'tournament_signup', on: true });
    expect(ana.last('error')!.message).toMatch(/on-line/);
  });
});
