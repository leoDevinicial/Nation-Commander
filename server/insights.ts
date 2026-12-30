import { log } from './logger.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { KapPeriods } from '../shared/kap/report.ts';
import { DROP_EVENTS_MAX, type CutDetail } from '../shared/kap/telemetry.ts';
import { analyze, type KacRow } from './kap/analyze.ts';
import { dayKey, dayStartIso, STATS_POLICY } from './stats.ts';

/**
 * Indicadores do painel (19/12, 2.5.8): tendência dos últimos 30 dias, retenção das contas, perfil das partidas e saúde
 * técnica (diagnósticos do navegador e quedas). Só para a chave de detalhes (`GET /stats/insights`), com cache de 5 min.
 * Só leitura no banco; o cálculo fica em `buildInsights`, puro, para o teste.
 */
export const INSIGHTS_POLICY = {
  days: 30,
  cacheMs: 5 * 60_000,
  /** Retenção: só conta a conta que já tem idade para o marco (D1 precisa de 1 dia, D7 de 7...). */
  retention: [1, 7, 30] as const,
  topPlayers: 15,
  topCountries: 12,
  topGpus: 12,
};

export interface ProfileRow {
  id: string;
  username: string | null;
  created_at: string;
}
export interface MatchRow {
  id: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  mode: string;
  end_reason: string;
  game_version: string;
  /** `report->connection`: quedas por jogador. */
  conn?:
    | {
        slot: number;
        drops: number;
        longestOfflineS: number;
        causes: Record<string, number>;
        /** Cada queda com o que o servidor sabia na hora (KAP, 24/12). */
        events?: { at: string; s: number; cause: string; code: number | null; age: number; rtt: number | null; missed: number; lag: number; off: number | null }[];
      }[]
    | null;
  /** `report->tech`: mapa e saúde do servidor na partida (KAP, 24/12). */
  tech?: { map?: string; tick95?: number; lag95?: number; lagMax?: number; order95?: number | null; queueMax?: number; skipped?: number; snapshots?: number } | null;
  /** `report->>tournament`: dia do torneio, quando foi do torneio. */
  tour?: string | null;
}
export interface PlayerRow {
  match_id: string;
  slot?: number;
  player_id: string | null;
  is_ai: boolean;
  country_id: string;
  result: string;
}
/** Uma partida jogada por uma conta (todas as épocas), para a retenção. */
export interface PlayRow {
  player_id: string;
  ended_at: string;
}
function cutOf(detail: string): CutDetail | null {
  try {
    const j = JSON.parse(detail) as CutDetail;
    return Number.isFinite(Date.parse(j.at)) ? j : null;
  } catch {
    return null;
  }
}

export interface DiagRow {
  kind: string;
  detail: string | null;
  device: { gpu?: string; memoryGb?: number; quality?: string } | null;
  game_version: string;
  created_at: string;
  user_id: string | null;
  guest: boolean;
  /** Só para separar convidados na conta de pessoas; nunca sai na resposta. */
  display_name?: string;
  in_match?: boolean;
}
export interface FeedbackLite {
  created_at: string;
  rating: number | null;
  category: string;
}
export interface SignupRow {
  day: string;
}

export interface DayPoint {
  day: string;
  newAccounts: number;
  matches: number;
  /** Contas diferentes que jogaram no dia. */
  activePlayers: number;
  avgSeconds: number | null;
  feedbacks: number;
  errors: number;
  crashes: number;
  drops: number;
  /** FPS médio dos relatórios do dia. */
  fps: number | null;
}

export interface Insights {
  now: string;
  days: number;
  series: DayPoint[];
  totals: {
    accounts: number;
    newAccounts: number;
    matches: number;
    activePlayers: number;
    /** Ativos nos últimos 7 dias e no último dia. */
    wau: number;
    dau: number;
    neverPlayed: number;
    avgSeconds: number | null;
    medianSeconds: number | null;
  };
  /** Início das partidas por hora do dia (Brasília), 24 posições. */
  hours: number[];
  retention: { day: number; eligible: number; returned: number }[];
  modes: Record<string, number>;
  reasons: Record<string, number>;
  versions: { version: string; matches: number; diags: number }[];
  durations: { label: string; count: number }[];
  /** Contra a IA: partidas em que alguma conta venceu. */
  vsAi: { matches: number; humanWins: number };
  countries: { id: string; picks: number; wins: number }[];
  topPlayers: { name: string; matches: number; wins: number }[];
  tournament: { signups: number; days: number; matches: number };
  health: {
    diag: Record<string, number>;
    perf: { reports: number; avgFps: number | null; low1Fps: number | null; buckets: { label: string; count: number }[]; pingP50: number | null; hitchesPerMin: number | null };
    gpus: { name: string; count: number }[];
    quality: Record<string, number>;
    drops: { matches: number; withDrops: number; drops: number; causes: Record<string, number> };
    recentErrors: { at: string; version: string; detail: string }[];
  };
  feedback: { count: number; avgRating: number | null; categories: Record<string, number> };
  /** Kaiser Analysis Panel (24/12): causas, prioridades e comparações, por período. */
  kap?: KapPeriods;
  error?: string;
}

