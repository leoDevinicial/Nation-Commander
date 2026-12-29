import * as THREE from 'three';
import { buildFace, EYE, EYE_R, gradOf, jawMove, Ride, rng, smooth, type P3, type Persona, type Pose, type Pt } from './face.ts';

const lin = (hex: string) => new THREE.Color(hex);
const G = (p: P3, x: number, y: number, z: number, r: number) => Math.exp(-((Math.abs(p[0]) - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2) / (r * r));

/** Pele: normal entre a da faceta e a lisa, e luz que entra um pouco na sombra, mais no vermelho. */
function skinMaterial(): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.56, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.42, envMapIntensity: 0.75 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nvec3 facet = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));\nnormal = normalize(mix(normal, facet, FACET));\nnonPerturbedNormal = normal;')
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * directLight.color;\nvec3 sssW = vec3(0.34, 0.14, 0.09);\nvec3 sss = clamp((dot(geometryNormal, directLight.direction) + sssW) / (1.0 + sssW), 0.0, 1.0);\nvec3 softIrr = sss * directLight.color;'))
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= vec3(0.09, 0.02, 0.02);')
      .replace('#include <common>', '#include <common>\n#define FACET 0.72');
    s.fragmentShader = s.fragmentShader.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );', 'reflectedLight.directDiffuse += softIrr * BRDF_Lambert( material.diffuseContribution );').replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', 'reflectedLight.directDiffuse += softIrr * BRDF_Lambert( material.diffuseColor );');
  };
  return m;
}
const matte = (o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide, ...o });

/** Sopa de triângulos com uma cor por face. */
class Soup {
  p: number[] = [];
  c: number[] = [];
  tri(a: P3, b: P3, c: P3, col: THREE.Color): void {
    this.p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b);
  }
  quad(a: P3, b: P3, c: P3, d: P3, col: THREE.Color): void {
    this.tri(a, b, c, col);
    this.tri(a, c, d, col);
  }
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, col: (p: P3) => THREE.Color): void {
    const q = (g.index ? g.toNonIndexed() : g).applyMatrix4(m).getAttribute('position');
    for (let i = 0; i < q.count; i += 3) {
      const t = [0, 1, 2].map((k) => [q.getX(i + k), q.getY(i + k), q.getZ(i + k)] as P3);
      this.tri(t[0]!, t[1]!, t[2]!, col([(t[0]![0] + t[1]![0] + t[2]![0]) / 3, (t[0]![1] + t[1]![1] + t[2]![1]) / 3, (t[0]![2] + t[1]![2] + t[2]![2]) / 3]));
    }
  }
  geo(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    return g;
  }
}
const mat4 = (p: P3, r: P3 = [0, 0, 0], s: P3 = [1, 1, 1]) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s));

/** Manchas de camuflagem do tecido, por face. */
function camo(p: Persona): (q: P3) => THREE.Color {
  const c = p.camo.map(lin);
  return ([x, y, z]) => {
    const n = Math.sin(x * 4.1 + Math.sin(z * 3.3) * 1.6) + Math.sin(y * 4.7 + Math.sin(x * 2.9 + 1) * 1.8) + Math.sin(z * 3.7 + y * 2.1);
    return c[n > 1.15 ? 0 : n > 0.1 ? 1 : n > -1.2 ? 2 : 3]!.clone().multiplyScalar(0.94 + 0.12 * Math.abs(Math.sin(x * 37 + y * 53 + z * 29)));
  };
}

export class Head {
  readonly root = new THREE.Group();
  /** Só a cabeça (gira no pescoço); os ombros ficam. */
  readonly skull = new THREE.Group();
  readonly wire: THREE.LineSegments;
  readonly triangles: number;
  private readonly ride: Ride;
  private readonly tris: number[][];
  private readonly skin: THREE.Mesh;
  private readonly base: Float32Array;
  private readonly edges: { a: number; b: number; l: number }[] = [];
  private readonly mid: Float32Array;
  private readonly norm: Float32Array;
  private readonly tension: Float32Array;
  private readonly tuft: { ride: Ride; mesh: THREE.Mesh; idx: number[] }[] = [];
  private readonly eyes: { ball: THREE.Mesh; base: Float32Array; s: number }[] = [];
  private readonly lower: { mesh: THREE.Mesh; rest: Float32Array }[] = [];
  private readonly neckPin: Float32Array;
  private body!: THREE.Mesh;

