import * as THREE from 'three';
import type { BuildingModel } from './buildingModels.ts';
import { bar, hut, keg, truck } from './epochBarracks.ts';
import { crate } from './epochFactory.ts';
import { layers, type PartBuilder } from './kit.ts';

/**
 * Campo de aviação da Primeira Guerra (23/12, pelas fotos e pelo texto do responsável, `docs/ARQUITETURA_EPOCA.md`): uma
 * fazenda adaptada, igual para todos os países, no terreno de 5×5 células da base aérea. Nada de asfalto, torre
 * envidraçada, luz de pista ou radar: grama, dois hangares Bessonneau de lona, um hangar permanente de teto curvo, casa de
 * fazenda como comando, barracões, tambores e caminhos de terra. As vagas e o eixo do pouso são os de sempre
 * (`AIRBASE_SLOTS`, `AIRBASE_RUNWAY`): os aviões são desenhados pela camada aérea.
 */
type V3 = [number, number, number];
type P2 = [number, number];

/** Chão do campo (a altura em que as rodas assentam na camada aérea). */
const Y = 0.075;
const WOOD = '#80634a';
const WOOD_DARK = '#594433';
const WOOD_LIGHT = '#97795a';
const CANVAS = '#b9a985';
const CANVAS_ALT = '#ad9d79';
const CANVAS_OLD = '#a08f6d';
const DARK = '#2a2621';
const IRON = '#4a4943';
const TIN = '#7f7e76';
const TIN_DARK = '#66655e';
const CHALK = '#d3cbb4';
const DIRT = '#74683f';
const DIRT_DARK = '#665b3a';
const FRAME = '#cdbf9f';

/** Ruído fixo (o campo é sempre o mesmo). */
const rnd = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const mesh = (pos: number[]): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
};

/** Mancha rasa no chão, de contorno livre. */
export function patch(b: PartBuilder, pts: P2[], y: number, color: string): void {
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))));
  g.rotateX(-Math.PI / 2);
  b.add(g, color, { pos: [0, y, 0] });
}

/** Caminho de terra entre pontos, com a largura variando um pouco e o sulco das rodas. */
export function track(b: PartBuilder, pts: P2[], w: number): void {
  const left: P2[] = [];
  const right: P2[] = [];
  pts.forEach(([x, z], i) => {
    const [p, q] = [pts[Math.max(0, i - 1)]!, pts[Math.min(pts.length - 1, i + 1)]!];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const [nx, nz] = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
    const k = (w / 2) * (0.85 + rnd(x, z) * 0.35);
    left.push([x + nx * k, z + nz * k]);
    right.push([x - nx * k, z - nz * k]);
  });
  patch(b, [...left, ...right.reverse()], Y + 0.004, DIRT);
}

/** Campo de grama: malha facetada, gasta onde os aviões passam, com a borda irregular que morre no terreno. */
function field(b: PartBuilder): void {
  grass(b, 4.95, 16, (_cx, cz, n) => {
    // grama pisada nas vagas, rastro das rodas no meio da faixa de pouso e a faixa roçada, mais clara
    if (Math.abs(cz - 0.7) < 0.9 && n > 0.66) return '#5f6a38';
    if (Math.abs(cz - 3.45) < 0.3 && n > 0.4) return '#6c7040';
    if (Math.abs(cz - 3.45) < 1.0) return n < 0.5 ? '#5c6d37' : '#61713b';
    return null;
  });
}

