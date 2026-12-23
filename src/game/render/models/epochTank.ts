import * as THREE from 'three';
import { layers, PartBuilder, type ModelLayers } from './kit.ts';
import { paint, type V3 } from './soldierPrims.ts';
import { trackLoop, type TrackLoop } from './trackLoop.ts';
import { ALONG_X, ALONG_Z, bore, box, convex, crate, cyl, fine, finishGear, finishLayers, lathe, prism, VOID, WOOD, type PilotVehicle } from './vehicleKit.ts';

/**
 * Tanque da Primeira Grande Guerra: Renault FT-17 (23/12, `docs/VEICULOS_EPOCA.md`), pela imagem de referência do
 * responsável pelo projeto. O mesmo carro para todos os países; só a cor da nação muda (e nunca há insígnia).
 *
 * O que faz o FT-17 ser reconhecido de longe, em ordem:
 * - a tensora enorme na frente, mais alta que o nariz do casco, e a motriz pequena atrás: a esteira é a silhueta;
 * - o casco estreito entre as esteiras, com a caixa do motorista aberta (as duas portas para os lados);
 * - a torre cônica com o canhão curto numa moldura quadrada e a cúpula em cogumelo;
 * - de lado, a viga comprida sobre as rodinhas, o trilho de cima com a mola e a traseira em rampa com a cauda.
 *
 * Referencial: frente = +x, cima = +y, direita = +z. Escala dos soldados (1 m ≈ 0,61): ~2,2 de comprimento, 1,25 de
 * largura e 1,4 de altura, pouco mais alto que um homem, como o de verdade.
 */

// ------------------------------------------------------------------ cores

/** Chapa: areia; as manchas verde-acinzentadas saem do shader (camuflagem pintada à mão, `aCamo` ≥ 2). */
const PLATE = paint('#a3835c', 'armor');
/** Chapas sem mancha: portas abertas (a face de dentro, crua) e caixas. */
const BARE = paint('#8d7a5d', 'armor');
/** Por dentro da caixa do motorista. */
const INSIDE = paint('#76603f', 'armor');
/** Esteira e rodagem: aço com barro seco. */
const IRON = paint('#6a5b4d', 'tread');
const IRON_DK = paint('#51463c', 'tread');
/** Placas da esteira e garras. */
const TREAD = paint('#83715f', 'tread');
const TREAD_DK = paint('#6b5c4e', 'tread');
/** Furos das garras. */
const SLOT = paint('#14110f', 'tread');
/** Canhão e a mola; ferragens e travessas pintadas. */
const DARK = paint('#38352f', 'gunmetal');
const HARD = paint('#575044', 'armor');

const CAMO_1917 = { camo: new Set<string>([PLATE]), scale: 2 };
const finish = (l: ModelLayers) => finishLayers(l, CAMO_1917);

// ------------------------------------------------------------------ medidas

/** Centro da esteira (|z|) e largura da placa. */
const TZ = 0.47;
const TW = 0.27;
/** Raios de rolamento (a placa passa por fora). */
const IDLER = { x: 0.69, y: 0.435, r: 0.385 };
const SPROCKET = { x: -0.8, y: 0.47, r: 0.225 };
const ROAD_R = 0.062;
const ROAD_Y = 0.048 + ROAD_R;
const ROAD_XS = Array.from({ length: 9 }, (_, i) => 0.42 - i * 0.12);

/** Rodas em que a esteira se apoia: tensora, motriz e as rodinhas das pontas. */
const BELT: [number, number, number][] = [
  [IDLER.x, IDLER.y, IDLER.r],
  [SPROCKET.x, SPROCKET.y, SPROCKET.r],
  [ROAD_XS.at(-1)!, ROAD_Y, ROAD_R + 0.01],
  [ROAD_XS[0]!, ROAD_Y, ROAD_R + 0.01],
];

const TURRET_PIVOT: V3 = [0.12, 0.965, 0];
const GUN_PIVOT: V3 = [0.36, 0.125, 0];
const GUN_LEN = 0.4;

