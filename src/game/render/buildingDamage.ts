import * as THREE from "three";
import { ModelCollider, type ColliderHit } from "./vfx/modelCollider.ts";

/**
 * Deterioração dos prédios (15/12, `docs/DANO_EM_PREDIOS.md`). Só visual.
 *
 * - **Progressiva:** um estágio a cada 25% de vida perdida (`damageStage`): 1 marcas de fogo e lascas, 2 buracos,
 *   rachaduras e entulho, 3 rombo com ferragem exposta, telhado afundado e muito entulho. Reparado, o prédio volta a
 *   estágios menores (com folga, para não piscar no limite).
 * - **Direcional e localizada:** cada impacto visto (tiro, salva, bomba, míssil) guarda de que lado veio
 *   (`noteHit`); o dano novo de um estágio é assentado nesse lado, no ponto exato da parede ou do telhado (raio contra o
 *   modelo). Sem impacto conhecido (dano fora da vista), o lado é sorteado pela semente do prédio.
 * - **Determinística:** toda variação (tamanho, contorno, rachadura, pedaços) sai de uma semente do id do prédio, do
 *   estágio e do índice da peça: o mesmo prédio com os mesmos impactos sempre fica igual, e refazer o modelo (nível,
 *   era) refaz o mesmo dano.
 */

/**
 * Quantos prédios ainda podem montar um estágio de dano neste quadro (o `GameRuntime` renova a cada quadro): montar
 * lança raios contra o modelo, e um bombardeio que atinge muitos prédios de uma vez não pode travar a tela.
 */
export const damageBudget = { left: 1 };

/** Estágio de dano pela fração de vida: 0 inteiro, 1 até 75%, 2 até 50%, 3 até 25%. `prev` dá a folga do reparo. */
export function damageStage(frac: number, prev = 0): number {
  const raw = Math.max(0, Math.min(3, Math.floor((1 - frac) * 4 + 1e-6)));
  if (raw >= prev) return raw;
  // reparo: só desce de estágio com 3% de folga acima do limite
  const hold = Math.max(
    0,
    Math.min(3, Math.floor((1 - frac + 0.03) * 4 + 1e-6)),
  );
  return Math.max(raw, Math.min(prev, hold));
}

/** Semente estável (inteiro de 32 bits) a partir de números. */
export function seedOf(...n: number[]): number {
  let h = 0x811c9dc5;
  for (const v of n) {
    h ^= Math.floor(v) >>> 0;
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= h >>> 13;
  }
  return h >>> 0;
}

/** Sequência pseudoaleatória determinística (mulberry32). */
export function rngOf(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Impacto: ângulo no plano (de onde veio, a partir do centro) e se caiu de cima (bomba, míssil no telhado). */
export interface Impact {
  ang: number;
  roof: boolean;
}

/** O que o dano precisa do prédio. */
export interface DamageHost {
  readonly id: number;
  /** Grupo do prédio (o dano é filho dele) e as malhas em que o dano se assenta. */
  readonly group: THREE.Object3D;
  readonly targets: THREE.Object3D;
  /** Lado do terreno (mundo) e altura do telhado. */
  readonly footprint: number;
  readonly roofHeight: number;
  /** Colisor do modelo (16/12): raios ~46× mais baratos que o `Raycaster`. Sem ele, o dano monta um das `targets`. */
  collider?(): ModelCollider;
}

export const C = {
  soot: [0.035, 0.032, 0.03],
  sootEdge: [0.11, 0.1, 0.09],
  void: [0.035, 0.035, 0.04],
  concrete: [0.45, 0.43, 0.4],
  concreteDark: [0.32, 0.3, 0.28],
  brick: [0.42, 0.28, 0.22],
  rust: [0.42, 0.22, 0.12],
  dust: [0.4, 0.37, 0.31],
  exposed: [0.62, 0.6, 0.56],
  exposedEdge: [0.5, 0.48, 0.45],
  crack: [0.06, 0.055, 0.05],
} as const;

export type Rgb = readonly [number, number, number];

let material: THREE.MeshStandardMaterial | null = null;
export function damageMaterial(): THREE.MeshStandardMaterial {
  material ??= new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.95,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return material;
}

/**
 * Guardião do shader do dano (19/12): malha invisível com o mesmo material e os mesmos atributos (posição, cor, normal)
 * e a mesma sombra das peças de dano. Fica na cena: o pré-aquecimento compila o programa antes do primeiro prédio
 * atingido e ele não é apagado quando o último prédio danificado some.
 */
export function damageKeeper(): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, damageMaterial());
  mesh.name = 'dano-guardiao';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.visible = false;
  mesh.frustumCulled = false;
  return mesh;
}

