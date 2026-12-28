import * as THREE from 'three';
import { bar, finishAir } from './airKit.ts';
import type { V3 } from './aeroKit.ts';
import { layers, PartBuilder, type ModelLayers } from './kit.ts';
import { paint } from './soldierPrims.ts';
import { ALONG_X, box, convex, cyl, lathe } from './vehicleKit.ts';

/**
 * Zepelim da Primeira Guerra (23/12, `docs/VEICULOS_EPOCA.md`, seção 11), pela pintura de referência do responsável: casco
 * comprido em gomos de tecido presos às longarinas, nariz arredondado com o capacete de metal, cauda em cruz escura, a
 * gôndola de comando pendurada na frente, a do motor atrás e as hélices nos braços laterais. O mesmo para todos os
 * países; a cor da nação vai na cinta do casco e nos lemes. Nenhum símbolo, letra ou número.
 *
 * Nariz para +x, eixo do casco em y = 0. 9,2 de comprimento: um pouco maior que o Minas Geraes (7,2). O de verdade
 * passava de 160 m e cobriria uma cidade do jogo.
 */
export const AIRSHIP = { length: 9.2, radius: 0.76, keel: 1.36 };

const TOP = paint('#474450', 'fabric');
const SIDE = paint('#3b3844', 'fabric');
const BELLY = paint('#26242c', 'fabric');
const SEAM = paint('#625f6c', 'fabric');
const CAP = paint('#8b8c92', 'metal');
const FIN = paint('#211f27', 'fabric');
const FIN_LT = paint('#302e37', 'fabric');
const CAR = paint('#575a5d', 'rigid');
const CAR_DK = paint('#3c3e42', 'rigid');
const ROOF = paint('#6b6e70', 'rigid');
const STRUT = paint('#2e2f33', 'metal');
const WOOD = paint('#8a5230', 'polymer');
const HUB = paint('#7b7f83', 'gunmetal');
const GUN = paint('#26282a', 'gunmetal');
const BOMB = paint('#2f3229', 'metal');
const FRAME = paint('#54504b', 'metal');

/** Perfil do casco: x e raio, do nariz à cauda. */
const PROFILE: [number, number][] = [
  [4.58, 0.13],
  [4.5, 0.27],
  [4.31, 0.425],
  [3.96, 0.575],
  [3.44, 0.69],
  [2.8, 0.742],
  [2.52, 0.752],
  [1.7, 0.76],
  [0.8, 0.76],
  [-0.1, 0.76],
  [-1.0, 0.745],
  [-1.9, 0.69],
  [-2.7, 0.59],
  [-3.4, 0.455],
  [-3.95, 0.315],
  [-4.35, 0.19],
  [-4.6, 0.07],
];
const GORES = 16;
/** Raio do casco em x (tampado nas pontas). */
export function airshipRadius(x: number): number {
  if (x > PROFILE[0]![0] || x < PROFILE[PROFILE.length - 1]![0]) return 0;
  let i = 1;
  while (i < PROFILE.length - 1 && x < PROFILE[i]![0]) i++;
  const [a, b] = [PROFILE[i - 1]!, PROFILE[i]!];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}

/** Ponto da pele: longarina (k par) ou meio do gomo (k ímpar, onde o tecido cede um pouco). */
function skin(x: number, r: number, k: number): V3 {
  const a = ((k + 0.5) / (GORES * 2)) * Math.PI * 2;
  const rr = k % 2 ? r * 0.957 : r;
  return [x, Math.cos(a) * rr, Math.sin(a) * rr];
}

function tris(b: PartBuilder, pos: number[], color: string): void {
  if (!pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  b.add(g, color);
}

/** Placa da cauda: contorno no plano (x, distância do eixo), na direção `a` em volta do casco, com o fio chanfrado. */
function fin(b: PartBuilder, outline: [number, number][], a: number, t: number, color: string, ox = 0): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const mid: [number, number] = [outline.reduce((q, p) => q + p[0], 0) / outline.length, outline.reduce((q, p) => q + p[1], 0) / outline.length];
  const pts: V3[] = [];
  for (const [x, r] of outline) {
    pts.push([x - ox, c * r, s * r]);
    for (const k of [-1, 1]) {
      const [ix, ir] = [mid[0] + (x - mid[0]) * 0.86, mid[1] + (r - mid[1]) * 0.86];
      pts.push([ix - ox, c * ir - s * t * k, s * ir + c * t * k]);
    }
  }
  convex(b, pts, color);
}

