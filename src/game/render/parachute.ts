import * as THREE from 'three';
import { factionColor, factionColorId } from '../factions.ts';

/**
 * Paraquedas (22/12, Air Update; `docs/AIR_UPDATE.md`), só visual. Cúpula redonda militar: 14 gomos que estufam entre as
 * costuras, borda recortada, respiro no topo, tecido verde-acinzentado e fosco; a cor da nação só na coroa (o que se vê de
 * cima, na câmera do jogo). A descida é uma sequência: o tecido sai em charuto, infla com um tranco, o conjunto balança
 * como pêndulo que vai perdendo força e, no chão, a lona cai para o lado do vento, murcha e assenta.
 */
const GORES = 14;
/** Perfil da cúpula (raio, altura) do respiro à borda, em raios da cúpula. */
const PROFILE: [number, number][] = [
  [0.09, 0.66],
  [0.3, 0.635],
  [0.56, 0.54],
  [0.79, 0.38],
  [0.94, 0.18],
  [1, 0],
  [0.965, -0.1],
];

/** Tempos da abertura (s): charuto, inflar; e da lona no chão: cair de lado, sumir. */
export const CHUTE = { stream: 0.28, inflate: 0.75, fall: 1.5, gone: 3.2 } as const;

const geos = new Map<string, THREE.BufferGeometry>();

function canopyGeometry(owner: number): THREE.BufferGeometry {
  const key = `c-${factionColorId(owner)}`;
  let g = geos.get(key);
  if (g) return g;
  const cloth = new THREE.Color('#5f6650');
  const crown = new THREE.Color(factionColor(owner)).lerp(cloth, 0.38);
  const pos: number[] = [];
  const col: number[] = [];
  const at = (ring: number, k: number): THREE.Vector3 => {
    const [r, y] = PROFILE[ring]!;
    const mid = k % 2 === 1;
    const a = (k / (GORES * 2)) * Math.PI * 2;
    // entre as costuras o tecido estufa; na borda, sobe em arco
    const bulge = mid ? 1 + 0.055 * Math.min(1, r * 1.3) : 1;
    const lift = mid ? (ring === PROFILE.length - 1 ? 0.07 : 0.018) : 0;
    return new THREE.Vector3(Math.cos(a) * r * bulge, y + lift, Math.sin(a) * r * bulge);
  };
  const c = new THREE.Color();
  for (let i = 0; i + 1 < PROFILE.length; i++)
    for (let k = 0; k < GORES * 2; k++) {
      const quad = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)] as const;
      const gore = Math.floor(k / 2);
      // cada gomo com um tom; a fita da borda e a costura do meio um pouco mais escuras
      const tone = (0.95 + 0.1 * (Math.abs(Math.sin(gore * 12.9898) * 43758.5453) % 1)) * (i === PROFILE.length - 2 ? 0.82 : 1) * (k % 2 ? 0.965 : 1);
      c.copy(i < 2 ? crown : cloth).multiplyScalar(tone);
      for (const p of [quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]]) {
        pos.push(p.x, p.y, p.z);
        col.push(c.r, c.g, c.b);
      }
    }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  geos.set(key, g);
  return g;
}

let clothMat: THREE.MeshStandardMaterial | null = null;
let lineMat: THREE.LineBasicMaterial | null = null;
let gearMat: THREE.MeshStandardMaterial | null = null;
const cloth = () => (clothMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, envMapIntensity: 0.5, side: THREE.DoubleSide, flatShading: true, emissive: '#1c1e17', emissiveIntensity: 0.6 }));
const cords = () => (lineMat ??= new THREE.LineBasicMaterial({ color: '#23251f', transparent: true, opacity: 0.75 }));
const gear = () => (gearMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.05, envMapIntensity: 0.5, flatShading: true }));

/** Uma cúpula com as linhas até o ponto de engate (a origem do grupo). */
class Canopy {
  readonly group = new THREE.Group();
  private readonly dome: THREE.Mesh;
  private readonly lines: THREE.LineSegments;
  private readonly buf: Float32Array;