/** Acumula triângulos com cor chapada (coordenadas do grupo do prédio). */
export class Mesher {
  readonly pos: number[] = [];
  readonly col: number[] = [];
  tri(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    rgb: Rgb,
    shade = 1,
  ): void {
    for (const v of [a, b, c]) {
      this.pos.push(v.x, v.y, v.z);
      this.col.push(rgb[0] * shade, rgb[1] * shade, rgb[2] * shade);
    }
  }
  get triangles(): number {
    return this.pos.length / 9;
  }
  build(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

/** Base local de uma superfície: normal `n`, tangentes `t` e `b`. */
export function basis(n: THREE.Vector3): {
  t: THREE.Vector3;
  b: THREE.Vector3;
} {
  const ref =
    Math.abs(n.y) > 0.9
      ? new THREE.Vector3(1, 0, 0)
      : new THREE.Vector3(0, 1, 0);
  const t = new THREE.Vector3().crossVectors(ref, n).normalize();
  const b = new THREE.Vector3().crossVectors(n, t).normalize();
  return { t, b };
}

export const jitter = (rgb: Rgb, r: () => number, k = 0.12): Rgb => {
  const f = 1 + (r() - 0.5) * 2 * k;
  return [rgb[0] * f, rgb[1] * f, rgb[2] * f];
};

/** Mancha de fuligem de contorno irregular, deitada na superfície. */
export function scorch(
  m: Mesher,
  p: THREE.Vector3,
  n: THREE.Vector3,
  rad: number,
  r: () => number,
  cols: { edge: Rgb; mid: Rgb } = { edge: C.sootEdge, mid: C.soot },
): void {
  const { t, b } = basis(n);
  const k = 7 + Math.floor(r() * 4);
  const c = p.clone().addScaledVector(n, 0.012);
  const ring: THREE.Vector3[] = [];
  const rot = r() * Math.PI * 2;
  for (let i = 0; i < k; i++) {
    const a = rot + (i / k) * Math.PI * 2;
    const rr = rad * (0.55 + r() * 0.5);
    ring.push(
      c
        .clone()
        .addScaledVector(t, Math.cos(a) * rr)
        .addScaledVector(b, Math.sin(a) * rr * (0.75 + r() * 0.35)),
    );
  }
  const edge = jitter(cols.edge, r);
  const mid = jitter(cols.mid, r);
  // borda mais clara e miolo escuro: dois anéis
  const inner = ring.map((v) =>
    c.clone().lerp(v, 0.55).addScaledVector(n, 0.003),
  );
  for (let i = 0; i < k; i++) {
    const j = (i + 1) % k;
    m.tri(ring[i]!, ring[j]!, inner[j]!, edge);
    m.tri(ring[i]!, inner[j]!, inner[i]!, edge);
    m.tri(c.clone().addScaledVector(n, 0.004), inner[i]!, inner[j]!, mid);
  }
}

/** Caixa pequena girada (lasca de concreto, pedaço de entulho, vergalhão). */
export function chunk(
  m: Mesher,
  center: THREE.Vector3,
  sx: number,
  sy: number,
  sz: number,
  rgb: Rgb,
  rot: THREE.Euler,
): void {
  const q = new THREE.Quaternion().setFromEuler(rot);
  const v = (x: number, y: number, z: number) =>
    new THREE.Vector3(x * sx, y * sy, z * sz).applyQuaternion(q).add(center);
  const P = [
    v(-0.5, -0.5, -0.5),
    v(0.5, -0.5, -0.5),
    v(0.5, 0.5, -0.5),
    v(-0.5, 0.5, -0.5),
    v(-0.5, -0.5, 0.5),
    v(0.5, -0.5, 0.5),
    v(0.5, 0.5, 0.5),
    v(-0.5, 0.5, 0.5),
  ];
  const F: [number, number, number, number, number][] = [
    [4, 5, 6, 7, 1],
    [1, 0, 3, 2, 0.8],
    [0, 4, 7, 3, 0.88],
    [5, 1, 2, 6, 0.92],
    [3, 7, 6, 2, 1.12],
    [0, 1, 5, 4, 0.7],
  ];
  for (const [a, b2, c2, d, s] of F) {
    m.tri(P[a]!, P[b2]!, P[c2]!, rgb, s);
    m.tri(P[a]!, P[c2]!, P[d]!, rgb, s);
  }
}

/** Buraco: fundo escuro de contorno quebrado e lascas em volta da borda; com `rebar`, ferragem torta saindo. */
function hole(
  m: Mesher,
  p: THREE.Vector3,
  n: THREE.Vector3,
  rad: number,
  r: () => number,
  rebar = 0,
): void {
  const { t, b } = basis(n);
  const k = 8 + Math.floor(r() * 4);
  const c = p.clone().addScaledVector(n, 0.02);
  const ring: THREE.Vector3[] = [];
  const rot = r() * Math.PI * 2;
  for (let i = 0; i < k; i++) {
    const a = rot + (i / k) * Math.PI * 2;
    // contorno dentado: pontas alternadas
    const rr = rad * (i % 2 ? 0.62 + r() * 0.2 : 0.85 + r() * 0.3);
    ring.push(
      c
        .clone()
        .addScaledVector(t, Math.cos(a) * rr)
        .addScaledVector(b, Math.sin(a) * rr),
    );
  }
  const dark = jitter(C.void, r, 0.2);
  const deep = c.clone().addScaledVector(n, 0.002);
  for (let i = 0; i < k; i++) m.tri(deep, ring[i]!, ring[(i + 1) % k]!, dark);
  // lascas na borda (concreto quebrado, um pouco para fora da parede)
  const pieces = 3 + Math.floor(r() * 4);
  for (let i = 0; i < pieces; i++) {
    const a = rot + r() * Math.PI * 2;
    const rr = rad * (0.85 + r() * 0.25);
    const at = c
      .clone()
      .addScaledVector(t, Math.cos(a) * rr)
      .addScaledVector(b, Math.sin(a) * rr)
      .addScaledVector(n, 0.02 + r() * 0.04);
    const s = rad * (0.14 + r() * 0.18);
    chunk(
      m,
      at,
      s,
      s * 0.8,
      s * 0.6,
      jitter(r() < 0.3 ? C.concreteDark : C.concrete, r),
      new THREE.Euler(r() * 3, r() * 3, r() * 3),
    );
  }
  // ferragem exposta: vergalhões que saem do rombo e entortam
  for (let i = 0; i < rebar; i++) {
    const a = r() * Math.PI * 2;
    const base = c
      .clone()
      .addScaledVector(t, Math.cos(a) * rad * 0.6)
      .addScaledVector(b, Math.sin(a) * rad * 0.6);
    const len = rad * (0.5 + r() * 0.5);
    const dir = n
      .clone()
      .multiplyScalar(0.7)
      .addScaledVector(t, (r() - 0.5) * 0.8)
      .addScaledVector(b, (r() - 0.5) * 0.8)
      .normalize();
    const mid = base.clone().addScaledVector(dir, len * 0.5);
    const look = new THREE.Matrix4().lookAt(
      base,
      mid,
      Math.abs(dir.y) > 0.9
        ? new THREE.Vector3(1, 0, 0)
        : new THREE.Vector3(0, 1, 0),
    );
    chunk(
      m,
      base.clone().lerp(mid, 0.5),
      0.022,
      0.022,
      len * 0.5,
      C.rust,
      new THREE.Euler().setFromRotationMatrix(look),
    );
    const bend = dir
      .clone()
      .addScaledVector(new THREE.Vector3(r() - 0.5, -0.6, r() - 0.5), 0.9)
      .normalize();
    const tip = mid.clone().addScaledVector(bend, len * 0.45);
    const look2 = new THREE.Matrix4().lookAt(
      mid,
      tip,
      Math.abs(bend.y) > 0.9
        ? new THREE.Vector3(1, 0, 0)
        : new THREE.Vector3(0, 1, 0),
    );
    chunk(
      m,
      mid.clone().lerp(tip, 0.5),
      0.02,
      0.02,
      len * 0.45,
      C.rust,
      new THREE.Euler().setFromRotationMatrix(look2),
    );
  }
}

/** Rachadura em zigue-zague partindo de `p`, com um galho às vezes. */
function crack(
  m: Mesher,
  p: THREE.Vector3,
  n: THREE.Vector3,
  len: number,
  r: () => number,
  depth = 0,
): void {
  const { t, b } = basis(n);
  let a = r() * Math.PI * 2;
  let at = p.clone().addScaledVector(n, 0.016);
  const segs = 4 + Math.floor(r() * 3);
  const w = 0.03 * (depth ? 0.7 : 1);
  for (let i = 0; i < segs; i++) {
    a += (r() - 0.5) * 1.3;
    const step = (len / segs) * (0.7 + r() * 0.6);
    const d = t
      .clone()
      .multiplyScalar(Math.cos(a))
      .addScaledVector(b, Math.sin(a));
    const next = at.clone().addScaledVector(d, step);
    const side = new THREE.Vector3()
      .crossVectors(n, d)
      .normalize()
      .multiplyScalar(w * (1 - i / segs) + 0.008);
    m.tri(
      at.clone().add(side),
      at.clone().sub(side),
      next.clone().sub(side),
      C.crack,
    );
    m.tri(
      at.clone().add(side),
      next.clone().sub(side),
      next.clone().add(side),
      C.crack,
    );
    if (!depth && i === 1 && r() < 0.6) crack(m, next, n, len * 0.5, r, 1);
    at = next;
  }
}

/** Entulho no chão: pedaços de concreto e tijolo e uma mancha de poeira. */
export function rubble(
  m: Mesher,
  p: THREE.Vector3,
  spread: number,
  count: number,
  r: () => number,
): void {
  const g = new THREE.Vector3(p.x, 0.03, p.z);
  // poeira (mancha clara de contorno irregular)
  const k = 8;
  const ring: THREE.Vector3[] = [];
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2;
    const rr = spread * (0.8 + r() * 0.5);
    ring.push(
      new THREE.Vector3(g.x + Math.cos(a) * rr, 0.03, g.z + Math.sin(a) * rr),
    );
  }
  const dust = jitter(C.dust, r);
  for (let i = 0; i < k; i++) m.tri(g, ring[(i + 1) % k]!, ring[i]!, dust);
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * spread;
    const s = 0.06 + r() * 0.16 * Math.min(1.6, spread);
    const at = new THREE.Vector3(
      g.x + Math.cos(a) * d,
      0.03 + s * 0.35,
      g.z + Math.sin(a) * d,
    );
    const rgb = jitter(
      r() < 0.25 ? C.brick : r() < 0.5 ? C.concreteDark : C.concrete,
      r,
    );
    chunk(
      m,
      at,
      s * (1 + r()),
      s * (0.5 + r() * 0.6),
      s * (0.8 + r()),
      rgb,
      new THREE.Euler(r() * 0.8, r() * 6.3, r() * 0.8),
    );
  }
}

