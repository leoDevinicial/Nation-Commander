import { layers, modelDetail, type PartBuilder } from './kit.ts';
import { box, cyl } from './soldierPrims.ts';
import { canvas, deckPaint, frustum, hullBand, hullLathe, hullPaint, line, shipHull, smoothProfile, steel, type V3 } from './navalKit.ts';
import { done, navLights, type ShipModel } from './naval.ts';

/**
 * Submarino da Primeira Grande Guerra (23/12, `docs/VEICULOS_EPOCA.md`): o U-35 (Tipo U 31, 1914). É um barco que
 * mergulha, não um charuto: casco duplo de seção oval com os tanques nos flancos, e por cima dele uma obra morta
 * estreita, de proa em lâmina, com convés corrido e furos de alagamento. Torre pequena e redonda com a ponte aberta
 * atrás de um resguardo de lona, dois periscópios, um canhão de convés à frente, mastros de rádio deitados no convés
 * e cabos da proa à popa. Dois tubos na proa e dois na popa, dois hélices.
 *
 * Igual para todos os países: a cor da nação fica na lona da ponte e numa faixa no convés. Sem número nem símbolo.
 */

const PI = Math.PI;
const TANK = hullPaint('#5d6468');
const SIDE = '#6d7478';
const DECK = '#4c4f4e';
const PLANK = deckPaint('#5a5c58');
const TOWER = hullPaint('#737a7e');
const KEEL = '#3b3f42';
const IRON = steel('#33363a');
const FIT = steel('#4d5256');
const RECESS = hullPaint('#1f2224');
const LONA = canvas('#c9c1aa');
const BRASS = steel('#9a7a3c');
const WHITE = '#ffffff';

const LEN = 3.6;
const HALF = LEN / 2;
const TOWER_X = 0.16;

/** Contorno oval (torre, resguardo): `n` pontos com meia largura x `a` e z `c`, um pouco mais fino atrás. */
const oval = (x: number, a: number, c: number, n: number): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const t = (i / n) * PI * 2;
    const back = Math.cos(t) < 0 ? 1.3 : 1;
    return [x + Math.cos(t) * a * back, Math.sin(t) * c];
  });

/** Tronco oval entre duas alturas. */
function drum(b: PartBuilder, x: number, y0: number, y1: number, a: number, c: number, color: string, top = 1): void {
  const n = modelDetail() === 'standard' ? 14 : 22;
  b.convex(
    [...oval(x, a, c, n).map(([px, pz]): V3 => [px, y0, pz]), ...oval(x, a * top, c * top, n).map(([px, pz]): V3 => [px, y1, pz])],
    color,
  );
}

/** Parede em volta da ponte (aberta por cima): lona presa em balaústres, com vão atrás. */
function dodger(b: PartBuilder, x: number, y: number, h: number, a: number, c: number, color: string, open: number): void {
  const n = 18;
  const pts = oval(x, a, c, n);
  for (let i = 0; i < n; i++) {
    const mid = ((i + 0.5) / n) * PI * 2;
    if (Math.abs(mid - PI) < open) continue;
    const p = pts[i]!;
    const q = pts[(i + 1) % n]!;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    box(b, len * 1.06, h, 0.012, color, [(p[0] + q[0]) / 2, y + h / 2, (p[1] + q[1]) / 2], [0, -Math.atan2(q[1] - p[1], q[0] - p[0]), 0]);
  }
}

/** Canhão de convés em reparo de pedestal, com o freio por cima do cano e os apoios de ombro. */
function deckGun(b: PartBuilder, x: number, y: number): void {
  cyl(b, 0.05, 0.075, 0.05, FIT, [x, y + 0.025, 0], undefined, 10);
  cyl(b, 0.028, 0.04, 0.09, FIT, [x, y + 0.09, 0], undefined, 8);
  for (const s of [1, -1]) box(b, 0.07, 0.075, 0.012, FIT, [x, y + 0.155, s * 0.034]);
  const tilt = 0.06;
  const at = (d: number, up = 0): V3 => [x + d * Math.cos(tilt) - up * Math.sin(tilt), y + 0.17 + d * Math.sin(tilt) + up * Math.cos(tilt), 0];
  const tube = (d0: number, d1: number, r0: number, r1: number, c: string, up = 0) => cyl(b, r1, r0, d1 - d0, c, at((d0 + d1) / 2, up), [0, 0, tilt - PI / 2], 8);
  tube(-0.13, -0.05, 0.03, 0.03, IRON);
  tube(-0.06, 0.13, 0.026, 0.022, IRON);
  tube(0.12, 0.47, 0.018, 0.013, IRON);
  tube(0.455, 0.48, 0.017, 0.017, IRON);
  tube(-0.04, 0.17, 0.013, 0.013, FIT, 0.036);
  // volantes e apoio de ombro do apontador, um de cada lado
  for (const s of [1, -1]) {
    cyl(b, 0.026, 0.026, 0.008, BRASS, [x - 0.02, y + 0.15, s * 0.06], [PI / 2, 0, 0], 8);
    line(b, [x - 0.03, y + 0.165, s * 0.04], [x - 0.13, y + 0.15, s * 0.065], IRON, 0.007, 4);
  }
}

