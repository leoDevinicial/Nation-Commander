import * as THREE from 'three';
import { FABRICS } from '../drape.ts';
import { alongX, bell, Cloth, foreSlack, PAINTED, round, sewn, SWAMP, table, upperSlack, type Slack, type Surf } from './epochCloth.ts';
import { epochLegs, type ArmDress, type EpochSuit } from './epochSoldier.ts';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { egg, paint, tube, type V3 } from './soldierPrims.ts';

/**
 * Tarnhemd do atirador de 1939 (25/12, `docs/INFANTARIA_EPOCA.md`): túnica de vestir pela cabeça, larga e comprida, com
 * capuz e véu, pelas fotos enviadas pelo responsável. Peito aberto em V fechado por cordão, aberturas verticais para
 * alcançar o equipamento, cintura franzida por outro cordão, mangas largas com a faixa do punho. A estampa
 * Sumpfmuster 43 é a protagonista: nada de folhas, franjas, correias ou bolsas por cima.
 *
 * Rosto facetado sem feições dentro do capuz (nem olho, nem boca), com o véu abaixado sob o queixo. A cor da nação vai no
 * lenço da gola, atrás do cordão, e nas braçadeiras. Calça e botas são as da farda de cada país.
 *
 * O pano cai e se move por conta própria (`drape.ts`): cada retalho diz a sua folga em `slack`.
 */

const TAN = '#b08f6a';
const SEAM = '#6a5a40';
const LINING = '#b7ab8d';
const VEIL = '#4b4a35';
const DARK = '#2a261d';
const CORD = paint('#a39c80', 'fabric');
const RIBBON = '#55614f';
const GLOVE = paint('#4a4338', 'leather');

const WAIST = 0.045;
const HEM = -0.205;
// [y, meia espessura x, meia largura z, avanço em x]
const BODY = table([
  [HEM, 0.134, 0.166, 0],
  [-0.1, 0.122, 0.15, 0],
  [-0.02, 0.113, 0.139, 0],
  [0.025, 0.097, 0.123, 0],
  [WAIST, 0.092, 0.118, 0],
  [0.066, 0.099, 0.127, 0.001],
  [0.105, 0.116, 0.147, 0.004],
  [0.17, 0.114, 0.149, 0.006],
  [0.23, 0.112, 0.153, 0.006],
  [0.28, 0.095, 0.148, 0.002],
  [0.315, 0.074, 0.11, 0],
  [0.345, 0.058, 0.066, 0],
]);

const smockOf =
  (phase: number): Surf =>
  (y, a) => {
    const [rx, rz, cx] = BODY(y) as [number, number, number];
    // franzido do cordão, pregas que abrem até a barra e o pano que sobra no peito
    const gather = 0.055 * Math.cos(a * 9 + phase) * (bell(y, WAIST + 0.045, 0.03) + bell(y, WAIST - 0.045, 0.035));
    // pregas desiguais: umas fundas, outras quase nada
    const pleat = 0.075 * Math.cos(a * 6 + phase * 1.3) * (0.62 + 0.38 * Math.sin(a * 2 + phase * 2)) * THREE.MathUtils.smoothstep(-y, 0.02, 0.18);
    const drape = 0.03 * Math.sin(a * 3 + y * 24 + phase) * bell(y, 0.18, 0.07);
    const k = 1 + gather + pleat + drape;
    // barra que não cai toda na mesma altura
    const drop = (0.008 * Math.sin(a * 2 + phase) + 0.005 * Math.cos(a * 5 - phase)) * THREE.MathUtils.smoothstep(-y, 0.06, 0.2);
    return [cx + Math.cos(a) * rx * k, y + drop, Math.sin(a) * rz * k];
  };

/** Presa na cintura pelo cordão: acima, o peito folgado que faz papo e enruga; abaixo, a saia solta sobre as coxas. */
const smockSlack =
  (phase: number): Slack =>
  ([x, y, z]) => {
    const skirt = THREE.MathUtils.smoothstep(-y, -0.034, 0.02);
    return [
      Math.max(0.6 * bell(y, 0.15, 0.06), skirt * (0.2 + 0.7 * THREE.MathUtils.smoothstep(-y, 0, 0.2))),
      0.01 * Math.cos(Math.atan2(z, x) * 6 + phase) * bell(y, 0.1, 0.035),
      skirt,
    ];
  };

