import * as THREE from 'three';
import type { BuildingModel } from './buildingModels.ts';
import { drum, grass, mesh, patch, track } from './epochAirfield.ts';
import { bar, hut, truck } from './epochBarracks.ts';
import { crate } from './epochFactory.ts';
import { layers, type PartBuilder } from './kit.ts';

/**
 * Hangar de Zepelins (23/12, projeto de 1914; pelas duas fotos do responsável, `docs/ARQUITETURA_EPOCA.md`): galpão alto de
 * seção poligonal, com as duas folhas gigantes corridas para os lados da boca, a treliça de aço por dentro, as faixas de
 * janela no teto e o mastro de amarração sobre rodas do lado de fora. Igual para todos os países, terreno de 6×6 células.
 * O zepelim é desenhado pela `Airships`, nas duas amarrações de `HANGAR_MOORS`: uma dentro do galpão, outra no mastro.
 */
type P2 = [number, number];

/** Amarrações no referencial do prédio, de proa para +z: a primeira dentro do galpão, a segunda no mastro. */
export const HANGAR_MOORS: readonly { x: number; z: number; alt: number }[] = [
  { x: -1.7, z: -0.55, alt: 1.75 },
  { x: 4.2, z: -0.75, alt: 2.15 },
];
/** Galpão: eixo, meia largura, fundo e boca, altura do pé-direito e da cumeeira. */
export const SHED = { x: HANGAR_MOORS[0]!.x, half: 2.15, back: -5.65, mouth: 4.25, wall: 2.75, top: 4.6 };

const Y = 0.075;
const SHEET = '#a59d8a';
const SHEET_ALT = '#9a927f';
const SHEET_OLD = '#8d8574';
const ROOF = '#827b6d';
const ROOF_ALT = '#787164';
const INNER = '#4b463d';
const INNER_ROOF = '#3b3731';
const STEEL = '#6a665b';
const STEEL_DK = '#4a4841';
const WOOD = '#80634a';
const WOOD_DARK = '#594433';
const PLANK = '#8b7a5c';
const DIRT = '#74683f';

/** Seção do galpão, da direita para a esquerda: parede, chanfro e as duas águas quase planas. */
function section(e: number): P2[] {
  const r: P2[] = [
    [SHED.half + e, 0],
    [SHED.half + e, SHED.wall + e * 0.4],
    [1.28 + e * 0.6, 4.12 + e * 0.8],
    [0, SHED.top + e],
  ];
  return [...r, ...r.slice(0, -1).reverse().map(([x, y]): P2 => [-x, y])];
}

/** Faixa da casca entre `z0` e `z1`, só nos trechos `from..to` da seção; `inward` mostra a face de dentro. */
function shell(b: PartBuilder, e: number, z0: number, z1: number, from: number, to: number, color: string, inward = false): void {
  const p = section(e);
  const pos: number[] = [];
  for (let i = from; i < to; i++) {
    const [a, c] = [p[i]!, p[i + 1]!];
    const q = [a[0], a[1], z0, c[0], c[1], z1, a[0], a[1], z1, a[0], a[1], z0, c[0], c[1], z0, c[0], c[1], z1];
    if (inward) for (let k = 0; k < 18; k += 9) for (let m = 0; m < 3; m++) [q[k + 3 + m], q[k + 6 + m]] = [q[k + 6 + m]!, q[k + 3 + m]!];
    pos.push(...q);
  }
  for (let i = 0; i < pos.length; i += 3) {
    pos[i]! += SHED.x;
    pos[i + 1]! += Y;
  }
  b.add(mesh(pos), color);
}

