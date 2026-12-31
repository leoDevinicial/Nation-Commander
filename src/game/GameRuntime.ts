import type { OpeningView, SceneShot } from '../../shared/skirmish/opening.ts';
import { buildingName, isGreatWarMatch, unitName } from '../ui/epoch/arsenal.ts';
import { APC_BURST, BAR_FIRE, DEPTH_CHARGE, MG_BURST, SHOT_SPEED, TORPEDO_SECONDS } from '../../shared/sim/ballistics.ts';
import { keepSame } from './keepSame';
import { lotStrideOf } from './render/ZoneLayers.ts';
import * as THREE from 'three';
import type { GameSpeed, MatchStartInfo, ServerMessage } from '../../shared/protocol.ts';
import type { Command, SandboxToggle } from '../../shared/sim/commands.ts';
import { BUILDINGS, sizeOf, sizeIn, CITIZEN, CITY, REPAIR, MILITARY_RESEARCH, MILITARY_RESEARCH_IDS, RECRUIT, RESOURCE_TYPES, OFFSHORE, ROAD, HIGHWAY, TUNNEL_TERRAIN, SERVICES, TICK_RATE, UNITS, emptyStockpile, type BuildingType, type MilitaryResearchId, type Terrain, type UnitType, buildingCost, type Cost, type Stockpile } from '../../shared/sim/config.ts';
import { waterField } from './render/water/WaterField.ts';
import { FoamField } from './render/water/FoamField.ts';
import { DepthCharges } from './render/water/DepthCharges.ts';
import { WaterFx } from './render/water/WaterFx.ts';
import { WaterDebug } from './render/water/WaterDebug.ts';
import { THREAT, ThreatTracker } from './audio/threat.ts';
import { MOD_IDS, MODS, checkModernize, pickRefitFacility, type FacilityInfo, type ModId, type ModernizeCheck } from '../../shared/sim/modernization.ts';
import { anchorForCursor, placementError } from '../../shared/sim/placement.ts';
import type { BuildingSnapshot, Snapshot, UnitSnapshot } from '../../shared/sim/snapshot.ts';
import { archEffectiveStyle, isArchType, type ArchStyle } from '../../shared/sim/architecture.ts';
import { citySeat } from '../../shared/sim/cities.ts';
import type { Cell, MapData, SimEvent } from '../../shared/sim/types.ts';
import type { GameClient } from '../net/GameClient.ts';
import { useHudStore, type PointerMode, type SelectedBuildingInfo } from '../state/useHudStore.ts';
import { perfProbe } from '../lib/perfProbe.ts';
import { gfxEvents } from '../lib/clientDiag.ts';
import { buildingWarmers, layerMeshes, powerAreaMaterial, BuildingVisual, PlacementGhost } from './render/BuildingVisuals.ts';
import { releaseThumbnails, renderThumbnails, unitIcon } from './render/Thumbnails.ts';
import { CONSOLE_SKIN, UnitPlate, plateWidth } from './render/UnitPlate.ts';
import { epochPlate } from './render/plateDial.ts';
import { healthBarEra } from './render/HealthBar.ts';
import { factionColor } from './render/palette.ts';
import { CameraController, blastShakeAmount, epochShakeAmount } from './render/CameraController.ts';
import { Effects } from './render/Effects.ts';
import { FireLayer, fireLevel, type FireSite } from './render/FireLayer.ts';
import type { FireAnchor } from './render/vfx/fireAnchors.ts';
import { damageBudget, damageKeeper, rngOf, seedOf, C as DAMAGE_COLORS, type Break } from './render/buildingDamage.ts';
import { RubbleField } from './render/vfx/RubbleField.ts';
import { BuildingCollapse, paletteOf } from './render/vfx/Collapse.ts';
import { heatSources } from './render/vfx/heat.ts';
import { airExplosion, buildingExplosion, vehicleExplosion } from './render/vfx/explosions.ts';
import { disposeSharedResources } from './render/palette.ts';
import { RIPPLE, RocketLayer } from './render/RocketLayer.ts';
import { t as tr, useLangStore } from '../i18n/index.ts';
import { TrackMarks } from './render/TrackMarks.ts';
import { Projectiles } from './render/Projectiles.ts';
import { BIOME_TINT, buildTerrain, type TerrainHandle } from './render/TerrainFactory.ts';
import type { VehicleGround } from './render/vehicleMotion.ts';
import type { Dock } from './render/caravanDock.ts';
import { climateUniforms, cloudUniforms, disposeMaterials, epochUniforms, eraUnitBodyMaterial, fogUniforms, setCloudShadows, weatherUniforms, windUniforms } from './render/materials.ts';
import { buildingModel, disposeBuildingModels, type LocalStyle } from './render/models/buildingModels.ts';
import { ModelQueue } from './render/modelQueue.ts';
import { disposeCitizenModel, disposeUnitModels, unitModel, unitModelKey } from './render/models/unitModels.ts';
import { epochArmyOf, setEpochArmies } from './render/models/epochSoldier.ts';
import { setSoldierTheater, WEAPON_PROFILES, type WeaponProfile } from './render/models/soldiers.ts';
import { NuclearBlast } from './render/NuclearBlast.ts';
import { TsunamiWave } from './render/TsunamiWave.ts';
import { tsunamiField } from '../../shared/sim/tsunami.ts';
import { setModelDetail } from './render/models/kit.ts';
import { chooseClaims, claimableCells, claimedBy, gatherRate, sitesByDeposit } from '../../shared/sim/gathering.ts';
import { findDeposits, type DepositIndex } from '../../shared/sim/deposits.ts';
import { decodeTerritory } from '../../shared/sim/territory.ts';
import { buildingEffects, maxLevelOf, planUpgrade, type SpecId, type UpgradePlan, type UpgradeWorld } from '../../shared/sim/upgrades.ts';
import { combineEffects } from '../../shared/strategic/technologies.ts';
import { useNationalStore } from '../state/useNationalStore.ts';
import { atPeaceWith, withoutWar } from '../lib/peace.ts';
import { TREASURY } from '../../shared/strategic/treasury.ts';
import { Terrain as T} from '../../shared/sim/config.ts';
import { MineLayer } from './render/MineLayer.ts';
import { RoadPreview } from './render/RoadPreview.ts';
import { PowerGridLayer } from './render/PowerGridLayer.ts';
import { traditionFor, type DesertTradition } from './render/models/desertStyle.ts';
import { disposeEpochLots, epochStyleOf, type EpochStyle } from './render/models/europeHomes.ts';
import { RoadLayer } from './render/RoadLayer.ts';
import { LotLayer, ZoneOverlay } from './render/ZoneLayers.ts';
import { TowedCrewLayer, setTowedCrewLayer } from './render/towedRig.ts';
import { SeaOilLayer } from './render/SeaOilLayer.ts';
import { SpringLayer } from './render/SpringLayer.ts';
import { ZONING, type ZoneKind } from '../../shared/sim/zoning.ts';
import { FACTORY_BAY, FACTORY_SLAB_HALF, FACTORY_SLAB_TOP } from './render/models/buildingModels.ts';
import { TerritoryLayer } from './render/TerritoryLayer.ts';
import { CraterField } from './render/CraterField.ts';
import { applySkyTheme, createSky, environmentFromSky, EPOCH_SKY, SKY } from './render/Sky.ts';
import { DESERT_SKY } from './render/desertScape.ts';
import { cloudShadowTexture, disposeTextures, grimeTexture, windowTexture } from './render/textures.ts';
import { disposeEquipmentModels, UnitVisual } from './render/UnitVisuals.ts';
import { NestCrews } from './render/NestCrews.ts';
import { FlatWires, WireLayer, wireFacing } from './render/WireLayer.ts';
import { CoastGuns } from './render/CoastGuns.ts';
import { FACES_ROAD, roadFacing } from './render/roadFacing.ts';
import { RocketPads } from './render/RocketPads.ts';
import { SquadBatch } from './render/SquadBatch.ts';
import { InstanceArena, moveIn, replaceWhole } from './render/instanceArena.ts';
import { SolidBatch } from './render/SolidBatch.ts';
import { DrawPool, poolSupported } from './render/drawPool.ts';
import { LightBlock } from './render/lightBlock.ts';
import { updateVisibleWorld } from './render/worldMatrices.ts';
import './render/lightCost.ts';
import { DirectDraw } from './render/directDraw.ts';
import { FrameScene } from './render/FrameScene.ts';
import { newsPhoto } from '../ui/chronicle/photo.ts';
import { legendName } from '../ui/chronicle/headlines.ts';
import { legendOf, useChronicleStore } from '../state/useChronicleStore.ts';
import { PostFx } from './render/PostFx.ts';
import { CitizenLayer } from './render/CitizenLayer.ts';
import { CargoLayer, disposeCargoModels } from './render/CargoLayer.ts';
import { DroneFpv, type FpvTarget } from './render/DroneFpv.ts';
import { BUILDING_SOLID_HEIGHT } from '../../shared/sim/buildingHeights.ts';
import { AmbientLife } from './render/AmbientLife.ts';
import { CityTraffic } from './render/CityTraffic.ts';
import { mountainDepth, reliefHeight } from './render/relief.ts';
import { isPowerHub, POWER, POWER_GEN, POWER_USE } from '../../shared/sim/power.ts';
import { WeatherSystem } from './render/Weather.ts';
import { CLIMATE_LABELS, dayLight, matchClimate } from '../../shared/sim/climate.ts';
import { AirLayer, disposeAirModels, missilePoint } from './render/AirLayer.ts';
import { SnapshotClock, lerpAngle } from './net/interp.ts';
import { DomeLayer } from './render/DomeLayer.ts';
import { AIR, AIRCRAFT, AIRLIFT, CRUISE, FLIGHT_SIGHT, NUCLEAR, launcherRange, missileSpec } from '../../shared/sim/air.ts';
import { ERAS, buildingEra, unitEra, type Era } from '../../shared/sim/eras.ts';
import { SPACE_PAD } from './render/models/projects.ts';
import { PRODUCTION_SOUND, ENGINE_CLASSES, audio, spatialMix, type Clip, type CombatSound, type EngineClass } from './audio/AudioService.ts';
import type { AideShot, AideStage } from './render/aide/AideStage.ts';
import { useOpeningStore } from '../state/useOpeningStore.ts';
import { useSettingsStore } from '../state/useSettingsStore.ts';
import { AdaptiveExposure, EnvironmentProbe, ShadowFollow } from './render/Lighting.ts';
import { springCenter, springGap } from '../../shared/sim/spring.ts';
import { describeEvent, HaltNotices, springAlertText, worldAlertText } from './eventText.ts';
import { useAppStore } from '../state/useAppStore.ts';
import { countryName } from '../../shared/data/countries.ts';
import type { GraphicsProfile, ImageFx } from '../lib/graphics.ts';
import { GRAPHICS_REVISION, isComputer, isTouchDevice, prefersReducedMotion } from '../lib/graphics.ts';
import { TouchGestures, type TouchPoint } from './input/TouchGestures.ts';
import { Kaics, probeCapabilities } from './perf/kaics.ts';
import { KGPS_CONFIG, Kgps, localGainStore, localProfileStore } from './perf/kgps.ts';
import { gainKey, profileKey, targetFor, type TargetPolicy } from './perf/device.ts';
import { MemoryWatch } from './perf/memory.ts';
import { ProgramKeeper } from './perf/programKeeper.ts';
import { FrameScheduler } from './perf/scheduler.ts';
import { CalmReads } from './perf/calmReads.ts';
import { CONTEXT_RESTORE_WAIT_MS, ContextGuard, RELEASE_HIDDEN_MS } from './perf/contextGuard.ts';
import { FramePacer } from './perf/pacer.ts';
import { frameDt } from '../lib/frameDt.ts';
import { buildReport } from './perf/report.ts';
import { GpuTimer } from './perf/gpuTimer.ts';
import { phoneScreen, sharpRatio, sharpSteps, tightMemory } from '../lib/sharpness.ts';
import { haptic } from '../lib/haptics.ts';
import { isPreset, localAdvisorStore, recordSession } from './perf/advisor.ts';
import type { ExplosionSmoke } from './render/Effects.ts';
import type { PerfHud, TouchTool, ZoneBrush } from '../state/useHudStore.ts';
import { effectiveFund, effectiveStability, effectiveTechs, effectiveEra } from '../state/sandbox.ts';

type SnapshotMsg = Extract<ServerMessage, { t: 'snapshot' }>;

/** Um pacote de modernização para a seleção atual (botão do painel de comando). */
export interface ModernizeOption {
  mod: ModId;
  /** Unidades selecionadas que ainda não têm o pacote. */
  applicable: number;
  /** As que podem começar agora (instalação, baia, saldo e verba conferidos em sequência). */
  readyIds: number[];
  /** Motivo quando nenhuma pode começar. */
  blocker: string | null;
  short: string | null;
  /** Custo por unidade (da primeira avaliada). */
  check: ModernizeCheck;
}

export interface RuntimeOptions {
  profile: GraphicsProfile;
  /** Já combinado com o preset: só é verdadeiro se o preset permitir sombras. */
  shadows: boolean;
  panSpeed: number;
  edgeScroll: boolean;
  /**
   * Cena da batalha local de uma operação (Fase 8): recebe só os snapshots dessa batalha e envia
   * as ordens com escopo de batalha. O teatro continua em outro runtime, suspenso.
   */
  battle?: { opId: number; biome?: keyof typeof BIOME_TINT };
  /** Qualidade adaptativa (KGPS) ligada; desligada, ele só mede e sugere. */
  adaptive?: boolean;
  /** Preset escolhido (chave do ajuste aprendido neste aparelho). */
  preset?: string;
  /** Efeitos de imagem (06/12): preset + escolhas do jogador (`resolveFx`). Sem isso, segue o perfil. */
  fx?: ImageFx;
}

interface TrackedUnit {
  visual: UnitVisual;
  prev: THREE.Vector2;
  curr: THREE.Vector2;
  prevFacing: number;
  currFacing: number;
  snap: UnitSnapshot;
}

interface TrackedBuilding {
  visual: BuildingVisual;
  snap: BuildingSnapshot;
}

/** Prazo da tela de carregamento depois do primeiro quadro desenhado (em tempo de quadro): o que faltar termina com a cena à vista (28/12). */
const OPEN_LIMIT_MS = 4000;
/** Objetivos da primeira partida: até onde procurar lugar em volta do QG (células), sem contar o preço. */
const GOAL_REACH = 18;
const RICH = Object.fromEntries(RESOURCE_TYPES.map((r) => [r, Infinity])) as Stockpile;

const HUD_INTERVAL_MS = 150;
/** Com o dedo movendo o mapa, os painéis esperam mais: ninguém os lê nessa hora. */
const HUD_MOVING_MS = 320;
/** Depois de uma ordem que muda painel, cada estado novo do servidor vai direto para a tela durante este tempo (ms). */
const HUD_EAGER_MS = 800;
/** Quanto a cadência do painel pode ceder para não cair no mesmo quadro de outro trabalho (ms). */
const HUD_YIELD_MS = 50;
/** Ordens que não mudam painel nenhum: não valem uma atualização fora de hora. */
const MAP_ORDERS: ReadonlySet<Command['type']> = new Set<Command['type']>(['move', 'attack', 'attack_move', 'drone_steer', 'drone_detonate']);
/** Tempo máximo da prévia de uma obra pedida à espera do servidor (ms). */
const PLACED_MS = 2500;
/** Ids das caravanas internas na camada de cargas (separados dos embarques do comércio). */
const CARAVAN_ID_BASE = 1_000_000;
/** Painel de desempenho: atualização mais lenta (as janelas do KGPS são de ~2 s). */
const PERF_HUD_INTERVAL_MS = 500;
/** Piso da resolução interna (pixels de desenho por pixel de tela). */
const MIN_PIXEL_RATIO = 0.7;
/** Piso da densidade no colapso (menos de 15 quadros por segundo): imagem borrada, mas o jogo responde. */
/** Densidade de partida das qualidades altas no celular, enquanto não há ajuste aprendido. */
const PHONE_START_RATIO = 1.3;
/** Folga do dedo ao escolher uma tropa (px de tela) e o teto dela no chão (28/12). */
const FINGER_PX = 22;
const FINGER_MAX = 2.4;
/** Planta levada até a beira da tela: largura da faixa (px) e velocidade do mapa na borda (px/s). */
const EDGE_PX = 48;
const EDGE_SPEED = 420;
const COLLAPSE_PIXEL_RATIO = 0.45;
/** Níveis dos botões do KAICS (o primeiro só no colapso): sombras e animação das tropas distantes. */
const SHADOW_EVERY = [8, 2, 1];
const FAR_ANIM_EVERY = [4, 2, 1];
/** Modelo do pré-aquecimento (`rehearse`): tropa, com o próprio lote, ou uma aeronave. */
interface Rehearsal {
  group: THREE.Object3D;
  unit?: UnitVisual;
  /** desenhado pelo lote das peças sólidas */
  solid?: boolean;
}
/** Tropa fora do quadro: anima a cada 3 quadros. */
const OFFSCREEN_ANIM_EVERY = 3;
/** Interruptor de teste guardado no navegador (sem armazenamento, segue o padrão). */
function localFlag(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Um tipo de tropa por conjunto de materiais: o que o Baixo e o Equilibrado preparam na entrada (`prewarm`). */
const WARM_LIGHT: ReadonlySet<UnitType> = new Set<UnitType>(['infantry', 'apc', 'tank', 'rocket_artillery', 'towed_artillery', 'sniper', 'machine_gun', 'frigate', 'fishing_boat']);
/** Folga do corte (raio em volta da tropa): cobre o tamanho do modelo, a sombra comprida e o reflexo na água. */
const CULL_RADIUS = { land: 10, naval: 20 } as const;
/** Ultra+: quanto as sombras de nuvens escurecem a luz direta do sol (0–1). */
const CLOUD_SHADOW_STRENGTH = 0.42;
/** Peça que tapa o flare: malha opaca e visível (nem sprite, nem vidro, nem brilho). */
function solidHit(o: THREE.Object3D): boolean {
  if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || !o.visible) return false;
  const m = o.material as THREE.Material | THREE.Material[];
  return !(Array.isArray(m) ? m.every((x) => x.transparent) : m.transparent);
}
/** Rumo do raio de oclusão do flare (sem alocar a cada teste). */
const tmpFlareDir = new THREE.Vector3();
/** Ultra+: velocidade das nuvens em coordenadas de textura por segundo (≈2,4 unidades/s). */
const CLOUD_DRIFT = 0.011;
const DRAG_THRESHOLD = 6;

/**
 * Coordena cena 3D, entrada e comunicação com o servidor. O estado autoritativo vem dos
 * snapshots do servidor; aqui ficam apenas interpolação, seleção e intenções do jogador.
 */
/** Edifícios em que a tecla V produz uma tropa (nos outros casos, V liga a visão aproximada). */
const PRODUCERS_WITH_V: readonly BuildingType[] = (Object.keys(UNITS) as UnitType[]).filter((u) => UNITS[u].hotkey === 'V').map((u) => UNITS[u].producedBy);
/** Teclas da câmera (mover e girar): nunca viram atalho de produção ou de visão. */
const CAMERA_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE']);

/** Tremor (visão aproximada) por disparo dos veículos pesados; no lança-foguetes, por foguete. */
/** Veículos pesados: a explosão deles tem a munição cozinhando (estouros secundários). */
/** Classe do motor de cada tropa que anda fazendo barulho (lote 36); infantaria e submarinos ficam de fora (menos o U-35, `EPOCH_ENGINES`). */
/** Som do tiro da tropa a pé na Grande Guerra, pela arma do primeiro soldado que atira. */
function epochGunSound(w: WeaponProfile | undefined): CombatSound {
  if (w === WEAPON_PROFILES.at) return 'heavy_rifle';
  if (w === WEAPON_PROFILES.schreck) return 'panzerschreck';
  if (w === WEAPON_PROFILES.assault) return 'stg44';
  if (w === WEAPON_PROFILES.bar) return 'bar';
  return w === WEAPON_PROFILES.semi ? 'garand' : 'bolt_rifle';
}

const ENGINE_CLASS: Partial<Record<string, EngineClass>> = {
  tank: 'tracked',
  mbt: 'tracked',
  artillery: 'tracked',
  mobile_aa: 'tracked',
  apc: 'wheeled',
  rocket_artillery: 'wheeled',
  transport_ship: 'naval',
  frigate: 'naval',
  battleship: 'battleship',
  aircraft_carrier: 'naval',
  cargo_ship: 'naval',
  fishing_boat: 'naval',
};
/** Motores de 1914 com gravação própria; o blindado e os caminhões dividem o mesmo. */
const EPOCH_ENGINES: Partial<Record<string, EngineClass>> = {
  'tank~w1': 'epoch_tracked',
  'tank~w2': 'pershing',
  'mobile_aa~w1': 'epoch_wheeled',
  'apc~w1': 'epoch_wheeled',
  'towed_artillery~w1': 'epoch_wheeled',
  'frigate~w1': 'destroyer',
  'submarine~w1': 'uboat',
  'apc~w2': 'lorry39',
  'towed_artillery~w2': 'lorry39',
  'submarine~w2': 'uboat39',
  'frigate~w2': 'destroyer39',
  'battleship~w2': 'battleship39',
  'mobile_aa~w2': 'tracks39',
  'rocket_artillery~w2': 'tracks39',
  'cargo_ship~w2': 'steamer39',
  'fishing_boat~w2': 'trawler39',
  'transport_ship~w2': 'higgins',
};
/** Quanto o motor do T26 Pershing segue ligado depois de parar (um pátio cheio de tanques não ronca para sempre). */
const PERSHING_IDLE_MS = 10_000;
/** Construções que não têm o que queimar: caem sem fogo nem explosão (24/12). */
const NO_FIRE: ReadonlySet<BuildingType> = new Set<BuildingType>(['barbed_wire', 'tank_trap']);
const HEAVY_WRECKS: ReadonlySet<string> = new Set(['tank', 'mbt', 'artillery', 'towed_artillery', 'rocket_artillery', 'mobile_aa']);
const HEAVY_FIRE_SHAKE: Partial<Record<UnitType, number>> = { tank: 0.3, mbt: 0.36, artillery: 0.46, towed_artillery: 0.42, rocket_artillery: 0.07, battleship: 0.5 };


/** Giro da câmera na abertura da Grande Guerra (rad). */
const OPENING_YAW = 0.5;
/** Uma tomada da câmera: de onde (null = de onde ela está) até onde, em `secs` segundos. */
interface CamPose {
  x: number;
  z: number;
  d: number;
  yaw: number;
}
interface CamShot {
  secs: number;
  from: CamPose | null;
  to: CamPose;
  /** O centro acompanha as tropas inimigas à vista (a distância e o giro seguem a tomada). */
  chase?: boolean;
  /** Um rosto em tela cheia; a câmera do mapa já espera na tomada seguinte. */
  aide?: AideShot;
}

/** País de cada vaga da partida, na ordem das vagas. */
function countriesBySlot(players: readonly { slot: number; countryId: string }[]): (string | null)[] {
  const out: (string | null)[] = [];
  for (const p of players) out[p.slot] = p.countryId;
  return Array.from(out, (c) => c ?? null);
}
export class GameRuntime {
  readonly map: MapData;
  readonly mySlot: number;
  /** Placa de vídeo que o WebGL informa ("ANGLE (Intel, Intel(R) UHD Graphics ...)"); vazio se o navegador esconde. */
  gpuName = '';
  private readonly renderer: THREE.WebGLRenderer;
  private postFx: PostFx | null = null;
  /** Janelas apagadas com o inimigo na porta: valor pedido (`climateUniforms.uAlarm` segue devagar). */
  private alarmWant = 0;
  /** Vitória (27/12): até quando há fogos sobre as cidades próprias, e quando sai o próximo. */
  private feteUntil = 0;
  private feteNext = 0;
  /** Edição do fim (27/12): um quadro logo depois do fim vira a foto do jornal (hora em ms; 0 = nenhuma). */
  private photoAt = 0;
  private sun: THREE.DirectionalLight | null = null;
  private citizens!: CitizenLayer;
  private exposure: AdaptiveExposure | null = null;
  private probe: EnvironmentProbe | null = null;
  private shadowFollow: ShadowFollow | null = null;
  private skyEnv: THREE.Texture | null = null;
  /** KAICS/KGPS (ver `perf/`): botões gráficos que o desempenho pode ajustar durante a partida. */
  private kaics!: Kaics;
  private kgps!: Kgps;
  private perfGate: string | null = null;
  /** Modelos novos (Nature Kit) chegaram: os shaders compilam nos primeiros quadros — sem medir. */
  private compilingUntil = 0;
  /** Tempo de GPU por quadro (só onde o navegador oferece a extensão de temporização). */
  private gpuTimer: GpuTimer | null = null;
  /** Pré-aquecimento de shaders (R-SHD-02): números para o painel e o relatório. */
  /** Programas de vídeo compilados não são apagados enquanto a partida dura (24/12). */
  private readonly programs = new ProgramKeeper();
  private prewarmInfo: { enabled: boolean; materials: number; programs: number; ms: number | null } = { enabled: false, materials: 0, programs: 0, ms: null };
  /** Travadas e congelamentos nos primeiros 60 s depois do carregamento (R-SHD-02). */
  private firstMinute: { start: number; hitches: number; stalls: number; done: boolean } | null = null;
  /** K-07: sombras de nuvens nesta cena (o uniforme é compartilhado entre teatro e batalha). */
  private cloudsOn = true;
  /** K-08: tropas longe da câmera animadas a cada N quadros (1 = todas a todo quadro). */
  private farAnimEvery = 1;
  /** Densidade base da resolução interna (refeita quando a densidade da tela muda). */
  private resolutionBase = 1;
  /** Tela do celular (null no computador): teto da resolução extra. */
  private readonly phone = phoneScreen();
  /** Medidas do quadro anterior, entregues ao KGPS antes de desenhar o próximo (ver `frame`). */
  private perfNext: [now: number, interval: number, cpu: number] | null = null;
  /** Vigia de memória da cena (Onda 3): geometrias, texturas e programas subindo sem parar. */
  private readonly memoryWatch = new MemoryWatch();
  /**
   * Teste de campo automático (Sandbox): uma fase parado e outra com 20 tropas em combate,
   * medidas como fases do KGPS para o relatório.
   */
  private fieldTest: {
    phase: 'parado' | 'combate' | 'concluído' | 'cancelado';
    at: number;
    phaseAt: number;
    phaseMs: number;
    batterySaver: boolean | null;
    /** Tropas do combate: pedidas ao servidor e confirmadas pelo estado (com reenvio se a conexão falhar). */
    spawn: { at: number; tries: number; mineBase: number; enemyBase: number; mineOk: boolean; enemyOk: boolean; troops: number } | null;
  } | null = null;
  private lastPerf = 0;
  private frameNo = 0;
  /** Mapa de sombra: redesenhado uma vez por quadro (ou a cada N), não a cada passe de render. */
  private shadowInterval = 1;
  private shadowDirty = true;
  private postFxOn = true;
  /** Efeitos de imagem em vigor (os estruturais valem desde a criação; o acabamento troca na hora). */
  private imageFx!: ImageFx;
  private probeLive = true;
  private exposureLive = true;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  readonly cameraCtl: CameraController;
  private readonly effects: Effects;
  /** Incêndio dos prédios danificados (08/12). */
  private readonly fires: FireLayer;
  /** Pedaços de prédio com física, desabamentos em curso e as ruínas que ficam (só visual; `docs/DANO_EM_PREDIOS.md`). */
  private readonly rubble = new RubbleField();
  private collapses: BuildingCollapse[] = [];
  /**
   * Apoio dos pedaços: o chão, a superfície real dos prédios prontos (grade de raios, `SurfaceField`) e o monte das
   * ruínas. 16/12: antes era uma caixa na altura do tipo (no QG, 5,1) e os blocos paravam no ar.
   */
  private readonly rubbleGround = (x: number, z: number, y = Infinity): number => {
    let g = this.groundHeight(x, z);
    // só conta a superfície que está embaixo do pedaço (com folga para o passo que acabou de afundar nela)
    const reach = y + 0.25;
    for (const t of this.buildings.values()) {
      if (t.snap.progress < 1) continue;
      const c = t.visual.group.position;
      const h = t.visual.footprint / 2;
      if (Math.abs(x - c.x) >= h || Math.abs(z - c.z) >= h) continue;
      const ready = t.visual.hasSurface;
      const s = t.visual.surfaceAt(x, z, this.surfaceBudget > 0);
      if (!ready && s !== null) this.surfaceBudget--;
      // grade ainda por montar (orçamento do quadro gasto): só o chão neste quadro
      if (s !== null && s <= reach) g = Math.max(g, s);
    }
    for (const c of this.collapses) {
      const r = c.groundAt(x, z);
      if (r <= reach) g = Math.max(g, r);
    }
    return g;
  };
  private lastImpactAt = 0;
  /** Grades de altura de prédio que ainda podem ser montadas neste quadro (~0,1 ms cada com o colisor). */
  private surfaceBudget = 2;
  /** Apoio dos fogos no chão (16/12): terreno, monte das ruínas e carcaças dos veículos destruídos. */
  private readonly fireSupport = (x: number, z: number): number => {
    let g = this.groundHeight(x, z);
    for (const c of this.collapses) g = Math.max(g, c.groundAt(x, z));
    for (const v of this.dying) {
      const top = v.wreckTop;
      if (top > 0 && Math.abs(v.group.position.x - x) < 0.9 && Math.abs(v.group.position.z - z) < 0.9) g = Math.max(g, v.group.position.y + top);
    }
    return g;
  };
  /** Fogo dos prédios que estão desabando: os pontos de apoio no lugar de antes e os que andam com a queda. */
  private readonly fallingFires = new Map<BuildingCollapse, { id: number; level: number; size: number; height: number; rest: FireAnchor[]; now: FireAnchor[] }>();
  private readonly fireSites: FireSite[] = [];
  private readonly units = new Map<number, TrackedUnit>();
  /** Quando cada T26 Pershing andou pela última vez (ms): a arrancada e a marcha lenta do motor. */
  private readonly lastMove = new WeakMap<TrackedUnit, number>();
  /** Veículos de carga do comércio (Fase 6) e a rota inspecionada. */
  private readonly cargo = new CargoLayer();
  private focusedShipment: number | null = null;
  /** Último sobrevoo ouvido de cada formação (s, relógio do navegador): o som volta quando ela passa perto da câmera. */
  private readonly heardFlights = new Map<number, number>();
  /** Aeronaves, mísseis, faróis dos silos e alvos (Fase 7). */
  private readonly airLayer: AirLayer;
  /** Câmera em primeira pessoa do drone de ataque e o OSD por cima. */
  private readonly fpv: DroneFpv;
  /** Drone cujo controle foi pedido ao servidor (a câmera entra quando o snapshot confirmar). */
  private fpvWanted: number | null = null;
  private fpvStartedAt = 0;
  private fpvLastPos: THREE.Vector3 | null = null;
  private fpvTap: { x: number; y: number; at: number } | null = null;
  private fpvTargets: FpvTarget[] = [];
  private fpvTargetsAt = 0;
  /** Pássaros e cervos (vida ambiente, só visual). */
  private readonly ambient: AmbientLife;
  private ambientKey = '';
  /** Clima e hora do dia (só visual), no relógio da partida. */
  private weather: WeatherSystem | null = null;
  private readonly climate: ReturnType<typeof matchClimate>;
  private hemi: THREE.HemisphereLight | null = null;
  /** Segundos da partida: o último snapshot e o relógio local que anda entre eles. */
  private simSeconds = 0;
  private clockSeconds = 0;
  private weatherAudioAcc = 0;
  private engineAudioAcc = 0;
  /** Progresso de cada obra na última conta do som (a obra soa enquanto ele anda). */
  private readonly buildProgress = new Map<number, { p: number; until: number }>();
  private mineLayer!: MineLayer;
  private roadPreview!: RoadPreview;
  /** Visão da rede elétrica (23/11): liga e desliga pela roda de ferramentas ou pelo alerta de apagão. */
  private powerGrid!: PowerGridLayer;
  /** Células que a coleta vai explorar, mostradas no chão durante o posicionamento (05/11: a fazenda parecia solta dos campos). */
  private claimPreview!: RoadPreview;
  private claimKey = '';
  private roadLayer!: RoadLayer;
  /** Carros dos cidadãos nas estradas (02/11, só visual). */
  private traffic!: CityTraffic;
  /** Zoneamento (02/11): zonas pintadas (só as próprias) e lotes privados à vista. */
  private zoneOverlay!: ZoneOverlay;
  private lotLayer!: LotLayer;
  /** Fonte Central do mapa Deserto (2.1.0; `SpringLayer`). */
  private springLayer: SpringLayer | null = null;
  /** Campos de petróleo no mar (3.6.0): a mancha e a boia. */
  private seaOil: SeaOilLayer | null = null;
  private readonly lotCells = new Set<number>();
  /** Mata derrubada por estrada (05/11): as árvores não voltam se a estrada cair. */
  private readonly clearedCells = new Set<number>();
  /** Terreno do começo da partida (o servidor manda o túnel com a rocha de antes): estrada sobre rocha é túnel. */
  private readonly baseTerrain: Terrain[];
  /** Estradas que passam em túnel por baixo da montanha (23/11). */
  private readonly tunnelCells = new Set<number>();
  private readonly myLotCells = new Set<number>();
  private readonly myZones = new Map<number, number>();
  private readonly rocketLayer: RocketLayer;
  /** Interceptadores do Domo de Ferro. */
  private readonly domeLayer: DomeLayer;
  /** Ponto de encontro dos interceptadores com cada míssil engajado (a explosão da interceptação sai dali). */
  private readonly domeMeets = new Map<number, THREE.Vector3>();
  /** Interceptações do Domo neste quadro: o som sai do ponto de encontro (ver `eventSound`). */
  private readonly domeBursts = new Map<number, THREE.Vector3>();
  private readonly trackMarks: TrackMarks;
  /** Guarnição dos Obuseiros Rebocados, em lote (todas as peças). */
  private readonly towedCrew = new TowedCrewLayer();
  /** Guarnição dos Ninhos de Metralhadora (Grande Guerra). */
  private nests: NestCrews | null = null;
  /** Fios de arame farpado entre células vizinhas (só na Grande Guerra). */
  private wires: WireLayer | null = null;
  private readonly flatWires = new FlatWires();
  /** Peças dos Canhões de Costa (só na Grande Guerra). */
  private coast: CoastGuns | null = null;
  private rocketPads: RocketPads | null = null;
  /** Foguetes prontos nas próprias bases (id → quantos). */
  private rocketStock = new Map<number, number>();
  /** Linha de arame sendo arrastada: última célula pedida. */
  private wireStroke: Cell | null = null;
  private readonly projectiles: Projectiles;
  /** Visão aproximada: entidade acompanhada pela câmera e o zoom de antes (para voltar). */
  private follow: number | null = null;
  /** Unidades destruídas ainda caindo (animação curta antes de sumir). */
  private readonly dying: UnitVisual[] = [];
  private zoomBeforeCloseUp = 48;
  private readonly buildings = new Map<number, TrackedBuilding>();
  private readonly selection = new Set<number>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private snapshot: Snapshot | null = null;
  private readonly launchLightAt = new THREE.Vector3();
  /** Cogumelos nucleares em andamento. */
  private readonly nukes: NuclearBlast[] = [];
  /** Ondas na tela e as células de terra que cada uma ainda vai varrer (árvores e enfeites caem quando a frente passa). */
  private readonly tsunamis: { wave: TsunamiWave; field: Float32Array; land: number[]; next: number }[] = [];
  private snapshotAt = 0;
  private snapshotInterval = 100;
  /** Relógio da interpolação (15/11): folga pela variação da rede e partida do ponto desenhado (`net/interp.ts`). */
  private readonly clock = new SnapshotClock();
  private tickMs = 50;
  private paused = false;
  private pausedBy: string | null = null;
  private speed: GameSpeed = 1;
  private mode: PointerMode = { kind: 'normal' };
  private ghost: PlacementGhost | null = null;
  private ghostCell: Cell | null = null;
  private keys = new Set<string>();
  private pointer = { x: 0, y: 0, inside: false };
  /** Mouse de verdade sobre o mapa (toque não tem cursor: sem placa por cima). */
  private mouse = false;
  /** Placas das tropas (2.5.5): a do cursor e a seleção pequena; `updatePlates`. */
  private plates: UnitPlate[] = [];
  /** Guerra das placas e das barras de vida (0 = jogo normal); na virada de 1939 elas trocam de instrumento. */
  private plateWar = 0;
  private hoverUnit: number | null = null;
  private hoverAt = 0;
  private drag: { x: number; y: number; active: boolean; button: number } | null = null;
  /** Posição de tela usada para o fantasma de construção (cursor no mouse, último toque no touch). */
  private ghostAt = { x: 0, y: 0 };
  /** No toque, a planta fica presa ao chão (o mapa anda por baixo do dedo, não por baixo dela); com o mouse, segue o cursor. */
  private ghostPin: THREE.Vector2 | null = null;
  /** Planta sendo levada pelo dedo: distância entre os dois na tela (o dedo não a cobre nem a faz saltar). */
  private carry: { dx: number; dy: number; x: number; y: number } | null = null;
  /** O último toque curto deu uma ordem às tropas (o seguinte, se virar arrasto, não marca área). */
  private tapOrdered = false;
  private readonly touch: TouchGestures;
  private touchTool: TouchTool = 'select';
  private touchAdditive = false;
  private selectionBox: HTMLDivElement;
  private raf = 0;
  private lastFrame = performance.now();
  private lastHud = 0;
  private frames = 0;
  private fpsTime = performance.now();
  private fps = 0;
  private disposed = false;
  /** Teatro oculto (globo aberto): a simulação e a interpolação seguem, só não se desenha. */
  private suspended = false;
  private readonly unsubscribe: () => void;
  private readonly cleanup: (() => void)[] = [];
  private readonly controlGroups = new Map<string, number[]>();
  private lastSelectionCount = 0;
  private readonly canControlSpeed: boolean;
  private terrain!: TerrainHandle;
  private sky!: THREE.Mesh;
  /** Névoa de guerra local: 0 inexplorado, 1 explorado, 2 visível (por célula). */
  private readonly fogState: Uint8Array;
  private readonly fogTexture: THREE.DataTexture;
  /** Dono de cada célula, como enviado pelo servidor (fronteiras são públicas). */
  territory: Int8Array;
  private territoryLayer!: TerritoryLayer;
  private readonly deposits: DepositIndex;

  constructor(
    private readonly container: HTMLElement,
    match: MatchStartInfo,
    private readonly client: GameClient,
    private readonly opts: RuntimeOptions,
    initial: SnapshotMsg | null,
  ) {
    this.map = {
      width: match.width,
      height: match.height,
      cellSize: match.cellSize,
      seed: match.seed,
      terrain: [...match.terrain].map((ch) => Number(ch) as Terrain),
      resourceNodes: match.resourceNodes,
      ...(match.gemNodes ? { gemNodes: match.gemNodes } : {}),
      ...(match.seaNodes ? { seaNodes: match.seaNodes } : {}),
      spawns: match.spawns,
      ...(match.mapKind ? { kind: match.mapKind } : {}),
      ...(match.spring ? { spring: match.spring } : {}),
    };
    this.baseTerrain = [...this.map.terrain];
    // uniforme de areia na infantaria do mapa Deserto (1.8.46): antes de montar qualquer modelo de tropa
    setSoldierTheater(this.map.kind === 'desert' ? 'desert' : 'default');
    this.mySlot = match.yourSlot;
    // farda e capacete por país na Grande Guerra (23/12): antes de montar qualquer tropa
    this.countries = countriesBySlot(match.players).join();
    setEpochArmies(countriesBySlot(match.players));
    for (const p of match.players) this.epochStyles[p.slot] = epochStyleOf(p.countryId);
    // trilha própria da Grande Guerra (24/12) e do mapa Deserto (1.8.48); `isEpoch` lê os estilos da linha de cima
    if (this.isEpoch) audio.loadEpochSounds();
    audio.setMusicTheater(this.isEpoch ? 'epoch' : this.map.kind === 'desert' ? 'desert' : 'default');
    this.climate = matchClimate(
      match.players.map((p) => p.countryId),
      match.mapKind,
    );
    this.canControlSpeed = match.canControlSpeed;
    this.snapshotInterval = (1000 / match.tickRate) * match.snapshotEvery;
    this.tickMs = 1000 / match.tickRate;

    this.renderer = new THREE.WebGLRenderer({ antialias: opts.profile.antialias || (!!this.phone && !tightMemory(this.phone)), powerPreference: 'high-performance' });
    // a conferência de erros de cada programa obriga a página a esperar a placa de vídeo: só no desenvolvimento (27/12)
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, opts.profile.pixelRatioCap));
    this.renderer.shadowMap.enabled = opts.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    setModelDetail(opts.profile.cinematic ? 'cinematic' : opts.profile.ultra ? 'ultra' : 'standard');
    // Ultra+: sombras de nuvens que atravessam o mapa (nos materiais criados a partir daqui)
    setCloudShadows(opts.profile.cinematic);
    cloudUniforms.uCloudMap.value = opts.profile.cinematic ? cloudShadowTexture() : null;
    cloudUniforms.uCloudStrength.value = opts.profile.cinematic ? CLOUD_SHADOW_STRENGTH : 0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    // perda da imagem (30/12): escondido, o jogo a solta e só a monta de novo na volta (`ContextGuard`)
    this.guard = new ContextGuard(
      this.renderer.domElement,
      this.renderer.getContext(),
      {
        lost: (hiddenMs) => {
          this.kaics?.setCondition('contextLost', true);
          this.kgps?.event(performance.now(), 'ctx-lost', 'Contexto gráfico perdido (o navegador liberou a GPU): medições pausadas');
          if (hiddenMs === null) useHudStore.getState().pushEvent({ tick: 0, text: 'Contexto gráfico perdido. Tentando restaurar…', tone: 'bad' });
          gfxEvents.lost(this.gfxState(hiddenMs));
        },
        failed: () => gfxEvents.failed(`sem restaurar em ${CONTEXT_RESTORE_WAIT_MS / 1000} s; ${this.gfxState(null)}`),
        returning: () => {
          this.kaics?.setCondition('contextLost', true);
          gfxEvents.returning(true);
        },
        back: ({ parked, ms }) => {
          this.kaics?.setCondition('contextLost', false);
          this.kgps?.event(performance.now(), 'ctx-restored', 'Contexto gráfico restaurado: medições recomeçando');
          this.kgps?.invalidate(performance.now(), 'contexto gráfico restaurado');
          this.rebuildAfterLoss();
          gfxEvents.restored(`${parked ? 'solta pelo jogo escondido, ' : ''}voltou em ${ms} ms`);
        },
      },
      this.phone ? RELEASE_HIDDEN_MS : null,
    );
    gfxEvents.attach(this.renderer.getContext());
    this.calmReads = new CalmReads(this.renderer.getContext() as WebGL2RenderingContext);
    // placa em uso (06/12): o nome fica em `gpuName` para o cartão de jogo lento na integrada (`GpuSlowAlert`, 19/12)
    {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      this.gpuName = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    }
    // o KGPS mede chamadas de desenho do quadro inteiro (todos os passes), não só do último render
    this.renderer.info.autoReset = false;
    const timer = new GpuTimer(this.renderer.getContext());
    this.gpuTimer = timer.available ? timer : null;
    // com sombras, o mapa é redesenhado sob demanda (ver frame): os passes extras o reaproveitam
    if (opts.shadows) this.renderer.shadowMap.autoUpdate = false;

    const W = this.map.width * this.map.cellSize;
    const H = this.map.height * this.map.cellSize;
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 600);
    this.cameraCtl = new CameraController(this.camera, W, H);
    // a câmera não entra no relevo: altura da malha desenhada (fora do mapa, a da borda)
    this.cameraCtl.ground = (x, z) => (this.terrain ? this.terrain.heightAt(Math.min(W, Math.max(0, x)), Math.min(H, Math.max(0, z))) : 0);
    this.cameraCtl.panSpeed = opts.panSpeed;
    const spawn = this.map.spawns[this.mySlot] ?? this.map.spawns[0]!;
    this.cameraCtl.lookAt((spawn.cx + 0.5) * this.map.cellSize + 6, (spawn.cy + 0.5) * this.map.cellSize + 6);
    // vira a câmera para o centro do mapa
    const toMid = Math.atan2(spawn.cx - this.map.width / 2, spawn.cy - this.map.height / 2);
    this.cameraCtl.yaw = toMid;

    this.fogState = new Uint8Array(this.map.width * this.map.height);
    this.territory = new Int8Array(this.map.width * this.map.height).fill(-1);
    this.deposits = findDeposits(this.map);
    this.fogTexture = new THREE.DataTexture(new Uint8Array(this.map.width * this.map.height), this.map.width, this.map.height, THREE.RedFormat, THREE.UnsignedByteType);
    this.fogTexture.magFilter = THREE.LinearFilter;
    this.fogTexture.minFilter = THREE.LinearFilter;
    this.fogTexture.needsUpdate = true;
    fogUniforms.uFogMap.value = this.fogTexture;
    fogUniforms.uFogSize.value.set(W, H);
    this.setupScene(W, H);
    this.imageFx = opts.fx ?? { ao: opts.profile.ao, sunShafts: opts.profile.ultra, bloom: opts.profile.cinematic, grade: false, vignette: false, sharpen: false, tiltShift: false };
    const poolFlag = localFlag('nc.perf.pool');
    const computer = poolFlag !== 'off' && isComputer();
    this.pool = computer && (poolFlag === 'on' || poolSupported(this.renderer)) ? new DrawPool(this.renderer) : null;
    this.direct = new DirectDraw(this.renderer, computer ? LightBlock.create(this.renderer) : null);
    replaceWhole(this.renderer.getContext() as WebGL2RenderingContext);
    this.squads = new SquadBatch(this.pool, this.arena);
    this.solids = new SolidBatch(this.pool, this.arena);
    this.frameScene = new FrameScene(this.renderer, this.scene, this.arena);
    if (this.pool) this.frameScene.shapes = this.pool.shapes;
    this.postFx = this.makePostFx(this.imageFx);
    if (opts.profile.adaptiveExposure) this.exposure = new AdaptiveExposure(this.renderer, this.renderer.toneMappingExposure, this.phone !== null);
    if (opts.profile.envProbe) this.probe = opts.profile.cinematic ? new EnvironmentProbe(this.renderer, this.scene, 128, 1500) : new EnvironmentProbe(this.renderer, this.scene);
    this.territoryLayer = new TerritoryLayer(this.map.width, this.map.height, this.map.cellSize, (x, z) => this.surfaceHeight(x, z));
    this.scene.add(this.territoryLayer.group);
    this.mineLayer = new MineLayer(this.mySlot, (x, z) => this.groundHeight(x, z));
    this.scene.add(this.mineLayer.group);
    this.roadPreview = new RoadPreview(this.map.cellSize, (x, z) => this.surfaceHeight(x, z));
    this.scene.add(this.roadPreview.mesh);
    this.powerGrid = new PowerGridLayer(this.map.cellSize, (x, z) => this.groundHeight(x, z));
    this.scene.add(this.powerGrid.group);
    this.claimPreview = new RoadPreview(this.map.cellSize, (x, z) => this.groundHeight(x, z));
    this.scene.add(this.claimPreview.mesh);
    // a estrada deita sobre a mesma malha do chão (subdivisões por célula da qualidade do terreno, ver buildTerrain)
    const terrainSub = this.opts.profile.cinematic ? 4 : this.opts.profile.terrain === 'high' ? 2 : 1;
    this.roadLayer = new RoadLayer(this.map.cellSize, this.map.width, this.map.height, (x, z) => this.surfaceHeight(x, z), terrainSub, this.isEpoch);
    this.scene.add(this.roadLayer.mesh);
    this.scene.add(this.roadLayer.lights);
    this.traffic = new CityTraffic(this.map.cellSize, this.map.width, this.map.height, (x, z) => this.surfaceHeight(x, z), opts.profile.terrain === 'low' ? 30 : 70, this.isEpoch);
    this.cargo.epoch = this.isEpoch;
    this.scene.add(this.traffic.group);
    this.zoneOverlay = new ZoneOverlay(this.map.cellSize, this.map.width, (x, z) => this.groundHeight(x, z));
    this.scene.add(this.zoneOverlay.mesh);
    this.lotLayer = new LotLayer(this.map.cellSize, this.map.width, this.map.height, (x, z) => this.groundHeight(x, z) + 0.04, (owner) => this.localStyle(owner));
    this.scene.add(this.lotLayer.group);
    if (this.map.spring) {
      this.springLayer = new SpringLayer(this.map.spring, this.map.cellSize, (x, z) => this.groundHeight(x, z));
      this.scene.add(this.springLayer.group);
    }
    if (this.map.seaNodes?.length) {
      this.seaOil = new SeaOilLayer(this.map.seaNodes, this.map.cellSize, this.isEpoch);
      this.scene.add(this.seaOil.group);
    }
    this.citizens = new CitizenLayer(this.map, this.mySlot, (x, z) => this.groundHeight(x, z), this.isEpoch ? 'epoch' : this.desertTradition(this.mySlot));
    this.scene.add(this.citizens.group);
    this.scene.add(this.squads.group);
    this.scene.add(this.solids.group);
    if (this.pool) this.scene.add(this.pool.group);
    // matrizes de mundo uma vez por quadro (`cullUnits`), e não de novo em cada passe (reflexo, cena, medição)
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(this.cargo.group);
    this.effects = new Effects(this.scene, opts.profile.maxEffects, opts.profile.dynamicLights, opts.profile.cinematic ? 'cinematic' : opts.profile.ultra ? 'volumetric' : 'basic');
    this.effects.epoch = this.isEpoch;
    this.effects.onExplosion = (at, big) => (this.isEpoch ? this.epochBlastFelt(at, big) : this.blastShake(at, big));
    // areia do Deserto (1.8.43): crateras e areia jogada nas explosões no chão
    this.effects.sand = this.terrain.sand;
    // água interativa: precisa do terreno (setupScene) e dos efeitos
    this.setupWater();
    this.fires = new FireLayer(this.scene, opts.profile.cinematic ? 'cinematic' : opts.profile.ultra ? 'volumetric' : 'basic', Math.min(4, Math.floor(opts.profile.dynamicLights / 2)), this.effects.smokeField);
    // as explosões deixam fogo para trás (carcaça, ruína, destroços)
    this.effects.fires = this.fires;
    this.fires.support = this.fireSupport;
    // o flare dos lançamentos some quando o terreno ou um prédio tapa a fonte
    this.effects.flares.occluder = (from, to) => this.flareBlocked(from, to);
    this.airLayer = new AirLayer(this.effects, this.mySlot, (id) => this.positionOf(id), opts.profile.maxEffects > 60 ? 140 : 60);
    this.airLayer.onBombRun = (x, y) => audio.playAt('bomb_whistle', x, y);
    this.airLayer.onBomb = (at, i) => {
      this.effects.explosion(at, i % 3 === 0);
      if (i % 4 === 0) this.effects.plume(at.clone().setY(at.y + 0.3), { count: 3, size: 1.1, rise: 3.5, life: 4, spread: 0.5, tone: 0.3 });
      if (i % 2 === 0) audio.playAt('bomb', at.x, at.z);
      // a primeira bomba solta o trovão contínuo que acompanha a fileira inteira
      if (i === 0) audio.playAt('carpet_rumble', at.x, at.z);
      if (i % 5 === 0) this.shakeNear({ x: at.x, y: at.z }, 0.3);
    };
    this.fpv = new DroneFpv(container);
    // Esc do navegador solta o cursor travado: o drone volta ao piloto automático
    this.fpv.onLockLost = () => this.releaseDrone();
    // partida nova começa sempre fora do drone (a anterior pode ter fechado no meio da pilotagem)
    if (!opts.battle) useHudStore.getState().set({ fpv: false, droneTakeover: null });
    this.fpv.solidAt = (x, z) => {
      const cs = this.map.cellSize;
      for (const t of this.buildings.values()) {
        const b = t.snap;
        // os próprios ficam de fora (o drone sai de dentro da base aérea; a batida neles, se houver, vem do servidor)
        if (b.remembered || b.owner === this.mySlot) continue;
        const s = sizeOf(b) * cs;
        const x0 = b.cx * cs;
        const z0 = b.cy * cs;
        if (x >= x0 && x <= x0 + s && z >= z0 && z <= z0 + s) return BUILDING_SOLID_HEIGHT[b.type] * Math.max(0.3, Math.min(1, b.progress));
      }
      return 0;
    };
    this.airLayer.setGround((x, z) => this.groundHeight(x, z));
    this.ambient = new AmbientLife(this.map, (x, z) => this.groundHeight(x, z), () => this.unitPositions(), opts.profile.terrain === 'low');
    this.scene.add(this.ambient.group);
    // pássaros e carros têm cor por instância e se desenham sozinhos: só as matrizes vão para o terreno comum
    for (const g of [this.ambient.group, this.traffic.group]) for (const o of g.children) if ((o as THREE.InstancedMesh).instanceColor) moveIn(o as THREE.InstancedMesh, this.arena);
    this.scene.add(this.airLayer.group);
    this.rocketLayer = new RocketLayer(this.effects, (at, k) => this.shakeNear(at, k), (x, z) => audio.playAt('explosion', x, z), 72, opts.profile.maxEffects > 60 ? 220 : 110);
    this.scene.add(this.rocketLayer.group);
    this.domeLayer = new DomeLayer(this.effects, 12, opts.profile.maxEffects > 60 ? 340 : 170);
    this.scene.add(this.domeLayer.group);
    // rastros de esteira: menos marcas guardadas nos presets leves
    this.trackMarks = new TrackMarks(opts.profile.maxEffects > 60 ? 3000 : 1200);
    this.scene.add(this.trackMarks.mesh);
    this.scene.add(this.towedCrew.group);
    this.projectiles = new Projectiles(this.effects, opts.profile.maxEffects > 60 ? 80 : 40, opts.profile.maxEffects > 60 ? 140 : 60);
    this.scene.add(this.projectiles.group);
    // no jogo normal o campo guarda só as marcas que ficam (`Effects.scar`); na época, também as crateras das granadas
    this.effects.craters = new CraterField(opts.profile.maxEffects > 100 ? (this.isEpoch ? 240 : 120) : this.isEpoch ? 90 : 50, (x, z) => this.surfaceHeight(x, z), SKY.sunDir);
    this.scene.add(this.effects.craters.mesh);
    if (this.isEpoch) {
      this.projectiles.onIncoming = (to, seconds) => audio.incoming(to.x, to.z, seconds);
    }

    this.selectionBox = document.createElement('div');
    this.selectionBox.className = 'selection-box';
    this.selectionBox.style.display = 'none';
    document.body.appendChild(this.selectionBox);

    this.touch = new TouchGestures(
      {
        tap: (x, y, double) => this.onTouchTap(x, y, double),
        longPress: (x, y) => this.onTouchLongPress(x, y),
        // Mobile Update (28/12): o chão fica preso no dedo; arrastar solta o acompanhamento da visão aproximada
        pan: (dx, dy, x, y) => {
          this.touchDrag(x - dx, y - dy, x, y);
          this.letGo();
        },
        pinch: (scale, rot, dx, dy, x, y) => {
          if (scale !== 1) this.intro = null;
          // acompanhando uma tropa de perto, o centro continua nela: só solta com um arrasto de verdade
          if (this.follow !== null && Math.hypot(dx, dy) > 3) this.letGo();
          if (this.follow !== null) {
            if (scale !== 1) this.cameraCtl.zoom(1 / scale);
            if (rot) this.cameraCtl.rotate(rot);
            return;
          }
          const r = this.view();
          this.cameraCtl.pinch(1 / scale, rot, r.nx(x - dx), r.ny(y - dy), r.nx(x), r.ny(y));
        },
        hold: () => this.cameraCtl.stopGlide(),
        fling: (vx, vy) => {
          if (useSettingsStore.getState().reducedMotion || prefersReducedMotion()) return;
          this.cameraCtl.glide(vx, vy, this.view().h / 2);
        },
        box: (x0, y0, x1, y1, done) => this.onTouchBox(x0, y0, x1, y1, done),
        press: (on, x, y) => this.showHold(on, x, y),
        tapBox: () => this.mode.kind === 'normal' && !this.tapOrdered,
        grab: (x, y) => this.grabGhost(x, y),
        carry: (x, y, done) => this.carryGhost(x, y, done),
        cancel: () => {
          this.selectionBox.style.display = 'none';
          this.carry = null;
          // um segundo dedo no meio do traço: ele é para mover o mapa, o traço recomeça depois
          if (this.zoneStroke) {
            this.zoneStroke = null;
            this.refreshZone();
          }
          if (this.roadStroke) {
            this.roadStroke = null;
            this.refreshRoad();
          }
        },
      },
      () => this.touchTool === 'box',
    );
    this.battleOp = opts.battle?.opId ?? null;
    // batalha: a câmera entra do alto e desce até a base avançada (curto; nada com movimento reduzido)
    if (this.battleOp !== null && !useSettingsStore.getState().reducedMotion && !prefersReducedMotion()) {
      this.intro = { from: this.cameraCtl.distance * 2.4, to: this.cameraCtl.distance, t: 0 };
      this.cameraCtl.distance = this.intro.from;
    }
    this.bindInput();
    // o áudio (desbloqueio, ambiente e música) pertence ao teatro; a batalha só toca efeitos
    if (this.battleOp === null) this.bindAudio();
    this.resize();
    this.setupPerf();
    this.setupAgenda();
    useHudStore.setState({
      mySlot: this.mySlot,
      events: [],
      selectedUnits: [],
      selectedBuilding: null,
      inspected: null,
      selectedCitizens: null,
      mode: { kind: 'normal' },
      touchUi: isTouchDevice(),
      touchTool: 'select',
      touchAdditive: false,
    });

    this.unsubscribe = client.on((msg) => {
      if (msg.t === 'snapshot') {
        if (this.battleOp === null ? !msg.scope : msg.scope === 'battle' && msg.opId === this.battleOp) {
          const t0 = performance.now();
          this.onSnapshot(msg);
          const ms = performance.now() - t0;
          this.appliedMs += ms;
          perfProbe.state(ms);
        }
      } else if (msg.t === 'cmd_rejected' && this.hudActive) {
        this.settlePlaced(Infinity);
        useHudStore.getState().pushEvent({ tick: this.snapshot?.tick ?? 0, text: msg.reason, tone: 'warn' });
        audio.ui('error');
      }
    });
    if (initial) this.onSnapshot(initial);
    this.prewarm();
    if (this.battleOp === null && match.mode === 'skirmish' && useOpeningStore.getState().on) void this.loadAide();
    this.raf = requestAnimationFrame(this.frame);
    // miniaturas 3D dos botões: logo depois do primeiro quadro, para não atrasar a entrada
    window.setTimeout(() => {
      if (this.disposed || this.battleOp !== null) return;
      // poucas por quadro e sem esperar a placa de vídeo (19/12): a entrada na partida não trava
      this.makeThumbs();
    }, 50);
  }

  private makeThumbs(): void {
    renderThumbnails(this.renderer, this.mySlot, () => !this.disposed, this.epochStyles[this.mySlot] ?? null, () => !this.open)
      .then((thumbs) => {
        if (this.disposed) return;
        useHudStore.getState().set({ thumbs });
        releaseThumbnails(thumbs);
      })
      .catch((err: unknown) => console.warn('Miniaturas indisponíveis', err))
      .finally(() => (this.thumbsReady = true));
  }

  // ------------------------------------------------------------ abertura (28/12)

  /** A cena já pode aparecer. Até lá a tela de carregamento cobre tudo e a partida se prepara por trás (`tryOpen`). */
  private open = false;
  private openers: (() => void)[] = [];
  /** Programas de vídeo ainda compilando: nada é desenhado, porque o primeiro desenho pararia a página até o último ficar pronto. */
  private holdDraw = false;
  private thumbsReady = false;
  private bushesReady = false;
  /** Tempo de quadro desde o primeiro desenho; uma pausa longa conta pouco, senão o prazo vencia com o trabalho por fazer. */
  private coveredMs = 0;

  get isOpen(): boolean {
    return this.open;
  }

  /** Avisa quando a cena pode aparecer (na hora, se já pode). Devolve quem cancela o aviso. */
  whenOpen(cb: () => void): () => void {
    if (this.open) {
      cb();
      return () => undefined;
    }
    this.openers.push(cb);
    return () => (this.openers = this.openers.filter((x) => x !== cb));
  }

  /** Descobre a cena quando o trabalho de uma vez só acabou (modelos, ensaio, miniaturas, arbustos) ou o prazo venceu. */
  private tryOpen(interval: number): void {
    if (this.open || this.holdDraw) return;
    // na batalha local não há miniaturas
    const done = this.snapshot && !this.rehearsal && !this.models.pending && (this.thumbsReady || this.battleOp !== null) && this.bushesReady && this.aideDone() && interval < 50;
    this.coveredMs += Math.min(interval, 250);
    // o prazo geral não vale para os rostos: eles têm o próprio (até a 3.10.1, a internet do celular os deixava de fora)
    if (!done && (this.coveredMs < OPEN_LIMIT_MS || !this.aideDone())) return;
    this.open = true;
    for (const cb of this.openers.splice(0)) cb();
  }

  private countries: string;
  /**
   * Virada de era da Grande Guerra: as mesmas vagas com os países de 1939. Fardas, veículos e aviões trocam no próximo
   * snapshot (a chave do modelo muda com o país) e as miniaturas são refeitas; os prédios com modelo
   * de 1939 também trocam (`BuildingVisual.outdated`). Terreno e casas ficam.
   */
  setCountries(players: readonly { slot: number; countryId: string }[]): void {
    const list = countriesBySlot(players);
    if (list.join() === this.countries) return;
    this.countries = list.join();
    setEpochArmies(list);
    this.makeThumbs();
    // o cessar-fogo e o filme dão tempo de montar as tropas de 1939 antes da trégua acabar
    for (const slot of this.modelEras.keys()) this.queueModels(slot, this.modelEras.get(slot)!);
  }

  // ------------------------------------------------------------ cena

  private setupScene(W: number, H: number): void {
    // céu com nuvens, neblina de distância no tom do horizonte e reflexos vindos do céu
    // mapa Deserto (1.8.41): céu de poeira dourada, sol quente e chão que rebate luz (`desertScape.ts`)
    const desertSky = this.map.kind === 'desert' && !this.opts.battle;
    // Grande Guerra (23/12): céu fechado e tudo com menos cor (`gradeGlsl`); no jogo normal, 0 e nada muda
    const epoch = this.isEpoch;
    epochUniforms.uEpoch.value = epoch ? 1 : 0;
    const theme = desertSky ? DESERT_SKY : epoch ? EPOCH_SKY : null;
    applySkyTheme(theme ?? undefined);
    this.sky = createSky(480);
    this.scene.add(this.sky);
    this.scene.background = SKY.haze;
    this.scene.fog = new THREE.Fog(SKY.haze, theme?.fogNear ?? 150, theme?.fogFar ?? 470);
    // do tamanho do mapa que a sonda vai pôr no lugar: tamanho diferente é outra variante de todos os shaders, e a troca
    // recompilaria tudo no meio do jogo (26/12)
    this.lightFromSky();
    weatherUniforms.uGrime.value = grimeTexture(this.opts.profile.terrain === 'high' ? 512 : 256);
    weatherUniforms.uPanes.value = windowTexture();
    this.hemi = theme ? new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, 0.9) : new THREE.HemisphereLight('#c9dcec', '#5b5340', 0.85);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(SKY.sunColor, 2.6);
    this.sun = sun;
    sun.position.set(W / 2 + SKY.sunDir.x * 120, SKY.sunDir.y * 120, H / 2 + SKY.sunDir.z * 120);
    sun.target.position.set(W / 2, 0, H / 2);
    sun.castShadow = this.opts.shadows;
    // Ultra+ pede 8192; limitado ao máximo que a placa suporta
    const shadowSize = Math.min(this.opts.profile.shadowMapSize, this.renderer.capabilities.maxTextureSize);
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    const sc = sun.shadow.camera;
    sc.left = -W * 0.75;
    sc.right = W * 0.75;
    sc.top = H * 0.75;
    sc.bottom = -H * 0.75;
    sc.near = 10;
    sc.far = 260;
    // volume de sombra acompanha a câmera (mais nitidez onde o jogador olha)
    if (this.opts.shadows) this.shadowFollow = new ShadowFollow(sun, SKY.sunDir, Math.max(W, H) * 0.75);
    sun.shadow.bias = -0.0006;
    // Ultra: penumbra mais suave (filtro PCF mais largo)
    if (this.opts.profile.ultra) sun.shadow.radius = 2.5;
    // Ultra+: mapa mais denso permite penumbra mais larga sem perder o contato com o chão
    if (this.opts.profile.cinematic) {
      sun.shadow.radius = 4;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun, sun.target);
    // clima pelos países da partida (neve se todos forem da Europa), chuva e dia e noite
    this.weather = new WeatherSystem(this.scene, sun, this.hemi!, this.climate, this.map.seed, this.opts.profile.terrain === 'low', {
      lightning: (x, z) => {
        this.effects.light(new THREE.Vector3(x, 30, z), '#d6e4ff', 900, 160, 0.22);
        const d = Math.hypot(x - this.cameraCtl.target.x, z - this.cameraCtl.target.z);
        audio.thunder(Math.min(4, d / 22), THREE.MathUtils.clamp(1 - d / 60, 0, 1));
      },
    });
    this.scene.add(this.weather.group);
    // mapa do tipo Deserto: tons áridos no teatro (as batalhas locais usam o bioma da região)
    const tint = this.opts.battle?.biome ? BIOME_TINT[this.opts.battle.biome] : this.map.kind === 'desert' ? BIOME_TINT.arid : undefined;
    this.terrain = buildTerrain(this.map, this.opts.profile.terrain, this.opts.profile.reflections, this.opts.profile.ultra, this.opts.profile.cinematic, tint, this.opts.profile.waterWaves, desertSky);
    this.scene.add(this.terrain.group);
    this.sharpenTextures(this.terrain.group);
    // modelos do Nature Kit chegam depois; até lá, vegetação procedural
    this.terrain
      .upgrade((obj) => this.precompile(obj))
      .then(() => {
        this.sharpenTextures(this.terrain.group);
        this.compilingUntil = performance.now() + 1500;
      })
      .catch((err: unknown) => console.warn('Nature Kit indisponível', err))
      .finally(() => (this.bushesReady = true));
  }

  // ------------------------------------------------------------ snapshots

  /** Altura aproximada do terreno (mesma regra do TerrainFactory, sem o ruído). */
  private groundHeight(x: number, z: number): number {
    // a mesma conta da malha do terreno, com as montanhas (relief.ts)
    // profundidade da montanha pelo terreno do começo; a altura usa o de agora: no túnel (estrada sobre rocha) fica no
    // nível da estrada, por baixo da malha da montanha, e as tropas lá dentro somem de vista (23/11)
    this.relief ??= mountainDepth({ ...this.map, terrain: this.baseTerrain });
    return reliefHeight(this.map, this.relief, x, z);
  }
  /** Arquitetura regional (16/12): só no mapa Deserto, uma tradição inteira por nação (`models/desertStyle.ts`). */
  /** Estágio e estilo da arquitetura evolutiva de um prédio (casa, residencial, fazenda, escola); null nos outros. */
  private archOf(b: BuildingSnapshot): { stage: number; style: ArchStyle } | null {
    if (!isArchType(b.type)) return null;
    const stage = b.arch ?? 2;
    return { stage, style: archEffectiveStyle(b.cx, b.cy, stage, b.style) };
  }

  /** Dados do cartão Arquitetura de um prédio próprio selecionado. */
  private archSelection(b: BuildingSnapshot, renovating: boolean, s: Snapshot): NonNullable<SelectedBuildingInfo['arch']> {
    const a = this.archOf(b)!;
    // os prédios do mesmo tipo na mesma cidade, para "aplicar à cidade"
    // (cada prédio pertence à sede mais próxima, como na regra: `citySeat`)
    const own = [...this.buildings.values()].filter((t) => t.snap.owner === b.owner && !t.snap.remembered).map((t) => ({ ...t.snap, owner: t.snap.owner, cell: { cx: t.snap.cx, cy: t.snap.cy } }));
    const seat = citySeat(own, b.owner, b.type, { cx: b.cx, cy: b.cy });
    const cityIds: number[] = [];
    for (const o of own) if (o.type === b.type && citySeat(own, b.owner, o.type, o.cell) === seat) cityIds.push(o.id);
    return {
      stage: a.stage,
      style: a.style,
      chosen: !!b.style,
      parts: b.archParts ?? null,
      era: s.players.find((p) => p.slot === b.owner)?.era ?? 1,
      renovating,
      cityIds,
    };
  }

  /** Arquitetura evolutiva (18/12): troca o estilo de um ou vários prédios próprios (o servidor confere tudo). */
  setArchStyle(buildingIds: number[], style: ArchStyle): void {
    if (buildingIds.length) this.send({ type: 'set_style', buildingIds: buildingIds.slice(0, 60), style });
  }

  /** Jeito local de construir do dono: a tradição do Deserto ou, na Grande Guerra, a região do país. */
  private localStyle(owner: number): LocalStyle | null {
    return this.epochStyles[owner] ?? this.desertTradition(owner);
  }
  private epochStyles: (EpochStyle | null)[] = [];
  /** Segunda Guerra em curso (a virada vale para todos os países ao mesmo tempo): decide os sons. */
  private get war39(): boolean {
    return this.isEpoch && unitModelKey('tank', 1, this.mySlot) === 'tank~w2';
  }
  /** Partida da Grande Guerra: visual de época, com menos cor. */
  get isEpoch(): boolean {
    return this.epochStyles.some((e) => e);
  }
  private desertTradition(owner: number): DesertTradition | null {
    return this.map.kind === 'desert' && owner >= 0 ? traditionFor(owner) : null;
  }
  /** Profundidade das montanhas (calculada uma vez: rocha e minério não mudam na partida). */
  private relief: Uint8Array | null = null;
  /** Ouvintes do canvas que ficam até o fim (contexto perdido/restaurado); soltos no `dispose` (15/12, vazamento). */
  private readonly guard: ContextGuard;

  /**
   * Chão desenhado (16/12, 1.8.38): a altura exata da malha do terreno, com a costa e o leito das estradas
   * (`render/roadBed.ts`). Estrada, trânsito e veículos na estrada assentam nela; dentro do túnel segue a conta antiga,
   * no nível da estrada por baixo da montanha (a borda é do chão desenhado: a pista chega inteira à boca, 24/12).
   */
  private surfaceHeight(x: number, z: number): number {
    if (!this.terrain) return this.groundHeight(x, z);
    if (this.tunnelCells.size) {
      const cs = this.map.cellSize;
      const W = this.map.width;
      const e = 1e-4;
      const inside = (px: number, pz: number): boolean => {
        const cx = Math.floor(px / cs);
        const cy = Math.floor(pz / cs);
        return cx >= 0 && cy >= 0 && cx < W && cy < this.map.height && this.tunnelCells.has(cy * W + cx);
      };
      if (inside(x - e, z - e) && inside(x + e, z - e) && inside(x - e, z + e) && inside(x + e, z + e)) return this.groundHeight(x, z);
    }
    return this.terrain.heightAt(x, z);
  }

  /**
   * Chão dos veículos (14/12, `render/vehicleMotion.ts`): a mesma altura do terreno desenhado (lama afunda, costa
   * desce) e a superfície da célula (estrada lisa, lama, grama ou terra seca, que levanta mais poeira).
   */
  private readonly vehicleGround: VehicleGround = {
    // (14/12) dentro da laje da fábrica o veículo anda sobre ela, não afundado no concreto
    height: (x, z) => {
      const cs = this.map.cellSize;
      const cx = Math.floor(x / cs);
      const cy = Math.floor(z / cs);
      const onRoad = cx >= 0 && cy >= 0 && cx < this.map.width && cy < this.map.height && this.map.terrain[cy * this.map.width + cx] === T.Road;
      const h = onRoad ? this.surfaceHeight(x, z) : this.groundHeight(x, z);
      for (const f of this.factorySlabs) if (Math.abs(x - f.x) < FACTORY_SLAB_HALF && Math.abs(z - f.y) < FACTORY_SLAB_HALF) return h + FACTORY_SLAB_TOP;
      return h;
    },
    surface: (x, z) => {
      const cs = this.map.cellSize;
      const cx = Math.min(this.map.width - 1, Math.max(0, Math.floor(x / cs)));
      const cy = Math.min(this.map.height - 1, Math.max(0, Math.floor(z / cs)));
      const t = this.map.terrain[cy * this.map.width + cx];
      if (t === T.Road) return 'road';
      if (t === T.Mud) return 'mud';
      if (this.map.kind === 'desert' || this.opts.battle?.biome === 'arid' || t === T.Fertile) return 'dry';
      return 'grass';
    },
  };

  /** Centros das fábricas de veículos (laje onde os veículos novos andam ao sair). */
  private factorySlabs: { x: number; y: number }[] = [];

  /** Liga um visual de tropa ao chão e aos efeitos (veículos: suspensão, poeira; ver `UnitVisual.ground`). */
  /** Ninhos prontos e à vista: a dupla entra em posição, de costas para o próprio Centro de Comando. */
  private syncNests(buildings: readonly BuildingSnapshot[]): void {
    if (!this.nests && !buildings.some((b) => b.type === 'mg_nest')) return;
    this.nests ??= new NestCrews(this.scene, (v) => this.wireUnit(v));
    this.nests.begin();
    for (const b of buildings) {
      if (b.type !== 'mg_nest' || b.progress < 1 || b.remembered) continue;
      const cs = this.map.cellSize;
      const [x, y] = [(b.cx + 0.5) * cs, (b.cy + 0.5) * cs];
      const hq = buildings.find((h) => h.type === 'hq' && h.owner === b.owner);
      // sem o Centro de Comando à vista, olha para o meio do mapa
      const rest = hq ? Math.atan2(b.cy - hq.cy - 1, b.cx - hq.cx - 1) : Math.atan2(this.map.height / 2 - b.cy, this.map.width / 2 - b.cx);
      this.nests.keep(b.id, b.owner, b.owner === this.mySlot, x, y, rest);
    }
    this.nests.end();
  }

  /** Para onde fica o mar em volta de um Canhão de Costa (ângulo da simulação). */
  private seaward(cx: number, cy: number): number {
    const W = this.map.width;
    let x = 0;
    let y = 0;
    for (let dy = -6; dy <= 7; dy++)
      for (let dx = -6; dx <= 7; dx++) {
        const [px, py] = [cx + dx, cy + dy];
        if (px < 0 || py < 0 || px >= W || py >= this.map.height || this.map.terrain[py * W + px] !== T.Water) continue;
        const d = Math.hypot(dx - 0.5, dy - 0.5) || 1;
        x += (dx - 0.5) / (d * d);
        y += (dy - 0.5) / (d * d);
      }
    return x || y ? Math.atan2(y, x) : 0;
  }

  /** Navio de outra nação mais perto de um Canhão de Costa, entre os que o jogador vê (submarino mergulhado não conta). */
  private shipNear(at: THREE.Vector3, owner: number): { x: number; y: number } | null {
    let best: THREE.Vector2 | null = null;
    let bestD = BUILDINGS.coast_gun.weapon!.range * 1.25;
    for (const u of this.units.values()) {
      const def = UNITS[u.snap.type];
      if (!def.naval || def.submarine || u.snap.owner === owner) continue;
      const p = u.visual.renderPos;
      const d = Math.hypot(p.x - at.x, p.y - at.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** Canhões de Costa prontos e à vista: a peça entra no poço, virada para o mar. */
  private syncCoast(buildings: readonly BuildingSnapshot[]): void {
    if (!this.coast && !buildings.some((b) => b.type === 'coast_gun')) return;
    this.coast ??= new CoastGuns(this.scene, (l, owner) => {
      const parts = layerMeshes(l, owner);
      // material das máquinas: o dos prédios suja de terra o que está perto de y = 0, e o tubo tem a origem no próprio eixo
      for (const m of parts) if (m.userData.layer === 'body') m.material = eraUnitBodyMaterial(1, true);
      return parts;
    }, this.towedCrew);
    this.coast.begin();
    for (const b of buildings) {
      if (b.type !== 'coast_gun' || b.progress < 1 || b.remembered) continue;
      const at = this.buildings.get(b.id)?.visual.group.position;
      if (at) this.coast.keep(b.id, b.owner, at, this.seaward(b.cx, b.cy), epochArmyOf(b.owner, this.airLayer.eras[b.owner] ?? 1)?.war ?? 1);
    }
    this.coast.end();
  }

  /** Bases de foguetes de 1939 prontas e à vista: a carreta e o V-2 que espera nela. */
  private syncRockets(s: Snapshot): void {
    const war2 = (owner: number) => epochArmyOf(owner, this.airLayer.eras[owner] ?? 1)?.war === 2;
    const sites = s.buildings.filter((b) => b.type === 'missile_silo' && b.progress >= 1 && !b.remembered && war2(b.owner));
    if (!this.rocketPads && !sites.length) return;
    this.rocketPads ??= new RocketPads(this.scene);
    this.rocketStock = new Map((s.air?.silos ?? []).map((x) => [x.id, x.missiles]));
    this.rocketPads.begin();
    for (const b of sites) {
      const at = this.buildings.get(b.id)?.visual.group.position;
      if (at) this.rocketPads.keep(b.id, b.owner, at);
    }
    this.rocketPads.end();
  }

  /** Arame farpado pronto e à vista: liga as células vizinhas. */
  private syncWire(buildings: readonly BuildingSnapshot[]): void {
    const own = buildings.filter((b) => b.type === 'barbed_wire' && b.progress >= 1);
    if (!this.wires) {
      if (!own.length) return;
      this.wires = new WireLayer();
      this.scene.add(this.wires.group);
    }
    this.wires.set(
      own.flatMap((b) => {
        const at = this.buildings.get(b.id)?.visual.group.position;
        return at ? [{ cx: b.cx, cy: b.cy, owner: b.owner, x: at.x, y: at.y, z: at.z }] : [];
      }),
    );
  }

  /** Coloca arame da última célula até a do cursor, em linha contínua (o botão está apertado). */
  private wireMove(): void {
    const from = this.wireStroke;
    const to = this.ghostCell;
    if (!from || !to || this.mode.kind !== 'place' || (from.cx === to.cx && from.cy === to.cy)) return;
    const type = this.mode.buildingType;
    const n = Math.min(40, Math.max(Math.abs(to.cx - from.cx), Math.abs(to.cy - from.cy)));
    for (let i = 1; i <= n; i++) {
      const cell = { cx: Math.round(from.cx + ((to.cx - from.cx) * i) / n), cy: Math.round(from.cy + ((to.cy - from.cy) * i) / n) };
      if (!this.localPlacementError(type, cell)) this.send({ type: 'build', buildingType: type, ...cell });
    }
    this.wireStroke = { ...to };
  }

  private wireUnit(visual: UnitVisual): void {
    visual.treadMarks = this.trackMarks;
    visual.ground = this.vehicleGround;
    visual.dust = (x, y, z, strength, mud, back) => this.effects.vehicleDust(x, y, z, strength, mud, back);
    visual.smoke = (x, y, z, strength) => this.effects.funnelSmoke(x, y, z, strength);
    visual.vapor = (x, y, z, strength) => this.effects.vapor(x, y, z, strength);
    visual.fumes = (x, y, z, vx, vz, strength) => this.effects.exhaust(x, y, z, vx, vz, strength);
    // areia do Deserto (1.8.43): sulcos, pisadas e a areia levantada pelos passos
    const sand = this.terrain?.sand ?? null;
    visual.sand = sand;
    visual.kick = sand ? (x, y, z, k) => this.effects.sandStep(x, y, z, k) : null;
  }

  /** Depósitos esgotados já conhecidos (as pedras ficam gastas e a prévia recusa coleta nova ali). */
  private readonly depletedSeen = new Set<number>();

  private markDepleted(ids: readonly number[] | undefined): void {
    if (!ids?.length) return;
    let fresh = false;
    for (const id of ids) {
      if (this.depletedSeen.has(id)) continue;
      this.depletedSeen.add(id);
      const d = this.deposits.deposits[id];
      if (d) d.remaining = 0;
      fresh = true;
    }
    if (!fresh) return;
    const cs = this.map.cellSize;
    const w = this.map.width;
    const depleted = (x: number, z: number): boolean => {
      const cx = Math.floor(x / cs);
      const cy = Math.floor(z / cs);
      if (cx < 0 || cy < 0 || cx >= w || cy >= this.map.height) return false;
      return this.depletedSeen.has(this.deposits.cellDeposit[cy * w + cx] ?? -1);
    };
    if (this.terrain.markDepleted(depleted)) this.shadowDirty = true;
  }

  /**
   * Pontas da caravana (QG do dono e a prefeitura atendida) como docas: o caminhão estaciona na vaga de carga colada a
   * cada uma em vez de entrar no prédio (14/12, `render/caravanDock.ts`).
   */
  private caravanDocks(buildings: readonly BuildingSnapshot[], owner: number, cityId: number): Dock[] {
    const cs = this.map.cellSize;
    const out: Dock[] = [];
    for (const b of buildings) {
      if (!((b.type === 'hq' && b.owner === owner) || b.id === cityId)) continue;
      const size = sizeOf(b);
      // estradas coladas ao prédio (inclusive na quina), como o `roadRing` da simulação
      const roads: { x: number; y: number }[] = [];
      for (let dy = -1; dy <= size; dy++)
        for (let dx = -1; dx <= size; dx++) {
          if (dx >= 0 && dx < size && dy >= 0 && dy < size) continue;
          const cx = b.cx + dx;
          const cy = b.cy + dy;
          if (cx < 0 || cy < 0 || cx >= this.map.width || cy >= this.map.height) continue;
          if (this.map.terrain[cy * this.map.width + cx] === T.Road) roads.push({ x: (cx + 0.5) * cs, y: (cy + 0.5) * cs });
        }
      out.push({ x: (b.cx + size / 2) * cs, y: (b.cy + size / 2) * cs, half: (size * cs) / 2, cell: cs, roads, free: this.bayFree });
    }
    return out;
  }

  /** Chão livre para a baia do caminhão (sem água, estrada, lote do zoneamento nem prédio). */
  private readonly bayFree = (x: number, y: number): boolean => {
    const cs = this.map.cellSize;
    const cx = Math.floor(x / cs);
    const cy = Math.floor(y / cs);
    if (cx < 0 || cy < 0 || cx >= this.map.width || cy >= this.map.height) return false;
    const i = cy * this.map.width + cx;
    const t = this.map.terrain[i];
    if (t === T.Water || t === T.Road || this.lotCells.has(i)) return false;
    for (const tb of this.buildings.values()) {
      const b = tb.snap;
      const size = sizeOf(b);
      if (cx >= b.cx && cy >= b.cy && cx < b.cx + size && cy < b.cy + size) return false;
    }
    return true;
  };

  private onSnapshot(msg: SnapshotMsg): void {
    const s = msg.s;
    // fração do trecho desenhada neste instante: quem já existe parte daqui (não do destino anterior), sem salto
    const a0 = this.clock.alpha(performance.now(), this.paused, this.speed);
    for (const p of s.players) if (this.modelEras.get(p.slot) !== (p.era ?? 1)) this.queueModels(p.slot, p.era ?? 1);
    if ((s.trade || s.caravans) && this.hudActive) {
      if (s.trade) useHudStore.getState().set({ trade: s.trade });
      // caravanas internas usam o mesmo caminhão dos comboios rodoviários
      const caravans = (s.caravans ?? [])
        .filter((c) => c.state !== 'destroyed')
        .map((c) => ({ id: CARAVAN_ID_BASE + c.id, mode: 'caravan' as const, state: c.state === 'moving' ? ('moving' as const) : ('loading' as const), x: c.x, y: c.y, heading: c.heading, seller: c.owner, buyer: c.owner, docks: this.caravanDocks(s.buildings, c.owner, c.cityId) }));
      this.cargo.update(a0, [...(s.trade?.shipments ?? []), ...caravans], this.cameraCtl.target, (slot) => s.players.find((p) => p.slot === slot)?.era ?? 1);
      const mine = (s.caravans ?? []).filter((c) => c.owner === this.mySlot).map((c) => ({ cityId: c.cityId, state: c.state, to: c.to, income: c.income, waitSeconds: c.waitSeconds }));
      if (JSON.stringify(mine) !== JSON.stringify(useHudStore.getState().caravans)) useHudStore.getState().set({ caravans: mine });
    }
    if (s.air) {
      if (this.hudActive) useHudStore.getState().set({ air: s.air });
      this.airLayer.era = s.players.find((p) => p.slot === this.mySlot)?.era ?? 1;
      for (const p of s.players) this.airLayer.eras[p.slot] = p.era ?? 1;
      for (const a of s.air.aircraft) {
        const m = a.state === 'building' ? this.airLayer.nextModel(a) : null;
        if (m) {
          this.models.want(m.key, m.build);
          this.models.first(m.key);
        }
      }
      this.airLayer.update(s.air, s.tick, a0);
      this.syncDrones(s.air.drones ?? []);
      // sobrevoo: quando a formação entra no mapa (própria ou inimiga à vista) e de novo sempre que passa perto da
      // câmera; o bombardeiro tem o próprio ronco
      const now = performance.now() / 1000;
      const cam = this.cameraCtl.target;
      for (const f of s.air.flights) {
        const last = this.heardFlights.get(f.id);
        if (f.plane === 'zeppelin') {
          // os motores soam em laço (`updateEngineSound`); o inimigo se anuncia uma vez, de qualquer parte do mapa
          if (last === undefined && f.owner !== this.mySlot) audio.playWide('zeppelin_pass', f.x, f.y, 0.35);
          this.heardFlights.set(f.id, now);
          continue;
        }
        const near = Math.hypot(f.x - cam.x, f.y - cam.z) < 16;
        if (last === undefined || (near && now - last > (f.plane === 'bomber' ? (this.airLayer.bomberSound(f.owner, false) === 'b17' ? 12 : 9) : f.plane === 'recon' && this.airLayer.vintage(f.owner) ? 12 : 6))) {
          this.heardFlights.set(f.id, now);
          const old = this.airLayer.vintage(f.owner);
          // aviões de 1914 têm um som para a saída da pista e outro para o sobrevoo
          const off = last === undefined && this.airLayer.takingOff(f.id);
          const sound = f.plane === 'bomber' ? this.airLayer.bomberSound(f.owner, off) : !old ? 'jet' : f.plane === 'recon' ? this.airLayer.reconSound(f.owner, off) : f.plane !== 'fighter' ? 'jet' : this.airLayer.fighterSound(f.owner, off);
          audio.playAt(sound, f.x, f.y);
        }
      }
      if (this.heardFlights.size > 64) for (const id of this.heardFlights.keys()) if (!s.air.flights.some((f) => f.id === id)) this.heardFlights.delete(id);
      // drones passando perto da câmera: o zumbido da hélice com o Doppler (o pilotado já tem o som de bordo)
      for (const d of s.air.drones ?? []) {
        if (d.id === this.fpv.droneId) continue;
        const key = -d.id;
        const last = this.heardFlights.get(key);
        if (Math.hypot(d.x - cam.x, d.y - cam.z) < 18 && (last === undefined || now - last > 7)) {
          this.heardFlights.set(key, now);
          audio.playAt('drone_pass', d.x, d.y);
        }
      }
    }
    // KNPS-03: o servidor manda um snapshot extra no tick em que a ordem do jogador é aplicada; a interpolação usa a
    // distância real em ticks entre os dois (50 ms ou 100 ms), não um intervalo fixo
    const prevTick = this.snapshot?.tick;
    if (prevTick !== undefined && s.tick > prevTick) this.snapshotInterval = Math.min(400, (s.tick - prevTick) * this.tickMs);
    this.snapshot = s;
    this.markDepleted(s.depleted);
    this.applyZoning(s.zoning);
    this.simSeconds = s.tick / TICK_RATE;
    if (Math.abs(this.clockSeconds - this.simSeconds) > 3) this.clockSeconds = this.simSeconds;
    this.mineLayer.update(s.mines ?? []);
    if (this.hudActive) {
      const v = s.victory ?? [];
      const cur = useHudStore.getState().victory;
      if (JSON.stringify(v) !== JSON.stringify(cur)) useHudStore.getState().set({ victory: v });
    }
    if (s.territory) {
      this.territory = decodeTerritory(s.territory);
      this.bordersDirty = true;
    }
    // estradas conhecidas (as alheias só depois de vistas): chegam com o território ou quando mudam
    if (s.territory || s.roads) this.applyRoads(s.roads ?? [], s.highways ?? []);
    this.snapshotAt = performance.now();
    this.paused = msg.paused;
    this.pausedBy = msg.pausedBy;
    this.speed = msg.speed;
    this.effects.shotRate = msg.speed;
    this.clock.arrive(this.snapshotAt, this.snapshotInterval, this.speed);
    if (this.snapshotAt < this.hudEagerUntil) this.hudFresh = true;

    const seen = new Set<number>();
    for (const u of s.units) {
      seen.add(u.id);
      let t = this.units.get(u.id);
      if (!t) {
        const visual = new UnitVisual(u.id, u.type, u.owner, u.owner === this.mySlot, u.era ?? 1);
        this.wireUnit(visual);
        const p = new THREE.Vector2(u.x, u.y);
        t = { visual, prev: p.clone(), curr: p.clone(), prevFacing: u.facing, currFacing: u.facing, snap: u };
        visual.renderPos.copy(p);
        visual.facing = u.facing;
        this.scene.add(visual.group);
        this.units.set(u.id, t);
      } else {
        // parte de onde a tropa estava (fração a0 do trecho anterior, calculada pelo relógio no instante da chegada,
        // não pela posição do último quadro, para FPS baixo não acumular atraso) e vai ao destino novo
        t.prev.lerp(t.curr, a0);
        t.prevFacing = lerpAngle(t.prevFacing, t.currFacing, a0);
        t.curr.set(u.x, u.y);
        t.currFacing = u.facing;
        t.snap = u;
        // modernizada numa era que troca o veículo (ex.: Lança-Foguetes do Futuro Próximo): refaz o modelo
        if (unitModelKey(u.type, u.era ?? 1, u.owner) !== t.visual.modelKey) {
          const old = t.visual;
          const visual = new UnitVisual(u.id, u.type, u.owner, u.owner === this.mySlot, u.era ?? 1);
          this.wireUnit(visual);
          visual.renderPos.copy(old.renderPos);
          visual.facing = old.facing;
          old.dispose();
          this.scene.add(visual.group);
          t.visual = visual;
        }
      }
      t.visual.setEquipment(u.mods ?? [], !!u.refit);
    }
    // unidades destruídas neste snapshot caem/tombam antes de sumir; as que só saíram da visão somem
    const killed = new Set<number>();
    for (const e of s.events) if (e.type === 'destroyed' && e.entity === 'unit') killed.add(e.id);
    for (const [id, t] of this.units) {
      if (!seen.has(id)) {
        if (killed.has(id)) {
          t.visual.beginDeath();
          this.dying.push(t.visual);
        } else t.visual.dispose();
        this.units.delete(id);
        this.selection.delete(id);
      }
    }

    const seenB = new Set<number>();
    const slabs: { x: number; y: number }[] = [];
    this.builtCells = null;
    for (const b of s.buildings) {
      seenB.add(b.id);
      let t = this.buildings.get(b.id);
      // cidade capturada: o edifício muda de dono (cores e anel de seleção são refeitos)
      if (t && t.snap.owner !== b.owner) {
        t.visual.dispose();
        this.buildings.delete(b.id);
        this.selection.delete(b.id);
        t = undefined;
      }
      // virada para 1939: os prédios que têm outro modelo nessa guerra são refeitos (a seleção fica)
      const war = this.isEpoch ? (epochArmyOf(b.owner)?.war ?? 1) : undefined;
      if (t?.visual.outdated(war)) {
        t.visual.dispose();
        this.buildings.delete(b.id);
        t = undefined;
      }
      if (!t) {
        const size = sizeOf(b);
        const center = new THREE.Vector2((b.cx + size / 2) * this.map.cellSize, (b.cy + size / 2) * this.map.cellSize);
        // obra nova sobre uma ruína: o entulho sai
        if (this.collapses.length)
          this.collapses = this.collapses.filter((c) => !c.covers(center.x, center.y, (size * this.map.cellSize) / 2) || (this.endCollapse(c), false));
        const visual = new BuildingVisual(b.id, b.type, b.owner, b.owner === this.mySlot, {
          center,
          cellSize: this.map.cellSize,
          mapWidth: this.map.width,
          claims: b.claims,
          effects: this.opts.profile.maxEffects > 60,
          ultra: this.opts.profile.ultra,
          cinematic: this.opts.profile.cinematic,
          level: b.level,
          spec: b.spec,
          era: s.players.find((p) => p.slot === b.owner)?.era ?? 1,
          ...(war ? { war } : {}),
          tradition: this.localStyle(b.owner),
          arch: this.archOf(b),
          // celular: os detalhes pequenos das melhorias somem mais cedo ao afastar a câmera
          lodDistance: this.opts.profile.terrain === 'low' ? 50 : 80,
          size,
          ...(FACES_ROAD.has(b.type) ? { facing: this.facingFor(b.cx, b.cy, size, s.buildings, b.id) } : {}),
          ...(b.type === 'port' ? { facing: this.waterFacing(b.cx, b.cy, size) } : {}),
          ...(b.type === 'coast_gun' ? { facing: -this.seaward(b.cx, b.cy) } : {}),
          ...(b.type === 'barbed_wire' ? { facing: wireFacing(b.cx, b.cy) } : {}),
        });
        this.scene.add(visual.group, visual.rallyObject);
        if (this.selection.has(b.id)) visual.setSelected(true);
        t = { visual, snap: b };
        this.buildings.set(b.id, t);
        // obra sobre mata (08/11): o servidor derrubou as árvores embaixo; aqui também (se o prédio cair, não voltam)
        const felled: number[] = [];
        for (let y = b.cy; y < b.cy + size; y++)
          for (let x = b.cx; x < b.cx + size; x++) {
            const i = y * this.map.width + x;
            if (this.map.terrain[i] !== T.Forest) continue;
            this.map.terrain[i] = T.Plains;
            this.deposits.cellDeposit[i] = -1;
            this.clearedCells.add(i);
            felled.push(i);
          }
        if (felled.length) this.terrain.repaint(felled);
      } else {
        // construção nossa que acabou de ficar sem energia: som de desligando
        if (b.owner === this.mySlot && b.unpowered === true && t.snap.unpowered !== true) {
          const p = this.positionOf(b.id);
          if (p) audio.powerDown(p.x, p.y);
        }
        t.snap = b;
      }
      t.visual.remembered = b.remembered === true;
      t.visual.setCity(b.city);
      t.visual.setUnpowered(b.owner === this.mySlot && b.unpowered === true);
      t.visual.setProducing(b.queue.length > 0);
      // o modelo da tropa em produção passa à frente na fila: fica pronto antes de ela sair
      const next = b.queue[0]?.unitType;
      if (next && next in UNITS && b.owner === this.mySlot) {
        // no Baixo a fila não monta tudo de véspera: só o que foi pedido (28/12)
        const era = this.modelEras.get(b.owner) ?? 1;
        const key = unitModelKey(next as UnitType, era, b.owner);
        this.models.want(key, () => unitModel(next as UnitType, era, b.owner));
        this.models.first(key);
      }
      if (b.type === 'factory') slabs.push({ x: (b.cx + BUILDINGS.factory.size / 2) * this.map.cellSize, y: (b.cy + BUILDINGS.factory.size / 2) * this.map.cellSize });
      t.visual.setClaims(b.claims);
      // o modelo acompanha o nível e a especialização registrados na simulação
      t.visual.setVariant(b.level, b.spec);
      // arquitetura evolutiva (18/12): estágio público, estilo do dono (ou o sorteado pela posição)
      const arch = this.archOf(b);
      if (arch) t.visual.setArch(arch.stage, arch.style);
      this.queueVisual(t.visual);
      // e a era da nação dona (pública: aparece nas construções)
      t.visual.setEra(s.players.find((p) => p.slot === b.owner)?.era ?? 1);
      if (b.type === 'space_center') t.visual.setLaunch(b.launch, !!s.players.find((p) => p.slot === b.owner)?.satellite);
    }
    if (this.facingDirty) {
      this.facingDirty = false;
      for (const b of s.buildings) {
        const v = FACES_ROAD.has(b.type) && !b.remembered ? this.buildings.get(b.id)?.visual : undefined;
        v?.setFacing(this.facingFor(b.cx, b.cy, sizeOf(b), s.buildings, b.id, v.facing));
      }
    }
    this.factorySlabs = slabs;
    const me = s.players.find((p) => p.slot === this.mySlot);
    // crise: sem comida, os ociosos fazem fila diante da prefeitura
    this.citizens.crisis = !!me?.resources && me.resources.food < 1 && s.tick > 1200;
    this.citizens.sync(
      s.buildings,
      s.buildings.filter((b) => b.owner === this.mySlot && !b.remembered),
      me?.population?.idle ?? 0,
      me?.population?.recruits ?? 0,
      this.lotCells,
    );
    // prédio destruído à vista: desaba em vez de sumir
    const fell = new Set<number>();
    for (const e of s.events) if (e.type === 'destroyed' && e.entity === 'building') fell.add(e.id);
    for (const [id, t] of this.buildings) {
      if (!seenB.has(id)) {
        if (fell.has(id) && !t.visual.remembered && t.snap.progress >= 1) {
          // arame não desaba: as estacas deitam e o resto fica no chão
          if (BUILDINGS[t.snap.type].wire) this.flatWires.add(this.scene, t.visual.detachForCollapse().model, t.visual.group.position, t.visual.group.rotation.y);
          else if (this.opts.profile.destruction) this.collapseBuilding(t);
        }
        t.visual.dispose();
        this.buildings.delete(id);
        this.selection.delete(id);
      }
    }
    this.clearDecorUnderBuildings();
    // a vida ambiente evita as construções (refeito só quando a lista de construções muda)
    const ambientKey = `${s.buildings.length}:${s.buildings.reduce((a, b) => a + b.id, 0)}`;
    if (ambientKey !== this.ambientKey) {
      this.ambientKey = ambientKey;
      this.ambient.setBuildings(s.buildings.map((b) => ({ cx: b.cx, cy: b.cy, size: sizeOf(b) })));
    }
    this.updateSiloHatches(s);
    this.syncNests(s.buildings);
    this.syncWire(s.buildings);
    this.syncCoast(s.buildings);
    this.syncRockets(s);

    this.updateFog();
    if (this.powerGrid.visible) this.refreshPowerGrid();
    for (const e of s.events) this.handleEvent(e);
    if (this.mode.kind === 'place') this.updateGhost();
  }

  /**
   * Tampas dos silos de mísseis: abertas na preparação, armado, contagem final e no começo do voo
   * (o míssil acabou de sair); fechadas no resto do tempo.
   */
  private updateSiloHatches(s: Snapshot): void {
    const open = new Set<number>();
    for (const l of s.air?.launches ?? [])
      if (l.state === 'preparing' || l.state === 'armed' || l.state === 'launching' || (l.state === 'flight' && l.progress < 0.3)) open.add(l.siloId);
    for (const t of this.buildings.values()) if (t.snap.type === 'missile_silo') t.visual.setHatch(open.has(t.snap.id));
    // Submarino Lançador (03/11): a tampa do tubo abre do mesmo jeito
    for (const t of this.units.values()) if (t.snap.type === 'missile_submarine') t.visual.setTubeOpen(open.has(t.snap.id));
  }

  /** Chave do conjunto de construções já aplicado à vegetação (só recalcula quando muda). */
  private decorKey = '';
  /** Estradas construídas pelos jogadores já pintadas no solo. */
  private readonly roadCells = new Set<number>();
  /** Células de rodovia (02/11), desenhadas como pista dupla. */
  private readonly highwayCells = new Set<number>();

  /** Zoneamento do snapshot: lotes à vista, zonas próprias e o que o painel mostra (impostos e cidades). */
  private applyZoning(z: Snapshot['zoning']): void {
    if (!z) return;
    this.lotCells.clear();
    this.myLotCells.clear();
    const stride = lotStrideOf(z);
    for (let k = 0; k + stride - 1 < z.lots.length; k += stride) {
      const cells = z.lots[k + 8]! >= 0 ? [z.lots[k]!, z.lots[k + 8]!] : [z.lots[k]!];
      for (const c of cells) {
        this.lotCells.add(c);
        if (z.lots[k + 1] === this.mySlot) this.myLotCells.add(c);
      }
    }
    this.myZones.clear();
    for (let k = 0; k + 1 < z.zones.length; k += 2) this.myZones.set(z.zones[k]!, z.zones[k + 1]!);
    this.lotLayer.set(z.lots, stride);
    // trânsito: carros conforme o tamanho das cidades (estradas, moradias à vista e lotes do zoneamento)
    this.traffic.setActivity(this.roadCells.size, [...this.buildings.values()].filter((b) => b.snap.type === 'house' || b.snap.type === 'residential').length, Math.floor(z.lots.length / stride));
    this.zoneOverlay.set(z.zones, (i) => this.lotCells.has(i));
    if (this.hudActive) {
      const prev = useHudStore.getState().zoning;
      const next = { tax: z.tax, cities: z.cities };
      if (JSON.stringify(prev) !== JSON.stringify(next)) useHudStore.getState().set({ zoning: next });
    }
  }

  // ------------------------------------------------------------ ferramenta de zoneamento

  /** Arrasto em andamento da ferramenta de zoneamento (retângulo de células). */
  private zoneStroke: { start: { cx: number; cy: number }; end: { cx: number; cy: number } } | null = null;

  /** Abre a ferramenta de zoneamento com o pincel escolhido (setor, apagar ou demolir lote). */
  startZone(brush: ZoneBrush): void {
    this.zoneStroke = null;
    this.roadPreview.set([]);
    this.zoneOverlay.setStrong(true);
    this.setMode({ kind: 'zone', brush, cells: 0, bad: 0, reason: null });
    if (matchMedia('(pointer: coarse)').matches) this.setTouchTool('box');
  }

  /** Por que a célula não aceita o pincel (o que o cliente consegue conferir), ou null. */
  private zoneCellProblem(i: number, brush: ZoneBrush, occupied: Set<number>): string | null {
    if (brush === 'demolish') return this.myLotCells.has(i) ? null : 'Nenhum lote seu aqui';
    if (brush === 'erase') return this.myZones.has(i) && !this.lotCells.has(i) ? null : 'Nenhuma zona sua (sem lote) aqui';
    const kind = ['res', 'com', 'ind'].indexOf(brush);
    if (this.myZones.get(i) === kind && !this.lotCells.has(i)) return 'Já é dessa zona';
    if (this.lotCells.has(i)) return 'Há um lote no lugar: demolir antes de mudar a zona';
    if (this.territory[i] !== this.mySlot) return 'Fora do seu território';
    const t = this.map.terrain[i];
    if (t !== T.Plains && t !== T.Fertile) return 'Zonas só em planície ou solo fértil';
    if (occupied.has(i)) return 'Há uma construção no lugar';
    const W = this.map.width;
    const cx = i % W;
    const cy = Math.floor(i / W);
    const R = ZONING.reach;
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        const j = (cy + dy) * W + cx + dx;
        if (cx + dx >= 0 && cx + dx < W && this.roadCells.has(j) && this.territory[j] === this.mySlot) return null;
      }
    return `Zonas ficam a até ${R} células de uma estrada sua`;
  }

  /** Células do retângulo do arrasto (ou só a célula sob o ponteiro), avaliadas para o pincel atual. */
  private evaluateZone(): { ok: number[]; bad: number; reason: string | null } {
    if (this.mode.kind !== 'zone' || !this.zoneStroke) {
      this.roadPreview.set([]);
      return { ok: [], bad: 0, reason: null };
    }
    const brush = this.mode.brush;
    const W = this.map.width;
    const occupied = new Set<number>();
    for (const { snap: b } of this.buildings.values()) {
      const size = sizeOf(b);
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) occupied.add((b.cy + dy) * W + b.cx + dx);
    }
    for (const i of this.roadCells) occupied.add(i);
    const { start: a, end: b } = this.zoneStroke;
    const preview: { cx: number; cy: number; state: 'ok' | 'road' | 'bad' | 'hover' }[] = [];
    const ok: number[] = [];
    let bad = 0;
    let reason: string | null = null;
    for (let cy = Math.min(a.cy, b.cy); cy <= Math.max(a.cy, b.cy); cy++)
      for (let cx = Math.min(a.cx, b.cx); cx <= Math.max(a.cx, b.cx); cx++) {
        const i = cy * W + cx;
        const problem = ok.length >= ZONING.maxCellsPerCommand ? `Até ${ZONING.maxCellsPerCommand} células por vez` : this.zoneCellProblem(i, brush, occupied);
        if (problem) {
          bad++;
          reason ??= problem;
          preview.push({ cx, cy, state: 'bad' });
        } else {
          ok.push(i);
          preview.push({ cx, cy, state: 'ok' });
        }
      }
    this.roadPreview.set(preview);
    return { ok, bad, reason };
  }

  private refreshZone(): { ok: number[] } {
    const { ok, bad, reason } = this.evaluateZone();
    if (this.mode.kind === 'zone') {
      const m = this.mode;
      if (m.cells !== ok.length || m.bad !== bad || m.reason !== reason) this.setMode({ ...m, cells: ok.length, bad, reason });
    }
    return { ok };
  }

  private zoneDown(c: { cx: number; cy: number } | null): void {
    if (!c) return;
    this.zoneStroke = { start: c, end: c };
    this.refreshZone();
  }

  private zoneMove(c: { cx: number; cy: number } | null): void {
    if (!this.zoneStroke || !c) return;
    this.zoneStroke.end = c;
    this.refreshZone();
  }

  /** Solta o arrasto: manda a pintura (ou demolição) das células válidas. */
  private zoneUp(): void {
    if (this.mode.kind !== 'zone') return;
    const brush = this.mode.brush;
    const { ok } = this.refreshZone();
    const reason = this.mode.reason;
    this.zoneStroke = null;
    this.roadPreview.set([]);
    if (!ok.length) {
      if (reason) useHudStore.getState().pushEvent({ tick: this.snapshot?.tick ?? 0, text: `Zoneamento: ${reason}`, tone: 'warn' });
      return;
    }
    if (brush === 'demolish') this.send({ type: 'zone_demolish', cells: ok });
    else this.send({ type: 'zone_paint', cells: ok, kind: brush === 'erase' ? null : (brush as ZoneKind) });
    this.setMode({ ...this.mode, cells: 0, bad: 0, reason: null });
  }

  /** Imposto do setor (0 a 30%). */
  setZoneTax(kind: ZoneKind, pct: number): void {
    this.send({ type: 'zone_tax', kind, pct: Math.max(0, Math.min(ZONING.taxMax, Math.round(pct))) });
  }

  /** Estradas novas (vêm junto com o território): terreno local, solo e vegetação por cima. */
  private applyRoads(cells: readonly number[], highways: readonly number[] = []): void {
    const fresh = cells.filter((i) => !this.roadCells.has(i));
    // rodovia nova (inclusive sobre estrada que já existia)
    const freshHw = highways.filter((i) => !this.highwayCells.has(i));
    // células destruídas por tropas (02/11): somem do mapa e voltam a ser planície
    const now = new Set(cells);
    const hwNow = new Set(highways);
    const gone = [...this.roadCells].filter((i) => !now.has(i));
    const hwGone = [...this.highwayCells].filter((i) => !hwNow.has(i));
    if (!fresh.length && !freshHw.length && !gone.length && !hwGone.length) return;
    for (const i of fresh) {
      if (this.map.terrain[i] === T.Forest) this.clearedCells.add(i);
      const base = this.baseTerrain[i];
      if (base === T.Rock || base === T.Ore) this.tunnelCells.add(i);
      this.roadCells.add(i);
      this.map.terrain[i] = T.Road;
    }
    for (const i of gone) {
      this.roadCells.delete(i);
      this.tunnelCells.delete(i);
      // volta ao terreno de antes (rocha do túnel, solo fértil); a mata derrubada vira planície
      const base = this.baseTerrain[i] ?? T.Plains;
      this.map.terrain[i] = base === T.Forest || base === T.Road ? T.Plains : base;
    }
    for (const i of freshHw) this.highwayCells.add(i);
    for (const i of hwGone) this.highwayCells.delete(i);
    // solo: o túnel fica com a rocha por cima; a célula só na diagonal fica com o chão de terra (a pista inclinada
    // cobre o meio, e o asfalto do solo apareceria como um quadrado nos cantos)
    if (fresh.length || gone.length) this.terrain.repaint([...this.roadCells, ...gone], (i) => (this.tunnelCells.has(i) ? this.baseTerrain[i] : this.diagonalOnly(i) ? T.Plains : undefined));
    // leito: o chão sob a estrada sobe até o nível da terra (costa, ilhota), antes de assentar as peças (1.8.38)
    if (this.terrain.levelRoads([...this.roadCells].filter((i) => !this.tunnelCells.has(i)))) this.shadowDirty = true;
    // peças de asfalto por cima, encaixadas pelas vizinhas
    this.roadLayer.set(this.roadCells, (i) => this.map.terrain[i] === T.Road, this.highwayCells, this.tunnelCells);
    const open = this.tunnelCells.size ? new Set([...this.roadCells].filter((i) => !this.tunnelCells.has(i))) : this.roadCells;
    this.traffic.setRoads(open, this.highwayCells);
    this.facingDirty = true;
    this.decorKey = '';
  }

  /** Liga ou desliga a visão da rede elétrica; devolve se ficou ligada. */
  togglePowerView(on = !this.powerGrid.visible): boolean {
    this.powerGrid.setVisible(on);
    if (on) this.refreshPowerGrid();
    if (this.hudActive) useHudStore.getState().set({ powerView: on });
    return on;
  }

  /** Redes do próprio país (do último snapshot), para o alerta de apagão. */
  powerNets(): NonNullable<NonNullable<Snapshot['players'][number]['power']>['nets']> {
    return this.snapshot?.players.find((p) => p.slot === this.mySlot)?.power?.nets ?? [];
  }

  /**
   * Alerta de apagão (23/11): o que fazer na rede com falta. A usina mais forte que o país já pode erguer (solar, eólica
   * ou térmica) e o parque eólico ou a usina solar dessa rede que ainda sobe de nível, se houver.
   */
  powerFix(net: { cx: number; cy: number }): { build: BuildingType | null; upgrade: number | null; refinery: number | null; city: string | null } {
    const techs = this.myTechs();
    const me = this.snapshot?.players.find((p) => p.slot === this.mySlot);
    const era = effectiveEra(me);
    const can = (t: BuildingType) => buildingEra(t, this.isEpoch) <= era && (!BUILDINGS[t].requiresTech || techs === null || techs.includes(BUILDINGS[t].requiresTech as string));
    const build = (['solar_farm', 'wind_farm', 'coal_plant'] as BuildingType[]).find(can) ?? null;
    // termelétrica que já pode passar a queimar Combustível (3.6.0): triplica a geração, vale antes das outras
    const convert = techs === null || techs.includes('oil_refining');
    let upgrade: number | null = null;
    let city: string | null = null;
    // refinaria pronta ainda refinando: pode passar a gerar energia para esta rede (28/12)
    let refinery: number | null = null;
    let nearest = 30;
    let best = Infinity;
    let bestCity = Infinity;
    for (const { snap: b } of this.buildings.values()) {
      if (b.owner !== this.mySlot || b.progress < 1 || b.hp <= 0) continue;
      const d = Math.hypot(b.cx - net.cx, b.cy - net.cy);
      if (b.type === 'refinery' && !b.generating && d < nearest) {
        nearest = d;
        refinery = b.id;
      }
      if ((b.type === 'wind_farm' || b.type === 'solar_farm' || (b.type === 'coal_plant' && convert)) && !b.upgrade && b.level < maxLevelOf(b.type) && d < best && d < 30) {
        best = d;
        upgrade = b.id;
      }
      if ((b.type === 'hq' || b.type === 'city_hall') && b.city && d < bestCity) {
        bestCity = d;
        city = b.city;
      }
    }
    return { build, upgrade, refinery, city };
  }

  /** Leva a câmera até o centro de uma rede (célula) e liga a visão da rede. */
  focusPowerNet(cx: number, cy: number): void {
    this.lookAt((cx + 0.5) * this.map.cellSize, (cy + 0.5) * this.map.cellSize);
    this.togglePowerView(true);
  }

  private refreshPowerGrid(): void {
    const W = this.map.width;
    const mesh: number[] = [];
    const plants: { cx: number; cy: number; size: number }[] = [];
    const consumers: { cx: number; cy: number; size: number; lit: boolean }[] = [];
    // malha como na simulação: estradas no território (sem rodovia) e a área das usinas e do Centro de Comando
    for (let i = 0; i < this.map.terrain.length; i++) if (this.map.terrain[i] === T.Road && this.territory[i] === this.mySlot && !this.highwayCells.has(i)) mesh.push(i);
    for (const { snap: b } of this.buildings.values()) {
      if (b.owner !== this.mySlot || b.progress < 1 || b.hp <= 0) continue;
      const size = sizeOf(b);
      if (isPowerHub(b)) {
        plants.push({ cx: b.cx, cy: b.cy, size });
        for (let y = b.cy; y < b.cy + size; y++) for (let x = b.cx; x < b.cx + size; x++) mesh.push(y * W + x);
      } else if (POWER_USE[b.type]?.stops || POWER_USE[b.type]?.slows) consumers.push({ cx: b.cx, cy: b.cy, size, lit: b.unpowered !== true });
    }
    this.powerGrid.set({ width: W, height: this.map.height, mesh, nets: this.powerNets(), consumers, plants });
  }

  /** Estrada que só se liga pela quina (nenhuma vizinha de estrada pelos lados, alguma pela diagonal). */
  private diagonalOnly(i: number): boolean {
    const W = this.map.width;
    const x = i % W;
    const y = (i - x) / W;
    const road = (cx: number, cy: number) => cx >= 0 && cy >= 0 && cx < W && cy < this.map.height && this.map.terrain[cy * W + cx] === T.Road;
    if (road(x - 1, y) || road(x + 1, y) || road(x, y - 1) || road(x, y + 1)) return false;
    return road(x - 1, y - 1) || road(x + 1, y - 1) || road(x - 1, y + 1) || road(x + 1, y + 1);
  }

  /** Árvores, arbustos e pedras decorativos somem sob as construções (e voltam quando elas caem). */
  private clearDecorUnderBuildings(): void {
    const key = `${[...this.buildings.keys()].join(',')}|${this.roadCells.size}|${this.lotCells.size}`;
    if (key === this.decorKey) return;
    this.decorKey = key;
    const cs = this.map.cellSize;
    const rects = [...this.buildings.values()].map(({ snap: b }) => {
      const size = sizeOf(b);
      return { x0: b.cx * cs, z0: b.cy * cs, x1: (b.cx + size) * cs, z1: (b.cy + size) * cs };
    });
    for (const i of [...this.roadCells, ...this.lotCells, ...this.clearedCells]) {
      const cx = i % this.map.width;
      const cy = Math.floor(i / this.map.width);
      if (this.tunnelCells.has(i)) {
        // as pedras da montanha ficam por cima do túnel; só as que cairiam dentro da boca saem (24/12)
        const open = (dx: number, dy: number) => {
          const j = i + dy * this.map.width + dx;
          return this.roadCells.has(j) && !this.tunnelCells.has(j);
        };
        const near = cs * 0.55;
        if (open(-1, 0)) rects.push({ x0: cx * cs, z0: cy * cs, x1: cx * cs + near, z1: (cy + 1) * cs });
        if (open(1, 0)) rects.push({ x0: (cx + 1) * cs - near, z0: cy * cs, x1: (cx + 1) * cs, z1: (cy + 1) * cs });
        if (open(0, -1)) rects.push({ x0: cx * cs, z0: cy * cs, x1: (cx + 1) * cs, z1: cy * cs + near });
        if (open(0, 1)) rects.push({ x0: cx * cs, z0: (cy + 1) * cs - near, x1: (cx + 1) * cs, z1: (cy + 1) * cs });
        continue;
      }
      rects.push({ x0: cx * cs, z0: cy * cs, x1: (cx + 1) * cs, z1: (cy + 1) * cs });
    }
    if (this.terrain.clearUnder(rects)) this.shadowDirty = true;
  }

  private *unitPositions(): Iterable<{ x: number; y: number }> {
    for (const t of this.units.values()) yield t.visual.renderPos;
  }

  /** Estado de ameaça para a trilha sonora (04/11): eventos que envolvem o jogador e inimigos perto das construções. */
  private readonly threat = new ThreatTracker();
  private threatSampleAt = 0;
  /** Onde houve tiro envolvendo o jogador nos últimos segundos (fundo de guerra ao longe). */
  private fights: { x: number; y: number; t: number }[] = [];

  private noteThreat(e: SimEvent): void {
    const now = performance.now() / 1000;
    const me = this.mySlot;
    const ownerOf = (id: number) => this.units.get(id)?.snap.owner ?? this.buildings.get(id)?.snap.owner;
    switch (e.type) {
      case 'shot':
        if (ownerOf(e.attackerId) === me || ownerOf(e.targetId) === me) {
          this.threat.shot(now);
          const last = this.fights[this.fights.length - 1];
          if (!last || now - last.t > 0.3) {
            const p = this.positionOf(e.targetId) ?? this.positionOf(e.attackerId);
            if (p) this.fights.push({ x: p.x, y: p.y, t: now });
          }
        }
        break;
      case 'under_attack':
      case 'attrition':
        if (e.owner === me) this.threat.combat(now);
        break;
      case 'destroyed':
        if (e.owner === me) this.threat.loss(now);
        else if (e.killerOwner === me) this.threat.combat(now);
        break;
      case 'air_strike':
        if (e.victim === me || e.owner === me) this.threat.combat(now);
        break;
      case 'border_incident':
        if (e.victim === me || e.aggressor === me) this.threat.combat(now);
        break;
      case 'city_captured':
        if (e.victim === me) this.threat.massive(now);
        else if (e.owner === me) this.threat.combat(now);
        break;
      case 'capital':
        if (e.phase === 'fallen' && e.owner === me) this.threat.massive(now);
        else if (e.phase === 'fallen' && e.by === me) this.threat.combat(now);
        break;
      case 'world':
        if (e.kind === 'nuclear') this.threat.massive(now, THREAT.nuclearHold);
        break;
      case 'missile':
        if (e.nuclear && (e.state === 'flight' || e.state === 'impact')) this.threat.massive(now, THREAT.nuclearHold);
        else if (e.state === 'flight' && (e.targetOwner === me || e.owner === me)) this.threat.combat(now);
        break;
      default:
        break;
    }
  }

  /** A cada segundo: inimigos à vista perto das nossas construções e o estado da música. */
  private updateThreat(nowMs: number): void {
    if (nowMs < this.threatSampleAt) return;
    this.threatSampleAt = nowMs + 1000;
    const now = nowMs / 1000;
    const mineB: { x: number; y: number }[] = [];
    for (const b of this.buildings.values()) {
      if (b.snap.owner !== this.mySlot) continue;
      const p = this.positionOf(b.snap.id);
      if (p) mineB.push(p);
    }
    let near = 0;
    if (mineB.length)
      for (const u of this.units.values()) {
        const s = u.snap;
        // aliados são raros (times); a música trata qualquer outra nação perto da base como ameaça
        if (s.owner === this.mySlot || s.hp <= 0) continue;
        const p = u.visual.renderPos;
        if (mineB.some((b) => (b.x - p.x) ** 2 + (b.y - p.y) ** 2 < 28 * 28)) near++;
      }
    this.threat.enemiesNear(near, now);
    const level = this.threat.level(now);
    audio.setThreat(level);
    this.fights = this.fights.filter((f) => now - f.t < 8);
    // a cidade reage (27/12): a rua se esvazia perto do combate e, com inimigo na porta, as janelas se apagam
    this.traffic.setDanger(this.fights);
    this.alarmWant = near > 0 && level !== 'calm' ? 1 : 0;
    const rumble = audio.warAt(this.fights, level === 'massive', this.isEpoch ? 0.7 : 0);
    if (this.isEpoch) this.epochFront(rumble);
  }

  /**
   * Veículo novo (14/12, `docs/FABRICA_DE_VEICULOS.md`): em vez de aparecer pronto ao lado da fábrica, nasce lá dentro,
   * atrás do portão da nave (`FACTORY_BAY`), sai em linha reta pela pista e, se o lugar dele na simulação fica do lado
   * ou atrás do prédio, contorna a quina antes de seguir. Só visual: a tropa já está no lugar da simulação.
   */
  private rollOutOfFactory(e: Extract<SimEvent, { type: 'unit_produced' }>): void {
    if (UNITS[e.unitType].producedBy !== 'factory') return;
    const unit = this.units.get(e.id);
    if (!unit) return;
    const cs = this.map.cellSize;
    let best: { x: number; y: number; half: number; visual: TrackedBuilding['visual'] } | null = null;
    let bd = Infinity;
    for (const t of this.buildings.values()) {
      const b = t.snap;
      if (b.type !== 'factory' || b.owner !== e.owner) continue;
      const size = BUILDINGS.factory.size;
      const x = (b.cx + size / 2) * cs;
      const y = (b.cy + size / 2) * cs;
      const d = (x - e.pos.x) ** 2 + (y - e.pos.y) ** 2;
      if (d < bd) {
        bd = d;
        best = { x, y, half: (size * cs) / 2, visual: t.visual };
      }
    }
    // a fábrica precisa estar perto (o veículo nasce no anel em volta dela)
    if (!best || bd > (best.half + 6 * cs) ** 2) return;
    const F = FACTORY_BAY;
    // medidas do modelo (+z = frente) para o mapa, com a fábrica virada para a estrada
    const { x: bx, y: by } = best;
    const turn = best.visual.facing;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const at = (x: number, z: number) => ({ x: bx + x * c + z * s, y: by + z * c - x * s });
    // começa lá dentro, com a frente logo atrás do portão fechado, virado para fora
    const from = at(F.doorX, F.back - 1.65);
    const out = best.half + 1.5;
    const way = [at(F.doorX, out)];
    // lugar ao lado ou atrás do prédio: contorna pela frente, longe da quina, antes de ir até ele
    const goX = (e.pos.x - bx) * c - (e.pos.y - by) * s;
    const goZ = (e.pos.x - bx) * s + (e.pos.y - by) * c;
    if (goZ < out - 0.8) way.push(at((goX < F.doorX ? -1 : 1) * (best.half + 1.2), out));
    const speed = Math.min(2.6, Math.max(1.4, UNITS[e.unitType].speed * 0.5));
    // o portão sobe, o veículo espera ele abrir, sai, e o portão desce de novo (se houver mais na fila)
    const wait = best.visual.openShutter(4.2) + 0.15;
    unit.visual.rollOut(from, Math.PI / 2 - turn, way, speed, wait);
  }

  /** Desabamento do prédio destruído: o modelo sai do visual e desce tombando, com pedaços e poeira; fica a ruína. */
  private collapseBuilding(t: TrackedBuilding): void {
    const v = t.visual;
    const c = v.group.position;
    // o prédio que já queimava segue queimando durante a queda (mesmo id: o incêndio continua, não reacende)
    const burning = this.fires.levelOf(t.snap.id);
    const rest = burning > 0.02 ? (v.fireAnchors() ?? []) : [];
    const { model, extras, dir, height } = v.detachForCollapse();
    const col = new BuildingCollapse({
      id: t.snap.id,
      x: c.x,
      z: c.z,
      size: v.footprint,
      height,
      dir,
      model,
      extras,
      rubble: this.rubble,
      ...(BUILDINGS[t.snap.type].offshore ? { sea: true } : {}),
      dust: (x, z, size, wave, toward) => {
        if (BUILDINGS[t.snap.type].offshore) {
          // no mar é a água que sobe, não a poeira
          this.waterFx?.surfaceBlast(x, z, 0.8 + wave * 0.35);
          if (wave === 2) audio.playWide('ship_sink', x, z, 0.3);
          return;
        }
        this.effects.dust(x, z, size, { toward, strength: wave === 0 ? 0.6 : wave === 1 ? 0.8 : 1.1 });
        // o prédio bate no chão: tremor e estrondo grave, maiores nos prédios grandes
        if (wave === 2) {
          this.blastShake(new THREE.Vector3(x, 0, z), size > 4);
          audio.playWide('carpet_rumble', x, z, Math.min(0.35, 0.12 + size * 0.03));
        }
      },
    });
    this.scene.add(col.group);
    this.collapses.push(col);
    if (rest.length) this.fallingFires.set(col, { id: t.snap.id, level: burning, size: v.footprint, height, rest, now: rest.map((a) => ({ ...a })) });
    // sem limite de ruínas, uma guerra longa encheria o mapa: as mais antigas saem primeiro
    while (this.collapses.length > 40) this.endCollapse(this.collapses.shift()!);
  }

  /** Tira a ruína (e o fogo que descia com ela). */
  private endCollapse(c: BuildingCollapse): void {
    c.dispose();
    this.fallingFires.delete(c);
  }

  /** Estágio novo de dano: pedaços se soltam do ponto quebrado e caem com física. */
  private dropChunks(t: TrackedBuilding, breaks: Break[]): void {
    const r = rngOf(seedOf(t.snap.id, 515, breaks.length, breaks[0]!.stage));
    const palette = paletteOf(t.visual.bodyParts, r, 6);
    for (const b of breaks) {
      const n = 2 + b.stage * 3;
      for (let i = 0; i < n; i++) {
        const out = 0.5 + r() * 1.2;
        const c = r() < 0.5 ? DAMAGE_COLORS.concrete : palette[Math.floor(r() * palette.length)]!;
        this.rubble.spawn(
          {
            x: b.x + b.nx * 0.12 + (r() - 0.5) * 0.3,
            y: b.y + (r() - 0.5) * 0.3,
            z: b.z + b.nz * 0.12 + (r() - 0.5) * 0.3,
            vx: b.nx * out + (r() - 0.5) * 1.2,
            vy: 0.6 + r() * 2,
            vz: b.nz * out + (r() - 0.5) * 1.2,
            size: 0.08 + r() * (0.08 + b.stage * 0.05),
            color: new THREE.Color(c[0], c[1], c[2]),
            rest: 20 + r() * 10,
          },
          r,
        );
      }
    }
  }

  /**
   * Deterioração dos prédios (`render/buildingDamage.ts`): de que lado veio cada impacto. Tiro direto no prédio, tiro
   * com área, salva, bomba e míssil (estes dois caem de cima). Só visual.
   */
  private noteBuildingHits(e: SimEvent): void {
    // Mobile/Baixo e Equilibrado (2.0.5): sem destruição detalhada, o lado dos impactos não serve para nada
    if (!this.opts.profile.destruction) return;
    if (e.type === 'shot') {
      const t = e.targetId ? this.buildings.get(e.targetId) : undefined;
      if (t) t.visual.noteHit(e.from.x, e.from.y);
      else if (!e.targetId) this.blastNearBuildings(e.to, e.from, false);
    } else if (e.type === 'salvo_impact') this.blastNearBuildings(e.pos, null, false, e.radius);
    else if (e.type === 'air_strike') this.blastNearBuildings(e.pos, null, true);
    else if (e.type === 'missile' && e.state === 'impact') this.blastNearBuildings(e.target, null, true, 4);
  }

  /** Explosão em `pos`: prédios a até `radius` do terreno recebem o impacto (de `from`, ou do ponto da explosão). */
  private blastNearBuildings(pos: { x: number; y: number }, from: { x: number; y: number } | null, roof: boolean, radius = 1.5): void {
    for (const t of this.buildings.values()) {
      const c = t.visual.group.position;
      const half = t.visual.footprint / 2;
      if (Math.max(Math.abs(pos.x - c.x), Math.abs(pos.y - c.z)) > half + radius) continue;
      const inside = Math.max(Math.abs(pos.x - c.x), Math.abs(pos.y - c.z)) < half;
      // caiu dentro do terreno: de cima; ao lado: vem do lado da explosão (ou de quem atirou)
      if (from && !inside) t.visual.noteHit(from.x, from.y);
      else t.visual.noteHit(pos.x, pos.y, roof || inside);
    }
  }

  private handleEvent(e: SimEvent): void {
    this.noteBuildingHits(e);
    this.noteThreat(e);
    // tiros fortes, explosões e bombas assustam os pássaros e as manadas por perto
    if (e.type === 'destroyed' || e.type === 'air_strike' || e.type === 'caravan_lost' || (e.type === 'mine' && e.state === 'blast')) this.ambient.disturb(e.pos.x, e.pos.y, e.type === 'air_strike' ? 22 : 14);
    else if (e.type === 'shot') this.ambient.disturb(e.from.x, e.from.y, 9);
    if (e.type === 'shot' && e.salvo) {
      // salva do lança-foguetes: os foguetes saem dos tubos do casulo, um a um
      const attacker = this.units.get(e.attackerId);
      const from = new THREE.Vector3(e.from.x, 1.4, e.from.y);
      this.rocketLayer.salvo({
        attackerId: e.attackerId,
        count: e.salvo,
        flight: (e.flightTicks ?? TICK_RATE) / TICK_RATE,
        target: e.to,
        spread: UNITS.rocket_artillery.weapon.splash ?? 3,
        old: attacker?.visual.modelKey === 'rocket_artillery~w2',
        tube: (i, pos, dir) => {
          const v = this.units.get(e.attackerId)?.visual;
          if (v) v.tubeWorld(i, pos, dir);
          else {
            pos.copy(from);
            dir.set(e.to.x - e.from.x, 0, e.to.y - e.from.y).normalize().setY(0.8).normalize();
          }
        },
        onLaunch: (i) => {
          this.units.get(e.attackerId)?.visual.rocketKick(i);
          this.closeUpRecoilShake(e.from, 'rocket_artillery');
          audio.playAt(this.war39 ? 'whizbang' : 'rocket', e.from.x, e.from.y);
          // o ronco da salva inteira, por baixo dos lançamentos (gravado; sem a gravação, só os lançamentos)
          if (i === 0) audio.rocketSalvo(e.from.x, e.from.y, (e.salvo ?? 1) * RIPPLE);
        },
      });
      attacker?.visual.onFire();
    } else if (e.type === 'salvo_intercepted') {
      // antiaérea do Futuro Próximo: mísseis pequenos saem dos casulos e derrubam foguetes da salva no ar
      const aa = this.units.get(e.aaId)?.visual;
      this.rocketLayer.intercept({
        attackerId: e.attackerId,
        count: e.rockets,
        from: (i, pos, dir) => {
          if (aa) aa.launcherWorld(i, pos, dir);
          else {
            pos.set(e.from.x, 1.6, e.from.y);
            dir.set(0, 1, 0);
          }
        },
        onLaunch: (i) => {
          if (i % 3 === 0) audio.playAt('rocket', e.from.x, e.from.y);
        },
      });
      aa?.onFire();
    } else if (e.type === 'salvo_impact') {
      // os foguetes visíveis explodem por conta própria; sem eles (névoa), a área explode aqui
      if (!this.rocketLayer.pending(e.attackerId))
        for (let i = 0; i < Math.min(6, e.rockets); i++) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * e.radius * 0.85;
          this.effects.burst(new THREE.Vector3(e.pos.x + Math.cos(a) * r, 0, e.pos.y + Math.sin(a) * r), 'salvo');
        }
      this.effects.scorch(e.pos, e.radius * 0.8, 25);
      this.shakeNear(e.pos, 0.18);
    } else if (e.type === 'shot' && this.units.get(e.attackerId) && this.units.get(e.attackerId)!.visual.model.shot) {
      // veículos com canhão: o projétil sai da boca do cano (o cano recua) e voa até o alvo
      const attacker = this.units.get(e.attackerId)!;
      const kind = attacker.visual.model.shot!;
      const target = this.units.get(e.targetId);
      const tp = target ? target.visual.drawnXY.clone() : new THREE.Vector2(e.to.x, e.to.y);
      const ty = target ? (UNITS[target.visual.type].armor === 'vehicle' ? 0.6 : 0.7) : 1.2;
      attacker.visual.onFire();
      this.closeUpRecoilShake(attacker.visual.renderPos, attacker.visual.type);
      this.projectiles.fire(kind, { x: tp.x, y: ty, z: tp.y }, (pos, dir) => attacker.visual.fireGun(pos, dir));
      // blindado: rajada de três tiros do canhão de 30 mm (o som tem os mesmos três), um a cada 0,3 s
      if (attacker.visual.type === 'apc')
        for (const delay of [1000 * APC_BURST.gap, 2000 * APC_BURST.gap])
          setTimeout(() => {
            if (this.disposed || !this.units.has(e.attackerId)) return;
            const jitter = () => (Math.random() - 0.5) * 0.5;
            attacker.visual.onFire();
            this.projectiles.fire(kind, { x: tp.x + jitter(), y: ty, z: tp.y + jitter() }, (pos, dir) => attacker.visual.fireGun(pos, dir));
          }, delay / this.speed);
    } else if (e.type === 'shot' && this.units.get(e.attackerId) && UNITS[this.units.get(e.attackerId)!.visual.type].naval) {
      // marinha (14/12): o submarino lança torpedo (rastro de bolhas correndo até o alvo e explosão submersa, ~1 s,
      // no tempo do som); a fragata atira granada em arco, que levanta a coluna d'água junto do navio alvo
      const attacker = this.units.get(e.attackerId)!;
      const target = this.units.get(e.targetId);
      const tp = target ? target.visual.drawnXY.clone() : new THREE.Vector2(e.to.x, e.to.y);
      attacker.visual.onFire();
      if (e.depth) {
        // contratorpedeiro contra submarino: os tambores saem do lançador em Y, na popa, e explodem submersos
        const from = attacker.visual.renderPos;
        const f = attacker.visual.drawnFacing;
        this.depthCharges?.drop(from.x - Math.cos(f) * 1.93, 0.45, from.y - Math.sin(f) * 1.93, tp.x, tp.y, this.speed);
      } else if (UNITS[attacker.visual.type].submarine) {
        const from = attacker.visual.renderPos;
        const fc = Math.cos(attacker.visual.drawnFacing);
        const fs = Math.sin(attacker.visual.drawnFacing);
        if (this.waterFx) this.waterFx.torpedo(from.x + fc * 1.2, from.y + fs * 1.2, tp.x, tp.y, TORPEDO_SECONDS / this.speed, null);
      } else if (attacker.visual.model.battery) {
        // encouraçado e contratorpedeiro: salva em cadência, uma torre de cada vez, só as que alcançam o alvo; o dano da simulação é um só
        const v = attacker.visual;
        this.closeUpRecoilShake(v.renderPos, v.type);
        const spread = () => (Math.random() - 0.5) * 2;
        const big = v.type === 'battleship';
        v.batteriesOn(Math.atan2(tp.y - v.renderPos.y, tp.x - v.renderPos.x)).forEach((i, n) => {
          for (let barrel = 0; barrel < v.barrelsOf(i); barrel++)
            this.projectiles.fire(big ? 'big_shell' : 'howitzer', { x: tp.x + (n ? spread() : 0), y: 0.5, z: tp.y + (n ? spread() : 0) }, (pos, dir) => {
              v.fireBattery(i, barrel, pos, dir);
              // uma a cada duas torres: a gravação já tem o peso e a cauda de um disparo inteiro
              if (big && n && n % 2 === 0 && !barrel) audio.playAt(v.modelKey === 'battleship~w2' ? 'king_george_gun' : 'battleship_gun', pos.x, pos.z);
            }, n * 0.24 + barrel * 0.05);
        });
      } else {
        const jitter = () => (Math.random() - 0.5) * 1.2;
        this.projectiles.fire('howitzer', { x: tp.x + jitter(), y: 0.5, z: tp.y + jitter() }, (pos, dir) => attacker.visual.fireGun(pos, dir));
      }
    } else if (e.type === 'shot' && this.coast?.has(e.attackerId)) {
      // Canhão de Costa: a peça vira para o navio, recua, e a granada sai da boca do tubo em arco
      const target = this.units.get(e.targetId);
      const tp = target ? target.visual.drawnXY.clone() : new THREE.Vector2(e.to.x, e.to.y);
      const jitter = () => (Math.random() - 0.5) * 1.2;
      this.closeUpRecoilShake(e.from, 'artillery');
      this.projectiles.fire('howitzer', { x: tp.x + jitter(), y: 0.5, z: tp.y + jitter() }, (pos, dir) => this.coast?.fire(e.attackerId, e.targetId, tp, pos, dir));
    } else if (e.type === 'shot') {
      const attacker = this.units.get(e.attackerId);
      const heavy = attacker ? attacker.visual.type === 'tank' : true;
      const target = this.units.get(e.targetId);
      const tp = target ? target.visual.drawnXY.clone() : new THREE.Vector2(e.to.x, e.to.y);
      const to = new THREE.Vector3(tp.x, target ? 0.7 : 1.4, tp.y);
      // esquadra (19/12): cada soldado armado atira no instante do próprio coice, da boca da própria arma
      // Ninho de Metralhadora: quem atira é a dupla dentro dele
      const shooter = attacker?.visual ?? this.nests?.fire(e.attackerId, e.targetId) ?? null;
      const type = shooter?.type;
      // antitanque de 1939: os três levam o Panzerschreck, então qualquer um pode ser o do tiro
      const atPick = Math.floor(Math.random() * (shooter?.tubes || 2));
      const squad = shooter?.fireSquad((from, dir, w) => {
        const aim = () => to.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.5));
        if (type === 'at_infantry') {
          // um foguete por tiro, de um atirador só (alternado ao acaso); o municiador não atira
          // Grande Guerra: fuzil antitanque, uma bala pesada na velocidade do fuzil
          // 1939: Panzerschreck, foguete de novo, com o sopro saindo lá atrás do tubo comprido
          if (w === WEAPON_PROFILES.schreck) this.effects.rocketShot(from, to, 0, 1.1);
          else if (this.isEpoch) this.effects.bullet(from, to, { heavy: true, speed: SHOT_SPEED.rifle, dir });
          else this.effects.rocketShot(from, to, 0);
        } else if (w === WEAPON_PROFILES.vickers) {
          // Equipe de Metralhadora: a rajada inteira, na cadência da gravação; a M2 de 1939 com traçante e clarão mais fortes
          const fifty = !!shooter?.modelKey.startsWith('machine_gun~w2');
          for (let k = 0; k < MG_BURST.rounds; k++) this.effects.bullet(from, aim(), { delay: (k * MG_BURST.gap) / this.speed, dir, heavy: fifty, speed: SHOT_SPEED.rifle });
          return { rounds: MG_BURST.rounds, gap: MG_BURST.gap / this.speed };
        } else if (w === WEAPON_PROFILES.marksman) this.effects.bullet(from, to, { speed: SHOT_SPEED.sniper, suppressed: !this.isEpoch, dir });
        else if (type !== 'sniper') {
          // fuzil: um ou dois tiros; metralhadora: rajada curta de três
          // fuzil de ferrolho da Grande Guerra: um tiro só por soldado
          // STG44 da infantaria de 1939: rajada curta, a ~550 tiros por minuto
          // BAR das Forças Especiais de 1939: fogo automático contínuo, uma rajada emenda na outra (`BAR_FIRE`)
          // M1 dos engenheiros de 1939: semiautomático, um ou dois tiros
          const stg = w === WEAPON_PROFILES.assault;
          const bar = w === WEAPON_PROFILES.bar;
          const n = stg ? (Math.random() < 0.35 ? 4 : 3) : bar ? BAR_FIRE.rounds : w === WEAPON_PROFILES.mg ? 3 : w === WEAPON_PROFILES.semi ? (Math.random() < 0.5 ? 2 : 1) : this.isEpoch ? 1 : Math.random() < 0.4 ? 2 : 1;
          const gap = stg ? 0.11 : bar ? BAR_FIRE.gap : w === WEAPON_PROFILES.mg ? 0.07 : w === WEAPON_PROFILES.semi ? 0.22 + Math.random() * 0.08 : 0.1 + Math.random() * 0.04;
          if (bar) this.effects.autoFire(from, Array.from({ length: n }, aim), gap, dir);
          else for (let k = 0; k < n; k++) this.effects.bullet(from, aim(), { delay: k * gap, dir });
          return { rounds: n, gap: gap / this.speed };
        }
      }, this.speed, type === 'at_infantry' ? (w, i) => (w === WEAPON_PROFILES.at || w === WEAPON_PROFILES.schreck) && i === atPick : undefined);
      if (!squad) {
        attacker?.visual.onFire();
        const from = attacker ? attacker.visual.muzzleWorld() : new THREE.Vector3(e.from.x, 2, e.from.y);
        // antitanque: foguete da bazuca com sopro traseiro e o impacto compacto próprio
        if (attacker?.visual.type === 'at_infantry') this.effects.rocketShot(from, to, Math.random() * 0.15);
        // sniper (17/12): um tiro só, rápido, com o clarão pequeno do supressor
        else if (attacker?.visual.type === 'sniper') this.effects.bullet(from, to, { speed: SHOT_SPEED.sniper, suppressed: true });
        else if (heavy) this.effects.bullet(from, to, { heavy: true });
        else {
          // rajada curta de 2 a 3 tiros, com atraso inicial próprio e um pouco de dispersão no alvo
          const n = 2 + (Math.random() < 0.4 ? 1 : 0);
          const start = Math.random() * 0.12;
          for (let k = 0; k < n; k++) {
            const spread = new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.5);
            this.effects.bullet(from, to.clone().add(spread), { delay: start + k * (0.08 + Math.random() * 0.04) });
          }
        }
      }
    } else if (e.type === 'destroyed') {
      const heavy = e.entity === 'building' || e.entityType === 'tank' || e.entityType === 'mbt';
      const ship = e.entity === 'unit' ? (UNITS as Record<string, { naval?: boolean; submarine?: boolean }>)[e.entityType] : undefined;
      if (ship?.submarine && this.waterFx) {
        // submarino: explosão submersa, sem fogo (o ar e o óleo sobem por muito tempo)
        this.waterFx.underwaterBlast(e.pos.x, e.pos.y, 1.5);
      } else if (ship?.naval && this.waterFx) {
        // navio: fogo no convés e a água em volta levantada pela explosão do casco
        const v = this.units.get(e.id)?.visual ?? this.dying.find((d) => d.id === e.id);
        if (this.isEpoch) {
          const f = v?.drawnFacing ?? 0;
          const len = v?.hullLength ?? 3;
          this.effects.shipBlast(new THREE.Vector3(e.pos.x, 0.7, e.pos.y), f, len, e.entityType === 'battleship');
          // a água sobe ao lado do casco, não no meio do convés
          for (const side of [1, -1]) this.waterFx.surfaceBlast(e.pos.x - Math.sin(f) * len * 0.24 * side, e.pos.y + Math.cos(f) * len * 0.24 * side, 0.6);
        } else {
          this.effects.explosion(new THREE.Vector3(e.pos.x, 0.6, e.pos.y), true);
          this.waterFx.surfaceBlast(e.pos.x, e.pos.y, 1.3);
        }
      } else {
        // pacote de efeitos (13/12): prédio pelo tamanho, veículo pelo tipo; o preset já deixa o fogo do rescaldo
        const at = new THREE.Vector3(e.pos.x, 0, e.pos.y);
        if (e.entity === 'building' && NO_FIRE.has(e.entityType as BuildingType)) {
          // arame e obstáculo de concreto não têm o que queimar: só a poeira
          this.effects.dust(e.pos.x, e.pos.y, e.entityType === 'barbed_wire' ? 0.6 : 1.8, { strength: e.entityType === 'barbed_wire' ? 0.35 : 0.8 });
        } else if (e.entity === 'building') {
          const def = (BUILDINGS as Record<string, { size?: number }>)[e.entityType];
          const size = this.buildings.get(e.id)?.visual.footprint ?? (def?.size ?? 2) * this.map.cellSize;
          this.effects.burst(at, buildingExplosion(size));
        } else if ((UNITS as Record<string, { armor: string }>)[e.entityType]?.armor === 'vehicle') {
          this.effects.burst(at, this.isEpoch ? 'wreck' : vehicleExplosion(e.entityType));
          // o lugar onde um veículo morreu fica marcado até o fim da partida
          this.effects.scar(e.pos.x, e.pos.y, 0.95 + Math.random() * 0.35);
        }
        else if (this.isEpoch && e.entity === 'unit') this.effects.dust(e.pos.x, e.pos.y, 0.7, { strength: 0.4 }); // quem cai é o soldado: nada explode
        else this.effects.explosion(at, heavy);
      }
    } else if (e.type === 'air_strike') {
      if (e.airship !== undefined) {
        // passagem do zepelim: as bombas caem uma a uma, de muito alto
        audio.playAt('bomb_whistle', e.pos.x, e.pos.y);
        this.airLayer.dropFromAirship(e.airship, e.pos, (at, i) => {
          this.effects.explosion(at, i % 3 === 0);
          if (i % 4 === 0) this.effects.plume(at.clone().setY(0.3), { count: 3, size: 1.1, rise: 3.5, life: 4, spread: 0.5, tone: 0.3 });
          audio.playAt('bomb', at.x, at.z);
          if (i % 4 === 0) this.shakeNear({ x: at.x, y: at.z }, 0.3);
        });
      } else if (e.bombers) {
        // bombardeio em tapete: as fileiras de bombas caem e explodem em sequência pelo rumo da passagem
        this.airLayer.dropBombs(e.pos, e.dir ?? 0, e.bombers, e.owner);
      } else {
        // caças: rasante com canhão e metralhadora (linha de impactos levantando terra) e um míssil ar-terra por avião
        const big = e.destroyed || e.oilLost > 0;
        this.airLayer.strikeRun(e.pos, e.owner, {
          gun: (x, z) => {
            if (this.airLayer.vintage(e.owner)) return audio.playAt(this.war39 ? 'warbird_mg' : 'biplane_mg', x, z);
            audio.playAt('jet_cannon', x, z);
            audio.playAt('air_mg', x, z);
          },
          launch: (x, z) => audio.playAt('agm_launch', x, z),
          impact: (at, i) => {
            this.effects.explosion(at, i === 0 && big);
            this.effects.flash(at.clone().setY(1), 1.4, '#ffcf8a', 0.25);
            if (i === 0) this.effects.plume(at.clone().setY(0.3), { count: 3, size: 1.1, rise: 3.5, life: 4, spread: 0.5, tone: 0.3 });
            audio.playAt(i === 0 ? 'explosion_big' : 'explosion', at.x, at.z);
            if (i === 0) this.shakeNear({ x: at.x, y: at.z }, 0.2);
          },
          dust: (at) => this.isEpoch ? this.effects.strafe(at) : this.effects.plume(at, { count: 1, size: 0.35, rise: 0.8, life: 0.9, spread: 0.15, tone: 0.75 }),
        });
      }
    } else if (e.type === 'flak') {
      // antiaérea contra o zepelim: clarão na peça e, um instante depois, a granada estoura junto ao casco
      const burst = this.airLayer.airships.flak(e.missionId, e.to, e.hit);
      const quad = this.quadAt(e.from);
      if (quad) {
        // Wirbelwind (1939): os quatro canos disparam em sequência, com os traçantes subindo até o casco
        quad.onFire();
        this.projectiles.fire('quad', burst, (pos, dir) => quad.fireGun(pos, dir));
      } else {
        const from = new THREE.Vector3(e.from.x, 1.1 + this.surfaceHeight(e.from.x, e.from.y), e.from.y);
        const up = burst.clone().sub(from).normalize();
        this.effects.muzzleFlash(from.addScaledVector(up, 0.7), up, 0.3);
      }
      this.effects.flakBurst(burst, 0.45);
      if (e.hit) this.airLayer.airships.hit(e.missionId);
    } else if (e.type === 'dogfight') {
      this.airLayer.dogfightShot(e);
      // de vez em quando, além do canhão, um míssil ar-ar (o alvo solta flares; o abate vem do evento próprio)
      if (!e.kill && !this.airLayer.vintageFlight(e.missionId) && Math.random() < 0.35)
        this.airLayer.airMissile(e, {
          launch: (x, z) => audio.playAt('aam_launch', x, z),
          burst: (at) => {
            this.effects.flash(at, 1.2, '#ffd38a', 0.2);
            this.effects.explosion(at, false);
            audio.playAt('explosion', at.x, at.z);
          },
        });
    } else if (e.type === 'drone' && e.phase !== 'launched') {
      const at = new THREE.Vector3(e.pos.x, Math.max(0.2, e.alt ?? 0), e.pos.y);
      if (e.phase === 'shot_down') {
        // derrubado no ar: estouro pequeno e os destroços soltando fumaça
        this.effects.burst(at, 'air_drone');
      } else {
        // a ogiva: bola de fogo, clarão, fumaça e um tremor leve perto da câmera
        this.effects.explosion(at.setY(0.2), true);
        this.effects.flash(at.clone().setY(1.2), 1.6, '#ffcf8a', 0.3);
        this.effects.plume(at.clone().setY(0.3), { count: 3, size: 1.0, rise: 3.2, life: 3.5, spread: 0.5, tone: 0.3 });
        this.shakeNear({ x: e.pos.x, y: e.pos.y }, 0.25);
      }
    } else if (e.type === 'caravan_lost') {
      this.effects.explosion(new THREE.Vector3(e.pos.x, 0, e.pos.y), false);
    } else if (e.type === 'city_captured') {
      // a cidade troca de bandeira: clarão e onda na cor do novo dono
      this.effects.flash(new THREE.Vector3(e.pos.x, 2, e.pos.y), 2.2, '#fff1c4', 0.5);
      this.airLayer.shockwave(e.pos, CITY.radiusCells * this.map.cellSize);
    } else if (e.type === 'aircraft_lost') {
      // abatida em voo: explosão no ar (no combate aéreo, onde estava o avião; o destroço cai)
      const ship = e.aircraftType === 'zeppelin' ? this.airLayer.airships.shotDown(e.pos, e.owner) : null;
      const at = ship ?? (e.air ? this.airLayer.planeDown(e.pos, e.owner) : new THREE.Vector3(e.pos.x, 6.5, e.pos.y));
      this.effects.burst(at, airExplosion(e.aircraftType));
    } else if (e.type === 'mine' && e.state === 'blast') {
      // mina antitanque: explosão no chão, cratera e coluna de terra
      const at = new THREE.Vector3(e.pos.x, 0, e.pos.y);
      this.effects.explosion(at, true);
      this.effects.scorch(e.pos, 1.6, 30);
      this.effects.plume(at.clone().setY(0.3), { count: 4, size: 1.1, rise: 3, life: 3.5, spread: 0.5, tone: 0.45 });
      this.shakeNear(e.pos, 0.35);
    } else if (e.type === 'space' && e.state === 'ascent') {
      // decolagem: a onda de pressão corre pelo chão a partir da plataforma (fumaça, chama e tremor ficam com o
      // `SpaceLaunch` do Programa Espacial, no relógio da contagem)
      this.airLayer.shockwave({ x: e.pos.x + SPACE_PAD[0], y: e.pos.y + SPACE_PAD[2] }, 8);
    } else if (e.type === 'missile') {
      const heavy = (e.gen ?? 1) >= 2 || !!e.nuclear;
      const radius = e.nuclear ? NUCLEAR.radius : e.cruise ? CRUISE.radius : missileSpec(e.gen ?? 1).radius;
      if (e.state === 'flight' && e.cruise) {
        // míssil de cruzeiro: a ignição é na saída da água (o borrifo fica com o AirLayer); só um tremor leve
        this.shakeNear(e.from, 0.15);
      } else if (e.state === 'flight') {
        // ignição: clarão, luz forte e nuvem de fumaça rolando a partir do silo
        if (heavy) this.effects.heavyIgnition(new THREE.Vector3(e.from.x, 0.4, e.from.y));
        else this.effects.ignition(new THREE.Vector3(e.from.x, 0.4, e.from.y));
        this.airLayer.shockwave(e.from, heavy ? 6 : 3);
        this.shakeNear(e.from, heavy ? 0.7 : 0.35);
      } else if (e.state === 'impact' && e.nuclear) {
        // detonação nuclear: clarão branco enorme e o cogumelo (NuclearBlast); a onda de choque, o tremor forte e o
        // som chegam depois do clarão, como de longe
        const at = new THREE.Vector3(e.target.x, 0, e.target.y);
        this.effects.flash(new THREE.Vector3(e.target.x, 8, e.target.y), radius * 2.6, '#fff6de', 1.6);
        this.effects.heavyMissileImpact(at, radius * 0.6);
        // luz do clarão pela reserva de luzes do Effects (uma luz nova na cena faria todos os materiais recompilarem)
        this.effects.light(at.clone().setY(radius * 0.4), '#ffd7a0', 2600, radius * 7, 5);
        this.shakeNear(e.target, 0.35);
        const blast = new NuclearBlast(at, radius, () => {
          for (const k of [1, 1.8, 2.8, 4]) this.airLayer.shockwave(e.target, radius * k);
          this.shakeNear(e.target, 2.2);
        });
        this.scene.add(blast.group);
        this.nukes.push(blast);
      } else if (e.state === 'impact') {
        // o interceptador do Domo errou: o ponto de encontro guardado não serve mais
        this.domeMeets.delete(e.launchId);
        if (this.isEpoch && !e.cruise) {
          this.effects.v2Impact(new THREE.Vector3(e.target.x, 0, e.target.y), radius);
          audio.lateRoar(e.target.x, e.target.y);
        } else if (heavy) this.effects.heavyMissileImpact(new THREE.Vector3(e.target.x, 0, e.target.y), radius);
        else this.effects.missileImpact(new THREE.Vector3(e.target.x, 0, e.target.y), radius);
        // duas ondas: o clarão rápido e a poeira mais lenta e larga (três no pesado)
        this.airLayer.shockwave(e.target, radius);
        this.airLayer.shockwave(e.target, radius * 2.2);
        if (heavy) this.airLayer.shockwave(e.target, radius * 3.4);
        this.shakeNear(e.target, heavy ? 1.3 : 0.95);
      } else if (e.state === 'intercepted' && this.domeMeets.has(e.launchId)) {
        // Domo de Ferro: o míssil explode no ponto de encontro com o interceptador, alto no céu; destroços caindo e a
        // fumaça escura da explosão contra o rastro branco dos interceptadores
        const at = this.domeMeets.get(e.launchId)!;
        this.domeMeets.delete(e.launchId);
        this.domeBursts.set(e.launchId, at);
        this.effects.airburst(at);
        this.effects.flash(at, 5, '#fff3d6', 0.5);
        this.effects.light(at, '#ffcf8a', 420, 60, 0.9);
        this.effects.plume(at.clone(), { count: 9, size: 2.4, rise: -1.2, life: 9, spread: 2.4, tone: 0.32 });
        this.shakeNear({ x: at.x, y: at.z }, 0.35);
      } else if (e.state === 'intercepted') {
        // interceptação: estouro alto no céu, sem dano no chão
        this.effects.airburst(new THREE.Vector3(e.target.x, 10, e.target.y));
        this.shakeNear(e.target, 0.2);
      }
    } else if (e.type === 'dome') {
      // Domo de Ferro: dois interceptadores saem dos lançadores e vão ao encontro do míssil
      const meet = missilePoint({ fx: e.from.x, fy: e.from.y, tx: e.target.x, ty: e.target.y }, e.meet);
      this.domeMeets.set(e.launchId, meet.clone());
      this.domeLayer.engage({
        domeId: e.domeId,
        center: new THREE.Vector3(e.pos.x, 0, e.pos.y),
        meet,
        fireDelay: e.fireDelay,
        flight: e.flight,
        hit: e.hit,
        onLaunch: (at) => audio.playAt('dome_launch', at.x, at.z),
      });
    }
    this.eventSound(e);
    if (e.type === 'tsunami') {
      // tsunami (11/11): o anel de espuma se abre pelo mar; ronco grave e tremor; aviso para todos
      // o mesmo campo da simulação (mar alcançado e faixa da costa): recorta a parede e diz onde a mata cai
      const cs = this.map.cellSize;
      const field = tsunamiField(this.map, Math.floor(e.pos.x / cs), Math.floor(e.pos.y / cs));
      const wave = new TsunamiWave(e.pos, e.speed, e.radius, this.map, field);
      this.scene.add(wave.group);
      const land: number[] = [];
      for (let i = 0; i < field.length; i++) if (field[i]! < Infinity && this.map.terrain[i] !== T.Water) land.push(i);
      land.sort((a, b) => field[a]! - field[b]! || a - b);
      this.tsunamis.push({ wave, field, land, next: 0 });
      audio.tsunamiSiren();
      // a onda gravada sai logo depois do estrondo da ogiva; o assessor avisa todos
      window.setTimeout(() => audio.tsunami(e.pos.x, e.pos.y), 900);
      audio.announce('tsunami');
      this.shakeNear(e.pos, 0.6);
      const text = e.owner === this.mySlot ? 'Nossa ogiva levantou um tsunami: a onda atinge navios e costas de todos, inclusive os nossos' : 'Explosão nuclear no mar: um tsunami se espalha e atinge navios e costas de todos';
      useHudStore.getState().pushWorldAlert({ icon: 'nuclear', title: 'Tsunami', text, tone: 'bad' });
      useHudStore.getState().pushEvent({ tick: e.tick, text: `Tsunami: ${text}`, tone: 'bad' });
      return;
    }
    if (e.type === 'spring') {
      const players = useAppStore.getState().match?.players ?? [];
      const a = springAlertText(e, this.mySlot, (slot) => {
        const p = players.find((x) => x.slot === slot);
        return p ? countryName(p.countryId) : `Nação ${slot + 1}`;
      });
      if (!a) return;
      if (a.world) useHudStore.getState().pushWorldAlert(a.world);
      useHudStore.getState().pushEvent({ tick: e.tick, text: a.log.text, tone: a.log.tone });
      audio.ui(a.log.tone === 'bad' ? 'warning' : a.world ? 'herald' : 'success');
      return;
    }
    if (e.type === 'world') {
      // alerta mundial: faixa no topo, som de anúncio e registro no painel de eventos
      const players = useAppStore.getState().match?.players ?? [];
      const a = worldAlertText(e, this.mySlot, (slot) => {
        const p = players.find((x) => x.slot === slot);
        return p ? countryName(p.countryId) : `Nação ${slot + 1}`;
      });
      useHudStore.getState().pushWorldAlert(a);
      // assessor fala os grandes momentos que nos tocam (08/11)
      const own = e.slot === this.mySlot;
      const say =
        e.kind === 'war' ? (e.other === this.mySlot ? 'war_us' : null)
        : e.kind === 'era' ? (own ? 'era' : null)
        : e.kind === 'nuclear' ? (e.phase === 'started' ? null : own ? 'nuclear_ours' : 'nuclear_other')
        : e.kind === 'project' ? (own && e.phase !== 'started' ? (this.isEpoch && e.buildingType === 'airship_hangar' ? 'project_zeppelin' : this.isEpoch && e.buildingType === 'missile_silo' ? 'project_v2' : 'project') : null)
        : null;
      if (say) audio.announce(say);
      // a declaração de guerra já entra no registro pela camada nacional; os outros, aqui
      if (e.kind !== 'war') useHudStore.getState().pushEvent({ tick: e.tick, text: a.big ? `${a.title}: ${a.text}` : a.text, tone: a.tone });
      audio.ui(a.tone === 'bad' ? 'warning' : 'herald');
      return;
    }
    const text = describeEvent(e, this.mySlot, e.type === 'production_halted' && e.rate ? e.rate * TREASURY.price[BUILDINGS[e.buildingType].gather!.resource] : 0);
    if (text && !(e.type === 'production_halted' && this.haltNotices.muted(e))) useHudStore.getState().pushEvent({ tick: e.tick, text: text.text, tone: text.tone });
  }

  /** Avisos de produção parada que já saíram há pouco (28/12). */
  private readonly haltNotices = new HaltNotices();

  private flareRay = new THREE.Raycaster();
  private flareTerrain: THREE.Object3D[] | null = null;
  private readonly flareHits: THREE.Intersection[] = [];

  /**
   * Oclusão do flare (VFX, 13/12): um raio da câmera até a fonte contra o chão do terreno (sem água nem decoração em
   * lote) e os prédios perto da linha. Poucas vezes por segundo, pelo `LensFlares`.
   */
  private flareBlocked(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const dir = tmpFlareDir.subVectors(to, from);
    const far = dir.length() - 0.8;
    if (far <= 0) return false;
    dir.normalize();
    this.flareRay.set(from, dir);
    this.flareRay.far = far;
    // prédios: só os que passam perto da linha (distância do centro ao raio), pelo colisor do modelo (26/12: o raio contra a
    // malha inteira do chão e dos prédios custava vários milissegundos, algumas vezes por segundo)
    for (const b of this.buildings.values())
      if (this.flareRay.ray.distanceSqToPoint(b.visual.group.position) < (b.visual.footprint + 2) ** 2 && b.visual.blocks(from, dir, far)) return true;
    // chão do mapa: anda pela linha sobre a altura desenhada
    const W = this.map.width * this.map.cellSize;
    const H = this.map.height * this.map.cellSize;
    const inside = (x: number, z: number): boolean => x >= 0 && z >= 0 && x <= W && z <= H;
    if (inside(from.x, from.z) && inside(to.x, to.z)) {
      for (let t = 0; t < far; t += 0.4) if (from.y + dir.y * t < this.terrain.heightAt(from.x + dir.x * t, from.z + dir.z * t)) return true;
      return false;
    }
    if (!this.flareTerrain) {
      const list: THREE.Object3D[] = [];
      const water = new Set<THREE.Object3D>(this.terrain.waterParts);
      this.terrain.group.traverse((o) => {
        if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !water.has(o)) list.push(o);
      });
      this.flareTerrain = list;
    }
    this.flareHits.length = 0;
    this.flareRay.intersectObjects(this.flareTerrain, true, this.flareHits);
    return this.flareHits.some((h) => solidHit(h.object));
  }

  /** Lançamentos do Programa Espacial: luz da chama (reserva do Effects) e tremor contínuo pela proximidade da câmera. */
  private launchRumble(dt: number): void {
    for (const t of this.buildings.values()) {
      if (t.snap.type !== 'space_center') continue;
      // luz da chama do lançamento, pela reserva de luzes (renovada a cada quadro enquanto queima)
      const power = t.visual.launchFlame(this.launchLightAt);
      if (power > 0) {
        this.effects.light(this.launchLightAt, '#ffc98a', (380 + Math.random() * 90) * power, 40, 0.15);
        this.effects.flares.feed(`space:${t.snap.id}`, 'space', this.launchLightAt, power);
      }
      if (this.suspended || useSettingsStore.getState().reducedMotion || prefersReducedMotion()) continue;
      const r = t.visual.launchRumble;
      if (r < 0.01) continue;
      const d = Math.hypot(t.visual.group.position.x - this.cameraCtl.target.x, t.visual.group.position.z - this.cameraCtl.target.z);
      const near = 1 - Math.min(1, d / (this.cameraCtl.distance * 2.2));
      if (near > 0) this.cameraCtl.shake(r * near * dt * 2.4, 0.42 * r * near);
    }
  }

  /** Tremor de câmera proporcional à proximidade do que o jogador está olhando (sem movimento reduzido). */
  private shakeNear(at: { x: number; y: number }, amount: number): void {
    if (this.suspended || useSettingsStore.getState().reducedMotion || prefersReducedMotion()) return;
    const d = Math.hypot(at.x - this.cameraCtl.target.x, at.y - this.cameraCtl.target.z);
    const near = 1 - Math.min(1, d / (this.cameraCtl.distance * 1.6));
    if (near > 0) this.cameraCtl.shake(amount * near);
  }

  /**
   * Tremor de explosão pela distância da própria câmera (08/12, 1.8.9): só treme com a câmera perto (rente ao chão, na
   * visão aproximada ou com zoom baixo); com a câmera alta do RTS, mesmo uma explosão no centro da tela quase não mexe.
   * Explosões seguidas somam até um teto (um bombardeio sacode, mas não vira terremoto).
   */
  private blastShake(at: THREE.Vector3, big: boolean): void {
    if (this.suspended || this.paused || useSettingsStore.getState().reducedMotion || prefersReducedMotion()) return;
    const amount = blastShakeAmount(this.camera.position.distanceTo(at), big);
    if (amount > 0) this.cameraCtl.shake(amount, big ? 0.8 : 0.55);
  }

  /** Tranco da última explosão grande na imagem (0..1), que some em meio segundo. */
  private jolt = 0;

  /**
   * Explosão da Grande Guerra sentida por tudo em volta (26/12): a câmera treme também do alto, a infantaria perto se encolhe
   * (ou é jogada, se morreu nela), a imagem dá um tranco e a terra volta ao chão com barulho.
   */
  private epochBlastFelt(at: THREE.Vector3, big: boolean): void {
    if (this.suspended || this.paused) return;
    const reach = big ? 7.5 : 4;
    const push = (v: UnitVisual): void => {
      if (UNITS[v.type].armor === 'vehicle' || UNITS[v.type].naval) return;
      const dx = v.renderPos.x - at.x;
      const dz = v.renderPos.y - at.z;
      const d = Math.hypot(dx, dz);
      if (d < reach) v.flinch(dx + 1e-3, dz, Math.pow(1 - d / reach, 0.6) * (big ? 1 : 0.8));
    };
    for (const u of this.units.values()) push(u.visual);
    for (const v of this.dying) push(v);
    const far = this.camera.position.distanceTo(at);
    if (big) audio.earthRain(at.x, at.z, 1);
    if (useSettingsStore.getState().reducedMotion || prefersReducedMotion()) return;
    const amount = epochShakeAmount(far, big);
    // pancadas em sequência (barragem) chegam a um teto menor de longe: sacode, não enjoa
    if (amount > 0) this.cameraCtl.shake(amount, far < 30 ? (big ? 0.85 : 0.6) : big ? 0.6 : 0.4);
    if (big) this.jolt = Math.max(this.jolt, 0.8 * Math.max(0, 1 - far / 70));
    if (big && this.cameraCtl.closeUp && far < 13) audio.concussion(1 - far / 18);
  }

  /** Uma vez por segundo com luta recente: véu de fumaça sobre ela e, na visão rente ao chão, clarões no horizonte. */
  private epochFront(rumble: boolean): void {
    const f = this.fights[Math.floor(Math.random() * this.fights.length)];
    if (f) this.effects.haze(f.x, f.y);
    if (!rumble || !this.cameraCtl.closeUp) return;
    const c = this.cameraCtl;
    const night = climateUniforms.uNight.value;
    // à frente da câmera, para o lado da luta quando ela está no quadro; a luz chega antes do som
    const ahead = Math.atan2(-Math.cos(c.yaw), -Math.sin(c.yaw));
    const to = f ? Math.atan2(f.y - c.target.z, f.x - c.target.x) : ahead;
    const off = Math.atan2(Math.sin(to - ahead), Math.cos(to - ahead));
    const a = ahead + THREE.MathUtils.clamp(off, -0.5, 0.5) + (Math.random() - 0.5) * 0.4;
    for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++)
      this.effects.later(i * (0.09 + Math.random() * 0.16), () => {
        const b = a + (Math.random() - 0.5) * 0.16;
        this.effects.horizonFlash(new THREE.Vector3(c.target.x + Math.cos(b) * 150, 1, c.target.z + Math.sin(b) * 150), 16 + Math.random() * 14, 0.16 + 0.5 * night, 0.3 + Math.random() * 0.25);
      });
  }

  /** O apito do ataque: só na Grande Guerra, com pelo menos seis esquadras a pé na ordem. */
  private overTheTop(ids: readonly number[]): void {
    if (!this.isEpoch) return;
    const foot = ids.map((id) => this.units.get(id)).filter((u) => u && UNITS[u.visual.type].armor === 'infantry');
    if (foot.length < 6) return;
    const p = foot[0]!.visual.renderPos;
    audio.officerWhistle(p.x, p.y);
  }

  /**
   * Tremor do disparo dos veículos pesados, só na visão aproximada: bem fraco, some com a
   * distância do veículo à câmera e não soma além de um teto (rajadas não viram terremoto).
   */
  private closeUpRecoilShake(at: { x: number; y: number }, type: UnitType): void {
    if (!this.cameraCtl.closeUp) return;
    const amount = HEAVY_FIRE_SHAKE[type];
    if (!amount) return;
    if (this.suspended || useSettingsStore.getState().reducedMotion || prefersReducedMotion()) return;
    const d = Math.hypot(at.x - this.cameraCtl.target.x, at.y - this.cameraCtl.target.z);
    const near = 1 - Math.min(1, d / 14);
    if (near > 0) this.cameraCtl.shake(amount * near, 0.5);
  }

  /**
   * Névoa de guerra do cliente, calculada a partir das próprias entidades (o servidor já filtra o
   * que é enviado; aqui é só a representação visual: inexplorado, explorado e visível).
   */
  /**
   * Recorte da decoração pela vista (19/12, `render/decorView.ts`): árvores, arbustos e pedras fora da câmera, do reflexo
   * da água e do volume da sombra saem do buffer. Cada passe continua desenhando tudo o que enxerga.
   */
  private cullDecor(rest = false): void {
    this.camera.updateMatrixWorld();
    const sun = this.sun;
    let shadow: THREE.Frustum | null = null;
    if (sun) {
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
      shadow = sun.shadow.getFrustum();
    }
    this.terrain.cullDecor(this.camera, shadow, rest, sun ? this.sunVec.subVectors(sun.position, sun.target.position).normalize() : null);
  }

  private updateFog(): void {
    const w = this.map.width;
    const h = this.map.height;
    const cs = this.map.cellSize;
    // o mesmo buffer a cada snapshot (antes, um novo por snapshot: lixo para o coletor no meio da partida)
    const visible = (this.fogVisible ??= new Uint8Array(w * h));
    visible.fill(0);
    const mark = (px: number, py: number, sight: number) => {
      const cx = px / cs;
      const cy = py / cs;
      const r = sight / cs;
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++)
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) {
          const dx = x + 0.5 - cx;
          const dy = y + 0.5 - cy;
          if (dx * dx + dy * dy <= r * r) visible[y * w + x] = 1;
        }
    };
    for (const t of this.units.values()) if (t.snap.owner === this.mySlot) mark(t.snap.x, t.snap.y, UNITS[t.snap.type].sight);
    for (const r of this.snapshot?.air?.reveals ?? []) mark(r.x, r.y, r.r);
    // aviões próprios em voo revelam a área por onde passam (na posição interpolada do desenho)
    for (const f of this.snapshot?.air?.flights ?? []) {
      if (f.owner !== this.mySlot) continue;
      const p = this.airLayer.flightPosition(f.id) ?? { x: f.x, y: f.y };
      mark(p.x, p.y, FLIGHT_SIGHT[f.plane]);
    }
    // drones próprios (com ou sem piloto) revelam a área embaixo, como no servidor (`DRONE.sight`)
    for (const d of this.snapshot?.air?.drones ?? []) {
      if (d.owner !== this.mySlot) continue;
      const v = this.airLayer.droneView(d.id);
      mark(v ? v.pos.x : d.x, v ? v.pos.z : d.y, FLIGHT_SIGHT.drone);
    }
    for (const t of this.buildings.values()) {
      if (t.snap.owner !== this.mySlot) continue;
      const size = sizeOf(t.snap);
      mark((t.snap.cx + size / 2) * cs, (t.snap.cy + size / 2) * cs, BUILDINGS[t.snap.type].sight);
    }
    // Sandbox com o mapa revelado, ou satélite em órbita (Programa Espacial): tudo à vista
    if (this.snapshot?.sandbox?.reveal || this.snapshot?.players.find((p) => p.slot === this.mySlot)?.satellite) visible.fill(1);
    const tex = this.fogTexture.image.data as Uint8Array;
    let texChanged = false;
    for (let i = 0; i < w * h; i++) {
      // célula descoberta agora: as fronteiras dela passam a aparecer
      // (em terra de ninguém não há fronteira para aparecer)
      if (this.fogState[i] === 0 && this.territory[i]! >= 0 && (visible[i] || this.territory[i] === this.mySlot)) this.bordersDirty = true;
      // o próprio território está sempre à vista, como no servidor (28/12, `recomputeVisibility`)
      if (visible[i] || this.territory[i] === this.mySlot) this.fogState[i] = 2;
      else if (this.fogState[i] === 2) this.fogState[i] = 1;
      const v = this.fogState[i] === 2 ? 255 : this.fogState[i] === 1 ? 115 : 0;
      if (tex[i] !== v) {
        tex[i] = v;
        texChanged = true;
      }
    }
    // a textura só volta para a placa quando alguma célula mudou (parado, a névoa fica igual)
    if (texChanged) this.fogTexture.needsUpdate = true;
  }

  /** Células vistas agora (reaproveitado entre snapshots). */
  private fogVisible: Uint8Array | null = null;
  /** Há terra recém-explorada ou território novo: as fronteiras precisam ser redesenhadas. */
  private bordersDirty = false;
  /** A cena do quadro numa volta só (26/12, `FrameScene`). */
  private readonly frameScene: FrameScene;
  /** Lotes vizinhos iguais sem refazer as contas do three.js (28/12, `directDraw.ts`). */
  readonly direct: DirectDraw;
  /** Trabalhos pesados que esperam um quadro com folga (26/12, `perf/scheduler.ts`). */
  private readonly agenda = new FrameScheduler();
  private decorWide = false;
  /** Leituras da placa sem parar a página (28/12). */
  private readonly calmReads: CalmReads;
  /** Tela rápida que o aparelho não acompanha: metade certinha em vez de aos trancos (só no celular, 28/12). */
  private pacer: FramePacer | null = null;

  /** Orçamento do quadro (ms): o da meta ou, numa tela mais rápida que ela, o da tela. */
  private frameBudget(): number {
    const hz = this.kgps.refreshHz && (this.pacer?.locked ? this.kgps.refreshHz / 2 : this.kgps.refreshHz);
    return Math.min(this.kgps.target.budgetMs, hz ? 1000 / hz : Infinity);
  }

  /** Sem água na vista, a exposição lê a imagem que o quadro acabou de desenhar; com água, a cena vai de novo, numa miniatura. */
  private exposureFromFrame(): boolean {
    return !!this.postFx && this.postFxOn && this.postFx.needed && !this.terrain.waterSeen();
  }

  /** Modelos que podem aparecer, montados antes da hora (`ModelQueue`). */
  private readonly models = new ModelQueue();
  private readonly modelEras = new Map<number, number>();

  /** Pede os modelos de tropa e de prédio que um país pode pôr em campo na era dele (o que já existe não é refeito). */
  private queueModels(slot: number, era: number): void {
    this.modelEras.set(slot, era);
    if (this.opts.battle || this.opts.preset === 'low') return;
    const epoch = this.isEpoch ? (this.war39 ? 2 : 1) : 0;
    const style = this.localStyle(slot);
    for (const t of Object.keys(UNITS) as UnitType[])
      if (unitEra(t, epoch) <= era && (epoch || !UNITS[t].epochOnly)) this.models.want(unitModelKey(t, era, slot), () => unitModel(t, era, slot));
    for (const t of Object.keys(BUILDINGS) as BuildingType[]) {
      // com arquitetura evolutiva o modelo depende do estágio e do estilo de cada prédio
      if (buildingEra(t, epoch) > era || isArchType(t)) continue;
      const war = epoch || era;
      this.models.want(`${t}|${style}|${war}`, () => buildingModel(t, 1, null, style, null, war));
    }
  }

  /** O que um prédio já à vista vai mostrar daqui a pouco: campos da fazenda em obra e o modelo da reforma (27/12). */
  private queueVisual(v: BuildingVisual): void {
    const fields = v.fieldsKey;
    if (fields) this.models.want(fields, () => v.stepFields());
    const next = v.nextModel;
    if (next) this.models.want(next.key, next.build);
  }

  /** Atrás da tela de carregamento a fila anda depressa: vários modelos por quadro, sem prender a página. */
  private warmModels(): void {
    const t0 = performance.now();
    while (this.models.pending && performance.now() - t0 < 24) this.models.step();
  }

  private setupAgenda(): void {
    this.agenda.add({ id: 'models', maxWait: 4000, due: () => this.models.pending > 0 && !this.fpv.active, run: () => this.models.step() });
    // pilotando o drone a câmera anda o tempo todo: sonda, exposição e fronteiras ficam congeladas no voo
    const free = (): boolean => !this.fpv.active;
    const probe = this.probe;
    if (probe)
      this.agenda.add({
        id: 'probe',
        maxWait: 250,
        due: () => free() && probe.busy && (!probe.drawsScene || this.decorWide),
        run: () => void probe.advance(this.terrain.waterParts),
      });
    const exposure = this.exposure;
    if (exposure) {
      this.agenda.add({
        id: 'exposure',
        maxWait: 400,
        due: (now) => free() && this.exposureLive && exposure.due(now) && !this.exposureFromFrame(),
        run: (now) => exposure.measure(this.scene, this.camera, now, this.terrain.waterParts),
      });
    }
    this.agenda.add({
      id: 'borders',
      maxWait: 200,
      // fronteiras só em terra já explorada (como no minimapa), redesenhadas no máximo 2× por segundo
      due: (now) => free() && this.bordersDirty && now - this.bordersAt > 500,
      run: (now) => {
        this.bordersDirty = false;
        this.bordersAt = now;
        this.territoryLayer.update(this.territory, this.fogState);
      },
    });
  }
  private bordersAt = 0;

  // ------------------------------------------------------------ laço de renderização

  /** Tempo gasto aplicando snapshots desde o último quadro: conta no orçamento da agenda e adia o painel (27/12). */
  private appliedMs = 0;

  private frame = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    this.calmReads.frame();
    if (this.pacer && this.open && !this.suspended) {
      const was = this.pacer.locked;
      const draw = this.pacer.step(now);
      if (was !== this.pacer.locked) this.kgps.invalidate(now, was ? 'ritmo livre' : 'ritmo constante');
      if (!draw) return;
    }
    const workStart = performance.now();
    const interval = Math.max(0, now - this.lastFrame);
    const applied = this.appliedMs;
    this.appliedMs = 0;
    let busyFrame = applied > 0;
    // o ajuste automático pode trocar a resolução, e isso apaga a tela: só antes de desenhar (no fim do quadro, piscava)
    if (this.perfNext) this.perfFrame(...this.perfNext);
    this.perfNext = null;
    // o mapa está andando sob o dedo (ou deslizando): nada que possa esperar divide o quadro com ele
    const moving = this.touch.moving || this.cameraCtl.gliding;
    this.renderer.info.reset();
    const dt = frameDt(now, this.lastFrame); // nunca negativo; limitado após perder o foco
    this.lastFrame = now;
    // relógio da água: o mesmo para o shader e para os navios deste quadro
    waterField.time = now / 1000;

    // pilotando o drone, WASD e as setas são o manche (a câmera do mapa não anda)
    if (!this.fpv.active) this.updateCameraFromKeys(dt);
    if (this.intro && !this.suspended && this.open) {
      // o zoom do jogador interrompe a aproximação (ver zoomBy)
      const t0 = this.intro.t;
      this.intro.t = Math.min(1, t0 + dt / (this.intro.secs ?? 0.9));
      // batalha: chega depressa e assenta; abertura da Grande Guerra: parte e para devagar
      const slow = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
      const e = this.intro.secs ? slow(this.intro.t) : 1 - (1 - this.intro.t) ** 3;
      if (this.intro.yaw) this.cameraCtl.rotate(-this.intro.yaw * (slow(this.intro.t) - slow(t0)));
      this.cameraCtl.distance = this.intro.from + (this.intro.to - this.intro.from) * e;
      if (this.intro.t >= 1) this.intro = null;
    }
    if (this.film && !this.suspended && this.open) this.stepFilm(performance.now());
    if (this.placed.length) this.settlePlaced(now);
    if (this.carry) this.carryEdge(dt);
    this.updateFollow(dt);
    this.reportView(now);
    this.cameraCtl.tick(dt);
    this.cameraCtl.apply();
    if (this.opts.profile.cinematic) {
      // o uniforme é de todas as cenas: a ativa impõe o seu estado (K-07)
      if (this.hudActive) cloudUniforms.uCloudStrength.value = this.cloudsOn ? CLOUD_SHADOW_STRENGTH : 0;
      // as nuvens andam com o mesmo vento da fumaça (≈2,4 unidades/s)
      const o = cloudUniforms.uCloudOffset.value;
      o.set((o.x - 0.94 * CLOUD_DRIFT * dt) % 1, (o.y - 0.34 * CLOUD_DRIFT * dt) % 1);
    }

    const alpha = this.clock.alpha(now, this.paused, this.speed);
    // K-08: com o quadro pesado, tropas longe da câmera animam a cada 2 quadros (metade por vez)
    const farR = this.farAnimEvery > 1 ? Math.max(30, this.cameraCtl.distance * 0.8) * (this.farAnimEvery > 2 ? 0.5 : 1) : Infinity;
    const camT = this.cameraCtl.target;
    // guarnição dos obuseiros: as peças desenham no lote desta cena durante o laço das tropas
    setTowedCrewLayer(this.towedCrew);
    this.towedCrew.begin();
    for (const t of this.units.values()) {
      const v = t.visual;
      v.renderPos.lerpVectors(t.prev, t.curr, alpha);
      let df = t.currFacing - t.prevFacing;
      df = Math.atan2(Math.sin(df), Math.cos(df));
      v.facing = t.prevFacing + df * alpha;
      const target = t.snap.targetId !== null ? this.positionOf(t.snap.targetId) : null;
      const aim = target ? Math.atan2(target.y - v.renderPos.y, target.x - v.renderPos.x) : t.snap.type === 'mobile_aa' ? this.airshipBearing(t.snap.owner, v.renderPos) : null;
      v.aimHigh = !target && aim !== null;
      const frac = t.snap.hp / t.snap.maxHp;
      const selected = this.selection.has(t.snap.id);
      v.setSelected(selected);
      // na visão aproximada a barra de vida (em escala do mundo) cobriria a tela: fica só no painel
      const far = farR !== Infinity && (v.renderPos.x - camT.x) ** 2 + (v.renderPos.y - camT.z) ** 2 > farR * farR;
      // fora do quadro a pose só precisa estar pronta quando a tropa voltar (a folga do corte é larga)
      const every = v.offscreen ? Math.max(OFFSCREEN_ANIM_EVERY, this.farAnimEvery) : far ? this.farAnimEvery : 1;
      const animate = every === 1 || (this.frameNo + (t.snap.id >>> 0)) % every === 0;
      v.setDescent(t.snap.descent, t.snap.descentSecs, dt);
      v.setLay(t.snap.lay, t.snap.aim);
      v.update(dt, t.snap.activity === 'moving' || t.snap.activity === 'chasing', aim, frac, (selected || frac < 0.999) && !this.cameraCtl.closeUp, this.camera, t.snap.activity === 'attacking', animate);
      v.setReload(t.snap.reload !== undefined && !this.cameraCtl.closeUp ? t.snap.reload : null, this.camera);
      v.setRank(t.snap.rank ?? 0, !this.cameraCtl.closeUp, this.camera);
      if (t.snap.owner === this.mySlot) v.setHonours(legendOf(t.snap.id)?.feats.length ?? 0, now, this.cameraCtl.yaw);
      v.setEra(t.snap.era ?? 1);
      v.setCamo(t.snap.camo === true);
    }
    this.coast?.update(dt, (id) => this.positionOf(id), (at, owner) => this.shipNear(at, owner), (at) => {
      this.viewSphere.center.copy(at);
      this.viewSphere.radius = 3;
      return this.viewFrustum.intersectsSphere(this.viewSphere);
    });
    this.towedCrew.end();
    this.nests?.update(dt, this.camera, (id) => this.positionOf(id), (x, y) => this.surfaceHeight(x, y));
    this.updatePlates(dt, now);
    const sites = this.fireSites;
    sites.length = 0;
    // com o colisor do modelo (16/12) um estágio custa ~0,3–2 ms: dois prédios por quadro; sem destruição detalhada
    // (Mobile/Baixo e Equilibrado, 2.0.5), nenhum: o prédio não troca de estágio nem solta pedaços
    damageBudget.left = this.opts.profile.destruction ? 2 : 0;
    // pontos do fogo: três prédios novos por quadro (~0,1 ms cada; o fogo começa fraco, o atraso não se vê)
    let anchorBudget = 3;
    for (const t of this.buildings.values()) {
      const frac = t.snap.hp / t.snap.maxHp;
      const selected = this.selection.has(t.snap.id);
      const upgrading = !!t.snap.upgrade;
      t.visual.setSelected(selected);
      const rally = t.snap.rally ? new THREE.Vector2(t.snap.rally.x, t.snap.rally.y) : null;
      t.visual.update(dt, t.snap.progress, frac, (selected || frac < 0.999 || t.snap.progress < 1 || upgrading) && !this.cameraCtl.closeUp, this.camera, rally, selected && t.snap.owner === this.mySlot, upgrading, t.snap.status === undefined || t.snap.status === 'ok');
      if (t.visual.stepFacing(dt)) this.shadowDirty = true;
      const breaks = t.visual.takeBreaks();
      if (breaks) {
        // os pedaços vão cair também neste prédio: a superfície dele precisa existir já
        if (!t.visual.hasSurface) t.visual.surfaceAt(0, 0, true);
        this.dropChunks(t, breaks);
      }
      // prédio pronto e muito danificado pega fogo antes de cair (o lembrado na névoa, não: não se vê o agora)
      const level = t.snap.progress >= 1 && !t.visual.remembered && !NO_FIRE.has(t.snap.type) ? fireLevel(frac) : 0;
      if (level > 0) {
        const ready = t.visual.hasFireAnchors;
        const anchors = t.visual.fireAnchors(anchorBudget > 0);
        if (!ready && anchors) anchorBudget--;
        sites.push({ id: t.snap.id, x: t.visual.group.position.x, z: t.visual.group.position.z, size: t.visual.footprint, height: t.visual.roofHeight, level, anchors });
      }
    }
    // prédio em chamas desabando: o fogo desce com o telhado e se apaga ao virar ruína (a ruína tem o próprio fogo)
    for (const [col, f] of this.fallingFires) {
      let ok = true;
      for (let i = 0; i < f.rest.length && ok; i++) ok = col.follow(f.rest[i]!, f.now[i]!);
      if (!ok) {
        this.fallingFires.delete(col);
        continue;
      }
      sites.push({ id: f.id, x: col.x, z: col.z, size: f.size, height: f.height, level: f.level * (1 - 0.75 * col.progress), anchors: f.now });
    }
    this.fires.update(dt, sites, this.camera, climateUniforms.uNight.value, this.paused);
    this.cargo.frame(alpha, dt);
    this.airLayer.airships.setFocus(this.camera.position, this.airshipFocus());
    this.airLayer.frame(alpha, dt, this.paused);
    this.rocketPads?.update((id) => this.airLayer.padPhase(id), (id) => this.rocketStock.get(id) ?? null);
    this.frameFpv(dt);
    this.ambient.update(this.paused ? 0 : dt);
    this.traffic.update(this.paused ? 0 : dt);
    if (this.springLayer && this.map.spring) {
      // anel e luzes só depois que o centro foi explorado (na névoa não ficam riscando a tela escura)
      const sp = this.map.spring;
      const seen = (this.fogState[(sp.cy + sp.size / 2) * this.map.width + sp.cx + sp.size / 2] ?? 0) > 0;
      this.springLayer.update(this.snapshot?.spring, now / 1000, this.paused ? 0 : dt, seen);
    }
    this.seaOil?.update(this.cameraCtl.target.x, this.cameraCtl.target.z, true, this.seaTaken);
    // os foguetes andam no relógio da simulação: param na pausa e aceleram com a velocidade
    this.rocketLayer.update(this.paused ? 0 : dt * this.speed);
    this.domeLayer.update(this.paused ? 0 : dt * this.speed);
    this.projectiles.update(this.paused ? 0 : dt * this.speed);
    for (let i = this.dying.length - 1; i >= 0; i--)
      if (!this.dying[i]!.updateDeath(dt)) {
        this.dying[i]!.dispose();
        this.dying.splice(i, 1);
      }
    this.trackMarks.update(dt);
    this.mineLayer.tick(dt);
    this.updateServiceRing();
    this.updateAirTargeting();
    if (this.hudActive) {
      audio.setListener(this.cameraCtl.target.x, this.cameraCtl.target.z, this.cameraCtl.distance, this.cameraCtl.yaw);
      this.updateProductionSound();
      this.engineAudioAcc += dt;
      if (this.engineAudioAcc > 0.25) {
        this.engineAudioAcc = 0;
        this.updateEngineSound();
      }
    }
    this.updateRouteInspection();
    this.animateTutorialMarks();
    if (this.weather) this.effects.storm = this.weather.state.storm;
    this.effects.update(dt);
    this.surfaceBudget = 2;
    this.rubble.update(dt, this.rubbleGround);
    this.flatWires.update(this.paused ? 0 : dt);
    if (this.collapses.length) this.collapses = this.collapses.filter((c) => c.update(dt) || (this.endCollapse(c), false));
    this.launchRumble(dt);
    for (let i = this.nukes.length - 1; i >= 0; i--)
      if (!this.nukes[i]!.update(this.paused ? 0 : dt)) {
        this.nukes[i]!.dispose();
        this.nukes.splice(i, 1);
      }
    // a onda anda no ritmo do jogo (a simulação também)
    for (let i = this.tsunamis.length - 1; i >= 0; i--) {
      const ts = this.tsunamis[i]!;
      const alive = ts.wave.update(this.paused ? 0 : dt * this.speed);
      // a frente passou pela costa: mata vira planície (como no servidor) e árvores e enfeites da faixa somem
      const front = ts.wave.front / this.map.cellSize;
      const swept: number[] = [];
      while (ts.next < ts.land.length && (ts.field[ts.land[ts.next]!]! <= front || !alive)) {
        const c = ts.land[ts.next++]!;
        if (this.map.terrain[c] === T.Forest) {
          this.map.terrain[c] = T.Plains;
          this.deposits.cellDeposit[c] = -1;
          swept.push(c);
        }
        this.clearedCells.add(c);
      }
      if (swept.length) this.terrain.repaint(swept);
      if (ts.next) this.decorKey = '';
      if (!alive) {
        ts.wave.dispose();
        this.tsunamis.splice(i, 1);
      }
    }
    this.citizens.update(this.paused ? 0 : dt * this.speed);
    climateUniforms.uAlarm.value += (this.alarmWant - climateUniforms.uAlarm.value) * Math.min(1, dt * 0.5);
    if (this.feteUntil) this.fete(performance.now());
    if (!this.open) this.warmModels();
    if (!this.suspended && !this.holdDraw && !this.guard.gone) {
      this.aide?.update(now, dt);
      // clima e hora: o relógio anda com a velocidade do jogo entre um snapshot e outro
      if (!this.paused) this.clockSeconds += dt * this.speed;
      this.clockSeconds += (this.simSeconds - this.clockSeconds) * Math.min(1, dt * 0.5);
      if (this.weather) {
        this.weather.update(this.clockSeconds, dt, this.cameraCtl.target, this.cameraCtl.distance, this.renderer.domElement.height);
        this.roadLayer.setNight(climateUniforms.uNight.value);
        this.weatherAudioAcc += dt;
        if (this.weatherAudioAcc > 0.5) {
          this.weatherAudioAcc = 0;
          const w = this.weather.state;
          audio.setWeather(w.rain, w.snow);
          if (this.hudActive) {
            const hour = Math.floor(dayLight(this.clockSeconds).hour * 4) / 4;
            const weather = w.snow > 0.15 ? 'snow' : w.storm > 0.3 ? 'storm' : w.rain > 0.15 ? 'rain' : 'clear';
            const cur = useHudStore.getState().sky;
            if (!cur || cur.hour !== hour || cur.weather !== weather) useHudStore.getState().set({ sky: { hour, weather, climate: CLIMATE_LABELS[this.climate] } });
          }
        }
      }
      this.sky.position.copy(this.camera.position);
      (this.sky.material as THREE.ShaderMaterial).uniforms.uTime!.value = now / 1000;
      this.terrain.update(waterField.time);
      // areia do Deserto: o vento apaga as marcas aos poucos; só os blocos mudados vão para a placa
      if (this.terrain.sand) {
        this.terrain.sand.update(dt);
        this.terrain.sand.flush();
      }
      this.updateWater(dt);
      this.updateThreat(now);
      // vento das folhas (movimento reduzido: parado)
      windUniforms.uWindTime.value = useSettingsStore.getState().reducedMotion || prefersReducedMotion() ? 0 : now / 1000;
      this.shadowFollow?.update(this.cameraCtl.target, this.cameraCtl.distance);
      if (this.probeLive && !this.fpv.active) this.probe?.begin(this.cameraCtl.target, now);
      // a sonda olha em volta inteira: a decoração fora da vista fica no fim do buffer enquanto ela captura
      const wide = !!this.probe?.busy && this.probe.drawsScene;
      this.decorWide = wide;
      this.cullDecor(wide);
      // tempo de GPU do quadro inteiro (sombra, cena, reflexo, pós-processamento), 1 a cada 10 quadros
      this.gpuTimer?.begin();
      if (this.opts.shadows && (this.shadowDirty || this.frameNo % this.shadowInterval === 0)) {
        this.renderer.shadowMap.needsUpdate = true;
        this.shadowDirty = false;
      }
      this.frameNo++;
      this.effects.flares.update(this.paused ? 0 : dt, this.camera, climateUniforms.uNight.value);
      this.rehearse();
      this.cullUnits();
      if (this.isEpoch) {
        this.jolt = Math.max(0, this.jolt - dt * 2.4);
        this.effects.viewScale = 1 + 0.6 * Math.min(1, Math.max(0, (this.cameraCtl.distance - 12) / 36));
        this.postFx?.setEpoch(useSettingsStore.getState().reducedMotion || prefersReducedMotion() ? 0 : 1, this.jolt * this.jolt);
      }
      this.frameScene.collect(this.camera);
      this.frameScene.run(() => {
        if (this.aide?.shot) {
          // rosto em tela cheia: o mapa não é desenhado neste quadro; a sombra dele fica para o próximo
          this.shadowDirty = true;
          this.aide.drawFull(now, this.sized.w, this.sized.h);
          if (this.aide.passing) this.aide.keep();
        }
        if (!this.aide?.shot || this.aide.passing) {
          this.terrain.reflect(this.renderer, this.scene, this.camera);
          if (this.postFx && this.postFxOn && this.postFx.needed) this.postFx.render();
          else this.renderer.render(this.scene, this.camera);
          this.aide?.layOver(now);
          if (this.aide && !this.aide.shot && this.aideBox) this.drawAide();
        }
        // reflexos do cenário e medição da exposição: um por quadro, no quadro que tem folga (agenda do KGPS)
        // enquanto os shaders compilam (abertura da partida), os modelos adiantam sem esperar folga
        if (now < this.compilingUntil && this.models.pending) this.models.step();
        // com o dedo movendo o mapa, só roda o que já passou do prazo (28/12)
        else if (this.agenda.tick(now, moving ? Infinity : applied + performance.now() - workStart, this.frameBudget(), () => performance.now())) busyFrame = true;
      });
      if (this.photoAt && this.hudActive && performance.now() >= this.photoAt) {
        // só neste ponto o canvas ainda tem o quadro desenhado
        this.photoAt = 0;
        useChronicleStore.setState({ photo: newsPhoto(this.renderer.domElement) });
      }
      this.programs.hold(this.renderer.info.programs);
      // ar quente: o pós-processamento já leu (ou não está ligado); o próximo quadro começa vazio
      heatSources.length = 0;
      if (this.exposureLive && !this.fpv.active) {
        this.exposure?.look(this.cameraCtl.target, this.cameraCtl.distance);
        this.exposure?.adapt(dt);
      }
      this.gpuTimer?.end();
    }
    if (this.gpuTimer)
      for (const gpuMs of this.gpuTimer.poll()) {
        this.kgps.gpuSample(now, gpuMs);
        if (this.hudActive) perfProbe.gpuSample(gpuMs);
      }
    if (!this.open && !this.suspended) this.tryOpen(interval);
    this.trackFirstMinute(now, interval);
    this.perfNext = [now, interval, performance.now() - workStart];

    this.frames++;
    if (now - this.fpsTime >= 1000) {
      this.fps = Math.round((this.frames * 1000) / (now - this.fpsTime));
      this.frames = 0;
      this.fpsTime = now;
    }
    // a cadência do painel espera um quadro sem dados do servidor nem trabalho da agenda; seleção e resposta a ordem, nunca
    if (now - this.lastHud >= (moving ? HUD_MOVING_MS : HUD_INTERVAL_MS) + (busyFrame ? HUD_YIELD_MS : 0) || this.hudFresh || this.selectionChanged()) {
      this.hudFresh = false;
      this.lastHud = now;
      this.publishHud();
    }
    if (this.hudActive && now - this.lastPerf >= PERF_HUD_INTERVAL_MS) {
      this.lastPerf = now;
      useHudStore.getState().set({ perf: this.perfReport(now) });
    }
  };

  // ------------------------------------------------------------ desempenho (KAICS + KGPS)

  /**
   * Declara ao KAICS os botões gráficos desta cena, cada um com níveis, piso de qualidade, custo
   * visual de cada passo e leitura do estado real no renderizador. Só entra o que o preset ligou.
   */
  private setupPerf(): void {
    const r = this.renderer;
    const kaics = new Kaics(probeCapabilities(r.getContext(), r.capabilities.maxTextureSize), this.opts.adaptive ?? true);
    this.kaics = kaics;
    // classe do aparelho: celular (e renderização por software) tem pisos de emergência mais fundos
    const deep = kaics.device.value !== 'pc';
    const refl = this.terrain.reflection;
    if (refl)
      kaics.register({
        id: 'reflections',
        label: 'Reflexo da água',
        levels: ['só céu', 'a cada 3 quadros', 'a cada 2 quadros', 'todo quadro'],
        baseline: 3,
        floor: 1,
        // só céu: sem a passada que redesenha a cena (uniforme; não recompila)
        emergencyFloor: 0,
        helps: ['gpu', 'cpu'],
        stepCost: (from) => (from === 1 ? 3 : 1),
        apply: (l) => {
          refl.setSky(l === 0);
          if (l > 0) refl.setInterval(4 - l);
        },
        read: () => (refl.sky ? 0 : 4 - refl.interval),
      });
    if (this.probe)
      kaics.register({
        id: 'probe',
        label: 'Reflexos do cenário',
        levels: ['congelados', 'atualizados'],
        baseline: 1,
        floor: 0,
        helps: ['gpu', 'cpu'],
        stepCost: () => 1,
        apply: (l) => (this.probeLive = l === 1),
        read: () => (this.probeLive ? 1 : 0),
      });
    if (this.exposure)
      kaics.register({
        id: 'exposure',
        label: 'Exposição automática',
        levels: ['fixa', 'adaptativa'],
        baseline: 1,
        floor: 0,
        helps: ['gpu', 'cpu'],
        stepCost: () => 1,
        apply: (l) => (this.exposureLive = l === 1),
        read: () => (this.exposureLive ? 1 : 0),
      });
    if (this.opts.shadows)
      kaics.register({
        id: 'shadowRate',
        label: 'Atualização das sombras',
        levels: SHADOW_EVERY.map((n) => (n === 1 ? 'todo quadro' : `a cada ${n} quadros`)),
        baseline: 2,
        floor: 1,
        // a pouquíssimos quadros por segundo a sombra fica quase parada: é uma passada inteira da cena a menos
        collapseFloor: 0,
        helps: ['gpu', 'cpu'],
        stepCost: () => 2,
        apply: (l) => (this.shadowInterval = SHADOW_EVERY[l]!),
        read: () => SHADOW_EVERY.indexOf(this.shadowInterval),
      });
    const fx = this.postFx;
    if (fx)
      kaics.register({
        id: 'postfx',
        label: 'Efeitos de tela',
        levels: fx.levelLabels,
        baseline: fx.maxLevel,
        floor: 0,
        helps: ['gpu', 'cpu'],
        // custo de descer do nível `from`: tira o grupo de índice from-1 (o brilho sai fácil; a oclusão, por último)
        stepCost: (from) => ({ bloom: 2, shafts: 3, ao: 4, finish: 1 })[fx.groupAt(from - 1) ?? 'finish'],
        apply: (l) => {
          fx.setLevel(l);
          this.postFxOn = l > 0;
        },
        read: () => fx.level,
      });
    const sun = this.sun;
    if (this.opts.shadows && sun) {
      const sizes: number[] = [];
      for (let size = 1024; size <= sun.shadow.mapSize.x; size *= 2) sizes.push(size);
      kaics.register({
        id: 'shadowRes',
        label: 'Resolução das sombras',
        levels: sizes.map((size) => `${size} px`),
        baseline: sizes.length - 1,
        floor: 0,
        helps: ['gpu'],
        stepCost: (from) => (sizes[from]! >= 8192 ? 1 : sizes[from]! >= 4096 ? 2 : 3),
        apply: (l) => {
          const size = sizes[l]!;
          sun.shadow.mapSize.set(size, size);
          // o three recria o mapa no próximo desenho de sombra
          sun.shadow.map?.dispose();
          sun.shadow.map = null;
          this.shadowDirty = true;
        },
        read: () => sizes.indexOf(sun.shadow.mapSize.x),
      });
    }
    // decoração (árvores, arbustos, pedras): sombra e densidade, sem recompilar shaders
    const terrain = this.terrain;
    if (this.opts.shadows)
      kaics.register({
        id: 'vegShadow',
        label: 'Sombra da vegetação e pedras',
        levels: ['sem sombra', 'com sombra'],
        baseline: 1,
        floor: 0,
        helps: ['gpu', 'cpu'],
        stepCost: () => 2,
        apply: (l) => {
          terrain.setDecorShadows(l === 1);
          this.shadowDirty = true;
        },
        read: () => (terrain.decorShadows ? 1 : 0),
      });
    const fxLevels = [0.4, 0.7, 1];
    const lowerSmoke: Record<ExplosionSmoke, ExplosionSmoke> = { cinematic: 'volumetric', volumetric: 'basic', basic: 'basic' };
    const fxSmoke = (l: number): ExplosionSmoke => (l >= 2 ? this.effects.topSmoke : l === 1 ? lowerSmoke[this.effects.topSmoke] : 'basic');
    kaics.register({
      id: 'effects',
      label: 'Efeitos (explosões, fumaça)',
      levels: ['40%', '70%', '100%'],
      baseline: 2,
      floor: 1,
      emergencyFloor: 0,
      helps: ['gpu', 'cpu'],
      stepCost: (from) => (from === 2 ? 2 : 4),
      apply: (l) => {
        this.effects.setBudget(fxLevels[l]!, fxSmoke(l));
        // a água segue o mesmo orçamento: menos borrifo e menos espuma nova (a que existe termina)
        if (this.waterFx) this.waterFx.budget = fxLevels[l]!;
        if (this.foam) this.foam.budget = Math.max(0.4, fxLevels[l]!);
      },
      read: () => {
        const l = fxLevels.findIndex((f) => Math.abs(f - this.effects.budget) < 1e-6);
        return l >= 0 && this.effects.smoke === fxSmoke(l) ? l : -1;
      },
    });
    const vegLevels = [0.5, 0.75, 1];
    kaics.register({
      id: 'vegetation',
      label: 'Densidade da vegetação e pedras',
      levels: ['50%', '75%', '100%'],
      baseline: 2,
      floor: 1,
      // no PC a vegetação para em 75% (o resto é com o consultor da próxima partida)
      ...(deep ? { emergencyFloor: 0 } : { collapseFloor: 0 }),
      helps: ['gpu', 'cpu'],
      stepCost: (from) => (from === 2 ? 3 : 4),
      apply: (l) => {
        if (terrain.setDecorDensity(vegLevels[l]!)) this.shadowDirty = true;
      },
      read: () => vegLevels.findIndex((d) => Math.abs(d - terrain.decorDensity) < 1e-6),
    });
    // Onda 2 (K-06 a K-09): rastros, nuvens, animação distante e ondas — nenhum recompila shaders
    const trailLevels = [0.5, 1];
    kaics.register({
      id: 'trails',
      label: 'Rastros (esteiras, aviões, foguetes)',
      levels: ['50%', '100%'],
      baseline: 1,
      floor: 0,
      helps: ['cpu', 'gpu'],
      stepCost: () => 1,
      apply: (l) => {
        const f = trailLevels[l]!;
        this.trackMarks.setBudget(f);
        this.airLayer.setTrailBudget(f);
        this.rocketLayer.setTrailBudget(f);
      },
      read: () => {
        const f = this.airLayer.trailBudget;
        if (Math.abs(this.rocketLayer.trailBudget - f) > 1e-6 || Math.abs(this.trackMarks.budget - f) > 0.01) return -1;
        return trailLevels.findIndex((x) => Math.abs(x - f) < 1e-6);
      },
    });
    if (this.opts.profile.cinematic)
      kaics.register({
        id: 'clouds',
        label: 'Sombras das nuvens',
        levels: ['desligadas', 'ligadas'],
        baseline: 1,
        floor: 0,
        helps: ['gpu'],
        stepCost: () => 1,
        apply: (l) => {
          this.cloudsOn = l === 1;
          if (this.hudActive) cloudUniforms.uCloudStrength.value = this.cloudsOn ? CLOUD_SHADOW_STRENGTH : 0;
        },
        read: () => (this.cloudsOn ? 1 : 0),
      });
    kaics.register({
      id: 'farAnim',
      label: 'Animação das tropas distantes',
      levels: FAR_ANIM_EVERY.map((n) => (n === 1 ? 'todo quadro' : `a cada ${n} quadros`)),
      baseline: 2,
      floor: 1,
      collapseFloor: 0,
      helps: ['cpu'],
      stepCost: () => 1,
      apply: (l) => (this.farAnimEvery = FAR_ANIM_EVERY[l]!),
      read: () => FAR_ANIM_EVERY.indexOf(this.farAnimEvery),
    });
    const waves = this.terrain.waves;
    if (waves)
      kaics.register({
        id: 'waves',
        label: 'Ondas da água',
        levels: ['plano', 'ondas'],
        baseline: 1,
        floor: 0,
        helps: ['gpu'],
        stepCost: () => 2,
        apply: (l) => waves.set(l === 1),
        read: () => (waves.on ? 1 : 0),
      });
    this.registerResolution(r.getPixelRatio());
    // meta de quadros: a da classe do aparelho (30 no celular, 60 no PC) ou a escolhida pelo
    // jogador; o ajuste aprendido vale sob as mesmas condições (versão gráfica, preset, densidade
    // de tela, cena, classe e meta)
    const target = this.targetFromSettings();
    // ganho de cada ajuste aprendido neste aparelho e preset (ordem da descida rápida)
    const gains = localGainStore(gainKey({ revision: GRAPHICS_REVISION, preset: this.presetKey, dpr: window.devicePixelRatio, deviceClass: kaics.device.value }));
    this.kgps = new Kgps(kaics, performance.now(), localProfileStore(this.profileKeyFor(target.fps)), this.phone ? { ...KGPS_CONFIG, keepPace: true, collapseSamples: 8 } : KGPS_CONFIG, target, gains, this.phoneStart());
    if (this.phone) this.pacer = new FramePacer();
    this.cleanup.push(
      useSettingsStore.subscribe((st) => {
        const now = performance.now();
        this.kgps.setAdaptive(st.adaptiveQuality, now);
        const next = this.targetFromSettings();
        if (next.fps !== this.kgps.target.fps || next.origin !== this.kgps.target.origin) this.kgps.setTarget(next, now, localProfileStore(this.profileKeyFor(next.fps)));
      }),
    );
    // eventos extraordinários no registro (R-EVD-05): aba oculta e de volta
    const onVisibility = () => {
      const now = performance.now();
      if (document.hidden) this.kgps.event(now, 'hidden', 'Jogo em segundo plano: medições pausadas');
      else this.kgps.event(now, 'visible', 'Jogo de volta ao primeiro plano: medições recomeçando depois de assentar');
    };
    document.addEventListener('visibilitychange', onVisibility);
    this.cleanup.push(() => document.removeEventListener('visibilitychange', onVisibility));
    this.watchDevicePixelRatio();
  }

  /** Meta de quadros a partir das configurações (Automática = padrão da classe do aparelho). */
  private targetFromSettings(): TargetPolicy {
    const chosen = useSettingsStore.getState().fpsTarget;
    return targetFor(this.kaics.device.value, null, chosen === 'auto' ? null : chosen);
  }

  /**
   * Preset na chave do que o KGPS aprendeu. Nunca mudar esta chave sem motivo: o aparelho esquece o que já aprendeu e recomeça na
   * qualidade cheia (3.6.1: Ultra+ no celular voltou a abrir a 6 quadros). Os níveis novos da resolução entram depois dos antigos.
   */
  private get presetKey(): string {
    return this.opts.preset ?? 'custom';
  }

  private profileKeyFor(fps: number): string {
    return profileKey({
      revision: GRAPHICS_REVISION,
      preset: this.presetKey,
      dpr: window.devicePixelRatio,
      scene: this.battleOp === null ? 'teatro' : 'batalha',
      deviceClass: this.kaics.device.value,
      fps,
    });
  }

  /**
   * Botão de resolução interna sobre a densidade base `base` (refeito se a densidade da tela
   * mudar). Celular: níveis de emergência abaixo de 60% da base, até 0,7 px por px CSS (o piso
   * absoluto do preset mínimo); no PC a resolução fica no piso normal. Acima da base, também só no celular, os degraus de nitidez
   * (`lib/sharpness.ts`): a partida começa na base e sobe com folga.
   */
  private registerResolution(base: number): void {
    const r = this.renderer;
    const deep = this.kaics.device.value !== 'pc';
    this.resolutionBase = base;
    const extra = deep ? [0.3, 0.4, 0.5].filter((f) => base * f >= MIN_PIXEL_RATIO - 1e-6) : [];
    const normal = [...extra, ...[0.6, 0.7, 0.8, 0.9, 1].filter((f) => base * f >= Math.min(base, MIN_PIXEL_RATIO) - 1e-6)];
    const collapse = [0.3, 0.4, 0.5, 0.6].filter((f) => base * f >= COLLAPSE_PIXEL_RATIO - 1e-6 && f < normal[0]! - 1e-6);
    // celular: degraus acima da densidade do preset, que o KGPS só mantém se o ritmo não cair
    const sharp = deep && this.phone ? sharpSteps(base, sharpRatio({ ...this.phone, dpr: window.devicePixelRatio || 1 }, base)).map((x) => x / base) : [];
    const top = collapse.length + normal.length - 1;
    const factors = [...collapse, ...normal, ...sharp];
    const ratios = factors.map((f) => (f === 1 ? base : base * f));
    const resFloor = collapse.length + extra.length;
    this.kaics.register({
      id: 'resolution',
      label: 'Resolução interna',
      levels: factors.map((f) => `${Math.round(f * 100)}%`),
      baseline: ratios.length - 1,
      ...(sharp.length ? { rest: top } : {}),
      floor: resFloor,
      ...(extra.length ? { emergencyFloor: collapse.length } : {}),
      ...(collapse.length ? { collapseFloor: 0 } : {}),
      helps: ['gpu'],
      stepCost: (from) => (from > top ? 0.5 : from <= resFloor ? 5 : from === top ? 2 : from === top - 1 ? 3 : 4),
      apply: (l) => {
        r.setPixelRatio(ratios[l]!);
        this.resize();
        if (sharp.length) this.fires.setPixelScale(factors[l]!);
      },
      read: () => {
        const pr = r.getPixelRatio();
        // confere também o buffer real do canvas (o que a GPU de fato desenha)
        const size = r.getSize(new THREE.Vector2());
        if (size.x > 0 && r.domElement.width !== Math.floor(size.x * pr)) return -1;
        return ratios.findIndex((x) => Math.abs(x - pr) < 1e-3);
      },
    });
  }

  /**
   * Celular em qualidade alta (densidade 2 ou mais) que ainda não tem ajuste aprendido: começa perto de 1,25 px por px CSS e com
   * os outros ajustes de vídeo no piso, e sobe com folga, em vez de abrir na qualidade cheia e travar até a descida (3.6.3). Com a qualidade adaptativa desligada, vale a escolhida.
   */
  private phoneStart(): Record<string, number> {
    const k = this.phone && this.kaics.knobs.get('resolution');
    if (!k || k.status !== 'ok' || this.resolutionBase <= PHONE_START_RATIO) return {};
    // níveis em ordem crescente: quantos cabem até a densidade de partida
    const light = k.spec.levels.filter((l) => (parseInt(l, 10) / 100) * this.resolutionBase <= PHONE_START_RATIO + 1e-6).length - 1;
    const start: Record<string, number> = {};
    for (const [id, e] of this.kaics.knobs) if (e.status === 'ok' && e.spec.helps.includes('gpu')) start[id] = e.spec.floor;
    if (light >= 0) start.resolution = light;
    return start;
  }

  /**
   * Densidade da tela mudou (outro monitor, zoom do navegador) — R-DEV-04: a resolução é refeita
   * sobre a nova densidade, a taxa da tela estimada e a janela atual recomeçam.
   */
  private watchDevicePixelRatio(): void {
    if (typeof window.matchMedia !== 'function') return;
    let dpr = window.devicePixelRatio;
    let mq: MediaQueryList | null = null;
    const onChange = () => {
      const now = performance.now();
      const next = window.devicePixelRatio;
      const base = Math.min(next, this.opts.profile.pixelRatioCap);
      this.kgps.resetRefresh();
      this.kgps.event(now, 'dpr', `Densidade da tela mudou (${dpr.toFixed(2).replace('.', ',')}× → ${next.toFixed(2).replace('.', ',')}×): resolução refeita e medições recomeçando`);
      dpr = next;
      if (Math.abs(base - this.resolutionBase) > 1e-3) {
        this.kgps.forget('resolution', now);
        this.renderer.setPixelRatio(base);
        this.resize();
        this.registerResolution(base);
        this.kgps.seedExtras();
      }
      this.kgps.invalidate(now, 'densidade da tela mudou');
      arm();
    };
    const arm = () => {
      mq?.removeEventListener('change', onChange);
      mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      mq.addEventListener('change', onChange);
    };
    arm();
    this.cleanup.push(() => mq?.removeEventListener('change', onChange));
  }

  /**
   * Pré-aquecimento de shaders (R-SHD-02). Sempre: os guardiões dos efeitos ficam na cena e seguram
   * os programas compilados (sem eles, a próxima explosão recompila depois que a última acaba).
   * Em todas as qualidades: compila de uma vez, em paralelo quando o navegador permite
   * (KHR_parallel_shader_compile), a cena, os guardiões e um modelo oculto de cada tropa — em vez
   * de travar no primeiro tiro ou no primeiro tanque. No Baixo e no Equilibrado vai só um modelo por conjunto de materiais
   * (`WARM_LIGHT`), por memória. Depois cada um é desenhado uma vez, invisível (`rehearse`): compilar não basta, a placa ainda
   * trava no primeiro desenho. Sob o portão `compilando`, nada é
   * medido nem ajustado. `localStorage['nc.perf.prewarm'] = 'off'` desliga (teste antes/depois).
   */
  /** Guardiões de shader e grupos com objetos ocultos que seguram programas (ver `prewarm`). */
  private shaderKeepers: THREE.Object3D[] = [];

  private prewarm(): void {
    this.shaderKeepers = [this.effects.keepers(), damageKeeper(), this.projectiles.group, this.effects.flares.group];
    const quads = new THREE.Group();
    quads.visible = false;
    quads.add(this.frameScene.quads.keeper());
    this.scene.add(quads);
    this.scene.add(this.shaderKeepers[0]!, this.shaderKeepers[1]!);
    this.scene.add(this.rubble.mesh);
    // choque forte de um pedaço: baforada de pó e duas lascas (no máximo ~8 por segundo)
    this.rubble.onImpact = (x, y, z, speed, size) => {
      const now = performance.now();
      if (now - this.lastImpactAt < 120 || size < 0.16) return;
      this.lastImpactAt = now;
      this.effects.puff(x, y, z, size);
      if (size < 0.22 || speed < 3.4) return;
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI * 2;
        const out = 0.8 + Math.random() * 1.2;
        const c = DAMAGE_COLORS.concrete;
        this.rubble.spawn({ x, y: y + 0.1, z, vx: Math.cos(a) * out, vy: 1.2 + Math.random() * 1.4, vz: Math.sin(a) * out, size: size * (0.3 + Math.random() * 0.15), color: new THREE.Color(c[0], c[1], c[2]), rest: 8 + Math.random() * 6 });
      }
    };
    const heavy = this.opts.preset === 'high' || this.opts.preset === 'ultra' || this.opts.preset === 'ultraplus';
    if (localFlag('nc.perf.prewarm') === 'off') return;
    const models = new THREE.Group();
    models.name = 'prewarm-models';
    models.visible = false;
    const visuals: UnitVisual[] = [];
    for (const type of Object.keys(UNITS) as UnitType[]) {
      if ((UNITS[type].epochOnly && !this.isEpoch) || (!heavy && !WARM_LIGHT.has(type))) continue;
      try {
        const v = new UnitVisual(-1 - visuals.length, type, this.mySlot, true);
        visuals.push(v);
        models.add(v.group);
        const sq = v.toBatch();
        if (sq) this.squads.prepare(sq);
        else this.solids.prepare(v.group);
      } catch {
        // modelo indisponível: segue com os outros
      }
    }
    for (const t of this.buildings.values()) this.solids.prepare(t.visual.bodyParts);
    // aeronaves e a placa da tropa (28/12): o primeiro avião e a primeira tropa selecionada criavam programas de vídeo na hora
    const flyers = this.airLayer.warmers(heavy);
    for (const f of flyers) models.add(new THREE.Group().add(f));
    // materiais que uma obra ou uma melhoria estreia (3.8.1): soltos e em lote, que são programas diferentes
    const era = this.snapshot?.players.find((p) => p.slot === this.mySlot)?.era ?? 1;
    const eras = this.isEpoch ? [1] : heavy ? [1, 2, 3, 4] : [era];
    const tones = this.isEpoch ? (['epoch', null] as const) : this.map.kind === 'desert' ? (['desert', null] as const) : ([null] as const);
    models.add(buildingWarmers(this.mySlot, eras, tones));
    const works = buildingWarmers(this.mySlot, eras, tones);
    this.solids.prepare(works);
    models.add(works);
    this.warmPlates();
    this.scene.add(models);
    const materials = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => materials.add(x));
      else if (m) materials.add(m);
    });
    const t0 = performance.now();
    this.compilingUntil = Infinity;
    this.holdDraw = true;
    this.prewarmInfo = { enabled: true, materials: materials.size, programs: 0, ms: null };
    const r = this.renderer;
    const prev = r.getRenderTarget();
    // reflexo e pós-processamento desenham em alvos intermediários (variante de shader sem o
    // mapeamento de tons da tela); sem pós-processamento, a cena principal vai direto à tela
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    const jobs: Promise<unknown>[] = [];
    // sem compilação paralela no navegador, compila direto (o mesmo trabalho, sem esperar)
    const parallel = r.extensions.has('KHR_parallel_shader_compile');
    const compile = () => (parallel ? jobs.push(r.compileAsync(this.scene, this.camera)) : r.compile(this.scene, this.camera));
    try {
      r.setRenderTarget(rt);
      compile();
      r.setRenderTarget(prev);
      if (!this.postFx) compile();
      // acabamento da tela (ar quente das chamas liga o passe na primeira fonte de calor)
      this.postFx?.warm(r);
    } catch (err) {
      r.setRenderTarget(prev);
      console.warn('pré-aquecimento de shaders falhou', err);
    }
    let finished = false;
    const finish = () => {
      if (finished || this.disposed) return;
      finished = true;
      this.holdDraw = false;
      const ms = Math.round(performance.now() - t0);
      rt.dispose();
      models.visible = true;
      for (const o of models.children) o.visible = false;
      const left: Rehearsal[] = visuals.map((unit) => ({ group: unit.group, unit }));
      for (const o of models.children) if (!left.some((x) => x.group === o)) left.push({ group: o, solid: o === works });
      this.rehearsal = { left, group: models };
      const programs = this.renderer.info.programs?.length ?? 0;
      this.prewarmInfo = { enabled: true, materials: materials.size, programs, ms };
      this.compilingUntil = performance.now() + 500;
      this.kgps.event(performance.now(), 'prewarm', `Pré-aquecimento de shaders: ${programs} programas para ${materials.size} materiais em ${ms} ms (antes do primeiro tiro e do primeiro tanque inimigo)`);
    };
    // nunca segura a partida: no pior caso, libera em 8 s
    const timeout = setTimeout(finish, 8000);
    void Promise.all(jobs).then(() => {
      clearTimeout(timeout);
      finish();
    });
  }

  private lightFromSky(): void {
    this.skyEnv = environmentFromSky(this.renderer, this.opts.profile.envProbe ? (this.opts.profile.cinematic ? 128 : 64) : undefined);
    this.scene.environment = this.skyEnv;
  }

  /**
   * A imagem voltou (30/12). O three.js reenvia o que está na memória (formas, texturas, programas), mas o que a própria placa
   * desenhou uma vez só volta vazio: sem a luz do céu, o mapa ficava 28% mais escuro até o fim da partida. Os programas são
   * compilados atrás da cobertura, como na abertura da cena, e não com o jogo já à vista.
   */
  private rebuildAfterLoss(): void {
    this.gpuTimer?.reset();
    this.skyEnv?.dispose();
    this.lightFromSky();
    this.probe?.reset();
    this.aide?.relight();
    this.foam?.lost();
    this.shadowDirty = true;
    if (this.suspended || this.holdDraw) return gfxEvents.returning(false);
    const r = this.renderer;
    this.holdDraw = true;
    this.compilingUntil = Infinity;
    let done = false;
    const finish = (): void => {
      if (done || this.disposed) return;
      done = true;
      clearTimeout(limit);
      this.holdDraw = false;
      this.compilingUntil = performance.now() + 500;
      // a cobertura só sai depois do primeiro quadro desenhado
      requestAnimationFrame(() => requestAnimationFrame(() => gfxEvents.returning(false)));
    };
    const limit = setTimeout(finish, 6000);
    if (r.extensions.has('KHR_parallel_shader_compile')) void this.precompile(this.scene).then(finish, finish);
    else finish();
  }

  /** O que ajuda a explicar uma perda da imagem: se o jogo estava à vista, a carga da cena e a última explosão. */
  private gfxState(hiddenMs: number | null): string {
    const m = this.renderer.info.memory;
    const boom = this.effects?.lastBurst;
    const parts = [
      hiddenMs === null ? 'à vista' : `escondido há ${Math.round(hiddenMs / 1000)} s`,
      `${this.fps} FPS`,
      `${m.geometries} formas`,
      `${m.textures} texturas`,
      `${this.units.size} tropas`,
    ];
    if (boom) parts.push(`explosão ${boom.name} há ${Math.round((performance.now() - boom.at) / 1000)} s`);
    return parts.join(', ');
  }

  /** Tropas e aeronaves do pré-aquecimento à espera do primeiro desenho de cada uma. */
  private rehearsal: { left: Rehearsal[]; group: THREE.Group } | null = null;
  private rehearsing: Rehearsal | null = null;

  /** Placas de tropa prontas antes da primeira seleção: uma de cada desenho que a partida usa (`updatePlates` as aproveita). */
  private warmPlates(): void {
    const war = this.isEpoch ? (this.war39 ? 2 : 1) : 0;
    this.plateWar = war;
    const el = this.renderer.domElement;
    for (const skin of war ? [epochPlate(war, false), epochPlate(war, true)] : [CONSOLE_SKIN]) {
      const p = new UnitPlate(plateWidth(el.clientWidth, el.clientHeight), Math.min(2.5, window.devicePixelRatio || 1), skin);
      this.plates.push(p);
      this.scene.add(p.mesh);
    }
  }

  /**
   * Um modelo por quadro, com um milésimo do tamanho e debaixo do chão no centro da vista: passa por todos os passes (sombra, reflexo,
   * oclusão, cena) sem aparecer, e a placa prepara ali o que prepararia com a tropa saindo do quartel.
   */
  private rehearse(): void {
    const r = this.rehearsal;
    if (!r) return;
    const last = this.rehearsing;
    if (last?.unit) last.unit.dispose();
    else last?.group.removeFromParent();
    const v = (this.rehearsing = r.left.shift() ?? null);
    // o ícone da placa usa um programa só dele: sai aqui, não na primeira seleção
    if (last?.unit) this.plateIcon(last.unit.type);
    if (!v) {
      r.group.removeFromParent();
      this.rehearsal = null;
      return;
    }
    const at = this.cameraCtl.target;
    v.group.position.set(at.x, this.surfaceHeight(at.x, at.z) - 0.3, at.z);
    v.group.scale.setScalar(0.001);
    v.group.visible = true;
    if (this.opts.shadows) this.renderer.shadowMap.needsUpdate = true;
  }

  /**
   * Compila os shaders de um objeto que vai entrar na cena (arbustos do Nature Kit), nas duas variantes que o quadro
   * usa (alvo intermediário do pós-processamento e tela), antes de adicioná-lo: sem travada no primeiro quadro dele.
   */
  private precompile(obj: THREE.Object3D): Promise<unknown> {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const jobs: Promise<unknown>[] = [];
    const rt = this.postFx ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null;
    try {
      if (rt) {
        r.setRenderTarget(rt);
        jobs.push(r.compileAsync(obj, this.camera, this.scene));
      }
      r.setRenderTarget(null);
      jobs.push(r.compileAsync(obj, this.camera, this.scene));
    } catch {
      // sem compilação antecipada: compila no primeiro quadro, como antes
    } finally {
      r.setRenderTarget(prev);
    }
    return Promise.all(jobs).finally(() => rt?.dispose());
  }

  /** Travadas (> 50 ms) e congelamentos (> 1 s) nos primeiros 60 s de partida (R-SHD-02). */
  private trackFirstMinute(now: number, interval: number): void {
    if (!this.snapshot || this.suspended || !this.open) return;
    const f = this.firstMinute;
    if (!f) {
      this.firstMinute = { start: now, hitches: 0, stalls: 0, done: false };
      return;
    }
    if (f.done || (typeof document !== 'undefined' && document.hidden)) return;
    if (interval > 1000) f.stalls++;
    else if (interval > 50) f.hitches++;
    if (now - f.start < 60_000) return;
    f.done = true;
    const pw = this.prewarmInfo.enabled ? `ligado${this.prewarmInfo.ms !== null ? `, ${this.prewarmInfo.ms} ms` : ''}` : 'desligado';
    this.kgps.event(now, 'first-minute', `Primeiro minuto: ${f.hitches} travada(s) acima de 50 ms e ${f.stalls} congelamento(s) acima de 1 s (pré-aquecimento ${pw})`);
  }

  /** Telemetria do quadro: só conta quadros desenhados em condição normal (portões do KAICS). */
  private perfFrame(now: number, interval: number, cpu: number): void {
    const k = this.kaics;
    k.setCondition('suspended', this.suspended);
    k.setCondition('hidden', typeof document !== 'undefined' && document.hidden);
    k.setCondition('intro', this.intro !== null);
    k.setCondition('loading', this.snapshot === null);
    k.setCondition('compiling', now < this.compilingUntil || !this.open);
    const gate = k.gate();
    if (gate !== this.perfGate) {
      this.kgps.invalidate(now, gate ?? `${this.perfGate} — retomado`);
      this.perfGate = gate;
    }
    // carga da cena (chamadas de desenho do quadro) acompanha cada amostra: separa cena mais
    // pesada de aparelho mais lento
    if (gate === null) this.kgps.sample(now, interval, cpu, this.renderer.info.render.calls, this.touch.moving || this.cameraCtl.gliding);
    // KAP (24/12): a causa de cada engasgo, para o relatório de FPS
    // (o que roda atrás da tela de carregamento é carregamento: o relatório começa quando a cena aparece)
    if (this.hudActive && this.snapshot && this.open) {
      if (this.suspended) perfProbe.pause();
      else perfProbe.frame(now, interval, cpu, this.renderer.info.render.calls, this.renderer.info.programs?.length ?? 0, this.units.size, this.kgps.capped);
    }
    this.watchMemory(now);
    this.tickFieldTest(now);
  }

  /** Vigia de memória a cada 15 s (Onda 3): alta contínua vira incidente, nunca uma redução. */
  private watchMemory(now: number): void {
    if (this.suspended || !this.snapshot || !this.memoryWatch.due(now)) return;
    const mem = this.renderer.info.memory;
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
    const alert = this.memoryWatch.add({
      t: now,
      geometries: mem.geometries,
      textures: mem.textures,
      programs: this.renderer.info.programs?.length ?? 0,
      heapMb: heap ? Math.round(heap / 1e5) / 10 : null,
      entities: this.units.size + this.buildings.size,
    });
    if (alert) this.kgps.incident(now, alert);
  }

  /**
   * Teste de campo automático (só no Sandbox, que pode criar tropas): câmera na capital e 2 min
   * parado; depois 10 tropas de cada lado num ponto perto da capital, 2 min em combate. Cada fase
   * vira um resumo no relatório. Devolve o motivo se não puder começar.
   */
  startFieldTest(batterySaver: boolean | null, phaseMs = 120_000): string | null {
    if (!this.snapshot?.sandbox) return 'O teste de campo funciona no Modo Sandbox (ele cria as tropas do combate).';
    if (this.fieldTest && (this.fieldTest.phase === 'parado' || this.fieldTest.phase === 'combate')) return 'Já há um teste em andamento.';
    const now = performance.now();
    this.centerOnHQ();
    this.fieldTest = { phase: 'parado', at: now, phaseAt: now, phaseMs, batterySaver, spawn: null };
    this.kgps.beginPhase('parado', now);
    return null;
  }

  cancelFieldTest(): void {
    const f = this.fieldTest;
    if (!f || (f.phase !== 'parado' && f.phase !== 'combate')) return;
    this.kgps.endPhase(performance.now());
    f.phase = 'cancelado';
  }

  /** Contagem de tropas próprias e inimigas na cena. */
  private troopCounts(): { mine: number; enemy: number } {
    let mine = 0;
    let enemy = 0;
    for (const t of this.units.values())
      if (t.snap.owner === this.mySlot) mine++;
      else enemy++;
    return { mine, enemy };
  }

  /** 10 tropas de um lado (4 tanques, 4 infantarias, 2 artilharias) no centro da câmera. */
  private spawnFieldSide(enemy: boolean): void {
    this.sandboxSpawn('tank', 4, enemy, false);
    this.sandboxSpawn('infantry', 4, enemy, false);
    this.sandboxSpawn('artillery', 2, enemy, false);
  }

  private tickFieldTest(now: number): void {
    const f = this.fieldTest;
    if (!f) return;
    const sp = f.spawn;
    if (f.phase === 'combate' && sp && !(sp.mineOk && sp.enemyOk)) {
      // as tropas chegaram no estado do servidor? (metade basta: o combate começa na hora)
      const c = this.troopCounts();
      if (!sp.mineOk && c.mine >= sp.mineBase + 5) sp.mineOk = true;
      if (!sp.enemyOk && c.enemy >= sp.enemyBase + 5) sp.enemyOk = true;
      const settled = sp.mineOk && sp.enemyOk;
      if (!settled && now - sp.at > 6000 && sp.tries < 3) {
        // comando perdido (conexão caiu ou o servidor recusou): reenvia só o lado que faltou
        if (!sp.mineOk) this.spawnFieldSide(false);
        if (!sp.enemyOk) this.spawnFieldSide(true);
        sp.tries++;
        sp.at = now;
      } else if (settled || now - sp.at > 6000) {
        // o cronômetro do combate conta a partir das tropas em campo (ou desiste de esperar)
        sp.troops = Math.max(0, c.mine - sp.mineBase) + Math.max(0, c.enemy - sp.enemyBase);
        sp.mineOk = sp.enemyOk = true;
        f.phaseAt = now;
        this.kgps.beginPhase('combate', now);
        if (!settled) this.kgps.event(now, 'field-spawn', `Teste de campo: só ${sp.troops} tropas confirmadas depois de ${sp.tries + 1} tentativas (conexão?)`);
      }
      return;
    }
    if (now - f.phaseAt < f.phaseMs) return;
    if (f.phase === 'parado') {
      // combate perto da capital, um pouco na direção do centro do mapa (fora dos prédios)
      this.kgps.endPhase(now);
      this.centerOnHQ();
      const t = this.cameraCtl.target;
      const cx = (this.map.width * this.map.cellSize) / 2;
      const cz = (this.map.height * this.map.cellSize) / 2;
      const d = Math.hypot(cx - t.x, cz - t.z) || 1;
      const step = Math.min(14 * this.map.cellSize, d * 0.5);
      this.cameraCtl.lookAt(t.x + ((cx - t.x) / d) * step, t.z + ((cz - t.z) / d) * step);
      const c = this.troopCounts();
      f.spawn = { at: now, tries: 0, mineBase: c.mine, enemyBase: c.enemy, mineOk: false, enemyOk: false, troops: 0 };
      this.spawnFieldSide(false);
      this.spawnFieldSide(true);
      f.phase = 'combate';
      f.phaseAt = now;
    } else if (f.phase === 'combate') {
      this.kgps.endPhase(now);
      f.phase = 'concluído';
      if (this.hudActive) useHudStore.getState().pushEvent({ tick: this.snapshot?.tick ?? 0, text: 'Teste de campo concluído: toque no contador de qps e em "Copiar relatório".', tone: 'good' });
    }
  }

  /** Estado do teste de campo para o painel (tempo restante da fase em segundos). */
  private fieldTestView(now: number): PerfHud['fieldTest'] {
    const f = this.fieldTest;
    if (!f) return null;
    const running = f.phase === 'parado' || f.phase === 'combate';
    return {
      phase: f.phase,
      remainingS: running ? Math.max(0, Math.ceil((f.phaseMs - (now - f.phaseAt)) / 1000)) : 0,
      batterySaver: f.batterySaver,
      phases: this.kgps.phases(now).map(({ name, fpsMedian, p95Median, belowShare, running: r }) => ({ name, fpsMedian, p95Median, belowShare, running: r })),
    };
  }

  private perfReport(now: number): PerfHud {
    const info = this.renderer.info.render;
    const summary = this.kgps.summary(now);
    return {
      ...summary,
      drawCalls: info.calls,
      triangles: info.triangles,
      caps: this.kaics.capabilities,
      preset: this.opts.preset ?? 'custom',
      gpuTimer: this.gpuTimer !== null,
      sandbox: !!this.snapshot?.sandbox,
      fieldTest: this.fieldTestView(now),
      startFieldTest: (batterySaver, phaseMs) => this.startFieldTest(batterySaver, phaseMs),
      cancelFieldTest: () => this.cancelFieldTest(),
      memory: this.memoryWatch.latest(),
      knobGains: this.kgps.knobGains(),
      prewarm: this.prewarmInfo,
      firstMinute: this.firstMinute ? { hitches: this.firstMinute.hitches, stalls: this.firstMinute.stalls, done: this.firstMinute.done } : null,
      // relatório completo só quando o jogador pede (botão "Copiar relatório")
      exportReport: () =>
        buildReport({
          revision: GRAPHICS_REVISION,
          preset: this.opts.preset ?? 'custom',
          scene: this.battleOp === null ? 'teatro' : 'batalha',
          summary: this.kgps.summary(performance.now()),
          caps: this.kaics.capabilities,
          windows: this.kgps.recentWindows(),
          decisions: this.kgps.log,
          render: { drawCalls: info.calls, triangles: info.triangles, geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures },
          session: this.kgps.session(),
          knobGains: this.kgps.knobGains(),
          memory: this.memoryWatch.latest(),
          fieldTest: this.fieldTest
            ? { status: this.fieldTest.phase, batterySaver: this.fieldTest.batterySaver, troops: this.fieldTest.spawn?.troops ?? 0, phases: this.kgps.phases(performance.now()) }
            : null,
          prewarm: this.prewarmInfo,
          agenda: this.agenda.stats(),
          firstMinute: this.firstMinute ? { hitches: this.firstMinute.hitches, stalls: this.firstMinute.stalls, done: this.firstMinute.done } : null,
        }),
    };
  }

  /** Rota inspecionada pelo painel de comércio: linha no mapa e câmera centrada uma vez. */
  private updateRouteInspection(): void {
    const hud = useHudStore.getState();
    const id = hud.inspectedShipment;
    const s = id !== null ? hud.trade?.shipments.find((x) => x.id === id) : undefined;
    this.cargo.showRoute(s ?? null);
    if (id !== this.focusedShipment) {
      this.focusedShipment = id;
      if (s) {
        this.cameraCtl.target.x = s.x;
        this.cameraCtl.target.z = s.y;
        this.follow = null;
        useNationalStore.getState().setPanelOpen(false);
      }
    }
  }

  private positionOf(id: number): THREE.Vector2 | null {
    const u = this.units.get(id);
    if (u) return u.visual.renderPos;
    const b = this.buildings.get(id);
    if (b) {
      const size = sizeOf(b.snap);
      return new THREE.Vector2((b.snap.cx + size / 2) * this.map.cellSize, (b.snap.cy + size / 2) * this.map.cellSize);
    }
    return null;
  }

  private updateCameraFromKeys(dt: number): void {
    const k = this.keys;
    const speed = 1;
    let dx = 0;
    let dz = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) dz += speed;
    if (k.has('KeyS') || k.has('ArrowDown')) dz -= speed;
    if (k.has('KeyA') || k.has('ArrowLeft')) dx -= speed;
    if (k.has('KeyD') || k.has('ArrowRight')) dx += speed;
    if (this.opts.edgeScroll && this.pointer.inside) {
      const r = this.container.getBoundingClientRect();
      const m = 12;
      if (this.pointer.x < r.left + m) dx -= speed;
      if (this.pointer.x > r.right - m) dx += speed;
      if (this.pointer.y < r.top + m) dz += speed;
      if (this.pointer.y > r.bottom - m) dz -= speed;
    }
    if (dx || dz) this.follow = null;
    this.cameraCtl.drive(dx, dz, (k.has('KeyQ') ? 1 : 0) - (k.has('KeyE') ? 1 : 0), dt);
  }

  // ------------------------------------------------------------ HUD

  private lastSelectionIds = new Set<number>();

  // Tempo de resposta (27/12): o painel sai no quadro do clique ou da resposta do servidor, sem esperar a cadência
  private hudEagerUntil = 0;
  private hudFresh = false;
  /** Seleção mostrada no painel. */
  private shownSelection = new Set<number>();
  private shownCitizens = new Set<number>();

  private selectionChanged(): boolean {
    const same = (a: ReadonlySet<number>, b: ReadonlySet<number>) => {
      if (a.size !== b.size) return false;
      for (const id of a) if (!b.has(id)) return false;
      return true;
    };
    return this.hudActive && !(same(this.selection, this.shownSelection) && same(this.citizens.selected, this.shownCitizens));
  }

  /** Prévias de obras pedidas: ficam no lugar até a obra aparecer (ou o servidor recusar), sem o vazio da ida e volta da rede. */
  private readonly placed: { ghost: PlacementGhost; cx: number; cy: number; until: number }[] = [];

  /** Tira as prévias já atendidas ou vencidas; com `now` infinito, todas. */
  private settlePlaced(now: number): void {
    for (let i = this.placed.length - 1; i >= 0; i--) {
      const g = this.placed[i]!;
      if (now < g.until && !this.snapshot?.buildings.some((b) => b.cx === g.cx && b.cy === g.cy)) continue;
      g.ghost.dispose();
      this.placed.splice(i, 1);
    }
  }

  private publishHud(): void {
    const s = this.snapshot;
    if (!s || !this.hudActive) return;
    this.shownSelection = new Set(this.selection);
    this.shownCitizens = new Set(this.citizens.selected);
    const selectedUnits = [];
    let selectedBuilding = null;
    let inspected = null;
    for (const id of this.selection) {
      const u = this.units.get(id);
      if (u) {
        if (u.snap.owner === this.mySlot)
          selectedUnits.push({
            id,
            type: u.snap.type,
            hp: u.snap.hp,
            maxHp: u.snap.maxHp,
            activity: u.snap.activity,
            order: u.snap.order,
            mods: u.snap.mods ?? [],
            refit: u.snap.refit ? { mod: u.snap.refit.mod, progress: u.snap.refit.progress } : null,
            rank: u.snap.rank ?? 0,
            kills: u.snap.kills ?? 0,
            ...(u.snap.cargo ? { cargo: u.snap.cargo } : {}),
            ...(u.snap.missiles !== undefined ? { missiles: u.snap.missiles } : {}),
            ...(u.snap.camo ? { camo: true } : {}),
            ...(u.snap.era !== undefined ? { era: u.snap.era } : {}),
          });
        else inspected = { kind: 'unit' as const, type: u.snap.type, owner: u.snap.owner, hp: u.snap.hp, maxHp: u.snap.maxHp, level: 1, spec: null };
        continue;
      }
      const b = this.buildings.get(id);
      if (b) {
        if (b.snap.owner === this.mySlot)
          selectedBuilding = {
            id,
            type: b.snap.type,
            owner: b.snap.owner,
            hp: b.snap.hp,
            maxHp: b.snap.maxHp,
            progress: b.snap.progress,
            level: b.snap.level,
            spec: b.snap.spec,
            upgrade: b.snap.upgrade && 'toLevel' in b.snap.upgrade ? b.snap.upgrade : null,
            queue: b.snap.queue,
            hasRally: b.snap.rally !== null,
            claims: b.snap.claims?.length ?? 0,
            workers: b.snap.workers ?? 0,
            workerTarget: b.snap.workerTarget ?? 0,
            ...(b.snap.builderTarget !== undefined ? { builders: b.snap.builders ?? 0, builderTarget: b.snap.builderTarget } : {}),
            ...(b.snap.repairTarget ? { repairers: b.snap.repairers ?? 0, repairTarget: b.snap.repairTarget, ...(b.snap.repairStalled ? { repairStalled: true as const } : {}) } : {}),
            status: b.snap.status ?? 'ok',
            rate: b.snap.rate ?? 0,
            roadLinked: b.snap.roadLinked ?? null,
            ...(b.snap.generating ? { generating: true as const, gen: b.snap.gen ?? 0 } : {}),
            honored: b.snap.honored === true,
            stored: b.snap.stored ?? null,
            deposit: b.snap.deposit ?? null,
            research: b.snap.research ?? null,
            ...(isArchType(b.snap.type) ? { arch: this.archSelection(b.snap, b.visual.renovating, s) } : {}),
          };
        else inspected = { kind: 'building' as const, type: b.snap.type, owner: b.snap.owner, hp: b.snap.hp, maxHp: b.snap.maxHp, level: b.snap.level, spec: b.snap.spec, ...(b.snap.queue.length ? { queue: b.snap.queue } : {}) };
      }
    }
    // tropa nova na seleção (não quando uma morre e sai dela): resposta pelo rádio
    const ids = new Set(selectedUnits.map((u) => u.id));
    if ([...ids].some((id) => !this.lastSelectionIds.has(id))) audio.radio('select');
    this.lastSelectionIds = ids;
    if (selectedUnits.length !== this.lastSelectionCount && selectedUnits.length > 0) {
      useHudStore.getState().pushEvent({
        tick: s.tick,
        text: selectedUnits.length === 1 ? `Selecionado: ${unitName(selectedUnits[0]!.type)}` : `${selectedUnits.length} unidades selecionadas`,
        tone: 'info',
      });
    }
    this.lastSelectionCount = selectedUnits.length;
    const production = [];
    const ownTypes = new Set<BuildingType>();
    const ownCounts: Partial<Record<BuildingType, number>> = {};
    let spaceLaunch: { id: number; phase: 'countdown' | 'ascent'; progress: number } | null = null;
    for (const t of this.buildings.values()) {
      if (t.snap.owner !== this.mySlot || t.snap.remembered) continue;
      if (t.snap.queue.length > 0) production.push({ id: t.snap.id, type: t.snap.type, queue: t.snap.queue });
      ownTypes.add(t.snap.type);
      ownCounts[t.snap.type] = (ownCounts[t.snap.type] ?? 0) + 1;
      if (t.snap.launch) spaceLaunch = { id: t.snap.id, ...t.snap.launch };
    }
    // o que não mudou volta com a mesma referência: só o painel que tem novidade se refaz (3.5.1)
    const hud = useHudStore.getState();
    const prevTypes = hud.ownBuildingTypes;
    const prevCounts = hud.ownBuildingCounts;
    const countKeys = Object.keys(ownCounts) as BuildingType[];
    const sameCounts = countKeys.length === Object.keys(prevCounts).length && countKeys.every((k) => prevCounts[k] === ownCounts[k]);
    useHudStore.getState().set({
      tick: s.tick,
      players: s.players,
      production: keepSame(hud.production, production),
      // o conjunto só troca quando muda (o menu de construção não renderiza à toa)
      ownBuildingTypes: prevTypes.size === ownTypes.size && [...ownTypes].every((t) => prevTypes.has(t)) ? prevTypes : ownTypes,
      ownBuildingCounts: sameCounts ? prevCounts : ownCounts,
      spaceLaunch: keepSame(hud.spaceLaunch, spaceLaunch),
      paused: this.paused,
      pausedBy: this.pausedBy,
      speed: this.speed,
      selectedUnits: keepSame(hud.selectedUnits, selectedUnits),
      selectedBuilding: keepSame(hud.selectedBuilding, selectedBuilding),
      inspected: keepSame(hud.inspected, inspected),
      selectedCitizens: keepSame(hud.selectedCitizens, this.citizens.selectionInfo()),
      mode: this.mode,
      fps: this.fps,
      sandbox: s.sandbox ?? null,
      closeUp: this.cameraCtl.closeUp,
      spring: keepSame(hud.spring, s.spring ?? null),
      truceUntil: s.truceUntil ?? null,
    });
  }

  /** Dados para o minimapa (chamado pelo componente em baixa frequência). */
  /** Ataques recentes às nossas forças (03/11): o minimapa pulsa em vermelho no lugar por alguns segundos. */
  readonly attackPings: { x: number; y: number; at: number }[] = [];

  /** No computador, os lotes de um material saem numa chamada só (`drawPool.ts`, 28/12); no celular fica como era. */
  private readonly pool: DrawPool | null;
  /** Esquadras de toda a cena, em lote. */
  private readonly squads: SquadBatch;
  /** Onde moram as matrizes dos lotes: poucas páginas, um envio cada (31/12, `instanceArena.ts`). */
  private readonly arena = new InstanceArena();
  /** Veículos, navios e prédios de toda a cena, em lote (25/12). */
  private readonly solids: SolidBatch;
  private readonly sunVec = new THREE.Vector3();
  private readonly viewM = new THREE.Matrix4();
  private readonly viewFrustum = new THREE.Frustum();
  private readonly viewSphere = new THREE.Sphere();

  /** Tira do desenho as tropas fora do quadro, com a câmera já no lugar final deste quadro (24/12). */
  private cullUnits(): void {
    this.camera.updateMatrixWorld();
    this.viewFrustum.setFromProjectionMatrix(this.viewM.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    for (const t of this.units.values()) {
      const v = t.visual;
      this.viewSphere.center.copy(v.group.position);
      this.viewSphere.radius = UNITS[t.snap.type].naval ? CULL_RADIUS.naval : CULL_RADIUS.land;
      // selecionada: o anel e o leque de tiro podem alcançar o quadro; descendo de paraquedas: a cúpula fica bem acima
      v.setOffscreen(!this.selection.has(t.snap.id) && t.snap.descent === undefined && !this.viewFrustum.intersectsSphere(this.viewSphere));
    }
    updateVisibleWorld(this.scene);
    // soldados: peças iguais de todas as tropas numa chamada só (as que estão caindo também)
    const batch = this.squads;
    const solids = this.solids;
    batch.begin();
    solids.begin();
    for (const t of this.units.values()) {
      if (t.visual.offscreen) continue;
      const s = t.visual.toBatch();
      if (s) batch.add(s);
      solids.add(t.visual.group);
    }
    for (const v of this.nests?.visuals ?? []) {
      this.viewSphere.center.copy(v.group.position);
      this.viewSphere.radius = CULL_RADIUS.land;
      v.setOffscreen(!this.viewFrustum.intersectsSphere(this.viewSphere));
      const s = v.offscreen ? null : v.toBatch();
      if (s) batch.add(s);
    }
    for (const v of this.dying) {
      const s = v.toBatch();
      if (s) batch.add(s);
      this.viewSphere.center.copy(v.group.position);
      this.viewSphere.radius = CULL_RADIUS.naval;
      if (this.viewFrustum.intersectsSphere(this.viewSphere)) solids.add(v.group);
    }
    if (this.rehearsing) {
      const s = this.rehearsing.unit?.toBatch();
      if (s) batch.add(s);
      if (this.rehearsing.unit || this.rehearsing.solid) solids.add(this.rehearsing.group);
      // as placas, transparentes, passam pelo primeiro desenho junto
      for (const p of this.plates) p.mesh.visible = true;
    }
    // cidadãos, recrutas, guarnições, trânsito e bichos: já vêm em lotes próprios, mas saem junto com o resto (envios à placa)
    for (const g of [this.citizens.group, this.towedCrew.group, this.traffic.group, this.ambient.group]) solids.add(g);
    // prédios: só os que o quadro alcança; os de fora seguem com o desenho próprio, porque a sombra ou o reflexo deles
    // ainda pode aparecer e cada passe recorta os seus
    for (const { visual: v } of this.buildings.values()) {
      this.viewSphere.center.copy(v.group.position);
      this.viewSphere.radius = Math.max(v.footprint, v.roofHeight);
      v.toBatch(this.viewFrustum.intersectsSphere(this.viewSphere) ? solids : null, this.pool ? solids : null);
    }
    batch.end();
    solids.end();
    this.pool?.end();
  }

  minimapData() {
    const units: { x: number; y: number; owner: number; selected: boolean }[] = [];
    for (const t of this.units.values()) units.push({ x: t.visual.renderPos.x, y: t.visual.renderPos.y, owner: t.snap.owner, selected: this.selection.has(t.snap.id) });
    const buildings = [...this.buildings.values()].map((t) => ({ cx: t.snap.cx, cy: t.snap.cy, size: sizeOf(t.snap), owner: t.snap.owner }));
    // trapézio visível: interseção dos cantos da tela com o chão
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y]) => this.ndcToGround(x!, y!));
    // Fonte Central (só no Deserto): posição fixa do mapa; dono e manutenção são públicos no snapshot
    const sp = this.map.spring;
    const sv = this.snapshot?.spring;
    const spring = sp
      ? { cx: sp.cx + sp.size / 2, cy: sp.cy + sp.size / 2, owner: sv?.owner ?? -1, maint: sv?.maint !== undefined, contested: sv?.state === 'contested' || sv?.state === 'capturing' }
      : null;
    return { units, buildings, view: corners, fog: this.fogState, territory: this.territory, spring };
  }

  // ------------------------------------------------------------ comandos (HUD e entrada)

  send(cmd: Command): void {
    if ('unitIds' in cmd && cmd.unitIds) this.ackOrder(cmd.unitIds);
    if (this.battleOp === null) this.notePeace(cmd);
    if (!MAP_ORDERS.has(cmd.type)) {
      this.hudEagerUntil = performance.now() + HUD_EAGER_MS;
      // toque num botão que virou ordem: confirma na mão (a obra tem o próprio sinal, em `tryPlace`)
      if (!this.mouse && cmd.type !== 'build') haptic('select');
    }
    this.client.send(this.battleOp !== null ? { t: 'cmd', cmd, scope: 'battle' } : { t: 'cmd', cmd });
  }

  /** Ordem para dentro do território (ou contra algo) de um país em paz: o servidor recusa, e o cartão explica (28/12). */
  private notePeace(cmd: Command): void {
    let owner: number;
    if (cmd.type === 'attack') owner = this.ownerOf(cmd.targetId) ?? -1;
    else if (cmd.type === 'move' || cmd.type === 'attack_move' || cmd.type === 'unload') {
      // o espião entra em qualquer lugar
      if (cmd.type !== 'unload' && cmd.unitIds.every((id) => this.units.get(id)?.snap.type === 'spy')) return;
      const { width, height, cellSize } = this.map;
      const cx = Math.max(0, Math.min(width - 1, Math.floor(cmd.x / cellSize)));
      const cy = Math.max(0, Math.min(height - 1, Math.floor(cmd.y / cellSize)));
      owner = this.territory[cy * width + cx] ?? -1;
    } else return;
    const hud = useHudStore.getState();
    if (atPeaceWith(useNationalStore.getState().diplomacy, this.mySlot, owner)) useHudStore.setState({ peaceBlock: { slot: owner } });
    else if (hud.peaceBlock) useHudStore.setState({ peaceBlock: null });
  }

  // ------------------------------------------------------------ Sandbox

  // ------------------------------------------------------------ visão aproximada

  get closeUp(): boolean {
    return this.cameraCtl.closeUp;
  }

  toggleCloseUp(): void {
    this.setCloseUp(!this.cameraCtl.closeUp);
  }

  /**
   * Visão aproximada: a câmera desce perto das tropas e acompanha a seleção (a primeira unidade
   * ou o edifício escolhido). Mexer a câmera solta o acompanhamento; sair volta ao zoom de antes.
   */
  setCloseUp(on: boolean): void {
    if (on === this.cameraCtl.closeUp) return;
    const ctl = this.cameraCtl;
    if (on) {
      this.zoomBeforeCloseUp = ctl.distance;
      ctl.closeUp = true;
      this.intro = null;
      const id = [...this.selection].find((x) => this.units.has(x)) ?? [...this.selection][0] ?? null;
      this.follow = id;
      const b = id !== null ? this.buildings.get(id) : undefined;
      ctl.zoomTo(b ? 4 + sizeOf(b.snap) * 2.6 : 6.5);
    } else {
      ctl.closeUp = false;
      this.follow = null;
      ctl.zoomTo(Math.max(16, this.zoomBeforeCloseUp));
    }
    this.publishHud();
  }

  /** Acompanha a entidade seguida (e troca para a nova seleção única, na visão aproximada). */
  /** Tropa que o dedo soltou na visão aproximada: não volta a ser acompanhada até a seleção mudar (28/12). */
  private released: number | null = null;

  private letGo(): void {
    this.released = this.selection.size === 1 ? [...this.selection][0]! : null;
    this.follow = null;
  }

  private updateFollow(dt: number): void {
    if (!this.cameraCtl.closeUp) return;
    if (this.selection.size !== 1) this.released = null;
    else {
      const only = [...this.selection][0]!;
      if (only !== this.released) this.released = null;
      if (this.released === null && only !== this.follow && (this.units.has(only) || this.buildings.has(only))) this.follow = only;
    }
    if (this.follow === null) return;
    const p = this.positionOf(this.follow);
    if (!p) {
      this.follow = null;
      return;
    }
    const k = 1 - Math.exp(-dt * 6);
    const t = this.cameraCtl.target;
    this.cameraCtl.lookAt(t.x + (p.x - t.x) * k, t.z + (p.y - t.z) * k, true);
  }

  /** Geração do míssil que sai deste silo (2 no nível 2). */
  missileGenOf(siloId: number): number {
    const t = this.buildings.get(siloId);
    return t && t.snap.type === 'missile_silo' ? buildingEffects('missile_silo', t.snap.level).missileGen : 1;
  }

  sandboxToggle(key: SandboxToggle, value: boolean): void {
    this.send({ type: 'sandbox_toggle', key, value });
  }

  /** Cria tropas no centro da tela (próprias ou do inimigo, opcionalmente com todos os pacotes). */
  sandboxSpawn(unitType: UnitType, count: number, enemy: boolean, maxed: boolean): void {
    this.send({ type: 'sandbox_spawn', unitType, x: this.cameraCtl.target.x, y: this.cameraCtl.target.z, count, enemy, maxed });
  }

  /** Leva o edifício selecionado ao nível pedido (com a especialização escolhida, se houver). */
  sandboxLevel(level: number, spec?: SpecId): void {
    const id = [...this.selection].find((x) => this.buildings.has(x));
    if (id === undefined) return;
    this.send(spec ? { type: 'sandbox_level', buildingId: id, level, spec } : { type: 'sandbox_level', buildingId: id, level });
  }

  /** Todos os pacotes de modernização e vida cheia nas unidades selecionadas. */
  sandboxMaxout(): void {
    const ids = [...this.selection].filter((x) => this.units.has(x)).slice(0, 60);
    if (ids.length) this.send({ type: 'sandbox_maxout', unitIds: ids });
  }

  /** Remove o que estiver selecionado (unidades ou edifícios, de qualquer lado; o QG fica). */
  sandboxRemoveSelected(): void {
    const ids = [...this.selection].slice(0, 60);
    if (ids.length) this.send({ type: 'sandbox_remove', ids });
    this.selection.clear();
  }

  sandboxClear(who: 'enemy' | 'mine'): void {
    this.send({ type: 'sandbox_clear', who });
  }

  /** Já recebeu o primeiro estado (a cena pode ser mostrada). */
  get hasSnapshot(): boolean {
    return this.snapshot !== null;
  }

  /** Unidades próprias no teatro (para compor a força de uma operação). */
  myForces(): { id: number; type: UnitType; hp: number; maxHp: number; refit: boolean }[] {
    const out = [];
    for (const t of this.units.values()) if (t.snap.owner === this.mySlot) out.push({ id: t.snap.id, type: t.snap.type, hp: t.snap.hp, maxHp: t.snap.maxHp, refit: !!t.snap.refit });
    return out;
  }

  /** Batalha local: unidades próprias vivas e inimigas à vista. */
  battleForces(): { mine: number; enemy: number } {
    let mine = 0;
    let enemy = 0;
    for (const t of this.units.values())
      if (t.snap.owner === this.mySlot) mine++;
      else enemy++;
    return { mine, enemy };
  }

  /** Operação cuja batalha local esta cena mostra (null = teatro). */
  readonly battleOp: number | null;
  /** Aproximação inicial da câmera na batalha local. */
  private intro: { from: number; to: number; t: number; secs?: number; yaw?: number } | null = null;

  /** Abertura da Grande Guerra: a câmera desce devagar do alto, girando de leve, até a capital. Falso se não houve. */
  openingShot(secs: number): boolean {
    if (this.intro || this.battleOp !== null || this.cameraCtl.closeUp || useSettingsStore.getState().reducedMotion || prefersReducedMotion()) return false;
    const to = this.cameraCtl.distance;
    this.cameraCtl.distance = Math.min(this.cameraCtl.maxDistance, to * 1.9);
    this.cameraCtl.rotate(OPENING_YAW);
    this.intro = { from: this.cameraCtl.distance, to, t: 0, secs, yaw: OPENING_YAW };
    return true;
  }

  /** O jogador assumiu: a câmera chega sozinha ao zoom normal, sem o resto da abertura. */
  endOpening(): void {
    if (!this.intro?.secs) return;
    this.cameraCtl.zoomTo(this.intro.to);
    this.intro = null;
  }

  /** Rostos da abertura (29/12, `docs/AJUDANTE_DE_ORDENS.md`): quem dá as ordens e quem responde. Só existem nela. */
  private aide: AideStage | null = null;
  private aideReady = true;
  private aideBox: HTMLElement | null = null;
  private aideRect: { x: number; y: number; w: number; h: number; at: number } | null = null;

  /** Tudo o mais já pronto, os rostos têm mais 12 s para chegar: internet lenta não segura a abertura. */
  private aideDone(): boolean {
    if (this.aideReady) return true;
    this.aideSince ||= performance.now();
    return performance.now() - this.aideSince > 12_000;
  }
  private aideSince = 0;

  private async loadAide(): Promise<void> {
    this.aideReady = false;
    try {
      const { AideStage } = await import('./render/aide/AideStage.ts');
      if (this.disposed) return;
      const still = useSettingsStore.getState().reducedMotion || prefersReducedMotion();
      const stage = await AideStage.load(this.renderer, factionColor(this.mySlot), () => audio.speaking(), still);
      // a cena já começou sem eles: preparar agora daria um tranco
      if (this.disposed || this.open) return stage.dispose();
      await stage.warm();
      if (this.disposed) stage.dispose();
      else this.aide = stage;
    } catch (err) {
      // sem o rosto, a abertura segue só com a voz e o mapa
      console.warn('rostos da abertura indisponíveis', err);
    }
    this.aideReady = true;
  }

  /** Os rostos dizem estas falas (a voz é tocada à parte, por `audio.narrate`). */
  aideSay(clips: readonly Clip[], lang: string): void {
    this.aide?.say(clips, lang);
  }

  /** Os rostos passam para o mapa sem corte. */
  get smoothAide(): boolean {
    return this.aide !== null && !(useSettingsStore.getState().reducedMotion || prefersReducedMotion());
  }

  get hasAide(): boolean {
    return this.aide !== null;
  }

  /** Moldura da tela em que o retrato dele aparece enquanto fala (`hold`: também calado). */
  aideFrame(el: HTMLElement | null, hold = false): void {
    this.aideBox = el;
    this.aideRect = null;
    if (this.aide) this.aide.hold = el !== null && hold;
  }

  private drawAide(): void {
    const el = this.aideBox!;
    const now = performance.now();
    // o lugar da moldura muda pouco: pedir ao navegador a cada quadro refaria as contas do painel
    if (!this.aideRect || now - this.aideRect.at > 200) {
      const r = el.getBoundingClientRect();
      const v = this.view();
      this.aideRect = { x: r.left - v.x, y: r.top - v.y, w: r.width, h: r.height, at: now };
    }
    const k = this.aide!.drawInset(this.aideRect, this.sized.h) ? this.aide!.insetOpen : 0;
    if (el.dataset.open !== String(k > 0)) el.dataset.open = String(k > 0);
  }

  /** Filme da abertura jogável (29/12) ou passeio curto da câmera: tomadas em sequência. `held`: só acaba em `endFilm`. */
  private film: { shots: CamShot[]; i: number; since: number; t: number; held: boolean; last: { x: number; z: number } | null; waitUntil?: number; firm?: boolean } | null = null;

  /**
   * Cena da abertura jogável (29/12): a base vista do alto, o inimigo marchando de perto e as tropas, com a câmera subindo até a vista de
   * comando. Com animações reduzidas, as tomadas ficam paradas. Enquanto um rosto ocupa a tela (`secs.greet`, `secs.alarm`, `secs.post`), a câmera
   * já espera no começo da tomada seguinte.
   */
  openingFilm(scene: NonNullable<OpeningView['scene']>, secs: Record<SceneShot, number>): void {
    const cam = this.cameraCtl;
    const { home, army, enemy, halt } = scene;
    const far = cam.distance;
    const yaw = cam.yaw;
    // rumo da marcha inimiga (da patrulha para a base): a câmera olha de lado, contra ela
    const dx = home.x - enemy.x;
    const dz = home.y - enemy.y;
    const len = Math.hypot(dx, dz) || 1;
    const side = Math.atan2(dx, dz) + 0.75;
    const shots: CamShot[] = [
      { secs: secs.home, from: { x: home.x, z: home.y, d: far * 1.15, yaw: yaw + 0.55 }, to: { x: home.x, z: home.y, d: far * 0.72, yaw: yaw + 0.1 } },
      { secs: secs.enemy, from: { x: enemy.x + (dx / len) * 4, z: enemy.y + (dz / len) * 4, d: 13, yaw: side }, to: { x: enemy.x + (dx / len) * 12, z: enemy.y + (dz / len) * 12, d: 15, yaw: side + 0.25 }, chase: true },
      { secs: secs.army, from: { x: army.x, z: army.y, d: 11, yaw: yaw + 0.9 }, to: this.commandPose(army, halt, far * 1.2, yaw) },
    ];
    const still = useSettingsStore.getState().reducedMotion || prefersReducedMotion();
    if (still) for (const s of shots) s.from = s.to;
    const wait = (s: CamShot, aide: 'greet' | 'alarm' | 'post'): CamShot => ({ secs: secs[aide], from: s.from, to: s.from!, chase: s.chase, aide });
    shots.splice(2, 0, wait(shots[2]!, 'post'));
    shots.splice(1, 0, wait(shots[1]!, 'alarm'));
    shots.unshift(wait(shots[0]!, 'greet'));
    // de perto, a inclinação da visão aproximada: tropas no horizonte, sem barras de vida
    cam.closeUp = !still;
    this.film = { shots, i: 0, since: performance.now(), t: 0, held: true, last: null };
    this.aide?.play('greet');
  }

  /** Fim da cena, no tempo dela ou por um toque: a câmera segue de onde está até a vista de comando. */
  endFilm(): void {
    const f = this.film;
    if (!f?.held) return;
    this.aide?.leave(true);
    this.cameraCtl.closeUp = false;
    const to = f.shots.at(-1)!.to;
    if (f.i === f.shots.length - 1 && f.t >= 1) {
      this.cameraCtl.distance = to.d;
      this.film = null;
    } else this.film = { shots: [{ secs: 0.9, from: null, to }], i: 0, since: performance.now(), t: 0, held: false, last: null };
  }

  /**
   * Leva a câmera a um ponto num passeio curto (0,9 s). O passo da abertura costuma mudar com a tecla ou o dedo ainda no mapa: o passeio
   * espera a câmera sossegar (até 1,2 s) e vai até o fim, sem ser desfeito pelo embalo do gesto que acabou de dar certo.
   */
  glideTo(x: number, y: number, d = this.cameraCtl.distance): void {
    if (this.film?.held) return;
    const cam = this.cameraCtl;
    if (useSettingsStore.getState().reducedMotion || prefersReducedMotion()) return cam.lookAt(x, y);
    this.film = { shots: [{ secs: 0.9, from: null, to: { x, z: y, d: Math.min(d, cam.maxDistance), yaw: cam.yaw } }], i: 0, since: performance.now(), t: 0, held: false, last: { x: cam.target.x, z: cam.target.z }, waitUntil: performance.now() + 1200, firm: true };
  }

  /** Leva a câmera a um prédio, acima do painel da seleção. */
  showPlace(x: number, y: number): void {
    const p = { x, y };
    const to = this.commandPose(p, p, this.cameraCtl.distance, this.cameraCtl.yaw);
    this.glideTo(to.x, to.z);
  }

  /** Mostra as tropas armadas e um ponto juntos na tela. */
  frameArmy(x: number, y: number): void {
    const mine = [...this.units.values()].filter((u) => u.snap.owner === this.mySlot && UNITS[u.snap.type].weapon && !UNITS[u.snap.type].naval);
    if (!mine.length) return this.glideTo(x, y);
    const cx = mine.reduce((a, u) => a + u.snap.x, 0) / mine.length;
    const cy = mine.reduce((a, u) => a + u.snap.y, 0) / mine.length;
    const v = this.view();
    // em pé cabe menos campo dos lados
    const to = this.commandPose({ x: cx, y: cy }, { x, y }, Math.max(48, Math.hypot(cx - x, cy - y) * (v.w < v.h ? 1.9 : 1.5)), this.cameraCtl.yaw);
    this.glideTo(to.x, to.z, to.d);
  }

  /** Vista de comando com dois pontos na tela, um pouco acima do meio: embaixo fica o painel da seleção. */
  private commandPose(a: { x: number; y: number }, b: { x: number; y: number }, d: number, yaw: number): CamPose {
    const v = this.view();
    // em pé o cartão da ordem ocupa o alto da tela inteira: sobe menos; no celular deitado o painel leva quase metade da altura
    const up = d * (v.w < v.h ? 0.03 : v.h < 500 ? 0.12 : 0.09);
    return { x: (a.x + b.x) / 2 + Math.sin(yaw) * up, z: (a.y + b.y) / 2 + Math.cos(yaw) * up, d, yaw };
  }

  private enemyCenter(): { x: number; y: number } | null {
    let n = 0;
    let x = 0;
    let y = 0;
    for (const u of this.units.values()) {
      if (u.snap.owner === this.mySlot) continue;
      const p = u.visual.drawnXY;
      n++;
      x += p.x;
      y += p.y;
    }
    return n ? { x: x / n, y: y / n } : null;
  }

  /** Pelo relógio, não pelos quadros: num aparelho lento a câmera e a legenda da cena andam juntas. */
  private stepFilm(now: number): void {
    const f = this.film;
    if (!f) return;
    const cam = this.cameraCtl;
    const moved = !f.held && !!f.last && Math.hypot(cam.target.x - f.last.x, cam.target.z - f.last.z) > 0.01;
    if (f.waitUntil) {
      if (moved && now < f.waitUntil) {
        f.last = { x: cam.target.x, z: cam.target.z };
        f.since = now;
        return;
      }
      f.waitUntil = undefined;
      f.since = now;
    } else if (moved && !f.firm) return void (this.film = null); // o jogador mexeu na câmera durante o passeio: ela é dele
    let shot = f.shots[f.i]!;
    shot.from ??= { x: cam.target.x, z: cam.target.z, d: cam.distance, yaw: cam.yaw };
    while (now - f.since >= shot.secs * 1000 && f.i < f.shots.length - 1) {
      f.since += shot.secs * 1000;
      shot = f.shots[++f.i]!;
      // rosto e mapa trocam no mesmo quadro; o clarão que o ilumina tem som: uma explosão ao longe
      if (f.held && shot.aide) this.aide?.play(shot.aide);
      else if (f.held) this.aide?.leave();
      // junto com o clarão no abrigo (`FLASH_AT`)
      if (shot.aide === 'alarm') window.setTimeout(() => this.aide?.shot === 'alarm' && audio.play('explosion_big', 0.4), 220);
    }
    if (f.firm) cam.stopGlide();
    f.t = Math.max(0, (now - f.since) / 1000 / shot.secs);
    // o rosto chega por cima do mapa: por baixo, a tomada anterior segue andando
    let t = Math.min(1, f.t);
    if (shot.aide && this.aide?.passing && f.i > 0) {
      const prev = f.shots[f.i - 1]!;
      t = 1 + (f.t * shot.secs) / prev.secs;
      shot = prev;
    }
    // tomadas do meio andam por igual; a chegada à vista de comando e os passeios partem e param devagar
    const e = f.held && f.i < f.shots.length - 1 ? t : t * t * t * (t * (6 * t - 15) + 10);
    const a = shot.from!;
    const b = shot.to;
    const foe = shot.chase ? this.enemyCenter() : null;
    if (foe) cam.lookAt(foe.x, foe.y);
    else cam.lookAt(a.x + (b.x - a.x) * e, a.z + (b.z - a.z) * e);
    cam.distance = a.d + (b.d - a.d) * e;
    cam.yaw = a.yaw + (b.yaw - a.yaw) * e;
    f.last = { x: cam.target.x, z: cam.target.z };
    if (!f.held && f.t >= 1) this.film = null;
  }

  /** Ponto do mapa em pixels da janela; atrás da câmera, sai espelhado para fora da tela (para uma seta na borda). */
  fieldPoint(x: number, y: number): { x: number; y: number } {
    const v = this.view();
    const p = this.fieldV.set(x, this.groundHeight(x, y) + 0.4, y).project(this.camera);
    const back = p.z > 1 ? -4 : 1;
    return { x: v.x + ((p.x * back + 1) / 2) * v.w, y: v.y + ((1 - p.y * back) / 2) * v.h };
  }
  private readonly fieldV = new THREE.Vector3();

  /** Só a cena ativa escreve no HUD, ouve o teclado e posiciona o áudio. */
  private hudActive = true;

  /** Troca de cena (teatro ↔ batalha): a ativa assume o HUD, a outra fica em segundo plano. */
  setHudActive(active: boolean): void {
    if (active === this.hudActive) return;
    this.hudActive = active;
    this.setSuspended(!active);
    if (!active) return;
    // a névoa de guerra é um uniform compartilhado pelos materiais: a cena ativa religa a sua
    fogUniforms.uFogMap.value = this.fogTexture;
    fogUniforms.uFogSize.value.set(this.map.width * this.map.cellSize, this.map.height * this.map.cellSize);
    useHudStore.setState({
      mySlot: this.mySlot,
      selectedUnits: [],
      selectedBuilding: null,
      inspected: null,
      selectedCitizens: null,
      mode: { kind: 'normal' },
      air: this.snapshot?.air ?? null,
      trade: this.snapshot?.trade ?? null,
    });
    this.clearSelection();
    this.publishHud();
  }

  private myUnitIds(): number[] {
    return [...this.selection].filter((id) => this.units.get(id)?.snap.owner === this.mySlot);
  }

  private myEngineerIds(): number[] {
    return this.myUnitIds().filter((id) => this.units.get(id)?.snap.type === 'engineer');
  }

  /** Anel do raio de cobertura de Hospital, Escola e Delegacia (ao posicionar ou selecionado). */
  private serviceRing: THREE.Mesh | null = null;

  private updateServiceRing(): void {
    const cs = this.map.cellSize;
    let at: { x: number; y: number } | null = null;
    const m = this.mode;
    if (m.kind === 'place' && BUILDINGS[m.buildingType].service && this.ghostCell) {
      const size = BUILDINGS[m.buildingType].size;
      at = { x: (this.ghostCell.cx + size / 2) * cs, y: (this.ghostCell.cy + size / 2) * cs };
    } else if (m.kind === 'normal') {
      const b = this.selectedOwnBuilding();
      if (b && BUILDINGS[b.snap.type].service) at = this.positionOf(b.snap.id);
    }
    if (!at) {
      if (this.serviceRing) this.serviceRing.visible = false;
      return;
    }
    if (!this.serviceRing) {
      const r = SERVICES.radius * cs;
      this.serviceRing = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.35, r, 96).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: '#7fd6a0', transparent: true, opacity: 0.55, depthWrite: false }),
      );
      this.serviceRing.renderOrder = 3;
      this.scene.add(this.serviceRing);
    }
    this.serviceRing.visible = true;
    this.serviceRing.position.set(at.x, this.groundHeight(at.x, at.y) + 0.12, at.y);
  }

  /** Minas próprias no mapa (limite por nação no painel do engenheiro). */
  myMineCount(): number {
    return (this.snapshot?.mines ?? []).filter((m) => m.owner === this.mySlot).length;
  }

  /** Engenheiros selecionados: escolher no mapa onde instalar uma mina antitanque. */
  startLayMine(): void {
    if (this.myEngineerIds().length) this.setMode({ kind: 'lay_mine' });
  }

  private layMineAt(clientX: number, clientY: number): void {
    const p = this.groundAt(clientX, clientY);
    const ids = this.myEngineerIds();
    if (!p || !ids.length) return;
    this.send({ type: 'lay_mine', unitIds: ids, x: p.x, y: p.y });
    this.effects.flash(new THREE.Vector3(p.x, 0.1, p.y), 0.4, '#e8dfc4', 0.35);
  }

  /**
   * Ferramenta de estrada: clique marca ou desmarca uma célula; clicar e arrastar marca um caminho
   * em L (só retas, como numa grade de cidade). Nada é construído até o jogador confirmar
   * ("Construir" ou Enter), com a prévia e o custo à vista.
   */
  startRoad(highway = false): void {
    this.roadPending.clear();
    this.roadStroke = null;
    this.roadHover = null;
    this.roadHighway = highway;
    this.roadPreview.set([]);
    this.setMode({ kind: 'road', cells: 0, bad: 0, marked: 0, reason: null, ...(highway ? { highway: true } : {}) });
    // no toque, um dedo desenha o caminho e dois movem o mapa, como no zoneamento (28/12)
    if (matchMedia('(pointer: coarse)').matches) this.setTouchTool('box');
  }

  /** Ferramenta aberta para rodovia (02/11): sai do território sem engenheiro e vira rodovia sobre a estrada própria. */
  private roadHighway = false;

  /** Células marcadas e ainda não construídas (ordem em que foram marcadas). */
  private readonly roadPending = new Map<number, { cx: number; cy: number }>();
  /** Arrasto em andamento: célula onde começou, células do caminho e se o ponteiro saiu dela. */
  private roadStroke: { start: { cx: number; cy: number }; cells: { cx: number; cy: number }[]; moved: boolean } | null = null;
  /** Célula sob o ponteiro (prévia antes de clicar). */
  private roadHover: { cx: number; cy: number } | null = null;

  private cellAtScreen(clientX: number, clientY: number): { cx: number; cy: number } | null {
    const p = this.groundAt(clientX, clientY);
    if (!p) return null;
    const cx = Math.floor(p.x / this.map.cellSize);
    const cy = Math.floor(p.y / this.map.cellSize);
    return cx >= 0 && cy >= 0 && cx < this.map.width && cy < this.map.height ? { cx, cy } : null;
  }

  /** Por que a célula não pode virar estrada (regras que o cliente consegue conferir), ou null. */
  private roadCellProblem(c: { cx: number; cy: number }, occupied: Set<number>, engineers: { x: number; y: number }[]): string | null {
    const i = c.cy * this.map.width + c.cx;
    const t = this.map.terrain[i];
    // só onde o país já explorou (o servidor confere; aqui é a prévia em vermelho)
    if (!this.snapshot?.sandbox && this.fogState[i] === 0) return this.roadHighway ? 'Área nunca explorada: mande uma tropa ou explorador antes de traçar a rodovia' : 'Área nunca explorada: mande uma tropa ou explorador antes de traçar a estrada';
    if (this.roadHighway) {
      // rodovia: só terra própria ou neutra (as dos vizinhos se encontram no neutro)
      if (t === T.Road) return null;
      if (t !== T.Plains && t !== T.Fertile && t !== T.Forest) return 'Rodovias só em planície, solo fértil ou mata (a mata é derrubada)';
      if (occupied.has(i)) return 'Há uma construção no lugar';
      const owner = this.territory[i];
      if (owner !== undefined && owner >= 0 && owner !== this.mySlot) return 'Território de outra nação: a rodovia vai só até a terra neutra';
      return null;
    }
    if (t !== T.Plains && t !== T.Fertile && t !== T.Forest && !TUNNEL_TERRAIN.has(t!)) return 'Estradas só em planície, solo fértil, mata (a mata é derrubada) ou em túnel pela rocha';
    if (occupied.has(i)) return 'Há uma construção no lugar';
    if (this.territory[i] !== this.mySlot) {
      const x = (c.cx + 0.5) * this.map.cellSize;
      const z = (c.cy + 0.5) * this.map.cellSize;
      const reach = ROAD.engineerRange * this.map.cellSize;
      if (!engineers.some((p) => Math.hypot(p.x - x, p.y - z) <= reach)) return 'Fora do território: só com um Engenheiro de Combate por perto';
    }
    return null;
  }

  /**
   * Avalia as células marcadas (mais o arrasto e a célula sob o ponteiro): verde onde dá para
   * pavimentar, cinza onde já é estrada e vermelho onde não dá. A simulação confere o resto
   * (guerra, pedra e verba) ao construir.
   */
  private evaluateRoad(): { ok: { cx: number; cy: number }[]; bad: number; reason: string | null } {
    const W = this.map.width;
    const occupied = new Set<number>();
    for (const { snap: b } of this.buildings.values()) {
      const size = sizeOf(b);
      for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) occupied.add((b.cy + dy) * W + b.cx + dx);
    }
    const engineers = [...this.units.values()].filter((u) => u.snap.owner === this.mySlot && u.snap.type === 'engineer').map((u) => u.curr);
    const marked = new Map(this.roadPending);
    for (const c of this.roadStroke?.cells ?? []) marked.set(c.cy * W + c.cx, c);
    const preview: { cx: number; cy: number; state: 'ok' | 'road' | 'bad' | 'hover' }[] = [];
    const ok: { cx: number; cy: number }[] = [];
    let bad = 0;
    let reason: string | null = null;
    for (const [i, c] of marked) {
      if (this.map.terrain[i] === T.Road && (!this.roadHighway || this.highwayCells.has(i))) {
        preview.push({ ...c, state: 'road' });
        continue;
      }
      const problem = ok.length >= (this.roadHighway ? HIGHWAY.maxCells : ROAD.maxCells) ? `Até ${this.roadHighway ? HIGHWAY.maxCells : ROAD.maxCells} células por obra` : this.roadCellProblem(c, occupied, engineers);
      if (problem) {
        bad++;
        reason ??= problem;
        preview.push({ ...c, state: 'bad' });
      } else {
        ok.push(c);
        preview.push({ ...c, state: 'ok' });
      }
    }
    const h = this.roadHover;
    if (h && !this.roadStroke && !marked.has(h.cy * W + h.cx)) {
      const problem = this.map.terrain[h.cy * W + h.cx] === T.Road && (!this.roadHighway || this.highwayCells.has(h.cy * W + h.cx)) ? 'road' : this.roadCellProblem(h, occupied, engineers);
      preview.push({ ...h, state: problem ? 'bad' : 'hover' });
    }
    this.roadPreview.set(preview);
    return { ok, bad, reason };
  }

  private refreshRoad(): void {
    if (this.mode.kind !== 'road') return;
    const { ok, bad, reason } = this.evaluateRoad();
    const marked = this.roadPending.size + (this.roadStroke?.cells.length ?? 0);
    const m = this.mode;
    // túnel (23/11): células de rocha ou minério no traçado (custam `ROAD.tunnelMul` células)
    const tunnels = this.roadHighway ? 0 : ok.filter((c) => TUNNEL_TERRAIN.has(this.map.terrain[c.cy * this.map.width + c.cx]!)).length;
    if (m.cells !== ok.length || m.bad !== bad || m.reason !== reason || m.marked !== marked || (m.tunnels ?? 0) !== tunnels)
      this.setMode({ kind: 'road', cells: ok.length, bad, marked, reason, ...(this.roadHighway ? { highway: true } : {}), ...(tunnels ? { tunnels } : {}) });
  }

  /**
   * Caminho de `a` até `b`. Reto ou quase reto: em L (primeiro o eixo mais longo). Na diagonal (23/11): uma linha de
   * células que se tocam pela quina, desenhada como pista inclinada (`RoadLayer.ribbonTile`).
   */
  private roadPath(a: { cx: number; cy: number }, b: { cx: number; cy: number }): { cx: number; cy: number }[] {
    const dx = Math.abs(b.cx - a.cx);
    const dy = Math.abs(b.cy - a.cy);
    if (dx >= 2 && dy >= 2 && dx <= dy * 2.5 && dy <= dx * 2.5) return roadLine(a, b, ROAD.maxCells * 2);
    const out: { cx: number; cy: number }[] = [];
    let x = a.cx;
    let y = a.cy;
    const xFirst = Math.abs(b.cx - a.cx) >= Math.abs(b.cy - a.cy);
    out.push({ cx: x, cy: y });
    const stepX = () => {
      while (x !== b.cx && out.length < ROAD.maxCells * 2) out.push({ cx: (x += Math.sign(b.cx - x)), cy: y });
    };
    const stepY = () => {
      while (y !== b.cy && out.length < ROAD.maxCells * 2) out.push({ cx: x, cy: (y += Math.sign(b.cy - y)) });
    };
    if (xFirst) {
      stepX();
      stepY();
    } else {
      stepY();
      stepX();
    }
    return out;
  }

  private roadDown(c: { cx: number; cy: number } | null): void {
    if (!c) return;
    this.roadStroke = { start: c, cells: [c], moved: false };
    this.refreshRoad();
  }

  private roadMove(c: { cx: number; cy: number } | null): void {
    this.roadHover = c;
    const st = this.roadStroke;
    if (st && c) {
      if (c.cx !== st.start.cx || c.cy !== st.start.cy) st.moved = true;
      st.cells = this.roadPath(st.start, c);
    }
    this.refreshRoad();
  }

  private roadUp(): void {
    const st = this.roadStroke;
    this.roadStroke = null;
    if (!st) return;
    const W = this.map.width;
    const k = st.start.cy * W + st.start.cx;
    // clique simples numa célula já marcada desmarca
    if (!st.moved && this.roadPending.has(k)) this.roadPending.delete(k);
    else for (const c of st.cells) this.roadPending.set(c.cy * W + c.cx, c);
    this.refreshRoad();
  }

  /** Toque: marca ou desmarca a célula. */
  private roadTap(c: { cx: number; cy: number } | null): void {
    if (!c) return;
    const k = c.cy * this.map.width + c.cx;
    if (this.roadPending.has(k)) this.roadPending.delete(k);
    else this.roadPending.set(k, c);
    this.refreshRoad();
  }

  /** Constrói as células marcadas que podem ser pavimentadas; a ferramenta continua aberta. */
  confirmRoad(): void {
    if (this.mode.kind !== 'road') return;
    const { ok, reason } = this.evaluateRoad();
    if (!ok.length) {
      useHudStore.getState().pushEvent({ tick: this.snapshot?.tick ?? 0, text: `${this.roadHighway ? 'Rodovia' : 'Estrada'}: ${reason ?? 'marque as células no mapa'}`, tone: 'warn' });
      return;
    }
    this.send({ type: 'build_road', cells: ok, ...(this.roadHighway ? { highway: true } : {}) });
    this.roadPending.clear();
    this.roadStroke = null;
    this.refreshRoad();
  }

  /** Desmarca tudo sem sair da ferramenta. */
  clearRoad(): void {
    this.roadPending.clear();
    this.roadStroke = null;
    this.refreshRoad();
  }

  startPlacement(type: BuildingType): void {
    this.setMode({ kind: 'place', buildingType: type, valid: false, reason: null, yield: null });
    this.ghost?.dispose();
    this.ghost = new PlacementGhost(type, this.map.cellSize, this.mySlot, this.localStyle(this.mySlot), sizeIn(type, this.isEpoch), epochArmyOf(this.mySlot)?.war ?? 1);
    this.scene.add(this.ghost.group);
    this.showPowerArea(type);
    if (useHudStore.getState().touchUi || (this.ghostAt.x === 0 && this.ghostAt.y === 0)) {
      // sem cursor (toque, ou mouse ainda parado): o fantasma começa no centro da vista
      const r = this.renderer.domElement.getBoundingClientRect();
      this.ghostAt = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    this.ghostPin = null;
    this.carry = null;
    this.updateGhost();
  }

  setSuspended(suspended: boolean): void {
    if (suspended !== this.suspended && this.kgps) {
      const now = performance.now();
      if (suspended) this.kgps.event(now, 'suspend', 'Cena em segundo plano (globo ou outra cena aberta): medições pausadas');
      else this.kgps.event(now, 'resume', 'Cena de volta: medições recomeçando depois de assentar');
    }
    this.suspended = suspended;
    if (suspended) this.keys.clear();
    // a memória da cena é comparada só dentro de um mesmo trecho visível
    this.memoryWatch.reset();
  }

  /** Confirma a construção na posição atual do fantasma (botão de confirmação no toque). */
  confirmPlacement(): void {
    this.tryPlace();
  }

  setTouchTool(tool: TouchTool): void {
    this.touchTool = tool;
    useHudStore.getState().set({ touchTool: tool });
  }

  toggleTouchAdditive(): void {
    this.touchAdditive = !this.touchAdditive;
    useHudStore.getState().set({ touchAdditive: this.touchAdditive });
  }

  zoomBy(factor: number): void {
    this.intro = null;
    if (this.film && !this.film.held) this.film = null;
    this.cameraCtl.zoomStep(factor);
  }

  rotateBy(delta: number): void {
    this.cameraCtl.rotate(delta);
  }

  /** Seleciona todas as tropas de terra armadas do jogador (Batalha Rápida, 27/12). */
  selectArmy(): void {
    const mine = [...this.units.values()].filter((u) => u.snap.owner === this.mySlot && UNITS[u.snap.type].weapon && !UNITS[u.snap.type].naval);
    if (!mine.length) return;
    this.cancelMode();
    this.clearSelection();
    for (const u of mine) this.selection.add(u.snap.id);
    audio.ui('click');
  }

  /** Limpa a seleção de entidades e de cidadãos. */
  clearSelection(): void {
    this.selection.clear();
    this.citizens?.selected.clear();
    if (useHudStore.getState().springOpen) useHudStore.setState({ springOpen: false });
  }

  // ------------------------------------------------------------ Fonte Central (2.1.0)

  /** Ponto do chão (mundo) dentro do muro da Fonte Central (`margin` em células além do bloco). */
  private onSpring(p: THREE.Vector2 | null, margin = 0): boolean {
    const sp = this.map.spring;
    return !!sp && !!p && springGap(sp, p.x / this.map.cellSize, p.y / this.map.cellSize) <= margin;
  }

  /** Centraliza a câmera na Fonte Central. */
  focusSpring(): void {
    const sp = this.map.spring;
    if (!sp) return;
    const c = springCenter(sp);
    this.cameraCtl.lookAt(c.x * this.map.cellSize, c.y * this.map.cellSize);
  }

  openSpring(): void {
    if (!this.map.spring) return;
    this.clearSelection();
    useHudStore.setState({ springOpen: true });
    this.publishHud();
  }

  closeSpring(): void {
    useHudStore.setState({ springOpen: false });
  }

  /** Quantos cidadãos (0–4) o dono manda para a manutenção (o servidor confere dono, manutenção e ociosos). */
  springCrew(count: number): void {
    this.send({ type: 'spring_crew', count });
  }


  /**
   * Filtro anisotrópico no máximo da placa (até 16×) nas texturas do terreno e da vegetação: com a
   * câmera inclinada do RTS, o chão ao longe deixa de borrar. No preset Baixo fica em 4× (custo).
   */
  private sharpenTextures(root: THREE.Object3D): void {
    const level = this.opts.profile.terrain === 'low' ? 4 : Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    const seen = new Set<THREE.Texture>();
    const fix = (t: unknown) => {
      // texturas de render (reflexo da água, mapa de névoa) não são enviadas pela CPU: ficam de fora
      if (!(t instanceof THREE.Texture) || t.isRenderTargetTexture || t instanceof THREE.DataTexture || !t.image || seen.has(t) || t.anisotropy >= level) return;
      seen.add(t);
      t.anisotropy = level;
      t.needsUpdate = true;
    };
    root.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) {
        for (const v of Object.values(mat)) fix(v);
        const u = (mat as THREE.ShaderMaterial).uniforms;
        if (u) for (const k of Object.keys(u)) fix(u[k]?.value);
      }
    });
  }

  /** Escolha de alvo da força aérea: reconhecimento (ponto), ataque (edifício) ou míssil (ponto). */
  startAirTarget(purpose: 'recon' | 'strike' | 'missile' | 'drone' | 'paradrop', sourceId: number, aircraftIds: number[] = [], nuclear = false): void {
    this.setMode({ kind: 'air_target', purpose, sourceId, aircraftIds, target: null, ...(nuclear ? { nuclear: true } : {}) });
  }

  /** Míssil: envia a preparação do alvo marcado (o lançamento ainda exige autorização). */
  confirmAirTarget(): void {
    const m = this.mode;
    if (m.kind !== 'air_target' || m.purpose !== 'missile' || !m.target) return;
    this.send({ type: 'missile_prepare', buildingId: m.sourceId, x: m.target.x, y: m.target.y, ...(m.nuclear ? { nuclear: true } : {}) });
    this.cancelMode();
  }

  private airTargetAt(clientX: number, clientY: number): void {
    const m = this.mode;
    if (m.kind !== 'air_target') return;
    const p = this.groundAt(clientX, clientY);
    if (!p) return;
    const warn = (text: string) => useHudStore.getState().pushEvent({ tick: this.snapshot?.tick ?? 0, text, tone: 'warn' });
    if (m.purpose === 'drone') {
      // drone de ataque: sai rumo ao ponto; nos primeiros segundos dá para assumir o controle (clique nele ou T)
      this.send({ type: 'launch_drone', buildingId: m.sourceId, x: p.x, y: p.y });
      this.effects.flash(new THREE.Vector3(p.x, 0.2, p.y), 0.8, '#ff9a5a', 0.5);
      this.cancelMode();
      return;
    }
    if (m.purpose === 'paradrop') {
      // C-5: embarcam as tropas próprias de terra mais perto da base (o servidor confere vagas e distância)
      const base = this.positionOf(m.sourceId);
      const near = base
        ? [...this.units.values()]
            .filter((t) => t.snap.owner === this.mySlot && !UNITS[t.snap.type].naval && Math.hypot(t.curr.x - base.x, t.curr.y - base.y) <= AIRLIFT.pickupRadius)
            .sort((a, b) => Math.hypot(a.curr.x - base.x, a.curr.y - base.y) - Math.hypot(b.curr.x - base.x, b.curr.y - base.y))
            .map((t) => t.snap.id)
        : [];
      if (!near.length) return warn(`Paraquedistas: nenhuma tropa sua a até ${AIRLIFT.pickupRadius} da base aérea`);
      this.send({ type: 'air_mission', buildingId: m.sourceId, aircraftIds: m.aircraftIds, mission: 'paradrop', x: p.x, y: p.y, unitIds: near });
      this.effects.flash(new THREE.Vector3(p.x, 0.2, p.y), 0.8, '#ffd27a', 0.5);
      this.cancelMode();
      return;
    }
    if (m.purpose === 'recon') {
      this.send({ type: 'air_mission', buildingId: m.sourceId, aircraftIds: m.aircraftIds, mission: 'recon', x: p.x, y: p.y });
      this.effects.flash(new THREE.Vector3(p.x, 0.2, p.y), 0.8, '#7fc4ff', 0.5);
      this.cancelMode();
      return;
    }
    if (m.purpose === 'strike') {
      const hit = this.pickEntity(p);
      const b = hit !== null ? this.buildings.get(hit) : undefined;
      if (!b || b.snap.owner === this.mySlot) return warn('Ataque aéreo: toque num edifício inimigo já descoberto');
      if (!(this.snapshot?.air?.known ?? []).includes(b.snap.id)) return warn('Alvo não descoberto: faça um reconhecimento da área antes');
      this.send({ type: 'air_mission', buildingId: m.sourceId, aircraftIds: m.aircraftIds, mission: 'strike', targetId: b.snap.id });
      this.flashTarget(b.snap.id);
      this.cancelMode();
      return;
    }
    // míssil: só marca o alvo; a preparação sai pelo botão "Confirmar alvo"
    this.setMode({ ...m, target: { x: p.x, y: p.y } });
  }

  // ------------------------------------------------------------ drone em primeira pessoa

  /** Pede ao servidor o controle do drone; a câmera entra quando o snapshot confirmar. */
  takeDrone(id: number): void {
    this.fpvWanted = id;
    this.send({ type: 'drone_control', droneId: id, take: true });
    audio.ui('click');
  }

  /** Devolve o drone ao piloto automático e volta ao mapa. */
  private releaseDrone(): void {
    const id = this.fpv.droneId;
    if (id !== null) this.send({ type: 'drone_control', droneId: id, take: false });
    this.exitFpv();
  }

  /**
   * Partida encerrada: sai da câmera do drone. Sem isso, o cursor ficava preso (pointer lock) sobre a tela de resultado
   * e a marca "pilotando" ficava ligada no HUD, escondendo a interface na partida seguinte.
   */
  matchOver(): void {
    if (this.fpv.active) this.exitFpv();
    // a foto sai sem anel, placa nem barra de seleção (a placa leva uma fração de segundo para sumir)
    this.clearSelection();
    this.photoAt = performance.now() + 900;
    const mine = useAppStore.getState().matchEnd?.players.find((p) => p.slot === this.mySlot);
    if (mine?.result === 'win') this.feteUntil = performance.now() + 45_000;
  }

  /** Festa da vitória: fogos sobre a cidade do vencedor. */
  private fete(now: number): void {
    if (now > this.feteUntil || now < this.feteNext || !this.hudActive) return;
    this.feteNext = now + 420 + Math.random() * 900;
    // a cidade própria mais perto da câmera; longe de todas, a tropa em volta é que solta
    const cam = { x: this.cameraCtl.target.x, y: this.cameraCtl.target.z };
    let p = cam;
    let best = 45 * 45;
    for (const b of this.buildings.values()) {
      if (b.snap.owner !== this.mySlot || (b.snap.type !== 'hq' && b.snap.type !== 'city_hall') || b.snap.progress < 1) continue;
      const at = this.positionOf(b.snap.id);
      const d2 = at ? (at.x - cam.x) ** 2 + (at.y - cam.y) ** 2 : Infinity;
      if (at && d2 < best) [p, best] = [at, d2];
    }
    const a = Math.random() * Math.PI * 2;
    const d = 3 + Math.random() * 6;
    const x = p.x + Math.cos(a) * d;
    const z = p.y + Math.sin(a) * d;
    const c = Math.random() < 0.6 ? new THREE.Color(factionColor(this.mySlot)) : new THREE.Color('#ffd9a0');
    this.effects.firework(x, this.surfaceHeight(x, z), z, c);
  }

  private exitFpv(): void {
    this.fpvWanted = null;
    this.fpv.exit(this.camera);
    this.airLayer.hiddenDrone = null;
    audio.setDroneFpv(false, 0);
    if (this.fpvLastPos) this.cameraCtl.target.set(this.fpvLastPos.x, 0, this.fpvLastPos.z);
    this.fpvLastPos = null;
    if (this.hudActive) useHudStore.getState().set({ fpv: false });
  }

  /** Drone próprio (ainda na janela de controle) sob o ponteiro, a até 48 px na tela. */
  private droneUnderPointer(x: number, y: number): number | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    let best: number | null = null;
    let bestD = 48;
    const v = new THREE.Vector3();
    for (const c of this.airLayer.takeoverCandidates()) {
      v.copy(c.pos).project(this.camera);
      if (v.z >= 1) continue;
      const d = Math.hypot(r.left + (v.x * 0.5 + 0.5) * r.width - x, r.top + (-v.y * 0.5 + 0.5) * r.height - y);
      if (d < bestD) {
        bestD = d;
        best = c.id;
      }
    }
    return best;
  }

  /** A cada snapshot: aviso para assumir, entrada confirmada e sinal perdido (o drone sumiu). */
  private syncDrones(list: NonNullable<Snapshot['air']>['drones']): void {
    const mine = list.filter((d) => d.owner === this.mySlot);
    const open = mine.find((d) => (d.takeover ?? 0) > 0 && !d.controlled);
    const prompt = open ? { id: open.id, left: Math.ceil(open.takeover ?? 0) } : null;
    const cur = useHudStore.getState().droneTakeover;
    if (this.hudActive && (cur?.id !== prompt?.id || cur?.left !== prompt?.left)) useHudStore.getState().set({ droneTakeover: prompt });
    if (this.fpvWanted !== null && !this.fpv.active && mine.some((d) => d.id === this.fpvWanted && d.controlled)) {
      this.fpv.enter(this.fpvWanted, this.camera);
      this.fpvStartedAt = performance.now();
      if (this.hudActive) useHudStore.getState().set({ fpv: true, droneTakeover: null });
      this.clearSelection();
      if (this.mode.kind !== 'normal') this.cancelMode();
    }
    if (this.fpv.active && !this.fpv.lost && !mine.some((d) => d.id === this.fpv.droneId)) {
      this.fpv.signalLost();
      audio.setDroneFpv(false, 0);
    }
  }

  /** Um quadro da primeira pessoa: câmera no drone, OSD com os alvos à vista e o manche para o servidor. */
  private frameFpv(dt: number): void {
    if (!this.fpv.active) return;
    const id = this.fpv.droneId!;
    if (this.fpv.lost && this.fpv.lostFor() > 1.4) {
      this.exitFpv();
      return;
    }
    const v = this.airLayer.droneView(id);
    if (v) (this.fpvLastPos ??= new THREE.Vector3()).copy(v.pos);
    const view = v && !this.fpv.lost ? { pos: v.pos, heading: v.heading, pitch: v.pitch, bank: v.bank, speed: v.snap.speed, alt: v.snap.alt, battery: v.snap.battery ?? 0 } : null;
    // alvos do OSD: refeitos a cada 150 ms (montar e ordenar a lista a cada quadro gerava lixo de memória e pausas)
    const nowMs = performance.now();
    const refresh = nowMs - this.fpvTargetsAt > 150;
    if (refresh) this.fpvTargetsAt = nowMs;
    const targets: FpvTarget[] = refresh ? [] : this.fpvTargets;
    if (view && refresh) {
      const near = (x: number, z: number) => Math.hypot(x - view.pos.x, z - view.pos.z) < 80;
      for (const t of this.units.values()) {
        if (t.snap.owner === this.mySlot || t.snap.hp <= 0) continue;
        const p = t.visual.renderPos;
        if (near(p.x, p.y)) targets.push({ pos: new THREE.Vector3(p.x, 0.6, p.y), label: unitName(t.snap.type).toUpperCase(), kind: 'unit' });
      }
      for (const t of this.buildings.values()) {
        if (t.snap.owner === this.mySlot || t.snap.remembered) continue;
        const size = sizeOf(t.snap) * this.map.cellSize;
        const x = t.snap.cx * this.map.cellSize + size / 2;
        const z = t.snap.cy * this.map.cellSize + size / 2;
        if (near(x, z)) targets.push({ pos: new THREE.Vector3(x, 0.8, z), label: buildingName(t.snap.type).toUpperCase(), kind: 'building' });
      }
      targets.sort((a, b) => a.pos.distanceTo(view.pos) - b.pos.distanceTo(view.pos));
      targets.length = Math.min(targets.length, 14);
      this.fpvTargets = targets;
    }
    if (view) {
      this.cameraCtl.target.set(view.pos.x, 0, view.pos.z);
      audio.setDroneFpv(true, view.speed);
    }
    this.airLayer.hiddenDrone = this.fpv.lost ? null : id;
    const steer = this.fpv.frame(dt, view, this.camera, targets, (performance.now() - this.fpvStartedAt) / 1000);
    if (steer) this.send({ type: 'drone_steer', droneId: id, ...steer });
  }

  /** Raio de ação e alvo marcado no chão durante a escolha de alvo. */
  private updateAirTargeting(): void {
    const m = this.mode;
    if (m.kind !== 'air_target') {
      this.airLayer.setTargeting(null, null);
      return;
    }
    const src = this.positionOf(m.sourceId);
    // míssil (03/11): o anel mostra até onde ele chega a partir do silo ou do submarino
    const sub = this.units.get(m.sourceId)?.snap.type === 'missile_submarine';
    const types = m.aircraftIds.map((id) => this.snapshot?.air?.aircraft.find((a) => a.id === id)?.type).filter((t) => t !== undefined);
    const range =
      m.purpose === 'missile' ? launcherRange(sub ? 'sub' : 'silo', this.missileGenOf(m.sourceId)) : types.length ? Math.min(...types.map((t) => AIRCRAFT[t].range)) : 0;
    const blast = sub ? CRUISE.radius : m.nuclear ? NUCLEAR.radius : missileSpec(this.missileGenOf(m.sourceId)).radius;
    this.airLayer.setTargeting(src && range ? { x: src.x, y: src.y, r: range } : null, m.target ? { x: m.target.x, y: m.target.y, r: blast } : null);
  }

  /** Rumo do zepelim que esta antiaérea está alvejando (nulo = nenhum ao alcance): a peça se vira para ele. */
  private airshipBearing(owner: number, at: { x: number; y: number }): number | null {
    for (const f of this.snapshot?.air?.flights ?? []) {
      if (f.plane !== 'zeppelin' || f.owner === owner) continue;
      const p = this.airLayer.flightPosition(f.id) ?? f;
      if (Math.hypot(p.x - at.x, p.y - at.y) <= AIR.aaRange) return Math.atan2(p.y - at.y, p.x - at.x);
    }
    return null;
  }

  /** Antiaérea de quatro canos (Wirbelwind) no ponto de onde saiu o tiro, se for uma delas. */
  private quadAt(at: { x: number; y: number }): UnitVisual | null {
    for (const u of this.units.values()) if (u.visual.model.shot === 'quad' && Math.hypot(u.curr.x - at.x, u.curr.y - at.y) < 1.5) return u.visual;
    return null;
  }

  private readonly focusPts: { x: number; z: number }[] = [];
  /** O que o jogador comanda agora (até 12 da seleção e o cursor no mapa): o zepelim que tapar isso fica translúcido. */
  private airshipFocus(): { x: number; z: number }[] {
    const pts = this.focusPts;
    pts.length = 0;
    if (!this.airLayer.airships.count) return pts;
    for (const id of this.selection) {
      const p = this.positionOf(id);
      if (p) pts.push({ x: p.x, z: p.y });
      if (pts.length >= 12) break;
    }
    if (this.pointer.inside) {
      const p = this.groundAt(this.pointer.x, this.pointer.y);
      if (p) pts.push({ x: p.x, z: p.y });
    }
    return pts;
  }

  startAttackMove(): void {
    if (this.myUnitIds().length > 0) this.setMode({ kind: 'attack_move' });
  }

  /** Mira numa estrada ou rodovia inimiga (02/11): as tropas só atacam estrada por ordem do jogador. */
  startAttackRoad(): void {
    if (this.myUnitIds().length > 0) this.setMode({ kind: 'attack_road' });
  }

  /** Espião (23/11): mira numa usina inimiga para sabotar. */
  startSabotage(): void {
    if (this.mySpyIds().length > 0) this.setMode({ kind: 'sabotage' });
  }

  private mySpyIds(): number[] {
    return this.myUnitIds().filter((id) => UNITS[this.units.get(id)!.snap.type].stealth);
  }

  /** Manda o espião selecionado (o primeiro) sabotar a usina sob o ponteiro (o servidor confere guerra e alvo). */
  private sabotageAt(clientX: number, clientY: number): void {
    const p = this.groundAt(clientX, clientY);
    const spy = this.mySpyIds()[0];
    if (!p || spy === undefined) return;
    if (this.onSpring(p, 1)) {
      this.send({ type: 'spy_spring', unitId: spy });
      return;
    }
    const hit = this.pickEntity(p);
    const b = hit !== null ? this.buildings.get(hit) : undefined;
    if (!b || b.snap.owner === this.mySlot || !POWER_GEN[b.snap.type]) {
      const text = this.map.spring
        ? 'Escolha uma usina inimiga (termelétrica, eólica, solar, hidrelétrica ou nuclear) ou a Fonte Central de um inimigo'
        : 'Escolha uma usina inimiga (termelétrica, eólica, solar, hidrelétrica ou nuclear)';
      useHudStore.getState().pushEvent({ tick: this.snapshot?.tick ?? 0, text, tone: 'warn' });
      return;
    }
    this.send({ type: 'spy_sabotage', unitId: spy, targetId: b.snap.id });
    this.flashTarget(b.snap.id);
  }

  /** Ordena o ataque à célula de estrada sob o ponteiro (o servidor confere guerra, visão e dono). */
  private attackRoadAt(clientX: number, clientY: number): void {
    const c = this.cellAtScreen(clientX, clientY);
    const ids = this.myUnitIds();
    if (!c || !ids.length) return;
    if (!this.roadCells.has(c.cy * this.map.width + c.cx)) {
      useHudStore.getState().pushEvent({ tick: this.snapshot?.tick ?? 0, text: 'Escolha uma célula de estrada ou rodovia inimiga', tone: 'warn' });
      return;
    }
    this.send({ type: 'attack_road', unitIds: ids, cx: c.cx, cy: c.cy });
  }

  cancelMode(): void {
    if ((this.mode.kind === 'road' || this.mode.kind === 'zone') && this.touchTool === 'box') this.setTouchTool('select');
    this.carry = null;
    this.zoneStroke = null;
    this.zoneOverlay.setStrong(false);
    this.roadPending.clear();
    this.roadStroke = null;
    this.roadHover = null;
    this.roadPreview.set([]);
    this.claimPreview.set([]);
    this.claimKey = '';
    if (this.ghost) {
      this.ghost.dispose();
      this.ghost = null;
    }
    this.showPowerArea(null);
    this.setMode({ kind: 'normal' });
  }

  private setMode(m: PointerMode): void {
    this.mode = m;
    this.renderer.domElement.style.cursor = m.kind === 'normal' ? 'default' : 'crosshair';
    useHudStore.getState().set({ mode: m });
  }

  private facingDirty = false;
  /** Célula → prédio em cima dela, do snapshot em curso (montado só quando algum prédio precisa escolher a frente). */
  private builtCells: Map<number, number> | null = null;

  /** Giro que deixa o prédio de frente para a estrada (`render/roadFacing.ts`). */
  private facingFor(cx: number, cy: number, size: number, buildings: readonly BuildingSnapshot[], id = -1, current?: number): number {
    const W = this.map.width;
    if (!this.builtCells) {
      this.builtCells = new Map();
      for (const b of buildings) for (let y = b.cy; y < b.cy + sizeOf(b); y++) for (let x = b.cx; x < b.cx + sizeOf(b); x++) this.builtCells.set(y * W + x, b.id);
    }
    const built = this.builtCells;
    const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < this.map.height;
    return roadFacing(
      {
        road: (x, y) => inside(x, y) && this.map.terrain[y * W + x] === T.Road,
        taken: (x, y) => inside(x, y) && (built.get(y * W + x) ?? id) !== id,
      },
      cx,
      cy,
      size,
      current,
    );
  }

  /** Giro que vira o cais do porto (lado +z do modelo) para o lado com mais água. */
  private waterFacing(cx: number, cy: number, size: number): number {
    const W = this.map.width;
    const T = this.map.terrain;
    const water = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < this.map.height && T[y * W + x] === 4;
    const count = { s: 0, n: 0, e: 0, w: 0 };
    for (let i = -1; i <= size; i++) {
      if (water(cx + i, cy + size)) count.s++;
      if (water(cx + i, cy - 1)) count.n++;
      if (water(cx + size, cy + i)) count.e++;
      if (water(cx - 1, cy + i)) count.w++;
    }
    const best = (Object.entries(count) as [keyof typeof count, number][]).sort((a, b) => b[1] - a[1])[0]![0];
    // +z do modelo = sul (+y do mapa); girar em y: leste = +π/2, norte = π, oeste = −π/2
    return { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[best];
  }

  // ------------------------------------------------------------ modernização (Fase 5)

  /** Pesquisas concluídas do meu país (null antes do primeiro relatório nacional). */
  myTechs(): readonly string[] | null {
    return effectiveTechs(useNationalStore.getState().nations.find((n) => n.slot === this.mySlot)?.research.done ?? null);
  }

  /**
   * Pacotes que se aplicam às unidades selecionadas, com quantas podem começar agora — avaliadas
   * uma a uma com a mesma regra do servidor (`checkModernize` + `pickRefitFacility`), descontando
   * o saldo e as baias já usadas pelas anteriores — e o motivo quando nenhuma pode.
   */
  modernizeOptions(): ModernizeOption[] {
    const ids = this.myUnitIds();
    if (ids.length === 0) return [];
    const me = this.snapshot?.players.find((p) => p.slot === this.mySlot);
    const nation = useNationalStore.getState().nations.find((n) => n.slot === this.mySlot);
    const techs = this.myTechs();
    const cs = this.map.cellSize;
    const facilities: FacilityInfo[] = [...this.buildings.values()]
      .filter((t) => !t.snap.remembered)
      .map((t) => ({
        id: t.snap.id,
        type: t.snap.type,
        owner: t.snap.owner,
        ready: t.snap.progress >= 1 && t.snap.hp > 0,
        level: t.snap.level,
        x: (t.snap.cx + sizeOf(t.snap) / 2) * cs,
        y: (t.snap.cy + sizeOf(t.snap) / 2) * cs,
        half: (sizeOf(t.snap) * cs) / 2,
      }));
    const baseBusy = new Map<number, number>();
    for (const t of this.units.values()) if (t.snap.refit) baseBusy.set(t.snap.refit.facility, (baseBusy.get(t.snap.refit.facility) ?? 0) + 1);
    const units = ids.map((id) => this.units.get(id)!.snap);
    const out: ModernizeOption[] = [];
    for (const mod of MOD_IDS) {
      const applicable = units.filter((u) => MODS[mod].units.includes(u.type) && !(u.mods ?? []).includes(mod));
      if (applicable.length === 0) continue;
      const resources = { ...(me?.resources ?? emptyStockpile()) };
      let funds = effectiveFund(nation ? nation.works.fundUsd : null);
      const busy = new Map(baseBusy);
      const ready: number[] = [];
      let first: ModernizeCheck | null = null;
      for (const u of applicable) {
        const facility = pickRefitFacility({ type: u.type, owner: u.owner, x: u.x, y: u.y }, facilities, (id) => busy.get(id) ?? 0, isGreatWarMatch());
        const check = checkModernize(mod, { unitType: u.type, mods: u.mods ?? [], refitting: !!u.refit, techs, facility, resources, fundsUsd: funds, epoch: this.isEpoch });
        first ??= check;
        if (check.blocker || !facility.ok) continue;
        ready.push(u.id);
        for (const r of RESOURCE_TYPES) resources[r] -= check.cost[r] ?? 0;
        if (funds !== null) funds -= check.usd;
        busy.set(facility.id, (busy.get(facility.id) ?? 0) + 1);
      }
      const blocked = ready.length === 0 ? first : null;
      out.push({ mod, applicable: applicable.length, readyIds: ready, blocker: blocked?.blocker ?? null, short: blocked?.short ?? null, check: first! });
    }
    return out;
  }

  modernize(mod: ModId): void {
    const ids = this.modernizeOptions().find((o) => o.mod === mod)?.readyIds ?? [];
    if (ids.length) this.send({ type: 'modernize', unitIds: ids, mod });
  }

  cancelModernize(): void {
    const ids = this.myUnitIds().filter((id) => this.units.get(id)?.snap.refit);
    if (ids.length) this.send({ type: 'cancel_modernize', unitIds: ids });
  }

  stopSelected(): void {
    const ids = this.myUnitIds();
    if (ids.length) this.send({ type: 'stop', unitIds: ids });
  }

  /** Pesquisa militar no Centro de Pesquisa selecionado. */
  startMilitaryResearch(researchId: MilitaryResearchId): void {
    const b = this.selectedOwnBuilding();
    if (b && b.snap.type === 'research_center') this.send({ type: 'military_research', buildingId: b.snap.id, researchId });
  }

  cancelMilitaryResearch(): void {
    const b = this.selectedOwnBuilding();
    if (b && b.snap.research) this.send({ type: 'cancel_military_research', buildingId: b.snap.id });
  }

  produce(unitType: UnitType): void {
    const b = this.selectedOwnBuilding();
    if (b) this.send({ type: 'produce', buildingId: b.snap.id, unitType });
  }

  cancelProduction(): void {
    const b = this.selectedOwnBuilding();
    if (b) this.send({ type: 'cancel_production', buildingId: b.snap.id });
  }

  private selectedOwnBuilding(): TrackedBuilding | null {
    for (const id of this.selection) {
      const b = this.buildings.get(id);
      if (b && b.snap.owner === this.mySlot) return b;
    }
    return null;
  }

  /** Centraliza a câmera no QG (visível) de um jogador: atalho do contador da capital ocupada. */
  focusHq(slot: number): void {
    for (const t of this.buildings.values()) {
      if (t.snap.type !== 'hq' || t.snap.owner !== slot) continue;
      const p = this.positionOf(t.snap.id);
      if (p) this.cameraCtl.lookAt(p.x, p.y);
      return;
    }
  }

  /** Seleciona um edifício próprio e centraliza a câmera nele (atalho do resumo de produção). */
  focusBuilding(id: number): void {
    const p = this.positionOf(id);
    if (!p) return;
    this.clearSelection();
    this.selection.add(id);
    this.cameraCtl.lookAt(p.x, p.y);
    // na visão aproximada, passa a acompanhar o edifício escolhido
    this.follow = this.cameraCtl.closeUp ? id : null;
  }

  /**
   * Botão Construir (03/11): abre o menu de construção sem ir até o QG — seleciona o Centro de Comando (ou a primeira
   * prefeitura pronta) e deixa a câmera onde está.
   */
  openBuildMenu(): void {
    const own = [...this.buildings.values()].filter((b) => b.snap.owner === this.mySlot);
    const pick = own.find((b) => b.snap.type === 'hq') ?? own.find((b) => b.snap.type === 'city_hall' && b.snap.progress >= 1);
    if (!pick) return;
    this.cancelMode();
    this.citizens.selected.clear();
    this.selection.clear();
    this.selection.add(pick.snap.id);
    audio.ui('click');
  }

  // ------------------------------------------------------------ tutorial (07/11)

  private tutorialMarks: THREE.Mesh[] = [];

  /** Anéis de latão pulsando no chão onde o tutorial aponta (unidades de mundo). */
  setTutorialMarks(marks: readonly { x: number; y: number }[]): void {
    while (this.tutorialMarks.length > marks.length) {
      const m = this.tutorialMarks.pop()!;
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    while (this.tutorialMarks.length < marks.length) {
      const g = new THREE.RingGeometry(1.7, 2.3, 48);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#e8dfc4', transparent: true, opacity: 0.9, depthWrite: false }));
      m.renderOrder = 10;
      this.scene.add(m);
      this.tutorialMarks.push(m);
    }
    marks.forEach((p, i) => this.tutorialMarks[i]!.position.set(p.x, 0.3, p.y));
  }

  /** Leva a câmera até um ponto (passo do tutorial). */
  tutorialFocus(x: number, y: number): void {
    this.follow = null;
    this.cameraCtl.lookAt(x, y);
  }

  /** O que os objetivos da primeira partida olham (29/12): prédios próprios, recursos e o custo da próxima obra. */
  goalState(): { own: { type: BuildingType; progress: number }[]; resources: Stockpile | null; costOf: (type: BuildingType) => Cost } | null {
    const s = this.snapshot;
    if (!s) return null;
    const own = s.buildings.filter((b) => b.owner === this.mySlot);
    return { own, resources: s.players.find((p) => p.slot === this.mySlot)?.resources ?? null, costOf: (type) => buildingCost(type, own.filter((b) => b.type === type).length) };
  }

  private cellAt(type: BuildingType, p: { x: number; y: number }): Cell {
    const half = sizeIn(type, this.isEpoch) / 2;
    return { cx: Math.round(p.x / this.map.cellSize - half), cy: Math.round(p.y / this.map.cellSize - half) };
  }

  /** O lugar sugerido ainda serve (sem contar o preço)? */
  siteOk(type: BuildingType, p: { x: number; y: number }): boolean {
    return !!this.snapshot && this.localPlacementError(type, this.cellAt(type, p), RICH) === null;
  }

  /** Bom lugar perto do QG para uma obra (centro, em unidades de mundo): com luz ao alcance ou com o terreno que ela explora. */
  goalSite(type: BuildingType): { x: number; y: number } | null {
    const hq = this.snapshot?.buildings.find((b) => b.owner === this.mySlot && b.type === 'hq');
    if (!hq) return null;
    const size = sizeIn(type, this.isEpoch);
    const W = this.map.width;
    const mid = (sizeOf(hq) - size) / 2;
    const cells: { c: Cell; d: number }[] = [];
    for (let dy = -GOAL_REACH; dy <= GOAL_REACH; dy++)
      for (let dx = -GOAL_REACH; dx <= GOAL_REACH; dx++) {
        const c = { cx: hq.cx + dx, cy: hq.cy + dy };
        if (c.cx < 0 || c.cy < 0 || c.cx >= W || c.cy >= this.map.height || this.territory[c.cy * W + c.cx] !== this.mySlot) continue;
        cells.push({ c, d: Math.hypot(dx - mid, dy - mid) });
      }
    cells.sort((a, b) => a.d - b.d);
    const g = BUILDINGS[type].gather;
    const list = this.placementBuildings();
    const claimed = claimedBy(list, type);
    const mine = (i: number) => this.territory[i] === this.mySlot;
    let best: Cell | null = null;
    let most = 0;
    let tries = 0;
    for (const { c } of cells) {
      // o primeiro terreno que enche o prédio de trabalho já serve; senão, o melhor dos mais próximos
      if (best && (!g || g.terrain === null || most >= g.maxCells || tries >= 40)) break;
      const near = g && g.terrain !== null ? claimableCells(this.map, type, c, claimed, mine).length : 1;
      if (near <= most || this.localPlacementError(type, c, RICH) !== null) continue;
      tries++;
      best = c;
      most = near;
    }
    const cs = this.map.cellSize;
    return best && { x: (best.cx + size / 2) * cs, y: (best.cy + size / 2) * cs };
  }

  private animateTutorialMarks(): void {
    if (!this.tutorialMarks.length) return;
    const t = performance.now() / 1000;
    const k = 1 + 0.22 * Math.sin(t * 4);
    for (const m of this.tutorialMarks) {
      m.scale.set(k, 1, k);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(t * 4));
    }
  }

  /** Segundo clique da demolição arriscada (id e prazo, em `performance.now()`). */
  private demolishConfirm: { id: number; until: number } | null = null;

  /** Modo Demolir (03/11): clique numa construção sua (menos QG e prefeitura) ou numa estrada sua. */
  startDemolish(): void {
    this.setMode({ kind: 'demolish' });
  }

  private demolishAt(clientX: number, clientY: number): void {
    const p = this.groundAt(clientX, clientY);
    if (!p) return;
    const warn = (text: string) => useHudStore.getState().pushEvent({ tick: this.snapshot?.tick ?? 0, text, tone: 'warn' });
    const hit = this.pickEntity(p);
    const b = hit !== null ? this.buildings.get(hit) : undefined;
    if (b) {
      if (b.snap.owner !== this.mySlot) return warn('Demolir: só construções do seu país');
      if (b.snap.type === 'hq') return warn('O Centro de Comando não pode ser demolido');
      // 03/11: o que guarda aeronaves, mísseis ou custou um Grande Projeto pede um segundo clique (sem reembolso)
      const risk =
        b.snap.type === 'city_hall'
          ? 'a cidade deixa de existir e os prédios dela passam à cidade mais próxima'
          : b.snap.type === 'airbase' || b.snap.type === 'airship_hangar'
          ? 'as aeronaves no hangar serão perdidas'
          : b.snap.type === 'missile_silo'
            ? 'os mísseis no silo serão perdidos'
            : BUILDINGS[b.snap.type].project
              ? 'é um Grande Projeto e não há reembolso'
              : null;
      const now = performance.now();
      if (risk && (this.demolishConfirm?.id !== b.snap.id || now > this.demolishConfirm.until)) {
        this.demolishConfirm = { id: b.snap.id, until: now + 4000 };
        return warn(`Demolir ${buildingName(b.snap.type)}: ${risk}. Clique de novo para confirmar`);
      }
      this.demolishConfirm = null;
      this.send({ type: 'demolish', buildingId: b.snap.id });
      return;
    }
    const c = this.cellAtScreen(clientX, clientY);
    const cell = c ? c.cy * this.map.width + c.cx : -1;
    if (c && this.roadCells.has(cell)) {
      this.send({ type: 'demolish', cells: [cell] });
      return;
    }
    warn('Demolir: clique numa construção ou estrada sua');
  }

  /**
   * Água interativa (14/12, docs/AGUA_INTERATIVA.md): o campo do mar (consulta das ondas), o mapa de espuma, os
   * borrifos e o painel de depuração. Tamanhos pelo preset; o mapa de espuma cobre o mapa inteiro.
   */
  private foam: FoamField | null = null;
  private waterFx: WaterFx | null = null;
  private depthCharges: DepthCharges | null = null;
  private waterDebug: WaterDebug | null = null;
  private setupWater(): void {
    const W = this.map.width * this.map.cellSize;
    const H = this.map.height * this.map.cellSize;
    const p = this.opts.profile;
    waterField.setMap(this.map, T.Water);
    const hasSea = this.map.terrain.some((t) => t === T.Water);
    if (!hasSea) return;
    const res = p.cinematic ? 2048 : p.ultra || p.terrain === 'high' ? 1024 : 512;
    this.foam = new FoamField(W, H, res, p.terrain === 'low' ? 1536 : p.cinematic ? 6144 : 4096);
    this.terrain.setFoam(this.foam.texture, this.foam.target.width, this.foam.target.height);
    this.waterFx = new WaterFx(this.scene, waterField, this.foam, this.effects, p.terrain === 'low' ? 160 : p.cinematic ? 900 : 600);
    waterField.fx = this.waterFx;
    if (this.isEpoch) this.depthCharges = new DepthCharges(this.scene, waterField, this.waterFx);
    // explosão que cai no mar vira explosão na água (coluna, anel, espuma; sem cratera nem poeira de terra)
    this.effects.water = {
      isWater: (x, z) => waterField.isWater(x, z) && waterField.groundAt(x, z) < -0.3,
      blast: (at, scale) => this.waterFx?.surfaceBlast(at.x, at.z, scale),
      strike: (at, scale) => this.waterFx?.strike(at.x, at.z, scale),
      level: (x, z) => waterField.height(x, z),
    };
    if (WaterDebug.enabled()) {
      this.waterDebug = new WaterDebug(waterField);
      this.scene.add(this.waterDebug.group);
    }
  }

  private disposeWater(): void {
    this.depthCharges?.dispose();
    this.depthCharges = null;
    this.waterFx?.dispose();
    this.foam?.dispose();
    this.waterDebug?.dispose();
    this.waterFx = null;
    this.foam = null;
    this.waterDebug = null;
    waterField.fx = null;
    waterField.clearDisturbances();
    this.effects.water = null;
  }

  /** Um quadro da água: estado do mar pelo tempo, borrifos, espuma redesenhada para o shader. */
  private updateWater(dt: number): void {
    const fx = this.waterFx;
    if (!fx) return;
    const w = this.weather?.state;
    waterField.setWeather(w?.rain ?? 0, w?.storm ?? 0, dt);
    fx.setView(this.cameraCtl.target.x, this.cameraCtl.target.z);
    waterField.viewX = this.cameraCtl.target.x;
    waterField.viewZ = this.cameraCtl.target.z;
    this.depthCharges?.update(dt);
    fx.update(this.paused ? 0 : dt);
    this.foam?.render(this.renderer, waterField.time);
    if (this.waterDebug) {
      this.waterDebug.setCenter(this.cameraCtl.target.x, this.cameraCtl.target.z);
      this.waterDebug.update();
    }
  }

  centerOnHQ(): void {
    for (const b of this.buildings.values()) {
      if (b.snap.owner === this.mySlot && b.snap.type === 'hq') {
        const p = this.positionOf(b.snap.id)!;
        this.cameraCtl.lookAt(p.x, p.y);
        this.follow = null;
        return;
      }
    }
  }

  lookAt(x: number, y: number): void {
    this.cameraCtl.lookAt(x, y);
    this.follow = null;
  }

  /** Ordem de movimento a partir do minimapa. */
  orderMoveTo(x: number, y: number): void {
    const ids = this.myUnitIds();
    if (ids.length) this.send({ type: 'move', unitIds: ids, x, y });
  }

  setPaused(paused: boolean): void {
    this.client.send({ t: 'pause', paused });
  }

  togglePause(): void {
    this.setPaused(!this.paused);
  }

  setSpeed(speed: GameSpeed): void {
    if (this.canControlSpeed) this.client.send({ t: 'speed', speed });
  }

  get isPaused(): boolean {
    return this.paused;
  }

  // ------------------------------------------------------------ áudio (Fase 7)

  /** Liga o som sem esperar um toque dentro da partida: na abertura, o clique do login já serve de permissão. */
  wakeAudio: () => void = () => {};

  /** Volumes das configurações e desbloqueio do áudio no primeiro gesto (exigência dos navegadores). */
  private bindAudio(): void {
    audio.configure({ mobile: isTouchDevice() || this.opts.profile.terrain === 'low' });
    const apply = () => {
      const s = useSettingsStore.getState();
      audio.setVolumes(s.volumes, s.muted, s.musicMuted);
      audio.voiceLang = useLangStore.getState().lang;
    };
    apply();
    this.cleanup.push(useSettingsStore.subscribe(apply));
    this.cleanup.push(useLangStore.subscribe(apply));
    const unlock = () => {
      audio.unlock();
      apply();
      if (!audio.ready) return;
      audio.startAmbient();
      audio.startMusic();
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    this.wakeAudio = unlock;
    this.cleanup.push(() => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      audio.stopAll();
    });
  }

  /**
   * Motores (lote 36): soma o volume de cada unidade em movimento perto da câmera por classe (lagarta, rodas, navio) e
   * satura, para um tanque soar sozinho e uma coluna inteira soar cheia sem estourar. Submarinos andam em silêncio, menos o U-35.
   */
  private updateEngineSound(): void {
    const L = { x: this.cameraCtl.target.x, y: this.cameraCtl.target.z, dist: this.cameraCtl.distance, yaw: this.cameraCtl.yaw };
    const sum = Object.fromEntries(ENGINE_CLASSES.map((k) => [k, { g: 0, p: 0 }])) as Record<EngineClass, { g: number; p: number }>;
    if (!this.paused)
      for (const u of this.units.values()) {
        let k = EPOCH_ENGINES[u.visual.modelKey] ?? ENGINE_CLASS[u.visual.type];
        if (!k) continue;
        const still = Math.abs(u.curr.x - u.prev.x) + Math.abs(u.curr.y - u.prev.y) < 0.01;
        if (k === 'pershing') {
          // T26 Pershing (25/12): acelera ao sair do lugar, anda com a esteira e fica em marcha lenta um pouco depois de parar
          const at = performance.now();
          const last = this.lastMove.get(u) ?? -Infinity;
          if (!still) {
            if (at - last > 1500) audio.playAt('pershing_go', u.curr.x, u.curr.y);
            this.lastMove.set(u, at);
          } else if (at - last < PERSHING_IDLE_MS) k = 'pershing_idle';
          else continue;
        } else if (still) continue;
        const sp = spatialMix(L, u.curr.x, u.curr.y);
        if (!sp) continue;
        sum[k].g += sp.gain;
        sum[k].p += sp.gain * sp.pan;
      }
    // zepelim: o ronco em voo se ouve de longe; com a câmera perto dele entra a casa de máquinas
    if (!this.paused)
      for (const z of this.airLayer.airships.engines()) {
        const sp = spatialMix(L, z.x, z.y);
        if (!sp) continue;
        const c = this.camera.position;
        const near = Math.max(0, Math.min(1, (34 - Math.hypot(c.x - z.x, c.y - z.alt, c.z - z.y)) / 22));
        for (const [k, g] of [
          ['zeppelin', sp.gain * z.power * (1 - near * 0.45)],
          ['zeppelin_near', sp.gain * z.power * near],
        ] as const) {
          sum[k].g += g;
          sum[k].p += g * sp.pan;
        }
      }
    // obras (lote 38): soam enquanto o progresso anda (com construtores trabalhando); parada sem gente fica calada
    // (os snapshots chegam mais devagar que esta conta: a obra segue soando 1,5 s depois de cada avanço)
    const cs = this.map.cellSize;
    const now = performance.now();
    for (const b of this.buildings.values()) {
      const pr = b.snap.progress;
      const last = this.buildProgress.get(b.snap.id);
      const until = last && pr > last.p ? now + 1500 : (last?.until ?? 0);
      this.buildProgress.set(b.snap.id, { p: pr, until });
      if (pr >= 1 || now > until || this.paused) continue;
      const size = sizeOf(b.snap);
      const sp = spatialMix(L, (b.snap.cx + size / 2) * cs, (b.snap.cy + size / 2) * cs);
      if (!sp) continue;
      sum.construction.g += sp.gain;
      sum.construction.p += sp.gain * sp.pan;
    }
    for (const id of this.buildProgress.keys()) if (!this.buildings.has(id)) this.buildProgress.delete(id);
    const mix = (s: { g: number; p: number }) => ({ level: 1 - Math.exp(-s.g * 0.9), pan: s.g > 0 ? s.p / s.g : 0 });
    audio.setEngines(Object.fromEntries(ENGINE_CLASSES.map((k) => [k, mix(sum[k])])) as Record<EngineClass, { level: number; pan: number }>);
  }

  /** Sons de um evento da simulação (o serviço descarta o que está longe ou excede as vozes). */
  private eventSound(e: SimEvent): void {
    const mine = (o: number) => o === this.mySlot;
    switch (e.type) {
      case 'shot': {
        // a salva toca um sopro por foguete (na saída de cada um)
        if (e.salvo) break;
        const attacker = this.units.get(e.attackerId);
        const sound = attacker
          ? attacker.visual.type === 'artillery'
            ? 'howitzer'
            : attacker.visual.type === 'towed_artillery'
              ? attacker.visual.towedVariant === 'modern'
                ? 'towed_m777'
                : attacker.visual.modelKey === 'towed_artillery~w1'
                  ? 'siege_howitzer'
                  : attacker.visual.modelKey === 'towed_artillery~w2'
                    ? 'lefh_gun'
                    : 'towed_d30'
              : attacker.visual.type === 'mobile_aa'
                ? attacker.visual.modelKey === unitModelKey('mobile_aa', 4)
                  ? 'aa_twin'
                  : attacker.visual.model.shot === 'aa_shell'
                    ? 'krupp_m1914'
                    : attacker.visual.model.shot === 'quad'
                      ? 'flak_quad'
                      : 'aa_gun'
                : attacker.visual.type === 'mbt'
                  ? 'mbt_gun'
                  : attacker.visual.type === 'tank'
                    ? attacker.visual.model.shot === 'light_gun'
                      ? 'light_gun'
                      : attacker.visual.modelKey === 'tank~w2'
                        ? 'pershing_gun'
                        : 'tank_gun'
                    : attacker.visual.type === 'rocket_artillery'
                      ? 'cannon'
                      : attacker.visual.type === 'apc'
                        ? attacker.visual.modelKey === 'apc~w1'
                          ? 'belleville_mg'
                          : attacker.visual.modelKey === 'apc~w2'
                            ? 'humber_gun'
                            : 'apc_gun'
                        : attacker.visual.type === 'frigate'
                          ? attacker.visual.modelKey === 'frigate~w2'
                            ? 'yukikaze_gun'
                            : 'naval_gun'
                          : attacker.visual.type === 'battleship'
                            ? attacker.visual.modelKey === 'battleship~w2'
                              ? 'king_george_gun'
                              : 'battleship_gun'
                            : attacker.visual.type === 'submarine' || attacker.visual.type === 'missile_submarine'
                            ? 'torpedo'
                            : attacker.visual.type === 'sniper'
                              ? this.isEpoch
                                ? this.war39
                                  ? 'mosin'
                                  : 'mannlicher'
                                : 'sniper'
                              : attacker.visual.type === 'machine_gun'
                                ? attacker.visual.modelKey.startsWith('machine_gun~w2')
                                  ? 'browning_m2'
                                  : 'vickers_mg'
                              : this.isEpoch && UNITS[attacker.visual.type].armor === 'infantry'
                                ? epochGunSound(attacker.visual.model.motion.soldiers?.soldiers.find((s) => s.weapon.kick > 0)?.weapon)
                                : 'rifle'
          : this.buildings.get(e.attackerId)?.snap.type === 'mg_nest'
            ? unitModelKey('machine_gun', 1, this.buildings.get(e.attackerId)?.snap.owner).startsWith('machine_gun~w2')
              ? 'browning_m2'
              : 'vickers_mg'
            : this.buildings.get(e.attackerId)?.snap.type === 'coast_gun'
              ? this.war39
                ? 'coast_gun_16'
                : 'coast_gun'
              : 'tower';
        if (e.depth) {
          // carga de profundidade: o disparo do lançador e, no alvo, a explosão submersa (a gravação espera 1 s por conta própria)
          audio.playAt('depth_launcher', e.from.x, e.from.y);
          setTimeout(() => {
            if (!this.disposed) audio.playAt('torpedo_hit', e.to.x, e.to.y);
          }, Math.max(0, DEPTH_CHARGE.flight / this.speed - 1) * 1000);
          break;
        }
        audio.playAt(sound, e.from.x, e.from.y);
        // o torpedo explode na água junto ao alvo (a gravação já começa ~1 s depois)
        if (sound === 'torpedo') audio.playAt(attacker?.visual.modelKey.startsWith('submarine~w') ? 'u35_hit' : 'torpedo_hit', e.to.x, e.to.y);
        break;
      }
      case 'salvo_impact':
        audio.playAt('explosion_big', e.pos.x, e.pos.y);
        break;
      case 'destroyed': {
        if (e.entityType === 'barbed_wire') break; // esmagado pelo tanque ou pela granada: o som já é deles
        // veículos: explosão cinematográfica (os pesados com a munição cozinhando); prédios e soldados como antes
        const def = e.entity === 'unit' ? (UNITS as Record<string, { armor: string; naval?: boolean }>)[e.entityType] : undefined;
        const sound = def?.naval
          ? 'ship_sink'
          : def?.armor === 'vehicle'
            ? HEAVY_WRECKS.has(e.entityType)
              ? 'vehicle_explosion_heavy'
              : 'vehicle_explosion'
            : e.entity === 'building'
              ? 'explosion_big'
              : 'explosion';
        audio.playAt(sound, e.pos.x, e.pos.y);
        break;
      }
      case 'air_strike':
        // bombardeio e ataque dos caças: o som sai com cada bomba, tiro e míssil (na camada aérea)
        break;
      case 'flak':
        audio.playAt(this.quadAt(e.from) ? 'flak_quad' : 'krupp_m1914', e.from.x, e.from.y);
        break;
      case 'dogfight':
        if (this.airLayer.vintageFlight(e.missionId)) {
          audio.playAt(this.war39 ? 'warbird_mg' : 'biplane_mg', e.from.x, e.from.y);
          break;
        }
        audio.playAt('jet_cannon', e.from.x, e.from.y);
        if (Math.random() < 0.5) audio.playAt('air_mg', e.from.x, e.from.y);
        break;
      case 'drone':
        if (e.phase === 'launched') audio.playAt('agm_launch', e.pos.x, e.pos.y);
        else audio.playAt(e.phase === 'shot_down' ? 'explosion' : 'explosion_big', e.pos.x, e.pos.y);
        break;
      case 'caravan_lost':
        audio.playAt('explosion', e.pos.x, e.pos.y);
        if (mine(e.owner)) audio.ui('alert');
        break;
      case 'city_captured':
        if (mine(e.owner)) audio.ui('success');
        else if (mine(e.victim)) audio.ui('alert');
        break;
      case 'capital':
        if (e.phase === 'needs_ground') break;
        if (mine(e.owner)) audio.ui(e.phase === 'fallen' ? 'alert' : 'success');
        else if (e.phase === 'fallen') audio.ui('success');
        break;
      case 'aircraft_lost':
        audio.playAt('flak', e.pos.x, e.pos.y);
        audio.playAt('explosion', e.pos.x, e.pos.y);
        if (mine(e.owner)) audio.ui('alert');
        break;
      case 'demolished':
        // poeira da demolição e um estalo surdo
        this.effects.plume(new THREE.Vector3(e.pos.x, 0.3, e.pos.y), { count: e.buildingType ? 6 : 2, size: e.buildingType ? 1.4 : 0.7, rise: 1.6, life: 2.6, spread: 0.8, tone: 0.78 });
        if (e.buildingType !== 'barbed_wire') audio.playAt('explosion', e.pos.x, e.pos.y);
        break;
      case 'under_attack':
        if (mine(e.owner)) {
          // sirene e aviso pulsante no minimapa onde o ataque está acontecendo
          audio.ui('attack');
          // tanque atacado: às vezes (bem raro) a própria tripulação avisa pelo rádio no lugar do assessor
          const hit = this.units.get(e.id)?.snap.type;
          if (!(!this.isEpoch && (hit === 'tank' || hit === 'mbt') && audio.tankCrew())) audio.announce('attack');
          this.attackPings.push({ x: e.pos.x, y: e.pos.y, at: performance.now() });
          if (this.attackPings.length > 6) this.attackPings.shift();
        }
        break;
      case 'unit_promoted':
        if (mine(e.owner)) audio.ui('success');
        break;
      case 'unit_produced':
        this.rollOutOfFactory(e);
        // navio novo saindo do porto: um apito (o pesqueiro, civil e automático, sai calado)
        if (UNITS[e.unitType].naval && e.unitType !== 'fishing_boat' && e.unitType !== 'submarine' && e.unitType !== 'missile_submarine') audio.shipHorn(e.pos.x, e.pos.y);
        // tropa nossa pronta: resposta pelo rádio (o pesqueiro é civil e sai calado)
        if (mine(e.owner) && e.unitType !== 'fishing_boat') audio.radio('ready');
        break;
      case 'victory_progress':
        if (e.state !== 'lost') audio.ui(mine(e.slot) === (e.kind === 'territory') ? 'success' : 'alert');
        break;
      case 'mine':
        if (e.state === 'blast') {
          audio.playAt('explosion_big', e.pos.x, e.pos.y);
          if (mine(e.by ?? -1)) audio.ui('alert');
        } else if (e.state === 'cleared' && mine(e.by ?? -1)) audio.ui('success');
        else if (e.state === 'laid' && mine(e.owner)) audio.ui('click');
        break;
      case 'space':
        // contagem e decolagem com sons longos sincronizados com o `SpaceLaunch` (ignição a −2,2 s dentro da contagem);
        // ouvidos em todo o mapa, mais baixos de longe
        if (e.state === 'ascent') audio.playWide('space_liftoff', e.pos.x + SPACE_PAD[0], e.pos.y + SPACE_PAD[2], 0.3);
        else if (e.state === 'orbit') audio.ui(mine(e.owner) ? 'success' : 'alert');
        else if (e.state === 'countdown') {
          audio.playWide('space_prelaunch', e.pos.x + SPACE_PAD[0], e.pos.y + SPACE_PAD[2], 0.25);
          if (!mine(e.owner)) audio.ui('alert');
        }
        break;
      case 'era':
        if (mine(e.owner) && e.state === 'completed') audio.ui('era');
        else if (!mine(e.owner) && e.state === 'completed') audio.ui('alert');
        break;
      case 'border_incident':
        if (mine(e.victim)) audio.ui('alert');
        break;
      case 'construction_completed':
        if (mine(e.owner)) {
          audio.ui('success');
          // obra pronta: o canteiro avisa pelo rádio (no máximo uma a cada 5 s)
          audio.radio('built');
        }
        break;
      case 'repaired':
        if (mine(e.owner)) audio.ui('success');
        break;
      case 'upgrade_completed':
      case 'military_research_completed':
        if (mine(e.owner)) audio.ui('success');
        break;
      case 'missile': {
        const own = mine(e.owner);
        if (own && e.state === 'preparing') audio.missileCue('prepare', e.launchId);
        else if (own && e.state === 'armed') audio.missileCue('armed', e.launchId);
        else if (own && e.state === 'launching') audio.missileCue('authorize', e.launchId);
        else if (own && e.state === 'aborted') audio.stopAlarm(e.launchId);
        else if (e.state === 'flight') {
          audio.playAt(this.war39 ? 'v2_launch' : 'missile_launch', e.from.x, e.from.y);
          // o pesado sai com um estrondo grave a mais
          if ((e.gen ?? 1) >= 2) audio.playAt('explosion_big', e.from.x, e.from.y);
          // o país-alvo ouve o alarme mesmo com a câmera longe
          if (mine(e.targetOwner)) audio.ui('alert');
        } else if (e.state === 'impact' && e.nuclear) {
          // a detonação nuclear se ouve de longe em qualquer parte do mapa
          audio.play('nuclear_blast', 0.95);
        } else if (e.state === 'impact') {
          const hit = this.war39 ? 'v2_impact' : 'missile_impact';
          if (own || mine(e.targetOwner)) audio.play(hit, 0.55);
          audio.playAt(hit, e.target.x, e.target.y);
          if ((e.gen ?? 1) >= 2) audio.playAt('explosion_big', e.target.x, e.target.y);
        } else if (e.state === 'intercepted') {
          const at = this.domeBursts.get(e.launchId);
          this.domeBursts.delete(e.launchId);
          if (at) audio.playAt('dome_intercept', at.x, at.z);
          else audio.playAt('intercept', e.target.x, e.target.y);
        }
        break;
      }
    }
  }

  /** Som de trabalho do edifício próprio selecionado (só ele; troca e silencia com transição). */
  private updateProductionSound(): void {
    const id = this.selection.size === 1 ? [...this.selection][0]! : null;
    const b = id !== null ? this.buildings.get(id) : undefined;
    const working = b && b.snap.owner === this.mySlot && b.snap.progress >= 1 && (b.snap.status ?? 'ok') === 'ok' && !this.paused;
    // em 1914 não há jato no pátio: a base aérea soa como oficina
    audio.setProduction(working ? (b.snap.type === 'airbase' && this.isEpoch ? 'factory' : (PRODUCTION_SOUND[b.snap.type] ?? null)) : null);
  }

  // ------------------------------------------------------------ entrada

  private bindInput(): void {
    const el = this.renderer.domElement;
    const on = <K extends keyof WindowEventMap>(target: Window | HTMLElement, type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      target.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };

    // o jogo trata todos os gestos de toque; o navegador não deve rolar nem dar zoom na página
    el.style.touchAction = 'none';
    on(el, 'contextmenu', (e) => e.preventDefault());
    on(el, 'pointerdown', (e) => this.onPointerDown(e));
    on(window, 'pointermove', (e) => this.onPointerMove(e));
    on(window, 'pointerup', (e) => this.onPointerUp(e));
    on(window, 'pointercancel', (e) => {
      if (e.pointerType === 'touch') this.touch.cancelPointer(e.pointerId);
    });
    on(el, 'pointerenter', () => (this.pointer.inside = true));
    on(el, 'pointerleave', () => (this.pointer.inside = false));
    on(
      el,
      'wheel',
      (e) => {
        e.preventDefault();
        // na aproximação de abertura quem manda na distância é ela
        if (!this.intro) this.cameraCtl.zoomStep(e.deltaY > 0 ? 1.12 : 1 / 1.12);
      },
      { passive: false },
    );
    on(window, 'keydown', (e) => this.onKeyDown(e));
    on(window, 'keyup', (e) => {
      this.keys.delete(e.code);
      this.fpv.key(e.code, false);
    });
    on(window, 'blur', () => {
      this.keys.clear();
      // pilotando o drone: tecla presa ao trocar de janela deixaria o drone subindo ou acelerando sozinho
      this.fpv.clearKeys();
    });
    const onResize = () => {
      this.viewBox = null;
      // o navegador avisa duas vezes, e o celular também quando nada mudou de tamanho: refazer a imagem apaga a tela
      if (this.container.clientWidth === this.sized.w && this.container.clientHeight === this.sized.h) return;
      this.resize();
      this.kgps?.invalidate(performance.now(), 'janela redimensionada');
    };
    on(window, 'resize', onResize);
    const ro = new ResizeObserver(onResize);
    ro.observe(this.container);
    this.cleanup.push(() => ro.disconnect());
  }

  private isTyping(e: KeyboardEvent): boolean {
    const t = e.target as HTMLElement | null;
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.isTyping(e) || this.suspended) return;
    if (this.fpv.active) {
      // drone em primeira pessoa: as teclas são do piloto
      if (e.code === 'Escape') this.releaseDrone();
      else this.fpv.key(e.code, true);
      // Espaço sobe e Ctrl desce: nada disso pode rolar a página nem virar atalho do navegador
      if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab' || e.ctrlKey) e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.code === 'KeyT') {
      const c = this.airLayer.takeoverCandidates()[0];
      if (c) {
        this.takeDrone(c.id);
        return;
      }
    }
    this.keys.add(e.code);
    const digit = /^Digit([0-9])$/.exec(e.code)?.[1];
    if (digit) {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        this.controlGroups.set(digit, [...this.selection]);
      } else {
        const ids = this.controlGroups.get(digit)?.filter((id) => this.units.has(id) || this.buildings.has(id));
        if (ids?.length) {
          this.clearSelection();
          ids.forEach((id) => this.selection.add(id));
        }
      }
      return;
    }
    // B abre o menu de construção (03/11); com o QG ou uma prefeitura já selecionados, B segue sendo a Base Militar
    if (e.code === 'KeyB' && !e.ctrlKey && !e.metaKey && ![...this.selection].some((id) => {
      const t = this.buildings.get(id)?.snap.type;
      return t === 'hq' || t === 'city_hall';
    })) {
      this.openBuildMenu();
      return;
    }
    switch (e.code) {
      case 'Enter':
      case 'NumpadEnter':
        if (this.mode.kind === 'road') this.confirmRoad();
        break;
      case 'Escape':
        if (this.mode.kind !== 'normal') this.cancelMode();
        else if (this.cameraCtl.closeUp) this.setCloseUp(false);
        else this.clearSelection();
        break;
      case 'KeyF':
        this.startAttackMove();
        break;
      case 'KeyX':
        this.stopSelected();
        break;
      case 'KeyH':
        this.centerOnHQ();
        break;
      case 'Space':
        e.preventDefault();
        this.togglePause();
        break;
      case 'Delete':
        this.cancelProduction();
        break;
      default: {
        // atalhos de construção (com o Centro de Comando selecionado) e de produção
        const key = e.code.replace(/^Key/, '');
        const b = this.selectedOwnBuilding();
        // V: visão aproximada (com um quartel ou fábrica selecionado, V continua produzindo)
        if (key === 'V' && (!b || b.snap.progress < 1 || !PRODUCERS_WITH_V.includes(b.snap.type))) {
          this.toggleCloseUp();
          break;
        }
        // W A S D Q E são só da câmera (06/12): girar com E ligava a visão da rede e, com o quartel, treinava engenheiro
        if (CAMERA_KEYS.has(e.code)) break;
        // P: visão da rede elétrica (23/11; era E), quando nenhuma construção própria está selecionada (aí P é atalho dela)
        if (key === 'P' && !b) {
          this.togglePowerView();
          break;
        }
        if (!b || b.snap.progress < 1) break;
        // a Prefeitura pronta tem os mesmos atalhos do QG (cidadão e construções)
        if (b.snap.type === 'hq' || b.snap.type === 'city_hall') {
          if (key === CITIZEN.hotkey) {
            this.trainCitizen();
            break;
          }
          const type = (Object.keys(BUILDINGS) as BuildingType[]).find((t) => BUILDINGS[t].hotkey === key);
          if (type) this.startPlacement(type);
        } else if (b.snap.type === 'research_center') {
          const r = MILITARY_RESEARCH_IDS.find((id) => MILITARY_RESEARCH[id].hotkey === key);
          if (r) this.startMilitaryResearch(r);
        } else {
          if (b.snap.type === 'barracks' && key === RECRUIT.hotkey) {
            this.trainRecruit();
            break;
          }
          const unit = (Object.keys(UNITS) as UnitType[]).find((u) => UNITS[u].hotkey === key && UNITS[u].producedBy === b.snap.type);
          if (unit) this.produce(unit);
        }
      }
    }
  }

  private onPointerDown(e: PointerEvent): void {
    if (this.fpv.active) {
      // clique esquerdo do mouse explode o drone; no toque, o dedo é o manche (toque rápido explode, ver onPointerUp)
      if (e.pointerType === 'mouse' && e.button === 0) this.send({ type: 'drone_detonate', droneId: this.fpv.droneId! });
      else if (e.pointerType !== 'mouse') {
        this.fpvTap = { x: e.clientX, y: e.clientY, at: performance.now() };
        this.fpv.pointerDown(e.clientX, e.clientY);
      }
      return;
    }
    // clique (ou toque) em cima de um drone próprio que ainda dá para assumir: entra na primeira pessoa
    if (e.button === 0 || e.pointerType === 'touch') {
      const hit = this.droneUnderPointer(e.clientX, e.clientY);
      if (hit !== null) {
        this.takeDrone(hit);
        return;
      }
    }
    if (e.pointerType === 'touch') {
      if (!useHudStore.getState().touchUi) useHudStore.getState().set({ touchUi: true });
      this.touch.down(touchPoint(e));
      return;
    }
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    if (e.button === 1) {
      e.preventDefault();
      this.drag = { x: e.clientX, y: e.clientY, active: true, button: 1 };
      return;
    }
    if (e.button === 2) {
      this.onRightClick(e);
      return;
    }
    if (e.button !== 0) return;
    if (this.mode.kind === 'place') {
      this.tryPlace();
      return;
    }
    if (this.mode.kind === 'attack_move') {
      const p = this.groundAt(e.clientX, e.clientY);
      const ids = this.myUnitIds();
      if (p && ids.length) {
        this.send({ type: 'attack_move', unitIds: ids, x: p.x, y: p.y });
        audio.radio('attack');
        this.overTheTop(ids);
      }
      if (!e.shiftKey) this.cancelMode();
      return;
    }
    if (this.mode.kind === 'attack_road') {
      this.attackRoadAt(e.clientX, e.clientY);
      if (!e.shiftKey) this.cancelMode();
      return;
    }
    if (this.mode.kind === 'sabotage') {
      this.sabotageAt(e.clientX, e.clientY);
      this.cancelMode();
      return;
    }
    if (this.mode.kind === 'demolish') {
      // continua no modo até o botão direito ou Esc (várias demolições seguidas)
      this.demolishAt(e.clientX, e.clientY);
      return;
    }
    if (this.mode.kind === 'air_target') {
      this.airTargetAt(e.clientX, e.clientY);
      return;
    }
    if (this.mode.kind === 'lay_mine') {
      this.layMineAt(e.clientX, e.clientY);
      if (!e.shiftKey) this.cancelMode();
      return;
    }
    if (this.mode.kind === 'road') {
      this.roadDown(this.cellAtScreen(e.clientX, e.clientY));
      return;
    }
    if (this.mode.kind === 'zone') {
      this.zoneDown(this.cellAtScreen(e.clientX, e.clientY));
      return;
    }
    this.drag = { x: e.clientX, y: e.clientY, active: false, button: 0 };
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.suspended) return;
    if (this.fpv.active) {
      this.fpv.pointerMove(e.clientX, e.clientY);
      return;
    }
    if (e.pointerType === 'touch') {
      this.touch.move(touchPoint(e));
      return;
    }
    this.mouse = true;
    const dx = e.clientX - this.pointer.x;
    const dy = e.clientY - this.pointer.y;
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    const d = this.drag;
    if (d?.button === 1) {
      // botão do meio: arrasta o mapa; com Alt ou Ctrl, gira
      if (e.altKey || e.ctrlKey) this.cameraCtl.rotate(-dx * 0.006);
      else {
        this.cameraCtl.pan(-dx * 0.08, dy * 0.08);
        this.follow = null;
      }
      return;
    }
    if (d?.button === 0) {
      if (!d.active && Math.hypot(e.clientX - d.x, e.clientY - d.y) > DRAG_THRESHOLD) d.active = true;
      if (d.active) {
        const b = this.selectionBox;
        b.style.display = 'block';
        b.style.left = `${Math.min(d.x, e.clientX)}px`;
        b.style.top = `${Math.min(d.y, e.clientY)}px`;
        b.style.width = `${Math.abs(e.clientX - d.x)}px`;
        b.style.height = `${Math.abs(e.clientY - d.y)}px`;
      }
    }
    this.ghostAt = { x: e.clientX, y: e.clientY };
    this.ghostPin = null;
    if (this.mode.kind === 'place') {
      this.updateGhost();
      if (this.wireStroke) {
        if (e.buttons & 1) this.wireMove();
        else this.wireStroke = null;
      }
    }
    if (this.mode.kind === 'road') this.roadMove(this.cellAtScreen(e.clientX, e.clientY));
    if (this.mode.kind === 'zone') this.zoneMove(this.cellAtScreen(e.clientX, e.clientY));
  }

  private onPointerUp(e: PointerEvent): void {
    if (this.suspended) return;
    if (this.fpv.active) {
      const tap = this.fpvTap;
      this.fpvTap = null;
      if (tap && performance.now() - tap.at < 220 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 12) this.send({ type: 'drone_detonate', droneId: this.fpv.droneId! });
      this.fpv.pointerUp();
      return;
    }
    if (e.pointerType === 'touch') {
      this.touch.up(touchPoint(e));
      return;
    }
    if (this.wireStroke && e.button === 0) {
      this.wireStroke = null;
      return;
    }
    if (this.mode.kind === 'road' && e.button === 0 && this.roadStroke) {
      this.roadUp();
      return;
    }
    if (this.mode.kind === 'zone' && e.button === 0 && this.zoneStroke) {
      this.zoneUp();
      return;
    }
    const d = this.drag;
    this.drag = null;
    if (!d || d.button !== e.button) return;
    if (d.button !== 0) return;
    this.selectionBox.style.display = 'none';
    if (d.active) this.boxSelect(d.x, d.y, e.clientX, e.clientY, e.shiftKey);
    else this.clickSelect(e.clientX, e.clientY, e.shiftKey, e.detail >= 2);
  }

  private onRightClick(e: PointerEvent): void {
    if (this.mode.kind !== 'normal') {
      this.cancelMode();
      return;
    }
    this.orderAt(e.clientX, e.clientY);
  }

  // ------------------------------------------------------------ toque

  /** Folga do dedo no chão (unidades do mundo) enquanto um toque é tratado; 0 com o mouse. */
  private finger = 0;

  private withFinger<T>(fn: () => T): T {
    const perPx = (2 * this.cameraCtl.distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / this.view().h;
    this.finger = Math.min(FINGER_MAX, FINGER_PX * perPx);
    try {
      return fn();
    } finally {
      this.finger = 0;
    }
  }

  private touchDrag(fromX: number, fromY: number, toX: number, toY: number): void {
    const r = this.view();
    this.cameraCtl.drag(r.nx(fromX), r.ny(fromY), r.nx(toX), r.ny(toY));
  }

  private onTouchTap(x: number, y: number, double: boolean): void {
    this.withFinger(() => this.touchTap(x, y, double));
  }

  private touchTap(x: number, y: number, double: boolean): void {
    if (this.mode.kind === 'place') {
      // tocar na planta confirma; em outro lugar, leva a planta para lá (28/12: antes só a mesma célula confirmava)
      if (this.onGhost(x, y, 6)) this.tryPlace();
      else {
        this.moveGhost(x, y);
        haptic('select');
      }
      return;
    }
    if (this.mode.kind === 'attack_move') {
      const p = this.groundAt(x, y);
      const ids = this.myUnitIds();
      if (p && ids.length) {
        this.send({ type: 'attack_move', unitIds: ids, x: p.x, y: p.y });
        audio.radio('attack');
        this.overTheTop(ids);
      }
      this.cancelMode();
      return;
    }
    if (this.mode.kind === 'attack_road') {
      this.attackRoadAt(x, y);
      this.cancelMode();
      return;
    }
    if (this.mode.kind === 'sabotage') {
      this.sabotageAt(x, y);
      this.cancelMode();
      return;
    }
    if (this.mode.kind === 'demolish') {
      this.demolishAt(x, y);
      return;
    }
    if (this.mode.kind === 'air_target') {
      this.airTargetAt(x, y);
      return;
    }
    if (this.mode.kind === 'lay_mine') {
      this.layMineAt(x, y);
      this.cancelMode();
      return;
    }
    if (this.mode.kind === 'road') {
      // cada toque marca ou desmarca uma célula; "Construir" pavimenta
      this.roadTap(this.cellAtScreen(x, y));
      return;
    }
    if (this.mode.kind === 'zone') {
      // toque pinta uma célula; arrastar (um dedo) pinta um retângulo
      const c = this.cellAtScreen(x, y);
      this.zoneDown(c);
      this.zoneUp();
      return;
    }
    if (this.touchTool === 'order') {
      if (this.orderAt(x, y)) haptic('order');
      this.setTouchTool('select');
      return;
    }
    this.tapOrdered = this.quickOrder(x, y);
    if (this.tapOrdered) {
      haptic('order');
      return;
    }
    this.clickSelect(x, y, this.touchAdditive, double);
    if (this.selection.size || this.citizens.selected.size) haptic('select');
  }

  /**
   * Ordem no toque curto (28/12): com tropas selecionadas, tocar no chão as move e tocar num inimigo ataca, sem esperar o toque longo
   * (que continua valendo). Tocar no que é do jogador segue selecionando, e num rival sem guerra segue mostrando a ficha dele.
   */
  private quickOrder(x: number, y: number): boolean {
    if (this.touchAdditive || !useSettingsStore.getState().tapOrders || !this.myUnitIds().length) return false;
    const p = this.groundAt(x, y);
    if (!p || this.onSpring(p)) return false;
    const hit = this.pickEntity(p) ?? this.pickNear(p, true) ?? this.pickNear(p, false);
    if (hit !== null) {
      const owner = this.ownerOf(hit);
      if (owner === this.mySlot) return false;
      if (owner !== null && this.battleOp === null && withoutWar(useNationalStore.getState().diplomacy, this.mySlot, owner)) return false;
    }
    return this.orderAt(x, y);
  }

  /** Retângulo da planta na tela (centro e meio tamanho, px), ou null. */
  private ghostRect(): { x: number; y: number; r: number } | null {
    if (this.mode.kind !== 'place' || !this.ghost) return null;
    const c = this.ghost.group.position;
    const v = this.view();
    const half = (sizeIn(this.mode.buildingType, this.isEpoch) * this.map.cellSize) / 2;
    const perPx = (2 * this.cameraCtl.distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / v.h;
    const at = this.ghostV.copy(c).project(this.camera);
    return { x: v.x + ((at.x + 1) / 2) * v.w, y: v.y + ((1 - at.y) / 2) * v.h, r: half / perPx };
  }
  private readonly ghostV = new THREE.Vector3();

  private onGhost(x: number, y: number, slack: number): boolean {
    const g = this.ghostRect();
    return !!g && Math.max(Math.abs(x - g.x), Math.abs(y - g.y)) <= Math.max(26, g.r + slack);
  }

  /** Leva a planta para debaixo de um ponto da tela; `true` se mudou de célula. */
  private moveGhost(x: number, y: number): boolean {
    const was = this.ghostCell;
    this.ghostAt = { x, y };
    this.ghostPin = null;
    this.updateGhost();
    return !was || was.cx !== this.ghostCell?.cx || was.cy !== this.ghostCell.cy;
  }

  /** O dedo começou a arrastar em cima da planta: ela vai com ele (em qualquer outro lugar, o arrasto move o mapa). */
  private grabGhost(x: number, y: number): boolean {
    const g = this.ghostRect();
    if (!g || !this.onGhost(x, y, 18)) return false;
    this.carry = { dx: g.x - x, dy: g.y - y, x, y };
    return true;
  }

  private carryGhost(x: number, y: number, done: boolean): void {
    const c = this.carry;
    if (!c) return;
    c.x = x;
    c.y = y;
    if (this.moveGhost(x + c.dx, y + c.dy)) haptic('step');
    if (done) this.carry = null;
  }

  /** Planta levada até a beira da tela: o mapa anda para lá, no ritmo do quanto o dedo entrou na faixa. */
  private carryEdge(dt: number): void {
    const c = this.carry;
    if (!c) return;
    const v = this.view();
    const push = (at: number, size: number) => Math.min(1, Math.max(0, 1 - at / EDGE_PX)) - Math.min(1, Math.max(0, 1 - (size - at) / EDGE_PX));
    const px = push(c.x - v.x, v.w);
    const py = push(c.y - v.y, v.h);
    if (!px && !py) return;
    const step = (EDGE_SPEED * dt * 2) / v.h;
    this.cameraCtl.drag(0, 0, (px * step * v.h) / v.w, -py * step);
    this.cameraCtl.apply();
    this.camera.updateMatrixWorld();
    if (this.moveGhost(c.x + c.dx, c.y + c.dy)) haptic('step');
  }

  /** Anel que se fecha em volta do dedo parado: mostra que o toque longo está vindo e quando ele vale. */
  private holdRing: HTMLDivElement | null = null;

  private showHold(on: boolean, x: number, y: number): void {
    let el = this.holdRing;
    if (!on) {
      if (el) el.style.display = 'none';
      return;
    }
    if (this.mode.kind !== 'normal' || this.touchTool !== 'select') return;
    if (!el) {
      el = this.holdRing = document.createElement('div');
      el.className = 'hold-ring';
      this.container.appendChild(el);
      this.cleanup.push(() => el!.remove());
    }
    // latão: vai dar uma ordem; verde: vai marcar uma área
    el.classList.toggle('is-order', this.myUnitIds().length > 0 || this.citizens.selected.size > 0);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.display = 'block';
  }

  private onTouchLongPress(x: number, y: number): boolean {
    if (this.mode.kind !== 'normal') return false;
    if (this.withFinger(() => this.orderAt(x, y))) {
      haptic('order');
      return false;
    }
    // nada a ordenar: segurar e arrastar marca uma área, sem abrir o menu
    haptic('select');
    return true;
  }

  private onTouchBox(x0: number, y0: number, x1: number, y1: number, done: boolean): void {
    if (this.mode.kind === 'zone') {
      const a = this.cellAtScreen(x0, y0);
      const c = this.cellAtScreen(x1, y1);
      if (!this.zoneStroke) this.zoneDown(a);
      this.zoneMove(c);
      if (done) this.zoneUp();
      return;
    }
    if (this.mode.kind === 'road') {
      const cells = this.roadStroke?.cells.length ?? 0;
      if (!this.roadStroke) this.roadDown(this.cellAtScreen(x0, y0));
      this.roadMove(this.cellAtScreen(x1, y1));
      if (this.roadStroke && this.roadStroke.cells.length !== cells) haptic('step');
      if (done) this.roadUp();
      return;
    }
    const b = this.selectionBox;
    if (done) {
      b.style.display = 'none';
      this.boxSelect(x0, y0, x1, y1, this.touchAdditive);
      this.setTouchTool('select');
      return;
    }
    b.style.display = 'block';
    b.style.left = `${Math.min(x0, x1)}px`;
    b.style.top = `${Math.min(y0, y1)}px`;
    b.style.width = `${Math.abs(x1 - x0)}px`;
    b.style.height = `${Math.abs(y1 - y0)}px`;
  }

  /**
   * Navio de transporte (03/11): botão direito no próprio navio com tropas de terra selecionadas = embarcar; com
   * navios carregados selecionados, botão direito na terra = desembarcar na costa mais perto (o resto da seleção anda).
   */

  /**
   * Placas das tropas (2.5.5): a tropa sob o cursor e, com até 3 tropas selecionadas, cada uma delas (infantaria,
   * veículos e navios; no máximo 4 placas). A barra fina das tropas nunca aparece (2.5.6, pedido do responsável): segue
   * animando escondida e dá à placa o preenchimento, o rastro e o pulso. Some na visão aproximada e na primeira pessoa.
   */
  private updatePlates(dt: number, now: number): void {
    const war = this.isEpoch ? (this.war39 ? 2 : 1) : 0;
    healthBarEra.value = war;
    if (war !== this.plateWar) {
      this.plateWar = war;
      for (const p of this.plates.splice(0)) {
        this.scene.remove(p.mesh);
        p.dispose();
      }
      // na virada de era as placas da outra guerra ficam prontas atrás do filme, não na primeira seleção
      this.warmPlates();
      for (const p of this.plates) void this.precompile(p.mesh);
    }
    // a foto do jornal da partida sai sem placa nenhuma, nem a que ainda estava sumindo
    const photo = this.photoAt > 0;
    if (photo) for (const p of this.plates) p.alpha = 0;
    const off = photo || this.cameraCtl.closeUp || this.fpv.active || this.battleOp !== null;
    if (now - this.hoverAt > 90) {
      this.hoverAt = now;
      this.hoverUnit = null;
      if (!off && this.mouse && this.pointer.inside && !this.drag?.active && this.mode.kind === 'normal') {
        const g = this.groundAt(this.pointer.x, this.pointer.y);
        const id = g ? this.pickEntity(g) : null;
        if (id !== null && this.units.has(id)) this.hoverUnit = id;
      }
    }
    const want: number[] = [];
    const land = (id: number) => {
      const u = this.units.get(id);
      return !!u && u.snap.hp > 0;
    };
    if (!off) {
      if (this.hoverUnit !== null && land(this.hoverUnit)) want.push(this.hoverUnit);
      if (this.selection.size <= 3) for (const id of this.selection) if (want.length < 4 && !want.includes(id) && land(id)) want.push(id);
    }
    const plates = this.plates;
    for (const p of plates) p.wanted = p.id !== null && want.includes(p.id);
    for (const id of want) {
      if (plates.some((p) => p.id === id)) continue;
      // placa livre (ou a que mais já sumiu); a tela pequena ganha placa menor
      const skin = war ? epochPlate(war, UNITS[this.units.get(id)!.snap.type].armor === 'vehicle') : CONSOLE_SKIN;
      const same = plates.filter((q) => q.skin === skin);
      let p = same.find((q) => !q.wanted && q.alpha === 0);
      if (!p && same.length < 4) {
        const el = this.renderer.domElement;
        p = new UnitPlate(plateWidth(el.clientWidth, el.clientHeight), Math.min(2.5, window.devicePixelRatio || 1), skin);
        plates.push(p);
        this.scene.add(p.mesh);
      }
      if (!p) p = same.filter((q) => !q.wanted).sort((a, b) => a.alpha - b.alpha)[0];
      if (!p) break;
      const t = this.units.get(id)!;
      p.id = id;
      p.wanted = true;
      p.alpha = 0;
      p.bar = t.visual.hp;
      p.anchor = t.visual.hp.group;
    }
    const w = this.renderer.domElement.clientWidth || 1;
    const h = this.renderer.domElement.clientHeight || 1;
    for (const p of plates) {
      const t = p.id !== null ? this.units.get(p.id) : undefined;
      // a tropa que morreu ou saiu da visão: a placa some no lugar onde estava
      if (!t) p.wanted = false;
      const snap = t?.snap;
      p.update(
        dt,
        snap
          ? {
              name: this.plateName(snap),
              hp: snap.hp,
              maxHp: snap.maxHp,
              color: factionColor(snap.owner),
              icon: this.plateIcon(snap.type),
            }
          : null,
        w,
        h,
      );
      if (p.alpha === 0 && !p.wanted) {
        p.id = null;
        p.bar = null;
        p.anchor = null;
      }
    }
  }

  /** Tropa com história leva o próprio nome na placa. */
  private plateName(snap: UnitSnapshot): string {
    const l = legendOf(snap.id);
    return l ? legendName(l, useLangStore.getState().lang) : tr(unitName(snap.type));
  }

  /** Ícone da placa: renderizado uma vez por tipo (um por quadro, para não pesar). */
  private plateIcon(type: UnitType): HTMLCanvasElement | null {
    if (this.plateIconFailed.has(type)) return null;
    try {
      return unitIcon(this.renderer, type, this.mySlot);
    } catch (err) {
      this.plateIconFailed.add(type);
      console.warn('Ícone da placa indisponível', type, err);
      return null;
    }
  }
  private readonly plateIconFailed = new Set<UnitType>();

  private navalOrder(ids: number[], hit: number | null, p: THREE.Vector2): boolean {
    const naval = (id: number) => {
      const t = this.units.get(id)?.snap.type;
      return !!t && !!UNITS[t].naval;
    };
    const land = ids.filter((id) => !naval(id));
    if (hit !== null && this.ownerOf(hit) === this.mySlot && naval(hit) && land.length) {
      this.send({ type: 'embark', unitIds: land, shipId: hit });
      this.flashTarget(hit);
      return true;
    }
    const loaded = ids.filter((id) => naval(id) && (this.units.get(id)?.snap.cargo?.length ?? 0) > 0);
    const cs = this.map.cellSize;
    const cx = Math.floor(p.x / cs);
    const cy = Math.floor(p.y / cs);
    const onLand = cx >= 0 && cy >= 0 && cx < this.map.width && cy < this.map.height && this.map.terrain[cy * this.map.width + cx] !== T.Water;
    if (!loaded.length || !onLand) return false;
    for (const shipId of loaded) this.send({ type: 'unload', shipId, x: p.x, y: p.y });
    const rest = ids.filter((id) => !loaded.includes(id));
    if (rest.length) this.send({ type: 'move', unitIds: rest, x: p.x, y: p.y });
    this.effects.flash(new THREE.Vector3(p.x, 0.1, p.y), 0.45, '#7fc8ff', 0.4);
    return true;
  }

  /** Ordem contextual no ponto da tela (botão direito ou toque longo). Retorna se algo foi ordenado. */
  private orderAt(clientX: number, clientY: number): boolean {
    const p = this.groundAt(clientX, clientY);
    if (!p) return false;
    const ids = this.myUnitIds();
    if (ids.length > 0) {
      const hit = this.pickEntity(p) ?? this.pickNear(p, false);
      if (this.navalOrder(ids, hit, p)) return true;
      if (hit && this.ownerOf(hit) !== this.mySlot) {
        this.send({ type: 'attack', unitIds: ids, targetId: hit });
        this.flashTarget(hit);
        audio.radio('attack');
      } else {
        this.send({ type: 'move', unitIds: ids, x: p.x, y: p.y });
        this.effects.flash(new THREE.Vector3(p.x, 0.1, p.y), 0.35, '#8fe0a4', 0.35);
        audio.radio('move');
      }
      return true;
    }
    if (this.citizens.selected.size) return this.orderCitizens(p);
    const b = this.selectedOwnBuilding();
    if (b && b.snap.progress >= 1 && (b.snap.type === 'barracks' || b.snap.type === 'factory')) {
      this.send({ type: 'set_rally', buildingId: b.snap.id, x: p.x, y: p.y });
      this.effects.flash(new THREE.Vector3(p.x, 0.1, p.y), 0.35, '#e8dfc4', 0.35);
      return true;
    }
    return false;
  }

  /**
   * Ordem aos cidadãos selecionados: num edifício próprio que emprega gente, vão trabalhar lá (a
   * simulação confirma e eles caminham até o prédio e entram); no chão, caminham até o ponto.
   */
  private orderCitizens(p: THREE.Vector2): boolean {
    const warn = (text: string) => useHudStore.getState().pushEvent({ tick: this.snapshot?.tick ?? 0, text, tone: 'warn' });
    const hit = this.pickEntity(p);
    const b = hit !== null ? this.buildings.get(hit) : undefined;
    if (b && b.snap.owner === this.mySlot && b.snap.progress >= 1 && b.snap.hp < b.snap.maxHp) {
      // reparo (05/12): até 4 civis por edifício; os outros selecionados ficam onde estão
      const room = REPAIR.max - (b.snap.repairTarget ?? 0);
      const label = buildingName(b.snap.type);
      if (room <= 0) {
        warn(`${label}: já há ${REPAIR.max} cidadãos no reparo`);
        return true;
      }
      const { sent, left } = this.citizens.orderRepair(b.snap.id, room);
      if (!sent) {
        warn('Quem está construindo uma obra não sai dela para reparar');
        return true;
      }
      this.send({ type: 'repair', buildingId: b.snap.id, count: sent });
      if (left) warn(`Até ${REPAIR.max} cidadãos reparam um edifício: ${left} ficaram de fora`);
      const c = this.positionOf(b.snap.id);
      if (c) this.effects.flash(new THREE.Vector3(c.x, 0.2, c.y), 0.9, '#e8dfc4', 0.45);
      return true;
    }
    if (b && b.snap.owner === this.mySlot) {
      const need = buildingEffects(b.snap.type, b.snap.level, b.snap.spec).workers;
      if (b.snap.progress < 1) warn('O edifício ainda está em obra');
      else if (need === 0) warn(`${buildingName(b.snap.type)} não emprega trabalhadores`);
      else if ((b.snap.workers ?? 0) >= need) warn(`${buildingName(b.snap.type)}: sem vagas (${need} de ${need} trabalhadores)`);
      else {
        const sources = this.citizens.orderWork(b.snap.id);
        if (!sources.length) return true;
        this.send({ type: 'assign_workers', buildingId: b.snap.id, sources });
        const c = this.positionOf(b.snap.id);
        if (c) this.effects.flash(new THREE.Vector3(c.x, 0.2, c.y), 0.9, '#8fe0a4', 0.45);
      }
      return true;
    }
    if (this.citizens.orderMove(p)) this.effects.flash(new THREE.Vector3(p.x, 0.1, p.y), 0.35, '#8fe0a4', 0.35);
    else warn('Quem já está indo trabalhar segue para o posto: mande-o a outro edifício com vagas');
    return true;
  }

  /** Ordem recebida: o anel das tropas pulsa no quadro do clique, sem esperar o servidor (elas só andam quando ele confirma). */
  private ackOrder(ids: readonly number[]): void {
    for (const id of ids) this.units.get(id)?.visual.ackOrder();
  }

  private flashTarget(id: number): void {
    const p = this.positionOf(id);
    if (p) this.effects.flash(new THREE.Vector3(p.x, 0.2, p.y), 0.8, '#ff6a5a', 0.4);
  }

  private ownerOf(id: number): number | null {
    return this.units.get(id)?.snap.owner ?? this.buildings.get(id)?.snap.owner ?? null;
  }

  private clickSelect(x: number, y: number, additive: boolean, double: boolean): void {
    const p = this.groundAt(x, y);
    let hit = p ? this.pickEntity(p) : null;
    if (!additive) this.clearSelection();
    // cidadão (fora dos edifícios): escolhido antes do edifício ao lado de onde ele está
    // no toque, uma tropa ao lado do dedo vale mais que um cidadão também ao lado (só ganha o que está bem embaixo dele)
    const beside = hit === null && p ? this.pickNear(p, true) : null;
    const citizen = hit === null || !this.units.has(hit) ? this.pickCitizen(x, y, beside === null ? undefined : 11) : null;
    if (citizen !== null) {
      this.selection.clear();
      const sel = this.citizens.selected;
      if (double) for (const c of this.citizens.visible()) if (this.isOnScreen(new THREE.Vector2(c.x, c.y))) sel.add(c.id);
      if (additive && sel.has(citizen) && !double) sel.delete(citizen);
      else sel.add(citizen);
      return;
    }
    hit ??= beside;
    if (hit === null) {
      if (!additive && this.onSpring(p)) this.openSpring();
      return;
    }
    this.citizens.selected.clear();
    const u = this.units.get(hit);
    if (double && u && u.snap.owner === this.mySlot) {
      // duplo clique: todas as unidades do mesmo tipo visíveis
      for (const t of this.units.values()) {
        if (t.snap.owner === this.mySlot && t.snap.type === u.snap.type && this.isOnScreen(t.visual.renderPos)) this.selection.add(t.snap.id);
      }
      return;
    }
    if (additive && this.selection.has(hit)) this.selection.delete(hit);
    else {
      // não mistura entidades inimigas/edifícios numa seleção de unidades
      if (additive && (this.ownerOf(hit) !== this.mySlot || !u)) this.clearSelection();
      this.selection.add(hit);
    }
  }

  private boxSelect(x0: number, y0: number, x1: number, y1: number, additive: boolean): void {
    const r = this.renderer.domElement.getBoundingClientRect();
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    if (!additive) this.clearSelection();
    const v = new THREE.Vector3();
    for (const t of this.units.values()) {
      if (t.snap.owner !== this.mySlot) continue;
      v.set(t.visual.drawnXY.x, 0.5, t.visual.drawnXY.y).project(this.camera);
      const sx = r.left + ((v.x + 1) / 2) * r.width;
      const sy = r.top + ((1 - v.y) / 2) * r.height;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) this.selection.add(t.snap.id);
    }
    // remove edifícios de uma seleção por arrasto com unidades
    if ([...this.selection].some((id) => this.units.has(id))) for (const id of [...this.selection]) if (!this.units.has(id)) this.selection.delete(id);
    // sem tropas no retângulo: seleciona os cidadãos à vista
    if (![...this.selection].some((id) => this.units.has(id))) {
      for (const c of this.citizens.visible()) {
        v.set(c.x, 0.5, c.y).project(this.camera);
        const sx = r.left + ((v.x + 1) / 2) * r.width;
        const sy = r.top + ((1 - v.y) / 2) * r.height;
        if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) this.citizens.selected.add(c.id);
      }
      if (this.citizens.selected.size) this.selection.clear();
    } else this.citizens.selected.clear();
  }

  private isOnScreen(p: THREE.Vector2): boolean {
    const v = new THREE.Vector3(p.x, 0, p.y).project(this.camera);
    return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1;
  }

  /** Cidadão à vista mais próximo do ponto da tela (pelo corpo, não pelo chão: ele é pequeno). */
  private pickCitizen(clientX: number, clientY: number, max = useHudStore.getState().touchUi ? 26 : 16): number | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector3();
    let best: number | null = null;
    let bd = max;
    for (const c of this.citizens.visible()) {
      v.set(c.x, this.groundHeight(c.x, c.y) + 0.45, c.y).project(this.camera);
      if (v.z > 1) continue;
      const d = Math.hypot(r.left + ((v.x + 1) / 2) * r.width - clientX, r.top + ((1 - v.y) / 2) * r.height - clientY);
      if (d < bd) {
        bd = d;
        best = c.id;
      }
    }
    return best;
  }

  /** Toque que caiu ao lado: a tropa mais próxima dentro da folga do dedo (`own`: qualquer uma; senão, só as dos outros). */
  private pickNear(p: THREE.Vector2, own: boolean): number | null {
    let best: number | null = null;
    let bestD = this.finger;
    if (!bestD) return null;
    for (const t of this.units.values()) {
      if (!own && t.snap.owner === this.mySlot) continue;
      const d = t.visual.drawnXY.distanceTo(p) - UNITS[t.snap.type].radius;
      if (d < bestD) {
        bestD = d;
        best = t.snap.id;
      }
    }
    return best;
  }

  /** Unidade mais próxima do ponto (com tolerância) ou edifício que o contém. */
  private pickEntity(p: THREE.Vector2): number | null {
    let best: number | null = null;
    let bestD = Infinity;
    for (const t of this.units.values()) {
      const d = t.visual.drawnXY.distanceTo(p) - UNITS[t.snap.type].radius;
      if (d < 0.9 && d < bestD) {
        bestD = d;
        best = t.snap.id;
      }
    }
    if (best !== null) return best;
    const cs = this.map.cellSize;
    for (const t of this.buildings.values()) {
      const s = sizeOf(t.snap);
      if (p.x >= t.snap.cx * cs && p.x <= (t.snap.cx + s) * cs && p.y >= t.snap.cy * cs && p.y <= (t.snap.cy + s) * cs) return t.snap.id;
    }
    return null;
  }

  private groundAt(clientX: number, clientY: number): THREE.Vector2 | null {
    const r = this.view();
    return this.ndcToGround(r.nx(clientX), r.ny(clientY));
  }

  private viewSentAt = 0;
  private viewSent: [number, number, number, number] | null | undefined = undefined;
  private viewSentFullAt = 0;

  /**
   * Envio por área da câmera (21/11): conta ao servidor o retângulo do chão que aparece na tela, no máximo 4 vezes por
   * segundo e só quando muda. Fora dele (com folga), as tropas são atualizadas com menos frequência. Com o horizonte à
   * vista (câmera muito inclinada) manda null: tudo em dia. Só no teatro principal (a batalha local tem o próprio envio).
   */
  private reportView(now: number): void {
    if (this.battleOp !== null || now - this.viewSentAt < 250) return;
    this.viewSentAt = now;
    const pts = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y]) => this.ndcToGround(x!, y!));
    let rect: [number, number, number, number] | null = null;
    if (pts.every((p) => p !== null)) {
      const xs = pts.map((p) => p!.x);
      const ys = pts.map((p) => p!.y);
      rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((v) => Math.round(v * 10) / 10) as [number, number, number, number];
      // câmera ainda montando (logo depois de recarregar): sem área, em vez de um retângulo vazio
      if (rect[2] <= rect[0] || rect[3] <= rect[1]) rect = null;
    }
    const prev = this.viewSent;
    const cs = this.map.cellSize;
    const same = prev === rect || (prev && rect && prev.every((v, i) => Math.abs(v - rect![i]!) < cs * 0.5));
    // repete a cada 5 s mesmo parada: uma conexão nova (reconexão) começa sem a área
    if (same && now - this.viewSentFullAt < 5000) return;
    if (this.client.send({ t: 'view', rect })) {
      this.viewSent = rect;
      this.viewSentFullAt = now;
    }
  }

  private ndcToGround(x: number, y: number): THREE.Vector2 | null {
    this.raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    return new THREE.Vector2(hit.x, hit.z);
  }

  // ------------------------------------------------------------ construção

  private updateGhost(): void {
    if (this.mode.kind !== 'place' || !this.ghost || !this.snapshot) return;
    const p = this.ghostPin ?? this.groundAt(this.ghostAt.x, this.ghostAt.y);
    if (!p) return;
    if (!this.mouse) this.ghostPin = p;
    const type = this.mode.buildingType;
    const cs = this.map.cellSize;
    const cursor = { cx: Math.floor(p.x / cs), cy: Math.floor(p.y / cs) };
    const cell = anchorForCursor(type, cursor, this.map.resourceNodes, this.map.gemNodes, this.isEpoch, this.map.seaNodes);
    this.ghostCell = cell;
    const size = sizeIn(type, this.isEpoch);
    this.ghost.group.position.set((cell.cx + size / 2) * cs, 0, (cell.cy + size / 2) * cs);
    const reason = this.localPlacementError(type, cell);
    if (FACES_ROAD.has(type)) this.ghost.setFacing(this.facingFor(cell.cx, cell.cy, size, this.snapshot.buildings));
    this.ghost.setValid(!reason);
    const yieldPreview = this.previewYield(type, cell);
    // rede elétrica: a construção nesta posição alcança a malha?
    let power: 'on' | 'off' | undefined;
    if (this.powerMask && (POWER_USE[type] || POWER_GEN[type])) {
      let on = false;
      for (let y = cell.cy; y < cell.cy + size && !on; y++) for (let x = cell.cx; x < cell.cx + size && !on; x++) if (this.powerMask[y * this.map.width + x]) on = true;
      power = on ? 'on' : 'off';
    }
    if (this.mode.valid !== !reason || this.mode.reason !== reason || this.mode.yield?.cells !== yieldPreview?.cells || this.mode.power !== power)
      this.setMode({ kind: 'place', buildingType: type, valid: !reason, reason, yield: yieldPreview, ...(power ? { power } : {}) });
  }

  /** Células energizadas (a até `POWER.reach` da malha própria), durante o posicionamento. */
  private powerMask: Uint8Array | null = null;
  private powerArea: THREE.Mesh | null = null;

  /**
   * Rede elétrica ao posicionar uma construção que usa ou gera luz: pinta de verde, rente ao chão, as células que a
   * fiação alcança (malha = estradas no próprio território, QG e usinas próprios, mais `POWER.reach` em volta).
   */
  private showPowerArea(type: BuildingType | null): void {
    if (this.powerArea) {
      this.powerArea.geometry.dispose();
      (this.powerArea.material as THREE.Material).dispose();
      this.powerArea.removeFromParent();
      this.powerArea = null;
    }
    this.powerMask = null;
    const me = this.snapshot?.players.find((p) => p.slot === this.mySlot);
    if (!type || !me?.power || !(POWER_USE[type] || POWER_GEN[type])) return;
    const W = this.map.width;
    const H = this.map.height;
    const mesh = new Uint8Array(W * H);
    for (const i of this.roadCells) if (this.territory[i] === this.mySlot) mesh[i] = 1;
    for (const t of this.buildings.values()) {
      const b = t.snap;
      if (b.owner !== this.mySlot || b.progress < 1 || !isPowerHub(b)) continue;
      const n = sizeOf(b);
      for (let y = b.cy; y < b.cy + n; y++) for (let x = b.cx; x < b.cx + n; x++) if (x >= 0 && y >= 0 && x < W && y < H) mesh[y * W + x] = 1;
    }
    const R = POWER.reach;
    const mask = new Uint8Array(W * H);
    for (let i = 0; i < mesh.length; i++) {
      if (!mesh[i]) continue;
      const cx = i % W;
      const cy = (i - cx) / W;
      for (let y = Math.max(0, cy - R); y <= Math.min(H - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(W - 1, cx + R); x++) mask[y * W + x] = 1;
    }
    this.powerMask = mask;
    const cs = this.map.cellSize;
    const pos: number[] = [];
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      const x0 = (i % W) * cs;
      const z0 = Math.floor(i / W) * cs;
      const y = this.groundHeight(x0 + cs / 2, z0 + cs / 2) + 0.07;
      pos.push(x0, y, z0, x0, y, z0 + cs, x0 + cs, y, z0, x0 + cs, y, z0, x0, y, z0 + cs, x0 + cs, y, z0 + cs);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.powerArea = new THREE.Mesh(geo, powerAreaMaterial());
    this.powerArea.renderOrder = 3;
    this.scene.add(this.powerArea);
  }

  private localPlacementError(type: BuildingType, cell: Cell, resources?: Stockpile): string | null {
    const s = this.snapshot!;
    const me = s.players.find((p) => p.slot === this.mySlot);
    return placementError(
      {
        width: this.map.width,
        height: this.map.height,
        cellSize: this.map.cellSize,
        terrain: this.map.terrain,
        resourceNodes: this.map.resourceNodes,
        gemNodes: this.map.gemNodes,
        ...(this.map.seaNodes ? { seaNodes: this.map.seaNodes } : {}),
        // plataforma fora das próprias águas: com um navio próprio por perto (a guerra o servidor confere)
        ...(BUILDINGS[type].offshore && this.shipNearCell(cell) ? { offshoreOk: () => true } : {}),
        buildings: this.placementBuildings(),
        units: [...this.units.values()].map((t) => ({ type: t.snap.type, pos: { x: t.visual.renderPos.x, y: t.visual.renderPos.y } })),
        resources: resources ?? me?.resources ?? emptyStockpile(),
        territory: this.territory,
        // obstáculos perto de um engenheiro próprio: fora do território (a guerra o servidor confere)
        ...(BUILDINGS[type].engineerOutside && this.engineerNearCell(cell) ? { outsideOk: () => true } : {}),
        // colônia: prefeitura em terra neutra com tropa própria por perto (o servidor confere de novo)
        ...(type === 'city_hall' && this.colonistNearCell(cell) ? { colonyOk: true } : {}),
        deposits: this.deposits,
        builtRoads: this.roadCells,
        cityName: (seat) => s.buildings.find((b) => b.type === seat.type && b.cx === seat.cell.cx && b.cy === seat.cell.cy)?.city ?? null,
        lots: this.lotCells,
        ...(this.map.spring ? { spring: this.map.spring } : {}),
        ...(this.isEpoch ? { epoch: this.war39 ? 2 : 1 } : {}),
      },
      this.mySlot,
      type,
      cell,
    );
  }

  private colonistNearCell(cell: Cell): boolean {
    const half = BUILDINGS.city_hall.size / 2;
    const x = (cell.cx + half) * this.map.cellSize;
    const z = (cell.cy + half) * this.map.cellSize;
    const reach = CITY.colonyRangeCells * this.map.cellSize;
    return [...this.units.values()].some((u) => u.snap.owner === this.mySlot && Math.hypot(u.curr.x - x, u.curr.y - z) <= reach);
  }

  private shipNearCell(cell: Cell): boolean {
    const x = (cell.cx + 1) * this.map.cellSize;
    const z = (cell.cy + 1) * this.map.cellSize;
    const reach = OFFSHORE.rangeCells * this.map.cellSize;
    return [...this.units.values()].some((u) => u.snap.owner === this.mySlot && !!UNITS[u.snap.type].naval && Math.hypot(u.curr.x - x, u.curr.y - z) <= reach);
  }

  /** Há uma construção conhecida sobre este campo de petróleo do mar? */
  private readonly seaTaken = (cell: Cell): boolean => {
    for (const t of this.buildings.values()) if (t.snap.type === 'oil_platform' && t.snap.cx === cell.cx && t.snap.cy === cell.cy) return true;
    return false;
  };

  private engineerNearCell(cell: Cell): boolean {
    const x = (cell.cx + 0.5) * this.map.cellSize;
    const z = (cell.cy + 0.5) * this.map.cellSize;
    const reach = ROAD.engineerRange * this.map.cellSize;
    return [...this.units.values()].some((u) => u.snap.owner === this.mySlot && u.snap.type === 'engineer' && Math.hypot(u.curr.x - x, u.curr.y - z) <= reach);
  }

  /**
   * Edifícios conhecidos com o depósito que exploram (deduzido das células reivindicadas, para os
   * próprios). A validação final é do servidor, que conhece também o que está na névoa.
   */
  private placementBuildings() {
    return (this.snapshot?.buildings ?? []).map((b) => {
      const first = b.claims?.[0];
      const depositId = first !== undefined ? this.deposits.cellDeposit[first]! : -1;
      return { type: b.type, owner: b.owner, cell: { cx: b.cx, cy: b.cy }, size: b.size, progress: b.progress, hp: b.hp, claims: b.claims, depositId: depositId >= 0 ? depositId : null };
    });
  }

  /** Prévia de rendimento de um edifício de coleta (células livres ao alcance → renda/s com todos os trabalhadores). */
  private previewYield(type: BuildingType, cell: Cell): { cells: number; rate: number } | null {
    const g = BUILDINGS[type].gather;
    if (!g || !this.snapshot) {
      this.showClaims(type, cell, []);
      return null;
    }
    if (g.terrain === null) return { cells: 1, rate: gatherRate(type, 1) };
    const list = this.placementBuildings();
    const mine = (i: number) => this.territory[i] === this.mySlot;
    const choice = chooseClaims(this.map, this.deposits, type, cell, claimedBy(list, type), sitesByDeposit(list), mine);
    // sem escolha válida, mostra em vermelho as poucas células que haveria ao alcance
    this.showClaims(type, cell, choice.claims.length ? choice.claims : claimableCells(this.map, type, cell, claimedBy(list, type), mine).slice(0, g.maxCells), !choice.claims.length);
    const cells = choice.claims.length;
    return { cells, rate: gatherRate(type, cells) };
  }

  /** Pinta no chão as células da lavoura, mata ou pedreira que o edifício vai explorar nesta posição. */
  private showClaims(type: BuildingType, cell: Cell, claims: readonly number[], bad = false): void {
    const key = `${type}:${cell.cx},${cell.cy}:${claims.length}:${bad ? 1 : 0}`;
    if (key === this.claimKey) return;
    this.claimKey = key;
    const w = this.map.width;
    this.claimPreview.set(claims.map((i) => ({ cx: i % w, cy: Math.floor(i / w), state: bad ? 'bad' : 'ok' })));
  }

  setWorkers(buildingId: number, count: number): void {
    this.send({ type: 'set_workers', buildingId, count });
  }

  // ------------------------------------------------------------ melhorias (Fase 4)

  /** Estado do jogador para avaliar melhorias no painel (o servidor revalida com o mesmo cálculo). */
  upgradeWorld(): UpgradeWorld {
    const me = this.snapshot?.players.find((p) => p.slot === this.mySlot);
    const nation = useNationalStore.getState().nations.find((n) => n.slot === this.mySlot);
    const own = [...this.buildings.values()].filter((t) => t.snap.owner === this.mySlot && !t.snap.remembered);
    return {
      resources: me?.resources ?? emptyStockpile(),
      hqLevel: own.find((t) => t.snap.type === 'hq')?.snap.level ?? 0,
      bestLevel: (type) => own.reduce((best, t) => (t.snap.type === type && t.snap.progress >= 1 ? Math.max(best, t.snap.level) : best), 0),
      techs: effectiveTechs(nation ? nation.research.done : null),
      infrastructureIndex: nation ? nation.infrastructureIndex : null,
      stability: effectiveStability(nation ? nation.stability : null),
      fundsUsd: effectiveFund(nation ? nation.works.fundUsd : null),
      constructionTimeMul: nation ? combineEffects(nation.research.done).constructionTimeMul : 1,
      maxLevelByEra: ERAS[effectiveEra(me) as Era].maxUpgradeLevel,
      ...(this.isEpoch ? { epoch: this.war39 ? 2 : 1 } : {}),
      ...(this.snapshot?.sandbox ? { sandbox: { instant: this.snapshot.sandbox.instant } } : {}),
    };
  }

  upgradePlan(id: number, spec: SpecId | null = null): UpgradePlan | null {
    const t = this.buildings.get(id);
    if (!t || t.snap.owner !== this.mySlot) return null;
    const s = t.snap;
    return planUpgrade({ type: s.type, level: s.level, spec: s.spec, progress: s.progress, upgrading: !!s.upgrade }, this.upgradeWorld(), spec);
  }

  upgrade(id: number, spec: SpecId | null = null): void {
    this.send(spec ? { type: 'upgrade', buildingId: id, spec } : { type: 'upgrade', buildingId: id });
  }

  cancelUpgrade(id: number): void {
    this.send({ type: 'cancel_upgrade', buildingId: id });
  }

  trainRecruit(): void {
    const b = this.selectedOwnBuilding();
    if (b && b.snap.type === 'barracks') this.send({ type: 'produce', buildingId: b.snap.id, unitType: 'recruit' });
  }

  trainCitizen(): void {
    const b = this.selectedOwnBuilding();
    if (b && (b.snap.type === 'hq' || b.snap.type === 'city_hall')) this.send({ type: 'produce', buildingId: b.snap.id, unitType: 'citizen' });
  }

  /** Casa, fazenda e escola têm modelo próprio do lugar: adianta o dela enquanto a ordem vai e volta do servidor (27/12). */
  private expectBuilding(type: BuildingType, cell: { cx: number; cy: number }): void {
    if (!isArchType(type)) return;
    const mine = [...this.buildings.values()].filter((t) => t.snap.owner === this.mySlot && t.snap.type === type).at(-1);
    const war = this.isEpoch ? (epochArmyOf(this.mySlot)?.war ?? 1) : (this.modelEras.get(this.mySlot) ?? 1);
    const tradition = this.localStyle(this.mySlot);
    // o prédio nasce no estágio 2 até a simulação dizer o dele
    for (const stage of new Set([2, mine?.snap.arch ?? 1])) {
      const style = archEffectiveStyle(cell.cx, cell.cy, stage, undefined);
      const key = `obra|${type}|${stage}|${style.f}|${style.r}|${style.p}|${tradition}|${war}`;
      this.models.want(key, () => buildingModel(type, 1, null, tradition, { stage, style }, war));
      this.models.first(key);
    }
  }

  private tryPlace(): void {
    if (this.mode.kind !== 'place' || !this.ghostCell) return;
    this.updateGhost();
    if (this.mode.kind !== 'place') return;
    if (!this.mode.valid) {
      useHudStore.getState().pushEvent({ tick: this.snapshot?.tick ?? 0, text: this.mode.reason ?? 'Posição inválida', tone: 'warn' });
      if (!this.mouse) haptic('deny');
      return;
    }
    if (!this.mouse) haptic('place');
    this.send({ type: 'build', buildingType: this.mode.buildingType, cx: this.ghostCell.cx, cy: this.ghostCell.cy });
    this.expectBuilding(this.mode.buildingType, this.ghostCell);
    // arame farpado: segue no modo (Esc ou botão direito sai) e, com o botão apertado, faz uma linha
    if (BUILDINGS[this.mode.buildingType].wire) {
      if (this.mouse) this.wireStroke = { ...this.ghostCell };
      return;
    }
    // a prévia fica no lugar até a obra aparecer
    if (this.ghost) {
      this.placed.push({ ghost: this.ghost, cx: this.ghostCell.cx, cy: this.ghostCell.cy, until: performance.now() + PLACED_MS });
      this.ghost = null;
    }
    this.cancelMode();
  }

  // ------------------------------------------------------------ ciclo de vida

  /** Cria o pós-processamento com os efeitos ligados (nenhum ligado: o jogo desenha direto). */
  private makePostFx(fx: ImageFx): PostFx | null {
    const finish = { grade: fx.grade, vignette: fx.vignette, sharpen: fx.sharpen, tiltShift: fx.tiltShift };
    if (!fx.ao && !fx.sunShafts && !fx.bloom && !finish.grade && !finish.vignette && !finish.sharpen && !finish.tiltShift) return null;
    const p = this.opts.profile;
    const pfx = new PostFx(this.renderer, this.scene, this.camera, {
      ao: fx.ao,
      shafts: fx.sunShafts && this.sun ? { sun: this.sun, sunDir: SKY.sunDir, sunColor: SKY.sunColor, sunDepthSize: p.cinematic ? 2048 : 1024, cinematic: p.cinematic } : null,
      bloom: fx.bloom,
      cinematic: p.cinematic,
      finish,
      samples: 4,
      frame: this.frameScene,
    });
    pfx.onScene((hdr) => {
      const now = performance.now();
      if (this.exposureLive && !this.fpv.active && this.exposure?.due(now) && this.exposureFromFrame()) this.exposure.sample(hdr, now);
    });
    const size = this.renderer.getSize(new THREE.Vector2());
    pfx.setSize(size.x, size.y, this.renderer.getPixelRatio());
    return pfx;
  }

  /**
   * Efeitos de imagem trocados nas Configurações durante a partida (06/12). O acabamento (cor, vinheta, nitidez,
   * miniatura) muda na hora; oclusão, feixes e brilho mudam a montagem dos passes e valem na próxima partida.
   */
  setImageFx(fx: ImageFx): void {
    this.imageFx = { ...this.imageFx, grade: fx.grade, vignette: fx.vignette, sharpen: fx.sharpen, tiltShift: fx.tiltShift };
    const finish = { grade: fx.grade, vignette: fx.vignette, sharpen: fx.sharpen, tiltShift: fx.tiltShift };
    if (this.postFx) this.postFx.setFinish(finish);
    else if (finish.grade || finish.vignette || finish.sharpen || finish.tiltShift) this.postFx = this.makePostFx({ ...this.imageFx, ao: false, sunShafts: false, bloom: false });
  }

  private sized = { w: 0, h: 0 };
  /** Retângulo do canvas na página, guardado: pedir ao navegador a cada toque refaz as contas do painel. */
  private viewBox: { x: number; y: number; w: number; h: number; nx: (x: number) => number; ny: (y: number) => number } | null = null;

  private view(): NonNullable<GameRuntime['viewBox']> {
    if (this.viewBox) return this.viewBox;
    const r = this.renderer.domElement.getBoundingClientRect();
    const w = r.width || 1;
    const h = r.height || 1;
    return (this.viewBox = { x: r.left, y: r.top, w, h, nx: (x) => ((x - r.left) / w) * 2 - 1, ny: (y) => 1 - ((y - r.top) / h) * 2 });
  }

  private resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.sized = { w, h };
    this.viewBox = null;
    this.renderer.setSize(w, h, false);
    this.postFx?.setSize(w, h, this.renderer.getPixelRatio());
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.setTutorialMarks([]);
    useHudStore.setState({ peaceBlock: null });
    this.settlePlaced(Infinity);
    // saindo no meio da pilotagem: devolve o cursor e desliga a marca do HUD antes de desmontar
    if (this.fpv.active) this.exitFpv();
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    // fim da partida no teatro: a medição vai para o consultor de preset da próxima (C6)
    if (this.battleOp === null && this.kgps && isPreset(this.opts.preset)) {
      try {
        recordSession(localAdvisorStore(), this.opts.preset, this.kgps.session(), { revision: GRAPHICS_REVISION, deviceClass: this.kaics.device.value, now: Date.now() });
      } catch (err) {
        console.warn('consultor de preset indisponível', err);
      }
    }
    this.gpuTimer?.dispose();
    this.kaics?.dispose();
    this.unsubscribe();
    this.calmReads.dispose();
    for (const fn of this.cleanup) fn();
    this.nests?.dispose();
    this.wires?.dispose();
    this.flatWires.dispose();
    this.coast?.dispose();
    this.rocketPads?.dispose();
    for (const t of this.units.values()) t.visual.dispose();
    for (const t of this.buildings.values()) t.visual.dispose();
    this.effects.dispose();
    for (const p of this.plates) p.dispose();
    for (const c of this.collapses) this.endCollapse(c);
    this.collapses = [];
    this.rubble.dispose();
    this.fires.dispose();
    for (const n of this.nukes) n.dispose();
    this.nukes.length = 0;
    for (const w of this.tsunamis) w.wave.dispose();
    this.tsunamis.length = 0;
    this.postFx?.dispose();
    this.aide?.dispose();
    this.citizens.dispose();
    this.squads.dispose();
    this.solids.dispose();
    this.pool?.dispose();
    this.frameScene.dispose();
    this.exposure?.dispose();
    this.probe?.dispose();
    this.selectionBox.remove();
    // geometrias de Sprite, Line e Points (15/12): a do Sprite é uma só para o three.js inteiro, e cada renderizador
    // que a desenhou fica preso nela até ela ser liberada; sem isso, toda partida fechada ficava na memória
    // (cena, contexto WebGL e tudo o mais, ~5 MB por partida). Liberar só faz quem ainda a usa enviá-la de novo.
    this.scene.traverse((o) => {
      if (o instanceof THREE.Sprite || o instanceof THREE.Line || o instanceof THREE.Points) o.geometry.dispose();
    });
    // a do Sprite mesmo sem nenhum sprite na cena (as chamas da cúpula saem dela quando apagam)
    new THREE.Sprite().geometry.dispose();
    if (this.battleOp !== null) {
      // cena da batalha: geometrias, materiais, modelos e uniforms são compartilhados com o teatro
      // (caches de módulo) e continuam em uso por ele; só o que é desta cena é liberado
      this.cargo.dispose();
      this.airLayer.dispose();
      this.ambient.dispose();
      this.weather?.dispose();
      this.rocketLayer.dispose();
      this.domeLayer.dispose();
      this.trackMarks.dispose();
      this.towedCrew.dispose();
      this.projectiles.dispose();
      for (const v of this.dying.splice(0)) v.dispose();
      this.disposeWater();
      this.terrain.dispose();
      this.territoryLayer.dispose();
      this.mineLayer.dispose();
      this.roadPreview.dispose();
      this.claimPreview.dispose();
      this.powerGrid.dispose();
      this.roadLayer.dispose();
      this.traffic.dispose();
      this.zoneOverlay.dispose();
      this.lotLayer.dispose();
      this.springLayer?.dispose();
      this.seaOil?.dispose();
      this.fogTexture.dispose();
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.releaseCanvas();
      return;
    }
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) {
        o.geometry.dispose();
        const m = o.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
    disposeSharedResources();
    this.models.clear();
    disposeUnitModels();
    setSoldierTheater('default');
    setEpochArmies([]);
    audio.setMusicTheater('default');
    disposeEquipmentModels();
    disposeCitizenModel();
    this.cargo.dispose();
    disposeCargoModels();
    this.airLayer.dispose();
    this.fpv.dispose();
    audio.setDroneFpv(false, 0);
    this.ambient.dispose();
      this.rocketLayer.dispose();
      this.domeLayer.dispose();
      this.trackMarks.dispose();
      this.towedCrew.dispose();
      this.projectiles.dispose();
      for (const v of this.dying.splice(0)) v.dispose();
    disposeAirModels();
    disposeBuildingModels();
    disposeEpochLots();
    disposeMaterials();
    disposeTextures();
    weatherUniforms.uGrime.value = null;
    weatherUniforms.uPanes.value = null;
    this.weather?.dispose();
    this.skyEnv?.dispose();
    this.disposeWater();
    this.terrain.dispose();
    this.territoryLayer.dispose();
    this.mineLayer.dispose();
    this.roadPreview.dispose();
    this.claimPreview.dispose();
    this.powerGrid.dispose();
    this.roadLayer.dispose();
    this.zoneOverlay.dispose();
    this.lotLayer.dispose();
    this.springLayer?.dispose();
    this.seaOil?.dispose();
    this.fogTexture.dispose();
    fogUniforms.uFogMap.value = null;
    cloudUniforms.uCloudMap.value = null;
    cloudUniforms.uCloudStrength.value = 0;
    setCloudShadows(false);
    this.renderer.dispose();
    // libera o contexto WebGL já: o navegador limita ~16 contextos ativos e, passando disso, derruba
    // o mais antigo — depois de várias partidas na mesma sessão, poderia ser o do globo ou da cena atual
    this.renderer.forceContextLoss();
    this.releaseCanvas();
  }

  /**
   * Solta o canvas da cena fechada (15/12). Recursos de módulo do three.js (a geometria única dos sprites, a textura
   * `lut`) guardam cada renderizador que os usou, e dele se chega ao contexto, ao canvas e aos ouvintes do canvas: sem
   * tirar os ouvintes, a cena inteira ficava na memória, ~5 MB a cada partida.
   */
  private releaseCanvas(): void {
    gfxEvents.detach(this.renderer.getContext());
    this.guard.dispose();
    this.renderer.domElement.remove();
  }
}

function touchPoint(e: PointerEvent): TouchPoint {
  return { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, primary: e.isPrimary };
}

/** Linha de células de `a` até `b` (Bresenham): passos retos e na diagonal, pela quina. */
export function roadLine(a: { cx: number; cy: number }, b: { cx: number; cy: number }, max: number): { cx: number; cy: number }[] {
  const out = [{ cx: a.cx, cy: a.cy }];
  const dx = Math.abs(b.cx - a.cx);
  const dy = -Math.abs(b.cy - a.cy);
  const sx = Math.sign(b.cx - a.cx);
  const sy = Math.sign(b.cy - a.cy);
  let x = a.cx;
  let y = a.cy;
  let err = dx + dy;
  while ((x !== b.cx || y !== b.cy) && out.length < max) {
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
    out.push({ cx: x, cy: y });
  }
  return out;
}
