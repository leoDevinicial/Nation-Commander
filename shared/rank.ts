/**
 * Patentes do jogador (27/12, `docs/PATENTES.md`): 26 patentes, do Sentinela I ao Nations Commander. Aqui ficam só as regras
 * e as contas (servidor e cliente usam as mesmas); quem decide e guarda é o servidor.
 *
 * O que vale: partida online com adversário humano, de conta própria, que jogou de verdade. O que não existe, de propósito:
 * vantagem na partida, prazo, sequência de dias, sorteio, perda de patente e nada à venda.
 */
export const RANK_NAMES = [
  'Sentinela',
  'Guardião',
  'Veterano',
  'Baluarte',
  'Capitão',
  'Armistício',
  'Versalhes',
  'Marechal',
  'Uzaq Yollar',
  'Grão-Mestre',
  'Vestfália',
  'Soberano',
  'Nations Commander',
] as const;

export interface RankDef {
  /** Posição na escada (0 a 25). */
  index: number;
  /** Nome do arquivo da insígnia (`public/patentes/<id>-<grau>.webp`). */
  id: string;
  name: (typeof RANK_NAMES)[number];
  /** 1 a 3 (0 no Nations Commander, que é único). */
  grade: 0 | 1 | 2 | 3;
  /** Experiência com que se chega a ela. */
  at: number;
}

const IDS = [
  'sentinela',
  'guardiao',
  'veterano',
  'baluarte',
  'capitao',
  'armisticio',
  'versalhes',
  'marechal',
  'uzaq-yollar',
  'grao-mestre',
  'vestfalia',
  'soberano',
  'nations-commander',
] as const;
const GRADES = [2, 2, 2, 3, 2, 2, 2, 2, 2, 2, 2, 2, 1];
/** Experiência de um degrau ao seguinte: uma partida típica rende 70, então vai de uma a dez partidas por degrau. */
const STEPS = [70, 70, 140, 140, 140, 210, 210, 210, 210, 280, 280, 280, 350, 350, 350, 420, 420, 420, 490, 490, 490, 560, 560, 630, 700];

export const RANKS: readonly RankDef[] = (() => {
  const out: RankDef[] = [];
  let at = 0;
  GRADES.forEach((grades, k) => {
    for (let g = 1; g <= grades; g++) {
      out.push({
        index: out.length,
        id: IDS[k]!,
        name: RANK_NAMES[k]!,
        grade: (grades === 1 ? 0 : g) as RankDef['grade'],
        at,
      });
      at += STEPS[out.length - 1] ?? 0;
    }
  });
  return out;
})();
export const TOP_RANK = RANKS.length - 1;

export const RANK_RULES = {
  /** Partida mais curta que isto não conta (s). */
  minSeconds: 5 * 60,
  /** Ficar até o fim, ou por este tempo (s), rende a presença inteira; quem se rende ou cai antes recebe a proporção. */
  fullStaySeconds: 20 * 60,
  /** Construções erguidas mais tropas produzidas para contar como quem jogou (e para valer como adversário). */
  minActivity: 5,
  /** Pela presença: igual para todos, vencendo ou não. */
  presence: 40,
  /** Pela vitória: isto vezes a chance de perder. Contra alguém do mesmo nível, metade. */
  win: 120,
  /** Empate: esta parte do bônus de vitória. */
  draw: 0.5,
  /** O torneio diário é o único bônus. */
  tournament: 0.5,
  /**
   * Descanso: numa janela corrida (sem hora certa para voltar, igual em qualquer fuso), as primeiras `full` partidas valem
   * inteiras, a seguinte metade e as outras não rendem experiência. O torneio vale inteiro sempre.
   */
  rest: { windowMs: 18 * 3600_000, full: 3, half: 1 },
  /** Nível de habilidade (só no servidor, nunca aparece): serve para medir o tamanho da vitória. */
  skill: {
    start: 1000,
    scale: 400,
    k: 32,
    kNew: 48,
    newGames: 8,
    perAlly: 200,
  },
} as const;

