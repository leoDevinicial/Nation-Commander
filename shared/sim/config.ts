import { type EpochWar, RESEARCH_LABEL_1914, UNIT_LABEL_1914, notInWar } from './epochArsenal.ts';
import { ERAS, NEVER, eraPhrase, researchEra } from './eras.ts';
/**
 * Tabelas de regras da operação tática. Todos os valores são parâmetros de jogo
 * (game_parameter), não dados factuais. Ajustar aqui, nunca espalhados pelo código.
 */

export const TICK_RATE = 20; // atualizações de simulação por segundo
/**
 * Período de preparo (tempo de jogo) na dificuldade Normal: os governos de IA não declaram guerra
 * nem lançam ofensivas, e mantêm só uma guarnição pequena, priorizando a economia. Cada dificuldade
 * tem o seu (`shared/sim/difficulty.ts`, `Simulation.prepTicks`). O jogador pode declarar guerra
 * antes, se quiser.
 */
export const PREPARATION_TICKS = TICK_RATE * 60 * 8;
export const TICK_SECONDS = 1 / TICK_RATE;

export const MAP_SIZE = 64; // células por lado
export const CELL_SIZE = 2; // unidades de mundo por célula

// ------------------------------------------------------------------ população

/** Teto absoluto de população por nação (cidadãos + efetivo militar), em qualquer situação. */
export const POP_ABSOLUTE_CAP = 500;
/** Cidadãos no início da partida (além das unidades iniciais). 11 desde 01/11: as obras usam até 4 construtores. */
export const STARTING_CITIZENS = 11;
/** Formação de um cidadão civil no Centro de Comando: trabalha nas construções (fazendas, poços, serrarias…). */
/**
 * Construtores (01/11, pedido do usuário, como no Rise of Nations): cada obra usa até `max` cidadãos. Cada um vale
 * 1/`max` da velocidade: com 4 a obra anda no tempo de `buildSeconds`, com 1 demora 4 vezes mais, sem nenhum para.
 * Os construtores saem dos cidadãos antes dos postos de trabalho (quem constrói larga o emprego até a obra acabar).
 */
export const BUILDERS = { max: 4 };
/**
 * Reparo (05/12, pedido do responsável): até `max` cidadãos consertam um edifício pronto e danificado. Com 4, a vida
 * inteira volta em `max(minSeconds, buildSeconds × timeFrac)`; cada um vale 1/4 disso. Recuperar a vida inteira custa
 * `costFrac` do custo do edifício, cobrado a cada segundo pelo que foi consertado (sem recursos, o reparo espera).
 */
export const REPAIR = { max: 4, timeFrac: 0.5, minSeconds: 20, costFrac: 0.25 };

/**
 * Pontos de conhecimento (02/11): formados por Escolas e Universidades (uma de cada por cidade), pagam as pesquisas
 * junto com o US$ do caixa do país. Sem luz, a formação cai pela metade.
 */
/** Conhecimento por segundo. `hq`: o Centro de Comando forma um pouco sozinho (feedback 05/11: sem escola a pesquisa travava). */
export const KNOWLEDGE = { start: 60, hq: 0.05, school: 0.15, university: 0.4, darkMul: 0.5 };

export const CITIZEN = { label: 'Cidadão', cost: { food: 40 } as Cost, buildSeconds: 10, hotkey: 'Z' };
/**
 * Recruta: cidadão alistado na base militar (quartel). Fica na reserva e é a tripulação de toda
 * unidade militar — infantaria, blindados, tanques e artilharia. Ocupa moradia como qualquer
 * habitante e não trabalha nas construções civis.
 */
export const RECRUIT = { label: 'Recruta', cost: { food: 40, supplies: 25 } as Cost, buildSeconds: 8, hotkey: 'Z' };
/** Recrutas na reserva no início da partida (o quartel ainda precisa ser construído). */
export const STARTING_RECRUITS = 0;
/** Consumo de comida por habitante (cidadão ou militar), por segundo (recalibragem: era 0,02). */
export const FOOD_UPKEEP_PER_POP = 0.04;
/** Eficiência de produção sem comida em estoque (fome). */
export const HUNGER_EFFICIENCY = 0.5;

// ------------------------------------------------------------------ recursos

export type ResourceType = 'supplies' | 'food' | 'wood' | 'stone' | 'iron' | 'oil' | 'coal' | 'diamond' | 'jade';
export const RESOURCE_TYPES: readonly ResourceType[] = ['supplies', 'food', 'wood', 'stone', 'iron', 'oil', 'coal', 'diamond', 'jade'];
/**
 * Recursos de luxo (2.5.0, sugestão de CommanderChad; `docs/DIAMANTES_E_JADE.md`): não entram em custo de obra nem de
 * tropa. Valem pelo que rendem: exportação, comércio entre nações e, com a riqueza bem distribuída, aprovação.
 */
export type GemType = 'diamond' | 'jade';
export const GEM_TYPES: readonly GemType[] = ['diamond', 'jade'];
export const isGem = (r: string): r is GemType => r === 'diamond' || r === 'jade';

/**
 * Bens industriais das cadeias produtivas (lote 1, §4): a Refinaria transforma petróleo em
 * combustível e a Siderúrgica, ferro em aço. Ficam num estoque à parte (`PlayerState.goods`) e
 * substituem parte do custo das tropas e aeronaves: cada unidade de bem poupa `GOODS.saves`
 * unidades do recurso bruto (combustível no lugar do petróleo, aço no lugar do ferro).
 */
export type GoodsType = 'fuel' | 'steel';
export const GOODS_TYPES: readonly GoodsType[] = ['fuel', 'steel'];
export type Goods = Record<GoodsType, number>;
export const GOODS = {
  label: { fuel: 'Combustível', steel: 'Aço' } as Record<GoodsType, string>,
  /** Recurso bruto que cada bem substitui. */
  raw: { fuel: 'oil', steel: 'iron' } as Record<GoodsType, ResourceType>,
  /** Unidades do recurso bruto poupadas por unidade de bem. */
  saves: 2,
  /** Estoque de bens: base e por usina pronta (Refinaria ou Siderúrgica). */
  baseCap: 40,
  capPerPlant: 150,
};
/** Bens usados na produção de cada tropa (quando há estoque; senão paga o custo cheio). */
export const GOODS_USE: Partial<Record<UnitType, Partial<Goods>>> = {
  apc: { fuel: 5 },
  tank: { steel: 10, fuel: 5 },
  artillery: { steel: 5 },
  towed_artillery: { steel: 5 },
  rocket_artillery: { steel: 10, fuel: 5 },
  mobile_aa: { steel: 10, fuel: 5 },
  mbt: { steel: 20, fuel: 10 },
};
export const emptyGoods = (): Goods => ({ fuel: 0, steel: 0 });

/**
 * Serviços com raio de cobertura (lote 1, §4, como no *Tropico*): Hospital, Escola e Delegacia.
 * O raio é em células, a partir do centro do edifício pronto e com trabalhadores.
 */
export type ServiceKind = 'health' | 'education' | 'security';
const SERVICES_RADIUS = 10;
const HONOR_RADIUS = 10;
export const SERVICES = {
  radius: SERVICES_RADIUS,
  /** Hospital: vida recuperada por segundo pelas tropas próprias cobertas. */
  healPerSecond: 1.5,
  /** Escola: coleta e produção mais rápidas nos edifícios cobertos. */
  educationGatherMul: 1.1,
  /** Aprovação máxima de cada serviço (com todas as moradias cobertas). */
  approvalMax: 2,
};

export const RESOURCE_LABELS: Record<ResourceType, string> = {
  supplies: 'Suprimentos',
  food: 'Comida',
  wood: 'Madeira',
  stone: 'Pedra',
  iron: 'Ferro',
  oil: 'Petróleo',
  coal: 'Carvão',
  diamond: 'Diamante',
  jade: 'Jade',
};

/**
 * Onde cada recurso é guardado (regra explícita, capacidade separada por recurso):
 * suprimentos no Centro de Comando; comida em silos; madeira, pedra e ferro em armazéns;
 * petróleo em tanques (cada tanque com estoque próprio) e na pequena reserva do QG.
 */
export const STORAGE_LABEL: Record<ResourceType, string> = {
  supplies: 'Centro de Comando',
  food: 'Silos',
  wood: 'Armazéns de Recursos',
  stone: 'Armazéns de Recursos',
  iron: 'Armazéns de Recursos',
  oil: 'Tanques de Petróleo',
  coal: 'Armazéns de Recursos',
  diamond: 'Cofre do Centro de Comando e Minas de Diamante',
  jade: 'Armazéns de Recursos e Pedreiras de Jade',
};

export type Cost = Partial<Record<ResourceType, number>>;
export type Stockpile = Record<ResourceType, number>;

/** Começo enxuto (só o essencial para a primeira fazenda e a primeira serraria): administrar recursos é o centro do jogo. */
/** O carvão inicial abastece a termelétrica do começo por alguns minutos, até a primeira mina. */
export const STARTING_RESOURCES: Stockpile = { supplies: 200, food: 100, wood: 150, stone: 60, iron: 0, oil: 50, coal: 160, diamond: 0, jade: 0 };

export function emptyStockpile(): Stockpile {
  return { supplies: 0, food: 0, wood: 0, stone: 0, iron: 0, oil: 0, coal: 0, diamond: 0, jade: 0 };
}

export function canAfford(have: Stockpile, cost: Cost): boolean {
  return RESOURCE_TYPES.every((r) => have[r] >= (cost[r] ?? 0));
}

/** Custo por extenso ("120 de madeira, 30 de pedra"). */
export function costText(cost: Cost): string {
  return RESOURCE_TYPES.filter((r) => cost[r])
    .map((r) => `${cost[r]} de ${RESOURCE_LABELS[r].toLowerCase()}`)
    .join(', ');
}

export function costTotal(cost: Cost): number {
  return RESOURCE_TYPES.reduce((s, r) => s + (cost[r] ?? 0), 0);
}

// ------------------------------------------------------------------ terreno

export enum Terrain {
  Plains = 0,
  Road = 1,
  Forest = 2,
  Mud = 3,
  Water = 4,
  Rock = 5,
  /** Solo fértil: passável, construível, explorado por fazendas. */
  Fertile = 6,
  /** Veio de minério de ferro dentro de formações rochosas (montanhas); explorado por minas. */
  Ore = 7,
}

export interface TerrainDef {
  label: string;
  passable: boolean;
  /** Custo usado pelo A*. */
  pathCost: number;
  /** Multiplicador de velocidade aplicado ao atravessar a célula. */
  speedMultiplier: number;
  buildable: boolean;
}

export const TERRAIN: Record<Terrain, TerrainDef> = {
  [Terrain.Plains]: { label: 'Planície', passable: true, pathCost: 1, speedMultiplier: 1, buildable: true },
  [Terrain.Road]: { label: 'Estrada', passable: true, pathCost: 0.7, speedMultiplier: 1.3, buildable: true },
  [Terrain.Forest]: { label: 'Floresta', passable: true, pathCost: 2, speedMultiplier: 0.6, buildable: false },
  [Terrain.Mud]: { label: 'Lama', passable: true, pathCost: 2.5, speedMultiplier: 0.5, buildable: false },
  [Terrain.Water]: { label: 'Água', passable: false, pathCost: Infinity, speedMultiplier: 0, buildable: false },
  [Terrain.Rock]: { label: 'Rocha', passable: false, pathCost: Infinity, speedMultiplier: 0, buildable: false },
  [Terrain.Fertile]: { label: 'Solo fértil', passable: true, pathCost: 1, speedMultiplier: 1, buildable: true },
  [Terrain.Ore]: { label: 'Minério de ferro', passable: false, pathCost: Infinity, speedMultiplier: 0, buildable: false },
};

// ------------------------------------------------------------------ depósitos naturais

export type DepositSize = 'small' | 'medium' | 'large';
export const DEPOSIT_SIZE_LABELS: Record<DepositSize, string> = { small: 'pequeno', medium: 'médio', large: 'grande' };

/**
 * Depósitos são agrupamentos contínuos de um terreno de recurso. O tamanho (em células) define a
 * classe e quantas instalações o depósito suporta; a quantidade extraível é finita.
 * Inspirado em RTS clássicos: floresta pequena/média/grande = 1/2/3 serrarias. Rocha e minério
 * rendem menos instalações por serem fontes mais concentradas.
 */
export interface DepositRule {
  /** Células mínimas para ser médio / grande. */
  mediumFrom: number;
  largeFrom: number;
  maxSites: Record<DepositSize, number>;
  /** Quantidade extraível por célula do depósito. */
  amountPerCell: number;
}

// reservas dobradas no rebalanceamento da economia (custos 1,5–3× maiores) e triplicadas em 02/11 (pedido do usuário:
// "depósitos 3x maiores", com no máximo 2 extrações por lugar, `PLACE_MAX_SITES`)
export const DEPOSIT_RULES: Partial<Record<Terrain, DepositRule>> = {
  [Terrain.Forest]: { mediumFrom: 20, largeFrom: 50, maxSites: { small: 1, medium: 2, large: 2 }, amountPerCell: 480 },
  [Terrain.Rock]: { mediumFrom: 12, largeFrom: 36, maxSites: { small: 1, medium: 2, large: 2 }, amountPerCell: 720 },
  [Terrain.Ore]: { mediumFrom: 6, largeFrom: 16, maxSites: { small: 1, medium: 1, large: 2 }, amountPerCell: 600 },
};
/**
 * Extrações por lugar (02/11): no máximo 2 em cada floresta e em cada montanha. A montanha é a rocha e o minério
 * ligados entre si, então ela aceita 2 pedreiras, 2 minas ou 1 de cada.
 */