  constructor(
    owner: number,
    readonly r: number,
    /** comprimento das linhas (do engate à borda) e a separação dos tirantes no engate */
    readonly len: number,
    private readonly riser: number,
  ) {
    this.dome = new THREE.Mesh(canopyGeometry(owner), cloth());
    this.dome.castShadow = true;
    this.buf = new Float32Array(GORES * 6 + 12);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.buf, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(g, cords());
    this.lines.frustumCulled = false;
    this.group.add(this.dome, this.lines);
  }

  /** `open` 0 = charuto, 1 = cheia (passa um pouco de 1 no tranco); `breath` = respiração do tecido. */
  pose(open: number, breath: number): void {
    const w = this.r * (0.1 + 0.9 * open) * (1 + breath);
    const h = this.r * (1.9 - 0.95 * Math.min(1, open)) * (1 - breath * 1.4);
    // fechada, a borda fica mais perto; cheia, as linhas esticam
    const y = this.len * (0.86 + 0.14 * Math.min(1, open));
    this.dome.scale.set(w, h, w);
    this.dome.position.y = y;
    const b = this.buf;
    let o = 0;
    const put = (x: number, yy: number, z: number) => {
      b[o++] = x;
      b[o++] = yy;
      b[o++] = z;
    };
    const ry = this.riser * 1.4;
    for (let i = 0; i < GORES; i++) {
      const a = (i / GORES) * Math.PI * 2;
      const c = Math.cos(a);
      put(c * w * 0.965, y - 0.1 * h, Math.sin(a) * w * 0.965);
      put(0, ry, Math.sin(a) >= 0 ? this.riser : -this.riser);
    }
    // os dois tirantes, do engate até os ombros
    for (const s of [1, -1]) {
      put(0, ry, s * this.riser);
      put(0, 0, s * this.riser * 0.5);
    }
    this.lines.geometry.attributes.position!.needsUpdate = true;
  }

  /**
   * Lona no chão: `k` 0 a 1 = cai para o lado, murcha e assenta. Parte da inclinação que a cúpula tinha no ar (`lean`
   * para o lado `side`) e vira para o vento enquanto cai; cada lona assenta com o seu amarrotado (`seed`).
   */
  settle(k: number, drop: number, lean: number, side: number, wind: number, seed: number): void {
    const t = k * k * (3 - 2 * k);
    this.lines.visible = k < 0.22;
    const flat = 1 - 0.94 * smooth(0.25, 1, k);
    const th = lean + (Math.PI / 2 - lean) * t;
    this.group.rotation.set(0, -(side + Math.atan2(Math.sin(wind - side), Math.cos(wind - side)) * 0.7 * t), 0);
    this.dome.position.set(this.len * Math.sin(th) * (1 - 0.06 * t), Math.max(-drop + 0.05, this.len * Math.cos(th) - (drop + 0.05) * t), 0);
    this.dome.rotation.set(0, 0, -(lean * (1 - t) + 1.3 * Math.sin(Math.min(1, t * 1.25) * Math.PI) * (1 - 0.3 * t)));
    const odd = 0.26 * Math.sin(seed * 5.3) * t;
    this.dome.scale.set(this.r * (1 - 0.22 * t + odd), this.r * 0.95 * flat, this.r * (1 - 0.32 * t - odd));
  }

  dispose(): void {
    this.lines.geometry.dispose();
  }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Abertura da cúpula no tempo desde o salto: charuto, enchimento e um tranco pequeno que assenta. */
export function inflation(age: number): number {
  if (age <= CHUTE.stream) return 0.04 * (age / CHUTE.stream);
  const u = (age - CHUTE.stream) / CHUTE.inflate;
  const fill = smooth(0, 1, u);
  return 0.04 + 0.96 * fill + (u > 0.8 ? 0.09 * Math.exp(-(u - 0.8) * 4) * Math.sin((u - 0.8) * 9) : 0);
}

/** Balanço de um pêndulo (rad) `age` s depois do salto: grande na abertura, some aos poucos e nunca fica parado de vez. */
export function sway(age: number, seed: number, out: { x: number; z: number }): { x: number; z: number } {
  const amp = smooth(CHUTE.stream, CHUTE.stream + 0.5, age) * (0.045 + 0.2 * Math.exp(-age * 0.75));
  out.x = amp * Math.sin(age * 2.3 + seed);
  out.z = amp * 0.8 * Math.sin(age * 2.05 + seed * 1.7 + 0.9);
  return out;
}

/** Onde cada paraquedista está preso (referencial do grupo desenhado) e o deslocamento dele em voo. */
export interface Jumper {
  /** ombros no modelo parado */
  x: number;
  y: number;
  z: number;
  seed: number;
}

const tmp = new THREE.Vector3();
const e = new THREE.Euler();
const q = new THREE.Quaternion();
/** Lado para onde o vento leva as lonas no chão (rad). */
const WIND = 0.7;
/** Inclinação das cúpulas para fora: perto do chão os homens se juntam e elas se empurram. */
const CROWD = 0.52;
const CLUSTER = 0.5;
const sw = { x: 0, z: 0 };

/**
 * Descida da esquadra: uma cúpula por soldado. Cada um salta num instante, abre espaço dos outros no ar, balança preso à
 * própria cúpula e chega ao chão junto com a tropa. `matrixOf(i)` leva o soldado `i` da pose no chão para a do ar.
 */
export class SquadChutes {
  readonly group = new THREE.Group();
  private readonly tops: Canopy[] = [];
  private readonly mats: THREE.Matrix4[] = [];
  private landed = -1;

