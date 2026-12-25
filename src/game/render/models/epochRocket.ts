import * as THREE from 'three';
import type { BuildingModel } from './buildingModels.ts';
import { drum, grass, patch } from './epochAirfield.ts';
import { bar, hut, truck } from './epochBarracks.ts';
import { crate } from './epochFactory.ts';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';

/**
 * Foguete V-2 e a base de lançamento de 1939 (25/12, pelas sete imagens do responsável; `docs/VEICULOS_EPOCA.md`, seção 28).
 * A mesma para todos os países, em terreno de 4×4 células: a mesa de lançamento no centro (de onde o míssil sai na regra), a
 * carreta que traz o foguete deitado e o ergue, a torre de serviço, a casamata e os carros de abastecimento.
 * A pintura é cinza gasto; do xadrez dos voos de ensaio (servia para ver o giro) sobra só a sombra; nenhum símbolo, letra ou número.
 */
type V3 = [number, number, number];

// ------------------------------------------------------------------ foguete

/** Metros do foguete → unidades do modelo; a `AirLayer` desenha com `V2_SCALE` (14 m = 4,7 unidades no mapa). */
const M = 1 / 12;
/** A base é desenhada num terreno de 6 unidades e cresce para o de 4×4 células (8 unidades). */
const K = 4 / 3;
const DRAWN = 3;
export const V2_SCALE = DRAWN * K;
const LENGTH = 14;
/** Da base das empenas ao centro do modelo. */
export const V2_BASE = (LENGTH / 2) * M;

/** Perfil (metros da base, raio), pelo corte cotado: a cintura fica no meio, a cauda afina e a ogiva é longa. */
const PROFILE: readonly [number, number][] = [
  [0.55, 0.58],
  [1.9, 0.7],
  [3.8, 0.8],
  [5.6, 0.825],
  [7.7, 0.82],
  [9, 0.765],
  [10.2, 0.67],
  [11.7, 0.46],
  [12.9, 0.23],
  [14, 0],
];
/** Emendas do xadrez: cauda, tanque de trás, tanque da frente e instrumentos; dali em diante, a ogiva escura. */
const SEAMS = [3.8, 7.7, 10.2, 11.7];
/** Cinza gasto: os dois tons do antigo xadrez ficam quase iguais, só uma lembrança do modelo real. */
const PALE = '#6e7270';
const WORN = '#5b5f5d';
const RUDDER = '#4f5352';
const WARHEAD = '#3b3f3a';
/** Desgaste: cada chapa clareia ou escurece um pouco (até 7%), sempre igual, e a cauda guarda fuligem. */
function weathered(hex: string, i: number, q: number, tail = 0): string {
  const n = Math.sin(i * 12.9898 + q * 78.233) * 43758.5453;
  return `#${new THREE.Color(hex).multiplyScalar(1 + (n - Math.floor(n) - 0.5) * 0.14 - tail).getHexString()}`;
}
const DARK = '#1b1c1d';