/** Gramado quadrado de meio-lado `H` com a borda irregular; `paint` muda a cor de uma face (nulo = grama). */
export function grass(b: PartBuilder, H: number, N: number, paint: (cx: number, cz: number, n: number) => string | null): void {
  const at = (i: number, j: number): V3 => {
    const edge = i === 0 || j === 0 || i === N || j === N;
    const [u, v] = [(i / N) * 2 - 1, (j / N) * 2 - 1];
    const jit = (k: number) => (rnd(i + k * 7, j + k * 13) - 0.5) * 0.2;
    if (edge) {
      const pull = 0.02 + rnd(i * 3, j * 5) * 0.05;
      return [u * H * (Math.abs(u) === 1 ? 1 - pull : 1), -0.03, v * H * (Math.abs(v) === 1 ? 1 - pull : 1)];
    }
    // o eixo do pouso e as vagas ficam lisos: as rodas não afundam
    return [u * H + jit(1), Y, v * H + jit(2)];
  };
  const tone: Record<string, number[]> = {};
  const face = (p: V3, q: V3, r: V3) => {
    const cx = (p[0] + q[0] + r[0]) / 3;
    const cz = (p[2] + q[2] + r[2]) / 3;
    const n = rnd(Math.round(cx * 3), Math.round(cz * 3));
    const c = paint(cx, cz, n) ?? (n < 0.4 ? '#47602a' : n < 0.8 ? '#4c652d' : '#526a32');
    (tone[c] ??= []).push(...p, ...q, ...r);
  };
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const [p, q, r, s] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      if ((i + j) % 2) {
        face(p, q, r);
        face(p, r, s);
      } else {
        face(p, q, s);
        face(q, r, s);
      }
    }
  for (const [c, pos] of Object.entries(tone)) b.add(mesh(pos), c);
}

/** Lona ou chapa estendida sobre um perfil (x, y), da direita para a esquerda, de `z0` a `z1`. */
function cloth(b: PartBuilder, x: number, a: P2[], c: P2[], z0: number, z1: number, color: string): void {
  const pos: number[] = [];
  for (let i = 0; i + 1 < a.length; i++) {
    const [p, q] = [a[i]!, a[i + 1]!];
    const [r, s] = [c[i]!, c[i + 1]!];
    pos.push(x + p[0], Y + p[1], z0, x + r[0], Y + r[1], z1, x + s[0], Y + s[1], z1);
    pos.push(x + p[0], Y + p[1], z0, x + s[0], Y + s[1], z1, x + q[0], Y + q[1], z0);
  }
  // de baixo, à esquerda, para o alto: a face fica para fora
  for (let i = 0; i < pos.length; i += 9) {
    const [ax, ay, az] = [pos[i + 3]! - pos[i]!, pos[i + 4]! - pos[i + 1]!, pos[i + 5]! - pos[i + 2]!];
    const [bx, by, bz] = [pos[i + 6]! - pos[i]!, pos[i + 7]! - pos[i + 1]!, pos[i + 8]! - pos[i + 2]!];
    const n: V3 = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const m: V3 = [(pos[i]! + pos[i + 3]! + pos[i + 6]!) / 3 - x, (pos[i + 1]! + pos[i + 4]! + pos[i + 7]!) / 3 - Y - 0.2, 0];
    if (n[0] * m[0] + n[1] * m[1] < 0) for (let k = 0; k < 3; k++) [pos[i + 3 + k], pos[i + 6 + k]] = [pos[i + 6 + k]!, pos[i + 3 + k]!];
  }
  b.add(mesh(pos), color);
}

const HALF = 1.12;
const EAVE = 0.52;
const RIDGE = 0.98;
/** Perfil do Bessonneau: rampa de lona até o chão, beiral e as duas águas abauladas até a cumeeira. */
function tentProfile(e: number, sag: number): P2[] {
  const right: P2[] = [
    [HALF + 0.3 + e, 0],
    [HALF + 0.13 + e - sag * 0.8, EAVE * 0.52],
    [HALF + e, EAVE + e],
    ...[0.28, 0.56, 0.8].map((t): P2 => [HALF * (1 - t), EAVE + e - sag + (RIDGE - EAVE) * (t * 1.42 - 0.42 * t * t)]),
    [0, RIDGE + e - sag * 0.4],
  ];
  return [...right, ...right.slice(0, -1).reverse().map(([x, y]): P2 => [-x, y])];
}

