import * as THREE from 'three';
import { poseArm } from './armRig.ts';
import { LEG, LEG_SIDE, NECK, type SoldierMotion } from './models/soldiers.ts';
import { footAt, gaitFor, hipReach, smoothstep, solveLeg, spring, type FootPose, type Gait, type LegAngles } from './squadGait.ts';

/**
 * Cidadãos e recrutas articulados (13/12). A camada de cidadãos desenhava um boneco inteiriço que "andava" dando
 * pulinhos (o corpo todo subia e descia). Agora cada um tem as peças do soldado (tronco, cabeça, braço e antebraço,
 * coxa, canela e pé) em lote (`InstancedMesh` por peça, para todos de uma vez) e usa a mesma locomoção dos soldados:
 * passada pela velocidade (`gaitFor`), pé de apoio plantado (IK da perna), quadril que quase não sobe e o braço por IK
 * (`poseArm`).
 *
 * Dois jeitos de andar:
 * - `drill` (recruta): o andar da tropa, fuzil baixo na mão, tronco firme, cabeça à frente;
 * - `civil` (cidadão): mais solto e menos marcial: passos mais curtos e lentos, braços balançando ao lado do corpo
 *   (contra a perna), ombros caídos, olhar que vagueia; o construtor parado bate com a mão direita na obra.
 *
 * Sem alocação por quadro: o estado de cada um fica num `WalkerState` do agente, e as matrizes são reaproveitadas.
 */

export type WalkerStyle = 'civil' | 'drill';

/** Estado de animação de um caminhante (guardado no agente da camada). */
export interface WalkerState {
  yaw: number;
  phase: number;
  pace: number;
  clock: number;
  lean: { x: number; v: number };
  arm: { x: number; v: number };
  headYaw: { x: number; v: number };
  nod: { x: number; v: number };
  hy: number;
  hyVel: number;
  seed: number;
  /** Variação pessoal: ritmo, largura dos pés, ombros caídos e passada (cada um anda do seu jeito). */
  tempo: number;
  slump: number;
  stride: number;
}

