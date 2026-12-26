/**
 * Rotação automática do globo do menu (rad/s): a original (0,08) +5% e depois +10%, uma volta a
 * cada ~68 s. Começa com aceleração suave (SPIN_RAMP) para não "dar um tranco" ao aparecer.
 */
export const SPIN = 0.08 * 1.05 * 1.1;
/** Segundos até o globo atingir a velocidade de cruzeiro. */
export const SPIN_RAMP = 1.6;
/** Com "reduzir movimento" o globo continua girando, mas a 1/4 da velocidade (~5 min por volta). */
export const REDUCED_SPIN_FACTOR = 0.25;

export type GlobeLayout = 'hero' | 'center';

/**
 * Enquadramento por formato de tela: em telas largas (hero) o globo fica à direita do menu;
 * em retrato estreito ele vira um horizonte planetário na parte de baixo; nos demais casos,
 * centralizado. Retorna o raio aparente em px e o deslocamento do centro em px.
 */
export function globeFraming(layout: GlobeLayout, w: number, h: number): { radiusPx: number; offsetX: number; offsetY: number } {
  const aspect = w / h;
  if (layout === 'hero' && w >= 768 && aspect > 1.2) {
    return { radiusPx: (w >= 1280 ? 0.4 : 0.36) * h, offsetX: w * (w >= 1280 ? 0.2 : 0.25), offsetY: 0 };
  }
  if (aspect < 0.87 && w < 900) return { radiusPx: 0.95 * w, offsetX: 0, offsetY: h * 0.5 };
  return { radiusPx: 0.36 * Math.min(w, h), offsetX: 0, offsetY: 0 };
}
