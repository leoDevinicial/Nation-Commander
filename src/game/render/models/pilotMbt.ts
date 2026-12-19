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
  headlight,
  JERRY,
  jerrycan,
  lathe,
  mirrored,
  RUBBER,
  smokeBank,
  SPARE,
  STEEL,
  trackSpec,
  VOID,
  WOOD,
  wrapTrack,
  type PilotVehicle,
  type TrackSpec,
} from './vehicleKit.ts';

/**
 * Tanque Moderno no padrão novo dos veículos (19/12, depois do tanque-piloto; `vehicleKit.ts`). Desenho próprio: a
 * forma de um carro de combate moderno (casco longo e baixo, glacis raso, saias pesadas, torre larga de chapas planas com
 * as bochechas de blindagem dos dois lados do canhão e o cesto longo atrás), sem copiar nenhum modelo real.
 * - Eras 1–3: torre de faces planas, mira do atirador em caixa, periscópio panorâmico do comandante, estação de armas
 *   remota, cestos laterais com a carga e o canhão longo de alma lisa com luva térmica e o sensor da boca.
 * - Futuro Próximo (`future`): maior, glacis e saias cobertos de blocos reativos, grade de barras na traseira, torre baixa
 *   em ponta de flecha com os radares e os lançadores da proteção ativa, mastro do periscópio com a lente azul e as
 *   lentes dos sensores acesas na cor da nação (`glow`), e o canhão maior com a luva facetada.
 * Os pontos de montagem seguem os do modelo anterior (pivô da torre no convés, canhão no mantelete, recuo).
 */

interface Dims {
  track: TrackSpec;
  /** Meio comprimento do casco, borda de fora das saias e altura do convés. */
  L: number;
  Z: number;
  deck: number;
}

const DIMS: Record<'now' | 'future', Dims> = (() => {
  const now = trackSpec({ length: 2.5, z: 0.68, height: 0.48, width: 0.32, wheelR: 0.2, wheelW: 0.21, wheelXs: [-0.92, -0.55, -0.18, 0.18, 0.55, 0.92], hubY: 0.31 });
  const future = trackSpec({ length: 2.7, z: 0.74, height: 0.5, width: 0.34, wheelR: 0.21, wheelW: 0.22, wheelXs: [-1.0, -0.6, -0.2, 0.2, 0.6, 1.0], hubY: 0.32 });
  return {
    now: { track: now, L: 1.25, Z: now.z + now.width / 2 + 0.02, deck: 0.7 },
    future: { track: future, L: 1.35, Z: future.z + future.width / 2 + 0.02, deck: 0.72 },
  };
})();

// ------------------------------------------------------------------ casco

