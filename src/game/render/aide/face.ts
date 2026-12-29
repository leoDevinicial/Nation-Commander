/**
 * Rosto do ajudante de ordens (29/12, `docs/AJUDANTE_DE_ORDENS.md`), modelado à mão plano por plano: cada ponto tem nome e cada face é um plano
 * de escultura (testa, órbita, malar, queixo), numa cor chapada. É desenho, não retrato: olho de duas formas, lábio quase da cor da pele, nada de
 * poro, cílio ou dente contado. 1 unidade = 10 cm; frente = +z; metade direita da imagem = +x, a outra é espelhada.
 */

/** Boca: tudo de 0 a 1 (`wide`, `round`: cantos para fora, lábios para a frente; `seal`: lábios colados; `bite`: lábio de baixo no dente). */
export interface Mouth {
  jaw: number;
  wide: number;
  round: number;
  up: number;
  low: number;
  seal: number;
  bite: number;
  tongue: number;
}
/** Expressão. Os pares valem para o lado esquerdo e o direito da imagem. */
export interface Look {
  browL: number;
  browR: number;
  /** Sobrancelhas para dentro e para baixo. */
  frown: number;
  /** Miolo da testa para cima: preocupação. */
  worry: number;
  /** Abertura do olho: 0 fechado, 1 normal, 1,4 arregalado. */
  lid: number;
  squint: number;
  smileL: number;
  smileR: number;
  sneer: number;
  gazeX: number;
  gazeY: number;
}
export const MOUTH_KEYS = ['jaw', 'wide', 'round', 'up', 'low', 'seal', 'bite', 'tongue'] as const satisfies readonly (keyof Mouth)[];
export const LOOK_KEYS = ['browL', 'browR', 'frown', 'worry', 'lid', 'squint', 'smileL', 'smileR', 'sneer', 'gazeX', 'gazeY'] as const satisfies readonly (keyof Look)[];
export const restMouth = (): Mouth => ({
  jaw: 0,
  wide: 0,
  round: 0,
  up: 0,
  low: 0,
  seal: 0,
  bite: 0,
  tongue: 0,
});
export const restLook = (): Look => ({
  browL: 0,
  browR: 0,
  frown: 0,
  worry: 0,
  lid: 1,
  squint: 0,
  smileL: 0,
  smileR: 0,
  sneer: 0,
  gazeX: 0,
  gazeY: 0,
});

type P3 = [number, number, number];
export const EYE: P3 = [0.355, -0.02, 0.6];
export const EYE_R = 0.24;
/** Pálpebra: um pouco por fora do olho. */
const LID_R = 0.262;
const onEye = (x: number, y: number): P3 => [x, y, EYE[2] + Math.sqrt(Math.max(0.004, LID_R * LID_R - (x - EYE[0]) ** 2 - (y - EYE[1]) ** 2))];

/** Pontos do meio (x = 0) e da metade direita. */
// prettier-ignore
const MID: Record<string, P3> = {
  fT: [0, 0.8, 0.85], fM: [0, 0.62, 0.95], gl: [0, 0.25, 0.98], na: [0, 0.07, 0.87], br: [0, -0.15, 1.05], tp: [0, -0.4, 1.25], tu: [0, -0.52, 1.15], sn: [0, -0.57, 0.98],
  ul: [0, -0.715, 1.0], ui: [0, -0.795, 0.985], li: [0, -0.795, 0.975], ll: [0, -0.905, 0.965], ml: [0, -1.0, 0.925], cf: [0, -1.17, 0.98], cb: [0, -1.36, 0.88], uc: [0, -1.34, 0.44], th: [0, -1.62, 0.24], tb: [0, -2.3, 0.3],
};
// prettier-ignore
const HALF: Record<string, P3> = {
  hT: [0.38, 0.8, 0.78], hS: [0.68, 0.72, 0.42], hB: [0.8, 0.64, -0.1],
  fA: [0.37, 0.64, 0.88], fB: [0.67, 0.56, 0.55], fC: [0.8, 0.5, 0.0],
  bI: [0.15, 0.23, 0.98], bM: [0.38, 0.3, 0.95], bO: [0.63, 0.19, 0.71],
  tm: [0.765, 0.13, 0.36], tk: [0.81, 0.14, -0.04],
  sI: [0.17, 0.09, 0.84], sM: [0.36, 0.15, 0.87], sO: [0.565, 0.07, 0.73],
  e0: onEye(0.165, -0.035), u1: onEye(0.25, 0.03), u2: onEye(0.375, 0.045), u3: onEye(0.485, 0.012), e4: onEye(0.555, -0.045), d3: onEye(0.46, -0.092), d2: onEye(0.35, -0.105), d1: onEye(0.24, -0.082),
  uI: [0.16, -0.17, 0.86], uM: [0.32, -0.225, 0.875], uO: [0.56, -0.17, 0.75],
  nB: [0.105, -0.16, 0.97], nT: [0.125, -0.41, 1.11], wT: [0.215, -0.4, 0.95], wB: [0.205, -0.53, 0.93], nU: [0.095, -0.54, 1.04],
  kF: [0.38, -0.4, 0.88], kB: [0.65, -0.28, 0.74], kZ: [0.815, -0.17, 0.3], kE: [0.83, -0.12, -0.05],
  nl: [0.33, -0.6, 0.885], cH: [0.625, -0.68, 0.57], jw: [0.78, -0.62, 0.0], jA: [0.72, -0.95, 0.12], jM: [0.6, -1.1, 0.48], jF: [0.36, -1.28, 0.78], cC: [0.18, -1.2, 0.95], cD: [0.19, -1.03, 0.905], mo: [0.42, -0.88, 0.81], cS: [0.17, -1.37, 0.83],
  uS: [0.42, -1.27, 0.36], uB: [0.66, -1.02, -0.05], tS: [0.38, -1.6, 0.12], tB: [0.58, -1.5, -0.25], bS: [0.45, -2.3, 0.15], bB: [0.66, -2.3, -0.3],
  p1: [0.075, -0.695, 0.995], p2: [0.205, -0.745, 0.945], co: [0.315, -0.81, 0.86], q1: [0.1, -0.797, 0.972], q2: [0.215, -0.802, 0.925], r1: [0.1, -0.797, 0.965], r2: [0.215, -0.802, 0.918], s1: [0.1, -0.9, 0.955], s2: [0.215, -0.875, 0.912],
};

