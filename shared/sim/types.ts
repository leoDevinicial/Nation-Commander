import type { SpringCause, SpringPhase, SpringSite } from './spring.ts';
import type { Era, EraAdvance } from './eras.ts';
import type { MapType } from './matchMap.ts';
import type { BuildingType, Cost, GemType, Goods, MilitaryResearchId, ProducibleType, ResourceType, Stockpile, Terrain, UnitType } from './config.ts';
import type { SpecId } from './upgrades.ts';
import type { ModId } from './modernization.ts';
import type { MarketResource } from './market.ts';

export type EntityId = number;
/** Índice do jogador na partida (0..n-1). */
export type Slot = number;

/** Posição em unidades de mundo no plano do mapa. */
export interface Vec2 {
  x: number;
  y: number;
}

export interface Cell {
  cx: number;
  cy: number;
}

export type UnitOrder =
  | { kind: 'idle' }
  | { kind: 'move'; target: Vec2 }
  | { kind: 'attackMove'; target: Vec2 }
  | { kind: 'attack'; targetId: EntityId }
  /** Atacar uma célula de estrada ou rodovia inimiga (02/11): só por ordem do jogador, nunca automático. */
  | { kind: 'attackRoad'; cell: number }
  /** Tropa indo embarcar num navio próprio (03/11). */
  | { kind: 'embark'; shipId: EntityId }
  /** Navio indo até a costa para desembarcar a carga perto de `target` (03/11). */
  | { kind: 'unload'; target: Vec2 };

export type UnitActivity = 'idle' | 'moving' | 'chasing' | 'attacking';

export interface Unit {
  kind: 'unit';
  id: EntityId;
  type: UnitType;
  owner: Slot;
  pos: Vec2;
  /** Ângulo em radianos (0 = +x). */
  facing: number;
  hp: number;
  /** Vida máxima atual: base × equipamento do edifício produtor × pacotes instalados. */
  maxHp: number;
  /** Pacotes de modernização instalados (Fase 5): o nível de equipamento desta unidade. */
  mods: ModId[];
  /** Modernização em andamento numa instalação: a unidade fica parada e não dispara. */
  refit: Refit | null;
  /** Espião (23/11): sabotagem em andamento (usina-alvo e ticks já passados ao lado dela; `spring`: a Fonte Central). */
  sabotage?: { targetId: EntityId; ticks: number; spring?: true };
  order: UnitOrder;
  /** Alvo adquirido automaticamente (ordem idle/attackMove). */
  engageId: EntityId | null;
  path: Vec2[];
  pathIndex: number;
  /** Ticks restantes até poder disparar de novo. */
  cooldown: number;
  activity: UnitActivity;
  stuckTicks: number;
  replans: number;
  lastProgressDist: number;
  repathTimer: number;
  /** Por que o último caminho parou antes do fim (lança-foguetes perto de construções inimigas). */
  halt?: 'standoff' | null;
  /**
   * Lança-foguetes (16/12): alvo de quem já recuou uma vez sem ordem (parado ou avançando atacando). Se o alvo segue
   * colado depois do recuo (infantaria que persegue), não foge de novo: fica, em vez de girar e correr sem parar.
   */
  fled?: EntityId | null;
  /** "Parar" (16/12): parada sem recuo automático até a próxima ordem. */
  hold?: boolean;
  /** Sofrendo atrito em território inimigo neste momento (sem linha de suprimento). */
  attrition: boolean;
  /** Abates desta unidade e patente atual (veterania; ausentes = 0). */
  kills?: number;
  rank?: number;
  /** Era do visual da unidade (a do dono quando saiu da fábrica ou foi modernizada). */
  era?: Era;
  /** Antiaérea Móvel do Futuro Próximo: tick a partir do qual pode interceptar outra salva de foguetes. */
  interceptReadyTick?: number;
  /** Sniper (17/12): ticks parado (camuflagem) e tick até o qual o último tiro o deixa visível. */
  still?: number;
  revealUntil?: number;
  /**
   * Obuseiro Rebocado (19/12): montagem da peça em ticks. Positivo: montando (até `towedLayTicks`, quando fica montada e
   * atira); negativo: desmontando (sobe até 0, quando volta a andar). Ausente: em marcha. `aim` é o rumo da carreta
   * montada (o obuseiro moderno só atira em volta dele).
   */
  lay?: number;
  aim?: number;
  /** Navio de transporte (03/11): tropas a bordo (fora do mapa enquanto embarcadas). */
  cargo?: Unit[];
  /** Mísseis de cruzeiro a bordo (Submarino Lançador). */
  missiles?: number;
  /** Descida de paraquedas (C-5): ticks que faltam e total. No ar, a tropa não anda nem atira, mas pode ser atingida. */
  descent?: { left: number; total: number };
  /**
   * Pesqueiro (05/11): porto de origem e etapa do ciclo (indo à área de pesca, pescando, voltando). `ground` é a área
   * da viagem atual; `timer`, os ticks de pesca que faltam; `trips`, viagens feitas (espalha as áreas entre os barcos).
   */
  fishing?: { portId: EntityId; state: 'out' | 'fishing' | 'back'; ground: Vec2 | null; timer: number; trips: number };
}

