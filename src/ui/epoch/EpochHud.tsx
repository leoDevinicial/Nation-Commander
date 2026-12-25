import type { ReactNode } from 'react';
import { countryCode, countryName } from '../../../shared/data/countries.ts';
import { greatWarNation, greatWarOf } from '../../../shared/data/greatWar.ts';
import { factionInfo } from '../../game/factions.ts';
import { formatPct } from '../../lib/format.ts';
import { EPOCH_LABEL, useEpoch } from './epoch.ts';
import { EpochIcon, type EpochIconName } from './EpochIcon.tsx';

/** Ícone de época quando ela está ligada; senão, o ícone de sempre (os filhos). */
export function EpochOr({ name, size = 18, color, children }: { name: EpochIconName; size?: number; color?: string; children: ReactNode }) {
  return useEpoch() ? <EpochIcon name={name} size={size} color={color} /> : <>{children}</>;
}

const polar = (cx: number, cy: number, r: number, a: number): string => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
/** 0..100 no arco do mostrador (de 200° a 340°: aberto embaixo, como um manômetro). */
const angle = (v: number): number => ((200 + (Math.max(0, Math.min(100, v)) / 100) * 140) * Math.PI) / 180;

/** Aprovação do governo num mostrador de agulha; a faixa vermelha é a crise (abaixo de 35%). */
function EpochGauge({ value }: { value: number }) {
  const cx = 23;
  const cy = 27;
  const arc = (a: number, b: number, r: number) => `M${polar(cx, cy, r, angle(a))}A${r} ${r} 0 0 1 ${polar(cx, cy, r, angle(b))}`;
  const deg = (angle(value) * 180) / Math.PI;
  return (
    <svg className="ep-gauge" width="46" height="30" viewBox="0 0 46 30" aria-hidden>
      <path d={arc(0, 34, 20)} stroke="#a5422f" strokeWidth="3.4" fill="none" />
      <path d={arc(35.500, 100, 20)} stroke="var(--color-ink-400)" strokeOpacity=".55" strokeWidth="1.200" fill="none" />
      <path d={[0, 25, 50, 75, 100].map((v) => `M${polar(cx, cy, 21.600, angle(v))}L${polar(cx, cy, 17.200, angle(v))}`).join('')} stroke="var(--color-ink-200)" strokeWidth="1.200" />
      <g style={{ transform: `rotate(${deg}deg)`, transformOrigin: `${cx}px ${cy}px`, transition: 'transform .7s cubic-bezier(.3,1.500,.5,1)' }}>
        <path d={`M${cx - 5} ${cy - 1.300}L${cx + 18.500} ${cy - 0.300}v.6L${cx - 5} ${cy + 1.300}z`} fill="var(--ep-lit)" />
      </g>
      <circle cx={cx} cy={cy} r="2.900" fill="#17120d" stroke="var(--ep-metal)" strokeWidth="1.200" />
    </svg>
  );
}

/** Placa da nação: sigla na cor dela (sem bandeira na barra), a era por extenso e o mostrador da aprovação. */
export function EpochPlate({ epoch, slot, countryId, approval, advance }: { epoch: 1 | 2; slot: number; countryId: string; approval?: number; advance?: { to: number; progress: number } }) {
  const info = factionInfo(slot);
  const name = (greatWarOf(countryId)?.epoch === epoch ? greatWarOf(countryId)!.stage.name : greatWarNation(countryId)?.stages[epoch - 1]?.name) ?? countryName(countryId);
  return (
    <>
      <span className="ep-tag" style={{ backgroundColor: info.hex, color: info.ink, textShadow: info.ink === '#ffffff' ? '0 1px 1px rgb(0 0 0 / .55)' : 'none' }} title={name} translate="no">
        {countryCode(countryId)}
      </span>
      <div className="min-w-0" title={EPOCH_LABEL[epoch]}>
        <div className="nc-title max-w-[11rem] truncate text-[15px] leading-none">
          {name}
        </div>
        <div className="ep-era mt-[5px]">
          {EPOCH_LABEL[epoch]}
          {advance && <span className="nc-num"> · {Math.round(advance.progress * 100)}%</span>}
        </div>
      </div>
      {approval !== undefined && (
        <div className="flex items-center gap-1" title="Aprovação do governo (abaixo de 35% é crise; ver o painel da Nação)">
          <EpochGauge value={approval} />
          <span className={`nc-num text-sm leading-none font-bold ${approval < 35 ? 'text-red-300' : 'text-ink-100'}`}>{formatPct(approval, 0)}</span>
        </div>
      )}
    </>
  );
}