/** Tom de cada plano: pele, clara (onde a luz bate), quente (sangue), funda (cavidade), barba feita, lábio, cabelo raspado da têmpora. */
export type Tone = 'skin' | 'light' | 'warm' | 'deep' | 'shave' | 'lip' | 'lipLow' | 'hair' | 'neck';
// prettier-ignore
const PLANES: Record<Tone, string> = {
  light: 'fM fA bM bI,fM bI gl,br nB nT tp,uO tm kZ kB,cf cC cS cb',
  skin: 'fT hT fA fM,hT hS fB fA,fA fB bO bM,gl bI sI na,uM uO kB kF,nB uI wT nT,uI uM kF wT,kB kZ jw cH,kZ kE jw,fB tm bO',
  warm: 'tp nT nU tu,nT wT wB nU,kF kB cH nl,e0 d1 uI,d1 d2 uM uI,d2 d3 uO uM,d3 e4 uO',
  deep: 'bI bM sM sI,bM bO sO sM,na sI e0,na e0 nB br,e0 uI nB,sI u1 e0,sI sM u2 u1,sM sO u3 u2,sO e4 u3,bO tm sO,sO tm uO e4,tu nU sn,nU wB sn,wT kF nl wB',
  hair: 'hS hB fC fB,fB fC tk tm,tm tk kE kZ',
  shave: 'sn wB p2 p1,sn p1 ul,wB nl p2,nl co p2,nl mo co,nl cH mo,ll s1 cD ml,s1 s2 cD,s2 co mo,s2 mo cD,ml cD cC cf,cD mo jF cC,mo cH jM jF,cH jw jA jM,cC jF cS',
  lip: 'ul p1 q1 ui,p1 p2 q2 q1,p2 co q2',
  lipLow: 'li r1 s1 ll,r1 r2 s2 s1,r2 co s2',
  neck: 'cb cS uS uc,cS jF uS,jF jM uS,jM jA uB uS,uc uS tS th,uS uB tB tS,th tS bS tb,tS tB bB bS',
};

export interface FaceShape {
  /** Nome → índice; os do lado esquerdo da imagem levam `-` na frente. */
  at: Record<string, number>;
  rest: Float32Array;
  tris: number[];
  /** Um tom por plano e quantos triângulos ele tem: o plano inteiro recebe a mesma luz. */
  tones: Tone[];
  sizes: number[];
}

