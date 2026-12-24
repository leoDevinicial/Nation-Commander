import * as THREE from 'three';
import type { BuildingModel, ModelAnim } from './buildingModels.ts';
import { bar, hipRoof, truck } from './epochBarracks.ts';
import { crate } from './epochFactory.ts';
import { balcony, chimney, disc, dormer, IRON, opening, put, type Face, type V3, type Wall } from './epochHomeKit.ts';
import { layers, type PartBuilder } from './kit.ts';
import { buildUniversity } from './production.ts';

/**
 * Torre de Vigilância, Centro de Pesquisa, Prefeitura e Hospital da Grande Guerra (23/12, `docs/ARQUITETURA_EPOCA.md`):
 * os mesmos para todos os países, só a cor da nação muda, no terreno do jogo normal. Sem símbolo, letreiro ou número;
 * o Hospital nunca leva a cruz vermelha (emblema protegido pelas Convenções de Genebra), só a faixa da nação.
 */
const DARK = '#2c2825';
const WOOD = '#7d6248';
const WOOD_DARK = '#574332';
const WOOD_LIGHT = '#98805f';
const SLATE = '#5d6163';
const SLATE_DARK = '#484b4d';
const GRAVEL = '#9a8f79';
const GRASS = '#6d7350';
const HEDGE = '#4f5a3b';
const WHITE = '#d6cdb8';
const SAND = '#a3946f';

export const wall = (x: number, z: number, face: Face): Wall => ({ x, z, face });

/** Galpão de duas águas com a cumeeira ao longo de z: paredes, empenas e as duas abas do telhado. Devolve a altura do cume. */
export function hallZ(b: PartBuilder, x: number, z: number, y: number, w: number, d: number, h: number, rise: number, c: { wall: string; roof: string; seam: string }, over = 0.09): number {
  b.side(
    [
      [-w / 2, 0],
      [w / 2, 0],
      [w / 2, h],
      [0, h + rise],
      [-w / 2, h],
    ],
    d,
    c.wall,
    [x, y, z],
  );
  const ang = Math.atan2(rise, w / 2);
  const slope = Math.hypot(rise, w / 2);
  for (const s of [-1, 1]) {
    const at = (up: number): V3 => [x + s * (w / 4 + over * 0.4 * Math.cos(ang) + up * Math.sin(ang)), y + h + rise / 2 - over * 0.4 * Math.sin(ang) + up * Math.cos(ang), z];
    b.box(slope + over, 0.045, d + 0.1, c.roof, at(0.02), [0, 0, -s * ang]);
    const n = Math.round(d / 0.42);
    for (let i = 0; i < n; i++) {
      const p = at(0.048);
      b.box(slope + over, 0.014, 0.02, c.seam, [p[0], p[1], z - d / 2 + ((i + 0.5) * d) / n], [0, 0, -s * ang]);
    }
  }
  b.box(0.08, 0.05, d + 0.12, c.seam, [x, y + h + rise + 0.045, z]);
  return y + h + rise;
}

/** Escada de mão entre dois pontos; `side` é a direção da largura (0 = x, 1 = z). */
function ladder(b: PartBuilder, p: V3, q: V3, side: 0 | 1, rungs: number): void {
  const o = (v: V3, s: number): V3 => (side ? [v[0], v[1], v[2] + s * 0.11] : [v[0] + s * 0.11, v[1], v[2]]);
  for (const s of [-1, 1]) bar(b, o(p, s), o(q, s), 0.034, WOOD_LIGHT);
  for (let i = 1; i <= rungs; i++) {
    const t = i / (rungs + 1);
    const m: V3 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    bar(b, o(m, -1), o(m, 1), 0.028, WOOD_LIGHT);
  }
}

export function sacks(b: PartBuilder, x: number, y: number, z: number, n: number, rows: number, turn = 0): void {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < n - (r % 2); i++) {
      const u = (i - (n - 1 - (r % 2)) / 2) * 0.2;
      b.box(0.19, 0.08, 0.13, (i + r) % 2 ? SAND : '#91835f', [x + u * c, y + 0.04 + r * 0.08, z - u * s], [0, turn, 0]);
    }
}

export function lamp(b: PartBuilder, g: PartBuilder, x: number, z: number, y: number): void {
  b.cyl(0.05, 0.065, 0.1, IRON, [x, y + 0.05, z], undefined, 6);
  b.cyl(0.016, 0.026, 0.62, IRON, [x, y + 0.38, z], undefined, 5);
  g.box(0.085, 0.12, 0.085, '#ffffff', [x, y + 0.75, z]);
  b.box(0.115, 0.03, 0.115, IRON, [x, y + 0.82, z]);
}

export function bench(b: PartBuilder, x: number, z: number, y: number, turn: number): void {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  b.box(0.36, 0.025, 0.11, WOOD, [x, y + 0.11, z], [0, turn, 0]);
  b.box(0.36, 0.1, 0.02, WOOD, [x - 0.06 * s, y + 0.19, z - 0.06 * c], [0, turn, 0]);
  for (const k of [-0.13, 0.13]) b.box(0.025, 0.1, 0.1, IRON, [x + k * c, y + 0.05, z - k * s], [0, turn, 0]);
}

export function tree(b: PartBuilder, x: number, z: number, y: number, h: number): void {
  b.cyl(0.03, 0.045, h * 0.5, WOOD_DARK, [x, y + h * 0.25, z], undefined, 5);
  b.sphere(h * 0.27, '#5b663f', [x, y + h * 0.66, z], [1, 1.1, 1], 6);
  b.sphere(h * 0.19, '#667147', [x + h * 0.1, y + h * 0.84, z + h * 0.06], undefined, 6);
}

/** Flâmula lisa na ponta de um mastro. */
export function pennant(b: PartBuilder, a: PartBuilder, x: number, y: number, z: number, h: number): void {
  b.cyl(0.012, 0.022, h, IRON, [x, y + h / 2, z], undefined, 5);
  b.sphere(0.03, IRON, [x, y + h + 0.01, z], undefined, 5);
  a.side(
    [
      [0, 0.24],
      [0.46, 0.12],
      [0, 0],
    ],
    0.014,
    '#ffffff',
    [x + 0.015, y + h - 0.27, z],
  );
}

/**
 * Torre de Vigilância: postes de tronco, três plataformas desencontradas com guarda-corpo de varas e escadas de mão (posto
 * de La Fère, foto H13134 do Australian War Memorial) e a cabine de tábuas aberta no alto (Bazentin Wood, P01835.058).
 */
