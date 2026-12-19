import * as THREE from 'three';
import { modelDetail, PartBuilder } from './kit.ts';
import { box, cyl, egg, limb, more, paint, ring, tube, type V3 } from './soldierPrims.ts';

/**
 * Cabeça dos soldados (14/12): todos são sem rosto, por decisão de arte. Não há olho, nariz, boca nem pele: a cabeça
 * se lê pela silhueta do capacete, da máscara e do que cobre o rosto. Cada soldado da esquadra combina uma máscara
 * (balaclava, respirador, máscara de gás, máscara rígida, lenço, neoprene), um capacete ou cobertura e o que leva nos
 * olhos (óculos de proteção, óculos balísticos, visão noturna baixada), sempre opacos: as lentes ficam na camada de
 * vidro escuro e reflexivo, e por trás delas não há nada desenhado.
 *
 * Origem no quadril do soldado (como o tronco). Centro do crânio ≈ (0,004; 0,43; 0); altura dos olhos ≈ 0,434;
 * queixo ≈ 0,355; frente do rosto ≈ x 0,066.
 */

export type MaskKind = 'balaclava' | 'respirator' | 'gas' | 'plate' | 'shemagh' | 'neoprene';
export type HelmetKind = 'combat' | 'highcut' | 'boonie' | 'hood' | 'fedora';
export type EyeKind = 'goggles' | 'glasses' | 'nvgDown' | 'none';

export interface HeadLook {
  mask: MaskKind;
  /** Cor da máscara (malha, lenço ou borracha). */
  maskColor: string;
  helmet: HelmetKind;
  /** Cor da capa do capacete, do chapéu ou do capuz. */
  helmetColor: string;
  eyes: EyeKind;
  /** Rede de camuflagem com tiras de pano no capacete. */
  scrim?: boolean;
  /** Abafador eletrônico (fone com microfone) por cima das orelhas. */
  earPro?: boolean;
  /** Óculos de proteção erguidos e presos na frente do capacete. */
  gogglesUp?: boolean;
  /** Visão noturna erguida no suporte da frente (capacete de corte alto). */
  nvgUp?: boolean;
}

export interface HeadLayers {
  b: PartBuilder;
  a: PartBuilder;
  g: PartBuilder;
}

// ------------------------------------------------------------------ cores (com a superfície de cada uma)

export const HEAD_COLORS = {
  knitBlack: paint('#222322', 'knit'),
  knitCharcoal: paint('#2e302d', 'knit'),
  knitOlive: paint('#3d4330', 'knit'),
  knitCoyote: paint('#6a5d45', 'knit'),
  rubber: paint('#252625', 'rubber'),
  rubberOd: paint('#39402f', 'rubber'),
  rigidGrey: paint('#4d504b', 'rigid'),
  rigidTan: paint('#76694f', 'rigid'),
  shemagh: paint('#7c7860', 'fabric'),
  shemaghLine: paint('#4b4a3d', 'fabric'),
  neoprene: paint('#1d1e20', 'rubber'),
} as const;
/** Fundo da fenda da máscara: sombra, sem nada dentro. */
const SLOT = paint('#0d0e0f', 'knit');
const STRAP = paint('#272821', 'fabric');
const FRAME = paint('#1f201e', 'rubber');
const FILTER = paint('#4a4e40', 'metal');
const HARDWARE = paint('#3b3f41', 'metal');
const CUP = paint('#2a2c2a', 'rubber');
const SCRIM_A = paint('#55563b', 'fabric');
const SCRIM_B = paint('#6b6447', 'fabric');

const fine = () => modelDetail() !== 'standard';

// ------------------------------------------------------------------ base

/** Crânio, mandíbula e pescoço cobertos (a forma da cabeça por baixo de tudo). */
function skull(b: PartBuilder, color: string): void {
  egg(b, [0.004, 0.43, 0], [0.06, 0.066, 0.055], color, 8);
  egg(b, [0.026, 0.388, 0], [0.044, 0.04, 0.046], color, 6);
  tube(
    b,
    [
      [-0.002, 0.3, 0],
      [0.01, 0.372, 0],
    ],
    [0.04, 0.034],
    color,
    7,
    1,
    { caps: false },
  );
}

