import * as THREE from 'three';
import type { BuildingModel, ModelAnim } from './buildingModels.ts';
import { bar, keg } from './epochBarracks.ts';
import { hallZ, lamp, pennant, sacks, wall } from './epochCivic.ts';
import { crate } from './epochFactory.ts';
import { IRON, opening, put, type V3 } from './epochHomeKit.ts';
import { cart, roofX } from './epochTrade.ts';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';

/**
 * Fazenda, Poço de petróleo, Siderúrgica, Silo, Tanque de petróleo, Serraria, Pedreira, Mina e Mina de diamante da Grande Guerra (24/12,
 * `docs/ARQUITETURA_EPOCA.md`): iguais para todos os países, no terreno do jogo normal (3,86 × 3,86). As máquinas são as
 * comuns da época (alto-forno, castelete, guindaste de mastro, locomóvel); o desenho é do jogo, sem um lugar real de modelo.
 */
const G = 0.08;
const DARK = '#2c2825';
const WOOD = '#7d6248';
const WOOD_DARK = '#574332';
const WOOD_LIGHT = '#98805f';
const FRESH = '#b89a6c';
const BRICK = '#86604e';
const BRICK_DARK = '#694a3d';
const STONE = '#c2b492';
const BASE = '#7f766a';
const ZINC = '#7c8180';
const ZINC_DARK = '#5f6463';
const SLATE = '#5d6163';
const SLATE_DARK = '#484b4d';
const RUST = '#6b4c3d';
const PLATE = '#5b5651';
const EARTH = '#857757';
const ROCK = '#9a9181';
const ROCK_DARK = '#7d7567';
const COAL = '#2a2826';
const EMBER = '#d9772f';
const WHITE = '#ffffff';

const ground = (b: PartBuilder, color: string) => b.box(3.86, G, 3.86, color, [0, G / 2, 0]);
/** Monte solto (carvão, minério, areia): cone facetado. */
const heap = (b: PartBuilder, x: number, z: number, r: number, h: number, color: string) => b.cyl(r * 0.12, r, h, color, [x, G + h / 2, z], [0, x + z, 0], 7);
/** Pedra facetada. */
const rock = (b: PartBuilder, x: number, y: number, z: number, s: number, color: string) => b.add(new THREE.IcosahedronGeometry(s, 0), color, { pos: [x, y, z], rot: [x, z, 0], scale: [1.25, 0.8, 1] });
const finish = (l: { build(): ModelLayers }, small: { build(): ModelLayers }, height: number, smoke: V3[], anims?: ModelAnim[]): BuildingModel => ({
  base: l.build(),
  detail: small.build(),
  moving: null,
  height,
  tone: 'epoch',
  ...(smoke.length ? { smoke } : {}),
  ...(anims ? { anims } : {}),
});

/** Chaminé de tijolo com base, cintas, a faixa da nação e a coroa. Devolve a boca. */
function stack(b: PartBuilder, a: PartBuilder, x: number, z: number, h: number, r = 0.17): V3 {
  b.box(r * 2.9, 0.5, r * 2.9, BRICK_DARK, [x, G + 0.25, z]);
  b.box(r * 3.2, 0.06, r * 3.2, STONE, [x, G + 0.52, z]);
  b.cyl(r * 0.72, r * 1.2, h - 0.55, BRICK, [x, G + 0.55 + (h - 0.55) / 2, z], undefined, 10);
  for (const t of [0.35, 0.68]) b.cyl(r * (1.24 - 0.48 * t), r * (1.28 - 0.48 * t), 0.04, IRON, [x, G + 0.55 + (h - 0.55) * t, z], undefined, 10);
  a.cyl(r * 0.84, r * 0.87, 0.1, WHITE, [x, G + h - 0.24, z], undefined, 10);
  b.cyl(r * 1.02, r * 0.76, 0.1, BRICK_DARK, [x, G + h, z], undefined, 10);
  b.cyl(r * 0.6, r * 0.6, 0.02, DARK, [x, G + h + 0.055, z], undefined, 8);
  return [x, G + h + 0.1, z];
}

/** Roda de raios no plano xy (gira em torno de z), centrada na origem. */
function spoked(b: PartBuilder, r: number, color: string): void {
  b.add(new THREE.TorusGeometry(r, r * 0.09, 4, 14), color);
  for (let i = 0; i < 3; i++) b.box(r * 2, r * 0.09, r * 0.09, color, [0, 0, 0], [0, 0, (i * Math.PI) / 3]);
  b.cyl(r * 0.16, r * 0.16, r * 0.4, IRON, [0, 0, 0], [Math.PI / 2, 0, 0], 6);
}

/** Vagonete de mina, sobre a origem, comprido em z. */
function tub(load: string): ModelLayers {
  const t = layers();
  t.body.box(0.26, 0.16, 0.34, WOOD, [0, 0.17, 0]);
  for (const s of [-1, 1]) {
    t.body.box(0.28, 0.025, 0.03, IRON, [0, 0.2, s * 0.13]);
    for (const x of [-0.1, 0.1]) t.body.cyl(0.045, 0.045, 0.03, IRON, [x, 0.045, s * 0.1], [0, 0, Math.PI / 2], 7);
  }
  t.body.cyl(0.05, 0.15, 0.1, load, [0, 0.29, 0], undefined, 6);
  return t.build();
}

/** Via estreita ao longo de z. */
function rails(b: PartBuilder, x: number, z0: number, z1: number): void {
  for (const s of [-1, 1]) b.box(0.025, 0.03, z1 - z0, IRON, [x + s * 0.1, G + 0.03, (z0 + z1) / 2]);
  const n = Math.round((z1 - z0) / 0.19);
  for (let i = 0; i < n; i++) b.box(0.34, 0.02, 0.06, WOOD_DARK, [x, G + 0.01, z0 + ((i + 0.5) * (z1 - z0)) / n]);
}

/** Locomóvel: caldeira deitada sobre rodas, com a chaminé e o volante (a roda que gira vem como animação). */
function portableEngine(b: PartBuilder, x: number, z: number): { mouth: V3; flywheel: V3 } {
  b.cyl(0.15, 0.15, 0.62, '#465046', [x, G + 0.36, z], [0, 0, Math.PI / 2], 10);
  for (const k of [-0.2, 0.05, 0.28]) b.cyl(0.157, 0.157, 0.025, '#a08a52', [x + k, G + 0.36, z], [0, 0, Math.PI / 2], 10);
  b.box(0.24, 0.42, 0.34, '#3c443d', [x - 0.34, G + 0.33, z]);
  b.box(0.02, 0.12, 0.14, EMBER, [x - 0.465, G + 0.25, z]);
  b.box(0.3, 0.09, 0.16, IRON, [x - 0.05, G + 0.54, z]);
  b.cyl(0.05, 0.045, 0.62, IRON, [x + 0.24, G + 0.8, z], undefined, 8);
  b.cyl(0.075, 0.05, 0.07, IRON, [x + 0.24, G + 1.12, z], undefined, 8);
  for (const s of [-1, 1]) {
    b.cyl(0.17, 0.17, 0.04, WOOD_DARK, [x - 0.3, G + 0.17, z + s * 0.22], [Math.PI / 2, 0, 0], 10);
    b.cyl(0.12, 0.12, 0.04, WOOD_DARK, [x + 0.22, G + 0.12, z + s * 0.19], [Math.PI / 2, 0, 0], 10);
  }
  return { mouth: [x + 0.24, G + 1.2, z], flywheel: [x - 0.08, G + 0.6, z + 0.2] };
}

const flywheel = (r: number): ModelLayers => {
  const f = layers();
  spoked(f.body, r, '#7a3f33');
  return f.build();
};