export function epochTower(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a } = l;
  const d = small.body;
  const TOP = 3.0;
  const C4 = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  const r = (y: number) => 0.62 - 0.2 * (y / TOP);
  const at = (i: number, y: number): V3 => [C4[i % 4]![0] * r(y), y, C4[i % 4]![1] * r(y)];
  // chão batido e os pés dos postes calçados com pedra
  b.cyl(0.92, 0.97, 0.07, '#857860', [0, 0.035, 0], undefined, 9);
  for (let i = 0; i < 4; i++) {
    const [p, q] = [at(i, 0), at(i, TOP + 0.02)];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize()));
    b.cyl(0.052, 0.078, len, i % 2 ? WOOD : '#735a42', [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], [e.x, e.y, e.z], 6);
    b.cyl(0.13, 0.17, 0.14, '#7d7566', [p[0], 0.08, p[2]], undefined, 6);
    // uma só escora por vão, trocando de lado a cada lance: madeira aproveitada, sem X de fábrica
    for (const [y0, y1] of [
      [0.2, 1.0],
      [1.12, 1.95],
      [2.05, 2.9],
    ] as const) {
      const k = (i + (y0 > 1 && y0 < 2 ? 1 : 0)) % 2;
      bar(b, at(i + k, y0), at(i + 1 - k, y1), 0.042, WOOD_DARK);
    }
    for (const y of [1.02, 1.98]) bar(b, at(i, y), at(i + 1, y), 0.055, WOOD_DARK);
  }
  // plataformas de passagem: pranchas soltas, cada uma saindo para um lado
  const deck = (y: number, dx: number, dz: number, w: number, dep: number) => {
    const n = 5;
    for (let i = 0; i < n; i++) b.box(w + (i % 2 ? 0.07 : -0.02), 0.04, dep / n - 0.012, i % 2 ? WOOD : WOOD_LIGHT, [dx, y + 0.03, dz - dep / 2 + ((i + 0.5) * dep) / n]);
  };
  const rail = (pts: readonly (readonly [number, number])[], y: number) => {
    pts.forEach((p, i) => {
      bar(d, [p[0], y, p[1]], [p[0], y + 0.36, p[1]], 0.036, WOOD_DARK);
      const q = pts[i + 1];
      if (q) for (const h of [0.18, 0.34]) bar(d, [p[0], y + h, p[1]], [q[0], y + h, q[1]], 0.03, WOOD);
    });
  };
  deck(1.02, 0.2, 0, 1.24, 0.98);
  rail([[0.8, -0.46], [0.8, 0.46], [-0.1, 0.46]], 1.06);
  deck(1.98, -0.2, 0, 1.18, 0.9);
  rail([[-0.77, 0.42], [-0.77, -0.42], [0.1, -0.42]], 2.02);
  // cabine: piso, paredes de tábua até o peito, faixa da nação, esteios e o teto de tábuas com caimento
  const y = TOP;
  b.box(1.2, 0.07, 1.2, WOOD_DARK, [0, y + 0.035, 0]);
  for (let f = 0; f < 4; f++) {
    const ang = (f * Math.PI) / 2;
    const [nx, nz] = [Math.round(Math.sin(ang)), Math.round(Math.cos(ang))];
    for (let i = 0; i < 6; i++) {
      const u = (i - 2.5) * 0.187;
      const h = 0.36 + ((i * 7 + f * 3) % 4) * 0.012;
      b.box(0.175, h, 0.035, (i + f) % 3 ? WOOD : WOOD_LIGHT, [nx * 0.55 + nz * u, y + 0.07 + h / 2, nz * 0.55 - nx * u], [0, ang, 0]);
    }
    a.box(1.15, 0.085, 0.02, '#ffffff', [nx * 0.578, y + 0.33, nz * 0.578], [0, ang, 0]);
    b.box(0.06, f === 1 || f === 2 ? 0.86 : 0.94, 0.06, WOOD_DARK, [C4[f]![0] * 0.53, y + 0.5, C4[f]![1] * 0.53]);
  }
  const pitch = 0.11;
  for (let i = 0; i < 7; i++) b.box(0.205, 0.035, 1.46, i % 2 ? '#6d6455' : '#7b7060', [(i - 3) * 0.2, y + 1.0 + (i % 2) * 0.012, 0.04], [pitch, 0, 0]);
  for (const z of [-0.5, 0.52]) b.box(1.42, 0.045, 0.045, WOOD_DARK, [0, y + 0.965 - z * pitch, z]);
  // metralhadora num reparo de ferro, atrás da parede da frente
  b.cyl(0.018, 0.026, 0.3, IRON, [0, y + 0.42, 0.34], undefined, 5);
  b.box(0.07, 0.09, 0.24, IRON, [0, y + 0.6, 0.34]);
  b.cyl(0.036, 0.036, 0.4, '#4a5043', [0, y + 0.61, 0.62], [Math.PI / 2, 0, 0], 7);
  // luneta de tripé, de lado
  b.cyl(0.02, 0.028, 0.3, '#7d6a45', [-0.42, y + 0.6, 0.1], [0, 0, 1.4], 6);
  bar(b, [-0.36, y + 0.07, 0.1], [-0.4, y + 0.58, 0.1], 0.03, WOOD_DARK);
  // escadas de mão, uma por lance, em lados trocados
  ladder(b, [0.99, 0.05, 0.12], [0.66, 1.3, 0.12], 1, 5);
  ladder(b, [0.3, 1.06, 0.62], [-0.12, 2.24, 0.56], 0, 5);
  ladder(b, [-0.62, 2.02, -0.2], [-0.64, 3.36, -0.2], 1, 6);
  // pé da torre: sacos de areia, caixa e o telefone de campanha
  sacks(d, -0.2, 0.06, 0.86, 4, 3);
  crate(d, -0.68, -0.72, 0.26, 0.06, 0.2);
  d.box(0.13, 0.17, 0.09, WOOD_DARK, [0.56, 0.72, 0.66]);
  bar(d, [0.53, 0.78, 0.62], [0.46, y, 0.5], 0.012, DARK);
  // melhorias: 3 sacos de areia na cabine, 6 lanterna de sinais e mais abrigo no chão, 9 mastro com flâmula lisa
  if (level >= 3) for (const s of [-1, 1]) sacks(b, s * 0.36, y + 0.42, 0.55, 2, 2);
  if (level >= 6) {
    b.cyl(0.1, 0.075, 0.13, IRON, [0.45, y + 0.6, 0.62], [Math.PI / 2, 0, 0], 8);
    l.glass.cyl(0.085, 0.085, 0.015, '#ffffff', [0.45, y + 0.6, 0.69], [Math.PI / 2, 0, 0], 8);
    b.box(0.04, 0.2, 0.05, IRON, [0.45, y + 0.48, 0.56]);
    sacks(d, 0.62, 0.06, -0.78, 3, 3, 0.5);
  }
  if (level >= 9) pennant(b, a, -0.5, y + 0.98, -0.45, 0.72);
  return { base: l.build(), detail: small.build(), moving: null, height: level >= 9 ? 4.8 : 4.25, tone: 'epoch' };
}

