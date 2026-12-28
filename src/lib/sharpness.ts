import { currentDeviceClass } from '../game/perf/device.ts';

/**
 * Nitidez no celular (28/12, `docs/NITIDEZ_NO_CELULAR.md`). A tela de um celular tem 2 a 3 pixels por pixel CSS, e o jogo desenhava 1:
 * a imagem saía esticada, com serrilhado. O teto agora sai da tela do aparelho, por um total de pixels, e não por um número fixo: a tela
 * pequena, onde o pixel aparece mais, ganha mais; a grande não estoura a placa.
 */
export interface ScreenInfo {
  dpr: number;
  /** Tela em px CSS. */
  width: number;
  height: number;
  /** `navigator.deviceMemory` (GB); o Safari não informa. */
  memoryGb?: number | undefined;
}

/** Total de pixels por quadro no melhor nível: perto de 2× num celular comum. */
export const SHARP_PIXELS = { match: 1_300_000, menu: 750_000 };
const MAX = { match: 2, menu: 1.5 };

/** Aparelho com muito pouca memória: fica como era, sem suavização de bordas nem resolução extra. */
export const tightMemory = (s: Pick<ScreenInfo, 'memoryGb'>): boolean => s.memoryGb !== undefined && s.memoryGb <= 2;

/** Maior densidade de desenho que vale tentar neste celular (nunca abaixo de `cap`, a do preset, nem acima da tela). */
export function sharpRatio(s: ScreenInfo, cap: number, use: 'match' | 'menu' = 'match'): number {
  const base = Math.min(s.dpr, cap);
  if (tightMemory(s)) return base;
  const fit = Math.sqrt(SHARP_PIXELS[use] / Math.max(1, s.width * s.height));
  return Math.max(base, Math.min(s.dpr, MAX[use], fit));
}

/** Degraus acima da densidade do preset, até `top`: poucos e parecidos, porque cada um é provado antes de ficar. */
export function sharpSteps(rest: number, top: number): number[] {
  if (top < rest * 1.1) return [];
  const n = Math.max(1, Math.min(3, Math.round(Math.log(top / rest) / Math.log(1.27))));
  return Array.from({ length: n }, (_, i) => rest * (top / rest) ** ((i + 1) / n));
}

/** Tela deste aparelho, ou null fora do celular (no computador nada muda). */
export function phoneScreen(): ScreenInfo | null {
  if (typeof window === 'undefined' || currentDeviceClass() !== 'mobile') return null;
  return {
    dpr: window.devicePixelRatio || 1,
    width: window.screen?.width || window.innerWidth,
    height: window.screen?.height || window.innerHeight,
    memoryGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  };
}

/** Densidade e suavização das cenas de menu (planeta e globo da diplomacia). */
export function menuSharpness(profile: { pixelRatioCap: number; antialias: boolean }): { ratio: number; antialias: boolean } {
  const s = phoneScreen();
  return s ? { ratio: sharpRatio(s, profile.pixelRatioCap, 'menu'), antialias: profile.antialias || !tightMemory(s) } : { ratio: profile.pixelRatioCap, antialias: profile.antialias };
}

/** Diz uma única vez que o ritmo não está bom: mais da metade dos últimos 40 quadros acima de 24 ms. */
export class PaceGuard {
  private n = 0;
  private late = 0;
  private done = false;

  slow(ms: number): boolean {
    // pausa longa (aba oculta, carregamento) não é ritmo
    if (this.done || ms > 250) return false;
    if (ms > 24) this.late++;
    if (++this.n < 40) return false;
    const bad = this.late > 20;
    this.n = this.late = 0;
    this.done = bad;
    return bad;
  }
}
