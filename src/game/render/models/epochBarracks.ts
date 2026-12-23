import * as THREE from 'three';
import type { BuildingModel } from './buildingModels.ts';
import { crate } from './epochFactory.ts';
import { layers, type PartBuilder } from './kit.ts';

/**
 * Base Militar da Grande Guerra (23/12, pela imagem de exemplo do responsável, `docs/ARQUITETURA_EPOCA.md`): a mesma para
 * todos os países, no terreno de 3×3 células (`EPOCH_SIZE`; no jogo normal, 2×2). 1914: acampamento de lona com um alojamento de madeira. 1939: alojamentos
 * de madeira, galpão de teto curvo e cerca de arame com portal. A tenda da enfermaria não leva a cruz vermelha (emblema
 * protegido pelas Convenções de Genebra, e o modo não tem símbolos): é a tenda branca com a faixa da nação.
 */
type V3 = [number, number, number];
type P2 = [number, number];

const Y = 0.15;
/** Escala do quartel no jogo. */
const SCALE = 1.25;
/** Meio terreno até a cerca. */
const E = 2.28;
/** Passagem do portão na cerca da frente. */
const GATE: P2 = [-0.42, 0.5];

const WOOD = '#80634a';
const WOOD_DARK = '#594433';
const WOOD_LIGHT = '#97795a';
const CANVAS = '#c3b392';
const CANVAS_DARK = '#a39373';
const WHITE = '#d9d0ba';
const DARK = '#2c2722';
const IRON = '#46453f';
const FRAME = '#cdbf9f';

/** Giro (XYZ) que leva o eixo y até a direção dada. */
const BAR_ROT = (dx: number, dy: number, dz: number): V3 => {
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()));
  return [e.x, e.y, e.z];
};