/**
 * Centro de Pesquisa Militar: o prédio do túnel de vento de Farnborough (planejado em 1916) como referência — tijolo
 * amarelo, pilastras de tijolo marrom e a empena em frontão. O duto do túnel aparece do lado de fora para o prédio
 * ser reconhecido de longe (no de verdade ele fica dentro), com a hélice girando.
 */
export function epochResearch(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const G = 0.1;
  const YB = '#ae9a70';
  const BB = '#7b553d';
  const TRIM = '#c4b48f';
  b.box(3.94, G, 3.94, GRAVEL, [0, G / 2, 0]);
  // pavilhão dos ensaios
  const [x, z, w, dep, h, rise] = [-0.72, -0.42, 2.1, 2.72, 1.34, 0.62];
  b.box(w + 0.1, 0.16, dep + 0.1, '#80776a', [x, G + 0.08, z]);
  const top = hallZ(b, x, z, G, w, dep, h, rise, { wall: YB, roof: SLATE, seam: SLATE_DARK });
  const F = wall(x, z + dep / 2, '+z');
  const R = wall(x, z - dep / 2, '-z');
  const E = wall(x + w / 2, z, '+x');
  const O = wall(x - w / 2, z, '-x');
  const ang = Math.atan2(rise, w / 2);
  for (const f of [F, R]) {
    for (const u of [-0.99, -0.36, 0.36, 0.99]) put(b, f, u, G + h / 2, 0.03, 0.15, h, 0.07, BB);
    put(b, f, 0, G + h, 0.045, w + 0.14, 0.09, 0.1, BB);
    // frontão: as duas abas em relevo e o óculo de ventilação
    for (const s of [-1, 1]) put(b, f, s * (w / 4), G + h + rise / 2 - 0.03, 0.045, Math.hypot(rise, w / 2), 0.09, 0.1, BB, -s * ang);
  }
  for (const [r, c, o] of [
    [0.17, TRIM, 0.02],
    [0.125, DARK, 0.045],
  ] as const)
    b.cyl(r, r, 0.05, c, [x, G + h + 0.27, F.z + o], [Math.PI / 2, 0, 0], 10);
  for (const k of [-0.05, 0, 0.05]) put(b, F, 0, G + h + 0.27 + k, 0.075, 0.2, 0.016, 0.012, TRIM);
  a.box(w * 0.98, 0.07, 0.02, '#ffffff', [x, G + h - 0.09, F.z + 0.075]);
  // porta alta de correr no centro e janelas em arco
  put(b, F, 0, G + 0.44, 0.02, 0.56, 0.88, 0.05, TRIM);
  for (const s of [-1, 1]) {
    put(b, F, s * 0.115, G + 0.41, 0.035, 0.22, 0.8, 0.05, '#5a4a38');
    put(g, F, s * 0.115, G + 0.62, 0.052, 0.13, 0.2, 0.02, '#ffffff');
  }
  for (const u of [-0.68, 0.68]) opening(l, F, u, G + 0.68, 0.3, 0.58, 'arch', TRIM, BB);
  for (const [f, open] of [
    [O, true],
    [E, false],
  ] as const) {
    for (let i = 0; i < 6; i++) put(b, f, -1.3 + i * 0.52, G + h / 2, 0.025, 0.12, h, 0.06, BB);
    for (let i = 0; i < 5; i++) if (open || i < 2) opening(l, f, -1.04 + i * 0.52, G + 0.72, 0.24, 0.56, 'arch', TRIM, BB, !open);
    put(b, f, 0, G + h - 0.03, 0.04, dep, 0.07, 0.09, BB);
  }
  for (const u of [-0.68, 0, 0.68]) opening(l, R, u, G + 0.72, 0.28, 0.56, 'none', TRIM, BB, true);
  // lanternim: ventila e ilumina o salão
  b.box(0.42, 0.2, 1.7, BB, [x, top + 0.02, z]);
  for (const s of [-1, 1]) g.box(0.015, 0.12, 1.56, '#ffffff', [x + s * 0.215, top + 0.05, z]);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.box(0.02, 0.14, 0.035, TRIM, [x + s * 0.218, top + 0.05, z - 0.75 + i * 0.3]);
  b.gable(1.82, 0.58, 0.15, SLATE_DARK, [x, top + 0.12, z], Math.PI / 2);
  // laboratório baixo, à direita e atrás
  const [ax, az, aw, ad, ah] = [1.08, -1.12, 1.5, 1.3, 0.92];
  b.box(aw, ah, ad, YB, [ax, G + ah / 2, az]);
  b.box(aw + 0.06, 0.12, ad + 0.06, '#80776a', [ax, G + 0.06, az]);
  b.box(aw + 0.08, 0.09, ad + 0.08, BB, [ax, G + ah, az]);
  b.box(aw - 0.12, 0.03, ad - 0.12, SLATE, [ax, G + ah + 0.05, az]);
  a.box(aw + 0.02, 0.06, ad + 0.02, '#ffffff', [ax, G + ah - 0.09, az]);
  const L1 = wall(ax, az + ad / 2, '+z');
  const L2 = wall(ax + aw / 2, az, '+x');
  opening(l, L1, 0.52, G + 0.5, 0.26, 0.42, 'flat', TRIM, BB);
  opening(l, L1, -0.52, G + 0.5, 0.26, 0.42, 'flat', TRIM, BB);
  for (const u of [-0.38, 0, 0.38]) opening(l, L2, u, G + 0.5, 0.24, 0.42, 'flat', TRIM, BB);
  for (const u of [-0.45, 0.05, 0.5]) opening(l, wall(ax, az - ad / 2, '-z'), u, G + 0.5, 0.24, 0.42, 'none', TRIM, BB, true);
  chimney(b, 1.5, G + ah, -1.45, 0.75, 2, BB, 0.17);
  // claraboias em dente de serra sobre o laboratório
  for (const k of [0, 1]) {
    const sx = 0.55 + k * 0.42;
    b.side(
      [
        [0, 0],
        [0.34, 0],
        [0, 0.24],
      ],
      0.9,
      SLATE,
      [sx, G + ah + 0.05, az],
    );
    g.box(0.015, 0.17, 0.8, '#ffffff', [sx - 0.008, G + ah + 0.15, az]);
  }
  // duto do túnel de vento: saída do laboratório, corpo de aduelas com cintas e a boca em sino virada para a frente
  const [tx, ty] = [1.12, G + 0.6];
  const tube = (r0: number, r1: number, z0: number, z1: number, c: string, open = false) => {
    const geo = new THREE.CylinderGeometry(r1, r0, z1 - z0, 10, 1, open);
    geo.rotateX(Math.PI / 2);
    b.add(geo, c, { pos: [tx, ty, (z0 + z1) / 2] });
  };
  tube(0.4, 0.27, -0.48, 0.08, WOOD);
  tube(0.27, 0.27, 0.08, 0.85, WOOD_LIGHT);
  tube(0.27, 0.45, 0.85, 1.32, WOOD);
  tube(0.475, 0.475, 1.28, 1.36, IRON, true);
  for (const k of [0.1, 0.36, 0.62, 0.86]) tube(0.295, 0.295, k - 0.022, k + 0.022, IRON);
  // fundo escuro da boca, atrás da hélice
  b.add(new THREE.CircleGeometry(0.43, 10), DARK, { pos: [tx, ty, 1.325] });
  for (const zz of [0.2, 0.74]) {
    b.box(0.5, 0.05, 0.1, WOOD_DARK, [tx, G + 0.3, zz]);
    for (const s of [-1, 1]) bar(b, [tx + s * 0.3, G, zz], [tx + s * 0.2, G + 0.34, zz], 0.06, WOOD_DARK);
  }
  for (const s of [-1, 1]) bar(b, [tx + s * 0.34, G, 1.22], [tx + s * 0.28, G + 0.27, 1.22], 0.06, WOOD_DARK);
  // campo de provas: chapa de blindagem marcada de tiros, apoiada em escoras
  for (const [px, turn] of [
    [-1.38, 0.25],
    [-0.62, -0.12],
  ] as const) {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    b.box(0.5, 0.42, 0.045, '#5b5f5c', [px, G + 0.25, 1.62], [0, turn, 0]);
    for (const [u, v] of [
      [-0.12, 0.08],
      [0.07, 0.14],
      [0.13, -0.05],
      [-0.05, -0.08],
    ] as const)
      d.cyl(0.026, 0.026, 0.02, DARK, [px + u * c + 0.02 * s, G + 0.25 + v, 1.62 - u * s + 0.02 * c], [Math.PI / 2, 0, -turn], 6);
    for (const k of [-0.18, 0.18]) bar(d, [px + k * c - 0.24 * s, G, 1.62 - k * s - 0.24 * c], [px + k * c, G + 0.4, 1.62 - k * s], 0.04, WOOD_DARK);
  }
  crate(d, 0.32, 1.62, 0.26, G, 0.15);
  crate(d, 0.34, 1.6, 0.2, G + 0.21, 0.5);
  crate(d, 1.78, 0.1, 0.24, G, 0.05);
  lamp(b, g, 0.3, 1.1, G);
  // melhorias: 3 tambores e bancada no pátio, 6 estação do tempo (conchas que giram), 9 barracão de madeira e flâmula
  const anims: ModelAnim[] = [];
  const prop = layers();
  // hélice de duas pás, a comum da época
  for (const s of [-1, 1]) {
    prop.body.box(0.09, 0.2, 0.022, '#8a6239', [0, s * 0.13, 0], [0, s * 0.5, 0]);
    prop.body.box(0.075, 0.17, 0.018, '#96703f', [0, s * 0.3, 0], [0, s * 0.35, 0]);
  }
  prop.body.cyl(0.045, 0.045, 0.07, IRON, [0, 0, 0], [Math.PI / 2, 0, 0], 8);
  anims.push({ layers: prop.build(), pivot: [tx, ty, 1.39], motion: { kind: 'spin', axis: 'z', speed: 5, gust: 0.25, gustSpeed: 0.3 } });
  if (level >= 3) {
    for (const [cx, cz] of [
      [1.72, 0.55],
      [1.74, 0.82],
      [1.6, 1.78],
    ] as const) {
      b.cyl(0.1, 0.1, 0.28, '#5d5f55', [cx, G + 0.14, cz], undefined, 8);
      b.cyl(0.108, 0.108, 0.02, IRON, [cx, G + 0.2, cz], undefined, 8);
    }
    b.box(0.5, 0.035, 0.2, WOOD_LIGHT, [0.5, G + 0.26, 0.1]);
    for (const s of [-1, 1]) b.box(0.04, 0.25, 0.18, WOOD_DARK, [0.5 + s * 0.2, G + 0.125, 0.1]);
    for (let i = 0; i < 4; i++) b.cyl(0.02, 0.028, 0.14, '#93814f', [0.34 + i * 0.1, G + 0.34, 0.1], undefined, 6);
  }
  if (level >= 6) {
    const [mx, mz, mh] = [0.62, -1.55, 1.5];
    b.cyl(0.02, 0.035, mh, IRON, [mx, G + ah + mh / 2, mz], undefined, 6);
    const cups = layers();
    for (let i = 0; i < 3; i++) {
      const t = (i * Math.PI * 2) / 3;
      bar(cups.body, [0, 0, 0], [Math.cos(t) * 0.17, 0, Math.sin(t) * 0.17], 0.02, IRON);
      cups.body.sphere(0.045, '#8d8670', [Math.cos(t) * 0.19, 0, Math.sin(t) * 0.19], undefined, 6);
    }
    anims.push({ layers: cups.build(), pivot: [mx, G + ah + mh + 0.03, mz], motion: { kind: 'spin', axis: 'y', speed: 2.6, gust: 0.5, gustSpeed: 0.7 } });
    // abrigo branco dos termômetros, no pátio
    b.box(0.24, 0.2, 0.2, WHITE, [0.68, G + 0.4, 0.62]);
    hipRoof(b, 0.2, 0.09, WHITE, [0.68, G + 0.54, 0.62]);
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.025, 0.3, 0.025, WHITE, [0.68 + s * 0.09, G + 0.15, 0.62 + t * 0.07]);
  }
  if (level >= 9) {
    pennant(b, a, x, top + 0.1, F.z - 0.12, 0.85);
    for (const u of [-0.36, 0.36]) a.box(0.11, 0.8, 0.02, '#ffffff', [x + u, G + 0.78, F.z + 0.08]);
  }
  return { base: l.build(), detail: small.build(), moving: null, anims, height: level >= 9 ? 3.2 : 2.6, tone: 'epoch' };
}

