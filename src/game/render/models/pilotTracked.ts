import * as THREE from 'three';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import type { V3 } from './soldierPrims.ts';
import {
  ALONG_X,
  ALONG_Z,
  antenna,
  ARMOR,
  ARMOR_DK,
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
  prism,
  smokeBank,
  SPARE,
  STEEL,
  trackSpec,
  VOID,
  WOOD,
  wrapTrack,
  type PilotVehicle,
  seg,
  type TrackSpec,
} from './vehicleKit.ts';

/**
 * Veículos de lagartas das eras 1–3 no padrão novo (19/12; `vehicleKit.ts`): a Artilharia autopropulsada e a Antiaérea
 * Móvel. Os dois dividem o casco de lagartas (motor na frente, à direita; motorista à esquerda; para-lamas largos com as
 * caixas e galões; rodagem cheia com roletes de retorno) e cada um tem a torre própria. Desenho próprio; pontos de
 * montagem do modelo anterior (pivô da torre, canos, elevação e recuo).
 */

// ------------------------------------------------------------------ casco comum

function trackedHull(T: TrackSpec, opts: { rearDoor: boolean; extra?: (b: PartBuilder) => void }): ModelLayers {
  const hull = layers();
  const b = hull.body;
  const L = T.length / 2;
  const inner = T.z - T.width / 2 - 0.01;
  const outer = T.z + T.width / 2 + 0.06;
  // casco de baixo (entre as esteiras) e a superestrutura, com o glacis inclinado e a traseira chanfrada
  convex(
    b,
    mirrored([
      [-L + 0.02, 0.16, inner],
      [L - 0.22, 0.16, inner],
      [L + 0.1, 0.42, inner],
      [L + 0.1, 0.48, inner],
      [-L - 0.04, 0.48, inner],
      [-L - 0.04, 0.3, inner],
    ]),
    ARMOR,
  );
  prism(
    b,
    [
      [L + 0.12, 0.46],
      [L - 0.22, 0.68],
      [-L, 0.68],
      [-L - 0.06, 0.6],
      [-L - 0.06, 0.46],
    ],
    -0.48,
    0.48,
    ARMOR,
  );
  // chanfros das quinas de cima (as laterais fecham um pouco no convés)
  for (const s of [-1, 1]) box(b, 2 * L - 0.1, 0.05, 0.05, ARMOR_DK, [-0.06, 0.655, s * 0.47], [s * 0.6, 0, 0]);
  for (const s of [-1, 1]) {
    // para-lama largo por cima da esteira, com a aba dobrada e as pontas inclinadas
    box(b, 2 * L - 0.1, 0.03, outer - inner, ARMOR_DK, [-0.03, 0.495, (s * (inner + outer)) / 2]);
    box(b, 2 * L - 0.1, 0.07, 0.02, ARMOR_DK, [-0.03, 0.465, s * outer]);
    box(b, 0.16, 0.025, T.width + 0.08, ARMOR_DK, [L + 0.03, 0.45, s * T.z], [0, 0, -0.55]);
    box(b, 0.12, 0.025, T.width + 0.08, ARMOR_DK, [-L - 0.06, 0.45, s * T.z], [0, 0, 0.6]);
    wrapTrack(b, T, s * T.z);
    // caixas de ferramentas e munição sobre o para-lama, galões atrás e o cabo de reboque
    for (const x of [-L + 0.34, -L + 0.72]) crate(b, 0.34, 0.13, 0.2, 0.014, x < -L + 0.5 ? JERRY : ARMOR_DK, [x, 0.575, s * (T.z + 0.03)]);
    for (const dx of [0, 0.085]) jerrycan(b, [-L + 0.06 + dx, 0.585, s * (T.z + 0.04)]);
    cyl(b, 0.014, 0.014, L * 1.0, STEEL, [0.28, 0.53, s * (outer - 0.04)], ALONG_X, 5);
    // faróis com grade nas pontas dos para-lamas e ganchos de reboque
    headlight(b, hull.glass, L - 0.06, 0.56, s * (T.z + 0.02));
    box(b, 0.08, 0.06, 0.1, STEEL, [L + 0.1, 0.36, s * 0.26]);
    box(b, 0.06, 0.05, 0.05, STEEL, [-L - 0.06, 0.34, s * 0.3]);
    hull.glass.box(0.012, 0.03, 0.05, '#ffffff', [-L - 0.065, 0.6, s * 0.38]);
  }
  // glacis: sapatas de reserva e o motorista (à esquerda) com os periscópios; grade do motor à direita
  {
    const ang = Math.atan2(0.68 - 0.46, L - 0.22 - (L + 0.12));
    for (let k = 0; k < 3; k++) {
      const t = 0.25 + k * 0.22;
      const x = L + 0.12 + (L - 0.22 - (L + 0.12)) * t + 0.01;
      const y = 0.46 + 0.22 * t + 0.02;
      box(b, 0.075, 0.022, 0.24, SPARE, [x, y, -0.2], [0, 0, ang]);
    }
  }
  cyl(b, 0.11, 0.115, 0.035, ARMOR_DK, [L - 0.32, 0.69, 0.24], undefined, 9);
  for (const dz of [-0.06, 0.06]) {
    box(b, 0.045, 0.04, 0.05, ARMOR_DK, [L - 0.18, 0.69, 0.24 + dz]);
    hull.glass.box(0.01, 0.024, 0.04, '#ffffff', [L - 0.156, 0.694, 0.24 + dz]);
  }
  box(b, 0.36, 0.01, 0.3, VOID, [L - 0.48, 0.682, -0.24]);
  for (let k = 0; k < 6; k++) box(b, 0.032, 0.014, 0.3, ARMOR_DK, [L - 0.63 + k * 0.06, 0.69, -0.24]);
  // traseira: porta (munição ou tripulação), dobradiças e o cabo em laço
  if (opts.rearDoor) {
    crate(b, 0.04, 0.24, 0.36, 0.01, ARMOR_DK, [-L - 0.08, 0.56, 0]);
    for (const y of [0.48, 0.64]) box(b, 0.05, 0.03, 0.06, STEEL, [-L - 0.1, y, 0.2]);
    box(b, 0.02, 0.025, 0.06, STEEL, [-L - 0.105, 0.56, -0.12]);
  }
  for (const dz of [-0.035, 0.035]) cyl(b, 0.012, 0.012, 0.5, STEEL, [-L - 0.075, 0.42 + dz, 0], ALONG_Z, 5);
  if (fine()) for (const s of [-1, 1]) box(b, 0.1, 0.012, 0.012, STEEL, [L - 0.05, 0.69, s * 0.42]);
  opts.extra?.(b);
  // cor da nação na chapa de trás
  hull.accent.box(0.012, 0.045, 0.6, '#ffffff', [-L - 0.062, 0.66, 0]);
  return finishLayers(hull.build());
}