function buildHull(future: boolean): ModelLayers {
  const { track: T, L, Z, deck: D } = DIMS[future ? 'future' : 'now'];
  const hull = layers();
  const b = hull.body;
  const H0 = T.height;
  const inner = T.z - T.width / 2 - 0.02;
  // casco de baixo, entre as esteiras: nariz inclinado e traseira com chanfro
  convex(
    b,
    mirrored([
      [-L + 0.02, 0.16, inner],
      [L - 0.25, 0.16, inner],
      [L + 0.08, 0.44, inner],
      [L + 0.08, H0 + 0.01, inner],
      [-L - 0.04, H0 + 0.01, inner],
      [-L - 0.04, 0.3, inner],
    ]),
    ARMOR,
  );
  // casco de cima: glacis longo e raso, laterais retas sobre as esteiras e o chanfro até o convés
  {
    const pts: V3[] = [];
    const ring = (y: number, xf: number, xr: number, zw: number, cf: number, cr: number) => {
      for (const s of [-1, 1]) pts.push([xf, y, s * (zw - cf)], [xf - cf, y, s * zw], [xr + cr, y, s * zw], [xr, y, s * (zw - cr)]);
    };
    ring(H0, L + 0.1, -L - 0.05, Z - 0.02, 0.1, 0.04);
    ring(D - 0.07, L - 0.32, -L - 0.04, Z - 0.02, 0.08, 0.04);
    ring(D, L - 0.42, -L + 0.02, Z - 0.14, 0.06, 0.03);
    convex(b, pts, ARMOR);
  }
  // glacis: rampa do nariz (P0) ao topo (P1); `d` corre ao longo dela (para cima e para trás), `n` sai da chapa
  const P0: [number, number] = [L + 0.1, H0];
  const P1: [number, number] = [L - 0.32, D - 0.07];
  const glen = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
  const dg: [number, number] = [(P1[0] - P0[0]) / glen, (P1[1] - P0[1]) / glen];
  const ng: [number, number] = [dg[1], -dg[0]];
  const glacis = Math.atan2(dg[1], dg[0]);
  const onGlacis = (t: number, u: number, v: number): [number, number] => [P0[0] + dg[0] * (glen * t + u) + ng[0] * v, P0[1] + dg[1] * (glen * t + u) + ng[1] * v];
  // saias laterais: na frente, painéis grossos (blindagem) e, atrás, finos com a aba de borracha
  for (const s of [-1, 1]) {
    if (future) {
      // blocos reativos em duas fileiras nos dois terços da frente e a grade de barras no terço de trás
      const x0 = -0.3;
      const x1 = L + 0.06;
      const n = 5;
      const w = (x1 - x0) / n;
      for (const [y, h] of [
        [0.47, 0.12],
        [0.35, 0.11],
      ] as const)
        for (let i = 0; i < n; i++) {
          const x = x0 + (i + 0.5) * w;
          const lean = (((i * 5 + (y > 0.4 ? 2 : 0) + (s > 0 ? 1 : 0)) % 3) - 1) * 0.004;
          box(b, w - 0.022, h, 0.06, i % 2 ? ARMOR_DK : ARMOR, [x, y, s * (Z + 0.035 + lean)]);
        }
      box(b, x1 - x0, 0.02, 0.05, ARMOR_DK, [(x0 + x1) / 2, 0.535, s * (Z + 0.02)]);
      const r0 = -L + 0.06;
      for (const y of [0.3, 0.38, 0.46, 0.53]) box(b, x0 - r0, 0.018, 0.018, STEEL, [(r0 + x0) / 2, y, s * (Z + 0.05)]);
      for (const x of [r0, (r0 + x0) / 2, x0 - 0.02]) box(b, 0.022, 0.26, 0.022, STEEL, [x, 0.415, s * (Z + 0.04)]);
    } else {
      const x0 = -L + 0.08;
      const x1 = L + 0.08;
      const n = 6;
      const pw = (x1 - x0) / n;
      for (let i = 0; i < n; i++) {
        const a = x0 + i * pw + 0.01;
        const c = a + pw - 0.02;
        const heavy = i >= 3;
        const t = heavy ? 0.055 : 0.028;
        const yTop = 0.53;
        const yBot = heavy ? 0.3 : 0.35;
        const cut = i === n - 1 ? 0.1 : 0.02;
        const lean = (((i * 7 + (s > 0 ? 3 : 0)) % 5) - 2) * 0.005;
        const z0 = Z - 0.005;
        const pts: V3[] = [];
        for (const zz of [z0, z0 + t]) {
          pts.push([a, yTop, s * zz], [c, yTop, s * zz]);
          pts.push([c, yBot + cut, s * (zz + Math.abs(lean))], [c - cut, yBot, s * (zz + Math.abs(lean))], [a + 0.02, yBot, s * (zz + Math.abs(lean))], [a, yBot + 0.02, s * (zz + Math.abs(lean))]);
        }
        convex(b, pts, heavy ? ARMOR : ARMOR_DK);
        if (!heavy) box(b, pw - 0.03, 0.05, 0.012, RUBBER, [(a + c) / 2, 0.32, s * (Z + 0.01)]);
        if (fine()) for (const bx of [a + 0.05, c - 0.05]) box(b, 0.022, 0.022, 0.012, STEEL, [bx, yTop - 0.03, s * (Z + t + 0.002)]);
      }
    }
    // para-lamas da frente e de trás, dobrados sobre a volta da esteira
    box(b, 0.13, 0.014, T.width + 0.05, ARMOR_DK, [L + 0.12, 0.44, s * T.z], [0, 0, -0.7]);
    box(b, 0.1, 0.014, T.width + 0.05, ARMOR_DK, [-L - 0.06, 0.44, s * T.z], [0, 0, 0.8]);
  }
  for (const s of [-1, 1]) wrapTrack(b, T, s * T.z);
  // glacis: blocos reativos (Futuro Próximo) ou a lâmina de reforço e as sapatas de reserva
  if (future) {
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 3; i++)
        for (const s of [-1, 1]) {
          const t = 0.28 + row * 0.44;
          const z = s * (0.13 + i * 0.24);
          const brick: V3[] = [];
          for (const [u, v] of [
            [-0.085, 0],
            [0.085, 0],
            [-0.07, 0.045],
            [0.07, 0.045],
          ] as const) {
            const [x, y] = onGlacis(t, u, v + 0.005);
            for (const dz of [-0.085, 0.085]) brick.push([x, y, z + dz * (v ? 0.9 : 1)]);
          }
          convex(b, brick, (row + i) % 2 ? ARMOR : ARMOR_DK);
        }
  } else {
    for (const s of [-1, 1])
      for (let k = 0; k < 3; k++) {
        const [x, y] = onGlacis(0.2 + k * 0.2, 0, 0.012);
        box(b, 0.075, 0.022, 0.26, SPARE, [x, y, s * 0.34], [0, 0, glacis]);
      }
    const [x, y] = onGlacis(0.5, 0, 0.01);
    box(b, glen * 0.95, 0.02, 0.06, ARMOR_DK, [x, y, 0], [0, 0, glacis]);
  }
  // ganchos de reboque na frente e atrás, faróis nas quinas do glacis
  for (const s of [-1, 1]) {
    box(b, 0.06, 0.05, 0.05, STEEL, [L + 0.1, 0.36, s * 0.3]);
    box(b, 0.06, 0.05, 0.05, STEEL, [-L - 0.06, 0.34, s * 0.3]);
    headlight(b, hull.glass, L - 0.36, D - 0.04, s * (Z - 0.16));
  }
  // motorista no centro do convés: escotilha e três periscópios virados para a frente
  crate(b, 0.22, 0.035, 0.26, 0.012, ARMOR_DK, [L - 0.55, D + 0.016, 0]);
  for (const dz of [-0.09, 0, 0.09]) {
    box(b, 0.045, 0.04, 0.06, ARMOR_DK, [L - 0.41, D + 0.01, dz]);
    hull.glass.box(0.01, 0.024, 0.045, '#ffffff', [L - 0.385, D + 0.014, dz]);
  }
  // convés do motor: duas grades (fundo escuro e lâminas), a tampa do meio e o filtro de ar
  for (const s of [-1, 1]) {
    const z = s * 0.32;
    box(b, 0.56, 0.01, 0.28, VOID, [-L + 0.42, D - 0.002, z]);
    for (let k = 0; k < 5; k++) box(b, 0.56, 0.014, 0.032, ARMOR_DK, [-L + 0.42, D + 0.006, z - 0.11 + k * 0.055]);
    box(b, 0.6, 0.02, 0.02, ARMOR_DK, [-L + 0.42, D + 0.008, z + s * 0.145]);
  }
  crate(b, 0.2, 0.03, 0.26, 0.01, ARMOR_DK, [-L + 0.82, D + 0.012, 0]);
  // traseira: grades dos escapes, lanternas, cabo de reboque em laço e a caixa de carga baixa
  for (const s of [-1, 1]) {
    box(b, 0.05, 0.12, 0.24, VOID, [-L - 0.035, H0 + 0.08, s * 0.48]);
    for (let k = 0; k < 3; k++) box(b, 0.02, 0.016, 0.24, ARMOR_DK, [-L - 0.06, H0 + 0.045 + k * 0.035, s * 0.48]);
    hull.glass.box(0.012, 0.03, 0.05, '#ffffff', [-L - 0.05, H0 + 0.12, s * (Z - 0.1)]);
  }
  crate(b, 0.12, 0.13, 0.5, 0.015, ARMOR_DK, [-L - 0.1, H0 - 0.03, 0]);
  for (const dz of [-0.04, 0.04]) cyl(b, 0.012, 0.012, 0.62, STEEL, [-L - 0.165, H0 + 0.02 + dz, 0], ALONG_Z, 5);
  if (future) {
    // grade de barras na traseira, sobre as grades dos escapes
    for (const y of [H0 + 0.02, H0 + 0.12, H0 + 0.2]) box(b, 0.018, 0.018, 2 * Z - 0.1, STEEL, [-L - 0.2, y, 0]);
    for (const z of [-0.7, 0.7]) box(b, 0.12, 0.018, 0.018, STEEL, [-L - 0.15, H0 + 0.2, z]);
    for (const z of [-0.7, 0, 0.7]) box(b, 0.018, 0.2, 0.018, STEEL, [-L - 0.2, H0 + 0.11, z]);
  } else {
    // galões no chanfro de trás
    for (const s of [-1, 1]) for (const dx of [0, 0.085]) jerrycan(b, [-L + 0.06 + dx, D - 0.0, s * (Z - 0.1)]);
  }
  // caixas de ferramenta no chanfro do convés (fora do giro da torre), pá, picareta e o pé de cabra
  for (const s of [-1, 1]) for (const x of [0.32, -0.42]) crate(b, 0.32, 0.07, 0.1, 0.012, ARMOR_DK, [x, D - 0.035, s * (Z - 0.08)]);
  box(b, 0.62, 0.022, 0.026, WOOD, [-0.06, D - 0.04, Z - 0.055]);
  box(b, 0.12, 0.01, 0.08, STEEL, [0.28, D - 0.04, Z - 0.055]);
  box(b, 0.7, 0.02, 0.02, STEEL, [-0.05, D - 0.04, -(Z - 0.05)]);
  if (fine()) {
    for (const s of [-1, 1]) {
      box(b, 0.12, 0.012, 0.012, STEEL, [L - 0.3, D + 0.01, s * 0.52]);
      for (const x of [L - 0.36, L - 0.24]) box(b, 0.012, 0.03, 0.012, STEEL, [x, D, s * 0.52]);
    }
  }
  // cor da nação: faixa na chapa de trás
  hull.accent.box(0.012, 0.05, 0.56, '#ffffff', [-L - 0.052, H0 + 0.165, 0]);
  return finishLayers(hull.build());
}

