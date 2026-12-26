import * as THREE from 'three';
import { poseArm, type ArmBones } from './armRig.ts';
import type { EpochArmy } from './models/epochSoldier.ts';
import type { ModelLayers } from './models/kit.ts';
import { driverParts, LEG, LEG_SIDE, NECK, type DriverParts } from './models/soldiers.ts';
import { paint, type V3 } from './models/soldierPrims.ts';
import { PartBuilder } from './models/kit.ts';
import { finishGear, type DriverSeat } from './models/vehicleKit.ts';
import { smoothstep, spring } from './squadGait.ts';

/**
 * Condutor à vista nos veículos abertos da Grande Guerra (26/12, `docs/VEICULOS_EPOCA.md`): o motorista dos caminhões
 * Daimler, o do Renault FT-17 e os timoneiros das duas lanchas. Usa a farda do país do dono e é, como toda tropa, sem rosto.
 *
 * O volante gira pelo esterço das rodas (com a folga de uma caixa de direção antiga) e quem o gira são as mãos: cada uma
 * segura o aro, vai com ele até onde o braço alcança, solta, passa por cima e pega de novo mais adiante, uma de cada vez. O braço é
 * o mesmo osso com cinemática inversa dos soldados (`poseArm`): a mão nunca se solta do volante sem estar trocando de lugar.
 * Na arrancada a direita vai à alavanca de marcha e volta. O corpo é solto do banco: cede para fora na curva, para trás
 * na arrancada, para a frente na freada, e a cabeça olha para onde o carro vai (na ré, por cima do ombro).
 *
 * Tudo no referencial do casco, com origem no quadril e na escala do boneco. As peças são malhas comuns: entram no lote de
 * peças sólidas (`SolidBatch.ts`) junto com as do veículo. Só visual.
 */
export interface DriverInput {
  /** Esterço das rodas (rad, + = direita) ou, sem rodas que virem, o giro pedido. */
  steer: number;
  /** Velocidade para a frente (u/s), negativa na ré. */
  speed: number;
  /** Aceleração vertical do casco (u/s²): o solavanco do chão. */
  jolt: number;
}

/** Voltas do volante por radiano de esterço das rodas. */
const GEARING = 4.2;
/** Lugar de cada mão no aro (rad a partir do alto, + = direita) e até onde ela acompanha o aro. */
const HOME = 1.05;
const REACH = 0.72;
/** Tempo de uma troca de mão e de uma mudança de marcha (s). */
const REGRIP = 0.34;
const SHIFT = 1.15;

const models = new Map<string, DriverParts & { ring: Map<number, THREE.BufferGeometry>; lever: THREE.BufferGeometry }>();

function partsOf(army: EpochArmy) {
  let m = models.get(army.key);
  if (!m) {
    const b = new PartBuilder();
    b.add(new THREE.CylinderGeometry(0.03, 0.045, 1, 6).translate(0, 0.5, 0), paint('#4b4a45', 'metal'));
    b.add(new THREE.SphereGeometry(0.085, 7, 5).translate(0, 1, 0), paint('#2e2a26', 'metal'));
    models.set(army.key, (m = { ...driverParts(army), ring: new Map(), lever: finishGear(b.build()) }));
  }
  return m;
}

/** Aro de raio `r` (unidades do boneco), deitado, com os quatro raios e o cubo. */
function ringOf(m: ReturnType<typeof partsOf>, r: number): THREE.BufferGeometry {
  const key = Math.round(r * 1e4);
  let g = m.ring.get(key);
  if (!g) {
    const b = new PartBuilder();
    b.add(new THREE.TorusGeometry(r, 0.0145, 5, 16).rotateX(Math.PI / 2), paint('#4a3d35', 'leather'));
    for (let k = 0; k < 2; k++) b.add(new THREE.BoxGeometry(r * 1.9, 0.01, 0.018).rotateY((k * Math.PI) / 2), paint('#6d6a62', 'metal'));
    b.add(new THREE.CylinderGeometry(0.024, 0.028, 0.03, 8), paint('#b18f4b', 'metal'));
    m.ring.set(key, (g = finishGear(b.build())));
  }
  return g;
}

