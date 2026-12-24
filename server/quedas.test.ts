import { describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import { decodedMessages } from '../shared/net/delta.ts';
import type { ServerMessage } from '../shared/protocol.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';
import { Connection } from './Connection.ts';
import { handleClose, handleMessage, type HandlerDeps } from './handler.ts';
import { DISCONNECT_POLICY } from './kac/policy.ts';
import { NetworkGuard } from './kac/network.ts';
import { MemoryMatchStore, StoreUnavailable, type MatchStore } from './matchStore.ts';
import { parseClientMessage } from './messages.ts';
import { HOST_LEASE_MS, RoomManager } from './RoomManager.ts';
import { peekToken, verifyAccessToken, type MatchRecord } from './supabase.ts';
import { clientIp } from './kac/network.ts';
import { RttTracker } from './knps/region.ts';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Investigação das quedas de 24/12 (`docs/QUEDAS_E_RECONEXAO.md`, seção de 24/12): cada teste reproduz uma causa achada
 * no código. Todos falhavam na 2.7.1.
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
  const loop = () => (room as unknown as { onLoop(): void }).onLoop();
  return { a, b, room, loop, code };
}

/** Loja com atraso ou fora do ar, como o Supabase de verdade. */
class SlowStore extends MemoryMatchStore {
  delayMs = 0;
  down = false;
  override async findByUser(userId: string) {
    if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
    if (this.down) throw new StoreUnavailable('fora do ar');
    return super.findByUser(userId);
  }
}

describe('entrada: a busca da partida salva não atropela o que o jogador fez', () => {
  it('quem entra pelo convite assim que conecta não é tirado do lobby', async () => {
    const store = new SlowStore();
    const env = setup({ store });
    const a = await env.hello('ana');
    await env.send(a, { t: 'create_room', mode: 'pvp', countryId: 'BRA' });
    const code = a.last('room')!.room!.code;

    store.delayMs = 40;
    const b = fakeConn();
    const helloDone = env.send(b, { t: 'hello', protocol: PROTOCOL_VERSION, token: 'ok-bia' });
    // o navegador manda o join_room no instante do `welcome` (link /sala/CÓDIGO)
    await vi.waitFor(() => expect(b.last('welcome')).toBeDefined());
    await env.send(b, { t: 'join_room', code, countryId: 'ARG' });
    await helloDone;
    expect(b.last('room')!.room?.code).toBe(code);
    expect(b.conn.roomCode).toBe(code);
  });

  it('banco fora do ar na volta: pede nova tentativa em vez de mandar o jogador ao menu', async () => {
    const store = new SlowStore();
    const env = setup({ store });
    store.down = true;
    const a = await env.hello('ana', { resume: { tick: 40, key: '5' } });
    expect(a.ws.close).toHaveBeenCalledWith(1013, expect.any(String));
    expect(a.sent.some((m) => m.t === 'room')).toBe(false);
    // quem não estava em partida entra no menu normalmente
    const b = await env.hello('bia');
    expect(b.last('welcome')).toBeDefined();
    expect(b.last('room')!.room).toBeNull();
  });
});