export interface InsightsInput {
  kac?: KacRow[];
  profiles: ProfileRow[];
  matches: MatchRow[];
  players: PlayerRow[];
  plays: PlayRow[];
  diags: DiagRow[];
  feedback: FeedbackLite[];
  signups: SignupRow[];
}

const inc = (m: Record<string, number>, k: string, by = 1) => (m[k] = (m[k] ?? 0) + by);
const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const i = Math.floor(s.length / 2);
  return s.length % 2 ? s[i]! : Math.round((s[i - 1]! + s[i]!) / 2);
};
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const round1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

/** Hora (0–23) no fuso do painel. */
function hourOf(iso: string): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: STATS_POLICY.timeZone, hour: '2-digit', hour12: false }).format(new Date(iso))) % 24;
}

const DURATION_BUCKETS: [string, number][] = [
  ['< 5 min', 300],
  ['5–15 min', 900],
  ['15–30 min', 1800],
  ['30–60 min', 3600],
  ['1–2 h', 7200],
  ['> 2 h', Infinity],
];
const FPS_BUCKETS: [string, number][] = [
  ['< 20', 20],
  ['20–30', 30],
  ['30–45', 45],
  ['45–60', 60],
  ['60–100', 100],
  ['≥ 100', Infinity],
];

/** Calcula os indicadores a partir das linhas do banco (puro). */
export function buildInsights(input: InsightsInput, nowMs: number, days = INSIGHTS_POLICY.days): Insights {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) keys.push(dayKey(nowMs - i * 86_400_000));
  const idx = new Map(keys.map((k, i) => [k, i]));
  const series: DayPoint[] = keys.map((day) => ({ day, newAccounts: 0, matches: 0, activePlayers: 0, avgSeconds: null, feedbacks: 0, errors: 0, crashes: 0, drops: 0, fps: null }));
  const secs: number[][] = keys.map(() => []);
  const fpsDay: number[][] = keys.map(() => []);
  const activeDay: Set<string>[] = keys.map(() => new Set());
  const since = Date.parse(dayStartIso(nowMs, days - 1));

  for (const p of input.profiles) {
    const i = idx.get(dayKey(Date.parse(p.created_at)));
    if (i !== undefined) series[i]!.newAccounts++;
  }

  const matchById = new Map<string, MatchRow>();
  const hours = new Array<number>(24).fill(0);
  const modes: Record<string, number> = {};
  const reasons: Record<string, number> = {};
  const vMatches: Record<string, number> = {};
  const durations = DURATION_BUCKETS.map(([label]) => ({ label, count: 0 }));
  const allSecs: number[] = [];
  const drops = { matches: 0, withDrops: 0, drops: 0, causes: {} as Record<string, number> };
  const tourDays = new Set<string>();
  let tourMatches = 0;
  for (const m of input.matches) {
    const t = Date.parse(m.ended_at);
    if (!(t >= since)) continue;
    matchById.set(m.id, m);
    const i = idx.get(dayKey(t));
    if (i !== undefined) {
      series[i]!.matches++;
      secs[i]!.push(m.duration_seconds);
    }
    allSecs.push(m.duration_seconds);
    hours[hourOf(m.started_at)]!++;
    inc(modes, m.mode);
    inc(reasons, m.end_reason);
    inc(vMatches, m.game_version);
    durations[DURATION_BUCKETS.findIndex(([, max]) => m.duration_seconds < max)]!.count++;
    if (m.tour) {
      tourMatches++;
      tourDays.add(m.tour);
    }
    if (m.conn) {
      drops.matches++;
      const n = m.conn.reduce((a, c) => a + (c.drops ?? 0), 0);
      if (n > 0) drops.withDrops++;
      drops.drops += n;
      if (i !== undefined) series[i]!.drops += n;
      for (const c of m.conn) for (const [k, v] of Object.entries(c.causes ?? {})) inc(drops.causes, k, v);
    }
  }
  series.forEach((s, i) => (s.avgSeconds = secs[i]!.length ? Math.round(mean(secs[i]!)!) : null));

  const names = new Map(input.profiles.map((p) => [p.id, p.username ?? '—']));
  const countries = new Map<string, { picks: number; wins: number }>();
  const players = new Map<string, { matches: number; wins: number }>();
  const vsAi = { matches: 0, humanWins: 0 };
  const humanWon = new Set<string>();
  const active30 = new Set<string>();
  const active7 = new Set<string>();
  const active1 = new Set<string>();
  for (const p of input.players) {
    const m = matchById.get(p.match_id);
    if (!m) continue;
    if (p.is_ai) continue;
    const c = countries.get(p.country_id) ?? { picks: 0, wins: 0 };
    c.picks++;
    if (p.result === 'win') c.wins++;
    countries.set(p.country_id, c);
    if (m.mode === 'vs_ai' && p.result === 'win') humanWon.add(m.id);
    if (!p.player_id) continue;
    const t = Date.parse(m.ended_at);
    const i = idx.get(dayKey(t));
    if (i !== undefined) activeDay[i]!.add(p.player_id);
    active30.add(p.player_id);
    if (nowMs - t < 7 * 86_400_000) active7.add(p.player_id);
    if (nowMs - t < 86_400_000) active1.add(p.player_id);
    const pl = players.get(p.player_id) ?? { matches: 0, wins: 0 };
    pl.matches++;
    if (p.result === 'win') pl.wins++;
    players.set(p.player_id, pl);
  }
  series.forEach((s, i) => (s.activePlayers = activeDay[i]!.size));
  for (const m of matchById.values()) if (m.mode === 'vs_ai') vsAi.matches++;
  vsAi.humanWins = humanWon.size;

  // retenção: a conta voltou a jogar N dias (ou mais) depois de criada?
  const lastPlay = new Map<string, number>();
  for (const p of input.plays) {
    const t = Date.parse(p.ended_at);
    if (t > (lastPlay.get(p.player_id) ?? -Infinity)) lastPlay.set(p.player_id, t);
  }
  const created = new Map(input.profiles.map((p) => [p.id, Date.parse(p.created_at)]));
  const retention = INSIGHTS_POLICY.retention.map((d) => {
    let eligible = 0;
    let returned = 0;
    for (const [id, c] of created) {
      if (nowMs - c < d * 86_400_000) continue;
      eligible++;
      const last = lastPlay.get(id);
      if (last !== undefined && last - c >= d * 86_400_000) returned++;
    }
    return { day: d, eligible, returned };
  });
  let neverPlayed = 0;
  for (const id of created.keys()) if (!lastPlay.has(id)) neverPlayed++;

  // saúde técnica
  const diag: Record<string, number> = {};
  const vDiags: Record<string, number> = {};
  const gpus: Record<string, number> = {};
  const quality: Record<string, number> = {};
  const fpsAll: number[] = [];
  const lowAll: number[] = [];
  const pingAll: number[] = [];
  const hitchAll: number[] = [];
  const fpsBuckets = FPS_BUCKETS.map(([label]) => ({ label, count: 0 }));
  const recentErrors: Insights['health']['recentErrors'] = [];
  // quedas que o servidor registrou na hora (26/12) em partidas que não chegaram ao histórico; as outras já foram contadas
  const counted = new Set(input.matches.flatMap((m) => (m.conn ?? []).flatMap((c) => (c.events ?? []).map((e) => e.at))));
  for (const d of input.diags) {
    if (d.kind !== 'perf' || d.in_match === false || !d.detail?.startsWith('{"ev":"cut"')) continue;
    const c = cutOf(d.detail);
    const i = c && c.n <= DROP_EVENTS_MAX && !counted.has(c.at) ? idx.get(dayKey(Date.parse(c.at))) : undefined;
    if (i !== undefined) series[i]!.drops++;
  }
  const sortedDiags = [...input.diags].sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const d of sortedDiags) {
    const t = Date.parse(d.created_at);
    if (!(t >= since)) continue;
    // quedas e jornada (KAP) viajam como `perf` com o campo `ev`: não são relatórios de FPS
    if (d.kind === 'perf' && d.detail?.startsWith('{"ev":')) continue;
    inc(diag, d.kind);
    inc(vDiags, d.game_version);
    const i = idx.get(dayKey(t));
    if (d.kind === 'error') {
      if (i !== undefined) series[i]!.errors++;
      if (recentErrors.length < 25) recentErrors.push({ at: d.created_at, version: d.game_version, detail: (d.detail ?? '').slice(0, 300) });
    }
    if ((d.kind === 'abrupt_end' || (d.kind === 'context_lost' && !d.detail?.startsWith('escondido'))) && i !== undefined) series[i]!.crashes++;
    if (d.kind === 'perf' && d.detail) {
      try {
        const r = JSON.parse(d.detail) as { avgFps?: number; low1Fps?: number; pingP50?: number; hitchesPerMin?: number; quality?: string };
        if (typeof r.avgFps === 'number' && r.avgFps > 0) {
          fpsAll.push(r.avgFps);
          if (i !== undefined) fpsDay[i]!.push(r.avgFps);
          fpsBuckets[FPS_BUCKETS.findIndex(([, max]) => r.avgFps! < max)]!.count++;
        }
        if (typeof r.low1Fps === 'number') lowAll.push(r.low1Fps);
        if (typeof r.pingP50 === 'number' && r.pingP50 > 0) pingAll.push(r.pingP50);
        if (typeof r.hitchesPerMin === 'number') hitchAll.push(r.hitchesPerMin);
        const q = r.quality ?? d.device?.quality;
        if (q) inc(quality, q);
      } catch {
        // relatório malformado: ignora
      }
      if (d.device?.gpu) inc(gpus, d.device.gpu.slice(0, 120));
    }
  }
  series.forEach((s, i) => (s.fps = round1(mean(fpsDay[i]!))));

  const fbCat: Record<string, number> = {};
  const ratings: number[] = [];
  let fbCount = 0;
  for (const f of input.feedback) {
    const t = Date.parse(f.created_at);
    if (!(t >= since)) continue;
    fbCount++;
    inc(fbCat, f.category);
    if (f.rating !== null) ratings.push(f.rating);
    const i = idx.get(dayKey(t));
    if (i !== undefined) series[i]!.feedbacks++;
  }

  const versions = [...new Set([...Object.keys(vMatches), ...Object.keys(vDiags)])]
    .map((version) => ({ version, matches: vMatches[version] ?? 0, diags: vDiags[version] ?? 0 }))
    .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))
    .slice(0, 12);

  return {
    now: new Date(nowMs).toISOString(),
    days,
    series,
    totals: {
      accounts: input.profiles.length,
      newAccounts: series.reduce((a, s) => a + s.newAccounts, 0),
      matches: matchById.size,
      activePlayers: active30.size,
      wau: active7.size,
      dau: active1.size,
      neverPlayed,
      avgSeconds: allSecs.length ? Math.round(mean(allSecs)!) : null,
      medianSeconds: median(allSecs),
    },
    hours,
    retention,
    modes,
    reasons,
    versions,
    durations,
    vsAi,
    countries: [...countries]
      .map(([id, c]) => ({ id, ...c }))
      .sort((a, b) => b.picks - a.picks)
      .slice(0, INSIGHTS_POLICY.topCountries),
    topPlayers: [...players]
      .map(([id, p]) => ({ name: names.get(id) ?? '—', ...p }))
      .sort((a, b) => b.matches - a.matches || b.wins - a.wins)
      .slice(0, INSIGHTS_POLICY.topPlayers),
    tournament: { signups: input.signups.length, days: tourDays.size, matches: tourMatches },
    health: {
      diag,
      perf: {
        reports: fpsAll.length,
        avgFps: round1(mean(fpsAll)),
        low1Fps: round1(mean(lowAll)),
        buckets: fpsBuckets,
        pingP50: median(pingAll),
        hitchesPerMin: round1(mean(hitchAll)),
      },
      gpus: Object.entries(gpus)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, INSIGHTS_POLICY.topGpus),
      quality,
      drops,
      recentErrors,
    },
    feedback: { count: fbCount, avgRating: round1(mean(ratings)), categories: fbCat },
  };
}

