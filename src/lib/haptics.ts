import { useSettingsStore } from '../state/useSettingsStore.ts';

/**
 * Resposta na mão (Mobile Update, 28/12): vibração curtíssima que confirma o toque no instante dele, antes de o servidor responder. Só no
 * toque, só em ação do próprio jogador, e desligável nas Configurações. O iPhone não deixa a página vibrar: lá não acontece nada.
 */
const PATTERN = { step: 4, select: 7, order: 12, place: [10, 26, 14], deny: [16, 40, 16] } as const;
export type Haptic = keyof typeof PATTERN;

export function haptic(kind: Haptic): void {
  if (!useSettingsStore.getState().haptics || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  const p = PATTERN[kind];
  navigator.vibrate(typeof p === 'number' ? p : [...p]);
}
