import { layers, type PartBuilder } from './kit.ts';
import type { V3 } from './soldierPrims.ts';
import {
  ALONG_X,
  ALONG_Z,
  AMBER,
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
  headlight,
  JERRY,
  lathe,
  mirrored,
  RUBBER,
  STEEL,
  VOID,
  type PilotVehicle,
} from './vehicleKit.ts';

/**
 * Veículos sobre caminhão no padrão novo (19/12; `vehicleKit.ts`): o Lança-Foguetes (6×6 nas eras 1–3, 8×8 blindado
 * no Futuro Próximo), a Artilharia do Futuro Próximo (6×6 com a torre facetada) e a Antiaérea Móvel do Futuro Próximo
 * (8×8 com canhões gêmeos e os casulos de interceptadores). Todos dividem a cabine blindada facetada, o chassi, os
 * para-lamas e os pneus com garras. Desenho próprio; pontos de montagem do modelo anterior (pivô da torre, dobradiça e
 * bocas do casulo, canos e as bocas dos interceptadores).
 */

// ------------------------------------------------------------------ peças comuns

/** Chassi: as duas longarinas e as travessas (no Alto), de `x0` a `x1`, na altura `y`, com as longarinas em ±`z`. */
export function chassis(b: PartBuilder, x0: number, x1: number, y: number, z: number): void {
  for (const s of [-1, 1]) box(b, x1 - x0, 0.1, 0.07, ARMOR_DK, [(x0 + x1) / 2, y, s * z]);
  if (fine()) for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.4) box(b, 0.05, 0.06, 2 * z, STEEL, [x, y, 0]);
}

/** Para-lama sobre um grupo de rodas (centro `x`, largura `w`): chapa de cima, aba dobrada e a aba de borracha atrás. */
export function fender(b: PartBuilder, x: number, w: number, y: number, z: number): void {
  for (const s of [-1, 1]) {
    box(b, w, 0.035, 0.3, ARMOR_DK, [x, y, s * z]);
    box(b, w, 0.1, 0.02, ARMOR_DK, [x, y - 0.05, s * (z + 0.15)]);
    box(b, 0.012, 0.14, 0.24, RUBBER, [x - w / 2 + 0.01, y - 0.09, s * z]);
  }
}

/**
 * Retrovisor da cabine (19/12): braço em tubo fino que sai da porta, escora por baixo, carcaça delgada com as quinas
 * cortadas e o espelho (vidro) na face de trás. `s` é o lado; a carcaça fica a ~0,15 da lateral `hw`.
 */
function sideMirror(b: PartBuilder, glass: PartBuilder, x: number, y: number, s: number, hw: number): void {
  const zc = s * (hw + 0.15);
  cyl(b, 0.011, 0.011, 0.13, STEEL, [x, y + 0.03, s * (hw + 0.065)], ALONG_Z, 6);
  const brace = Math.atan2(0.1, 0.12);
  cyl(b, 0.009, 0.009, Math.hypot(0.1, 0.12), STEEL, [x, y - 0.03, s * (hw + 0.06)], [s * (Math.PI / 2 - brace), 0, 0], 6);
  const pts: V3[] = [];
  const hy = 0.085;
  const hz = 0.042;
  const c = 0.018;
  for (const [dx, k] of [
    [0.016, 0.85],
    [-0.016, 1],
  ] as const)
    for (const [py, pz] of [
      [hy, hz - c],
      [hy - c, hz],
      [-hy + c, hz],
      [-hy, hz - c],
      [-hy, -hz + c],
      [-hy + c, -hz],
      [hy - c, -hz],
      [hy, -hz + c],
    ] as const)
      pts.push([x + dx, y + py * k, zc + pz * k]);
  convex(b, pts, ARMOR_DK);
  glass.box(0.004, hy * 1.7, hz * 1.6, '#ffffff', [x - 0.018, y, zc]);
}

/**
 * Cabine blindada facetada, de `x0` (trás) a `x1` (frente), do chão `y0` ao teto `y1`, meia largura `hw`: frente com a
 * grade em lâminas e o para-choque, para-brisa inclinado e dividido, janelas laterais, portas, espelhos, faróis com
 * grade, lanternas âmbar, a escotilha do teto e a antena.
 */
