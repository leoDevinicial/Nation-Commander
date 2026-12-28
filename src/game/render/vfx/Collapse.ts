import * as THREE from 'three';
import { C, chunk, damageMaterial, jitter, Mesher, rngOf, scorch, seedOf, type Rgb } from '../buildingDamage.ts';
import type { RubbleField } from './RubbleField.ts';

/**
 * Desabamento do prédio destruído e a ruína que fica (15/12, `docs/DANO_EM_PREDIOS.md` seção 6). Só visual.
 *
 * O modelo do prédio (com o dano que já tinha) treme, tomba para o lado mais atingido (girando sobre a quina da base
 * desse lado) e afunda no chão acelerando como em queda, achatando um pouco. Enquanto desce, solta pedaços com física
 * (`RubbleField`) do topo que ainda aparece, para fora e para o lado da queda, e levanta poeira. A ruína (monte de
 * escombros, tocos de parede nas cores do próprio prédio, vergalhões e chão queimado) cresce por baixo e fica no lugar;
 * some devagar depois de `RUIN_LIFE` s ou quando outro prédio é construído ali. Tudo pela semente do prédio.
 */

/** Quanto tempo a ruína fica (s) e quanto leva para afundar no fim. */
export const RUIN_LIFE = 150;
const RUIN_SINK = 4;

export interface CollapseOptions {
  /** Plataforma no mar (3.6.0): afunda sem deixar ruína. */
  sea?: boolean;
  id: number;
  /** Centro (mundo), lado do terreno e altura do telhado. */
  x: number;
  z: number;
  size: number;
  height: number;
  /** Lado do último impacto (o prédio tomba para ele), ou null (sai da semente). */
  dir: number | null;
  /** Modelo do prédio, já fora do visual dele, e as malhas do dano que tinha. */
  model: THREE.Object3D;
  extras: THREE.Mesh[];
  rubble: RubbleField;
  /** Poeira no chão (o `Effects`), com atraso em segundos. */
  /** Poeira da queda: `wave` 0 no começo, 1 no meio, 2 no impacto final; `toward` é o lado da queda. */
  dust?: (x: number, z: number, size: number, wave: number, toward: { x: number; z: number }) => void;
}

const smooth = (t: number): number => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/**
 * Cores do próprio prédio para o entulho, sorteadas pela semente: do corpo (a malha com mais vértices, que é a camada
 * `body`: paredes, telhado, concreto), sem os extremos (luz, vidro claro, preto). A cor da nação (camada `accent`) entra
 * só como uma cor entre várias. A primeira é a da parede (a mais comum entre as sorteadas).
 */
export function paletteOf(model: THREE.Object3D, r: () => number, n = 10): Rgb[] {
  const meshes: THREE.Mesh[] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry.getAttribute('position')) meshes.push(m);
  });
  if (!meshes.length) return [C.concrete];
  meshes.sort((a, b) => b.geometry.getAttribute('position').count - a.geometry.getAttribute('position').count);
  const colorAt = (m: THREE.Mesh, v: number): Rgb => {
    const col = m.geometry.getAttribute('color');
    const base = (m.material as THREE.MeshStandardMaterial).color ?? new THREE.Color(1, 1, 1);
    return col ? [col.getX(v) * base.r, col.getY(v) * base.g, col.getZ(v) * base.b] : [base.r, base.g, base.b];
  };
  const lum = (c: Rgb) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  const body = meshes[0]!;
  const count = body.geometry.getAttribute('position').count;
  const out: Rgb[] = [];
  for (let i = 0; i < n * 4 && out.length < n; i++) {
    const c = colorAt(body, Math.floor(r() * count));
    const l = lum(c);
    if (l < 0.08 || l > 0.8) continue;
    out.push(c);
  }
  if (!out.length) out.push(C.concrete);
  // parede: a cor sorteada mais parecida com as outras (a mais comum)
  let best = 0;
  let bestD = Infinity;
  out.forEach((a, i) => {
    const d = out.reduce((s, b) => s + Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]), 0);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  const wall = out.splice(best, 1)[0]!;
  out.unshift(wall);
  // um toque da cor da nação, se houver segunda camada
  const accent = meshes[1];
  if (accent && out.length > 3) out[out.length - 1] = colorAt(accent, Math.floor(r() * accent.geometry.getAttribute('position').count));
  return out;
}