/**
 * Prefeitura: o prédio público de 1900 que se repete pela Europa, com o relógio no eixo, mansarda de ardósia, sacada sobre a
 * porta e a torrinha. O relógio não tem números; nada de brasão ou inscrição. O terreno da frente é a praça.
 */
export function epochCityHall(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const G = 0.09;
  const W = '#bba986';
  const TRIM = '#d0c2a1';
  const BASE = '#8c806b';
  b.box(3.94, G, 3.94, '#a49a85', [0, G / 2, 0]);
  const [z, w, dep] = [-0.66, 3.3, 1.72];
  const y0 = G + 0.26;
  const eave = 1.86;
  b.box(w + 0.1, 0.26, dep + 0.1, BASE, [0, G + 0.13, z]);
  b.box(w, eave - y0, dep, W, [0, (eave + y0) / 2, z]);
  const F = wall(0, z + dep / 2, '+z');
  const R = wall(0, z - dep / 2, '-z');
  const E = wall(w / 2, z, '+x');
  const O = wall(-w / 2, z, '-x');
  const y1 = y0 + 0.37;
  const y2 = y0 + 1.1;
  b.box(w + 0.07, 0.05, dep + 0.07, TRIM, [0, y0 + 0.74, z]);
  a.box(w + 0.03, 0.06, dep + 0.03, '#ffffff', [0, eave - 0.1, z]);
  b.box(w + 0.18, 0.1, dep + 0.18, TRIM, [0, eave, z]);
  for (const s of [-1, 1]) {
    for (const u of [0.72, 1.06, 1.4]) {
      opening(l, F, s * u, y1, 0.19, 0.36, 'arch', TRIM, W);
      opening(l, F, s * u, y2, 0.19, 0.42, u === 1.06 ? 'tri' : 'flat', TRIM, W);
    }
    // cunhais em relevo
    for (let i = 0; i < 6; i++) for (const zz of [F.z, R.z]) b.box(i % 2 ? 0.2 : 0.13, 0.17, i % 2 ? 0.13 : 0.2, TRIM, [s * (w / 2 + 0.02 - (i % 2 ? 0.1 : 0.065)), y0 + 0.13 + i * 0.235, zz + Math.sign(zz - z) * (0.02 - (i % 2 ? 0.065 : 0.1))]);
  }
  for (const f of [E, O])
    for (const u of [-0.5, 0, 0.5]) {
      opening(l, f, u, y1, 0.2, 0.36, 'arch', TRIM, W);
      opening(l, f, u, y2, 0.2, 0.42, 'flat', TRIM, W);
    }
  for (const u of [-1.3, -0.78, -0.26, 0.26, 0.78, 1.3]) for (const y of [y1, y2]) opening(l, R, u, y, 0.2, 0.4, 'none', TRIM, W, true);
  // mansarda: quatro faces inclinadas e a crista de ferro
  const [mh, k] = [0.52, 0.3];
  const my = eave + 0.05;
  const ring = (gw: number, gd: number, y: number): V3[] => [
    [-gw, y, z - gd],
    [gw, y, z - gd],
    [gw, y, z + gd],
    [-gw, y, z + gd],
  ];
  b.convex([...ring(w / 2 + 0.02, dep / 2 + 0.02, my), ...ring(w / 2 - k, dep / 2 - k, my + mh)], SLATE);
  b.box(w - 2 * k + 0.08, 0.05, dep - 2 * k + 0.08, TRIM, [0, my + mh, z]);
  b.convex([...ring(w / 2 - k, dep / 2 - k, my + mh + 0.02), ...ring(w / 2 - k - 0.45, 0.04, my + mh + 0.17)], SLATE_DARK);
  for (const s of [-1, 1]) {
    for (const u of [0.76, 1.22]) dormer(l, s * u, my + 0.1, F.z - 0.06, TRIM, SLATE_DARK, 0.22);
    chimney(b, s * 1.32, my + 0.4, z - 0.38, 0.42, 3, '#8d6350', 0.15);
  }
  // corpo central: porta em arco, sacada e o frontão do relógio
  const fz = F.z + 0.2;
  b.box(1.0, eave - G, 0.24, W, [0, (eave + G) / 2, F.z + 0.08]);
  b.box(1.06, 0.26, 0.28, BASE, [0, G + 0.13, F.z + 0.08]);
  const C = wall(0, fz, '+z');
  for (const s of [-1, 1]) {
    put(b, C, s * 0.43, (eave + y0) / 2, 0.03, 0.11, eave - y0, 0.07, TRIM);
    opening(l, C, s * 0.23, y2 + 0.02, 0.17, 0.46, 'arch', TRIM, W);
  }
  b.box(1.16, 0.1, 0.36, TRIM, [0, eave, F.z + 0.08]);
  a.box(1.03, 0.06, 0.02, '#ffffff', [0, eave - 0.1, fz + 0.075]);
  disc(b, C, 0, y0 + 0.42, 0.02, 0.27, 0.05, TRIM);
  put(b, C, 0, y0 + 0.13, 0.02, 0.54, 0.6, 0.05, TRIM);
  disc(g, C, 0, y0 + 0.42, 0.045, 0.2, 0.04, '#ffffff');
  put(b, C, 0, y0 + 0.13, 0.04, 0.4, 0.58, 0.05, '#5b4632');
  put(b, C, 0, y0 + 0.13, 0.068, 0.018, 0.58, 0.012, DARK);
  balcony(b, C, 0, y0 + 0.77, 0.82, 0.22, TRIM);
  for (const s of [-1, 1]) put(b, C, s * 0.33, y0 + 0.68, 0.07, 0.07, 0.15, 0.14, TRIM);
  // pano liso da nação na sacada
  a.box(0.56, 0.13, 0.014, '#ffffff', [0, y0 + 0.84, fz + 0.232]);
  for (let i = 0; i < 3; i++) b.box(0.86 + i * 0.12, 0.26 - i * 0.087, 0.12, i % 2 ? BASE : TRIM, [0, G + (0.26 - i * 0.087) / 2, fz + 0.06 + i * 0.12]);
  // frontão com o relógio: mostrador claro, doze marcas e os ponteiros
  const cy = eave + 0.4;
  b.box(0.68, 0.62, 0.22, W, [0, eave + 0.36, F.z + 0.07]);
  const top = wall(0, F.z + 0.18, '+z');
  disc(b, top, 0, eave + 0.66, -0.1, 0.34, 0.24, TRIM);
  disc(b, top, 0, eave + 0.66, 0.02, 0.26, 0.03, W);
  b.cyl(0.33, 0.33, 0.18, TRIM, [0, eave + 0.66, F.z + 0.06], [Math.PI / 2, 0, 0], 14);
  for (const s of [-1, 1]) {
    put(b, top, s * 0.33, eave + 0.35, 0.02, 0.09, 0.62, 0.08, TRIM);
    put(b, top, s * 0.45, eave + 0.16, -0.04, 0.16, 0.22, 0.12, TRIM);
  }
  const face = (r: number, c: string, o: number, seg: number) => b.cyl(r, r, 0.04, c, [0, cy, top.z + o], [Math.PI / 2, 0, 0], seg);
  face(0.235, IRON, 0.012, 14);
  face(0.205, '#ddd3b8', 0.022, 14);
  for (let i = 0; i < 12; i++) {
    const t = (i * Math.PI) / 6;
    put(b, top, Math.sin(t) * 0.17, cy + Math.cos(t) * 0.17, 0.045, i % 3 ? 0.012 : 0.02, 0.036, 0.008, DARK, -t);
  }
  const hand = (len: number, t: number, wd: number) => put(b, top, Math.sin(t) * len * 0.42, cy + Math.cos(t) * len * 0.42, 0.05, wd, len, 0.008, DARK, -t);
  hand(0.1, 5.25, 0.024);
  hand(0.15, 1.05, 0.017);
  // torrinha aberta no centro do telhado
  const ty = my + mh + 0.12;
  const tz = z + 0.05;
  b.box(0.5, 0.2, 0.5, TRIM, [0, ty + 0.1, tz]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.075, 0.36, 0.075, TRIM, [sx * 0.18, ty + 0.38, tz + sz * 0.18]);
  b.box(0.2, 0.34, 0.2, DARK, [0, ty + 0.37, tz]);
  b.box(0.54, 0.06, 0.54, TRIM, [0, ty + 0.58, tz]);
  b.convex([
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz): V3 => [sx * 0.26, ty + 0.61, tz + sz * 0.26])),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz): V3 => [sx * 0.18, ty + 0.8, tz + sz * 0.18])),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz): V3 => [sx * 0.03, ty + 0.95, tz + sz * 0.03])),
  ], SLATE);
  pennant(b, a, 0, ty + 0.94, tz, 0.72);
  // praça: dois canteiros com cerca-viva, árvores, bancos, postes e a coluna de avisos (cartazes lisos)
  for (const s of [-1, 1]) {
    b.box(1.02, 0.05, 0.72, GRASS, [s * 1.26, G + 0.025, 1.34]);
    for (const zz of [0.98, 1.7]) b.box(1.06, 0.12, 0.07, HEDGE, [s * 1.26, G + 0.06, zz]);
    for (const xx of [0.74, 1.78]) b.box(0.07, 0.12, 0.74, HEDGE, [s * xx, G + 0.06, 1.34]);
    tree(b, s * 1.52, 1.34, G, 0.95);
    lamp(b, g, s * 0.6, 1.86, G);
    bench(d, s * 0.62, 1.34, G, s * -Math.PI * 0.5);
  }
  b.cyl(0.13, 0.14, 0.52, '#8b8064', [-1.0, G + 0.3, 1.34], undefined, 9);
  b.cyl(0.17, 0.17, 0.04, IRON, [-1.0, G + 0.58, 1.34], undefined, 9);
  b.cyl(0.03, 0.15, 0.12, SLATE_DARK, [-1.0, G + 0.66, 1.34], undefined, 9);
  for (const [t, c] of [
    [0.1, '#c9bb96'],
    [1.0, '#a98f6a'],
    [-0.9, '#b8ab8c'],
  ] as const)
    d.box(0.11, 0.2, 0.012, c, [-1.0 + Math.sin(t) * 0.138, G + 0.33, 1.34 + Math.cos(t) * 0.138], [0, t, 0]);
  // melhorias: 3 canteiro florido e mais postes, 6 anexo do arquivo nos fundos, 9 faixas compridas na fachada
  if (level >= 3) {
    b.cyl(0.24, 0.27, 0.09, TRIM, [0, G + 0.045, 1.4], undefined, 10);
    b.cyl(0.2, 0.2, 0.05, GRASS, [0, G + 0.1, 1.4], undefined, 10);
    for (let i = 0; i < 7; i++) b.sphere(0.04, i % 2 ? '#b08a4c' : '#c7b48a', [Math.sin(i * 0.9) * 0.13, G + 0.15, 1.4 + Math.cos(i * 0.9) * 0.13], undefined, 5);
    for (const s of [-1, 1]) lamp(b, g, s * 1.86, 0.62, G);
  }
  if (level >= 6) {
    b.box(1.8, 0.78, 0.36, W, [0, G + 0.39, R.z - 0.18]);
    b.box(1.88, 0.06, 0.42, TRIM, [0, G + 0.8, R.z - 0.17]);
    b.box(1.8, 0.04, 0.34, SLATE, [0, G + 0.84, R.z - 0.17]);
    for (const u of [-0.6, 0, 0.6]) opening(l, wall(0, R.z - 0.36, '-z'), u, G + 0.42, 0.2, 0.36, 'none', TRIM, W, true);
  }
  if (level >= 9) for (const s of [-1, 1]) a.box(0.12, 0.92, 0.02, '#ffffff', [s * 0.89, y0 + 0.98, F.z + 0.07]);
  return { base: l.build(), detail: small.build(), moving: null, height: 4.3, tone: 'epoch' };
}