describe('sala de espera: uma piscada da rede não desfaz a sala', () => {
  it('o anfitrião que troca de aplicativo para mandar o convite encontra a sala de volta', async () => {
    const env = setup();
    const a = await env.hello('ana');
    await env.send(a, { t: 'create_room', mode: 'pvp', countryId: 'BRA' });
    const code = a.last('room')!.room!.code;
    handleClose(a.conn, env.deps);
    // o amigo abre o convite enquanto o anfitrião está fora
    env.now.t += 40_000;
    env.rooms.refreshLobbies();
    const b = await env.hello('bia');
    await env.send(b, { t: 'join_room', code, countryId: 'ARG' });
    expect(b.last('room')!.room?.players).toHaveLength(2);
    await env.send(b, { t: 'set_ready', ready: true });
    const a2 = await env.hello('ana');
    expect(a2.last('room')!.room?.code).toBe(code);
    expect(b.last('room')!.room!.players.every((p) => p.connected)).toBe(true);
    await env.send(a2, { t: 'start' });
    expect(env.rooms.get(code)!.status).toBe('playing');
  });

  it('não começa com alguém fora, e a vaga é liberada quando o prazo passa', async () => {
    const env = setup();
    const a = await env.hello('ana');
    const b = await env.hello('bia');
    await env.send(a, { t: 'create_room', mode: 'pvp', countryId: 'BRA' });
    const code = a.last('room')!.room!.code;
    await env.send(b, { t: 'join_room', code, countryId: 'ARG' });
    await env.send(b, { t: 'set_ready', ready: true });
    handleClose(b.conn, env.deps);
    expect(a.last('room')!.room!.players[1]).toMatchObject({ connected: false });
    await env.send(a, { t: 'start' });
    expect(env.rooms.get(code)!.status).toBe('lobby');
    env.now.t += 90_001;
    env.rooms.refreshLobbies();
    expect(a.last('room')!.room!.players).toHaveLength(1);
  });

  it('volta com o "pronto" que tinha dado', async () => {
    const env = setup();
    const a = await env.hello('ana');
    const b = await env.hello('bia');
    await env.send(a, { t: 'create_room', mode: 'pvp', countryId: 'BRA' });
    await env.send(b, { t: 'join_room', code: a.last('room')!.room!.code, countryId: 'ARG' });
    await env.send(b, { t: 'set_ready', ready: true });
    handleClose(b.conn, env.deps);
    env.now.t += 2000;
    await env.hello('bia');
    expect(a.last('room')!.room!.players[1]).toMatchObject({ connected: true, ready: true });
  });

  it('sala sem ninguém conectado some depois do prazo', async () => {
    const env = setup();
    const a = await env.hello('ana');
    await env.send(a, { t: 'create_room', mode: 'pvp', countryId: 'BRA' });
    handleClose(a.conn, env.deps);
    expect(env.rooms.size).toBe(1);
    env.now.t += 10 * 60_000;
    env.rooms.refreshLobbies();
    expect(env.rooms.size).toBe(0);
  });
});

describe('queda curta entre humanos passa sem parar a partida', () => {
  it('quem volta em instantes não pausa, não avisa ninguém e não gasta pausa', async () => {
    const env = setup();
    const { a, b, room, loop } = await pvp(env);
    let conn = b;
    const before = a.sent.filter((m) => m.t === 'chat').length;
    for (let i = 0; i < DISCONNECT_POLICY.pausesPerPlayer + 2; i++) {
      handleClose(conn.conn, env.deps);
      env.now.t += 1200;
      loop();
      expect(room.paused).toBe(false);
      conn = await env.hello('bia');
      loop();
    }
    expect(a.sent.filter((m) => m.t === 'chat').length).toBe(before);
    // a queda longa seguinte ainda tem direito à pausa
    handleClose(conn.conn, env.deps);
    env.now.t += DISCONNECT_POLICY.quietMs + 10;
    loop();
    expect(room.paused).toBe(true);
    expect(a.sent.some((m) => m.t === 'chat' && /pausada/.test(m.text))).toBe(true);
  });

  it('único humano numa sala multijogador com bots: a partida espera por ele', async () => {
    const env = setup();
    const a = await env.hello('ana');
    await env.send(a, { t: 'create_room', mode: 'pvp', countryId: 'BRA' });
    await env.send(a, { t: 'add_bot' });
    await env.send(a, { t: 'start' });
    const room = env.rooms.get(a.last('room')!.room!.code)!;
    handleClose(a.conn, env.deps);
    expect(room.paused).toBe(true);
    env.now.t += 5000;
    await env.hello('ana');
    expect(room.paused).toBe(false);
  });

  it('os dois caem juntos (queda do lado do servidor) e não voltam: a partida é salva, ninguém perde', async () => {
    const store = new MemoryMatchStore();
    const env = setup({ store });
    const { a, b, loop, code } = await pvp(env);
    handleClose(a.conn, env.deps);
    handleClose(b.conn, env.deps);
    env.now.t += DISCONNECT_POLICY.pauseMs + 5000;
    loop();
    // sem ninguém jogando, a partida continua parada
    expect(env.rooms.get(code)!.paused).toBe(true);
    env.now.t += 180_000;
    loop();
    await vi.waitFor(() => expect(store.rows.has(`~${code}`)).toBe(true));
    expect(env.records).toHaveLength(0);
    const a2 = await env.hello('ana');
    expect(a2.last('suspended')).toMatchObject({ code, auto: true });
  });
});

