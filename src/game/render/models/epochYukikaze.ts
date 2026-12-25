import * as THREE from 'three';
import { anchor, davit, guard, porthole, tubeX, whaler, type BattleshipModel, type MainBattery } from './epochBattleship.ts';
import { layers, type PartBuilder } from './kit.ts';
import { done, navLights } from './naval.ts';
import { canvas, deckPaint, frustum, hullBand, hullPaint, line, shipHull, steel, type HullShape, type Lines, type V3 } from './navalKit.ts';
import { box, cyl } from './soldierPrims.ts';

/**
 * Contratorpedeiro da Segunda Grande Guerra (25/12, `docs/VEICULOS_EPOCA.md`), pelas seis imagens do responsável: o
 * Yukikaze, da classe Kagero. Casco comprido de proa lançada, com o castelo de proa que desce em curva atrás da ponte,
 * três torres duplas fechadas (uma na proa e duas na popa, a de cima atirando por sobre a de baixo), ponte alta em
 * andares, mastros em tripé, duas chaminés inclinadas de topo preto e dois reparos quádruplos de torpedo com escudo.
 *
 * Igual para todos os países: a cor da nação fica no teto das torres, na faixa das chaminés, na lona da ponte e num
 * filete do costado. Sem bandeira, letreiro nem símbolo.
 */
const PI = Math.PI;
const SIDE = '#69727a';
const HULL = hullPaint(SIDE);
const UPPER = hullPaint('#757e86');
const HOUSE = hullPaint('#808991');
const LINO = '#80603f';
const PLATE = deckPaint('#6a7177');
const IRON = steel('#34373b');
const FIT = steel('#50555a');
const SOOT = hullPaint('#1f2022');
const DRUM = steel('#3b4247');
const BAG = canvas('#e2ddcf');
const BRASS = steel('#a98a45');
const RED = hullPaint('#7a2b24');
const WHITE = '#ffffff';

/** Castelo de proa: onde começa, o comprimento da descida e a altura sobre o convés corrido. */
export interface Forecastle {
  x: number;
  ramp: number;
  h: number;
  side: string;
  deck: string;
}
const FORE: Forecastle = { x: 0.92, ramp: 0.2, h: 0.14, side: HULL, deck: deckPaint(LINO) };
const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/** Bloco de frente em quina, plano simétrico (só o bordo +z, da proa para a popa). */
export function tower(b: PartBuilder, plan: [number, number][], x: number, y: number, h: number, color: string, top = 1): void {
  b.convex(
    plan.flatMap(([px, pz]): V3[] =>
      [1, -1].flatMap((s): V3[] => [
        [x + px, y, s * pz],
        [x + px * top, y + h, s * pz * top],
      ]),
    ),
    color,
  );
}

