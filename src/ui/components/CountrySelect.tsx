import { countriesOf, countryCode, type RoomEpoch } from '../../../shared/data/countries.ts';

export function CountrySelect({
  value,
  onChange,
  disabled,
  id,
  random,
  taken,
  label,
  epoch = 0,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  id?: string;
  /** Opção "sortear" no topo (valor 'random'). */
  random?: boolean;
  /** Países já usados por outros na sala (desabilitados). */
  taken?: readonly string[];
  label?: string;
  /** Época da sala: os países de hoje ou os 23 da Grande Guerra. */
  epoch?: RoomEpoch;
}) {
  return (
    <select id={id} className="field" value={value} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.value)}>
      {random && <option value="random">Sortear outro país</option>}
      {countriesOf(epoch).map((c) => (
        <option key={c.id} value={c.id} disabled={taken?.includes(c.id)}>
          {c.name} ({countryCode(c.id)})
        </option>
      ))}
    </select>
  );
}
