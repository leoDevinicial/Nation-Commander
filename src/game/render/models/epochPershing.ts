import * as THREE from 'three';
import { layers, PartBuilder, type ModelLayers } from './kit.ts';
import { paint, type V3 } from './soldierPrims.ts';
import { trackLoop, type TrackLoop } from './trackLoop.ts';
import { ALONG_X, ALONG_Z, bore, box, convex, crate, cyl, fine, finishGear, finishLayers, hatchCrew, lathe, mirrored, prism, VOID, type PilotVehicle } from './vehicleKit.ts';

/**
 * Tanque da Segunda Grande Guerra: T26 (M26 Pershing) (25/12, `docs/VEICULOS_EPOCA.md`), pelas três fotos do responsável
 * pelo projeto. O mesmo carro para todos os países; só a cor da nação muda. As estrelas, os números e os letreiros das
 * referências não entram.
 *
 * O que faz o Pershing ser reconhecido de longe, em ordem:
 * - o canhão comprido de 90 mm com o freio de boca bojudo, de duas janelas;
 * - o mantelete largo e arredondado, quase da largura da torre;
 * - a torre fundida, redonda, com a nuca comprida atrás e a metralhadora no teto;
 * - os para-lamas arredondados na frente, a chapa lateral recortada e, por baixo, seis rodas grandes com cinco roletes.
 *
 * Referencial: frente = +x, cima = +y, direita = +z. Mesma escala do tanque do jogo normal (1 m ≈ 0,40).
 */

// ------------------------------------------------------------------ cores

/** Verde-oliva liso (sem estampa), e o mesmo tom em peça de outra fornada. */
const OLIVE = paint('#5f6a42', 'armor');
const OLIVE_DK = paint('#4f5837', 'armor');
const OLIVE_LT = paint('#6b754a', 'armor');
const TREAD = paint('#57504a', 'tread');
const TREAD_DK = paint('#453f3a', 'tread');
const LINK = paint('#4b4944', 'tread');
const TYRE = paint('#2c2b29', 'rubber');
const DARK = paint('#33342e', 'gunmetal');
const HARD = paint('#40482f', 'armor');
const ROLL = paint('#7d7453', 'fabric');

// ------------------------------------------------------------------ medidas

/** Centro da esteira (|z|) e largura da placa. */
const TZ = 0.58;
const TW = 0.24;
const WHEEL_R = 0.137;
const WHEEL_Y = 0.045 + WHEEL_R;
const WHEEL_XS = Array.from({ length: 6 }, (_, i) => 0.73 - i * 0.292);
const IDLER = { x: 1.02, y: 0.318, r: 0.14 };
const SPROCKET = { x: -1.03, y: 0.32, r: 0.14 };
const ROLLER_R = 0.05;
const ROLLER_XS = Array.from({ length: 5 }, (_, i) => 0.64 - i * 0.32);

/** A volta da esteira: tensora na frente, motriz atrás e as rodas das pontas. */
export const PERSHING_LOOP: TrackLoop = trackLoop(
  [
    [IDLER.x, IDLER.y, IDLER.r],
    [SPROCKET.x, SPROCKET.y, SPROCKET.r],
    [WHEEL_XS[5]!, WHEEL_Y, WHEEL_R + 0.008],
    [WHEEL_XS[0]!, WHEEL_Y, WHEEL_R + 0.008],
  ],
  0.128,
);

/** Altura do para-lama e do convés. */
const FENDER = 0.515;
const DECK = 0.635;
const OUT = TZ + TW / 2 + 0.018;
const TURRET_PIVOT: V3 = [0.14, DECK + 0.005, 0];
const GUN_PIVOT: V3 = [0.5, 0.185, 0];
const GUN_LEN = 1.5;

// ------------------------------------------------------------------ rodagem

