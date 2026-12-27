import { deflateRawSync } from 'node:zlib';
import type { WebSocket } from 'ws';
import { NationalEncoder } from '../shared/net/patch.ts';
import type { PublicUser, ServerMessage } from '../shared/protocol.ts';
import { KNPS_SEND_QUEUE_LIMIT } from './knps/transport.ts';
import { RttTracker } from './knps/region.ts';

/** Mensagens a partir deste tamanho vão comprimidas pelo servidor quando o transporte não comprime. */
export const APP_DEFLATE_MIN = 1024;

/** Token bucket simples para limitar mensagens por conexão. */
class RateLimiter {
  private tokens: number;
  private last = Date.now();
  constructor(
    private readonly perSecond: number,
    private readonly burst: number,
  ) {
    this.tokens = burst;
  }
  take(): boolean {
    const now = Date.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.perSecond);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}

/** Depois de pedir o fechamento, espera o navegador responder por este tempo (ms); sem resposta, corta. */
const CLOSE_WAIT_MS = 3000;
/**
 * Ping do protocolo sem resposta há mais que isto (ms): o que mandamos está parado no caminho (rede do jogador lenta,
 * página travada). Enquanto isso, só um snapshot a cada `LAG_SNAPSHOT_MS`, em vez de empilhar 10 por segundo (24/12).
 */
export const LAG_PONG_MS = 1500;
export const LAG_SNAPSHOT_MS = 1000;
/** Mensagens acima do limite param de contar depois deste tempo (ms) sem nenhuma. */
const VIOLATION_DECAY_MS = 10_000;

export class Connection {
  user: PublicUser | null = null;
  authenticating = false;
  roomCode: string | null = null;
  /** IP do cliente (KAC: limites por IP; não vai para logs públicos nem para outros jogadores). */
  ip = 'desconhecido';
  private readonly limiter = new RateLimiter(30, 60);
  violations = 0;
  private violatedAt = 0;
  /** Último snapshot mandado (ms), para o ritmo reduzido de `lagging`. */
  snapshotAt = 0;
  /** KNPS: ping de rede medido pelo servidor (ping de protocolo do WebSocket). */
  readonly rtt = new RttTracker();
  /**
   * Compressão feita pelo próprio servidor (15/11): o navegador avisa no `hello` que o WebSocket chegou sem a
   * compressão do transporte (algum proxy no caminho a tirou). Mensagens acima de `APP_DEFLATE_MIN` bytes vão
   * comprimidas em binário (deflate-raw, nível 1, sem contexto: ~1/3 do tamanho dos snapshots delta).
   */
  appDeflate = false;
  /** Quando a conexão abriu (ms), para o log de quedas. */
  readonly openedAt = Date.now();
  /** Por que a conexão caiu, quando o servidor sabe (ping sem resposta, fechamento pedido pelo servidor...). */
  closeCause: string | null = null;
  /** Código de fechamento do WebSocket (1006: caiu sem aviso; 1001: o navegador saiu da página). */
  closeCode: number | null = null;
  /** O navegador lê o formato binário dos snapshots (`hello.bin`, 21/11). */
  binary = false;
  /** Lê tropas em colunas e diferenças por dentro dos campos (`hello.wire`, 27/12). */
  wire2 = false;
  private readonly national = new NationalEncoder();
  /** Área da câmera (mundo): unidades fora dela recebem atualização com menos frequência (21/11). Null: tudo. */
  view: [number, number, number, number] | null = null;
  /** Ponto de retomada que o navegador tem (do `hello`); usado uma vez, na volta para a partida. */
  resume: { tick: number; key: string } | null = null;
  /** O navegador avisou que a página está escondida, e quando ela voltou a aparecer (26/12, para o motivo da queda). */
  away = false;
  shownAt = -Infinity;
  /** Diagnósticos do navegador recebidos nesta conexão (teto `CLIENT_DIAG_PER_CONNECTION`). */
  diagCount = 0;
  /** Torneio diário (07/12): o jogador já pediu o estado; recebe as mudanças enquanto estiver no menu. */
  tournamentWatch = false;

