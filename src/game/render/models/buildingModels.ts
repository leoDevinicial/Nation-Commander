import { epochDiamondMine, epochFarm, epochMine, epochOilTank, epochOilWell, epochQuarry, epochSawmill, epochSilo, epochSteelMill } from './epochIndustry.ts';
import { epochAirfield } from './epochAirfield.ts';
import { epochRocketSite } from './epochRocket.ts';
import { epochAirshipHangar } from './epochAirshipHangar.ts';
import { epochBarracks } from './epochBarracks.ts';
import { epochCityHall, epochHospital, epochResearch, epochTower, epochUniversity } from './epochCivic.ts';
import { epochHq } from './epochHq.ts';
import { epochMarket, epochPolice, epochCoalPlant, epochRefinery, epochSchool, epochWarehouse } from './epochTrade.ts';
import { epochMgNest } from './epochMgNest.ts';
import { epochWire } from './epochWire.ts';
import { epochAirbase39 } from './epochAirbase39.ts';
import { epochCoastGun } from './epochCoastGun.ts';
import { epochCoastGun16 } from './epochCoastGun16.ts';
import { epochPort } from './epochPort.ts';
import { epochFactory } from './epochFactory.ts';
import { epochHome, isEpochStyle, type EpochStyle } from './europeHomes.ts';
import { BUILDINGS } from '../../../../shared/sim/config.ts';
import { isArchType, type ArchStyle } from '../../../../shared/sim/architecture.ts';
import { archModel, desertArchExtras, dusty } from './archBuildings.ts';
import { buildCoalPlant, buildSolarFarm, buildWindFarm } from './power.ts';
import { buildIronDome } from './ironDome.ts';
import { buildOilPlatform, epochOilPlatform } from './offshore.ts';
import * as THREE from 'three';
import { buildHospital, buildPoliceStation, buildRefinery, buildSchool, buildSteelMill } from './chains.ts';
import { buildCharcoalKiln, buildEucalyptusForest, buildUndergroundMine, buildUniversity } from './production.ts';
import { buildFinancialCenter, buildHydroDam, buildNetwork5g, buildNuclearPlant, buildSpaceCenter, buildTankTrap } from './projects.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuildingType } from '../../../../shared/sim/config.ts';
import type { SpecId } from '../../../../shared/sim/upgrades.ts';
import { C, layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { modulesFor } from './upgradeModules.ts';
import { strut } from './rigging.ts';
import { pumpjack, type PumpRig } from './pumpjack.ts';
import { tractor } from './crops.ts';
import { DESERT_DRESSED, desertExtras, tonedLayers } from './desertDress.ts';
import { barracksDetail, factoryDetail, houseDetail, oilTankDetail, SILO_LEG, SILO_WALL_TOP, SILO_X, SILO_Z, siloBin, siloRoof } from './details.ts';
import { buildMineModel, buildQuarryModel, buildSawmillModel } from './industry.ts';
import { buildDiamondMine, buildJadeQuarry } from './gemMines.ts';
import { buildMarketModel, buildPortModel, buildRailStationModel } from './logistics.ts';
import { buildAaBatteryModel, buildAirbaseModel, buildMissileSiloModel, buildResearchCenterModel } from './military.ts';
import { buildCityHallModel } from './civic.ts';
import { buildHq, type EraAnchors } from './hq.ts';
import { DESERT_HQ_ANCHORS, desertFutureModel, forgetDesertFuture } from './desertFuture.ts';
import type { BodyTone } from '../materials.ts';
import { desertModel, forgetDesertModels, type DesertTradition } from './desertStyle.ts';
import { buildHonorCommander, buildHonorKnight, buildHonorSeaman } from './statues.ts';

/**
 * Modelos de edifícios centrados na origem (piso em y = 0). Concreto, vidros azulados e detalhes
 * da facção em faixas, bandeiras e coberturas. Partes animadas ficam em camadas separadas.
 */
export interface BuildingModel {
  base: ModelLayers;
  /** Peças pequenas dos módulos de melhoria: ficam ocultas em zoom distante (LOD). */
  detail: ModelLayers | null;
  /** Parte animada opcional (antena, balancim do poço, serra...). */
  moving: { layers: ModelLayers; pivot: [number, number, number]; kind: 'spin' | 'rock' | 'saw' | 'pump' } | null;
  /** Cavalo-mecânico: manivela, bielas e haste animadas junto com o balancim (`moving`, tipo 'pump'). */
  pump?: Omit<PumpRig, 'beam' | 'pivot'>;
  /** Outras partes animadas (serras, toras na esteira, guindaste, polias, vagonetes...). */
  anims?: ModelAnim[];
  /**
   * Folhas da tampa do silo de mísseis: giram na dobradiça (`pivot`, na borda de fora) para cima e
   * para fora; `side` diz para que lado a folha fica (+1 à direita). Abrem e fecham pelo estado do
   * lançamento, não pelo tempo.
   */
  hatch?: { layers: ModelLayers; pivot: [number, number, number]; side: 1 | -1 }[];
  /**
   * Portão de enrolar (fábrica de veículos, 14/12): a folha pende do `pivot` (no tambor, em cima) até `height` abaixo
   * e recolhe encolhendo para cima. Aberto ou fechado pela `BuildingVisual` (`setProducing`, `openShutter`).
   */
  shutter?: { layers: ModelLayers; pivot: [number, number, number]; height: number };
  height: number;
  /** Peça que na partida é desenhada à parte (canhão de costa), parada: só para a miniatura e o fantasma da obra. */
  still?: ModelLayers;
  /**
   * Painéis fotovoltaicos (só a camada `body` é usada): material próprio, azul-escuro e liso, que reflete o sol
   * conforme o ângulo; não muda com a era.
   */
  panels?: ModelLayers;
  /** Chão do terreno do prédio (só `body`): gramado e terra, no material do solo, sem a lama e o desgaste das paredes. */
  ground?: ModelLayers;
  /** Topos de chaminé que soltam fumaça (coordenadas locais). */
  smoke?: [number, number, number][];
  /** Fumaça só com a fila de produção andando (fábrica da Grande Guerra); sem isto, basta o prédio funcionar. */
  smokeWhenProducing?: boolean;
  /** Pontos das peças de era do Centro de Comando deste modelo (Deserto, 19/12); sem eles, os de `HQ_ANCHORS`. */
  eraAnchors?: EraAnchors;
  /** Tom próprio do corpo na era (`BodyTone`): o modelo não segue o tom geral da era. */
  tone?: BodyTone;
}

type V3 = [number, number, number];

/**
 * Movimento de uma parte animada, em função do tempo t (s):
 * - spin: gira sem parar em torno do eixo (rad/s);
 * - swing: oscila amp·sen(speed·t + phase) em torno do eixo;
 * - slide: percorre `length` ao longo de `dir` e recomeça (esteira); `fade` encolhe a peça no
 *   início e no fim do percurso (fração do percurso), para ela "surgir" e "sumir";
 * - shuttle: vai e volta ao longo de `dir` (vagonete, carro de ponte);
 * - bob: sobe e desce amp·sen(speed·t + phase) (gancho de guindaste).
 */
export type AnimMotion =
  | {
      kind: 'spin';
      axis: 'x' | 'y' | 'z';
      speed: number;
      /** Rajadas: a velocidade varia ±gust (fração) devagar, com frequência `gustSpeed` (rad/s) e fase própria. */
      gust?: number;
      gustSpeed?: number;
      phase?: number;
    }
  | { kind: 'swing'; axis: 'x' | 'y' | 'z'; amp: number; speed: number; phase?: number }
  | { kind: 'slide'; dir: V3; length: number; speed: number; phase?: number; fade?: number }
  | { kind: 'shuttle'; dir: V3; length: number; speed: number; phase?: number }
  | { kind: 'bob'; amp: number; speed: number; phase?: number };

export interface ModelAnim {
  layers: ModelLayers;
  /** Posição da parte (relativa ao pai, se houver). */
  pivot: V3;
  motion: AnimMotion;
  /** Índice de outra parte em `anims` que a carrega (ex.: gancho preso à lança que gira). */
  parent?: number;
}

/** Posição de repouso de uma parte animada no modelo (somando os pais). */
export function animRestPivot(anims: ModelAnim[], i: number): V3 {
  const a = anims[i]!;
  const p: V3 = [...a.pivot];
  if (a.parent !== undefined) {
    const q = animRestPivot(anims, a.parent);
    p[0] += q[0];
    p[1] += q[1];
    p[2] += q[2];
  }
  return p;
}

const cache = new Map<BuildingType, BuildingModel>();
/** Variantes por nível e especialização (base + módulos fundidos numa geometria por camada). */
const variants = new Map<string, BuildingModel>();

/**
 * Edifícios que ganharam terreno maior depois de modelados (pedido do usuário, 01/11): o modelo inteiro, com os
 * módulos de melhoria, é ampliado por igual, mantendo as proporções do desenho. Tanque e silo passaram de 1×1 para
 * 2×2 e o armazém de 2×2 para 3×3; o Terminal Comercial também foi para 3×3 (02/11).
 */
export const MODEL_SCALE: Partial<Record<BuildingType, number>> = { oil_tank: 2, silo: 2, warehouse: 1.5, market: 1.5 };

function scaleLayers(l: ModelLayers, k: number): void {
  for (const g of [l.body, l.accent, l.glass]) if (g.getAttribute('position')) g.scale(k, k, k);
}

function baseModel(type: BuildingType): BuildingModel {
  let m = cache.get(type);
  if (!m) {
    m = { ...BUILDERS[type](), detail: null };
    const k = MODEL_SCALE[type];
    if (k) {
      scaleLayers(m.base, k);
      m.height *= k;
      if (m.smoke) m.smoke = m.smoke.map(([x, y, z]) => [x * k, y * k, z * k]);
    }
    cache.set(type, m);
  }
  return m;
}

const hasGeometry = (g: THREE.BufferGeometry) => !!g.getAttribute('position');

/** Funde a geometria da base com a dos módulos (uma chamada de desenho por camada). */
function mergeLayer(base: THREE.BufferGeometry, extra: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!hasGeometry(extra)) {
    extra.dispose();
    return base.clone();
  }
  if (!hasGeometry(base)) return extra;
  // a base pode ter atributos que os módulos não têm (aSurf do material por superfície): completa com zero
  const a = base.clone();
  for (const [x, y] of [[a, extra], [extra, a]] as const) {
    for (const name of Object.keys(x.attributes)) {
      if (y.getAttribute(name)) continue;
      const src = x.getAttribute(name);
      y.setAttribute(name, new THREE.BufferAttribute(new Float32Array(y.getAttribute('position').count * src.itemSize), src.itemSize));
    }
  }
  const merged = mergeGeometries([a, extra], false);
  a.dispose();
  extra.dispose();
  if (!merged) throw new Error('Falha ao fundir os módulos de melhoria');
  merged.computeBoundingSphere();
  return merged;
}