export function disposeDriverModels(): void {
  for (const m of models.values()) {
    for (const l of [m.torso, m.head, ...m.upper, ...m.fore]) for (const g of [l.body, l.accent, l.glass]) g.dispose();
    for (const g of [m.hand, m.legs.thigh, m.legs.shin, m.legs.foot, m.lever, ...m.ring.values()]) g.dispose();
  }
  models.clear();
}

interface Hand {
  /** Onde segura, no referencial do aro (rad), e a troca em curso (0–1; 1 = segurando). */
  grip: number;
  from: number;
  to: number;
  swap: number;
  readonly pos: THREE.Vector3;
}

const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);
const ONE = new THREE.Vector3(1, 1, 1);
const tmpM = new THREE.Matrix4();
const torsoM = new THREE.Matrix4();
const headM = new THREE.Matrix4();
const shoulderM = new THREE.Matrix4();
const upperM = new THREE.Matrix4();
const foreM = new THREE.Matrix4();
const legM = new THREE.Matrix4();
const wheelM = new THREE.Matrix4();
const gripM = new THREE.Matrix4();
const invM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpV = new THREE.Vector3();
const wrist = new THREE.Vector3();
const joint = new THREE.Vector3();
const rim = new THREE.Vector3();
const knob = new THREE.Vector3();
const bones: ArmBones = { shoulder: [0, 0, 0], elbow: [0, 0, 0], wrist: [0, 0, 0], upper: 0, fore: 0 };
/** Do pulso ao meio da mão fechada. */
const PALM = 0.036;
const ease = (t: number) => t * t * (3 - 2 * t);

export class DriverRig {
  readonly group = new THREE.Group();
  private readonly torso: THREE.Mesh[];
  private readonly head: THREE.Mesh[];
  private readonly upper: [THREE.Mesh[], THREE.Mesh[]];
  private readonly fore: [THREE.Mesh[], THREE.Mesh[]];
  private readonly palms: THREE.Mesh[] = [];
  private readonly legs: THREE.Mesh[][] = [];
  private readonly ring: THREE.Mesh | null = null;
  private readonly levers: THREE.Mesh[] = [];
  private readonly parts: ReturnType<typeof partsOf>;
  /** Centro do volante e o pé da alavanca, no referencial do boneco. */
  private readonly at: V3;
  private readonly r: number;
  private readonly gearAt: V3 | null;
  private readonly gearLen: number;
  /** Giro do volante (rad) e o das alavancas (direita, esquerda). */
  readonly turn = { x: 0, v: 0 };
  private readonly pull = [
    { x: 0, v: 0 },
    { x: 0, v: 0 },
  ];
  private readonly hands: [Hand, Hand];
  private readonly lean = { x: 0, v: 0 };
  private readonly sway = { x: 0, v: 0 };
  private readonly bounce = { x: 0, v: 0 };
  private readonly look = { x: 0, v: 0 };
  private readonly nod = { x: 0, v: 0 };
  private clock: number;
  private speed = 0;
  private accel = 0;
  private shift = 9;
  private rolling = false;

