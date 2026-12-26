import * as THREE from 'three';
import type { BuildingModel } from './buildingModels.ts';
import { drum, grass, patch } from './epochAirfield.ts';
import { bar, truck } from './epochBarracks.ts';
import { crate } from './epochFactory.ts';
import { layers, PartBuilder } from './kit.ts';

/**
 * Base Aérea de 1939 (26/12, pela foto aérea enviada pelo responsável, `docs/ARQUITETURA_EPOCA.md`): igual para todos os países,
 * no terreno de 5×5 células. Da foto: o hangar duplo de telhados claros sobre a laje de concreto, os alojamentos compridos em
 * volta do pátio de terra, o bloco branco de teto chato, o galpão escuro e a pista com o caminho de rolagem em volta de uma
 * língua de areia. As vagas e o eixo do pouso são os de sempre (`AIRBASE_SLOTS`, `AIRBASE_RUNWAY`).
 */
type V3 = [number, number, number];

const Y = 0.075;
const DIRT = ['#6d5d45', '#756449', '#7b6a4e'] as const;
const SAND = ['#a3926f', '#ab9a76'] as const;
const GRASS = ['#5d6238', '#666a3e'] as const;
const ASPHALT = '#4d4a45';
const ASPHALT_LT = '#5a564f';
const CONCRETE = '#a9a292';
const CONCRETE_DK = '#8d8677';
const ROOF = '#c6c0b0';
const ROOF_DK = '#a9a292';
const WALL = '#b5ac98';
const WALL_DK = '#8f8674';
const DARK = '#25231f';
const STEEL = '#4e4c46';
const HUT_ROOF = '#8b7f6d';
const HUT_WALL = '#a2947a';
const WOOD_DK = '#54443a';

/** Eixo do pouso e as margens da pista. */
const RUN: [number, number] = [2.72, 4.18];

/** Pátio, pista e areia. A borda do terreno e as vagas ficam na mesma altura do campo de 1914. */
function ground(b: PartBuilder): void {
  grass(b, 4.95, 16, (x, z, n) => {
    if (z > 3.95 || (z > 1.95 && Math.abs(x) > 4.4)) return GRASS[n < 0.5 ? 0 : 1];
    return DIRT[n < 0.35 ? 0 : n < 0.75 ? 1 : 2];
  });
  // pista de asfalto, com o miolo gasto pelas rodas
  patch(
    b,
    [
      [-4.72, RUN[0]],
      [4.72, RUN[0]],
      [4.72, RUN[1]],
      [-4.72, RUN[1]],
    ],
    Y + 0.004,
    ASPHALT,
  );
  patch(
    b,
    [
      [-4.6, 3.12],
      [4.6, 3.2],
      [4.6, 3.7],
      [-4.6, 3.78],
    ],
    Y + 0.006,
    ASPHALT_LT,
  );
  patch(
    b,
    [
      [-3.75, 2.3],
      [-3.4, 2.08],
      [4.72, 1.93],
      [4.72, 2.76],
      [-3.2, 2.76],
      [-3.62, 2.54],
    ],
    Y + 0.002,
    SAND[0],
  );
  patch(
    b,
    [
      [-2.9, 2.36],
      [4.5, 2.14],
      [4.6, 2.5],
      [-2.4, 2.58],
    ],
    Y + 0.003,
    SAND[1],
  );
  // caminho de rolagem: sai da ponta esquerda, contorna a língua de areia e corre em frente às vagas
  patch(
    b,
    [
      [-4.72, 2.74],
      [-4.72, 1.9],
      [-4.3, 1.55],
      [4.72, 1.6],
      [4.72, 1.95],
      [-3.4, 2.12],
      [-3.72, 2.3],
      [-3.6, 2.5],
      [-3.1, 2.74],
    ],
    Y + 0.004,
    ASPHALT,
  );
  patch(
    b,
    [
      [-4.5, 1.94],
      [-4.2, 1.72],
      [4.6, 1.74],
      [4.6, 1.8],
      [-4.1, 1.84],
      [-4.4, 2.05],
    ],
    Y + 0.006,
    ASPHALT_LT,
  );
  // manchas de óleo e o rastro das rodas nas vagas
  for (const x of [-3.3, -1.1, 1.1, 3.3]) {
    patch(
      b,
      [
        [x - 0.3, 0.3],
        [x + 0.16, 0.22],
        [x + 0.34, 0.6],
        [x + 0.2, 1.1],
        [x - 0.22, 1.02],
        [x - 0.4, 0.66],
      ],
      Y + 0.003,
      '#5d4f3b',
    );
    for (const s of [-1, 1])
      patch(
        b,
        [
          [x + s * 0.24 - 0.03, 1.0],
          [x + s * 0.24 + 0.03, 1.0],
          [x + s * 0.24 + 0.03, 1.62],
          [x + s * 0.24 - 0.03, 1.62],
        ],
        Y + 0.004,
        '#5d4f3b',
      );
  }
}

