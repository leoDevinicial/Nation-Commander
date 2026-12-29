import { create } from 'zustand';
import { matchesPlayed } from '../lib/firstGoals.ts';
import { invitePending } from '../lib/invite.ts';
import { skirmishSeen } from './useSkirmishStore.ts';
import { tutorialSeen } from './useTutorialStore.ts';

/**
 * Abertura jogável (29/12, `docs/ABERTURA_JOGAVEL.md`): quem nunca jogou neste aparelho sai do login direto para ela, uma vez.
 * `on`: a partida pedida é a da abertura (vale também para a batalha que vem depois dela).
 */
export const useOpeningStore = create<{ on: boolean }>(() => ({ on: false }));

const KEY = 'nc.opening.v1';
/** Conta mais velha que isto é de quem já conhece o jogo e só trocou de aparelho. */
const NEW_ACCOUNT_MS = 7 * 24 * 3600_000;

function seen(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    // sem armazenamento ela abriria em toda visita
    return true;
  }
}

/** Mostrada uma vez, não volta sozinha, nem para quem pulou. */
export function markOpening(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // sem armazenamento ela nem abre
  }
}

/** `createdAt`: criação da conta (null para convidado). Quem veio por convite de um amigo vai direto para a sala dele. */
export function openingDue(createdAt: string | null, who: { guest: boolean; known: boolean }, now = Date.now()): boolean {
  // conta sem perfil carregado (servidor fora do ar): sem saber se é nova, não abre
  if (!who.guest && !who.known) return false;
  if (seen() || skirmishSeen() || tutorialSeen() || matchesPlayed() > 0 || invitePending()) return false;
  return createdAt === null || now - Date.parse(createdAt) < NEW_ACCOUNT_MS;
}