/** Hangar Bessonneau: armação de madeira e lona, cortinas recolhidas na boca (+z), escoras e cordas. */
function bessonneau(b: PartBuilder, a: PartBuilder, d: PartBuilder, x: number, z: number, len: number, seed: number): void {
  const bays = 6;
  const [z0, f] = [z - len / 2, z + len / 2];
  const step = len / bays;
  for (let i = 0; i < bays; i++) {
    const [s, e] = [z0 + i * step, z0 + (i + 1) * step];
    const m = (s + e) / 2;
    const n = rnd(i + seed, seed * 3);
    const c = n < 0.35 ? CANVAS_ALT : n < 0.8 ? CANVAS : CANVAS_OLD;
    // a lona cede entre uma tesoura e outra
    cloth(b, x, tentProfile(0, 0), tentProfile(0, 0.022), s, m, c);
    cloth(b, x, tentProfile(0, 0.022), tentProfile(0, 0), m, e, c);
    // costura sobre cada tesoura
    if (i) cloth(b, x, tentProfile(0.007, 0), tentProfile(0.007, 0), s - 0.012, s + 0.012, CANVAS_OLD);
  }
  // faixa da nação de lado a lado, para ler do alto (na foto a lona é lisa)
  cloth(a, x, tentProfile(0.011, 0).slice(2, -2), tentProfile(0.011, 0.012).slice(2, -2), f - step, f - step + 0.16, '#ffffff');
  b.box(0.05, 0.03, len, WOOD_DARK, [x, Y + RIDGE + 0.008, z]);
  // fundo fechado
  const end = tentProfile(0, 0);
  const wall = new THREE.ShapeGeometry(new THREE.Shape([...end].reverse().map(([px, py]) => new THREE.Vector2(-px, py))));
  b.add(wall, CANVAS_OLD, { pos: [x, Y, z0], rot: [0, Math.PI, 0] });
  // interior escuro com as tesouras à vista
  const W = HALF - 0.04;
  b.box(W * 2, 0.012, 0.62, DIRT_DARK, [x, Y + 0.006, f - 0.33]);
  const back = new THREE.ShapeGeometry(new THREE.Shape([...end.slice(2, -2)].map(([px, py]) => new THREE.Vector2(px * 0.97, py - 0.05)).concat([new THREE.Vector2(-W, 0), new THREE.Vector2(W, 0)])));
  b.add(back, DARK, { pos: [x, Y, f - 0.62] });
  for (const s of [-1, 1]) b.box(0.03, EAVE - 0.03, 0.62, '#3a342b', [x + s * W, Y + EAVE / 2 - 0.015, f - 0.32]);
  b.box(1.5, 0.02, 0.6, '#332e27', [x, Y + EAVE + 0.09, f - 0.32]);
  for (const s of [-1, 1]) bar(b, [x + s * 0.7, Y, f - 0.4], [x + s * 0.7, Y + EAVE + 0.08, f - 0.4], 0.036, WOOD);
  // empena de lona sobre a boca, com o arremate de madeira e os remendos claros da foto
  const gable: P2[] = [[-HALF, EAVE - 0.04], [0, EAVE + 0.06], [HALF, EAVE - 0.04], ...end.slice(2, -2)];
  const shape = new THREE.ShapeGeometry(new THREE.Shape(gable.map(([px, py]) => new THREE.Vector2(px, py))));
  b.add(shape, CANVAS_ALT, { pos: [x, Y, f] });
  for (let i = 2; i < end.length - 3; i++) bar(b, [x + end[i]![0], Y + end[i]![1], f + 0.004], [x + end[i + 1]![0], Y + end[i + 1]![1], f + 0.004], 0.04, WOOD_LIGHT);
  for (const [px, py] of [
    [-0.42, 0.7],
    [0.36, 0.68],
    [0.68, 0.61],
  ] as const)
    d.box(0.11, 0.12, 0.012, '#c9bc9b', [x + px, Y + py, f + 0.008], [0, 0, 0.04]);
  // cortinas: dobras de lona de cada lado e a rampa lateral fechada
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) b.box(0.09, EAVE - 0.02, 0.05 + (i % 2) * 0.035, i % 2 ? CANVAS : CANVAS_OLD, [x + s * (HALF - 0.04 - i * 0.076), Y + (EAVE - 0.02) / 2, f + 0.01], [0, s * (i % 2 ? 0.35 : -0.3), 0]);
    const tri: P2[] = [
      [HALF, 0],
      [HALF + 0.3, 0],
      [HALF + 0.13, EAVE * 0.52],
      [HALF, EAVE],
    ];
    const side = new THREE.ShapeGeometry(new THREE.Shape((s > 0 ? tri : [...tri].reverse()).map(([px, py]) => new THREE.Vector2(px * s, py))));
    b.add(side, CANVAS_ALT, { pos: [x, Y, f] });
    // cordas das laterais e da boca
    for (let i = 0; i <= bays; i += 2) {
      const cz = Math.min(f - 0.03, z0 + i * step + 0.02);
      bar(d, [x + s * (HALF + 0.01), Y + EAVE, cz], [x + s * (HALF + 0.44), Y, cz], 0.012, WOOD_DARK);
      d.box(0.03, 0.07, 0.03, WOOD_DARK, [x + s * (HALF + 0.44), Y + 0.03, cz]);
    }
    bar(d, [x + s * 0.34, Y + EAVE + 0.02, f + 0.01], [x + s * 0.5, Y, f + 0.3], 0.01, WOOD_LIGHT);
  }
}