const PAGE = 1000;
/**
 * Lê uma consulta inteira, página por página: o Supabase devolve no máximo 1000 linhas por pedido, sem avisar, e uma
 * análise sobre um pedaço dos dados diria coisas erradas (24/12).
 */
export async function allRows(query: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>, max = 200_000): Promise<{ data: unknown[] | null; error: unknown }> {
  const data: unknown[] = [];
  for (let from = 0; from < max; from += PAGE) {
    const r = await query(from, from + PAGE - 1);
    if (r.error) return { data: data.length ? data : null, error: r.error };
    data.push(...(r.data ?? []));
    if ((r.data?.length ?? 0) < PAGE) break;
  }
  return { data, error: null };
}

/** Lê o banco (só leitura) e devolve os indicadores, com cache. */
export class DbInsightsCache {
  private cached: { at: number; value: Insights } | null = null;
  private pending: Promise<Insights> | null = null;

  constructor(private readonly sb: () => SupabaseClient | null) {}

  get(now: number): Promise<Insights> {
    if (this.cached && now - this.cached.at < INSIGHTS_POLICY.cacheMs) return Promise.resolve(this.cached.value);
    // várias abas ou regiões pedindo junto: uma consulta só
    this.pending ??= this.load(now).finally(() => (this.pending = null));
    return this.pending;
  }