export function armoredCab(hull: ReturnType<typeof layers>, x0: number, x1: number, y0: number, y1: number, hw: number): void {
  const b = hull.body;
  const yHood = y0 + (y1 - y0) * 0.5;
  const pts: V3[] = [
    [x0, y0, hw],
    [x1 - 0.02, y0, hw],
    [x1, y0 + (y1 - y0) * 0.32, hw - 0.02],
    [x1 - 0.06, yHood, hw - 0.04],
    [x1 - 0.24, y1, hw - 0.09],
    [x0, y1, hw - 0.09],
    [x0, y1 - 0.1, hw],
    [x1 - 0.2, y1 - 0.1, hw - 0.02],
  ];
  convex(b, mirrored(pts), ARMOR);
  // para-brisa em duas lâminas (o montante no meio) na rampa entre o capô e o teto
  const ws = Math.atan2(y1 - yHood, x1 - 0.24 - (x1 - 0.06));
  const wx = (x1 - 0.06 + x1 - 0.24) / 2 + 0.006;
  const wy = (yHood + y1) / 2 + 0.004;
  const wl = Math.hypot(y1 - yHood, 0.18) * 0.78;
  for (const s of [-1, 1]) hull.glass.box(wl, 0.012, hw * 0.78, '#ffffff', [wx, wy, s * hw * 0.44], [0, 0, ws]);
  // moldura de borracha em volta do vidro: montante no meio, colunas nas quinas, travessas em cima e embaixo, palhetas
  const ux = Math.cos(ws);
  const uy = Math.sin(ws);
  box(b, wl + 0.02, 0.02, 0.03, RUBBER, [wx + 0.004, wy + 0.004, 0], [0, 0, ws]);
  for (const s of [-1, 1]) box(b, wl + 0.03, 0.022, 0.026, RUBBER, [wx + 0.004, wy + 0.004, s * (hw * 0.83 + 0.012)], [0, 0, ws]);
  for (const k of [-1, 1]) box(b, 0.018, 0.02, hw * 1.7, RUBBER, [wx + ux * k * (wl / 2 + 0.006) + 0.004, wy + uy * k * (wl / 2 + 0.006) + 0.004, 0], [0, 0, ws]);
  for (const s of [-1, 1]) box(b, 0.008, 0.01, hw * 0.55, VOID, [wx - ux * wl * 0.4 + 0.012, wy - uy * wl * 0.4 + 0.012, s * hw * 0.44], [0, 0, ws]);
  // janelas laterais e as portas (frestas e maçanetas)
  for (const s of [-1, 1]) {
    hull.glass.box(0.26, 0.18, 0.012, '#ffffff', [(x0 + x1) / 2 - 0.02, y1 - 0.2, s * (hw - 0.045)], [s * 0.18, 0, 0]);
    box(b, 0.014, y1 - y0 - 0.2, 0.012, VOID, [x0 + 0.12, (y0 + y1) / 2 - 0.05, s * (hw + 0.002)]);
    box(b, 0.06, 0.018, 0.016, STEEL, [x0 + 0.2, (y0 + y1) / 2 - 0.02, s * (hw + 0.006)]);
    // retrovisor: braço em tubo fino com escora, carcaça delgada de quinas cortadas e o espelho virado para trás
    sideMirror(b, hull.glass, x1 - 0.12, y1 - 0.16, s, hw);
  }
  // frente: grade em lâminas, para-choque, faróis com grade, lanternas âmbar e os ganchos
  const gy = y0 + (y1 - y0) * 0.2;
  box(b, 0.02, 0.2, hw * 1.2, VOID, [x1 - 0.005, gy, 0]);
  for (let i = 0; i < 7; i++) box(b, 0.03, 0.2, 0.02, ARMOR_DK, [x1 + 0.004, gy, -hw * 0.55 + (i * hw * 1.1) / 6]);
  crate(b, 0.14, 0.13, hw * 2.08, 0.02, ARMOR_DK, [x1 + 0.02, y0 - 0.02, 0]);
  for (const s of [-1, 1]) {
    headlight(b, hull.glass, x1 - 0.03, gy + 0.02, s * (hw * 0.82));
    box(b, 0.02, 0.035, 0.06, AMBER, [x1 - 0.02, yHood - 0.04, s * (hw - 0.09)]);
    box(b, 0.06, 0.05, 0.06, STEEL, [x1 + 0.08, y0 - 0.06, s * hw * 0.55]);
  }
  // teto: escotilha, a caixa de rádio e a antena
  crate(b, 0.22, 0.035, 0.22, 0.012, ARMOR_DK, [x0 + 0.2, y1 + 0.016, hw * 0.3]);
  antenna(b, x0 + 0.06, y1 + 0.02, -hw * 0.6, 0.55);
}