/** Hangar permanente de 1917: teto em arco de chapa ondulada, paredes de tábua com contrafortes e portas de correr. */
function archHangar(b: PartBuilder, g: PartBuilder, a: PartBuilder, x: number, z: number, w: number, len: number): void {
  const wall = 0.56;
  const f = z + len / 2;
  const arc = (r: number, up: number): P2[] =>
    Array.from({ length: 11 }, (_, i) => {
      const t = (i / 10) * 2 - 1;
      return [-t * r, wall + up + 0.42 * (1 - t * t)];
    });
  b.box(w + 0.1, 0.06, len + 0.1, '#8a8069', [x, Y + 0.02, z]);
  b.side([[-w / 2, 0], [w / 2, 0], ...arc(w / 2, 0)], len, '#7d6851', [x, Y, z]);
  const shell = (e: number, z0: number, z1: number, c: string, to = b) => cloth(to, x, arc(w / 2 + 0.06, e), arc(w / 2 + 0.06, e), z0, z1, c);
  const [s0, s1] = [z - len / 2 - 0.06, f + 0.06];
  shell(0.035, s0, s1, TIN);
  for (let i = 0; i <= 7; i++) {
    const c = s0 + 0.02 + (i / 7) * (s1 - s0 - 0.04);
    shell(0.043, c - 0.014, c + 0.014, TIN_DARK);
  }
  shell(0.048, f - 0.36, f - 0.2, '#ffffff', a);
  // testeira do arco
  const rim = arc(w / 2 + 0.05, 0.02);
  for (let i = 0; i < 10; i++) bar(b, [x + rim[i]![0], Y + rim[i]![1], f + 0.05], [x + rim[i + 1]![0], Y + rim[i + 1]![1], f + 0.05], 0.045, WOOD_DARK);
  // contrafortes e janelas das laterais
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const cz = z - len / 2 + 0.12 + (i * (len - 0.24)) / 4;
      b.side(
        [
          [0, 0],
          [0.16, 0],
          [0.05, wall],
          [0, wall],
        ],
        0.07,
        WOOD_DARK,
        [x + s * (w / 2), Y, cz],
        s > 0 ? undefined : [0, Math.PI, 0],
      );
      if (i === 4) continue;
      const wz = cz + (len - 0.24) / 8;
      b.box(0.02, 0.2, 0.24, FRAME, [x + s * (w / 2 + 0.006), Y + 0.34, wz]);
      g.box(0.02, 0.15, 0.19, '#ffffff', [x + s * (w / 2 + 0.012), Y + 0.34, wz]);
    }
  // boca e portas de correr abertas, em trilho de madeira que passa dos lados
  b.box(w * 0.62, wall - 0.04, 0.02, DARK, [x, Y + (wall - 0.04) / 2, f + 0.008]);
  b.box(w + 0.42, 0.045, 0.06, WOOD_DARK, [x, Y + wall + 0.005, f + 0.05]);
  for (const s of [-1, 1]) {
    for (const [k, dz] of [
      [0.37, 0.035],
      [0.49, 0.06],
    ] as const) {
      const cx = x + s * w * k;
      b.box(w * 0.17, wall - 0.03, 0.022, WOOD, [cx, Y + (wall - 0.03) / 2, f + dz]);
      bar(b, [cx - w * 0.07, Y + 0.05, f + dz + 0.014], [cx + w * 0.07, Y + wall - 0.08, f + dz + 0.014], 0.03, WOOD_LIGHT);
      for (const y of [0.05, wall - 0.08]) b.box(w * 0.17, 0.03, 0.012, WOOD_LIGHT, [cx, Y + y, f + dz + 0.014]);
    }
    b.box(0.2, 0.13, 0.02, FRAME, [x + s * 0.3, Y + wall + 0.17, f + 0.01]);
    g.box(0.16, 0.09, 0.02, '#ffffff', [x + s * 0.3, Y + wall + 0.17, f + 0.016]);
  }
}

