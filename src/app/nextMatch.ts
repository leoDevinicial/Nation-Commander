import { gameClient } from '../net/client.ts';
import { isLocal } from '../net/localMode.ts';
import { useAppStore } from '../state/useAppStore.ts';

/**
 * Partida pedida na tela de resultado (27/12): sair de uma partida local leva o jogo de volta ao servidor remoto, então a
 * seguinte só pode nascer depois dessa troca. O menu espera por ela e abre a partida sozinho.
 */
type Next = 'vs_ai' | 'skirmish' | 'tutorial' | 'opening';
const SWITCH_MS = 4000;
let next: Next | null = null;

export function leaveMatch(then: Next | null = null): void {
  next = then;
  gameClient.send({ t: 'leave_room' });
  useAppStore.setState({ screen: 'menu', match: null, matchEnd: null, room: null, chat: [] });
}

/** Fora da partida (Configurações): o menu abre e começa a pedida. */
export function startFromMenu(then: Next): void {
  next = then;
  useAppStore.setState({ screen: 'menu' });
}

/** O menu chama ao abrir; devolve como desistir (o menu fechou). */
export function whenNext(start: (mode: Next) => void): () => void {
  if (!next) return () => undefined;
  const since = performance.now();
  const id = window.setInterval(() => {
    // sem servidor remoto a troca não termina: a partida no aparelho não precisa dele
    if ((isLocal() || gameClient.status !== 'connected') && performance.now() - since < SWITCH_MS) return;
    window.clearInterval(id);
    const mode = next;
    next = null;
    if (mode) start(mode);
  }, 120);
  return () => window.clearInterval(id);
}
