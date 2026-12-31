import type { CSSProperties, PointerEventHandler, ReactNode } from 'react';

/**
 * Painel do jogo (31/12, `docs/IDENTIDADE_CAMPANHA.md`): chapa de equipamento, fosca e opaca. Na Grande Guerra a pele de `epoch.css` a
 * troca por bronze ou aço.
 */
export function Frame({
  children,
  className = '',
  innerClassName = '',
  style,
  onPointerDown,
  tour,
}: {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  style?: CSSProperties;
  onPointerDown?: PointerEventHandler<HTMLDivElement>;
  /** Âncora do destaque do tutorial (`data-tour`). */
  tour?: string;
}) {
  return (
    <div className={`nc-frame ${className}`} style={style} onPointerDown={onPointerDown} data-tour={tour}>
      <div className={`nc-frame-in ${innerClassName}`}>{children}</div>
    </div>
  );
}