// ------------------------------------------------------------------ peças pequenas

const ID = new THREE.Matrix4();

/** Rebite: cabeça baixa de quatro faces (seis no Alto), com a base na chapa e apontando para `n`. */
function rivet(b: PartBuilder, at: V3, n: V3, r = 0.0135, color: string = PLATE): void {
  const g = new THREE.ConeGeometry(r * 1.1, r * 0.75, fine() ? 6 : 4, 1, true);
  g.translate(0, r * 0.36, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n).normalize()));
  b.add(g, color, { pos: at });
}
/** Fileira de `n` rebites de `a` até `c`. */
function rivets(b: PartBuilder, a: V3, c: V3, n: number, normal: V3, r?: number, color?: string): void {
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0.5 : i / (n - 1);
    rivet(b, [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k, a[2] + (c[2] - a[2]) * k], normal, r, color);
  }
}

// ------------------------------------------------------------------ rodagem

/** Placa da esteira: chapa larga, a garra na borda da frente com os dois furos e o guia de dentro (face de fora em −y). */
function plate(pitch: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const h = pitch / 2;
  convex(
    b,
    [-1, 1].flatMap((s): V3[] => [
      [-h, -0.008, (s * TW) / 2],
      [-h, 0.012, (s * TW) / 2],
      [h, -0.012, (s * TW) / 2],
      [h, 0.012, (s * TW) / 2],
    ]),
    TREAD,
  );
  // garra: uma barra atravessada, mais larga que a placa, sobrepondo o pino
  box(b, 0.042, 0.03, TW + 0.025, TREAD_DK, [h - 0.012, -0.018, 0]);
  for (const s of [-1, 1]) {
    const q = new THREE.PlaneGeometry(0.03, 0.058);
    q.rotateX(Math.PI / 2);
    b.add(q, SLOT, { pos: [h - 0.012, -0.0338, s * 0.056] });
  }
  // guia por dentro (corre entre as rodas)
  const guide = new THREE.ConeGeometry(0.032, 0.036, 4, 1, true);
  guide.rotateY(Math.PI / 4);
  b.add(guide, TREAD_DK, { pos: [0, 0.029, 0] });
  return finishGear(b.build());
}

/** Tensora da frente: aro largo, raios, cubo para fora. A peça que mais aparece no carro. */
function idlerWheel(side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const r = IDLER.r - 0.014;
  const w = 0.13;
  const rim = new THREE.LatheGeometry(
    [
      [r, -w / 2],
      [r, w / 2],
      [r - 0.05, w / 2],
      [r - 0.05, -w / 2],
      [r, -w / 2],
    ].map(([a, y]) => new THREE.Vector2(a, y)),
    16,
  );
  rim.rotateX(Math.PI / 2);
  b.add(rim, IRON);
  // miolo em chapa recuada, com os raios por cima
  cyl(b, r - 0.045, r - 0.045, 0.03, IRON_DK, [0, 0, 0], ALONG_Z, 12);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    box(b, r - 0.13, 0.042, 0.075, IRON, [Math.cos(a) * (r / 2 + 0.02), Math.sin(a) * (r / 2 + 0.02), side * 0.012], [0, 0, a]);
  }
  cyl(b, 0.1, 0.115, 0.1, IRON, [0, 0, side * 0.02], ALONG_Z, 10);
  cyl(b, 0.05, 0.056, 0.09, HARD, [0, 0, side * 0.1], ALONG_Z, 8);
  return finishGear(b.build());
}

/** Motriz de trás: disco vazado de oito dentes. */
function sprocketWheel(side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const r = SPROCKET.r - 0.03;
  cyl(b, r, r, 0.07, IRON, [0, 0, 0], ALONG_Z, 12);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    box(b, 0.05, 0.04, 0.06, IRON, [Math.cos(a) * (r - 0.006), Math.sin(a) * (r - 0.006), 0], [0, 0, a]);
  }
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const hole = new THREE.CircleGeometry(0.034, 6);
    if (side < 0) hole.rotateY(Math.PI);
    b.add(hole, VOID, { pos: [Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, side * 0.037] });
  }
  cyl(b, 0.05, 0.06, 0.06, HARD, [0, 0, side * 0.055], ALONG_Z, 7);
  return finishGear(b.build());
}

