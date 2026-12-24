import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameClient, mergeSnapshots } from '../net/GameClient.ts';

/** WebSocket de mentira: registra as instâncias e o que foi enviado; o teste decide quando abre e o que chega. */
class FakeWs {
  static OPEN = 1;
  static all: FakeWs[] = [];
  readyState = 0;
  sent: { t: string }[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number; reason: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {
    FakeWs.all.push(this);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data) as { t: string });
  }
  close(): void {
    this.readyState = 3;
  }
  async accept(extra: object = {}): Promise<void> {
    this.readyState = 1;
    await this.onopen?.();
    this.recv({ t: 'welcome', user: { id: 'x', name: 'x', guest: true }, serverVersion: '1', ...extra });
  }
  recv(msg: object): void {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

describe('GameClient: reconexão', () => {
  beforeEach(() => {
    FakeWs.all = [];
    vi.stubGlobal('WebSocket', FakeWs);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const connect = async () => {
    const c = new GameClient('ws://x');
    c.connect({ getToken: async () => null, guestId: 'g' });
    await FakeWs.all[0]!.accept();
    expect(c.status).toBe('connected');
    return c;
  };

  it('conexão que morre sem aviso (sem fechar) é detectada pelos pings e refeita em poucos segundos', async () => {
    const c = await connect();
    // o servidor some: nada mais chega e o navegador não dispara onclose
    await vi.advanceTimersByTimeAsync(2500 * 4);
    expect(c.status).toBe('reconnecting');
    // primeira nova tentativa sai quase na hora
    await vi.advanceTimersByTimeAsync(300);
    expect(FakeWs.all.length).toBe(2);
    await FakeWs.all[1]!.accept();
    expect(c.status).toBe('connected');
  });

  it('na reconexão, nada além do hello sai antes do welcome (o servidor tirava da conta; 22/11)', async () => {
    const c = await connect();
    FakeWs.all[0]!.onclose?.({ code: 1006, reason: '' });
    await vi.advanceTimersByTimeAsync(300);
    const ws = FakeWs.all[1]!;
    ws.readyState = 1;
    await ws.onopen?.();
    // a câmera manda a área a cada quadro: com a conexão aberta mas sem welcome, fica para depois
    expect(c.send({ t: 'view', rect: [0, 0, 10, 10] })).toBe(false);
    expect(ws.sent.map((m) => m.t)).toEqual(['hello']);
    ws.recv({ t: 'welcome', user: { id: 'x', name: 'x', guest: true }, serverVersion: '1' });
    expect(c.send({ t: 'view', rect: [0, 0, 10, 10] })).toBe(true);
  });

  it('com o servidor respondendo, os pings não derrubam a conexão', async () => {
    const c = await connect();
    const ws = FakeWs.all[0]!;
    for (let i = 0; i < 20; i++) {
      await vi.advanceTimersByTimeAsync(2500);
      ws.recv({ t: 'pong', n: 0 });
    }
    expect(c.status).toBe('connected');
    expect(FakeWs.all.length).toBe(1);
  });

  it('queda normal: as primeiras tentativas são rápidas', async () => {
    const c = await connect();
    FakeWs.all[0]!.onclose?.({ code: 1006, reason: '' });
    expect(c.status).toBe('reconnecting');
    // 250 ms ±20% (Fase 5): até 300
    await vi.advanceTimersByTimeAsync(300);
    expect(FakeWs.all.length).toBe(2);
    FakeWs.all[1]!.onclose?.({ code: 1006, reason: '' });
    await vi.advanceTimersByTimeAsync(900);
    expect(FakeWs.all.length).toBe(3);
  });

  it('conexão que não abre (rede presa) é abandonada e tentada de novo', async () => {
    const c = new GameClient('ws://x');
    c.connect({ getToken: async () => null });
    await vi.advanceTimersByTimeAsync(9000 + 300);
    expect(FakeWs.all.length).toBe(2);
  });

  it('enviar com a conexão muda devolve falso (a tela avisa) em vez de perder a mensagem', async () => {
    const c = await connect();
    await vi.advanceTimersByTimeAsync(2500 * 2);
    expect(c.send({ t: 'surrender' })).toBe(false);
    expect(c.status).toBe('reconnecting');
  });

  it('ordem que não sai fica contada no painel de conexão e a conta sobrevive à reconexão (KNPS Fase 1)', async () => {
    const c = await connect();
    const unsent = () => c.stats.summary().unsentOrders;
    expect(c.send({ t: 'cmd', cmd: { type: 'stop', unitIds: [1] } })).toBe(true);
    expect(unsent()).toBe(0);
    FakeWs.all[0]!.onclose?.({ code: 1006, reason: '' });
    expect(c.status).toBe('reconnecting');
    expect(c.send({ t: 'cmd', cmd: { type: 'stop', unitIds: [1] } })).toBe(false);
    expect(c.send({ t: 'national', cmd: { type: 'set_research', techId: null } })).toBe(false);
    // a pilotagem do drone (10/s) e mensagens que não são ordem não contam
    expect(c.send({ t: 'cmd', cmd: { type: 'drone_steer', droneId: 1, turn: 0, climb: 0, throttle: 1 } })).toBe(false);
    expect(c.send({ t: 'view', rect: [0, 0, 1, 1] })).toBe(false);
    expect(unsent()).toBe(2);
    await vi.advanceTimersByTimeAsync(300);
    await FakeWs.all[1]!.accept();
    expect(c.status).toBe('connected');
    expect(unsent()).toBe(2);
  });
});

describe('GameClient: relato das quedas (KAP, 24/12)', () => {
  beforeEach(() => {
    FakeWs.all = [];
    vi.stubGlobal('WebSocket', FakeWs);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const open = async () => {
    const c = new GameClient('ws://x');
    const drops: Record<string, unknown>[] = [];
    c.onDrop((d) => drops.push({ ...d }));
    c.connect({ getToken: async () => null, guestId: 'g' });
    await FakeWs.all[0]!.accept();
    return { c, drops };
  };

  it('conta na volta o código, o tempo de conexão e o tempo fora, sem o relógio interno', async () => {
    const { drops } = await open();
    expect(drops).toEqual([]);
    for (let i = 0; i < 8; i++) {
      await vi.advanceTimersByTimeAsync(2500);
      FakeWs.all[0]!.recv({ t: 'pong', n: 0 });
    }
    FakeWs.all[0]!.onclose?.({ code: 1012, reason: '' });
    await vi.advanceTimersByTimeAsync(300);
    await FakeWs.all[1]!.accept();
    expect(drops).toHaveLength(1);
    expect(drops[0]).toMatchObject({ ev: 'drop', how: 'close', code: 1012, age: 20 });
    expect(drops[0]!.off).toBeGreaterThan(0);
    expect(drops[0]!.off).toBeLessThan(400);
    expect(drops[0]).not.toHaveProperty('at');
  });

  it('servidor mudo vira queda por silêncio; sair de propósito não conta', async () => {
    const { c, drops } = await open();
    await vi.advanceTimersByTimeAsync(60_000);
    await FakeWs.all.at(-1)!.accept();
    expect(drops).toHaveLength(1);
    expect(drops[0]).toMatchObject({ how: 'silence' });
    c.disconnect();
    await vi.advanceTimersByTimeAsync(5000);
    expect(drops).toHaveLength(1);
  });

  it('avisa o que o jogador mandou (trilha dos passos)', async () => {
    const { c } = await open();
    const sent: string[] = [];
    const off = c.onSend((m) => sent.push(m.t));
    c.send({ t: 'surrender' });
    off();
    c.send({ t: 'surrender' });
    expect(sent).toEqual(['surrender']);
  });
});

describe('GameClient: compressão pelo servidor e snapshots delta (15/11)', () => {
  beforeEach(() => {
    FakeWs.all = [];
    vi.stubGlobal('WebSocket', FakeWs);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sem compressão no WebSocket pede inflate; binário e texto chegam na ordem e o delta vira snapshot inteiro', async () => {
    const { SnapshotDeltaEncoder } = await import('../../shared/net/delta.ts');
    const c = new GameClient('ws://x');
    const got: { t: string; s?: { tick: number; units: { id: number; x: number }[] } }[] = [];
    c.on((m) => got.push(m as never));
    c.connect({ getToken: async () => null, guestId: 'g' });
    const ws = FakeWs.all[0]!;
    await ws.accept();
    expect(ws.sent[0]).toMatchObject({ t: 'hello', inflate: true });
    const enc = new SnapshotDeltaEncoder();
    const snap = (tick: number) => ({ t: 'snapshot', paused: false, speed: 1, pausedBy: null, s: enc.encode({ tick, units: [{ id: 1, x: tick }], buildings: [], players: [], events: [], territoryVersion: 1 } as never) });
    // o mesmo deflate-raw que o servidor usa, feito aqui pela API do navegador
    const bin = (o: object) => new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
    const [b1, b2] = [await bin(snap(1)), await bin(snap(2))];
    (ws.onmessage as unknown as (ev: { data: ArrayBuffer }) => void)({ data: b1 });
    (ws.onmessage as unknown as (ev: { data: ArrayBuffer }) => void)({ data: b2 });
    ws.recv({ t: 'chat', from: 'a', text: 'depois' });
    await vi.waitFor(() => expect(got.filter((m) => m.t !== 'welcome').length).toBe(3));
    const seq = got.filter((m) => m.t !== 'welcome');
    expect(seq.map((m) => m.t)).toEqual(['snapshot', 'snapshot', 'chat']);
    expect(seq[1]!.s!.units[0]!.x).toBe(2);
  });
});

describe('GameClient: token na reconexão (20/11)', () => {
  beforeEach(() => {
    FakeWs.all = [];
    vi.stubGlobal('WebSocket', FakeWs);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('pede o token de novo a cada conexão e, se a renovação falhar, tenta outra vez em vez de entrar sem token', async () => {
    const tokens = ['t1', new Error('rede'), 't2'];
    const c = new GameClient('ws://x');
    c.connect({
      getToken: async () => {
        const t = tokens.shift()!;
        if (t instanceof Error) throw t;
        return t;
      },
    });
    await FakeWs.all[0]!.accept();
    expect(FakeWs.all[0]!.sent[0]).toMatchObject({ t: 'hello', token: 't1' });
    // a conexão cai; na volta a renovação do token falha: nada de hello sem token
    FakeWs.all[0]!.onclose?.({ code: 1006, reason: '' });
    await vi.advanceTimersByTimeAsync(300);
    FakeWs.all[1]!.readyState = 1;
    await FakeWs.all[1]!.onopen?.();
    expect(FakeWs.all[1]!.sent).toEqual([]);
    expect(c.status).toBe('reconnecting');
    // na tentativa seguinte o token renovado chega
    await vi.advanceTimersByTimeAsync(1000);
    await FakeWs.all[2]!.accept();
    expect(FakeWs.all[2]!.sent[0]).toMatchObject({ t: 'hello', token: 't2' });
    expect(c.status).toBe('connected');
  });

  it('servidor sem conseguir validar a sessão (1013) não é fatal: reconecta', async () => {
    const c = new GameClient('ws://x');
    c.connect({ getToken: async () => 'tok' });
    await FakeWs.all[0]!.accept();
    FakeWs.all[0]!.onclose?.({ code: 1013, reason: 'auth unavailable' });
    expect(c.status).toBe('reconnecting');
    await vi.advanceTimersByTimeAsync(300);
    expect(FakeWs.all.length).toBe(2);
  });
});

describe('GameClient: formato binário e retomada (21/11)', () => {
  beforeEach(() => {
    FakeWs.all = [];
    vi.stubGlobal('WebSocket', FakeWs);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('pede binário no hello, lê o quadro binário e, na volta, pede a diferença desde o ponto de retomada', async () => {
    const { SnapshotDeltaEncoder } = await import('../../shared/net/delta.ts');
    const { encodeSnapshotFrame } = await import('../../shared/net/wire.ts');
    const c = new GameClient('ws://x');
    c.resumeKey = () => '777';
    const got: { t: string; s?: { tick: number; units: { id: number; x: number }[] } }[] = [];
    c.on((m) => got.push(m as never));
    c.connect({ getToken: async () => 'tok' });
    const ws = FakeWs.all[0]!;
    // compressão pelo WebSocket: o binário chega como está (sem a compressão pelo servidor)
    (ws as unknown as { extensions: string }).extensions = 'permessage-deflate';
    await ws.accept();
    expect(ws.sent[0]).toMatchObject({ t: 'hello', bin: true });
    expect(ws.sent[0]).not.toHaveProperty('resume');
    const enc = new SnapshotDeltaEncoder();
    const units = (tick: number) => Array.from({ length: 12 }, (_, i) => ({ id: i + 1, x: tick + i / 100, y: 1, facing: 0, hp: 10, type: 'tank' }));
    const msg = (tick: number) => ({ t: 'snapshot', paused: false, speed: 1, pausedBy: null, s: enc.encode({ tick, units: units(tick), buildings: [], players: [], events: [], territoryVersion: 1 } as never) });
    ws.recv(msg(20));
    const frame = encodeSnapshotFrame(msg(22) as never)!;
    expect(frame).not.toBeNull();
    (ws.onmessage as unknown as (ev: { data: ArrayBuffer }) => void)({ data: frame.slice().buffer });
    await vi.waitFor(() => expect(got.filter((m) => m.t === 'snapshot')).toHaveLength(2));
    const last = got.filter((m) => m.t === 'snapshot').at(-1)!;
    expect(last.s!.tick).toBe(22);
    expect(last.s!.units[3]!.x).toBe(22.03);
    // queda: na volta, o hello leva o último ponto de retomada (tick 20) e a partida dele
    ws.onclose?.({ code: 1006, reason: '' });
    await vi.advanceTimersByTimeAsync(300);
    await FakeWs.all[1]!.accept();
    expect(FakeWs.all[1]!.sent[0]).toMatchObject({ t: 'hello', bin: true, resume: { tick: 20, key: '777' } });
  });

  it('com a compressão pelo servidor, o quadro binário chega comprimido e é lido igual', async () => {
    vi.useRealTimers();
    const { SnapshotDeltaEncoder } = await import('../../shared/net/delta.ts');
    const { encodeSnapshotFrame } = await import('../../shared/net/wire.ts');
    const c = new GameClient('ws://x');
    const got: { t: string; s?: { tick: number; units: { x: number }[] } }[] = [];
    c.on((m) => got.push(m as never));
    c.connect({ getToken: async () => 'tok' });
    const ws = FakeWs.all[0]!;
    await ws.accept();
    expect(ws.sent[0]).toMatchObject({ t: 'hello', inflate: true, bin: true });
    const enc = new SnapshotDeltaEncoder();
    const units = (tick: number) => Array.from({ length: 10 }, (_, i) => ({ id: i + 1, x: tick + i, y: 2, type: 'tank' }));
    const msg = (tick: number) => ({ t: 'snapshot', paused: false, speed: 1, pausedBy: null, s: enc.encode({ tick, units: units(tick), buildings: [], events: [], territoryVersion: 1 } as never) });
    ws.recv(msg(1));
    const frame = encodeSnapshotFrame(msg(2) as never)!;
    const deflated = await new Response(new Blob([frame.slice()]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
    (ws.onmessage as unknown as (ev: { data: ArrayBuffer }) => void)({ data: deflated });
    ws.recv({ t: 'chat', from: 'a', text: 'depois' });
    await vi.waitFor(() => expect(got.filter((m) => m.t !== 'welcome')).toHaveLength(3));
    const seq = got.filter((m) => m.t !== 'welcome');
    expect(seq.map((m) => m.t)).toEqual(['snapshot', 'snapshot', 'chat']);
    expect(seq[1]!.s!.units[5]!.x).toBe(7);
  });
});

describe('GameClient: ordens numeradas e reenvio na volta (KNPS Fase 3)', () => {
  beforeEach(() => {
    FakeWs.all = [];
    vi.stubGlobal('WebSocket', FakeWs);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  type Sent = { t: string; seq?: number; cmd?: { x?: number } };
  const move = (x: number) => ({ t: 'cmd' as const, cmd: { type: 'move' as const, unitIds: [1], x, y: 0 } });
  const orders = (ws: FakeWs) => (ws.sent as Sent[]).filter((m) => m.t === 'cmd').map((m) => [m.seq, m.cmd!.x]);
  /** Conecta a um servidor que numera as ordens; `seen`: o que ele diz já ter recebido. */
  const connect = async (seen = 0) => {
    const c = new GameClient('ws://x');
    c.now = () => Date.now();
    const lost: number[] = [];
    c.onOrdersLost((n) => lost.push(n));
    c.connect({ getToken: async () => null, guestId: 'g' });
    await FakeWs.all[0]!.accept({ orderSeq: true });
    FakeWs.all[0]!.recv({ t: 'orders_seen', seq: seen });
    return { c, lost };
  };
  const reconnect = async (i: number, seen: number) => {
    await vi.advanceTimersByTimeAsync(300);
    await FakeWs.all[i]!.accept({ orderSeq: true });
    FakeWs.all[i]!.recv({ t: 'orders_seen', seq: seen });
  };

  it('numera as ordens (não a pilotagem do drone nem a batalha local)', async () => {
    const { c } = await connect();
    c.send(move(1));
    c.send({ t: 'cmd', cmd: { type: 'drone_steer', droneId: 1, turn: 0, climb: 0, throttle: 1 } });
    c.send({ t: 'cmd', cmd: { type: 'stop', unitIds: [1] }, scope: 'battle' });
    c.send({ t: 'national', cmd: { type: 'set_research', techId: null } });
    expect((FakeWs.all[0]!.sent as Sent[]).filter((m) => m.t === 'cmd' || m.t === 'national').map((m) => m.seq)).toEqual([1, undefined, undefined, 2]);
  });

  it('queda: as ordens que não chegaram saem de novo, na ordem, antes das novas; as que chegaram não', async () => {
    const { c, lost } = await connect();
    c.send(move(1));
    c.send(move(2)); // entregue ao socket, mas ele já estava morto
    FakeWs.all[0]!.onclose?.({ code: 1006, reason: '' });
    c.send(move(3)); // dada durante a queda
    await reconnect(1, 1); // o servidor tinha recebido só a 1
    c.send(move(4));
    expect(orders(FakeWs.all[1]!)).toEqual([
      [2, 2],
      [3, 3],
      [4, 4],
    ]);
    expect(lost).toEqual([]);
    expect(c.stats.summary().unsentOrders).toBe(0);
  });

  it('ordem velha demais para reenviar vira aviso e entra na conta de não enviadas', async () => {
    const { c, lost } = await connect();
    FakeWs.all[0]!.onclose?.({ code: 1006, reason: '' });
    c.send(move(1));
    await vi.advanceTimersByTimeAsync(11_000);
    c.send(move(2));
    const i = FakeWs.all.length - 1;
    await FakeWs.all[i]!.accept({ orderSeq: true });
    FakeWs.all[i]!.recv({ t: 'orders_seen', seq: 0 });
    expect(orders(FakeWs.all[i]!)).toEqual([[2, 2]]);
    expect(lost).toEqual([1]);
    expect(c.stats.summary().unsentOrders).toBe(1);
  });

  it('página recarregada: segue a numeração do servidor (senão as ordens novas seriam ignoradas lá)', async () => {
    const { c } = await connect(57);
    c.send(move(1));
    expect(orders(FakeWs.all[0]!)).toEqual([[58, 1]]);
  });

  it('ordem dada antes do orders_seen espera e ganha número novo se o servidor já passou dele', async () => {
    const c = new GameClient('ws://x');
    c.now = () => Date.now();
    c.connect({ getToken: async () => null, guestId: 'g' });
    await FakeWs.all[0]!.accept({ orderSeq: true });
    c.send(move(1));
    expect(orders(FakeWs.all[0]!)).toEqual([]);
    FakeWs.all[0]!.recv({ t: 'orders_seen', seq: 9 });
    expect(orders(FakeWs.all[0]!)).toEqual([[10, 1]]);
  });

  it('sem orders_seen em 5 s, reenvia o que está no prazo com o mesmo número (o servidor ignora repetidas)', async () => {
    const c = new GameClient('ws://x');
    c.now = () => Date.now();
    c.connect({ getToken: async () => null, guestId: 'g' });
    await FakeWs.all[0]!.accept({ orderSeq: true });
    c.send(move(1));
    await vi.advanceTimersByTimeAsync(5000);
    expect(orders(FakeWs.all[0]!)).toEqual([[1, 1]]);
  });

  it('servidor antigo (sem orderSeq): ordens sem número, como antes', async () => {
    const c = new GameClient('ws://x');
    c.connect({ getToken: async () => null, guestId: 'g' });
    await FakeWs.all[0]!.accept();
    c.send(move(1));
    expect(orders(FakeWs.all[0]!)).toEqual([[undefined, 1]]);
  });

  it('fora de sala na volta (a partida acabou na queda): as guardadas são descartadas sem aviso', async () => {
    const { c, lost } = await connect();
    FakeWs.all[0]!.onclose?.({ code: 1006, reason: '' });
    c.send(move(1));
    await vi.advanceTimersByTimeAsync(300);
    await FakeWs.all[1]!.accept({ orderSeq: true });
    FakeWs.all[1]!.recv({ t: 'room', room: null });
    expect(orders(FakeWs.all[1]!)).toEqual([]);
    expect(lost).toEqual([]);
  });
});

describe('GameClient: espera antes de reconectar (KNPS Fase 5)', () => {
  beforeEach(() => {
    FakeWs.all = [];
    vi.stubGlobal('WebSocket', FakeWs);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('varia ±20% para os navegadores não voltarem todos juntos depois de um reinício do servidor', async () => {
    for (const [r, wait, opened] of [
      [0, 199, false],
      [0, 201, true],
      [0.99, 290, false],
      [0.99, 300, true],
    ] as const) {
      FakeWs.all = [];
      vi.spyOn(Math, 'random').mockReturnValue(r);
      const c = new GameClient('ws://x');
      c.connect({ getToken: async () => null, guestId: 'g' });
      await FakeWs.all[0]!.accept();
      FakeWs.all[0]!.onclose?.({ code: 1012, reason: '' });
      await vi.advanceTimersByTimeAsync(wait);
      expect(FakeWs.all.length > 1).toBe(opened);
      c.disconnect();
    }
  });
});

describe('GameClient: computador lento não derruba a própria conexão (22/12)', () => {
  let frames: (() => void)[] = [];
  beforeEach(() => {
    FakeWs.all = [];
    frames = [];
    vi.stubGlobal('WebSocket', FakeWs);
    vi.stubGlobal('requestAnimationFrame', (fn: () => void) => frames.push(fn));
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const frame = () => frames.splice(0).forEach((f) => f());
  type Snap = { t: string; s: { tick: number; events: number[]; territory?: string; roads?: number[] } };
  const connect = async () => {
    const c = new GameClient('ws://x');
    const got: Snap[] = [];
    c.on((m) => got.push(m as never));
    c.connect({ getToken: async () => null, guestId: 'g' });
    await FakeWs.all[0]!.accept();
    got.length = 0;
    return { c, got, ws: FakeWs.all[0]! };
  };
  const snap = (tick: number, extra: object = {}) => ({ t: 'snapshot', paused: false, speed: 1, pausedBy: null, s: { tick, units: [], buildings: [], players: [], events: [tick], territoryVersion: 1, ...extra } });

  it('vários snapshots no mesmo quadro viram um, sem perder eventos nem território; fluido, cada um sai na hora', async () => {
    const { got, ws } = await connect();
    for (const t of [2, 4, 6]) {
      ws.recv(snap(t));
      expect(got.at(-1)!.s.tick).toBe(t);
      frame();
    }
    got.length = 0;
    ws.recv(snap(8));
    ws.recv(snap(10, { territory: 'T', roads: [1] }));
    ws.recv(snap(12));
    ws.recv(snap(14));
    expect(got.map((m) => m.s.tick)).toEqual([8]);
    frame();
    expect(got.map((m) => m.s.tick)).toEqual([8, 14]);
    expect(got[1]!.s).toMatchObject({ events: [10, 12, 14], territory: 'T', roads: [1] });
    // outra mensagem não passa na frente do snapshot guardado
    ws.recv(snap(16));
    ws.recv({ t: 'chat', from: 'a', text: 'oi' });
    expect(got.slice(2).map((m) => m.t)).toEqual(['snapshot', 'chat']);
    // sem quadro (página travada), sai pelo tempo
    ws.recv(snap(18));
    await vi.advanceTimersByTimeAsync(1000);
    expect(got.at(-1)!.s.tick).toBe(18);
  });

  it('estradas mais novas valem; território do primeiro continua', () => {
    const m = mergeSnapshots(snap(1, { territory: 'A', roads: [1], highways: [9] }) as never, snap(2, { roads: [1, 2] }) as never) as unknown as Snap;
    expect(m.s).toMatchObject({ tick: 2, territory: 'A', roads: [1, 2], events: [1, 2] });
    expect(m.s).not.toHaveProperty('highways');
  });

  it('mensagem que chegou mas ainda não foi lida já conta como sinal de vida', async () => {
    const { c, ws } = await connect();
    // binário que nunca termina de ser lido
    (c as unknown as { wire: { decode: () => Promise<never> } }).wire.decode = () => new Promise<never>(() => {});
    for (let i = 0; i < 8; i++) {
      (ws.onmessage as unknown as (ev: { data: ArrayBuffer }) => void)({ data: new ArrayBuffer(8) });
      await vi.advanceTimersByTimeAsync(2500);
    }
    expect(c.status).toBe('connected');
  });

  it('página travada ganha uma volta de tolerância, mas conexão morta continua sendo percebida', async () => {
    const { c } = await connect();
    let now = 0;
    c.now = () => now;
    const tick = async (ms: number) => {
      now += ms;
      await vi.advanceTimersByTimeAsync(2500);
    };
    await tick(0);
    await tick(2500);
    await tick(2500);
    await tick(9000); // travou 9 s: não conclui nada ainda
    expect(c.status).toBe('connected');
    await tick(9000); // de novo travada e nada chegou: aí é queda
    expect(c.status).toBe('reconnecting');
  });
});