function shed(b: PartBuilder, g: PartBuilder, a: PartBuilder, d: PartBuilder): void {
  const { x, half, back, mouth, wall, top } = SHED;
  const bays = 8;
  const step = (mouth - back) / bays;
  for (let i = 0; i < bays; i++) {
    const [z0, z1] = [back + i * step, back + (i + 1) * step];
    const w = [SHEET, SHEET_ALT, SHEET, SHEET_OLD][i % 4]!;
    const r = i % 2 ? ROOF : ROOF_ALT;
    for (const [f, t] of [
      [0, 1],
      [5, 6],
    ] as const)
      shell(b, 0, z0, z1, f, t, w);
    shell(b, 0, z0, z1, 1, 5, r);
    shell(b, -0.06, z0, z1, 0, 1, INNER, true);
    shell(b, -0.06, z0, z1, 5, 6, INNER, true);
    shell(b, -0.06, z0, z1, 1, 5, INNER_ROOF, true);
    // janelas: a faixa do chanfro (a claraboia da foto de dentro) e a fileira alta da parede
    for (const s of [-1, 1]) {
      const ang = Math.atan2(4.12 - wall, half - 1.28);
      const at = (k: number, up: number): [number, number, number] => [x + s * (half + (1.28 - half) * k + Math.sin(ang) * up), Y + wall + (4.12 - wall) * k + Math.cos(ang) * up, (z0 + z1) / 2];
      g.box(0.42, 0.02, step * 0.7, '#ffffff', at(0.5, 0.012), [0, 0, -s * ang]);
      g.box(0.42, 0.02, step * 0.7, '#ffffff', at(0.5, -0.075), [0, 0, -s * ang]);
      for (const k of [-1, 1]) b.box(0.03, 0.035, step * 0.76, STEEL_DK, [at(0.5, 0)[0] + k * 0.22 * Math.cos(ang), at(0.5, 0)[1] - s * s * k * 0.22 * Math.sin(ang) + 0.012, (z0 + z1) / 2], [0, 0, -s * ang]);
      g.box(0.02, 0.34, step * 0.62, '#ffffff', [x + s * (half + 0.012), Y + 1.95, (z0 + z1) / 2]);
      d.box(0.016, 0.03, step * 0.66, STEEL_DK, [x + s * (half + 0.024), Y + 1.95, (z0 + z1) / 2]);
    }
  }
  // costelas de aço por fora, sobre cada emenda
  const rib = section(0.03);
  for (let i = 0; i <= bays; i++) {
    const z = i === bays ? mouth - 0.02 : back + i * step + (i ? 0 : 0.02);
    for (let k = 0; k < 6; k++) {
      const [p, q] = [rib[k]!, rib[k + 1]!];
      bar(b, [x + p[0], Y + p[1], z], [x + q[0], Y + q[1], z], i === bays ? 0.12 : 0.055, i === bays ? STEEL : STEEL_DK);
    }
  }
  // sapata, cumeeira e os respiros do gás no alto
  for (const s of [-1, 1]) b.box(0.16, 0.2, mouth - back, '#82796a', [x + s * (half + 0.03), Y + 0.08, (mouth + back) / 2]);
  b.box(0.34, 0.1, mouth - back - 0.5, ROOF_ALT, [x, Y + top + 0.05, (mouth + back) / 2]);
  for (const z of [-4.2, -1.9, 0.4, 2.7]) {
    b.box(0.3, 0.2, 0.44, STEEL, [x, Y + top + 0.18, z]);
    b.gable(0.4, 0.54, 0.1, ROOF, [x, Y + top + 0.28, z]);
  }
  // faixa da nação de lado a lado do teto, perto da boca
  shell(a, 0.022, mouth - step * 0.86, mouth - step * 0.5, 2, 4, '#ffffff');

  // fundo fechado, com a porta pequena por onde entra a luz
  const face = new THREE.Shape([...section(0)].reverse().map(([px, py]) => new THREE.Vector2(px, py)));
  b.add(new THREE.ShapeGeometry(face), SHEET_ALT, { pos: [x, Y, back], rot: [0, Math.PI, 0] });
  b.add(new THREE.ShapeGeometry(face), INNER_ROOF, { pos: [x, Y, back + 0.05] });
  b.box(0.62, 0.92, 0.02, '#d8cfb6', [x - 0.95, Y + 0.46, back + 0.07]);
  b.box(0.7, 1, 0.03, WOOD_DARK, [x + 0.95, Y + 0.5, back - 0.01]);
  for (const k of [-1.1, 0, 1.1]) b.box(0.06, wall + 0.6, 0.05, STEEL_DK, [x + k, Y + (wall + 0.6) / 2, back - 0.02]);

  // treliça por dentro: pórticos afastados da parede, ligados a ela em zigue-zague
  const inner = section(-0.34);
  const outer = section(-0.07);
  for (let i = 3; i < bays; i++) {
    const z = back + i * step + step * 0.5;
    for (let k = 0; k < 6; k++) {
      const [p, q] = [inner[k]!, inner[k + 1]!];
      bar(b, [x + p[0], Y + p[1], z], [x + q[0], Y + q[1], z], 0.045, STEEL);
      const n = k === 0 || k === 5 ? 4 : 2;
      const [u, v] = [outer[k]!, outer[k + 1]!];
      for (let j = 0; j < n; j++) {
        const [s, t] = [j / n, (j + 1) / n];
        const [m, o] = j % 2 ? [[u, v], [p, q]] : [[p, q], [u, v]];
        bar(d, [x + m![0]![0] + (m![1]![0] - m![0]![0]) * s, Y + m![0]![1] + (m![1]![1] - m![0]![1]) * s, z], [x + o![0]![0] + (o![1]![0] - o![0]![0]) * t, Y + o![0]![1] + (o![1]![1] - o![0]![1]) * t, z], 0.024, STEEL);
      }
    }
  }
  for (const s of [-1, 1]) for (const y of [0.95, 1.9, 2.72]) b.box(0.035, 0.035, step * 4.6, STEEL, [x + s * (half - 0.34), Y + y, mouth - step * 2.55]);
}

