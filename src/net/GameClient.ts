import type { DropDetail, DropHow } from '../../shared/kap/telemetry.ts';
import type { ClientMessage, ServerMessage } from '../../shared/protocol.ts';
import { PROTOCOL_VERSION } from '../../shared/version.ts';
import { NetStats } from './netStats.ts';
import { createWireDecoder, decodeData, type WireDecoder } from './wireDecode.ts';
import { NationalDecoder } from '../../shared/net/patch.ts';
import { SnapshotDeltaDecoder, type SnapshotDelta } from '../../shared/net/delta.ts';
import type { Snapshot } from '../../shared/sim/snapshot.ts';
import { LOCAL_URL, LocalSocket } from './localSocket.ts';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed';

export interface Credentials {
  /**
   * Retorna o access token atual do Supabase (renovado automaticamente) ou null para convidado. `renew`: o servidor
   * recusou o último; pede um novo.
   */
  getToken: (renew?: boolean) => Promise<string | null>;
  guestId?: string;
  guestName?: string;
}

type Listener = (msg: ServerMessage) => void;
type StatusListener = (status: ConnectionStatus, detail?: string) => void;

/** Conta aberta em outra aba ou aparelho: só volta se o jogador pedir (senão as duas se derrubariam sem parar). */
export const REPLACED_CLOSE = 4001;
/** Sessão recusada: com o token renovado também recusado, sai da conta. */
export const AUTH_CLOSE = 4003;
/** Versão do protocolo diferente (site e servidor atualizando em momentos diferentes). */
export const PROTOCOL_CLOSE = 4000;
/** A partida do jogador está viva no outro servidor (24/12, `RoomManager`). */
export const ELSEWHERE_CLOSE = 4010;
/** Códigos de fechamento que não devem provocar reconexão automática. */
const FATAL_CLOSE = new Set([REPLACED_CLOSE, AUTH_CLOSE]);
/** Servidor reiniciando (atualização): a partida é gravada e retomada quando a conexão volta. */
const RESTART_CLOSE = 1012;
export const RESTART_DETAIL = 'Servidor atualizando: a partida será retomada';
/**
 * Espera antes de cada nova tentativa (ms): as primeiras são quase imediatas (queda curta de rede no meio da partida
 * volta em menos de 1 s); depois espaça. Somadas, ~2 min 20 s: cobrem um servidor que acorda devagar.
 */
const RETRY_DELAYS = [250, 750, 1500, 2500, 4000, 6000, 8000, 10_000];
const MAX_ATTEMPTS = 18;
/** Fora de partida, depois de `MAX_ATTEMPTS` a tela diz "sem conexão", mas segue tentando a cada tanto (ms; 24/12). */
const IDLE_RETRY_MS = 30_000;
/** Ping de vida (ms): o servidor responde na hora; na partida os snapshots já chegam 10 por segundo. */
const PING_MS = 2500;
/**
 * Pings seguidos sem nenhuma mensagem de volta: a conexão morreu sem o navegador avisar (Wi-Fi trocou, celular dormiu,
 * proxy cortou). Conta pings, e não tempo, porque o navegador atrasa os relógios da aba em segundo plano.
 */
const DEAD_AFTER_PINGS = 3;
/**
 * Na partida (snapshots chegando 10 por segundo), 2 pings seguidos sem nenhuma mensagem de volta já são queda (13/12):
 * com 3, a conexão que morre calada levava ~9 s para ser percebida (medido de ponta a ponta), e as ordens dadas nesse
 * tempo passavam do prazo de reenvio.
 */
const DEAD_AFTER_PINGS_IN_MATCH = 2;
/** Ao voltar para a aba (ou a rede voltar): silêncio total por este tempo (ms) depois do ping é conexão morta. */
const PROBE_MS = 5000;
/** O mesmo, com a conexão já muda há `STALE_MS` (celular que dormiu, troca de rede): quase certo que morreu (24/12). */
const PROBE_STALE_MS = 1500;
const STALE_MS = 8000;
/**
 * Intervalo do ping atrasado mais que isto (ms): quem parou foi a página (computador fraco, aba suspensa), não a rede. O
 * que chegou nesse meio-tempo ainda está na fila do navegador: dá mais uma volta antes de concluir que caiu (22/12).
 */
