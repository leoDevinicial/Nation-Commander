import { TICK_RATE } from './config.ts';

/**
 * Níveis de dificuldade da IA (docs/BALANCEAMENTO_E_PROGRESSAO.md, lote 1, §2.5). Mudam o preparo, a hora da
 * primeira ofensiva, o exército mínimo, o ritmo das eras, o orçamento de defesa do governo da IA, o tamanho e o
 * ritmo das ondas, se a IA usa aviões e mísseis, os incidentes de fronteira no preparo
 * e, só no Brutal, um bônus de coleta pequeno e declarado. A IA continua sem visão total e sem
 * recursos escondidos em todos os níveis.
 */
export type Difficulty = 'easy' | 'normal' | 'hard' | 'brutal';
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard', 'brutal'];
export const isDifficulty = (v: unknown): v is Difficulty => typeof v === 'string' && (DIFFICULTIES as readonly string[]).includes(v);

export interface DifficultyDef {
  label: string;
  /** Período de preparo (min de jogo): sem guerra da IA, só uma guarnição. */
  prepMinutes: number;
  /** Tropas que a IA mantém no preparo (a base da primeira ofensiva). */
  prepGarrison: number;
  /**
   * Primeira ofensiva (min de jogo): a IA ataca com o que tiver (pelo menos `minFirstWave` tropas),
   * sem esperar a onda cheia. As ondas seguintes usam `firstWave`, `waveStep` e o intervalo.
   */
  firstAttackMinutes: number;
  minFirstWave: number;
  firstWave: number;
  waveStep: number;
  maxWave: number;
  /** Intervalo mínimo entre ondas (min de jogo). */
  waveCooldownMinutes: number;
  /** A IA usa a força aérea (ataques e reconhecimento). */
  airPower: boolean;
  /** A IA lança mísseis balísticos. */
  missiles: boolean;
  /** Incidentes de fronteira durante o preparo (2 a 3 tropas contra a coleta na borda). */
  harassment: boolean;
  /** Bônus de coleta da IA (fração; declarado na tela da sala). */
  gatherBonus: number;
  /**
   * Exército mínimo da IA: `armyPerMinute × (minutos − 2)`. Abaixo dele, as tropas passam na frente das reservas
   * da era, da pesquisa e do QG.
   */
  armyPerMinute: number;
  /** Orçamento de defesa que o governo da IA busca, em múltiplos do de referência (mais suprimentos no teatro). */
  defenseBudgetMul: number;
  /** Fazendas que a IA mantém depois da base militar (a comida forma os soldados). */
  farms: number;
  /**
   * Eras (min de jogo): a partir deste momento, com o Centro de Pesquisa pronto, o QG sobe até o nível
   * da próxima era antes das outras melhorias e com a reserva passando na frente das tropas.
   */
  eraPushMinutes: number;
  /** Engenheiros de Combate mantidos e minas antitanque na defesa (lote 3). */
  engineers: number;
  /** Snipers que a IA mantém (17/12; até `SNIPER.maxPerNation`). */
  snipers: number;
  mines: number;
  /**
   * Justiça da IA (28/12, `docs/IA_JUSTA.md`). Teto do exército: `base + perMinute × minutos`, até `max`. No teto ela para de formar tropas e
   * investe na economia. Sem ele, a IA do Fácil, que ataca pouco, juntava mais tropas que a do Normal. null = sem teto.
   */
  army: { base: number; perMinute: number; max: number } | null;
  /**
   * Incursões: antes de `conquestMinutes` a ofensiva volta para casa depois de derrubar `razes` construções, ou com o Centro de Comando inimigo
   * em perigo, e a IA não ocupa capitais. null = a IA vai para tomar a capital desde a primeira.
   */
  raids: { conquestMinutes: number; razes: number } | null;
  /** Intervalo entre ataques aéreos, em múltiplos do normal. */
  airRest: number;
  description: string;
}

