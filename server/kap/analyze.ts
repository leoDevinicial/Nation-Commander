import type { KapArea, KapIncident, KapPeriods, KapReport, KapSegment, KapShare, KapVersion } from '../../shared/kap/report.ts';
import { HITCH_CAUSES, type BackDetail, type CutDetail, type DiagContext, type DropDetail, type HitchCause, type PerfDetail, type PlayDetail, type StopWhy, type WhyDetail } from '../../shared/kap/telemetry.ts';
import { classifyGpu, gpuLabel, type GpuKind } from '../../shared/gpu.ts';
import type { DiagRow, MatchRow, PlayerRow, ProfileRow } from '../insights.ts';
import { dayKey } from '../stats.ts';
import { explainDrop, explainError, explainPerf, explainServerDrop, DECAY_VERDICT, GFX, GFX_HIDDEN, lostWhileHidden, PERF_POLICY, PING_VERDICT, type DropVerdict, type Side, type Verdict } from './rules.ts';
import { fisher, mannWhitney, quantile, round, silence } from './stats.ts';

/**
 * Motor do Kaiser Analysis Panel (KAP, 24/12; `docs/KAISER_ANALYSIS_PANEL.md`). Lê as linhas que o jogo já grava
 * (diagnósticos do navegador, partidas, diário do KAC) e responde: o que está errado, por que, a quem atinge, desde
 * quando, se já parou e o que consertar primeiro. Puro, sem banco e sem relógio próprio.
 *
 * Regra de honestidade: com amostra pequena o painel diz que é pequena; grupo afetado e melhora entre versões só com teste
 * estatístico; causa sem prova sai com confiança baixa.
 */
const DAY = 86_400_000;
const CROWD_MS = 15_000;
const MERGE_MS = 60_000;
/** Volta registrada até este tempo depois da queda é a volta dela (o prazo para retomar a partida é de 10 min). */
const BACK_MS = 15 * 60_000;

export interface KacRow {
  category: string;
  severity: string;
  occurred_at: string;
}
export interface KapInput {
  profiles: ProfileRow[];
  matches: MatchRow[];
  players: PlayerRow[];
  diags: DiagRow[];
  kac?: KacRow[];
}

type Extra = {
  ctx?: DiagContext;
  userAgent?: string;
  touch?: boolean;
  cores?: number;
  screen?: string;
};
interface Ev {
  t: number;
  who: string;
  version: string;
  inMatch: boolean;
  device: (DiagRow['device'] & Extra) | null;
  ctx: DiagContext;
  gpu: GpuKind;
}
type Hit = Ev & { v: Verdict; area: KapArea; text: string; n: number };

const cmpVersion = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
const nf = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');
const plural = (n: number, one: string, many: string) => `${nf(n)} ${n === 1 ? one : many}`;

