import { create } from 'zustand';
import { canAfford, RESOURCE_LABELS, RESOURCE_TYPES, type BuildingType, type Cost, type Stockpile } from '../../shared/sim/config.ts';

/**
 * Primeira partida contra a IA (29/12, `docs/PRIMEIRA_PARTIDA.md`): quem está começando joga no Fácil e vê três objetivos, um de cada
 * vez. A serraria vem primeiro porque só custa suprimentos: sem ela, a madeira do começo paga uma fazenda e nunca chega à Base Militar.
 */
export const GOALS = ['sawmill', 'farm', 'barracks'] as const satisfies readonly BuildingType[];
export type GoalType = (typeof GOALS)[number];

const KEY = 'nc.goals.v1';
/** Contagem de visitas e partidas do aparelho (`clientDiag.ts`). */
const COUNT_KEY = 'nc.kapcount.v1';
/** Quem já jogou mais que isto não está começando. */
const FIRST_MATCHES = 3;

/** Partidas já abertas neste aparelho; sem armazenamento, ninguém é tratado como novato. */
export function matchesPlayed(): number {
  try {
    return (JSON.parse(localStorage.getItem(COUNT_KEY) ?? 'null') as { matches?: number } | null)?.matches ?? 0;
  } catch {
    return Infinity;
  }
}

function goalsClosed(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return true;
  }
}

/** Concluídos ou dispensados: não voltam. */
export function closeGoals(): void {
  try {
    localStorage.setItem(KEY, 'done');
  } catch {
    // sem armazenamento eles nem aparecem
  }
}

/** `counted`: a partida em curso já entrou na conta. */
export const isRookie = (counted = false): boolean => !goalsClosed() && matchesPlayed() < FIRST_MATCHES + (counted ? 1 : 0);

/** O primeiro objetivo ainda aberto; null com tudo feito. Serraria e fazenda valem ao começar a obra, a Base Militar só pronta. */
export function currentGoal(own: readonly { type: BuildingType; progress: number }[]): GoalType | null {
  return GOALS.find((g) => !own.some((b) => b.type === g && (g !== 'barracks' || b.progress >= 1))) ?? null;
}

/** O recurso que mais falta para pagar a obra, ou null se já dá. */
export function missing(have: Stockpile, cost: Cost): { label: string; have: number; need: number } | null {
  if (canAfford(have, cost)) return null;
  let out: { label: string; have: number; need: number } | null = null;
  for (const r of RESOURCE_TYPES) {
    const need = cost[r] ?? 0;
    if (have[r] < need && (!out || have[r] / need < out.have / out.need)) out = { label: RESOURCE_LABELS[r], have: Math.floor(have[r]), need };
  }
  return out;
}

/** O cartão está na tela? Os avisos da partida descem para não ficar atrás dele. */
export const useGoalsShown = create<{ on: boolean }>(() => ({ on: false }));

/** Objetivo na tela agora, para o relatório dizer onde a pessoa parou ("objetivo 2/3"). */
let shown = 0;
export const noteGoal = (n: number): void => void (shown = n);
export const goalStep = (): string => (shown ? `, objetivo ${shown}/${GOALS.length}` : '');

/** Dificuldade Fácil na próxima sala contra a IA criada pelo menu; o jogador troca quando quiser. */
let easyNext = false;
export const askEasy = (): void => void (easyNext = isRookie());
export const takeEasy = (): boolean => {
  const v = easyNext;
  easyNext = false;
  return v;
};