/** Levanta o castelo de proa sobre a borda do casco e devolve o casco com o convés novo. */
export function forecastle(b: PartBuilder, H: HullShape, fore: Forecastle): HullShape {
  const last = H.stations.at(-1)!;
  const rise = (x: number) => fore.h * smooth((x - fore.x) / fore.ramp);
  const flare = (x: number) => {
    const t = Math.min(1, Math.max(0, (x - fore.x) / (last.x - fore.x)));
    return 0.14 * t * (1 - t);
  };
  const lead = (x: number) => {
    const st = H.stations;
    const i = Math.max(
      1,
      st.findIndex((s) => s.x >= x),
    );
    const p = st[i - 1]!;
    const q = st[i]!;
    return p.dx + ((q.dx - p.dx) * (x - p.x)) / (q.x - p.x || 1);
  };
  const xs: number[] = [];
  for (let i = 0; i <= 5; i++) xs.push(fore.x + (fore.ramp * i) / 5);
  const n = 12;
  for (let i = 1; i <= n; i++) xs.push(fore.x + fore.ramp + (last.x - fore.x - fore.ramp) * Math.pow(i / n, 0.85));
  const topAt = (x: number): V3 => {
    const t = Math.max(0, (x - fore.x) / (last.x - fore.x));
    return [x + lead(x) + 0.07 * t * t * t, H.deckY(x) + rise(x), H.beam(x) + flare(x)];
  };
  const mesh = (rows: V3[][], color: string) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
    const w = rows[0]!.length;
    const idx: number[] = [];
    for (let i = 0; i < rows.length - 1; i++)
      for (let k = 0; k < w - 1; k++) idx.push(i * w + k, (i + 1) * w + k, (i + 1) * w + k + 1, i * w + k, (i + 1) * w + k + 1, i * w + k + 1);
    g.setIndex(idx);
    g.computeVertexNormals();
    b.add(g.toNonIndexed(), color);
  };
  const low = (x: number): V3 => [x + lead(x), H.deckY(x) - 0.004, H.beam(x) + 0.001];
  mesh(
    xs.map((x) => [low(x), topAt(x)]),
    fore.side,
  );
  const flip = ([x, y, z]: V3): V3 => [x, y, -z];
  mesh(
    xs.map((x) => [flip(topAt(x)), flip(low(x))]),
    fore.side,
  );
  mesh(
    xs.map((x) => [topAt(x), flip(topAt(x))]),
    fore.deck,
  );
  return {
    ...H,
    deckY: (x) => H.deckY(x) + rise(x),
    beam: (x) => H.beam(x) + flare(x) * smooth((x - fore.x) / fore.ramp),
    sideZ: (x, y) => {
      // a proa avança com a altura: o costado em x vem da estação que ficou para trás
      const u = x - lead(x) * Math.min(1, y / H.deckY(x));
      const d = H.deckY(u);
      return y <= d || rise(u) < 1e-4 ? H.sideZ(u, y) : H.beam(u) + flare(u) * Math.min(1, (y - d) / rise(u));
    },
    bowX: topAt(last.x)[0],
  };
}

/** Torre dupla de 127 mm, fechada: base redonda, frente em rampa, costas em curva e as lonas claras nos canos. */
function twinMount(mounts: MainBattery['mounts']): MainBattery {
  const l = layers();
  const { body: b, accent: a } = l;
  cyl(b, 0.125, 0.135, 0.03, FIT, [0, 0.015, 0], undefined, 14);
  const low: [number, number][] = [
    [0.165, 0.075],
    [0.1, 0.135],
    [-0.1, 0.135],
    [-0.185, 0.07],
  ];
  const roof: [number, number][] = [
    [0.055, 0.075],
    [0.03, 0.115],
    [-0.09, 0.115],
    [-0.165, 0.06],
  ];
  b.convex(
    [1, -1].flatMap((s): V3[] => [
      ...low.flatMap(([x, z]): V3[] => [
        [x * 0.96, 0.025, s * z * 0.96],
        [x, 0.09, s * z],
      ]),
      ...roof.map(([x, z]): V3 => [x, 0.175, s * z]),
    ]),
    HOUSE,
  );
  // capuz de pontaria, respiros e a cor da nação no teto
  box(b, 0.04, 0.028, 0.05, UPPER, [0.0, 0.186, 0.075]);
  a.convex(
    roof.flatMap(([x, z]): V3[] =>
      [1, -1].flatMap((s): V3[] => [
        [x * 0.86 - 0.004, 0.172, s * z * 0.84],
        [x * 0.86 - 0.004, 0.181, s * z * 0.84],
      ]),
    ),
    WHITE,
  );
  const g = layers();
  for (const s of [1, -1]) {
    const z = s * 0.048;
    tubeX(g.body, -0.02, 0.085, 0.034, 0.021, BAG, 0, z, 8);
    tubeX(g.body, 0.07, 0.42, 0.0155, 0.0115, UPPER, 0, z, 6);
    tubeX(g.body, 0.41, 0.43, 0.0135, 0.0135, IRON, 0, z, 6);
  }
  return {
    house: done(l),
    guns: done(g),
    gunPivot: [0.085, 0.11, 0],
    muzzles: [
      [0.44, 0, 0.048],
      [0.44, 0, -0.048],
    ],
    elev: { rest: 0.04, fire: 0.24 },
    recoil: 0.065,
    slew: 1.9,
    mounts,
  };
}

