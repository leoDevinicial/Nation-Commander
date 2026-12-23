import * as THREE from 'three';
import { anchor, davit, guard, porthole, tubeX, whaler, type BattleshipModel, type MainBattery } from './epochBattleship.ts';
import { layers, type PartBuilder } from './kit.ts';
import { bridgeWindows, done, navLights } from './naval.ts';
import { canvas, deckPaint, frustum, hullBand, hullPaint, line, shipHull, steel, type Lines, type V3 } from './navalKit.ts';
import { box, cyl } from './soldierPrims.ts';

/**
 * Contratorpedeiro da Primeira Grande Guerra (23/12, `docs/VEICULOS_EPOCA.md`): classe Wickes, dos Estados Unidos.
 * Casco estreito de convés corrido (sem degrau da proa à popa), quatro chaminés finas em fila, quatro canhões de
 * 4 polegadas (proa, um em cada bordo sobre a casa do meio e um sobre a casa de ré), quatro reparos triplos de torpedo
 * e, na popa, o lançador em Y e os trilhos das cargas de profundidade.
 *
 * Igual para todos os países: a cor da nação fica na faixa das chaminés, na lona do passadiço, no teto dos escudos e num
 * filete do costado. Sem bandeira, número nem símbolo.
 */
const PI = Math.PI;
const SIDE = '#79818a';
const HULL = hullPaint(SIDE);
const UPPER = hullPaint('#868e96');
const HOUSE = hullPaint('#919aa1');
const DECK = '#5b6166';
const ROOF = deckPaint('#646b70');
const IRON = steel('#34373b');
const FIT = steel('#50555a');
const SOOT = hullPaint('#1f2022');
const DRUM = steel('#3f4a45');
const RAFT = canvas('#b9b2a0');
const WHITE = '#ffffff';

/** Canhão de 4 polegadas em pedestal, com escudo aberto atrás. */
function fourInch(mounts: MainBattery['mounts']): MainBattery {
  const l = layers();
  const { body: b, accent: a } = l;
  cyl(b, 0.035, 0.05, 0.075, FIT, [0, 0.037, 0], undefined, 8);
  // escudo: frente inclinada em duas chapas e abas laterais
  for (const s of [1, -1]) {
    box(b, 0.012, 0.13, 0.075, HOUSE, [0.052, 0.105, s * 0.058], [0, s * -0.22, 0.16]);
    box(b, 0.085, 0.115, 0.012, HOUSE, [0.0, 0.1, s * 0.1], [0, s * 0.12, 0]);
  }
  box(b, 0.05, 0.035, 0.07, FIT, [-0.03, 0.09, 0]);
  a.add(new THREE.BoxGeometry(0.075, 0.01, 0.19), WHITE, { pos: [0.005, 0.166, 0] });
  const g = layers();
  tubeX(g.body, -0.1, 0.1, 0.022, 0.02, FIT, 0, 0, 7);
  tubeX(g.body, 0.09, 0.36, 0.015, 0.0105, HOUSE, 0, 0, 6);
  tubeX(g.body, 0.35, 0.37, 0.013, 0.013, IRON, 0, 0, 6);
  return { house: done(l), guns: done(g), gunPivot: [0.02, 0.105, 0], muzzles: [[0.38, 0, 0]], elev: { rest: 0.03, fire: 0.24 }, recoil: 0.06, slew: 2.4, mounts };
}

