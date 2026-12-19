import { layers, type ModelLayers } from './kit.ts';
import type { V3 } from './soldierPrims.ts';
import {
  ALONG_X,
  ALONG_Z,
  ARMOR,
  ARMOR_DK,
  box,
  CANVAS,
  convex,
  crate,
  cyl,
  finishLayers,
  fine,
  GUN,
  JERRY,
  lathe,
  SPARE,
  STEEL,
  trackSpec,
  VOID,
  WOOD,
  wrapTrack,
  type PilotGear,
} from './vehicleKit.ts';

/**
 * Tanque-piloto (19/12, pedido do responsável pelo projeto: o padrão novo dos soldados levado aos veículos, com a
 * referência de forma de um tanque de verdade "levemente menos realista"). Desenho próprio, sem insígnia nem modelo real.
 *
 * O que muda em relação ao tanque anterior (os pontos de montagem são os mesmos: pivô da torre, boca do canhão, recuo,
 * rodas com o pivô no eixo e os elos animados da esteira):
 * - chapas facetadas: casco e torre são cascos convexos com chanfros (cada face pega a luz de um jeito) e o sombreamento
 *   é por face (`finishSoldierPart(..., { facet })`); cada chapa tem um tom levemente próprio e as de cima são um pouco
 *   mais claras (tinta queimada de sol), em cor chapada, sem textura;
 * - proporção pesada: casco baixo e largo com glacis inclinado, para-lamas que cobrem a esteira e saias laterais em
 *   painéis; torre angular em cunha com mantelete grosso, cesto traseiro e caixas laterais;
 * - trem de rolamento cheio: seis rodas duplas por lado com aro de borracha, disco e cubo, motriz dentada atrás, tensora
 *   na frente e a esteira em sapatas de verdade (ramo de baixo animado, a volta na motriz e na tensora em sapatas
 *   inclinadas), sem a faixa maciça de antes, então as rodas aparecem dentro da esteira;
 * - peças de uso: escotilhas, cúpula do comandante com blocos de visão e metralhadora, mira do atirador, lançadores de
 *   fumígenos, faróis com grade, grades do motor, escapes, galões, caixas de ferramenta, pá e picareta, cabo de reboque,
 *   sapatas de reserva no glacis e lona enrolada no cesto;
 * - camuflagem em manchas grandes nas chapas (`aCamo` com escala própria, `eraUnitCamoMaterial`): a mesma estampa dos
 *   soldados, no tamanho de um veículo;
 * - a cor da nação só como faixa (laterais da torre e uma faixa no teto, que se lê de cima na câmera do jogo).
 *
 * Referencial: frente = +x, cima = +y, z para os lados. Tanque ≈ 2,3 de comprimento (sem o canhão).
 * Orçamento: ~5–6 mil triângulos no detalhe padrão, como o anterior (rodagem ~2,8 mil); o miúdo extra (parafusos,
 * alças, grades) só no Alto e no Ultra (`fine`).
 */

// ------------------------------------------------------------------ medidas (as do tanque anterior)

/** Esteira (as rodas de apoio assentam nas sapatas; motriz atrás, tensora na frente). */
export const TANK_TRACK = trackSpec({ length: 2.3, z: 0.62, wheelR: 0.19, wheelXs: [-0.84, -0.5, -0.17, 0.17, 0.5, 0.84] });
const TZ = TANK_TRACK.z;
const TW = TANK_TRACK.width;

/** Pivô da torre (no casco), canhão (na torre). */
const TURRET_PIVOT: V3 = [-0.1, 0.68, 0];
const GUN_PIVOT: V3 = [0.6, 0.16, 0];
const GUN_LEN = 1.95;

// ------------------------------------------------------------------ casco

