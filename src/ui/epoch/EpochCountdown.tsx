import { useEffect, useState } from 'react';
import { Bell, Hourglass } from 'lucide-react';
import { EPOCH_CLOCK } from '../../../shared/sim/epochClock.ts';
import { TICK_RATE } from '../../../shared/sim/config.ts';
import { audio } from '../../game/audio/AudioService.ts';
import { useLangStore } from '../../i18n/index.ts';
import { useHudStore } from '../../state/useHudStore.ts';
import { prefersReducedMotion } from '../../lib/graphics.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { prepareFilm } from './cinema.ts';
import { say } from './historia.ts';
import { CLOCK_LABELS } from './turnScript.ts';

/** Por quanto tempo de partida a explicação fica aberta embaixo da contagem. */
const EXPLAIN_TICKS = 22 * TICK_RATE;
/** Fim do silêncio: as faixas de cinema fecham e a tela escurece até o filme. */
const DIM_TICKS = 4.5 * TICK_RATE;
/** Onze badaladas às onze horas, dentro do cessar-fogo. */
const TOLL_MS = 1350;
const TOLLS = 11;

const clock = (ticks: number): string => {
  const s = Math.max(0, Math.ceil(ticks / TICK_RATE));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

type Phase = 'far' | 'notice' | 'cease' | 'mobilize' | 'war';

export const phaseOf = (epoch: 1 | 2, tick: number, truceUntil: number | null): Phase =>
  epoch === 2
    ? truceUntil !== null && tick < truceUntil
      ? 'mobilize'
      : 'war'
    : tick >= EPOCH_CLOCK.armisticeTick
      ? 'cease'
      : tick >= EPOCH_CLOCK.noticeTick
        ? 'notice'
        : 'far';

/**
 * A passagem de 1914 para 1939 dentro da partida (25/12): a contagem do armistício ao lado do relógio, o cessar-fogo com
 * onze badaladas e a tela que escurece até o filme; na volta, quanto falta para a guerra recomeçar. Sai tudo do tick e da
 * trégua do snapshot, então quem reconecta no meio vê a mesma coisa.
 */
export default function EpochCountdown({ epoch, quiet, turning }: { epoch: 1 | 2; quiet: boolean; turning: boolean }) {
  const lang = useLangStore((s) => s.lang);
  const tick = useHudStore((s) => s.tick);
  const truceUntil = useHudStore((s) => s.truceUntil);
  const phase = tick > 0 ? phaseOf(epoch, tick, truceUntil) : 'far';
  const [seen, setSeen] = useState(phase);
  // a volta da guerra só é anunciada a quem viu a trégua
  if (seen !== phase) {
    setSeen(phase);
    if (seen === 'mobilize' && phase === 'war') queueMicrotask(() => audio.announce('war_back'));
    if (seen === 'far' && phase === 'notice' && tick - EPOCH_CLOCK.noticeTick < 10 * TICK_RATE) queueMicrotask(() => audio.announce('armistice'));
    if (seen === 'mobilize' && phase === 'war') queueMicrotask(() => useHudStore.getState().pushWorldAlert({ icon: 'war', tone: 'bad', title: '1939', text: say(CLOCK_LABELS.back, lang) }));
  }

  useEffect(() => {
    if (phase === 'notice' && !useSettingsStore.getState().reducedMotion && !prefersReducedMotion()) prepareFilm();
  }, [phase]);

  useEffect(() => {
    if (phase !== 'cease') return;
    audio.hushMusic(true);
    return () => audio.hushMusic(false);
  }, [phase]);

  const tolling = phase === 'cease' && !turning;
  useEffect(() => {
    if (!tolling) return;
    // quem volta no meio ouve só as que faltam
    let left = TOLLS - Math.floor(((useHudStore.getState().tick - EPOCH_CLOCK.armisticeTick) / TICK_RATE) * (1000 / TOLL_MS));
    const toll = () => {
      if (left-- > 0 && !useHudStore.getState().paused) audio.churchBell();
    };
    const first = window.setTimeout(toll, 900);
    const id = window.setInterval(toll, TOLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [tolling]);

  if (phase === 'cease') {
    const left = (truceUntil ?? 0) - tick;
    return (
      <div className={`ep-cease ${left <= DIM_TICKS ? 'is-out' : ''}`} translate="no">
        {!quiet && !turning && (
          <div className="ep-cease-say" role="status">
            <p>{say(CLOCK_LABELS.day, lang)}</p>
            <h2>{say(CLOCK_LABELS.cease, lang)}</h2>
          </div>
        )}
      </div>
    );
  }
  if (quiet || turning || (phase !== 'notice' && phase !== 'mobilize')) return null;
  const notice = phase === 'notice';
  const left = (notice ? EPOCH_CLOCK.armisticeTick : truceUntil!) - tick;
  const explain = !notice || tick - EPOCH_CLOCK.noticeTick < EXPLAIN_TICKS;
  const why = say(notice ? CLOCK_LABELS.why : CLOCK_LABELS.truce, lang);
  const Icon = notice ? Bell : Hourglass;
  return (
    <div className={`ep-count ${left <= 60 * TICK_RATE ? 'is-near' : ''} ${notice ? '' : 'is-truce'}`} translate="no" title={why}>
      <p>
        <Icon size={15} aria-hidden /> {say(notice ? CLOCK_LABELS.armistice : CLOCK_LABELS.resume, lang)} <b className="nc-num">{clock(left)}</b>
      </p>
      {explain && <span role="status">{why}</span>}
    </div>
  );
}