export const DIFFICULTY: Record<Difficulty, DifficultyDef> = {
  easy: {
    label: 'Fácil',
    prepMinutes: 12,
    prepGarrison: 4,
    firstAttackMinutes: 14,
    minFirstWave: 4,
    firstWave: 8,
    waveStep: 2,
    maxWave: 16,
    waveCooldownMinutes: 6,
    airPower: false,
    missiles: false,
    harassment: false,
    gatherBonus: 0,
    armyPerMinute: 0.5,
    defenseBudgetMul: 1,
    farms: 3,
    eraPushMinutes: 16,
    engineers: 0,
    snipers: 0,
    mines: 0,
    army: { base: 3, perMinute: 0.3, max: 14 },
    raids: { conquestMinutes: 35, razes: 2 },
    airRest: 1,
    description: '12 min de preparo, primeiro ataque perto dos 14 min, ondas pequenas, sem aviões nem mísseis. Exército da IA limitado, e ela só tenta tomar capitais depois dos 35 min.',
  },
  normal: {
    label: 'Normal',
    prepMinutes: 8,
    prepGarrison: 6,
    firstAttackMinutes: 10,
    minFirstWave: 4,
    firstWave: 12,
    waveStep: 3,
    maxWave: 24,
    waveCooldownMinutes: 4,
    airPower: true,
    missiles: false,
    harassment: true,
    gatherBonus: 0,
    armyPerMinute: 0.8,
    defenseBudgetMul: 1.5,
    farms: 4,
    eraPushMinutes: 10,
    engineers: 1,
    snipers: 1,
    mines: 4,
    army: { base: 4, perMinute: 0.45, max: 22 },
    raids: { conquestMinutes: 32, razes: 3 },
    airRest: 2,
    description: '8 min de preparo, incidentes de fronteira, primeiro ataque perto dos 10 min, ondas médias; a IA usa aviões. Exército da IA limitado, e ela só tenta tomar capitais depois dos 32 min.',
  },
  hard: {
    label: 'Difícil',
    prepMinutes: 5,
    prepGarrison: 8,
    firstAttackMinutes: 8,
    minFirstWave: 4,
    firstWave: 14,
    waveStep: 4,
    maxWave: 30,
    waveCooldownMinutes: 3,
    airPower: true,
    missiles: true,
    harassment: true,
    gatherBonus: 0,
    armyPerMinute: 1,
    defenseBudgetMul: 2,
    farms: 5,
    eraPushMinutes: 7,
    engineers: 2,
    snipers: 2,
    mines: 8,
    army: null,
    raids: null,
    airRest: 1,
    description: '5 min de preparo, primeiro ataque perto dos 8 min, ondas grandes e frequentes; a IA usa aviões e mísseis.',
  },
  brutal: {
    label: 'Brutal',
    prepMinutes: 3,
    prepGarrison: 8,
    firstAttackMinutes: 6,
    minFirstWave: 3,
    firstWave: 16,
    waveStep: 4,
    maxWave: 36,
    waveCooldownMinutes: 2.5,
    airPower: true,
    missiles: true,
    harassment: true,
    gatherBonus: 0.15,
    armyPerMinute: 1.2,
    defenseBudgetMul: 2.5,
    farms: 5,
    eraPushMinutes: 5,
    engineers: 2,
    snipers: 2,
    mines: 12,
    army: null,
    raids: null,
    airRest: 1,
    description: '3 min de preparo, primeiro ataque perto dos 6 min, ondas enormes, aviões e mísseis, e +15% de coleta para a IA.',
  },
};

/** Teto do exército da IA agora (28/12); Infinity no Difícil e no Brutal. */
export function armyCeiling(d: Difficulty, tick: number): number {
  const a = DIFFICULTY[d].army;
  return a ? Math.min(a.max, Math.round(a.base + (a.perMinute * tick) / (60 * TICK_RATE))) : Infinity;
}
/** A IA ainda só faz incursões (não toma capitais). */
export const raidingOnly = (d: Difficulty, tick: number): boolean => tick < (DIFFICULTY[d].raids?.conquestMinutes ?? 0) * 60 * TICK_RATE;

export const prepTicks = (d: Difficulty): number => Math.round(DIFFICULTY[d].prepMinutes * 60 * TICK_RATE);
export const firstAttackTicks = (d: Difficulty): number => Math.round(DIFFICULTY[d].firstAttackMinutes * 60 * TICK_RATE);

/** Texto da dificuldade na sala: em 1914 não há mísseis (24/12) e as ofensivas têm ritmo próprio (`PACE`, 26/12). */
const DESCRIPTION_1914: Partial<Record<Difficulty, string>> = {
  easy: '12 min de preparo, primeiro ataque depois dos 15 min, ofensivas pequenas, sem aviões. Exército da IA limitado, e ela só tenta tomar capitais depois dos 35 min.',
  normal: '8 min de preparo, primeiro ataque depois dos 12 min, ainda leve; a IA usa aviões. Exército da IA limitado, e ela só tenta tomar capitais depois dos 32 min.',
  hard: '5 min de preparo, primeiro ataque depois dos 10 min; ofensivas fortes e com pouco descanso. A IA usa aviões.',
  brutal: '3 min de preparo, primeiro ataque depois dos 8 min; ofensivas pesadas, quase sem descanso, aviões e +15% de coleta para a IA.',
};
export const difficultyText = (d: Difficulty, epoch: number | boolean | null | undefined): string => (epoch ? DESCRIPTION_1914[d] : undefined) ?? DIFFICULTY[d].description;
