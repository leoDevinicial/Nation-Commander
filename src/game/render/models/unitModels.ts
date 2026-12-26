import { u35 } from './epochSubmarine.ts';
import { changrila } from './epochChangrila.ts';
import { typeXXI } from './epochSubmarineXXI.ts';
import { browningM2 } from './epochBrowning.ts';
import { disposeMachineGun, vickers, type MachineGunModel } from './epochMachineGun.ts';
import { wickes } from './epochDestroyer.ts';
import { higgins, type BowRamp } from './epochHiggins.ts';
import { spyArmy } from './epochSpy.ts';
import { sniperArmy } from './epochSniper.ts';
import { kingGeorgeV } from './epochKingGeorgeV.ts';
import { thistlegorm } from './epochThistlegorm.ts';
import { yukikaze } from './epochYukikaze.ts';
import { castleTrawler, riverClyde, xLighter } from './epochMerchant.ts';
import * as THREE from 'three';
import { UNITS, type UnitType } from '../../../../shared/sim/config.ts';
import { layers, type ModelLayers } from './kit.ts';
import { beginSoldiers, civilianMotion, disposeSoldierMotion, endSoldiers, soldier, soldierTheater, stillSoldiers, type Kit, type SoldierMotion } from './soldiers.ts';
import { currentArmy, epochArmyOf, KNIT_CAP, withArmy, type EpochArmy } from './epochSoldier.ts';
import { pilotTank } from './pilotTank.ts';
import { pilotMbt } from './pilotMbt.ts';
import { pilotApc } from './pilotApc.ts';
import { pilotArtillery, pilotMobileAa } from './pilotTracked.ts';
import { pilotArtilleryFuture, pilotMobileAaFuture, pilotRocket, pilotRocketFuture } from './pilotTrucks.ts';
import { PILOT_PITCH, tire, trackGear, trackIdler, trackLinks, trackRoadWheel, trackSprocket, type DriverSeat, type PilotGear, type TrackSpec } from './vehicleKit.ts';
import { pershing } from './epochPershing.ts';
import { renaultFt17 } from './epochTank.ts';
import { delaunayBelleville } from './epochArmoredCar.ts';
import { humber } from './epochHumber.ts';
import { daimlerLorry, kruppDaimler } from './epochAaTruck.ts';
import { whizbang } from './epochWhizbang.ts';
import { wirbelwind } from './epochWirbelwind.ts';
import { siegeHowitzer } from './epochSiegeGun.ts';
import { fieldHowitzer, fieldTruck } from './epochFieldHowitzer.ts';
import { minasGeraes, type MainBattery } from './epochBattleship.ts';
import type { TrackLoop } from './trackLoop.ts';
import { enlarge, EPOCH_VEHICLE_SIZE } from './enlarge.ts';
import { disposeDriverModels } from '../driverRig.ts';
import { towedClassic, towedModern, towTruckClassic, towTruckModern, disposeTowedGun, type TowedGun } from './towedGuns.ts';
import { buildCarrier, buildCargoShip, buildFishingBoat, buildFrigateEra1, buildFrigateEra2, buildFrigateEra4, buildL402, buildMissileSubmarine, buildSubmarine } from './naval.ts';

/**
 * Modelos de unidades (frente = +x). Cada unidade tem chassi fixo e, quando aplicável, uma torre
 * que gira para o alvo. Cores militares neutras; a facção aparece em faixas e bandeirolas.
 */
