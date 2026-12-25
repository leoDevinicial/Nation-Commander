import * as THREE from 'three';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { box, cyl } from './soldierPrims.ts';
import { deckPaint, frustum, hullBand, hullPaint, line, shipHull, steel, canvas, type HullShape, type Lines, type V3 } from './navalKit.ts';
import { bridgeWindows, done, navLights, type ShipModel } from './naval.ts';

/**
 * Encouraçado da Primeira Grande Guerra (23/12, `docs/VEICULOS_EPOCA.md`), pelas três imagens de referência do
 * responsável: o Minas Geraes de 1910. Casco comprido de proa quase reta, convés de madeira, seis torres duplas (duas
 * sobrepostas na proa, duas na popa e uma em cada bordo a meia-nau), passadiço redondo em andares, mastro tripé,
 * duas chaminés altas de topo preto, baleeiras nos turcos e canhões secundários no costado.
 *
 * Igual para todos os países: a cor da nação fica no teto das torres, na faixa das chaminés e num filete do costado.
 * Sem bandeira nem símbolo: os paus de proa e de popa vão nus.
 */

/** Torre principal: as seis usam a mesma geometria e giram cada uma no seu setor. */
export interface MainBattery {
  house: ModelLayers;
  guns: ModelLayers;
  /** Eixo dos munhões (referencial da torre) e bocas dos dois canos (referencial dos canos, apontando para +x). */
  gunPivot: V3;
  muzzles: V3[];
  /** Elevação em repouso e em combate (rad) e curso do recuo. */
  elev: { rest: number; fire: number };
  recoil: number;
  /** Velocidade máxima do giro (rad/s). */
  slew: number;
  /**
   * Onde fica cada torre e o setor em que gira, em rotação Y do modelo (0 = proa, π = popa, negativo = boreste). O
   * setor não dá a volta: a torre nunca atravessa a superestrutura.
   */
  mounts: { at: V3; rest: number; min: number; max: number; second?: true }[];
  /** Segundo tipo de torre do mesmo navio (a dupla do King George V), nas posições marcadas com `second`. */
  second?: { house: ModelLayers; guns: ModelLayers; muzzles: V3[] };
}

/** Casa, canos e bocas da torre que fica na posição `m`. */
export const turretOf = (B: MainBattery, m: MainBattery['mounts'][number]): { house: ModelLayers; guns: ModelLayers; muzzles: V3[] } => (m.second && B.second) || B;

export type BattleshipModel = ShipModel & { battery: MainBattery; funnels: V3[] };

const PI = Math.PI;
const SIDE = '#6f7478';
const HULL = hullPaint(SIDE);
const UPPER = hullPaint('#7b8084');
const HOUSE = hullPaint('#858a8e');
const TEAK = deckPaint('#a98f68');
const PLANK = deckPaint('#957c58');
const IRON = steel('#34373b');
const FIT = steel('#50555a');
const SOOT = hullPaint('#1f2022');
const RECESS = hullPaint('#26292c');
const BOAT = canvas('#e6e1d3');
const BOAT_IN = deckPaint('#9a7b50');
const WHITE = '#ffffff';

/** Cilindro deitado no eixo x, de x0 (raio r0) a x1 (raio r1). */
export const tubeX = (b: PartBuilder, x0: number, x1: number, r0: number, r1: number, c: string, y: number, z: number, seg = 8) => cyl(b, r1, r0, x1 - x0, c, [(x0 + x1) / 2, y, z], [0, 0, -PI / 2], seg);