/** Folhas da porta: painéis altos de topo inclinado (o lado que fecha no meio é o mais alto), corridos para os lados. */
function leaves(b: PartBuilder, g: PartBuilder, a: PartBuilder, d: PartBuilder): void {
  const { x, half, mouth, top } = SHED;
  const W = 2.05;
  const z = mouth + 0.3;
  for (const s of [-1, 1]) {
    // `u` = distância do lado mais alto (junto à boca) para fora
    const x0 = x + s * (half - 0.02);
    const hi = top + 0.12;
    const lo = top - 0.62;
    const at = (u: number) => hi + ((lo - hi) * u) / W;
    const poly: P2[] = [
      [0, 0],
      [s * W, 0],
      [s * W, lo],
      [0, hi],
    ];
    b.side(s > 0 ? poly : [...poly].reverse(), 0.3, SHEET, [x0, Y + 0.05, z]);
    // chapas verticais: ripas na frente e atrás
    for (let i = 0; i <= 6; i++) {
      const u = 0.03 + (i / 6) * (W - 0.06);
      const h = at(u);
      b.box(i % 6 ? 0.028 : 0.07, h, 0.35, i % 6 ? SHEET_OLD : STEEL_DK, [x0 + s * u, Y + 0.05 + h / 2, z]);
    }
    const tilt = Math.atan2(lo - hi, W) * s;
    b.box(Math.hypot(W, hi - lo) + 0.08, 0.06, 0.38, STEEL_DK, [x0 + (s * W) / 2, Y + 0.07 + (hi + lo) / 2, z], [0, 0, tilt]);
    a.box(Math.hypot(W, hi - lo) - 0.12, 0.26, 0.012, '#ffffff', [x0 + (s * W) / 2, Y + (hi + lo) / 2 - 0.32, z + 0.18], [0, 0, tilt]);
    // janelinhas em coluna, como na folha da foto
    for (let i = 0; i < 6; i++) g.box(0.17, 0.24, 0.02, '#ffffff', [x0 + s * W * 0.58, Y + 1.05 + i * 0.36, z + 0.155]);
    d.box(0.26, 2.3, 0.012, STEEL_DK, [x0 + s * W * 0.58, Y + 1.95, z + 0.153]);
    // portinhola, rodas no trilho e o cavalete que segura a folha por trás
    d.box(0.26, 0.52, 0.02, WOOD_DARK, [x0 + s * W * 0.25, Y + 0.31, z + 0.18]);
    for (const u of [0.25, 1, 1.8]) b.cyl(0.09, 0.09, 0.34, '#33312c', [x0 + s * u, Y + 0.07, z], [Math.PI / 2, 0, 0], 8);
    const px = x0 + s * (W - 0.35);
    bar(b, [px, Y + 2.7, z - 0.15], [px, Y, z - 1.15], 0.06, STEEL);
    bar(b, [px, Y + 1.35, z - 0.15], [px, Y + 0.02, z - 1.1], 0.04, STEEL);
    bar(b, [px, Y + 1.5, z - 0.15], [px, Y + 1.4, z - 0.64], 0.035, STEEL);
  }
  for (const dz of [-0.1, 0.1]) b.box(half * 2 + W * 2, 0.03, 0.045, STEEL_DK, [x, Y + 0.02, z + dz]);
}