  constructor(
    private readonly seat: DriverSeat,
    army: EpochArmy,
    seed: number,
    mesh: (l: ModelLayers) => THREE.Mesh[],
  ) {
    const p = (this.parts = partsOf(army));
    const S = seat.scale;
    this.group.position.set(...seat.hip);
    this.group.scale.setScalar(S);
    const local = (v: V3): V3 => [(v[0] - seat.hip[0]) / S, (v[1] - seat.hip[1]) / S, (v[2] - seat.hip[2]) / S];
    this.at = local(seat.control.at);
    this.r = seat.control.r / S;
    this.gearAt = seat.gear ? local(seat.gear.at) : null;
    this.gearLen = seat.gear ? seat.gear.r / S : 0;
    this.clock = (seed * 7.31) % 40;
    const none = new THREE.BufferGeometry();
    const add = (l: ModelLayers) => {
      const out = mesh(l);
      for (const m of out) {
        m.matrixAutoUpdate = false;
        this.group.add(m);
      }
      return out;
    };
    const solo = (g: THREE.BufferGeometry) => add({ body: g, accent: none, glass: none });
    this.torso = add(p.torso);
    this.head = add(p.head);
    this.upper = [add(p.upper[0]), add(p.upper[1])];
    this.fore = [add(p.fore[0]), add(p.fore[1])];
    for (let j = 0; j < 2; j++) {
      this.palms.push(...solo(p.hand));
      this.legs.push([...solo(p.legs.thigh), ...solo(p.legs.shin), ...solo(p.legs.foot)]);
    }
    if (seat.control.kind === 'wheel') this.ring = solo(ringOf(p, this.r))[0]!;
    else for (let j = 0; j < 2; j++) this.levers.push(...solo(p.lever));
    if (this.gearAt) this.levers.push(...solo(p.lever));
    const hand = (h: number): Hand => ({ grip: h, from: h, to: h, swap: 1, pos: new THREE.Vector3() });
    this.hands = [hand(HOME), hand(-HOME)];
    this.update(0, { steer: 0, speed: 0, jolt: 0 });
  }

  /** Mãos no referencial do boneco e o ponto do comando que cada uma segura (testes). */
  get grips(): { hand: THREE.Vector3; swapping: boolean }[] {
    return this.hands.map((h, j) => ({ hand: h.pos, swapping: h.swap < 1 || (j === 0 && this.shift < SHIFT) }));
  }

