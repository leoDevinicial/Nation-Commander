import { describe, expect, it } from 'vitest';
import { decodedMessages } from '../shared/net/delta.ts';
import { WebSocket, WebSocketServer } from 'ws';
import type { AddressInfo } from 'node:net';
import type { ServerMessage } from '../shared/protocol.ts';
import { PROTOCOL_VERSION } from '../shared/version.ts';
import { Connection } from './Connection.ts';
import { handleClose, handleMessage, type HandlerDeps } from './handler.ts';
import { NetworkGuard } from './kac/network.ts';
import { KNPS_DEFLATE, KNPS_SEND_QUEUE_LIMIT } from './knps/transport.ts';
import { RollingSamples, noteRateLimited, rateLimited } from './knps/stats.ts';
import { parseClientMessage } from './messages.ts';
import type { Room } from './Room.ts';
import { RoomManager } from './RoomManager.ts';

/** Servidor WebSocket local com as mesmas opções do servidor de jogo (compressão e limite de payload). */
async function localServer(): Promise<{ wss: WebSocketServer; url: string }> {
  const wss = new WebSocketServer({ port: 0, maxPayload: 16 * 1024, perMessageDeflate: KNPS_DEFLATE });
  await new Promise<void>((r) => wss.once('listening', () => r()));
  // como no servidor de jogo: erro de uma conexão (ex.: mensagem grande demais) fica nela
  wss.on('connection', (ws) => ws.on('error', () => {}));
  return { wss, url: `ws://127.0.0.1:${(wss.address() as AddressInfo).port}` };
}

/** Snapshot parecido com o real: a mesma estrutura mudando um pouco a cada envio. */
function fakeSnapshot(tick: number): string {
  const units = Array.from({ length: 120 }, (_, i) => ({
    id: 1000 + i,
    type: i % 3 ? 'infantry' : 'tank',
    owner: i % 4,
    x: 10 + i + Math.sin(tick + i) * 0.2,
    y: 30 + (i % 9),
    hp: 100 - (i % 7),
    activity: 'idle',
  }));
  return JSON.stringify({ t: 'snapshot', s: { tick, units, buildings: [], events: [] }, paused: false, speed: 1, pausedBy: null });
}

describe('KNPS-01: compressão do transporte', () => {
  it('o cliente negocia permessage-deflate e os snapshots viajam com uma fração do tamanho', async () => {
    const { wss, url } = await localServer();
    let serverWs: WebSocket | null = null;
    wss.on('connection', (ws) => (serverWs = ws));
    const client = new WebSocket(url);
    await new Promise<void>((r) => client.once('open', () => r()));
    expect(client.extensions).toContain('permessage-deflate');
    let got = 0;
    client.on('message', () => got++);
    let raw = 0;
    for (let t = 0; t < 40; t++) {
      const json = fakeSnapshot(t);
      raw += json.length;
      serverWs!.send(json);
    }
    await new Promise<void>((r) => {
      const wait = () => (got >= 40 ? r() : setTimeout(wait, 5));
      wait();
    });
    const wire = (serverWs! as unknown as { _socket: { bytesWritten: number } })._socket.bytesWritten;
    // com contexto entre mensagens, bem menos que um quinto do original
    expect(wire / raw).toBeLessThan(0.2);
    client.close();
    wss.close();
  });

  it('o limite de tamanho vale para o conteúdo descomprimido (bomba de compressão é recusada)', async () => {
    const { wss, url } = await localServer();
    const client = new WebSocket(url, { perMessageDeflate: true });
    await new Promise<void>((r) => client.once('open', () => r()));
    const closed = new Promise<number>((r) => client.once('close', (code) => r(code)));
    // 200 KB de zeros comprimem para poucos bytes, mas passam do limite de 16 KB depois de abertos
    client.send('0'.repeat(200 * 1024));
    expect(await closed).toBe(1009);
    wss.close();
  });
});

