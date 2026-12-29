/**
 * Batalha Rápida (27/12, `docs/BATALHA_RAPIDA.md`): a faixa do momento (onda, contra-ataque, ataque final), a vida das
 * duas bases, o botão de selecionar as tropas e o letreiro de cada virada. Tudo o que muda na batalha é do servidor.
 */
import { Crosshair, Swords } from 'lucide-react';
import { useEffect } from 'react';
import type { GameRuntime } from '../../game/GameRuntime.ts';
import { useHudStore } from '../../state/useHudStore.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { markSkirmish, useSkirmishStore } from '../../state/useSkirmishStore.ts';
import { Frame } from '../components/Frame.tsx';
import type { SkirmishView } from '../../../shared/skirmish/script.ts';
import { audio } from '../../game/audio/AudioService.ts';
import { useLangStore } from '../../i18n/index.ts';
import { useOpeningStore } from '../../state/useOpeningStore.ts';
import { OpeningOverlay } from './OpeningOverlay.tsx';
import { phaseVoice } from './openingVoice.ts';

function BaseBar({ label, part, own }: { label: string; part: number; own?: boolean }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex justify-between text-[11px] text-ink-300">
        <span>{label}</span>
        <span className="nc-num">{Math.round(part * 100)}%</span>
      </div>
      <div className="mt-0.5 h-1 bg-white/10" aria-hidden>
        <div className={`h-full transition-[width] duration-500 ${own ? 'bg-signal-green' : 'bg-signal-red'}`} style={{ width: `${part * 100}%` }} />
      </div>
    </div>
  );
}

export function SkirmishOverlay({ runtime }: { runtime: GameRuntime }) {
  const view = useSkirmishStore((s) => s.view);
  const marks = JSON.stringify(view?.marks ?? []);
  useEffect(() => {
    runtime.setTutorialMarks(JSON.parse(marks) as { x: number; y: number }[]);
  }, [marks, runtime]);
  useEffect(() => () => runtime.setTutorialMarks([]), [runtime]);
  if (!view) return null;
  return view.opening ? <OpeningOverlay runtime={runtime} view={view.opening} /> : <Battle runtime={runtime} view={view} />;
}

function Battle({ runtime, view }: { runtime: GameRuntime; view: SkirmishView }) {
  const touch = useHudStore((s) => s.touchUi);
  const tapOrders = useSettingsStore((s) => s.tapOrders);

  useEffect(() => markSkirmish(), []);
  // a câmera só é levada ao começo; as tropas já entram selecionadas, prontas para a primeira ordem
  useEffect(() => {
    const cam = useSkirmishStore.getState().view?.camera;
    // quem vem da abertura já está no campo: a câmera fica onde a pessoa a deixou
    if (cam && !useOpeningStore.getState().on) runtime.tutorialFocus(cam.x, cam.y);
    const id = window.setTimeout(() => {
      if (!useHudStore.getState().selectedUnits.length) runtime.selectArmy();
    }, 1200);
    return () => window.clearTimeout(id);
  }, [runtime]);

  // quem veio da abertura ouve o narrador mais uma vez, no ataque final
  const phase = view.phase;
  useEffect(() => {
    if (useOpeningStore.getState().on && phase === 'finish') audio.narrate(phaseVoice(phase, useLangStore.getState().lang));
  }, [phase]);

  const attacking = view.phase !== 'hold';
  return (
    <>
      <div key={view.title} className="skirmish-title pointer-events-none absolute inset-x-0 top-[27%] z-20 max-sm:portrait:top-[41%] text-center" aria-hidden>
        <span className="font-display text-4xl font-bold tracking-[0.14em] text-ink-100 uppercase sm:text-6xl [@media(max-height:520px)]:text-3xl">{view.title}</span>
      </div>
      <Frame
        className="pointer-events-auto absolute top-15 left-2 z-30 w-[300px] max-w-[calc(100vw-72px)] sm:top-14 sm:left-3 [@media(max-height:520px)]:w-[250px]"
        innerClassName="space-y-2 p-3 [@media(max-height:520px)]:space-y-1.5 [@media(max-height:520px)]:p-2"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="nc-title text-base leading-tight">{view.title}</span>
          {attacking ? (
            <Swords size={16} className="shrink-0 text-brass-400" aria-hidden />
          ) : (
            <span className="flex shrink-0 gap-1" role="img" aria-label={`Onda ${view.wave} de ${view.waves}`}>
              {Array.from({ length: view.waves }, (_, i) => (
                <span key={i} className={`h-2.5 w-1.5 -skew-x-12 ${i < view.wave ? 'bg-brass-400' : 'bg-white/15'}`} />
              ))}
            </span>
          )}
        </div>
        <p className="text-[13px] leading-snug text-ink-200" role="status">
          {view.news ? <span className="font-semibold text-brass-300">{view.news}</span> : <span>{view.text}</span>}
        </p>
        <div className="flex gap-3">
          <BaseBar label="Sua base" part={view.health.own} own />
          {attacking && <BaseBar label="Base inimiga" part={view.health.enemy} />}
        </div>
        <button className="btn min-h-9 w-full px-2 text-xs" onClick={() => runtime.selectArmy()}>
          <Crosshair size={14} aria-hidden /> Selecionar todas as tropas
        </button>
        {!attacking && view.wave <= 1 && (
          <p className="text-[12px] leading-snug text-ink-400 [@media(max-height:520px)]:hidden">
            {touch ? <span>{tapOrders ? 'Toque no chão ou no inimigo para mandar as tropas.' : 'Segure o dedo no chão para mandar as tropas.'}</span> : <span>Botão direito no chão ou no inimigo manda as tropas.</span>}
          </p>
        )}
      </Frame>
    </>
  );
}
