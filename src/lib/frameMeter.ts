/**
 * Medidor de quadros da partida (16/12): quanto o jogo roda liso no aparelho de cada jogador. Vai no relatório do
 * navegador (`client_diag` tipo `perf`) ao fim da partida e a cada 10 min, para ter números reais de FPS de todos, não
 * só de quem grava vídeo.
 *
 * Guarda só um histograma de 1 ms (até 250 ms) e o tempo total: memória fixa, custo de uma soma por quadro. Quadro de
 * mais de 1 s não conta (aba em segundo plano, computador suspenso).
 */
const BINS = 251;
/** Engasgo: quadro acima de 50 ms (menos de 20 FPS naquele instante). */
const HITCH_MS = 50;

export interface FrameReport {
  /** Segundos medidos e quadros. */
  secs: number;
  frames: number;
  /** FPS médio, FPS do 1% pior (média dos quadros mais lentos) e quadro mais longo (ms). */
  avgFps: number;
  low1Fps: number;
  worstMs: number;
  /** Engasgos por minuto (quadros acima de 50 ms). */
  hitchesPerMin: number;
}

export class FrameMeter {
  private readonly hist = new Uint32Array(BINS);
  private total = 0;
  private frames = 0;
  private worst = 0;
  private hitches = 0;

  /** Um quadro de `ms` milissegundos. */
  add(ms: number): void {
    if (!(ms > 0) || ms > 1000) return;
    this.hist[Math.min(BINS - 1, Math.round(ms))]!++;
    this.total += ms;
    this.frames++;
    if (ms > this.worst) this.worst = ms;
    if (ms > HITCH_MS) this.hitches++;
  }

  /** Relatório do que foi medido (null com menos de 30 s: pouco para dizer algo). */
  report(): FrameReport | null {
    if (this.total < 30_000 || this.frames < 60) return null;
    // 1% pior: média dos quadros mais lentos que somam 1% dos quadros
    let need = Math.max(1, Math.ceil(this.frames * 0.01));
    let slowMs = 0;
    let slowN = 0;
    for (let b = BINS - 1; b >= 0 && need > 0; b--) {
      const n = Math.min(this.hist[b]!, need);
      slowMs += n * Math.max(b, 0.5);
      slowN += n;
      need -= n;
    }
    const r = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
    const mins = this.total / 60_000;
    return {
      secs: Math.round(this.total / 1000),
      frames: this.frames,
      avgFps: r((this.frames * 1000) / this.total),
      low1Fps: r(1000 / (slowMs / slowN)),
      worstMs: Math.round(this.worst),
      hitchesPerMin: r(this.hitches / mins, 2),
    };
  }

  reset(): void {
    this.hist.fill(0);
    this.total = this.frames = this.worst = this.hitches = 0;
  }
}
