import { create } from 'zustand';
import type { Fact, Legend } from '../../shared/sim/chronicle.ts';
import { useSettingsStore } from './useSettingsStore.ts';

/** Jornal da partida e tropas com história (27/12, `docs/DIARIO_DA_PARTIDA.md`). */
interface ChronicleState {
  /** Tudo o que já saiu, na ordem em que saiu. */
  facts: Fact[];
  /** Notícias novas esperando a vez na tela. */
  queue: Fact[];
  open: boolean;
  /** Tropas próprias com nome, pelo id da unidade (ou da base, para a esquadrilha). */
  legends: ReadonlyMap<number, Legend>;
  /** Foto do campo no último instante, para a edição do fim. */
  photo: HTMLCanvasElement | null;
  onNews: (facts: Fact[], all: boolean) => void;
  onLegends: (list: Legend[], all: boolean) => void;
  next: () => void;
  setOpen: (open: boolean) => void;
  reset: () => void;
}

const EMPTY: ReadonlyMap<number, Legend> = new Map();

export const useChronicleStore = create<ChronicleState>((set) => ({
  facts: [],
  queue: [],
  open: false,
  legends: EMPTY,
  photo: null,
  onNews: (facts, all) =>
    set((s) => {
      if (all) return { facts, queue: [] };
      const fresh = facts.filter((f) => !s.facts.some((x) => x.id === f.id));
      return { facts: [...s.facts, ...fresh], queue: useSettingsStore.getState().matchNews ? [...s.queue, ...fresh].slice(-3) : [] };
    }),
  onLegends: (list, all) => set((s) => ({ legends: new Map([...(all ? [] : s.legends), ...list.map((l) => [l.id, l] as const)]) })),
  next: () => set((s) => ({ queue: s.queue.slice(1) })),
  setOpen: (open) => set({ open, ...(open ? { queue: [] } : {}) }),
  reset: () => set({ facts: [], queue: [], open: false, legends: EMPTY, photo: null }),
}));

/** Tropa própria com nome e ainda em campo. */
export const legendOf = (id: number): Legend | undefined => {
  const l = useChronicleStore.getState().legends.get(id);
  return l && l.lost === undefined ? l : undefined;
};