export type RankResult = 'win' | 'loss' | 'draw';

/** Um lugar da mesa, como o servidor viu no fim da partida. */
export interface RankSeat {
  slot: number;
  /** Conta; nulo para bot e convidado. */
  userId: string | null;
  isAI: boolean;
  team: number | null;
  result: RankResult;
  /** Construções mais tropas. */
  activity: number;
  /** Segundos em que esteve na disputa. */
  stay: number;
  /** Saiu por conta própria ou por queda, antes de ser derrotado. */
  quit: boolean;
}

export interface RankMatch {
  seconds: number;
  tournament: boolean;
  seats: RankSeat[];
}

/** O que cada parte da partida rendeu, na ordem em que a tela mostra. */
export type RankPartKind = 'presence' | 'win' | 'draw' | 'tournament' | 'rest';
export interface RankPart {
  k: RankPartKind;
  exp: number;
}
/** Por que uma partida não rendeu nada. */
export type RankSkip = 'short' | 'rival' | 'idle' | 'rest';
export interface RankAward {
  exp: number;
  parts: RankPart[];
  skip?: RankSkip;
  /** Tamanho do desafio na vitória. */
  odds?: 'harder' | 'even' | 'easier';
}

const sideOf = (s: RankSeat): string => (s.team ? `t${s.team}` : `s${s.slot}`);
const human = (s: RankSeat): boolean => !s.isAI;

/** Chance de cada lado com humanos vencer os outros lados com humanos, pelo nível médio (e pelo tamanho do time). */
export function sideChances(seats: readonly RankSeat[], skill: (userId: string | null) => number): Map<string, number> {
  const S = RANK_RULES.skill;
  const by = new Map<string, number[]>();
  for (const s of seats.filter(human)) (by.get(sideOf(s)) ?? by.set(sideOf(s), []).get(sideOf(s))!).push(skill(s.userId));
  const power = [...by].map(([side, r]) => [side, 10 ** ((r.reduce((a, b) => a + b, 0) / r.length + S.perAlly * Math.log2(r.length)) / S.scale)] as const);
  const total = power.reduce((a, [, p]) => a + p, 0);
  return new Map(power.map(([side, p]) => [side, p / total]));
}

/** Experiência de um lugar da mesa. `recent`: partidas que já contaram na janela de descanso (fora o torneio). */
export function awardFor(match: RankMatch, slot: number, skill: (userId: string | null) => number, recent: number): RankAward {
  const R = RANK_RULES;
  const me = match.seats.find((s) => s.slot === slot);
  const none = (skip: RankSkip): RankAward => ({ exp: 0, parts: [], skip });
  if (!me || !me.userId || me.isAI) return none('rival');
  const active = (s: RankSeat) => s.activity >= R.minActivity;
  if (!match.seats.some((s) => human(s) && s.userId && s.userId !== me.userId && sideOf(s) !== sideOf(me) && active(s) && s.stay >= Math.min(R.minSeconds, match.seconds)))
    return none('rival');
  if (match.seconds < R.minSeconds || me.stay < R.minSeconds) return none('short');
  if (!active(me)) return none('idle');
  const share = me.quit ? Math.min(1, me.stay / R.fullStaySeconds) : 1;
  const parts: RankPart[] = [{ k: 'presence', exp: Math.round(R.presence * share) }];
  const chance = sideChances(match.seats, skill).get(sideOf(me)) ?? 0.5;
  const sides = new Set(match.seats.filter(human).map(sideOf)).size;
  const award: RankAward = { exp: 0, parts };
  if (me.result === 'win') {
    // time que venceu depois de ele sair: a vitória também vale pelo tempo que ele ficou
    parts.push({ k: 'win', exp: Math.round(R.win * (1 - chance) * share) });
    const even = 1 / sides;
    award.odds = chance < even * 0.8 ? 'harder' : chance > even * 1.25 ? 'easier' : 'even';
  } else if (me.result === 'draw')
    parts.push({
      k: 'draw',
      exp: Math.round(R.win * (1 - chance) * R.draw * share),
    });
  let sum = parts.reduce((a, p) => a + p.exp, 0);
  if (match.tournament) {
    parts.push({ k: 'tournament', exp: Math.round(sum * R.tournament) });
    sum += parts.at(-1)!.exp;
  } else if (recent >= R.rest.full + R.rest.half) return none('rest');
  else if (recent >= R.rest.full) {
    parts.push({ k: 'rest', exp: -Math.floor(sum / 2) });
    sum += parts.at(-1)!.exp;
  }
  award.exp = sum;
  return award;
}