function room(): { conn: Connection; sent: ServerMessage[]; ws: { bufferedAmount: number }; rooms: RoomManager; room: Room; send: (raw: object) => Promise<void> } {
  const sent: ServerMessage[] = [];
  const dec = decodedMessages<ServerMessage>(); // remonta os snapshots delta, como o GameClient
  const ws = { readyState: 1, OPEN: 1, bufferedAmount: 0, send: (s: string) => void ((m) => m && sent.push(m))(dec(JSON.parse(s) as ServerMessage)), close: () => {} };
  const conn = new Connection(ws as unknown as WebSocket);
  const rooms = new RoomManager({ reconnectGraceMs: 60_000, record: async () => true, autoLoop: false, seed: 3, now: () => 0 }, 10);
  const deps: HandlerDeps = { rooms, allowGuests: false, sessions: new Map(), network: new NetworkGuard(), verify: async (t) => ({ id: t, name: t }) };
  const send = (raw: object) => handleMessage(conn, parseClientMessage(JSON.stringify(raw))!, deps);
  return {
    conn,
    sent,
    ws,
    send,
    rooms,
    get room() {
      return [...(rooms as unknown as { rooms: Map<string, Room> }).rooms.values()][0]!;
    },
  };
}

const snaps = (sent: ServerMessage[]) => sent.filter((m): m is Extract<ServerMessage, { t: 'snapshot' }> => m.t === 'snapshot');

describe('KNPS-03: resposta imediata às ordens', () => {
  it('a ordem aplicada num tick fora da cadência gera um snapshot já naquele tick, sem eventos (eles vão no próximo)', async () => {
    const r = room();
    await r.send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'ana' });
    await r.send({ t: 'create_room', mode: 'vs_ai', countryId: 'BRA' });
    await r.send({ t: 'start' });
    r.room.advance();
    // o próximo tick precisa ser fora da cadência (ímpar): parte de um tick par
    if (r.room.tick % 2 === 1) r.room.advance();
    const before = snaps(r.sent).length;
    const mine = snaps(r.sent)
      .at(-1)!
      .s.units.find((u) => u.owner === 0)!;
    await r.send({ t: 'cmd', cmd: { type: 'move', unitIds: [mine.id], x: mine.x + 3, y: mine.y } });
    r.room.advance();
    expect(r.room.tick % 2).toBe(1);
    const after = snaps(r.sent);
    expect(after.length).toBe(before + 1);
    expect(after.at(-1)!.s.tick).toBe(r.room.tick);
    expect(after.at(-1)!.s.events).toEqual([]);
    expect(r.room.knps.summary().quick).toBe(1);
    // sem ordem, o tick ímpar seguinte não gera snapshot extra
    r.room.advance();
    const n = snaps(r.sent).length;
    r.room.advance();
    expect(r.room.tick % 2).toBe(1);
    expect(snaps(r.sent).length).toBe(n);
  });
});

describe('KNPS-02: fila de saída cheia', () => {
  it('pula o snapshot da conexão congestionada, guarda os eventos e manda tudo quando a fila esvazia', async () => {
    const r = room();
    await r.send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'ana' });
    await r.send({ t: 'create_room', mode: 'vs_ai', countryId: 'BRA' });
    await r.send({ t: 'start' });
    for (let i = 0; i < 4; i++) r.room.advance();
    const sim = (r.room as unknown as { sim: { tick: number } }).sim;
    const events = (r.room as unknown as { events: unknown[] }).events;
    r.ws.bufferedAmount = KNPS_SEND_QUEUE_LIMIT + 1;
    const n = snaps(r.sent).length;
    // um evento qualquer pendente para o próximo snapshot
    const mine = snaps(r.sent)
      .at(-1)!
      .s.units.find((u) => u.owner === 0)!;
    events.push({ type: 'unit_produced', tick: sim.tick, owner: 0, unitId: mine.id, unitType: mine.type, pos: { x: mine.x, y: mine.y }, knpsProbe: true });
    for (let i = 0; i < 6; i++) r.room.advance();
    expect(snaps(r.sent).length).toBe(n);
    expect(r.room.knps.summary().skipped).toBeGreaterThan(0);
    r.ws.bufferedAmount = 0;
    for (let i = 0; i < 2; i++) r.room.advance();
    const next = snaps(r.sent).slice(n);
    expect(next.length).toBeGreaterThan(0);
    // o evento guardado chegou uma vez só, e o território veio de novo
    const probes = next.flatMap((m) => m.s.events).filter((e) => (e as { knpsProbe?: boolean }).knpsProbe);
    expect(probes.length).toBe(1);
    expect(next[0]!.s.territory).toBeDefined();
  });
});

