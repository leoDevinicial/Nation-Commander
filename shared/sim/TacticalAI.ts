import { BUILDINGS, recruitsFor, sizeOf, sizeIn, buildingCost, emptyStockpile, Terrain, ROAD, ROAD_STEPS, TUNNEL_TERRAIN, HIGHWAY, CITIZEN, GOODS_TYPES, MINE, OIL_TANK_RANGE, OFFSHORE, emptyGoods, RECRUIT, type ResourceType, POP_ABSOLUTE_CAP, RESOURCE_TYPES, TICK_RATE, UNITS, unitWeapon, deploys, CAPITAL, NAVAL, MILITARY_RESEARCH, militaryResearchBlocker, militaryResearchKnowledge, canAfford, type MilitaryResearchId, type BuildingType, type Cost, type Stockpile, type UnitType } from './config.ts';
import { claimedBy, countClaimable } from './gathering.ts';
import { groundOk } from './placement.ts';
import { reachable } from './MapGen.ts';
import { checkProduce } from './production.ts';
import type { Command } from './commands.ts';
import type { Simulation } from './Simulation.ts';
import type { Building, Cell, Entity, Slot, Unit, Vec2 } from './types.ts';
import type { SpecId } from './upgrades.ts';
import { MOD_IDS, MODS, checkModernize } from './modernization.ts';
import { isGemTrade, REF_PRICE, TRADE, TRADE_RESOURCES, TRANSPORT_MODES, type TradeResource } from './trade.ts';
import { DIPLO } from '../strategic/Diplomacy.ts';
import { DIFFICULTY, armyCeiling, firstAttackTicks, raidingOnly } from './difficulty.ts';
import { ERAS, NEVER, buildingEra, unitEra, type Era } from './eras.ts';
import { AIRCRAFT, MISSILE, isAirfield, type AircraftType } from './air.ts';
import { roadLink } from './caravans.ts';
import { MARKET, MARKET_RESOURCES, marketPrice, type MarketResource } from './market.ts';
import { FUEL_PLANT, isFuelPlant, POWER, POWER_GEN, POWER_USE, powerUse } from './power.ts';
import { SPRING, springCounts } from './spring.ts';
import type { Difficulty } from './difficulty.ts';
import { STAFF, isGun, landOperation, navalGunfire, openOperation, stepOperation, type Operation, type StaffContext, markFront, PACE, underAttack, waveCap } from './warStaff.ts';
import { ZONING } from './zoning.ts';

/** A IA começa a zonear depois da arrancada da economia (6 min): os primeiros lotes vêm entre 8 e 12. */
export const AI_ZONING_FROM_TICK = 6 * 60 * TICK_RATE;

/** Com que frequência a IA reavalia a situação. */
export const AI_THINK_TICKS = TICK_RATE;
/**
 * Primeira ofensiva da IA (dificuldade Normal): depois do preparo, ela forma tropas e ataca nesta hora com o que
 * tiver (cada dificuldade tem a sua, `DifficultyDef.firstAttackMinutes`).
 */
export const AI_FIRST_ATTACK_TICK = firstAttackTicks('normal');
/** Intervalo mínimo entre ondas de ataque (tempo de jogo, dificuldade Normal). */
export const AI_WAVE_COOLDOWN_TICKS = TICK_RATE * 60 * DIFFICULTY.normal.waveCooldownMinutes;
/**
 * Incidentes de fronteira no preparo: a partir de 3 min, a cada 3 min, 2 a 3 tropas da guarnição
 * atacam a borda do território vizinho por 75 s, sem guerra declarada.
 */
export const AI_HARASS_FIRST_TICK = TICK_RATE * 60 * 3;
export const AI_HARASS_EVERY_TICKS = TICK_RATE * 60 * 3;
export const AI_HARASS_SECONDS = 75;
/** Tamanho máximo do exército durante o preparo (defesa da base), salvo se já estiver em guerra (Normal). */
export const AI_PREP_GARRISON = DIFFICULTY.normal.prepGarrison;
/** A IA só começa a melhorar construções depois deste momento (economia básica primeiro). */
export const AI_FIRST_UPGRADE_TICK = TICK_RATE * 120;
/** Sem crescimento do exército por este tempo, a IA ataca com o que tem (mínimo AI_MIN_WAVE). */
export const AI_STALL_TICKS = TICK_RATE * 300;
export const AI_MIN_WAVE = 8;
/** Fácil e Normal, jogo normal: parte do exército que sai numa ofensiva (28/12). */
const AI_WAVE_SHARE = 0.6;
/** Grande Guerra: por este tempo depois de um recuo, a IA prefere outro alvo (se houver um não muito mais longe). */
const AI_REPELLED_TICKS = TICK_RATE * 60 * 8;
/** Prefeituras que a IA ergue quando sobra madeira ou pedra (sem sobra, duas). */
const AI_MAX_CITIES = 6;
/**
 * Mercado interno: a IA guarda pelo menos AI_MARKET_KEEP (ou esta fração do armazém) de cada recurso e vende o resto
 * em lotes (de 100 a 500), um a cada AI_MARKET_EVERY_TICKS, enquanto o preço estiver acima desta fração do cheio.
 */
const AI_MARKET_KEEP = 500;
const AI_MARKET_KEEP_FRACTION = 0.5;
const AI_MARKET_LOT = 100;
/** Comércio entre nações (02/11): a cada 10 s; lote de 100; só compra do mundo com folga no caixa. */
const AI_TRADE_EVERY_TICKS = TICK_RATE * 10;
const AI_TRADE_LOT = 100;
/** Gemas (2.5.0): lote de venda ao mercado mundial. */
const AI_GEM_LOT = { diamond: 8, jade: 20 } as const;
const AI_WORLD_MIN_CAIXA = 20_000_000;
/** Caixa abaixo disto (US$) é aperto (28/12): vende o que tem, ergue o Terminal Comercial e só recruta até o exército mínimo. */
const AI_BROKE_USD = 300_000;
/** Imposto dos cidadãos no aperto: sobe 2 pontos a cada 30 s até o teto e volta ao normal com esta folga no caixa (US$). */
const AI_TAX = { every: TICK_RATE * 30, step: 2, max: 18, reliefUsd: 4_000_000 };
/** Depósitos e comércio: sem lugar perto do QG, a IA procura mais longe dentro do território (células). */
const AI_FAR_SPOT = 22;
const AI_FAR_TYPES: ReadonlySet<BuildingType> = new Set(['market', 'warehouse', 'silo']);
const AI_MARKET_MIN_PRICE = 0.5;
export const AI_MARKET_EVERY_TICKS = TICK_RATE * 5;
/** Ferro do equipamento da infantaria (o mínimo para formar um soldado). */
const AI_INFANTRY_IRON = 5;
/** Tropas que ficam na base quando a onda sai (se a onda passa do mínimo). */
export const AI_HOME_GUARD = 3;
/** Com menos tropas que isto (sem contar o explorador), a IA forma soldados antes das reservas e dos cidadãos. */
export const AI_MIN_DEFENSE = 2;
/** A guarnição mínima vale a partir deste momento (ou já com guerra). */
export const AI_DEFENSE_FROM_TICK = TICK_RATE * 60 * 4;
/** Pontos da ronda do explorador em volta da base (mais o centro do mapa). */
export const AI_SCOUT_POINTS = 6;
/** A IA começa a pesquisa militar depois dos primeiros minutos de economia. */
export const AI_RESEARCH_TICK = TICK_RATE * 240;
/** Gargalo: a IA ergue outra coleta quando a próxima compra demoraria mais que isto (s) com a renda atual. */
export const AI_BOTTLENECK_SECONDS = 30;
/** Gargalo grave: a coleta vem antes até da base militar. */
export const AI_BOTTLENECK_URGENT_SECONDS = 60;
/** Renda de comida (por segundo) abaixo da qual a IA tira um trabalhador de outra coleta para a fazenda. */
export const AI_FOOD_FLOOR = 0.8;
/** Com postos vagos (falta gente), a IA leva trabalhadores para a fazenda enquanto a comida render menos que isto (por segundo). */
export const AI_FOOD_GROWTH = 2;
/** Abaixo do exército mínimo da dificuldade, a IA leva trabalhadores para a fazenda enquanto a comida render menos que isto. */
export const AI_FOOD_MILITARY = 5;
/** Com falta de gente e as fazendas cheias, a IA ergue outra fazenda enquanto a comida render menos que isto. */
export const AI_FOOD_NEW_FARM = 3;
/** Comida que a IA mantém em estoque ao formar cidadãos. */
export const AI_FOOD_RESERVE = 20;
/** Postos vagos nas coletas a partir dos quais falta gente (a próxima coleta espera os cidadãos). */
export const AI_LABOR_SHORT = 4;
/** Coletor de cada recurso e o máximo de coletores ativos de cada tipo. */
const GATHERER_OF: [ResourceType, BuildingType][] = [
  ['food', 'farm'],
  ['wood', 'sawmill'],
  ['stone', 'quarry'],
  ['iron', 'mine'],
  ['oil', 'oil_well'],
];
const GATHERER_MAX: Record<string, number> = { farm: 6, sawmill: 6, quarry: 4, mine: 4, oil_well: 4 };
/** Campo de minas da IA: raio a partir do QG e passo angular do arco. */
const AI_MINE_RADIUS = 15;
const AI_MINE_ARC_STEP = 0.22;
/** Especialização que a IA escolhe em cada classe (determinística). */
const AI_SPEC: Partial<Record<BuildingType, SpecId>> = {
  hq: 'fortified',
  farm: 'intensive',
  sawmill: 'efficient',
  quarry: 'efficient',
  mine: 'efficient',
  oil_well: 'enhanced',
  warehouse: 'capacity',
  silo: 'capacity',
  oil_tank: 'capacity',
  residential: 'dense',
  barracks: 'drill',
  factory: 'volume',
};

/** Primeira onda e crescimento por onda (dificuldade Normal): a pressão sobe ao longo da partida. */
export const AI_FIRST_WAVE = DIFFICULTY.normal.firstWave;

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Força aérea da IA: base aérea a partir de 9 min; reconhecimento a cada 60 s; ataques a cada 45 s. */
export const AI_AIR_TICK = TICK_RATE * 60 * 9;
export const AI_RECON_EVERY_TICKS = TICK_RATE * 60;
export const AI_STRIKE_EVERY_TICKS = TICK_RATE * 45;
/** Alvos preferidos dos ataques aéreos e mísseis (os primeiros da lista primeiro). */
// usinas logo depois da força aérea: sem energia, quartéis, fábricas e pesquisa do inimigo param
const IN_1939_FIRST: MilitaryResearchId[] = ['antitank_weapons', 'rocket_systems', 'special_operations'];
const AIR_TARGETS: BuildingType[] = ['airship_hangar', 'airbase', 'missile_silo', 'coal_plant', 'nuclear_plant', 'hydro_dam', 'refinery', 'steel_mill', 'factory', 'research_center', 'barracks', 'oil_platform', 'diamond_mine', 'jade_quarry', 'oil_well', 'oil_tank', 'mine', 'hq'];

/** Petróleo no mar (3.6.0): plataformas por nação da IA, quem toma o campo, quem ataca a plataforma e o intervalo da patrulha. */
const AI_PLATFORMS = 2;
const AI_COAST_TOWERS = 5;
const SEA_CLAIMERS: readonly UnitType[] = ['frigate', 'transport_ship', 'submarine', 'battleship'];
const SEA_GUNS: readonly UnitType[] = ['frigate', 'submarine', 'battleship'];
const AI_SEA_PATROL_TICKS = TICK_RATE * 120;

/** Força defensiva enviada contra a força inimiga vista perto da base. */
export const AI_DEFENSE_RATIO = 1.5;
/** Contra-bateria: tiro recente (até 10 s), no máximo um grupo a cada 20 s, de até 5 unidades. */
export const AI_COUNTER_FRESH_TICKS = TICK_RATE * 10;
export const AI_COUNTER_COOLDOWN_TICKS = TICK_RATE * 20;
export const AI_COUNTER_GROUP = 5;
/** Estradas até as prefeituras (caravanas só andam por estrada): intervalo mínimo entre obras. */
export const AI_ROAD_COOLDOWN_TICKS = TICK_RATE * 20;
/** Rodovia até os vizinhos (02/11): a cada 30 s, guardando pedra para o resto. */
const AI_HIGHWAY_COOLDOWN_TICKS = TICK_RATE * 30;
const AI_HIGHWAY_STONE_RESERVE = 150;
/** Pedra que a IA mantém depois de pagar uma estrada (para obras e defesas). */
export const AI_ROAD_STONE_RESERVE = 80;
/** Estrada até uma coleta ou usina (+15% de produção): só trechos curtos e com mais pedra de folga. */
export const AI_ROAD_PRODUCTION_MAX_CELLS = 10;
export const AI_ROAD_PRODUCTION_RESERVE = 200;

/** Força aproximada de uma unidade: dano por segundo × vida (raiz, para ficar na escala do custo). */
/**
 * Fonte Central (2.1.0, só no Deserto): a partir de quando a IA disputa, quantas tropas manda para tomar, quantas
 * deixa de guarda quando é dona e a vantagem que exige sobre o inimigo visto lá. Fácil e Normal disputam menos.
 */
export const AI_SPRING: Record<Difficulty, { fromMinutes: number; group: number; guard: number; ratio: number }> = {
  easy: { fromMinutes: 14, group: 2, guard: 1, ratio: 2.5 },
  normal: { fromMinutes: 9, group: 3, guard: 2, ratio: 2 },
  hard: { fromMinutes: 5, group: 4, guard: 3, ratio: 1.5 },
  brutal: { fromMinutes: 3, group: 6, guard: 4, ratio: 1.2 },
};

export function unitStrength(u: Unit): number {
  const w = unitWeapon(u.type, u.era);
  return Math.sqrt((w.damage / w.cooldown) * Math.max(1, u.hp));
}

/**
 * IA tática. Separa avaliação (o que fazer) da execução (comandos), e emite os mesmos
 * comandos que um jogador humano — sem recursos ocultos nem visão total: só reage a
 * inimigos dentro do raio de visão das próprias entidades. Conhece apenas a posição inicial
 * do QG adversário, como um jogador humano conheceria o mapa.
 *
 * Também obedece à regra de guerra formal: não ataca sem guerra declarada. Quando quer atacar,
 * guarda os recursos da mobilização e pede a declaração (`wantsWarWith`), que o servidor valida
 * pelo mesmo caminho do jogador humano.
 */
export interface TacticalAISave {
  waveSize: number | null;
  produced: number;
  attacking: boolean;
  lastWaveTick: number | null;
  wantsWarWith: Slot | null;
  armyPeak?: number;
  peakTick?: number;
  citySite?: { tick: number; ok: boolean } | null;
  lastCounterTick?: number | null;
  lastHarassTick?: number | null;
  lastReconTick?: number | null;
  lastStrikeTick?: number | null;
  lastDroneTick?: number | null;
  lastRoadTick?: number | null;
  lastMarketTick?: number | null;
  scoutLeg?: number;
  /** Ofensivas já abertas (Grande Guerra: o limite de tropas cresce com elas). */
  offensives?: number;
  /** Último país que a fez recuar, e quando (Grande Guerra). */
  repelled?: { slot: Slot; tick: number };
  amphib?: Amphib | null;
  /** Grande Guerra: ofensiva em curso (`warStaff.ts`). */
  op?: Operation | null;
  /** Incursão em curso (28/12): alvo e construções que a IA já tinha derrubado quando ela saiu. */
  raid?: { slot: Slot; razed: number } | null;
}

/** Desembarque em curso (03/11): a onda embarca nos navios, atravessa o mar e desembarca perto do alvo. */
interface Amphib {
  phase: 'boarding' | 'sailing';
  units: number[];
  ships: number[];
  tick: number;
  target: Vec2;
}

/** Vagas de navios de transporte que a IA mantém por onda (cada navio leva 10) e tempos-limite das fases. */
const AI_MAX_SHIPS = 3;
const AI_BOARD_TICKS = TICK_RATE * 75;
const AI_SAIL_TICKS = TICK_RATE * 240;

export class TacticalAI {
  /** Tamanho da próxima onda (null até a primeira avaliação, que lê a dificuldade). */
  private waveSize: number | null = null;
  /** Próximo ponto da ronda do explorador. */
  private scoutLeg = 0;
  private offensives = 0;
  private repelled: { slot: Slot; tick: number } | null = null;
  private raid: { slot: Slot; razed: number } | null = null;
  /** Último incidente de fronteira provocado. */
  private lastHarassTick = -Infinity;
  /** Incidente de fronteira pedido (o servidor abre antes de aplicar as ordens). */
  wantsIncident: { victim: Slot; pos: Vec2 } | null = null;
  private produced = 0;
  private attacking = false;
  private lastWaveTick = -Infinity;
  /** Maior exército desde a última onda e quando foi atingido (detecta produção estagnada). */
  private armyPeak = 0;
  private peakTick = 0;
  /** Último grupo de contra-bateria enviado. */
  private lastCounterTick = -Infinity;
  /** Últimas missões aéreas (reconhecimento e ataque). */
  private lastReconTick = -Infinity;
  private lastStrikeTick = -Infinity;
  private lastDroneTick = -Infinity;
  private lastAirshipTick = -Infinity;
  /** Última obra de estrada (para espaçar as obras). */
  private lastRoadTick = -Infinity;
  /** Última venda no mercado interno. */
  private lastMarketTick = -Infinity;
  /** Último passo de comércio entre nações (02/11). */
  private lastTradeTick = -Infinity;
  private lastTaxTick = -Infinity;
  /** Último trecho de rodovia planejado (02/11). */
  private lastHighwayTick = -Infinity;
  /** País contra o qual a IA quer declarar guerra (lido e processado pelo servidor). */
  wantsWarWith: Slot | null = null;
  /** Desembarque em curso (mapas com ilhas). */
  private amphib: Amphib | null = null;
  /** Ofensiva em curso na Grande Guerra (`warStaff.ts`); null no jogo normal. */
  private op: Operation | null = null;
  /** Células de terra alcançáveis a pé a partir da base e células do mar aberto (cache: o terreno não muda). */
  private landReach: Set<number> | null = null;
  private sea: Set<number> | null = null;
  /** Inimigo além-mar nesta avaliação (ilha pequena: procura lugar para construir mais longe do QG). */
  private islandMode = false;

  constructor(readonly slot: Slot) {}

  /** Memória da IA (ondas e ataque em curso) para salvar a partida. */
  toSave(): TacticalAISave {
    return {
      waveSize: this.waveSize,
      produced: this.produced,
      attacking: this.attacking,
      lastWaveTick: Number.isFinite(this.lastWaveTick) ? this.lastWaveTick : null,
      wantsWarWith: this.wantsWarWith,
      armyPeak: this.armyPeak,
      peakTick: this.peakTick,
      citySite: this.citySite ? { ...this.citySite } : null,
      lastCounterTick: Number.isFinite(this.lastCounterTick) ? this.lastCounterTick : null,
      lastHarassTick: Number.isFinite(this.lastHarassTick) ? this.lastHarassTick : null,
      lastReconTick: Number.isFinite(this.lastReconTick) ? this.lastReconTick : null,
      lastStrikeTick: Number.isFinite(this.lastStrikeTick) ? this.lastStrikeTick : null,
      lastDroneTick: Number.isFinite(this.lastDroneTick) ? this.lastDroneTick : null,
      lastRoadTick: Number.isFinite(this.lastRoadTick) ? this.lastRoadTick : null,
      lastMarketTick: Number.isFinite(this.lastMarketTick) ? this.lastMarketTick : null,
      scoutLeg: this.scoutLeg,
      ...(this.repelled ? { repelled: { ...this.repelled } } : {}),
      ...(this.offensives ? { offensives: this.offensives } : {}),
      ...(this.raid ? { raid: { ...this.raid } } : {}),
      amphib: this.amphib ? { ...this.amphib, units: [...this.amphib.units], ships: [...this.amphib.ships], target: { ...this.amphib.target } } : null,
      ...(this.op ? { op: { ...this.op, units: [...this.op.units], flankers: [...this.op.flankers], stage: { ...this.op.stage }, flank: this.op.flank ? { ...this.op.flank } : null, target: { ...this.op.target } } } : {}),
    };
  }

  load(s: TacticalAISave): void {
    this.waveSize = s.waveSize;
    this.produced = s.produced;
    this.attacking = s.attacking;
    this.lastWaveTick = s.lastWaveTick ?? -Infinity;
    this.citySite = s.citySite ? { ...s.citySite } : null;
    this.wantsWarWith = s.wantsWarWith;
    this.armyPeak = s.armyPeak ?? 0;
    this.peakTick = s.peakTick ?? 0;
    this.lastCounterTick = s.lastCounterTick ?? -Infinity;
    this.lastHarassTick = s.lastHarassTick ?? -Infinity;
    this.lastReconTick = s.lastReconTick ?? -Infinity;
    this.lastStrikeTick = s.lastStrikeTick ?? -Infinity;
    this.lastDroneTick = s.lastDroneTick ?? -Infinity;
    this.lastRoadTick = s.lastRoadTick ?? -Infinity;
    this.lastMarketTick = s.lastMarketTick ?? -Infinity;
    this.scoutLeg = s.scoutLeg ?? 0;
    this.offensives = s.offensives ?? 0;
    this.repelled = s.repelled ? { ...s.repelled } : null;
    this.raid = s.raid ? { ...s.raid } : null;
    this.amphib = s.amphib ? { ...s.amphib, units: [...s.amphib.units], ships: [...s.amphib.ships], target: { ...s.amphib.target } } : null;
    this.op = s.op ? { ...s.op, units: [...s.op.units], flankers: [...s.op.flankers], stage: { ...s.op.stage }, flank: s.op.flank ? { ...s.op.flank } : null, target: { ...s.op.target } } : null;
  }

