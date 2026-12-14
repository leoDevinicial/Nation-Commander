/**
 * KNPS — medições de uma partida no servidor: custo do tick, atraso do laço e tráfego de snapshots. Só números; nada
 * de identidade, IP ou conteúdo. Janela fixa (memória constante).
 */
export class RollingSamples {
  private readonly buf: Float64Array;
  private n = 0;
  private i = 0;
  constructor(size = 600) {
    this.buf = new Float64Array(size);
  }
  push(v: number): void {
    this.buf[this.i] = v;
    this.i = (this.i + 1) % this.buf.length;
    if (this.n < this.buf.length) this.n++;
  }
  get count(): number {
    return this.n;
  }
  /** Maior amostra da janela; 0 sem amostras. Mostra o travamento raro que o p95 esconde (13/12). */
  max(): number {
    let m = 0;
    for (let k = 0; k < this.n; k++) m = Math.max(m, this.buf[k]!);
    return m;
  }
  /** Percentil (0..1) das amostras na janela; 0 sem amostras. */
  pct(p: number): number {
    if (!this.n) return 0;
    const a = Array.from(this.buf.subarray(0, this.n)).sort((x, y) => x - y);
    return a[Math.min(this.n - 1, Math.floor(this.n * p))]!;
  }
}

export interface KnpsRoomSummary {
  /** Tempo de CPU de um tick da simulação (ms): mediana e p95. */
  tickMs: { p50: number; p95: number };
  /** Atraso do laço (ms): quanto o tick saiu depois da hora marcada (p95). */
  loopLagMs: number;
  /**
   * Maior atraso do laço na janela (ms, 13/12). Um travamento do processo (salvamento, coleta de lixo) acontece uma vez
   * a cada dezenas de segundos e não aparece no p95.
   */
  loopLagMaxMs: number;
  /**
   * Ordem → resultado (ms, 13/12): da ordem do jogador entrar na fila até sair para ele o primeiro snapshot com ela
   * aplicada (o extra do KNPS-03 ou o normal). Só o tempo dentro do servidor; a rede soma por cima. Sem ordens, null.
   */
  orderMs: { p50: number; p95: number; max: number } | null;
  /**
   * Fila de saída das conexões (bytes ainda não entregues ao sistema), amostrada a cada snapshot: p95 e maior. Acima de
   * `KNPS_SEND_QUEUE_LIMIT` o snapshot é pulado.
   */
  queueBytes: { p95: number; max: number };
  /** Snapshots enviados, extras (resposta imediata a ordens) e pulados por congestionamento. */
  snapshots: number;
  quick: number;
  skipped: number;
  /** Tamanho médio do snapshot antes da compressão (bytes). */
  avgBytes: number;
}

export class KnpsRoomStats {
  readonly tickMs = new RollingSamples();
  readonly loopLag = new RollingSamples();
  readonly orderMs = new RollingSamples(300);
  readonly queueBytes = new RollingSamples();
  snapshots = 0;
  quick = 0;
  skipped = 0;
  private bytes = 0;

  sent(bytes: number, quick = false): void {
    this.snapshots++;
    if (quick) this.quick++;
    this.bytes += bytes;
  }

  summary(): KnpsRoomSummary {
    const r = (v: number) => Math.round(v * 100) / 100;
    return {
      tickMs: { p50: r(this.tickMs.pct(0.5)), p95: r(this.tickMs.pct(0.95)) },
      loopLagMs: r(this.loopLag.pct(0.95)),
      loopLagMaxMs: r(this.loopLag.max()),
      orderMs: this.orderMs.count ? { p50: r(this.orderMs.pct(0.5)), p95: r(this.orderMs.pct(0.95)), max: r(this.orderMs.max()) } : null,
      queueBytes: { p95: Math.round(this.queueBytes.pct(0.95)), max: Math.round(this.queueBytes.max()) },
      snapshots: this.snapshots,
      quick: this.quick,
      skipped: this.skipped,
      avgBytes: this.snapshots ? Math.round(this.bytes / this.snapshots) : 0,
    };
  }
}

/**
 * KNPS Fase 1 (13/12): mensagens descartadas pelo limite de ritmo (KAC, 30/s com rajada de 60) desde que o processo
 * subiu, e quantas conexões passaram dele ao menos uma vez. Uma ordem acima do limite some sem aviso: se isso aparecer
 * sem ataque, o limite está apertado para jogo normal.
 */
export const rateLimited = { messages: 0, connections: 0 };

/** Conta uma mensagem descartada pelo limite; `violation` é o número dela na conexão (1 = primeira). */
export function noteRateLimited(violation: number): void {
  rateLimited.messages++;
  if (violation === 1) rateLimited.connections++;
}
