import { useAppStore } from '../state/useAppStore.ts';
import { gameClient } from './client.ts';

/** Sai da sala e volta ao menu (de quem já foi derrotado: não há mais nada a render). */
export function leaveMatch(): void {
  gameClient.send({ t: 'leave_room' });
  useAppStore.setState({ screen: 'menu', match: null, matchEnd: null, room: null, chat: [] });
}
