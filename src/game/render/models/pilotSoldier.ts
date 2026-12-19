import * as THREE from 'three';
import type { ArmBones } from '../armRig.ts';
import { buildCover, buildFace, earPro, helmetOptions, type HeadLook } from './headgear.ts';
import { layers, modelDetail, PartBuilder, type ModelLayers } from './kit.ts';
import { band, box, egg, eulerAlongX, finishSoldierPart, paint, plate, tube, type V3 } from './soldierPrims.ts';

/**
 * Padrão novo dos soldados (19/12, pedido do responsável pelo projeto: "low poly facetado, semirrealista, militar").
 * Começou como soldado-piloto (o fuzileiro da ponta da infantaria) e, aprovado, vale para todas as tropas a pé
 * militares: infantaria, antitanque, forças especiais, engenheiros, explorador, sniper e observador e os recrutas.
 * `soldiers.ts` escolhe o colete, a mochila, a cobertura e o equipamento de cada posição e chama estas peças; o espião
 * (sobretudo) e os cidadãos seguem com as peças de lá, só facetadas.
 *
 * O que muda em relação ao soldado anterior (o rig é o mesmo: pivôs, ossos dos braços, comprimentos da perna,
 * pescoço e a arma nas mãos):
 * - facetado: cada peça é sombreada por face (`finishSoldierPart(..., { facet })`), com poucos lados em volta (6), em
 *   vez de tubos lisos de manequim;
 * - volumes de gente: peito e ombros mais largos, braço e coxa mais cheios, mãos e botas no tamanho de um adulto;
 * - equipamento em peças próprias: capacete com trilhos, cobertura e suporte de visão noturna (com rede, óculos
 *   erguidos ou abafadores, conforme a posição); porta-placas (comum, pesado ou de forças especiais) com placas
 *   grossas, faixa lateral, três porta-carregadores com aba, bolsa administrativa, rádio e alça de resgate, ou colete
 *   de peito com o arnês; cinto de guarnição acolchoado com bolsas (coldre nas forças especiais, munição no pesado);
 *   mochila de assalto afunilada com tampa, bolso, tiras e alças; joelheira e cotoveleira de casca rígida; luvas com
 *   dorso e dedos; bota de cano alto com biqueira e sola grossa;
 * - camuflagem estampada na farda, na mochila e na cobertura do capacete (`aCamo`, tons tirados da cor do tecido: a
 *   mesma estampa vira floresta no verde e deserto na areia);
 * - a cor da nação continua só nas faixas: faixa do capacete, bandeira do colete, do braço e da mochila.
 *
 * Referencial: frente = +x, cima = +y, direita = +z. Soldado ≈ 1,07 de altura; tronco com a origem no quadril.
 * Orçamento: ~2,1–2,5 mil triângulos por soldado no detalhe padrão (o anterior tinha o mesmo); ver docs/SOLDADO_PILOTO.md.
 */

export interface PilotUniform {
  cloth: string;
  clothDark: string;
  vest: string;
  pouch: string;
  webbing: string;
  pack: string;
  boot: string;
  sole: string;
  glove: string;
  pad: string;
}

export interface PilotArms {
  gun: ModelLayers;
  upper: [ModelLayers, ModelLayers];
  fore: [ModelLayers, ModelLayers];
  bones: [ArmBones, ArmBones];
}

const HW = paint('#383b3c', 'metal');
const BUCKLE = paint('#26282a', 'rubber');
const STRAP = paint('#2b2b25', 'fabric');
/** Lados em volta dos membros e do tronco: poucos de propósito, para as facetas aparecerem. */
const SIDES = 6;
const fine = () => modelDetail() !== 'standard';

/** Cores que levam a estampa de camuflagem. */
function camoSet(...colors: string[]): Set<string> {
  return new Set(colors.map((c) => '#' + new THREE.Color(c).getHexString()));
}

/**
 * Bolsa ou placa facetada: caixa com a face de fora recuada (tronco de pirâmide, 12 triângulos), as quatro bordas viram
 * chanfros que pegam a luz. `w` é a largura (z), `h` a altura, `d` a espessura (x); `face` diz para onde fica a face de
 * fora: frente (+x), costas (-x) ou um dos lados (+z, -z). `c` é o recuo (fração da menor medida da face).
 */
