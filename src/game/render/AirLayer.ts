import * as THREE from 'three';
import { waterField } from './water/WaterField.ts';
import { TICK_RATE } from '../../../shared/sim/config.ts';
import type { AirView } from '../../../shared/sim/snapshot.ts';
import type { Effects } from './Effects.ts';
import { factionColor } from './palette.ts';
import { factionColorId } from '../factions.ts';
import type { ModelLayers } from './models/kit.ts';
import { AIRBASE_RUNWAY, AIRBASE_SLOTS, DRONE_PROP_X, FIGHTER_SCALE, airframe, bomberStoresModel, type AirKind, cruiseMissileModel, droneModel, droneProp, missileModel } from './models/military.ts';
import { aircraftBodyMaterial } from './materials.ts';
import { glowTexture, softShadowTexture, volumetricSmokeTexture } from './textures.ts';

type Flight = AirView['flights'][number];
type Launch = AirView['launches'][number];
type Kind = 'fighter' | 'gripen' | 'bomber' | 'recon' | 'transport' | 'transport2' | 'airlifter' | 'missile' | 'missile2' | 'stores' | 'drone' | 'droneProp' | 'cruise' | 'cruiseBooster';
type DroneView = AirView['drones'][number];

/** Altitude de cruzeiro (03/11: subiu de 7 para 10; o C-5 voa ainda mais alto, ver `TRANSPORT_EXTRA`). */
const ALTITUDE = 10;
/** Altura a mais do avião cargueiro (grande: de perto da água parecia rasante). */
const TRANSPORT_EXTRA = 2.5;
/** Altitude no fundo do mergulho de ataque. */
const DIVE_ALTITUDE = 2.4;
/** Raio (a partir do alvo) em que a esquadrilha entra em fila e mergulha. */
const ATTACK_RADIUS = 16;
/** Raio (a partir da base) da decolagem e do pouso. */
const AIRFIELD_RADIUS = 10;
/** Raio das curvas da esquadrilha (a volta no alvo vira uma curva em U, não uma inversão seca). */
const TURN_RADIUS = 6.5;
/** Combate aéreo: raio e velocidade angular da órbita das esquadrilhas engajadas. */
const DOGFIGHT_ORBIT = 4.5;
const DOGFIGHT_SPIN = 1.3;
/** Bombardeio em tapete: bombas por bombardeiro, altura de soltura e tempo de queda (s). */
const BOMBS_PER_BOMBER = 6;
const BOMB_DROP_ALT = 10.5;
const BOMB_FALL = 1.25;
/** Formação em "V" (até 4 aeronaves por missão): (atrás, lado). */
const FORMATION: [number, number][] = [
  [0, 0],
  [-1.3, -1.25],
  [-1.3, 1.25],
  [-2.6, 0],
];

interface Plane {
  group: THREE.Group;
  glow: THREE.Sprite;
  prevLat: number;
  prevAlt: number;
  trailAcc: number;
  /** Chama do pós-combustor (só caças; o bombardeiro a jato não tem). */
  flame: THREE.Group | null;
  /** Luzes de navegação: vermelha na asa esquerda, verde na direita e o estroboscópio branco na deriva. */
  strobe: THREE.Sprite;
  /** Rastros em fita: vapor nas pontas das asas (caça, nas curvas fechadas) ou condensação dos motores (bombardeiro). */
  ribbons: Ribbon[];
  /** Pontos de saída das fitas no referencial do modelo. */
  ribbonAt: THREE.Vector3[];
  /** Sombra no chão e o tamanho dela rente ao chão (comprimento, envergadura). */
  shadow: THREE.Mesh;
  shadowSize: [number, number];
  big: boolean;
  /** Atraso do estroboscópio (cada avião pisca na sua hora). */
  blink: number;
  /** Bombardeiro: bombas sob as asas (somem na volta) e o brilho dos outros três bocais. */
  stores: THREE.Group | null;
  nozzles: THREE.Sprite[];
  /** Balanço próprio do avião pesado (turbulência lenta). */
  sway: number;
  /** Rolagem própria: os alas seguem a do líder com um pequeno atraso (a esquadrilha rola em cascata). */
  roll: number;
  /** Trem de pouso (14/12): aparece perto do chão (corrida, pouso) e recolhe no ar. */
  gear: THREE.Group | null;
}

/** Fitas de rastro: um ponto novo a cada RIB_STEP segundos. */
const RIB_STEP = 0.04;

/**
 * Rastro em fita (faixa horizontal que acompanha o caminho): cada ponto envelhece, a faixa alarga e esmaece. Usado nas
 * trilhas de condensação dos bombardeiros, no vapor das pontas das asas dos caças nas curvas e na fumaça preta de um
 * avião abatido. Uma malha por fita, com buffers fixos e reaproveitados (nada é alocado por quadro).
 */
class Ribbon {
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.BufferGeometry();
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly pts: { x: number; y: number; z: number; age: number; s: number }[] = [];
  private acc = 0;
  private readonly max: number;

