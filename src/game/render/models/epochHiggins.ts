import * as THREE from 'three';
import type { ServiceShip } from './epochMerchant.ts';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { done, navLights } from './naval.ts';
import { BOOT, canvas, deckPaint, hullPaint, line, steel, type V3 } from './navalKit.ts';
import { box, cyl } from './soldierPrims.ts';

/**
 * Transporte de tropas da Segunda Grande Guerra (25/12, `docs/VEICULOS_EPOCA.md`): lancha de desembarque LCVP Higgins,
 * pelas fotos e pelo desenho que o responsável enviou. Caixa aberta de costado reto, a rampa inteira na proa, o motor numa
 * caixa no meio do porão, o posto do timoneiro e as duas metralhadoras em cubas redondas no convés de ré.
 *
 * Igual para todos os países: a cor da nação fica na borda do costado, na lona do motor e no topo da rampa. Sem número, letra,
 * bandeira nem símbolo. A rampa é uma peça à parte (`ramp`), que baixa quando a lancha para junto da costa.
 */

/** Rampa de proa: origem na dobradiça, fechada em pé; `down` é o giro (rad) até a posição baixada. */
export interface BowRamp {
  layers: ModelLayers;
  hinge: V3;
  /** Inclinação da rampa fechada, encostada nos montantes. */
  up: number;
  down: number;
  /** Até que distância do centro do casco a terra conta como praia. */
  reach: number;
}
export type HigginsModel = ServiceShip & { ramp: BowRamp };

const PI = Math.PI;
const WHITE = '#ffffff';
const SIDE = hullPaint('#68757c');
const INNER = hullPaint('#7d898e');
const RIB = hullPaint('#5a666d');
const EDGE = hullPaint('#525d64');
const DECK = deckPaint('#727c7f');
const FLOOR = deckPaint('#8a7a5c');
const PLANK = deckPaint('#75664b');
const PLATE = hullPaint('#97a1a5');
const DARK = hullPaint('#24272a');
const IRON = steel('#34373b');
const FIT = steel('#50555a');
const BRASS = steel('#a98a45');
const ROPE = canvas('#b39a6c');
const CRATE = deckPaint('#9b7f4f');

/** Seções do casco: x, altura da borda, meia largura na borda, meia largura no encolamento, fundo. */
const ST: [number, number, number, number, number][] = [
  [-1.78, 0.4, 0.47, 0.42, -0.1],
  [-0.95, 0.4, 0.52, 0.46, -0.18],
  [0.2, 0.41, 0.535, 0.475, -0.18],
  [1.05, 0.44, 0.53, 0.47, -0.14],
  [1.62, 0.49, 0.5, 0.45, 0.0],
];
const FLOOR_Y = 0.09;
/** Início do porão aberto (à ré dele, o convés) e a boca da rampa. */
const WELL = -0.95;
const BOW = 1.62;
const WALL = 0.036;

/** Medidas da seção em `x` (interpoladas): borda, meia largura na borda e no encolamento. */
function at(x: number): { g: number; w: number; c: number } {
  let i = 0;
  while (i < ST.length - 2 && x > ST[i + 1]![0]) i++;
  const [p, q] = [ST[i]!, ST[i + 1]!];
  const t = THREE.MathUtils.clamp((x - p[0]) / (q[0] - p[0]), 0, 1);
  return { g: p[1] + (q[1] - p[1]) * t, w: p[2] + (q[2] - p[2]) * t, c: p[3] + (q[3] - p[3]) * t };
}
/** Meia largura do costado na altura `y`. */
const sideAt = (x: number, y: number): number => {
  const s = at(x);
  return s.c + (s.w - s.c) * THREE.MathUtils.clamp(y / s.g, 0, 1);
};