/** Rodinha de apoio com os dois flanges. */
function roadWheel(side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  // sem a tampa de dentro (fica contra o casco)
  b.add(new THREE.CylinderGeometry(ROAD_R, ROAD_R, 0.13, 7, 1, true), IRON_DK, { rot: ALONG_Z });
  const cap = new THREE.CircleGeometry(ROAD_R, 7);
  if (side < 0) cap.rotateY(Math.PI);
  b.add(cap, IRON_DK, { pos: [0, 0, side * 0.065] });
  if (fine()) cyl(b, 0.022, 0.026, 0.02, HARD, [0, 0, side * 0.072], ALONG_Z, 5);
  return finishGear(b.build());
}

// ------------------------------------------------------------------ casco

/** Um lado da suspensão (s = lado): viga sobre as rodinhas, trilho de cima, mola, braço da tensora. */
function suspension(b: PartBuilder, s: number): void {
  const out = s * (TZ + 0.095);
  const inn = s * (TZ - 0.1);
  // viga comprida: a frente em bico para baixo, a traseira subindo até a motriz
  const beam: [number, number][] = [
    [0.5, 0.325],
    [0.5, 0.265],
    [0.36, 0.115],
    [-0.52, 0.115],
    [-0.7, 0.26],
    [-0.74, 0.4],
    [-0.62, 0.4],
    [-0.5, 0.345],
  ];
  // o bojo de trás é côncavo: a viga e a subida para a motriz em dois sólidos
  prism(b, [beam[0]!, beam[1]!, beam[2]!, beam[3]!, [-0.6, 0.18], [-0.6, 0.325]], out - s * 0.035, out, PLATE);
  prism(b, [[-0.5, 0.325], [-0.52, 0.135], beam[4]!, [-0.8, 0.44], [-0.8, 0.52], [-0.72, 0.52]], out - s * 0.034, out - s * 0.002, PLATE);
  // tampa da viga (o degrau que se vê de cima) e a aba rebitada de baixo
  box(b, 1.08, 0.014, 0.19, PLATE, [-0.04, 0.33, (out + inn) / 2 + s * 0.002]);
  box(b, 0.9, 0.024, 0.016, HARD, [-0.08, 0.125, out + s * 0.006]);
  box(b, 0.215, 0.024, 0.016, HARD, [0.43, 0.2, out + s * 0.006], [0, 0, 0.82]);
  rivets(b, [0.4, 0.29, out], [-0.55, 0.29, out], 9, [0, 0, s]);
  rivets(b, [0.32, 0.158, out], [-0.5, 0.158, out], fine() ? 13 : 8, [0, 0, s], 0.011);
  // caixinha de graxa sobre a viga
  crate(b, 0.13, 0.05, 0.07, 0.01, HARD, [0.1, 0.36, out - s * 0.05]);
  // trilho de cima (carrega a esteira), inclinado como ela, com os parafusos e o rolete em cada ponta
  const rail = (x: number) => 0.7 + (x - 0.2) * 0.085;
  const tilt = Math.atan(0.085);
  box(b, 0.98, 0.06, 0.035, PLATE, [-0.16, rail(-0.16) - 0.02, out - s * 0.02], [0, 0, tilt]);
  box(b, 0.98, 0.03, 0.12, HARD, [-0.16, rail(-0.16) - 0.012, s * TZ], [0, 0, tilt]);
  for (let k = 0; k < 6; k++) {
    const x = 0.28 - k * 0.175;
    rivet(b, [x, rail(x) - 0.02, out - s * 0.002], [0, 0, s], 0.02, HARD);
  }
  // mola helicoidal na frente do trilho, entre os dois pratos
  const sx = 0.325;
  const sz = out - s * 0.045;
  cyl(b, 0.022, 0.022, 0.32, DARK, [sx, 0.51, sz], undefined, 5);
  cyl(b, 0.058, 0.062, 0.03, HARD, [sx, 0.35, sz], undefined, 7);
  for (let k = 0; k < 6; k++) cyl(b, 0.052, 0.052, 0.022, k % 2 ? IRON : IRON_DK, [sx, 0.392 + k * 0.045, sz], [0.09 * s, 0, 0.08], 7);
  cyl(b, 0.055, 0.05, 0.028, HARD, [sx, 0.665, sz], undefined, 7);
  // tirante ao lado da mola e o suporte de trás do trilho
  box(b, 0.05, 0.36, 0.03, HARD, [0.215, 0.52, out - s * 0.012], [0, 0, 0.1]);
  cyl(b, 0.034, 0.034, 0.045, HARD, [0.2, 0.685, out - s * 0.008], ALONG_Z, 7);
  box(b, 0.045, 0.24, 0.03, HARD, [-0.56, 0.5, out - s * 0.012], [0, 0, 0.12]);
  // braço que segura o cubo da tensora, preso na ponta da viga
  box(b, 0.24, 0.045, 0.035, HARD, [0.6, 0.375, out + s * 0.022], [0, 0, 0.42]);
  box(b, 0.1, 0.1, 0.04, HARD, [IDLER.x, IDLER.y - 0.004, out + s * 0.026]);
  cyl(b, 0.032, 0.036, 0.04, IRON, [IDLER.x, IDLER.y, out + s * 0.056], ALONG_Z, 6);
}

