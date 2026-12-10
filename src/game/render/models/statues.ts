import * as THREE from "three";
import { C, layers, modelDetail, type PartBuilder } from "./kit.ts";
import type { BuildingModel } from "./buildingModels.ts";

/**
 * Estátuas dos fundadores do mundo (10/12, 4×4): homenagem a CommanderChad (a comandante de espada e escudo sobre o
 * memorial), Fireknight886 (o cavaleiro de lança no cavalo empinado) e SeaMan (Poseidon com o tridente sobre as ondas).
 *
 * 2ª versão (10/12, a pedido do responsável pelo projeto: "menos low poly"): as figuras deixaram de ser montadas com
 * caixas e cascos facetados. Corpo, membros, cavalo e tecidos são tubos curvos de raio variável e superfícies com
 * pregas (sombreamento suave); pedestais, lança e tridente são torneados; só a rocha continua facetada, de propósito.
 * Segue estilizado (cores chapadas por camada, cor da nação no escudo, na manta, na crina, no penacho e no pano), mas a
 * leitura é de escultura. Orçamento: até ~6 mil triângulos no detalhe padrão.
 */

type Built = Omit<BuildingModel, "detail">;
type V3 = [number, number, number];

const PAVE = "#b8b2a3";
const PAVE_LINE = "#9d978a";
const HEDGE = "#4f6b3a";
const STONE = "#aaa497";
const STONE_LIGHT = "#c4beb1";
const STONE_DARK = "#8a8478";
const STEEL = "#c3c8ce";
const STEEL_SHADE = "#a7adb5";
const STEEL_DARK = "#6f757d";
const BLADE = "#e2e6ea";
const PEWTER = "#8d9299";
const PEWTER_DARK = "#4e5258";
const GOLD = "#c9a24a";
const GOLD_DARK = "#8a6b2a";
const MARBLE = "#ebe7de";
const MARBLE_SHADE = "#d3cdbf";
const SEA = "#2f6db0";
const SEA_DEEP = "#255a96";
const FOAM = "#e8f1f5";
const WHITE = "#ffffff";

// ------------------------------------------------------------------ ferramentas de escultura

/** Mais segmentos nos detalhes Ultra e Ultra+ (a forma é a mesma; só fica mais lisa). */
function lod(n: number): number {
  const d = modelDetail();
  return d === "cinematic"
    ? Math.round(n * 2)
    : d === "ultra"
      ? Math.round(n * 1.5)
      : n;
}

const v3 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);
const arr = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];
/** Ponto a `t` do caminho entre `a` e `b`. */
const lerp3 = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Raio ao longo do tubo: valor fixo, lista (interpolada por igual de 0 a 1, suavizada) ou função de t. */
type Radius = number | number[] | ((t: number) => number);
function radiusFn(r: Radius): (t: number) => number {
  if (typeof r === "function") return r;
  if (typeof r === "number") return () => r;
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

interface TubeOpts {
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
function mergeAll(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map((p) => {
    const q = p.index ? p.toNonIndexed() : p;
    if (!q.getAttribute("normal")) q.computeVertexNormals();
    return q;
  });
  const n = flat.reduce((s, p) => s + p.getAttribute("position").count, 0);
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  let o = 0;
  for (const p of flat) {
    pos.set(p.getAttribute("position").array as Float32Array, o * 3);
    nor.set(p.getAttribute("normal").array as Float32Array, o * 3);
    o += p.getAttribute("position").count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return g;
}

/**
 * Tubo orgânico: passa suavemente pelos pontos, com raio variável e seção elíptica. Serve para tronco, braço, perna,
 * pescoço e cauda do cavalo, mecha, cordão. Sombreamento suave (normais por vértice).
 */
function tubeGeo(
  pts: V3[],
  radius: Radius,
  o: TubeOpts = {},
): THREE.BufferGeometry {
  const path: THREE.Curve<THREE.Vector3> =
    pts.length > 2
      ? new THREE.CatmullRomCurve3(pts.map(v3), false, "centripetal")
      : new THREE.LineCurve3(v3(pts[0]!), v3(pts[1]!));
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
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (o.caps === false) return g;
  // tampas com vértices próprios (borda nítida, normal reta)
  const parts = [g];
  for (const end of [0, steps]) {
    const ring = rings[end]!;
    const c = ring
      .reduce((acc, v) => acc.add(v), new THREE.Vector3())
      .multiplyScalar(1 / ring.length);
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
    cg.setAttribute("position", new THREE.Float32BufferAttribute(cp, 3));
    cg.setIndex(ci);
    cg.computeVertexNormals();
    parts.push(cg);
  }
  return mergeAll(parts);
}

function tube(
  p: PartBuilder,
  pts: V3[],
  radius: Radius,
  color: string,
  o: TubeOpts = {},
): void {
  p.add(tubeGeo(pts, radius, o), color);
}

/** Elipsoide liso (músculo, cabeça, casco). */
function ovoid(
  p: PartBuilder,
  pos: V3,
  r: V3,
  color: string,
  rot: V3 = [0, 0, 0],
  seg = 10,
): void {
  const s = lod(seg);
  p.add(
    new THREE.SphereGeometry(1, s, Math.max(4, Math.round(s * 0.6))),
    color,
    { pos, rot, scale: r },
  );
}

/** Peça torneada: perfil [raio, altura] (de baixo para cima) girado em volta do eixo y. */
function turn(
  p: PartBuilder,
  profile: [number, number][],
  color: string,
  pos: V3 = [0, 0, 0],
  seg = 12,
  rot?: V3,
): void {
  const g = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)),
    lod(seg),
  );
  p.add(g, color, { pos, ...(rot ? { rot } : {}) });
}

/** Peça torneada deitada de `a` até `b` (lança, anéis): o perfil vai da altura 0 até o comprimento. */
function turnAlong(
  p: PartBuilder,
  a: V3,
  b: V3,
  profile: (len: number) => [number, number][],
  color: string,
  seg = 8,
): void {
  const va = v3(a);
  const dir = v3(b).sub(va);
  const len = dir.length();
  const g = new THREE.LatheGeometry(
    profile(len).map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)),
    lod(seg),
  );
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.normalize(),
    ),
  );
  g.translate(va.x, va.y, va.z);
  p.add(g, color);
}

/**
 * Superfície a partir de uma grade de pontos (linhas × colunas): tecido, capa, manta, flâmula. `closed` liga a última
 * coluna à primeira; `thick` > 0 faz também a face de trás (deslocada para dentro), para ver dos dois lados. `out` é um
 * ponto do lado de dentro: a face da frente fica virada para longe dele.
 */
function sheet(
  p: PartBuilder,
  grid: THREE.Vector3[][],
  color: string,
  o: { closed?: boolean; thick?: number; out?: V3 } = {},
): void {
  const rows = grid.length;
  const cols = grid[0]!.length;
  const build = (flip: boolean, shift: THREE.Vector3[] | null) => {
    const pos: number[] = [];
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const v = grid[i]![j]!;
        const sft = shift?.[i * cols + j];
        pos.push(v.x + (sft?.x ?? 0), v.y + (sft?.y ?? 0), v.z + (sft?.z ?? 0));
      }
    const idx: number[] = [];
    const cmax = o.closed ? cols : cols - 1;
    for (let i = 0; i < rows - 1; i++)
      for (let j = 0; j < cmax; j++) {
        const a = i * cols + j;
        const b = i * cols + ((j + 1) % cols);
        const c = a + cols;
        const d = b + cols;
        if (flip) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  let flip = false;
  if (o.out) {
    const i = Math.floor((rows - 1) / 2);
    const j = Math.floor((cols - 1) / 2);
    const a = grid[i]![j]!;
    const b = grid[i]![j + 1] ?? grid[i]![0]!;
    const c = grid[i + 1]![j]!;
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.dot(a.clone().sub(v3(o.out))) < 0) flip = true;
  }
  const front = build(flip, null);
  p.add(front, color);
  if (o.thick) {
    const nor = front.getAttribute("normal");
    const shift: THREE.Vector3[] = [];
    for (let k = 0; k < rows * cols; k++)
      shift.push(
        new THREE.Vector3(nor.getX(k), nor.getY(k), nor.getZ(k)).multiplyScalar(
          -o.thick,
        ),
      );
    p.add(build(!flip, shift), color);
  }
}