/** Siderúrgica: alto-forno com o elevador inclinado, três regeneradores de cúpula, casa de corrida e casa das sopradoras. */
export function epochSteelMill(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a } = l;
  const d = small.body;
  ground(b, '#6f675c');
  // alto-forno: cadinho de tijolo, ventre largo e cuba de chapa que afina até a plataforma de carga
  const [fx, fz] = [0.3, -0.55];
  b.cyl(0.5, 0.56, 0.5, BRICK_DARK, [fx, G + 0.25, fz], undefined, 12);
  for (let i = 0; i < 6; i++) {
    const t = (i * Math.PI) / 3 + 0.3;
    b.box(0.1, 1.05, 0.1, IRON, [fx + Math.cos(t) * 0.62, G + 0.52, fz + Math.sin(t) * 0.62], [0, -t, 0]);
  }
  b.cyl(0.6, 0.44, 0.5, PLATE, [fx, G + 0.75, fz], undefined, 12);
  b.add(new THREE.TorusGeometry(0.66, 0.06, 5, 14), RUST, { pos: [fx, G + 0.92, fz], rot: [Math.PI / 2, 0, 0] });
  b.cyl(0.34, 0.6, 1.45, PLATE, [fx, G + 1.72, fz], undefined, 12);
  for (const t of [0.12, 0.4, 0.68]) b.cyl(0.62 - 0.26 * t, 0.63 - 0.26 * t, 0.05, IRON, [fx, G + 1 + 1.45 * t, fz], undefined, 12);
  a.cyl(0.395, 0.415, 0.1, WHITE, [fx, G + 2.3, fz], undefined, 12);
  b.cyl(0.6, 0.6, 0.05, IRON, [fx, G + 2.47, fz], undefined, 12);
  b.cyl(0.24, 0.32, 0.28, PLATE, [fx, G + 2.63, fz], undefined, 10);
  b.cyl(0.12, 0.26, 0.16, RUST, [fx, G + 2.85, fz], undefined, 10);
  for (let i = 0; i < 8; i++) {
    const t = (i * Math.PI) / 4;
    const u = ((i + 1) * Math.PI) / 4;
    const p = (k: number, y: number): V3 => [fx + Math.cos(k) * 0.57, G + y, fz + Math.sin(k) * 0.57];
    bar(d, p(t, 2.49), p(t, 2.7), 0.02, IRON);
    bar(d, p(t, 2.69), p(u, 2.69), 0.02, IRON);
  }
  // tubo de gás do topo até o coletor de pó
  const [cx, cz] = [-0.45, -1.35];
  bar(b, [fx - 0.18, G + 2.68, fz], [fx - 0.42, G + 2.98, fz - 0.28], 0.13, RUST);
  bar(b, [fx - 0.42, G + 2.98, fz - 0.28], [cx, G + 1.35, cz], 0.13, RUST);
  b.cyl(0.24, 0.24, 0.7, RUST, [cx, G + 0.95, cz], undefined, 10);
  b.cyl(0.24, 0.08, 0.32, RUST, [cx, G + 0.44, cz], undefined, 10);
  b.cyl(0.08, 0.24, 0.16, RUST, [cx, G + 1.38, cz], undefined, 10);
  // regeneradores (Cowper) em fila, ligados pela tubulação de vento quente
  for (let i = 0; i < 3; i++) {
    const [x, z] = [-1.5, -1.5 + i * 0.64];
    b.cyl(0.29, 0.29, 0.08, BASE, [x, G + 0.04, z], undefined, 10);
    b.cyl(0.25, 0.25, 1.75, '#6d6a64', [x, G + 0.95, z], undefined, 10);
    b.add(new THREE.SphereGeometry(0.25, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#625f59', { pos: [x, G + 1.82, z] });
    for (const y of [0.55, 1.1, 1.62]) b.cyl(0.258, 0.258, 0.035, IRON, [x, G + y, z], undefined, 10);
    bar(b, [x + 0.22, G + 0.92, z], [x + 0.45, G + 0.92, z], 0.09, RUST);
  }
  bar(b, [-1.05, G + 0.92, -1.55], [-1.05, G + 0.92, -0.2], 0.12, RUST);
  bar(b, [-1.05, G + 0.92, -0.55], [fx - 0.64, G + 0.92, -0.55], 0.12, RUST);
  // elevador inclinado das cargas, com o carrinho que sobe e desce
  const r0: V3 = [1.72, G + 0.12, fz];
  const r1: V3 = [fx + 0.42, G + 2.62, fz];
  const dir = new THREE.Vector3(r1[0] - r0[0], r1[1] - r0[1], 0);
  const len = dir.length();
  dir.normalize();
  for (const s of [-1, 1]) bar(b, [r0[0], r0[1], fz + s * 0.14], [r1[0], r1[1], fz + s * 0.14], 0.055, IRON);
  for (let i = 1; i < 9; i++) d.box(0.04, 0.03, 0.28, WOOD_DARK, [r0[0] + (dir.x * len * i) / 9, r0[1] + (dir.y * len * i) / 9, fz]);
  for (const t of [0.35, 0.68]) for (const s of [-1, 1]) bar(b, [r0[0] + dir.x * len * t, r0[1] + dir.y * len * t, fz + s * 0.14], [r0[0] + dir.x * len * t + 0.12, G, fz + s * 0.2], 0.045, IRON);
  const skip = layers();
  skip.body.box(0.2, 0.17, 0.24, RUST, [0.06, 0.11, 0]);
  skip.body.cyl(0.05, 0.12, 0.08, '#6a4436', [0.06, 0.23, 0], undefined, 6);
  // casa de corrida: galpão de tijolo que sai do forno, aberto na frente, com o ferro correndo na areia
  hallZ(b, fx, 0.92, G, 1.35, 1.66, 0.72, 0.36, { wall: BRICK, roof: ZINC, seam: ZINC_DARK });
  hallZ(b, fx, 0.92, G + 0.98, 0.4, 1.2, 0.14, 0.1, { wall: WOOD_DARK, roof: ZINC, seam: ZINC_DARK });
  const front = wall(fx, 1.75, '+z');
  put(b, front, 0, G + 0.33, 0.01, 0.72, 0.66, 0.03, STONE);
  put(b, front, 0, G + 0.31, 0.02, 0.6, 0.6, 0.03, '#1f1a17');
  put(b, front, 0, G + 0.05, 0.035, 0.42, 0.07, 0.03, EMBER);
  put(a, front, 0, G + 0.74, 0.015, 1.1, 0.06, 0.02, WHITE);
  for (const s of [-1, 1]) opening(l, front, s * 0.51, G + 0.4, 0.15, 0.36, 'flat', STONE, BRICK, true);
  for (const face of ['+x', '-x'] as const) {
    const w = wall(fx + (face === '+x' ? 0.675 : -0.675), 0.92, face);
    for (const u of [-0.5, 0, 0.5]) opening(l, w, u, G + 0.4, 0.24, 0.36, 'flat', STONE, BRICK, true);
  }
  b.box(0.5, 0.02, 0.14, '#8d8069', [fx, G + 0.01, 1.84]);
  // casa das máquinas sopradoras e a chaminé das caldeiras
  hallZ(b, -1.25, 1.12, G, 0.95, 1.2, 0.68, 0.3, { wall: BRICK, roof: SLATE, seam: SLATE_DARK });
  const eng = wall(-1.25, 1.72, '+z');
  put(b, eng, 0, G + 0.24, 0.02, 0.24, 0.48, 0.03, '#4f5a4f');
  for (const s of [-1, 1]) opening(l, eng, s * 0.3, G + 0.38, 0.17, 0.36, 'flat', STONE, BRICK, true);
  for (const u of [-0.35, 0, 0.35]) opening(l, wall(-1.725, 1.12, '-x'), u, G + 0.38, 0.18, 0.36, 'flat', STONE, BRICK, true);
  const mouth = stack(b, a, -0.6, 0.12, 2.75, 0.16);
  // pátio: baias de minério, coque e calcário ao pé do elevador
  for (const [i, c] of (['#6a4436', COAL, '#b9ae98'] as const).entries()) {
    heap(b, 1.5, 0.28 + i * 0.6, 0.27, 0.3, c);
    b.box(0.72, 0.2, 0.04, WOOD_DARK, [1.52, G + 0.1, 0.0 + i * 0.6]);
  }
  b.box(0.72, 0.2, 0.04, WOOD_DARK, [1.52, G + 0.1, 1.8]);
  // lingotes empilhados
  for (let i = 0; i < 3; i++) d.box(0.3, 0.05, 0.09, '#6a665f', [-0.52, G + 0.03 + (i > 1 ? 0.055 : 0), 1.55 + (i % 2) * 0.11]);
  if (level >= 3) lamp(d, small.glass, -0.55, 1.85, G);
  if (level >= 6) {
    heap(b, 1.35, -1.55, 0.36, 0.34, '#4a4540');
    heap(b, 0.75, -1.65, 0.26, 0.24, '#565049');
  }
  if (level >= 9) pennant(b, a, -1.25, G + 0.96, 1.62, 0.7);
  return finish(l, small, 3.2, [mouth, [fx, G + 3, fz]], [
    { layers: skip.build(), pivot: [r0[0], r0[1], r0[2]], motion: { kind: 'shuttle', dir: [dir.x, dir.y, 0], length: len * 0.93, speed: 0.14 } },
  ]);
}

/** Silo: elevador de grãos de madeira com o lanternim da cabeça, duas tulhas de aduelas e o alpendre onde a carroça descarrega. */
export function epochSilo(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a } = l;
  const d = small.body;
  ground(b, EARTH);
  // torre de tábuas deitadas sobre o embasamento de pedra
  const [x, z, w, dp, h] = [-0.45, -0.55, 1.5, 1.6, 2.05];
  b.box(w + 0.1, 0.2, dp + 0.1, BASE, [x, G + 0.1, z]);
  b.box(w, h, dp, '#8a5a48', [x, G + 0.1 + h / 2, z]);
  for (let i = 1; i < 9; i++) b.box(w + 0.02, 0.018, dp + 0.02, '#734a3b', [x, G + 0.2 + i * 0.22, z]);
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.08, h, 0.08, STONE, [x + s * (w / 2 - 0.02), G + 0.1 + h / 2, z + t * (dp / 2 - 0.02)]);
  b.gable(w, dp, 0.55, '#8a5a48', [x, G + 0.1 + h, z]);
  roofX(b, x, G + 0.1 + h, z, w, dp, 0.55, SLATE, SLATE_DARK);
  // lanternim da cabeça do elevador
  b.box(0.8, 0.62, 0.55, '#8a5a48', [x, G + 2.86, z]);
  b.gable(0.8, 0.55, 0.22, '#8a5a48', [x, G + 3.17, z]);
  roofX(b, x, G + 3.17, z, 0.8, 0.55, 0.22, SLATE, SLATE_DARK, 0.06);
  a.box(0.82, 0.08, 0.57, WHITE, [x, G + 3.08, z]);
  const top = wall(x, z + 0.275, '+z');
  for (const s of [-1, 1]) opening(l, top, s * 0.2, G + 2.84, 0.16, 0.22, 'flat', STONE, WOOD, true);
  // janelas do corpo e a porta alta do sótão
  const F = wall(x, z + dp / 2, '+z');
  for (const y of [1.2, 1.8]) for (const s of [-1, 1]) opening(l, F, s * 0.4, G + y, 0.18, 0.26, 'flat', STONE, WOOD, true);
  const W = wall(x - w / 2, z, '-x');
  for (const y of [0.7, 1.4]) for (const s of [-1, 1]) opening(l, W, s * 0.4, G + y, 0.18, 0.26, 'flat', STONE, WOOD, true);
  put(b, W, 0, G + 1.95, 0.02, 0.3, 0.42, 0.03, WOOD_DARK);
  // alpendre da descarga, na frente, com a rampa de tábuas
  b.box(1.7, 0.1, 0.95, WOOD, [x, G + 0.05, 0.75]);
  for (const s of [-1, 0, 1]) bar(b, [x + s * 0.78, G, 1.18], [x + s * 0.78, G + 0.82, 1.18], 0.07, WOOD_DARK);
  b.box(1.72, 0.06, 0.07, WOOD_DARK, [x, G + 0.83, 1.18]);
  b.box(1.84, 0.04, 1.08, ZINC, [x, G + 0.98, 0.76], [0.24, 0, 0]);
  a.box(1.84, 0.07, 0.02, WHITE, [x, G + 0.82, 1.295]);
  put(b, F, 0, G + 0.42, 0.02, 0.6, 0.6, 0.03, '#332a23');
  sacks(d, x - 0.55, G + 0.1, 0.62, 3, 2);
  // duas tulhas de aduelas com cintas de ferro, ligadas à cabeça por calhas
  for (const [i, tz] of [-1.15, 0.0].entries()) {
    const tx = 1.12;
    const th = 1.75;
    b.cyl(0.5, 0.5, 0.12, BASE, [tx, G + 0.06, tz], undefined, 12);
    b.cyl(0.44, 0.46, th, WOOD_LIGHT, [tx, G + 0.12 + th / 2, tz], undefined, 12);
    for (let k = 0; k < 5; k++) b.cyl(0.462, 0.466, 0.03, IRON, [tx, G + 0.3 + k * 0.34, tz], undefined, 12);
    b.cyl(0.03, 0.53, 0.36, SLATE, [tx, G + 0.12 + th + 0.18, tz], undefined, 12);
    b.box(0.2, 0.32, 0.05, WOOD_DARK, [tx, G + 0.3, tz + 0.45]);
    bar(b, [x + 0.38, G + 2.85, z + (i ? 0.12 : -0.12)], [tx, G + 0.12 + th + 0.3, tz], 0.09, ZINC);
    if (i) for (let k = 0; k < 7; k++) d.box(0.17, 0.022, 0.025, WOOD_DARK, [tx + 0.47, G + 0.3 + k * 0.24, tz], [0, Math.PI / 2, 0]);
  }
  // a carroça que chega com a colheita
  cart(d, 0.84, 1.42, G, 'sacks');
  if (level >= 3) lamp(d, small.glass, -1.55, 1.6, G);
  if (level >= 6) sacks(b, 0.55, G, 0.72, 3, 2, 0.3);
  if (level >= 9) pennant(b, a, x + 0.36, G + 3.38, z, 0.5);
  return finish(l, small, 3.95, []);
}

