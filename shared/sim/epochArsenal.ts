import type { TechId } from '../strategic/technologies.ts';
import type { AircraftType } from './air.ts';
import type { BuildingType, UnitType } from './config.ts';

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
  // ainda com a cara de hoje (já saíam no modo): desembarque, cargueiro e pesqueiro
  'transport_ship',
  'cargo_ship',
  'fishing_boat',
]);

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
  'digital_comms',
  'sensor_optics',
  'composite_armor',
  'efficient_propulsion',
  'guided_munitions',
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

export const inUnits1914 = (u: UnitType): boolean => UNITS_1914.has(u);
export const inAircraft1914 = (a: AircraftType): boolean => AIRCRAFT_1914.has(a);
export const inBuildings1914 = (b: BuildingType): boolean => !BUILDINGS_OUT.has(b);
export const inTechs1914 = (t: TechId): boolean => !TECHS_OUT.has(t);

/** Motivo de recusa do que não existe em 1914 (servidor e painel). */
export const NOT_1914 = 'Não existe na Primeira Grande Guerra';
