import * as THREE from 'three';
import { cap, quads, ringFace } from './epochPershing.ts';
import { layers, PartBuilder, type ModelLayers } from './kit.ts';
import { paint, type V3 } from './soldierPrims.ts';
import { trackLoop, type TrackLoop } from './trackLoop.ts';
import { ALONG_X, ALONG_Z, box, convex, crate, cyl, fine, finishGear, finishLayers, hatchCrew, lathe, mirrored, prism, VOID, type PilotVehicle } from './vehicleKit.ts';

/**
 * Antiaérea móvel da Segunda Grande Guerra: Flakpanzer IV Wirbelwind (25/12, `docs/VEICULOS_EPOCA.md`), pelas duas fotos
 * do responsável pelo projeto. O mesmo carro para todos os países; só a cor da nação muda. Nenhum símbolo nem letreiro.
 *
 * O que faz o Wirbelwind ser reconhecido de longe, em ordem:
 * - a torre aberta de nove lados, bojuda no meio, que abre para cima e depois fecha;
 * - os quatro canos finos, dois de cada lado, saindo por duas fendas altas e apontados para o céu;
 * - o chassi do Panzer IV: oito rodas pequenas aos pares, quatro roletes, a motriz raiada na frente e a tensora atrás,
 *   mais baixa, com a esteira toda à vista sob o para-lama reto.
 *
 * Referencial: frente = +x, cima = +y, direita = +z. Mesma escala do Pershing (1 m ≈ 0,40).
 */

// ------------------------------------------------------------------ cores

/** Cinza-azulado liso, e o mesmo tom em peça de outra fornada. */
const GREY = paint('#788f9e', 'armor');
const GREY_DK = paint('#647a89', 'armor');
const GREY_LT = paint('#879dac', 'armor');
/** Face de dentro da torre e do casco: na sombra, sem ser preta. */
const INNER = paint('#4f5d65', 'armor');
const TREAD = paint('#54504b', 'tread');
const TREAD_DK = paint('#403c38', 'tread');
const TYRE = paint('#33342f', 'rubber');
const DARK = paint('#34383a', 'gunmetal');
const BARREL = paint('#474d50', 'gunmetal');

// ------------------------------------------------------------------ medidas

/** Centro da esteira (|z|) e largura da placa. */
const TZ = 0.5;
const TW = 0.18;
const WHEEL_R = 0.1;
const WHEEL_Y = 0.042 + WHEEL_R;
/** Quatro pares por lado: as duas rodas de um par ficam um pouco mais juntas. */
const WHEEL_XS = [0.63, 0.21, -0.21, -0.63].flatMap((x) => [x + 0.1035, x - 0.1035]);
const SPROCKET = { x: 1.0, y: 0.315, r: 0.148 };
const IDLER = { x: -1.0, y: 0.235, r: 0.148 };
const ROLLER_R = 0.047;
const ROLLERS: [number, number][] = [
  [0.62, 0.402],
  [0.21, 0.396],
  [-0.2, 0.388],
  [-0.61, 0.374],
];

/** A volta da esteira: motriz na frente, tensora atrás (mais baixa), os roletes e as rodas das pontas. */
export const WIRBELWIND_LOOP: TrackLoop = trackLoop(
  [
    [SPROCKET.x, SPROCKET.y, SPROCKET.r],
    [IDLER.x, IDLER.y, IDLER.r],
    [WHEEL_XS[0]!, WHEEL_Y, WHEEL_R + 0.006],
    [WHEEL_XS[7]!, WHEEL_Y, WHEEL_R + 0.006],
    ...ROLLERS.map(([x, y]): [number, number, number] => [x, y, ROLLER_R + 0.004]),
  ],
  0.106,
);

const FENDER = 0.515;
const DECK = 0.685;
const OUT = TZ + TW / 2 + 0.012;
/** Meia largura do casco entre as esteiras e da superestrutura. */
const HALF = 0.385;
const BOXW = 0.475;
const TURRET_PIVOT: V3 = [-0.06, DECK, 0];
/** Munhão dos quatro canhões, dentro da torre. */
const TRUNNION: V3 = [0.04, 0.17, 0];
const BARREL_LEN = 0.74;
const PAIR_Z = 0.112;
const PAIR_Y = 0.046;

// ------------------------------------------------------------------ rodagem