function hull(b: PartBuilder, a: PartBuilder): void {
  for (let i = 0; i < ST.length - 1; i++) {
    const seg = [ST[i]!, ST[i + 1]!];
    // fundo em V raso com a tinta escura até um palmo acima da água
    b.convex(
      seg.flatMap(([x, , , c, k]): V3[] => {
        const top = sideAt(x, 0.055) + 0.004;
        return [
          [x, 0.055, top],
          [x, 0.055, -top],
          [x, k * 0.55, c * 0.92],
          [x, k * 0.55, -c * 0.92],
          [x, k, 0],
        ];
      }),
      BOOT,
    );
    // costado: parede de chapa com face de fora e de dentro (o porão é aberto)
    for (const s of [1, -1])
      b.convex(
        seg.flatMap(([x, g, w]): V3[] => [
          [x, 0.03, s * sideAt(x, 0.03)],
          [x, g, s * w],
          [x, g, s * (w - WALL)],
          [x, 0.03, s * (sideAt(x, 0.03) - WALL)],
        ]),
        SIDE,
      );
  }
  // piso do porão, com as tábuas ao comprido
  b.convex(
    [WELL, 0.2, 1.05, BOW].flatMap((x): V3[] => [
      [x, FLOOR_Y, at(x).c - 0.005],
      [x, FLOOR_Y, -at(x).c + 0.005],
      [x, 0.05, 0.3],
      [x, 0.05, -0.3],
    ]),
    FLOOR,
  );
  for (const z of [-0.3, -0.15, 0, 0.15, 0.3]) box(b, BOW - WELL - 0.04, 0.008, 0.018, PLANK, [(BOW + WELL) / 2, FLOOR_Y + 0.003, z]);

  for (const s of [1, -1]) {
    // cavernas por dentro, forro no alto e o corrimão
    for (let i = 0; i < 9; i++) {
      const x = WELL + 0.2 + i * 0.27;
      const m = at(x);
      line(b, [x, FLOOR_Y, s * (sideAt(x, FLOOR_Y) - WALL)], [x, m.g - 0.02, s * (m.w - WALL)], RIB, 0.017, 4);
    }
    for (let i = 1; i < ST.length - 1; i++) {
      const [p, q] = [ST[i]!, ST[i + 1]!];
      const y = 0.27;
      line(b, [p[0], y, s * (sideAt(p[0], y) - WALL - 0.004)], [q[0], y, s * (sideAt(q[0], y) - WALL - 0.004)], INNER, 0.02, 4);
    }
    for (let i = 0; i < ST.length - 1; i++) {
      const [p, q] = [ST[i]!, ST[i + 1]!];
      // borda do costado na cor da nação, e os dois verdugos
      const lip = (n: typeof p): V3[] => [
        [n[0], n[1] - 0.008, s * (n[2] + 0.018)],
        [n[0], n[1] + 0.02, s * (n[2] + 0.014)],
        [n[0], n[1] + 0.02, s * (n[2] - WALL - 0.008)],
        [n[0], n[1] - 0.008, s * (n[2] - WALL - 0.008)],
      ];
      a.convex([...lip(p), ...lip(q)], WHITE);
      for (const [k, r] of [
        [0.8, 0.014],
        [0.36, 0.011],
      ] as const)
        line(b, [p[0], p[1] * k, s * sideAt(p[0], p[1] * k)], [q[0], q[1] * k, s * sideAt(q[0], q[1] * k)], EDGE, r, 4);
    }
    // emendas das chapas, cabos de defensa pendurados e cunhos
    for (const x of [-1.4, -0.6, 0.0, 0.6, 1.25]) line(b, [x, 0.07, s * (sideAt(x, 0.07) + 0.001)], [x, at(x).g * 0.8, s * (sideAt(x, at(x).g * 0.8) + 0.001)], EDGE, 0.007, 3);
    for (const x of [-1.05, 0.35, 1.18]) {
      const z = s * (at(x).w + 0.026);
      cyl(b, 0.027, 0.022, 0.17, ROPE, [x, at(x).g - 0.14, z], undefined, 6);
      line(b, [x, at(x).g + 0.02, s * (at(x).w - 0.01)], [x, at(x).g - 0.06, z], ROPE, 0.008, 3);
    }
    // batente da rampa: montante alto na boca do porão e a roldana do cabo
    const m = at(BOW);
    b.convex(
      [0, 1].flatMap((k): V3[] => [
        [BOW - 0.16, m.g - 0.02, s * (m.w - k * WALL)],
        [BOW, m.g - 0.02, s * (m.w - k * WALL)],
        [BOW + 0.06, 0.66, s * (m.w - k * WALL)],
        [BOW, 0.66, s * (m.w - k * WALL)],
      ]),
      SIDE,
    );
    cyl(b, 0.03, 0.03, 0.03, IRON, [BOW + 0.02, 0.655, s * (m.w - 0.05)], [PI / 2, 0, 0], 8);
  }
  // espelho de popa e a soleira da rampa
  const t = at(-1.78);
  b.convex(
    [-1.8, -1.76].flatMap((x): V3[] => [
      [x, 0.03, sideAt(-1.78, 0.03)],
      [x, 0.03, -sideAt(-1.78, 0.03)],
      [x, t.g, t.w],
      [x, t.g, -t.w],
    ]),
    SIDE,
  );
  box(b, 0.05, 0.07, 0.88, EDGE, [BOW - 0.005, 0.055, 0]);
}

