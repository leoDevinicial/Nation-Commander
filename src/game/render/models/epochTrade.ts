import * as THREE from 'three';
import type { BuildingModel, ModelAnim } from './buildingModels.ts';
import { bar, keg, truck } from './epochBarracks.ts';
import { bench, hallZ, lamp, pennant, tree, wall } from './epochCivic.ts';
import { crate } from './epochFactory.ts';
import { chimney, IRON, opening, put, type T, type V3 } from './epochHomeKit.ts';
import { layers, type PartBuilder } from './kit.ts';

/**
 * Terminal Comercial, Armazém, Refinaria, Delegacia e Escola da Grande Guerra (23/12, `docs/ARQUITETURA_EPOCA.md`): os mesmos
 * para todos os países, só a cor da nação muda, no terreno do jogo normal. Sem letreiro, número ou símbolo.
 */
const DARK = '#2c2825';
const WOOD = '#7d6248';
const WOOD_DARK = '#574332';
const WOOD_LIGHT = '#98805f';
const SLATE = '#5d6163';
const SLATE_DARK = '#484b4d';
const PAVE = '#8f8674';
const BRICK = '#86604e';
const BRICK_DARK = '#694a3d';
const STONE = '#c2b492';
const BASE = '#7f766a';
const ZINC = '#7c8180';
const GREEN_IRON = '#4c5a4f';
const GRASS = '#6d7350';

/** Telhado de duas águas com a cumeeira ao longo de x: duas abas, costuras e a cumeeira. */
export function roofX(b: PartBuilder, x: number, y: number, z: number, w: number, d: number, rise: number, roof: string, seam: string, over = 0.09): void {
  const ang = Math.atan2(rise, d / 2);
  const slope = Math.hypot(rise, d / 2);
  for (const s of [-1, 1]) {
    const at = (up: number): V3 => [x, y + rise / 2 - over * 0.4 * Math.sin(ang) + up * Math.cos(ang), z + s * (d / 4 + over * 0.4 * Math.cos(ang) + up * Math.sin(ang))];
    b.box(w + 0.1, 0.045, slope + over, roof, at(0.02), [s * ang, 0, 0]);
    const n = Math.round(w / 0.45);
    for (let i = 0; i < n; i++) {
      const p = at(0.048);
      b.box(0.02, 0.014, slope + over, seam, [x - w / 2 + ((i + 0.5) * w) / n, p[1], p[2]], [s * ang, 0, 0]);
    }
  }
  b.box(w + 0.12, 0.05, 0.08, seam, [x, y + rise + 0.045, z]);
}

/** Cavalo de tração atrelado a uma carroça de carga, de frente para +x. */
export function cart(b: PartBuilder, x: number, z: number, y: number, load: 'sacks' | 'crates' | 'kegs'): void {
  const H = '#6a4a35';
  b.box(0.42, 0.18, 0.15, H, [x + 0.62, y + 0.4, z]);
  b.box(0.13, 0.25, 0.1, H, [x + 0.87, y + 0.54, z], [0, 0, -0.55]);
  b.box(0.2, 0.1, 0.085, '#5d402d', [x + 0.99, y + 0.62, z], [0, 0, -0.45]);
  b.box(0.05, 0.2, 0.025, '#33271f', [x + 0.82, y + 0.58, z], [0, 0, -0.55]);
  b.box(0.04, 0.2, 0.04, '#33271f', [x + 0.4, y + 0.36, z], [0, 0, -0.2]);
  for (const s of [-1, 1]) for (const k of [0.46, 0.79]) b.box(0.05, 0.34, 0.05, '#573c2b', [x + k, y + 0.17, z + s * 0.05]);
  b.box(0.06, 0.24, 0.18, '#3b2f27', [x + 0.77, y + 0.41, z]);
  for (const s of [-1, 1]) bar(b, [x - 0.1, y + 0.27, z + s * 0.12], [x + 0.78, y + 0.36, z + s * 0.12], 0.028, WOOD_DARK);
  b.box(0.66, 0.05, 0.36, WOOD, [x - 0.12, y + 0.31, z]);
  for (const s of [-1, 1]) {
    b.box(0.66, 0.1, 0.025, WOOD_LIGHT, [x - 0.12, y + 0.39, z + s * 0.175]);
    b.cyl(0.18, 0.18, 0.035, WOOD_DARK, [x - 0.16, y + 0.18, z + s * 0.22], [Math.PI / 2, 0, 0], 10);
    b.cyl(0.13, 0.13, 0.042, '#8f7a5c', [x - 0.16, y + 0.18, z + s * 0.22], [Math.PI / 2, 0, 0], 10);
    b.cyl(0.035, 0.035, 0.06, IRON, [x - 0.16, y + 0.18, z + s * 0.22], [Math.PI / 2, 0, 0], 6);
  }
  if (load === 'kegs') for (const k of [-0.33, -0.12, 0.09]) keg(b, x + k, z, y + 0.33);
  else if (load === 'crates') {
    crate(b, x - 0.27, z - 0.04, 0.22, y + 0.33, 0.1);
    crate(b, x + 0.02, z + 0.02, 0.24, y + 0.33, -0.08);
  } else for (const [i, k] of [-0.33, -0.12, 0.09].entries()) b.box(0.2, 0.13, 0.27, i % 2 ? '#a59572' : '#968663', [x + k, y + 0.4, z], [0, i * 0.12, 0]);
}

/** Barraca de feira: mesa, quatro esteios e o toldo inclinado (na cor da nação, em faixas). */
function stall(b: PartBuilder, a: PartBuilder, x: number, z: number, y: number, goods: string): void {
  b.box(0.52, 0.05, 0.26, WOOD_LIGHT, [x, y + 0.24, z]);
  b.box(0.48, 0.2, 0.2, WOOD_DARK, [x, y + 0.11, z]);
  for (let i = 0; i < 3; i++) b.box(0.14, 0.07, 0.2, i % 2 ? '#8f8a5a' : goods, [x + (i - 1) * 0.165, y + 0.29, z]);
  for (const s of [-1, 1]) for (const [t, h] of [[-0.17, 0.66], [0.2, 0.54]] as const) b.box(0.025, h, 0.025, WOOD_DARK, [x + s * 0.27, y + h / 2, z + t]);
  for (let i = 0; i < 5; i++) (i % 2 ? b : a).box(0.126, 0.02, 0.5, i % 2 ? '#d3c7a8' : '#ffffff', [x + (i - 2) * 0.125, y + 0.61, z + 0.03], [0.3, 0, 0]);
}

/**
 * Terminal Comercial: mercado coberto de ferro e vidro sobre murada de tijolo (os pavilhões de Baltard em Les Halles, Paris),
 * com o lanternim ventilado, o escritório da balança e o pátio de carroças, barracas e os dois caminhões.
 */