type Face = 'x' | '-x' | 'z' | '-z';
const FACE_ROT: Record<Face, number> = { x: 0, '-x': Math.PI, z: -Math.PI / 2, '-z': Math.PI / 2 };
function chamfer(b: PartBuilder, w: number, h: number, d: number, color: string, pos: V3, rot?: V3, c = 0.28, face: Face = 'x'): void {
  const hx = d / 2;
  const hy = h / 2;
  const hz = w / 2;
  const k = Math.min(hy, hz, d) * c;
  const pts: V3[] = [];
  for (const sy of [-1, 1])
    for (const sz of [-1, 1]) {
      pts.push([-hx, sy * hy, sz * hz]);
      pts.push([hx, sy * (hy - k), sz * (hz - k)]);
    }
  const g = new PartBuilder().convex(pts, color).build();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0])));
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), FACE_ROT[face]));
  b.merge(g, new THREE.Matrix4().compose(new THREE.Vector3(...pos), q, new THREE.Vector3(1, 1, 1)));
}

/** Casca rígida facetada (joelheira, cotoveleira): meio octaedro alongado, a frente em quina. */
function shell(b: PartBuilder, color: string, at: V3, h: number, w: number, d: number, rot?: V3): void {
  const pts: V3[] = [
    [0, h / 2, 0],
    [0, -h / 2, 0],
    [d, h * 0.28, 0],
    [d, -h * 0.28, 0],
    [d * 0.55, 0, w / 2],
    [d * 0.55, 0, -w / 2],
    [0, h * 0.3, w / 2],
    [0, h * 0.3, -w / 2],
    [0, -h * 0.3, w / 2],
    [0, -h * 0.3, -w / 2],
  ];
  const g = new PartBuilder().convex(pts, color).build();
  b.merge(g, new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))), new THREE.Vector3(1, 1, 1)));
}

// ------------------------------------------------------------------ tronco

/** Recorte da placa: ombros chanfrados para a coronha encostar (z, y). */
const PLATE_CUT: [number, number][] = [
  [-0.106, 0.098],
  [0.106, 0.098],
  [0.108, 0.226],
  [0.07, 0.288],
  [-0.07, 0.288],
  [-0.108, 0.226],
];

/** Colete: porta-placas comum, pesado (metralhador) ou de forças especiais, ou colete de peito sem placas. */
export type VestKind = 'plate' | 'heavy' | 'rig' | 'sf';

export interface TorsoLook {
  vest: VestKind;
  pack: boolean;
  pouch: string;
}

/**
 * Tronco do padrão novo, com a origem no quadril: corpo facetado, cinto de guarnição, o colete do kit, a mochila de
 * assalto (se houver) e o equipamento próprio da tropa por cima (`extras`: rojões, cargas, rádio, capa da arma...).
 */