/** Faixa do corpo entre dois pontos do perfil, um quarto de volta, com normal lisa. */
function quarter(i: number, q: number): THREE.BufferGeometry {
  const n = 5;
  const pos: number[] = [];
  const nor: number[] = [];
  const slope = (k: number) => {
    const [p, r] = [PROFILE[Math.max(0, k - 1)]!, PROFILE[Math.min(PROFILE.length - 1, k + 1)]!];
    return Math.atan2(p[1] - r[1], r[0] - p[0]);
  };
  const v = (k: number, t: number) => {
    const a = ((q + t / n) * Math.PI) / 2;
    const [x, r] = PROFILE[k]!;
    const s = slope(k);
    pos.push((x - LENGTH / 2) * M, Math.cos(a) * r * M, Math.sin(a) * r * M);
    nor.push(Math.sin(s), Math.cos(s) * Math.cos(a), Math.cos(s) * Math.sin(a));
  };
  for (let t = 0; t < n; t++) {
    v(i, t);
    v(i, t + 1);
    v(i + 1, t + 1);
    if (i + 2 < PROFILE.length) {
      v(i, t);
      v(i + 1, t + 1);
      v(i + 1, t);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** Foguete V-2, de ponta para +x; as empenas ficam em X, para ele deitar na carreta sem tocar o chão. */
export function v2Model(): ModelLayers {
  const l = layers();
  const { body: b, accent: a } = l;
  const X: V3 = [0, 0, Math.PI / 2];
  const at = (m: number) => (m - LENGTH / 2) * M;
  for (let i = 0; i + 1 < PROFILE.length; i++) {
    const mid = (PROFILE[i]![0] + PROFILE[i + 1]![0]) / 2;
    const part = SEAMS.filter((s) => s < mid).length;
    for (let q = 0; q < 4; q++) b.add(quarter(i, q), weathered(part === SEAMS.length ? WARHEAD : (part + q) % 2 ? WORN : PALE, i, q, mid < 1.6 ? 0.14 : 0));
  }
  // cintas das emendas e a faixa da nação, na base da ogiva
  for (const [m, r] of [
    [3.8, 0.8],
    [7.7, 0.82],
    [10.2, 0.67],
  ] as const)
    b.cyl(r * M + 0.0015, r * M + 0.0015, 0.006, '#525654', [at(m), 0, 0], X, 20);
  a.cyl(0.47 * M + 0.0025, 0.546 * M + 0.0025, 0.52 * M, '#ffffff', [at(11.42), 0, 0], [0, 0, -Math.PI / 2], 20);
  // espoleta na ponta
  b.cyl(0.002, 0.005, 0.026, '#8d8b83', [at(13.95), 0, 0], [0, 0, -Math.PI / 2], 6);

  // tubeira, aberta para trás, e as quatro palhetas de jato
  b.cyl(0.5 * M, 0.55 * M, 0.02, DARK, [at(0.5), 0, 0], X, 16);
  b.cyl(0.4 * M, 0.46 * M, 0.35 * M, '#55524b', [at(0.36), 0, 0], [0, 0, Math.PI / 2], 12);
  b.cyl(0.36 * M, 0.36 * M, 0.01, '#0f0f10', [at(0.16), 0, 0], X, 12);
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const [cy, cz] = [Math.cos(ang), Math.sin(ang)];
    b.box(0.3 * M, 0.05 * M, 0.26 * M, DARK, [at(0.16), cy * 0.3 * M, cz * 0.3 * M], [ang, 0, 0]);
    // empena: aresta de ataque inclinada, ponta reta e o recorte de baixo que abre lugar para o jato
    const shape = new THREE.Shape(
      (
        [
          [4.0, 0.74],
          [2.45, 1.78],
          [0, 1.78],
          [0, 1.3],
          [0.72, 0.52],
        ] as const
      ).map(([x, r]) => new THREE.Vector2(at(x), r * M)),
    );
    const t = 0.13 * M;
    const fin = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
    fin.translate(0, 0, -t / 2);
    fin.rotateX(ang);
    b.add(fin, weathered(i % 2 ? WORN : PALE, 40, i, 0.04));
    // leme na ponta e a haste da antena
    b.box(0.62 * M, 0.42 * M, 0.17 * M, RUDDER, [at(0.3), cy * 1.58 * M, cz * 1.58 * M], [ang, 0, 0]);
    b.box(0.5 * M, 0.05 * M, 0.05 * M, '#7a4a36', [at(-0.1), cy * 1.36 * M, cz * 1.36 * M], [ang, 0, 0]);
  }
  return l.build();
}

// ------------------------------------------------------------------ mesa e carreta

/** Chão da base, altura do prato da mesa e do eixo do foguete deitado. */
const Y = 0.075;
const TOP = Y + 0.36;
export const TABLE = TOP * K;
const LIE = 0.55;
/** Direção da carreta: a diagonal do terreno, onde o foguete deitado cabe inteiro (giro em y que leva +x até ela). */
export const CART_YAW = (-3 * Math.PI) / 4;
/** Eixo do foguete acima da articulação e a articulação (afastada da mesa, altura). */
const ARM = 0.4;
const TAIL = TOP + ARM - LIE;
const JOINT = { s: ARM, y: TOP - TAIL };
export const PIVOT = { s: JOINT.s * K, y: JOINT.y * K };
/** Centro do foguete no referencial do braço. */
const CRADLE: V3 = [TAIL + V2_BASE * DRAWN, ARM, 0];

/** Partes do preparo (0..1): o braço ergue o foguete, solta e volta a deitar vazio. */
const ease = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
export const RAISED_AT = 0.58;
/** Giro do braço (0 = deitado, π/2 = de pé) no preparo. */
export const armAngle = (k: number): number => (Math.PI / 2) * (k < RAISED_AT ? ease((k - 0.06) / (RAISED_AT - 0.06)) : 1 - ease((k - RAISED_AT - 0.08) / 0.3));
/** Giro do foguete no preparo: acompanha o braço na subida e fica de pé. */
export const rocketAngle = (k: number): number => (k < RAISED_AT ? armAngle(k) : Math.PI / 2);

const UP = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const yawQ = new THREE.Quaternion().setFromAxisAngle(UP, CART_YAW);
const tmpQ = new THREE.Quaternion();
/** Posição (relativa ao centro da base) e giro do foguete com o braço em `angle`. */
export function rocketPose(angle: number, pos: THREE.Vector3, quat: THREE.Quaternion): void {
  tmpQ.setFromAxisAngle(Z, angle);
  pos
    .set(...CRADLE)
    .multiplyScalar(K)
    .applyQuaternion(tmpQ);
  pos.x += PIVOT.s;
  pos.y += PIVOT.y;
  pos.applyQuaternion(yawQ);
  quat.copy(yawQ).multiply(tmpQ);
}
const standQ = yawQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, Math.PI / 2));
/** Giro do foguete em voo, com a ponta em `dir` (unitário): parte do mesmo giro em que ele estava na mesa. */
export const rocketHeading = (dir: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion => out.setFromUnitVectors(UP, dir).multiply(standQ);

const GREEN = '#565d44';
const GREEN_DK = '#444a37';
const STEEL = '#6c6a60';
const STEEL_DK = '#47463f';
const RUBBER = '#2a2926';
const WOOD = '#80634a';
const WOOD_DARK = '#594433';
const DIRT = '#7d6f4b';
const DIRT_DK = '#675b3f';
const CONCRETE = '#8f8a7c';
const CONCRETE_DK = '#777266';

const grown = (l: ModelLayers): ModelLayers => {
  for (const k of ['body', 'accent', 'glass'] as const) if (l[k].getAttribute('position')) l[k].scale(K, K, K);
  return l;
};
/** Braço que ergue o foguete, no referencial da articulação, estendido para +x. */
export const v2Arm = (): ModelLayers => grown(armModel());
function armModel(): ModelLayers {
  const l = layers();
  const b = l.body;
  const L = 3.0;
  for (const s of [-1, 1]) {
    b.box(L, 0.05, 0.05, GREEN, [L / 2 + 0.02, 0.03, s * 0.11]);
    b.box(L * 0.92, 0.03, 0.03, GREEN_DK, [L / 2 + 0.05, 0.13, s * 0.085]);
    for (let i = 0; i < 9; i++) bar(b, [0.16 + i * 0.31, 0.04 + (i % 2) * 0.08, s * 0.1], [0.16 + (i + 1) * 0.31, 0.04 + ((i + 1) % 2) * 0.08, s * 0.1], 0.026, STEEL);
  }
  for (let i = 0; i <= 6; i++) b.box(0.035, 0.035, 0.24, GREEN_DK, [0.12 + i * 0.47, 0.03, 0]);
  // berços: só abraçam por baixo, então o foguete fica livre quando o braço recua
  for (const [x, r] of [
    [1.3, 0.206],
    [2.5, 0.18],
  ] as const) {
    b.box(0.09, ARM - r - 0.02, 0.1, GREEN_DK, [x, (ARM - r) / 2, 0]);
    for (const s of [-1, 0, 1]) b.box(0.1, 0.03, 0.15, GREEN, [x, ARM - Math.cos(s * 0.66) * (r + 0.018), Math.sin(s * 0.66) * (r + 0.018)], [-s * 0.66, 0, 0]);
  }
  l.accent.box(0.3, 0.052, 0.012, '#ffffff', [2.75, 0.03, 0.139]);
  l.accent.box(0.3, 0.052, 0.012, '#ffffff', [2.75, 0.03, -0.139]);
  return l.build();
}

/** Mesa de lançamento: prato vazado, quatro braços sob as empenas, pernas com travas e o cone que espalha o jato. */
function table(b: PartBuilder): void {
  const top = TOP - 0.025;
  b.add(new THREE.TorusGeometry(0.24, 0.03, 4, 16), GREEN_DK, { pos: [0, top, 0], rot: [Math.PI / 2, 0, 0] });
  // as empenas do foguete de pé ficam a 45° da carreta: sobre os eixos x e z do terreno
  for (const [x, z] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ] as const) {
    b.box(x ? 0.24 : 0.07, 0.05, x ? 0.07 : 0.24, GREEN, [x * 0.35, top, z * 0.35]);
    b.cyl(0.026, 0.026, top - Y, GREEN_DK, [x * 0.4, (top + Y) / 2, z * 0.4], undefined, 7);
    b.cyl(0.055, 0.07, 0.03, STEEL_DK, [x * 0.4, Y + 0.02, z * 0.4], undefined, 8);
    bar(b, [x * 0.4, Y + 0.05, z * 0.4], [x * 0.24, top - 0.02, z * 0.24], 0.03, STEEL);
  }
  b.cyl(0.02, 0.26, 0.17, STEEL_DK, [0, Y + 0.09, 0], [0, Math.PI / 4, 0], 4);
}

