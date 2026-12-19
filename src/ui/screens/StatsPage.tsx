import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Download,
  Gauge,
  LayoutDashboard,
  MessageSquare,
  RefreshCw,
  Server,
  Star,
  Swords,
  TrendingDown,
  TrendingUp,
  Trophy,
  UserRound,
  Users,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { COUNTRIES } from '../../../shared/data/countries.ts';
import { REGIONS } from '../../net/regionState.ts';
import { SERVER_CANDIDATES } from '../../net/servers.ts';
import { serverTag } from '../components/ConnectionBadge.tsx';
import { httpBase } from '../../net/regions.ts';
import { classifyGpu, gpuLabel } from '../../lib/gpuInfo.ts';
import { BarChart, BarList, Legend, LineChart, SERIES, STATUS, Sparkline } from './panel/charts.tsx';

/**
 * Painel de números (06/11; refeito em 19/12, 2.5.8), só por link direto: `/painel#<chave>`. A chave fica no fragmento
 * do link (o navegador não a envia a servidor nenhum) e segue no cabeçalho Authorization para o `/stats` de cada região.
 * Sem chave válida, a página não mostra nada. Com a chave pública, só a visão geral; com a chave de detalhes, as abas de
 * crescimento, partidas, saúde técnica e jogadores (`/stats/details` e `/stats/insights`). Não há link para ela no jogo
 * e ela pede para não ser indexada.
 */
interface RegionStats {
  now: string;
  region: string | null;
  online: number;
  inMatches: number;
  matchesRunning: number;
  db: {
    accounts: number | null;
    today: { matches: number; avgSeconds: number | null } | null;
    week: { matches: number; avgSeconds: number | null } | null;
    error?: string;
  };
  server: { since: string; today: { matches: number; avgSeconds: number | null; guestOnly: number } };
}

/** `/health` de cada servidor (público): versão, salas e o pior caso do KNPS entre as partidas. */
interface Health {
  version?: string;
  rooms?: number;
  playing?: number;
  players?: number;
  knps?: { tickP95Ms?: number; loopLagP95Ms?: number; loopLagMaxMs?: number; orderP50Ms?: number; orderP95Ms?: number; queueP95Bytes?: number; rateLimitedMsgs?: number };
}

/**
 * Servidores consultados (23/11): as regiões e também o principal e a reserva da alternância (Railway e Render), cada
 * um com a etiqueta do indicador de conexão. Os números de partidas e jogadores somam; os do banco vêm de um só.
 */
export function panelServers(regions: readonly { label: string; url: string }[], candidates: readonly string[]): { label: string; url: string }[] {
  const out = regions.map((r) => ({ label: r.label, url: r.url }));
  for (const url of candidates) if (!out.some((r) => r.url === url)) out.push({ label: serverTag(url) ?? 'Servidor', url });
  // com uma região só (o padrão), a etiqueta genérica vira a do servidor
  return out.map((r) => (r.label === 'Servidor' ? { ...r, label: serverTag(r.url) ?? r.label } : r));
}

const SERVERS = panelServers(REGIONS, SERVER_CANDIDATES);

type Result = { label: string; ok: true; data: RegionStats; health: Health | null; ms: number } | { label: string; ok: false; status: number | null; health: Health | null };

/** Detalhes (07/11, só com a chave de detalhes): feedbacks e últimas partidas. */
interface MatchPlayer {
  name: string;
  ai: boolean;
  guest?: boolean;
  country: string;
  result: string;
  /** E-mail da conta (11/11; só jogadores com conta). */
  email?: string;
  /** Números gravados no fim da partida (24/11; só nas partidas do banco). */
  stats?: { gathered: number; spent: number; built: number; structuresLost: number; destroyed: number; produced: number; unitsLost: number; kills: number; damage: number };
}
interface AccountRow {
  email: string | null;
  username: string | null;
  displayName: string | null;
  createdAt: string;
  lastSignIn: string | null;
  confirmed: boolean;
  provider: string | null;
  matches: number;
  feedbacks: number;
}
interface RecentMatch {
  endedAt: string;
  durationSeconds: number;
  mode: string;
  map: string | null;
  reason: string;
  players: MatchPlayer[];
}
interface FeedbackRow {
  id: number;
  created_at: string;
  display_name: string;
  email?: string;
  guest: boolean;
  category: string;
  rating: number | null;
  message: string;
  game_version: string;
}
interface RegionDetails {
  region: string | null;
  recent: RecentMatch[];
  db: {
    feedback: FeedbackRow[] | null;
    matches: { ended_at: string; duration_seconds: number; mode: string; end_reason: string; room?: string; players: MatchPlayer[] }[] | null;
    accounts?: AccountRow[] | null;
    error?: string;
  };
}
type Details = { label: string; data: RegionDetails };

/** Indicadores (19/12): ver `server/insights.ts`. */
interface DayPoint {
  day: string;
  newAccounts: number;
  matches: number;
  activePlayers: number;
  avgSeconds: number | null;
  feedbacks: number;
  errors: number;
  crashes: number;
  drops: number;
  fps: number | null;
}
interface Insights {
  now: string;
  days: number;
  series: DayPoint[];
  totals: { accounts: number; newAccounts: number; matches: number; activePlayers: number; wau: number; dau: number; neverPlayed: number; avgSeconds: number | null; medianSeconds: number | null };
  hours: number[];
  retention: { day: number; eligible: number; returned: number }[];
  modes: Record<string, number>;
  reasons: Record<string, number>;
  versions: { version: string; matches: number; diags: number }[];
  durations: { label: string; count: number }[];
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
  error?: string;
}