export interface Refit {
  mod: ModId;
  /** Instalação (base militar ou fábrica) onde o pacote é instalado. */
  facilityId: EntityId;
  remainingTicks: number;
  totalTicks: number;
  /** Materiais e verba pagos — base do reembolso parcial ao cancelar. */
  paid: Cost;
  usd: number;
}

export interface ProductionItem {
  /** Unidade militar (já reservou um recruta como tripulação), cidadão ou recruta. */
  unitType: ProducibleType;
  remainingTicks: number;
  totalTicks: number;
  /** Custo efetivamente pago (com os efeitos do edifício), devolvido integralmente ao cancelar. */
  paid?: Cost;
  /** Pacotes de equipamento do padrão de produção no momento do pedido (já pagos em `paid`). */
  mods?: ModId[];
  /** Bens industriais usados no lugar de parte do custo (devolvidos ao cancelar). */
  goodsPaid?: Partial<Goods>;
  /** Pedido feito na área de uma estátua dos fundadores (10/12): a unidade sai com +10% de vida. */
  honor?: true;
}

/** Obra de melhoria em andamento (Fase 4). */
export interface UpgradeWork {
  toLevel: number;
  /** Especialização escolhida, quando o nível pede uma. */
  spec: SpecId | null;
  builtTicks: number;
  totalTicks: number;
  /** Recursos e verba (US$) pagos — base do reembolso parcial ao cancelar. */
  paid: Cost;
  usd: number;
}

