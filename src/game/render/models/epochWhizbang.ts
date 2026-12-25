import * as THREE from 'three';
import { bogieWheel, returnRoller, spokedWheel, trackPlate, type WheelTones } from './epochTracks39.ts';
import { layers, type ModelLayers } from './kit.ts';
import { paint, type V3 } from './soldierPrims.ts';
import { trackLoop, type TrackLoop } from './trackLoop.ts';
import { ALONG_X, ALONG_Z, bore, box, convex, crate, cyl, fine, finishLayers, lathe, mirrored, VOID, type PilotVehicle } from './vehicleKit.ts';

/**
 * Lança-foguetes da Segunda Grande Guerra: T40 Whizbang (25/12, `docs/VEICULOS_EPOCA.md`), pelas imagens 4 e 5 enviadas pelo
 * responsável pelo projeto (as outras três mostram o T34 Calliope, o irmão de tubos finos). O mesmo carro para todos os
 * países; só a cor da nação muda. Os números, letreiros e estrelas das referências não entram.
 *
 * O que faz o Whizbang ser reconhecido de longe, em ordem:
 * - a caixa larga e chata sobre a torre, com duas fileiras de dez bocas quadradas, que ergue para atirar;
 * - o casco fundido do Sherman, alto e todo arredondado, com o nariz bojudo de três peças aparafusadas;
 * - três truques por lado, cada um com duas rodas e um rolete, e a esteira à vista.
 *
 * Referencial: frente = +x, cima = +y, direita = +z. Mesma escala do Pershing (1 m ≈ 0,40).
 */

// ------------------------------------------------------------------ cores

/** Verde-oliva mais fechado que o do Pershing, e o mesmo tom em peça de outra fornada. */
const OLIVE = paint('#6b754c', 'armor');
const OLIVE_DK = paint('#58613f', 'armor');
const OLIVE_LT = paint('#7a8458', 'armor');
const SHADE = paint('#3f4632', 'armor');
const DARK = paint('#35362f', 'gunmetal');
const TONES: WheelTones = { base: OLIVE, dark: OLIVE_DK, light: OLIVE_LT, shade: SHADE };

// ------------------------------------------------------------------ medidas

const TZ = 0.44;
const TW = 0.17;
const WHEEL_R = 0.102;
const WHEEL_Y = 0.042 + WHEEL_R;
/** Centro dos três truques; em cada um, duas rodas. */
const BOGIES = [0.58, 0.04, -0.5];
const WHEEL_XS = BOGIES.flatMap((x) => [x + 0.125, x - 0.125]);
const SPROCKET = { x: 0.99, y: 0.325, r: 0.132 };
const IDLER = { x: -0.95, y: 0.28, r: 0.12 };
const ROLLER_R = 0.036;
const ROLLER_Y = 0.394;

/** A volta da esteira: motriz na frente, tensora atrás, as rodas das pontas e os roletes. */
export const WHIZBANG_LOOP: TrackLoop = trackLoop(
  [
    [SPROCKET.x, SPROCKET.y, SPROCKET.r],
    [IDLER.x, IDLER.y, IDLER.r],
    [WHEEL_XS[0]!, WHEEL_Y, WHEEL_R + 0.006],
    [WHEEL_XS[5]!, WHEEL_Y, WHEEL_R + 0.006],
    ...BOGIES.map((x): [number, number, number] => [x, ROLLER_Y, ROLLER_R + 0.004]),
  ],
  0.112,
);

const SPONSON = 0.5;
const DECK = 0.755;
/** Meia largura do casco entre as esteiras. */
const HALF = 0.335;
const TURRET_PIVOT: V3 = [0.07, DECK - 0.005, 0];
const GUN_Y = 0.15;
/** Dobradiça do lançador, atrás do centro da torre e acima do teto. */
const HINGE: V3 = [-0.2, 0.365, 0];
/** Caixa do lançador: comprimento, meia largura, altura; dez colunas por duas fileiras. */
const LEN = 0.84;
const [X0, X1] = [-0.2, LEN - 0.2];
const COLS = 10;
const CELL = 0.095;
const BOXW = (COLS * CELL) / 2 + 0.014;
const ROW = 0.104;