/** Chassi da carreta, na diagonal: longarinas, bogie dianteiro, eixo traseiro, macacos e a bomba do hidráulico. */
function cart(b: PartBuilder, a: PartBuilder): void {
  const [c, s] = [Math.cos(-CART_YAW), Math.sin(-CART_YAW)];
  const p = (u: number, y: number, w: number): V3 => [c * u - s * w, y, s * u + c * w];
  const box = (len: number, h: number, wd: number, color: string, u: number, y: number, w: number, to = b) => to.box(len, h, wd, color, p(u, y, w), [0, CART_YAW, 0]);
  for (const k of [-1, 1]) box(3.0, 0.05, 0.045, GREEN_DK, 1.95, Y + 0.12, k * 0.17);
  for (const u of [0.6, 1.4, 2.2, 3.4]) box(0.05, 0.05, 0.38, GREEN_DK, u, Y + 0.12, 0);
  // cilindros que empurram o braço, um de cada lado
  for (const k of [-1, 1]) bar(b, p(1.55, Y + 0.12, k * 0.15), p(0.95, JOINT.y + 0.03, k * 0.14), 0.045, STEEL);
  const wheel = (u: number, w: number) => {
    b.cyl(0.135, 0.135, 0.1, RUBBER, p(u, Y + 0.135, w), [Math.PI / 2, 0, -CART_YAW], 12);
    b.cyl(0.06, 0.06, 0.11, GREEN, p(u, Y + 0.135, w), [Math.PI / 2, 0, -CART_YAW], 8);
  };
  for (const k of [-1, 1]) {
    for (const u of [2.75, 3.15]) wheel(u, k * 0.3);
    wheel(1.0, k * 0.36);
    // macacos no chão, junto da mesa
    bar(b, p(0.62, Y + 0.12, k * 0.18), p(0.62, Y + 0.02, k * 0.46), 0.04, STEEL);
    b.cyl(0.05, 0.06, 0.025, STEEL_DK, p(0.62, Y + 0.015, k * 0.46), undefined, 7);
  }
  box(0.34, 0.16, 0.2, GREEN, 1.95, Y + 0.17, 0.33);
  box(0.3, 0.05, 0.012, '#ffffff', 1.95, Y + 0.17, 0.437, a);
  b.cyl(0.02, 0.02, 0.16, STEEL_DK, p(1.86, Y + 0.32, 0.33), undefined, 6);
  box(0.42, 0.045, 0.06, GREEN_DK, 3.62, Y + 0.12, 0);
}

