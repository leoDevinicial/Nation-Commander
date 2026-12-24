import * as THREE from 'three';
import { box, cyl, mesh } from '../palette.ts';
import type { PartBuilder } from './kit.ts';

/**
 * Obras de 1914 (24/12): a boca de túnel de cantaria e o guindaste de madeira das melhorias. Antes o modo mostrava os do
 * jogo normal (portal de concreto com faixa amarela e preta, guindaste metálico de torre).
 */
const STONE = '#8f8772';
const STONE_LIGHT = '#a69d85';
const STONE_DARK = '#7a7361';
const ROCK = '#69645a';
const ROCK_LIGHT = '#777164';

/** Meia largura e altura da imposta do arco; o vão termina em `R + SPRING`. */
const R = 0.62;
const SPRING = 0.52;
const WALL_H = 1.46;
/** Quanto a base da boca de túnel entra no chão (a encosta é inclinada de lado). */
export const BURY = 0.6;

/**
 * Boca de túnel em arco de pedra: aduelas, pedra de fecho, cunhais, cornija e o aterro de rocha que leva o muro até a
 * encosta (sem ele a testeira ficaria solta, vista por trás). Local: x atravessa a pista e +z entra na montanha.
 */
export function epochTunnelPortal(b: PartBuilder, ex: number, ez: number, dx: number, dy: number): void {
  const yaw = Math.atan2(dx, dy);
  const put = (g: THREE.BufferGeometry, color: string) => b.add(g.rotateY(yaw).translate(ex, 0, ez), color);
  const block = (w: number, h: number, d: number, color: string, x: number, y: number, z: number, roll = 0) => put(new THREE.BoxGeometry(w, h, d).rotateZ(roll).translate(x, y, z), color);

  // muro com o vão em arco
  const wall = new THREE.Shape();
  wall.moveTo(-0.95, -BURY).lineTo(-R, -BURY).lineTo(-R, SPRING);
  wall.absarc(0, SPRING, R, Math.PI, 0, true);
  wall.lineTo(R, -BURY).lineTo(0.95, -BURY).lineTo(0.95, WALL_H).lineTo(-0.95, WALL_H).closePath();
  put(new THREE.ExtrudeGeometry(wall, { depth: 0.3, bevelEnabled: false, curveSegments: 9 }).translate(0, 0, -0.06), STONE);
  // escuridão lá dentro
  const hole = new THREE.Shape();
  hole.moveTo(-R - 0.02, -BURY).lineTo(R + 0.02, -BURY).lineTo(R + 0.02, SPRING);
  hole.absarc(0, SPRING, R + 0.02, 0, Math.PI, false);
  put(new THREE.ExtrudeGeometry(hole, { depth: 0.04, bevelEnabled: false, curveSegments: 9 }).translate(0, 0, 0.18), '#0b0c0e');

  // aduelas do arco e a pedra de fecho
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI;
    const key = i === (N - 1) / 2;
    const len = key ? 0.27 : 0.17;
    const r = R + len / 2 - 0.02;
    block(key ? 0.2 : (Math.PI * (R + 0.09)) / N - 0.02, len, key ? 0.16 : 0.1, key || i % 2 ? STONE_LIGHT : STONE_DARK, Math.cos(a) * r, SPRING + Math.sin(a) * r, key ? -0.09 : -0.07, a - Math.PI / 2);
  }
  // cunhais: pedras compridas e curtas alternadas nas ombreiras e nas quinas
  for (const s of [-1, 1])
    for (let i = -2; i < 6; i++) {
      const y = 0.12 + i * 0.235;
      const long = i % 2 === 0;
      if (i < 2) block(long ? 0.2 : 0.14, 0.215, 0.09, long ? STONE_LIGHT : STONE_DARK, s * (R + (long ? 0.09 : 0.06)), y, -0.065);
      block(long ? 0.2 : 0.13, 0.215, 0.36, long ? STONE_DARK : STONE_LIGHT, s * (0.96 - (long ? 0.08 : 0.045)), y, 0.09);
    }
  // cornija e parapeito
  block(2.06, 0.09, 0.44, STONE_LIGHT, 0, WALL_H + 0.045, 0.08);
  block(1.86, 0.17, 0.26, STONE, 0, WALL_H + 0.17, 0.09);

  // aterro: três seções que baixam até o chão da encosta
  const secs: [number, number, number, number][] = [
    [0.22, 0.93, 0.7, WALL_H - 0.02],
    [1.0, 1.02, 0.6, 1.12],
    [1.95, 0.8, 0.34, 0.22],
  ];
  const ring = ([z, foot, top, h]: [number, number, number, number], k: number): [number, number, number][] => [
    [-foot, -BURY, z],
    [-top - 0.05 * k, h * 0.92, z],
    [top * 0.25, h + 0.05, z],
    [top + 0.04, h * 0.86, z],
    [foot, -BURY, z],
  ];
  const rings = secs.map(ring);
  const tri: [number[], number[]] = [[], []];
  for (let k = 0; k < rings.length - 1; k++)
    for (let i = 0; i < 4; i++) {
      const [p, q, r, s] = [rings[k]![i]!, rings[k]![i + 1]!, rings[k + 1]![i]!, rings[k + 1]![i + 1]!];
      tri[(k + i) % 2]!.push(...p, ...r, ...q, ...q, ...r, ...s);
    }
  const last = rings[rings.length - 1]!;
  for (let i = 1; i < 4; i++) tri[0].push(...last[0]!, ...last[i + 1]!, ...last[i]!);
  tri.forEach((v, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    put(g, i ? ROCK_LIGHT : ROCK);
  });
}

