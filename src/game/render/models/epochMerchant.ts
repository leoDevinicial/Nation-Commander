import * as THREE from 'three';
import { anchor, davit, guard, porthole, whaler } from './epochBattleship.ts';
import { layers, type PartBuilder } from './kit.ts';
import { bridgeWindows, done, navLights, type ShipModel } from './naval.ts';
import { canvas, deckPaint, frustum, hullBand, hullPaint, line, shipHull, steel, type HullShape, type Lines, type V3 } from './navalKit.ts';
import { box, cyl } from './soldierPrims.ts';
import type { DriverSeat } from './vehicleKit.ts';

/**
 * Navios de serviço da Primeira Grande Guerra (23/12, `docs/VEICULOS_EPOCA.md`, seção 13), iguais para todos os países:
 *
 * - `riverClyde`: cargueiro a vapor de três ilhas (SS River Clyde, 1905), pelas fotos do Australian War Memorial;
 * - `castleTrawler`: traineira a vapor do tipo Castle (1914), pelas fotos do Millimumul e do Bar-Ea-Mul;
 * - `xLighter`: lanchão de desembarque X-Lighter (1915), pela planta original dos X.1 a X.200.
 *
 * A cor da nação fica em faixas de chaminé, filetes do costado e lona. Sem bandeira, nome, número nem símbolo.
 */
export type ServiceShip = ShipModel & { funnels: V3[]; oilFired?: boolean; waterline: { length: number; beam: number }; driver?: DriverSeat };

const PI = Math.PI;
const WHITE = '#ffffff';
const IRON = steel('#34373b');
const FIT = steel('#50555a');
const SOOT = hullPaint('#1f2022');
const SPAR = deckPaint('#a5814f');
const TIMBER = deckPaint('#8d7048');
const PLANK = '#8f7a5c';
const TARP = canvas('#6d6a55');
const ROPE = canvas('#b7a47c');
const CREAM = hullPaint('#d9d3c2');
const CREAM2 = hullPaint('#cbc4b1');
const BUFF = hullPaint('#b08f58');
/** Linha d'água em zarcão gasto. */
const RED = hullPaint('#70443a');

/** Pontos do convés (x já com o avanço da proa e da popa) entre x0 e x1. */
function deckLine(H: HullShape, x0: number, x1: number): V3[] {
  const all = H.stations.map((s): V3 => [s.x + s.dx, s.h, s.wd]);
  const at = (x: number): V3 => {
    const i = Math.max(
      0,
      all.findIndex((_, k) => k + 1 < all.length && all[k + 1]![0] >= x),
    );
    const a = all[i]!;
    const c = all[i + 1]!;
    const t = Math.min(1, Math.max(0, (x - a[0]) / (c[0] - a[0] || 1)));
    return [x, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];
  };
  return [at(x0), ...all.filter((p) => p[0] > x0 + 0.02 && p[0] < x1 - 0.02), at(x1)];
}

/** Ilha do casco (castelo, meia-nau ou tombadilho): sobe do costado, acompanhando a borda, com o convés em cima. */
export function island(b: PartBuilder, H: HullShape, x0: number, x1: number, h: number, side: string, deck: string): void {
  const pts = deckLine(H, x0, x1);
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    const slab = (y0: number, y1: number, k: number, c: string) =>
      b.convex(
        [p, q].flatMap(([x, y, z]): V3[] => [y0, y1].flatMap((dy): V3[] => [1, -1].map((s): V3 => [x, y + dy, s * Math.max(0.006, z * k)]))),
        c,
      );
    slab(-0.01, h, 1.004, side);
    slab(h, h + 0.008, 0.95, deck);
  }
}

/**
 * Popa redonda em balanço: fecha o painel de popa com meia elipse que avança `len` e recolhe para a linha d'água. `up`
 * soma altura (tombadilho) e `rim` ergue a amurada em volta.
 */