export function pilotTorso(u: PilotUniform, look: TorsoLook, extras?: (b: PartBuilder, a: PartBuilder) => void): ModelLayers {
  const { vest, pack, pouch } = look;
  const l = layers();
  const b = l.body;
  const a = l.accent;
  // corpo: pelve, cintura, peito largo e ombros (seção achatada de frente, seis lados: facetas largas)
  tube(
    b,
    [
      [0, -0.078, 0],
      [0, 0.02, 0],
      [0.004, 0.12, 0],
      [0.01, 0.232, 0],
      [0, 0.3, 0],
    ],
    [0.1, 0.112, 0.104, 0.13, 0.114],
    u.cloth,
    SIDES,
    4,
    { ref: [1, 0, 0], ell: [0.7, 1] },
  );
  // trapézio largo até os ombros
  tube(
    b,
    [
      [-0.008, 0.276, -0.15],
      [-0.004, 0.314, 0],
      [-0.008, 0.276, 0.15],
    ],
    [0.044, 0.056, 0.044],
    u.cloth,
    SIDES,
    3,
    { ref: [0, 1, 0], ell: [0.75, 1] },
  );
  // gola alta da camisa de combate
  tube(
    b,
    [
      [0, 0.29, 0],
      [0.006, 0.345, 0],
    ],
    [0.066, 0.05],
    u.clothDark,
    SIDES,
    1,
    { caps: false },
  );
  // cinto de guarnição acolchoado: a faixa larga e, nos detalhes altos, o cinto por dentro com a fivela
  band(b, 0.1, 0.05, 0.132, 0.03, u.webbing);
  // ferragens miúdas (fivelas, presilhas, antena, alças de mão): só nos detalhes Alto e Ultra; na câmera do jogo ficam
  // abaixo de um pixel e o detalhe padrão guarda o orçamento para os volumes
  if (fine()) {
    band(b, 0.103, 0.014, 0.135, 0.03, STRAP);
    box(b, 0.01, 0.03, 0.046, BUCKLE, [0.1, 0.03, 0]);
  }
  if (vest === 'heavy') {
    // metralhador: bolsa grande de munição no quadril esquerdo, com a aba
    chamfer(b, 0.074, 0.076, 0.07, pouch, [0.03, 0.006, -0.15], undefined, 0.25, '-z');
    chamfer(b, 0.078, 0.018, 0.074, u.webbing, [0.03, 0.05, -0.151], undefined, 0.3, '-z');
  } else
    for (const dx of [0.034, -0.008]) {
      // esquerda: dois carregadores
      chamfer(b, 0.036, 0.066, 0.026, pouch, [dx, 0.024, -0.142], undefined, 0.28, '-z');
      if (fine()) box(b, 0.04, 0.014, 0.03, u.webbing, [dx, 0.058, -0.143]);
    }
  if (vest === 'sf') {
    // forças especiais: coldre na coxa direita, inclinado, com a empunhadura
    chamfer(b, 0.05, 0.078, 0.026, BUCKLE, [0.004, -0.03, 0.142], [0.15, 0, 0], 0.3, 'z');
    chamfer(b, 0.03, 0.034, 0.02, HW, [-0.008, 0.026, 0.14], [0.35, 0, 0], 0.3, 'z');
  } else chamfer(b, 0.05, 0.05, 0.034, pouch, [-0.03, 0.018, 0.146], undefined, 0.35, 'z');
  // atrás: primeiros socorros
  chamfer(b, 0.1, 0.06, 0.044, pouch, [-0.112, 0.03, 0], undefined, 0.3, '-x');
  if (fine()) box(b, 0.006, 0.012, 0.06, u.webbing, [-0.135, 0.05, 0]);

  if (vest === 'rig') chestRig(b, a, u, pouch);
  else plateCarrier(b, a, u, look);

  if (pack) assaultPack(b, a, u);
  extras?.(b, a);
  const out = l.build();
  finishSoldierPart(out.body, { facet: true, camo: camoSet(u.cloth, u.clothDark, u.pack) });
  return out;
}