// ------------------------------------------------------------------ torre (eras 1–3)

/** Cesto lateral de barras com a carga (lona enrolada ou caixas), do lado `s`. */
function sideRack(t: PartBuilder, s: number, x0: number, x1: number, z: number, y0: number, y1: number, cargo: 'tarp' | 'crates'): void {
  const xm = (x0 + x1) / 2;
  box(t, x1 - x0, 0.012, 0.12, STEEL, [xm, y0, s * (z + 0.05)]);
  box(t, x1 - x0, 0.014, 0.014, STEEL, [xm, y1, s * (z + 0.11)]);
  for (const x of [x0, xm, x1]) box(t, 0.014, y1 - y0, 0.014, STEEL, [x, (y0 + y1) / 2, s * (z + 0.11)]);
  if (cargo === 'tarp') cyl(t, 0.06, 0.06, (x1 - x0) * 0.85, CANVAS, [xm, y0 + 0.065, s * (z + 0.05)], ALONG_X, 8);
  else {
    crate(t, 0.2, 0.11, 0.1, 0.012, JERRY, [x1 - 0.14, y0 + 0.06, s * (z + 0.05)]);
    crate(t, 0.18, 0.09, 0.1, 0.012, ARMOR_DK, [x0 + 0.13, y0 + 0.05, s * (z + 0.05)]);
  }
}