export function buildFace(): FaceShape {
  const at: Record<string, number> = {};
  const pts: P3[] = [];
  for (const [k, p] of Object.entries(MID)) at[k] = at['-' + k] = pts.push(p) - 1;
  for (const [k, p] of Object.entries(HALF)) {
    at[k] = pts.push(p) - 1;
    at['-' + k] = pts.push([-p[0], p[1], p[2]]) - 1;
  }
  const tris: number[] = [];
  const tones: Tone[] = [];
  const sizes: number[] = [];
  for (const [tone, list] of Object.entries(PLANES) as [Tone, string][])
    for (const plane of list.split(',')) {
      const n = plane.split(' ');
      for (const side of ['', '-']) {
        const id = n.map((k) => at[side + k]!);
        for (let i = 2; i < id.length; i++) {
          // a volta dos pontos é a dos ponteiros do relógio vista de frente: aqui vira a do three.js
          if (side) tris.push(id[0]!, id[i - 1]!, id[i]!);
          else tris.push(id[0]!, id[i]!, id[i - 1]!);
        }
        tones.push(tone);
        sizes.push(id.length - 2);
      }
    }
  return { at, rest: Float32Array.from(pts.flat()), tris, tones, sizes };
}

/** Quanto cada ponto acompanha o maxilar, que gira perto da orelha. */
// prettier-ignore
const JAW: Record<string, number> = { li: 1, ll: 1, ml: 1, cf: 1, cb: 1, r1: 1, r2: 0.92, s1: 1, s2: 0.94, cD: 1, cC: 1, cS: 1, jF: 0.96, jM: 0.8, jA: 0.35, mo: 0.66, co: 0.44, cH: 0.36, nl: 0.1, uc: 0.6, uS: 0.4 };
const HINGE_Y = -0.3;
const HINGE_Z = 0.02;
const JAW_TURN = 0.36;
const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));