function buildHull(): ModelLayers {
  const hull = layers();
  const b = hull.body;
  // casco de baixo, entre as esteiras: nariz inclinado e traseira com chanfro
  {
    const pts: V3[] = [];
    for (const z of [-0.45, 0.45])
      for (const [x, y] of [
        [-1.12, 0.16],
        [0.96, 0.16],
        [1.22, 0.42],
        [1.22, 0.47],
        [-1.16, 0.47],
        [-1.16, 0.28],
      ] as const)
        pts.push([x, y, z]);
    convex(b, pts, ARMOR);
  }
  // casco de cima (sobre as esteiras): glacis longo, lateral reta, chanfro até o convés e quinas da frente cortadas
  {
    const pts: V3[] = [];
    const ring = (y: number, xf: number, xr: number, zw: number, cf: number, cr: number) => {
      for (const s of [-1, 1]) pts.push([xf, y, s * (zw - cf)], [xf - cf, y, s * zw], [xr + cr, y, s * zw], [xr, y, s * (zw - cr)]);
    };
    ring(0.47, 1.24, -1.17, 0.78, 0.1, 0.04);
    ring(0.62, 0.88, -1.15, 0.78, 0.08, 0.04);
    ring(0.68, 0.74, -1.1, 0.66, 0.06, 0.03);
    convex(b, pts, ARMOR);
  }
  // saias laterais em cinco painéis (cobrem o ramo de cima e o alto das rodas); o da frente com a quina cortada e
  // cada um levemente fora do prumo (uso)
  const panels = 5;
  const x0 = -1.08;
  const x1 = 1.14;
  const pw = (x1 - x0) / panels;
  for (const s of [-1, 1])
    for (let i = 0; i < panels; i++) {
      const a = x0 + i * pw + 0.012;
      const c = a + pw - 0.024;
      // cada painel levemente fora do prumo (a borda de baixo abre um pouco), para não parecer peça de molde
      const lean = (((i * 7 + (s > 0 ? 3 : 0)) % 5) - 2) * 0.006;
      const yTop = 0.5;
      const yBot = 0.33;
      const cut = i === panels - 1 ? 0.09 : 0.02;
      const pts: V3[] = [];
      for (const [zz, open] of [
        [0.785, 0],
        [0.81, 0],
        [0.785, Math.abs(lean)],
        [0.81, Math.abs(lean)],
      ] as const) {
        if (open === 0) pts.push([a, yTop, s * zz], [c, yTop, s * zz]);
        else pts.push([c, yBot + cut, s * (zz + open)], [c - cut, yBot, s * (zz + open)], [a + 0.02, yBot, s * (zz + open)], [a, yBot + 0.02, s * (zz + open)]);
      }
      convex(b, pts, ARMOR_DK);
      if (fine()) for (const bx of [a + 0.05, (a + c) / 2, c - 0.05]) box(b, 0.022, 0.022, 0.012, STEEL, [bx, yTop - 0.03, s * 0.816]);
    }
  // para-lamas da frente (dobrados para baixo, na frente da tensora) e de trás
  for (const s of [-1, 1]) {
    box(b, 0.12, 0.014, TW + 0.04, ARMOR_DK, [1.27, 0.43, s * TZ], [0, 0, -0.7]);
    box(b, 0.1, 0.014, TW + 0.04, ARMOR_DK, [-1.205, 0.435, s * TZ], [0, 0, 0.8]);
  }
  // esteira: a volta em sapatas na tensora (frente) e na motriz (atrás), com a rampa até o ramo de baixo
  for (const s of [-1, 1]) wrapTrack(b, TANK_TRACK, s * TZ);
  // sapatas de reserva no glacis (duas fileiras de três)
  {
    const ang = Math.atan2(0.21, -0.5);
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    for (const s of [-1, 1])
      for (let k = 0; k < 3; k++) {
        const t = 0.1 + k * 0.085;
        const x = 1.24 + dx * t + 0.387 * 0.02;
        const y = 0.47 + dy * t + 0.922 * 0.02;
        box(b, 0.072, 0.022, 0.26, SPARE, [x, y, s * 0.3], [0, 0, ang - Math.PI]);
        if (fine()) box(b, 0.02, 0.03, 0.04, SPARE, [x, y + 0.012, s * 0.3], [0, 0, ang - Math.PI]);
      }
  }
  // ganchos de reboque na frente e atrás
  for (const s of [-1, 1]) {
    box(b, 0.06, 0.05, 0.05, STEEL, [1.23, 0.34, s * 0.3]);
    box(b, 0.06, 0.05, 0.05, STEEL, [-1.19, 0.32, s * 0.3]);
  }
  // faróis com grade nas quinas do glacis
  for (const s of [-1, 1]) {
    const x = 0.98;
    const y = 0.62;
    const z = s * 0.6;
    box(b, 0.08, 0.07, 0.1, ARMOR_DK, [x, y, z]);
    hull.glass.box(0.012, 0.05, 0.07, '#ffffff', [x + 0.045, y, z]);
    box(b, 0.012, 0.012, 0.12, STEEL, [x + 0.07, y + 0.045, z]);
    box(b, 0.07, 0.012, 0.012, STEEL, [x + 0.035, y + 0.045, z + s * 0.055]);
    if (fine()) box(b, 0.012, 0.07, 0.012, STEEL, [x + 0.07, y + 0.01, z]);
  }
  // escotilha do motorista e periscópios (no convés, à frente da torre)
  crate(b, 0.22, 0.035, 0.24, 0.012, ARMOR_DK, [0.6, 0.695, 0.16]);
  for (const dz of [0.08, 0.16, 0.24]) {
    box(b, 0.04, 0.035, 0.05, ARMOR_DK, [0.73, 0.69, dz]);
    hull.glass.box(0.01, 0.022, 0.04, '#ffffff', [0.752, 0.692, dz]);
  }
  // convés do motor: duas grades (fundo escuro e lâminas) e a tampa do meio
  for (const s of [-1, 1]) {
    const z = s * 0.3;
    box(b, 0.5, 0.01, 0.26, VOID, [-0.78, 0.682, z]);
    for (let k = 0; k < 5; k++) box(b, 0.5, 0.014, 0.03, ARMOR_DK, [-0.78, 0.69, z - 0.1 + k * 0.05]);
    box(b, 0.54, 0.02, 0.018, ARMOR_DK, [-0.78, 0.69, z + 0.135]);
    box(b, 0.54, 0.02, 0.018, ARMOR_DK, [-0.78, 0.69, z - 0.135]);
  }
  crate(b, 0.16, 0.03, 0.24, 0.01, ARMOR_DK, [-0.4, 0.69, 0]);
  // traseira: escapes com grade, lanternas e os galões nos para-lamas de trás
  for (const s of [-1, 1]) {
    box(b, 0.05, 0.11, 0.22, VOID, [-1.17, 0.56, s * 0.44]);
    for (let k = 0; k < 3; k++) box(b, 0.02, 0.016, 0.22, ARMOR_DK, [-1.195, 0.525 + k * 0.035, s * 0.44]);
    hull.glass.box(0.012, 0.03, 0.05, '#ffffff', [-1.18, 0.6, s * 0.68]);
    for (const dx of [0, 0.085]) {
      crate(b, 0.075, 0.15, 0.11, 0.012, JERRY, [-1.0 + dx, 0.755, s * 0.6]);
      box(b, 0.04, 0.02, 0.012, JERRY, [-1.0 + dx, 0.84, s * 0.6]);
    }
  }
  // caixas de ferramenta no chanfro do convés (fora do giro da torre) e as ferramentas
  for (const s of [-1, 1]) for (const x of [0.38, -0.62]) crate(b, 0.3, 0.07, 0.1, 0.012, ARMOR_DK, [x, 0.655, s * 0.72]);
  // pá e picareta à esquerda (+z), cabo de reboque à direita
  box(b, 0.62, 0.022, 0.026, WOOD, [-0.12, 0.66, 0.73]);
  box(b, 0.12, 0.01, 0.08, STEEL, [0.22, 0.66, 0.73]);
  box(b, 0.5, 0.022, 0.024, WOOD, [-0.14, 0.645, 0.765]);
  box(b, 0.025, 0.02, 0.1, STEEL, [-0.4, 0.645, 0.765]);
  for (const dz of [0, 0.03]) cyl(b, 0.012, 0.012, 1.1, STEEL, [-0.12, 0.638 + dz * 0.4, -0.74 - dz], ALONG_X, 5);
  for (const x of [-0.68, 0.44]) box(b, 0.04, 0.05, 0.07, STEEL, [x, 0.645, -0.755]);
  if (fine()) {
    // alças de subir e olhais no convés
    for (const s of [-1, 1]) {
      box(b, 0.12, 0.012, 0.012, STEEL, [0.86, 0.68, s * 0.5]);
      box(b, 0.012, 0.03, 0.012, STEEL, [0.8, 0.67, s * 0.5]);
      box(b, 0.012, 0.03, 0.012, STEEL, [0.92, 0.67, s * 0.5]);
    }
  }
  // cor da nação: faixa na chapa de trás
  hull.accent.box(0.012, 0.05, 0.5, '#ffffff', [-1.172, 0.6, 0]);
  return finishLayers(hull.build());
}