/** Torre de treliça com plataformas viradas para a mesa; `reach` é o lado (x, z) para onde elas avançam. */
function gantry(b: PartBuilder, d: PartBuilder, a: PartBuilder, x: number, z: number, h: number, reach: [number, number]): void {
  const w = 0.27;
  const C4 = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  const bays = Math.round(h / 0.76);
  C4.forEach(([sx, sz], i) => {
    const [nx, nz] = C4[(i + 1) % 4]!;
    b.box(0.045, h, 0.045, STEEL, [x + sx * w, Y + h / 2, z + sz * w]);
    b.box(0.14, 0.05, 0.14, CONCRETE, [x + sx * w, Y + 0.02, z + sz * w]);
    for (let k = 0; k < bays; k++) {
      const [y0, y1] = [Y + (k * h) / bays, Y + ((k + 1) * h) / bays];
      const [p, q] =
        k % 2
          ? [
              [sx, sz],
              [nx, nz],
            ]
          : [
              [nx, nz],
              [sx, sz],
            ];
      bar(b, [x + p[0]! * w, y0, z + p[1]! * w], [x + q[0]! * w, y1, z + q[1]! * w], 0.028, STEEL_DK);
      bar(b, [x + sx * w, y1, z + sz * w], [x + nx * w, y1, z + nz * w], 0.03, STEEL);
    }
  });
  const [ux, uz] = reach;
  for (const k of [0.36, 0.66, 1]) {
    const y = Y + h * k;
    b.box(0.6, 0.03, 0.6, WOOD, [x, y, z]);
    if (ux || uz) {
      b.box(ux ? 0.3 : 0.36, 0.028, uz ? 0.3 : 0.36, WOOD, [x + ux * 0.44, y, z + uz * 0.44]);
      bar(d, [x + ux * 0.28, y - 0.2, z + uz * 0.28], [x + ux * 0.56, y - 0.02, z + uz * 0.56], 0.028, STEEL_DK);
    }
    for (const [sx, sz] of C4) d.box(0.018, 0.2, 0.018, STEEL, [x + sx * 0.29, y + 0.1, z + sz * 0.29]);
    for (const s of [-1, 1]) {
      if (s !== ux) d.box(0.014, 0.014, 0.58, STEEL, [x + s * 0.29, y + 0.19, z]);
      if (s !== uz) d.box(0.58, 0.014, 0.014, STEEL, [x, y + 0.19, z + s * 0.29]);
    }
  }
  // escada por fora e a faixa da nação no alto
  const [lx, lz] = [x - (ux || 0) * 0.32, z - (uz || 0) * 0.32];
  for (const s of [-1, 1]) b.box(0.016, h, 0.016, STEEL_DK, [lx + (ux ? 0 : s * 0.07), Y + h / 2, lz + (ux ? s * 0.07 : 0)]);
  for (let i = 1; i < h / 0.16; i++) d.box(ux ? 0.014 : 0.14, 0.014, ux ? 0.14 : 0.014, STEEL_DK, [lx, Y + i * 0.16, lz]);
  for (const s of [-1, 1]) {
    a.box(0.6, 0.07, 0.014, '#ffffff', [x, Y + h - 0.05, z + s * 0.302]);
    a.box(0.014, 0.07, 0.6, '#ffffff', [x + s * 0.302, Y + h - 0.05, z]);
  }
}