function buildTurret(): ModelLayers {
  const turret = layers();
  const t = turret.body;
  // corpo de faces planas: laterais quase a prumo, teto chato e a traseira chanfrada; o cesto blindado longo atrás
  convex(
    t,
    mirrored([
      [0.5, 0, 0.4],
      [0.4, 0, 0.56],
      [-0.62, 0, 0.56],
      [-0.66, 0, 0.46],
      [0.44, 0.3, 0.34],
      [0.34, 0.3, 0.52],
      [-0.6, 0.3, 0.52],
      [-0.64, 0.3, 0.42],
    ]),
    ARMOR,
  );
  convex(
    t,
    mirrored([
      [-0.58, 0.07, 0.5],
      [-0.98, 0.07, 0.44],
      [-1.04, 0.15, 0.42],
      [-0.58, 0.3, 0.5],
      [-1.02, 0.3, 0.42],
    ]),
    ARMOR,
  );
  // bochechas de blindagem dos dois lados do canhão, com a face da frente em ângulo
  for (const s of [-1, 1])
    convex(
      t,
      [
        [0.4, 0.02, s * 0.13],
        [0.4, 0.02, s * 0.565],
        [0.86, 0.02, s * 0.13],
        [0.7, 0.02, s * 0.565],
        [0.4, 0.28, s * 0.13],
        [0.4, 0.28, s * 0.55],
        [0.8, 0.28, s * 0.13],
        [0.65, 0.28, s * 0.55],
      ],
      ARMOR,
    );
  // mantelete entre as bochechas, com a seteira da metralhadora coaxial
  convex(
    t,
    mirrored([
      [0.5, 0.05, 0.12],
      [0.5, 0.25, 0.12],
      [0.8, 0.07, 0.11],
      [0.8, 0.23, 0.11],
      [0.85, 0.1, 0.08],
      [0.85, 0.2, 0.08],
    ]),
    ARMOR_DK,
  );
  box(t, 0.02, 0.035, 0.05, VOID, [0.855, 0.11, 0.05]);
  // mira do atirador em caixa (à direita), com as portas blindadas abertas
  crate(t, 0.24, 0.12, 0.17, 0.02, ARMOR_DK, [0.38, 0.36, -0.32]);
  turret.glass.box(0.012, 0.065, 0.12, '#ffffff', [0.502, 0.365, -0.32]);
  for (const dz of [-0.065, 0.065]) box(t, 0.012, 0.08, 0.05, ARMOR_DK, [0.51, 0.42, -0.32 + dz], [0, dz > 0 ? -0.6 : 0.6, 0]);
  // periscópio panorâmico do comandante (à esquerda, na frente da escotilha dele)
  cyl(t, 0.05, 0.06, 0.08, ARMOR_DK, [0.1, 0.34, 0.34], undefined, 8);
  crate(t, 0.15, 0.1, 0.14, 0.015, ARMOR_DK, [0.1, 0.43, 0.34]);
  turret.glass.box(0.012, 0.05, 0.1, '#ffffff', [0.177, 0.435, 0.34]);
  // escotilhas do comandante e do municiador
  cyl(t, 0.12, 0.125, 0.03, ARMOR_DK, [-0.26, 0.315, 0.26], undefined, 9);
  box(t, 0.04, 0.03, 0.08, STEEL, [-0.38, 0.32, 0.26]);
  cyl(t, 0.1, 0.105, 0.028, ARMOR_DK, [-0.3, 0.314, -0.22], undefined, 9);
  // estação de armas remota (atrás do periscópio do atirador): base, corpo, mira e a metralhadora com a caixa de munição
  cyl(t, 0.07, 0.08, 0.04, ARMOR_DK, [-0.02, 0.32, -0.3], undefined, 8);
  crate(t, 0.18, 0.09, 0.13, 0.014, ARMOR_DK, [-0.02, 0.385, -0.3]);
  box(t, 0.06, 0.05, 0.05, ARMOR_DK, [0.03, 0.45, -0.37]);
  turret.glass.box(0.01, 0.03, 0.035, '#ffffff', [0.062, 0.45, -0.37]);
  box(t, 0.18, 0.04, 0.04, GUN, [0.12, 0.39, -0.26]);
  cyl(t, 0.011, 0.011, 0.3, GUN, [0.35, 0.39, -0.26], ALONG_X, 6);
  box(t, 0.07, 0.06, 0.05, JERRY, [-0.02, 0.4, -0.215]);
  // fumígenos dos dois lados da frente e os cestos laterais (lona à esquerda, caixas à direita)
  for (const s of [-1, 1]) smokeBank(t, 0.3, 0.22, s * 0.565, s, 4, 0.35);
  sideRack(t, 1, -0.98, -0.16, 0.52, 0.06, 0.27, 'tarp');
  sideRack(t, -1, -0.98, -0.16, 0.52, 0.06, 0.27, 'crates');
  // filtro de ar no teto do cesto, antenas nas quinas de trás
  crate(t, 0.16, 0.05, 0.3, 0.012, ARMOR_DK, [-0.8, 0.325, 0]);
  if (fine()) for (let k = 0; k < 4; k++) box(t, 0.14, 0.008, 0.012, VOID, [-0.8, 0.352, -0.1 + k * 0.066]);
  antenna(t, -0.9, 0.32, 0.32, 0.85);
  antenna(t, -0.92, 0.32, -0.32, 0.6);
  if (fine()) {
    for (const s of [-1, 1]) {
      box(t, 0.28, 0.012, 0.012, STEEL, [0.16, 0.26, s * 0.545]);
      for (const x of [0.04, 0.28]) box(t, 0.012, 0.03, 0.012, STEEL, [x, 0.25, s * 0.54]);
    }
  }
  // cor da nação: faixa nas laterais (entre a bochecha e o cesto) e no teto do cesto, atravessada
  const slope = Math.atan2(0.04, 0.3);
  for (const s of [-1, 1]) turret.accent.box(0.4, 0.06, 0.012, '#ffffff', [0.12, 0.15, s * 0.548], [-s * slope, 0, 0]);
  turret.accent.box(0.07, 0.008, 0.62, '#ffffff', [-0.62, 0.302, 0]);
  return finishLayers(turret.build());
}

