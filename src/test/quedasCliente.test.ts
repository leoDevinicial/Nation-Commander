import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameClient, canInflate } from '../net/GameClient.ts';
import { pickServer } from '../net/failover.ts';
import { WorkerDecoder } from '../net/wireDecode.ts';
import { reloadForUpdate } from '../lib/freshPage.ts';
import { fitRecord } from '../net/localMode.ts';

/** Investigação das quedas de 24/12, lado do navegador (`docs/QUEDAS_E_RECONEXAO.md`). */
class FakeWs {
  static OPEN = 1;
  static all: FakeWs[] = [];
  static get last(): FakeWs {
    return FakeWs.all.at(-1)!;
  }
  readyState = 0;
  extensions = 'permessage-deflate';
  sent: Record<string, unknown>[] = [];
  onopen: (() => unknown) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: { code: number; reason: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {
    FakeWs.all.push(this);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close(): void {
    this.readyState = 3;
  }
  async accept(): Promise<void> {
    this.readyState = 1;
    await this.onopen?.();
    this.recv({ t: 'welcome', user: { id: 'x', name: 'x', guest: false }, serverVersion: '1', orderSeq: true });
  }
  recv(msg: object): void {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  drop(code = 1006): void {
    this.readyState = 3;
    this.onclose?.({ code, reason: '' });
  }
}

describe('troca de servidor: só com prova de que o atual caiu', () => {
  const RL = 'wss://principal/ws';
  const RN = 'wss://reserva/ws';
  const pick = (up: string[], o: Partial<Parameters<typeof pickServer>[0]> = {}) =>
    pickServer({ current: RL, candidates: [RL, RN], online: true, lastClose: 1006, alive: async (u) => up.includes(u), ...o });

  it('a rede do jogador caiu (nenhum responde, ou o navegador sabe que está offline): insiste no mesmo', async () => {
    expect(await pick([])).toBeNull();
    expect(await pick([RL, RN], { online: false })).toBeNull();
  });
  it('o atual responde: insiste nele (a partida está lá)', async () => {
    expect(await pick([RL, RN])).toBeNull();
    expect(await pick([RL])).toBeNull();
  });
  it('só o atual caiu: passa para o outro, nos dois sentidos', async () => {
    expect(await pick([RN])).toBe(RN);
    expect(await pick([RL], { current: RN })).toBe(RL);
  });
  it('a partida está viva no outro (4010): vai para lá mesmo com este respondendo', async () => {
    expect(await pick([RL, RN], { current: RN, lastClose: 4010 })).toBe(RL);
  });
  it('conta aberta em outra aba ou sessão recusada: trocar de servidor não resolve', async () => {
    expect(await pick([RN], { lastClose: 4001 })).toBeNull();
    expect(await pick([RN], { lastClose: 4003 })).toBeNull();
  });
});

describe('GameClient: quedas de 24/12', () => {
  beforeEach(() => {
    FakeWs.all = [];
    vi.stubGlobal('WebSocket', FakeWs);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const connect = async (getToken: (renew?: boolean) => Promise<string | null> = async () => 't', url = 'ws://x') => {
    const c = new GameClient(url);
    c.connect({ getToken });
    await FakeWs.last.accept();
    return c;
  };

  it('token recusado pede um novo e volta, sem sair da conta; recusado de novo, avisa', async () => {
    const asked: (boolean | undefined)[] = [];
    const c = await connect(async (renew) => (asked.push(renew), renew ? 'novo' : 'velho'));
    const errors: string[] = [];
    c.on((m) => m.t === 'error' && errors.push(m.code));
    FakeWs.last.drop();
    await vi.advanceTimersByTimeAsync(400);
    const refuse = async () => {
      FakeWs.last.readyState = 1;
      await FakeWs.last.onopen?.();
      FakeWs.last.recv({ t: 'error', code: 'auth', message: 'Sessão inválida' });
      FakeWs.last.drop(4003);
    };
    await refuse();
    expect(errors).toEqual([]);
    expect(c.status).toBe('reconnecting');
    await vi.advanceTimersByTimeAsync(1000);
    await FakeWs.last.accept();
    expect(c.status).toBe('connected');
    expect(asked).toEqual([false, false, true]);
    // com o token novo também recusado, a conta não vale mais
    FakeWs.last.drop();
    await vi.advanceTimersByTimeAsync(400);
    await refuse();
    await vi.advanceTimersByTimeAsync(1000);
    await refuse();
    expect(errors).toEqual(['auth']);
    expect(c.status).toBe('failed');
  });

  it('na partida não desiste nunca; fora dela mostra "sem conexão" e segue tentando', async () => {
    const c = await connect();
    c.resumeKey = () => '7';
    FakeWs.last.drop();
    for (let i = 0; i < 60; i++) {
      await vi.advanceTimersByTimeAsync(13_000);
      if (FakeWs.last.readyState === 0) FakeWs.last.drop();
      expect(c.status).toBe('reconnecting');
    }
    await vi.advanceTimersByTimeAsync(13_000);
    await FakeWs.last.accept();
    expect(c.status).toBe('connected');

    c.resumeKey = () => null;
    FakeWs.last.drop();
    for (let i = 0; i < 25; i++) {
      await vi.advanceTimersByTimeAsync(13_000);
      if (FakeWs.last.readyState === 0) FakeWs.last.drop();
    }
    expect(c.status).toBe('failed');
    const n = FakeWs.all.length;
    for (let i = 0; i < 62 && FakeWs.all.length === n; i++) await vi.advanceTimersByTimeAsync(1000);
    expect(FakeWs.all.length).toBeGreaterThan(n);
    expect(c.status).toBe('failed');
    await FakeWs.last.accept();
    expect(c.status).toBe('connected');
  });

  it('partida no aparelho: o computador lento não vira queda de rede', async () => {
    // o "WebSocket" local é um Web Worker; aqui basta o cliente não derrubar por falta de resposta
    vi.stubGlobal('Worker', class {
      postMessage() {}
      addEventListener() {}
    });
    const target = { addEventListener() {}, visibilityState: 'visible', hidden: false };
    vi.stubGlobal('document', target);
    vi.stubGlobal('window', target);
    const c = new GameClient('local:');
    c.connect({ getToken: async () => null });
    await vi.advanceTimersByTimeAsync(5);
    const inner = c as unknown as { ws: { onmessage: (e: { data: string }) => void } };
    inner.ws.onmessage({ data: JSON.stringify({ t: 'welcome', user: { id: 'x', name: 'x', guest: true }, serverVersion: '1' }) });
    expect(c.status).toBe('connected');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(c.status).toBe('connected');
    expect(c.send({ t: 'cmd', cmd: { type: 'stop', unitIds: [1] } })).toBe(true);
  });

  it('mensagem que não dá para ler no meio da partida refaz a conexão em vez de seguir com a cena errada', async () => {
    const c = await connect();
    FakeWs.last.recv({ t: 'snapshot', s: { tick: 1, units: [], buildings: [], players: [], events: [] }, paused: false, speed: 1, pausedBy: null });
    const ws = FakeWs.last;
    ws.onmessage?.({ data: new Uint8Array([1, 2, 3]).buffer });
    await vi.advanceTimersByTimeAsync(0);
    expect(c.status).toBe('reconnecting');
    // uma vez a cada meio minuto: navegador que nunca lê aquilo não fica num laço de quedas
    await vi.advanceTimersByTimeAsync(400);
    await FakeWs.last.accept();
    FakeWs.last.recv({ t: 'snapshot', s: { tick: 2, units: [], buildings: [], players: [], events: [] }, paused: false, speed: 1, pausedBy: null });
    FakeWs.last.onmessage?.({ data: new Uint8Array([1, 2, 3]).buffer });
    await vi.advanceTimersByTimeAsync(0);
    expect(c.status).toBe('connected');
  });

  it('erro num ouvinte não impede os outros de receber', async () => {
    const c = await connect();
    const report = vi.fn();
    vi.stubGlobal('reportError', report);
    const got: string[] = [];
    c.on(() => {
      throw new Error('tela');
    });
    c.on((m) => got.push(m.t));
    FakeWs.last.recv({ t: 'room', room: null });
    expect(got).toEqual(['room']);
    expect(report).toHaveBeenCalledOnce();
  });

  it('rede lenta: cada tentativa seguida espera mais para abrir', async () => {
    const c = new GameClient('ws://x');
    c.connect({ getToken: async () => 't' });
    await vi.advanceTimersByTimeAsync(9000);
    expect(c.status).toBe('reconnecting');
    // 2ª tentativa (9 s), 3ª (12 s), 4ª (15 s)
    for (let i = 0; i < 2; i++) await vi.advanceTimersByTimeAsync(12_500);
    const ws = FakeWs.last;
    await vi.advanceTimersByTimeAsync(9500);
    if (FakeWs.last === ws) await ws.accept();
    else await FakeWs.last.accept();
    expect(c.status).toBe('connected');
  });
});

describe('leitura das mensagens num worker', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('worker que parou calado (celular): passa a ler na página, sem perder nem trocar a ordem', async () => {
    const w = { postMessage: vi.fn(), terminate: vi.fn(), onmessage: null as ((e: MessageEvent) => void) | null, onerror: null };
    const d = new WorkerDecoder(w);
    const enc = (o: object) => new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
    const a = d.decode(enc({ t: 'pong', n: 1 }), false);
    const b = d.decode(enc({ t: 'pong', n: 2 }), false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await a).toEqual({ t: 'pong', n: 1 });
    expect(await b).toEqual({ t: 'pong', n: 2 });
    expect(d.where).toBe('página');
    expect(w.terminate).toHaveBeenCalled();
  });

  it('worker respondendo continua no worker', async () => {
    const w = {
      postMessage: (m: { id: number }) => setTimeout(() => w.onmessage?.({ data: { id: m.id, msg: { t: 'pong', n: m.id } } } as MessageEvent), 50),
      terminate: vi.fn(),
      onmessage: null as ((e: MessageEvent) => void) | null,
      onerror: null,
    };
    const d = new WorkerDecoder(w);
    for (let i = 0; i < 100; i++) {
      const p = d.decode(new ArrayBuffer(4), false);
      await vi.advanceTimersByTimeAsync(100);
      await p;
    }
    expect(d.where).toBe('worker');
  });
});

describe('página velha e resultados guardados', () => {
  it('recarrega uma vez por motivo, sem laço', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    const reload = vi.fn();
    expect(reloadForUpdate('protocolo', 1000, reload)).toBe(true);
    expect(reloadForUpdate('protocolo', 60_000, reload)).toBe(false);
    expect(reloadForUpdate('arquivo', 60_000, reload)).toBe(true);
    expect(reloadForUpdate('protocolo', 1000 + 11 * 60_000, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(3);
    vi.unstubAllGlobals();
  });

  it('o resultado da partida local cabe no limite contando os acentos em bytes', () => {
    const rec = { report: { samples: Array.from({ length: 900 }, (_, i) => ({ t: i, n: 'ação é ção ããã' })) } };
    const bytes = new TextEncoder().encode(JSON.stringify(fitRecord(rec))).length;
    expect(bytes).toBeLessThanOrEqual(14_000);
    expect(bytes).toBeGreaterThan(3000);
  });

  it('navegador com DecompressionStream sem o formato cru não pede compressão', async () => {
    vi.resetModules();
    vi.stubGlobal('DecompressionStream', class {
      constructor(f: string) {
        if (f === 'deflate-raw') throw new TypeError('Unsupported');
      }
    });
    const m = await import('../net/GameClient.ts');
    expect(m.canInflate()).toBe(false);
    vi.unstubAllGlobals();
    expect(typeof canInflate()).toBe('boolean');
  });
});