/** Porta aberta do motorista: chapa crua por dentro, com as dobradiças e o ferrolho. */
function door(b: PartBuilder, at: V3, rot: V3, w: number, d: number): void {
  const p = new PartBuilder();
  box(p, w, 0.018, d, PLATE, [0, -0.005, 0]);
  box(p, w - 0.012, 0.012, d - 0.012, BARE, [0, 0.006, 0]);
  for (const x of [-w * 0.32, w * 0.32]) box(p, 0.03, 0.016, 0.07, HARD, [x, 0.018, -d / 2 + 0.05]);
  box(p, 0.09, 0.018, 0.022, HARD, [0, 0.018, d / 2 - 0.05]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) rivet(p, [x * (w / 2 - 0.022), 0.012, z * (d / 2 - 0.022)], [0, 1, 0], 0.01, BARE);
  const g = p.build();
  g.rotateX(rot[0]);
  g.rotateY(rot[1]);
  g.rotateZ(rot[2]);
  g.translate(...at);
  b.merge(g, ID);
}

function buildHull(): ModelLayers {
  const hull = layers();
  const b = hull.body;
  for (const s of [-1, 1]) suspension(b, s);
  // travessa entre as duas tensoras e a de trás, com os mancais
  box(b, 0.1, 0.06, 0.62, HARD, [0.72, 0.265, 0]);
  for (const s of [-1, 1])
    prism(
      b,
      [
        [0.64, 0.235],
        [0.8, 0.235],
        [0.74, 0.46],
        [0.65, 0.46],
      ],
      s * 0.335,
      s * 0.375,
      HARD,
    );
  box(b, 0.09, 0.09, 0.62, HARD, [SPROCKET.x, SPROCKET.y, 0]);
  // casco de baixo, entre as esteiras: fundo reto e a traseira subindo
  prism(
    b,
    [
      [0.5, 0.2],
      [0.5, 0.8],
      [-0.86, 0.8],
      [-0.98, 0.7],
      [-0.98, 0.42],
      [-0.72, 0.2],
    ],
    -0.25,
    0.25,
    PLATE,
  );
  // caixa do motorista: aberta em cima, em chapas (dá para ver dentro)
  {
    const cheek: [number, number][] = [
      [0.93, 0.36],
      [0.95, 0.63],
      [0.6, 0.83],
      [0.46, 0.83],
      [0.46, 0.2],
      [0.74, 0.2],
    ];
    for (const s of [-1, 1]) {
      prism(b, cheek, s * 0.228, s * 0.25, PLATE);
      // forro por dentro, no tom cru
      prism(
        b,
        cheek.map(([x, y]) => [x - 0.012, y - 0.008]),
        s * 0.222,
        s * 0.2285,
        INSIDE,
      );
      rivets(b, [0.9, 0.42, s * 0.25], [0.9, 0.6, s * 0.25], 3, [0, 0, s]);
      rivets(b, [0.82, 0.32, s * 0.25], [0.56, 0.24, s * 0.25], 3, [0, 0, s]);
    }
    // frente: a chapa em pé, a de baixo recuada em cunha e a travessa de cima
    convex(
      b,
      [
        [0.95, 0.63, -0.25],
        [0.95, 0.63, 0.25],
        [0.93, 0.36, -0.25],
        [0.93, 0.36, 0.25],
        [0.92, 0.63, -0.25],
        [0.92, 0.63, 0.25],
        [0.9, 0.36, -0.25],
        [0.9, 0.36, 0.25],
      ],
      PLATE,
    );
    convex(
      b,
      [
        [0.932, 0.365, -0.25],
        [0.932, 0.365, 0.25],
        [0.74, 0.2, -0.25],
        [0.74, 0.2, 0.25],
        [0.74, 0.365, -0.25],
        [0.74, 0.365, 0.25],
      ],
      PLATE,
    );
    box(b, 0.036, 0.024, 0.5, BARE, [0.938, 0.632, 0]);
    rivets(b, [0.935, 0.4, -0.2], [0.935, 0.4, 0.2], 5, [1, 0, 0]);
    for (const s of [-1, 1]) rivets(b, [0.941, 0.47, s * 0.215], [0.948, 0.585, s * 0.215], 2, [1, 0, 0]);
    // dentro: o fundo escuro sob a torre, o piso, o banco de lona e as duas alavancas
    box(b, 0.02, 0.6, 0.45, VOID, [0.512, 0.52, 0]);
    box(b, 0.4, 0.02, 0.45, VOID, [0.72, 0.374, 0]);
    crate(b, 0.12, 0.05, 0.2, 0.012, WOOD, [0.6, 0.44, 0]);
    for (const s of [-1, 1]) cyl(b, 0.01, 0.01, 0.2, HARD, [0.76, 0.48, s * 0.13], [0, 0, 0.3], 4);
  }
  // portas do motorista abertas para os lados, apoiadas sobre as esteiras
  door(b, [0.74, 0.86, 0.36], [-0.5, 0, -0.72], 0.3, 0.26);
  door(b, [0.7, 0.86, -0.38], [0.42, 0, -0.6], 0.3, 0.26);
  // cinta rebitada sob a torre: frente larga com as quinas cortadas, passando por cima das esteiras
  {
    const y0 = 0.8;
    const y1 = 0.955;
    const pts: V3[] = [];
    for (const s of [-1, 1])
      for (const [y, k] of [
        [y0, 0],
        [y1, 0.012],
      ] as const)
        pts.push([0.54 - k, y, s * 0.2], [0.4, y, s * (0.34 - k)], [-0.22, y, s * (0.34 - k)], [-0.36, y, s * 0.27]);
    convex(b, pts, PLATE);
    // frente: a viseira do motorista (fresta) com as duas dobradiças
    crate(b, 0.016, 0.12, 0.27, 0.006, PLATE, [0.539, 0.88, 0]);
    box(b, 0.012, 0.012, 0.12, VOID, [0.548, 0.85, 0]);
    for (const s of [-1, 1]) {
      box(b, 0.014, 0.05, 0.026, HARD, [0.549, 0.925, s * 0.085]);
      // quina cortada e lateral, com rebites nas juntas
      const n: V3 = [0.7, 0, s * 0.71];
      for (const y of [0.835, 0.92]) {
        rivets(b, [0.505, y, s * 0.232], [0.425, y, s * 0.31], 2, n);
        rivets(b, [0.36, y, s * 0.336], [-0.18, y, s * 0.336], 5, [0, 0, s]);
      }
      // janelinha de visão lateral
      crate(b, 0.13, 0.085, 0.016, 0.004, BARE, [0.0, 0.882, s * 0.342]);
      box(b, 0.05, 0.01, 0.008, VOID, [0.0, 0.888, s * 0.352]);
    }
  }
  // capô do motor: alto atrás da torre e em rampa até o fim
  prism(
    b,
    [
      [-0.3, 0.78],
      [-0.3, 0.955],
      [-0.52, 0.94],
      [-0.96, 0.735],
      [-0.98, 0.7],
    ],
    -0.25,
    0.25,
    PLATE,
  );
  for (const s of [-1, 1]) {
    rivets(b, [-0.38, 0.885, s * 0.25], [-0.62, 0.84, s * 0.25], 3, [0, 0, s]);
    rivets(b, [-0.36, 0.79, s * 0.25], [-0.84, 0.735, s * 0.25], 5, [0, 0, s]);
    // prateleira lateral e a tampa de inspeção
    box(b, 0.3, 0.014, 0.1, BARE, [-0.52, 0.785, s * 0.295]);
  }
  // grelhas do radiador na rampa e a tampa do reservatório
  {
    const a = Math.atan2(0.205, 0.44);
    box(b, 0.27, 0.008, 0.3, VOID, [-0.735, 0.845, 0], [0, 0, a]);
    for (let k = 0; k < 5; k++) {
      const t = (k - 2) * 0.054;
      box(b, 0.02, 0.022, 0.3, PLATE, [-0.735 + Math.cos(a) * t, 0.852 + Math.sin(a) * t, 0], [0, 0, a + 0.5]);
    }
    cyl(b, 0.04, 0.045, 0.03, HARD, [-0.42, 0.96, -0.13], undefined, 7);
  }
  // escape: silencioso comprido do lado direito, com a saída virada para trás
  cyl(b, 0.05, 0.05, 0.36, IRON_DK, [-0.62, 0.86, 0.315], ALONG_X, 8);
  cyl(b, 0.022, 0.022, 0.2, IRON_DK, [-0.88, 0.865, 0.315], [0, 0, Math.PI / 2 - 0.15], 6);
  for (const x of [-0.74, -0.5]) cyl(b, 0.054, 0.054, 0.02, HARD, [x, 0.86, 0.315], ALONG_X, 8);
  // caixas de ferramenta do lado esquerdo, como na referência
  crate(b, 0.17, 0.12, 0.12, 0.01, BARE, [-0.82, 0.8, -0.3]);
  crate(b, 0.13, 0.15, 0.12, 0.01, BARE, [-0.64, 0.86, -0.31]);
  // cauda: a armação que impede o carro de tombar ao cruzar a trincheira
  for (const s of [-1, 1]) {
    prism(
      b,
      [
        [-0.94, 0.6],
        [-0.94, 0.545],
        [-1.27, 0.33],
        [-1.33, 0.36],
        [-1.3, 0.4],
      ],
      s * 0.17,
      s * 0.195,
      HARD,
    );
    box(b, 0.3, 0.026, 0.02, HARD, [-1.07, 0.41, s * 0.18], [0, 0, -0.1]);
  }
  convex(
    b,
    [-1, 1].flatMap((s): V3[] => [
      [-1.18, 0.425, s * 0.24],
      [-1.18, 0.405, s * 0.24],
      [-1.345, 0.34, s * 0.24],
      [-1.355, 0.365, s * 0.24],
      [-1.42, 0.47, s * 0.24],
      [-1.405, 0.475, s * 0.24],
    ]),
    PLATE,
  );
  // cor da nação: faixa lisa na viga de cada lado e outra atravessada no capô (lê de cima)
  for (const s of [-1, 1]) hull.accent.box(0.2, 0.125, 0.008, '#ffffff', [-0.3, 0.222, s * (TZ + 0.0965)]);
  hull.accent.box(0.1, 0.008, 0.502, '#ffffff', [-0.44, 0.9495, 0], [0, 0, 0.068]);
  return finish(hull.build());
}