// ------------------------------------------------------------------ lança-foguetes (eras 1–3)

/** Pneus nas posições dadas (os dois lados) e o raio e a largura. */
export function wheelsAt(xs: number[], y: number, z: number, r: number, w: number): NonNullable<PilotVehicle['gear']['tires']> {
  const at: V3[] = [];
  for (const x of xs) for (const s of [1, -1]) at.push([x, y, s * z]);
  return [{ at, r, w }];
}

export function pilotRocket(): PilotVehicle {
  const hull = layers();
  const b = hull.body;
  chassis(b, -1.24, 1.1, 0.47, 0.36);
  armoredCab(hull, 0.52, 1.22, 0.56, 1.18, 0.45);
  // para-lamas, tanque de combustível, caixa de baterias e os macacos estabilizadores atrás
  fender(b, 0.8, 0.56, 0.56, 0.46);
  fender(b, -0.6, 1.02, 0.56, 0.46);
  cyl(b, 0.1, 0.1, 0.4, STEEL, [0.22, 0.5, 0.43], ALONG_X, 10);
  crate(b, 0.24, 0.16, 0.12, 0.015, ARMOR_DK, [0.22, 0.5, -0.44]);
  for (const s of [-1, 1]) {
    box(b, 0.08, 0.28, 0.08, ARMOR_DK, [-1.18, 0.38, s * 0.4]);
    box(b, 0.18, 0.03, 0.14, STEEL, [-1.18, 0.235, s * 0.4]);
    box(b, 0.04, 0.06, 0.1, '#8a3f30', [-1.25, 0.56, s * 0.38]);
  }
  // carroceria: o berço do casulo e as caixas laterais
  crate(b, 1.24, 0.08, 0.72, 0.015, ARMOR_DK, [-0.58, 0.58, 0]);
  for (const s of [-1, 1]) for (const x of [-0.12, -0.98]) crate(b, 0.2, 0.18, 0.1, 0.015, JERRY, [x, 0.66, s * 0.4]);
  for (const s of [-1, 1]) hull.accent.box(0.28, 0.1, 0.012, '#ffffff', [0.82, 0.8, s * 0.452]);
  // plataforma giratória com os braços da dobradiça e a cabine de controle
  const turret = layers();
  const t = turret.body;
  cyl(t, 0.36, 0.4, 0.12, ARMOR_DK, [0, 0.06, 0], undefined, 12);
  for (const s of [-1, 1])
    convex(
      t,
      [
        [-0.68, 0.1, s * 0.33],
        [-0.36, 0.1, s * 0.33],
        [-0.56, 0.3, s * 0.33],
        [-0.68, 0.3, s * 0.33],
        [-0.68, 0.1, s * 0.4],
        [-0.36, 0.1, s * 0.4],
        [-0.56, 0.3, s * 0.4],
        [-0.68, 0.3, s * 0.4],
      ],
      ARMOR_DK,
    );
  crate(t, 0.3, 0.22, 0.28, 0.025, ARMOR, [0.25, 0.22, 0.3]);
  turret.glass.box(0.012, 0.09, 0.2, '#ffffff', [0.402, 0.25, 0.3]);
  // casulo: caixa de 12 tubos (3 × 4), nervuras, a face das bocas e a traseira dos gases; macacos hidráulicos
  const pod = layers();
  const pb = pod.body;
  const L = 1.62;
  convex(
    pb,
    mirrored([
      [0.0, 0.05, 0.37],
      [L, 0.05, 0.37],
      [0.0, 0.55, 0.35],
      [L, 0.55, 0.35],
    ]),
    ARMOR,
  );
  for (const x of [0.12, 0.62, 1.12, 1.52]) crate(pb, 0.05, 0.54, 0.78, 0.012, ARMOR_DK, [x, 0.3, 0]);
  box(pb, 0.04, 0.52, 0.76, ARMOR_DK, [L + 0.01, 0.3, 0]);
  const tubes: V3[] = [];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++) {
      const y = 0.14 + r * 0.16;
      const z = (c - 1.5) * 0.17;
      // tubo aberto: anel na face e o fundo escuro (a ogiva carregada aparece na boca; é animada)
      cyl(pb, 0.07, 0.07, 0.03, GUN, [L + 0.035, y, z], [0, 0, -Math.PI / 2], 8);
      cyl(pb, 0.055, 0.055, 0.012, VOID, [L + 0.048, y, z], [0, 0, -Math.PI / 2], 8);
      tubes.push([L + 0.06, y, z]);
    }
  box(pb, 0.03, 0.5, 0.72, ARMOR_DK, [-0.01, 0.3, 0]);
  for (let r = 0; r < 3; r++) box(pb, 0.012, 0.035, 0.6, VOID, [-0.03, 0.14 + r * 0.16, 0]);
  for (const s of [-1, 1]) cyl(pb, 0.04, 0.04, 0.5, STEEL, [0.55, -0.12, s * 0.3], [0, 0, 0.9], 8);
  // lona amarrada por cima do casulo (cobre a metade de trás) e as cintas
  crate(pb, 0.62, 0.05, 0.76, 0.02, CANVAS, [0.36, 0.575, 0]);
  for (const x of [0.16, 0.56]) box(pb, 0.03, 0.06, 0.78, STEEL, [x, 0.58, 0]);
  for (const s of [-1, 1]) pod.accent.box(0.46, 0.1, 0.012, '#ffffff', [0.95, 0.36, s * 0.372]);
  return {
    hull: finishLayers(hull.build()),
    turret: finishLayers(turret.build()),
    turretPivot: [-0.45, 0.62, 0],
    muzzle: [1.1, 1.2, 0],
    pod: { layers: finishLayers(pod.build()), hinge: [-0.62, 0.16, 0], tubes, stowed: 0.03, raised: 0.72 },
    gear: { tires: wheelsAt([-0.85, -0.35, 0.8], 0.26, 0.46, 0.25, 0.2) },
  };
}

