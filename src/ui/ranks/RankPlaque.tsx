import { rankProgress, RANKS } from '../../../shared/rank.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { useRankStore } from '../../state/useRankStore.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { rankImage } from './lore.ts';
import { RankBar } from './RankBar.tsx';
import { RankName } from './RankName.tsx';

/**
 * Placa da patente no menu, ao lado do Multijogador: é lá que ela se ganha, o olho já passa ali e no celular o polegar
 * alcança. Mostra, não chama: sem contador, sem bolinha de aviso e sem "falta pouco".
 */
export function RankPlaque() {
  const show = useSettingsStore((s) => s.showRank);
  const account = useAppStore((s) => s.authUserId !== null);
  const view = useRankStore((s) => s.view);
  const seen = useRankStore((s) => s.seen);
  if (!show) return null;
  const p = account && view ? rankProgress(view.exp) : null;
  const fresh = p !== null && p.rank.index > seen;
  return (
    <button className={`rk-plaque ${fresh ? 'is-fresh' : ''}`} title="Sua patente, como se sobe e as 26 insígnias" onClick={() => useAppStore.getState().setScreen('ranks')}>
      <span className="rk-plaque-img">
        <img src={rankImage(p?.rank ?? RANKS[0]!, true)} alt="" width={64} height={64} className={p ? '' : 'opacity-45 grayscale'} draggable={false} />
      </span>
      <span className="min-w-0 text-left">
        <span className="rk-plaque-kicker">{fresh ? 'Nova patente' : p ? 'Patente' : 'As 26 insígnias'}</span>
        {p ? <RankName rank={p.rank} className="rk-plaque-name" /> : <span className="rk-plaque-name">Patentes</span>}
        {p && <RankBar share={p.share} className="mt-1" />}
      </span>
    </button>
  );
}