/** Placa estreita da esteira, com a travessa saliente e o dente de guia (face de fora em −y). */
function plate(pitch: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const h = pitch / 2 + 0.001;
  const w = TW / 2;
  const [lo, hi] = [-0.01, 0.008];
  b.add(
    quads([
      [
        [-h, lo, -w],
        [h, lo, -w],
        [h, lo, w],
        [-h, lo, w],
      ],
      [
        [-h, hi, w],
        [h, hi, w],
        [h, hi, -w],
        [-h, hi, -w],
      ],
      [
        [-h, lo, w],
        [h, lo, w],
        [h, hi, w],
        [-h, hi, w],
      ],
      [
        [h, lo, -w],
        [-h, lo, -w],
        [-h, hi, -w],
        [h, hi, -w],
      ],
    ]),
    TREAD,
  );
  // travessa: a barra baixa que marca cada elo de lado
  const [r0, r1, top] = [0.03, 0.016, -0.032];
  const z = w + 0.004;
  b.add(
    quads([
      [
        [-r1, top, -z],
        [r1, top, -z],
        [r1, top, z],
        [-r1, top, z],
      ],
      [
        [-r0, lo, -z],
        [-r1, top, -z],
        [-r1, top, z],
        [-r0, lo, z],
      ],
      [
        [r1, top, -z],
        [r0, lo, -z],
        [r0, lo, z],
        [r1, top, z],
      ],
      [
        [-r1, top, z],
        [r1, top, z],
        [r0, lo, z],
        [-r0, lo, z],
      ],
      [
        [r1, top, -z],
        [-r1, top, -z],
        [-r0, lo, -z],
        [r0, lo, -z],
      ],
    ]),
    TREAD_DK,
  );
  b.add(new THREE.ConeGeometry(0.02, 0.036, 3, 1, true), TREAD_DK, { pos: [0, 0.024, 0] });
  return finishGear(b.build());
}

/** Roda pequena com aro de borracha, disco recuado e cubo saliente. `side` = lado de fora. */
function roadWheel(side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const n = fine() ? 14 : 10;
  const r = WHEEL_R;
  const f = 0.066;
  b.add(new THREE.CylinderGeometry(r, r, f * 2, n, 1, true), TYRE, { rot: ALONG_Z });
  b.add(ringFace(r, f, r * 0.78, f + 0.002, side, n), TYRE);
  b.add(ringFace(r * 0.78, f + 0.002, r * 0.36, f - 0.018, side, n), GREY);
  b.add(ringFace(r * 0.4, f - 0.016, r * 0.26, f + 0.02, side, 6), GREY_DK);
  cap(b, r * 0.26, 6, GREY_LT, f + 0.02, side);
  const holes = fine() ? 6 : 3;
  for (let k = 0; k < holes; k++) {
    const a = (k / holes) * Math.PI * 2;
    cap(b, 0.013, 3, VOID, f - 0.003, side, Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58);
  }
  return finishGear(b.build());
}

/** Roda vazada das pontas: aro, raios e cubo; a motriz tem os dentes. */
function spoked(side: number, r: number, spokes: number, teeth: number, hub: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const n = fine() ? 18 : 14;
  const f = 0.05;
  b.add(new THREE.CylinderGeometry(r, r, f * 2, n, 1, true), GREY_DK, { rot: ALONG_Z });
  // o lado de dentro do aro, que se vê entre os raios
  b.add(
    quads(
      Array.from({ length: n }, (_, k): [V3, V3, V3, V3] => {
        const at = (i: number, z: number): V3 => [Math.cos((i / n) * Math.PI * 2) * r * 0.84, Math.sin((i / n) * Math.PI * 2) * r * 0.84, z];
        return [at(k, f), at(k + 1, f), at(k + 1, -f), at(k, -f)];
      }),
    ),
    INNER,
  );
  b.add(ringFace(r, f, r * 0.84, f, side, n), GREY);
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2;
    const m = (hub + r * 0.86) / 2;
    box(b, r * 0.86 - hub + 0.02, 0.018, 0.028, GREY, [Math.cos(a) * m, Math.sin(a) * m, side * (f - 0.02)], [0, 0, a]);
  }
  b.add(ringFace(hub, f - 0.01, hub * 0.72, f + 0.018, side, 6), GREY);
  cap(b, hub * 0.72, 6, GREY_LT, f + 0.018, side);
  for (let k = 0; k < teeth; k++) {
    const a = ((k + 0.5) / teeth) * Math.PI * 2;
    box(b, 0.034, 0.026, 0.024, TREAD_DK, [Math.cos(a) * (r + 0.01), Math.sin(a) * (r + 0.01), side * (f - 0.012)], [0, 0, a]);
  }
  return finishGear(b.build());
}