export interface Building {
  kind: 'building';
  id: EntityId;
  type: BuildingType;
  owner: Slot;
  /** Célula do canto superior esquerdo. */
  cell: Cell;
  /** Lado em células, só quando difere do padrão do tipo (`sizeOf`; o porto da Grande Guerra). */
  size?: number;
  /** Centro em unidades de mundo. */
  pos: Vec2;
  hp: number;
  /** 0..1; 1 = concluído. Derivado de `builtTicks` para evitar erro acumulado. */
  progress: number;
  builtTicks: number;
  /** Total de ticks de obra, fixado no início (pesquisas não alteram obras em andamento). */
  buildTicks: number;
  /** Cidadãos na obra agora (0..`BUILDERS.max`); só enquanto `progress < 1`. */
  builders?: number;
  /** Quantos construtores o dono quer na obra (padrão `BUILDERS.max`). */
  builderTarget?: number;
  /** Reparo (05/12): cidadãos consertando o edifício agora e quantos o dono pediu (0..`REPAIR.max`). */
  repairers?: number;
  repairTarget?: number;
  /** Reparo parado por falta de recursos no último segundo. */
  repairStalled?: boolean;
  queue: ProductionItem[];
  rally: Vec2 | null;
  cooldown: number;
  engageId: EntityId | null;
  /** Células de recurso reivindicadas (índices da grade) por edifícios de coleta. */
  claims: number[];
  /** Depósito explorado (null: renovável ou não é edifício de coleta). */
  depositId: number | null;
  /** Trabalhadores alocados e o alvo definido pelo jogador (padrão: todos os postos). */
  workers: number;
  workerTarget: number;
  /** Estoque próprio (tanques de petróleo). */
  stored: number;
  /** Produção fracionária acumulada (mantém inteiros no estoque, sem perda). */
  acc: number;
  /** Fração de carvão acumulada (minas: o carvão sai junto com o ferro). */
  coalAcc?: number;
  /** Acumuladores da produção própria (`BuildingDef.output`) e do conhecimento. */
  outAcc?: Partial<Record<ResourceType, number>>;
  status: BuildingStatus;
  /** Manutenção não paga: o edifício não fornece seus benefícios. */
  unpaid: boolean;
  /** Capital ocupada (05/12): até este tick o dono pode retomá-la; depois, é eliminado. */
  fallenUntil?: number;
  /** Usina sabotada por um espião até este tick (23/11): não gera. */
  sabotagedUntil?: number;
  /** Refinaria queimando óleo para gerar energia em vez de refinar (28/12, `REFINERY_POWER`). */
  generating?: boolean;
  /** Termelétrica convertida queimando Combustível agora (3.6.0, `FUEL_PLANT.restart`). */
  burning?: boolean;
  /** Nível de melhoria (1 = como construído) e especialização (Fase 4). */
  level: number;
  /**
   * Arquitetura evolutiva (18/12, `architecture.ts`): estágio 1..5 (só aparência; casa, residencial, fazenda e escola),
   * a histerese dele, o estilo escolhido pelo dono (fachada, telhado, paleta) e o tick da última troca.
   */
  arch?: number;
  archHold?: number;
  style?: { f: number; r: number; p: number };
  styleTick?: number;
  /** Pontuação do estágio em partes (cidade, investimento, nível), arredondada; só o dono a recebe. */
  archParts?: [number, number, number];
  spec: SpecId | null;
  /** Vida máxima atual (derivada do nível e da especialização). */
  maxHp: number;
  upgrade: UpgradeWork | null;
  /** Pesquisa militar em andamento (Centro de Pesquisa). */
  research?: MilitaryResearchWork | null;
  /** Nome da cidade (prefeituras): uma cidade real do país de quem a fundou. */
  city?: string;
  /** Programa Espacial: lançamento em andamento (contagem e subida). */
  launch?: { phase: 'countdown' | 'ascent'; ticks: number } | null;
}

export interface MilitaryResearchWork {
  id: MilitaryResearchId;
  /** Ticks restantes no ritmo pleno (fracionário: avança com pesquisadores, nível e P&D). */
  remaining: number;
  total: number;
  paid: Cost;
  /** Conhecimento e US$ pagos (02/11), devolvidos em parte ao cancelar. */
  kp?: number;
  usd?: number;
}

/** Por que um edifício não está produzindo (ou 'ok'). */
export type BuildingStatus = 'ok' | 'no_workers' | 'storage_full' | 'no_tank' | 'depleted' | 'outside_territory' | 'unpaid' | 'no_input' | 'no_power';

export type Entity = Unit | Building;

export interface PlayerStats {
  unitsProduced: number;
  unitsLost: number;
  unitsKilled: number;
  structuresBuilt: number;
  structuresLost: number;
  structuresDestroyed: number;
  resourcesGathered: number;
  resourcesSpent: number;
  damageDealt: number;
}

/** Modificadores táticos vindos da camada nacional (pesquisas e logística). */
export interface TacticalModifiers {
  constructionTimeMul: number;
  productionTimeMul: number;
  /** Suprimentos/s enviados pela logística nacional ao teatro. */
  externalIncome: number;
  /** Multiplicador do raio de território (pesquisa de administração territorial). */
  territoryMul: number;
  /** Multiplicador da coleta (bônus declarado da IA no Brutal, decretos, facções). Padrão 1. */
  gatherMul?: number;
  /** Decretos: custo dos recrutas e consumo de comida (padrão 1). */
  recruitCostMul?: number;
  foodUpkeepMul?: number;
  /** Orçamento do país (16/11): Educação → conhecimento das escolas; Saúde → tempo de formar cidadãos (padrão 1). */
  knowledgeMul?: number;
  citizenTimeMul?: number;
  /** Evento global (23/11): colheita das fazendas e combustível gasto por veículos e navios (padrão 1). */
  foodGatherMul?: number;
  fuelMul?: number;
}