export const PLACE_MAX_SITES = 2;
/** Solo fértil é renovável (sem esgotamento), limitado só pelas células livres. */
export const OIL_DEPOSIT_AMOUNT = 15000;
/**
 * Jazidas de gemas (2.5.0, `docs/DIAMANTES_E_JADE.md`): poucas e finitas. A chaminé de kimberlito dá pouco diamante e
 * esgota numa partida longa; o veio de jade dá mais, mais devagar no valor. Uma extração por jazida.
 */
export const GEM_DEPOSIT_AMOUNT: Record<GemType, number> = { diamond: 560, jade: 1400 };
/** Saque (3.6.0): quem derruba uma extração de gemas leva esta parte do que o dono guardava daquela gema. */
export const GEM_PLUNDER = 0.5;
/**
 * Petróleo no mar (3.6.0, `docs/PETROLEO_NO_MAR_E_ENERGIA.md`): campo maior que o de terra, explorado por uma Plataforma de
 * Petróleo. Fora das próprias águas, só com um navio próprio a até `rangeCells` células do campo.
 */
export const OFFSHORE = { deposit: 24_000, rangeCells: 8 } as const;

// ------------------------------------------------------------------ unidades

export type UnitType = 'infantry' | 'apc' | 'tank' | 'artillery' | 'at_infantry' | 'special_forces' | 'mbt' | 'rocket_artillery' | 'mobile_aa' | 'engineer' | 'scout' | 'transport_ship' | 'frigate' | 'submarine' | 'missile_submarine' | 'aircraft_carrier' | 'cargo_ship' | 'fishing_boat' | 'spy' | 'sniper' | 'towed_artillery' | 'battleship' | 'machine_gun';

/** Classe de blindagem do alvo: define os bônus das armas (antitanque contra veículos, etc.). */
export type ArmorClass = 'infantry' | 'vehicle';
export type BuildingType =
  | 'hq'
  | 'barracks'
  | 'factory'
  | 'farm'
  | 'sawmill'
  | 'quarry'
  | 'mine'
  | 'oil_well'
  | 'tower'
  | 'house'
  | 'residential'
  | 'warehouse'
  | 'silo'
  | 'oil_tank'
  | 'market'
  | 'port'
  | 'rail_station'
  | 'airbase'
  | 'aa_battery'
  | 'missile_silo'
  | 'iron_dome'
  | 'research_center'
  | 'city_hall'
  // Grandes Projetos Nacionais (Futuro Próximo; um de cada por nação)
  | 'nuclear_plant'
  | 'network_5g'
  | 'hydro_dam'
  | 'financial_center'
  | 'space_center'
  // Grande Projeto da Grande Guerra (23/12): só existe em 1914
  | 'airship_hangar'
  | 'mg_nest'
  | 'barbed_wire'
  | 'coast_gun'
  // engenharia de combate
  | 'tank_trap'
  // cadeias produtivas e serviços com cobertura (lote 1, §4)
  | 'refinery'
  | 'steel_mill'
  | 'hospital'
  | 'school'
  | 'police_station'
  // conhecimento e produção sem limite (02/11): universidade; silvicultura e mineração subterrânea (era 3)
  | 'university'
  | 'eucalyptus_forest'
  | 'charcoal_kiln'
  | 'underground_mine'
  // rede elétrica (versão 1.1)
  | 'coal_plant'
  | 'wind_farm'
  | 'solar_farm'
  // estátuas em homenagem aos fundadores do mundo (10/12; uma de cada por nação)
  | 'honor_commander'
  | 'honor_knight'
  | 'honor_seaman'
  // recursos de luxo (2.5.0, sugestão de CommanderChad): extração sobre as jazidas de gemas
  | 'oil_platform'
  | 'diamond_mine'
  | 'jade_quarry';

/** O que uma fila de produção pode produzir. */
export type ProducibleType = UnitType | 'citizen' | 'recruit';

export interface WeaponDef {
  damage: number;
  /** Alcance em unidades de mundo, medido até a borda do alvo. */
  range: number;
  /** Segundos entre disparos. */
  cooldown: number;
  /** Multiplicadores de dano por tipo de alvo (padrão 1): antitanque contra veículos, etc. */
  vsInfantry?: number;
  vsVehicle?: number;
  vsBuilding?: number;
  /** Raio de dano em área (foguetes): quem estiver perto do alvo recebe 60% do dano. */
  splash?: number;
  /**
   * Salva de foguetes: quantos saem do lançador a cada disparo. O dano chega à área do alvo
   * depois do voo (quem sair dali a tempo escapa), não no instante do disparo.
   */
  salvo?: number;
  /** Alcance mínimo: alvos mais perto que isso não podem ser atingidos (o lançador recua). */
  minRange?: number;
}

export interface UnitDef {
  label: string;
  cost: Cost;
  buildSeconds: number;
  maxHp: number;
  speed: number; // unidades de mundo por segundo
  radius: number;
  sight: number;
  weapon: WeaponDef;
  producedBy: BuildingType;
  description: string;
  hotkey: string;
  armor: ArmorClass;
  /** Pesquisa militar (Centro de Pesquisa) que libera a produção. */
  requires?: MilitaryResearchId;
  /** Contribui para a defesa antiaérea por perto (aeronaves e mísseis), como uma bateria. */
  airDefense?: boolean;
  /** Naval (03/11): anda só na água. */
  naval?: boolean;
  /** Carga (03/11): vagas para tropas a pé e para veículos (0 = não leva). */
  cargo?: { infantry: number; vehicles: number };
  /** Tripulação: recrutas da reserva que a unidade ocupa (padrão 1); todos contam na população. */
  crew?: number;
  /** Pesquisa nacional que libera a produção (03/11; só vale com a camada nacional). */
  requiresTech?: string;
  /** Submarino: só é atacado por outro submarino e só ataca navios. */
  submarine?: boolean;
  /** Espião (23/11): o inimigo só vê de perto (`SPY`). */
  stealth?: boolean;
  /** Sniper (17/12): camuflado quando parado e sem atirar; o tiro o revela por alguns segundos (`SNIPER`). */
  camo?: boolean;
  /** Navio de guerra: só atira em navios (de superfície) e construções, nunca em tropas em terra. */
  shipsAndCoast?: boolean;
  /** Mísseis de cruzeiro que leva (submarino lançador); recarrega junto a um Porto próprio. */
  missiles?: number;
  /** Só existe na Grande Guerra (23/12): fora dela não aparece nem pode ser produzida. */
  epochOnly?: boolean;
  /** Porta-aviões: caças que vêm com ele (hangar embarcado). */
  carrierFighters?: number;
}

/**
 * Combustível (03/11, pedido do usuário): veículos e navios gastam petróleo ao andar, em unidades de petróleo por unidade
 * de mundo percorrida. O Combustível da Refinaria sai primeiro (cada um vale `GOODS.saves` de petróleo). Sem nenhum dos
 * dois, os veículos e navios do país andam a `emptySpeedMul` da velocidade até chegar petróleo de novo.
 */
export const FUEL = { light: 0.025, heavy: 0.04, ship: 0.05, carrier: 0.1, emptySpeedMul: 0.5 };
const HEAVY_VEHICLES: ReadonlySet<string> = new Set(['tank', 'mbt', 'artillery', 'rocket_artillery']);
export function fuelPerWorld(t: UnitType): number {
  const d = UNITS[t];
  if (t === 'fishing_boat') return FUEL.ship * 0.4; // barco pequeno: gasta pouco
  if (d.naval) return t === 'aircraft_carrier' || t === 'battleship' ? FUEL.carrier : FUEL.ship;
  if (d.armor !== 'vehicle') return 0;
  return HEAVY_VEHICLES.has(t) ? FUEL.heavy : FUEL.light;
}

/** Recrutas que a unidade ocupa ao ser produzida: a tripulação e, no porta-aviões, os pilotos dos caças embarcados. */
export function recruitsFor(t: UnitType): number {
  return (UNITS[t].crew ?? 1) + (UNITS[t].carrierFighters ?? 0);
}

/**
 * Pesqueiro (05/11): ciclo automático Porto → área de pesca → Porto. A área é uma célula de água a `minCells`–`maxCells`
 * do porto, no próprio território ou em água neutra. Cada viagem rende `foodPerTrip` de comida na chegada ao porto.
 */
export const FISHING = {
  perPort: 3,
  minCells: 6,
  maxCells: 14,
  fishSeconds: 12,
  foodPerTrip: 80,
  /** Distância (mundo) do porto para descarregar. */
  dockRange: 5,
  /** Custo crescente por pesqueiro do jogador (o mesmo passo das construções). */
  costStep: 0.18,
};

/** Navio de transporte (03/11): vagas, alcance para embarcar e desembarcar, e onde a carga desce. */
export const NAVAL = {
  /** Distância (mundo) entre a tropa e o navio para embarcar. */
  embarkRange: 3.2,
  /** Distância (mundo) do navio até a terra para desembarcar. */
  unloadRange: 3.5,
  /** Classe da vaga que a tropa ocupa: a pé ou veículo (navios nunca embarcam). */
  slotOf: (t: UnitType): 'infantry' | 'vehicles' => (UNITS[t].armor === 'vehicle' ? 'vehicles' : 'infantry'),
};