// ------------------------------------------------------------------ casco

function buildHull(): ModelLayers {
  const hull = layers();
  const b = hull.body;
  // casco de baixo, entre as esteiras
  convex(
    b,
    mirrored([
      [0.95, 0.24, HALF],
      [0.95, SPONSON, HALF],
      [0.8, 0.18, HALF],
      [-0.95, 0.18, HALF],
      [-1.06, 0.32, HALF],
      [-1.06, SPONSON, HALF],
    ]),
    SHADE,
  );
  // casco de cima fundido: a barriga larga sobre as esteiras e o ombro redondo até o teto
  convex(
    b,
    mirrored([
      [1.05, 0.49, 0.36],
      [0.98, 0.49, 0.47],
      [0.96, 0.575, 0.36],
      [0.86, 0.57, 0.46],
      [0.72, SPONSON, 0.525],
      [0.7, 0.7, 0.32],
      [0.62, 0.66, 0.44],
      [0.5, DECK, 0.28],
      [0.46, 0.7, 0.42],
      [0.46, 0.6, 0.515],
      [-0.86, 0.6, 0.52],
      [-0.86, 0.7, 0.43],
      [-0.84, DECK, 0.29],
      [-1.1, 0.66, 0.33],
      [-1.13, 0.57, 0.44],
      [-1.13, SPONSON, 0.47],
      [-0.98, SPONSON, 0.525],
    ]),
    OLIVE,
  );
  // nariz da transmissão: três peças bojudas com os flanges aparafusados entre elas
  const nose = (z0: number, z1: number, r: number, tone: string) => {
    const pts: V3[] = [];
    for (let k = 0; k <= 7; k++) {
      const a = -Math.PI * 0.62 + (k / 7) * Math.PI * 1.12;
      for (const z of [z0, z1]) pts.push([0.985 + Math.cos(a) * r, 0.345 + Math.sin(a) * r * 1.08, z]);
    }
    convex(b, pts, tone);
  };
  nose(-0.115, 0.115, 0.155, OLIVE);
  for (const s of [-1, 1]) {
    nose(s * 0.115, s * 0.325, 0.15, OLIVE);
    nose(s * 0.1, s * 0.135, 0.174, OLIVE_DK);
    if (fine())
      for (let k = 0; k < 6; k++) {
        const a = -0.7 + k * 0.36;
        box(b, 0.014, 0.02, 0.05, SHADE, [0.985 + Math.cos(a) * 0.176, 0.345 + Math.sin(a) * 0.19, s * 0.1175], [0, 0, a]);
      }
    // redução da motriz
    cyl(b, 0.075, 0.1, 0.06, OLIVE_DK, [SPROCKET.x, SPROCKET.y, s * (HALF + 0.012)], [s * (Math.PI / 2), 0, 0], 8);
    // para-lama curto da frente
    convex(
      b,
      [
        [0.9, 0.51, s * 0.36],
        [0.9, 0.51, s * 0.53],
        [1.1, 0.492, s * 0.36],
        [1.1, 0.492, s * 0.53],
        [1.14, 0.462, s * 0.36],
        [1.14, 0.462, s * 0.53],
        [0.9, 0.496, s * 0.36],
        [0.9, 0.496, s * 0.53],
      ],
      OLIVE_DK,
    );
    // escotilhas do motorista e do ajudante, com o capuz e o periscópio
    crate(b, 0.2, 0.075, 0.2, 0.024, OLIVE, [0.6, 0.715, s * 0.215]);
    crate(b, 0.15, 0.024, 0.18, 0.01, OLIVE_DK, [0.575, 0.763, s * 0.215]);
    box(b, 0.03, 0.03, 0.07, SHADE, [0.66, 0.768, s * 0.215]);
    // farol com o arco de proteção
    cyl(b, 0.03, 0.024, 0.045, OLIVE_DK, [0.945, 0.605, s * 0.375], ALONG_X, 7);
    const lens = new THREE.CircleGeometry(0.024, 7);
    lens.rotateY(Math.PI / 2);
    hull.glass.add(lens, '#ffffff', { pos: [0.9685, 0.605, s * 0.375] });
    const hoop = new THREE.TorusGeometry(0.06, 0.009, 3, 5, Math.PI);
    b.add(hoop, OLIVE_DK, { pos: [0.985, 0.565, s * 0.375], rot: [0, Math.PI / 2, 0], scale: [1, 1.5, 1] });
    // manilhas de reboque
    for (const d of [-0.024, 0.024]) box(b, 0.06, 0.055, 0.014, OLIVE_DK, [1.14, 0.29, s * 0.225 + d]);
    cyl(b, 0.012, 0.012, 0.075, DARK, [1.152, 0.29, s * 0.225], ALONG_Z, 5);
    // truques: o corpo fundido com a mola, o braço do rolete e as alavancas até as rodas
    for (const x of BOGIES) {
      const z = s * (HALF + 0.12);
      convex(
        b,
        [-0.045, 0.045].flatMap((d): V3[] => [
          [x - 0.07, 0.35, z + d],
          [x + 0.07, 0.35, z + d],
          [x - 0.075, 0.23, z + d],
          [x + 0.075, 0.23, z + d],
          [x - 0.045, 0.165, z + d * 0.8],
          [x + 0.045, 0.165, z + d * 0.8],
        ]),
        OLIVE_DK,
      );
      box(b, 0.05, 0.05, 0.05, SHADE, [x, 0.375, s * (HALF + 0.03)]);
      box(b, 0.09, 0.018, 0.1, OLIVE, [x, 0.357, z]);
      for (const d of [-1, 1]) box(b, 0.15, 0.04, 0.026, OLIVE, [x + d * 0.07, 0.185, z + s * 0.05], [0, 0, d * 0.42]);
    }
    // caixas e ferramentas na traseira
    crate(b, 0.2, 0.07, 0.09, 0.012, OLIVE_DK, [-0.66, 0.72, s * 0.41]);
    hull.glass.box(0.01, 0.022, 0.034, '#ffffff', [-1.115, 0.6, s * 0.4]);
  }
  // metralhadora do casco à direita
  b.add(new THREE.SphereGeometry(0.05, 7, 4), OLIVE_DK, { pos: [0.875, 0.605, 0.235] });
  cyl(b, 0.011, 0.012, 0.13, DARK, [0.97, 0.63, 0.235], [0, 0, -Math.PI / 2 + 0.12], 5);
  // convés do motor: a tampa blindada das entradas de ar e as portas
  crate(b, 0.13, 0.05, 0.46, 0.018, OLIVE_DK, [-0.46, DECK + 0.012, 0]);
  crate(b, 0.3, 0.02, 0.44, 0.01, OLIVE_DK, [-0.72, DECK + 0.002, 0]);
  box(b, 0.3, 0.012, 0.014, SHADE, [-0.72, DECK + 0.01, 0]);
  // traseira: a chapa recuada, o defletor do escape e as portas do motor
  crate(b, 0.03, 0.2, 0.42, 0.01, OLIVE_DK, [-1.065, 0.375, 0]);
  box(b, 0.1, 0.02, 0.6, OLIVE_DK, [-1.12, 0.485, 0], [0, 0, 0.35]);
  // cor da nação: um painel no ombro de cada lado e a faixa atravessada no convés do motor (lê de cima)
  for (const s of [-1, 1]) hull.accent.box(0.5, 0.075, 0.008, '#ffffff', [-0.2, 0.547, s * 0.524]);
  hull.accent.box(0.07, 0.012, 0.5, '#ffffff', [-0.92, 0.728, 0], [0, 0, 0.33]);
  return finishLayers(hull.build());
}