/** Hangar duplo: duas águas claras lado a lado, o corredor baixo no meio e as bocas escuras viradas para o pátio (+z). */
function twinHangar(b: PartBuilder, a: PartBuilder, g: PartBuilder, d: PartBuilder): void {
  const [w, len, wall, rise] = [2.02, 2.05, 0.56, 0.4];
  const z = -1.88;
  const f = z + len / 2;
  const top = Y + 0.03 + wall;
  // laje de concreto que sobra em volta, em placas
  b.box(5.0, 0.05, 2.86, CONCRETE, [0.1, Y + 0.005, -1.76]);
  for (let i = 0; i < 5; i++) b.box(0.014, 0.004, 2.8, CONCRETE_DK, [-1.9 + i, Y + 0.031, -1.76]);
  b.box(4.96, 0.004, 0.014, CONCRETE_DK, [0.1, Y + 0.031, -0.62]);
  const ang = Math.atan2(rise, w / 2);
  const slope = Math.hypot(rise, w / 2);
  for (const s of [-1, 1]) {
    const x = 0.1 + s * 1.2;
    // paredes de fora e fundo; a frente fica aberta de lado a lado
    for (const k of [-1, 1]) b.box(0.06, wall, len, WALL, [x + k * (w / 2 - 0.03), Y + 0.03 + wall / 2, z]);
    b.side(
      [
        [-w / 2, 0],
        [w / 2, 0],
        [w / 2, wall],
        [0, wall + rise],
        [-w / 2, wall],
      ],
      0.06,
      WALL_DK,
      [x, Y + 0.03, z - len / 2 + 0.03],
    );
    b.side(
      [
        [-w / 2 + 0.05, 0],
        [w / 2 - 0.05, 0],
        [w / 2 - 0.05, wall],
        [0, wall + rise - 0.03],
        [-w / 2 + 0.05, wall],
      ],
      0.02,
      DARK,
      [x, Y + 0.03, f - 0.85],
    );
    b.box(w - 0.1, 0.006, 0.86, '#57534a', [x, Y + 0.034, f - 0.43]);
    // telhado de chapa clara, com as juntas e a cumeeira
    for (const k of [-1, 1]) {
      const at = (up: number): V3 => [x + k * (w / 4 + 0.012) + k * Math.sin(ang) * up, top + rise / 2 + Math.cos(ang) * up, z];
      b.box(slope + 0.07, 0.03, len + 0.12, ROOF, at(0.012), [0, 0, -k * ang]);
      for (let i = 0; i < 7; i++) b.box(slope + 0.07, 0.01, 0.014, ROOF_DK, [at(0.03)[0], at(0.03)[1], z - len / 2 + 0.12 + i * 0.3], [0, 0, -k * ang]);
      // faixa lisa da nação atravessando o telhado, para ler do alto
      a.box(slope + 0.07, 0.01, 0.15, '#ffffff', [at(0.033)[0], at(0.033)[1], f - 0.24], [0, 0, -k * ang]);
      // testeira
      bar(b, [x, top + rise + 0.0, f + 0.05], [x + k * (w / 2 + 0.02), top - 0.01, f + 0.05], 0.055, ROOF_DK);
      // folhas de correr recolhidas na lateral da boca
      b.box(0.2, wall - 0.02, 0.03, WALL, [x + k * (w / 2 - 0.12), Y + 0.03 + wall / 2, f + 0.01]);
      b.box(0.2, wall - 0.02, 0.03, WALL_DK, [x + k * (w / 2 - 0.2), Y + 0.03 + wall / 2, f - 0.03]);
      for (let i = 0; i < 2; i++) g.box(0.1, 0.1, 0.012, '#ffffff', [x + k * (w / 2 - 0.12), Y + 0.32 + i * 0.13, f + 0.027]);
    }
    b.box(0.08, 0.03, len + 0.12, ROOF_DK, [x, top + rise + 0.035, z]);
    // tesouras de aço à vista dentro da boca
    for (const dz of [0.12, 0.48]) {
      bar(b, [x - w / 2 + 0.05, top, f - dz], [x + w / 2 - 0.05, top, f - dz], 0.03, STEEL);
      for (let i = -2; i <= 2; i++)
        bar(
          b,
          [x + i * 0.32, top, f - dz],
          [x + i * 0.32 + (i <= 0 ? 0.16 : -0.16), top + rise * (1 - Math.abs(i * 0.32 + (i <= 0 ? 0.16 : -0.16)) / (w / 2)) - 0.02, f - dz],
          0.022,
          STEEL,
        );
    }
    // janelas da parede de fora
    for (let i = 0; i < 5; i++) {
      const cz = z - 0.78 + i * 0.36;
      b.box(0.014, 0.2, 0.25, '#d0c8b6', [x + s * (w / 2 + 0.004), Y + 0.4, cz]);
      g.box(0.014, 0.15, 0.2, '#ffffff', [x + s * (w / 2 + 0.01), Y + 0.4, cz]);
    }
    // ventiladores da cumeeira
    for (const dz of [-0.55, 0.1]) d.cyl(0.05, 0.05, 0.1, ROOF_DK, [x, top + rise + 0.09, z + dz], undefined, 7);
  }
  // corredor do meio, com o telhadinho próprio e a frente de empena
  b.box(0.38, 0.5, len + 0.06, WALL, [0.1, Y + 0.28, z + 0.03]);
  b.gable(len + 0.12, 0.42, 0.14, ROOF_DK, [0.1, Y + 0.53, z + 0.03], Math.PI / 2);
  b.box(0.15, 0.3, 0.02, WOOD_DK, [0.1, Y + 0.18, f + 0.065]);
  g.box(0.16, 0.08, 0.02, '#ffffff', [0.1, Y + 0.43, f + 0.065]);
}

