import { useMemo } from 'react';
import { EUROPE_LAND, EUROPE_RANGES, EUROPE_SITES } from '../../../shared/data/europeShape.ts';
import { EUROPE_SITE_NAME, europeStarts } from '../../../shared/sim/europeMap.ts';

const path = (r: readonly number[], close = true) => {
  let d = '';
  for (let i = 0; i < r.length; i += 2) d += `${i ? 'L' : 'M'}${r[i]} ${r[i + 1]}`;
  return close ? d + 'Z' : d;
};
const LAND = EUROPE_LAND.map((rings) => rings.map((r) => path(r)).join('')).join('');
const RANGES = EUROPE_RANGES.map((r) => ({ d: path(r.line, false), w: r.w * 1.5 }));

/** Prévia do mapa Europa na sala: a costa e a região onde cada nação começa, na cor dela. */
export function EuropePreview({ players }: { players: readonly { countryId: string; name: string; color: string }[] }) {
  const key = players.map((p) => p.countryId).join();
  const sites = useMemo(() => europeStarts(key.split(',')), [key]);
  return (
    <svg viewBox="0 0 1000 1000" className="mx-auto block aspect-square w-full max-w-[22rem] border border-ink-700 bg-[#1b3442]" role="img" aria-label="Prévia do mapa Europa">
      <path d={LAND} fill="#6f7350" stroke="#c9b98a" strokeWidth={3} fillRule="evenodd" />
      {RANGES.map((r, i) => (
        <path key={i} d={r.d} fill="none" stroke="#8d8676" strokeWidth={r.w} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {players.map((p, i) => {
        const [x, y] = EUROPE_SITES[sites[i]!];
        return (
          <g key={i}>
            <title>{EUROPE_SITE_NAME[sites[i]!]}</title>
            <circle cx={x} cy={y} r={31} fill={p.color} stroke="#0b0d0e" strokeWidth={6} />
            <circle cx={x} cy={y} r={36} fill="none" stroke="#f1e6c8" strokeWidth={4} />
          </g>
        );
      })}
    </svg>
  );
}