/** Faces soltas (quadriláteros, de fora vistos em sentido anti-horário). */
export function quads(list: [V3, V3, V3, V3][]): THREE.BufferGeometry {
  const pos = list.flatMap(([a, c, d, e]) => [...a, ...c, ...d, ...a, ...d, ...e]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.computeVertexNormals();
  return g;
}

/**
 * Placa da esteira: chapa larga com a garra em V baixo e o guia de dentro (face de fora em −y). Só as faces que se veem:
 * são 80 placas por tanque, e as bordas entre uma e outra ficam sempre encostadas.
 */
function plate(pitch: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const h = pitch / 2 + 0.002;
  const w = TW / 2;
  const [lo, hi] = [-0.012, 0.01];
  b.add(
    quads([
      [
        [-h, lo, -w],
        [h, lo, -w],
        [h, lo, w],
        [-h, lo, w],
      ],
      [
        [-h, hi, w],
        [h, hi, w],
        [h, hi, -w],
        [-h, hi, -w],
      ],
      [
        [-h, lo, w],
        [h, lo, w],
        [h, hi, w],
        [-h, hi, w],
      ],
      [
        [h, lo, -w],
        [-h, lo, -w],
        [-h, hi, -w],
        [h, hi, -w],
      ],
    ]),
    TREAD,
  );
  // garra: uma aresta em V de cada lado, com a crista para fora
  const [mid, end, top] = [0.022, -0.022, -0.031];
  const r = 0.024;
  const zo = w + 0.006;
  b.add(
    quads([
      [
        [mid - r, lo, 0],
        [mid, top, 0],
        [end, top, zo],
        [end - r, lo, zo],
      ],
      [
        [mid, top, 0],
        [mid + r, lo, 0],
        [end + r, lo, zo],
        [end, top, zo],
      ],
      [
        [end - r, lo, -zo],
        [end, top, -zo],
        [mid, top, 0],
        [mid - r, lo, 0],
      ],
      [
        [end, top, -zo],
        [end + r, lo, -zo],
        [mid + r, lo, 0],
        [mid, top, 0],
      ],
    ]),
    TREAD_DK,
  );
  // pontas da garra (o triângulo que se vê de lado)
  const tips = new THREE.BufferGeometry();
  tips.setAttribute('position', new THREE.Float32BufferAttribute([end - r, lo, zo, end, top, zo, end + r, lo, zo, end + r, lo, -zo, end, top, -zo, end - r, lo, -zo], 3));
  tips.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2));
  tips.computeVertexNormals();
  b.add(tips, TREAD_DK);
  b.add(new THREE.ConeGeometry(0.026, 0.04, 3, 1, true), TREAD_DK, { pos: [0, 0.028, 0] });
  return finishGear(b.build());
}

/** Faixa em anel (tronco de cone) na face de fora de uma roda, do raio `r0` ao `r1` (z já com o lado). */
export function ringFace(r0: number, z0: number, r1: number, z1: number, side: number, n: number): THREE.BufferGeometry {
  const at = (r: number, z: number, k: number): V3 => [Math.cos((k / n) * Math.PI * 2) * r, Math.sin((k / n) * Math.PI * 2) * r, z * side];
  return quads(
    Array.from({ length: n }, (_, k): [V3, V3, V3, V3] =>
      side > 0 ? [at(r0, z0, k), at(r0, z0, k + 1), at(r1, z1, k + 1), at(r1, z1, k)] : [at(r1, z1, k), at(r1, z1, k + 1), at(r0, z0, k + 1), at(r0, z0, k)],
    ),
  );
}

/** Tampa redonda virada para fora. */
export function cap(b: PartBuilder, r: number, n: number, color: string, z: number, side: number, x = 0, y = 0): void {
  const g = new THREE.CircleGeometry(r, n);
  if (side < 0) g.rotateY(Math.PI);
  b.add(g, color, { pos: [x, y, side * z] });
}

