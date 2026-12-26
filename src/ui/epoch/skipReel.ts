/** Botão de pular em película (`EpochSkip`): quanto já foi segurado (0 a 1) e quanto o filme andou, em px. */
export interface Reel {
  held: number;
  run: number;
}
/** Tempo segurando até pular, e o de rebobinar tudo quando solta. */
export const HOLD_SECONDS = 1;
export const REWIND_SECONDS = 0.35;

export function reelStep(r: Reel, dt: number, down: boolean, over: boolean): Reel {
  // engasgo da página nunca pula sozinho
  const d = Math.min(0.1, Math.max(0, dt));
  const held = Math.min(1, Math.max(0, r.held + (down ? d / HOLD_SECONDS : -d / REWIND_SECONDS)));
  const speed = down ? 60 + 340 * held : held > 0 ? -420 * held - 40 : over ? 16 : 0;
  return { held, run: r.run + speed * d };
}

/** Contagem dos rolos antigos: 3, 2, 1. */
export const reelCount = (held: number): number => 3 - Math.min(2, Math.floor(held * 3));
