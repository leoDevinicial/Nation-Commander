import * as THREE from 'three';
import type { BuildingModel } from './buildingModels.ts';
import { layers, type PartBuilder } from './kit.ts';

/**
 * Ninho de Metralhadora de 1914 (24/12, `docs/INFANTARIA_EPOCA.md`): anel baixo de sacos de areia sobre um aterro de
 * terra, estrado de tábuas, caixas de munição e a lata de água da camisa do cano. A arma e a dupla não estão aqui: são as
 * da Equipe de Metralhadora, animadas (`render/NestCrews.ts`), e giram lá dentro; por isso o miolo fica livre (`NEST_FREE`)
 * e o muro, mais baixo que o cano. Em 1939 a arma é a Browning M2, refrigerada a ar: sai a lata de água e entram caixas de aço. Igual para todos os países, sem símbolo nem letreiro.
 */
export const NEST_FREE = 0.7;
export const NEST_WALL = 0.33;

const BAGS = ['#a08e6a', '#94825f', '#ab9a76', '#8b7a5a'];
const EARTH = '#6f5f47';
const EARTH_DARK = '#5c4e3b';
const WOOD = '#7d6248';
const WOOD_DARK = '#574332';
const TIN = '#5d6350';

/** Saco cheio: gomo achatado, com a boca amarrada numa ponta. `len` ao longo de x. */
function bag(b: PartBuilder, len: number, x: number, y: number, z: number, yaw: number, tilt: number, tone: string): void {
  const g = new THREE.SphereGeometry(0.5, 7, 5);
  const p = g.getAttribute('position');
  // ombros cheios e fundo chato: assenta no de baixo em vez de parecer um ovo
  for (let i = 0; i < p.count; i++) {
    const [vx, vy, vz] = [p.getX(i), p.getY(i), p.getZ(i)];
    p.setXYZ(i, Math.sign(vx) * Math.pow(Math.abs(vx) * 2, 0.6) * 0.5, Math.max(-0.36, Math.min(0.4, vy)), Math.sign(vz) * Math.pow(Math.abs(vz) * 2, 0.7) * 0.5);
  }
  b.add(g, tone, { pos: [x, y, z], rot: [0, yaw, tilt], scale: [len, 0.15, 0.17] });
}

export function epochMgNest(war: 1 | 2 = 1): BuildingModel {
  const l = layers();
  const { body: b, accent: a } = l;
  // aterro: terra jogada para fora, com a borda irregular
  b.cyl(0.88, 0.99, 0.09, EARTH, [0, 0.045, 0], undefined, 13);
  b.cyl(0.72, 0.72, 0.012, EARTH_DARK, [0, 0.092, 0], undefined, 13);
  for (let i = 0; i < 9; i++) {
    const t = i * 0.7 + 0.3;
    b.sphere(0.09, i % 2 ? EARTH : EARTH_DARK, [Math.cos(t) * 0.92, 0.05, Math.sin(t) * 0.92], [1.5, 0.7, 1.1], 6);
  }
  // estrado: tábuas soltas, cortadas no redondo do miolo
  for (let i = 0; i < 8; i++) {
    const z = (i - 3.5) * 0.155;
    const w = 2 * Math.sqrt(0.63 ** 2 - z * z);
    b.box(w, 0.018, 0.138, i % 3 === 1 ? WOOD_DARK : WOOD, [(i % 2 ? 1 : -1) * 0.012, 0.1, z]);
  }
  // três fiadas desencontradas; a entrada (−x) fica com uma fiada só, para a dupla passar
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    const n = 15;
    const rad = 0.835 - r * 0.012;
    for (let i = 0; i < n; i++) {
      const t = ((i + (r % 2) / 2) / n) * Math.PI * 2;
      if (r > 0 && Math.cos(t) < -0.9) continue;
      const k = (i * 7 + r * 5) % 11;
      bag(b, 0.375 + (k % 3) * 0.01, Math.cos(t) * (rad + ((k % 4) - 1.5) * 0.007), 0.125 + r * 0.088, Math.sin(t) * (rad + ((k % 4) - 1.5) * 0.007), -t + Math.PI / 2 + ((k % 5) - 2) * 0.03, ((k % 3) - 1) * 0.035, BAGS[(i * 3 + r * 2 + (k % 2)) % 4]!);
    }
  }
  // do lado de fora da entrada: caixas de munição e a lata de água, com a faixa lisa da nação na caixa de cima
  b.box(0.2, 0.12, 0.13, WOOD, [-0.86, 0.15, 0.4], [0, 0.5, 0]);
  b.box(0.18, 0.1, 0.12, '#86683f', [-0.86, 0.26, 0.4], [0, 0.75, 0]);
  a.box(0.184, 0.03, 0.124, '#ffffff', [-0.86, 0.27, 0.4], [0, 0.75, 0]);
  if (war === 1) {
    b.box(0.1, 0.15, 0.07, TIN, [-0.86, 0.165, -0.38], [0, -0.35, 0]);
    b.cyl(0.018, 0.018, 0.03, TIN, [-0.86, 0.255, -0.38], undefined, 6);
  } else {
    // 1939: a M2 não leva água; no lugar da lata, três caixas de aço de munição
    for (const [x, y, z, yaw] of [
      [-0.87, 0.15, -0.44, -0.3],
      [-0.85, 0.15, -0.31, -0.42],
      [-0.86, 0.265, -0.38, -0.2],
    ] as const) {
      b.box(0.17, 0.11, 0.09, TIN, [x, y, z], [0, yaw, 0]);
      b.box(0.176, 0.016, 0.096, '#454a3a', [x, y + 0.05, z], [0, yaw, 0]);
    }
  }
  // cor da nação que se lê de longe: panos lisos dobrados sobre a fiada de cima, dos dois lados
  for (const s of [-1, 1]) {
    const t = s * 1.75;
    const at = (rad: number, y: number): [number, number, number] => [Math.cos(t) * rad, y, Math.sin(t) * rad];
    a.box(0.02, 0.17, 0.26, '#ffffff', at(0.925, 0.29), [0, -t, 0.1]);
    a.box(0.17, 0.018, 0.26, '#ffffff', at(0.835, 0.372), [0, -t, 0]);
  }
  return { base: l.build(), detail: null, moving: null, height: 0.42 };
}
