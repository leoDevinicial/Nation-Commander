/**
 * Guarda da imagem 3D (30/12, 3.10.4). O sistema pode tomar o contexto gráfico a qualquer hora, e quase sempre faz isso com o jogo
 * escondido no celular. O navegador devolvia a imagem na mesma hora, com o jogo ainda escondido, e o Android a tomava de novo, a
 * cada 2 ou 3 segundos. Agora, escondido, o jogo não disputa: solta a imagem e só a monta de novo quando a pessoa volta.
 *
 * - escondido por `releaseAfterMs` (só no celular), ou devolvida com o jogo escondido: a imagem é solta (`parked`);
 * - de volta à tela: pede a imagem e conta o prazo a partir daí;
 * - a contagem de "não voltou" só corre com o jogo à vista e acaba com a cena (`dispose`). Antes ela seguia depois de a partida
 *   fechar e com o jogo escondido, e baixava a qualidade de quem só tinha trocado de aplicativo.
 */

/** À vista e sem a imagem depois deste tempo: considera que não volta sozinha. */
export const CONTEXT_RESTORE_WAIT_MS = 6000;
/** Celular escondido por este tempo solta a imagem por conta própria (o sistema a toma logo depois). */
export const RELEASE_HIDDEN_MS = 90_000;

export interface ContextGuardHooks {
  /** O sistema tirou a imagem (nunca é chamado quando foi o próprio jogo que a soltou). `hiddenMs`: há quanto tempo o jogo está escondido, ou null à vista. */
  lost(hiddenMs: number | null): void;
  /** A imagem está de volta, com o jogo à vista: refazer o que a placa desenhou uma vez só. `parked`: o jogo a tinha soltado. */
  back(info: { parked: boolean; ms: number }): void;
  /** À vista e sem imagem até o fim do prazo. */
  failed(): void;
  /** O jogo voltou à tela sem a imagem: cobrir até ela voltar. */
  returning?(): void;
}

type Page = Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'>;
type Lose = { loseContext(): void; restoreContext(): void } | null;

export class ContextGuard {
  /** Sem imagem agora (tomada, solta ou voltando): nada é desenhado até `back`. */
  gone = false;
  private parked = false;
  /** O navegador já avisou da perda: antes disso ele recusa o pedido de volta. */
  private told = false;
  private wantBack = false;
  private hiddenAt: number | null = null;
  private backAt = 0;
  private wait: ReturnType<typeof setTimeout> | 0 = 0;
  private idle: ReturnType<typeof setTimeout> | 0 = 0;
  private readonly lose: Lose;
  private readonly stop = new AbortController();

  constructor(
    canvas: Pick<HTMLCanvasElement, 'addEventListener'>,
    gl: Pick<WebGLRenderingContext, 'getExtension'>,
    private readonly hooks: ContextGuardHooks,
    private readonly releaseAfterMs: number | null = null,
    private readonly page: Page = document,
  ) {
    // com o contexto já perdido o navegador não entrega mais a extensão
    this.lose = gl.getExtension('WEBGL_lose_context') as Lose;
    const { signal } = this.stop;
    canvas.addEventListener('webglcontextlost', this.onLost, { signal });
    canvas.addEventListener('webglcontextrestored', this.onRestored, { signal });
    page.addEventListener('visibilitychange', this.onVisibility);
    if (page.hidden) this.onVisibility();
  }

  dispose(): void {
    this.stop.abort();
    this.page.removeEventListener('visibilitychange', this.onVisibility);
    clearTimeout(this.wait);
    clearTimeout(this.idle);
  }

  private readonly onLost = (e: Event): void => {
    e.preventDefault();
    this.gone = true;
    this.told = true;
    if (this.parked) {
      // solta por nós; se a pessoa já voltou, pede de novo (fora do aviso: dentro dele o navegador ainda recusa)
      if (this.wantBack) setTimeout(this.ask, 0);
      return;
    }
    this.hooks.lost(this.hiddenAt === null ? null : performance.now() - this.hiddenAt);
    if (!this.page.hidden) this.expect();
  };

  private readonly onRestored = (): void => {
    this.told = false;
    clearTimeout(this.wait);
    this.wait = 0;
    // fora do aviso: os outros ouvintes da cena (luzes, poço de desenho) ainda vão refazer a parte deles
    setTimeout(() => {
      // devolvida com o jogo escondido: seria tomada outra vez
      if (this.page.hidden) this.park();
      else this.finish();
    }, 0);
  };

  private finish(): void {
    if (this.stop.signal.aborted) return;
    const parked = this.parked;
    this.gone = this.parked = this.wantBack = false;
    this.hooks.back({ parked, ms: Math.round(performance.now() - this.backAt) });
  }

  private park(): void {
    if (this.stop.signal.aborted || !this.lose || this.told) return;
    this.parked = this.gone = true;
    this.lose.loseContext();
  }

  private readonly ask = (): void => {
    if (this.stop.signal.aborted || this.page.hidden) return;
    this.wantBack = false;
    this.lose?.restoreContext();
  };

  /** À vista e sem imagem: começa a contagem. */
  private expect(): void {
    this.backAt = performance.now();
    this.hooks.returning?.();
    clearTimeout(this.wait);
    this.wait = setTimeout(() => {
      this.wait = 0;
      this.hooks.failed();
    }, CONTEXT_RESTORE_WAIT_MS);
  }

  private readonly onVisibility = (): void => {
    clearTimeout(this.idle);
    if (this.page.hidden) {
      this.hiddenAt = performance.now();
      this.wantBack = false;
      clearTimeout(this.wait);
      this.wait = 0;
      if (this.releaseAfterMs !== null)
        this.idle = setTimeout(() => {
          if (this.page.hidden && !this.gone) this.park();
        }, this.releaseAfterMs);
      return;
    }
    this.hiddenAt = null;
    if (!this.gone) return;
    this.expect();
    if (!this.parked) return;
    if (this.told) this.ask();
    else this.wantBack = true;
  };
}