export function epochMarket(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const G = 0.09;
  b.box(5.9, G, 5.9, PAVE, [0, G / 2, 0]);
  // faixas de lajes: o caminho das carroças
  for (const x of [-1.1, 1.1]) b.box(0.5, 0.012, 2.7, '#a0967f', [x, G + 0.005, 1.55]);
  const [x, z, w, dep] = [-0.45, -1.3, 4.5, 2.7];
  const [low, eave] = [0.56, 1.5];
  b.box(w, low, dep, BRICK, [x, G + low / 2, z]);
  b.box(w + 0.06, 0.1, dep + 0.06, BASE, [x, G + 0.05, z]);
  b.box(w + 0.06, 0.06, dep + 0.06, STONE, [x, G + low, z]);
  g.box(w - 0.1, eave - low, dep - 0.1, '#ffffff', [x, G + (low + eave) / 2, z]);
  // montantes e travessas de ferro fundido
  const post = (px: number, pz: number, t = 0.075) => b.box(t, eave - low, t, GREEN_IRON, [px, G + (low + eave) / 2, pz]);
  for (let i = 0; i <= 9; i++) for (const s of [-1, 1]) post(x - w / 2 + 0.05 + (i * (w - 0.1)) / 9, z + s * (dep / 2 - 0.045), i % 3 ? 0.05 : 0.1);
  for (let i = 1; i < 6; i++) for (const s of [-1, 1]) post(x + s * (w / 2 - 0.045), z - dep / 2 + (i * dep) / 6, i % 3 ? 0.05 : 0.1);
  b.box(w + 0.02, 0.035, dep + 0.02, GREEN_IRON, [x, G + 1.14, z]);
  b.box(w + 0.14, 0.09, dep + 0.14, GREEN_IRON, [x, G + eave, z]);
  a.box(w + 0.155, 0.045, dep + 0.155, '#ffffff', [x, G + eave - 0.005, z]);
  // telhado de zinco em dois lances, com o lanternim de vidro e venezianas entre eles
  const ring = (hw: number, hd: number, y: number): V3[] => [
    [x - hw, y, z - hd],
    [x + hw, y, z - hd],
    [x + hw, y, z + hd],
    [x - hw, y, z + hd],
  ];
  const r0 = G + eave + 0.045;
  b.convex([...ring(w / 2 + 0.12, dep / 2 + 0.12, r0), ...ring(w / 2 - 0.72, 0.55, r0 + 0.4)], ZINC);
  // costuras das chapas nas duas águas compridas
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) bar(b, [x + (i - 3.5) * 0.44, r0 + 0.02, z + s * (dep / 2 + 0.09)], [x + (i - 3.5) * 0.4, r0 + 0.415, z + s * 0.56], 0.025, '#676c6b');
  const [cw, cd, cy] = [w - 1.6, 1.0, r0 + 0.38];
  g.box(cw - 0.06, 0.3, cd - 0.06, '#ffffff', [x, cy + 0.15, z]);
  for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) b.box(0.05, 0.3, 0.05, GREEN_IRON, [x - cw / 2 + 0.02 + (i * (cw - 0.04)) / 8, cy + 0.15, z + s * (cd / 2 - 0.02)]);
  for (const s of [-1, 1]) {
    for (const k of [0.1, 0.2]) b.box(cw, 0.022, 0.05, '#8d9290', [x, cy + k, z + s * (cd / 2)]);
    b.box(0.05, 0.3, cd, BRICK_DARK, [x + s * (cw / 2 - 0.02), cy + 0.15, z]);
    b.gable(0.05, cd, 0.34, BRICK_DARK, [x + s * (cw / 2 - 0.02), cy + 0.3, z]);
  }
  roofX(b, x, cy + 0.3, z, cw, cd, 0.34, ZINC, '#676c6b', 0.14);
  // portada no centro: arco de tijolo saliente e as folhas abertas
  const fz = z + dep / 2;
  b.side(
    [
      [-0.62, 0],
      [0.62, 0],
      [0.62, 1.62],
      [0, 2.02],
      [-0.62, 1.62],
    ],
    0.26,
    BRICK,
    [x, G, fz + 0.03],
  );
  for (const s of [-1, 1]) {
    b.box(0.74, 0.07, 0.34, STONE, [x + s * 0.33, G + 1.84, fz + 0.03], [0, 0, -s * 0.573]);
    b.box(0.14, 1.62, 0.32, STONE, [x + s * 0.6, G + 0.81, fz + 0.03]);
  }
  const F = wall(x, fz + 0.16, '+z');
  put(b, F, 0, G + 0.55, 0.015, 0.8, 1.1, 0.04, STONE);
  put(b, F, 0, G + 0.52, 0.03, 0.68, 1.04, 0.04, DARK);
  for (const s of [-1, 1]) b.box(0.03, 0.98, 0.3, GREEN_IRON, [x + s * 0.36, G + 0.5, fz + 0.32], [0, s * 0.35, 0]);
  g.add(new THREE.CircleGeometry(0.26, 9, 0, Math.PI), '#ffffff', { pos: [x, G + 1.2, fz + 0.175] });
  put(b, F, 0, G + 1.17, 0.02, 0.66, 0.06, 0.05, STONE);
  a.box(0.8, 0.09, 0.02, '#ffffff', [x, G + 1.56, fz + 0.17]);
  // escritório da balança, à direita, com a plataforma de pesagem na frente
  const [ox, oz] = [2.42, -1.55];
  b.box(0.92, 0.95, 1.2, BRICK, [ox, G + 0.475, oz]);
  b.box(0.98, 0.1, 1.26, BASE, [ox, G + 0.05, oz]);
  b.box(1.02, 0.07, 1.3, STONE, [ox, G + 0.95, oz]);
  hipBox(b, ox, G + 0.98, oz, 0.54, 0.68, 0.34, SLATE);
  chimney(b, ox + 0.22, G + 1.15, oz - 0.3, 0.42, 2, BRICK_DARK, 0.13);
  const OF = wall(ox, oz + 0.6, '+z');
  opening(l, OF, -0.2, G + 0.52, 0.22, 0.4, 'flat', STONE, BRICK);
  put(b, OF, 0.2, G + 0.36, 0.02, 0.26, 0.62, 0.04, STONE);
  put(b, OF, 0.2, G + 0.33, 0.03, 0.19, 0.56, 0.04, '#5a4938');
  for (const u of [-0.28, 0.28]) opening(l, wall(ox + 0.46, oz, '+x'), u, G + 0.52, 0.22, 0.4, 'flat', STONE, BRICK);
  a.box(0.94, 0.06, 1.22, '#ffffff', [ox, G + 0.87, oz]);
  b.box(0.8, 0.03, 0.56, IRON, [ox - 0.02, G + 0.015, -0.42]);
  b.box(0.72, 0.012, 0.48, '#6b6e6c', [ox - 0.02, G + 0.034, -0.42]);
  // pátio: barracas, carroças e os dois caminhões do terminal
  stall(b, a, -2.35, 0.75, G, '#9c5d3c');
  stall(b, a, -1.68, 0.75, G, '#a88a4c');
  stall(b, a, 0.86, 0.75, G, '#8a6a44');
  cart(d, -2.2, 1.75, G, 'sacks');
  cart(d, -1.75, 2.5, G, 'crates');
  parked(l, 1.75, 1.45, G);
  parked(l, 1.75, 2.4, G);
  crate(d, 0.1, 0.55, 0.3, G, 0.1);
  crate(d, 0.12, 0.54, 0.24, G + 0.25, 0.4);
  for (const [kx, kz] of [[0.42, 2.6], [0.62, 2.62], [0.52, 2.44]] as const) keg(d, kx, kz, G);
  for (const lx of [-0.55, 2.75]) lamp(b, g, lx, 1.95, G);
  // melhorias: 3 mais barracas e carga, 6 galpão de estocagem ao lado do escritório, 9 toldos compridos e flâmulas
  if (level >= 3) {
    stall(b, a, 1.53, 0.55, G, '#a88a4c');
    crate(d, 0.05, 2.7, 0.3, G, 0.2);
    for (let i = 0; i < 3; i++) d.box(0.3, 0.12, 0.2, i % 2 ? '#a59572' : '#968663', [-0.3 + (i % 2) * 0.05, G + 0.06 + i * 0.12, 1.2], [0, i * 0.2, 0]);
  }
  if (level >= 6) {
    b.box(0.86, 0.78, 0.56, WOOD, [ox, G + 0.39, -2.6]);
    b.box(0.94, 0.05, 0.66, ZINC, [ox, G + 0.82, -2.6], [0.1, 0, 0]);
    put(b, wall(ox + 0.43, -2.6, '+x'), 0, G + 0.32, 0.02, 0.36, 0.6, 0.04, WOOD_DARK);
  }
  if (level >= 9) {
    for (const s of [-1, 1]) {
      a.box(1.3, 0.025, 0.42, '#ffffff', [x + s * 1.42, G + 1.32, fz + 0.2], [0.34, 0, 0]);
      pennant(b, a, x + s * (cw / 2 - 0.05), cy + 0.62, z, 0.6);
    }
  }
  return { base: l.build(), detail: small.build(), moving: null, height: level >= 9 ? 3.4 : 2.85, tone: 'epoch' };
}