// ------------------------------------------------------------------ torre

function buildTurret(): ModelLayers {
  const turret = layers();
  const t = turret.body;
  // torre soldada em cunha: base larga, teto menor, frente em ponta e traseira (cesto do motor da torre) chanfrada
  {
    const pts: V3[] = [];
    for (const s of [-1, 1]) {
      pts.push([0.52, 0.0, s * 0.3], [0.34, 0.0, s * 0.5], [-0.56, 0.0, s * 0.5], [-0.68, 0.0, s * 0.36]);
      pts.push([0.42, 0.3, s * 0.2], [0.26, 0.3, s * 0.42], [-0.54, 0.3, s * 0.42], [-0.64, 0.3, s * 0.3]);
    }
    convex(t, pts, ARMOR);
  }
  // mantelete grosso com a face da frente chanfrada e a seteira da metralhadora coaxial
  {
    const pts: V3[] = [];
    for (const s of [-1, 1]) {
      pts.push([0.42, 0.04, s * 0.19], [0.42, 0.28, s * 0.19]);
      pts.push([0.6, 0.06, s * 0.17], [0.6, 0.26, s * 0.17]);
      pts.push([0.66, 0.09, s * 0.13], [0.66, 0.23, s * 0.13]);
    }
    convex(t, pts, ARMOR_DK);
    box(t, 0.02, 0.035, 0.05, VOID, [0.665, 0.12, 0.1]);
  }
  // mira do atirador (frente, à direita) com capuz
  crate(t, 0.18, 0.12, 0.13, 0.015, ARMOR_DK, [0.2, 0.36, -0.24]);
  turret.glass.box(0.012, 0.06, 0.09, '#ffffff', [0.292, 0.36, -0.24]);
  box(t, 0.06, 0.012, 0.14, ARMOR_DK, [0.29, 0.42, -0.24], [0, 0, -0.25]);
  // cúpula do comandante (atrás, à esquerda): base, blocos de visão, tampa e metralhadora no pino
  {
    const cx = -0.22;
    const cz = 0.2;
    cyl(t, 0.13, 0.14, 0.08, ARMOR_DK, [cx, 0.34, cz], undefined, 10);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.3;
      turret.glass.box(0.012, 0.035, 0.06, '#ffffff', [cx + Math.cos(a) * 0.135, 0.355, cz - Math.sin(a) * 0.135], [0, a, 0]);
    }
    cyl(t, 0.115, 0.12, 0.03, ARMOR_DK, [cx, 0.395, cz], undefined, 10);
    box(t, 0.03, 0.03, 0.06, STEEL, [cx - 0.12, 0.4, cz]);
    cyl(t, 0.012, 0.012, 0.1, STEEL, [cx + 0.1, 0.43, cz - 0.1], undefined, 5);
    box(t, 0.16, 0.05, 0.05, GUN, [cx + 0.14, 0.49, cz - 0.1]);
    cyl(t, 0.011, 0.011, 0.3, GUN, [cx + 0.36, 0.495, cz - 0.1], ALONG_X, 6);
    box(t, 0.06, 0.05, 0.07, JERRY, [cx + 0.12, 0.46, cz - 0.16]);
  }
  // escotilha do municiador (atrás, à direita)
  cyl(t, 0.1, 0.105, 0.028, ARMOR_DK, [-0.24, 0.315, -0.2], undefined, 9);
  box(t, 0.04, 0.03, 0.08, STEEL, [-0.34, 0.32, -0.2]);
  // lançadores de fumígenos em leque dos dois lados da frente
  for (const s of [-1, 1]) {
    box(t, 0.08, 0.04, 0.14, ARMOR_DK, [0.26, 0.24, s * 0.43], [0, s * 0.5, 0]);
    for (let k = 0; k < 3; k++) cyl(t, 0.024, 0.024, 0.12, GUN, [0.3 - k * 0.04, 0.29, s * (0.4 + k * 0.035)], [s * 0.55, s * 0.5, -0.75], 6);
  }
  // caixas laterais (atrás) com a faixa da nação e o cesto traseiro com a lona enrolada, uma caixa e dois galões
  for (const s of [-1, 1]) {
    const pts: V3[] = [];
    for (const [x, y, z] of [
      [-0.06, 0.06, 0.47],
      [-0.06, 0.24, 0.44],
      [-0.5, 0.06, 0.47],
      [-0.5, 0.24, 0.44],
      [-0.06, 0.07, 0.57],
      [-0.06, 0.22, 0.56],
      [-0.5, 0.07, 0.57],
      [-0.5, 0.22, 0.56],
      [-0.02, 0.15, 0.5],
    ] as const)
      pts.push([x, y, s * z]);
    convex(t, pts, ARMOR_DK);
    turret.accent.box(0.4, 0.05, 0.012, '#ffffff', [-0.28, 0.15, s * 0.572], [s * -0.06, 0, 0]);
  }
  {
    const x0 = -0.68;
    const x1 = -0.95;
    const xm = (x0 + x1) / 2;
    box(t, x0 - x1, 0.012, 0.82, STEEL, [xm, 0.06, 0]);
    box(t, 0.014, 0.014, 0.82, STEEL, [x1, 0.24, 0]);
    box(t, 0.014, 0.014, 0.82, STEEL, [x1, 0.15, 0]);
    for (const s of [-1, 1]) {
      box(t, x0 - x1, 0.014, 0.014, STEEL, [xm, 0.24, s * 0.41]);
      box(t, 0.014, 0.18, 0.014, STEEL, [x1, 0.15, s * 0.41]);
    }
    box(t, 0.014, 0.18, 0.014, STEEL, [x1, 0.15, 0]);
    cyl(t, 0.065, 0.065, 0.46, CANVAS, [-0.78, 0.13, 0.12], ALONG_Z, 8);
    crate(t, 0.16, 0.1, 0.2, 0.012, JERRY, [-0.82, 0.12, -0.24]);
    for (const dz of [0, 0.09]) crate(t, 0.11, 0.15, 0.075, 0.012, JERRY, [-0.88, 0.14, -0.04 - dz], Math.PI / 2);
  }
  // antenas na traseira do teto
  for (const [x, z, h] of [
    [-0.5, 0.3, 0.85],
    [-0.52, -0.32, 0.6],
  ] as const) {
    box(t, 0.04, 0.04, 0.04, STEEL, [x, 0.32, z]);
    cyl(t, 0.007, 0.007, h, GUN, [x, 0.32 + h / 2, z], [0, 0, -0.06], 4);
  }
  if (fine()) {
    // alças de mão nas laterais e na frente do teto
    for (const s of [-1, 1]) {
      box(t, 0.3, 0.012, 0.012, STEEL, [0.02, 0.26, s * 0.45]);
      for (const x of [-0.12, 0.16]) box(t, 0.012, 0.03, 0.012, STEEL, [x, 0.25, s * 0.44]);
    }
    box(t, 0.012, 0.012, 0.18, STEEL, [0.38, 0.31, 0.1]);
  }
  // cor da nação: faixa no teto, atravessada (lê de cima, na câmera do jogo)
  turret.accent.box(0.07, 0.008, 0.62, '#ffffff', [-0.46, 0.302, 0]);
  return finishLayers(turret.build());
}