const EPOCH_CIVIC: Partial<Record<BuildingType, (level: number) => BuildingModel>> = {
  tower: epochTower,
  barbed_wire: epochWire,
  research_center: epochResearch,
  city_hall: epochCityHall,
  hospital: epochHospital,
  market: epochMarket,
  warehouse: epochWarehouse,
  refinery: epochRefinery,
  coal_plant: epochCoalPlant,
  steel_mill: epochSteelMill,
  university: epochUniversity,
  oil_well: epochOilWell,
  farm: epochFarm,
  silo: epochSilo,
  oil_tank: epochOilTank,
  sawmill: epochSawmill,
  quarry: epochQuarry,
  mine: epochMine,
  diamond_mine: epochDiamondMine,
  police_station: epochPolice,
  school: epochSchool,
};

/** Jeito local de construir: a tradição do mapa Deserto ou a região da Grande Guerra. */
export type LocalStyle = DesertTradition | EpochStyle;

/**
 * Modelo do edifício no nível e especialização dados. Nível 1 (ou classe sem módulos) é o modelo
 * base; acima disso, os módulos de melhoria entram na mesma geometria, e as peças pequenas numa
 * camada de detalhe separada (LOD).
 */
export function buildingModel(
  type: BuildingType,
  level = 1,
  spec: SpecId | null = null,
  tradition: LocalStyle | null = null,
  arch: { stage: number; style: ArchStyle } | null = null,
  era = 1,
): BuildingModel {
  // Grande Guerra (23/12, `europeHomes.ts`): casa e residencial no jeito da região do país; fábrica de veículos,
  // Base Militar, porto e Centro de Comando são os da época, iguais para todos (`epochFactory.ts`, `epochBarracks.ts`, `epochPort.ts`, `epochHq.ts`: era 1 = 1914, era 2 = 1939; e os de `epochCivic.ts`, `epochTrade.ts` e `epochIndustry.ts`); o resto segue o de sempre
  if (isEpochStyle(tradition)) {
    if (type === 'factory' || type === 'barracks' || type === 'port' || type === 'hq') {
      const war = era >= 2 ? 2 : 1;
      const tier = level >= 9 ? 9 : level >= 6 ? 6 : level >= 3 ? 3 : 1;
      const key = `epoch|${type}|${war}|${tier}`;
      let m = variants.get(key);
      if (!m) variants.set(key, (m = type === 'factory' ? epochFactory(war, tier, FACTORY_BAY) : type === 'port' ? epochPort(war, tier) : type === 'hq' ? epochHq(war, tier) : epochBarracks(war, tier)));
      return m;
    }
    // cidade, comércio e indústria (`epochCivic.ts`, `epochTrade.ts`): os de 1914 nas duas eras, até o responsável escolher os de 1939
    const civic = EPOCH_CIVIC[type];
    if (civic) {
      // a termelétrica convertida a combustível (nível 2, 3.6.0) tem os tanques de óleo
      const tier = level >= 9 ? 9 : level >= 6 ? 6 : level >= 3 ? 3 : type === 'coal_plant' && level >= 2 ? 2 : 1;
      const key = `epoch|${type}|${tier}`;
      let m = variants.get(key);
      if (!m) variants.set(key, (m = civic(tier)));
      return m;
    }
    // Plataforma de Petróleo (3.6.0): torre de madeira sobre estacas nas duas guerras
    if (type === 'oil_platform') {
      let m = variants.get('epoch|oil_platform');
      if (!m) variants.set('epoch|oil_platform', (m = epochOilPlatform()));
      return m;
    }
    // Hangar de Zepelins (projeto de 1914): um modelo só, sem níveis
    if (type === 'airship_hangar') {
      let m = variants.get('epoch|airship_hangar');
      if (!m) variants.set('epoch|airship_hangar', (m = epochAirshipHangar()));
      return m;
    }
    // campo de grama em 1914, base com pista e hangar duplo em 1939
    if (type === 'airbase') {
      const war = era >= 2 ? 2 : 1;
      const tier = level >= 5 ? 5 : level >= 3 ? 3 : 1;
      const key = `epoch|airbase|${war}|${tier}`;
      let m = variants.get(key);
      if (!m) variants.set(key, (m = war === 2 ? epochAirbase39(tier) : epochAirfield(tier)));
      return m;
    }
    // Ninho de Metralhadora: Vickers em 1914, Browning M2 em 1939 (a arma vem com a dupla, `NestCrews.ts`)
    if (type === 'mg_nest') {
      const war = era >= 2 ? 2 : 1;
      const key = `epoch|mg_nest|${war}`;
      let m = variants.get(key);
      if (!m) variants.set(key, (m = epochMgNest(war)));
      return m;
    }
    // Canhão de Costa: 6 polegadas em 1914, 16 polegadas em 1939
    if (type === 'coast_gun') {
      const key = `epoch|coast_gun|${era >= 2 ? 2 : 1}`;
      let m = variants.get(key);
      if (!m) variants.set(key, (m = era >= 2 ? epochCoastGun16() : epochCoastGun()));
      return m;
    }
    // base de foguetes V-2 (Grande Projeto só de 1939, `epochRocket.ts`)
    if (type === 'missile_silo') {
      const key = `epoch|missile_silo|${level >= 2 ? 2 : 1}`;
      let m = variants.get(key);
      if (!m) variants.set(key, (m = epochRocketSite(level)));
      return m;
    }
    if (type !== 'house' && type !== 'residential') return buildingModel(type, level, spec, null, arch, era);
    const st = Math.max(1, Math.min(3, Math.round(arch?.stage ?? 1)));
    const s = arch?.style ?? { f: 0, r: 0, p: 0 };
    const key = `epoch|${type}|${tradition}|${st}|${s.f}|${s.r}|${s.p}`;
    let m = variants.get(key);
    if (!m) {
      const built = epochHome(type, tradition, st, s);
      variants.set(key, (m = { base: built.base, detail: null, moving: null, height: built.height }));
    }
    return m;
  }
  // arquitetura evolutiva (18/12, `archBuildings.ts`): casa, residencial, fazenda e escola pelo estágio e pelo estilo; o
  // nível de melhoria não cola módulos nelas (ele entra na pontuação do estágio)
  if (arch && isArchType(type)) {
    const st = Math.max(1, Math.min(5, Math.round(arch.stage)));
    const d = tradition ? desertModel(type, tradition) : null;
    if (d && tradition) {
      if (st === 2) return buildingModel(type, level, spec, tradition, null);
      const key = `desert-arch|${type}|${tradition}|${st}`;
      let m = variants.get(key);
      if (!m) {
        const half = (BUILDINGS[type].size * 2) / 2;
        const extra = desertArchExtras(d.base, half, st, st * 7 + (tradition === 'gulf' ? 1 : 2));
        const body = st === 1 ? dusty(d.base.body) : d.base.body.clone();
        const base: ModelLayers = extra
          ? { body: mergeLayer(body, extra.body), accent: mergeLayer(d.base.accent, extra.accent), glass: mergeLayer(d.base.glass, extra.glass) }
          : { body, accent: d.base.accent.clone(), glass: d.base.glass.clone() };
        if (extra) body.dispose();
        variants.set(key, (m = { base, detail: null, moving: null, height: d.height + (st >= 3 ? 0.3 : 0) }));
      }
      return m;
    }
    const s = arch.style;
    const key = `arch|${type}|${st}|${s.f}|${s.r}|${s.p}`;
    let m = variants.get(key);
    if (!m) {
      const built = archModel(type, st, s);
      if (built) variants.set(key, (m = { base: built.base, detail: null, moving: null, height: built.height }));
    }
    if (m) return m;
  }
  // mapa Deserto (16/12): casa, residencial, prefeitura, quartel e mercado no modelo da tradição da nação, sem módulos
  if (tradition) {
    // Futuro Próximo (19/12): o Centro de Comando ganha o modelo que mistura a tradição com a técnica nova
    const f = era >= 4 ? desertFutureModel(type, tradition) : null;
    if (f) {
      const key = `desert-future|${type}|${tradition}`;
      let m = variants.get(key);
      if (!m) variants.set(key, (m = { base: f.base, panels: f.panels, detail: null, moving: null, height: f.height, eraAnchors: f.anchors, tone: 'desert' }));
      return m;
    }
    const d = desertModel(type, tradition);
    if (d) {
      const key = `desert|${type}|${tradition}`;
      let m = variants.get(key);
      if (!m) variants.set(key, (m = { base: d.base, detail: null, moving: null, height: d.height, ...(type === 'hq' ? { eraAnchors: DESERT_HQ_ANCHORS[tradition] } : {}) }));
      return m;
    }
  }
  // fábrica e centro de pesquisa (2.0.9): o mesmo modelo (com os módulos), no tom e com as peças de clima do Deserto
  if (tradition && DESERT_DRESSED.includes(type)) {
    const key = `dressed|${type}|${level}|${spec ?? ''}|${tradition}`;
    let m = variants.get(key);
    if (!m) {
      const src = buildingModel(type, level, spec, null);
      const extra = desertExtras(type, tradition);
      const tone = tonedLayers(src.base, tradition);
      m = {
        ...src,
        base: { body: mergeLayer(tone.body, extra.body), accent: tone.accent, glass: tone.glass },
        detail: src.detail ? tonedLayers(src.detail, tradition) : null,
        moving: src.moving ? { ...src.moving, layers: tonedLayers(src.moving.layers, tradition) } : null,
        ...(src.anims ? { anims: src.anims.map((x) => ({ ...x, layers: tonedLayers(x.layers, tradition) })) } : {}),
        ...(src.shutter ? { shutter: { ...src.shutter, layers: tonedLayers(src.shutter.layers, tradition) } } : {}),
      };
      tone.body.dispose();
      extra.accent.dispose();
      extra.glass.dispose();
      variants.set(key, m);
    }
    return m;
  }
  const base = baseModel(type);
  const mods = modulesFor(type, level, spec);
  if (!mods.length) return base;
  const key = `${type}|${level}|${spec ?? ''}`;
  const hit = variants.get(key);
  if (hit) return hit;
  const main = layers();
  const det = layers();
  let height = base.height;
  const smoke = [...(base.smoke ?? [])];
  for (const mod of mods) {
    const t = mod.detail ? det : main;
    mod.build({ b: t.body, a: t.accent, g: t.glass });
    if (mod.height) height = Math.max(height, mod.height);
    if (mod.smoke) smoke.push(...mod.smoke);
  }
  const extra = main.build();
  const detail = det.build();
  // módulos desenhados nas coordenadas do modelo original: ampliados junto com a base
  const k = MODEL_SCALE[type];
  if (k) {
    scaleLayers(extra, k);
    scaleLayers(detail, k);
    height = Math.max(base.height, ...mods.map((m) => (m.height ?? 0) * k));
    for (let i = (base.smoke ?? []).length; i < smoke.length; i++) smoke[i] = smoke[i]!.map((v) => v * k) as [number, number, number];
  }
  const m: BuildingModel = {
    base: {
      body: mergeLayer(base.base.body, extra.body),
      accent: mergeLayer(base.base.accent, extra.accent),
      glass: mergeLayer(base.base.glass, extra.glass),
    },
    detail: [detail.body, detail.accent, detail.glass].some(hasGeometry) ? detail : null,
    moving: base.moving,
    ...(base.pump ? { pump: base.pump } : {}),
    ...(base.anims ? { anims: base.anims } : {}),
    ...(base.hatch ? { hatch: base.hatch } : {}),
    ...(base.shutter ? { shutter: base.shutter } : {}),
    height,
    ...(smoke.length ? { smoke } : {}),
  };
  if (!m.detail) for (const g of [detail.body, detail.accent, detail.glass]) g.dispose();
  variants.set(key, m);
  return m;
}

