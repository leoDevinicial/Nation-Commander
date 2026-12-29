/**
 * Protótipo (29/12): rosto facetado com músculos. Não é importado pelo jogo.
 * 1 unidade = 10 cm; olhos em y = 0; frente = +z; direita da imagem = +x.
 * A forma nasce de um volume (soma suave de elipsoides e cápsulas); a malha tem anéis em volta dos olhos e da boca e é assentada nesse volume.
 */
export type P3 = [number, number, number];
export type P2 = [number, number];

export interface Persona {
  seed: number;
  skin: string;
  lip: string;
  hair: string;
  iris: [string, string];
  beard: number;
  jaw: number;
  chin: number;
  nose: number;
  noseW: number;
  brow: number;
  lips: number;
  cheek: number;
  age: number;
  camo: [string, string, string, string];
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const rng = (s: number) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const smin = (a: number, b: number, k: number) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k);
  return b + (a - b) * h - k * h * (1 - h);
};
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
const ell = (x: number, y: number, z: number, c: P3, r: P3) => {
  const px = (x - c[0]) / r[0];
  const py = (y - c[1]) / r[1];
  const pz = (z - c[2]) / r[2];
  const k = Math.hypot(px, py, pz);
  const g = Math.hypot(px / r[0], py / r[1], pz / r[2]);
  return g < 1e-6 ? -Math.min(...r) : (k * (k - 1)) / g;
};
const cap = (x: number, y: number, z: number, a: P3, b: P3, ra: number, rb: number) => {
  const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2));
  return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - (ra + (rb - ra) * t);
};

export const EYE: P3 = [0.315, 0, 0.665];
export const EYE_R = 0.132;
const MOUTH_Y = -0.665;

/** Volume da cabeça (x já em módulo: o rosto é simétrico; a assimetria entra depois). */
export function headSdf(p: Persona) {
  return (x0: number, y: number, z: number): number => {
    const x = Math.abs(x0);
    let d = ell(x, y, z, [0, 0.34, -0.12], [0.76, 0.88, 0.96]);
    d = smin(d, ell(x, y, z, [0, -0.32, 0.2], [0.63 + p.cheek * 0.02, 0.8, 0.65]), 0.2);
    d = smin(d, cap(x, y, z, [0.54 * p.jaw, -0.62, 0.06], [0.14, -0.99 * p.chin, 0.68], 0.15, 0.13), 0.2);
    d = smin(d, ell(x, y, z, [0, -1.0 * p.chin, 0.77], [0.2 * p.jaw, 0.15, 0.13]), 0.14);
    d = smin(d, ell(x, y, z, [0.42, -0.27, 0.52], [0.19, 0.13, 0.19 + p.cheek * 0.02]), 0.2);
    d = smin(d, cap(x, y, z, [0.1, 0.2, 0.82], [0.45, 0.235, 0.63], 0.09 * p.brow, 0.07 * p.brow), 0.1);
    // órbita, com a pálpebra assentada no olho
    d = smax(d, -ell(x, y, z, [0.31, 0.015, 0.94], [0.2, 0.125, 0.17]), 0.09);
    d = smin(d, Math.hypot(x - EYE[0], y - EYE[1], z - EYE[2]) - (EYE_R + 0.028), 0.05);
    // nariz
    const w = p.noseW;
    d = smin(d, cap(x, y, z, [0, 0.12, 0.83], [0, -0.27, 0.93 + 0.07 * p.nose], 0.06 * w, 0.082 * w), 0.1);
    d = smin(d, ell(x, y, z, [0, -0.32, 0.955 + 0.07 * p.nose], [0.092 * w, 0.078, 0.085]), 0.06);
    d = smin(d, ell(x, y, z, [0.112 * w, -0.355, 0.92 + 0.02 * p.nose], [0.062, 0.062, 0.09]), 0.05);
    d = smax(d, -ell(x, y, z, [0.055 * w, -0.43, 0.95 + 0.03 * p.nose], [0.03, 0.045, 0.045]), 0.02);
    // boca: volume dos dentes e os dois lábios
    d = smin(d, ell(x, y, z, [0, -0.64, 0.71], [0.3, 0.21, 0.2]), 0.14);
    d = smin(d, cap(x, y, z, [0.035, -0.616, 0.892], [0.2, MOUTH_Y + 0.012, 0.8], 0.04 * p.lips, 0.018), 0.035);
    d = smin(d, cap(x, y, z, [0, -0.725, 0.882], [0.18, MOUTH_Y - 0.03, 0.8], 0.05 * p.lips, 0.02), 0.035);
    d = smax(d, -cap(x, y, z, [0, -0.83, 1.0], [0.1, -0.82, 0.95], 0.05, 0.03), 0.06);
    // idade: sulco do nariz ao canto da boca e têmpora funda
    if (p.age > 0) d = smax(d, -cap(x, y, z, [0.19, -0.42, 0.98], [0.315, -0.66, 0.84], 0.028 * p.age, 0.026 * p.age), 0.05);
    d = smax(d, -ell(x, y, z, [0.86, 0.12, 0.42], [0.16, 0.22, 0.26]), 0.12);
    d = smax(d, -ell(x, y, z, [0.66, -0.58, 0.55], [0.14, 0.2, 0.22]), 0.14);
    // pescoço com os tendões
    d = smin(d, cap(x, y, z, [0, -0.5, -0.2], [0, -2.2, -0.36], 0.47, 0.52), 0.12);
    d = smin(d, cap(x, y, z, [0.5, -0.5, -0.12], [0.1, -1.95, 0.14], 0.09, 0.08), 0.08);
    return d;
  };
}
type Sdf = ReturnType<typeof headSdf>;

