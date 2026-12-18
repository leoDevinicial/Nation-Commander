import type { BuildingType } from './config.ts';

/**
 * Arquitetura evolutiva (18/12, sugestão de SeaMan; `docs/ARQUITETURA_EVOLUTIVA.md`). Cada casa, residencial, fazenda e
 * escola (e cada lote residencial do zoneamento) tem um estágio arquitetônico de 1 a 5, que só muda a aparência:
 * nenhuma regra lê o estágio. Ele vem da cidade a que o prédio pertence (serviços, empregos, prédios do governo,
 * estátua), do investimento acumulado do país (estoque de infraestrutura; capital humano para a escola), do nível de
 * melhoria do próprio prédio e tem a era da nação como teto. Nada sobe pela passagem do tempo: uma cidade sem serviços
 * nem empregos fica no estágio baixo em qualquer era.
 *
 * Funções puras, usadas pela simulação (estágio guardado em `Building.arch` / `Lot.arch`) e pelo painel (o que falta).
 */

export type ArchStage = 1 | 2 | 3 | 4 | 5;

export const ARCH_TYPES: readonly BuildingType[] = ['house', 'residential', 'farm', 'school'];
export const isArchType = (t: BuildingType): boolean => ARCH_TYPES.includes(t);

export const ARCH = {
  /** Pontuação mínima de cada estágio (2 a 5). */
  thresholds: [0.18, 0.38, 0.58, 0.78] as const,
  /** Avaliações seguidas (a cada 4 s, junto com o zoneamento) com alvo acima para subir um estágio: a reforma. */
  riseEvals: 4,
  /** Avaliações seguidas com alvo abaixo para cair um estágio (a cidade perdeu muito: bombardeio, abandono). */
  fallEvals: 15,
  /** Pesos da pontuação. */
  weights: { services: 0.32, jobs: 0.22, gov: 0.14, honor: 0.06, invest: 0.12, level: 0.2 },
  /** Empregos e prédios do governo que contam inteiros. */
  fullJobs: 100,
  fullGov: 30,
  /** Reforma visível (só no cliente): andaime por este tempo antes da troca do modelo. */
  renovationSeconds: 6,
} as const;

export const ARCH_LABEL: Record<ArchStage, string> = {
  1: 'Básica',
  2: 'Intermediária',
  3: 'Desenvolvida',
  4: 'Moderna',
  5: 'Avançada',
};

/** Teto do estágio por era: Guerra Fria até 2, Pós-Guerra Fria até 3, Era Digital até 4, Futuro Próximo até 5. */
export const archCap = (era: number): ArchStage => Math.min(5, Math.max(2, Math.floor(era) + 1)) as ArchStage;

/** O que a cidade e o país oferecem ao prédio. */
export interface ArchCity {
  /** Serviços presentes na cidade (polícia, escola, hospital): 0..3. */
  services: number;
  jobs: number;
  /** Construções do governo prontas na cidade. */
  gov: number;
  honor: boolean;
}