const CATEGORY: Record<string, string> = { bug: 'Bug', suggestion: 'Sugestão', balance: 'Balanceamento', praise: 'Elogio', other: 'Outro' };
const MODE: Record<string, string> = { vs_ai: 'Contra a IA', pvp: 'Multijogador' };
const REASON: Record<string, string> = {
  hq_destroyed: 'QG destruído',
  forfeit: 'Rendição',
  disconnect: 'Desconexão',
  draw: 'Empate',
  space_program: 'Programa Espacial',
  economic: 'Econômica',
  diplomatic: 'Diplomática',
};
const MAP: Record<string, string> = { continental: 'Continental', rivers: 'Rios e Pontes', mountains: 'Montanhoso', desert: 'Deserto', ocean: 'Oceano Central', islands: 'Arquipélago' };
const DIAG: Record<string, string> = {
  perf: 'Relatórios de FPS',
  error: 'Erros de script',
  abrupt_end: 'Página fechou na partida',
  context_lost: 'Gráficos perdidos',
  context_restored: 'Gráficos recuperados',
  context_failed: 'Gráficos não voltaram',
  safe_mode: 'Modo leve automático',
};
const GPU_KIND: Record<string, string> = { dedicated: 'dedicada', integrated: 'integrada', software: 'software', mobile: 'celular', unknown: '?' };
const COUNTRY = new Map(COUNTRIES.map((c) => [c.id, c.name]));

const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const dayLabel = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

const REFRESH_MS = 20_000;

function duration(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min ${String(s).padStart(2, '0')} s`;
}

const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString('pt-BR'));
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—');
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);

/** Card do painel: fundo grafite, borda fina, título pequeno e ação opcional à direita. */
function Card({ title, icon: Icon, action, className = '', children, note }: { title?: string; icon?: LucideIcon; action?: ReactNode; className?: string; children: ReactNode; note?: ReactNode }) {
  return (
    <section className={`min-w-0 rounded-md border border-white/[0.07] bg-ink-900/80 p-4 ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex flex-wrap items-center gap-2">
          {Icon && <Icon size={15} className="text-ink-400" aria-hidden />}
          {title && <h2 className="text-[13px] font-semibold tracking-wide text-ink-100">{title}</h2>}
          {action && <div className="ml-auto flex items-center gap-2">{action}</div>}
        </header>
      )}
      {note && <p className="-mt-1.5 mb-3 text-xs text-ink-400">{note}</p>}
      {children}
    </section>
  );
}

/** Número principal com variação contra o período anterior e a forma da tendência. */
function Kpi({ label, value, note, delta, spark, color }: { label: string; value: string; note?: string; delta?: number | null; spark?: (number | null)[]; color?: string }) {
  const up = delta !== null && delta !== undefined && delta > 0;
  const down = delta !== null && delta !== undefined && delta < 0;
  return (
    <section className="flex min-w-0 flex-col gap-1 rounded-md border border-white/[0.07] bg-ink-900/80 px-4 py-3">
      <span className="text-[11px] font-semibold tracking-[0.08em] text-ink-400 uppercase">{label}</span>
      <div className="flex items-end justify-between gap-2">
        <span className="nc-num text-[28px] leading-none font-semibold text-ink-100">{value}</span>
        {spark && <Sparkline values={spark} color={color} />}
      </div>
      <span className="flex items-center gap-1.5 text-xs text-ink-400">
        {delta !== null && delta !== undefined && (
          <span className={`flex items-center gap-0.5 font-semibold ${up ? 'text-[#53c556]' : down ? 'text-[#f18a59]' : 'text-ink-300'}`}>
            {up ? <TrendingUp size={12} aria-hidden /> : down ? <TrendingDown size={12} aria-hidden /> : null}
            {delta > 0 ? '+' : ''}
            {Math.round(delta)}%
          </span>
        )}
        {note}
      </span>
    </section>
  );
}

/** Estado com ícone e rótulo (nunca só a cor). */
function StatusPill({ level, children }: { level: 'good' | 'warning' | 'critical'; children: ReactNode }) {
  const Icon = level === 'good' ? CheckCircle2 : level === 'warning' ? AlertTriangle : XCircle;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-ink-200">
      <Icon size={13} style={{ color: STATUS[level] }} aria-hidden />
      {children}
    </span>
  );
}

