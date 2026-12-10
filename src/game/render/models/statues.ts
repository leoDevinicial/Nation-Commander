import * as THREE from 'three';
import { C, layers, type PartBuilder } from './kit.ts';
import type { BuildingModel } from './buildingModels.ts';

/**
 * Estátuas dos fundadores do mundo (10/12, 4×4): homenagem a CommanderChad (a comandante de espada e escudo sobre a
 * cúpula), Fireknight886 (o cavaleiro de lança no cavalo empinado) e SeaMan (Poseidon com o tridente sobre as ondas).
 * Referências de forma: um monumento de aço numa colina, estatuetas de cavaleiro em justa e um Poseidon de mármore;
 * a leitura aqui é pela silhueta, em peças facetadas e cores chapadas, com a cor da nação no escudo, na manta do
 * cavalo e na placa.
 */

type Built = Omit<BuildingModel, 'detail'>;
type V3 = [number, number, number];

const PAVE = '#b8b2a3';
const PAVE_LINE = '#9d978a';
const HEDGE = '#4f6b3a';
const STEEL = '#c3c8ce';
const STEEL_SHADE = '#9da3ab';
const STEEL_DARK = '#6f757d';
const PEWTER = '#868b92';
const PEWTER_DARK = '#4e5258';
const GOLD = '#c9a24a';
const MARBLE = '#e8e4da';
const MARBLE_SHADE = '#cfc9bb';
const SEA = '#2f6db0';
const FOAM = '#e3edf2';

const up = new THREE.Vector3(0, 1, 0);

/** Peça cilíndrica de `a` até `b` (membro, haste, cabo), com raios nas duas pontas. */
function limb(p: PartBuilder, a: V3, b: V3, ra: number, rb: number, color: string, seg = 6): void {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(rb, ra, len, seg);
  const q = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize());
  g.applyQuaternion(q);
  const mid = va.add(vb).multiplyScalar(0.5);
  g.translate(mid.x, mid.y, mid.z);
  p.add(g, color);
}

/** Elipsoide facetado com rotação (corpo do cavalo, tronco, cabeça). */
function blob(p: PartBuilder, pos: V3, scale: V3, color: string, rot: V3 = [0, 0, 0], seg = 8): void {
  p.add(new THREE.SphereGeometry(1, seg, Math.max(4, seg - 2)), color, { pos, rot, scale });
}

/** Praça 4×4: piso de pedra com faixas, meio-fio, sebes nos cantos e quatro postes. */
function plaza(b: PartBuilder, g: PartBuilder): void {
  b.box(7.7, 0.08, 7.7, PAVE, [0, 0.04, 0]);
  b.box(7.8, 0.05, 7.8, C.concreteDark, [0, 0.025, 0]);
  for (const s of [-1, 1]) {
    b.box(7.4, 0.01, 0.07, PAVE_LINE, [0, 0.085, s * 3.05]);
    b.box(0.07, 0.01, 7.4, PAVE_LINE, [s * 3.05, 0.085, 0]);
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      // sebe em L no canto e poste com luminária
      b.box(1.2, 0.32, 0.34, HEDGE, [sx * 3.2, 0.24, sz * 3.55]);
      b.box(0.34, 0.32, 1.2, HEDGE, [sx * 3.55, 0.24, sz * 3.2]);
      b.cyl(0.04, 0.05, 1.3, C.metalDark, [sx * 2.75, 0.73, sz * 2.75], undefined, 6);
      g.box(0.16, 0.18, 0.16, '#ffffff', [sx * 2.75, 1.45, sz * 2.75]);
      b.box(0.22, 0.04, 0.22, C.metalDark, [sx * 2.75, 1.56, sz * 2.75]);
    }
}

/** Placa de bronze na frente do pedestal, com a faixa da nação. */
function plaque(b: PartBuilder, a: PartBuilder, z: number, y: number, w = 0.9): void {
  b.box(w, 0.42, 0.05, GOLD, [0, y, z]);
  a.box(w * 0.86, 0.1, 0.02, '#ffffff', [0, y + 0.08, z + 0.03]);
  for (let i = 0; i < 2; i++) b.box(w * 0.7, 0.025, 0.02, '#8a6b2a', [0, y - 0.05 - i * 0.07, z + 0.03]);
}