/** Reboque-tanque deitado: `frost` é o do oxigênio líquido, claro de geada. */
function tanker(b: PartBuilder, a: PartBuilder, x: number, z: number, frost: boolean): void {
  const skin = frost ? '#d3d6d2' : GREEN;
  b.box(1.1, 0.05, 0.24, STEEL_DK, [x, Y + 0.17, z]);
  b.cyl(0.19, 0.19, 0.9, skin, [x, Y + 0.38, z], [0, 0, Math.PI / 2], 12);
  for (const s of [-1, 1]) {
    b.cyl(s > 0 ? 0.1 : 0.19, s > 0 ? 0.19 : 0.1, 0.07, skin, [x + s * 0.485, Y + 0.38, z], [0, 0, -Math.PI / 2], 12);
    b.cyl(0.196, 0.196, 0.03, STEEL_DK, [x + s * 0.28, Y + 0.38, z], [0, 0, Math.PI / 2], 12);
    for (const wx of [-0.34, 0.34]) b.cyl(0.11, 0.11, 0.07, RUBBER, [x + wx, Y + 0.11, z + s * 0.17], [Math.PI / 2, 0, 0], 10);
  }
  b.cyl(0.05, 0.05, 0.06, STEEL_DK, [x, Y + 0.59, z], undefined, 8);
  a.cyl(0.194, 0.194, 0.09, '#ffffff', [x, Y + 0.38, z], [0, 0, Math.PI / 2], 12);
  bar(b, [x - 0.55, Y + 0.17, z], [x - 0.8, Y + 0.05, z], 0.035, STEEL_DK);
}