// ------------------------------------------------------------------ torre

const outline = (y: number, k: number, pts: [number, number][]): V3[] => mirrored(pts.map(([x, z]): V3 => [x * k, y, z * k]));

function buildTurret(): ModelLayers {
  const t = layers();
  const b = t.body;
  cyl(b, 0.34, 0.35, 0.02, OLIVE_DK, [0, 0.008, 0], undefined, 14);
  // corpo fundido do Sherman: redondo, com a nuca curta atrás
  const plan: [number, number][] = [
    [0.33, 0.2],
    [0.2, 0.32],
    [0, 0.36],
    [-0.22, 0.33],
    [-0.4, 0.23],
    [-0.46, 0.1],
  ];
  convex(b, [...outline(0.02, 0.92, plan.slice(0, 5)), ...outline(0.1, 1, plan), ...outline(0.21, 0.96, plan), ...outline(0.275, 0.8, plan), ...outline(0.293, 0.62, plan)], OLIVE);
  // escudo do canhão: chapa larga e curva, com o colar
  {
    const pts: V3[] = [];
    for (const [z, k] of [
      [0.13, 1],
      [0.21, 0.86],
    ] as const)
      for (let i = 0; i <= 5; i++) {
        const a = -Math.PI / 2 + (i / 5) * Math.PI;
        for (const s of [-1, 1]) pts.push([0.29 + Math.cos(a) * 0.12 * k, GUN_Y + Math.sin(a) * 0.115 * k, s * z]);
      }
    convex(b, pts, OLIVE_LT);
  }
  const L = 1.16;
  lathe(
    b,
    [
      [0.38, 0.066],
      [0.47, 0.06],
      [0.475, 0.043],
      [0.62, 0.038],
      [L - 0.03, 0.03],
      [L - 0.025, 0.034],
      [L, 0.034],
      [L, 0.022],
    ],
    OLIVE_DK,
    [0, GUN_Y, 0],
    9,
  );
  const mouth = layers();
  bore(mouth.body, L, 0.022, 0.1, 7);
  b.merge(mouth.body.build(), new THREE.Matrix4().makeTranslation(0, GUN_Y, 0));
  // cúpula do comandante e a escotilha do municiador, sob o lançador
  cyl(b, 0.1, 0.115, 0.035, OLIVE_DK, [-0.06, 0.3, 0.13], undefined, 9);
  crate(b, 0.16, 0.022, 0.14, 0.01, OLIVE_DK, [-0.08, 0.294, -0.13]);
  // armação: um pé em cada lado da torre, a escora da frente e o eixo que atravessa
  for (const s of [-1, 1]) {
    const z = s * 0.385;
    crate(b, 0.2, 0.06, 0.08, 0.012, OLIVE_DK, [HINGE[0] + 0.03, 0.12, s * 0.36]);
    convex(
      b,
      [-0.018, 0.018].flatMap((d): V3[] => [
        [HINGE[0] - 0.1, 0.1, z + d],
        [HINGE[0] + 0.14, 0.1, z + d],
        [HINGE[0] - 0.045, HINGE[1] + 0.03, z + d],
        [HINGE[0] + 0.045, HINGE[1] + 0.03, z + d],
      ]),
      OLIVE,
    );
    cyl(b, 0.04, 0.04, 0.06, DARK, [HINGE[0], HINGE[1], z], ALONG_Z, 8);
  }
  cyl(b, 0.02, 0.02, 0.76, DARK, [HINGE[0], HINGE[1], 0], ALONG_Z, 6);
  return finishLayers(t.build());
}