/** Meia abertura do V do peito (em ângulo) na altura `y`. */
const OPEN = { bottom: 0.205, top: 0.335, half: 0.42 };
const vee = (y: number): number => OPEN.half * THREE.MathUtils.clamp((y - OPEN.bottom) / (OPEN.top - OPEN.bottom), 0, 1);

function torso(slot: number): ModelLayers {
  const l = layers();
  const b = l.body;
  const S = smockOf(slot * 2.3);
  const cloth = new Cloth(SWAMP - slot * 0.2);
  const slack = smockSlack(slot * 2.3);
  cloth.slack = slack;
  // sombra dentro das pregas e barra suja
  const wear = (y: number, a: number) =>
    0.93 +
    0.1 * THREE.MathUtils.smoothstep(y, 0, 0.28) -
    0.1 * THREE.MathUtils.smoothstep(-y, 0.08, 0.19) +
    0.05 * Math.cos(a * 6 + slot * 3) * THREE.MathUtils.smoothstep(-y, 0, 0.12);
  cloth.sheet(S, [HEM, -0.1, -0.03, 0.022, WAIST, 0.066, 0.105, 0.17, 0.225, 0.265, 0.3, 0.335], round(18), TAN, 0, wear);
  // forro escuro por baixo da barra, para a saia não ficar oca
  const under: Surf = (u, a) => {
    const p = S(HEM, a);
    const k = 1 - 0.75 * u;
    return [p[0] * k, p[1] + 0.05 * u, p[2] * k];
  };
  cloth.camo = PAINTED;
  cloth.sheet((u, a) => under(u, -a), [0, 1], round(18), DARK);
  // aberturas verticais do peito: a fenda escura e a vista clara do avesso, meio virada
  for (const s of [-1, 1]) {
    const flap: Surf = (y, k) => {
      const p = S(y, s * 0.8 + k * 0.1);
      const out = 0.003 + 0.007 * Math.max(0, s * k) * (1 + 0.5 * Math.sin(y * 90));
      return [p[0] * (1 + out * 7), y, p[2] * (1 + out * 7)];
    };
    cloth.sheet(S, [0.092, 0.14, 0.188], [s * 0.8 - 0.05, s * 0.8 + 0.05], DARK, 0.002);
    cloth.sheet(flap, [0.088, 0.125, 0.16, 0.192], s > 0 ? [0.3, 1.1] : [-1.1, -0.3], LINING, 0, (y) => 0.82 + 0.8 * (y - 0.09));
  }
  // casa do cordão na cintura e a barra pespontada
  cloth.sheet(S, [WAIST - 0.004, WAIST + 0.004], round(18), '#8f7c5a', 0.0016);
  cloth.camo = SWAMP - slot * 0.2;
  cloth.sheet(S, [HEM, HEM + 0.02], round(18), TAN, 0.0025, () => 0.74);

  // V do peito: o lenço da nação atrás do cordão e as duas vistas da abertura
  const scarf = new Cloth(PAINTED);
  scarf.slack = slack;
  const gap: Surf = (y, k) => S(y, k * vee(y));
  scarf.sheet(gap, [OPEN.bottom + 0.008, 0.25, 0.29, 0.335], [-1, -0.4, 0.4, 1], '#ffffff', 0.002, (y, k) => 0.72 + 0.28 * Math.abs(k) + 0.6 * (y - 0.25));
  for (const s of [-1, 1]) {
    const edge: Surf = (y, k) => S(y, s * vee(y) + k * 0.13);
    cloth.sheet(edge, [OPEN.bottom - 0.035, OPEN.bottom, 0.25, 0.29, 0.33], s > 0 ? [0, 1] : [-1, 0], TAN, 0.006, () => 0.8);
  }
  const at = (y: number, a: number, off: number): V3 => {
    const p = S(y, a);
    return [p[0] + Math.cos(a) * off, y, p[2] + Math.sin(a) * off];
  };
  const cord = (pts: V3[], r = 0.0032, n = 4) => tube(b, pts, r, CORD, 3, n, { caps: false });
  const holes = [OPEN.bottom + 0.012, 0.242, 0.27, 0.298];
  for (let i = 0; i < holes.length - 1; i++)
    for (const s of [-1, 1]) cord([at(holes[i]!, s * (vee(holes[i]!) + 0.06), 0.008), at(holes[i + 1]!, -s * (vee(holes[i + 1]!) + 0.06), 0.008)], 0.0032, 1);
  // pontas do cordão do capuz, uma com a laçada
  cord([at(0.322, 0.62, 0.008), at(0.27, 0.6, 0.012), at(0.2, 0.52, 0.01), at(0.172, 0.46, 0.012), at(0.182, 0.38, 0.012), at(0.208, 0.46, 0.012)], 0.0034, 7);
  cord([at(0.322, -0.62, 0.008), at(0.26, -0.56, 0.012), at(0.196, -0.5, 0.012)], 0.0034, 3);

  // cordão da cintura: o nó e as duas pontas de cadarço
  egg(b, at(WAIST, 0.05, 0.008), [0.009, 0.01, 0.014], paint(RIBBON, 'fabric'), 5);
  const tie = (a: number, len: number, lean: number) => {
    const s: Surf = (y, k) => {
      const p = S(y, a + (WAIST - y) * lean);
      return [p[0] + 0.007 + 0.003 * Math.sin(y * 80 + a * 9), y, p[2] + k * 0.0065];
    };
    cloth.camo = PAINTED;
    cloth.sheet(s, [WAIST - len, WAIST - len * 0.55, WAIST], [-1, 1], RIBBON, 0, (y) => 0.85 + (y - WAIST + len));
  };
  tie(-0.08, 0.15, -0.6);
  tie(0.16, 0.125, 0.9);
  return { body: sewn(cloth, b, slack), accent: scarf.plain(), glass: l.glass.build() };
}