/** Hélice de duas pás de madeira no plano y-z, girando em x. */
function propeller(r: number): ModelLayers {
  const l = layers();
  for (const s of [1, -1]) {
    const pts: V3[] = [];
    for (const [k, w, tw] of [[0.1, 0.05, 0.9], [0.45, 0.1, 0.6], [0.8, 0.09, 0.42], [1, 0.045, 0.35]] as const)
      for (const q of [1, -1]) for (const e of [0.008, -0.008]) pts.push([Math.sin(tw) * w * 0.5 * q + e, s * k * r, Math.cos(tw) * w * 0.5 * q * s]);
    convex(l.body, pts, WOOD);
  }
  cyl(l.body, 0.03, 0.036, 0.07, HUB, [0, 0, 0], ALONG_X, 8);
  return finishAir(l.build(), 4000);
}

/** Gôndola aberta em forma de barco: fundo em quilha, borda e proa afilada. `x0` proa, `x1` popa. */
function boat(b: PartBuilder, x0: number, x1: number, y: number, w: number, h: number, color: string): void {
  const n = x0 - x1;
  convex(b, [
    [x0, y + h * 0.55, 0],
    [x0 - n * 0.16, y + h * 0.5, w * 0.8],
    [x0 - n * 0.16, y + h * 0.5, -w * 0.8],
    [x0 - n * 0.3, y + h * 0.5, w],
    [x0 - n * 0.3, y + h * 0.5, -w],
    [x1, y + h * 0.5, w * 0.82],
    [x1, y + h * 0.5, -w * 0.82],
    [x0 - n * 0.12, y - h * 0.18, 0],
    [x0 - n * 0.3, y - h * 0.5, w * 0.45],
    [x0 - n * 0.3, y - h * 0.5, -w * 0.45],
    [x1 + n * 0.1, y - h * 0.5, w * 0.4],
    [x1 + n * 0.1, y - h * 0.5, -w * 0.4],
  ], color);
}

/** Metralhadora em pedestal, apontada para `yaw`. */
function gun(b: PartBuilder, x: number, y: number, z: number, yaw: number): void {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  bar(b, [x, y, z], [x, y + 0.1, z], 0.01, STRUT, 5);
  bar(b, [x - c * 0.08, y + 0.11, z - s * 0.08], [x + c * 0.06, y + 0.12, z + s * 0.06], 0.02, GUN, 6);
  bar(b, [x + c * 0.06, y + 0.12, z + s * 0.06], [x + c * 0.2, y + 0.13, z + s * 0.2], 0.01, GUN, 5);
}

export interface AirshipModel {
  /** casco, gôndolas e braços (some quando o tecido queima) */
  hull: ModelLayers;
  /** hélice (no pivô) e onde ela vai */
  prop: ModelLayers;
  props: { at: V3; r: number }[];
  /** lemes (giram em y) e profundores (giram em z), no pivô */
  rudder: ModelLayers;
  elevator: ModelLayers;
  hinge: number;
  /** esqueleto de metal que sobra do incêndio */
  frame: ModelLayers;
  /** de onde as bombas saem e as metralhadoras atiram */
  bombs: V3;
  guns: V3[];
}

let cache: AirshipModel | null = null;