function rollerWheel(side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const n = fine() ? 10 : 8;
  b.add(new THREE.CylinderGeometry(ROLLER_R, ROLLER_R, 0.11, n, 1, true), TYRE, { rot: ALONG_Z });
  cap(b, ROLLER_R, n, GREY_LT, 0.055, side);
  return finishGear(b.build());
}

// ------------------------------------------------------------------ casco

function buildHull(): ModelLayers {
  const hull = layers();
  const b = hull.body;
  // casco de baixo: o fundo chato, o nariz de chapa reta e a rampa quase deitada até a superestrutura
  convex(
    b,
    mirrored([
      [0.86, 0.19, HALF],
      [1.03, 0.29, HALF],
      [1.055, 0.425, HALF],
      [0.72, 0.56, HALF],
      [-1.04, 0.54, HALF],
      [-1.09, 0.42, HALF],
      [-1.02, 0.22, HALF],
      [-0.9, 0.19, HALF],
    ]),
    GREY,
  );
  // superestrutura: caixa reta que avança sobre as esteiras, com a frente em pé
  convex(
    b,
    mirrored([
      [0.735, FENDER, BOXW],
      [0.715, DECK, BOXW - 0.012],
      [-0.4, FENDER, BOXW],
      [-0.4, DECK, BOXW - 0.012],
    ]),
    GREY,
  );
  // casa do motor: mais estreita embaixo, com a aba das entradas de ar aberta para fora em cima
  convex(
    b,
    mirrored([
      [-0.38, FENDER, 0.36],
      [-0.38, DECK - 0.012, 0.42],
      [-1.0, FENDER, 0.36],
      [-0.98, DECK - 0.03, 0.42],
    ]),
    GREY_DK,
  );
  for (const s of [-1, 1]) {
    convex(
      b,
      [
        [-0.4, DECK - 0.012, s * 0.4],
        [-0.4, DECK - 0.012, s * 0.475],
        [-0.4, DECK - 0.085, s * 0.468],
        [-0.98, DECK - 0.03, s * 0.4],
        [-1.0, DECK - 0.03, s * 0.475],
        [-1.0, DECK - 0.095, s * 0.468],
        [-0.4, 0.545, s * 0.37],
        [-0.98, 0.545, s * 0.37],
      ],
      GREY,
    );
    // para-lama corrido, com a ponta da frente caindo e a de trás dobrada para cima
    prism(
      b,
      [
        [1.0, FENDER],
        [-1.12, FENDER],
        [-1.12, FENDER - 0.014],
        [1.0, FENDER - 0.014],
      ],
      s * (HALF - 0.01),
      s * OUT,
      GREY_LT,
    );
    prism(
      b,
      [
        [1.0, FENDER],
        [1.0, FENDER - 0.014],
        [1.17, 0.472],
        [1.176, 0.484],
      ],
      s * (HALF + 0.015),
      s * OUT,
      GREY_LT,
    );
    // escora do para-lama atrás e caixa redutora da motriz, saindo do nariz
    box(b, 0.014, 0.15, 0.02, GREY_DK, [-1.045, 0.585, s * 0.5], [0, 0, 0.42]);
    cyl(b, 0.085, 0.105, 0.07, GREY_DK, [SPROCKET.x, SPROCKET.y, s * (HALF + 0.02)], [s * (Math.PI / 2), 0, 0], 9);
    // engates de reboque nas quinas do nariz
    for (const d of [-0.024, 0.024]) box(b, 0.075, 0.055, 0.014, GREY_DK, [1.075, 0.36, s * 0.3 + d]);
    cyl(b, 0.012, 0.012, 0.075, DARK, [1.09, 0.36, s * 0.3], ALONG_Z, 5);
    // suporte de cada par de rodas: a cunha presa ao casco e o batente
    for (const x of [0.63, 0.21, -0.21, -0.63]) {
      convex(
        b,
        [0.0, 0.05].flatMap((d): V3[] => [
          [x - 0.1, 0.235, s * (HALF + d)],
          [x + 0.1, 0.235, s * (HALF + d)],
          [x - 0.045, 0.315, s * (HALF + d * 0.7)],
          [x + 0.045, 0.315, s * (HALF + d * 0.7)],
        ]),
        GREY_DK,
      );
    }
    // tomada de ar redonda na lateral da caixa
    crate(b, 0.085, 0.09, 0.05, 0.014, GREY_DK, [0.29, 0.625, s * (BOXW + 0.012)]);
    // ferramentas e caixa sobre o para-lama
    crate(b, 0.2, 0.05, 0.08, 0.01, GREY_DK, [s > 0 ? 0.5 : -0.02, FENDER + 0.025, s * (OUT - 0.055)]);
    // escotilhas do motorista e do operador de rádio
    crate(b, 0.17, 0.022, 0.21, 0.01, GREY_DK, [0.55, DECK + 0.004, s * 0.27]);
    // grades do motor, em dois blocos
    box(b, 0.34, 0.006, 0.24, VOID, [-0.79, DECK - 0.019, s * 0.23], [0, 0, 0.028]);
    const slats = fine() ? 6 : 4;
    for (let k = 0; k < slats; k++) box(b, 0.034, 0.014, 0.25, GREY, [-0.79 + ((k + 0.5) / slats - 0.5) * 0.35, DECK - 0.013 + ((k + 0.5) / slats - 0.5) * 0.01, s * 0.23]);
  }
  // visor do motorista (esquerda) e a metralhadora na calota (direita), na chapa da frente
  crate(b, 0.045, 0.07, 0.17, 0.012, GREY_DK, [0.735, 0.612, -0.24]);
  hull.glass.box(0.006, 0.022, 0.11, '#ffffff', [0.76, 0.605, -0.24]);
  cyl(b, 0.05, 0.066, 0.035, GREY_DK, [0.735, 0.605, 0.25], [0, 0, -Math.PI / 2], 10);
  b.add(new THREE.SphereGeometry(0.036, 7, 4), DARK, { pos: [0.752, 0.605, 0.25] });
  cyl(b, 0.01, 0.012, 0.13, DARK, [0.83, 0.611, 0.25], [0, 0, -Math.PI / 2 + 0.05], 5);
  // tampas da transmissão na rampa e o farol
  for (const z of [-0.2, 0.2]) crate(b, 0.14, 0.02, 0.18, 0.008, GREY_DK, [0.9, 0.495, z]);
  cyl(b, 0.032, 0.026, 0.05, GREY_DK, [1.03, 0.53, -0.5], ALONG_X, 8);
  const lens = new THREE.CircleGeometry(0.025, 8);
  lens.rotateY(Math.PI / 2);
  hull.glass.add(lens, '#ffffff', { pos: [1.056, 0.53, -0.5] });
  // traseira: o silencioso atravessado e a chapa
  cyl(b, 0.075, 0.075, 0.5, INNER, [-1.13, 0.4, 0.06], ALONG_Z, 9);
  for (const z of [-0.12, 0.24]) box(b, 0.1, 0.03, 0.025, GREY_DK, [-1.12, 0.48, z]);
  // cor da nação: faixa larga no convés do motor (lê de cima) e um painel liso em cada lateral da caixa
  hull.accent.box(0.1, 0.012, 0.8, '#ffffff', [-0.53, DECK - 0.004, 0]);
  for (const s of [-1, 1]) hull.accent.box(0.4, 0.075, 0.006, '#ffffff', [-0.08, 0.61, s * (BOXW - 0.002)], [s * -0.07, 0, 0]);
  return finishLayers(hull.build());
}