/** Convés de ré com as duas cubas das metralhadoras, o posto do timoneiro, cabeços e escotilhas. */
function afterDeck(b: PartBuilder, a: PartBuilder): void {
  const y = 0.4;
  b.convex(
    ([[-1.78], [-0.95]] as const).flatMap(([x]): V3[] => {
      const w = at(x).w - 0.02;
      return [
        [x, y - 0.03, w],
        [x, y - 0.03, -w],
        [x, y + 0.004, w],
        [x, y + 0.004, -w],
      ];
    }),
    DECK,
  );
  // antepara entre o convés e o porão
  b.convex(
    [WELL - 0.015, WELL + 0.015].flatMap((x): V3[] => [
      [x, FLOOR_Y, 0.44],
      [x, FLOOR_Y, -0.44],
      [x, y, 0.495],
      [x, y, -0.495],
    ]),
    INNER,
  );
  a.add(new THREE.BoxGeometry(0.03, 0.014, 0.94), WHITE, { pos: [-1.765, y + 0.008, 0] });

  for (const s of [1, -1]) {
    // cuba: aro grosso, fundo escuro, o reparo giratório e a arma com o escudo inclinado
    const [x, z] = [-1.16, s * 0.245];
    cyl(b, 0.165, 0.165, 0.01, DARK, [x, y + 0.008, z], undefined, 16);
    b.add(new THREE.CylinderGeometry(0.182, 0.19, 0.085, 16, 1, true), PLATE, { pos: [x, y + 0.045, z] });
    b.add(new THREE.CylinderGeometry(0.155, 0.155, 0.085, 16, 1, true).scale(-1, 1, 1), DARK, { pos: [x, y + 0.045, z] });
    b.add(new THREE.TorusGeometry(0.17, 0.02, 4, 16), EDGE, { pos: [x, y + 0.088, z], rot: [PI / 2, 0, 0] });
    const c = Math.cos(s * 0.22);
    const n = Math.sin(s * 0.22);
    const p = (f: number, h: number, l = 0): V3 => [x + c * f - n * l, y + h, z + n * f + c * l];
    line(b, p(0.12, 0.08), p(0.1, 0.2), FIT, 0.02, 6);
    line(b, p(-0.06, 0.205), p(0.14, 0.215), IRON, 0.024, 4);
    line(b, p(0.13, 0.215), p(0.4, 0.23), FIT, 0.017, 7);
    line(b, p(0.39, 0.23), p(0.45, 0.233), IRON, 0.009, 5);
    line(b, p(-0.06, 0.2), p(-0.11, 0.17), IRON, 0.012, 4);
    box(b, 0.07, 0.07, 0.045, hullPaint('#59603f'), p(0.05, 0.19, s * 0.05), [0, -s * 0.22, 0]);
    for (const k of [1, -1]) box(b, 0.012, 0.16, 0.1, PLATE, p(0.165, 0.2, k * 0.078), [0, -s * 0.22, -0.2]);
    // cabeço, cunho e escotilha redonda no canto
    cyl(b, 0.024, 0.03, 0.05, IRON, [-1.68, y + 0.028, s * 0.34], undefined, 7);
    cyl(b, 0.032, 0.032, 0.012, IRON, [-1.68, y + 0.056, s * 0.34], undefined, 7);
    cyl(b, 0.07, 0.075, 0.018, EDGE, [-1.5, y + 0.012, s * 0.17], undefined, 10);
    line(b, [-0.98, y, s * 0.47], [-0.98, y + 0.05, s * 0.47], IRON, 0.012, 4);
  }
  // haste da luz e o rolo de cabo no convés
  cyl(b, 0.01, 0.014, 0.42, IRON, [-0.99, y + 0.21, 0], undefined, 6);
  b.add(new THREE.TorusGeometry(0.06, 0.018, 5, 10), ROPE, { pos: [-1.63, y + 0.02, 0], rot: [PI / 2, 0, 0] });
  b.add(new THREE.TorusGeometry(0.045, 0.016, 5, 9), ROPE, { pos: [-1.63, y + 0.046, 0], rot: [PI / 2, 0, 0] });
  // hélice e leme no túnel da popa
  cyl(b, 0.075, 0.075, 0.014, BRASS, [-1.7, -0.13, 0], [0, 0, PI / 2], 6);
  box(b, 0.1, 0.14, 0.018, BOOT, [-1.8, -0.11, 0]);
}

