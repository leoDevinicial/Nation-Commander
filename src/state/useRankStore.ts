import { create } from 'zustand';
import type { ServerMessage } from '../../shared/protocol.ts';
import { rankProgress, type RankGain, type RankView } from '../../shared/rank.ts';
import { useAppStore } from './useAppStore.ts';

/**
 * Patente do jogador na tela (27/12, `docs/PATENTES.md`). Quem conta é o servidor; aqui fica a última que ele mandou, também
 * guardada no aparelho, para o menu já abrir com ela (e a mostrar enquanto a partida contra a IA roda no navegador).
 */
interface RankState {
  view: RankView | null;
  /** O servidor conectado tem patentes (ele manda a do jogador sozinho, logo na entrada). */
  serverHas: boolean;
  /** O que a última partida entre jogadores rendeu (some quando outra começa). */
  gain: RankGain | null;
  /** Patente que o jogador já viu ser comemorada; menor que a atual = há uma nova para mostrar. */
  seen: number;
  markSeen: () => void;
}

const KEY = 'nc.rank.v1';
interface Saved {
  user: string;
  view: RankView;
  seen: number;
}

function load(user: string | null): Pick<RankState, 'view' | 'seen'> {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    if (user && s?.user === user && typeof s.view?.exp === 'number') return { view: s.view, seen: s.seen };
  } catch {
    // sem armazenamento ou guardado estragado: espera o servidor
  }
  return { view: null, seen: 0 };
}

function save(): void {
  const user = useAppStore.getState().authUserId;
  const { view, seen } = useRankStore.getState();
  if (!user || !view) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ user, view, seen } satisfies Saved));
  } catch {
    // sem armazenamento: vale só nesta página
  }
}

export const useRankStore = create<RankState>((set, get) => ({
  ...load(useAppStore.getState().authUserId),
  serverHas: false,
  gain: null,
  markSeen: () => {
    const { view, seen } = get();
    const now = view ? rankProgress(view.exp).rank.index : 0;
    if (now === seen) return;
    set({ seen: now });
    save();
  },
}));

// trocou de conta (ou saiu): nunca mostrar a patente de outra pessoa
useAppStore.subscribe((s, before) => {
  if (s.authUserId !== before.authUserId) useRankStore.setState({ ...load(s.authUserId), gain: null });
});

export function onRankMessage(msg: Extract<ServerMessage, { t: 'rank' }>): void {
  useRankStore.setState({
    serverHas: true,
    ...(msg.view ? { view: msg.view } : {}),
    ...(msg.gain ? { gain: msg.gain } : {}),
  });
  save();
}
