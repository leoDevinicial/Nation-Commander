/**
 * Fila de modelos a montar com antecedência (26/12). Cada modelo é gerado por código na primeira vez que aparece e leva de 5 a 90 ms
 * (uma esquadra são milhares de triângulos). Na Grande Guerra cada país tem a própria farda: quando a primeira tropa de um inimigo
 * entrava na vista, com dois ou três tipos de uma vez, o jogo parava por mais de um décimo de segundo. Aqui a
 * partida diz o que pode aparecer e os modelos ficam prontos aos poucos, um por vez, no carregamento e nos quadros com
 * folga. Quem aparecer antes é montado na hora, como sempre foi.
 */
export class ModelQueue {
  private readonly wanted = new Set<string>();
  private readonly queue: (() => void)[] = [];

  get pending(): number {
    return this.queue.length;
  }

  /** Pede um modelo; repetido não entra de novo. */
  want(key: string, build: () => void): void {
    if (this.wanted.has(key)) return;
    this.wanted.add(key);
    this.queue.push(build);
  }

  /** Monta o próximo da fila. */
  step(): void {
    const build = this.queue.shift();
    if (!build) return;
    try {
      build();
    } catch {
      // modelo indisponível: quem precisar dele trata na hora
    }
  }

  clear(): void {
    this.queue.length = 0;
    this.wanted.clear();
  }
}
