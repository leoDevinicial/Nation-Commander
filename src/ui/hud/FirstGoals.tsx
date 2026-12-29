/**
 * Três objetivos da primeira partida contra a IA (29/12, `docs/PRIMEIRA_PARTIDA.md`), um de cada vez: o que fazer, onde (anel no mapa) e o
 * botão certo em destaque. Só lê a partida; sem prêmio nem prazo, e o X dispensa para sempre.
 */
import { Check, Flag, LocateFixed, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { GameRuntime } from '../../game/GameRuntime.ts';
import { closeGoals, currentGoal, GOALS, isRookie, missing, noteGoal, useGoalsShown, type GoalType } from '../../lib/firstGoals.ts';
import { useHudStore } from '../../state/useHudStore.ts';
import { Frame } from '../components/Frame.tsx';
import { buildingName } from '../epoch/arsenal.ts';
import { Spotlight } from './Spotlight.tsx';

const TEXT: Record<GoalType, { title: string; why: string; tab: string }> = {
  sawmill: { title: 'Construa uma Serraria junto à floresta', why: 'A madeira paga quase todas as construções.', tab: 'tab:production' },
  farm: { title: 'Construa uma Fazenda no solo fértil', why: 'Sem comida, o país não forma cidadãos nem soldados.', tab: 'tab:production' },
  barracks: { title: 'Construa a Base Militar', why: 'É dela que saem os soldados. Fique perto da estrada, onde chega energia.', tab: 'tab:military' },
};
/** O recado final some sozinho. */
const DONE_MS = 25_000;

interface View {
  goal: GoalType | null;
  building: boolean;
  short: { label: string; have: number; need: number } | null;
}

export function FirstGoals({ runtime }: { runtime: GameRuntime }) {
  const [on, setOn] = useState(() => isRookie(true));
  const [view, setView] = useState<View | null>(null);
  const site = useRef<{ goal: GoalType; x: number; y: number } | null>(null);
  const placing = useHudStore((s) => (s.mode.kind === 'place' ? s.mode.buildingType : null));

  useEffect(() => {
    if (!on) return;
    let first = true;
    const check = () => {
      const st = runtime.goalState();
      if (!st) return;
      const goal = currentGoal(st.own);
      // partida reaberta com tudo já pronto: nada a dizer
      if (first && !goal) {
        closeGoals();
        setOn(false);
        return;
      }
      first = false;
      const building = !!goal && st.own.some((b) => b.type === goal);
      noteGoal(goal ? GOALS.indexOf(goal) + 1 : 0);
      if (!goal || building) site.current = null;
      else if (site.current?.goal !== goal || !runtime.siteOk(goal, site.current)) {
        const p = runtime.goalSite(goal);
        site.current = p ? { goal, ...p } : null;
      }
      runtime.setTutorialMarks(site.current ? [site.current] : []);
      const next: View = { goal, building, short: goal && !building && st.resources ? missing(st.resources, st.costOf(goal)) : null };
      setView((v) => (JSON.stringify(v) === JSON.stringify(next) ? v : next));
    };
    check();
    const id = window.setInterval(check, 500);
    return () => {
      window.clearInterval(id);
      noteGoal(0);
      runtime.setTutorialMarks([]);
    };
  }, [on, runtime]);

  const finished = on && view !== null && view.goal === null;
  useEffect(() => {
    if (!finished) return;
    closeGoals();
    const id = window.setTimeout(() => setOn(false), DONE_MS);
    return () => window.clearTimeout(id);
  }, [finished]);

  const shown = on && view !== null;
  useEffect(() => {
    useGoalsShown.setState({ on: shown });
    return () => useGoalsShown.setState({ on: false });
  }, [shown]);

  if (!on || !view) return null;
  const { goal, building, short } = view;
  const t = goal ? TEXT[goal] : null;
  const n = goal ? GOALS.indexOf(goal) : GOALS.length;
  const close = () => {
    closeGoals();
    setOn(false);
  };
  return (
    <>
      {goal && t && !building && !short && placing !== goal && <Spotlight anchors={[buildingName(goal), t.tab, 'build-button']} />}
      <Frame
        className="pointer-events-auto absolute top-15 left-2 z-30 w-[290px] max-w-[calc(100vw-72px)] sm:top-14 sm:left-3 [@media(max-height:520px)]:w-[250px]"
        innerClassName="space-y-1.5 p-3 [@media(max-height:520px)]:p-2"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <Flag size={14} className="shrink-0 text-brass-400" aria-hidden />
          <span className="nc-kicker flex-1">Primeiros passos</span>
          <span className="flex gap-1" role="img" aria-label={`${n} de ${GOALS.length}`}>
            {GOALS.map((g, i) => (
              <span key={g} className={`h-2.5 w-1.5 -skew-x-12 ${i < n ? 'bg-brass-400' : 'bg-white/15'}`} />
            ))}
          </span>
          <button className="nc-icon-btn -my-1" onClick={close} title="Dispensar" aria-label="Dispensar">
            <X size={14} aria-hidden />
          </button>
        </div>
        <div role="status" className="space-y-1">
          {t ? (
            <div key={goal} className="space-y-1">
              <p className="text-[15px] leading-tight font-semibold text-ink-100">{t.title}</p>
              <p className="text-[13px] leading-snug text-ink-300 [@media(max-height:520px)]:hidden">{t.why}</p>
            </div>
          ) : (
            <div key="done" className="space-y-1">
              <p className="flex items-center gap-1.5 text-[15px] leading-tight font-semibold text-signal-green">
                <Check size={15} aria-hidden /> <span>Sua base está de pé</span>
              </p>
              <p className="text-[13px] leading-snug text-ink-300">Agora, na Base Militar, aliste recrutas e treine Infantaria.</p>
            </div>
          )}
        </div>
        {building && <p className="text-[12px] text-brass-300">Obra em andamento: ela leva uns instantes.</p>}
        {short && (
          <div className="flex justify-between gap-2 text-[12px] text-signal-amber">
            <span>Juntando recursos</span>
            <span className="flex gap-1.5">
              <span>{short.label}</span>
              <span className="nc-num">
                {short.have}/{short.need}
              </span>
            </span>
          </div>
        )}
        {goal && !building && (
          <button
            className="btn min-h-9 w-full px-2 text-xs"
            onClick={() => {
              if (site.current) runtime.tutorialFocus(site.current.x, site.current.y);
            }}
          >
            <LocateFixed size={14} aria-hidden /> Mostrar onde
          </button>
        )}
      </Frame>
    </>
  );
}
