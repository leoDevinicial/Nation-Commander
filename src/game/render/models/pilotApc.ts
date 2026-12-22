import { layers, type ModelLayers } from './kit.ts';
import type { V3 } from './soldierPrims.ts';
import {
  ALONG_X,
  ALONG_Z,
  antenna,
  ARMOR,
  ARMOR_DK,
  AMBER,
  bore,
  box,
  CANVAS,
  convex,
  crate,
  cyl,
  finishLayers,
  fine,
  GUN,
  hatchCrew,
  headlight,
  JERRY,
  jerrycan,
  lathe,
  mirrored,
  RUBBER,
  smokeBank,
  STEEL,
  VOID,
  WOOD,
  type PilotVehicle,
} from './vehicleKit.ts';

/**
 * Blindado 8×8 no padrão novo dos veículos (19/12; `vehicleKit.ts`). Desenho próprio: casco alto de chapas planas com o
 * fundo em V (contra minas), a cunha longa na frente com a prancha de proteção, laterais inclinadas com as placas de
 * blindagem extra aparafusadas, para-lamas sobre os pares de rodas, rampa traseira com a porta, e oito pneus com garras.
 * Torre pequena de chapas inclinadas com o canhão automático, a metralhadora coaxial, mira, fumígenos, cesto traseiro e o
 * comandante na escotilha (sem rosto). Pontos de montagem do modelo anterior: pivô da torre, canhão, rodas.
 */

const AXLES = [0.9, 0.36, -0.36, -0.9];
const WHEEL: { y: number; z: number; r: number; w: number } = { y: 0.27, z: 0.53, r: 0.27, w: 0.2 };