export interface UnitModel {
  hull: ModelLayers;
  turret: ModelLayers | null;
  /** Posição do pivô da torre em relação ao chassi. */
  turretPivot: [number, number, number];
  /** Ponta do cano no referencial da torre (para o clarão do disparo). */
  muzzle: [number, number, number];
  /** Peças que se movem conforme a distância percorrida (esteiras, rodas, pernas). */
  motion: UnitMotion;
  /**
   * Casulo de foguetes articulado (lança-foguetes): gira na dobradiça `hinge` (referencial da
   * torre) entre `stowed` (deitado, em deslocamento) e `raised` (erguido para a salva). `tubes`
   * são as bocas dos tubos no referencial do casulo, que aponta para +x.
   */
  pod?: { layers: ModelLayers; hinge: [number, number, number]; tubes: [number, number, number][]; stowed: number; raised: number; /** Tinta das ogivas à vista nas bocas (sem ela, a clara dos foguetes de hoje). */ nose?: string };
  /**
   * Canos (peças separadas da torre): giram com ela e recuam sozinhos no disparo. `pivot` é a
   * culatra no referencial da torre, `elev` a elevação (rad) e `muzzle` a boca no referencial do
   * cano, que aponta para +x. `recoil` é o curso do recuo.
   */
  guns?: { layers: ModelLayers; pivot: V3; elev: number; muzzle: V3; recoil: number; level?: number }[];
  /** Velocidade com que a torre gira para o alvo (padrão 5). */
  turretSlew?: number;
  /** Tipo de disparo visível (projétil que sai da boca do cano). */
  shot?: 'apfsds' | 'howitzer' | 'flak' | 'twin' | 'autocannon' | 'light_gun' | 'aa_shell' | 'quad';
  /**
   * Lentes e luzes acesas na torre (referencial da torre): disco brilhante com halo, voltado para `normal`.
   * `color: 'faction'` usa a cor da facção do dono.
   */
  glow?: { at: V3; normal: V3; r: number; color: string | 'faction' }[];
  /** Bocas dos tubos de mísseis interceptadores (referencial da torre, apontando para +x elevado). */
  launchers?: V3[];
  /** Torres principais do encouraçado (`epochBattleship.ts`): cada uma gira no seu setor e recua sozinha. */
  battery?: MainBattery;
  /** Rampa de proa da lancha de desembarque (`epochHiggins.ts`): baixa com o barco parado junto da costa. */
  ramp?: BowRamp;
  /** Bocas das chaminés (navio a vapor): soltam fumaça de carvão, mais andando. */
  funnels?: V3[];
  /** Saída do escapamento no casco (motores de 1914): sopro de fumaça, forte na arrancada. */
  exhaust?: V3;
  /** Condutor à vista de um veículo aberto (`render/driverRig.ts`). */
  driver?: DriverSeat;
  /** Quanto o modelo foi ampliado depois de montado (`enlarge.ts`); as peças de fora do modelo crescem junto. */
  size?: number;
  /** Medidas do casco na água, quando o modelo tem peça que passa dele (a prancha do lanchão de desembarque). */
  waterline?: { length: number; beam: number };
  /** Caldeiras a óleo: fumaça rala. */
  oilFired?: boolean;
  /** Luzes de navegação dos navios (referencial do casco): acendem ao anoitecer (`UnitVisual`). */
  navLights?: { at: V3; color: string }[];
  /**
   * Obuseiro Rebocado (19/12, `towedGuns.ts`): o casco é o caminhão; a peça vai à parte (`render/towedRig.ts`), engatada
   * no gancho (`pintle`) na marcha e solta no chão montada; a guarnição sobe e desce pela traseira (`tailgate`).
   */
  towed?: { gun: TowedGun; pintle: V3; tailgate: V3; modern: boolean };
  /** Equipe de Metralhadora (23/12): a arma, o tripé, a caixa e a fita, carregados e montados pela `render/mgRig.ts`. */
  mg?: MachineGunModel;
}

type V3 = [number, number, number];

/**
 * Peças animadas pelo deslocamento; cada geometria usa o material do corpo (cores de vértice).
 * Veículos (14/12, `docs/VEICULOS_ANIMACAO.md`): toda roda que encosta no chão ou na esteira é peça própria, com o
 * pivô no eixo (`at`), para girar, subir na suspensão e esterçar; a esteira tem um par de ramos por lado (os dois
 * lados andam em sentidos opostos quando o carro gira no lugar).
 */