/** Telhado de quatro águas sobre base retangular. */
function hipBox(b: PartBuilder, x: number, y: number, z: number, hw: number, hd: number, h: number, color: string): void {
  const r = Math.abs(hw - hd);
  const [rx, rz] = hw > hd ? [r, 0.02] : [0.02, r];
  b.convex(
    [
      ...[-1, 1].flatMap((s) => [-1, 1].map((t): V3 => [x + s * hw, y, z + t * hd])),
      ...[-1, 1].flatMap((s) => [-1, 1].map((t): V3 => [x + s * rx, y + h, z + t * rz])),
    ],
    color,
  );
}

/** Caminhão da época estacionado, ampliado para a escala do pátio. */
function parked(l: T, x: number, z: number, y: number, k = 1.35): void {
  const t = layers();
  truck(t.body, t.glass, t.accent, 0, 0, 1, 0);
  const car = t.build();
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(k, k, k));
  l.body.merge(car.body, m);
  l.accent.merge(car.accent, m);
  l.glass.merge(car.glass, m);
}

/**
 * Armazém de Recursos: três naves de tijolo de empena para a frente, com porta de carga em cada andar e a viga da talha sobre a
 * do meio, plataforma coberta e, no pátio, o que ele guarda no jogo: madeira, pedra, ferro e carvão.
 */
export function epochWarehouse(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const G = 0.09;
  b.box(5.9, G, 5.9, PAVE, [0, G / 2, 0]);
  const [z, dep] = [-1.05, 3.5];
  const F = z + dep / 2;
  const c = { wall: BRICK, roof: SLATE, seam: SLATE_DARK };
  const bays = [
    [-1.84, 1.8, 1.72],
    [0, 1.88, 2.2],
    [1.84, 1.8, 1.72],
  ] as const;
  for (const [i, [x, w, h]] of bays.entries()) {
    const mid = i === 1;
    b.box(w + 0.05, 0.16, dep + 0.06, BASE, [x, G + 0.08, z]);
    const rise = 0.62;
    const top = hallZ(b, x, z, G, w, dep, h, rise, c, 0.05);
    const ang = Math.atan2(rise, w / 2);
    for (const [zz, face] of [
      [F, '+z'],
      [z - dep / 2, '-z'],
    ] as const) {
      const f = wall(x, zz, face);
      // cunhais, cordão e a empena com capa de pedra
      for (const s of [-1, 1]) {
        put(b, f, s * (w / 2 - 0.08), G + h / 2, 0.025, 0.16, h, 0.06, BRICK_DARK);
        put(b, f, s * (w / 4), G + h + rise / 2 - 0.02, 0.03, Math.hypot(rise, w / 2) + 0.04, 0.09, 0.09, STONE, -s * ang);
      }
      put(b, f, 0, G + 1.12, 0.025, w, 0.06, 0.05, STONE);
      if (face === '-z') for (const y of [0.62, 1.42]) for (const u of [-0.45, 0.45]) opening(l, f, u, G + y, 0.26, 0.38, 'none', STONE, BRICK, true);
    }
    const f = wall(x, F, '+z');
    // térreo: porta larga de duas folhas
    put(b, f, 0, G + 0.5, 0.015, 0.94, 0.96, 0.04, STONE);
    for (const s of [-1, 1]) {
      put(b, f, s * 0.205, G + 0.47, 0.03, 0.4, 0.88, 0.04, WOOD);
      for (const y of [0.18, 0.72]) put(b, f, s * 0.205, G + y, 0.055, 0.38, 0.045, 0.02, IRON);
    }
    // andar de cima: porta de carga e janelas de cada lado
    put(b, f, 0, G + 1.5, 0.015, 0.5, 0.56, 0.04, STONE);
    put(b, f, 0, G + 1.47, 0.03, 0.4, 0.5, 0.04, mid ? DARK : WOOD_DARK);
    for (const u of [-0.56, 0.56]) opening(l, f, u, G + 1.48, 0.22, 0.34, 'flat', STONE, BRICK);
    if (mid) for (const s of [-1, 1]) put(b, f, s * 0.27, G + 1.47, 0.1, 0.03, 0.5, 0.18, WOOD_DARK);
    a.box(w * 0.94, 0.085, 0.02, '#ffffff', [x, G + h - 0.05, F + 0.06]);
    b.cyl(0.13, 0.13, 0.05, STONE, [x, G + h + 0.24, F + 0.015], [Math.PI / 2, 0, 0], 9);
    g.cyl(0.09, 0.09, 0.05, '#ffffff', [x, G + h + 0.24, F + 0.028], [Math.PI / 2, 0, 0], 9);
    for (const t of [-0.9, 0.3]) {
      b.cyl(0.05, 0.05, 0.2, ZINC, [x, top + 0.13, z + t], undefined, 7);
      b.cyl(0.03, 0.12, 0.09, ZINC, [x, top + 0.27, z + t], undefined, 7);
    }
  }
  for (const s of [-1, 1] as const) for (const u of [-1.2, -0.4, 0.4, 1.2]) for (const y of [0.62, 1.38]) opening(l, wall(s * 2.74, z, s > 0 ? '+x' : '-x'), u, G + y, 0.24, 0.36, 'band', STONE, BRICK_DARK, u !== -0.4 && u !== 0.4);
  // viga da talha: presa na empena do meio, com o gancho e o fardo
  b.box(0.09, 0.11, 0.62, IRON, [0, G + 2.06, F + 0.28]);
  bar(b, [0, G + 1.82, F + 0.02], [0, G + 2.02, F + 0.42], 0.05, IRON);
  const hoist = layers();
  hoist.body.box(0.014, 0.7, 0.014, DARK, [0, 0.35, 0]);
  hoist.body.box(0.05, 0.07, 0.05, IRON, [0, 0.03, 0]);
  crate(hoist.body, 0, 0, 0.26, -0.24, 0.2);
  const anims: ModelAnim[] = [{ layers: hoist.build(), pivot: [0, G + 1.3, F + 0.5], motion: { kind: 'bob', amp: 0.09, speed: 0.5 } }];
  // plataformas de carga cobertas nas naves dos lados
  for (const s of [-1, 1]) {
    const x = s * 1.84;
    b.box(1.8, 0.16, 0.5, '#9b917c', [x, G + 0.08, F + 0.27]);
    b.box(1.86, 0.035, 0.66, ZINC, [x, G + 1.13, F + 0.34], [0.2, 0, 0]);
    for (const u of [-0.8, 0.8]) b.box(0.06, 0.94, 0.06, WOOD_DARK, [x + u, G + 0.55, F + 0.48]);
    crate(d, x - 0.62, F + 0.3, 0.26, G + 0.16, 0.1);
    d.box(0.26, 0.16, 0.2, '#968663', [x + 0.62, G + 0.24, F + 0.3], [0, 0.2, 0]);
  }
  // pátio: toras, blocos de pedra, barras de ferro e a baia do carvão
  const logs = (x: number, zz: number, rows: number) => {
    for (let r = 0; r < rows; r++) for (let i = 0; i < 4 - r; i++) b.cyl(0.095, 0.095, 1.1, (i + r) % 2 ? '#7a5c40' : '#8a6a49', [x, G + 0.095 + r * 0.165, zz + (i - (3 - r) / 2) * 0.195], [0, 0, Math.PI / 2], 7);
    for (const s of [-1, 1]) for (const k of [-1, 1]) b.box(0.05, 0.42, 0.05, WOOD_DARK, [x + s * 0.4, G + 0.21, zz + k * 0.46]);
  };
  logs(-2.1, 2.2, 3);
  for (const [bx, by, bz] of [[-0.95, 0, 2.05], [-0.62, 0, 2.08], [-0.93, 0, 2.38], [-0.6, 0, 2.4], [-0.8, 1, 2.18]] as const) b.box(0.29, 0.2, 0.27, by ? '#8b8983' : '#75736e', [bx, G + 0.1 + by * 0.2, bz], [0, bx * 0.2, 0]);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) b.box(0.95, 0.055, 0.07, i % 2 ? '#6a5a50' : '#59504b', [0.42, G + 0.09 + r * 0.075, 2.2 + (i - 1.5) * 0.095]);
  for (const s of [-1, 1]) b.box(0.07, 0.06, 0.46, WOOD_DARK, [0.42 + s * 0.32, G + 0.03, 2.2]);
  b.box(1.2, 0.2, 0.07, WOOD_DARK, [2.05, G + 0.1, 1.72]);
  for (const s of [-1, 1]) b.box(0.07, 0.2, 0.9, WOOD_DARK, [2.05 + s * 0.57, G + 0.1, 2.15]);
  // carvão bem escuro e alto: a poeira que o material pinta perto do chão clareia tudo que é baixo
  for (const [cx, cz, r, h, tone] of [[1.86, 2.08, 0.36, 0.62, '#201f1e'], [2.26, 2.1, 0.33, 0.52, '#1a1918'], [2.04, 2.4, 0.32, 0.36, '#232120']] as const) b.cyl(0.05, r, h, tone, [cx, G + h / 2, cz], [0, cx * 3, 0], 7);
  for (const [cx, cz] of [[1.62, 2.7], [2.4, 2.72], [2.2, 2.78]] as const) d.sphere(0.06, '#201f1e', [cx, G + 0.04, cz], undefined, 5);
  lamp(b, g, 1.2, 1.75, G);
  // melhorias: 3 mais estoque, 6 caixa-d'água contra incêndio, 9 flâmulas e faixa na nave do meio
  if (level >= 3) {
    logs(-2.1, 2.2, 4);
    crate(b, -0.35, 1.35, 0.3, G, 0.15);
    crate(b, 0.36, 1.42, 0.26, G, -0.1);
    for (const [kx, kz] of [[1.05, 2.55], [1.25, 2.6], [1.14, 2.38]] as const) keg(d, kx, kz, G);
  }
  if (level >= 6) {
    const [tx, ty, tz] = [1.84, G + 2.3, -2.2];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(b, [tx + sx * 0.3, ty - 0.35, tz + sz * 0.3], [tx + sx * 0.24, ty + 0.4, tz + sz * 0.24], 0.05, IRON);
    b.cyl(0.38, 0.38, 0.5, WOOD, [tx, ty + 0.65, tz], undefined, 10);
    for (const k of [0.48, 0.82]) b.cyl(0.392, 0.392, 0.03, IRON, [tx, ty + k, tz], undefined, 10);
    b.cyl(0.03, 0.43, 0.2, SLATE_DARK, [tx, ty + 1.0, tz], undefined, 10);
  }
  if (level >= 9) {
    for (const s of [-1, 1]) a.box(0.13, 1.3, 0.02, '#ffffff', [s * 0.86, G + 1.35, F + 0.075]);
    pennant(b, a, 0, G + 2.84, F - 0.2, 0.7);
  }
  return { base: l.build(), detail: small.build(), moving: null, anims, height: level >= 9 ? 3.75 : level >= 6 ? 3.6 : 3.2, tone: 'epoch' };
}