export function airshipModel(): AirshipModel {
  if (cache) return cache;
  const l = layers();
  // pele: gomos retos entre as longarinas; a cinta da nação ocupa um trecho entre dois anéis
  const by: Record<string, number[]> = { [CAP]: [], [TOP]: [], [SIDE]: [], [BELLY]: [], [SEAM]: [], band: [] };
  for (let i = 0; i + 1 < PROFILE.length; i++) {
    const [p, q] = [PROFILE[i]!, PROFILE[i + 1]!];
    for (let k = 0; k < GORES * 2; k++) {
      const [a, b, c, d] = [skin(p[0], p[1], k), skin(p[0], p[1], k + 1), skin(q[0], q[1], k), skin(q[0], q[1], k + 1)];
      const up = (a[1] + b[1]) / 2 / p[1];
      // o lado do gomo virado para cima é o que pega a luz, como as costuras claras da pintura
      const lit = k % 2 === (a[2] + b[2] > 0 ? 1 : 0);
      const color = i < 2 ? CAP : i === 5 ? 'band' : up > 0.55 ? (lit ? SEAM : TOP) : up > -0.45 ? (lit ? TOP : SIDE) : BELLY;
      by[color]!.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
  }
  for (const c of [TOP, SIDE, BELLY, SEAM, CAP]) tris(l.body, by[c]!, c);
  tris(l.accent, by.band!, '#ffffff');
  // bico de amarração na ponta do capacete e a ponta da cauda
  const [nose, end] = [PROFILE[0]!, PROFILE[PROFILE.length - 1]!];
  lathe(l.body, [[nose[0] - 0.02, nose[1] + 0.005], [nose[0] + 0.03, 0.07], [nose[0] + 0.045, 0]], CAP, [0, 0, 0], 12);
  lathe(l.body, [[end[0] - 0.05, 0], [end[0] + 0.02, end[1] + 0.004]], FIN, [0, 0, 0], 10);
  return (cache = finish(l));
}

function finish(l: ReturnType<typeof layers>): AirshipModel {
  const b = l.body;
  const R = AIRSHIP.radius;
  // cauda em cruz: planos fixos escuros, com nervura clara, saindo do casco e passando da ponta
  const plane: [number, number][] = [
    [-2.35, 0.6],
    [-3.05, 0.98],
    [-3.95, 1.12],
    [-3.95, 0.24],
    [-3.2, 0.42],
  ];
  const moving: [number, number][] = [
    [-3.98, 1.12],
    [-4.38, 1.2],
    [-4.62, 0.86],
    [-4.5, 0.34],
    [-3.98, 0.3],
  ];
  const hinge = -3.97;
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    fin(b, plane, a, 0.035, FIN);
    const at = (x: number, r: number): V3 => [x, Math.cos(a) * r, Math.sin(a) * r];
    bar(b, at(-2.85, 0.62), at(-3.42, 0.94), 0.02, FIN_LT, 4);
    bar(b, at(-3.62, 0.42), at(-3.62, 0.97), 0.02, FIN_LT, 4);
  }
  const rudder = layers();
  fin(rudder.accent, moving, 0, 0.024, '#ffffff', hinge);
  fin(rudder.accent, moving, Math.PI, 0.024, '#ffffff', hinge);
  const elevator = layers();
  fin(elevator.accent, moving, Math.PI / 2, 0.024, '#ffffff', hinge);
  fin(elevator.accent, moving, -Math.PI / 2, 0.024, '#ffffff', hinge);
  // tirantes da cruz
  for (const [p, q] of [[0, 1], [1, 2], [2, 3], [3, 0]] as const) {
    const at = (k: number): V3 => [-3.6, Math.cos((k * Math.PI) / 2) * 0.9, Math.sin((k * Math.PI) / 2) * 0.9];
    bar(b, at(p), at(q), 0.006, STRUT, 3);
  }

  // gôndola de comando: cabine envidraçada na frente, compartimento do motor atrás
  const cy = -R - 0.42;
  boat(b, 2.95, 0.9, cy, 0.22, 0.34, CAR);
  box(b, 0.82, 0.21, 0.37, CAR_DK, [2.17, cy + 0.26, 0]);
  convex(b, [[2.74, cy + 0.15, 0.12], [2.74, cy + 0.15, -0.12], [2.62, cy + 0.36, 0.17], [2.62, cy + 0.36, -0.17], [2.58, cy + 0.15, 0.185], [2.58, cy + 0.15, -0.185], [2.58, cy + 0.36, 0.185], [2.58, cy + 0.36, -0.185]], CAR_DK);
  box(b, 0.96, 0.03, 0.43, ROOF, [2.17, cy + 0.375, 0]);
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) box(l.glass, 0.14, 0.125, 0.012, '#ffffff', [1.87 + i * 0.2, cy + 0.27, s * 0.187]);
  box(l.glass, 0.012, 0.14, 0.2, '#ffffff', [2.69, cy + 0.26, 0], [0, 0, 0.52]);
  box(b, 0.42, 0.16, 0.25, CAR_DK, [1.24, cy + 0.23, 0]);
  for (const s of [1, -1]) cyl(b, 0.02, 0.02, 0.2, STRUT, [1.2, cy + 0.36, s * 0.07], undefined, 6);
  gun(b, 1.6, cy + 0.17, 0, Math.PI / 2);
  // gôndola do motor de trás, aberta
  const ry = -airshipRadius(-1.75) - 0.38;
  boat(b, -1.05, -2.35, ry, 0.19, 0.3, CAR);
  box(b, 0.5, 0.17, 0.23, CAR_DK, [-1.96, ry + 0.21, 0]);
  cyl(b, 0.02, 0.02, 0.16, STRUT, [-1.88, ry + 0.35, 0.05], undefined, 6);
  gun(b, -1.42, ry + 0.15, 0, -Math.PI / 2);
  // pés das gôndolas até o casco
  const legs = (xs: number[], y: number, w: number) => {
    for (const x of xs)
      for (const s of [1, -1]) {
        const r = airshipRadius(x);
        bar(b, [x, y + 0.14, s * w], [x, -r * 0.93, s * r * 0.34], 0.014, STRUT, 5);
        bar(b, [x, y + 0.14, s * w], [x - 0.3, -airshipRadius(x - 0.3) * 0.96, s * 0.12], 0.008, STRUT, 4);
      }
  };
  legs([2.62, 1.72, 1.05], cy, 0.2);
  legs([-1.3, -2.15], ry, 0.17);
  // passadiço de corda entre as gôndolas, com a barriga do próprio peso
  for (const s of [1, -1]) {
    let from: V3 = [0.92, cy + 0.16, s * 0.12];
    for (let i = 1; i <= 6; i++) {
      const u = i / 6;
      const to: V3 = [0.92 - u * 2.05, cy + 0.16 + (ry - cy) * u - 0.2 * Math.sin(u * Math.PI), s * 0.12];
      bar(b, from, to, 0.008, STRUT, 3);
      if (s > 0 && i < 6) bar(b, to, [to[0], to[1], -0.12], 0.008, WOOD, 3);
      from = to;
    }
  }
  // quilha: passarela entre as gôndolas e as bombas penduradas
  box(b, 3.5, 0.05, 0.16, CAR_DK, [-0.05, -R - 0.005, 0]);
  for (let i = 0; i < 7; i++) for (const s of [1, -1]) {
    const x = 0.62 - i * 0.2;
    bar(b, [x + 0.07, -R - 0.075, s * 0.05], [x - 0.06, -R - 0.075, s * 0.05], 0.026, BOMB, 6);
  }
  // braços das hélices laterais: pirâmide de tubos com a caixa de engrenagem na ponta
  const ax = 0.25;
  const [ay, az] = [-0.62, 1.02];
  for (const s of [1, -1]) {
    const tip: V3 = [ax, ay, s * az];
    for (const [x, a] of [[ax + 0.42, 1.75], [ax - 0.42, 1.75], [ax + 0.3, 2.5], [ax - 0.3, 2.5]] as const) bar(b, tip, [x, Math.cos(a) * R * 0.97, s * Math.sin(a) * R * 0.97], 0.016, STRUT, 5);
    bar(b, [ax + 0.13, ay, s * az], [ax - 0.12, ay, s * az], 0.045, HUB, 8);
    bar(b, tip, [1.05, cy + 0.1, s * 0.12], 0.011, STRUT, 4);
  }
  // posto de tiro no dorso
  box(b, 0.42, 0.03, 0.34, CAR_DK, [3.0, airshipRadius(3) + 0.005, 0]);
  gun(b, 3.05, airshipRadius(3) + 0.01, 0, 0.35);
  // cabos de amarração sob o nariz
  for (const s of [1, -1]) bar(b, [3.9, -0.5, s * 0.16], [3.72, -1.35, s * 0.2], 0.006, STRUT, 3);

  // esqueleto: anéis e longarinas
  const f = layers();
  for (let i = 1; i < PROFILE.length - 1; i += 1) {
    const [x, r] = PROFILE[i]!;
    for (let k = 0; k < GORES; k++) {
      const [p, q] = [skin(x, r * 0.97, k * 2), skin(x, r * 0.97, k * 2 + 2)];
      bar(f.body, p, q, 0.014, FRAME, 3);
      if (i + 1 < PROFILE.length - 1 && k % 2 === 0) bar(f.body, p, skin(PROFILE[i + 1]![0], PROFILE[i + 1]![1] * 0.97, k * 2), 0.014, FRAME, 3);
    }
  }
  const done = (m: ReturnType<typeof layers>): ModelLayers => finishAir(m.build(), 4000);
  return {
    hull: done(l),
    prop: propeller(1),
    props: [
      { at: [ax - 0.18, ay, az], r: 0.36 },
      { at: [ax - 0.18, ay, -az], r: 0.36 },
      { at: [0.84, cy + 0.17, 0], r: 0.34 },
      { at: [-2.42, ry + 0.13, 0], r: 0.34 },
    ],
    rudder: done(rudder),
    elevator: done(elevator),
    hinge,
    frame: done(f),
    // dentro da barriga: a bomba aparece saindo do casco, nunca solta no ar
    bombs: [0, -R + 0.1, 0],
    guns: [
      [1.6, cy + 0.29, 0],
      [-1.42, ry + 0.27, 0],
      [3.05, airshipRadius(3) + 0.13, 0],
    ],
  };
}