// ------------------------------------------------------------------ torre

/** Quinas da torre no meio da altura, da frente para trás (z ≥ 0): frente chata, três faces por lado e duas atrás. */
const NINE: [number, number][] = [
  [0.49, 0.2],
  [0.25, 0.44],
  [-0.1, 0.49],
  [-0.44, 0.345],
  [-0.55, 0],
];
const WALL = 0.022;
/** Alturas (local à torre): base, bojo e boca, e quanto o contorno encolhe em cada uma. */
const RIM: [y: number, k: number][] = [
  [0.022, 0.84],
  [0.225, 1],
  [0.425, 0.79],
];

/** Quina `i` (0..8, dando a volta) no anel `h`; `inn` = recuo da face de dentro. */
function corner(i: number, h: number, inn = 0): V3 {
  const [x, z] = i < 5 ? NINE[i]! : NINE[8 - i]!;
  const [y, k] = RIM[h]!;
  const l = Math.hypot(x, z);
  const f = k * (1 - inn / l);
  return [x * f - (h === 2 ? 0.02 : 0), y, (i < 5 ? z : -z) * f];
}

const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function buildTurret(): ModelLayers {
  const t = layers();
  const b = t.body;
  // anel da base e o piso
  cyl(b, 0.4, 0.42, 0.024, GREY_DK, [-0.03, 0.01, 0], undefined, 18);
  cyl(b, 0.36, 0.36, 0.006, INNER, [-0.03, 0.026, 0], undefined, 14);
  // chapa: a face de fora clara e a de dentro na sombra, com a espessura na boca
  const wall = (o: [V3, V3, V3, V3], i: [V3, V3, V3, V3], tone: string, rim: boolean) => {
    b.add(quads([o]), tone);
    b.add(quads([[i[1], i[0], i[3], i[2]]]), INNER);
    if (rim) b.add(quads([[o[3], o[2], i[2], i[3]]]), GREY_LT);
  };
  for (let h = 0; h < 2; h++) {
    // quina i → i+1 anda da direita (z>0) para trás e volta pela esquerda; de fora, o quadrilátero vai no sentido contrário
    for (let i = 0; i < 8; i++) {
      const j = i + 1;
      const q = (inn: number): [V3, V3, V3, V3] => [corner(j, h, inn), corner(i, h, inn), corner(i, h + 1, inn), corner(j, h + 1, inn)];
      wall(q(0), q(WALL), h === 0 ? (i % 2 ? GREY_DK : GREY) : i % 2 ? GREY : GREY_LT, h === 1);
    }
    // frente: três tiras com as duas fendas entre elas (embaixo a fenda não chega à base)
    const [l0, r0, r1, l1] = [corner(8, h), corner(0, h), corner(0, h + 1), corner(8, h + 1)];
    const [m0, n0, n1, m1] = [corner(8, h, WALL), corner(0, h, WALL), corner(0, h + 1, WALL), corner(8, h + 1, WALL)];
    const strip = (z0: number, z1: number, v0 = 0, v1 = 1) => {
      const at = (lo0: V3, lo1: V3, hi0: V3, hi1: V3, z: number, v: number): V3 => {
        const a = mix(lo0, hi0, v);
        const c = mix(lo1, hi1, v);
        return [a[0], a[1], Math.abs(z) > 0.5 ? (z < 0 ? a[2] : c[2]) : z];
      };
      const face = (p0: V3, p1: V3, q0: V3, q1: V3): [V3, V3, V3, V3] => [
        at(p0, p1, q0, q1, z1, v0),
        at(p0, p1, q0, q1, z0, v0),
        at(p0, p1, q0, q1, z0, v1),
        at(p0, p1, q0, q1, z1, v1),
      ];
      wall(face(l0, r0, l1, r1), face(m0, n0, m1, n1), GREY, h === 1);
    };
    const [a, c] = [PAIR_Z - 0.03, PAIR_Z + 0.03];
    strip(-1, -c);
    strip(-a, a);
    strip(c, 1);
    if (h === 0) for (const s of [-1, 1]) strip(s > 0 ? a : -c, s > 0 ? c : -a, 0, 0.22);
  }
  // reparo dos canhões: o pedestal, o berço entre os pares e as rodas de pontaria
  cyl(b, 0.09, 0.15, 0.1, DARK, [TRUNNION[0], 0.07, 0], undefined, 8);
  crate(b, 0.2, 0.13, 0.11, 0.014, GREY_DK, [TRUNNION[0], TRUNNION[1], 0]);
  for (const s of [-1, 1]) cyl(b, 0.05, 0.05, 0.02, GREY, [TRUNNION[0] - 0.02, TRUNNION[1], s * (PAIR_Z - 0.045)], ALONG_Z, 8);
  // assento do artilheiro e os cofres de carregadores encostados nas paredes
  box(b, 0.13, 0.02, 0.13, DARK, [-0.22, 0.1, 0]);
  for (const s of [-1, 1]) crate(b, 0.18, 0.12, 0.07, 0.01, GREY_DK, [-0.26, 0.1, s * 0.225], s * 0.32);
  // guarnição: o artilheiro atrás dos canhões e um municiador de cada lado
  hatchCrew(b, -0.21, 0.12, 0);
  hatchCrew(b, -0.03, 0.08, 0.255, 0.5);
  hatchCrew(b, -0.03, 0.08, -0.255, -0.5);
  // cor da nação: as faces do meio de cada lado, na chapa de cima (inclinada: lê de lado e de cima)
  for (const i of [1, 6]) {
    const f = (u: number, v: number): V3 => {
      const p = mix(mix(corner(i + 1, 1), corner(i, 1), u), mix(corner(i + 1, 2), corner(i, 2), u), v);
      const k = 1 + 0.004 / Math.hypot(p[0], p[2]);
      return [p[0] * k, p[1] + 0.002, p[2] * k];
    };
    t.accent.add(quads([[f(0.1, 0.2), f(0.9, 0.2), f(0.9, 0.8), f(0.1, 0.8)]]), '#ffffff');
  }
  return finishLayers(t.build());
}