/** Grade de uma peça de revolução (vestido, pano): `at(t, ângulo)` dá o ponto; t de 0 (cima) a 1 (barra). */
function drapeGrid(
  rows: number,
  cols: number,
  at: (t: number, theta: number) => THREE.Vector3,
): THREE.Vector3[][] {
  const g: THREE.Vector3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const row: THREE.Vector3[] = [];
    for (let j = 0; j < cols; j++)
      row.push(at(i / rows, (j / cols) * Math.PI * 2));
    g.push(row);
  }
  return g;
}

/** Grade aberta (capa, manta, flâmula): `at(t, u)` com t e u de 0 a 1. */
function patchGrid(
  rows: number,
  cols: number,
  at: (t: number, u: number) => THREE.Vector3,
): THREE.Vector3[][] {
  const g: THREE.Vector3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const row: THREE.Vector3[] = [];
    for (let j = 0; j <= cols; j++) row.push(at(i / rows, j / cols));
    g.push(row);
  }
  return g;
}

/** Rocha facetada (de propósito: contraste com a escultura lisa). Deformação determinística pela semente. */
function rock(
  p: PartBuilder,
  pos: V3,
  r: V3,
  color: string,
  seed: number,
  rot: V3 = [0, 0, 0],
): void {
  const g = new THREE.IcosahedronGeometry(
    1,
    modelDetail() === "standard" ? 1 : 2,
  );
  const a = g.getAttribute("position");
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i);
    const y = a.getY(i);
    const z = a.getZ(i);
    const h =
      Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 4.1) * 43758.5453;
    const k = 0.82 + (h - Math.floor(h)) * 0.32;
    a.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  p.add(g, color, { pos, rot, scale: r });
}

// ------------------------------------------------------------------ peças comuns

/** Praça 4×4: piso de pedra com faixas e meio-fio, canteiros com arbustos, dois bancos e quatro postes de ferro. */
function plaza(b: PartBuilder, g: PartBuilder): void {
  b.box(7.7, 0.08, 7.7, PAVE, [0, 0.04, 0]);
  b.box(7.8, 0.05, 7.8, C.concreteDark, [0, 0.025, 0]);
  for (const s of [-1, 1]) {
    b.box(7.4, 0.01, 0.07, PAVE_LINE, [0, 0.085, s * 3.05]);
    b.box(0.07, 0.01, 7.4, PAVE_LINE, [s * 3.05, 0.085, 0]);
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      // canteiro em L com arbustos arredondados
      b.box(1.3, 0.12, 0.42, STONE_DARK, [sx * 3.15, 0.14, sz * 3.55]);
      b.box(0.42, 0.12, 1.3, STONE_DARK, [sx * 3.55, 0.14, sz * 3.15]);
      for (const [dx, dz] of [
        [0.5, 0],
        [0, 0.5],
      ] as const)
        ovoid(
          b,
          [sx * (3.55 - dx), 0.36, sz * (3.55 - dz)],
          [0.34, 0.23, 0.3],
          HEDGE,
          [0, sx * sz * 0.8, 0],
          5,
        );
      // poste de ferro fundido com lanterna
      const x = sx * 2.75;
      const z = sz * 2.75;
      turn(
        b,
        [
          [0, 0.08],
          [0.09, 0.08],
          [0.04, 0.26],
          [0.035, 1.34],
          [0, 1.37],
        ],
        C.metalDark,
        [x, 0, z],
        6,
      );
      g.cyl(0.07, 0.06, 0.18, WHITE, [x, 1.46, z], undefined, 6);
      turn(
        b,
        [
          [0, 1.55],
          [0.11, 1.56],
          [0, 1.64],
        ],
        C.metalDark,
        [x, 0, z],
        6,
      );
    }
  // bancos nas laterais
  for (const s of [-1, 1]) {
    b.box(0.22, 0.05, 1.0, "#7a5a3a", [s * 3.0, 0.36, 0]);
    b.box(0.05, 0.22, 1.0, "#7a5a3a", [s * 3.12, 0.5, 0]);
    for (const z of [-0.4, 0.4])
      b.box(0.2, 0.28, 0.05, C.metalDark, [s * 3.02, 0.22, z]);
  }
}

/** Placa de bronze na frente do pedestal, com moldura e a faixa da nação. */
function plaque(
  b: PartBuilder,
  a: PartBuilder,
  z: number,
  y: number,
  w = 0.9,
): void {
  b.box(w + 0.08, 0.5, 0.04, GOLD_DARK, [0, y, z - 0.01]);
  b.box(w, 0.42, 0.05, GOLD, [0, y, z]);
  a.box(w * 0.86, 0.1, 0.02, WHITE, [0, y + 0.08, z + 0.03]);
  for (let i = 0; i < 2; i++)
    b.box(w * 0.7, 0.025, 0.02, GOLD_DARK, [0, y - 0.05 - i * 0.07, z + 0.03]);
}

/** Mão fechada segurando um cabo (palma e os nós dos dedos). */
function fist(
  p: PartBuilder,
  at: V3,
  r: number,
  color: string,
  rot: V3 = [0, 0, 0],
): void {
  ovoid(p, at, [r * 1.05, r * 1.25, r], color, rot, 9);
  ovoid(
    p,
    [at[0], at[1], at[2] + r * 0.55],
    [r * 0.85, r * 0.9, r * 0.55],
    color,
    rot,
    7,
  );
}

/** Cabeça com rosto: crânio, maxilar, sobrancelhas, nariz, maçãs e orelhas (frente para +z, girada `yaw`). */
function head(
  p: PartBuilder,
  at: V3,
  s: number,
  color: string,
  shade: string,
  yaw = 0,
): void {
  const c = Math.cos(yaw);
  const n = Math.sin(yaw);
  const f = (x: number, y: number, z: number): V3 => [
    at[0] + (x * c + z * n) * s,
    at[1] + y * s,
    at[2] + (-x * n + z * c) * s,
  ];
  const rot: V3 = [0, yaw, 0];
  ovoid(p, f(0, 0.02, -0.01), [0.13 * s, 0.16 * s, 0.15 * s], color, rot, 10);
  ovoid(p, f(0, -0.07, 0.04), [0.1 * s, 0.09 * s, 0.1 * s], color, rot, 8);
  ovoid(p, f(0, 0.05, 0.11), [0.1 * s, 0.025 * s, 0.04 * s], shade, rot, 6);
  tube(
    p,
    [f(0, 0.05, 0.135), f(0, -0.01, 0.165)],
    [0.012 * s, 0.026 * s],
    color,
    { radial: lod(5), steps: 2 },
  );
  for (const x of [-0.065, 0.065])
    ovoid(p, f(x, -0.005, 0.1), [0.035 * s, 0.03 * s, 0.03 * s], color, rot, 5);
  for (const x of [-0.13, 0.13])
    ovoid(p, f(x, 0.0, -0.01), [0.02 * s, 0.045 * s, 0.03 * s], shade, rot, 5);
}

/**
 * Escudo de brasão (frente +z, girado `yaw`): placa curva de aço, o campo na cor da nação, borda de aço em volta e o
 * tridente em relevo.
 */