  constructor(
    private readonly life: number,
    private readonly w0: number,
    private readonly w1: number,
    private readonly rgb: [number, number, number],
    private readonly alpha: number,
    /** Segundos até a fita aparecer atrás do ponto de saída (a condensação se forma um pouco atrás do motor). */
    private readonly gap = 0,
  ) {
    this.max = Math.ceil(life / RIB_STEP) + 2;
    this.pos = new Float32Array(this.max * 2 * 3);
    this.col = new Float32Array(this.max * 2 * 4);
    const index: number[] = [];
    for (let i = 0; i < this.max - 1; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    this.geo.setIndex(index);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geo, ribbonMaterial());
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** Avança `dt`; com `s` > 0 solta pontos novos em `at` (s = força do rastro, 0..1). */
  step(dt: number, at: THREE.Vector3, s: number): void {
    for (const p of this.pts) p.age += dt;
    while (this.pts.length && this.pts[0]!.age > this.life) this.pts.shift();
    this.acc += dt;
    if (this.acc >= RIB_STEP) {
      this.acc = 0;
      const last = this.pts[this.pts.length - 1];
      if (s > 0.02 || (last && last.s > 0.02)) {
        if (this.pts.length >= this.max - 1) this.pts.shift();
        this.pts.push({ x: at.x, y: at.y, z: at.z, age: 0, s });
      }
    }
    this.rebuild(at, s);
  }

  get empty(): boolean {
    return this.pts.length === 0;
  }

  private rebuild(head: THREE.Vector3, s: number): void {
    const n = this.pts.length;
    if (n === 0) {
      this.geo.setDrawRange(0, 0);
      return;
    }
    const pt = (i: number) => (i < n ? this.pts[i]! : { x: head.x, y: head.y, z: head.z, age: 0, s });
    // a ponta viva só entra enquanto a fita está sendo emitida (sem ela, a fita esmaece onde ficou)
    const count = s > 0.02 ? n + 1 : n;
    if (count < 2) {
      this.geo.setDrawRange(0, 0);
      return;
    }
    for (let i = 0; i < count; i++) {
      const p = pt(i);
      const a = pt(Math.max(0, i - 1));
      const b = pt(Math.min(count - 1, i + 1));
      let dx = b.x - a.x;
      let dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      const k = p.age / this.life;
      const w = (this.w0 + (this.w1 - this.w0) * Math.sqrt(k)) / 2;
      const fadeIn = this.gap > 0 ? smooth(this.gap * 0.4, this.gap, p.age) : 1;
      const al = Math.max(0, p.s * this.alpha * Math.pow(1 - k, 1.4) * fadeIn);
      const o = i * 6;
      this.pos[o] = p.x - dz * w;
      this.pos[o + 1] = p.y;
      this.pos[o + 2] = p.z + dx * w;
      this.pos[o + 3] = p.x + dz * w;
      this.pos[o + 4] = p.y;
      this.pos[o + 5] = p.z - dx * w;
      const c = i * 8;
      for (const v of [0, 4]) {
        this.col[c + v] = this.rgb[0];
        this.col[c + v + 1] = this.rgb[1];
        this.col[c + v + 2] = this.rgb[2];
        this.col[c + v + 3] = al;
      }
    }
    this.geo.attributes.position!.needsUpdate = true;
    this.geo.attributes.color!.needsUpdate = true;
    this.geo.setDrawRange(0, (count - 1) * 6);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
  }
}

function shadowGeometry(): THREE.PlaneGeometry {
  if (!shadowGeo) {
    shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
  }
  return shadowGeo;
}
function shadowMaterial(): THREE.MeshBasicMaterial {
  return (shadowMat ??= new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: softShadowTexture(), transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}

let ribbonMat: THREE.MeshBasicMaterial | null = null;
function ribbonMaterial(): THREE.MeshBasicMaterial {
  return (ribbonMat ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
}
let shadowMat: THREE.MeshBasicMaterial | null = null;
let shadowGeo: THREE.PlaneGeometry | null = null;
const navMats: THREE.SpriteMaterial[] = [];
/** Materiais das luzes de navegação: vermelha, verde e o estroboscópio branco. */
function navMaterial(i: 0 | 1 | 2): THREE.SpriteMaterial {
  if (!navMats.length)
    for (const color of ['#ff1a10', '#3aff6a', '#ffffff'])
      navMats.push(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  return navMats[i]!;
}

/** Flare de despiste: brilho branco-alaranjado que cai em arco soltando fumaça. */
interface Flare {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  age: number;
  life: number;
  smokeAcc: number;
}

/** Rajada de canhão em andamento no combate aéreo: um traçante a cada intervalo, do nariz do atirador. */
interface GunBurst {
  shooter: THREE.Object3D | null;
  from: THREE.Vector3;
  victim: THREE.Object3D | null;
  to: THREE.Vector3;
  next: number;
  left: number;
  kill: boolean;
  /** Rajada contra o chão (rasante): a linha de impactos corre de `start` por `len` no rumo `dir`. */
  ground?: { start: THREE.Vector3; dir: THREE.Vector3; len: number; dust: (p: THREE.Vector3) => void };
}

/** Corrida de decolagem na pista (s) e o intervalo entre os aviões da esquadrilha. */
/** O bombardeiro pesado faz curvas bem mais abertas e inclina menos que o caça. */
const BOMBER_TURN = 2.1;
const BOMBER_MAX_BANK = 0.55;

/**
 * Perfil de voo por classe (só visual): quanto a curva abre, quanto e com que pressa rola,
 * quanto o nariz acompanha a subida, o espaçamento da formação e a turbulência das alas.
 * Caça responde rápido e inclina muito; o delta é ainda mais vivo; o avião de reconhecimento
 * voa estável e manso; bombardeiro e C-5 têm inércia (o C-5 mais ainda, de asa longa e carregada).
 */
interface FlightProfile {
  /** raio de curva em múltiplos de `TURN_RADIUS` e taxa mínima de curva (rad/s) */
  turnK: number;
  turnMin: number;
  maxBank: number;
  /** velocidade com que a rolagem alcança a inclinação pedida (1/s) */
  bankRate: number;
  /** quanto o nariz segue o ângulo de subida */
  pitchGain: number;
  /** turbulência das alas em voo de cruzeiro (1 = a do caça) */
  sway: number;
}
const FLIGHT_PROFILE: Record<'fighter' | 'gripen' | 'bomber' | 'recon' | 'airlifter', FlightProfile> = {
  fighter: { turnK: 1, turnMin: 1.2, maxBank: 1.25, bankRate: 3, pitchGain: 1.3, sway: 1 },
  gripen: { turnK: 0.9, turnMin: 1.35, maxBank: 1.35, bankRate: 3.6, pitchGain: 1.35, sway: 1 },
  recon: { turnK: 1.5, turnMin: 0.8, maxBank: 0.6, bankRate: 1.5, pitchGain: 0.9, sway: 0.5 },
  bomber: { turnK: BOMBER_TURN, turnMin: 0.5, maxBank: BOMBER_MAX_BANK, bankRate: 1.1, pitchGain: 0.8, sway: 0.4 },
  airlifter: { turnK: 2.5, turnMin: 0.42, maxBank: 0.42, bankRate: 0.85, pitchGain: 0.65, sway: 0.35 },
};
/** Raio (do centro da esquadrilha até a base) em que começa a aproximação final para o pouso. */
const LAND_RADIUS = 18;
/** Ponto da aproximação: a final começa a 15 da cabeceira; o toque é em `RUNWAY_X0` (k = 0,64). */
const LAND_FROM = -15;
const TAKEOFF_ROLL = 2.2;
const TAKEOFF_GAP = 0.6;
/** Pista da Base Aérea no referencial da base (ao longo de +x, do lado +z): início e fim da corrida. */
const RUNWAY_Z = AIRBASE_RUNWAY.z;
const RUNWAY_X0 = AIRBASE_RUNWAY.x0;
const RUNWAY_X1 = AIRBASE_RUNWAY.x1;

/**
 * Esquadrilha em voo. O servidor dá só o centro da missão (ida em linha reta e volta); aqui a
 * esquadrilha o persegue com curvas de raio limitado, inclina nas curvas, decola e pousa, entra em
 * fila e mergulha sobre o alvo, e os alas trocam de lado e fazem tonneaux — tudo cosmético.
 */
/** Topo do pátio e da pista da base aérea (as rodas encostam aqui). */
const APRON_Y = 0.075;
const RUNWAY_Y = 0.08;

interface TrackedFlight {
  /** Altura do centro do avião sobre o chão quando está nas rodas (pista). */
  ride: number;
  snap: Flight;
  planes: Plane[];
  prev: THREE.Vector2;
  curr: THREE.Vector2;
  /** Centro de referência no quadro anterior (para a velocidade do servidor). */
  lastC: THREE.Vector2 | null;
  pos: THREE.Vector2;
  heading: number;
  turn: number;
  speed: number;
  alt: number;
  /** Tempo próprio (manobras defasadas entre esquadrilhas). */
  t: number;
  phase: number;
  /** Inclinação lateral suavizada (curva coordenada). */
  bank: number;
  /** Decolagem pela pista: segundos desde o início da corrida (−1 = já no ar ou nasceu longe da base). */
  takeoff: number;
  /** Mergulho já passou do fundo: na recuperação os caças soltam flares. */
  flareArmed: boolean;
  /** Próximo flare no combate aéreo (tempo próprio). */
  nextFlare: number;
  /** Pouso: sentido da pista escolhido na aproximação (+1 para +x, −1 para −x; 0 = ainda não). */
  landDir: number;
  /** Hora do servidor (s) do último snapshot deste voo: a previsão parte de `curr` nesse instante (22/11). */
  snapT: number;
}

/**
 * Míssil disparado por um caça (visual): sai do avião, acelera com o rastro de fumaça e vai até o alvo, que pode estar
 * se movendo (outro avião). `onEnd` recebe o ponto final (impacto, explosão por proximidade ou o míssil enganado pelos
 * flares).
 */
interface AirMissile {
  mesh: THREE.Group;
  from: THREE.Vector3;
  /** Avião que dispara: o míssil sai de onde ele está no momento do disparo (com `offset`). */
  shooter: THREE.Object3D | null;
  offset: THREE.Vector3;
  target: THREE.Object3D | null;
  to: THREE.Vector3;
  /** Desvio do alvo no fim (míssil enganado pelos flares). */
  miss: THREE.Vector3;
  age: number;
  delay: number;
  dur: number;
  /** Queda inicial ao soltar do trilho/cabide antes do motor acender. */
  drop: number;
  smoke: number;
  onEnd: (at: THREE.Vector3) => void;
  onLaunch?: () => void;
}

let shotGeo: THREE.BufferGeometry | null = null;
let shotMat: THREE.Material | null = null;
function shotMesh(): THREE.Group {
  if (!shotGeo || !shotMat) {
    shotGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8);
    shotGeo.rotateZ(Math.PI / 2);
    shotMat = new THREE.MeshStandardMaterial({ color: '#e6e6e0', roughness: 0.5, metalness: 0.3 });
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(shotGeo, shotMat));
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffd59a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  flame.position.set(-0.3, 0, 0);
  flame.scale.setScalar(0.45);
  g.add(flame);
  g.visible = false;
  return g;
}

/** Drone de ataque em voo: posições do servidor interpoladas, atitude suavizada e a hélice girando. */
interface TrackedDrone {
  snap: DroneView;
  prev: THREE.Vector3;
  curr: THREE.Vector3;
  prevHeading: number;
  currHeading: number;
  group: THREE.Group;
  prop: THREE.Group;
  shadow: THREE.Mesh;
  /** Anel pulsando no chão enquanto dá para assumir o controle. */
  hint: THREE.Mesh;
  bank: number;
  pitch: number;
  pos: THREE.Vector3;
  heading: number;
  /** Posições recebidas no relógio do servidor (s), para tocar o voo com um pequeno atraso fixo e sem trancos. */
  buf: { t: number; x: number; y: number; z: number; h: number }[];
}

/** Atraso de reprodução dos drones (s reais): cobre a oscilação da rede para sempre haver duas posições entre as quais
 * interpolar. A câmera do piloto não sente esse atraso (ela prevê o voo; ver DroneFpv). */
const DRONE_DELAY = 0.16;

/** Bomba em queda (visual): parte do bombardeiro e explode no chão. */
interface Bomb {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  age: number;
  delay: number;
  onImpact: (at: THREE.Vector3, index: number) => void;
  index: number;
}

/** Destroço de uma aeronave abatida: cai girando e soltando fumaça preta. */
interface Wreck {
  plane: Plane | null;
  group: THREE.Group;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  smokeAcc: number;
}

let bombGeo: THREE.BufferGeometry | null = null;
let bombMat: THREE.MeshStandardMaterial | null = null;

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
/** Diferença angular em (−π, π]. */
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

interface TrackedMissile {
  group: THREE.Group;
  glow: THREE.Sprite;
  flame: THREE.Group;
  prev: number;
  curr: number;
  snap: Launch;
  trailAcc: number;
  lightAcc: number;
  last: THREE.Vector3 | null;
  /** Míssil de cruzeiro (03/11): propulsor de saída (some ao soltar) e se já rompeu a superfície da água. */
  booster?: THREE.Group;
  surfaced?: boolean;
}

/** Partícula do rastro (fumaça do motor e vapor do silo), de um conjunto fixo e reaproveitado. */
interface TrailPuff {
  sprite: THREE.Sprite;
  age: number;
  life: number;
  vel: THREE.Vector3;
  size0: number;
  size1: number;
  peak: number;
  tone: number;
}

/** Chama do motor: cone externo laranja e núcleo branco, apontando para trás (eixo −X). */
let flameGeo: THREE.ConeGeometry | null = null;
const flameMats: THREE.MeshBasicMaterial[] = [];
function flameMesh(): THREE.Group {
  if (!flameGeo) {
    flameGeo = new THREE.ConeGeometry(0.2, 1, 12, 1, true);
    flameGeo.rotateZ(Math.PI / 2);
    flameGeo.translate(-1, 0, 0);
    flameMats.push(
      new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ color: '#fff4d6', transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
  }
  const g = new THREE.Group();
  const outer = new THREE.Mesh(flameGeo, flameMats[0]!);
  const inner = new THREE.Mesh(flameGeo, flameMats[1]!);
  inner.scale.set(0.55, 0.5, 0.5);
  inner.position.x = -0.22;
  g.add(outer, inner);
  return g;
}

const models = new Map<Kind, ModelLayers>();
function model(kind: Kind): ModelLayers {
  let m = models.get(kind);
  if (!m) {
    m = kind === 'cruise' ? cruiseMissileModel(false) : kind === 'cruiseBooster' ? cruiseMissileModel(true) : kind === 'missile' ? missileModel(1) : kind === 'missile2' ? missileModel(2) : kind === 'stores' ? bomberStoresModel() : kind === 'drone' ? droneModel(1) : kind === 'droneProp' ? droneProp(1) : airframe(kind as AirKind).layers;
    models.set(kind, m);
  }
  return m;
}

/**
 * Materiais próprios, sem a névoa de guerra dos materiais do mapa: uma aeronave nossa sobre área
 * inexplorada continua visível (a do inimigo só chega no snapshot quando está à vista).
 */
const mats = new Map<string, THREE.Material>();
function mat(key: string, make: () => THREE.Material): THREE.Material {
  let m = mats.get(key);
  if (!m) {
    m = make();
    mats.set(key, m);
  }
  return m;
}

function meshes(l: ModelLayers, owner: number, shadow: boolean): THREE.Group {
  const g = new THREE.Group();
  for (const [geo, m] of [
    [l.body, aircraftBodyMaterial()],
    [l.accent, mat(`accent-${factionColorId(owner)}`, () => new THREE.MeshStandardMaterial({ color: factionColor(owner), roughness: 0.5, metalness: 0.2 }))],
    [l.glass, mat('glass', () => new THREE.MeshStandardMaterial({ color: '#3d4f5c', emissive: '#0b141a', roughness: 0.1, metalness: 0.7 }))],
  ] as const) {
    if (!geo.getAttribute('position')) continue;
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = shadow;
    g.add(mesh);
  }
  return g;
}

/** Anel no chão; `width` é a espessura relativa ao raio 1. */
function ring(color: string, opacity: number, width = 0.08): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.RingGeometry(1 - width, 1, 96), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 18;
  m.visible = false;
  return m;
}

/** Altura do arco balístico (cresce com a distância). */
const apex = (l: Launch) => Math.min(40, Math.max(12, Math.hypot(l.tx - l.fx, l.ty - l.fy) * 0.45));

/**
 * Posição do míssil no progresso `k` (0..1) do voo. O avanço horizontal começa lento (k^1,7):
 * o míssil sai quase na vertical do silo, faz um arco alto e mergulha íngreme sobre o alvo.
 */
export function missilePoint(l: Pick<Launch, 'fx' | 'fy' | 'tx' | 'ty'>, k: number, out = new THREE.Vector3()): THREE.Vector3 {
  const s = Math.pow(Math.max(0, Math.min(1, k)), 1.7);
  const h = apex(l as Launch);
  return out.set(l.fx + (l.tx - l.fx) * s, 0.6 + 4 * h * k * (1 - k), l.fy + (l.ty - l.fy) * s);
}

const AXIS = new THREE.Vector3(1, 0, 0);

/** Fração do voo de cruzeiro em que o propulsor solta (fim da subida). */
const CRUISE_BOOST = 0.08;
/** Altura do voo de cruzeiro (rente ao mar e ao terreno) e do topo da subida. */
const CRUISE_ALT = 1.3;
const CRUISE_POP = 2.8;

/**
 * Trajetória do míssil de cruzeiro: sobe quase na vertical até `CRUISE_POP`, solta o propulsor, desce para a altura
 * de cruzeiro e segue em linha reta; nos últimos 8% mergulha no alvo.
 */
export function cruisePoint(l: Pick<Launch, 'fx' | 'fy' | 'tx' | 'ty'>, k: number, out = new THREE.Vector3()): THREE.Vector3 {
  const c = Math.max(0, Math.min(1, k));
  const s = c < CRUISE_BOOST ? 0.004 * (c / CRUISE_BOOST) : 0.004 + ((c - CRUISE_BOOST) / (1 - CRUISE_BOOST)) * 0.996;
  let h: number;
  if (c < CRUISE_BOOST) h = 0.8 + (CRUISE_POP - 0.8) * Math.sin((c / CRUISE_BOOST) * (Math.PI / 2));
  else if (c < 0.2) {
    const t = (c - CRUISE_BOOST) / (0.2 - CRUISE_BOOST);
    h = CRUISE_POP + (CRUISE_ALT - CRUISE_POP) * (t * t * (3 - 2 * t));
  } else if (c < 0.92) h = CRUISE_ALT;
  else h = CRUISE_ALT * (1 - (c - 0.92) / 0.08) + 0.2;
  return out.set(l.fx + (l.tx - l.fx) * s, h, l.fy + (l.ty - l.fy) * s);
}
/** Escala do míssil pesado (2ª geração) e a distância da base ao centro do modelo (unidades do modelo). */
const MISSILE2_SCALE = 3;
const MISSILE2_BASE = 0.64;
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const tmpRib = new THREE.Vector3();
/**
 * Força aérea e mísseis no mapa (Fase 7): aeronaves em formação na altitude de voo, com a cor da
 * nação; míssil subindo do silo na contagem final, voo em arco com rastro de fumaça e brilho do
 * motor; farol do silo em preparação (âmbar) e armado (vermelho); alvos marcados no chão (anel
 * pulsante) e o raio de ação da base durante a escolha de alvo.
 */
export class AirLayer {
  readonly group = new THREE.Group();
  private readonly flights = new Map<number, TrackedFlight>();

  /** Posição desenhada (interpolada) de uma formação, para a névoa acompanhar o avião na tela. */
  flightPosition(id: number): { x: number; y: number } | null {
    const f = this.flights.get(id);
    return f ? { x: f.pos.x, y: f.pos.y } : null;
  }
  private readonly missiles = new Map<number, TrackedMissile>();
  /** Aeronaves próprias paradas no pátio da base (prontas, em manutenção ou sem piloto), nas vagas do modelo. */
  private readonly parked = new Map<number, { group: THREE.Group; kind: Kind }>();
  private readonly beacons = new Map<number, THREE.Sprite>();
  private readonly targetRings = new Map<number, THREE.Mesh>();
  private readonly rangeRing = ring('#f2c94c', 0.55);
  private readonly aimRing = ring('#ff5a4a', 0.9);
  private readonly waves: { mesh: THREE.Mesh; age: number; radius: number }[] = [];
  private launches: Launch[] = [];
  private time = 0;
  private readonly puffs: TrailPuff[] = [];
  private puffNext = 0;
  private readonly bombs: Bomb[] = [];
  private readonly wrecks: Wreck[] = [];
  /**
   * Aviões que saíram do snapshot (abatidos, pousados ou fora da vista), escondidos por um
   * instante: se o evento de abate chegar, viram destroço de onde estavam; senão são descartados.
   */
  private readonly orphans: { pl: Plane; owner: number; age: number }[] = [];
  /** Fitas que continuam no céu depois que o avião sumiu (pousou ou saiu da vista), até esmaecer. */
  private readonly fading: Ribbon[] = [];
  private readonly flares: Flare[] = [];
  private flareNext = 0;
  private readonly bursts: GunBurst[] = [];
  private readonly shots: AirMissile[] = [];
  /** Era do jogador (modelo do cargueiro no pátio). */
  era = 1;
  private readonly drones = new Map<number, TrackedDrone>();
  /** Drone pilotado em primeira pessoa: não é desenhado (a câmera está dentro dele). */
  hiddenDrone: number | null = null;
  private ground: (x: number, z: number) => number = () => 0;

  constructor(
    private readonly effects: Effects,
    private readonly mySlot: number,
    private readonly posOf: (id: number) => { x: number; y: number } | null,
    /** Partículas de rastro disponíveis (conjunto fixo; menos nos presets leves). */
    trailBudget = 140,
  ) {
    this.group.add(this.rangeRing, this.aimRing);
    const map = volumetricSmokeTexture();
    for (let i = 0; i < trailBudget; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: '#d9d6cf', transparent: true, depthWrite: false, opacity: 0 }));
      sprite.visible = false;
      this.group.add(sprite);
      this.puffs.push({ sprite, age: 1, life: 1, vel: new THREE.Vector3(), size0: 1, size1: 1, peak: 0, tone: 1 });
    }
    for (let i = 0; i < 24; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#fff0c8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sprite.visible = false;
      this.group.add(sprite);
      this.flares.push({ sprite, vel: new THREE.Vector3(), age: 1, life: 1, smokeAcc: 0 });
    }
    // guardiões de shader das fitas e das sombras (compilados no pré-aquecimento, sem travada no primeiro voo)
    const keep = effects.keepers();
    const rib = new Ribbon(0.2, 0.1, 0.1, [1, 1, 1], 0);
    rib.mesh.visible = false;
    keep.add(rib.mesh);
    const sh = new THREE.Mesh(shadowGeometry(), shadowMaterial());
    sh.visible = false;
    sh.frustumCulled = false;
    keep.add(sh);
  }