export function disposeBuildingModels(): void {
  for (const [key, m] of variants) {
    // as variantes do Deserto (2.0.9) têm cópias próprias também das partes animadas
    const own = key.startsWith('dressed|') || key.startsWith('epoch|factory|') ? [m.moving?.layers, m.shutter?.layers, ...(m.anims ?? []).map((x) => x.layers)] : [];
    // o modelo do Futuro Próximo do Deserto (19/12) tem os painéis em camada própria
    const panels = key.startsWith('desert-future|') ? [m.panels] : [];
    for (const l of [m.base, m.detail, m.ground, m.still, ...own, ...panels]) if (l) for (const g of [l.body, l.accent, l.glass]) g.dispose();
  }
  variants.clear();
  forgetDesertModels();
  forgetDesertFuture();
  for (const m of cache.values()) {
    for (const l of [m.base, m.detail, m.still, m.moving?.layers, m.pump?.crank, m.pump?.pitman, m.pump?.rod, ...(m.anims ?? []).map((x) => x.layers)])
      if (l) for (const g of [l.body, l.accent, l.glass]) g.dispose();
  }
  cache.clear();
}

const BUILDERS: Record<BuildingType, () => Omit<BuildingModel, 'detail'>> = {
  oil_platform: buildOilPlatform,
  coal_plant: buildCoalPlant,
  wind_farm: buildWindFarm,
  solar_farm: buildSolarFarm,
  hq: buildHq,
  barracks: buildBarracks,
  factory: buildFactory,
  farm: buildFarm,
  sawmill: buildSawmillModel,
  quarry: buildQuarryModel,
  oil_well: buildOilWell,
  tower: buildTower,
  mine: buildMineModel,
  diamond_mine: buildDiamondMine,
  jade_quarry: buildJadeQuarry,
  house: buildHouse,
  residential: buildResidential,
  warehouse: buildWarehouse,
  silo: buildSilo,
  oil_tank: buildOilTank,
  market: buildMarketModel,
  port: buildPortModel,
  rail_station: buildRailStationModel,
  airbase: buildAirbaseModel,
  aa_battery: buildAaBatteryModel,
  missile_silo: buildMissileSiloModel,
  iron_dome: buildIronDome,
  research_center: buildResearchCenterModel,
  city_hall: buildCityHallModel,
  nuclear_plant: buildNuclearPlant,
  network_5g: buildNetwork5g,
  hydro_dam: buildHydroDam,
  financial_center: buildFinancialCenter,
  space_center: buildSpaceCenter,
  airship_hangar: epochAirshipHangar,
  mg_nest: () => epochMgNest(),
  barbed_wire: () => epochWire(),
  coast_gun: () => epochCoastGun(),
  tank_trap: buildTankTrap,
  refinery: buildRefinery,
  steel_mill: buildSteelMill,
  hospital: buildHospital,
  school: buildSchool,
  police_station: buildPoliceStation,
  university: buildUniversity,
  eucalyptus_forest: buildEucalyptusForest,
  charcoal_kiln: buildCharcoalKiln,
  underground_mine: buildUndergroundMine,
  honor_commander: buildHonorCommander,
  honor_knight: buildHonorKnight,
  honor_seaman: buildHonorSeaman,
};

/** Fileira de janelas numa fachada (normal ±x ou ±z). */
function windows(b: PartBuilder, g: PartBuilder, axis: 'x' | 'z', at: number, from: number, to: number, y: number, count: number, w = 0.28, h = 0.3): void {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const c = from + (to - from) * t;
    // vidro, peitoril saliente e verga: o recorte de sombra dá profundidade à fachada
    if (axis === 'z') {
      g.box(w, h, 0.04, '#ffffff', [c, y, at]);
      b.box(w + 0.06, 0.03, 0.09, C.concreteLight, [c, y - h / 2 - 0.015, at]);
      b.box(w + 0.04, 0.025, 0.07, C.concreteDark, [c, y + h / 2 + 0.012, at]);
    } else {
      g.box(0.04, h, w, '#ffffff', [at, y, c]);
      b.box(0.09, 0.03, w + 0.06, C.concreteLight, [at, y - h / 2 - 0.015, c]);
      b.box(0.07, 0.025, w + 0.04, C.concreteDark, [at, y + h / 2 + 0.012, c]);
    }
  }
}

/** Calha vertical (tubo de descida) presa à parede. */
function downpipe(b: PartBuilder, x: number, z: number, top: number): void {
  b.cyl(0.03, 0.03, top - 0.16, C.metalDark, [x, (top + 0.16) / 2, z], undefined, 6);
  b.box(0.08, 0.04, 0.08, C.metalDark, [x, 0.18, z]);
}

/** Aparelho de ar-condicionado/exaustor de cobertura, com grade. */
function rooftopUnit(b: PartBuilder, x: number, y: number, z: number): void {
  b.box(0.42, 0.24, 0.32, C.steel, [x, y + 0.12, z]);
  b.cyl(0.11, 0.11, 0.02, C.metalDark, [x, y + 0.25, z], undefined, 10);
  for (let i = 0; i < 3; i++) b.box(0.02, 0.18, 0.33, C.metalDark, [x - 0.12 + i * 0.12, y + 0.12, z]);
}

function slab(b: PartBuilder, size: number): void {
  b.box(size - 0.1, 0.16, size - 0.1, C.concreteDark, [0, 0.08, 0]);
}


function flag(b: PartBuilder, a: PartBuilder, x: number, z: number, h: number): void {
  b.cyl(0.03, 0.04, h, C.steel, [x, h / 2, z], undefined, 6);
  a.box(0.55, 0.32, 0.02, '#ffffff', [x + 0.3, h - 0.22, z]);
}

// ------------------------------------------------------------------ comando e militares

function buildBarracks(): Omit<BuildingModel, 'detail'> {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  slab(b, 4);
  // hangar com cobertura em arco
  b.box(3.2, 0.9, 2.6, C.concrete, [0, 0.6, -0.1]);
  b.add(arcRoof(1.35, 3.3), C.roof, { pos: [0, 1.05, -0.1], rot: [0, Math.PI / 2, 0] });
  b.box(1.0, 0.9, 0.06, C.metalDark, [0, 0.55, 1.22]); // portão
  g.box(0.4, 0.22, 0.04, '#ffffff', [-1.0, 0.85, 1.21]);
  g.box(0.4, 0.22, 0.04, '#ffffff', [1.0, 0.85, 1.21]);
  // sacos de areia e cerca
  for (let i = 0; i < 6; i++) b.box(0.32, 0.14, 0.18, C.sandbag, [-1.6 + i * 0.34, 0.24 + (i % 2) * 0.01, 1.75]);
  for (let i = 0; i < 4; i++) b.box(0.32, 0.14, 0.18, C.sandbag, [-1.45 + i * 0.34, 0.37, 1.75]);
  b.box(0.08, 0.6, 0.08, C.steel, [1.7, 0.45, 1.75]);
  a.box(1.1, 0.14, 0.02, '#ffffff', [0, 1.1, 1.23]);
  flag(b, a, 1.75, -1.6, 2.4);
  barracksDetail(b, g);
  return { base: l.build(), moving: null, height: 2.6 };
}

