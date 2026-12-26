import { AXIS, HINGE, type MachineGunModel } from './epochMachineGun.ts';
import { layers, modelDetail, type ModelLayers } from './kit.ts';
import { box, cyl, finishSoldierPart, limb, paint, type V3 } from './soldierPrims.ts';

/**
 * Browning M2 calibre .50 de cano pesado (26/12, escolha do responsável; `docs/INFANTARIA_EPOCA.md`): a metralhadora de 1939 da
 * Equipe e do Ninho. Refrigerada a ar: cano comprido e liso à mostra, luva curta perfurada, caixa da culatra alta e reta com a
 * tampa, manivela na direita, dois punhos de madeira em pé e tripé baixo de três pernas, com a barra que liga as de trás. A
 * fita é de elos de metal e entra pela esquerda, de uma caixa de aço. Sem inscrições.
 *
 * Medidas da arma real (1,65 m no total, cano de 1,14 m) a 1 m ≈ 0,61; o tripé é mais alto que o de verdade, para o atirador
 * sentado alcançar os punhos na mesma pose da Vickers. As peças seguem os pivôs de `epochMachineGun.ts`.
 */
const STEEL = paint('#4b4e4c', 'gunmetal');
const DARK = paint('#33363a', 'gunmetal');
const BLACK = paint('#1f2122', 'rubber');
const WORN = paint('#6b6d69', 'gunmetal');
const GREEN = paint('#5d6243', 'gunmetal');
const GREEN_DARK = paint('#474b34', 'gunmetal');
const WOOD = paint('#7b5535', 'polymer');
const CAN = paint('#5f6345', 'gunmetal');
const CAN_DARK = paint('#454933', 'gunmetal');
const LINK = paint('#55585a', 'gunmetal');
const BRASS = paint('#c39c55', 'metal');
const COPPER = paint('#9a6c48', 'metal');
const X: V3 = [0, 0, Math.PI / 2];

const done = (l: ReturnType<typeof layers>): ModelLayers => {
  const out = l.build();
  finishSoldierPart(out.body, { facet: true });
  return out;
};

/** Punhos (x) e boca do cano: 1,65 m de ponta a ponta. */
const GRIP_X = -0.345;
const MUZZLE_X = 0.665;
/** Pernas: a da frente curta e as duas de trás abertas. */
const FEET: [number, number][] = [
  [-0.33, 0.27],
  [-0.33, -0.27],
  [0.27, 0],
];