describe('KNPS Fase 1: ordem → resultado e fila de saída', () => {
  /** Partida contra a IA já começada, no começo de um tick par (o próximo fica fora da cadência). */
  async function started() {
    const r = room();
    await r.send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'ana' });
    await r.send({ t: 'create_room', mode: 'vs_ai', countryId: 'BRA' });
    await r.send({ t: 'start' });
    r.room.advance();
    if (r.room.tick % 2 === 1) r.room.advance();
    const mine = snaps(r.sent)
      .at(-1)!
      .s.units.find((u) => u.owner === 0)!;
    const move = (dx: number) => r.send({ t: 'cmd', cmd: { type: 'move', unitIds: [mine.id], x: mine.x + dx, y: mine.y } });
    return { r, move, orders: () => r.room.knps.orderMs.count };
  }

  it('uma amostra por ordem entregue, no snapshot extra ou no normal; várias ordens no mesmo tick contam uma vez', async () => {
    const { r, move, orders } = await started();
    expect(r.room.knps.summary().orderMs).toBeNull();
    await move(2);
    await move(3);
    r.room.advance(); // tick ímpar: snapshot extra (KNPS-03)
    expect(orders()).toBe(1);
    await move(4);
    r.room.advance(); // tick par: snapshot normal
    expect(r.room.tick % 2).toBe(0);
    expect(orders()).toBe(2);
    // sem ordem nova, nada muda
    r.room.advance();
    r.room.advance();
    expect(orders()).toBe(2);
    const o = r.room.knps.summary().orderMs!;
    expect(o.p50).toBeGreaterThanOrEqual(0);
    expect(o.max).toBeGreaterThanOrEqual(o.p95);
  });

  it('a pilotagem do drone e as ordens com o jogo pausado (ou de antes da pausa) ficam fora da medida', async () => {
    const { r, move, orders } = await started();
    await r.send({ t: 'cmd', cmd: { type: 'drone_steer', droneId: 1, turn: 1, climb: 0, throttle: 1 } });
    r.room.advance();
    expect(orders()).toBe(0);
    await r.send({ t: 'pause', paused: true });
    await move(2);
    await r.send({ t: 'pause', paused: false });
    r.room.advance();
    r.room.advance();
    expect(orders()).toBe(0);
    // ordem dada antes da pausa: o tempo parado não vira atraso (o laço descarta a medida enquanto está pausado)
    await move(3);
    await r.send({ t: 'pause', paused: true });
    (r.room as unknown as { onLoop: () => void }).onLoop();
    await r.send({ t: 'pause', paused: false });
    r.room.advance();
    r.room.advance();
    expect(orders()).toBe(0);
  });

  it('com a fila cheia a ordem espera o primeiro snapshot que sai de fato; a fila é amostrada a cada snapshot', async () => {
    const { r, move, orders } = await started();
    r.ws.bufferedAmount = KNPS_SEND_QUEUE_LIMIT + 1;
    await move(2);
    for (let i = 0; i < 4; i++) r.room.advance();
    expect(orders()).toBe(0);
    r.ws.bufferedAmount = 5000;
    r.room.advance();
    r.room.advance();
    expect(orders()).toBe(1);
    expect(r.room.knps.summary().queueBytes.max).toBe(5000);
  });

  it('o agregado do /health traz ordem → resultado, maior atraso do laço e fila de saída', async () => {
    const { r, move } = await started();
    expect(r.rooms.stats().knps).toMatchObject({ orderP50Ms: 0, orderP95Ms: 0, orderMaxMs: 0, queueMaxBytes: 0 });
    r.ws.bufferedAmount = 1234;
    await move(2);
    r.room.advance();
    r.room.advance();
    r.room.knps.loopLag.push(80);
    const k = r.rooms.stats().knps;
    expect(k.orderMaxMs).toBeGreaterThan(0);
    expect(k.orderP95Ms).toBeGreaterThan(0);
    expect(k.queueMaxBytes).toBe(1234);
    expect(k.loopLagMaxMs).toBe(80);
  });

  it('a queda descarta a ordem em espera (a medida é do servidor, não da rede do jogador)', async () => {
    const { r, move, orders } = await started();
    r.ws.bufferedAmount = KNPS_SEND_QUEUE_LIMIT + 1;
    await move(2);
    r.room.advance();
    r.room.onDisconnect(r.conn);
    r.ws.bufferedAmount = 0;
    expect((r.room as unknown as { orderApplied: Map<number, number> }).orderApplied.size).toBe(0);
    expect(orders()).toBe(0);
  });
});

