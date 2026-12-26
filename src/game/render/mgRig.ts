import * as THREE from 'three';
import { MACHINE_GUN } from '../../../shared/sim/config.ts';
import { FEET, HINGE, LEG_LEN, PIVOT_Y, type MachineGunModel } from './models/epochMachineGun.ts';
import { GRIP_HANDS } from './models/gripHands.ts';
import type { ModelLayers } from './models/kit.ts';
import { smoothstep, spring } from './squadGait.ts';

/**
 * Equipe de Metralhadora (23/12, só visual): a arma vai no ombro do atirador e o tripé no do municiador, com a caixa nas
 * costas. Ao montar, o tripé desce e abre, a arma passa por cima do ombro e assenta nele, o atirador senta atrás e o
 * municiador ajoelha à direita, junto da caixa, guiando a fita. O tripé fica no rumo da montagem (`aim`); a arma e o
 * atirador giram dentro do setor. O estado vem do snapshot (`UnitSnapshot.lay`/`aim`), nunca volta para a regra.
 *
 * Os soldados são posados pela `UnitVisual.poseSquad`; daqui saem o lugar de cada um (`place`) e as mãos (`hold`).
 */
const LINKS = 11;
/** Apoio da arma no chão da unidade (frente = +x). */
const PIVOT = new THREE.Vector3(0.2, PIVOT_Y, 0);
/** Quadril do atirador sentado atrás dos punhos (`x` a partir deles) e do municiador ajoelhado (x, z), com o giro dele. */
const GUNNER = { x: -0.235, z: 0 };
const LOADER = { x: 0.05, z: 0.46, yaw: 1.2 };
const AMMO = new THREE.Vector3(0.2, 0, 0.165);
/** Ângulos da carga no ombro: a arma vira para trás por cima do ombro direito; o tripé vai de pernas para a frente. */
const GUN_CARRY = 2.72;
const POST_CARRY = 1.12;
const CARRY_YAW = 0.55;
const TURN_RATE = 1.5;

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const ONE = new THREE.Vector3(1, 1, 1);
const m1 = new THREE.Matrix4();
const m2 = new THREE.Matrix4();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const s1 = new THREE.Vector3();
const hands = new THREE.Vector3(GRIP_HANDS.x, GRIP_HANDS.y, 0);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class MgRig {
  /** 0 = em marcha, 1 = montada (segue `lay`). */
  d = 0;
  readonly gunM = new THREE.Matrix4();
  private readonly dep = new THREE.Matrix4();
  private readonly postM = new THREE.Matrix4();
  private readonly boxM = new THREE.Matrix4();
  private readonly gun: THREE.InstancedMesh[];
  private readonly post: THREE.InstancedMesh[];
  private readonly legs: THREE.InstancedMesh[];
  private readonly box: THREE.InstancedMesh[];
  private readonly links: THREE.InstancedMesh[];
  /** Barra entre as pernas de trás (só na M2). */
  private readonly bar: THREE.InstancedMesh[];
  private readonly side: number;
  private readonly grips: THREE.Vector3;
  private readonly feed: THREE.Vector3;
  private lay: number | undefined;
  private aim: number | undefined;
  private started = false;
  private rel = 0;
  private belt = 0;
  private beltTo = 0;
  /** Calor da camisa de água (0–1): sobe a cada tiro e cai devagar; quente, a água ferve e solta vapor. */
  private heat = 0;
  private steamDue = 0;
  private readonly back = { x: 0, v: 0 };
  private readonly climb = { x: 0, v: 0 };

  constructor(readonly model: MachineGunModel, make: (l: ModelLayers, count: number) => THREE.InstancedMesh[]) {
    this.gun = make(model.gun, 1);
    this.post = make(model.post, 1);
    this.legs = make(model.leg, 3);
    this.box = make(model.box, 1);
    this.links = make(model.link, LINKS);
    this.bar = model.tripod ? make(model.tripod.bar, 1) : [];
    this.side = model.side ?? 1;
    this.grips = new THREE.Vector3(...model.grips);
    this.feed = new THREE.Vector3(...model.feed);
  }

  setLay(lay: number | undefined, aim: number | undefined): void {
    this.lay = lay;
    if (aim !== undefined) this.aim = aim;
  }

  /** Rumo do chão da equipe: montada, o do tripé; em marcha, o da tropa. */
  heading(facing: number): number {
    return (this.d > 0.02 || this.lay !== undefined) && this.aim !== undefined ? this.aim : facing;
  }

  /** Passos miúdos enquanto cada um vai para o seu lugar. */
  get shuffle(): number {
    return smoothstep(0.02, 0.1, this.d) * (1 - smoothstep(0.36, 0.48, this.d));
  }

  /** Um tiro da rajada: a arma treme no apoio e a fita anda um cartucho. */
  shot(): void {
    const k = this.model.kick ?? 1;
    this.back.v -= 0.75 * k;
    this.climb.v += (Math.random() - 0.3) * 0.5 * k;
    this.beltTo++;
    this.heat = Math.min(1, this.heat + 0.022);
  }

  /** Sopros de vapor da camisa de água neste quadro (0 a 1 cada): só depois de umas três rajadas seguidas. */
  steam(dt: number): number {
    this.heat = Math.max(0, this.heat - dt * 0.035);
    const k = smoothstep(0.42, 0.9, this.heat);
    if (k <= 0 || this.d < 0.8 || this.model.air) return 0;
    this.steamDue += dt * (1.5 + 4 * k);
    if (this.steamDue < 1) return 0;
    this.steamDue -= 1;
    return 0.35 + 0.65 * k;
  }

  step(dt: number, aim: number | null): void {
    const want = this.lay === undefined ? 0 : Math.abs(this.lay);
    if (!this.started) this.d = want;
    else {
      const rate = ((this.lay === undefined || this.lay < 0 ? 1.4 / MACHINE_GUN.pack : 1.4) / MACHINE_GUN.laySeconds) * dt;
      this.d += THREE.MathUtils.clamp(want - this.d, -rate, rate);
    }
    if (dt > 0) this.started = true;
    const rel = aim === null || this.aim === undefined || this.d < 0.8 ? 0 : THREE.MathUtils.clamp(wrap(aim - this.aim), -MACHINE_GUN.arc, MACHINE_GUN.arc);
    this.rel += THREE.MathUtils.clamp(rel - this.rel, -TURN_RATE * dt, TURN_RATE * dt);
    this.belt += (this.beltTo - this.belt) * (1 - Math.exp(-dt * 16));
    spring(this.back, 0, 48, 0.4, dt);
    spring(this.climb, 0, 34, 0.5, dt);
    q1.setFromAxisAngle(Y, -this.rel).multiply(q2.setFromAxisAngle(Z, this.climb.x * 0.5));
    this.dep.compose(PIVOT, q1, ONE).multiply(m1.makeTranslation(this.back.x, 0, 0));
  }

  /** Lugar do soldado `i` (0 atirador, 1 municiador): leva o quadril da marcha (`hip`) ao posto. */
  place(i: number, hip: readonly [number, number, number], out: THREE.Matrix4): THREE.Matrix4 {
    const k = smoothstep(0.03, 0.46, this.d);
    if (i === 0) v1.set(PIVOT.x + this.grips.x + GUNNER.x, 0, GUNNER.z);
    else v1.set(LOADER.x, 0, LOADER.z * this.side);
    let yaw = i === 0 ? 0 : LOADER.yaw * this.side;
    if (i === 0) {
      // o atirador gira com a arma, em volta do tripé
      v1.x -= PIVOT.x;
      v1.applyAxisAngle(Y, -this.rel);
      v1.x += PIVOT.x;
      yaw = -this.rel;
    }
    out.makeRotationY(yaw * k);
    out.setPosition(hip[0] + (v1.x - hip[0]) * k, 0, hip[2] + (v1.z - hip[2]) * k);
    return out.multiply(m1.makeTranslation(-hip[0], 0, -hip[2]));
  }

  /** Quanto o soldado `i` já baixou (sentado ou ajoelhado). */
  low(i: number): number {
    return i === 0 ? smoothstep(0.4, 0.78, this.d) : smoothstep(0.1, 0.34, this.d);
  }

  /**
   * Mãos e carga do soldado `i`: recebe a peça dos braços na pose de marcha (`arms`, no referencial do soldado) e a leva
   * até os punhos da arma ou a fita. `man` é a matriz do lugar dele (e do paraquedas) e `torso`, a do tronco.
   */
  hold(i: number, arms: THREE.Matrix4, torso: THREE.Matrix4, man: THREE.Matrix4): void {
    m2.copy(man).invert();
    q1.setFromRotationMatrix(arms);
    v1.copy(hands).applyMatrix4(arms);
    if (i === 0) {
      // começa ainda descendo e assenta devagar: a arma pesa
      const t = smoothstep(0.38, 0.93, this.d);
      m1.multiplyMatrices(m2, this.dep);
      q2.setFromRotationMatrix(m1);
      v2.copy(this.grips).applyMatrix4(m1);
      const h = v1.lerp(v2, t);
      h.y += Math.sin(Math.PI * t) * 0.07;
      const q = q1.slerp(q2, t);
      arms.compose(v3.copy(hands).applyQuaternion(q).negate().add(h), q, ONE);
      q3.copy(q)
        .multiply(q2.setFromAxisAngle(Y, CARRY_YAW * (1 - t)))
        .multiply(q2.setFromAxisAngle(Z, GUN_CARRY * (1 - t)));
      this.gunM.compose(v3.copy(this.grips).applyQuaternion(q3).negate().add(h), q3, ONE).premultiply(man);
      return;
    }
    // tripé: do ombro ao chão, seguro pelas pernas
    const t = smoothstep(0.14, 0.42, this.d);
    const u = smoothstep(0.24, 0.48, this.d);
    q3.copy(q1)
      .multiply(q2.setFromAxisAngle(Y, CARRY_YAW))
      .multiply(q2.setFromAxisAngle(Z, POST_CARRY));
    v2.set(0, -HINGE - 0.16, 0).applyQuaternion(q3);
    m1.compose(v3.copy(v1).sub(v2), q3, ONE).premultiply(man);
    m1.decompose(v2, q3, s1);
    this.postM.compose(v2.lerp(PIVOT, t), q3.slerp(q2.identity(), t), ONE);
    const { feet, legLen } = this.model.tripod ?? { feet: FEET, legLen: LEG_LEN };
    for (let k = 0; k < 3; k++) {
      const [fx, fz] = feet[k]!;
      const len = Math.hypot(fx, PIVOT_Y - HINGE, fz);
      // fechadas, as pernas descem juntas; abertas, cada uma vai à sua sapata (a de trás corre no tubo)
      v2.set(0.02 * (k === 2 ? Math.sign(fx) : -0.5 * Math.sign(feet[2]![0])), -1, k === 2 ? 0 : (k ? -1 : 1) * 0.08).normalize();
      v3.set(fx, HINGE - PIVOT_Y, fz).divideScalar(len);
      v2.lerp(v3, u).normalize();
      q3.setFromUnitVectors(X, v2);
      const z = k === 2 ? 0 : k ? -0.05 : 0.05;
      m1.compose(v3.set(0.004, -HINGE + 0.004, z), q3, s1.set(1 + (len / legLen - 1) * u, 1, 1)).premultiply(this.postM);
      for (const m of this.legs) m.setMatrixAt(k, m1);
    }
    if (this.bar.length) {
      // a barra abre com as pernas, a meio caminho das sapatas de trás
      const [fx, fz] = feet[0]!;
      const r = 0.55;
      m1.compose(v3.set(0.004 + (fx - 0.004) * r * u, -HINGE + 0.004 - (PIVOT_Y - HINGE) * (u * r + (1 - u)), 0), q3.identity(), s1.set(1, 1, 0.08 + 2 * fz * r * u)).premultiply(this.postM);
      for (const m of this.bar) m.setMatrixAt(0, m1);
    }
    // caixa: das costas ao lado da arma
    const c = smoothstep(0.36, 0.72, this.d);
    m1.multiplyMatrices(torso, m1.makeRotationFromQuaternion(q3.setFromAxisAngle(Y, Math.PI / 2)).setPosition(-0.15, 0.1, 0)).premultiply(man);
    m1.decompose(v2, q3, s1);
    v2.lerp(v3.set(AMMO.x, AMMO.y, AMMO.z * this.side), c);
    // dá a volta pelo lado do soldado, sem atravessar o corpo dele
    v2.x += Math.sin(Math.PI * c) * 0.24;
    v2.y += Math.sin(Math.PI * c) * 0.06;
    this.boxM.compose(v2, q3.slerp(q2.identity(), c), ONE);
    // mãos: largam o tripé e vão guiar a fita, tremendo com ela
    const w = smoothstep(0.38, 0.52, this.d);
    // no caminho, acompanham a caixa até o chão
    v2.set(AMMO.x, 0.255 + 0.006 * Math.sin(this.belt * Math.PI * 2), (AMMO.z - 0.03) * this.side);
    s1.setFromMatrixPosition(this.boxM).setY(s1.y + 0.12);
    v2.lerp(s1, (1 - smoothstep(0.7, 0.86, this.d))).applyMatrix4(m2);
    v1.lerp(v2, w);
    q1.slerp(q2.setFromAxisAngle(Z, -0.55), w);
    arms.compose(v3.copy(hands).applyQuaternion(q1).negate().add(v1), q1, ONE);
  }

  /** Escreve as peças do quadro (depois de posar os dois soldados). */
  write(): void {
    for (const m of this.gun) m.setMatrixAt(0, this.gunM);
    for (const m of this.post) m.setMatrixAt(0, this.postM);
    for (const m of this.box) m.setMatrixAt(0, this.boxM);
    // fita: sobe da caixa em curva até a entrada da arma; anda um passo por tiro
    const show = smoothstep(0.86, 0.98, this.d);
    v1.set(AMMO.x, 0.1, AMMO.z * this.side);
    v3.copy(this.feed).applyMatrix4(this.gunM);
    v2.set(v1.x, v3.y + 0.03, v1.z + 0.012 * this.side);
    const phase = this.belt % 1;
    for (let k = 0; k < LINKS; k++) {
      const t = Math.min(1, (k + phase) / (LINKS - 1));
      const a = 1 - t;
      s1.set(0, 0, 0).addScaledVector(v1, a * a).addScaledVector(v2, 2 * a * t).addScaledVector(v3, t * t);
      // tangente da curva: a fita segue por ela, com os cartuchos deitados para a frente
      const ty = 2 * a * (v2.y - v1.y) + 2 * t * (v3.y - v2.y);
      const tz = 2 * a * (v2.z - v1.z) + 2 * t * (v3.z - v2.z);
      m1.makeRotationX(Math.atan2(tz, ty));
      if (show < 1) m1.scale(v2.set(show, show, show));
      m1.setPosition(s1);
      if (show < 1) v2.set(v1.x, v3.y + 0.03, v1.z + 0.012 * this.side);
      for (const m of this.links) m.setMatrixAt(k, m1);
    }
    for (const list of [this.gun, this.post, this.legs, this.box, this.links, this.bar]) for (const m of list) m.instanceMatrix.needsUpdate = true;
  }

  get meshes(): THREE.InstancedMesh[] {
    return [...this.gun, ...this.post, ...this.legs, ...this.box, ...this.links, ...this.bar];
  }

  dispose(): void {
    for (const list of [this.gun, this.post, this.legs, this.box, this.links, this.bar]) for (const m of list) m.dispose();
  }
}

/** Peças montadas e paradas, para as miniaturas: a arma no tripé com a caixa e a fita. */
export function stillMachineGun(model: MachineGunModel): { layers: ModelLayers; matrix: THREE.Matrix4 }[] {
  const out: { layers: ModelLayers; matrix: THREE.Matrix4 }[] = [];
  const rig = new MgRig(model, (layers, count) => {
    const list = Array.from({ length: count }, () => new THREE.Matrix4());
    for (const matrix of list) out.push({ layers, matrix });
    return [{ setMatrixAt: (i: number, m: THREE.Matrix4) => void list[i]!.copy(m), instanceMatrix: {} } as unknown as THREE.InstancedMesh];
  });
  rig.setLay(1, 0);
  rig.step(0, null);
  const id = new THREE.Matrix4();
  rig.hold(0, new THREE.Matrix4(), id, id);
  rig.hold(1, new THREE.Matrix4(), id, id);
  rig.write();
  return out;
}