export interface PlayerState {
  slot: Slot;
  /** Estoque total. Para petróleo: reserva do QG + soma dos tanques. */
  resources: Stockpile;
  /** Parte do petróleo guardada na reserva do QG (o resto está nos tanques). */
  oilReserve: number;
  /** Cidadãos (força de trabalho: empregados + ociosos). Militares não contam aqui. */
  citizens: number;
  /** Recrutas na reserva militar (alistados no quartel, ainda sem unidade). */
  recruits: number;
  /** Sem comida em estoque para o consumo da população. */
  hungry: boolean;
  /** Acumuladores fracionários de consumo. */
  upkeepAcc: { food: number; supplies: number; oil: number };
  /** Manutenção em atraso por recurso: os edifícios que dependem dela param. */
  unpaidUpkeep: { supplies: boolean; oil: boolean };
  modifiers: TacticalModifiers;
  /** Acumulador fracionário de renda para manter inteiros em `resources`. */
  incomeRemainder: Stockpile;
  defeated: boolean;
  stats: PlayerStats;
  /** Pesquisas militares concluídas (liberam tropas). */
  militaryResearch?: MilitaryResearchId[];
  /** Pontos de conhecimento (02/11): formados em escolas e universidades, pagam as pesquisas. */
  knowledge?: number;
  /**
   * Último disparo contra um edifício deste jogador vindo de um atacante que ele não via
   * (artilharia de longe): de onde veio e quando. A IA usa para a contra-bateria.
   */
  unseenFire?: { tick: number; x: number; y: number } | null;
  /** Satélite em órbita (Programa Espacial): o mapa inteiro fica visível, menos as minas. */
  satellite?: { tick: number } | null;
  /** Era atual (1 = Guerra Fria; ausente = 1) e avanço em andamento no Centro de Comando. */
  era?: Era;
  eraAdvance?: EraAdvance | null;
  /** Bens industriais das cadeias produtivas (combustível e aço). */
  goods?: Goods;
  /** Petróleo devido pelo trecho andado por veículos e navios (cobrado em unidades inteiras; ver `FUEL`). */
  fuelAcc?: number;
  /** Sem petróleo nem combustível: veículos e navios andam a `FUEL.emptySpeedMul` da velocidade. */
  noFuel?: true;
  /** Pressão do mercado interno por recurso vendido (baixa o preço; some com o tempo). */
  marketPressure?: Partial<Record<MarketResource, number>>;
  /** Demanda do mercado interno por recurso comprado (sobe o preço de compra; some com o tempo). */
  marketDemand?: Partial<Record<MarketResource, number>>;
}

/** Jazida de gema (2.5.0): chaminé de kimberlito (diamante) ou veio de jade, âncora de um edifício 2×2. */
export interface GemNode extends Cell {
  gem: GemType;
}

export interface MapData {
  width: number;
  height: number;
  cellSize: number;
  seed: number;
  terrain: Terrain[];
  /** Jazidas de petróleo (célula âncora de um poço 2×2). */
  resourceNodes: Cell[];
  /** Jazidas de gemas (2.5.0): âncora 2×2 de uma Mina de Diamante ou Pedreira de Jade. Ausente nos mapas antigos. */
  gemNodes?: GemNode[];
  /** Campos de petróleo no mar (3.6.0): âncora 2×2 de uma Plataforma de Petróleo. Ausente nos mapas antigos e sem mar. */
  seaNodes?: Cell[];
  spawns: Cell[];
  /** Tipo de mapa da partida (lote 4); ausente nos mapas antigos de dois jogadores. */
  kind?: MapType;
  /** Fonte Central (2.1.0, só no Deserto): bloco no centro exato do mapa (`shared/sim/spring.ts`). */
  spring?: SpringSite;
}