function buildHull(): ModelLayers {
  const hull = layers();
  const b = hull.body;
  // fundo em V entre as rodas e o nariz em cunha
  convex(
    b,
    mirrored([
      [-1.2, 0.24, 0.06],
      [0.98, 0.24, 0.06],
      [-1.24, 0.5, 0.4],
      [1.04, 0.42, 0.4],
      [1.3, 0.58, 0.4],
      [-1.26, 0.58, 0.42],
    ]),
    ARMOR_DK,
  );
  // casco de cima, mais largo, por cima das rodas: laterais inclinadas, teto e a cunha longa da frente
  convex(
    b,
    mirrored([
      [-1.28, 0.56, 0.66],
      [1.3, 0.56, 0.66],
      [1.4, 0.6, 0.6],
      [1.42, 0.68, 0.52],
      [-1.28, 0.97, 0.6],
      [0.95, 0.97, 0.6],
      [-1.25, 1.06, 0.5],
      [0.84, 1.06, 0.5],
    ]),
    ARMOR,
  );
  // prancha de proteção deitada na cunha (com as dobradiças) e a grade do motor à direita do teto
  const glacis = Math.atan2(1.06 - 0.68, 0.84 - 1.42);
  // ponto a `t` da cunha (0 = borda de baixo, 1 = teto), `lift` para fora da chapa
  const gl = (t: number, lift: number): [number, number] => [1.42 + (0.84 - 1.42) * t + Math.sin(glacis) * lift, 0.68 + (1.06 - 0.68) * t - Math.cos(glacis) * lift];
  {
    const [x, y] = gl(0.42, 0.025);
    box(b, 0.42, 0.028, 0.96, ARMOR_DK, [x + 0.01, y, 0], [0, 0, glacis]);
    for (const z of [-0.3, 0.3]) box(b, 0.05, 0.03, 0.08, STEEL, [x + 0.19, y - 0.11, z], [0, 0, glacis]);
  }
  box(b, 0.36, 0.01, 0.34, VOID, [0.42, 1.062, -0.27]);
  for (let i = 0; i < 6; i++) box(b, 0.034, 0.014, 0.34, ARMOR_DK, [0.27 + i * 0.06, 1.068, -0.27]);
  // placas de blindagem extra aparafusadas nas laterais (a face sobe de z 0,66 a 0,6) e a faixa da nação na quarta
  const slope = Math.atan2(0.06, 0.41);
  for (const s of [-1, 1]) {
    [-0.98, -0.58, -0.18, 0.22, 0.62].forEach((x, k) => {
      const w = k === 4 ? 0.32 : 0.37;
      box(b, w, 0.3, 0.04, k % 2 ? ARMOR_DK : ARMOR, [x + (k === 4 ? -0.02 : 0), 0.79, s * 0.652], [-s * slope, 0, 0]);
      if (fine()) for (const dx of [-w / 2 + 0.04, w / 2 - 0.04]) for (const dy of [-0.1, 0.1]) box(b, 0.022, 0.022, 0.02, STEEL, [x + dx, 0.79 + dy, s * (0.676 - dy * Math.sin(slope))]);
    });
    hull.accent.box(0.3, 0.08, 0.012, '#ffffff', [0.22, 0.86, s * 0.668], [-s * slope, 0, 0]);
    // para-lamas sobre cada par de rodas (a aba dobrada) e o degrau entre eles
    for (const x of [0.63, -0.63]) {
      box(b, 0.8, 0.04, 0.12, ARMOR_DK, [x, 0.585, s * 0.68]);
      box(b, 0.8, 0.07, 0.02, ARMOR_DK, [x, 0.55, s * 0.735]);
      for (const dx of [-0.42, 0.42]) box(b, 0.012, 0.12, 0.1, RUBBER, [x + dx, 0.5, s * 0.66]);
    }
    box(b, 0.16, 0.03, 0.1, STEEL, [0.0, 0.42, s * 0.62]);
    box(b, 0.012, 0.16, 0.012, STEEL, [0.0, 0.5, s * 0.67]);
    // galões na traseira do flanco e o cabo de reboque ao longo do para-lama
    for (const dz of [0, 0.085]) jerrycan(b, [-1.17 + dz, 0.66, s * 0.705], Math.PI / 2);
    cyl(b, 0.014, 0.014, 0.9, STEEL, [0.0, 0.62, s * 0.7], ALONG_X, 5);
  }
  // frente: faróis em grupo com grade, ganchos, lanternas âmbar e a escotilha do motorista (à esquerda) com periscópios
  for (const s of [-1, 1]) {
    headlight(b, hull.glass, 1.36, 0.66, s * 0.47);
    box(b, 0.07, 0.06, 0.1, STEEL, [1.31, 0.46, s * 0.3]);
    box(b, 0.02, 0.03, 0.06, AMBER, [1.4, 0.7, s * 0.6]);
  }
  cyl(b, 0.12, 0.125, 0.04, ARMOR_DK, [0.72, 1.08, 0.3], undefined, 9);
  for (const dz of [-0.07, 0, 0.07]) {
    box(b, 0.05, 0.04, 0.05, ARMOR_DK, [0.86, 1.08, 0.3 + dz]);
    hull.glass.box(0.01, 0.025, 0.04, '#ffffff', [0.886, 1.084, 0.3 + dz]);
  }
  // teto: escotilhas da tropa, trilhos, a caixa de carga com a lona e a antena
  for (const z of [0.2, -0.2]) crate(b, 0.36, 0.035, 0.28, 0.012, ARMOR_DK, [-0.66, 1.075, z]);
  for (const z of [0.47, -0.47]) box(b, 1.5, 0.03, 0.03, STEEL, [-0.4, 1.085, z]);
  crate(b, 0.5, 0.1, 0.18, 0.015, ARMOR_DK, [-0.98, 1.11, 0.36]);
  cyl(b, 0.06, 0.06, 0.48, CANVAS, [-0.98, 1.11, -0.36], ALONG_X, 8);
  antenna(b, -1.14, 1.08, -0.18, 0.5);
  // traseira: rampa com a porta, dobradiças, lanternas, degrau e o gancho
  box(b, 0.05, 0.42, 0.7, ARMOR_DK, [-1.29, 0.79, 0]);
  crate(b, 0.04, 0.32, 0.24, 0.01, ARMOR, [-1.32, 0.82, 0.14]);
  box(b, 0.02, 0.04, 0.06, STEEL, [-1.345, 0.82, 0.04]);
  for (const y of [0.62, 0.96]) box(b, 0.06, 0.04, 0.54, STEEL, [-1.31, y, 0]);
  for (const s of [-1, 1]) {
    box(b, 0.03, 0.06, 0.1, '#8a3f30', [-1.3, 0.66, s * 0.52]);
    box(b, 0.02, 0.03, 0.05, AMBER, [-1.3, 0.73, s * 0.52]);
  }
  box(b, 0.12, 0.03, 0.4, STEEL, [-1.34, 0.5, 0]);
  box(b, 0.1, 0.06, 0.12, STEEL, [-1.3, 0.42, 0]);
  if (fine()) {
    // alças de subir na cunha e olhais de içar
    for (const s of [-1, 1]) box(b, 0.012, 0.012, 0.12, STEEL, [1.0, 0.98, s * 0.42]);
    for (const [x, z] of [
      [0.9, 0.48],
      [-1.18, 0.48],
      [0.9, -0.48],
      [-1.18, -0.48],
    ] as const)
      box(b, 0.04, 0.03, 0.012, STEEL, [x, 1.075, z]);
  }
  hull.accent.box(0.012, 0.05, 0.44, '#ffffff', [-1.318, 1.0, 0]);
  return finishLayers(hull.build());
}