/**
 * Fábrica de veículos (14/12, refeita pela imagem de referência do responsável): bloco único de concreto escuro com
 * faixa da nação no alto, pilastras, três dentes de serra grandes no telhado (com respiros redondos), portão de
 * veículos à esquerda com pórtico amarelo e marquise, escritório à direita, chaminé com faixa e tubulação na lateral.
 * O portão (`FACTORY_BAY`) tem o tamanho dos veículos e um portão de enrolar animado (`shutter`): fechado enquanto a
 * fábrica produz, abre para o veículo novo sair (`GameRuntime.rollOutOfFactory`).
 */
export const FACTORY_BAY = {
  /** Bloco (3×3 células desde 15/12): de x0 a x1 e de cz − depth a cz + depth, paredes até `top`. */
  x0: -2.85,
  x1: 2.6,
  depth: 2.1,
  cz: -0.75,
  top: 3.25,
  /** Portão: centro em x, largura, altura (do piso), face da fachada (z). Na frente fica o pátio. */
  doorX: -0.9,
  doorW: 1.95,
  doorH: 2.72,
  front: 1.35,
  /** Onde fica a frente do veículo novo lá dentro, logo atrás do portão fechado. */
  back: 1.2,
} as const;

/** Dentes de serra do telhado: base, altura, quantos (de x0 a x1), meia profundidade e o centro em z. */
export const FACTORY_TEETH = { base: 3.21, h: 0.72, n: 4, halfZ: 1.9, z: -0.75, lean: 0.22 } as const;

/** Altura do telhado da fábrica em x (no plano inclinado do dente de serra). */
export function factoryRoofAt(x: number): number {
  const F = FACTORY_BAY;
  const w = (F.x1 - F.x0) / FACTORY_TEETH.n;
  const k = Math.min(FACTORY_TEETH.n - 1, Math.max(0, Math.floor((x - F.x0) / w)));
  const ridge = w - FACTORY_TEETH.lean;
  const u = x - (F.x0 + k * w);
  const f = u <= ridge ? u / ridge : (w - u) / FACTORY_TEETH.lean;
  return FACTORY_TEETH.base + FACTORY_TEETH.h * Math.min(1, Math.max(0, f));
}

/** Laje da fábrica: meia largura e altura do topo (o veículo que sai anda sobre ela, `GameRuntime.vehicleGround`). */
export const FACTORY_SLAB_HALF = 2.95;
export const FACTORY_SLAB_TOP = 0.165;

const FAC_WALL = '#33363a';
const FAC_PILLAR = '#55585b';
const FAC_INSIDE = '#5c5a55';
const FAC_ROOF = '#55606d';
const FAC_ROOF_FACE = '#8494a5';
const FAC_FRAME = '#b08a2c';