/** Casamata meio enterrada, com a fresta virada para a mesa e terra encostada. */
function bunker(b: PartBuilder, g: PartBuilder, a: PartBuilder, x: number, z: number): void {
  const ring = (w: number, dz: number, y: number): V3[] => [
    [x - w, y, z - dz],
    [x + w, y, z - dz],
    [x + w, y, z + dz],
    [x - w, y, z + dz],
  ];
  b.convex([...ring(0.72, 0.56, Y - 0.02), ...ring(0.44, 0.34, Y + 0.3)], DIRT_DK);
  b.box(0.92, 0.4, 0.62, CONCRETE, [x - 0.04, Y + 0.22, z - 0.06]);
  b.box(1.04, 0.09, 0.74, CONCRETE_DK, [x - 0.04, Y + 0.46, z - 0.06]);
  b.box(0.5, 0.09, 0.02, '#1d1d1b', [x - 0.08, Y + 0.33, z - 0.375]);
  g.box(0.46, 0.05, 0.012, '#ffffff', [x - 0.08, Y + 0.33, z - 0.383]);
  a.box(0.92, 0.05, 0.016, '#ffffff', [x - 0.04, Y + 0.23, z - 0.374]);
  // periscópio e respiro
  b.cyl(0.02, 0.02, 0.26, STEEL_DK, [x - 0.2, Y + 0.62, z - 0.1], undefined, 6);
  b.box(0.07, 0.05, 0.05, STEEL_DK, [x - 0.2, Y + 0.75, z - 0.12]);
  b.cyl(0.05, 0.05, 0.12, STEEL_DK, [x + 0.24, Y + 0.56, z + 0.04], undefined, 8);
}

