import * as THREE from 'three';
import type { BuildingModel } from './buildingModels.ts';
import { coastStill, ring, type CoastSpec } from './epochCoastGun.ts';
import { layers, type ModelLayers } from './kit.ts';
import { ALONG_X, ALONG_Z, bore, box, crate, cyl, lathe, prism } from './vehicleKit.ts';

/**
 * Canhão de Costa de 1939 (26/12, `docs/INFANTARIA_EPOCA.md`): peça de 16 polegadas (406 mm) M1919 em reparo de barbeta, pelas fotos do
 * responsável (Forte Duvall, em Boston, e a peça de museu). O que se reconhece de longe: a laje redonda de concreto sem mureta nem
 * escudo, o anel de aço com nervuras, o reparo baixo de chapas inclinadas e o tubo enorme. Igual para todos os países, sem
 * inscrição nem número.
 *
 * A laje e o anel são a construção; a peça gira, eleva e recua à parte (`render/CoastGuns.ts`).
 */

const CONCRETE = '#a39c8c';
const CONCRETE_LT = '#b1aa99';
const CONCRETE_DK = '#827b6c';
const PIT = '#33342b';
const GRASS = '#565f3a';
const OLIVE = '#5a6045';
const OLIVE_DK = '#454a36';
const OLIVE_LT = '#6a7053';
const STEEL = '#3b3e38';
const RAIL = '#6b6557';

/** Altura da laje, onde anda a guarnição. */
const SLAB = 0.1;
const DECK = 0.44;
const TRUNNION: [number, number, number] = [0.46, 1.06, 0];
const TUBE_END = 2.62;
const CHEEK = 0.4;

export function epochCoastGun16(): BuildingModel {
  const l = layers();
  const g = layers();
  const { body: b, accent: a } = l;
  const T = Math.PI * 2;
  ring(
    g.body,
    [
      [2.0, 0],
      [1.86, 0.05],
    ],
    0,
    T,
    28,
    GRASS,
  );
  // laje em dois anéis, com os trilhos redondos por onde corria o carrinho das granadas
  ring(
    b,
    [
      [1.88, 0],
      [1.86, SLAB],
    ],
    0,
    T,
    28,
    CONCRETE_DK,
  );
  ring(
    b,
    [
      [1.86, SLAB],
      [1.4, SLAB],
    ],
    0,
    T,
    28,
    CONCRETE,
  );
  ring(
    b,
    [
      [1.4, SLAB],
      [1.0, SLAB],
    ],
    0,
    T,
    28,
    CONCRETE_LT,
  );
  for (const r of [1.4, 1.62])
    ring(
      b,
      [
        [r + 0.014, SLAB],
        [r + 0.014, SLAB + 0.014],
        [r - 0.014, SLAB + 0.014],
        [r - 0.014, SLAB],
      ],
      0,
      T,
      36,
      RAIL,
    );
  for (let i = 0; i < 8; i++) {
    const an = ((i + 0.5) / 8) * T;
    b.box(0.34, 0.004, 0.014, CONCRETE_DK, [Math.cos(an) * 1.18, SLAB + 0.002, Math.sin(an) * 1.18], [0, -an, 0]);
  }
  // anel de base: aba aparafusada, parede funda e as nervuras em volta
  ring(
    b,
    [
      [1.06, SLAB],
      [1.05, SLAB + 0.04],
      [0.95, SLAB + 0.04],
      [0.93, 0.29],
      [1.0, 0.29],
      [1.0, 0.32],
      [0.9, 0.32],
    ],
    0,
    T,
    28,
    OLIVE_DK,
  );
  for (let i = 0; i < 28; i++) {
    const an = (i / 28) * T;
    b.box(0.09, 0.16, 0.022, OLIVE, [Math.cos(an) * 0.985, 0.215, Math.sin(an) * 0.985], [0, -an, 0]);
  }
  ring(
    b,
    [
      [0.92, 0.16],
      [0, 0.16],
    ],
    0,
    T,
    20,
    PIT,
  );
  // granadas em pé na laje, na frente, e outras deitadas no berço de madeira
  const shell = (x: number, z: number) => {
    b.cyl(0.075, 0.08, 0.05, STEEL, [x, SLAB + 0.025, z], undefined, 9);
    b.cyl(0.07, 0.07, 0.2, OLIVE_LT, [x, SLAB + 0.15, z], undefined, 9);
    b.cyl(0.042, 0.07, 0.11, OLIVE, [x, SLAB + 0.305, z], undefined, 9);
    b.cyl(0.004, 0.042, 0.1, OLIVE_DK, [x, SLAB + 0.41, z], undefined, 9);
  };
  for (const s of [-1, 1]) {
    shell(1.52, s * 0.62);
    shell(1.4, s * 0.86);
  }
  shell(1.26, 1.1);
  b.box(0.46, 0.05, 0.34, '#75603f', [1.02, SLAB + 0.025, -1.36], [0, 0.9, 0]);
  // cor da nação: a borda da laje
  ring(
    a,
    [
      [1.875, 0.035],
      [1.866, 0.08],
    ],
    0,
    T,
    28,
    '#ffffff',
  );
  return { base: l.build(), detail: null, moving: null, height: 1.5, ground: g.build(), still: coastStill(COAST_1939, 0.2) };
}

