import { create } from 'zustand';
import type { SkirmishView } from '../../shared/skirmish/script.ts';

/** Momento atual da Primeira Batalha (27/12), como o servidor manda; null fora dela. */
export const useSkirmishStore = create<{ view: SkirmishView | null; set: (view: SkirmishView | null) => void }>((set) => ({
  view: null,
  set: (view) => set({ view }),
}));

const KEY = 'nc.skirmish.v1';

/** A Primeira Batalha já foi jogada neste aparelho? */
export function skirmishSeen(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return true;
  }
}

export function markSkirmish(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // sem armazenamento: o convite volta na próxima visita
  }
}