// ------------------------------------------------------------------ artilharia

const ART_TRACK = trackSpec({ length: 2.3, z: 0.62, wheelR: 0.16, wheelW: 0.18, wheelXs: [-0.92, -0.55, -0.18, 0.18, 0.55, 0.92], rollers: [-0.74, -0.0, 0.74] });

function artilleryTurret(pivot: V3, elev: number): ModelLayers {
  const turret = layers();
  const t = turret.body;
  // torre grande de lados quase retos, que passa da traseira do casco (o paiol fica atrás)
  convex(
    t,
    mirrored([
      [-1.0, 0, 0.62],
      [0.5, 0, 0.62],
      [0.64, 0.2, 0.54],
      [0.5, 0.64, 0.5],
      [-0.96, 0.64, 0.58],
      [-1.02, 0.3, 0.62],
    ]),
    ARMOR,
  );
  // mantelete blindado em volta da raiz do obus (a placa e o berço inclinado)
  convex(
    t,
    mirrored([
      [0.56, 0.12, 0.24],
      [0.56, 0.54, 0.24],
      [0.76, 0.18, 0.2],
      [0.76, 0.5, 0.2],
    ]),
    ARMOR_DK,
  );
  const at = (d: number): V3 => [pivot[0] + Math.cos(elev) * d, pivot[1] + Math.sin(elev) * d, 0];
  cyl(t, 0.14, 0.14, 0.36, ARMOR_DK, at(0.1), [0, 0, -(Math.PI / 2 - elev)], 10);
  // portas laterais com alças e as janelas de tiro de fuzil (fechadas)
  const slope = Math.atan2(0.04, 0.64);
  for (const s of [-1, 1]) {
    crate(t, 0.44, 0.4, 0.03, 0.01, ARMOR_DK, [-0.24, 0.3, s * 0.6]);
    box(t, 0.12, 0.02, 0.03, STEEL, [-0.08, 0.3, s * 0.62]);
    box(t, 0.012, 0.36, 0.035, STEEL, [-0.45, 0.3, s * 0.6]);
    turret.accent.box(0.46, 0.08, 0.012, '#ffffff', [0.22, 0.44, s * 0.588], [-s * slope, 0, 0]);
    smokeBank(t, 0.42, 0.5, s * 0.46, s, 3, 0.6);
  }
  // cesto traseiro com galões, a lona enrolada e a caixa
  box(t, 0.26, 0.012, 1.2, STEEL, [-1.12, 0.2, 0]);
  box(t, 0.014, 0.014, 1.2, STEEL, [-1.24, 0.38, 0]);
  for (const z of [-0.58, -0.2, 0.2, 0.58]) box(t, 0.014, 0.18, 0.014, STEEL, [-1.24, 0.29, z]);
  for (const s of [-1, 1]) box(t, 0.26, 0.014, 0.014, STEEL, [-1.12, 0.38, s * 0.6]);
  for (const dz of [0, 0.09]) crate(t, 0.11, 0.15, 0.075, 0.012, JERRY, [-1.1, 0.285, -0.45 + dz], Math.PI / 2);
  cyl(t, 0.07, 0.07, 0.5, CANVAS, [-1.1, 0.28, 0.08], ALONG_Z, 8);
  crate(t, 0.16, 0.12, 0.2, 0.012, ARMOR_DK, [-1.1, 0.27, 0.44]);
  // teto: cúpula do comandante com a metralhadora (e ele na escotilha), escotilha do carregador, mira e periscópios
  cyl(t, 0.16, 0.17, 0.08, ARMOR_DK, [-0.18, 0.68, 0.28], undefined, 10);
  hatchCrew(t, -0.18, 0.66, 0.28);
  box(t, 0.18, 0.04, 0.04, GUN, [0.05, 0.79, 0.28]);
  cyl(t, 0.011, 0.011, 0.28, GUN, [0.27, 0.79, 0.28], ALONG_X, 6);
  box(t, 0.06, 0.05, 0.07, JERRY, [0.04, 0.75, 0.36]);
  cyl(t, 0.12, 0.125, 0.03, ARMOR_DK, [-0.3, 0.655, -0.26], undefined, 9);
  crate(t, 0.2, 0.12, 0.15, 0.018, ARMOR_DK, [0.24, 0.7, -0.3]);
  turret.glass.box(0.012, 0.06, 0.1, '#ffffff', [0.342, 0.7, -0.3]);
  for (const z of [0.12, -0.08]) {
    box(t, 0.05, 0.04, 0.06, ARMOR_DK, [0.44, 0.65, z]);
    turret.glass.box(0.01, 0.025, 0.045, '#ffffff', [0.466, 0.652, z]);
  }
  // ventilação e as antenas
  crate(t, 0.16, 0.05, 0.16, 0.012, ARMOR_DK, [-0.62, 0.665, 0]);
  antenna(t, -0.84, 0.66, 0.46, 0.6);
  antenna(t, -0.84, 0.66, -0.46, 0.45);
  if (fine()) for (const s of [-1, 1]) box(t, 0.3, 0.012, 0.012, STEEL, [-0.5, 0.6, s * 0.585]);
  turret.accent.box(0.07, 0.008, 0.9, '#ffffff', [-0.5, 0.642, 0]);
  return finishLayers(turret.build());
}