// ------------------------------------------------------------------ torre e canhão

function buildTurret(): ModelLayers {
  const t = layers();
  const b = t.body;
  const N = 12;
  const ring = (r: number, y: number): V3[] => Array.from({ length: N }, (_, k): V3 => [Math.cos(((k + 0.5) / N) * Math.PI * 2) * r, y, Math.sin(((k + 0.5) / N) * Math.PI * 2) * r]);
  // tronco de cone facetado e o teto em outro cone, baixo
  convex(b, [...ring(0.37, 0), ...ring(0.29, 0.245)], PLATE);
  convex(b, [...ring(0.292, 0.244), ...ring(0.19, 0.293)], PLATE);
  cyl(b, 0.375, 0.375, 0.014, HARD, [0, -0.002, 0], undefined, 12);
  // moldura quadrada do canhão: quatro réguas inclinadas com a parede, o fundo escuro e a chapa móvel
  {
    const m = new PartBuilder();
    box(m, 0.09, 0.2, 0.26, HARD, [-0.03, 0, 0]);
    box(m, 0.008, 0.16, 0.21, VOID, [0.018, 0, 0]);
    for (const s of [-1, 1]) {
      box(m, 0.045, 0.23, 0.036, PLATE, [0.012, 0, s * 0.121]);
      box(m, 0.045, 0.034, 0.21, PLATE, [0.012, s * 0.098, 0]);
      for (const y of [-0.075, 0.075]) rivet(m, [0.034, y, s * 0.121], [1, 0, 0], 0.009);
    }
    box(m, 0.02, 0.13, 0.15, IRON, [0.024, 0, 0]);
    const g = m.build();
    g.rotateZ(0.2);
    g.translate(0.33, 0.125, 0);
    b.merge(g, ID);
  }
  // rebites na costura de baixo e nas juntas verticais
  for (let k = 1; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    if (k < 2 || k > N - 2) continue;
    const r = 0.37 * Math.cos(Math.PI / N) - 0.008;
    rivet(b, [Math.cos(a) * r, 0.03, Math.sin(a) * r], [Math.cos(a), 0.3, Math.sin(a)], 0.012);
    if (k % 3 === 0) rivet(b, [Math.cos(a) * (r - 0.055), 0.2, Math.sin(a) * (r - 0.055)], [Math.cos(a), 0.3, Math.sin(a)], 0.012);
  }
  // cúpula em cogumelo: pescoço com as frestas, aba e a calota
  cyl(b, 0.125, 0.14, 0.06, DARK, [0, 0.318, 0], undefined, 10);
  lathe2(
    b,
    [
      [0.182, 0.338],
      [0.176, 0.385],
      [0.125, 0.425],
      [0.05, 0.442],
      [0, 0.444],
    ],
    PLATE,
  );
  cyl(b, 0.182, 0.13, 0.012, DARK, [0, 0.333, 0], undefined, 10);
  // porta de trás aberta: o vão escuro e a folha virada para a esquerda
  box(b, 0.03, 0.17, 0.2, VOID, [-0.325, 0.115, 0], [0, 0, -0.32]);
  {
    const p = new PartBuilder();
    box(p, 0.03, 0.2, 0.2, BARE, [0, 0, 0]);
    box(p, 0.014, 0.16, 0.16, INSIDE, [0.018, 0, 0]);
    box(p, 0.02, 0.03, 0.06, HARD, [-0.02, 0.02, 0.05]);
    const g = p.build();
    g.rotateY(0.95);
    g.rotateZ(-0.16);
    g.translate(-0.4, 0.14, -0.2);
    b.merge(g, ID);
  }
  // cor da nação: anel no teto, em volta da cúpula (é o que se lê na câmera do jogo)
  const band = new THREE.CylinderGeometry(0.2, 0.296, 0.049, N, 1, true, Math.PI / N);
  t.accent.add(band, '#ffffff', { pos: [0, 0.2735, 0] });
  return finish(t.build());
}