/** Caixa do motor no meio do porão, posto do timoneiro a bombordo, guincho da rampa e a carga miúda. */
function well(b: PartBuilder, a: PartBuilder): void {
  const f = FLOOR_Y;
  b.convex(
    [1, -1].flatMap((s): V3[] => [
      [-0.93, f, s * 0.2],
      [-0.3, f, s * 0.2],
      [-0.93, f + 0.29, s * 0.18],
      [-0.36, f + 0.29, s * 0.18],
    ]),
    PLATE,
  );
  a.add(new THREE.BoxGeometry(0.5, 0.022, 0.38), WHITE, { pos: [-0.64, f + 0.3, 0] });
  for (const x of [-0.8, -0.48]) box(b, 0.022, 0.028, 0.39, EDGE, [x, f + 0.301, 0]);
  for (const z of [-0.08, 0, 0.08]) box(b, 0.012, 0.12, 0.045, DARK, [-0.322, f + 0.14, z], [0, 0, 0.2]);
  // timoneiro: console e a manete (a roda é dele, que a gira)
  box(b, 0.09, 0.3, 0.16, EDGE, [-0.62, f + 0.15, -0.33]);
  line(b, [-0.61, f + 0.3, -0.27], [-0.65, f + 0.38, -0.27], IRON, 0.008, 4);
  // guincho da rampa a boreste
  box(b, 0.15, 0.13, 0.1, EDGE, [-0.4, f + 0.2, 0.4]);
  cyl(b, 0.045, 0.045, 0.11, FIT, [-0.4, f + 0.27, 0.38], [PI / 2, 0, 0], 8);
  // caixotes e a boia salva-vidas na parede
  box(b, 0.19, 0.13, 0.16, CRATE, [-0.16, f + 0.065, -0.1], [0, 0.1, 0]);
  box(b, 0.16, 0.11, 0.14, CRATE, [-0.17, f + 0.055, 0.11], [0, -0.16, 0]);
  b.add(new THREE.TorusGeometry(0.066, 0.02, 5, 12), canvas('#e8e4d8'), { pos: [0.74, 0.27, -at(0.74).w + WALL + 0.035] });
  // cabos da rampa ao longo da borda, do guincho às roldanas
  for (const s of [1, -1]) {
    box(b, 0.05, 0.05, 0.03, IRON, [-0.1, 0.375, s * 0.485]);
    line(b, [-0.1, 0.38, s * 0.48], [BOW + 0.02, 0.655, s * 0.45], IRON, 0.006);
  }
}

/** A rampa, em pé na dobradiça e levemente inclinada para a frente: chapa, travessas e os reforços por fora. */
function ramp(): ModelLayers {
  const l = layers();
  const { body: b, accent: a } = l;
  const H = 0.59;
  box(b, 0.028, H, 1.0, INNER, [0.02, H / 2, 0]);
  for (let i = 0; i < 7; i++) box(b, 0.02, 0.022, 0.86, RIB, [-0.002, 0.07 + i * 0.077, 0]);
  for (const z of [-0.48, -0.16, 0.16, 0.48]) box(b, 0.022, H, 0.03, EDGE, [0.043, H / 2, z]);
  for (const y of [0.06, H * 0.52]) box(b, 0.02, 0.028, 0.98, EDGE, [0.043, y, 0]);
  a.add(new THREE.BoxGeometry(0.044, 0.03, 1.02), WHITE, { pos: [0.02, H + 0.012, 0] });
  for (const s of [1, -1]) cyl(b, 0.026, 0.026, 0.1, IRON, [0.01, 0.0, s * 0.38], [PI / 2, 0, 0], 7);
  return done(l);
}

/** Lancha de desembarque de 1943 (frente = +x, origem na linha d'água). */
export function higgins(): HigginsModel {
  const l = layers();
  hull(l.body, l.accent);
  afterDeck(l.body, l.accent);
  well(l.body, l.accent);
  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [BOW, 0.4, 0],
    // timoneiro de pé, com a roda do leme nas mãos
    driver: { hip: [-0.8, FLOOR_Y + 0.27, -0.33], scale: 0.5, stand: true, lean: 0.06, control: { kind: 'wheel', at: [-0.69, FLOOR_Y + 0.31, -0.33], r: 0.068, tilt: 1.25 } },
    navLights: navLights([-0.99, 0.83, 0], -0.75, 0.44, 0.51, [-1.76, 0.43, 0]),
    // escapamento molhado, dos dois lados do espelho de popa
    funnels: [
      [-1.84, 0.16, 0.26],
      [-1.84, 0.16, -0.26],
    ],
    oilFired: true,
    waterline: { length: 3.4, beam: 0.94 },
    ramp: { layers: ramp(), hinge: [BOW + 0.002, 0.075, 0], up: -0.1, down: -1.72, reach: 6 },
  };
}