/** Obus longo: culatra, luva, evacuador de gases e o freio de boca de dupla câmara com as janelas escuras. */
function howitzer(len: number, r: number): ModelLayers {
  const gun = layers();
  const g = gun.body;
  lathe(
    g,
    [
      [-0.06, 0],
      [-0.06, r * 1.25],
      [0.3, r * 1.2],
      [0.32, r * 1.05],
      [1.05, r * 0.98],
      [1.08, r * 1.25],
      [1.52, r * 1.25],
      [1.56, r],
      [len - 0.36, r * 0.92],
      [len - 0.36, r * 0.88],
    ],
    ARMOR_DK,
    [0, 0, 0],
    12,
  );
  // freio de boca de duas câmaras (chapas e janelas) e a boca
  for (const [x0, x1] of [
    [len - 0.34, len - 0.24],
    [len - 0.15, len - 0.05],
  ] as const) {
    const xm = (x0 + x1) / 2;
    crate(g, x1 - x0, 0.18, 0.28, 0.02, ARMOR_DK, [xm, 0, 0]);
    for (const s of [-1, 1]) box(g, x1 - x0 - 0.02, 0.09, 0.008, VOID, [xm, 0, s * 0.141]);
  }
  cyl(g, r * 0.7, r * 0.7, 0.09, VOID, [len - 0.195, 0, 0], ALONG_X, 10);
  lathe(
    g,
    [
      [len - 0.05, r * 0.95],
      [len, r * 0.95],
      [len, r * 0.6],
    ],
    ARMOR_DK,
    [0, 0, 0],
    12,
  );
  bore(g, len, r * 0.6, 0.12, 12);
  return finishLayers(gun.build());
}

