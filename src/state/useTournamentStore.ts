import { create } from 'zustand';
import type { TournamentInfo } from '../../shared/tournament.ts';
import { t } from '../i18n/index.ts';
import { useAppStore } from './useAppStore.ts';

/** Torneio diário (07/12): o último estado que o servidor mandou (null antes do primeiro pedido). */
interface TournamentState {
  info: TournamentInfo | null;
  /** Dia em que o aviso "a sala abriu" já foi dado (um por dia). */
  notified: string | null;
  /** O servidor conectado conhece o torneio (1.8.5+; um servidor antigo responderia "Mensagem inválida"). */
  serverHas: boolean;
  set: (p: Partial<Omit<TournamentState, 'set'>>) => void;
}

export const useTournamentStore = create<TournamentState>((set) => ({
  info: null,
  notified: null,
  serverHas: false,
  set: (p) => set(p),
}));

/** Versão do servidor (do `welcome`) a partir da qual há torneio diário. */
export function serverKnowsTournament(version: string): boolean {
  const [a = 0, b = 0, c = 0] = version.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return a * 1e6 + b * 1e3 + c >= 1_008_005;
}

/** Estado novo do servidor; avisa (uma vez por dia) quando a sala abre para quem se inscreveu. */
export function onTournamentInfo(info: TournamentInfo): void {
  const st = useTournamentStore.getState();
  st.set({ info });
  if (info.phase !== 'open' || !info.signedUp || st.notified === info.day) return;
  st.set({ notified: info.day });
  const app = useAppStore.getState();
  // já na sala (ou jogando): o aviso não tem mais o que pedir
  if (app.screen === 'game' || app.screen === 'lobby') return;
  app.pushToast('info', 'A sala do torneio abriu: entre pelo cartão do torneio no menu.');
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden)
      new Notification(t('Torneio diário: a sala abriu'), { body: t('Entre agora no Nations Commander: a partida começa em 15 minutos.'), tag: `nc-torneio-${info.day}` });
  } catch {
    // sem notificação do sistema: o aviso na tela basta
  }
}