/** Casa de fazenda que virou o comando: dois andares rebocados, telhado de telha e chaminés nas empenas. */
function farmhouse(b: PartBuilder, g: PartBuilder, a: PartBuilder, x: number, z: number): void {
  const [w, dep, wall, rise] = [1.25, 0.82, 0.82, 0.42];
  const fz = z + dep / 2;
  b.box(w + 0.05, 0.1, dep + 0.05, '#857a68', [x, Y + 0.05, z]);
  b.box(w, wall, dep, '#b8a585', [x, Y + 0.08 + wall / 2, z]);
  const top = Y + 0.08 + wall;
  b.gable(w, dep, rise, '#b8a585', [x, top, z]);
  const ang = Math.atan2(rise, dep / 2);
  const slope = Math.hypot(rise, dep / 2);
  for (const s of [-1, 1]) {
    const at = (up: number, k = 0): V3 => [x, top + rise / 2 - 0.01 + Math.cos(ang) * up - Math.sin(ang) * k, z + s * (dep / 4 + 0.02 + Math.sin(ang) * up + Math.cos(ang) * k)];
    b.box(w + 0.12, 0.04, slope + 0.1, '#875d47', at(0.02), [s * ang, 0, 0]);
    // fiadas de telha
    for (const k of [-0.16, 0.02, 0.2]) b.box(w + 0.12, 0.014, 0.03, '#744d3b', at(0.045, k), [s * ang, 0, 0]);
    b.box(0.15, 0.42, 0.2, '#8d6350', [x + s * (w / 2 - 0.1), top + rise - 0.02, z]);
    b.box(0.19, 0.04, 0.24, '#75503f', [x + s * (w / 2 - 0.1), top + rise + 0.19, z]);
  }
  b.box(w + 0.13, 0.035, 0.07, '#744d3b', [x, top + rise + 0.03, z]);
  for (const y of [0.32, 0.7])
    for (const dx of [-0.42, 0, 0.42]) {
      if (y < 0.5 && dx === 0) continue;
      for (const s of [-1, 1]) {
        const cz = z + s * (dep / 2 + 0.006);
        b.box(0.17, 0.21, 0.02, FRAME, [x + dx, Y + y, cz]);
        g.box(0.12, 0.16, 0.02, '#ffffff', [x + dx, Y + y, cz + s * 0.006]);
        if (s > 0) for (const k of [-1, 1]) b.box(0.06, 0.21, 0.018, '#5f6350', [x + dx + k * 0.125, Y + y, cz + s * 0.004]);
      }
    }
  // porta com alpendre na cor da nação
  b.box(0.2, 0.36, 0.02, WOOD_DARK, [x, Y + 0.27, fz + 0.008]);
  a.box(0.42, 0.025, 0.22, '#ffffff', [x, Y + 0.51, fz + 0.1], [0.22, 0, 0]);
  for (const s of [-1, 1]) b.box(0.025, 0.4, 0.025, WOOD_DARK, [x + s * 0.18, Y + 0.27, fz + 0.19]);
  b.box(0.36, 0.05, 0.2, '#8f8470', [x, Y + 0.025, fz + 0.1]);
}