describe('KNPS Fase 2a: decisão do governo aparece no tick seguinte', () => {
  it('orçamento aplicado fora da virada do dia volta só para quem decidiu, já no tick seguinte e sem eventos', async () => {
    const r = room();
    await r.send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'ana' });
    await r.send({ t: 'create_room', mode: 'vs_ai', countryId: 'BRA' });
    await r.send({ t: 'start' });
    // fica num tick que não é virada do dia (20 ticks por dia)
    do r.room.advance();
    while (r.room.tick % 20 === 19 || r.room.tick % 20 === 0);
    const nationals = () => r.sent.filter((m): m is Extract<ServerMessage, { t: 'national' }> => m.t === 'national');
    const before = nationals().length;
    const areas = { defense: 100, infrastructure: 100, education: 73, health: 100, security: 100, research: 100, welfare: 100 };
    await r.send({ t: 'national', cmd: { type: 'set_areas', areas } });
    r.room.advance();
    const got = nationals().slice(before);
    expect(got.length).toBe(1);
    expect(got[0]!.events).toEqual([]);
    expect(got[0]!.nations.find((n) => n.slot === 0)!.areas!.education).toBe(73);
    // sem decisão nova, nada sai até a virada do dia
    r.room.advance();
    if (r.room.tick % 20 !== 0) expect(nationals().length).toBe(before + 1);
  });
});