/** Pontos de um arco na frente do rosto, de uma têmpora à outra, à altura `y` (para lentes, fendas e tiras). */
function faceArc(y: number, front: number, half = 0.056, n = 5): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < n; i++) {
    const t = -1 + (2 * i) / (n - 1);
    out.push([0.024 + (front - 0.024) * (1 - t * t * 0.62), y, t * half]);
  }
  return out;
}

/** Tira em volta da cabeça por trás (das têmporas, passando pela nuca), à altura `y`. */
function strapBack(b: PartBuilder, y: number, x0: number, color: string, rx = 0.064, rz = 0.06, r = 0.0042): void {
  const pts: V3[] = [];
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI / 2 + (i / 6) * Math.PI;
    pts.push([x0 + Math.cos(a) * rx, y, Math.sin(a) * rz]);
  }
  tube(b, pts, r, color, 3, 5, { ref: [0, 1, 0], ell: [1.6, 0.6], caps: false });
}

// ------------------------------------------------------------------ máscaras

/** Balaclava: malha cobrindo cabeça e pescoço, fenda dos olhos em sombra (sem olhos) e a costura do queixo. */
function balaclava(h: HeadLayers, color: string, open: boolean): void {
  skull(h.b, color);
  // fenda: só aparece sem óculos; é uma faixa funda e escura, sem nada dentro
  if (open) tube(h.b, faceArc(0.434, 0.064, 0.04, 5), 0.0085, SLOT, 4, 4, { ref: [0, 1, 0], ell: [1, 0.5] });
  // malha dobrada sobre a boca (dá volume ao rosto coberto) e costura descendo pelo queixo
  egg(h.b, [0.052, 0.395, 0], [0.02, 0.026, 0.036], color, 6);
  if (fine())
    tube(
      h.b,
      [
        [0.064, 0.41, 0],
        [0.066, 0.384, 0],
        [0.05, 0.36, 0],
      ],
      0.0028,
      SLOT,
      3,
      3,
    );
}

/** Respirador de meia face: concha de borracha, válvula de expiração na frente, dois filtros dos lados e as tiras. */
function respirator(h: HeadLayers, under: string): void {
  skull(h.b, under);
  const R = HEAD_COLORS.rubber;
  egg(h.b, [0.05, 0.392, 0], [0.03, 0.036, 0.044], R, 8);
  // nariz da concha (a máscara sobe até a ponte do nariz)
  if (fine()) egg(h.b, [0.058, 0.414, 0], [0.016, 0.018, 0.02], R, 6);
  cyl(h.b, 0.014, 0.017, 0.016, R, [0.082, 0.384, 0], [0, 0, Math.PI / 2], 8);
  if (fine()) cyl(h.b, 0.011, 0.011, 0.004, HARDWARE, [0.091, 0.384, 0], [0, 0, Math.PI / 2], 8);
  for (const s of [-1, 1]) {
    // filtros redondos, virados para fora e um pouco para a frente
    const at: V3 = [0.054, 0.382, s * 0.04];
    const d: V3 = [0.35, -0.25, s * 0.9];
    const l = Math.hypot(...d);
    limb(h.b, at, [at[0] + (d[0] / l) * 0.028, at[1] + (d[1] / l) * 0.028, at[2] + (d[2] / l) * 0.028], 0.026, 0.026, FILTER);
  }
  strapBack(h.b, 0.395, -0.004, STRAP, 0.06, 0.054);
  if (fine()) strapBack(h.b, 0.432, -0.006, STRAP, 0.063, 0.058);
}

