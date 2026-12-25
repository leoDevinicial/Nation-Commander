import * as THREE from 'three';
import { anchor, davit, guard, porthole, tubeX, whaler, type BattleshipModel, type MainBattery } from './epochBattleship.ts';
import { tower } from './epochYukikaze.ts';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { done, navLights } from './naval.ts';
import { deckPaint, frustum, hullBand, hullPaint, line, shipHull, steel, type Lines, type V3 } from './navalKit.ts';
import { box, cyl } from './soldierPrims.ts';

/**
 * Encouraçado da Segunda Grande Guerra (25/12, `docs/VEICULOS_EPOCA.md`): HMS King George V na configuração de 1940, pela
 * planta e pelas fotos que o responsável enviou. Casco comprido e baixo, dez canhões em três torres (quádrupla e dupla
 * sobreposta na proa, quádrupla na popa), ponte em bloco com a frente saliente, duas chaminés afastadas com a catapulta e
 * o hidroavião no vão, dois guindastes, oito torres duplas secundárias em degrau e mastros tripés.
 *
 * Igual para todos os países: a cor da nação fica no teto das torres, na faixa das chaminés e num filete do costado. Sem
 * bandeira, número nem símbolo (os paus de proa e de popa vão nus).
 */
const PI = Math.PI;
const SIDE = '#54636f';
const HULL = hullPaint(SIDE);
const UPPER = hullPaint('#78868f');
const HOUSE = hullPaint('#87949d');
const EDGE = hullPaint('#62707a');
const TEAK = '#8f7b5c';
const ROOF = deckPaint('#666e74');
const IRON = steel('#34373b');
const FIT = steel('#50555a');
const GUN = hullPaint('#626b72');
const SOOT = hullPaint('#1f2022');
const RECESS = hullPaint('#26292c');
const WING = hullPaint('#a4acb0');
const BRASS = steel('#a98a45');
const RED = hullPaint('#7a2b24');
const WHITE = '#ffffff';

const LINES: Lines = {
  L: 7.45,
  B: 1.13,
  D: 0.32,
  T: 0.32,
  bow: 0.36,
  bowFull: 1.9,
  flare: 0.4,
  rake: 0.08,
  sheerFwd: 0.07,
  sheerAft: 0.01,
  stern: 0.26,
  transom: 0.05,
  sternDeck: 0.16,
  sternRake: 0.1,
  flat: 0.92,
  cutup: 0.3,
};

/** Torre principal: `k` é a meia largura, `len` o comprimento e `zs` a posição dos canos. */
function turret(k: number, len: number, zs: number[]): { house: ModelLayers; guns: ModelLayers; muzzles: V3[] } {
  const l = layers();
  const { body: b, accent: a } = l;
  const f = len * 0.46;
  const r = -len * 0.54;
  // casa de chapas retas: frente em rampa, lados quase verticais, teto chato e traseira em quina
  const pts: V3[] = [];
  for (const s of [1, -1])
    pts.push(
      [f - 0.01, 0, s * k * 0.86],
      [f, 0.06, s * k * 0.86],
      [r + 0.1, 0, s * k],
      [r + 0.1, 0.12, s * k],
      [r, 0, s * k * 0.62],
      [r, 0.12, s * k * 0.62],
      [f - 0.1, 0.165, s * k * 0.76],
      [r + 0.12, 0.16, s * k * 0.86],
      [r + 0.03, 0.15, s * k * 0.52],
    );
  b.convex(pts, HOUSE);
  for (const z of zs) box(b, 0.1, 0.07, 0.05, RECESS, [f - 0.035, 0.088, z], [0, 0, 0.72]);
  // telêmetro atravessado na traseira e as escotilhas do teto
  cyl(b, 0.02, 0.02, k * 2.3, EDGE, [r + 0.1, 0.13, 0], [PI / 2, 0, 0], 6);
  a.convex(
    [1, -1].flatMap((s): V3[] => [
      [f - 0.13, 0.162, s * k * 0.6],
      [f - 0.13, 0.172, s * k * 0.6],
      [r + 0.13, 0.155, s * k * 0.68],
      [r + 0.13, 0.17, s * k * 0.68],
    ]),
    WHITE,
  );
  const g = layers();
  for (const z of zs) {
    tubeX(g.body, 0, 0.26, 0.031, 0.026, GUN, 0, z, 6);
    tubeX(g.body, 0.24, 0.58, 0.022, 0.015, GUN, 0, z, 6);
    tubeX(g.body, 0.565, 0.59, 0.018, 0.018, IRON, 0, z, 5);
  }
  return { house: done(l), guns: done(g), muzzles: zs.map((z): V3 => [0.6, 0, z]) };
}