/** Roda com aro de borracha: disco recuado, cubo com o tampão e os furos que mostram o giro. `side` = lado de fora. */
function roadWheel(side: number, r = WHEEL_R): THREE.BufferGeometry {
  const b = new PartBuilder();
  const n = fine() ? 16 : 12;
  const f = 0.085;
  b.add(new THREE.CylinderGeometry(r, r, f * 2, n, 1, true), TYRE, { rot: ALONG_Z });
  b.add(ringFace(r, f, r * 0.8, f + 0.002, side, n), TYRE);
  b.add(ringFace(r * 0.8, f + 0.002, r * 0.34, f - 0.022, side, n), OLIVE);
  b.add(ringFace(r * 0.4, f - 0.02, r * 0.28, f + 0.02, side, 6), OLIVE_DK);
  cap(b, r * 0.28, 6, OLIVE_DK, f + 0.02, side);
  const holes = fine() ? 6 : 3;
  for (let k = 0; k < holes; k++) {
    const a = (k / holes) * Math.PI * 2;
    cap(b, 0.015, fine() ? 6 : 4, VOID, f - 0.004, side, Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6);
  }
  return finishGear(b.build());
}

/** Motriz de trás: coroa de dentes e o cubo saliente. */
function sprocketWheel(side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const r = SPROCKET.r - 0.03;
  b.add(new THREE.CylinderGeometry(r, r, 0.15, 11, 1, true), OLIVE_DK, { rot: ALONG_Z });
  cap(b, r, 11, OLIVE_DK, 0.075, side);
  const teeth = fine() ? 13 : 9;
  for (let k = 0; k < teeth; k++) {
    const a = (k / teeth) * Math.PI * 2;
    box(b, 0.05, 0.03, 0.03, TREAD_DK, [Math.cos(a) * (r + 0.006), Math.sin(a) * (r + 0.006), side * 0.062], [0, 0, a]);
  }
  b.add(ringFace(0.07, 0.075, 0.045, 0.13, side, 7), OLIVE);
  cap(b, 0.045, 7, OLIVE, 0.13, side);
  return finishGear(b.build());
}

function rollerWheel(side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const n = fine() ? 10 : 7;
  b.add(new THREE.CylinderGeometry(ROLLER_R, ROLLER_R, 0.15, n, 1, true), TYRE, { rot: ALONG_Z });
  cap(b, ROLLER_R, n, OLIVE_DK, 0.075, side);
  return finishGear(b.build());
}

// ------------------------------------------------------------------ casco

/** Para-lama de um lado: a chapa reta, a frente e a traseira arredondadas e a aba lateral recortada. */
function fender(b: PartBuilder, s: number): void {
  const inn = s * 0.44;
  const out = s * OUT;
  const zc = (inn + out) / 2;
  const w = Math.abs(out - inn);
  box(b, 2.05, 0.014, w, OLIVE, [0, FENDER, zc]);
  // frente: quatro chapas em arco, por fora da tensora; atrás, duas
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number) => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= n; k++) {
      const a = a0 + ((a1 - a0) * k) / n;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    for (let k = 0; k < n; k++) {
      const [p, q] = [pts[k]!, pts[k + 1]!];
      const nx = (p[0] + q[0]) / 2 - cx;
      const ny = (p[1] + q[1]) / 2 - cy;
      const l = Math.hypot(nx, ny);
      prism(b, [p, q, [q[0] - (nx / l) * 0.014, q[1] - (ny / l) * 0.014], [p[0] - (nx / l) * 0.014, p[1] - (ny / l) * 0.014]], s * (TZ - TW / 2 - 0.012), out, OLIVE);
    }
    return pts;
  };
  const cy = FENDER + 0.007 - 0.215;
  const front = arc(1.02, cy, 0.215, Math.PI / 2, 0.15, 4);
  const back = arc(-1.03, cy, 0.215, Math.PI / 2, 2.7, 2);
  // aba lateral: estreita no meio, descendo nas pontas (o recorte que se vê de lado)
  const z1 = out - s * 0.012;
  const lip = (pr: [number, number][]) => prism(b, pr, z1, out, OLIVE);
  const top = FENDER + 0.007;
  lip([
    [-0.72, top],
    [0.68, top],
    [0.68, 0.443],
    [-0.72, 0.443],
  ]);
  lip([[0.68, top], front[0]!, front[1]!, front[2]!, front[3]!, front[4]!, [1.0, 0.335], [0.68, 0.443]]);
  lip([[-0.72, top], back[0]!, back[1]!, back[2]!, [-1.0, 0.345], [-0.72, 0.443]]);
  // caixas de ferramenta sobre o para-lama, com a tampa e o fecho
  const zb = s * (OUT - 0.125);
  for (const [x, len, h] of [
    [0.36, 0.27, 0.085],
    [0.03, 0.36, 0.1],
    [-0.36, 0.36, 0.1],
    [-0.74, 0.32, 0.085],
  ] as const) {
    crate(b, len, h, 0.19, 0.01, s > 0 === len > 0.3 ? OLIVE_DK : OLIVE, [x, FENDER + h / 2, zb]);
    box(b, len - 0.03, 0.01, 0.17, OLIVE_LT, [x, FENDER + h + 0.004, zb]);
    if (fine()) for (const d of [-0.25, 0.25]) box(b, 0.02, 0.035, 0.01, HARD, [x + d * len, FENDER + h - 0.03, zb + s * 0.098]);
  }
}

