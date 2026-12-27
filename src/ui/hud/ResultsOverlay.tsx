import { lazy, Suspense, useState } from 'react';
import { Newspaper } from 'lucide-react';
import { countryName } from '../../../shared/data/countries.ts';
import { gameClient } from '../../net/client.ts';
import { formatDuration, formatPct, formatSigned, formatUsd } from '../../lib/format.ts';
import { techLabel } from '../../../shared/strategic/technologies.ts';
import { isGreatWarMatch } from '../epoch/arsenal.ts';
import { factionColor } from '../../game/factions.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { leaveMatch } from '../../app/nextMatch.ts';
import { preferredCountry } from '../../app/session.ts';
import { MEDALS, type MedalId } from '../../../shared/sim/report.ts';
import { ReportCharts } from './ReportCharts.tsx';
import { useLangStore } from '../../i18n/index.ts';
import { LABELS } from '../chronicle/headlines.ts';
import { say } from '../epoch/quad.ts';
import { RankResult } from '../ranks/RankResult.tsx';

const REASON = {
  hq_destroyed: 'Quartel-general destruído',
  forfeit: 'Rendição',
  disconnect: 'Abandono por desconexão',
  draw: 'Empate',
  territory: 'Vitória territorial (domínio do mapa)',
  political: 'Vitória política (colapso do governo rival)',
} as const;

/** Medalhas do comandante (ícones com o nome e o critério na dica). */
function Medals({ ids }: { ids: MedalId[] }) {
  if (!ids.length) return null;
  return (
    <span className="ml-1.5 inline-flex gap-0.5 align-middle" aria-label={`Medalhas: ${ids.map((m) => MEDALS[m].label).join(', ')}`}>
      {ids.map((m) => (
        <span key={m} title={`${MEDALS[m].label} — ${MEDALS[m].description}`} className="cursor-help text-sm">
          {MEDALS[m].icon}
        </span>
      ))}
    </span>
  );
}

const FinalEdition = lazy(() => import('../chronicle/FinalEdition.tsx'));

