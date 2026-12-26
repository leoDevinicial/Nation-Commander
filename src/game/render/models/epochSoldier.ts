import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { greatWarOf } from '../../../../shared/data/greatWar.ts';
import { boneMatrix, type ArmBones } from '../armRig.ts';
import type { Fabric } from '../drape.ts';
import { layers, modelDetail, PartBuilder, type ModelLayers } from './kit.ts';
import type { PilotArms } from './pilotSoldier.ts';
import { LENS } from './weapons.ts';
import { band, box, cyl, egg, eulerAlongX, finishSoldierPart, lathe, limb, paint, tube, type V3 } from './soldierPrims.ts';

/**
 * Soldados da Grande Guerra (23/12, pela imagem de exemplo do responsável; `docs/INFANTARIA_EPOCA.md`). O esqueleto é o
 * de `soldiers.ts` (pivôs, ossos dos braços, pernas, marcha, mira e coice iguais); aqui mudam a roupa, o equipamento e
 * as armas. Farda lisa e facetada, gola de lapela, correame de couro, cartucheiras, bornal e mochila; em 1914,
 * perneiras enroladas e, em alguns países, o capote (as abas vão presas às coxas e abrem com o passo); em 1939, correame
 * escuro, bota de cano alto ou perneira e rolo de lona.
 *
 * Cada país tem o seu capacete e a sua cor de farda (`ARMIES`). **Nenhum símbolo**, em lugar nenhum: a cor da nação vai
 * em faixas lisas (capacete, braçadeiras, mochila). Sem rosto, como todos os soldados do jogo: uma máscara lisa.
 */
export type EpochHelmet = 'adrian' | 'brodie' | 'stahlhelm' | 'pot' | 'papakha' | 'kabalak' | 'slouch' | 'rogatywka' | 'kepi' | 'felt' | 'knit';

export interface EpochArmy {
  key: string;
  war: 1 | 2;
  helmet: EpochHelmet;
  helmetColor: string;
  cloth: string;
  clothDark: string;
  /** Correame, cinto e cartucheiras. */
  web: string;
  webDark: string;
  pack: string;
  boot: string;
  /** Perneira enrolada, ou bota de cano alto. */
  leg: 'puttee' | 'boot';
  puttee: string;
  /** Capote comprido. */
  coat: boolean;
  /** Traje no lugar da farda: o do atirador (`epochSniper.ts` em 1914, `epochSmock.ts` em 1939) e a roupa civil do espião de 1939 (`epochSpy.ts`). */
  suit?: EpochSuit;
}

export interface LegSizes {
  thigh: number;
  ankle: number;
  sole: number;
  heel: number;
  toe: number;
}

/** As peças de um traje, nos mesmos pivôs da farda (`slot`: qual soldado da dupla). */
export interface EpochSuit {
  /** Peso e movimento do pano (`drape.ts`). */
  fabric: Fabric;
  torso(slot: number): ModelLayers;
  head(slot: number): ModelLayers;
  sleeves: ArmDress;
  legs(u: EpochArmy, leg: LegSizes): { thigh: THREE.BufferGeometry; shin: THREE.BufferGeometry; foot: THREE.BufferGeometry };
}

/** Mangas próprias nos mesmos ossos (`epochArms`): recebem o comprimento do osso e o lado (1 = direito). */
export interface ArmDress {
  glove: string;
  upper(length: number, side: number): ModelLayers;
  fore(length: number, side: number): ModelLayers;
}

/** Capacete, cor da farda, cor do capacete (null = a da farda, mais escura), capote ou bota. */
type Row = [helmet: EpochHelmet, cloth: string, helmetColor: string | null, opt?: { coat?: boolean; boot?: boolean; web?: 'brown' | 'black' | 'canvas' }];

const W1: Record<string, Row> = {
  FRA: ['adrian', '#66788d', '#62748a', { coat: true }],
  BEL: ['adrian', '#85764f', '#6e6547', { coat: true }],
  ITA: ['adrian', '#767c6b', '#666d5e', {}],
  ROU: ['adrian', '#6d7b86', '#65727d', { coat: true }],
  GRC: ['adrian', '#84784f', '#6f6849', {}],
  SRB: ['adrian', '#7a7a62', '#66705f', { coat: true }],
  DEU: ['stahlhelm', '#6f7362', '#5b6153', { web: 'black', boot: true }],
  AUH: ['stahlhelm', '#78808a', '#626a70', {}],
  BGR: ['stahlhelm', '#7b6a53', '#615c4d', {}],
  GBR: ['brodie', '#7d6c4b', '#686447', { web: 'canvas' }],
  USA: ['brodie', '#78704d', '#656347', { web: 'canvas' }],
  CAN: ['brodie', '#7b6d48', '#676246', { web: 'canvas' }],
  PRT: ['brodie', '#73808a', '#66717a', { web: 'canvas' }],
  AUS: ['slouch', '#83754f', '#8a7a54', { web: 'canvas' }],
  RUS: ['papakha', '#83795a', '#57534d', { coat: true, boot: true }],
  FIN: ['papakha', '#777b7a', '#54565a', { boot: true }],
  OTT: ['kabalak', '#8b7a56', '#94835d', {}],
  POL: ['rogatywka', '#697c90', '#5e7188', { boot: true }],
  // cáqui de 1914 e quepe: o capacete de aço só chegou depois da guerra
  ESP: ['kepi', '#8f8463', '#7d7356', { web: 'brown' }],
  JPN: ['kepi', '#8d7a4e', '#85724a', {}],
  BRA: ['kepi', '#8a7c56', '#7f7250', {}],
  CHN: ['kepi', '#66717e', '#5c6775', {}],
  THA: ['kepi', '#8a8058', '#7e7551', {}],
  ALB: ['felt', '#7c7862', '#cfc8b4', {}],
};

/** 1939: capacetes de aço por família. Só aparece com a virada de era; os detalhes de cada país ainda serão escolhidos. */
const W2: Record<string, Row> = {
  DEU: ['stahlhelm', '#5f654d', '#474b41', { web: 'black', boot: true }],
  AUT: ['stahlhelm', '#676a58', '#4d5147', { web: 'black', boot: true }],
  HUN: ['stahlhelm', '#756c4c', '#54533f', {}],
  BGR: ['stahlhelm', '#736349', '#54503f', { boot: true }],
  FIN: ['stahlhelm', '#6d716f', '#50554f', { boot: true, web: 'black' }],
  CHN: ['stahlhelm', '#66707a', '#4f5654', {}],
  FRA: ['adrian', '#796d4b', '#5d5a42', { coat: true }],
  BEL: ['adrian', '#7a6d4a', '#5c593f', {}],
  YUG: ['adrian', '#6d705c', '#565c4c', {}],
  TUR: ['adrian', '#786c4c', '#5d5a45', {}],
  THA: ['adrian', '#7c7450', '#605d45', {}],
  GBR: ['brodie', '#74664a', '#5b5a43', { web: 'canvas' }],
  CAN: ['brodie', '#716747', '#5a5b43', { web: 'canvas' }],
  AUS: ['brodie', '#7a6c4b', '#5e5c44', { web: 'canvas' }],
  PRT: ['brodie', '#6f7778', '#5a6163', { web: 'canvas' }],
  USA: ['pot', '#736c4b', '#56583f', { web: 'canvas' }],
  SUN: ['pot', '#7c724f', '#535a40', { boot: true }],
  ITA: ['pot', '#6b7460', '#545d4b', {}],
  JPN: ['pot', '#837548', '#645d3f', { web: 'brown' }],
  POL: ['pot', '#736e4f', '#5a5b44', {}],
  ROU: ['pot', '#766a4a', '#58573f', {}],
  GRC: ['pot', '#74694a', '#595a44', {}],
  ESP: ['pot', '#776d4e', '#55563f', { boot: true, web: 'brown' }],
  BRA: ['pot', '#6f7053', '#565940', { web: 'canvas' }],
  ALB: ['felt', '#73715a', '#cfc8b4', {}],
};

export const EPOCH_UNIFORMS: Record<1 | 2, Record<string, Row>> = { 1: W1, 2: W2 };
const DEFAULT: Row = ['kepi', '#7c7354', null, {}];
const WEB = {
  brown: [paint('#675038', 'leather'), paint('#4b3a29', 'leather')],
  black: [paint('#34312e', 'leather'), paint('#232120', 'leather')],
  canvas: [paint('#8c7f5a', 'fabric'), paint('#6b6145', 'fabric')],
} as const;
const FACE = paint('#87755d', 'leather');
const JAW = paint('#393029', 'leather');
const NECK_DARK = paint('#25211e', 'knit');
const GLOVE = paint('#3a2f26', 'leather');
const WOOD = paint('#66482f', 'polymer');
const WOOD_DARK = paint('#513a26', 'polymer');
const STEEL = paint('#45484a', 'gunmetal');
const BRIGHT = paint('#8b8a82', 'metal');
const BRASS = paint('#77694a', 'metal');
const SOLE = paint('#211c18', 'rubber');
const CANVAS = paint('#847a5c', 'fabric');
const FELT_BAG = paint('#6f6a52', 'fabric');
/** Lã do gorro do explorador de 1939, igual em todos os países. */
export const KNIT_CAP = paint('#8a7a5a', 'knit');
const SIDES = 6;
const FACET = { facet: true };
const fine = () => modelDetail() !== 'standard';

/** Tom mais escuro (ou claro) do mesmo pano. */
const shade = (hex: string, k: number, s: 'fabric' | 'rigid' = 'fabric'): string => paint('#' + new THREE.Color(hex).multiplyScalar(k).getHexString(), s);

const cache = new Map<string, EpochArmy>();
/** Exército de um país da Grande Guerra na era da tropa (1 = 1914, 2 = 1939); null fora do modo. */
export function epochArmy(countryId: string | null | undefined, era = 1): EpochArmy | null {
  const g = countryId ? greatWarOf(countryId) : undefined;
  if (!g) return null;
  const war = g.epoch === 2 || era >= 2 ? 2 : 1;
  // país de 1914 com tropa já modernizada: a farda da nação em que ele se torna
  const code = war === g.epoch ? g.stage.key : g.nation.stages[1].key;
  const key = `w${war}-${code}`;
  let a = cache.get(key);
  if (!a) {
    const [helmet, cloth, hc, o = {}] = EPOCH_UNIFORMS[war][code] ?? DEFAULT;
    const soft = helmet === 'papakha' || helmet === 'kabalak' || helmet === 'slouch' || helmet === 'rogatywka' || helmet === 'kepi' || helmet === 'felt';
    const web = WEB[o.web ?? 'brown'];
    a = {
      key,
      war,
      helmet,
      helmetColor: paint(hc ?? '#' + new THREE.Color(cloth).multiplyScalar(0.85).getHexString(), helmet === 'papakha' ? 'knit' : soft ? 'fabric' : 'rigid'),
      cloth: paint(cloth, 'fabric'),
      clothDark: shade(cloth, 0.72),
      web: web[0],
      webDark: web[1],
      pack: war === 1 ? (o.web === 'canvas' ? CANVAS : paint('#735c43', 'leather')) : FELT_BAG,
      boot: o.boot ? paint('#2f2a26', 'leather') : paint('#4c3828', 'leather'),
      leg: o.boot ? 'boot' : 'puttee',
      puttee: war === 1 ? shade('#6a5b48', 1) : shade(cloth, 0.8),
      coat: !!o.coat,
    };
    cache.set(key, a);
  }
  return a;
}

