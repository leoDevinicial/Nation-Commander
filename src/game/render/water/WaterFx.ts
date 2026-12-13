import * as THREE from 'three';
import { WATER } from './waves.ts';
import type { WaterField } from './WaterField.ts';
import { StampKind, type FoamField, type Stamp } from './FoamField.ts';
import type { Effects } from '../Effects.ts';

/**
 * Efeitos da água (14/12): borrifo, coluna d'água, bolhas, anéis e espuma, e os eventos que os combinam (objeto
 * caindo, explosão na superfície, explosão submersa, torpedo, submarino mergulhando e emergindo).
 *
 * - Borrifo e bolhas são pedaços facetados (icosaedros) num único `InstancedMesh` de tamanho fixo: um desenho por
 *   quadro, sem transparência sobreposta e sem criar objetos. Some encolhendo, no estilo low poly do jogo.
 * - Gota que volta ao mar deixa um respingo de espuma; bolha que chega à superfície deixa fervura.
 * - A superfície em si (anel e domo) é uma perturbação do `WaterField`, que mexe a malha e o casco dos navios perto;
 *   a espuma é carimbo no `FoamField`. Os três usam a mesma posição no mundo.
 * - Explosão é sempre visual e por categoria (pequena, grande, submersa); a regra do jogo não passa por aqui.
 */

const enum Kind {
  Spray = 0,
  Column = 1,
  Bubble = 2,
}

export const WATER_FX = {
  /** Gravidade visual dos borrifos (u/s²). */
  gravity: 9,
  /** Distância da câmera além da qual o borrifo não nasce (a espuma e o anel continuam). */
  farSpray: 140,
  /** Respingos de espuma por quadro (gotas caindo no mar). */
  dropFoamPerFrame: 6,
  spray: new THREE.Color('#f1f6f7'),
  column: new THREE.Color('#e4eef0'),
  bubble: new THREE.Color('#9fd3dc'),
} as const;

export type SplashSize = 'small' | 'medium' | 'large';

interface Torpedo {
  x: number;
  z: number;
  tx: number;
  tz: number;
  speed: number;
  acc: number;
  big: boolean;
  onHit: (() => void) | null;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const tmpD = new THREE.Vector3();

export class WaterFx {
  private readonly mesh: THREE.InstancedMesh;
  private readonly px: Float32Array;
  private readonly py: Float32Array;
  private readonly pz: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly vz: Float32Array;
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly size: Float32Array;
  private readonly kind: Uint8Array;
  private readonly free: number[] = [];
  private top = 0;
  private dropFoam = 0;
  private readonly torpedoes: Torpedo[] = [];
  private readonly timers: { at: number; run: () => void }[] = [];
  private viewX = 0;
  private viewZ = 0;
  /** Fração do orçamento (o KGPS reduz quando o quadro pesa). */
  budget = 1;

  constructor(
    scene: THREE.Scene,
    private readonly field: WaterField,
    readonly foam: FoamField | null,
    private readonly effects: Effects | null,
    readonly capacity: number,
  ) {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    // água em pedaços: clara e um pouco luminosa (a luz atravessa a gota), facetada como o resto do jogo
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#56656a', roughness: 0.25, metalness: 0, flatShading: true, envMapIntensity: 0.9 });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.name = 'water-spray';
    this.mesh.setColorAt(0, WATER_FX.spray);
    scene.add(this.mesh);
    const n = capacity;
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.pz = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.vz = new Float32Array(n);
    this.age = new Float32Array(n);
    this.life = new Float32Array(n).fill(-1);
    this.size = new Float32Array(n);
    this.kind = new Uint8Array(n);
    for (let i = n - 1; i >= 0; i--) this.free.push(i);
  }

  /** Centro da câmera (o borrifo longe dela não nasce). */
  setView(x: number, z: number): void {
    this.viewX = x;
    this.viewZ = z;
  }

  /** Pedaços vivos (para o teste de limite e o painel de depuração). */
  get alive(): number {
    return this.capacity - this.free.length;
  }

  private near(x: number, z: number): boolean {
    return Math.hypot(x - this.viewX, z - this.viewZ) < WATER_FX.farSpray;
  }

  /** Um carimbo de espuma no relógio da água. */
  stamp(s: Stamp): void {
    this.foam?.add(s, this.field.time);
  }

