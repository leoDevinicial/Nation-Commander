import type { ReactNode } from 'react';
import { RANKS } from '../../../shared/rank.ts';
import { t } from '../../i18n/index.ts';
import { rankTitle } from './lore.ts';

const IRON = '#8a8f98';
const STEEL = '#b9c4cf';
const SILVER = '#e6ecf2';
const BRONZE = '#c4813f';
const BRASS = '#d8a646';
const GOLD = '#f2c964';
const DARK = '#131921';

const spikes = (n: number, r1: number, r2: number, half: number): string =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const p = (r: number, t: number) => `${(16 + Math.cos(t) * r).toFixed(1)} ${(15 + Math.sin(t) * r).toFixed(1)}`;
    return `M${p(r1, a - half)}L${p(r2, a)}L${p(r1, a + half)}Z`;
  }).join('');

/** Uma figura por patente: a silhueta da insígnia em poucas formas chapadas, para ler com 20 px ao lado do nome. */
const GLYPH: Record<string, ReactNode> = {
  sentinela: (
    <>
      <path d="M9 1h14l5 5v18l-5 5H9l-5-5V6z" fill={IRON} />
      <path d="M10 10l6-5 6 5v5h-2l2 11h-3l-1.5-7h-3L13 26h-3l2-11h-2z" fill={DARK} />
      <path d="M13 11h6v2.5h-6z" fill={GOLD} />
    </>
  ),
  guardiao: (
    <>
      <path d="M16 1c4 2 8 3 12 3v10c0 8-5 13-12 16C9 27 4 22 4 14V4c4 0 8-1 12-3z" fill={STEEL} />
      <path d="M8.5 9.5l3-3L16 11l4.5-4.5 3 3L19 14l4.5 4.5-3 3L16 17l-4.5 4.5-3-3L13 14z" fill={DARK} />
    </>
  ),
  veterano: (
    <>
      <circle cx="16" cy="15" r="13" fill="none" stroke={STEEL} strokeWidth="3" strokeDasharray="3.2 1.34" />
      <path d="M10 12h6l1-2.5h3.5L22 12h6.5v2H22v2h3l1 2-2 4H8l-2-4 1-2h3z" fill={SILVER} />
      <path d="M9 18.5h14l-1 2H10z" fill={DARK} />
    </>
  ),
  baluarte: (
    <>
      <path d="M8 13l4-8 3 4 3-8 4 8 2-2 2 6z" fill={SILVER} />
      <path d="M5 13h22l3 16H2z" fill={STEEL} />
      <path d="M16 16l5 5-5 5-5-5z" fill={DARK} />
      <path d="M13 20.2h6v1.6h-6z" fill={GOLD} />
    </>
  ),
  capitao: (
    <>
      <path d="M16 0l3 10h9l-3 12-9 7-9-7L4 10h9z" fill={STEEL} />
      <path d="M8 12l8 5 8-5v4l-8 5-8-5z" fill={GOLD} />
      <path d="M9.5 19l6.5 4 6.5-4v3L16 26.5 9.5 22z" fill={DARK} />
    </>
  ),
  armisticio: (
    <>
      <circle cx="16" cy="18" r="10" fill={DARK} stroke={BRONZE} strokeWidth="3.4" />
      <path d="M14.5 12h3v11L16 26.5 14.5 23zM12 11h8v2h-8z" fill={SILVER} />
      <path d="M3 4.5C7 1.5 22 1 28 3.8l2-1.3v5l-2-1.2C22 8.5 7 8 3 4.5z" fill={STEEL} />
    </>
  ),
  versalhes: (
    <>
      <path d="M15 2l-1 6 3 4-3 5 2 5-1.5 8C8 27 4 21 4 14V4c4 0 7-1 11-2z" fill={BRONZE} />
      <path d="M18 2l-1 6 3 4-3 5 2 5-1.5 8C24 27 28 21 28 14V4c-4 0-7-1-10-2z" fill={SILVER} />
      <path d="M12.5 13h8v2.2h-8z" fill={GOLD} />
    </>
  ),
  marechal: (
    <>
      <path d="M3 5l3-3 23 23-3 3zM29 5l-3-3L3 25l3 3z" fill={STEEL} />
      <path d="M2 8.5h11L16 5l3 3.5h11L20 12h-8z" fill={SILVER} />
      <path d="M10 18h12l2 7H8z" fill={DARK} stroke={SILVER} strokeWidth="1.4" />
      <path d="M15 14h2v5h-2z" fill={GOLD} />
    </>
  ),
  'uzaq-yollar': (
    <>
      <path d="M10 1h12l7 7v14l-7 7H10l-7-7V8z" fill={BRASS} />
      <circle cx="16" cy="9" r="3.6" fill={DARK} />
      <path d="M5.5 19l7-6 3.5 3 3.5-3 7 6-5.5 7.5H11z" fill={DARK} />
      <path d="M16.5 15.5c-4 3 3 4-2.5 11h4.5c2-6-2-8-.5-11z" fill={GOLD} />
    </>
  ),
  'grao-mestre': (
    <>
      <circle cx="16" cy="15" r="10" fill={DARK} stroke={BRASS} strokeWidth="2.6" />
      <path d="M16 0l2.5 12.5L31 15l-12.5 2.5L16 30l-2.5-12.5L1 15l12.5-2.5z" fill={SILVER} />
      <path d="M16 0l2.5 12.5L16 15zM31 15l-12.5 2.5L16 15zM16 30l-2.5-12.5L16 15zM1 15l12.5-2.5L16 15z" fill={BRASS} />
    </>
  ),
  vestfalia: (
    <>
      <path d="M6 5h20l2 23c-8-3-16-3-24 0z" fill={STEEL} />
      <path d="M16 13L9 25l2.5-.6zM16 13l7 12-2.5-.6zM16 13l-2 11h4zM16 13L8 9v4zM16 13l8-4v4zM16 13L12 7h3zM16 13l4-6h-3z" fill={DARK} />
      <circle cx="16" cy="13" r="2.6" fill={GOLD} />
      <path d="M3 1h2v4h3v2H5v21l-1 2-1-2V7H0V5h3zM27 1h2v4h3v2h-3v21l-1 2-1-2V7h-3V5h3z" fill={GOLD} />
    </>
  ),
  soberano: (
    <>
      <path d="M16 0l2.5 6v12h-5V6zM8 5l2 5v9H6v-9zM24 5l2 5v9h-4v-9zM2.5 10L4 14v6H1v-6zM29.5 10l1.5 4v6h-3v-6z" fill={SILVER} />
      <path d="M1 17l5 3 4-4 6 4 6-4 4 4 5-3-2 11c-9 2.5-17 2.5-26 0z" fill={GOLD} />
      <path d="M13 22h6v3h-6zM6 21.5h3v2.5H6zM23 21.5h3v2.5h-3z" fill={DARK} />
    </>
  ),
  'nations-commander': (
    <>
      <path d={spikes(12, 11, 16, 0.17)} fill={GOLD} />
      <circle cx="16" cy="15" r="10.5" fill={DARK} stroke={GOLD} strokeWidth="2" />
      <path d="M9 11l4-3 4 1-1 4-4 1-1 3-2-2zM18 14l5-3 1.5 4-3 6-3-2zM12 19l3-1 1 3-2 2z" fill={BRASS} />
    </>
  ),
};

/**
 * Patente em miniatura (salas e lobby), com os graus em frisos embaixo. Abaixo de uns 40 px a insígnia de verdade vira um
 * borrão; esta foi desenhada para esse tamanho.
 */
export function RankIcon({ index, size = 20 }: { index: number; size?: number }) {
  const r = RANKS[index];
  if (!r) return null;
  const pip = 7;
  const title = `${t('Patente')}: ${rankTitle(r)}`;
  const x0 = 16 - (r.grade * pip + (r.grade - 1) * 2) / 2;
  return (
    <svg width={size} height={(size * 36) / 32} viewBox="0 0 32 36" className="inline-block shrink-0 align-middle" role="img" aria-label={title}>
      <title>{title}</title>
      {GLYPH[r.id]}
      {Array.from({ length: r.grade }, (_, i) => (
        <rect key={i} x={x0 + i * (pip + 2)} y="32.5" width={pip} height="3" fill={GOLD} />
      ))}
    </svg>
  );
}