let armies: (string | null)[] = [];
/** Países da partida por vaga (só na Grande Guerra); chamar antes de montar qualquer tropa. */
export function setEpochArmies(countries: readonly (string | null | undefined)[]): void {
  armies = countries.map((c) => (c && greatWarOf(c) ? c : null));
}
/** Exército do dono da tropa, ou null no jogo normal. */
export const epochArmyOf = (owner: number | undefined, era = 1): EpochArmy | null => (owner === undefined ? null : epochArmy(armies[owner], era));

let current: EpochArmy | null = null;
export const currentArmy = (): EpochArmy | null => current;
/** Monta com a farda dada (os kits de `soldiers.ts` leem `currentArmy`). */
export function withArmy<T>(a: EpochArmy | null, f: () => T): T {
  const old = current;
  current = a;
  try {
    return f();
  } finally {
    current = old;
  }
}

// ------------------------------------------------------------------ peças

/** Bolsa facetada com a face de fora recuada (o mesmo desenho do padrão dos soldados): `w` z, `h` y, `d` x. */
function pouch(b: PartBuilder, w: number, h: number, d: number, color: string, pos: V3, yaw = 0, tilt = 0): void {
  const k = Math.min(h, w, d) * 0.2;
  const pts: V3[] = [];
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) pts.push([-d / 2, (sy * h) / 2, (sz * w) / 2], [d / 2, sy * (h / 2 - k), sz * (w / 2 - k)]);
  const g = new PartBuilder().convex(pts, color).build();
  b.merge(g, new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt)), new THREE.Vector3(1, 1, 1)));
}

