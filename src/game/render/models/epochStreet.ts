import * as THREE from 'three';
import type { CarModel, StreetRig } from '../CityTraffic.ts';
import { HORSE } from '../horseGait.ts';
import { bar, truck } from './epochBarracks.ts';
import { riverClyde } from './epochMerchant.ts';
import { layers, PartBuilder, type ModelLayers } from './kit.ts';

/**
 * Rua da Grande Guerra (24/12, `docs/ARQUITETURA_EPOCA.md`): o que anda pelas estradas de 1914 no lugar dos carros e do
 * caminhão de hoje. Iguais para todos os países, sem placa, letra ou símbolo. Frente para +x.
 */
const IRON = '#37322d';
const TYRE = '#4a453e';
const WOOD = '#8a7152';
const LEATHER = '#4b382b';
const CANVAS = '#a3946f';
const BRASS = '#a98d4e';

/** Raio em que a roda é montada; cada veículo a desenha no tamanho dele (`StreetRig.wheels`). */
export const WHEEL_R = 0.1;

/** Roda de raios, com o eixo na origem: aro fino, raios cruzados e cubo. `iron`: aro de ferro das carroças. */
export function streetWheel(iron: boolean): THREE.BufferGeometry {
  const t = new PartBuilder();
  const r = WHEEL_R;
  t.add(new THREE.TorusGeometry(r - 0.011, 0.0145, 4, 12), iron ? IRON : TYRE);
  for (const a of [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]) t.box(2 * r - 0.03, 0.014, 0.012, WOOD, [0, 0, 0], [0, 0, a]);
  t.cyl(0.022, 0.022, 0.032, IRON, [0, 0, 0], [Math.PI / 2, 0, 0], 6);
  return t.build();
}

/** Automóvel de turismo: carroceria aberta, capota de lona, radiador de latão e estribo. */
function tourer(): CarModel {
  const p = new PartBuilder();
  const t = new PartBuilder();
  const g = new PartBuilder();
  const wheels: StreetRig['wheels'] = [];
  for (const s of [-1, 1]) {
    for (const x of [0.21, -0.2]) wheels.push([x, s * 0.14, 0.078]);
    // para-lamas e estribo
    p.box(0.15, 0.014, 0.05, '#8c8c8c', [0.22, 0.17, s * 0.14], [0, 0, -0.12]);
    p.box(0.16, 0.014, 0.05, '#8c8c8c', [-0.21, 0.17, s * 0.14], [0, 0, 0.12]);
    t.box(0.24, 0.012, 0.05, IRON, [0.01, 0.09, s * 0.135]);
    t.cyl(0.02, 0.02, 0.025, BRASS, [0.31, 0.19, s * 0.075], [0, 0, Math.PI / 2], 7);
    // esteios da capota
    t.box(0.01, 0.16, 0.01, IRON, [0.07, 0.31, s * 0.105]);
    t.box(0.01, 0.16, 0.01, IRON, [-0.25, 0.31, s * 0.105]);
    // portas e lateral
    p.box(0.36, 0.1, 0.014, '#ffffff', [-0.1, 0.2, s * 0.108]);
  }
  t.box(0.58, 0.025, 0.14, IRON, [0, 0.1, 0]);
  p.box(0.2, 0.1, 0.15, '#ffffff', [0.19, 0.175, 0]);
  t.box(0.016, 0.115, 0.14, BRASS, [0.297, 0.175, 0]);
  t.box(0.01, 0.09, 0.115, '#2f2c29', [0.303, 0.175, 0]);
  p.box(0.39, 0.03, 0.22, '#ffffff', [-0.1, 0.135, 0]);
  p.box(0.02, 0.13, 0.22, '#ffffff', [-0.285, 0.205, 0]);
  for (const x of [0.0, -0.18]) {
    t.box(0.09, 0.05, 0.19, LEATHER, [x, 0.18, 0]);
    t.box(0.03, 0.1, 0.19, LEATHER, [x - 0.05, 0.23, 0]);
  }
  g.box(0.008, 0.085, 0.19, '#ffffff', [0.085, 0.275, 0], [0, 0, 0.12]);
  t.box(0.38, 0.018, 0.25, CANVAS, [-0.09, 0.395, 0]);
  t.box(0.02, 0.12, 0.23, CANVAS, [-0.275, 0.335, 0]);
  return { paint: p.build(), trim: t.build(), glass: g.build(), rig: { wheels, iron: false } };
}