/**
 * Guindaste de madeira (*guy derrick*): mastro preso por estais, lança inclinada e a carga de tábuas no gancho. A lança
 * gira pelo mesmo `userData.jib` do guindaste de hoje.
 */
export function epochDerrick(size: number, height: number, wood: THREE.Material, rope: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const h = Math.max(2.4, height + 0.9);
  const x = size * 0.4;
  const z = -size * 0.4;
  const rod = (from: THREE.Vector3, to: THREE.Vector3, r: number, m: THREE.Material) => {
    const d = to.clone().sub(from);
    const o = mesh(cyl(r, r, d.length(), r > 0.03 ? 6 : 4), m, (from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return o;
  };
  const top = new THREE.Vector3(x, h, z);
  g.add(mesh(cyl(0.05, 0.085, h, 6), wood, x, h / 2, z));
  g.add(mesh(box(0.5, 0.08, 0.12), wood, x, 0.04, z), mesh(box(0.12, 0.08, 0.5), wood, x, 0.04, z));
  for (const [sx, sz] of [
    [0.16, -0.06],
    [-0.02, 0.9],
    [-0.9, -0.02],
  ] as const)
    g.add(rod(top, new THREE.Vector3(x + sx * size, 0, z + sz * size), 0.01, rope));
  const jib = new THREE.Group();
  jib.position.set(x, 0, z);
  const heel = new THREE.Vector3(-0.08, 0.32, 0);
  const tip = new THREE.Vector3(-size * 0.62, h * 0.86, 0);
  const head = new THREE.Vector3(0, h - 0.08, 0);
  const hook = new THREE.Vector3(tip.x, h * 0.42, 0);
  jib.add(rod(heel, tip, 0.045, wood), rod(head, tip, 0.012, rope), rod(tip, hook, 0.01, rope));
  for (const k of [-1, 0, 1]) jib.add(mesh(box(0.5, 0.035, 0.09), wood, hook.x, hook.y - 0.06 + (k === 0 ? 0.04 : 0), k * 0.07));
  g.add(jib);
  g.userData.jib = jib;
  return g;
}
