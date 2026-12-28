import * as THREE from 'three';
import { waterField } from './water/WaterField.ts';
import { TICK_RATE } from '../../../shared/sim/config.ts';
import type { AirView } from '../../../shared/sim/snapshot.ts';
import type { Effects } from './Effects.ts';
import { factionColor } from './palette.ts';
import { factionColorId } from '../factions.ts';
import type { ModelLayers } from './models/kit.ts';
import { rocketAngle, rocketHeading, rocketPose, TABLE, V2_BASE, V2_SCALE, v2Model } from './models/epochRocket.ts';
import type { PadPhase } from './RocketPads.ts';
import { AIRBASE_RUNWAY, AIRBASE_SLOTS, FIGHTER_SCALE, airframe, bomberStoresModel, type AirKind, type Airframe, cruiseMissileModel, missileModel } from './models/military.ts';
import { aircraftBodyMaterial, aircraftGlassMaterial } from './materials.ts';
import { epochArmyOf } from './models/epochSoldier.ts';
import { AirRig, Attitude, FLIGHT_PROFILE, bankFor, nearOnly, steer, type AirClass, type Controls, type Steering } from './airRig.ts';
import { Airships } from './Airships.ts';
import { spring } from './squadGait.ts';
import { glowTexture, softShadowTexture, volumetricSmokeTexture } from './textures.ts';

type Flight = AirView['flights'][number];
type Craft = AirView['aircraft'][number];
type Launch = AirView['launches'][number];
type Kind = 'fighter' | 'gripen' | 'snipe' | 'zero' | 'bomber' | 'handley' | 'b17' | 're8' | 'p38' | 'recon' | 'transport' | 'transport2' | 'airlifter' | 'missile' | 'missile2' | 'stores' | 'drone' | 'cruise' | 'cruiseBooster' | 'v2';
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
const DOGFIGHT_ORBIT = 7;
const DOGFIGHT_SPIN = 1.05;
/** Bombardeio em tapete: bombas por bombardeiro, altura de soltura e tempo de queda (s). */
const BOMBS_PER_BOMBER = 6;
const BOMB_DROP_ALT = 10.5;
const BOMB_FALL = 1.5;
/** Distância do alvo em que a passagem começa (as bombas caem ~11 para a frente do avião). */
const BOMB_RUN = 22;
/** Lugar da bomba `k` na fileira de ~8 unidades centrada no alvo. */
const bombAlong = (k: number): number => -4 + (8 * k) / (BOMBS_PER_BOMBER - 1);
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
  /** Peças móveis (superfícies de comando, trem, portas, hélices) e a atitude em molas (22/12). */
  rig: AirRig;
  att: Attitude;
  ctl: Controls;
  /** Posição e velocidade próprias: cada ala voa atrás do seu lugar na formação em vez de girar presa ao líder. */
  at: THREE.Vector3;
  vel: THREE.Vector3;
  /** Lugar na formação no quadro anterior (para a velocidade dele); nulo = nasce no lugar. */
  slot: THREE.Vector3 | null;
  yaw: number;
  /** Rodas no chão no quadro anterior (fumaça do toque). */
  wheels: boolean;
  thr: number;
  /**
   * avião a hélice da Primeira Guerra: sem brilho, chama, luzes nem vapor; disco de cada hélice e, no caça, o patim na
   * cauda. `pad` é o tamanho na cabeceira e no fim do pouso (o quadrimotor não caberia em fila na pista).
   */
  vintage: { discs: THREE.Mesh[]; tail: Airframe['anchors']['tail'] | null; pad: number; queue: number } | null;
  trailAcc: number;
  /** Chama do pós-combustor (só caças; o bombardeiro a jato não tem). */
  flame: THREE.Group[];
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
  /** Compartimento de bombas, no referencial do avião (entre as duas portas; sem portas, sob a fuselagem). */
  bomb: THREE.Vector3;
  nozzles: THREE.Sprite[];
  /** Balanço próprio do avião pesado (turbulência lenta). */
  sway: number;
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
  return (ribbonMat ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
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
/** Metralhadora dos aviões de 1914: tiros e intervalo (s) da gravação `epoca-aviao-mg-*`. */
const AIR_MG = { rounds: 14, gap: 0.069 } as const;

interface GunBurst {
  shooter: THREE.Object3D | null;
  from: THREE.Vector3;
  victim: THREE.Object3D | null;
  to: THREE.Vector3;
  next: number;
  left: number;
  kill: boolean;
  /** Biplano ou zepelim: a rajada no ritmo da metralhadora gravada (`AIR_MG`). */
  old: boolean;
  /** Rajada contra o chão (rasante): a linha de impactos corre de `start` por `len` no rumo `dir`. */
  ground?: { start: THREE.Vector3; dir: THREE.Vector3; len: number; dust: (p: THREE.Vector3) => void };
}

/** Distância da base em que o líder deixa o cruzeiro e entra na curva da aproximação. */
const LAND_RADIUS = 34;
/** Intervalo entre um avião e o seguinte na aproximação (s) e o tempo máximo de um voo que só falta pousar. */
const LAND_GAP = 0.9;
const GHOST_MAX = 18;
/** Corrida de decolagem na pista (s) e o intervalo entre os aviões da esquadrilha. */
const TAKEOFF_ROLL = 2.2;
/** Quadrimotor de 1918 no pátio e na cabeceira: do tamanho da vaga. */
const HANDLEY_PAD = 0.36;
/** O B-17 no pátio e na cabeceira. */
const B17_PAD = 0.42;
/** O R.E.8 no pátio: a proporção do Snipe, um pouco menor para a asa comprida caber na vaga. */
const RE8_PAD = 0.9 / FIGHTER_SCALE;
/** O P-38 no pátio e na cabeceira: a asa larga cabe na vaga como a do R.E.8. */
const P38_PAD = 0.56;
/** Aviões a hélice da Grande Guerra: raio do disco da hélice (na unidade do modelo) e o tamanho na pista; `queue` = distância na fila da cabeceira. */
const PROPELLED: Partial<Record<Kind, { disc: number; pad: number; queue?: number }>> = {
  snipe: { disc: 0.36, pad: 1 },
  re8: { disc: 0.36, pad: RE8_PAD },
  handley: { disc: 0.2, pad: HANDLEY_PAD },
  b17: { disc: 0.174, pad: B17_PAD },
  zero: { disc: 0.3625, pad: 1 / FIGHTER_SCALE, queue: 1.75 },
  p38: { disc: 0.4375, pad: P38_PAD },
};
const TAKEOFF_GAP = 0.6;
/** Pista da Base Aérea no referencial da base (ao longo de +x, do lado +z): início e fim da corrida. */
const RUNWAY_Z = AIRBASE_RUNWAY.z;
const RUNWAY_X0 = AIRBASE_RUNWAY.x0;
const RUNWAY_X1 = AIRBASE_RUNWAY.x1;

/** Aproximação e pouso: curva suave do ponto em que o líder estava até a cabeceira, já no eixo da pista. */
interface Landing {
  /** sentido da pista (+1 para +x, −1 para −x) */
  dir: number;
  time: number;
  /** velocidade na entrada e na aproximação */
  v0: number;
  va: number;
  alt0: number;
  heading0: number;
  /** pontos da curva com a distância percorrida até cada um */
  path: { x: number; y: number; d: number }[];
  touchAt: number;
}
const LAND_EASE = 0.8;

function planLanding(x: number, y: number, heading: number, v0: number, va: number, alt0: number, bx: number, by: number): Landing {
  const cos = Math.cos(heading);
  const dir = Math.abs(cos) > 0.3 ? Math.sign(cos) : x < bx ? 1 : -1;
  // toca logo depois da cabeceira do lado de onde vem
  const ex = dir > 0 ? bx + RUNWAY_X0 : bx + RUNWAY_X1;
  const ey = by + RUNWAY_Z;
  const m = Math.hypot(ex - x, ey - y) * 1.05;
  const path: Landing['path'] = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const h1 = u * u * (3 - 2 * u);
    const h2 = u * (1 - u) * (1 - u);
    const h3 = u * u * (u - 1);
    const px = x + (ex - x) * h1 + h2 * m * cos + h3 * m * dir;
    const py = y + (ey - y) * h1 + h2 * m * Math.sin(heading);
    const q = path[i - 1];
    path.push({ x: px, y: py, d: q ? q.d + Math.hypot(px - q.x, py - q.y) : 0 });
  }
  const len = path[40]!.d;
  return { dir, time: 0, v0, va, alt0, heading0: heading, path, touchAt: Math.max(0.5, (len - (v0 - va) * LAND_EASE) / va) };
}