// ------------------------------------------------------------------ 1. Comandante (CommanderChad)

/**
 * A comandante: memorial de pedra com entrada envidraçada, cúpula facetada de placas escuras com contrafortes e, no
 * alto, a figura de aço de túnica longa e capa, com a espada erguida na mão direita e o escudo com o tridente (cor da
 * nação) na esquerda, os dois braços abertos em V.
 */
export function buildHonorCommander(): Built {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  plaza(b, g);
  // memorial: bloco de pedra com friso e entrada envidraçada na frente (+z)
  b.box(5.0, 0.95, 5.0, '#aaa497', [0, 0.55, 0]);
  b.box(5.12, 0.08, 5.12, '#c4beb1', [0, 1.06, 0]);
  g.box(1.7, 0.55, 0.03, '#ffffff', [0, 0.4, 2.51]);
  for (const x of [-0.85, -0.28, 0.28, 0.85]) b.box(0.05, 0.6, 0.06, C.metalDark, [x, 0.4, 2.53]);
  b.box(1.9, 0.08, 0.1, '#8a8478', [0, 0.72, 2.53]);
  // escadaria até a entrada
  for (let i = 0; i < 3; i++) b.box(2.4 - i * 0.2, 0.06, 0.3, '#bdb7aa', [0, 0.11 + i * 0.06, 3.25 - i * 0.22]);
  plaque(b, a, 2.53, 0.85, 1.2);
  // cúpula: tronco de cone de placas escuras, anel e contrafortes em cunha nas oito direções
  const domeY = 1.1;
  b.cyl(1.15, 2.05, 1.55, '#5f5e5b', [0, domeY + 0.775, 0], undefined, 16);
  for (let i = 0; i < 4; i++) b.cyl(2.05 - (i + 1) * 0.2, 2.05 - (i + 1) * 0.2, 0.02, '#4b4a47', [0, domeY + 0.38 * (i + 1), 0], undefined, 16);
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const cx = Math.sin(ang);
    const cz = Math.cos(ang);
    const px = (r: number) => cx * r;
    const pz = (r: number) => cz * r;
    const tx = -cz * 0.28;
    const tz = cx * 0.28;
    b.convex(
      [
        [px(2.0) + tx, domeY, pz(2.0) + tz],
        [px(2.0) - tx, domeY, pz(2.0) - tz],
        [px(2.55) + tx, domeY, pz(2.55) + tz],
        [px(2.55) - tx, domeY, pz(2.55) - tz],
        [px(1.75) + tx, domeY + 0.75, pz(1.75) + tz],
        [px(1.75) - tx, domeY + 0.75, pz(1.75) - tz],
      ],
      '#8f8a7f',
    );
  }
  const top = domeY + 1.55;
  b.cyl(1.22, 1.22, 0.14, '#8d8b86', [0, top + 0.07, 0], undefined, 16);
  const y0 = top + 0.14;
  // figura (frente para +z): túnica longa em tronco de cone com pregas, capa atrás e cinto
  b.cyl(0.36, 0.6, 1.95, STEEL, [0, y0 + 0.975, 0], undefined, 10);
  for (const x of [-0.3, -0.1, 0.1, 0.3]) b.box(0.07, 1.8, 0.07, STEEL_SHADE, [x * 1.1, y0 + 0.95, 0.47 - Math.abs(x) * 0.25], [-0.08, 0, 0]);
  b.convex(
    [
      [-0.5, y0 + 2.35, -0.15],
      [0.5, y0 + 2.35, -0.15],
      [-0.7, y0 + 0.05, -0.55],
      [0.7, y0 + 0.05, -0.55],
      [-0.5, y0 + 2.3, -0.32],
      [0.5, y0 + 2.3, -0.32],
      [-0.78, y0 + 0.05, -0.75],
      [0.78, y0 + 0.05, -0.75],
    ],
    STEEL_SHADE,
  );
  b.cyl(0.38, 0.38, 0.08, STEEL_DARK, [0, y0 + 1.95, 0], undefined, 10);
  // tronco e ombros
  b.convex(
    [
      [-0.36, y0 + 1.95, -0.2],
      [0.36, y0 + 1.95, -0.2],
      [-0.36, y0 + 1.95, 0.2],
      [0.36, y0 + 1.95, 0.2],
      [-0.48, y0 + 2.5, -0.18],
      [0.48, y0 + 2.5, -0.18],
      [-0.44, y0 + 2.5, 0.22],
      [0.44, y0 + 2.5, 0.22],
      [0, y0 + 2.62, 0],
    ],
    STEEL,
  );
  // cabeça com o cabelo preso em coque
  b.cyl(0.08, 0.1, 0.16, STEEL, [0, y0 + 2.66, 0], undefined, 6);
  blob(b, [0, y0 + 2.88, 0.02], [0.17, 0.21, 0.18], STEEL);
  blob(b, [0, y0 + 2.92, -0.16], [0.12, 0.12, 0.1], STEEL_SHADE);
  // braço direito (do observador: +x) erguido com a espada para o alto
  const sh: V3 = [0.46, y0 + 2.42, 0];
  const el: V3 = [0.72, y0 + 2.95, 0.04];
  const hd: V3 = [0.86, y0 + 3.45, 0.06];
  limb(b, sh, el, 0.13, 0.1, STEEL);
  limb(b, el, hd, 0.1, 0.08, STEEL);
  b.box(0.36, 0.06, 0.1, STEEL_DARK, [0.87, hd[1] + 0.1, 0.06]);
  b.box(0.08, 0.2, 0.08, STEEL_DARK, [0.87, hd[1] - 0.02, 0.06]);
  b.convex(
    [
      [0.83, hd[1] + 0.13, 0.04],
      [0.91, hd[1] + 0.13, 0.04],
      [0.83, hd[1] + 0.13, 0.08],
      [0.91, hd[1] + 0.13, 0.08],
      [0.835, hd[1] + 1.55, 0.06],
      [0.905, hd[1] + 1.55, 0.06],
      [0.87, hd[1] + 1.72, 0.06],
    ],
    '#dfe3e8',
  );
  // braço esquerdo erguido com o escudo
  const sl: V3 = [-0.46, y0 + 2.42, 0];
  const ell: V3 = [-0.74, y0 + 2.9, 0.06];
  const hl: V3 = [-0.9, y0 + 3.3, 0.12];
  limb(b, sl, ell, 0.13, 0.1, STEEL);
  limb(b, ell, hl, 0.1, 0.08, STEEL);
  // escudo (frente para +z): contorno de brasão em placa, borda e o tridente na cor da nação
  const sx = -1.02;
  const sy = hl[1] + 0.05;
  const sz = 0.22;
  shield(b, a, [sx, sy, sz]);
  return { base: l.build(), moving: null, height: y0 + 3.45 + 1.72 };
}