  /** Altura do terreno (para a sombra dos aviões e a corrida na pista). */
  setGround(fn: (x: number, z: number) => number): void {
    this.ground = fn;
  }

  /** Solta uma partícula de rastro (reaproveita a mais antiga quando o conjunto está cheio). */
  /** Fração das partículas de rastro emitidas (KAICS Adaptables+ · K-06: 1 = todas, 0,5 = metade). */
  private trailFrac = 1;
  private trailAcc = 0;

  get trailBudget(): number {
    return this.trailFrac;
  }

  /** Emite só uma fração das partículas de rastro (o rastro fica mais ralo; nada recompila). */
  setTrailBudget(fraction: number): void {
    this.trailFrac = Math.max(0.1, Math.min(1, fraction));
    this.trailAcc = 0;
  }

  private emit(at: THREE.Vector3, o: { life: number; size0: number; size1: number; peak: number; tone: number; vx?: number; vy?: number; vz?: number }): void {
    if (!this.puffs.length) return;
    if (this.trailFrac < 1) {
      this.trailAcc += this.trailFrac;
      if (this.trailAcc < 1) return;
      this.trailAcc -= 1;
    }
    const p = this.puffs[this.puffNext]!;
    this.puffNext = (this.puffNext + 1) % this.puffs.length;
    p.sprite.position.copy(at);
    p.sprite.visible = true;
    p.sprite.material.rotation = Math.random() * Math.PI * 2;
    p.age = 0;
    p.life = o.life;
    p.vel.set(o.vx ?? 0, o.vy ?? 0, o.vz ?? 0);
    p.size0 = o.size0;
    p.size1 = o.size1;
    p.peak = o.peak;
    p.tone = o.tone;
  }

