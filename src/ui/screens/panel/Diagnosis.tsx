import { AlertTriangle, ArrowRight, Check, ChevronDown, ClipboardCopy, History, Layers, ShieldAlert, Stethoscope } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { KapArea, KapConfidence, KapIncident, KapReport, KapShare, KapStatus, KapVersion } from '../../../../shared/kap/report.ts';
import { LineChart, Legend, SERIES, Sparkline, STATUS } from './charts.tsx';
import { Card, CsvButton, dayLabel, dec, downloadCsv, Kpi, num, when } from './ui.tsx';

/** Aba principal do Kaiser Analysis Panel: o que está errado, por que, a quem atinge e o que consertar primeiro. */
const AREA: Record<KapArea, string> = { erro: 'Erro de código', graficos: 'Gráficos', desempenho: 'Desempenho', rede: 'Rede', servidor: 'Servidor' };
const CONF: Record<KapConfidence, { text: string; bars: number }> = {
  alta: { text: 'Certeza alta', bars: 3 },
  media: { text: 'Certeza média', bars: 2 },
  baixa: { text: 'Certeza baixa', bars: 1 },
};
const STATE: Record<KapStatus, string> = { novo: 'Novo', ativo: 'Aberto', voltou: 'Voltou', quieto: 'Parado, sem prova', resolvido: 'Resolvido' };
const PRIORITY = {
  1: { text: 'Consertar primeiro', color: STATUS.critical },
  2: { text: 'Depois', color: STATUS.warning },
  3: { text: 'Acompanhar', color: '#6b7785' },
} as const;

type Day = { day: string; errors: number; crashes: number; drops: number };

const shareText = (s: KapShare) => (s.total ? `${Math.floor((s.ok / s.total) * 100)}%` : '—');
const move = (a: KapShare, b: KapShare) => (a.total >= 10 && b.total >= 10 ? (a.ok / a.total - b.ok / b.total) * 100 : null);

/** Texto pronto para colar numa conversa de conserto; sem nomes de jogadores. */
export function incidentText(i: KapIncident, days: number): string {
  return [
    `## ${i.title}`,
    `Área: ${AREA[i.area]} · prioridade P${i.priority} · ${STATE[i.status].toLowerCase()} · ${CONF[i.confidence].text.toLowerCase()}`,
    `Período: ${days} dias · ${i.events} ocorrências · ${i.people} de ${i.base} pessoas · versões ${i.versions.join(', ')}`,
    `Primeira vez: ${when(i.first)} · última: ${when(i.last)}`,
    '',
    `**Causa provável:** ${i.cause}`,
    `**Por que:** ${i.why}`,
    `**Situação:** ${i.statusNote}`,
    '',
    '**Evidências**',
    ...i.evidence.map((e) => `- ${e}`),
    ...(i.steps.length ? ['', '**Passos mais comuns antes**', ...i.steps.map((s) => `- ${s.step} (${s.n}×)`)] : []),
    '',
    `**O que fazer:** ${i.action}`,
    ...(i.where.length ? [`**Onde:** ${i.where.join(', ')}`] : []),
    '',
    '**Amostras**',
    ...i.samples.map((s) => `- ${when(s.at)} · v${s.version}${s.device ? ` · ${s.device}` : ''}\n  ${s.text}${s.trail.length ? `\n  passos: ${s.trail.join(' › ')}` : ''}`),
    `\nid: ${i.id}`,
  ].join('\n');
}

function Confidence({ level }: { level: KapConfidence }) {
  const c = CONF[level];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-300">
      <span className="flex items-end gap-0.5" aria-hidden>
        {[1, 2, 3].map((n) => (
          <span key={n} className={`w-1 rounded-[1px] ${n <= c.bars ? 'bg-ink-200' : 'bg-ink-700'}`} style={{ height: 3 + n * 3 }} />
        ))}
      </span>
      {c.text}
    </span>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <h4 className="mb-1 text-xs font-semibold text-ink-400">{title}</h4>
      <div className="text-[13px] leading-relaxed text-ink-200">{children}</div>
    </div>
  );
}