/** Reparo triplo de torpedo, girado para fora. */
function tripleTubes(b: PartBuilder, x: number, y: number, z: number, yaw: number): void {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const at = (dx: number, dz: number, dy: number): V3 => [x + dx * c - dz * s, y + dy, z + dx * s + dz * c];
  cyl(b, 0.075, 0.085, 0.03, FIT, [x, y + 0.015, z], undefined, 10);
  for (const [dz, dy] of [
    [-0.042, 0.052],
    [0, 0.06],
    [0.042, 0.052],
  ] as const) {
    line(b, at(-0.165, dz, dy), at(0.165, dz, dy), HOUSE, 0.02, 7);
    line(b, at(0.165, dz, dy), at(0.177, dz, dy), IRON, 0.022, 7);
    line(b, at(-0.177, dz, dy), at(-0.165, dz, dy), IRON, 0.022, 7);
  }
  for (const dx of [-0.1, 0.1]) line(b, at(dx, -0.066, 0.062), at(dx, 0.066, 0.062), FIT, 0.012, 4);
}

/** Chaminé fina e reta: base, corpo, faixa da nação e topo preto. */
function stack(b: PartBuilder, a: PartBuilder, x: number, y: number, top: number): V3 {
  const r = 0.066;
  cyl(b, r + 0.01, r + 0.022, 0.05, UPPER, [x, y + 0.025, 0], undefined, 10);
  cyl(b, r, r, top - y - 0.05, UPPER, [x, (y + top - 0.05) / 2, 0], undefined, 10);
  a.add(new THREE.CylinderGeometry(r + 0.005, r + 0.005, 0.1, 10, 1, true), WHITE, { pos: [x, top - 0.14, 0] });
  cyl(b, r + 0.006, r + 0.003, 0.07, SOOT, [x, top - 0.035, 0], undefined, 10);
  line(b, [x - r - 0.012, y, 0], [x - r - 0.012, top - 0.03, 0], FIT, 0.008, 4);
  return [x, top + 0.02, 0];
}

/** Carga de profundidade: tambor deitado no eixo z. */
const drum = (b: PartBuilder, x: number, y: number, z: number, len = 0.075) => cyl(b, 0.03, 0.03, len, DRUM, [x, y, z], [PI / 2, 0, 0], 8);