export function ResultsOverlay() {
  const [paper, setPaper] = useState(false);
  const lang = useLangStore((s) => s.lang);
  const end = useAppStore((s) => s.matchEnd);
  const mySlot = useAppStore((s) => s.match?.yourSlot);
  const guest = useAppStore((s) => s.guest);
  if (!end) return null;
  const me = end.players.find((p) => p.slot === mySlot);
  const title = me?.result === 'win' ? 'Vitória' : me?.result === 'loss' ? 'Derrota' : 'Empate';

  const tutorial = useAppStore.getState().match?.mode === 'tutorial';
  const skirmish = useAppStore.getState().match?.mode === 'skirmish';
  const back = () => leaveMatch();

  return (
    <div className={`absolute inset-0 z-50 flex items-center justify-center p-4 ${me?.result === 'win' ? 'bg-ink-950/45' : 'bg-ink-950/80'}`}>
      <div className="panel scroll-thin max-h-full w-full max-w-2xl overflow-y-auto p-6" role="dialog" aria-label="Resultado da partida">
        <div className="text-center">
          <div className={`text-4xl font-black tracking-wide ${me?.result === 'win' ? 'text-signal-green' : me?.result === 'loss' ? 'text-red-300' : ''}`}>{title}</div>
          <div className="mt-1 text-sm text-ink-400">
            {REASON[end.reason]} · duração {formatDuration(end.durationSeconds)}
          </div>
        </div>
        {useAppStore.getState().match?.mode === 'pvp' && !guest && <RankResult />}
        <table className="mt-5 w-full text-left text-sm">
          <thead className="text-xs text-ink-400">
            <tr>
              <th className="py-1">Comandante</th>
              <th>Produzidas</th>
              <th>Abates</th>
              <th>Perdas</th>
              <th>Estruturas destruídas</th>
              <th>Suprimentos coletados</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {end.players.map((p) => (
              <tr key={p.slot} className="border-t border-ink-800">
                <td className="py-1.5 font-sans">
                  <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: factionColor(p.slot) }} aria-hidden />
                  {p.name} {!(skirmish && p !== me) && <span className="text-xs text-ink-400">({countryName(p.countryId)})</span>}
                  <Medals ids={end.report?.medals.find((m) => m.slot === p.slot)?.medals ?? []} />
                </td>
                <td>{p.stats.unitsProduced}</td>
                <td>{p.stats.unitsKilled}</td>
                <td>{p.stats.unitsLost}</td>
                <td>{p.stats.structuresDestroyed}</td>
                <td>{Math.round(p.stats.resourcesGathered)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!skirmish && end.report && <ReportCharts report={end.report} names={new Map(end.players.map((p) => [p.slot, p.name]))} />}
        {!skirmish && end.players.some((p) => p.national) && (
          <>
            <h3 className="mt-5 text-xs font-semibold tracking-wider text-ink-400 uppercase">Desempenho nacional (linha histórica alternativa)</h3>
            <table className="mt-1 w-full text-left text-sm">
              <thead className="text-xs text-ink-400">
                <tr>
                  <th className="py-1">País</th>
                  <th>PIB final</th>
                  <th>Variação</th>
                  <th>Aprovação</th>
                  <th>Caixa</th>
                  <th>Sem trabalho</th>
                  <th>Pesquisas</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {end.players.map((p) =>
                  p.national ? (
                    <tr key={p.slot} className="border-t border-ink-800">
                      <td className="py-1.5 font-sans">{countryName(p.national.countryId)}</td>
                      <td>{formatUsd(p.national.gdpEndUsd)}</td>
                      <td>{formatSigned(((p.national.gdpEndUsd / p.national.gdpStartUsd) - 1) * 100, 1, '%')}</td>
                      <td>{formatPct(p.national.approvalEnd, 0)}</td>
                      <td>{formatUsd(p.national.fundEndUsd)}</td>
                      <td>{formatPct(p.national.unemploymentEndPct)}</td>
                      <td className="font-sans text-xs" title={p.national.researchDone.map((t) => techLabel(t, isGreatWarMatch())).join(', ')}>
                        {p.national.researchDone.length}
                      </td>
                    </tr>
                  ) : null,
                )}
              </tbody>
            </table>
            <p className="mt-1 text-[11px] text-ink-400">
              {end.players.find((p) => p.national)?.national?.days ?? 0} dias simulados a partir de 01/01/2026.
            </p>
          </>
        )}
        {tutorial ? (
          <p className="mt-4 text-center text-sm text-ink-200">Tutorial concluído. A próxima é de verdade: contra a IA, com oito minutos de preparo.</p>
        ) : skirmish ? (
          <p className="mt-4 text-center text-sm text-ink-200">
            {me?.result === 'win' ? 'Esta base já veio pronta. Na partida completa, você ergue o país inteiro.' : 'Foi por pouco. Mantenha as tropas juntas e perto das torres.'}
          </p>
        ) : (
          <p className="mt-4 text-center text-xs text-ink-400">
            {end.recorded ? 'Partida registrada no seu perfil.' : guest ? 'Partida de convidado: estatísticas não são salvas.' : 'Não foi possível registrar esta partida.'}
          </p>
        )}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {!!end.chronicle?.facts.length && (
            <button className="btn inline-flex items-center gap-2" onClick={() => setPaper(true)} translate="no">
              <Newspaper size={16} aria-hidden /> {say(LABELS.read, lang)}
            </button>
          )}
          {tutorial && (
            <button
              className="btn btn-primary"
              onClick={() => {
                back();
                gameClient.send({ t: 'create_room', mode: 'vs_ai', countryId: preferredCountry() });
              }}
            >
              Primeira partida contra a IA
            </button>
          )}
          {skirmish && (
            <>
              <button className={me?.result === 'win' ? 'btn btn-primary' : 'btn'} onClick={() => leaveMatch('vs_ai')}>
                Jogar a partida completa
              </button>
              <button className={me?.result === 'win' ? 'btn' : 'btn btn-primary'} onClick={() => leaveMatch('skirmish')}>
                Lutar de novo
              </button>
            </>
          )}
          <button className={tutorial || skirmish ? 'btn' : 'btn btn-primary'} onClick={back}>
            Voltar ao Menu
          </button>
        </div>
      </div>
      {paper && (
        <Suspense fallback={null}>
          <FinalEdition end={end} onClose={() => setPaper(false)} />
        </Suspense>
      )}
    </div>
  );
}