/** Torre dupla secundária sobre a barbeta, com os canos para `dir` (1 = proa, -1 = popa). */
function secondary(b: PartBuilder, x: number, y0: number, y: number, z: number, dir: number): void {
  cyl(b, 0.098, 0.1, y - y0 + 0.01, EDGE, [x, (y0 + y) / 2, z], undefined, 9);
  const pts: V3[] = [];
  for (const s of [1, -1])
    pts.push(
      [x + dir * 0.085, y, z + s * 0.062],
      [x + dir * 0.075, y + 0.045, z + s * 0.062],
      [x - dir * 0.05, y, z + s * 0.092],
      [x - dir * 0.05, y + 0.085, z + s * 0.075],
      [x - dir * 0.105, y, z + s * 0.05],
      [x - dir * 0.1, y + 0.08, z + s * 0.045],
      [x + dir * 0.015, y + 0.1, z + s * 0.052],
    );
  b.convex(pts, HOUSE);
  for (const s of [1, -1]) line(b, [x + dir * 0.05, y + 0.055, z + s * 0.034], [x + dir * 0.27, y + 0.085, z + s * 0.034], GUN, 0.011, 5);
}

/** Antiaérea múltipla em banheira redonda. */
function pompom(b: PartBuilder, x: number, y: number, z: number, yaw: number): void {
  cyl(b, 0.07, 0.065, 0.035, EDGE, [x, y + 0.017, z], undefined, 9);
  box(b, 0.06, 0.05, 0.085, FIT, [x, y + 0.055, z], [0, -yaw, 0]);
  const c = Math.cos(yaw);
  const n = Math.sin(yaw);
  for (const k of [-0.03, -0.01, 0.01, 0.03]) line(b, [x - n * k, y + 0.07, z + c * k], [x - n * k + c * 0.1, y + 0.11, z + c * k + n * 0.1], IRON, 0.006, 3);
}

/** Diretor de tiro: base, casa giratória e o telêmetro atravessado. */
function director(b: PartBuilder, x: number, y: number, z: number, k: number, dir = 1): void {
  cyl(b, 0.045 * k, 0.055 * k, 0.07 * k, UPPER, [x, y + 0.035 * k, z], undefined, 8);
  frustum(b, x, y + 0.07 * k, z, 0.13 * k, 0.12 * k, 0.1 * k, 0.1 * k, 0.075 * k, HOUSE, dir * 0.005);
  cyl(b, 0.014 * k, 0.014 * k, 0.24 * k, FIT, [x - dir * 0.01, y + 0.11 * k, z], [PI / 2, 0, 0], 5);
}

/** Chaminé: base, corpo largo, colar, faixa da nação e o aro escuro. */
function stack(b: PartBuilder, a: PartBuilder, x: number, y: number, top: number, r: number): V3 {
  cyl(b, r + 0.045, r + 0.055, 0.1, UPPER, [x, y + 0.05, 0], undefined, 12);
  cyl(b, r, r + 0.004, top - y - 0.03, HOUSE, [x, (y + top - 0.03) / 2, 0], undefined, 12);
  cyl(b, r + 0.024, r + 0.012, 0.03, UPPER, [x, y + (top - y) * 0.52, 0], undefined, 12);
  a.add(new THREE.CylinderGeometry(r + 0.006, r + 0.006, 0.1, 14, 1, true), WHITE, { pos: [x, top - 0.125, 0] });
  cyl(b, r + 0.008, r + 0.006, 0.04, SOOT, [x, top - 0.02, 0], undefined, 12);
  for (const s of [1, -1]) cyl(b, 0.012, 0.012, top - y - 0.12, FIT, [x - r * 0.75, (y + top - 0.12) / 2, s * (r * 0.75)], undefined, 5);
  return [x, top + 0.02, 0];
}

