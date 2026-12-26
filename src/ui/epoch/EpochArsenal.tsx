import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { MilitaryResearchId } from '../../../shared/sim/config.ts';
import { BUILDINGS, UNITS, researchLabelIn } from '../../../shared/sim/config.ts';
import { NEW_IN_1939 } from '../../../shared/sim/epochArsenal.ts';
import { techLabel, type TechId } from '../../../shared/strategic/technologies.ts';
import { t, useLangStore } from '../../i18n/index.ts';
import { useHudStore } from '../../state/useHudStore.ts';
import { useNationalStore } from '../../state/useNationalStore.ts';
import { buildingName, unitName } from './arsenal.ts';
import { useEpochStore } from './epoch.ts';
import { say } from './historia.ts';
import { CLOCK_LABELS } from './turnScript.ts';

/** Sai depois da abertura de 1939 e fecha sozinho antes de a guerra voltar (dias de jogo desde a virada). */
const FROM_DAY = 8;
const TO_DAY = 42;
const closed = new Set<number>();
const NO_RESEARCH: readonly string[] = [];

/** O que mudou para este jogador com a virada: o arsenal novo e como chegar a cada peça dele. */
export default function EpochArsenal({ seed }: { seed: number }) {
  const lang = useLangStore((s) => s.lang);
  const since = useEpochStore((s) => s.since);
  const day = useNationalStore((s) => s.day) - since;
  const thumbs = useHudStore((s) => s.thumbs);
  const done = useHudStore((s) => s.players.find((p) => p.slot === s.mySlot)?.militaryResearch ?? NO_RESEARCH);
  const [, redraw] = useState(0);
  const show = day >= FROM_DAY && day < TO_DAY && !closed.has(seed);
  useEffect(() => {
    if (day >= TO_DAY) closed.add(seed);
  }, [day, seed]);
  if (!show) return null;
  const how = (id: MilitaryResearchId | undefined): string =>
    !id || done.includes(id) ? say(CLOCK_LABELS.ready, lang) : `${say(CLOCK_LABELS.military, lang)} ${t(researchLabelIn(id, 2))}`;
  return (
    <section className="ep-news39" translate="no" aria-label={say(CLOCK_LABELS.title, lang)}>
      <button className="ep-news39-x" onClick={() => (closed.add(seed), redraw((n) => n + 1))} aria-label={say(CLOCK_LABELS.close, lang)}>
        <X size={16} aria-hidden />
      </button>
      <h2>{say(CLOCK_LABELS.title, lang)}</h2>
      <p>{say(CLOCK_LABELS.changed, lang)}</p>
      <ul>
        {NEW_IN_1939.units.map((u) => (
          <li key={u}>
            {thumbs[u] && <img src={thumbs[u]} alt="" />}
            <div>
              <b>{t(unitName(u))}</b>
              <span>{how(UNITS[u].requires)}</span>
            </div>
          </li>
        ))}
        {NEW_IN_1939.buildings.map((b) => (
          <li key={b}>
            {thumbs[b] && <img src={thumbs[b]} alt="" />}
            <div>
              <b>{t(buildingName(b))}</b>
              <span>
                {say(CLOCK_LABELS.project, lang)}. {say(CLOCK_LABELS.national, lang)} {t(techLabel(BUILDINGS[b].requiresTech as TechId, 2))}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