  private spawn(k: Kind, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number): void {
    const i = this.free.pop();
    if (i === undefined) return;
    this.kind[i] = k;
    this.px[i] = x;
    this.py[i] = y;
    this.pz[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.size[i] = size;
    this.age[i] = 0;
    this.life[i] = life;
    this.mesh.setColorAt(i, k === Kind.Bubble ? WATER_FX.bubble : k === Kind.Column ? WATER_FX.column : WATER_FX.spray);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    if (i + 1 > this.top) this.top = i + 1;
  }

  private later(delay: number, run: () => void): void {
    this.timers.push({ at: this.field.time + delay, run });
  }

  // ------------------------------------------------------------------ eventos

  /** Objeto caindo na água (destroço, bomba falhada, carga): coroa de borrifo, anel e espuma pelo tamanho. */
  splash(x: number, z: number, size: SplashSize): void {
    const S = size === 'small' ? 0.45 : size === 'medium' ? 0.8 : 1.4;
    const y = this.field.height(x, z);
    this.field.disturb(x, z, size, 0.05 * S);
    this.stamp({ x, z, life: 4 + 2 * S, r0: 0.25 * S, r1: 0.9 * S, foam: 0.75, rough: 0.6 });
    this.stamp({ x, z, life: 2.5 + S, r0: 0.3 * S, r1: 2.6 * S, foam: 0.5, rough: 0.7, kind: StampKind.Ring });
    if (!this.near(x, z)) return;
    const n = Math.round((size === 'small' ? 8 : size === 'medium' ? 14 : 22) * this.budget);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const out = (1.2 + Math.random() * 1.4) * S;
      this.spawn(
        Kind.Spray,
        x + Math.cos(a) * 0.15 * S,
        y,
        z + Math.sin(a) * 0.15 * S,
        Math.cos(a) * out,
        (2.5 + Math.random() * 2.5) * Math.sqrt(S),
        Math.sin(a) * out,
        0.05 + 0.05 * S * Math.random(),
        1.2,
      );
    }
  }

  /**
   * Explosão na superfície (granada, bomba, míssil, navio atingido): coluna d'água irregular, coroa de borrifo, gotas
   * que voltam ao mar, névoa, espuma e dois anéis que se abrem. `scale` 1 = explosão comum, ~2,5 = míssil.
   */
  surfaceBlast(x: number, z: number, scale: number): void {
    const S = scale;
    const y = this.field.height(x, z);
    this.field.disturb(x, z, S > 1.5 ? 'large' : 'medium', 0.09 * Math.min(2.5, S));
    // espuma no centro e anéis (o segundo, mais largo, chega depois)
    this.stamp({ x, z, life: 9 + 3 * S, r0: 0.6 * S, r1: 2 * S, foam: 0.95, rough: 0.9 });
    this.stamp({ x, z, life: 5, r0: 0.4 * S, r1: 4.5 * S, foam: 0.6, rough: 0.8, kind: StampKind.Ring });
    this.stamp({ x, z, delay: 0.5, life: 6.5, r0: 1 * S, r1: 7 * S, foam: 0.3, rough: 0.6, kind: StampKind.Ring });
    this.stamp({ x, z, delay: 0.3, life: 7, r0: 0.8 * S, r1: 2.4 * S, foam: 0.5, rough: 0.9, kind: StampKind.Boil });
    if (!this.near(x, z)) return;
    const b = this.budget;
    // coluna: pedaços alongados subindo rápido em feixe estreito, com o contorno irregular
    const cn = Math.round((18 + 10 * S) * b);
    for (let i = 0; i < cn; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.3 * S;
      // feixe: os de dentro sobem mais (topo afilado e contorno irregular)
      const up = (3.6 + Math.random() * 2.6 * (1 - r / (0.3 * S + 1e-3))) * Math.sqrt(S);
      this.spawn(
        Kind.Column,
        x + Math.cos(a) * r,
        y,
        z + Math.sin(a) * r,
        Math.cos(a) * (0.4 + r),
        up,
        Math.sin(a) * (0.4 + r),
        (0.06 + Math.random() * 0.07) * Math.sqrt(S),
        1.3 + 0.3 * S,
      );
    }
    // coroa: borrifo para os lados e para cima
    const sn = Math.round((16 + 8 * S) * b);
    for (let i = 0; i < sn; i++) {
      const a = (i / sn) * Math.PI * 2 + Math.random() * 0.3;
      const out = (1.6 + Math.random() * 2) * Math.sqrt(S);
      this.spawn(
        Kind.Spray,
        x + Math.cos(a) * 0.3 * S,
        y,
        z + Math.sin(a) * 0.3 * S,
        Math.cos(a) * out,
        (2.2 + Math.random() * 2.4) * Math.sqrt(S),
        Math.sin(a) * out,
        0.035 + Math.random() * 0.05,
        1.4,
      );
    }
    // névoa clara que sobe da coluna e deita com o vento (as sprites de fumaça, em tom de vapor)
    this.effects?.plume(new THREE.Vector3(x, y + 0.6 * S, z), {
      count: Math.max(2, Math.round(3 * S * b)),
      size: 1.1 * S,
      rise: 2.6 * S,
      life: 3.5 + S,
      spread: 0.6 * S,
      tone: 1.65,
      delay: 0.1,
    });
  }