/** Mastro tripé: haste, pernas para a popa, plataforma, mastaréu e vergas. */
function tripod(b: PartBuilder, x: number, y: number, mid: number, top: number, k: number): void {
  cyl(b, 0.022 * k, 0.03 * k, mid - y, UPPER, [x, (y + mid) / 2, 0], undefined, 7);
  for (const s of [1, -1]) line(b, [x, mid - 0.05, s * 0.015], [x - 0.2 * k, y, s * 0.14], UPPER, 0.017 * k, 5);
  cyl(b, 0.1 * k, 0.05 * k, 0.05, EDGE, [x, mid, 0], undefined, 8);
  cyl(b, 0.05 * k, 0.055 * k, 0.07, UPPER, [x, mid + 0.055, 0], undefined, 7);
  cyl(b, 0.007, 0.016 * k, top - mid, IRON, [x, (mid + top) / 2, 0], undefined, 5);
  for (const [f, w] of [
    [0.3, 0.27],
    [0.62, 0.15],
  ] as const)
    line(b, [x + 0.01, mid + (top - mid) * f, -w * k], [x + 0.01, mid + (top - mid) * f, w * k], IRON, 0.009, 4);
}

/** Guindaste das aeronaves: coluna, lança de duas longarinas que se fecham na ponta e as travessas. */
function crane(b: PartBuilder, x: number, y: number, z: number): void {
  cyl(b, 0.032, 0.04, 0.16, EDGE, [x, y + 0.08, z], undefined, 7);
  const tip: V3 = [x + 0.56, y + 0.56, z * 1.12];
  const lo: V3 = [x + 0.03, y + 0.12, z];
  const hi: V3 = [x - 0.01, y + 0.24, z];
  line(b, lo, tip, FIT, 0.013, 4);
  line(b, hi, tip, FIT, 0.013, 4);
  for (const t of [0.2, 0.45, 0.68]) {
    const at = (p: V3, u: number): V3 => [p[0] + (tip[0] - p[0]) * u, p[1] + (tip[1] - p[1]) * u, p[2] + (tip[2] - p[2]) * u];
    line(b, at(lo, t), at(hi, t - 0.12), FIT, 0.008, 3);
  }
  line(b, tip, [tip[0], tip[1] - 0.14, tip[2]], IRON, 0.005);
  box(b, 0.03, 0.03, 0.02, IRON, [tip[0], tip[1] - 0.15, tip[2]]);
}

/** Hidroavião biplano na catapulta (nariz para +z): casco, asas, motor entre elas e cauda. */
function seaplane(b: PartBuilder, x: number, y: number, z: number): void {
  b.convex(
    [1, -1].flatMap((s): V3[] => [
      [x + s * 0.012, y + 0.05, z + 0.2],
      [x + s * 0.035, y + 0.02, z + 0.12],
      [x + s * 0.035, y + 0.09, z + 0.1],
      [x + s * 0.03, y, z - 0.02],
      [x + s * 0.012, y + 0.075, z - 0.24],
      [x + s * 0.012, y + 0.1, z - 0.24],
    ]),
    WING,
  );
  for (const [dy, w] of [
    [0.08, 0.38],
    [0.19, 0.44],
  ] as const)
    box(b, w, 0.011, 0.1, WING, [x, y + dy, z + 0.02]);
  for (const s of [1, -1]) {
    for (const k of [0.07, 0.17]) line(b, [x + s * k, y + 0.08, z + 0.02], [x + s * k, y + 0.19, z + 0.02], FIT, 0.006, 3);
    box(b, 0.025, 0.025, 0.08, WING, [x + s * 0.15, y + 0.045, z + 0.03]);
  }
  cyl(b, 0.026, 0.026, 0.11, FIT, [x, y + 0.135, z + 0.0], [PI / 2, 0, 0], 7);
  box(b, 0.01, 0.1, 0.07, WING, [x, y + 0.14, z - 0.22]);
  box(b, 0.2, 0.009, 0.06, WING, [x, y + 0.165, z - 0.22]);
}