  think(sim: Simulation): Command[] {
    const hq = sim.hqOf(this.slot);
    if (!hq || sim.ended) return [];
    const level = DIFFICULTY[sim.difficulty];
    this.waveSize ??= level.firstWave;
    const prep = sim.prepTicks;
    const cmds: Command[] = [];
    const me = sim.players[this.slot]!;
    const budget: Stockpile = { ...me.resources };
    const take = (cost: Cost): boolean => {
      if (!canAfford(budget, cost)) return false;
      for (const r of RESOURCE_TYPES) budget[r] -= cost[r] ?? 0;
      return true;
    };
    if (this.wantsWarWith !== null && sim.formalWar(this.slot, this.wantsWarWith)) this.wantsWarWith = null;
    // reserva a mobilização enquanto espera a declaração de guerra
    if (this.wantsWarWith !== null) {
      budget.supplies -= DIPLO.warSupplies;
      budget.oil -= DIPLO.warOil;
    }

    const mine = sim.buildings.filter((b) => b.owner === this.slot);
    const own = sim.units.filter((u) => u.owner === this.slot);
    // navios de transporte não lutam: ficam fora do exército (03/11)
    const army = own.filter((u) => !UNITS[u.type].naval);
    const ships = own.filter((u) => u.type === 'transport_ship');
    // além-mar: o adversário mais próximo está noutra ilha (sem caminho por terra)
    const objectiveNow = this.enemyObjective(sim);
    const overseas = objectiveNow !== null && this.overseas(sim, objectiveNow.pos);
    this.islandMode = overseas;
    const count = (t: BuildingType) => mine.filter((b) => b.type === t).length;
    // coletas ainda produtivas: um depósito esgotado pede outro edifício em outro lugar
    const active = (t: BuildingType) => mine.filter((b) => b.type === t && b.status !== 'depleted').length;
    const done = (t: BuildingType) => mine.some((b) => b.type === t && b.progress >= 1);

    // --- economia e construção (uma obra por avaliação, na ordem de prioridade)
    const pop = sim.population(this.slot);
    const cap = sim.capacity(this.slot);
    const res = me.resources;
    const nearlyFull = (r: 'wood' | 'stone' | 'iron' | 'food') => cap[r] > 0 && res[r] >= cap[r] * 0.8;
    const income = sim.incomePerSecond(this.slot);
    // custo crescente: cada edifício do mesmo tipo encarece o próximo
    const costOf = (type: BuildingType) => buildingCost(type, count(type));
    // posição de cada tipo, calculada uma vez por avaliação (ignora o custo: serve para reservar)
    const spots = new Map<BuildingType, Cell | null>();
    // depósito a alcançar com uma torre (definido junto com o gargalo, mais abaixo)
    let expandTo: Cell | null = null;
    let toCoast = false;
    let farCoast = false;
    const spotFor = (type: BuildingType): Cell | null => {
      if (!spots.has(type))
        spots.set(
          type,
          BUILDINGS[type].offshore
            ? this.seaSpot(sim, mine)
            : BUILDINGS[type].gather?.terrain === null
            ? this.freeNode(sim, hq, type)
            : type === 'oil_tank'
              ? this.tankSpot(sim, mine)
              : type === 'tower' && expandTo
                ? this.expansionSpot(sim, hq, expandTo, toCoast || farCoast, farCoast ? 36 : 18)
                : this.findBuildSpot(sim, hq, type, true, mine),
        );
      return spots.get(type)!;
    };
    // --- população: forma cidadãos para preencher postos e manter reserva para recrutamento (antes das
    // obras: sem gente nos postos, nenhuma coleta rende)
    const vacancies = mine.reduce((a, b) => a + (b.progress >= 1 ? Math.max(0, Math.min(b.workerTarget, sim.fx(b).workers) - b.workers) : 0), 0);
    // (guarda uma pequena reserva de comida para recrutas e emergências)
    const citizenReserve: Cost = { ...CITIZEN.cost, food: (CITIZEN.cost.food ?? 0) + AI_FOOD_RESERVE };
    const atWar = sim.players.some((p) => p.slot !== this.slot && !p.defeated && sim.formalWar(this.slot, p.slot));
    // guarnição mínima (em guerra ou não): sem ela a base cai no primeiro ataque e não há incidentes de fronteira
    const undefended = done('barracks') && army.filter((u) => u.type !== 'scout').length < AI_MIN_DEFENSE && (atWar || sim.tick >= AI_DEFENSE_FROM_TICK);
    // exército mínimo da dificuldade (cresce com o tempo): abaixo dele, as tropas passam na frente da reserva das
    // próximas pesquisas (sem isso, o ferro e a comida reservados seguravam a infantaria por minutos)
    const ceiling = armyCeiling(sim.difficulty, sim.tick);
    const armyFloor = Math.min(ceiling, level.maxWave, level.armyPerMinute * (sim.tick / (60 * TICK_RATE) - 2));
    const troops = army.filter((u) => u.type !== 'scout').length + pop.queuedMilitary;
    const behind = done('barracks') && troops < armyFloor;
    // no teto da dificuldade (28/12): nem tropa nem recruta novos; o Porto segue com os navios
    const atCeiling = troops >= ceiling;
    // muito abaixo (menos da metade): as tropas passam na frente até da era e do QG
    const farBehind = done('barracks') && troops < armyFloor / 2;
    // sem caixa (28/12): cada tropa a mais custa por dia; formar além do exército mínimo só afundava o país
    const broke = sim.isBroke(this.slot, AI_BROKE_USD);
    // sem a guarnição mínima (ou abaixo do exército mínimo), a comida vai primeiro para a infantaria (o cidadão só
    // sai com sobra para ela). Sem o ferro do equipamento, a infantaria não sai de qualquer jeito: segurar a comida
    // só travaria os cidadãos que vão trabalhar na mina (impasse de minutos no começo da partida). Com a comida
    // rendendo pouco, idem: os cidadãos que vão para a fazenda vêm primeiro
    if ((undefended || behind) && budget.iron >= AI_INFANTRY_IRON && income.food >= AI_FOOD_GROWTH) citizenReserve.food = (citizenReserve.food ?? 0) + (UNITS.infantry.cost.food ?? 0);
    if (hq.queue.length < 2 && pop.total < pop.cap && pop.idle + pop.queuedCitizens < vacancies + 1 && canAfford(budget, citizenReserve) && take(CITIZEN.cost)) {
      cmds.push({ type: 'produce', buildingId: hq.id, unitType: 'citizen' });
    }
    // --- gargalo (docs/RECALIBRAGEM_RECURSOS.md §2.4): quanto falta de cada recurso para os objetivos de
    // curto prazo (estoque, renda e o que a IA quer pagar a seguir), em segundos de coleta
    const wish = emptyStockpile();
    const want = (c: Cost, k = 1) => {
      for (const r of RESOURCE_TYPES) wish[r] += (c[r] ?? 0) * k;
    };
    want(CITIZEN.cost, 2);
    const nextCore = (['barracks', 'research_center', 'factory'] as BuildingType[]).find((t) => count(t) === 0 && buildingEra(t, sim.greatWar) <= sim.eraOf(this.slot));
    if (nextCore) want(costOf(nextCore));
    if (pop.total >= pop.cap - 3 && pop.cap < POP_ABSOLUTE_CAP) want(costOf('house'));
    if (sim.eras && (me.era ?? 1) < sim.maxEra) {
      const next = ERAS[((me.era ?? 1) + 1) as Era];
      if (sim.hqLevel(this.slot) >= next.hqLevel) want(next.cost);
      else if (done('barracks')) want(sim.upgradePlan(hq).cost);
    }
    if (done('barracks')) want(UNITS.infantry.cost, 2);
    if (done('factory')) want(UNITS.tank.cost);
    if (done('research_center')) want(MILITARY_RESEARCH.tracked_armor.cost);
    const waitOf = (r: ResourceType): number => {
      const short = Math.max(0, wish[r] - res[r]);
      let wait = short <= 0 ? 0 : income[r] <= 0.05 ? 999 : short / income[r];
      // comida: renda perto de zero (ou negativa) pede fazenda mesmo sem compra em vista
      if (r === 'food' && income.food < 0.3) wait = Math.max(wait, 600);
      return wait;
    };
    const waits = new Map(GATHERER_OF.map(([r]) => [r, waitOf(r)]));

    // --- trabalho: os cidadãos vão para a coleta que mais atrasa os objetivos. Com a comida em baixa, a
    // fazenda tem prioridade (sem comida não se forma gente); com folga de comida, os postos cortados
    // voltam a contratar
    const gatherers = mine.filter((b) => BUILDINGS[b.type].gather && b.progress >= 1 && b.hp > 0 && b.status !== 'depleted');
    const openFarm = gatherers.find((b) => b.type === 'farm' && b.workers < sim.fx(b).workers);
    const resourceOf = (b: Building) => BUILDINGS[b.type].gather!.resource;
    // postos vagos em todas as coletas: falta gente, não edifício (a próxima coleta espera os cidadãos)
    const laborShort = gatherers.reduce((a, b) => a + Math.max(0, sim.fx(b).workers - b.workers), 0) >= AI_LABOR_SHORT;
    // com falta de gente, a comida precisa render o bastante para formar cidadãos (senão a população estaciona)
    // abaixo do exército mínimo, a comida (que forma os soldados) também puxa trabalhadores para a fazenda
    if ((income.food < AI_FOOD_FLOOR || ((laborShort || behind) && income.food < (behind ? AI_FOOD_MILITARY : AI_FOOD_GROWTH))) && openFarm) {
      const donor = gatherers.filter((b) => b.type !== 'farm' && b.workers > 2).sort((a, b) => b.workers - a.workers || a.id - b.id)[0];
      if (donor) cmds.push({ type: 'assign_workers', buildingId: openFarm.id, sources: [donor.id] });
    } else {
      // coleta do recurso mais atrasado com posto vago recebe um trabalhador da coleta mais folgada
      const needy = gatherers
        .filter((b) => b.workers < sim.fx(b).workers)
        .sort((a, b) => (waits.get(resourceOf(b)) ?? 0) - (waits.get(resourceOf(a)) ?? 0) || a.id - b.id)[0];
      const needWait = needy ? (waits.get(resourceOf(needy)) ?? 0) : 0;
      const donor = needy
        ? gatherers
            .filter((b) => b.workers > 3 && resourceOf(b) !== resourceOf(needy) && (waits.get(resourceOf(b)) ?? 0) * 2 < needWait)
            .sort((a, b) => (waits.get(resourceOf(a)) ?? 0) - (waits.get(resourceOf(b)) ?? 0) || b.workers - a.workers)[0]
        : undefined;
      if (needy && donor && needWait > AI_BOTTLENECK_SECONDS) cmds.push({ type: 'assign_workers', buildingId: needy.id, sources: [donor.id] });
      else if (income.food > AI_FOOD_FLOOR * 2.5) {
        const capped = gatherers.find((b) => b.workerTarget < sim.fx(b).workers);
        if (capped) cmds.push({ type: 'set_workers', buildingId: capped.id, count: sim.fx(capped).workers });
      }
    }
    // Grande Guerra (24/12): gente parada reabre os postos cortados pelas trocas acima, a fazenda primeiro e depois a coleta
    // mais atrasada. Sem isso, com a comida rendendo pouco, as coletas ficavam em 2 trabalhadores e a população estacionava
    if (sim.greatWar && pop.idle > 0 && vacancies === 0) {
      const cut = gatherers
        .filter((b) => b.workerTarget < sim.fx(b).workers)
        .sort((a, b) => Number(b === openFarm) - Number(a === openFarm) || (waits.get(resourceOf(b)) ?? 0) - (waits.get(resourceOf(a)) ?? 0) || a.id - b.id)[0];
      if (cut) cmds.push({ type: 'set_workers', buildingId: cut.id, count: Math.min(sim.fx(cut).workers, cut.workerTarget + pop.idle) });
    }
    // centro de pesquisa, quartel e fábrica sem gente: recebem um cidadão da maior coleta (parados, não
    // pesquisam nem produzem)
    const idleCore = mine.find(
      (b) => (b.type === 'research_center' || b.type === 'barracks' || b.type === 'factory') && b.progress >= 1 && b.hp > 0 && b.workers < Math.min(b.workerTarget, sim.fx(b).workers),
    );
    if (idleCore && pop.idle === 0) {
      const donor = gatherers.filter((b) => b.workers > 2 && (b.type !== 'farm' || income.food > AI_FOOD_FLOOR * 2)).sort((a, b) => b.workers - a.workers || a.id - b.id)[0];
      if (donor) cmds.push({ type: 'assign_workers', buildingId: idleCore.id, sources: [donor.id] });
    }

    // primeira obra do plano que ficou esperando recursos: as obras seguintes e as melhorias só usam
    // o que sobra depois de reservar o custo dela (sem isso, a base militar nunca junta madeira)
    let waitingFor: BuildingType | null = null;
    let waitCost: Cost = {};
    const tryBuild = (type: BuildingType): boolean => {
      if (buildingEra(type, sim.greatWar) > sim.eraOf(this.slot)) return false;
      // construção travada por pesquisa nacional ainda não feita (03/11): nem procura lugar
      const tech = BUILDINGS[type].requiresTech;
      if (tech && sim.national && !sim.national.techs(this.slot).includes(tech as never)) return false;
      const cost = costOf(type);
      // coleta: só conta o que ela custa. Uma casa esperando pedra deixava a reserva de pedra negativa, e a IA sem pedra
      // nunca erguia a pedreira, que só custa madeira (23/12)
      const payable = BUILDINGS[type].gather ? RESOURCE_TYPES.every((r) => !cost[r] || budget[r] >= cost[r]) : canAfford(budget, cost);
      if (!payable) {
        if (waitingFor === null && spotFor(type)) {
          waitingFor = type;
          waitCost = cost;
          for (const r of RESOURCE_TYPES) budget[r] -= cost[r] ?? 0;
        }
        return false;
      }
      const cell = spotFor(type);
      if (!cell || sim.placementError(this.slot, type, cell) !== null) return false;
      for (const r of RESOURCE_TYPES) budget[r] -= cost[r] ?? 0;
      cmds.push({ type: 'build', buildingType: type, cx: cell.cx, cy: cell.cy });
      return true;
    };
    const natTechs = sim.national?.techs(this.slot) ?? [];
    // eras: avança assim que o QG permite e sobra uma reserva (destrava tropas e construções). Com o
    // QG pronto para a próxima era, guarda material para ela em vez de gastar em prefeituras e melhorias.
    let savingForEra = false;
    if (sim.eras && !me.eraAdvance && (me.era ?? 1) < sim.maxEra) {
      const next = ERAS[((me.era ?? 1) + 1) as Era];
      if (sim.hqLevel(this.slot) >= next.hqLevel) {
        const withReserve: Cost = { ...next.cost, supplies: (next.cost.supplies ?? 0) + 40 };
        if (sim.eraBlocker(this.slot) === null && canAfford(budget, withReserve) && take(next.cost)) cmds.push({ type: 'advance_era' });
        else savingForEra = true;
      }
    }
    // Centro de Pesquisa: com a fábrica pronta, guarda material para ele em vez de gastar em
    // prefeituras, melhorias e tropas (a obra entra no plano assim que couber no orçamento)
    const savingForResearch =
      count('research_center') === 0 && done('barracks') && sim.tick >= AI_RESEARCH_TICK && buildingEra('research_center', sim.greatWar) <= sim.eraOf(this.slot);
    const housingInProgress = mine.some((b) => (b.type === 'house' || b.type === 'residential') && b.progress < 1);
    const wellsWithoutTank = mine.some(
      (w) => w.type === 'oil_well' && !mine.some((t) => t.type === 'oil_tank' && dist(t.pos, w.pos) / sim.map.cellSize <= OIL_TANK_RANGE),
    );
    // ameaça aérea (Fase 7): base aérea ou silo inimigo conhecido pede defesa antiaérea perto do QG
    const airThreat = sim.buildings.some((b) => b.owner !== this.slot && (b.type === 'airbase' || b.type === 'airship_hangar' || b.type === 'missile_silo') && sim.hostile(this.slot, b.owner) && sim.air.isKnown(this.slot, b.id));
    // cidades: duas prefeituras na fronteira depois da economia básica (economiza pedra para elas)
    // era 2 (destrava o Centro de Pesquisa): com a base militar pronta, o QG sobe antes de qualquer outra
    // melhoria e antes da fábrica (a pesquisa vem antes dos blindados)
    const needHq = sim.eras && sim.maxEra > 1 && (me.era ?? 1) < 2 && done('barracks') && sim.hqLevel(this.slot) < ERAS[2].hqLevel;
    // eras seguintes: a partir do momento da dificuldade, com o Centro de Pesquisa pronto, o QG sobe até o nível
    // da próxima era antes das outras melhorias (sem parar a fábrica, as cidades nem as tropas)
    const era = me.era ?? 1;
    const pushEra =
      sim.eras && era >= 2 && era < sim.maxEra && !me.eraAdvance && done('research_center') && sim.tick >= level.eraPushMinutes * 60 * TICK_RATE && sim.hqLevel(this.slot) < ERAS[(era + 1) as Era].hqLevel;
    // guardando para o QG da próxima era: sem outras melhorias (a fábrica, as prefeituras, as estradas e as tropas
    // seguem: as cidades e as caravanas rendem os suprimentos da era)
    const savingCore = savingForEra || savingForResearch || needHq;
    // Grande Guerra (24/12): sem avanço de era, nada pedia o QG e a IA passava a partida no nível 1, com o armazém cheio;
    // aqui ele sobe pelo relógio (nível 2 aos 8 min, 5 aos 20), sem parar o resto
    const pushHq = sim.greatWar && done('barracks') && sim.hqLevel(this.slot) < Math.min(5, Math.floor(sim.tick / TICK_RATE / 60 / 4));
    const saving = savingCore || pushEra || pushHq;
    // próxima coleta: a do recurso mais atrasado
    let bottleneck: BuildingType | null = null;
    let worst = 0;
    for (const [r, type] of GATHERER_OF) {
      // falta gente: o gargalo é a comida que forma cidadãos (outra fazenda, se as atuais estão cheias)
      if (laborShort && r === 'food') {
        if (!openFarm && income.food < AI_FOOD_NEW_FARM && active('farm') < (GATHERER_MAX.farm ?? 6) && !mine.some((b) => b.type === 'farm' && b.progress < 1)) {
          bottleneck = 'farm';
          worst = AI_BOTTLENECK_URGENT_SECONDS + 1;
          break;
        }
        continue;
      }
      if (active(type) >= (GATHERER_MAX[type] ?? 4) || mine.some((b) => b.type === type && b.progress < 1)) continue;
      // petróleo só com a base militar (os poços pedem tanque e o petróleo serve às tropas)
      if (r === 'oil' && !done('barracks')) continue;
      // postos vagos nos coletores desse recurso: falta gente, não outro edifício
      const vacant = mine.reduce((a, b) => a + (b.type === type && b.progress >= 1 && b.status !== 'depleted' ? Math.max(0, sim.fx(b).workers - b.workers) : 0), 0);
      if (vacant >= 3) continue;
      const wait = waits.get(r) ?? 0;
      // com falta de gente em outras coletas, só abre outra deste recurso se as dele estão cheias e a espera é grave
      // (madeira e pedra seguravam o QG e a era por dezenas de minutos com uma serraria e uma pedreira)
      if (laborShort && (vacant > 0 || wait <= AI_BOTTLENECK_URGENT_SECONDS)) continue;
      if (wait > worst) {
        worst = wait;
        bottleneck = type;
      }
    }
    // depósito do gargalo fora do alcance (os próximos se esgotaram): uma torre amplia a fronteira até outro
    const bottleneckTerrain = bottleneck ? BUILDINGS[bottleneck].gather!.terrain : null;
    const exhausted = bottleneck !== null && (active(bottleneck) === 0 || mine.some((b) => b.type === bottleneck && b.status === 'depleted'));
    expandTo =
      bottleneck && exhausted && worst > AI_BOTTLENECK_SECONDS && bottleneckTerrain !== null && !mine.some((b) => b.type === 'tower' && b.progress < 1) && !spotFor(bottleneck)
        ? this.nearestDeposit(sim, hq, bottleneckTerrain)
        : null;
    // gemas fora da fronteira (3.6.0): uma torre leva o território até a jazida mais perto (cada uma rende mais que um poço)
    if (!expandTo && done('research_center') && count('tower') < 3 && !mine.some((b) => b.type === 'tower' && b.progress < 1)) expandTo = this.gemGoal(sim, hq);
    // coletas do tipo todas com os postos ocupados (e nenhuma em obra)
    const full = (t: BuildingType) =>
      !mine.some((b) => b.type === t && (b.progress < 1 || (b.status !== 'depleted' && b.workers < sim.fx(b).workers)));
    // com madeira e pedra sobrando (o gargalo vira suprimentos), mais prefeituras: cada uma rende suprimentos e a
    // caravana dela
    const cityCap = nearlyFull('wood') || nearlyFull('stone') ? AI_MAX_CITIES : 2;
    const cityWanted = !savingCore && count('city_hall') < cityCap && done('factory') && done('tower') && this.citySiteExists(sim, hq);
    // rede elétrica: geração abaixo da demanda (com o que está em obra) pede outra usina; carvão acabando pede mina
    const power = sim.power ? sim.powerInfo[this.slot] : undefined;
    const plantInProgress = mine.some((b) => POWER_GEN[b.type] && b.progress < 1);
    const pendingUse = mine.reduce((a, b) => a + (b.progress < 1 ? powerUse(b.type, me.era ?? 1) : 0), 0);
    // capacidade instalada (nominal), não a geração do momento: a solar zera à noite e o vento oscila, e a IA
    // erguia uma usina nova a cada noite
    // (com o carvão acabando, as térmicas não contam: vão parar, e a usina nova precisa ser eólica ou solar)
    const coalOut = sim.power && res.coal < 40;
    const burning = (me.goods?.fuel ?? 0) >= 15;
    const installed = mine.reduce(
      (a, b) =>
        a +
        (burning && b.progress >= 1 && b.hp > 0 && isFuelPlant(b)
          ? FUEL_PLANT.gen
          : b.progress >= 1 && b.hp > 0 && !(coalOut && POWER_GEN[b.type]?.source === 'coal')
          ? (POWER_GEN[b.type]?.gen ?? 0) * (POWER_GEN[b.type]?.source === 'solar' || POWER_GEN[b.type]?.source === 'wind' ? 0.6 * sim.fx(b).rateMul : 1)
          : 0),
      0,
    );
    const powerShort = !!power && !plantInProgress && installed < power.demand + pendingUse + 4;
    const coalLow = sim.power && res.coal < 80;
    // matriz variada: o carvão é curto, então a partir da era 2 a eólica alterna com a termelétrica (e antes dela com
    // pouco carvão); da Era Digital em diante a solar entra quando houver menos solares que térmicas
    const plantType: BuildingType =
      era >= 3 && count('solar_farm') < count('coal_plant')
        ? 'solar_farm'
        : era >= 2 && count('wind_farm') < 4 && (res.coal < 150 || count('wind_farm') < count('coal_plant'))
          ? 'wind_farm'
          : 'coal_plant';
    // Grande Guerra (26/12): além-mar, o material dos dois primeiros lanchões sai antes das obras (a madeira ia toda para elas)
    // (na hora da primeira ofensiva, o primeiro lanchão sai mesmo sem a fábrica)
    const shipDue = done('factory') || (ships.length === 0 && sim.tick >= (PACE[sim.difficulty].firstAttackMinutes - 1.5) * 60 * TICK_RATE);
    // só se guarda o que há: reservar o petróleo que falta deixava o saldo negativo, e nenhuma compra passava, nem a casa ou o tanque
    let shipHold: Cost | null = null;
    if (sim.greatWar && overseas && done('port') && shipDue && ships.length < 2 && army.length >= (ships.length ? 8 : 4)) {
      shipHold = {};
      for (const r of RESOURCE_TYPES) if (UNITS.transport_ship.cost[r]) shipHold[r] = Math.max(0, Math.min(budget[r], UNITS.transport_ship.cost[r]!));
    }
    if (shipHold) for (const r of RESOURCE_TYPES) budget[r] -= shipHold[r] ?? 0;
    // e o próprio Porto: perto da hora da primeira ofensiva, passa na frente das outras obras (havia IA com 27 tropas e nenhum porto)
    const portFirst = !!sim.greatWar && overseas && count('port') === 0 && done('barracks') && sim.tick >= (PACE[sim.difficulty].firstAttackMinutes - 5) * 60 * TICK_RATE;
    if (sim.greatWar && overseas && count('port') === 0) {
      if (!this.portKeep || sim.tick % (10 * TICK_RATE) < AI_THINK_TICKS) this.portKeep = spotFor('port');
    } else this.portKeep = null;
    // país cercado de mar com a capital longe da praia (Itália, Império Otomano): torres levam a fronteira até a costa, senão não
    // há onde erguer o Porto
    if (sim.greatWar && overseas && count('port') === 0 && done('barracks') && sim.tick >= (PACE[sim.difficulty].firstAttackMinutes - 6) * 60 * TICK_RATE && count('tower') < 3 && !mine.some((b) => b.type === 'tower' && b.progress < 1) && !spotFor('port')) {
      const coast = this.nearestCoast(sim, hq);
      if (coast) {
        expandTo = coast;
        toCoast = true;
        spots.delete('tower');
      }
    }
    // petróleo no mar (3.6.0): sem costa dentro da fronteira, torres levam o território até ela, sem passar na frente do resto
    if (!expandTo && !sim.greatWar && sim.map.seaNodes?.length && count('port') === 0 && done('factory') && natTechs.includes('naval_logistics') && count('tower') < AI_COAST_TOWERS && !mine.some((b) => b.type === 'tower' && b.progress < 1) && !spotFor('port')) {
      const coast = this.nearestCoast(sim, hq);
      if (coast) {
        expandTo = coast;
        farCoast = true;
        spots.delete('tower');
      }
    }
    const plan: [BuildingType, boolean][] = [
      ['tower', toCoast],
      ['port', portFirst],
      [plantType, powerShort],
      // a primeira usina solar entra logo na Era Digital (energia limpa, sem depender do carvão)
      ['solar_farm', !!power && era >= 3 && count('solar_farm') === 0 && !plantInProgress && budget.iron > 250 && budget.supplies > 300],
      ['mine', !!coalLow && active('mine') === 0 && !mine.some((b) => b.type === 'mine' && b.progress < 1)],
      // com todo prédio consumindo (01/11), o carvão das térmicas acaba: outra mina (o carvão sai junto com o ferro)
      ['mine', !!coalLow && active('mine') < (era >= 2 || sim.greatWar ? 3 : 2) && !mine.some((b) => b.type === 'mine' && b.progress < 1)],
      ['house', pop.total >= pop.cap - 2 && pop.cap < POP_ABSOLUTE_CAP && !housingInProgress && count('house') + count('residential') < 14],
      ['oil_tank', wellsWithoutTank || (mine.some((b) => (b.type === 'oil_well' || b.type === 'oil_platform') && b.status === 'storage_full') && count('oil_tank') < 5)],
      ['city_hall', cityWanted],
      // mercado interno: com material sobrando e suprimentos curtos, o Terminal Comercial troca um pelo outro
      // (sem caixa, também: é por ele que a sobra vira dólar no mercado mundial)
      ['market', count('market') === 0 && (broke || res.supplies < cap.supplies * 0.5) && this.surplus(sim, cap, res) !== null],
      // gemas guardadas (2.5.0) só viram dinheiro vendidas: o terminal leva ao mercado mundial
      ['market', count('market') === 0 && res.jade + res.diamond >= 30],
      ['warehouse', ((nearlyFull('wood') && done('sawmill')) || (nearlyFull('stone') && done('quarry')) || (nearlyFull('iron') && done('mine'))) && count('warehouse') < 4],
      ['silo', nearlyFull('food') && done('farm') && count('silo') < (savingCore ? 1 : 3)],
      // o mínimo de cada coleta; o resto vem do gargalo
      ['sawmill', active('sawmill') === 0],
      ['farm', count('farm') === 0],
      // gargalo grave (a próxima compra demoraria mais de 1 min): coleta antes da base militar
      [bottleneck ?? 'farm', bottleneck !== null && worst > AI_BOTTLENECK_URGENT_SECONDS],
      ['barracks', count('barracks') === 0],
      // a comida forma cidadãos e soldados: com as fazendas cheias, outra até o número da dificuldade (uma fazenda
      // cheia se paga em pouco mais de 1 min)
      ['farm', !openFarm && active('farm') < level.farms && !mine.some((b) => b.type === 'farm' && b.progress < 1)],
      // da era 2 em diante, ferro e pedra pagam o QG, a era e o equipamento: segunda mina e pedreira com as
      // primeiras cheias
      ['mine', (era >= 2 || !!sim.greatWar) && active('mine') < 2 && full('mine')],
      ['quarry', (era >= 2 || !!sim.greatWar) && active('quarry') < 2 && full('quarry')],
      ['quarry', active('quarry') === 0 && done('barracks')],
      ['mine', active('mine') === 0 && done('barracks')],
      ['oil_well', count('oil_well') === 0 && done('barracks')],
      // gemas (3.6.0): rendem mais por dia que um poço de petróleo; a segunda jazida só com a economia montada
      ['diamond_mine', count('diamond_mine') === 0 && done('research_center')],
      ['jade_quarry', count('jade_quarry') === 0 && done('research_center')],
      ['diamond_mine', count('diamond_mine') < 2 && done('diamond_mine') && done('factory') && !saving && !savingCore],
      ['jade_quarry', count('jade_quarry') < 2 && done('jade_quarry') && done('factory') && !saving && !savingCore],
      [bottleneck ?? 'farm', bottleneck !== null && worst > AI_BOTTLENECK_SECONDS],
      ['tower', expandTo !== null && count('tower') < (farCoast ? AI_COAST_TOWERS : 3)],
      ['research_center', count('research_center') === 0 && done('barracks') && sim.tick >= AI_RESEARCH_TICK],
      // inimigo noutra ilha (03/11): um Porto no mar aberto para os navios de transporte
      ['port', overseas && count('port') === 0 && done('barracks') && !portFirst],
      // petróleo no mar (3.6.0): o Porto abre os campos, e a plataforma entra logo que a água está ao alcance (`planOffshore`)
      ['port', !!sim.map.seaNodes?.length && count('port') === 0 && done('factory')],
      ['oil_platform', done('port') && count('oil_platform') < AI_PLATFORMS && done('oil_tank')],
      // sem caixa e sem saída por terra para exportar (28/12): o Porto leva a sobra por navio
      ['port', broke && count('port') === 0 && done('market') && typeof sim.trade.worldRoute(this.slot, 'road') === 'string'],
      // fábrica depois da era 2 e do Centro de Pesquisa (ou sem eras)
      ['factory', count('factory') === 0 && done('barracks') && !savingCore],
      ['tower', count('tower') < 1 && done('factory') && !saving],
      // Grande Guerra: ninhos de metralhadora no lado da base voltado para o mapa
      ['mg_nest', !!sim.greatWar && atWar && count('mg_nest') < 3 && done('factory') && !saving && !savingCore && budget.iron > 150],
      // e canhões de costa junto do mar, quando a guerra vem de navio
      ['coast_gun', !!sim.greatWar && atWar && overseas && count('coast_gun') < 2 && done('port') && !saving && !savingCore && budget.iron > 260 && budget.stone > 260],
      ['aa_battery', airThreat && count('aa_battery') < 3 && done('factory')],
      ['residential', pop.cap >= 60 && pop.total >= pop.cap - 4 && !housingInProgress && count('residential') < 4],
      ['factory', count('factory') < 2 && !saving && budget.supplies > 350 && budget.oil > 150],
      ['barracks', count('barracks') < 2 && !saving && budget.food > 250],
      // cadeias produtivas e serviços (lote 1, §4): depois da economia militar montada
      ['steel_mill', count('steel_mill') === 0 && done('research_center') && active('mine') >= 1 && army.length >= 8 && budget.iron > 150],
      ['refinery', count('refinery') === 0 && done('research_center') && army.length >= 8 && (count('oil_well') + count('oil_platform') >= 2 ? budget.oil > 120 : budget.oil > 500)],
      // conhecimento (02/11): a escola com o Centro de Pesquisa (antes dele, tirava gente das minas e faltava carvão) e a
      // universidade depois da era 3 (antes, ela disputava
      // os recursos do avanço de era)
      ['school', count('school') === 0 && done('research_center') && count('house') >= 3],
      ['university', count('university') === 0 && (era >= 3 || !!sim.greatWar) && done('research_center') && done('school')],
      // produção sem limite da era 3 (pesquisas nacionais de silvicultura e mineração subterrânea)
      ['underground_mine', era >= 3 && natTechs.includes('underground_mining') && count('underground_mine') === 0],
      ['eucalyptus_forest', era >= 3 && natTechs.includes('silviculture') && count('eucalyptus_forest') === 0],
      ['charcoal_kiln', !!coalLow && done('eucalyptus_forest') && count('charcoal_kiln') === 0],
      // serviços (02/11): deixam a cidade atraente para o zoneamento no meio da partida
      ['police_station', count('police_station') === 0 && (era >= 2 || !!sim.greatWar) && done('research_center')],
      ['hospital', count('hospital') === 0 && (era >= 2 || !!sim.greatWar) && done('research_center') && done('school')],
      // força aérea (Normal ou mais): base aérea depois da economia militar; silo quando houver a pesquisa
      ['airbase', level.airPower && count('airbase') === 0 && done('factory') && done('research_center') && sim.tick >= AI_AIR_TICK],
      ['missile_silo', level.missiles && count('missile_silo') === 0 && done('airbase') && natTechs.includes(MISSILE.tech)],
      // Grande Projeto de 1914: o hangar dos zepelins, com folga de material
      ['airship_hangar', !!sim.greatWar && level.airPower && done('airbase') && count('airship_hangar') === 0 && !saving && budget.iron > 600 && budget.supplies > 550 && budget.wood > 500],
      // Grandes Projetos na última era, com folga de material
      ['nuclear_plant', sim.eraOf(this.slot) >= 4 && count('nuclear_plant') === 0 && budget.supplies > 900 && budget.iron > 700],
      ['financial_center', sim.eraOf(this.slot) >= 4 && done('nuclear_plant') && count('financial_center') === 0 && budget.supplies > 1000],
    ];
    let built: BuildingType | null = null;
    for (const [type, wanted] of plan)
      if (wanted && tryBuild(type)) {
        built = type;
        break;
      }

    // --- Grande Guerra: arame farpado três células à frente de cada ninho pronto, do lado de fora da base (uma célula por vez)
    if (!built && sim.greatWar && atWar && !savingCore && !waitingFor && budget.iron > 120 && budget.wood > 120) {
      const cell = this.wireSpot(sim, hq, mine);
      if (cell) cmds.push({ type: 'build', buildingType: 'barbed_wire', cx: cell.cx, cy: cell.cy });
    }

    // --- estradas até as prefeituras (as caravanas só andam por estrada): fora das emergências, sem
    // guardar recursos para algo mais urgente e com pedra de folga
    // --- zoneamento (02/11): a cada minuto, pinta algumas células livres junto às próprias estradas
    this.planZoning(sim, cmds);
    // (ligar à rede o que está no escuro vale mesmo guardando recursos: coleta sem luz rende menos)
    this.planRoads(sim, hq, mine, budget, take, cmds, !!savingCore || !!waitingFor);
    // --- rodovia até os vizinhos em paz (02/11): liga o Terminal Comercial ao deles, por trechos
    if (!savingCore && !waitingFor) this.planHighways(sim, mine, budget, take, cmds);

    // --- pesquisa militar: o centro pesquisa na ordem, antes das melhorias e das tropas; a produção usa o
    // que já foi liberado (com o centro ainda em obra, a primeira pesquisa já entra na reserva)
    const unlocked = me.militaryResearch ?? [];
    const researchWait =
      this.planResearch(sim, mine, airThreat, take, cmds) ??
      (mine.some((b) => b.type === 'research_center' && b.progress < 1) && !unlocked.length ? MILITARY_RESEARCH.tracked_armor.cost : null);

    // --- melhorias (Fase 4): uma obra por vez, só com folga de recursos e de manutenção
    // (guardando material enquanto junta para a próxima prefeitura). Com os custos altos, só depois do
    // quartel e sem obra do plano esperando recursos: senão as melhorias consomem a base militar.
    if (needHq || pushEra || pushHq) this.planUpgrade(sim, mine, budget, take, cmds, true);
    else if ((!cityWanted || built === 'city_hall') && !saving && !waitingFor && !researchWait && done('barracks')) this.planUpgrade(sim, mine, budget, take, cmds);


    // --- produção militar: cada unidade precisa de um recruta da reserva como tripulação.
    // No preparo (e sem guerra), só uma guarnição: os recursos vão para a economia.
    const preparing = sim.tick < prep && !atWar;
    const garrisonRoom = Math.max(0, level.prepGarrison - army.length - pop.queuedMilitary);
    // com os custos altos, a produção (e os recrutas) consumiria o material do Centro de Pesquisa e da próxima era:
    // guarda o que falta até conseguir pagá-los (destravam as tropas melhores)
    if (undefended) {
      // sem a guarnição mínima, as tropas vêm antes das reservas: devolve a da obra que esperava recursos
      for (const r of RESOURCE_TYPES) budget[r] += waitCost[r] ?? 0;
    } else {
      if (savingForResearch) for (const r of RESOURCE_TYPES) budget[r] -= BUILDINGS.research_center.cost[r] ?? 0;
      // a primeira pesquisa (e, no preparo ou com uma guarnição montada acima do exército mínimo, as seguintes)
      // passa na frente das próximas tropas
      if (researchWait && (!unlocked.length || (!behind && (preparing || army.length >= level.prepGarrison)))) for (const r of RESOURCE_TYPES) budget[r] -= researchWait[r] ?? 0;
      // muito abaixo do exército mínimo, as tropas passam na frente da era e do QG
      if (savingForEra && !farBehind) for (const r of RESOURCE_TYPES) budget[r] -= ERAS[((me.era ?? 1) + 1) as Era].cost[r] ?? 0;
      // QG para a próxima era: a melhoria que ficou esperando recursos passa na frente das tropas
      if ((needHq || pushEra) && !hq.upgrade && !farBehind) {
        const up = sim.upgradePlan(hq).cost;
        for (const r of RESOURCE_TYPES) budget[r] -= up[r] ?? 0;
      }
    }
    // Grande Guerra (26/12): o que falta de madeira para uma obra não segura a infantaria, que só custa comida. Com a reserva negativa,
    // a compra de qualquer tropa era recusada e a IA chegava aos 15 min com três soldados, quatro recrutas e o armazém cheio
    // (antes da fábrica, só até metade do exército mínimo: a comida também forma os cidadãos que pagam a fábrica)
    if (sim.greatWar && (done('factory') || farBehind)) for (const r of RESOURCE_TYPES) budget[r] = Math.max(0, budget[r]);
    // recrutas: alistados no quartel para tripular as próximas unidades (no preparo, só a guarnição). Um por quartel
    // ou fábrica pronta: recruta parado na reserva prende a comida que formaria o soldado
    const lines = mine.filter((b) => (b.type === 'barracks' || b.type === 'factory') && b.progress >= 1).length;
    // navio pedido pelo Porto (03/11): a tripulação é de vários recrutas; o Porto vem primeiro e o quartel alista para ele
    const port = mine.find((b) => b.type === 'port' && b.progress >= 1 && b.queue.length === 0);
    const fleetNow = ships.length + mine.reduce((a, x) => a + x.queue.filter((q) => q.unitType === 'transport_ship').length, 0);
    const portWant = port ? this.portMix(sim, own, mine, overseas, preparing, fleetNow, natTechs) : null;
    // a reserva só vale além-mar: no continente, o cargueiro do comércio espera a sobra de recrutas
    // Grande Guerra (26/12): primeiro a tropa, depois o navio; o primeiro lanchão (que também procura o inimigo) espera quatro
    // tropas e os outros, oito. Antes, os recrutas ficavam guardados para o navio e o quartel e a fábrica paravam por minutos
    const shipFirst = !sim.greatWar || army.length >= (fleetNow ? 8 : 4);
    // e só quando dá para pagar o navio (a madeira dele fica reservada mais acima, antes das obras)
    if (shipHold) for (const r of RESOURCE_TYPES) budget[r] += shipHold[r] ?? 0;
    const shipCrew = portWant && (overseas || (this.wantsShip && SEA_CLAIMERS.includes(portWant[0]!) && !preparing && !undefended)) && shipFirst && (!sim.greatWar || canAfford(budget, UNITS[portWant[0]!].cost)) ? (UNITS[portWant[0]!].crew ?? 1) : 0;
    // (o cargueiro é a exceção: é ele que traz o dinheiro de volta)
    const cargoCrew = broke && portWant?.[0] === 'cargo_ship' ? recruitsFor('cargo_ship') : 0;
    const wantRecruits = broke && !behind && !undefended ? cargoCrew : Math.max(atCeiling ? 0 : Math.min(preparing ? garrisonRoom : 4, lines), shipCrew);
    const barracks = mine.find((b) => b.type === 'barracks' && b.progress >= 1 && b.queue.length < 2);
    if (barracks && pop.total < pop.cap && pop.recruits + pop.queuedRecruits < wantRecruits && take(RECRUIT.cost)) {
      cmds.push({ type: 'produce', buildingId: barracks.id, unitType: 'recruit' });
    }
    let crew = broke && !behind && !undefended ? (cargoCrew && pop.recruits >= cargoCrew ? pop.recruits : 0) : preparing ? Math.min(pop.recruits, garrisonRoom) : pop.recruits;
    const has = (u: UnitType) => (!UNITS[u].requires || unlocked.includes(UNITS[u].requires!)) && (!sim.greatWar || unitEra(u, sim.greatWar) < NEVER);
    const enemyArmor = sim.units.filter((u) => sim.hostile(this.slot, u.owner) && UNITS[u.type].armor === 'vehicle' && sim.canSee(this.slot, u)).length;
    // lança-foguetes inimigo à vista: no Futuro Próximo a antiaérea móvel derruba parte das salvas (`ROCKET_INTERCEPT`, era 4)
    const enemyRockets = sim.eraOf(this.slot) >= 4 && sim.units.some((u) => sim.hostile(this.slot, u.owner) && u.type === 'rocket_artillery' && sim.canSee(this.slot, u));
    // engenheiros: alguns por nação (minas na defesa e remoção das minas inimigas)
    const wantEngineer = has('engineer') && army.filter((u) => u.type === 'engineer').length + mine.reduce((a, b) => a + b.queue.filter((q) => q.unitType === 'engineer').length, 0) < level.engineers;
    // sniper (17/12): poucos (abaixo do limite por nação), alternando com as forças especiais
    const wantSniper = has('sniper') && sim.sniperCount(this.slot) < level.snipers;
    const footNow = army.filter((u) => UNITS[u.type].armor === 'infantry').length;
    const mgNow = sim.greatWar ? army.filter((u) => u.type === 'machine_gun').length + mine.reduce((a, b) => a + b.queue.filter((q) => q.unitType === 'machine_gun').length, 0) : Infinity;
    const barracksMix: UnitType[] = [
      wantEngineer ? 'engineer' : 'infantry',
      has('at_infantry') ? 'at_infantry' : 'infantry',
      enemyArmor > 3 && has('at_infantry') ? 'at_infantry' : 'infantry',
      // metralhadora (Grande Guerra): uma a cada quatro tropas a pé, até quatro
      ...(mgNow < Math.min(4, 1 + Math.floor(footNow / 4)) ? (['machine_gun'] as UnitType[]) : []),
      wantSniper ? 'sniper' : has('special_forces') ? 'special_forces' : 'infantry',
    ];
    // Grande Guerra: a barragem pede peças; uma para cada seis tropas, passando na frente dos blindados
    const guns = sim.greatWar ? army.filter(isGun).length + mine.reduce((a, b) => a + b.queue.filter((q) => q.unitType === 'towed_artillery' || q.unitType === 'rocket_artillery').length, 0) : Infinity;
    const wantGuns = guns < Math.min(6, 1 + Math.floor(army.length / 6));
    const factoryMix: UnitType[] = [
      ...(wantGuns ? ([has('rocket_artillery') && guns % 2 ? 'rocket_artillery' : 'towed_artillery'] as UnitType[]) : []),
      has('mbt') ? 'mbt' : has('tank') ? 'tank' : 'apc',
      'apc',
      has('tank') ? 'tank' : 'apc',
      // sem artilharia pesquisada, o Obuseiro Rebocado (19/12) faz o fogo de longe
      has('rocket_artillery') ? 'rocket_artillery' : has('artillery') ? 'artillery' : 'towed_artillery',
      (airThreat || enemyRockets) && has('mobile_aa') ? 'mobile_aa' : has('mbt') ? 'mbt' : has('tank') ? 'tank' : 'apc',
    ];
    // força aérea depois das reservas: aviões caros consumiam os suprimentos do QG e da era
    if (level.airPower) this.planAir(sim, mine, level.missiles, natTechs, take, cmds);
    const techs = sim.national ? sim.national.techs(this.slot) : null;
    // bens industriais reservados na própria avaliação (vários pedidos no mesmo turno)
    const goods = { ...(me.goods ?? emptyGoods()) };
    // o Porto primeiro; enquanto a tripulação do navio não fecha, o quartel e a fábrica guardam os recrutas
    // domínio terrestre (05/12): sem infantaria não se toma QG nem prefeitura; com pouca no exército, o quartel vem antes da fábrica
    const foot = army.filter((u) => UNITS[u.type].armor === 'infantry' && UNITS[u.type].weapon.damage > 0).length;
    const footShort = foot < army.length * 0.4;
    const byNeed = footShort ? [...mine].sort((a, b) => Number(b.type === 'barracks') - Number(a.type === 'barracks')) : mine;
    const order = port ? [port, ...byNeed.filter((b) => b !== port)] : byNeed;
    let places = ceiling - troops;
    for (const b of order) {
      if (places <= 0 && b.type !== 'port') continue;
      if (b.progress < 1 || b.queue.length > 0 || crew <= 0 || (b.workers === 0 && b.type !== 'port')) continue;
      if (shipCrew && b !== port && crew <= shipCrew) continue;
      if (!shipFirst && b === port && overseas) continue;
      // exército grande com pouca infantaria: a fábrica espera e os recrutas e recursos vão para o quartel
      if (footShort && b.type === 'factory' && army.length >= 8) continue;
      const fleet = ships.length + mine.reduce((a, x) => a + x.queue.filter((q) => q.unitType === 'transport_ship').length, 0);
      const mix =
        b.type === 'barracks'
          ? barracksMix
          : b.type === 'factory'
            ? factoryMix
            : b.type === 'port'
              ? this.portMix(sim, own, mine, overseas, preparing, fleet, natTechs)
              : null;
      if (!mix) continue;
      // a mesma regra do servidor (custo real, com o equipamento do padrão vigente); se a escolha
      // não couber, tenta a próxima da lista em vez de insistir num pedido que seria recusado
      const start = (this.produced + b.id) % mix.length;
      for (let k = 0; k < mix.length; k++) {
        const unitType = mix[(start + k) % mix.length]!;
        const check = checkProduce(unitType, {
          buildingType: b.type,
          level: b.level,
          spec: b.spec,
          progress: b.progress,
          queueLength: b.queue.length,
          resources: budget,
          recruits: crew,
          popTotal: pop.total,
          popCap: Infinity,
          techs,
          militaryResearch: unlocked,
          recruitCostMul: me.modifiers.recruitCostMul ?? 1,
          bonus: sim.bonusOf(this.slot),
          era: sim.eraOf(this.slot),
          goods,
          ...(unitType === 'sniper' ? { snipers: sim.sniperCount(this.slot) } : {}),
          honor: sim.honorCovers(b),
          epoch: sim.greatWar,
        });
        if (check.blocker || !take(check.cost)) continue;
        for (const g of GOODS_TYPES) goods[g] -= check.goods[g] ?? 0;
        cmds.push({ type: 'produce', buildingId: b.id, unitType });
        this.produced++;
        if (b.type !== 'port') places--;
        crew--;
        break;
      }
    }

    // --- defesa: inimigos visíveis perto da base. Responde com cerca de 1,5× a força inimiga
    // vista (as tropas mais próximas primeiro), em vez de puxar o exército inteiro para uma isca.
    const committed = new Set<number>();
    const threat = this.nearestThreat(sim, mine);
    if (threat) {
      const enemies = sim.units.filter((e) => sim.hostile(this.slot, e.owner) && dist(e.pos, threat.pos) < 14 && sim.canSee(this.slot, e));
      const need = AI_DEFENSE_RATIO * enemies.reduce((a, e) => a + unitStrength(e), 0);
      const pool = army.filter((u) => u.order.kind !== 'attack' && !u.refit && dist(u.pos, threat.pos) < 45).sort((a, b) => dist(a.pos, threat.pos) - dist(b.pos, threat.pos) || a.id - b.id);
      let sent = 0;
      const defenders: Unit[] = [];
      for (const u of pool) {
        if (sent >= need) break;
        defenders.push(u);
        sent += unitStrength(u);
      }
      if (defenders.length > 0) {
        cmds.push({ type: 'attack_move', unitIds: defenders.map((u) => u.id), x: threat.pos.x, y: threat.pos.y });
        for (const u of defenders) committed.add(u.id);
      }
    }

    // --- contra-bateria: edifício atingido por quem não se vê (artilharia de longe). Um grupo
    // rápido vai na direção de onde veio o tiro.
    const hit = me.unseenFire;
    if (hit && sim.tick - hit.tick <= AI_COUNTER_FRESH_TICKS && sim.tick - this.lastCounterTick >= AI_COUNTER_COOLDOWN_TICKS) {
      const from = { x: hit.x, y: hit.y };
      const raiders = army
        .filter((u) => !committed.has(u.id) && u.order.kind !== 'attack' && !u.refit && UNITS[u.type].weapon.minRange === undefined && UNITS[u.type].weapon.range < 12)
        .sort((a, b) => UNITS[b.type].speed - UNITS[a.type].speed || dist(a.pos, from) - dist(b.pos, from) || a.id - b.id)
        .slice(0, AI_COUNTER_GROUP);
      if (raiders.length > 0) {
        cmds.push({ type: 'attack_move', unitIds: raiders.map((u) => u.id), x: from.x, y: from.y });
        for (const u of raiders) committed.add(u.id);
        this.lastCounterTick = sim.tick;
      }
    }
    // --- engenharia (lote 3): remove as minas inimigas conhecidas e mina a frente da base
    this.planEngineers(sim, hq, army, committed, level.mines, take, cmds);

    // --- caixa no aperto (28/12): mais imposto dos cidadãos; com folga, volta ao normal
    if (sim.national && sim.tick - this.lastTaxTick >= AI_TAX.every) {
      const tax = sim.zones.taxOf(this.slot).res;
      const pct = broke ? Math.min(AI_TAX.max, tax + AI_TAX.step) : sim.isBroke(this.slot, AI_TAX.reliefUsd) ? tax : Math.max(ZONING.taxDefault, tax - AI_TAX.step);
      if (pct !== tax) {
        cmds.push({ type: 'zone_tax', kind: 'res', pct });
        this.lastTaxTick = sim.tick;
      }
    }

    // --- comércio (02/11): anuncia o que sobra, compra o que falta de quem não está em guerra e, no aperto, do mundo
    this.planTrade(sim, mine, cmds);

    // --- reparo (05/12): um edifício pronto abaixo de 60% de vida e longe da luta recebe até 2 cidadãos ociosos
    this.planRepair(sim, mine, pop.idle, cmds);

    // --- modernização (Fase 5): tropas paradas perto da instalação recebem os pacotes liberados
    if (this.op) this.planModernize(sim, army.filter((u) => !this.op!.units.includes(u.id)), take, cmds);
    else if (!this.attacking) this.planModernize(sim, army, take, cmds);

    // --- incidente de fronteira no preparo (Normal ou mais): 2 a 3 tropas atacam a borda vizinha
    if (preparing && level.harassment) this.planHarass(sim, hq, army, committed, cmds);

    // --- mercado interno: vende o excedente por suprimentos (o gargalo do meio de partida)
    this.planMarket(sim, mine, cap, res, cmds);

    // --- Fonte Central (2.1.0, Deserto): toma quando tem vantagem, deixa guarda quando é dona e manda a equipe da manutenção
    this.planSpring(sim, army, committed, pop.idle, cmds);

    // --- explorador: percorre a vizinhança e o centro do mapa (acha depósitos e o inimigo); fora da onda
    this.planScout(sim, hq, army, committed, cmds);
    if (sim.greatWar && overseas && !this.amphib) this.planSeaScout(sim, hq, own, cmds);

    // --- petróleo no mar (3.6.0): navio até o campo livre e navios de guerra contra a plataforma inimiga
    this.planOffshore(sim, own, mine, cmds);

    // --- domínio terrestre (05/12): a infantaria ocupa QG e prefeituras inimigas em 1 de vida e fica até caírem
    this.planHold(sim, army, committed, cmds);

    // --- ataque em ondas (unidades em modernização não contam: estão indisponíveis)
    // (além-mar, na Grande Guerra, quem já desembarcou não volta para a conta da próxima onda)
    const home = sim.greatWar && overseas ? this.landReach : null;
    const atHome = (u: Unit): boolean => !home || this.atHome(sim, u);
    const idle = army.filter((u) => u.order.kind === 'idle' && u.engageId === null && !u.refit && !committed.has(u.id) && atHome(u));
    // primeira ofensiva na hora da dificuldade, com o que tiver (pelo menos minFirstWave); depois, ondas cheias
    const firstOffensive = !Number.isFinite(this.lastWaveTick);
    const rested = this.op === null && sim.greatWar ? STAFF[sim.difficulty].restMul : 1;
    const ready = sim.tick >= Math.max(prep, sim.greatWar ? Math.round(PACE[sim.difficulty].firstAttackMinutes * 60 * TICK_RATE) : firstAttackTicks(sim.difficulty)) && sim.tick - this.lastWaveTick >= level.waveCooldownMinutes * (firstOffensive ? 1 : rested) * 60 * TICK_RATE;
    // exército parado de crescer (recursos esgotados ao alcance): ataca com o que tem
    if (army.length > this.armyPeak) {
      this.armyPeak = army.length;
      this.peakTick = sim.tick;
    }
    const stalled = sim.tick - this.peakTick >= AI_STALL_TICKS && idle.length >= AI_MIN_WAVE;
    // Grande Guerra: quem descansou demais também ataca com o que tem em casa, em vez de passar a partida parada
    const overdue = (!!sim.greatWar || !!level.raids) && sim.tick - this.lastWaveTick >= PACE[sim.difficulty].maxRestMinutes * 60 * TICK_RATE && idle.length >= PACE[sim.difficulty].smallWave;
    const timed = (firstOffensive && idle.length >= level.minFirstWave) || overdue;
    // Grande Guerra (26/12): por terra, a ofensiva é uma operação do estado-maior (reunião, barragem, assalto, retirada)
    if (sim.greatWar && (this.op || this.amphib)) {
      const target = this.op?.slot ?? objectiveNow?.slot;
      if (target !== undefined) markFront(sim, this.slot, target);
    }
    if (!sim.greatWar && level.raids && this.attacking && this.raid) markFront(sim, this.slot, this.raid.slot);
    if (this.raidOver(sim)) this.recall(sim, hq, army, committed, overseas, cmds);
    if (sim.greatWar && !overseas && !this.amphib) {
      this.planOffensive(sim, hq, idle, committed, ready && (idle.length >= this.waveSize || stalled || timed), cmds);
      return cmds;
    }
    if (sim.greatWar && overseas) {
      // além-mar: a tropa em terra segue nas fases da operação, os navios de guerra bombardeiam a costa, e a próxima leva já pode embarcar
      const ctx: StaffContext = { sim, slot: this.slot, home: this.rallyPoint(sim, hq), strength: unitStrength, committed, stand: true };
      if (this.op) this.op = stepOperation(ctx, this.op, [], cmds, () => (this.lastStrikeTick = -Infinity));
      const foe = this.op?.slot ?? objectiveNow?.slot;
      if (foe !== undefined && sim.formalWar(this.slot, foe) && !sim.truce) navalGunfire(ctx, foe, own.filter((u) => u.type === 'battleship' || u.type === 'frigate'), cmds);
      this.attacking = this.amphib !== null;
    }
    if (!this.attacking && (idle.length >= this.waveSize || stalled || timed) && ready) {
      const objective = this.enemyObjective(sim);
      // sem guerra formal não há ofensiva: pede a declaração e espera
      if (objective && !sim.formalWar(this.slot, objective.slot)) this.wantsWarWith = objective.slot;
      const target = objective && sim.formalWar(this.slot, objective.slot) && !this.waitTurn(sim, objective.slot) ? objective.pos : null;
      if (target && overseas) {
        // além-mar: embarca a onda nos navios (o desembarque sai na próxima fase)
        this.launchAmphib(sim, idle, ships, target, cmds);
        if (this.amphib) {
          // fragatas de escolta: vão na frente, até a costa do alvo, atacando o que acharem
          const escorts = own.filter((u) => (u.type === 'frigate' || u.type === 'submarine' || u.type === 'battleship') && u.order.kind === 'idle');
          const coast = sim.coastNear(target);
          if (escorts.length && coast) cmds.push({ type: 'attack_move', unitIds: escorts.map((u) => u.id), x: coast.x, y: coast.y });
          this.attacking = true;
          this.lastWaveTick = sim.tick;
          this.offensives++;
          this.openRaid(sim, objective!.slot);
          if (sim.greatWar) markFront(sim, this.slot, objective!.slot);
          if (this.amphib.units.length >= this.waveSize) this.waveSize = Math.min(this.waveSize + level.waveStep, level.maxWave);
          this.armyPeak = 0;
          this.peakTick = sim.tick;
        }
      } else if (target) {
        // guarda da base: as últimas tropas ficam para conter o contra-ataque (com a economia apertada, um
        // QG sem ninguém cai na primeira resposta do inimigo)
        let wave = idle.length > AI_HOME_GUARD + AI_MIN_WAVE ? idle.slice(0, idle.length - AI_HOME_GUARD) : idle;
        // Fácil e Normal (28/12): a mesma medida da Grande Guerra, cada ofensiva um pouco maior que a anterior
        // e nunca com mais que 60% do exército: o resto guarda a casa
        if (level.raids) wave = wave.slice(0, Math.min(waveCap(sim.difficulty, this.offensives), Math.max(level.minFirstWave, Math.round(troops * AI_WAVE_SHARE))));
        cmds.push({ type: 'attack_move', unitIds: wave.map((u) => u.id), x: target.x, y: target.y });
        this.attacking = true;
        this.lastWaveTick = sim.tick;
        this.offensives++;
        this.openRaid(sim, objective!.slot);
        // a primeira ofensiva, menor que a onda cheia, não faz a próxima crescer
        if (wave.length >= this.waveSize) this.waveSize = Math.min(this.waveSize + level.waveStep, level.maxWave);
        this.armyPeak = 0;
        this.peakTick = sim.tick;
      }
    } else if (this.amphib) {
      this.stepAmphib(sim, hq, cmds);
    } else if (this.attacking && army.every((u) => u.order.kind === 'idle' || committed.has(u.id))) {
      this.attacking = false;
    } else if (!this.attacking) {
      // reúne as tropas ociosas à frente do QG
      const rally = this.rallyPoint(sim, hq);
      const strays = idle.filter((u) => dist(u.pos, rally) > 8);
      if (strays.length > 0) cmds.push({ type: 'move', unitIds: strays.map((u) => u.id), x: rally.x, y: rally.y });
    }
    return cmds;
  }

