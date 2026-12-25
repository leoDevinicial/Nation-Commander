import * as THREE from 'three';
import type { AirPart } from './models/airKit.ts';
import type { ModelLayers } from './models/kit.ts';
import type { Airframe } from './models/military.ts';
import { spring } from './squadGait.ts';

/**
 * Voo das aeronaves (22/12, Air Update; `docs/AIR_UPDATE.md`), só visual. Duas partes:
 *
 * - `steer`/`Attitude`: o avião **primeiro rola, depois vira**. A taxa de curva pedida passa pela inércia de rolagem da
 *   classe e só então muda o rumo; a inclinação desenhada é a da curva coordenada (tan φ = v·ω/g) e o nariz segue a
 *   trajetória de verdade, mais o ângulo de ataque da carga. Nada muda de uma vez: tudo é mola sem ricochete.
 * - `AirRig`: monta o avião com as superfícies de comando, hélices, ventiladores, trem e portas como peças, e as mexe
 *   pelos comandos do quadro (`Controls`). Longe da câmera desenha a malha única (`THREE.LOD`).
 */

/** Aceleração "da gravidade" na escala do mapa (dá ~60° ao caça na curva fechada e ~20° ao cargueiro). */
export const AIR_G = 6;

export interface FlightProfile {
  /** raio de curva em múltiplos do raio base e taxa mínima de curva (rad/s) */
  turnK: number;
  turnMin: number;
  maxBank: number;
  /** pressa da rolagem e da arfagem (frequência das molas, 1/s) */
  rollF: number;
  pitchF: number;
  /** quanto o nariz segue o ângulo de subida e o ângulo de ataque em voo nivelado (rad) */
  pitchGain: number;
  aoa: number;
  /** pressa com que o ala volta ao lugar na formação (1/s) */
  station: number;
  /** ar mexido em cruzeiro (1 = caça) */
  sway: number;
}

export type AirClass = 'fighter' | 'gripen' | 'bomber' | 'recon' | 'airlifter' | 'drone' | 'biplane' | 'giant' | 'fortress' | 'spotter' | 'warbird' | 'lightning';

export const FLIGHT_PROFILE: Record<AirClass, FlightProfile> = {
  fighter: { turnK: 0.75, turnMin: 1.4, maxBank: 1.22, rollF: 5.2, pitchF: 5, pitchGain: 1, aoa: 0.03, station: 3.2, sway: 0.7 },
  gripen: { turnK: 0.7, turnMin: 1.5, maxBank: 1.3, rollF: 5.8, pitchF: 5.5, pitchGain: 1, aoa: 0.035, station: 3.4, sway: 0.7 },
  recon: { turnK: 0.95, turnMin: 1.1, maxBank: 0.6, rollF: 3.4, pitchF: 3, pitchGain: 0.9, aoa: 0.02, station: 2, sway: 1 },
  bomber: { turnK: 1.1, turnMin: 0.85, maxBank: 0.6, rollF: 2.6, pitchF: 2.4, pitchGain: 0.9, aoa: 0.035, station: 1.8, sway: 0.5 },
  airlifter: { turnK: 1.15, turnMin: 0.8, maxBank: 0.45, rollF: 2.1, pitchF: 1.9, pitchGain: 0.85, aoa: 0.045, station: 1.5, sway: 0.5 },
  // biplano de 1918: vira no lugar, rola mais devagar que o jato e sente mais o ar
  biplane: { turnK: 0.62, turnMin: 1.7, maxBank: 1.2, rollF: 4.2, pitchF: 4, pitchGain: 1, aoa: 0.035, station: 2.4, sway: 1.5 },
  // reconhecimento de 1917: estável e pesado de comando, curva larga e calma
  spotter: { turnK: 0.85, turnMin: 1.25, maxBank: 0.72, rollF: 3, pitchF: 3.1, pitchGain: 0.9, aoa: 0.03, station: 2, sway: 1.4 },
  // caça de 1940: leve, vira muito fechado e rola depressa
  warbird: { turnK: 0.64, turnMin: 1.6, maxBank: 1.28, rollF: 4.9, pitchF: 4.6, pitchGain: 1, aoa: 0.03, station: 2.9, sway: 0.9 },
  // bimotor de reconhecimento de 1943: rápido e firme, demora um pouco mais a entrar na curva
  lightning: { turnK: 0.85, turnMin: 1.3, maxBank: 0.95, rollF: 3.5, pitchF: 3.6, pitchGain: 0.95, aoa: 0.025, station: 2.4, sway: 0.7 },
  // quadrimotor de 1918: pesado e lento de comando, curva aberta e pouca inclinação
  giant: { turnK: 1.2, turnMin: 0.75, maxBank: 0.42, rollF: 1.9, pitchF: 2.3, pitchGain: 0.55, aoa: 0.03, station: 1.4, sway: 0.8 },
  // quadrimotor de 1943: firme e pesado, com mais motor que o de 1918
  fortress: { turnK: 1.15, turnMin: 0.8, maxBank: 0.52, rollF: 2.3, pitchF: 2.3, pitchGain: 0.75, aoa: 0.03, station: 1.7, sway: 0.55 },
  drone: { turnK: 1.5, turnMin: 0.8, maxBank: 0.7, rollF: 4, pitchF: 4, pitchGain: 1, aoa: 0.02, station: 2, sway: 0.6 },
};