/** Barra entre dois pontos (travas da torre, cordas, fios). */
export function bar(b: PartBuilder, p: V3, q: V3, t: number, color: string): void {
  const [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const len = Math.hypot(dx, dy, dz);
  const mid: V3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  // barra fina: três faces e sem tampa (metade dos triângulos; de longe é igual)
  if (t < 0.035) b.add(new THREE.CylinderGeometry(t * 0.62, t * 0.62, len, 3, 1, true), color, { pos: mid, rot: BAR_ROT(dx, dy, dz) });
  else b.box(t, len, t, color, mid, BAR_ROT(dx, dy, dz));
}

/** Tenda de duas águas, com a boca para +z: paredes baixas, lona com beiral, abertura escura e cordas. */
function tent(b: PartBuilder, d: PartBuilder, x: number, z: number, w: number, len: number, wall: number, rise: number, cloth: string, shade: string): void {
  b.side(
    [
      [-w / 2, 0],
      [w / 2, 0],
      [w / 2, wall],
      [0, wall + rise],
      [-w / 2, wall],
    ],
    len,
    shade,
    [x, Y, z],
  );
  const slope = Math.hypot(w / 2, rise);
  const ang = Math.atan2(rise, w / 2);
  for (const s of [-1, 1]) {
    b.box(slope + 0.09, 0.03, len + 0.08, cloth, [x + s * (w / 4 + 0.025), Y + wall + rise / 2 - 0.005, z], [0, 0, -s * ang]);
    // estacas e cordas
    for (const k of [-0.42, 0.42]) bar(d, [x + s * (w / 2 + 0.03), Y + wall, z + k * len], [x + s * (w / 2 + 0.17), Y, z + k * len], 0.012, WOOD_DARK);
  }
  b.box(0.04, 0.04, len + 0.1, shade, [x, Y + wall + rise + 0.01, z]);
  // boca aberta, com as abas da lona recolhidas
  const f = z + len / 2 + 0.006;
  b.side(
    [
      [-w * 0.15, 0],
      [w * 0.15, 0],
      [w * 0.15, wall],
      [0, wall + rise * 0.5],
      [-w * 0.15, wall],
    ],
    0.012,
    DARK,
    [x, Y, f],
  );
  for (const s of [-1, 1]) b.box(w * 0.09, wall, 0.025, cloth, [x + s * w * 0.19, Y + wall / 2, f + 0.008]);
}

/** Alojamento comprido de madeira, com a cumeeira ao longo de x e a frente para +z. */
export function hut(
  b: PartBuilder,
  g: PartBuilder,
  x: number,
  z: number,
  w: number,
  dep: number,
  wall: number,
  rise: number,
  c: { wall: string; roof: string; seam: string },
  windows: number,
  doorAt: number,
  stoves: number[],
  Y = 0.15,
): void {
  const top = Y + 0.06 + wall;
  b.box(w + 0.04, 0.08, dep + 0.04, '#7b7263', [x, Y + 0.04, z]);
  b.box(w, wall, dep, c.wall, [x, Y + 0.06 + wall / 2, z]);
  b.gable(w, dep, rise, c.wall, [x, top, z]);
  const ang = Math.atan2(rise, dep / 2);
  const slope = Math.hypot(rise, dep / 2);
  for (const s of [-1, 1]) {
    const mid = (up: number): V3 => [x, top + rise / 2 - 0.012 + Math.cos(ang) * up, z + s * (dep / 4 + 0.03) + s * Math.sin(ang) * up];
    b.box(w + 0.14, 0.035, slope + 0.1, c.roof, mid(0.02), [s * ang, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const m = mid(0.043);
      b.box(0.018, 0.014, slope + 0.08, c.seam, [x + (i - 2.5) * (w / 6), m[1], m[2]], [s * ang, 0, 0]);
    }
  }
  b.box(w + 0.16, 0.04, 0.06, c.seam, [x, top + rise + 0.03, z]);
  // tábuas de canto e duas linhas de tábua na parede
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.045, wall, 0.045, WOOD_DARK, [x + (sx * w) / 2, Y + 0.06 + wall / 2, z + (sz * dep) / 2]);
  for (const s of [-1, 1]) b.box(w, 0.012, 0.01, WOOD_DARK, [x, Y + 0.06 + wall * 0.26, z + s * (dep / 2 + 0.004)]);
  const wy = Y + 0.06 + wall * 0.56;
  for (let i = 0; i < windows; i++) {
    const wx = x - w / 2 + ((i + 0.5) * w) / windows;
    for (const s of [-1, 1]) {
      const isDoor = s > 0 && i === doorAt;
      const fz = z + s * (dep / 2 + 0.008);
      if (isDoor) {
        b.box(0.2, wall * 0.84, 0.03, FRAME, [wx, Y + 0.06 + wall * 0.42, fz]);
        b.box(0.15, wall * 0.76, 0.03, WOOD_DARK, [wx, Y + 0.06 + wall * 0.38, fz + 0.008]);
        b.box(0.28, 0.05, 0.14, WOOD_LIGHT, [wx, Y + 0.025, fz + 0.07]);
        continue;
      }
      b.box(0.19, 0.2, 0.02, FRAME, [wx, wy, fz]);
      g.box(0.14, 0.15, 0.02, '#ffffff', [wx, wy, fz + s * 0.006]);
      b.box(0.014, 0.15, 0.01, FRAME, [wx, wy, fz + s * 0.02]);
    }
  }
  // janela na empena
  for (const s of [-1, 1]) {
    b.box(0.02, 0.2, 0.19, FRAME, [x + s * (w / 2 + 0.008), wy, z]);
    g.box(0.02, 0.15, 0.14, '#ffffff', [x + s * (w / 2 + 0.014), wy, z]);
  }
  for (const k of stoves) {
    b.box(0.11, 0.3, 0.11, '#6d6459', [x + k * w, top + rise + 0.02, z - 0.1]);
    b.box(0.15, 0.04, 0.15, IRON, [x + k * w, top + rise + 0.18, z - 0.1]);
  }
}

/** Torre de vigia: pernas abertas com travas em X, cabine de tábuas com a faixa da nação e telhado de quatro águas. */
function watchtower(b: PartBuilder, a: PartBuilder, x: number, z: number, roof: string): void {
  const h = 1.72;
  const foot = 0.33;
  const head = 0.23;
  const leg = (sx: number, sz: number, t: number): V3 => {
    const r = foot + (head - foot) * t;
    return [x + sx * r, Y + h * t, z + sz * r];
  };
  const C4: P2[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  C4.forEach(([sx, sz], i) => {
    const [nx, nz] = C4[(i + 1) % 4]!;
    bar(b, leg(sx, sz, 0), leg(sx, sz, 1), 0.06, WOOD_DARK);
    for (const [t0, t1] of [
      [0.05, 0.5],
      [0.5, 0.95],
    ] as const) {
      bar(b, leg(sx, sz, t0), leg(nx, nz, t1), 0.032, WOOD);
      bar(b, leg(nx, nz, t0), leg(sx, sz, t1), 0.032, WOOD);
      bar(b, leg(sx, sz, t1), leg(nx, nz, t1), 0.035, WOOD_DARK);
    }
  });
  const y = Y + h;
  b.box(0.74, 0.06, 0.74, WOOD_DARK, [x, y + 0.03, z]);
  for (const s of [-1, 1]) {
    b.box(0.7, 0.28, 0.035, WOOD_LIGHT, [x, y + 0.2, z + s * 0.335]);
    b.box(0.035, 0.28, 0.7, WOOD_LIGHT, [x + s * 0.335, y + 0.2, z]);
    a.box(0.72, 0.07, 0.02, '#ffffff', [x, y + 0.28, z + s * 0.358]);
    a.box(0.02, 0.07, 0.72, '#ffffff', [x + s * 0.358, y + 0.28, z]);
  }
  for (const [sx, sz] of C4) b.box(0.045, 0.62, 0.045, WOOD_DARK, [x + sx * 0.31, y + 0.37, z + sz * 0.31]);
  b.box(0.58, 0.02, 0.58, DARK, [x, y + 0.66, z]);
  hipRoof(b, 0.62, 0.28, roof, [x, y + 0.81, z]);
  // escada
  for (const s of [-1, 1]) bar(b, [x + 0.42, Y, z + 0.12 * s], [x + 0.3, y, z + 0.12 * s], 0.025, WOOD);
  for (let i = 1; i < 8; i++) b.box(0.02, 0.02, 0.24, WOOD_LIGHT, [x + 0.42 - (0.12 * i) / 8, Y + (h * i) / 8, z]);
}

function fence(b: PartBuilder, war: 1 | 2): void {
  const post = war === 1 ? WOOD_DARK : '#57564f';
  const rail = war === 1 ? WOOD : '#8a8577';
  const h = 0.4;
  const run = (p: P2, q: P2) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.max(1, Math.round(len / 0.55));
    const alongX = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]);
    for (let i = 0; i <= n; i++) b.box(0.06, h + 0.08, 0.06, post, [p[0] + ((q[0] - p[0]) * i) / n, Y + (h + 0.08) / 2 - 0.02, p[1] + ((q[1] - p[1]) * i) / n]);
    const ys = war === 1 ? [0.13, 0.31] : [0.09, 0.2, 0.31, 0.42];
    const t = war === 1 ? 0.045 : 0.014;
    for (const y of ys) b.box(alongX ? len : t * 0.7, t, alongX ? t * 0.7 : len, rail, [(p[0] + q[0]) / 2, Y + y, (p[1] + q[1]) / 2]);
  };
  run([-E, -E], [E, -E]);
  run([-E, -E], [-E, E]);
  run([E, -E], [E, E]);
  run([-E, E], [GATE[0], E]);
  run([GATE[1], E], [E, E]);
  // portão: dois mourões; em 1939, um portal com travessa
  const gh = war === 1 ? 0.62 : 0.9;
  for (const x of GATE) b.box(0.09, gh, 0.09, post, [x, Y + gh / 2, E]);
  if (war === 2) b.box(GATE[1] - GATE[0] + 0.16, 0.09, 0.1, post, [(GATE[0] + GATE[1]) / 2, Y + gh, E]);
}

