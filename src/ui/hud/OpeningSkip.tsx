import { ChevronsRight } from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';
import { reelStep } from '../epoch/skipReel.ts';

/**
 * "Pular" da abertura (29/12), da mesma família do filme da virada: segurar (mouse, dedo ou Esc) enche a faixa de latão, soltar esvazia.
 * Enter e leitores de tela pulam direto, para quem não consegue segurar.
 */
export function OpeningSkip({ onSkip, place }: { onSkip: () => void; place: 'bar' | 'top' | 'low' }) {
  const root = useRef<HTMLButtonElement>(null);
  const held = useRef(0);
  const down = useRef(false);
  const raf = useRef(0);
  const act = useRef(onSkip);
  useEffect(() => {
    act.current = onSkip;
  }, [onSkip]);

  const roll = useCallback(() => {
    if (raf.current) return;
    let prev = performance.now();
    const frame = (now: number) => {
      held.current = reelStep({ held: held.current, run: 0 }, (now - prev) / 1000, down.current, false).held;
      prev = now;
      raf.current = 0;
      root.current?.style.setProperty('--held', held.current.toFixed(4));
      if (held.current >= 1) {
        down.current = false;
        return act.current();
      }
      if (down.current || held.current > 0) raf.current = requestAnimationFrame(frame);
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
      if (e.code === 'Escape' && !e.repeat) press();
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Escape') release();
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
      className={`op-skip pointer-events-auto is-${place}`}
      aria-keyshortcuts="Escape"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        press();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail === 0) onSkip();
      }}
      title="Segure para pular"
    >
      <span>Pular abertura</span>
      <i>Segure</i>
      <ChevronsRight size={15} aria-hidden />
    </button>
  );
}