function mainBattery(mounts: MainBattery['mounts']): MainBattery {
  const l = layers();
  const { body: b, accent: a } = l;
  // casa da torre: parede quase reta embaixo, frente e lados caindo em rampa até o teto plano
  const low: [number, number][] = [
    [0.2, 0.115],
    [0.09, 0.185],
    [-0.19, 0.185],
    [-0.31, 0.12],
  ];
  const roof: [number, number][] = [
    [0.035, 0.11],
    [-0.17, 0.125],
    [-0.265, 0.085],
  ];
  const pts: V3[] = [];
  for (const s of [1, -1]) {
    for (const [x, z] of low) pts.push([x * 0.97, 0, s * z * 0.97], [x, 0.075, s * z]);
    for (const [x, z] of roof) pts.push([x, 0.175, s * z]);
  }
  b.convex(pts, HOUSE);
  // seteiras dos canos, capuzes de pontaria e respiro
  for (const s of [1, -1]) {
    box(b, 0.05, 0.085, 0.06, RECESS, [0.155, 0.085, s * 0.062], [0, 0, 0.55]);
    frustum(b, -0.03, 0.17, s * 0.075, 0.06, 0.04, 0.045, 0.028, 0.034, UPPER);
  }
  box(b, 0.03, 0.035, 0.09, FIT, [-0.235, 0.185, 0]);
  a.add(new THREE.BoxGeometry(0.17, 0.008, 0.2), WHITE, { pos: [-0.105, 0.177, 0] });
  const g = layers();
  const GUN = hullPaint('#5f6468');
  for (const s of [1, -1]) {
    const z = s * 0.062;
    tubeX(g.body, 0, 0.21, 0.035, 0.031, GUN, 0, z, 7);
    tubeX(g.body, 0.2, 0.55, 0.026, 0.017, GUN, 0, z, 6);
    tubeX(g.body, 0.53, 0.56, 0.021, 0.021, IRON, 0, z, 5);
  }
  return {
    house: done(l),
    guns: done(g),
    gunPivot: [0.075, 0.088, 0],
    muzzles: [
      [0.57, 0, 0.062],
      [0.57, 0, -0.062],
    ],
    elev: { rest: 0.03, fire: 0.2 },
    recoil: 0.1,
    slew: 1.5,
    mounts,
  };
}

/** Baleeira aberta: casco claro de pontas finas, bancos de madeira. */
export function whaler(b: PartBuilder, x: number, y: number, z: number, len: number): void {
  const w = len * 0.15;
  const pts: V3[] = [];
  for (const [px, pz, py] of [
    [0.5, 0, 0.09],
    [0.33, 0.72, 0.075],
    [0, 1, 0.07],
    [-0.36, 0.74, 0.075],
    [-0.5, 0.1, 0.09],
  ] as const)
    for (const s of [1, -1]) pts.push([x + px * len, y + py, z + s * pz * w], [x + px * len * 0.8, y, z + s * pz * w * 0.35]);
  b.convex(pts, BOAT);
  b.convex(
    pts
      .filter((_, i) => i % 2 === 0)
      .flatMap(([px, py, pz]): V3[] => [
        [x + (px - x) * 0.88, py + 0.004, z + (pz - z) * 0.78],
        [x + (px - x) * 0.88, py - 0.02, z + (pz - z) * 0.78],
      ]),
    BOAT_IN,
  );
}

export const porthole = (b: PartBuilder, H: HullShape, x: number, y: number) => hullBand(b, H, x - 0.018, x + 0.018, y - 0.016, y + 0.016, RECESS, false, 1);

/** Âncora encostada no costado da proa (escovém, haste e braços), virada com o casco. */
export function anchor(b: PartBuilder, H: HullShape, x: number, y: number, k = 1): void {
  const yaw = Math.atan2(H.sideZ(x - 0.06, y) - H.sideZ(x + 0.06, y), 0.12);
  for (const s of [1, -1]) {
    // cada peça encosta no costado na própria altura (a proa abre para cima)
    const at = (dx: number, dy: number): V3 => [x + dx * k, y + dy * k, s * (H.sideZ(x + dx * k, y + dy * k) + 0.014)];
    const put = (w: number, h: number, c: string, p: V3, roll = 0) => box(b, w * k, h * k, 0.03, c, p, [0, s * yaw, roll]);
    put(0.08, 0.05, RECESS, at(0, 0.03));
    for (const dy of [0, -0.045]) put(0.024, 0.06, IRON, at(0, dy));
    for (const d of [1, -1]) put(0.065, 0.022, IRON, at(d * 0.028, -0.075), d * 0.6);
  }
}

/** Turco: haste que sobe do convés e dobra para fora, por cima da baleeira. */
export function davit(b: PartBuilder, x: number, y: number, z: number, side: number): void {
  line(b, [x, y, z], [x, y + 0.3, z], IRON, 0.01, 4);
  line(b, [x, y + 0.3, z], [x, y + 0.36, z + side * 0.1], IRON, 0.009, 4);
}

