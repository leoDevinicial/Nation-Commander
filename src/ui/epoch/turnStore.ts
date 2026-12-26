import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { EPOCH_TURN, type MatchStartInfo } from '../../../shared/protocol.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { sceneSeen, type Scene } from './cinema.ts';

/**
 * Virada de 1914 para 1939 na tela (25/12; a partida fica parada no servidor, `Room.startEpochTurn`). `choice`: o jogador
 * escolhe o país da Segunda, ou espera quem está escolhendo; `show`: o filme (ou a cena no mapa-múndi, se ele não tocar);
 * `replay`: a cena do mapa revista pela ficha do país, sem mexer na partida.
 */
export interface TurnState {
  phase: 'choice' | 'show' | 'replay' | null;
  options: string[];
  /** Prazo da fase: da escolha, ou de quando a partida volta mesmo com o filme na tela. */
  until: number;
  /** País do jogador antes e depois. */
  from: string;
  to: string;
  /** Fim do filme: o jogo já aparece atrás das facetas (a abertura de 1939 começa) e a partida pode voltar. */
  open: boolean;
  /** Filme na tela toda: a cena 3D não precisa ser desenhada. */
  still: boolean;
}
const NONE: TurnState = { phase: null, options: [], until: 0, from: '', to: '', open: false, still: false };

export const useTurnStore = create<TurnState>(() => NONE);
export const endTurn = (): void => useTurnStore.setState(NONE);

/**
 * Pular só da segunda vez em diante (26/12, decisão do responsável). A exceção é a partida já ter voltado (aba escondida,
 * rede lenta): ninguém fica preso no filme com o país em jogo.
 */
export function useMaySkip(scene: Scene): boolean {
  const { phase, until } = useTurnStore();
  const [seen] = useState(() => sceneSeen(scene));
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (phase !== 'show') return;
    const id = setTimeout(() => setLate(true), Math.max(0, until - Date.now()));
    return () => clearTimeout(id);
  }, [phase, until]);
  return phase === 'replay' || seen || late;
}

/** A tela já está coberta quando os países trocam: a pele da interface muda sem ninguém ver a troca. */
const COVER_MS = 700;

export function epochChoice(options: string[], secondsLeft: number): void {
  useTurnStore.setState({ ...NONE, phase: 'choice', options, until: Date.now() + secondsLeft * 1000 });
}

export function epochTurn(players: { slot: number; countryId: string }[], day: number): void {
  const match = useAppStore.getState().match;
  if (!match) return;
  const mine = (list: readonly { slot: number; countryId: string }[]) => list.find((p) => p.slot === match.yourSlot)?.countryId ?? '';
  useTurnStore.setState({ ...NONE, phase: 'show', until: Date.now() + EPOCH_TURN.showMs, from: mine(match.players), to: mine(players) });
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
