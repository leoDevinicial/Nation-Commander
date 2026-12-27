import { useState } from 'react';
import type { AircraftType } from '../../../shared/sim/air.ts';
import type { UnitType } from '../../../shared/sim/config.ts';
import { useLangStore } from '../../i18n/index.ts';
import { useChronicleStore } from '../../state/useChronicleStore.ts';
import { isGreatWarMatch } from '../epoch/arsenal.ts';
import { say } from '../epoch/quad.ts';
import { factDate } from './date.ts';
import { featText, label, LABELS, legendName } from './headlines.ts';
import { realAircraft, realRecord, type RealRecord } from './records.ts';

/** Nome próprio da tropa (ou esquadrilha) com história; sem ela, os filhos. */
export function LegendName({ id, children }: { id: number; children: React.ReactNode }) {
  const l = useChronicleStore((s) => s.legends.get(id));
  const lang = useLangStore((s) => s.lang);
  if (!l) return <>{children}</>;
  return (
    <>
      <span className="text-brass-400" translate="no">
        {legendName(l, lang)}
      </span>
      {children && <span className="font-normal text-ink-200">{children}</span>}
    </>
  );
}

/** O que a tropa fez nesta partida. */
export function LegendFeats({ id }: { id: number }) {
  const l = useChronicleStore((s) => s.legends.get(id));
  const lang = useLangStore((s) => s.lang);
  if (!l) return null;
  return (
    <div className="mt-1.5 border-l-2 border-brass-400 pl-2 text-xs leading-snug" translate="no">
      <div className="text-ink-400">
        {label(LABELS.since, lang, { d: factDate(l.born, l.e, lang) })} · {label(LABELS.kills, lang, { n: l.kills })}
      </div>
      <ul className="text-ink-100">
        {l.feats.map((f, i) => (
          <li key={i}>
            {featText(f, l.e, lang)} <span className="text-ink-400">({factDate(f.day, l.e, lang)})</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** História de verdade do veículo, recolhida: nunca se mistura com a da partida. */
export function RealHistory({ unit, aircraft }: { unit?: UnitType; aircraft?: AircraftType[] }) {
  const lang = useLangStore((s) => s.lang);
  const [open, setOpen] = useState(false);
  const war = isGreatWarMatch();
  const list = (unit ? [realRecord(unit, war)] : [...new Set(aircraft)].map((a) => realAircraft(a, war))).filter((r): r is RealRecord => r !== null);
  if (!list.length) return null;
  return (
    <div className="mt-1.5 text-xs" translate="no">
      <button className="min-h-7 text-left text-brass-400 underline decoration-dotted underline-offset-2" onClick={() => setOpen(!open)} aria-expanded={open}>
        {say(LABELS.real, lang)}
        {list.length === 1 && `: ${list[0]!.name}`}
      </button>
      {open &&
        list.map((r) => (
          <p key={r.name} className="mt-0.5 max-w-[46ch] leading-snug text-ink-200">
            {list.length > 1 && <b>{r.name}. </b>}
            {say(r.text, lang)}
          </p>
        ))}
    </div>
  );
}