/** Porta-placas (comum, pesado ou de forças especiais). */
function plateCarrier(b: PartBuilder, a: PartBuilder, u: PilotUniform, look: TorsoLook): void {
  const { vest, pack, pouch } = look;
  const sf = vest === 'sf';
  const thick = sf ? 0.032 : 0.04;
  const front = 0.07 + thick;
  plate(b, PLATE_CUT, 0.068, front, 0.1, u.vest, -0.06, [0.08, 0.19]);
  plate(b, PLATE_CUT, -0.066, -0.066 - thick, 0.1, u.vest, 0.05, [-0.08, 0.19]);
  // faixa lateral elástica com as placas dos lados e as fivelas
  band(b, 0.096, 0.09, 0.132, 0.132, u.vest);
  for (const s of [-1, 1]) {
    chamfer(b, 0.082, 0.09, 0.026, u.vest, [-0.002, 0.136, s * 0.13], undefined, 0.28, s > 0 ? 'z' : '-z');
    if (fine()) box(b, 0.026, 0.018, 0.008, HW, [0.04, 0.13, s * 0.134]);
  }
  // alças acolchoadas dos ombros, largas e com a beirada (com mochila, as alças dela ficam por cima e cobrem estas)
  if (!pack)
    for (const s of [-1, 1])
      tube(
        b,
        [
          [0.082, 0.266, s * 0.074],
          [0.028, 0.342, s * 0.08],
          [-0.04, 0.342, s * 0.08],
          [-0.08, 0.268, s * 0.074],
        ],
        0.019,
        u.vest,
        4,
        3,
        { ref: [0, 1, 0], ell: [0.5, 1.45] },
      );
  // três porta-carregadores com aba e o puxador, a bolsa administrativa em cima com a bandeira da nação
  for (const dz of sf ? [-0.054, 0, 0.054] : [-0.062, 0, 0.062]) {
    chamfer(b, sf ? 0.048 : 0.054, 0.074, 0.034, pouch, [front + 0.014, 0.142, dz], [0, 0, -0.06], 0.22);
    chamfer(b, sf ? 0.052 : 0.058, 0.022, 0.04, u.webbing, [front + 0.017, 0.176, dz], [0, 0, -0.06], 0.3);
    if (fine()) box(b, 0.008, 0.016, 0.012, HW, [front + 0.036, 0.18, dz]);
  }
  chamfer(b, 0.12, 0.05, 0.026, pouch, [front + 0.006, 0.226, 0], [0, 0, -0.06]);
  box(a, 0.004, 0.024, 0.038, '#ffffff', [front + 0.021, 0.23, -0.032], [0, 0, -0.06]);
  // rádio no lado esquerdo (nas forças especiais, a antena fica sempre: é a marca da equipe)
  chamfer(b, 0.046, 0.074, 0.034, pouch, [-0.01, 0.15, -0.146], undefined, 0.28, '-z');
  box(b, 0.026, 0.04, 0.03, BUCKLE, [-0.01, 0.2, -0.146]);
  if (fine() || sf)
    tube(
      b,
      [
        [-0.016, 0.22, -0.146],
        [-0.03, 0.36, -0.14],
        [-0.046, 0.47, -0.126],
      ],
      0.0032,
      BUCKLE,
      3,
      3,
    );
  if (vest === 'heavy') {
    // pesado: protetor de pescoço em volta da gola e a aba da virilha
    tube(
      b,
      [
        [0.004, 0.326, -0.084],
        [0.064, 0.318, -0.036],
        [0.078, 0.314, 0],
        [0.064, 0.318, 0.036],
        [0.004, 0.326, 0.084],
      ],
      0.022,
      u.vest,
      4,
      4,
      { ref: [0, 1, 0], ell: [1.1, 0.7] },
    );
    chamfer(b, 0.11, 0.1, 0.02, u.vest, [0.1, -0.03, 0], [0, 0, -0.14], 0.28);
  } else if (sf) {
    // forças especiais: bolsa canguru sob os carregadores e uma bolsa extra no lado direito
    chamfer(b, 0.15, 0.04, 0.024, pouch, [front + 0.008, 0.094, 0], [0, 0, -0.06], 0.3);
    chamfer(b, 0.05, 0.06, 0.028, u.pouch, [0.0, 0.14, 0.146], undefined, 0.28, 'z');
  }
  // alça de resgate no alto das costas e, sem mochila, a trama de fixação
  if (fine()) box(b, 0.016, 0.014, 0.07, u.webbing, [-0.11, 0.29, 0]);
  if (!pack && fine()) for (const y of [0.13, 0.17, 0.21]) box(b, 0.006, 0.009, 0.17, u.webbing, [-0.066 - thick - 0.003, y, 0]);
}

/** Colete de peito sem placas: painel com quatro bolsas e o arnês cruzado nas costas. */
function chestRig(b: PartBuilder, a: PartBuilder, u: PilotUniform, pouch: string): void {
  chamfer(b, 0.21, 0.09, 0.03, u.vest, [0.1, 0.17, 0], [0, 0, -0.05], 0.28);
  for (const dz of [-0.076, -0.026, 0.026, 0.076]) {
    chamfer(b, 0.044, 0.068, 0.028, pouch, [0.126, 0.166, dz], [0, 0, -0.05], 0.24);
    if (fine()) box(b, 0.03, 0.012, 0.046, u.webbing, [0.13, 0.194, dz], [0, 0, -0.05]);
  }
  for (const s of [-1, 1])
    tube(
      b,
      [
        [0.098, 0.208, s * 0.088],
        [0.038, 0.338, s * 0.084],
        [-0.056, 0.322, s * 0.072],
        [-0.1, 0.2, -s * 0.03],
        [-0.094, 0.11, -s * 0.088],
      ],
      0.014,
      u.webbing,
      4,
      4,
      { ref: [0, 1, 0], ell: [0.5, 1.35] },
    );
  box(a, 0.004, 0.022, 0.034, '#ffffff', [0.142, 0.2, -0.05], [0, 0, -0.05]);
}

