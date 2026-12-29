import { useEffect, useState } from 'react';

/** Moldura de latão pulsando em volta do primeiro elemento `data-tour` da lista que estiver visível na tela. */
export function Spotlight({ anchors }: { anchors: readonly string[] }) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const key = anchors.join('|');
  useEffect(() => {
    const find = () => {
      for (const a of anchors) {
        for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(a)}"]`)) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight) return r;
        }
      }
      return null;
    };
    const tick = () =>
      setRect((prev) => {
        const r = find();
        if (!r) return null;
        return prev && prev.x === r.x && prev.y === r.y && prev.width === r.width && prev.height === r.height ? prev : r;
      });
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 300);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
    // a lista vem nova a cada passo; a chave evita refazer o laço sem mudança
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!rect) return null;
  const pad = 5;
  return (
    <div
      className="tutorial-spot pointer-events-none fixed z-[60] rounded-[4px] border-2 border-brass-400"
      style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
      aria-hidden
    />
  );
}