/** Tanque de petróleo: costado de chapas rebitadas com teto cônico, dique de terra, escada de madeira e tanque deitado para as carroças. */
export function epochOilTank(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a } = l;
  const d = small.body;
  ground(b, '#7c705a');
  const [x, z, r, h] = [-0.4, -0.45, 1.05, 1.45];
  b.cyl(r + 0.1, r + 0.14, 0.1, BASE, [x, G + 0.05, z], undefined, 18);
  b.cyl(r, r, h, '#6e6a62', [x, G + 0.1 + h / 2, z], undefined, 18);
  // chapas: cintas horizontais e as juntas verticais desencontradas
  for (let k = 0; k < 4; k++) {
    if (k) b.cyl(r + 0.012, r + 0.012, 0.045, '#56524b', [x, G + 0.1 + (k * h) / 4, z], undefined, 18);
    for (let i = 0; i < 9; i++) {
      const t = ((i * 2 + (k % 2)) * Math.PI) / 9;
      d.box(0.02, h / 4, 0.045, '#56524b', [x + Math.sin(t) * r, G + 0.1 + ((k + 0.5) * h) / 4, z + Math.cos(t) * r], [0, t + Math.PI / 2, 0]);
    }
  }
  a.cyl(r + 0.016, r + 0.016, 0.13, WHITE, [x, G + h - 0.12, z], undefined, 18);
  b.cyl(r + 0.05, r + 0.05, 0.05, IRON, [x, G + 0.1 + h, z], undefined, 18);
  b.cyl(0.1, r + 0.03, 0.32, '#5d5953', [x, G + 0.28 + h, z], undefined, 18);
  b.cyl(0.1, 0.1, 0.14, IRON, [x, G + 0.5 + h, z], undefined, 8);
  b.cyl(0.03, 0.17, 0.08, IRON, [x, G + 0.6 + h, z], undefined, 8);
  // dique de terra em volta, com a passagem na frente
  const berm = (cx: number, cz: number, len: number, turn: number) =>
    b.side([[-0.2, 0], [0.2, 0], [0.07, 0.24], [-0.07, 0.24]], len, '#746a48', [cx, G, cz], [0, turn, 0]);
  berm(-1.72, -0.1, 3.6, 0);
  berm(0, -1.72, 3.6, Math.PI / 2);
  berm(1.72, -0.9, 2, 0);
  berm(-1.15, 1.72, 1.45, Math.PI / 2);
  // escada de madeira do chão ao teto, com corrimão
  const s0: V3 = [1.15, G, 0.72];
  const s1: V3 = [0.1, G + 0.1 + h, 0.72];
  for (const s of [-1, 1]) bar(b, [s0[0], s0[1], s0[2] + s * 0.13], [s1[0], s1[1], s1[2] + s * 0.13], 0.05, WOOD);
  for (let i = 1; i < 11; i++) d.box(0.1, 0.022, 0.26, WOOD_LIGHT, [s0[0] + ((s1[0] - s0[0]) * i) / 11, s0[1] + ((s1[1] - s0[1]) * i) / 11, 0.72]);
  bar(d, [s0[0], G + 0.34, 0.86], [s1[0], s1[1] + 0.34, 0.86], 0.03, WOOD_DARK);
  for (const t of [0, 0.5, 1]) bar(d, [s0[0] + (s1[0] - s0[0]) * t, s0[1] + (s1[1] - s0[1]) * t, 0.86], [s0[0] + (s1[0] - s0[0]) * t, s0[1] + (s1[1] - s0[1]) * t + 0.34, 0.86], 0.034, WOOD_DARK);
  b.box(0.5, 0.05, 0.36, WOOD, [-0.1, s1[1], 0.68]);
  for (const k of [-0.3, 0.1]) bar(b, [k, G, 0.82], [k, s1[1], 0.82], 0.06, WOOD_DARK);
  // tubo com registros até a bomba manual e o tanque deitado sobre berços de tijolo
  bar(b, [x + r - 0.05, G + 0.24, -0.55], [1.3, G + 0.24, -0.55], 0.09, IRON);
  bar(b, [1.3, G + 0.24, -0.6], [1.3, G + 0.24, 0.55], 0.09, IRON);
  for (const k of [-0.2, 0.25]) {
    b.cyl(0.02, 0.02, 0.18, IRON, [1.3, G + 0.36, k], undefined, 5);
    b.cyl(0.09, 0.09, 0.025, '#7a3f33', [1.3, G + 0.46, k], undefined, 8);
  }
  for (const k of [0.62, 1.3]) b.box(0.12, 0.34, 0.5, BRICK, [k, G + 0.17, 1.4]);
  b.cyl(0.29, 0.29, 1.05, '#625e57', [0.96, G + 0.55, 1.4], [0, 0, Math.PI / 2], 12);
  for (const k of [0.55, 0.96, 1.37]) b.cyl(0.3, 0.3, 0.035, IRON, [k, G + 0.55, 1.4], [0, 0, Math.PI / 2], 12);
  b.cyl(0.08, 0.08, 0.08, IRON, [0.96, G + 0.87, 1.4], undefined, 8);
  b.cyl(0.06, 0.075, 0.5, '#4c5a4f', [0.12, G + 0.25, 1.35], undefined, 8);
  bar(b, [0.12, G + 0.46, 1.35], [-0.08, G + 0.62, 1.35], 0.035, IRON);
  // barris
  for (const [kx, kz] of [[-0.35, 1.2], [-0.55, 1.32], [-0.36, 1.44], [-0.75, 1.2]] as const) keg(d, kx, kz, G);
  if (level >= 3) lamp(d, small.glass, 1.7, 0.75, G);
  if (level >= 6) for (const k of [-1.3, -1.1, -0.95]) keg(b, k, 1.32 + (k + 1.1) * 0.4, G);
  if (level >= 9) pennant(b, a, -0.3, s1[1], 0.82, 0.8);
  return finish(l, small, 2.55, []);
}