/** Sólido de revolução em pé: `[raio, y]` de baixo para cima. */
function lathe2(b: PartBuilder, profile: [number, number][], color: string): void {
  b.add(
    new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      10,
    ),
    color,
  );
}

/** Canhão curto de 37 mm: o cano e, embaixo dele, o cilindro do recuo, presos no berço. */
function buildGun(): ModelLayers {
  const l = layers();
  const g = l.body;
  const L = GUN_LEN;
  lathe(
    g,
    [
      [0, 0],
      [0, 0.04],
      [0.15, 0.04],
      [0.155, 0.031],
      [L - 0.07, 0.028],
      [L - 0.065, 0.034],
      [L, 0.034],
      [L, 0.02],
    ],
    DARK,
    [0, 0, 0],
    9,
  );
  bore(g, L, 0.02, 0.06, 7);
  lathe(
    g,
    [
      [0, 0],
      [0, 0.036],
      [0.2, 0.036],
      [0.205, 0.028],
      [L - 0.055, 0.028],
      [L - 0.05, 0.033],
      [L - 0.012, 0.033],
      [L - 0.012, 0.018],
      [L - 0.05, 0.018],
      [L - 0.05, 0],
    ],
    IRON_DK,
    [0, -0.072, 0],
    9,
  );
  crate(g, 0.07, 0.15, 0.06, 0.012, DARK, [0.075, -0.038, 0]);
  box(g, 0.03, 0.03, 0.09, HARD, [0.03, 0.03, 0.03]);
  return finish(l.build());
}