/** Máscara de gás de face inteira: peça de borracha, visores redondos opacos, membrana de voz e o filtro de lado. */
function gasMask(h: HeadLayers, under: string, color: string): void {
  skull(h.b, under);
  egg(h.b, [0.03, 0.418, 0], [0.045, 0.072, 0.058], color, 9);
  // queixo da máscara, mais saliente
  egg(h.b, [0.05, 0.382, 0], [0.026, 0.026, 0.036], color, 6);
  for (const s of [-1, 1]) {
    cyl(h.b, 0.021, 0.022, 0.012, FRAME, [0.066, 0.44, s * 0.025], [0, 0, Math.PI / 2], 9);
    cyl(h.g, 0.0165, 0.0165, 0.012, '#ffffff', [0.069, 0.44, s * 0.025], [0, 0, Math.PI / 2], 9);
  }
  // membrana de voz na frente da boca e o canister do filtro preso do lado esquerdo
  cyl(h.b, 0.015, 0.018, 0.016, HARDWARE, [0.078, 0.386, 0], [0, 0, Math.PI / 2], 8);
  limb(h.b, [0.06, 0.39, -0.038], [0.076, 0.368, -0.088], 0.027, 0.027, FILTER);
  // aranha das tiras: duas em volta da cabeça e uma por cima
  strapBack(h.b, 0.405, -0.004, STRAP, 0.062, 0.057);
  if (fine()) strapBack(h.b, 0.45, -0.008, STRAP, 0.062, 0.056);
}

/** Máscara rígida balística: escudo facetado no rosto, fenda escura dos olhos, respiros e as presilhas do capacete. */
function plateMask(h: HeadLayers, under: string, color: string): void {
  skull(h.b, under);
  const pts: V3[] = [];
  const front = (y: number) => 0.05 + 0.012 * Math.sin(((y - 0.35) / 0.13) * Math.PI);
  for (const y of [0.352, 0.376, 0.405, 0.435, 0.462]) {
    const w = y < 0.37 ? 0.034 : y < 0.39 ? 0.05 : 0.062;
    for (const t of [-1, -0.5, 0, 0.5, 1]) {
      const z = t * w;
      const x = front(y) + 0.024 * (1 - t * t);
      pts.push([x, y, z], [x - 0.016, y, z * 0.94]);
    }
  }
  h.b.convex(pts, color);
  // fenda dos olhos (sombra, sem nada dentro) acompanhando a curva do escudo
  const slit: V3[] = [];
  for (const t of [-1, -0.5, 0, 0.5, 1]) slit.push([front(0.436) + 0.024 * (1 - t * t) + 0.002, 0.436, t * 0.05]);
  tube(h.b, slit, 0.0065, SLOT, 4, 4, { ref: [0, 1, 0], ell: [1, 0.55] });
  // respiros na altura da boca
  for (const s of [-1, 1]) box(h.b, 0.006, 0.004, 0.018, SLOT, [front(0.38) + 0.024 * 0.8 + 0.001, 0.38, s * 0.014], [0, s * 0.3, 0]);
  // presilhas que prendem a máscara aos trilhos do capacete
  for (const s of [-1, 1]) box(h.b, 0.026, 0.012, 0.008, HARDWARE, [0.034, 0.452, s * 0.062], [0, s * 0.35, 0]);
}

/**
 * Lenço (shemagh) enrolado sobre a balaclava: voltas finas e tortas (cada uma inclinada para um lado), a dobra que sobe
 * até debaixo dos olhos, a ponta da frente caindo no colete e a cauda atrás do pescoço.
 */
function shemagh(h: HeadLayers, under: string): void {
  skull(h.b, under);
  const S = HEAD_COLORS.shemagh;
  const L = HEAD_COLORS.shemaghLine;
  // pano liso cobrindo a parte de baixo do rosto até debaixo dos olhos (um volume só: nada que lembre boca)
  egg(h.b, [0.022, 0.39, 0], [0.052, 0.046, 0.056], S, 8);
  // voltas em volta do pescoço, tortas, e a de cima atravessando o rosto de lado
  ring(h.b, [0.004, 0.344, 0], 0.058, 0.062, 0.24, S, -0.08, 12, 0.12);
  ring(h.b, [0.012, 0.366, 0.002], 0.058, 0.062, 0.18, L, 0.1, 12, -0.16);
  // ponta da frente caindo sobre o colete e a cauda atrás do pescoço
  h.b.convex(
    [
      [0.05, 0.36, -0.04],
      [0.06, 0.36, 0.04],
      [0.085, 0.3, 0.012],
      [0.07, 0.31, -0.03],
      [0.04, 0.34, 0],
    ],
    S,
  );
  if (fine())
    h.b.convex(
      [
        [-0.05, 0.37, 0.03],
        [-0.055, 0.37, -0.025],
        [-0.085, 0.29, 0.0],
        [-0.075, 0.3, 0.025],
        [-0.04, 0.34, 0.0],
      ],
      L,
    );
}