/** Ponto da superfície do prédio (coordenadas do grupo), a normal e a claridade da parede ali. */
interface Surface {
  p: THREE.Vector3;
  n: THREE.Vector3;
  lum: number;
}

/** Ponto em que um estágio novo quebrou a parede (mundo): de onde caem os pedaços. */
export interface Break {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  stage: number;
}

/**
 * Dano de um prédio: uma malha por estágio, montada na primeira vez em que o prédio chega nele e refeita igual quando
 * o modelo muda (`refresh`).
 */
const DOWN = new THREE.Vector3(0, -1, 0);

export class BuildingDamage {
  private breaks: Break[] = [];
  private readonly meshes: (THREE.Mesh | null)[] = [null, null, null, null];
  /** Impactos usados por estágio (guardados para refazer o mesmo dano). */
  private readonly used: (Impact[] | null)[] = [null, null, null, null];
  /** Impactos recentes ainda não usados (o mais novo no fim). */
  private readonly pending: Impact[] = [];
  private last: Impact | null = null;
  private stage = 0;
  private own: ModelCollider | null = null;
  private readonly hit: ColliderHit = { t: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), lum: 0.5 };
  private readonly rayDir = new THREE.Vector3();

  /** Colisor do modelo (o do prédio, ou um próprio feito das `targets`). */
  private col(): ModelCollider {
    if (this.host.collider) return this.host.collider();
    return (this.own ??= ModelCollider.from(this.host.targets));
  }

  /** Raio contra o modelo (origem e direção no mundo). */
  private cast(o: THREE.Vector3, d: THREE.Vector3, far: number): ColliderHit | null {
    this.rayDir.copy(d).normalize();
    return this.col().raycast(o, this.rayDir, far, this.hit);
  }

  constructor(private readonly host: DamageHost) {}

  /** Pontos quebrados desde a última leitura (o `GameRuntime` solta pedaços deles). */
  takeBreaks(): Break[] | null {
    if (!this.breaks.length) return null;
    const b = this.breaks;
    this.breaks = [];
    return b;
  }

  /** De que lado veio o último impacto (para onde o prédio tomba ao cair), ou null. */
  get lastAngle(): number | null {
    return this.last?.ang ?? null;
  }

  /** Entrega as malhas do dano (o desabamento as leva junto) e esquece-as aqui. */
  detachMeshes(): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (let k = 1; k <= 3; k++) {
      const m = this.meshes[k];
      if (m) out.push(m);
      this.meshes[k] = null;
    }
    return out;
  }

  get current(): number {
    return this.stage;
  }

  /** Triângulos do dano desenhado (para o orçamento). */
  get triangles(): number {
    let n = 0;
    for (const m of this.meshes)
      if (m) n += (m.geometry.getAttribute("position")?.count ?? 0) / 3;
    return n;
  }

  /** Impacto vindo do ponto (x, z) do mundo; `roof` quando caiu de cima. */
  noteHit(x: number, z: number, roof = false): void {
    const p = this.host.group.position;
    const dx = x - p.x;
    const dz = z - p.z;
    const near = Math.hypot(dx, dz) < this.host.footprint * 0.2;
    const ang = near
      ? rngOf(seedOf(this.host.id, 77, this.pending.length))() * Math.PI * 2
      : Math.atan2(dz, dx);
    const imp = { ang, roof: roof || near };
    this.pending.push(imp);
    if (this.pending.length > 6) this.pending.shift();
    this.last = imp;
  }

  /** Muda para o estágio `s` (monta os que faltam, tira os acima). */
  setStage(s: number): void {
    if (s === this.stage) return;
    for (let k = this.stage + 1; k <= s; k++) {
      if (!this.used[k]) {
        const fresh = this.pending.splice(0, this.pending.length);
        this.used[k] = fresh.length
          ? fresh.slice(-3)
          : this.last
            ? [this.last]
            : [];
      }
      this.buildStage(k, true);
    }
    for (let k = s + 1; k <= 3; k++) {
      this.clearStage(k);
      // reparado: o dano desse estágio fica esquecido (um novo ataque o refaz pelo lado novo)
      this.used[k] = null;
    }
    this.stage = s;
  }

  /** Refaz o dano já existente (modelo trocado por nível, era ou especialização). */
  refresh(): void {
    this.own = null;
    for (let k = 1; k <= this.stage; k++) this.buildStage(k);
  }

  dispose(): void {
    for (let k = 1; k <= 3; k++) this.clearStage(k);
  }

  private clearStage(k: number): void {
    const m = this.meshes[k];
    if (!m) return;
    m.removeFromParent();
    m.geometry.dispose();
    this.meshes[k] = null;
  }

  /** Ponto da parede (ou do telhado) do lado `ang`, na altura `h` (fração), deslocado `off` (−1..1) para o lado. */
  private surface(
    ang: number,
    h: number,
    off: number,
    roof: boolean,
  ): Surface | null {
    const g = this.host.group;
    g.updateMatrixWorld(true);
    const half = this.host.footprint / 2;
    const c = g.position;
    const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    let hit: ColliderHit | null;
    let dir0: THREE.Vector3;
    if (roof) {
      const at = c
        .clone()
        .addScaledVector(dir, half * 0.35)
        .addScaledVector(side, off * half * 0.4);
      dir0 = DOWN;
      hit = this.cast(at.setY(this.host.roofHeight + 4), DOWN, this.host.roofHeight + 6);
    } else {
      const y = 0.25 + h * Math.max(0.3, this.host.roofHeight - 0.4);
      const from = c
        .clone()
        .addScaledVector(dir, half * 1.6)
        .addScaledVector(side, off * half * 0.55)
        .setY(y);
      dir0 = dir.clone().negate();
      hit = this.cast(from, dir0, half * 3);
    }
    if (!hit) return null;
    const n = hit.normal.clone().normalize();
    // face virada para dentro (malha de dois lados): vira para fora, contra o raio
    if (n.dot(dir0) > 0) n.negate();
    // parede: só em face de pé (num telhado curvo, a mancha plana sairia para fora como uma lâmina)
    if (!roof && Math.abs(n.y) > 0.35) return null;
    // claridade da parede no ponto (cor por vértice da face atingida)
    const lum = hit.lum;
    return {
      lum,
      p: g.worldToLocal(hit.point.clone()),
      n: n
        .transformDirection(new THREE.Matrix4().copy(g.matrixWorld).invert())
        .normalize(),
    };
  }

  /**
   * Maior raio (até `rad`) em que a marca cabe na superfície: sondas em volta do ponto precisam achar a parede logo
   * atrás. Assim a mancha plana não passa da borda de uma parede curva ou estreita.
   */
  private fit(at: Surface, rad: number): number {
    const g = this.host.group;
    const { t, b } = basis(at.n);
    // direção de volta à parede, no mundo (`at.n` está no espaço do prédio)
    const backW = at.n.clone().negate().transformDirection(g.matrixWorld);
    for (const f of [1, 0.55, 0.3]) {
      const rr = rad * f;
      let ok = true;
      for (let i = 0; i < 4 && ok; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const o = at.p
          .clone()
          .addScaledVector(t, Math.cos(a) * rr)
          .addScaledVector(b, Math.sin(a) * rr)
          .addScaledVector(at.n, 0.25);
        ok = this.cast(g.localToWorld(o), backW, 0.45) !== null;
      }
      if (ok) return rr;
    }
    return rad * 0.15;
  }

  private buildStage(k: number, fresh = false): void {
    this.clearStage(k);
    const host = this.host;
    const s = Math.min(1.7, Math.max(0.65, host.footprint / 4));
    const r = rngOf(seedOf(host.id, k * 131));
    const imps = this.used[k] ?? [];
    // sem impacto conhecido, o lado vem da semente do prédio
    const list: Impact[] = imps.length
      ? imps
      : [{ ang: r() * Math.PI * 2, roof: false }];
    const m = new Mesher();
    const half = host.footprint / 2;
    list.forEach((imp, i) => {
      const ri = rngOf(seedOf(host.id, k, i, Math.round(imp.ang * 100)));
      const at = this.surface(
        imp.ang,
        0.25 + ri() * 0.5,
        (ri() - 0.5) * 1.6,
        imp.roof,
      );
      const base = new THREE.Vector3(
        Math.cos(imp.ang),
        0,
        Math.sin(imp.ang),
      ).multiplyScalar(half * 0.9 + ri() * 0.3);
      if (at && fresh) {
        const w = host.group.localToWorld(at.p.clone());
        this.breaks.push({
          x: w.x,
          y: w.y,
          z: w.z,
          nx: at.n.x,
          ny: at.n.y,
          nz: at.n.z,
          stage: k,
        });
      }
      // parede escura: a marca que se vê é o concreto claro exposto, não a fuligem
      const mark =
        at && at.lum < 0.22
          ? { edge: C.exposedEdge, mid: C.exposed }
          : undefined;
      if (k === 1) {
        if (at) {
          scorch(
            m,
            at.p,
            at.n,
            this.fit(at, (0.32 + ri() * 0.28) * s),
            ri,
            mark,
          );
          hole(m, at.p, at.n, this.fit(at, (0.1 + ri() * 0.08) * s), ri);
        }
        for (let j = 0; j < 2; j++) {
          const extra = this.surface(
            imp.ang + (ri() - 0.5) * 0.9,
            ri(),
            (ri() - 0.5) * 1.8,
            false,
          );
          if (extra)
            scorch(
              m,
              extra.p,
              extra.n,
              this.fit(extra, (0.18 + ri() * 0.2) * s),
              ri,
            );
        }
        if (!imp.roof) rubble(m, base, 0.35 * s, 3, ri);
      } else if (k === 2) {
        if (at) {
          scorch(m, at.p, at.n, this.fit(at, (0.6 + ri() * 0.3) * s), ri, mark);
          hole(m, at.p, at.n, this.fit(at, (0.25 + ri() * 0.15) * s), ri);
          for (let j = 0; j < 2; j++)
            crack(m, at.p, at.n, (0.5 + ri() * 0.4) * s, ri);
        }
        const second = this.surface(
          imp.ang + (ri() - 0.5) * 0.7,
          0.2 + ri() * 0.6,
          (ri() - 0.5) * 1.6,
          false,
        );
        if (second) {
          hole(
            m,
            second.p,
            second.n,
            this.fit(second, (0.14 + ri() * 0.1) * s),
            ri,
          );
          crack(m, second.p, second.n, 0.4 * s, ri);
        }
        rubble(m, base, 0.55 * s, 6, ri);
      } else {
        if (at) {
          scorch(
            m,
            at.p,
            at.n,
            this.fit(at, (0.85 + ri() * 0.35) * s),
            ri,
            mark,
          );
          hole(
            m,
            at.p,
            at.n,
            this.fit(at, (0.5 + ri() * 0.25) * s),
            ri,
            4 + Math.floor(ri() * 3),
          );
          for (let j = 0; j < 3; j++)
            crack(m, at.p, at.n, (0.7 + ri() * 0.5) * s, ri);
        }
        // telhado afundado do mesmo lado, com entulho em cima
        const roof = this.surface(imp.ang, 0.5, (ri() - 0.5) * 1.2, true);
        if (roof && roof.n.y > 0.5) {
          hole(
            m,
            roof.p,
            roof.n,
            this.fit(roof, (0.45 + ri() * 0.2) * s),
            ri,
            2,
          );
          for (let j = 0; j < 4; j++) {
            const a = ri() * Math.PI * 2;
            const d = (0.4 + ri() * 0.4) * s;
            const sz = (0.08 + ri() * 0.1) * s;
            chunk(
              m,
              roof.p
                .clone()
                .add(
                  new THREE.Vector3(Math.cos(a) * d, sz * 0.3, Math.sin(a) * d),
                ),
              sz * 1.4,
              sz * 0.6,
              sz,
              jitter(C.concrete, ri),
              new THREE.Euler(ri() * 0.6, ri() * 6, ri() * 0.6),
            );
          }
        }
        rubble(m, base, 0.85 * s, 10, ri);
      }
    });
    if (k === 3) {
      // o resto do prédio também enegrece: fuligem nos outros lados
      for (let j = 0; j < 3; j++) {
        const at = this.surface(
          r() * Math.PI * 2,
          0.4 + r() * 0.4,
          (r() - 0.5) * 1.6,
          false,
        );
        if (at) scorch(m, at.p, at.n, this.fit(at, (0.4 + r() * 0.35) * s), r);
      }
    }
    const geo = m.build();
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, damageMaterial());
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.name = `dano${k}`;
    host.group.add(mesh);
    this.meshes[k] = mesh;
  }
}