/** Alojamento comprido de duas águas, com a cumeeira ao longo de `yaw`. */
function barrack(b: PartBuilder, g: PartBuilder, a: PartBuilder, x: number, z: number, len: number, yaw: number, roof = HUT_ROOF, dep = 0.5): void {
  const [bb, gg, aa] = [new PartBuilder(), new PartBuilder(), new PartBuilder()];
  const [wall, rise] = [0.34, 0.19];
  const top = Y + 0.03 + wall;
  bb.box(len + 0.05, 0.05, dep + 0.05, CONCRETE_DK, [0, Y + 0.015, 0]);
  bb.box(len, wall, dep, HUT_WALL, [0, Y + 0.03 + wall / 2, 0]);
  bb.gable(len, dep, rise, HUT_WALL, [0, top, 0]);
  const ang = Math.atan2(rise, dep / 2);
  const slope = Math.hypot(rise, dep / 2) + 0.07;
  const n = Math.max(2, Math.round(len / 0.36));
  const at = (i: number) => -len / 2 + ((i + 0.5) * len) / n;
  const door = at(n >> 1);
  for (const s of [-1, 1]) {
    bb.box(len + 0.12, 0.028, slope, roof, [0, top + rise / 2 + 0.006, s * (dep / 4 + 0.02)], [s * ang, 0, 0]);
    for (let i = 0; i < n; i++) {
      const wx = at(i);
      if (s > 0 && i === n >> 1) bb.box(0.13, 0.26, 0.014, WOOD_DK, [wx, Y + 0.16, dep / 2 + 0.006]);
      else gg.box(0.15, 0.11, 0.014, '#ffffff', [wx, Y + 0.24, s * (dep / 2 + 0.004)]);
    }
  }
  bb.box(len + 0.12, 0.025, 0.06, WOOD_DK, [0, top + rise + 0.018, 0]);
  // cor da nação: o toldo da porta
  aa.box(0.24, 0.02, 0.14, '#ffffff', [door, Y + 0.315, dep / 2 + 0.06], [0.3, 0, 0]);
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
  b.merge(bb.build(), m);
  g.merge(gg.build(), m);
  a.merge(aa.build(), m);
}