/** Neoprene liso cobrindo a cabeça (espião), com o cachecol subindo até o nariz. */
function neoprene(h: HeadLayers, scarf: string): void {
  skull(h.b, HEAD_COLORS.neoprene);
  ring(h.b, [0.008, 0.356, 0], 0.056, 0.06, 0.24, scarf, 0.1, 12, 0.06);
  egg(h.b, [0.036, 0.386, 0], [0.03, 0.026, 0.05], scarf, 7);
}

// ------------------------------------------------------------------ olhos (sempre opacos)

/** Óculos de proteção: lente envolvente escura, armação de borracha e a tira por trás. */
function goggles(h: HeadLayers, strapColor: string): void {
  if (fine()) tube(h.b, faceArc(0.435, 0.07, 0.058, 5), 0.019, FRAME, 4, 4, { ref: [0, 1, 0], ell: [0.95, 0.5] });
  tube(h.g, faceArc(0.435, 0.077, 0.05, 5), 0.0145, '#ffffff', 4, 4, { ref: [0, 1, 0], ell: [0.95, 0.5] });
  // a tira passa por baixo da aba do capacete: no padrão quase não aparece
  if (fine()) strapBack(h.b, 0.44, -0.004, strapColor, 0.066, 0.062, 0.006);
}

/** Óculos balísticos: lente fina envolvente e as hastes até as orelhas. */
function glasses(h: HeadLayers): void {
  tube(h.g, faceArc(0.434, 0.074, 0.054, 5), 0.0105, '#ffffff', 4, 4, { ref: [0, 1, 0], ell: [1, 0.45] });
  for (const s of [-1, 1]) box(h.b, 0.05, 0.005, 0.004, FRAME, [0.005, 0.437, s * 0.058]);
}

/** Visão noturna binocular baixada na frente dos olhos, pendurada no suporte do capacete. */
function nvgDown(h: HeadLayers): void {
  box(h.b, 0.03, 0.034, 0.04, HARDWARE, [0.086, 0.46, 0], [0, 0, -0.3]);
  box(h.b, 0.022, 0.014, 0.05, HARDWARE, [0.096, 0.44, 0]);
  for (const s of [-1, 1]) {
    cyl(h.b, 0.0125, 0.013, 0.052, '#2b2e2f', [0.112, 0.434, s * 0.019], [0, 0, Math.PI / 2], 7);
    cyl(h.g, 0.0105, 0.0105, 0.004, '#ffffff', [0.139, 0.434, s * 0.019], [0, 0, Math.PI / 2], 6);
  }
}

// ------------------------------------------------------------------ capacetes e coberturas

/** Monta um capacete (ou chapéu) construído em torno da origem e o leva para a cabeça. */
function onHead(h: HeadLayers, b: PartBuilder, a: PartBuilder, at: V3, tilt: number, scale: V3): void {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, tilt)), new THREE.Vector3(...scale));
  h.b.merge(b.build(), m);
  h.a.merge(a.build(), m);
}

/**
 * Capacete de combate (corte comum): casco torneado com a aba de borda, capa na cor dada, faixa da nação e o
 * suporte da visão noturna; opções de rede com tiras, óculos erguidos e abafadores.
 */
