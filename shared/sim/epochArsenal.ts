import type { TechId } from '../strategic/technologies.ts';
import type { AircraftType } from './air.ts';
import type { BuildingType, MilitaryResearchId, UnitType } from './config.ts';
import type { ModId } from './modernization.ts';

/**
 * Arsenal da Primeira Grande Guerra (23/12, `docs/VEICULOS_EPOCA.md`): no modo não há avanço de era, então o que existe em
 * 1914 vale desde o começo (o ritmo vem das pesquisas, do Centro de Pesquisa e do nível dos prédios) e o que ainda não
 * tinha sido inventado, ou ainda não tem modelo da época, não existe na partida. O jogo normal não passa por aqui.
 */
const UNITS_1914: ReadonlySet<UnitType> = new Set([
  'infantry',
  'sniper',
  'at_infantry',
  'machine_gun',
  'engineer',
  'spy',
  'scout',
  'tank',
  'apc',
  'mobile_aa',
  'towed_artillery',
  'battleship',
  'submarine',
  'frigate',
  'transport_ship',
  'cargo_ship',
  'fishing_boat',
]);

/**
 * Blindado de 1914 (28/12, `docs/VEICULOS_EPOCA.md`, seção 31): uma metralhadora só e chapa fina. Bate menos que o de hoje e as
 * armas leves o ferem mais. Vale só na Primeira Guerra; o de 1939 e o do jogo normal ficam iguais.
 */
export const ARMORED_CAR_1914 = { damageMul: 0.65, smallArmsMul: 1.7 } as const;

/** O que só chega em 1939 (25/12): entra na virada, para todos ao mesmo tempo, pelas pesquisas de sempre. */
const UNITS_1939: ReadonlySet<UnitType> = new Set(['rocket_artillery', 'special_forces']);
const BUILDINGS_1939: ReadonlySet<BuildingType> = new Set(['missile_silo']);
const TECHS_1939: ReadonlySet<TechId> = new Set(['ballistic_missiles']);

/** O que ficou na Primeira (26/12): o zepelim é o projeto de 1914 e o V-2, o de 1939. O hangar já erguido fica de pé, sem produzir. */
const AIRCRAFT_ONLY_1914: ReadonlySet<AircraftType> = new Set(['zeppelin']);
const BUILDINGS_ONLY_1914: ReadonlySet<BuildingType> = new Set(['airship_hangar']);

/** Guerra da partida: 1 (ou `true`) = 1914, 2 = 1939, 0 (ou `false`) = jogo normal. */
export type EpochWar = boolean | 0 | 1 | 2;

const AIRCRAFT_1914: ReadonlySet<AircraftType> = new Set(['fighter', 'recon', 'bomber', 'zeppelin']);

const BUILDINGS_OUT: ReadonlySet<BuildingType> = new Set([
  'aa_battery',
  'missile_silo',
  'iron_dome',
  'nuclear_plant',
  'network_5g',
  'hydro_dam',
  'financial_center',
  'space_center',
  'tank_trap',
  'wind_farm',
  'solar_farm',
  'eucalyptus_forest',
  'charcoal_kiln',
  'underground_mine',
]);

/** Pesquisas nacionais que não cabem em 1914, ou que só liberariam algo que o modo não tem. */
const TECHS_OUT: ReadonlySet<TechId> = new Set([
  'ballistic_missiles',
  'nuclear_weapons',
  'space_technology',
  'air_defense',
  'cruise_missiles',
  'naval_aviation',
  'airborne_operations',
  'wind_power',
  'solar_power',
  'hydro_power',
  'nuclear_power',
  'telecom_5g',
  'silviculture',
  'underground_mining',
  'financial_markets',
]);

export const epochHasUnit = (u: UnitType, war: EpochWar): boolean => UNITS_1914.has(u) || (war === 2 && UNITS_1939.has(u));
export const epochHasAircraft = (a: AircraftType, war: EpochWar): boolean => AIRCRAFT_1914.has(a) && !(war === 2 && AIRCRAFT_ONLY_1914.has(a));
export const epochHasBuilding = (b: BuildingType, war: EpochWar): boolean => (!BUILDINGS_OUT.has(b) && !(war === 2 && BUILDINGS_ONLY_1914.has(b))) || (war === 2 && BUILDINGS_1939.has(b));
export const epochHasTech = (t: TechId, war: EpochWar): boolean => !TECHS_OUT.has(t) || (war === 2 && TECHS_1939.has(t));
/** O que a virada abre, na ordem em que a tela mostra. */
export const NEW_IN_1939 = { units: [...UNITS_1939], buildings: [...BUILDINGS_1939] };