/** Tambor de metal; `lie` = deitado, com a boca para o lado. */
export function drum(b: PartBuilder, x: number, z: number, y = 0, lie = false, color = '#5d6156'): void {
  const p: V3 = lie ? [x, Y + y + 0.07, z] : [x, Y + y + 0.1, z];
  const rot: V3 | undefined = lie ? [Math.PI / 2, 0, 0] : undefined;
  b.cyl(0.07, 0.07, 0.2, color, p, rot, 7);
  b.cyl(0.077, 0.077, 0.03, IRON, p, rot, 7);
}

/** Depósito de combustível: telheiro aberto de chapa, tambores em pé e deitados e um muro de terra. */
function fuelDump(b: PartBuilder, d: PartBuilder, soil: PartBuilder, x: number, z: number, extra: boolean): void {
  patch(soil, [[x - 0.72, z - 0.45], [x + 0.6, z - 0.5], [x + 0.66, z + 0.44], [x - 0.1, z + 0.56], [x - 0.68, z + 0.42]], Y + 0.005, DIRT_DARK);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.045, sz < 0 ? 0.5 : 0.62, 0.045, WOOD_DARK, [x + sx * 0.44, Y + (sz < 0 ? 0.25 : 0.31), z + sz * 0.27]);
  b.box(1.04, 0.025, 0.76, TIN, [x, Y + 0.57, z], [-0.21, 0, 0]);
  for (let i = 0; i < 4; i++) b.box(0.02, 0.012, 0.76, TIN_DARK, [x - 0.42 + i * 0.28, Y + 0.588, z], [-0.21, 0, 0]);
  b.box(0.9, 0.32, 0.03, WOOD, [x, Y + 0.17, z - 0.28]);
  for (let i = 0; i < 4; i++) drum(b, x - 0.32 + i * 0.2, z - 0.1, 0, false, i === 1 ? '#7a5546' : '#5d6156');
  for (let i = 0; i < 3; i++) drum(b, x - 0.24 + i * 0.19, z + 0.13);
  for (let i = 0; i < 3; i++) drum(d, x + 0.6 - 0.02 * i, z - 0.2 + i * 0.22, 0, true, i ? '#5d6156' : '#7a5546');
  if (extra) for (let i = 0; i < 4; i++) drum(d, x - 0.62, z - 0.24 + i * 0.18, 0, false, i % 2 ? '#7a5546' : '#5d6156');
}

/** Barraca redonda de lona. */
function bellTent(b: PartBuilder, x: number, z: number, turn: number): void {
  b.cyl(0.3, 0.32, 0.1, CANVAS_ALT, [x, Y + 0.05, z], [0, turn, 0], 9);
  b.cyl(0.015, 0.32, 0.44, CANVAS, [x, Y + 0.32, z], [0, turn, 0], 9);
  b.box(0.13, 0.27, 0.02, DARK, [x + Math.sin(turn) * 0.27, Y + 0.13, z + Math.cos(turn) * 0.27], [-0.3, turn, 0]);
}