/** Canhão secundário em casamata do costado: vão escuro no casco e o cano saindo. */
function casemate(b: PartBuilder, H: HullShape, x: number, y: number, fwd: number): void {
  hullBand(b, H, x - 0.1, x + 0.1, y - 0.045, y + 0.045, RECESS, false, 1);
  const z = H.sideZ(x, y);
  for (const s of [1, -1]) {
    cyl(b, 0.045, 0.045, 0.075, HOUSE, [x, y, s * (z - 0.012)], undefined, 6);
    line(b, [x, y, s * z], [x + fwd * 0.2, y + 0.012, s * (z + 0.055)], FIT, 0.013, 4);
  }
}

/** Canhão leve de convés com escudo. */
function deckGun(b: PartBuilder, x: number, y: number, z: number, yaw: number): void {
  cyl(b, 0.03, 0.04, 0.05, FIT, [x, y + 0.025, z], undefined, 6);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  box(b, 0.05, 0.07, 0.085, HOUSE, [x, y + 0.075, z], [0, -yaw, 0]);
  line(b, [x, y + 0.08, z], [x + c * 0.17, y + 0.095, z + s * 0.17], FIT, 0.01, 5);
}

/** Superestrutura baixa com tampo de madeira: planta simétrica (só o bordo +z, da proa para a popa). */
function deckhouse(b: PartBuilder, plan: [number, number][], y: number, h: number, color: string): void {
  const full = [...plan, ...plan.map(([x, z]): [number, number] => [x, -z]).reverse()];
  b.plan(full, h, color, [0, y, 0]);
  const cx = (plan[0]![0] + plan.at(-1)![0]) / 2;
  b.plan(
    full.map(([x, z]) => [cx + (x - cx) * 0.975, z * 0.94]),
    0.008,
    TEAK,
    [0, y + h, 0],
  );
}

/** Guarda-corpo ao longo de uma linha de pontos no mesmo nível. */
export function guard(b: PartBuilder, pts: V3[], h = 0.06): void {
  pts.forEach((p, i) => {
    line(b, p, [p[0], p[1] + h, p[2]], FIT, 0.005);
    const q = pts[i + 1];
    if (q) line(b, [p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], FIT, 0.005);
  });
}

/** Chaminé: base, corpo, faixa da nação, topo preto com o aro e a boca escura. */
function funnel(b: PartBuilder, a: PartBuilder, x: number, y: number, top: number): V3 {
  const r = 0.13;
  cyl(b, r + 0.012, r + 0.03, 0.08, UPPER, [x, y + 0.04, 0], undefined, 12);
  cyl(b, r, r + 0.004, top - y - 0.12, UPPER, [x, (y + top - 0.12) / 2, 0], undefined, 12);
  for (const f of [0.34, 0.58]) cyl(b, r + 0.007, r + 0.007, 0.012, HULL, [x, y + (top - y) * f, 0], undefined, 12);
  a.add(new THREE.CylinderGeometry(r + 0.006, r + 0.006, 0.17, 14, 1, true), WHITE, { pos: [x, top - 0.225, 0] });
  cyl(b, r + 0.008, r + 0.004, 0.13, SOOT, [x, top - 0.065, 0], undefined, 12);
  cyl(b, r + 0.018, r + 0.018, 0.018, SOOT, [x, top - 0.004, 0], undefined, 12);
  // tubo de vapor à ré
  cyl(b, 0.014, 0.014, top - y - 0.05, FIT, [x - r - 0.02, (y + top - 0.05) / 2, 0], undefined, 5);
  return [x, top + 0.02, 0];
}