/** Chaminé oval inclinada para trás: corpo, faixa da nação e topo preto. Devolve a boca. */
function rakedFunnel(b: PartBuilder, a: PartBuilder, x: number, y: number, h: number, rx: number, rz: number): V3 {
  const lean = h * 0.17;
  const ring = (t: number, k: number): V3[] =>
    Array.from({ length: 12 }, (_, i) => [x - lean * t + Math.cos((i / 12) * PI * 2) * rx * k, y + h * t, Math.sin((i / 12) * PI * 2) * rz * k]);
  b.convex([...ring(0, 1.08), ...ring(0.8, 1)], UPPER);
  a.convex([...ring(0.6, 1.05), ...ring(0.76, 1.05)], WHITE);
  // topo cortado em bisel: mais alto na frente
  const lip = ring(1, 1.02).map(([px, py, pz]): V3 => [px, py + (px - (x - lean)) * 0.22, pz]);
  b.convex([...ring(0.78, 1.04), ...lip], SOOT);
  // cano de vapor na frente
  line(b, [x + rx + 0.012, y, 0], [x + rx + 0.012 - lean * 0.95, y + h * 0.95, 0], FIT, 0.01, 5);
  return [x - lean, y + h + 0.03, 0];
}

/** Reparo quádruplo de torpedo com escudo: os quatro tubos saem pelas duas pontas. */
function quadTubes(b: PartBuilder, x: number, y: number): void {
  cyl(b, 0.115, 0.125, 0.035, FIT, [x, y + 0.017, 0], undefined, 12);
  for (const z of [-0.078, -0.026, 0.026, 0.078]) {
    tubeX(b, x - 0.27, x + 0.26, 0.022, 0.022, HOUSE, y + 0.065, z, 7);
    tubeX(b, x + 0.255, x + 0.272, 0.025, 0.025, IRON, y + 0.065, z, 7);
    b.sphere(0.021, IRON, [x - 0.27, y + 0.065, z], undefined, 6);
  }
  b.convex(
    [1, -1].flatMap((s): V3[] => [
      [x + 0.13, y + 0.04, s * 0.115],
      [x + 0.13, y + 0.1, s * 0.105],
      [x + 0.07, y + 0.145, s * 0.075],
      [x - 0.08, y + 0.145, s * 0.075],
      [x - 0.13, y + 0.1, s * 0.105],
      [x - 0.13, y + 0.04, s * 0.115],
    ]),
    UPPER,
  );
}

/** Metralhadora antiaérea dupla de 25 mm em pedestal, apontada para fora e para cima. */
function twinAa(b: PartBuilder, x: number, y: number, z: number, side: number): void {
  cyl(b, 0.018, 0.03, 0.05, FIT, [x, y + 0.025, z], undefined, 6);
  box(b, 0.05, 0.03, 0.05, FIT, [x, y + 0.06, z]);
  for (const d of [-0.012, 0.012]) line(b, [x + d, y + 0.065, z], [x + 0.045 + d, y + 0.125, z + side * 0.12], IRON, 0.0065, 4);
}

/** Mastro em tripé: perna de vante, duas pernas de ré, verga e tope. */
function tripod(b: PartBuilder, x: number, y: number, top: number, spread: number, yard: number): void {
  const knee = y + (top - y) * 0.62;
  line(b, [x, y, 0], [x, top, 0], FIT, 0.013, 6);
  for (const s of [1, -1]) line(b, [x - spread, y, s * spread * 0.75], [x - 0.008, knee, s * 0.008], FIT, 0.01, 5);
  line(b, [x, knee + 0.02, -yard], [x, knee + 0.02, yard], IRON, 0.008, 4);
  cyl(b, 0.034, 0.026, 0.03, HULL, [x, knee - 0.05, 0], undefined, 8);
}