// ------------------------------------------------------------------ canhão

/**
 * Canhão torneado: culatra, luva térmica com braçadeiras, evacuador de gases e o freio de boca de duas câmaras (as
 * janelas dos lados escuras), com a alma aberta na ponta.
 */
function buildGun(): ModelLayers {
  const gun = layers();
  const g = gun.body;
  const L = GUN_LEN;
  lathe(
    g,
    [
      [-0.06, 0.0],
      [-0.06, 0.085],
      [0.28, 0.08],
      [0.28, 0.066],
      [0.66, 0.064],
      [0.68, 0.072],
      [0.73, 0.072],
      [0.75, 0.063],
      [0.96, 0.061],
      [1.0, 0.086],
      [1.04, 0.092],
      [1.24, 0.092],
      [1.3, 0.061],
      [1.54, 0.058],
      [1.56, 0.066],
      [1.6, 0.066],
      [1.62, 0.057],
      [L - 0.2, 0.055],
      [L - 0.2, 0.084],
      [L - 0.13, 0.084],
      [L - 0.13, 0.058],
      [L - 0.09, 0.058],
      [L - 0.09, 0.084],
      [L, 0.084],
      [L, 0.04],
    ],
    ARMOR_DK,
    [0, 0, 0],
    12,
  );
  // janelas do freio de boca (dos dois lados) e a alma: parede de dentro escura e o fundo preto (de frente se vê o furo,
  // não um disco pintado)
  for (const s of [-1, 1]) box(g, 0.05, 0.07, 0.012, VOID, [L - 0.165, 0, s * 0.083]);
  for (const s of [-1, 1]) box(g, 0.05, 0.07, 0.012, VOID, [L - 0.045, 0, s * 0.083]);
  lathe(
    g,
    [
      [L, 0.04],
      [L - 0.16, 0.04],
      [L - 0.16, 0.0],
    ],
    VOID,
    [0, 0, 0],
    12,
  );
  return finishLayers(gun.build());
}

// ------------------------------------------------------------------ montagem

export interface PilotTank {
  hull: ModelLayers;
  turret: ModelLayers;
  turretPivot: V3;
  muzzle: V3;
  guns: { layers: ModelLayers; pivot: V3; elev: number; muzzle: V3; recoil: number }[];
  shot: 'apfsds';
  gear: PilotGear;
}

export function pilotTank(): PilotTank {
  return {
    hull: buildHull(),
    turret: buildTurret(),
    turretPivot: [...TURRET_PIVOT],
    muzzle: [GUN_PIVOT[0] + GUN_LEN + 0.02, GUN_PIVOT[1], 0],
    guns: [{ layers: buildGun(), pivot: [...GUN_PIVOT], elev: 0, muzzle: [GUN_LEN + 0.02, 0, 0], recoil: 0.32 }],
    shot: 'apfsds',
    gear: { track: TANK_TRACK },
  };
}