/** Malha da ruína (coordenadas com o centro do terreno na origem). */
export function ruinGeometry(id: number, size: number, height: number, palette: readonly Rgb[]): THREE.BufferGeometry | null {
  const r = rngOf(seedOf(id, 991));
  const m = new Mesher();
  const half = size / 2;
  const s = Math.min(1.7, Math.max(0.65, size / 4));
  const up = new THREE.Vector3(0, 1, 0);
  const pick = (): Rgb => (r() < 0.55 ? palette[Math.floor(r() * palette.length)]! : r() < 0.5 ? C.concrete : C.concreteDark);
  // chão queimado sob tudo
  scorch(m, new THREE.Vector3(0, 0.02, 0), up, half * 1.15, r);
  // monte de escombros: mais alto no meio, pedaços maiores embaixo
  const top = Math.min(1.5, 0.22 * height + 0.3);
  const count = Math.round(16 + size * 5);
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * half * 0.85;
    const hgt = (1 - d / (half * 0.9)) * top;
    const sz = (0.16 + r() * 0.3) * s * (1 - (hgt / Math.max(0.01, top)) * 0.4);
    const y = Math.max(sz * 0.3, r() * hgt);
    chunk(m, new THREE.Vector3(Math.cos(a) * d, y, Math.sin(a) * d), sz * (1 + r() * 0.8), sz * (0.45 + r() * 0.5), sz * (0.8 + r() * 0.7), jitter(pick(), r), new THREE.Euler((r() - 0.5) * 1.2, r() * 6.3, (r() - 0.5) * 1.2));
  }
  // tocos de parede nas bordas, com o topo quebrado
  const wall = palette[0] ?? C.concrete;
  for (let e = 0; e < 4; e++) {
    const segs = 1 + Math.floor(r() * 2);
    for (let k = 0; k < segs; k++) {
      const len = (0.6 + r() * 0.9) * s;
      const along = (r() - 0.5) * (size - len) * 0.8;
      const hh = (0.25 + r() * 0.65) * Math.min(1.6, height * 0.45);
      const th = 0.16;
      const nx = e === 0 ? 1 : e === 1 ? -1 : 0;
      const nz = e === 2 ? 1 : e === 3 ? -1 : 0;
      const cx = nx ? nx * (half * 0.82) : along;
      const cz = nz ? nz * (half * 0.82) : along;
      const sx = nx ? th : len;
      const sz = nz ? th : len;
      const col = jitter(wall, r, 0.08);
      chunk(m, new THREE.Vector3(cx, hh / 2, cz), sx, hh, sz, col, new THREE.Euler(0, 0, 0));
      // topo dentado: dois ou três degraus por cima
      const teeth = 2 + Math.floor(r() * 2);
      for (let t = 0; t < teeth; t++) {
        const f = (t + 0.5) / teeth - 0.5;
        const th2 = hh * (0.15 + r() * 0.35);
        const w = (len / teeth) * (0.6 + r() * 0.4);
        chunk(m, new THREE.Vector3(cx + (nx ? 0 : f * len), hh + th2 / 2, cz + (nz ? 0 : f * len)), nx ? th : w, th2, nz ? th : w, col, new THREE.Euler(0, 0, 0));
      }
    }
  }
  // vergalhões saindo do monte
  for (let i = 0; i < 3 + Math.floor(r() * 3); i++) {
    const a = r() * Math.PI * 2;
    const d = r() * half * 0.5;
    const len = (0.4 + r() * 0.5) * s;
    chunk(m, new THREE.Vector3(Math.cos(a) * d, top * 0.5 + len * 0.4, Math.sin(a) * d), 0.03, len, 0.03, C.rust, new THREE.Euler((r() - 0.5) * 1.2, 0, (r() - 0.5) * 1.2));
  }
  return m.build();
}