/**
 * Refinaria: a fileira de alambiques da época — cilindros de ferro deitados, assentados em alvenaria com a fornalha embaixo —
 * ligada às chaminés, ao condensador (tina comprida de madeira com água) e aos tanques rebitados. Sem torre de destilação.
 */
export function epochRefinery(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const G = 0.09;
  const PLATE = '#6e6a64';
  b.box(3.94, G, 3.94, '#8a806c', [0, G / 2, 0]);
  // quatro alambiques lado a lado, de frente para +z
  const [x0, z, len] = [-1.45, -0.35, 1.55];
  b.box(3.0, 0.5, len - 0.12, BRICK, [x0 + 1.05, G + 0.25, z]);
  b.box(3.06, 0.06, len - 0.06, STONE, [x0 + 1.05, G + 0.5, z]);
  for (let i = 0; i < 4; i++) {
    const x = x0 + i * 0.7;
    b.cyl(0.27, 0.27, len, PLATE, [x, G + 0.66, z], [Math.PI / 2, 0, 0], 12);
    for (const t of [-0.62, -0.2, 0.22, 0.62]) b.cyl(0.279, 0.279, 0.035, '#565350', [x, G + 0.66, z + t], [Math.PI / 2, 0, 0], 12);
    const F = z + len / 2;
    b.cyl(0.09, 0.09, 0.05, '#565350', [x, G + 0.66, F + 0.01], [Math.PI / 2, 0, 0], 8);
    // boca da fornalha e o cinzeiro
    b.box(0.3, 0.27, 0.05, IRON, [x, G + 0.23, F - 0.045]);
    b.box(0.2, 0.14, 0.05, '#a8602f', [x, G + 0.25, F - 0.03]);
    b.box(0.02, 0.14, 0.02, IRON, [x, G + 0.25, F]);
    // cúpula de vapor e o cano até o condensador
    b.cyl(0.1, 0.12, 0.2, '#7b766f', [x, G + 1.0, z - 0.1], undefined, 8);
    b.cyl(0.03, 0.09, 0.07, '#7b766f', [x, G + 1.13, z - 0.1], undefined, 8);
    bar(b, [x, G + 1.13, z - 0.1], [x, G + 1.13, -1.42], 0.055, '#8b6f52');
    bar(b, [x, G + 1.15, -1.42], [x, G + 0.6, -1.5], 0.055, '#8b6f52');
    if (i < 3) b.box(0.13, 0.32, len - 0.14, BRICK, [x + 0.35, G + 0.66, z]);
  }
  a.box(3.08, 0.05, 0.02, '#ffffff', [x0 + 1.05, G + 0.5, z + len / 2 - 0.02]);
  // passadiço sobre os alambiques
  b.box(2.9, 0.035, 0.24, WOOD_LIGHT, [x0 + 1.05, G + 0.99, z + 0.36]);
  for (const k of [0, 1, 2, 3, 4]) bar(d, [x0 - 0.35 + k * 0.7, G + 1.0, z + 0.47], [x0 - 0.35 + k * 0.7, G + 1.26, z + 0.47], 0.03, IRON);
  bar(d, [x0 - 0.35, G + 1.25, z + 0.47], [x0 + 2.45, G + 1.25, z + 0.47], 0.028, IRON);
  // condensador: tina de tábuas com água e a tubulação mergulhada
  b.box(3.0, 0.42, 0.52, WOOD, [x0 + 1.05, G + 0.27, -1.62]);
  for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) b.box(0.07, 0.48, 0.05, WOOD_DARK, [x0 - 0.42 + i * 0.49, G + 0.27, -1.62 + s * 0.27]);
  g.box(2.88, 0.015, 0.4, '#ffffff', [x0 + 1.05, G + 0.485, -1.62]);
  // chaminés de tijolo, no canal de fumaça da ponta
  const smoke: [number, number, number][] = [];
  b.box(0.52, 0.42, 1.3, BRICK_DARK, [1.0, G + 0.21, -0.62]);
  for (const [zz, h] of [[-1.05, 3.0], [-0.3, 2.6]] as const) {
    b.box(0.48, 0.5, 0.48, BRICK, [1.0, G + 0.45, zz]);
    b.box(0.54, 0.06, 0.54, STONE, [1.0, G + 0.72, zz]);
    b.cyl(0.13, 0.21, h - 0.7, BRICK, [1.0, G + 0.7 + (h - 0.7) / 2, zz], undefined, 8);
    b.cyl(0.18, 0.15, 0.12, BRICK_DARK, [1.0, G + h, zz], undefined, 8);
    b.cyl(0.1, 0.1, 0.02, DARK, [1.0, G + h + 0.065, zz], undefined, 8);
    a.cyl(0.158, 0.164, 0.11, '#ffffff', [1.0, G + h - 0.35, zz], undefined, 8);
    smoke.push([1.0, G + h + 0.1, zz]);
  }
  // tanques de chapa rebitada, com teto cônico e escada
  const tank = (x: number, zz: number, r: number, h: number) => {
    b.cyl(r + 0.05, r + 0.06, 0.07, '#7c745f', [x, G + 0.035, zz], undefined, 12);
    b.cyl(r, r, h, '#7d766a', [x, G + h / 2 + 0.05, zz], undefined, 12);
    for (let k = 1; k < 3; k++) b.cyl(r + 0.008, r + 0.008, 0.022, '#5c5750', [x, G + 0.05 + (h * k) / 3, zz], undefined, 12);
    a.cyl(r + 0.01, r + 0.01, 0.075, '#ffffff', [x, G + h - 0.04, zz], undefined, 12);
    b.cyl(0.03, r + 0.03, 0.15, '#645f57', [x, G + h + 0.12, zz], undefined, 12);
    for (const s of [-1, 1]) bar(d, [x + s * 0.06, G, zz + r + 0.03], [x + s * 0.06, G + h + 0.06, zz + r + 0.03], 0.02, IRON);
    for (let i = 1; i < 6; i++) d.box(0.12, 0.014, 0.014, IRON, [x, G + (i * h) / 6, zz + r + 0.03]);
  };
  tank(1.48, 1.35, 0.42, 0.88);
  tank(0.52, 1.45, 0.38, 0.72);
  // casa de bombas e a carga de barris
  b.box(0.78, 0.6, 0.62, BRICK, [-1.45, G + 0.3, 1.38]);
  roofX(b, -1.45, G + 0.6, 1.38, 0.78, 0.62, 0.22, SLATE, SLATE_DARK, 0.06);
  b.gable(0.78, 0.62, 0.22, BRICK, [-1.45, G + 0.6, 1.38]);
  const P = wall(-1.45, 1.69, '+z');
  put(b, P, -0.17, G + 0.26, 0.02, 0.24, 0.5, 0.04, STONE);
  put(b, P, -0.17, G + 0.24, 0.03, 0.17, 0.46, 0.04, '#5a4938');
  opening(l, P, 0.18, G + 0.34, 0.2, 0.26, 'flat', STONE, BRICK);
  a.box(0.8, 0.05, 0.02, '#ffffff', [-1.45, G + 0.56, 1.7]);
  bar(b, [-1.06, G + 0.16, 1.2], [0.16, G + 0.16, 1.36], 0.06, IRON);
  bar(b, [0.86, G + 0.16, 1.3], [1.1, G + 0.16, 1.3], 0.06, IRON);
  bar(b, [-0.75, G + 0.16, 0.42], [-0.75, G + 0.16, 1.2], 0.05, IRON);
  const barrels = (x: number, zz: number) => {
    for (const [i, r] of [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1]] as const) d.cyl(0.09, 0.09, 0.26, r ? '#735b40' : '#6d5a40', [x + i * 0.19, G + 0.09 + r * 0.16, zz], [Math.PI / 2, 0, 0], 8);
  };
  barrels(-0.72, 1.66);
  // melhorias: 3 mais barris, 6 tanque alto, 9 flâmula e outro tanque
  if (level >= 3) {
    barrels(-0.72, 1.36);
    for (const kx of [-1.86, -1.7]) keg(d, kx, 0.72, G);
  }
  if (level >= 6) tank(1.68, 0.28, 0.24, 1.3);
  if (level >= 9) {
    tank(1.62, -1.55, 0.32, 1.05);
    pennant(b, a, -1.75, G + 0.7, 1.38, 0.85);
  }
  return { base: l.build(), detail: small.build(), moving: null, height: 3.3, smoke, tone: 'epoch' };
}