/**
 * Hospital: o plano em pavilhões da época — enfermarias compridas e baixas, janelas dos dois lados, ventilação na cumeeira e
 * varanda com os leitos ao ar livre — em volta de um jardim, com o bloco da administração no fundo. Nunca a cruz vermelha.
 */
export function epochHospital(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const G = 0.09;
  const W = '#cbbf9f';
  const TRIM = '#ddd3b9';
  const BASE = '#86796a';
  const TILE = { wall: W, roof: '#855b49', seam: '#6d493b' };
  b.box(3.94, G, 3.94, GRASS, [0, G / 2, 0]);
  b.box(0.42, 0.02, 2.6, GRAVEL, [0, G + 0.01, 0.66]);
  b.box(3.9, 0.02, 0.4, GRAVEL, [0, G + 0.01, 1.74]);
  // administração: dois andares (três no nível 9) com telhado de quatro águas
  const floors = level >= 9 ? 3 : 2;
  const [bz, bw, bd, fh] = [-1.2, 1.56, 1.2, 0.62];
  const bh = 0.16 + floors * fh;
  b.box(bw + 0.08, 0.18, bd + 0.08, BASE, [0, G + 0.09, bz]);
  b.box(bw, bh, bd, W, [0, G + bh / 2, bz]);
  b.box(bw + 0.14, 0.08, bd + 0.14, TRIM, [0, G + bh, bz]);
  a.box(bw + 0.03, 0.07, bd + 0.03, '#ffffff', [0, G + bh - 0.09, bz]);
  const e = G + bh + 0.04;
  const [rw, rd] = [bw / 2 + 0.1, bd / 2 + 0.1];
  b.convex(
    [
      [-rw, e, bz - rd],
      [rw, e, bz - rd],
      [rw, e, bz + rd],
      [-rw, e, bz + rd],
      [-0.28, e + 0.46, bz],
      [0.28, e + 0.46, bz],
    ],
    TILE.roof,
  );
  b.box(0.6, 0.05, 0.08, TILE.seam, [0, e + 0.46, bz]);
  const BF = wall(0, bz + bd / 2, '+z');
  for (let i = 0; i < floors; i++) {
    const y = G + 0.46 + i * fh;
    for (const u of [-0.56, 0, 0.56]) if (i || u) opening(l, BF, u, y, 0.2, 0.34, 'flat', TRIM, W);
    for (const u of [-0.5, 0, 0.5]) opening(l, wall(0, bz - bd / 2, '-z'), u, y, 0.2, 0.34, 'none', TRIM, W, true);
    if (i) for (const s of [-1, 1] as const) for (const u of [-0.3, 0.3]) opening(l, wall((s * bw) / 2, bz, s > 0 ? '+x' : '-x'), u, y, 0.2, 0.34, 'none', TRIM, W, true);
  }
  // entrada com alpendre
  put(b, BF, 0, G + 0.36, 0.02, 0.36, 0.62, 0.05, TRIM);
  put(b, BF, 0, G + 0.34, 0.035, 0.27, 0.54, 0.05, '#5e4d3a');
  for (const s of [-1, 1]) {
    put(g, BF, s * 0.065, G + 0.45, 0.053, 0.08, 0.2, 0.02, '#ffffff');
    b.cyl(0.026, 0.032, 0.7, TRIM, [s * 0.3, G + 0.35, BF.z + 0.3], undefined, 6);
  }
  b.box(0.74, 0.05, 0.42, TRIM, [0, G + 0.72, BF.z + 0.18]);
  a.box(0.75, 0.035, 0.43, '#ffffff', [0, G + 0.715, BF.z + 0.185]);
  b.box(0.7, 0.05, 0.4, '#a0957f', [0, G + 0.025, BF.z + 0.2]);
  chimney(b, 0.52, e + 0.12, bz - 0.3, 0.42, 2, '#8d6350', 0.14);
  // duas enfermarias compridas
  const [ww, wz0, wz1, wh] = [0.92, -1.78, 1.4, 0.66];
  const wd = wz1 - wz0;
  const wc = (wz0 + wz1) / 2;
  for (const s of [-1, 1] as const) {
    const x = s * 1.44;
    b.box(ww + 0.06, 0.14, wd + 0.06, BASE, [x, G + 0.07, wc]);
    const ridge = hallZ(b, x, wc, G, ww, wd, wh, 0.34, TILE);
    // ventilação da cumeeira
    for (const t of [-0.95, 0, 0.95]) {
      b.box(0.2, 0.17, 0.42, TRIM, [x, ridge + 0.07, wc + t]);
      for (const q of [-1, 1]) for (const v of [0.03, 0.09]) b.box(0.012, 0.022, 0.34, '#6e6658', [x + q * 0.104, ridge + v, wc + t]);
      b.gable(0.5, 0.3, 0.09, TILE.seam, [x, ridge + 0.15, wc + t], Math.PI / 2);
    }
    const outer = wall(x + (s * ww) / 2, wc, s > 0 ? '+x' : '-x');
    const inner = wall(x - (s * ww) / 2, wc, s > 0 ? '-x' : '+x');
    for (let i = 0; i < 7; i++) opening(l, outer, (i - 3) * 0.43, G + 0.41, 0.2, 0.34, 'none', TRIM, W, i % 2 === 1);
    for (const u of [-0.9, -0.3, 0.3, 0.9]) opening(l, inner, u + s * -0.25, G + 0.41, 0.22, 0.38, 'none', TRIM, W, true);
    a.box(0.02, 0.06, wd, '#ffffff', [x + s * (ww / 2 + 0.012), G + wh - 0.05, wc]);
    // frente: porta com degrau e óculo
    const f = wall(x, wz1, '+z');
    put(b, f, 0, G + 0.33, 0.015, 0.3, 0.54, 0.04, TRIM);
    put(b, f, 0, G + 0.31, 0.03, 0.22, 0.48, 0.04, '#5e4d3a');
    b.box(0.36, 0.05, 0.16, '#a0957f', [x, G + 0.025, wz1 + 0.08]);
    b.cyl(0.09, 0.09, 0.03, TRIM, [x, G + wh + 0.1, wz1 + 0.01], [Math.PI / 2, 0, 0], 8);
    g.cyl(0.06, 0.06, 0.03, '#ffffff', [x, G + wh + 0.1, wz1 + 0.018], [Math.PI / 2, 0, 0], 8);
    for (const q of [-1, 1]) put(a, f, q * 0.31, G + wh - 0.05, 0.012, 0.3, 0.06, 0.03, '#ffffff');
    opening(l, wall(x, wz0, '-z'), 0, G + 0.42, 0.24, 0.36, 'none', TRIM, W, true);
    // varanda virada para o jardim, com os leitos
    const [vz0, vz1] = [-0.42, 1.34];
    const vx = x - s * (ww / 2 + 0.17);
    b.box(0.38, 0.06, vz1 - vz0, '#8f8168', [vx, G + 0.03, (vz0 + vz1) / 2]);
    b.box(0.44, 0.03, vz1 - vz0 + 0.08, '#77705f', [vx, G + 0.62, (vz0 + vz1) / 2], [0, 0, s * 0.22]);
    for (let i = 0; i < 5; i++) b.box(0.035, 0.54, 0.035, TRIM, [vx - s * 0.17, G + 0.3, vz0 + 0.03 + (i * (vz1 - vz0 - 0.06)) / 4]);
    for (const t of [0.24, 0.88, 1.5]) {
      const zz = vz0 + t;
      d.box(0.28, 0.05, 0.16, '#e2dac6', [vx + s * 0.02, G + 0.18, zz]);
      d.box(0.07, 0.035, 0.12, '#efe8d8', [vx + s * 0.11, G + 0.215, zz]);
      for (const q of [-1, 1]) d.box(0.018, q > 0 ? 0.24 : 0.17, 0.16, IRON, [vx + s * (0.02 + q * 0.145), G + (q > 0 ? 0.18 : 0.145), zz]);
    }
    // passagem coberta até a administração
    b.box(0.24, 0.5, 0.34, W, [s * 0.88, G + 0.25, -1.1]);
    b.box(0.26, 0.05, 0.42, TILE.seam, [s * 0.88, G + 0.52, -1.1]);
    // jardim e entrada
    b.box(0.07, 0.12, 0.9, HEDGE, [s * 0.27, G + 0.06, 0.5]);
    lamp(b, g, s * 0.3, 1.32, G);
    b.box(0.13, 0.42, 0.13, '#8d6350', [s * 0.62, G + 0.21, 1.9]);
    b.box(0.17, 0.05, 0.17, TRIM, [s * 0.62, G + 0.43, 1.9]);
    b.box(1.22, 0.15, 0.07, HEDGE, [s * 1.3, G + 0.075, 1.91]);
  }
  tree(b, 0, -0.18, G, 0.72);
  // ambulância a motor: o caminhão da época com o toldo, sem emblema
  truck(b, g, a, 0.98, 1.7, 1, G + 0.02);
  // melhorias: 3 varal de lençóis e bancos, 6 reservatório de água, 9 terceiro andar
  if (level >= 3) {
    for (const s of [-1, 1]) bench(b, s * 0.4, -0.38, G, Math.PI * (s > 0 ? -0.5 : 0.5));
    for (const xx of [-1.75, -1.0]) b.box(0.03, 0.42, 0.03, WOOD_DARK, [xx, G + 0.21, 1.66]);
    b.box(0.75, 0.01, 0.01, WHITE, [-1.375, G + 0.4, 1.66]);
    for (const xx of [-1.6, -1.37, -1.15]) b.box(0.17, 0.24, 0.012, '#e2dac6', [xx, G + 0.28, 1.66]);
  }
  if (level >= 6) {
    const [tx, tz] = [-0.42, bz - 0.12];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(b, [tx + sx * 0.17, e + 0.1, tz + sz * 0.17], [tx + sx * 0.12, e + 0.62, tz + sz * 0.12], 0.036, IRON);
    b.cyl(0.24, 0.24, 0.34, WOOD, [tx, e + 0.8, tz], undefined, 9);
    for (const k of [0.68, 0.92]) b.cyl(0.25, 0.25, 0.025, IRON, [tx, e + k, tz], undefined, 9);
    b.cyl(0.02, 0.27, 0.15, SLATE_DARK, [tx, e + 1.04, tz], undefined, 9);
  }
  return { base: l.build(), detail: small.build(), moving: null, height: e + (level >= 6 ? 1.15 : 0.7), tone: 'epoch' };
}