  private openRaid(sim: Simulation, slot: Slot): void {
    this.raid = DIFFICULTY[sim.difficulty].raids ? { slot, razed: sim.players[this.slot]!.stats.structuresDestroyed } : null;
  }

  /** A incursão já fez o bastante (28/12): derrubou o combinado, ou o Centro de Comando do outro está perto de cair. */
  private raidOver(sim: Simulation): boolean {
    const raid = this.raid;
    if (!raid || !raidingOnly(sim.difficulty, sim.tick)) return false;
    if (sim.players[this.slot]!.stats.structuresDestroyed - raid.razed >= DIFFICULTY[sim.difficulty].raids!.razes) return true;
    const hq = sim.hqOf(raid.slot);
    return !!hq && hq.hp < hq.maxHp * 0.4 && sim.canSee(this.slot, hq);
  }

  /** Fim da incursão: a tropa volta para casa e o descanso conta de agora. Desembarcada, volta para a praia. */
  private recall(sim: Simulation, hq: Building, army: Unit[], committed: Set<number>, overseas: boolean, cmds: Command[]): void {
    const home = this.rallyPoint(sim, hq);
    if (this.raid) this.repelled = { slot: this.raid.slot, tick: sim.tick };
    this.raid = null;
    this.lastWaveTick = sim.tick;
    if (this.op && !overseas) {
      this.op.phase = 'withdraw';
      this.op.since = sim.tick;
    }
    const to = overseas ? this.op?.stage : home;
    const away = to ? army.filter((u) => !committed.has(u.id) && !u.refit && dist(u.pos, home) > 25) : [];
    if (away.length && to) cmds.push({ type: 'move', unitIds: away.map((u) => u.id), x: to.x, y: to.y });
    if (overseas) this.op = null;
  }

