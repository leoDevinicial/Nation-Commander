/**
 * Relógio da voz que se ouve (29/12, `docs/AJUDANTE_DE_ORDENS.md`). `currentTime` anda de bloco em bloco: no celular, com blocos de 100 ms, ele fica
 * parado vários quadros e depois salta, e a boca fazia o mesmo. Aqui o tempo corre com o relógio da página, e o som só corrige a diferença entre os dois.
 */
export interface Stamp {
  contextTime?: number;
  performanceTime?: number;
}
/** Tempo da correção (s): longo o bastante para não ver os blocos, curto o bastante para acompanhar o aparelho. */
const EASE_S = 0.4;
/** Diferença que não é bloco, é pausa ou troca de saída de som: acerta de uma vez (s). */
const JUMP_S = 0.2;

export class VoiceClock {
  private off: number | null = null;
  private last = 0;
  private read = -Infinity;

  /** Segundo do som que sai agora da caixa. `now` em segundos da página; `latency`, a que o navegador declara. */
  at(now: number, currentTime: number, latency: number, stamp?: Stamp | null): number {
    let heard = currentTime - latency;
    // o carimbo diz direto qual amostra está saindo; há navegador que o devolve zerado ou perdido
    if (stamp?.contextTime && stamp.performanceTime) {
      const s = stamp.contextTime + now - stamp.performanceTime / 1000;
      if (Math.abs(s - heard) < 0.4 && s <= currentTime + 0.05) heard = s;
    }
    const off = heard - now;
    const dt = now - this.last;
    this.last = now;
    if (this.off === null || dt > 0.5 || Math.abs(off - this.off) > JUMP_S) {
      this.off = off;
      return (this.read = heard);
    }
    this.off += (off - this.off) * (1 - Math.exp(-dt / EASE_S));
    // nunca anda para trás
    return (this.read = Math.max(this.read, now + this.off));
  }
}