/** Mochila de assalto afunilada com tampa, bolso, garrafas, alças e a etiqueta na cor da nação. */
function assaultPack(b: PartBuilder, a: PartBuilder, u: PilotUniform): void {
  const px = -0.15;
  b.convex(
    [
      [px + 0.04, 0.072, -0.088],
      [px + 0.04, 0.072, 0.088],
      [px - 0.045, 0.08, -0.084],
      [px - 0.045, 0.08, 0.084],
      [px + 0.038, 0.262, -0.078],
      [px + 0.038, 0.262, 0.078],
      [px - 0.032, 0.256, -0.072],
      [px - 0.032, 0.256, 0.072],
      [px - 0.05, 0.17, -0.088],
      [px - 0.05, 0.17, 0.088],
    ],
    u.pack,
  );
  chamfer(b, 0.16, 0.04, 0.084, u.pack, [px - 0.004, 0.266, 0], [0, 0, 0.08], 0.35, '-x');
  chamfer(b, 0.12, 0.09, 0.03, u.pack, [px - 0.062, 0.13, 0], [0, 0, 0.05], 0.3, '-x');
  box(a, 0.005, 0.026, 0.05, '#ffffff', [px - 0.078, 0.152, 0], [0, 0, 0.05]);
  for (const s of [-1, 1]) {
    chamfer(b, 0.05, 0.08, 0.03, u.pack, [px, 0.12, s * 0.1], undefined, 0.35, s > 0 ? 'z' : '-z');
    // tiras de compressão e as fivelas
    if (fine()) {
      box(b, 0.09, 0.009, 0.006, u.webbing, [px - 0.004, 0.2, s * 0.09]);
      box(b, 0.01, 0.016, 0.008, HW, [px - 0.05, 0.2, s * 0.09]);
    }
    // alças passando por cima dos ombros até o peito
    tube(
      b,
      [
        [-0.118, 0.262, s * 0.094],
        [-0.036, 0.346, s * 0.1],
        [0.05, 0.33, s * 0.098],
        [0.118, 0.25, s * 0.092],
      ],
      0.014,
      u.pack,
      4,
      3,
      { ref: [0, 1, 0], ell: [0.5, 1.4] },
    );
  }
  if (fine()) {
    // tira do peito e a alça de mão em cima
    box(b, 0.01, 0.01, 0.17, u.webbing, [0.124, 0.232, 0]);
    tube(
      b,
      [
        [px - 0.01, 0.282, -0.03],
        [px - 0.01, 0.3, 0],
        [px - 0.01, 0.282, 0.03],
      ],
      0.005,
      u.webbing,
      3,
      3,
    );
  }
}

// ------------------------------------------------------------------ braços e luvas

/**
 * Braços do padrão novo (mesmos ossos do `buildArms` de `soldiers.ts`): deltoide, manga cheia, bolso da manga com a
 * bandeira da nação, cotoveleira de casca e luvas com dedos. `pads`: ombreira do colete pesado (metralhador).
 */