export const UNITS: Record<UnitType, UnitDef> = {
  infantry: {
    label: 'Infantaria',
    cost: { food: 55 },
    buildSeconds: 6,
    maxHp: 70,
    speed: 3.2,
    radius: 0.5,
    sight: 11,
    weapon: { damage: 9, range: 6, cooldown: 1, vsVehicle: 0.35 },
    producedBy: 'barracks',
    description: 'Barata e rápida de treinar. Eficaz em grupo contra infantaria; o fuzil quase não fere blindados (35% do dano).',
    hotkey: 'I',
    armor: 'infantry',
  },
  apc: {
    label: 'Veículo Blindado',
    cost: { oil: 40, iron: 30, supplies: 30 },
    buildSeconds: 8,
    maxHp: 160,
    speed: 6,
    radius: 0.8,
    sight: 14,
    weapon: { damage: 8, range: 6.5, cooldown: 0.8, vsVehicle: 0.6 },
    producedBy: 'factory',
    description: 'Rápido e com visão ampla: ideal para reconhecimento e para dar visão à artilharia. A metralhadora rende pouco contra outros blindados.',
    hotkey: 'V',
    armor: 'vehicle',
  },
  tank: {
    label: 'Tanque',
    cost: { oil: 70, iron: 60, supplies: 50 },
    buildSeconds: 12,
    maxHp: 260,
    speed: 4.4,
    radius: 0.9,
    sight: 12,
    weapon: { damage: 30, range: 8, cooldown: 1.7 },
    producedBy: 'factory',
    description: 'Resistente e de bom alcance. Lento na floresta e na lama.',
    hotkey: 'T',
    armor: 'vehicle',
    requires: 'tracked_armor',
  },
  artillery: {
    label: 'Artilharia',
    cost: { oil: 50, iron: 50, stone: 30, supplies: 60 },
    buildSeconds: 14,
    maxHp: 120,
    speed: 2.6,
    radius: 0.9,
    sight: 9,
    weapon: { damage: 55, range: 16, cooldown: 4 },
    producedBy: 'factory',
    description: 'Alcance muito longo, mas frágil e com pouca visão: precisa de outras unidades para enxergar alvos.',
    hotkey: 'R',
    armor: 'vehicle',
    requires: 'field_artillery',
  },
  towed_artillery: {
    label: 'Obuseiro Rebocado',
    cost: { oil: 20, iron: 40, stone: 20, supplies: 40 },
    buildSeconds: 11,
    maxHp: 90,
    speed: 3,
    radius: 1,
    sight: 8,
    weapon: { damage: 42, range: 14, cooldown: 4.5 },
    producedBy: 'factory',
    description:
      'Obuseiro puxado por caminhão, com a guarnição a bordo. Para atirar, para e monta a peça; para andar, desmonta antes. Alcance longo e pouca visão: precisa de outras unidades para enxergar os alvos. Até a Pós-Guerra Fria é o obuseiro clássico de três pernas, que gira para qualquer lado; da Era Digital em diante vira o obuseiro leve moderno, com mais alcance e dano e montagem mais rápida, mas que só atira num setor à frente da carreta (alvo fora dele: desmonta e vira a peça). A guarnição cai com a vida: com menos gente, a recarga fica mais lenta.',
    hotkey: 'H',
    armor: 'vehicle',
  },
  // ---- liberadas por pesquisa militar (Centro de Pesquisa) ----
  at_infantry: {
    label: 'Infantaria Antitanque',
    cost: { food: 60, iron: 25, supplies: 20 },
    buildSeconds: 8,
    maxHp: 70,
    speed: 3,
    radius: 0.5,
    sight: 10,
    weapon: { damage: 16, range: 7, cooldown: 2.2, vsVehicle: 3, vsInfantry: 0.5, vsBuilding: 1.3 },
    producedBy: 'barracks',
    description: 'Lança-rojões: arrasa blindados e tanques (dano triplo contra veículos), mas é fraca contra infantaria.',
    hotkey: 'N',
    armor: 'infantry',
    requires: 'antitank_weapons',
  },
  special_forces: {
    label: 'Forças Especiais',
    cost: { food: 90, supplies: 60, iron: 20 },
    buildSeconds: 12,
    maxHp: 115,
    speed: 3.9,
    radius: 0.5,
    sight: 15,
    weapon: { damage: 17, range: 7.5, cooldown: 0.85, vsVehicle: 0.8, vsBuilding: 1.4 },
    producedBy: 'barracks',
    description: 'Tropa de elite: rápida, com visão longa e fogo preciso. Ótima para reconhecimento e para destruir edifícios.',
    hotkey: 'J',
    armor: 'infantry',
    requires: 'special_operations',
  },
  mbt: {
    label: 'Tanque Moderno',
    cost: { oil: 110, iron: 100, supplies: 80 },
    buildSeconds: 18,
    maxHp: 430,
    speed: 4.8,
    radius: 1,
    sight: 13,
    weapon: { damage: 48, range: 9, cooldown: 2.4 },
    producedBy: 'factory',
    description: 'Tanque de batalha de nova geração: blindagem e canhão muito superiores ao tanque comum. Caro.',
    hotkey: 'M',
    armor: 'vehicle',
    requires: 'modern_armor',
  },
  rocket_artillery: {
    label: 'Lança-Foguetes',
    cost: { oil: 70, iron: 70, supplies: 80 },
    buildSeconds: 16,
    maxHp: 110,
    speed: 3.4,
    radius: 0.9,
    sight: 9,
    weapon: { damage: 120, range: 24, cooldown: 7, splash: 3.5, vsBuilding: 1.6, salvo: 12, minRange: 7 },
    producedBy: 'factory',
    description:
      'Salvas de 12 foguetes de longo alcance com dano em área: arrasa construções e grupos de tropas de longe. Não atira em alvos a menos de 7 de distância e não se aproxima das construções inimigas. Frágil e lento para recarregar.',
    hotkey: 'L',
    armor: 'vehicle',
    requires: 'rocket_systems',
  },
  engineer: {
    label: 'Engenheiro de Combate',
    cost: { food: 50, iron: 20, supplies: 30 },
    buildSeconds: 9,
    maxHp: 80,
    speed: 3.1,
    radius: 0.5,
    sight: 10,
    weapon: { damage: 5, range: 5, cooldown: 1.2, vsVehicle: 0.3 },
    producedBy: 'barracks',
    description:
      'Engenharia de combate: instala minas antitanque, detecta e remove as minas inimigas por perto, pavimenta estradas fora do território e ergue obstáculos antitanque. Fraco em combate.',
    hotkey: 'C',
    armor: 'infantry',
    requires: 'combat_engineering',
  },
  transport_ship: {
    label: 'Navio de Desembarque L402',
    cost: { wood: 120, iron: 90, oil: 50, supplies: 50 },
    buildSeconds: 24,
    maxHp: 420,
    speed: 4.2,
    radius: 1.7,
    sight: 12,
    weapon: { damage: 0, range: 0, cooldown: 99 },
    producedBy: 'port',
    description:
      'Navio de desembarque com doca alagável: leva até 10 tropas a pé e 10 veículos pelo mar. Selecione as tropas e clique com o botão direito no navio para embarcar; com o navio selecionado, botão direito na terra para desembarcar na costa. Sem arma: escolte-o. Afundado, a carga se perde.',
    hotkey: 'N',
    armor: 'vehicle',
    naval: true,
    cargo: { infantry: 10, vehicles: 10 },
    crew: 4,
  },
  frigate: {
    label: 'Fragata',
    cost: { iron: 220, oil: 120, supplies: 140, wood: 60 },
    buildSeconds: 40,
    maxHp: 900,
    speed: 4.6,
    radius: 1.7,
    sight: 16,
    weapon: { damage: 70, range: 17, cooldown: 2.6, vsBuilding: 1.3, vsInfantry: 0.4 },
    producedBy: 'port',
    description:
      'Navio de guerra: combate outros navios e bombardeia construções na costa (não atira em tropas em terra). Tem defesa antiaérea própria e leva até 15 soldados a pé. Muda de cara a cada era.',
    hotkey: 'F',
    armor: 'vehicle',
    naval: true,
    shipsAndCoast: true,
    airDefense: true,
    cargo: { infantry: 15, vehicles: 0 },
    crew: 6,
    requiresTech: 'naval_warfare',
  },
  submarine: {
    label: 'Submarino de Ataque',
    cost: { iron: 200, oil: 140, supplies: 120 },
    buildSeconds: 38,
    maxHp: 520,
    speed: 4.4,
    radius: 1.4,
    sight: 12,
    weapon: { damage: 120, range: 12, cooldown: 3.5 },
    producedBy: 'port',
    description: 'Torpedos contra navios. Só outro submarino consegue atacá-lo; não ataca construções nem tropas em terra.',
    hotkey: 'U',
    armor: 'vehicle',
    naval: true,
    submarine: true,
    crew: 3,
    requiresTech: 'submarine_warfare',
  },
  missile_submarine: {
    label: 'Submarino Lançador',
    cost: { iron: 380, oil: 240, supplies: 260 },
    buildSeconds: 60,
    maxHp: 640,
    speed: 4,
    radius: 1.6,
    sight: 12,
    weapon: { damage: 110, range: 12, cooldown: 3.5 },
    producedBy: 'port',
    description:
      'Submarino com torpedos e 4 mísseis de cruzeiro convencionais: lança contra qualquer ponto fora da sua fronteira, dentro do alcance mostrado no mapa (dano em área). Recarrega junto a um Porto seu. Só outro submarino o ataca.',
    hotkey: 'M',
    armor: 'vehicle',
    naval: true,
    submarine: true,
    missiles: 4,
    crew: 3,
    requiresTech: 'cruise_missiles',
  },
  aircraft_carrier: {
    label: 'Porta-Aviões',
    cost: { iron: 600, oil: 400, supplies: 450, wood: 150 },
    buildSeconds: 120,
    maxHp: 2600,
    speed: 3.6,
    radius: 2.6,
    sight: 18,
    weapon: { damage: 0, range: 0, cooldown: 99 },
    producedBy: 'port',
    description:
      'Base aérea flutuante: sai com 4 caças (não leva bombardeiros). Selecione-o para mandar os caças atacar; caça abatido é reposto no próprio porta-aviões, pelo preço normal. Tem defesa antiaérea; afundado, os caças a bordo se perdem.',
    hotkey: 'P',
    armor: 'vehicle',
    naval: true,
    airDefense: true,
    carrierFighters: 4,
    crew: 8,
    requiresTech: 'naval_aviation',
  },
  battleship: {
    label: 'Encouraçado',
    cost: { iron: 520, oil: 260, supplies: 340, wood: 120 },
    buildSeconds: 100,
    maxHp: 2400,
    speed: 3.2,
    radius: 2.4,
    sight: 17,
    weapon: { damage: 200, range: 21, cooldown: 5, vsBuilding: 1.5, vsInfantry: 0.4 },
    producedBy: 'port',
    description:
      'O navio mais forte da Primeira Grande Guerra: seis torres duplas de canhões pesados, blindagem grossa e longo alcance. Afunda outros navios e bombardeia construções na costa (não atira em tropas em terra). Lento e caro; não atinge submarinos nem aviões: leve escolta.',
    hotkey: 'K',
    armor: 'vehicle',
    naval: true,
    shipsAndCoast: true,
    crew: 10,
    requiresTech: 'naval_warfare',
    epochOnly: true,
  },
  cargo_ship: {
    label: 'Cargueiro',
    cost: { wood: 100, iron: 60, oil: 30, supplies: 40 },
    buildSeconds: 22,
    maxHp: 350,
    speed: 3.4,
    radius: 1.6,
    sight: 9,
    weapon: { damage: 0, range: 0, cooldown: 99 },
    producedBy: 'port',
    description:
      'Navio mercante: as vendas e compras por navio entre as nações só saem com cargueiros (cada cargueiro pronto leva uma remessa por vez, do Porto do vendedor ao do comprador). Sem arma.',
    hotkey: 'C',
    armor: 'vehicle',
    naval: true,
    crew: 5,
    requiresTech: 'logistics',
  },
  fishing_boat: {
    label: 'Pesqueiro',
    cost: { wood: 90, supplies: 30, oil: 10 },
    buildSeconds: 18,
    maxHp: 220,
    speed: 3.2,
    radius: 1.3,
    sight: 7,
    weapon: { damage: 0, range: 0, cooldown: 99 },
    producedBy: 'port',
    description:
      'Barco de pesca civil: sai sozinho do Porto, pesca no mar perto da costa e volta para descarregar comida (precisa de silo com espaço). Até 3 por Porto; cada pesqueiro novo custa 18% a mais. Sem arma: em guerra, o inimigo pode afundá-lo.',
    hotkey: 'R',
    armor: 'vehicle',
    naval: true,
    crew: 0,
  },
  scout: {
    label: 'Explorador',
    cost: { food: 30, supplies: 15 },
    buildSeconds: 7,
    maxHp: 70,
    speed: 5.2,
    radius: 0.45,
    sight: 16,
    weapon: { damage: 3, range: 4, cooldown: 1.5, vsVehicle: 0.2 },
    producedBy: 'barracks',
    description: 'Batedor rápido de visão longa: descobre o mapa, as jazidas e os vizinhos. Quase não luta. Toda nação começa a partida com um.',
    hotkey: 'O',
    armor: 'infantry',
  },
  mobile_aa: {
    label: 'Antiaérea Móvel',
    cost: { oil: 60, iron: 60, supplies: 50 },
    buildSeconds: 12,
    maxHp: 150,
    speed: 4.6,
    radius: 0.85,
    sight: 14,
    weapon: { damage: 9, range: 7, cooldown: 0.6, vsVehicle: 0.6 },
    producedBy: 'factory',
    description: 'Canhões e radar sobre lagartas: acompanha as tropas e derruba aeronaves e mísseis por perto (como uma bateria antiaérea). No Futuro Próximo vira um 8×8 com mísseis interceptadores que derrubam metade de cada salva do Lança-Foguetes que cair por perto.',
    hotkey: 'Y',
    armor: 'vehicle',
    requires: 'mobile_air_defense',
    airDefense: true,
  },
  spy: {
    label: 'Espião',
    cost: { food: 40, supplies: 70 },
    buildSeconds: 16,
    maxHp: 60,
    speed: 4.4,
    radius: 0.4,
    sight: 11,
    weapon: { damage: 0, range: 0, cooldown: 99 },
    producedBy: 'barracks',
    description:
      'Agente infiltrado: o inimigo só o vê bem de perto (a 2 células de uma tropa ou construção dele, ou a 8 de uma torre ou delegacia). Parado perto de construções inimigas, mostra a fila de produção delas. Em guerra, sabota uma usina inimiga: depois de alguns segundos ao lado dela, a usina para por um minuto e o espião é consumido. Sem arma.',
    hotkey: 'Y',
    armor: 'infantry',
    requires: 'special_operations',
    stealth: true,
  },
  sniper: {
    label: 'Franco Atirador',
    cost: { food: 80, supplies: 90, iron: 30 },
    buildSeconds: 16,
    maxHp: 60,
    speed: 3,
    radius: 0.5,
    sight: 15,
    weapon: { damage: 60, range: 13, cooldown: 4.5, vsVehicle: 0.1, vsBuilding: 0.2 },
    producedBy: 'barracks',
    description:
      'Dupla de atirador e observador: fuzil de precisão de longo alcance, dois tiros derrubam um soldado. Parado e sem atirar, se camufla: o inimigo só o vê de perto (2 células de uma tropa ou construção, 5 de um explorador, 8 de uma torre ou delegacia). O tiro o revela por alguns segundos. Prefere alvos valiosos (franco atiradores, espiões, engenheiros, antitanque e forças especiais) e quase não fere veículos. Com metade da vida perde o observador e enxerga menos. Até 3 por nação; no Futuro Próximo, o fuzil antimaterial fere mais os veículos.',
    hotkey: 'T',
    armor: 'infantry',
    requires: 'special_operations',
    camo: true,
  },
  machine_gun: {
    label: 'Equipe de Metralhadora',
    cost: { food: 80, iron: 45, supplies: 30 },
    buildSeconds: 11,
    maxHp: 90,
    speed: 2.6,
    radius: 0.55,
    sight: 11,
    weapon: { damage: 72, range: 9, cooldown: 1.8, vsVehicle: 0.12, vsBuilding: 0.25 },
    producedBy: 'barracks',
    description:
      'Dois soldados com uma metralhadora pesada refrigerada a água, sobre tripé. Atira em rajadas e segura a infantaria que vem de frente, mas só depois de montada, e só cobre um setor à frente. Parada, monta sozinha virada para onde andou por último; para andar, desmonta antes. O ponto fraco são os lados: quem dá a volta obriga a equipe a virar o tripé. Quase não fere veículos nem construções.',
    hotkey: 'G',
    armor: 'infantry',
    epochOnly: true,
  },
};

/**
 * Sniper (17/12): camuflagem (segundos parado e sem atirar), revelação depois do tiro, detecção pelo inimigo (células:
 * qualquer tropa ou construção, explorador, torre ou delegacia), limite por nação, alvos preferidos e o observador
 * (abaixo de `observerHp` da vida, a visão cai para `woundedSight`). No Futuro Próximo o fuzil antimaterial passa a
 * `antiMaterialVsVehicle` contra veículos.
 */
export const SNIPER = {
  camoSeconds: 3,
  revealSeconds: 4,
  detectCells: 2,
  detectCellsScout: 5,
  detectCellsWatch: 8,
  maxPerNation: 3,
  priority: ['sniper', 'spy', 'engineer', 'at_infantry', 'special_forces'] as UnitType[],
  observerHp: 0.5,
  woundedSight: 12,
  antiMaterialEra: 4,
  antiMaterialVsVehicle: 0.3,
};