  constructor(
    owner: number,
    private readonly men: Jumper[],
    /** segundos já caídos (quem passa a ver a descida no meio encontra a cúpula aberta) */
    private age = 0,
  ) {
    for (let i = 0; i < men.length; i++) {
      const c = new Canopy(owner, 0.66, 1.35, 0.055);
      c.pose(0, 0);
      this.tops.push(c);
      this.group.add(c.group);
      this.mats.push(new THREE.Matrix4());
    }
  }

  /** `air` = fração da descida que falta (1 no salto, 0 no chão). */
  fall(air: number, dt: number): void {
    this.age += dt;
    const n = this.men.length;
    this.men.forEach((m, i) => {
      const age = this.age - i * 0.16;
      const top = this.tops[i]!;
      top.pose(inflation(age), 0.018 * Math.sin(age * 5.2 + m.seed));
      // em voo os saltadores se espalham (as cúpulas não se cruzam) e em alturas diferentes; perto do chão, convergem
      const apart = smooth(0.02, 0.55, air) * smooth(0, 0.9, this.age);
      const a = (i / n) * Math.PI * 2 + 0.5;
      const ox = Math.cos(a) * 0.85 * apart;
      const oz = Math.sin(a) * 0.85 * apart;
      const oy = ((i * 0.618) % 1) * 1.3 * apart;
      sway(age, m.seed, sw);
      const fade = smooth(0, 0.12, air);
      e.set(sw.x * fade, 0, sw.z * fade);
      // gira em torno do topo da cúpula: quem balança é o soldado
      const L = top.len + top.r * 0.5;
      const mat = this.mats[i]!.makeRotationFromEuler(e);
      tmp.set(0, -L, 0).applyMatrix4(mat);
      const crowd = CROWD * (1 - apart) * Math.min(1, inflation(age));
      top.group.quaternion.setFromEuler(e).multiply(q.setFromEuler(e.set(Math.sin(a) * crowd, 0, -Math.cos(a) * crowd)));
      top.group.position.set(m.x + ox + tmp.x, m.y + oy + tmp.y + L, m.z + oz + tmp.z);
      // matriz do soldado: gira nos ombros (o engate) e vai para onde o engate está
      mat.setPosition(top.group.position);
      mat.multiply(shift.makeTranslation(-m.x, -m.y, -m.z));
    });
  }

  matrixOf(i: number): THREE.Matrix4 | null {
    return this.landed < 0 ? (this.mats[i] ?? null) : null;
  }

  /** No chão: a lona cai para o lado do vento. Falso quando já sumiu. */
  ground(dt: number): boolean {
    if (this.landed < 0) this.landed = 0;
    this.landed += dt;
    const k = Math.min(1, this.landed / CHUTE.fall);
    const sink = smooth(CHUTE.fall + 0.6, CHUTE.gone, this.landed);
    this.men.forEach((m, i) => {
      const top = this.tops[i]!;
      top.group.position.set(m.x, m.y - sink * 0.25, m.z);
      top.settle(k, m.y, CROWD, (i / this.men.length) * Math.PI * 2 + 0.5, WIND, m.seed + 1);
    });
    return this.landed < CHUTE.gone;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const t of this.tops) t.dispose();
  }
}
const shift = new THREE.Matrix4();

