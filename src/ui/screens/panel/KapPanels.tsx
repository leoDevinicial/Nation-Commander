import { Clock, Cpu, DoorOpen, Footprints, MessageCircleQuestion, Gauge, Globe, Monitor, Server, Timer, Unplug, Wifi } from 'lucide-react';
import type { KapReport } from '../../../../shared/kap/report.ts';
import type { HitchCause } from '../../../../shared/kap/telemetry.ts';
import { BarChart, BarList, LineChart, SERIES } from './charts.tsx';
import { Card, CsvButton, dayLabel, dec, downloadCsv, duration, Kpi, num, pct, sum } from './ui.tsx';

/** Abas Rede, Desempenho e jornada do jogador do Kaiser Analysis Panel. */
type Side = KapReport['network']['causes'][number]['side'];
const SIDE: Record<Side, string> = { jogador: 'Lado do jogador', caminho: 'Caminho até o servidor', servidor: 'Nosso servidor', incerto: 'Não dá para saber' };

export function NetworkPanel({ kap }: { kap: KapReport }) {
  const n = kap.network;
  const sides = (Object.keys(SIDE) as Side[]).map((k) => ({ label: SIDE[k], value: sum(n.causes.filter((c) => c.side === k).map((c) => c.n)) })).filter((r) => r.value > 0);
  const known = sum(n.causes.filter((c) => c.side !== 'incerto').map((c) => c.n));
  const s = n.server;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label={`Quedas (${kap.days} dias)`} value={num(n.drops)} note={`${num(n.neverBack)} sem volta à partida`} />
        <Kpi label="Quedas com causa" value={pct(known, n.drops)} note={`${num(n.detailed)} com registro completo`} />
        <Kpi label="Ping mediano" value={n.pingP50 === null ? '—' : `${num(n.pingP50)} ms`} note="partidas on-line, sem contar aparelhos travando" />
        <Kpi
          label="Maior atraso do servidor"
          value={s.lagMax === null ? '—' : `${num(s.lagMax)} ms`}
          note={s.matches ? `ordem p95 ${dec(s.order95, ' ms')} · tick p95 ${dec(s.tick95, ' ms')}` : 'medido por partida a partir da 2.8.0'}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card
          title="Por que caiu"
          icon={Unplug}
          note="Cada queda conta uma vez, na hora em que acontece, mesmo que o jogador nunca volte."
          action={
            <CsvButton
              onClick={() =>
                downloadCsv(`kap-quedas-${kap.days}d.csv`, [
                  ['causa', 'lado', 'quedas', 'pessoas', 'tempo fora mediano (s)'],
                  ...n.causes.map((c) => [c.label, SIDE[c.side], c.n, c.people, c.avgOff]),
                ])
              }
            />
          }
        >
          <BarList
            rows={n.causes.map((c) => ({ label: c.label, value: c.n, note: `${num(c.people)} ${c.people === 1 ? 'pessoa' : 'pessoas'}` }))}
            wide
            empty="Nenhuma queda no período."
          />
        </Card>
        <Card title="De quem é o problema" icon={Globe} note="Só o que está em “nosso servidor” se resolve no código ou na hospedagem.">
          <BarList rows={sides} color={SERIES[1]} wide empty="Nenhuma queda no período." />
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Tempo fora" icon={Timer} note="Quanto cada queda durou até voltar.">
          {sum(n.off.map((o) => o.count)) ? (
            <BarChart labels={n.off.map((o) => o.label)} values={n.off.map((o) => o.count)} labelEvery={1} height={160} />
          ) : (
            <p className="text-xs text-ink-400">Os registros do período não guardaram a duração.</p>
          )}
        </Card>
        <Card title="Ping nas partidas (ms)" icon={Wifi} note="Mediana de cada relatório.">
          <BarChart labels={n.ping.map((o) => o.label)} values={n.ping.map((o) => o.count)} color={SERIES[2]} labelEvery={1} height={160} />
        </Card>
        <Card title="Ping por idioma do jogo" icon={Globe} note="Pista de região (o jogo não guarda localização). Mediana por pessoa.">
          <BarList
            rows={n.byCountryHint.map((c) => ({ label: c.label, value: c.ping, note: `${num(c.people)} ${c.people === 1 ? 'pessoa' : 'pessoas'}` }))}
            format={(v) => `${v} ms`}
            color={SERIES[2]}
            empty="Aparece com os relatórios da 2.8.0."
          />
        </Card>
      </div>
      <p className="flex items-center gap-1.5 text-xs text-ink-400">
        <Server size={12} aria-hidden />
        Snapshots descartados por fila cheia no período: {num(s.skipped)}, em {num(s.matches)} partidas medidas.
      </p>
    </div>
  );
}