/** Parte que gira: o anel de cima, as duas chapas do reparo, os volantes e o estrado de carregar. */
function upper(): ModelLayers {
  const l = layers();
  const b = l.body;
  const T = Math.PI * 2;
  // anel giratório com caixas em volta; no meio fica o poço por onde a culatra desce
  ring(
    b,
    [
      [0.93, 0.325],
      [0.97, 0.34],
      [0.97, DECK],
      [0.62, DECK],
    ],
    0,
    T,
    24,
    OLIVE,
  );
  ring(
    b,
    [
      [0.62, DECK],
      [0.62, 0.3],
    ],
    0,
    T,
    16,
    OLIVE_DK,
  );
  for (let i = 0; i < 16; i++) {
    const an = ((i + 0.5) / 16) * T;
    box(b, 0.02, 0.05, 0.075, STEEL, [Math.cos(an) * 0.968, 0.39, Math.sin(an) * 0.968], [0, -an, 0]);
  }
  for (const s of [-1, 1]) {
    const z = s * CHEEK;
    // chapa lateral: baixa atrás, sobe até o munhão e desce para a frente
    prism(
      b,
      [
        [-0.98, DECK - 0.02],
        [0.9, DECK - 0.02],
        [0.86, 0.6],
        [0.6, 0.93],
        [0.34, 0.93],
        [-0.08, 0.86],
        [-0.3, 0.7],
        [-0.98, 0.58],
      ],
      z - 0.035,
      z + 0.035,
      OLIVE_DK,
    );
    // aba de cima, em três lances, e as nervuras de fora
    for (const [x0, y0, x1, y1] of [
      [-0.98, 0.585, -0.3, 0.705],
      [-0.3, 0.705, -0.08, 0.865],
      [0.6, 0.93, 0.87, 0.6],
    ] as const)
      box(b, Math.hypot(x1 - x0, y1 - y0) + 0.02, 0.022, 0.13, OLIVE_LT, [(x0 + x1) / 2, (y0 + y1) / 2, z + s * 0.02], [0, 0, Math.atan2(y1 - y0, x1 - x0)]);
    for (const [x, h] of [
      [-0.86, 0.15],
      [-0.66, 0.18],
      [-0.46, 0.22],
      [0.42, 0.42],
      [0.62, 0.38],
      [0.76, 0.24],
    ] as const)
      box(b, 0.022, h, 0.07, OLIVE, [x, DECK + h / 2, z + s * 0.062]);
    // chapa grossa do meio, rebitada, com as engrenagens e os volantes
    prism(
      b,
      [
        [-0.3, DECK],
        [0.34, DECK],
        [0.34, 0.82],
        [-0.06, 0.82],
        [-0.3, 0.68],
      ],
      z + s * 0.03 - 0.02,
      z + s * 0.03 + 0.02,
      OLIVE,
    );
    for (let k = 0; k < 6; k++) for (const y of [0.475, 0.655]) cyl(b, 0.011, 0.011, 0.014, OLIVE_LT, [-0.26 + k * 0.115, y, z + s * 0.055], ALONG_Z, 5);
    for (const [x, y, r] of [
      [-0.12, 0.6, 0.095],
      [0.06, 0.735, 0.1],
    ] as const) {
      b.add(new THREE.TorusGeometry(r, 0.012, 4, 12), STEEL, { pos: [x, y, z + s * 0.12] });
      for (let k = 0; k < 3; k++) box(b, r * 1.9, 0.014, 0.012, STEEL, [x, y, z + s * 0.12], [0, 0, k * (Math.PI / 3) + 0.4]);
      cyl(b, 0.02, 0.02, 0.09, STEEL, [x, y, z + s * 0.08], ALONG_Z, 6);
    }
    cyl(b, 0.05, 0.05, 0.05, STEEL, [0.22, 0.6, z + s * 0.07], ALONG_Z, 10);
    // mancal do munhão, com a tampa aparafusada
    crate(b, 0.3, 0.16, 0.12, 0.03, OLIVE, [TRUNNION[0], 0.96, z]);
    cyl(b, 0.155, 0.155, 0.11, OLIVE_LT, [TRUNNION[0], TRUNNION[1], z], ALONG_Z, 14);
    cyl(b, 0.1, 0.1, 0.13, STEEL, [TRUNNION[0], TRUNNION[1], z + s * 0.01], ALONG_Z, 12);
    // asa do estrado, aberta para o lado, com a grade
    box(b, 0.42, 0.018, 0.2, STEEL, [-1.12, 0.415, s * 0.36], [s * 0.16, 0, 0]);
    box(b, 0.5, 0.05, 0.035, OLIVE, [-1.1, 0.43, s * 0.25]);
  }
  // travessas entre as chapas e o estrado de carregar, em balanço atrás do anel
  box(b, 0.09, 0.2, CHEEK * 2, OLIVE_DK, [0.82, 0.52, 0]);
  box(b, 0.06, 0.12, CHEEK * 2, OLIVE_DK, [-0.95, 0.5, 0]);
  box(b, 0.52, 0.03, 0.5, OLIVE_LT, [-1.1, 0.425, 0]);
  for (const z of [-0.09, 0.09]) box(b, 0.5, 0.02, 0.02, STEEL, [-1.08, 0.45, z]);
  for (const s of [-1, 1]) box(b, 0.4, 0.035, 0.035, OLIVE_DK, [-1.08, 0.33, s * 0.2], [0, 0, -0.4]);
  // cor da nação: a borda do anel que gira
  ring(
    l.accent,
    [
      [0.976, 0.405],
      [0.976, 0.44],
      [0.93, 0.446],
    ],
    0,
    T,
    24,
    '#ffffff',
  );
  return l.build();
}