export const gradOf = (f: Sdf, p: P3, e = 0.012): P3 => {
  const g: P3 = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)];
  const l = Math.hypot(...g) || 1;
  return [g[0] / l, g[1] / l, g[2] / l];
};

function march(f: Sdf, o: P3, d: P3, far: number): P3 {
  let t = 0;
  for (let i = 0; i < 90; i++) {
    const v = f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t);
    if (v < 0.0006) break;
    t += Math.max(v * 0.6, 0.0006);
    if (t > far) break;
  }
  return [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
}
const frontAt = (f: Sdf, x: number, y: number): P3 => march(f, [x, y, 1.6], [0, 0, -1], 2.4);

function delaunay(pts: P2[]): number[][] {
  const n = pts.length;
  const all: P2[] = [...pts, [-60, -50], [60, -50], [0, 90]];
  let tris: { t: number[]; c: P2; r: number }[] = [];
  const mk = (a: number, b: number, c: number) => {
    const [A, B, C] = [all[a]!, all[b]!, all[c]!];
    const D = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1])) || 1e-12;
    const [a2, b2, c2] = [A[0] ** 2 + A[1] ** 2, B[0] ** 2 + B[1] ** 2, C[0] ** 2 + C[1] ** 2];
    const o: P2 = [(a2 * (B[1] - C[1]) + b2 * (C[1] - A[1]) + c2 * (A[1] - B[1])) / D, (a2 * (C[0] - B[0]) + b2 * (A[0] - C[0]) + c2 * (B[0] - A[0])) / D];
    return { t: D > 0 ? [a, b, c] : [a, c, b], c: o, r: (A[0] - o[0]) ** 2 + (A[1] - o[1]) ** 2 };
  };
  tris.push(mk(n, n + 1, n + 2));
  for (let i = 0; i < n; i++) {
    const p = all[i]!;
    const edges = new Map<string, [number, number]>();
    const keep: typeof tris = [];
    for (const t of tris) {
      if ((p[0] - t.c[0]) ** 2 + (p[1] - t.c[1]) ** 2 >= t.r - 1e-11) {
        keep.push(t);
        continue;
      }
      for (let k = 0; k < 3; k++) {
        const a = t.t[k]!;
        const b = t.t[(k + 1) % 3]!;
        if (!edges.delete(`${b},${a}`)) edges.set(`${a},${b}`, [a, b]);
      }
    }
    for (const [a, b] of edges.values()) keep.push(mk(a, b, i));
    tris = keep;
  }
  return tris.filter((t) => t.t.every((i) => i < n)).map((t) => t.t);
}

