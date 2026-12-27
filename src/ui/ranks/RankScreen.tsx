import { Coffee, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { rankProgress, RANKS, TOP_RANK, type RankDef, type RankEntry } from '../../../shared/rank.ts';
import { useLangStore } from '../../i18n/index.ts';
import { gameClient } from '../../net/client.ts';
import { isLocal } from '../../net/localMode.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { useRankStore } from '../../state/useRankStore.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { Shell } from '../components/Shell.tsx';
import { RANK_LORE, rankImage, rankTitle, REST, RESULT, RULES, SKIP } from './lore.ts';
import { RankBar } from './RankBar.tsx';
import { RankName } from './RankName.tsx';

/** As 26 em 13 famílias, para a escada. */
const FAMILIES = [...new Set(RANKS.map((r) => r.id))].map((id) => RANKS.filter((r) => r.id === id));

/** Tela da patente: a insígnia do jogador, o caminho até a próxima, as 26 patentes, as partidas recentes e as regras. */
export function RankScreen() {
  const setScreen = useAppStore((s) => s.setScreen);
  const account = useAppStore((s) => s.authUserId !== null);
  const online = useAppStore((s) => s.connStatus === 'connected');
  const view = useRankStore((s) => s.view);
  const serverHas = useRankStore((s) => s.serverHas);
  const showRank = useSettingsStore((s) => s.showRank);
  const mine = account && view ? rankProgress(view.exp) : null;
  const [picked, setPicked] = useState<number | null>(null);
  // comemora uma vez a patente que ainda não foi vista (a que saiu com a partida já fechada, ou a das partidas antigas)
  const [fresh] = useState(() => mine !== null && mine.rank.index > useRankStore.getState().seen);
  useEffect(() => {
    if (online && serverHas && !isLocal()) gameClient.send({ t: 'rank' });
  }, [online, serverHas]);
  const exp = view?.exp;
  useEffect(() => useRankStore.getState().markSeen(), [exp]);

  const rank = RANKS[picked ?? mine?.rank.index ?? 0]!;
  const own = mine !== null && rank.index === mine.rank.index;
  const lore = RANK_LORE[rank.id]!;
  return (
    <Shell title="Patente" back={() => setScreen('menu')} wide="xl">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,390px)_minmax(0,1fr)] lg:gap-8">
        <section aria-label="Insígnia">
          <div className="rk-stage">
            <span key={rank.index} className={fresh && own && picked === null ? 'rk-forge' : 'rk-in'}>
              <img src={rankImage(rank)} alt={rankTitle(rank)} width={320} height={320} draggable={false} className={mine && rank.index > mine.rank.index ? 'rk-ahead' : ''} />
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-3">
            <span className="nc-kicker">
              {own ? (fresh && picked === null ? 'Nova patente' : 'Sua patente') : mine && rank.index < mine.rank.index ? 'Já alcançada' : mine ? 'Mais adiante' : 'As patentes'}
            </span>
            <span className="nc-num text-xs text-ink-400">
              {rank.index + 1}/{RANKS.length}
            </span>
          </div>
          <h2 className="font-display text-4xl leading-none font-bold tracking-wide text-ink-100 uppercase">
            <RankName rank={rank} />
          </h2>
          <p className="mt-2 text-[15px] text-[#d7c69a]">{lore.line}</p>
          {own && mine && (
            <>
              <RankBar share={mine.share} className="rk-bar-lg mt-4" />
              {mine.next ? (
                <button className="mt-2 flex items-center gap-2 text-xs text-ink-400 hover:text-ink-100" onClick={() => setPicked(mine.next!.index)}>
                  <img src={rankImage(mine.next, true)} alt="" width={28} height={28} className="opacity-70" draggable={false} />
                  <span>A seguir:</span> <RankName rank={mine.next} className="font-semibold text-ink-200" />
                </button>
              ) : (
                <p className="mt-2 text-xs text-ink-400">O fim da estrada. Daqui em diante, é só jogar.</p>
              )}
              <p className="mt-3 flex items-start gap-2 border-t border-ink-700 pt-3 text-[13px] text-ink-200">
                {view!.rest === 'rest' ? (
                  <Coffee size={15} className="mt-0.5 shrink-0 text-brass-400" aria-hidden />
                ) : (
                  <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brass-400" aria-hidden />
                )}
                <span>{REST[view!.rest]}</span>
              </p>
            </>
          )}
          {!own && (
            <dl className="mt-3 space-y-0.5 border-t border-ink-700 pt-3 text-[13px] text-ink-300">
              <Fact k="Metal" v={lore.metal} />
              <Fact k="Do jogo" v={lore.from} />
              {lore.grade && <Fact k="Muda no grau" v={lore.grade} />}
            </dl>
          )}
          {picked !== null && mine && !own && (
            <button className="btn mt-3" onClick={() => setPicked(null)}>
              Voltar à minha
            </button>
          )}
          {!mine && (
            <p className="mt-3 text-[13px] text-ink-300">
              {account ? 'A sua patente aparece aqui assim que o servidor responder.' : 'Com uma conta, as suas partidas online passam a contar para a patente.'}
            </p>
          )}
        </section>

        <div className="min-w-0 space-y-5">
          <section aria-label="As 26 patentes">
            <h3 className="label mb-2">As 26 patentes</h3>
            <div className="rk-ladder">
              {FAMILIES.map((f) => (
                <div key={f[0]!.id} className="rk-family">
                  <div className="flex justify-center">
                    {f.map((r) => (
                      <LadderStep
                        key={r.index}
                        rank={r}
                        mine={mine?.rank.index ?? null}
                        picked={rank.index === r.index}
                        onPick={() => setPicked(r.index === mine?.rank.index ? null : r.index)}
                      />
                    ))}
                  </div>
                  <div
                    className={`truncate text-center text-[11px] font-semibold tracking-wide ${mine && f.some((r) => r.index === mine.rank.index) ? 'text-brass-400' : 'text-ink-300'}`}
                  >
                    {f[0]!.name}
                  </div>
                </div>
              ))}
            </div>
          </section>
          <div className="grid gap-5 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <section aria-label="Como se sobe">
              <h3 className="label mb-2">Como se sobe</h3>
              <ul className="space-y-1.5 text-[13px] leading-snug text-ink-200">
                {RULES.map((r) => (
                  <li key={r} className="flex gap-2">
                    <span className="mt-[7px] h-1 w-2 shrink-0 bg-brass-400" aria-hidden />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label="Últimas partidas">
              <h3 className="label mb-2">Últimas partidas entre jogadores</h3>
              {mine && view!.recent.length > 0 ? (
                <ul className="divide-y divide-ink-800 border-y border-ink-800">
                  {view!.recent.map((e) => (
                    <Recent key={e.at} e={e} />
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-ink-400">Nenhuma ainda. As de antes das patentes também contam.</p>
              )}
              <button
                className="mt-4 flex items-start gap-2 text-left text-xs text-ink-400 hover:text-ink-100"
                onClick={() => useSettingsStore.getState().update({ showRank: !showRank })}
                aria-pressed={!showRank}
              >
                {showRank ? <EyeOff size={14} className="mt-px shrink-0" aria-hidden /> : <Eye size={14} className="mt-px shrink-0" aria-hidden />}
                <span>
                  {showRank
                    ? 'Jogar sem ver patentes: elas somem do menu, das salas e do fim da partida. A experiência continua contando.'
                    : 'As patentes estão escondidas no jogo. Mostrar de novo.'}
                </span>
              </button>
            </section>
          </div>
        </div>
      </div>
    </Shell>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-2">
      <dt className="shrink-0 text-brass-400">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function LadderStep({ rank, mine, picked, onPick }: { rank: RankDef; mine: number | null; picked: boolean; onPick: () => void }) {
  const ahead = mine !== null && rank.index > mine;
  return (
    <button
      className={`rk-step ${picked ? 'is-on' : ''} ${rank.index === mine ? 'is-mine' : ''}`}
      onClick={onPick}
      title={rankTitle(rank)}
      aria-label={rankTitle(rank)}
      aria-pressed={picked}
    >
      <img
        src={rankImage(rank, true)}
        alt=""
        width={rank.index === TOP_RANK ? 72 : 60}
        height={rank.index === TOP_RANK ? 72 : 60}
        loading="lazy"
        draggable={false}
        className={ahead ? 'rk-ahead' : ''}
      />
    </button>
  );
}

function Recent({ e }: { e: RankEntry }) {
  const lang = useLangStore((s) => s.lang);
  const day = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : lang, {
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(e.at));
  return (
    <li className="flex items-center gap-2 py-1.5 text-[13px]">
      <span className="nc-num w-11 shrink-0 text-xs text-ink-400" translate="no">
        {day}
      </span>
      <span className="min-w-0 flex-1 truncate text-ink-200">{RESULT[e.result]}</span>
      {e.tournament && <span className="text-[11px] text-brass-400">Torneio</span>}
      {e.exp > 0 ? (
        <span className="nc-num text-brass-400">+{e.exp}</span>
      ) : (
        <span className="text-[11px] text-ink-400" title={e.skip && SKIP[e.skip]}>
          não contou
        </span>
      )}
    </li>
  );
}
