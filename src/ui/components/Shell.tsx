import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { FullscreenButton } from './FullscreenButton.tsx';

/** Moldura das telas fora da partida, sobre o globo de fundo (ver GlobeBackdrop). */
export function Shell({
  title,
  children,
  back,
  wide,
  align = 'center',
  enter = false,
}: {
  title?: string;
  children: ReactNode;
  back?: () => void;
  wide?: boolean | 'xl';
  /** 'start': painel à esquerda em telas largas, deixando o globo à vista. */
  align?: 'center' | 'start';
  /** Entrada animada do painel (usada pelo manual, para não ser um corte seco após o login). */
  enter?: boolean;
}) {
  return (
    <div
      className={`relative z-10 flex h-full w-full items-start justify-center overflow-auto px-3 pt-4 pb-16 sm:items-center sm:p-6 ${
        align === 'start' ? 'hero:justify-start hero:pl-[5vw] xl:pl-[7vw]' : ''
      }`}
    >
      <div className={`panel relative my-auto w-full ${wide === 'xl' ? 'max-w-6xl' : wide ? 'max-w-4xl' : 'max-w-lg'} p-4 sm:p-6 ${enter ? 'shell-enter' : ''}`}>
        {(title || back) && (
          <div className="mb-5 flex items-end justify-between gap-4 border-b border-black pb-3 shadow-[0_1px_0_rgb(255_250_230/0.08)]">
            {title && (
              <h1 className="nc-title min-w-0 truncate text-2xl leading-none text-ink-100">{title}</h1>
            )}
            {back && (
              <button className="btn shrink-0" onClick={back}>
                <ArrowLeft size={15} aria-hidden /> Voltar
              </button>
            )}
          </div>
        )}
        {children}
      </div>
      <FullscreenButton variant="floating" />
    </div>
  );
}