/** Base de foguetes de 1939; no nível 2 ganha a segunda torre e o depósito com o foguete de reserva sob a rede. */
export function epochRocketSite(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const soil = layers();
  const arm = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const s = soil.body;

  // clareira gasta em volta da mesa e no caminho da carreta
  grass(s, 2.96, 12, (x, z, n) => {
    const r = Math.hypot(x, z);
    const off = Math.abs(x + z) / Math.SQRT2;
    if (r < 1.25 + n * 0.35 || (off < 0.62 + n * 0.2 && x < 0)) return n < 0.5 ? DIRT : DIRT_DK;
    return null;
  });
  const disc = (r: number, k: number, y: number, color: string) =>
    patch(
      s,
      Array.from({ length: 14 }, (_, i): [number, number] => [Math.cos((i / 14) * Math.PI * 2) * r * (1 - (i % 3) * k), Math.sin((i / 14) * Math.PI * 2) * r * (1 - (i % 3) * k)]),
      y,
      color,
    );
  b.cyl(0.92, 0.95, 0.05, CONCRETE, [0, Y - 0.01, 0], [0, Math.PI / 8, 0], 8);
  disc(0.7, 0.13, Y + 0.018, '#5f5a50');
  disc(0.44, 0.1, Y + 0.02, '#3b3833');

  table(b);
  cart(b, a);
  gantry(b, d, a, 0.95, 0, 3.05, [-1, 0]);
  bunker(b, g, a, 2.1, 2.12);
  tanker(b, a, 1.95, 0.62, true);
  tanker(b, a, 0.7, 1.72, false);
  truck(b, g, a, -0.76, -2.4, 2, Y);
  hut(b, g, -1.95, -1.95, 1.4, 0.8, 0.46, 0.26, { wall: '#6b5946', roof: '#5f6163', seam: '#4a4c4e' }, 3, 1, [0.3], Y);
  // mastro dos cabos e a biruta (como nas fotos dos ensaios)
  b.cyl(0.018, 0.03, 2.5, WOOD_DARK, [-0.62, Y + 1.25, -1.05], undefined, 6);
  b.box(0.3, 0.025, 0.025, WOOD_DARK, [-0.62, Y + 2.3, -1.05]);
  b.cyl(0.05, 0.02, 0.3, '#b98a5c', [-0.8, Y + 2.44, -1.05], [0, 0, 1.45], 7);
  // mangueiras no chão, da mesa aos tanques
  for (const [p, q] of [
    [
      [1.4, 0.62],
      [0.42, 0.42],
    ],
    [
      [0.55, 1.6],
      [0.36, 0.5],
    ],
  ] as const)
    bar(d, [p[0], Y + 0.03, p[1]], [q[0], Y + 0.04, q[1]], 0.036, '#2f2d29');
  for (let i = 0; i < 4; i++) drum(d, 2.3 + (i % 2) * 0.2, -0.3 + Math.floor(i / 2) * 0.2, 0, false, i === 1 ? '#7a5546' : '#5d6156');
  crate(b, -2.45, -0.95, 0.28, Y, 0.2);
  crate(b, -2.1, -0.92, 0.24, Y, -0.3);
  crate(d, -2.42, -0.96, 0.2, Y + 0.24, 0.5);
  // muro de sacos entre a mesa e a casamata
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 6 - (r % 2); i++)
      d.box(
        0.2,
        0.085,
        0.13,
        (i + r) % 2 ? '#a3946f' : '#93855f',
        [0.95 + i * 0.15 + (r % 2) * 0.075, Y + 0.05 + r * 0.082, 0.98 - i * 0.15 - (r % 2) * 0.075],
        [0, Math.PI / 4, 0],
      );

  if (level >= 2) {
    gantry(b, d, a, 0, -1.0, 3.6, [0, 1]);
    // foguete de reserva nos cavaletes, sob a rede
    const spare = v2Model();
    const m = new THREE.Matrix4().compose(new THREE.Vector3(1.32, Y + 0.44, -2.3), new THREE.Quaternion(), new THREE.Vector3(0.78, 0.78, 0.78).multiplyScalar(DRAWN));
    b.merge(spare.body, m);
    a.merge(spare.accent, m);
    for (const x of [0.75, 1.9]) for (const k of [-1, 1]) bar(b, [x, Y, -2.3 + k * 0.24], [x, Y + 0.3, -2.3 + k * 0.05], 0.05, WOOD_DARK);
  }

  // braço e foguete: na partida, a `RocketPads` os desenha à parte
  const place = new THREE.Matrix4().makeRotationY(CART_YAW).multiply(new THREE.Matrix4().makeTranslation(JOINT.s, JOINT.y, 0));
  const armLayers = armModel();
  arm.body.merge(armLayers.body, place);
  arm.accent.merge(armLayers.accent, place);
  const rocket = v2Model();
  const lying = place
    .clone()
    .multiply(new THREE.Matrix4().makeTranslation(...CRADLE))
    .multiply(new THREE.Matrix4().makeScale(DRAWN, DRAWN, DRAWN));
  arm.body.merge(rocket.body, lying);
  arm.accent.merge(rocket.accent, lying);
  return {
    base: grown(l.build()),
    detail: grown(small.build()),
    ground: grown(soil.build()),
    still: grown(arm.build()),
    moving: null,
    height: level >= 2 ? 5.2 : 4.5,
    tone: 'epoch',
  };
}