function buildHull(): ModelLayers {
  const hull = layers();
  const b = hull.body;
  // casco de baixo e a proa: o bico no meio, a rampa comprida até o convés e a traseira recuada para baixo
  const half = 0.44;
  convex(
    b,
    mirrored([
      [0.86, 0.17, half],
      [1.13, 0.345, half - 0.02],
      [1.17, 0.42, half - 0.05],
      [1.02, 0.505, half],
      [0.72, DECK - 0.012, half - 0.06],
      [-1.12, 0.5, half],
      [-1.2, 0.46, half],
      [-1.14, 0.24, half],
      [-0.96, 0.17, half],
    ]),
    OLIVE,
  );
  // casco de cima, entre as caixas: laterais levemente inclinadas
  convex(
    b,
    mirrored([
      [0.98, FENDER, 0.47],
      [0.74, DECK - 0.01, 0.4],
      [0.66, DECK, 0.43],
      [0.6, FENDER, 0.5],
      [-1.17, FENDER, 0.5],
      [-1.14, DECK - 0.03, 0.45],
      [-1.08, DECK, 0.43],
    ]),
    OLIVE,
  );
  // calombo do ventilador no meio da rampa, entre os dois motoristas
  convex(
    b,
    mirrored([
      [1.03, 0.505, 0.1],
      [0.9, 0.6, 0.12],
      [0.76, 0.665, 0.13],
      [0.52, 0.665, 0.13],
      [0.94, 0.53, 0.19],
      [0.74, 0.625, 0.22],
      [0.5, 0.625, 0.22],
    ]),
    OLIVE,
  );
  for (const s of [-1, 1]) {
    fender(b, s);
    // escotilhas da frente, com os periscópios e o arco de proteção deles
    crate(b, 0.2, 0.026, 0.2, 0.01, OLIVE_DK, [0.62, DECK + 0.004, s * 0.31]);
    box(b, 0.045, 0.04, 0.07, HARD, [0.69, DECK + 0.025, s * 0.31]);
    hull.glass.box(0.008, 0.02, 0.05, '#ffffff', [0.715, DECK + 0.032, s * 0.31]);
    // farol com o arco de proteção
    const lx = 0.93;
    const ly = 0.575;
    cyl(b, 0.034, 0.028, 0.06, OLIVE_DK, [lx, ly + 0.02, s * 0.37], ALONG_X, 7);
    const lens = new THREE.CircleGeometry(0.027, 7);
    lens.rotateY(Math.PI / 2);
    hull.glass.add(lens, '#ffffff', { pos: [lx + 0.0315, ly + 0.02, s * 0.37] });
    const hoop = new THREE.TorusGeometry(0.07, 0.009, 3, 5, Math.PI);
    b.add(hoop, OLIVE_DK, { pos: [lx + 0.055, ly - 0.03, s * 0.37], rot: [0, Math.PI / 2, 0], scale: [1, 1.5, 1] });
    // manilhas de reboque no bico e na traseira, e as orelhas de içar
    for (const [x, y] of [
      [1.165, 0.375],
      [-1.19, 0.37],
    ] as const) {
      for (const d of [-0.026, 0.026]) box(b, 0.075, 0.06, 0.014, OLIVE_DK, [x + Math.sign(x) * 0.015, y, s * 0.235 + d]);
      cyl(b, 0.014, 0.014, 0.075, DARK, [x + Math.sign(x) * 0.028, y, s * 0.235], ALONG_Z, 5);
    }
    // braços da suspensão atrás das rodas (o vão entre elas não fica vazio)
    if (fine()) for (const x of WHEEL_XS) box(b, 0.17, 0.05, 0.05, HARD, [x + 0.07, WHEEL_Y + 0.035, s * (half + 0.015)], [0, 0, 0.45]);
    if (fine()) for (const x of ROLLER_XS) box(b, 0.04, 0.05, 0.06, HARD, [x, 0.4, s * (half + 0.02)]);
  }
  // metralhadora do casco: a calota, a bola e o cano, à direita do calombo
  {
    const at: V3 = [0.985, 0.54, 0.275];
    b.add(new THREE.SphereGeometry(0.062, 7, 4), OLIVE_DK, { pos: at });
    b.add(new THREE.SphereGeometry(0.038, 6, 3), DARK, { pos: [at[0] + 0.043, at[1] + 0.016, at[2]] });
    cyl(b, 0.013, 0.013, 0.14, DARK, [at[0] + 0.13, at[1] + 0.03, at[2]], [0, 0, Math.PI / 2 + 0.1], 6);
  }
  // convés do motor: grades atravessadas em dois blocos e as portas compridas
  for (const [x, len] of [
    [-0.5, 0.26],
    [-0.86, 0.34],
  ] as const) {
    box(b, len, 0.008, 0.74, VOID, [x, DECK + 0.002, 0]);
    const n = Math.round(len / (fine() ? 0.052 : 0.075));
    for (let k = 0; k < n; k++) box(b, fine() ? 0.026 : 0.04, 0.016, 0.74, k % 2 ? OLIVE : OLIVE_DK, [x - len / 2 + ((k + 0.5) * len) / n, DECK + 0.009, 0]);
    for (const z of [-0.37, 0, 0.37]) box(b, len + 0.02, 0.022, 0.026, OLIVE, [x, DECK + 0.01, z]);
  }
  // traseira: a chapa, os dois escapes no alto e o berço do canhão dobrado
  for (const s of [-1, 1]) {
    crate(b, 0.045, 0.1, 0.26, 0.008, OLIVE_DK, [-1.185, 0.53, s * 0.2]);
    box(b, 0.012, 0.045, 0.2, VOID, [-1.21, 0.535, s * 0.2]);
    hull.glass.box(0.012, 0.024, 0.036, '#ffffff', [-1.18, 0.575, s * 0.39]);
  }
  for (const s of [-1, 1]) box(b, 0.02, 0.09, 0.03, OLIVE_DK, [-1.12, DECK + 0.035, s * 0.05], [s * -0.35, 0, 0]);
  // lona enrolada e galões sobre as caixas da direita
  cyl(b, 0.05, 0.05, 0.4, ROLL, [-0.38, FENDER + 0.155, OUT - 0.125], ALONG_X, 7);
  for (const x of [-0.5, -0.26]) cyl(b, 0.053, 0.053, 0.018, HARD, [x, FENDER + 0.155, OUT - 0.125], ALONG_X, 7);
  // cor da nação: um painel liso em cada aba lateral e a faixa atravessada no convés do motor (lê de cima)
  for (const s of [-1, 1]) hull.accent.box(0.34, 0.056, 0.006, '#ffffff', [-0.02, 0.478, s * (OUT + 0.002)]);
  hull.accent.box(0.06, 0.012, 0.74, '#ffffff', [-0.66, DECK + 0.006, 0]);
  return finishLayers(hull.build());
}