/**
 * Obuseiro Rebocado (19/12): duas variantes pela era da unidade (`Unit.era`; a modernização troca). A clássica (Guerra
 * Fria e Pós-Guerra Fria) usa a arma de `UNITS.towed_artillery` e gira 360° montada; a leve moderna (da `modernEra` em
 * diante) tem arma própria, monta mais depressa e só atira num setor de ±`arc` em volta do rumo da carreta. Montar e
 * desmontar levam `laySeconds` cada (parada, sem atirar). A guarnição acompanha a vida: abaixo de cada limiar sai um
 * soldado e a recarga fica `mul` vezes mais lenta (o reparo devolve a guarnição junto com a vida).
 */
export const TOWED = {
  modernEra: 3,
  classic: {
    laySeconds: 3.5,
    arc: Math.PI,
    crew: [
      { above: 0.6, crew: 3, mul: 1 },
      { above: 0.3, crew: 2, mul: 1.3 },
      { above: 0, crew: 1, mul: 1.7 },
    ],
  },
  modern: {
    weapon: { damage: 58, range: 18, cooldown: 4.5 } as WeaponDef,
    laySeconds: 2,
    arc: Math.PI / 4,
    crew: [
      { above: 0.75, crew: 4, mul: 1 },
      { above: 0.5, crew: 3, mul: 1.2 },
      { above: 0.25, crew: 2, mul: 1.45 },
      { above: 0, crew: 1, mul: 1.75 },
    ],
  },
};

export type TowedVariant = 'classic' | 'modern';
/** Variante do obuseiro pela era da unidade. */
export const towedVariant = (era: number | undefined): TowedVariant => ((era ?? 1) >= TOWED.modernEra ? 'modern' : 'classic');
/** Arma da unidade: a do tipo, exceto o obuseiro moderno. */
export const unitWeapon = (type: UnitType, era: number | undefined): WeaponDef => (type === 'towed_artillery' && towedVariant(era) === 'modern' ? TOWED.modern.weapon : UNITS[type].weapon);
/** Ticks para montar (ou desmontar) a peça. */
export const towedLayTicks = (era: number | undefined): number => Math.round(TOWED[towedVariant(era)].laySeconds * TICK_RATE);
/**
 * Equipe de Metralhadora (23/12, só na Grande Guerra, `docs/INFANTARIA_EPOCA.md`): segue a montagem do obuseiro
 * (`Unit.lay`/`aim`), com o setor de ±`arc`. Alvo fora do setor: ergue e vira o tripé, voltando a `turnTo` da montagem.
 * Desmontar leva `pack` do tempo de montar; parada sem ordem por `settleSeconds`, monta sozinha.
 */
export const MACHINE_GUN = { laySeconds: 3, arc: (40 * Math.PI) / 180, turnTo: 0.4, pack: 0.5, settleSeconds: 3 };

/** Tropas que param e montam antes de atirar. */
export const deploys = (type: UnitType): boolean => type === 'towed_artillery' || type === 'machine_gun';
/** Ticks para montar, pelo tipo. */
export const layTicks = (type: UnitType, era: number | undefined): number => (type === 'machine_gun' ? Math.round(MACHINE_GUN.laySeconds * TICK_RATE) : towedLayTicks(era));
/** Guarnição pela fração de vida: soldados de pé e multiplicador da recarga. */
export function towedCrew(era: number | undefined, hpFrac: number): { crew: number; mul: number } {
  const steps = TOWED[towedVariant(era)].crew;
  for (const s of steps) if (hpFrac > s.above) return { crew: s.crew, mul: s.mul };
  return { crew: steps[steps.length - 1]!.crew, mul: steps[steps.length - 1]!.mul };
}

/**
 * Espião (23/11): alcance de detecção pelo inimigo (células), alcance de informação e de sabotagem (células), tempo
 * ao lado da usina para sabotar e quanto tempo ela fica parada.
 */
export const SPY = {
  detectCells: 2,
  /** Torre e delegacia enxergam espiões mais longe. */
  detectCellsWatch: 8,
  intelCells: 4,
  sabotageCells: 2.5,
  sabotageSeconds: 6,
  outageSeconds: 60,
};

// ------------------------------------------------------------------ pesquisa militar

export type MilitaryResearchId = 'tracked_armor' | 'field_artillery' | 'antitank_weapons' | 'mobile_air_defense' | 'special_operations' | 'rocket_systems' | 'modern_armor' | 'combat_engineering';

/**
 * Pesquisa militar feita no Centro de Pesquisa durante a partida (fila no próprio edifício, com
 * recursos e tempo): libera tropas novas aos poucos. O orçamento nacional de P&D acelera.
 */
export interface MilitaryResearchDef {
  label: string;
  description: string;
  cost: Cost;
  seconds: number;
  prereqs: MilitaryResearchId[];
  /** Nível mínimo do Centro de Pesquisa (níveis de melhoria). */
  tier: 1 | 2 | 3;
  hotkey: string;
}

export const MILITARY_RESEARCH: Record<MilitaryResearchId, MilitaryResearchDef> = {
  // veículos liberados aos poucos: só o blindado de transporte sai da fábrica sem pesquisa
  tracked_armor: {
    label: 'Blindados sobre lagartas',
    description: 'Motor, transmissão e canhão para o chassi de lagartas: libera o Tanque.',
    cost: { supplies: 100, iron: 90, oil: 40 },
    seconds: 35,
    prereqs: [],
    tier: 1,
    hotkey: 'K',
  },
  field_artillery: {
    label: 'Artilharia de campanha',
    description: 'Obus autopropulsado e direção de tiro indireto: libera a Artilharia.',
    cost: { supplies: 110, iron: 80, oil: 30 },
    seconds: 35,
    prereqs: [],
    tier: 1,
    hotkey: 'U',
  },
  combat_engineering: {
    label: 'Engenharia de combate',
    description: 'Minas, sapadores e equipamento de pontes e estradas: libera o Engenheiro de Combate.',
    cost: { supplies: 100, iron: 70, stone: 40 },
    seconds: 35,
    prereqs: [],
    tier: 1,
    hotkey: 'C',
  },
  antitank_weapons: {
    label: 'Armas antitanque',
    description: 'Lança-rojões portáteis: libera a Infantaria Antitanque.',
    cost: { supplies: 120, iron: 80 },
    seconds: 40,
    prereqs: [],
    tier: 1,
    hotkey: 'N',
  },
  mobile_air_defense: {
    label: 'Defesa antiaérea móvel',
    description: 'Radar e canhões sobre lagartas: libera a Antiaérea Móvel.',
    cost: { supplies: 140, iron: 100, oil: 60 },
    seconds: 50,
    prereqs: ['tracked_armor'],
    tier: 1,
    hotkey: 'Y',
  },
  special_operations: {
    label: 'Operações especiais',
    description: 'Seleção e treinamento de elite: libera as Forças Especiais.',
    cost: { supplies: 180, food: 150, iron: 60 },
    seconds: 60,
    prereqs: ['antitank_weapons'],
    tier: 2,
    hotkey: 'J',
  },
  rocket_systems: {
    label: 'Lança-foguetes múltiplos',
    description: 'Foguetes de saturação com dano em área: libera o Lança-Foguetes.',
    cost: { supplies: 200, iron: 140, oil: 90 },
    seconds: 65,
    prereqs: ['field_artillery'],
    tier: 2,
    hotkey: 'L',
  },
  modern_armor: {
    label: 'Blindados de nova geração',
    description: 'Blindagem composta, canhão de alta velocidade e controle de tiro digital: libera o Tanque Moderno.',
    cost: { supplies: 300, iron: 240, oil: 160 },
    seconds: 90,
    prereqs: ['tracked_armor', 'rocket_systems'],
    tier: 3,
    hotkey: 'M',
  },
};

export const MILITARY_RESEARCH_IDS = Object.keys(MILITARY_RESEARCH) as MilitaryResearchId[];
export const isMilitaryResearchId = (v: unknown): v is MilitaryResearchId => typeof v === 'string' && Object.hasOwn(MILITARY_RESEARCH, v);

/** Motivo para não poder pesquisar (mesma regra no servidor e no painel), ou null. */
/** Pontos de conhecimento de uma pesquisa militar (02/11), pelo nível exigido do Centro de Pesquisa. */
export const MILITARY_RESEARCH_KNOWLEDGE = [15, 30, 50] as const;
/** US$ de uma pesquisa militar como fração do repasse anual do caixa, pelo nível do centro. */
export const MILITARY_RESEARCH_USD_SHARE = [0.03, 0.06, 0.1] as const;
export const militaryResearchKnowledge = (id: MilitaryResearchId): number => MILITARY_RESEARCH_KNOWLEDGE[MILITARY_RESEARCH[id].tier - 1]!;

/** Nome da pesquisa militar e da tropa na partida (`epoch`: Grande Guerra). */
export const researchLabelIn = (id: MilitaryResearchId, epoch: EpochWar = false): string => (epoch && epoch !== 2 && RESEARCH_LABEL_1914[id]) || MILITARY_RESEARCH[id].label;
export const unitLabelIn = (u: UnitType, epoch: EpochWar = false): string => (epoch && UNIT_LABEL_1914[u]) || UNITS[u].label;

export function militaryResearchBlocker(id: MilitaryResearchId, done: readonly string[], centerLevel: number, era = 4, epoch: EpochWar = false): string | null {
  const def = MILITARY_RESEARCH[id];
  if (done.includes(id)) return 'Pesquisa já concluída';
  const need = researchEra(id, UNITS, epoch);
  if (need >= NEVER) return notInWar(epoch);
  if (need > era) return `Requer ${eraPhrase(need)} (avance de era no Centro de Comando)`;
  // na Grande Guerra, só cobra o que dá para pesquisar nela (os foguetes de 1939 não esperam a artilharia de hoje)
  const missing = def.prereqs.filter((p) => !done.includes(p) && (!epoch || researchEra(p, UNITS, epoch) < NEVER));
  if (missing.length) return `Requer: ${missing.map((m) => researchLabelIn(m, epoch)).join(', ')}`;
  const level = def.tier === 3 ? 3 : def.tier === 2 ? 2 : 1;
  if (centerLevel < level) return `Requer o Centro de Pesquisa no nível ${level}`;
  return null;
}

// ------------------------------------------------------------------ edifícios

/** Coleta de recurso por edifícios posicionados perto da fonte (estilo Rise of Nations). */
export interface GatherDef {
  resource: ResourceType;
  /** Terreno explorado (null = jazida sob o edifício: petróleo, ou a gema de `node`). */
  terrain: Terrain | null;
  /** Jazida de gema sob o edifício (2.5.0): chaminé de kimberlito (diamante) ou veio de jade. Sem ela, petróleo. */
  node?: GemType;
  /** Campo de petróleo no mar (3.6.0): só a Plataforma de Petróleo o explora. */
  sea?: true;
  /** Distância máxima (em células, a partir da borda do edifício) das células exploradas. */
  radius: number;
  /** Máximo de células reivindicadas por edifício. */
  maxCells: number;
  /** Mínimo de células livres para poder construir. */
  minCells: number;
  /** Renda por célula reivindicada (ou total, para petróleo), por segundo. */
  ratePerCell: number;
}

export interface BuildingDef {
  label: string;
  cost: Cost;
  buildSeconds: number;
  maxHp: number;
  /** Lado em células (edifícios são quadrados). */
  size: number;
  /** Renda fixa por segundo quando concluído (sem trabalhadores). */
  income: Cost;
  gather?: GatherDef;
  sight: number;
  weapon?: WeaponDef;
  /**
   * Raio (em células) do território que o edifício concluído projeta. Território define onde se
   * pode construir e por onde tropas de países sem guerra/aliança podem passar.
   */
  territoryRadius: number;
  /** Peso da influência territorial (centros de comando pesam mais na disputa de fronteira). */
  territoryWeight: number;
  /** Postos de trabalho; sem trabalhadores a produção para (proporcional aos ocupados). */
  workers: number;
  /** Capacidade habitacional fornecida quando concluído (e com manutenção paga). */
  housing: number;
  /** Capacidade de armazenamento por recurso quando concluído. */
  storage: Partial<Stockpile>;
  /** Manutenção por segundo. */
  upkeep: Cost;
  buildable: boolean;
  description: string;
  hotkey?: string;
  /** Pesquisa nacional exigida para construir (Fase 7: silo de mísseis). */
  requiresTech?: string;
  /**
   * Grande Projeto Nacional: um por nação, custo extra em US$ (fração do teto anual da verba de
   * obras) e um bônus global enquanto estiver de pé (texto em `effect`).
   */
  project?: ProjectDef;
  /** Nível mínimo do Centro de Comando para construir. */
  minHqLevel?: number;
  /** Fica no mar, sobre um campo de petróleo (`MapData.seaNodes`): só água, sem estrada, tanque ao lado nem rede elétrica. */
  offshore?: boolean;
  /** Precisa encostar na água (porto, hidrelétrica). */
  nearWater?: boolean;
  /** Pode ser erguido fora do território, perto de um Engenheiro de Combate (obstáculos). */
  engineerOutside?: boolean;
  /** Arame farpado: ocupa a célula, mas deixa passar devagar (`WIRE`). */
  wire?: boolean;
  /** A arma do prédio só mira navios (Canhão de Costa). */
  shipsOnly?: boolean;
  /** Quantos deste tipo cada nação pode ter. */
  perNation?: number;
  /** Cadeia produtiva: com trabalhadores, transforma um recurso bruto num bem (por segundo). */
  /** `supplies` (23/11): suprimentos por segundo que a usina também rende enquanto trabalha (proporcional aos postos). */
  process?: { from: ResourceType; to: GoodsType; rate: number; supplies?: number };
  /** Serviço com raio de cobertura (`SERVICES.radius` células). */
  service?: ServiceKind;
  /** Produção própria por segundo com todos os trabalhadores, sem depósito (Mina Subterrânea). */
  output?: Partial<Record<ResourceType, number>>;
  /** Transforma um recurso em outro (Forno de Carvão Vegetal): `ratio` do recurso de origem por unidade, `rate` por segundo. */
  convert?: { from: ResourceType; to: ResourceType; ratio: number; rate: number };
  /** Pontos de conhecimento por segundo com todos os trabalhadores (Escola e Universidade). */
  knowledge?: number;
  /** Precisa ficar a até `cells` células de uma construção própria do tipo (o forno junto da floresta). */
  nearType?: { type: BuildingType; cells: number };
  /** Máximo por cidade (cada construção pertence ao QG ou à prefeitura mais próxima). */
  perCity?: number;
  /**
   * Estátua em homenagem a um dos fundadores do mundo (10/12): uma por nação, em qualquer era, com área de efeito de
   * `HONOR.radius` células que atrai casas e comércios e reforça o produtor `boosts` coberto (`HONOR`).
   */
  honor?: { player: string; boosts: 'barracks' | 'factory' | 'port' };
  /**
   * Custo de operação em US$ por dia de trabalho (2.5.0, minas de gemas: segurança, maquinário, lapidação). Sai do caixa
   * só enquanto a extração anda; parada (sem luz, sem trabalhadores, esgotada, cofre cheio), não custa.
   */
  opUsd?: number;
}

