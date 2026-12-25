import { create } from 'zustand';
import type { MatchStartInfo } from '../../../shared/protocol.ts';
import { useAppStore } from '../../state/useAppStore.ts';

/**
 * Virada de 1914 para 1939 na tela (25/12; a partida fica parada no servidor, `Room.startEpochTurn`). `choice`: o jogador
 * escolhe o país da Segunda, ou espera quem está escolhendo; `show`: a cena no mapa-múndi; `replay`: a mesma cena revista
 * pelo mapa, sem mexer na partida.
 */
export interface TurnState {
  phase: 'choice' | 'show' | 'replay' | null;
  options: string[];
  until: number;
  /** País do jogador antes e depois. */
  from: string;
  to: string;
}
const NONE: TurnState = { phase: null, options: [], until: 0, from: '', to: '' };

export const useTurnStore = create<TurnState>(() => NONE);
export const endTurn = (): void => useTurnStore.setState(NONE);

/** A tela já está coberta quando os países trocam: a pele da interface muda sem ninguém ver a troca. */
const COVER_MS = 700;

export function epochChoice(options: string[], secondsLeft: number): void {
  useTurnStore.setState({ ...NONE, phase: 'choice', options, until: Date.now() + secondsLeft * 1000 });
}

export function epochTurn(players: { slot: number; countryId: string }[], day: number): void {
  const match = useAppStore.getState().match;
  if (!match) return;
  const mine = (list: readonly { slot: number; countryId: string }[]) => list.find((p) => p.slot === match.yourSlot)?.countryId ?? '';
  useTurnStore.setState({ phase: 'show', options: [], until: 0, from: mine(match.players), to: mine(players) });
  setTimeout(() => {
    const now = useAppStore.getState().match;
    if (now?.seed === match.seed) useAppStore.setState({ match: withCountries(now, players, day) });
  }, COVER_MS);
}

/** A mesma partida com os países da época nova; a cena 3D continua (`GameScreen` só a refaz numa partida nova). */
export function withCountries(match: MatchStartInfo, players: readonly { slot: number; countryId: string }[], since: number | undefined): MatchStartInfo {
  const of = new Map(players.map((p) => [p.slot, p.countryId]));
  return { ...match, players: match.players.map((p) => ({ ...p, countryId: of.get(p.slot) ?? p.countryId })), ...(since !== undefined ? { epochSince: since } : {}) };
}