function shield(
  b: PartBuilder,
  a: PartBuilder,
  at: V3,
  yaw: number,
  size = 1,
): void {
  const m = new THREE.Matrix4().compose(
    v3(at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
    new THREE.Vector3(size, size, size),
  );
  // contorno de brasão: largo em cima, ponta embaixo; u de -1 a 1, v de 0 (topo) a 1 (ponta)
  const half = (v: number) =>
    v < 0.42 ? 0.36 : 0.36 * Math.pow(Math.max(0, 1 - (v - 0.42) / 0.58), 0.75);
  const pt = (u: number, v: number, dz: number, k = 1) => {
    const x = u * half(v) * k;
    const y = (0.42 - v * 0.92) * k - (1 - k) * 0.03;
    return new THREE.Vector3(x, y, -0.1 * (x / 0.36) ** 2 + dz).applyMatrix4(m);
  };
  const rows = lod(5);
  const cols = lod(6);
  const face = (dz: number, k: number) =>
    patchGrid(rows, cols, (t, u) => pt(u * 2 - 1, t, dz, k));
  const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    yaw,
  );
  sheet(b, face(-0.03, 1), STEEL_SHADE, { out: arr(v3(at).add(fwd)) });
  sheet(b, face(-0.03, 1), STEEL_SHADE, { out: arr(v3(at).sub(fwd)) });
  sheet(a, face(0.012, 0.86), WHITE, { out: arr(v3(at).sub(fwd)) });
  // borda: tubo pelo contorno (topo, lado direito até a ponta, lado esquerdo de volta)
  const rim: V3[] = [];
  const n = lod(4);
  for (let k = 0; k <= n; k++) rim.push(arr(pt(-1 + (2 * k) / n, 0, 0)));
  for (let k = 1; k <= n; k++) rim.push(arr(pt(1, k / n, 0)));
  for (let k = n - 1; k >= 1; k--) rim.push(arr(pt(-1, k / n, 0)));
  rim.push(rim[0]!);
  tube(b, rim, 0.032 * size, STEEL, {
    radial: lod(4),
    steps: lod(14),
    caps: false,
  });
  // tridente em relevo
  const r = (u: number, v: number): V3 => arr(pt(u, v, 0.03, 0.86));
  const tr = 0.018 * size;
  tube(b, [r(0, 0.88), r(0, 0.14)], tr, STEEL, { radial: 4, steps: 1 });
  tube(
    b,
    [r(-0.5, 0.16), r(-0.48, 0.36), r(0, 0.46), r(0.48, 0.36), r(0.5, 0.16)],
    tr,
    STEEL,
    { radial: 4, steps: lod(8) },
  );
  for (const u of [-0.5, 0, 0.5])
    ovoid(
      b,
      r(u, u === 0 ? 0.1 : 0.13),
      [0.03 * size, 0.05 * size, 0.02 * size],
      STEEL,
      [0, yaw, 0],
      5,
    );
}

// ------------------------------------------------------------------ 1. Comandante (CommanderChad)

/**
 * A comandante: memorial de pedra com entrada envidraçada e colunas, cúpula de placas escuras com contrafortes e, no
 * alto, a figura de aço em passada larga, vestido longo com pregas ao vento, capa esvoaçante, a espada erguida na mão
 * direita e o escudo (campo na cor da nação, tridente em relevo) na esquerda.
 */
export function buildHonorCommander(): Built {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  plaza(b, g);
  // memorial: bloco de pedra com rodapé, cornija e entrada com colunas e vidro na frente (+z)
  b.box(5.0, 0.95, 5.0, STONE, [0, 0.55, 0]);
  b.box(5.14, 0.12, 5.14, STONE_DARK, [0, 0.14, 0]);
  b.box(5.16, 0.1, 5.16, STONE_LIGHT, [0, 1.03, 0]);
  b.box(5.06, 0.05, 5.06, STONE_DARK, [0, 0.96, 0]);
  g.box(1.7, 0.6, 0.03, WHITE, [0, 0.45, 2.51]);
  for (const x of [-0.95, -0.32, 0.32, 0.95])
    b.cyl(0.07, 0.08, 0.68, STONE_LIGHT, [x, 0.48, 2.6], undefined, 10);
  b.box(2.2, 0.1, 0.3, STONE_LIGHT, [0, 0.86, 2.6]);
  for (let i = 0; i < 4; i++)
    b.box(2.6 - i * 0.16, 0.05, 0.28, "#bdb7aa", [
      0,
      0.1 + i * 0.05,
      3.3 - i * 0.2,
    ]);
  // placas de bronze nas outras três faces
  for (const yaw of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    b.add(new THREE.BoxGeometry(1.0, 0.36, 0.04), GOLD, {
      pos: [s * 2.52, 0.55, c * 2.52],
      rot: [0, yaw, 0],
    });
  }
  // cúpula: perfil côncavo de placas escuras, frisos e oito contrafortes de pedra
  const domeY = 1.08;
  turn(
    b,
    [
      [2.12, domeY],
      [2.05, domeY + 0.2],
      [1.85, domeY + 0.6],
      [1.55, domeY + 1.05],
      [1.28, domeY + 1.42],
      [1.2, domeY + 1.56],
      [0, domeY + 1.56],
    ],
    "#5f5e5b",
    [0, 0, 0],
    24,
  );
  for (const [r, y] of [
    [2.0, 0.42],
    [1.76, 0.82],
    [1.44, 1.2],
  ] as const)
    b.add(new THREE.TorusGeometry(r, 0.035, lod(3), lod(24)), "#4b4a47", {
      pos: [0, domeY + y, 0],
      rot: [Math.PI / 2, 0, 0],
    });
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const cx = Math.sin(ang);
    const cz = Math.cos(ang);
    const tx = -cz * 0.2;
    const tz = cx * 0.2;
    const P = (r: number, y: number, side: number): V3 => [
      cx * r + tx * side,
      domeY + y,
      cz * r + tz * side,
    ];
    b.convex(
      [
        P(1.95, 0, 1),
        P(1.95, 0, -1),
        P(2.55, 0, 1),
        P(2.55, 0, -1),
        P(1.72, 0.85, 1),
        P(1.72, 0.85, -1),
        P(2.0, 0.22, 1),
        P(2.0, 0.22, -1),
      ],
      "#8f8a7f",
    );
  }
  const top = domeY + 1.56;
  turn(
    b,
    [
      [1.28, top],
      [1.3, top + 0.05],
      [1.18, top + 0.08],
      [1.16, top + 0.2],
      [1.24, top + 0.24],
      [0, top + 0.24],
    ],
    "#8d8b86",
    [0, 0, 0],
    24,
  );
  const y0 = top + 0.24;

  // ---- a figura (frente para +z), em passada: perna esquerda à frente, sob o vestido
  const waist = y0 + 1.95;
  sheet(
    b,
    drapeGrid(lod(8), lod(18), (t, th) => {
      const y = waist - t * 1.92;
      const r0 = 0.29 + 0.36 * Math.pow(t, 0.85);
      const folds = 1 + (0.03 + 0.11 * t) * Math.sin(th * 9 + t * 1.4);
      // a perna da frente estica o tecido à frente-esquerda; o vento leva a barra para trás
      const leg = 1 + 0.18 * t * Math.max(0, Math.cos(th + 0.35)) ** 3;
      const r = r0 * folds * leg;
      return new THREE.Vector3(
        Math.sin(th) * r * 1.05,
        y,
        Math.cos(th) * r * 0.9 - 0.16 * t * t + 0.04 * t,
      );
    }),
    STEEL,
    { closed: true, out: [0, waist - 1, 0] },
  );
  // pé da frente saindo pela barra
  ovoid(
    b,
    [-0.16, y0 + 0.05, 0.5],
    [0.08, 0.05, 0.15],
    STEEL_SHADE,
    [0, 0.2, 0],
    8,
  );
  // cinto
  b.add(new THREE.TorusGeometry(0.3, 0.035, lod(5), lod(16)), STEEL_DARK, {
    pos: [0, waist, 0.01],
    rot: [Math.PI / 2, 0, 0],
    scale: [1.05, 0.88, 1],
  });
  // tronco: cintura fina, peito e ombros largos; faixa diagonal
  tube(
    b,
    [
      [0, waist - 0.05, 0.01],
      [0, waist + 0.25, 0.03],
      [0, waist + 0.52, 0.02],
      [0, waist + 0.66, -0.01],
      [0, waist + 0.76, -0.01],
    ],
    [0.27, 0.29, 0.34, 0.3, 0.11],
    STEEL,
    { ell: [0.66, 1], radial: lod(12) },
  );
  for (const x of [-0.11, 0.11])
    ovoid(b, [x, waist + 0.42, 0.15], [0.12, 0.1, 0.09], STEEL, [0.2, 0, 0], 9);
  tube(
    b,
    [
      [0.32, waist + 0.6, 0.16],
      [0.05, waist + 0.36, 0.25],
      [-0.25, waist + 0.08, 0.2],
    ],
    0.035,
    STEEL_SHADE,
  );
  for (const x of [-0.37, 0.37])
    ovoid(
      b,
      [x, waist + 0.61, 0],
      [0.15, 0.12, 0.14],
      STEEL,
      [0, 0, x * 1.2],
      10,
    );
  tube(
    b,
    [
      [0, waist + 0.64, 0],
      [0, waist + 0.83, 0.03],
    ],
    [0.1, 0.085],
    STEEL,
  );
  // cabeça virada um pouco para a esquerda; cabelo preso em coque e mechas ao vento
  const hc: V3 = [0, waist + 0.97, 0.04];
  head(b, hc, 1, STEEL, STEEL_SHADE, -0.3);
  ovoid(
    b,
    [hc[0] + 0.02, hc[1] + 0.05, hc[2] - 0.04],
    [0.145, 0.14, 0.15],
    STEEL_SHADE,
    [0, -0.3, 0],
    10,
  );
  ovoid(
    b,
    [hc[0] + 0.06, hc[1] + 0.06, hc[2] - 0.17],
    [0.08, 0.08, 0.07],
    STEEL_SHADE,
    [0, 0, 0],
    8,
  );
  for (const [dy, dz, ex] of [
    [0.02, 0, 0],
    [-0.05, 0.02, 0.1],
    [0.08, -0.03, -0.05],
  ] as const)
    tube(
      b,
      [
        [hc[0] + 0.06, hc[1] + dy, hc[2] - 0.15],
        [hc[0] + 0.25 + ex, hc[1] + dy - 0.05, hc[2] - 0.32 + dz],
        [hc[0] + 0.5 + ex, hc[1] + dy - 0.14, hc[2] - 0.38 + dz],
      ],
      [0.04, 0.03, 0.004],
      STEEL_SHADE,
      { radial: lod(6), ell: [0.5, 1] },
    );
  // braço direito (+x) erguido com a espada
  const rs: V3 = [0.4, waist + 0.6, 0];
  const re: V3 = [0.64, waist + 1.05, 0.04];
  const rw: V3 = [0.82, waist + 1.48, 0.07];
  tube(
    b,
    [rs, lerp3(rs, re, 0.5), re, rw],
    [0.12, 0.115, 0.095, 0.085, 0.07],
    STEEL,
    { radial: lod(8) },
  );
  fist(b, [0.84, waist + 1.56, 0.07], 0.075, STEEL, [0, 0, -0.35]);
  // espada: pomo, punho, guarda curva e lâmina em losango afinando até a ponta
  const sx = 0.86;
  ovoid(
    b,
    [sx, waist + 1.4, 0.07],
    [0.05, 0.05, 0.05],
    STEEL_DARK,
    [0, 0, 0],
    8,
  );
  tube(
    b,
    [
      [sx, waist + 1.42, 0.07],
      [sx, waist + 1.7, 0.07],
    ],
    0.03,
    STEEL_DARK,
    { radial: lod(6) },
  );
  tube(
    b,
    [
      [sx - 0.22, waist + 1.77, 0.07],
      [sx, waist + 1.71, 0.07],
      [sx + 0.22, waist + 1.77, 0.07],
    ],
    [0.022, 0.035, 0.022],
    STEEL_DARK,
    { radial: lod(6) },
  );
  tube(
    b,
    [
      [sx, waist + 1.72, 0.07],
      [sx, waist + 2.6, 0.07],
      [sx, waist + 3.38, 0.07],
    ],
    (t) => 0.075 * (1 - t ** 3) + 0.002,
    BLADE,
    { radial: 4, ell: [0.22, 1], steps: lod(8) },
  );
  // braço esquerdo erguido com o escudo
  const ls: V3 = [-0.4, waist + 0.6, 0];
  const le: V3 = [-0.67, waist + 0.98, 0.08];
  const lw: V3 = [-0.86, waist + 1.34, 0.15];
  tube(
    b,
    [ls, lerp3(ls, le, 0.5), le, lw],
    [0.12, 0.115, 0.095, 0.085, 0.07],
    STEEL,
    { radial: lod(8) },
  );
  fist(b, [-0.9, waist + 1.4, 0.17], 0.075, STEEL, [0, 0, 0.35]);
  shield(b, a, [-1.0, waist + 1.42, 0.27], -0.35);
  // capa: presa nos ombros, solta para trás e para a esquerda, ondulando
  sheet(
    b,
    patchGrid(lod(7), lod(7), (t, u) => {
      const x = (u - 0.5) * (0.78 + 0.75 * t) - 0.55 * t * t;
      const y = waist + 0.66 - 2.35 * t + 0.12 * t * t;
      const z =
        -0.2 -
        0.95 * Math.pow(t, 1.25) -
        0.12 * Math.sin(Math.PI * u) * t +
        0.07 * Math.sin(u * Math.PI * 3 + t * 5) * t;
      return new THREE.Vector3(x, y, z);
    }),
    STEEL_SHADE,
    { thick: 0.025, out: [0, waist, 0.3] },
  );
  return { base: l.build(), moving: null, height: waist + 3.4 };
}