export interface UnitMotion {
  /** Elos da esteira, por lado (`z` do centro da esteira): ramo superior (corre para a frente) e inferior (para trás). */
  treads: {
    links: { z: number; top: THREE.BufferGeometry; bottom: THREE.BufferGeometry }[];
    /** Esteira que circula inteira, placa por placa, no lugar dos ramos (Grande Guerra, `trackLoop.ts`); um lado em `z`, o outro em −`z`. */
    loop?: { path: TrackLoop; plate: THREE.BufferGeometry; z: number };
    pitch: number;
    gauge: number;
    width: number;
    length: number;
  } | null;
  /**
   * Rodas que giram, com o pivô no eixo. `kind`: `road` = roda de apoio da esteira (gira e sobe na suspensão),
   * `drive` = motriz e tensora (giram presas ao casco), `tire` = roda de veículo sobre rodas (gira, sobe e esterça).
   */
  wheels: { geo: THREE.BufferGeometry; at: V3[]; r: number; kind: 'road' | 'drive' | 'tire' }[];
  /** Soldados articulados (tronco, braços com a arma, coxas e canelas; ver `soldiers.ts`). */
  soldiers: SoldierMotion | null;
}

/** Coleta as peças animadas enquanto um modelo é montado (a rodagem do veículo por `pilotUnit`, os soldados por `soldier`). */
interface Rig {
  /** Pneus por raio e largura (veículos sobre rodas). */
  rolling: Map<string, { r: number; w: number; at: V3[] }>;
  /**
   * Rodagem no padrão novo (19/12, tanque-piloto, depois todos os veículos): rodas, motriz, tensora e elos do kit
   * (`vehicleKit.ts`) nas medidas da esteira, ou os pneus com garras; um jogo por lado (o detalhe fica do lado de fora).
   */
  pilot?: { track?: TrackSpec; motion?: PilotGear['motion'] };
}
let rig: Rig | null = null;

/**
 * Rodagem no padrão novo: as peças animadas (elos por lado, rodas com o pivô no eixo), com as geometrias do kit
 * (`vehicleKit.ts`). O detalhe das rodas fica só no lado de fora, então cada lado tem o seu jogo (espelhado).
 */
function finishRig(r: Rig): UnitMotion {
  if (r.pilot?.motion) return { ...r.pilot.motion, soldiers: null };
  const t = r.pilot?.track;
  let treads: UnitMotion['treads'] = null;
  const wheels: UnitMotion['wheels'] = [];
  if (t) {
    const links = [t.z, -t.z].map((z) => ({ z, ...trackLinks(t, z) }));
    treads = { links, pitch: PILOT_PITCH, gauge: t.z, width: t.width, length: t.length };
    const g = trackGear(t);
    // raio de rolamento da motriz e da tensora: o da volta da esteira (o meio da sapata)
    const wrap = t.wrapR - 0.02;
    for (const side of [1, -1]) {
      wheels.push({ geo: trackRoadWheel(t, side), at: g.road.filter((a) => Math.sign(a[2]) === side), r: t.wheelR, kind: 'road' });
      wheels.push({ geo: trackSprocket(t, side), at: g.sprockets.filter((a) => Math.sign(a[2]) === side), r: wrap, kind: 'drive' });
      wheels.push({ geo: trackIdler(t, side), at: g.idlers.filter((a) => Math.sign(a[2]) === side), r: wrap, kind: 'drive' });
    }
  }
  for (const { r: rad, w, at } of r.rolling.values())
    for (const side of [1, -1]) {
      const mine = at.filter((a) => Math.sign(a[2]) === side);
      if (mine.length) wheels.push({ geo: tire(rad, w, side), at: mine, r: rad, kind: 'tire' });
    }
  return { treads, wheels, soldiers: null };
}

/**
 * Veículo no padrão novo (`vehicleKit.ts`): registra a rodagem (esteira ou pneus) no rig e devolve o resto do modelo.
 */
function pilotUnit<T extends { gear: PilotGear }>(v: T): Omit<T, 'gear'> {
  const { gear, ...unit } = v;
  if (rig) {
    rig.pilot = { track: gear.track, motion: gear.motion };
    for (const t of gear.tires ?? []) for (const a of t.at) rollingWheel(a, t.r, t.w);
  }
  return unit;
}

const cache = new Map<string, UnitModel>();

