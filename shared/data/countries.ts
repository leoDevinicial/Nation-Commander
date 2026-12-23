import { GREAT_WAR_NATIONS, epochOf, greatWarByIso, greatWarId, greatWarOf } from './greatWar.ts';

/**
 * Países jogáveis. Os dados de referência ficam em shared/data/reference/ (importados do Banco
 * Mundial por scripts/import-reference-data.ts) e iniciam a simulação nacional.
 * Ver docs/DATA_SOURCES.md.
 */
export interface CountryProfile {
  id: string; // ISO 3166-1 alfa-3
  name: string;
}

export const COUNTRIES: readonly CountryProfile[] = [
  { id: 'BRA', name: 'Brasil' },
  { id: 'ARG', name: 'Argentina' },
  { id: 'USA', name: 'Estados Unidos' },
  { id: 'MEX', name: 'México' },
  { id: 'DEU', name: 'Alemanha' },
  { id: 'FRA', name: 'França' },
  { id: 'IND', name: 'Índia' },
  { id: 'JPN', name: 'Japão' },
  { id: 'ZAF', name: 'África do Sul' },
  { id: 'AUS', name: 'Austrália' },
  { id: 'GBR', name: 'Reino Unido' },
  { id: 'CHN', name: 'China' },
  { id: 'ITA', name: 'Itália' },
  { id: 'CAN', name: 'Canadá' },
  { id: 'SAU', name: 'Arábia Saudita' },
  { id: 'ESP', name: 'Espanha' },
  { id: 'EGY', name: 'Egito' },
  { id: 'RUS', name: 'Rússia' },
  { id: 'TUR', name: 'Turquia' },
  { id: 'KOR', name: 'Coreia do Sul' },
  { id: 'PRK', name: 'Coreia do Norte' },
  { id: 'KGZ', name: 'Quirguistão' },
  { id: 'TJK', name: 'Tajiquistão' },
  { id: 'LBY', name: 'Líbia' },
  { id: 'BRN', name: 'Brunei' },
  { id: 'BHR', name: 'Bahrein' },
  { id: 'OMN', name: 'Omã' },
  { id: 'AZE', name: 'Azerbaijão' },
  { id: 'TKM', name: 'Turcomenistão' },
  { id: 'KWT', name: 'Kuwait' },
  { id: 'YEM', name: 'Iêmen' },
  { id: 'SYR', name: 'Síria' },
  { id: 'IRQ', name: 'Iraque' },
];

/** Grande Guerra: os 23 países de 1914 (a Segunda se alcança jogando, nunca é escolhida na sala). */
export const GREAT_WAR_COUNTRIES: readonly CountryProfile[] = GREAT_WAR_NATIONS.map((n) => ({ id: greatWarId(1, n.id), name: n.stages[0].name }));

/** Época da sala: 0 = hoje; 1 = Grande Guerra, a partir de 1914. */
export type RoomEpoch = 0 | 1;
export const countriesOf = (epoch: RoomEpoch): readonly CountryProfile[] => (epoch ? GREAT_WAR_COUNTRIES : COUNTRIES);

/** O mesmo país na época pedida (Turquia ↔ Império Otomano), ou undefined se ele não existe lá. */
export function countryInEpoch(id: string, epoch: RoomEpoch): string | undefined {
  if (epochOf(id) === epoch) return id;
  if (epoch) {
    const n = greatWarByIso(id);
    return n && greatWarId(1, n.id);
  }
  const iso = greatWarOf(id)?.nation.iso;
  return COUNTRIES.find((c) => c.id === iso)?.id;
}

export const DEFAULT_COUNTRY = 'BRA';

export function isCountryId(id: unknown): id is string {
  return typeof id === 'string' && (COUNTRIES.some((c) => c.id === id) || GREAT_WAR_COUNTRIES.some((c) => c.id === id));
}

export function countryName(id: string): string {
  return COUNTRIES.find((c) => c.id === id)?.name ?? greatWarOf(id)?.stage.name ?? id;
}

/** Sigla de três letras mostrada na insígnia (sem o prefixo de época). */
export const countryCode = (id: string): string => id.replace(/^W[12]-/, '');