function combatHelmet(h: HeadLayers, look: HeadLook): void {
  const b = new PartBuilder();
  const a = new PartBuilder();
  const C = paint(look.helmetColor, 'rigid');
  const seg = more(8, 5, 8);
  b.add(
    new THREE.LatheGeometry(
      (
        [
          [0.081, -0.004],
          [0.088, 0.004],
          [0.087, 0.03],
          [0.08, 0.058],
          [0.064, 0.08],
          [0.036, 0.095],
          [0, 0.099],
        ] as [number, number][]
      ).map(([r, y]) => new THREE.Vector2(r, y)),
      seg,
    ),
    C,
  );
  // borda arredondada e a faixa da nação em volta do casco
  if (fine()) b.add(new THREE.TorusGeometry(0.0855, 0.0048, 3, seg), C, { pos: [0, 0.002, 0], rot: [Math.PI / 2, 0, 0] });
  a.add(new THREE.LatheGeometry([new THREE.Vector2(0.0893, 0.014), new THREE.Vector2(0.0888, 0.027)], seg), '#ffffff');
  // suporte da visão noturna na testa
  box(b, 0.012, 0.022, 0.032, HARDWARE, [0.086, 0.04, 0], [0, 0, -0.28]);
  helmetOptions(b, look, seg);
  onHead(h, b, a, [-0.006, 0.43, 0], 0.1, [1.07, 1, 1.02]);
  if (look.earPro) earPro(h);
  else if (fine())
    // jugular até o queixo
    tube(
      h.b,
      [
        [-0.004, 0.43, -0.062],
        [0.026, 0.372, -0.044],
        [0.048, 0.354, 0],
        [0.026, 0.372, 0.044],
        [-0.004, 0.43, 0.062],
      ],
      0.004,
      STRAP,
      3,
      5,
    );
}

/**
 * Óculos erguidos e rede com tiras de pano do capacete de combate, no referencial do capacete (19/12: separado para o
 * capacete do padrão novo, `pilotSoldier.ts`, usar as mesmas peças).
 */
export function helmetOptions(b: PartBuilder, look: HeadLook, seg: number): void {
  if (look.gogglesUp) {
    b.add(new THREE.LatheGeometry([new THREE.Vector2(0.0905, 0.032), new THREE.Vector2(0.0885, 0.046)], seg), STRAP);
    tube(b, faceArcRaised(0.052), 0.016, FRAME, 4, 4, { ref: [0, 1, 0], ell: [0.9, 0.55] });
  }
  if (look.scrim) {
    // rede presa no casco com tiras de pano soltas (dois tons), mais densas atrás
    b.add(new THREE.LatheGeometry([new THREE.Vector2(0.0905, 0.05), new THREE.Vector2(0.084, 0.066)], seg), SCRIM_A);
    // tiras deitadas no casco (seguem a curva), mais densas atrás; nada pode sair da silhueta como orelha
    const tufts: [number, number, string][] = [
      [0.5, 0.062, SCRIM_B],
      [1.3, 0.05, SCRIM_A],
      [2.1, 0.066, SCRIM_B],
      [2.8, 0.048, SCRIM_A],
      [3.4, 0.07, SCRIM_B],
      [4.0, 0.05, SCRIM_A],
      [4.7, 0.066, SCRIM_B],
      [5.5, 0.054, SCRIM_A],
    ];
    for (const [ang, y, col] of fine() ? tufts : tufts.filter((_, i) => i % 2 === 0)) {
      const r = 0.087 - Math.max(0, y - 0.03) * 0.5 + 0.002;
      egg(b, [Math.cos(ang) * r, y, Math.sin(ang) * r], [0.02, 0.0055, 0.014], col, 4, [0, -ang, -0.55]);
    }
  }
}

/** Arco dos óculos erguidos sobre a aba (no referencial do capacete). */
function faceArcRaised(y: number): V3[] {
  return faceArc(y, 0.094, 0.066, 5).map(([x, py, z]) => [x + 0.004, py, z] as V3);
}

/** Abafadores eletrônicos por cima das orelhas, com o microfone na frente da boca. */
export function earPro(h: HeadLayers): void {
  for (const s of [-1, 1]) {
    cyl(h.b, 0.027, 0.027, 0.024, CUP, [0.0, 0.418, s * 0.063], [Math.PI / 2, 0, 0], 7);
    if (fine()) cyl(h.b, 0.017, 0.017, 0.006, HARDWARE, [0.0, 0.418, s * 0.077], [Math.PI / 2, 0, 0], 7);
  }
  if (fine())
    tube(
      h.b,
      [
        [0.008, 0.402, 0.076],
        [0.05, 0.382, 0.066],
        [0.078, 0.382, 0.026],
      ],
      0.0035,
      FRAME,
      3,
      3,
    );
}