/**
 * Modelos próprios de uma era (a partir dela): a tropa troca de veículo, não só de pintura. Hoje, no Futuro Próximo:
 * o Lança-Foguetes (caminhão 8×8 blindado com casulo de tubos grandes) e a Artilharia (caminhão 6×6 com torre
 * facetada e cano longo).
 */
const ERA_BUILDERS: Partial<Record<UnitType, { from: number; build: () => BuiltUnit }[]>> = {
  rocket_artillery: [{ from: 4, build: () => pilotUnit(pilotRocketFuture()) }],
  // Obuseiro Rebocado (19/12): o leve moderno de 155 mm e o caminhão de cabine blindada da Era Digital em diante
  towed_artillery: [{ from: 3, build: () => towedUnit(true) }],
  artillery: [{ from: 4, build: () => pilotUnit(pilotArtilleryFuture()) }],
  mbt: [{ from: 4, build: () => pilotUnit(pilotMbt(true)) }],
  mobile_aa: [{ from: 4, build: () => pilotUnit(pilotMobileAaFuture()) }],
  // fragata (03/11): Guerra Fria, depois a moderna (eras 2 e 3) e a do Futuro Próximo
  frigate: [
    { from: 2, build: buildFrigateEra2 },
    { from: 4, build: buildFrigateEra4 },
  ],
};

/** Variante da era (a de maior `from` que a era já alcançou). */
function eraVariant(type: UnitType, era: number): { from: number; build: () => BuiltUnit } | undefined {
  return (ERA_BUILDERS[type] ?? []).filter((v) => era >= v.from).at(-1);
}

/** Farda da Grande Guerra do dono (só tropa a pé). O espião de 1914 segue de sobretudo; o de 1939, à paisana (`epochSpy.ts`). */
const armyFor = (type: UnitType, era: number, owner?: number): EpochArmy | null => {
  const a = UNITS[type].armor === 'infantry' ? epochArmyOf(owner, era) : null;
  if (type === 'spy') return a?.war === 2 ? spyArmy(a) : null;
  // o explorador de 1939 vai leve: gorro de lã no lugar do capacete e sem capote
  if (a?.war === 2 && type === 'scout') return { ...a, helmet: 'knit', helmetColor: KNIT_CAP, coat: false };
  // o atirador troca a farda pelo traje camuflado da sua guerra
  return a && type === 'sniper' ? sniperArmy(a) : a;
};

/** Veículos próprios da Grande Guerra, por guerra (1 = 1914, 2 = 1939): os mesmos para todos os países. */
const EPOCH_VEHICLES: Partial<Record<UnitType, Partial<Record<1 | 2, () => BuiltUnit>>>> = {
  tank: { 1: () => pilotUnit(renaultFt17()), 2: () => pilotUnit(pershing()) },
  apc: { 1: () => pilotUnit(delaunayBelleville()), 2: () => pilotUnit(humber()) },
  mobile_aa: { 1: () => pilotUnit(kruppDaimler()), 2: () => pilotUnit(wirbelwind()) },
  rocket_artillery: { 2: () => pilotUnit(whizbang()) },
  towed_artillery: { 1: siegeUnit, 2: fieldUnit },
  submarine: { 1: u35, 2: typeXXI },
  frigate: { 1: wickes, 2: yukikaze },
  cargo_ship: { 1: riverClyde, 2: thistlegorm },
  battleship: { 1: minasGeraes, 2: kingGeorgeV },
  fishing_boat: { 1: castleTrawler, 2: changrila },
  transport_ship: { 1: xLighter, 2: higgins },
};
const epochVehicle = (type: UnitType, era: number, owner?: number): { war: 1 | 2; build: () => BuiltUnit } | null => {
  const war = epochArmyOf(owner, era)?.war;
  const made = EPOCH_VEHICLES[type];
  if (!war || !made) return null;
  // sem modelo de 1939 ainda, fica o de 1914: nunca o veículo de hoje no meio da época
  const own: 1 | 2 = made[war] ? war : 1;
  const build = made[own];
  return build ? { war: own, build } : null;
};