/** Escudo de pé (frente +z) com borda e emblema do tridente na cor da nação. */
function shield(b: PartBuilder, a: PartBuilder, at: V3): void {
  const [x, y, z] = at;
  const outline: [number, number][] = [
    [-0.36, 0.42],
    [0.36, 0.42],
    [0.36, -0.1],
    [0, -0.48],
    [-0.36, -0.1],
  ];
  const pts = (k: number, dz: number): V3[] => outline.map(([px, py]) => [x + px * k, y + py * k, z + dz]);
  b.convex([...pts(1, 0), ...pts(1, -0.07)], STEEL_SHADE);
  // campo do escudo
  a.convex([...pts(0.82, 0.012), ...pts(0.82, 0.03)], '#ffffff');
  // tridente em relevo sobre o campo
  const tz = z + 0.05;
  b.box(0.05, 0.42, 0.03, STEEL, [x, y - 0.02, tz]);
  for (const dx of [-0.13, 0.13]) b.box(0.045, 0.22, 0.03, STEEL, [x + dx, y + 0.09, tz]);
  b.box(0.3, 0.045, 0.03, STEEL, [x, y - 0.02, tz]);
}

// ------------------------------------------------------------------ 2. Cavaleiro (Fireknight886)

/**
 * O cavaleiro em justa: base de rocha escura, cavalo empinado (de perfil, frente para +x) com a manta na cor da nação e
 * barra dourada, e o cavaleiro de armadura de placas, elmo com viseira e penacho, lança em riste com flâmula.
 */