function CopyButton({ text }: { text: () => string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle');
  const copy = () =>
    void navigator.clipboard
      .writeText(text())
      .then(() => setState('ok'))
      .catch(() => setState('fail'))
      .finally(() => setTimeout(() => setState('idle'), 2500));
  return (
    <button onClick={copy} className="inline-flex items-center gap-1.5 rounded-sm border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-ink-100 hover:bg-white/[0.06]">
      {state === 'ok' ? <Check size={13} aria-hidden /> : <ClipboardCopy size={13} aria-hidden />}
      {state === 'ok' ? 'Copiado' : state === 'fail' ? 'O navegador não deixou copiar' : 'Copiar relatório para conserto'}
    </button>
  );
}

function Incident({ i, days, open, toggle }: { i: KapIncident; days: number; open: boolean; toggle: () => void }) {
  const p = PRIORITY[i.priority];
  const closed = i.status === 'resolvido';
  return (
    <li className="border-b border-white/[0.06] last:border-0">
      <button
        onClick={toggle}
        aria-expanded={open}
        className="grid w-full grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.03] md:grid-cols-[2.25rem_minmax(0,1fr)_7rem_6rem_1rem]"
      >
        <span className="nc-num flex h-7 items-center justify-center rounded-sm border text-xs font-semibold text-ink-100" style={{ borderColor: p.color }} title={p.text}>
          P{i.priority}
        </span>
        <span className="min-w-0">
          <span className={`block text-sm font-semibold ${closed ? 'text-ink-300' : 'text-ink-100'}`}>{i.title}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-400">
            <span>{AREA[i.area]}</span>
            <span className={i.status === 'novo' || i.status === 'voltou' ? 'font-semibold text-ink-100' : ''}>{STATE[i.status]}</span>
            <Confidence level={i.confidence} />
            <span>última {when(i.last)}</span>
          </span>
        </span>
        <span className="text-right text-xs text-ink-400">
          <span className="nc-num block text-sm font-semibold text-ink-100">
            {num(i.people)} {i.people === 1 ? 'pessoa' : 'pessoas'}
          </span>
          {num(i.events)}×
        </span>
        <span className="hidden justify-self-end md:block">
          <Sparkline values={i.daily} color={closed ? '#6b7785' : SERIES[0]} />
        </span>
        <ChevronDown size={14} className={`hidden text-ink-400 transition-transform md:block ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="grid gap-x-8 gap-y-4 bg-ink-950/50 px-4 py-4 md:pl-[4.25rem] lg:grid-cols-2">
          <Block title="Causa provável">
            {i.cause}
            <span className="mt-1 block text-xs text-ink-400">
              {CONF[i.confidence].text}: {i.why}.
            </span>
          </Block>
          <Block title="O que fazer">
            {i.action}
            {i.where.length > 0 && (
              <span className="mt-1.5 flex flex-wrap gap-1.5">
                {i.where.map((w) => (
                  <code key={w} className="rounded-sm bg-ink-850 px-1.5 py-0.5 font-mono text-[11px] text-ink-200">
                    {w}
                  </code>
                ))}
              </span>
            )}
          </Block>
          <Block title="O que sustenta isso">
            <ul className="flex flex-col gap-1">
              {i.evidence.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </Block>
          <Block title="Situação">
            {i.statusNote}
            <span className="mt-1 block text-xs text-ink-400">
              Desde {when(i.first)} · versões {i.versions.join(', ')}
              {i.inMatch < i.events ? ` · ${num(i.inMatch)} de ${num(i.events)} dentro de partida` : ''}
            </span>
            {i.who.length > 0 && (
              <span className="mt-1 block text-xs text-ink-400">
                Para perguntar: <span translate="no">{i.who.join(', ')}</span>
              </span>
            )}
          </Block>
          {i.steps.length > 0 && (
            <Block title="Passos mais comuns logo antes">
              <ul className="flex flex-col gap-1">
                {i.steps.map((s) => (
                  <li key={s.step} className="flex justify-between gap-3">
                    <span>{s.step}</span>
                    <span className="nc-num text-ink-400">{s.n}×</span>
                  </li>
                ))}
              </ul>
            </Block>
          )}
          <div className="min-w-0 lg:col-span-2">
            <h4 className="mb-1.5 text-xs font-semibold text-ink-400">Amostras</h4>
            <ul className="flex flex-col gap-1.5">
              {i.samples.map((s, k) => (
                <li key={k} className="rounded-sm bg-ink-850 px-3 py-2 text-xs">
                  <div className="flex flex-wrap gap-x-3 text-ink-400">
                    <span className="nc-num">{when(s.at)}</span>
                    <span>v{s.version}</span>
                    {s.device && <span>{s.device}</span>}
                  </div>
                  <div className="mt-0.5 break-words text-ink-200">{s.text}</div>
                  {s.trail.length > 0 && <div className="mt-1 text-ink-400">{s.trail.join(' › ')}</div>}
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:col-span-2">
            <CopyButton text={() => incidentText(i, days)} />
          </div>
        </div>
      )}
    </li>
  );
}

const VERDICT: Record<KapVersion['verdict'], { text: string; color: string | null }> = {
  melhor: { text: 'Melhorou', color: STATUS.good },
  pior: { text: 'Piorou', color: STATUS.critical },
  igual: { text: 'Igual', color: null },
  'sem amostra': { text: 'Falta amostra', color: null },
  primeira: { text: 'Referência', color: null },
};

function Versions({ rows }: { rows: KapVersion[] }) {
  return (
    <Card
      title="Comparação entre versões"
      icon={History}
      note="Só diz que melhorou ou piorou quando a diferença passa num teste estatístico, no mesmo tipo de aparelho e na mesma qualidade."
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[46rem] text-left text-xs">
          <thead className="text-ink-400">
            <tr className="border-b border-white/[0.07]">
              {['Versão', 'Resultado', 'Relatórios', 'Pessoas', 'FPS', '1% pior', 'Engasgos/min', 'Erros/100', 'Quedas/h'].map((h, i) => (
                <th key={h} className={`py-2 pr-3 font-semibold ${i > 1 ? 'text-right' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.version} className="border-b border-white/[0.04] align-top">
                <td className="nc-num py-2 pr-3 font-semibold text-ink-100">{v.version}</td>
                <td className="max-w-80 py-2 pr-3 text-ink-200">
                  <span className="flex items-center gap-1.5">
                    {VERDICT[v.verdict].color && <span className="size-2 rounded-full" style={{ background: VERDICT[v.verdict].color! }} aria-hidden />}
                    {VERDICT[v.verdict].text}
                  </span>
                  {(v.verdict === 'melhor' || v.verdict === 'pior' || v.verdict === 'igual') && <span className="block text-ink-400">{v.note}</span>}
                </td>
                {[num(v.reports), num(v.people), dec(v.fps), dec(v.low1), dec(v.hitches), num(v.errorsPer100), dec(v.dropsPerHour)].map((x, i) => (
                  <td key={i} className="nc-num py-2 pr-3 text-right">
                    {x}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

const FILTERS: (KapArea | 'todos')[] = ['todos', 'erro', 'graficos', 'desempenho', 'rede', 'servidor'];

export function Diagnosis({ kap, series }: { kap: KapReport; series: Day[] }) {
  const [filter, setFilter] = useState<KapArea | 'todos'>('todos');
  const [closed, setClosed] = useState(false);
  const live = kap.incidents.filter((i) => i.status !== 'resolvido');
  const first = live.filter((i) => i.priority === 1);
  const [open, setOpen] = useState<string | null>(first[0]?.id ?? null);
  const shown = kap.incidents.filter((i) => (filter === 'todos' || i.area === filter) && (closed || i.status !== 'resolvido'));
  const h = kap.health;
  const small = h.people < 20;
  const prev = kap.days < 30;
  const csv = () =>
    downloadCsv(`kap-problemas-${kap.days}d.csv`, [
      ['prioridade', 'pontos', 'área', 'problema', 'situação', 'certeza', 'ocorrências', 'pessoas', 'de', 'primeira', 'última', 'versões', 'causa', 'o que fazer'],
      ...kap.incidents.map((i) => [
        i.priority,
        i.score,
        AREA[i.area],
        i.title,
        STATE[i.status],
        i.confidence,
        i.events,
        i.people,
        i.base,
        i.first,
        i.last,
        i.versions.join(' '),
        i.cause,
        i.action,
      ]),
    ]);
  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-wrap items-start gap-3 rounded-md border border-white/[0.07] bg-ink-900/80 px-4 py-3.5">
        <Stethoscope size={18} className="mt-0.5 text-brass-400" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-ink-100">
            {first.length
              ? `${first.length === 1 ? 'Um problema pede' : `${first.length} problemas pedem`} conserto primeiro: ${first
                  .map((i) => i.title[0]!.toLowerCase() + i.title.slice(1))
                  .slice(0, 2)
                  .join('; ')}${first.length > 2 ? '…' : '.'}`
              : live.length
                ? 'Nenhum problema grave aberto no período.'
                : 'Nenhum problema aberto no período.'}
          </p>
          <p className="mt-0.5 text-xs text-ink-400">
            {num(live.length)} abertos, {num(kap.incidents.length - live.length)} resolvidos · versão atual {kap.current ?? '—'} · {kap.coverage.note}
          </p>
          {small && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-300">
              <AlertTriangle size={13} style={{ color: STATUS.warning }} aria-hidden />
              Só {num(h.people)} {h.people === 1 ? 'pessoa mandou' : 'pessoas mandaram'} relatórios: leia as porcentagens como pista, não como medida do público todo.
            </p>
          )}
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="Partidas sem travar de vez"
          value={shareText(h.crashFree)}
          delta={prev ? move(h.crashFree, h.prev.crashFree) : null}
          unit=" pontos"
          note={`${num(h.crashFree.ok)} de ${num(h.crashFree.total)} partidas medidas`}
        />
        <Kpi
          label="Partidas sem queda"
          value={shareText(h.dropFree)}
          delta={prev ? move(h.dropFree, h.prev.dropFree) : null}
          unit=" pontos"
          note={`${num(h.dropFree.ok)} de ${num(h.dropFree.total)} no servidor`}
        />
        <Kpi
          label="Jogo fluido"
          value={shareText(h.smooth)}
          delta={prev ? move(h.smooth, h.prev.smooth) : null}
          unit=" pontos"
          note={`${num(h.smooth.ok)} de ${num(h.smooth.total)} relatórios com 40+ FPS e poucos engasgos`}
        />
        <Kpi label="Pessoas medidas" value={num(h.people)} note={`${num(kap.coverage.reports)} relatórios em ${kap.days} dias`} />
      </div>

      <section className="min-w-0 overflow-hidden rounded-md border border-white/[0.07] bg-ink-900/80">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-white/[0.07] px-4 py-3">
          <h2 className="flex items-center gap-2 text-[13px] font-semibold tracking-wide text-ink-100">
            <Layers size={15} className="text-ink-400" aria-hidden />O que consertar, em ordem
          </h2>
          <div className="flex flex-wrap gap-1 text-xs" role="group" aria-label="Área">
            {FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className={`rounded-sm px-2 py-1 ${filter === f ? 'bg-white/[0.08] text-ink-100' : 'text-ink-400 hover:text-ink-200'}`}
              >
                {f === 'todos' ? 'Todas' : AREA[f]}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-3 text-xs text-ink-300">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} />
              Mostrar resolvidos
            </label>
            <CsvButton onClick={csv} />
          </div>
        </header>
        {shown.length ? (
          <ul>
            {shown.map((i) => (
              <Incident key={i.id} i={i} days={kap.days} open={open === i.id} toggle={() => setOpen(open === i.id ? null : i.id)} />
            ))}
          </ul>
        ) : (
          <p className="px-4 py-6 text-sm text-ink-400">Nada aqui no período.</p>
        )}
        <p className="flex items-center gap-1.5 border-t border-white/[0.06] px-4 py-2.5 text-xs text-ink-400">
          <ArrowRight size={12} aria-hidden />
          Ordem: gravidade × pessoas atingidas × frequência. P1 acaba com a partida de mais de uma pessoa.
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card title="Problemas por dia" icon={AlertTriangle} note="Contagem bruta: erros de código, páginas ou gráficos que caíram na partida e quedas de conexão.">
          <Legend
            items={[
              { name: 'Erros', color: SERIES[0] },
              { name: 'Página ou gráficos', color: SERIES[1] },
              { name: 'Quedas de conexão', color: SERIES[2] },
            ]}
          />
          <LineChart
            labels={series.map((d) => dayLabel(d.day))}
            height={180}
            series={[
              { name: 'Erros', color: SERIES[0], values: series.map((d) => d.errors) },
              { name: 'Página ou gráficos', color: SERIES[1], values: series.map((d) => d.crashes) },
              { name: 'Quedas de conexão', color: SERIES[2], values: series.map((d) => d.drops) },
            ]}
          />
        </Card>
        <Card title="Segurança (KAC)" icon={ShieldAlert} note="Eventos do Kaiser Anti Cheat no período. Só contagem: nenhuma punição sai daqui.">
          {kap.security.length ? (
            <ul className="flex flex-col gap-1.5 text-xs">
              {kap.security.slice(0, 8).map((s) => (
                <li key={`${s.category}${s.severity}`} className="flex justify-between gap-3">
                  <span className="text-ink-200">
                    {s.category} <span className="text-ink-400">· {s.severity}</span>
                  </span>
                  <span className="nc-num text-ink-100">{num(s.n)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-ink-400">Nenhum evento no período.</p>
          )}
        </Card>
      </div>
      <Versions rows={kap.versions} />
    </div>
  );
}