/** Cartucheira ou bornal: bolsa com a aba e o fecho. */
function flapBag(b: PartBuilder, w: number, h: number, d: number, color: string, flap: string, pos: V3, yaw = 0): void {
  pouch(b, w, h, d, color, pos, yaw);
  const out = new THREE.Vector3(0.004, h * 0.26, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  pouch(b, w * 1.07, h * 0.5, d * 1.08, flap, [pos[0] + out.x, pos[1] + out.y, pos[2] + out.z], yaw);
  if (fine()) {
    const c = new THREE.Vector3(d * 0.58, h * 0.04, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    box(b, 0.006, 0.014, 0.012, BRASS, [pos[0] + c.x, pos[1] + c.y, pos[2] + c.z], [0, yaw, 0]);
  }
}

const strap = (b: PartBuilder, pts: V3[], color: string, r = 0.0105): void => tube(b, pts, r, color, 4, pts.length, { ref: [0, 1, 0], ell: [0.45, 1.35] });

/** O que o soldado leva nas costas e de lado, por posição na esquadra (a esquadra não é feita de cópias). */
export type EpochLoad = 'pack' | 'roll' | 'light' | 'none';

/** Tronco: casaco facetado, lapelas, correame e carga. Origem no quadril. */
export function epochTorso(u: EpochArmy, load: EpochLoad, extras?: (b: PartBuilder, a: PartBuilder) => void): ModelLayers {
  const l = layers();
  const b = l.body;
  const a = l.accent;
  tube(
    b,
    [
      [0, -0.06, 0],
      [0, 0.03, 0],
      [0.004, 0.12, 0],
      [0.01, 0.228, 0],
      [0, 0.302, 0],
    ],
    [0.108, 0.108, 0.112, 0.136, 0.116],
    u.cloth,
    SIDES,
    4,
    { ref: [1, 0, 0], ell: [0.74, 1] },
  );
  // aba do casaco abrindo abaixo do cinto
  tube(
    b,
    [
      [0, 0.055, 0],
      [0, -0.03, 0],
      [0, u.coat ? -0.09 : -0.125, 0],
    ],
    [0.108, 0.128, 0.146],
    u.cloth,
    8,
    2,
    { ref: [1, 0, 0], ell: [0.78, 1], caps: false },
  );
  tube(
    b,
    [
      [-0.008, 0.278, -0.15],
      [-0.004, 0.316, 0],
      [-0.008, 0.278, 0.15],
    ],
    [0.044, 0.058, 0.044],
    u.cloth,
    SIDES,
    3,
    { ref: [0, 1, 0], ell: [0.75, 1] },
  );
  // frente trespassada, botões, bolsos do peito
  b.convex(
    [
      [0.09, 0.292, -0.03],
      [0.09, 0.292, 0.044],
      [0.119, 0.225, -0.034],
      [0.119, 0.225, 0.05],
      [0.1, 0.07, -0.022],
      [0.1, 0.07, 0.034],
      [0.07, 0.225, -0.04],
      [0.07, 0.225, 0.056],
      [0.06, 0.07, 0],
    ],
    u.cloth,
  );
  for (const y of fine() ? [0.105, 0.155, 0.205, 0.25] : [0.12, 0.19]) box(b, 0.008, 0.012, 0.012, BRASS, [0.108 + (y > 0.2 ? 0.01 : 0.062 * (y - 0.07)) - (y > 0.24 ? 0.012 : 0), y, 0.03]);
  if (fine()) for (const s of [-1, 1]) pouch(b, 0.05, 0.05, 0.014, u.clothDark, [0.1, 0.19, s * 0.075], -s * 0.35);
  // gola de lapelas abertas
  tube(
    b,
    [
      [-0.006, 0.292, 0],
      [-0.002, 0.35, 0],
    ],
    [0.074, 0.058],
    u.clothDark,
    SIDES,
    1,
    { caps: false },
  );
  for (const s of [-1, 1])
    b.convex(
      [
        [0.05, 0.352, s * 0.03],
        [0.02, 0.35, s * 0.062],
        [0.084, 0.314, s * 0.012],
        [0.09, 0.27, s * 0.05],
        [0.058, 0.3, s * 0.084],
        [0.04, 0.3, s * 0.03],
      ],
      u.cloth,
    );
  // cinto e fivela
  band(b, 0.092, 0.034, 0.122, 0.048, u.web);
  box(b, 0.012, 0.034, 0.04, BRIGHT, [0.094, 0.048, 0]);
  // suspensórios em Y: do cinto, por cima dos ombros, até o meio das costas
  for (const s of [-1, 1])
    strap(
      b,
      [
        [0.088, 0.06, s * 0.064],
        [0.114, 0.21, s * 0.078],
        [0.024, 0.35, s * 0.086],
        [-0.084, 0.27, s * 0.06],
        [-0.092, 0.06, s * 0.026],
      ],
      u.web,
    );
  // cartucheiras dos dois lados da fivela
  if (u.war === 1)
    for (const s of [-1, 1]) {
      flapBag(b, 0.062, 0.062, 0.042, u.web, u.webDark, [0.1, 0.044, s * 0.066], -s * 0.3);
      if (load !== 'light') flapBag(b, 0.046, 0.056, 0.036, u.web, u.webDark, [0.056, 0.044, s * 0.124], -s * 1.05);
    }
  else
    for (const s of [-1, 1])
      for (const [x, z, y] of [
        [0.106, 0.046, 0.15],
        [0.092, 0.088, 0.5],
        [0.056, 0.12, 1],
      ] as const)
        if (load !== 'light' || x > 0.06) flapBag(b, 0.037, 0.054, 0.034, u.web, u.webDark, [x, 0.044, s * z], -s * y);
  // bornal de pano no quadril esquerdo, cantil no direito
  flapBag(b, 0.09, 0.085, 0.036, FELT_BAG, CANVAS, [-0.05, -0.012, -0.145], Math.PI / 2 + 0.25);
  egg(b, [-0.05, -0.02, 0.128], [0.036, 0.044, 0.024], u.war === 1 ? u.clothDark : u.webDark, 6);
  if (load !== 'none')
    // correia do bornal cruzando o peito
    strap(
      b,
      [
        [-0.09, 0.16, 0.06],
        [-0.03, 0.352, 0.072],
        [0.07, 0.31, 0.05],
        [0.128, 0.19, -0.02],
        [0.09, 0.075, -0.09],
        [0, 0.03, -0.136],
      ],
      u.webDark,
      0.0095,
    );
  if (load === 'pack' && u.war === 1) knapsack(b, a, u);
  else if (load === 'roll' && u.war === 1) blanketRoll(b, a, u);
  if (u.war === 2 && load !== 'none') {
    // 1939: estojo cilíndrico da máscara, rolo no cinto na cor da nação e, no fuzileiro, a marmita nas costas
    cyl(b, 0.03, 0.03, 0.12, shade('#5c6152', 1, 'rigid'), [-0.108, -0.028, 0.07], [0.9, 0, 0.1], 6);
    if (load !== 'light') {
      cyl(a, 0.038, 0.038, 0.18, '#ffffff', [-0.122, 0.082, 0], [Math.PI / 2, 0, 0], 6);
      for (const s of [-1, 1]) cyl(b, 0.0405, 0.0405, 0.016, u.webDark, [-0.122, 0.082, s * 0.052], [Math.PI / 2, 0, 0], 6);
    }
    if (load === 'pack') {
      pouch(b, 0.15, 0.115, 0.04, u.pack, [-0.115, 0.232, 0], Math.PI);
      pouch(b, 0.072, 0.082, 0.045, shade('#4d5245', 1, 'rigid'), [-0.142, 0.2, 0], Math.PI);
      box(b, 0.006, 0.1, 0.012, u.webDark, [-0.166, 0.2, 0]);
    }
  }
  extras?.(b, a);
  const out = l.build();
  finishSoldierPart(out.body, FACET);
  return out;
}

/** Mochila quadrada de couro ou lona, com a tampa, as tiras, a marmita e a manta enrolada por cima. */
function knapsack(b: PartBuilder, a: PartBuilder, u: EpochArmy): void {
  const x = -0.135;
  pouch(b, 0.176, 0.17, 0.085, u.pack, [x, 0.185, 0], Math.PI);
  pouch(b, 0.184, 0.08, 0.094, u.war === 1 ? u.webDark : u.clothDark, [x - 0.002, 0.238, 0], Math.PI);
  for (const s of [-1, 1]) box(b, 0.006, 0.15, 0.014, u.webDark, [x - 0.05, 0.18, s * 0.05]);
  // manta enrolada no alto, na cor da nação (lisa), presa por duas tiras
  cyl(a, 0.034, 0.034, 0.22, '#ffffff', [x, 0.304, 0], [Math.PI / 2, 0, 0], 7);
  for (const s of [-1, 1]) cyl(b, 0.0365, 0.0365, 0.016, u.webDark, [x, 0.304, s * 0.062], [Math.PI / 2, 0, 0], 7);
  flapBag(b, 0.1, 0.07, 0.05, u.web, u.webDark, [-0.118, 0.055, 0], Math.PI);
}

/** Manta em ferradura: enrolada a tiracolo do ombro esquerdo ao quadril direito. */
function blanketRoll(b: PartBuilder, a: PartBuilder, u: EpochArmy): void {
  const pts: V3[] = [
    [0.02, 0.0, 0.15],
    [0.108, 0.11, 0.075],
    [0.118, 0.24, -0.03],
    [0.02, 0.352, -0.096],
    [-0.106, 0.27, -0.05],
    [-0.112, 0.12, 0.06],
    [-0.04, 0.0, 0.15],
  ];
  tube(b, pts, 0.029, u.clothDark, SIDES, 9);
  const t = (p: V3, q: V3) => tube(a, [p, q], 0.0325, '#ffffff', SIDES, 1, { caps: false });
  t([0.1105, 0.13, 0.062], [0.1175, 0.19, 0.014]);
  t([-0.1105, 0.15, 0.04], [-0.1075, 0.21, -0.002]);
}

/** Braços: manga cheia com vinco no cotovelo, punho virado e a braçadeira lisa da nação. Mesmos ossos do padrão. */
export function epochArms(u: EpochArmy, joints: [V3, V3], hands: { r: V3; l: V3; er: V3; el: V3 }, held: (b: PartBuilder) => void, loose = false, dress?: ArmDress): PilotArms {
  const glove = dress?.glove ?? GLOVE;
  const gun = layers();
  const g = gun.body;
  const upper: ModelLayers[] = [];
  const fore: ModelLayers[] = [];
  const bones: ArmBones[] = [];
  for (const [sh, el, hand, s] of [
    [joints[0], hands.er, hands.r, 1],
    [joints[1], hands.el, hands.l, -1],
  ] as [V3, V3, V3, number][]) {
    const at = (t: number): V3 => [el[0] + (hand[0] - el[0]) * t, el[1] + (hand[1] - el[1]) * t, el[2] + (hand[2] - el[2]) * t];
    const d = new THREE.Vector3(hand[0] - el[0], hand[1] - el[1], hand[2] - el[2]);
    const len = d.length();
    d.normalize();
    const rot = eulerAlongX([d.x, d.y, d.z]);
    const L1 = Math.hypot(el[0] - sh[0], el[1] - sh[1], el[2] - sh[2]);
    const L2 = len * 0.8;
    // fuzil de ferrolho (`loose`): a mão direita vai com o antebraço, para poder sair do punho e manejar o ferrolho
    const free = loose && s === 1;
    bones.push({ shoulder: sh, elbow: el, wrist: at(free ? 1 : 0.8), upper: L1, fore: free ? len : L2 });
    const o = { caps: false, ref: [0, 1, 0] as V3, ell: [1, 0.94] as [number, number] };
    const ua = layers();
    egg(ua.body, [L1 * 0.1, 0.006, s * 0.004], [0.066, 0.052, 0.052], u.cloth, 5);
    tube(
      ua.body,
      [
        [0, 0, 0],
        [L1 * 0.5, 0, 0],
        [L1, 0, 0],
      ],
      [0.048, 0.05, 0.039],
      u.cloth,
      SIDES,
      2,
      o,
    );
    tube(
      ua.accent,
      [
        [L1 * 0.3, 0, 0],
        [L1 * 0.74, 0, 0],
      ],
      [0.0555, 0.0525],
      '#ffffff',
      SIDES,
      1,
      o,
    );
    if (dress) upper.push(dress.upper(L1, s));
    else {
      const up = ua.build();
      finishSoldierPart(up.body, FACET);
      upper.push(up);
    }
    const fa = layers();
    egg(fa.body, [0, 0, 0], [0.041, 0.038, 0.04], u.cloth, 5);
    tube(
      fa.body,
      [
        [0, 0, 0],
        [L2 * 0.4, 0, 0],
        [L2 * 0.8, 0, 0],
      ],
      [0.039, 0.043, 0.033],
      u.cloth,
      SIDES,
      2,
      o,
    );
    // punho virado, mais largo
    tube(
      fa.body,
      [
        [L2 * 0.68, 0, 0],
        [L2 * 1.0, 0, 0],
      ],
      [0.041, 0.043],
      u.clothDark,
      SIDES,
      1,
      { ...o, caps: true },
    );
    // mão: palma e dedos fechados
    const palm = new PartBuilder().convex(
      [
        [-0.034, -0.018, -0.02],
        [-0.034, -0.018, 0.02],
        [-0.034, 0.02, -0.018],
        [-0.034, 0.02, 0.018],
        [0.03, -0.018, -0.026],
        [0.03, -0.018, 0.026],
        [0.032, 0.02, -0.024],
        [0.032, 0.02, 0.024],
      ],
      glove,
    );
    const mitt = free ? new PartBuilder() : g;
    let handOn: THREE.BufferGeometry | null = null;
    mitt.merge(palm.build(), new THREE.Matrix4().compose(new THREE.Vector3(...at(0.9)), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)));
    egg(mitt, [hand[0] + d.x * 0.02, hand[1] + d.y * 0.02 - 0.01, hand[2] + d.z * 0.02], [0.022, 0.022, 0.026], glove, 5, rot);
    if (free) {
      // da peça da arma para o osso do antebraço, na mesma pose de repouso
      const bone = boneMatrix(new THREE.Vector3(...el), new THREE.Vector3(...hand), new THREE.Vector3(0, 0, 1), 1, new THREE.Matrix4());
      if (dress) handOn = mitt.build().applyMatrix4(bone.invert());
      else fa.body.merge(mitt.build(), bone.invert());
    }
    if (dress) {
      const fo = dress.fore(L2, s);
      if (handOn) {
        // a mão solta entra na mesma peça da manga
        finishSoldierPart(handOn, { facet: true, camo: new Set() });
        // a mão não é pano: entra presa
        if (fo.body.getAttribute('aCloth')) handOn.setAttribute('aCloth', new THREE.BufferAttribute(new Float32Array(handOn.getAttribute('position').count * 3), 3));
        fo.body = mergeGeometries([fo.body, handOn], false) ?? fo.body;
        fo.body.computeBoundingSphere();
      }
      fore.push(fo);
    } else {
      const fo = fa.build();
      finishSoldierPart(fo.body, FACET);
      fore.push(fo);
    }
  }
  held(g);
  const out = gun.build();
  finishSoldierPart(out.body, FACET);
  return { gun: out, upper: upper as [ModelLayers, ModelLayers], fore: fore as [ModelLayers, ModelLayers], bones: bones as [ArmBones, ArmBones] };
}

/** Uma face da aba do capote em torno da coxa, aberta 69° para cada lado da frente; `inset` > 0 é o avesso. */
function skirt(b: PartBuilder, color: string, inset: number): void {
  const rings: [y: number, r: number][] = [
    [0.012, 0.081],
    [-0.12, 0.096],
    [-0.245, 0.118],
  ];
  const n = 6;
  const open = 1.2;
  const p = (ring: number, i: number): V3 => {
    const [y, r] = rings[ring]!;
    const a = open + ((Math.PI * 2 - open * 2) * i) / n;
    const back = (1 - Math.cos(a)) / 2;
    return [Math.cos(a) * (r - inset) - 0.006, y - (ring === 2 ? 0.02 * back : 0), Math.sin(a) * (r - inset)];
  };
  const v: number[] = [];
  for (let k = 0; k < rings.length - 1; k++)
    for (let i = 0; i < n; i++) {
      const [q0, q1, q2, q3] = [p(k, i), p(k, i + 1), p(k + 1, i + 1), p(k + 1, i)];
      if (inset) v.push(...q0, ...q2, ...q1, ...q0, ...q3, ...q2);
      else v.push(...q0, ...q1, ...q2, ...q0, ...q2, ...q3);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  b.add(g, color);
}

/** Pernas: calça bufante, perneira enrolada ou bota de cano alto; com capote, a aba de cada lado vai presa à coxa. */
export function epochLegs(
  u: EpochArmy,
  leg: LegSizes,
): { thigh: THREE.BufferGeometry; shin: THREE.BufferGeometry; foot: THREE.BufferGeometry } {
  const o = { ref: [1, 0, 0] as V3, ell: [1, 0.92] as [number, number] };
  const t = new PartBuilder();
  tube(
    t,
    [
      [0, 0.02, 0],
      [0.006, -0.11, 0],
      [0.004, -0.21, 0],
      [0.006, -leg.thigh - 0.006, 0],
    ],
    [0.076, 0.072, 0.07, 0.054],
    u.clothDark === u.cloth ? u.cloth : shade(u.cloth, 0.88),
    SIDES,
    4,
    o,
  );
  if (u.coat) {
    // aba do capote: aberta na frente (mostra a calça), mais comprida atrás e com espessura de pano
    skirt(t, u.cloth, 0);
    skirt(t, u.clothDark, 0.007);
  }
  const s = new PartBuilder();
  // joelho da calça, franzido para dentro da perneira
  tube(
    s,
    [
      [0.006, 0.02, 0],
      [0.002, -0.035, 0],
      [0, -0.07, 0],
    ],
    [0.054, 0.061, 0.046],
    shade(u.cloth, 0.88),
    SIDES,
    2,
    o,
  );
  const y0 = -0.056;
  const y1 = -leg.ankle - 0.008;
  if (u.leg === 'puttee') {
    // faixa enrolada: voltas em cone, uma por cima da outra
    const n = 5;
    const r = (k: number) => 0.049 - 0.012 * k;
    for (let i = 0; i < n; i++) {
      const [p, q] = [i / n, (i + 1.08) / n];
      tube(
        s,
        [
          [0.001, y0 + (y1 - y0) * p, 0],
          [0.001, y0 + (y1 - y0) * Math.min(1, q), 0],
        ],
        [r(p) - 0.003, r(p) + 0.0015],
        i % 2 ? u.puttee : shade(u.puttee, 0.86),
        SIDES,
        1,
        { ...o, caps: false },
      );
    }
  } else {
    tube(
      s,
      [
        [0.002, y0, 0],
        [0, -0.13, 0],
        [0, y1, 0],
      ],
      [0.052, 0.049, 0.041],
      u.boot,
      SIDES,
      2,
      { ...o, caps: false },
    );
    tube(
      s,
      [
        [0.002, y0 + 0.004, 0],
        [0.002, y0 - 0.016, 0],
      ],
      [0.0545, 0.0535],
      shade(u.boot, 1.25),
      SIDES,
      1,
      { ...o, caps: false },
    );
  }
  const f = new PartBuilder();
  egg(f, [0, -0.002, 0], [0.041, 0.032, 0.042], u.boot, 5);
  f.convex(
    [
      [leg.heel - 0.004, 0, -0.034],
      [leg.heel - 0.004, 0, 0.034],
      [leg.heel - 0.006, -0.032, -0.036],
      [leg.heel - 0.006, -0.032, 0.036],
      [0.032, 0.002, -0.031],
      [0.032, 0.002, 0.031],
      [leg.toe - 0.006, -0.014, -0.03],
      [leg.toe - 0.006, -0.014, 0.03],
      [leg.toe + 0.006, -0.032, -0.026],
      [leg.toe + 0.006, -0.032, 0.026],
    ],
    u.boot,
  );
  box(f, leg.toe - leg.heel + 0.014, 0.014, 0.068, SOLE, [(leg.toe + leg.heel) / 2, -leg.sole + 0.007, 0]);
  return { thigh: finishSoldierPart(t.build(), FACET), shin: finishSoldierPart(s.build(), FACET), foot: finishSoldierPart(f.build(), FACET) };
}

// ------------------------------------------------------------------ cabeça e coberturas

/** Sólido de revolução em pé, com os vértices ajustados por `bend` (aba que sobe, desce ou dobra). */
function turned(b: PartBuilder, profile: [number, number][], color: string, seg: number, bend?: (v: THREE.Vector3) => void): void {
  const g = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  );
  if (bend) {
    const p = g.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      bend(v);
      p.setXYZ(i, v.x, v.y, v.z);
    }
  }
  b.add(g, color);
}

