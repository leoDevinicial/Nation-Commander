/**
 * Ritmo constante no celular (Mobile Update, 28/12). Numa tela de 120 Hz, um jogo que faz uns 70 quadros alterna quadros de 8 e de 16 ms:
 * a média é alta, mas o mapa anda aos trancos. Nesse caso é melhor desenhar um quadro sim, um não: 60 certinhos. Quem segura a tela
 * inteira (ou quase) segue livre, e de tempos em tempos a trava é solta para ver se já dá. Telas de 60 e 90 Hz nunca são travadas (45
 * seria pior). Sem DOM nem relógio próprio: testes em `src/test/ritmo.test.ts`.
 */
export const PACER = {
  /** Só telas de 108 Hz para cima: a metade ainda é 54 ou mais. */
  maxPeriodMs: 9.3,
  windowMs: 2000,
  /** Menos quadros no tempo da tela do que isto = ritmo irregular (média abaixo de uns 77 numa tela de 120). */
  freeShare: 0.55,
  /** Ritmo que já é parelho na metade não precisa de trava. */
  evenShare: 0.92,
  badWindows: 2,
  holdMs: 60_000,
  holdMaxMs: 480_000,
};

export class FramePacer {
  locked = false;
  /** Período da tela (ms): o menor que já se sustentou. */
  private period = Infinity;
  private last = -1;
  private drawn = -1;
  private readonly deltas: number[] = [];
  private start = -1;
  private bad = 0;
  private hold = PACER.holdMs;
  private until = 0;
  private probing = false;

  /** Chamado em todo quadro do navegador; false = este quadro não se desenha. */
  step(now: number): boolean {
    const d = now - this.last;
    const first = this.last < 0;
    this.last = now;
    // aba oculta, carregamento ou relógio estranho: recomeça a medida
    if (first || !(d > 0) || d > 250) {
      this.restart(now);
      this.drawn = now;
      return true;
    }
    this.deltas.push(d);
    if (now - this.start >= PACER.windowMs) this.close(now);
    if (this.locked && now - this.drawn < this.period * 1.5) return false;
    this.drawn = now;
    return true;
  }

  private restart(now: number): void {
    this.deltas.length = 0;
    this.start = now;
  }

  private close(now: number): void {
    const s = this.deltas.sort((a, b) => a - b);
    const n = s.length;
    // o décimo mais rápido dá o período da tela, sem se enganar com um quadro adiantado
    if (n >= 30) this.period = Math.min(this.period, Math.max(4, s[Math.floor(n * 0.1)]!));
    if (this.locked) {
      if (now >= this.until) {
        this.locked = false;
        this.probing = true;
        this.bad = 0;
      }
    } else if (n >= 30 && this.period <= PACER.maxPeriodMs) {
      const on = s.filter((d) => d < this.period * 1.5).length / n;
      const half = s.filter((d) => d >= this.period * 1.5 && d < this.period * 2.5).length / n;
      const uneven = on < PACER.freeShare && half < PACER.evenShare;
      this.bad = uneven ? this.bad + 1 : 0;
      if (this.bad >= (this.probing ? 1 : PACER.badWindows)) {
        // a prova falhou: espera o dobro antes da próxima
        this.hold = this.probing ? Math.min(PACER.holdMaxMs, this.hold * 2) : PACER.holdMs;
        this.locked = true;
        this.until = now + this.hold;
        this.bad = 0;
        this.probing = false;
      } else if (!uneven) this.probing = false;
    }
    this.restart(now);
  }
}