const inside = (p: P2, poly: P2[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};

/** Abertura do olho: borda de cima e de baixo em função de x (módulo). */
const IN_X = 0.178;
const OUT_X = 0.462;
const lidT = (x: number) => clamp((x - IN_X) / (OUT_X - IN_X));
const axisY = (x: number) => -0.022 + 0.04 * lidT(x);
export const lidUp = (x: number) => axisY(x) + 0.064 * Math.sin(Math.PI * Math.pow(lidT(x), 0.82)) ** 0.8;
export const lidLow = (x: number) => axisY(x) - 0.052 * Math.sin(Math.PI * Math.pow(lidT(x), 1.2)) ** 0.85;

const MOUTH_W = 0.232;
/** Encontro dos lábios. */
const seam = (x: number) => MOUTH_Y + 0.008 * Math.cos((x / MOUTH_W) * Math.PI * 1.5) - 0.004;

export interface Pt {
  p: P3;
  /** Anel do olho: 1 na borda da pálpebra, cresce para fora; >0 em cima, <0 embaixo. */
  lid: number;
  /** Lábio: +1 em cima, -1 embaixo, 0 fora ou no canto. */
  lip: number;
  /** Quanto do vermelho dos lábios. */
  red: number;
  inner?: number;
}

interface Seed extends Pt {
  uv: P2;
}

const angles = (p: P3): P2 => [Math.atan2(p[0], p[2]), Math.atan2(p[1], Math.hypot(p[0], p[2]))];

export interface FaceMesh {
  pts: Pt[];
  tris: number[][];
  /** Borda das pálpebras (cima e baixo, de dentro para fora), por lado. */
  rims: { up: number[]; low: number[] }[];
}

export function buildFace(persona: Persona): FaceMesh & { sdf: Sdf } {
  const f = headSdf(persona);
  const seeds: Seed[] = [];
  const add = (p: P3, o: Partial<Pt> = {}): number => {
    const uv = angles(p);
    // na malha plana a boca fica aberta: os dois lábios não se misturam na triangulação
    const near = Math.exp(-Math.abs(p[1] - MOUTH_Y) / 0.13) * clamp(1 - (p[0] / MOUTH_W) ** 2) ** 0.6;
    const side = o.lip || Math.sign(p[1] - seam(p[0]));
    if (p[2] > 0.5) uv[1] += side * 0.075 * near;
    seeds.push({ p, lid: 0, lip: 0, red: 0, ...o, uv });
    return seeds.length - 1;
  };
  // olhos: borda, margem, prega e dois anéis de apoio
  const N = 8;
  const rimUp: number[] = [];
  const rimLow: number[] = [];
  const eyeC: P2 = [(IN_X + OUT_X) / 2, 0];
  for (const [ring, k] of [1, 1.28, 1.66, 2.15].entries())
    for (const s of [1, -1])
      for (let i = s > 0 ? 0 : 1; i <= (s > 0 ? N : N - 1); i++) {
        const t = i / N;
        const x0 = IN_X + (OUT_X - IN_X) * (0.5 - 0.5 * Math.cos(Math.PI * t));
        const y0 = s > 0 ? lidUp(x0) : lidLow(x0);
        const kx = 1 + (k - 1) * 0.42;
        const x = eyeC[0] + (x0 - eyeC[0]) * kx + (ring && i === 0 ? -0.004 * ring : 0);
        const y = y0 * k + s * (k - 1) * 0.028 * Math.sin(Math.PI * t);
        if (x < 0.075) continue;
        let p: P3;
        if (!ring) {
          const q = (EYE_R + 0.012) ** 2 - (x - EYE[0]) ** 2 - (y - EYE[1]) ** 2;
          p = [x, y, EYE[2] + Math.sqrt(Math.max(q, 0.0032))];
        } else p = frontAt(f, x, y);
        const id = add(p, { lid: s * k });
        if (!ring) (s > 0 ? rimUp : rimLow).push(id);
      }
  // boca: encontro dos lábios, contorno do vermelho e dois anéis
  const M = 6;
  const seamUp: number[] = [];
  const seamLow: number[] = [];
  const corner = add(frontAt(f, MOUTH_W, seam(MOUTH_W)), { red: 0.5 });
  for (const s of [1, -1])
    for (let i = 0; i < M; i++) {
      const x = MOUTH_W * Math.sin((i / M) * (Math.PI / 2));
      const e = Math.sqrt(1 - (x / MOUTH_W) ** 2);
      const p = frontAt(f, x, seam(x) - s * 0.0015);
      p[2] -= 0.012;
      (s > 0 ? seamUp : seamLow).push(add(p, { lip: s, red: 1 }));
      const bow = 0.088 * persona.lips * (1 - 0.55 * (x / MOUTH_W)) - 0.014 * Math.exp(-((x / 0.03) ** 2));
      const low = 0.112 * persona.lips * e ** 0.9;
      const out = seam(x) + (s > 0 ? bow * Math.max(e, 0.35) : -low);
      const mid = seam(x) + (out - seam(x)) * 0.52;
      add(frontAt(f, x, mid), { lip: s, red: 1 });
      add(frontAt(f, x * 1.02, out), { lip: s * 0.8, red: 0.55 });
      add(frontAt(f, x * 1.14, out + s * 0.045), { lip: s * 0.4 });
    }
  add(frontAt(f, 0.275, -0.665));
  add(frontAt(f, 0.27, -0.61));
  add(frontAt(f, 0.265, -0.72));
  // nariz: dorso, ponta, asa, narina
  const nw = persona.noseW;
  for (const [x, y] of [
    [0, 0.13], [0, 0.03], [0, -0.08], [0, -0.19], [0, -0.27], [0, -0.32], [0, -0.37],
    [0.05, 0.08], [0.052, -0.03], [0.055, -0.14], [0.06, -0.24], [0.052, -0.305], [0.048, -0.362],
    [0.105, -0.06], [0.11, -0.17], [0.115, -0.27], [0.1, -0.32], [0.14, -0.31], [0.165, -0.345], [0.15, -0.373], [0.205, -0.362], [0.1, -0.37],
  ] as P2[]) // prettier-ignore
    add(frontAt(f, x * (y < -0.2 ? nw : 1), y));
  // por baixo do nariz a malha segue o raio que sai do meio da cabeça
  for (const [x, a] of [[0, 0.42], [0.055, 0.425], [0.105, 0.425], [0.055, 0.465], [0, 0.48], [0.13, 0.46]] as P2[]) {
    const d: P3 = [x * nw, -Math.sin(a), Math.cos(a)];
    const l = Math.hypot(...d);
    add(march(f, [(d[0] / l) * 2.2, (d[1] / l) * 2.2, (d[2] / l) * 2.2], [-d[0] / l, -d[1] / l, -d[2] / l], 2.1));
  }
  // sobrancelha, testa e sulco
  for (const [x, y] of [[0, 0.24], [0.09, 0.2], [0.18, 0.21], [0.28, 0.235], [0.38, 0.235], [0.48, 0.19], [0, 0.33], [0.11, 0.31], [0.23, 0.33], [0.36, 0.33], [0.48, 0.29], [0.055, 0.265], [0.21, -0.46], [0.27, -0.53], [0.3, -0.6]] as P2[]) add(frontAt(f, x, y)); // prettier-ignore
  // o resto, por distância: mais fino perto de olhos, nariz e boca
  const r = rng(persona.seed);
  const want = (p: P3) => {
    if (p[2] < 0.15 || p[1] > 0.55 || p[1] < -1.25) return 0.22;
    const e = Math.min(Math.hypot(p[0] - 0.32, p[1]), Math.hypot(Math.max(0, p[0] - 0.15), p[1] + 0.62), Math.hypot(p[0], p[1] + 0.3));
    return 0.062 + 0.12 * smooth(0.16, 0.75, e);
  };
  const place = (th: number, ph: number, k: number) => {
    const d: P3 = [Math.sin(th) * Math.cos(ph), Math.sin(ph), Math.cos(th) * Math.cos(ph)];
    const p = march(f, [d[0] * 2.7, d[1] * 2.7, d[2] * 2.7], [-d[0], -d[1], -d[2]], 2.6);
    const uv: P2 = [th, ph];
    // nunca dentro da abertura dos olhos nem da boca
    if (p[2] > 0.5 && p[0] > IN_X - 0.03 && p[0] < OUT_X + 0.03 && p[1] < lidUp(p[0]) * 1.8 + 0.02 && p[1] > lidLow(p[0]) * 1.8 - 0.02) return;
    if (p[2] > 0.5 && p[0] < MOUTH_W + 0.02 && Math.abs(p[1] - MOUTH_Y) < 0.13) return;
    const w = want(p) * k;
    for (const s of seeds) if (Math.hypot(s.p[0] - p[0], s.p[1] - p[1], s.p[2] - p[2]) < w || Math.hypot(s.uv[0] - uv[0], s.uv[1] - uv[1]) < 0.028) return;
    add(p);
  };
  for (let i = 0; i <= 60; i++) for (const th of [0, Math.PI]) place(th, -1.42 + (i / 60) * 2.9, 0.95);
  for (let i = 0; i < 5200; i++) {
    const th = r() * Math.PI;
    if (th < 0.05 || th > Math.PI - 0.05) continue;
    place(th, Math.asin(clamp(-0.985 + r() * 1.98, -0.99, 0.995)), 1);
  }

  // triangula a metade, abre olho e boca e espelha
  const uv = seeds.map((s) => s.uv);
  const eyePoly = [...rimUp, ...[...rimLow].reverse()].map((i) => uv[i]!);
  const mouthPoly: P2[] = [...seamUp.map((i) => uv[i]!), uv[corner]!, ...[...seamLow].reverse().map((i) => uv[i]!)];
  const cen = (t: number[]): P2 => [(uv[t[0]!]![0] + uv[t[1]!]![0] + uv[t[2]!]![0]) / 3, (uv[t[0]!]![1] + uv[t[1]!]![1] + uv[t[2]!]![1]) / 3];
  const half = delaunay(uv).filter((t) => !inside(cen(t), eyePoly) && !inside(cen(t), mouthPoly));
  flipIn3d(half, seeds, uv);

  const pts: Pt[] = seeds.map(({ uv: _uv, ...s }) => s);
  const mirror = pts.map((p, i) => {
    if (Math.abs(p.p[0]) < 1e-6) return i;
    pts.push({ ...p, p: [-p.p[0], p.p[1], p.p[2]] });
    return pts.length - 1;
  });
  const tris = [...half, ...half.map(([a, b, c]) => [mirror[a!]!, mirror[c!]!, mirror[b!]!])].filter((t) => new Set(t).size === 3);

  const rims = [
    { up: rimUp, low: [rimUp[0]!, ...rimLow, rimUp[N]!] },
    { up: rimUp.map((i) => mirror[i]!), low: [rimUp[0]!, ...rimLow, rimUp[N]!].map((i) => mirror[i]!) },
  ];
  // espessura: a pálpebra e o lábio dobram para dentro
  const fold = (loop: number[], move: (p: P3) => P3, inner: number) => {
    const ids = loop.map((i) => {
      pts.push({ ...pts[i]!, p: move([...pts[i]!.p]), inner });
      return pts.length - 1;
    });
    return ids;
  };
  const skirt = (a: number[], b: number[], flip: boolean) => {
    for (let i = 0; i + 1 < a.length; i++) {
      const [p, q, s, t] = [a[i]!, a[i + 1]!, b[i]!, b[i + 1]!];
      if (flip) tris.push([p, q, s], [q, t, s]);
      else tris.push([p, s, q], [q, s, t]);
    }
  };
  for (const [side, rim] of rims.entries())
    for (const up of [true, false]) {
      const loop = up ? rim.up : rim.low;
      const back = fold(loop, (p) => [p[0], p[1] * (up ? 0.97 : 0.97), p[2] - 0.03], 1);
      skirt(loop, back, up === (side === 0));
    }
  for (const s of [1, -1]) {
    const h = s > 0 ? seamUp : seamLow;
    const loop = [corner, ...[...h].reverse(), ...h.slice(1).map((i) => mirror[i]!), mirror[corner]!];
    const b1 = fold(loop, (p) => [p[0] * 0.98, p[1] + s * 0.012, p[2] - 0.055], 2);
    const b2 = fold(loop, (p) => [p[0] * 0.95, p[1] + s * 0.05, p[2] - 0.13], 3);
    skirt(loop, b1, s < 0);
    skirt(b1, b2, s < 0);
  }
  return { pts, tris, rims, sdf: f };
}

/** Troca de aresta que melhora o menor ângulo no espaço: a triangulação plana deforma o nariz e o queixo. */
function flipIn3d(tris: number[][], s: Seed[], uv: P2[]): void {
  const minAngle = (a: number, b: number, c: number) => {
    const L = [a, b, c].map((i) => s[i]!.p);
    let best = 9;
    for (let k = 0; k < 3; k++) {
      const [p, q, w] = [L[k]!, L[(k + 1) % 3]!, L[(k + 2) % 3]!];
      const u: P3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const v: P3 = [w[0] - p[0], w[1] - p[1], w[2] - p[2]];
      best = Math.min(best, Math.acos(clamp((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1e-9), -1, 1)));
    }
    return best;
  };
  const area = (a: number, b: number, c: number) => (uv[b]![0] - uv[a]![0]) * (uv[c]![1] - uv[a]![1]) - (uv[c]![0] - uv[a]![0]) * (uv[b]![1] - uv[a]![1]);
  for (let pass = 0; pass < 8; pass++) {
    const owner = new Map<string, [number, number]>();
    tris.forEach((t, i) => t.forEach((a, k) => owner.set(`${a},${t[(k + 1) % 3]}`, [i, k])));
    const touched = new Set<number>();
    let n = 0;
    for (const [key, [i, k]] of owner) {
      const [a, b] = key.split(',').map(Number) as [number, number];
      const o = owner.get(`${b},${a}`);
      if (!o || a > b || touched.has(i) || touched.has(o[0])) continue;
      const c = tris[i]![(k + 2) % 3]!;
      const d = tris[o[0]]![(o[1] + 2) % 3]!;
      if (area(a, d, c) < 1e-7 || area(d, b, c) < 1e-7) continue;
      if (Math.min(minAngle(a, d, c), minAngle(d, b, c)) <= Math.min(minAngle(a, b, c), minAngle(b, a, d)) + 0.01) continue;
      tris[i] = [a, d, c];
      tris[o[0]] = [d, b, c];
      touched.add(i).add(o[0]);
      n++;
    }
    if (!n) break;
  }
}

// ------------------------------------------------------------------ músculos

export const MUSCLES = ['browIn', 'browOut', 'frown', 'squint', 'cheek', 'sneer', 'lipUp', 'smile', 'sad', 'stretch', 'lipDown', 'pucker', 'funnel', 'press', 'chin', 'flare', 'neck'] as const;
export type Muscle = (typeof MUSCLES)[number];
export interface Pose {
  m: Record<Muscle, number>;
  /** Diferença entre os lados, de -1 a 1. */
  skew: number;
  jaw: number;
  jawSide: number;
  blink: number;
  wide: number;
  gaze: P2;
}
export const restPose = (): Pose => ({ m: Object.fromEntries(MUSCLES.map((k) => [k, 0])) as Record<Muscle, number>, skew: 0, jaw: 0, jawSide: 0, blink: 0, wide: 0, gaze: [0, 0] });

/** Pontos que seguem os músculos: a pele, e também sobrancelhas, cílios e barba. */
export class Ride {
  readonly n: number;
  readonly rest: Float32Array;
  readonly out: Float32Array;
  private readonly d: Float32Array;
  private readonly jawW: Float32Array;
  private readonly lidW: Float32Array;
  private readonly corner: Float32Array;

  constructor(private readonly pts: readonly Pt[]) {
    const n = (this.n = pts.length);
    this.rest = new Float32Array(n * 3);
    this.out = new Float32Array(n * 3);
    this.d = new Float32Array(n * 3 * MUSCLES.length);
    this.jawW = new Float32Array(n);
    this.lidW = new Float32Array(n);
    this.corner = new Float32Array(n);
    pts.forEach((pt, i) => {
      this.rest.set(pt.p, i * 3);
      this.fields(pt).forEach((v, k) => this.d.set(v, (k * n + i) * 3));
      const [x0, y, z] = pt.p;
      const x = Math.abs(x0);
      const line = -0.25 + (MOUTH_Y + 0.25) * clamp(z / 0.85);
      const band = 0.012 + 0.2 * smooth(0.05, 0.5, x) + 0.16 * smooth(0.7, 0.2, z);
      let w = smooth(band, -band, y - line) * smooth(-0.15, 0.4, z) * smooth(-1.75, -1.15, y);
      if (pt.lip) w = w + ((pt.lip < 0 ? 1 : 0) - w) * Math.min(1, Math.abs(pt.lip) * 1.2) * smooth(MOUTH_W, MOUTH_W * 0.8, x);
      if (Math.abs(x - MOUTH_W) < 0.004 && Math.abs(y - MOUTH_Y) < 0.05) w = 0.42;
      this.jawW[i] = w;
      if (pt.lid) this.lidW[i] = smooth(2.1, 1.02, Math.abs(pt.lid)) * Math.sign(pt.lid);
    });
  }

  private fields({ p, lip, lid }: Pt): P3[] {
    const [x0, y, z] = p;
    const s = x0 < 0 ? -1 : 1;
    const x = Math.abs(x0);
    const g = (cx: number, cy: number, cz: number, r: number) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2 + ((z - cz) * 0.7) ** 2) / (r * r));
    const up = lip > 0 ? 1 : lip < 0 ? 0 : smooth(-0.02, 0.05, y - MOUTH_Y);
    const lips = g(0, MOUTH_Y, 0.9, 0.24);
    const cor = g(0.235, MOUTH_Y, 0.82, 0.14);
    const lidK = lid ? 0.35 : 1;
    const v = (a: number, b: number, c: number, k: number): P3 => [a * k, b * k, c * k];
    const sum = (...l: P3[]): P3 => l.reduce<P3>((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]);
    // rugas da testa: linhas alternadas que só aparecem quando a sobrancelha sobe
    const crease = Math.sin(((y - 0.2) / 0.13) * Math.PI) * smooth(0.2, 0.3, y) * smooth(0.6, 0.3, x) * (z > 0.4 ? 1 : 0);
    return [
      sum(v(0, 0.1, 0.012, g(0.13, 0.22, 0.88, 0.19) * lidK), v(0, 0, 0.022, crease)),
      sum(v(0, 0.1, 0, g(0.43, 0.23, 0.68, 0.2) * lidK), v(0, 0, 0.014, crease)),
      sum(v(-0.055 * s, -0.085, 0.03, g(0.15, 0.19, 0.88, 0.17) * lidK), v(0, -0.045, 0.01, g(0.4, 0.21, 0.72, 0.2) * lidK), v(0, 0, -0.035, g(0.035, 0.2, 0.93, 0.05))),
      sum(v(0, lid < 0 ? 0.03 : 0, 0, smooth(2, 1, Math.abs(lid || 9))), v(0, 0.035, 0.022, g(0.33, -0.17, 0.8, 0.12) * (lid ? 0.5 : 1)), v(-0.02 * s, 0.012, 0, g(0.52, 0, 0.6, 0.12))),
      v(0.022 * s, 0.075, 0.045, g(0.42, -0.31, 0.7, 0.2) * lidK),
      sum(v(0.008 * s, 0.05, 0.012, g(0.12, -0.2, 0.97, 0.13)), v(0.01 * s, 0.045, 0, g(0.15, -0.38, 0.97, 0.1)), v(0, 0.045, 0.005, g(0.14, -0.57, 0.9, 0.12) * up)),
      sum(v(0, 0.075, 0.012, g(0.1, -0.6, 0.92, 0.16) * up), v(0.01 * s, 0.03, 0.025, g(0.24, -0.45, 0.88, 0.12))),
      sum(v(0.085 * s, 0.062, -0.06, cor), v(0.02 * s, 0.05, 0.055, g(0.37, -0.45, 0.77, 0.16)), v(0, -0.012, -0.02, lips * up)),
      sum(v(0.015 * s, -0.075, -0.012, cor), v(0, 0, 0.02, g(0.27, -0.76, 0.82, 0.1))),
      sum(v(0.075 * s, -0.018, -0.05, cor), v(0.03 * s, -0.03, 0, g(0.35, -0.8, 0.66, 0.2))),
      v(0, -0.075, 0.014, g(0.09, -0.74, 0.9, 0.16) * (1 - up)),
      sum(v(-x0 * 0.42, 0, 0.075, lips), v(0, -0.01, 0.01, lips * up)),
      sum(v(-x0 * 0.2, 0, 0.06, lips), v(0, 0.036, 0, g(0, -0.6, 0.92, 0.15) * up), v(0, -0.04, 0, g(0, -0.73, 0.92, 0.15) * (1 - up))),
      sum(v(0, -0.018, -0.03, g(0, -0.62, 0.92, 0.14) * up), v(0, 0.02, -0.03, g(0, -0.71, 0.92, 0.14) * (1 - up)), v(0.02 * s, 0, -0.02, cor)),
      sum(v(0, 0.055, 0.02, g(0, -0.93, 0.88, 0.17)), v(0, 0.028, 0.02, g(0, -0.73, 0.92, 0.12) * (1 - up))),
      v(0.028 * s, 0.012, 0.006, g(0.13, -0.385, 0.97, 0.075)),
      sum(v(0.03 * s, 0.02, 0.05, g(0.28, -1.45, 0.12, 0.2)), v(0.01 * s, -0.02, 0, g(0.3, -1.05, 0.4, 0.2))),
    ];
  }

  update(pose: Pose): Float32Array {
    const { n, out, rest, d } = this;
    out.set(rest);
    MUSCLES.forEach((m, k) => {
      const a = pose.m[m];
      if (Math.abs(a) < 1e-4) return;
      for (let i = 0; i < n; i++) {
        const o = i * 3;
        const j = (k * n + i) * 3;
        const w = a * (1 + clamp(rest[o]! * 4, -1, 1) * pose.skew * 0.45);
        out[o] = out[o]! + d[j]! * w;
        out[o + 1] = out[o + 1]! + d[j + 1]! * w;
        out[o + 2] = out[o + 2]! + d[j + 2]! * w;
      }
    });
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      const w = this.jawW[i]!;
      if (w > 0.001) jawMove(out, o, pose.jaw * w, pose.jawSide * w);
      const l = this.lidW[i]!;
      if (l) this.lid(o, l, pose, this.pts[i]!);
    }
    return out;
  }

  /** A pálpebra gira em volta do olho e nunca entra nele. */
  private lid(o: number, l: number, pose: Pose, pt: Pt): void {
    const out = this.out;
    const s = this.rest[o]! < 0 ? -1 : 1;
    const x = Math.abs(this.rest[o]!);
    const span = (lidUp(clamp(x, IN_X, OUT_X)) - lidLow(clamp(x, IN_X, OUT_X))) / EYE_R;
    const look = pose.gaze[1];
    const close = l > 0 ? pose.blink * 0.93 - pose.wide * 0.3 : pose.blink * 0.07 - pose.wide * 0.1;
    const turn = (l > 0 ? -1 : 1) * close * span * Math.abs(l) + look * (l > 0 ? 0.75 : 0.35) * Math.abs(l) * Math.min(1, span);
    const ex = EYE[0] * s;
    let dx = out[o]! - ex;
    let dy = out[o + 1]! - EYE[1];
    let dz = out[o + 2]! - EYE[2];
    const c = Math.cos(turn);
    const q = Math.sin(turn);
    [dy, dz] = [dy * c + dz * q, dz * c - dy * q];
    const min = EYE_R + (pt.inner ? 0.004 : 0.012);
    const len = Math.hypot(dx, dy, dz);
    if (len < min) {
      dx *= min / len;
      dy *= min / len;
      dz *= min / len;
    }
    out[o] = ex + dx;
    out[o + 1] = EYE[1] + dy;
    out[o + 2] = EYE[2] + dz;
  }
}

const JAW_PIVOT: P2 = [-0.3, 0.02];
export function jawMove(a: Float32Array | number[], o: number, ang: number, side: number): void {
  const y = a[o + 1]! - JAW_PIVOT[0];
  const z = a[o + 2]! - JAW_PIVOT[1];
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  a[o] = a[o]! + side * 0.05;
  a[o + 1] = JAW_PIVOT[0] + y * c - z * s;
  a[o + 2] = JAW_PIVOT[1] + z * c + y * s;
}