export interface Spring {
  x: number;
  v: number;
}

/** Estado da curva: `load` é a taxa de curva que a inclinação atual pede; `turn` é a que o rumo faz (chega depois). */
export interface Steering {
  load: Spring;
  turn: number;
}

/**
 * Leva o rumo na direção pedida (`diff` = quanto falta, rad) e devolve o passo de rumo do quadro. A taxa pedida é
 * proporcional ao que falta, até `maxTurn`, e entra pela mola da rolagem: o avião inclina, a curva aperta, e ele desvira
 * as asas antes de chegar ao rumo.
 */
export function steer(s: Steering, diff: number, maxTurn: number, p: FlightProfile, dt: number): number {
  if (dt <= 0) return 0;
  // meia-volta: com o rumo pedido quase às costas, segue para o lado em que já está virando (não troca de asa no meio)
  if (Math.abs(diff) > 2.2 && Math.abs(s.load.x) > 0.15 && Math.sign(diff) !== Math.sign(s.load.x)) diff += Math.sign(s.load.x) * Math.PI * 2;
  const want = Math.max(-maxTurn, Math.min(maxTurn, diff * p.rollF * 0.18));
  spring(s.load, want, p.rollF, 1, dt);
  s.turn += (s.load.x - s.turn) * (1 - Math.exp(-dt * p.rollF * 1.6));
  return s.turn * dt;
}

/** Inclinação da curva coordenada para a taxa `turn` (rad/s) na velocidade `v`. */
export const bankFor = (turn: number, v: number, p: FlightProfile): number => Math.max(-p.maxBank, Math.min(p.maxBank, Math.atan((turn * v) / AIR_G)));

/** Atitude desenhada: molas de rolagem e arfagem; as velocidades delas dizem quanto as superfícies trabalham. */
export class Attitude {
  readonly roll: Spring = { x: 0, v: 0 };
  readonly pitch: Spring = { x: 0, v: 0 };

  step(roll: number, pitch: number, p: FlightProfile, dt: number, lag = 1): void {
    if (dt <= 0) return;
    spring(this.roll, roll, p.rollF * lag, 0.95, dt);
    spring(this.pitch, pitch, p.pitchF * lag, 1, dt);
  }

  set(roll: number, pitch: number): void {
    this.roll.x = roll;
    this.pitch.x = pitch;
    this.roll.v = this.pitch.v = 0;
  }
}

/** Comandos do quadro, de −1 a 1 (ou 0 a 1 em `flap`, `gear`, `bay`, `ramp`). */
export interface Controls {
  /** aileron: positivo rola para a direita */
  roll: number;
  /** profundor: positivo levanta o nariz */
  pitch: number;
  /** leme: positivo leva o nariz para a direita */
  yaw: number;
  flap: number;
  /** 1 = trem baixado e travado */
  gear: number;
  bay: number;
  ramp: number;
  /** giro das hélices e ventiladores (rad/s) */
  spin: number;
}