/**
 * Estátuas dos fundadores (10/12): homenagem aos jogadores que apoiam o jogo desde o começo (CommanderChad, Fireknight886
 * e SeaMan). Cada nação ergue uma de cada. Na área de efeito (raio em células, do centro da estátua): moradias e comércios
 * surgem mais rápido e mais perto dela, e o quartel (Comandante), a fábrica (Cavaleiro) ou o porto (Poseidon) coberto
 * produz mais rápido, mais barato e com tropas mais resistentes.
 */
export const HONOR = {
  radius: HONOR_RADIUS,
  /** Tempo de produção no produtor coberto (0,8 = 20% mais rápido). */
  timeMul: 0.8,
  /** Custo da tropa no produtor coberto (0,7 = 30% mais barato). */
  costMul: 0.7,
  /** Vida da tropa que sai do produtor coberto (+10%). */
  hpMul: 1.1,
  /** Procura de casas e comércios da cidade com a estátua (acumula mais rápido). */
  growthMul: 1.6,
  /** Desenvolvimento da cidade (como um serviço a mais). */
  development: 0.1,
};

export const HONOR_TYPES = ['honor_commander', 'honor_knight', 'honor_seaman'] as const satisfies readonly BuildingType[];

/**
 * Minas antitanque (lote 3): só veículos inimigos detonam; a infantaria passa por cima. O dono vê as
 * próprias; o inimigo só as vê com Engenheiro ou Forças Especiais por perto, reconhecimento aéreo ou
 * quando uma explode. O satélite não revela minas.
 */
export const MINE = {
  cost: { iron: 15, supplies: 10 } as Cost,
  /** Tempo parado para instalar (s). */
  laySeconds: 3,
  perNation: 24,
  triggerRadius: 0.9,
  damage: 260,
  /** Raio e fração do dano em volta. */
  splash: 2.2,
  splashFraction: 0.5,
  /** Detecção pelo inimigo (Engenheiro e Forças Especiais). */
  detectRange: 7,
  /** Remoção pelo engenheiro parado perto da mina (s). */
  clearSeconds: 2.5,
  clearRange: 1.8,
};

/** Bônus dos Grandes Projetos no teatro (aplicados pelo motor enquanto o projeto estiver pronto). */
export const PROJECT_FX = {
  /** Usina Nuclear: obras mais rápidas. */
  nuclearBuildMul: 0.9,
  /** Rede 5G: pesquisa militar mais rápida e visão extra das tropas. */
  network5gResearchMul: 1.3,
  network5gSight: 2,
  /** Hidrelétrica: coleta maior. */
  hydroGatherMul: 1.15,
  /** Centro Financeiro (16/11): receita do país maior (produção e impostos); soma com os 6% de `growth`. */
  financialIncomeBonus: 0.25,
  /** Grandes Projetos (16/11): cada ponto de `growth` vira 10% a mais na receita do país (era "p.p. de crescimento"). */
  incomePerGrowth: 0.1,
};

/**
 * Estradas construídas pelo jogador (lote 3): traçado na grade, pedra por célula e uma fração do teto
 * da verba de obras (orçamento de infraestrutura); pequena manutenção em suprimentos. Fora do
 * território, só perto de um Engenheiro de Combate próprio.
 */
export const ROAD = {
  maxCells: 40,
  stonePerCell: 10,
  /** Fração do teto anual da verba de obras por célula. */
  usdSharePerCell: 0.002,
  /** Suprimentos/s por célula. */
  upkeepPerCell: 0.004,
  /** Distância (células) de um engenheiro para pavimentar fora do território. */
  engineerRange: 6,
  /** Velocidade dos comboios rodoviários sobre a estrada. */
  convoyMul: 1.3,
  /** Coletas, Refinaria e Siderúrgica ligadas por estrada ao QG ou a uma prefeitura própria produzem mais. */
  productionMul: 1.15,
  /** Vida de cada célula de estrada como alvo militar (02/11; a rodovia tem `HIGHWAY.hp`). */
  hp: 80,
  /** Túnel (23/11): célula de estrada que atravessa rocha ou minério custa tanto a mais (pedra e verba). */
  tunnelMul: 3,
};

/**
 * Passos de uma célula de estrada para a vizinha (23/11): pelos lados e pela quina. Estrada na diagonal (células que
 * só se tocam pela quina) é ligada como as outras: leva energia, caminhões e caravanas.
 */
export const ROAD_STEPS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** Terrenos que a estrada atravessa em túnel (a montanha fica por cima). */
export const TUNNEL_TERRAIN: ReadonlySet<Terrain> = new Set([Terrain.Rock, Terrain.Ore]);

/** A célula de estrada é túnel? (o terreno de antes era rocha ou minério) */
export const isTunnel = (r: { prev?: Terrain }): boolean => r.prev !== undefined && TUNNEL_TERRAIN.has(r.prev);

/**
 * Rodovia (02/11): estrada larga de pista dupla. Pode sair do território (terra neutra ou de nação que não esteja em
 * guerra com quem constrói; nunca em país inimigo), não leva energia e se liga às rodovias e estradas dos outros
 * jogadores. Caminhões de carga, caravanas e tropas andam bem mais rápido nela.
 */
export const HIGHWAY = {
  maxCells: 40,
  stonePerCell: 20,
  /** Fração do teto anual da verba de obras por célula (o dobro da estrada). */
  usdSharePerCell: 0.004,
  /** Velocidade de caminhões de carga e caravanas na rodovia (na estrada: `ROAD.convoyMul`). */
  convoyMul: 2,
  /** Velocidade das tropas na rodovia (na estrada: 1,3 do terreno). */
  unitMul: 1.7,
  /** Custo de caminho (as tropas preferem a rodovia). */
  pathCost: 0.4,
  /** Vida de cada célula como alvo militar (02/11). */
  hp: 160,
  /** Manutenção: cada célula de rodovia conta como esta fração de uma célula de estrada (mais barata de manter). */
  upkeepCells: 0.5,
};

/**
 * Vitórias alternativas (lote 2, item 15), além de destruir o QG: territorial (controlar a maior
 * parte do território reivindicado por um tempo) e política (o rival em colapso de estabilidade).
 */
export const VICTORY = {
  /** Fração de todo o território reivindicado no mapa. */
  territoryShare: 0.7,
  territorySeconds: 240,
  /** Estabilidade nacional abaixo deste valor por `politicalDays` dias derruba o governo. */
  politicalStability: 10,
  politicalDays: 60,
};

/** Programa Espacial: contagem regressiva e subida do foguete (s). */
export const SPACE = { countdownSeconds: 10, ascentSeconds: 9 };

/**
 * Cidades (prefeituras, estilo Rise of Nations): distância mínima entre prefeituras e QGs, raio em
 * que os edifícios ficam vinculados à cidade e vida com que a prefeitura capturada passa ao novo dono.
 */
/**
 * Capital e domínio terrestre (05/12):
 * - QG e prefeitura só caem com infantaria de quem está em guerra com o dono a até `holdCells` (míssil, nuke, avião,
 *   drone e artilharia deixam com 1 de vida; para dominar é preciso pôr gente no chão).
 * - QG caído com o dono ainda tendo tropas ou prefeituras: a capital fica ocupada por `fallSeconds`; se as tropas do
 *   dono voltarem para perto e não houver infantaria inimiga em volta, ele a retoma (com `retakeHpFrac` da vida);
 *   senão, ao fim do prazo, é eliminado.
 */
export const CAPITAL = { holdCells: 6, fallSeconds: 180, retakeHpFrac: 0.25 };

export const CITY = {
  spacingCells: 10,
  radiusCells: 8,
  captureHpFrac: 0.3,
  /**
   * Colonizar (16/11, pedido do usuário: "chega em uma ilha desabitada e não pode colonizar"): a prefeitura pode ser
   * erguida em terra neutra (nunca na de outra nação) com uma tropa ou navio próprio a até tantas células da obra; pronta,
   * a fronteira dela se forma em volta como em qualquer cidade.
   */
  colonyRangeCells: 8,
};

/**
 * Caravanas internas (lote 2, item 6 de docs/BALANCEAMENTO_E_PROGRESSAO.md): cada prefeitura pronta
 * mantém um caminhão de carga indo e voltando até o Centro de Comando. Cada chegada rende
 * suprimentos proporcionais ao comprimento da rota; a estrada acelera a viagem e tropas ou torres
 * de quem está em guerra com o dono destroem a caravana no caminho.
 */
export const CARAVAN = {
  /** Velocidade (mundo/s) fora da estrada; na estrada, × ROAD.convoyMul. */
  speed: 3.2,
  /** Suprimentos por unidade de mundo da rota, entregues a cada chegada (em qualquer ponta). */
  suppliesPerWorld: 0.3,
  /** Descarga parada em cada ponta. */
  unloadSeconds: 4,
  /** Depois de destruída, uma nova caravana sai do QG após este tempo. */
  respawnSeconds: 45,
  /** Sem rota (território inimigo no caminho), tenta de novo após este tempo. */
  retrySeconds: 5,
};

/** Distância máxima (células, centro a centro) entre um poço e um tanque de petróleo válido. */
export const OIL_TANK_RANGE = 9;

const NONE = { workers: 0, housing: 0, storage: {}, upkeep: {}, territoryRadius: 0, territoryWeight: 1 } as const;

/**
 * Arame farpado da Grande Guerra (24/12, docs/INFANTARIA_EPOCA.md): velocidade de quem atravessa (o inimigo a pé quase para;
 * roda também se enrosca; os do próprio lado conhecem as passagens), peso no caminho e o tempo que um tanque leva para esmagar.
 */