describe('KNPS Fase 3: ordens numeradas', () => {
  /** Partida contra a IA e um jeito de abrir outra conexão da mesma conta (a volta de uma queda). */
  async function match() {
    const sent: ServerMessage[] = [];
    const rooms = new RoomManager({ reconnectGraceMs: 60_000, record: async () => true, autoLoop: false, seed: 3, now: () => 0 }, 10);
    const deps: HandlerDeps = { rooms, allowGuests: false, sessions: new Map(), network: new NetworkGuard(), verify: async (t) => ({ id: t, name: t }) };
    const open = () => {
      const dec = decodedMessages<ServerMessage>();
      const mine: ServerMessage[] = [];
      const ws = { readyState: 1, OPEN: 1, bufferedAmount: 0, send: (x: string) => void ((m) => m && (mine.push(m), sent.push(m)))(dec(JSON.parse(x) as ServerMessage)), close: () => {} };
      const conn = new Connection(ws as unknown as WebSocket);
      return { conn, mine, send: (raw: object) => handleMessage(conn, parseClientMessage(JSON.stringify(raw))!, deps) };
    };
    const a = open();
    await a.send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'ana' });
    await a.send({ t: 'create_room', mode: 'vs_ai', countryId: 'BRA' });
    await a.send({ t: 'start' });
    const room = [...(rooms as unknown as { rooms: Map<string, Room> }).rooms.values()][0]!;
    room.advance();
    const sim = (room as unknown as { sim: { applyCommand: (...a: unknown[]) => unknown; units: { id: number; owner: number }[] } }).sim;
    const unit = sim.units.find((u) => u.owner === 0)!.id;
    const applied: number[] = [];
    const real = sim.applyCommand.bind(sim);
    sim.applyCommand = (slot: unknown, cmd: unknown) => {
      if (slot === 0) applied.push((cmd as { x?: number }).x ?? -1);
      return real(slot, cmd);
    };
    const move = (x: number, seq?: number) => ({ t: 'cmd', cmd: { type: 'move', unitIds: [unit], x, y: 40 }, ...(seq !== undefined ? { seq } : {}) });
    return { a, open, room, applied, move, deps };
  }

  it('o servidor anuncia a numeração e ignora a ordem repetida ou mais velha; sem número, como antes', async () => {
    const { a, room, applied, move } = await match();
    expect(a.mine.find((m) => m.t === 'welcome')).toMatchObject({ orderSeq: true });
    await a.send(move(41, 1));
    await a.send(move(42, 1)); // repetida
    await a.send(move(43, 3));
    await a.send(move(44, 2)); // mais velha que a última
    await a.send(move(45)); // navegador antigo
    room.advance();
    expect(applied).toEqual([41, 43, 45]);
    // número inválido: a mensagem inteira é recusada na leitura
    expect(parseClientMessage(JSON.stringify(move(46, 0)))).toBeNull();
    expect(parseClientMessage(JSON.stringify(move(46, 1.5)))).toBeNull();
    expect(parseClientMessage(JSON.stringify(move(46, 2 ** 31)))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'national', cmd: { type: 'set_research', techId: null }, seq: 'x' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'national', cmd: { type: 'set_research', techId: null }, seq: 9 }))).toMatchObject({ seq: 9 });
  });

  it('queda no meio de uma rajada: na volta o servidor diz a última recebida e cada ordem é aplicada uma vez só', async () => {
    const { a, open, room, applied, move, deps } = await match();
    for (let s = 1; s <= 5; s++) await a.send(move(40 + s, s));
    room.advance();
    // a conexão cai; o navegador não sabe quais chegaram e reenvia da 3 em diante, mais as novas
    handleClose(a.conn, deps);
    const b = open();
    await b.send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'ana' });
    expect(b.mine.filter((m) => m.t === 'orders_seen').at(-1)).toEqual({ t: 'orders_seen', seq: 5 });
    for (let s = 3; s <= 7; s++) await b.send(move(40 + s, s));
    room.advance();
    room.advance();
    expect(applied).toEqual([41, 42, 43, 44, 45, 46, 47]);
  });

  it('decisão do governo numerada também não se repete', async () => {
    const { a, room } = await match();
    const nat = (education: number, seq: number) => ({
      t: 'national',
      cmd: { type: 'set_areas', areas: { defense: 100, infrastructure: 100, education, health: 100, security: 100, research: 100, welfare: 100 } },
      seq,
    });
    await a.send(nat(70, 1));
    room.advance();
    await a.send(nat(80, 1));
    room.advance();
    const n = (room as unknown as { national: { nation: (s: number) => { areas: { education: number } } } }).national;
    expect(n.nation(0).areas.education).toBe(70);
  });

  it('uma partida nova começa a contagem do zero no servidor', async () => {
    const { room } = await match();
    expect((room as unknown as { orderSeq: Map<number, number> }).orderSeq.size).toBe(0);
  });
});

describe('KNPS: amostras do servidor', () => {
  it('percentis numa janela fixa', () => {
    const s = new RollingSamples(10);
    for (let i = 1; i <= 25; i++) s.push(i);
    expect(s.count).toBe(10);
    expect(s.pct(0.5)).toBe(21);
    expect(s.pct(0.95)).toBe(25);
  });

  it('maior amostra da janela (o travamento raro que o p95 esconde)', () => {
    const s = new RollingSamples(10);
    expect(s.max()).toBe(0);
    for (const v of [3, 1, 90, 2]) s.push(v);
    expect(s.max()).toBe(90);
    for (let i = 0; i < 10; i++) s.push(1);
    expect(s.max()).toBe(1);
  });

  it('mensagens barradas pelo limite de ritmo: conta todas e as conexões uma vez', () => {
    const before = { ...rateLimited };
    for (let v = 1; v <= 5; v++) noteRateLimited(v);
    noteRateLimited(1);
    expect(rateLimited.messages - before.messages).toBe(6);
    expect(rateLimited.connections - before.connections).toBe(2);
  });
});