/** Furgão de entregas: caixa fechada pintada, cabine aberta com teto. */
function deliveryVan(): CarModel {
  const p = new PartBuilder();
  const t = new PartBuilder();
  const g = new PartBuilder();
  const wheels: StreetRig['wheels'] = [];
  for (const s of [-1, 1]) {
    for (const x of [0.22, -0.2]) wheels.push([x, s * 0.14, 0.078]);
    p.box(0.15, 0.014, 0.05, '#8c8c8c', [0.23, 0.17, s * 0.14], [0, 0, -0.12]);
    t.cyl(0.02, 0.02, 0.025, BRASS, [0.32, 0.19, s * 0.075], [0, 0, Math.PI / 2], 7);
    t.box(0.01, 0.17, 0.01, IRON, [0.12, 0.3, s * 0.11]);
    t.box(0.35, 0.012, 0.012, '#d2c6a6', [-0.15, 0.27, s * 0.128]);
  }
  t.box(0.6, 0.025, 0.14, IRON, [0, 0.1, 0]);
  p.box(0.18, 0.1, 0.15, '#ffffff', [0.21, 0.175, 0]);
  t.box(0.016, 0.115, 0.14, BRASS, [0.307, 0.175, 0]);
  t.box(0.09, 0.05, 0.2, LEATHER, [0.06, 0.18, 0]);
  p.box(0.36, 0.26, 0.25, '#ffffff', [-0.15, 0.255, 0]);
  t.box(0.52, 0.018, 0.27, '#544d43', [-0.07, 0.395, 0]);
  g.box(0.008, 0.08, 0.2, '#ffffff', [0.125, 0.29, 0]);
  return { paint: p.build(), trim: t.build(), glass: g.build(), rig: { wheels, iron: false } };
}

/** Varais e tirantes da carroça até o cavalo em `x`. */
function shafts(t: PartBuilder, x: number): void {
  for (const s of [-1, 1]) bar(t, [x - 0.24, 0.16, s * 0.07], [x + 0.1, 0.205, s * 0.062], 0.014, WOOD);
}

/** Sobrecor do pelo: baio, castanho, tordilho, preto e alazão (a crina e os arreios seguem escuros). */
export const HORSE_COATS = ['#7a5540', '#5b4133', '#a39a8c', '#46403c', '#8d6040'];

/**
 * Cavalo de tração em peças (`horseGait.ts`): corpo com pescoço, cabeça, crina, cauda e coalheira, e a perna em dois
 * ossos (origem na junta, para baixo). O pelo é branco e recebe a cor de cada cavalo.
 */
export function horseParts(): { body: THREE.BufferGeometry; upper: THREE.BufferGeometry; lower: THREE.BufferGeometry } {
  const coat = '#ffffff';
  const dark = '#3c322b';
  const b = new PartBuilder();
  const ring = (x: number, y: number, h: number, w: number): [number, number, number][] => [
    [x, y - h, -w * 0.55],
    [x, y - h, w * 0.55],
    [x, y, -w],
    [x, y, w],
    [x, y + h, -w * 0.5],
    [x, y + h, w * 0.5],
  ];
  // tronco: peito, barriga e garupa
  b.convex([...ring(0.135, 0.232, 0.042, 0.034), ...ring(0.07, 0.226, 0.056, 0.045)], coat);
  b.convex([...ring(0.07, 0.226, 0.056, 0.045), ...ring(-0.06, 0.224, 0.054, 0.045)], coat);
  b.convex([...ring(-0.06, 0.224, 0.054, 0.045), ...ring(-0.135, 0.238, 0.034, 0.03)], coat);
  // pescoço erguido, afinando, e a cabeça comprida
  const slab = (x: number, y: number, w: number, dx: number, dy: number): [number, number, number][] => [
    [x - dx, y + dy, -w],
    [x - dx, y + dy, w],
    [x + dx, y - dy, -w],
    [x + dx, y - dy, w],
  ];
  b.convex([...slab(0.112, 0.25, 0.028, 0.035, 0.034), ...slab(0.178, 0.352, 0.017, 0.022, 0.017)], coat);
  b.convex([...slab(0.17, 0.362, 0.019, 0.012, 0.022), ...slab(0.2, 0.347, 0.02, 0.012, 0.024), ...slab(0.262, 0.301, 0.012, 0.01, 0.013)], coat);
  for (const s of [-1, 1]) b.convex([[0.165, 0.378, s * 0.006], [0.181, 0.378, s * 0.006], [0.172, 0.378, s * 0.019], [0.169, 0.405, s * 0.013]], coat);
  // crina, cauda, coalheira e a sela dos varais
  b.convex([[0.082, 0.285, -0.008], [0.082, 0.285, 0.008], [0.166, 0.385, -0.007], [0.166, 0.385, 0.007], [0.1, 0.262, -0.008], [0.1, 0.262, 0.008], [0.182, 0.364, -0.007], [0.182, 0.364, 0.007]], dark);
  b.convex([[-0.132, 0.262, -0.01], [-0.132, 0.262, 0.01], [-0.165, 0.2, -0.013], [-0.165, 0.2, 0.013], [-0.158, 0.118, 0], [-0.142, 0.19, 0]], dark);
  b.box(0.026, 0.125, 0.094, dark, [0.098, 0.236, 0], [0, 0, -0.28]);
  b.box(0.03, 0.118, 0.097, dark, [0.005, 0.226, 0]);
  const up = new PartBuilder().convex(
    [
      [-0.024, 0.012, -0.013],
      [0.024, 0.012, -0.013],
      [-0.024, 0.012, 0.013],
      [0.024, 0.012, 0.013],
      [-0.012, -HORSE.upper, -0.009],
      [0.012, -HORSE.upper, -0.009],
      [-0.012, -HORSE.upper, 0.009],
      [0.012, -HORSE.upper, 0.009],
    ],
    coat,
  );
  const low = new PartBuilder();
  low.box(0.019, HORSE.lower - 0.018, 0.017, '#8a7d72', [0, -(HORSE.lower - 0.018) / 2 + 0.004, 0]);
  low.convex([[-0.011, -0.079, -0.01], [0.011, -0.079, -0.01], [-0.011, -0.079, 0.01], [0.011, -0.079, 0.01], [-0.014, -HORSE.lower, -0.014], [0.02, -HORSE.lower, -0.014], [-0.014, -HORSE.lower, 0.014], [0.02, -HORSE.lower, 0.014]], '#2f2823');
  return { body: b.build(), upper: up.build(), lower: low.build() };
}