/** Onde está na aproximação `time` s depois de entrar nela (negativo: ainda vindo reto), parando `short` antes do fim da pista. */
function landingAt(l: Landing, time: number, short: number, out: { x: number; y: number; heading: number; down: number; rolled: number }): typeof out {
  const p0 = l.path[0]!;
  if (time <= 0) {
    out.x = p0.x + Math.cos(l.heading0) * l.v0 * time;
    out.y = p0.y + Math.sin(l.heading0) * l.v0 * time;
    out.heading = l.heading0;
    out.down = out.rolled = 0;
    return out;
  }
  const end = l.path[l.path.length - 1]!;
  if (time >= l.touchAt) {
    const run = Math.max(2.5, RUNWAY_X1 - RUNWAY_X0 - 0.4 - short);
    const k = Math.min(1, ((time - l.touchAt) * l.va) / (2 * run));
    out.x = end.x + l.dir * run * (1 - (1 - k) * (1 - k));
    out.y = end.y;
    out.heading = l.dir > 0 ? 0 : Math.PI;
    out.down = 1;
    out.rolled = k;
    return out;
  }
  const d = l.va * time + (l.v0 - l.va) * LAND_EASE * (1 - Math.exp(-time / LAND_EASE));
  let i = 1;
  while (i < l.path.length - 1 && l.path[i]!.d < d) i++;
  const a = l.path[i - 1]!;
  const b = l.path[i]!;
  const u = Math.min(1, (d - a.d) / Math.max(1e-4, b.d - a.d));
  out.x = a.x + (b.x - a.x) * u;
  out.y = a.y + (b.y - a.y) * u;
  out.heading = Math.atan2(b.y - a.y, b.x - a.x);
  out.down = time / l.touchAt;
  out.rolled = 0;
  return out;
}
const landPt2 = { x: 0, y: 0, heading: 0, down: 0, rolled: 0 };
const landPt = { x: 0, y: 0, heading: 0, down: 0, rolled: 0 };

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
  /** Curva do líder: primeiro a inclinação, depois o rumo (`steer`). */
  st: Steering;
  speed: number;
  /** Velocidade própria do líder (muda com inércia). */
  v: number;
  alt: number;
  /** Velocidade vertical (mola da altitude). */
  climb: number;
  /** Tempo próprio (manobras defasadas entre esquadrilhas). */
  t: number;
  phase: number;
  /** Decolagem pela pista: segundos desde o início da corrida (−1 = já no ar ou nasceu longe da base). */
  takeoff: number;
  /** Mergulho já passou do fundo: na recuperação os caças soltam flares. */
  flareArmed: boolean;
  /** Próximo flare no combate aéreo (tempo próprio). */
  nextFlare: number;
  /** Pouso em andamento: a curva até a cabeceira e o tempo nela. */
  land: Landing | null;
  /** O servidor já encerrou o voo (chegou à base) e só falta terminar o pouso: segundos desde então; −1 = voo vivo. */
  ghost: number;
  /** Hora do servidor (s) do último snapshot deste voo: a previsão parte de `curr` nesse instante (22/11). */
  snapT: number;
  /** Passagem de bombardeio em andamento: alvo, rumo, a próxima bomba e a hora da última de cada avião. */
  run?: { x: number; y: number; dir: number; t0: number; next: number[]; last: number[]; count: number };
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
  /** Bomba leve: cai em parábola, sem motor nem rastro. */
  bomb?: boolean;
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
  rig: AirRig;
  att: Attitude;
  /** Taxa de curva filtrada (a do snapshot chega em degraus). */
  rate: number;
  ctl: Controls;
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
  mesh: THREE.Object3D;
  from: THREE.Vector3;
  to: THREE.Vector3;
  age: number;
  delay: number;
  /** Tempo de queda (s). */
  fall: number;
  onImpact: (at: THREE.Vector3, index: number) => void;
  index: number;
  /** De onde sai, lido na hora de soltar (o dirigível segue andando entre uma bomba e outra). */
  bay?: ((out: THREE.Vector3) => boolean) | undefined;
}

/** Destroço de uma aeronave abatida: cai girando e soltando fumaça preta. */
interface Wreck {
  plane: Plane | null;
  group: THREE.Group;
  vel: THREE.Vector3;
  /** Lado da asa ferida (para onde a espiral fecha) e se é avião pesado (tudo mais devagar). */
  side: number;
  heavy: boolean;
  yaw: number;
  roll: number;
  pitch: number;
  age: number;
  smokeAcc: number;
}

let bombGeo: THREE.BufferGeometry | null = null;
let bombMat: THREE.MeshStandardMaterial | null = null;

/** Onde as bombas aparecem no avião: entre as portas do compartimento, um pouco para dentro; sem portas, sob a fuselagem. */
function bombBayOf(af: Airframe): THREE.Vector3 {
  const doors = af.parts.filter((p) => p.role === 'bayL' || p.role === 'bayR');
  const at = new THREE.Vector3(0.1, -0.06, 0);
  if (doors.length) at.set(0, 0, 0).add(doors.reduce((v, d) => v.add(tmpA.set(...d.pivot)), new THREE.Vector3()).divideScalar(doors.length)).setZ(0).add(tmpA.set(0, 0.04, 0));
  return at;
}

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
  /** V-2 de 1939: o preparo mostrado, para a carreta da base andar junto (`RocketPads`). */
  v2?: boolean;
  k: number;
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
      new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true }),
      new THREE.MeshBasicMaterial({ color: '#fff4d6', transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true }),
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

/** Altura da origem sobre o chão com a arfagem `p` (o avião de patim gira em volta do eixo das rodas). */
const tailRide = (t: NonNullable<Airframe['anchors']['tail']>, p: number) => t.r - t.axle[0] * Math.sin(p) - t.axle[1] * Math.cos(p);