/**
 * Termelétrica a carvão de 1914 (24/12): casa de caldeiras e sala de máquinas de tijolo, lado a lado, duas chaminés altas
 * e o pátio de carvão com a carroça e a rampa até a boca das fornalhas. Desenho do jogo, sem uma usina real de modelo.
 */
export function epochCoalPlant(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const G = 0.08;
  b.box(3.86, G, 3.86, '#857b69', [0, G / 2, 0]);
  // sala de máquinas (frente) e casa de caldeiras (mais alta, atrás), telhado de duas águas ao longo de x
  const [mx, mz, mw, md, mh] = [-0.55, 0.95, 2.5, 1.1, 0.95];
  const [cx, cz, cw, cd, ch] = [-0.55, -0.12, 2.5, 1.04, 1.35];
  b.box(mw, mh, md, BRICK, [mx, G + mh / 2, mz]);
  b.gable(mw, md, 0.36, BRICK, [mx, G + mh, mz]);
  roofX(b, mx, G + mh, mz, mw, md, 0.36, SLATE, SLATE_DARK);
  b.box(cw, ch, cd, BRICK_DARK, [cx, G + ch / 2, cz]);
  b.gable(cw, cd, 0.36, BRICK_DARK, [cx, G + ch, cz]);
  roofX(b, cx, G + ch, cz, cw, cd, 0.36, ZINC, '#5f6463');
  // lanternim de ventilação na cumeeira das caldeiras
  b.box(1.5, 0.16, 0.26, WOOD_DARK, [cx, G + ch + 0.42, cz]);
  roofX(b, cx, G + ch + 0.5, cz, 1.5, 0.3, 0.1, ZINC, '#5f6463', 0.05);
  // embasamento, cornija e pilastras da fachada, com janelões entre elas
  const F = mz + md / 2;
  b.box(mw + 0.06, 0.14, md + 0.06, BASE, [mx, G + 0.07, mz]);
  b.box(mw + 0.04, 0.06, 0.05, STONE, [mx, G + mh - 0.06, F + 0.01]);
  a.box(mw - 0.1, 0.06, 0.02, '#ffffff', [mx, G + mh - 0.14, F + 0.02]);
  for (let i = 0; i <= 5; i++) b.box(0.1, mh - 0.1, 0.06, BRICK_DARK, [mx - mw / 2 + 0.05 + i * ((mw - 0.1) / 5), G + (mh - 0.1) / 2, F + 0.015]);
  const front = wall(mx, F, '+z');
  for (let i = 0; i < 5; i++) {
    const u = -mw / 2 + 0.05 + (i + 0.5) * ((mw - 0.1) / 5);
    if (i === 2) {
      put(b, front, u, G + 0.31, 0.02, 0.36, 0.6, 0.04, STONE);
      put(b, front, u, G + 0.29, 0.03, 0.28, 0.54, 0.04, '#4f5a4f');
      put(b, front, u, G + 0.29, 0.055, 0.014, 0.54, 0.01, DARK);
    } else opening(l, front, u, G + 0.48, 0.24, 0.44, 'flat', STONE, BRICK);
  }
  const side = wall(mx - mw / 2, mz, '-x');
  for (const u of [-0.27, 0.27]) opening(l, side, u, G + 0.48, 0.22, 0.42, 'flat', STONE, BRICK, true);
  // janelas altas das caldeiras, por cima do telhado da sala de máquinas
  for (let i = 0; i < 4; i++) g.box(0.26, 0.16, 0.02, '#ffffff', [cx - 0.9 + i * 0.6, G + 0.75, cz - cd / 2 - 0.005]);
  // bocas de carvão nos fundos, sob o alpendre de zinco
  const B = cz - cd / 2;
  for (let i = 0; i < 4; i++) {
    b.box(0.32, 0.34, 0.05, IRON, [cx - 0.9 + i * 0.6, G + 0.24, B - 0.01]);
    b.box(0.2, 0.15, 0.05, '#a8602f', [cx - 0.9 + i * 0.6, G + 0.25, B - 0.03]);
  }
  b.box(2.4, 0.035, 0.34, ZINC, [cx, G + 0.58, B - 0.16], [-0.18, 0, 0]);
  for (const k of [-1.1, 0, 1.1]) bar(b, [cx + k, G, B - 0.3], [cx + k, G + 0.56, B - 0.3], 0.04, WOOD_DARK);
  // duas chaminés de tijolo e o canal de fumaça que as liga às caldeiras
  const smoke: [number, number, number][] = [];
  b.box(0.7, 0.4, 0.34, BRICK_DARK, [1.0, G + 0.2, -0.1]);
  for (const [z, h] of [[-0.62, 3.5], [0.42, 3.2]] as const) {
    const x = 1.38;
    b.box(0.34, 0.3, 0.6, BRICK_DARK, [x, G + 0.15, z + (z < 0 ? 0.35 : -0.35)]);
    b.box(0.6, 0.62, 0.6, BRICK, [x, G + 0.31, z]);
    b.box(0.67, 0.07, 0.67, STONE, [x, G + 0.65, z]);
    b.cyl(0.15, 0.255, h - 0.68, BRICK, [x, G + 0.68 + (h - 0.68) / 2, z], undefined, 10);
    for (const t of [0.35, 0.7]) b.cyl(0.262 - 0.105 * t, 0.268 - 0.105 * t, 0.045, IRON, [x, G + 0.68 + (h - 0.68) * t, z], undefined, 10);
    a.cyl(0.176, 0.182, 0.12, '#ffffff', [x, G + h - 0.34, z], undefined, 10);
    b.cyl(0.215, 0.165, 0.14, BRICK_DARK, [x, G + h, z], undefined, 10);
    b.cyl(0.12, 0.12, 0.02, DARK, [x, G + h + 0.075, z], undefined, 10);
    smoke.push([x, G + h + 0.12, z]);
  }
  // pátio de carvão: montes entre pranchas, carrinho e pá
  b.box(3.3, 0.012, 1.0, '#4b4640', [-0.15, G + 0.006, -1.42]);
  for (const [x, z, r, h] of [[-1.25, -1.5, 0.44, 0.44], [-0.55, -1.52, 0.5, 0.52], [0.2, -1.48, 0.42, 0.4]] as const) b.cyl(0.05, r, h, '#2a2826', [x, G + h / 2, z], [0, x, 0], 7);
  for (const x of [-1.76, 0.72]) b.box(0.05, 0.24, 0.9, WOOD_DARK, [x, G + 0.12, -1.42]);
  b.box(2.5, 0.24, 0.05, WOOD_DARK, [-0.52, G + 0.12, -1.86]);
  cart(d, 0.84, -1.5, G, 'sacks');
  // torre de água de madeira sobre cavalete, para as caldeiras
  for (const [x, z] of [[1.2, 1.2], [1.6, 1.2], [1.2, 1.6], [1.6, 1.6]] as const) bar(b, [x, G, z], [1.4 + (x - 1.4) * 0.8, G + 0.85, 1.4 + (z - 1.4) * 0.8], 0.05, WOOD_DARK);
  b.box(0.52, 0.05, 0.52, WOOD_DARK, [1.4, G + 0.87, 1.4]);
  b.cyl(0.27, 0.29, 0.48, WOOD, [1.4, G + 1.13, 1.4], undefined, 10);
  for (const y of [0.98, 1.26]) b.cyl(0.293, 0.297, 0.03, IRON, [1.4, G + y, 1.4], undefined, 10);
  b.cyl(0.02, 0.33, 0.2, SLATE, [1.4, G + 1.47, 1.4], undefined, 10);
  bar(d, [1.18, G + 0.95, 1.4], [0.72, G + 0.75, 1.3], 0.04, IRON);
  // isoladores e postes da saída de energia
  for (const x of [-1.6, -1.45, -1.3]) d.cyl(0.02, 0.026, 0.08, '#d6cfbd', [x, G + mh + 0.12, F - 0.03], undefined, 6);
  // melhorias: 3 lampiões e sacos, 6 outro monte de carvão, 9 flâmula
  if (level >= 3) {
    lamp(d, small.glass, 0.95, 1.72, G);
    for (const [i, x] of [-1.75, -1.6].entries()) keg(d, x, 1.72 - i * 0.02, G);
  }
  if (level >= 6) b.cyl(0.04, 0.3, 0.34, '#2f2c29', [1.62, G + 0.17, -1.12], undefined, 7);
  // nível 2 (3.6.0): caldeiras a óleo, com dois tanques de chapa rebitada no lugar dos montes e a linha até as fornalhas
  if (level >= 2) {
    b.box(2.42, 0.52, 0.98, '#8d8371', [-0.52, G + 0.26, -1.42]);
    for (const x of [-1.12, 0.06]) {
      b.cyl(0.42, 0.42, 0.72, '#6a5a50', [x, G + 0.86, -1.42], undefined, 12);
      for (const y of [0.62, 0.9, 1.16]) b.cyl(0.428, 0.428, 0.03, IRON, [x, G + y, -1.42], undefined, 12);
      b.cyl(0.03, 0.44, 0.16, ZINC, [x, G + 1.3, -1.42], undefined, 12);
      a.cyl(0.43, 0.43, 0.09, '#ffffff', [x, G + 1.03, -1.42], undefined, 12);
      bar(b, [x, G + 0.62, -1.02], [x, G + 0.62, B + 0.02], 0.06, IRON);
    }
    bar(b, [-1.5, G + 0.62, -0.96], [0.5, G + 0.62, -0.96], 0.06, IRON);
  }
  if (level >= 9) pennant(b, a, mx - mw / 2 + 0.1, G + mh + 0.1, F - 0.1, 0.8);
  return { base: l.build(), detail: small.build(), moving: null, height: 3.8, smoke, tone: 'epoch' };
}

