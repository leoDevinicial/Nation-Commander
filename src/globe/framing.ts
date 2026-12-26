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