  /** Fácil e Normal: outra IA já está em cima deste país, então esta espera a vez (28/12: no jogo normal também). */
  private waitTurn(sim: Simulation, target: Slot): boolean {
    return PACE[sim.difficulty].turnSeconds > 0 && underAttack(sim, this.slot, target);
  }

  /**
   * Ofensiva terrestre da Grande Guerra (26/12, `warStaff.ts`): abre a operação quando a onda está pronta, ou antes, quando a força
   * parada na base é bem maior que a do inimigo à vista, e a conduz até o fim. Fora dela, as tropas se reúnem à frente do QG.
   */
  private planOffensive(sim: Simulation, hq: Building, idle: Unit[], committed: Set<number>, ready: boolean, cmds: Command[]): void {
    const level = DIFFICULTY[sim.difficulty];
    const home = this.rallyPoint(sim, hq);
    const ctx: StaffContext = { sim, slot: this.slot, home, strength: unitStrength, committed };
    const inOp = new Set(this.op?.units);
    const fresh = idle.filter((u) => !inOp.has(u.id) && u.type !== 'engineer' && u.type !== 'spy');
    const spare = fresh.length > AI_HOME_GUARD ? fresh.slice(0, fresh.length - AI_HOME_GUARD) : [];
    if (this.op) {
      const last = this.op;
      this.op = stepOperation(ctx, this.op, spare, cmds, () => {
        // a força aérea ataca junto com a barragem
        this.lastStrikeTick = -Infinity;
      }, waveCap(sim.difficulty, Math.max(0, this.offensives - 1)));
      this.attacking = this.op !== null;
      // o descanso conta do fim da operação
      if (!this.op) {
        this.lastWaveTick = sim.tick;
        if (last.phase === 'withdraw') this.repelled = { slot: last.slot, tick: sim.tick };
      }
      return;
    }
    if (ready && !sim.truce) {
      const objective = this.enemyObjective(sim);
      if (objective && !sim.formalWar(this.slot, objective.slot)) this.wantsWarWith = objective.slot;
      else if (objective && !this.waitTurn(sim, objective.slot)) {
        const wave = (fresh.length > AI_HOME_GUARD + AI_MIN_WAVE ? spare : fresh).slice(0, waveCap(sim.difficulty, this.offensives));
        if (wave.length) {
          this.op = openOperation(ctx, wave, objective, cmds);
          this.offensives++;
          this.openRaid(sim, objective.slot);
          markFront(sim, this.slot, objective.slot);
          this.attacking = true;
          this.lastWaveTick = sim.tick;
          if (wave.length >= this.waveSize!) this.waveSize = Math.min(this.waveSize! + level.waveStep, level.maxWave);
          this.armyPeak = 0;
          this.peakTick = sim.tick;
          return;
        }
      }
    }
    const strays = idle.filter((u) => dist(u.pos, home) > 8);
    if (strays.length) cmds.push({ type: 'move', unitIds: strays.map((u) => u.id), x: home.x, y: home.y });
  }

