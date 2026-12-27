import { create } from 'zustand';
import type { MatchEndInfo, MatchStartInfo, PublicUser, RoomInfo } from '../../shared/protocol.ts';
import type { ConnectionStatus } from '../net/GameClient.ts';
import type { Profile } from '../lib/supabase.ts';

export type Screen = 'auth' | 'manual' | 'menu' | 'lobby' | 'game' | 'profile' | 'settings' | 'credits' | 'rooms' | 'feedback' | 'community' | 'ranking' | 'ranks';

export interface ChatLine {
  id: number;
  from: string;
  text: string;
  system: boolean;
  /** Mensagem do canal dos aliados (05/12); sem o campo, canal de todos. */
  channel?: 'allies';
}

export interface Toast {
  id: number;
  kind: 'info' | 'error';
  text: string;
}

interface AppState {
  screen: Screen;
  /** Usuário autenticado no Supabase (null = não logado ou convidado). */
  authUserId: string | null;
  authEmail: string | null;
  profile: Profile | null;
  guest: { id: string; name: string } | null;
  /** Identidade confirmada pelo servidor de jogo. */
  serverUser: PublicUser | null;
  connStatus: ConnectionStatus;
  connDetail: string | null;
  room: RoomInfo | null;
  match: MatchStartInfo | null;
  matchEnd: MatchEndInfo | null;
  chat: ChatLine[];
  toasts: Toast[];
  /**
   * Abertura animada ao abrir o jogo, antes do login/registro: 'play' cobre tudo (as telas nem montam), 'out' é o fade para
   * a tela seguinte (o manual ou o menu entram por baixo), 'off' sem abertura.
   */
  intro: 'off' | 'play' | 'out';

  setScreen: (s: Screen) => void;
  pushToast: (kind: Toast['kind'], text: string) => void;
  dismissToast: (id: number) => void;
  pushChat: (line: Omit<ChatLine, 'id'>) => void;
}

let seq = 1;

export const useAppStore = create<AppState>((set) => ({
  screen: 'auth',
  authUserId: null,
  authEmail: null,
  profile: null,
  guest: null,
  serverUser: null,
  connStatus: 'idle',
  connDetail: null,
  room: null,
  match: null,
  matchEnd: null,
  chat: [],
  toasts: [],
  // toca toda vez que o jogo é aberto ou recarregado, antes do login/registro (ou da sessão
  // restaurada); voltar ao menu dentro do jogo não repete, porque o estado vive na página
  intro: 'play',

  setScreen: (screen) => set({ screen }),
  pushToast: (kind, text) => {
    const id = seq++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 5000);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  pushChat: (line) => set((s) => ({ chat: [...s.chat.slice(-60), { ...line, id: seq++ }] })),
}));