  constructor(readonly p: Persona) {
    const face = buildFace(p);
    const { pts, sdf } = face;
    this.tris = face.tris;
    this.ride = new Ride(pts);
    this.root.add(this.skull);
    const n = pts.length;
    this.base = new Float32Array(n * 3);
    this.norm = new Float32Array(n * 3);
    this.tension = new Float32Array(n);
    this.mid = new Float32Array(n);
    this.neckPin = new Float32Array(n);
    this.paint(pts, sdf);
    const seen = new Set<string>();
    for (const t of this.tris)
      for (let k = 0; k < 3; k++) {
        const a = Math.min(t[k]!, t[(k + 1) % 3]!);
        const b = Math.max(t[k]!, t[(k + 1) % 3]!);
        if (seen.has(`${a},${b}`)) continue;
        seen.add(`${a},${b}`);
        const [q, w] = [pts[a]!.p, pts[b]!.p];
        this.edges.push({ a, b, l: Math.hypot(q[0] - w[0], q[1] - w[1], q[2] - w[2]) });
      }
    for (const e of this.edges) {
      this.mid[e.a]!++;
      this.mid[e.b]!++;
    }
    pts.forEach((q, i) => (this.neckPin[i] = smooth(-0.95, -1.65, q.p[1]) * smooth(0.55, 0.2, q.p[2])));

    const g = new THREE.BufferGeometry();
    const size = this.tris.length * 9;
    for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(size), 3).setUsage(THREE.DynamicDrawUsage));
    this.skin = new THREE.Mesh(g, skinMaterial());
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.edges.length * 6), 3));
    this.wire = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0, depthWrite: false }));
    this.skull.add(this.skin, this.wire);

    this.buildBrows(sdf);
    this.buildLashes(pts, face.rims);
    this.buildEyes();
    this.buildMouth();
    this.buildEars(sdf);
    this.buildHelmet();
    this.buildBody();
    let tri = 0;
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = !m.userData.wet;
      m.frustumCulled = false;
      tri += (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3;
    });
    this.triangles = tri;
  }

  private paint(pts: Pt[], sdf: (x: number, y: number, z: number) => number): void {
    const { p } = this;
    const skin = lin(p.skin);
    const lip = lin(p.lip);
    const red = new THREE.Color(1.1, 0.74, 0.68);
    const dark = new THREE.Color(0.7, 0.6, 0.62);
    const beard = lin(p.hair).lerp(new THREE.Color(0.2, 0.22, 0.25), 0.45);
    const r = rng(p.seed + 5);
    const c = new THREE.Color();
    pts.forEach((pt, i) => {
      const q = pt.p;
      const [x, y, z] = [Math.abs(q[0]), q[1], q[2]];
      c.copy(skin);
      const tint = (m: THREE.Color, k: number) => c.setRGB(c.r * (1 + (m.r - 1) * k), c.g * (1 + (m.g - 1) * k), c.b * (1 + (m.b - 1) * k));
      tint(red, Math.min(1, 0.75 * G(q, 0.44, -0.3, 0.68, 0.24) + 0.8 * G(q, 0.05, -0.34, 1.06, 0.16) + 0.4 * G(q, 0, -1, 0.85, 0.2)));
      tint(dark, Math.min(1, 0.75 * G(q, 0.27, -0.1, 0.78, 0.11) + (pt.lid ? 0.55 * smooth(2.2, 1, Math.abs(pt.lid)) : 0) + 0.3 * G(q, 0.2, 0.08, 0.8, 0.08)));
      // barba por fazer: queixo, bigode e maxilar
      const low = smooth(-0.42, -0.62, y + Math.max(0, 0.5 - z) * 0.35) * smooth(-0.35, 0.1, z) * smooth(-1.5, -1.12, y);
      const bare = Math.exp(-((x / 0.05) ** 2)) * 0.5 * smooth(-0.6, -0.5, y) + G(q, 0.4, -0.5, 0.75, 0.13) * 0.6;
      c.lerp(beard, p.beard * low * (1 - pt.red) * Math.max(0, 1 - bare) * (0.75 + 0.4 * r()));
      // cabelo raspado nas têmporas, embaixo do capacete
      c.lerp(beard, 0.8 * smooth(0.5, 0.32, z) * smooth(-0.35, -0.05, y + Math.max(0, z) * 0.3) * smooth(0.5, 0.66, x + Math.max(0, -z)));
      c.lerp(lip, pt.red * 0.92);
      if (pt.inner) c.multiplyScalar(pt.inner === 3 ? 0.12 : pt.inner === 2 ? 0.5 : 0.8);
      // sujeira do campo
      const dirt = Math.max(0, Math.sin(q[0] * 6.1 + p.seed) + Math.sin(y * 7.3 + q[0] * 3) + Math.sin(z * 5 + p.seed * 2) - 0.95) * 0.3;
      c.lerp(new THREE.Color(0.1, 0.075, 0.05), pt.red ? 0 : Math.min(0.4, dirt));
      const nn = gradOf(sdf, q);
      let ao = 1;
      for (const [h, w] of [[0.04, 2.2], [0.09, 1.4], [0.18, 0.8], [0.32, 0.4]] as const) ao -= Math.max(0, h - sdf(q[0] + nn[0] * h, q[1] + nn[1] * h, q[2] + nn[2] * h)) * w; // prettier-ignore
      const k = Math.max(0.38, Math.min(1, ao)) * (0.965 + 0.07 * r());
      this.base.set([c.r * k, c.g * (k - (1 - k) * 0.12), c.b * (k - (1 - k) * 0.16)], i * 3);
    });
  }

  private addTuft(pts: Pt[], idx: number[], cols: THREE.Color[], o: THREE.MeshStandardMaterialParameters = {}): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(idx.length * 3), 3));
    const c = new Float32Array(idx.length * 3);
    idx.forEach((_, i) => c.set(cols[Math.floor(i / 3)]!.toArray(), i * 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const mesh = new THREE.Mesh(g, matte(o));
    this.skull.add(mesh);
    this.tuft.push({ ride: new Ride(pts), mesh, idx });
  }

  /** Sobrancelhas: tufos facetados deitados na pele, que andam com os mesmos músculos. */
  private buildBrows(sdf: (x: number, y: number, z: number) => number): void {
    const pts: Pt[] = [];
    const idx: number[] = [];
    const cols: THREE.Color[] = [];
    const r = rng(this.p.seed + 9);
    const hair = lin(this.p.hair);
    const onSkin = (x: number, y: number, h: number): P3 => {
      let z = 1.5;
      for (let i = 0; i < 80 && sdf(x, y, z) > 0.001; i++) z -= Math.max(0.0008, sdf(x, y, z) * 0.7);
      const n = gradOf(sdf, [x, y, z]);
      return [x + n[0] * h, y + n[1] * h, z + n[2] * h];
    };
    const K = 13;
    for (const s of [-1, 1])
      for (let i = 0; i < K; i++) {
        const t = i / (K - 1);
        const x = 0.115 + 0.385 * t;
        const y = 0.158 + 0.075 * Math.sin(Math.PI * Math.min(1, t * 0.72 + 0.04)) - 0.05 * t * t + (r() - 0.5) * 0.012;
        const lean = 1.15 - 1.35 * t;
        const len = (0.085 - 0.03 * t) * (0.9 + 0.25 * r()) * this.p.brow;
        const w = (0.03 - 0.012 * t) * this.p.brow;
        const [dx, dy] = [Math.cos(lean), Math.sin(lean)];
        const at = pts.length;
        const put = (a: number, b: number, h: number) => pts.push({ p: onSkin(s * (x + dx * a - dy * b), y + dy * a + dx * b, h), lid: 0, lip: 0, red: 0 });
        put(-0.02, -w * 0.7, 0.008);
        put(-0.02, w * 0.7, 0.008);
        put(len * 0.45, 0, 0.036);
        put(len, 0, 0.012);
        put(len * 0.45, -w, 0.006);
        put(len * 0.45, w, 0.006);
        for (const f of [[0, 2, 1], [0, 4, 2], [1, 2, 5], [4, 3, 2], [5, 2, 3]]) {
          idx.push(...f.map((k) => at + k));
          cols.push(hair.clone().multiplyScalar(0.75 + 0.6 * r()));
        }
      }
    this.addTuft(pts, idx, cols);
  }

  private buildLashes(pts: Pt[], rims: { up: number[]; low: number[] }[]): void {
    const out: Pt[] = [];
    const idx: number[] = [];
    const cols: THREE.Color[] = [];
    const ink = lin(this.p.hair).multiplyScalar(0.35);
    for (const rim of rims)
      for (const [loop, up] of [[rim.up, 1], [rim.low, -1]] as const) {
        const at = out.length;
        for (const i of loop) {
          const q = pts[i]!;
          const e = Math.sin((Math.PI * (loop.indexOf(i) + 0.6)) / loop.length);
          out.push({ ...q, p: [q.p[0], q.p[1] - up * 0.004, q.p[2] + 0.002] });
          out.push({ ...q, p: [q.p[0] * (1 + 0.03 * e), q.p[1] + (up > 0 ? 0.014 : -0.002) * e, q.p[2] + (up > 0 ? 0.03 : 0.008) * e] });
        }
        for (let i = 0; i + 1 < loop.length; i++) {
          idx.push(at + i * 2, at + i * 2 + 1, at + i * 2 + 2, at + i * 2 + 1, at + i * 2 + 3, at + i * 2 + 2);
          const c = up > 0 ? ink : lin(this.p.skin).multiplyScalar(0.45);
          cols.push(c, c);
        }
      }
    this.addTuft(out, idx, cols);
  }

  private buildEyes(): void {
    const [i0, i1] = this.p.iris.map(lin) as [THREE.Color, THREE.Color];
    const r = rng(this.p.seed + 3);
    for (const s of [-1, 1]) {
      const b = new Soup();
      const S = 20;
      const jit = Array.from({ length: S }, () => 0.75 + r() * 0.6);
      // anéis do olho: pupila, íris em duas cores (funda, como no olho real), limbo e branco
      const R = [0, 0.02, 0.04, 0.054, 0.061, 0.085, 0.11, 0.128, EYE_R];
      const zOf = (k: number) => (k <= 3 ? Math.sqrt(EYE_R ** 2 - 0.061 ** 2) - 0.012 + k * 0.002 : Math.sqrt(Math.max(0, EYE_R ** 2 - R[k]! ** 2)));
      const white = new THREE.Color(0.56, 0.53, 0.49);
      const vein = new THREE.Color(0.66, 0.42, 0.37);
      for (let k = 0; k + 1 < R.length; k++)
        for (let i = 0; i < S; i++) {
          const [a, c] = [(i / S) * Math.PI * 2, ((i + 1) / S) * Math.PI * 2];
          const P = (kk: number, g: number): P3 => [Math.cos(g) * R[kk]!, Math.sin(g) * R[kk]!, zOf(kk)];
          const col = k === 0 ? new THREE.Color(0.004, 0.004, 0.005) : k === 1 ? i1.clone().multiplyScalar(jit[i]!) : k === 2 ? i0.clone().multiplyScalar(jit[(i * 7) % S]!) : k === 3 ? i0.clone().multiplyScalar(0.2) : white.clone().lerp(vein, k >= 6 ? 0.55 : 0.08);
          b.quad(P(k, a), P(k + 1, a), P(k + 1, c), P(k, c), col);
        }
      const g = b.geo();
      const ball = new THREE.Mesh(g, matte({ roughness: 0.5, side: THREE.FrontSide, envMapIntensity: 0.6 }));
      const wet = new THREE.Mesh(new THREE.SphereGeometry(EYE_R + 0.0015, 40, 28), new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 0.13, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 2.6 }));
      wet.userData.wet = true;
      // córnea: a calota da frente salta um pouco
      const w = wet.geometry.getAttribute('position');
      for (let i = 0; i < w.count; i++) {
        const d = Math.hypot(w.getX(i), w.getY(i));
        if (w.getZ(i) > 0 && d < 0.066) w.setZ(i, w.getZ(i) + 0.012 * (1 - (d / 0.066) ** 2));
      }
      wet.geometry.computeVertexNormals();
      ball.add(wet);
      ball.position.set(EYE[0] * s, EYE[1], EYE[2]);
      this.skull.add(ball);
      this.eyes.push({ ball, base: Float32Array.from(g.getAttribute('color').array), s });
    }
  }

  private buildMouth(): void {
    const upper = new Soup();
    const lower = new Soup();
    const r = rng(this.p.seed + 1);
    for (const [soup, up] of [[upper, 1], [lower, -1]] as const) {
      for (let i = -4; i <= 4; i++) {
        if (!i && up < 0) continue;
        const a = (i - Math.sign(i) * 0.5) * 0.27 * (up > 0 ? 1 : 0.9);
        if (!i) continue;
        const [x, z] = [Math.sin(a) * 0.215, 0.545 + Math.cos(a) * 0.2 - (up < 0 ? 0.03 : 0)];
        const wide = [0.056, 0.046, 0.05, 0.05][Math.abs(i) - 1]! * (up > 0 ? 1 : 0.86);
        const h = up > 0 ? [0.088, 0.078, 0.084, 0.07][Math.abs(i) - 1]! : 0.075;
        const t = new THREE.CylinderGeometry(wide * 0.62, wide * 0.5, h, 5, 1);
        soup.add(t, mat4([x, up > 0 ? -0.645 : -0.752, z], [up > 0 ? Math.PI : 0, a, 0], [1, 1, 0.6]), () => new THREE.Color(0.66, 0.6, 0.48).multiplyScalar(0.92 + r() * 0.14));
      }
      const gum = new THREE.TorusGeometry(0.19, 0.045, 5, 14, Math.PI);
      soup.add(gum, mat4([0, up > 0 ? -0.565 : -0.79, 0.52], [Math.PI / 2, 0, 0], [1.05, 1, 1.1]), () => new THREE.Color(0.32, 0.09, 0.08));
    }
    lower.add(new THREE.SphereGeometry(1, 9, 6), mat4([0, -0.795, 0.47], [0.1, 0, 0], [0.13, 0.05, 0.2]), () => new THREE.Color(0.38, 0.1, 0.1));
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), new THREE.MeshBasicMaterial({ color: '#070202', side: THREE.BackSide }));
    back.position.set(0, -0.68, 0.46);
    back.scale.set(0.9, 0.9, 0.85);
    this.skull.add(back, new THREE.Mesh(upper.geo(), matte({ roughness: 0.35 })));
    const lm = new THREE.Mesh(lower.geo(), matte({ roughness: 0.35 }));
    this.skull.add(lm);
    this.lower.push({ mesh: lm, rest: Float32Array.from(lm.geometry.getAttribute('position').array) });
  }

  private buildEars(sdf: (x: number, y: number, z: number) => number): void {
    const b = new Soup();
    const skin = lin(this.p.skin);
    for (const s of [-1, 1]) {
      let x = 1.4;
      while (sdf(x, -0.12, -0.08) > 0.002 && x > 0.3) x -= 0.004;
      // hélice (fora), anti-hélice e concha: três anéis em altura diferente
      const ring = (k: number, out: number, tone: number) =>
        Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          const w = 0.13 * k * (Math.sin(a) < 0 ? 0.72 + 0.28 * Math.abs(Math.cos(a)) : 1);
          const zz = -0.1 - Math.cos(a) * w;
          return { p: [s * (x + out + 0.05 * (1 - Math.cos(a - Math.PI))), -0.1 + Math.sin(a) * 0.24 * k, zz] as P3, tone };
        });
      const rings = [ring(0.8, -0.03, 0.7), ring(1, 0.05, 1), ring(0.86, 0.075, 1.05), ring(0.68, 0.03, 0.6), ring(0.52, 0.045, 0.85), ring(0.3, -0.02, 0.4)];
      for (let k = 0; k + 1 < rings.length; k++)
        for (let i = 0; i < 12; i++) {
          const j = (i + 1) % 12;
          const [A, B] = [rings[k]!, rings[k + 1]!];
          const c = skin.clone().multiplyScalar(Math.min(1, A[i]!.tone * 0.5 + B[i]!.tone * 0.5));
          c.g *= 0.84;
          c.b *= 0.8;
          b.quad(A[i]!.p, B[i]!.p, B[j]!.p, A[j]!.p, c);
        }
    }
    this.skull.add(new THREE.Mesh(b.geo(), matte({ roughness: 0.6 })));
  }

  private buildHelmet(): void {
    const b = new Soup();
    const paintIt = camo(this.p);
    const H = 14;
    // casco: contorno próprio, mais baixo atrás e nas orelhas, com a aba saliente na frente
    const at = (a: number, v: number): P3 => {
      const front = Math.cos(a);
      const brim = 0.36 - 0.42 * smooth(0.25, -0.35, front) + 0.05 * smooth(0.6, 1, front);
      const top = 1.34;
      const t = v;
      const y = brim + (top - brim) * Math.sin((t * Math.PI) / 2);
      const r = Math.cos((t * Math.PI) / 2) ** 0.62;
      const lip = v === 0 ? 0.045 : 0;
      return [Math.sin(a) * (0.9 + lip) * r, y, -0.1 + front * (1.08 + lip + 0.04 * smooth(0.5, 1, front)) * r];
    };
    const V = [0, 0.08, 0.3, 0.52, 0.72, 0.88, 1];
    for (let k = 0; k + 1 < V.length; k++)
      for (let i = 0; i < H * 2; i++) {
        const o = k % 2 ? 0.5 : 0;
        const o2 = k % 2 ? 0 : 0.5;
        const A = (j: number) => at(((j + o) / (H * 2)) * Math.PI * 2, V[k]!);
        const B = (j: number) => at(((j + o2) / (H * 2)) * Math.PI * 2, V[k + 1]!);
        const f = (q: P3, w: P3, e: P3) => b.tri(q, w, e, paintIt([(q[0] + w[0] + e[0]) / 3, (q[1] + w[1] + e[1]) / 3, (q[2] + w[2] + e[2]) / 3]).multiplyScalar(k ? 1 : 0.7));
        if (o) {
          f(A(i), A(i + 1), B(i + 1));
          f(A(i), B(i + 1), B(i));
        } else {
          f(A(i), A(i + 1), B(i));
          f(A(i + 1), B(i + 1), B(i));
        }
      }
    const hw = new THREE.Color(0.035, 0.038, 0.04);
    const cloth = lin(this.p.camo[2]);
    // elástico da capa, suporte da visão noturna e trilhos
    for (let i = 0; i < 28; i++) {
      const [a, c] = [(i / 28) * Math.PI * 2, ((i + 1) / 28) * Math.PI * 2];
      const P = (g: number, v: number): P3 => {
        const q = at(g, v);
        return [q[0] * 1.022, q[1], (q[2] + 0.1) * 1.022 - 0.1];
      };
      b.quad(P(a, 0.2), P(c, 0.2), P(c, 0.27), P(a, 0.27), cloth.clone().multiplyScalar(i % 7 === 3 ? 0.35 : 0.62));
    }
    b.add(new THREE.BoxGeometry(0.3, 0.24, 0.07, 1, 1), mat4([0, 0.82, 0.965], [-0.42, 0, 0]), () => hw);
    b.add(new THREE.CylinderGeometry(0.075, 0.09, 0.06, 6), mat4([0, 0.84, 1.02], [Math.PI / 2 - 0.42, 0, 0]), () => hw.clone().multiplyScalar(1.8));
    b.add(new THREE.BoxGeometry(0.12, 0.1, 0.06), mat4([0, 0.7, 1.04], [-0.3, 0, 0]), () => hw);
    for (const s of [-1, 1]) {
      b.add(new THREE.BoxGeometry(0.05, 0.09, 0.62), mat4([s * 0.9, 0.55, -0.12], [0, 0, s * 0.18]), () => hw);
      b.add(new THREE.BoxGeometry(0.035, 0.05, 0.5), mat4([s * 0.93, 0.55, -0.12], [0, 0, s * 0.18]), () => hw.clone().multiplyScalar(2.2));
    }
    this.skull.add(new THREE.Mesh(b.geo(), matte({ roughness: 0.9 })));

    // jugular: segue o maxilar, então também abre com a boca
    const pts: Pt[] = [];
    const idx: number[] = [];
    const cols: THREE.Color[] = [];
    const strap = new THREE.Color(0.05, 0.048, 0.036);
    const path: P3[] = [[0.83, 0.12, 0.1], [0.76, -0.15, 0.2], [0.68, -0.45, 0.3], [0.52, -0.8, 0.46], [0.3, -1.1, 0.68], [0.12, -1.215, 0.79], [0, -1.225, 0.82]]; // prettier-ignore
    const full = [...path, ...path.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z] as P3)];
    for (const [k, q] of full.entries()) {
      const w = k > 3 && k < 9 ? 0.055 : 0.034;
      const tuck = k > 3 && k < 9;
      pts.push({ p: [q[0] * 1.0, q[1] + (tuck ? 0 : 0.012), q[2] + (tuck ? w : w)], lid: 0, lip: 0, red: 0 }, { p: [q[0] * (tuck ? 0.97 : 1), q[1] - 0.012, q[2] - w], lid: 0, lip: 0, red: 0 });
      if (!k) continue;
      const i = k * 2;
      idx.push(i - 2, i - 1, i, i - 1, i + 1, i);
      cols.push(strap, strap.clone().multiplyScalar(1.25));
    }
    // espessura da fita: a mesma faixa, de lado
    const at0 = pts.length;
    for (const [k, q] of full.entries()) {
      const u = 1 + 0.028 / Math.max(0.3, Math.hypot(q[0], q[1] + 0.3));
      for (const e of [u, 2 - u]) pts.push({ p: [q[0] * e, (q[1] + 0.3) * e - 0.3, q[2]], lid: 0, lip: 0, red: 0 });
      if (!k) continue;
      const i = at0 + k * 2;
      idx.push(i - 2, i - 1, i, i - 1, i + 1, i);
      cols.push(strap, strap.clone().multiplyScalar(0.8));
    }
    this.addTuft(pts, idx, cols);
  }

  /** Gola, ombros e colete: ficam parados enquanto a cabeça gira. */
  private buildBody(): void {
    const b = new Soup();
    const paintIt = camo(this.p);
    const web = lin(this.p.camo[2]);
    const loft = (rows: { y: number; rx: number; rz: number; z: number; d?: number }[], S: number, col: (q: P3) => THREE.Color, pow = 1) => {
      const P = (k: number, i: number): P3 => {
        const q = rows[k]!;
        const a = ((i + (k % 2) * 0.5) / S) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const w = Math.sin(a * 3 + k) * (q.d ?? 0.02);
        return [Math.sign(s) * Math.abs(s) ** pow * (q.rx + w), q.y + Math.max(0, -c) * 0.12, q.z + Math.sign(c) * Math.abs(c) ** pow * (q.rz + w)];
      };
      const mid = (x: P3, y: P3, z: P3): P3 => [(x[0] + y[0] + z[0]) / 3, (x[1] + y[1] + z[1]) / 3, (x[2] + y[2] + z[2]) / 3];
      for (let k = 0; k + 1 < rows.length; k++)
        for (let i = 0; i < S; i++) {
          const [A, B, C, D] = [P(k, i), P(k, i + 1), P(k + 1, i), P(k + 1, i + 1)];
          const T: [P3, P3, P3][] = k % 2 ? [[A, B, D], [A, D, C]] : [[A, B, C], [B, D, C]]; // prettier-ignore
          for (const t of T) b.tri(...t, col(mid(...t)));
        }
    };
    // camiseta, gola e tronco
    loft([{ y: -1.5, rx: 0.56, rz: 0.52, z: -0.28, d: 0.01 }, { y: -1.66, rx: 0.6, rz: 0.57, z: -0.27, d: 0.012 }, { y: -2.1, rx: 0.68, rz: 0.62, z: -0.2 }], 16, () => new THREE.Color(0.07, 0.072, 0.05)); // prettier-ignore
    loft([{ y: -1.62, rx: 0.6, rz: 0.56, z: -0.32 }, { y: -1.44, rx: 0.7, rz: 0.68, z: -0.27, d: 0.03 }, { y: -1.68, rx: 0.78, rz: 0.76, z: -0.24, d: 0.035 }, { y: -1.96, rx: 0.95, rz: 0.84, z: -0.2, d: 0.03 }], 18, paintIt); // prettier-ignore
    loft([{ y: -1.8, rx: 0.85, rz: 0.72, z: -0.25 }, { y: -2.0, rx: 1.45, rz: 0.86, z: -0.24, d: 0.04 }, { y: -2.3, rx: 2.05, rz: 0.98, z: -0.22, d: 0.05 }, { y: -2.9, rx: 2.35, rz: 1.1, z: -0.2, d: 0.06 }, { y: -4.6, rx: 2.3, rz: 1.12, z: -0.2, d: 0.05 }], 22, paintIt, 0.85); // prettier-ignore
    const vest = (q: P3) => paintIt([q[0] * 1.3 + 4, q[1] * 1.3, q[2]]).multiplyScalar(0.72);
    // placa do colete, alças e bolsas
    const plate = (w: number, h: number, d: number, m: THREE.Matrix4, c: (q: P3) => THREE.Color) => {
      const g = new THREE.CylinderGeometry(1, 1.06, 1, 8, 1);
      g.rotateY(Math.PI / 8);
      g.rotateX(Math.PI / 2);
      b.add(g, m.clone().multiply(mat4([0, 0, 0], [0, 0, 0], [w * 0.54, h * 0.54, d])), c);
    };
    plate(2.0, 2.4, 0.3, mat4([0, -3.55, 0.98], [-0.1, 0, 0]), vest);
    for (const s of [-1, 1]) {
      plate(0.52, 1.5, 0.12, mat4([s * 0.98, -2.42, 0.55], [-0.98, s * 0.14, 0]), vest);
      plate(0.4, 0.34, 0.12, mat4([s * 0.9, -2.72, 1.02], [-0.3, 0, 0]), () => new THREE.Color(0.03, 0.032, 0.033));
      b.add(new THREE.BoxGeometry(0.46, 0.09, 0.05), mat4([s * 0.98, -2.2, 0.62], [-0.9, 0, 0]), () => web.clone().multiplyScalar(0.5));
    }
    for (let i = 0; i < 4; i++) b.add(new THREE.BoxGeometry(1.7, 0.075, 0.04), mat4([0, -2.98 - i * 0.24, 1.17 + i * 0.022], [-0.1, 0, 0]), () => web.clone().multiplyScalar(0.5));
    // fone no ombro, com o fio
    b.add(new THREE.BoxGeometry(0.2, 0.34, 0.13), mat4([-0.98, -2.42, 0.92], [-0.6, 0.1, 0.12]), () => new THREE.Color(0.022, 0.023, 0.025));
    const body = new THREE.Mesh(b.geo(), matte({ roughness: 0.93 }));
    body.position.set(0, 0.1, 0.02);
    this.body = body;
    this.root.add(body);
  }

  /** Aplica a pose: pele, tufos, olhos, dentes e a cor pelo sangue (faceta apertada escurece e avermelha; esticada clareia). */
  pose(pose: Pose, turn: THREE.Euler, breath: number): void {
    this.skull.position.set(0, -0.9, -0.25);
    this.skull.rotation.copy(turn);
    this.skull.updateMatrix();
    this.skull.position.add(new THREE.Vector3(0, 0.9, 0.25).applyEuler(turn));
    this.body.position.y = 0.1 + breath * 0.02;
    const v = this.ride.update(pose);
    // a base do pescoço fica presa na gola enquanto a cabeça gira
    const inv = new THREE.Matrix4().compose(this.skull.position, new THREE.Quaternion().setFromEuler(turn), new THREE.Vector3(1, 1, 1)).invert();
    const q = new THREE.Vector3();
    const n = this.neckPin.length;
    for (let i = 0; i < n; i++) {
      const w = this.neckPin[i]!;
      if (!w) continue;
      const o = i * 3;
      q.set(v[o]!, v[o + 1]!, v[o + 2]!).applyMatrix4(inv);
      v[o] = v[o]! + (q.x - v[o]!) * w;
      v[o + 1] = v[o + 1]! + (q.y - v[o + 1]!) * w;
      v[o + 2] = v[o + 2]! + (q.z - v[o + 2]!) * w;
    }
    this.tension.fill(0);
    const W = this.wire.geometry.getAttribute('position').array as Float32Array;
    this.edges.forEach((e, i) => {
      const [a, b] = [e.a * 3, e.b * 3];
      const l = Math.hypot(v[a]! - v[b]!, v[a + 1]! - v[b + 1]!, v[a + 2]! - v[b + 2]!);
      const t = Math.max(-0.6, Math.min(0.6, l / e.l - 1));
      this.tension[e.a]! += t / this.mid[e.a]!;
      this.tension[e.b]! += t / this.mid[e.b]!;
      for (let k = 0; k < 3; k++) {
        W[i * 6 + k] = v[a + k]! + (k === 2 ? 0.004 : 0);
        W[i * 6 + 3 + k] = v[b + k]! + (k === 2 ? 0.004 : 0);
      }
    });
    this.wire.geometry.getAttribute('position').needsUpdate = true;
    const N = this.norm.fill(0);
    const g = this.skin.geometry;
    const P = g.getAttribute('position').array as Float32Array;
    const Q = g.getAttribute('normal').array as Float32Array;
    const C = g.getAttribute('color').array as Float32Array;
    for (const [a, b, c] of this.tris as [number, number, number][]) {
      const [i, j, k] = [a * 3, b * 3, c * 3];
      const [ux, uy, uz] = [v[j]! - v[i]!, v[j + 1]! - v[i + 1]!, v[j + 2]! - v[i + 2]!];
      const [wx, wy, wz] = [v[k]! - v[i]!, v[k + 1]! - v[i + 1]!, v[k + 2]! - v[i + 2]!];
      const nn = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
      for (const o of [i, j, k]) for (let d = 0; d < 3; d++) N[o + d]! += nn[d]!;
    }
    let o = 0;
    for (const t of this.tris) {
      let [r, gg, b, ten] = [0, 0, 0, 0];
      for (const i of t) {
        r += this.base[i * 3]! / 3;
        gg += this.base[i * 3 + 1]! / 3;
        b += this.base[i * 3 + 2]! / 3;
        ten += this.tension[i]! / 3;
      }
      const squeeze = Math.min(0.5, Math.max(0, -ten) * 1.5);
      const pull = Math.min(0.3, Math.max(0, ten) * 0.6);
      for (const i of t) {
        for (let d = 0; d < 3; d++) {
          P[o + d] = v[i * 3 + d]!;
          Q[o + d] = N[i * 3 + d]!;
        }
        // metade a cor da face, metade a do vértice: a faceta aparece sem virar mosaico
        const m = 0.5;
        C[o] = (r * m + this.base[i * 3]! * (1 - m)) * (1 - squeeze * 0.75 + pull * 0.1);
        C[o + 1] = (gg * m + this.base[i * 3 + 1]! * (1 - m)) * (1 - squeeze * 1.15 + pull * 0.32);
        C[o + 2] = (b * m + this.base[i * 3 + 2]! * (1 - m)) * (1 - squeeze * 1.15 + pull * 0.34);
        o += 3;
      }
    }
    for (const k of ['position', 'normal', 'color']) g.getAttribute(k).needsUpdate = true;

    for (const t of this.tuft) {
      const w = t.ride.update(pose);
      const a = t.mesh.geometry.getAttribute('position');
      t.idx.forEach((i, k) => a.setXYZ(k, w[i * 3]!, w[i * 3 + 1]!, w[i * 3 + 2]!));
      a.needsUpdate = true;
      t.mesh.geometry.computeVertexNormals();
    }
    for (const e of this.eyes) {
      e.ball.rotation.set(-pose.gaze[1], pose.gaze[0] - e.s * 0.035, 0);
      e.ball.updateMatrix();
      // sombra da pálpebra no olho
      const a = e.ball.geometry.getAttribute('position');
      const c = e.ball.geometry.getAttribute('color');
      const lidY = 0.055 * (1 - pose.blink) + 0.02 * pose.wide + Math.sin(pose.gaze[1]) * 0.08;
      for (let i = 0; i < a.count; i++) {
        q.fromBufferAttribute(a, i).applyEuler(e.ball.rotation);
        const k = 0.3 + 0.7 * smooth(lidY + 0.012, lidY - 0.05, q.y) * smooth(0.15, 0.075, Math.abs(q.x));
        c.setXYZ(i, e.base[i * 3]! * k, e.base[i * 3 + 1]! * k, e.base[i * 3 + 2]! * k);
      }
      c.needsUpdate = true;
    }
    for (const l of this.lower) {
      const a = l.mesh.geometry.getAttribute('position').array as Float32Array;
      a.set(l.rest);
      for (let i = 0; i < a.length; i += 3) jawMove(a, i, pose.jaw, pose.jawSide);
      l.mesh.geometry.getAttribute('position').needsUpdate = true;
      l.mesh.geometry.computeVertexNormals();
    }
  }
}