  private async load(now: number): Promise<Insights> {
    const empty = (error: string): Insights => ({ ...buildInsights({ profiles: [], matches: [], players: [], plays: [], diags: [], feedback: [], signups: [] }, now), error });
    const sb = this.sb();
    if (!sb) return empty('Sem Supabase neste servidor');
    const since = dayStartIso(now, INSIGHTS_POLICY.days - 1);
    try {
      const [profiles, matches, players, plays, diags, feedback, signups, kac] = await Promise.all([
        allRows((a, b) => sb.from('profiles').select('id, username, created_at').order('id').range(a, b)),
        allRows((a, b) =>
          sb.from('matches').select('id, started_at, ended_at, duration_seconds, mode, end_reason, game_version, conn:report->connection, tech:report->tech, tour:report->>tournament').gte('ended_at', since).order('id').range(a, b),
        ),
        allRows((a, b) => sb.from('match_players').select('match_id, slot, player_id, is_ai, country_id, result, matches!inner(ended_at)').gte('matches.ended_at', since).order('match_id').order('slot').range(a, b)),
        allRows((a, b) => sb.from('match_players').select('player_id, matches!inner(ended_at)').not('player_id', 'is', null).order('match_id').order('slot').range(a, b)),
        allRows((a, b) => sb.from('client_diagnostics').select('kind, detail, device, game_version, created_at, user_id, guest, display_name, in_match').gte('created_at', since).order('id', { ascending: false }).range(a, b), 20_000),
        allRows((a, b) => sb.from('feedback').select('created_at, rating, category').gte('created_at', since).order('id').range(a, b)),
        allRows((a, b) => sb.from('tournament_signups').select('day').gte('created_at', since).order('day').order('user_id').range(a, b)),
        allRows((a, b) => sb.from('kac_events').select('category, severity, occurred_at').gte('occurred_at', since).order('id').range(a, b), 10_000),
      ]);
      const flat = (rows: unknown) =>
        ((rows ?? []) as ({ player_id: string; matches: { ended_at: string } | { ended_at: string }[] } & Record<string, unknown>)[]).map((r) => ({
          ...r,
          ended_at: Array.isArray(r.matches) ? r.matches[0]?.ended_at : r.matches?.ended_at,
        }));
      const input: InsightsInput = {
          profiles: (profiles.data ?? []) as ProfileRow[],
          matches: (matches.data ?? []) as unknown as MatchRow[],
          players: (players.data ?? []) as unknown as PlayerRow[],
          plays: flat(plays.data).filter((r) => r.ended_at) as PlayRow[],
          diags: (diags.data ?? []) as DiagRow[],
          feedback: (feedback.data ?? []) as FeedbackLite[],
          signups: (signups.data ?? []) as SignupRow[],
          kac: (kac.data ?? []) as KacRow[],
      };
      const value = buildInsights(input, now);
      try {
        value.kap = analyze(input, now);
      } catch (err) {
        // um relatório estranho não pode apagar o resto do painel
        log.error('KAP: análise falhou', { err: String(err) });
        value.error = 'A análise de causas falhou (ver o registro do servidor)';
      }
      const failed = [profiles, matches, players, plays, diags, feedback, signups, kac].some((r) => r.error);
      if (failed) value.error = 'Falha parcial na consulta ao banco';
      this.cached = { at: now, value };
      return value;
    } catch {
      return empty('Banco indisponível');
    }
  }
}
