import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { combatTyre, BOLT, GREEN, GREEN_DK, GREEN_LT, GUNMETAL } from './epochKit39.ts';
import { paint, type V3 } from './soldierPrims.ts';
import { ALONG_X, ALONG_Z, bore, box, convex, crate, cyl, fine, finishLayers, hatchCrew, lathe, mirrored, VOID, type PilotVehicle } from './vehicleKit.ts';

/**
 * Blindado da Segunda Grande Guerra: carro de combate leve Humber (25/12, `docs/VEICULOS_EPOCA.md`), pelas duas fotos do
 * responsável pelo projeto. O mesmo carro para todos os países; só a cor da nação muda. O círculo, os números e os
 * letreiros da referência não entram.
 *
 * O que faz o Humber ser reconhecido de longe, em ordem:
 * - as quatro rodas grandes, de garras grossas, uma em cada canto, quase da metade da altura do carro;
 * - o casco em cunha: a chapa da frente comprida e deitada, com a caixa do motorista saltando no alto dela;
 * - a torre larga e baixa, de chapas inclinadas, com o cano fino;
 * - a traseira em degraus, com as venezianas do motor, e os para-lamas curtos em ângulo com os caixotes entre eles.
 *
 * Referencial: frente = +x, cima = +y, direita = +z. Proporção do carro real (4,6 × 2,2 × 2,4 m) no tamanho do blindado
 * que ele substitui.
 */

const CANVAS39 = paint('#7a7354', 'fabric');

const WHEEL = { r: 0.268, w: 0.185, z: 0.435, front: 0.63, rear: -0.6 };
/** Teto do casco. */
const DECK = 0.86;
const PIVOT: V3 = [0.03, DECK, 0];
const GUN_AT: V3 = [0.3, 0.135, 0];
const GUN_LEN = 0.66;

/** Chapa com espessura entre os pontos de um contorno em z ≥ 0, repetida nos dois lados. */
function bothSides(b: PartBuilder, pts: V3[], color: string): void {
  for (const s of [1, -1])
    convex(
      b,
      pts.map(([x, y, z]): V3 => [x, y, s * z]),
      color,
    );
}

