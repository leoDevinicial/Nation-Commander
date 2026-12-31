import * as THREE from 'three';
import { WATER } from './waves.ts';
import type { WaterField } from './WaterField.ts';
import { StampKind, type FoamField, type Stamp } from './FoamField.ts';
import type { Effects } from '../Effects.ts';
import { climateUniforms } from '../materials.ts';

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
  /** Massa de água arredondada da coluna e da cortina (13/12): sobe, incha, deforma e cai de volta. */
  Lobe = 3,
}

export const WATER_FX = {
  /** Gravidade visual dos borrifos (u/s²). */
  gravity: 9,
  /** Distância da câmera além da qual o borrifo não nasce (a espuma e o anel continuam). */
  farSpray: 140,
  /** Respingos de espuma por quadro (gotas caindo no mar). */
  dropFoamPerFrame: 6,
  /** Lóbulos caindo de volta que soltam névoa por quadro. */
  dropMistPerFrame: 3,
  /** Fração da capacidade reservada aos lóbulos (malha própria, mais redonda). */
  lobeShare: 0.15,
  spray: new THREE.Color('#f1f6f7'),
  column: new THREE.Color('#e4eef0'),
  bubble: new THREE.Color('#9fd3dc'),
  /** Água da coluna logo no clarão (pega a luz quente) e depois. */
  lobeHot: new THREE.Color('#ffd9b0'),
  lobe: new THREE.Color('#eef4f6'),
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
const tmpC = new THREE.Color();

/** Um conjunto de pedaços num `InstancedMesh` de tamanho fixo (estado em arrays, sem objeto por pedaço). */
class Pool {
  readonly mesh: THREE.InstancedMesh;
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly pz: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  readonly age: Float32Array;
  readonly life: Float32Array;
  readonly size: Float32Array;
  readonly kind: Uint8Array;
  readonly free: number[] = [];
  top = 0;

  constructor(
    scene: THREE.Scene,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    readonly capacity: number,
    name: string,
  ) {
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.name = name;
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

  get alive(): number {
    return this.capacity - this.free.length;
  }

  spawn(k: Kind, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, color: THREE.Color): void {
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
    this.mesh.setColorAt(i, color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    if (i + 1 > this.top) this.top = i + 1;
  }

  kill(i: number): void {
    this.life[i] = -1;
    this.free.push(i);
    tmpM.makeScale(0, 0, 0);
    this.mesh.setMatrixAt(i, tmpM);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

export class WaterFx {
  /** Borrifo, jatos e bolhas (icosaedros facetados). */
  private readonly bits: Pool;
  /** Lóbulos da coluna e da cortina (icosaedro subdividido: massa de água mais redonda). */
  private readonly lobes: Pool;
  private dropFoam = 0;
  private dropMist = 0;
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
    // água em pedaços: clara e um pouco luminosa (a luz atravessa a gota), facetada como o resto do jogo
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#56656a', roughness: 0.25, metalness: 0, flatShading: true, envMapIntensity: 0.9 });
    const lobeCap = Math.max(8, Math.round(capacity * WATER_FX.lobeShare));
    this.bits = new Pool(scene, new THREE.IcosahedronGeometry(1, 0), mat, capacity - lobeCap, 'water-spray');
    // lóbulos: um pouco mais foscos e mais claros por dentro (água aerada), com facetas ainda visíveis
    const lobeMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#5d6c71', roughness: 0.42, metalness: 0, flatShading: true, envMapIntensity: 0.7 });
    this.lobes = new Pool(scene, new THREE.IcosahedronGeometry(1, 1), lobeMat, lobeCap, 'water-lobes');
  }

  /** Centro da câmera (o borrifo longe dela não nasce). */
  setView(x: number, z: number): void {
    this.viewX = x;
    this.viewZ = z;
  }

  /** Pedaços vivos (para o teste de limite e o painel de depuração). */
  get alive(): number {
    return this.bits.alive + this.lobes.alive;
  }

  private near(x: number, z: number): boolean {
    return Math.hypot(x - this.viewX, z - this.viewZ) < WATER_FX.farSpray;
  }

  /** Um carimbo de espuma no relógio da água. */
  stamp(s: Stamp): void {
    this.foam?.add(s, this.field.time);
  }

  private spawn(k: Kind, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number): void {
    if (k === Kind.Lobe) this.lobes.spawn(k, x, y, z, vx, vy, vz, size, life, WATER_FX.lobeHot);
    else this.bits.spawn(k, x, y, z, vx, vy, vz, size, life, k === Kind.Bubble ? WATER_FX.bubble : k === Kind.Column ? WATER_FX.column : WATER_FX.spray);
  }

  private later(delay: number, run: () => void): void {
    this.timers.push({ at: this.field.time + delay, run });
  }

  /** Névoa d'água (campo próprio dos efeitos, separado da fumaça). */
  private mist(p: { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; life: number; delay?: number; s0: number; s1: number; drag?: number; alpha: number; warm?: number }): void {
    const f = this.effects?.mistField;
    if (!f) return;
    const w = p.warm ?? 0;
    f.emit({
      x: p.x,
      y: p.y,
      z: p.z,
      vx: p.vx,
      vy: p.vy,
      vz: p.vz,
      life: p.life,
      delay: p.delay,
      s0: p.s0,
      s1: p.s1,
      grow: 0.5,
      drag: p.drag ?? 1.4,
      lift: 0.08,
      windK: 0.55,
      r: 0.88 + 0.12 * w,
      g: 0.92 - 0.04 * w,
      b: 0.96 - 0.14 * w,
      r1: 0.82,
      g1: 0.88,
      b1: 0.93,
      alpha: p.alpha,
      fadeIn: 0.12,
      fadeOut: 1.1,
    });
  }

  /**
   * Coluna d'água (13/12) em camadas: lóbulos empilhados que sobem em velocidades diferentes (o topo mais largo e
   * lento), dedos finos rompendo o alto, cortina que abre para os lados e gotas de vários tamanhos. Tudo cai de volta
   * no mar, deixando espuma e névoa onde bate. `S` é a escala, `h` multiplica a altura.
   */
  private column(x: number, y: number, z: number, S: number, h: number, b: number): void {
    const rs = Math.sqrt(S);
    // miolo: lóbulos de baixo (lentos, largos) a cima (rápidos), contorno irregular por sorteio
    const ln = Math.round((10 + 6 * S) * b);
    for (let i = 0; i < ln; i++) {
      const u = i / Math.max(1, ln - 1);
      const a = Math.random() * Math.PI * 2;
      const r = (0.08 + Math.random() * 0.2) * S * (1 - u * 0.5);
      const up = (2.6 + u * 6.2 + Math.random() * 1.6) * rs * h;
      this.spawn(Kind.Lobe, x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r, Math.cos(a) * (0.25 + Math.random() * 0.5) * rs, up, Math.sin(a) * (0.25 + Math.random() * 0.5) * rs, (0.16 + u * 0.12 + Math.random() * 0.1) * S, 2.2 + u * 1.1 + Math.random() * 0.5);
    }
    // cortina: anel de lóbulos menores abrindo em leque (a "saia" da coluna)
    const cn = Math.round((8 + 4 * S) * b);
    for (let i = 0; i < cn; i++) {
      const a = (i / cn) * Math.PI * 2 + Math.random() * 0.5;
      const out = (1.6 + Math.random() * 1.4) * rs;
      this.spawn(Kind.Lobe, x + Math.cos(a) * 0.3 * S, y + 0.05, z + Math.sin(a) * 0.3 * S, Math.cos(a) * out, (2.8 + Math.random() * 1.8) * rs * h, Math.sin(a) * out, (0.09 + Math.random() * 0.08) * S, 1.6 + Math.random() * 0.5);
    }
    // dedos: jatos finos e rápidos rompendo o topo (silhueta recortada)
    const jn = Math.round((6 + 3 * S) * b);
    for (let i = 0; i < jn; i++) {
      const a = Math.random() * Math.PI * 2;
      const tilt = 0.15 + Math.random() * 0.35;
      const sp = (8 + Math.random() * 4) * rs * h;
      this.spawn(Kind.Column, x + Math.cos(a) * 0.1 * S, y, z + Math.sin(a) * 0.1 * S, Math.cos(a) * sp * tilt, sp, Math.sin(a) * sp * tilt, (0.05 + Math.random() * 0.05) * rs, 1.6 + 0.2 * S);
    }
    // gotas: poucas grandes que se veem de longe e muitas pequenas que somem na névoa
    const dn = Math.round((22 + 10 * S) * b);
    for (let i = 0; i < dn; i++) {
      const a = Math.random() * Math.PI * 2;
      const big = Math.random() < 0.12;
      const out = (1.2 + Math.random() * 2.6) * rs;
      this.spawn(Kind.Spray, x + Math.cos(a) * 0.25 * S, y + Math.random() * 0.4 * S, z + Math.sin(a) * 0.25 * S, Math.cos(a) * out, (3 + Math.random() * 5) * rs * h, Math.sin(a) * out, big ? 0.08 + Math.random() * 0.05 : 0.02 + Math.random() * 0.03, big ? 1.8 : 1.1 + Math.random() * 0.6);
    }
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
    this.field.flash(x, z, Math.min(1.2, 0.35 * S));
    // espuma em placas desencontradas (nunca um disco) e anéis (o segundo, mais largo, chega depois)
    this.foamPatch(x, z, S, 9 + 3 * S);
    this.stamp({ x, z, life: 5, r0: 0.4 * S, r1: 4.5 * S, foam: 0.5, rough: 0.8, kind: StampKind.Ring });
    this.stamp({ x, z, delay: 0.5, life: 6.5, r0: 1 * S, r1: 7 * S, foam: 0.25, rough: 0.6, kind: StampKind.Ring });
    this.stamp({ x, z, delay: 0.3, life: 7, r0: 0.8 * S, r1: 2.4 * S, foam: 0.45, rough: 0.9, kind: StampKind.Boil });
    if (!this.near(x, z)) return;
    const b = this.budget;
    this.column(x, y, z, S, 0.75, b);
    // névoa: véu em volta da coluna e um anel rasteiro que corre sobre a água
    const mn = Math.max(2, Math.round(4 * S * b));
    for (let i = 0; i < mn; i++) {
      const a = (i / mn) * Math.PI * 2 + Math.random() * 0.7;
      this.mist({ x: x + Math.cos(a) * 0.3 * S, y: y + 0.4 * S, z: z + Math.sin(a) * 0.3 * S, vx: Math.cos(a) * 0.6, vy: 1.6 * Math.sqrt(S), vz: Math.sin(a) * 0.6, life: 2.6 + S, delay: 0.08, s0: 0.5 * S, s1: 1.8 * S, alpha: 0.4, warm: 0.6 });
      this.mist({ x, y: y + 0.15, z, vx: Math.cos(a) * 2.4 * Math.sqrt(S), vz: Math.sin(a) * 2.4 * Math.sqrt(S), life: 3 + S, delay: 0.12, s0: 0.4 * S, s1: 1.6 * S, drag: 1.6, alpha: 0.32 });
    }
  }

  /**
   * Impacto de míssil no mar (13/12): o evento grande da água. Clarão que acende a superfície, cratera que volta em
   * lombada e um trem de ondas longas, coluna d'água em camadas (lóbulos, cortina, dedos e gotas) que cresce, se
   * deforma, quebra e cai de volta, névoa clara em véu e num anel rasteiro que corre sobre o mar (separada da fumaça
   * da explosão), espuma em placas que vira renda e some em fios, e a água da coluna caindo de volta (segundo
   * domo, fervura). A volta ao normal é gradual: ondas, espuma e névoa somem em tempos diferentes. Só visual.
   */
  strike(x: number, z: number, scale: number): void {
    const S = scale;
    const y = this.field.height(x, z);
    const b = this.budget;
    this.field.flash(x, z, Math.min(2, 0.55 * S));
    this.field.disturb(x, z, 'impact', 0.11 * Math.min(3, S));
    // espuma: miolo em placas, água aerada larga por baixo e anéis partidos que se abrem
    this.foamPatch(x, z, S * 1.2, 18 + 3 * S);
    this.stamp({ x, z, life: 14, r0: 1.2 * S, r1: 3.6 * S, foam: 0.12, rough: 1, kind: StampKind.Boil });
    this.stamp({ x, z, life: 6, r0: 0.6 * S, r1: 6 * S, foam: 0.45, rough: 0.9, kind: StampKind.Ring });
    this.stamp({ x, z, delay: 0.7, life: 8, r0: 1.4 * S, r1: 9.5 * S, foam: 0.22, rough: 0.7, kind: StampKind.Ring });
    // a água da coluna volta ao mar: segundo domo (um pouco fora do centro), fervura e mais espuma
    this.later(1.1 + Math.random() * 0.3, () => {
      const a = Math.random() * Math.PI * 2;
      const ox = x + Math.cos(a) * 0.3 * S;
      const oz = z + Math.sin(a) * 0.3 * S;
      this.field.disturb(ox, oz, 'collapse', 0.06 * Math.min(3, S));
      this.stamp({ x: ox, z: oz, life: 12, r0: 0.9 * S, r1: 2.8 * S, foam: 0.5, rough: 0.9, kind: StampKind.Boil });
      this.foamPatch(ox, oz, S, 14);
      if (!this.near(x, z)) return;
      // garoa da coluna caindo: névoa baixa que se espalha sobre a espuma
      const n = Math.max(2, Math.round(5 * S * this.budget));
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2 + Math.random() * 0.6;
        this.mist({ x: ox + Math.cos(t) * 0.8 * S, y: y + 0.25, z: oz + Math.sin(t) * 0.8 * S, vx: Math.cos(t) * 1.2, vy: 0.3, vz: Math.sin(t) * 1.2, life: 5 + Math.random() * 2, s0: 0.7 * S, s1: 2.2 * S, drag: 1.2, alpha: 0.3 });
      }
    });
    this.later(2.4, () => this.stamp({ x, z, life: 16, r0: 2 * S, r1: 5 * S, foam: 0.05, rough: 0.8, kind: StampKind.Boil }));
    if (!this.near(x, z)) return;
    this.column(x, y, z, S, 1, b);
    // névoa: véu que sobe com a coluna (pega a luz do clarão no começo) e anel rasteiro que corre longe
    const vn = Math.max(3, Math.round(4 * S * b));
    for (let i = 0; i < vn; i++) {
      const a = (i / vn) * Math.PI * 2 + Math.random() * 0.8;
      const up = (2.2 + Math.random() * 1.6) * Math.sqrt(S);
      this.mist({ x: x + Math.cos(a) * 0.35 * S, y: y + 0.5 * S, z: z + Math.sin(a) * 0.35 * S, vx: Math.cos(a) * 0.5, vy: up, vz: Math.sin(a) * 0.5, life: 3.2 + S * 0.6, delay: 0.05 + Math.random() * 0.15, s0: 0.6 * S, s1: 2.2 * S, alpha: 0.42, warm: 1 });
    }
    const gn = Math.max(4, Math.round(7 * S * b));
    for (let i = 0; i < gn; i++) {
      const a = (i / gn) * Math.PI * 2 + Math.random() * 0.5;
      const out = (3 + Math.random() * 1.6) * Math.sqrt(S);
      this.mist({ x: x + Math.cos(a) * 0.5 * S, y: y + 0.2, z: z + Math.sin(a) * 0.5 * S, vx: Math.cos(a) * out, vy: 0.15, vz: Math.sin(a) * out, life: 5 + Math.random() * 2, delay: 0.25 + Math.random() * 0.2, s0: 0.5 * S, s1: 2.4 * S, drag: 1.1, alpha: 0.34 });
    }
  }

  /** Espuma em placas desencontradas em volta de (x, z): vários carimbos de tamanhos, atrasos e vidas diferentes. */
  private foamPatch(x: number, z: number, S: number, life: number): void {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.7 * S;
      this.stamp({
        x: x + Math.cos(a) * r,
        z: z + Math.sin(a) * r,
        vx: Math.cos(a) * 0.5,
        vz: Math.sin(a) * 0.5,
        delay: Math.random() * 0.5,
        life: life * (0.7 + Math.random() * 0.5),
        r0: (0.25 + Math.random() * 0.3) * S,
        r1: (0.8 + Math.random() * 0.9) * S,
        foam: 0.35 + Math.random() * 0.3,
        rough: 0.8,
        stretch: 1 + Math.random() * 0.6,
      });
    }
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
      this.foamPatch(x, z, S, 11);
      if (!this.near(x, z)) return;
      const b = this.budget;
      // coluna da explosão submersa: mais alta, branca e sem fogo, com véu de névoa
      this.column(x, y, z, S * 1.1, 1.1, b);
      const mn = Math.max(2, Math.round(4 * S * b));
      for (let i = 0; i < mn; i++) {
        const a = (i / mn) * Math.PI * 2 + Math.random() * 0.7;
        this.mist({ x: x + Math.cos(a) * 0.3 * S, y: y + 0.6, z: z + Math.sin(a) * 0.3 * S, vx: Math.cos(a) * 0.7, vy: 2.2, vz: Math.sin(a) * 0.7, life: 3.5 + S, delay: 0.1, s0: 0.6 * S, s1: 2 * S, alpha: 0.38 });
      }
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
    // a luz que atravessa a água some à noite (senão a coluna brilha no escuro)
    const glow = 1 - 0.65 * climateUniforms.uNight.value;
    (this.bits.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = glow;
    (this.lobes.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = glow;
    for (let i = this.timers.length - 1; i >= 0; i--)
      if (this.timers[i]!.at <= t) {
        const run = this.timers[i]!.run;
        this.timers.splice(i, 1);
        run();
      }
    this.updateTorpedoes(dt);
    if (dt <= 0) return;
    this.dropFoam = 0;
    this.dropMist = 0;
    this.stepPool(this.bits, dt);
    this.stepPool(this.lobes, dt);
  }

  private stepPool(pool: Pool, dt: number): void {
    // nada no ar: nem conta nem envio
    if (!pool.top) return;
    const G = WATER_FX.gravity;
    const { px, py, pz, vx, vy, vz, age, life, kind } = pool;
    let top = 0;
    let colors = false;
    for (let i = 0; i < pool.top; i++) {
      if (life[i]! < 0) continue;
      const k = kind[i]!;
      age[i]! += dt;
      let dead = age[i]! >= life[i]!;
      if (k === Kind.Bubble) {
        // sobe balançando; na superfície vira fervura
        px[i]! += Math.sin(age[i]! * 9 + i) * 0.05 * dt;
        py[i]! += vy[i]! * dt;
        const surf = this.field.height(px[i]!, pz[i]!);
        if (py[i]! >= surf - 0.02) {
          dead = true;
          if (this.dropFoam++ < WATER_FX.dropFoamPerFrame * 2) this.stamp({ x: px[i]!, z: pz[i]!, life: 2.2, r0: 0.08, r1: 0.25, foam: 0.35, rough: 0.4, kind: StampKind.Boil });
        }
      } else {
        // massa de água solta: o ar freia muito (sobe, para no alto e cai devagar); gota e jato, pouco
        const drag = k === Kind.Lobe ? 1.25 : k === Kind.Column ? 1.6 : 0.6;
        const dragY = k === Kind.Lobe ? 0.9 : 0;
        vx[i]! *= Math.exp(-dt * drag);
        vz[i]! *= Math.exp(-dt * drag);
        vy[i] = (vy[i]! - G * dt) * Math.exp(-dt * dragY);
        px[i]! += vx[i]! * dt;
        py[i]! += vy[i]! * dt;
        pz[i]! += vz[i]! * dt;
        // caiu de volta no mar: respingo de espuma (poucos por quadro); o lóbulo ainda solta névoa
        if (vy[i]! < 0 && py[i]! < WATER.level + 0.05) {
          dead = true;
          const big = k === Kind.Lobe;
          if (this.dropFoam++ < WATER_FX.dropFoamPerFrame)
            this.stamp({ x: px[i]!, z: pz[i]!, life: big ? 6 : 2.5, r0: big ? pool.size[i]! * 0.8 : 0.1, r1: big ? pool.size[i]! * 2.6 : 0.35, foam: big ? 0.4 : 0.45, rough: 0.6 });
          if (big && this.dropMist++ < WATER_FX.dropMistPerFrame)
            this.mist({ x: px[i]!, y: WATER.level + 0.2, z: pz[i]!, vx: vx[i]! * 0.4, vy: 0.25, vz: vz[i]! * 0.4, life: 2.5, s0: pool.size[i]!, s1: pool.size[i]! * 3, alpha: 0.26 });
        }
      }
      if (dead) {
        pool.kill(i);
        continue;
      }
      top = i + 1;
      const u = age[i]! / life[i]!;
      // cresce rápido e some encolhendo
      const grow = Math.min(1, u * 8) * (1 - Math.pow(u, 3));
      const sz = pool.size[i]! * grow;
      tmpP.set(px[i]!, py[i]!, pz[i]!);
      if (k === Kind.Lobe) {
        // massa que incha e se deforma (cada eixo no seu ritmo) e se estica um pouco no sentido do voo
        const sw = sz * (1 + 0.8 * Math.sqrt(u));
        const w1 = 1 + 0.22 * Math.sin(age[i]! * 5.3 + i * 1.7);
        const w2 = 1 + 0.18 * Math.sin(age[i]! * 4.1 + i * 2.3);
        tmpD.set(vx[i]!, vy[i]!, vz[i]!);
        const v = tmpD.length();
        if (v > 1e-3) tmpQ.setFromUnitVectors(UP, tmpD.multiplyScalar(1 / v));
        else tmpQ.identity();
        tmpS.set(sw * w1, sw * w2 * (1 + Math.min(0.6, v * 0.06)), sw * (2 - w1));
        // a luz quente do clarão some em ~0,4 s; depois, branco-azulado
        if (age[i]! < 0.5) {
          tmpC.copy(WATER_FX.lobeHot).lerp(WATER_FX.lobe, Math.min(1, age[i]! / 0.4));
          pool.mesh.setColorAt(i, tmpC);
          colors = true;
        }
      } else if (k === Kind.Spray || k === Kind.Column) {
        // alongado no sentido do voo (gota esticada; a coluna mais)
        tmpD.set(vx[i]!, vy[i]!, vz[i]!);
        const v = tmpD.length();
        if (v > 1e-3) tmpQ.setFromUnitVectors(UP, tmpD.multiplyScalar(1 / v));
        else tmpQ.identity();
        const st = 1 + Math.min(k === Kind.Column ? 3 : 1.5, v * (k === Kind.Column ? 0.3 : 0.12));
        tmpS.set(sz, sz * st, sz);
      } else {
        tmpQ.identity();
        tmpS.set(sz, sz, sz);
      }
      pool.mesh.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, tmpS));
    }
    pool.top = top;
    pool.mesh.count = top;
    if (top) pool.mesh.instanceMatrix.needsUpdate = true;
    if (colors && pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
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
    this.bits.dispose();
    this.lobes.dispose();
    this.torpedoes.length = 0;
    this.timers.length = 0;
  }

}