// ------------------------------------------------------------------ canhões

/** Um dos quatro canhões de 20 mm: caixa da arma, carregador curvo de lado, cano fino e o quebra-chamas em funil. */
function buildGun(side: number, up: number): ModelLayers {
  const l = layers();
  const g = l.body;
  const [y, z] = [up * PAIR_Y, side * PAIR_Z];
  box(g, 0.25, 0.042, 0.042, DARK, [-0.03, y, z]);
  crate(g, 0.06, 0.05, 0.075, 0.01, DARK, [-0.02, y + 0.004, z + side * 0.05], side * 0.2);
  lathe(
    g,
    [
      [0.09, 0.022],
      [0.24, 0.02],
      [0.25, 0.0145],
      [BARREL_LEN - 0.07, 0.0125],
      [BARREL_LEN - 0.062, 0.017],
      [BARREL_LEN, 0.024],
      [BARREL_LEN - 0.004, 0],
    ],
    BARREL,
    [0, y, z],
    6,
  );
  return finishLayers(l.build());
}

// ------------------------------------------------------------------ montagem

export function wirbelwind(): PilotVehicle {
  const loop = WIRBELWIND_LOOP;
  const wheels = [1, -1].flatMap((s) => {
    const z = s * TZ;
    return [
      { geo: roadWheel(s), at: WHEEL_XS.map((x): V3 => [x, WHEEL_Y, z]), r: WHEEL_R, kind: 'road' as const },
      { geo: rollerWheel(s), at: ROLLERS.map(([x, y]): V3 => [x, y, z]), r: ROLLER_R, kind: 'drive' as const },
      { geo: spoked(s, SPROCKET.r - 0.022, 6, fine() ? 13 : 9, 0.056), at: [[SPROCKET.x, SPROCKET.y, z] as V3], r: SPROCKET.r, kind: 'drive' as const },
      { geo: spoked(s, IDLER.r - 0.01, 7, 0, 0.04), at: [[IDLER.x, IDLER.y, z] as V3], r: IDLER.r, kind: 'drive' as const },
    ];
  });
  // ordem do disparo: em cruz, para os quatro canos baterem alternados dos dois lados
  const guns = (
    [
      [-1, 1],
      [1, -1],
      [1, 1],
      [-1, -1],
    ] as const
  ).map(([s, u]) => ({ layers: buildGun(s, u), pivot: [...TRUNNION] as V3, elev: 0.5, level: 0.02, muzzle: [BARREL_LEN + 0.01, u * PAIR_Y, s * PAIR_Z] as V3, recoil: 0.045 }));
  return {
    hull: buildHull(),
    turret: buildTurret(),
    turretPivot: [...TURRET_PIVOT],
    muzzle: [TRUNNION[0] + BARREL_LEN, TRUNNION[1], 0],
    guns,
    turretSlew: 2.8,
    shot: 'quad',
    exhaust: [-1.2, 0.42, 0.06],
    gear: {
      motion: {
        treads: { links: [], loop: { path: loop, plate: plate(loop.pitch), z: TZ }, pitch: loop.pitch, gauge: TZ, width: TW, length: 2.3 },
        wheels,
      },
    },
  };
}