/** Cores vivas do modelo de hoje → tijolo gasto, pedra amarelada, cobre velho e jardim apagado. */
const UNIVERSITY_PAINT: Record<string, string> = {
  '#d2743f': '#8b6551',
  '#b5612f': '#694a3d',
  '#cfc4b2': '#b3a686',
  '#f1ede4': '#c9bd9d',
  '#e4ddd0': '#b9ac8c',
  '#c7bfb1': '#968c78',
  '#aaa294': '#7f7665',
  '#5f8f4a': '#6d7350',
  '#3f6b37': '#4f5a3c',
  '#4f7f3e': '#5a6540',
  '#5d8f47': '#687248',
  '#3d6a3a': '#47543a',
  '#8a6f55': '#6d5842',
  '#c76b8a': '#94685f',
  '#5f8f86': '#66807a',
  '#4d766f': '#53695f',
  '#7fb2c9': '#66787a',
  '#a9d3e6': '#8b9b9b',
  '#9a4434': '#5d6163',
};

/**
 * Universidade de 1914 (24/12): o mesmo prédio clássico do jogo com tijolo gasto, pedra amarelada e jardim apagado; telhado de ardósia
 * de quatro águas com águas-furtadas e chaminés no lugar da laje com casas de máquinas, lampiões e flâmula. Sem brasão no tímpano.
 */