export const WIRE = { footMul: 0.22, wheelMul: 0.35, tankMul: 0.7, ownMul: 0.75, enemyPathCost: 5, ownPathCost: 1.4, crushSeconds: 0.35 } as const;

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  hq: {
    ...NONE,
    label: 'Centro de Comando',
    cost: {},
    buildSeconds: 0,
    // 14/12: +350 (pedido do usuário; o centro de comando caía rápido demais)
    maxHp: 1850,
    size: 3,
    income: { supplies: 1.5 },
    sight: 14,
    weapon: { damage: 14, range: 9, cooldown: 1.5 },
    territoryRadius: 13,
    territoryWeight: 1.5,
    housing: 20,
    storage: { supplies: 1500, food: 300, wood: 300, stone: 300, iron: 200, oil: 200, coal: 300, diamond: 60, jade: 60 },
    buildable: false,
    description: 'Sede do governo no teatro: forma cidadãos, abriga 20 habitantes, guarda suprimentos e projeta o maior território. Se for destruído, a operação está perdida.',
  },
  barracks: {
    ...NONE,
    label: 'Base Militar',
    cost: { wood: 100, stone: 30 },
    buildSeconds: 15,
    maxHp: 600,
    size: 2,
    income: {},
    sight: 9,
    territoryRadius: 5,
    workers: 2,
    buildable: true,
    description: 'Base de forças terrestres: treina infantaria (cada soldado sai da força de trabalho). Amplia levemente a fronteira.',
    hotkey: 'B',
  },
  factory: {
    ...NONE,
    label: 'Fábrica de Veículos',
    cost: { wood: 120, stone: 150, supplies: 100 },
    buildSeconds: 25,
    maxHp: 900,
    size: 3,
    income: {},
    sight: 9,
    territoryRadius: 5,
    workers: 4,
    buildable: true,
    description: 'Produz veículos blindados, tanques e artilharia (consome ferro). Cada veículo exige uma tripulação.',
    hotkey: 'N',
  },
  farm: {
    ...NONE,
    label: 'Fazenda',
    cost: { wood: 60 },
    buildSeconds: 10,
    maxHp: 300,
    size: 2,
    income: {},
    gather: { resource: 'food', terrain: Terrain.Fertile, radius: 2, maxCells: 8, minCells: 3, ratePerCell: 0.53 }, // raio 2 (05/11): com 3 os campos ficavam longe da sede
    sight: 7,
    workers: 6,
    buildable: true,
    description: 'Cultiva o solo fértil ao redor (renovável). A comida vai para silos; pausa com os silos cheios.',
    hotkey: 'C',
  },
  sawmill: {
    ...NONE,
    label: 'Serraria',
    cost: { supplies: 60 },
    buildSeconds: 10,
    maxHp: 350,
    size: 2,
    income: {},
    gather: { resource: 'wood', terrain: Terrain.Forest, radius: 4, maxCells: 10, minCells: 3, ratePerCell: 0.44 },
    sight: 7,
    workers: 6,
    buildable: true,
    description: 'Explora uma floresta (pequena: 1 serraria; média: 2; grande: 3). A madeira é finita e vai para os armazéns.',
    hotkey: 'M',
  },
  quarry: {
    ...NONE,
    label: 'Pedreira',
    cost: { wood: 80 },
    buildSeconds: 12,
    maxHp: 400,
    size: 2,
    income: {},
    gather: { resource: 'stone', terrain: Terrain.Rock, radius: 3, maxCells: 8, minCells: 2, ratePerCell: 0.5 },
    sight: 7,
    workers: 6,
    buildable: true,
    description: 'Extrai pedra de uma formação rochosa (limite de pedreiras pelo tamanho da formação). Finita.',
    hotkey: 'P',
  },
  mine: {
    ...NONE,
    label: 'Mina',
    cost: { wood: 80, supplies: 40 },
    buildSeconds: 14,
    maxHp: 450,
    size: 2,
    income: {},
    gather: { resource: 'iron', terrain: Terrain.Ore, radius: 2, maxCells: 6, minCells: 2, ratePerCell: 0.7 },
    sight: 7,
    workers: 6,
    buildable: true,
    description: 'Extrai ferro e carvão de veios de minério nas montanhas. Ferro para veículos, carvão para as termelétricas. Finito.',
    hotkey: 'J',
  },
  oil_well: {
    ...NONE,
    label: 'Poço de Petróleo',
    cost: { wood: 80, stone: 60 },
    buildSeconds: 14,
    maxHp: 450,
    size: 2,
    income: {},
    gather: { resource: 'oil', terrain: null, radius: 0, maxCells: 1, minCells: 1, ratePerCell: 3.6 },
    sight: 7,
    workers: 4,
    buildable: true,
    description: `Construído sobre uma jazida (finita). Só opera com um Tanque de Petróleo com espaço a até ${9} células.`,
    hotkey: 'O',
  },
  // petróleo no mar (3.6.0, docs/PETROLEO_NO_MAR_E_ENERGIA.md)
  oil_platform: {
    ...NONE,
    label: 'Plataforma de Petróleo',
    requiresTech: 'naval_logistics',
    cost: { wood: 60, stone: 60, iron: 140, supplies: 60 },
    buildSeconds: 26,
    maxHp: 900,
    size: 2,
    income: {},
    gather: { resource: 'oil', terrain: null, sea: true, radius: 0, maxCells: 1, minCells: 1, ratePerCell: 5.4 },
    sight: 11,
    workers: 5,
    upkeep: { supplies: 0.06 },
    opUsd: 6_000,
    offshore: true,
    buildable: true,
    description:
      'Construída no mar, sobre um campo de petróleo (finito). Pede um Porto pronto e, fora das suas águas, um navio seu por perto. Rende 50% mais que um poço, com gerador próprio, e manda o óleo de navio para qualquer Tanque de Petróleo seu. Ponto de disputa: navios, aviões e mísseis a derrubam, e o campo volta a ficar livre.',
  },
  tower: {
    ...NONE,
    label: 'Torre de Vigilância',
    cost: { stone: 100, wood: 40 },
    buildSeconds: 12,
    maxHp: 500,
    size: 1,
    income: {},
    sight: 15,
    weapon: { damage: 10, range: 13, cooldown: 1.2 },
    territoryRadius: 8,
    territoryWeight: 1.2,
    buildable: true,
    description: 'Amplia visão e fronteira (como fortes e torres de fronteira) e defende a área.',
    hotkey: 'K',
  },
  refinery: {
    ...NONE,
    label: 'Refinaria',
    requiresTech: 'oil_refining',
    cost: { wood: 80, stone: 100, iron: 80 },
    buildSeconds: 28,
    maxHp: 550,
    size: 2,
    income: {},
    sight: 5,
    workers: 3,
    upkeep: { supplies: 0.05 },
    buildable: true,
    process: { from: 'oil', to: 'fuel', rate: 0.6, supplies: 0.35 },
    description: 'Cadeia produtiva: com trabalhadores, transforma petróleo em combustível (0,6/s) e ainda rende 0,35 suprimento/s. O combustível substitui o petróleo na produção de veículos e aeronaves (cada unidade poupa 2 de petróleo). Alvo estratégico. Também pode gerar até 30 de energia, queimando óleo no lugar de refinar.',
  },
  steel_mill: {
    ...NONE,
    label: 'Siderúrgica',
    requiresTech: 'steelmaking',
    cost: { wood: 80, stone: 120, iron: 60 },
    buildSeconds: 28,
    maxHp: 600,
    size: 2,
    income: {},
    sight: 5,
    workers: 3,
    upkeep: { supplies: 0.05 },
    buildable: true,
    process: { from: 'iron', to: 'steel', rate: 0.5, supplies: 0.35 },
    description: 'Cadeia produtiva: com trabalhadores, transforma ferro em aço (0,5/s) e ainda rende 0,35 suprimento/s. O aço substitui o ferro na produção dos blindados (cada unidade poupa 2 de ferro). Alvo estratégico.',
  },
  hospital: {
    ...NONE,
    label: 'Hospital',
    requiresTech: 'public_health',
    cost: { wood: 60, stone: 80, supplies: 60 },
    buildSeconds: 20,
    maxHp: 450,
    size: 2,
    income: {},
    sight: 6,
    workers: 2,
    upkeep: { supplies: 0.06 },
    buildable: true,
    service: 'health',
    description: `Serviço com raio de ${SERVICES_RADIUS} células: tropas próprias na área recuperam vida aos poucos e moradias cobertas dão aprovação.`,
  },
  school: {
    ...NONE,
    label: 'Escola',
    cost: { wood: 70, stone: 50, supplies: 40 },
    buildSeconds: 18,
    maxHp: 400,
    size: 2,
    income: {},
    sight: 5,
    workers: 2,
    upkeep: { supplies: 0.05 },
    buildable: true,
    service: 'education',
    knowledge: KNOWLEDGE.school,
    perCity: 1,
    description: `Forma ${KNOWLEDGE.school.toString().replace('.', ',')} ponto de conhecimento por segundo (com os 2 professores e luz), que paga as pesquisas. Uma por cidade. Serviço com raio de ${SERVICES_RADIUS} células: coletas cobertas rendem 10% a mais, tropas formadas em quartéis e fábricas cobertos saem como Veteranas e moradias cobertas dão aprovação.`,
  },
  university: {
    ...NONE,
    label: 'Universidade',
    requiresTech: 'higher_education',
    cost: { wood: 150, stone: 160, supplies: 120 },
    buildSeconds: 30,
    maxHp: 650,
    size: 3,
    income: {},
    sight: 6,
    workers: 4,
    upkeep: { supplies: 0.08 },
    buildable: true,
    knowledge: KNOWLEDGE.university,
    perCity: 1,
    description: `Campus de pesquisa e ensino superior: ${KNOWLEDGE.university.toString().replace('.', ',')} ponto de conhecimento por segundo (com os 4 pesquisadores e luz). Uma por cidade.`,
  },
  eucalyptus_forest: {
    ...NONE,
    label: 'Floresta de Eucalipto',
    cost: { supplies: 90, wood: 40, stone: 30 },
    buildSeconds: 20,
    maxHp: 300,
    size: 2,
    income: {},
    gather: { resource: 'wood', terrain: Terrain.Plains, radius: 3, maxCells: 10, minCells: 4, ratePerCell: 0.12 },
    sight: 6,
    workers: 4,
    buildable: true,
    requiresTech: 'silviculture',
    perCity: 1,
    description: 'Planta eucalipto na planície ao redor, como a fazenda planta trigo, e tem serraria própria: madeira devagar, mas sem acabar. Uma por cidade. Ao lado dela cabe um Forno de Carvão Vegetal.',
  },
  charcoal_kiln: {
    ...NONE,
    label: 'Forno de Carvão Vegetal',
    cost: { stone: 70, wood: 30 },
    buildSeconds: 14,
    maxHp: 260,
    size: 1,
    income: {},
    sight: 4,
    workers: 2,
    buildable: true,
    requiresTech: 'silviculture',
    convert: { from: 'wood', to: 'coal', ratio: 2, rate: 0.25 },
    nearType: { type: 'eucalyptus_forest', cells: 3 },
    perCity: 1,
    description: 'Queima 2 de madeira para cada 1 de carvão (0,25 de carvão por segundo com os 2 forneiros e luz). Fica a até 3 células da Floresta de Eucalipto.',
  },
  underground_mine: {
    ...NONE,
    label: 'Mina Subterrânea',
    cost: { wood: 80, stone: 60, iron: 70, supplies: 80 },
    buildSeconds: 26,
    maxHp: 500,
    size: 2,
    income: {},
    sight: 5,
    workers: 4,
    upkeep: { supplies: 0.05 },
    buildable: true,
    requiresTech: 'underground_mining',
    output: { stone: 0.3, iron: 0.15, coal: 0.12 },
    perCity: 1,
    description: 'Poço vertical em qualquer lugar do território, sem depósito: tira um pouco de pedra (0,3/s), ferro (0,15/s) e carvão (0,12/s) sem acabar. Precisa de luz (bombas e elevador). Uma por cidade.',
  },
  police_station: {
    ...NONE,
    label: 'Delegacia',
    requiresTech: 'public_security',
    cost: { wood: 50, stone: 60, supplies: 40 },
    buildSeconds: 15,
    maxHp: 450,
    size: 1,
    income: {},
    sight: 7,
    workers: 1,
    upkeep: { supplies: 0.04 },
    buildable: true,
    service: 'security',
    description: `Serviço com raio de ${SERVICES_RADIUS} células: moradias cobertas dão aprovação e os protestos pesam menos na estabilidade; a viatura vigia a área (visão de 7 células).`,
  },
  house: {
    ...NONE,
    label: 'Casa',
    cost: { wood: 40, stone: 20 },
    buildSeconds: 8,
    maxHp: 250,
    size: 1,
    income: {},
    sight: 5,
    territoryRadius: 3,
    housing: 10,
    buildable: true,
    description: '+10 de capacidade populacional. Expande um pouco a fronteira.',
    hotkey: 'U',
  },
  residential: {
    ...NONE,
    label: 'Prédio Residencial',
    requiresTech: 'urban_planning',
    cost: { wood: 120, stone: 120, supplies: 80 },
    buildSeconds: 20,
    maxHp: 600,
    size: 2,
    income: {},
    sight: 6,
    territoryRadius: 4,
    housing: 20,
    upkeep: { supplies: 0.25 },
    buildable: true,
    description: '+20 de capacidade populacional. Manutenção de 0,25 suprimento/s; sem pagamento, não abriga ninguém.',
    hotkey: 'I',
  },
  warehouse: {
    ...NONE,
    label: 'Armazém de Recursos',
    cost: { wood: 50, stone: 60 },
    buildSeconds: 12,
    maxHp: 500,
    size: 3,
    income: {},
    sight: 6,
    storage: { wood: 1000, stone: 1000, iron: 1000, coal: 1000, jade: 300 },
    buildable: true,
    description: 'Guarda madeira, pedra, ferro e carvão (1000 de cada). Destruído, o excedente acima da capacidade restante se perde.',
    hotkey: 'R',
  },
  silo: {
    ...NONE,
    label: 'Silo',
    cost: { wood: 80, stone: 20 },
    buildSeconds: 10,
    maxHp: 300,
    size: 2,
    income: {},
    sight: 5,
    storage: { food: 1000 },
    buildable: true,
    description: 'Guarda 1000 de comida. Fazendas pausam quando todos os silos estão cheios.',
    hotkey: 'L',
  },
  coal_plant: {
    ...NONE,
    label: 'Termelétrica a Carvão',
    cost: { stone: 90, iron: 50, wood: 50 },
    buildSeconds: 26,
    maxHp: 650,
    size: 2,
    income: {},
    sight: 6,
    upkeep: { supplies: 0.02 },
    buildable: true,
    description:
      'Gera 24 de energia queimando carvão (até 0,5 por segundo, conforme a carga). Barata e forte, mas depende das minas. A energia anda pelas estradas: construções a até 4 células da estrada, de uma usina ou do Centro de Comando recebem luz.',
  },
  wind_farm: {
    ...NONE,
    label: 'Parque Eólico',
    requiresTech: 'wind_power',
    cost: { iron: 90, stone: 30, supplies: 60 },
    buildSeconds: 22,
    maxHp: 380,
    size: 2,
    income: {},
    sight: 6,
    buildable: true,
    description: 'Três turbinas: até 12 de energia, sem combustível, variando com o vento (de 35% a 130%). Sobe até o nível 5 (+40% de geração por nível).',
  },
  solar_farm: {
    ...NONE,
    label: 'Usina Solar',
    requiresTech: 'solar_power',
    cost: { iron: 120, stone: 40, supplies: 120 },
    buildSeconds: 24,
    maxHp: 380,
    size: 2,
    income: {},
    sight: 5,
    buildable: true,
    description: 'Painéis solares: até 18 de energia de dia (40% a mais a partir da Era Digital), nada à noite. Sem combustível. Sobe até o nível 5 (+40% de geração por nível).',
  },
  oil_tank: {
    ...NONE,
    label: 'Tanque de Petróleo',
    cost: { stone: 60, iron: 30 },
    buildSeconds: 10,
    maxHp: 350,
    size: 2,
    income: {},
    sight: 5,
    storage: { oil: 800 },
    buildable: true,
    description: `Guarda 800 de petróleo, com estoque próprio. Poços a até ${OIL_TANK_RANGE} células enchem o tanque; se for destruído, o petróleo dele se perde.`,
    hotkey: 'Y',
  },
  market: {
    ...NONE,
    label: 'Terminal Comercial',
    requiresTech: 'foreign_trade',
    cost: { wood: 80, stone: 60, supplies: 60 },
    buildSeconds: 14,
    maxHp: 450,
    // 02/11: 3×3 (o caminhão de carga parecia maior que o terminal)
    size: 3,
    income: {},
    sight: 6,
    upkeep: { supplies: 0.05 },
    buildable: true,
    description: 'Habilita o comércio (anúncios e contratos com as outras nações e o mercado mundial, no painel Nação → Comércio) e despacha os caminhões de carga pela estrada ou rodovia. Cada terminal opera 2 caminhões ao mesmo tempo. Mercado interno: vende comida, madeira, pedra, ferro, petróleo e carvão por suprimentos (o preço cai com as vendas e se recupera com o tempo).',
    hotkey: 'K',
  },
  port: {
    ...NONE,
    label: 'Porto',
    requiresTech: 'naval_logistics',
    cost: { wood: 120, stone: 100, iron: 40 },
    buildSeconds: 18,
    maxHp: 600,
    size: 2,
    income: {},
    sight: 8,
    upkeep: { supplies: 0.08 },
    buildable: true,
    nearWater: true,
    description: 'Construído na margem da água. Despacha e recebe as cargas do comércio por navio (600 por viagem) e produz o Navio de Transporte, que leva tropas pelo mar até outra costa.',
  },
  rail_station: {
    ...NONE,
    label: 'Estação Ferroviária',
    cost: { wood: 100, stone: 80, iron: 80 },
    buildSeconds: 16,
    maxHp: 500,
    size: 2,
    income: {},
    sight: 6,
    upkeep: { supplies: 0.06 },
    buildable: false,
    description: 'Removida em 02/11 (o jogo não tem mais trens nem ferrovias); só segue de pé em partidas salvas antes disso, sem função.',
  },
  airbase: {
    ...NONE,
    label: 'Base Aérea',
    requiresTech: 'military_aviation',
    cost: { wood: 100, stone: 150, iron: 120, supplies: 100 },
    buildSeconds: 24,
    maxHp: 900,
    size: 5,
    income: {},
    sight: 10,
    workers: 4,
    upkeep: { supplies: 0.1, oil: 0.03 },
    territoryRadius: 4,
    buildable: true,
    description:
      'Pista, hangar (4 aeronaves), torre de controle e combustível. Produz caças, aviões de reconhecimento e cargueiros; cada aeronave exige um piloto (recruta), consome petróleo por missão e manutenção. Também serve de terminal para o comércio aéreo.',
  },
  aa_battery: {
    ...NONE,
    label: 'Bateria Antiaérea',
    requiresTech: 'air_defense',
    cost: { stone: 60, iron: 90, supplies: 40 },
    buildSeconds: 14,
    maxHp: 450,
    size: 1,
    income: {},
    sight: 12,
    upkeep: { supplies: 0.04 },
    buildable: true,
    description: 'Defesa contra aeronaves e mísseis num raio de 12: cada bateria dá 25% de chance de derrubar cada aeronave inimiga e 20% de interceptar um míssil (com teto). Não dispara contra tropas.',
  },
  research_center: {
    ...NONE,
    label: 'Centro de Pesquisa Militar',
    cost: { wood: 120, stone: 120, iron: 60 },
    buildSeconds: 30,
    maxHp: 650,
    size: 2,
    income: {},
    sight: 8,
    workers: 3,
    upkeep: { supplies: 0.08 },
    territoryRadius: 4,
    buildable: true,
    description:
      'Laboratórios e campo de provas: pesquisa armamentos que liberam tropas novas (antitanque, antiaérea móvel, forças especiais, lança-foguetes, tanque moderno). A pesquisa anda com os 3 pesquisadores e acelera com o orçamento nacional de P&D. Melhorias liberam as pesquisas mais avançadas.',
    hotkey: 'T',
  },
  city_hall: {
    ...NONE,
    label: 'Prefeitura',
    cost: { wood: 200, stone: 120, supplies: 150 },
    buildSeconds: 35,
    maxHp: 1200,
    size: 2,
    income: { supplies: 1 },
    sight: 11,
    territoryRadius: 10,
    territoryWeight: 1.4,
    housing: 10,
    storage: { supplies: 400, food: 200, wood: 200, stone: 200 },
    buildable: true,
    description:
      'Funda uma cidade com o nome de uma cidade real do seu país: amplia bastante a fronteira, abriga 10, guarda recursos e rende suprimentos. Fica a pelo menos 10 células de outra prefeitura ou do QG. Se um inimigo a destruir, ele toma a cidade e os edifícios dela num raio de 8 células. Funciona como um QG secundário: pronta, forma cidadãos e abre o menu de construção. Ligada ao Centro de Comando por uma estrada contínua, mantém uma caravana indo e voltando por ela: cada chegada rende suprimentos (mais com rota longa).',
    hotkey: 'G',
  },
  nuclear_plant: {
    ...NONE,
    label: 'Usina Nuclear',
    requiresTech: 'nuclear_power',
    cost: { stone: 600, iron: 500, supplies: 500, oil: 200 },
    buildSeconds: 240,
    maxHp: 2200,
    size: 3,
    income: { supplies: 4 },
    sight: 8,
    workers: 4,
    upkeep: { supplies: 0.1 },
    territoryRadius: 5,
    buildable: true,
    project: { usdShare: 0.4, effect: '150 de energia, +4 suprimentos/s e obras 10% mais rápidas; +5% na receita do país', growth: 0.5 },
    description: 'Grande Projeto Nacional: energia firme para a nação. Gera 150 de energia, +4 suprimentos/s, obras 10% mais rápidas e +5% na receita do país. Um por nação.',
  },
  network_5g: {
    ...NONE,
    label: 'Rede 5G Nacional',
    requiresTech: 'telecom_5g',
    cost: { iron: 400, supplies: 400, stone: 200, oil: 100 },
    buildSeconds: 200,
    maxHp: 1200,
    size: 2,
    income: {},
    sight: 18,
    workers: 2,
    upkeep: { supplies: 0.08 },
    territoryRadius: 6,
    buildable: true,
    project: { usdShare: 0.35, effect: 'Pesquisa militar 30% mais rápida e +2 de visão para todas as tropas; +4% na receita do país', growth: 0.4 },
    description: 'Grande Projeto Nacional: torre central da rede 5G. Pesquisa militar 30% mais rápida, +2 de visão para todas as tropas e +4% na receita do país. Um por nação.',
  },
  hydro_dam: {
    ...NONE,
    label: 'Hidrelétrica',
    requiresTech: 'hydro_power',
    cost: { stone: 800, iron: 300, supplies: 400 },
    buildSeconds: 220,
    maxHp: 2600,
    size: 3,
    income: { supplies: 2 },
    sight: 8,
    workers: 3,
    upkeep: { supplies: 0.06 },
    territoryRadius: 5,
    buildable: true,
    nearWater: true,
    project: { usdShare: 0.4, effect: '+15% na coleta de todos os recursos e +2 suprimentos/s; +4% na receita do país', growth: 0.4 },
    description: 'Grande Projeto Nacional: barragem e casa de força na margem da água. +15% na coleta de todos os recursos, +2 suprimentos/s e +4% na receita do país. Um por nação.',
  },
  financial_center: {
    ...NONE,
    label: 'Centro Financeiro',
    requiresTech: 'financial_markets',
    cost: { stone: 400, iron: 250, supplies: 600, wood: 200 },
    buildSeconds: 180,
    maxHp: 1400,
    size: 2,
    income: { supplies: 3 },
    sight: 7,
    workers: 3,
    territoryRadius: 6,
    territoryWeight: 1.3,
    buildable: true,
    project: { usdShare: 0.3, effect: 'Receita do país 31% maior (produção e impostos) e +3 suprimentos/s', growth: 0.6 },
    description: 'Grande Projeto Nacional: arranha-céu da bolsa e dos bancos. Receita do país 31% maior (produção e impostos) e +3 suprimentos/s. Um por nação.',
  },
  airship_hangar: {
    ...NONE,
    label: 'Hangar de Zepelins',
    requiresTech: 'military_aviation',
    cost: { wood: 350, stone: 250, iron: 400, supplies: 350 },
    buildSeconds: 120,
    maxHp: 1800,
    size: 6,
    income: {},
    sight: 10,
    workers: 4,
    upkeep: { supplies: 0.1, oil: 0.03 },
    territoryRadius: 4,
    buildable: true,
    project: { usdShare: 0.25, effect: 'Constrói e guarda até 2 zepelins', growth: 0 },
    description:
      'Grande Projeto Nacional: o galpão gigante dos dirigíveis. Constrói e guarda até 2 zepelins, que bombardeiam em várias passagens ou patrulham revelando o mapa. Se o hangar cair, os zepelins que estiverem nele se perdem. Um por nação.',
  },
  mg_nest: {
    ...NONE,
    label: 'Ninho de Metralhadora',
    cost: { wood: 40, stone: 30, iron: 45, supplies: 30 },
    buildSeconds: 10,
    maxHp: 380,
    size: 1,
    income: {},
    sight: 11,
    // a mesma arma da Equipe de Metralhadora
    weapon: UNITS.machine_gun.weapon,
    territoryRadius: 2,
    buildable: true,
    description:
      'Metralhadora pesada fixa atrás de sacos de areia, com dois soldados. É a mesma arma da Equipe de Metralhadora, mas atira para todos os lados, já nasce montada e aguenta bem mais. Segura a infantaria que se aproxima; quase não fere veículos, e a artilharia a derruba de longe.',
  },
  coast_gun: {
    ...NONE,
    label: 'Canhão de Costa',
    cost: { stone: 180, iron: 160, supplies: 80, wood: 40 },
    buildSeconds: 22,
    maxHp: 1100,
    size: 2,
    income: {},
    sight: 19,
    weapon: { damage: 130, range: 20, cooldown: 4 },
    shipsOnly: true,
    nearWater: true,
    territoryRadius: 3,
    buildable: true,
    description:
      'Canhão naval de 6 polegadas (152 mm) num poço de concreto à beira da água. Só atira em navios, e de mais longe que o contratorpedeiro; o encouraçado ainda alcança mais que ele, então use dois ou mais juntos. Não atinge submarinos, tropas nem aviões: proteja a retaguarda.',
  },
  barbed_wire: {
    ...NONE,
    label: 'Arame Farpado',
    cost: { wood: 10, iron: 10 },
    buildSeconds: 4,
    maxHp: 160,
    size: 1,
    income: {},
    sight: 2,
    buildable: true,
    wire: true,
    perNation: 60,
    engineerOutside: true,
    description:
      'Estacas de madeira com arame farpado embolado. A infantaria inimiga que entra nele quase para e vira alvo fácil para as metralhadoras; suas tropas passam sem muito atraso. Tiros de fuzil não miram nele sozinhos; o tanque esmaga e a artilharia abre caminho. Segure o botão e arraste para fazer uma linha. Com um Engenheiro de Combate por perto, pode ser colocado fora do território.',
  },
  space_center: {
    ...NONE,
    label: 'Programa Espacial',
    cost: { supplies: 1500, iron: 1200, stone: 800, wood: 600, oil: 600 },
    buildSeconds: 360,
    maxHp: 2500,
    size: 4,
    income: {},
    sight: 10,
    workers: 6,
    upkeep: { supplies: 0.2, oil: 0.05 },
    territoryRadius: 6,
    buildable: true,
    minHqLevel: 9,
    requiresTech: 'space_technology',
    project: { usdShare: 0.9, effect: 'Lança um satélite: o mapa inteiro fica visível em tempo real (menos minas); +5% na receita do país', growth: 0.5 },
    description:
      'A megaconstrução de fim de partida: plataforma, torre de serviço, foguete e centro de controle. Pronto, autorize o lançamento: o satélite em órbita tira a névoa de guerra do mapa inteiro, em tempo real (só as minas continuam escondidas). Exige o Centro de Comando no nível 9 e a pesquisa Tecnologia espacial.',
  },
  tank_trap: {
    ...NONE,
    label: 'Obstáculo Antitanque',
    cost: { stone: 25, iron: 10 },
    buildSeconds: 6,
    maxHp: 350,
    size: 1,
    income: {},
    sight: 2,
    buildable: true,
    engineerOutside: true,
    description: 'Ouriços de aço e sacos de areia: bloqueiam a passagem de tropas e veículos. Pode ser erguido fora do território, perto de um Engenheiro de Combate.',
  },
  missile_silo: {
    ...NONE,
    label: 'Silo de Mísseis',
    cost: { stone: 160, iron: 200, supplies: 120 },
    buildSeconds: 30,
    maxHp: 700,
    size: 1,
    income: {},
    sight: 4,
    workers: 2,
    upkeep: { supplies: 0.08 },
    buildable: true,
    requiresTech: 'ballistic_missiles',
    description: 'Guarda até 2 mísseis balísticos (produção cara e lenta). Lançar exige pesquisa, guerra com o dono do alvo e uma sequência com confirmação: preparar → autorizar → lançar.',
  },  iron_dome: {
    ...NONE,
    label: 'Domo de Ferro',
    cost: { stone: 180, iron: 260, supplies: 200, oil: 100 },
    buildSeconds: 45,
    maxHp: 900,
    size: 2,
    income: {},
    sight: 8,
    workers: 3,
    upkeep: { supplies: 0.12 },
    buildable: true,
    requiresTech: 'ballistic_missiles',
    description:
      'Bateria de defesa antimíssil (três lançadores, radar e centro de controle): intercepta o míssil balístico comum que cair até 22 de distância, disparando dois interceptadores (90% de acerto). Guarda 4 interceptadores (2 interceptações); cada um é recarregado em 40 s e custa recursos, e entre uma interceptação e outra os lançadores levam 10 s. Não detém o míssil pesado nem a ogiva nuclear.',
  },
  // estátuas dos fundadores (10/12): custo e obra já finais (fora do bloco ECONOMY)
  honor_commander: {
    ...NONE,
    label: 'Estátua do Comandante',
    cost: { stone: 3500, wood: 600, iron: 300, supplies: 400 },
    buildSeconds: 150,
    maxHp: 2000,
    size: 4,
    income: {},
    sight: 6,
    buildable: true,
    honor: { player: 'CommanderChad', boosts: 'barracks' },
    description: `Monumento à comandante de espada e escudo erguidos. Uma por nação. Área de ${HONOR_RADIUS} células: casas e comércios surgem mais rápido em volta, e a Base Militar coberta treina tropas 20% mais rápido, 30% mais barato e com 10% a mais de vida.`,
  },
  honor_knight: {
    ...NONE,
    label: 'Estátua do Cavaleiro',
    cost: { stone: 3500, wood: 600, iron: 300, supplies: 400 },
    buildSeconds: 150,
    maxHp: 2000,
    size: 4,
    income: {},
    sight: 6,
    buildable: true,
    honor: { player: 'Fireknight886', boosts: 'factory' },
    description: `Monumento ao cavaleiro de lança em riste no cavalo empinado. Uma por nação. Área de ${HONOR_RADIUS} células: casas e comércios surgem mais rápido em volta, e a Fábrica de Veículos coberta produz 20% mais rápido, 30% mais barato e com 10% a mais de vida.`,
  },
  honor_seaman: {
    ...NONE,
    label: 'Estátua de Poseidon',
    cost: { stone: 3500, wood: 600, iron: 300, supplies: 400 },
    buildSeconds: 150,
    maxHp: 2000,
    size: 4,
    income: {},
    sight: 6,
    buildable: true,
    honor: { player: 'SeaMan', boosts: 'port' },
    description: `Monumento ao deus dos mares com o tridente, sobre as ondas. Uma por nação. Área de ${HONOR_RADIUS} células: casas e comércios surgem mais rápido em volta, e o Porto coberto produz navios 20% mais rápido, 30% mais barato e com 10% a mais de vida.`,
  },
  // recursos de luxo (2.5.0, sugestão de CommanderChad; docs/DIAMANTES_E_JADE.md)
  diamond_mine: {
    ...NONE,
    label: 'Mina de Diamante',
    cost: { wood: 120, stone: 160, iron: 100, supplies: 80 },
    buildSeconds: 22,
    maxHp: 600,
    size: 2,
    income: {},
    gather: { resource: 'diamond', terrain: null, node: 'diamond', radius: 0, maxCells: 1, minCells: 1, ratePerCell: 0.16 },
    sight: 7,
    // cava a céu aberto mecanizada: poucos postos, muita máquina (custo de operação alto)
    workers: 4,
    storage: { diamond: 40 },
    opUsd: 12_000,
    minHqLevel: 2,
    buildable: true,
    description:
      'Construída sobre uma chaminé de kimberlito (finita). Mecanizada: poucos empregos e muita energia. Rende por dia bem mais que um poço de petróleo, mesmo com o cofre cheio, e o diamante guardado ainda pode ser exportado. Fica em terra disputada: quem a derruba leva metade dos diamantes guardados.',
    hotkey: 'X',
  },
  jade_quarry: {
    ...NONE,
    label: 'Pedreira de Jade',
    cost: { wood: 100, stone: 60, supplies: 60 },
    buildSeconds: 18,
    maxHp: 500,
    size: 2,
    income: {},
    gather: { resource: 'jade', terrain: null, node: 'jade', radius: 0, maxCells: 1, minCells: 1, ratePerCell: 0.32 },
    sight: 7,
    // corte e polimento à mão: muitos empregos, pouca máquina
    workers: 10,
    storage: { jade: 150 },
    opUsd: 4_000,
    buildable: true,
    description:
      'Construída sobre um veio de jade (finito). Corte e polimento à mão: muitos empregos e pouca energia. Rende por dia mais que um poço de petróleo, mesmo com o cofre cheio, e o jade guardado ainda pode ser exportado. Quem a derruba leva metade do jade guardado.',
    hotkey: 'V',
  },

};