/** Capacete de corte alto (forças especiais): orelhas de fora com o fone, trilhos dos lados, contrapeso e suporte. */
function highCut(h: HeadLayers, look: HeadLook): void {
  const b = new PartBuilder();
  const a = new PartBuilder();
  const C = paint(look.helmetColor, 'rigid');
  const seg = more(8, 5, 8);
  const rim = 0.014;
  b.add(
    new THREE.LatheGeometry(
      (
        [
          [0.083, rim],
          [0.088, rim + 0.007],
          [0.085, 0.042],
          [0.066, 0.076],
          [0.034, 0.094],
          [0, 0.098],
        ] as [number, number][]
      ).map(([r, y]) => new THREE.Vector2(r, y)),
      seg,
    ),
    C,
  );
  a.add(new THREE.LatheGeometry([new THREE.Vector2(0.0893, rim + 0.016), new THREE.Vector2(0.0884, rim + 0.028)], seg), '#ffffff');
  // trilhos laterais, contrapeso atrás (bolsa de baterias) e o suporte na frente
  for (const s of [-1, 1]) box(b, 0.074, 0.013, 0.009, HARDWARE, [0, 0.035, s * 0.084]);
  box(b, 0.024, 0.038, 0.054, paint('#5a5240', 'fabric'), [-0.09, 0.042, 0], [0, 0, 0.3]);
  box(b, 0.014, 0.028, 0.032, HARDWARE, [0.087, 0.048, 0], [0, 0, -0.25]);
  if (look.nvgUp) for (const s of [-1, 1]) cyl(b, 0.013, 0.013, 0.046, '#2b2e2f', [0.1, 0.084, s * 0.02], [0, 0, 0.45], 7);
  // velcro em cima (placa mais clara)
  if (fine()) box(b, 0.05, 0.004, 0.06, paint('#575548', 'fabric'), [0.0, 0.098, 0]);
  onHead(h, b, a, [-0.004, 0.428, 0], 0.1, [1.07, 1, 1.02]);
  earPro(h);
}

/** Chapéu de abas (boonie): copa macia, aba caída em volta e a faixa da nação. */
function boonie(h: HeadLayers, look: HeadLook): void {
  const b = new PartBuilder();
  const a = new PartBuilder();
  const C = paint(look.helmetColor, 'fabric');
  const seg = more(8, 5, 8);
  b.add(
    new THREE.LatheGeometry(
      (
        [
          [0.074, 0],
          [0.075, 0.03],
          [0.07, 0.056],
          [0.052, 0.072],
          [0, 0.076],
        ] as [number, number][]
      ).map(([r, y]) => new THREE.Vector2(r, y)),
      seg,
    ),
    C,
  );
  // aba: tronco de cone fino caindo para fora (com espessura: lido de cima e de baixo)
  b.add(new THREE.CylinderGeometry(0.075, 0.122, 0.024, seg, 1, false), C, { pos: [0, -0.004, 0] });
  a.add(new THREE.CylinderGeometry(0.0765, 0.0765, 0.014, seg, 1, true), '#ffffff', { pos: [0, 0.016, 0] });
  onHead(h, b, a, [-0.004, 0.448, 0], 0.06, [1.04, 1, 1]);
}

/** Capuz da jaqueta: cobre a cabeça por trás, emoldura o rosto (a máscara fica à frente) e cai nos ombros. */
function hood(h: HeadLayers, look: HeadLook): void {
  const C = paint(look.helmetColor, 'fabric');
  egg(h.b, [-0.016, 0.436, 0], [0.07, 0.078, 0.07], C, 10);
  // borda do capuz em volta do rosto
  const rim: V3[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * Math.PI;
    rim.push([0.038 + 0.012 * Math.cos(a), 0.428 + Math.cos(a) * 0.072, Math.sin(a) * 0.068]);
  }
  tube(h.b, rim, 0.011, C, 4, 7, { caps: false });
  // caimento atrás do pescoço até as costas
  tube(
    h.b,
    [
      [-0.05, 0.4, 0],
      [-0.075, 0.33, 0],
      [-0.09, 0.28, 0],
    ],
    [0.05, 0.06, 0.07],
    C,
    7,
    2,
    { ref: [0, 0, 1], ell: [1.25, 0.6] },
  );
  // a faixa da nação vai num distintivo na testa do capuz
  box(h.a, 0.004, 0.018, 0.026, '#ffffff', [0.052, 0.484, 0], [0, 0, 0.5]);
}

