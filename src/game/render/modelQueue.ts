/**
 * Fila de modelos a montar com antecedência (26/12). Cada modelo é gerado por código na primeira vez que aparece e leva de 5 a 90 ms
 * (uma esquadra são milhares de triângulos). Na Grande Guerra cada país tem a própria farda: quando a primeira tropa de um inimigo
 * entrava na vista, com dois ou três tipos de uma vez, o jogo parava por mais de um décimo de segundo. Aqui a
 * partida diz o que pode aparecer e os modelos ficam prontos aos poucos, um por vez, no carregamento e nos quadros com
 * folga. Quem aparecer antes é montado na hora, como sempre foi.
 */
export class ModelQueue {
  private readonly wanted = new Set<string>();
  private readonly queue: { key: string; build: () => void }[] = [];

  get pending(): number {
    return this.queue.length;
  }

  /** Pede um modelo; repetido não entra de novo. */
  want(key: string, build: () => void): void {
    if (this.wanted.has(key)) return;
    this.wanted.add(key);
    this.queue.push({ key, build });
  }

  /** Passa um modelo para a frente (a tropa entrou em produção: aparece daqui a pouco). */
  first(key: string): void {
    const i = this.queue.findIndex((q) => q.key === key);
    if (i > 0) this.queue.unshift(...this.queue.splice(i, 1));
  }

  /** Monta o próximo da fila. Os que já existem não custam nada: passa por eles até achar um de verdade (ou gastar 1 ms). */
  step(clock: () => number = () => performance.now()): void {
    const t0 = clock();
    do {
      const next = this.queue.shift();
      if (!next) return;
      try {
        next.build();
      } catch {
        // modelo indisponível: quem precisar dele trata na hora
      }
    } while (clock() - t0 < 1);
  }

  clear(): void {
    this.queue.length = 0;
    this.wanted.clear();
  }
}