/** Serraria: galpão aberto com a serra circular e o carro das toras, tocados por correia pela locomóvel a vapor. */
export function epochSawmill(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a } = l;
  const d = small.body;
  ground(b, EARTH);
  b.box(3.0, 0.02, 1.7, '#a68e63', [0.1, G + 0.01, -0.1]);
  // galpão: esteios, mãos-francesas e telhado de duas águas; só o fundo é fechado
  const [sx, sz, sw, sd, sh] = [0.2, -0.35, 2.7, 1.35, 1.1];
  for (const k of [-1, -0.33, 0.33, 1])
    for (const s of [-1, 1]) {
      const [px, pz] = [sx + k * (sw / 2 - 0.06), sz + s * (sd / 2 - 0.05)];
      bar(b, [px, G, pz], [px, G + sh, pz], 0.09, WOOD_DARK);
      if (s > 0 && k < 1) bar(d, [px, G + sh - 0.28, pz], [px + 0.24, G + sh - 0.02, pz], 0.045, WOOD_DARK);
    }
  for (const s of [-1, 1]) b.box(sw, 0.09, 0.09, WOOD_DARK, [sx, G + sh, sz + s * (sd / 2 - 0.05)]);
  b.box(sw - 0.1, sh - 0.25, 0.04, WOOD, [sx, G + (sh - 0.25) / 2, sz - sd / 2 + 0.06]);
  for (let i = 0; i < 9; i++) d.box(0.018, sh - 0.25, 0.05, WOOD_DARK, [sx - 1.2 + i * 0.3, G + (sh - 0.25) / 2, sz - sd / 2 + 0.065]);
  b.gable(sw, sd, 0.42, WOOD, [sx, G + sh + 0.04, sz]);
  roofX(b, sx, G + sh + 0.04, sz, sw, sd, 0.42, '#79624a', WOOD_DARK, 0.16);
  a.box(sw + 0.1, 0.07, 0.02, WHITE, [sx, G + sh + 0.0, sz + sd / 2 + 0.03]);
  // bancada da serra na boca do galpão, à vista da câmera
  const cz = 0.42;
  for (const s of [-1, 1]) b.box(2.5, 0.05, 0.05, IRON, [sx, G + 0.23, cz + s * 0.12]);
  for (let i = 0; i < 6; i++) b.box(0.07, 0.21, 0.36, WOOD_DARK, [sx - 1.15 + i * 0.46, G + 0.105, cz]);
  const blade = layers();
  blade.body.cyl(0.3, 0.3, 0.018, '#aeb0ab', [0, 0, 0], [Math.PI / 2, 0, 0], 16);
  for (let i = 0; i < 12; i++) blade.body.box(0.05, 0.05, 0.016, '#8e908b', [Math.cos((i * Math.PI) / 6) * 0.3, Math.sin((i * Math.PI) / 6) * 0.3, 0], [0, 0, (i * Math.PI) / 6 + 0.4]);
  blade.body.cyl(0.07, 0.07, 0.05, IRON, [0, 0, 0], [Math.PI / 2, 0, 0], 8);
  const carriage = layers();
  carriage.body.box(0.8, 0.05, 0.28, WOOD_DARK, [0, 0, 0]);
  carriage.body.cyl(0.13, 0.13, 0.95, '#6b4f38', [0, 0.15, 0.06], [0, 0, Math.PI / 2], 9);
  carriage.body.cyl(0.115, 0.115, 0.96, FRESH, [0, 0.15, 0.06], [0, 0, Math.PI / 2], 9);
  // locomóvel atrás do galpão, à esquerda, com a correia até o eixo da serra
  const eng = portableEngine(b, -1.4, -0.95);
  bar(b, [-1.48, G + 0.78, -0.72], [-1.1, G + 0.42, 0.1], 0.036, '#4b382b');
  bar(b, [-1.48, G + 0.44, -0.72], [-1.1, G + 0.24, 0.1], 0.036, '#4b382b');
  b.cyl(0.13, 0.13, 0.08, WOOD_DARK, [-1.1, G + 0.33, 0.12], [Math.PI / 2, 0, 0], 10);
  heap(d, -1.6, -1.6, 0.22, 0.2, '#8f7a58');
  // pilha de toras, presa por estacas
  for (const [row, n] of [[0, 5], [1, 4], [2, 3]] as const)
    for (let i = 0; i < n; i++) {
      const [px, py] = [-1.65 + row * 0.115 + i * 0.23, G + 0.12 + row * 0.2];
      b.cyl(0.115, 0.12, 1.0, i % 2 ? '#6b4f38' : '#5f4632', [px, py, 1.3], [Math.PI / 2, 0, 0], 7);
      b.cyl(0.092, 0.092, 1.015, FRESH, [px, py, 1.3], [Math.PI / 2, 0, 0], 7);
    }
  for (const s of [-1, 1]) bar(b, [-1.82, G, 1.3 + s * 0.3], [-1.82, G + 0.6, 1.3 + s * 0.3], 0.05, WOOD_DARK);
  // tábuas gradeadas para secar
  const planks = (t: PartBuilder, px: number, pz: number, n: number) => {
    for (let i = 0; i < n; i++) {
      t.box(0.8, 0.055, 0.46, i % 2 ? FRESH : '#ab8d61', [px, G + 0.06 + i * 0.085, pz]);
      if (i < n - 1) for (const s of [-0.3, 0.3]) t.box(0.05, 0.03, 0.48, WOOD_DARK, [px + s, G + 0.102 + i * 0.085, pz]);
    }
  };
  planks(b, 0.35, 1.45, 5);
  planks(b, 1.35, 1.45, 6);
  // serragem
  heap(b, 0.55, 0.85, 0.22, 0.14, '#c4a870');
  if (level >= 3) lamp(d, small.glass, 1.78, 0.75, G);
  if (level >= 6) planks(b, 1.42, -1.55, 5);
  if (level >= 9) pennant(b, a, 1.5, G + 1.5, sz, 0.6);
  return finish(l, small, 2.25, [eng.mouth], [
    { layers: blade.build(), pivot: [sx, G + 0.34, cz - 0.12], motion: { kind: 'spin', axis: 'z', speed: 9 } },
    { layers: carriage.build(), pivot: [sx - 0.75, G + 0.28, cz + 0.06], motion: { kind: 'shuttle', dir: [1, 0, 0], length: 1.5, speed: 0.18 } },
    { layers: flywheel(0.2), pivot: eng.flywheel, motion: { kind: 'spin', axis: 'z', speed: 5 } },
  ]);
}