  /**
   * Força aérea e mísseis (dificuldade Normal ou mais), pelos mesmos comandos e regras do jogador:
   * aeronaves na base aérea (reconhecimento, caças e, com a base no nível 2, bombardeiros),
   * reconhecimento sobre a base inimiga, ataques a edifícios já descobertos e, com a pesquisa,
   * mísseis contra o alvo descoberto mais valioso. Só ataca em guerra declarada.
   */
  private planAir(sim: Simulation, mine: Building[], missiles: boolean, natTechs: readonly string[], take: (c: Cost) => boolean, cmds: Command[]): void {
    const air = sim.air;
    const rest = DIFFICULTY[sim.difficulty].airRest;
    const enemy = this.enemyObjective(sim);
    const atWar = enemy !== null && sim.formalWar(this.slot, enemy.slot);
    for (const base of mine) {
      if (!isAirfield(base.type) || base.progress < 1 || base.hp <= 0) continue;
      const planes = air.aircraftAt(base.id);
      const has = (t: AircraftType) => planes.filter((a) => a.type === t).length;
      // drone de ataque (23/11): da Era Digital em diante, até 2 na base (o servidor diz se pode)
      const want: AircraftType | null =
        base.type === 'airship_hangar'
          ? has('zeppelin') < 1
            ? 'zeppelin'
            : null
          : has('recon') === 0
          ? 'recon'
          : has('fighter') < 2
            ? 'fighter'
            : base.level >= 2 && has('bomber') < 1
              ? 'bomber'
              : has('drone') < 2 && air.buildBlocker(this.slot, base.id, 'drone') === null
                ? 'drone'
                : null;
      if (want && !planes.some((a) => a.state === 'building') && air.buildBlocker(this.slot, base.id, want) === null && take(AIRCRAFT[want].cost)) {
        cmds.push({ type: 'build_aircraft', buildingId: base.id, aircraftType: want });
      }
      if (!atWar || !enemy) continue;
      const ready = (types: AircraftType[]) => planes.filter((a) => a.state === 'ready' && types.includes(a.type)).map((a) => a.id);
      const known = sim.buildings.filter((b) => b.owner === enemy.slot && b.hp > 0 && air.isKnown(this.slot, b.id));
      // reconhecimento: sobre a base inimiga enquanto não houver alvos conhecidos (ou a cada minuto)
      const recon = ready(['recon']);
      if (recon.length && sim.tick - this.lastReconTick >= AI_RECON_EVERY_TICKS) {
        const at = known.length < 4 ? enemy.pos : (known[(sim.tick / AI_RECON_EVERY_TICKS) % known.length | 0]?.pos ?? enemy.pos);
        if (air.missionBlocker(this.slot, base.id, recon, 'recon', { x: at.x, y: at.y }) === null) {
          cmds.push({ type: 'air_mission', buildingId: base.id, aircraftIds: recon, mission: 'recon', x: at.x, y: at.y });
          this.lastReconTick = sim.tick;
        }
      }
      // drone (23/11): um por vez contra o alvo conhecido mais valioso, a cada janela de ataque
      const drone = ready(['drone'])[0];
      if (drone !== undefined && sim.tick - this.lastDroneTick >= AI_STRIKE_EVERY_TICKS * rest) {
        const target = this.airTarget(known);
        if (target && air.droneBlocker(this.slot, base.id, target.pos.x, target.pos.y) === null) {
          cmds.push({ type: 'launch_drone', buildingId: base.id, x: target.pos.x, y: target.pos.y });
          this.lastDroneTick = sim.tick;
        }
      }
      // ataque: caças e bombardeiros prontos contra o alvo conhecido mais valioso
      const strikers = ready(['fighter', 'bomber']);
      if (strikers.length && sim.tick - this.lastStrikeTick >= AI_STRIKE_EVERY_TICKS * rest) {
        const target = this.airTarget(known);
        if (target && air.missionBlocker(this.slot, base.id, strikers, 'strike', { buildingId: target.id }) === null) {
          cmds.push({ type: 'air_mission', buildingId: base.id, aircraftIds: strikers, mission: 'strike', targetId: target.id });
          this.lastStrikeTick = sim.tick;
        }
      }
      // zepelim (Grande Guerra): sai sozinho assim que está pronto
      const ship = ready(['zeppelin'])[0];
      if (ship !== undefined && (rest === 1 || sim.tick - this.lastAirshipTick >= AI_STRIKE_EVERY_TICKS * rest)) {
        const target = this.airTarget(known);
        if (target && air.missionBlocker(this.slot, base.id, [ship], 'strike', { buildingId: target.id }) === null) {
          cmds.push({ type: 'air_mission', buildingId: base.id, aircraftIds: [ship], mission: 'strike', targetId: target.id });
          this.lastAirshipTick = sim.tick;
        }
      }
    }
    if (!missiles || !natTechs.includes(MISSILE.tech)) return;
    for (const silo of mine) {
      if (silo.type !== 'missile_silo' || silo.progress < 1 || silo.hp <= 0) continue;
      if (air.missileBuildBlocker(this.slot, silo.id) === null && take(MISSILE.cost)) cmds.push({ type: 'build_missile', buildingId: silo.id });
      if (!atWar || !enemy) continue;
      const known = sim.buildings.filter((b) => b.owner === enemy.slot && b.hp > 0 && air.isKnown(this.slot, b.id));
      const target = this.airTarget(known);
      if (target && air.prepareBlocker(this.slot, silo.id, target.pos.x, target.pos.y) === null) cmds.push({ type: 'missile_prepare', buildingId: silo.id, x: target.pos.x, y: target.pos.y });
    }
    // lançamentos armados: autoriza (a mesma confirmação do jogador)
    for (const l of air.launches) if (l.owner === this.slot && l.state === 'armed') cmds.push({ type: 'missile_authorize', launchId: l.id });
  }

  private airTarget(known: Building[]): Building | null {
    let best: Building | null = null;
    let bestScore = Infinity;
    for (const b of known) {
      const rank = AIR_TARGETS.indexOf(b.type);
      const score = (rank < 0 ? AIR_TARGETS.length : rank) * 10000 + b.id;
      if (score < bestScore) {
        bestScore = score;
        best = b;
      }
    }
    return best;
  }

  /**
   * Incidente de fronteira: escolhe o vizinho mais próximo (sem guerra declarada), o ponto do
   * território dele mais perto da base da IA (a borda, onde ficam fazendas e serrarias) e manda 2 a
   * 3 tropas da guarnição. O servidor abre o incidente antes de aplicar a ordem.
   */
  /**
   * Fonte Central (2.1.0): as tropas que já estão lá e paradas ficam de guarda (fora da onda e da reunião); faltando
   * gente, manda um grupo de tropas paradas (sem explorador, engenheiro nem artilharia) se a força delas passa a do
   * inimigo visto perto da fonte pela margem da dificuldade, sem tirar a guarnição mínima de casa. Uma fonte de quem
   * está em paz com a IA e com o dono lá não é disputada (só se tornaria impasse). Dona em manutenção, manda cidadãos.
   */
  private planSpring(sim: Simulation, army: Unit[], committed: Set<number>, idleCitizens: number, cmds: Command[]): void {
    const sp = sim.spring;
    const c = sp.center();
    if (!c) return;
    const cfg = AI_SPRING[sim.difficulty];
    if (sim.tick < cfg.fromMinutes * 60 * TICK_RATE) return;
    if (sp.owner === this.slot && sp.maint > 0 && sp.crewTarget === 0 && idleCitizens > 0) cmds.push({ type: 'spring_crew', count: Math.min(SPRING.repairers, idleCitizens) });
    const fighter = (u: Unit) => springCounts(u) && u.type !== 'scout' && u.type !== 'engineer' && UNITS[u.type].weapon.minRange === undefined;
    const want = sp.owner === this.slot ? cfg.guard : cfg.group;
    // de guarda, só as que a fonte precisa: as que sobram (depois de tomar) voltam a reunir-se no QG
    const here = army.filter((u) => fighter(u) && sp.near(u.pos, SPRING.captureCells)).slice(0, Math.max(want, sp.owner === this.slot ? 0 : Infinity));
    for (const u of here) if (u.order.kind === 'idle') committed.add(u.id);
    if (here.length >= want) return;
    const rivals = sim.units.filter((e) => !sp.friendly(this.slot, e.owner) && springCounts(e) && sp.near(e.pos, SPRING.captureCells + 6) && sim.canSee(this.slot, e));
    const o = sp.owner;
    if (o >= 0 && !sp.friendly(this.slot, o) && !sim.hostile(this.slot, o) && rivals.some((e) => sp.friendly(e.owner, o))) return;
    const enemy = rivals.filter((e) => sim.hostile(this.slot, e.owner)).reduce((a, e) => a + unitStrength(e), 0);
    const pool = army
      .filter((u) => fighter(u) && !committed.has(u.id) && u.order.kind === 'idle' && u.engageId === null && !u.refit)
      .sort((a, b) => dist(a.pos, c) - dist(b.pos, c) || a.id - b.id);
    const go: Unit[] = [];
    let force = here.reduce((a, u) => a + unitStrength(u), 0);
    for (const u of pool) {
      if (pool.length - go.length <= AI_MIN_DEFENSE) break;
      if (here.length + go.length >= want && force >= cfg.ratio * enemy) break;
      go.push(u);
      force += unitStrength(u);
    }
    // sem vantagem (ou sem gente para mandar), não vai: perder o grupo não vale a comida
    if (!go.length || here.length + go.length < want || force < cfg.ratio * enemy) return;
    const to = sp.approach(go[0]!.pos, 1);
    cmds.push({ type: 'attack_move', unitIds: go.map((u) => u.id), x: to.x, y: to.y });
    for (const u of go) committed.add(u.id);
  }

  private planHarass(sim: Simulation, hq: Building, army: Unit[], committed: Set<number>, cmds: Command[]): void {
    if (sim.tick < AI_HARASS_FIRST_TICK || sim.tick - this.lastHarassTick < AI_HARASS_EVERY_TICKS) return;
    const objective = this.enemyObjective(sim);
    if (!objective || sim.formalWar(this.slot, objective.slot) || sim.pacted(this.slot, objective.slot)) return;
    const raiders = army.filter((u) => !committed.has(u.id) && u.order.kind === 'idle' && !u.refit && UNITS[u.type].weapon.minRange === undefined && !deploys(u.type)).slice(0, 3);
    if (raiders.length < 2) return;
    const edge = this.territoryEdge(sim, hq.pos, objective.slot);
    if (!edge) return;
    this.lastHarassTick = sim.tick;
    this.wantsIncident = { victim: objective.slot, pos: edge };
    cmds.push({ type: 'attack_move', unitIds: raiders.map((u) => u.id), x: edge.x, y: edge.y });
    for (const u of raiders) committed.add(u.id);
  }