// ------------------------------------------------------------------ torre

/** Contorno da torre vista de cima, de um lado (z ≥ 0), na altura `y`, encolhido por `k` em torno do centro. */
const outline = (y: number, k: number, pts: [number, number][], cx = 0): V3[] => mirrored(pts.map(([x, z]): V3 => [cx + (x - cx) * k, y, z * k]));

function buildTurret(): ModelLayers {
  const t = layers();
  const b = t.body;
  cyl(b, 0.42, 0.43, 0.02, OLIVE_DK, [0, 0.006, 0], undefined, 16);
  // corpo fundido: mais largo a um terço da altura, fechando em curva até o teto
  const plan: [number, number][] = [
    [0.4, 0.24],
    [0.31, 0.36],
    [0.1, 0.435],
    [-0.14, 0.435],
    [-0.34, 0.37],
    [-0.42, 0.24],
  ];
  convex(b, [...outline(0.015, 0.93, plan), ...outline(0.12, 1, plan), ...outline(0.27, 0.95, plan), ...outline(0.35, 0.82, plan), ...outline(0.375, 0.66, plan)], OLIVE);
  // nuca: sai do corpo, suspensa sobre o convés do motor
  const neck: [number, number][] = [
    [-0.2, 0.34],
    [-0.5, 0.31],
    [-0.68, 0.24],
    [-0.74, 0.13],
  ];
  convex(b, [...outline(0.1, 0.84, neck, -0.3), ...outline(0.17, 1, neck, -0.3), ...outline(0.28, 0.98, neck, -0.3), ...outline(0.352, 0.84, neck, -0.3)], OLIVE);
  // mantelete: o focinho largo e redondo, com as pontas mais estreitas
  {
    const pts: V3[] = [];
    const [cx, cy] = [0.37, 0.185];
    for (const [z, k] of [
      [0.2, 1],
      [0.3, 0.93],
      [0.355, 0.7],
    ] as const)
      for (let i = 0; i <= 6; i++) {
        const a = -Math.PI / 2 + (i / 6) * Math.PI;
        for (const s of [-1, 1]) pts.push([cx + Math.cos(a) * 0.185 * k, cy + Math.sin(a) * 0.158 * k, s * z]);
      }
    for (const s of [-1, 1]) pts.push([cx - 0.06, cy + 0.15, s * 0.3], [cx - 0.06, cy - 0.15, s * 0.3]);
    convex(b, pts, OLIVE_LT);
    // colar do cano, a mira e a metralhadora coaxial
    lathe(
      b,
      [
        [0.5, 0.105],
        [0.565, 0.098],
        [0.62, 0.078],
        [0.62, 0],
      ],
      OLIVE_DK,
      [0, cy, 0],
      10,
    );
    for (const [z, y] of [
      [0.2, 0.235],
      [-0.2, 0.2],
    ] as const)
      cyl(b, 0.017, 0.017, 0.02, VOID, [0.533, y, z], ALONG_X, 6);
    // costura e a fileira de parafusos no alto do mantelete
    box(b, 0.02, 0.014, 0.56, OLIVE_DK, [0.315, 0.347, 0]);
    if (fine()) for (let k = 0; k < 9; k++) box(b, 0.016, 0.014, 0.016, HARD, [0.345, 0.343, -0.24 + k * 0.06]);
  }
  // cúpula do comandante à direita: anel com os blocos de visão, a tampa aberta para trás e o comandante
  {
    const [cx, cz] = [-0.1, 0.17];
    cyl(b, 0.125, 0.145, 0.055, OLIVE_DK, [cx, 0.395, cz], undefined, 10);
    cyl(b, 0.09, 0.1, 0.02, VOID, [cx, 0.418, cz], undefined, 9);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.5;
      box(b, 0.034, 0.034, 0.062, OLIVE, [cx + Math.cos(a) * 0.118, 0.43, cz - Math.sin(a) * 0.118], [0, a, 0]);
      t.glass.box(0.006, 0.018, 0.045, '#ffffff', [cx + Math.cos(a) * 0.137, 0.432, cz - Math.sin(a) * 0.137], [0, a, 0]);
    }
    cyl(b, 0.095, 0.095, 0.02, OLIVE, [cx - 0.155, 0.505, cz], [0, 0, 1.25], 10);
    hatchCrew(b, cx, 0.365, cz);
  }
  // escotilha do municiador à esquerda, com o periscópio
  crate(b, 0.24, 0.026, 0.17, 0.012, OLIVE_DK, [-0.08, 0.383, -0.17]);
  box(b, 0.045, 0.04, 0.06, HARD, [0.14, 0.385, -0.15]);
  box(b, 0.045, 0.04, 0.06, HARD, [0.16, 0.385, 0.12]);
  // ventilador em cogumelo na nuca
  cyl(b, 0.05, 0.06, 0.03, OLIVE_DK, [-0.4, 0.367, 0.12], undefined, 8);
  // metralhadora do teto: pino, caixa da arma, cano com a luva e a caixa de munição
  {
    const [x, y, z] = [-0.4, 0.5, -0.06];
    cyl(b, 0.014, 0.022, 0.13, DARK, [x, y - 0.075, z], undefined, 5);
    box(b, 0.19, 0.05, 0.045, DARK, [x + 0.03, y, z]);
    cyl(b, 0.017, 0.017, 0.12, DARK, [x + 0.18, y + 0.005, z], ALONG_X, 6);
    cyl(b, 0.01, 0.01, 0.24, DARK, [x + 0.34, y + 0.005, z], ALONG_X, 5);
    crate(b, 0.09, 0.07, 0.06, 0.008, OLIVE_DK, [x + 0.02, y - 0.005, z - 0.055]);
  }
  // elos de reserva na lateral esquerda: duas colunas presas à fundição
  for (const [x, yaw, z] of [
    [0.02, 0.0, 0.452],
    [-0.2, -0.13, 0.44],
  ] as const)
    for (let k = 0; k < 3; k++) {
      const y = 0.1 + k * 0.075;
      const zz = -(z - (k === 2 ? 0.022 : k === 1 ? 0.006 : 0));
      box(b, 0.17, 0.056, 0.024, LINK, [x, y, zz], [k === 2 ? 0.2 : 0.05, yaw, 0]);
      if (fine() || k === 1) for (const d of [-0.055, 0.055]) box(b, 0.034, 0.07, 0.016, TREAD_DK, [x + d, y, zz - 0.014], [k === 2 ? 0.2 : 0.05, yaw, 0]);
    }
  // porta de cartuchos e a caixa presa à direita
  crate(b, 0.14, 0.1, 0.05, 0.01, OLIVE_DK, [0.06, 0.19, 0.445]);
  // grade da nuca com a lona
  cyl(b, 0.045, 0.045, 0.34, ROLL, [-0.775, 0.2, 0], ALONG_Z, 7);
  for (const z of [-0.11, 0.11]) box(b, 0.1, 0.02, 0.025, HARD, [-0.75, 0.15, z]);
  // orelhas de içar (três argolas grossas no teto)
  for (const [x, z, r] of [
    [0.24, 0.24, 0.6],
    [0.24, -0.24, -0.6],
    [-0.62, 0.0, 1.57],
  ] as const) {
    const ring = new THREE.TorusGeometry(0.032, 0.011, 3, 4, Math.PI);
    b.add(ring, OLIVE_DK, { pos: [x, 0.342, z], rot: [0, r, 0], scale: [1, 1.4, 1] });
  }
  // antena curta na nuca
  box(b, 0.035, 0.03, 0.035, HARD, [-0.56, 0.36, -0.17]);
  cyl(b, 0.007, 0.009, 0.34, DARK, [-0.57, 0.53, -0.17], [0, 0, 0.07], 4);
  // cor da nação: painel no teto da nuca (o que se lê na câmera do jogo) e um de cada lado dela
  t.accent.box(0.17, 0.01, 0.42, '#ffffff', [-0.465, 0.353, 0]);
  for (const s of [-1, 1]) t.accent.box(0.2, 0.075, 0.01, '#ffffff', [-0.545, 0.225, s * 0.297], [0, s * -0.35, 0]);
  return finishLayers(t.build());
}