/** Chave do modelo da unidade na era dada (muda quando a era troca o veículo, e com o país na Grande Guerra). */
export function unitModelKey(type: UnitType, era = 1, owner?: number): string {
  const ev = epochVehicle(type, era, owner);
  if (ev) return `${type}~w${ev.war}`;
  const v = eraVariant(type, era);
  const key = v ? `${type}@${v.from}` : type;
  const army = armyFor(type, era, owner);
  if (army) return `${key}~${army.key}`;
  // infantaria no mapa Deserto: uniforme de areia (1.8.46); o espião segue de terno
  return soldierTheater() === 'desert' && UNITS[type].armor === 'infantry' && type !== 'spy' ? `${key}~desert` : key;
}

export function unitModel(type: UnitType, era = 1, owner?: number): UnitModel {
  const key = unitModelKey(type, era, owner);
  let m = cache.get(key);
  if (!m) {
    rig = { rolling: new Map() };
    beginSoldiers();
    const v = epochVehicle(type, era, owner) ?? eraVariant(type, era);
    let built: BuiltUnit;
    try {
      built = withArmy(armyFor(type, era, owner), () => (key !== type && v ? v.build() : BUILDERS[type]()));
    } catch (err) {
      endSoldiers();
      throw err;
    }
    m = { ...built, motion: { ...finishRig(rig), soldiers: endSoldiers() } };
    if (UNITS[type].armor === 'vehicle' && !UNITS[type].naval && key.includes('~w')) enlarge(m, EPOCH_VEHICLE_SIZE);
    rig = null;
    cache.set(key, m);
  }
  return m;
}

export function disposeUnitModels(): void {
  for (const m of cache.values()) {
    for (const l of [m.hull, m.turret, m.pod?.layers, m.battery?.house, m.battery?.guns, m.battery?.second?.house, m.battery?.second?.guns, m.ramp?.layers, ...(m.guns ?? []).map((g) => g.layers)]) if (l) for (const g of [l.body, l.accent, l.glass]) g.dispose();
    for (const l of m.motion.treads?.links ?? []) {
      l.top.dispose();
      l.bottom.dispose();
    }
    m.motion.treads?.loop?.plate.dispose();
    for (const w of m.motion.wheels) w.geo.dispose();
    disposeSoldierMotion(m.motion.soldiers);
    if (m.towed) disposeTowedGun(m.towed.gun);
    if (m.mg) disposeMachineGun(m.mg);
  }
  cache.clear();
  disposeDriverModels();
}

/** Roda de veículo sobre rodas, que gira inteira (pneu, cubo, porcas). */
function rollingWheel(at: V3, r: number, w: number): void {
  if (!rig) return;
  const key = `${r}|${w}`;
  const e = rig.rolling.get(key) ?? { r, w, at: [] };
  e.at.push(at);
  rig.rolling.set(key, e);
}

type BuiltUnit = Omit<UnitModel, 'motion'>;

const BUILDERS: Record<UnitType, () => BuiltUnit> = {
  infantry: buildInfantry,
  apc: () => pilotUnit(pilotApc()),
  tank: buildTank,
  artillery: () => pilotUnit(pilotArtillery()),
  at_infantry: buildAtInfantry,
  special_forces: buildSpecialForces,
  mbt: buildMbt,
  rocket_artillery: () => pilotUnit(pilotRocket()),
  mobile_aa: () => pilotUnit(pilotMobileAa()),
  engineer: buildEngineer,
  scout: buildScout,
  sniper: buildSniper,
  transport_ship: buildL402,
  frigate: buildFrigateEra1,
  submarine: buildSubmarine,
  missile_submarine: buildMissileSubmarine,
  aircraft_carrier: buildCarrier,
  cargo_ship: buildCargoShip,
  fishing_boat: buildFishingBoat,
  spy: buildSpy,
  towed_artillery: () => towedUnit(false),
  battleship: minasGeraes,
  machine_gun: buildMachineGun,
};

