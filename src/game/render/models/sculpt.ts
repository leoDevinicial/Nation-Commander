import * as THREE from 'three';
import { modelDetail } from './kit.ts';

/**
 * Ferramentas de escultura (formas lisas, sombreamento suave), comuns às estátuas dos fundadores e aos soldados:
 * tubo orgânico de raio variável e seção elíptica (`tubeGeo`) e junção de geometrias mantendo as normais (`mergeAll`).
 * Saíram de `statues.ts` em 13/12, sem mudar nada no resultado.
 */

type V3 = [number, number, number];
const v3 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);

/** Mais segmentos nos detalhes Ultra e Ultra+ (a forma é a mesma; só fica mais lisa). */
export function lod(n: number): number {
  const d = modelDetail();
  return d === 'cinematic' ? Math.round(n * 2) : d === 'ultra' ? Math.round(n * 1.5) : n;
}

/** Raio ao longo do tubo: valor fixo, lista (interpolada por igual de 0 a 1, suavizada) ou função de t. */
export type Radius = number | number[] | ((t: number) => number);
export function radiusFn(r: Radius): (t: number) => number {
  if (typeof r === 'function') return r;
  if (typeof r === 'number') return () => r;
  if (r.length === 1) return () => r[0]!;
  return (t) => {
    const n = r.length - 1;
    const x = Math.min(n, Math.max(0, t * n));
    const i = Math.min(n - 1, Math.floor(x));
    const f = x - i;
    const s = f * f * (3 - 2 * f); // músculo arredondado, não cones emendados
    return r[i]! * (1 - s) + r[i + 1]! * s;
  };
}

export interface TubeOpts {
  /** Segmentos em volta (padrão 7; mais no Ultra). */
  radial?: number;
  /** Segmentos ao longo. */
  steps?: number;
  /** Escala da seção: [na direção de `ref`, na perpendicular]. */
  ell?: [number, number];
  /** Direção de referência da seção (padrão: frente, +z). */
  ref?: V3;
  /** Tampas nas pontas (padrão: sim). */
  caps?: boolean;
}

/** Junta geometrias (com ou sem índice) numa só, sem índice, mantendo as normais de cada uma. */
export function mergeAll(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map((p) => {
    const q = p.index ? p.toNonIndexed() : p;
    if (!q.getAttribute('normal')) q.computeVertexNormals();
    return q;
  });
  const n = flat.reduce((s, p) => s + p.getAttribute('position').count, 0);
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  let o = 0;
  for (const p of flat) {
    pos.set(p.getAttribute('position').array as Float32Array, o * 3);
    nor.set(p.getAttribute('normal').array as Float32Array, o * 3);
    o += p.getAttribute('position').count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

/**
 * Tubo orgânico: passa suavemente pelos pontos, com raio variável e seção elíptica. Serve para tronco, braço, perna,
 * pescoço e cauda do cavalo, mecha, cordão. Sombreamento suave (normais por vértice).
 */
export function tubeGeo(pts: V3[], radius: Radius, o: TubeOpts = {}): THREE.BufferGeometry {
  const path: THREE.Curve<THREE.Vector3> = pts.length > 2 ? new THREE.CatmullRomCurve3(pts.map(v3), false, 'centripetal') : new THREE.LineCurve3(v3(pts[0]!), v3(pts[1]!));
  const steps = o.steps ?? lod(Math.max(2, (pts.length - 1) * 3));
  const radial = o.radial ?? lod(7);
  const rf = radiusFn(radius);
  const [ex, ey] = o.ell ?? [1, 1];
  const ref = v3(o.ref ?? [0, 0, 1]);
  const pos: number[] = [];
  const rings: THREE.Vector3[][] = [];
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    path.getPointAt(t, P);
    path.getTangentAt(t, T).normalize();
    N.copy(ref).addScaledVector(T, -ref.dot(T));
    if (N.lengthSq() < 1e-6) N.set(1, 0, 0).addScaledVector(T, -T.x);
    N.normalize();
    B.crossVectors(T, N);
    const r = Math.max(1e-4, rf(t));
    const ring: THREE.Vector3[] = [];
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const v = P.clone()
        .addScaledVector(N, Math.cos(a) * r * ex)
        .addScaledVector(B, Math.sin(a) * r * ey);
      ring.push(v);
      pos.push(v.x, v.y, v.z);
    }
    rings.push(ring);
  }
  const idx: number[] = [];
  for (let s = 0; s < steps; s++)
    for (let k = 0; k < radial; k++) {
      const a = s * radial + k;
      const b = s * radial + ((k + 1) % radial);
      const c = a + radial;
      const d = b + radial;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (o.caps === false) return g;
  // tampas com vértices próprios (borda nítida, normal reta)
  const parts = [g];
  for (const end of [0, steps]) {
    const ring = rings[end]!;
    const c = ring.reduce((acc, v) => acc.add(v), new THREE.Vector3()).multiplyScalar(1 / ring.length);
    const cp: number[] = [c.x, c.y, c.z];
    for (const v of ring) cp.push(v.x, v.y, v.z);
    const ci: number[] = [];
    for (let k = 0; k < radial; k++) {
      const a = 1 + k;
      const b = 1 + ((k + 1) % radial);
      if (end === 0) ci.push(0, b, a);
      else ci.push(0, a, b);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
    cg.setIndex(ci);
    cg.computeVertexNormals();
    parts.push(cg);
  }
  return mergeAll(parts);
}