export function pilotArms(u: PilotUniform, joints: [V3, V3], hands: { r: V3; l: V3; er: V3; el: V3 }, held: (b: PartBuilder) => void, pads = false): PilotArms {
  const gun = layers();
  const g = gun.body;
  const upper: ModelLayers[] = [];
  const fore: ModelLayers[] = [];
  const bones: ArmBones[] = [];
  const camo = camoSet(u.cloth, u.clothDark);
  for (const [sh, el, hand, s] of [
    [joints[0], hands.er, hands.r, 1],
    [joints[1], hands.el, hands.l, -1],
  ] as [V3, V3, V3, number][]) {
    const lerp = (t: number): V3 => [el[0] + (hand[0] - el[0]) * t, el[1] + (hand[1] - el[1]) * t, el[2] + (hand[2] - el[2]) * t];
    const d: V3 = [hand[0] - el[0], hand[1] - el[1], hand[2] - el[2]];
    const len = Math.hypot(...d);
    const dir: V3 = [d[0] / len, d[1] / len, d[2] / len];
    const rot = eulerAlongX(dir);
    const wrist = lerp(0.8);
    const L1 = Math.hypot(el[0] - sh[0], el[1] - sh[1], el[2] - sh[2]);
    const L2 = len * 0.8;
    bones.push({ shoulder: sh, elbow: el, wrist, upper: L1, fore: L2 });
    // braço: deltoide em capa, a manga cheia afinando no cotovelo, o bolso da manga com a bandeira da nação
    const ua = layers();
    egg(ua.body, [L1 * 0.12, 0.006, s * 0.004], [0.068, 0.05, 0.05], u.cloth, 5);
    if (pads) egg(ua.body, [L1 * 0.1, 0.016, s * 0.012], [0.06, 0.034, 0.056], u.vest, 5);
    tube(
      ua.body,
      [
        [0, 0, 0],
        [L1 * 0.45, 0, 0],
        [L1, 0, 0],
      ],
      [0.046, 0.046, 0.035],
      u.cloth,
      SIDES,
      2,
      { caps: false, ref: [0, 1, 0], ell: [1, 0.92] },
    );
    chamfer(ua.body, 0.05, 0.048, 0.014, u.clothDark, [L1 * 0.34, 0.002, s * 0.046], undefined, 0.3, s > 0 ? 'z' : '-z');
    ua.accent.add(new THREE.BoxGeometry(0.034, 0.03, 0.004), '#ffffff', { pos: [L1 * 0.34, 0.004, s * 0.054] });
    const upperOut = ua.build();
    finishSoldierPart(upperOut.body, { facet: true, camo });
    upper.push(upperOut);
    // antebraço: cotoveleira de casca, a manga e o punho por cima da luva
    const fa = layers();
    egg(fa.body, [0, 0, 0], [0.034, 0.032, 0.034], u.cloth, 5);
    shell(fa.body, u.pad, [-0.008, -0.004, 0], 0.064, 0.056, 0.016, [0, 0, Math.PI]);
    tube(
      fa.body,
      [
        [0, 0, 0],
        [L2 * 0.35, 0, 0],
        [L2, 0, 0],
      ],
      [0.036, 0.038, 0.028],
      u.cloth,
      SIDES,
      2,
      { caps: false, ref: [0, 1, 0], ell: [1, 0.88] },
    );
    if (fine())
      tube(
        fa.body,
        [
          [L2 * 0.86, 0, 0],
          [L2, 0, 0],
        ],
        [0.032, 0.031],
        u.clothDark,
        SIDES,
        1,
        { caps: false },
      );
    const foreOut = fa.build();
    finishSoldierPart(foreOut.body, { facet: true, camo });
    fore.push(foreOut);
    // luva: dorso da mão cobrindo o pulso, os dedos fechados à frente, o polegar e o reforço dos nós
    const w = lerp(0.9);
    const glove = new PartBuilder();
    glove.convex(
      [
        [-0.03, -0.022, -0.026],
        [-0.03, -0.022, 0.026],
        [-0.03, 0.024, -0.024],
        [-0.03, 0.024, 0.024],
        [0.03, -0.018, -0.028],
        [0.03, -0.018, 0.028],
        [0.032, 0.022, -0.026],
        [0.032, 0.022, 0.026],
      ],
      u.glove,
    );
    g.merge(glove.build(), new THREE.Matrix4().compose(new THREE.Vector3(...w), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)));
    egg(g, [hand[0] + dir[0] * 0.02, hand[1] + dir[1] * 0.02 - 0.01, hand[2] + dir[2] * 0.02], [0.022, 0.022, 0.026], u.glove, 5, rot);
    // polegar e reforço dos nós só nos detalhes altos (na câmera do jogo, a luva lê pelo volume)
    if (fine()) {
      egg(g, [hand[0] + 0.01, hand[1] + 0.014, hand[2] - s * 0.02], [0.018, 0.01, 0.011], u.glove, 4, rot);
      egg(g, [lerp(0.95)[0], lerp(0.95)[1] + 0.02, lerp(0.95)[2]], [0.02, 0.007, 0.02], u.pad, 4, rot);
    }
  }
  held(g);
  const out = gun.build();
  finishSoldierPart(out.body, { facet: true });
  return { gun: out, upper: upper as [ModelLayers, ModelLayers], fore: fore as [ModelLayers, ModelLayers], bones: bones as [ArmBones, ArmBones] };
}

