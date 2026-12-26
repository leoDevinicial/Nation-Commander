import type { RadarFrame } from './radarScene.ts';

/**
 * Ponte entre a abertura e o fundo do menu: a cena é uma só e quem a desenha é o `GlobeBackdrop`, do primeiro quadro da mesa de
 * radar ao planeta do menu. A `IntroOverlay` só marca os tempos e recebe cada quadro para posicionar etiquetas e letras.
 */
export const stage: {
  /** `performance.now()` do começo da abertura e da saída; `null` = ainda não */
  start: number | null;
  /** termina quando a placa já compilou, recebeu e desenhou tudo uma vez: só então a abertura começa a contar */
  ready: Promise<void> | null;
  out: number | null;
  /** a placa não deu conta (sem WebGL 2): a abertura mostra o radar simples */
  failed: boolean;
  onFrame: ((frame: RadarFrame) => void) | null;
  onFail: (() => void) | null;
} = { start: null, ready: null, out: null, failed: false, onFrame: null, onFail: null };