export function browserOf(ua: string | undefined): string {
  if (!ua) return 'desconhecido';
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
  if (/Edg(A|iOS)?\//.test(ua)) return 'Edge';
  if (/OPR\/|Opera/.test(ua)) return 'Opera';
  if (/Firefox\/|FxiOS/.test(ua)) return 'Firefox';
  if (/Chrome\/|CriOS/.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'outro';
}
export function osOf(ua: string | undefined): string {
  if (!ua) return 'desconhecido';
  if (/Android/.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
  if (/Windows/.test(ua)) return 'Windows';
  if (/CrOS/.test(ua)) return 'ChromeOS';
  if (/Mac OS X/.test(ua)) return 'macOS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'outro';
}

const GPU_TEXT: Record<GpuKind, string> = {
  dedicated: 'Placa dedicada',
  integrated: 'Placa integrada',
  software: 'Sem placa de vídeo',
  mobile: 'Celular ou tablet',
  unknown: 'Placa não informada',
};
const QUALITY_TEXT: Record<string, string> = {
  low: 'Mobile/Baixo',
  balanced: 'Equilibrado',
  high: 'Alto',
  ultra: 'Ultra',
  ultraplus: 'Ultra+',
};
const deviceText = (e: Ev) =>
  [
    e.device?.gpu ? gpuLabel(e.device.gpu) : null,
    browserOf(e.device?.userAgent),
    osOf(e.device?.userAgent),
    e.device?.memoryGb ? `${e.device.memoryGb} GB` : null,
    e.device?.quality ? (QUALITY_TEXT[e.device.quality] ?? e.device.quality) : null,
  ]
    .filter(Boolean)
    .join(' · ');

/** Características de um relatório que podem explicar por que só parte das pessoas tem o problema. */
function traits(e: Ev): string[] {
  const d = e.device;
  const ua = d?.userAgent;
  const out: string[] = [];
  if (d?.gpu) out.push(GPU_TEXT[e.gpu]);
  if (ua) out.push(`Navegador ${browserOf(ua)}`, `Sistema ${osOf(ua)}`);
  if (d?.quality) out.push(`Qualidade ${QUALITY_TEXT[d.quality] ?? d.quality}`);
  if (d?.memoryGb !== undefined && d.memoryGb <= 4) out.push('Até 4 GB de memória');
  if (d?.touch) out.push('Tela de toque');
  if (e.ctx.tr) out.push('Página traduzida pelo navegador');
  if (e.ctx.local) out.push('Partida no aparelho (contra a IA)');
  if (e.ctx.srv && e.ctx.srv !== 'local') out.push(`Servidor ${e.ctx.srv}`);
  if (e.ctx.map) out.push(`Mapa ${e.ctx.map}`);
  if (e.ctx.net && e.ctx.net !== '4g') out.push('Rede lenta (3g ou menos)');
  return out;
}

function parse(detail: string | null): Record<string, unknown> | null {
  if (!detail || detail[0] !== '{') return null;
  try {
    const v: unknown = JSON.parse(detail);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function isPerf(j: Record<string, unknown>): boolean {
  if (j.ev !== undefined || !isNum(j.avgFps) || !(j.avgFps > 0)) return false;
  // campos estranhos vindos do navegador nunca derrubam a conta
  for (const k of ['hitchesPerMin', 'low1Fps', 'secs']) if (j[k] !== undefined && !isNum(j[k])) return false;
  if (j.why !== undefined) {
    if (!j.why || typeof j.why !== 'object') return false;
    j.why = Object.fromEntries(Object.entries(j.why).filter(([k, v]) => (HITCH_CAUSES as readonly string[]).includes(k) && isNum(v) && v > 0));
  }
  if (j.top !== undefined && !(Array.isArray(j.top) && j.top.every((x) => typeof x === 'string'))) delete j.top;
  return true;
}
const isDrop = (j: Record<string, unknown>) => j.ev === 'drop' && isNum(j.off) && isNum(j.age) && typeof j.how === 'string';
const isWhy = (j: Record<string, unknown>) => j.ev === 'why' && typeof j.why === 'string' && j.why in WHY_TEXT && isNum(j.secs);
const isPlay = (j: Record<string, unknown>) => j.ev === 'play' && isNum(j.secs) && isNum(j.match) && typeof j.end === 'string';

const WHY_TEXT: Record<StopWhy, string> = {
  lost: 'Não entendi o que fazer',
  slow: 'Estava lento',
  dull: 'Achei parado',
  busy: 'Só precisei sair',
  skip: 'Fechou sem responder',
};
const isTime = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v));
const isCut = (j: Record<string, unknown>) => j.ev === 'cut' && isTime(j.at) && typeof j.cause === 'string';
const isBack = (j: Record<string, unknown>) => j.ev === 'back' && isTime(j.at);
const numOr = (v: unknown) => (isNum(v) ? v : null);

const clock = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`);

/** Junta cada volta à última queda da pessoa que ainda não tinha volta. */
function pairBacks(cuts: ServerDrop[], backs: { t: number; who: string }[]): void {
  for (const b of backs.sort((x, y) => x.t - y.t)) {
    let last: ServerDrop | null = null;
    for (const c of cuts) if (c.who === b.who && c.off === null && c.t <= b.t && b.t - c.t <= BACK_MS && (!last || c.t > last.t)) last = c;
    if (last) last.off = Math.round((b.t - last.t) / 1000);
  }
}

interface ServerDrop {
  t: number;
  who: string;
  version: string;
  cause: string;
  code: number | null;
  lag: number | null;
  rtt: number | null;
  off: number | null;
  old: boolean;
  /** Segundos de partida na queda, página escondida e se foi na sala de espera (registro na hora, 26/12). */
  s?: number;
  hid?: 'now' | 'recent';
  lobby?: boolean;
  /** Início da partida, quando a hora da queda não foi guardada. */
  from?: number;
  /** Já contada pelo relato de quem caiu. */
  merged?: boolean;
}

/** Tudo separado e limpo, uma vez para os três períodos. */
interface Facts {
  names: Map<string, string>;
  perf: (Ev & { r: PerfDetail })[];
  drops: (Ev & { d: DropDetail; lag: number | null; crowd: boolean; slow: boolean })[];
  plays: (Ev & { p: PlayDetail })[];
  whys: (Ev & { a: WhyDetail })[];
  other: (Ev & { kind: string; detail: string })[];
  server: (ServerDrop & { crowd: boolean; slow: boolean })[];
  /** Partidas em que o FPS foi caindo. */
  decays: (Ev & { text: string })[];
  seen: Ev[];
  current: string | null;
  diagTotal: { t: number; ctx: boolean }[];
}

/** Partidas de uma pessoa em que o FPS foi caindo de relatório em relatório. */
function decaysOf(list: Facts['perf']): Facts['decays'] {
  const out: Facts['decays'] = [];
  let run: Facts['perf'] = [];
  const close = () => {
    // o relatório curto do fim não conta: poucos segundos dizem pouco
    const good = run.filter((e) => (e.r.secs ?? 0) >= 120);
    run = [];
    const a = good[0];
    const b = good.at(-1);
    if (!a || !b || good.length < 3 || b.r.avgFps >= a.r.avgFps * PERF_POLICY.decay || b.r.avgFps >= 60) return;
    const parts = [`FPS a cada relatório: ${good.map((e) => nf(e.r.avgFps)).join(' → ')} em ${Math.round((b.t - a.t) / 60_000 + (a.r.secs ?? 0) / 60)} min de partida`];
    if (isNum(a.r.units) && isNum(b.r.units)) parts.push(`tropas ${a.r.units} → ${b.r.units}`);
    if (isNum(a.ctx.heap) && isNum(b.ctx.heap)) parts.push(`memória ${a.ctx.heap} → ${b.ctx.heap} MB`);
    out.push({ ...b, text: parts.join(' · ') });
  };
  for (const e of [...list].sort((a, b) => a.t - b.t)) {
    const p = run.at(-1);
    if (p && (p.r.final !== false || e.version !== p.version || e.t - p.t > 13 * 60_000)) close();
    run.push(e);
  }
  close();
  return out;
}

function facts(input: KapInput): Facts {
  // quem é quem: conta; senão a mesma visita de uma conta; senão o nome de convidado; senão a visita
  const bySession = new Map<string, string>();
  const names = new Map<string, string>();
  for (const p of input.profiles) if (p.username) names.set(p.id, p.username);
  for (const d of input.diags) {
    const ses = (d.device as Extra | null)?.ctx?.ses;
    if (ses && d.user_id) bySession.set(ses, d.user_id);
  }
  const f: Facts = {
    names,
    perf: [],
    drops: [],
    plays: [],
    whys: [],
    other: [],
    server: [],
    decays: [],
    seen: [],
    current: null,
    diagTotal: [],
  };
  // quedas que o servidor registrou na hora (26/12): existem mesmo que a partida nunca termine e o jogador nunca volte
  const cuts = new Map<string, Facts['server'][number]>();
  const backs: { t: number; who: string }[] = [];
  for (const row of input.diags) {
    if (row.kind === 'perf' && /^\{"ev":"(cut|back)"/.test(row.detail ?? '')) {
      const j = parse(row.detail);
      const who = row.user_id ?? `convidado:${row.display_name ?? '?'}`;
      if (j && isBack(j)) backs.push({ t: Date.parse((j as unknown as BackDetail).at), who });
      if (!j || !isCut(j)) continue;
      const c = j as unknown as CutDetail;
      cuts.set(`${who}|${c.at}`, {
        t: Date.parse(c.at),
        who,
        version: row.game_version,
        cause: c.cause,
        code: numOr(c.code),
        lag: numOr(c.lag),
        rtt: numOr(c.rtt),
        off: null,
        old: false,
        crowd: false,
        slow: false,
        ...(isNum(c.s) ? { s: c.s } : {}),
        ...(c.hid === 'now' || c.hid === 'recent' ? { hid: c.hid } : {}),
        ...(row.in_match === false ? { lobby: true } : {}),
      });
      continue;
    }
    const device = row.device as (DiagRow['device'] & Extra) | null;
    const ctx = device?.ctx ?? {};
    const t = Date.parse(row.created_at) - (ctx.ago ?? 0) * 1000;
    const e: Ev = {
      t,
      who: row.user_id ?? (ctx.ses ? (bySession.get(ctx.ses) ?? `visita:${ctx.ses}`) : `convidado:${row.display_name ?? '?'}`),
      version: ctx.v ?? row.game_version,
      inMatch: row.in_match ?? true,
      device,
      ctx,
      gpu: classifyGpu(device?.gpu),
    };
    f.diagTotal.push({ t, ctx: !!device?.ctx });
    f.seen.push(e);
    if (row.kind !== 'perf') {
      f.other.push({ ...e, kind: row.kind, detail: row.detail ?? '' });
      continue;
    }
    const j = parse(row.detail);
    if (!j) continue;
    if (isDrop(j))
      f.drops.push({
        ...e,
        t: t - (j.off as number),
        d: j as unknown as DropDetail,
        lag: null,
        crowd: false,
        slow: false,
      });
    else if (isPlay(j)) f.plays.push({ ...e, p: j as unknown as PlayDetail });
    else if (isWhy(j)) f.whys.push({ ...e, a: j as unknown as WhyDetail });
    else if (isPerf(j))
      f.perf.push({
        ...e,
        r: {
          ...(j as unknown as PerfDetail),
          hitchesPerMin: (j.hitchesPerMin as number) ?? 0,
        },
      });
  }
  pairBacks([...cuts.values()], backs);
  f.server.push(...cuts.values());
  const seat = new Map<string, string>();
  for (const p of input.players) if (p.slot !== undefined && !p.is_ai) seat.set(`${p.match_id}:${p.slot}`, p.player_id ?? `partida:${p.match_id}:${p.slot}`);
  for (const m of input.matches)
    for (const c of m.conn ?? []) {
      const who = seat.get(`${m.id}:${c.slot}`) ?? `partida:${m.id}:${c.slot}`;
      if (c.events?.length)
        for (const e of c.events) {
          // a mesma queda já veio pelo registro da hora
          const known = cuts.get(`${who}|${e.at}`);
          if (known) {
            known.off ??= e.off;
            continue;
          }
          f.server.push({
            t: Date.parse(e.at),
            who,
            version: m.game_version,
            cause: e.cause,
            code: e.code,
            lag: e.lag,
            rtt: e.rtt,
            off: e.off,
            old: false,
            crowd: false,
            slow: false,
            s: e.s,
          });
        }
      else
        for (const [cause, n] of Object.entries(c.causes ?? {}))
          for (let i = 0; i < n; i++)
            f.server.push({
              t: Date.parse(m.ended_at),
              who,
              version: m.game_version,
              cause,
              code: null,
              lag: null,
              rtt: null,
              off: null,
              old: true,
              crowd: false,
              slow: false,
              from: Date.parse(m.started_at),
            });
    }
  // quedas de pessoas diferentes quase juntas: o problema não é da internet de cada uma
  const timed = [...f.drops, ...f.server.filter((s) => !s.old && !/cliente saiu/i.test(s.cause))].sort((a, b) => a.t - b.t);
  for (let i = 0; i < timed.length; i++) {
    const group = [timed[i]!];
    for (let k = i + 1; k < timed.length && timed[k]!.t - timed[i]!.t <= CROWD_MS; k++) group.push(timed[k]!);
    if (new Set(group.map((g) => g.who)).size >= 2) for (const g of group) g.crowd = true;
  }
  // a mesma queda vista dos dois lados conta uma vez, com o que cada lado sabe
  for (const d of f.drops) {
    const s = f.server.find((x) => !x.old && !x.merged && x.who === d.who && Math.abs(x.t - d.t) < MERGE_MS);
    if (!s) continue;
    s.merged = true;
    d.lag = s.lag;
    d.crowd ||= s.crowd;
  }
  // o jogo estava lento demais naquela hora? (o relatório de FPS cobre os até 10 min anteriores a ele)
  const byWho = new Map<string, Facts['perf']>();
  for (const e of f.perf) (byWho.get(e.who) ?? byWho.set(e.who, []).get(e.who)!).push(e);
  const slowIn = (who: string, a: number, b: number) => {
    const near = (byWho.get(who) ?? []).filter((e) => e.t >= a && e.t - (e.r.secs ?? 0) * 1000 <= b);
    return near.length > 0 && quantile(near.map((e) => e.r.avgFps))! < PERF_POLICY.starvedFps;
  };
  for (const d of f.drops) d.slow = slowIn(d.who, d.t, d.t);
  for (const x of f.server) x.slow = slowIn(x.who, x.from ?? x.t, x.t);
  for (const list of byWho.values()) f.decays.push(...decaysOf(list));
  const versions = new Set([...input.matches.map((m) => m.game_version), ...f.seen.map((e) => e.version)].filter((v) => /^\d+\.\d+\.\d+$/.test(v)));
  f.current = [...versions].sort(cmpVersion).at(-1) ?? null;
  return f;
}

const isSmooth = (r: PerfDetail) => r.avgFps >= PERF_POLICY.slowFps && r.hitchesPerMin < PERF_POLICY.hitchesPerMin;

/** Todos os problemas do período, um por ocorrência. */
function hitsOf(f: Facts, from: number, to: number): Hit[] {
  const inside = <T extends { t: number }>(v: T[]) => v.filter((x) => x.t >= from && x.t < to);
  const hits: Hit[] = [];
  for (const e of inside(f.other)) {
    if (e.kind === 'error')
      hits.push({
        ...e,
        v: explainError(e.detail),
        area: 'erro',
        text: e.detail || '(sem texto)',
        n: 1,
      });
    else if (e.kind === 'context_lost' || e.kind === 'context_failed' || e.kind === 'abrupt_end') {
      const v = e.kind === 'context_lost' && lostWhileHidden(e.detail, e.ctx.trail) ? GFX_HIDDEN : GFX[e.kind];
      hits.push({
        ...e,
        v,
        area: 'graficos',
        text: e.detail || v.title,
        n: 1,
      });
    }
  }
  for (const e of inside(f.perf)) {
    const r = e.r;
    const text = `${nf(r.avgFps)} FPS · 1% pior ${nf(r.low1Fps ?? 0)} · ${nf(r.hitchesPerMin)} engasgos/min · pior quadro ${nf(r.worstMs ?? 0)} ms${isNum(r.cpu50) ? ` · CPU ${nf(r.cpu50)} ms` : ''}${isNum(r.gpu50) ? ` · placa ${nf(r.gpu50)} ms` : ''}${isNum(r.units) ? ` · ${r.units} tropas` : ''}${r.top?.length ? ` · ${r.top.join(', ')}` : ''}`;
    for (const v of explainPerf(r, e.gpu)) hits.push({ ...e, v, area: 'desempenho', text, n: 1 });
    if (isNum(r.pingP50) && r.pingP50 >= PERF_POLICY.pingMs && !e.ctx.local && r.avgFps >= PERF_POLICY.starvedFps && (r.pingP95 ?? r.pingP50) < r.pingP50 * 1.8)
      hits.push({
        ...e,
        v: PING_VERDICT,
        area: 'rede',
        text: `ping mediano ${r.pingP50} ms (pior ${r.pingP95 ?? '—'} ms)`,
        n: 1,
      });
  }
  for (const e of inside(f.decays)) hits.push({ ...e, v: DECAY_VERDICT, area: 'desempenho', n: 1 });
  const areaOf = (v: DropVerdict): KapArea => (v.side === 'servidor' ? 'servidor' : 'rede');
  for (const e of inside(f.drops)) {
    const v = explainDrop(e.d, e);
    const d = e.d;
    hits.push({
      ...e,
      v,
      area: areaOf(v),
      n: 1,
      text: `fora por ${nf(d.off / 1000)} s · conexão de ${plural(Math.round(d.age / 60), 'minuto', 'minutos')} · ping ${d.rtt50 ?? '—'}/${d.rtt95 ?? '—'} ms${d.code ? ` · código ${d.code}` : ''}${d.stall ? ` · página parada ${nf(d.stall / 1000)} s` : ''}${e.lag ? ` · laço do servidor ${e.lag} ms` : ''}`,
    });
  }
  for (const s of inside(f.server)) {
    if (s.merged) continue;
    const v = explainServerDrop(s, s);
    hits.push({
      t: s.t,
      who: s.who,
      version: s.version,
      inMatch: !s.lobby,
      device: null,
      ctx: {},
      gpu: 'unknown',
      v,
      area: areaOf(v),
      n: 1,
      text: `${s.cause}${s.code ? ` (código ${s.code})` : ''}${s.off !== null ? ` · fora por ${s.off} s` : s.old ? '' : ' · não voltou'}${s.lobby ? ' · na sala de espera' : isNum(s.s) ? ` · com ${clock(s.s)} de partida` : ''}`,
    });
  }
  return hits;
}

function segmentsOf(hit: Set<string>, people: Map<string, Set<string>>): KapSegment[] {
  // só quem mandou relatório com aparelho entra na conta
  const known = [...hit].filter((w) => people.has(w));
  const total = people.size;
  if (known.length < 3 || total - known.length < 3) return [];
  const labels = new Set([...people.values()].flatMap((s) => [...s]));
  const out: KapSegment[] = [];
  let tests = 0;
  for (const label of labels) {
    let size = 0;
    let inside = 0;
    for (const [w, s] of people)
      if (s.has(label)) {
        size++;
        if (hit.has(w)) inside++;
      }
    if (size === total || inside < 2) continue;
    const p = fisher(inside, size, known.length, total);
    tests++;
    if (p < 0.05)
      out.push({
        label,
        hit: inside,
        size,
        otherHit: known.length - inside,
        otherSize: total - size,
        p,
      });
  }
  // muitos grupos testados de uma vez acham "culpados" por acaso: Benjamini-Hochberg, até 10% de falsos
  out.sort((a, b) => a.p - b.p);
  let keep = 0;
  out.forEach((s, i) => {
    if (s.p <= (0.1 * (i + 1)) / tests) keep = i + 1;
  });
  return out.slice(0, Math.min(4, keep)).map((s) => ({ ...s, p: Math.round(s.p * 1000) / 1000 }));
}

function statusOf(all: Hit[], f: Facts, now: number): { status: KapIncident['status']; note: string } {
  const versions = [...new Set(all.map((h) => h.version))].sort(cmpVersion);
  const last = versions.at(-1)!;
  const first = versions[0]!;
  const cur = f.current;
  const hit = new Set(all.map((h) => h.who));
  // a mesma pessoa em outro computador também não prova nada
  const machines = new Set(all.map((h) => `${h.who}|${h.device?.gpu ?? ''}`));
  const same = (e: Ev) => hit.has(e.who) && (all[0]!.device === null || machines.has(`${e.who}|${e.device?.gpu ?? ''}`));
  /** Relatórios de partida; com `mine`, só de quem já teve o problema (os outros jogando bem não provam conserto). */
  const runs = (test: (v: string) => boolean, mine = true) => f.perf.filter((e) => test(e.version) && (!mine || same(e))).length;
  const lastAt = Math.max(...all.map((h) => h.t));
  if (cur && cmpVersion(last, cur) < 0) {
    const n = runs((v) => cmpVersion(v, last) > 0);
    const during = runs((v) => cmpVersion(v, first) >= 0 && cmpVersion(v, last) <= 0);
    const rate = all.length / Math.max(all.length, during + all.length * 0.5);
    const p = silence(rate, n);
    if (n > 0 && p < 0.05)
      return {
        status: 'resolvido',
        note: `Não aparece desde a ${last}: quem teve o problema mandou ${plural(n, 'relatório', 'relatórios')} depois e nenhum caso (chance de ser sorte: ${p < 0.01 ? 'menos de 1' : nf(p * 100)}%).`,
      };
    if (!n && f.perf.some((e) => cmpVersion(e.version, last) > 0))
      return {
        status: 'ativo',
        note: `Visto até a ${last}. ${hit.size === 1 ? 'Quem teve o problema não jogou' : 'Ninguém que teve o problema jogou'} as versões seguintes no mesmo aparelho: não há prova de conserto, e pode ser o motivo de ter parado.`,
      };
    return {
      status: 'quieto',
      note: n
        ? `Sem casos desde a ${last}, mas só ${plural(n, 'relatório', 'relatórios')} dessas pessoas depois: ainda não prova que acabou.`
        : `Visto até a ${last}; nenhuma partida medida nas versões seguintes.`,
    };
  }
  // sumiu por uma versão com bastante uso e apareceu de novo?
  for (let i = 1; i < versions.length; i++) {
    const n = runs((v) => cmpVersion(v, versions[i - 1]!) > 0 && cmpVersion(v, versions[i]!) < 0);
    if (n >= 20)
      return {
        status: 'voltou',
        note: `Tinha sumido depois da ${versions[i - 1]} (${n} relatórios sem casos) e voltou na ${versions[i]}.`,
      };
  }
  if (first === cur && runs((v) => cmpVersion(v, cur) < 0, false) >= 10)
    return {
      status: 'novo',
      note: `Só aparece na versão atual (${cur}): suspeitar do que mudou nela.`,
    };
  return {
    status: 'ativo',
    note: now - lastAt < 2 * DAY ? 'Aconteceu nas últimas 48 horas.' : `Último caso há ${plural(Math.floor((now - lastAt) / DAY), 'dia', 'dias')}.`,
  };
}

const AREA_CMD: Record<KapArea, number> = {
  erro: 1,
  graficos: 1.2,
  servidor: 1.2,
  rede: 1,
  desempenho: 0.9,
};

function incidents(f: Facts, from: number, now: number, days: number): KapIncident[] {
  const groups = new Map<string, Hit[]>();
  const push = (m: Map<string, Hit[]>, h: Hit) => void (m.get(h.v.id) ?? m.set(h.v.id, []).get(h.v.id)!).push(h);
  for (const h of hitsOf(f, from, now + 1)) push(groups, h);
  // o histórico inteiro (30 dias) diz se é novo, se parou e se voltou
  const history = new Map<string, Hit[]>();
  for (const h of hitsOf(f, 0, now + 1)) push(history, h);
  const people = new Map<string, Set<string>>();
  for (const e of f.seen) {
    if (e.t < from) continue;
    const s = people.get(e.who) ?? people.set(e.who, new Set()).get(e.who)!;
    for (const x of traits(e)) s.add(x);
  }
  const base = people.size;
  const out: KapIncident[] = [];
  const whoOf = new Map<string, Set<string>>();
  for (const [id, hits] of groups) {
    hits.sort((a, b) => b.t - a.t);
    const v = hits[0]!.v;
    const all = history.get(id) ?? hits;
    const who = new Set(hits.map((h) => h.who));
    whoOf.set(id, who);
    const { status, note } = statusOf(all, f, now);
    const segments = segmentsOf(who, people);
    const evidence: string[] = [
      `${plural(hits.length, 'ocorrência', 'ocorrências')} em ${plural(who.size, 'pessoa', 'pessoas')}${base >= who.size && base ? `, de ${base} com relatórios no período` : ''}.`,
    ];
    // concentração: um caso só não é um problema geral
    const per = new Map<string, number>();
    for (const h of hits) per.set(h.who, (per.get(h.who) ?? 0) + 1);
    const most = Math.max(...per.values());
    if (hits.length >= 4 && who.size > 1 && most / hits.length > 0.6) evidence.push(`${Math.round((most / hits.length) * 100)}% dos casos são de uma pessoa só.`);
    const mins = hits.map((h) => h.ctx.min).filter(isNum);
    if (mins.length >= 3) evidence.push(`Acontece em torno do minuto ${nf(quantile(mins)!)} da partida (de ${nf(quantile(mins, 0.1)!)} a ${nf(quantile(mins, 0.9)!)}).`);
    const heap = hits.map((h) => h.ctx.heap).filter(isNum);
    if (heap.length >= 2 && hits[0]!.area === 'graficos') evidence.push(`Memória do jogo na hora: ${nf(quantile(heap)!)} MB (mediana).`);
    for (const s of segments) evidence.push(`${s.label}: ${s.hit} de ${s.size} têm o problema, contra ${s.otherHit} de ${s.otherSize} nos demais.`);
    if (!segments.length && who.size >= 1)
      evidence.push(
        who.size < 3 ? 'Pouca gente afetada: ainda não dá para dizer se é de um tipo de aparelho.' : 'Nenhum tipo de aparelho, navegador ou mapa se destaca: parece geral.',
      );
    const steps = new Map<string, number>();
    for (const h of hits) for (const s of new Set((h.ctx.trail ?? []).slice(-4).map((x) => x.replace(/^-\d+s /, '').replace(/ x\d+$/, '')))) steps.set(s, (steps.get(s) ?? 0) + 1);
    const daily = new Array<number>(days).fill(0);
    const index = new Map(Array.from({ length: days }, (_, i) => [dayKey(now - (days - 1 - i) * DAY), i]));
    for (const h of hits) {
      const i = index.get(dayKey(h.t));
      if (i !== undefined) daily[i]!++;
    }
    const share = base ? Math.min(1, who.size / base) : 0;
    const calm = status === 'resolvido' ? 0.1 : status === 'quieto' ? 0.4 : status === 'novo' || status === 'voltou' ? 1.4 : 1;
    const score = Math.round(v.severity * AREA_CMD[hits[0]!.area] * Math.sqrt(who.size) * (1 + share) * (1 + Math.log2(hits.length / who.size + 1) / 4) * calm * 10) / 10;
    const live = status !== 'resolvido' && status !== 'quieto';
    const priority: 1 | 2 | 3 = live && v.severity >= 4 && (who.size >= 2 || share >= 0.1) ? 1 : live && v.severity >= 3 ? 2 : 3;
    // uma causa só com um caso não merece certeza, a não ser que o sinal prove
    const confidence = v.confidence === 'media' && hits.length < 2 ? 'baixa' : v.confidence;
    out.push({
      id,
      area: hits[0]!.area,
      title: v.title,
      cause: v.cause,
      confidence,
      why: v.why,
      evidence,
      action: v.action,
      where: v.where,
      priority,
      score,
      events: hits.length,
      people: who.size,
      base,
      inMatch: hits.filter((h) => h.inMatch).length,
      who: [...who]
        .map((w) => f.names.get(w))
        .filter((x): x is string => !!x)
        .slice(0, 5),
      first: new Date(Math.min(...all.map((h) => h.t))).toISOString(),
      last: new Date(hits[0]!.t).toISOString(),
      versions: [...new Set(hits.map((h) => h.version))].sort(cmpVersion).reverse().slice(0, 6),
      status,
      statusNote: note,
      segments,
      steps: [...steps]
        .map(([step, n]) => ({ step, n }))
        .filter((s) => s.n >= 2)
        .sort((a, b) => b.n - a.n)
        .slice(0, 5),
      samples: hits.slice(0, 5).map((h) => ({
        at: new Date(h.t).toISOString(),
        version: h.version,
        text: h.text.slice(0, 600),
        device: h.device ? deviceText(h) : '',
        trail: h.ctx.trail ?? [],
      })),
      daily,
    });
  }
  // o mesmo grupo de pessoas em vários problemas costuma ter uma causa só
  for (const x of out) {
    const mine = whoOf.get(x.id)!;
    if (mine.size < 2) continue;
    const same = out.filter((y) => {
      const other = whoOf.get(y.id)!;
      const both = [...mine].filter((w) => other.has(w)).length;
      return y !== x && both / mine.size >= 0.8 && both / other.size >= 0.6;
    });
    if (same.length)
      x.evidence.push(
        `As mesmas pessoas também têm: ${same
          .slice(0, 4)
          .map((y) => y.title[0]!.toLowerCase() + y.title.slice(1))
          .join('; ')}. Pode ser uma causa só.`,
      );
  }
  return out.sort((a, b) => a.priority - b.priority || b.score - a.score);
}

const share = (v: boolean[]): KapShare => ({
  ok: v.filter(Boolean).length,
  total: v.length,
});

function healthOf(f: Facts, input: KapInput, from: number, to: number) {
  const within = (t: number) => t >= from && t < to;
  const perf = f.perf.filter((e) => within(e.t));
  // relatório final = uma partida; cada morte da página é uma partida sem relatório final
  const matches = perf.filter((e) => e.r.final !== false).length;
  const broken = f.other.filter((e) => within(e.t) && e.inMatch && (e.kind === 'abrupt_end' || e.kind === 'context_failed')).length;
  const conn = input.matches.filter((m) => within(Date.parse(m.ended_at)) && m.conn);
  return {
    crashFree: { ok: matches, total: matches + broken },
    // sair de propósito não é queda
    dropFree: share(conn.map((m) => !m.conn!.some((c) => Object.keys(c.causes ?? {}).some((k) => !/cliente saiu/i.test(k))))),
    smooth: share(perf.map((e) => isSmooth(e.r))),
  };
}

function perfRows(list: Facts['perf'], key: (e: Facts['perf'][number]) => string | null): KapReport['performance']['devices'] {
  const m = new Map<string, Facts['perf']>();
  for (const e of list) {
    const k = key(e);
    if (k) (m.get(k) ?? m.set(k, []).get(k)!).push(e);
  }
  return [...m]
    .map(([label, v]) => ({
      label,
      people: new Set(v.map((e) => e.who)).size,
      reports: v.length,
      fps: round(quantile(v.map((e) => e.r.avgFps)))!,
      low1: round(quantile(v.map((e) => e.r.low1Fps ?? 0)))!,
      hitches: round(quantile(v.map((e) => e.r.hitchesPerMin)))!,
      slow: Math.round((v.filter((e) => !isSmooth(e.r)).length / v.length) * 100),
    }))
    .sort((a, b) => b.people - a.people || b.reports - a.reports)
    .slice(0, 10);
}

function bucket(values: number[], edges: [string, number][]): { label: string; count: number }[] {
  const out = edges.map(([label]) => ({ label, count: 0 }));
  for (const v of values) out[edges.findIndex(([, max]) => v < max)]!.count++;
  return out;
}

function versionsOf(f: Facts, input: KapInput, from: number): KapVersion[] {
  const all = [
    ...new Set(
      [...f.perf, ...f.other]
        .filter((e) => e.t >= from)
        .map((e) => e.version)
        .concat(input.matches.filter((m) => Date.parse(m.ended_at) >= from).map((m) => m.game_version)),
    ),
  ].sort(cmpVersion);
  const rows: KapVersion[] = [];
  let prev: { version: string; perf: Facts['perf'] } | null = null;
  for (const version of all) {
    const perf = f.perf.filter((e) => e.t >= from && e.version === version);
    const matches = input.matches.filter((m) => m.game_version === version && Date.parse(m.ended_at) >= from);
    const errors = f.other.filter((e) => e.t >= from && e.version === version && e.kind === 'error').length;
    const hours = matches.filter((m) => m.conn).reduce((a, m) => a + m.duration_seconds, 0) / 3600;
    const drops = matches.reduce(
      (a, m) => a + (m.conn ?? []).reduce((b, c) => b + Object.entries(c.causes ?? {}).reduce((x, [k, n]) => x + (/cliente saiu/i.test(k) ? 0 : n), 0), 0),
      0,
    );
    const people = new Set(perf.map((e) => e.who)).size;
    let verdict: KapVersion['verdict'] = prev ? 'sem amostra' : 'primeira';
    let note = prev ? 'Precisa de pelo menos 8 relatórios de cada lado para comparar.' : 'Nada antes dela no período.';
    if (prev && perf.length >= 8 && prev.perf.length >= 8) {
      // só se compara o mesmo tipo de aparelho na mesma qualidade: outra gente jogando não é melhora do jogo
      const group = (e: Facts['perf'][number]) => `${GPU_TEXT[e.gpu]}, ${QUALITY_TEXT[e.r.quality ?? ''] ?? e.r.quality ?? 'qualidade ?'}`;
      const notes: string[] = [];
      let dir = 0;
      let compared = 0;
      for (const k of new Set(perf.map(group))) {
        const a = prev.perf.filter((e) => group(e) === k).map((e) => e.r);
        const b = perf.filter((e) => group(e) === k).map((e) => e.r);
        if (a.length < 8 || b.length < 8) continue;
        compared++;
        for (const [key, unit, better, min] of [
          ['avgFps', 'FPS', 1, 4],
          ['hitchesPerMin', 'engasgos por minuto', -1, 0.5],
        ] as const) {
          const x = a.map((q) => q[key]);
          const y = b.map((q) => q[key]);
          const move = quantile(y)! - quantile(x)!;
          if (mannWhitney(x, y) >= 0.05 || Math.abs(move) < min) continue;
          dir += Math.sign(move) * better;
          notes.push(`${k}: ${nf(quantile(x)!)} → ${nf(quantile(y)!)} ${unit}`);
        }
      }
      verdict = !compared ? 'sem amostra' : dir > 0 ? 'melhor' : dir < 0 ? 'pior' : 'igual';
      note = !compared
        ? `Nenhum tipo de aparelho com 8 relatórios nas duas (contra a ${prev.version}).`
        : notes.length
          ? `Contra a ${prev.version}: ${notes.join('; ')}.`
          : `Sem diferença comprovada contra a ${prev.version}.`;
    }
    rows.push({
      version,
      reports: perf.length,
      people,
      matches: matches.length,
      fps: round(quantile(perf.map((e) => e.r.avgFps))),
      low1: round(quantile(perf.map((e) => e.r.low1Fps ?? 0))),
      hitches: round(quantile(perf.map((e) => e.r.hitchesPerMin))),
      errorsPer100: perf.length >= 5 ? Math.round((errors / perf.length) * 100) : null,
      dropsPerHour: hours >= 1 ? round(drops / hours, 2) : null,
      verdict,
      note,
    });
    if (perf.length >= 8) prev = { version, perf };
  }
  return rows.reverse().slice(0, 15);
}

const END_TEXT: Record<PlayDetail['end'], string> = {
  win: 'Venceu',
  loss: 'Perdeu',
  draw: 'Empatou',
  left: 'Saiu pelo menu ou se rendeu',
  saved: 'Salvou e saiu',
  closed: 'Fechou a página',
  gone: 'A página sumiu sem avisar',
};
/** Largou no meio (salvar e sair não conta: a pessoa pretende voltar). */
const QUIT: readonly string[] = ['left', 'closed', 'gone'];
/** Partidas que ainda são "de novato", as mesmas em que o menu pergunta. */
const NEW_MATCHES = 3;
/** Pausa que já parece dúvida, não leitura do mapa (s), e quadros por segundo em que o jogo incomoda. */
const STUCK_S = 40;
const SLOW_FPS = 25;

function journeyOf(f: Facts, from: number): KapReport['journey'] {
  const all = f.plays.filter((e) => e.t >= from).map((e) => e.p);
  const first = all.filter((p) => p.match === 1);
  const n = (t: (p: PlayDetail) => boolean) => first.filter(t).length;
  const quit = first.filter((p) => QUIT.includes(p.end));
  const ends = new Map<string, number>();
  for (const p of first) ends.set(END_TEXT[p.end] ?? p.end, (ends.get(END_TEXT[p.end] ?? p.end) ?? 0) + 1);
  const whys = f.whys.filter((e) => e.t >= from);
  // quem recarregou e voltou à partida, ou começou outra em seguida, não parou de jogar
  const wentOn = (e: Facts['plays'][number]) => f.plays.some((o) => o !== e && o.who === e.who && o.t > e.t && o.t - o.p.secs * 1000 - e.t < BACK_MS);
  const lasts = f.plays
    .filter((e) => e.t >= from && e.p.match <= NEW_MATCHES && e.ctx.mode !== 'sandbox' && QUIT.includes(e.p.end) && !wentOn(e))
    .sort((a, b) => b.t - a.t);
  const nums = (k: 'load' | 'order' | 'build') => all.map((p) => p[k]).filter(isNum);
  return {
    matches: all.length,
    firstMatches: first.length,
    funnel: [
      { label: 'Entrou na partida', n: first.length },
      { label: 'Viu o mapa', n: n((p) => p.load !== undefined) },
      { label: 'Deu a primeira ordem', n: n((p) => p.order !== undefined) },
      { label: 'Fez a primeira obra', n: n((p) => p.build !== undefined) },
      { label: 'Treinou a primeira tropa', n: n((p) => p.unit !== undefined) },
      { label: 'Jogou 10 minutos', n: n((p) => p.secs >= 600) },
      {
        label: 'Foi até o fim',
        n: n((p) => p.end === 'win' || p.end === 'loss' || p.end === 'draw'),
      },
    ],
    ends: [...ends].map(([label, c]) => ({ label, n: c })).sort((a, b) => b.n - a.n),
    leaveAt: bucket(
      quit.map((p) => p.secs / 60),
      [
        ['< 1 min', 1],
        ['1–3', 3],
        ['3–5', 5],
        ['5–10', 10],
        ['10–20', 20],
        ['20–40', 40],
        ['> 40', Infinity],
      ],
    ),
    answers: (Object.keys(WHY_TEXT) as StopWhy[]).map((w) => ({ label: WHY_TEXT[w], n: whys.filter((e) => e.a.why === w).length })).filter((x) => x.n > 0),
    stuck: lasts.filter((e) => numOr(e.p.gap) !== null && e.p.gap! >= STUCK_S).length,
    slow: lasts.filter((e) => numOr(e.p.fps) !== null && e.p.fps! < SLOW_FPS).length,
    quits: lasts.length,
    lasts: lasts.slice(0, 15).map((e) => ({
      at: new Date(e.t).toISOString(),
      match: e.p.match,
      secs: e.p.secs,
      end: END_TEXT[e.p.end],
      mode: e.ctx.mode ?? null,
      touch: e.device?.touch === true,
      open: typeof e.p.at === 'string' ? e.p.at.slice(0, 60) : null,
      idle: numOr(e.p.idle),
      gap: numOr(e.p.gap),
      fps: numOr(e.p.fps),
      steps: (e.ctx.trail ?? []).filter((s) => !/ (tela|entra) /.test(s)).slice(-5),
    })),
    loadP50: round(quantile(nums('load'))),
    loadP95: round(quantile(nums('load'), 0.95)),
    firstOrderP50: round(quantile(nums('order')), 0),
    firstBuildP50: round(quantile(nums('build')), 0),
  };
}

function report(f: Facts, input: KapInput, now: number, days: number): KapReport {
  const from = now - days * DAY;
  const perf = f.perf.filter((e) => e.t >= from);
  const drops = f.drops.filter((e) => e.t >= from);
  const server = f.server.filter((e) => e.t >= from && !e.merged);
  const matches = input.matches.filter((m) => Date.parse(m.ended_at) >= from);

  const causes = new Map<string, { label: string; side: Side; n: number; who: Set<string>; off: number[] }>();
  const add = (v: DropVerdict, who: string, off: number | null) => {
    const c = causes.get(v.id) ?? {
      label: v.title,
      side: v.side,
      n: 0,
      who: new Set<string>(),
      off: [],
    };
    c.n++;
    c.who.add(who);
    if (off !== null) c.off.push(off);
    causes.set(v.id, c);
  };
  for (const e of drops) add(explainDrop(e.d, e), e.who, e.d.off / 1000);
  for (const s of server) add(explainServerDrop(s, s), s.who, s.off);
  const offs = [...drops.map((e) => e.d.off / 1000), ...server.map((s) => s.off).filter(isNum)];

  const online = perf.filter((e) => !e.ctx.local && e.r.avgFps >= PERF_POLICY.starvedFps && isNum(e.r.pingP50) && e.r.pingP50 > 0);
  const byLang = new Map<string, Map<string, number[]>>();
  for (const e of online) {
    if (!e.ctx.lang) continue;
    const m = byLang.get(e.ctx.lang) ?? byLang.set(e.ctx.lang, new Map()).get(e.ctx.lang)!;
    (m.get(e.who) ?? m.set(e.who, []).get(e.who)!).push(e.r.pingP50!);
  }
  const tech = matches.map((m) => m.tech).filter((t): t is NonNullable<MatchRow['tech']> => !!t);
  const techNums = (k: 'tick95' | 'lagMax' | 'order95') => tech.map((t) => t[k]).filter(isNum);

  const hitch = new Map<HitchCause, number>();
  const scripts = new Map<string, { ms: number; reports: number }>();
  let explained = 0;
  for (const e of perf) {
    if (!e.r.why) continue;
    explained++;
    for (const [k, n] of Object.entries(e.r.why) as [HitchCause, number][]) hitch.set(k, (hitch.get(k) ?? 0) + n);
    for (const s of e.r.top ?? []) {
      const m = /^(.*) (\d+)ms$/.exec(s);
      if (!m) continue;
      const x = scripts.get(m[1]!) ?? { ms: 0, reports: 0 };
      x.ms += Number(m[2]);
      x.reports++;
      scripts.set(m[1]!, x);
    }
  }
  const limit = new Map<string, number>();
  for (const e of perf) {
    if (!isNum(e.r.cpu50)) continue;
    const k = e.r.cap30 ? 'Economia de energia (30 quadros)' : !isNum(e.r.gpu50) ? 'Placa não medida pelo navegador' : e.r.gpu50 > e.r.cpu50 ? 'Placa de vídeo' : 'Processador';
    limit.set(k, (limit.get(k) ?? 0) + 1);
  }
  const kac = new Map<string, number>();
  for (const k of input.kac ?? []) if (Date.parse(k.occurred_at) >= from) kac.set(`${k.category}|${k.severity}`, (kac.get(`${k.category}|${k.severity}`) ?? 0) + 1);
  const total = f.diagTotal.filter((d) => d.t >= from);
  const withContext = total.filter((d) => d.ctx).length;

  return {
    days,
    labels: Array.from({ length: days }, (_, i) => dayKey(now - (days - 1 - i) * DAY)),
    current: f.current,
    health: {
      people: new Set(f.seen.filter((e) => e.t >= from).map((e) => e.who)).size,
      ...healthOf(f, input, from, now + 1),
      prev: healthOf(f, input, from - days * DAY, from),
    },
    incidents: incidents(f, from, now, days),
    network: {
      causes: [...causes]
        .map(([id, c]) => ({
          id,
          label: c.label,
          side: c.side,
          n: c.n,
          people: c.who.size,
          avgOff: round(quantile(c.off)),
        }))
        .sort((a, b) => b.n - a.n),
      drops: drops.length + server.length,
      detailed: drops.length + server.filter((s) => !s.old).length,
      off: bucket(offs, [
        ['< 2 s', 2],
        ['2–5 s', 5],
        ['5–15 s', 15],
        ['15–60 s', 60],
        ['> 1 min', Infinity],
      ]),
      neverBack: server.filter((s) => !s.old && !s.lobby && s.off === null).length,
      ping: bucket(
        online.map((e) => e.r.pingP50!),
        [
          ['< 50', 50],
          ['50–100', 100],
          ['100–150', 150],
          ['150–200', 200],
          ['200–300', 300],
          ['≥ 300', Infinity],
        ],
      ),
      pingP50: round(quantile(online.map((e) => e.r.pingP50!)), 0),
      byCountryHint: [...byLang]
        .map(([label, m]) => ({
          label,
          people: m.size,
          ping: Math.round(quantile([...m.values()].map((v) => quantile(v)!))!),
        }))
        .sort((a, b) => b.people - a.people),
      server: {
        matches: tech.length,
        tick95: round(quantile(techNums('tick95'), 0.95)),
        lagMax: techNums('lagMax').length ? Math.round(Math.max(...techNums('lagMax'))) : null,
        order95: round(quantile(techNums('order95'), 0.95)),
        skipped: tech.reduce((a, t) => a + (t.skipped ?? 0), 0),
      },
    },
    performance: {
      reports: perf.length,
      explained,
      hitch: [...hitch].map(([cause, n]) => ({ cause, n })).sort((a, b) => b.n - a.n),
      limit: [...limit].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n),
      devices: perfRows(perf, (e) => (e.device?.gpu ? `${gpuLabel(e.device.gpu)}` : GPU_TEXT[e.gpu])),
      qualities: perfRows(perf, (e) => QUALITY_TEXT[e.r.quality ?? ''] ?? e.r.quality ?? null),
      browsers: perfRows(perf, (e) => (e.device?.userAgent ? `${browserOf(e.device.userAgent)} · ${osOf(e.device.userAgent)}` : null)),
      scripts: [...scripts]
        .map(([name, x]) => ({ name, ...x }))
        .sort((a, b) => b.ms - a.ms)
        .slice(0, 12),
    },
    versions: versionsOf(f, input, from),
    journey: journeyOf(f, from),
    security: [...kac]
      .map(([k, n]) => ({
        category: k.split('|')[0]!,
        severity: k.split('|')[1]!,
        n,
      }))
      .sort((a, b) => b.n - a.n),
    coverage: {
      reports: total.length,
      withContext,
      perfReports: perf.length,
      withCauses: explained,
      note: !total.length
        ? 'Nenhum relatório no período.'
        : withContext === 0
          ? 'Todos os relatórios são do formato antigo, que conta os problemas mas não o motivo. As causas aparecem conforme os jogadores usarem a versão nova.'
          : withContext < total.length
            ? `${Math.round((withContext / total.length) * 100)}% dos relatórios já trazem o motivo e os passos do jogador.`
            : 'Todos os relatórios trazem o motivo e os passos do jogador.',
    },
  };
}

export function analyze(input: KapInput, now: number): KapPeriods {
  const f = facts(input);
  return {
    7: report(f, input, now, 7),
    14: report(f, input, now, 14),
    30: report(f, input, now, 30),
  };
}