export function counter(b: PartBuilder, H: HullShape, rake: number, len: number, side: string, deck: string, up = 0, rim = 0): void {
  const p = deckLine(H, H.sternX, H.sternX + 0.01)[0]!;
  const n = 8;
  const ring = (x: number, y: number, a: number, w: number): V3[] =>
    Array.from({ length: n + 1 }, (_, i): V3 => {
      const t = (PI * i) / n - PI / 2;
      return [x - Math.cos(t) * a, y, Math.sin(t) * w];
    });
  const x = p[0] + 0.012;
  const top = p[1] + up;
  b.convex([...ring(x, top, len, p[2]), ...ring(x + rake * 0.18, p[1] * 0.72, len * 0.86, p[2] * 0.9), ...ring(x + rake * 0.62, p[1] * 0.3, len * 0.25, p[2] * 0.45)], side);
  b.convex([...ring(x, top + 0.006, len * 0.93, p[2] * 0.93), ...ring(x, top - 0.01, len * 0.93, p[2] * 0.93)], deck);
  if (rim) {
    const out = ring(x, top - 0.005, len, p[2] * 0.992);
    for (let i = 0; i < n; i++) {
      const q = [out[i]!, out[i + 1]!];
      b.convex(
        q.flatMap(([vx, vy, vz]): V3[] => [
          [vx, vy, vz],
          [vx, vy + rim, vz],
          [x + (vx - x) * 0.92, vy, vz * 0.92],
          [x + (vx - x) * 0.92, vy + rim, vz * 0.92],
        ]),
        side,
      );
    }
  }
}

/** Guarda-corpo dos dois bordos, seguindo a borda (`dy` acima do convés do casco). */
export function rails(b: PartBuilder, H: HullShape, x0: number, x1: number, dy: number, n: number, h = 0.055): void {
  const at = (x: number): V3 => deckLine(H, x, x + 0.001)[0]!;
  for (const s of [1, -1])
    guard(
      b,
      Array.from({ length: n + 1 }, (_, i): V3 => {
        const p = at(x0 + ((x1 - x0) * i) / n);
        return [p[0], p[1] + dy, s * Math.max(0.01, p[2] - 0.015)];
      }),
      h,
    );
}

/** Chaminé cilíndrica com faixa da nação e topo de fuligem; `lean` cai para a popa. Devolve a boca. */
export function funnel(b: PartBuilder, a: PartBuilder, x: number, y: number, h: number, r: number, color: string, lean = 0): V3 {
  const rot: V3 = [0, 0, lean];
  const at = (t: number): V3 => [x - Math.sin(lean) * h * t, y + Math.cos(lean) * h * t, 0];
  cyl(b, r + 0.012, r + 0.022, 0.05, IRON, at(0.03), rot, 12);
  cyl(b, r, r, h * 0.84, color, at(0.42), rot, 12);
  a.add(new THREE.CylinderGeometry(r + 0.004, r + 0.004, h * 0.17, 12, 1, true), WHITE, { pos: at(0.7), rot });
  cyl(b, r + 0.003, r + 0.003, h * 0.17, SOOT, at(0.915), rot, 12);
  cyl(b, r + 0.01, r + 0.01, 0.014, SOOT, at(1), rot, 12);
  // tubo do apito à vante
  line(b, [x + r + 0.014, y, 0], [at(0.9)[0] + r + 0.014, at(0.9)[1], 0], FIT, 0.008, 4);
  return at(1.04);
}

/** Ventilador de cachimbo com a boca virada para vante. */
export function cowl(b: PartBuilder, x: number, y: number, z: number, h: number, r: number, color: string): void {
  cyl(b, r * 0.62, r * 0.7, h, color, [x, y + h / 2, z], undefined, 7);
  cyl(b, r, r * 0.6, r * 1.3, color, [x + r * 0.45, y + h + r * 0.2, z], [0, 0, -PI / 2], 8);
  cyl(b, r * 0.8, r * 0.8, 0.006, IRON, [x + r * 1.12, y + h + r * 0.2, z], [0, 0, -PI / 2], 8);
}

/** Boca de porão: braçola de aço, tampa coberta de lona e as cunhas. */
export function hatch(b: PartBuilder, x: number, y: number, len: number, w: number): void {
  box(b, len, 0.05, w, IRON, [x, y + 0.025, 0]);
  box(b, len - 0.02, 0.018, w - 0.02, TARP, [x, y + 0.058, 0]);
  for (const k of [-0.25, 0.25]) box(b, 0.014, 0.008, w + 0.006, FIT, [x + len * k, y + 0.068, 0]);
}