/** Bicicleta encostada, de lado (ao longo de x). */
function bicycle(b: PartBuilder, x: number, z: number, y: number): void {
  for (const s of [-1, 1]) {
    const ring = new THREE.TorusGeometry(0.085, 0.011, 3, 10);
    b.add(ring, DARK, { pos: [x + s * 0.13, y + 0.095, z] });
  }
  for (const [p, q] of [
    [[-0.13, 0.095], [-0.05, 0.21]],
    [[-0.05, 0.21], [0.1, 0.21]],
    [[-0.13, 0.095], [0, 0.09]],
    [[0, 0.09], [0.1, 0.21]],
    [[0.13, 0.095], [0.09, 0.25]],
  ] as const)
    bar(b, [x + p[0], y + p[1], z], [x + q[0], y + q[1], z], 0.02, IRON);
  b.box(0.07, 0.02, 0.035, WOOD_DARK, [x - 0.06, y + 0.235, z]);
  b.box(0.02, 0.02, 0.13, IRON, [x + 0.09, y + 0.255, z]);
}

/**
 * Delegacia: prédio cívico eduardiano de tijolo e pedra, em dois andares, com a empena sobre a entrada, os lampiões da porta e o
 * pátio gradeado. No lugar da viatura, bicicletas. Sem distintivo nem letreiro.
 */