/** Bloco branco de teto chato, com o canto recortado (o da foto), que serve de comando. */
function office(b: PartBuilder, g: PartBuilder, a: PartBuilder, x: number, z: number, tower: boolean): void {
  const W = '#cdc6b6';
  b.box(0.98, 0.06, 0.98, CONCRETE_DK, [x, Y + 0.02, z]);
  b.box(0.9, 0.42, 0.5, W, [x, Y + 0.24, z - 0.2]);
  b.box(0.42, 0.42, 0.42, W, [x - 0.24, Y + 0.24, z + 0.24]);
  b.box(0.96, 0.035, 0.56, ROOF_DK, [x, Y + 0.465, z - 0.2]);
  b.box(0.48, 0.035, 0.46, ROOF_DK, [x - 0.24, Y + 0.465, z + 0.25]);
  a.box(0.965, 0.03, 0.02, '#ffffff', [x, Y + 0.425, z + 0.055]);
  a.box(0.485, 0.03, 0.02, '#ffffff', [x - 0.24, Y + 0.425, z + 0.46]);
  b.box(0.14, 0.3, 0.02, WOOD_DK, [x + 0.12, Y + 0.18, z + 0.056]);
  g.box(0.16, 0.14, 0.02, '#ffffff', [x + 0.3, Y + 0.28, z + 0.056]);
  g.box(0.26, 0.14, 0.02, '#ffffff', [x - 0.24, Y + 0.28, z + 0.455]);
  for (const dx of [-0.28, 0, 0.28]) g.box(0.16, 0.14, 0.02, '#ffffff', [x + dx, Y + 0.28, z - 0.455]);
  if (tower) {
    // torre de controle baixa, de caixilhos, com a varanda
    b.box(0.4, 0.5, 0.4, W, [x + 0.2, Y + 0.72, z - 0.22]);
    b.box(0.6, 0.03, 0.6, ROOF_DK, [x + 0.2, Y + 0.98, z - 0.22]);
    g.box(0.4, 0.2, 0.4, '#ffffff', [x + 0.2, Y + 1.095, z - 0.22]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.035, 0.22, 0.035, W, [x + 0.2 + sx * 0.19, Y + 1.1, z - 0.22 + sz * 0.19]);
    b.box(0.54, 0.035, 0.54, ROOF, [x + 0.2, Y + 1.22, z - 0.22]);
    a.box(0.55, 0.03, 0.55, '#ffffff', [x + 0.2, Y + 1.19, z - 0.22]);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) bar(b, [x + 0.2 + sx * 0.28, Y + 0.99, z - 0.22 + sz * 0.28], [x + 0.2 + sx * 0.28, Y + 1.1, z - 0.22 + sz * 0.28], 0.02, STEEL);
    b.cyl(0.008, 0.012, 0.5, STEEL, [x + 0.2, Y + 1.48, z - 0.22], undefined, 4);
  }
}

/** Galpão escuro de um avião só, à direita na foto. */
function darkShed(b: PartBuilder, x: number, z: number): void {
  b.box(0.96, 0.05, 1.05, CONCRETE_DK, [x, Y + 0.012, z]);
  b.side(
    [
      [-0.44, 0],
      [0.44, 0],
      [0.44, 0.44],
      [0, 0.66],
      [-0.44, 0.44],
    ],
    0.92,
    '#4c453b',
    [x, Y + 0.03, z],
  );
  for (const s of [-1, 1]) b.box(0.55, 0.03, 1.0, '#3f3a34', [x + s * 0.235, Y + 0.595, z], [0, 0, -s * 0.464]);
  b.box(0.66, 0.4, 0.014, DARK, [x, Y + 0.23, z + 0.464]);
  for (const s of [-1, 1]) b.box(0.2, 0.42, 0.024, '#5b5347', [x + s * 0.4, Y + 0.24, z + 0.478]);
}