export interface ArchInput extends ArchCity {
  era: number;
  /** Estoque de infraestrutura do país (0,5..1,6; 1 = neutro). */
  infra: number;
  /** Capital humano do país (0,5..1,5; 1 = neutro): pesa no lugar da infraestrutura para a escola. */
  education: number;
  /** Nível de melhoria do prédio (1..10); lotes privados usam 1. */
  level: number;
  type: BuildingType | 'lot';
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Partes da pontuação (0..1 cada uma já multiplicada pelo peso), para o painel mostrar o que pesa. */
export function archParts(i: ArchInput): { city: number; invest: number; level: number } {
  const w = ARCH.weights;
  const city =
    (Math.min(3, i.services) / 3) * w.services + clamp01(i.jobs / ARCH.fullJobs) * w.jobs + clamp01(i.gov / ARCH.fullGov) * w.gov + (i.honor ? w.honor : 0);
  const idx = i.type === 'school' ? (i.infra + 2 * i.education) / 3 : i.infra;
  // 1,0 (neutro) dá metade; 1,5 ou mais dá tudo; 0,5 ou menos, nada
  const invest = clamp01(idx - 0.5) * w.invest;
  const level = clamp01((i.level - 1) / 6) * w.level;
  return { city, invest, level };
}

export function archScore(i: ArchInput): number {
  const p = archParts(i);
  return p.city + p.invest + p.level;
}

/** Estágio que a cidade, o país e o prédio sustentam hoje (com o teto da era). */
export function archTarget(i: ArchInput): ArchStage {
  const s = archScore(i);
  let st = 1;
  for (const t of ARCH.thresholds) if (s >= t) st++;
  return Math.min(st, archCap(i.era)) as ArchStage;
}

/** Quanto falta (em pontuação) para o próximo estágio; null no estágio 5 ou no teto da era. */
export function archMissing(i: ArchInput, current: ArchStage): number | null {
  if (current >= 5 || current >= archCap(i.era)) return null;
  return Math.max(0, ARCH.thresholds[current - 1]! - archScore(i));
}

export interface ArchState {
  arch?: number;
  /** Avaliações seguidas pedindo subida (positivo) ou queda (negativo). */
  archHold?: number;
}

/**
 * Um passo da histerese: o estágio sobe um de cada vez depois de `riseEvals` avaliações com o alvo acima e cai um depois
 * de `fallEvals` com o alvo abaixo. Prédio sem estágio (novo, ou de salvamento antigo) recebe o alvo na hora, sem reforma.
 * Devolve true quando o estágio mudou.
 */
export function archStep(s: ArchState, target: ArchStage): boolean {
  if (s.arch === undefined) {
    s.arch = target;
    s.archHold = 0;
    return true;
  }
  const cur = s.arch;
  if (target === cur) {
    s.archHold = 0;
    return false;
  }
  const up = target > cur;
  const hold = s.archHold ?? 0;
  const next = up ? Math.max(0, hold) + 1 : Math.min(0, hold) - 1;
  if (up ? next >= ARCH.riseEvals : -next >= ARCH.fallEvals) {
    s.arch = cur + (up ? 1 : -1);
    s.archHold = 0;
    return true;
  }
  s.archHold = next;
  return false;
}

// ------------------------------------------------------------------ personalização

/**
 * Estilo escolhido pelo jogador (só aparência): fachada, telhado e paleta. Sem escolha, cada prédio sorteia o seu pela
 * célula (`archDefaultStyle`), então vizinhos não ficam iguais. Cada opção é liberada num estágio.
 */
export interface ArchStyle {
  f: number;
  r: number;
  p: number;
}

export const ARCH_STYLE_COUNT = { f: 3, r: 3, p: 4 } as const;
/** Estágio mínimo de cada opção (índice = opção). A primeira de cada eixo está sempre liberada. */
export const ARCH_STYLE_UNLOCK: Record<keyof ArchStyle, readonly ArchStage[]> = {
  f: [1, 2, 3],
  r: [1, 1, 3],
  p: [1, 1, 2, 4],
};
/** Intervalo mínimo entre duas trocas de estilo do mesmo prédio (anti-abuso de rede, KAC). */
export const ARCH_STYLE_COOLDOWN_TICKS = 20 * 3;

export const ARCH_STYLE_LABEL: { f: string[]; r: string[]; p: string[] } = {
  f: ['Fachada clássica', 'Fachada com varanda', 'Fachada recortada'],
  r: ['Telhado de duas águas', 'Telhado de quatro águas', 'Laje ou telhado verde'],
  p: ['Tons de areia', 'Tons de terra', 'Tons claros', 'Tons de grafite'],
};

function hash(x: number, y: number, salt: number): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Estilo sorteado pela célula (o mesmo para todos os jogadores), restrito ao que o estágio libera. */
export function archDefaultStyle(cx: number, cy: number, stage: number): ArchStyle {
  const pick = (k: keyof ArchStyle, salt: number) => {
    const open = ARCH_STYLE_UNLOCK[k].map((s, i) => (s <= stage ? i : -1)).filter((i) => i >= 0);
    return open[Math.floor(hash(cx, cy, salt) * open.length)] ?? 0;
  };
  return { f: pick('f', 1), r: pick('r', 2), p: pick('p', 3) };
}

/** Estilo efetivo: o escolhido, com cada opção ainda não liberada voltando ao sorteio. */
export function archEffectiveStyle(cx: number, cy: number, stage: number, chosen: ArchStyle | null | undefined): ArchStyle {
  const d = archDefaultStyle(cx, cy, stage);
  if (!chosen) return d;
  const ok = (k: keyof ArchStyle) => {
    const v = chosen[k];
    return Number.isInteger(v) && v >= 0 && v < ARCH_STYLE_COUNT[k] && ARCH_STYLE_UNLOCK[k][v]! <= stage ? v : d[k];
  };
  return { f: ok('f'), r: ok('r'), p: ok('p') };
}

/** Validação do pedido de estilo (servidor): opção inteira, existente e liberada no estágio. */
export function archStyleValid(style: unknown, stage: number): style is ArchStyle {
  if (!style || typeof style !== 'object') return false;
  const s = style as Record<string, unknown>;
  for (const k of ['f', 'r', 'p'] as const) {
    const v = s[k];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= ARCH_STYLE_COUNT[k] || ARCH_STYLE_UNLOCK[k][v]! > stage) return false;
  }
  return Object.keys(s).length === 3;
}
