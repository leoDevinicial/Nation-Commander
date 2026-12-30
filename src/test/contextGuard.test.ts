import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTEXT_RESTORE_WAIT_MS, ContextGuard, RELEASE_HIDDEN_MS } from '../game/perf/contextGuard.ts';

/** Canvas e página de mentira que seguem as regras do navegador: a volta só pode ser pedida depois do aviso da perda. */
function setup(releaseAfterMs: number | null = null) {
  const canvas = new EventTarget();
  const page = Object.assign(new EventTarget(), { hidden: false });
  const log: string[] = [];
  let lost = false;
  let told = false;
  let ours = false;
  /** O sistema toma a imagem e, como faz o Chrome, a devolve logo se o jogo aceitou (`preventDefault`). */
  const take = (giveBack = true): void => {
    lost = true;
    ours = false;
    const e = new Event('webglcontextlost', { cancelable: true });
    canvas.dispatchEvent(e);
    told = true;
    if (giveBack && e.defaultPrevented) setTimeout(give, 1000);
  };
  const give = (): void => {
    lost = told = false;
    canvas.dispatchEvent(new Event('webglcontextrestored'));
  };
  const ext = {
    loseContext() {
      log.push('solta');
      lost = ours = true;
      setTimeout(() => {
        canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
        told = true;
      }, 0);
    },
    restoreContext() {
      if (!lost || !ours || !told) return void log.push('pedido recusado');
      setTimeout(give, 5);
    },
  };
  const guard = new ContextGuard(
    canvas as unknown as HTMLCanvasElement,
    { getExtension: () => ext } as unknown as WebGLRenderingContext,
    {
      lost: (h) => log.push(h === null ? 'perdeu à vista' : 'perdeu escondido'),
      back: ({ parked }) => log.push(parked ? 'voltou (solta)' : 'voltou'),
      failed: () => log.push('falhou'),
    },
    releaseAfterMs,
    page as unknown as Document,
  );
  const hide = (v: boolean): void => {
    page.hidden = v;
    page.dispatchEvent(new Event('visibilitychange'));
  };
  return { guard, take, hide, log, isLost: () => lost };
}

describe('guarda da imagem 3D (30/12)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('escondido, não disputa a placa: solta uma vez e só pede de volta quando a pessoa volta', () => {
    const s = setup();
    s.hide(true);
    vi.advanceTimersByTime(200_000);
    s.take();
    vi.advanceTimersByTime(600_000);
    expect(s.log).toEqual(['perdeu escondido', 'solta']);
    expect(s.isLost()).toBe(true);
    s.hide(false);
    vi.advanceTimersByTime(100);
    expect(s.log).toEqual(['perdeu escondido', 'solta', 'voltou (solta)']);
    vi.advanceTimersByTime(60_000);
    expect(s.log).not.toContain('falhou');
  });

  it('no celular, escondido por muito tempo, solta a imagem antes de o sistema tomar', () => {
    const s = setup(RELEASE_HIDDEN_MS);
    s.hide(true);
    vi.advanceTimersByTime(RELEASE_HIDDEN_MS - 10);
    s.hide(false);
    expect(s.log).toEqual([]);
    s.hide(true);
    vi.advanceTimersByTime(RELEASE_HIDDEN_MS + 10);
    expect(s.log).toEqual(['solta']);
    s.hide(false);
    vi.advanceTimersByTime(100);
    expect(s.log).toEqual(['solta', 'voltou (solta)']);
  });

  it('volta antes de o navegador avisar da perda: espera o aviso para pedir', () => {
    const s = setup(RELEASE_HIDDEN_MS);
    s.hide(true);
    vi.advanceTimersByTime(RELEASE_HIDDEN_MS);
    s.hide(false);
    vi.advanceTimersByTime(100);
    expect(s.log).toEqual(['solta', 'voltou (solta)']);
  });

  it('escondeu de novo antes de a imagem chegar: solta outra vez e volta na próxima', () => {
    const s = setup(RELEASE_HIDDEN_MS);
    s.hide(true);
    vi.advanceTimersByTime(RELEASE_HIDDEN_MS + 10);
    s.hide(false);
    s.hide(true);
    vi.advanceTimersByTime(1000);
    expect(s.isLost()).toBe(true);
    s.hide(false);
    vi.advanceTimersByTime(100);
    expect(s.isLost()).toBe(false);
    expect(s.log.at(-1)).toBe('voltou (solta)');
    expect(s.log).not.toContain('falhou');
  });

  it('a contagem de "não voltou" só corre com o jogo à vista', () => {
    const s = setup();
    s.take(false);
    s.hide(true);
    vi.advanceTimersByTime(CONTEXT_RESTORE_WAIT_MS * 5);
    expect(s.log).toEqual(['perdeu à vista']);
    s.hide(false);
    vi.advanceTimersByTime(CONTEXT_RESTORE_WAIT_MS + 10);
    expect(s.log).toEqual(['perdeu à vista', 'falhou']);
  });

  it('partida fechada sem a imagem: a contagem morre com a cena', () => {
    const s = setup();
    s.take(false);
    s.guard.dispose();
    vi.advanceTimersByTime(60_000);
    expect(s.log).toEqual(['perdeu à vista']);
  });

  it('à vista, a queda curta volta sozinha', () => {
    const s = setup();
    s.take();
    vi.advanceTimersByTime(20_000);
    expect(s.log).toEqual(['perdeu à vista', 'voltou']);
  });
});