function buildFactory(): Omit<BuildingModel, 'detail'> {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const F = FACTORY_BAY;
  const T = FACTORY_TEETH;
  const H = F.top - 0.16;
  const D = F.depth;
  const cz = F.cz;
  const backZ = cz - D;
  const dl = F.doorX - F.doorW / 2;
  const dr = F.doorX + F.doorW / 2;
  const doorTop = 0.16 + F.doorH;
  // laje com a borda chanfrada (o terreno inteiro: o bloco no fundo e o pátio diante do portão)
  b.box(5.9, 0.12, 5.9, '#6f6c66', [0, 0.06, 0]);
  b.box(5.78, 0.05, 5.78, '#8a867e', [0, 0.14, 0]);
  // bloco com o vão do portão: parede esquerda, escritório à direita, fundo e a parte acima do portão
  b.box(dl - F.x0, H, 2 * D, FAC_WALL, [(F.x0 + dl) / 2, 0.16 + H / 2, cz]);
  b.box(F.x1 - dr, H, 2 * D, FAC_WALL, [(dr + F.x1) / 2, 0.16 + H / 2, cz]);
  b.box(F.doorW, H, 0.2, FAC_WALL, [F.doorX, 0.16 + H / 2, backZ + 0.1]);
  b.box(F.doorW, F.top - doorTop, 2 * D, FAC_WALL, [F.doorX, (doorTop + F.top) / 2, cz]);
  // interior: paredes e teto claros, piso de concreto com faixas, luzes e a treliça do lado esquerdo
  const inD = 2 * D - 0.2;
  const inZ = cz + 0.1;
  for (const s of [-1, 1]) b.box(0.02, F.doorH, inD, FAC_INSIDE, [F.doorX + s * (F.doorW / 2 - 0.011), 0.16 + F.doorH / 2, inZ]);
  b.box(F.doorW, F.doorH, 0.02, '#46443f', [F.doorX, 0.16 + F.doorH / 2, backZ + 0.21]);
  b.box(F.doorW, 0.02, inD, '#4c4a45', [F.doorX, doorTop - 0.011, inZ]);
  b.box(F.doorW - 0.04, 0.012, inD, '#7d7a73', [F.doorX, 0.166, inZ]);
  for (let z = backZ + 0.45; z <= F.front - 0.2; z += 0.65) b.box(F.doorW - 0.04, 0.014, 0.025, '#5f5c56', [F.doorX, 0.168, z]);
  for (const z of [cz - 1.1, cz + 0.6]) g.box(0.6, 0.03, 0.08, '#ffffff', [F.doorX, doorTop - 0.04, z]);
  for (const x of [dl + 0.09, dl + 0.24]) b.box(0.035, F.doorH - 0.1, 0.035, C.metalDark, [x, 0.16 + (F.doorH - 0.1) / 2, F.front - 0.4]);
  for (let y = 0.35; y < doorTop - 0.2; y += 0.32) strut(b, [dl + 0.09, y, F.front - 0.4], [dl + 0.24, y + 0.32, F.front - 0.4], 0.012, C.metalDark);
  // portão de enrolar: tambor sob a marquise (a folha é a parte animada `shutter`)
  b.cyl(0.11, 0.11, F.doorW + 0.04, C.metalDark, [F.doorX, doorTop + 0.07, F.front - 0.1], [0, 0, Math.PI / 2], 10);
  // marquise escura sobre o portão
  b.box(F.doorW + 0.5, 0.11, 0.5, '#2b2e32', [F.doorX, doorTop + 0.06, F.front + 0.23]);
  b.box(F.doorW + 0.5, 0.05, 0.03, '#1f2124', [F.doorX, doorTop - 0.01, F.front + 0.47]);
  // pórtico amarelo: duas colunas com placa de base e a viga em cima, na frente da faixa
  for (const x of [dl - 0.1, dr + 0.1]) {
    b.box(0.13, F.top - 0.16, 0.13, FAC_FRAME, [x, 0.16 + (F.top - 0.16) / 2, F.front + 0.12]);
    b.box(0.24, 0.03, 0.24, FAC_FRAME, [x, 0.175, F.front + 0.12]);
  }
  b.box(dr - dl + 0.5, 0.15, 0.14, FAC_FRAME, [F.doorX - 0.05, F.top - 0.08, F.front + 0.12]);
  // faixa da nação no alto das paredes (frente e lados), interrompida pelas pilastras
  const bandY = F.top - 0.23;
  a.box(F.x1 - F.x0, 0.13, 0.02, '#ffffff', [(F.x0 + F.x1) / 2, bandY, F.front + 0.011]);
  for (const x of [F.x0 - 0.011, F.x1 + 0.011]) a.box(0.02, 0.13, 2 * D, '#ffffff', [x, bandY, cz]);
  // pilastras com capitel (frente: cantos, entre o escritório e as janelas; lados: a cada trecho)
  const pillar = (x: number, z: number, ax: 'x' | 'z') => {
    const [w, d] = ax === 'z' ? [0.14, 0.1] : [0.1, 0.14];
    b.box(w, F.top - 0.12, d, FAC_PILLAR, [x, 0.16 + (F.top - 0.12) / 2, z]);
    b.box(w + 0.04, 0.06, d + 0.04, FAC_PILLAR, [x, F.top + 0.03, z]);
    b.box(w + 0.03, 0.08, d + 0.03, '#3a3d40', [x, 0.2, z]);
  };
  for (const x of [F.x0 + 0.05, (F.x0 + dl) / 2 - 0.12, 0.99, 2.2, F.x1 - 0.05]) pillar(x, F.front + 0.04, 'z');
  const sideZ = [0, 1, 2, 3, 4].map((k) => backZ + 0.05 + (k * (2 * D - 0.1)) / 4);
  for (const z of sideZ) {
    pillar(F.x0 - 0.04, z, 'x');
    pillar(F.x1 + 0.04, z, 'x');
  }
  // platibanda
  b.box(F.x1 - F.x0 + 0.06, 0.08, 2 * D + 0.06, '#2c2f33', [(F.x0 + F.x1) / 2, F.top - 0.02, cz]);
  // escritório: janelas grandes de vidro azul com moldura, as estreitas do canto e a porta de pessoal
  const win = (x: number, y: number, w: number, h: number) => {
    b.box(w + 0.07, h + 0.07, 0.03, '#25282b', [x, y, F.front + 0.012]);
    g.box(w, h, 0.02, '#ffffff', [x, y, F.front + 0.02]);
    b.box(0.015, h, 0.025, '#25282b', [x, y, F.front + 0.03]);
    b.box(w, 0.015, 0.025, '#25282b', [x, y, F.front + 0.03]);
    b.box(w + 0.12, 0.035, 0.07, '#3a3d40', [x, y - h / 2 - 0.05, F.front + 0.04]);
  };
  for (const x of [0.62, 1.28, 1.86]) win(x, 1.72, 0.36, 0.4);
  for (const x of [1.28, 1.86]) win(x, 0.98, 0.36, 0.4);
  for (const y of [1.72, 0.98]) win(2.4, y, 0.11, 0.4);
  // janela alta no trecho de parede à esquerda do portão
  win((F.x0 + dl) / 2 + 0.2, 1.9, 0.36, 0.5);
  b.box(0.3, 0.68, 0.03, '#1f2226', [0.62, 0.5, F.front + 0.012]);
  b.box(0.24, 0.62, 0.02, '#2a2e33', [0.62, 0.48, F.front + 0.022]);
  g.box(0.08, 0.08, 0.02, '#ffffff', [0.64, 0.66, F.front + 0.03]);
  b.box(0.03, 0.03, 0.03, C.steel, [0.54, 0.48, F.front + 0.04]);
  // luminárias de parede dos dois lados do portão
  for (const x of [dl - 0.28, dr + 0.26]) {
    b.box(0.1, 0.07, 0.06, '#2b2e32', [x, doorTop + 0.02, F.front + 0.04]);
    g.box(0.08, 0.04, 0.02, '#ffffff', [x, doorTop + 0.02, F.front + 0.075]);
  }
  // telhado: dentes de serra grandes (sobem da esquerda, face reta à direita) com respiros redondos
  const tw = (F.x1 - F.x0) / T.n;
  const ridge = tw - T.lean;
  const ang = Math.atan2(T.h, ridge);
  const lean = Math.atan2(T.lean, T.h);
  for (let k = 0; k < T.n; k++) {
    const cx = F.x0 + tw * (k + 0.5);
    b.side(
      [
        [-tw / 2, 0],
        [tw / 2, 0],
        [tw / 2 - T.lean, T.h],
      ],
      2 * T.halfZ,
      FAC_ROOF,
      [cx, T.base, T.z],
    );
    // face íngreme do dente (clara, pega o sol) e a cumeeira
    b.box(0.02, Math.hypot(T.h, T.lean) - 0.05, 2 * T.halfZ - 0.04, FAC_ROOF_FACE, [cx + tw / 2 - T.lean / 2 + 0.012, T.base + T.h / 2, T.z], [0, 0, lean]);
    b.box(0.06, 0.04, 2 * T.halfZ + 0.02, '#3a414a', [cx + tw / 2 - T.lean, T.base + T.h, T.z]);
    for (const dz of [0.95, -0.95]) {
      const f = 0.4;
      const x = cx - tw / 2 + ridge * f;
      const y = T.base + T.h * f;
      // respiro redondo deitado no plano do dente (eixo na normal do telhado)
      b.cyl(0.15, 0.16, 0.08, '#202326', [x - Math.sin(ang) * 0.03, y + Math.cos(ang) * 0.03, T.z + dz], [0, 0, ang], 12);
      b.cyl(0.12, 0.12, 0.02, '#3a3f45', [x - Math.sin(ang) * 0.08, y + Math.cos(ang) * 0.08, T.z + dz], [0, 0, ang], 12);
    }
  }
  // fundo do telhado: faixa plana atrás dos dentes, com o equipamento e o respiro fino
  const strip = T.z - T.halfZ - backZ;
  const eqZ = backZ + strip / 2;
  b.box(F.x1 - F.x0, 0.04, strip, '#2c2f33', [(F.x0 + F.x1) / 2, T.base + 0.02, eqZ]);
  b.cyl(0.04, 0.04, 1.0, C.steel, [0.45, T.base + 0.5, eqZ], undefined, 8);
  b.box(0.45, 0.16, 0.14, '#2a2d30', [0.95, T.base + 0.1, eqZ]);
  b.box(0.14, 0.24, 0.14, '#2a2d30', [0.8, T.base + 0.14, eqZ]);
  strut(b, [0.75, T.base + 0.3, eqZ], [1.15, T.base + 0.3, eqZ], 0.025, C.metalDark, true);
  // chaminé/tanque de canto com faixa da nação
  const ch: [number, number] = [2.25, backZ + 0.5];
  b.cyl(0.25, 0.25, 1.3, '#3b3f44', [ch[0], T.base + 0.65, ch[1]], undefined, 14);
  a.cyl(0.255, 0.255, 0.2, '#ffffff', [ch[0], T.base + 1.05, ch[1]], undefined, 14);
  b.cyl(0.2, 0.25, 0.08, '#2a2d30', [ch[0], T.base + 1.34, ch[1]], undefined, 14);
  // lateral direita: tubulação, quadros e caixas de máquinas presos à parede
  const sx = F.x1 + 0.1;
  for (const [z, r] of [
    [-2.4, 0.05],
    [-1.9, 0.035],
    [-0.95, 0.05],
    [-0.4, 0.035],
    [0.6, 0.045],
  ] as const)
    b.cyl(r, r, F.top - 0.3, '#3f4347', [sx + 0.04, 0.16 + (F.top - 0.3) / 2, z], undefined, 8);
  for (const y of [0.75, 1.55, 2.25]) b.cyl(0.03, 0.03, 2 * D - 0.3, '#4b4f54', [sx + 0.1, y, cz], [Math.PI / 2, 0, 0], 6);
  for (const [z, w, y] of [
    [-1.45, 0.5, 1.1],
    [0.1, 0.4, 1.8],
    [-2.1, 0.3, 0.45],
  ] as const) b.box(0.12, 0.34, w, '#2f3236', [sx, y, z]);
  for (const z of [-1.2, 0.95]) {
    b.box(0.03, 0.03, 0.5, C.metalDark, [sx + 0.16, 1.2, z]);
    b.box(0.03, 0.7, 0.03, C.metalDark, [sx + 0.16, 0.9, z - 0.25]);
    b.box(0.03, 0.7, 0.03, C.metalDark, [sx + 0.16, 0.9, z + 0.25]);
  }
  // lateral esquerda: janelas altas entre as pilastras; e a calha
  for (let k = 0; k < 4; k++) {
    const z = (sideZ[k]! + sideZ[k + 1]!) / 2;
    b.box(0.02, 0.36, 0.55, '#25282b', [F.x0 - 0.012, 1.85, z]);
    g.box(0.02, 0.3, 0.5, '#ffffff', [F.x0 - 0.02, 1.85, z]);
  }
  downpipe(b, F.x0 + 0.15, backZ - 0.04, F.top);
  factoryDetail(b, g);
  return {
    base: l.build(),
    moving: null,
    shutter: factoryShutter(),
    height: T.base + T.h + 0.1,
    smoke: [[ch[0], T.base + 1.4, ch[1]]],
  };
}

/** Folha do portão de enrolar (de cima para baixo a partir do pivô, que fica no tambor). */
function factoryShutter(): NonNullable<BuildingModel['shutter']> {
  const F = FACTORY_BAY;
  const l = layers();
  const h = F.doorH;
  l.body.box(F.doorW - 0.02, h, 0.03, '#6b7076', [0, -h / 2, 0]);
  for (let y = 0.1; y < h; y += 0.14) l.body.box(F.doorW - 0.02, 0.02, 0.045, '#5a5f65', [0, -y, 0]);
  l.body.box(F.doorW - 0.02, 0.06, 0.05, '#3c4046', [0, -h + 0.03, 0]);
  return { layers: l.build(), pivot: [F.doorX, 0.16 + h, F.front - 0.06], height: h };
}

// ------------------------------------------------------------------ economia

function buildFarm(): Omit<BuildingModel, 'detail'> {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(3.9, 0.06, 3.9, '#6f7f3e', [0, 0.03, 0]);
  // casa com telhado vermelho
  b.box(1.5, 0.9, 1.2, C.concreteLight, [-0.8, 0.5, 0.8]);
  b.gable(1.6, 1.35, 0.6, C.roofRed, [-0.8, 0.95, 0.8]);
  b.box(0.3, 0.55, 0.04, C.woodDark, [-0.8, 0.33, 1.42]);
  g.box(0.26, 0.24, 0.04, '#ffffff', [-1.25, 0.6, 1.42]);
  g.box(0.26, 0.24, 0.04, '#ffffff', [-0.35, 0.6, 1.42]);
  // celeiro e silo
  b.box(1.2, 1.0, 1.0, C.brick, [0.9, 0.55, -0.9]);
  b.gable(1.3, 1.15, 0.5, C.roof, [0.9, 1.05, -0.9], Math.PI / 2);
  b.cyl(0.4, 0.4, 1.8, C.concreteLight, [1.35, 0.95, 0.75], undefined, 12);
  b.sphere(0.4, C.metal, [1.35, 1.85, 0.75], [1, 0.6, 1], 12);
  // trator
  tractor(b, g, 0.0, 0.06, -0.2);
  // cerca
  for (let i = 0; i < 8; i++) b.box(0.05, 0.3, 0.05, C.wood, [-1.85 + i * 0.5, 0.18, -1.85]);
  b.box(3.6, 0.04, 0.03, C.wood, [-0.1, 0.27, -1.85]);
  a.box(0.4, 0.25, 0.02, '#ffffff', [0.9, 0.8, -0.39]);
  return { base: l.build(), moving: null, height: 2.2 };
}



