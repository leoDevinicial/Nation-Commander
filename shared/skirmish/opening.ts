/**
 * Abertura jogável (29/12, `docs/ABERTURA_JOGAVEL.md`): o primeiro minuto e meio de quem nunca jogou, por cima da Batalha Rápida.
 * Uma cena curta, três ordens (atacar, olhar o mapa, chamar reforços), a primeira onda e a escolha do que fazer depois.
 * Aqui ficam os números e os textos; quem conduz é `server/skirmish/Opening.ts`.
 *
 * Regra de escrita: uma ordem por passo, em uma linha. O jeito de dar a ordem (mouse ou dedo) é da tela.
 */
import type { Force } from './script.ts';

export const OPENING_STEPS = ['scene', 'order', 'look', 'reinforce', 'stand', 'choice'] as const;
export type OpeningStep = (typeof OPENING_STEPS)[number];

export const OPENING = {
  /** Patrulha da cena: nasce a `from` células da base, marcha até `to` e espera ali a primeira ordem do jogador. */
  patrol: { force: { infantry: 4 } as Force, from: 33, to: 21 },
  /** A patrulha só marcha quando a cena aparece na tela (aparelho lento ainda está carregando); sem esse aviso, a batalha segue depois disto (s). */
  loadMax: 90,
  /** Prazo da cena já na tela (s). */
  sceneMax: 22,
  /** Segundos num passo até a ajuda ficar em destaque. */
  stuckAfter: 12,
  /** Sem ordem nenhuma, a patrulha avança sozinha: nada trava. */
  patrolAdvance: 28,
  /** Segundo grupo: espera no flanco (células à frente e de lado) até o passo de segurar a linha. */
  flank: { ahead: 27, side: 17 },
  lookMax: 25,
  reinforce: 2,
  reinforceMax: 40,
  /** Respiro entre "continuar a batalha" e a onda seguinte (s). */
  restAfter: 12,
} as const;

/** Tomadas da cena, na ordem: o comandante Henderson recebe, a capital, a cabo do rádio avisa da guerra, o inimigo a caminho, o sargento responde da linha e as tropas. */
export type SceneShot = 'greet' | 'home' | 'alarm' | 'enemy' | 'post' | 'army';

interface Spot {
  x: number;
  y: number;
}

export interface OpeningView {
  step: OpeningStep;
  /** Já faz tempo no mesmo passo: a tela mostra a ajuda com mais força. */
  stuck: boolean;
  /** Reforços pedidos (só no passo deles). */
  progress: { have: number; need: number } | null;
  /** Pontos da cena, em unidades de mundo: a base, as tropas, de onde vem a patrulha e onde ela para. */
  scene: { home: Spot; army: Spot; enemy: Spot; halt: Spot } | null;
}

export const OPENING_TEXT: Record<OpeningStep, { title: string; text: string }> = {
  scene: { title: 'Assuma o comando', text: 'Suas tropas estão prontas.' },
  order: { title: 'Detenha a patrulha', text: 'Mande as suas tropas para o anel dourado.' },
  look: { title: 'Olhe o campo', text: 'Há mais inimigos no flanco. Leve o mapa até o anel.' },
  reinforce: { title: 'Chame reforços', text: 'Abra a Base Militar e treine duas Infantarias.' },
  stand: { title: 'Segure a linha', text: 'Eles vêm pelo flanco. Mande todas as tropas para o anel.' },
  choice: { title: 'Linha mantida', text: 'A base é sua, comandante. O que vem agora?' },
};