// ------------------------------------------------------------------ pernas e botas

export function pilotLegs(
  u: PilotUniform,
  leg: { thigh: number; ankle: number; sole: number; heel: number; toe: number },
): { thigh: THREE.BufferGeometry; shin: THREE.BufferGeometry; foot: THREE.BufferGeometry } {
  const camo = camoSet(u.cloth, u.clothDark);
  const t = new PartBuilder();
  // coxa cheia, afinando no joelho
  tube(
    t,
    [
      [0, 0.02, 0],
      [0.008, -0.12, 0],
      [0.006, -leg.thigh - 0.004, 0],
    ],
    [0.076, 0.066, 0.05],
    u.cloth,
    SIDES,
    3,
    { ref: [1, 0, 0], ell: [1, 0.9] },
  );
  // bolso da coxa com fole, aba e o botão de pressão
  chamfer(t, 0.058, 0.074, 0.016, u.cloth, [0.03, -0.15, 0.058], [0.15, 0, 0], 0.3, 'z');
  chamfer(t, 0.062, 0.02, 0.02, u.clothDark, [0.03, -0.112, 0.06], [0.15, 0, 0], 0.3, 'z');
  const s = new PartBuilder();
  tube(
    s,
    [
      [0.006, 0.012, 0],
      [-0.004, -0.075, 0],
      [0.002, -0.16, 0],
    ],
    [0.05, 0.052, 0.042],
    u.cloth,
    SIDES,
    3,
    { ref: [1, 0, 0], ell: [1, 0.92] },
  );
  // joelheira de casca rígida com a tira atrás
  shell(s, u.pad, [0.034, -0.008, 0], 0.082, 0.074, 0.018);
  box(s, 0.012, 0.012, 0.1, u.webbing, [-0.02, -0.02, 0]);
  // barra da calça presa sobre o cano da bota (dobra mais larga)
  tube(
    s,
    [
      [0.002, -0.15, 0],
      [0.002, -0.176, 0],
    ],
    [0.048, 0.05],
    u.clothDark,
    SIDES,
    1,
    { caps: false },
  );
  // cano alto da bota com o painel do cadarço
  tube(
    s,
    [
      [0.003, -0.172, 0],
      [0, -leg.ankle - 0.008, 0],
    ],
    [0.045, 0.047],
    u.boot,
    SIDES,
    1,
    { caps: false },
  );
  chamfer(s, 0.03, 0.04, 0.012, u.webbing, [0.046, -0.196, 0], [0, 0, -0.05], 0.3);
  const f = new PartBuilder();
  // pé: tornozelo, o peito do pé até a biqueira, a sola grossa com o salto e as garras
  egg(f, [0, -0.004, 0], [0.042, 0.03, 0.044], u.boot, 5);
  f.convex(
    [
      [leg.heel - 0.004, -0.004, -0.036],
      [leg.heel - 0.004, -0.004, 0.036],
      [leg.heel - 0.006, -0.032, -0.038],
      [leg.heel - 0.006, -0.032, 0.038],
      [0.03, 0.002, -0.034],
      [0.03, 0.002, 0.034],
      [leg.toe + 0.002, -0.02, -0.032],
      [leg.toe + 0.002, -0.02, 0.032],
      [leg.toe + 0.006, -0.032, -0.03],
      [leg.toe + 0.006, -0.032, 0.03],
    ],
    u.boot,
  );
  chamfer(f, 0.07, 0.02, leg.toe - leg.heel + 0.016, u.sole, [(leg.toe + leg.heel) / 2 + 0.002, -leg.sole + 0.01, 0], undefined, 0.3);
  chamfer(f, 0.064, 0.012, 0.04, u.sole, [leg.heel + 0.016, -leg.sole + 0.006, 0], undefined, 0.2);
  if (fine()) for (const dx of [0.0, 0.03, 0.06]) box(f, 0.008, 0.004, 0.066, BUCKLE, [leg.heel + 0.04 + dx, -leg.sole + 0.001, 0]);
  return {
    thigh: finishSoldierPart(t.build(), { facet: true, camo }),
    shin: finishSoldierPart(s.build(), { facet: true, camo }),
    foot: finishSoldierPart(f.build(), { facet: true }),
  };
}