export const PRODUCTION_QUEUE_LIMIT = 5;
/** Ticks sem progresso antes de replanejar o caminho. */
export const STUCK_TICKS = 20;
export const MAX_REPLANS = 3;
/** Intervalo (ticks) para recalcular caminho de perseguição. */
export const CHASE_REPATH_TICKS = 10;

// ------------------------------------------------------------------ economia (balanceamento)

/**
 * Peso da economia: tudo custa bem mais do que o primeiro protótipo e a coleta é um pouco mais
 * lenta, para que administrar recursos seja o centro do jogo (pedido de balanceamento). Os
 * multiplicadores se aplicam uma vez, sobre os valores de referência acima (arredondados de 5
 * em 5); a armazenagem foi dobrada direto nas definições para caber os custos novos.
 */
/** Grande Projeto Nacional (`BuildingDef.project`). `buildSeconds`: tempo de obra, quando não é o do prédio comum. */
export interface ProjectDef {
  usdShare: number;
  effect: string;
  growth: number;
  buildSeconds?: number;
  /** Nome na partida, quando não é o do prédio comum. */
  label?: string;
}
/**
 * Construções que só na Segunda Grande Guerra são Grande Projeto (25/12, pedido do responsável): o míssil balístico era
 * novidade. No jogo normal seguem comuns. O silo só existe depois da virada (`epochArsenal.ts`).
 */