export function buildHonorKnight(): Built {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  plaza(b, g);
  // pedestal de pedra lavrada e base de rocha irregular por cima
  b.box(4.6, 0.7, 2.8, '#8f8a80', [0, 0.43, 0]);
  b.box(4.75, 0.08, 2.95, '#a8a296', [0, 0.82, 0]);
  b.box(4.75, 0.1, 2.95, '#7c776d', [0, 0.1, 0]);
  plaque(b, a, 1.41, 0.45, 1.3);
  b.convex(
    [
      [-2.0, 0.86, -1.1],
      [2.0, 0.86, -1.05],
      [-1.9, 0.86, 1.15],
      [2.05, 0.86, 1.1],
      [-1.6, 1.25, -0.7],
      [1.5, 1.3, -0.8],
      [-1.4, 1.2, 0.8],
      [1.7, 1.18, 0.75],
      [0.2, 1.4, 0.1],
    ],
    '#3d3f43',
  );
  const S = 1.45;
  const at = (x: number, y: number, z: number): V3 => [x * S, 1.3 + y * S, z * S];
  // cavalo empinado: corpo inclinado para cima na frente
  const lift = 0.42;
  blob(b, at(0, 1.05, 0), [0.95 * S, 0.42 * S, 0.36 * S], PEWTER, [0, 0, lift], 10);
  // pescoço e cabeça (com testeira) apontando para a frente e para cima
  limb(b, at(0.62, 1.38, 0), at(0.98, 1.95, 0), 0.26 * S, 0.17 * S, PEWTER, 7);
  blob(b, at(1.16, 2.0, 0), [0.32 * S, 0.14 * S, 0.13 * S], PEWTER, [0, 0, -0.55], 8);
  b.convex(
    [
      [...at(0.98, 2.12, -0.15)],
      [...at(0.98, 2.12, 0.15)],
      [...at(1.32, 1.95, -0.12)],
      [...at(1.32, 1.95, 0.12)],
      [...at(1.1, 2.24, 0)],
    ],
    PEWTER_DARK,
  );
  for (const z of [-0.07, 0.07]) b.cyl(0.0, 0.035 * S, 0.14 * S, PEWTER_DARK, at(0.95, 2.22, z), [0, 0, 0.3], 5);
  // crina (cor da nação) e rédeas douradas
  for (let i = 0; i < 4; i++) a.box(0.08 * S, 0.12 * S, 0.06 * S, '#ffffff', at(0.62 + i * 0.1, 1.6 + i * 0.12, 0), [0, 0, -0.6]);
  limb(b, at(1.25, 1.9, 0.1), at(0.55, 1.65, 0.12), 0.012 * S, 0.012 * S, GOLD, 4);
  // pernas traseiras no chão e dianteiras dobradas no ar
  for (const z of [-0.17, 0.17]) {
    limb(b, at(-0.7, 0.85, z), at(-0.82, 0.38, z), 0.13 * S, 0.08 * S, PEWTER, 6);
    limb(b, at(-0.82, 0.38, z), at(-0.68, 0.02, z), 0.07 * S, 0.06 * S, PEWTER, 6);
    b.cyl(0.07 * S, 0.08 * S, 0.06 * S, PEWTER_DARK, at(-0.66, 0.0, z), undefined, 6);
  }
  for (const [z, k] of [
    [-0.15, 0],
    [0.15, 1],
  ] as const) {
    const knee = at(0.95 + k * 0.08, 1.05 + k * 0.06, z);
    limb(b, at(0.6, 1.25, z), knee, 0.12 * S, 0.07 * S, PEWTER, 6);
    const hoof = at(1.12 + k * 0.08, 0.72 + k * 0.08, z);
    limb(b, knee, hoof, 0.065 * S, 0.055 * S, PEWTER, 6);
    b.cyl(0.06 * S, 0.07 * S, 0.06 * S, PEWTER_DARK, hoof, [0, 0, 0.9], 6);
  }
  // cauda
  limb(b, at(-0.92, 1.0, 0), at(-1.15, 0.55, 0), 0.08 * S, 0.12 * S, PEWTER_DARK, 6);
  limb(b, at(-1.15, 0.55, 0), at(-1.08, 0.18, 0), 0.12 * S, 0.05 * S, PEWTER_DARK, 6);
  // manta (caparazão): cai do lombo até perto dos joelhos, na cor da nação, com barra dourada
  for (const sz of [-1, 1]) {
    const z0 = sz * 0.33;
    const z1 = sz * 0.39;
    a.convex(
      [
        [...at(-0.6, 1.3, z0)],
        [...at(0.42, 1.55, z0)],
        [...at(-0.66, 0.84, z1)],
        [...at(0.46, 1.06, z1)],
        [...at(-0.6, 1.3, z0 + sz * 0.035)],
        [...at(0.42, 1.55, z0 + sz * 0.035)],
        [...at(-0.66, 0.84, z1 + sz * 0.035)],
        [...at(0.46, 1.06, z1 + sz * 0.035)],
      ],
      '#ffffff',
    );
    limb(b, at(-0.67, 0.83, z1 + sz * 0.03), at(0.47, 1.05, z1 + sz * 0.03), 0.025 * S, 0.025 * S, GOLD, 4);
    // brasão dourado no flanco
    b.box(0.18 * S, 0.18 * S, 0.02, GOLD, at(-0.2, 1.12, z1 + sz * 0.05), [0, 0, 0.3 + lift * 0.4]);
  }
  // sela
  b.box(0.42 * S, 0.1 * S, 0.5 * S, PEWTER_DARK, at(-0.05, 1.48, 0), [0, 0, lift * 0.6]);
  // cavaleiro: pernas abertas pelos flancos, tronco de armadura, elmo e penacho
  for (const z of [-0.3, 0.3]) {
    limb(b, at(-0.05, 1.55, z * 0.6), at(0.12, 1.22, z * 1.55), 0.1 * S, 0.08 * S, STEEL, 6);
    limb(b, at(0.12, 1.22, z * 1.55), at(0.02, 0.86, z * 1.6), 0.07 * S, 0.06 * S, STEEL, 6);
    b.box(0.18 * S, 0.06 * S, 0.08 * S, STEEL_DARK, at(0.05, 0.84, z * 1.6));
  }
  b.convex(
    [
      [...at(-0.2, 1.55, -0.2)],
      [...at(0.12, 1.55, -0.2)],
      [...at(-0.2, 1.55, 0.2)],
      [...at(0.12, 1.55, 0.2)],
      [...at(-0.22, 2.12, -0.26)],
      [...at(0.14, 2.1, -0.26)],
      [...at(-0.22, 2.12, 0.26)],
      [...at(0.14, 2.1, 0.26)],
    ],
    STEEL,
  );
  for (const z of [-0.27, 0.27]) blob(b, at(-0.04, 2.08, z), [0.13 * S, 0.1 * S, 0.12 * S], STEEL_SHADE);
  b.cyl(0.13 * S, 0.14 * S, 0.3 * S, STEEL, at(-0.04, 2.32, 0), undefined, 8);
  blob(b, at(-0.04, 2.47, 0), [0.13 * S, 0.08 * S, 0.14 * S], STEEL);
  b.box(0.03 * S, 0.035 * S, 0.2 * S, PEWTER_DARK, at(0.1, 2.33, 0));
  limb(b, at(-0.04, 2.52, 0), at(-0.36, 2.66, 0), 0.03 * S, 0.07 * S, GOLD, 5);
  a.convex(
    [
      [...at(-0.06, 2.55, -0.04)],
      [...at(-0.06, 2.55, 0.04)],
      [...at(-0.5, 2.62, -0.05)],
      [...at(-0.5, 2.62, 0.05)],
      [...at(-0.42, 2.42, 0)],
    ],
    '#ffffff',
  );
  // braços: o de lá segura as rédeas, o de cá apoia a lança em riste
  limb(b, at(-0.04, 2.0, -0.28), at(0.28, 1.72, -0.25), 0.07 * S, 0.06 * S, STEEL, 6);
  limb(b, at(-0.04, 2.0, 0.28), at(0.12, 1.75, 0.34), 0.07 * S, 0.06 * S, STEEL, 6);
  limb(b, at(0.12, 1.75, 0.34), at(0.34, 1.86, 0.3), 0.06 * S, 0.055 * S, STEEL, 6);
  // lança: cabo listrado (dourado e escuro), arandela e ponta, com flâmula da nação
  const l0 = at(-0.45, 1.68, 0.3);
  const l1 = at(1.95, 2.35, 0.22);
  limb(b, l0, l1, 0.035 * S, 0.025 * S, GOLD, 6);
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    const p: V3 = [l0[0] + (l1[0] - l0[0]) * t, l0[1] + (l1[1] - l0[1]) * t, l0[2] + (l1[2] - l0[2]) * t];
    b.cyl(0.04 * S, 0.04 * S, 0.06 * S, PEWTER_DARK, p, [0, 0, -1.3], 6);
  }
  b.cyl(0.02 * S, 0.12 * S, 0.12 * S, STEEL_DARK, at(0.3, 1.88, 0.3), [0, 0, -1.3], 8);
  limb(b, l1, at(2.15, 2.41, 0.21), 0.03 * S, 0.001, STEEL, 5);
  a.convex(
    [
      [...at(1.55, 2.25, 0.23)],
      [...at(1.8, 2.32, 0.23)],
      [...at(1.6, 2.02, 0.23)],
      [...at(1.55, 2.25, 0.25)],
      [...at(1.8, 2.32, 0.25)],
      [...at(1.6, 2.02, 0.25)],
    ],
    '#ffffff',
  );
  return { base: l.build(), moving: null, height: 1.3 + 2.66 * S };
}