export function epochPolice(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const G = 0.08;
  b.box(1.96, G, 1.96, PAVE, [0, G / 2, 0]);
  const [z, w, dep, h] = [-0.3, 1.66, 1.1, 1.24];
  b.box(w + 0.05, 0.14, dep + 0.05, BASE, [0, G + 0.07, z]);
  b.box(w, h, dep, BRICK, [0, G + h / 2, z]);
  b.box(w + 0.03, 0.05, dep + 0.03, STONE, [0, G + 0.66, z]);
  b.box(w + 0.14, 0.07, dep + 0.14, STONE, [0, G + h, z]);
  a.box(w + 0.02, 0.06, dep + 0.02, '#ffffff', [0, G + h - 0.075, z]);
  hipBox(b, 0, G + h + 0.035, z, w / 2 + 0.06, dep / 2 + 0.06, 0.44, SLATE);
  chimney(b, -0.62, G + h + 0.1, z - 0.22, 0.46, 3, BRICK_DARK, 0.12);
  chimney(b, 0.62, G + h + 0.1, z - 0.22, 0.46, 3, BRICK_DARK, 0.12);
  const fz = z + dep / 2;
  const F = wall(0, fz, '+z');
  const y1 = G + 0.42;
  const y2 = G + 0.93;
  for (const s of [-1, 1]) {
    opening(l, F, s * 0.56, y1, 0.24, 0.32, 'flat', STONE, BRICK);
    opening(l, F, s * 0.56, y2, 0.22, 0.32, 'none', STONE, BRICK);
    for (const zz of [fz, z - dep / 2]) for (let i = 0; i < 4; i++) b.box(i % 2 ? 0.13 : 0.09, 0.12, i % 2 ? 0.09 : 0.13, STONE, [s * (w / 2 + 0.015 - (i % 2 ? 0.065 : 0.045)), G + 0.24 + i * 0.26, zz + Math.sign(zz - z) * (0.015 - (i % 2 ? 0.045 : 0.065))]);
    const side = wall((s * w) / 2, z, s > 0 ? '+x' : '-x');
    for (const u of [-0.26, 0.26]) {
      opening(l, side, u, y1, 0.2, 0.3, 'none', STONE, BRICK, true);
      opening(l, side, u, y2, 0.2, 0.32, 'none', STONE, BRICK, true);
      // grades no térreo: as celas ficam nos fundos
      for (const k of [-0.06, 0, 0.06]) put(b, side, u + k, y1, 0.045, 0.014, 0.3, 0.012, IRON);
    }
  }
  for (const u of [-0.5, 0, 0.5]) for (const y of [y1, y2]) opening(l, wall(0, z - dep / 2, '-z'), u, y, 0.2, 0.28, 'none', STONE, BRICK, true);
  // corpo da entrada: saliente, com a empena de pedra e a janela tripla em cima
  b.side(
    [
      [-0.3, 0],
      [0.3, 0],
      [0.3, h + 0.04],
      [0, h + 0.36],
      [-0.3, h + 0.04],
    ],
    0.4,
    BRICK,
    [0, G, fz - 0.1],
  );
  const C = wall(0, fz + 0.1, '+z');
  for (const s of [-1, 1]) {
    put(b, C, s * 0.16, G + h + 0.2, 0.02, 0.46, 0.06, 0.09, STONE, -s * 0.817);
    b.box(0.44, 0.03, 0.44, SLATE, [s * 0.165, G + h + 0.225, fz - 0.1], [0, 0, -s * 0.817]);
    put(b, C, s * 0.2, G + 0.38, 0.03, 0.07, 0.56, 0.07, STONE);
    // lampiões da porta
    bar(b, [s * 0.26, G + 0.62, fz + 0.12], [s * 0.26, G + 0.66, fz + 0.24], 0.024, IRON);
    g.box(0.085, 0.12, 0.085, '#ffffff', [s * 0.26, G + 0.58, fz + 0.24]);
    b.box(0.11, 0.03, 0.11, IRON, [s * 0.26, G + 0.655, fz + 0.24]);
  }
  put(b, C, 0, G + 0.69, 0.04, 0.5, 0.07, 0.1, STONE);
  put(b, C, 0, G + 0.38, 0.015, 0.3, 0.56, 0.04, '#4a3d30');
  put(b, C, 0, G + 0.38, 0.037, 0.014, 0.56, 0.01, DARK);
  for (const u of [-0.14, 0, 0.14]) opening(l, C, u, y2 + 0.02, 0.09, 0.3, 'none', STONE, BRICK, true);
  a.box(0.34, 0.05, 0.02, '#ffffff', [0, G + h - 0.075, fz + 0.115]);
  for (let i = 0; i < 2; i++) b.box(0.5 + i * 0.08, 0.1 - i * 0.05, 0.1, i ? '#9b917c' : STONE, [0, G + (0.1 - i * 0.05) / 2, fz + 0.15 + i * 0.1]);
  // grade baixa na frente, com pilares e a passagem livre
  for (const s of [-1, 1]) {
    for (const xx of [0.32, 0.92]) {
      b.box(0.09, 0.3, 0.09, BRICK_DARK, [s * xx, G + 0.15, 0.9]);
      b.box(0.12, 0.035, 0.12, STONE, [s * xx, G + 0.31, 0.9]);
    }
    b.box(0.52, 0.08, 0.06, STONE, [s * 0.62, G + 0.04, 0.9]);
    bar(b, [s * 0.36, G + 0.25, 0.9], [s * 0.88, G + 0.25, 0.9], 0.026, IRON);
    for (let i = 0; i < 6; i++) d.box(0.013, 0.2, 0.013, IRON, [s * (0.42 + i * 0.08), G + 0.17, 0.9]);
  }
  bicycle(b, -0.62, 0.4, G);
  // quadro de avisos com papéis lisos
  b.box(0.3, 0.2, 0.025, WOOD_DARK, [0.62, G + 0.3, 0.46]);
  for (const k of [-0.07, 0.06]) b.box(0.09, 0.13, 0.012, '#cdbf9d', [0.62 + k, G + 0.3, 0.477]);
  for (const s of [-1, 1]) b.box(0.025, 0.36, 0.025, WOOD_DARK, [0.62 + s * 0.14, G + 0.18, 0.455]);
  // melhorias: 3 mais bicicletas e banco, 6 sala do rádio-telégrafo no telhado, 9 flâmula e faixas
  if (level >= 3) {
    bicycle(b, -0.6, 0.55, G);
    bench(d, 0.62, 0.64, G, 0);
  }
  if (level >= 6) {
    b.box(0.34, 0.24, 0.34, STONE, [0, G + h + 0.52, z]);
    for (const s of [-1, 1]) g.box(0.2, 0.12, 0.01, '#ffffff', [0, G + h + 0.54, z + s * 0.174]);
    b.cyl(0.02, 0.27, 0.16, SLATE_DARK, [0, G + h + 0.72, z], [0, Math.PI / 4, 0], 4);
  }
  if (level >= 9) {
    pennant(b, a, 0, G + h + 0.78, z, 0.55);
    for (const s of [-1, 1]) a.box(0.08, 0.6, 0.015, '#ffffff', [s * 0.36, G + 0.84, fz + 0.035]);
  }
  return { base: l.build(), detail: small.build(), moving: null, height: level >= 9 ? 2.75 : level >= 6 ? 2.2 : 2.05, tone: 'epoch' };
}

/**
 * Escola: bloco central com as janelas altas das salas, uma ala de entrada recuada de cada lado e a torrinha do sino (o tipo
 * comum do fim do século XIX), com o pátio de recreio, o telheiro e a cerca. Sem ônibus e sem relógio.
 */