/** Chapéu de aba do espião: copa com o vinco, aba e a faixa da nação. */
function fedora(h: HeadLayers, look: HeadLook): void {
  // 14/12: no tamanho da cabeça (antes a aba tinha o dobro da largura dos ombros vista de frente); assenta na testa,
  // com a aba um pouco caída na frente, o que esconde ainda mais o rosto coberto
  const C = paint(look.helmetColor, 'fabric');
  const seg = more(12, 2, 4);
  const at: V3 = [0.004, 0.466, 0];
  h.b.add(new THREE.CylinderGeometry(0.098, 0.104, 0.01, seg), C, { pos: at, rot: [0, 0, -0.08], scale: [1.08, 1, 1] });
  h.b.add(
    new THREE.LatheGeometry(
      (
        [
          [0.067, 0],
          [0.066, 0.046],
          [0.056, 0.064],
          [0.034, 0.06],
          [0, 0.063],
        ] as [number, number][]
      ).map(([r, y]) => new THREE.Vector2(r, y)),
      seg,
    ),
    C,
    { pos: [at[0], at[1] + 0.003, 0], rot: [0, 0, -0.05], scale: [1.08, 1, 0.96] },
  );
  h.a.add(new THREE.CylinderGeometry(0.0675, 0.0675, 0.016, seg, 1, true), '#ffffff', { pos: [at[0], at[1] + 0.014, 0], rot: [0, 0, -0.05], scale: [1.08, 1, 0.96] });
}

// ------------------------------------------------------------------ montagem

/** Monta a cabeça inteira (máscara, olhos e cobertura) nas camadas do tronco. */
/**
 * Cabeça inteira: rosto coberto (máscara e o que vai nos olhos, `buildFace`) e a cobertura (capacete, chapéu ou capuz).
 */
export function buildHead(h: HeadLayers, look: HeadLook): void {
  buildFace(h, look);
  buildCover(h, look);
}

/** Só a cobertura: capacete, chapéu ou capuz. */
export function buildCover(h: HeadLayers, look: HeadLook): void {
  switch (look.helmet) {
    case 'combat':
      combatHelmet(h, look);
      break;
    case 'highcut':
      highCut(h, look);
      break;
    case 'boonie':
      boonie(h, look);
      break;
    case 'hood':
      hood(h, look);
      break;
    case 'fedora':
      fedora(h, look);
      break;
  }
}

/** Só o rosto coberto: máscara e o que vai nos olhos (19/12: separado para o soldado-piloto, que tem capacete próprio). */
export function buildFace(h: HeadLayers, look: HeadLook): void {
  const under = look.mask === 'balaclava' ? look.maskColor : look.helmet === 'highcut' || look.mask === 'plate' ? HEAD_COLORS.knitBlack : HEAD_COLORS.knitCharcoal;
  switch (look.mask) {
    case 'balaclava':
      balaclava(h, look.maskColor, look.eyes === 'none');
      break;
    case 'respirator':
      respirator(h, look.maskColor);
      break;
    case 'gas':
      gasMask(h, under, look.maskColor);
      break;
    case 'plate':
      plateMask(h, under, look.maskColor);
      break;
    case 'shemagh':
      shemagh(h, look.maskColor);
      break;
    case 'neoprene':
      neoprene(h, look.maskColor);
      break;
  }
  if (look.mask !== 'gas' && look.mask !== 'plate') {
    if (look.eyes === 'goggles') goggles(h, STRAP);
    else if (look.eyes === 'glasses') glasses(h);
    else if (look.eyes === 'nvgDown') nvgDown(h);
  } else if (look.eyes === 'nvgDown') nvgDown(h);
}