/** Encouraçado de 1940 (frente = +x, origem na linha d'água). */
export function kingGeorgeV(): BattleshipModel & { oilFired: true; waterline: { length: number; beam: number } } {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const H = shipHull(b, LINES, { topside: SIDE, deck: TEAK });
  const D = H.deckY(0);
  const fy = (x: number) => H.deckY(x);

  // costado: cinta blindada, o filete da nação, vigias e âncoras
  hullBand(b, H, -2.2, 1.9, 0.07, 0.1, EDGE, false, 20);
  hullBand(a, H, -2.5, 2.7, 0.034, 0.06, WHITE, true, 38);
  for (let i = 0; i < 22; i++) porthole(b, H, -3.0 + i * 0.28, 0.185);
  anchor(b, H, 3.36, 0.25);
  anchor(b, H, 3.12, 0.24);

  // proa: quebra-mar em V, amarras, cabrestantes, cabeços e os paus nus
  for (const s of [1, -1]) {
    box(b, 0.014, 0.06, 0.4, UPPER, [2.62, fy(2.62) + 0.028, s * 0.18], [0, s * 0.5, 0]);
    line(b, [3.4, fy(3.4) + 0.012, s * 0.05], [2.92, fy(2.92) + 0.012, s * 0.075], IRON, 0.012, 4);
    cyl(b, 0.028, 0.036, 0.05, IRON, [2.9, fy(2.9) + 0.025, s * 0.075], undefined, 7);
    for (const x of [3.5, 2.4, -3.35]) box(b, 0.05, 0.03, 0.02, IRON, [x, fy(x) + 0.015, s * Math.max(0.04, H.beam(x) - 0.06)]);
    guard(
      b,
      Array.from({ length: 12 }, (_, i): V3 => {
        const x = -3.55 + (7.1 * i) / 11;
        return [x, fy(x), s * Math.max(0.03, H.beam(x) - 0.022)];
      }),
      0.055,
    );
  }
  for (const x of [3.12, -2.85, -3.1]) box(b, 0.1, 0.03, 0.08, ROOF, [x, fy(x) + 0.015, 0]);
  const bx = H.bowX - 0.05;
  line(b, [bx, fy(bx), 0], [bx, fy(bx) + 0.36, 0], IRON, 0.008, 4);
  const sx = H.sternX + 0.05;
  line(b, [sx, fy(sx), 0], [sx - 0.06, fy(sx) + 0.34, 0], IRON, 0.009, 4);

  // bloco de vante: casa baixa que carrega a ponte e a primeira chaminé, com os dois hangares abertos para a catapulta
  const y1 = D + 0.18;
  tower(
    b,
    [
      [0.94, 0.12],
      [0.86, 0.27],
      [-0.2, 0.3],
    ],
    0,
    D - 0.004,
    0.184,
    UPPER,
  );
  box(b, 1.0, 0.012, 0.56, ROOF, [0.3, y1 + 0.002, 0]);
  for (const s of [1, -1]) box(b, 0.01, 0.14, 0.19, RECESS, [-0.202, D + 0.075, s * 0.17]);

  // ponte: torre lisa, plataformas largas em degraus e a frente saliente com as janelas
  const body: [number, number][] = [
    [0.86, 0.13],
    [0.8, 0.2],
    [0.36, 0.2],
    [0.3, 0.13],
  ];
  const y2 = y1 + 0.25;
  const y3 = y2 + 0.18;
  tower(b, body, 0, y1, 0.25, HOUSE);
  tower(
    b,
    [
      [0.88, 0.16],
      [0.78, 0.29],
      [0.42, 0.29],
      [0.26, 0.16],
    ],
    0,
    y2,
    0.02,
    EDGE,
  );
  tower(b, body, 0, y2 + 0.02, 0.16, HOUSE);
  tower(
    b,
    [
      [0.92, 0.15],
      [0.86, 0.33],
      [0.62, 0.33],
      [0.28, 0.18],
    ],
    0,
    y3,
    0.02,
    EDGE,
  );
  const front: [number, number][] = [
    [0.96, 0.13],
    [0.92, 0.2],
    [0.56, 0.2],
  ];
  tower(b, front, 0, y3 + 0.02, 0.05, HOUSE);
  tower(g, front, 0, y3 + 0.07, 0.045, WHITE, 0.985);
  tower(b, front, 0, y3 + 0.115, 0.045, HOUSE);
  tower(b, front, 0, y3 + 0.16, 0.014, ROOF, 1.015);
  for (const s of [1, -1]) {
    // montantes das janelas, vigias e holofotes das asas da ponte
    for (const [x, z] of [
      [0.958, 0.066],
      [0.955, 0.132],
      [0.85, 0.2],
      [0.72, 0.2],
    ] as const)
      line(b, [x, y3 + 0.065, s * z], [x, y3 + 0.12, s * z], HOUSE, 0.009, 4);
    for (const x of [0.46, 0.6, 0.74]) for (const y of [y1 + 0.14, y2 + 0.1]) box(b, 0.026, 0.026, 0.008, IRON, [x, y, s * 0.2]);
    for (const x of [0.02, 0.2, 0.56, 0.72]) box(b, 0.028, 0.028, 0.008, IRON, [x, D + 0.1, s * (0.27 + ((0.86 - x) / 1.06) * 0.03 + 0.001)]);
    cyl(b, 0.034, 0.034, 0.05, FIT, [0.72, y3 + 0.07, s * 0.28], [0, 0, PI / 2], 8);
    director(b, 0.47, y3 + 0.02, s * 0.1, 0.9);
    guard(
      b,
      [
        [0.86, y3 + 0.02, s * 0.32],
        [0.64, y3 + 0.02, s * 0.32],
      ],
      0.05,
    );
    pompom(b, 0.3, y1 + 0.005, s * 0.225, s * 0.9);
    pompom(b, -0.08, y1 + 0.005, s * 0.225, s * 1.6);
  }
  director(b, 0.68, y3 + 0.174, 0, 1.15);

  // bloco de ré: casa da segunda chaminé, torre de comando de popa e os diretores
  const y4 = D + 0.16;
  tower(
    b,
    [
      [-0.64, 0.24],
      [-0.72, 0.29],
      [-1.38, 0.27],
      [-1.6, 0.13],
    ],
    0,
    D - 0.004,
    0.164,
    UPPER,
  );
  box(b, 0.68, 0.012, 0.5, ROOF, [-1.0, y4 + 0.002, 0]);
  tower(
    b,
    [
      [-1.14, 0.12],
      [-1.4, 0.15],
      [-1.54, 0.09],
    ],
    0,
    y4,
    0.14,
    HOUSE,
  );
  tower(
    b,
    [
      [-1.12, 0.15],
      [-1.4, 0.19],
      [-1.57, 0.1],
    ],
    0,
    y4 + 0.14,
    0.018,
    EDGE,
  );
  director(b, -1.46, y4 + 0.158, 0, 1, -1);
  for (const s of [1, -1]) {
    director(b, -1.2, y4 + 0.158, s * 0.09, 0.8, -1);
    for (const x of [-0.86, -1.04, -1.22]) box(b, 0.028, 0.028, 0.008, IRON, [x, D + 0.09, s * (0.29 - ((-0.72 - x) / 0.66) * 0.02 + 0.001)]);
    // lanchas sobre o bloco e baleeiras nos turcos, junto da ponte
    whaler(b, -1.02, y4 + 0.03, s * 0.2, 0.36);
    for (const x of [-1.12, -0.92]) box(b, 0.02, 0.03, 0.09, FIT, [x, y4 + 0.018, s * 0.2]);
    whaler(b, 0.86, D + 0.1, s * 0.41, 0.38);
    for (const x of [0.74, 0.98]) davit(b, x, D, s * 0.33, s);
  }

  // chaminés, mastros e guindastes
  const fTop = D + 0.84;
  const funnels = [stack(b, a, 0.04, y1, fTop, 0.115), stack(b, a, -0.8, y4, fTop - 0.02, 0.105)];
  tripod(b, 0.25, y1, D + 1.12, D + 1.64, 1.1);
  tripod(b, -1.3, y4 + 0.15, D + 0.94, D + 1.4, 0.9);
  for (const s of [1, -1]) {
    crane(b, -0.62, y4, s * 0.21);
    line(b, [0.25, D + 1.44, s * 0.12], [-1.3, D + 1.225, s * 0.1], IRON, 0.0035);
  }

  // catapulta atravessada no convés, com o hidroavião
  for (const s of [1, -1]) box(b, 0.022, 0.035, 1.06, FIT, [-0.41 + s * 0.045, D + 0.022, 0]);
  for (let i = -3; i <= 3; i++) box(b, 0.1, 0.012, 0.02, FIT, [-0.41, D + 0.03, i * 0.15]);
  box(b, 0.09, 0.05, 0.12, EDGE, [-0.41, D + 0.06, 0.06]);
  seaplane(b, -0.41, D + 0.085, 0.06);

  // oito torres duplas secundárias: as de fora no convés, as de dentro um degrau acima
  for (const s of [1, -1]) {
    secondary(b, 0.47, D, D + 0.03, s * 0.42, 1);
    secondary(b, 0.14, D, D + 0.15, s * 0.42, 1);
    secondary(b, -0.9, D, D + 0.15, s * 0.42, -1);
    secondary(b, -1.23, D, D + 0.03, s * 0.42, -1);
  }

  // barbetas das três torres principais
  const by = { a: fy(1.78) + 0.045, b: D + 0.225, y: fy(-2.02) + 0.045 };
  for (const [x, y, r] of [
    [1.78, by.a, 0.215],
    [1.21, by.b, 0.17],
    [-2.02, by.y, 0.215],
  ] as const)
    cyl(b, r, r + 0.005, y - fy(x) + 0.02, HULL, [x, (y + fy(x) - 0.02) / 2, 0], undefined, 14);

  // quatro hélices e o leme
  for (const s of [1, -1])
    for (const [x, z] of [
      [-2.75, 0.24],
      [-3.0, 0.1],
    ] as const) {
      cyl(b, 0.075, 0.075, 0.012, BRASS, [x, -0.2, s * z], [0, 0, PI / 2], 6);
      line(b, [x, -0.2, s * z], [x + 0.4, -0.17, s * z], RED, 0.012, 4);
    }
  box(b, 0.16, 0.2, 0.025, RED, [-3.2, -0.15, 0]);

  const quad = turret(0.235, 0.52, [0.147, 0.049, -0.049, -0.147]);
  const twin = turret(0.175, 0.4, [0.055, -0.055]);
  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [2.4, by.a + 0.09, 0],
    navLights: navLights([0.25, D + 1.65, 0], 0.72, y3 + 0.05, 0.34, [sx, fy(sx) + 0.06, 0]),
    funnels,
    oilFired: true,
    waterline: { length: LINES.L, beam: LINES.B },
    battery: {
      ...quad,
      second: twin,
      gunPivot: [0.06, 0.088, 0],
      elev: { rest: 0.03, fire: 0.2 },
      recoil: 0.1,
      slew: 1.5,
      mounts: [
        { at: [1.78, by.a, 0], rest: 0, min: -2.45, max: 2.45 },
        { at: [1.21, by.b, 0], rest: 0, min: -2.35, max: 2.35, second: true },
        { at: [-2.02, by.y, 0], rest: PI, min: PI - 2.35, max: PI + 2.35 },
      ],
    } satisfies MainBattery,
  };
}