  /**
   * Explosão submersa (torpedo, submarino destruído): primeiro a água incha num domo claro e ferve, sobe a coluna
   * branca mais estreita e alta e, por muito tempo, bolhas chegam à superfície; sem fogo.
   */
  underwaterBlast(x: number, z: number, scale: number): void {
    const S = scale;
    this.field.disturb(x, z, 'underwater', 0.12 * S);
    this.stamp({ x, z, life: 10, r0: 0.8 * S, r1: 2.6 * S, foam: 0.35, rough: 1, kind: StampKind.Boil });
    this.stamp({ x, z, delay: 0.25, life: 6, r0: 0.6 * S, r1: 5.5 * S, foam: 0.35, rough: 0.7, kind: StampKind.Ring });
    this.later(0.28, () => {
      const y = this.field.height(x, z);
      this.stamp({ x, z, life: 11, r0: 0.7 * S, r1: 2.2 * S, foam: 0.9, rough: 0.8 });
      if (!this.near(x, z)) return;
      const b = this.budget;
      // coluna da explosão submersa: mais larga na base, branca e mais alta que a da superfície
      const cn = Math.round((22 + 10 * S) * b);
      for (let i = 0; i < cn; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 0.45 * S;
        const up = (4.5 + Math.random() * 3 * (1 - r / (0.45 * S + 1e-3))) * Math.sqrt(S);
        this.spawn(
          Kind.Column,
          x + Math.cos(a) * r,
          y,
          z + Math.sin(a) * r,
          Math.cos(a) * (0.3 + r * 0.6),
          up,
          Math.sin(a) * (0.3 + r * 0.6),
          (0.07 + Math.random() * 0.08) * Math.sqrt(S),
          1.6 + 0.3 * S,
        );
      }
      const sn = Math.round(10 * S * b);
      for (let i = 0; i < sn; i++) {
        const a = Math.random() * Math.PI * 2;
        const out = 1 + Math.random() * 1.5;
        this.spawn(Kind.Spray, x, y, z, Math.cos(a) * out, 2 + Math.random() * 2, Math.sin(a) * out, 0.06 + Math.random() * 0.05, 1.3);
      }
      this.effects?.plume(new THREE.Vector3(x, y + 1, z), {
        count: Math.max(2, Math.round(3 * S * b)),
        size: 1.2 * S,
        rise: 3.4 * S,
        life: 4.5,
        spread: 0.4 * S,
        tone: 1.75,
        delay: 0.15,
      });
    });
    // bolhas chegando por vários segundos
    for (let k = 0; k < 6; k++) this.later(0.4 + k * 0.5, () => this.bubbles(x, z, Math.round(4 * S), 0.8 * S));
  }

  /** Bolhas subindo de logo abaixo da superfície em volta de (x, z). */
  bubbles(x: number, z: number, n: number, spread = 0.3): void {
    if (!this.near(x, z)) {
      this.stamp({ x, z, life: 2, r0: spread * 0.6, r1: spread * 1.2, foam: 0.2, rough: 0.5, kind: StampKind.Boil });
      return;
    }
    const m = Math.max(1, Math.round(n * this.budget));
    for (let i = 0; i < m; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      this.spawn(
        Kind.Bubble,
        x + Math.cos(a) * r,
        WATER.level - 0.25 - Math.random() * 0.35,
        z + Math.sin(a) * r,
        0,
        0.45 + Math.random() * 0.35,
        0,
        0.03 + Math.random() * 0.03,
        2.5,
      );
    }
  }