// ------------------------------------------------------------------ lança-foguetes (Futuro Próximo)

export function pilotRocketFuture(): PilotVehicle {
  const hull = layers();
  const b = hull.body;
  chassis(b, -1.36, 1.2, 0.5, 0.36);
  armoredCab(hull, 0.46, 1.34, 0.6, 1.36, 0.47);
  fender(b, 0.67, 0.86, 0.62, 0.48);
  fender(b, -0.85, 0.82, 0.62, 0.48);
  // carroceria: módulo atrás da cabine, armários laterais e os macacos
  crate(b, 0.3, 0.5, 0.86, 0.03, ARMOR_DK, [0.3, 0.88, 0]);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      crate(b, 0.36, 0.22, 0.07, 0.015, i % 2 ? ARMOR_DK : ARMOR, [-0.08 - i * 0.4, 0.72, s * 0.44]);
      box(b, 0.05, 0.02, 0.02, STEEL, [-0.08 - i * 0.4, 0.77, s * 0.48]);
    }
    box(b, 0.1, 0.38, 0.08, ARMOR_DK, [-1.32, 0.34, s * 0.4]);
    box(b, 0.2, 0.03, 0.14, STEEL, [-1.32, 0.15, s * 0.4]);
    box(b, 0.04, 0.06, 0.1, '#8a3f30', [-1.38, 0.6, s * 0.38]);
    hull.accent.box(0.3, 0.1, 0.012, '#ffffff', [0.86, 0.82, s * 0.472]);
  }
  crate(b, 1.4, 0.06, 0.8, 0.015, ARMOR_DK, [-0.62, 0.62, 0]);
  cyl(b, 0.09, 0.09, 0.4, STEEL, [0.0, 0.52, -0.42], ALONG_X, 10);
  // luzes de comboio na cor da nação no teto da cabine
  for (const z of [0.3, 0.1, -0.1, -0.3]) hull.accent.box(0.03, 0.03, 0.06, '#ffffff', [1.1, 1.375, z]);
  // plataforma giratória e os braços da dobradiça
  const turret = layers();
  const t = turret.body;
  cyl(t, 0.36, 0.4, 0.12, ARMOR_DK, [0, 0.06, 0], undefined, 12);
  for (const s of [-1, 1]) crate(t, 0.34, 0.3, 0.07, 0.015, ARMOR_DK, [-0.48, 0.2, s * 0.34]);
  crate(t, 0.2, 0.14, 0.2, 0.02, ARMOR, [0.2, 0.16, 0.28]);
  // casulo: 12 tubos cilíndricos grandes (3 × 4), cintas, longarina de baixo e as tampas de trás
  const pod = layers();
  const pb = pod.body;
  const L = 1.66;
  const R = 0.098;
  const tubes: V3[] = [];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++) {
      const y = 0.13 + r * 0.205;
      const z = (c - 1.5) * 0.205;
      cyl(pb, R, R, L, ARMOR, [L / 2 + 0.02, y, z], [0, 0, -Math.PI / 2], 8);
      cyl(pb, R * 1.06, R * 1.06, 0.04, ARMOR_DK, [L, y, z], [0, 0, -Math.PI / 2], 8);
      cyl(pb, R * 0.72, R * 0.72, 0.012, VOID, [L + 0.016, y, z], [0, 0, -Math.PI / 2], 8);
      tubes.push([L + 0.02, y, z]);
    }
  for (const x of [0.25, 0.85, 1.45]) {
    box(pb, 0.06, 0.03, 0.86, STEEL, [x, 0.13 + 2 * 0.205 + R + 0.01, 0]);
    box(pb, 0.06, 0.03, 0.86, STEEL, [x, 0.13 - R - 0.01, 0]);
    for (const s of [-1, 1]) box(pb, 0.06, 0.64, 0.03, STEEL, [x, 0.335, s * 0.43]);
  }
  box(pb, 1.5, 0.06, 0.5, ARMOR_DK, [0.8, 0.0, 0]);
  box(pb, 0.03, 0.62, 0.84, ARMOR_DK, [0.01, 0.335, 0]);
  for (const s of [-1, 1]) cyl(pb, 0.04, 0.04, 0.5, STEEL, [0.55, -0.12, s * 0.3], [0, 0, 0.9], 8);
  for (const s of [-1, 1]) pod.accent.box(0.4, 0.1, 0.012, '#ffffff', [0.55, 0.335, s * 0.448]);
  return {
    hull: finishLayers(hull.build()),
    turret: finishLayers(turret.build()),
    turretPivot: [-0.45, 0.66, 0],
    muzzle: [1.1, 1.2, 0],
    pod: { layers: finishLayers(pod.build()), hinge: [-0.62, 0.18, 0], tubes, stowed: 0.03, raised: 0.72 },
    gear: { tires: wheelsAt([0.92, 0.42, -0.62, -1.08], 0.28, 0.47, 0.28, 0.22) },
  };
}