/** Mastro de amarração sobre rodas (segunda foto): tripé alto de aço, com a cabeça onde o nariz encaixa. */
function mast(b: PartBuilder, d: PartBuilder): void {
  const m = HANGAR_MOORS[1]!;
  const [x, z, h] = [m.x, m.z + 4.6 + 0.42, m.alt];
  const head: [number, number, number] = [x, Y + h, z];
  const feet: [number, number][] = [
    [x - 0.78, z + 0.42],
    [x + 0.78, z + 0.42],
    [x, z - 0.72],
  ];
  feet.forEach(([fx, fz], i) => {
    bar(b, head, [fx, Y + 0.2, fz], 0.07, STEEL);
    const [nx, nz] = feet[(i + 1) % 3]!;
    bar(b, [fx, Y + 0.2, fz], [nx, Y + 0.2, nz], 0.06, STEEL_DK);
    const mid = (k: number, p: [number, number]): [number, number, number] => [x + (p[0] - x) * k, Y + h + (0.2 - h) * k, z + (p[1] - z) * k];
    bar(d, mid(0.5, [fx, fz]), mid(0.5, [nx, nz]), 0.035, STEEL);
    bar(d, mid(0.5, [fx, fz]), [(fx + nx) / 2, Y + 0.2, (fz + nz) / 2], 0.03, STEEL);
    for (const s of [-1, 1]) b.cyl(0.12, 0.12, 0.07, '#2f2d29', [fx + s * 0.09, Y + 0.12, fz], [0, 0, Math.PI / 2], 9);
  });
  bar(b, [x, Y + 0.2, z], [x, Y + h + 0.12, z], 0.06, STEEL_DK);
  b.cyl(0.11, 0.15, 0.2, STEEL_DK, [x, Y + h, z - 0.06], [Math.PI / 2, 0, 0], 8);
  b.cyl(0.17, 0.2, 0.05, STEEL, [x, Y + h, z - 0.2], [Math.PI / 2, 0, 0], 10);
}

/** Reservatório do hidrogênio: tambor de chapa que sobe entre guias de aço. */
function gasHolder(b: PartBuilder, a: PartBuilder, x: number, z: number): void {
  b.cyl(0.8, 0.82, 0.62, '#7c7263', [x, Y + 0.31, z], undefined, 14);
  b.cyl(0.71, 0.71, 0.56, '#8f8878', [x, Y + 0.88, z], undefined, 14);
  b.cyl(0.1, 0.72, 0.12, '#827b6d', [x, Y + 1.22, z], undefined, 14);
  a.cyl(0.722, 0.722, 0.1, '#ffffff', [x, Y + 1.02, z], undefined, 14);
  const posts = Array.from({ length: 6 }, (_, i): P2 => [x + Math.cos((i * Math.PI) / 3) * 0.86, z + Math.sin((i * Math.PI) / 3) * 0.86]);
  posts.forEach(([px, pz], i) => {
    b.box(0.05, 1.5, 0.05, STEEL_DK, [px, Y + 0.75, pz]);
    const [qx, qz] = posts[(i + 1) % 6]!;
    bar(b, [px, Y + 1.48, pz], [qx, Y + 1.48, qz], 0.04, STEEL_DK);
  });
}

