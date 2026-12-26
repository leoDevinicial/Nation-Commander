import { useCallback, useEffect, useRef, type PointerEvent as Press } from 'react';
import { prefersReducedMotion } from '../../lib/graphics.ts';
import { useLangStore } from '../../i18n/index.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';
import { say } from './historia.ts';
import { TURN_LABELS } from './turnScript.ts';
import { reelStep, reelCount, type Reel } from './skipReel.ts';

const isKey = (e: KeyboardEvent): boolean => e.code === 'Escape' || e.code === 'Space';

/**
 * "Pular" do filme da virada (26/12): um pedaço de película. Segurar (mouse, dedo, Esc ou Espaço) faz o filme correr e a
 * contagem 3-2-1 dos rolos antigos girar; soltar antes do fim rebobina. Enter e leitores de tela pulam direto, para quem
 * não consegue segurar. O desenho anda por variáveis do CSS, sem refazer a tela a cada quadro.
 */
export function EpochSkip({ onSkip }: { onSkip: () => void }) {
  const lang = useLangStore((s) => s.lang);
  const root = useRef<HTMLButtonElement>(null);
  const count = useRef<HTMLElement>(null);
  const reel = useRef<Reel>({ held: 0, run: 0 });
  const down = useRef(false);
  const over = useRef(false);
  const raf = useRef(0);
  const act = useRef(onSkip);
  useEffect(() => {
    act.current = onSkip;
  }, [onSkip]);

  const roll = useCallback(() => {
    if (raf.current) return;
    const calm = useSettingsStore.getState().reducedMotion || prefersReducedMotion();
    let prev = performance.now();
    const frame = (now: number) => {
      const r = (reel.current = reelStep(reel.current, (now - prev) / 1000, down.current, over.current));
      prev = now;
      const el = root.current;
      if (!el) return;
      el.style.setProperty('--held', r.held.toFixed(4));
      if (!calm) el.style.setProperty('--run', `${r.run.toFixed(1)}px`);
      el.toggleAttribute('data-hold', r.held > 0);
      if (count.current) count.current.textContent = String(reelCount(r.held));
      if (r.held >= 1) {
        raf.current = 0;
        down.current = false;
        return act.current();
      }
      raf.current = down.current || r.held > 0 || (over.current && !calm) ? requestAnimationFrame(frame) : 0;
    };
    raf.current = requestAnimationFrame(frame);
  }, []);

  const press = useCallback(() => {
    down.current = true;
    roll();
  }, [roll]);
  const release = useCallback(() => {
    down.current = false;
  }, []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (!isKey(e)) return;
      e.preventDefault();
      if (!e.repeat) press();
    };
    const onUp = (e: KeyboardEvent) => {
      if (!isKey(e)) return;
      // sem isto, soltar o Espaço com o botão em foco viraria um clique
      e.preventDefault();
      release();
    };
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
      window.removeEventListener('blur', release);
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [press, release]);

  return (
    <button
      ref={root}
      type="button"
      className="ep-skip"
      aria-keyshortcuts="Escape Space"
      onPointerDown={(e: Press<HTMLButtonElement>) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        press();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'mouse') return;
        over.current = true;
        roll();
      }}
      onPointerLeave={() => {
        over.current = false;
      }}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail === 0) onSkip();
      }}
    >
      <span className="ep-skip-leader" aria-hidden>
        <svg viewBox="0 0 24 24">
          <path d="M4 5l7.5 7L4 19zM11.5 5l7.5 7-7.5 7zM19 5h2v14h-2z" />
        </svg>
        <b ref={count}>3</b>
      </span>
      <span className="ep-skip-text">
        <b>{say(TURN_LABELS.skip, lang)}</b>
        <i>{say(TURN_LABELS.hold, lang)}</i>
      </span>
    </button>
  );
}
