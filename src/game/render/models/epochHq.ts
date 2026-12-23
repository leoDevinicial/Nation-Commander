import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuildingModel } from './buildingModels.ts';
import { bar, truck } from './epochBarracks.ts';
import { crate } from './epochFactory.ts';
import { layers, type PartBuilder } from './kit.ts';

/**
 * Centro de Comando da Grande Guerra (23/12, pela imagem de exemplo do responsável, `docs/ARQUITETURA_EPOCA.md`): o mesmo
 * para todos os países, no terreno de 3×3 células de sempre. Sede de pedra sobre um terraço murado com escadaria, bloco
 * de dois andares, pórtico e torre com a sala de observação envidraçada. 1914: pedra amarelada, colunas redondas e um
 * mastro só. 1939: concreto, holofote que gira, torre de rádio e garagem. Sem coroa nem estrela (o modo não tem
 * símbolos): no lugar delas, um painel liso na cor da nação.
 */
type V3 = [number, number, number];

/** Piso do terraço. */
const T = 0.42;
/** Bloco principal: meia largura, fundo, frente e topo. */
const W = 2.12;
const Z0 = -1.95;
const Z1 = 1.0;
const TOP = 2.62;
/** Vão da rampa da garagem no muro (1939), em x. */
const RAMP = [1.2, 2.1] as const;
const DARK = '#2b2926';
const IRON = '#44464a';
const WOOD = '#6b533d';

const LOOK = {
  1: { wall: '#b3a284', dark: '#8f8067', trim: '#cbbc9d', floor: '#94897a', roof: '#6a665f', door: '#3f372e' },
  2: { wall: '#a8a08e', dark: '#868072', trim: '#c0b8a4', floor: '#8f8a80', roof: '#606162', door: '#3a3d3e' },
} as const;
type Look = (typeof LOOK)[1 | 2];

/** Tronco de pirâmide de base quadrada (sala envidraçada que abre para cima). */
function taper(b: PartBuilder, bottom: number, top: number, h: number, color: string, pos: V3): void {
  const g = new THREE.CylinderGeometry(top / Math.SQRT2, bottom / Math.SQRT2, h, 4, 1).toNonIndexed();
  g.rotateY(Math.PI / 4);
  g.computeVertexNormals();
  b.add(g, color, { pos });
}

/** Janela numa parede: `face` 0 frente (+z), 1 direita (+x), 2 fundos, 3 esquerda. */
function win(b: PartBuilder, g: PartBuilder, L: Look, face: number, u: number, y: number, w: number, h: number, at: number): void {
  const s = face === 0 || face === 1 ? 1 : -1;
  const put = (p: PartBuilder, pw: number, ph: number, pd: number, c: string, dy: number, out: number) =>
    face % 2 === 0 ? p.box(pw, ph, pd, c, [u, y + dy, at + s * out]) : p.box(pd, ph, pw, c, [at + s * out, y + dy, u]);
  put(b, w + 0.1, h + 0.1, 0.03, L.trim, 0, 0.005);
  put(g, w, h, 0.03, '#ffffff', 0, 0.014);
  put(b, w + 0.16, 0.05, 0.09, L.trim, -h / 2 - 0.05, 0.03);
  if (face === 0) put(b, 0.022, h, 0.012, DARK, 0, 0.032);
}