  update(dt: number, f: DriverInput): void {
    this.clock += dt;
    const c = this.clock;
    const going = Math.min(1, Math.abs(f.speed) / 0.8);
    if (dt > 0) {
      const v = this.speed + (f.speed - this.speed) * (1 - Math.exp(-dt * 6));
      this.accel += (THREE.MathUtils.clamp((v - this.speed) / dt, -5, 5) - this.accel) * (1 - Math.exp(-dt * 8));
      this.speed = v;
    }
    // arrancou: engata a marcha; na ré e parado, a mão fica no volante
    const rolls = Math.abs(f.speed) > (this.rolling ? 0.12 : 0.35);
    if (rolls && !this.rolling && this.gearAt) this.shift = 0;
    this.rolling = rolls;
    this.shift += dt;

    // correções miúdas de quem dirige em chão ruim
    const fidget = (Math.sin(c * 1.9) * 0.6 + Math.sin(c * 4.3 + 1.2) * 0.4) * 0.11 * going;
    const steer = this.seat.control.kind === 'wheel' ? f.steer * GEARING + fidget : f.steer;
    spring(this.turn, steer, 7, 0.9, dt);

    // corpo
    const back = f.speed < -0.15 ? 1 : 0;
    spring(this.lean, this.seat.lean - THREE.MathUtils.clamp(this.accel * 0.05, -0.16, 0.12) + 0.03 * going, 6, 0.55, dt);
    spring(this.sway, THREE.MathUtils.clamp(-f.steer * f.speed * 0.16, -0.16, 0.16), 5.5, 0.5, dt);
    spring(this.bounce, 0, 17, 0.32, dt, -THREE.MathUtils.clamp(f.jolt, -14, 14) * 0.55);
    this.bounce.x = THREE.MathUtils.clamp(this.bounce.x, -0.02, 0.05);
    const breath = Math.sin(c * 1.5) * 0.008;
    const glance = Math.sin(c * 0.37) > 0.55 ? Math.sin(c * 0.9) * 0.5 * (1 - 0.5 * going) : 0;
    spring(this.look, back ? 2.1 : THREE.MathUtils.clamp(f.steer * 1.5 + glance, -0.95, 0.95), 5, 0.8, dt);
    spring(this.nod, -this.accel * 0.05 - this.lean.x * 0.5, 9, 0.5, dt, -this.bounce.v * 3);
    const twist = THREE.MathUtils.clamp(this.look.x * 0.22, -0.4, 0.4);
    // x do boneco = frente; girar para a direita (+z) é giro negativo em y
    tmpE.set(this.sway.x, -twist, -this.lean.x + breath, 'YZX');
    torsoM.compose(tmpV.set(0, this.bounce.x, 0), tmpQ.setFromEuler(tmpE), ONE);
    this.put(this.torso, torsoM);
    tmpE.set(-this.sway.x * 0.7, -(this.look.x - twist), this.nod.x, 'YZX');
    headM.makeTranslation(...NECK).multiply(tmpM.makeRotationFromEuler(tmpE)).premultiply(torsoM);
    this.put(this.head, headM);

    // pernas: sentado, a coxa à frente e a canela no assoalho; de pé, no convés, com os joelhos molhando o balanço
    for (let j = 0; j < 2; j++) {
      const z = LEG_SIDE[j]! * (this.seat.stand ? 1.25 : 1.15);
      const pedal = j === 1 ? Math.max(0, this.accel) * 0.03 : Math.max(0, -this.accel) * 0.03;
      const th = this.seat.stand ? 0.1 + (j ? 0.06 : -0.12) : 1.36 - (j ? 0.05 : 0) + this.bounce.x;
      const sh = this.seat.stand ? th * 0.2 - 0.1 : 0.12 + pedal;
      const side = this.seat.stand ? 0 : -Math.sign(z) * 0.1;
      const base = tmpM.makeRotationY(side).setPosition(0, this.bounce.x * 0.5, z);
      this.put([this.legs[j]![0]!], legM.makeRotationZ(th).premultiply(base));
      const kx = Math.sin(th) * LEG.thigh;
      const ky = -Math.cos(th) * LEG.thigh;
      this.put([this.legs[j]![1]!], legM.makeRotationZ(sh).setPosition(kx, ky, 0).premultiply(base));
      const L = LEG.ankle + 0.008;
      this.put([this.legs[j]![2]!], legM.makeRotationZ(0.05).setPosition(kx + Math.sin(sh) * L, ky - Math.cos(sh) * L, 0).premultiply(base));
    }

    // comando
    const { tilt } = this.seat.control;
    if (this.ring) {
      wheelM.makeRotationZ(tilt).setPosition(...this.at);
      this.put([this.ring], gripM.makeRotationY(-this.turn.x).premultiply(wheelM));
      this.workWheel(dt);
    } else {
      for (let j = 0; j < 2; j++) {
        // freia a esteira do lado para onde vira: a alavanca vem para trás
        const s = j === 0 ? 1 : -1;
        const want = THREE.MathUtils.clamp(this.turn.x * s, 0, 1) * 0.75 + (1 - going) * 0.12;
        spring(this.pull[j]!, want, 8, 0.7, dt);
        this.lever(this.levers[j]!, [this.at[0], this.at[1], this.at[2] + (s * 0.13) / 0.72], this.r, tilt - 0.35 + this.pull[j]!.x + Math.sin(c * 11 + j * 2) * 0.012 * going, knob);
        this.hands[j]!.pos.copy(knob);
      }
    }
    if (this.gearAt) {
      // alavanca: puxa, passa pelo ponto morto e empurra
      const t = this.shift / SHIFT;
      const a = 0.12 + (smoothstep(0.3, 0.45, t) * 0.5 - smoothstep(0.52, 0.68, t) * 0.62) + 0.12 * smoothstep(2, 2.6, t) + Math.sin(c * 13) * 0.008;
      this.lever(this.levers.at(-1)!, this.gearAt, this.gearLen, a, knob);
      const hold = smoothstep(0, 0.28, t) * (1 - smoothstep(0.74, 1, t));
      if (hold > 0) {
        const p = this.hands[0].pos;
        p.lerp(knob, hold);
        p.y += Math.sin(hold * Math.PI) * 0.05;
      }
    }
    shoulderM.makeTranslation(0, 0.3, 0).premultiply(torsoM);
    for (let j = 0; j < 2; j++) this.arm(j);
  }