function buildTurret(): ModelLayers {
  const turret = layers();
  const t = turret.body;
  cyl(t, 0.46, 0.5, 0.06, ARMOR_DK, [0, 0.03, 0], undefined, 12);
  // corpo de chapas inclinadas, frente em cunha
  convex(
    t,
    mirrored([
      [-0.5, 0.04, 0.46],
      [0.4, 0.04, 0.46],
      [0.56, 0.14, 0.36],
      [0.4, 0.34, 0.3],
      [-0.46, 0.34, 0.36],
      [-0.52, 0.2, 0.44],
    ]),
    ARMOR,
  );
  // mantelete
  convex(
    t,
    mirrored([
      [0.42, 0.06, 0.15],
      [0.42, 0.3, 0.15],
      [0.62, 0.09, 0.12],
      [0.62, 0.27, 0.12],
    ]),
    ARMOR_DK,
  );
  // mira do atirador (à direita) e o periscópio do comandante
  crate(t, 0.2, 0.15, 0.16, 0.02, ARMOR_DK, [0.12, 0.41, -0.22]);
  turret.glass.box(0.012, 0.07, 0.11, '#ffffff', [0.222, 0.42, -0.22]);
  box(t, 0.07, 0.012, 0.15, ARMOR_DK, [0.2, 0.49, -0.22], [0, 0, -0.2]);
  // escotilha aberta com o comandante
  cyl(t, 0.14, 0.15, 0.05, ARMOR_DK, [-0.16, 0.36, 0.17], undefined, 9);
  box(t, 0.26, 0.03, 0.26, ARMOR_DK, [-0.31, 0.5, 0.17], [0, 0, 1.2]);
  hatchCrew(t, -0.16, 0.34, 0.17);
  // fumígenos nas quinas da frente
  for (const s of [-1, 1]) smokeBank(t, 0.34, 0.26, s * 0.36, s, 3, 0.6);
  // cesto traseiro com a carga e a antena
  box(t, 0.2, 0.014, 0.78, STEEL, [-0.6, 0.12, 0]);
  for (const z of [-0.38, 0, 0.38]) box(t, 0.014, 0.16, 0.014, STEEL, [-0.7, 0.2, z]);
  box(t, 0.014, 0.014, 0.78, STEEL, [-0.7, 0.28, 0]);
  crate(t, 0.16, 0.1, 0.3, 0.012, JERRY, [-0.6, 0.18, -0.2]);
  cyl(t, 0.055, 0.055, 0.32, CANVAS, [-0.6, 0.18, 0.18], ALONG_Z, 8);
  antenna(t, -0.42, 0.34, -0.3, 0.42);
  // cor da nação nas laterais e no teto, atravessada
  const tSlope = Math.atan2(0.16, 0.3);
  for (const s of [-1, 1]) turret.accent.box(0.42, 0.07, 0.012, '#ffffff', [-0.05, 0.2, s * 0.414], [-s * tSlope, 0, 0]);
  turret.accent.box(0.06, 0.008, 0.5, '#ffffff', [-0.38, 0.342, 0]);
  return finishLayers(turret.build());
}

/** Canhão automático de 30 mm (recua no tiro): caixa da culatra, cano com a luva e o freio de boca, e a coaxial. */
function buildGun(): ModelLayers {
  const gun = layers();
  const g = gun.body;
  crate(g, 0.24, 0.12, 0.14, 0.015, ARMOR_DK, [0.05, 0, 0]);
  lathe(
    g,
    [
      [0.17, 0],
      [0.17, 0.05],
      [0.36, 0.05],
      [0.38, 0.036],
      [0.86, 0.032],
      [0.88, 0.044],
      [1.0, 0.044],
      [1.0, 0.02],
    ],
    GUN,
    [0, 0, 0],
    10,
  );
  for (const x of [0.91, 0.96]) for (const s of [-1, 1]) box(g, 0.02, 0.03, 0.01, VOID, [x, 0, s * 0.044]);
  bore(g, 1.0, 0.02, 0.06, 10);
  cyl(g, 0.013, 0.013, 0.36, GUN, [0.3, -0.05, 0.1], ALONG_X, 6);
  if (fine()) box(g, 0.08, 0.02, 0.02, WOOD, [0.05, -0.075, 0.1]);
  return finishLayers(gun.build());
}

export function pilotApc(): PilotVehicle {
  const at: V3[] = [];
  for (const x of AXLES) for (const s of [1, -1]) at.push([x, WHEEL.y, s * WHEEL.z]);
  return {
    hull: buildHull(),
    turret: buildTurret(),
    turretPivot: [0.05, 1.06, 0],
    muzzle: [1.6, 0.19, 0],
    guns: [{ layers: buildGun(), pivot: [0.6, 0.19, 0], elev: 0.04, muzzle: [1.0, 0, 0], recoil: 0.12 }],
    turretSlew: 3.2,
    shot: 'autocannon',
    gear: { tires: [{ at, r: WHEEL.r, w: WHEEL.w }] },
  };
}