describe('KNPS-08: região do servidor', () => {
  it('lê a região do ambiente e recusa letra fora do alfabeto dos códigos', async () => {
    const { regionFromEnv } = await import('./knps/region.ts');
    expect(regionFromEnv({ KNPS_REGION: 'us-east', KNPS_REGION_LABEL: 'Virgínia (EUA)', KNPS_REGION_LETTER: 'v' })).toEqual({
      id: 'us-east',
      label: 'Virgínia (EUA)',
      letter: 'V',
    });
    // O e o 0 não existem nos códigos (ambíguos): a letra é ignorada
    expect(regionFromEnv({ KNPS_REGION: 'x', KNPS_REGION_LETTER: 'O' }).letter).toBe('');
    expect(regionFromEnv({})).toEqual({ id: '', label: '', letter: '' });
  });

  it('com a letra configurada, todo código de sala começa com ela', async () => {
    const mgr = new RoomManager({ reconnectGraceMs: 1000, record: async () => true, autoLoop: false, seed: 1, now: () => 0 }, 50);
    mgr.codePrefix = 'V';
    for (let i = 0; i < 20; i++) {
      const ws = { readyState: 1, OPEN: 1, bufferedAmount: 0, send: () => {}, close: () => {} };
      const c = new Connection(ws as unknown as WebSocket);
      c.user = { id: `u${i}`, name: `u${i}`, guest: false };
      const made = mgr.create(c, 'vs_ai', 'BRA');
      expect(typeof made).not.toBe('string');
      expect((made as Room).code).toMatch(/^V[A-Z2-9]{4}$/);
    }
  });

  it('ping de rede medido pelo servidor: mediana, pings perdidos e o agregado sem identidade', async () => {
    const { RttTracker, RegionTelemetry } = await import('./knps/region.ts');
    const t = new RttTracker();
    for (const [sent, back] of [
      [0, 80],
      [5000, 5090],
      [10000, 10070],
    ]) {
      t.sent(sent!);
      t.pong(back!);
    }
    expect(t.median).toBe(80);
    t.sent(15000);
    t.sent(20000);
    expect(t.missed).toBe(1);
    expect(t.pong(20120)).toBe(120);
    expect(t.missed).toBe(0);
    // pong sem ping pendente não vale
    expect(t.pong(30000)).toBeNull();
    const agg = new RegionTelemetry();
    for (const m of [40, 120, 130, 220, 400]) agg.record(m);
    expect(agg.summary()).toEqual({ '<50ms': 1, '<100ms': 0, '<150ms': 2, '<200ms': 0, '<300ms': 1, '>=300ms': 1 });
  });

  it('pong atrasado não derruba quem continua mandando mensagens; silêncio total, sim (22/12)', async () => {
    const { RttTracker, DEAD_SILENCE_MS } = await import('./knps/region.ts');
    const t = new RttTracker(0);
    // computador lento: nenhum pong por 1 min, mas a página manda o ping dela a cada 2,5 s
    for (let now = 0; now <= 60_000; now += 2500) {
      if (now % 5000 === 0) {
        expect(t.dead(now)).toBe(false);
        t.sent(now);
      }
      t.heard(now);
    }
    expect(t.missed).toBeGreaterThan(2);
    // sumiu de vez
    expect(t.dead(60_000 + DEAD_SILENCE_MS - 1)).toBe(false);
    expect(t.dead(60_000 + DEAD_SILENCE_MS)).toBe(true);
  });

  it('o lobby mostra o ping de rede de cada humano (arredondado), nunca de bot', async () => {
    const r = room();
    await r.send({ t: 'hello', protocol: PROTOCOL_VERSION, token: 'ana' });
    r.conn.rtt.sent(0);
    r.conn.rtt.pong(123);
    await r.send({ t: 'create_room', mode: 'vs_ai', countryId: 'BRA' });
    const info = r.sent.filter((m): m is Extract<ServerMessage, { t: 'room' }> => m.t === 'room').at(-1)!.room!;
    expect(info.players.find((p) => !p.isAI)!.ping).toBe(125);
    expect(info.players.filter((p) => p.isAI).every((p) => p.ping === undefined)).toBe(true);
  });
});