function buildHull(): ModelLayers {
  const l = layers();
  const b = l.body;
  // fundo: estreito entre as rodas, com a chapa de baixo da proa subindo até o bico
  convex(
    b,
    mirrored([
      [-0.95, 0.3, 0.24],
      [0.86, 0.3, 0.24],
      [1.06, 0.53, 0.3],
      [-1.02, 0.53, 0.3],
    ]),
    GREEN_DK,
  );
  // casco: a chapa da frente comprida e deitada, os lados caindo para dentro e a traseira quebrada
  convex(
    b,
    mirrored([
      [1.07, 0.52, 0.31],
      [-0.98, 0.52, 0.35],
      [0.5, 0.52, 0.37],
      [0.36, DECK, 0.285],
      [-0.46, DECK, 0.285],
      [-0.8, 0.842, 0.278],
      [-1.02, 0.56, 0.31],
    ]),
    GREEN,
  );
  // emenda da chapa da frente: a faixa mais escura do bico
  convex(
    b,
    mirrored([
      [1.085, 0.515, 0.315],
      [1.085, 0.475, 0.29],
      [1.02, 0.56, 0.325],
      [1.02, 0.47, 0.29],
    ]),
    GREEN_DK,
  );
  // caixa do motorista: salta da chapa inclinada, com a viseira e as duas bochechas
  convex(
    b,
    mirrored([
      [0.72, 0.68, 0.17],
      [0.645, 0.875, 0.145],
      [0.3, 0.9, 0.15],
      [0.3, 0.7, 0.19],
    ]),
    GREEN_LT,
  );
  box(b, 0.02, 0.05, 0.15, VOID, [0.683, 0.8, 0], [0, 0, 0.36]);
  box(b, 0.06, 0.018, 0.21, GREEN_DK, [0.668, 0.853, 0], [0, 0, -0.35]);
  for (const s of [1, -1]) box(b, 0.05, 0.035, 0.014, VOID, [0.53, 0.8, s * 0.164], [0, s * 0.05, 0]);
  // visores de lado, na chapa inclinada, e as argolas de reboque
  for (const s of [1, -1]) {
    crate(b, 0.13, 0.07, 0.07, 0.014, GREEN_LT, [0.44, 0.735, s * 0.275]);
    box(b, 0.05, 0.05, 0.05, BOLT, [1.09, 0.44, s * 0.17]);
  }
  // para-lamas da frente: tampo plano, a queda para a frente e a aba de fora
  bothSides(
    b,
    [
      [0.38, 0.575, 0.33],
      [0.38, 0.575, 0.545],
      [0.74, 0.595, 0.33],
      [0.74, 0.595, 0.545],
      [0.38, 0.6, 0.33],
      [0.38, 0.6, 0.545],
      [0.74, 0.62, 0.33],
      [0.74, 0.62, 0.545],
    ],
    GREEN,
  );
  bothSides(
    b,
    [
      [0.74, 0.595, 0.33],
      [0.74, 0.595, 0.545],
      [0.74, 0.62, 0.33],
      [0.74, 0.62, 0.545],
      [0.93, 0.5, 0.32],
      [0.92, 0.5, 0.535],
      [0.945, 0.515, 0.32],
      [0.935, 0.515, 0.535],
    ],
    GREEN,
  );
  bothSides(
    b,
    [
      [0.38, 0.6, 0.53],
      [0.38, 0.6, 0.548],
      [0.74, 0.62, 0.53],
      [0.74, 0.62, 0.548],
      [0.4, 0.53, 0.53],
      [0.4, 0.53, 0.548],
      [0.72, 0.56, 0.53],
      [0.72, 0.56, 0.548],
    ],
    GREEN_DK,
  );
  // para-lamas de trás: o tampo e as duas quedas
  for (const [xa, ya, xb, yb] of [
    [-0.36, 0.59, -0.74, 0.59],
    [-0.74, 0.59, -0.93, 0.49],
  ] as const)
    bothSides(
      b,
      [
        [xa, ya, 0.33],
        [xa, ya, 0.545],
        [xb, yb, 0.33],
        [xb, yb, 0.535],
        [xa, ya + 0.024, 0.33],
        [xa, ya + 0.024, 0.545],
        [xb, yb + 0.022, 0.33],
        [xb, yb + 0.022, 0.535],
      ],
      GREEN,
    );
  bothSides(
    b,
    [
      [-0.36, 0.61, 0.53],
      [-0.36, 0.61, 0.548],
      [-0.74, 0.61, 0.53],
      [-0.74, 0.61, 0.548],
      [-0.4, 0.54, 0.53],
      [-0.4, 0.54, 0.548],
      [-0.72, 0.54, 0.53],
      [-0.72, 0.54, 0.548],
    ],
    GREEN_DK,
  );
  // caixotes entre as rodas: o alto, com a tampa, e o baixo atrás dele
  for (const s of [1, -1]) {
    crate(b, 0.34, 0.33, 0.17, 0.014, GREEN, [0.185, 0.555, s * 0.445]);
    crate(b, 0.36, 0.024, 0.19, 0.008, GREEN_DK, [0.185, 0.728, s * 0.445]);
    crate(b, 0.3, 0.27, 0.16, 0.014, GREEN_LT, [-0.155, 0.525, s * 0.44]);
    crate(b, 0.32, 0.022, 0.18, 0.008, GREEN_DK, [-0.155, 0.668, s * 0.44]);
    for (const x of [0.1, 0.27]) box(b, 0.03, 0.05, 0.012, BOLT, [x, 0.69, s * 0.536]);
    box(b, 0.03, 0.05, 0.012, BOLT, [-0.155, 0.63, s * 0.526]);
    // estribo
    box(b, 0.5, 0.024, 0.09, BOLT, [0.02, 0.36, s * 0.46]);
  }
  // traseira: a tampa do motor saliente e as venezianas em degraus
  crate(b, 0.42, 0.03, 0.55, 0.01, GREEN_LT, [-0.62, 0.852, 0], 0);
  const steps = 6;
  for (let k = 0; k < steps; k++) {
    const t = (k + 0.5) / steps;
    const x = -0.82 - t * 0.21;
    const y = 0.815 - t * 0.27;
    box(b, 0.075, 0.018, 0.5 + t * 0.07, k % 2 ? GREEN : GREEN_LT, [x - 0.012, y, 0], [0, 0, 0.32]);
    box(b, 0.03, 0.026, 0.48 + t * 0.07, VOID, [x + 0.008, y - 0.022, 0]);
  }
  for (const s of [1, -1])
    convex(
      b,
      [
        [-0.76, 0.84, s * 0.262],
        [-0.76, 0.84, s * 0.285],
        [-0.8, 0.84, s * 0.262],
        [-0.8, 0.84, s * 0.285],
        [-1.08, 0.53, s * 0.298],
        [-1.08, 0.53, s * 0.325],
        [-0.98, 0.52, s * 0.298],
        [-0.98, 0.52, s * 0.325],
      ],
      GREEN_DK,
    );
  // para-choque de trás com a caixa de ferramentas, e o escapamento deitado no lado esquerdo
  crate(b, 0.1, 0.13, 0.4, 0.016, GREEN_DK, [-1.045, 0.44, 0]);
  cyl(b, 0.036, 0.036, 0.3, BOLT, [-0.72, 0.665, -0.335], ALONG_X, 8);
  cyl(b, 0.016, 0.016, 0.12, GUNMETAL, [-0.92, 0.655, -0.335], ALONG_X, 6);
  // rolo de lona amarrado no para-lama direito de trás, e o cabo de reboque na frente
  cyl(b, 0.048, 0.048, 0.3, CANVAS39, [-0.55, 0.66, 0.44], ALONG_X, 8);
  for (const x of [-0.63, -0.47]) cyl(b, 0.051, 0.051, 0.018, BOLT, [x, 0.66, 0.44], ALONG_X, 8);
  // faróis nos para-lamas da frente
  for (const s of [1, -1]) {
    cyl(b, 0.045, 0.036, 0.06, GREEN_DK, [0.8, 0.645, s * 0.44], [0, 0, -Math.PI / 2], 9);
    l.glass.cyl(0.036, 0.036, 0.008, '#ffffff', [0.834, 0.645, s * 0.44], [0, 0, -Math.PI / 2], 9);
  }
  // eixos e as molas à vista por baixo
  for (const x of [WHEEL.front, WHEEL.rear]) {
    cyl(b, 0.034, 0.034, 0.72, BOLT, [x, WHEEL.r, 0], ALONG_Z, 7);
    crate(b, 0.13, 0.12, 0.14, 0.03, BOLT, [x, WHEEL.r, 0]);
    for (const s of [1, -1]) box(b, 0.4, 0.028, 0.05, BOLT, [x, 0.335, s * 0.27]);
  }
  if (fine()) for (const s of [1, -1]) for (let k = 0; k < 5; k++) box(b, 0.014, 0.014, 0.012, GREEN_DK, [0.42 - k * 0.19, 0.835, s * 0.294]);
  // cor da nação: a tampa do motor (o que se lê de cima) e a tampa dos caixotes, de lado
  l.accent.box(0.2, 0.008, 0.5, '#ffffff', [-0.62, 0.871, 0]);
  for (const s of [1, -1]) l.accent.box(0.2, 0.085, 0.008, '#ffffff', [0.185, 0.6, s * 0.533]);
  return finishLayers(l.build());
}

