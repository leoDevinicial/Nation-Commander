import { countryCode, countryName } from '../../../shared/data/countries.ts';
import { nationColor, type NationColorId } from '../../../shared/colors.ts';
import { factionInfo } from '../../game/factions.ts';
import type { CSSProperties } from 'react';

const CHAMFER = 'polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px)';

/** Estilo da insígnia na cor da vaga: sigla escura nas cores claras e contorno nas de pouco contraste (2.4.0). */
export function nationBadgeStyle(slot: number): CSSProperties {
  const info = factionInfo(slot);
  return {
    background: info.hex,
    color: info.ink,
    clipPath: CHAMFER,
    textShadow: info.ink === '#ffffff' ? '0 1px 2px rgb(0 0 0 / 0.5)' : 'none',
    ...(info.lowContrast ? { boxShadow: `inset 0 0 0 1.5px ${info.outline}` } : {}),
  };
}

/**
 * Insígnia da nação (Sala de Situação): sigla do país num distintivo chanfrado na cor da nação (`colorId`, a do lobby;
 * sem ela, a da vaga na partida). A sigla escurece nas cores claras, e as de pouco contraste ganham contorno.
 */
export function NationBadge({ slot, countryId, size = 'md', colorId }: { slot: number; countryId: string; size?: 'sm' | 'md'; colorId?: NationColorId }) {
  const info = colorId ? nationColor(colorId) : factionInfo(slot);
  const color = info.hex;
  const light = info.ink !== '#ffffff';
  return (
    <span
      className={`nc-num grid shrink-0 place-items-center font-bold ${size === 'sm' ? 'h-6 w-9 text-[10px]' : 'h-8 w-12 text-xs'}`}
      style={{
        background: color,
        color: info.ink,
        boxShadow: info.lowContrast ? `inset 0 0 0 1.5px ${info.outline}` : `0 0 10px ${color}55`,
        clipPath: 'polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px)',
        textShadow: light ? 'none' : '0 1px 2px rgb(0 0 0 / 0.5)',
      }}
      title={countryName(countryId)}
      translate="no"
    >
      {countryCode(countryId)}
    </span>
  );
}