/** Pala curta na frente (quepes e gorros). */
function peak(b: PartBuilder, color: string, y = 0): void {
  b.convex(
    [
      [0.066, y + 0.008, -0.05],
      [0.066, y + 0.008, 0.05],
      [0.084, y + 0.006, 0],
      [0.116, y - 0.014, -0.026],
      [0.116, y - 0.014, 0.026],
      [0.066, y, -0.05],
      [0.066, y, 0.05],
    ],
    color,
  );
}

/** Cobertura do país em torno da origem do capacete (borda em y ≈ 0). Lisa: sem emblema, coroa, cocar ou insígnia. */
function cover(b: PartBuilder, a: PartBuilder, u: EpochArmy): void {
  const c = u.helmetColor;
  const n = fine() ? 12 : 9;
  const stripe = (r0: number, y0: number, r1: number, y1: number, seg = n) =>
    turned(
      a,
      [
        [r0, y0],
        [r1, y1],
      ],
      '#ffffff',
      seg,
    );
  switch (u.helmet) {
    case 'adrian': {
      turned(
        b,
        [
          [0.103, -0.026],
          [0.103, -0.02],
          [0.0895, 0.002],
          [0.088, 0.03],
          [0.078, 0.06],
          [0.058, 0.083],
          [0.03, 0.096],
          [0, 0.099],
        ],
        c,
        n,
        (v) => void (v.y < 0.002 && (v.x *= 1.1)),
      );
      stripe(0.0935, 0.003, 0.0895, 0.031);
      // crista de aço, da testa à nuca
      const arc = (r: number, k: number): [number, number][] =>
        Array.from({ length: 7 }, (_, i) => [Math.cos((Math.PI * (k ? 6 - i : i)) / 6) * r * 0.92, 0.022 + Math.max(0, Math.sin((Math.PI * i) / 6)) * r * 0.86]);
      b.side([...arc(0.1, 0).map(([x, y]) => [x, y + 0.004] as [number, number]), ...arc(0.08, 1).map(([x, y]) => [x, y] as [number, number])], 0.02, shade(c, 1.15, 'rigid'));
      break;
    }
    case 'brodie':
      turned(
        b,
        [
          [0.132, 0.0],
          [0.13, 0.008],
          [0.094, 0.02],
          [0.089, 0.038],
          [0.076, 0.064],
          [0.05, 0.082],
          [0, 0.09],
        ],
        c,
        fine() ? 14 : 11,
      );
      stripe(0.0975, 0.0215, 0.0885, 0.046, fine() ? 14 : 11);
      break;
    case 'stahlhelm':
      turned(
        b,
        [
          [0.112, -0.04],
          [0.108, -0.036],
          [0.093, -0.006],
          [0.09, 0.024],
          [0.083, 0.058],
          [0.063, 0.085],
          [0.032, 0.1],
          [0, 0.103],
        ],
        c,
        fine() ? 14 : 11,
        // a saia desce nos lados e na nuca; na frente sobe e vira a pala
        (v) => {
          if (v.y < -0.01) {
            const k = THREE.MathUtils.smoothstep(v.x, -0.03, 0.09);
            v.y += 0.034 * k;
            v.x *= 1.04;
          }
        },
      );
      stripe(0.096, 0.0, 0.0922, 0.027, fine() ? 14 : 11);
      break;
    case 'pot':
      turned(
        b,
        [
          [0.1, -0.02],
          [0.097, -0.014],
          [0.0915, 0.004],
          [0.09, 0.034],
          [0.081, 0.064],
          [0.06, 0.087],
          [0.03, 0.1],
          [0, 0.103],
        ],
        c,
        n,
        (v) => void (v.y < -0.01 && v.x > 0.05 && ((v.x += 0.012), (v.y += 0.012))),
      );
      stripe(0.095, 0.006, 0.0922, 0.034);
      break;
    case 'papakha':
      // gorro alto de pelo, mais largo em cima
      turned(
        b,
        [
          [0.084, -0.012],
          [0.095, 0.004],
          [0.091, 0.03],
          [0.1, 0.058],
          [0.096, 0.09],
          [0.07, 0.106],
          [0, 0.098],
        ],
        c,
        n,
        (v) => void (v.y > 0 && v.multiply(new THREE.Vector3(1 + 0.03 * Math.sin(v.z * 90), 1, 1 + 0.03 * Math.sin(v.x * 80)))),
      );
      stripe(0.0975, 0.018, 0.0955, 0.036);
      break;
    case 'kabalak':
      // turbante de pano em voltas sobre a armação, com a ponta arredondada
      turned(
        b,
        [
          [0.088, -0.012],
          [0.1, 0.004],
          [0.09, 0.02],
          [0.098, 0.034],
          [0.086, 0.05],
          [0.088, 0.062],
          [0.066, 0.086],
          [0.034, 0.106],
          [0, 0.112],
        ],
        c,
        n,
      );
      stripe(0.0945, 0.0165, 0.0945, 0.0235);
      peak(b, c, -0.004);
      break;
    case 'slouch':
      // feltro de aba larga, com um lado dobrado para cima
      turned(
        b,
        [
          [0.15, -0.006],
          [0.146, 0],
          [0.09, 0.006],
          [0.086, 0.04],
          [0.074, 0.082],
          [0.05, 0.092],
          [0, 0.074],
        ],
        c,
        fine() ? 16 : 12,
        (v) => {
          if (v.y < 0.003 && v.z < -0.06) {
            const k = THREE.MathUtils.smoothstep(-v.z, 0.06, 0.12);
            v.z = THREE.MathUtils.lerp(v.z, -0.1, k);
            v.y += 0.085 * k;
          }
        },
      );
      stripe(0.0925, 0.009, 0.0895, 0.029, fine() ? 16 : 12);
      break;
    case 'rogatywka': {
      // gorro de quatro pontas
      turned(
        b,
        [
          [0.084, -0.008],
          [0.088, 0.0],
          [0.084, 0.036],
        ],
        c,
        8,
      );
      const top: V3[] = [];
      for (let i = 0; i < 8; i++) {
        const t = (i * Math.PI) / 4 + Math.PI / 4;
        const r = i % 2 ? 0.084 : 0.122;
        top.push([Math.cos(t) * r, i % 2 ? 0.088 : 0.098, Math.sin(t) * r]);
        top.push([Math.cos(t) * 0.083, 0.032, Math.sin(t) * 0.083]);
      }
      b.convex(top, c);
      stripe(0.0905, 0.004, 0.0875, 0.032, 8);
      peak(b, u.webDark);
      break;
    }
    case 'kepi':
      turned(
        b,
        [
          [0.083, -0.008],
          [0.087, 0.0],
          [0.084, 0.036],
          [0.088, 0.06],
          [0.08, 0.07],
          [0, 0.068],
        ],
        c,
        n,
        (v) => void (v.y > 0.05 && (v.y -= v.x * 0.12)),
      );
      stripe(0.0895, 0.003, 0.0872, 0.032);
      peak(b, u.webDark);
      break;
    case 'knit':
      // gorro de tricô do explorador de 1939: justo na cabeça, a dobra canelada grossa e a ponta mole caída para trás
      turned(
        b,
        [
          [0.066, 0.012],
          [0.07, 0.04],
          [0.066, 0.066],
          [0.054, 0.09],
          [0.034, 0.108],
          [0.014, 0.118],
          [0, 0.119],
        ],
        c,
        n,
        (v) => {
          const k = Math.max(0, (v.y - 0.05) / 0.07);
          v.x -= 0.05 * k * k;
          v.y -= 0.022 * k * k + 0.12 * k * Math.max(0, -v.x - 0.02);
          v.z += 0.014 * k * k;
        },
      );
      turned(
        b,
        [
          [0.068, -0.022],
          [0.0765, -0.018],
          [0.079, -0.002],
          [0.0765, 0.016],
          [0.068, 0.02],
        ],
        shade(c, 0.74),
        n * 2,
        (v) => {
          // canelado: um vértice sim, outro não; a dobra sobe na testa e cobre a nuca
          const k = Math.round((Math.atan2(v.z, v.x) / (Math.PI * 2)) * n * 2) % 2 ? 0.95 : 1;
          v.y += v.x * 0.14;
          v.x *= k;
          v.z *= k;
        },
      );
      turned(
        a,
        [
          [0.0715, 0.019],
          [0.0735, 0.036],
        ],
        '#ffffff',
        n,
        (v) => void (v.y += v.x * 0.14),
      );
      break;
    case 'felt':
      turned(
        b,
        [
          [0.082, -0.004],
          [0.087, 0.004],
          [0.084, 0.04],
          [0.07, 0.066],
          [0.042, 0.082],
          [0, 0.086],
        ],
        c,
        n,
      );
      stripe(0.0905, 0.003, 0.0885, 0.024);
      break;
  }
}