/** Disco quase transparente da hélice girando. */
let discGeo: THREE.CircleGeometry | null = null;
let discMat: THREE.MeshBasicMaterial | null = null;
function propDisc(): THREE.Mesh {
  discGeo ??= new THREE.CircleGeometry(1, 28).rotateY(Math.PI / 2);
  discMat ??= new THREE.MeshBasicMaterial({ color: '#c9b48c', transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  return new THREE.Mesh(discGeo, discMat);
}

/** Bomba leve do biplano (vai solta sob a fuselagem; só aparece caindo). */
let lightBomb: THREE.BufferGeometry | null = null;
function bombletMesh(): THREE.Group {
  if (!lightBomb) {
    lightBomb = new THREE.LatheGeometry([[0, -0.13], [0.03, -0.13], [0.012, -0.06], [0.036, 0], [0.034, 0.07], [0, 0.12]].map(([r, x]) => new THREE.Vector2(r, x)), 7);
    lightBomb.rotateZ(-Math.PI / 2);
  }
  bombMat ??= new THREE.MeshStandardMaterial({ color: '#33372c', roughness: 0.7, metalness: 0.2 });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(lightBomb, bombMat));
  g.visible = false;
  return g;
}

const models = new Map<Kind, ModelLayers>();
function model(kind: Kind): ModelLayers {
  let m = models.get(kind);
  if (!m) {
    m = kind === 'v2' ? v2Model() : kind === 'cruise' ? cruiseMissileModel(false) : kind === 'cruiseBooster' ? cruiseMissileModel(true) : kind === 'missile' ? missileModel(1) : kind === 'missile2' ? missileModel(2) : kind === 'stores' ? bomberStoresModel() : airframe(kind as AirKind).layers;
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

export function meshes(l: ModelLayers, owner: number, shadow: boolean): THREE.Group {
  const g = new THREE.Group();
  for (const [geo, m] of [
    [l.body, aircraftBodyMaterial()],
    [l.accent, mat(`accent-${factionColorId(owner)}`, () => new THREE.MeshStandardMaterial({ color: factionColor(owner), roughness: 0.72, metalness: 0.08, envMapIntensity: 0.6 }))],
    [l.glass, aircraftGlassMaterial()],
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
  const m = new THREE.Mesh(new THREE.RingGeometry(1 - width, 1, 96), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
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
    return f ? { x: f.pos.x, y: f.pos.y } : this.airships.position(id);
  }
  /** Zepelins (Grande Guerra): voo, amarração e queda próprios. */
  readonly airships: Airships;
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
  /** Era de cada vaga (na Grande Guerra, decide se o caça é o biplano da Primeira). */
  eras: number[] = [];
  /** A guerra em que está a aviação do dono, na Grande Guerra (nulo no jogo normal). */
  private war(owner: number): 1 | 2 | null {
    return epochArmyOf(owner, this.eras[owner] ?? 1)?.war ?? null;
  }
  /**
   * Aviões a hélice: o dono está na Grande Guerra (nunca o jato de hoje no meio da época).
   */
  vintage(owner: number): boolean {
    return this.war(owner) !== null;
  }
  /** Som do caça a hélice do dono: Snipe em 1914, Zero em 1939. */
  fighterSound(owner: number, off: boolean): 'biplane' | 'biplane_takeoff' | 'zero' | 'zero_takeoff' {
    return this.war(owner) === 2 ? (off ? 'zero_takeoff' : 'zero') : off ? 'biplane_takeoff' : 'biplane';
  }
  /** Som do reconhecimento a hélice do dono: R.E.8 em 1914, P-38 em 1939. */
  reconSound(owner: number, off: boolean): 'epoch_recon' | 'p38' | 'p38_takeoff' {
    return this.war(owner) === 2 ? (off ? 'p38_takeoff' : 'p38') : 'epoch_recon';
  }
  /** Som do bombardeiro do dono: o jato, o Handley Page de 1914 ou o B-17 de 1939 (`off` = saindo da pista). */
  bomberSound(owner: number, off: boolean): 'bomber' | 'epoch_bomber' | 'epoch_bomber_takeoff' | 'b17' | 'b17_takeoff' {
    const w = this.war(owner);
    return w === 2 ? (off ? 'b17_takeoff' : 'b17') : w === 1 ? (off ? 'epoch_bomber_takeoff' : 'epoch_bomber') : 'bomber';
  }
  private bomberKind(owner: number): 'bomber' | 'handley' | 'b17' {
    const w = this.war(owner);
    return w === 2 ? 'b17' : w === 1 ? 'handley' : 'bomber';
  }
  /** A formação está saindo da pista agora (o som de decolagem sai em vez do sobrevoo). */
  takingOff(missionId: number): boolean {
    return (this.flights.get(missionId)?.takeoff ?? -1) >= 0;
  }
  /** A esquadrilha da missão é de biplanos (falso se ela não está à vista). */
  vintageFlight(missionId: number): boolean {
    return this.flights.get(missionId)?.planes.some((p) => p.vintage) ?? !!this.airships.of(missionId);
  }
  /** Caça do dono: Snipe em 1914, Zero em 1939, o jato no jogo normal. */
  fighterKind(owner: number, gen: number): 'fighter' | 'gripen' | 'snipe' | 'zero' {
    const w = this.war(owner);
    return w === 2 ? 'zero' : w === 1 ? 'snipe' : gen >= 2 ? 'gripen' : 'fighter';
  }
  /** Reconhecimento do dono: R.E.8 em 1914, P-38 em 1939, o drone no jogo normal. */
  reconKind(owner: number): 'recon' | 're8' | 'p38' {
    const w = this.war(owner);
    return w === 2 ? 'p38' : w === 1 ? 're8' : 'recon';
  }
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
    this.airships = new Airships(effects, mySlot, posOf, (x, z) => this.ground(x, z));
    this.group.add(this.rangeRing, this.aimRing, this.airships.group);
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
    this.airships.update(
      air.flights.filter((f) => f.plane === 'zeppelin'),
      air.aircraft,
      this.droneClock.server,
    );
    for (const f of air.flights) {
      if (f.plane === 'zeppelin') continue;
      seen.add(f.id);
      let t = this.flights.get(f.id);
      const p = new THREE.Vector2(f.x, f.y);
      if (!t) {
        t = { snap: f, planes: [], prev: p.clone(), curr: p.clone(), lastC: null, ride: 0.24, pos: p.clone(), heading: f.heading, st: { load: { x: 0, v: 0 }, turn: 0 }, speed: 0, v: 0, alt: 0, climb: 0, t: 0, phase: (f.id * 2.399) % 6.283, takeoff: -1, flareArmed: false, nextFlare: 3, land: null, ghost: -1, snapT: this.droneClock.server };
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
        // chegou à base: o servidor encerra o voo no instante da chegada; aqui os aviões terminam o pouso
        const s = t.snap;
        const home = s.state === 'returning' && s.bx !== undefined && s.by !== undefined;
        if (t.ghost < 0 && home && Math.hypot(t.curr.x - s.bx!, t.curr.y - s.by!) < Math.max(3, Math.hypot(s.vx ?? 0, s.vy ?? 0) * 0.5)) {
          t.ghost = 0;
          t.curr.set(s.bx!, s.by!);
          t.prev.copy(t.curr);
        }
        if (t.ghost >= 0 && t.ghost < GHOST_MAX && !this.landedAll(t)) continue;
        for (const pl of t.planes) this.orphan(pl, t.snap.owner);
        this.flights.delete(id);
      }

    this.updateParked(air.aircraft);

    this.launches = air.launches;
    const live = new Set<number>();
    for (const l of air.launches) {
      // o míssil pesado (2ª geração) aparece já no abastecimento: sobe do silo e fica de pé na torre
      // e o V-2 de 1939, deitado na carreta que o ergue
      const v2 = !l.cruise && this.war(l.owner) === 2;
      const standing = (v2 || l.gen >= 2) && (l.state === 'preparing' || l.state === 'armed');
      if (l.state !== 'flight' && l.state !== 'launching' && !standing) continue;
      live.add(l.id);
      let m = this.missiles.get(l.id);
      if (!m) {
        const group = meshes(model(l.cruise ? 'cruise' : v2 ? 'v2' : l.gen >= 2 ? 'missile2' : 'missile'), l.owner, v2 || l.gen >= 2);
        const booster = l.cruise ? meshes(model('cruiseBooster'), l.owner, false) : undefined;
        if (booster) group.add(booster);
        // um pouco maior que a escala real: precisa ser legível com a câmera afastada
        group.scale.setScalar(v2 ? V2_SCALE : l.gen >= 2 ? MISSILE2_SCALE : 2.4);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffb36b', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        glow.scale.setScalar(1.4);
        glow.position.set(-0.55, 0, 0);
        group.add(glow);
        const flame = flameMesh();
        flame.visible = false;
        group.add(flame);
        this.group.add(group);
        m = { group, glow, flame, prev: l.progress, curr: l.progress, snap: l, trailAcc: 0, lightAcc: 0, last: null, k: 0, ...(v2 ? { v2 } : {}), ...(booster ? { booster } : {}) };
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
    // quem ainda está pousando não aparece no pátio ao mesmo tempo
    const landing: { x: number; y: number; plane: string; left: number }[] = [];
    for (const t of this.flights.values()) if (t.ghost >= 0 && t.snap.owner === this.mySlot) landing.push({ x: t.snap.bx!, y: t.snap.by!, plane: t.snap.plane, left: t.planes.length });
    for (const a of list) {
      // os caças do porta-aviões já aparecem no convés do modelo do navio
      if (a.state === 'building' || a.state === 'mission' || a.carrier || a.type === 'zeppelin') continue;
      const n = perBase.get(a.baseId) ?? 0;
      const slot = AIRBASE_SLOTS[n];
      const at = this.posOf(a.baseId);
      if (!slot || !at) continue;
      const due = a.state === 'maintenance' ? landing.find((g) => g.left > 0 && g.plane === a.type && Math.hypot(g.x - at.x, g.y - at.y) < 1) : undefined;
      if (due) {
        due.left--;
        continue;
      }
      perBase.set(a.baseId, n + 1);
      keep.add(a.id);
      // cargueiro: turboélice nas eras 1 e 2, o pesado de quatro motores a partir da Era Digital
      const kind = this.parkedKind({ type: a.type, gen: a.gen });
      let p = this.parked.get(a.id);
      if (p && p.kind !== kind) {
        p.group.removeFromParent();
        p = undefined;
      }
      if (!p) {
        p = { group: meshes(model(kind), this.mySlot, true), kind };
        // trem de pouso: o avião parado assenta nas rodas
        const af = airframe(kind as AirKind);
        if (af.gear.body.getAttribute('position')) p.group.add(meshes(af.gear, this.mySlot, true));
        // bombardeiro no pátio já armado, com as bombas sob as asas
        if (kind === 'bomber') p.group.add(meshes(model('stores'), this.mySlot, true));
        // o bombardeiro e o cargueiro são maiores que a vaga de caça
        if (kind === 'bomber') p.group.scale.setScalar(0.65);
        else if (kind === 'handley') p.group.scale.setScalar(HANDLEY_PAD);
        else if (kind === 'b17') p.group.scale.setScalar(B17_PAD);
        else if (kind === 're8') p.group.scale.setScalar(RE8_PAD);
        else if (kind === 'p38') p.group.scale.setScalar(P38_PAD);
        // os cargueiros voam grandes; no pátio encolhem para caber na vaga sem encostar na vizinha
        else if (kind === 'transport') p.group.scale.setScalar(0.44);
        else if (kind === 'transport2' || kind === 'airlifter') p.group.scale.setScalar(0.34);
        else if (kind === 'drone') p.group.scale.setScalar(0.6);
        // no voo os caças são maiores; no pátio voltam ao tamanho da vaga
        else if (kind === 'fighter' || kind === 'gripen' || kind === 'snipe' || kind === 'zero') p.group.scale.setScalar(1 / FIGHTER_SCALE);
        for (const w of af.parts) if (w.role === 'wire') p.group.add(nearOnly(meshes(w.layers, this.mySlot, false)));
        // avião de patim descansa com o nariz para cima
        p.group.rotation.set(0, slot.heading, af.anchors.tail?.pitch ?? 0, 'YZX');
        this.group.add(p.group);
        this.parked.set(a.id, p);
      }
      // com trem de pouso, a altura sai das rodas (pátio a 0,075); os modelos antigos seguem na altura de antes
      const af = airframe(p.kind as AirKind);
      p.group.position.set(at.x + slot.x, APRON_Y + (af.anchors.tail ? tailRide(af.anchors.tail, af.anchors.tail.pitch) : af.anchors.gearDrop) * p.group.scale.y, at.y + slot.z);
    }
    for (const [id, p] of this.parked)
      if (!keep.has(id)) {
        p.group.removeFromParent();
        this.parked.delete(id);
      }
  }

  private parkedKind(a: { type: Exclude<Craft['type'], 'zeppelin'>; gen: number }): AirKind {
    return a.type === 'fighter' ? this.fighterKind(this.mySlot, a.gen) : a.type === 'bomber' ? this.bomberKind(this.mySlot) : a.type === 'recon' ? this.reconKind(this.mySlot) : a.type === 'transport' && this.era >= 3 ? 'transport2' : a.type;
  }

  /** Modelo da aeronave em produção, para montar antes de ela aparecer no pátio (28/12); null no zepelim, que já vem no carregamento. */
  nextModel(a: Craft): { key: string; build: () => void } | null {
    if (a.type === 'zeppelin') return null;
    const kind = this.parkedKind({ type: a.type, gen: a.gen });
    return {
      key: `ar|${kind}`,
      build: () => {
        model(kind);
        if (kind === 'bomber') model('stores');
      },
    };
  }

  /**
   * Amostras para o pré-aquecimento (28/12): no pátio, em voo e com tudo que a aeronave acende (chama, hélice, luzes, trilha,
   * sombra). Os materiais são os mesmos de todas; `all` traz um avião de cada tipo que o jogador pode ter agora, senão só o caça.
   */
  warmers(all: boolean): THREE.Object3D[] {
    const kinds = new Set<AirKind>([this.fighterKind(this.mySlot, 1)]);
    if (all) for (const k of [this.bomberKind(this.mySlot), this.reconKind(this.mySlot), 'transport', 'airlifter'] as const) kinds.add(k);
    const out: THREE.Object3D[] = [...kinds].map((kind, i) => {
      const g = new THREE.Group();
      const af = airframe(kind);
      g.add(meshes(model(kind), this.mySlot, true), meshes(af.gear, this.mySlot, true), new AirRig(af, (l) => meshes(l, this.mySlot, false)).group);
      if (kind === 'bomber') g.add(meshes(model('stores'), this.mySlot, true));
      if (i === 0) {
        const ribbon = new THREE.BufferGeometry();
        ribbon.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
        ribbon.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12), 4));
        g.add(flameMesh(), propDisc(), new THREE.Sprite(navMaterial(2)), new THREE.Mesh(shadowGeometry(), shadowMaterial()), new THREE.Mesh(ribbon, ribbonMaterial()));
      }
      return g;
    });
    if (this.war(this.mySlot) === 1) out.push(this.airships.warmer(this.mySlot));
    return out;
  }

  private rebuildPlanes(t: TrackedFlight, f: Flight): void {
    for (const pl of t.planes) this.disposePlane(pl, true);
    t.planes = [];
    const kind: Kind = f.kind === 'recon' ? this.reconKind(f.owner) : f.plane === 'airlifter' ? 'airlifter' : f.plane === 'bomber' ? this.bomberKind(f.owner) : f.plane === 'fighter' ? this.fighterKind(f.owner, f.gen) : f.gen >= 2 ? 'gripen' : 'fighter';
    // pesados de quatro motores: um brilho e uma trilha por bocal, balanço lento no ar
    const big = kind === 'bomber' || kind === 'handley' || kind === 'b17' || kind === 'airlifter';
    const m = model(kind);
    if (!m.body.boundingBox) m.body.computeBoundingBox();
    const bb = m.body.boundingBox!;
    const af = airframe(kind as AirKind);
    const tipZ = af.anchors.tipZ;
    // bocais (o bombardeiro tem quatro: um brilho e uma trilha de condensação por motor)
    const NOZ = af.anchors.nozzles.map((n) => new THREE.Vector3(...n));
    t.ride = RUNWAY_Y + af.anchors.gearDrop;
    for (let i = 0; i < Math.min(4, f.count); i++) {
      const group = new THREE.Group();
      const rig = new AirRig(af, (l) => meshes(l, f.owner, false));
      group.add(rig.group);
      // brilho do motor atrás de cada avião
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffb46a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.position.copy(NOZ[0]!);
      glow.scale.setScalar(0.3);
      group.add(glow);
      // um brilho por bocal e, no bombardeiro, a carga de bombas sob as asas
      const nozzles: THREE.Sprite[] = [];
      let stores: THREE.Group | null = null;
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
      // hélice não tem brilho de jato
      const hub = PROPELLED[kind];
      const vintage = hub ? { discs: [] as THREE.Mesh[], tail: af.anchors.tail ?? null, pad: hub.pad, queue: hub.queue ?? 1.25 } : null;
      if (kind === 'recon' || vintage) glow.visible = false;
      if (vintage) {
        for (const sp of nozzles) sp.visible = false;
        for (const prop of af.parts.filter((q) => q.role === 'prop')) {
          const disc = propDisc();
          disc.position.set(...prop.pivot);
          disc.scale.setScalar(hub!.disc * af.scale);
          disc.visible = false;
          group.add(disc);
          vintage.discs.push(disc);
        }
      }
      // pós-combustor: um cone de chama por bocal dos caças (aceso na decolagem, no mergulho e no combate)
      const flame: THREE.Group[] = [];
      if (kind === 'fighter' || kind === 'gripen')
        for (const at of NOZ) {
          const fl = flameMesh();
          fl.position.copy(at).setX(at.x + 0.12);
          fl.visible = false;
          group.add(fl);
          flame.push(fl);
        }
      // luzes de navegação
      for (const [z, k] of [
        [-tipZ, 0],
        [tipZ, 1],
      ] as const) {
        if (vintage) break;
        const sp = new THREE.Sprite(navMaterial(k));
        sp.position.set(af.tipX, af.tipY + 0.02, z);
        sp.scale.setScalar(big ? 0.32 : 0.2);
        group.add(sp);
      }
      const strobe = new THREE.Sprite(navMaterial(2));
      strobe.position.set(...af.anchors.fin);
      strobe.scale.setScalar(big ? 0.55 : 0.38);
      if (!vintage) group.add(strobe);
      this.group.add(group);
      // fitas: condensação dos motores internos no bombardeiro; vapor das pontas das asas no caça
      // bombardeiro: uma trilha de condensação por motor (quatro), que se junta em duas faixas largas mais atrás
      // o B-17 voa alto e deixa uma trilha por motor; Zero e P-38, o vapor nas curvas fechadas; os aviões de 1914, nenhuma
      const ribbonAt = vintage && !['b17', 'zero', 'p38'].includes(kind) ? [] : big ? NOZ.map((v) => v.clone().setX(v.x - 0.05)) : [new THREE.Vector3(bb.min.x * 0.2, 0, -tipZ), new THREE.Vector3(bb.min.x * 0.2, 0, tipZ)];
      const ribbons = ribbonAt.map(() => (big ? new Ribbon(6, 0.05, 0.75, [1, 1, 1], 0.42, 0.12) : new Ribbon(0.8, 0.035, 0.16, [1, 1, 1], 0.7)));
      for (const r of ribbons) this.group.add(r.mesh);
      const shadow = new THREE.Mesh(shadowGeometry(), shadowMaterial());
      shadow.renderOrder = 1;
      this.group.add(shadow);
      t.planes.push({ group, glow, rig, att: new Attitude(), ctl: { roll: 0, pitch: 0, yaw: 0, flap: 0, gear: t.takeoff >= 0 ? 1 : 0, bay: 0, ramp: 0, spin: 0 }, at: new THREE.Vector3(), vel: new THREE.Vector3(), slot: null, yaw: t.heading, wheels: false, thr: 0, vintage, trailAcc: Math.random() * 0.1, flame, strobe, ribbons, ribbonAt, shadow, shadowSize: [(bb.max.x - bb.min.x) * 0.85, tipZ * 1.25], bomb: bombBayOf(af), big, blink: Math.random() * 1.3, stores, nozzles, sway: Math.random() * 10 });
    }
  }

  private landedAll(t: TrackedFlight): boolean {
    return t.land !== null && t.land.time > t.land.touchAt + (t.planes.length - 1) * LAND_GAP + (2 * (RUNWAY_X1 - RUNWAY_X0)) / t.land.va + 0.3;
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
    if (t.ghost >= 0) {
      t.ghost += dt;
      cx = f.bx!;
      cy = f.by!;
    } else if (f.vx !== undefined && f.vy !== undefined) {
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
    if (t.lastC && dt > 0 && t.ghost < 0) t.speed += (Math.hypot(cx - t.lastC.x, cy - t.lastC.y) / dt - t.speed) * Math.min(1, dt * 3);
    t.lastC = (t.lastC ?? new THREE.Vector2()).set(cx, cy);
    const bomber = f.plane === 'bomber';
    const old = t.planes.some((q) => q.vintage);
    const second = this.war(f.owner) === 2;
    const cls: AirClass =
      f.kind === 'recon'
        ? old
          ? second
            ? 'lightning'
            : 'spotter'
          : 'recon'
        : f.plane === 'airlifter'
          ? 'airlifter'
          : bomber
            ? second
              ? 'fortress'
              : old
                ? 'giant'
                : 'bomber'
            : old
              ? second
                ? 'warbird'
                : 'biplane'
              : f.gen >= 2
                ? 'gripen'
                : 'fighter';
    const prof = FLIGHT_PROFILE[cls];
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
    let v = t.v;
    // chegada: perto da base e de frente para ela, entra na curva da aproximação (uma vez só)
    if (f.state !== 'returning' || f.engaged) t.land = null;
    else if (!t.land && hasBase && t.takeoff < 0 && dt > 0 && t.speed > 0.5) {
      const hx = bx - t.pos.x;
      const hy = by - t.pos.y;
      const hd = Math.hypot(hx, hy);
      if (hd < LAND_RADIUS && (hd < 6 || Math.abs(angDiff(Math.atan2(hy, hx), t.heading)) < 0.8)) t.land = planLanding(t.pos.x, t.pos.y, t.heading, Math.max(3, t.v), Math.max(4.5, t.speed * 0.95), t.alt, bx, by);
    }
    if (t.land) {
      t.land.time += dt;
      const at = landingAt(t.land, t.land.time, 0, landPt);
      const step = angDiff(at.heading, t.heading);
      if (dt > 0) {
        v = Math.hypot(at.x - t.pos.x, at.y - t.pos.y) / dt;
        t.st.load.x += (step / dt - t.st.load.x) * (1 - Math.exp(-dt * prof.rollF));
        t.st.load.v = 0;
        t.st.turn = t.st.load.x;
      }
      t.heading += step;
      t.pos.set(at.x, at.y);
    } else if (rolling) {
      t.pos.set(bx + RUNWAY_X1, by + RUNWAY_Z);
      t.heading = 0;
      t.st.turn = t.st.load.x = t.st.load.v = 0;
      v = 5.9;
    } else if (dist > 40 && t.takeoff < 0) {
      // salto grande (entrou na tela, reconexão): reposiciona sem voar o caminho
      t.pos.set(cx, cy);
      t.heading = f.heading;
      t.st.turn = t.st.load.x = t.st.load.v = 0;
      for (const pl of t.planes) pl.slot = null;
    } else if (t.speed > 0.05 || dist > 0.2) {
      // persegue um ponto um pouco à frente do centro, com raio de curva limitado
      const lead = 0.5;
      const ax = cx + Math.cos(f.heading) * t.speed * lead - t.pos.x;
      const ay = cy + Math.sin(f.heading) * t.speed * lead - t.pos.y;
      const want = Math.hypot(ax, ay) > 0.3 ? Math.atan2(ay, ax) : f.heading;
      const d = angDiff(want, t.heading);
      // só acelera para alcançar o ponto quando ele está à frente; na meia-volta, tira motor e fecha a curva (correr
      // atrás de um ponto que ficou para trás faria o avião girar em volta dele). O motor responde com inércia
      const ahead = Math.max(0, Math.cos(d));
      const chase = t.speed * (0.8 + 0.2 * ahead) + Math.min(t.speed * 1.1 + 1, dist * 0.9) * ahead * ahead;
      v += (chase - v) * (1 - Math.exp(-dt * 3));
      // logo depois de sair do chão a curva é aberta (o avião ainda ganha velocidade)
      const maxTurn = Math.max(prof.turnMin, v / (TURN_RADIUS * prof.turnK)) * (t.takeoff >= 0 ? 0.45 : 1);
      // primeiro rola, depois vira (`steer`)
      t.heading += steer(t.st, d, maxTurn, prof, dt);
      t.pos.x += Math.cos(t.heading) * v * dt;
      t.pos.y += Math.sin(t.heading) * v * dt;
    }
    t.v = v;
    // altitude: decolagem/pouso perto da base e mergulho perto do alvo
    const nearBase = hasBase ? smooth(1.5, AIRFIELD_RADIUS, Math.hypot(t.pos.x - bx, t.pos.y - by)) : 1;
    let dive = 0;
    if (f.kind === 'strike' && !bomber && f.tx !== undefined && f.ty !== undefined) {
      const dt2 = Math.hypot(t.pos.x - f.tx, t.pos.y - f.ty);
      dive = f.state === 'outbound' ? smooth(ATTACK_RADIUS, 4, dt2) : smooth(ATTACK_RADIUS * 0.8, 2, dt2);
    }
    const wantAlt = 0.35 + (ALTITUDE + (f.kind === 'recon' ? 1.5 : bomber ? 0.8 : f.plane === 'airlifter' || f.plane === 'transport' ? TRANSPORT_EXTRA : 0) - 0.35) * nearBase;
    const targetAlt = wantAlt + (DIVE_ALTITUDE - wantAlt) * dive * nearBase;
    if (rolling) {
      t.alt = 0.3;
      t.climb = 0;
    } else {
      // mola sem ricochete: entra na subida e sai dela em curva, com a pressa da classe
      const k = { x: t.alt, v: t.climb };
      spring(k, Math.max(targetAlt, t.takeoff >= 0 ? 0.3 + (t.takeoff - TAKEOFF_ROLL) * 1.6 : 0), 0.9 + prof.pitchF * 0.22 + dive * 0.8, 1, dt);
      t.alt = k.x;
      t.climb = k.v;
    }
    const climb = t.climb;
    const groundSpeed = Math.max(4, t.speed, v);
    // corrida de bombardeio: asas niveladas e rumo firme sobre o alvo
    const toTarget = f.tx !== undefined && f.ty !== undefined ? Math.hypot(t.pos.x - f.tx, t.pos.y - f.ty) : Infinity;
    const run = bomber && f.kind === 'strike' && f.state === 'outbound' ? smooth(ATTACK_RADIUS * 1.2, ATTACK_RADIUS * 0.5, toTarget) : 0;
    // curva coordenada: a inclinação vem da taxa de curva pedida e da velocidade (tan φ = v·ω/g)
    const bank = bankFor(t.st.load.x, groundSpeed, prof) * (1 - run * 0.6);
    // portas do compartimento e rampa: abrem na chegada ao alvo e fecham na saída
    // (bombardeiro: abrem antes da passagem e só fecham depois da última bomba)
    const dropping = !!t.run && t.run.next.some((k) => k < BOMBS_PER_BOMBER);
    const open = dropping ? 1 : bomber ? (f.state === 'outbound' && !t.run ? smooth(BOMB_RUN + 7, BOMB_RUN, toTarget) : 0) : f.state === 'outbound' ? smooth(15, 9, toTarget) : smooth(9, 3, toTarget);
    // flares: na recuperação do mergulho de ataque e de vez em quando no combate aéreo
    if (f.plane === 'fighter' && !old) {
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
    const landK = t.land ? 1 : 0;
    const cruise = prof.sway * nearBase * (1 - dive);
    const spread = bomber ? 2.5 : f.plane === 'airlifter' ? 3.4 : f.kind === 'recon' ? 1 : old ? FIGHTER_SCALE * 1.3 : FIGHTER_SCALE;
    // potência do motor (pós-combustor dos caças): decolagem, subida, mergulho e combate
    const thrBase = Math.max(t.takeoff >= 0 ? 1 : 0, dive * 0.9, f.engaged ? 0.85 : 0, Math.min(1, Math.max(0, climb) * 0.4));
    const cosB = Math.cos(bank);
    const sinB = Math.sin(bank);
    for (let i = 0; i < n; i++) {
      const pl = t.planes[i]!;
      const [back, side] = FORMATION[i]!;
      const tail = pl.vintage?.tail?.pitch ?? 0;
      const pad = pl.vintage?.pad ?? 1;
      /** tamanho do avião no quadro: na cabeceira o quadrimotor tem o tamanho do pátio e cresce na corrida */
      let size = 1;
      const tt = t.t + t.phase;
      let lat = side * spread;
      let along = back * spread;
      let up = i * 0.12;
      // ar mexido: o ala corrige pouco e devagar em volta do seu lugar
      if (i > 0) {
        lat += 0.07 * Math.sin(tt * 0.7 + i * 1.7) * cruise;
        up += 0.05 * Math.sin(tt * 0.9 + i * 2.3) * cruise;
        along += 0.08 * Math.sin(tt * 0.5 + i * 0.9) * cruise;
      }
      // combate: a formação abre e os aviões sobem e descem ao cruzar
      if (f.engaged) {
        along -= i * 1.4;
        up += 1.3 * Math.sin(t.t * DOGFIGHT_SPIN * 0.5 + t.phase + i * 0.8);
      }
      // ataque: a formação vira fila e os aviões mergulham um atrás do outro
      lat *= 1 - dive;
      along = along * (1 - dive) - i * 2.2 * dive;
      up = up * (1 - dive) + i * 0.5 * dive;
      // decolagem/pouso: fila indiana sobre a pista
      lat *= nearBase;
      along = along * nearBase - i * 1.6 * spread * (1 - nearBase);
      // os alas ficam no plano das asas do líder: na curva, o de dentro desce e o de fora sobe
      let x = t.pos.x + fwdX * along + rgtX * lat * cosB;
      let y = t.pos.y + fwdY * along + rgtY * lat * cosB;
      let alt = t.alt + up * nearBase - lat * sinB * 0.8;
      let thr = thrBase;
      /** na pista (corrida e rolagem do pouso): posição e rumo mandados, sem a folga da formação */
      let onRails = 0;
      let railYaw = 0;
      let railPitch = 0;
      let flapWant = f.engaged ? 0.15 : 0;
      let gearWant = 0;
      if (t.takeoff >= 0) {
        // corrida na pista, um avião de cada vez: acelera, levanta o nariz e sai do chão; depois se junta à formação
        const tr = t.takeoff - i * TAKEOFF_GAP;
        const g = this.ground(bx, by);
        const acc = (2 * (RUNWAY_X1 - RUNWAY_X0)) / (TAKEOFF_ROLL * TAKEOFF_ROLL);
        let rx: number;
        let ralt: number;
        let rp: number;
        // a roda do nariz sai do chão antes, as principais um pouco depois; a subida começa em curva
        const off = TAKEOFF_ROLL * 0.86;
        const hop = Math.max(0, tr - off);
        const climbOut = hop < 1 ? 0.85 * hop * hop : 0.85 + 1.7 * (hop - 1);
        if (tr < 0) {
          // na fila da cabeceira, motor acelerando
          rx = RUNWAY_X0 - (i >= 2 ? 0.5 : 0);
          ralt = t.ride + g;
          rp = tail;
          thr = 0.3;
        } else if (tr < TAKEOFF_ROLL) {
          rx = RUNWAY_X0 + 0.5 * acc * tr * tr;
          ralt = t.ride + g + climbOut;
          // com patim, a cauda sobe primeiro (corrida nivelada) e só depois o nariz levanta
          rp = tail * (1 - smooth(TAKEOFF_ROLL * 0.15, TAKEOFF_ROLL * 0.5, tr)) + 0.19 * smooth(TAKEOFF_ROLL * 0.62, TAKEOFF_ROLL * 0.95, tr);
          thr = 1;
        } else {
          const e = tr - TAKEOFF_ROLL;
          rx = RUNWAY_X1 + acc * TAKEOFF_ROLL * e;
          ralt = t.ride + g + climbOut;
          rp = 0.19 + 0.06 * smooth(0, 0.8, e);
          thr = 1;
        }
        // o biplano é largo demais para esperar lado a lado: fila indiana, que se desfaz na corrida
        if (pl.vintage) rx -= i * pl.vintage.queue * (1 - smooth(0, TAKEOFF_ROLL, tr));
        const rz = RUNWAY_Z + (i % 2 ? 0.35 : -0.35) * (tr < TAKEOFF_ROLL ? 1 : 0) * (pl.vintage ? 0.3 : 1);
        const w = smooth(TAKEOFF_ROLL, TAKEOFF_ROLL + 2.4, tr);
        size = pad + (1 - pad) * smooth(TAKEOFF_ROLL * 0.2, TAKEOFF_ROLL + 1.2, tr);
        x = bx + rx + (x - (bx + rx)) * w;
        y = by + rz + (y - (by + rz)) * w;
        alt = ralt + (alt - ralt) * w;
        onRails = 1 - smooth(TAKEOFF_ROLL, TAKEOFF_ROLL + 0.8, tr);
        railPitch = rp;
        gearWant = tr < TAKEOFF_ROLL + 0.5 ? 1 : 0;
        flapWant = 0.55 * (1 - smooth(TAKEOFF_ROLL + 0.8, TAKEOFF_ROLL + 2.2, tr));
      }
      if (t.land) {
        // aproximação e pouso: todos na mesma curva, um atrás do outro; cada um sai do seu lugar na formação aos poucos
        const l = t.land;
        const at = landingAt(l, l.time - i * LAND_GAP, i * 1.5 * spread, landPt);
        const w = i === 0 ? 1 : smooth(0, 2.6, l.time);
        const g = this.ground(bx, by);
        // desce sem degraus e chega ao chão já quase nivelado (arredondamento)
        const drop = smooth(0, 1, at.down);
        const ralt = t.ride + g + Math.max(0, l.alt0 - t.ride - g) * (1 - drop);
        const back0 = back * spread;
        const lat0 = side * spread;
        x = at.x;
        y = at.y;
        alt = ralt;
        if (w < 1) {
          const lead = landingAt(l, l.time, 0, landPt2);
          const c = Math.cos(lead.heading);
          const n = Math.sin(lead.heading);
          const lralt = t.ride + g + Math.max(0, l.alt0 - t.ride - g) * (1 - smooth(0, 1, lead.down)) + i * 0.12;
          x = lead.x + c * back0 - n * lat0 + (x - (lead.x + c * back0 - n * lat0)) * w;
          y = lead.y + n * back0 + c * lat0 + (y - (lead.y + n * back0 + c * lat0)) * w;
          alt = lralt + (alt - lralt) * w;
        }
        railYaw = l.dir > 0 ? 0 : Math.PI;
        onRails = smooth(0.82, 1, at.down);
        // nariz para cima no arredondamento; as rodas principais tocam primeiro e o nariz desce depois, na corrida
        railPitch = 0.03 + 0.12 * smooth(0.8, 1, at.down) * (1 - smooth(0.05, 0.4, at.rolled)) - 0.03 * smooth(0, 0.4, at.rolled);
        // com patim: toca nas rodas e a cauda desce conforme perde velocidade
        if (tail) railPitch = 0.03 + 0.07 * smooth(0.8, 1, at.down) + (tail - 0.1) * smooth(0.25, 0.75, at.rolled);
        size = 1 + (pad - 1) * smooth(0.45, 1, at.down);
        thr = Math.min(thr, 0.12);
        gearWant = at.down > 0.3 ? 1 : 0;
        flapWant = smooth(0.1, 0.6, at.down);
      }
      // ar por baixo das asas grandes: sobe e desce devagar, sem balançar o avião
      if (pl.big && t.takeoff < 0) alt += (0.06 * Math.sin(this.time * 0.5 + pl.sway) + 0.025 * Math.sin(this.time * 1.2 + pl.sway * 2)) * nearBase * (1 - landK);

      // cada avião voa até o seu lugar (mola com a velocidade do lugar somada: sem atraso fixo e sem tranco)
      const want = tmpA.set(x, alt, y);
      if (!pl.slot || pl.at.distanceToSquared(want) > 400) {
        pl.at.copy(want);
        pl.vel.set(fwdX * groundSpeed, 0, fwdY * groundSpeed);
        pl.yaw = onRails > 0.5 ? railYaw : t.heading;
        pl.slot = want.clone();
        if (tail && onRails > 0.5) pl.att.set(0, railPitch);
      } else if (dt > 0) {
        const sv = tmpB.copy(want).sub(pl.slot).divideScalar(dt);
        pl.slot.copy(want);
        const w = (i === 0 ? 9 : prof.station) * (1 - onRails) + 14 * onRails;
        for (let left = dt; left > 1e-6; ) {
          const h = Math.min(left, 1 / 60);
          tmpC.copy(want).sub(pl.at).multiplyScalar(w * w).addScaledVector(sv, 2 * w).addScaledVector(pl.vel, -2 * w);
          pl.vel.addScaledVector(tmpC, h);
          pl.at.addScaledVector(pl.vel, h);
          left -= h;
        }
      }
      const gy = this.ground(pl.at.x, pl.at.z);
      if (onRails > 0) pl.at.y = Math.max(pl.at.y, gy + t.ride);

      // rumo e arfagem pela trajetória de verdade; na pista, pelo eixo dela
      const hv = Math.hypot(pl.vel.x, pl.vel.z);
      const course = hv > 1.2 ? Math.atan2(pl.vel.z, pl.vel.x) : pl.yaw;
      const wantYaw = course + angDiff(railYaw, course) * onRails;
      const yawBefore = pl.yaw;
      pl.yaw += angDiff(wantYaw, pl.yaw) * (1 - Math.exp(-dt * 9));
      const yawRate = dt > 0 ? angDiff(pl.yaw, yawBefore) / dt : 0;
      const g = Math.min(1, Math.abs(Math.tan(bank)) * 0.55);
      let pitchWant = Math.atan2(pl.vel.y, Math.max(4, hv)) * prof.pitchGain + prof.aoa * (1 + 2.2 * g);
      pitchWant += (railPitch - pitchWant) * onRails;
      // o ala inclina junto com o líder (um instante depois) e um pouco para o lado do lugar que está buscando
      const err = i > 0 ? (want.x - pl.at.x) * rgtX + (want.z - pl.at.z) * rgtY : 0;
      const rollWant = (bank + Math.max(-0.3, Math.min(0.3, err * 0.35))) * (1 - onRails);
      pl.att.step(rollWant, pitchWant, prof, dt, (i === 0 ? 1.3 : 1.1 - i * 0.08) + (pl.vintage ? onRails * 0.9 : 0));
      const c = pl.ctl;
      const ck = 1 - Math.exp(-dt * 10);
      c.roll += (pl.att.roll.v * 0.55 - c.roll) * ck;
      c.pitch += (pl.att.pitch.v * 0.9 + g * 0.35 + (onRails ? railPitch * 2 : 0) - c.pitch) * ck;
      c.yaw += (yawRate * 0.25 - c.yaw) * ck;
      c.flap += Math.max(-dt * 0.7, Math.min(dt * 0.7, flapWant - c.flap));
      // o trem leva ~1,2 s para recolher ou baixar
      c.gear += Math.max(-dt * 0.85, Math.min(dt * 0.85, gearWant - c.gear));
      c.bay += ((bomber && f.kind === 'strike' ? open : 0) - c.bay) * (1 - Math.exp(-dt * 4));
      c.ramp = f.kind === 'paradrop' ? open : 0;
      pl.thr += (thr - pl.thr) * (1 - Math.exp(-dt * 3));
      thr = pl.thr;
      c.spin = pl.vintage ? 30 + thr * 16 : 26 + thr * 14;
      if (pl.vintage) for (const d of pl.vintage.discs) d.visible = dt > 0;
      pl.rig.pose(c, dt);
      alt = pl.at.y;
      x = pl.at.x;
      y = pl.at.z;
      const yaw = pl.yaw;
      pl.group.position.copy(pl.at);
      const skid = pl.vintage?.tail;
      if (skid && onRails > 0) pl.group.position.y += (tailRide(skid, pl.att.pitch.x) - tailRide(skid, 0)) * onRails * size;
      if (pad !== 1) {
        // menor na pista: desce o que as pernas encolheram, para as rodas seguirem no chão
        pl.group.scale.setScalar(size);
        pl.group.position.y -= (t.ride - RUNWAY_Y) * (1 - size);
      }
      // guinada, depois arfagem, depois rolagem (inclina para dentro das curvas)
      pl.group.rotation.set(pl.att.roll.x, -yaw, pl.att.pitch.x, 'YZX');
      // toque na pista: um sopro de borracha em cada perna
      const wheels = alt < gy + t.ride + 0.03;
      if (wheels && !pl.wheels && landK > 0)
        for (const sz of [-1, 1])
          for (let q = 0; q < 2; q++)
            this.emit(tmpC.set(x - Math.sin(yaw) * sz * 0.3, gy + 0.12, y + Math.cos(yaw) * sz * 0.3), { life: 0.9 + q * 0.3, size0: 0.15, size1: pl.big ? 1.3 : 0.8, peak: 0.5, tone: 0.95, vx: Math.cos(yaw) * (1.2 - q), vy: 0.25, vz: Math.sin(yaw) * (1.2 - q) });
      pl.wheels = wheels;
      // bombas sob as asas só na ida; na volta a esquadrilha já despejou a carga
      if (pl.stores) pl.stores.visible = f.state === 'outbound' && !(t.run && (t.run.next[i] ?? 0) >= BOMBS_PER_BOMBER);
      // motor: em cruzeiro só um calor discreto no bocal; o pós-combustor acende firme, com um tremor fino
      const beat = 1 + 0.05 * Math.sin(this.time * 61 + pl.sway) + 0.03 * Math.sin(this.time * 97 + pl.sway * 3);
      const glowMat = pl.glow.material as THREE.SpriteMaterial;
      glowMat.opacity = (pl.big ? 0.1 + thr * 0.3 : 0.12 + thr * 0.45) * beat;
      glowMat.color.set(thr > 0.6 && !pl.big ? '#ffd2a0' : '#ffb46a');
      pl.glow.scale.setScalar((pl.big ? 0.24 + thr * 0.12 : (0.24 + thr * 0.2) / Math.sqrt(pl.nozzles.length + 1)) * beat);
      for (const nz of pl.nozzles) nz.scale.copy(pl.glow.scale);
      for (const fl of pl.flame) {
        fl.visible = thr > 0.35;
        const r = pl.flame.length > 1 ? 0.24 : 0.4;
        if (fl.visible) fl.scale.set((0.12 + (thr - 0.35) * 0.8) * beat, r, r);
      }
      // estroboscópio: dois piscos rápidos a cada 1,3 s
      const ph = (this.time + pl.blink) % 1.3;
      pl.strobe.visible = ph < 0.05 || (ph > 0.14 && ph < 0.19);
      // sombra no chão, mais larga e mais fraca com a altura
      const h = Math.max(0, alt - gy);
      pl.shadow.position.set(x, gy + 0.06, y);
      pl.shadow.rotation.y = -yaw;
      // o sol está longe: a sombra não cresce com a altura, só fica um pouco mais difusa (um pouco maior)
      const sk = 1 + h * 0.02;
      pl.shadow.visible = h < 14;
      pl.shadow.scale.set(pl.shadowSize[0] * sk * size, 1, pl.shadowSize[1] * sk * size);
      // fitas: condensação contínua dos bombardeiros acima de 5 de altitude; vapor nas pontas das asas dos caças só sob
      // carga (curva fechada, recuperação do mergulho, combate)
      const pull = dive > 0.3 && climb > 0.6 ? 0.6 : 0;
      const vapor = Math.min(1, Math.abs(pl.att.roll.x) * 0.8 + pull + (f.engaged ? 0.2 : 0));
      const strength = (pl.big ? smooth(4.5, 6.5, alt) : smooth(0.5, 0.95, vapor)) * (1 - landK);
      pl.group.updateMatrixWorld();
      for (let k = 0; k < pl.ribbons.length; k++) {
        tmpRib.copy(pl.ribbonAt[k]!).applyMatrix4(pl.group.matrixWorld);
        pl.ribbons[k]!.step(dt, tmpRib, strength);
      }
      // fumaça leve dos motores só com o pós-combustor aceso (o rastro de cruzeiro fica com as fitas)
      if (alt > 1 && thr > 0.5 && !pl.big && !pl.vintage) {
        pl.trailAcc += dt;
        if (pl.trailAcc > 0.09) {
          pl.trailAcc = 0;
          const tail = new THREE.Vector3(-1, 0, 0).applyEuler(pl.group.rotation).multiplyScalar(1.1).add(pl.group.position);
          this.emit(tail, { life: 0.8 + dive * 0.5, size0: 0.16, size1: 0.8, peak: 0.25 + dive * 0.2, tone: 1 });
        }
      }
    }
    if (bomber && f.kind === 'strike') this.frameBombRun(t);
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
    this.airships.frame(dt, T);
    for (const m of this.missiles.values()) {
      const l = m.snap;
      // 22/11: com o início e a duração da fase, o progresso sai do relógio estimado do servidor (contínuo); sem eles
      // (servidor antigo), a interpolação do progress arredondado de cada snapshot
      const k = l.at !== undefined && l.dur ? Math.max(0, Math.min(1, (T * TICK_RATE - l.at) / l.dur)) : Math.min(1, m.prev + (m.curr - m.prev) * alpha);
      m.k = k;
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
    if (m.v2) {
      this.frameV2Standing(m, l, k, dt);
      return;
    }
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

  /** Fase do lançamento da base `siloId`, para a carreta dela; só a do V-2. */
  padPhase(siloId: number): PadPhase {
    for (const m of this.missiles.values()) {
      if (!m.v2 || m.snap.siloId !== siloId) continue;
      const st = m.snap.state;
      if (st === 'preparing') return { stage: 'preparing', k: m.k };
      if (st === 'armed') return { stage: 'standing', k: 1 };
      // o próximo só ocupa a carreta quando este já vai longe
      if (st === 'launching' || m.k < 0.3) return { stage: 'gone', k: 1 };
    }
    return null;
  }

  /** Altura do centro do V-2 de pé na mesa. */
  private v2Rest(l: Launch): number {
    return this.ground(l.fx, l.fy) + TABLE + V2_BASE * V2_SCALE;
  }

  /** V-2 no preparo: sobe com o braço da carreta e, já de pé, solta o oxigênio frio que evapora pelo meio do corpo. */
  private frameV2Standing(m: TrackedMissile, l: Launch, k: number, dt: number): void {
    const angle = rocketAngle(k);
    rocketPose(angle, m.group.position, m.group.quaternion);
    m.group.position.add(tmpA.set(l.fx, this.ground(l.fx, l.fy), l.fy));
    m.flame.visible = false;
    m.glow.visible = false;
    if (angle < Math.PI / 2 - 1e-3) return;
    m.trailAcc += dt;
    if (m.trailAcc < (k >= 1 ? 0.24 : 0.14)) return;
    m.trailAcc = 0;
    const side = Math.random() * Math.PI * 2;
    const [c, s] = [Math.cos(side), Math.sin(side)];
    this.emit(tmpA.set(l.fx + c * 0.2, m.group.position.y - 0.2 + Math.random() * 0.35, l.fy + s * 0.2), {
      life: 1.8 + Math.random(),
      size0: 0.2,
      size1: 0.9 + Math.random() * 0.6,
      peak: 0.5,
      tone: 1.05,
      vx: c * 0.35 + 0.2,
      vy: -0.4,
      vz: s * 0.35,
    });
  }

  /** V-2 na contagem: primeiro uma chama curta, ainda presa ao chão; depois o empuxo cheio, com a fumaça rolando em roda. */
  private frameV2Ignition(m: TrackedMissile, l: Launch, k: number, dt: number): void {
    const base = this.ground(l.fx, l.fy);
    const pre = smooth(0.22, 0.4, k) * 0.4 + smooth(0.68, 1, k) * 0.6;
    rocketPose(Math.PI / 2, m.group.position, m.group.quaternion);
    const shake = pre * pre * 0.03;
    m.group.position.add(tmpA.set(l.fx + (Math.random() - 0.5) * shake, base, l.fy + (Math.random() - 0.5) * shake));
    m.flame.visible = pre > 0;
    m.flame.scale.set(0.25 + pre * 0.75 * (0.8 + Math.random() * 0.4), 0.26 + pre * 0.16, 0.26 + pre * 0.16);
    m.glow.visible = pre > 0;
    m.glow.scale.setScalar(0.5 + pre * 1.6);
    (m.glow.material as THREE.SpriteMaterial).opacity = pre;
    if (pre <= 0) return;
    m.trailAcc += dt;
    if (m.trailAcc > 0.04) {
      m.trailAcc = 0;
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 1.2 + pre * 4.2 + Math.random() * 1.4;
        this.emit(tmpA.set(l.fx + Math.cos(a) * 0.4, base + 0.25, l.fy + Math.sin(a) * 0.4), { life: 1.6 + pre * 2.2, size0: 0.7, size1: 2.2 + pre * 3.4, peak: 0.45 + pre * 0.35, tone: 0.98, vx: Math.cos(a) * v, vy: 0.25 + pre * 0.9, vz: Math.sin(a) * v });
      }
    }
    this.effects.flares.feed(`silo:${l.id}`, 'silo', tmpA.set(l.fx, base + 0.5, l.fy), Math.min(1, pre * 1.2));
    m.lightAcc += dt;
    if (m.lightAcc > 0.12) {
      m.lightAcc = 0;
      this.effects.light(tmpA.set(l.fx, base + 0.8, l.fy), '#ffc27a', 40 + pre * 220, 20, 0.18);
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
    if (m.v2) {
      this.frameV2Ignition(m, l, k, dt);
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
    if (m.v2) {
      // da mesa de lançamento: os primeiros metros são devagar e na vertical
      const lift = this.v2Rest(l) - 0.6;
      pos.y += lift * Math.pow(1 - Math.min(1, k * 8), 2);
      ahead.y += lift * Math.pow(1 - Math.min(1, (k + 0.004) * 8), 2) + 0.02 * (1 - Math.min(1, k * 8));
    } else if (l.gen >= 2) {
      const lift = 1.7 * Math.pow(1 - Math.min(1, k * 8), 2);
      pos.y += lift;
      ahead.y += 1.7 * Math.pow(1 - Math.min(1, (k + 0.004) * 8), 2);
    }
    const dir = ahead.sub(pos);
    if (dir.lengthSq() > 1e-8) {
      dir.normalize();
      if (m.v2) rocketHeading(dir, m.group.quaternion);
      else m.group.quaternion.setFromUnitVectors(AXIS, dir);
    }
    m.group.position.copy(pos);
    const reentry = Math.max(0, (k - 0.8) / 0.2);
    const flicker = 0.8 + Math.random() * 0.45;
    m.flame.visible = true;
    // a chama do V-2 sai de uma tubeira só, da largura da cauda
    if (m.v2) m.flame.scale.set((1.2 - reentry * 0.6) * flicker, 0.42, 0.42);
    else m.flame.scale.set((1.3 - reentry * 0.6) * flicker, 1.15, 1.15);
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
    const ship = this.airships.of(missionId);
    return ship ? [ship] : (this.flights.get(missionId)?.planes.map((p) => p.group) ?? []);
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
    const old = this.vintageFlight(e.missionId);
    // rajada do canhão: ~16 traçantes em ~1 s saindo do nariz do atirador, que acompanham os dois aviões em movimento
    this.bursts.push({ shooter, from: new THREE.Vector3(e.from.x, ALTITUDE, e.from.y), victim, to: new THREE.Vector3(e.to.x, ALTITUDE, e.to.y), next: this.time, left: old ? AIR_MG.rounds : 16, kill: e.kill, old });
  }

  private frameBursts(): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]!;
      if (this.time < b.next) continue;
      // no ritmo da gravação, sem acumular o atraso do quadro
      b.next = b.old ? Math.max(b.next + AIR_MG.gap, this.time) : this.time + 0.06;
      b.left--;
      const from = b.shooter?.parent ? b.shooter.position : b.from;
      if (b.ground) {
        // rasante: cada tiro cai um pouco mais à frente na linha, levantando terra
        const g = b.ground;
        const k = 1 - b.left / (b.old ? AIR_MG.rounds : 18);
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
        const rig = new AirRig(airframe('drone'), (l) => meshes(l, d.owner, false));
        const group = new THREE.Group();
        group.add(rig.group);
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
          rig,
          att: new Attitude(),
          rate: 0,
          ctl: { roll: 0, pitch: 0, yaw: 0, flap: 0, gear: 1, bay: 0, ramp: 0, spin: 0 },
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
      t.rate += (rate - t.rate) * (1 - Math.exp(-dt * 8));
      t.att.step(bankFor(t.rate, Math.max(4, d.speed), FLIGHT_PROFILE.drone), Math.atan2(d.climb, Math.max(1, d.speed)), FLIGHT_PROFILE.drone, dt);
      t.bank = t.att.roll.x;
      t.pitch = t.att.pitch.x;
      const g = t.group;
      g.visible = this.hiddenDrone !== id;
      g.position.copy(t.pos);
      g.rotation.set(t.bank, -t.heading, t.pitch, 'YZX');
      const gy = this.ground(t.pos.x, t.pos.z);
      const c = t.ctl;
      c.roll = t.att.roll.v * 0.6;
      c.pitch = t.att.pitch.v * 0.9 + Math.abs(t.bank) * 0.25;
      c.yaw = t.rate * 0.2;
      // decola com o trem baixado e o recolhe na subida
      c.gear += Math.max(-dt * 0.7, Math.min(dt * 0.7, (t.pos.y - gy < 2 && d.climb > -0.5 ? 1 : 0) - c.gear));
      c.spin = 34 + d.speed;
      t.rig.pose(c, dt);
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
    const old = this.vintage(owner);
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
        left: old ? AIR_MG.rounds : 18,
        kill: false,
        old,
        ground: { start: lineStart, dir: flat, len: 6, dust: fx.dust },
      });
      fx.gun(from.x, from.z);
      // míssil ar-terra logo depois da rajada, saindo do cabide sob a asa; o biplano solta uma bomba leve
      const m = old ? bombletMesh() : shotMesh();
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
        bomb: old,
        dur: 0.9 + Math.min(0.8, from.distanceTo(aim) / 25),
        drop: 0.35,
        smoke: 0,
        onLaunch: old ? undefined : () => fx.launch(from.x, from.z),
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
        (s.mesh.children[1] as THREE.Sprite | undefined)?.material.dispose();
        this.shots.splice(i, 1);
        continue;
      }
      // solta do trilho e cai um pouco, o motor acende e acelera (posição com aceleração), curvando para o alvo
      const k = t * t * (1.6 - 0.6 * t);
      const prev = s.mesh.position.clone();
      s.mesh.position.lerpVectors(s.from, to, k);
      if (s.bomb) s.mesh.position.set(s.from.x + (to.x - s.from.x) * t, s.from.y + (to.y - s.from.y) * t * t, s.from.z + (to.z - s.from.z) * t);
      else s.mesh.position.y -= s.drop * Math.sin(Math.min(1, t * 4) * Math.PI) * (1 - t);
      const dir = tmpB.copy(s.mesh.position).sub(prev);
      if (dir.lengthSq() > 1e-8) s.mesh.quaternion.setFromUnitVectors(AXIS, dir.normalize());
      s.smoke += dt;
      if (!s.bomb && s.smoke > 0.025) {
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
    for (const fl of pl.flame) fl.visible = false;
    pl.strobe.visible = false;
    pl.shadow.visible = false;
    pl.glow.visible = true;
    if (pl.vintage) for (const d of pl.vintage.discs) d.visible = false;
    for (const r of pl.ribbons) this.fading.push(r);
    // o rastro de fumaça preta da queda
    pl.ribbons = [new Ribbon(3.2, 0.25, 1.5, [0.13, 0.12, 0.11], 0.8)];
    pl.ribbonAt = [new THREE.Vector3(-0.4, 0, 0)];
    this.group.add(pl.ribbons[0]!.mesh);
    const fwd = new THREE.Vector3(1, 0, 0).applyEuler(pl.group.rotation);
    // atingido, ele ainda voa: perde a sustentação de uma asa, o nariz cai e a espiral aperta até o chão
    const side = pl.att.roll.x !== 0 ? Math.sign(pl.att.roll.x) : Math.random() < 0.5 ? -1 : 1;
    const speed = Math.max(4.5, pl.vel.length() * 0.9);
    this.wrecks.push({ plane: pl, group: pl.group, vel: fwd.multiplyScalar(speed), side, heavy: pl.big, yaw: pl.yaw, roll: pl.att.roll.x, pitch: pl.att.pitch.x, age: 0, smokeAcc: 0 });
    return pl.group.position.clone();
  }

  private frameWrecks(dt: number): void {
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const w = this.wrecks[i]!;
      w.age += dt;
      const ramp = smooth(0.15, 1.8, w.age);
      w.vel.y -= (1.2 + 4.2 * ramp) * dt;
      // a trajetória curva para o lado da asa ferida
      const bend = w.side * (w.heavy ? 0.35 : 0.75) * ramp * dt;
      const vx = w.vel.x;
      w.vel.x = (vx * Math.cos(bend) - w.vel.z * Math.sin(bend)) * (1 - dt * 0.12);
      w.vel.z = (vx * Math.sin(bend) + w.vel.z * Math.cos(bend)) * (1 - dt * 0.12);
      w.group.position.addScaledVector(w.vel, dt);
      // o nariz segue a queda; a rolagem começa devagar e acelera
      w.yaw += angDiff(Math.atan2(w.vel.z, w.vel.x), w.yaw) * (1 - Math.exp(-dt * 2.5));
      w.pitch += (Math.atan2(w.vel.y, Math.hypot(w.vel.x, w.vel.z)) - w.pitch) * (1 - Math.exp(-dt * (w.heavy ? 1.2 : 2)));
      w.roll += w.side * (w.heavy ? 0.55 : 2.4) * ramp * dt;
      w.group.rotation.set(w.roll, -w.yaw, w.pitch, 'YZX');
      w.smokeAcc += dt;
      if (w.smokeAcc > 0.07) {
        w.smokeAcc = 0;
        this.emit(w.group.position, { life: 2.6, size0: 0.4, size1: 1.8, peak: 0.85, tone: 0.22 });
        // o destroço cai queimando: línguas de fogo que ficam para trás e esfriam no rastro de fumaça
        const p = w.group.position;
        this.effects.fire.emit({ x: p.x, y: p.y, z: p.z, vx: -w.vel.x * 0.15, vy: 0.4, vz: -w.vel.z * 0.15, life: 0.35 + Math.random() * 0.2, s0: 0.35, s1: 0.7, grow: 0.5, drag: 2, windK: 0.3, r: 1, g: 1, b: 1, alpha: 0.85, fadeIn: 0.05, h0: 0.95, h1: 0.25, ext: 1.2 });
      }
      if (w.plane) {
        w.plane.glow.visible = true;
        w.plane.glow.scale.setScalar(0.9 + Math.random() * 0.25);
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

  /** Impacto de cada bomba dos bombardeiros (som, explosão) e o começo de uma passagem (assobio). */
  onBomb: (at: THREE.Vector3, index: number) => void = () => undefined;
  onBombRun: (x: number, y: number) => void = () => undefined;

  /**
   * O ataque do servidor (28/12). As bombas já caíram, ou estão caindo, se a passagem foi prevista pelo rumo do voo
   * (`frameBombRun`); num voo sem alvo conhecido a passagem começa agora, e sem avião à vista elas só chegam do alto.
   */
  dropBombs(at: { x: number; y: number }, dir: number, bombers: number, owner: number): void {
    let near: TrackedFlight | null = null;
    let best = 40;
    for (const t of this.flights.values()) {
      if (t.snap.owner !== owner || t.snap.plane !== 'bomber' || t.snap.kind !== 'strike') continue;
      const d = Math.hypot(t.pos.x - at.x, t.pos.y - at.y);
      if (d < best) [near, best] = [t, d];
    }
    if (near) {
      if (!near.run) this.startBombRun(near, at.x, at.y, near.heading);
      return;
    }
    this.onBombRun(at.x, at.y);
    let index = 0;
    for (let b = 0; b < Math.min(4, bombers); b++) {
      const [back, side] = FORMATION[b]!;
      for (let i = 0; i < BOMBS_PER_BOMBER; i++) {
        const to = this.bombPoint(at.x, at.y, dir, bombAlong(i) + back * 1.2, side * 1.3);
        const from = to.clone().add(tmpC.set(Math.cos(dir) * -8, 0, Math.sin(dir) * -8)).setY(BOMB_DROP_ALT);
        this.letGo(this.bombMesh(owner), from, to, BOMB_FALL, this.onBomb, index++, i * 0.2 - back * 0.1);
      }
    }
  }

  private startBombRun(t: TrackedFlight, x: number, y: number, dir: number): void {
    t.run = { x, y, dir, t0: t.t, next: t.planes.map(() => 0), last: t.planes.map(() => -1), count: 0 };
    this.onBombRun(x, y);
  }

  /** Ponto do chão a `along` do alvo pelo rumo e `lat` para o lado, com a dispersão natural da fileira. */
  private bombPoint(x: number, y: number, dir: number, along: number, lat: number): THREE.Vector3 {
    const a = along + (Math.random() - 0.5) * 0.5;
    const l = lat + (Math.random() - 0.5) * 0.7;
    const p = new THREE.Vector3(x + Math.cos(dir) * a - Math.sin(dir) * l, 0, y + Math.sin(dir) * a + Math.cos(dir) * l);
    return p.setY(this.ground(p.x, p.z));
  }

  private bombMesh(owner: number): THREE.Object3D {
    // bombas de aleta das duas Grandes Guerras no lugar das lisas
    if (this.war(owner) !== null) {
      const m = bombletMesh();
      m.scale.setScalar(1.3);
      return m;
    }
    if (!bombGeo || !bombMat) {
      bombGeo = new THREE.CapsuleGeometry(0.07, 0.32, 3, 8);
      bombGeo.rotateZ(Math.PI / 2);
      bombMat = new THREE.MeshStandardMaterial({ color: '#3d4136', roughness: 0.6, metalness: 0.4 });
    }
    return new THREE.Mesh(bombGeo, bombMat);
  }

  private letGo(mesh: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, fall: number, onImpact: Bomb['onImpact'], index: number, delay = 0, bay?: Bomb['bay']): void {
    mesh.visible = false;
    mesh.traverse((o) => (o.castShadow = true));
    this.group.add(mesh);
    this.bombs.push({ mesh, from, to, age: 0, delay, fall, onImpact, index, ...(bay ? { bay } : {}) });
  }

  /**
   * Passagem do bombardeiro (28/12): cada avião solta as suas bombas do próprio compartimento, uma a uma, no ponto em que a
   * queda, com a velocidade dele, termina na fileira sobre o alvo. As portas abrem antes e só fecham depois da última.
   */
  private frameBombRun(t: TrackedFlight): void {
    const f = t.snap;
    if (!t.run && f.state === 'outbound' && t.takeoff < 0 && f.tx !== undefined && f.ty !== undefined && Math.hypot(t.pos.x - f.tx, t.pos.y - f.ty) < BOMB_RUN) this.startBombRun(t, f.tx, f.ty, Math.atan2(f.ty - t.pos.y, f.tx - t.pos.x));
    const r = t.run;
    if (!r) return;
    const c = Math.cos(r.dir);
    const s = Math.sin(r.dir);
    t.planes.forEach((pl, i) => {
      const k = r.next[i] ?? BOMBS_PER_BOMBER;
      if (k >= BOMBS_PER_BOMBER || t.t - (r.last[i] ?? 0) < 0.1) return;
      const dx = r.x - pl.at.x;
      const dz = r.y - pl.at.z;
      const left = dx * c + dz * s + bombAlong(k);
      if (left > Math.hypot(pl.vel.x, pl.vel.z) * BOMB_FALL && t.t - r.t0 < 8) return;
      r.next[i] = k + 1;
      r.last[i] = t.t;
      const from = pl.group.localToWorld(new THREE.Vector3(pl.bomb.x + ((k % 3) - 1) * 0.1, pl.bomb.y, pl.bomb.z + (k % 2 ? 0.03 : -0.03)));
      const side = Math.max(-3.5, Math.min(3.5, dx * s - dz * c));
      this.letGo(this.bombMesh(f.owner), from, this.bombPoint(r.x, r.y, r.dir, bombAlong(k), side), BOMB_FALL, this.onBomb, r.count++);
    });
  }

  /** Passagem do zepelim: as bombas saem uma a uma da barriga do casco, de onde ele estiver na hora, e caem em volta do alvo. */
  dropFromAirship(missionId: number, at: { x: number; y: number }, onImpact: (at: THREE.Vector3, index: number) => void): void {
    const dir = this.airships.bombBay(missionId)?.dir ?? 0;
    for (let i = 0; i < 8; i++) {
      const to = this.bombPoint(at.x, at.y, dir, -2.6 + i * 0.75, (Math.random() - 0.5) * 1.6);
      const mesh = bombletMesh();
      mesh.scale.setScalar(2);
      // da popa para a proa do compartimento, em sequência
      const off = (i * 0.24 - 0.84) * 1.2;
      const bay = (out: THREE.Vector3): boolean => {
        const b = this.airships.bombBay(missionId);
        if (!b) return false;
        out.set(b.at.x + Math.cos(b.dir) * off, b.at.y, b.at.z + Math.sin(b.dir) * off);
        return true;
      };
      this.letGo(mesh, to.clone().setY(BOMB_DROP_ALT + 3), to, BOMB_FALL * 1.15, onImpact, i, i * 0.28, bay);
    }
  }

  private frameBombs(dt: number): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i]!;
      b.age += dt;
      const t = (b.age - b.delay) / b.fall;
      if (t < 0) continue;
      if (b.bay) {
        // só agora ela sai: do lugar em que o compartimento está
        b.bay(b.from);
        b.bay = undefined;
      }
      if (t >= 1) {
        b.onImpact(b.to, b.index);
        b.mesh.removeFromParent();
        this.bombs.splice(i, 1);
        continue;
      }
      // sai com a velocidade do avião (deitada) e cai acelerando: o nariz abaixa aos poucos até apontar para o chão
      b.mesh.visible = true;
      const h = b.from.y - b.to.y;
      b.mesh.position.set(b.from.x + (b.to.x - b.from.x) * t, b.from.y - h * t * t, b.from.z + (b.to.z - b.from.z) * t);
      tmpB.set(b.to.x - b.from.x, -2 * h * t, b.to.z - b.from.z);
      if (tmpB.lengthSq() > 1e-6) b.mesh.quaternion.setFromUnitVectors(AXIS, tmpB.normalize());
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
    this.airships.dispose();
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
  discGeo?.dispose();
  discMat?.dispose();
  lightBomb?.dispose();
  discGeo = discMat = lightBomb = null;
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
