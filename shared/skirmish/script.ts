/**
 * Batalha Rápida (27/12, `docs/BATALHA_RAPIDA.md`): uma batalha pronta de uns 8 minutos para quem acabou de chegar.
 * O jogador já começa com base e tropas, segura quatro ondas e contra-ataca. Aqui ficam os dados (ondas, reforços, textos);
 * quem conduz é o diretor do servidor (`server/skirmish/Director.ts`), que manda à tela só o momento atual.
 *
 * Regra de escrita: cada momento diz uma coisa só, em uma linha. Não é um tutorial.
 */
import type { UnitType } from '../sim/config.ts';
import type { OpeningView } from './opening.ts';

export type SkirmishPhase = 'hold' | 'push' | 'finish';

/** Grupo de tropas de uma onda ou reforço. */
export type Force = Partial<Record<UnitType, number>>;

export interface Wave {
  force: Force;
  /** Desvio lateral de onde a onda sai (células, para um lado e para o outro da linha entre as bases). */
  flank: number;
  /** Reforço que o jogador recebe quando esta onda cai. */
  reward: Force;
  /** Respiro depois que ela cai (s). */
  rest: number;
}

export const SKIRMISH = {
  /** Mapa fixo: o de campo mais aberto entre as bases (700 sementes medidas), sem mata nem lago no meio da luta. */
  seed: 267,
  /** Era das duas nações: tropas e prédios atuais, sem as armas do futuro. */
  era: 3,
  /** Obras e treinos do jogador mais rápidos: a batalha é curta. */
  timeDiv: 4,
  /** Tropas do começo. */
  army: { tank: 3, apc: 2, infantry: 4, at_infantry: 2 } as Force,
  /** Primeira onda aparece depois de tantos segundos (o tempo de olhar a base). */
  firstWaveAt: 25,
  waves: [
    { force: { infantry: 5, scout: 1 }, flank: 0, reward: { infantry: 2 }, rest: 18 },
    { force: { infantry: 4, apc: 3 }, flank: 10, reward: { rocket_artillery: 1, at_infantry: 1 }, rest: 24 },
    { force: { infantry: 3, tank: 3, at_infantry: 1 }, flank: -9, reward: { tank: 3, infantry: 2 }, rest: 28 },
    { force: { infantry: 6, apc: 2, tank: 4, at_infantry: 2 }, flank: 0, reward: {}, rest: 10 },
  ] as Wave[],
  /** Uma onda que se esconde não prende a batalha: a próxima fase vem de qualquer jeito (s). */
  waveMax: 130,
  /** Coluna que chega para o contra-ataque. */
  column: { tank: 4, rocket_artillery: 1, infantry: 4, at_infantry: 2 } as Force,
  /** Posto avançado inimigo, no meio do caminho (fração da distância entre as bases). */
  outpostAt: 0.56,
  outpost: { infantry: 5, tank: 3, at_infantry: 2 } as Force,
  outpostTowers: 2,
  /** Durante o contra-ataque, a base inimiga ainda manda grupos pequenos (nunca deixa a batalha parada). */
  sortie: { force: { infantry: 3, apc: 1 } as Force, every: 70, max: 6 },
  /** Guarnição da base inimiga. */
  garrison: { infantry: 5, tank: 3, at_infantry: 2 } as Force,
  garrisonTowers: 3,
  /** Vida do Centro de Comando inimigo (fração): ele cai com o exército que chega lá, sem cerco demorado. */
  enemyHq: 0.7,
  /** Abaixo desta vida do próprio Centro de Comando chega um socorro, uma vez. */
  rescueBelow: 0.5,
  rescue: { tank: 3, infantry: 3, at_infantry: 2 } as Force,
  /** No contra-ataque, com menos tropas que isto chega mais uma coluna depois de `refillAfter` s. */
  refillBelow: 7,
  refillAfter: 12,
  refill: { tank: 4, infantry: 3, at_infantry: 1 } as Force,
} as const;

/** O que o cliente recebe a cada mudança da batalha. */
export interface SkirmishView {
  phase: SkirmishPhase;
  /** Onda atual (1..waves) na defesa; 0 antes da primeira. */
  wave: number;
  waves: number;
  title: string;
  /** Uma linha: o que está acontecendo ou o que fazer. */
  text: string;
  /** Chegou reforço agora há pouco (texto curto), ou null. */
  news: string | null;
  /** Vida do alvo do momento (0..1): Centro de Comando próprio na defesa, o inimigo no fim. */
  health: { own: number; enemy: number };
  /** Anéis no chão (unidades de mundo). */
  marks: { x: number; y: number }[];
  /** Para onde a câmera vai (só no começo; depois ela é do jogador). */
  camera: { x: number; y: number } | null;
  /** Abertura de quem nunca jogou (29/12); ausente na Batalha Rápida comum. */
  opening?: OpeningView;
}

export const SKIRMISH_TEXT = {
  ready: { title: 'Segure a base', text: 'Tropas inimigas a caminho. Suas forças estão prontas.' },
  wave: [
    { title: 'Primeira onda', text: 'Infantaria inimiga chegando. Segure a base.' },
    { title: 'Segunda onda', text: 'Blindados pelo flanco. Vire a sua linha.' },
    { title: 'Terceira onda', text: 'Agora são tanques, do outro lado.' },
    { title: 'Última onda', text: 'É tudo o que eles têm. Não deixe passar.' },
  ],
  rest: { title: 'Linha mantida', text: 'Reagrupe. A próxima onda já está a caminho.' },
  push: { title: 'Contra-ataque', text: 'Os caças abrem caminho. Tome o posto avançado.' },
  finish: { title: 'Ataque final', text: 'O caminho está aberto. Derrube o Centro de Comando deles.' },
  news: { reward: 'Reforços chegaram', column: 'Uma coluna blindada chegou', rescue: 'Socorro chegou à base' },
} as const;