/** Cabeça: pescoço e cabeça escuros, a máscara lisa facetada (sem olhos, boca ou pele) e a cobertura do país. */
export function epochHead(u: EpochArmy): ModelLayers {
  const l = layers();
  const b = l.body;
  egg(b, [0.0, 0.43, 0], [0.06, 0.066, 0.056], NECK_DARK, 7);
  tube(
    b,
    [
      [-0.002, 0.3, 0],
      [0.008, 0.385, 0],
    ],
    [0.044, 0.042],
    NECK_DARK,
    SIDES,
    1,
    { caps: false },
  );
  // máscara: laterais e queixo escuros, placa lisa no meio (nem olho, nem boca, nem pele)
  const jaw = (s: number): V3[] => [
    [0.03, 0.44, s * 0.053],
    [0.062, 0.438, s * 0.03],
    [0.03, 0.4, s * 0.053],
    [0.06, 0.398, s * 0.03],
    [0.03, 0.368, s * 0.038],
    [0.06, 0.352, s * 0.016],
    [0.03, 0.352, s * 0.02],
  ];
  b.convex([...jaw(1), ...jaw(-1)], JAW);
  const plateOf = (s: number): V3[] => [
    [0.058, 0.44, s * 0.034],
    [0.076, 0.438, s * 0.012],
    [0.058, 0.402, s * 0.034],
    [0.083, 0.4, s * 0.011],
    [0.072, 0.37, s * 0.013],
    [0.056, 0.372, s * 0.018],
  ];
  b.convex([...plateOf(1), ...plateOf(-1)], FACE);
  const cb = new PartBuilder();
  const ca = new PartBuilder();
  cover(cb, ca, u);
  const m = new THREE.Matrix4().compose(new THREE.Vector3(-0.004, 0.436, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.05)), new THREE.Vector3(1.04, 1.04, 1.02));
  b.merge(cb.build(), m);
  l.accent.merge(ca.build(), m);
  if (fine() && u.helmet !== 'knit')
    // jugular de couro até o queixo
    tube(
      b,
      [
        [0.0, 0.43, -0.07],
        [0.034, 0.372, -0.044],
        [0.056, 0.35, 0],
        [0.034, 0.372, 0.044],
        [0.0, 0.43, 0.07],
      ],
      0.0042,
      u.webDark,
      3,
      5,
    );
  const out = l.build();
  finishSoldierPart(out.body, FACET);
  return out;
}

// ------------------------------------------------------------------ armas

/**
 * Fuzil de ferrolho da época (1 m ≈ 0,61), com a soleira em `o` e o cano em +x. 1914: o fuzil curto britânico escolhido
 * pelo responsável (madeira até a boca, bocal de aço chato, carregador à frente do gatilho). 1939: madeira mais curta e
 * a ponta do cano à mostra.
 */
export function boltRifle(b: PartBuilder, o: V3, war: 1 | 2): V3 {
  const at = (dx: number, dy: number, dz = 0): V3 => [o[0] + dx, o[1] + dy, o[2] + dz];
  const end = war === 1 ? 0.655 : 0.56;
  // coronha com a soleira de aço, o punho fino e a madeira do cano em duas partes
  b.side(
    [
      [0.006, -0.09],
      [0.13, -0.052],
      [0.2, -0.046],
      [0.2, -0.008],
      [0.165, -0.014],
      [0.13, -0.002],
      [0.006, -0.004],
    ],
    0.03,
    WOOD,
    at(0, 0),
  );
  box(b, 0.01, 0.09, 0.034, BRIGHT, at(0.002, -0.046));
  b.side(
    [
      [0.2, -0.044],
      [0.42, -0.038],
      [end, -0.026],
      [end, -0.004],
      [0.2, -0.008],
    ],
    0.034,
    WOOD,
    at(0, 0),
  );
  b.side(
    [
      [0.35, -0.004],
      [end, -0.004],
      [end, 0.014],
      [0.35, 0.018],
    ],
    0.029,
    WOOD_DARK,
    at(0, 0),
  );
  // caixa da culatra, ferrolho com a bola, guarda-mato e carregador
  cyl(b, 0.014, 0.014, 0.17, STEEL, at(0.268, 0.004), [0, 0, Math.PI / 2], 6);
  limb(b, at(0.205, 0.004, 0.01), at(0.2, -0.018, 0.04), 0.005, 0.005, BRIGHT);
  egg(b, at(0.199, -0.022, 0.044), [0.009, 0.009, 0.009], BRIGHT, 5);
  box(b, 0.055, 0.005, 0.014, STEEL, at(0.225, -0.066));
  box(b, 0.005, 0.022, 0.012, STEEL, at(0.198, -0.055));
  box(b, 0.05, 0.042, 0.024, STEEL, at(0.284, -0.056), [0, 0, 0.1]);
  // alça e massa de mira, braçadeiras do cano
  box(b, 0.05, 0.01, 0.016, STEEL, at(0.385, 0.022), [0, 0, 0.12]);
  for (const x of war === 1 ? [0.47] : [0.42, 0.53]) box(b, 0.014, 0.052, 0.037, BRIGHT, at(x, -0.01));
  if (war === 1) {
    // bocal chato que envolve a ponta, com as orelhas da massa
    box(b, 0.03, 0.036, 0.032, STEEL, at(0.662, -0.008));
    for (const s of [-1, 1]) box(b, 0.016, 0.014, 0.004, STEEL, at(0.664, 0.016, s * 0.011));
    cyl(b, 0.009, 0.009, 0.022, STEEL, at(0.689, 0), [0, 0, Math.PI / 2], 6);
  } else {
    cyl(b, 0.0085, 0.01, 0.15, STEEL, at(0.625, 0.004), [0, 0, -Math.PI / 2], 6);
    box(b, 0.02, 0.022, 0.006, STEEL, at(0.68, 0.02));
  }
  // bandoleira de couro por baixo
  limb(b, at(0.09, -0.074), at(0.28, -0.092), 0.005, 0.005, WEB.brown[1]);
  limb(b, at(0.28, -0.092), at(0.47, -0.04), 0.005, 0.005, WEB.brown[1]);
  return at(0.7, war === 1 ? 0 : 0.004);
}

/**
 * Fuzil de atirador Mannlicher M1895, pelas duas fotos de referência do responsável (1 px da foto = 0,000444; alturas
 * 10% maiores, para a leitura de longe): madeira avermelhada quase até a boca, carregador inclinado que emenda no
 * guarda-mato, ferrolho reto com a bola ao lado e a luneta alta, presa em dois suportes.
 */
const MANNLICHER = {
  wood: paint('#694529', 'polymer'),
  top: paint('#583a23', 'polymer'),
  butt: paint('#3f2618', 'polymer'),
  steel: paint('#6d6c67', 'gunmetal'),
  dark: paint('#2f3031', 'gunmetal'),
  mount: paint('#4a4a48', 'gunmetal'),
};
export function mannlicherRifle(b: PartBuilder, o: V3): V3 {
  const at = (dx: number, dy: number, dz = 0): V3 => [o[0] + dx, o[1] + dy, o[2] + dz];
  const X: V3 = [0, 0, Math.PI / 2];
  const { wood, top, butt, steel, dark, mount } = MANNLICHER;
  // coronha: larga e caída, com o bico do punho; a ponta escurecida pelo uso
  b.side(
    [
      [0.024, -0.106],
      [0.133, -0.062],
      [0.133, -0.019],
      [0.024, -0.03],
    ],
    0.03,
    wood,
    at(0, 0),
  );
  b.side(
    [
      [0.012, -0.11],
      [0.026, -0.1055],
      [0.026, -0.0298],
      [0, -0.034],
    ],
    0.031,
    butt,
    at(0, 0),
  );
  b.side(
    [
      [0.132, -0.0624],
      [0.153, -0.062],
      [0.168, -0.047],
      [0.2, -0.041],
      [0.2, -0.004],
      [0.153, -0.021],
      [0.132, -0.019],
    ],
    0.027,
    wood,
    at(0, 0),
  );
  // telha comprida, que afina até a ponta, e a guarda de cima
  b.side(
    [
      [0.198, -0.041],
      [0.289, -0.031],
      [0.735, -0.013],
      [0.735, 0],
      [0.345, 0],
      [0.23, -0.003],
      [0.198, -0.004],
    ],
    0.031,
    wood,
    at(0, 0),
  );
  b.side(
    [
      [0.35, -0.001],
      [0.735, -0.001],
      [0.735, 0.01],
      [0.4, 0.0115],
      [0.35, 0.006],
    ],
    0.026,
    top,
    at(0, 0),
  );
  // carregador inclinado e guarda-mato
  b.side(
    [
      [0.232, -0.036],
      [0.232, -0.053],
      [0.275, -0.055],
      [0.291, -0.041],
      [0.289, -0.03],
    ],
    0.018,
    steel,
    at(0, 0),
  );
  box(b, 0.034, 0.005, 0.011, steel, at(0.215, -0.059));
  box(b, 0.005, 0.022, 0.011, steel, at(0.197, -0.049), [0, 0, 0.35]);
  box(b, 0.004, 0.016, 0.005, dark, at(0.216, -0.048), [0, 0, -0.25]);
  // culatra e o ferrolho reto, com a bola ao lado
  cyl(b, 0.0115, 0.0125, 0.14, steel, at(0.278, 0.003), X, 6);
  limb(b, at(0.221, 0.003, 0.004), at(0.221, 0, 0.03), 0.005, 0.005, steel);
  egg(b, at(0.221, -0.001, 0.034), [0.0105, 0.0105, 0.0105], steel, 7);
  box(b, 0.008, 0.016, 0.008, steel, at(0.21, 0.01), [0, 0, 0.4]);
  // alça de mira, braçadeiras, cano à mostra e massa
  box(b, 0.044, 0.005, 0.014, dark, at(0.374, 0.0135));
  box(b, 0.013, 0.034, 0.034, steel, at(0.535, -0.0035));
  box(b, 0.014, 0.028, 0.034, dark, at(0.722, -0.001));
  cyl(b, 0.0065, 0.0075, 0.046, dark, at(0.753, 0), [0, 0, -Math.PI / 2], 6);
  box(b, 0.008, 0.014, 0.005, dark, at(0.76, 0.011));
  // luneta: ocular larga, tubo, objetiva, torre de regulagem e os dois suportes
  const sy = 0.035;
  cyl(b, 0.0095, 0.0125, 0.045, dark, at(0.191, sy), [0, 0, -Math.PI / 2], 9);
  cyl(b, 0.0085, 0.0085, 0.12, dark, at(0.27, sy), X, 9);
  cyl(b, 0.0112, 0.0112, 0.024, dark, at(0.339, sy), X, 9);
  cyl(b, 0.0075, 0.0085, 0.013, steel, at(0.294, sy + 0.013), [0, 0, 0], 6);
  box(b, 0.017, 0.042, 0.021, mount, at(0.242, 0.025));
  box(b, 0.011, 0.042, 0.021, mount, at(0.313, 0.025));
  return at(0.777, 0);
}

