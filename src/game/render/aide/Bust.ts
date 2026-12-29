/** Busto do ajudante de ordens (29/12, `docs/AJUDANTE_DE_ORDENS.md`): rosto de planos grandes, boina na cor da nação e casaco de gola alta. */
import * as THREE from 'three';
import { buildFace, EYE, EYE_R, restLook, restMouth, shapeFace, type Look, type Mouth, type Tone } from './face.ts';

/** Paleta curta e chapada. Rosto inventado, sem relação com pessoa real. */
const TONES: Record<Tone, string> = {
  light: '#d3a585', skin: '#cb9b7a', warm: '#c48f70', deep: '#b17d60', shave: '#b18e78', lip: '#9d6756', lipLow: '#ad7665', hair: '#8b8378', neck: '#ab7d62',
}; // prettier-ignore
const BROW = '#3b332d';
const HAIR = '#8b8378';
const COAT = '#4a4f3d';
const COAT_DARK = '#363a2e';
const LEATHER = '#2a231d';
const WHITE = '#bfb3a2';
const IRIS = '#2b1c14';

type P3 = [number, number, number];
const flat = (opts: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ vertexColors: true, ...opts });

/** Para onde o plano olha: o polígono inteiro recebe uma luz só, mesmo um pouco torcido. */
function facing(p: readonly P3[]): P3 {
  let [x, y, z] = [0, 0, 0];
  for (let i = 0; i < p.length; i++) {
    const [a, b] = [p[i]!, p[(i + 1) % p.length]!];
    x += (a[1] - b[1]) * (a[2] + b[2]);
    y += (a[2] - b[2]) * (a[0] + b[0]);
    z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/** Junta polígonos de cor chapada numa malha só. */
class Shape {
  readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly nor: number[] = [];
  private readonly c = new THREE.Color();

  poly(color: string, ...p: P3[]): void {
    this.c.set(color);
    const n = facing(p);
    for (let i = 2; i < p.length; i++)
      for (const q of [p[0]!, p[i - 1]!, p[i]!]) {
        this.pos.push(...q);
        this.col.push(this.c.r, this.c.g, this.c.b);
        this.nor.push(...n);
      }
  }

  /** Pele entre anéis de mesmo número de pontos (`cut`: não fecha a volta). */
  loft(color: string | ((ring: number, i: number) => string), rings: P3[][], cut = false): void {
    for (let r = 1; r < rings.length; r++) {
      const [a, b] = [rings[r - 1]!, rings[r]!];
      for (let i = 0; i < a.length - (cut ? 1 : 0); i++) {
        const j = (i + 1) % a.length;
        this.poly(typeof color === 'string' ? color : color(r - 1, i), a[i]!, a[j]!, b[j]!, b[i]!);
      }
    }
  }

  mesh(mat: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    return m;
  }
}

/** Anel em volta da cabeça ou do corpo; o ângulo 0 é a frente e cresce para +x. */
const ring = (n: number, at: (a: number) => P3): P3[] => Array.from({ length: n }, (_, i) => at((i / n) * Math.PI * 2));

/** Refaz a luz dos planos depois que os pontos andaram: a soma dos triângulos de cada um. */
function light(g: THREE.BufferGeometry, sizes?: readonly number[]): void {
  const p = g.getAttribute('position').array;
  const attr = g.getAttribute('normal');
  const n = attr.array as Float32Array;
  let i = 0;
  for (let k = 0; i < p.length; k++) {
    const end = i + (sizes ? sizes[k]! : 2) * 9;
    let [x, y, z] = [0, 0, 0];
    for (let t = i; t < end; t += 9) {
      const [ax, ay, az] = [p[t + 3]! - p[t]!, p[t + 4]! - p[t + 1]!, p[t + 5]! - p[t + 2]!];
      const [bx, by, bz] = [p[t + 6]! - p[t]!, p[t + 7]! - p[t + 1]!, p[t + 8]! - p[t + 2]!];
      x += ay * bz - az * by;
      y += az * bx - ax * bz;
      z += ax * by - ay * bx;
    }
    const l = Math.hypot(x, y, z) || 1;
    for (; i < end; i += 3) {
      n[i] = x / l;
      n[i + 1] = y / l;
      n[i + 2] = z / l;
    }
  }
  attr.needsUpdate = true;
}

export class Bust {
  readonly root = new THREE.Group();
  readonly skull = new THREE.Group();
  readonly body = new THREE.Group();
  private readonly face = buildFace();
  private readonly pts = new Float32Array(this.face.rest.length);
  private readonly skin: THREE.Mesh;
  private readonly brows: THREE.Mesh;
  private readonly lash: THREE.Mesh;
  private readonly eyes: { ball: THREE.Group; s: number }[] = [];
  private readonly jaw = new THREE.Group();
  private readonly tongue: THREE.Mesh;
  private readonly mats = {
    solid: flat(),
    both: flat({ side: THREE.DoubleSide }),
    plain: new THREE.MeshBasicMaterial({ color: '#fff4e2' }),
  };

  /** `accent`: cor da nação, na boina e nas ombreiras. */
  constructor(accent: string) {
    this.root.add(this.body, this.skull);
    const s = new Shape();
    const { tris, tones, sizes, rest } = this.face;
    const at = (i: number): P3 => [rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!];
    let i = 0;
    tones.forEach((tone, k) => {
      for (let n = 0; n < sizes[k]!; n++, i += 3) s.poly(TONES[tone], at(tris[i]!), at(tris[i + 1]!), at(tris[i + 2]!));
    });
    this.skin = s.mesh(this.mats.both);
    this.brows = this.blank(4 * 24, BROW, this.mats.both);
    this.lash = this.blank(2 * 4 * 6, BROW, this.mats.both);
    this.skull.add(this.skin, this.brows, this.lash);
    this.buildEyes();
    this.tongue = this.buildMouth();
    this.skull.add(this.buildHair(), this.buildBeret(accent));
    this.buildCoat(accent);
    this.pose(restMouth(), restLook());
  }

  private blank(count: number, color: string, mat: THREE.Material): THREE.Mesh {
    const s = new Shape();
    for (let i = 0; i < count; i += 3) s.poly(color, [0, 0, 0], [0, 0, 0], [0, 0, 0]);
    return s.mesh(mat);
  }

  /** Olho de duas formas: o branco, opaco, e a íris escura com um ponto de luz. */
  private buildEyes(): void {
    for (const s of [1, -1]) {
      const g = new THREE.SphereGeometry(EYE_R, 14, 10);
      const white = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: WHITE }));
      white.receiveShadow = true;
      const iris = new THREE.Mesh(new THREE.SphereGeometry(EYE_R + 0.003, 10, 3, 0, Math.PI * 2, 0, 0.4), new THREE.MeshLambertMaterial({ color: IRIS }));
      iris.rotation.x = Math.PI / 2;
      const spark = new THREE.Mesh(new THREE.CircleGeometry(0.019, 4), this.mats.plain);
      const ball = new THREE.Group();
      ball.add(white, iris);
      ball.position.set(s * EYE[0], EYE[1], EYE[2]);
      spark.position.set(s * EYE[0] - 0.035, EYE[1] + 0.035, EYE[2] + EYE_R + 0.018);
      this.sparks.push(spark);
      this.skull.add(ball, spark);
      this.eyes.push({ ball, s });
    }
  }
  private readonly sparks: THREE.Mesh[] = [];

  /** Dentes como duas faixas lisas, fundo escuro e a língua, que sobe no T, no N e no L. */
  private buildMouth(): THREE.Mesh {
    const arc = (r: number, y: number, z: number): P3[] =>
      Array.from({ length: 7 }, (_, i) => [Math.sin((i / 3 - 1) * 1.05) * r, y, z + (Math.cos((i / 3 - 1) * 1.05) - 1) * r] as P3);
    const up = new Shape();
    up.loft('#e4dac8', [arc(0.25, -0.6, 0.91), arc(0.25, -0.835, 0.895)], true);
    const top = up.mesh(this.mats.both);
    const low = new Shape();
    low.loft('#cfc4b1', [arc(0.24, -0.845, 0.875), arc(0.24, -0.95, 0.875)], true);
    const hole = new Shape();
    const deep = '#2a1210';
    hole.loft(deep, [arc(0.42, -0.45, 0.8), arc(0.36, -0.75, 0.42), arc(0.36, -1.12, 0.62)], true);
    const back = new THREE.Mesh(hole.mesh(this.mats.both).geometry, new THREE.MeshBasicMaterial({ color: '#1f0d0c', side: THREE.DoubleSide }));
    const t = new Shape();
    t.loft('#9c4d46', [arc(0.2, -0.86, 0.86), arc(0.17, -0.83, 0.72), arc(0.14, -0.9, 0.5)], true);
    t.loft('#83403b', [arc(0.2, -0.86, 0.86), arc(0.19, -0.93, 0.84)], true);
    const tongue = t.mesh(this.mats.both);
    // o maxilar gira na mesma dobradiça da pele
    this.jaw.position.set(0, -0.3, 0.02);
    const inner = new THREE.Group();
    inner.position.set(0, 0.3, -0.02);
    inner.add(low.mesh(this.mats.both), tongue);
    this.jaw.add(inner);
    this.skull.add(top, back, this.jaw);
    return tongue;
  }

  /** Nuca grisalha, raspada, e orelhas em três planos. */
  private buildHair(): THREE.Mesh {
    const s = new Shape();
    const shell = (y: number, rx: number, rz: number): P3[] => Array.from({ length: 7 }, (_, i) => {
      const a = (i / 6) * Math.PI;
      return [Math.cos(a) * rx, y, 0.01 - Math.sin(a) * rz] as P3;
    }); // prettier-ignore
    s.loft((r) => (r < 2 ? HAIR : TONES.neck), [shell(0.6, 0.8, 0.85), shell(0.3, 0.83, 0.98), shell(-0.45, 0.8, 0.85), shell(-1.0, 0.66, 0.6), shell(-2.3, 0.66, 0.6)], true);
    for (const k of [1, -1]) {
      const p = (x: number, y: number, z: number): P3 => [k * x, y, z];
      const rim: P3[] = [p(0.95, 0.12, -0.14), p(0.97, -0.08, -0.22), p(0.92, -0.32, -0.12), p(0.83, -0.42, 0.0)];
      const root: P3[] = [p(0.8, 0.1, 0.06), p(0.82, -0.08, 0.06), p(0.8, -0.28, 0.05), p(0.79, -0.42, 0.02)];
      s.loft(TONES.warm, [root, rim], true);
      s.loft(TONES.deep, [rim, root.map((q) => [q[0] * 0.99, q[1], -0.2] as P3)], true);
      s.poly(TONES.warm, root[0]!, rim[0]!, p(0.8, 0.1, -0.2));
    }
    return s.mesh(this.mats.both);
  }

  /** Boina: cinta de couro, volume caído para um lado e topo achatado. */
  private buildBeret(accent: string): THREE.Mesh {
    const s = new Shape();
    const c = new THREE.Color(accent);
    const tone = (k: number): string => '#' + c.clone().multiplyScalar(k).getHexString();
    const N = 14;
    // a cinta desce atrás e fica mais baixa do lado do caimento
    const base = (a: number): number => 0.6 - 0.16 * (1 - Math.cos(a)) * 0.5 - 0.05 * Math.sin(a);
    const round = (rx: number, front: number, back: number, y: (a: number) => number, dx = 0): P3[] =>
      ring(N, (a) => [dx + Math.sin(a) * rx, y(a), Math.cos(a) > 0 ? Math.cos(a) * front : Math.cos(a) * back - 0.04]);
    // lado do caimento (+x): mais largo e mais baixo
    const lean = (a: number): number => Math.max(0, Math.sin(a));
    const wall = (grow: number, y: number, drop: number): P3[] =>
      ring(N, (a) => {
        const g = grow + 0.26 * lean(a) * (grow - 0.9);
        return [
          Math.sin(a) * 0.86 * g + 0.04,
          base(a) + y - drop * lean(a) + 0.05 * Math.max(0, -Math.sin(a)),
          (Math.cos(a) > 0 ? Math.cos(a) * 1.0 : Math.cos(a) * 1.06 - 0.04) * (0.6 + grow * 0.4),
        ];
      });
    s.loft(LEATHER, [round(0.86, 1.01, 1.0, base), round(0.87, 1.0, 1.0, (a) => base(a) + 0.11)]);
    const rings = [round(0.87, 1.0, 1.0, (a) => base(a) + 0.11), wall(1.28, 0.24, 0.26), wall(1.3, 0.4, 0.34), wall(0.95, 0.62, 0.36), wall(0.45, 0.7, 0.24)];
    s.loft((r) => tone([0.72, 0.86, 1, 1][r]!), rings);
    s.poly(tone(1), ...rings[4]!);
    return s.mesh(this.mats.both);
  }

  private buildCoat(accent: string): void {
    const s = new Shape();
    const N = 14;
    const body = (y: number, rx: number, rz: number, dz = -0.15): P3[] => ring(N, (a) => [Math.sin(a) * rx, y - 0.0, Math.cos(a) * rz + dz]);
    s.loft(
      (r, i) => (r === 0 && (i === 0 || i === N - 1) ? COAT_DARK : r === 2 ? COAT_DARK : COAT),
      [body(-1.95, 0.75, 0.62), body(-2.2, 1.55, 0.82), body(-2.55, 2.05, 0.95), body(-4.6, 2.15, 1.05)],
    );
    // gola em pé, aberta na frente, com a ponta virada
    const M = 9;
    const gola = (y: (t: number) => number, r: number, gap: number, dz: number): P3[] =>
      Array.from({ length: M }, (_, i) => {
        const t = i / (M - 1);
        const a = gap + t * (Math.PI * 2 - gap * 2);
        return [Math.sin(a) * r, y(Math.abs(t - 0.5) * 2), Math.cos(a) * r * 0.86 + dz];
      });
    s.loft(COAT_DARK, [gola(() => -2.05, 0.74, 0.12, -0.05), gola((k) => -1.32 - 0.12 * k, 0.8, 0.42, -0.02)], true);
    s.loft(COAT, [gola((k) => -1.32 - 0.12 * k, 0.8, 0.42, -0.02), gola((k) => -1.75 - 0.42 * k, 1.02, 0.36, 0.0)], true);
    // camisa no vão da gola e abotoadura
    s.poly('#6d705c', [-0.42, -1.62, 0.52], [0, -1.98, 0.72], [0.42, -1.62, 0.52], [0, -1.55, 0.4]);
    s.poly(COAT_DARK, [0.02, -2.05, 0.74], [0.16, -2.2, 0.76], [0.2, -4.6, 0.98], [0.05, -4.6, 0.98]);
    for (const k of [1, -1]) {
      // ombreira na cor da nação
      const p = (x: number, y: number, z: number): P3 => [k * x, y, z];
      const o: P3[] = [p(0.98, -1.98, 0.16), p(1.78, -2.22, 0.2), p(1.88, -2.26, 0), p(1.78, -2.22, -0.2), p(0.98, -1.98, -0.16)];
      s.poly(accent, ...o);
      s.loft(COAT_DARK, [o, o.map((q) => [q[0], q[1] - 0.09, q[2] * 1.1] as P3)]);
    }
    this.body.add(s.mesh(this.mats.both));
  }

  /** Boca e expressão nos pontos do rosto; sobrancelha, linha da pálpebra, olhos e língua vão junto. */
  pose(m: Mouth, l: Look): void {
    const { pts, face } = this;
    shapeFace(face, m, l, pts);
    // a base do pescoço fica na gola enquanto a cabeça gira
    this.pin(['tb', 'bS', '-bS', 'bB', '-bB', 'th', 'tS', '-tS', 'tB', '-tB'], [1, 1, 1, 1, 1, 0.5, 0.5, 0.5, 0.5, 0.5]);
    const a = this.skin.geometry.getAttribute('position');
    const to = a.array as Float32Array;
    for (let i = 0; i < face.tris.length; i++) {
      const k = face.tris[i]! * 3;
      to[i * 3] = pts[k]!;
      to[i * 3 + 1] = pts[k + 1]!;
      to[i * 3 + 2] = pts[k + 2]!;
    }
    a.needsUpdate = true;
    light(this.skin.geometry, face.sizes);
    this.drawBrows();
    this.drawLash();
    for (const e of this.eyes) e.ball.rotation.set(-l.gazeY, l.gazeX, 0);
    // olho quase fechado: o ponto de luz some
    for (const q of this.sparks) q.visible = l.lid > 0.55;
    this.jaw.rotation.x = m.jaw * 0.36;
    this.tongue.position.y = 0.075 * m.tongue;
    this.tongue.position.z = 0.03 * m.tongue;
  }

  private readonly v = new THREE.Vector3();
  private readonly inv = new THREE.Matrix4();
  private pin(names: string[], w: number[]): void {
    this.skull.updateMatrix();
    this.inv.copy(this.skull.matrix).invert();
    names.forEach((n, k) => {
      const i = this.face.at[n]! * 3;
      this.v.fromArray(this.pts, i).applyMatrix4(this.inv);
      for (let c = 0; c < 3; c++) this.pts[i + c]! += (this.v.getComponent(c) - this.pts[i + c]!) * w[k]!;
    });
  }

  private readonly P = (n: string): P3 => {
    const i = this.face.at[n]! * 3;
    return [this.pts[i]!, this.pts[i + 1]!, this.pts[i + 2]!];
  };

  /** Sobrancelha: dois blocos maciços por lado; a da direita da imagem tem a falha de uma cicatriz. */
  private drawBrows(): void {
    const attr = this.brows.geometry.getAttribute('position');
    const to = attr.array as Float32Array;
    let o = 0;
    const put = (...ps: P3[]): void => {
      for (let i = 2; i < ps.length; i++)
        for (const q of [ps[0]!, ps[i - 1]!, ps[i]!]) {
          to.set(q, o);
          o += 3;
        }
    };
    const mix = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    for (const side of ['', '-']) {
      const [i, m, e] = [this.P(side + 'bI'), this.P(side + 'bM'), this.P(side + 'bO')];
      const scar = side === '';
      const bits: [P3, P3, number, number][] = [
        [mix(i, m, -0.12), m, 0.062, 0.058],
        [scar ? mix(m, e, 0.16) : m, mix(m, e, 1.02), scar ? 0.05 : 0.058, 0.026],
      ];
      for (const [a, b, ha, hb] of bits) {
        const t = 0.05;
        const [a0, a1]: P3[] = [
          [a[0], a[1] - ha, a[2] + 0.005],
          [a[0], a[1] + ha, a[2] - 0.02],
        ];
        const [b0, b1]: P3[] = [
          [b[0], b[1] - hb, b[2] + 0.005],
          [b[0], b[1] + hb, b[2] - 0.02],
        ];
        const f = (q: P3, k = 1): P3 => [q[0] * (1 + 0.03 * k), q[1], q[2] + t * k];
        put(f(a0!), f(b0!), f(b1!), f(a1!));
        put(f(a1!), f(b1!), b1!, a1!);
        put(a0!, b0!, f(b0!), f(a0!));
        put(a0!, f(a0!), f(a1!), a1!);
      }
    }
    attr.needsUpdate = true;
    light(this.brows.geometry);
  }

  /** Linha escura da pálpebra de cima: uma faixa fina, no lugar dos cílios. */
  private drawLash(): void {
    const attr = this.lash.geometry.getAttribute('position');
    const to = attr.array as Float32Array;
    let o = 0;
    for (const side of ['', '-']) {
      const p = ['e0', 'u1', 'u2', 'u3', 'e4'].map((n) => this.P(side + n));
      const w = [0, 0.016, 0.02, 0.022, 0.008];
      const f = (i: number, up: number): P3 => [p[i]![0], p[i]![1] + up * w[i]!, p[i]![2] + 0.014];
      for (let i = 0; i < 4; i++)
        for (const q of [f(i, -0.6), f(i + 1, -0.6), f(i + 1, 1), f(i, -0.6), f(i + 1, 1), f(i, 1)]) {
          to.set(q, o);
          o += 3;
        }
    }
    attr.needsUpdate = true;
    light(this.lash.geometry);
  }

  dispose(): void {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
  }
}