// ------------------------------------------------------------------ capuz, rosto e véu

// seções de trás para a frente: [x, altura do centro, meia altura, meia largura]
const HOOD = table([
  [-0.118, 0.4, 0.0005, 0.0005],
  [-0.108, 0.404, 0.046, 0.044],
  [-0.076, 0.415, 0.082, 0.072],
  [-0.028, 0.429, 0.1, 0.086],
  [0.025, 0.437, 0.1, 0.086],
  [0.06, 0.436, 0.088, 0.075],
  [0.078, 0.434, 0.077, 0.063],
]);
// base do capuz sobre os ombros
const COLLAR = table([
  [0.288, 0.094, 0.126, -0.006],
  [0.322, 0.084, 0.102, -0.008],
  [0.35, 0.079, 0.086, -0.012],
  [0.385, 0.076, 0.078, -0.018],
]);

/**
 * Rosto facetado, pelo volume da imagem do responsável (25/12): duas faces na testa, a quina do nariz no meio, a barba
 * por fazer em tom mais escuro e o queixo largo. Sem olho, sobrancelha nem boca. Só o atirador e o espião de 1939 têm o rosto à mostra.
 */
const SKIN = '#b28c62';
const STUBBLE = '#7a583d';
// planos largos, de cima para baixo: [altura no meio, altura do lado, x do meio, z e x da quina da frente, z e x da têmpora ou do queixo]
const FACE: [mid: number, side: number, x0: number, z1: number, x1: number, z2: number, x2: number][] = [
  [0.518, 0.512, 0.05, 0.046, 0.03, 0.06, 0.002],
  [0.407, 0.424, 0.066, 0.05, 0.044, 0.065, 0.014],
  [0.385, 0.388, 0.065, 0.047, 0.044, 0.061, 0.016],
  [0.351, 0.355, 0.055, 0.03, 0.043, 0.044, 0.016],
  [0.345, 0.345, 0.02, 0.02, 0.012, 0.032, -0.01],
];
export function face(b: PartBuilder, skin = SKIN, stubble = STUBBLE): void {
  for (const [rows, color] of [
    [FACE.slice(0, 2), skin],
    [FACE.slice(1), stubble],
  ] as const) {
    const v: number[] = [];
    for (let i = 0; i < rows.length - 1; i++) {
      const ring = ([mid, side, x0, z1, x1, z2, x2]: (typeof FACE)[number]): V3[] => [
        [x2, side, -z2],
        [x1, side, -z1],
        [x0, mid, 0],
        [x1, side, z1],
        [x2, side, z2],
      ];
      const [up, lo] = [ring(rows[i]!), ring(rows[i + 1]!)];
      for (let j = 0; j < 4; j++) v.push(...up[j]!, ...up[j + 1]!, ...lo[j + 1]!, ...up[j]!, ...lo[j + 1]!, ...lo[j]!);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    b.add(g, paint(color, 'fabric'));
  }
}

function head(slot: number): ModelLayers {
  const l = layers();
  const ph = slot * 1.9;
  const cloth = new Cloth(SWAMP - 0.1 - slot * 0.2);
  // franzido em volta do rosto pelo cordão, preso; o fundo do capuz pende para trás e a gola torce ao virar a cabeça
  const slack: Slack = ([x, y, z]) => [
    1.1 * THREE.MathUtils.smoothstep(-x, -0.03, 0.09) * THREE.MathUtils.smoothstep(y, 0.34, 0.44) + 0.2 * bell(y, 0.3, 0.02),
    0.007 * Math.cos(Math.atan2(z, x) * 7 + ph) * bell(y, 0.34, 0.03),
    0,
  ];
  cloth.slack = slack;
  const hood: Surf = (x, a) => {
    const [cy, h, w] = HOOD(x) as [number, number, number];
    const up = Math.max(0, Math.sin(a));
    // pregas que saem do cordão da abertura, e o bico do alto puxado para trás
    const k = 1 + 0.035 * Math.cos(a * 8 + ph) * bell(x, 0.05, 0.04) + 0.03 * Math.sin(a * 3 + x * 40 + ph) * bell(x, -0.04, 0.05);
    return [
      x + 0.012 * up * bell(x, 0.078, 0.05) - 0.006 * (1 - up) * bell(x, 0.078, 0.04),
      cy + Math.sin(a) * h * k + 0.018 * up ** 3 * bell(x, -0.03, 0.055),
      Math.cos(a) * w * k,
    ];
  };
  cloth.sheet(hood, [-0.118, -0.108, -0.076, -0.028, 0.025, 0.06, 0.078], round(14), TAN, 0, (x, a) => 0.94 + 0.08 * Math.sin(a) - 0.1 * bell(x, 0.066, 0.012));
  // costura do alto do capuz
  cloth.camo = PAINTED;
  cloth.sheet(hood, [-0.1, -0.076, -0.028, 0.025, 0.06, 0.072], [Math.PI / 2 - 0.035, Math.PI / 2 + 0.035], SEAM, -0.0006, () => 1.1);
  // avesso claro da beirada, que escurece para dentro até encostar no rosto
  const inside: Surf = (u, a) => {
    const p = hood(0.078, a);
    const cy = 0.434;
    const k = 1 - 0.12 * u;
    return [p[0] - 0.075 * u, cy + (p[1] - cy) * k, p[2] * k];
  };
  cloth.sheet(inside, [0, 0.22, 1], round(14), LINING, 0, (u) => 0.86 - 0.66 * Math.sqrt(u));

  cloth.camo = SWAMP - 0.1 - slot * 0.2;
  const collar: Surf = (y, a) => {
    const [rx, rz, cx] = COLLAR(y) as [number, number, number];
    const k = 1 + 0.05 * Math.cos(a * 9 + ph) * bell(y, 0.33, 0.02) - 0.07 * bell(a, 0, 0.5) * bell(y, 0.345, 0.03);
    return [cx + Math.cos(a) * rx * k, y, Math.sin(a) * rz * k];
  };
  cloth.sheet(collar, [0.288, 0.322, 0.35, 0.385], round(12), TAN, 0, (y) => 1 - 2.2 * Math.max(0, y - 0.32));
  // véu abaixado: a tela escura frouxa por baixo do queixo, que balança solta
  const veil: Surf = (y, a) => {
    const p = collar(Math.min(y, 0.36), a);
    const fall = 0.36 - y;
    // junta em dobras no meio, cai em bico na frente e some debaixo da gola dos lados
    const edge = 1 - THREE.MathUtils.smoothstep(Math.abs(a), 0.5, 1);
    const low = THREE.MathUtils.smoothstep(fall, 0, 0.045);
    const out = 0.98 + (0.12 + 0.1 * bell(y, 0.338, 0.014) + 0.045 * (1 + Math.cos(a * 6.5 + ph)) * low) * edge;
    return [p[0] * out + 0.004, 0.36 - fall * (0.3 + 0.7 * edge) - (0.022 * edge + 0.005 * Math.sin(a * 6 + ph)) * low, p[2] * out];
  };
  cloth.camo = PAINTED;
  cloth.slack = ([, y]) => [0.9 * THREE.MathUtils.clamp((0.355 - y) / 0.045, 0, 1), 0, 0];
  cloth.sheet(veil, [0.315, 0.328, 0.342, 0.36], [-1, -0.7, -0.4, -0.13, 0.13, 0.4, 0.7, 1], VEIL, 0, (y, a) => 0.8 + 6 * (y - 0.33) + 0.12 * Math.cos(a * 7 + ph));
  face(l.body);
  // lenço da nação na garganta, por baixo do véu
  const scarf = new Cloth(PAINTED);
  scarf.slack = slack;
  scarf.sheet(collar, [0.289, 0.31, 0.33, 0.35], [-0.5, -0.25, 0, 0.25, 0.5], '#ffffff', 0.004, (y, a) => 0.8 + 0.12 * Math.sin(a * 9 + y * 120));
  return { body: sewn(cloth, l.body), accent: scarf.plain(), glass: l.glass.build() };
}

// ------------------------------------------------------------------ mangas

const EMPTY = () => new THREE.BufferGeometry();

const sleeves: ArmDress = {
  glove: GLOVE,
  upper(L, side) {
    const r = table([
      [-0.05, 0.004],
      [-0.032, 0.043],
      [0, 0.061],
      [L * 0.5, 0.061],
      [L * 0.85, 0.058],
      [L + 0.022, 0.048],
      [L + 0.044, 0.004],
    ]);
    const S = alongX(
      (u) => r(u)[0]!,
      (u, a) => 0.05 * Math.sin(u * 66 + a * 2 + side) * bell(u, L * 0.95, 0.06) + 0.035 * Math.sin(a * 4 + u * 22 + side),
    );
    const c = new Cloth(SWAMP - 0.15 - side * 0.12);
    c.slack = upperSlack(L);
    c.sheet(S, [-0.05, -0.032, 0, L * 0.35, L * 0.7, L * 0.92, L + 0.022, L + 0.044], round(8), TAN, 0, (u) => 1.03 - 0.08 * (u / L));
    const band = new Cloth(PAINTED);
    band.slack = upperSlack(L);
    band.sheet(S, [L * 0.33, L * 0.5, L * 0.67], round(8), '#ffffff', 0.0035, (u) => 0.93 + 0.07 * Math.sin(u * 90));
    // costura do ombro caído
    c.camo = PAINTED;
    c.sheet(S, [L * 0.86, L * 0.86 + 0.006], round(8), SEAM, 0.0016);
    return { body: c.build(), accent: band.plain(), glass: EMPTY() };
  },
  fore(L, side) {
    const r = table([
      [-0.046, 0.004],
      [-0.024, 0.046],
      [0, 0.055],
      [L * 0.45, 0.058],
      [L * 0.76, 0.055],
      [L * 1.02, 0.052],
    ]);
    const S = alongX(
      (u) => r(u)[0]!,
      (u, a) => 0.05 * Math.sin(u * 60 - a * 2 + side) * bell(u, 0.045, 0.03) + 0.045 * Math.sin(a * 4 + side) * bell(u, L * 0.9, 0.07),
    );
    const c = new Cloth(SWAMP - 0.28 - side * 0.12);
    c.slack = foreSlack(L);
    c.sheet(S, [-0.046, -0.024, 0, 0.032, 0.065, L * 0.55, L * 0.78, L * 1.02], round(8), TAN, 0, (u) => 0.99 - 0.1 * (u / L));
    // faixa do punho: retalho de outro corte da estampa, com a costura
    c.camo = SWAMP - 0.02;
    c.sheet(S, [L * 0.79, L * 1.02], round(8), TAN, 0.003, () => 0.92);
    c.camo = PAINTED;
    c.sheet(S, [L * 0.775, L * 0.775 + 0.006], round(8), SEAM, 0.004);
    const inside: Surf = (k, a) => {
      const p = S(L * 1.02, a);
      return [L * 1.02 - 0.012 * k, p[1] * (1 - 0.6 * k), p[2] * (1 - 0.6 * k)];
    };
    c.sheet((k, a) => inside(k, a), [0, 1], round(8), DARK);
    return { body: c.build(), accent: EMPTY(), glass: EMPTY() };
  },
};

/** Calça e bota da farda do país: a túnica cai por cima, empurrada pelas coxas (`drape.ts`). */
const legs: EpochSuit['legs'] = (u, leg) => {
  const l = epochLegs({ ...u, coat: false }, leg);
  // a calça fica apertada debaixo da túnica: a parte coberta da coxa afina para não furar o pano
  const at = l.thigh.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const k = 1 - 0.34 * THREE.MathUtils.smoothstep(at.getY(i), -0.24, -0.1);
    at.setXYZ(i, at.getX(i) * k, Math.min(at.getY(i), 0.02), at.getZ(i) * k);
  }
  return l;
};

export const SMOCK: EpochSuit = { fabric: FABRICS.cotton, torso, head, sleeves, legs };