function sentryBox(b: PartBuilder, a: PartBuilder, x: number, z: number, roof: string): void {
  b.box(0.3, 0.62, 0.3, WOOD, [x, Y + 0.31, z]);
  b.box(0.16, 0.5, 0.02, DARK, [x, Y + 0.27, z + 0.148]);
  a.box(0.3, 0.05, 0.02, '#ffffff', [x, Y + 0.57, z + 0.156]);
  hipRoof(b, 0.27, 0.16, roof, [x, Y + 0.7, z]);
}

/** Galpão de teto curvo (1939), boca para +z. */
function arcShed(b: PartBuilder, g: PartBuilder, a: PartBuilder, x: number, z: number, w: number, len: number): void {
  const wall = 0.42;
  const rise = 0.42;
  const arc = (r: number, up: number): P2[] =>
    Array.from({ length: 9 }, (_, i) => {
      const t = Math.PI * (1 - i / 8);
      return [Math.cos(t) * r, wall + Math.sin(t) * (rise + up)];
    });
  b.side([[-w / 2, 0], [w / 2, 0], ...arc(w / 2, 0).reverse()], len, '#8b765c', [x, Y, z]);
  // casca do telhado e nervuras
  const shell = (r: number, up: number, d: number, c: string, at: number) => b.side([...arc(w / 2 - 0.01, -0.01), ...arc(r, up).reverse()], d, c, [x, Y, at]);
  shell(w / 2 + 0.045, 0.045, len + 0.1, '#66686a', z);
  for (const k of [-0.5, -0.17, 0.17, 0.5]) shell(w / 2 + 0.062, 0.062, 0.035, '#4e5051', z + k * (len + 0.06));
  const f = z + len / 2;
  b.box(w * 0.5, 0.5, 0.03, WOOD_DARK, [x, Y + 0.25, f + 0.005]);
  b.box(w * 0.42, 0.46, 0.03, DARK, [x, Y + 0.23, f + 0.012]);
  a.box(w * 0.5, 0.06, 0.03, '#ffffff', [x, Y + 0.54, f + 0.014]);
  b.box(0.16, 0.13, 0.02, FRAME, [x, Y + 0.68, f + 0.008]);
  g.box(0.12, 0.09, 0.02, '#ffffff', [x, Y + 0.68, f + 0.014]);
  for (const s of [-1, 1])
    for (const k of [-0.28, 0.1, 0.38]) {
      b.box(0.02, 0.17, 0.17, FRAME, [x + s * (w / 2 + 0.006), Y + 0.25, z + k * len]);
      g.box(0.02, 0.12, 0.12, '#ffffff', [x + s * (w / 2 + 0.012), Y + 0.25, z + k * len]);
    }
}