export function pilotArtillery(): PilotVehicle {
  const elev = 0.42;
  const pivot: V3 = [0.7, 0.34, 0];
  const len = 2.5;
  // pá traseira (abaixada no tiro) com os braços
  const hull = trackedHull(ART_TRACK, {
    rearDoor: true,
    extra: (b) => {
      const L = ART_TRACK.length / 2;
      crate(b, 0.08, 0.3, 0.9, 0.012, ARMOR_DK, [-L - 0.16, 0.3, 0]);
      for (let k = 0; k < 5; k++) box(b, 0.03, 0.06, 0.04, ARMOR_DK, [-L - 0.19, 0.16, -0.36 + k * 0.18]);
      for (const s of [-1, 1]) box(b, 0.3, 0.05, 0.05, STEEL, [-L - 0.06, 0.42, s * 0.4], [0, 0, 0.5]);
    },
  });
  return {
    hull,
    turret: artilleryTurret(pivot, elev),
    turretPivot: [-0.25, 0.68, 0],
    muzzle: [pivot[0] + Math.cos(elev) * len, pivot[1] + Math.sin(elev) * len, 0],
    guns: [{ layers: howitzer(len, 0.08), pivot, elev, muzzle: [len, 0, 0], recoil: 0.58 }],
    shot: 'howitzer',
    gear: { track: ART_TRACK },
  };
}

// ------------------------------------------------------------------ antiaérea

const AA_TRACK = trackSpec({ length: 2.15, z: 0.62, wheelR: 0.16, wheelW: 0.18, wheelXs: [-0.82, -0.41, 0, 0.41, 0.82], rollers: [-0.62, 0.2] });

function aaTurret(): ModelLayers {
  const turret = layers();
  const t = turret.body;
  convex(
    t,
    mirrored([
      [-0.62, 0, 0.44],
      [0.46, 0, 0.44],
      [0.6, 0.2, 0.38],
      [0.4, 0.6, 0.34],
      [-0.58, 0.6, 0.4],
    ]),
    ARMOR,
  );
  // casamatas dos canhões nas laterais (cunha na frente) e a tampa em volta da raiz de cada cano
  for (const s of [-1, 1]) {
    convex(
      t,
      [
        [-0.32, 0.12, s * 0.42],
        [-0.32, 0.52, s * 0.42],
        [0.3, 0.52, s * 0.42],
        [0.46, 0.3, s * 0.42],
        [0.34, 0.12, s * 0.42],
        [-0.32, 0.12, s * 0.68],
        [-0.32, 0.48, s * 0.68],
        [0.28, 0.48, s * 0.68],
        [0.42, 0.3, s * 0.68],
        [0.32, 0.14, s * 0.68],
      ],
      ARMOR_DK,
    );
    crate(t, 0.14, 0.2, 0.18, 0.02, ARMOR, [0.44, 0.34, s * 0.55]);
    turret.accent.box(0.4, 0.08, 0.012, '#ffffff', [-0.04, 0.32, s * 0.686]);
    smokeBank(t, -0.36, 0.52, s * 0.26, s, 3, 0.3);
    // caixa de munição presa atrás da casamata
    crate(t, 0.16, 0.16, 0.14, 0.012, JERRY, [-0.44, 0.24, s * 0.56]);
  }
  // radar de busca: antena curva em três painéis no mastro de trás, com a moldura
  crate(t, 0.16, 0.22, 0.16, 0.02, ARMOR_DK, [-0.44, 0.7, 0]);
  cyl(t, 0.05, 0.05, 0.16, STEEL, [-0.44, 0.88, 0], undefined, 8);
  for (const [dz, ry] of [
    [0, 0],
    [0.3, -0.25],
    [-0.3, 0.25],
  ] as const) {
    box(t, 0.04, 0.32, 0.3, STEEL, [-0.47 - Math.abs(dz) * 0.12, 1.1, dz], [0, ry, 0.3]);
    if (fine()) for (const dy of [-0.08, 0.08]) box(t, 0.045, 0.01, 0.28, VOID, [-0.47 - Math.abs(dz) * 0.12 + 0.005, 1.1 + dy, dz], [0, ry, 0.3]);
  }
  box(t, 0.04, 0.04, 0.9, GUN, [-0.42, 0.94, 0], [0, 0, 0.3]);
  // radar de tiro redondo na frente, sobre o braço
  crate(t, 0.16, 0.1, 0.14, 0.015, ARMOR_DK, [0.42, 0.62, 0]);
  t.add(new THREE.SphereGeometry(0.17, seg(10), 6), ARMOR_DK, { pos: [0.52, 0.76, 0], scale: [0.55, 1, 1] });
  // escotilhas, periscópios e antena
  for (const z of [0.18, -0.18]) {
    crate(t, 0.26, 0.035, 0.22, 0.012, ARMOR_DK, [-0.05, 0.615, z]);
    turret.glass.box(0.02, 0.05, 0.07, '#ffffff', [0.36, 0.56, z]);
  }
  antenna(t, -0.56, 0.6, 0.32, 0.5);
  turret.accent.box(0.06, 0.008, 0.6, '#ffffff', [0.1, 0.602, 0]);
  return finishLayers(turret.build());
}