/** Guincho a vapor: tambor, saias e a caixa. */
export function winch(b: PartBuilder, x: number, y: number, k = 1): void {
  box(b, 0.1 * k, 0.03 * k, 0.16 * k, FIT, [x, y + 0.015 * k, 0]);
  cyl(b, 0.032 * k, 0.032 * k, 0.2 * k, IRON, [x, y + 0.055 * k, 0], [PI / 2, 0, 0], 8);
  for (const s of [1, -1]) cyl(b, 0.045 * k, 0.045 * k, 0.014 * k, FIT, [x, y + 0.055 * k, s * 0.07 * k], [PI / 2, 0, 0], 8);
}

/**
 * Cargueiro a vapor: casco preto de proa reta e popa redonda, castelo com a faixa branca, ilha de meia-nau com o
 * passadiço claro à frente da chaminé alta, dois mastros de topo em T com paus de carga e quatro porões cobertos de lona.
 */
export function riverClyde(): ServiceShip {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 5,
    B: 0.86,
    D: 0.35,
    T: 0.24,
    bow: 0.24,
    bowFull: 2.4,
    flare: 0.25,
    rake: 0.015,
    sheerFwd: 0.07,
    sheerAft: 0.035,
    stern: 0.24,
    transom: 0.1,
    sternDeck: 0.5,
    sternRake: 0.13,
    flat: 0.95,
    cutup: 0.6,
  };
  const HULL = '#33353a';
  const H = shipHull(b, lines, { topside: HULL, deck: PLANK, boot: RED });
  const D = H.deckY(0);
  const SIDE = hullPaint(HULL);
  const DECK = deckPaint(PLANK);
  const ISLE = 0.12;

  // três ilhas: castelo (faixa branca da foto), meia-nau e tombadilho
  island(b, H, 1.86, H.bowX - 0.004, ISLE, CREAM, DECK);
  island(b, H, -0.62, 0.95, ISLE, SIDE, DECK);
  island(b, H, H.sternX + 0.01, -1.98, ISLE * 0.9, SIDE, DECK);
  counter(b, H, lines.sternRake!, 0.17, SIDE, DECK, ISLE * 0.9 + 0.004);
  hullBand(a, H, -2.1, 1.6, 0.03, 0.062, WHITE, true, 20);
  for (let i = 0; i < 4; i++) porthole(b, H, 1.92 + i * 0.13, 0.285);
  for (let i = 0; i < 6; i++) porthole(b, H, -0.45 + i * 0.24, 0.24);
  anchor(b, H, 2.2, 0.25, 0.85);
  rails(b, H, 1.9, 2.42, ISLE, 4);
  rails(b, H, -2.5, -2.02, ISLE * 0.9, 4);
  rails(b, H, 1.0, 1.8, 0, 4);
  rails(b, H, -1.92, -0.66, 0, 6);
  // molinete no castelo; roda do leme de emergência e a casinha no tombadilho
  winch(b, 2.12, H.deckY(2.1) + ISLE, 0.9);
  frustum(b, -2.2, H.deckY(-2.2) + ISLE * 0.9, 0, 0.26, 0.3, 0.25, 0.28, 0.1, CREAM2);
  box(b, 0.3, 0.012, 0.34, TIMBER, [-2.2, H.deckY(-2.2) + ISLE * 0.9 + 0.105, 0]);

  // passadiço: três andares claros, o de cima aberto, com as asas
  const iy = D + ISLE;
  const bx = 0.66;
  frustum(b, bx, iy, 0, 0.42, 0.62, 0.42, 0.62, 0.15, CREAM);
  box(b, 0.5, 0.014, 0.74, TIMBER, [bx, iy + 0.157, 0]);
  frustum(b, bx + 0.01, iy + 0.164, 0, 0.34, 0.5, 0.34, 0.5, 0.14, CREAM);
  box(b, 0.42, 0.014, 0.84, TIMBER, [bx + 0.01, iy + 0.311, 0]);
  frustum(b, bx - 0.02, iy + 0.318, 0, 0.2, 0.24, 0.2, 0.24, 0.11, SPAR);
  box(b, 0.25, 0.012, 0.29, CREAM2, [bx - 0.02, iy + 0.434, 0]);
  bridgeWindows(g, bx + 0.085, iy + 0.39, 0.24, 0.14, 0, 0);
  bridgeWindows(g, bx + 0.184, iy + 0.25, 0.44, 0.2, 0, 0);
  for (const s of [1, -1]) {
    for (const x of [-0.12, 0, 0.12]) {
      box(g, 0.04, 0.045, 0.008, WHITE, [bx + x, iy + 0.09, s * 0.312]);
      box(g, 0.04, 0.045, 0.008, WHITE, [bx + x, iy + 0.245, s * 0.252]);
    }
    // parapeito de lona da nação nas asas
    a.add(new THREE.BoxGeometry(0.4, 0.06, 0.01), WHITE, { pos: [bx + 0.01, iy + 0.35, s * 0.415] });
    for (const x of [-0.17, 0.2]) line(b, [bx + x, iy, s * 0.4], [bx + x, iy + 0.31, s * 0.4], FIT, 0.007, 4);
  }
  a.add(new THREE.BoxGeometry(0.01, 0.06, 0.82), WHITE, { pos: [bx + 0.214, iy + 0.35, 0] });

  // chaminé, casa das máquinas com a claraboia e os quatro ventiladores
  frustum(b, -0.02, iy, 0, 0.88, 0.36, 0.86, 0.34, 0.1, CREAM2);
  const mouth = funnel(b, a, 0.22, iy + 0.09, 0.78, 0.085, BUFF);
  for (const s of [1, -1]) {
    b.convex(
      [-0.36, -0.08].flatMap((x): V3[] => [
        [x, iy + 0.1, 0],
        [x, iy + 0.165, 0],
        [x, iy + 0.1, s * 0.11],
      ]),
      CREAM,
    );
    box(g, 0.2, 0.05, 0.006, WHITE, [-0.22, iy + 0.137, s * 0.06], [s * -1.03, 0, 0]);
    cowl(b, 0.38, iy, s * 0.21, 0.24, 0.05, CREAM);
    cowl(b, 0.04, iy, s * 0.23, 0.2, 0.045, CREAM);
    // baleeiras nos turcos
    whaler(b, -0.32, iy + 0.13, s * 0.31, 0.42);
    for (const x of [-0.46, -0.18]) davit(b, x, iy - 0.08, s * 0.24, s);
    for (const x of [-0.44, -0.2]) box(b, 0.02, 0.13, 0.05, TIMBER, [x, iy + 0.065, s * 0.3]);
  }

  // mastros de topo em T, porões e paus de carga (um içado, como na foto)
  const top = D + 1.02;
  for (const [mx, h1, h2, up] of [
    [1.42, 1.65, 1.15, 1],
    [-1.3, -0.96, -1.66, -1],
  ] as const) {
    const y = H.deckY(mx);
    hatch(b, h1, H.deckY(h1), 0.3, 0.4);
    hatch(b, h2, H.deckY(h2), 0.36, 0.42);
    cyl(b, 0.014, 0.026, top - y, SPAR, [mx, (y + top) / 2, 0], undefined, 7);
    box(b, 0.05, 0.022, 0.24, IRON, [mx, top - 0.09, 0]);
    winch(b, mx, y, 0.75);
    for (const s of [1, -1]) {
      cyl(b, 0.009, 0.009, 0.05, IRON, [mx, top - 0.06, s * 0.105], undefined, 5);
      // ovéns: um par por bordo
      line(b, [mx, top - 0.09, s * 0.115], [mx - 0.1, y, s * 0.38], IRON, 0.004);
    }
    const heel: V3 = [mx, y + 0.13, 0];
    const tip: V3 = [mx + up * 0.44, y + 0.52, 0.16];
    line(b, heel, tip, SPAR, 0.013, 5);
    line(b, tip, [mx, top - 0.09, 0], IRON, 0.0035);
    // o outro pau de carga, arriado sobre o porão
    line(b, heel, [mx - up * 0.46, y + 0.1, -0.1], SPAR, 0.013, 5);
  }

  const sx = H.sternX;
  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [2.4, D + 0.1, 0],
    navLights: navLights([1.42, top + 0.02, 0], bx, iy + 0.36, 0.43, [sx - 0.12, H.deckY(-2.4) + 0.2, 0]),
    funnels: [mouth],
    waterline: { length: lines.L, beam: lines.B },
  };
}