/** Pedreira: frente de rocha em bancadas, guindaste de mastro com estais, guincho a vapor e o telheiro dos canteiros. */
export function epochQuarry(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a } = l;
  const d = small.body;
  ground(b, '#94896f');
  // bancadas cortadas em L, com o topo de terra e capim
  const step = (x0: number, x1: number, z0: number, z1: number, h: number, c: string) => {
    b.convex([[x0, G, z0], [x1, G, z0], [x0, G, z1], [x1, G, z1 - 0.06], [x0, G + h, z0], [x1 - 0.12, G + h * 0.94, z0], [x0, G + h, z1 - 0.05], [x1 - 0.14, G + h * 0.97, z1 - 0.1]], c);
  };
  step(-1.92, 1.92, -1.92, -0.72, 0.5, ROCK_DARK);
  step(-1.92, 1.55, -1.92, -1.02, 0.98, ROCK);
  step(-1.92, 0.95, -1.92, -1.36, 1.45, ROCK_DARK);
  step(-1.92, -1.02, -1.3, 0.62, 0.5, ROCK);
  step(-1.92, -1.36, -1.3, 0.12, 0.98, ROCK_DARK);
  b.convex([[-1.9, G + 1.43, -1.9], [0.7, G + 1.36, -1.9], [-1.9, G + 1.43, -1.46], [0.7, G + 1.38, -1.52], [-1.8, G + 1.53, -1.84], [0.5, G + 1.47, -1.8]], '#6d7350');
  b.convex([[-1.9, G + 0.96, -1.2], [-1.9, G + 0.96, 0.02], [-1.5, G + 0.94, -0.04], [-1.5, G + 0.94, -1.2], [-1.84, G + 1.05, -0.1], [-1.6, G + 1.03, -1.1]], '#6d7350');
  // cortes verticais e a fiada de furos das cunhas na face
  for (const k of [-0.75, -0.2, 0.42, 1.02]) d.box(0.025, 0.4, 0.03, '#5f584d', [k, G + 0.25, -0.735]);
  for (const k of [-1.2, -0.55, 0.2, 0.85]) d.box(0.025, 0.38, 0.03, '#5f584d', [k, G + 0.74, -1.045]);
  for (let i = 0; i < 7; i++) d.box(0.03, 0.012, 0.03, '#4d473e', [-0.6 + i * 0.13, G + 0.5, -0.86]);
  // guindaste de mastro: pau reto, estais de cabo e a lança que gira com o bloco
  const [mx, mz, mh] = [0.35, 0.15, 2.55];
  b.box(0.42, 0.12, 0.42, WOOD_DARK, [mx, G + 0.06, mz]);
  b.cyl(0.055, 0.075, mh, WOOD, [mx, G + mh / 2, mz], undefined, 8);
  b.cyl(0.08, 0.08, 0.07, IRON, [mx, G + mh, mz], undefined, 8);
  a.cyl(0.072, 0.072, 0.14, WHITE, [mx, G + mh - 0.18, mz], undefined, 8);
  for (const [gx, gy, gz] of [[1.8, G, 1.75], [-0.75, G, 1.8], [-1.6, G + 0.97, -0.6], [1.45, G + 0.92, -1.2]] as const) {
    bar(b, [mx, G + mh, mz], [gx, gy, gz], 0.016, IRON);
    b.box(0.09, 0.1, 0.09, IRON, [gx, gy + 0.04, gz]);
  }
  const jib = layers();
  const tip: V3 = [1.0, 1.55, 0];
  bar(jib.body, [0.06, 0.1, 0], tip, 0.075, WOOD);
  bar(jib.body, [0, 2.2, 0], tip, 0.016, IRON);
  jib.body.cyl(0.06, 0.06, 0.05, IRON, tip, [Math.PI / 2, 0, 0], 8);
  bar(jib.body, tip, [1.0, 0.92, 0], 0.016, IRON);
  jib.body.box(0.38, 0.24, 0.26, '#b0a792', [1.0, 0.72, 0]);
  for (const s of [-1, 1]) bar(jib.body, [1.0 + s * 0.17, 0.84, 0], [1.0, 0.96, 0], 0.02, IRON);
  // guincho a vapor: caldeira em pé, tambor e a chaminezinha
  b.box(0.7, 0.08, 0.42, WOOD_DARK, [-0.45, G + 0.04, 0.75]);
  b.cyl(0.15, 0.16, 0.52, '#465046', [-0.62, G + 0.34, 0.75], undefined, 10);
  b.cyl(0.05, 0.15, 0.1, IRON, [-0.62, G + 0.65, 0.75], undefined, 10);
  b.cyl(0.04, 0.04, 0.4, IRON, [-0.62, G + 0.86, 0.75], undefined, 7);
  b.cyl(0.1, 0.1, 0.3, WOOD, [-0.28, G + 0.2, 0.75], [Math.PI / 2, 0, 0], 9);
  for (const s of [-1, 1]) b.cyl(0.14, 0.14, 0.03, IRON, [-0.28, G + 0.2, 0.75 + s * 0.16], [Math.PI / 2, 0, 0], 9);
  bar(b, [-0.24, G + 0.28, 0.74], [mx, G + 0.32, mz], 0.018, IRON);
  // telheiro dos canteiros e os blocos já esquadrejados
  for (const [px, pz, ph] of [[0.95, 1.05, 0.82], [1.78, 1.05, 0.82], [0.95, 1.75, 0.62], [1.78, 1.75, 0.62]] as const) bar(b, [px, G, pz], [px, G + ph, pz], 0.06, WOOD_DARK);
  b.box(1.06, 0.04, 0.92, '#79624a', [1.36, G + 0.76, 1.4], [0.28, 0, 0]);
  a.box(1.06, 0.06, 0.02, WHITE, [1.36, G + 0.61, 1.85]);
  b.box(0.3, 0.2, 0.22, '#b8af9a', [1.2, G + 0.1, 1.4]);
  b.box(0.26, 0.17, 0.2, '#a89f8a', [1.58, G + 0.085, 1.36], [0, 0.3, 0]);
  for (const [px, py, pz, t] of [[-0.35, 0, 1.45, 0.05], [0.05, 0, 1.48, -0.04], [-0.16, 0.22, 1.46, 0.02], [0.48, 0, 1.52, 0.1]] as const) b.box(0.36, 0.22, 0.28, py ? '#b8af9a' : '#aca38e', [px, G + 0.11 + py, pz], [0, t, 0]);
  // entulho ao pé da face
  for (const [px, pz, s] of [[-0.8, -0.5, 0.13], [-0.55, -0.42, 0.09], [1.1, -0.5, 0.14], [1.4, -0.38, 0.09], [-0.85, 0.35, 0.11], [1.65, 0.3, 0.1]] as const) rock(d, px, G + s * 0.5, pz, s, ROCK);
  heap(b, -1.45, 1.3, 0.36, 0.26, '#a59b86');
  if (level >= 3) lamp(d, small.glass, 0.72, 1.82, G);
  if (level >= 6) for (const [px, pz] of [[1.62, 0.62], [1.2, 0.68]] as const) b.box(0.36, 0.24, 0.28, '#b0a792', [px, G + 0.12, pz]);
  if (level >= 9) pennant(b, a, -1.6, G + 1.0, -0.3, 0.8);
  return finish(l, small, 2.7, [[-0.62, G + 1.1, 0.75]], [
    { layers: jib.build(), pivot: [mx, G + 0.2, mz], motion: { kind: 'swing', axis: 'y', amp: 0.75, speed: 0.28 } },
  ]);
}

/** Mina: castelete de madeira com as duas polias, casa do guincho de tijolo, caixa de minério e a via dos vagonetes. */
export function epochMine(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a } = l;
  const d = small.body;
  ground(b, '#6f6657');
  const [hx, hz, hh] = [0.55, -0.55, 2.55];
  // castelete: quatro pernas que fecham para cima, travessas e as escoras longas do lado do guincho
  const leg = (sx: number, sz: number, y: number): V3 => {
    const k = 0.5 - 0.26 * (y / hh);
    return [hx + sx * k, G + y, hz + sz * k];
  };
  for (const s of [-1, 1]) for (const t of [-1, 1]) bar(b, leg(s, t, 0), leg(s, t, hh), 0.1, WOOD);
  for (const y of [0.85, 1.45, 2.0]) {
    for (const t of [-1, 1]) {
      bar(b, leg(-1, t, y), leg(1, t, y), 0.06, WOOD_DARK);
      bar(b, leg(t, -1, y), leg(t, 1, y), 0.06, WOOD_DARK);
    }
  }
  for (const [p, q] of [[0.85, 1.45], [1.45, 2.0]] as const) for (const t of [-1, 1]) {
    bar(d, leg(-1, t, p), leg(1, t, q), 0.036, WOOD_DARK);
    bar(d, leg(t, 1, p), leg(t, -1, q), 0.036, WOOD_DARK);
  }
  for (const t of [-1, 1]) bar(b, [hx - 1.15, G, hz + t * 0.42], [hx - 0.2, G + hh - 0.05, hz + t * 0.22], 0.1, WOOD);
  bar(b, [hx - 0.78, G + 1.0, hz - 0.34], [hx - 0.78, G + 1.0, hz + 0.34], 0.06, WOOD_DARK);
  b.box(0.78, 0.07, 0.78, WOOD_DARK, [hx, G + hh, hz]);
  a.box(0.8, 0.09, 0.8, WHITE, [hx, G + hh - 0.1, hz]);
  // cobertura das polias
  for (const s of [-1, 1]) for (const t of [-1, 1]) bar(b, [hx + s * 0.3, G + hh, hz + t * 0.33], [hx + s * 0.3, G + hh + 0.72, hz + t * 0.33], 0.045, WOOD_DARK);
  roofX(b, hx, G + hh + 0.72, hz, 0.78, 0.8, 0.18, ZINC, ZINC_DARK, 0.06);
  // boca do poço fechada por tábuas
  b.box(0.92, 0.62, 0.92, WOOD_LIGHT, [hx, G + 0.31, hz]);
  for (let i = 0; i < 6; i++) d.box(0.018, 0.62, 0.94, WOOD_DARK, [hx - 0.38 + i * 0.152, G + 0.31, hz]);
  b.box(0.42, 0.46, 0.03, '#1f1a17', [hx, G + 0.23, hz + 0.465]);
  // casa do guincho, com o cabo até as polias
  const [ex, ew, ed, eh] = [-1.2, 1.2, 1.25, 0.8];
  b.box(ew + 0.06, 0.12, ed + 0.06, BASE, [ex, G + 0.06, hz]);
  b.box(ew, eh, ed, BRICK, [ex, G + eh / 2, hz]);
  b.gable(ew, ed, 0.42, BRICK, [ex, G + eh, hz]);
  roofX(b, ex, G + eh, hz, ew, ed, 0.42, SLATE, SLATE_DARK);
  const front = wall(ex, hz + ed / 2, '+z');
  put(b, front, 0, G + 0.27, 0.02, 0.26, 0.54, 0.03, '#4f5a4f');
  for (const s of [-1, 1]) opening(l, front, s * 0.36, G + 0.44, 0.2, 0.38, 'flat', STONE, BRICK);
  for (const s of [-1, 1]) opening(l, wall(ex - ew / 2, hz, '-x'), s * 0.3, G + 0.44, 0.2, 0.38, 'flat', STONE, BRICK, true);
  put(b, wall(ex + ew / 2, hz, '+x'), 0, G + 0.78, 0.01, 0.42, 0.26, 0.03, DARK);
  const wy = G + hh + 0.34;
  for (const t of [-1, 1]) {
    bar(b, [ex + ew / 2, G + 0.78, hz + t * 0.13], [hx - 0.12, wy + 0.24, hz + t * 0.13], 0.018, IRON);
    bar(b, [hx + 0.26, wy, hz + t * 0.13], [hx + 0.26, G + 0.6, hz + t * 0.13], 0.018, IRON);
  }
  const mouth = stack(b, a, -1.5, -1.6, 2.35, 0.14);
  // via dos vagonetes, da boca do poço à frente, e a caixa de minério com a calha
  rails(b, hx, hz + 0.48, 1.85);
  for (const [px, pz] of [[-1.05, 0.72], [-0.3, 0.72], [-1.05, 1.22], [-0.3, 1.22]] as const) bar(b, [px, G, pz], [px, G + 0.62, pz], 0.075, WOOD_DARK);
  b.box(0.92, 0.42, 0.66, WOOD, [-0.67, G + 0.8, 0.97]);
  for (const y of [0.66, 0.8, 0.94]) d.box(0.94, 0.02, 0.68, WOOD_DARK, [-0.67, G + y, 0.97]);
  b.cyl(0.1, 0.4, 0.16, '#6a4436', [-0.67, G + 1.08, 0.97], undefined, 8);
  b.box(0.26, 0.03, 0.4, ZINC, [-0.67, G + 0.52, 1.42], [0.55, 0, 0]);
  cart(d, -0.75, 1.65, G, 'crates');
  // escombros e escoras de madeira empilhadas
  heap(b, 1.42, -1.45, 0.46, 0.5, '#5d554a');
  heap(b, 1.5, -0.75, 0.3, 0.3, '#665d51');
  for (const [i, y] of [0.06, 0.06, 0.06, 0.16, 0.16].entries()) b.cyl(0.05, 0.05, 0.85, i % 2 ? WOOD : '#6b4f38', [1.35 + (i > 2 ? 0.055 + (i - 3) * 0.11 : i * 0.11), G + y, 1.15], [Math.PI / 2, 0, 0], 6);
  if (level >= 3) lamp(d, small.glass, 0.98, 1.78, G);
  if (level >= 6) heap(b, 0.85, -1.62, 0.28, 0.26, '#6a4436');
  if (level >= 9) pennant(b, a, ex - 0.45, G + 1.2, hz, 0.6);
  const anims: ModelAnim[] = [-1, 1].map((t) => ({ layers: flywheel(0.25), pivot: [hx, wy, hz + t * 0.13] as V3, motion: { kind: 'spin' as const, axis: 'z' as const, speed: 1.6 * t } }));
  anims.push({ layers: tub('#6a4436'), pivot: [hx, G + 0.045, 0.2], motion: { kind: 'shuttle', dir: [0, 0, 1], length: 1.35, speed: 0.12 } });
  return finish(l, small, 3.65, [mouth], anims);
}