/** Nomes de 1914 onde o de hoje não serve; o servidor (recusas, extrato do caixa) e a tela usam os mesmos (24/12). */
export const UNIT_LABEL_1914: Partial<Record<UnitType, string>> = {
  frigate: 'Contratorpedeiro',
  transport_ship: 'Lanchão de Desembarque',
  cargo_ship: 'Cargueiro a vapor',
  fishing_boat: 'Pesqueiro a vapor',
};
export const RESEARCH_LABEL_1914: Partial<Record<MilitaryResearchId, string>> = { special_operations: 'Atiradores e espionagem' };

/**
 * Pesquisas com nome da época (23/12): o mesmo projeto do jogo, com o mesmo custo e efeito, mas o que existia em 1914–1918.
 * As cinco primeiras liberam as melhorias de tropa (`MOD_TEXT_1914`). Fontes em `docs/VEICULOS_EPOCA.md`, seção 14.
 */
export const TECH_LABEL_1914: Partial<Record<TechId, string>> = {
  digital_comms: 'Telegrafia sem fio',
  sensor_optics: 'Telemetria óptica',
  composite_armor: 'Aços de proteção',
  efficient_propulsion: 'Motores reforçados',
  guided_munitions: 'Munição de núcleo de aço',
  automation: 'Produção em série',
  advanced_drilling: 'Perfuração rotativa',
  modular_construction: 'Peças pré-montadas',
  ballistic_missiles: 'Foguetes de longo alcance',
};

/** Pré-requisitos de 1914 onde os de hoje não fazem sentido (a bala de aço pede siderurgia, não rádio). */
export const TECH_PREREQS_1914: Partial<Record<TechId, TechId[]>> = {
  military_aviation: [],
  composite_armor: ['steelmaking'],
  guided_munitions: ['steelmaking'],
  efficient_propulsion: ['oil_refining'],
};

/** Melhorias de tropa com o que existia na época; efeito, custo e tempo são os do jogo. */
export const MOD_TEXT_1914: Record<ModId, { label: string; short: string; description: string }> = {
  body_armor: { label: 'Couraça de trincheira', short: 'CT', description: 'Peitoral de chapas de aço, pesado, como os entregues a sentinelas e metralhadores a partir de 1916.' },
  composite_armor: { label: 'Chapas de aço reforçadas', short: 'CR', description: 'Chapas de aço especial rebitadas nos pontos expostos, resposta às balas perfurantes de 1917.' },
  guided_munitions: { label: 'Munição de núcleo de aço', short: 'NA', description: 'Balas com núcleo de aço endurecido e granadas de ponta perfurante.' },
  digital_radio: { label: 'Telégrafo sem fio', short: 'TS', description: 'Aparelho de centelha em código Morse, em uso nas trincheiras desde 1915: avisos chegam antes e o tiro é coordenado.' },
  thermal_optics: { label: 'Telêmetro óptico', short: 'TO', description: 'Tubo com uma lente em cada ponta: juntando as duas imagens, mede a distância do alvo.' },
  efficient_engine: { label: 'Motor reforçado', short: 'MR', description: 'Motor mais forte e com menos fumaça, como o que os tanques britânicos ganharam em 1917–1918; nos navios, caldeiras revisadas.' },
};

/** Último nível de melhoria dos prédios em 1914 (sem avanço de era, os seguintes não existem). */
export const MAX_LEVEL_1914 = 6;

/** Motivo de recusa do que não existe em 1914 (servidor e painel). */
export const NOT_1914 = 'Não existe na Primeira Grande Guerra';
export const notInWar = (war: EpochWar): string => (war === 2 ? 'Não existe na Segunda Grande Guerra' : NOT_1914);
