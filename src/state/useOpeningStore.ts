import { create } from 'zustand';
import { matchesPlayed } from '../lib/firstGoals.ts';
import { invitePending } from '../lib/invite.ts';
import { skirmishSeen } from './useSkirmishStore.ts';
import { tutorialSeen } from './useTutorialStore.ts';

/**
 * Abertura jogável (29/12, `docs/ABERTURA_JOGAVEL.md`): quem nunca jogou neste aparelho sai do login direto para ela, uma vez.
 * `on`: a partida pedida é a da abertura (vale também para a batalha que vem depois dela).
 * `battle`: quem já joga pediu a Batalha Rápida e a encontrou no caminho; pular leva à batalha, não ao menu.
 */
export const useOpeningStore = create<{ on: boolean; battle: boolean }>(() => ({ on: false, battle: false }));

const KEY = 'nc.opening.v1';
/** A abertura com os três rostos (3.10): marca própria, para quem viu a 3.9.0, só com voz e mapa, também a encontrar uma vez. */
const FACES_KEY = 'nc.opening.faces';
/** Sem espaço para gravar a marca, ao menos não se repete nesta visita: pular voltaria a ela para sempre. */
let shown = false;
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
  shown = true;
  try {
    localStorage.setItem(KEY, '1');
    localStorage.setItem(FACES_KEY, '1');
  } catch {
    // sem armazenamento ela nem abre
  }
}

/** Quem já joga (3.10.2) encontra a abertura uma vez, ao pedir a Batalha Rápida. */
export function openingOnBattle(): boolean {
  if (shown) return false;
  try {
    return localStorage.getItem(FACES_KEY) === null;
  } catch {
    return false;
  }
}

/** `createdAt`: criação da conta (null para convidado). Quem veio por convite de um amigo vai direto para a sala dele. */
export function openingDue(createdAt: string | null, who: { guest: boolean; known: boolean }, now = Date.now()): boolean {
  // conta sem perfil carregado (servidor fora do ar): sem saber se é nova, não abre
  if (!who.guest && !who.known) return false;
  if (seen() || skirmishSeen() || tutorialSeen() || matchesPlayed() > 0 || invitePending()) return false;
  return createdAt === null || now - Date.parse(createdAt) < NEW_ACCOUNT_MS;
}