// ------------------------------------------------------------------ torre (Futuro Próximo)

function buildFutureTurret(): ModelLayers {
  const turret = layers();
  const t = turret.body;
  // corpo baixo e largo, laterais inclinadas
  convex(
    t,
    mirrored([
      [0.5, 0, 0.42],
      [0.4, 0, 0.6],
      [-0.64, 0, 0.6],
      [-0.7, 0, 0.5],
      [0.44, 0.27, 0.34],
      [0.32, 0.27, 0.54],
      [-0.62, 0.27, 0.54],
      [-0.68, 0.27, 0.44],
    ]),
    ARMOR,
  );
  convex(
    t,
    mirrored([
      [-0.6, 0.06, 0.52],
      [-1.0, 0.06, 0.46],
      [-1.06, 0.14, 0.44],
      [-0.6, 0.27, 0.52],
      [-1.04, 0.27, 0.44],
    ]),
    ARMOR,
  );
  // módulos em ponta de flecha na frente (a quina de fora bem recuada) e o mantelete estreito
  for (const s of [-1, 1]) {
    convex(
      t,
      [
        [0.36, 0.01, s * 0.13],
        [0.36, 0.01, s * 0.62],
        [1.0, 0.01, s * 0.14],
        [0.5, 0.01, s * 0.62],
        [0.36, 0.25, s * 0.13],
        [0.36, 0.25, s * 0.58],
        [0.92, 0.25, s * 0.14],
        [0.46, 0.25, s * 0.58],
      ],
      ARMOR,
    );
    // emendas dos módulos (a frente é feita de três blocos)
    for (const k of [0.33, 0.66]) {
      const x = 1.0 + (0.5 - 1.0) * k - 0.02;
      box(t, 0.012, 0.24, 0.02, ARMOR_DK, [x, 0.13, s * (0.14 + 0.48 * k)], [0, s * 0.83, 0]);
    }
  }
  convex(
    t,
    mirrored([
      [0.5, 0.05, 0.12],
      [0.5, 0.23, 0.12],
      [0.84, 0.07, 0.1],
      [0.84, 0.21, 0.1],
      [0.88, 0.1, 0.07],
      [0.88, 0.18, 0.07],
    ]),
    ARMOR_DK,
  );
  box(t, 0.02, 0.035, 0.05, VOID, [0.885, 0.1, 0.05]);
  // radares da proteção ativa nas quatro quinas do teto (chapas viradas para fora) e os lançadores dela nas laterais
  for (const s of [-1, 1])
    for (const [x, yaw] of [
      [0.32, 0.6],
      [-0.6, 2.4],
    ] as const) {
      crate(t, 0.06, 0.1, 0.16, 0.012, ARMOR_DK, [x, 0.33, s * 0.44], s * yaw);
      box(t, 0.008, 0.07, 0.12, STEEL, [x + Math.cos(s * yaw) * 0.032, 0.335, s * 0.44 - Math.sin(s * yaw) * 0.032], [0, s * yaw, 0]);
    }
  for (const s of [-1, 1]) {
    crate(t, 0.2, 0.09, 0.1, 0.012, ARMOR_DK, [-0.3, 0.2, s * 0.62]);
    for (let k = 0; k < 2; k++) cyl(t, 0.03, 0.03, 0.12, GUN, [-0.36 + k * 0.12, 0.27, s * 0.63], [s * 0.5, 0, 0], 6);
  }
  // mastro do periscópio panorâmico (a lente azul acende, `glow`) e a mira do atirador
  cyl(t, 0.035, 0.045, 0.24, ARMOR_DK, [0.06, 0.39, 0.07], undefined, 6);
  crate(t, 0.14, 0.11, 0.14, 0.015, ARMOR_DK, [0.06, 0.55, 0.07]);
  crate(t, 0.22, 0.11, 0.16, 0.02, ARMOR_DK, [0.36, 0.32, -0.3]);
  turret.glass.box(0.012, 0.06, 0.11, '#ffffff', [0.472, 0.325, -0.3]);
  // estação de armas remota maior (atrás, à direita): corpo, sensor e metralhadora
  cyl(t, 0.08, 0.09, 0.04, ARMOR_DK, [-0.24, 0.29, -0.22], undefined, 8);
  crate(t, 0.22, 0.11, 0.16, 0.015, ARMOR_DK, [-0.24, 0.365, -0.22]);
  crate(t, 0.08, 0.07, 0.08, 0.01, ARMOR_DK, [-0.2, 0.45, -0.32]);
  turret.glass.box(0.01, 0.035, 0.04, '#ffffff', [-0.158, 0.45, -0.32]);
  box(t, 0.2, 0.045, 0.045, GUN, [-0.06, 0.37, -0.16]);
  cyl(t, 0.012, 0.012, 0.32, GUN, [0.19, 0.37, -0.16], ALONG_X, 6);
  // escotilha do comandante
  cyl(t, 0.11, 0.115, 0.028, ARMOR_DK, [-0.3, 0.285, 0.22], undefined, 9);
  // grade de barras em volta do cesto (contra rojões) e a carga presa nela
  {
    const x0 = -1.18;
    for (const y of [0.06, 0.16, 0.26]) box(t, 0.018, 0.018, 1.02, STEEL, [x0, y, 0]);
    for (const s of [-1, 1]) {
      for (const y of [0.06, 0.16, 0.26]) box(t, 0.6, 0.018, 0.018, STEEL, [x0 + 0.3, y, s * 0.51]);
      for (const x of [x0, x0 + 0.3, x0 + 0.58]) box(t, 0.018, 0.22, 0.018, STEEL, [x, 0.16, s * 0.51]);
    }
    for (const z of [-0.25, 0.25]) box(t, 0.018, 0.22, 0.018, STEEL, [x0, 0.16, z]);
    crate(t, 0.12, 0.12, 0.3, 0.015, JERRY, [-1.11, 0.12, -0.2]);
    cyl(t, 0.055, 0.055, 0.36, CANVAS, [-1.12, 0.12, 0.2], ALONG_Z, 8);
  }
  antenna(t, -0.92, 0.29, 0.34, 0.8);
  antenna(t, -0.94, 0.29, -0.34, 0.55);
  // cor da nação: faixa nas laterais e no teto do cesto
  const slope = Math.atan2(0.06, 0.27);
  for (const s of [-1, 1]) turret.accent.box(0.3, 0.055, 0.012, '#ffffff', [0.05, 0.13, s * 0.578], [-s * slope, 0, 0]);
  turret.accent.box(0.07, 0.008, 0.66, '#ffffff', [-0.82, 0.272, 0]);
  return finishLayers(turret.build());
}