/** Põe os pontos no lugar para a boca e a expressão pedidas. `out` recebe x, y, z de cada ponto. */
export function shapeFace(f: FaceShape, m: Mouth, l: Look, out: Float32Array): void {
  out.set(f.rest);
  const { at } = f;
  const move = (k: string, dx: number, dy: number, dz: number): void => {
    const i = at[k]! * 3;
    out[i]! += dx;
    out[i + 1]! += dy;
    out[i + 2]! += dz;
  };
  // ---- maxilar
  const jaw = m.jaw * JAW_TURN;
  const swing = (k: string, w: number): void => {
    const i = at[k]! * 3;
    const y = out[i + 1]! - HINGE_Y;
    const z = out[i + 2]! - HINGE_Z;
    const c = Math.cos(jaw * w);
    const s = Math.sin(jaw * w);
    out[i + 1] = HINGE_Y + y * c - z * s;
    out[i + 2] = HINGE_Z + z * c + y * s;
  };
  for (const k in JAW) {
    swing(k, JAW[k]!);
    if (k in HALF) swing('-' + k, JAW[k]!);
  }
  // ---- lábios: largura, bico, e cada lábio por si
  const wide = m.wide;
  const narrow = 1 + 0.2 * wide - 0.42 * m.round;
  const puff = 0.12 * m.round;
  const lipUp = 0.075 * m.up + 0.03 * m.round * (m.jaw - 0.6) + 0.02 * m.bite;
  const lipLow = -0.085 * m.low + 0.085 * m.bite;
  const thin = 0.03 * m.seal;
  move('ul', 0, lipUp * 0.75 - thin * 0.6, puff - thin * 0.5);
  move('ui', 0, lipUp, puff * 0.9 - thin);
  move('li', 0, lipLow, puff * 0.85 - thin - 0.07 * m.bite);
  move('ll', 0, lipLow * 0.7 + thin * 0.7, puff * 0.8 - 0.05 * m.bite);
  move('ml', 0, -0.01 * m.round, 0.02 * m.round);
  for (const [side, smile] of [
    ['', l.smileR],
    ['-', l.smileL],
  ] as const) {
    const s = side ? -1 : 1;
    const X = (k: string, dy: number, dz: number, extra = 0): void => {
      const x = f.rest[at[side + k]! * 3]!;
      move(side + k, x * (narrow - 1) + s * extra, dy, dz);
    };
    const cy = 0.085 * smile;
    const cx = 0.045 * smile;
    X('p1', lipUp * 0.75 - thin * 0.6, puff - thin * 0.5);
    X('p2', lipUp * 0.7 + cy * 0.45 - thin * 0.4, puff * 0.8 - 0.02 * wide, cx * 0.4);
    X('q1', lipUp, puff * 0.9 - thin);
    X('q2', lipUp * 0.8 + cy * 0.5, puff * 0.7 - thin - 0.02 * wide, cx * 0.5);
    X('r1', lipLow, puff * 0.85 - thin - 0.07 * m.bite);
    X('r2', lipLow * 0.8 + cy * 0.5, puff * 0.65 - thin - 0.05 * m.bite - 0.02 * wide, cx * 0.5);
    X('s1', lipLow * 0.7 + thin * 0.7, puff * 0.8 - 0.05 * m.bite);
    X('s2', lipLow * 0.6 + cy * 0.4 + thin * 0.5, puff * 0.6 - 0.03 * m.bite, cx * 0.4);
    X('co', cy - 0.012 * m.low, puff * 0.35 - 0.045 * wide - 0.03 * smile, cx);
    move(side + 'mo', s * (0.05 * wide - 0.07 * m.round + 0.05 * smile), cy * 0.5, -0.02 * wide + 0.03 * m.round);
    // bochecha: sobe e engorda com o sorriso, afunda com o bico
    const cheek = Math.max(0, smile) + 0.55 * l.squint;
    move(side + 'nl', s * (0.035 * wide + 0.045 * smile - 0.03 * m.round), 0.05 * smile + 0.02 * m.up + 0.045 * l.sneer, 0.02 * smile + 0.01 * wide);
    move(side + 'kF', s * 0.015 * smile, 0.055 * cheek + 0.02 * l.sneer, 0.03 * cheek);
    move(side + 'kB', s * 0.01 * cheek, 0.035 * cheek, 0.02 * cheek);
    move(side + 'uM', 0, 0.05 * cheek, 0.01 * cheek);
    move(side + 'uO', 0, 0.035 * cheek, 0.01 * cheek);
    move(side + 'cH', s * (0.02 * smile - 0.035 * m.round - 0.03 * m.jaw), 0, 0);
    // narina
    move(side + 'wT', s * 0.015 * l.sneer, 0.045 * l.sneer, 0);
    move(side + 'wB', s * (0.02 * l.sneer - 0.012 * m.round), 0.035 * l.sneer, 0);
    // ---- testa e sobrancelha
    const brow = side ? l.browL : l.browR;
    const inner = 0.1 * brow + 0.1 * l.worry - 0.1 * l.frown;
    const mid = 0.12 * brow + 0.02 * l.worry - 0.075 * l.frown;
    const outer = 0.1 * brow - 0.035 * l.worry - 0.02 * l.frown;
    move(side + 'bI', s * (-0.045 * l.frown - 0.01 * l.worry), inner, 0.015 * l.frown);
    move(side + 'bM', s * -0.025 * l.frown, mid, 0.01 * l.frown);
    move(side + 'bO', 0, outer, 0);
    move(side + 'fA', 0, 0.35 * mid, 0.012 * brow);
    move(side + 'sI', s * -0.01 * l.frown, 0.45 * inner, 0);
    move(side + 'sM', 0, 0.45 * mid + 0.03 * (l.lid - 1), 0);
    move(side + 'sO', 0, 0.4 * outer, 0);
    lids(f, l, side, out);
  }
  move('gl', 0, 0.05 * (l.browL + l.browR) + 0.05 * l.worry - 0.055 * l.frown, 0.02 * l.frown);
  move('na', 0, -0.015 * l.frown + 0.01 * l.sneer, 0);
  // lábios colados: os dois de dentro se encontram no meio do caminho, com o maxilar onde estiver
  if (m.seal > 0) {
    const k = clamp(m.seal);
    for (const [a, b] of [
      ['ui', 'li'],
      ['q1', 'r1'],
      ['q2', 'r2'],
      ['-q1', '-r1'],
      ['-q2', '-r2'],
    ] as const) {
      const i = at[a]! * 3;
      const j = at[b]! * 3;
      for (let c = 1; c < 3; c++) {
        const to = out[i + c]! * 0.6 + out[j + c]! * 0.4;
        out[i + c]! += (to - out[i + c]!) * k;
        out[j + c]! += (to - out[j + c]!) * k;
      }
    }
  }
}

/** As pálpebras correm sobre o olho: a de cima desce até a de baixo; o olhar para baixo leva a de cima junto. */
function lids(f: FaceShape, l: Look, side: string, out: Float32Array): void {
  const s = side ? -1 : 1;
  const open = clamp(l.lid + l.gazeY * 0.9, 0, 1.6);
  const pairs = [
    ['u1', 'd1'],
    ['u2', 'd2'],
    ['u3', 'd3'],
  ] as const;
  for (const [u, d] of pairs) {
    const iu = f.at[side + u]! * 3;
    const id = f.at[side + d]! * 3;
    const low = f.rest[id + 1]! + 0.05 * l.squint;
    const top = low + (f.rest[iu + 1]! - f.rest[id + 1]! - 0.03 * l.squint) * open;
    for (const [i, y, lift] of [
      [id, low, 0],
      [iu, top, 0.006],
    ] as const) {
      const p = onEye(Math.abs(out[i]!), y);
      out[i] = s * p[0];
      out[i + 1] = p[1];
      out[i + 2] = p[2] + lift;
    }
  }
}