function buildOilWell(): Omit<BuildingModel, 'detail'> {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(3.9, 0.06, 3.9, '#5a554c', [0, 0.03, 0]);
  b.box(3.6, 0.012, 3.6, '#7a7468', [0, 0.066, 0]); // locação de cascalho compactado
  // cavalo-mecânico real ao longo de x, cabeça de cavalo sobre a cabeça de poço (x ≈ 0,95)
  const rig = pumpjack({ b }, [0, 0, 0.3]);
  // porão de concreto em volta da cabeça de poço e a mancha de óleo
  b.box(0.56, 0.05, 0.56, C.concrete, [0.95, 0.07, 0.3]);
  b.box(0.42, 0.012, 0.42, '#2b2d30', [0.95, 0.1, 0.3]);
  b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.006, 7), '#17191b', { pos: [0.98, 0.075, 0.62], scale: [1.2, 1, 0.8] });
  // linha de produção (tubo branco em suportes) da cabeça de poço até o manifold
  const pipeY = 0.42;
  b.cyl(0.035, 0.035, 1.3, '#d8d9d4', [0.95, pipeY, -0.4], [Math.PI / 2, 0, 0], 8);
  for (const z of [-0.35, -0.85]) {
    b.box(0.05, pipeY, 0.05, '#c9372c', [0.95, pipeY / 2 + 0.03, z]);
    b.box(0.14, 0.03, 0.05, '#e6e6e0', [0.95, pipeY - 0.04, z]);
  }
  // manifold sobre skid: tubos, válvulas com volante e a placa do poço com a cor da nação
  b.box(0.7, 0.06, 0.45, '#2b2d30', [1.1, 0.1, -1.1]);
  b.cyl(0.045, 0.045, 0.6, '#d8d9d4', [1.1, 0.32, -1.05], [0, 0, Math.PI / 2], 6);
  for (const x of [0.88, 1.1, 1.32]) {
    b.cyl(0.04, 0.04, 0.2, '#d8d9d4', [x, 0.22, -1.05], undefined, 6);
    b.box(0.08, 0.08, 0.08, C.red, [x, 0.32, -1.05]);
    b.cyl(0.006, 0.006, 0.1, C.metalDark, [x, 0.4, -1.05], undefined, 4);
    b.cyl(0.05, 0.05, 0.012, C.red, [x, 0.45, -1.05], undefined, 6);
  }
  b.cyl(0.012, 0.012, 0.5, C.steel, [1.48, 0.3, -1.3], undefined, 4);
  a.box(0.26, 0.16, 0.012, '#ffffff', [1.48, 0.52, -1.29]);
  // tanque de produto químico, ao lado do poço
  b.box(0.2, 0.22, 0.2, '#e8e8e2', [0.55, 0.18, -0.55]);
  // poste da rede com o transformador e o cabo até o painel do motor (com cobertura e eletroduto)
  b.cyl(0.03, 0.04, 1.7, '#7a5a3a', [-1.75, 0.92, -1.25], undefined, 6);
  b.box(0.36, 0.03, 0.03, '#7a5a3a', [-1.75, 1.66, -1.25]);
  b.cyl(0.07, 0.07, 0.18, '#8d939a', [-1.68, 1.35, -1.25], undefined, 6);
  strut(b, [-1.7, 1.3, -1.22], [-1.6, 0.55, -0.48], 0.006, '#26282b', true);
  b.box(0.3, 0.42, 0.14, '#9aa0a6', [-1.6, 0.27, -0.45]);
  b.box(0.38, 0.03, 0.26, '#6c7177', [-1.6, 0.55, -0.42]);
  b.box(0.04, 0.3, 0.04, C.metalDark, [-1.45, 0.42, -0.3]);
  b.box(0.04, 0.03, 0.75, '#2b2d30', [-1.6, 0.08, -0.05]);
  // biruta (sinaliza o vento por causa do gás)
  b.cyl(0.012, 0.012, 1.2, C.steel, [1.8, 0.66, -0.6], undefined, 4);
  for (let k = 0; k < 2; k++) b.cyl(0.05 - k * 0.01, 0.06 - k * 0.01, 0.1, k % 2 ? '#f2f2ee' : '#e86a1c', [1.8 - 0.06 - k * 0.1, 1.2 - k * 0.03, -0.6], [0, 0, Math.PI / 2 - 0.25], 6);
  const beam = { layers: rig.beam, pivot: rig.pivot, kind: 'pump' as const };
  return { base: l.build(), moving: beam, pump: { crank: rig.crank, pitman: rig.pitman, rod: rig.rod, crankPivot: rig.crankPivot, rodPivot: rig.rodPivot }, height: 2.3 };
}

function buildTower(): Omit<BuildingModel, 'detail'> {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(1.8, 0.14, 1.8, C.concreteDark, [0, 0.07, 0]);
  const h = 3.0;
  // pernas inclinadas (mais abertas no chão) sobre sapatas de concreto
  const leg = (y: number): number => 0.57 - (0.11 * (y - 0.14)) / (h - 0.14);
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  for (const [sx, sz] of corners) {
    b.box(0.22, 0.12, 0.22, C.concrete, [sx * 0.57, 0.2, sz * 0.57]);
    strut(b, [sx * 0.57, 0.26, sz * 0.57], [sx * 0.46, h, sz * 0.46], 0.095, C.woodDark);
  }
  // travessas horizontais e contraventamento em X de perna a perna nas quatro faces
  const lv = [0.3, 1.2, 2.1, h - 0.05];
  for (let i = 0; i < lv.length; i++) {
    const y = lv[i]!;
    const w = leg(y);
    for (let k = 0; k < 4; k++) {
      const [ax, az] = corners[k]!;
      const [bx, bz] = corners[(k + 1) % 4]!;
      strut(b, [ax * w, y, az * w], [bx * w, y, bz * w], 0.045, C.wood);
      if (i < lv.length - 1) {
        const y2 = lv[i + 1]!;
        const w2 = leg(y2);
        strut(b, [ax * w, y, az * w], [bx * w2, y2, bz * w2], 0.035, C.wood);
        strut(b, [bx * w, y, bz * w], [ax * w2, y2, az * w2], 0.035, C.wood);
      }
    }
  }
  // escada de mão na face da frente até o alçapão da plataforma
  for (const dx of [-0.13, 0.13]) strut(b, [0.2 + dx, 0.14, 0.82], [0.2 + dx, h + 0.05, 0.42], 0.022, C.steel);
  for (let k = 1; k < 13; k++) {
    const f = k / 13;
    b.box(0.26, 0.018, 0.018, C.steel, [0.2, 0.14 + f * (h - 0.09), 0.82 - f * 0.4]);
  }
  // plataforma de tábuas com mãos-francesas, passarela e guarda-corpo
  b.box(1.42, 0.08, 1.42, C.woodDark, [0, h + 0.04, 0]);
  for (let k = 0; k < 7; k++) b.box(1.4, 0.006, 0.012, '#4a3626', [0, h + 0.083, -0.6 + k * 0.2]);
  for (const [sx, sz] of corners) {
    strut(b, [sx * leg(h - 0.5), h - 0.5, sz * leg(h - 0.5)], [sx * 0.66, h, sz * 0.46], 0.03, C.woodDark);
    strut(b, [sx * leg(h - 0.5), h - 0.5, sz * leg(h - 0.5)], [sx * 0.46, h, sz * 0.66], 0.03, C.woodDark);
  }
  for (const [sx, sz] of corners) b.box(0.04, 0.32, 0.04, C.woodDark, [sx * 0.68, h + 0.24, sz * 0.68]);
  for (const y of [h + 0.22, h + 0.39]) {
    for (const s of [-1, 1]) {
      b.box(1.38, 0.025, 0.025, C.wood, [0, y, s * 0.68]);
      if (s === 1) continue;
      b.box(0.025, 0.025, 1.38, C.wood, [0.68, y, 0]);
      b.box(0.025, 0.025, 1.38, C.wood, [-0.68, y, 0]);
    }
  }
  // cabine: parede baixa de tábuas, faixa de janelas com montantes e a verga
  b.box(1.1, 0.34, 1.1, C.wood, [0, h + 0.25, 0]);
  for (let k = 0; k < 3; k++) {
    const y = h + 0.14 + k * 0.1;
    b.box(1.112, 0.008, 1.112, '#6f5236', [0, y, 0]);
  }
  g.box(1.04, 0.3, 1.04, '#ffffff', [0, h + 0.57, 0]);
  for (const [sx, sz] of corners) b.box(0.07, 0.62, 0.07, C.woodDark, [sx * 0.52, h + 0.45, sz * 0.52]);
  for (const s of [-1, 1])
    for (const k of [-0.18, 0.18]) {
      b.box(0.03, 0.3, 0.03, C.woodDark, [k, h + 0.57, s * 0.525]);
      b.box(0.03, 0.3, 0.03, C.woodDark, [s * 0.525, h + 0.57, k]);
    }
  b.box(1.12, 0.06, 1.12, C.woodDark, [0, h + 0.75, 0]);
  // telhado de quatro águas com beiral e a faixa da nação na testeira
  const roof = new THREE.CylinderGeometry(0.03, 1.04, 0.42, 4);
  roof.deleteAttribute('normal');
  b.add(roof, C.roof, { pos: [0, h + 0.99, 0], rot: [0, Math.PI / 4, 0] });
  b.box(1.48, 0.06, 1.48, C.woodDark, [0, h + 0.8, 0]);
  for (const s of [-1, 1]) {
    a.box(1.5, 0.08, 0.014, '#ffffff', [0, h + 0.8, s * 0.746]);
    a.box(0.014, 0.08, 1.5, '#ffffff', [s * 0.746, h + 0.8, 0]);
  }
  // holofote com forquilha no canto, metralhadora no pino da janela da frente, antena e bandeira no topo
  b.box(0.04, 0.12, 0.04, C.metalDark, [0.6, h + 0.5, 0.6]);
  b.cyl(0.09, 0.12, 0.16, C.metalDark, [0.6, h + 0.6, 0.6], [0.6, 0, -0.6], 8);
  b.cyl(0.085, 0.085, 0.01, '#f2e6a0', [0.65, h + 0.65, 0.65], [0.6, 0, -0.6], 8);
  b.box(0.03, 0.1, 0.03, C.metalDark, [-0.25, h + 0.47, 0.58]);
  b.box(0.06, 0.06, 0.3, '#2b2e31', [-0.25, h + 0.55, 0.66]);
  b.box(0.012, 0.012, 0.2, '#2b2e31', [-0.25, h + 0.56, 0.9]);
  b.cyl(0.006, 0.006, 0.5, C.steel, [-0.42, h + 1.05, -0.42], undefined, 4);
  b.cyl(0.008, 0.008, 0.45, C.steel, [0, h + 1.38, 0], undefined, 4);
  a.box(0.2, 0.12, 0.008, '#ffffff', [0.1, h + 1.52, 0]);
  return { base: l.build(), moving: null, height: h + 1.3 };
}