/** Mina de diamante: cava em bancadas, andaime de madeira na borda com os cabos e as caçambas, e a bacia giratória de lavagem. */
export function epochDiamondMine(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a } = l;
  const d = small.body;
  ground(b, '#94876c');
  const [px, pz] = [-0.62, -0.5];
  // cava: borda de estéril e bancadas até o fundo de terra azul
  const bowl = (pts: [number, number][], c: string, seg = 10) => b.add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), c, { pos: [px, G + 0.02, pz] });
  bowl([[1.3, -0.02], [1.18, 0.4], [1.06, 0.4]], '#8b7e63');
  bowl([[1.06, 0.4], [0.94, 0.27], [0.82, 0.27], [0.7, 0.14], [0.58, 0.14]], '#7a6e57');
  bowl([[0.58, 0.14], [0.46, 0.03], [0, 0.03]], '#5a6062');
  for (const [x, z, s] of [[-0.2, 0.1, 0.1], [0.12, -0.16, 0.08], [0.18, 0.2, 0.07]] as const) rock(b, px + x, G + 0.07, pz + z, s, '#6d787c');
  // escadas de mão entre as bancadas
  for (const [x, z] of [[-0.62, 0.55], [0.1, -0.86]] as const) for (const s of [-1, 1]) bar(d, [px + x * 0.72 + s * 0.05, G + 0.12, pz + z * 0.72], [px + x * 1.28 + s * 0.05, G + 0.48, pz + z * 1.28], 0.024, WOOD_LIGHT);
  // andaime de madeira na borda, em três pisos
  const [sx, z0, z1] = [0.98, -1.55, 0.35];
  for (const z of [z0, (z0 + z1) / 2, z1]) for (const s of [-1, 1]) bar(b, [sx + s * 0.24, G, z], [sx + s * 0.24, G + 1.75, z], 0.075, WOOD_DARK);
  for (const y of [0.62, 1.15, 1.68]) b.box(0.64, 0.05, z1 - z0 + 0.18, WOOD, [sx, G + y, (z0 + z1) / 2]);
  for (const [k, z] of [z0, (z0 + z1) / 2].entries()) for (const [p, q] of [[0.05, 0.6], [0.64, 1.12], [1.18, 1.65]] as const) bar(d, [sx - 0.25, G + (k ? q : p), z + 0.03], [sx - 0.25, G + (k ? p : q), z + 0.92], 0.04, WOOD_DARK);
  a.box(0.02, 0.1, z1 - z0 + 0.18, WHITE, [sx + 0.33, G + 1.6, (z0 + z1) / 2]);
  a.box(0.02, 0.08, z1 - z0 + 0.18, WHITE, [sx - 0.33, G + 1.69, (z0 + z1) / 2]);
  // cabos do andaime ao fundo da cava, cada um com a sua caçamba de couro
  const anims: ModelAnim[] = [];
  for (let i = 0; i < 6; i++) {
    const z = z0 + 0.12 + i * 0.33;
    const y = G + [1.15, 1.68, 0.62][i % 3]! + 0.2;
    b.cyl(0.08, 0.08, 0.05, IRON, [sx - 0.3, y, z], [Math.PI / 2, 0, 0], 8);
    bar(b, [sx - 0.22, y - 0.18, z], [sx - 0.3, y, z], 0.045, WOOD_DARK);
    const end: V3 = [px - 0.3 + (i % 2) * 0.22, G + 0.08, pz + (z - pz) * 0.22];
    bar(b, [sx - 0.3, y, z], end, 0.014, IRON);
    if (i % 2) continue;
    const v = new THREE.Vector3(sx - 0.34 - end[0], y - end[1], z - end[2]);
    const len = v.length();
    v.normalize();
    const bucket = layers();
    bucket.body.cyl(0.075, 0.055, 0.11, '#6b4a35', [0, -0.12, 0], undefined, 7);
    bar(bucket.body, [0, 0, 0], [0, -0.07, 0], 0.02, IRON);
    anims.push({ layers: bucket.build(), pivot: [end[0] + v.x * 0.35, end[1] + v.y * 0.35, end[2] + v.z * 0.35], motion: { kind: 'shuttle', dir: [v.x, v.y, v.z], length: len - 0.45, speed: 0.1 + i * 0.015, phase: i } });
  }
  // bacia de lavagem com os braços que giram, sobre um estrado
  const [wx, wz] = [0.5, 1.25];
  for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) bar(b, [wx + x * 0.3, G, wz + z * 0.3], [wx + x * 0.3, G + 0.34, wz + z * 0.3], 0.07, WOOD_DARK);
  b.cyl(0.5, 0.5, 0.05, WOOD, [wx, G + 0.36, wz], undefined, 14);
  b.add(new THREE.CylinderGeometry(0.5, 0.5, 0.18, 14, 1, true), PLATE, { pos: [wx, G + 0.46, wz] });
  b.add(new THREE.TorusGeometry(0.5, 0.025, 4, 14), IRON, { pos: [wx, G + 0.55, wz], rot: [Math.PI / 2, 0, 0] });
  b.cyl(0.47, 0.47, 0.03, '#7c8174', [wx, G + 0.44, wz], undefined, 14);
  const arms = layers();
  for (let i = 0; i < 3; i++) {
    const t = (i * Math.PI) / 3;
    arms.body.box(0.86, 0.04, 0.04, IRON, [0, 0.12, 0], [0, t, 0]);
    for (const s of [-1, 1]) arms.body.box(0.025, 0.12, 0.05, IRON, [Math.cos(t) * s * 0.33, 0.05, -Math.sin(t) * s * 0.33], [0, t, 0]);
  }
  arms.body.cyl(0.05, 0.05, 0.26, IRON, [0, 0.1, 0], undefined, 7);
  anims.push({ layers: arms.build(), pivot: [wx, G + 0.46, wz], motion: { kind: 'spin', axis: 'y', speed: 0.9 } });
  // calha da terra azul, do andaime à bacia
  bar(b, [sx - 0.1, G + 1.18, z1], [wx + 0.15, G + 0.66, wz - 0.35], 0.11, WOOD_LIGHT);
  // casa da máquina a vapor
  hallZ(b, 1.48, 1.3, G, 0.72, 0.95, 0.55, 0.24, { wall: BRICK, roof: ZINC, seam: ZINC_DARK });
  const front = wall(1.48, 1.775, '+z');
  put(b, front, 0, G + 0.22, 0.02, 0.22, 0.44, 0.03, '#4f5a4f');
  put(a, front, 0, G + 0.53, 0.015, 0.6, 0.05, 0.02, WHITE);
  const mouth = stack(b, a, 1.58, 0.55, 1.95, 0.12);
  // mesas de escolha sob o toldo de lona
  for (const x of [-1.55, -0.35]) for (const z of [1.1, 1.75]) bar(b, [x, G, z], [x, G + (z < 1.5 ? 0.72 : 0.56), z], 0.05, WOOD_DARK);
  b.box(1.36, 0.025, 0.82, '#a3946f', [-0.95, G + 0.67, 1.42], [0.24, 0, 0]);
  a.box(1.36, 0.06, 0.02, WHITE, [-0.95, G + 0.55, 1.815]);
  for (const x of [-1.25, -0.65]) {
    b.box(0.46, 0.04, 0.3, WOOD_LIGHT, [x, G + 0.28, 1.5]);
    b.box(0.4, 0.26, 0.22, WOOD_DARK, [x, G + 0.13, 1.5]);
    for (const [i, k] of [-0.12, 0.02, 0.13].entries()) d.sphere(0.028, i % 2 ? '#c9d6d8' : '#5f7383', [x + k, G + 0.315, 1.52], undefined, 5);
  }
  heap(b, -1.55, 0.95, 0.24, 0.2, '#656d6f');
  if (level >= 3) lamp(d, small.glass, -0.1, 1.8, G);
  if (level >= 6) heap(b, 1.6, -1.5, 0.28, 0.32, '#7a6e57');
  if (level >= 9) pennant(b, a, sx + 0.24, G + 1.7, z0, 0.8);
  return finish(l, small, 2.6, [mouth], anims);
}