// ------------------------------------------------------------------ canhão

/**
 * Canhão longo de alma lisa: culatra, luva térmica em gomos com braçadeiras, evacuador de gases, a ponta lisa e o sensor
 * de referência da boca (caixinha em cima). No Futuro Próximo, maior e com a luva facetada (poucos lados).
 */
function buildGun(L: number, r: number, n: number): ModelLayers {
  const gun = layers();
  const g = gun.body;
  const k = r / 0.06;
  lathe(
    g,
    [
      [-0.08, 0.0],
      [-0.08, 0.09 * k],
      [0.3, 0.085 * k],
      [0.3, 0.07 * k],
      [0.62, 0.068 * k],
      [0.64, 0.075 * k],
      [0.68, 0.075 * k],
      [0.7, 0.067 * k],
      [0.98, 0.065 * k],
      [1.02, 0.088 * k],
      [1.06, 0.094 * k],
      [1.28, 0.094 * k],
      [1.34, 0.064 * k],
      [1.6, 0.062 * k],
      [1.62, 0.069 * k],
      [1.66, 0.069 * k],
      [1.68, 0.06 * k],
      [L - 0.12, 0.058 * k],
      [L - 0.1, 0.064 * k],
      [L, 0.064 * k],
      [L, 0.042 * k],
    ],
    ARMOR_DK,
    [0, 0, 0],
    n,
  );
  bore(g, L, 0.042 * k, 0.16, n);
  // sensor de referência da boca e o espelho na raiz
  box(g, 0.05, 0.03, 0.04, STEEL, [L - 0.16, 0.075 * k, 0]);
  box(g, 0.06, 0.035, 0.05, STEEL, [0.4, 0.09 * k, 0]);
  return finishLayers(gun.build());
}