/** Berço (eleva nos munhões): a caixa grande da culatra, os cilindros do recuo por cima e os arcos dentados. */
function cradle(): ModelLayers {
  const l = layers();
  const b = l.body;
  cyl(b, 0.09, 0.09, 0.72, STEEL, [0, 0, 0], ALONG_Z, 10);
  crate(b, 0.98, 0.4, 0.44, 0.07, OLIVE, [-0.42, 0.01, 0]);
  crate(b, 0.24, 0.36, 0.38, 0.05, OLIVE_DK, [0.12, 0, 0]);
  lathe(
    b,
    [
      [0, 0.2],
      [0.16, 0.2],
      [0.24, 0.17],
      [0.24, 0],
    ],
    OLIVE,
    [0.08, 0, 0],
    14,
  );
  for (const x of [-0.8, -0.5, -0.2]) box(b, 0.035, 0.42, 0.465, OLIVE_LT, [x, 0.01, 0]);
  // cilindros do freio e do recuperador
  cyl(b, 0.052, 0.052, 1.0, OLIVE_DK, [-0.52, 0.255, 0.1], ALONG_X, 10);
  cyl(b, 0.052, 0.052, 1.0, OLIVE_DK, [-0.52, 0.255, -0.1], ALONG_X, 10);
  cyl(b, 0.072, 0.072, 0.44, OLIVE_LT, [-0.24, 0.275, 0], ALONG_X, 10);
  for (const x of [-0.86, -0.46, -0.02]) box(b, 0.05, 0.13, 0.36, OLIVE, [x, 0.25, 0]);
  // arcos dentados da elevação, dos dois lados
  for (const s of [-1, 1])
    for (let k = 0; k < 7; k++) {
      const an = Math.PI - 0.52 + k * 0.155;
      box(b, 0.05, 0.095, 0.045, STEEL, [Math.cos(an) * 0.56, Math.sin(an) * 0.56, s * 0.25], [0, 0, an]);
    }
  return l.build();
}

/** Tubo (recua): 50 calibres, em anéis que afinam, com a boca levemente mais grossa e a culatra de parafuso. */
function tube(): ModelLayers {
  const l = layers();
  const b = l.body;
  const X = TUBE_END;
  lathe(
    b,
    [
      [-1.0, 0],
      [-1.0, 0.15],
      [-0.96, 0.165],
      [0.1, 0.165],
      [0.62, 0.17],
      [0.63, 0.157],
      [0.98, 0.15],
      [0.99, 0.14],
      [1.5, 0.12],
      [1.51, 0.113],
      [X - 0.16, 0.083],
      [X - 0.06, 0.092],
      [X, 0.09],
      [X, 0.056],
    ],
    OLIVE,
    [0, 0, 0],
    16,
  );
  bore(b, X, 0.056, 0.26, 12);
  cyl(b, 0.12, 0.125, 0.07, STEEL, [-1.03, 0, 0], ALONG_X, 12);
  cyl(b, 0.04, 0.04, 0.05, '#9a7d45', [-1.08, 0, 0], ALONG_X, 8);
  box(b, 0.05, 0.18, 0.05, STEEL, [-1.03, 0, 0.16]);
  // cor da nação: uma cinta larga e lisa no tubo
  l.accent.add(new THREE.CylinderGeometry(0.126, 0.132, 0.16, 16, 1, true), '#ffffff', { pos: [1.33, 0, 0], rot: [0, 0, -Math.PI / 2] });
  return l.build();
}

export const COAST_1939: CoastSpec = {
  upper,
  cradle,
  tube,
  trunnion: TRUNNION,
  ledge: SLAB,
  muzzle: [TUBE_END + 0.03, 0, 0],
  recoil: 0.3,
  keep: 1.36,
  // dois carregadores atrás do estrado, quem maneja os volantes de um lado e quem observa do outro
  stations: [
    [-1.52, 0.3, 0],
    [-1.5, -0.36, 0.2],
    [0.05, 1.36, -1.55],
    [-0.2, -1.4, 0.1],
  ],
  traverse: 1.1,
  rest: 0.2,
  // tiro bem mais curvo que o de 1914: o tubo sobe com a distância
  lift: (d) => THREE.MathUtils.clamp(0.1 + d * 0.0095, 0.12, 0.48),
};