// ------------------------------------------------------------------ população e armazenamento


function buildHouse(): Omit<BuildingModel, 'detail'> {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(1.8, 0.06, 1.8, '#7c8a52', [0, 0.03, 0]);
  b.box(1.15, 0.75, 0.95, C.concreteLight, [0, 0.43, 0]);
  b.gable(1.3, 1.1, 0.5, C.roofRed, [0, 0.8, 0]);
  b.box(0.24, 0.45, 0.04, C.woodDark, [0.2, 0.28, 0.49]);
  g.box(0.22, 0.2, 0.04, '#ffffff', [-0.28, 0.5, 0.49]);
  g.box(0.04, 0.2, 0.22, '#ffffff', [0.59, 0.5, 0]);
  b.box(0.12, 0.35, 0.12, C.brick, [0.35, 1.15, -0.2]); // chaminé
  b.box(0.32, 0.05, 0.14, C.concreteDark, [0.2, 0.08, 0.55]); // degrau
  b.box(0.3, 0.03, 0.06, C.concreteLight, [0.2, 0.52, 0.49]); // verga da porta
  downpipe(b, 0.56, 0.46, 0.8);
  a.box(0.3, 0.06, 0.02, '#ffffff', [0.2, 0.55, 0.5]);
  houseDetail(b, g);
  return { base: l.build(), moving: null, height: 1.4 };
}

function buildResidential(): Omit<BuildingModel, 'detail'> {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  slab(b, 4);
  // bloco de quatro pavimentos
  b.box(2.6, 2.6, 1.7, C.concrete, [0, 1.46, -0.3]);
  b.box(2.7, 0.1, 1.8, C.concreteDark, [0, 2.8, -0.3]);
  for (let floor = 0; floor < 4; floor++) {
    const y = 0.5 + floor * 0.6;
    windows(b, g, 'z', 0.56, -1.0, 1.0, y, 5, 0.26, 0.28);
    windows(b, g, 'x', 1.31, -0.9, 0.3, y, 2, 0.26, 0.28);
    b.box(2.62, 0.05, 0.12, C.concreteDark, [0, y - 0.24, 0.6]); // sacadas
  }
  b.box(0.5, 0.3, 0.4, C.metal, [0.8, 3.0, -0.6]); // caixa d'água
  rooftopUnit(b, -0.6, 2.85, -0.7);
  downpipe(b, 1.28, 0.58, 2.8);
  downpipe(b, -1.28, 0.58, 2.8);
  for (const [x, y] of [[-0.75, 0.75], [0.5, 1.35], [-0.25, 1.95]] as const) b.box(0.18, 0.12, 0.1, C.steel, [x, y, 0.64]);
  b.box(1.4, 0.06, 0.6, '#6f7f3e', [-0.4, 0.2, 1.3]); // jardim
  a.box(2.62, 0.1, 0.02, '#ffffff', [0, 2.7, 0.56]);
  return { base: l.build(), moving: null, height: 3.2 };
}

/**
 * Armazém de recursos (2×2), depósito logístico em low poly. O volume do galpão é o mesmo de antes (os módulos de
 * melhoria se encaixam nele):
 * - galpão com base de concreto e chapa ondulada em cima, faixa de janelas alta, claraboias e lanternim no telhado;
 * - doca elevada com três portões de enrolar, para-choques, niveladores, escada e luminárias;
 * - escritório no canto da fachada (janelas e porta);
 * - pátio com o estoque à vista: toras, blocos de pedra, barras de ferro, tambores de petróleo, caixas em paletes,
 *   contêineres na cor da nação e uma empilhadeira.
 */
function buildWarehouse(): Omit<BuildingModel, 'detail'> {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  slab(b, 4);
  b.box(3.7, 0.012, 1.0, '#6d6a63', [0, 0.166, 1.45]);
  // --- galpão: base de concreto e chapa ondulada
  const [W, D, cz] = [3.3, 2.4, -0.3];
  const front = cz + D / 2;
  b.box(W, 0.38, D, C.concreteDark, [0, 0.35, cz]);
  b.box(W - 0.02, 0.95, D - 0.02, '#8d9296', [0, 1.0, cz]);
  for (let x = -W / 2 + 0.08; x <= W / 2 - 0.05; x += 0.15) b.box(0.03, 0.93, 0.02, '#787d82', [x, 1.0, cz - D / 2 - 0.005]);
  for (let z = cz - D / 2 + 0.08; z <= front - 0.05; z += 0.15) for (const s of [-1, 1]) b.box(0.02, 0.93, 0.03, '#787d82', [s * (W / 2 + 0.005), 1.0, z]);
  // faixa de janelas alta nas laterais
  for (const s of [-1, 1]) g.box(0.02, 0.14, D - 0.4, '#ffffff', [s * (W / 2 + 0.012), 1.32, cz]);
  b.gable(W + 0.1, D + 0.1, 0.45, C.roof, [0, 1.47, cz]);
  // lanternim (respiro na cumeeira) e claraboias nas águas
  b.box(W * 0.7, 0.1, 0.2, '#5c6166', [0, 1.95, cz]);
  b.gable(W * 0.7, 0.3, 0.08, C.roof, [0, 2.0, cz]);
  for (const x of [-1.05, 0, 1.05]) for (const s of [-1, 1]) g.box(0.5, 0.02, 0.32, '#ffffff', [x, 1.7, cz + s * 0.55], [s * -0.35, 0, 0]);
  // --- fachada: três portões de enrolar com moldura, escritório no canto e faixa da nação
  for (const x of [-1.05, 0, 1.05]) {
    b.box(0.74, 0.78, 0.04, C.metalDark, [x, 0.73, front + 0.01]);
    for (let i = 0; i < 6; i++) b.box(0.72, 0.015, 0.05, C.metal, [x, 0.4 + i * 0.13, front + 0.02]);
    for (const s of [-1, 1]) b.box(0.05, 0.84, 0.06, C.yellow, [x + s * 0.4, 0.73, front + 0.02]);
    b.box(0.86, 0.05, 0.06, C.yellow, [x, 1.15, front + 0.02]);
    b.box(0.1, 0.06, 0.08, '#e8e4c8', [x, 1.25, front + 0.05]);
  }
  a.box(W + 0.02, 0.1, 0.02, '#ffffff', [0, 1.36, front + 0.012]);
  // escritório: janelas no alto à esquerda
  g.box(0.5, 0.14, 0.02, '#ffffff', [-1.4, 1.2, front + 0.012]);
  // --- doca elevada: plataforma, para-choques, niveladores e escada
  b.box(W, 0.28, 0.45, C.concrete, [0, 0.3, front + 0.22]);
  b.box(W, 0.03, 0.05, C.yellow, [0, 0.455, front + 0.43]);
  for (const x of [-1.05, 0, 1.05]) {
    for (const s of [-1, 1]) b.box(0.08, 0.12, 0.05, '#1b1b1b', [x + s * 0.32, 0.3, front + 0.47]);
    b.box(0.5, 0.02, 0.3, '#4b5056', [x, 0.452, front + 0.24]);
  }
  for (let i = 0; i < 3; i++) b.box(0.3, 0.09, 0.12, C.concreteDark, [W / 2 + 0.17, 0.2 + i * 0.09, front + 0.38 - i * 0.1]);
  // calhas e tubos de descida
  for (const s of [-1, 1]) b.cyl(0.025, 0.025, 1.25, C.metalDark, [s * (W / 2 - 0.05), 0.85, front + 0.03], undefined, 6);

  // --- pátio: o estoque à vista
  const yz = 1.55;
  // toras em pirâmide
  for (const [x, y] of [
    [-1.62, 0.27],
    [-1.4, 0.27],
    [-1.18, 0.27],
    [-1.51, 0.46],
    [-1.29, 0.46],
    [-1.4, 0.65],
  ] as const)
    b.cyl(0.1, 0.1, 0.75, C.wood, [x, y, yz], [Math.PI / 2, 0, 0], 8);
  // blocos de pedra
  for (const [x, y] of [
    [-0.82, 0.29],
    [-0.52, 0.29],
    [-0.67, 0.53],
  ] as const)
    b.box(0.27, 0.24, 0.27, C.stone, [x, y, yz]);
  // barras de ferro em palete
  b.box(0.42, 0.06, 0.32, C.wood, [-0.12, 0.2, yz]);
  for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) b.box(0.38, 0.07, 0.08, '#7e858c', [-0.12, 0.27 + k * 0.07, yz - 0.1 + i * 0.1]);
  // caixas em paletes
  for (const [x, z, y] of [
    [0.38, yz - 0.15, 0.32],
    [0.38, yz + 0.15, 0.32],
    [0.38, yz, 0.56],
  ] as const) {
    b.box(0.26, 0.04, 0.26, C.wood, [x, y - 0.13, z]);
    b.box(0.24, 0.22, 0.24, '#a8875a', [x, y, z]);
  }
  // tambores de petróleo
  for (const [x, z] of [
    [0.8, yz - 0.14],
    [0.98, yz - 0.14],
    [0.89, yz + 0.04],
  ] as const)
    b.cyl(0.08, 0.08, 0.26, '#3d4a57', [x, 0.3, z], undefined, 8);
  // contêineres na cor da nação (dois empilhados)
  a.box(0.42, 0.42, 0.95, '#ffffff', [1.62, 0.38, yz - 0.05]);
  b.box(0.42, 0.42, 0.95, '#7b8188', [1.62, 0.8, yz - 0.05]);
  for (const y of [0.38, 0.8]) for (let i = 0; i < 4; i++) b.box(0.44, 0.38, 0.015, '#5d636a', [1.62, y, yz - 0.45 + i * 0.27]);
  // empilhadeira
  const [fx, fz] = [1.05, 0.62 + front - 0.3 + 0.4];
  b.box(0.3, 0.16, 0.4, C.yellow, [fx, 0.3, fz]);
  b.box(0.26, 0.04, 0.24, C.metalDark, [fx, 0.58, fz + 0.05]);
  for (const s of [-1, 1]) b.box(0.025, 0.36, 0.025, C.metalDark, [fx + s * 0.11, 0.4, fz + 0.15]);
  for (const s of [-1, 1]) b.box(0.025, 0.42, 0.025, C.metalDark, [fx + s * 0.08, 0.4, fz - 0.21]);
  for (const s of [-1, 1]) b.box(0.04, 0.02, 0.32, C.metalDark, [fx + s * 0.07, 0.22, fz - 0.37]);
  for (const s of [-1, 1]) for (const dz of [-0.13, 0.13]) b.cyl(0.07, 0.07, 0.05, C.rubber, [fx + s * 0.16, 0.24, fz + dz], [0, 0, Math.PI / 2], 8);
  return { base: l.build(), moving: null, height: 2.05 };
}