const tmpV = new THREE.Vector3();

export class BuildingCollapse {
  readonly group = new THREE.Group();
  private readonly pivot = new THREE.Group();
  private readonly ruin: THREE.Mesh | null;
  private readonly duration: number;
  private readonly fall = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly rnd: () => number;
  private readonly palette: Rgb[];
  private t = 0;
  private spawned = 0;
  private readonly total: number;
  private dustK = 0;
  private modelGone = false;
  private life = RUIN_LIFE;

  constructor(private readonly o: CollapseOptions) {
    this.rnd = rngOf(seedOf(o.id, 4242));
    const ang = o.dir ?? this.rnd() * Math.PI * 2;
    this.fall.set(Math.cos(ang), 0, Math.sin(ang));
    // girar em torno de (up × queda) leva o topo para o lado da queda
    this.axis.set(this.fall.z, 0, -this.fall.x);
    this.duration = 2.2 + o.size * 0.12;
    this.total = Math.min(70, Math.round(14 + o.size * 7));
    this.palette = paletteOf(o.model, this.rnd);
    this.group.position.set(o.x, 0, o.z);
    // pivô na quina da base do lado da queda
    const edge = o.size * 0.3;
    this.pivot.position.copy(this.fall).multiplyScalar(edge);
    this.group.add(this.pivot);
    o.model.position.set(-this.fall.x * edge, 0, -this.fall.z * edge);
    this.pivot.add(o.model);
    for (const e of o.extras) {
      e.position.set(-this.fall.x * edge, 0, -this.fall.z * edge);
      this.pivot.add(e);
    }
    const geo = o.sea ? null : ruinGeometry(o.id, o.size, o.height, this.palette);
    if (o.sea) this.life = 0; // no mar tudo afunda: não fica ruína
    this.ruin = geo ? new THREE.Mesh(geo, damageMaterial()) : null;
    if (this.ruin) {
      this.ruin.castShadow = true;
      this.ruin.receiveShadow = true;
      this.ruin.scale.y = 0.001;
      this.group.add(this.ruin);
    }
  }

  /** Centro do prédio que caiu. */
  get x(): number {
    return this.o.x;
  }
  get z(): number {
    return this.o.z;
  }

  /** Quanto da queda já foi (0 a 1); 1 depois que o modelo sumiu. */
  get progress(): number {
    return this.modelGone ? 1 : Math.min(1, Math.max(0, (this.t - 0.3) / (this.duration - 0.3)));
  }

  /**
   * Onde está agora um ponto do prédio de pé (`rest`, relativo ao centro, altura absoluta): o fogo e a fumaça do
   * telhado andam junto com a queda em vez de ficarem no ar (16/12). Falso depois que o modelo sumiu.
   */
  follow(rest: { x: number; y: number; z: number }, out: { x: number; y: number; z: number }): boolean {
    if (this.modelGone) return false;
    const edge = this.o.size * 0.3;
    tmpV.set(rest.x - this.fall.x * edge, rest.y, rest.z - this.fall.z * edge);
    this.pivot.updateMatrix();
    tmpV.applyMatrix4(this.pivot.matrix);
    out.x = tmpV.x;
    out.y = Math.max(0.05, tmpV.y);
    out.z = tmpV.z;
    return true;
  }

  /** A ruína ocupa o terreno (x, z) ± half? (prédio novo no lugar tira a ruína). */
  covers(x: number, z: number, half: number): boolean {
    const h = this.o.size / 2;
    return Math.abs(x - this.o.x) < h + half - 0.1 && Math.abs(z - this.o.z) < h + half - 0.1;
  }