/** Hélice de três pás na ponta do eixo. */
function screw(b: PartBuilder, x: number, y: number, z: number): void {
  cyl(b, 0.012, 0.018, 0.06, BRASS, [x, y, z], [0, 0, PI / 2], 6);
  for (let i = 0; i < 3; i++) {
    const t = (i / 3) * PI * 2 + 0.4;
    box(b, 0.012, 0.075, 0.04, BRASS, [x, y + Math.cos(t) * 0.042, z + Math.sin(t) * 0.042], [t, 0.45, 0]);
  }
}

/** Escotilha redonda com a tampa e a dobradiça. */
function hatch(b: PartBuilder, x: number, y: number): void {
  cyl(b, 0.042, 0.046, 0.022, FIT, [x, y + 0.01, 0], undefined, 10);
  box(b, 0.03, 0.014, 0.03, IRON, [x - 0.045, y + 0.012, 0]);
}

export function u35(): ShipModel {
  const l = layers();
  const { body: b, accent: a } = l;
  const fine = modelDetail() !== 'standard';

  // casco duplo: oval, com os tanques dando a boca maior a meia-nau e as pontas afinando
  hullLathe(
    b,
    smoothProfile(
      [
        [-HALF + 0.12, 0],
        [-HALF + 0.28, 0.05],
        [-HALF + 0.75, 0.135],
        [-0.55, 0.215],
        [0.1, 0.23],
        [0.7, 0.21],
        [HALF - 0.6, 0.14],
        [HALF - 0.22, 0.06],
        [HALF - 0.06, 0],
      ],
      4,
    ),
    TANK,
    [0, -0.05, 0],
    16,
    0.84,
  );

  // obra morta: estreita, proa em lâmina que sobe um pouco, popa baixa e fina
  const H = shipHull(
    b,
    {
      L: LEN,
      B: 0.25,
      D: 0.185,
      T: 0.2,
      bow: 0.42,
      bowFull: 1.7,
      flare: 0.5,
      rake: 0.03,
      sheerFwd: 0.075,
      sheerAft: -0.03,
      stern: 0.42,
      transom: 0.1,
      sternDeck: 0.18,
      sternRake: 0.05,
      flat: 0.2,
      cutup: 0.45,
    },
    { topside: SIDE, deck: DECK, antifoul: KEEL, boot: '#5d6468' },
  );
  const y = (x: number) => H.deckY(x);
  // tabuado corrido no meio do convés
  for (let i = 0; i < 9; i++) {
    const x0 = -1.35 + i * 0.32;
    const x1 = x0 + 0.29;
    const xm = (x0 + x1) / 2;
    box(b, x1 - x0, 0.008, Math.max(0.03, H.beam(xm) * 1.35), PLANK, [xm, y(xm) + 0.007, 0], [0, 0, Math.atan2(y(x1) - y(x0), x1 - x0)]);
  }
  // furos de alagamento: rasgos em fila nos dois bordos
  const holes = fine ? 24 : 16;
  for (let i = 0; i < holes; i++) {
    const x = -1.25 + (i * 2.65) / (holes - 1);
    hullBand(b, H, x - 0.027, x + 0.027, 0.1, 0.122, RECESS, false, 1);
  }

  // torre: tambor oval baixo, com degrau na base, vigias e a ponte aberta em cima
  const ty = y(TOWER_X);
  drum(b, TOWER_X, ty - 0.02, ty + 0.05, 0.25, 0.118, TOWER, 0.94);
  drum(b, TOWER_X, ty + 0.04, ty + 0.21, 0.165, 0.1, TOWER, 0.97);
  drum(b, TOWER_X - 0.01, ty + 0.205, ty + 0.225, 0.2, 0.115, FIT);
  for (const s of [1, -1])
    for (const [dx, dz] of [
      [0.12, 0.071],
      [0.04, 0.099],
    ] as const)
      cyl(b, 0.014, 0.014, 0.012, RECESS, [TOWER_X + dx, ty + 0.15, s * dz], [PI / 2, 0, s * (dx > 0.1 ? -0.75 : -0.15)], 8);
  const by = ty + 0.225;
  dodger(a, TOWER_X - 0.005, by, 0.085, 0.185, 0.106, WHITE, 0.75);
  dodger(b, TOWER_X - 0.005, by + 0.083, 0.016, 0.189, 0.11, LONA, 0.75);
  // na ponte: agulha, roda do leme e a escotilha da torre
  cyl(b, 0.014, 0.02, 0.075, BRASS, [TOWER_X + 0.11, by + 0.037, 0], undefined, 7);
  cyl(b, 0.04, 0.043, 0.016, IRON, [TOWER_X - 0.12, by + 0.008, 0], undefined, 9);
  // periscópios: o de ataque, fino, e o de observação, com a cabeça maior
  for (const [dx, h, r] of [
    [0.03, 0.5, 0.013],
    [-0.055, 0.4, 0.016],
  ] as const) {
    cyl(b, 0.024, 0.027, 0.13, FIT, [TOWER_X + dx, by + 0.065, 0], undefined, 8);
    cyl(b, r, r, h, IRON, [TOWER_X + dx, by + h / 2, 0], undefined, 7);
    box(b, 0.034, 0.036, 0.028, IRON, [TOWER_X + dx + 0.006, by + h, 0]);
  }

  // convés: canhão à frente, escotilhas, cabrestante, cunhos e os dois mastros de rádio deitados
  deckGun(b, 0.66, y(0.66));
  for (const x of [1.08, -0.42, -0.95]) hatch(b, x, y(x));
  cyl(b, 0.026, 0.03, 0.04, FIT, [1.34, y(1.34) + 0.02, 0], undefined, 8);
  for (const x of [1.24, 0.42, -0.7, -1.3]) for (const s of [1, -1]) box(b, 0.045, 0.02, 0.014, IRON, [x, y(x) + 0.012, s * H.beam(x) * 0.82]);
  for (const s of [1, -1]) {
    const x0 = -0.2;
    const x1 = -1.12;
    line(b, [x0, y(x0) + 0.028, s * 0.082], [x1, y(x1) + 0.028, s * 0.062], FIT, 0.012, 6);
    for (const x of [-0.25, -1.05]) box(b, 0.022, 0.03, 0.03, IRON, [x, y(x) + 0.014, s * (0.062 + ((x - x1) / (x0 - x1)) * 0.02)]);
  }
  // ventilador e escapes dos motores atrás da torre
  cyl(b, 0.02, 0.024, 0.09, FIT, [-0.22, y(-0.22) + 0.045, 0], undefined, 7);
  frustum(b, -0.62, y(-0.62) - 0.005, 0, 0.16, 0.08, 0.13, 0.06, 0.035, TOWER);

  // cabos da proa à popa, por cima da torre, para as redes não prenderem no barco
  const post: V3 = [TOWER_X - 0.24, ty + 0.34, 0];
  cyl(b, 0.008, 0.011, 0.34, FIT, [post[0], ty + 0.17, 0], undefined, 5);
  // na proa são dois, abertos, para passar dos dois lados do cano do canhão
  for (const s of [1, -1]) line(b, [HALF - 0.08, y(HALF - 0.08) + 0.01, 0], [TOWER_X + 0.08, by + 0.1, s * 0.108], IRON, 0.005, 3);
  line(b, post, [-HALF + 0.12, y(-HALF + 0.12) + 0.01, 0], IRON, 0.005, 3);

  // tubos: dois na proa e dois na popa, com as portas rentes ao casco
  for (const s of [1, -1]) {
    cyl(b, 0.034, 0.034, 0.05, RECESS, [HALF - 0.27, -0.07, s * 0.052], [0, s * 0.14, -PI / 2], 9);
    cyl(b, 0.03, 0.03, 0.05, RECESS, [-HALF + 0.36, -0.035, s * 0.045], [0, 0, PI / 2], 9);
    // lemes de profundidade da proa e da popa, eixos e hélices
    box(b, 0.17, 0.014, 0.17, TOWER, [HALF - 0.52, -0.03, s * 0.2]);
    box(b, 0.15, 0.014, 0.17, TOWER, [-HALF + 0.24, -0.09, s * 0.12]);
    line(b, [-1.05, -0.12, s * 0.1], [-HALF + 0.4, -0.13, s * 0.1], FIT, 0.012, 5);
    screw(b, -HALF + 0.38, -0.13, s * 0.1);
  }
  box(b, 0.13, 0.16, 0.018, TOWER, [-HALF + 0.05, -0.09, 0]);

  // faixa da nação no convés, atrás do canhão
  box(a, 0.09, 0.008, H.beam(0.93) * 1.96, WHITE, [0.93, y(0.93) + 0.013, 0]);

  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [HALF, 0, 0],
    navLights: navLights([TOWER_X - 0.24, ty + 0.36, 0], TOWER_X, ty + 0.17, 0.11, [-HALF + 0.3, y(-HALF + 0.3) + 0.04, 0]),
  };
}