export function browningM2(): MachineGunModel {
  const fine = modelDetail() !== 'standard';
  const seg = fine ? 12 : 9;
  const y = AXIS;
  const L = layers();
  const b = L.body;
  // caixa da culatra: alta e reta, com a tampa mais estreita, a dobradiça na frente e o fecho atrás
  box(b, 0.36, 0.088, 0.05, STEEL, [-0.105, y - 0.002, 0]);
  box(b, 0.36, 0.014, 0.058, DARK, [-0.105, y - 0.043, 0]);
  box(b, 0.215, 0.018, 0.044, DARK, [-0.055, y + 0.05, 0]);
  box(b, 0.19, 0.008, 0.028, STEEL, [-0.06, y + 0.062, 0]);
  cyl(b, 0.009, 0.009, 0.056, WORN, [0.056, y + 0.048, 0], [Math.PI / 2, 0, 0], 6);
  box(b, 0.026, 0.012, 0.03, WORN, [-0.166, y + 0.056, 0]);
  // rebites das chapas laterais
  if (fine) for (const s of [-1, 1]) for (const x of [-0.26, -0.2, -0.05, 0.05]) box(b, 0.008, 0.008, 0.004, WORN, [x, y - 0.03, s * 0.0265]);
  // alça de mira deitada, com as orelhas
  box(b, 0.05, 0.01, 0.034, DARK, [-0.215, y + 0.048, 0]);
  for (const s of [-1, 1]) box(b, 0.03, 0.03, 0.005, DARK, [-0.215, y + 0.058, s * 0.017]);
  // janela da fita dos dois lados, com a bandeja do lado esquerdo
  for (const s of [-1, 1]) box(b, 0.062, 0.03, 0.006, BLACK, [0.012, y + 0.024, s * 0.0255]);
  box(b, 0.066, 0.007, 0.034, STEEL, [0.012, y + 0.006, -0.04]);
  // manivela da direita, na calha
  box(b, 0.15, 0.012, 0.006, BLACK, [-0.12, y + 0.008, 0.027]);
  cyl(b, 0.008, 0.008, 0.05, STEEL, [-0.06, y + 0.008, 0.05], [Math.PI / 2, 0, 0], 6);
  cyl(b, 0.0115, 0.0115, 0.026, DARK, [-0.06, y + 0.008, 0.07], [Math.PI / 2, 0, 0], 7);
  // placa traseira: amortecedor, travessas e os dois punhos de madeira em pé, com o gatilho em borboleta no meio
  box(b, 0.016, 0.092, 0.056, DARK, [-0.292, y - 0.002, 0]);
  cyl(b, 0.017, 0.017, 0.05, STEEL, [-0.312, y - 0.004, 0], X, 8);
  for (const s of [-1, 1]) {
    for (const dy of [0.04, -0.04]) limb(b, [-0.292, y + dy * 0.92, s * 0.014], [GRIP_X, y + dy, s * 0.036], 0.0075, 0.0075, STEEL);
    cyl(b, 0.0115, 0.0145, 0.036, WOOD, [GRIP_X, y + 0.018, s * 0.036], [0, 0, 0], 7);
    cyl(b, 0.0145, 0.0115, 0.036, WOOD, [GRIP_X, y - 0.018, s * 0.036], [0, 0, 0], 7);
    box(b, 0.006, 0.02, 0.016, WORN, [-0.336, y + 0.012, s * 0.012]);
  }
  // luva perfurada: anel, tubo com os furos e o anel da frente, com a massa de mira
  cyl(b, 0.036, 0.036, 0.022, STEEL, [0.085, y, 0], X, seg);
  cyl(b, 0.031, 0.031, 0.13, STEEL, [0.155, y, 0], X, seg);
  for (let i = 0; i < 4; i++)
    for (let k = 0; k < 6; k++) {
      const a = (k / 6 + (i % 2) / 12) * Math.PI * 2;
      cyl(b, 0.0088, 0.0088, 0.006, BLACK, [0.112 + i * 0.029, y + Math.sin(a) * 0.0295, Math.cos(a) * 0.0295], [Math.PI / 2 - a, 0, 0], 6);
    }
  cyl(b, 0.035, 0.035, 0.016, DARK, [0.224, y, 0], X, seg);
  box(b, 0.012, 0.03, 0.007, DARK, [0.224, y + 0.045, 0]);
  // cano pesado: grosso junto à luva, afinando pouco até a boca
  cyl(b, 0.0165, 0.0215, 0.435, STEEL, [0.448, y, 0], [0, 0, -Math.PI / 2], seg);
  cyl(b, 0.0205, 0.0205, 0.022, DARK, [MUZZLE_X - 0.012, y, 0], X, seg);
  cyl(b, 0.0105, 0.0105, 0.003, BLACK, [MUZZLE_X, y, 0], X, 7);
  // alça de carregar o cano, de madeira, inclinada para a direita
  for (const x of [0.27, 0.35]) limb(b, [x, y + 0.014, 0.004], [x, y + 0.06, 0.02], 0.0055, 0.0055, DARK);
  cyl(b, 0.0125, 0.0125, 0.074, WOOD, [0.31, y + 0.062, 0.021], X, 7);
  // munhão no tripé e, atrás, o parafuso de elevação que desce até a barra
  box(b, 0.085, 0.022, 0.066, GREEN, [0.012, y - 0.05, 0]);
  for (const s of [-1, 1]) cyl(b, 0.013, 0.013, 0.008, WORN, [0.02, y - 0.034, s * 0.034], [Math.PI / 2, 0, 0], 7);
  limb(b, [-0.19, y - 0.045, 0], [-0.176, -0.2, 0], 0.009, 0.009, WORN);
  cyl(b, 0.026, 0.026, 0.012, GREEN_DARK, [-0.183, -0.105, 0], [0, 0, 0], 9);
  cyl(b, 0.017, 0.017, 0.036, GREEN, [-0.179, -0.16, 0], [0, 0, 0], 8);
  const gun = done(L);

  // cabeça do tripé: pino, corpo cônico e as orelhas das pernas
  const P = layers();
  const p = P.body;
  cyl(p, 0.02, 0.02, 0.05, WORN, [0.004, -0.035, 0], [0, 0, 0], 8);
  cyl(p, 0.034, 0.028, 0.03, GREEN, [0.004, -0.066, 0], [0, 0, 0], 9);
  cyl(p, 0.028, 0.046, 0.09, GREEN, [0.004, -0.122, 0], [0, 0, 0], 8);
  cyl(p, 0.048, 0.04, 0.034, GREEN_DARK, [0.004, -HINGE + 0.004, 0], [0, 0, 0], 8);
  for (const s of [-1, 1]) box(p, 0.044, 0.044, 0.02, GREEN, [-0.016, -HINGE + 0.006, s * 0.046]);
  box(p, 0.03, 0.044, 0.036, GREEN, [0.046, -HINGE + 0.006, 0]);
  limb(p, [0.03, -0.1, 0.036], [0.066, -0.115, 0.05], 0.006, 0.006, WORN);
  const post = done(P);

  // perna tubular em duas seções, com o aperto no meio e a sapata em pá
  const G = layers();
  const len = 0.34;
  limb(G.body, [0, 0, 0], [len * 0.55, 0, 0], 0.02, 0.02, GREEN);
  cyl(G.body, 0.024, 0.024, 0.024, GREEN_DARK, [len * 0.55, 0, 0], X, 7);
  limb(G.body, [len * 0.55, 0, 0], [len - 0.012, 0, 0], 0.0155, 0.0155, GREEN);
  cyl(G.body, 0.017, 0.03, 0.02, GREEN_DARK, [len - 0.006, 0, 0], X, 6);
  const leg = done(G);

  // barra graduada entre as pernas de trás (1 de largura em z; a `mgRig.ts` a estica)
  const T = layers();
  box(T.body, 0.02, 0.016, 1, GREEN_DARK, [0, 0, 0]);
  const bar = done(T);

  // caixa de munição de aço, com a tampa aberta, os frisos e a faixa lisa na cor da nação
  const C = layers();
  const c = C.body;
  box(c, 0.17, 0.115, 0.09, CAN, [0, 0.0575, 0]);
  box(c, 0.15, 0.006, 0.07, BLACK, [0, 0.116, 0]);
  for (const yy of [0.012, 0.1]) box(c, 0.176, 0.012, 0.096, CAN_DARK, [0, yy, 0]);
  box(c, 0.176, 0.008, 0.094, CAN, [0, 0.1, -0.082], [-0.75, 0, 0]);
  box(c, 0.008, 0.04, 0.03, CAN_DARK, [0.09, 0.085, 0]);
  box(C.accent, 0.08, 0.034, 0.0945, '#ffffff', [0, 0.055, 0]);
  const ammo = done(C);

  // elo de metal com o cartucho .50: bem mais grosso que o da Vickers
  const K = layers();
  for (const x of [-0.022, 0.006]) cyl(K.body, 0.0095, 0.0095, 0.009, LINK, [x, 0, 0], X, 6);
  cyl(K.body, 0.0074, 0.0074, 0.052, BRASS, [-0.012, 0, 0], X, 6);
  cyl(K.body, 0.0012, 0.0056, 0.03, COPPER, [0.029, 0, 0], [0, 0, -Math.PI / 2], 6);
  const link = done(K);

  return {
    gun,
    post,
    leg,
    box: ammo,
    link,
    grips: [GRIP_X, y, 0],
    muzzle: [MUZZLE_X + 0.004, y, 0],
    feed: [0.012, y + 0.014, -0.05],
    tripod: { feet: FEET, legLen: len, bar },
    side: -1,
    air: true,
    kick: 1.7,
  };
}