  constructor(readonly ws: WebSocket) {}

  send(msg: ServerMessage): void {
    // conexão que já caiu não recebe: a numeração do estado do país não pode andar sem o navegador
    if (this.ws.readyState !== this.ws.OPEN) return;
    this.sendRaw(msg.t === 'national' && this.wire2 ? this.national.encode(msg) : JSON.stringify(msg));
  }

  sendRaw(json: string): void {
    if (this.ws.readyState !== this.ws.OPEN) return;
    if (this.appDeflate && json.length >= APP_DEFLATE_MIN) this.ws.send(deflateRawSync(json, { level: 1 }), { binary: true, compress: false });
    else this.ws.send(json);
  }

  /**
   * Quadro binário de snapshot (`shared/net/wire.ts`). Com a compressão pelo servidor, todo binário vai comprimido (o
   * navegador descomprime e vê a marca do formato). Devolve os bytes postos na fila.
   */
  sendBinary(frame: Uint8Array): number {
    if (this.ws.readyState !== this.ws.OPEN) return 0;
    const out = this.appDeflate ? deflateRawSync(frame, { level: 1 }) : frame;
    this.ws.send(out, { binary: true, compress: !this.appDeflate });
    return out.length;
  }

  /** Como esta conexão está comprimida: pelo transporte (permessage-deflate), pelo servidor ou nada. */
  get compression(): 'transporte' | 'servidor' | 'nenhuma' {
    if (/permessage-deflate/.test(this.ws.extensions ?? '')) return 'transporte';
    return this.appDeflate ? 'servidor' : 'nenhuma';
  }

  /** Bytes na fila de saída desta conexão (ainda não entregues ao sistema). */
  queuedBytes(): number {
    return this.ws.bufferedAmount ?? 0;
  }

  /** KNPS-02: a fila de saída desta conexão passou do limite (rede do jogador não está dando conta). */
  congested(): boolean {
    return this.queuedBytes() > KNPS_SEND_QUEUE_LIMIT;
  }

  /** O navegador não respondeu ao último ping há um tempo: a fila está no caminho, fora do alcance de `bufferedAmount`. */
  lagging(now: number): boolean {
    return this.rtt.waiting(now) > LAG_PONG_MS && now - this.snapshotAt < LAG_SNAPSHOT_MS;
  }

  allowMessage(): boolean {
    return this.limiter.take();
  }

  /**
   * Mensagem acima do limite de ritmo: devolve quantas seguidas. A conta zera depois de um tempo sem nenhuma (24/12): antes
   * somava a partida inteira e 50 excessos espalhados em horas fechavam a conexão.
   */
  violate(now = Date.now()): number {
    if (now - this.violatedAt > VIOLATION_DECAY_MS) this.violations = 0;
    this.violatedAt = now;
    return ++this.violations;
  }

  setAway(on: boolean, now = Date.now()): void {
    if (this.away && !on) this.shownAt = now;
    this.away = on;
  }

  /** A página estava escondida (`now`) ou esteve há menos de 60 s (`recent`). */
  hidden(now = Date.now()): 'now' | 'recent' | null {
    return this.away ? 'now' : now - this.shownAt < 60_000 ? 'recent' : null;
  }

  /** Há quantos segundos a conexão está aberta. */
  ageSeconds(): number {
    return Math.round((Date.now() - this.openedAt) / 1000);
  }

  close(code: number, reason: string): void {
    this.closeCause ??= `servidor: ${reason}`;
    try {
      this.ws.close(code, reason);
    } catch {
      // conexão já encerrada
    }
    // conexão morta não responde ao fechamento e ficaria contando no limite por IP por até 30 s (24/12)
    const cut = setTimeout(() => {
      if (this.ws.readyState !== this.ws.CLOSED) this.ws.terminate?.();
    }, CLOSE_WAIT_MS);
    (cut as { unref?: () => void }).unref?.();
  }
}