// ------------------------------------------------------------------ 2. Cavaleiro (Fireknight886)

/**
 * O cavaleiro em justa: pedestal de pedra com rocha por cima, o cavalo empinado (de perfil, frente para +x), musculoso,
 * crina e manta na cor da nação com barra dourada, e o cavaleiro de armadura de placas, elmo com viseira e penacho,
 * escudo no braço esquerdo e a lança em riste com flâmula.
 */
export function buildHonorKnight(): Built {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  plaza(b, g);
  // pedestal de pedra lavrada com moldura, e rocha irregular por cima
  b.box(4.6, 0.7, 2.8, STONE, [0, 0.43, 0]);
  b.box(4.78, 0.08, 2.98, STONE_LIGHT, [0, 0.82, 0]);
  b.box(4.72, 0.12, 2.92, STONE_DARK, [0, 0.12, 0]);
  plaque(b, a, 1.41, 0.45, 1.3);
  rock(b, [0, 1.0, 0], [2.05, 0.3, 1.15], "#45474c", 3);
  rock(b, [-1.0, 1.08, 0.1], [0.75, 0.32, 0.6], "#3d3f43", 5, [0, 0.6, 0]);
  rock(b, [1.1, 1.0, -0.2], [0.6, 0.26, 0.55], "#4a4c51", 8, [0, -0.4, 0]);

  const S = 1.45;
  const Y = 1.26;
  const at = (x: number, y: number, z: number): V3 => [x * S, Y + y * S, z * S];
  // --- cavalo: corpo inclinado para cima na frente
  const spine: V3[] = [
    at(-0.9, 0.84, 0),
    at(-0.55, 0.96, 0),
    at(-0.05, 1.12, 0),
    at(0.4, 1.32, 0),
    at(0.68, 1.5, 0),
  ];
  const bodyR = [0.17 * S, 0.34 * S, 0.37 * S, 0.36 * S, 0.27 * S];
  tube(b, spine, bodyR, PEWTER, {
    ell: [0.8, 1],
    radial: lod(10),
    steps: lod(12),
  });
  // ancas, paletas e peito
  ovoid(
    b,
    at(-0.56, 0.97, 0),
    [0.3 * S, 0.32 * S, 0.25 * S],
    PEWTER,
    [0, 0, 0.5],
    10,
  );
  for (const z of [-0.12, 0.12])
    ovoid(
      b,
      at(0.4, 1.28, z),
      [0.24 * S, 0.3 * S, 0.16 * S],
      PEWTER,
      [0, 0, -0.4],
      8,
    );
  ovoid(
    b,
    at(0.6, 1.3, 0),
    [0.2 * S, 0.24 * S, 0.24 * S],
    PEWTER,
    [0, 0, 0.3],
    8,
  );
  // pescoço arqueado e cabeça com ganacha, focinho, olhos, narinas e orelhas
  tube(
    b,
    [at(0.56, 1.5, 0), at(0.76, 1.8, 0), at(0.9, 2.02, 0), at(0.98, 2.1, 0)],
    [0.27 * S, 0.21 * S, 0.16 * S, 0.14 * S],
    PEWTER,
    {
      ell: [0.68, 1],
      radial: lod(10),
    },
  );
  tube(
    b,
    [at(0.95, 2.1, 0), at(1.12, 2.02, 0), at(1.3, 1.88, 0)],
    [0.13 * S, 0.11 * S, 0.08 * S],
    PEWTER,
    { ell: [0.72, 1], radial: lod(8) },
  );
  ovoid(
    b,
    at(1.0, 2.0, 0),
    [0.14 * S, 0.11 * S, 0.11 * S],
    PEWTER,
    [0, 0, -0.5],
    9,
  );
  ovoid(
    b,
    at(1.29, 1.86, 0),
    [0.085 * S, 0.075 * S, 0.075 * S],
    PEWTER,
    [0, 0, -0.6],
    8,
  );
  for (const z of [-0.045, 0.045]) {
    ovoid(
      b,
      at(1.36, 1.86, z),
      [0.018 * S, 0.012 * S, 0.012 * S],
      PEWTER_DARK,
      [0, 0, 0],
      5,
    );
    ovoid(
      b,
      at(1.06, 2.07, z * 2.2),
      [0.022 * S, 0.016 * S, 0.012 * S],
      PEWTER_DARK,
      [0, 0, -0.4],
      6,
    );
    tube(
      b,
      [at(0.97, 2.16, z * 1.4), at(0.96, 2.28, z * 1.6)],
      [0.035 * S, 0.006 * S],
      PEWTER,
      { radial: 5, ell: [0.6, 1] },
    );
  }
  // crina (cor da nação): mechas ao longo do pescoço e topete
  for (let i = 0; i < 6; i++) {
    const p0 = lerp3(at(0.5, 1.66, 0), at(0.92, 2.2, 0), i / 5);
    const side = i % 2 ? 0.05 : -0.05;
    tube(
      a,
      [
        p0,
        [p0[0] - 0.12, p0[1] - 0.04, p0[2] + side * S],
        [p0[0] - 0.2, p0[1] - 0.16, p0[2] + side * 2.2 * S],
      ],
      [0.055 * S, 0.04 * S, 0.008],
      WHITE,
      { radial: lod(4), ell: [0.5, 1], steps: lod(4) },
    );
  }
  tube(
    a,
    [at(0.97, 2.2, 0), at(1.06, 2.17, 0.02), at(1.1, 2.09, 0.05)],
    [0.04 * S, 0.03 * S, 0.006],
    WHITE,
    { radial: 5 },
  );
  // rédeas douradas
  for (const s of [-1, 1])
    tube(
      b,
      [
        at(1.27, 1.9, 0.07 * s),
        at(0.9, 1.92, 0.12 * s),
        at(0.55, 1.75, 0.18 * s),
        at(0.3, 1.8, 0.24 * s),
      ],
      0.012 * S,
      GOLD,
      { radial: 4 },
    );
  // pernas traseiras firmes no chão: coxa, jarrete, canela e casco
  for (const z of [-0.16, 0.16]) {
    tube(
      b,
      [
        at(-0.6, 0.92, z * 0.4),
        at(-0.48, 0.62, z),
        at(-0.74, 0.36, z),
        at(-0.7, 0.1, z),
        at(-0.66, 0.04, z),
      ],
      [0.2 * S, 0.14 * S, 0.085 * S, 0.068 * S, 0.068 * S],
      PEWTER,
      {
        radial: lod(7),
        steps: lod(8),
      },
    );
    ovoid(
      b,
      at(-0.74, 0.36, z),
      [0.06 * S, 0.07 * S, 0.06 * S],
      PEWTER,
      [0, 0, 0],
      7,
    );
    turn(
      b,
      [
        [0, -0.005],
        [0.085 * S, 0],
        [0.07 * S, 0.08 * S],
        [0, 0.085 * S],
      ],
      PEWTER_DARK,
      at(-0.65, 0.0, z),
      8,
    );
  }
  // pernas dianteiras dobradas no ar
  for (const [z, k] of [
    [-0.15, 0],
    [0.15, 1],
  ] as const) {
    const knee = at(0.98 + k * 0.06, 1.1 + k * 0.06, z);
    const fet = at(0.92 + k * 0.08, 0.86 + k * 0.08, z);
    tube(
      b,
      [
        at(0.56, 1.28, z),
        at(0.76, 1.08, z),
        knee,
        fet,
        at(1.0 + k * 0.08, 0.77 + k * 0.08, z),
      ],
      [0.15 * S, 0.1 * S, 0.075 * S, 0.06 * S, 0.055 * S],
      PEWTER,
      {
        radial: lod(7),
        steps: lod(8),
      },
    );
    ovoid(b, knee, [0.06 * S, 0.065 * S, 0.06 * S], PEWTER, [0, 0, 0], 7);
    b.add(
      new THREE.CylinderGeometry(0.06 * S, 0.075 * S, 0.08 * S, lod(8)),
      PEWTER_DARK,
      { pos: at(1.03 + k * 0.08, 0.73 + k * 0.08, z), rot: [0, 0, 1.0] },
    );
  }
  // cauda solta, caindo em onda
  tube(
    b,
    [
      at(-0.92, 0.88, 0),
      at(-1.08, 0.72, 0.02),
      at(-1.16, 0.45, -0.03),
      at(-1.06, 0.16, 0.02),
      at(-1.12, 0.04, 0),
    ],
    [0.07 * S, 0.11 * S, 0.11 * S, 0.07 * S, 0.02 * S],
    PEWTER_DARK,
    {
      radial: lod(7),
      ell: [0.6, 1],
      steps: lod(8),
    },
  );
  // manta (caparazão): cobre o lombo e cai pelos dois flancos; barra ondulada com friso dourado
  const curve = new THREE.CatmullRomCurve3(spine.map(v3), false, "centripetal");
  const rf = radiusFn(bodyR);
  const capRows = lod(7);
  const capCols = lod(12);
  const hems: V3[][] = [[], []];
  const phiEnd = Math.PI / 2 + 0.45;
  const cap = patchGrid(capRows, capCols, (t, uu) => {
    const u = 0.05 + t * 0.69;
    const P = curve.getPointAt(u);
    const r = Math.max(rf(u), (u < 0.5 ? 0.35 : 0.3) * S) + 0.06;
    const v = uu * 2 - 1; // -1 flanco de lá (z−), 0 lombo, 1 flanco de cá (z+)
    const side = v < 0 ? -1 : 1;
    const w = Math.abs(v);
    const phi = (Math.min(w, 0.65) / 0.65) * phiEnd;
    const pnt = new THREE.Vector3(
      P.x,
      P.y + Math.cos(phi) * r,
      P.z + side * Math.sin(phi) * r * 0.8,
    );
    if (w > 0.65) {
      const drop = ((w - 0.65) / 0.35) * (0.32 * S + 0.05 * Math.sin(u * 30));
      pnt.add(new THREE.Vector3(0, -drop, side * drop * 0.25));
    }
    if (uu === 0) hems[0]!.push(arr(pnt));
    if (uu === 1) hems[1]!.push(arr(pnt));
    return pnt;
  });
  sheet(a, cap, WHITE, { thick: 0.03, out: arr(curve.getPointAt(0.45)) });
  for (const h of hems) tube(b, h, 0.028, GOLD, { radial: 4, steps: lod(10) });
  // medalhão dourado nos flancos
  {
    const P = curve.getPointAt(0.42);
    for (const s of [-1, 1])
      ovoid(
        b,
        [P.x, P.y - 0.34, P.z + s * (rf(0.42) * 0.8 + 0.09)],
        [0.16, 0.16, 0.025],
        GOLD,
        [0, 0, 0.45],
        8,
      );
  }
  // sela
  ovoid(
    b,
    at(-0.08, 1.45, 0),
    [0.26 * S, 0.06 * S, 0.27 * S],
    PEWTER_DARK,
    [0, 0, 0.3],
    9,
  );
  tube(
    b,
    [at(-0.3, 1.42, -0.18), at(-0.34, 1.55, 0), at(-0.3, 1.42, 0.18)],
    0.035 * S,
    PEWTER_DARK,
    { radial: 5 },
  );

  // --- cavaleiro: tronco inclinado para a frente, armadura de placas
  tube(
    b,
    [at(-0.08, 1.52, 0), at(-0.06, 1.8, 0), at(0.02, 2.06, 0)],
    [0.16 * S, 0.16 * S, 0.19 * S],
    STEEL,
    { ell: [1, 0.78], radial: lod(12) },
  );
  ovoid(
    b,
    at(0.07, 1.86, 0),
    [0.1 * S, 0.17 * S, 0.17 * S],
    STEEL,
    [0, 0, -0.15],
    8,
  );
  for (let i = 0; i < 2; i++)
    b.add(
      new THREE.TorusGeometry(0.165 * S, 0.012 * S, 3, lod(12)),
      STEEL_DARK,
      {
        pos: at(-0.07, 1.56 + i * 0.07, 0),
        rot: [Math.PI / 2, 0, 0],
        scale: [0.8, 1, 1],
      },
    );
  // ombreiras em camadas
  for (const z of [-0.22, 0.22]) {
    ovoid(
      b,
      at(0.0, 2.04, z),
      [0.12 * S, 0.09 * S, 0.12 * S],
      STEEL,
      [0, 0, 0],
      8,
    );
    ovoid(
      b,
      at(0.0, 1.98, z * 1.12),
      [0.11 * S, 0.06 * S, 0.1 * S],
      STEEL_SHADE,
      [0, 0, 0],
      9,
    );
  }
  // pernas pelos flancos, joelheiras e sapatos de placa nos estribos
  for (const z of [-1, 1]) {
    const knee = at(0.16, 1.3, 0.31 * z);
    tube(
      b,
      [at(-0.06, 1.5, 0.12 * z), knee, at(0.06, 0.98, 0.35 * z)],
      [0.1 * S, 0.085 * S, 0.065 * S],
      STEEL,
      { radial: lod(7) },
    );
    ovoid(b, knee, [0.07 * S, 0.07 * S, 0.06 * S], STEEL_SHADE, [0, 0, 0], 8);
    ovoid(
      b,
      at(0.12, 0.94, 0.35 * z),
      [0.11 * S, 0.045 * S, 0.055 * S],
      STEEL_SHADE,
      [0, 0, -0.1],
      8,
    );
    tube(
      b,
      [at(-0.02, 1.38, 0.3 * z), at(0.05, 0.92, 0.36 * z)],
      0.008 * S,
      PEWTER_DARK,
      { radial: 4 },
    );
  }
  // elmo fechado (torneado) com viseira, frestas, crista e penacho ao vento
  const hc = at(0.04, 2.27, 0);
  tube(b, [at(0.02, 2.06, 0), at(0.03, 2.14, 0)], 0.07 * S, STEEL_DARK, {
    radial: lod(8),
  });
  turn(
    b,
    [
      [0, -0.14 * S],
      [0.11 * S, -0.135 * S],
      [0.125 * S, -0.05 * S],
      [0.125 * S, 0.06 * S],
      [0.11 * S, 0.12 * S],
      [0.06 * S, 0.15 * S],
      [0, 0.155 * S],
    ],
    STEEL,
    hc,
    14,
  );
  b.box(0.03 * S, 0.025 * S, 0.2 * S, PEWTER_DARK, [
    hc[0] + 0.12 * S,
    hc[1] + 0.03 * S,
    hc[2],
  ]);
  tube(
    b,
    [
      [hc[0] + 0.125 * S, hc[1] + 0.13 * S, hc[2]],
      [hc[0] + 0.135 * S, hc[1] - 0.12 * S, hc[2]],
    ],
    0.012 * S,
    STEEL_SHADE,
    { radial: 5 },
  );
  for (let i = 0; i < 3; i++)
    b.box(0.02 * S, 0.012 * S, 0.035 * S, PEWTER_DARK, [
      hc[0] + 0.12 * S,
      hc[1] - (0.04 + i * 0.03) * S,
      hc[2] + 0.07 * S,
    ]);
  turn(
    b,
    [
      [0, 0],
      [0.03 * S, 0],
      [0.02 * S, 0.05 * S],
      [0, 0.06 * S],
    ],
    GOLD,
    [hc[0], hc[1] + 0.15 * S, hc[2]],
    8,
  );
  for (const [dz, nation, dy] of [
    [0, true, 0],
    [0.04, false, 0.03],
    [-0.04, true, -0.02],
  ] as const)
    tube(
      nation ? a : b,
      [
        [hc[0], hc[1] + 0.2 * S, hc[2] + dz * S],
        [hc[0] - 0.2 * S, hc[1] + (0.26 + dy) * S, hc[2] + dz * 1.5 * S],
        [hc[0] - 0.5 * S, hc[1] + (0.2 + dy) * S, hc[2] + dz * 2.2 * S],
        [hc[0] - 0.72 * S, hc[1] + (0.06 + dy) * S, hc[2] + dz * 2.6 * S],
      ],
      [0.035 * S, 0.06 * S, 0.045 * S, 0.006],
      nation ? WHITE : GOLD,
      { radial: lod(5), ell: [0.5, 1], steps: lod(6) },
    );
  // braço esquerdo (z−) com as rédeas e o escudo
  const lsh = at(0.0, 2.0, -0.24);
  const lel = at(0.12, 1.76, -0.32);
  const lha = at(0.3, 1.78, -0.24);
  tube(b, [lsh, lel, lha], [0.075 * S, 0.065 * S, 0.055 * S], STEEL, {
    radial: lod(7),
  });
  ovoid(b, lel, [0.06 * S, 0.06 * S, 0.06 * S], STEEL_SHADE, [0, 0, 0], 7);
  ovoid(b, lha, [0.05 * S, 0.055 * S, 0.06 * S], STEEL_SHADE, [0, 0, 0], 7);
  shield(b, a, [lel[0] + 0.05, lel[1] - 0.02, lel[2] - 0.12], Math.PI, 1.1);
  // braço direito (z+) com a lança em riste debaixo do braço
  const rsh = at(0.0, 2.0, 0.24);
  const rel = at(-0.12, 1.76, 0.32);
  const rha = at(0.16, 1.74, 0.3);
  tube(b, [rsh, rel, rha], [0.075 * S, 0.065 * S, 0.055 * S], STEEL, {
    radial: lod(7),
  });
  ovoid(b, rel, [0.06 * S, 0.06 * S, 0.06 * S], STEEL_SHADE, [0, 0, 0], 7);
  fist(b, rha, 0.05 * S, STEEL_SHADE, [0, 0, -1.3]);
  // lança torneada: cabo dourado com anéis escuros, arandela e ponta de aço; flâmula da nação
  const l0 = at(-0.5, 1.66, 0.3);
  const l1 = at(2.05, 2.36, 0.22);
  const lanceLen = v3(l1).distanceTo(v3(l0));
  turnAlong(
    b,
    l0,
    l1,
    (len) => {
      const pts: [number, number][] = [
        [0, 0],
        [0.035 * S, 0.02],
        [0.04 * S, 0.25],
        [0.036 * S, 0.45],
      ];
      for (let i = 1; i <= 8; i++)
        pts.push([0.034 * S - i * 0.0015 * S, 0.45 + (i / 8) * (len - 0.75)]);
      pts.push([0.018 * S, len - 0.3], [0, len - 0.29]);
      return pts;
    },
    GOLD,
    8,
  );
  for (let i = 1; i < 6; i++) {
    const t = 0.3 + i * 0.1;
    turnAlong(
      b,
      lerp3(l0, l1, t),
      lerp3(l0, l1, t + 0.012),
      () => [
        [0.038 * S, 0],
        [0.038 * S, 0.03],
      ],
      PEWTER_DARK,
      8,
    );
  }
  turnAlong(
    b,
    lerp3(l0, l1, 0.24),
    lerp3(l0, l1, 0.36),
    (len) => [
      [0.03 * S, 0],
      [0.15 * S, 0.02],
      [0.13 * S, 0.06],
      [0.04 * S, len],
    ],
    STEEL_DARK,
    12,
  );
  turnAlong(
    b,
    lerp3(l0, l1, 1 - 0.3 / lanceLen),
    l1,
    (len) => [
      [0.026 * S, 0],
      [0.04 * S, len * 0.2],
      [0, len],
    ],
    BLADE,
    6,
  );
  sheet(
    a,
    patchGrid(lod(4), lod(7), (t, u) => {
      const base = lerp3(l0, l1, 0.8 - 0.1 * t);
      return new THREE.Vector3(
        base[0] - u * 0.5,
        base[1] - t * 0.26 * (1 - u * 0.9) - u * 0.12,
        base[2] + Math.sin(u * 5) * 0.05 * u,
      );
    }),
    WHITE,
    { thick: 0.02 },
  );
  return { base: l.build(), moving: null, height: Y + 2.66 * S };
}