export function newWalkerState(seed: number, heading: number): WalkerState {
  const r = (k: number) => {
    const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  return {
    yaw: heading,
    phase: r(1),
    pace: 0,
    clock: r(2) * 10,
    lean: { x: 0, v: 0 },
    arm: { x: 0, v: 0 },
    headYaw: { x: 0, v: 0 },
    nod: { x: 0, v: 0 },
    hy: NaN,
    hyVel: 0,
    seed: r(3) * 6.28,
    tempo: 0.85 + r(4) * 0.3,
    slump: r(5) * 0.06,
    stride: 0.9 + r(6) * 0.2,
  };
}

/** O que o caminhante está fazendo agora (além de andar). */
export type WalkerAction = 'none' | 'hammer';

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const ONE = new THREE.Vector3(1, 1, 1);
const root = new THREE.Matrix4();
const tmpM = new THREE.Matrix4();
const legM = new THREE.Matrix4();
const torsoM = new THREE.Matrix4();
const headM = new THREE.Matrix4();
const shoulderM = new THREE.Matrix4();
const armsM = new THREE.Matrix4();
const upperM = new THREE.Matrix4();
const foreM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const tmpE = new THREE.Euler();
const gait: Gait = {} as Gait;
const feet: [FootPose, FootPose] = [{} as FootPose, {} as FootPose];
const leg: LegAngles = {} as LegAngles;
const lift = { x: 0, y: 0, z: 0 };

/** Lote de caminhantes de um mesmo modelo: uma malha instanciada por peça e camada. */
export class WalkerBatch {
  readonly group = new THREE.Group();
  /** Por peça do modelo: as malhas das camadas que existem (corpo, cor da nação, vidro). */
  private readonly parts: THREE.InstancedMesh[][];
  private readonly thighs: THREE.InstancedMesh;
  private readonly shins: THREE.InstancedMesh;
  private readonly feetMesh: THREE.InstancedMesh;
  private n = 0;

  constructor(
    private readonly motion: SoldierMotion,
    mats: { body: THREE.Material; accent: THREE.Material; glass: THREE.Material },
    readonly max: number,
    private readonly style: WalkerStyle,
    /** Escala do boneco (a guarnição do obuseiro rebocado é desenhada na escala da peça, um pouco menor). */
    private readonly scale = 1,
  ) {
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, count: number) => {
      const mesh = new THREE.InstancedMesh(g, m, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    this.parts = motion.parts.map((p) => {
      const out: THREE.InstancedMesh[] = [];
      if (p.body.getAttribute('position')) out.push(inst(p.body, mats.body, max));
      if (p.accent.getAttribute('position')) out.push(inst(p.accent, mats.accent, max));
      if (p.glass.getAttribute('position')) out.push(inst(p.glass, mats.glass, max));
      return out;
    });
    const l = motion.legs[0]!;
    this.thighs = inst(l.thigh, mats.body, max * 2);
    this.shins = inst(l.shin, mats.body, max * 2);
    this.feetMesh = inst(l.foot, mats.body, max * 2);
  }

  get count(): number {
    return this.n;
  }

  begin(): void {
    this.n = 0;
  }

  /**
   * Pose e desenho de um caminhante: `x`, `y` e `z` no mundo (y = chão), `heading` o rumo (giro em y, frente = +x do
   * modelo), `speed` a velocidade real (u/s) e `dt` o tempo do quadro.
   */
  draw(s: WalkerState, x: number, y: number, z: number, heading: number, speed: number, dt: number, action: WalkerAction = 'none'): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    const d = this.motion.soldiers[0]!;
    const civil = this.style === 'civil';
    s.clock += dt;
    // rumo: segue o do agente com atraso (vira em arco, não de uma vez)
    const dYaw = Math.atan2(Math.sin(heading - s.yaw), Math.cos(heading - s.yaw));
    s.yaw += dt > 0 ? dYaw * (1 - Math.exp(-dt * 8)) : dYaw;
    const turnRate = dt > 0 ? Math.abs(dYaw) * (1 - Math.exp(-dt * 8)) / dt : 0;
    s.pace += (speed - s.pace) * (1 - Math.exp(-dt * 6));
    if (speed < 1e-3) s.pace *= Math.exp(-dt * 4);
    // o civil anda como quem passeia: a passada sai de uma velocidade menor (passo, não trote) e mais curta
    const v = s.pace * (civil ? 0.62 * s.stride : 1);
    const turning = (1 - smoothstep(0.04, 0.4, v)) * smoothstep(0.4, 1.5, turnRate);
    const vGait = Math.max(v, 0.45 * turning);
    const g = gaitFor(vGait, gait);
    // passada no chão: a cadência vem da velocidade de passeio, mas o contato precisa cobrir o que o corpo anda de
    // verdade (senão o pé de apoio escorrega)
    if (civil && v > 1e-3) g.contact = Math.min(0.5, (g.contact * s.pace) / (v * 1.6));
    if (vGait > v) g.contact *= v / vGait;
    s.phase = (s.phase + g.cadence * (civil ? 1.6 : 1) * dt) % 1;
    const gw = Math.max(smoothstep(0.04, 0.45, v), turning);
    root.makeRotationY(s.yaw).setPosition(x, y, z);
    if (this.scale !== 1) root.scale(tmpV.setScalar(this.scale));

    // pés e quadril (o mesmo do soldado)
    for (let j = 0; j < 2; j++) {
      const f = feet[j]!;
      footAt(g, (s.phase + j * 0.5) % 1, 1, f);
      const restX = j === 0 ? 0.012 : -0.012;
      f.x = restX + (f.x - restX) * gw;
      f.y = LEG.sole + (f.y - LEG.sole) * gw;
      f.pitch *= gw;
      if (civil) f.y = LEG.sole + (f.y - LEG.sole) * 0.75;
    }
    const mid = (s.phase - g.duty / 2) * Math.PI * 4;
    let hy = d.hip[1] - g.crouch * gw - 0.004 * (1 - gw) + Math.cos(mid) * g.bob * gw * (civil ? 0.6 : 1);
    hy += Math.sin(s.clock * 1.6 * s.tempo + s.seed) * 0.0025 * (1 - gw);
    for (const f of feet) hy = Math.min(hy, hipReach(f.x, f.y));
    const hyVel = dt > 0 && !Number.isNaN(s.hy) ? (hy - s.hy) / dt : 0;
    const hyAcc = dt > 0 ? THREE.MathUtils.clamp((hyVel - s.hyVel) / dt, -30, 30) : 0;
    s.hy = hy;
    s.hyVel = hyVel;
    const shift = Math.sin(s.clock * 0.31 * s.tempo + s.seed) * 0.011 * (1 - gw);
    const hz = LEG_SIDE[0]! * Math.cos((s.phase - g.duty / 2) * Math.PI * 2) * (civil ? 0.22 : 0.14) * gw + shift;
    const L1 = LEG.thigh;
    for (let j = 0; j < 2; j++) {
      const f = feet[j]!;
      solveLeg(hy, f.x, f.y, leg);
      const zz = hz + LEG_SIDE[j]! * (civil ? 1.08 : 1);
      tmpQ.setFromAxisAngle(Z_AXIS, leg.thigh);
      this.thighs.setMatrixAt(i * 2 + j, legM.compose(tmpV.set(0, hy, zz), tmpQ, ONE).premultiply(root));
      tmpQ.setFromAxisAngle(Z_AXIS, leg.shin);
      this.shins.setMatrixAt(i * 2 + j, legM.compose(tmpV.set(Math.sin(leg.thigh) * L1, hy - Math.cos(leg.thigh) * L1, zz), tmpQ, ONE).premultiply(root));
      tmpQ.setFromAxisAngle(Z_AXIS, f.pitch);
      this.feetMesh.setMatrixAt(i * 2 + j, legM.compose(tmpV.set(f.x, f.y, zz), tmpQ, ONE).premultiply(root));
    }

    // tronco: o recruta firme e um pouco à frente; o civil de ombros caídos, balançando mais com o passo
    const hammer = action === 'hammer' && gw < 0.5 ? 1 : 0;
    const leanWant = (civil ? 0.6 : 1) * g.lean * gw + (civil ? 0.05 + s.slump : 0.02) + 0.12 * hammer;
    spring(s.lean, leanWant, civil ? 5 : 7, 0.7, dt);
    const twist = Math.sin(s.phase * Math.PI * 2) * (civil ? 0.11 : 0.06) * gw;
    const breath = Math.sin(s.clock * 1.6 * s.tempo + s.seed) * 0.01 * (1 - gw);
    const roll = Math.sin(s.phase * Math.PI * 2) * (civil ? 0.03 : 0.01) * gw + shift * 1.5;
    tmpE.set(roll, -twist * 0.6, -s.lean.x + breath, 'YZX');
    tmpQ.setFromEuler(tmpE);
    torsoM.compose(tmpV.set(0, hy, hz), tmpQ, ONE).premultiply(root);
    for (const mesh of this.parts[d.torso]!) mesh.setMatrixAt(i, torsoM);

    // cabeça: olha em volta parado (o civil também andando, de vez em quando), firme contra o giro dos ombros
    const wander = civil ? 0.45 : 0.25;
    const look = Math.sin(s.clock * 0.23 * s.tempo + s.seed * 1.7) * wander * (civil ? 1 - 0.5 * gw : 1 - gw) * Math.max(0, Math.sin(s.clock * 0.11 + s.seed));
    spring(s.headYaw, THREE.MathUtils.clamp(look + twist * 0.5, -0.9, 0.9), 6, 0.85, dt);
    const nodWant = s.lean.x * 0.6 - (civil ? s.slump * 0.8 : 0) + 0.25 * hammer;
    spring(s.nod, nodWant, 8, 0.8, dt, -hyAcc * 0.04);
    tmpE.set(0, s.headYaw.x, s.nod.x + breath * 0.5, 'YZX');
    headM.makeTranslation(NECK[0], NECK[1], NECK[2]).multiply(tmpM.makeRotationFromEuler(tmpE)).premultiply(torsoM);
    for (const mesh of this.parts[d.head]!) mesh.setMatrixAt(i, headM);

    shoulderM.makeTranslation(d.shoulder[0], d.shoulder[1], d.shoulder[2]).premultiply(torsoM);
    if (civil) {
      // braços soltos: cada um balança com a perna do lado oposto (o pé da frente leva o braço do outro lado à
      // frente), com um atraso de mola; parado, pendem e respiram; o construtor bate com a direita
      for (let j = 0; j < 2; j++) {
        const opposite = feet[j === 0 ? 0 : 1]!;
        let want = THREE.MathUtils.clamp(opposite.x * 1.9, -0.42, 0.42) * gw + Math.sin(s.clock * 0.9 + s.seed + j) * 0.02 * (1 - gw);
        if (j === 0 && hammer) want = 0.55 + 0.4 * Math.sin(s.clock * 7.5 + s.seed);
        // o balanço é dado direto (sem estado por braço): mola só no braço direito, que é o que martela
        const a = j === 0 ? (spring(s.arm, want, 9, 0.55, dt, -hyAcc * 0.05), s.arm.x) : want;
        armsM.copy(shoulderM).multiply(tmpM.makeRotationZ(a));
        lift.x = 0;
        lift.y = Math.sin((s.phase + j * 0.5) * Math.PI * 2) * 0.006 * gw - (civil ? s.slump * 0.15 : 0);
        lift.z = 0;
        poseArm(d.bones[j]!, shoulderM, armsM, lift, upperM, foreM);
        for (const mesh of this.parts[d.upper[j]!]!) mesh.setMatrixAt(i, upperM);
        for (const mesh of this.parts[d.fore[j]!]!) mesh.setMatrixAt(i, foreM);
      }
      for (const mesh of this.parts[d.arms]!) mesh.setMatrixAt(i, shoulderM);
    } else {
      // recruta: fuzil baixo na marcha (mola com o peso da arma), pronto baixo parado
      const w = d.weapon;
      const want = d.carry * (gw > 0.3 ? 1 : w.rest) + Math.sin(s.clock * 0.7 * s.tempo + s.seed) * 0.012 * (1 - gw);
      spring(s.arm, want, w.freq, w.damp, dt, -hyAcc * w.heave * 0.9);
      const low = THREE.MathUtils.clamp(-s.arm.x / 0.6, 0, 1.4);
      armsM.makeTranslation(0.018 * low, -0.022 * low, -0.006 * low);
      armsM.multiply(tmpM.makeRotationY(twist * 0.45));
      armsM.multiply(tmpM.makeRotationZ(s.arm.x + s.lean.x * 0.35));
      armsM.premultiply(shoulderM);
      for (const mesh of this.parts[d.arms]!) mesh.setMatrixAt(i, armsM);
      for (let j = 0; j < 2; j++) {
        lift.x = 0;
        lift.y = Math.sin((s.phase + j * 0.5) * Math.PI * 2) * 0.005 * gw + breath * 0.4;
        lift.z = 0;
        poseArm(d.bones[j]!, shoulderM, armsM, lift, upperM, foreM, undefined, Math.min(1, low));
        for (const mesh of this.parts[d.upper[j]!]!) mesh.setMatrixAt(i, upperM);
        for (const mesh of this.parts[d.fore[j]!]!) mesh.setMatrixAt(i, foreM);
      }
    }
  }

  end(): void {
    for (const list of this.parts)
      for (const mesh of list) {
        mesh.count = this.n;
        mesh.instanceMatrix.needsUpdate = true;
      }
    for (const mesh of [this.thighs, this.shins, this.feetMesh]) {
      mesh.count = this.n * 2;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const list of this.parts) for (const mesh of list) mesh.dispose();
    for (const mesh of [this.thighs, this.shins, this.feetMesh]) mesh.dispose();
  }
}