/** Carroça de carga puxada por um cavalo: sacos sob a lona. */
function wagon(): CarModel {
  const p = new PartBuilder();
  const t = new PartBuilder();
  const g = new PartBuilder();
  const wheels: StreetRig['wheels'] = [];
  shafts(t, 0.2);
  p.box(0.36, 0.03, 0.2, '#d9d2c4', [-0.18, 0.19, 0]);
  for (const s of [-1, 1]) {
    p.box(0.36, 0.06, 0.014, '#d9d2c4', [-0.18, 0.23, s * 0.1]);
    wheels.push([-0.07, s * 0.125, 0.075]);
    wheels.push([-0.27, s * 0.125, 0.09]);
  }
  for (const [i, x] of [-0.29, -0.18, -0.07].entries()) t.box(0.105, 0.075, 0.17, i % 2 ? '#a59572' : '#94855f', [x, 0.245, 0], [0, i * 0.1, 0]);
  t.box(0.02, 0.1, 0.18, WOOD, [0.0, 0.25, 0]);
  g.box(0.012, 0.035, 0.012, '#ffffff', [0.0, 0.32, 0.08]);
  return { paint: p.build(), trim: t.build(), glass: g.build(), rig: { wheels, iron: true, horse: 0.2 } };
}

/** Charrete de duas rodas, com a capota de couro. */
function gig(): CarModel {
  const p = new PartBuilder();
  const t = new PartBuilder();
  const g = new PartBuilder();
  const wheels: StreetRig['wheels'] = [];
  shafts(t, 0.14);
  p.box(0.17, 0.09, 0.18, '#ffffff', [-0.19, 0.24, 0]);
  t.box(0.11, 0.035, 0.17, LEATHER, [-0.18, 0.3, 0]);
  p.box(0.015, 0.1, 0.18, '#ffffff', [-0.095, 0.22, 0], [0, 0, -0.35]);
  for (const s of [-1, 1]) wheels.push([-0.19, s * 0.125, 0.115]);
  t.box(0.2, 0.016, 0.2, '#37302a', [-0.2, 0.45, 0], [0, 0, 0.12]);
  t.box(0.016, 0.16, 0.2, '#37302a', [-0.29, 0.37, 0], [0, 0, 0.12]);
  for (const s of [-1, 1]) g.box(0.02, 0.035, 0.02, '#ffffff', [-0.1, 0.3, s * 0.105]);
  return { paint: p.build(), trim: t.build(), glass: g.build(), rig: { wheels, iron: true, horse: 0.14 } };
}

/** Na ordem do sorteio do `CityTraffic`: os dois primeiros são os mais comuns (em 1914, os de cavalo). */
export const epochCarModels = (): CarModel[] => [wagon(), gig(), tourer(), deliveryVan()];

/** Tintas escuras de 1914: preto, verde, vinho, azul, marrom e madeira. */
export const EPOCH_PAINT = ['#2f2d2b', '#3a4538', '#573430', '#38434f', '#65503a', '#7d6a4b', '#4a4640'];

/** Caminhão de carga das caravanas e dos comboios: o de 1914 da Base Militar, no tamanho do que ele substitui. */
export function epochCargoTruck(): ModelLayers {
  const l = layers();
  truck(l.body, l.glass, l.accent, 0, 0, 1, 0);
  const m = l.build();
  for (const g of [m.body, m.accent, m.glass]) if (g.getAttribute('position')) g.scale(2.2, 2.2, 2.2);
  return m;
}

/** Navio dos comboios marítimos: o mesmo cargueiro a vapor da tropa. */
export function epochCargoShip(): ModelLayers {
  return riverClyde().hull;
}