/**
 * Mosin-Nagant 91/30 de atirador, com a luneta PU: o fuzil do atirador de 1939. A foto enviada pelo responsável é do 7.62 TKIV 85
 * finlandês (1984), feito sobre a mesma ação; aqui entra a versão da Segunda Guerra, pelas medidas publicadas (1.232 mm, cano de
 * 730 mm, luneta de 169 mm; 1 mm = 0,00064). A luneta é um pouco maior que a real, para ler de longe. Sem marcações.
 */
const MOSIN = {
  wood: paint('#6b3d24', 'polymer'),
  top: paint('#5a321d', 'polymer'),
  steel: paint('#54575a', 'gunmetal'),
  dark: paint('#2d3032', 'gunmetal'),
  bright: paint('#8b8a84', 'metal'),
};
export function mosinRifle(b: PartBuilder, o: V3): V3 {
  const at = (dx: number, dy: number, dz = 0): V3 => [o[0] + dx, o[1] + dy, o[2] + dz];
  const X: V3 = [0, 0, Math.PI / 2];
  const { wood, top, steel, dark, bright } = MOSIN;
  // coronha caída com o punho reto e a soleira de aço
  b.side([[0.004, -0.106], [0.122, -0.056], [0.18, -0.045], [0.215, -0.041], [0.215, -0.004], [0.18, -0.013], [0.145, -0.018], [0.004, -0.024]], 0.03, wood, at(0, 0));
  box(b, 0.006, 0.084, 0.032, steel, at(0.002, -0.065));
  // telha comprida, que afina até a ponteira, e a guarda de cima à frente da alça
  b.side([[0.213, -0.041], [0.32, -0.034], [0.712, -0.016], [0.712, 0], [0.213, -0.003]], 0.031, wood, at(0, 0));
  b.side([[0.392, -0.001], [0.705, -0.001], [0.705, 0.01], [0.392, 0.013]], 0.026, top, at(0, 0));
  // carregador anguloso à frente do gatilho, guarda-mato e gatilho
  b.side([[0.246, -0.034], [0.25, -0.064], [0.288, -0.07], [0.314, -0.052], [0.314, -0.032]], 0.018, dark, at(0, 0));
  box(b, 0.052, 0.005, 0.013, dark, at(0.225, -0.062));
  box(b, 0.005, 0.02, 0.013, dark, at(0.2, -0.053), [0, 0, 0.35]);
  box(b, 0.004, 0.016, 0.005, bright, at(0.222, -0.05), [0, 0, -0.2]);
  // culatra, cabeça do ferrolho e a alavanca comprida virada para baixo, com a bola
  cyl(b, 0.0125, 0.0125, 0.135, steel, at(0.268, 0.004), X, 7);
  cyl(b, 0.0085, 0.0085, 0.024, bright, at(0.19, 0.004), X, 6);
  limb(b, at(0.222, 0.003, 0.008), at(0.223, -0.026, 0.04), 0.005, 0.0045, bright);
  egg(b, at(0.223, -0.031, 0.044), [0.01, 0.01, 0.01], bright, 6);
  // alça de mira, as duas braçadeiras, a ponteira, o cano à mostra com a vareta e a massa com o protetor redondo
  b.side([[0.33, 0.006], [0.39, 0.006], [0.386, 0.02], [0.345, 0.014]], 0.016, dark, at(0, 0));
  for (const x of [0.49, 0.64]) box(b, 0.011, x < 0.5 ? 0.041 : 0.035, 0.0335, steel, at(x, x < 0.5 ? -0.007 : -0.005));
  box(b, 0.012, 0.03, 0.033, steel, at(0.71, -0.004));
  cyl(b, 0.0065, 0.0075, 0.075, dark, at(0.7515, 0), [0, 0, -Math.PI / 2], 6);
  box(b, 0.046, 0.004, 0.004, steel, at(0.735, -0.0125));
  box(b, 0.01, 0.012, 0.005, dark, at(0.773, 0.01));
  cyl(b, 0.0075, 0.0075, 0.015, dark, at(0.773, 0.019), X, 7);
  // luneta PU: curta e grossa, com a ocular e a objetiva quase iguais, dois botões e a base presa ao lado esquerdo da caixa
  const sy = 0.049;
  cyl(b, 0.0098, 0.0098, 0.092, dark, at(0.264, sy), X, 8);
  cyl(b, 0.0112, 0.0132, 0.024, dark, at(0.208, sy), [0, 0, -Math.PI / 2], 8);
  cyl(b, 0.0128, 0.0112, 0.026, dark, at(0.321, sy), [0, 0, -Math.PI / 2], 8);
  cyl(b, 0.0075, 0.0085, 0.014, steel, at(0.262, sy + 0.0155), [0, 0, 0], 6);
  cyl(b, 0.0075, 0.0085, 0.014, steel, at(0.262, sy, -0.0155), [Math.PI / 2, 0, 0], 6);
  box(b, 0.034, 0.018, 0.024, steel, at(0.285, sy - 0.005));
  box(b, 0.048, 0.044, 0.006, steel, at(0.275, 0.021, -0.0145));
  if (fine()) {
    // vidros da luneta, parafusos da base e os rasgos da bandoleira
    cyl(b, 0.0105, 0.0105, 0.002, LENS, at(0.3345, sy), X, 8);
    cyl(b, 0.0095, 0.0095, 0.002, LENS, at(0.1955, sy), X, 8);
    for (const x of [0.262, 0.288]) cyl(b, 0.0045, 0.0045, 0.003, bright, at(x, 0.012, -0.0185), [Math.PI / 2, 0, 0], 6);
    for (const [x, y] of [
      [0.075, -0.052],
      [0.44, -0.017],
    ] as const)
      box(b, 0.022, 0.007, 0.0318, dark, at(x, y));
  }
  return at(0.789, 0);
}

/**
 * STG44, a arma da Infantaria de 1939, pelas duas fotos de referência do responsável (1 px da foto = 0,000321; alturas 10%
 * maiores, para a leitura de longe): coronha de madeira, caixa de chapa estampada, punho avermelhado, carregador comprido e
 * curvo, tubo do gás por cima do cano e a massa de mira alta com o protetor. Sem as marcações da arma real.
 */
const STG = {
  wood: paint('#4d3226', 'polymer'),
  grip: paint('#6e3d25', 'polymer'),
  steel: paint('#4f4e49', 'gunmetal'),
  light: paint('#77746a', 'metal'),
  dark: paint('#33363a', 'gunmetal'),
  mag: paint('#27313a', 'gunmetal'),
  rib: paint('#3c4954', 'gunmetal'),
};
export function stg44(b: PartBuilder, o: V3): V3 {
  const K = 0.000321;
  // da foto (pixels; a linha do cano em y = 177) para a arma
  const p = (x: number, y: number): [number, number] => [(x - 68) * K, (177 - y) * K * 1.1];
  const at = (x: number, y: number, z = 0): V3 => [o[0] + (x - 68) * K, o[1] + (177 - y) * K * 1.1, o[2] + z];
  const side = (pts: [number, number][], depth: number, color: string): void => void b.side(pts.map(([x, y]) => p(x, y)).reverse(), depth, color, o);
  const X: V3 = [0, 0, Math.PI / 2];
  const { wood, grip, steel, light, dark, mag, rib } = STG;
  // o padrão só leva o que aparece na câmera do jogo; o detalhe miúdo fica para o Ultra
  const F = fine();
  // coronha com o alto rebaixado e a soleira de aço
  side(F ? [[74, 147], [245, 144], [300, 153], [400, 150], [485, 112], [522, 110], [522, 246], [470, 256], [160, 396], [98, 404], [72, 400]] : [[74, 147], [400, 150], [485, 111], [522, 110], [522, 246], [470, 256], [120, 402], [74, 402]], 0.03, wood);
  box(b, 0.004, 0.088, 0.032, dark, at(72, 274));
  // caixa: anel claro de trás, tubo de cima, bloco do carregador e a caixa escura do gatilho
  side([[518, 108], [642, 108], [642, 244], [518, 244]], 0.031, light);
  side([[640, 112], [908, 108], [908, 190], [640, 190]], 0.027, steel);
  side([[640, 188], [908, 188], [935, 302], [870, 306], [652, 272]], 0.024, dark);
  side([[904, 106], [1197, 108], [1197, 212], [1122, 216], [1096, 238], [1096, 292], [922, 292], [904, 262]], 0.032, steel);
  box(b, 110 * K, 0.011, 0.003, dark, at(1040, 152, 0.0155));
  // punho inclinado e guarda-mato
  side(F ? [[662, 274], [752, 284], [652, 452], [626, 462], [564, 424], [566, 402]] : [[662, 274], [752, 284], [640, 460], [562, 416]], 0.027, grip);
  box(b, 150 * K, 0.005, 0.013, dark, at(790, 362));
  box(b, 0.005, 0.024, 0.013, dark, at(868, 334), [0, 0, -0.2]);
  // carregador comprido e curvo, com a chapa mais clara das estrias
  side([[978, 288], [1092, 288], [1106, 400], [1140, 520], [1194, 640], [1090, 690], [1030, 560], [992, 430]], 0.021, mag);
  side(F ? [[1008, 318], [1062, 316], [1078, 410], [1110, 520], [1150, 616], [1108, 636], [1062, 530], [1024, 420]] : [[1008, 318], [1062, 316], [1092, 465], [1150, 616], [1108, 636], [1042, 475]], 0.0235, rib);
  // alça de mira sobre a caixa
  side([[956, 110], [956, F ? 82 : 66], [1112, F ? 80 : 62], [1142, 110]], 0.018, dark);
  // telha de chapa, braçadeira clara e o tubo do gás
  side([[1195, 112], [1565, 112], [1565, 197], [1500, 197], [1240, 220], [1195, 200]], 0.03, steel);
  side([[1560, 108], [1640, 108], [1640, 200], [1560, 200]], 0.032, light);
  box(b, 104 * K, 0.0065, 0.0065, steel, at(1690, 127));
  // cano à mostra, a massa de mira alta com o protetor e a porca da boca
  cyl(b, 0.0068, 0.0075, 220 * K, dark, at(1745, 177), [0, 0, -Math.PI / 2], 5);
  side([[1846, 194], [1908, 194], [1897, 82], [1862, 82]], 0.013, steel);
  box(b, 46 * K, 0.0125, 0.017, dark, at(1877, 62));
  cyl(b, 0.0088, 0.0088, 40 * K, dark, at(1923, 177), X, F ? 7 : 5);
  if (F) {
    // furos da telha, gatilho, folha da alça, fundo do carregador, ponta do tubo do gás
    for (const x of [1290, 1340, 1390, 1440, 1490]) box(b, 0.006, 0.0045, 0.0306, dark, at(x, 184));
    box(b, 0.004, 0.017, 0.005, light, at(795, 318), [0, 0, 0.15]);
    box(b, 118 * K, 0.006, 0.012, steel, at(1068, 66), [0, 0, 0.06]);
    box(b, 128 * K, 0.005, 0.025, dark, at(1143, 670), [0, 0, 0.46]);
    box(b, 0.006, 0.009, 0.009, light, at(1738, 127));
    // pinos da caixa, vincos da estampa e o anel da bandoleira
    for (const [x, y] of [
      [598, 208],
      [708, 222],
      [826, 226],
      [938, 288],
    ] as const)
      cyl(b, 0.0038, 0.0038, 0.0345, light, at(x, y), [Math.PI / 2, 0, 0], 6);
    box(b, 220 * K, 0.0035, 0.0285, light, at(770, 128));
    box(b, 150 * K, 0.0035, 0.0335, light, at(1010, 206));
    box(b, 0.008, 0.02, 0.036, dark, at(1588, 146));
  }
  return at(1943, 177);
}