/** Telhado de quatro águas, com as faces chapadas. */
export function hipRoof(b: PartBuilder, r: number, h: number, color: string, pos: V3): void {
  const g = new THREE.CylinderGeometry(0.02, r, h, 4, 1).toNonIndexed();
  g.computeVertexNormals();
  b.add(g, color, { pos, rot: [0, Math.PI / 4, 0] });
}

/** Caminhão do quartel parado no pátio, de frente para +x: cabine aberta em 1914, fechada em 1939. */
export function truck(b: PartBuilder, g: PartBuilder, a: PartBuilder, x: number, z: number, war: 1 | 2, y = Y): void {
  const paint = war === 1 ? '#6a6a4c' : '#5c6247';
  b.box(0.92, 0.05, 0.2, IRON, [x, y + 0.13, z]);
  // caçamba com o toldo de lona arqueado
  b.box(0.54, 0.09, 0.36, paint, [x - 0.2, y + 0.2, z]);
  const top: P2[] = Array.from({ length: 6 }, (_, i) => [Math.cos((Math.PI * i) / 5) * 0.18, 0.13 + Math.sin((Math.PI * i) / 5) * 0.1]);
  b.side([[-0.18, 0], [0.18, 0], ...top], 0.52, war === 1 ? '#9d8f6c' : '#7d7a58', [x - 0.2, y + 0.24, z], [0, Math.PI / 2, 0]);
  for (const s of [-1, 1]) a.box(0.3, 0.05, 0.012, '#ffffff', [x - 0.2, y + 0.2, z + s * 0.184]);
  // cabine, capô e para-lamas
  b.box(0.17, 0.12, 0.33, paint, [x + 0.16, y + 0.21, z]);
  if (war === 1) {
    b.box(0.2, 0.02, 0.34, '#7f7357', [x + 0.15, y + 0.45, z]);
    for (const s of [-1, 1]) b.box(0.016, 0.2, 0.016, IRON, [x + 0.235, y + 0.35, z + s * 0.15]);
  } else {
    b.box(0.17, 0.16, 0.31, paint, [x + 0.16, y + 0.35, z]);
    g.box(0.012, 0.09, 0.25, '#ffffff', [x + 0.248, y + 0.36, z]);
    for (const s of [-1, 1]) g.box(0.1, 0.09, 0.012, '#ffffff', [x + 0.17, y + 0.36, z + s * 0.157]);
  }
  b.box(0.21, 0.12, 0.2, paint, [x + 0.34, y + 0.22, z]);
  b.box(0.02, 0.13, 0.18, IRON, [x + 0.452, y + 0.22, z]);
  for (const s of [-1, 1]) {
    b.box(0.2, 0.02, 0.08, paint, [x + 0.34, y + 0.2, z + s * 0.15]);
    for (const wx of war === 1 ? [-0.27, 0.33] : [-0.33, -0.14, 0.33]) {
      b.cyl(0.088, 0.088, 0.05, '#2b2925', [x + wx, y + 0.088, z + s * 0.16], [Math.PI / 2, 0, 0], 10);
      b.box(0.065, 0.065, 0.062, war === 1 ? WOOD_LIGHT : paint, [x + wx, y + 0.088, z + s * 0.16]);
    }
  }
}