/** Baixa um CSV (separador ";" para abrir direto no Excel em português). */
function downloadCsv(name: string, rows: (string | number | null)[][]): void {
  const csv = rows.map((r) => r.map((c) => (c === null ? '' : /[;"\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : String(c))).join(';')).join('\n');
  const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CsvButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="flex items-center gap-1 rounded-sm border border-white/10 px-2 py-1 text-xs text-ink-300 hover:text-ink-100" onClick={onClick}>
      <Download size={12} aria-hidden />
      CSV
    </button>
  );
}

type Tab = 'overview' | 'growth' | 'matches' | 'health' | 'players';
const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Visão geral', icon: LayoutDashboard },
  { id: 'growth', label: 'Crescimento', icon: TrendingUp },
  { id: 'matches', label: 'Partidas', icon: Swords },
  { id: 'health', label: 'Saúde técnica', icon: Gauge },
  { id: 'players', label: 'Jogadores', icon: Users },
];
const PERIODS = [7, 14, 30] as const;

export function StatsPage() {
  const [token] = useState(() => decodeURIComponent(location.hash.replace(/^#/, '')));
  const [results, setResults] = useState<Result[] | null>(null);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);
  const [details, setDetails] = useState<Details[]>([]);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(14);

  useEffect(() => {
    document.title = 'Painel · Nations Commander';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    const auth = { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' as const };
    const health = (base: string) =>
      fetch(`${base}/health`, { cache: 'no-store' })
        .then((r) => (r.ok ? (r.json() as Promise<Health>) : null))
        .catch(() => null);
    const out = await Promise.all(
      SERVERS.map(async (r): Promise<Result> => {
        const base = httpBase(r.url);
        const h = health(base);
        const t0 = performance.now();
        try {
          const res = await fetch(`${base}/stats`, auth);
          const ms = Math.round(performance.now() - t0);
          if (!res.ok) return { label: r.label, ok: false, status: res.status, health: await h };
          return { label: r.label, ok: true, data: (await res.json()) as RegionStats, health: await h, ms };
        } catch {
          return { label: r.label, ok: false, status: null, health: await h };
        }
      }),
    );
    const det = await Promise.all(
      SERVERS.map(async (r): Promise<Details | null> => {
        try {
          const res = await fetch(`${httpBase(r.url)}/stats/details`, auth);
          return res.ok ? { label: r.label, data: (await res.json()) as RegionDetails } : null;
        } catch {
          return null;
        }
      }),
    );
    // os indicadores vêm do banco, igual para todos: o primeiro servidor que responder
    let ins: Insights | null = null;
    for (const r of SERVERS) {
      try {
        const res = await fetch(`${httpBase(r.url)}/stats/insights`, auth);
        if (res.ok) {
          ins = (await res.json()) as Insights;
          if (!ins.error) break;
        }
      } catch {
        // tenta o próximo
      }
    }
    setInsights(ins);
    setDetails(det.filter((d): d is Details => !!d));
    setResults(out);
    setUpdated(new Date());
    setLoading(false);
  }, [token]);

  useEffect(() => {
    // primeira leitura logo depois de montar (fora do corpo do efeito) e depois a cada REFRESH_MS
    const first = setTimeout(() => void load(), 0);
    const id = setInterval(() => void load(), REFRESH_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [load]);

  const ok = (results ?? []).filter((r): r is Extract<Result, { ok: true }> => r.ok);
  const denied = !!results && results.length > 0 && ok.length === 0;
  // sem chave ou sem acesso, a página não diz nada sobre o que existe aqui
  if (!token || denied)
    return (
      <div className="flex h-full w-full items-center justify-center bg-ink-950 text-sm text-ink-400">
        <span>Página não encontrada.</span>
      </div>
    );

  const full = details.length > 0 || !!insights;
  const tabs = full ? TABS : TABS.slice(0, 1);
  const current = tabs.some((t) => t.id === tab) ? tab : 'overview';

  return (
    <div className="h-full w-full overflow-auto bg-ink-950 text-ink-200">
      <div className="sticky top-0 z-20 border-b border-white/[0.07] bg-ink-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <Activity size={18} className="text-brass-400" aria-hidden />
            <div>
              <h1 className="text-[15px] leading-tight font-semibold text-ink-100">Nations Commander · Painel</h1>
              <div className="text-[11px] text-ink-400">Uso restrito dos desenvolvedores · horário de Brasília</div>
            </div>
          </div>
          <nav className="flex flex-wrap gap-1" aria-label="Seções do painel">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-pressed={current === t.id}
                className={`flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-xs font-semibold ${current === t.id ? 'bg-white/[0.08] text-ink-100' : 'text-ink-400 hover:text-ink-200'}`}
              >
                <t.icon size={13} aria-hidden />
                {t.label}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-xs text-ink-400">
            {full && current !== 'overview' && current !== 'players' && (
              <div className="flex overflow-hidden rounded-sm border border-white/10" role="group" aria-label="Período">
                {PERIODS.map((p) => (
                  <button key={p} onClick={() => setPeriod(p)} aria-pressed={period === p} className={`px-2 py-1 ${period === p ? 'bg-white/[0.08] text-ink-100' : 'hover:text-ink-200'}`}>
                    {p} dias
                  </button>
                ))}
              </div>
            )}
            <span className="nc-num">{updated ? `Atualizado ${updated.toLocaleTimeString('pt-BR')}` : 'Carregando…'}</span>
            <button className="nc-icon-btn" onClick={() => void load()} disabled={loading} aria-label="Atualizar agora">
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} aria-hidden />
            </button>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {insights?.error && (
          <p className="mb-4 flex items-center gap-1.5 text-xs text-ink-300">
            <AlertTriangle size={13} style={{ color: STATUS.warning }} aria-hidden />
            Indicadores: {insights.error}
          </p>
        )}
        {current === 'overview' && (
          <div className="flex flex-col gap-4">
            <Overview results={results ?? []} ok={ok} insights={insights} />
            {/* feedbacks e últimas partidas na primeira tela, como no painel antigo (só com a chave de detalhes) */}
            {details.length > 0 && <DetailsPanels details={details} />}
          </div>
        )}
        {current === 'growth' && insights && <Growth ins={insights} period={period} />}
        {current === 'matches' && (insights ? <Matches ins={insights} period={period} details={details} /> : <Waiting />)}
        {current === 'health' && (insights ? <Health ins={insights} period={period} results={results ?? []} /> : <Waiting />)}
        {current === 'players' && (
          <div className="flex flex-col gap-4">
            {insights && <PlayersTop ins={insights} />}
            {details.length > 0 && <AccountsPanel details={details} />}
          </div>
        )}
        {current === 'growth' && !insights && <Waiting />}
      </main>
    </div>
  );
}

function Waiting() {
  return <p className="text-sm text-ink-400">Carregando os indicadores do banco…</p>;
}

/** Os últimos `n` dias da série e os `n` anteriores (para a variação). */
function window2(series: DayPoint[], n: number): { cur: DayPoint[]; prev: DayPoint[] | null } {
  const cur = series.slice(-n);
  const prev = series.length >= 2 * n ? series.slice(-2 * n, -n) : null;
  return { cur, prev };
}
const deltaOf = (cur: number, prev: number | null) => (prev === null || prev === 0 ? null : ((cur - prev) / prev) * 100);

function Overview({ results, ok, insights }: { results: Result[]; ok: Extract<Result, { ok: true }>[]; insights: Insights | null }) {
  const db = ok.find((r) => r.data.db.accounts !== null)?.data.db ?? ok[0]?.data.db;
  const online = sum(ok.map((r) => r.data.online));
  const inMatches = sum(ok.map((r) => r.data.inMatches));
  const running = sum(ok.map((r) => r.data.matchesRunning));
  const srvToday = sum(ok.map((r) => r.data.server.today.matches));
  const srvGuest = sum(ok.map((r) => r.data.server.today.guestOnly));
  const srvSeconds = sum(ok.map((r) => (r.data.server.today.avgSeconds ?? 0) * r.data.server.today.matches));
  const s = insights?.series ?? [];
  const { cur, prev } = window2(s, 7);
  const d1 = insights?.retention.find((r) => r.day === 1);
  const d7 = insights?.retention.find((r) => r.day === 7);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Online agora" value={num(online)} note={`${num(inMatches)} em partida · ${num(running)} ${running === 1 ? 'partida' : 'partidas'} rodando`} />
        <Kpi label="Contas registradas" value={num(db?.accounts)} note={db?.error ?? (insights ? `+${num(sum(cur.map((d) => d.newAccounts)))} nos últimos 7 dias` : 'Perfis no Supabase')} />
        <Kpi
          label="Partidas hoje"
          value={num(db?.today?.matches)}
          note={`${num(srvToday)} nos servidores (${num(srvGuest)} só de convidados)`}
          spark={insights ? s.slice(-14).map((d) => d.matches) : undefined}
          color={SERIES[0]}
        />
        <Kpi
          label="Duração média hoje"
          value={duration(db?.today?.avgSeconds)}
          note={`7 dias: ${duration(db?.week?.avgSeconds)} · servidores: ${duration(srvToday ? Math.round(srvSeconds / srvToday) : null)}`}
        />
      </div>
      {insights && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi
            label="Jogadores ativos (7 dias)"
            value={num(insights.totals.wau)}
            note={`${num(insights.totals.dau)} nas últimas 24 h · contas que jogaram`}
            spark={s.slice(-14).map((d) => d.activePlayers)}
            color={SERIES[1]}
          />
          <Kpi
            label="Partidas (7 dias)"
            value={num(sum(cur.map((d) => d.matches)))}
            delta={deltaOf(sum(cur.map((d) => d.matches)), prev ? sum(prev.map((d) => d.matches)) : null)}
            note="contra os 7 dias anteriores"
          />
          <Kpi
            label="Retenção D1 · D7"
            value={`${d1 ? pct(d1.returned, d1.eligible) : '—'} · ${d7 ? pct(d7.returned, d7.eligible) : '—'}`}
            note="contas que voltaram a jogar depois de 1 e de 7 dias"
          />
          <Kpi
            label="FPS médio (30 dias)"
            value={insights.health.perf.avgFps === null ? '—' : String(Math.round(insights.health.perf.avgFps))}
            note={`1% pior: ${insights.health.perf.low1Fps ?? '—'} · ${num(insights.health.perf.reports)} relatórios`}
            spark={s.slice(-14).map((d) => d.fps)}
            color={SERIES[2]}
          />
        </div>
      )}
      {insights && (
        <Card
          title="Atividade diária"
          icon={Activity}
          note="Partidas gravadas no banco e contas diferentes que jogaram em cada dia (últimos 30 dias)."
          action={<CsvButton onClick={() => seriesCsv(insights)} />}
        >
          <Legend
            items={[
              { name: 'Partidas', color: SERIES[0] },
              { name: 'Jogadores ativos', color: SERIES[1] },
            ]}
          />
          <LineChart
            labels={s.map((d) => dayLabel(d.day))}
            series={[
              { name: 'Partidas', color: SERIES[0], values: s.map((d) => d.matches) },
              { name: 'Jogadores ativos', color: SERIES[1], values: s.map((d) => d.activePlayers) },
            ]}
          />
        </Card>
      )}
      <ServersCard results={results} />
    </div>
  );
}

function seriesCsv(ins: Insights): void {
  downloadCsv(`painel-${ins.now.slice(0, 10)}.csv`, [
    ['dia', 'contas novas', 'partidas', 'jogadores ativos', 'duração média (s)', 'feedbacks', 'erros', 'fins abruptos', 'quedas', 'FPS médio'],
    ...ins.series.map((d) => [d.day, d.newAccounts, d.matches, d.activePlayers, d.avgSeconds, d.feedbacks, d.errors, d.crashes, d.drops, d.fps]),
  ]);
}

function ServersCard({ results }: { results: Result[] }) {
  return (
    <Card title="Servidores" icon={Server} note="Ao vivo. Laço e ordem são o pior caso entre as partidas rodando agora (KNPS); a contagem do dia zera a cada reinício.">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[46rem] text-left text-xs">
          <thead className="text-ink-400">
            <tr className="border-b border-white/[0.07]">
              <th className="py-2 pr-3 font-semibold">Servidor</th>
              <th className="py-2 pr-3 font-semibold">Estado</th>
              <th className="py-2 pr-3 font-semibold">Versão</th>
              <th className="py-2 pr-3 text-right font-semibold">Online</th>
              <th className="py-2 pr-3 text-right font-semibold">Em partida</th>
              <th className="py-2 pr-3 text-right font-semibold">Partidas hoje</th>
              <th className="py-2 pr-3 text-right font-semibold">Ordem p95</th>
              <th className="py-2 pr-3 text-right font-semibold">Laço máx.</th>
              <th className="py-2 pr-3 text-right font-semibold">Resposta</th>
              <th className="py-2 font-semibold">No ar desde</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => {
              const k = r.health?.knps;
              const lag = k?.loopLagMaxMs ?? 0;
              return (
                <tr key={r.label} className="border-b border-white/[0.04]">
                  <td className="py-2 pr-3 font-semibold text-ink-100">{r.label}</td>
                  <td className="py-2 pr-3">
                    {r.ok ? (
                      <StatusPill level={lag > 250 ? 'warning' : 'good'}>{lag > 250 ? 'Laço lento' : 'No ar'}</StatusPill>
                    ) : (
                      <StatusPill level="critical">Sem resposta{r.status ? ` (${r.status})` : ''}</StatusPill>
                    )}
                  </td>
                  <td className="nc-num py-2 pr-3">{r.health?.version ?? '—'}</td>
                  <td className="nc-num py-2 pr-3 text-right">{r.ok ? num(r.data.online) : '—'}</td>
                  <td className="nc-num py-2 pr-3 text-right">{r.ok ? num(r.data.inMatches) : '—'}</td>
                  <td className="nc-num py-2 pr-3 text-right">{r.ok ? num(r.data.server.today.matches) : '—'}</td>
                  <td className="nc-num py-2 pr-3 text-right">{k?.orderP95Ms ? `${Math.round(k.orderP95Ms)} ms` : '—'}</td>
                  <td className="nc-num py-2 pr-3 text-right">{k?.loopLagMaxMs ? `${Math.round(k.loopLagMaxMs)} ms` : '—'}</td>
                  <td className="nc-num py-2 pr-3 text-right">{r.ok ? `${r.ms} ms` : '—'}</td>
                  <td className="py-2 text-ink-400">{r.ok ? new Date(r.data.server.since).toLocaleString('pt-BR') : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Growth({ ins, period }: { ins: Insights; period: number }) {
  const { cur, prev } = window2(ins.series, period);
  const labels = cur.map((d) => dayLabel(d.day));
  const newAcc = sum(cur.map((d) => d.newAccounts));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label={`Contas novas (${period} dias)`} value={num(newAcc)} delta={deltaOf(newAcc, prev ? sum(prev.map((d) => d.newAccounts)) : null)} note="contra o período anterior" />
        <Kpi label="Ativos (30 dias)" value={num(ins.totals.activePlayers)} note={`${num(ins.totals.wau)} em 7 dias · ${num(ins.totals.dau)} em 24 h`} />
        <Kpi label="Fidelidade (DAU/MAU)" value={pct(ins.totals.dau, ins.totals.activePlayers)} note="ativos hoje sobre ativos no mês" />
        <Kpi label="Nunca jogaram" value={num(ins.totals.neverPlayed)} note={`${pct(ins.totals.neverPlayed, ins.totals.accounts)} das ${num(ins.totals.accounts)} contas`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Contas novas por dia" icon={UserRound}>
          <BarChart labels={labels} values={cur.map((d) => d.newAccounts)} color={SERIES[0]} />
        </Card>
        <Card title="Jogadores ativos por dia" icon={Users} note="Contas diferentes com pelo menos uma partida gravada no dia.">
          <LineChart labels={labels} series={[{ name: 'Jogadores ativos', color: SERIES[1], values: cur.map((d) => d.activePlayers) }]} height={170} />
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Retenção" icon={TrendingUp} note="Das contas com idade suficiente, quantas jogaram de novo pelo menos N dias depois de criadas.">
          <div className="grid grid-cols-3 gap-3">
            {ins.retention.map((r) => (
              <div key={r.day} className="rounded-sm bg-ink-850 px-3 py-2">
                <div className="text-[11px] font-semibold tracking-wide text-ink-400 uppercase">D{r.day}</div>
                <div className="nc-num text-2xl font-semibold text-ink-100">{pct(r.returned, r.eligible)}</div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-800">
                  <div className="h-full rounded-full" style={{ width: r.eligible ? `${(r.returned / r.eligible) * 100}%` : 0, background: SERIES[0] }} />
                </div>
                <div className="mt-1 text-[11px] text-ink-400">
                  {num(r.returned)} de {num(r.eligible)}
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Horário das partidas" icon={Activity} note="Início das partidas por hora do dia (Brasília), últimos 30 dias: os picos mostram quando há gente para jogar.">
          <BarChart labels={ins.hours.map((_, h) => `${h}h`)} values={ins.hours} color={SERIES[2]} labelEvery={3} height={160} />
        </Card>
      </div>
    </div>
  );
}

function Matches({ ins, period, details }: { ins: Insights; period: number; details: Details[] }) {
  const { cur, prev } = window2(ins.series, period);
  const labels = cur.map((d) => dayLabel(d.day));
  const matches = sum(cur.map((d) => d.matches));
  // mapas: só as partidas da memória dos servidores sabem o mapa
  const maps: Record<string, number> = {};
  for (const d of details) for (const m of d.data.recent) if (m.map) maps[m.map] = (maps[m.map] ?? 0) + 1;
  const entries = (r: Record<string, number>, names: Record<string, string>) =>
    Object.entries(r)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => ({ label: names[k] ?? k, value: v }));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label={`Partidas (${period} dias)`} value={num(matches)} delta={deltaOf(matches, prev ? sum(prev.map((d) => d.matches)) : null)} note="contra o período anterior" />
        <Kpi label="Duração média · mediana" value={`${duration(ins.totals.avgSeconds).replace(/ \d+ s$/, '')}`} note={`mediana ${duration(ins.totals.medianSeconds)} (30 dias)`} />
        <Kpi label="Vitórias contra a IA" value={pct(ins.vsAi.humanWins, ins.vsAi.matches)} note={`${num(ins.vsAi.humanWins)} de ${num(ins.vsAi.matches)} partidas contra a IA`} />
        <Kpi
          label="Torneio diário"
          value={num(ins.tournament.signups)}
          note={`inscrições · ${num(ins.tournament.matches)} partidas em ${num(ins.tournament.days)} ${ins.tournament.days === 1 ? 'dia' : 'dias'}`}
        />
      </div>
      <Card
        title="Partidas e duração por dia"
        icon={Swords}
        note="Duração média em minutos; partidas gravadas no banco (com pelo menos uma conta)."
        action={<CsvButton onClick={() => seriesCsv(ins)} />}
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <div className="mb-1 text-xs text-ink-400">Partidas</div>
            <BarChart labels={labels} values={cur.map((d) => d.matches)} color={SERIES[0]} />
          </div>
          <div>
            <div className="mb-1 text-xs text-ink-400">Duração média (min)</div>
            <LineChart
              labels={labels}
              series={[
                {
                  name: 'Duração média',
                  color: SERIES[1],
                  values: cur.map((d) => (d.avgSeconds === null ? null : Math.round(d.avgSeconds / 6) / 10)),
                  format: (v) => `${String(v).replace('.', ',')} min`,
                },
              ]}
              height={170}
            />
          </div>
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Duração" icon={Activity}>
          <BarList rows={ins.durations.map((d) => ({ label: d.label, value: d.count }))} />
        </Card>
        <Card title="Como acabaram" icon={Trophy}>
          <BarList rows={entries(ins.reasons, REASON)} color={SERIES[1]} />
        </Card>
        <Card title="Modo" icon={Bot}>
          <BarList rows={entries(ins.modes, MODE)} color={SERIES[2]} />
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Países mais escolhidos" icon={Users} note="Jogadores humanos, 30 dias; ao lado, a taxa de vitória.">
          <BarList rows={ins.countries.map((c) => ({ label: COUNTRY.get(c.id) ?? c.id, value: c.picks, note: pct(c.wins, c.picks) }))} />
        </Card>
        <Card title="Mapas" icon={LayoutDashboard} note="Últimas partidas de cada servidor desde o reinício (o banco não grava o mapa).">
          <BarList rows={entries(maps, MAP)} color={SERIES[1]} />
        </Card>
        <Card title="Versões do jogo" icon={Server} note="Partidas e diagnósticos por versão, 30 dias.">
          <BarList rows={ins.versions.map((v) => ({ label: `v${v.version}`, value: v.matches, note: `${num(v.diags)} diag.` }))} color={SERIES[2]} />
        </Card>
      </div>
    </div>
  );
}

function Health({ ins, period, results }: { ins: Insights; period: number; results: Result[] }) {
  const { cur } = window2(ins.series, period);
  const labels = cur.map((d) => dayLabel(d.day));
  const h = ins.health;
  const gpuKinds: Record<string, number> = {};
  for (const g of h.gpus) gpuKinds[classifyGpu(g.name)] = (gpuKinds[classifyGpu(g.name)] ?? 0) + g.count;
  const gpuTotal = sum(Object.values(gpuKinds));
  const fpsLevel = h.perf.avgFps === null ? null : h.perf.avgFps >= 50 ? 'good' : h.perf.avgFps >= 30 ? 'warning' : 'critical';
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="FPS médio" value={h.perf.avgFps === null ? '—' : String(Math.round(h.perf.avgFps))} note={`1% pior ${h.perf.low1Fps ?? '—'} · ${num(h.perf.reports)} relatórios`} />
        <Kpi label="Ping mediano" value={h.perf.pingP50 === null ? '—' : `${Math.round(h.perf.pingP50)} ms`} note={`engasgos: ${h.perf.hitchesPerMin ?? '—'} por minuto`} />
        <Kpi label="Partidas com queda" value={pct(h.drops.withDrops, h.drops.matches)} note={`${num(h.drops.drops)} quedas em ${num(h.drops.matches)} partidas`} />
        <Kpi label="Placa integrada" value={pct(gpuKinds.integrated ?? 0, gpuTotal)} note={`dos relatórios de FPS · ${pct(gpuKinds.mobile ?? 0, gpuTotal)} celular`} />
      </div>
      <div className="flex flex-wrap gap-4 text-xs">
        {fpsLevel && <StatusPill level={fpsLevel}>{fpsLevel === 'good' ? 'Desempenho bom' : fpsLevel === 'warning' ? 'Desempenho no limite' : 'Desempenho ruim'}</StatusPill>}
        <StatusPill level={(h.diag.context_failed ?? 0) > 0 ? 'warning' : 'good'}>{num(h.diag.context_failed ?? 0)} vezes os gráficos não voltaram</StatusPill>
        <StatusPill level={(h.diag.error ?? 0) > 20 ? 'warning' : 'good'}>{num(h.diag.error ?? 0)} erros de script em 30 dias</StatusPill>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="FPS médio por dia" icon={Gauge}>
          <LineChart labels={labels} series={[{ name: 'FPS médio', color: SERIES[2], values: cur.map((d) => d.fps) }]} height={170} />
        </Card>
        <Card title="Problemas por dia" icon={AlertTriangle} note="Erros de script, páginas que caíram ou perderam os gráficos na partida, e quedas de conexão.">
          <Legend
            items={[
              { name: 'Erros', color: SERIES[0] },
              { name: 'Caídas / gráficos', color: SERIES[1] },
              { name: 'Quedas de conexão', color: SERIES[2] },
            ]}
          />
          <LineChart
            labels={labels}
            height={170}
            series={[
              { name: 'Erros', color: SERIES[0], values: cur.map((d) => d.errors) },
              { name: 'Caídas / gráficos', color: SERIES[1], values: cur.map((d) => d.crashes) },
              { name: 'Quedas de conexão', color: SERIES[2], values: cur.map((d) => d.drops) },
            ]}
          />
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Distribuição de FPS" icon={Gauge} note="FPS médio de cada relatório (fim da partida e a cada 10 min).">
          <BarChart labels={h.perf.buckets.map((b) => b.label)} values={h.perf.buckets.map((b) => b.count)} color={SERIES[2]} labelEvery={1} height={160} />
        </Card>
        <Card title="Placas de vídeo" icon={Cpu}>
          <BarList rows={h.gpus.map((g) => ({ label: gpuLabel(g.name), value: g.count, note: GPU_KIND[classifyGpu(g.name)] }))} />
        </Card>
        <Card title="Diagnósticos do navegador" icon={Activity}>
          <BarList
            rows={Object.entries(h.diag)
              .sort((a, b) => b[1] - a[1])
              .map(([k, v]) => ({ label: DIAG[k] ?? k, value: v }))}
            color={SERIES[1]}
          />
          {Object.keys(h.quality).length > 0 && (
            <p className="mt-3 text-xs text-ink-400">
              Qualidade gráfica nos relatórios:{' '}
              {Object.entries(h.quality)
                .sort((a, b) => b[1] - a[1])
                .map(([q, c]) => `${q} (${c})`)
                .join(' · ')}
            </p>
          )}
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card title="Motivos das quedas" icon={XCircle} note="Somados do relatório de conexão de cada partida gravada.">
          <BarList
            rows={Object.entries(h.drops.causes)
              .sort((a, b) => b[1] - a[1])
              .map(([k, v]) => ({ label: k, value: v }))}
            color={SERIES[2]}
          />
        </Card>
        <Card title="Últimos erros de script" icon={AlertTriangle}>
          <ul className="-mr-2 flex max-h-72 flex-col gap-1.5 overflow-y-auto pr-2">
            {h.recentErrors.length === 0 && <li className="text-xs text-ink-400">Nenhum erro no período.</li>}
            {h.recentErrors.map((e, i) => (
              <li key={i} className="rounded-sm bg-ink-850 px-2.5 py-1.5 text-xs">
                <div className="mb-0.5 flex gap-2 text-ink-400">
                  <span className="nc-num">{when(e.at)}</span>
                  <span>v{e.version}</span>
                </div>
                <code className="block font-mono text-[11px] break-all whitespace-pre-wrap text-ink-200">{e.detail || '—'}</code>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <ServersCard results={results} />
    </div>
  );
}

function PlayersTop({ ins }: { ins: Insights }) {
  const fb = ins.feedback;
  return (
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <Card
        title="Jogadores mais ativos (30 dias)"
        icon={Trophy}
        action={<CsvButton onClick={() => downloadCsv('jogadores.csv', [['jogador', 'partidas', 'vitórias'], ...ins.topPlayers.map((p) => [p.name, p.matches, p.wins])])} />}
      >
        <BarList rows={ins.topPlayers.map((p) => ({ label: <span translate="no">{p.name}</span>, value: p.matches, note: `${p.wins} vit.` }))} />
      </Card>
      <Card title="Feedback (30 dias)" icon={MessageSquare}>
        <div className="mb-3 flex items-end gap-3">
          <span className="nc-num text-[28px] leading-none font-semibold text-ink-100">{fb.avgRating === null ? '—' : String(fb.avgRating).replace('.', ',')}</span>
          <span className="flex items-center gap-1 pb-0.5 text-xs text-ink-400">
            <Star size={12} className="text-brass-400" fill="currentColor" aria-hidden />
            nota média · {num(fb.count)} feedbacks
          </span>
        </div>
        <BarList
          rows={Object.entries(fb.categories)
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => ({ label: CATEGORY[k] ?? k, value: v }))}
          color={SERIES[1]}
        />
      </Card>
    </div>
  );
}

const n = (v: number) => Math.round(v).toLocaleString('pt-BR');

function Players({ players }: { players: MatchPlayer[] }) {
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-0.5">
      {players.map((p, i) => (
        <span key={i} className={p.result === 'win' ? 'text-ink-100' : 'text-ink-400'} translate="no">
          {p.ai ? <Bot size={12} className="mr-0.5 inline-block align-[-1px]" aria-label="IA" /> : null}
          {p.result === 'win' ? <Trophy size={12} className="mr-0.5 inline-block align-[-1px] text-brass-400" aria-label="Venceu" /> : null}
          {p.name}
          <span className="ml-1 text-[10px] text-ink-400 uppercase">
            {p.country}
            {p.guest ? ' · convidado' : ''}
          </span>
          {p.email && <span className="ml-1 text-[10px] text-sky-300">{p.email}</span>}
          {p.stats && (
            <span className="block text-[10px] text-ink-400 nc-num">
              {`coletou ${n(p.stats.gathered)} · gastou ${n(p.stats.spent)} · construiu ${n(p.stats.built)} (perdeu ${n(p.stats.structuresLost)}, destruiu ${n(p.stats.destroyed)}) · tropas ${n(p.stats.produced)} (perdeu ${n(p.stats.unitsLost)}, abateu ${n(p.stats.kills)}) · dano ${n(p.stats.damage)}`}
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

function DetailsPanels({ details }: { details: Details[] }) {
  const [tab, setTab] = useState<'recent' | 'db'>('recent');
  // o banco é o mesmo para todas as regiões: vale a primeira resposta com dados
  const db = details.find((d) => d.data.db.feedback || d.data.db.matches)?.data.db ?? details[0]!.data.db;
  const recent = details
    .flatMap((d) => d.data.recent.map((m) => ({ ...m, region: d.label })))
    .sort((a, b) => b.endedAt.localeCompare(a.endedAt))
    .slice(0, 40);
  const feedback = db.feedback ?? [];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="flex max-h-[34rem] min-w-0 flex-col rounded-md border border-white/[0.07] bg-ink-900/80 p-4">
        <div className="mb-3 flex items-center gap-2">
          <MessageSquare size={15} className="text-ink-400" aria-hidden />
          <span className="text-[13px] font-semibold tracking-wide text-ink-100">Feedbacks</span>
          <span className="ml-auto text-xs text-ink-400">{db.feedback ? `${feedback.length} mais recentes` : (db.error ?? 'Sem dados')}</span>
        </div>
        <ul className="-mr-2 flex flex-col gap-2 overflow-y-auto pr-2">
          {feedback.length === 0 && <li className="text-xs text-ink-400">Nenhum feedback ainda.</li>}
          {feedback.map((f) => (
            <li key={f.id} className="border-l-2 border-brass-400/40 bg-ink-900/60 px-3 py-2">
              <div className="mb-1 flex flex-wrap items-center gap-x-2 text-xs">
                <span className="font-semibold text-ink-100" translate="no">
                  {f.display_name}
                </span>
                {f.guest && <span className="text-ink-400">convidado</span>}
                {f.email && <span className="text-sky-300">{f.email}</span>}
                <span className="border border-ink-600 px-1 text-[10px] tracking-wide text-ink-200 uppercase">{CATEGORY[f.category] ?? f.category}</span>
                {f.rating !== null && (
                  <span className="flex items-center text-brass-400" aria-label={`${f.rating} de 5`}>
                    {Array.from({ length: f.rating }, (_, i) => (
                      <Star key={i} size={11} fill="currentColor" aria-hidden />
                    ))}
                  </span>
                )}
                <span className="ml-auto text-ink-400">
                  {when(f.created_at)} · v{f.game_version}
                </span>
              </div>
              <p className="text-sm whitespace-pre-wrap text-ink-200" translate="no">
                {f.message}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex max-h-[34rem] min-w-0 flex-col rounded-md border border-white/[0.07] bg-ink-900/80 p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Swords size={15} className="text-ink-400" aria-hidden />
          <span className="text-[13px] font-semibold tracking-wide text-ink-100">Últimas partidas</span>
          <div className="nc-seg ml-auto flex text-xs">
            <button className={`px-2 py-1 ${tab === 'recent' ? 'text-brass-400' : 'text-ink-400'}`} aria-pressed={tab === 'recent'} onClick={() => setTab('recent')}>
              Servidores (todas)
            </button>
            <button className={`px-2 py-1 ${tab === 'db' ? 'text-brass-400' : 'text-ink-400'}`} aria-pressed={tab === 'db'} onClick={() => setTab('db')}>
              Banco (com conta)
            </button>
          </div>
        </div>
        <p className="mb-2 text-xs text-ink-400">
          {tab === 'recent'
            ? 'Encerradas desde o último reinício de cada servidor, inclusive só de convidados (o Sandbox não entra).'
            : 'Gravadas no Supabase: só partidas com pelo menos uma conta registrada.'}
        </p>
        <div className="-mr-2 overflow-y-auto pr-2">
          <table className="w-full text-left text-xs">
            <thead className="text-ink-400">
              <tr className="border-b border-white/[0.07]">
                <th className="py-1.5 pr-2 font-semibold">Fim</th>
                <th className="py-1.5 pr-2 font-semibold">Duração</th>
                <th className="py-1.5 pr-2 font-semibold">Comandantes</th>
                <th className="py-1.5 font-semibold">Partida</th>
              </tr>
            </thead>
            <tbody>
              {tab === 'recent'
                ? recent.map((m, i) => (
                    <tr key={i} className="border-b border-white/[0.04] align-top">
                      <td className="py-1.5 pr-2 whitespace-nowrap text-ink-200">{when(m.endedAt)}</td>
                      <td className="nc-num py-1.5 pr-2 whitespace-nowrap">{duration(m.durationSeconds)}</td>
                      <td className="py-1.5 pr-2">
                        <Players players={m.players} />
                      </td>
                      <td className="py-1.5 text-ink-400">
                        {MODE[m.mode] ?? m.mode} · {m.map ? (MAP[m.map] ?? m.map) : '—'} · {REASON[m.reason] ?? m.reason} · {m.region}
                      </td>
                    </tr>
                  ))
                : (db.matches ?? []).map((m, i) => (
                    <tr key={i} className="border-b border-white/[0.04] align-top">
                      <td className="py-1.5 pr-2 whitespace-nowrap text-ink-200">{when(m.ended_at)}</td>
                      <td className="nc-num py-1.5 pr-2 whitespace-nowrap">{duration(m.duration_seconds)}</td>
                      <td className="py-1.5 pr-2">
                        <Players players={m.players} />
                      </td>
                      <td className="py-1.5 text-ink-400">
                        {MODE[m.mode] ?? m.mode} · {REASON[m.end_reason] ?? m.end_reason}
                        {m.room ? ` · sala ${m.room}` : ''}
                      </td>
                    </tr>
                  ))}
              {(tab === 'recent' ? recent.length === 0 : !(db.matches ?? []).length) && (
                <tr>
                  <td colSpan={4} className="py-3 text-ink-400">
                    {tab === 'db' && db.error ? db.error : 'Nenhuma partida ainda.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/**
 * Contas registradas com e-mail (11/11): para conferir se é jogador de verdade ou cadastro automático. "Sem uso" =
 * nenhuma partida gravada e nenhum feedback; e-mail não confirmado e login só no dia do cadastro também chamam atenção.
 */
function AccountsPanel({ details }: { details: Details[] }) {
  const [filter, setFilter] = useState('');
  const [onlyIdle, setOnlyIdle] = useState(false);
  const accounts = details.find((d) => d.data.db.accounts)?.data.db.accounts;
  if (accounts === undefined) return null;
  const q = filter.trim().toLowerCase();
  const idle = (a: AccountRow) => a.matches === 0 && a.feedbacks === 0;
  const rows = (accounts ?? []).filter((a) => (!onlyIdle || idle(a)) && (!q || [a.email, a.username, a.displayName].some((v) => v?.toLowerCase().includes(q))));
  const total = accounts?.length ?? 0;
  const idleCount = (accounts ?? []).filter(idle).length;
  const unconfirmed = (accounts ?? []).filter((a) => !a.confirmed).length;
  const domains = new Map<string, number>();
  for (const a of accounts ?? []) {
    const d = a.email?.split('@')[1]?.toLowerCase();
    if (d) domains.set(d, (domains.get(d) ?? 0) + 1);
  }
  const topDomains = [...domains].sort((a, b) => b[1] - a[1]).slice(0, 6);
  return (
    <section className="flex max-h-[40rem] min-w-0 flex-col rounded-md border border-white/[0.07] bg-ink-900/80 p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <UserRound size={15} className="text-ink-400" aria-hidden />
        <span className="text-[13px] font-semibold tracking-wide text-ink-100">Contas registradas</span>
        <span className="text-xs text-ink-400">
          {accounts ? `${num(total)} contas · ${num(idleCount)} sem uso · ${num(unconfirmed)} sem e-mail confirmado` : 'Sem dados (o servidor precisa da service role do Supabase)'}
        </span>
        <label className="ml-auto flex items-center gap-1 text-xs text-ink-300">
          <input type="checkbox" checked={onlyIdle} onChange={(e) => setOnlyIdle(e.target.checked)} className="accent-[#e0b44c]" />
          Só sem uso
        </label>
        <input className="field h-7 w-48 text-xs" placeholder="Filtrar e-mail ou nome" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrar contas" />
      </div>
      {topDomains.length > 0 && <p className="mb-2 text-xs text-ink-400">Domínios mais comuns: {topDomains.map(([d, n]) => `${d} (${n})`).join(' · ')}</p>}
      <div className="-mr-2 overflow-auto pr-2">
        <table className="w-full text-left text-xs">
          <thead className="text-ink-400">
            <tr className="border-b border-white/[0.07]">
              <th className="py-1.5 pr-2 font-semibold">E-mail</th>
              <th className="py-1.5 pr-2 font-semibold">Usuário</th>
              <th className="py-1.5 pr-2 font-semibold">Criada</th>
              <th className="py-1.5 pr-2 font-semibold">Último login</th>
              <th className="py-1.5 pr-2 font-semibold">Confirmado</th>
              <th className="py-1.5 pr-2 font-semibold">Partidas</th>
              <th className="py-1.5 font-semibold">Feedbacks</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a, i) => (
              <tr key={i} className={`border-b border-white/[0.04] ${idle(a) ? 'text-ink-400' : 'text-ink-200'}`}>
                <td className="py-1.5 pr-2 break-all text-sky-300">{a.email ?? '—'}</td>
                <td className="py-1.5 pr-2" translate="no">
                  {a.username ?? '—'}
                  {a.displayName && a.displayName !== a.username ? <span className="text-ink-400"> ({a.displayName})</span> : null}
                  {a.provider && a.provider !== 'email' ? <span className="ml-1 text-[10px] text-ink-400 uppercase">{a.provider}</span> : null}
                </td>
                <td className="py-1.5 pr-2 whitespace-nowrap">{when(a.createdAt)}</td>
                <td className="py-1.5 pr-2 whitespace-nowrap">{a.lastSignIn ? when(a.lastSignIn) : 'nunca'}</td>
                <td className={`py-1.5 pr-2 ${a.confirmed ? '' : 'text-red-300'}`}>{a.confirmed ? 'sim' : 'não'}</td>
                <td className="nc-num py-1.5 pr-2">{num(a.matches)}</td>
                <td className="nc-num py-1.5">{num(a.feedbacks)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="py-3 text-ink-400">
                  Nenhuma conta com esse filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