const HITCH: Record<HitchCause, string> = {
  open: 'Abertura da partida',
  shader: 'Efeito novo sendo preparado',
  scene: 'Cena 3D (processador)',
  state: 'Estado vindo do servidor',
  ui: 'Interface sendo refeita',
  script: 'Outro código da página',
  gpu: 'Espera da placa de vídeo',
};

function DeviceTable({ title, icon, rows, note, half }: { title: string; icon: typeof Cpu; rows: KapReport['performance']['devices']; note?: string; half?: boolean }) {
  const head = ['Pessoas', 'Relatórios', 'FPS', '1% pior', 'Engasgos/min', 'Ruins'];
  return (
    <Card title={title} icon={icon} note={note}>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className={`w-full text-left text-xs ${half ? 'min-w-[30rem]' : 'min-w-[40rem]'}`}>
            <thead className="text-ink-400">
              <tr className="border-b border-white/[0.07]">
                <th className="py-2 pr-3 font-semibold" />
                {head.map((h) => (
                  <th key={h} className="py-2 pr-3 text-right font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-b border-white/[0.04]">
                  <td className="py-2 pr-3 text-ink-100">{r.label}</td>
                  {[num(r.people), num(r.reports), dec(r.fps), dec(r.low1), dec(r.hitches), `${r.slow}%`].map((x, i) => (
                    <td key={i} className="nc-num py-2 pr-3 text-right">
                      {x}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-ink-400">Sem relatórios no período.</p>
      )}
    </Card>
  );
}

export function PerformancePanel({ kap, series }: { kap: KapReport; series: { day: string; fps: number | null }[] }) {
  const p = kap.performance;
  const total = sum(p.hitch.map((h) => h.n));
  const missing = 'Aparece com os relatórios da 2.8.0.';
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="O que trava o jogo"
          icon={Timer}
          note={`Engasgos (quadros acima de 50 ms) com a causa medida no aparelho: ${num(p.explained)} de ${num(p.reports)} relatórios.`}
        >
          <BarList rows={p.hitch.map((h) => ({ label: HITCH[h.cause], value: h.n, note: pct(h.n, total) }))} wide empty={missing} />
        </Card>
        <Card title="O que limita o FPS" icon={Cpu} note="Quem demora mais em cada quadro. Diz se o conserto é nos gráficos ou no código.">
          <BarList rows={p.limit.map((l) => ({ label: l.label, value: l.n }))} color={SERIES[1]} wide empty={missing} />
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="FPS médio por dia" icon={Gauge}>
          <LineChart labels={series.map((d) => dayLabel(d.day))} series={[{ name: 'FPS médio', color: SERIES[2], values: series.map((d) => d.fps) }]} height={180} />
        </Card>
        <Card title="Código que mais ocupou os travamentos" icon={Clock} note="Tempo somado, medido pelo navegador (Chrome e Edge).">
          <BarList
            rows={p.scripts.map((s) => ({ label: s.name, value: s.ms, note: `${num(s.reports)} rel.` }))}
            format={(v) => `${num(v)} ms`}
            color={SERIES[1]}
            wide
            empty={missing}
          />
        </Card>
      </div>
      <DeviceTable title="Por placa de vídeo" icon={Cpu} rows={p.devices} note="“Ruins”: relatórios abaixo de 40 FPS ou com 4 ou mais engasgos por minuto." />
      <div className="grid gap-4 lg:grid-cols-2">
        <DeviceTable title="Por qualidade gráfica" icon={Gauge} rows={p.qualities} half />
        <DeviceTable title="Por navegador e sistema" icon={Monitor} rows={p.browsers} half />
      </div>
    </div>
  );
}

export function JourneyPanel({ kap }: { kap: KapReport }) {
  const j = kap.journey;
  if (!j.matches)
    return (
      <Card title="Primeira partida, passo a passo" icon={Footprints}>
        <p className="text-xs text-ink-400">Mostra onde o jogador novo desiste. Aparece com os relatórios da 2.8.0.</p>
      </Card>
    );
  const top = j.funnel[0]?.n ?? 0;
  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Card
        title="Primeira partida, passo a passo"
        icon={Footprints}
        note={`${num(j.firstMatches)} primeiras partidas medidas. Carregamento: ${dec(j.loadP50, ' s')} (pior ${dec(j.loadP95, ' s')}) · primeira ordem aos ${dec(j.firstOrderP50, ' s')} · primeira obra aos ${dec(j.firstBuildP50, ' s')}.`}
      >
        <BarList rows={j.funnel.map((f) => ({ label: f.label, value: f.n, note: pct(f.n, top) }))} wide />
      </Card>
      <Card title="Quando desistem (minutos)" icon={DoorOpen} note={j.ends.map((e) => `${e.label}: ${e.n}`).join(' · ')}>
        <BarChart labels={j.leaveAt.map((l) => l.label)} values={j.leaveAt.map((l) => l.count)} color={SERIES[1]} labelEvery={1} height={190} />
      </Card>
      {j.lasts && <WhyTheyStop j={j} />}
    </div>
  );
}

/** Por que param (28/12): o que responderam no menu e os últimos momentos de quem largou uma das três primeiras partidas. */
function WhyTheyStop({ j }: { j: KapReport['journey'] }) {
  const replied = sum(j.answers.map((a) => a.n));
  return (
    <>
      <Card title="Por que pararam (resposta do jogador)" icon={MessageCircleQuestion} note="Pergunta de um toque no menu, uma vez por aparelho, a quem larga uma das três primeiras partidas.">
        <BarList rows={j.answers.map((a) => ({ label: a.label, value: a.n, note: pct(a.n, replied) }))} color={SERIES[1]} empty="Ninguém respondeu ainda." wide />
      </Card>
      <Card title="Sinais antes de sair" icon={Timer} note="Só partidas largadas no meio, entre as três primeiras de cada aparelho.">
        <BarList
          rows={[
            { label: 'Largaram a partida', value: j.quits },
            { label: 'Ficaram 40 s ou mais sem tocar em nada', value: j.stuck, note: pct(j.stuck, j.quits) },
            { label: 'Jogo abaixo de 25 quadros por segundo', value: j.slow, note: pct(j.slow, j.quits) },
          ]}
          color={SERIES[1]}
          wide
        />
      </Card>
      <div className="lg:col-span-2">
        <Card title="Últimos momentos de quem largou" icon={Footprints} note="Do mais recente ao mais antigo, sem nomes. “Maior pausa”: o maior tempo sem tocar em nada, com a aba aberta.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[46rem] text-left text-xs">
              <thead className="text-ink-400">
                <tr className="border-b border-white/[0.07]">
                  {['Dia', 'Partida', 'Jogou', 'Como saiu', 'O que estava aberto', 'Maior pausa', 'FPS', 'Últimos passos'].map((h) => (
                    <th key={h} className="py-2 pr-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {j.lasts.map((l, i) => (
                  <tr key={i} className="border-b border-white/[0.04] align-top text-ink-200">
                    <td className="py-2 pr-3 whitespace-nowrap">{dayLabel(l.at)}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {l.match}ª{l.mode ? ` · ${l.mode}` : ''}
                      {l.touch ? ' · toque' : ''}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">{duration(l.secs)}</td>
                    <td className="py-2 pr-3">{l.end}</td>
                    <td className="py-2 pr-3">{l.open ?? '—'}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{dec(l.gap, ' s')}</td>
                    <td className="py-2 pr-3">{dec(l.fps)}</td>
                    <td className="py-2 font-mono text-[11px] text-ink-300">{l.steps.join(' → ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!j.lasts.length && <p className="py-2 text-xs text-ink-400">Nenhuma partida largada no período.</p>}
          </div>
        </Card>
      </div>
    </>
  );
}