/** Muro do terraço com pilares e capa. */
function terraceWall(b: PartBuilder, L: Look, war: 1 | 2): void {
  const R = 2.8;
  const h = 0.3;
  const run = (x0: number, z0: number, x1: number, z1: number) => {
    const ax = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const len = ax ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    const c: V3 = [(x0 + x1) / 2, T + h / 2, (z0 + z1) / 2];
    b.box(ax ? len : 0.12, h, ax ? 0.12 : len, L.wall, c);
    b.box(ax ? len : 0.18, 0.05, ax ? 0.18 : len, L.trim, [c[0], T + h + 0.02, c[2]]);
  };
  run(-R, -R, R, -R);
  run(-R, -R, -R, 2.2);
  run(R, -R, R, 2.2);
  run(-R, 2.2, -0.86, 2.2);
  // 1939: o muro abre à direita para a rampa da garagem
  run(0.86, 2.2, war === 1 ? R : RAMP[0], 2.2);
  if (war === 2) run(RAMP[1], 2.2, R, 2.2);
  for (const [x, z, k] of [
    [-R, -R, 1],
    [R, -R, 1],
    [-R, -0.3, 1],
    [R, -0.3, 1],
    [-R, 2.2, 1.25],
    [R, 2.2, 1.25],
    [-1.83, 2.2, 1],
    ...(war === 1 ? ([[1.83, 2.2, 1]] as const) : RAMP.map((x) => [x, 2.2, 1] as const)),
    [-0.86, 2.2, 1.35],
    [0.86, 2.2, 1.35],
  ] as const) {
    b.box(0.22, T + 0.38 * k, 0.22, L.wall, [x, (T + 0.38 * k) / 2, z]);
    b.box(0.28, 0.06, 0.28, L.trim, [x, T + 0.38 * k + 0.02, z]);
  }
}

/** Guarda-corpo de ferro no contorno de um telhado. */
function railing(b: PartBuilder, x0: number, z0: number, x1: number, z1: number, y: number): void {
  const pts: [number, number][] = [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % 4]!;
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.7));
    for (let k = 0; k < n; k++) {
      const [x, z] = [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n];
      bar(b, [x, y, z], [x, y + 0.24, z], 0.028, IRON);
    }
    for (const h of [0.13, 0.24]) bar(b, [p[0], y + h, p[1]], [q[0], y + h, q[1]], 0.022, IRON);
  });
}

function sandbags(b: PartBuilder, x: number, z: number, n: number): void {
  for (let r = 0; r < 3; r++) for (let i = 0; i < n - r; i++) b.box(0.21, 0.09, 0.15, r % 2 ? '#a3946f' : '#93855f', [x + (i - (n - 1 - r) / 2) * 0.22, 0.12 + 0.045 + r * 0.09, z]);
}

function lampPost(b: PartBuilder, g: PartBuilder, x: number, z: number): void {
  b.cyl(0.022, 0.035, 0.6, DARK, [x, T + 0.3, z], undefined, 6);
  g.box(0.1, 0.13, 0.1, '#ffffff', [x, T + 0.66, z]);
  b.box(0.13, 0.03, 0.13, DARK, [x, T + 0.74, z]);
}

/** Antena de rádio da época: mastro fino com a travessa de varetas. */
function aerial(b: PartBuilder, x: number, z: number, y: number, h: number, turn: number): void {
  b.cyl(0.018, 0.034, h, IRON, [x, y + h / 2, z], undefined, 6);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = (u: number): V3 => [x + u * c, y + h * 0.82, z + u * s];
  bar(b, at(-0.38), at(0.38), 0.028, IRON);
  for (let i = -2; i <= 2; i++) {
    const p = at(i * 0.17);
    bar(b, [p[0], p[1] - 0.11, p[2]], [p[0], p[1] + 0.11, p[2]], 0.018, IRON);
  }
}