  /** Altura do apoio (o monte de escombros) em (x, z), para os pedaços que caem nele. */
  groundAt(x: number, z: number): number {
    const h = this.o.size / 2;
    const d = Math.max(Math.abs(x - this.o.x), Math.abs(z - this.o.z));
    if (d > h * 0.85) return 0;
    const k = this.ruin ? this.ruin.scale.y : 0;
    return k * Math.min(1.5, 0.22 * this.o.height + 0.3) * 0.5 * (1 - d / (h * 0.9));
  }

  /** Avança; devolve false quando acabou (a ruína sumiu). */
  update(dt: number): boolean {
    this.t += dt;
    const o = this.o;
    const D = this.duration;
    if (!this.modelGone) {
      const shake = this.t < 0.35 ? 0.05 * (1 - this.t / 0.35) : 0;
      const u = Math.min(1, Math.max(0, (this.t - 0.3) / (D - 0.3)));
      // queda acelerada: o afundamento cresce com u² (como em queda livre)
      const k = u * u;
      const sink = (o.height + 0.4) * k;
      this.pivot.position.y = -sink;
      this.pivot.position.x = this.fall.x * o.size * 0.3 + (shake ? (this.rnd() - 0.5) * shake : 0);
      this.pivot.position.z = this.fall.z * o.size * 0.3 + (shake ? (this.rnd() - 0.5) * shake : 0);
      this.pivot.quaternion.setFromAxisAngle(this.axis, 0.42 * smooth(u));
      this.pivot.scale.y = 1 - 0.35 * k;
      // pedaços do topo que ainda aparece
      const want = Math.min(this.total, Math.round(this.total * Math.min(1, u / 0.8)));
      const topY = Math.max(0.25, o.height * this.pivot.scale.y - sink);
      while (this.spawned < want) {
        this.spawned++;
        const r = this.rnd;
        const a = r() * Math.PI * 2;
        const d = (0.25 + r() * 0.3) * o.size;
        const ox = Math.cos(a);
        const oz = Math.sin(a);
        const out = 0.4 + r() * 1.2;
        const c = this.palette[Math.floor(r() * this.palette.length)]!;
        const tint = r() < 0.4 ? new THREE.Color(...C.concrete) : new THREE.Color(c[0], c[1], c[2]);
        o.rubble.spawn(
          {
            x: o.x + ox * d,
            y: topY * (0.6 + r() * 0.4),
            z: o.z + oz * d,
            vx: ox * out + this.fall.x * 0.9,
            vy: 0.3 + r() * 1.6,
            vz: oz * out + this.fall.z * 0.9,
            size: (0.14 + r() * 0.28) * Math.min(1.5, o.size / 4 + 0.4),
            color: tint,
            rest: 14 + r() * 10,
          },
          r,
        );
      }
      // poeira no chão no começo, no meio e no fim da queda
      const marks = [0, 0.45, 0.85];
      while (this.dustK < marks.length && u >= marks[this.dustK]!) {
        o.dust?.(o.x + this.fall.x * o.size * 0.25 * this.dustK, o.z + this.fall.z * o.size * 0.25 * this.dustK, o.size, this.dustK, this.fall);
        this.dustK++;
      }
      if (this.ruin) this.ruin.scale.y = Math.max(0.001, smooth((u - 0.15) / 0.85));
      if (this.t >= D) {
        this.pivot.removeFromParent();
        for (const e of o.extras) e.geometry.dispose();
        this.modelGone = true;
      }
      return true;
    }
    this.life -= dt;
    if (this.ruin && this.life < RUIN_SINK) this.ruin.position.y = -(1 - this.life / RUIN_SINK) * Math.min(1.6, 0.22 * o.height + 0.5);
    return this.life > 0;
  }

  /** Tira do mundo já (prédio novo no lugar, fim da partida). */
  dispose(): void {
    if (!this.modelGone) for (const e of this.o.extras) e.geometry.dispose();
    this.ruin?.geometry.dispose();
    this.group.removeFromParent();
  }
}