export function epochUniversity(): BuildingModel {
  const m = buildUniversity({
    paint: UNIVERSITY_PAINT,
    extras: ({ body: b, accent: a, glass: g }) => {
      const [zc, y, hw, hd, rise, ridge] = [-1.75, 2.53, 2.72, 0.97, 0.62, 1.85];
      const [SL, SD] = ['#5d6163', '#484b4d'];
      b.convex([[-hw, y, zc - hd], [hw, y, zc - hd], [hw, y, zc + hd], [-hw, y, zc + hd], [-ridge, y + rise, zc], [ridge, y + rise, zc]], SL);
      b.box(ridge * 2 + 0.06, 0.05, 0.08, SD, [0, y + rise, zc]);
      const ang = Math.atan2(rise, hd);
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) b.box(0.02, 0.014, Math.hypot(rise, hd), SD, [-1.72 + i * 0.43, y + rise / 2 + 0.008, zc + (s * hd) / 2], [s * ang, 0, 0]);
      for (const x of [-1.75, -1.15, 1.15, 1.75]) {
        b.box(0.26, 0.3, 0.42, '#c2b492', [x, y + 0.24, zc + 0.55]);
        g.box(0.15, 0.18, 0.02, '#ffffff', [x, y + 0.26, zc + 0.765]);
        b.gable(0.5, 0.34, 0.14, SD, [x, y + 0.39, zc + 0.56], Math.PI / 2);
      }
      for (const x of [-2.0, -0.55, 0.55, 2.0]) {
        b.box(0.2, 0.62, 0.26, '#694a3d', [x, y + 0.52, zc - 0.32]);
        b.box(0.25, 0.05, 0.31, '#c2b492', [x, y + 0.83, zc - 0.32]);
        for (const k of [-0.06, 0.06]) b.cyl(0.032, 0.04, 0.1, '#86604e', [x, y + 0.9, zc - 0.32 + k], undefined, 6);
      }
      // óculo envidraçado no tímpano
      b.cyl(0.13, 0.13, 0.02, '#a3977c', [0, 2.3, -0.175], [Math.PI / 2, 0, 0], 12);
      g.cyl(0.09, 0.09, 0.03, '#ffffff', [0, 2.3, -0.172], [Math.PI / 2, 0, 0], 12);
      for (const [x, z] of [[-0.55, 0.35], [0.55, 0.35], [-0.55, 2.55], [0.55, 2.55]] as const) lamp(b, g, x, z, 0.1);
      pennant(b, a, 1.0, 0.1, 2.7, 1.9);
    },
  });
  return { ...m, detail: null, height: 3.5, tone: 'epoch' };
}
