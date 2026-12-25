import type { GreatWarNation, GreatWarStage } from '../../../shared/data/greatWar.ts';
import { FREE_IN_GAME, greatWarOf } from '../../../shared/data/greatWar.ts';
import { countryBonus } from '../../../shared/sim/countryBonus.ts';
import { t, useLangStore } from '../../i18n/index.ts';
import { localDate } from './epoch.ts';
import { EpochFlag, flagChanged } from './EpochFlag.tsx';
import { EpochIcon, type EpochIconName } from './EpochIcon.tsx';
import { TURN_LABELS } from './turnScript.ts';
import { FIGURES, FIGURE_YEAR, LABELS, STUDY, gdpText, peopleText, say } from './historia.ts';

/** `raw`: texto já na língua da tela (fora do tradutor do DOM). */
function Fact({ icon, label, value, raw }: { icon: EpochIconName; label: string; value: string; raw?: boolean }) {
  return (
    <div className="ep-fact" translate={raw ? 'no' : undefined}>
      <EpochIcon name={icon} size={22} className="row-span-2" />
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** Fatos da ficha do país na época (mapa-múndi, sala e painel da nação). */
export function EpochFacts({ epoch, nation, stage, className = 'space-y-3' }: { epoch: 1 | 2; nation: GreatWarNation; stage: GreatWarStage; className?: string }) {
  const lang = useLangStore((s) => s.lang);
  const figures = FIGURES[epoch][stage.key];
  const other = nation.stages[epoch === 1 ? 1 : 0];
  return (
    <dl className={className}>
      <Fact icon="flag" label="Capital" value={stage.capital} />
      {epoch === 2 && nation.stages[0].capital !== stage.capital && <Fact raw icon="era" label={say(TURN_LABELS.wasCapital, lang)} value={t(nation.stages[0].capital)} />}
      <Fact icon="nation" label="Governo" value={stage.government} />
      {figures && <Fact raw icon="people" label={`${say(LABELS.people, lang)} (${FIGURE_YEAR[epoch].people})`} value={peopleText(figures[0], lang)} />}
      {figures?.[1] && <Fact raw icon="money" label={`${say(LABELS.gdp, lang)} (${FIGURE_YEAR[epoch].gdp})`} value={gdpText(figures[1], lang)} />}
      <Fact icon="helmet" label="Entrada na guerra" value={localDate(stage.entry, lang)} />
      {other.name !== stage.name && <Fact icon="era" label={epoch === 1 ? 'Na Segunda Guerra' : 'Na Primeira Guerra'} value={epoch === 1 && nation.choice ? 'Áustria ou Hungria, à sua escolha' : other.name} />}
    </dl>
  );
}

/** Bandeira que o país usava em 1914, quando ela mudou (fichas da Segunda). */
export function FlagBefore({ nation, stage }: { nation: GreatWarNation; stage: GreatWarStage }) {
  const lang = useLangStore((s) => s.lang);
  if (!flagChanged(nation.id, stage.key)) return null;
  return (
    <div className="ep-was" translate="no">
      <EpochFlag id={nation.id} epoch={1} width={58} />
      {say(TURN_LABELS.wasFlag, lang)}
    </div>
  );
}

export function EpochStudy({ epoch, stage }: { epoch: 1 | 2; stage: GreatWarStage }) {
  const lang = useLangStore((s) => s.lang);
  const study = STUDY[epoch][stage.key];
  return study ? (
    <div translate="no">
      <h3 className="mb-1.5 text-[15px] font-semibold text-brass-400">{say(LABELS.study, lang)}</h3>
      <p className="ep-study">{say(study, lang)}</p>
      {FREE_IN_GAME[epoch].includes(stage.key) && <p className="mt-2 text-[13px] leading-snug text-brass-400">{say(LABELS.free, lang)}</p>}
    </div>
  ) : null;
}

/** Ficha do país da Grande Guerra na sala e no painel da nação. */
export function EpochCountryCard({ id }: { id: string }) {
  const g = greatWarOf(id);
  if (!g) return null;
  const bonus = countryBonus(id);
  return (
    <div className="ep-sheet">
      <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
        <EpochFlag id={g.nation.choice === g.stage ? g.stage.key : g.nation.id} epoch={g.epoch} width={132} />
        <div className="min-w-[12rem] flex-1">
          <h3 className="ep-name">{g.stage.name}</h3>
          {g.stage.official !== g.stage.name && <p className="mt-1 text-sm text-ink-300">{g.stage.official}</p>}
          {bonus.title && (
            <p className="mt-2.5 text-[13px] leading-snug text-ink-200">
              <span className="font-semibold text-brass-400">{bonus.title}</span>: <span>{bonus.description}</span>
            </p>
          )}
        </div>
      </div>
      <div className="ep-rule my-3.5" />
      <EpochFacts epoch={g.epoch} nation={g.nation} stage={g.stage} className="grid gap-x-5 gap-y-3 sm:grid-cols-2" />
      <div className="ep-rule my-3.5" />
      <EpochStudy epoch={g.epoch} stage={g.stage} />
      <p className="mt-3 text-[12px] text-ink-400">Na partida, todos os países começam iguais. O que muda é o bônus acima e a região inicial do mapa.</p>
    </div>
  );
}