describe('fim de partida enquanto o jogador estava fora', () => {
  it('quem volta com a partida ainda na tela vê o resultado, não o menu', async () => {
    const env = setup();
    const { a, b } = await pvp(env);
    handleClose(b.conn, env.deps);
    await env.send(a, { t: 'surrender' });
    await vi.waitFor(() => expect(a.last('match_end')).toBeDefined());
    const b2 = await env.hello('bia', { resume: { tick: 0, key: '5' } });
    const order = b2.sent.map((m) => m.t);
    expect(b2.last('match_end')?.end.players.find((p) => p.name === 'bia')?.result).toBe('win');
    // o resultado chega antes do "sem sala", senão a tela volta ao menu
    expect(order.indexOf('match_end')).toBeLessThan(order.lastIndexOf('room'));
    // uma vez só
    const b3 = await env.hello('bia', { resume: { tick: 0, key: '5' } });
    expect(b3.last('match_end')).toBeUndefined();
  });
});

describe('dois servidores no mesmo banco: a partida tem um dono', () => {
  const shared = async () => {
    const now = { t: 1_000_000 };
    const store = new MemoryMatchStore(() => now.t);
    const main = setup({ store, now, serverId: 'principal' });
    const spare = setup({ store, now, serverId: 'reserva' });
    const m = await pvp(main);
    for (let i = 0; i < 20; i++) m.room.advance();
    await main.rooms.persistAll();
    return { now, store, main, spare, ...m };
  };

  it('a reserva não abre uma cópia da partida que está viva no principal', async () => {
    const { main, spare, b, room } = await shared();
    handleClose(b.conn, main.deps);
    const b2 = await spare.hello('bia', { resume: { tick: 20, key: '5' } });
    expect(b2.ws.close).toHaveBeenCalledWith(4010, expect.any(String));
    expect(spare.rooms.size).toBe(0);
    expect(room.status).toBe('playing');
    // de volta ao principal, a mesma partida
    const b3 = await main.hello('bia');
    expect(b3.last('match_start')).toBeDefined();
  });

  it('principal desligado direito (atualização): a partida é liberada na hora', async () => {
    const { main, spare } = await shared();
    await main.rooms.shutdown();
    const b2 = await spare.hello('bia');
    expect(b2.last('match_start')).toBeDefined();
  });

  it('principal que caiu sem avisar: a reserva assume quando o prazo do dono vence', async () => {
    const { now, spare } = await shared();
    now.t += HOST_LEASE_MS + 1;
    const b2 = await spare.hello('bia');
    expect(b2.last('match_start')).toBeDefined();
  });

  it('partida pausada continua com dono (o salvamento é renovado mesmo parado)', async () => {
    const { now, main, spare, room } = await shared();
    room.paused = true;
    for (let i = 0; i < 8; i++) {
      now.t += 30_000;
      await main.rooms.persistAll();
    }
    const b2 = await spare.hello('bia');
    expect(b2.ws.close).toHaveBeenCalledWith(4010, expect.any(String));
  });
});

describe('reinício do servidor', () => {
  it('a numeração das ordens vai no salvamento: a ordem já aplicada não se repete na volta', async () => {
    const store = new MemoryMatchStore();
    const env = setup({ store });
    const { a, room } = await pvp(env);
    await env.send(a, { t: 'cmd', cmd: { type: 'stop', unitIds: [1] }, seq: 7 });
    room.advance();
    await env.rooms.shutdown();
    const next = setup({ store });
    const a2 = await next.hello('ana');
    expect(a2.last('orders_seen')?.seq).toBe(7);
  });

  it('entre humanos, a partida retomada espera os dois voltarem', async () => {
    const store = new MemoryMatchStore();
    const env = setup({ store });
    const { code } = await pvp(env);
    await env.rooms.shutdown();
    const next = setup({ store });
    await next.hello('ana');
    const room = next.rooms.get(code)!;
    expect(room.paused).toBe(true);
    await next.hello('bia');
    expect(room.paused).toBe(false);
  });
});