/**
 * Traineira a vapor: tosamento forte com a proa alta, popa em balanço, timoneira estreita com o passadiço aberto em cima,
 * chaminé alta e inclinada, mastro grande à vante, mezena à ré, guincho da rede e os arcos de arrasto no bordo.
 */
export function castleTrawler(): ServiceShip {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 2.6,
    B: 0.56,
    D: 0.19,
    T: 0.2,
    bow: 0.42,
    bowFull: 2,
    flare: 0.35,
    rake: 0.02,
    sheerFwd: 0.2,
    sheerAft: 0.05,
    stern: 0.3,
    transom: 0.1,
    sternDeck: 0.55,
    sternRake: 0.17,
    flat: 0.5,
    cutup: 0.55,
  };
  const HULL = '#3b3d3d';
  const H = shipHull(b, lines, { topside: HULL, deck: PLANK, boot: RED, bulwark: { h: 0.05, color: HULL } });
  const D = H.deckY(-0.2);
  const y = (x: number) => H.deckY(x);
  hullBand(a, H, -1.1, 0.8, 0.004, 0.028, WHITE, true, 12);
  counter(b, H, lines.sternRake!, 0.13, hullPaint(HULL), deckPaint(PLANK), 0, 0.055);
  // verdugo de madeira ao longo do costado
  hullBand(b, H, -1.05, 0.8, 0.06, 0.08, TIMBER, true, 12);
  anchor(b, H, 1.12, 0.27, 0.6);

  // castelo de proa com o molinete e o guarda-corpo
  island(b, H, 0.99, H.bowX - 0.004, 0.085, hullPaint(HULL), deckPaint(PLANK));
  rails(b, H, 1.0, 1.27, 0.09, 3, 0.05);
  winch(b, 1.09, y(1.06) + 0.09, 0.55);

  // timoneira: casa baixa, cabine estreita envidraçada e passadiço aberto com a lona da nação
  const wx = 0.13;
  const wy = y(wx);
  frustum(b, wx - 0.02, wy, 0, 0.3, 0.3, 0.29, 0.29, 0.13, hullPaint('#4a4c4a'));
  box(b, 0.34, 0.012, 0.4, TIMBER, [wx - 0.01, wy + 0.135, 0]);
  frustum(b, wx, wy + 0.14, 0, 0.21, 0.24, 0.21, 0.24, 0.14, CREAM);
  bridgeWindows(g, wx + 0.108, wy + 0.235, 0.22, 0.12, 0, 0);
  box(b, 0.25, 0.012, 0.29, TIMBER, [wx, wy + 0.286, 0]);
  for (const s of [1, -1]) {
    box(g, 0.12, 0.05, 0.006, WHITE, [wx, wy + 0.235, s * 0.122]);
    a.add(new THREE.BoxGeometry(0.24, 0.05, 0.008), WHITE, { pos: [wx, wy + 0.317, s * 0.14] });
    guard(
      b,
      [
        [wx + 0.15, wy + 0.14, s * 0.19],
        [wx - 0.16, wy + 0.14, s * 0.19],
      ],
      0.055,
    );
  }
  a.add(new THREE.BoxGeometry(0.008, 0.05, 0.28), WHITE, { pos: [wx + 0.12, wy + 0.317, 0] });
  cyl(b, 0.012, 0.016, 0.07, SPAR, [wx + 0.04, wy + 0.325, 0], undefined, 6);

  // chaminé alta, dois ventiladores à frente dela, casa das máquinas e cozinha
  frustum(b, -0.42, D, 0, 0.78, 0.26, 0.76, 0.25, 0.1, hullPaint('#4a4c4a'));
  box(b, 0.8, 0.01, 0.28, TIMBER, [-0.42, D + 0.103, 0]);
  const mouth = funnel(b, a, -0.18, D + 0.1, 0.5, 0.056, BUFF, 0.09);
  for (const s of [1, -1]) {
    cowl(b, -0.075, D + 0.1, s * 0.07, 0.24, 0.038, CREAM);
    box(g, 0.18, 0.04, 0.006, WHITE, [-0.48, D + 0.137, s * 0.045], [s * -0.95, 0, 0]);
    for (const x of [-0.68, -0.5, -0.3]) box(b, 0.028, 0.028, 0.006, IRON, [x, D + 0.06, s * 0.132]);
  }
  b.convex(
    [-0.6, -0.36].flatMap((x): V3[] => [
      [x, D + 0.108, 0.075],
      [x, D + 0.108, -0.075],
      [x, D + 0.155, 0],
    ]),
    CREAM2,
  );
  // bote sobre a popa
  whaler(b, -1.02, y(-1.02) + 0.1, 0, 0.4);
  for (const x of [-1.12, -0.92]) box(b, 0.02, 0.1, 0.12, TIMBER, [x, y(x) + 0.05, 0]);

  // mastro grande à vante com o pau de carga, e a mezena com a retranca
  const fx = 0.74;
  const fTop = y(fx) + 0.86;
  cyl(b, 0.01, 0.022, fTop - y(fx), SPAR, [fx, (y(fx) + fTop) / 2, 0], undefined, 7);
  line(b, [fx - 0.01, y(fx) + 0.12, 0], [0.36, y(0.36) + 0.4, 0], SPAR, 0.011, 5);
  line(b, [0.36, y(0.36) + 0.4, 0], [fx, fTop - 0.16, 0], IRON, 0.0035);
  line(b, [fx, fTop - 0.1, 0], [H.bowX - 0.03, y(1.25) + 0.09, 0], IRON, 0.0035);
  const zx = -0.84;
  const zTop = y(zx) + 0.64;
  cyl(b, 0.008, 0.017, zTop - y(zx), SPAR, [zx, (y(zx) + zTop) / 2, 0], undefined, 6);
  line(b, [zx, y(zx) + 0.14, 0], [zx - 0.32, y(zx) + 0.4, 0], SPAR, 0.01, 5);
  line(b, [zx - 0.32, y(zx) + 0.4, 0], [zx, zTop - 0.08, 0], IRON, 0.0035);
  for (const s of [1, -1]) line(b, [fx, fTop - 0.16, 0], [fx - 0.08, y(fx) + 0.05, s * 0.2], IRON, 0.004);

  // escotilha do peixe, guincho da rede e as divisórias do convés com a pesca
  hatch(b, 0.84, y(0.84), 0.13, 0.17);
  winch(b, 0.39, y(0.39), 1.05);
  for (const s of [1, -1]) cyl(b, 0.048, 0.048, 0.055, ROPE, [0.39, y(0.39) + 0.058, s * 0.038], [PI / 2, 0, 0], 8);
  box(b, 0.17, 0.035, 0.24, TIMBER, [0.58, y(0.58) + 0.017, 0]);
  box(b, 0.15, 0.012, 0.22, hullPaint('#9aa3a4'), [0.58, y(0.58) + 0.036, 0]);
  // boreste: os dois arcos de arrasto, com as portas da rede penduradas, e a rede enrolada na borda
  for (const x of [0.66, -0.62]) {
    const z = H.beam(x) - 0.012;
    const y0 = y(x) + 0.04;
    const arc = Array.from({ length: 7 }, (_, i): V3 => {
      const t = (PI * i) / 6;
      return [x - Math.cos(t) * 0.085, y0 + Math.sin(t) * 0.21, z + Math.sin(t) * 0.025];
    });
    for (let i = 0; i < 6; i++) line(b, arc[i]!, arc[i + 1]!, IRON, 0.013, 5);
    box(b, 0.15, 0.09, 0.014, TIMBER, [x, y0 + 0.04, z + 0.035], [-0.08, 0, 0]);
    for (const dx of [-0.05, 0.05]) box(b, 0.012, 0.094, 0.018, IRON, [x + dx, y0 + 0.04, z + 0.035], [-0.08, 0, 0]);
  }
  const net: V3[] = [0.5, 0.25, 0, -0.25, -0.46].map((x) => [x, y(x) + 0.06, H.beam(x) - 0.045]);
  for (let i = 0; i < net.length - 1; i++) line(b, net[i]!, net[i + 1]!, ROPE, 0.026 - (i % 2) * 0.005, 6);
  for (const x of [0.38, 0.12, -0.13, -0.36]) b.sphere(0.02, SPAR, [x, y(x) + 0.09, H.beam(x) - 0.045], undefined, 6);

  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [1.3, D, 0],
    navLights: navLights([fx, fTop + 0.02, 0], wx, wy + 0.3, 0.16, [H.sternX - 0.1, y(-1.2) + 0.08, 0]),
    funnels: [mouth],
    waterline: { length: lines.L, beam: lines.B },
  };
}