const STALL_MS = 1500;
/** Snapshot guardado para o próximo quadro sai no máximo depois disso (ms), mesmo sem quadro. */
const HELD_MAX_MS = 1000;
/** Eventos somados num snapshot guardado (como o teto do servidor em `carryEvents`). */
const HELD_EVENTS_MAX = 4000;
/** Mensagens que só o servidor remoto atende (o servidor local da partida contra a IA não tem rede nem banco). */
const REMOTE_ONLY = new Set<ClientMessage['t']>(['feedback', 'client_diag', 'community_join', 'community_leave', 'community_say', 'community_report', 'community_mod', 'list_rooms', 'join_room', 'local_match']);
/** Tentativas até a primeira conexão da página que já contam como dificuldade para entrar (KAP). */
const HARD_OPENING_TRIES = 3;
/** Abrir a conexão e receber o `welcome` não pode passar disso (ms). */
const OPEN_TIMEOUT_MS = 9000;
/** Cada tentativa seguida ganha mais tempo (rede lenta que nunca abria nos 9 s), até este teto (ms; 24/12). */
const OPEN_TIMEOUT_MAX_MS = 18_000;
/** Partida no aparelho: o "servidor" é um Web Worker que pode demorar a carregar e a abrir a partida guardada (ms). */
const LOCAL_OPEN_TIMEOUT_MS = 40_000;
/** Mensagem que não deu para ler refaz a conexão (a diferença seguinte cairia sobre uma base errada), no máximo a cada (ms). */
const UNREADABLE_EVERY_MS = 30_000;
/**
 * KNPS Fase 3 (13/12): ordens dadas há até este tempo (ms) são reenviadas na volta de uma queda; as mais velhas viram
 * aviso. Cobre a conexão que morre sem avisar: na partida, o navegador percebe depois de 2 pings sem resposta (5 a
 * 7,5 s), mais a volta.
 */
export const ORDER_RESEND_MS = 10_000;
/** Ordens guardadas no máximo (as mais velhas saem primeiro). */
const ORDER_OUTBOX_MAX = 32;
/** Ordem já entregue ao socket é esquecida depois disso (ms): bem depois de uma queda silenciosa ser percebida. */
const ORDER_KEEP_MS = 15_000;
/** Na volta, esperar o `orders_seen` por no máximo isso (ms); sem ele, reenvia o que está no prazo (o servidor ignora repetidas). */
const ORDER_HOLD_MS = 5000;

type OrderMsg = Extract<ClientMessage, { t: 'cmd' } | { t: 'national' }>;
interface PendingOrder {
  seq: number;
  msg: OrderMsg;
  at: number;
  /** Já entregue a um socket aberto (pode ter se perdido se ele estava morto). */
  sent: boolean;
}

type SnapshotMsg = Extract<ServerMessage, { t: 'snapshot' }>;

/**
 * Junta dois snapshots inteiros seguidos num só (22/12): vale o estado do mais novo, com os eventos dos dois. Território e
 * estradas só vêm quando mudam: os do primeiro continuam valendo se o segundo não trouxe outros.
 */
export function mergeSnapshots(a: SnapshotMsg, b: SnapshotMsg): SnapshotMsg {
  const s: Snapshot = { ...b.s };
  const events = a.s.events.length ? a.s.events.concat(b.s.events) : b.s.events;
  s.events = events.length > HELD_EVENTS_MAX ? events.slice(-HELD_EVENTS_MAX) : events;
  if (!s.territory) {
    if (a.s.territory) s.territory = a.s.territory;
    if (!s.roads && a.s.roads) {
      s.roads = a.s.roads;
      if (a.s.highways) s.highways = a.s.highways;
    }
  }
  return { ...b, s };
}

/** Erro num ouvinte (tela, som, cena) vai para o diagnóstico da página sem impedir os outros nem a leitura da conexão. */
function reportListenerError(err: unknown): void {
  if (typeof reportError === 'function') reportError(err);
  else console.error(err);
}

let inflateOk: boolean | null = null;
/** O navegador descomprime o formato que o servidor manda? (os de 2020 a 2022 têm `DecompressionStream` sem o `deflate-raw`) */
export function canInflate(): boolean {
  if (inflateOk !== null) return inflateOk;
  try {
    inflateOk = typeof DecompressionStream !== 'undefined' && !!new DecompressionStream('deflate-raw');
  } catch {
    inflateOk = false;
  }
  return inflateOk;
}

/** Ordem que entra na numeração: tudo do jogador, menos a pilotagem do drone (10/s) e a batalha local das operações. */
function isNumberedOrder(msg: ClientMessage): msg is OrderMsg {
  return (msg.t === 'cmd' && !msg.scope && msg.cmd.type !== 'drone_steer') || msg.t === 'national';
}

/**
 * Conexão WebSocket com o servidor de jogo. Reconecta com backoff exponencial e repete o
 * `hello` para que o servidor reassocie o jogador à sala/partida em andamento.
 */