// ------------------------------------------------------------------ 3. Poseidon (SeaMan)

/**
 * Poseidon: base redonda azul com as ondas espumando em volta, rochas, uma coluna partida e uma ânfora; o deus de
 * mármore de pé, barba e cabelo ao vento, coroa de pontas, o tridente firme na mão direita e a esquerda estendida
 * sobre o mar, com o pano preso na cintura.
 */
export function buildHonorSeaman(): Built {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  plaza(b, g);
  // espelho d'água redondo com borda de pedra e a base azul
  b.cyl(3.0, 3.05, 0.24, '#a39d90', [0, 0.18, 0], undefined, 20);
  b.cyl(2.75, 2.75, 0.06, SEA, [0, 0.32, 0], undefined, 20);
  b.cyl(1.55, 1.7, 0.42, '#255a96', [0, 0.53, 0], undefined, 14);
  b.cyl(1.58, 1.58, 0.05, '#3f80c4', [0, 0.76, 0], undefined, 14);
  plaque(b, a, 1.68, 0.53, 0.9);
  // ondas: cristas curvas de espuma em volta da base
  for (let k = 0; k < 9; k++) {
    const ang = (k / 9) * Math.PI * 2 + 0.2;
    const r = 1.3 + (k % 3) * 0.12;
    const x = Math.sin(ang) * r;
    const z = Math.cos(ang) * r;
    const h = 0.35 + (k % 2) * 0.2;
    b.convex(
      [
        [x - Math.cos(ang) * 0.32, 0.78, z + Math.sin(ang) * 0.32],
        [x + Math.cos(ang) * 0.32, 0.78, z - Math.sin(ang) * 0.32],
        [x + Math.sin(ang) * 0.3, 0.78, z + Math.cos(ang) * 0.3],
        [x - Math.sin(ang) * 0.05, 0.78 + h, z - Math.cos(ang) * 0.05],
        [x + Math.sin(ang) * 0.22, 0.78 + h * 0.75, z + Math.cos(ang) * 0.22],
      ],
      k % 2 ? FOAM : '#c9dce6',
    );
  }
  // rochas, coluna partida e ânfora tombada
  b.convex(
    [
      [-0.55, 0.78, -0.45],
      [0.55, 0.78, -0.45],
      [-0.6, 0.78, 0.45],
      [0.6, 0.78, 0.45],
      [-0.4, 1.12, -0.25],
      [0.35, 1.18, -0.3],
      [-0.3, 1.1, 0.3],
      [0.4, 1.12, 0.25],
    ],
    MARBLE_SHADE,
  );
  b.cyl(0.2, 0.22, 0.55, MARBLE, [0.95, 1.05, -0.55], undefined, 8);
  b.box(0.5, 0.08, 0.5, MARBLE_SHADE, [0.95, 0.8, -0.55]);
  blob(b, [-1.0, 0.95, 0.5], [0.22, 0.17, 0.17], MARBLE_SHADE, [0, 0.6, 1.2], 7);
  // a figura (frente para +z), de pé sobre a rocha: escala da estátua
  const y0 = 1.12;
  const S = 1.3;
  const at = (x: number, y: number, z: number): V3 => [x * S, y0 + y * S, z * S];
  // pernas em contrapposto
  limb(b, at(-0.17, 1.62, 0), at(-0.24, 0.85, 0.08), 0.14 * S, 0.1 * S, MARBLE, 7);
  limb(b, at(-0.24, 0.85, 0.08), at(-0.26, 0.08, 0.02), 0.1 * S, 0.07 * S, MARBLE, 7);
  limb(b, at(0.17, 1.62, 0), at(0.3, 0.88, -0.05), 0.14 * S, 0.1 * S, MARBLE, 7);
  limb(b, at(0.3, 0.88, -0.05), at(0.34, 0.08, -0.1), 0.1 * S, 0.07 * S, MARBLE, 7);
  for (const [x, z] of [
    [-0.26, 0.08],
    [0.34, -0.05],
  ] as const)
    b.box(0.13 * S, 0.07 * S, 0.26 * S, MARBLE, at(x, 0.035, z));
  // pano na cintura (cor da nação) caindo de um lado e pregas de mármore
  a.convex(
    [
      [...at(-0.34, 1.72, -0.2)],
      [...at(0.34, 1.72, -0.2)],
      [...at(-0.34, 1.72, 0.2)],
      [...at(0.34, 1.72, 0.2)],
      [...at(-0.42, 1.05, -0.24)],
      [...at(0.05, 0.95, -0.26)],
      [...at(-0.42, 1.0, 0.26)],
      [...at(0.12, 1.12, 0.26)],
    ],
    '#ffffff',
  );
  b.cyl(0.33 * S, 0.33 * S, 0.08 * S, MARBLE_SHADE, at(0, 1.74, 0), undefined, 10);
  // tronco musculoso: peitoral largo, cintura estreita, abdômen em blocos
  b.convex(
    [
      [...at(-0.28, 1.74, -0.16)],
      [...at(0.28, 1.74, -0.16)],
      [...at(-0.28, 1.74, 0.17)],
      [...at(0.28, 1.74, 0.17)],
      [...at(-0.5, 2.45, -0.18)],
      [...at(0.5, 2.45, -0.18)],
      [...at(-0.48, 2.42, 0.22)],
      [...at(0.48, 2.42, 0.22)],
      [...at(0, 2.58, 0)],
    ],
    MARBLE,
  );
  for (const x of [-0.17, 0.17]) b.box(0.32 * S, 0.17 * S, 0.06 * S, MARBLE_SHADE, at(x, 2.27, 0.2), [0.22, 0, x > 0 ? -0.12 : 0.12]);
  for (let r = 0; r < 3; r++) for (const x of [-0.07, 0.07]) b.box(0.11 * S, 0.1 * S, 0.04 * S, MARBLE_SHADE, at(x, 1.85 + r * 0.12, 0.18));
  // cabeça: pescoço, rosto, barba em cunha, cabelo para trás e coroa de pontas
  b.cyl(0.1 * S, 0.12 * S, 0.14 * S, MARBLE, at(0, 2.6, 0), undefined, 7);
  blob(b, at(0, 2.82, 0.02), [0.15 * S, 0.19 * S, 0.16 * S], MARBLE);
  b.convex(
    [
      [...at(-0.13, 2.78, 0.06)],
      [...at(0.13, 2.78, 0.06)],
      [...at(-0.1, 2.7, 0.16)],
      [...at(0.1, 2.7, 0.16)],
      [...at(0, 2.44, 0.2)],
      [...at(-0.08, 2.5, 0.08)],
      [...at(0.08, 2.5, 0.08)],
    ],
    MARBLE_SHADE,
  );
  b.convex(
    [
      [...at(-0.16, 2.95, -0.05)],
      [...at(0.16, 2.95, -0.05)],
      [...at(-0.15, 2.85, -0.18)],
      [...at(0.15, 2.85, -0.18)],
      [...at(-0.12, 2.55, -0.28)],
      [...at(0.12, 2.55, -0.28)],
    ],
    MARBLE_SHADE,
  );
  for (let i = 0; i < 5; i++) {
    const ang = (i / 4 - 0.5) * 1.6;
    b.cyl(0.0, 0.035 * S, 0.16 * S, GOLD, at(Math.sin(ang) * 0.13, 3.06, Math.cos(ang) * 0.1), undefined, 4);
  }
  b.cyl(0.15 * S, 0.15 * S, 0.04 * S, GOLD, at(0, 2.98, 0), undefined, 10);
  // braço direito (+x) para baixo segurando o tridente de pé
  const rs = at(0.5, 2.38, 0);
  const re = at(0.68, 1.95, 0.08);
  const rh = at(0.76, 1.55, 0.18);
  limb(b, rs, re, 0.13 * S, 0.1 * S, MARBLE, 7);
  limb(b, re, rh, 0.1 * S, 0.08 * S, MARBLE, 7);
  blob(b, rh, [0.07 * S, 0.08 * S, 0.07 * S], MARBLE);
  // tridente: haste do chão até acima da cabeça, com as três pontas douradas
  const tx = rh[0];
  const tz = rh[2];
  b.cyl(0.03 * S, 0.03 * S, 3.15 * S, GOLD, [tx, y0 + 1.58 * S, tz], undefined, 6);
  b.box(0.42 * S, 0.06 * S, 0.06 * S, GOLD, [tx, y0 + 3.18 * S, tz]);
  for (const dx of [-0.19, 0, 0.19]) {
    const h = dx === 0 ? 0.5 : 0.38;
    b.cyl(0.03 * S, 0.035 * S, h * S, GOLD, [tx + dx * S, y0 + (3.2 + h / 2) * S, tz], undefined, 5);
    b.cyl(0.0, 0.055 * S, 0.12 * S, GOLD, [tx + dx * S, y0 + (3.2 + h + 0.06) * S, tz], undefined, 4);
  }
  // braço esquerdo estendido à frente sobre o mar, mão aberta
  const ls = at(-0.5, 2.38, 0);
  const le = at(-0.82, 2.55, 0.22);
  const lh = at(-1.05, 2.82, 0.42);
  limb(b, ls, le, 0.13 * S, 0.1 * S, MARBLE, 7);
  limb(b, le, lh, 0.1 * S, 0.08 * S, MARBLE, 7);
  b.box(0.08 * S, 0.22 * S, 0.14 * S, MARBLE, [lh[0] - 0.05, lh[1] + 0.1, lh[2] + 0.04], [0.3, 0, 0.3]);
  return { base: l.build(), moving: null, height: y0 + 3.8 * S };
}