// ------------------------------------------------------------------ montagem

export function pilotMbt(future = false): PilotVehicle {
  const d = DIMS[future ? 'future' : 'now'];
  const pivot: V3 = [-0.12, d.deck, 0];
  const gp: V3 = future ? [0.74, 0.14, 0] : [0.72, 0.15, 0];
  const L = future ? 2.4 : 2.18;
  const unit: PilotVehicle = {
    hull: buildHull(future),
    turret: future ? buildFutureTurret() : buildTurret(),
    turretPivot: pivot,
    muzzle: [gp[0] + L + 0.02, gp[1], 0],
    guns: [{ layers: buildGun(L, future ? 0.066 : 0.06, future ? 8 : 12), pivot: gp, elev: 0, muzzle: [L + 0.02, 0, 0], recoil: future ? 0.34 : 0.32 }],
    shot: 'apfsds',
    gear: { track: d.track },
  };
  if (future)
    unit.glow = [
      // lentes dos sensores da proteção ativa (as chapas da frente, viradas para fora) e a do periscópio
      ...[-1, 1].map((s) => ({
        at: [0.32 + Math.cos(s * 0.6) * 0.037, 0.335, s * 0.44 - Math.sin(s * 0.6) * 0.037] as V3,
        normal: [Math.cos(0.6), 0, -s * Math.sin(0.6)] as V3,
        r: 0.028,
        color: 'faction',
      })),
      { at: [0.133, 0.56, 0.07], normal: [1, 0, 0], r: 0.032, color: '#5ab4ff' },
    ];
  return unit;
}