  /** Mãos no aro: vão com ele, e a que chegou ao fim do alcance solta e pega de novo (uma de cada vez). */
  private workWheel(dt: number): void {
    const t = this.turn.x;
    for (let j = 0; j < 2; j++) {
      const h = this.hands[j]!;
      const home = j === 0 ? HOME : -HOME;
      const other = this.hands[1 - j]!;
      if (h.swap < 1) {
        h.swap = Math.min(1, h.swap + dt / REGRIP);
        if (h.swap >= 1) h.grip = h.to - t;
      } else {
        const now = h.grip + t;
        const busy = j === 0 && this.shift < SHIFT;
        if (busy) h.grip = home - t;
        else if (Math.abs(now - home) > REACH && other.swap >= 1) {
          h.swap = 0;
          h.from = now;
          // pega adiante, do lado de onde o aro vem
          h.to = home - Math.sign(now - home) * REACH * 0.7;
        }
      }
      const k = ease(h.swap);
      const reach = THREE.MathUtils.clamp(h.swap < 1 ? h.from + (h.to - h.from) * k : h.grip + t, home - 1.25, home + 1.25);
      const lift = h.swap < 1 ? Math.sin(k * Math.PI) * 0.055 : 0;
      h.pos.set(Math.cos(reach) * this.r, 0.012 + lift, Math.sin(reach) * this.r).applyMatrix4(wheelM);
    }
  }

  /** Alavanca de pé em `at`, comprimento `len`, deitada `a` para trás; devolve o centro da bola. */
  private lever(m: THREE.Mesh, at: V3, len: number, a: number, out: THREE.Vector3): void {
    legM.makeRotationZ(a).setPosition(...at);
    this.put([m], legM.multiply(tmpM.makeScale(0.3, len, 0.3)));
    out.set(at[0] - Math.sin(a) * len, at[1] + Math.cos(a) * len, at[2]);
  }

  private arm(j: number): void {
    const b = this.parts.bones[j]!;
    const s = j === 0 ? 1 : -1;
    // tudo levado ao referencial dos ombros: o pulso fica atrás da palma, na linha do braço
    invM.copy(shoulderM).invert();
    rim.copy(this.hands[j]!.pos).applyMatrix4(invM);
    joint.set(...b.shoulder);
    wrist.subVectors(rim, joint).normalize().multiplyScalar(-PALM).add(rim);
    bones.shoulder = b.shoulder;
    bones.wrist[0] = wrist.x;
    bones.wrist[1] = wrist.y;
    bones.wrist[2] = wrist.z;
    // cotovelo para baixo e para fora, abrindo quando o braço cruza
    bones.elbow[0] = (joint.x + wrist.x) / 2 - 0.05;
    bones.elbow[1] = (joint.y + wrist.y) / 2 - 0.16;
    bones.elbow[2] = joint.z + s * 0.1;
    bones.upper = b.upper;
    bones.fore = b.fore;
    poseArm(bones, shoulderM, shoulderM, null, upperM, foreM);
    this.put(this.upper[j as 0 | 1], upperM);
    this.put(this.fore[j as 0 | 1], foreM);
    // a mão acompanha o antebraço e fecha sobre o aro
    rim.copy(this.hands[j]!.pos);
    wrist.applyMatrix4(shoulderM);
    tmpV.subVectors(rim, wrist).normalize();
    tmpQ.setFromUnitVectors(X, tmpV);
    gripM.compose(wrist, tmpQ, ONE).multiply(tmpM.makeRotationAxis(Z, -0.15));
    this.put([this.palms[j]!], gripM);
  }

  private put(list: readonly THREE.Mesh[], m: THREE.Matrix4): void {
    for (const mesh of list) {
      mesh.matrix.copy(m);
      mesh.matrixWorldNeedsUpdate = true;
    }
  }
}