  /** Submarino começando a mergulhar: água fechando sobre o casco, espuma pelos costados e bolhas atrás. */
  diving(x: number, z: number, facing: number, length: number): void {
    const c = Math.cos(facing);
    const s = Math.sin(facing);
    this.field.disturb(x, z, 'small', -0.03);
    for (let i = 0; i < 5; i++) {
      const along = (i / 4 - 0.5) * length * 0.8;
      this.stamp({ x: x + c * along, z: z + s * along, delay: i * 0.25, life: 5, r0: 0.2, r1: 0.7, foam: 0.55, rough: 0.6 });
    }
    for (let k = 0; k < 4; k++) this.later(0.5 + k * 0.4, () => this.bubbles(x - c * length * 0.3, z - s * length * 0.3, 3, 0.4));
  }

  /**
   * Submarino emergindo: a água ferve e incha sobre o casco, a vela rompe primeiro, a água escorre pelos lados em
   * lâminas de espuma e o anel largo se abre; depois o casco assenta.
   */
  surfacing(x: number, z: number, facing: number, length: number, duration: number): void {
    const c = Math.cos(facing);
    const s = Math.sin(facing);
    this.field.disturb(x, z, 'surfacing', 0.06);
    this.stamp({ x, z, life: duration + 4, r0: length * 0.25, r1: length * 0.6, foam: 0.3, rough: 0.9, kind: StampKind.Boil, stretch: 2 });
    this.later(duration * 0.4, () => {
      for (let i = 0; i < 6; i++) {
        const along = (i / 5 - 0.5) * length * 0.85;
        for (const sd of [-1, 1])
          this.stamp({
            x: x + c * along - s * 0.25 * sd,
            z: z + s * along + c * 0.25 * sd,
            vx: -s * sd * 0.8,
            vz: c * sd * 0.8,
            life: 6,
            r0: 0.25,
            r1: 0.9,
            foam: 0.7,
            rough: 0.6,
          });
      }
      this.stamp({ x, z, life: 6, r0: length * 0.3, r1: length * 1.3, foam: 0.35, rough: 0.6, kind: StampKind.Ring });
      if (this.near(x, z))
        for (let i = 0; i < Math.round(10 * this.budget); i++) {
          const along = (Math.random() - 0.5) * length * 0.7;
          const sd = Math.random() < 0.5 ? -1 : 1;
          this.spawn(
            Kind.Spray,
            x + c * along - s * 0.2 * sd,
            this.field.height(x, z),
            z + s * along + c * 0.2 * sd,
            -s * sd * 1.2,
            1 + Math.random() * 1.2,
            c * sd * 1.2,
            0.04 + Math.random() * 0.04,
            1,
          );
        }
    });
    for (let k = 0; k < 4; k++) this.later(k * 0.35, () => this.bubbles(x, z, 4, length * 0.3));
  }

  /**
   * Torpedo: rastro de bolhas e água mexida correndo do submarino ao alvo pouco abaixo da superfície; no fim, a
   * explosão submersa e `onHit`.
   */
  torpedo(fromX: number, fromZ: number, toX: number, toZ: number, travel: number, onHit: (() => void) | null): void {
    const d = Math.hypot(toX - fromX, toZ - fromZ);
    this.torpedoes.push({ x: fromX, z: fromZ, tx: toX, tz: toZ, speed: d / Math.max(0.2, travel), acc: 0, big: true, onHit });
    this.stamp({ x: fromX, z: fromZ, life: 3, r0: 0.2, r1: 0.6, foam: 0.3, rough: 0.6, kind: StampKind.Boil });
  }

  // ------------------------------------------------------------------ quadro