export const NEUTRAL: Readonly<Controls> = { roll: 0, pitch: 0, yaw: 0, flap: 0, gear: 0, bay: 0, ramp: 0, spin: 0 };

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

/** Ângulo da peça (rad) para os comandos dados; ângulo positivo = bordo de fuga para baixo (ou para a direita, no leme). */
export function partAngle(p: Pick<AirPart, 'role' | 'travel'>, c: Controls): number {
  switch (p.role) {
    // rolar para a direita: o aileron direito sobe e o esquerdo desce
    case 'ailR':
      return (-clamp1(c.roll) + c.flap * 0.25) * p.travel;
    case 'ailL':
      return (clamp1(c.roll) + c.flap * 0.25) * p.travel;
    case 'flap':
      return c.flap * p.travel;
    // cauda: bordo de fuga para cima levanta o nariz; os dois lados também ajudam um pouco na rolagem
    case 'stabR':
      return clamp1(-c.pitch - c.roll * 0.3) * p.travel;
    case 'stabL':
      return clamp1(-c.pitch + c.roll * 0.3) * p.travel;
    // canard à frente do centro: ao contrário da cauda
    case 'canard':
      return clamp1(-c.pitch * 0.8) * p.travel * -1;
    case 'rudder':
      return clamp1(c.yaw) * p.travel;
    case 'bayL':
    case 'bayR':
      return c.bay * p.travel;
    case 'ramp':
      return c.ramp * p.travel;
    case 'gear':
      return (1 - c.gear) * p.travel;
    default:
      return 0;
  }
}

const q = new THREE.Quaternion();
const ax = new THREE.Vector3();

/** Distância da câmera a partir da qual as peças móveis viram uma malha só. */
const LOD_FAR = 62;
/** Distância em que a estaiaria de arame some (mais longe ela vira uma linha tremida). */
const WIRE_FAR = 11;
export function nearOnly(o: THREE.Object3D): THREE.LOD {
  const lod = new THREE.LOD();
  lod.addLevel(o, 0);
  lod.addLevel(new THREE.Group(), WIRE_FAR);
  return lod;
}

export class AirRig {
  readonly group = new THREE.Group();
  /** nave perto (peças) e longe (malha única); o renderizador escolhe pela distância */
  private readonly moving: { part: AirPart; node: THREE.Group }[] = [];
  private readonly legs: { part: AirPart; node: THREE.Group }[] = [];
  private spun = 0;

  constructor(af: Airframe, build: (l: ModelLayers) => THREE.Group) {
    const near = new THREE.Group();
    near.add(build(af.fixed));
    for (const part of af.parts) this.moving.push({ part, node: this.mount(part, build, near) });
    const lod = new THREE.LOD();
    lod.addLevel(near, 0);
    lod.addLevel(build(af.layers), LOD_FAR);
    this.group.add(lod);
    for (const part of af.legs) this.legs.push({ part, node: this.mount(part, build, this.group) });
  }

  private mount(part: AirPart, build: (l: ModelLayers) => THREE.Group, to: THREE.Group): THREE.Group {
    const node = build(part.layers);
    node.position.set(...part.pivot);
    to.add(part.role === 'wire' ? nearOnly(node) : node);
    return node;
  }

  pose(c: Controls, dt: number): void {
    this.spun = (this.spun + c.spin * dt) % (Math.PI * 2);
    for (const { part, node } of this.moving) {
      const a = part.role === 'prop' || part.role === 'fan' ? this.spun : partAngle(part, c);
      node.quaternion.copy(q.setFromAxisAngle(ax.set(...part.axis), a));
    }
    for (const { part, node } of this.legs) {
      // trem fixo (curso 0) fica sempre à mostra; o recolhível some dentro da asa quando fecha
      node.visible = part.travel === 0 || c.gear > 0.02;
      if (node.visible) node.quaternion.copy(q.setFromAxisAngle(ax.set(...part.axis), partAngle(part, c)));
    }
  }
}
