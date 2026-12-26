import { TICKS_PER_DAY } from '../strategic/params.ts';

/**
 * Calendário da Grande Guerra (25/12, `docs/GRANDE_GUERRA_INTERFACE.md`, "Virada de era"): a partida começa em 28 de julho
 * de 1914 e anda um dia por segundo, então 11 de novembro de 1918 cai aos 26:07. É nesse dia que o fogo cessa e a partida
 * passa para 1939, igual para todos. Tudo em ticks de partida: pausa não conta e a velocidade 2× chega antes no relógio.
 */
export const EPOCH_CLOCK = {
  /** Aviso de que a guerra está no fim: 21 de março de 1918, dia da última grande ofensiva (3 min 55 s antes). */
  noticeTick: 1332 * TICKS_PER_DAY,
  /** Armistício: 11 de novembro de 1918. */
  armisticeTick: 1567 * TICKS_PER_DAY,
  /** Do cessar-fogo até o filme. */
  ceasefireTicks: 18 * TICKS_PER_DAY,
  /** Depois do filme, a trégua dura mais um pouco: todos chegam a 1939 e se armam antes do primeiro tiro. */
  mobilizeTicks: 45 * TICKS_PER_DAY,
} as const;

/** A virada por tempo vale nas partidas de verdade; no Sandbox o tempo é do jogador. */
export const turnsByTime = (mode: string | undefined): boolean => mode === 'pvp' || mode === 'vs_ai';