/**
 * Lanchão de desembarque X-Lighter: casco baixo e preto de fundo chato, proa em colher, dois verdugos de madeira, a
 * prancha de desembarque na proa sustentada por duas lanças, o porão coberto no meio e a casa de máquinas à ré.
 */
export function xLighter(): ServiceShip {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 3.7,
    B: 0.8,
    D: 0.19,
    T: 0.13,
    bow: 0.2,
    bowFull: 2.3,
    flare: 0.7,
    rake: 0.26,
    sheerFwd: 0.035,
    stern: 0.24,
    transom: 0.3,
    sternDeck: 0.55,
    sternRake: 0.1,
    flat: 0.98,
    cutup: 0.6,
  };
  const HULL = '#36383a';
  const DARK = hullPaint('#424548');
  const PLATE = hullPaint('#54585a');
  const DECK = '#5a5b57';
  const H = shipHull(b, lines, { topside: HULL, deck: DECK });
  const D = H.deckY(0);

  counter(b, H, lines.sternRake!, 0.17, hullPaint(HULL), deckPaint(DECK));

  // dois verdugos de madeira por bordo (planta: na borda do convés e a meia altura) e o filete da nação entre eles
  const strake = (y: number, r: number, x0: number, x1: number) => {
    const n = 12;
    for (const s of [1, -1])
      for (let i = 0; i < n; i++) {
        const p = (k: number): V3 => {
          const x = x0 + ((x1 - x0) * k) / n;
          return [x, y, s * (H.sideZ(x, y) + r * 0.5)];
        };
        line(b, p(i), p(i + 1), TIMBER, r, 4);
      }
  };
  strake(D - 0.014, 0.019, -1.62, 1.6);
  strake(D * 0.47, 0.016, -1.5, 1.4);
  hullBand(a, H, -1.5, 1.45, 0.04, 0.072, WHITE, true, 18);

  // porão: braçola baixa e estreita, tampas de lona e as entradas com escada
  const cy = D + 0.055;
  box(b, 2.18, 0.055, 0.32, DARK, [0.27, D + 0.027, 0]);
  for (let i = 0; i < 4; i++) box(b, 0.36, 0.016, 0.3, i % 2 ? TARP : canvas('#77735c'), [0.16 + i * 0.38, cy + 0.008, 0]);
  frustum(b, 1.42, D, 0, 0.26, 0.3, 0.12, 0.28, 0.1, DARK, -0.06);
  for (const s of [1, -1]) {
    guard(
      b,
      Array.from({ length: 9 }, (_, i): V3 => {
        const x = -0.7 + i * 0.26;
        return [x, D, s * (H.beam(x) - 0.03)];
      }),
      0.1,
    );
    // cabeços de amarração na proa e na popa
    for (const x of [1.28, -1.36]) for (const dx of [-0.035, 0.035]) cyl(b, 0.017, 0.017, 0.045, IRON, [x + dx, D + 0.022, s * (H.beam(x) - 0.09)], undefined, 7);
    // chapas à prova de bala do posto de governo
    box(b, 0.26, 0.17, 0.012, PLATE, [-0.72, cy + 0.085, s * 0.15]);
  }
  box(b, 0.012, 0.2, 0.31, PLATE, [-0.6, cy + 0.1, 0]);
  box(g, 0.006, 0.025, 0.2, WHITE, [-0.592, cy + 0.155, 0]);
  // coluna do leme (a roda é do timoneiro, que a gira)
  cyl(b, 0.011, 0.018, 0.17, FIT, [-0.715, cy + 0.085, 0], undefined, 6);
  // toldo na cor da nação sobre o porão, à frente do posto (a lona clara da foto)
  const ty = D + 0.25;
  for (const x of [-0.42, 0.04]) for (const s of [1, -1]) line(b, [x, D, s * 0.23], [x, ty, s * 0.23], FIT, 0.008, 4);
  for (const s of [1, -1]) {
    const roof = new THREE.BoxGeometry(0.54, 0.01, 0.27);
    a.add(roof, WHITE, { pos: [-0.19, ty + 0.018, s * 0.128], rot: [s * 0.17, 0, 0] });
  }

  // casa de máquinas à ré: claraboia, tanque de óleo, porta e o cano do silenciador
  const ey = D + 0.17;
  frustum(b, -1.15, D, 0, 0.52, 0.36, 0.46, 0.33, 0.17, DARK, 0.02);
  box(b, 0.22, 0.028, 0.2, PLATE, [-1.17, ey + 0.014, 0]);
  for (const s of [1, -1]) box(g, 0.075, 0.006, 0.07, WHITE, [-1.17 + s * 0.05, ey + 0.03, 0]);
  cyl(b, 0.032, 0.032, 0.12, FIT, [-1.33, ey + 0.028, 0], [PI / 2, 0, 0], 8);
  cyl(b, 0.03, 0.033, 0.2, IRON, [-0.98, ey + 0.1, 0], undefined, 9);
  cyl(b, 0.036, 0.036, 0.02, SOOT, [-0.98, ey + 0.2, 0], undefined, 9);
  // cana do leme e o pau da popa
  const rx = -1.72;
  cyl(b, 0.022, 0.026, 0.06, IRON, [rx, D + 0.03, 0], undefined, 7);
  box(b, 0.02, 0.012, 0.2, IRON, [rx, D + 0.05, 0]);
  // bote no convés, como na planta
  whaler(b, -0.28, D + 0.02, -0.29, 0.42);

  // mastro desmontável com dois estais e o ferro no turco
  const mx = 1.4;
  cyl(b, 0.01, 0.018, 0.82, SPAR, [mx, D + 0.41, 0], undefined, 6);
  for (const s of [1, -1]) line(b, [mx, D + 0.76, 0], [mx - 0.24, D, s * 0.3], IRON, 0.004);

  // prancha de desembarque: sai da proa quase na horizontal, com travessas e corrimão, presa a duas lanças
  const px = 1.78;
  const len = 0.78;
  const py = D + 0.055;
  const tilt = 0.06;
  const at = (t: number, z: number, dy = 0): V3 => [px + Math.cos(tilt) * len * t, py + Math.sin(tilt) * len * t + dy, z];
  b.add(new THREE.BoxGeometry(len, 0.022, 0.25), TIMBER, { pos: at(0.5, 0), rot: [0, 0, tilt] });
  for (const s of [1, -1]) line(b, at(0, s * 0.125, 0.004), at(1, s * 0.125, 0.004), IRON, 0.014, 4);
  for (let i = 0; i < 7; i++) b.add(new THREE.BoxGeometry(0.018, 0.012, 0.22), SPAR, { pos: at(0.09 + i * 0.137, 0, 0.016), rot: [0, 0, tilt] });
  for (const s of [1, -1]) {
    const foot: V3 = [1.62, D + 0.01, s * 0.18];
    const tip: V3 = [2.36, D + 0.36, s * 0.17];
    line(b, foot, tip, IRON, 0.016, 5);
    line(b, tip, at(0.9, s * 0.125), ROPE, 0.006, 4);
    line(b, tip, [mx, D + 0.7, 0], IRON, 0.004);
  }
  line(b, [2.36, D + 0.36, -0.17], [2.36, D + 0.36, 0.17], IRON, 0.011, 4);

  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [1.8, D, 0],
    // timoneiro de pé atrás das chapas, com a roda do leme
    driver: { hip: [-0.8, cy + 0.151, 0], scale: 0.28, stand: true, lean: 0.05, control: { kind: 'wheel', at: [-0.735, cy + 0.17, 0], r: 0.042, tilt: 1.3 } },
    navLights: navLights([mx, D + 0.84, 0], -0.7, cy + 0.17, 0.17, [H.sternX - 0.13, D + 0.04, 0]),
    funnels: [[-0.98, ey + 0.23, 0]],
    oilFired: true,
    waterline: { length: lines.L, beam: lines.B },
  };
}