function buildSilo(): Omit<BuildingModel, 'detail'> {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(1.8, 0.1, 1.8, C.concreteDark, [0, 0.05, 0]);
  siloBin(b, 0.1, SILO_WALL_TOP);
  siloRoof(b, SILO_WALL_TOP);
  // faixa da nação no alto do costado
  a.cyl(0.572, 0.572, 0.12, '#ffffff', [SILO_X, 1.45, SILO_Z], undefined, 18);
  // porta de acesso e ventilador de aeração ao pé do costado
  const door = 1.6;
  b.box(0.26, 0.4, 0.04, '#7c848b', [SILO_X + Math.cos(door) * 0.565, 0.33, SILO_Z + Math.sin(door) * 0.565], [0, Math.PI / 2 - door, 0]);
  const fan = 5.0;
  const fx = (r: number): V3 => [SILO_X + Math.cos(fan) * r, 0.24, SILO_Z + Math.sin(fan) * r];
  b.box(0.18, 0.18, 0.14, '#8d959c', fx(0.6), [0, Math.PI / 2 - fan, 0]);
  b.cyl(0.1, 0.1, 0.12, '#6c747b', fx(0.72), [0, -fan, -Math.PI / 2], 8);
  b.cyl(0.075, 0.075, 0.125, '#2b2e31', fx(0.72), [0, -fan, -Math.PI / 2], 8);
  // escada marinheiro com gaiola no lado +x
  const lx = SILO_X + 0.6;
  for (let y = 0.25; y < SILO_WALL_TOP; y += 0.12) b.box(0.012, 0.012, 0.16, C.steel, [lx, y, SILO_Z]);
  for (const dz of [-0.08, 0.08]) b.box(0.012, SILO_WALL_TOP - 0.1, 0.012, C.steel, [lx, (SILO_WALL_TOP + 0.1) / 2 + 0.05, SILO_Z + dz]);
  for (let y = 0.8; y < SILO_WALL_TOP + 0.05; y += 0.3)
    b.add(new THREE.TorusGeometry(0.13, 0.008, 3, 10, Math.PI), C.steel, { pos: [lx - 0.02, y, SILO_Z], rot: [Math.PI / 2, 0, -Math.PI / 2] });
  // escada do telhado até o respiro
  strut(b, [SILO_X + 0.56, SILO_WALL_TOP + 0.03, SILO_Z + 0.05], [SILO_X + 0.1, SILO_WALL_TOP + 0.43, SILO_Z + 0.05], 0.01, C.steel, true);
  strut(b, [SILO_X + 0.56, SILO_WALL_TOP + 0.03, SILO_Z - 0.05], [SILO_X + 0.1, SILO_WALL_TOP + 0.43, SILO_Z - 0.05], 0.01, C.steel, true);
  // elevador de canecas: pé com a moega de descarga, torre, cabeça e a calha até o topo do silo
  const [ex, ez] = SILO_LEG;
  b.box(0.26, 0.22, 0.26, '#8d959c', [ex, 0.21, ez]);
  b.box(0.13, 2.3, 0.13, '#a7aeb4', [ex, 1.3, ez]);
  for (let y = 0.6; y < 2.4; y += 0.45) b.box(0.15, 0.03, 0.15, '#7c848b', [ex, y, ez]);
  b.box(0.22, 0.16, 0.2, '#8d959c', [ex, 2.46, ez - 0.02]);
  a.box(0.225, 0.05, 0.205, '#ffffff', [ex, 2.43, ez - 0.02]);
  strut(b, [ex - 0.06, 2.42, ez - 0.06], [SILO_X + 0.05, SILO_WALL_TOP + 0.47, SILO_Z + 0.04], 0.028, '#9ea2a6', true);
  strut(b, [ex - 0.06, 1.3, ez - 0.06], [SILO_X + 0.4, 1.3, SILO_Z + 0.4], 0.015, C.steel);
  strut(b, [ex + 0.06, 1.1, ez + 0.06], [ex + 0.3, 0.1, ez + 0.3], 0.012, C.steel);
  // moega de descarga dos caminhões: grade no piso e a guia de concreto
  b.box(0.42, 0.04, 0.3, C.concrete, [ex - 0.05, 0.11, 0.78]);
  b.box(0.34, 0.012, 0.22, '#2b2e31', [ex - 0.05, 0.135, 0.78]);
  for (let k = 0; k < 4; k++) b.box(0.012, 0.014, 0.22, C.steel, [ex - 0.17 + k * 0.08, 0.142, 0.78]);
  return { base: l.build(), moving: null, height: 2.5 };
}

function buildOilTank(): Omit<BuildingModel, 'detail'> {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(1.8, 0.1, 1.8, C.concreteDark, [0, 0.05, 0]);
  b.box(1.6, 0.01, 1.6, '#8a8478', [0, 0.105, 0]); // piso de brita dentro do dique
  // dique de contenção com a escada de transposição e a caixa de drenagem
  for (const [x, z, w, d] of [
    [0, 0.85, 1.8, 0.1],
    [0, -0.85, 1.8, 0.1],
    [0.85, 0, 0.1, 1.8],
    [-0.85, 0, 0.1, 1.8],
  ] as const)
    b.box(w, 0.25, d, C.concrete, [x, 0.2, z]);
  for (let k = 0; k < 3; k++) b.box(0.18, 0.025, 0.06, C.metalDark, [-0.55, 0.12 + k * 0.1, 0.72 + k * 0.06]);
  b.box(0.16, 0.02, 0.16, '#3a3d40', [0.6, 0.11, 0.6]);
  // base de areia/concreto e o costado com as juntas das chapas (cursos horizontais) e o anel de vento no topo
  b.cyl(0.7, 0.72, 0.06, C.concreteLight, [0, 0.13, 0], undefined, 18);
  b.cyl(0.65, 0.65, 0.96, C.white, [0, 0.64, 0], undefined, 18);
  for (const y of [0.36, 0.56, 0.76, 0.98]) b.add(new THREE.CylinderGeometry(0.654, 0.654, 0.012, 18, 1, true), '#c9ccc9', { pos: [0, y, 0] });
  b.cyl(0.69, 0.69, 0.03, C.metal, [0, 1.1, 0], undefined, 18);
  a.cyl(0.656, 0.656, 0.14, '#ffffff', [0, 0.85, 0], undefined, 18);
  // teto cônico raso com respiros, boca de visita e o bocal de medição
  const roof = new THREE.CylinderGeometry(0.08, 0.66, 0.14, 18);
  roof.deleteAttribute('normal');
  b.add(roof, '#b9bdbf', { pos: [0, 1.19, 0] });
  b.cyl(0.07, 0.07, 0.06, C.metal, [0, 1.28, 0], undefined, 8);
  for (const [x, z] of [
    [0.3, -0.2],
    [-0.25, 0.28],
  ] as const) {
    b.cyl(0.035, 0.035, 0.08, C.metalDark, [x, 1.2, z], undefined, 6);
    b.cyl(0.06, 0.06, 0.03, C.metal, [x, 1.25, z], undefined, 6);
  }
  // tubulação de entrada e saída: bocais no pé do costado, válvulas e a passagem pelo dique até a régua de tubos
  for (const z of [-0.22, 0.02]) {
    b.cyl(0.04, 0.04, 0.28, C.metalDark, [0.78, 0.24, z], [0, 0, Math.PI / 2], 8);
    b.cyl(0.07, 0.07, 0.03, C.red, [0.78, 0.24, z], [0, 0, Math.PI / 2], 8);
    b.box(0.03, 0.08, 0.03, C.red, [0.78, 0.32, z]);
    b.cyl(0.04, 0.04, 0.1, C.metalDark, [0.88, 0.24, z], [0, 0, Math.PI / 2], 8);
  }
  b.box(0.06, 0.16, 0.5, '#6f6c66', [0.88, 0.18, -0.1]);
  oilTankDetail(b);
  return { base: l.build(), moving: null, height: 1.3 };
}

/** Arco semicilíndrico achatado ao longo de z (cobertura de hangar). */
function arcRoof(radius: number, length: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(radius, radius, length, 12, 1, false, -Math.PI / 2, Math.PI);
  g.rotateX(-Math.PI / 2);
  g.scale(1, 0.55, 1);
  return g;
}