/** Poço de petróleo: torre de madeira treliçada, balancim tocado por correia pela locomóvel, dornas de madeira e a carroça dos barris. */
export function epochOilWell(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a } = l;
  const d = small.body;
  ground(b, '#7b6d56');
  const [hx, hz, hh] = [0.85, -0.3, 3.0];
  // torre: quatro pernas que fecham para cima, com travessas e escoras em cada lance
  const leg = (sx: number, sz: number, y: number): V3 => {
    const k = 0.68 - 0.5 * (y / hh);
    return [hx + sx * k, G + y, hz + sz * k];
  };
  b.box(1.62, 0.07, 1.62, WOOD_DARK, [hx, G + 0.035, hz]);
  for (const s of [-1, 1]) for (const t of [-1, 1]) bar(b, leg(s, t, 0), leg(s, t, hh), 0.085, WOOD);
  const lv = [0.72, 1.35, 1.9, 2.38, 2.78];
  for (const [i, y] of lv.entries())
    for (const t of [-1, 1]) {
      bar(b, leg(-1, t, y), leg(1, t, y), 0.05, WOOD_DARK);
      bar(b, leg(t, -1, y), leg(t, 1, y), 0.05, WOOD_DARK);
      if (!i) continue;
      const p = lv[i - 1]!;
      bar(d, leg(-1, t, p), leg(1, t, y), 0.034, WOOD_LIGHT);
      bar(d, leg(1, t, p), leg(-1, t, y), 0.034, WOOD_LIGHT);
      bar(d, leg(t, -1, p), leg(t, 1, y), 0.034, WOOD_LIGHT);
      bar(d, leg(t, 1, p), leg(t, -1, y), 0.034, WOOD_LIGHT);
    }
  b.box(0.52, 0.06, 0.52, WOOD_DARK, [hx, G + hh, hz]);
  a.box(0.54, 0.09, 0.54, WHITE, [hx, G + hh - 0.09, hz]);
  for (const s of [-1, 1]) b.box(0.06, 0.22, 0.05, WOOD_DARK, [hx, G + hh + 0.13, hz + s * 0.09]);
  b.cyl(0.13, 0.13, 0.06, IRON, [hx, G + hh + 0.2, hz], [Math.PI / 2, 0, 0], 10);
  for (let i = 0; i < 11; i++) d.box(0.2, 0.02, 0.025, WOOD_LIGHT, [leg(1, 0, 0.2 + i * 0.25)[0] + 0.03, G + 0.2 + i * 0.25, hz], [0, Math.PI / 2, 0]);
  // boca do poço e o cabo da coroa
  b.cyl(0.09, 0.11, 0.34, IRON, [hx, G + 0.24, hz], undefined, 8);
  b.cyl(0.14, 0.14, 0.05, IRON, [hx, G + 0.36, hz], undefined, 8);
  bar(b, [hx, G + 0.4, hz + 0.11], [hx, G + hh + 0.1, hz + 0.11], 0.014, IRON);
  // esteio do balancim, balancim e a roda da correia
  const [bx, by] = [0.02, G + 1.02];
  for (const s of [-1, 1]) bar(b, [bx - s * 0.02 + s * 0.24, G, hz], [bx, by - 0.03, hz], 0.09, WOOD_DARK);
  for (const s of [-1, 1]) bar(b, [bx, G, hz + s * 0.22], [bx, by - 0.05, hz + s * 0.07], 0.06, WOOD_DARK);
  const beam = layers();
  beam.body.box(1.72, 0.14, 0.12, WOOD, [0.01, 0.04, 0]);
  for (const k of [-0.72, 0, 0.76]) beam.body.box(0.06, 0.17, 0.14, IRON, [k, 0.04, 0]);
  bar(beam.body, [0.83, 0, 0], [0.83, -0.64, 0], 0.03, IRON);
  bar(beam.body, [-0.78, 0, 0.09], [-0.78, -0.62, 0.09], 0.05, WOOD_LIGHT);
  const wheel = layers();
  spoked(wheel.body, 0.32, WOOD_LIGHT);
  b.box(0.12, 0.42, 0.06, WOOD_DARK, [-0.76, G + 0.21, hz - 0.14]);
  const eng = portableEngine(b, -1.42, hz - 0.2);
  bar(b, [eng.flywheel[0], G + 0.8, hz], [-0.76, G + 0.74, hz], 0.034, '#4b382b');
  bar(b, [eng.flywheel[0], G + 0.4, hz], [-0.76, G + 0.12, hz], 0.034, '#4b382b');
  // dornas de aduelas com a bica que vem do poço
  const vat = (x: number, z: number, r: number, h: number) => {
    b.cyl(r * 1.1, r * 1.1, 0.08, BASE, [x, G + 0.04, z], undefined, 12);
    b.cyl(r, r * 1.06, h, WOOD_LIGHT, [x, G + 0.08 + h / 2, z], undefined, 12);
    for (const t of [0.12, 0.5, 0.88]) b.cyl(r * (1.075 - 0.06 * t), r * (1.08 - 0.06 * t), 0.035, IRON, [x, G + 0.08 + h * t, z], undefined, 12);
    b.cyl(r * 0.92, r * 0.92, 0.02, '#1d1a18', [x, G + 0.085 + h, z], undefined, 12);
  };
  vat(-1.25, 1.1, 0.44, 0.72);
  vat(-0.25, 1.15, 0.38, 0.55);
  a.cyl(0.452, 0.455, 0.07, WHITE, [-1.25, G + 0.62, 1.1], undefined, 12);
  bar(b, [hx - 0.08, G + 0.42, hz], [-0.08, G + 0.68, 0.98], 0.07, WOOD);
  bar(b, [-0.55, G + 0.56, 1.14], [-0.9, G + 0.74, 1.12], 0.06, IRON);
  // casa das ferramentas, de tábuas
  hallZ(b, -0.75, -1.4, G, 0.95, 0.8, 0.6, 0.24, { wall: WOOD, roof: ZINC, seam: ZINC_DARK });
  put(b, wall(-0.75, -1.0, '+z'), -0.18, G + 0.24, 0.02, 0.24, 0.48, 0.03, WOOD_DARK);
  opening(l, wall(-0.75, -1.0, '+z'), 0.22, G + 0.36, 0.17, 0.2, 'flat', WOOD_LIGHT, WOOD, true);
  // hastes de perfuração apoiadas, barris e a carroça que os leva
  for (let i = 0; i < 4; i++) bar(d, [0.0 + i * 0.07, G, -1.35], [0.12 + i * 0.05, G + 1.5, -1.05], 0.03, IRON);
  bar(d, [-0.1, G + 1.2, -1.08], [0.45, G + 1.2, -1.08], 0.05, WOOD_DARK);
  for (const x of [-0.1, 0.45]) bar(d, [x, G, -1.08], [x, G + 1.2, -1.08], 0.05, WOOD_DARK);
  for (const [x, z] of [[-1.72, 1.7], [-1.5, 1.74], [-0.68, 1.72], [-0.46, 1.7]] as const) keg(d, x, z, G);
  cart(d, 0.8, 1.45, G, 'kegs');
  // terra encharcada em volta da boca
  b.cyl(0.5, 0.56, 0.012, '#3a3129', [1.35, G + 0.006, 0.85], undefined, 9);
  if (level >= 3) lamp(d, small.glass, 1.78, 0.75, G);
  if (level >= 6) vat(1.45, -1.55, 0.3, 0.5);
  if (level >= 9) pennant(b, a, -0.75, G + 0.84, -1.05, 0.7);
  return finish(l, small, 3.45, [eng.mouth], [
    { layers: beam.build(), pivot: [bx, by, hz], motion: { kind: 'swing', axis: 'z', amp: 0.15, speed: 1.7 } },
    { layers: wheel.build(), pivot: [-0.76, G + 0.43, hz], motion: { kind: 'spin', axis: 'z', speed: 1.7 } },
    { layers: flywheel(0.2), pivot: eng.flywheel, motion: { kind: 'spin', axis: 'z', speed: 2.7 } },
  ]);
}