/**
 * BAR das Forças Especiais de 1939, pelas três fotos enviadas pelo responsável (1 px da primeira = 0,000755, os 1.194 mm
 * da arma na escala do soldado): coronha de nogueira, caixa alta de aço usinado com o degrau da alça de mira, janela de
 * ejeção clara, carregador reto de 20 tiros, telha grossa de madeira com o quadriculado e o tubo do gás embaixo do cano.
 * Sem o bipé (o da segunda foto era tirado para andar leve) e sem as marcações da arma real.
 */
const BAR = {
  wood: paint('#74412a', 'polymer'),
  check: paint('#452619', 'polymer'),
  steel: paint('#565a5e', 'gunmetal'),
  light: paint('#8d8f8e', 'metal'),
  dark: paint('#33363a', 'gunmetal'),
  mag: paint('#27303a', 'gunmetal'),
  rib: paint('#3b4650', 'gunmetal'),
};
export function barRifle(b: PartBuilder, o: V3): V3 {
  const K = 0.000755;
  // da foto (pixels; a linha do cano em y = 209) para a arma
  const p = (x: number, y: number): [number, number] => [(x - 13) * K, (209 - y) * K * 1.1];
  const at = (x: number, y: number, z = 0): V3 => [o[0] + (x - 13) * K, o[1] + (209 - y) * K * 1.1, o[2] + z];
  const side = (pts: [number, number][], depth: number, color: string): void => void b.side(pts.map(([x, y]) => p(x, y)).reverse(), depth, color, o);
  const X: V3 = [0, 0, Math.PI / 2];
  const { wood, check, steel, light, dark, mag, rib } = BAR;
  const F = fine();
  // coronha caída, com a soleira de aço e a barriga atrás do gatilho
  side(F ? [[15, 231], [150, 224], [204, 222], [242, 258], [214, 282], [188, 279], [110, 300], [34, 324], [28, 322]] : [[15, 231], [204, 222], [242, 258], [208, 282], [186, 279], [30, 324]], 0.03, wood);
  box(b, 0.005, 0.077, 0.031, dark, at(20, 277), [0, 0, 0.14]);
  // caixa: pescoço inclinado, corpo alto e o degrau antes da janela de ejeção
  side([[192, 225], [240, 199], [306, 199], [322, 186], [356, 186], [366, 194], [434, 194], [434, 254], [262, 254], [234, 260]], 0.035, steel);
  box(b, 70 * K, 13 * K, 0.0365, light, at(385, 206));
  // alça de mira
  side([[242, 200], [246, 181], [292, 184], [292, 200]], 0.02, dark);
  // guarda-mato e a base do gatilho
  side([[300, 252], [344, 252], [344, 279], [300, 279]], 0.027, dark);
  box(b, 48 * K, 0.005, 0.014, dark, at(282, 278));
  box(b, 0.005, 0.02, 0.014, dark, at(260, 266), [0, 0, -0.25]);
  // carregador reto, com o fundo inclinado e a estria mais clara
  side([[344, 250], [413, 250], [413, 317], [344, 332]], 0.024, mag);
  side([[384, 254], [398, 254], [398, 317], [384, 320]], 0.0265, rib);
  // telha grossa de madeira com o painel quadriculado
  side([[432, 203], [616, 203], [633, 213], [633, 243], [624, 255], [432, 251]], 0.041, wood);
  side([[474, 209], [571, 209], [571, 247], [474, 247]], 0.0425, check);
  // cano, tubo do gás e a braçadeira que os une
  cyl(b, 0.0088, 0.0098, 270 * K, dark, at(760, 209), X, F ? 7 : 5);
  cyl(b, 0.0076, 0.0076, 178 * K, steel, at(718, 231), X, F ? 6 : 5);
  box(b, 19 * K, 0.032, 0.021, steel, at(784, 219));
  // massa de mira e o quebra-chamas
  side([[879, 202], [899, 202], [894, 181], [884, 181]], 0.01, dark);
  cyl(b, 0.0108, 0.0108, 22 * K, steel, at(888, 209), X, F ? 7 : 5);
  cyl(b, 0.0098, 0.0104, 82 * K, dark, at(937, 209), X, F ? 8 : 6);
  if (F) {
    // gatilho, tambor da alça, pinos da caixa, fundo do carregador e a argola da bandoleira
    box(b, 0.004, 0.015, 0.005, light, at(288, 265), [0, 0, 0.2]);
    cyl(b, 0.0062, 0.0062, 0.026, steel, at(253, 188), [Math.PI / 2, 0, 0], 7);
    for (const [x, y] of [[322, 234], [424, 243], [336, 268]] as const) cyl(b, 0.004, 0.004, 0.0365, light, at(x, y), [Math.PI / 2, 0, 0], 6);
    box(b, 70 * K, 0.005, 0.027, dark, at(379, 324), [0, 0, 0.2]);
    box(b, 0.009, 0.013, 0.006, light, at(622, 260));
  }
  return at(978, 209);
}

/**
 * M1 Garand dos engenheiros de 1939, pela foto enviada pelo responsável (1 px = 0,000551, os 1.103 mm da arma na escala do
 * soldado): madeira avermelhada quase até a boca em três partes, caixa baixa de aço, tambor da alça de mira, haste do
 * ferrolho do lado direito e a massa de mira alta na ponta, com o tubo do gás embaixo. Sem marcações.
 */
const GARAND = { wood: paint('#7b3f24', 'polymer'), hand: paint('#6a3520', 'polymer'), steel: paint('#50534f', 'gunmetal'), dark: paint('#363a3a', 'gunmetal'), light: paint('#85877f', 'metal') };
export function garandRifle(b: PartBuilder, o: V3): V3 {
  const K = 0.000551;
  // da foto (pixels; a linha do cano em y = 79) para a arma
  const p = (x: number, y: number): [number, number] => [(x - 34) * K, (79 - y) * K * 1.1];
  const at = (x: number, y: number, z = 0): V3 => [o[0] + (x - 34) * K, o[1] + (79 - y) * K * 1.1, o[2] + z];
  const side = (pts: [number, number][], depth: number, color: string): void => void b.side(pts.map(([x, y]) => p(x, y)).reverse(), depth, color, o);
  const X: V3 = [0, 0, Math.PI / 2];
  const { wood, hand, steel, dark, light } = GARAND;
  const F = fine();
  // coronha, pescoço e o corpo de madeira até a primeira braçadeira
  side([[38, 119], [275, 112], [312, 118], [306, 197], [262, 190], [44, 256]], 0.031, wood);
  side([[310, 118], [368, 90], [862, 82], [862, 112], [640, 142], [566, 154], [466, 150], [374, 148], [306, 197]], 0.034, wood);
  box(b, 0.005, 0.085, 0.033, dark, at(36, 188));
  // telha de cima e a da frente
  side([[606, 61], [868, 64], [868, 84], [606, 84]], 0.027, hand);
  side([[880, 63], [1080, 66], [1080, 107], [880, 114]], 0.031, hand);
  for (const x of [872, 1084]) box(b, 13 * K, 0.031, 0.034, steel, at(x, 88));
  // caixa de aço, janela do ferrolho e a haste do lado direito
  side([[368, 90], [374, 75], [556, 72], [566, 62], [606, 58], [606, 86]], 0.029, steel);
  box(b, 190 * K, 0.006, 0.006, dark, at(660, 78, 0.0165));
  box(b, 0.006, 0.012, 0.014, light, at(560, 70, 0.02));
  // alça de mira de tambor
  cyl(b, 0.0085, 0.0085, 0.034, dark, at(433, 57), [Math.PI / 2, 0, 0], F ? 8 : 6);
  side([[418, 74], [424, 50], [482, 62], [484, 74]], 0.018, dark);
  // guarda-mato e a chapa do carregador interno
  box(b, 70 * K, 0.004, 0.013, dark, at(410, 172));
  box(b, 0.004, 0.017, 0.013, dark, at(376, 160), [0, 0, 0.3]);
  box(b, 0.004, 0.014, 0.013, dark, at(446, 160));
  box(b, 92 * K, 0.007, 0.02, steel, at(512, 146));
  // cano, tubo do gás e a massa de mira
  cyl(b, 0.0066, 0.0072, 172 * K, dark, at(1170, 79), X, F ? 7 : 5);
  cyl(b, 0.0078, 0.0078, 150 * K, steel, at(1165, 97), X, F ? 7 : 5);
  box(b, 28 * K, 0.021, 0.018, steel, at(1222, 86));
  side([[1196, 74], [1200, 48], [1218, 48], [1222, 74]], 0.012, dark);
  if (F) {
    box(b, 0.0035, 0.012, 0.005, light, at(412, 162), [0, 0, 0.25]);
    for (const x of [852, 1088, 122]) box(b, 0.011, 0.012, 0.004, light, at(x, x === 122 ? 240 : 122), [0, 0, 0.5]);
    box(b, 0.011, 0.007, 0.007, dark, at(1150, 108));
    for (const z of [-0.0085, 0.0085]) box(b, 0.009, 0.012, 0.003, dark, at(1209, 52, z));
  }
  return at(1256, 79);
}