export class GameClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  /** Mensagens binárias (comprimidas ou em formato binário) são lidas em fila, na ordem de chegada. */
  private inbox: Promise<void> = Promise.resolve();
  private pendingBinary = 0;
  /** Leitura das mensagens binárias: num Web Worker quando dá (21/11, `wireDecode.ts`). */
  private readonly wire: WireDecoder = createWireDecoder();
  /** Esta conexão pediu ao servidor que comprima (`inflate` no hello). */
  private appInflate = false;
  /**
   * Partida a que pertence o último ponto de retomada (o seed). A sessão preenche; sem ela, a reconexão recebe o
   * snapshot inteiro, como antes.
   */
  resumeKey: (() => string | null) | null = null;
  /** Estado do país: remonta a mensagem inteira a partir das diferenças (`shared/net/patch.ts`). */
  private readonly national = new NationalDecoder();
  /** Snapshots delta (15/11): remonta o snapshot completo antes de entregar (`shared/net/delta.ts`). */
  private readonly delta = new SnapshotDeltaDecoder();
  private statusListeners = new Set<StatusListener>();
  private creds: Credentials | null = null;
  private attempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private manualClose = false;
  /** Pings enviados desde a última mensagem que chegou (na chegada, não depois de lida e aplicada). */
  private unanswered = 0;
  /** Quando chegou a última mensagem desta conexão. */
  private heardAt = 0;
  private pingTickAt = 0;
  private stallGrace = false;
  /** Um snapshot já foi entregue e a página ainda não desenhou o quadro seguinte. */
  private framePending = false;
  private held: SnapshotMsg | null = null;
  private heldTimer: ReturnType<typeof setTimeout> | null = null;
  private probeTimer: ReturnType<typeof setTimeout> | null = null;
  private openTimer: ReturnType<typeof setTimeout> | null = null;
  private wakeHooked = false;
  /** Código do último fechamento vindo do servidor (a troca de servidor decide por ele). */
  lastCloseCode: number | null = null;
  /** O servidor recusou o token: a próxima tentativa pede um novo; recusado de novo, aí sim sai da conta (24/12). */
  private renewToken = false;
  private unreadableAt = -Infinity;
  status: ConnectionStatus = 'idle';
  /** Latência medida (ms). */
  rtt = 0;
  /** KNPS: ping, jitter, pings sem resposta e cadência dos snapshots (ver netStats.ts). */
  readonly stats = new NetStats();
  /** KNPS Fase 3: o servidor desta conexão numera as ordens (`orderSeq` no `welcome`). */
  private orderSeqOn = false;
  /** Esta conexão já recebeu snapshot (está numa partida): a queda calada é percebida mais cedo. */
  private snapshotsFlowing = false;
  private orderSeq = 0;
  private outbox: PendingOrder[] = [];
  /** Conexão nova esperando o `orders_seen`: ordens novas aguardam, para irem depois das reenviadas. */
  private holdOrders = false;
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private lostListeners = new Set<(n: number) => void>();
  /** KAP (24/12): a queda em curso (contada na volta) e o que cercou ela, para dizer a causa. */
  private drop: (Omit<DropDetail, 'ev' | 'off' | 'tries' | 'noNet' | 'swap'> & { at: number }) | null = null;
  private dropListeners = new Set<(d: DropDetail) => void>();
  private sendListeners = new Set<(m: ClientMessage) => void>();
  private openedAt = 0;
  private everConnected = false;
  private hiddenUntil = -Infinity;
  /** O servidor desta conexão aceita o aviso de página escondida, e o último mandado nela. */
  private awayNotes = false;
  private awaySent = false;
  private noNetAt = -Infinity;
  private swapAt = -Infinity;
  private stall = { at: -Infinity, ms: 0 };
  private wallTickAt = 0;
  /** Relógio das ordens (substituível nos testes). */
  now: () => number = () => performance.now();

  constructor(private url: string) {}

  /** Endereço do servidor em uso. */
  get serverUrl(): string {
    return this.url;
  }

  /**
   * KNPS-08: troca de servidor (outra região) mantendo a mesma conta. Resolve true quando o novo servidor dá o
   * `welcome`; false se não conectar em 15 s (o cliente continua tentando sozinho, como em qualquer queda).
   */
  switchTo(url: string): Promise<boolean> {
    if (url === this.url && this.status === 'connected') return Promise.resolve(true);
    if (!this.creds) return Promise.resolve(false);
    this.url = url;
    return new Promise((resolve) => {
      let off: () => void = () => {};
      const timer = setTimeout(() => {
        off();
        resolve(false);
      }, 15_000);
      off = this.onStatus((st) => {
        if (st === 'connected' || st === 'failed') {
          clearTimeout(timer);
          off();
          resolve(st === 'connected');
        }
      });
      this.retry();
    });
  }

  connect(creds: Credentials): void {
    this.creds = creds;
    this.openedAt = this.now();
    this.manualClose = false;
    this.attempts = 0;
    this.hookWake();
    this.open();
  }

  /** Está numa partida: a reconexão nunca desiste. */
  private get inMatch(): boolean {
    return !!this.resumeKey?.();
  }

  /**
   * A rede voltou ou mudou (Wi-Fi ↔ 4G), ou a aba voltou a ficar visível: em vez de esperar o próximo intervalo, tenta na
   * hora; se parecia conectado mas está mudo há um tempo, a conexão morreu sem aviso e é refeita.
   */
  private hookWake(): void {
    if (this.wakeHooked || typeof window === 'undefined') return;
    this.wakeHooked = true;
    const wake = () => {
      if (this.manualClose || !this.creds) return;
      // tentativa já em andamento (socket abrindo) segue; esperando o intervalo, ou depois de ter desistido, tenta agora
      if (this.reconnectTimer) this.reconnectNow();
      else if (this.status === 'connected') this.probe();
    };
    window.addEventListener('online', wake);
    window.addEventListener('offline', () => (this.noNetAt = Date.now()));
    window.addEventListener('pageshow', wake);
    (navigator as Navigator & { connection?: EventTarget }).connection?.addEventListener?.('change', () => {
      this.swapAt = Date.now();
      wake();
    });
    document.addEventListener('visibilitychange', () => {
      this.hiddenUntil = Date.now();
      this.sendAway();
      if (document.visibilityState === 'visible') wake();
    });
  }

  /**
   * Conta ao servidor que a página foi escondida ou voltou (26/12): se a conexão cair e o jogador não voltar mais, é a única
   * forma de saber que ele trocou de aplicativo.
   */
  private sendAway(): void {
    const on = typeof document !== 'undefined' && document.hidden;
    if (!this.awayNotes || on === this.awaySent || this.ws?.readyState !== WebSocket.OPEN) return;
    this.awaySent = on;
    this.ws.send(JSON.stringify({ t: 'away', on } satisfies ClientMessage));
  }

  /** Avisa, na volta, como foi cada queda (KAP). */
  onDrop(fn: (d: DropDetail) => void): () => void {
    this.dropListeners.add(fn);
    return () => this.dropListeners.delete(fn);
  }

  /** Avisa cada mensagem que o jogador mandou (trilha do diagnóstico). */
  onSend(fn: (m: ClientMessage) => void): () => void {
    this.sendListeners.add(fn);
    return () => this.sendListeners.delete(fn);
  }

  /** Guarda o que se sabe no instante da queda (a volta apaga os números da conexão). */
  private noteDrop(how: DropHow, code?: number): void {
    if (this.drop || this.manualClose || this.url === LOCAL_URL || this.status !== 'connected') return;
    const now = this.now();
    const wall = Date.now();
    const net = this.stats.summary();
    const hidden = typeof document !== 'undefined' && document.hidden;
    this.drop = {
      at: now,
      how,
      ...(code !== undefined ? { code } : {}),
      age: Math.max(0, Math.round((now - this.openedAt) / 1000)),
      quiet: Math.max(0, Math.round(now - this.heardAt)),
      rtt50: net.netP50 ?? net.rttP50,
      rtt95: net.netP95 ?? net.rttP95,
      jit: net.netJitter ?? net.jitter,
      ...(hidden ? { hid: 'now' as const } : wall - this.hiddenUntil < 60_000 ? { hid: 'recent' as const } : {}),
      ...(wall - this.stall.at < 20_000 ? { stall: this.stall.ms } : {}),
    };
  }

  private reportDrop(): void {
    const d = this.drop;
    const first = !this.everConnected;
    const now = this.now();
    this.drop = null;
    this.everConnected = true;
    const tries = this.attempts;
    const openedAt = this.openedAt;
    this.openedAt = now;
    if (this.url === LOCAL_URL || (!d && !(first && tries >= HARD_OPENING_TRIES))) return;
    const wall = Date.now();
    const off = Math.max(0, Math.round(now - (d?.at ?? openedAt)));
    const out: DropDetail = {
      ev: 'drop',
      ...(d ?? { how: 'opening', age: 0, quiet: 0 }),
      off,
      tries,
      ...(wall - this.noNetAt < off + 20_000 ? { noNet: true } : {}),
      ...(wall - this.swapAt < off + 20_000 ? { swap: true } : {}),
    };
    // o relógio interno do início da queda não vai no relato
    delete (out as { at?: number }).at;
    for (const l of this.dropListeners) l(out);
  }

  /** Abandona a conexão atual (sem esperar o fechamento, que numa conexão morta pode levar minutos) e reconecta. */
  private dropDead(how: DropHow = 'silence'): void {
    this.noteDrop(how);
    const ws = this.ws;
    this.ws = null;
    this.stopPing();
    this.clearOpenTimer();
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      try {
        ws.close();
      } catch {
        // já fechada
      }
    }
    if (this.manualClose) return;
    this.scheduleReconnect('Conexão instável: reconectando');
  }

  /**
   * Pergunta ao servidor se a conexão vive: se nada chegar em `PROBE_MS`, refaz. Qualquer mensagem vale como resposta. Se a
   * própria página travou nesse tempo (remontando a cena ao voltar para a aba), espera mais uma vez antes de decidir.
   */
  private probe(): void {
    // partida no aparelho: não há rede para cair
    if (this.probeTimer || this.url === LOCAL_URL) return;
    const ws = this.ws;
    const asked = this.now();
    const ms = asked - this.heardAt > STALE_MS ? PROBE_STALE_MS : PROBE_MS;
    this.sendPing();
    const wait = (from: number, last: boolean) => {
      this.probeTimer = setTimeout(() => {
        this.probeTimer = null;
        if (this.ws !== ws || this.status !== 'connected' || this.heardAt > asked) return;
        const now = this.now();
        if (!last && now - from > ms + STALL_MS) wait(now, true);
        else this.dropDead('probe');
      }, ms);
    };
    wait(asked, false);
  }

  private sendPing(): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.unanswered++;
    this.stats.pingSent();
    this.ws.send(JSON.stringify({ t: 'ping', n: performance.now() } satisfies ClientMessage));
  }

  private reconnectNow(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.open();
  }

  private clearOpenTimer(): void {
    if (this.openTimer) clearTimeout(this.openTimer);
    this.openTimer = null;
  }

  disconnect(): void {
    this.manualClose = true;
    this.outbox = [];
    this.holdOrders = false;
    if (this.holdTimer) clearTimeout(this.holdTimer);
    this.holdTimer = null;
    this.takeHeld();
    this.clearOpenTimer();
    this.stopPing();
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.ws?.close(1000, 'logout');
    this.ws = null;
    this.setStatus('idle');
  }

  /**
   * Manda uma mensagem. Ordem do jogador, com o servidor numerando (Fase 3): ganha um número e fica guardada alguns
   * segundos; se a conexão cair, é reenviada na volta (o servidor ignora as que já tinham chegado) ou, velha demais,
   * vira aviso. Devolve se saiu agora.
   */
  send(msg: ClientMessage): boolean {
    for (const l of this.sendListeners) l(msg);
    if (this.orderSeqOn && isNumberedOrder(msg)) return this.sendOrder(msg);
    const ok = this.trySend(msg);
    // KNPS Fase 1 (13/12): ordem que não saiu fica contada no painel de conexão (a pilotagem do drone, 10/s, fica fora)
    if (!ok && ((msg.t === 'cmd' && msg.cmd.type !== 'drone_steer') || msg.t === 'national')) this.stats.orderUnsent();
    return ok;
  }

  /** Avisa quando ordens dadas na queda não chegaram ao servidor (velhas demais para reenviar). */
  onOrdersLost(fn: (n: number) => void): () => void {
    this.lostListeners.add(fn);
    return () => this.lostListeners.delete(fn);
  }

  private sendOrder(msg: OrderMsg): boolean {
    const now = this.now();
    this.pruneOrders(now);
    const seq = ++this.orderSeq;
    const order: PendingOrder = { seq, msg: { ...msg, seq }, at: now, sent: false };
    this.outbox.push(order);
    if (this.outbox.length > ORDER_OUTBOX_MAX) this.lose(this.outbox.splice(0, this.outbox.length - ORDER_OUTBOX_MAX).filter((o) => !o.sent).length);
    if (this.holdOrders) return false;
    order.sent = this.trySend(order.msg);
    return order.sent;
  }

  /** Esquece as ordens entregues há bastante tempo (com a conexão de pé, chegaram). */
  private pruneOrders(now: number): void {
    if (this.status !== 'connected' || this.holdOrders) return;
    if (this.outbox.length && now - this.outbox[0]!.at > ORDER_KEEP_MS) this.outbox = this.outbox.filter((o) => !o.sent || now - o.at <= ORDER_KEEP_MS);
  }

  private lose(n: number): void {
    if (n <= 0) return;
    for (let i = 0; i < n; i++) this.stats.orderUnsent();
    for (const l of this.lostListeners) l(n);
  }

  /**
   * Na volta (ou no fim da espera), decide cada ordem guardada: já chegou (número até `seen`), reenvia (no prazo) ou
   * perdida (aviso). `seen` null: o servidor não respondeu; reenvia o que está no prazo com o mesmo número (a repetida
   * é ignorada lá).
   */
  private releaseOrders(seen: number | null): void {
    if (this.holdTimer) clearTimeout(this.holdTimer);
    this.holdTimer = null;
    this.holdOrders = false;
    // página recarregada (contagem do zero) ou partida restaurada: segue a numeração do servidor
    if (seen !== null) this.orderSeq = Math.max(this.orderSeq, seen);
    const now = this.now();
    const keep: PendingOrder[] = [];
    let lost = 0;
    for (const o of this.outbox) {
      if (seen !== null && o.sent && o.seq <= seen) continue;
      if (now - o.at > ORDER_RESEND_MS) {
        lost++;
        continue;
      }
      // nunca saiu e o número já foi usado do lado de lá (recarga): ganha um novo
      if (seen !== null && o.seq <= seen) {
        o.seq = ++this.orderSeq;
        o.msg = { ...o.msg, seq: o.seq };
      }
      o.sent = this.trySend(o.msg);
      keep.push(o);
    }
    this.outbox = keep;
    this.lose(lost);
  }

  private trySend(msg: ClientMessage): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    // antes do welcome, só o hello: o resto chegava ao servidor antes da identificação (22/11)
    if (msg.t !== 'hello' && this.status !== 'connected') return false;
    // na partida local, o que só o servidor remoto atende fica para quando ele voltar (quem chamou guarda e tenta depois)
    if (this.url === LOCAL_URL && REMOTE_ONLY.has(msg.t)) return false;
    // conectado só no papel: o servidor parou de responder e a mensagem se perderia (render-se ficava em "Encerrando…")
    if (this.url !== LOCAL_URL && this.status === 'connected' && this.unanswered >= DEAD_AFTER_PINGS - 1) {
      this.dropDead();
      return false;
    }
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  on(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onStatus(fn: StatusListener): () => void {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  /** Onde as mensagens binárias são lidas (painel de conexão). */
  get decodeWhere(): 'worker' | 'página' {
    return this.wire.where;
  }

  /** Uma mensagem do servidor, já lida (`bytes`: tamanho que chegou pela rede, para o painel de conexão). */
  private receive(ws: WebSocket, msg: ServerMessage, bytes: number): void {
    if (this.ws !== ws) return;
    this.stats.message(bytes, msg.t === 'snapshot');
    if (msg.t === 'snapshot') this.snapshotsFlowing = true;
    if (msg.t === 'welcome') {
      this.clearOpenTimer();
      this.reportDrop();
      this.attempts = 0;
      this.renewToken = false;
      this.lastCloseCode = null;
      this.setStatus('connected');
      this.startPing();
      this.awayNotes = msg.awayNotes === true && this.url !== LOCAL_URL;
      this.awaySent = false;
      this.sendAway();
      // KNPS Fase 3: com numeração, as ordens novas esperam o `orders_seen` (logo depois) para sair atrás das reenviadas
      const wasOn = this.orderSeqOn;
      this.orderSeqOn = msg.orderSeq === true;
      if (this.orderSeqOn) {
        this.holdOrders = true;
        if (this.holdTimer) clearTimeout(this.holdTimer);
        this.holdTimer = setTimeout(() => this.releaseOrders(null), ORDER_HOLD_MS);
      } else if (wasOn) {
        // servidor antigo: não dá para saber o que chegou; as guardadas que nunca saíram viram aviso
        this.lose(this.outbox.filter((o) => !o.sent).length);
        this.outbox = [];
      }
    } else if (msg.t === 'orders_seen') {
      this.releaseOrders(msg.seq);
      return;
    } else if (msg.t === 'room' && msg.room === null && this.holdOrders) {
      // fora de qualquer sala (a partida acabou durante a queda): as ordens guardadas não têm mais para onde ir
      this.outbox = [];
      this.releaseOrders(0);
    } else if (msg.t === 'error' && msg.code === 'auth' && !this.renewToken) {
      // 24/12: token recusado (relógio do aparelho errado, renovação atrasada) não é motivo para sair da conta no meio da
      // partida: o fechamento que vem a seguir pede um token novo e tenta de novo
      return;
    } else if (msg.t === 'net') {
      this.stats.network(msg.rtt, msg.region);
    } else if (msg.t === 'pong') {
      this.rtt = Math.round(performance.now() - msg.n);
      this.stats.pong(this.rtt);
      return;
    } else if (msg.t === 'snapshot' && !msg.scope) {
      // diferença sobre o snapshot anterior: o resto do jogo sempre recebe o snapshot inteiro
      const full = this.delta.apply(msg.s as Snapshot | SnapshotDelta);
      if (!full) return;
      return this.deliverSnapshot({ ...msg, s: full });
    } else if (msg.t === 'national') {
      const full = this.national.apply(msg);
      if (!full) return;
      msg = full;
    }
    // a ordem de chegada continua valendo: o snapshot guardado sai antes de qualquer outra mensagem
    if (msg.t !== 'snapshot') this.flushHeld();
    this.emit(msg);
  }

  private emit(msg: ServerMessage): void {
    // um ouvinte com erro não pode impedir os outros nem parar a leitura da conexão (24/12)
    for (const l of this.listeners) {
      try {
        l(msg);
      } catch (err) {
        reportListenerError(err);
      }
    }
  }

  /**
   * No máximo um snapshot aplicado por quadro (22/12). Com a página a 4 FPS chegavam 2 a 3 por quadro e cada um refazia
   * tropas, prédios, névoa e painéis: a fila só crescia, o ping medido passava de 30 s e o navegador parava de ler a
   * conexão, que o servidor dava como morta. Agora os que chegam antes do próximo quadro viram um só. Com o jogo fluido
   * (10 por segundo contra 30 ou mais quadros) nada muda: cada um sai na hora.
   */
  private deliverSnapshot(msg: SnapshotMsg): void {
    if (typeof requestAnimationFrame !== 'function' || (typeof document !== 'undefined' && document.hidden)) {
      this.flushHeld();
      this.emit(msg);
      return;
    }
    if (this.framePending) {
      this.held = this.held ? mergeSnapshots(this.held, msg) : msg;
      this.heldTimer ??= setTimeout(() => this.flushHeld(), HELD_MAX_MS);
      return;
    }
    this.emitInFrame(msg);
  }

  private emitInFrame(msg: SnapshotMsg): void {
    this.framePending = true;
    requestAnimationFrame(() => {
      this.framePending = false;
      const held = this.takeHeld();
      if (held) this.emitInFrame(held);
    });
    this.emit(msg);
  }

  private takeHeld(): SnapshotMsg | null {
    const held = this.held;
    this.held = null;
    if (this.heldTimer) clearTimeout(this.heldTimer);
    this.heldTimer = null;
    return held;
  }

  private flushHeld(): void {
    const held = this.takeHeld();
    if (held) this.emit(held);
  }

  private open(): void {
    if (!this.creds) return;
    this.flushHeld();
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    // já disse "sem conexão": continua tentando sem ficar trocando o aviso
    if (this.status !== 'failed' || this.attempts <= MAX_ATTEMPTS) this.setStatus(this.attempts === 0 ? 'connecting' : 'reconnecting', this.lastDetail);
    let ws: WebSocket;
    try {
      // partida contra a IA no navegador (22/11): o "servidor" é um Web Worker, com a mesma interface
      ws = this.url === LOCAL_URL ? (new LocalSocket() as unknown as WebSocket) : new WebSocket(this.url);
    } catch (err) {
      this.setStatus('failed', `Endereço do servidor inválido: ${String(err)}`);
      return;
    }
    this.ws = ws;
    // mensagens comprimidas pelo servidor chegam em binário (ver `inflate` no hello)
    ws.binaryType = 'arraybuffer';
    this.inbox = Promise.resolve();
    this.pendingBinary = 0;
    this.unanswered = 0;
    this.snapshotsFlowing = false;
    this.stats.reset();
    // conexão que não abre nem responde ao hello (rede presa): desiste desta e tenta outra
    this.clearOpenTimer();
    const patience = this.url === LOCAL_URL ? LOCAL_OPEN_TIMEOUT_MS : Math.min(OPEN_TIMEOUT_MAX_MS, OPEN_TIMEOUT_MS + Math.max(0, this.attempts - 1) * 3000);
    this.openTimer = setTimeout(() => {
      if (this.ws === ws && this.status !== 'connected') this.dropDead();
    }, patience);

    ws.onopen = async () => {
      // conexão nova: o servidor manda o snapshot completo, ou só a diferença desde o último ponto de retomada que
      // temos desta partida (21/11)
      this.national.reset();
      const cpTick = this.delta.rewind();
      const key = this.resumeKey?.() ?? null;
      const resume = cpTick !== null && key ? { tick: cpTick, key } : undefined;
      // sem a compressão do WebSocket (algum proxy no caminho tirou), pede ao servidor que comprima ele mesmo
      // (na partida local não há rede: nada a comprimir)
      const inflate = this.url !== LOCAL_URL && !/permessage-deflate/.test(ws.extensions) && canInflate();
      this.appInflate = inflate;
      this.stats.compression = /permessage-deflate/.test(ws.extensions) ? 'transporte' : inflate ? 'servidor' : 'nenhuma';
      let token: string | null;
      try {
        token = await this.creds!.getToken(this.renewToken);
      } catch {
        // não deu para renovar o token agora (rede voltando): tenta de novo em vez de entrar sem ele (20/11)
        if (this.ws === ws) this.dropDead();
        return;
      }
      if (this.ws !== ws) return;
      this.send({
        t: 'hello',
        protocol: PROTOCOL_VERSION,
        token,
        guestId: this.creds!.guestId,
        guestName: this.creds!.guestName,
        ...(inflate ? { inflate: true as const } : {}),
        bin: true,
        wire: 2,
        ...(resume ? { resume } : {}),
      });
    };

    ws.onmessage = (ev) => {
      // sinal de vida na chegada (22/12): antes só valia depois de descomprimida e aplicada, e um computador lento
      // derrubava a própria conexão com mensagens esperando na fila
      if (this.ws === ws) {
        this.unanswered = 0;
        this.heardAt = this.now();
      }
      const data = ev.data as string | ArrayBuffer;
      // texto sem binário na frente: na hora; binário (ou texto atrás de um binário): em fila, na ordem de chegada
      if (typeof data === 'string' && this.pendingBinary === 0) {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(data) as ServerMessage;
        } catch {
          return;
        }
        this.receive(ws, msg, data.length);
        return;
      }
      // a leitura do binário começa já (no worker) e a entrega segue a ordem de chegada
      const bytes = typeof data === 'string' ? data.length : data.byteLength;
      const read = typeof data === 'string' ? decodeData(data, false) : this.wire.decode(data, this.appInflate);
      if (typeof data !== 'string') this.pendingBinary++;
      // o contador só cai depois da entrega: texto que chegar antes disso espera na fila, atrás do binário
      const done = () => {
        // conexão nova já zerou o contador: a mensagem antiga não mexe nele
        if (typeof data !== 'string' && this.ws === ws) this.pendingBinary--;
      };
      this.inbox = this.inbox
        .then(async () => {
          let msg: ServerMessage;
          try {
            msg = await read;
          } catch {
            this.unreadable(ws);
            return;
          }
          this.receive(ws, msg, bytes);
        })
        .catch(reportListenerError)
        .finally(done);
    };

    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.stopPing();
      this.clearOpenTimer();
      this.ws = null;
      if (this.manualClose) return;
      this.noteDrop('close', ev.code);
      this.lastCloseCode = ev.code;
      if (ev.code === AUTH_CLOSE && !this.renewToken) {
        this.renewToken = true;
        this.scheduleReconnect();
        return;
      }
      if (FATAL_CLOSE.has(ev.code)) {
        this.setStatus('failed', ev.reason || 'Conexão recusada pelo servidor');
        return;
      }
      if (ev.code === RESTART_CLOSE) this.attempts = 0;
      // site e servidor em versões diferentes: um dos dois ainda está atualizando; tenta com calma até combinarem
      if (ev.code === PROTOCOL_CLOSE) this.attempts = Math.max(this.attempts, 4);
      this.scheduleReconnect(ev.code === RESTART_CLOSE || ev.code === PROTOCOL_CLOSE ? RESTART_DETAIL : undefined);
    };
  }

  /**
   * Mensagem que não deu para ler. Na partida, a diferença seguinte seria aplicada sobre um estado errado (tropas que não
   * somem, prédios que não mudam) até o próximo snapshot inteiro: refaz a conexão, que retoma do último ponto bom.
   */
  private unreadable(ws: WebSocket): void {
    if (this.ws !== ws || !this.snapshotsFlowing) return;
    const now = this.now();
    if (now - this.unreadableAt < UNREADABLE_EVERY_MS) return;
    this.unreadableAt = now;
    this.dropDead('unreadable');
  }

  private scheduleReconnect(detail?: string): void {
    this.attempts++;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    // numa partida não desiste (24/12): antes, depois de 18 tentativas só recarregando a página
    if (this.attempts > MAX_ATTEMPTS && !this.inMatch) {
      if (this.status !== 'failed') this.setStatus('failed', 'Não foi possível alcançar o servidor de jogo.');
      this.reconnectTimer = setTimeout(() => this.open(), IDLE_RETRY_MS);
      return;
    }
    this.setStatus('reconnecting', detail ?? this.lastDetail);
    // ±20% de sorte (KNPS Fase 5, 13/12): depois de um reinício do servidor, os navegadores não voltam todos no mesmo instante
    const delay = Math.round(RETRY_DELAYS[Math.min(this.attempts - 1, RETRY_DELAYS.length - 1)]! * (0.8 + Math.random() * 0.4));
    this.reconnectTimer = setTimeout(() => this.open(), delay);
  }

  /** Reconecta imediatamente (ex.: botão "tentar de novo"). */
  retry(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.attempts = 0;
    this.manualClose = false;
    // refeita de propósito (trocar de servidor, tentar de novo): não é queda
    if (this.status === 'connected') this.drop = null;
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      ws.close();
    }
    this.stopPing();
    this.open();
  }

  private startPing(): void {
    this.stopPing();
    this.pingTickAt = this.now();
    this.wallTickAt = Date.now();
    this.stallGrace = false;
    this.pingTimer = setInterval(() => {
      const now = this.now();
      const stalled = now - this.pingTickAt > PING_MS + STALL_MS;
      // pelo relógio do sistema: o da página para com o computador suspenso
      const wall = Date.now();
      const late = wall - this.wallTickAt - PING_MS;
      if (late > STALL_MS) this.stall = { at: wall, ms: Math.min(3_600_000, Math.round(late)) };
      this.wallTickAt = wall;
      this.pingTickAt = now;
      // a página ficou parada: uma volta de tolerância para ler o que está na fila (só uma: conexão morta não se esconde)
      if (stalled && !this.stallGrace) {
        this.stallGrace = true;
        this.sendPing();
        return;
      }
      this.stallGrace = false;
      // partida no aparelho (24/12): quem demora a responder é o próprio computador, não a rede; refazer a "conexão" só
      // travava mais e mostrava "reconectando" a quem joga sem internet. Se o worker quebrar, o LocalSocket avisa
      if (this.url !== LOCAL_URL && this.unanswered >= (this.snapshotsFlowing ? DEAD_AFTER_PINGS_IN_MATCH : DEAD_AFTER_PINGS)) {
        this.dropDead();
        return;
      }
      this.sendPing();
    }, PING_MS);
  }

  private stopPing(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  /** Motivo da queda atual (mantido nas tentativas seguintes até reconectar). */
  private lastDetail: string | undefined;

  private setStatus(s: ConnectionStatus, detail?: string): void {
    this.status = s;
    this.lastDetail = s === 'reconnecting' ? detail : undefined;
    for (const l of this.statusListeners) l(s, detail);
  }
}