describe('entrada com a conta: sem fila de consultas a cada volta', () => {
  const jwt = (sub: string, expMs: number) => `x.${Buffer.from(JSON.stringify({ sub, exp: expMs / 1000 })).toString('base64url')}.y`;
  /** Supabase de mentira: conta as consultas e pode ficar mudo. */
  function fakeSb(names: Record<string, string>) {
    const calls = { auth: 0, db: 0 };
    const state = { authDown: false, dbDown: false };
    const never = new Promise<never>(() => undefined);
    const sb = {
      auth: {
        getUser: (t: string) => {
          calls.auth++;
          return state.authDown ? never : Promise.resolve({ data: { user: { id: peekToken(t)!.sub } }, error: null });
        },
      },
      from: (table: string) => ({
        select: () => ({
          eq: (_: string, id: string) => ({
            maybeSingle: () => {
              calls.db++;
              return state.dbDown ? never : Promise.resolve({ data: table === 'profiles' ? { username: id, display_name: names[id] ?? null } : null, error: null });
            },
          }),
        }),
      }),
    };
    return { sb: sb as unknown as SupabaseClient, calls, state, names };
  }

  it('quem volta com um token conferido há pouco entra mesmo com o Supabase mudo', async () => {
    vi.useFakeTimers();
    try {
      const f = fakeSb({ u1: 'Ana' });
      const token = jwt('u1', Date.now() + 3_600_000);
      expect(await verifyAccessToken(token, f.sb)).toEqual({ id: 'u1', name: 'Ana', subscriber: false });
      f.names.u1 = 'Ana Clara';
      expect(await verifyAccessToken(token, f.sb)).toMatchObject({ name: 'Ana Clara' });
      expect(f.calls.auth).toBe(1);
      f.state.authDown = f.state.dbDown = true;
      const again = verifyAccessToken(token, f.sb);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await again).toMatchObject({ id: 'u1', name: 'Ana Clara' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('Supabase mudo com um token novo: pede nova tentativa no prazo, não trava nem recusa a conta', async () => {
    vi.useFakeTimers();
    try {
      const f = fakeSb({});
      f.state.authDown = true;
      const res = verifyAccessToken(jwt('u2', Date.now() + 3_600_000), f.sb);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await res).toBe('retry');
    } finally {
      vi.useRealTimers();
    }
  });

  it('o token guardado nunca vale além da validade dele', async () => {
    const f = fakeSb({ u3: 'Caio' });
    let t = 1_000_000;
    const token = jwt('u3', t + 30_000);
    await verifyAccessToken(token, f.sb, () => t);
    t += 30_001;
    await verifyAccessToken(token, f.sb, () => t);
    expect(f.calls.auth).toBe(2);
  });
});

describe('rede do provedor', () => {
  it('no Railway o jogador é identificado pelo X-Real-IP, não pelo endereço da borda', () => {
    const req = { headers: { 'x-forwarded-for': '203.0.113.7, 100.64.0.2', 'x-real-ip': '203.0.113.7' }, socket: { remoteAddress: '100.64.0.2' } } as never;
    expect(clientIp(req, true)).toBe('203.0.113.7');
    // fora dele o cabeçalho pode ter sido escrito pelo próprio jogador
    expect(clientIp(req, false)).toBe('100.64.0.2');
  });

  it('excessos de mensagens espalhados pela partida não somam até fechar a conexão', () => {
    const { conn } = fakeConn();
    let max = 0;
    for (let i = 0; i < 200; i++) max = Math.max(max, conn.violate(i * 15_000));
    expect(max).toBe(1);
    for (let i = 0; i < 60; i++) max = Math.max(max, conn.violate(4_000_000 + i * 20));
    expect(max).toBe(60);
  });

  it('com o ping sem resposta, os snapshots caem para um por segundo até ela chegar', () => {
    const { conn } = fakeConn();
    conn.rtt.sent(10_000);
    conn.snapshotAt = 11_900;
    expect(conn.lagging(11_000)).toBe(false);
    expect(conn.lagging(12_000)).toBe(true);
    // passado um segundo do último, sai mais um
    expect(conn.lagging(12_900)).toBe(false);
    conn.rtt.pong(13_000);
    conn.snapshotAt = 13_000;
    expect(conn.lagging(13_100)).toBe(false);
    // vários pings pendentes: conta desde o mais antigo
    const m = new RttTracker();
    m.sent(0);
    m.sent(5000);
    expect(m.waiting(6000)).toBe(6000);
  });
});
