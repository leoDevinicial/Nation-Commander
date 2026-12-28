import type { BuildingType } from './config.ts';

/**
 * Altura sólida de cada edifício (unidades de mundo), para o que voa baixo bater neles: o drone de ataque.
 *
 * É a altura do corpo do modelo 3D (`buildingModel(tipo).height`, medida em `src/test/buildingHeights.test.ts`, que
 * falha se um modelo crescer ou encolher sem atualizar esta tabela). Peças finas que ocupam pouco da área (mastro da
 * torre 5G, pás das turbinas, antenas) contam mais baixo: o drone passa ao lado delas na maior parte do terreno.
 */
export const BUILDING_SOLID_HEIGHT: Record<BuildingType, number> = {
  hq: 6,
  barracks: 2.6,
  factory: 3.85,
  farm: 0.6,
  sawmill: 2.5,
  quarry: 2.4,
  mine: 2.3,
  oil_well: 2.3,
  oil_platform: 4.6,
  diamond_mine: 2.0,
  jade_quarry: 1.5,
  tower: 4.3,
  refinery: 3.6,
  steel_mill: 3.5,
  hospital: 1.8,
  school: 2.4,
  university: 2.75,
  eucalyptus_forest: 1.45,
  charcoal_kiln: 1.1,
  underground_mine: 3.05,
  police_station: 1.5,
  house: 1.4,
  residential: 3.2,
  warehouse: 3,
  silo: 5,
  coal_plant: 3.6,
  wind_farm: 1.2,
  solar_farm: 0.5,
  oil_tank: 2.6,
  market: 2.25,
  port: 2.3,
  rail_station: 1.5,
  airbase: 1.2,
  aa_battery: 1.2,
  research_center: 1.85,
  city_hall: 4.1,
  nuclear_plant: 3.8,
  network_5g: 3,
  hydro_dam: 2.6,
  financial_center: 2.87,
  space_center: 8.8,
  airship_hangar: 4.6,
  mg_nest: 0.45,
  barbed_wire: 0.8,
  coast_gun: 1.5,
  tank_trap: 0.7,
  missile_silo: 0.9,
  iron_dome: 2.9,
  // estátuas (10/12): o pedestal é o sólido; a figura em cima é fina e o drone passa ao lado
  honor_commander: 2.8,
  honor_knight: 1.4,
  honor_seaman: 1.1,
};

/**
 * Tipos em que a tabela fica abaixo do modelo de propósito (área quase toda vazia por baixo: campo, turbinas, pista,
 * mastro). O teste aceita esses valores menores.
 */
export const SPARSE_BUILDINGS: readonly BuildingType[] = ['farm', 'wind_farm', 'airbase', 'network_5g', 'solar_farm', 'honor_commander', 'honor_knight', 'honor_seaman'];