/** Obuseiro Rebocado: o caminhão (casco, com os pneus no rig) e a peça com as suas partes (`towedGuns.ts`). */
function towedUnit(modern: boolean): BuiltUnit {
  const { pintle, tailgate, ...truck } = modern ? towTruckModern() : towTruckClassic();
  const gun = modern ? towedModern() : towedClassic();
  return { ...pilotUnit(truck), shot: 'howitzer', towed: { gun, pintle, tailgate, modern } };
}

/** Obuseiro de 9,2 polegadas (Primeira Grande Guerra) puxado pelo caminhão da época. */
function siegeUnit(): BuiltUnit {
  const { pintle, tailgate, ...truck } = daimlerLorry();
  return { ...pilotUnit(truck), shot: 'howitzer', towed: { gun: siegeHowitzer(), pintle, tailgate, modern: false } };
}

/** 10,5 cm leFH 18M (Segunda Grande Guerra) puxado pelo caminhão de três toneladas. */
function fieldUnit(): BuiltUnit {
  const { pintle, tailgate, ...truck } = fieldTruck();
  return { ...pilotUnit(truck), shot: 'howitzer', towed: { gun: fieldHowitzer(), pintle, tailgate, modern: false } };
}

// ------------------------------------------------------------------ infantaria

/** Esquadra de três em cunha: o da frente e dois atrás, um de cada lado (cada um com a sua função). */
function squad(kits: [Kit, Kit, Kit]): { l: ReturnType<typeof layers>; muzzle: V3 } {
  const l = layers();
  // cada posição tem a sua aparência (máscara, cobertura, colete): a esquadra não é feita de cópias
  const muzzle = soldier(l, 0.26, 0, kits[0], 0, 0);
  soldier(l, -0.24, 0.36, kits[1], 0.09, 1);
  soldier(l, -0.24, -0.36, kits[2], 0.17, 2);
  return { l, muzzle };
}

function squadUnit(kits: [Kit, Kit, Kit]): BuiltUnit {
  const { l, muzzle } = squad(kits);
  return { hull: l.build(), turret: null, turretPivot: [0, 0, 0], muzzle };
}

/** Infantaria: três fuzileiros com o HK416 (13/12: o do meio levava a metralhadora). */
function buildInfantry(): BuiltUnit {
  return squadUnit(['rifle', 'rifle', 'rifle']);
}

/** Antitanque: dois atiradores de lança-rojão e o municiador com rojões de reserva nas costas. */
function buildAtInfantry(): BuiltUnit {
  return squadUnit(['at', 'at', 'loader']);
}

/** Forças especiais: uniforme escuro, colete com bolsas, capacete de corte alto com visão noturna e carabina com supressor. */
function buildSpecialForces(): BuiltUnit {
  return squadUnit(['sf', 'sf', 'sf']);
}

/**
 * Engenheiros de combate: um sapador com detector de minas (haste e prato à frente), outro com pá e mochila de cargas
 * e um terceiro com o rolo de fita de demarcação.
 */
function buildEngineer(): BuiltUnit {
  return squadUnit(['detector', 'sapper', 'tape']);
}

/**
 * Espião (23/11; articulado em 06/12): um agente só, de sobretudo comprido e chapéu de aba, com a maleta na mão. Anda
 * como os soldados (pernas, tronco e braços animados). A gravata e a faixa do chapéu levam a cor da nação (só o dono e
 * quem o descobre veem o espião).
 */
function buildSpy(): BuiltUnit {
  const l = layers();
  const muzzle = soldier(l, 0, 0, 'spy');
  return { hull: l.build(), turret: null, turretPivot: [0, 0, 0], muzzle };
}

/**
 * Sniper (17/12, pela imagem de referência do responsável): a dupla. O atirador à frente com o fuzil de precisão
 * (luneta, supressor, bipé) e o observador ao lado, um pouco atrás, com binóculo e rádio de antena nas costas. Os dois
 * ajoelham para mirar e quando camuflados.
 */
function buildSniper(): BuiltUnit {
  const l = layers();
  const muzzle = soldier(l, 0.12, -0.2, 'sniper', 0, 0);
  soldier(l, -0.1, 0.26, 'spotter', 0, 1);
  return { hull: l.build(), turret: null, turretPivot: [0, 0, 0], muzzle };
}