// ------------------------------------------------------------------ lançador

/** Centro de cada boca; a salva sai das pontas para o meio, alternando os lados e as fileiras. */
const TUBES: V3[] = [];
for (let c = 0; c < COLS / 2; c++)
  for (const [s, r] of [
    [-1, 1],
    [1, 0],
    [1, 1],
    [-1, 0],
  ] as const)
    TUBES.push([X1 - 0.075, 0.072 + r * ROW, s * (COLS / 2 - 0.5 - c) * CELL]);

/** Caixa de chapa com vinte bocas quadradas na frente, as saídas dos gases atrás e as abas laterais (dobradiça na origem). */
function buildPod(): ModelLayers {
  const pod = layers();
  const b = pod.body;
  const y0 = 0.072 - ROW / 2;
  const h = ROW * 2;
  const mid = (X0 + X1) / 2;
  // chapas de fora
  for (const y of [y0, y0 + h]) box(b, LEN, 0.014, BOXW * 2, OLIVE, [mid, y, 0]);
  for (const s of [-1, 1]) box(b, LEN, h, 0.014, OLIVE, [mid, y0 + h / 2, s * BOXW]);
  // fundo escuro das bocas, na frente e atrás, e a grade que as separa
  box(b, LEN - 0.15, h - 0.01, BOXW * 2 - 0.01, VOID, [mid - 0.05, y0 + h / 2, 0]);
  for (const [x, d] of [
    [X1 - 0.06, 0.12],
    [X0 + 0.012, 0.024],
  ] as const) {
    box(b, d, 0.012, BOXW * 2, OLIVE_DK, [x, y0 + h / 2, 0]);
    for (let c = 1; c < COLS; c++) box(b, d, h, 0.01, OLIVE_DK, [x, y0 + h / 2, (c - COLS / 2) * CELL]);
  }
  // moldura da frente: o rebordo que emoldura as duas fileiras
  for (const y of [y0 - 0.004, y0 + h + 0.004]) box(b, 0.05, 0.026, BOXW * 2 + 0.04, OLIVE_DK, [X1 - 0.02, y, 0]);
  for (const s of [-1, 1]) box(b, 0.05, h + 0.034, 0.026, OLIVE_DK, [X1 - 0.02, y0 + h / 2, s * (BOXW + 0.007)]);
  // nervuras por cima e por baixo
  for (const x of [X0 + 0.16, X0 + 0.44]) {
    box(b, 0.036, 0.018, BOXW * 2 + 0.012, OLIVE_DK, [x, y0 + h + 0.012, 0]);
    box(b, 0.036, 0.024, BOXW * 2 + 0.012, OLIVE_DK, [x, y0 - 0.014, 0]);
  }
  // abas de proteção atrás, abertas para fora, e as orelhas que prendem a caixa ao eixo
  for (const s of [-1, 1]) {
    box(b, 0.17, h * 0.92, 0.014, OLIVE_DK, [X0 - 0.06, y0 + h / 2, s * (BOXW + 0.028)], [0, s * 0.32, 0]);
    box(b, 0.11, 0.09, 0.024, OLIVE_DK, [0, 0.012, s * 0.33]);
  }
  // cor da nação: a faixa larga no teto da caixa (é o que se vê de cima) e um painel de cada lado
  pod.accent.box(0.19, 0.012, BOXW * 2 - 0.12, '#ffffff', [X0 + 0.3, y0 + h + 0.01, 0]);
  for (const s of [-1, 1]) pod.accent.box(0.3, 0.1, 0.008, '#ffffff', [X0 + 0.42, y0 + h / 2, s * (BOXW + 0.008)]);
  return finishLayers(pod.build());
}