/** Contratorpedeiro de 1918 (frente = +x, origem na linha d'água). */
export function wickes(): BattleshipModel & { oilFired: true } {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 4.7,
    B: 0.52,
    D: 0.21,
    T: 0.17,
    bow: 0.46,
    bowFull: 1.75,
    flare: 0.6,
    rake: 0.1,
    sheerFwd: 0.13,
    stern: 0.3,
    transom: 0.12,
    sternDeck: 0.42,
    sternRake: 0.1,
    flat: 0.6,
    cutup: 0.5,
  };
  const H = shipHull(b, lines, { topside: SIDE, deck: DECK });
  const fy = (x: number) => H.deckY(x);
  const D = fy(0);

  // costado: filete da nação, vigias só na proa e na popa (no meio ficam as caldeiras e máquinas) e âncoras
  hullBand(a, H, -1.08, 0.86, 0.062, 0.084, WHITE, true, 20);
  for (let i = 0; i < 6; i++) porthole(b, H, 0.98 + i * 0.16, 0.165);
  for (let i = 0; i < 4; i++) porthole(b, H, -1.7 + i * 0.17, 0.15);
  anchor(b, H, 2.02, 0.26, 0.62);

  // convés de proa: quebra-mar em V, amarras e cabrestante
  for (const s of [1, -1]) {
    box(b, 0.012, 0.05, 0.17, UPPER, [1.6, fy(1.6) + 0.025, s * 0.07], [0, s * 0.5, 0]);
    line(b, [2.1, fy(2.1) + 0.01, s * 0.03], [1.78, fy(1.78) + 0.01, s * 0.04], IRON, 0.008, 4);
    for (const x of [2.14, -2.06]) box(b, 0.04, 0.022, 0.016, IRON, [x, fy(x) + 0.011, s * 0.045]);
    const n = 10;
    guard(
      b,
      Array.from({ length: n + 1 }, (_, i): V3 => {
        const x = -2.0 + (4.15 * i) / n;
        return [x, fy(x), s * Math.max(0.025, H.beam(x) - 0.02)];
      }),
      0.05,
    );
  }
  cyl(b, 0.022, 0.028, 0.045, IRON, [1.75, fy(1.75) + 0.022, 0], undefined, 7);

  // passadiço: casa de cartas, plataforma com asas, lona na cor da nação e a cabine envidraçada
  const by = fy(0.98);
  frustum(b, 1.02, by - 0.01, 0, 0.46, 0.27, 0.43, 0.25, 0.17, UPPER);
  for (const s of [1, -1]) for (const x of [0.9, 1.06]) box(g, 0.035, 0.03, 0.008, WHITE, [x, by + 0.1, s * 0.134]);
  const py = by + 0.17;
  box(b, 0.34, 0.016, 0.44, HULL, [1.04, py, 0]);
  frustum(b, 1.05, py + 0.008, 0, 0.25, 0.27, 0.23, 0.25, 0.125, HOUSE);
  bridgeWindows(g, 1.172, py + 0.09, 0.26, 0.15, 0, 0);
  box(b, 0.29, 0.014, 0.31, ROOF, [1.05, py + 0.14, 0]);
  for (const s of [1, -1]) {
    // lona do passadiço nas asas
    a.add(new THREE.BoxGeometry(0.3, 0.06, 0.01), WHITE, { pos: [1.04, py + 0.04, s * 0.217] });
    a.add(new THREE.BoxGeometry(0.01, 0.06, 0.075), WHITE, { pos: [1.2, py + 0.04, s * 0.18] });
    guard(b, [
      [1.17, py + 0.147, s * 0.13],
      [0.93, py + 0.147, s * 0.13],
    ]);
  }
  // telêmetro sobre o teto
  cyl(b, 0.02, 0.026, 0.045, FIT, [1.08, py + 0.165, 0], undefined, 6);
  line(b, [1.08, py + 0.195, -0.075], [1.08, py + 0.195, 0.075], FIT, 0.012, 5);

  // mastro de vante com o cesto da gávea e a verga
  const MX = 0.82;
  const mTop = D + 1.42;
  cyl(b, 0.009, 0.02, mTop - by, FIT, [MX, (by + mTop) / 2, 0], undefined, 6);
  cyl(b, 0.05, 0.036, 0.055, HULL, [MX, D + 0.88, 0], undefined, 8);
  line(b, [MX, D + 1.12, -0.2], [MX, D + 1.12, 0.2], IRON, 0.007, 4);

  // quatro chaminés em fila, com ventiladores entre elas
  const top = D + 0.6;
  const funnels = [0.6, 0.31, 0.02, -0.27].map((x) => stack(b, a, x, D, top));
  box(b, 1.08, 0.035, 0.2, UPPER, [0.165, D + 0.017, 0]);
  for (const x of [0.455, 0.165, -0.125])
    for (const s of [1, -1]) {
      cyl(b, 0.015, 0.015, 0.08, UPPER, [x, D + 0.07, s * 0.055], undefined, 6);
      b.sphere(0.024, UPPER, [x + 0.008, D + 0.12, s * 0.055], undefined, 6);
    }
  // baleeiras nos turcos, dos dois lados das chaminés da frente
  for (const s of [1, -1]) {
    whaler(b, 0.44, D + 0.12, s * 0.215, 0.34);
    for (const x of [0.32, 0.56]) davit(b, x, D, s * 0.15, s);
  }

  // casa do meio (cozinha), com um canhão em cada bordo no teto
  frustum(b, -0.62, D - 0.005, 0, 0.42, 0.36, 0.41, 0.35, 0.15, UPPER);
  box(b, 0.46, 0.014, 0.46, ROOF, [-0.62, D + 0.15, 0]);
  for (const s of [1, -1]) {
    for (const x of [-0.72, -0.54]) box(g, 0.035, 0.03, 0.008, WHITE, [x, D + 0.09, s * 0.181]);
    line(b, [-0.6, D + 0.145, s * 0.2], [-0.6, D, s * 0.225], FIT, 0.009, 4);
  }

  // torpedos: dois reparos triplos em cada bordo
  for (const s of [1, -1]) {
    tripleTubes(b, -1.02, D, s * 0.13, s * 0.14);
    tripleTubes(b, -1.41, fy(-1.41), s * 0.12, s * -0.14);
  }
  // torre do holofote, entre os reparos
  for (const s of [1, -1]) line(b, [-1.22, D, s * 0.045], [-1.22, D + 0.34, s * 0.02], FIT, 0.008, 4);
  box(b, 0.1, 0.012, 0.1, HULL, [-1.22, D + 0.345, 0]);
  cyl(b, 0.04, 0.04, 0.055, FIT, [-1.22, D + 0.4, 0], [0, 0, PI / 2], 8);
  box(g, 0.006, 0.05, 0.05, WHITE, [-1.19, D + 0.4, 0]);

  // casa de ré com o quarto canhão no teto, balsas e o mastro grande
  const ay = fy(-1.72);
  frustum(b, -1.72, ay - 0.005, 0, 0.3, 0.2, 0.29, 0.19, 0.13, UPPER);
  box(b, 0.33, 0.014, 0.25, ROOF, [-1.72, ay + 0.13, 0]);
  const m2 = D + 0.95;
  cyl(b, 0.007, 0.014, m2 - D, FIT, [-1.52, (D + m2) / 2, 0], undefined, 5);
  for (const s of [1, -1]) {
    // balsas deitadas sobre a casa do meio, à frente e atrás dos canhões
    box(b, 0.075, 0.028, 0.18, RAFT, [-0.62 + s * 0.165, D + 0.171, 0]);
    // antena entre os mastros e um brandal por bordo
    line(b, [MX, D + 1.12, s * 0.12], [-1.52, m2 - 0.04, s * 0.02], IRON, 0.003);
    line(b, [MX, D + 1.1, 0], [0.7, D, s * 0.2], IRON, 0.003);
  }

  // popa: lançador em Y no eixo e dois trilhos de cargas de profundidade que chegam à borda
  const yx = -1.93;
  const yy = fy(yx);
  cyl(b, 0.022, 0.03, 0.05, FIT, [yx, yy + 0.025, 0], undefined, 7);
  for (const s of [1, -1]) {
    line(b, [yx, yy + 0.04, 0], [yx, yy + 0.12, s * 0.075], FIT, 0.018, 6);
    cyl(b, 0.03, 0.03, 0.08, DRUM, [yx, yy + 0.145, s * 0.092], [0, 0, PI / 2], 8);
    for (const dz of [-0.03, 0.03]) line(b, [-2.03, fy(-2.03) + 0.045, s * 0.085 + dz], [-2.4, fy(-2.34) + 0.025, s * 0.075 + dz], FIT, 0.008, 4);
    for (let i = 0; i < 4; i++) drum(b, -2.08 - i * 0.068, fy(-2.1) + 0.078 - i * 0.004, s * 0.08, 0.07);
  }
  const sx = H.sternX + 0.06;

  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [1.78, fy(1.4) + 0.12, 0],
    navLights: navLights([MX, mTop, 0], 1.04, py + 0.05, 0.23, [sx, fy(sx) + 0.05, 0]),
    funnels,
    oilFired: true,
    battery: fourInch([
      { at: [1.42, fy(1.42), 0], rest: 0, min: -2.4, max: 2.4 },
      { at: [-0.62, D + 0.155, 0.135], rest: -0.25, min: -PI + 0.15, max: -0.05 },
      { at: [-0.62, D + 0.155, -0.135], rest: 0.25, min: 0.05, max: PI - 0.15 },
      { at: [-1.75, ay + 0.137, 0], rest: PI, min: PI - 2.4, max: PI + 2.4 },
    ]),
  };
}