/** Encouraçado de 1910 (frente = +x, origem na linha d'água). */
export function minasGeraes(): BattleshipModel {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 6.9,
    B: 1.13,
    D: 0.37,
    T: 0.3,
    bow: 0.37,
    bowFull: 2,
    flare: 0.55,
    rake: 0.13,
    sheerFwd: 0.1,
    stern: 0.25,
    transom: 0.05,
    sternDeck: 0.14,
    sternRake: 0.12,
    flat: 0.88,
    cutup: 0.28,
  };
  const H = shipHull(b, lines, { topside: SIDE, deck: '#a98f68' });
  const D = H.deckY(0);
  const UP = 0.2;
  const L1 = D + UP;

  // costado: cinta blindada, vigias, casamatas e o filete da nação
  hullBand(b, H, -2.2, 2.1, 0.085, 0.11, UPPER, false, 20);
  hullBand(a, H, -2.35, 2.6, 0.04, 0.068, WHITE, true, 36);
  // vigias: quadradinhos escuros rentes ao casco, em duas fileiras na proa
  for (let i = 0; i < 22; i++) porthole(b, H, -2.85 + i * 0.27, 0.155);
  for (let i = 0; i < 5; i++) porthole(b, H, 1.62 + i * 0.22, 0.245);
  for (const [x, f] of [
    [1.3, 1],
    [0.62, 1],
    [-0.7, -1],
    [-1.38, -1],
  ] as const)
    casemate(b, H, x, D - 0.13, f);
  anchor(b, H, 3.0, 0.3);
  anchor(b, H, 2.74, 0.28);

  // convés de proa: amarras, cabrestantes, escotilhas e o pau do jaque (sem bandeira)
  const fy = (x: number) => H.deckY(x);
  for (const s of [1, -1]) {
    line(b, [3.08, fy(3.08) + 0.012, s * 0.05], [2.78, fy(2.78) + 0.012, s * 0.075], IRON, 0.012, 4);
    cyl(b, 0.028, 0.036, 0.05, IRON, [2.76, fy(2.76) + 0.025, s * 0.075], undefined, 7);
    for (const x of [3.16, -3.12]) box(b, 0.05, 0.03, 0.02, IRON, [x, fy(x) + 0.015, s * 0.07]);
  }
  for (const x of [2.92, -2.84, -3.02]) box(b, 0.1, 0.03, 0.08, PLANK, [x, fy(x) + 0.015, 0]);
  const bx = H.bowX - 0.05;
  line(b, [bx, fy(bx), 0], [bx, fy(bx) + 0.42, 0], IRON, 0.008, 4);
  const sx = H.sternX + 0.05;
  line(b, [sx, fy(sx), 0], [sx - 0.06, fy(sx) + 0.4, 0], IRON, 0.009, 4);
  for (const s of [1, -1]) {
    const n = 11;
    guard(
      b,
      Array.from({ length: n + 1 }, (_, i): V3 => {
        const x = -3.2 + (6.45 * i) / n;
        return [x, fy(x), s * Math.max(0.03, H.beam(x) - 0.025)];
      }),
    );
  }

  // blocos do convés: proa, casas das caldeiras (vão livre para as torres de bordo) e popa
  deckhouse(
    b,
    [
      [1.97, 0.12],
      [1.87, 0.25],
      [0.78, 0.3],
    ],
    D,
    UP,
    UPPER,
  );
  deckhouse(
    b,
    [
      [0.78, 0.17],
      [0.3, 0.17],
    ],
    D,
    UP,
    UPPER,
  );
  deckhouse(
    b,
    [
      [-0.24, 0.17],
      [-0.8, 0.17],
    ],
    D,
    UP,
    UPPER,
  );
  deckhouse(
    b,
    [
      [-0.8, 0.3],
      [-1.9, 0.25],
      [-2, 0.12],
    ],
    D,
    UP,
    UPPER,
  );
  for (const s of [1, -1]) {
    for (const x of [1.45, 1.05, -1.0, -1.35]) box(g, 0.04, 0.035, 0.008, WHITE, [x, D + 0.13, s * (x > 0 ? 0.25 + (1.87 - x) * 0.046 + 0.004 : 0.3 - (-0.8 - x) * 0.0455 + 0.004)]);
    deckGun(b, 1.22, D, s * 0.4, s * 0.7);
    deckGun(b, 0.88, D, s * 0.42, s * 1.2);
    deckGun(b, -1.12, D, s * 0.42, s * 1.9);
    guard(b, [
      [1.32, L1, s * 0.25],
      [1.05, L1, s * 0.265],
      [0.8, L1, s * 0.28],
    ]);
    guard(b, [
      [-0.84, L1, s * 0.28],
      [-1.1, L1, s * 0.265],
      [-1.34, L1, s * 0.25],
    ]);
  }

  // passadiço: torre redonda em andares, varanda com janelas, asas largas e a casa de pontaria
  const X = 1.03;
  cyl(b, 0.215, 0.235, 0.28, UPPER, [X, L1 + 0.14, 0], undefined, 10);
  cyl(b, 0.3, 0.27, 0.03, HULL, [X, L1 + 0.29, 0], undefined, 12);
  box(b, 0.15, 0.026, 0.92, HULL, [X - 0.04, L1 + 0.29, 0]);
  cyl(b, 0.245, 0.245, 0.11, HOUSE, [X, L1 + 0.36, 0], undefined, 12);
  for (let i = -3; i <= 3; i++) {
    const t = (i * PI) / 6;
    box(g, 0.012, 0.045, 0.09, WHITE, [X + Math.cos(t) * 0.243, L1 + 0.375, Math.sin(t) * 0.243], [0, -t, 0]);
  }
  cyl(b, 0.28, 0.28, 0.018, HULL, [X, L1 + 0.424, 0], undefined, 12);
  const ringOf = (r: number, y: number, n: number): V3[] => Array.from({ length: n + 1 }, (_, i) => [X + Math.cos((i / n - 0.5) * 3.6) * r, y, Math.sin((i / n - 0.5) * 3.6) * r]);
  guard(b, ringOf(0.27, L1 + 0.43, 7), 0.055);
  for (const s of [1, -1])
    guard(b, [
      [X + 0.03, L1 + 0.3, s * 0.3],
      [X + 0.03, L1 + 0.3, s * 0.45],
      [X - 0.11, L1 + 0.3, s * 0.45],
    ]);
  frustum(b, X - 0.01, L1 + 0.43, 0, 0.26, 0.26, 0.22, 0.24, 0.12, UPPER);
  box(b, 0.32, 0.022, 0.34, HULL, [X - 0.01, L1 + 0.56, 0]);
  frustum(b, X - 0.01, L1 + 0.57, 0, 0.2, 0.22, 0.17, 0.19, 0.1, HOUSE);
  bridgeWindows(g, X + 0.09, L1 + 0.625, 0.2, 0.12, 0, 0);
  box(b, 0.21, 0.016, 0.23, HULL, [X - 0.01, L1 + 0.678, 0]);

  // mastro tripé: haste, duas pernas para ré, gávea com a cabine, gávea alta, vergas e mastaréu
  const MX = 0.76;
  const top1 = D + 1.25;
  const top2 = D + 1.55;
  const topY = D + 1.98;
  cyl(b, 0.032, 0.042, top1 - L1, UPPER, [MX, (L1 + top1) / 2, 0], undefined, 8);
  for (const s of [1, -1]) line(b, [MX, top1 - 0.06, s * 0.02], [0.36, L1, s * 0.155], UPPER, 0.024, 6);
  cyl(b, 0.14, 0.08, 0.05, UPPER, [MX, top1 - 0.02, 0], undefined, 10);
  cyl(b, 0.145, 0.145, 0.05, HULL, [MX, top1 + 0.03, 0], undefined, 10);
  cyl(b, 0.08, 0.085, 0.13, UPPER, [MX, top1 + 0.1, 0], undefined, 8);
  cyl(b, 0.1, 0.1, 0.014, HULL, [MX, top1 + 0.17, 0], undefined, 8);
  cyl(b, 0.02, 0.028, top2 - top1, UPPER, [MX, (top1 + top2) / 2, 0], undefined, 6);
  cyl(b, 0.095, 0.05, 0.05, UPPER, [MX, top2, 0], undefined, 8);
  cyl(b, 0.098, 0.098, 0.035, HULL, [MX, top2 + 0.035, 0], undefined, 8);
  cyl(b, 0.006, 0.016, topY - top2, IRON, [MX, (top2 + topY) / 2, 0], undefined, 5);
  for (const [y, w] of [
    [top1 - 0.09, 0.42],
    [top2 - 0.05, 0.27],
    [top2 + 0.16, 0.13],
  ] as const)
    line(b, [MX + 0.03, y, -w], [MX + 0.03, y, w], IRON, 0.009, 4);

  // chaminés e a casa entre elas
  const fTop = D + 1.02;
  const funnels = [funnel(b, a, 0.5, L1, fTop), funnel(b, a, -0.46, L1, fTop)];
  // holofotes atrás da segunda chaminé
  cyl(b, 0.03, 0.045, 0.3, UPPER, [-0.74, L1 + 0.15, 0], undefined, 6);
  box(b, 0.12, 0.018, 0.34, HULL, [-0.74, L1 + 0.3, 0]);
  for (const s of [1, -1]) {
    cyl(b, 0.042, 0.042, 0.06, FIT, [-0.74, L1 + 0.355, s * 0.11], [PI / 2, 0, 0], 8);
    // ventiladores em volta das chaminés
    for (const x of [0.36, -0.3]) {
      cyl(b, 0.022, 0.022, 0.1, UPPER, [x, L1 + 0.05, s * 0.135], undefined, 6);
      b.sphere(0.034, UPPER, [x + 0.01, L1 + 0.11, s * 0.135], undefined, 6);
    }
    // baleeiras nos turcos, a ré das torres de bordo, e mais duas sobre o bloco de popa
    whaler(b, -0.62, D + 0.16, s * 0.42, 0.46);
    for (const x of [-0.78, -0.46]) davit(b, x, D, s * 0.32, s);
    whaler(b, -1.1, L1 + 0.03, s * 0.17, 0.36);
    for (const x of [-1.2, -1.0]) box(b, 0.02, 0.03, 0.1, FIT, [x, L1 + 0.015, s * 0.17]);
  }

  // mastro grande com a verga e o pau de carga das baleeiras
  const mTop = D + 1.42;
  cyl(b, 0.01, 0.03, mTop - L1, IRON, [-1.36, (L1 + mTop) / 2, 0], undefined, 6);
  line(b, [-1.35, D + 1.08, -0.22], [-1.35, D + 1.08, 0.22], IRON, 0.008, 4);
  line(b, [-1.33, L1 + 0.08, 0], [-0.82, L1 + 0.5, 0], FIT, 0.014, 5);
  line(b, [-0.82, L1 + 0.5, 0], [-1.36, D + 0.98, 0], IRON, 0.004);
  // poucos cabos: antena entre os mastros e dois brandais por bordo
  for (const s of [1, -1]) {
    line(b, [MX, top2 + 0.16, s * 0.1], [-1.35, D + 1.08, s * 0.16], IRON, 0.0035);
    line(b, [MX, top2 - 0.02, s * 0.03], [0.84, L1, s * 0.27], IRON, 0.0035);
    line(b, [-1.36, D + 1.05, 0], [-1.55, L1, s * 0.23], IRON, 0.0035);
  }

  // barbetas das seis torres
  const by = { a: fy(2.4) + 0.05, b: L1 + 0.06, w: D + 0.05, x: L1 + 0.06, y: fy(-2.42) + 0.05 };
  for (const [x, z, y0, y1] of [
    [2.4, 0, fy(2.4) - 0.02, by.a],
    [1.73, 0, L1, by.b],
    [0.03, 0.365, D, by.w],
    [0.03, -0.365, D, by.w],
    [-1.76, 0, L1, by.x],
    [-2.42, 0, fy(-2.42) - 0.02, by.y],
  ] as const)
    cyl(b, 0.165, 0.17, y1 - y0, HULL, [x, (y0 + y1) / 2, z], undefined, 11);

  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [3.02, by.a + 0.09, 0],
    navLights: navLights([MX, topY, 0], X, L1 + 0.34, 0.47, [sx, fy(sx) + 0.06, 0]),
    funnels,
    battery: mainBattery([
      { at: [2.4, by.a, 0], rest: 0, min: -2.4, max: 2.4 },
      { at: [1.73, by.b, 0], rest: 0, min: -2.35, max: 2.35 },
      { at: [0.03, by.w, 0.365], rest: 0, min: -PI, max: 0 },
      { at: [0.03, by.w, -0.365], rest: PI, min: 0, max: PI },
      { at: [-1.76, by.x, 0], rest: PI, min: PI - 2.35, max: PI + 2.35 },
      { at: [-2.42, by.y, 0], rest: PI, min: PI - 2.4, max: PI + 2.4 },
    ]),
  };
}