/** Fazenda: celeiro de tábuas, casa caiada, cata-vento da água, medas de feno, horta e o cercado das ovelhas. */
export function epochFarm(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  ground(b, '#6d7350');
  b.box(1.5, 0.012, 2.1, EARTH, [0.05, G + 0.006, 0.85]);
  // celeiro: embasamento de pedra, tábuas em pé, portão de duas folhas e a porta do feno na empena
  const [x, z, w, dp, h] = [-0.85, -0.95, 1.5, 1.6, 0.95];
  b.box(w + 0.08, 0.16, dp + 0.08, BASE, [x, G + 0.08, z]);
  hallZ(b, x, z, G + 0.08, w, dp, h, 0.68, { wall: '#7a5847', roof: '#6f6250', seam: '#574c3e' }, 0.14);
  const F = wall(x, z + dp / 2, '+z');
  for (let i = 0; i < 8; i++) put(d, F, -0.66 + i * 0.19, G + 0.62, 0.005, 0.016, 0.8, 0.02, '#604436');
  put(b, F, 0, G + 0.45, 0.02, 0.72, 0.72, 0.03, WOOD_LIGHT);
  put(b, F, 0, G + 0.43, 0.035, 0.62, 0.66, 0.03, WOOD);
  put(b, F, 0, G + 0.43, 0.055, 0.02, 0.66, 0.02, DARK);
  put(b, F, 0, G + 1.2, 0.02, 0.32, 0.32, 0.03, '#2a221c');
  put(b, F, 0, G + 1.1, 0.04, 0.26, 0.1, 0.04, '#b39a58');
  put(a, F, 0, G + 0.86, 0.03, 0.86, 0.06, 0.02, WHITE);
  bar(b, [x, G + 1.52, z + dp / 2], [x, G + 1.52, z + dp / 2 + 0.3], 0.05, WOOD_DARK);
  for (const s of [-1, 1]) g.box(0.02, 0.18, 0.24, WHITE, [x - w / 2 - 0.005, G + 0.66, z + s * 0.4]);
  // casa caiada, com a chaminé
  const [cx, cz] = [1.12, -1.15];
  b.box(1.16, 0.1, 0.86, BASE, [cx, G + 0.05, cz]);
  b.box(1.1, 0.62, 0.8, '#c3b89c', [cx, G + 0.31, cz]);
  b.gable(1.1, 0.8, 0.42, '#c3b89c', [cx, G + 0.62, cz]);
  roofX(b, cx, G + 0.62, cz, 1.1, 0.8, 0.42, '#7d5847', '#694a3d');
  const H = wall(cx, cz + 0.4, '+z');
  put(b, H, 0, G + 0.24, 0.02, 0.2, 0.46, 0.03, '#4f5a4f');
  for (const s of [-1, 1]) opening(l, H, s * 0.32, G + 0.36, 0.17, 0.22, 'flat', WOOD_LIGHT, WOOD);
  b.box(0.17, 0.46, 0.17, BRICK, [cx + 0.36, G + 1.05, cz - 0.1]);
  b.box(0.21, 0.05, 0.21, BRICK_DARK, [cx + 0.36, G + 1.28, cz - 0.1]);
  // cata-vento da bomba d'água: torre de madeira, roda de muitas pás e o cocho
  const [vx, vz, vh] = [0.15, -0.1, 2.1];
  const leg = (s: number, t: number, y: number): V3 => [vx + s * (0.3 - 0.24 * (y / vh)), G + y, vz + t * (0.3 - 0.24 * (y / vh))];
  for (const s of [-1, 1]) for (const t of [-1, 1]) bar(b, leg(s, t, 0), leg(s, t, vh), 0.055, WOOD);
  for (const y of [0.6, 1.2, 1.7]) for (const t of [-1, 1]) {
    bar(d, leg(-1, t, y), leg(1, t, y), 0.038, WOOD_DARK);
    bar(d, leg(t, -1, y), leg(t, 1, y), 0.038, WOOD_DARK);
  }
  b.box(0.13, 0.13, 0.3, IRON, [vx, G + vh + 0.06, vz + 0.02]);
  bar(b, [vx, G + vh + 0.06, vz - 0.1], [vx, G + vh + 0.06, vz - 0.5], 0.035, IRON);
  a.box(0.02, 0.24, 0.3, WHITE, [vx, G + vh + 0.08, vz - 0.6]);
  const vane = layers();
  for (let i = 0; i < 12; i++) {
    const t = (i * Math.PI) / 6;
    vane.body.box(0.27, 0.13, 0.012, i % 2 ? '#a7a294' : '#96917f', [Math.cos(t) * 0.31, Math.sin(t) * 0.31, 0], [0.45, 0, t]);
  }
  vane.body.add(new THREE.TorusGeometry(0.31, 0.012, 3, 16), IRON);
  vane.body.cyl(0.06, 0.06, 0.09, IRON, [0, 0, 0], [Math.PI / 2, 0, 0], 8);
  b.cyl(0.05, 0.05, 0.6, IRON, [vx, G + 0.3, vz], undefined, 6);
  b.box(0.56, 0.17, 0.24, WOOD_DARK, [vx + 0.55, G + 0.085, vz]);
  b.box(0.48, 0.02, 0.17, '#66787a', [vx + 0.55, G + 0.165, vz]);
  bar(b, [vx, G + 0.42, vz], [vx + 0.36, G + 0.28, vz], 0.045, IRON);
  // medas de feno com a vara no meio
  const hay = (px: number, pz: number, r: number) => {
    b.cyl(r * 0.86, r, r * 0.95, '#b0975a', [px, G + r * 0.475, pz], undefined, 9);
    b.cyl(0.03, r * 0.95, r * 1.05, '#9c8550', [px, G + r * 1.47, pz], undefined, 9);
    bar(b, [px, G + r * 1.9, pz], [px, G + r * 2.3, pz], 0.036, WOOD_DARK);
  };
  hay(-1.52, 0.42, 0.3);
  // horta em leiras
  b.box(1.05, 0.03, 1.15, '#5f4d39', [-1.28, G + 0.015, 1.3]);
  for (let i = 0; i < 5; i++) {
    b.box(0.12, 0.05, 1.08, '#6d5842', [-1.7 + i * 0.21, G + 0.05, 1.3]);
    for (let k = 0; k < 5; k++) d.add(new THREE.IcosahedronGeometry(0.055, 0), i % 2 ? '#66753f' : '#7b7f4a', { pos: [-1.7 + i * 0.21, G + 0.1, 0.88 + k * 0.21] });
  }
  // cercado com as ovelhas
  const [p0, p1, q0, q1] = [0.98, 1.84, -0.32, 0.72];
  for (const [ax, az, ex, ez] of [[p0, q0, p1, q0], [p1, q0, p1, q1], [p0, q1, p1, q1], [p0, q0, p0, 0.2]] as const) for (const y of [0.13, 0.25]) bar(b, [ax, G + y, az], [ex, G + y, ez], 0.036, WOOD_LIGHT);
  for (const [px, pz] of [[p0, q0], [1.41, q0], [p1, q0], [p1, 0.2], [p1, q1], [1.41, q1], [p0, q1], [p0, 0.2]] as const) b.box(0.05, 0.32, 0.05, WOOD_DARK, [px, G + 0.16, pz]);
  for (const [px, pz, t] of [[1.3, 0.0, 0.4], [1.58, 0.36, 2.2], [1.24, 0.45, -0.6]] as const) {
    const [c, s] = [Math.cos(t), Math.sin(t)];
    d.add(new THREE.IcosahedronGeometry(0.1, 0), '#c9bfa8', { pos: [px, G + 0.16, pz], rot: [0, -t, 0], scale: [1.35, 0.9, 0.95] });
    d.box(0.085, 0.07, 0.06, '#4a4038', [px + c * 0.15, G + 0.2, pz + s * 0.15], [0, -t, 0]);
    for (const k of [-1, 1]) for (const m of [-1, 1]) d.box(0.022, 0.1, 0.022, '#4a4038', [px + c * k * 0.07 - s * m * 0.04, G + 0.05, pz + s * k * 0.07 + c * m * 0.04]);
  }
  // a carroça da colheita
  cart(d, 0.55, 1.5, G, 'sacks');
  if (level >= 3) {
    hay(-0.62, 0.42, 0.24);
    lamp(d, small.glass, 0.62, 0.95, G);
  }
  if (level >= 6) {
    // paiol de milho, de ripas, sobre estacas
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(0.06, 0.18, 0.06, WOOD_DARK, [0.3 + s * 0.16, G + 0.09, -1.35 + t * 0.32]);
    hallZ(b, 0.3, -1.35, G + 0.18, 0.42, 0.8, 0.42, 0.18, { wall: '#a88d50', roof: '#6f6250', seam: '#574c3e' }, 0.06);
    for (let i = 0; i < 4; i++) d.box(0.44, 0.03, 0.82, WOOD_DARK, [0.3, G + 0.24 + i * 0.1, -1.35]);
  }
  if (level >= 9) pennant(b, a, x, G + 1.78, z + 0.5, 0.6);
  return finish(l, small, 2.75, [], [{ layers: vane.build(), pivot: [vx, G + vh + 0.06, vz + 0.2], motion: { kind: 'spin', axis: 'z', speed: 1.1, gust: 0.5, gustSpeed: 0.3 } }]);
}

/** Vaga de carga das caravanas em 1914: chão de pedra com guia de madeira, frades e a carga ao lado, sem pintura nem placa. */
export function epochLoadingBay(len: number): ModelLayers {
  const l = layers();
  const { body: b, accent: a } = l;
  const W = 1.25;
  b.box(len, 0.012, W, '#7a6e59', [0, 0.01, 0]);
  const n = Math.round(len / 0.3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if ((i * 3 + k * 5) % 4) b.box(0.26, 0.008, 0.26, (i + k) % 2 ? '#867a64' : '#6f6451', [-len / 2 + ((i + 0.5) * len) / n, 0.018, -W / 2 + 0.17 + k * 0.303]);
  for (const s of [-1, 1]) b.box(len, 0.035, 0.05, WOOD_DARK, [0, 0.018, s * (W / 2 - 0.02)]);
  a.box(0.06, 0.012, W - 0.12, WHITE, [len / 2 - 0.05, 0.025, 0]);
  for (const s of [-1, 1]) b.cyl(0.045, 0.055, 0.28, WOOD, [len / 2 - 0.05, 0.14, s * (W / 2 + 0.05)], undefined, 7);
  crate(b, len / 2 - 0.3, W / 2 + 0.1, 0.2, 0, 0.1);
  keg(b, len / 2 - 0.56, W / 2 + 0.1, 0);
  return l.build();
}