/**
 * Panzerschreck da Infantaria Antitanque de 1939, pela foto enviada pelo responsável e pelas medidas publicadas (1,64 m, na
 * escala do soldado): tubo largo no ombro direito, escudo de cantos chanfrados com a janela e os vincos, aro de arame na
 * traseira, reforço e pé de arame na boca. Sem marcações. O tubo passa no mesmo lugar do lança-rojão de hoje.
 */
const SCHRECK = {
  tube: paint('#8b7d52', 'rigid'),
  shield: paint('#988a5e', 'rigid'),
  rib: paint('#7b6f49', 'rigid'),
  dark: paint('#3d3d38', 'gunmetal'),
  wood: paint('#6a4a2e', 'polymer'),
  hole: paint('#17181a', 'polymer'),
  head: paint('#5d6242', 'rigid'),
};
export const SCHRECK_TUBE = { y: 0.066, z: 0.112, back: -0.43, front: 0.57, r: 0.029 };
export function panzerschreck(b: PartBuilder): V3 {
  const { y, z, back, front, r } = SCHRECK_TUBE;
  const F = fine();
  const p = (dx: number, dy = 0, dz = 0): V3 => [dx, y + dy, z + dz];
  const X: V3 = [0, 0, Math.PI / 2];
  const { tube: paintTube, shield, rib, dark, wood, hole } = SCHRECK;
  const n = F ? 10 : 8;
  cyl(b, r, r, front - back, paintTube, p((front + back) / 2), X, n);
  // arames e vincos em barras de quatro lados; tampas escuras em disco
  const wire = (from: V3, to: V3, w: number, color: string): void => {
    const d = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const len = d.length();
    d.normalize();
    box(b, len, w, w, color, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], eulerAlongX([d.x, d.y, d.z]));
  };
  const cap = (x: number, s: 1 | -1) => b.add(new THREE.CircleGeometry(r * 0.9, n), hole, { pos: p(x + s * 0.004), rot: [0, (s * Math.PI) / 2, 0] });
  // reforço da boca, abertura escura e o começo da traseira
  cyl(b, r * 1.1, r * 1.1, 0.055, paintTube, p(front - 0.03), X, n);
  cap(front, 1);
  cap(back, -1);
  // aro de arame que protege a traseira, com as três hastes
  const hoop = (radius: number, x: number, seg: number) => b.add(new THREE.TorusGeometry(radius, 0.0032, 3, seg), dark, { pos: p(x), rot: [0, Math.PI / 2, 0] });
  hoop(r * 1.75, back - 0.03, F ? 14 : 8);
  for (const a of [0.5, 2.6, 4.7]) wire(p(back + 0.03, Math.cos(a) * r, Math.sin(a) * r), p(back - 0.03, Math.cos(a) * r * 1.75, Math.sin(a) * r * 1.75), 0.005, dark);
  // caixa do contato elétrico em cima da traseira
  box(b, 0.05, 0.014, 0.016, dark, p(back + 0.06, r + 0.004));
  // almofada do ombro, gatilho e a empunhadura da frente
  box(b, 0.1, 0.014, 0.036, wood, p(-0.01, -r - 0.002));
  box(b, 0.15, 0.008, 0.014, dark, p(0.14, -r - 0.003));
  box(b, 0.022, 0.05, 0.02, wood, p(0.118, -r - 0.028), [0, 0, 0.16]);
  box(b, 0.02, 0.046, 0.02, wood, p(0.19, -r - 0.026));
  // escudo: chapa de cantos chanfrados presa ao tubo, a maior parte para a esquerda (cobre o rosto)
  const plate = (pts: [number, number][], depth: number, color: string, x: number): void => {
    const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v)));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    b.add(g, color, { pos: p(x) });
  };
  const SX = 0.245;
  plate([[0.022, -0.13], [0.15, -0.13], [0.17, -0.1], [0.176, 0.1], [0.16, 0.135], [0.13, 0.15], [-0.01, 0.15], [-0.05, 0.13], [-0.062, 0.09], [-0.056, -0.05], [-0.03, -0.06], [0.0, -0.09]], 0.006, shield, SX);
  // janela, moldura e os vincos em V
  plate([[0.058, 0.03], [0.112, 0.03], [0.112, 0.094], [0.058, 0.094]], 0.012, rib, SX - 0.003);
  plate([[0.068, 0.041], [0.102, 0.041], [0.102, 0.083], [0.068, 0.083]], 0.015, hole, SX - 0.0045);
  const crease = (y0: number, z0: number, y1: number, z1: number) => wire(p(SX + 0.007, y0, z0), p(SX + 0.007, y1, z1), 0.0081, rib);
  crease(0.03, -0.112, -0.055, -0.158);
  crease(0.03, -0.058, -0.055, -0.03);
  crease(0.128, -0.02, 0.128, -0.14);
  // massa de mira na chapinha do lado esquerdo e o pé de arame da boca
  box(b, 0.006, 0.034, 0.03, shield, p(front - 0.05, 0.022, -r - 0.014));
  wire(p(front - 0.045, -r, -0.012), p(front - 0.045, -r - 0.05, -0.012), 0.0054, dark);
  wire(p(front - 0.045, -r, 0.012), p(front - 0.045, -r - 0.05, 0.012), 0.0054, dark);
  if (F) {
    box(b, 0.004, 0.004, 0.03, dark, p(front - 0.045, -r - 0.05));
    for (const x of [SX - 0.02, SX + 0.03, 0.02]) cyl(b, r * 1.05, r * 1.05, 0.01, rib, p(x), X, n);
    box(b, 0.004, 0.018, 0.012, hole, p(front - 0.046, 0.022, -r - 0.016));
    // fio do gatilho ao contato, por baixo do tubo
    wire(p(0.06, -r * 0.72, -r * 0.72), p(back + 0.05, -r * 0.72, -r * 0.72), 0.0045, dark);
  }
  return p(front);
}

/** Rojão de reserva do municiador, em pé nas costas: ogiva, corpo e o aro da cauda. */
export function schreckRocket(b: PartBuilder, pos: V3): void {
  const { head, dark } = SCHRECK;
  lathe(b, [[0, 0.0], [0, 0.024], [0.04, 0.024], [0.045, 0.012], [0.2, 0.012], [0.225, 0.026], [0.275, 0.026], [0.33, 0.008], [0.335, 0]], head, pos, 7, true);
  box(b, 0.05, 0.012, 0.012, dark, [pos[0], pos[1] + 0.12, pos[2]]);
}

/**
 * Fuzil antitanque Godsal, pela foto de referência do responsável (1 px da foto = 0,000824): cano comprido e nu, culatra
 * recuada sobre a coronha de madeira escura, punho reto de madeira, alça na base do cano e a boca em corneta com dois
 * discos. Não tem bipé nem carregador à mostra.
 */
const GODSAL = { wood: paint('#573625', 'polymer'), grip: paint('#4a2e20', 'polymer'), steel: paint('#66655f', 'gunmetal'), dark: paint('#3a3a3a', 'gunmetal') };
export function antiTankRifle(b: PartBuilder, o: V3): V3 {
  const at = (dx: number, dy: number, dz = 0): V3 => [o[0] + dx, o[1] + dy, o[2] + dz];
  const X: V3 = [0, 0, Math.PI / 2];
  const { wood, grip, steel, dark } = GODSAL;
  // coronha larga e caída, que afina no pescoço, e o berço de madeira sob a culatra
  b.side(
    [
      [0, -0.048],
      [0.034, -0.136],
      [0.06, -0.128],
      [0.178, -0.052],
      [0.178, -0.018],
      [0.01, -0.042],
    ],
    0.034,
    wood,
    at(0, 0),
  );
  b.side(
    [
      [0.172, -0.054],
      [0.3, -0.05],
      [0.366, -0.036],
      [0.366, -0.018],
      [0.172, -0.017],
    ],
    0.037,
    wood,
    at(0, 0),
  );
  // soleira: a chapa escura acompanha o corte inclinado
  box(b, 0.01, 0.095, 0.036, dark, at(0.015, -0.093), [0, 0, 0.37]);
  // punho reto, gatilho e guarda-mato
  box(b, 0.029, 0.074, 0.028, grip, at(0.209, -0.083));
  box(b, 0.04, 0.005, 0.01, steel, at(0.244, -0.071));
  box(b, 0.005, 0.026, 0.01, steel, at(0.266, -0.061), [0, 0, -0.35]);
  box(b, 0.005, 0.018, 0.005, dark, at(0.24, -0.057), [0, 0, -0.25]);
  // culatra: bloco de trás, ferrolho com a bola e o anel que prende o cano
  box(b, 0.034, 0.018, 0.024, steel, at(0.19, -0.01));
  box(b, 0.17, 0.026, 0.031, steel, at(0.285, -0.004));
  cyl(b, 0.0165, 0.0165, 0.12, steel, at(0.262, 0.004), X, 6);
  box(b, 0.05, 0.006, 0.018, dark, at(0.33, 0.012));
  box(b, 0.011, 0.038, 0.01, steel, at(0.284, -0.012, 0.027), [-0.78, 0, 0]);
  cyl(b, 0.0115, 0.0115, 0.022, steel, at(0.289, -0.03, 0.043), [-0.78, 0, 0], 5);
  cyl(b, 0.0195, 0.0195, 0.03, steel, at(0.38, 0), X, 6);
  // cano comprido, afinando até a boca
  cyl(b, 0.0095, 0.0155, 0.53, steel, at(0.655, 0), [0, 0, -Math.PI / 2], 6);
  // alça de mira na base do cano, massa perto da boca
  box(b, 0.07, 0.007, 0.016, dark, at(0.415, 0.021), [0, 0, 0.05]);
  for (const x of [0.385, 0.447]) box(b, 0.012, 0.018, 0.02, dark, at(x, 0.018));
  box(b, 0.018, 0.026, 0.024, dark, at(0.88, 0.002));
  box(b, 0.008, 0.018, 0.006, dark, at(0.88, 0.022));
  // a boca em corneta com os dois discos
  cyl(b, 0.0215, 0.0115, 0.056, steel, at(0.95, 0), [0, 0, -Math.PI / 2], 7);
  for (const x of [0.978, 0.989]) cyl(b, 0.0285, 0.0285, 0.0055, dark, at(x, 0), X, 7);
  cyl(b, 0.0185, 0.0185, 0.014, steel, at(0.997, 0), X, 6);
  return at(1.005, 0);
}