// ------------------------------------------------------------------ canhão

/** Canhão de 90 mm: tubo liso que afina e o freio de boca bojudo, com as duas janelas de cada lado. */
function buildGun(): ModelLayers {
  const l = layers();
  const g = l.body;
  const L = GUN_LEN;
  lathe(
    g,
    [
      [0, 0],
      [0, 0.066],
      [0.3, 0.064],
      [L - 0.27, 0.046],
      [L - 0.265, 0.056],
      [L - 0.225, 0.058],
      [L - 0.19, 0.084],
      [L - 0.03, 0.084],
      [L, 0.07],
      [L, 0.04],
    ],
    OLIVE_LT,
    [0, 0, 0],
    11,
  );
  bore(g, L, 0.04, 0.16, 9);
  for (const s of [-1, 1])
    for (const x of [L - 0.148, L - 0.068]) {
      convex(
        g,
        [-1, 1].flatMap((k): V3[] => [
          [x + k * 0.026, 0.05, s * 0.06],
          [x + k * 0.026, -0.05, s * 0.06],
          [x + k * 0.026, 0.038, s * 0.0855],
          [x + k * 0.026, -0.038, s * 0.0855],
        ]),
        VOID,
      );
    }
  return finishLayers(l.build());
}

// ------------------------------------------------------------------ montagem