/** Canhão de tiro rápido: tubo, luva na raiz, freio de boca em gaiola e a boca aberta. */
function flakGun(): ModelLayers {
  const gl = layers();
  const g = gl.body;
  lathe(
    g,
    [
      [0.0, 0],
      [0.0, 0.05],
      [0.25, 0.05],
      [0.27, 0.032],
      [1.22, 0.032],
      [1.22, 0.024],
    ],
    GUN,
    [0, 0, 0],
    10,
  );
  for (const x of [1.245, 1.305, 1.365]) cyl(g, 0.056, 0.056, 0.02, GUN, [x, 0, 0], ALONG_X, 12);
  cyl(g, 0.024, 0.024, 0.2, GUN, [1.33, 0, 0], ALONG_X, 8);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    box(g, 0.2, 0.014, 0.014, GUN, [1.33, Math.sin(a) * 0.048, Math.cos(a) * 0.048], [a, 0, 0]);
  }
  lathe(
    g,
    [
      [1.39, 0.03],
      [1.44, 0.03],
      [1.44, 0.02],
    ],
    GUN,
    [0, 0, 0],
    10,
  );
  bore(g, 1.44, 0.02, 0.06, 8);
  return finishLayers(gl.build());
}

export function pilotMobileAa(): PilotVehicle {
  const elev = 0.45;
  const guns: NonNullable<PilotVehicle['guns']> = [];
  for (const s of [-1, 1]) guns.push({ layers: flakGun(), pivot: [0.44, 0.34, s * 0.55], elev, muzzle: [1.45, 0, 0], recoil: 0.15 });
  // grade de saída do motor atrás, à vista entre o cesto e o radar, e a prancha de desatolar
  const hull = trackedHull(AA_TRACK, {
    rearDoor: false,
    extra: (b) => {
      const L = AA_TRACK.length / 2;
      box(b, 0.34, 0.01, 0.6, VOID, [-L + 0.32, 0.682, 0]);
      for (let i = 0; i < 4; i++) box(b, 0.05, 0.014, 0.6, ARMOR_DK, [-L + 0.2 + i * 0.08, 0.69, 0]);
      crate(b, 0.4, 0.05, 0.12, 0.01, WOOD, [-L + 0.3, 0.7, 0.36]);
    },
  });
  return {
    hull,
    turret: aaTurret(),
    turretPivot: [-0.1, 0.68, 0],
    muzzle: [0.44 + Math.cos(elev) * 1.45, 0.34 + Math.sin(elev) * 1.45, 0.55],
    guns,
    shot: 'flak',
    gear: { track: AA_TRACK },
  };
}