/** Equipe de Metralhadora (23/12): o atirador com a arma e o municiador com o tripé e a caixa; os lugares ficam na `mgRig.ts`. */
function buildMachineGun(): BuiltUnit {
  const l = layers();
  // 1939: a Browning M2; a fita entra pela esquerda, então a dupla anda trocada de lado
  const mg = currentArmy()?.war === 2 ? browningM2() : vickers();
  const side = mg.side ?? 1;
  soldier(l, 0.14, -0.2 * side, 'mg_gunner', 0, 0);
  soldier(l, -0.16, 0.24 * side, 'mg_loader', 0, 1);
  return { hull: l.build(), turret: null, turretPivot: [0, 0, 0], muzzle: [0.64, 0.42, 0], mg };
}

/** Explorador: um batedor só, de binóculo, com rádio de antena alta nas costas e o fuzil pendurado. */
function buildScout(): BuiltUnit {
  const l = layers();
  const muzzle = soldier(l, 0.05, 0, 'scout');
  return { hull: l.build(), turret: null, turretPivot: [0, 0, 0], muzzle };
}

// ------------------------------------------------------------------ veículos

/** Tanque (19/12): o tanque-piloto do padrão novo dos veículos (`pilotTank.ts`). */
function buildTank(): BuiltUnit {
  return pilotUnit(pilotTank());
}

// ------------------------------------------------------------------ veículos liberados por pesquisa

/** Tanque Moderno no padrão novo (19/12, `pilotMbt.ts`): casco mais longo, torre em cunha e canhão longo; no Futuro Próximo, `pilotMbt(true)`. */
function buildMbt(): BuiltUnit {
  return pilotUnit(pilotMbt());
}

// ------------------------------------------------------------------ cidadãos

let citizenCache: ModelLayers | null = null;
let citizenEpoch = false;

/**
 * Civil trabalhador (frente = +x, pés em y = 0): macacão, botas e capacete na cor da facção.
 * Um único boneco por instância — desenhado em lote (InstancedMesh) pela camada de cidadãos.
 */
export function citizenModel(epoch = false): ModelLayers {
  if (citizenCache && citizenEpoch === epoch) return citizenCache;
  if (citizenCache) for (const g of [citizenCache.body, citizenCache.accent, citizenCache.glass]) g.dispose();
  citizenEpoch = epoch;
  // 13/12: o mesmo civil articulado da camada de cidadãos, parado (para a miniatura)
  const motion = civilianMotion(epoch ? 'epoch' : null);
  const l = layers();
  for (const p of stillSoldiers(motion)) {
    l.body.merge(p.layers.body, p.matrix);
    if (p.layers.accent.getAttribute('position')) l.accent.merge(p.layers.accent, p.matrix);
    if (p.layers.glass.getAttribute('position')) l.glass.merge(p.layers.glass, p.matrix);
  }
  disposeSoldierMotion(motion);
  citizenCache = l.build();
  return citizenCache;
}

let recruitCache: ModelLayers | null = null;
let recruitTheater: string = soldierTheater();

/** Recruta da reserva: um soldado de uniforme e fuzil (mesmo modelo da infantaria, sozinho). */
export function recruitModel(owner?: number): ModelLayers {
  const army = epochArmyOf(owner);
  const look = army?.key ?? soldierTheater();
  if (recruitCache && recruitTheater === look) return recruitCache;
  if (recruitCache) for (const g of [recruitCache.body, recruitCache.accent, recruitCache.glass]) g.dispose();
  recruitTheater = look;
  const l = layers();
  // recrutas são desenhados em lote, sem animação: tronco, braços e pernas vão fundidos, parados, numa peça só
  withArmy(army, () => soldier(l, 0, 0, 'rifle'));
  recruitCache = l.build();
  return recruitCache;
}

export function disposeCitizenModel(): void {
  for (const m of [citizenCache, recruitCache]) if (m) for (const g of [m.body, m.accent, m.glass]) g.dispose();
  citizenCache = null;
  recruitCache = null;
}