export function pershing(): PilotVehicle {
  const loop = PERSHING_LOOP;
  const wheels = [1, -1].flatMap((s) => {
    const z = s * TZ;
    return [
      { geo: roadWheel(s), at: WHEEL_XS.map((x): V3 => [x, WHEEL_Y, z]), r: WHEEL_R, kind: 'road' as const },
      { geo: rollerWheel(s), at: ROLLER_XS.map((x): V3 => [x, 0.408, z]), r: ROLLER_R, kind: 'drive' as const },
      { geo: sprocketWheel(s), at: [[SPROCKET.x, SPROCKET.y, z] as V3], r: SPROCKET.r, kind: 'drive' as const },
      { geo: roadWheel(s, IDLER.r - 0.01), at: [[IDLER.x, IDLER.y, z] as V3], r: IDLER.r, kind: 'drive' as const },
    ];
  });
  return {
    hull: buildHull(),
    turret: buildTurret(),
    turretPivot: [...TURRET_PIVOT],
    muzzle: [GUN_PIVOT[0] + GUN_LEN + 0.01, GUN_PIVOT[1], 0],
    guns: [{ layers: buildGun(), pivot: [...GUN_PIVOT], elev: 0, muzzle: [GUN_LEN + 0.01, 0, 0], recoil: 0.34 }],
    shot: 'apfsds',
    exhaust: [-1.23, 0.54, 0.2],
    gear: {
      motion: {
        treads: { links: [], loop: { path: loop, plate: plate(loop.pitch), z: TZ }, pitch: loop.pitch, gauge: TZ, width: TW, length: 2.4 },
        wheels,
      },
    },
  };
}
