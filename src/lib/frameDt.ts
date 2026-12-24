/** Passo máximo de um quadro (s): depois de perder o foco, a cena não salta. */
export const MAX_FRAME_DT = 0.1;

/**
 * Passo do quadro em segundos, nunca negativo (24/12). O horário que o navegador passa ao quadro é o do começo dele, e
 * pode ser anterior ao `performance.now()` lido quando a cena foi criada. Com o carregamento pesado, o primeiro passo
 * saía negativo, às vezes de vários segundos: o clarão do relâmpago crescia em vez de apagar (partida lavada no começo)
 * e a câmera de abertura era jogada para longe.
 */
export const frameDt = (now: number, last: number): number => Math.min(Math.max(0, now - last) / 1000, MAX_FRAME_DT);