export function keg(b: PartBuilder, x: number, z: number, Y = 0.15): void {
  b.cyl(0.075, 0.075, 0.22, '#6d5a40', [x, Y + 0.11, z], undefined, 8);
  for (const k of [0.05, 0.17]) b.cyl(0.082, 0.082, 0.018, IRON, [x, Y + k, z], undefined, 8);
}

/** Base Militar da época: `war` 1 (1914) ou 2 (1939); `level` acrescenta equipamento da época. */
export function epochBarracks(war: 1 | 2, level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const roof = war === 1 ? '#756b5c' : '#5f6163';
  const seam = war === 1 ? '#5a5145' : '#4a4c4e';

  // chão batido, com o caminho do portão mais gasto
  b.box(4.72, 0.12, 4.72, '#8c7657', [0, 0.06, 0]);
  b.box(4.56, 0.04, 4.56, '#998263', [0, 0.13, 0]);
  b.box(0.76, 0.02, 2.1, '#a99373', [0.04, 0.156, 1.22]);
  fence(b, war);
  watchtower(b, a, -1.76, -1.76, roof);
  sentryBox(b, a, -0.72, 1.96, roof);

  if (war === 1) {
    hut(b, g, -1.18, 0.38, 1.8, 0.84, 0.54, 0.34, { wall: WOOD, roof, seam }, 5, 3, [-0.3]);
    for (const x of [-0.72, 0.13, 0.98, 1.83]) tent(b, d, x, -1.66, 0.66, 0.92, 0.3, 0.32, CANVAS, CANVAS_DARK);
    tent(b, d, 1.8, -0.38, 0.7, 0.96, 0.32, 0.34, CANVAS, CANVAS_DARK);
    // fogueira do acampamento, com a panela no tripé e os troncos de sentar
    const [fx, fz] = [0.78, -0.42];
    for (let i = 0; i < 6; i++) d.box(0.07, 0.05, 0.06, '#7f786c', [fx + Math.cos((i * Math.PI) / 3) * 0.13, Y + 0.02, fz + Math.sin((i * Math.PI) / 3) * 0.13], [0, -(i * Math.PI) / 3, 0]);
    for (let i = 0; i < 3; i++) {
      const t = (i * Math.PI * 2) / 3 + 0.4;
      bar(d, [fx + Math.cos(t) * 0.17, Y, fz + Math.sin(t) * 0.17], [fx, Y + 0.36, fz], 0.016, WOOD_DARK);
      d.box(0.26, 0.07, 0.08, WOOD, [fx + Math.cos(t + 1) * 0.36, Y + 0.035, fz + Math.sin(t + 1) * 0.36], [0, Math.PI / 2 - t - 1, 0]);
    }
    d.cyl(0.06, 0.05, 0.08, IRON, [fx, Y + 0.16, fz], undefined, 8);
  } else {
    const c = { wall: '#89745a', roof, seam };
    hut(b, g, 0.22, -1.72, 2.5, 0.84, 0.54, 0.34, c, 7, 4, [-0.26, 0.22]);
    hut(b, g, -1.18, 0.38, 1.8, 0.84, 0.54, 0.34, c, 5, 3, [-0.25]);
    arcShed(b, g, a, 1.58, -0.38, 1.12, 1.5);
  }

  // enfermaria: tenda branca com a faixa da nação (sem emblema)
  tent(b, d, 1.62, 1.42, 0.94, 1.08, 0.38, 0.4, WHITE, '#bdb299');
  const ang = Math.atan2(0.4, 0.47);
  for (const s of [-1, 1]) a.box(Math.hypot(0.47, 0.4) + 0.06, 0.012, 0.22, '#ffffff', [1.62 + s * 0.27, Y + 0.38 + 0.2 + 0.022, 1.36], [0, 0, -s * ang]);

  // mastro com a flâmula lisa na cor da nação
  const mx = 0.04;
  const mz = -0.62;
  b.cyl(0.018, 0.028, 1.75, WOOD_LIGHT, [mx, Y + 0.87, mz], undefined, 6);
  b.box(0.2, 0.06, 0.2, '#7b7263', [mx, Y + 0.03, mz]);
  a.side(
    [
      [0, 0.26],
      [0.52, 0.13],
      [0, 0],
    ],
    0.015,
    '#ffffff',
    [mx + 0.02, Y + 1.45, mz],
  );

  truck(b, g, a, -1.5, 1.36, war);

  // carga espalhada, fora da passagem
  const at = (x: number, z: number, s: number, up = 0, turn = 0) => crate(d, x, z, s, Y + up, turn);
  at(0.84, 2.0, 0.2);
  at(0.84, 2.0, 0.15, 0.165, 0.4);
  at(0.82, 1.72, 0.17, 0, 0.2);
  at(-0.1, 0.62, 0.18, 0, 0.3);
  at(-0.1, 0.4, 0.16);
  keg(d, 2.08, 0.62);
  keg(d, 1.9, 0.6);
  at(-2.06, -0.62, 0.22, 0, 0.2);
  at(-2.06, -0.62, 0.15, 0.18);
  at(-1.76, -0.6, 0.18, 0, -0.1);
  at(0.62, 0.42, 0.2, 0, 0.1);
  at(0.86, 0.44, 0.18, 0, -0.2);

  // melhorias da época: 3 sacos de areia no portão, 6 alvos de treino, 9 mastro do telégrafo sem fio
  if (level >= 3)
    for (const [x0, dir] of [
      [GATE[0] - 0.1, -1],
      [GATE[1] + 0.1, 1],
    ] as const)
      for (let r = 0; r < 3; r++)
        for (let i = 0; i < 3 - (r > 1 ? 1 : 0); i++) b.box(0.19, 0.075, 0.12, r % 2 ? '#a3946f' : '#93855f', [x0 + dir * (0.05 + i * 0.2 + (r % 2) * 0.06), Y + 0.04 + r * 0.075, E - 0.13]);
  if (level >= 6)
    for (const x of [-1.96, -1.5]) {
      b.box(0.03, 0.42, 0.03, WOOD_DARK, [x, Y + 0.21, 1.98]);
      b.cyl(0.13, 0.13, 0.03, WHITE, [x, Y + 0.45, 1.98], [Math.PI / 2, 0, 0], 10);
      for (const s of [-1, 1]) b.cyl(0.05, 0.05, 0.01, DARK, [x, Y + 0.45, 1.98 + s * 0.02], [Math.PI / 2, 0, 0], 8);
    }
  if (level >= 9) {
    const x = -2.1;
    const z = -0.95;
    b.cyl(0.02, 0.035, 2.3, WOOD_DARK, [x, Y + 1.15, z], undefined, 6);
    for (const y of [1.75, 2.1]) b.box(0.5, 0.03, 0.03, WOOD, [x + 0.05, Y + y, z]);
    for (const s of [-1, 1]) bar(b, [x, Y + 1.9, z], [x + 0.12 * (s + 1), Y, z + s * 0.38], 0.01, IRON);
  }

  const base = l.build();
  const detail = small.build();
  // a cena acima é montada em ±2,36 e ampliada para as 3×3 células (6 unidades)
  for (const m of [base, detail]) for (const k of [m.body, m.accent, m.glass]) if (k.getAttribute('position')) k.scale(SCALE, SCALE, SCALE);
  return { base, detail, moving: null, height: 3.4, tone: 'epoch' };
}
