import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EPOCH_TURN } from '../../shared/protocol.ts';
import { HOLD_SECONDS, reelCount, reelStep, type Reel } from '../ui/epoch/skipReel.ts';
import { CUES, FACETS, FILM_END, STALL_MS, STILL, cueAt, facetAlpha, facetsFor } from '../ui/epoch/cinema.ts';

describe('filme da virada (1914 → 1939)', () => {
  it('legendas nas quatro línguas, em ordem e dentro do vídeo', () => {
    let last = 0;
    for (const c of CUES) {
      expect(c.from).toBeGreaterThanOrEqual(last);
      expect(c.to).toBeGreaterThan(c.from + 1.5);
      last = c.to;
      for (const q of [c.text, c.sub]) if (q) expect(q.every((s) => s.trim().length > 0) && q.length === 4).toBe(true);
    }
    expect(last).toBeLessThanOrEqual(FILM_END);
    expect(cueAt(0)).toBe(-1);
    expect(cueAt(1)).toBe(0);
    expect(cueAt(10)).toBe(-1);
    expect(cueAt(CUES.at(-1)!.to)).toBe(-1);
  });

  it('a rua de 1918 e o B-17 filmado na guerra não levam data', () => {
    // rua de Nova York: 26,1–29,1 s; B-17 de arquivo: 48–51,4 s
    for (const [a, b] of [
      [26.12, 29.12],
      [48, 51.4],
    ] as const)
      for (const c of CUES) if (c.from < b && c.to > a) expect(c.text.some((s) => /\d/.test(s))).toBe(false);
  });

  it('as facetas cobrem a tela toda na hora em que o jogo volta por baixo, e somem no fim', () => {
    for (const [w, h] of [
      [1920, 1080],
      [390, 844],
      [844, 390],
    ] as const) {
      const facets = facetsFor(w, h);
      const area = facets.reduce((s, { pts: [ax, ay, bx, by, cx, cy] }) => s + Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2, 0);
      expect(area / (w * h)).toBeCloseTo(1, 2);
      expect(facets.length).toBeLessThan(1600);
      for (const f of facets) {
        expect(facetAlpha(f, FACETS.from - 0.01)).toBe(0);
        expect(facetAlpha(f, FACETS.full)).toBeGreaterThan(0.97);
        expect(facetAlpha(f, FACETS.gone)).toBeLessThan(0.03);
      }
    }
  });

  it('a cena 3D volta a ser desenhada antes de aparecer, e o prazo do servidor cobre a espera, o filme e as facetas', () => {
    expect(STILL.to).toBeLessThan(FACETS.from);
    expect(FACETS.full).toBeLessThan(FILM_END);
    expect(EPOCH_TURN.showMs).toBeGreaterThan(FACETS.gone * 1000 + 2 * STALL_MS);
  });
});

describe('pular o filme da virada', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.resetModules();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('só depois de visto uma vez, e continua valendo na visita seguinte', async () => {
    const a = await import('../ui/epoch/cinema.ts');
    expect(a.sceneSeen('film')).toBe(false);
    a.markSceneSeen('film');
    expect(a.sceneSeen('film')).toBe(true);
    vi.resetModules();
    const b = await import('../ui/epoch/cinema.ts');
    expect(b.sceneSeen('film')).toBe(true);
  });

  it('quem só viu a cena do mapa ainda não viu o filme', async () => {
    const { markSceneSeen, sceneSeen } = await import('../ui/epoch/cinema.ts');
    markSceneSeen('map');
    expect(sceneSeen('film')).toBe(false);
  });

  it('sem armazenamento no navegador, vale para a visita e não quebra', async () => {
    vi.stubGlobal('localStorage', undefined);
    const { markSceneSeen, sceneSeen } = await import('../ui/epoch/cinema.ts');
    expect(sceneSeen('film')).toBe(false);
    markSceneSeen('film');
    expect(sceneSeen('film')).toBe(true);
  });
});

describe('botão de pular em película', () => {
  const hold = (r: Reel, seconds: number, down: boolean): Reel => {
    for (let t = 0; t < seconds; t += 1 / 60) r = reelStep(r, 1 / 60, down, false);
    return r;
  };
  it('segurar até o fim pula, contando 3, 2, 1', () => {
    expect([0, 0.34, 0.67, 1].map(reelCount)).toEqual([3, 2, 1, 1]);
    expect(hold({ held: 0, run: 0 }, HOLD_SECONDS * 0.8, true).held).toBeLessThan(1);
    expect(hold({ held: 0, run: 0 }, HOLD_SECONDS + 0.05, true).held).toBe(1);
  });
  it('soltar antes rebobina, e um engasgo da página não pula sozinho', () => {
    const half = hold({ held: 0, run: 0 }, HOLD_SECONDS / 2, true);
    const back = hold(half, 0.5, false);
    expect(back.held).toBe(0);
    expect(back.run).toBeLessThan(half.run);
    expect(reelStep({ held: 0, run: 0 }, 5, true, false).held).toBeLessThan(0.15);
  });
});