// ------------------------------------------------------------------ cabeça e capacete

/**
 * Cabeça do padrão novo: rosto coberto (`buildFace`) e a cobertura. O capacete de combate é o do padrão novo: casco
 * facetado de corte médio, cobertura de pano camuflada, borda de borracha, faixa da nação, trilhos rentes, suporte da
 * visão noturna e contrapeso, com as opções de rede, óculos erguidos e abafadores (`helmetOptions`, `earPro`). As
 * outras coberturas (corte alto, chapéu de abas, capuz, chapéu do espião) usam as peças de `headgear.ts`, facetadas e
 * (menos o chapéu do espião) camufladas. Origem no quadril; a cabeça é deslocada para o pescoço por quem chama.
 */
export function pilotHead(look: HeadLook): ModelLayers {
  const l = layers();
  const h = { b: l.body, a: l.accent, g: l.glass };
  buildFace(h, look);
  const cover = look.helmetColor;
  if (look.helmet === 'combat') {
    const b = new PartBuilder();
    const a = new PartBuilder();
    // casco: perfil torneado com poucos lados (as facetas do casco aparecem): 7 no padrão, 9 nos detalhes altos
    const seg = fine() ? 9 : 7;
    b.add(
      new THREE.LatheGeometry(
        (
          [
            [0.084, -0.006],
            [0.09, 0.006],
            [0.089, 0.032],
            [0.081, 0.06],
            [0.064, 0.083],
            [0.034, 0.098],
            [0, 0.102],
          ] as [number, number][]
        ).map(([r, y]) => new THREE.Vector2(r, y)),
        seg,
      ),
      cover,
    );
    // borda de borracha (detalhes altos) e a faixa da nação
    if (fine()) b.add(new THREE.TorusGeometry(0.0875, 0.005, 3, seg), BUCKLE, { pos: [0, 0.0, 0], rot: [Math.PI / 2, 0, 0] });
    a.add(new THREE.LatheGeometry([new THREE.Vector2(0.0915, 0.016), new THREE.Vector2(0.0905, 0.03)], seg), '#ffffff');
    // trilhos rentes ao casco acima da orelha, o suporte da visão noturna e o contrapeso atrás
    if (fine()) for (const s of [-1, 1]) box(b, 0.058, 0.01, 0.006, HW, [-0.006, 0.038, s * 0.0885], [s * 0.1, 0, 0]);
    chamfer(b, 0.036, 0.026, 0.018, HW, [0.088, 0.046, 0], [0, 0, -0.32], 0.3);
    chamfer(b, 0.05, 0.034, 0.022, cover, [-0.088, 0.04, 0], [0, 0, 0.3], 0.35);
    helmetOptions(b, look, seg);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(-0.006, 0.43, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.1)), new THREE.Vector3(1.07, 1, 1.02));
    l.body.merge(b.build(), m);
    l.accent.merge(a.build(), m);
    if (look.earPro) earPro(h);
    else if (fine())
      // jugular até o queixo
      tube(
        l.body,
        [
          [-0.004, 0.43, -0.064],
          [0.026, 0.372, -0.046],
          [0.048, 0.352, 0],
          [0.026, 0.372, 0.046],
          [-0.004, 0.43, 0.064],
        ],
        0.0042,
        STRAP,
        3,
        5,
      );
  } else buildCover(h, look);
  const out = l.build();
  finishSoldierPart(out.body, { facet: true, camo: look.helmet === 'fedora' ? undefined : camoSet(cover) });
  return out;
}