/** Hangar de Zepelins, sem níveis de melhoria. */
export function epochAirshipHangar(): BuildingModel {
  const l = layers();
  const small = layers();
  const soil = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const s = soil.body;
  const [hx, mx] = [SHED.x, HANGAR_MOORS[1]!.x];

  grass(s, 5.94, 16, (cx, cz, n) => {
    // terra pisada na saída do galpão e em volta do mastro
    if (cz > SHED.mouth - 0.4 && Math.abs(cx - hx) < 2.3) return n < 0.5 ? '#74683f' : '#6c6340';
    if (Math.hypot(cx - mx, cz - 4.2) < 1.3 && n > 0.3) return '#6c6a3e';
    return n > 0.9 ? '#5f6a38' : null;
  });
  // piso de tábuas do galpão, que sai um pouco pela boca
  for (let i = 0; i < 7; i++) b.box(0.585, 0.03, SHED.mouth - SHED.back + (i % 2 ? 0.5 : 0.75), i % 2 ? PLANK : '#807053', [hx - 1.77 + i * 0.59, Y + 0.012, (SHED.mouth + SHED.back) / 2 + (i % 2 ? 0.25 : 0.375)]);
  track(s, [[-5.8, 3.05], [-4.6, 2.95], [-4.15, 1.6], [-4.2, -0.6], [-4.1, -3.1]], 0.36);
  track(s, [[2.6, 5.75], [2.7, 4.2], [2.05, 2.6], [1.6, 0.6], [1.75, -2.2], [2.3, -4.2]], 0.34);
  patch(s, [[mx - 0.5, -5.3], [mx + 0.55, -5.2], [mx + 0.7, -1.2], [mx + 0.3, 2.6], [mx - 0.45, 2.4], [mx - 0.7, -1.6]], Y + 0.003, '#5f6a38');

  shed(b, g, a, d);
  leaves(b, g, a, d);
  mast(b, d);

  // lado esquerdo: gás, casa das máquinas e alojamento da guarnição de terra
  gasHolder(b, a, -5.0, -4.75);
  hut(b, g, -5.02, -2.75, 1.5, 0.72, 0.5, 0.28, { wall: '#7b6149', roof: '#7f7e76', seam: '#66655e' }, 3, 1, [0.3], Y);
  hut(b, g, -5.02, -1.0, 1.5, 0.68, 0.44, 0.25, { wall: '#6f5945', roof: '#7b7365', seam: '#5f584c' }, 3, 1, [-0.3], Y);
  bar(b, [-4.2, Y + 0.34, -4.4], [hx - SHED.half, Y + 0.34, -4.4], 0.07, STEEL);
  truck(b, g, a, -5.0, 2.3, 1, Y);
  for (const [x, z, k, t] of [
    [-5.45, 0.35, 0.3, 0.1],
    [-5.1, 0.42, 0.26, 0.5],
    [-5.3, 0.72, 0.24, -0.2],
  ] as const)
    crate(b, x, z, k, Y, t);
  crate(d, -5.32, 0.42, 0.22, Y + 0.25, 0.6);

  // entre o galpão e o mastro: cilindros de gás deitados num estrado, tambores e sacos de lastro
  b.box(0.8, 0.07, 1.5, WOOD, [1.3, Y + 0.05, -3.9]);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4 - r; i++) b.cyl(0.085, 0.085, 1.3, (i + r) % 3 ? '#6d6f60' : '#7a5546', [1.03 + i * 0.18 + r * 0.09, Y + 0.17 + r * 0.155, -3.9], [Math.PI / 2, 0, 0], 7);
  for (let i = 0; i < 4; i++) drum(d, 1.05 + (i % 2) * 0.22, -2.5 + Math.floor(i / 2) * 0.22, 0, false, i === 2 ? '#7a5546' : '#5d6156');
  for (let i = 0; i < 10; i++) {
    const t = (i / 10) * Math.PI * 2;
    d.box(0.17, 0.09, 0.12, i % 2 ? '#a3946f' : '#93855f', [mx + Math.cos(t) * 1.0, Y + 0.04, -1.2 + Math.sin(t) * 2.4], [0, -t, 0]);
  }

  // mastro com a flâmula lisa, biruta e o canto da cerca
  b.cyl(0.02, 0.03, 2.1, '#c9c0a6', [-5.72, Y + 1.05, 3.7], undefined, 6);
  a.side([[0, 0], [0.56, 0.1], [0, 0.27]], 0.014, '#ffffff', [-5.7, Y + 1.76, 3.7]);
  b.cyl(0.016, 0.024, 1.3, WOOD_DARK, [5.72, Y + 0.65, 1.9], undefined, 6);
  b.cyl(0.024, 0.055, 0.32, '#b98a5c', [5.55, Y + 1.23, 1.9], [0, 0, 1.75], 7);
  for (const [z0, z1] of [
    [-5.7, -3.4],
    [-3.4, -1.1],
  ] as const) {
    for (const z of [z0, (z0 + z1) / 2, z1]) b.box(0.05, 0.32, 0.05, WOOD_DARK, [5.78, 0.18, z]);
    for (const y of [0.17, 0.29]) b.box(0.028, 0.034, z1 - z0, WOOD, [5.78, y, (z0 + z1) / 2]);
  }
  patch(s, [[hx - 0.9, 5.0], [hx + 0.95, 5.0], [hx + 0.75, 5.8], [hx - 0.8, 5.8]], Y + 0.004, DIRT);
  return { base: l.build(), detail: small.build(), ground: soil.build(), moving: null, height: SHED.top + 0.5, tone: 'epoch' };
}
