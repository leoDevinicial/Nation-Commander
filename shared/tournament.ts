/**
 * Torneio diário (07/12): uma partida marcada todo dia às 20h de Washington (America/New_York, com o horário de verão de
 * lá). Quem entra no site durante o dia se inscreve; a sala abre `openBeforeMs` antes do horário, os inscritos entram e,
 * no horário, a partida começa sozinha (bots completam as vagas). Ver `docs/TORNEIO_DIARIO.md`.
 *
 * Aqui ficam só as regras e as contas de horário (servidor e cliente usam as mesmas); o servidor decide tudo.
 */
export const TOURNAMENT = {
  timeZone: 'America/New_York',
  hour: 20,
  minute: 0,
  /** A sala abre este tanto antes do horário (os inscritos entram, escolhem o país e conversam). */
  openBeforeMs: 15 * 60_000,
  /** Comandantes humanos por sala; passando disso, abre a Sala 2, 3... */
  maxPerRoom: 4,
  /** No horário, bots completam a sala até este número de nações. */
  minNations: 3,
  /** Teto de inscrições por dia (proteção). */
  maxSignups: 500,
  /** Nomes de inscritos mostrados no cartão. */
  namesShown: 24,
} as const;

export type TournamentPhase = 'signup' | 'open';

/** Estado do torneio para um jogador (mensagem `tournament`). */
export interface TournamentInfo {
  /** Data da partida em Washington ('2026-12-07'). */
  day: string;
  /** Início (ms desde 1970, UTC). */
  startsAt: number;
  /** Abertura da sala (ms). */
  opensAt: number;
  /** `signup`: inscrições; `open`: a sala já abriu (dá para entrar). */
  phase: TournamentPhase;
  /** Inscritos. */
  count: number;
  /** Primeiros nomes inscritos (até `namesShown`). */
  names: string[];
  /** Este jogador está inscrito. */
  signedUp: boolean;
  /** Vencedores do último torneio (nomes; "IA" quando um bot venceu). */
  last: { day: string; winners: string[] } | null;
}

/** Diferença (ms) entre o relógio de `timeZone` e o UTC no instante `t` (positiva a leste de Greenwich). */
export function zoneOffsetMs(t: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
  return asUtc - Math.floor(t / 1000) * 1000;
}

/** Instante (ms) do horário de relógio `y-m-d h:min` em `timeZone` (o mês começa em 1). */
export function zonedTime(y: number, m: number, d: number, h: number, min: number, timeZone: string): number {
  const guess = Date.UTC(y, m - 1, d, h, min);
  let t = guess - zoneOffsetMs(guess, timeZone);
  // perto da troca do horário de verão o deslocamento muda: uma segunda volta acerta
  t = guess - zoneOffsetMs(t, timeZone);
  return t;
}

/** Data ('AAAA-MM-DD') do instante `t` em `timeZone`. */
export function zonedDay(t: number, timeZone: string = TOURNAMENT.timeZone): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
}

/** Início do torneio do dia `day` ('AAAA-MM-DD' em Washington). */
export function startOfDay(day: string): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return zonedTime(y, m, d, TOURNAMENT.hour, TOURNAMENT.minute, TOURNAMENT.timeZone);
}

/** Próximo torneio que ainda não começou em `now`: o de hoje (se ainda não deu o horário) ou o de amanhã. */
export function nextTournament(now: number): { day: string; startsAt: number; opensAt: number; phase: TournamentPhase } {
  let day = zonedDay(now);
  let startsAt = startOfDay(day);
  if (now >= startsAt) {
    // amanhã em Washington: meio-dia de hoje + 24 h cai sempre no dia seguinte, com ou sem troca de horário
    day = zonedDay(startsAt + 24 * 3600_000);
    startsAt = startOfDay(day);
  }
  const opensAt = startsAt - TOURNAMENT.openBeforeMs;
  return { day, startsAt, opensAt, phase: now >= opensAt ? 'open' : 'signup' };
}

/** Dia do último torneio que já começou em `now`. */
export function previousTournamentDay(now: number): string {
  const today = zonedDay(now);
  return now >= startOfDay(today) ? today : zonedDay(startOfDay(today) - 24 * 3600_000);
}

/** "07/12" a partir de '2026-12-07'. */
export const dayLabel = (day: string): string => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