  update(dt: number): void {
    const t = this.field.time;
    for (let i = this.timers.length - 1; i >= 0; i--)
      if (this.timers[i]!.at <= t) {
        const run = this.timers[i]!.run;
        this.timers.splice(i, 1);
        run();
      }
    this.updateTorpedoes(dt);
    if (dt <= 0) return;
    this.dropFoam = 0;
    const G = WATER_FX.gravity;
    let top = 0;
    for (let i = 0; i < this.top; i++) {
      if (this.life[i]! < 0) continue;
      const k = this.kind[i]!;
      this.age[i]! += dt;
      let dead = this.age[i]! >= this.life[i]!;
      if (k === Kind.Bubble) {
        // sobe balançando; na superfície vira fervura
        this.px[i]! += Math.sin(this.age[i]! * 9 + i) * 0.05 * dt;
        this.py[i]! += this.vy[i]! * dt;
        const surf = this.field.height(this.px[i]!, this.pz[i]!);
        if (this.py[i]! >= surf - 0.02) {
          dead = true;
          if (this.dropFoam++ < WATER_FX.dropFoamPerFrame * 2)
            this.stamp({ x: this.px[i]!, z: this.pz[i]!, life: 2.2, r0: 0.08, r1: 0.25, foam: 0.35, rough: 0.4, kind: StampKind.Boil });
        }
      } else {
        const drag = k === Kind.Column ? 1.6 : 0.6;
        this.vx[i]! *= Math.exp(-dt * drag);
        this.vz[i]! *= Math.exp(-dt * drag);
        this.vy[i]! -= G * dt;
        this.px[i]! += this.vx[i]! * dt;
        this.py[i]! += this.vy[i]! * dt;
        this.pz[i]! += this.vz[i]! * dt;
        // caiu de volta no mar: respingo de espuma (poucos por quadro)
        if (this.vy[i]! < 0 && this.py[i]! < WATER.level + 0.05) {
          dead = true;
          if (this.dropFoam++ < WATER_FX.dropFoamPerFrame) this.stamp({ x: this.px[i]!, z: this.pz[i]!, life: 2.5, r0: 0.1, r1: 0.35, foam: 0.45, rough: 0.5 });
        }
      }
      if (dead) {
        this.life[i] = -1;
        this.free.push(i);
        tmpM.makeScale(0, 0, 0);
        this.mesh.setMatrixAt(i, tmpM);
        continue;
      }
      top = i + 1;
      const u = this.age[i]! / this.life[i]!;
      // cresce rápido e some encolhendo
      const grow = Math.min(1, u * 8) * (1 - Math.pow(u, 3));
      const sz = this.size[i]! * grow;
      tmpP.set(this.px[i]!, this.py[i]!, this.pz[i]!);
      if (k === Kind.Spray || k === Kind.Column) {
        // alongado no sentido do voo (gota esticada; a coluna mais)
        tmpD.set(this.vx[i]!, this.vy[i]!, this.vz[i]!);
        const v = tmpD.length();
        if (v > 1e-3) tmpQ.setFromUnitVectors(UP, tmpD.multiplyScalar(1 / v));
        else tmpQ.identity();
        const st = 1 + Math.min(k === Kind.Column ? 3 : 1.5, v * (k === Kind.Column ? 0.3 : 0.12));
        tmpS.set(sz, sz * st, sz);
      } else {
        tmpQ.identity();
        tmpS.set(sz, sz, sz);
      }
      this.mesh.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, tmpS));
    }
    this.top = top;
    this.mesh.count = top;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private updateTorpedoes(dt: number): void {
    for (let i = this.torpedoes.length - 1; i >= 0; i--) {
      const tp = this.torpedoes[i]!;
      const dx = tp.tx - tp.x;
      const dz = tp.tz - tp.z;
      const d = Math.hypot(dx, dz);
      const step = tp.speed * dt;
      if (d <= step || d < 1e-3) {
        this.torpedoes.splice(i, 1);
        this.underwaterBlast(tp.tx, tp.tz, 1.1);
        tp.onHit?.();
        continue;
      }
      const ux = dx / d;
      const uz = dz / d;
      tp.x += ux * step;
      tp.z += uz * step;
      tp.acc += step;
      // rastro: água mexida e espuma fina, com bolhas de vez em quando
      if (tp.acc > 0.35) {
        tp.acc = 0;
        this.stamp({ x: tp.x, z: tp.z, life: 5, r0: 0.08, r1: 0.4, foam: 0.4, rough: 0.7, vx: ux * 0.1, vz: uz * 0.1, stretch: 2 });
        if (Math.random() < 0.5) this.bubbles(tp.x, tp.z, 1, 0.1);
      }
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.torpedoes.length = 0;
    this.timers.length = 0;
  }
}