export type SimEvent =
  | {
      type: 'shot';
      tick: number;
      attackerId: EntityId;
      targetId: EntityId;
      from: Vec2;
      to: Vec2;
      damage: number;
      /** Salva de foguetes: quantos saíram e quantos ticks até chegarem (o impacto vem em `salvo_impact`). */
      salvo?: number;
      flightTicks?: number;
      /** Cargas de profundidade do contratorpedeiro (Grande Guerra). */
      depth?: boolean;
    }
  /**
   * Domo de Ferro disparou interceptadores contra o míssil `launchId`: saem da bateria em `pos` depois de `fireDelay` s,
   * voam `flight` s e encontram o míssil (que vai de `from` a `target`) na fração `meet` do voo dele; `hit` diz se o
   * derrubam (a interceptação em si chega no evento `missile` com estado `intercepted`).
   */
  | { type: 'dome'; tick: number; owner: Slot; attacker: Slot; domeId: EntityId; launchId: number; pos: Vec2; from: Vec2; target: Vec2; meet: number; fireDelay: number; flight: number; hit: boolean }
  /** Chegada de uma salva de foguetes: explosões espalhadas na área (dano já aplicado). */
  | { type: 'salvo_impact'; tick: number; owner: Slot; attackerId: EntityId; pos: Vec2; radius: number; rockets: number }
  /** Antiaérea Móvel do Futuro Próximo derrubou `rockets` foguetes de uma salva em voo (dono da antiaérea em `owner`). */
  | { type: 'salvo_intercepted'; tick: number; owner: Slot; aaId: EntityId; attackerId: EntityId; from: Vec2; at: Vec2; rockets: number }
  | { type: 'destroyed'; tick: number; id: EntityId; owner: Slot; entity: 'unit' | 'building'; entityType: string; pos: Vec2; killerOwner: Slot | null }
  | { type: 'construction_started'; tick: number; id: EntityId; owner: Slot; buildingType: BuildingType; pos: Vec2 }
  | { type: 'construction_completed'; tick: number; id: EntityId; owner: Slot; buildingType: BuildingType; pos: Vec2 }
  | { type: 'unit_produced'; tick: number; id: EntityId; owner: Slot; unitType: UnitType; pos: Vec2 }
  | { type: 'military_research_completed'; tick: number; owner: Slot; researchId: MilitaryResearchId; pos: Vec2 }
  | { type: 'under_attack'; tick: number; id: EntityId; owner: Slot; pos: Vec2 }
  | { type: 'player_defeated'; tick: number; slot: Slot }
  | { type: 'citizen_trained'; tick: number; owner: Slot; pos: Vec2 }
  | { type: 'recruit_trained'; tick: number; owner: Slot; pos: Vec2 }
  | { type: 'production_halted'; tick: number; id: EntityId; owner: Slot; buildingType: BuildingType; reason: BuildingStatus; pos: Vec2; /** Armazém cheio: o que a coleta renderia por segundo (28/12). */ rate?: number }
  | { type: 'deposit_depleted'; tick: number; id: EntityId; owner: Slot; buildingType: BuildingType; pos: Vec2 }
  | { type: 'plunder'; tick: number; owner: Slot; from: Slot; resource: GemType; amount: number; kept: number; pos: Vec2 }
  | { type: 'storage_lost'; tick: number; owner: Slot; resource: ResourceType; amount: number; reason: 'destroyed' | 'capacity' | 'attack' }
  | { type: 'shortage'; tick: number; owner: Slot; resource: 'food' | 'supplies' | 'oil' }
  | { type: 'fuel'; tick: number; owner: Slot; state: 'out' | 'ok' }
  | { type: 'upgrade_started'; tick: number; id: EntityId; owner: Slot; buildingType: BuildingType; toLevel: number; spec: SpecId | null; usd: number; pos: Vec2 }
  | { type: 'upgrade_completed'; tick: number; id: EntityId; owner: Slot; buildingType: BuildingType; level: number; spec: SpecId | null; pos: Vec2 }
  | { type: 'upgrade_cancelled'; tick: number; id: EntityId; owner: Slot; buildingType: BuildingType; toLevel: number; pos: Vec2 }
  | { type: 'attrition'; tick: number; owner: Slot; pos: Vec2 }
  | { type: 'modernize_started'; tick: number; id: EntityId; owner: Slot; unitType: UnitType; mod: ModId; usd: number; pos: Vec2 }
  | { type: 'unit_modernized'; tick: number; id: EntityId; owner: Slot; unitType: UnitType; mod: ModId; pos: Vec2 }
  | { type: 'trade_listed'; tick: number; listingId: number; seller: number; kind: 'sale' | 'contract' }
  | { type: 'trade_sold'; tick: number; listingId: number; seller: number; buyer: number; kind: 'sale' | 'contract' }
  | { type: 'contract_update'; tick: number; contractId: number; seller: number; buyer: number; status: string; text: string }
  | { type: 'shipment_delivered'; tick: number; shipmentId: number; contractId: number; seller: number; buyer: number; resource: string; quantity: number; usd: number }
  | { type: 'shipment_lost'; tick: number; shipmentId: number; contractId: number; seller: number; buyer: number; resource: string; quantity: number; reason: string; pos: Vec2; mode: 'road' | 'sea' | 'air' }
  | { type: 'air_mission'; tick: number; owner: Slot; missionId: number; kind: 'strike' | 'recon' | 'paradrop' | 'intercept'; phase: 'launched' | 'result'; text: string; pos: Vec2 }
  /** Virada para 1939: os zepelins saíram de serviço e parte do custo voltou (`works`: o hangar ainda em obra também). */
  | { type: 'airships_retired'; tick: number; owner: Slot; count: number; works: boolean }
  /** `air`: abatida em combate aéreo (a explosão é no ar, longe do alvo). */
  | { type: 'aircraft_lost'; tick: number; owner: Slot; aircraftType: string; pos: Vec2; air?: boolean }
  /** Tiro da antiaérea num zepelim em voo (`hit`: abriu o casco). */
  | { type: 'flak'; tick: number; owner: Slot; victim: Slot; missionId: number; from: Vec2; to: Vec2; hit: boolean }
  /** `bombers`/`dir`: bombardeio em tapete (quantos bombardeiros e o rumo da passagem, em radianos); `airship`: a missão do zepelim que soltou. */
  | { type: 'air_strike'; tick: number; owner: Slot; victim: Slot; buildingType: BuildingType; damage: number; oilLost: number; destroyed: boolean; pos: Vec2; bombers?: number; dir?: number; airship?: number; repeat?: boolean }
  /**
   * Drone de ataque: lançado, ou o fim do voo (impacto no alvo ou no chão, derrubado pela antiaérea, bateria acabou,
   * detonado pelo piloto). `damage`/`kills`: o efeito da ogiva; `controlled`: estava sob controle do jogador.
   */
  /** Capital (QG) ocupada ou retomada (05/12); `deadline` é o tick do fim do prazo. */
  | { type: 'repaired'; tick: number; id: EntityId; owner: Slot; buildingType: BuildingType; pos: Vec2 }
  | { type: 'capital'; tick: number; owner: Slot; by: Slot | null; phase: 'fallen' | 'retaken' | 'needs_ground'; deadline: number; pos: Vec2 }
  | { type: 'sabotage'; tick: number; owner: Slot; victim: Slot; buildingType: BuildingType; pos: Vec2 }
  | { type: 'drone'; tick: number; owner: Slot; droneId: number; phase: 'launched' | 'impact' | 'shot_down' | 'battery' | 'detonated'; pos: Vec2; alt?: number; damage?: number; kills?: number; controlled?: boolean }
  /** Um disparo num combate aéreo entre esquadrilhas (`kill`: derrubou uma aeronave). */
  | { type: 'dogfight'; tick: number; owner: Slot; victim: Slot; missionId: number; targetMissionId: number; from: Vec2; to: Vec2; kill: boolean }
  /** Prefeitura destruída por um inimigo: ele toma a cidade e os edifícios vinculados a ela. */
  /** Mina antitanque: instalada, removida por um engenheiro inimigo ou detonada por um veículo. */
  /** Construções que dependem de luz pararam: rede sem geração suficiente (`supply`) ou longe da malha (`grid`). */
  | { type: 'blackout'; tick: number; owner: Slot; dark: number; reason: 'supply' | 'grid' }
  | { type: 'mine'; tick: number; owner: Slot; state: 'laid' | 'cleared' | 'blast'; by?: Slot; pos: Vec2 }
  /**
   * Vitória alternativa em curso (anunciada a todos): `slot` domina o território ou está em
   * colapso político. `started` abre a contagem, `lost` a interrompe e `won` encerra.
   */
  | { type: 'victory_progress'; tick: number; kind: 'territory' | 'political'; slot: Slot; state: 'started' | 'lost' | 'won' }
  /** Programa Espacial: contagem regressiva, subida do foguete e satélite em órbita. */
  | { type: 'space'; tick: number; owner: Slot; id: EntityId; state: 'countdown' | 'ascent' | 'orbit'; pos: Vec2 }
  /** Avanço de era concluído (ou iniciado / cancelado). */
  | { type: 'era'; tick: number; owner: Slot; era: Era; state: 'started' | 'completed' | 'cancelled'; pos: Vec2 }
  /** Unidade subiu de patente (veterania). */
  | { type: 'unit_promoted'; tick: number; owner: Slot; id: EntityId; unitType: UnitType; rank: number; pos: Vec2 }
  /** Incidente de fronteira: hostilidade limitada e com prazo, sem guerra declarada. */
  | { type: 'border_incident'; tick: number; aggressor: Slot; victim: Slot; untilTick: number; pos: Vec2 | null }
  | { type: 'city_captured'; tick: number; owner: Slot; victim: Slot; id: EntityId; city: string; buildings: number; pos: Vec2 }
  /** Caravana interna destruída por forças inimigas no caminho entre o QG e a prefeitura. */
  | { type: 'caravan_lost'; tick: number; owner: Slot; cityId: EntityId; city: string; pos: Vec2 }
  /** Navio de transporte (03/11): tropas embarcaram / desembarcaram. */
  | { type: 'embarked'; tick: number; owner: Slot; shipId: EntityId; count: number; pos: Vec2 }
  | { type: 'unloaded'; tick: number; owner: Slot; shipId: EntityId; count: number; pos: Vec2 }
  /** Célula de estrada ou rodovia destruída por tropas (02/11). */
  /** Demolição pelo próprio dono (03/11): construção (`buildingType`) ou células de estrada (`roads`). */
  /** Pesqueiro descarregou comida no porto (05/11). */
  | { type: 'fish_landed'; tick: number; owner: Slot; unitId: EntityId; food: number; pos: Vec2 }
  /** Aliança (06/11): tropas a caminho do aliado e recursos enviados a ele (só as duas partes ficam sabendo). */
  | { type: 'ally_aid'; tick: number; from: Slot; to: Slot; units: number }
  | { type: 'gift_sent'; tick: number; from: Slot; to: Slot; items: { resource: string; quantity: number }[]; mode: 'road' | 'sea' | 'air'; freightUsd: number }
  /** Duas nações se encontraram no mapa (06/11): só elas ficam sabendo; `a` foi quem avistou. */
  | { type: 'nations_met'; tick: number; a: Slot; b: Slot }
  | { type: 'demolished'; tick: number; owner: Slot; buildingType?: BuildingType; roads?: number; pos: Vec2 }
  | { type: 'road_destroyed'; tick: number; owner: Slot; by: Slot; cell: number; highway: boolean; pos: Vec2 }
  /**
   * Alerta mundial (03/11), para todos os jogadores: guerra declarada, nova era, pesquisa nuclear e Grande Projeto.
   * Sem posição (não revela onde fica a obra).
   */
  | { type: 'world'; tick: number; kind: 'war' | 'era' | 'nuclear' | 'project'; slot: Slot; other?: Slot; era?: number; buildingType?: BuildingType; phase: 'started' | 'completed' }
  /**
   * Fonte Central (2.1.0): tomada (`owner` = novo dono, `prev` = o anterior), manutenção (`cause`; `by` só no míssil e
   * na ogiva: a sabotagem é anônima) e volta, para todos; `threatened` (começou a ser tomada ou disputada) só ao dono,
   * sem dizer por quem.
   */
  | { type: 'spring'; tick: number; phase: SpringPhase; owner: Slot | -1; prev?: Slot; by?: Slot; cause?: SpringCause; pos: Vec2 }
  /** Tsunami (11/11): ogiva nuclear explodiu na água; a frente anda `speed` (mundo/s) até `radius` pela água. */
  | { type: 'tsunami'; tick: number; owner: Slot; pos: Vec2; speed: number; radius: number }
  | { type: 'missile'; tick: number; owner: Slot; launchId: number; state: string; text: string; from: Vec2; target: Vec2; targetOwner: Slot; gen?: number; nuclear?: boolean; cruise?: boolean; damage?: number; destroyed?: number; casualties?: number }
  | { type: 'modernize_cancelled'; tick: number; id: EntityId; owner: Slot; unitType: UnitType; mod: ModId; reason: 'player' | 'facility_lost'; pos: Vec2 };