/** Contratorpedeiro de 1940 (frente = +x, origem na linha d'água). */
export function yukikaze(): BattleshipModel & { oilFired: true; waterline: { length: number; beam: number } } {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 5.4,
    B: 0.58,
    D: 0.19,
    T: 0.18,
    bow: 0.46,
    bowFull: 1.7,
    flare: 0.75,
    rake: 0.16,
    sheerFwd: 0.09,
    stern: 0.26,
    transom: 0.42,
    sternDeck: 0.62,
    sternRake: 0.05,
    flat: 0.6,
    cutup: 0.55,
  };
  const base = shipHull(b, lines, { topside: SIDE, deck: LINO });
  const H = forecastle(b, base, FORE);
  const fy = (x: number) => H.deckY(x);
  const D = fy(0);

  // costado: filete da nação sob o convés, vigias da proa e da popa, âncoras
  hullBand(a, base, -1.3, 0.86, 0.045, 0.07, WHITE, true, 20);
  for (let i = 0; i < 5; i++) porthole(b, base, 0.98 + i * 0.17, 0.115);
  for (let i = 0; i < 6; i++) porthole(b, H, 1.2 + i * 0.17, fy(1.2 + i * 0.17) - 0.075);
  for (let i = 0; i < 6; i++) porthole(b, base, -2.15 + i * 0.16, 0.105);
  anchor(b, H, 2.36, 0.3, 0.7);

  // bordas falsas nos dois bordos
  const rail = (x0: number, x1: number, n: number) => {
    for (const s of [1, -1])
      guard(
        b,
        Array.from({ length: n + 1 }, (_, i): V3 => {
          const x = x0 + ((x1 - x0) * i) / n;
          return [x, fy(x), s * Math.max(0.02, H.beam(x) - 0.018)];
        }),
        0.05,
      );
  };
  rail(1.14, 2.6, 6);
  rail(-2.55, 0.9, 10);

  // convés de proa: quebra-mar em V, amarras, cabrestante e cabeços
  for (const s of [1, -1]) {
    box(b, 0.012, 0.045, 0.19, UPPER, [2.13, fy(2.13) + 0.02, s * 0.075], [0, s * 0.5, 0]);
    line(b, [2.52, fy(2.52) + 0.01, s * 0.03], [2.26, fy(2.26) + 0.01, s * 0.045], IRON, 0.009, 4);
    for (const x of [2.45, 1.62, -2.2]) box(b, 0.045, 0.024, 0.018, IRON, [x, fy(x) + 0.012, s * Math.max(0.05, H.beam(x) - 0.06)]);
  }
  cyl(b, 0.026, 0.032, 0.04, IRON, [2.24, fy(2.24) + 0.02, 0], undefined, 8);

  // ponte: três andares de frente em quina, a faixa de janelas, a lona da nação e o telhado
  const BX = 1.3;
  const by = fy(BX) - 0.004;
  tower(
    b,
    [
      [0.27, 0.06],
      [0.19, 0.165],
      [-0.26, 0.18],
    ],
    BX,
    by,
    0.15,
    UPPER,
  );
  tower(
    b,
    [
      [0.235, 0.055],
      [0.17, 0.14],
      [-0.15, 0.145],
    ],
    BX,
    by + 0.15,
    0.13,
    HOUSE,
  );
  const wing: [number, number][] = [
    [0.255, 0.075],
    [0.18, 0.165],
    [-0.1, 0.165],
  ];
  const wy = by + 0.28;
  tower(b, wing, BX, wy, 0.02, HULL);
  tower(a, wing, BX, wy + 0.02, 0.045, WHITE, 0.99);
  tower(g, wing, BX, wy + 0.065, 0.05, WHITE, 0.94);
  tower(b, wing, BX, wy + 0.115, 0.018, UPPER, 0.97);
  for (const s of [1, -1]) {
    // montantes das janelas e vigias da ponte
    for (const [x, z] of [
      [0.246, 0.072],
      [0.175, 0.16],
      [0.04, 0.162],
      [-0.095, 0.16],
    ] as const)
      line(b, [BX + x, wy + 0.06, s * z], [BX + x * 0.95, wy + 0.12, s * z * 0.95], UPPER, 0.008, 4);
    for (const x of [-0.16, -0.02, 0.12]) box(b, 0.028, 0.028, 0.008, IRON, [BX + x, by + 0.09, s * 0.171]);
    for (const x of [-0.08, 0.06]) box(b, 0.028, 0.028, 0.008, IRON, [BX + x, by + 0.22, s * 0.144]);
  }
  // diretor de tiro e telêmetro
  const dy = wy + 0.133;
  cyl(b, 0.055, 0.065, 0.045, UPPER, [BX + 0.06, dy + 0.022, 0], undefined, 10);
  frustum(b, BX + 0.06, dy + 0.045, 0, 0.13, 0.12, 0.1, 0.1, 0.07, HOUSE);
  line(b, [BX + 0.05, dy + 0.085, -0.13], [BX + 0.05, dy + 0.085, 0.13], FIT, 0.017, 6);

  // mastro de vante, atrás da ponte
  const MX = 1.09;
  const mTop = D + 1.42;
  tripod(b, MX, by, mTop, 0.13, 0.2);

  // chaminés: a de vante mais grossa, cada uma sobre a sua casa
  tower(
    b,
    [
      [0.24, 0.12],
      [-0.2, 0.13],
    ],
    0.7,
    D - 0.004,
    0.1,
    UPPER,
  );
  tower(
    b,
    [
      [0.19, 0.11],
      [-0.24, 0.12],
    ],
    -0.13,
    D - 0.004,
    0.1,
    UPPER,
  );
  const funnels = [rakedFunnel(b, a, 0.72, D + 0.09, 0.52, 0.125, 0.092), rakedFunnel(b, a, -0.1, D + 0.09, 0.45, 0.095, 0.08)];
  for (const s of [1, -1]) {
    // ventiladores ao pé das chaminés
    for (const x of [0.54, -0.29]) {
      cyl(b, 0.017, 0.017, 0.07, UPPER, [x, D + 0.125, s * 0.07], undefined, 6);
      b.sphere(0.027, UPPER, [x + 0.008, D + 0.17, s * 0.07], undefined, 6);
    }
    // baleeiras nos turcos
    whaler(b, 0.68, D + 0.13, s * 0.235, 0.38);
    for (const x of [0.55, 0.81]) davit(b, x, D, s * 0.165, s);
    // plataformas das antiaéreas, dos dois lados da chaminé de ré
    box(b, 0.17, 0.014, 0.13, HULL, [-0.05, D + 0.19, s * 0.155]);
    line(b, [-0.05, D, s * 0.2], [-0.05, D + 0.185, s * 0.2], FIT, 0.012, 5);
    twinAa(b, -0.05, D + 0.197, s * 0.16, s);
    // caixas dos torpedos de recarga
    box(b, 0.42, 0.05, 0.055, HOUSE, [-0.66, D + 0.025, s * 0.215]);
  }

  // torpedos: um reparo entre as chaminés e outro atrás da segunda
  quadTubes(b, 0.26, D);
  quadTubes(b, -0.72, D);
  // torre do holofote entre a chaminé e o segundo reparo
  frustum(b, -0.42, D, 0, 0.09, 0.1, 0.06, 0.07, 0.25, UPPER);
  cyl(b, 0.07, 0.06, 0.014, HULL, [-0.42, D + 0.257, 0], undefined, 10);
  cyl(b, 0.045, 0.045, 0.06, FIT, [-0.42, D + 0.312, 0], [0, 0, PI / 2], 9);
  cyl(g, 0.038, 0.038, 0.006, WHITE, [-0.387, D + 0.312, 0], [0, 0, PI / 2], 9);

  // casa de ré com a segunda torre no teto e o mastro grande
  const AY = 0.15;
  tower(
    b,
    [
      [0.28, 0.09],
      [0.22, 0.16],
      [-0.2, 0.16],
      [-0.29, 0.08],
    ],
    -1.32,
    D - 0.004,
    AY,
    UPPER,
  );
  tower(
    b,
    [
      [0.29, 0.095],
      [0.23, 0.175],
      [-0.21, 0.175],
      [-0.3, 0.085],
    ],
    -1.32,
    D + AY - 0.004,
    0.014,
    PLATE,
  );
  for (const s of [1, -1]) {
    for (const x of [-1.42, -1.26]) box(b, 0.028, 0.028, 0.008, IRON, [x, D + 0.09, s * 0.161]);
    box(b, 0.05, 0.085, 0.006, HOUSE, [-1.16, D + 0.05, s * 0.161]);
  }
  const m2 = D + 1.02;
  tripod(b, -1.02, D, m2, 0.1, 0.12);
  // antena entre os mastros e um cabo para a popa: só dois fios
  line(b, [MX, mTop - 0.1, 0], [-1.02, m2 - 0.03, 0], IRON, 0.0035);
  line(b, [-1.02, m2 - 0.03, 0], [-2.68, fy(-2.66) + 0.235, 0], IRON, 0.0035);

  // popa: chapas de aço, lançador e trilhos das cargas de profundidade, carretéis e o pau de popa nu
  const ay = fy(-2.36);
  b.convex(
    [1, -1].flatMap((s): V3[] => [
      [-2.1, fy(-2.1), s * (H.beam(-2.1) - 0.03)],
      [-2.1, fy(-2.1) + 0.006, s * (H.beam(-2.1) - 0.03)],
      [-2.68, fy(-2.68), s * (H.beam(-2.68) - 0.03)],
      [-2.68, fy(-2.68) + 0.006, s * (H.beam(-2.68) - 0.03)],
    ]),
    PLATE,
  );
  cyl(b, 0.024, 0.032, 0.045, FIT, [-2.24, ay + 0.022, 0], undefined, 7);
  for (const s of [1, -1]) {
    line(b, [-2.24, ay + 0.035, 0], [-2.24, ay + 0.085, s * 0.06], FIT, 0.018, 6);
    for (let i = 0; i < 4; i++) cyl(b, 0.03, 0.03, 0.07, DRUM, [-2.38 - i * 0.07, ay + 0.042, s * 0.105], [PI / 2, 0, 0], 8);
    box(b, 0.3, 0.012, 0.09, FIT, [-2.49, ay + 0.01, s * 0.105]);
    cyl(b, 0.034, 0.034, 0.07, DRUM, [-2.06, fy(-2.06) + 0.036, s * 0.2], [0, 0, PI / 2], 8);
  }
  line(b, [-2.66, fy(-2.66), 0], [-2.68, fy(-2.66) + 0.24, 0], FIT, 0.007, 4);

  // obras vivas: dois eixos com hélices de latão e o leme
  for (const s of [1, -1]) {
    line(b, [-1.75, -0.12, s * 0.12], [-2.4, -0.15, s * 0.13], RED, 0.013, 5);
    line(b, [-2.34, -0.05, s * 0.1], [-2.34, -0.145, s * 0.13], RED, 0.012, 4);
    cyl(b, 0.012, 0.022, 0.07, BRASS, [-2.43, -0.15, s * 0.13], [0, 0, PI / 2], 7);
    for (let i = 0; i < 3; i++) {
      const t = (i / 3) * PI * 2 + 0.4;
      box(b, 0.012, 0.085, 0.05, BRASS, [-2.43, -0.15 + Math.cos(t) * 0.05, s * 0.13 + Math.sin(t) * 0.05], [t, 0.45, 0]);
    }
  }
  box(b, 0.15, 0.15, 0.02, RED, [-2.54, -0.13, 0]);

  const sx = H.sternX + 0.08;
  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [2.38, fy(1.88) + 0.12, 0],
    navLights: navLights([MX, mTop, 0], BX, wy + 0.05, 0.18, [sx, fy(sx) + 0.05, 0]),
    funnels,
    oilFired: true,
    waterline: { length: lines.L, beam: lines.B },
    battery: twinMount([
      { at: [1.86, fy(1.86) - 0.004, 0], rest: 0, min: -2.4, max: 2.4 },
      { at: [-1.38, D + AY + 0.008, 0], rest: PI, min: PI - 2.4, max: PI + 2.4 },
      { at: [-1.86, fy(-1.86), 0], rest: PI, min: PI - 2.4, max: PI + 2.4 },
    ]),
  };
}