// ------------------------------------------------------------------ 3. Poseidon (SeaMan)

/**
 * Poseidon: fonte redonda com borda moldurada e água, ondas que se enrolam em espuma em volta, rocha, uma coluna
 * partida e uma ânfora; o deus de mármore em contrapposto, musculoso, barba e cabelo em cachos, coroa de pontas, o
 * tridente firme na mão direita e a esquerda estendida sobre o mar, com o pano (cor da nação) preso na cintura.
 */
export function buildHonorSeaman(): Built {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  plaza(b, g);
  // fonte: bacia de pedra com borda moldurada, espelho d'água e base azul em degraus
  turn(
    b,
    [
      [0, 0.05],
      [2.85, 0.05],
      [3.05, 0.08],
      [3.08, 0.3],
      [2.98, 0.36],
      [2.86, 0.34],
      [2.8, 0.2],
      [0, 0.2],
    ],
    "#a39d90",
    [0, 0, 0],
    24,
  );
  b.cyl(2.82, 2.82, 0.06, SEA, [0, 0.29, 0], undefined, 24);
  turn(
    b,
    [
      [1.72, 0.3],
      [1.6, 0.55],
      [1.62, 0.66],
      [1.52, 0.72],
      [1.5, 0.78],
      [0, 0.78],
    ],
    SEA_DEEP,
    [0, 0, 0],
    24,
  );
  plaque(b, a, 1.66, 0.52, 0.9);
  // ondas que sobem e se enrolam (crista de espuma), em volta da base
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2 + 0.15;
    const r = 1.35 + (k % 3) * 0.1;
    const h = 0.38 + (k % 2) * 0.22;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    // curva no plano radial: sobe de fora para dentro e enrola de volta para fora
    const P = (rad: number, y: number, lat = 0): V3 => [
      s * rad + c * lat,
      0.78 + y,
      c * rad - s * lat,
    ];
    tube(
      b,
      [
        P(r + 0.25, 0, -0.08),
        P(r + 0.05, h * 0.55, -0.03),
        P(r - 0.08, h, 0),
        P(r + 0.12, h * 1.08, 0.04),
        P(r + 0.22, h * 0.82, 0.06),
      ],
      [0.17, 0.14, 0.1, 0.07, 0.02],
      k % 2 ? "#3f80c4" : "#4a8ccf",
      {
        radial: lod(4),
        ell: [1, 0.6],
        ref: [c, 0, -s],
        steps: lod(6),
      },
    );
    tube(
      b,
      [
        P(r - 0.05, h * 0.9, -0.01),
        P(r + 0.1, h * 1.1, 0.03),
        P(r + 0.24, h * 0.86, 0.06),
      ],
      [0.06, 0.05, 0.01],
      FOAM,
      { radial: lod(4), steps: lod(2) },
    );
  }
  // rocha central, coluna partida e ânfora tombada
  rock(b, [0, 0.92, 0], [0.62, 0.26, 0.52], MARBLE_SHADE, 11);
  rock(b, [0.35, 0.9, 0.3], [0.3, 0.2, 0.28], "#c5bfb1", 13, [0, 0.8, 0]);
  rock(b, [-0.4, 0.86, -0.25], [0.32, 0.2, 0.26], "#c5bfb1", 17, [0, -0.5, 0]);
  turn(
    b,
    [
      [0.3, 0.78],
      [0.3, 0.86],
      [0.24, 0.9],
      [0.21, 1.0],
      [0.2, 1.3],
      [0.12, 1.36],
      [0, 1.36],
    ],
    MARBLE,
    [0.95, 0, -0.55],
    14,
  );
  turn(
    b,
    [
      [0, -0.36],
      [0.06, -0.36],
      [0.14, -0.3],
      [0.2, -0.14],
      [0.19, 0.06],
      [0.12, 0.2],
      [0.06, 0.24],
      [0.07, 0.32],
      [0, 0.32],
    ],
    MARBLE_SHADE,
    [-1.02, 0.96, 0.48],
    12,
    [0.3, 0.7, 1.35],
  );
  // ---- a figura (frente para +z), de pé sobre a rocha
  const y0 = 1.1;
  const S = 1.3;
  const at = (x: number, y: number, z: number): V3 => [
    x * S,
    y0 + y * S,
    z * S,
  ];
  const R = (r: number) => r * S;
  // pernas em contrapposto: a direita (+x) leva o peso, a esquerda relaxada e dobrada
  const legR = [R(0.19), R(0.16), R(0.105), R(0.12), R(0.07)];
  tube(
    b,
    [
      at(-0.15, 1.62, 0),
      at(-0.21, 1.25, 0.06),
      at(-0.25, 0.9, 0.1),
      at(-0.26, 0.55, 0.03),
      at(-0.27, 0.1, 0.03),
    ],
    legR,
    MARBLE,
    { radial: lod(8), steps: lod(9) },
  );
  tube(
    b,
    [
      at(0.15, 1.62, 0),
      at(0.2, 1.25, 0.0),
      at(0.24, 0.88, -0.02),
      at(0.27, 0.52, -0.06),
      at(0.29, 0.1, -0.06),
    ],
    legR,
    MARBLE,
    { radial: lod(8), steps: lod(9) },
  );
  ovoid(
    b,
    at(-0.25, 0.9, 0.14),
    [R(0.07), R(0.07), R(0.06)],
    MARBLE,
    [0, 0, 0],
    8,
  );
  ovoid(
    b,
    at(0.24, 0.88, 0.02),
    [R(0.07), R(0.07), R(0.06)],
    MARBLE,
    [0, 0, 0],
    8,
  );
  ovoid(
    b,
    at(-0.27, 0.04, 0.11),
    [R(0.07), R(0.045), R(0.14)],
    MARBLE,
    [0, 0, 0],
    9,
  );
  ovoid(
    b,
    at(0.29, 0.04, 0.02),
    [R(0.07), R(0.045), R(0.14)],
    MARBLE,
    [0, 0, 0],
    9,
  );
  // quadril, tronco em V, peitoral, abdômen e ombros
  ovoid(b, at(0, 1.64, 0), [R(0.28), R(0.17), R(0.18)], MARBLE, [0, 0, 0], 12);
  tube(
    b,
    [
      at(0, 1.6, 0),
      at(0, 1.85, 0.02),
      at(0, 2.06, 0.02),
      at(0, 2.24, 0.02),
      at(0, 2.44, 0),
      at(0, 2.56, -0.01),
    ],
    [R(0.23), R(0.2), R(0.23), R(0.32), R(0.3), R(0.12)],
    MARBLE,
    { ell: [0.56, 1], radial: lod(10) },
  );
  for (const x of [-1, 1]) {
    // peitoral: placa larga e baixa (não redonda), só um pouco para fora do tronco
    ovoid(
      b,
      at(x * 0.14, 2.27, 0.15),
      [R(0.17), R(0.08), R(0.065)],
      MARBLE,
      [-0.15, 0, x * 0.15],
      8,
    );
    ovoid(
      b,
      at(x * 0.41, 2.38, 0),
      [R(0.15), R(0.12), R(0.13)],
      MARBLE,
      [0, 0, x * 0.9],
      8,
    );
    ovoid(
      b,
      at(x * 0.2, 1.86, 0.06),
      [R(0.06), R(0.16), R(0.1)],
      MARBLE_SHADE,
      [0, 0, x * 0.15],
      8,
    );
  }
  for (let r = 0; r < 3; r++)
    for (const x of [-0.065, 0.065])
      ovoid(
        b,
        at(x, 1.9 + r * 0.1, 0.125 + r * 0.01),
        [R(0.06), R(0.045), R(0.035)],
        MARBLE,
        [0, 0, 0],
        6,
      );
  ovoid(
    b,
    at(0, 2.5, -0.03),
    [R(0.22), R(0.07), R(0.12)],
    MARBLE,
    [0, 0, 0],
    9,
  );
  // pescoço e cabeça: barba farta em cachos, bigode, cabelo longo para trás e coroa de pontas
  tube(b, [at(0, 2.48, 0), at(0, 2.66, 0.01)], [R(0.1), R(0.09)], MARBLE, {
    radial: lod(8),
  });
  const hc = at(0, 2.8, 0.02);
  head(b, hc, S, MARBLE, MARBLE_SHADE);
  const hp = (x: number, y: number, z: number): V3 => [
    hc[0] + R(x),
    hc[1] + R(y),
    hc[2] + R(z),
  ];
  ovoid(
    b,
    hp(0, -0.1, 0.07),
    [R(0.11), R(0.12), R(0.08)],
    MARBLE_SHADE,
    [0.25, 0, 0],
    10,
  );
  for (const [x, y, z] of [
    [-0.06, -0.2, 0.1],
    [0.06, -0.2, 0.1],
    [0, -0.25, 0.1],
    [-0.09, -0.12, 0.1],
    [0.09, -0.12, 0.1],
  ] as const)
    ovoid(
      b,
      hp(x, y, z),
      [R(0.035), R(0.065), R(0.03)],
      MARBLE_SHADE,
      [0.3, 0, x * 2],
      6,
    );
  tube(
    b,
    [hp(-0.07, -0.04, 0.13), hp(0, -0.025, 0.155), hp(0.07, -0.04, 0.13)],
    [R(0.012), R(0.02), R(0.012)],
    MARBLE_SHADE,
    { radial: 5 },
  );
  ovoid(
    b,
    hp(0, 0.05, -0.03),
    [R(0.15), R(0.14), R(0.155)],
    MARBLE_SHADE,
    [0, 0, 0],
    10,
  );
  for (const x of [-0.1, -0.03, 0.04, 0.11])
    tube(
      b,
      [hp(x, 0.05, -0.12), hp(x * 1.3, -0.1, -0.2), hp(x * 1.4, -0.3, -0.16)],
      [R(0.05), R(0.04), R(0.015)],
      MARBLE_SHADE,
      { radial: lod(5), steps: lod(4) },
    );
  b.add(new THREE.TorusGeometry(R(0.14), R(0.018), lod(5), lod(16)), GOLD, {
    pos: hp(0, 0.12, -0.01),
    rot: [Math.PI / 2 - 0.12, 0, 0],
  });
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2;
    b.add(new THREE.ConeGeometry(R(0.025), R(0.13), lod(5)), GOLD, {
      pos: hp(Math.sin(ang) * 0.135, 0.19, -0.01 + Math.cos(ang) * 0.135),
      rot: [Math.cos(ang) * 0.2, 0, -Math.sin(ang) * 0.2],
    });
  }
  // pano na cintura (cor da nação): enrolado no quadril, mais longo do lado esquerdo, com pregas e cinto dourado
  const wy = 1.82;
  sheet(
    a,
    drapeGrid(lod(5), lod(16), (t, th) => {
      const sx = Math.sin(th);
      const len =
        0.42 +
        0.42 * Math.max(0, -sx) ** 1.5 +
        0.06 * Math.max(0, Math.cos(th));
      const r =
        (0.27 + 0.07 * t) *
        (1 + (0.02 + 0.07 * t) * Math.sin(th * 8 + 1.2 * t));
      return v3(
        at(sx * r * 1.12, wy - t * len, Math.cos(th) * r * 0.82 + 0.01),
      );
    }),
    WHITE,
    { closed: true, out: at(0, wy - 0.3, 0) },
  );
  b.add(new THREE.TorusGeometry(R(0.29), R(0.022), lod(5), lod(18)), GOLD, {
    pos: at(0, wy, 0.01),
    rot: [Math.PI / 2, 0, 0],
    scale: [1.1, 0.82, 1],
  });
  // braço direito (+x) para baixo segurando o tridente de pé
  const armR = [R(0.12), R(0.13), R(0.085), R(0.1), R(0.065)];
  const rs = at(0.46, 2.38, 0);
  const re = at(0.6, 1.98, 0.06);
  const rw = at(0.73, 1.62, 0.16);
  tube(
    b,
    [rs, lerp3(rs, re, 0.45), re, lerp3(re, rw, 0.35), rw],
    armR,
    MARBLE,
    { radial: lod(8), steps: lod(9) },
  );
  fist(b, at(0.75, 1.56, 0.17), R(0.065), MARBLE, [0, 0, 0]);
  // tridente: haste torneada com anéis, cruzeta curva e três pontas farpadas
  const [tx, , tz] = at(0.75, 0, 0.17);
  const tb = y0 - 0.06;
  const tt = y0 + R(3.15);
  turn(
    b,
    [
      [0, tb],
      [R(0.035), tb],
      [R(0.03), tb + 0.2],
      [R(0.03), tt - 0.3],
      [R(0.045), tt - 0.2],
      [R(0.035), tt],
      [0, tt],
    ],
    GOLD,
    [tx, 0, tz],
    8,
  );
  for (const y of [tb + R(1.1), tb + R(1.8)])
    b.add(new THREE.TorusGeometry(R(0.036), R(0.012), 4, lod(10)), GOLD_DARK, {
      pos: [tx, y, tz],
      rot: [Math.PI / 2, 0, 0],
    });
  tube(
    b,
    [
      [tx - R(0.22), tt + R(0.18), tz],
      [tx - R(0.2), tt + R(0.02), tz],
      [tx, tt - R(0.02), tz],
      [tx + R(0.2), tt + R(0.02), tz],
      [tx + R(0.22), tt + R(0.18), tz],
    ],
    R(0.028),
    GOLD,
    { radial: lod(6) },
  );
  tube(
    b,
    [
      [tx, tt, tz],
      [tx, tt + R(0.5), tz],
    ],
    R(0.03),
    GOLD,
    { radial: lod(6) },
  );
  for (const [dx, h] of [
    [-0.22, 0.38],
    [0, 0.56],
    [0.22, 0.38],
  ] as const) {
    const px = tx + R(dx);
    const py = tt + R(h);
    b.add(new THREE.ConeGeometry(R(0.055), R(0.16), lod(5)), GOLD, {
      pos: [px, py + R(0.06), tz],
    });
    const dir = dx < 0 ? -1 : 1;
    tube(
      b,
      [
        [px, py - R(0.04), tz],
        [px + dir * R(0.06), py - R(0.1), tz],
      ],
      [R(0.02), R(0.004)],
      GOLD,
      { radial: 4 },
    );
    if (dx !== 0)
      tube(
        b,
        [
          [px, tt + R(0.16), tz],
          [px, py, tz],
        ],
        R(0.026),
        GOLD,
        { radial: lod(6) },
      );
  }
  // braço esquerdo estendido à frente sobre o mar, mão aberta com os dedos
  const ls = at(-0.46, 2.38, 0);
  const le = at(-0.74, 2.52, 0.24);
  const lw = at(-0.96, 2.72, 0.48);
  tube(
    b,
    [
      ls,
      lerp3(ls, le, 0.45),
      le,
      lerp3(le, lw, 0.35),
      lw,
      at(-1.0, 2.77, 0.53),
    ],
    [...armR, R(0.05)],
    MARBLE,
    { radial: lod(8), steps: lod(9) },
  );
  ovoid(
    b,
    at(-1.02, 2.79, 0.56),
    [R(0.07), R(0.03), R(0.08)],
    MARBLE,
    [-0.5, -0.7, 0.4],
    8,
  );
  for (let i = 0; i < 4; i++) {
    const f0 = at(-1.05 + i * 0.03, 2.82 + i * 0.01, 0.62 - i * 0.02);
    tube(
      b,
      [
        f0,
        [f0[0] - R(0.04 - i * 0.012), f0[1] + R(0.05), f0[2] + R(0.09)],
        [
          f0[0] - R(0.05 - i * 0.015),
          f0[1] + R(0.09),
          f0[2] + R(0.14 - i * 0.015),
        ],
      ],
      [R(0.017), R(0.015), R(0.011)],
      MARBLE,
      { radial: 5 },
    );
  }
  tube(
    b,
    [at(-0.98, 2.76, 0.54), at(-0.92, 2.8, 0.62), at(-0.9, 2.86, 0.66)],
    [R(0.02), R(0.017), R(0.012)],
    MARBLE,
    { radial: 5 },
  );
  return { base: l.build(), moving: null, height: tt + R(0.66) };
}