/**
 * Novo nível de habilidade de cada conta depois da partida (cada lado contra os outros lados com humanos). A partida curta não
 * muda o nível: render-se logo de cara não serve para baixá-lo e valer mais depois.
 */
export function skillAfter(match: RankMatch, skill: (userId: string | null) => number, games: (userId: string) => number): Map<string, number> {
  const S = RANK_RULES.skill;
  const seats = match.seats.filter(human);
  const out = new Map<string, number>();
  if (match.seconds < RANK_RULES.minSeconds) return out;
  for (const me of seats) {
    if (!me.userId) continue;
    const rivals = seats.filter((s) => sideOf(s) !== sideOf(me));
    if (!rivals.length) continue;
    let delta = 0;
    for (const r of rivals) {
      const expected = 1 / (1 + 10 ** ((skill(r.userId) - skill(me.userId)) / S.scale));
      const got = me.result === r.result ? 0.5 : me.result === 'win' || r.result === 'loss' ? 1 : 0;
      delta += got - expected;
    }
    out.set(me.userId, skill(me.userId) + ((games(me.userId) < S.newGames ? S.kNew : S.k) * delta) / rivals.length);
  }
  return out;
}

export interface RankProgress {
  rank: RankDef;
  next: RankDef | null;
  /** Experiência dentro do degrau e tamanho dele (iguais no topo). */
  into: number;
  need: number;
  /** 0 a 1. */
  share: number;
}

export function rankProgress(exp: number): RankProgress {
  let i = 0;
  while (i < TOP_RANK && exp >= RANKS[i + 1]!.at) i++;
  const rank = RANKS[i]!;
  const next = RANKS[i + 1] ?? null;
  const need = next ? next.at - rank.at : 0;
  const into = next ? Math.max(0, exp - rank.at) : 0;
  return { rank, next, into, need, share: next ? into / need : 1 };
}

const ROMAN = ['', 'I', 'II', 'III'] as const;
export const rankGrade = (r: RankDef): string => ROMAN[r.grade];

/** Uma partida recente na tela da patente. */
export interface RankEntry {
  at: string;
  result: RankResult;
  exp: number;
  skip?: RankSkip;
  tournament?: true;
}

/** Como estão as partidas de agora: valem inteiras, metade, ou é hora de descansar. */
export type RankRest = 'full' | 'half' | 'rest';

/** A patente do próprio jogador (mensagem `rank`). O nível de habilidade nunca vai. */
export interface RankView {
  exp: number;
  /** Partidas que contaram. */
  games: number;
  wins: number;
  rest: RankRest;
  recent: RankEntry[];
}

/** O que a partida que acabou de terminar rendeu. */
export interface RankGain extends RankAward {
  before: number;
  /** O banco não gravou a partida: nada mudou. */
  unsaved?: true;
}

/** Quantos degraus de diferença ainda contam como "do seu nível" na lista de salas. */
export const NEAR_RANKS = 4;
/** Distância entre a patente do jogador e a média da sala (0 = sem ninguém com patente). */
export function roomFit(mine: number, ranks: readonly number[]): { distance: number; fit: 'near' | 'above' | 'below' } {
  if (!ranks.length) return { distance: 0, fit: 'near' };
  const d = ranks.reduce((a, b) => a + b, 0) / ranks.length - mine;
  return {
    distance: Math.abs(d),
    fit: Math.abs(d) <= NEAR_RANKS ? 'near' : d > 0 ? 'above' : 'below',
  };
}
