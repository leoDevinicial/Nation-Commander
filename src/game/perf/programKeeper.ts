/**
 * Segura os programas de vídeo já compilados (24/12). O three.js apaga um programa quando o último material que o usa é
 * descartado; clarão de boca, fogo e projéteis nascem e somem o tempo todo, e o tiro seguinte compilava tudo de novo:
 * mais de sete compilações por segundo num combate, cada uma uma pequena travada na placa. Os guardiões de shader
 * (`Effects.keepers`) só valem onde há pré-aquecimento, nas qualidades altas; isto vale para todas.
 *
 * Cada programa novo ganha um uso a mais, que ninguém devolve. A quantidade de variantes é finita (algumas dezenas), e o
 * contexto inteiro é liberado no fim da partida.
 */
export interface KeptProgram {
  usedTimes: number;
}

export class ProgramKeeper {
  private list: readonly KeptProgram[] | null = null;
  private kept = 0;

  /** `max`: teto de programas presos (nunca segura uma fuga de variantes sem fim). */
  constructor(private readonly max = 256) {}

  /** Chamar uma vez por quadro, com `renderer.info.programs`. Os novos entram sempre no fim da lista. */
  hold(programs: readonly KeptProgram[] | null): void {
    if (!programs) return;
    // contexto gráfico recriado: a lista é outra
    if (programs !== this.list) {
      this.list = programs;
      this.kept = 0;
    }
    const n = Math.min(programs.length, this.max);
    for (; this.kept < n; this.kept++) programs[this.kept]!.usedTimes++;
  }

  get count(): number {
    return this.kept;
  }
}
