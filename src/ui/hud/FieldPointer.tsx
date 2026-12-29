import { ChevronDown } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { GameRuntime } from '../../game/GameRuntime.ts';

/** Folga das bordas (px); em cima (em pé) e embaixo valem também os painéis abertos, para a seta não ficar atrás deles. */
const PAD = { top: 84, side: 46, bottom: 70 };

function clearance(): { top: number; bottom: number } {
  const h = window.innerHeight;
  const card = window.innerWidth < 640 ? document.querySelector('.op-card')?.getBoundingClientRect() : null;
  const panel = document.querySelector('[data-tour="command-panel"]')?.getBoundingClientRect();
  return { top: Math.max(PAD.top, card ? card.bottom + 40 : 0), bottom: Math.max(PAD.bottom, panel && panel.height > 0 ? h - panel.top + 26 : 0) };
}

/**
 * Seta sobre um ponto do mapa (29/12); com ele fora da tela, ela encosta na borda e aponta para lá. Anda por `transform`, sem refazer a tela.
 */
export function FieldPointer({ runtime, at, label }: { runtime: GameRuntime; at: { x: number; y: number }; label: string }) {
  const root = useRef<HTMLDivElement>(null);
  const to = useRef(at);
  useEffect(() => {
    to.current = at;
  }, [at]);
  useEffect(() => {
    let raf = 0;
    let pad = clearance();
    const measure = window.setInterval(() => (pad = clearance()), 250);
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const el = root.current;
      if (!el) return;
      const p = runtime.fieldPoint(to.current.x, to.current.y);
      const w = window.innerWidth;
      const h = window.innerHeight;
      const x = Math.min(w - PAD.side, Math.max(PAD.side, p.x));
      const y = Math.min(h - pad.bottom, Math.max(pad.top, p.y - 26));
      const off = Math.hypot(p.x - x, p.y - 26 - y) > 2;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.setProperty('--turn', off ? `${(Math.atan2(p.y - y, p.x - x) * 180) / Math.PI - 90}deg` : '0deg');
      el.toggleAttribute('data-off', off);
      // perto da borda direita o letreiro vai para o outro lado
      el.toggleAttribute('data-left', x > w - 190);
      el.style.visibility = 'visible';
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(measure);
    };
  }, [runtime]);
  return (
    <div ref={root} className="op-pointer pointer-events-none fixed top-0 left-0 z-20" style={{ visibility: 'hidden' }} aria-hidden>
      <span className="op-pointer-arrow">
        <ChevronDown size={26} strokeWidth={3} />
      </span>
      <span className="op-pointer-label">{label}</span>
    </div>
  );
}