  /** Célula do território de `owner` mais perto de `from` (centro, em coordenadas de mundo). */
  private territoryEdge(sim: Simulation, from: Vec2, owner: Slot): Vec2 | null {
    let best: Vec2 | null = null;
    let bestD = Infinity;
    for (let cy = 0; cy < sim.map.height; cy++)
      for (let cx = 0; cx < sim.map.width; cx++) {
        if (sim.territoryOwner(cx, cy) !== owner) continue;
        const c = sim.grid.cellCenter({ cx, cy });
        const d = dist(c, from);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
    if (!best) return null;
    // um pouco para dentro: as construções da borda ficam ao alcance
    const len = dist(best, from) || 1;
    return sim.clampToMap({ x: best.x + ((best.x - from.x) / len) * 6, y: best.y + ((best.y - from.y) / len) * 6 });
  }

  /**
   * Moderniza até duas unidades por avaliação, com a mesma regra (`checkModernize`) e o mesmo
   * comando do jogador. Fora do preparo, mantém metade do exército disponível.
   */
  private planModernize(sim: Simulation, army: Unit[], take: (c: Cost) => boolean, cmds: Command[]): void {
    const busy = army.filter((u) => u.refit).length;
    let room = Math.min(2, Math.floor(army.length / 2) - busy);
    for (const u of army) {
      if (room <= 0) return;
      if (u.refit || u.order.kind !== 'idle' || u.engageId !== null) continue;
      const ctx = sim.modernizeContext(u);
      const mod = MOD_IDS.find((m) => checkModernize(m, ctx).blocker === null);
      if (!mod || !take(MODS[mod].retrofit.cost)) continue;
      cmds.push({ type: 'modernize', unitIds: [u.id], mod });
      room--;
    }
  }

  /**
   * Escolhe no máximo uma melhoria: QG primeiro (destrava os demais), depois coleta, depósitos
   * que limitam a coleta e, fora do preparo, a produção militar. Usa exatamente a mesma avaliação
   * (`upgradePlan`) e o mesmo comando que o jogador humano.
   */
  /** Uma pesquisa militar por vez, na ordem; a antiaérea móvel sobe quando há ameaça aérea. */
  /**
   * Engenheiros de Combate da IA, pelas mesmas regras do jogador: o mais próximo vai até cada mina
   * inimiga que a IA já viu (parado ao lado, ele a remove) e, fora disso, um engenheiro ocioso
   * instala minas antitanque num arco à frente do QG, voltado para o inimigo.
   */
  private planEngineers(sim: Simulation, hq: Building, army: Unit[], committed: Set<number>, maxMines: number, take: (c: Cost) => boolean, cmds: Command[]): void {
    const engineers = army.filter((u) => u.type === 'engineer' && u.hp > 0 && !u.refit);
    if (!engineers.length) return;
    // quem está instalando uma mina fica de fora das ondas e da reunião
    for (const t of sim.mines.tasks) if (t.owner === this.slot) committed.add(t.unitId);
    const known = sim.mines.mines.filter((m) => m.owner !== this.slot && m.seenBy.includes(this.slot)).sort((a, b) => a.id - b.id);
    for (const m of known) {
      const e = engineers.filter((u) => !committed.has(u.id) && dist(u.pos, m.pos) < 40).sort((a, b) => dist(a.pos, m.pos) - dist(b.pos, m.pos) || a.id - b.id)[0];
      if (!e) continue;
      committed.add(e.id);
      const heading = e.order.kind === 'move' && dist(e.order.target, m.pos) < 1;
      if (dist(e.pos, m.pos) > MINE.clearRange * 0.7 && !heading) cmds.push({ type: 'move', unitIds: [e.id], x: m.pos.x, y: m.pos.y });
    }
    if (sim.mines.count(this.slot) >= maxMines) return;
    const layer = engineers.find((u) => !committed.has(u.id) && u.order.kind === 'idle');
    const objective = this.enemyObjective(sim);
    if (!layer || !objective) return;
    const toward = Math.atan2(objective.pos.y - hq.pos.y, objective.pos.x - hq.pos.x);
    for (let k = 0; k < maxMines * 2; k++) {
      // arco de ±0,9 rad em dois raios, começando pelo centro
      const side = k % 2 === 0 ? 1 : -1;
      const step = Math.ceil((k % maxMines) / 2);
      const radius = k < maxMines ? AI_MINE_RADIUS : AI_MINE_RADIUS + 3;
      const a = toward + side * step * AI_MINE_ARC_STEP;
      const p = sim.clampToMap({ x: hq.pos.x + Math.cos(a) * radius, y: hq.pos.y + Math.sin(a) * radius });
      if (sim.mines.mines.some((m) => dist(m.pos, p) < 1.5) || sim.mines.tasks.some((t) => dist(t.pos, p) < 1.5)) continue;
      if (sim.mines.layBlocker(this.slot, [layer.id], p.x, p.y)) continue;
      if (!take(MINE.cost)) return;
      cmds.push({ type: 'lay_mine', unitIds: [layer.id], x: p.x, y: p.y });
      committed.add(layer.id);
      return;
    }
  }

  /** Inicia a próxima pesquisa militar; devolve o custo da que ficou esperando por recursos. */
  private planResearch(sim: Simulation, mine: Building[], airThreat: boolean, take: (c: Cost) => boolean, cmds: Command[]): Cost | null {
    const center = mine.find((b) => b.type === 'research_center' && b.progress >= 1 && b.hp > 0 && !b.research && b.workers > 0);
    if (!center) return null;
    const done = sim.players[this.slot]!.militaryResearch ?? [];
    const order: MilitaryResearchId[] = airThreat
      ? ['tracked_armor', 'mobile_air_defense', 'field_artillery', 'antitank_weapons', 'rocket_systems', 'special_operations', 'modern_armor']
      : ['tracked_armor', 'field_artillery', 'antitank_weapons', 'rocket_systems', 'mobile_air_defense', 'modern_armor', 'special_operations'];
    // 1939: o que a virada abriu vem primeiro
    if (sim.greatWar === 2) order.sort((a, b) => Number(IN_1939_FIRST.includes(b)) - Number(IN_1939_FIRST.includes(a)));
    // engenharia de combate depois das armas antitanque (só quando a dificuldade usa minas)
    if (DIFFICULTY[sim.difficulty].engineers > 0) order.splice(order.indexOf('antitank_weapons') + 1, 0, 'combat_engineering');
    for (const id of order) {
      if (done.includes(id) || mine.some((b) => b.research?.id === id)) continue;
      if (militaryResearchBlocker(id, done, center.level, sim.eraOf(this.slot), sim.greatWar)) continue;
      // 02/11: conhecimento e US$ do caixa (sem eles, espera a escola formar mais, sem prender recursos)
      if ((sim.players[this.slot]!.knowledge ?? 0) < militaryResearchKnowledge(id)) return null;
      if (sim.national && sim.national.worksFundUsd(this.slot) < sim.militaryResearchUsd(this.slot, id)) return null;
      if (!take(MILITARY_RESEARCH[id].cost)) return MILITARY_RESEARCH[id].cost;
      cmds.push({ type: 'military_research', buildingId: center.id, researchId: id });
      return null;
    }
    return null;
  }

  /**
   * Zoneamento da IA: a cada minuto (a partir dos 8), com folga de energia, escolhe até 4 células livres coladas às
   * próprias estradas e as pinta, metade residencial e o resto entre comércio e indústria; para com 6 zonas sem lote.
   * Demole os lotes abandonados no mesmo ciclo.
   */
  private planZoning(sim: Simulation, cmds: Command[]): void {
    if (sim.tick < AI_ZONING_FROM_TICK || Math.floor(sim.tick / TICK_RATE) % 60 !== (this.slot * 7) % 60) return;
    const z = sim.zones;
    // lotes abandonados: demole para a zona voltar a crescer
    const ruins = [...z.lots].filter(([, l]) => l.owner === this.slot && l.abandoned).map(([i]) => i);
    if (ruins.length) cmds.push({ type: 'zone_demolish', cells: ruins.slice(0, 50) });
    let free = 0;
    for (const [i, zone] of z.zones) if (zone.owner === this.slot && !z.lots.has(i)) free++;
    if (free >= 6) return;
    // cada lote gasta energia: só zoneia com folga na rede
    const power = sim.power ? sim.powerInfo[this.slot] : undefined;
    if (power && power.supply - power.demand < 4) return;
    const W = sim.map.width;
    const roads = new Set(sim.roads.filter((r) => r.owner === this.slot).map((r) => r.i));
    if (!roads.size) return;
    const allRoads = new Set(sim.roads.map((r) => r.i));
    const picked: number[] = [];
    for (const r of roads) {
      for (const d of [-W, W, -1, 1]) {
        const i = r + d;
        if (picked.length >= 4) break;
        if (i < 0 || i >= W * sim.map.height || z.zones.has(i) || picked.includes(i)) continue;
        if (!z.cellProblem(this.slot, i, roads, allRoads)) picked.push(i);
      }
      if (picked.length >= 4) break;
    }
    if (!picked.length) return;
    const half = Math.ceil(picked.length / 2);
    cmds.push({ type: 'zone_paint', cells: picked.slice(0, half), kind: 'res' });
    const rest = picked.slice(half);
    const mid = Math.ceil(rest.length / 2);
    if (rest.length) cmds.push({ type: 'zone_paint', cells: rest.slice(0, mid), kind: 'com' });
    if (rest.length > mid) cmds.push({ type: 'zone_paint', cells: rest.slice(mid), kind: 'ind' });
  }

  /** Recurso com a maior sobra acima da reserva (e quanto sobra), ou null. */
  private surplus(sim: Simulation, cap: Stockpile, res: Stockpile): { r: MarketResource; extra: number } | null {
    let best: { r: MarketResource; extra: number } | null = null;
    for (const r of MARKET_RESOURCES) {
      // Grande Guerra: em guerra, o armazém vira suprimento mais cedo (as tropas pesadas param sem ele)
      const keep = sim.greatWar && res.supplies < 200 ? Math.max(AI_MARKET_KEEP, cap[r] * 0.25) : Math.max(AI_MARKET_KEEP, cap[r] * AI_MARKET_KEEP_FRACTION);
      const extra = res[r] - keep;
      // preço já muito baixo (vendeu demais há pouco): espera a recuperação
      const price = marketPrice(r, sim.players[this.slot]!.marketPressure?.[r] ?? 0);
      if (extra >= AI_MARKET_LOT && price >= MARKET.rates[r] * AI_MARKET_MIN_PRICE && (!best || extra * price > best.extra * marketPrice(best.r, 0))) best = { r, extra };
    }
    return best;
  }

  /** Uma venda por vez, a cada AI_MARKET_EVERY_TICKS, enquanto houver sobra e espaço para os suprimentos. */
  private planMarket(sim: Simulation, mine: Building[], cap: Stockpile, res: Stockpile, cmds: Command[]): void {
    if (sim.tick - this.lastMarketTick < AI_MARKET_EVERY_TICKS) return;
    const market = mine.find((b) => b.type === 'market' && b.progress >= 1 && b.hp > 0);
    if (!market || (cap.supplies > 0 && res.supplies > cap.supplies * 0.8)) return;
    const best = this.surplus(sim, cap, res);
    if (!best) return;
    // lote proporcional à sobra (até 5 lotes): com a coleta alta, um lote pequeno não acompanhava a renda
    const quantity = Math.min(AI_MARKET_LOT * 5, Math.floor(best.extra / AI_MARKET_LOT) * AI_MARKET_LOT);
    cmds.push({ type: 'market_sell', buildingId: market.id, resource: best.r, quantity });
    this.lastMarketTick = sim.tick;
  }

  /**
   * Comércio entre nações (02/11), a cada 10 s: um anúncio de venda aberto por vez com a maior sobra (o que passa de
   * 35% da capacidade, a 15% acima da referência); compra anúncio de quem não está em guerra quando um recurso cai
   * abaixo de 20% da capacidade e o preço por unidade não passa de 1,5× a referência; abaixo de 8% e sem anúncio, compra
   * um lote do mercado mundial. Acima de 85% da capacidade, vende o excedente ao mercado mundial (03/11).
   */
  private planTrade(sim: Simulation, mine: Building[], cmds: Command[]): void {
    if (sim.tick - this.lastTradeTick < AI_TRADE_EVERY_TICKS) return;
    this.lastTradeTick = sim.tick;
    if (!mine.some((b) => b.type === 'market' && b.progress >= 1 && b.hp > 0)) return;
    const t = sim.trade;
    const me = this.slot;
    const res = sim.players[me]!.resources;
    const cap = sim.capacity(me);
    // vende: um anúncio aberto por vez
    if (!t.listings.some((l) => l.seller === me && l.status === 'open')) {
      let best: { r: TradeResource; extra: number } | null = null;
      for (const r of TRADE_RESOURCES) {
        if (isGemTrade(r)) continue;
        const extra = t.sellable(me, r) - Math.max(AI_MARKET_KEEP, cap[r] * 0.35);
        if (extra >= AI_TRADE_LOT && (!best || extra * REF_PRICE[r] > best.extra * REF_PRICE[best.r])) best = { r, extra };
      }
      if (best) {
        const quantity = Math.min(AI_TRADE_LOT * 4, Math.floor(best.extra / 50) * 50);
        cmds.push({ type: 'trade_list', kind: 'sale', items: [{ resource: best.r, quantity }], priceUsd: Math.round(REF_PRICE[best.r] * quantity * 1.15) });
      }
    }
    // armazém quase cheio (03/11): o excedente vai para o mercado mundial em vez de parar a produção. Sem caixa (28/12), vende
    // bem antes de encher, a começar pelo que vale mais (menos o carvão, que acende as usinas)
    const broke = sim.isBroke(me, AI_BROKE_USD);
    const [from, keep] = broke ? [0.4, 0.25] : [0.85, 0.6];
    const goodsOrder = broke ? [...TRADE_RESOURCES].sort((a, b) => REF_PRICE[b] - REF_PRICE[a]) : TRADE_RESOURCES;
    for (const r of goodsOrder) {
      if (isGemTrade(r) || cap[r] <= 0 || res[r] < cap[r] * (broke && r === 'coal' ? 0.85 : from)) continue;
      const quantity = Math.min(AI_TRADE_LOT * 2, Math.floor((res[r] - cap[r] * keep) / 50) * 50);
      const mode = TRANSPORT_MODES.find((m) => quantity > 0 && t.worldBlocker(me, 'sell', r, quantity, m) === null);
      if (mode) {
        cmds.push({ type: 'trade_world', side: 'sell', resource: r, quantity, mode });
        break;
      }
    }
    // gemas (2.5.0): vende em lotes pequenos quando o preço mundial está bom (ou o armazém enche), nunca tudo de uma
    // vez (a venda derruba o preço); o resto fica guardado esperando a alta
    for (const r of ['diamond', 'jade'] as const) {
      const have = Math.floor(t.sellable(me, r));
      if (have < AI_GEM_LOT[r] / 2) continue;
      const q = t.worldQuote(me, r);
      const full = cap[r] > 0 && res[r] >= cap[r] * 0.8;
      if (!full && !broke && q.sell < REF_PRICE[r] * TRADE.worldSellMul * (r === 'diamond' ? 1.05 : 0.95)) continue;
      const quantity = Math.min(have, q.left, AI_GEM_LOT[r]);
      const mode = TRANSPORT_MODES.find((m) => quantity > 0 && t.worldBlocker(me, 'sell', r, quantity, m) === null);
      if (mode) cmds.push({ type: 'trade_world', side: 'sell', resource: r, quantity, mode });
    }
    // compra: o recurso mais em falta
    for (const r of TRADE_RESOURCES) {
      if (isGemTrade(r) || cap[r] <= 0 || res[r] >= cap[r] * 0.2) continue;
      const room = cap[r] - res[r];
      for (const l of t.listings) {
        if (l.status !== 'open' || l.seller === me) continue;
        const it = l.items.find((i) => i.resource === r);
        if (!it || it.quantity > room) continue;
        const per = l.kind === 'sale' ? l.priceUsd / it.quantity : t.perDelivery(l.priceUsd, l.everyDays) / it.quantity;
        if (l.items.length > 1 || per > REF_PRICE[r] * 1.5) continue;
        if (l.kind === 'contract' && t.contracts.some((c) => c.buyer === me && c.status === 'active')) continue;
        const mode = TRANSPORT_MODES.find((m) => t.buyBlocker(me, l, m) === null);
        if (mode) {
          cmds.push({ type: 'trade_buy', listingId: l.id, mode });
          return;
        }
      }
      if (res[r] < cap[r] * 0.08) {
        const quantity = Math.min(AI_TRADE_LOT, Math.floor(room));
        const mode = TRANSPORT_MODES.find((m) => quantity > 0 && t.worldBlocker(me, 'buy', r, quantity, m) === null);
        if (mode && (t.link?.spendable(me) ?? 0) > AI_WORLD_MIN_CAIXA) {
          cmds.push({ type: 'trade_world', side: 'buy', resource: r, quantity, mode });
          return;
        }
      }
    }
  }

  private planUpgrade(sim: Simulation, mine: Building[], budget: Stockpile, take: (c: Cost) => boolean, cmds: Command[], onlyHq = false): void {
    if (sim.tick < AI_FIRST_UPGRADE_TICK || mine.some((b) => b.upgrade)) return;
    const hq = mine.find((b) => b.type === 'hq');
    if (!hq) return;
    const income = sim.incomePerSecond(this.slot);
    const minutes = sim.tick / TICK_RATE / 60;
    const preparing = sim.tick < sim.prepTicks;
    const res = sim.players[this.slot]!.resources;
    const cap = sim.capacity(this.slot);
    const pop = sim.population(this.slot);
    const full = (r: ResourceType) => cap[r] > 0 && res[r] >= cap[r] * 0.7;
    // depósitos que limitam a próxima melhoria de alguma coleta (requisito de logística)
    const neededStorage = new Set<BuildingType>();
    for (const b of mine) {
      const g = BUILDINGS[b.type].gather;
      if (!g || b.progress < 1) continue;
      const blocked = sim.upgradePlan(b, AI_SPEC[b.type] ?? null).requirements.find((r) => r.key === 'storage' && !r.met);
      if (blocked) neededStorage.add(g.resource === 'food' ? 'silo' : g.resource === 'oil' ? 'oil_tank' : 'warehouse');
    }
    const storageWanted = (t: BuildingType) =>
      neededStorage.has(t) || (t === 'silo' ? full('food') : t === 'oil_tank' ? full('oil') : full('wood') || full('stone') || full('iron'));
    const order = (b: Building): number => {
      if (b.type === 'hq') return b.level < 2 + Math.floor(minutes / 5) ? 0 : 9;
      if (BUILDINGS[b.type].gather) return b.status === 'ok' ? 1 : 9;
      if (b.type === 'warehouse' || b.type === 'silo' || b.type === 'oil_tank') return storageWanted(b.type) ? 2 : 9;
      if (b.type === 'barracks' || b.type === 'factory') return preparing ? 9 : 3;
      // 1939 (25/12): o arsenal novo pede o Centro de Pesquisa no nível 2, antes de mais um nível do QG
      if (b.type === 'research_center' && sim.greatWar === 2 && b.level < 2) return -1;
      // centro de pesquisa: sobe de nível quando a próxima pesquisa exige
      if (b.type === 'research_center') return b.level < 3 ? 3 : 9;
      // termelétrica a combustível (3.6.0): com a Refinaria pronta e petróleo de sobra; antes das outras quando falta luz
      if (b.type === 'coal_plant') {
        const power = sim.powerInfo[this.slot];
        if (res.oil < 200 || !mine.some((r) => r.type === 'refinery' && r.progress >= 1 && !r.generating)) return 9;
        return power && power.supply < power.demand ? 1 : 3;
      }
      if (b.type === 'residential' || b.type === 'house') return pop.total >= pop.cap - 3 ? 4 : 9;
      return 6;
    };
    const candidates = mine.filter((b) => b.progress >= 1 && b.hp > 0 && (onlyHq ? b.type === 'hq' : order(b) < 9)).sort((a, b) => order(a) - order(b) || a.level - b.level || a.id - b.id);
    for (const b of candidates) {
      const plan = sim.upgradePlan(b, AI_SPEC[b.type] ?? null);
      if (plan.toLevel === null) continue;
      // o QG destrava todo o resto: se só faltam recursos ou verba, junta para ele em vez de gastar em outra obra
      const saving = order(b) <= 0 && plan.blocker !== null && (plan.blocker.startsWith('Recursos') || plan.blocker.startsWith('Verba'));
      if (saving) return;
      if (plan.blocker) continue;
      // mantém reserva para recrutas e emergências (comida só com a renda negativa: a formação de
      // cidadãos consome toda a comida que entra, e a reserva fixa travava as melhorias)
      // (o QG da próxima era não guarda reserva de suprimentos: ela vem da própria reserva do QG, antes das tropas)
      const reserve: Cost = { supplies: onlyHq ? 0 : 120, food: income.food < 0 ? 80 : 0 };
      const left = { ...budget };
      for (const r of RESOURCE_TYPES) left[r] -= (plan.cost[r] ?? 0) + (reserve[r] ?? 0);
      if (RESOURCE_TYPES.some((r) => left[r] < 0)) continue;
      // a manutenção extra não pode deixar o saldo de suprimentos/petróleo negativo
      if (income.supplies - (plan.upkeepDelta.supplies ?? 0) < 0.4 || income.oil - (plan.upkeepDelta.oil ?? 0) < 0) continue;
      if (!take(plan.cost)) continue;
      const spec = plan.specChoice ? AI_SPEC[b.type] : undefined;
      cmds.push(spec ? { type: 'upgrade', buildingId: b.id, spec } : { type: 'upgrade', buildingId: b.id });
      return;
    }
  }

  /**
   * Liga cada prefeitura pronta ao QG por estrada (uma obra por vez, até 40 células, a partir do QG),
   * com a mesma regra e o mesmo custo do jogador. Com as cidades ligadas, liga também as coletas e
   * usinas próximas (+15% de produção), só em trechos curtos e com mais pedra de folga. Espera quando
   * há ameaça perto da base ou quando a estrada deixaria a pedra abaixo da reserva.
   */
  private planRoads(sim: Simulation, hq: Building, mine: Building[], budget: Stockpile, take: (c: Cost) => boolean, cmds: Command[], powerOnly = false): void {
    if (sim.tick - this.lastRoadTick < AI_ROAD_COOLDOWN_TICKS) return;
    if (this.nearestThreat(sim, mine)) return;
    // rede elétrica: construções paradas longe da malha ganham estrada até o QG (a energia anda por ela)
    if (sim.power) {
      const near = this.meshNear(sim);
      const W2 = sim.map.width;
      for (const b of mine) {
        if (!(POWER_USE[b.type]?.stops || POWER_USE[b.type]?.slows) || b.progress < 1 || b.hp <= 0 || sim.hasLight(b) || near(b.cell, sizeOf(b))) continue;
        const route = this.roadRoute(sim, b, hq);
        if (!route) continue;
        const fresh = route.filter((c) => sim.map.terrain[c.cy * W2 + c.cx] !== Terrain.Road).slice(0, ROAD.maxCells);
        if (!fresh.length) continue;
        const plan = sim.roadPlan(this.slot, fresh);
        if (plan.error) continue;
        const stone = plan.stone;
        if (budget.stone - stone < 10) return;
        if (!take({ stone })) return;
        cmds.push({ type: 'build_road', cells: fresh });
        this.lastRoadTick = sim.tick;
        return;
      }
    }
    if (powerOnly) return;
    const cities = mine.filter((b) => b.type === 'city_hall' && b.progress >= 1 && b.hp > 0);
    for (const city of cities) {
      if (roadLink(sim, this.slot, hq, city)) continue;
      const route = this.roadRoute(sim, hq, city);
      if (!route) continue;
      const W = sim.map.width;
      const fresh = route.filter((c) => sim.map.terrain[c.cy * W + c.cx] !== Terrain.Road).slice(0, ROAD.maxCells);
      if (!fresh.length) continue;
      const plan = sim.roadPlan(this.slot, fresh);
      if (plan.error) continue;
      const stone = plan.stone;
      if (budget.stone - stone < AI_ROAD_STONE_RESERVE) return;
      if (!take({ stone })) return;
      cmds.push({ type: 'build_road', cells: fresh });
      this.lastRoadTick = sim.tick;
      return;
    }
    // cidades ligadas: coletas e usinas sem estrada (as que mais produzem primeiro), por trechos curtos
    const producers = mine
      .filter((b) => (BUILDINGS[b.type].gather || BUILDINGS[b.type].process) && b.progress >= 1 && b.hp > 0 && b.status !== 'depleted' && !sim.roadLinked(b))
      .sort((a, b) => sim.buildingRate(b) - sim.buildingRate(a) || a.id - b.id);
    const W = sim.map.width;
    for (const b of producers) {
      const route = this.roadRoute(sim, b, hq);
      if (!route) continue;
      const fresh = route.filter((c) => sim.map.terrain[c.cy * W + c.cx] !== Terrain.Road);
      if (!fresh.length || fresh.length > AI_ROAD_PRODUCTION_MAX_CELLS) continue;
      const plan = sim.roadPlan(this.slot, fresh);
      if (plan.error) continue;
      const stone = plan.stone;
      if (budget.stone - stone < AI_ROAD_PRODUCTION_RESERVE) return;
      if (!take({ stone })) return;
      cmds.push({ type: 'build_road', cells: fresh });
      this.lastRoadTick = sim.tick;
      return;
    }
  }

  /**
   * Traçado de estrada entre dois edifícios (Dijkstra na grade, vizinhas norte/sul/leste/oeste): sai
   * de uma célula colada ao QG e chega a uma colada à prefeitura. Estrada existente quase não custa
   * (é reaproveitada); planície livre no próprio território custa 1 e solo fértil livre, 3; água, rocha,
   * floresta, lama, minério, construções, plantações e território alheio ficam de fora (o traçado desvia).
   */
  /**
   * Rodovia até os vizinhos (02/11), a cada 30 s: com Terminal Comercial pronto e pedra de folga, leva a rodovia do
   * próprio terminal em direção ao do vizinho mais próximo que não está em guerra (nem sob sanções) e ainda não tem rota
   * por caminhão. Constrói só no próprio território e na terra neutra; no país do vizinho, só aproveita as estradas que
   * ele já tem. Se faltar a parte dele, vai até a borda neutra e espera o vizinho chegar (até `HIGHWAY.maxCells` por vez).
   */
  private planHighways(sim: Simulation, mine: Building[], budget: Stockpile, take: (c: Cost) => boolean, cmds: Command[]): void {
    if (sim.tick - this.lastHighwayTick < AI_HIGHWAY_COOLDOWN_TICKS) return;
    if (sim.national && !sim.national.techs(this.slot).includes('road_engineering')) return;
    const market = mine.find((b) => b.type === 'market' && b.progress >= 1 && b.hp > 0);
    if (!market || budget.stone < AI_HIGHWAY_STONE_RESERVE + HIGHWAY.stonePerCell * 5) return;
    this.lastHighwayTick = sim.tick;
    const t = sim.trade;
    const theirs = sim.buildings
      .filter((b) => b.type === 'market' && b.owner !== this.slot && b.progress >= 1 && b.hp > 0 && t.accessBlocker(this.slot, b.owner) === null && typeof t.route(this.slot, b.owner, 'road') === 'string')
      .sort((a, b) => Math.hypot(a.pos.x - market.pos.x, a.pos.y - market.pos.y) - Math.hypot(b.pos.x - market.pos.x, b.pos.y - market.pos.y));
    const W = sim.map.width;
    for (const target of theirs.slice(0, 2)) {
      const route = this.roadRoute(sim, market, target, true);
      if (!route) continue;
      // só até a borda do que o país já conhece (05/11): a regra do jogador vale para a IA
      const known = route.findIndex((c) => !sim.knownCell(this.slot, c.cx, c.cy));
      const fresh = (known < 0 ? route : route.slice(0, known)).filter((c) => sim.map.terrain[c.cy * W + c.cx] !== Terrain.Road).slice(0, HIGHWAY.maxCells);
      if (!fresh.length) continue;
      const stone = fresh.length * HIGHWAY.stonePerCell;
      const cells = budget.stone - stone < AI_HIGHWAY_STONE_RESERVE ? fresh.slice(0, Math.floor((budget.stone - AI_HIGHWAY_STONE_RESERVE) / HIGHWAY.stonePerCell)) : fresh;
      if (cells.length < 3) return;
      if (sim.highwayPlan(this.slot, cells).error) continue;
      if (!take({ stone: cells.length * HIGHWAY.stonePerCell })) return;
      cmds.push({ type: 'build_road', cells, highway: true });
      return;
    }
  }

  private roadRoute(sim: Simulation, from: Building, to: Building, highway = false): Cell[] | null {
    const W = sim.map.width;
    const H = sim.map.height;
    const T = sim.map.terrain;
    // células já exploradas por alguma coleta (a plantação de uma fazenda) não viram estrada
    const claimed = new Set<number>();
    for (const b of sim.buildings) for (const i of b.claims) claimed.add(i);
    const stepCost = (i: number): number => {
      const t = T[i];
      if (t === Terrain.Road) return 0.2;
      // túnel (23/11): pela rocha, no próprio território, custando o que a obra custa a mais
      if (!highway && t !== undefined && TUNNEL_TERRAIN.has(t)) return sim.territory[i] === this.slot ? ROAD.tunnelMul : Infinity;
      if (t !== Terrain.Plains && t !== Terrain.Fertile) return Infinity;
      if (claimed.has(i)) return Infinity;
      if (sim.territory[i] !== this.slot) {
        // rodovia: só terra neutra fora do próprio país (no território do vizinho, só o que já é estrada dele)
        const o = sim.territory[i] ?? -1;
        if (!highway || o >= 0) return Infinity;
        return 1;
      }
      if (sim.grid.occupant(i % W, Math.floor(i / W)) !== 0) return Infinity;
      // solo fértil livre vale uma fazenda futura: só se não houver planície por perto
      return t === Terrain.Fertile ? 3 : 1;
    };
    const ring = (b: Building): number[] => {
      const size = sizeOf(b);
      const out: number[] = [];
      for (let dy = -1; dy <= size; dy++)
        for (let dx = -1; dx <= size; dx++) {
          if (dx >= 0 && dx < size && dy >= 0 && dy < size) continue;
          // os cantos diagonais não ligam pelas vizinhas norte/sul/leste/oeste do edifício
          if ((dx === -1 || dx === size) && (dy === -1 || dy === size)) continue;
          const cx = b.cell.cx + dx;
          const cy = b.cell.cy + dy;
          if (cx >= 0 && cy >= 0 && cx < W && cy < H && stepCost(cy * W + cx) < Infinity) out.push(cy * W + cx);
        }
      return out;
    };
    const goals = new Set(ring(to));
    if (!goals.size && !highway) return null;
    // rodovia: se não chega ao terminal do vizinho (falta a parte dele), vai até a célula alcançada mais perto dele
    let near = -1;
    let nearD = Infinity;
    const tx = to.cell.cx + sizeOf(to) / 2;
    const ty = to.cell.cy + sizeOf(to) / 2;
    const best = new Float64Array(W * H).fill(Infinity);
    const prev = new Int32Array(W * H).fill(-1);
    // fila de prioridade (heap binário de [custo, célula])
    const heap: [number, number][] = [];
    const push = (c: number, i: number) => {
      heap.push([c, i]);
      for (let k = heap.length - 1; k > 0; ) {
        const p = (k - 1) >> 1;
        if (heap[p]![0] <= heap[k]![0]) break;
        [heap[p], heap[k]] = [heap[k]!, heap[p]!];
        k = p;
      }
    };
    const pop = (): [number, number] => {
      const top = heap[0]!;
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let k = 0; ; ) {
          const l = 2 * k + 1;
          const r = l + 1;
          let m = k;
          if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l;
          if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k]!, heap[m]!];
          k = m;
        }
      }
      return top;
    };
    for (const i of ring(from)) {
      best[i] = stepCost(i);
      push(best[i]!, i);
    }
    while (heap.length) {
      const [c, i] = pop();
      if (c > best[i]!) continue;
      if (highway) {
        const d = Math.hypot((i % W) + 0.5 - tx, Math.floor(i / W) + 0.5 - ty);
        if (d < nearD) {
          nearD = d;
          near = i;
        }
      }
      if (goals.has(i)) {
        const path: Cell[] = [];
        for (let k = i; k !== -1; k = prev[k]!) path.push({ cx: k % W, cy: Math.floor(k / W) });
        return path.reverse();
      }
      const cx = i % W;
      const cy = Math.floor(i / W);
      // estrada comum também anda pela quina (23/11: a diagonal liga energia e cargas); a rodovia só pelos lados
      for (const [dx, dy] of highway ? ROAD_STEPS.slice(0, 4) : ROAD_STEPS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx;
        const nc = c + stepCost(n) * (dx && dy ? Math.SQRT2 : 1);
        if (nc < best[n]!) {
          best[n] = nc;
          prev[n] = i;
          push(nc, n);
        }
      }
    }
    if (highway && near >= 0) {
      const path: Cell[] = [];
      for (let k = near; k !== -1; k = prev[k]!) path.push({ cx: k % W, cy: Math.floor(k / W) });
      return path.reverse();
    }
    return null;
  }

  private nearestThreat(sim: Simulation, mine: Building[]): Entity | null {
    let best: Entity | null = null;
    let bestD = Infinity;
    for (const e of sim.units) {
      if (!sim.hostile(this.slot, e.owner)) continue;
      for (const b of mine) {
        const d = dist(e.pos, b.pos);
        if (d < 22 && d < bestD && sim.isVisibleTo(this.slot, e.pos)) {
          bestD = d;
          best = e;
        }
      }
    }
    return best;
  }

  /** Reparo (05/12): no máximo um edifício novo por avaliação, só com cidadão ocioso e longe da luta. */
  private planRepair(sim: Simulation, mine: Building[], idle: number, cmds: Command[]): void {
    if (idle < 1 || mine.some((b) => (b.repairTarget ?? 0) > 0 && (b.repairers ?? 0) < (b.repairTarget ?? 0))) return;
    const cs = sim.map.cellSize;
    const hurt = mine
      .filter((b) => b.progress >= 1 && b.hp > 0 && b.hp < b.maxHp * 0.6 && !b.repairTarget && b.fallenUntil === undefined)
      .filter((b) => !sim.units.some((u) => sim.hostile(this.slot, u.owner) && dist(u.pos, b.pos) < 14 * cs))
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    const b = hurt[0];
    if (b) cmds.push({ type: 'repair', buildingId: b.id, count: Math.min(2, idle) });
  }

  /**
   * Domínio terrestre (05/12): QG ou prefeitura inimiga à vista que só cai com infantaria (1 de vida) ou capital ocupada.
   * Até 4 infantes ficam junto dela: os que já estão perto ou a caminho contam, e faltando vão os ociosos mais próximos.
   * Quem segue atirando nela (artilharia, blindados) também fica de fora da conta da onda: o prédio não cai sem a
   * infantaria e, antes, essas tropas prendiam a IA no "atacando" para sempre.
   */
  private planHold(sim: Simulation, army: Unit[], committed: Set<number>, cmds: Command[]): void {
    if (!sim.groundRule || raidingOnly(sim.difficulty, sim.tick)) return;
    const reach = CAPITAL.holdCells * sim.map.cellSize;
    const foot = army.filter((u) => UNITS[u.type].armor === 'infantry' && UNITS[u.type].weapon.damage > 0 && !UNITS[u.type].stealth && !u.refit);
    for (const b of sim.buildings) {
      if ((b.type !== 'hq' && b.type !== 'city_hall') || b.progress < 1 || !sim.hostile(this.slot, b.owner)) continue;
      if (b.fallenUntil === undefined && b.hp > Math.max(1, b.maxHp * 0.02)) continue;
      if (!sim.canSee(this.slot, b)) continue;
      for (const u of army) if (u.engageId === b.id || (u.order.kind === 'attack' && u.order.targetId === b.id)) committed.add(u.id);
      const near = foot.filter((u) => sim.distanceToEdge(u.pos, b) <= reach || (u.order.kind === 'attackMove' && dist(u.order.target, b.pos) <= reach));
      for (const u of near) committed.add(u.id);
      if (near.length >= 2) continue;
      const go = foot
        .filter((u) => !committed.has(u.id) && u.order.kind === 'idle')
        .sort((a, c) => dist(a.pos, b.pos) - dist(c.pos, b.pos))
        .slice(0, 4 - near.length);
      if (!go.length) continue;
      for (const u of go) committed.add(u.id);
      cmds.push({ type: 'attack_move', unitIds: go.map((u) => u.id), x: b.pos.x, y: b.pos.y });
    }
  }

  private enemyObjective(sim: Simulation): { pos: Vec2; slot: Slot } | null {
    // posições iniciais são conhecidas; mira o QG adversário vivo mais próximo
    let best: { pos: Vec2; slot: Slot } | null = null;
    let bestD = Infinity;
    const hq = sim.hqOf(this.slot)!;
    // com várias nações: ignora aliados e prefere quem já está em guerra com outro (enfraquecido,
    // e sem abrir uma segunda frente contra si) ou quem já perdeu o QG de vista
    sim.players.forEach((p) => {
      if (p.slot === this.slot || p.defeated || sim.pacted(this.slot, p.slot)) return;
      const spawn = sim.map.spawns[p.slot];
      if (!spawn) return;
      const pos = sim.grid.cellCenter(spawn);
      const busy = sim.players.some((o) => o.slot !== p.slot && o.slot !== this.slot && !o.defeated && sim.formalWar(o.slot, p.slot));
      let d = dist(pos, hq.pos) * (busy ? 0.75 : 1) * (sim.formalWar(this.slot, p.slot) ? 0.85 : 1);
      // Fácil e Normal, jogo normal (28/12): o mesmo cuidado; antes, um país atacado atraía as outras IAs
      if (!sim.greatWar && busy && PACE[sim.difficulty].turnSeconds > 0) d *= 1.6;
      if (!sim.greatWar && DIFFICULTY[sim.difficulty].raids && this.repelled?.slot === p.slot && sim.tick - this.repelled.tick < AI_REPELLED_TICKS) d *= 1.5;
      if (sim.greatWar) {
        // (26/12) no Fácil e no Normal, quem já está em guerra não atrai mais um; quem dá para alcançar por terra vem antes de quem
        // pede navio; e depois de um recuo a IA olha para outro lado por um tempo
        if (busy && PACE[sim.difficulty].turnSeconds > 0) d *= 1.6;
        if (this.overseas(sim, pos)) d *= 1.5;
        if (this.repelled?.slot === p.slot && sim.tick - this.repelled.tick < AI_REPELLED_TICKS) d *= 1.5;
      }
      if (d < bestD) {
        bestD = d;
        best = { pos, slot: p.slot };
      }
    });
    return best;
  }

  /**
   * Produção do Porto (03/11): navios de desembarque para a onda além-mar, até 2 fragatas de escolta (com a pesquisa),
   * submarinos de ataque (1 além-mar, 2 se já viu submarino inimigo; só submarino acerta submarino) e um cargueiro
   * para o comércio por mar (com Terminal Comercial) e, por fim, 2 pesqueiros por porto (05/11).
   */
  private portMix(sim: Simulation, own: Unit[], mine: Building[], overseas: boolean, preparing: boolean, fleet: number, techs: readonly string[]): UnitType[] | null {
    const queued = (t: UnitType) => own.filter((u) => u.type === t).length + mine.reduce((a, x) => a + x.queue.filter((q) => q.unitType === t).length, 0);
    const has = (t: UnitType) => !UNITS[t].requiresTech || !sim.national || techs.includes(UNITS[t].requiresTech!);
    // sem caixa e sem estrada até a borda: primeiro o cargueiro, que exporta a sobra
    if (sim.isBroke(this.slot, AI_BROKE_USD) && mine.some((b) => b.type === 'market' && b.progress >= 1) && has('cargo_ship') && queued('cargo_ship') < 1 && typeof sim.trade.worldRoute(this.slot, 'road') === 'string')
      return ['cargo_ship'];
    if (overseas && !preparing && fleet < Math.min(AI_MAX_SHIPS, Math.ceil(((this.waveSize ?? 4) * 1.5) / 10))) return ['transport_ship'];
    if (overseas && !preparing && has('frigate') && queued('frigate') < 2) return ['frigate'];
    // (3.6.0) um navio para tomar o campo de petróleo no mar, quando não há nenhum
    if (this.wantsShip && !own.some((u) => SEA_CLAIMERS.includes(u.type)) && queued('frigate') + queued('transport_ship') < 1) return [has('frigate') ? 'frigate' : 'transport_ship'];
    // Grande Guerra: um encouraçado depois da escolta, só quando dá para pagar (não trava a fila do porto)
    if (overseas && !preparing && sim.greatWar && has('battleship') && queued('battleship') < 1 && canAfford(sim.players[this.slot]!.resources, UNITS.battleship.cost) && sim.players[this.slot]!.recruits >= recruitsFor('battleship'))
      return ['battleship'];
    const enemySubs = sim.units.some((u) => u.owner !== this.slot && UNITS[u.type].submarine && sim.isVisibleTo(this.slot, u.pos));
    // Grande Guerra: a resposta a submarino é o contratorpedeiro
    if (enemySubs && sim.greatWar && !preparing && has('frigate') && queued('frigate') < 2) return ['frigate'];
    if ((overseas || enemySubs) && !preparing && has('submarine') && queued('submarine') < (enemySubs ? 2 : 1)) return ['submarine'];
    if (mine.some((b) => b.type === 'market' && b.progress >= 1) && has('cargo_ship') && queued('cargo_ship') < 1) return ['cargo_ship'];
    // pesqueiros (05/11): 2 por porto, comida que não depende de solo fértil
    const ports = mine.filter((b) => b.type === 'port' && b.progress >= 1).length;
    if (queued('fishing_boat') < 2 * ports) return ['fishing_boat'];
    return null;
  }

  /** O alvo fica fora da terra alcançável a pé a partir da base (outra ilha)? */
  private overseas(sim: Simulation, target: Vec2): boolean {
    const spawn = sim.map.spawns[this.slot];
    if (!spawn) return false;
    this.landReach ??= reachable(sim.map, spawn);
    const c = sim.grid.worldToCell(target);
    return !this.landReach.has(c.cy * sim.map.width + c.cx);
  }

  /** Mar aberto: o maior corpo d'água do mapa (lagos não levam a lugar nenhum). */
  private seaCells(sim: Simulation): Set<number> {
    if (this.sea) return this.sea;
    const { width: W, height: H, terrain } = sim.map;
    const seen = new Uint8Array(W * H);
    let best: number[] = [];
    for (let i = 0; i < W * H; i++) {
      if (seen[i] || terrain[i] !== Terrain.Water) continue;
      const comp: number[] = [];
      const stack = [i];
      seen[i] = 1;
      while (stack.length) {
        const j = stack.pop()!;
        comp.push(j);
        const x = j % W;
        for (const n of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W]) {
          if (n < 0 || n >= W * H || seen[n] || terrain[n] !== Terrain.Water) continue;
          seen[n] = 1;
          stack.push(n);
        }
      }
      if (comp.length > best.length) best = comp;
    }
    this.sea = new Set(best);
    return this.sea;
  }

  /** O Porto em `cell` (2×2) encosta no mar aberto? */
  private touchesSea(sim: Simulation, cell: Cell, size: number): boolean {
    const sea = this.seaCells(sim);
    const W = sim.map.width;
    for (let y = cell.cy - 1; y <= cell.cy + size; y++)
      for (let x = cell.cx - 1; x <= cell.cx + size; x++) if (x >= 0 && y >= 0 && x < W && sea.has(y * W + x)) return true;
    return false;
  }

  /** Onda além-mar: distribui as tropas ociosas pelas vagas dos navios parados e manda embarcar. */
  private launchAmphib(sim: Simulation, idle: Unit[], ships: Unit[], target: Vec2, cmds: Command[]): void {
    const free = ships.filter((s) => s.order.kind === 'idle' && !(s.cargo?.length ?? 0));
    if (!free.length) return;
    let pool = idle.length > AI_HOME_GUARD + AI_MIN_WAVE ? idle.slice(0, idle.length - AI_HOME_GUARD) : idle;
    if (sim.greatWar) pool = pool.slice(0, waveCap(sim.difficulty, this.offensives));
    const units: number[] = [];
    const groups: { shipId: number; ids: number[] }[] = [];
    let k = 0;
    for (const ship of free) {
      const room = { ...(UNITS[ship.type].cargo ?? { infantry: 0, vehicles: 0 }) };
      const group: number[] = [];
      for (; k < pool.length; k++) {
        const cls = NAVAL.slotOf(pool[k]!.type);
        if (room[cls] < 1) break;
        room[cls]--;
        group.push(pool[k]!.id);
      }
      if (!group.length) break;
      groups.push({ shipId: ship.id, ids: group });
      units.push(...group);
    }
    // só embarca uma onda de verdade (a ordem sai uma vez; o resto fica para a próxima)
    if (units.length < (sim.greatWar ? PACE[sim.difficulty].smallWave : AI_MIN_WAVE)) return;
    for (const g of groups) cmds.push({ type: 'embark', unitIds: g.ids, shipId: g.shipId });
    const used = groups.map((g) => g.shipId);
    this.amphib = { phase: 'boarding', units, ships: used, tick: sim.tick, target: { ...target } };
  }

  /** Na terra da própria base (alcançável a pé). */
  private atHome(sim: Simulation, u: Unit): boolean {
    const c = sim.grid.worldToCell(u.pos);
    return !this.landReach || this.landReach.has(c.cy * sim.map.width + c.cx);
  }

  /** Fases do desembarque: embarque → travessia → em terra, a onda avança atacando e os navios voltam. */
  private stepAmphib(sim: Simulation, hq: Building, cmds: Command[]): void {
    const a = this.amphib!;
    const ships = a.ships.map((id) => sim.entities.get(id)).filter((s): s is Unit => !!s && s.kind === 'unit' && s.hp > 0);
    const loaded = ships.filter((s) => (s.cargo?.length ?? 0) > 0);
    const ashore = () => a.units.map((id) => sim.entities.get(id)).filter((u): u is Unit => !!u && u.kind === 'unit' && u.hp > 0);
    if (a.phase === 'boarding') {
      // ainda há tropa andando até o navio
      const waiting = ashore().filter((u) => u.order.kind === 'embark');
      if (waiting.length && sim.tick - a.tick < AI_BOARD_TICKS) return;
      if (!loaded.length) {
        this.amphib = null;
        this.attacking = false;
        return;
      }
      if (waiting.length) cmds.push({ type: 'stop', unitIds: waiting.map((u) => u.id) });
      for (const s of loaded) cmds.push({ type: 'unload', shipId: s.id, x: a.target.x, y: a.target.y });
      a.phase = 'sailing';
      a.tick = sim.tick;
      a.ships = loaded.map((s) => s.id);
      return;
    }
    if (loaded.length && sim.tick - a.tick < AI_SAIL_TICKS) {
      // navio parado ainda carregado (ordem recusada ou costa ocupada): tenta de novo
      if ((sim.tick - a.tick) % (TICK_RATE * 5) < TICK_RATE) for (const s of loaded) if (s.order.kind === 'idle') cmds.push({ type: 'unload', shipId: s.id, x: a.target.x, y: a.target.y });
      return;
    }
    // em terra: a onda avança atacando; os navios voltam para a costa de casa
    const landed = ashore().filter((u) => u.owner === this.slot);
    const foe = sim.greatWar ? this.enemyObjective(sim)?.slot : undefined;
    if (landed.length && foe !== undefined) {
      // Grande Guerra: a leva se junta na praia e segue como operação; com outra em curso, reforça a que já está em terra
      const ctx: StaffContext = { sim, slot: this.slot, home: this.rallyPoint(sim, hq), strength: unitStrength, committed: new Set() };
      if (this.op) {
        this.op.units.push(...landed.map((u) => u.id).filter((id) => !this.op!.units.includes(id)));
        cmds.push({ type: 'attack_move', unitIds: landed.map((u) => u.id), x: this.op.target.x, y: this.op.target.y });
      } else {
        // quem ficou em terra de uma ofensiva encerrada se junta à leva nova
        const ids = new Set(landed.map((u) => u.id));
        const left = sim.units.filter((u) => u.owner === this.slot && !UNITS[u.type].naval && !ids.has(u.id) && u.order.kind === 'idle' && !u.refit && !this.atHome(sim, u));
        this.op = landOperation(ctx, [...landed, ...left], a.target, foe);
      }
    } else if (landed.length) cmds.push({ type: 'attack_move', unitIds: landed.map((u) => u.id), x: a.target.x, y: a.target.y });
    const home = sim.coastNear(this.rallyPoint(sim, hq));
    const empty = ships.filter((s) => !(s.cargo?.length ?? 0));
    if (home && empty.length) cmds.push({ type: 'move', unitIds: empty.map((s) => s.id), x: home.x, y: home.y });
    this.amphib = null;
  }

  /** Explorador parado segue para o próximo ponto da ronda: volta do território a 18 células e o centro do mapa. */
  private planScout(sim: Simulation, hq: Building, army: Unit[], committed: Set<number>, cmds: Command[]): void {
    const scout = army.find((u) => u.type === 'scout' && u.order.kind === 'idle' && u.engageId === null);
    if (!scout) return;
    committed.add(scout.id);
    const cs = sim.map.cellSize;
    const mid = { x: (sim.map.width * cs) / 2, y: (sim.map.height * cs) / 2 };
    const k = this.scoutLeg++ % (AI_SCOUT_POINTS + 1);
    let to: Vec2 = mid;
    // Grande Guerra (24/12): o mapa é grande demais para um avistar o outro da ronda; depois da primeira volta, uma perna sim,
    // outra não, vai até a fronteira do adversário (sem o encontro não há como declarar guerra)
    const unmet = sim.greatWar && this.scoutLeg > 2 && this.scoutLeg % 2 === 0 ? this.unmetObjective(sim) : null;
    const spawn = sim.map.spawns[this.slot];
    const border = unmet && spawn ? this.borderOf(sim, unmet, (this.landReach ??= reachable(sim.map, spawn))) : null;
    if (border) to = border;
    else if (k < AI_SCOUT_POINTS) {
      const a = (k / AI_SCOUT_POINTS) * Math.PI * 2;
      to = { x: hq.pos.x + Math.cos(a) * 18 * cs, y: hq.pos.y + Math.sin(a) * 18 * cs };
    }
    const max = { x: sim.map.width * cs - cs, y: sim.map.height * cs - cs };
    cmds.push({ type: 'move', unitIds: [scout.id], x: Math.max(cs, Math.min(max.x, to.x)), y: Math.max(cs, Math.min(max.y, to.y)) });
  }

  /** O adversário escolhido, se ainda não houve encontro com ele. */
  private unmetObjective(sim: Simulation): { pos: Vec2; slot: Slot } | null {
    const o = this.enemyObjective(sim);
    return o && !sim.hasMet(this.slot, o.slot) ? o : null;
  }

  /** Ponto de `cells` mais perto da base do adversário onde dá para entrar em paz (de lá se avista a fronteira). */
  private borderOf(sim: Simulation, target: { pos: Vec2; slot: Slot }, cells: Set<number>): Vec2 | null {
    const W = sim.map.width;
    const t = sim.grid.worldToCell(target.pos);
    let best = -1;
    let bestD = Infinity;
    for (const i of cells) {
      const cx = i % W;
      const cy = (i - cx) / W;
      const d = (cx - t.cx) ** 2 + (cy - t.cy) ** 2;
      if (d >= bestD || !sim.canEnter(this.slot, cx, cy)) continue;
      bestD = d;
      best = i;
    }
    return best < 0 ? null : sim.grid.cellCenter({ cx: best % W, cy: Math.floor(best / W) });
  }

  /**
   * Além-mar, na Grande Guerra (24/12): um navio parado e vazio procura a costa do adversário que ainda não foi encontrado;
   * depois do encontro, os transportes que ficaram longe voltam para embarcar a onda.
   */
  private planSeaScout(sim: Simulation, hq: Building, own: Unit[], cmds: Command[]): void {
    const free = own.filter((u) => (u.type === 'transport_ship' || u.type === 'frigate') && u.order.kind === 'idle' && u.engageId === null && !(u.cargo?.length ?? 0));
    if (!free.length) return;
    const cs = sim.map.cellSize;
    const unmet = this.unmetObjective(sim);
    if (unmet) {
      if (own.some((u) => (u.type === 'transport_ship' || u.type === 'frigate') && u.order.kind === 'move')) return;
      const to = this.borderOf(sim, unmet, this.seaCells(sim));
      const ship = free[0]!;
      if (to && dist(ship.pos, to) > 3 * cs) cmds.push({ type: 'move', unitIds: [ship.id], x: to.x, y: to.y });
      return;
    }
    const home = sim.coastNear(this.rallyPoint(sim, hq));
    const away = home ? free.filter((u) => u.type === 'transport_ship' && dist(u.pos, home) > 20 * cs) : [];
    if (home && away.length) cmds.push({ type: 'move', unitIds: away.map((u) => u.id), x: home.x, y: home.y });
  }

  private rallyPoint(sim: Simulation, hq: Building): Vec2 {
    const mid = { x: (sim.map.width * sim.map.cellSize) / 2, y: (sim.map.height * sim.map.cellSize) / 2 };
    const d = dist(hq.pos, mid);
    return { x: hq.pos.x + ((mid.x - hq.pos.x) / d) * 12, y: hq.pos.y + ((mid.y - hq.pos.y) / d) * 12 };
  }

  /** Posição para um tanque de petróleo perto de um poço que ainda não tem tanque ao alcance. */
  private tankSpot(sim: Simulation, mine: Building[]): Cell | null {
    const cs = sim.map.cellSize;
    if (!mine.some((b) => b.type === 'oil_well') || sim.buildBlocker(this.slot, 'oil_tank') !== null) return null;
    for (const w of mine) {
      if (w.type !== 'oil_well') continue;
      if (mine.some((t) => t.type === 'oil_tank' && dist(t.pos, w.pos) / cs <= OIL_TANK_RANGE)) continue;
      for (let r = 2; r <= 6; r++)
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const cell = { cx: w.cell.cx + dx, cy: w.cell.cy + dy };
            if (this.hasClearance(sim, cell, 1) && sim.placementError(this.slot, 'oil_tank', cell) === null) return cell;
          }
    }
    return null;
  }

  /**
   * Jazida livre no território para a extração do tipo (petróleo, ou a chaminé de kimberlito e o veio de jade da 2.5.0),
   * a mais perto do QG (ignora o custo: serve também para reservar).
   */
  private freeNode(sim: Simulation, hq: Building, type: BuildingType = 'oil_well'): Cell | null {
    const gem = BUILDINGS[type].gather?.node;
    const pool: Cell[] = gem ? (sim.map.gemNodes ?? []).filter((n) => n.gem === gem) : sim.map.resourceNodes;
    const nodes = [...pool].sort(
      (a, b) => dist(sim.grid.cellCenter(a), hq.pos) - dist(sim.grid.cellCenter(b), hq.pos),
    );
    return nodes.find((n) => {
      const err = sim.placementError(this.slot, type, n);
      return err === null || err === 'Recursos insuficientes';
    }) ?? null;
  }

  /** Nenhum navio à mão para ir até o campo de petróleo escolhido (3.6.0): o Porto faz um. */
  private wantsShip = false;

  /** Campos do mar sem plataforma conhecida e com óleo, do mais perto do Porto para o mais longe. */
  private seaNodesFree(sim: Simulation, mine: Building[]): Cell[] {
    const port = mine.find((b) => b.type === 'port' && b.progress >= 1);
    if (!port || !sim.map.seaNodes?.length) return [];
    const W = sim.map.width;
    return sim.map.seaNodes
      .filter((n) => {
        const d = sim.deposits.deposits[sim.deposits.cellDeposit[n.cy * W + n.cx] ?? -1];
        if (!d || d.remaining <= 0) return false;
        const o = sim.territory[n.cy * W + n.cx] ?? -1;
        if (o >= 0 && o !== this.slot && !sim.hostile(this.slot, o)) return false;
        return !sim.buildings.some((b) => b.type === 'oil_platform' && b.cell.cx === n.cx && b.cell.cy === n.cy && (b.owner === this.slot || sim.canSee(this.slot, b)));
      })
      .sort((a, b) => dist(sim.grid.cellCenter(a), port.pos) - dist(sim.grid.cellCenter(b), port.pos));
  }

  private seaSpot(sim: Simulation, mine: Building[]): Cell | null {
    return (
      this.seaNodesFree(sim, mine).find((n) => {
        const err = sim.placementError(this.slot, 'oil_platform', n);
        return err === null || err === 'Recursos insuficientes';
      }) ?? null
    );
  }

  /**
   * Disputa no mar (3.6.0): um navio parado vai até o campo livre mais perto do Porto (sem navio por perto não se constrói
   * em água neutra); em guerra, os navios de guerra parados atacam a plataforma inimiga à vista e, de tempos em tempos,
   * patrulham os outros campos.
   */
  private planOffshore(sim: Simulation, own: Unit[], mine: Building[], cmds: Command[]): void {
    this.wantsShip = false;
    if (!sim.map.seaNodes?.length || sim.truce) return;
    const cs = sim.map.cellSize;
    const ordered = new Set(cmds.flatMap((c) => ('unitIds' in c ? c.unitIds : [])));
    const free = (types: readonly UnitType[]) => own.filter((u) => types.includes(u.type) && !ordered.has(u.id) && u.order.kind === 'idle' && u.engageId === null && !(u.cargo?.length ?? 0));
    const at = (n: Cell): Vec2 => ({ x: (n.cx + 1) * cs, y: (n.cy + 1) * cs });
    const platforms = mine.filter((b) => b.type === 'oil_platform').length;
    const target = platforms < AI_PLATFORMS ? this.seaNodesFree(sim, mine)[0] : undefined;
    if (target && !this.amphib) {
      const to = at(target);
      const claimers = own.filter((u) => SEA_CLAIMERS.includes(u.type));
      const near = claimers.some((u) => dist(u.pos, to) <= (OFFSHORE.rangeCells - 2) * cs || (u.order.kind === 'move' && dist(u.order.target, to) <= OFFSHORE.rangeCells * cs));
      if (!claimers.length) this.wantsShip = true;
      else if (!near && sim.territory[target.cy * sim.map.width + target.cx] !== this.slot) {
        const ship = free(SEA_CLAIMERS).sort((a, b) => dist(a.pos, to) - dist(b.pos, to) || a.id - b.id)[0];
        if (ship) {
          // para ao lado do campo, nunca em cima dele
          const d = dist(ship.pos, to) || 1;
          const k = Math.min(1, (4 * cs) / d);
          cmds.push({ type: 'move', unitIds: [ship.id], x: to.x + (ship.pos.x - to.x) * k, y: to.y + (ship.pos.y - to.y) * k });
          ordered.add(ship.id);
        }
      }
    }
    const guns = free(SEA_GUNS);
    if (!guns.length) return;
    const prey = sim.buildings
      .filter((b) => b.type === 'oil_platform' && b.hp > 0 && b.owner !== this.slot && sim.formalWar(this.slot, b.owner) && sim.canSee(this.slot, b))
      .sort((a, b) => dist(a.pos, guns[0]!.pos) - dist(b.pos, guns[0]!.pos) || a.id - b.id)[0];
    if (prey) {
      cmds.push({ type: 'attack', unitIds: guns.map((u) => u.id), targetId: prey.id });
      return;
    }
    if (sim.difficulty === 'easy' || sim.tick - this.lastSeaPatrol < AI_SEA_PATROL_TICKS) return;
    if (!sim.players.some((p) => p.slot !== this.slot && !p.defeated && sim.formalWar(this.slot, p.slot))) return;
    const unseen = sim.map.seaNodes
      .map(at)
      .filter((p) => !sim.isVisibleTo(this.slot, p))
      .sort((a, b) => dist(a, guns[0]!.pos) - dist(b, guns[0]!.pos))[0];
    if (!unseen) return;
    this.lastSeaPatrol = sim.tick;
    const g = guns[0]!;
    const k = Math.min(1, (4 * cs) / (dist(g.pos, unseen) || 1));
    cmds.push({ type: 'attack_move', unitIds: [g.id], x: unseen.x + (g.pos.x - unseen.x) * k, y: unseen.y + (g.pos.y - unseen.y) * k });
  }

  private lastSeaPatrol = -Infinity;

  /**
   * Depósito ainda com recurso, fora do alcance das coletas, mais perto do QG (até 30 células): alvo de uma torre que
   * amplia a fronteira quando os depósitos próximos se esgotam.
   */
  private nearestDeposit(sim: Simulation, hq: Building, terrain: Terrain): Cell | null {
    const w = sim.map.width;
    let best: Cell | null = null;
    let bestD = 30;
    for (const d of sim.deposits.deposits) {
      if (d.terrain !== terrain || d.remaining <= 0) continue;
      for (const i of d.cells) {
        if (sim.territory[i] !== -1) continue;
        const cell = { cx: i % w, cy: Math.floor(i / w) };
        const dd = Math.hypot(cell.cx - hq.cell.cx, cell.cy - hq.cell.cy);
        if (dd < bestD) {
          bestD = dd;
          best = cell;
        }
      }
    }
    return best;
  }

  /** Posição de torre dentro do território, a mais perto do depósito a alcançar. */
  /** Lugar guardado para o Porto (Grande Guerra): sem isso, uma casa ou um silo tomava a única praia do território. */
  private portKeep: Cell | null = null;

  /** Praia do mar aberto mais perto da capital, alcançável por terra e ainda fora do próprio território (Grande Guerra). */
  private nearestCoast(sim: Simulation, hq: Building): Cell | null {
    const land = (this.landReach ??= reachable(sim.map, sim.map.spawns[this.slot]!));
    const W = sim.map.width;
    let best: Cell | null = null;
    let bestD = Infinity;
    for (const i of land) {
      const cell = { cx: i % W, cy: Math.floor(i / W) };
      const d = Math.hypot(cell.cx - hq.cell.cx, cell.cy - hq.cell.cy);
      if (d < bestD && sim.territory[i] !== this.slot && sim.map.terrain[i] !== Terrain.Water && this.touchesSea(sim, cell, 1)) {
        best = cell;
        bestD = d;
      }
    }
    return best;
  }

  private gemCache: { tick: number; goal: Cell | null } | null = null;

  /** Jazida de gema livre fora do território que uma torre na fronteira alcança (reavaliada a cada 30 s). */
  private gemGoal(sim: Simulation, hq: Building): Cell | null {
    if (this.gemCache && sim.tick - this.gemCache.tick < 30 * TICK_RATE) return this.gemCache.goal;
    const goal =
      (sim.map.gemNodes ?? [])
        .filter((n) => (sim.territory[n.cy * sim.map.width + n.cx] ?? -1) < 0)
        .sort((a, b) => dist(sim.grid.cellCenter(a), hq.pos) - dist(sim.grid.cellCenter(b), hq.pos))
        .slice(0, 2)
        .find((n) => this.expansionSpot(sim, hq, n) !== null) ?? null;
    this.gemCache = { tick: sim.tick, goal };
    return goal;
  }

  /** `far`: aceita um lugar que ainda não alcança o alvo (a próxima torre continua dali). */
  private expansionSpot(sim: Simulation, hq: Building, target: Cell, far = false, reach = 18): Cell | null {
    const candidates: { cell: Cell; d: number }[] = [];
    for (let dy = -reach; dy <= reach; dy++)
      for (let dx = -reach; dx <= reach; dx++) {
        const cell = { cx: hq.cell.cx + dx, cy: hq.cell.cy + dy };
        if (sim.territory[cell.cy * sim.map.width + cell.cx] !== this.slot) continue;
        candidates.push({ cell, d: Math.hypot(cell.cx - target.cx, cell.cy - target.cy) });
      }
    candidates.sort((a, b) => a.d - b.d || a.cell.cy - b.cell.cy || a.cell.cx - b.cell.cx);
    for (const { cell, d } of candidates.slice(0, 60)) {
      if (!far && d > BUILDINGS.tower.territoryRadius - 1) break;
      const err = sim.placementError(this.slot, 'tower', cell);
      if ((err === null || err === 'Recursos insuficientes') && this.hasClearance(sim, cell, BUILDINGS.tower.size)) return cell;
    }
    return null;
  }

  /** Busca em espiral uma posição válida, preferindo o lado voltado ao centro do mapa. */
  /**
   * Busca uma posição válida. Edifícios de coleta preferem o local que reivindica mais células de
   * recurso; os demais, posições próximas ao QG voltadas para o centro do mapa.
   */
  private citySite: { tick: number; ok: boolean } | null = null;

  /** Há lugar para uma prefeitura (mesmo sem material ainda)? Reavaliado a cada 30 s. */
  private citySiteExists(sim: Simulation, hq: Building): boolean {
    if (this.citySite && sim.tick - this.citySite.tick < 30 * TICK_RATE) return this.citySite.ok;
    const ok = this.findBuildSpot(sim, hq, 'city_hall', true) !== null;
    this.citySite = { tick: sim.tick, ok };
    return ok;
  }

  /** Próxima célula de arame na frente de um ninho: cinco lado a lado, atravessadas na linha que vai do QG ao ninho. */
  private wireSpot(sim: Simulation, hq: Building, mine: Building[]): Cell | null {
    for (const b of mine) {
      if (b.type !== 'mg_nest' || b.progress < 1) continue;
      const a = Math.atan2(b.pos.y - hq.pos.y, b.pos.x - hq.pos.x);
      for (const k of [0, 1, -1, 2, -2]) {
        const cell = { cx: Math.round(b.cell.cx + Math.cos(a) * 3 - Math.sin(a) * k), cy: Math.round(b.cell.cy + Math.sin(a) * 3 + Math.cos(a) * k) };
        if (sim.placementError(this.slot, 'barbed_wire', cell) === null) return cell;
      }
    }
    return null;
  }

  private findBuildSpot(sim: Simulation, hq: Building, type: BuildingType, ignoreCost = false, mine?: Building[]): Cell | null {
    // recusa que vale para o mapa inteiro (era, pesquisa, caixa): nem procura
    if (sim.buildBlocker(this.slot, type) !== null) return null;
    const mid = { x: (sim.map.width * sim.map.cellSize) / 2, y: (sim.map.height * sim.map.cellSize) / 2 };
    const gather = BUILDINGS[type].gather;
    const claimed = gather ? claimedBy(sim.buildings, type) : null;
    // rede elétrica: consumidoras e usinas ficam ao alcance da malha (estradas, usinas e QG)
    const wired = sim.power && (POWER_USE[type]?.use || POWER_GEN[type]) ? this.meshNear(sim) : null;
    // lavoura, mata e lavra já exploradas: um edifício em cima delas tira célula da coleta
    const worked = new Set<number>();
    for (const o of sim.buildings) if (o.owner === this.slot && BUILDINGS[o.type].gather?.terrain !== null) for (const i of o.claims) worked.add(i);
    const W = sim.map.width;
    const freeCell = (i: number) => {
      const x = i % W;
      return sim.grid.occupant(x, (i - x) / W) === 0;
    };
    const n = sizeIn(type, sim.greatWar);
    // prefeitura em terra neutra (colônia) e obstáculo de engenheiro podem sair do território: quem decide é a regra completa
    const inside = type !== 'city_hall' && !BUILDINGS[type].engineerOutside;
    const keep = type === 'port' ? null : this.portKeep;
    const keepSize = keep ? sizeIn('port', sim.greatWar) : 0;
    const groundFits = (cell: Cell): boolean => {
      if (cell.cx < 0 || cell.cy < 0 || cell.cx + n > W || cell.cy + n > sim.map.height) return false;
      if (keep && cell.cx < keep.cx + keepSize && keep.cx < cell.cx + n && cell.cy < keep.cy + keepSize && keep.cy < cell.cy + n) return false;
      for (let y = cell.cy; y < cell.cy + n; y++)
        for (let x = cell.cx; x < cell.cx + n; x++) {
          const i = y * W + x;
          if ((inside && sim.territory[i] !== this.slot) || !groundOk(type, sim.map.terrain[i])) return false;
        }
      // deixa um corredor livre de 1 célula ao redor para as unidades circularem (o Porto já confere a própria saída, mas
      // precisa do terreno livre e de água encostada)
      if (type !== 'port' && type !== 'coast_gun') return this.hasClearance(sim, cell, n);
      let water = 0;
      for (let y = Math.max(0, cell.cy - 1); y <= Math.min(sim.map.height - 1, cell.cy + n); y++)
        for (let x = Math.max(0, cell.cx - 1); x <= Math.min(W - 1, cell.cx + n); x++) {
          const under = x >= cell.cx && x < cell.cx + n && y >= cell.cy && y < cell.cy + n;
          if (under ? sim.grid.occupant(x, y) !== 0 : sim.map.terrain[y * W + x] === Terrain.Water) {
            if (under) return false;
            water++;
          }
        }
      return water >= 2;
    };
    const scan = (center: Cell, reach: number): Cell | null => {
      const candidates: { cell: Cell; score: number }[] = [];
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const r = Math.max(Math.abs(dx), Math.abs(dy));
          if (r < (gather ? 2 : 4)) continue;
          const cell = { cx: center.cx + dx, cy: center.cy + dy };
          // lugar que seria recusado de qualquer jeito: descarta antes das contas caras (24/12)
          if (!groundFits(cell)) continue;
          const c = sim.grid.cellCenter(cell);
          let score = r * 4 + dist(c, mid) * 0.2;
          // conta só o que a coleta vai explorar de fato: células livres, no próprio território (a coleta não usa as de
          // fora) e fora do próprio terreno do edifício
          const outside = (i: number) => {
            const x = i % W;
            const y = (i - x) / W;
            return freeCell(i) && sim.territory[i] === this.slot && !(x >= cell.cx && x < cell.cx + n && y >= cell.cy && y < cell.cy + n);
          };
          if (gather && claimed) {
            const cells = countClaimable(sim.map, type, cell, claimed, outside);
            // nem contando as células ocupadas dá o mínimo da coleta: a regra recusaria
            if (cells < gather.minCells && countClaimable(sim.map, type, cell, claimed, (i) => sim.territory[i] === this.slot) < gather.minCells) continue;
            score -= cells * 12;
          }
          let covers = 0;
          for (let y = cell.cy; y < cell.cy + n; y++) for (let x = cell.cx; x < cell.cx + n; x++) if (worked.has(y * W + x)) covers++;
          score += covers * 30;
          // fora da malha: quem para sem luz pesa muito; coletas (rendem 75% no escuro) pesam menos e ganham estrada
          // depois; depósitos e serviços só um pouco
          if (wired && !wired(cell, n)) score += POWER_USE[type]?.stops || POWER_GEN[type] ? 400 : POWER_USE[type]?.slows ? 60 : 30;
          candidates.push({ cell, score });
        }
      }
      candidates.sort((a, b) => a.score - b.score || a.cell.cy - b.cell.cy || a.cell.cx - b.cell.cx);
      for (const { cell } of candidates) {
        const err = sim.placementError(this.slot, type, cell);
        if (err !== null && !(ignoreCost && err === 'Recursos insuficientes')) continue;
        // o Porto precisa dar para o mar aberto, não para um lago
        if ((type === 'port' || type === 'coast_gun') && !this.touchesSea(sim, cell, n)) continue;
        return cell;
      }
      return null;
    };
    // prefeituras ficam longe do QG (espaçamento mínimo entre cidades)
    let found = scan(hq.cell, gather ? 13 : type === 'city_hall' ? 17 : 9);
    // sem lugar perto do QG numa ilha (pequena, cheia de mata): procura mais longe, ainda no território (03/11)
    // (usinas não: longe da malha ficariam isoladas e a IA ergueria uma atrás da outra)
    if (!found && !gather && !POWER_GEN[type] && this.islandMode) found = scan(hq.cell, type === 'city_hall' ? 22 : 16);
    // base cheia em volta do QG (28/12): sem o Terminal a IA não vendia nada, e o armazém cheio com o caixa zerado não tinha saída
    if (!found && AI_FAR_TYPES.has(type)) found = scan(hq.cell, AI_FAR_SPOT);
    // Refinaria (3.6.0): com a base cheia, um pouco mais longe, mas só onde a luz chega
    if (!found && type === 'refinery') {
      found = scan(hq.cell, 16);
      if (found && wired && !wired(found, n)) found = null;
    }
    // Porto (3.6.0): com campos no mar, também em volta das torres que levaram a fronteira até a costa
    if (!found && type === 'port' && sim.map.seaNodes?.length) {
      for (const b of sim.buildings) {
        if (b.owner !== this.slot || (b.type !== 'tower' && b.type !== 'city_hall') || b.progress < 1) continue;
        const far = scan(b.cell, 9);
        if (far) return far;
      }
    }
    if (found || !gather || !mine) return found;
    // depósitos próximos esgotados: procura também em volta das torres e prefeituras (fronteira ampliada)
    for (const b of mine) {
      if ((b.type !== 'tower' && b.type !== 'city_hall') || b.progress < 1) continue;
      const far = scan(b.cell, 9);
      if (far) return far;
    }
    return null;
  }

  /** Teste "a construção em `cell` alcança a malha elétrica" (estradas próprias, usinas e QG). */
  private meshNear(sim: Simulation): (cell: Cell, size: number) => boolean {
    const W = sim.map.width;
    const mesh = new Uint8Array(W * sim.map.height);
    for (const r of sim.roads) if (r.owner === this.slot) mesh[r.i] = 1;
    for (const b of sim.buildings)
      if (b.owner === this.slot && (b.type === 'hq' || POWER_GEN[b.type])) {
        const n = sizeOf(b);
        for (let y = b.cell.cy; y < b.cell.cy + n; y++) for (let x = b.cell.cx; x < b.cell.cx + n; x++) mesh[y * W + x] = 1;
      }
    const R = POWER.reach;
    return (cell, size) => {
      for (let y = Math.max(0, cell.cy - R); y < Math.min(sim.map.height, cell.cy + size + R); y++)
        for (let x = Math.max(0, cell.cx - R); x < Math.min(W, cell.cx + size + R); x++) if (mesh[y * W + x]) return true;
      return false;
    };
  }

  private hasClearance(sim: Simulation, cell: Cell, size: number): boolean {
    for (let y = cell.cy - 1; y <= cell.cy + size; y++)
      for (let x = cell.cx - 1; x <= cell.cx + size; x++) {
        if (sim.grid.inBounds(x, y) && sim.grid.occupant(x, y) !== 0) return false;
      }
    return true;
  }
}