// ------------------------------------------------------------------ artilharia (Futuro Próximo)

export function pilotArtilleryFuture(): PilotVehicle {
  const hull = layers();
  const b = hull.body;
  chassis(b, -1.3, 1.2, 0.52, 0.36);
  armoredCab(hull, 0.62, 1.33, 0.62, 1.42, 0.45);
  fender(b, 0.88, 0.62, 0.66, 0.5);
  fender(b, -0.73, 1.02, 0.66, 0.5);
  // estepe em pé e o escapamento atrás da cabine, tanque e escada na lateral
  cyl(b, 0.26, 0.26, 0.2, RUBBER, [0.44, 1.08, 0.14], ALONG_Z, 12);
  cyl(b, 0.15, 0.16, 0.21, ARMOR_DK, [0.44, 1.08, 0.14], ALONG_Z, 8);
  cyl(b, 0.03, 0.03, 0.6, STEEL, [0.5, 1.15, -0.35], undefined, 6);
  crate(b, 0.3, 0.56, 0.84, 0.03, ARMOR, [0.48, 0.9, -0.03]);
  cyl(b, 0.1, 0.1, 0.42, STEEL, [0.2, 0.52, 0.42], ALONG_X, 10);
  for (let i = 0; i < 4; i++) box(b, 0.012, 0.012, 0.08, STEEL, [0.62, 0.66 + i * 0.12, 0.47]);
  // plataforma traseira com as caixas de equipamento e as patolas
  crate(b, 1.5, 0.08, 0.86, 0.015, ARMOR_DK, [-0.6, 0.66, 0]);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) crate(b, 0.42, 0.2, 0.12, 0.015, i % 2 ? ARMOR_DK : ARMOR, [-0.1 - i * 0.46, 0.8, s * 0.38]);
    box(b, 0.08, 0.4, 0.08, ARMOR_DK, [-1.32, 0.38, s * 0.38], [0, 0, -0.5]);
    box(b, 0.2, 0.03, 0.14, STEEL, [-1.43, 0.2, s * 0.38]);
    box(b, 0.04, 0.06, 0.1, '#8a3f30', [-1.36, 0.62, s * 0.36]);
    hull.accent.box(0.3, 0.1, 0.012, '#ffffff', [0.98, 0.84, s * 0.452]);
  }
  // torre facetada em cunha: base giratória, corpo de chapas inclinadas e o sensor eletro-óptico atrás
  const turret = layers();
  const t = turret.body;
  cyl(t, 0.34, 0.38, 0.12, ARMOR_DK, [0, 0.06, 0], undefined, 12);
  convex(
    t,
    mirrored([
      [-0.66, 0.12, 0.43],
      [0.34, 0.12, 0.43],
      [0.6, 0.34, 0.38],
      [0.44, 0.76, 0.3],
      [-0.5, 0.82, 0.32],
      [-0.72, 0.55, 0.42],
    ]),
    ARMOR,
  );
  // emendas das chapas, escotilhas e o sensor
  for (const x of [-0.35, 0.05]) box(t, 0.012, 0.5, 0.87, ARMOR_DK, [x, 0.5, 0]);
  crate(t, 0.22, 0.035, 0.26, 0.012, ARMOR_DK, [-0.2, 0.83, 0.15]);
  cyl(t, 0.14, 0.14, 0.24, ARMOR_DK, [-0.62, 0.95, 0.28], ALONG_Z, 12);
  box(t, 0.06, 0.16, 0.06, ARMOR_DK, [-0.62, 0.8, 0.28]);
  turret.glass.cyl(0.09, 0.09, 0.02, '#ffffff', [-0.62, 0.95, 0.405], [Math.PI / 2, 0, 0], 12);
  for (const s of [-1, 1]) turret.accent.box(0.5, 0.08, 0.012, '#ffffff', [-0.15, 0.5, s * 0.418], [-s * Math.atan2(0.11, 0.64), 0, 0]);
  turret.accent.box(0.06, 0.008, 0.5, '#ffffff', [-0.3, 0.818, 0]);
  // berço do cano e o cano longo e fino com a luva e o freio de boca
  const elev = 0.42;
  const start: V3 = [0.45, 0.55, 0];
  const at = (d: number): V3 => [start[0] + Math.cos(elev) * d, start[1] + Math.sin(elev) * d, 0];
  cyl(t, 0.12, 0.14, 0.4, ARMOR_DK, at(0.15), [0, 0, -(Math.PI / 2 - elev)], 10);
  const gun = layers();
  const g = gun.body;
  lathe(
    g,
    [
      [0.15, 0],
      [0.15, 0.085],
      [0.65, 0.085],
      [0.67, 0.072],
      [2.14, 0.055],
      [2.16, 0.075],
      [2.32, 0.07],
      [2.32, 0.042],
    ],
    ARMOR_DK,
    [0, 0, 0],
    12,
  );
  for (const s of [-1, 1]) box(g, 0.1, 0.05, 0.012, VOID, [2.24, 0, s * 0.072]);
  lathe(
    g,
    [
      [2.32, 0.06],
      [2.38, 0.06],
      [2.38, 0.042],
    ],
    GUN,
    [0, 0, 0],
    12,
  );
  bore(g, 2.38, 0.042, 0.1, 12);
  return {
    hull: finishLayers(hull.build()),
    turret: finishLayers(turret.build()),
    turretPivot: [-0.55, 0.7, 0],
    muzzle: at(2.38),
    guns: [{ layers: finishLayers(gun.build()), pivot: start, elev, muzzle: [2.38, 0, 0], recoil: 0.54 }],
    shot: 'howitzer',
    gear: { tires: wheelsAt([0.88, -0.48, -0.98], 0.3, 0.47, 0.3, 0.24) },
  };
}