const PROJECTS_1939: Partial<Record<BuildingType, ProjectDef>> = {
  missile_silo: { usdShare: 0.3, effect: 'Constrói e guarda até 2 foguetes V-2', growth: 0, buildSeconds: 150, label: 'Base de Foguetes V-2' },
};
/** O Grande Projeto deste tipo para uma nação na guerra `war` (`Simulation.warOf`; 0 = jogo normal). */
export const projectOf = (type: BuildingType, war: 0 | 1 | 2 = 0): ProjectDef | undefined => BUILDINGS[type].project ?? (war === 2 ? PROJECTS_1939[type] : undefined);

export const ECONOMY = {
  /**
   * Tempo de obra das construções comuns (1.0: as obras eram rápidas demais; com o dobro, construir volta a ser um risco,
   * como no Rise of Nations). Os Grandes Projetos, já longos, e o obstáculo antitanque, erguido em combate, ficam como estão.
   */
  buildTime: 2,
  /**
   * Exceções ao multiplicador de obra: o centro de pesquisa abre toda a árvore militar, e com o dobro a primeira pesquisa
   * da IA passava dos 13:00 (critério de docs/RECALIBRAGEM_RECURSOS.md).
   */
  buildTimeBy: { research_center: 1.3 } as Partial<Record<BuildingType, number>>,
  units: 2.5,
  recruit: 1.5,
  citizen: 1.25,
  research: 2,
  economicBuildings: 1.6,
  militaryBuildings: 2,
  projects: 1.3,
  /** Coleta: as taxas-base já são as da recalibragem (docs/RECALIBRAGEM_RECURSOS.md). */
  gather: 1,
  /** Aeronaves e mísseis (aplicado em `air.ts`). */
  aircraft: 3,
  aircraftUsd: 2,
  missiles: 2.5,
  /** Avanço de era (aplicado em `eras.ts`). */
  eras: 1.25,
};

export function scaleCostBy(c: Cost, mul: number): Cost {
  const out: Cost = {};
  for (const [r, v] of Object.entries(c) as [ResourceType, number][]) out[r] = Math.max(5, Math.round((v * mul) / 5) * 5);
  return out;
}

/**
 * Prédios que ocupam mais terreno na Grande Guerra (23/12, pedido do responsável): o mapa Europa é bem maior. O tamanho
 * fica no próprio prédio (`Building.size`, só quando difere), então a partida salva de antes segue com o dela.
 */
const EPOCH_SIZE: Partial<Record<BuildingType, number>> = { port: 4, barracks: 3, missile_silo: 4 };
/** Lado (células) de um prédio novo deste tipo na partida. */
export const sizeIn = (type: BuildingType, epoch?: EpochWar): number => (epoch ? EPOCH_SIZE[type] : undefined) ?? BUILDINGS[type].size;
/** Lado (células) de um prédio que já existe. */
export const sizeOf = (b: { type: BuildingType; size?: number }): number => b.size ?? BUILDINGS[b.type].size;

const MILITARY_BUILDINGS: readonly BuildingType[] = ['barracks', 'factory', 'tower', 'mg_nest', 'barbed_wire', 'coast_gun', 'research_center', 'tank_trap', 'aa_battery', 'airbase', 'missile_silo', 'iron_dome'];
for (const u of Object.values(UNITS)) u.cost = scaleCostBy(u.cost, ECONOMY.units);
RECRUIT.cost = scaleCostBy(RECRUIT.cost, ECONOMY.recruit);
CITIZEN.cost = scaleCostBy(CITIZEN.cost, ECONOMY.citizen);
for (const r of Object.values(MILITARY_RESEARCH)) r.cost = scaleCostBy(r.cost, ECONOMY.research);
for (const [type, b] of Object.entries(BUILDINGS) as [BuildingType, BuildingDef][]) {
  if (type === 'hq' || b.honor) continue;
  b.cost = scaleCostBy(b.cost, b.project ? ECONOMY.projects : MILITARY_BUILDINGS.includes(type) ? ECONOMY.militaryBuildings : ECONOMY.economicBuildings);
  if (b.gather) b.gather.ratePerCell = Math.round(b.gather.ratePerCell * ECONOMY.gather * 1000) / 1000;
  if (!b.project && type !== 'tank_trap' && type !== 'barbed_wire') b.buildSeconds = Math.round(b.buildSeconds * (ECONOMY.buildTimeBy[type] ?? ECONOMY.buildTime));
}
MINE.cost = scaleCostBy(MINE.cost, 2);

// ------------------------------------------------------------------ custo crescente

/**
 * Custo crescente (estilo Rise of Nations, docs/RECALIBRAGEM_RECURSOS.md §2.2): cada edifício novo destes tipos custa
 * +18% por edifício do mesmo tipo que o jogador já tem (pronto ou em obra). Destruídos deixam de contar. Ficam de fora
 * o QG, o Centro de Pesquisa, a base aérea, o silo de mísseis e os Grandes Projetos, que já são caros ou únicos, os
 * limitados por cidade (escola, universidade, produções da era 3), a Prefeitura (expansão) e o obstáculo antitanque.
 * 05/11: entram o Porto, a Refinaria, a Siderúrgica, as usinas, o hospital e a delegacia, e o custo passa a ter uma
 * taxa de obra em US$ (`buildingUsd`) que também cresce — senão daria para encher o mapa de portos e pesqueiros.
 */
export const ESCALATING_COST_STEP = 0.18;
export const ESCALATING_BUILDINGS: ReadonlySet<BuildingType> = new Set<BuildingType>([
  'farm',
  'sawmill',
  'quarry',
  'mine',
  'oil_well',
  'oil_platform',
  'house',
  'residential',
  'warehouse',
  'silo',
  'oil_tank',
  'barracks',
  'factory',
  'tower',
  'mg_nest',
  'coast_gun',
  'market',
  'aa_battery',
  'port',
  'refinery',
  'steel_mill',
  'coal_plant',
  'wind_farm',
  'solar_farm',
  'hospital',
  'police_station',
]);

/**
 * Taxa de obra em US$ (05/11), paga do caixa do país ao começar: o primeiro edifício de cada tipo não paga; a partir do
 * segundo, `capUsd × ESCALATING_USD_SHARE × ((1 + passo)^n − 1) / passo`, com n = edifícios do tipo que o jogador já
 * tem. Com o repasse típico de ~US$ 75 mi: o 2º sai por ~US$ 0,3 mi, o 6º por ~US$ 2 mi e o 11º por ~US$ 8 mi.
 */
export const ESCALATING_USD_SHARE = 0.004;
export function buildingUsd(type: BuildingType, existing: number, capUsd: number): number {
  if (existing <= 0 || !ESCALATING_BUILDINGS.has(type) || capUsd <= 0) return 0;
  const k = ((1 + ESCALATING_COST_STEP) ** existing - 1) / ESCALATING_COST_STEP;
  return Math.round((capUsd * ESCALATING_USD_SHARE * k) / 10_000) * 10_000;
}

/** Custo do próximo edifício do tipo, com `existing` edifícios do mesmo tipo já erguidos pelo jogador. */
export function buildingCost(type: BuildingType, existing: number): Cost {
  const base = BUILDINGS[type].cost;
  if (existing <= 0 || !ESCALATING_BUILDINGS.has(type)) return base;
  const mul = (1 + ESCALATING_COST_STEP) ** existing;
  const out: Cost = {};
  for (const [r, v] of Object.entries(base) as [ResourceType, number][]) out[r] = Math.round((v * mul) / 5) * 5;
  return out;
}

/** Edifícios do tipo que o jogador tem (prontos ou em obra), para o custo crescente. */
export function ownedOfType(buildings: Iterable<{ type: BuildingType; owner: number }>, slot: number, type: BuildingType): number {
  let n = 0;
  for (const b of buildings) if (b.owner === slot && b.type === type) n++;
  return n;
}
for (const e of Object.values(ERAS)) e.cost = scaleCostBy(e.cost, ECONOMY.eras);