// ------------------------------------------------------------------ torre

function buildTurret(): ModelLayers {
  const l = layers();
  const b = l.body;
  cyl(b, 0.29, 0.3, 0.035, GREEN_DK, [0, 0.014, 0], undefined, 14);
  // corpo: larga embaixo, de lados bem inclinados, a frente recuada e a nuca caindo para trás
  convex(
    b,
    mirrored([
      [0.35, 0.03, 0.17],
      [0.12, 0.03, 0.405],
      [-0.36, 0.03, 0.385],
      [-0.55, 0.05, 0.21],
      [0.24, 0.285, 0.13],
      [0.05, 0.295, 0.25],
      [-0.31, 0.295, 0.24],
      [-0.44, 0.28, 0.14],
    ]),
    GREEN,
  );
  // chapa do mantelete e o escudo da arma
  convex(
    b,
    mirrored([
      [0.375, 0.05, 0.135],
      [0.3, 0.25, 0.11],
      [0.22, 0.05, 0.15],
      [0.2, 0.24, 0.12],
    ]),
    GREEN_LT,
  );
  // metralhadora ao lado do canhão e a luneta
  cyl(b, 0.018, 0.018, 0.13, GUNMETAL, [0.38, 0.135, 0.075], ALONG_X, 7);
  cyl(b, 0.009, 0.009, 0.12, GUNMETAL, [0.49, 0.135, 0.075], ALONG_X, 5);
  box(b, 0.02, 0.03, 0.04, VOID, [0.347, 0.15, -0.08], [0, 0, 0.3]);
  // teto: a escotilha dupla aberta com quem comanda, o ventilador e as orelhas de içar
  cyl(b, 0.115, 0.125, 0.026, GREEN_DK, [-0.14, 0.305, 0.07], undefined, 10);
  cyl(b, 0.088, 0.088, 0.012, VOID, [-0.14, 0.317, 0.07], undefined, 9);
  hatchCrew(b, -0.14, 0.262, 0.07);
  crate(b, 0.03, 0.15, 0.2, 0.008, GREEN_LT, [-0.29, 0.365, 0.07]);
  box(b, 0.05, 0.045, 0.07, GREEN_DK, [0.12, 0.31, -0.09]);
  cyl(b, 0.035, 0.042, 0.024, GREEN_DK, [-0.24, 0.304, -0.13], undefined, 8);
  // caixa na nuca e os visores de lado
  crate(b, 0.13, 0.15, 0.32, 0.02, GREEN_DK, [-0.55, 0.13, 0]);
  for (const s of [1, -1]) box(b, 0.09, 0.03, 0.03, VOID, [0.02, 0.17, s * 0.329], [s * 0.53, 0, 0]);
  l.accent.box(0.17, 0.008, 0.17, '#ffffff', [-0.05, 0.299, -0.13]);
  for (const s of [1, -1]) l.accent.box(0.19, 0.1, 0.008, '#ffffff', [-0.2, 0.17, s * 0.324], [s * -0.52, 0.02 * s, 0]);
  return finishLayers(l.build());
}

