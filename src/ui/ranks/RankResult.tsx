import { useEffect, useState } from 'react';
import { RANKS } from '../../../shared/rank.ts';
import { audio } from '../../game/audio/AudioService.ts';
import { useRankStore } from '../../state/useRankStore.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { ODDS, PART, rankImage, SKIP } from './lore.ts';
import { RankBar, useRankRun } from './RankBar.tsx';
import { RankName } from './RankName.tsx';

/** Patente no fim da partida entre jogadores: quanto rendeu, por quê, e a insígnia nova quando houver. */
export function RankResult() {
  const show = useSettingsStore((s) => s.showRank);
  const view = useRankStore((s) => s.view);
  const gain = useRankStore((s) => s.gain);
  const markSeen = useRankStore((s) => s.markSeen);
  // a patente de antes da partida, para a barra partir dela quando o ganho chegar
  const [start] = useState(() => gain?.before ?? view?.exp ?? 0);
  const from = gain?.before ?? start;
  const run = useRankRun(from, gain ? from + gain.exp : null);
  // a insígnia seguinte já fica baixada: a troca não pode piscar vazia
  useEffect(() => {
    const next = RANKS[run.rank.index + 1];
    if (show && next) new Image().src = rankImage(next);
  }, [show, run.rank]);
  useEffect(() => {
    if (show && run.promoted > 0) audio.ui('success');
  }, [show, run.promoted]);
  useEffect(() => {
    if (show && run.done) markSeen();
  }, [show, run.done, markSeen]);
  if (!show || !view) return null;
  const note = gain?.unsaved ? 'O servidor não conseguiu gravar esta partida: a patente ficou como estava.' : gain?.skip ? SKIP[gain.skip] : null;
  return (
    <section className="rk-result" aria-label="Patente">
      <span key={run.promoted} className={`rk-stage-sm ${run.promoted > 0 ? 'rk-forge' : ''}`}>
        <img src={rankImage(run.rank)} alt="" width={104} height={104} draggable={false} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            <div className={`rk-plaque-kicker ${run.promoted > 0 ? 'is-new' : ''}`}>{run.promoted > 0 ? 'Nova patente' : 'Patente'}</div>
            <RankName rank={run.rank} className="block truncate font-display text-2xl leading-tight font-bold tracking-wide text-ink-100 uppercase" />
          </div>
          {gain && gain.exp > 0 && (
            <span className="nc-num shrink-0 text-lg text-brass-400" title="Experiência ganha nesta partida">
              +{gain.exp}
            </span>
          )}
        </div>
        <RankBar share={run.share} jump={run.jump} className="mt-1.5" />
        <div className="mt-2 min-h-5 text-xs text-ink-300">
          {note ??
            gain?.parts.map((p, i) => (
              <span key={p.k}>
                {i > 0 && <span className="text-ink-500"> · </span>}
                <span>{p.k === 'win' && gain.odds ? ODDS[gain.odds] : PART[p.k]}</span> <span className="nc-num text-ink-100">{p.exp > 0 ? `+${p.exp}` : p.exp}</span>
              </span>
            ))}
        </div>
        {gain && !note && view.rest === 'rest' && <p className="mt-1 text-xs text-ink-400">A experiência de hoje está completa. Boa hora para um descanso.</p>}
      </div>
    </section>
  );
}