  /** `a0`: fração do trecho já desenhada quando o snapshot chegou (o voo parte dali, sem salto; ver `net/interp.ts`). */
  update(air: AirView, tick?: number, a0 = 1): void {
    if (tick !== undefined) this.noteServerTick(tick);
    this.updateDrones(air.drones ?? []);
    const seen = new Set<number>();
    for (const f of air.flights) {
      seen.add(f.id);
      let t = this.flights.get(f.id);
      const p = new THREE.Vector2(f.x, f.y);
      if (!t) {
        t = { snap: f, planes: [], prev: p.clone(), curr: p.clone(), lastC: null, ride: 0.24, pos: p.clone(), heading: f.heading, turn: 0, speed: 0, alt: 0, t: 0, phase: (f.id * 2.399) % 6.283, bank: 0, takeoff: -1, flareArmed: false, nextFlare: 3, landDir: 0, snapT: this.droneClock.server };
        // decolando: a esquadrilha começa na cabeceira da pista e corre um avião de cada vez, se ainda estiver perto da
        // base na saída
        // (a base de um voo inimigo só vem quando o jogador a enxerga: sem ela, o voo já aparece no ar)
        const fresh = f.bx !== undefined && f.by !== undefined && f.state === 'outbound' && Math.hypot(f.x - f.bx, f.y - f.by) < AIRFIELD_RADIUS * 0.6;
        t.alt = fresh ? 0.3 : ALTITUDE;
        if (fresh) {
          t.takeoff = 0;
          t.pos.set((f.bx ?? f.x) + RUNWAY_X1, (f.by ?? f.y) + RUNWAY_Z);
          t.heading = 0;
        }
        this.flights.set(f.id, t);
      } else {
        t.prev.lerp(t.curr, a0);
        t.curr.copy(p);
        t.snapT = this.droneClock.server;
      }
      // aeronave perdida no caminho (ou troca de modelo): a formação é refeita
      const want = Math.min(4, f.count);
      if (want < t.planes.length && t.snap.gen === f.gen && t.snap.plane === f.plane) for (const pl of t.planes.splice(want)) this.orphan(pl, f.owner);
      else if (t.planes.length !== want || t.snap.gen !== f.gen || t.snap.plane !== f.plane) this.rebuildPlanes(t, f);
      t.snap = f;
    }
    for (const [id, t] of this.flights)
      if (!seen.has(id)) {
        for (const pl of t.planes) this.orphan(pl, t.snap.owner);
        this.flights.delete(id);
      }

    this.updateParked(air.aircraft);

    this.launches = air.launches;
    const live = new Set<number>();
    for (const l of air.launches) {
      // o míssil pesado (2ª geração) aparece já no abastecimento: sobe do silo e fica de pé na torre
      const standing = l.gen >= 2 && (l.state === 'preparing' || l.state === 'armed');
      if (l.state !== 'flight' && l.state !== 'launching' && !standing) continue;
      live.add(l.id);
      let m = this.missiles.get(l.id);
      if (!m) {
        const group = meshes(model(l.cruise ? 'cruise' : l.gen >= 2 ? 'missile2' : 'missile'), l.owner, l.gen >= 2);
        const booster = l.cruise ? meshes(model('cruiseBooster'), l.owner, false) : undefined;
        if (booster) group.add(booster);
        // um pouco maior que a escala real: precisa ser legível com a câmera afastada
        group.scale.setScalar(l.gen >= 2 ? MISSILE2_SCALE : 2.4);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffb36b', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        glow.scale.setScalar(1.4);
        glow.position.set(-0.55, 0, 0);
        group.add(glow);
        const flame = flameMesh();
        flame.visible = false;
        group.add(flame);
        this.group.add(group);
        m = { group, glow, flame, prev: l.progress, curr: l.progress, snap: l, trailAcc: 0, lightAcc: 0, last: null, ...(booster ? { booster } : {}) };
        this.missiles.set(l.id, m);
      } else {
        m.prev = m.snap.state === l.state ? Math.min(1, m.prev + (m.curr - m.prev) * a0) : 0;
        m.curr = l.progress;
        m.snap = l;
      }
    }
    for (const [id, m] of this.missiles)
      if (!live.has(id)) {
        m.group.removeFromParent();
        (m.glow.material as THREE.SpriteMaterial).dispose();
        this.missiles.delete(id);
      }

    // faróis dos silos (só os próprios) e anéis dos alvos (próprios e mísseis vindo contra nós)
    const silos = new Set<number>();
    const targets = new Set<number>();
    for (const l of air.launches) {
      if (l.owner === this.mySlot && (l.state === 'preparing' || l.state === 'armed')) silos.add(l.siloId);
      const mineOrIncoming = l.owner === this.mySlot || l.targetOwner === this.mySlot;
      if (mineOrIncoming && (l.state === 'preparing' || l.state === 'armed' || l.state === 'launching' || l.state === 'flight')) targets.add(l.id);
    }
    for (const id of silos)
      if (!this.beacons.has(id)) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffb000', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        sp.scale.setScalar(1.2);
        this.group.add(sp);
        this.beacons.set(id, sp);
      }
    for (const [id, sp] of this.beacons)
      if (!silos.has(id)) {
        sp.removeFromParent();
        (sp.material as THREE.SpriteMaterial).dispose();
        this.beacons.delete(id);
      }
    for (const l of air.launches)
      if (targets.has(l.id) && !this.targetRings.has(l.id)) {
        const r = ring(l.owner === this.mySlot ? '#ff7a4a' : '#ff3030', 0.85);
        r.visible = true;
        r.position.set(l.tx, 0.3, l.ty);
        this.group.add(r);
        this.targetRings.set(l.id, r);
      }
    for (const [id, r] of this.targetRings)
      if (!targets.has(id)) {
        r.removeFromParent();
        r.geometry.dispose();
        (r.material as THREE.Material).dispose();
        this.targetRings.delete(id);
      }
  }

  /**
   * Desenha nas vagas da base as aeronaves que existem de fato (até 4 por base, como o hangar), viradas para a pista:
   * o pátio mostra de relance quantas estão estacionadas. As que saem em missão ou ainda estão em produção somem dali.
   */
  private updateParked(list: AirView['aircraft']): void {
    const perBase = new Map<number, number>();
    const keep = new Set<number>();
    for (const a of list) {
      // os caças do porta-aviões já aparecem no convés do modelo do navio
      if (a.state === 'building' || a.state === 'mission' || a.carrier) continue;
      const n = perBase.get(a.baseId) ?? 0;
      const slot = AIRBASE_SLOTS[n];
      const at = this.posOf(a.baseId);
      if (!slot || !at) continue;
      perBase.set(a.baseId, n + 1);
      keep.add(a.id);
      // cargueiro: turboélice nas eras 1 e 2, o pesado de quatro motores a partir da Era Digital
      const kind: Kind = a.type === 'fighter' ? (a.gen >= 2 ? 'gripen' : 'fighter') : a.type === 'airlifter' ? 'airlifter' : a.type === 'transport' && this.era >= 3 ? 'transport2' : a.type;
      let p = this.parked.get(a.id);
      if (p && p.kind !== kind) {
        p.group.removeFromParent();
        p = undefined;
      }
      if (!p) {
        p = { group: meshes(model(kind), this.mySlot, true), kind };
        // trem de pouso: o avião parado assenta nas rodas
        const af = kind === 'drone' ? null : airframe(kind);
        if (af?.gear.body.getAttribute('position')) p.group.add(meshes(af.gear, this.mySlot, true));
        // bombardeiro no pátio já armado, com as bombas sob as asas
        if (kind === 'bomber') p.group.add(meshes(model('stores'), this.mySlot, true));
        // o bombardeiro e o cargueiro são maiores que a vaga de caça
        if (kind === 'bomber') p.group.scale.setScalar(0.65);
        // os cargueiros voam grandes; no pátio encolhem para caber na vaga sem encostar na vizinha
        else if (kind === 'transport') p.group.scale.setScalar(0.44);
        else if (kind === 'transport2' || kind === 'airlifter') p.group.scale.setScalar(0.34);
        else if (kind === 'drone') p.group.scale.setScalar(0.6);
        // no voo os caças são maiores; no pátio voltam ao tamanho da vaga
        else if (kind === 'fighter' || kind === 'gripen') p.group.scale.setScalar(1 / FIGHTER_SCALE);
        p.group.rotation.y = slot.heading;
        this.group.add(p.group);
        this.parked.set(a.id, p);
      }
      // com trem de pouso, a altura sai das rodas (pátio a 0,075); os modelos antigos seguem na altura de antes
      const af = p.kind === 'drone' ? null : airframe(p.kind as AirKind);
      p.group.position.set(at.x + slot.x, af?.gear.body.getAttribute('position') ? APRON_Y + af.anchors.gearDrop * p.group.scale.y : 0.24, at.y + slot.z);
    }
    for (const [id, p] of this.parked)
      if (!keep.has(id)) {
        p.group.removeFromParent();
        this.parked.delete(id);
      }
  }

  private rebuildPlanes(t: TrackedFlight, f: Flight): void {
    for (const pl of t.planes) this.disposePlane(pl, true);
    t.planes = [];
    const kind: Kind = f.kind === 'recon' ? 'recon' : f.plane === 'airlifter' ? 'airlifter' : f.plane === 'bomber' ? 'bomber' : f.gen >= 2 ? 'gripen' : 'fighter';
    // pesados de quatro motores: um brilho e uma trilha por bocal, balanço lento no ar
    const big = kind === 'bomber' || kind === 'airlifter';
    const m = model(kind);
    if (!m.body.boundingBox) m.body.computeBoundingBox();
    const bb = m.body.boundingBox!;
    const af = airframe(kind as AirKind);
    const tipZ = af.anchors.tipZ;
    const tail = af.anchors.nozzles.reduce((x, n) => Math.min(x, n[0]), 0);
    // bocais (o bombardeiro tem quatro: um brilho e uma trilha de condensação por motor)
    const NOZ = af.anchors.nozzles.map((n) => new THREE.Vector3(...n));
    t.ride = af.gear.body.getAttribute('position') ? RUNWAY_Y + af.anchors.gearDrop : 0.24;
    for (let i = 0; i < Math.min(4, f.count); i++) {
      const group = new THREE.Group();
      group.add(meshes(m, f.owner, false));
      let gear: THREE.Group | null = null;
      if (af.gear.body.getAttribute('position')) {
        gear = meshes(af.gear, f.owner, false);
        group.add(gear);
      }
      // brilho do motor atrás de cada avião
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffb46a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.position.set(big ? NOZ[0]!.x : tail, big ? NOZ[0]!.y : 0, big ? NOZ[0]!.z : 0);
      glow.scale.setScalar(big ? 0.3 : 0.45);
      group.add(glow);
      // bombardeiro: um brilho por bocal (quatro motores) e a carga de bombas sob as asas
      const nozzles: THREE.Sprite[] = [];
      let stores: THREE.Group | null = null;
      if (big) {
        for (const at of NOZ.slice(1)) {
          const sp = new THREE.Sprite(glow.material);
          sp.position.copy(at);
          sp.scale.setScalar(0.3);
          group.add(sp);
          nozzles.push(sp);
        }
        if (kind === 'bomber') {
          stores = meshes(model('stores'), f.owner, false);
          group.add(stores);
        }
      }
      // pós-combustor: o cone de chama dos caças (aceso na decolagem, no mergulho e no combate)
      let flame: THREE.Group | null = null;
      if (kind === 'fighter' || kind === 'gripen') {
        flame = flameMesh();
        flame.position.set(tail + 0.12, 0, 0);
        flame.visible = false;
        group.add(flame);
      }
      // luzes de navegação
      for (const [z, k] of [
        [-tipZ, 0],
        [tipZ, 1],
      ] as const) {
        const sp = new THREE.Sprite(navMaterial(k));
        sp.position.set(af.tipX, af.tipY + 0.02, z);
        sp.scale.setScalar(big ? 0.32 : 0.2);
        group.add(sp);
      }
      const strobe = new THREE.Sprite(navMaterial(2));
      strobe.position.set(...af.anchors.fin);
      strobe.scale.setScalar(big ? 0.55 : 0.38);
      group.add(strobe);
      this.group.add(group);
      // fitas: condensação dos motores internos no bombardeiro; vapor das pontas das asas no caça
      // bombardeiro: uma trilha de condensação por motor (quatro), que se junta em duas faixas largas mais atrás
      const ribbonAt = big ? NOZ.map((v) => v.clone().setX(v.x - 0.05)) : [new THREE.Vector3(bb.min.x * 0.2, 0, -tipZ), new THREE.Vector3(bb.min.x * 0.2, 0, tipZ)];
      const ribbons = ribbonAt.map(() => (big ? new Ribbon(6, 0.05, 0.75, [1, 1, 1], 0.42, 0.12) : new Ribbon(0.8, 0.035, 0.16, [1, 1, 1], 0.7)));
      for (const r of ribbons) this.group.add(r.mesh);
      const shadow = new THREE.Mesh(shadowGeometry(), shadowMaterial());
      shadow.renderOrder = 1;
      this.group.add(shadow);
      t.planes.push({ group, glow, prevLat: 0, prevAlt: 0, trailAcc: Math.random() * 0.1, flame, strobe, ribbons, ribbonAt, shadow, shadowSize: [(bb.max.x - bb.min.x) * 0.85, tipZ * 1.25], big, blink: Math.random() * 1.3, stores, nozzles, sway: Math.random() * 10, roll: 0, gear });
    }
  }

  private orphan(pl: Plane, owner: number): void {
    pl.group.visible = false;
    pl.shadow.visible = false;
    this.orphans.push({ pl, owner, age: 0 });
  }

  /** Descarta o avião; as fitas ficam no céu esmaecendo (`now`: some de uma vez, ex. troca de modelo). */
  private disposePlane(pl: Plane, now = false): void {
    pl.group.removeFromParent();
    pl.shadow.removeFromParent();
    for (const r of pl.ribbons) {
      if (now || r.empty) r.dispose();
      else this.fading.push(r);
    }
    pl.ribbons = [];
    (pl.glow.material as THREE.SpriteMaterial).dispose();
  }

  /**
   * Um quadro da esquadrilha: perseguição do centro do servidor com curvas de raio limitado,
   * altitude (decolagem, cruzeiro, mergulho de ataque, pouso) e a coreografia dos alas.
   */
  private frameSquadron(t: TrackedFlight, alpha: number, dt: number, T: number): void {
    const f = t.snap;
    t.t += dt;
    let cx: number;
    let cy: number;
    if (f.vx !== undefined && f.vy !== undefined) {
      // 22/11: o voo é uma reta conhecida; o centro segue a velocidade a partir do último snapshot, no relógio do
      // servidor (até 1,5 s sem notícia). O snapshot seguinte corrige, e a perseguição dos aviões suaviza a correção.
      const h = Math.max(0, Math.min(1.5, T - t.snapT));
      cx = t.curr.x + f.vx * h;
      cy = t.curr.y + f.vy * h;
    } else {
      cx = t.prev.x + (t.curr.x - t.prev.x) * alpha;
      cy = t.prev.y + (t.curr.y - t.prev.y) * alpha;
    }
    // velocidade do servidor, suavizada (some quando o jogo está pausado)
    if (t.lastC && dt > 0) t.speed += (Math.hypot(cx - t.lastC.x, cy - t.lastC.y) / dt - t.speed) * Math.min(1, dt * 3);
    t.lastC = (t.lastC ?? new THREE.Vector2()).set(cx, cy);
    const bomber = f.plane === 'bomber';
    const prof = FLIGHT_PROFILE[f.kind === 'recon' ? 'recon' : f.plane === 'airlifter' ? 'airlifter' : bomber ? 'bomber' : f.gen >= 2 ? 'gripen' : 'fighter'];
    // base do voo: a de um voo inimigo só vem quando está à vista do jogador (névoa no servidor)
    const hasBase = f.bx !== undefined && f.by !== undefined;
    const bx = f.bx ?? 0;
    const by = f.by ?? 0;
    if (!hasBase) t.takeoff = -1;
    // decolagem: o líder ainda corre na pista; o centro da esquadrilha espera na cabeceira oposta
    const n = t.planes.length;
    if (t.takeoff >= 0) {
      t.takeoff += dt;
      if (t.takeoff > TAKEOFF_ROLL + (n - 1) * TAKEOFF_GAP + 2.6) t.takeoff = -1;
    }
    const rolling = t.takeoff >= 0 && t.takeoff < TAKEOFF_ROLL;
    if (f.engaged && dt > 0) {
      // combate aéreo: o centro fica parado no servidor; a esquadrilha circula em volta dele,
      // as duas em sentidos opostos, cruzando-se a cada volta
      const dir = f.owner % 2 ? 1 : -1;
      const ang = t.t * DOGFIGHT_SPIN * dir + t.phase;
      cx += Math.cos(ang) * DOGFIGHT_ORBIT;
      cy += Math.sin(ang) * DOGFIGHT_ORBIT;
      t.speed += (DOGFIGHT_ORBIT * DOGFIGHT_SPIN * 1.1 - t.speed) * Math.min(1, dt * 2);
    }
    const dx = cx - t.pos.x;
    const dy = cy - t.pos.y;
    const dist = Math.hypot(dx, dy);
    let v = 0;
    if (rolling) {
      t.pos.set(bx + RUNWAY_X1, by + RUNWAY_Z);
      t.heading = 0;
      t.turn = 0;
      v = 5.9;
    } else if (dist > 40 && t.takeoff < 0) {
      // salto grande (entrou na tela, reconexão): reposiciona sem voar o caminho
      t.pos.set(cx, cy);
      t.heading = f.heading;
    } else if (t.speed > 0.05 || dist > 0.2) {
      // persegue um ponto um pouco à frente do centro, com raio de curva limitado
      const lead = 0.5;
      const ax = cx + Math.cos(f.heading) * t.speed * lead - t.pos.x;
      const ay = cy + Math.sin(f.heading) * t.speed * lead - t.pos.y;
      const want = Math.hypot(ax, ay) > 0.3 ? Math.atan2(ay, ax) : f.heading;
      v = Math.min(t.speed * 2.4 + 3, t.speed + dist * 1.3);
      // logo depois de sair do chão a curva é aberta (o avião ainda ganha velocidade)
      const maxTurn = Math.max(prof.turnMin, v / (TURN_RADIUS * prof.turnK)) * (t.takeoff >= 0 ? 0.45 : 1);
      const d = angDiff(want, t.heading);
      const step = Math.max(-maxTurn * dt, Math.min(maxTurn * dt, d));
      t.heading += step;
      t.turn += ((dt > 0 ? step / dt : 0) - t.turn) * Math.min(1, dt * 4);
      t.pos.x += Math.cos(t.heading) * v * dt;
      t.pos.y += Math.sin(t.heading) * v * dt;
    }
    // altitude: decolagem/pouso perto da base e mergulho perto do alvo
    const nearBase = hasBase ? smooth(1.5, AIRFIELD_RADIUS, Math.hypot(t.pos.x - bx, t.pos.y - by)) : 1;
    let dive = 0;
    if (f.kind === 'strike' && !bomber && f.tx !== undefined && f.ty !== undefined) {
      const dt2 = Math.hypot(t.pos.x - f.tx, t.pos.y - f.ty);
      dive = f.state === 'outbound' ? smooth(ATTACK_RADIUS, 4, dt2) : smooth(ATTACK_RADIUS * 0.8, 2, dt2);
    }
    const wantAlt = 0.35 + (ALTITUDE + (f.kind === 'recon' ? 1.5 : bomber ? 0.8 : f.plane === 'airlifter' || f.plane === 'transport' ? TRANSPORT_EXTRA : 0) - 0.35) * nearBase;
    const targetAlt = wantAlt + (DIVE_ALTITUDE - wantAlt) * dive * nearBase;
    const prevAlt = t.alt;
    if (rolling) t.alt = 0.3;
    else t.alt += (Math.max(targetAlt, t.takeoff >= 0 ? 0.3 + (t.takeoff - TAKEOFF_ROLL) * 1.6 : 0) - t.alt) * Math.min(1, dt * 1.6);
    const climb = dt > 0 ? (t.alt - prevAlt) / dt : 0;
    const groundSpeed = Math.max(4, t.speed, v);
    const pitch = Math.atan2(climb, groundSpeed) * prof.pitchGain;
    // curva coordenada: a inclinação vem da velocidade e da taxa de curva (tan φ = v·ω/g), com a rolagem limitada
    const maxBank = prof.maxBank;
    let bankWant = Math.max(-maxBank, Math.min(maxBank, Math.atan((t.turn * groundSpeed) / 5)));
    // corrida de bombardeio: asas niveladas e rumo firme sobre o alvo
    const run = bomber && f.kind === 'strike' && f.state === 'outbound' && f.tx !== undefined && f.ty !== undefined ? smooth(ATTACK_RADIUS * 1.2, ATTACK_RADIUS * 0.5, Math.hypot(t.pos.x - f.tx, t.pos.y - f.ty)) : 0;
    bankWant *= 1 - run * 0.85;
    // o pesado rola devagar (inércia); o caça responde rápido
    t.bank += (bankWant - t.bank) * Math.min(1, dt * prof.bankRate);
    // flares: na recuperação do mergulho de ataque e de vez em quando no combate aéreo
    if (f.plane === 'fighter') {
      if (dive > 0.85) t.flareArmed = true;
      else if (t.flareArmed && dive < 0.55) {
        t.flareArmed = false;
        t.planes.forEach((pl, i) => this.popFlares(pl.group, 5, i * 0.18));
      }
      if (f.engaged && t.t > t.nextFlare && t.planes.length) {
        t.nextFlare = t.t + 2.5 + Math.random() * 3;
        this.popFlares(t.planes[Math.floor(Math.random() * t.planes.length)]!.group, 4, 0);
      }
    }
    const fwdX = Math.cos(t.heading);
    const fwdY = Math.sin(t.heading);
    // lado direito no plano do mapa (+z do modelo)
    const rgtX = -fwdY;
    const rgtY = fwdX;
    // chegada: a esquadrilha alinha com a pista (no sentido de onde vem), desce em fila e pousa um atrás do outro
    const toBase = Math.hypot(cx - bx, cy - by);
    const landK = hasBase && f.state === 'returning' && t.takeoff < 0 && !f.engaged ? smooth(LAND_RADIUS, 0, toBase) : 0;
    if (landK <= 0) t.landDir = 0;
    else if (t.landDir === 0) t.landDir = t.pos.x - bx < 0 ? 1 : -1;
    const cruise = prof.sway * nearBase * (1 - dive);
    const spread = bomber ? 2.5 : f.plane === 'airlifter' ? 3.4 : f.kind === 'recon' ? 1 : FIGHTER_SCALE;
    // potência do motor (pós-combustor dos caças): decolagem, subida, mergulho e combate
    const thrBase = Math.max(t.takeoff >= 0 ? 1 : 0, dive * 0.9, f.engaged ? 0.85 : 0, Math.min(1, Math.max(0, climb) * 0.5));
    for (let i = 0; i < n; i++) {
      const pl = t.planes[i]!;
      const [back, side] = FORMATION[i]!;
      const tt = t.t + t.phase;
      let lat = side * spread;
      let along = back * spread;
      let up = i * 0.12;
      // turbulência leve: cada ala oscila pouco e devagar em volta do seu lugar (formação firme, sem acrobacias)
      if (i > 0) {
        lat += 0.12 * Math.sin(tt * 0.8 + i * 1.7) * cruise;
        up += 0.08 * Math.sin(tt * 1.1 + i * 2.3) * cruise;
        along += 0.1 * Math.sin(tt * 0.6 + i * 0.9) * cruise;
      }
      // ataque: a formação vira fila e os aviões mergulham um atrás do outro
      lat *= 1 - dive;
      along = along * (1 - dive) - i * 2.2 * dive;
      up = up * (1 - dive) + i * 0.5 * dive;
      // decolagem/pouso: fila indiana sobre a pista
      lat *= nearBase;
      along = along * nearBase - i * 1.6 * spread * (1 - nearBase);
      let x = t.pos.x + fwdX * along + rgtX * lat;
      let y = t.pos.y + fwdY * along + rgtY * lat;
      let alt = t.alt + up * nearBase;
      let yaw = t.heading;
      let pitchI = pitch;
      let rollI = t.bank;
      let thr = thrBase;
      if (t.takeoff >= 0) {
        // corrida na pista, um avião de cada vez: acelera, levanta o nariz e sai do chão; depois se junta à formação
        const tr = t.takeoff - i * TAKEOFF_GAP;
        const g = this.ground(bx, by);
        const acc = (2 * (RUNWAY_X1 - RUNWAY_X0)) / (TAKEOFF_ROLL * TAKEOFF_ROLL);
        let rx: number;
        let ralt: number;
        let rp = 0;
        if (tr < 0) {
          // na fila da cabeceira, motor acelerando
          rx = RUNWAY_X0 - (i >= 2 ? 0.5 : 0);
          ralt = t.ride + g;
          thr = 0.3;
        } else if (tr < TAKEOFF_ROLL) {
          rx = RUNWAY_X0 + 0.5 * acc * tr * tr;
          const lift = smooth(TAKEOFF_ROLL * 0.7, TAKEOFF_ROLL, tr);
          ralt = t.ride + g + lift * 0.35;
          rp = 0.22 * lift;
          thr = 1;
        } else {
          const e = tr - TAKEOFF_ROLL;
          rx = RUNWAY_X1 + acc * TAKEOFF_ROLL * e;
          ralt = t.ride + 0.35 + g + 1.5 * e;
          rp = 0.28;
          thr = 1;
        }
        const rz = RUNWAY_Z + (i % 2 ? 0.35 : -0.35) * (tr < TAKEOFF_ROLL ? 1 : 0);
        const w = smooth(TAKEOFF_ROLL, TAKEOFF_ROLL + 2.4, tr);
        x = bx + rx + (x - (bx + rx)) * w;
        y = by + rz + (y - (by + rz)) * w;
        alt = ralt + (alt - ralt) * w;
        yaw = angDiff(t.heading, 0) * w;
        pitchI = rp + (pitch - rp) * w;
        rollI *= w;
      }
      if (landK > 0) {
        // aproximação final e pouso: cada avião um pouco atrás do anterior na mesma rampa
        const k = Math.max(0, landK - i * 0.1);
        const dir = t.landDir;
        const xr = LAND_FROM + (RUNWAY_X1 - 0.4 - LAND_FROM) * k;
        const touch = (RUNWAY_X0 - LAND_FROM) / (RUNWAY_X1 - 0.4 - LAND_FROM);
        const g = this.ground(bx, by);
        const glide = Math.min(1, k / touch);
        // rampa de descida com arredondamento no fim (flare)
        const ralt = k < touch ? t.ride + g + (ALTITUDE * 0.55 - t.ride) * (1 - glide) ** 1.6 : t.ride + g;
        const rx = bx + dir * xr;
        const ry = by + RUNWAY_Z + (i % 2 ? 0.35 : -0.35) * smooth(touch, 1, k);
        const w = smooth(0, 0.45, k);
        x += (rx - x) * w;
        y += (ry - y) * w;
        alt += (ralt - alt) * w;
        const runwayYaw = dir > 0 ? 0 : Math.PI;
        yaw += angDiff(runwayYaw, yaw) * w;
        // nariz um pouco para cima na final, mais no arredondamento; na pista, quase nivelado
        const flare = k < touch ? 0.05 + 0.1 * smooth(touch * 0.75, touch, k) : 0.04;
        pitchI += (flare - pitchI) * w;
        rollI *= 1 - w;
        thr = Math.min(thr, 0.15);
      }
      if (pl.big && t.takeoff < 0) {
        // avião pesado no ar: sobe e desce devagar na turbulência, balança pouco nas asas e o nariz atrasa na curva
        const sw = this.time * 0.55 + pl.sway;
        alt += 0.1 * Math.sin(sw) * nearBase + 0.04 * Math.sin(sw * 2.3 + 1.1) * nearBase;
        rollI += 0.035 * Math.sin(sw * 0.8 + 2) * nearBase;
        pitchI += 0.015 * Math.cos(sw) * nearBase;
        yaw -= t.turn * 0.06;
      }
      const latVel = dt > 0 ? (lat - pl.prevLat) / dt : 0;
      pl.prevLat = lat;
      pl.prevAlt = alt;
      pl.group.position.set(x, alt, y);
      // guinada, depois arfagem, depois rolagem (inclina para dentro das curvas e das trocas de posição)
      // rolagem em cascata: o líder rola primeiro e cada ala acompanha um instante depois
      pl.roll += (rollI - pl.roll) * Math.min(1, dt * (i === 0 ? 6 : 6 / (1 + i * 0.6)));
      pl.group.rotation.set(pl.roll + Math.max(-0.35, Math.min(0.35, latVel * (pl.big ? 0.12 : 0.25))), -yaw, pitchI, 'YZX');
      // bombas sob as asas só na ida; na volta a esquadrilha já despejou a carga
      if (pl.stores) pl.stores.visible = f.state === 'outbound';
      // motor: brilho e chama do pós-combustor crescem com a potência, com tremulação
      const glowMat = pl.glow.material as THREE.SpriteMaterial;
      glowMat.opacity = (pl.big ? 0.32 + thr * 0.3 : 0.45 + thr * 0.4) + Math.random() * 0.2;
      glowMat.color.set(thr > 0.6 && !pl.big ? '#ffd2a0' : '#ffb46a');
      pl.glow.scale.setScalar((pl.big ? 0.26 + thr * 0.12 : 0.38 + thr * 0.35) + Math.random() * 0.06);
      for (const nz of pl.nozzles) nz.scale.setScalar(pl.glow.scale.x * (0.92 + Math.random() * 0.16));
      if (pl.flame) {
        pl.flame.visible = thr > 0.2;
        if (pl.flame.visible) pl.flame.scale.set((0.1 + thr * 0.26) * (0.85 + Math.random() * 0.3), 0.36, 0.36);
      }
      // estroboscópio: dois piscos rápidos a cada 1,3 s
      const ph = (this.time + pl.blink) % 1.3;
      pl.strobe.visible = ph < 0.05 || (ph > 0.14 && ph < 0.19);
      // sombra no chão, mais larga e mais fraca com a altura
      const gy = this.ground(x, y);
      const h = Math.max(0, alt - gy);
      // trem de pouso: baixado perto do chão (corrida e pouso), recolhido no ar
      if (pl.gear) pl.gear.visible = h < t.ride + 0.45;
      pl.shadow.position.set(x, gy + 0.06, y);
      pl.shadow.rotation.y = -yaw;
      // o sol está longe: a sombra não cresce com a altura, só fica um pouco mais difusa (um pouco maior)
      const sk = 1 + h * 0.02;
      pl.shadow.visible = h < 14;
      pl.shadow.scale.set(pl.shadowSize[0] * sk, 1, pl.shadowSize[1] * sk);
      // fitas: condensação contínua dos bombardeiros acima de 5 de altitude; vapor nas pontas das asas dos caças só sob
      // carga (curva fechada, recuperação do mergulho, combate)
      const pull = dive > 0.3 && climb > 0.6 ? 0.6 : 0;
      const g = Math.min(1, Math.abs(t.bank) * 0.9 + pull + (f.engaged ? 0.35 : 0));
      const strength = (pl.big ? smooth(4.5, 6.5, alt) : smooth(0.45, 0.85, g)) * (1 - landK);
      pl.group.updateMatrixWorld();
      for (let k = 0; k < pl.ribbons.length; k++) {
        tmpRib.copy(pl.ribbonAt[k]!).applyMatrix4(pl.group.matrixWorld);
        pl.ribbons[k]!.step(dt, tmpRib, strength);
      }
      // fumaça leve dos motores só com o pós-combustor aceso (o rastro de cruzeiro fica com as fitas)
      if (alt > 1 && thr > 0.5 && !pl.big) {
        pl.trailAcc += dt;
        if (pl.trailAcc > 0.09) {
          pl.trailAcc = 0;
          const tail = new THREE.Vector3(-1, 0, 0).applyEuler(pl.group.rotation).multiplyScalar(1.1).add(pl.group.position);
          this.emit(tail, { life: 0.8 + dive * 0.5, size0: 0.16, size1: 0.8, peak: 0.25 + dive * 0.2, tone: 1 });
        }
      }
    }
  }

  /** Solta `count` flares do avião em leque para trás e para baixo, depois de `delay` segundos. */
  private popFlares(from: THREE.Object3D, count: number, delay: number): void {
    const fwd = new THREE.Vector3(1, 0, 0).applyEuler(from.rotation);
    const rgt = new THREE.Vector3(0, 0, 1).applyEuler(from.rotation);
    for (let i = 0; i < count; i++) {
      const fl = this.flares[this.flareNext]!;
      this.flareNext = (this.flareNext + 1) % this.flares.length;
      const side = (i % 2 ? 1 : -1) * (0.8 + Math.random() * 1.6);
      fl.sprite.position.copy(from.position).addScaledVector(fwd, -0.5);
      fl.vel.copy(fwd).multiplyScalar(1.5 + Math.random()).addScaledVector(rgt, side).add(new THREE.Vector3(0, 0.8 + Math.random() * 0.8, 0));
      fl.age = -delay - i * 0.07;
      fl.life = 1.4 + Math.random() * 0.6;
      fl.smokeAcc = 0;
      fl.sprite.visible = false;
    }
  }

  private frameFlares(dt: number): void {
    for (const fl of this.flares) {
      if (fl.age >= fl.life) continue;
      fl.age += dt;
      if (fl.age < 0) continue;
      if (fl.age >= fl.life) {
        fl.sprite.visible = false;
        continue;
      }
      fl.sprite.visible = true;
      fl.vel.y -= 3.2 * dt;
      fl.vel.multiplyScalar(Math.max(0, 1 - dt * 0.9));
      fl.sprite.position.addScaledVector(fl.vel, dt);
      const k = fl.age / fl.life;
      fl.sprite.scale.setScalar((0.55 - k * 0.25) * (0.8 + Math.random() * 0.4));
      fl.sprite.material.opacity = 1 - k * k;
      fl.smokeAcc += dt;
      if (fl.smokeAcc > 0.05) {
        fl.smokeAcc = 0;
        this.emit(fl.sprite.position, { life: 1.3, size0: 0.12, size1: 0.6, peak: 0.55 * (1 - k), tone: 1.05 });
      }
    }
  }

  /** Raio de ação (base ou silo) e alvo marcado durante a escolha de alvo. */
  setTargeting(range: { x: number; y: number; r: number } | null, aim: { x: number; y: number; r: number } | null): void {
    this.rangeRing.visible = !!range;
    if (range) {
      this.rangeRing.position.set(range.x, 0.35, range.y);
      if (this.rangeRing.scale.x !== range.r) {
        // espessura fixa (~0,6 unidade) qualquer que seja o raio de ação
        this.rangeRing.geometry.dispose();
        this.rangeRing.geometry = new THREE.RingGeometry(1 - 0.6 / range.r, 1, 128);
        this.rangeRing.scale.setScalar(range.r);
      }
    }
    this.aimRing.visible = !!aim;
    if (aim) {
      this.aimRing.position.set(aim.x, 0.4, aim.y);
      this.aimRing.scale.setScalar(aim.r);
    }
  }

  frame(alpha: number, dt: number, paused = false): void {
    this.time += dt;
    this.frameDrones(dt);
    const T = this.advancePredictClock(paused);
    for (const t of this.flights.values()) this.frameSquadron(t, alpha, dt, T);
    for (const m of this.missiles.values()) {
      const l = m.snap;
      // 22/11: com o início e a duração da fase, o progresso sai do relógio estimado do servidor (contínuo); sem eles
      // (servidor antigo), a interpolação do progress arredondado de cada snapshot
      const k = l.at !== undefined && l.dur ? Math.max(0, Math.min(1, (T * TICK_RATE - l.at) / l.dur)) : Math.min(1, m.prev + (m.curr - m.prev) * alpha);
      if (l.state === 'preparing' || l.state === 'armed') this.frameStanding(m, l, l.state === 'armed' ? 1 : k, dt);
      else if (l.state === 'launching') this.frameLaunching(m, l, k, dt);
      else this.frameFlight(m, l, k, dt);
    }
    this.framePuffs(dt);
    this.frameFlares(dt);
    this.frameBursts();
    this.frameShots(dt);
    this.frameBombs(dt);
    this.frameWrecks(dt);
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const r = this.fading[i]!;
      r.step(dt, tmpRib, 0);
      if (r.empty) {
        r.dispose();
        this.fading.splice(i, 1);
      }
    }
    for (const [id, sp] of this.beacons) {
      const p = this.posOf(id);
      if (!p) continue;
      const armed = this.launches.some((l) => l.siloId === id && l.state === 'armed');
      sp.position.set(p.x + 0.75, 0.95, p.y + 0.75);
      const mat = sp.material as THREE.SpriteMaterial;
      mat.color.set(armed ? '#ff2a1a' : '#ffb000');
      mat.opacity = armed ? (Math.sin(this.time * 9) > 0 ? 1 : 0.15) : 0.45 + Math.sin(this.time * 3) * 0.4;
    }
    for (const r of this.targetRings.values()) {
      const pulse = 1 + 0.25 * Math.sin(this.time * 5);
      r.scale.setScalar(4 * pulse);
      (r.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.35 * Math.sin(this.time * 5);
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]!;
      w.age += dt;
      const k = Math.min(1, w.age / 0.8);
      w.mesh.scale.setScalar(0.5 + w.radius * 1.6 * k);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      if (k >= 1) {
        w.mesh.removeFromParent();
        w.mesh.geometry.dispose();
        (w.mesh.material as THREE.Material).dispose();
        this.waves.splice(i, 1);
      }
    }
    if (this.aimRing.visible) (this.aimRing.material as THREE.MeshBasicMaterial).opacity = 0.6 + 0.3 * Math.sin(this.time * 6);
  }

  /**
   * Míssil pesado no abastecimento: o elevador o traz do fundo do silo até ficar de pé entre as
   * torres (primeiros 45%); depois o propelente criogênico solta vapor branco pelos respiros, que
   * escorre e se espalha. Armado, o vapor continua em lufadas mais espaçadas.
   */
  private frameStanding(m: TrackedMissile, l: Launch, k: number, dt: number): void {
    const len = (MISSILE2_BASE + 0.83) * MISSILE2_SCALE;
    // a tampa do silo abre primeiro; o elevador só sobe depois
    const rise = smooth(0.16, 0.55, k);
    const base = -len + (len + 0.3) * rise;
    m.group.position.set(l.fx, base + MISSILE2_BASE * MISSILE2_SCALE, l.fy + 0.1);
    m.group.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    m.flame.visible = false;
    m.glow.visible = false;
    if (rise < 1) return;
    m.trailAcc += dt;
    const every = k >= 1 ? 0.28 : 0.1;
    if (m.trailAcc > every) {
      m.trailAcc = 0;
      const side = Math.random() < 0.5 ? -1 : 1;
      const h = 0.3 + (0.35 + Math.random() * 0.45) * len;
      this.emit(tmpA.set(l.fx + side * 0.2, h, l.fy + 0.1 + (Math.random() - 0.5) * 0.3), {
        life: 2.2 + Math.random(),
        size0: 0.35,
        size1: 1.6 + Math.random(),
        peak: 0.55,
        tone: 1.05,
        vx: side * (0.5 + Math.random() * 0.5),
        vy: -0.35,
        vz: (Math.random() - 0.5) * 0.4,
      });
    }
  }

  /**
   * Contagem final (3 s): o míssil sobe devagar na boca do silo, de pé; vapor escapa rente ao
   * chão e, no último segundo, a base acende (pré-ignição). O pesado já está de pé na torre: a
   * pré-ignição começa antes, com mais fumaça e luz, e a estrutura treme.
   */
  private frameLaunching(m: TrackedMissile, l: Launch, k: number, dt: number): void {
    if (l.cruise) {
      this.frameCruiseLaunch(m, l, k, dt);
      return;
    }
    if (l.gen >= 2) {
      const len = (MISSILE2_BASE + 0.83) * MISSILE2_SCALE;
      const pre = Math.max(0, (k - 0.35) / 0.65);
      const shake = pre * pre * 0.05;
      m.group.position.set(l.fx + (Math.random() - 0.5) * shake, 0.3 + MISSILE2_BASE * MISSILE2_SCALE + pre * pre * 0.5, l.fy + 0.1 + (Math.random() - 0.5) * shake);
      m.group.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
      m.flame.visible = pre > 0;
      m.flame.scale.set(0.4 + pre * 0.9 * (0.8 + Math.random() * 0.4), 1 + pre * 0.6, 1 + pre * 0.6);
      m.glow.visible = pre > 0;
      m.glow.scale.setScalar(1 + pre * 3.2);
      (m.glow.material as THREE.SpriteMaterial).opacity = pre;
      m.trailAcc += dt;
      if (m.trailAcc > 0.04) {
        m.trailAcc = 0;
        // o jato bate no defletor e sai em leque pela frente, rolando pelo chão
        for (let i = 0; i < (pre > 0 ? 2 : 1); i++) {
          const a = Math.PI / 2 + (Math.random() - 0.5) * 2.2;
          const v = 1.6 + Math.random() * 1.6 + pre * 4;
          this.emit(tmpA.set(l.fx, 0.3, l.fy + 0.6), { life: 2 + pre * 2, size0: 1, size1: 3.6 + pre * 3.5, peak: 0.75, tone: 1, vx: Math.cos(a) * v, vy: 0.3 + pre * 1.2, vz: Math.sin(a) * v });
        }
        if (pre === 0) this.emit(tmpA.set(l.fx + 0.2, 0.3 + len * 0.6, l.fy + 0.1), { life: 1.8, size0: 0.35, size1: 1.4, peak: 0.45, tone: 1.05, vx: 0.6, vy: -0.3 });
      }
      // flare de lente do silo: pico forte na ignição (o `LensFlares` dá o tranco inicial)
      if (pre > 0) this.effects.flares.feed(`silo:${l.id}`, 'silo', tmpA.set(l.fx, 0.9, l.fy), Math.min(1, pre * 1.4));
      if (pre > 0) {
        m.lightAcc += dt;
        if (m.lightAcc > 0.12) {
          m.lightAcc = 0;
          this.effects.light(tmpA.set(l.fx, 1, l.fy), '#ffc27a', 80 + pre * 220, 22, 0.18);
        }
      }
      return;
    }
    m.group.position.set(l.fx, -0.4 + k * 1.3, l.fy + 0.1);
    m.group.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    const pre = Math.max(0, (k - 0.65) / 0.35);
    m.flame.visible = pre > 0;
    m.flame.scale.set(0.3 + pre * 0.6 * (0.8 + Math.random() * 0.4), 1 + pre, 1 + pre);
    m.glow.visible = pre > 0;
    m.glow.scale.setScalar(1 + pre * 2.5);
    (m.glow.material as THREE.SpriteMaterial).opacity = pre;
    m.trailAcc += dt;
    if (m.trailAcc > 0.06) {
      m.trailAcc = 0;
      const a = Math.random() * Math.PI * 2;
      const v = 1.4 + Math.random() * 1.4 + pre * 2;
      this.emit(tmpA.set(l.fx, 0.25, l.fy + 0.1), { life: 1.6 + pre, size0: 0.8, size1: 3 + pre * 2.5, peak: 0.7, tone: 1, vx: Math.cos(a) * v, vy: 0.4 + pre, vz: Math.sin(a) * v });
    }
    if (pre > 0) this.effects.flares.feed(`silo:${l.id}`, 'silo', tmpA.set(l.fx, 0.6, l.fy), Math.min(1, pre * 1.2));
    if (pre > 0) {
      m.lightAcc += dt;
      if (m.lightAcc > 0.15) {
        m.lightAcc = 0;
        this.effects.light(tmpA.set(l.fx, 0.8, l.fy), '#ffb36b', 40 + pre * 120, 14, 0.2);
      }
    }
  }

  /**
   * Voo: chama tremulando, rastro contínuo de fumaça (uma partícula a cada ~0,3 unidade
   * percorrida, que se alarga e fica no ar alguns segundos), luz do motor sobre o chão e, na
   * descida final, o brilho branco da reentrada.
   */
  /**
   * Saída do submarino (03/11): o míssil sobe do tubo por baixo d'água, rompe a superfície num borrifo com anel de
   * espuma e vapor e só então acende o propulsor (na água, nada de chama).
   */
  private frameCruiseLaunch(m: TrackedMissile, l: Launch, k: number, dt: number): void {
    const y = -1.4 + k * 2.2;
    m.group.position.set(l.fx, y, l.fy);
    m.group.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    const above = y > -0.2;
    if (above && !m.surfaced) {
      m.surfaced = true;
      this.splash(l.fx, l.fy);
    }
    m.flame.visible = above;
    m.flame.scale.set(0.5 + Math.random() * 0.3, 1, 1);
    m.glow.visible = above;
    (m.glow.material as THREE.SpriteMaterial).opacity = above ? 0.9 : 0;
    m.trailAcc += dt;
    if (m.trailAcc > 0.05) {
      m.trailAcc = 0;
      // bolhas e vapor subindo onde o míssil vai sair
      this.emit(tmpA.set(l.fx + (Math.random() - 0.5) * 0.6, -0.15, l.fy + (Math.random() - 0.5) * 0.6), { life: 1.2, size0: 0.4, size1: 1.4, peak: 0.5, tone: 1.15, vy: 0.6 });
    }
  }

  /** Borrifo da saída: coluna de água, anel de espuma rente ao mar e vapor. */
  private splash(x: number, z: number): void {
    // a água sente a saída (14/12): anel, domo e espuma na superfície, no mesmo lugar do borrifo
    waterField.fx?.splash(x, z, 'large');
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const v = 2.2 + Math.random() * 1.2;
      this.emit(tmpA.set(x, -0.15, z), { life: 1.4, size0: 0.5, size1: 1.8, peak: 0.85, tone: 1.2, vx: Math.cos(a) * v, vy: 0.4, vz: Math.sin(a) * v });
    }
    for (let i = 0; i < 8; i++)
      this.emit(tmpA.set(x + (Math.random() - 0.5) * 0.4, 0, z + (Math.random() - 0.5) * 0.4), { life: 1.1, size0: 0.35, size1: 1.1, peak: 0.9, tone: 1.25, vy: 3 + Math.random() * 2.5 });
    this.effects.light(tmpA.set(x, 0.8, z), '#ffd29a', 60, 10, 0.25);
  }

  /**
   * Voo de cruzeiro (03/11): sobe na vertical, solta o propulsor, faz a curva e segue baixo, rente ao mar e ao terreno,
   * até mergulhar no alvo no fim. Rastro fino e claro.
   */
  private frameCruiseFlight(m: TrackedMissile, l: Launch, k: number, dt: number): void {
    const pos = cruisePoint(l, k, tmpA);
    const ahead = cruisePoint(l, Math.min(1, k + 0.006), tmpB);
    const dir = ahead.sub(pos);
    if (dir.lengthSq() > 1e-8) m.group.quaternion.setFromUnitVectors(AXIS, dir.normalize());
    m.group.position.copy(pos);
    if (m.booster && k >= CRUISE_BOOST) {
      // propulsor solto: some com um sopro de fumaça
      m.booster.removeFromParent();
      m.booster = undefined;
      this.emit(pos.clone(), { life: 1.6, size0: 0.6, size1: 2.2, peak: 0.8, tone: 0.95, vy: -0.6 });
    }
    m.flame.visible = true;
    m.flame.scale.set((m.booster ? 1.1 : 0.55) * (0.8 + Math.random() * 0.4), m.booster ? 1.1 : 0.7, m.booster ? 1.1 : 0.7);
    m.glow.visible = true;
    m.glow.scale.setScalar(m.booster ? 1.6 : 0.9);
    (m.glow.material as THREE.SpriteMaterial).opacity = 0.75;
    const tail = pos.clone().addScaledVector(dir, -0.8 * m.group.scale.x);
    if (!m.last) m.last = tail.clone();
    const steps = Math.min(10, Math.floor(m.last.distanceTo(tail) / 0.35));
    for (let i = 1; i <= steps; i++)
      this.emit(m.last.clone().lerp(tail, i / steps), { life: m.booster ? 2.6 : 1.6, size0: m.booster ? 0.6 : 0.3, size1: m.booster ? 2.6 : 1.3, peak: m.booster ? 0.75 : 0.45, tone: 1.05 });
    if (steps) m.last.copy(tail);
    void dt;
  }

  private frameFlight(m: TrackedMissile, l: Launch, k: number, dt: number): void {
    if (l.cruise) {
      this.frameCruiseFlight(m, l, k, dt);
      return;
    }
    const pos = missilePoint(l, k, tmpA);
    const ahead = missilePoint(l, Math.min(1, k + 0.004), tmpB);
    // o pesado sai de pé da torre (centro mais alto): a diferença some no começo da subida
    if (l.gen >= 2) {
      const lift = 1.7 * Math.pow(1 - Math.min(1, k * 8), 2);
      pos.y += lift;
      ahead.y += 1.7 * Math.pow(1 - Math.min(1, (k + 0.004) * 8), 2);
    }
    const dir = ahead.sub(pos);
    if (dir.lengthSq() > 1e-8) m.group.quaternion.setFromUnitVectors(AXIS, dir.normalize());
    m.group.position.copy(pos);
    const reentry = Math.max(0, (k - 0.8) / 0.2);
    const flicker = 0.8 + Math.random() * 0.45;
    m.flame.visible = true;
    m.flame.scale.set((1.3 - reentry * 0.6) * flicker, 1.15, 1.15);
    m.glow.visible = true;
    m.glow.scale.setScalar(1.6 + reentry * 1.8 + Math.random() * 0.3);
    const gm = m.glow.material as THREE.SpriteMaterial;
    gm.color.set(reentry > 0 ? '#fff1d6' : '#ffb36b');
    // o flare acompanha a subida e se apaga conforme o míssil se afasta (some de vez antes do meio do voo)
    const climb = 1 - Math.min(1, k / 0.3);
    if (climb > 0) this.effects.flares.feed(`silo:${l.id}`, 'silo', m.glow.getWorldPosition(tmpC), climb * climb);
    gm.opacity = 0.8 + Math.sin(this.time * 40) * 0.2;
    // rastro por distância percorrida: contínuo mesmo com quadros lentos
    const tail = pos.clone().addScaledVector(dir, -0.9 * m.group.scale.x);
    if (!m.last) m.last = tail.clone();
    const gap = m.last.distanceTo(tail);
    const steps = Math.min(12, Math.floor(gap / 0.3));
    for (let i = 1; i <= steps; i++) {
      const at = m.last.clone().lerp(tail, i / steps);
      const heavy = l.gen >= 2 ? 1.45 : 1;
      this.emit(at, { life: (3.6 + Math.random()) * heavy, size0: 0.7 * heavy, size1: 3.6 * heavy, peak: 0.8 * (1 - reentry * 0.4), tone: 0.9, vx: 0.5, vy: 0.15, vz: 0.2 });
    }
    if (steps > 0) m.last.copy(tail);
    m.lightAcc += dt;
    if (m.lightAcc > 0.12) {
      m.lightAcc = 0;
      this.effects.light(pos, reentry > 0 ? '#ffe9c8' : '#ffb36b', l.gen >= 2 ? 120 : 70, l.gen >= 2 ? 26 : 18, 0.16);
    }
  }

  /** Anima o rastro: cada partícula se alarga, sobe um pouco com o vento e esmaece. */
  private framePuffs(dt: number): void {
    for (const p of this.puffs) {
      if (!p.sprite.visible) continue;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.sprite.visible = false;
        continue;
      }
      p.sprite.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 1.5));
      p.sprite.scale.setScalar(p.size0 + (p.size1 - p.size0) * Math.pow(t, 0.5));
      const mat = p.sprite.material;
      const c = p.tone * (0.92 - t * 0.12);
      mat.color.setRGB(c, c * 0.985, c * 0.96);
      mat.opacity = Math.min(1, t * 12) * Math.pow(1 - t, 1.6) * p.peak;
      mat.rotation += dt * 0.25;
    }
  }

  /** Aviões em voo (posição no mundo) de uma missão; vazio se ela não está à vista. */
  private planesOf(missionId: number): THREE.Group[] {
    return this.flights.get(missionId)?.planes.map((p) => p.group) ?? [];
  }

  /**
   * Um disparo do combate aéreo: rajada de traçantes de um avião da esquadrilha atiradora até um
   * avião da outra (ou entre os centros, se uma delas não está à vista).
   */
  dogfightShot(e: { missionId: number; targetMissionId: number; from: { x: number; y: number }; to: { x: number; y: number }; kill: boolean }): void {
    const shooters = this.planesOf(e.missionId);
    const victims = this.planesOf(e.targetMissionId);
    const shooter = shooters.length ? shooters[Math.floor(Math.random() * shooters.length)]! : null;
    const victim = victims.length ? victims[Math.floor(Math.random() * victims.length)]! : null;
    // rajada do canhão: ~16 traçantes em ~1 s saindo do nariz do atirador, que acompanham os dois aviões em movimento
    this.bursts.push({ shooter, from: new THREE.Vector3(e.from.x, ALTITUDE, e.from.y), victim, to: new THREE.Vector3(e.to.x, ALTITUDE, e.to.y), next: this.time, left: 16, kill: e.kill });
  }

  private frameBursts(): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]!;
      if (this.time < b.next) continue;
      b.next = this.time + 0.06;
      b.left--;
      const from = b.shooter?.parent ? b.shooter.position : b.from;
      if (b.ground) {
        // rasante: cada tiro cai um pouco mais à frente na linha, levantando terra
        const g = b.ground;
        const k = 1 - b.left / 18;
        const hitAt = g.start.clone().addScaledVector(g.dir, g.len * k).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.05, (Math.random() - 0.5) * 0.5));
        const gdir = tmpB.copy(hitAt).sub(from).normalize();
        const muzzle = from.clone().addScaledVector(gdir, 0.9);
        this.effects.tracer(muzzle, hitAt, false);
        if (b.left % 3 === 0) this.effects.muzzleFlash(muzzle, gdir, 0.3);
        if (b.left % 2 === 0) g.dust(hitAt);
        if (b.left <= 0) this.bursts.splice(i, 1);
        continue;
      }
      const to = b.victim?.parent ? b.victim.position : b.to;
      const dir = tmpB.copy(to).sub(from).normalize();
      // o tiro sai na direção do nariz, puxado para o alvo (o atirador está mirando com o avião)
      if (b.shooter?.parent) dir.lerp(new THREE.Vector3(1, 0, 0).applyEuler(b.shooter.rotation), 0.35).normalize();
      const nose = from.clone().addScaledVector(dir, 0.85);
      const reach = Math.min(18, from.distanceTo(to) + 2);
      const hit = b.kill && b.left < 4;
      const end = hit ? to.clone() : nose.clone().addScaledVector(dir, reach).add(new THREE.Vector3((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9));
      this.effects.tracer(nose, end, false);
      if (b.left % 3 === 0) this.effects.muzzleFlash(nose, dir, 0.3);
      if (hit) this.effects.flash(to, 0.5, '#ffd38a', 0.12);
      if (b.left <= 0) this.bursts.splice(i, 1);
    }
  }

  // ------------------------------------------------------------------ drones de ataque

  private updateDrones(list: DroneView[]): void {
    const seen = new Set<number>();
    for (const d of list) {
      seen.add(d.id);
      const p = new THREE.Vector3(d.x, d.alt, d.y);
      let t = this.drones.get(d.id);
      if (!t) {
        const group = meshes(model('drone'), d.owner, false);
        const prop = meshes(model('droneProp'), d.owner, false);
        prop.position.set(DRONE_PROP_X - 0.04, 0, 0);
        group.add(prop);
        this.group.add(group);
        const shadow = new THREE.Mesh(shadowGeometry(), shadowMaterial());
        shadow.renderOrder = 1;
        this.group.add(shadow);
        const hint = ring('#7fd4ff', 0.85, 0.12);
        this.group.add(hint);
        t = {
          snap: d,
          prev: p.clone(),
          curr: p.clone(),
          prevHeading: d.heading,
          currHeading: d.heading,
          group,
          prop,
          shadow,
          hint,
          bank: 0,
          pitch: 0,
          pos: p.clone(),
          heading: d.heading,
          buf: [],
        };
        this.drones.set(d.id, t);
      } else {
        t.prev.copy(t.curr);
        t.curr.copy(p);
        t.prevHeading = t.currHeading;
        t.currHeading = d.heading;
        t.snap = d;
      }
      const st = this.droneClock.server;
      const last = t.buf[t.buf.length - 1];
      if (!last || st > last.t) t.buf.push({ t: st, x: p.x, y: p.y, z: p.z, h: d.heading });
      while (t.buf.length > 2 && st - t.buf[0]!.t > 1.5) t.buf.shift();
    }
    for (const [id, t] of this.drones)
      if (!seen.has(id)) {
        t.group.removeFromParent();
        t.shadow.removeFromParent();
        t.hint.removeFromParent();
        this.drones.delete(id);
      }
  }

  /** Relógio do servidor visto daqui: última hora recebida, quando chegou, ritmo (velocidade do jogo; 0 na pausa) e a
   * hora que está sendo tocada. */
  private readonly droneClock = { server: 0, arrival: 0, rate: 1, render: -1, realAt: 0 };

  private noteServerTick(tick: number): void {
    const c = this.droneClock;
    const now = performance.now() / 1000;
    const st = tick / TICK_RATE;
    if (c.arrival > 0 && now > c.arrival) {
      const r = (st - c.server) / Math.max(0.02, now - c.arrival);
      c.rate += (Math.max(0, Math.min(8, r)) - c.rate) * 0.08;
    }
    c.server = st;
    c.arrival = now;
  }

  /** Avança a hora tocada: anda no ritmo do servidor e é puxada devagar para (última hora − atraso), sem saltos. */
  private advanceDroneClock(): number {
    const c = this.droneClock;
    const now = performance.now() / 1000;
    const real = c.realAt ? Math.min(0.5, now - c.realAt) : 0;
    c.realAt = now;
    const latest = c.server + Math.min(0.5, now - c.arrival) * c.rate;
    const target = latest - DRONE_DELAY * Math.max(0.25, c.rate);
    if (c.render < 0 || Math.abs(target - c.render) > 1) c.render = target;
    else c.render += real * c.rate + (target - c.render) * Math.min(1, real * 1.5);
    return c.render;
  }

  /** Relógio de previsão (22/11): a hora estimada do servidor agora, sem atraso, para mísseis e voos (trajetórias
   * conhecidas). Anda no ritmo medido do servidor (mais devagar quando ele está sobrecarregado), é puxado para a última
   * hora recebida sem saltos, nunca volta e para na pausa. */
  private readonly predict = { render: -1, realAt: 0 };

  private advancePredictClock(paused: boolean): number {
    const c = this.droneClock;
    const p = this.predict;
    const now = performance.now() / 1000;
    const real = p.realAt ? Math.min(0.5, now - p.realAt) : 0;
    p.realAt = now;
    if (paused) return p.render < 0 ? c.server : p.render;
    const latest = c.server + Math.min(1.5, Math.max(0, now - c.arrival)) * c.rate;
    if (p.render < 0 || Math.abs(latest - p.render) > 2) p.render = latest;
    else p.render += Math.max(0, real * c.rate + (latest - p.render) * Math.min(1, real * 2));
    return p.render;
  }

  /** Pose do drone na hora `T` do servidor: interpolada entre as posições recebidas (ou estendida um pouco além). */
  private sampleDrone(t: TrackedDrone, T: number, out: THREE.Vector3): number {
    const b = t.buf;
    if (!b.length) {
      out.copy(t.curr);
      return t.currHeading;
    }
    if (T <= b[0]!.t) {
      out.set(b[0]!.x, b[0]!.y, b[0]!.z);
      return b[0]!.h;
    }
    for (let i = 1; i < b.length; i++) {
      const p = b[i - 1]!;
      const q = b[i]!;
      if (T <= q.t) {
        const k = (T - p.t) / Math.max(1e-6, q.t - p.t);
        out.set(p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k, p.z + (q.z - p.z) * k);
        return p.h + Math.atan2(Math.sin(q.h - p.h), Math.cos(q.h - p.h)) * k;
      }
    }
    // pacote atrasado: segue em frente por até 0,3 s com a velocidade e a curva da última posição
    const q = b[b.length - 1]!;
    const p = b.length > 1 ? b[b.length - 2]! : q;
    const s = Math.min(0.3, T - q.t);
    const turn = q.t > p.t ? Math.atan2(Math.sin(q.h - p.h), Math.cos(q.h - p.h)) / (q.t - p.t) : 0;
    const h = q.h + turn * s * 0.5;
    out.set(q.x + Math.cos(h) * t.snap.speed * s, q.y + t.snap.climb * s, q.z + Math.sin(h) * t.snap.speed * s);
    return q.h + turn * s;
  }

  private frameDrones(dt: number): void {
    const T = this.advanceDroneClock();
    const at = new THREE.Vector3();
    for (const [id, t] of this.drones) {
      const d = t.snap;
      // voo tocado no relógio do servidor com um atraso fixo, interpolando entre as posições recebidas: liso mesmo com a
      // rede oscilando (a interpolação pela hora de chegada dava trancos)
      const eh = this.sampleDrone(t, T, at);
      const prevHeading = t.heading;
      if (t.pos.distanceToSquared(at) > 64) {
        t.pos.copy(at);
        t.heading = eh;
      } else {
        // só um filtro leve por cima (tira o degrau quando a extrapolação encontra a posição real)
        const a = 1 - Math.exp(-dt * 20);
        t.pos.lerp(at, a);
        t.heading += Math.atan2(Math.sin(eh - t.heading), Math.cos(eh - t.heading)) * a;
      }
      // curva: inclina para dentro (taxa de curva); subida e mergulho levantam ou baixam o nariz
      const rate = dt > 0 ? Math.atan2(Math.sin(t.heading - prevHeading), Math.cos(t.heading - prevHeading)) / dt : 0;
      t.bank += (Math.max(-0.75, Math.min(0.75, rate * 0.55)) - t.bank) * Math.min(1, dt * 4);
      t.pitch += (Math.atan2(d.climb, Math.max(1, d.speed)) - t.pitch) * Math.min(1, dt * 4);
      const g = t.group;
      g.visible = this.hiddenDrone !== id;
      g.position.copy(t.pos);
      g.rotation.set(t.bank, -t.heading, t.pitch, 'YZX');
      t.prop.rotation.x += dt * (40 + d.speed * 6);
      const gy = this.ground(t.pos.x, t.pos.z);
      t.shadow.visible = g.visible;
      t.shadow.position.set(t.pos.x, gy + 0.06, t.pos.z);
      t.shadow.rotation.y = -t.heading;
      // do tamanho do drone (2 de comprimento, 3,5 de envergadura), um pouco mais difusa quanto mais alto ele voa
      const sk = 0.85 + Math.min(0.4, Math.max(0, t.pos.y - gy) * 0.03);
      t.shadow.scale.set(1.7 * sk, 1, 3.0 * sk);
      // dá para assumir: anel pulsando no chão, embaixo do drone
      const open = (d.takeover ?? 0) > 0 && !d.controlled;
      t.hint.visible = open;
      if (open) {
        t.hint.position.set(t.pos.x, gy + 0.15, t.pos.z);
        t.hint.scale.setScalar(1.6 + 0.35 * Math.sin(this.time * 6));
      }
    }
  }

  /** Posição e atitude interpoladas do drone (câmera em primeira pessoa e marcadores). */
  droneView(id: number): { pos: THREE.Vector3; heading: number; pitch: number; bank: number; snap: DroneView } | null {
    const t = this.drones.get(id);
    return t ? { pos: t.pos, heading: t.heading, pitch: t.pitch, bank: t.bank, snap: t.snap } : null;
  }

  /** Drones próprios ainda na janela de controle, com a posição atual (para o clique em cima deles). */
  takeoverCandidates(): { id: number; pos: THREE.Vector3; left: number }[] {
    const out: { id: number; pos: THREE.Vector3; left: number }[] = [];
    for (const [id, t] of this.drones) if ((t.snap.takeover ?? 0) > 0 && !t.snap.controlled) out.push({ id, pos: t.pos, left: t.snap.takeover ?? 0 });
    return out;
  }

  /** Caças da esquadrilha de `owner` mais perto de `at` (os que fazem o ataque ao solo). */
  private strikersNear(at: { x: number; y: number }, owner: number): THREE.Group[] {
    let best: TrackedFlight | null = null;
    let bestD = 30;
    for (const t of this.flights.values()) {
      const f = t.snap;
      if (f.owner !== owner || f.plane === 'bomber' || f.kind !== 'strike' || !t.planes.length) continue;
      const d = Math.hypot(t.pos.x - at.x, t.pos.y - at.y);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best ? best.planes.map((p) => p.group) : [];
  }

  /**
   * Ataque ao solo dos caças (não soltam bombas, isso é do bombardeiro): cada caça abre o canhão num rasante, com a
   * linha de impactos atravessando o alvo, e dispara um míssil ar-terra. `fx` faz o som e as explosões.
   * Sem os aviões à vista, o ataque sai do alto, no rumo de onde viriam.
   */
  strikeRun(
    at: { x: number; y: number },
    owner: number,
    fx: { gun: (x: number, z: number) => void; launch: (x: number, z: number) => void; impact: (p: THREE.Vector3, i: number) => void; dust: (p: THREE.Vector3) => void },
  ): void {
    const planes = this.strikersNear(at, owner).slice(0, 3);
    const target = new THREE.Vector3(at.x, 0, at.y);
    const shooters = planes.length ? planes : [null];
    shooters.forEach((pl, k) => {
      const from = pl ? pl.position.clone() : target.clone().add(new THREE.Vector3(-14 + k * 2, ALTITUDE, -3 + k * 3));
      const fwd = pl ? new THREE.Vector3(1, 0, 0).applyEuler(pl.rotation) : target.clone().sub(from).normalize();
      // rajada: a linha de impactos corre pelo chão até passar do alvo
      const flat = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
      const side = new THREE.Vector3(-flat.z, 0, flat.x);
      const lineStart = target.clone().addScaledVector(flat, -3.5).addScaledVector(side, (k - (shooters.length - 1) / 2) * 1.2);
      this.bursts.push({
        shooter: pl,
        from,
        victim: null,
        to: lineStart,
        next: this.time + k * 0.18,
        left: 18,
        kill: false,
        ground: { start: lineStart, dir: flat, len: 6, dust: fx.dust },
      });
      fx.gun(from.x, from.z);
      // míssil ar-terra logo depois da rajada, saindo do cabide sob a asa
      const m = shotMesh();
      this.group.add(m);
      const aim = target.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.2, (Math.random() - 0.5) * 1.2));
      this.shots.push({
        mesh: m,
        from: from.clone().add(new THREE.Vector3(0, -0.25, 0)).addScaledVector(side, k % 2 ? 0.45 : -0.45),
        shooter: pl,
        offset: new THREE.Vector3(0, -0.25, 0).addScaledVector(side, k % 2 ? 0.45 : -0.45),
        target: null,
        to: aim,
        miss: new THREE.Vector3(),
        age: 0,
        delay: 0.1 + k * 0.22,
        dur: 0.9 + Math.min(0.8, from.distanceTo(aim) / 25),
        drop: 0.35,
        smoke: 0,
        onLaunch: () => fx.launch(from.x, from.z),
        onEnd: (p) => fx.impact(p, k),
      });
    });
  }

  /**
   * Míssil ar-ar num combate aéreo: sai de um avião da esquadrilha atiradora atrás de um da outra. Sem abate, o alvo
   * solta flares e o míssil se perde neles ou explode perto (estilhaços); o abate em si vem do evento da simulação.
   */
  airMissile(e: { missionId: number; targetMissionId: number; from: { x: number; y: number }; to: { x: number; y: number } }, fx: { launch: (x: number, z: number) => void; burst: (p: THREE.Vector3) => void }): void {
    const shooters = this.planesOf(e.missionId);
    const victims = this.planesOf(e.targetMissionId);
    const shooter = shooters[Math.floor(Math.random() * shooters.length)] ?? null;
    const victim = victims[Math.floor(Math.random() * victims.length)] ?? null;
    const from = shooter ? shooter.position.clone() : new THREE.Vector3(e.from.x, ALTITUDE, e.from.y);
    const decoyed = Math.random() < 0.55;
    if (victim && decoyed) this.popFlares(victim, 6, 0.25);
    const m = shotMesh();
    this.group.add(m);
    this.shots.push({
      mesh: m,
      from: from.add(new THREE.Vector3(0, -0.15, 0)),
      shooter,
      offset: new THREE.Vector3(0, -0.15, 0),
      target: victim,
      to: new THREE.Vector3(e.to.x, ALTITUDE, e.to.y),
      // enganado: termina atrás e abaixo do alvo, no meio dos flares
      miss: decoyed ? new THREE.Vector3((Math.random() - 0.5) * 3, -1.2 - Math.random(), (Math.random() - 0.5) * 3) : new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3, (Math.random() - 0.5) * 0.8),
      age: 0,
      delay: 0,
      dur: 0.9 + Math.random() * 0.4,
      drop: 0.12,
      smoke: 0,
      onLaunch: () => fx.launch(from.x, from.z),
      onEnd: (p) => fx.burst(p),
    });
  }

  private frameShots(dt: number): void {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]!;
      s.age += dt;
      const t = (s.age - s.delay) / s.dur;
      if (t < 0) continue;
      if (!s.mesh.visible) {
        s.mesh.visible = true;
        if (s.shooter?.parent) s.from.copy(s.shooter.position).add(s.offset);
        s.onLaunch?.();
      }
      const to = (s.target?.parent ? tmpA.copy(s.target.position) : tmpA.copy(s.to)).add(tmpRib.copy(s.miss).multiplyScalar(smooth(0.4, 1, t)));
      if (t >= 1) {
        s.onEnd(to.clone());
        s.mesh.removeFromParent();
        (s.mesh.children[1] as THREE.Sprite).material.dispose();
        this.shots.splice(i, 1);
        continue;
      }
      // solta do trilho e cai um pouco, o motor acende e acelera (posição com aceleração), curvando para o alvo
      const k = t * t * (1.6 - 0.6 * t);
      const prev = s.mesh.position.clone();
      s.mesh.position.lerpVectors(s.from, to, k);
      s.mesh.position.y -= s.drop * Math.sin(Math.min(1, t * 4) * Math.PI) * (1 - t);
      const dir = tmpB.copy(s.mesh.position).sub(prev);
      if (dir.lengthSq() > 1e-8) s.mesh.quaternion.setFromUnitVectors(AXIS, dir.normalize());
      s.smoke += dt;
      if (s.smoke > 0.025) {
        s.smoke = 0;
        this.emit(s.mesh.position.clone(), { life: 1.4, size0: 0.14, size1: 0.9, peak: 0.42, tone: 1 });
      }
    }
  }

  /**
   * Aeronave abatida no ar: explode onde está o avião mais próximo do ponto do servidor e o
   * destroço cai girando com um rastro de fumaça preta. Devolve onde explodiu.
   */
  planeDown(at: { x: number; y: number }, owner: number): THREE.Vector3 {
    let best = -1;
    let bestD = 25;
    this.orphans.forEach((o, i) => {
      const d = Math.hypot(o.pl.group.position.x - at.x, o.pl.group.position.z - at.y);
      if (o.owner === owner && d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best < 0) return new THREE.Vector3(at.x, ALTITUDE, at.y);
    const pl = this.orphans.splice(best, 1)[0]!.pl;
    pl.group.visible = true;
    // o motor vira fogo: o brilho fica, laranja-avermelhado e tremulando; as luzes e a chama apagam
    (pl.glow.material as THREE.SpriteMaterial).color.set('#ff5a14');
    if (pl.flame) pl.flame.visible = false;
    pl.strobe.visible = false;
    pl.shadow.visible = false;
    for (const r of pl.ribbons) this.fading.push(r);
    // o rastro de fumaça preta da queda
    pl.ribbons = [new Ribbon(3.2, 0.25, 1.5, [0.13, 0.12, 0.11], 0.8)];
    pl.ribbonAt = [new THREE.Vector3(-0.4, 0, 0)];
    this.group.add(pl.ribbons[0]!.mesh);
    const fwd = new THREE.Vector3(1, 0, 0).applyEuler(pl.group.rotation);
    this.wrecks.push({ plane: pl, group: pl.group, vel: fwd.multiplyScalar(4).setY(-0.5), spin: new THREE.Vector3(3 + Math.random() * 3, 0.6, 1.2), smokeAcc: 0 });
    return pl.group.position.clone();
  }

  private frameWrecks(dt: number): void {
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const w = this.wrecks[i]!;
      w.vel.y -= 6 * dt;
      w.vel.x *= 1 - dt * 0.3;
      w.vel.z *= 1 - dt * 0.3;
      w.group.position.addScaledVector(w.vel, dt);
      w.group.rotation.x += w.spin.x * dt;
      w.group.rotation.y += w.spin.y * dt;
      w.group.rotation.z += w.spin.z * dt;
      w.smokeAcc += dt;
      if (w.smokeAcc > 0.07) {
        w.smokeAcc = 0;
        this.emit(w.group.position, { life: 2.6, size0: 0.4, size1: 1.8, peak: 0.85, tone: 0.22 });
        // o destroço cai queimando: línguas de fogo que ficam para trás e esfriam no rastro de fumaça
        const p = w.group.position;
        this.effects.fire.emit({ x: p.x, y: p.y, z: p.z, vx: -w.vel.x * 0.15, vy: 0.4, vz: -w.vel.z * 0.15, life: 0.35 + Math.random() * 0.2, s0: 0.35, s1: 0.7, grow: 0.5, drag: 2, windK: 0.3, r: 1, g: 1, b: 1, alpha: 0.85, fadeIn: 0.05, h0: 0.95, h1: 0.25, ext: 1.2 });
      }
      if (w.plane) {
        w.plane.glow.scale.setScalar(0.9 + Math.random() * 0.5);
        (w.plane.glow.material as THREE.SpriteMaterial).opacity = 0.8 + Math.random() * 0.2;
        w.group.updateMatrixWorld();
        for (let k = 0; k < w.plane.ribbons.length; k++) w.plane.ribbons[k]!.step(dt, tmpRib.copy(w.plane.ribbonAt[k]!).applyMatrix4(w.group.matrixWorld), 1);
      }
      if (w.group.position.y <= 0.2) {
        // queda: o avião bate e arrasta fogo pelo chão; os destroços ficam queimando (preset `air_crash`)
        this.effects.burst(w.group.position.clone().setY(0), 'air_crash', { scale: w.plane?.big ? 1.35 : 1 });
        if (w.plane) this.disposePlane(w.plane);
        else w.group.removeFromParent();
        this.wrecks.splice(i, 1);
      }
    }
    for (let i = this.orphans.length - 1; i >= 0; i--) {
      const o = this.orphans[i]!;
      o.age += dt;
      if (o.age > 1) {
        this.disposePlane(o.pl);
        this.orphans.splice(i, 1);
      }
    }
  }

  /**
   * Bombardeio em tapete: cada bombardeiro solta uma fileira de bombas que caem ao longo do rumo
   * da passagem; as fileiras correm lado a lado, como na formação. `onImpact` faz a explosão.
   */
  dropBombs(at: { x: number; y: number }, dir: number, bombers: number, onImpact: (at: THREE.Vector3, index: number) => void): void {
    if (!bombGeo || !bombMat) {
      bombGeo = new THREE.CapsuleGeometry(0.07, 0.32, 3, 8);
      bombGeo.rotateZ(Math.PI / 2);
      bombMat = new THREE.MeshStandardMaterial({ color: '#3d4136', roughness: 0.6, metalness: 0.4 });
    }
    const fx = Math.cos(dir);
    const fz = Math.sin(dir);
    let index = 0;
    for (let b = 0; b < Math.min(4, bombers); b++) {
      const [back, side] = FORMATION[b]!;
      for (let i = 0; i < BOMBS_PER_BOMBER; i++) {
        // fileira de ~8 unidades centrada no alvo, deslocada pela posição do avião na formação
        const along = -4 + (8 * i) / (BOMBS_PER_BOMBER - 1) + back * 1.2 + (Math.random() - 0.5) * 0.6;
        const lat = side * 1.3 + (Math.random() - 0.5) * 0.8;
        const to = new THREE.Vector3(at.x + fx * along - fz * lat, 0, at.y + fz * along + fx * lat);
        // a bomba herda a velocidade do avião: é solta antes do ponto de impacto
        const from = to.clone().addScaledVector(new THREE.Vector3(fx, 0, fz), -3.2).setY(BOMB_DROP_ALT);
        const mesh = new THREE.Mesh(bombGeo, bombMat);
        mesh.visible = false;
        mesh.castShadow = true;
        this.group.add(mesh);
        this.bombs.push({ mesh, from, to, age: 0, delay: i * 0.11 - back * 0.08, onImpact, index: index++ });
      }
    }
  }

  private frameBombs(dt: number): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i]!;
      b.age += dt;
      const t = (b.age - b.delay) / BOMB_FALL;
      if (t < 0) continue;
      if (t >= 1) {
        b.onImpact(b.to, b.index);
        b.mesh.removeFromParent();
        this.bombs.splice(i, 1);
        continue;
      }
      // horizontal constante, queda acelerada: o nariz aponta para a velocidade
      b.mesh.visible = true;
      const x = b.from.x + (b.to.x - b.from.x) * t;
      const z = b.from.z + (b.to.z - b.from.z) * t;
      const y = b.from.y * (1 - t * t);
      b.mesh.position.set(x, y, z);
      tmpB.set((b.to.x - b.from.x) / BOMB_FALL, (-2 * b.from.y * t) / BOMB_FALL, (b.to.z - b.from.z) / BOMB_FALL).normalize();
      b.mesh.quaternion.setFromUnitVectors(AXIS, tmpB);
    }
  }

  /** Onda de choque do impacto: anel que se abre rente ao chão. */
  shockwave(at: { x: number; y: number }, radius: number): void {
    const r = ring('#ffd9a0', 0.9);
    r.visible = true;
    r.position.set(at.x, 0.25, at.y);
    this.group.add(r);
    this.waves.push({ mesh: r, age: 0, radius });
  }

  dispose(): void {
    for (const r of this.fading) r.dispose();
    this.fading.length = 0;
    for (const fl of this.flares) {
      fl.sprite.removeFromParent();
      fl.sprite.material.dispose();
    }
    this.flares.length = 0;
    this.bursts.length = 0;
    for (const p of this.parked.values()) p.group.removeFromParent();
    this.parked.clear();
    for (const t of this.flights.values()) for (const pl of t.planes) this.disposePlane(pl, true);
    this.flights.clear();
    for (const m of this.missiles.values()) {
      m.group.removeFromParent();
      (m.glow.material as THREE.SpriteMaterial).dispose();
    }
    this.missiles.clear();
    for (const sp of this.beacons.values()) (sp.material as THREE.SpriteMaterial).dispose();
    for (const p of this.puffs) p.sprite.material.dispose();
    this.puffs.length = 0;
    this.beacons.clear();
    for (const r of [...this.targetRings.values(), ...this.waves.map((w) => w.mesh), this.rangeRing, this.aimRing]) {
      r.geometry.dispose();
      (r.material as THREE.Material).dispose();
    }
    this.targetRings.clear();
    this.waves.length = 0;
    for (const b of this.bombs) b.mesh.removeFromParent();
    this.bombs.length = 0;
    for (const w of this.wrecks) {
      if (w.plane) this.disposePlane(w.plane, true);
      else w.group.removeFromParent();
    }
    this.wrecks.length = 0;
    for (const o of this.orphans) this.disposePlane(o.pl, true);
    this.orphans.length = 0;
    this.group.removeFromParent();
  }
}

export function disposeAirModels(): void {
  for (const m of models.values()) for (const g of [m.body, m.accent, m.glass]) g.dispose();
  models.clear();
  for (const m of mats.values()) m.dispose();
  mats.clear();
  flameGeo?.dispose();
  flameGeo = null;
  bombGeo?.dispose();
  bombGeo = null;
  ribbonMat?.dispose();
  ribbonMat = null;
  shadowMat?.dispose();
  shadowMat = null;
  shadowGeo?.dispose();
  shadowGeo = null;
  for (const m of navMats) m.dispose();
  navMats.length = 0;
  bombMat?.dispose();
  bombMat = null;
  for (const m of flameMats) m.dispose();
  flameMats.length = 0;
}