export function epochAirbase39(level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const soil = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  ground(soil.body);
  twinHangar(b, a, g, d);
  office(b, g, a, 3.45, -1.62, level >= 5);
  darkShed(b, 4.32, -2.85);

  // alojamentos: a fila de trás, os dois da esquerda e o enviesado que liga as duas
  barrack(b, g, a, -1.95, -4.2, 1.75, 0);
  barrack(b, g, a, 0.1, -4.2, 1.5, 0, '#93866f');
  barrack(b, g, a, 0.6, -3.62, 0.62, Math.PI / 2, '#93866f', 0.46);
  barrack(b, g, a, 2.35, -4.2, 2.05, 0);
  barrack(b, g, a, -4.45, -2.0, 1.75, Math.PI / 2);
  barrack(b, g, a, -3.62, -1.95, 2.0, Math.PI / 2, '#93866f');
  barrack(b, g, a, -3.78, -3.86, 1.5, -0.56);

  // depósito de combustível: dois tanques deitados no berço, tambores e o caminhão
  for (const z of [-4.36, -4.02]) {
    b.cyl(0.13, 0.13, 0.72, '#7d7c6c', [4.15, Y + 0.2, z], [0, 0, Math.PI / 2], 10);
    for (const x of [3.95, 4.35]) b.box(0.06, 0.12, 0.26, CONCRETE_DK, [x, Y + 0.05, z]);
    a.cyl(0.134, 0.134, 0.07, '#ffffff', [4.15, Y + 0.2, z], [0, 0, Math.PI / 2], 10);
  }
  truck(b, g, a, 1.75, -3.52, 2, Y);
  for (const [x, z] of [
    [3.55, -3.55],
    [3.72, -3.5],
    [3.62, -3.37],
    [4.5, -0.6],
    [4.66, -0.68],
  ] as const)
    drum(b, x, z);
  drum(d, 4.45, -0.42, 0, true);
  for (const [x, z, s, t] of [
    [-0.9, -3.42, 0.22, 0.2],
    [-1.16, -3.46, 0.18, 0.6],
    [3.0, -0.62, 0.2, 0.3],
  ] as const)
    crate(b, x, z, s, Y, t);

  // escada de manutenção, extintor sobre rodas e calços junto às vagas
  for (const x of [-3.3, -1.1, 1.1, 3.3]) {
    for (const s of [-1, 1]) d.box(0.07, 0.05, 0.05, '#97795a', [x + s * 0.24, Y + 0.02, 1.42]);
    d.box(0.12, 0.12, 0.1, '#7a7f63', [x + 0.95, Y + 0.06, 0.05], [0, 0.4, 0]);
  }
  bar(d, [-2.3, Y, -0.12], [-2.1, Y + 0.42, -0.12], 0.02, '#97795a');
  bar(d, [-2.3, Y, 0.0], [-2.1, Y + 0.42, 0.0], 0.02, '#97795a');
  bar(d, [-1.96, Y, -0.06], [-2.1, Y + 0.42, -0.06], 0.02, '#97795a');

  // biruta e flâmula lisa da nação
  b.cyl(0.014, 0.022, 1.15, STEEL, [4.62, Y + 0.57, 2.3], undefined, 6);
  b.cyl(0.024, 0.052, 0.3, '#b98a5c', [4.46, Y + 1.09, 2.3], [0, 0, 1.75], 7);
  a.cyl(0.036, 0.043, 0.07, '#ffffff', [4.475, Y + 1.088, 2.3], [0, 0, 1.75], 7);
  b.cyl(0.014, 0.022, 1.5, '#cfc8b6', [2.72, Y + 0.75, -0.75], undefined, 6);
  a.side(
    [
      [0, 0],
      [0.46, 0.08],
      [0, 0.22],
    ],
    0.014,
    '#ffffff',
    [2.74, Y + 1.24, -0.75],
  );

  // melhorias: 3 caixa-d'água e mais tanques; 5 torre de controle no bloco branco e a antiaérea em sacos de areia
  if (level >= 3) {
    const [x, z] = [-2.62, -3.35];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(b, [x + sx * 0.2, Y, z + sz * 0.2], [x + sx * 0.13, Y + 1.05, z + sz * 0.13], 0.036, STEEL);
    b.cyl(0.24, 0.24, 0.34, '#8f8674', [x, Y + 1.22, z], undefined, 10);
    b.cyl(0.02, 0.27, 0.13, ROOF_DK, [x, Y + 1.455, z], undefined, 10);
    a.cyl(0.244, 0.244, 0.07, '#ffffff', [x, Y + 1.3, z], undefined, 10);
  }
  if (level >= 5) {
    const [x, z] = [-4.5, -0.45];
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 8; i++) {
        const an = ((i + (r % 2) / 2) / 8) * Math.PI * 2;
        b.box(0.12, 0.08, 0.21, r % 2 ? '#a3946f' : '#93855f', [x + Math.cos(an) * 0.3, Y + 0.04 + r * 0.075, z + Math.sin(an) * 0.3], [0, -an, 0]);
      }
    b.cyl(0.05, 0.09, 0.24, '#5c6247', [x, Y + 0.14, z], undefined, 7);
    b.box(0.2, 0.09, 0.09, '#5c6247', [x, Y + 0.3, z], [0, 0, 0.6]);
    bar(b, [x, Y + 0.3, z], [x + 0.36, Y + 0.6, z], 0.028, STEEL);
  }
  return { base: l.build(), detail: small.build(), ground: soil.build(), moving: null, height: 1.6, tone: 'epoch' };
}