// ------------------------------------------------------------------ montagem

export function whizbang(): PilotVehicle {
  const loop = WHIZBANG_LOOP;
  const wheels = [1, -1].flatMap((s) => {
    const z = s * TZ;
    return [
      { geo: bogieWheel(s, WHEEL_R, 0.062, TONES), at: WHEEL_XS.map((x): V3 => [x, WHEEL_Y, z]), r: WHEEL_R, kind: 'road' as const },
      { geo: returnRoller(s, ROLLER_R, TONES), at: BOGIES.map((x): V3 => [x, ROLLER_Y, z]), r: ROLLER_R, kind: 'drive' as const },
      { geo: spokedWheel(s, SPROCKET.r - 0.02, 6, fine() ? 13 : 9, 0.056, TONES), at: [[SPROCKET.x, SPROCKET.y, z] as V3], r: SPROCKET.r, kind: 'drive' as const },
      { geo: spokedWheel(s, IDLER.r - 0.01, 6, 0, 0.042, TONES), at: [[IDLER.x, IDLER.y, z] as V3], r: IDLER.r, kind: 'drive' as const },
    ];
  });
  return {
    hull: buildHull(),
    turret: buildTurret(),
    turretPivot: [...TURRET_PIVOT],
    muzzle: [HINGE[0] + X1, HINGE[1] + 0.12, 0],
    pod: { layers: buildPod(), hinge: [...HINGE], tubes: TUBES.map((t): V3 => [...t]), stowed: 0.03, raised: 0.52, nose: '#5d6243' },
    exhaust: [-1.15, 0.42, 0.12],
    gear: {
      motion: {
        treads: { links: [], loop: { path: loop, plate: trackPlate(loop.pitch, TW), z: TZ }, pitch: loop.pitch, gauge: TZ, width: TW, length: 2.2 },
        wheels,
      },
    },
  };
}