// ------------------------------------------------------------------ montagem

/** Tamanho final: as medidas acima foram desenhadas um pouco maiores que a escala dos soldados. */
const K = 0.92;
const v = (a: V3): V3 => [a[0] * K, a[1] * K, a[2] * K];
const sized = (l: ModelLayers): ModelLayers => {
  for (const g of [l.body, l.accent, l.glass]) if (g.getAttribute('position')) g.scale(K, K, K);
  return l;
};

/** A volta da esteira no tamanho final. */
export const FT17_LOOP: TrackLoop = trackLoop(
  BELT.map(([x, y, r]) => [x * K, y * K, r * K] as const),
  0.185 * K,
);

export function renaultFt17(): PilotVehicle {
  const loop = FT17_LOOP;
  const wheel = (geo: THREE.BufferGeometry, at: V3[], r: number, kind: 'road' | 'drive') => ({ geo: geo.scale(K, K, K), at: at.map(v), r: r * K, kind });
  const wheels = [1, -1].flatMap((s) => [
    wheel(
      roadWheel(s),
      ROAD_XS.map((x): V3 => [x, ROAD_Y, s * TZ]),
      ROAD_R,
      'road',
    ),
    wheel(sprocketWheel(s), [[SPROCKET.x, SPROCKET.y, s * TZ]], SPROCKET.r, 'drive'),
    wheel(idlerWheel(s), [[IDLER.x, IDLER.y, s * TZ]], IDLER.r, 'drive'),
  ]);
  return {
    hull: sized(buildHull()),
    turret: sized(buildTurret()),
    turretPivot: v(TURRET_PIVOT),
    muzzle: v([GUN_PIVOT[0] + GUN_LEN + 0.01, GUN_PIVOT[1], 0]),
    guns: [{ layers: sized(buildGun()), pivot: v(GUN_PIVOT), elev: 0, muzzle: v([GUN_LEN + 0.01, 0, 0]), recoil: 0.1 }],
    shot: 'light_gun',
    gear: {
      motion: {
        treads: { links: [], loop: { path: loop, plate: plate(loop.pitch / K).scale(K, K, K), z: TZ * K }, pitch: loop.pitch, gauge: TZ * K, width: TW * K, length: 2 },
        wheels,
      },
    },
  };
}
