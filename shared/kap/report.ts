import type { HitchCause } from './telemetry.ts';

/** O que o servidor entrega ao Kaiser Analysis Panel (24/12): ver `server/kap/analyze.ts`. */
export type KapArea = 'erro' | 'graficos' | 'desempenho' | 'rede' | 'servidor';
export type KapConfidence = 'alta' | 'media' | 'baixa';
/** `novo`: só na versão atual · `ativo` · `voltou`: tinha parado · `quieto`: sumiu, mas falta amostra · `resolvido`. */
export type KapStatus = 'novo' | 'ativo' | 'voltou' | 'quieto' | 'resolvido';

/** Grupo de jogadores em que o problema aparece bem mais do que nos outros (teste exato de Fisher, p < 0,05). */
export interface KapSegment {
  label: string;
  /** Pessoas do grupo com o problema / no grupo; e fora do grupo. */
  hit: number;
  size: number;
  otherHit: number;
  otherSize: number;
  p: number;
}

export interface KapIncident {
  id: string;
  area: KapArea;
  title: string;
  /** Causa provável, por que confiar nela, o que a sustenta e o que fazer. */
  cause: string;
  confidence: KapConfidence;
  why: string;
  evidence: string[];
  action: string;
  where: string[];
  priority: 1 | 2 | 3;
  score: number;
  events: number;
  people: number;
  /** Pessoas com algum relatório no período. */
  base: number;
  inMatch: number;
  /** Nomes de contas afetadas (até 5), para perguntar a quem viveu o problema. */
  who: string[];
  first: string;
  last: string;
  versions: string[];
  status: KapStatus;
  statusNote: string;
  segments: KapSegment[];
  /** Passos mais comuns logo antes. */
  steps: { step: string; n: number }[];
  samples: {
    at: string;
    version: string;
    text: string;
    device: string;
    trail: string[];
  }[];
  daily: number[];
}

export interface KapShare {
  ok: number;
  total: number;
}

export interface KapVersion {
  version: string;
  reports: number;
  people: number;
  matches: number;
  fps: number | null;
  low1: number | null;
  hitches: number | null;
  errorsPer100: number | null;
  dropsPerHour: number | null;
  verdict: 'melhor' | 'pior' | 'igual' | 'sem amostra' | 'primeira';
  note: string;
}

export interface KapReport {
  days: number;
  labels: string[];
  current: string | null;
  health: {
    people: number;
    /** Relatórios de partida sem fechamento abrupto nem gráficos perdidos; partidas sem queda; relatórios lisos. */
    crashFree: KapShare;
    dropFree: KapShare;
    smooth: KapShare;
    prev: { crashFree: KapShare; dropFree: KapShare; smooth: KapShare };
  };
  incidents: KapIncident[];
  network: {
    causes: {
      id: string;
      label: string;
      n: number;
      people: number;
      avgOff: number | null;
      side: 'jogador' | 'servidor' | 'caminho' | 'incerto';
    }[];
    drops: number;
    detailed: number;
    /** Tempo fora, em faixas. */
    off: { label: string; count: number }[];
    neverBack: number;
    ping: { label: string; count: number }[];
    pingP50: number | null;
    byCountryHint: { label: string; people: number; ping: number }[];
    server: {
      matches: number;
      tick95: number | null;
      lagMax: number | null;
      order95: number | null;
      skipped: number;
    };
  };
  performance: {
    reports: number;
    explained: number;
    hitch: { cause: HitchCause; n: number }[];
    limit: { label: string; n: number }[];
    devices: {
      label: string;
      people: number;
      reports: number;
      fps: number;
      low1: number;
      hitches: number;
      slow: number;
    }[];
    qualities: {
      label: string;
      people: number;
      reports: number;
      fps: number;
      low1: number;
      hitches: number;
      slow: number;
    }[];
    browsers: {
      label: string;
      people: number;
      reports: number;
      fps: number;
      low1: number;
      hitches: number;
      slow: number;
    }[];
    scripts: { name: string; ms: number; reports: number }[];
  };
  versions: KapVersion[];
  journey: {
    matches: number;
    firstMatches: number;
    funnel: { label: string; n: number }[];
    ends: { label: string; n: number }[];
    leaveAt: { label: string; count: number }[];
    /** Respostas à pergunta do menu e os últimos momentos de quem largou uma das três primeiras partidas (28/12; sem nomes). */
    answers: { label: string; n: number }[];
    quits: number;
    stuck: number;
    slow: number;
    lasts: {
      at: string;
      match: number;
      secs: number;
      end: string;
      mode: string | null;
      touch: boolean;
      open: string | null;
      idle: number | null;
      gap: number | null;
      fps: number | null;
      steps: string[];
    }[];
    loadP50: number | null;
    loadP95: number | null;
    firstOrderP50: number | null;
    firstBuildP50: number | null;
  };
  security: { category: string; severity: string; n: number }[];
  coverage: {
    reports: number;
    withContext: number;
    perfReports: number;
    withCauses: number;
    note: string;
  };
}

export type KapPeriods = Record<'7' | '14' | '30', KapReport>;