/** Canhão automático de 15 mm: a luva grossa junto ao mantelete, o tubo fino e o quebra-chamas em funil. */
function buildGun(): ModelLayers {
  const l = layers();
  const b = l.body;
  const L = GUN_LEN;
  lathe(
    b,
    [
      [0, 0],
      [0, 0.045],
      [0.1, 0.04],
      [0.12, 0.03],
      [0.3, 0.027],
      [0.31, 0.019],
      [L - 0.1, 0.0165],
      [L - 0.095, 0.022],
      [L, 0.033],
      [L, 0.02],
    ],
    GUNMETAL,
    [0, 0, 0],
    9,
  );
  bore(b, L, 0.02, 0.06, 8);
  return finishLayers(l.build());
}

export function humber(): PilotVehicle {
  return {
    hull: buildHull(),
    turret: buildTurret(),
    turretPivot: [...PIVOT],
    muzzle: [GUN_AT[0] + GUN_LEN + 0.01, GUN_AT[1], 0],
    guns: [{ layers: buildGun(), pivot: [...GUN_AT], elev: 0, muzzle: [GUN_LEN + 0.01, 0, 0], recoil: 0.07 }],
    turretSlew: 2.4,
    shot: 'autocannon',
    exhaust: [-0.99, 0.655, -0.335],
    gear: {
      motion: {
        treads: null,
        wheels: [1, -1].map((s) => ({
          geo: combatTyre(WHEEL.r, WHEEL.w, s, GREEN_LT, GREEN_DK),
          at: [WHEEL.front, WHEEL.rear].map((x): V3 => [x, WHEEL.r, s * WHEEL.z]),
          r: WHEEL.r,
          kind: 'tire' as const,
        })),
      },
    },
  };
}