/** Campo de aviação de 1914 a 1918; `level` acrescenta equipamento da época. */
export function epochAirfield(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const soil = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const s = soil.body;
  field(s);

  // círculo de cal do campo de pouso, como o de Fowlmere visto do alto
  const ring = new THREE.RingGeometry(0.72, 0.785, 40);
  ring.rotateX(-Math.PI / 2);
  s.add(ring, CHALK, { pos: [0, Y + 0.004, 3.45] });
  // cantos do campo riscados a cal
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      patch(s, [[sx * 4.6, 3.45 + sz * 0.98], [sx * 4.6 - sx * 0.5, 3.45 + sz * 0.98], [sx * 4.6 - sx * 0.5, 3.45 + sz * 0.93], [sx * 4.6, 3.45 + sz * 0.93]] as P2[], Y + 0.004, CHALK);
      s.box(0.045, 0.006, 0.4, CHALK, [sx * 4.6, Y + 0.002, 3.45 + sz * 0.78]);
    }

  // terra batida na boca dos hangares e os caminhos entre as construções
  const HX = [-3.3, -0.35] as const;
  const AX = 2.75;
  for (const x of [...HX, AX]) patch(s, [[x - 0.95, -1.35], [x + 0.95, -1.35], [x + 1.12, -0.95], [x + 0.7, -0.45], [x + 0.1, -0.3], [x - 0.62, -0.42], [x - 1.1, -0.9]], Y + 0.003, DIRT);
  track(s, [[-4.75, -3.32], [-3.4, -3.26], [-1.9, -3.32], [-0.2, -3.26], [1.4, -3.32], [3.0, -3.28], [4.75, -3.34]], 0.36);
  track(s, [[-1.83, -3.3], [-1.86, -2.2], [-1.78, -1.2], [-1.9, -0.55]], 0.26);
  track(s, [[1.24, -3.3], [1.2, -2.2], [1.28, -1.2], [1.2, -0.55]], 0.3);

  bessonneau(b, a, d, HX[0], -2.13, 1.75, 1);
  bessonneau(b, a, d, HX[1], -2.13, 1.75, 5);
  archHangar(b, g, a, AX, -2.12, 2.1, 1.72);

  // fila de trás: comando na casa de fazenda, alojamento, oficina e o combustível, longe dos hangares
  farmhouse(b, g, a, -3.85, -4.15);
  hut(b, g, -1.75, -4.2, 1.9, 0.68, 0.42, 0.24, { wall: '#6f5945', roof: '#7b7365', seam: '#5f584c' }, 5, 2, [0.28], Y);
  hut(b, g, 0.75, -4.2, 1.35, 0.76, 0.5, 0.28, { wall: '#7b6149', roof: TIN, seam: TIN_DARK }, 3, 3, [-0.3], Y);
  // oficina: portão largo de duas folhas, uma aberta
  b.box(0.52, 0.44, 0.02, DARK, [0.75, Y + 0.28, -3.808]);
  b.box(0.27, 0.44, 0.025, WOOD, [1.12, Y + 0.28, -3.79]);
  b.box(0.025, 0.44, 0.27, WOOD, [0.49, Y + 0.28, -3.67]);
  fuelDump(b, d, s, 3.75, -4.15, level >= 3);

  // asa em conserto nos cavaletes, hélice encostada e bancada na frente da oficina
  d.box(0.86, 0.022, 0.24, '#8d8059', [1.95, Y + 0.23, -3.86], [0.05, 0.16, 0]);
  for (let i = 0; i < 4; i++) d.box(0.012, 0.012, 0.24, '#75694a', [1.65 + i * 0.2, Y + 0.243, -3.815 - i * 0.032], [0.05, 0.16, 0]);
  for (const x of [1.68, 2.22]) for (const s of [-1, 1]) bar(d, [x + s * 0.07, Y, -3.86], [x, Y + 0.22, -3.86], 0.022, WOOD_DARK);
  bar(d, [1.55, Y, -4.42], [1.5, Y + 0.44, -4.5], 0.036, '#7c4726');

  // flâmula lisa da nação no mastro
  b.cyl(0.018, 0.026, 1.75, '#c9c0a6', [-4.62, Y + 0.87, -3.05], undefined, 6);
  a.side([[0, 0], [0.5, 0.09], [0, 0.24]], 0.014, '#ffffff', [-4.6, Y + 1.46, -3.05]);
  // biruta de lona num mastro de madeira
  b.cyl(0.016, 0.024, 1.15, WOOD_DARK, [4.62, Y + 0.57, 1.95], undefined, 6);
  b.cyl(0.024, 0.052, 0.3, '#b98a5c', [4.46, Y + 1.09, 1.95], [0, 0, 1.75], 7);
  a.cyl(0.036, 0.043, 0.07, '#ffffff', [4.475, Y + 1.088, 1.95], [0, 0, 1.75], 7);

  // caminhão, carga e barris; cavaletes de cauda e calços nas vagas
  truck(b, g, a, 1.75, -3.28, 1, Y);
  for (const [x, z, s, t] of [
    [4.3, -1.35, 0.26, 0.1],
    [4.56, -1.55, 0.22, 0.5],
    [4.32, -1.72, 0.24, -0.2],
    [1.2, -2.62, 0.2, 0.3],
  ] as const)
    crate(b, x, z, s, Y, t);
  crate(d, 4.34, -1.5, 0.2, Y + 0.2, 0.7);
  keg(d, 4.55, -1.2, Y);
  keg(d, -1.98, -2.7, Y);
  for (const x of [-3.3, -1.1, 1.1, 3.3])
    for (const s of [-1, 1]) {
      d.box(0.07, 0.05, 0.05, WOOD_LIGHT, [x + s * 0.24, Y + 0.02, 1.42]);
      if (s > 0) d.box(0.12, 0.13, 0.1, '#6b6f54', [x + 0.95, Y + 0.065, 0.05], [0, 0.4, 0]);
    }

  // cerca de fazenda e a sebe do fundo
  const rail = (p: P2, q: P2) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.round(len / 0.62);
    const alongX = p[1] === q[1];
    for (let i = 0; i <= n; i++) b.box(0.05, 0.32, 0.05, WOOD_DARK, [p[0] + ((q[0] - p[0]) * i) / n, 0.18, p[1] + ((q[1] - p[1]) * i) / n], [0, 0, (rnd(i, p[0] + p[1]) - 0.5) * 0.12]);
    for (const y of [0.17, 0.29]) b.box(alongX ? len : 0.028, 0.034, alongX ? 0.028 : len, WOOD, [(p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2]);
  };
  rail([-4.78, -4.75], [-4.78, -3.55]);
  rail([-4.78, -3.08], [-4.78, -0.6]);
  rail([4.78, -4.75], [4.78, -3.55]);
  rail([4.78, -3.08], [4.78, -0.6]);
  for (let i = 0; i < 13; i++) {
    const x = -4.55 + i * 0.75;
    const r = 0.19 + rnd(i, 4) * 0.1;
    const bush = new THREE.IcosahedronGeometry(r, 0);
    s.add(bush, ['#3f5426', '#486029', '#384b21'][i % 3]!, { pos: [x, 0.1 + r * 0.45, -4.76 + (i % 2) * 0.05], rot: [i, i * 2, 0], scale: [1.25, 0.9, 0.72] });
  }

  // melhorias da época: 3 barraca e mais tambores, 5 telégrafo sem fio e sacos de areia
  if (level >= 3) {
    bellTent(b, 2.55, -4.3, 0.2);
  }
  if (level >= 5) {
    b.cyl(0.02, 0.035, 2.5, WOOD_DARK, [4.5, Y + 1.25, -2.6], undefined, 6);
    for (const y of [1.9, 2.3]) b.box(0.03, 0.03, 0.55, WOOD, [4.5, Y + y, -2.6]);
    for (const s of [-1, 1]) bar(b, [4.5, Y + 2.0, -2.6], [4.5 + (s > 0 ? 0.2 : 0), Y, -2.6 + s * 0.5], 0.01, IRON);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - (r > 1 ? 1 : 0); i++) b.box(0.2, 0.075, 0.12, r % 2 ? '#a3946f' : '#93855f', [-4.55 + i * 0.21 + (r % 2) * 0.08, Y + 0.035 + r * 0.075, -0.35]);
  }
  return { base: l.build(), detail: small.build(), ground: soil.build(), moving: null, height: 1.6, tone: 'epoch' };
}