let palletGeo: THREE.BufferGeometry | null = null;
/** Plataforma de lançamento: colmeia de papelão entre duas chapas, longarinas e os olhais dos tirantes. */
function pallet(): THREE.BufferGeometry {
  if (palletGeo) return palletGeo;
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(x, y, z);
    c.set(color);
    pos.push(...(g.getAttribute('position').array as Float32Array));
    nor.push(...(g.getAttribute('normal').array as Float32Array));
    for (let i = 0; i < g.getAttribute('position').count; i++) col.push(c.r, c.g, c.b);
    g.dispose();
  };
  add(2.35, 0.05, 1.3, 0, -0.025, 0, '#5d625a');
  for (const x of [-0.8, 0, 0.8]) add(0.5, 0.07, 1.1, x, -0.085, 0, '#a08a62');
  add(2.35, 0.03, 1.3, 0, -0.135, 0, '#4a4f48');
  for (const z of [-0.62, 0.62]) add(2.4, 0.05, 0.05, 0, 0.015, z, '#3b403b');
  for (const x of [-1.05, 1.05]) for (const z of [-0.58, 0.58]) add(0.08, 0.09, 0.05, x, 0.04, z, '#8b9198');
  palletGeo = new THREE.BufferGeometry();
  palletGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  palletGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  palletGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return palletGeo;
}

/** Descida do veículo: plataforma, quatro tirantes até o anel e um cacho de três cúpulas grandes que se empurram. */
export class CargoChutes {
  readonly group = new THREE.Group();
  private readonly tops: Canopy[] = [];
  private readonly base: THREE.Mesh;
  private readonly slings: THREE.LineSegments;
  private landed = -1;
  /** altura do anel onde os tirantes se juntam */
  readonly ring = 1.75;

  constructor(
    owner: number,
    private age = 0,
  ) {
    this.base = new THREE.Mesh(pallet(), gear());
    this.base.castShadow = true;
    const pts: number[] = [];
    for (const x of [-1.05, 1.05]) for (const z of [-0.58, 0.58]) pts.push(x, 0.05, z, 0, this.ring, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.slings = new THREE.LineSegments(g, cords());
    this.group.add(this.base, this.slings);
    for (let i = 0; i < 3; i++) {
      const c = new Canopy(owner, 1.3, 2.5, 0.03);
      c.pose(0, 0);
      c.group.position.y = this.ring;
      this.tops.push(c);
      this.group.add(c.group);
    }
  }

  /** Devolve o balanço do conjunto (rad), que gira em torno do anel. */
  fall(air: number, dt: number, seed: number, out: { x: number; z: number }): { x: number; z: number } {
    this.age += dt;
    this.tops.forEach((t, i) => {
      const age = this.age - i * 0.1;
      const open = inflation(age * 0.8);
      t.pose(open, 0.02 * Math.sin(this.age * 3.1 + i * 2.1));
      // cheias, as cúpulas se afastam e respiram uma contra a outra
      const lean = CLUSTER * Math.min(1, open) + 0.05 * Math.sin(this.age * 1.4 + i * 2.1);
      const a = (i / 3) * Math.PI * 2 + 0.4 + 0.06 * Math.sin(this.age * 0.7);
      t.group.rotation.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean);
    });
    sway(this.age * 0.75, seed, out);
    const fade = 0.55 * smooth(0, 0.15, air);
    out.x *= fade;
    out.z *= fade;
    return out;
  }

  ground(dt: number): boolean {
    if (this.landed < 0) this.landed = 0;
    this.landed += dt;
    const k = Math.min(1, this.landed / (CHUTE.fall * 1.2));
    const sink = smooth(CHUTE.fall + 0.6, CHUTE.gone, this.landed);
    this.slings.visible = k < 0.25;
    this.base.position.y = -sink * 0.25;
    this.tops.forEach((t, i) => {
      t.group.position.y = this.ring - sink * 0.3;
      t.settle(k, this.ring, CLUSTER, (i / 3) * Math.PI * 2 + 0.4, WIND, i + 1);
    });
    return this.landed < CHUTE.gone;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.slings.geometry.dispose();
    for (const t of this.tops) t.dispose();
  }
}