// ------------------------------------------------------------------ antiaérea (Futuro Próximo)

export function pilotMobileAaFuture(): PilotVehicle {
  const hull = layers();
  const b = hull.body;
  chassis(b, -1.36, 1.2, 0.52, 0.36);
  // casco blindado de chapas (as laterais chanfradas embaixo) e a cabine em cunha
  convex(
    b,
    mirrored([
      [-1.36, 0.6, 0.42],
      [0.6, 0.6, 0.42],
      [-1.36, 0.68, 0.47],
      [0.6, 0.68, 0.47],
      [-1.36, 0.98, 0.47],
      [0.6, 0.98, 0.47],
      [-1.32, 1.0, 0.44],
    ]),
    ARMOR,
  );
  armoredCab(hull, 0.6, 1.38, 0.6, 1.24, 0.45);
  fender(b, 0.69, 0.82, 0.66, 0.49);
  fender(b, -0.83, 0.84, 0.66, 0.49);
  // armários laterais com fechos, tanque, grades do motor e a escotilha de trás
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      crate(b, 0.4, 0.2, 0.05, 0.012, i % 2 ? ARMOR_DK : ARMOR, [-0.15 - i * 0.44, 0.84, s * 0.49]);
      box(b, 0.05, 0.02, 0.02, STEEL, [-0.15 - i * 0.44, 0.88, s * 0.52]);
    }
    box(b, 0.04, 0.06, 0.1, '#8a3f30', [-1.38, 0.66, s * 0.38]);
    hull.accent.box(0.3, 0.1, 0.012, '#ffffff', [0.9, 0.8, s * 0.452]);
  }
  cyl(b, 0.09, 0.09, 0.36, STEEL, [0.2, 0.55, 0.44], ALONG_X, 10);
  box(b, 0.4, 0.01, 0.6, VOID, [-1.15, 0.982, 0]);
  for (let i = 0; i < 5; i++) box(b, 0.05, 0.014, 0.6, ARMOR_DK, [-1.3 + i * 0.075, 0.99, 0]);
  crate(b, 0.04, 0.26, 0.4, 0.01, ARMOR_DK, [-1.38, 0.8, 0]);
  // torre: base, corpo facetado, casulos de mísseis, radares e sensor
  const turret = layers();
  const t = turret.body;
  cyl(t, 0.38, 0.42, 0.1, ARMOR_DK, [0, 0.05, 0], undefined, 12);
  convex(
    t,
    mirrored([
      [-0.5, 0.1, 0.31],
      [0.42, 0.1, 0.31],
      [0.54, 0.26, 0.31],
      [0.4, 0.48, 0.28],
      [-0.46, 0.5, 0.28],
      [-0.56, 0.3, 0.31],
    ]),
    ARMOR,
  );
  // casulos de mísseis: duas fileiras de três canisters em cada lado, com as bocas (os interceptadores saem delas)
  const podElev = 0.5;
  const ax = Math.cos(podElev);
  const ay = Math.sin(podElev);
  const launchers: V3[] = [];
  for (const side of [1, -1]) {
    const pz = side * 0.52;
    crate(t, 0.16, 0.14, 0.12, 0.015, ARMOR_DK, [0.0, 0.34, side * 0.36]);
    for (let r = 0; r < 2; r++) {
      const up = 0.32 + r * 0.1;
      const len = 0.8;
      const cx = -0.05 + (ax * len) / 2;
      const cy = up + (ay * len) / 2;
      box(t, len, 0.095, 0.3, r ? ARMOR : ARMOR_DK, [cx, cy, pz], [0, 0, podElev]);
      for (let c = 0; c < 3; c++) {
        const off = (c - 1) * 0.095;
        const mx = -0.05 + ax * len;
        const my = up + ay * len;
        cyl(t, 0.036, 0.036, 0.012, VOID, [mx + ax * 0.004, my + ay * 0.004, pz + off], [0, 0, podElev - Math.PI / 2], 8);
        launchers.push([mx, my, pz + off]);
      }
    }
    for (const k of [0.2, 0.6]) box(t, 0.04, 0.26, 0.34, STEEL, [-0.05 + ax * 0.8 * k, 0.4 + ay * 0.8 * k, pz], [0, 0, podElev]);
  }
  // radar de busca retangular no mastro de trás (as luzes acendem, `glow`) e o radar de tiro redondo na frente
  cyl(t, 0.04, 0.05, 0.4, ARMOR_DK, [-0.38, 0.7, 0], undefined, 8);
  crate(t, 0.12, 0.32, 0.5, 0.02, ARMOR_DK, [-0.38, 1.0, 0]);
  box(t, 0.02, 0.28, 0.44, STEEL, [-0.31, 1.0, 0]);
  box(t, 0.08, 0.06, 0.52, GUN, [-0.38, 1.19, 0]);
  cyl(t, 0.12, 0.12, 0.08, ARMOR_DK, [0.48, 0.38, 0], ALONG_X, 12);
  cyl(t, 0.1, 0.1, 0.02, STEEL, [0.53, 0.38, 0], ALONG_X, 12);
  // sensor eletro-óptico
  crate(t, 0.14, 0.12, 0.14, 0.015, ARMOR_DK, [0.18, 0.58, -0.16]);
  turret.glass.cyl(0.035, 0.035, 0.02, '#ffffff', [0.255, 0.58, -0.16], [0, 0, Math.PI / 2], 10);
  for (const s of [-1, 1]) turret.accent.box(0.4, 0.07, 0.012, '#ffffff', [-0.15, 0.25, s * 0.316]);
  // canhões gêmeos de tiro rápido no centro da torre
  const elev = 0.62;
  const guns: NonNullable<PilotVehicle['guns']> = [];
  for (const z of [0.09, -0.09]) {
    const gl = layers();
    const g = gl.body;
    lathe(
      g,
      [
        [-0.03, 0],
        [-0.03, 0.045],
        [0.27, 0.045],
        [0.29, 0.03],
        [1.16, 0.026],
        [1.17, 0.034],
        [1.25, 0.034],
        [1.25, 0.018],
      ],
      GUN,
      [0, 0, 0],
      8,
    );
    bore(g, 1.25, 0.018, 0.06, 8);
    guns.push({ layers: finishLayers(gl.build()), pivot: [0.25, 0.42, z], elev, muzzle: [1.25, 0, 0], recoil: 0.14 });
  }
  return {
    hull: finishLayers(hull.build()),
    turret: finishLayers(turret.build()),
    turretPivot: [-0.45, 0.98, 0],
    muzzle: [0.25 + Math.cos(elev) * 1.25, 0.42 + Math.sin(elev) * 1.25, 0.09],
    guns,
    shot: 'twin',
    launchers,
    glow: [
      { at: [-0.299, 1.12, 0.18], normal: [1, 0, 0], r: 0.022, color: '#7dff6a' },
      { at: [-0.299, 1.12, -0.18], normal: [1, 0, 0], r: 0.022, color: 'faction' },
    ],
    gear: { tires: wheelsAt([0.92, 0.45, -0.6, -1.06], 0.29, 0.47, 0.29, 0.23) },
  };
}