export function epochSchool(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const G = 0.08;
  const ROOF = '#755648';
  const SEAM = '#624237';
  b.box(3.94, G, 3.94, GRASS, [0, G / 2, 0]);
  b.box(3.5, 0.015, 1.72, '#a39880', [0, G + 0.007, 0.92]);
  // bloco das salas, com três grupos de janelas altas
  const [z, w, dep, h, rise] = [-0.82, 2.3, 1.5, 1.2, 0.66];
  const fz = z + dep / 2;
  b.box(w + 0.05, 0.16, dep + 0.05, BASE, [0, G + 0.08, z]);
  b.box(w, h, dep, BRICK, [0, G + h / 2, z]);
  b.gable(w, dep, rise, BRICK, [0, G + h, z]);
  roofX(b, 0, G + h, z, w, dep, rise, ROOF, SEAM, 0.12);
  a.box(w + 0.02, 0.06, dep + 0.02, '#ffffff', [0, G + h - 0.06, z]);
  const F = wall(0, fz, '+z');
  const R = wall(0, z - dep / 2, '-z');
  for (const u of [-0.76, 0, 0.76]) {
    for (const k of [-0.18, 0.18]) opening(l, F, u + k, G + 0.66, 0.24, 0.68, 'none', STONE, BRICK);
    put(b, F, u, G + 1.05, 0.03, 0.72, 0.07, 0.08, STONE);
    opening(l, R, u, G + 0.66, 0.46, 0.62, 'none', STONE, BRICK, true);
  }
  for (const u of [-1.12, -0.38, 0.38, 1.12]) put(b, F, u, G + h / 2, 0.025, 0.1, h, 0.06, BRICK_DARK);
  // empena sobre as janelas do meio
  b.side(
    [
      [-0.46, 0],
      [0.46, 0],
      [0, 0.5],
    ],
    0.6,
    BRICK,
    [0, G + h - 0.02, fz - 0.28],
  );
  for (const s of [-1, 1]) {
    b.box(0.72, 0.04, 0.74, ROOF, [s * 0.25, G + h + 0.265, fz - 0.29], [0, 0, -s * 0.827]);
    put(b, wall(0, fz + 0.02, '+z'), s * 0.23, G + h + 0.23, 0.03, 0.66, 0.06, 0.06, STONE, -s * 0.827);
  }
  b.cyl(0.11, 0.11, 0.05, STONE, [0, G + h + 0.16, fz + 0.025], [Math.PI / 2, 0, 0], 9);
  g.cyl(0.075, 0.075, 0.05, '#ffffff', [0, G + h + 0.16, fz + 0.037], [Math.PI / 2, 0, 0], 9);
  // alas de entrada recuadas
  for (const s of [-1, 1] as const) {
    const [x, wz, ww, wd, wh] = [s * 1.5, z - 0.12, 0.72, 1.06, 0.92];
    b.box(ww + 0.05, 0.14, wd + 0.05, BASE, [x, G + 0.07, wz]);
    b.box(ww, wh, wd, BRICK, [x, G + wh / 2, wz]);
    b.box(ww + 0.09, 0.06, wd + 0.09, STONE, [x, G + wh, wz]);
    hipBox(b, x, G + wh + 0.03, wz, ww / 2 + 0.05, wd / 2 + 0.05, 0.36, ROOF);
    const f = wall(x, wz + wd / 2, '+z');
    opening(l, f, 0, G + 0.6, 0.3, 0.22, 'arch', STONE, BRICK);
    put(b, f, 0, G + 0.3, 0.02, 0.38, 0.56, 0.05, STONE);
    put(b, f, 0, G + 0.28, 0.035, 0.28, 0.5, 0.05, '#51604f');
    put(b, f, 0, G + 0.28, 0.063, 0.014, 0.5, 0.01, DARK);
    b.box(0.46, 0.06, 0.18, STONE, [x, G + 0.03, wz + wd / 2 + 0.09]);
    for (const u of [-0.24, 0.24]) opening(l, wall(x + (s * ww) / 2, wz, s > 0 ? '+x' : '-x'), u, G + 0.5, 0.22, 0.42, 'flat', STONE, BRICK);
    opening(l, wall(x, wz - wd / 2, '-z'), 0, G + 0.5, 0.24, 0.42, 'none', STONE, BRICK, true);
  }
  chimney(b, -0.82, G + h + 0.4, z - 0.3, 0.5, 2, BRICK_DARK, 0.13);
  // torrinha do sino na cumeeira
  const ty = G + h + rise;
  b.box(0.36, 0.24, 0.36, STONE, [0, ty + 0.06, z]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.05, 0.32, 0.05, STONE, [sx * 0.13, ty + 0.33, z + sz * 0.13]);
  b.box(0.4, 0.045, 0.4, STONE, [0, ty + 0.5, z]);
  b.cyl(0.01, 0.3, 0.3, ROOF, [0, ty + 0.67, z], [0, Math.PI / 4, 0], 4);
  b.sphere(0.03, IRON, [0, ty + 0.83, z], undefined, 5);
  const bell = layers();
  bell.body.cyl(0.04, 0.085, 0.12, '#8d7440', [0, -0.09, 0], undefined, 8);
  bell.body.box(0.02, 0.06, 0.02, IRON, [0, -0.01, 0]);
  const anims: ModelAnim[] = [{ layers: bell.build(), pivot: [0, ty + 0.46, z], motion: { kind: 'swing', axis: 'z', amp: 0.35, speed: 2.2 } }];
  // recreio: telheiro com bancos, gangorra, árvores e a cerca de ripas com a passagem
  const [sx0, sz0] = [-1.5, 0.62];
  b.box(0.7, 0.03, 0.5, ROOF, [sx0, G + 0.62, sz0], [0.16, 0, 0]);
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.035, 0.6 - t * 0.03, 0.035, WOOD_DARK, [sx0 + s * 0.3, G + 0.3, sz0 + t * 0.19]);
  bench(d, sx0, sz0 - 0.04, G, 0);
  b.box(0.09, 0.14, 0.1, WOOD_DARK, [0.75, G + 0.07, 1.05]);
  b.box(0.86, 0.03, 0.1, WOOD_LIGHT, [0.75, G + 0.17, 1.05], [0, 0, 0.2]);
  for (const s of [-1, 1]) b.box(0.02, 0.09, 0.09, IRON, [0.75 + s * 0.3, G + 0.2 + s * 0.06, 1.05]);
  tree(b, 1.5, 0.85, G, 1.0);
  tree(b, -1.62, 1.5, G, 0.8);
  for (const s of [-1, 1]) {
    for (const y of [0.1, 0.24]) b.box(1.58, 0.028, 0.02, WOOD_LIGHT, [s * 1.1, G + y, 1.88]);
    for (let i = 0; i < 12; i++) d.box(0.05, 0.32, 0.018, i % 2 ? WOOD_LIGHT : '#a68d69', [s * (0.36 + i * 0.134), G + 0.16, 1.895]);
    b.box(0.09, 0.44, 0.09, STONE, [s * 0.3, G + 0.22, 1.88]);
    a.box(0.1, 0.06, 0.1, '#ffffff', [s * 0.3, G + 0.38, 1.88]);
    for (const y of [0.1, 0.24]) b.box(0.02, 0.028, 1.7, WOOD_LIGHT, [s * 1.88, G + y, 1.04]);
  }
  lamp(b, g, 0.45, 1.62, G);
  // melhorias: 3 horta da escola, 6 oficina nos fundos do pátio, 9 flâmula e faixas
  if (level >= 3) {
    b.box(0.72, 0.05, 0.5, '#5f4d3a', [-0.75, G + 0.025, 1.5]);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) d.sphere(0.045, r % 2 ? '#6f7d49' : '#5c6b40', [-1.0 + i * 0.125, G + 0.08, 1.34 + r * 0.16], undefined, 5);
  }
  if (level >= 6) {
    b.box(0.62, 0.52, 0.42, WOOD, [1.5, G + 0.26, 0.34]);
    roofX(b, 1.5, G + 0.52, 0.34, 0.62, 0.42, 0.17, SLATE, SLATE_DARK, 0.06);
    b.gable(0.6, 0.42, 0.17, WOOD, [1.5, G + 0.52, 0.34]);
    const f = wall(1.5, 0.55, '+z');
    put(b, f, -0.12, G + 0.21, 0.02, 0.18, 0.4, 0.04, WOOD_DARK);
    opening(l, f, 0.16, G + 0.3, 0.16, 0.18, 'none', STONE, BRICK, true);
  }
  if (level >= 9) {
    pennant(b, a, 0.5, G + h + rise, z, 0.8);
    for (const s of [-1, 1]) a.box(0.09, 0.8, 0.015, '#ffffff', [s * 0.38, G + 0.66, fz + 0.065]);
  }
  return { base: l.build(), detail: small.build(), moving: null, anims, height: 2.9, tone: 'epoch' };
}