/** Centro de Comando da época: `war` 1 (1914) ou 2 (1939); `level` acrescenta equipamento da época. */
export function epochHq(war: 1 | 2, level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const L = LOOK[war];

  // chão, terraço e escadaria
  b.box(5.9, 0.12, 5.9, L.dark, [0, 0.06, 0]);
  b.box(5.7, T, 5.06, L.floor, [0, T / 2, -0.31]);
  for (let i = 0; i < 4; i++) b.box(1.52, T - i * 0.085, 0.14, i % 2 ? L.trim : L.wall, [0, (T - i * 0.085) / 2, 2.28 + i * 0.14]);
  terraceWall(b, L, war);

  // bloco principal: embasamento, paredes, cordões, cornija e platibanda
  const cz = (Z0 + Z1) / 2;
  const depth = Z1 - Z0;
  b.box(W * 2 + 0.12, 0.3, depth + 0.12, L.dark, [0, T + 0.15, cz]);
  b.box(W * 2, TOP - T, depth, L.wall, [0, (T + TOP) / 2, cz]);
  b.box(W * 2 + 0.1, 0.07, depth + 0.1, L.trim, [0, T + 1.16, cz]);
  b.box(W * 2 + 0.18, 0.1, depth + 0.18, L.trim, [0, TOP - 0.06, cz]);
  a.box(W * 2 + 0.03, 0.1, depth + 0.03, '#ffffff', [0, TOP - 0.17, cz]);
  b.box(W * 2 - 0.1, 0.03, depth - 0.1, L.roof, [0, TOP + 0.005, cz]);
  for (const s of [-1, 1]) {
    b.box(W * 2 + 0.06, 0.16, 0.1, L.wall, [0, TOP + 0.07, s > 0 ? Z1 : Z0]);
    b.box(0.1, 0.16, depth, L.wall, [s * W, TOP + 0.07, cz]);
    // cunhais e pedras em relevo, poucos e chapados
    for (const z of [Z0, Z1])
      for (let i = 0; i < 5; i++)
        b.box(i % 2 ? 0.34 : 0.22, 0.17, i % 2 ? 0.22 : 0.34, L.trim, [s * (W + 0.025 - (i % 2 ? 0.17 : 0.11)), T + 0.44 + i * 0.4, z + Math.sign(z) * (0.025 - (i % 2 ? 0.11 : 0.17))]);
  }

  // janelas: dois andares
  const y1 = T + 0.72;
  const y2 = T + 1.62;
  const garage = war === 2;
  for (const y of [y1, y2]) {
    for (const s of [-1, 1]) for (const u of [1.03, 1.4, 1.77]) if (!(garage && s > 0 && y === y1 && u > 1.3)) win(b, g, L, 0, s * u, y, 0.22, 0.42, Z1);
    for (const u of [-1.45, -0.75, -0.05, 0.6]) {
      win(b, g, L, 1, u, y, 0.24, 0.42, W);
      win(b, g, L, 3, u, y, 0.24, 0.42, -W);
    }
    for (const u of [-1.6, -0.8, 0, 0.8, 1.6]) win(b, g, L, 2, u, y, 0.26, 0.42, Z0);
  }

  // corpo central saliente, com as pilastras, e a torre acima dele
  const f = Z1 + 0.14;
  b.box(1.5, TOP - T + 0.12, 0.3, L.wall, [0, (T + TOP + 0.12) / 2, f - 0.15]);
  for (const s of [-1, 1]) {
    b.box(0.2, TOP - T + 0.26, 0.2, L.trim, [s * 0.72, (T + TOP + 0.26) / 2, f - 0.02]);
    b.box(0.26, 0.07, 0.26, L.trim, [s * 0.72, TOP + 0.27, f - 0.02]);
  }
  const tz = 0.3;
  const ty = 3.5;
  b.box(1.42, ty - TOP, 1.5, L.wall, [0, (TOP + ty) / 2, tz]);
  b.box(1.56, 0.09, 1.64, L.trim, [0, ty, tz]);
  b.box(1.0, 0.5, 0.6, L.wall, [0, TOP + 0.25, tz - 1.0]);
  b.box(1.06, 0.06, 0.66, L.trim, [0, TOP + 0.52, tz - 1.0]);
  // sala de observação: vidro inclinado para fora, montantes e laje em balanço
  taper(b, 1.36, 1.42, 0.12, L.wall, [0, ty + 0.1, tz]);
  taper(g, 1.38, 1.62, 0.42, '#ffffff', [0, ty + 0.36, tz]);
  for (let i = 0; i < 4; i++)
    for (const u of [-1, -0.34, 0.34, 1]) {
      const p = (r: number, y: number): V3 => (i % 2 ? [(i === 1 ? 1 : -1) * r, y, tz + u * r] : [u * r, y, tz + (i ? -1 : 1) * r]);
      if (u < 1) bar(b, p(0.695, ty + 0.15), p(0.815, ty + 0.57), 0.06, L.trim);
    }
  const ry = ty + 0.66;
  b.box(1.82, 0.17, 1.82, L.trim, [0, ry, tz]);
  a.box(1.835, 0.06, 1.835, '#ffffff', [0, ry - 0.02, tz]);
  b.box(1.66, 0.03, 1.66, L.roof, [0, ry + 0.095, tz]);
  for (const s of [-1, 1]) {
    b.box(1.82, 0.09, 0.09, L.wall, [0, ry + 0.12, tz + s * 0.865]);
    b.box(0.09, 0.09, 1.82, L.wall, [s * 0.865, ry + 0.12, tz]);
  }

  // pórtico: laje, colunas e a porta dupla
  const py = T + 1.12;
  b.box(1.86, 0.14, 1.0, L.trim, [0, py, f + 0.44]);
  b.box(1.72, 0.05, 0.9, L.floor, [0, py + 0.09, f + 0.44]);
  a.box(1.875, 0.055, 1.01, '#ffffff', [0, py - 0.02, f + 0.44]);
  for (const s of [-1, 1])
    if (war === 1)
      for (const x of [0.76, 0.5]) {
        b.cyl(0.07, 0.085, 0.92, L.trim, [s * x, T + 0.53, f + 0.82], undefined, 8);
        b.box(0.21, 0.08, 0.21, L.trim, [s * x, T + 0.04, f + 0.82]);
        b.box(0.2, 0.07, 0.2, L.trim, [s * x, T + 1.02, f + 0.82]);
      }
    else {
      b.box(0.24, 1.05, 0.26, L.wall, [s * 0.74, T + 0.525, f + 0.78]);
      b.box(0.3, 0.1, 0.32, L.dark, [s * 0.74, T + 0.05, f + 0.78]);
    }
  b.box(0.72, 0.94, 0.05, L.trim, [0, T + 0.47, f + 0.01]);
  b.box(0.58, 0.84, 0.06, L.door, [0, T + 0.42, f + 0.02]);
  b.box(0.02, 0.84, 0.02, DARK, [0, T + 0.42, f + 0.055]);
  for (const s of [-1, 1]) g.box(0.17, 0.26, 0.02, '#ffffff', [s * 0.145, T + 0.6, f + 0.05]);

  if (war === 1) {
    // três janelas sobre o pórtico e o painel liso da nação na torre (no lugar da coroa da imagem)
    for (const u of [-0.42, 0, 0.42]) win(b, g, L, 0, u, y2 + 0.06, 0.24, 0.42, f);
    b.box(0.56, 0.6, 0.05, L.trim, [0, TOP + 0.44, tz + 0.755]);
    a.box(0.44, 0.48, 0.05, '#ffffff', [0, TOP + 0.44, tz + 0.77]);
    // mastro com flâmula lisa e tirantes
    const [mx, mz] = [-1.02, -0.35];
    b.box(0.24, 0.2, 0.24, L.dark, [mx, TOP + 0.1, mz]);
    b.cyl(0.03, 0.055, 3.1, IRON, [mx, TOP + 1.65, mz], undefined, 8);
    b.sphere(0.075, IRON, [mx, TOP + 3.24, mz], undefined, 6);
    a.side(
      [
        [0, 0.42],
        [0.8, 0.21],
        [0, 0],
      ],
      0.02,
      '#ffffff',
      [mx + 0.04, TOP + 2.68, mz],
    );
    for (const [x, z] of [
      [-1.95, 0.7],
      [-1.95, -1.6],
      [0.3, -1.7],
    ] as const)
      bar(b, [mx, TOP + 2.5, mz], [x, TOP + 0.05, z], 0.014, DARK);
    // chaminé, claraboia e caixas no telhado
    b.box(0.3, 0.62, 0.3, L.wall, [-1.72, TOP + 0.31, -0.5]);
    b.box(0.38, 0.08, 0.38, L.trim, [-1.72, TOP + 0.62, -0.5]);
    b.box(0.44, 0.1, 0.3, L.dark, [0, ry + 0.16, tz]);
  } else {
    // painel alto e liso da nação sobre o pórtico (no lugar da estrela da imagem)
    b.box(0.92, 1.22, 0.06, L.trim, [0, TOP - 0.28, f + 0.02]);
    a.box(0.74, 1.04, 0.06, '#ffffff', [0, TOP - 0.28, f + 0.035]);
    win(b, g, L, 0, 0, TOP + 0.56, 0.4, 0.34, tz + 0.75);
    // torre de rádio treliçada na laje de cima
    const [y0, h] = [ry + 0.1, 1.55];
    b.box(0.6, 0.08, 0.6, IRON, [0, y0 + 0.04, tz]);
    const C4 = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const;
    const leg = (i: number, t: number): V3 => {
      const r = 0.23 - 0.18 * t;
      return [C4[i % 4]![0] * r, y0 + 0.08 + h * t, tz + C4[i % 4]![1] * r];
    };
    for (let i = 0; i < 4; i++) {
      bar(b, leg(i, 0), leg(i, 1), 0.034, IRON);
      for (let k = 0; k < 5; k++) bar(b, leg(i + (k % 2), k / 5), leg(i + ((k + 1) % 2), (k + 1) / 5), 0.022, IRON);
    }
    b.box(0.22, 0.04, 0.22, IRON, [0, y0 + 0.08 + h * 0.86, tz]);
    b.cyl(0.012, 0.024, 0.62, IRON, [0, y0 + h + 0.38, tz], undefined, 6);
    // antenas de varetas e a haste
    aerial(b, -1.12, -0.62, TOP, 2.3, 0.35);
    aerial(b, 0.66, tz - 0.62, ry + 0.1, 1.15, -0.3);
    b.cyl(0.014, 0.024, 1.5, IRON, [0.72, ry + 0.8, tz + 0.1], undefined, 6);
    bar(b, [0, y0 + h, tz], [-1.12, TOP + 1.7, -0.62], 0.012, DARK);
    railing(b, -W, Z0, W, Z1, TOP + 0.15);
    railing(b, -0.86, tz - 0.86, 0.86, tz + 0.86, ry + 0.16);
    // casa de máquinas com chaminé, à direita
    b.box(0.62, 0.46, 0.6, L.wall, [1.6, TOP + 0.23, -0.9]);
    b.box(0.7, 0.06, 0.68, L.trim, [1.6, TOP + 0.48, -0.9]);
    b.cyl(0.05, 0.06, 0.6, IRON, [1.72, TOP + 0.8, -0.9], undefined, 8);
    // garagem na ala direita, com o caminhão saindo
    b.box(0.86, 0.98, 0.05, L.trim, [1.62, T + 0.49, Z1 + 0.01]);
    b.box(0.7, 0.88, 0.05, DARK, [1.62, T + 0.44, Z1 + 0.022]);
    b.side(
      [
        [-2.92, 0],
        [-2.2, 0],
        [-2.2, T],
        [-2.92, 0.13],
      ],
      0.78,
      L.floor,
      [(RAMP[0] + RAMP[1]) / 2, 0, 0],
      [0, Math.PI / 2, 0],
    );
    // pedestal do holofote
    b.box(0.5, 0.16, 0.5, L.dark, [-1.5, TOP + 0.08, 0.3]);
    b.cyl(0.13, 0.18, 0.2, IRON, [-1.5, TOP + 0.26, 0.3], undefined, 8);
  }

  // alpendre de zinco na lateral esquerda, com a carga embaixo
  const roof = war === 1 ? '#6f6f6c' : '#626669';
  const [az, al] = war === 1 ? [-0.35, 1.9] : [0.1, 1.2];
  const ang = Math.atan2(0.26, 0.6);
  b.box(0.68, 0.035, al, roof, [-W - 0.28, T + 1.02, az], [0, 0, ang]);
  for (let i = 0; i < 5; i++) b.box(0.68, 0.02, 0.02, IRON, [-W - 0.28, T + 1.045, az - al / 2 + ((i + 0.5) * al) / 5], [0, 0, ang]);
  for (const k of [-0.46, 0.46]) b.box(0.05, 0.9, 0.05, WOOD, [-W - 0.5, T + 0.45, az + k * al]);
  const put = (x: number, z: number, s: number, y = T, turn = 0) => crate(d, x, z, s, y, turn);
  put(-2.42, az - 0.3, 0.32);
  put(-2.42, az - 0.3, 0.26, T + 0.27, 0.2);
  put(-2.4, az + 0.25, 0.28, T, 0.1);

  // terraço e calçada: caixas, sacos de areia e postes
  put(-1.9, 1.5, 0.27);
  put(-1.6, 1.52, 0.25, T, 0.15);
  put(-1.88, 1.5, 0.2, T + 0.23, 0.3);
  if (war === 1) {
    put(1.35, 1.5, 0.3);
    put(1.34, 1.5, 0.22, T + 0.25, 0.25);
    put(1.9, 1.62, 0.26, T, 0.12);
    put(-1.3, -0.95, 0.42, TOP + 0.02, 0.1);
    put(-1.35, 0.35, 0.34, TOP + 0.02, -0.1);
    put(1.5, -0.6, 0.44, TOP + 0.02, 0.05);
  } else put(1.35, 0.35, 0.28, TOP + 0.02, 0.2);
  put(-1.34, 2.55, 0.22, 0.12, 0.1);
  put(-1.06, 2.58, 0.2, 0.12, -0.15);
  sandbags(d, -2.2, 2.55, 3);
  if (war === 1) sandbags(d, 2.1, 2.55, 4);
  for (const x of [-1.12, 1.12]) lampPost(b, g, x, 2.0);

  // melhorias da época: 3 posto de sacos de areia, 6 guaritas na escadaria, 9 bandeirolas compridas na fachada e outro mastro
  if (level >= 3) {
    sandbags(b, -1.75, 2.72, 3);
    if (war === 1) sandbags(b, 1.35, 2.72, 3);
    else sandbags(b, 2.52, 2.55, 2);
    put(0.95, 1.55, 0.24, T, 0.3);
    put(2.4, 0.4, 0.3);
    put(2.4, 0.4, 0.22, T + 0.25, 0.2);
  }
  if (level >= 6)
    for (const s of [-1, 1]) {
      const x = s * 2.42;
      b.box(0.36, 0.82, 0.36, WOOD, [x, T + 0.41, 1.72]);
      b.box(0.2, 0.62, 0.02, DARK, [x, T + 0.33, 1.905]);
      a.box(0.37, 0.07, 0.37, '#ffffff', [x, T + 0.74, 1.72]);
      taper(b, 0.46, 0.04, 0.2, L.roof, [x, T + 0.92, 1.72]);
    }
  if (level >= 9) {
    for (const s of [-1, 1]) a.box(0.13, 1.25, 0.03, '#ffffff', [s * 1.215, TOP - 0.86, Z1 + 0.05]);
    if (war === 1) aerial(b, 1.55, -1.45, TOP, 1.9, 0.2);
    else aerial(b, 1.1, -1.5, TOP, 2.0, 0.2);
  }

  // holofote de 1939: gira devagar sobre o pedestal
  let moving: BuildingModel['moving'] = null;
  if (war === 2) {
    const m = layers();
    for (const s of [-1, 1]) m.body.box(0.04, 0.34, 0.1, IRON, [s * 0.22, 0.13, 0]);
    m.body.box(0.48, 0.04, 0.14, IRON, [0, -0.02, 0]);
    m.body.cyl(0.19, 0.15, 0.3, '#565a55', [0, 0.27, 0], [Math.PI / 2 - 0.35, 0, 0], 12);
    m.glass.cyl(0.165, 0.165, 0.02, '#ffffff', [0, 0.27 + Math.sin(0.35) * 0.155, Math.cos(0.35) * 0.155], [Math.PI / 2 - 0.35, 0, 0], 12);
    moving = { layers: m.build(), pivot: [-1.5, TOP + 0.38, 0.3], kind: 'spin' };
  }
  const base = l.build();
  if (war === 2) {
    // caminhão saindo da garagem, de frente para a rampa (o modelo aponta para +x: gira e entra na malha da base)
    const t = layers();
    truck(t.body, t.glass, t.accent, 0, 0, 2, 0);
    const car = t.build();
    for (const k of ['body', 'accent', 'glass'] as const) {
      car[k]
        .scale(1.25, 1.25, 1.25)
        .rotateY(-Math.PI / 2)
        .translate((RAMP[0] + RAMP[1]) / 2, T, 1.58);
      base[k] = mergeGeometries([base[k], car[k]])!;
    }
  }
  return { base, detail: small.build(), moving, height: 6, tone: 'epoch' };
}
