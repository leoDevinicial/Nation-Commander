import * as THREE from 'three';
import { finish1917, IRON, IRON_DK, rivets, tyreAndRim } from './epochVehicleKit.ts';
import { layers, PartBuilder, type ModelLayers } from './kit.ts';
import { paint, type V3 } from './soldierPrims.ts';
import type { TowedTruck } from './towedGuns.ts';
import { ALONG_X, ALONG_Z, bore, box, convex, crate, cyl, finishGear, lathe, mirrored, prism, VOID, type DriverSeat, type PilotVehicle } from './vehicleKit.ts';

/**
 * Antiaérea móvel da Primeira Grande Guerra: canhão Krupp de 77 mm sobre caminhão Daimler (23/12, `docs/VEICULOS_EPOCA.md`),
 * pela imagem de referência do responsável pelo projeto. O mesmo caminhão para todos os países; nunca há insígnia.
 *
 * O que se reconhece de longe: o cano comprido apontado para o céu sobre a coluna, no meio de uma plataforma baixa e comprida;
 * na frente, o capô com o radiador de latão e a cabine aberta; atrás, os baús de munição.
 *
 * Referencial: frente = +x, cima = +y, direita = +z. ~2,6 de comprimento (escala dos soldados).
 */

/** Cinza-esverdeado de fábrica, liso como na referência (sem manchas). */
const GREY = paint('#7c8272', 'armor');
const GREY_DK = paint('#646a5c', 'armor');
const BRASS = paint('#c79f4d', 'metal');
const SHELL = paint('#d1a648', 'metal');
const LEATHER = paint('#4a3d35', 'fabric');
const PLANK = paint('#85755e', 'fabric');
const PLANK_DK = paint('#786a55', 'fabric');
/** Lona do caminhão de carga. */
const TARP = paint('#8b8160', 'fabric');
const TARP_DK = paint('#6f674c', 'fabric');
const GUNMETAL = paint('#50554d', 'gunmetal');

const WHEEL = { r: 0.265, w: 0.095, z: 0.45, front: 1.0, rear: -0.72 };
/** Alto da plataforma e da cabine; meia largura da plataforma. */
const BED = 0.615;
const HALF = 0.43;
const PIVOT: V3 = [-0.14, BED + 0.2, 0];
const GUN_PIVOT: V3 = [0.0, 0.46, 0];
const GUN_LEN = 0.88;

// ------------------------------------------------------------------ rodas

/** Roda de caminhão: pneu estreito e doze raios grossos de madeira pintada. */
function wheel(side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const { r, w } = WHEEL;
  tyreAndRim(b, r, w, GREY_DK);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const g = new THREE.CylinderGeometry(0.0125, 0.017, r - 0.1, 4, 1, true);
    g.translate(0, r / 2 - 0.012, 0);
    g.rotateZ(a);
    b.add(g, GREY);
  }
  cyl(b, 0.058, 0.058, 0.075, GREY_DK, [0, 0, side * 0.012], ALONG_Z, 10);
  b.add(new THREE.CylinderGeometry(0.026, 0.036, 0.04, 8), BRASS, { pos: [0, 0, side * 0.068], rot: [(side * Math.PI) / 2, 0, 0] });
  return finishGear(b.build());
}

const roadWheels = () => [1, -1].map((s) => ({ geo: wheel(s), at: [WHEEL.front, WHEEL.rear].map((x): V3 => [x, WHEEL.r, s * WHEEL.z]), r: WHEEL.r, kind: 'tire' as const }));

// ------------------------------------------------------------------ caminhão

function chassis(b: PartBuilder): void {
  const { r, z, front, rear } = WHEEL;
  for (const s of [-1, 1]) {
    box(b, 2.36, 0.07, 0.045, GREY_DK, [-0.04, 0.5, s * 0.2]);
    for (const x of [front, rear]) {
      // feixe de molas e o apoio no chassi
      for (let k = 0; k < 2; k++) {
        const L = 0.46 - k * 0.16;
        const y = 0.36 - k * 0.016;
        prism(
          b,
          [
            [x - L / 2, y + 0.04],
            [x, y],
            [x + L / 2, y + 0.04],
            [x, y + 0.016],
          ],
          s * 0.23,
          s * 0.275,
          k ? IRON_DK : IRON,
        );
      }
      for (const d of [-0.22, 0.22]) box(b, 0.03, 0.1, 0.035, IRON_DK, [x + d, 0.435, s * 0.235]);
    }
  }
  for (const x of [front, rear]) cyl(b, 0.027, 0.027, z * 2 - 0.05, IRON_DK, [x, r, 0], ALONG_Z, 6);
  cyl(b, 0.085, 0.085, 0.11, IRON_DK, [rear, r, 0], ALONG_X, 8);
  cyl(b, 0.02, 0.02, 1.2, IRON_DK, [0.1, 0.33, 0], ALONG_X, 5);
  // manivela de partida na frente
  cyl(b, 0.012, 0.012, 0.12, IRON, [1.22, 0.44, 0], ALONG_X, 5);
  box(b, 0.014, 0.09, 0.014, IRON, [1.27, 0.41, 0]);
}

function fender(b: PartBuilder, s: number): void {
  const R = 0.335;
  const steps = 6;
  const at = (k: number): [number, number] => {
    const a = 1.15 + (k / steps) * 1.95;
    const rr = R + Math.max(0, k - 3) * 0.018;
    return [WHEEL.front + Math.cos(a) * rr, WHEEL.r + 0.02 + Math.sin(a) * rr];
  };
  for (let k = 0; k < steps; k++) {
    const [x0, y0] = at(k);
    const [x1, y1] = at(k + 1);
    convex(
      b,
      [0.35, 0.54].flatMap((z) =>
        [0, 0.014].flatMap((t): V3[] => [
          [x0, y0 - t, s * z],
          [x1, y1 - t, s * z],
        ]),
      ),
      GREY,
    );
  }
  box(b, 0.03, 0.03, 0.18, GREY_DK, [WHEEL.front, 0.585, s * 0.28]);
}

/** Farol de latão num pé. */
function lamp(b: PartBuilder, glass: PartBuilder, x: number, y: number, z: number, k: number, foot: number): void {
  lathe(
    b,
    [
      [-0.06 * k, 0],
      [-0.055 * k, 0.045 * k],
      [0.02 * k, 0.062 * k],
      [0.035 * k, 0.072 * k],
      [0.05 * k, 0.072 * k],
      [0.05 * k, 0.056 * k],
    ],
    BRASS,
    [x, y, z],
    9,
  );
  glass.add(new THREE.CylinderGeometry(0.058 * k, 0.058 * k, 0.006, 9), '#ffffff', { pos: [x + 0.044 * k, y, z], rot: ALONG_X });
  if (foot > 0) box(b, 0.022, foot, 0.022, GREY_DK, [x - 0.005, y - 0.06 * k - foot / 2, z]);
}

/** Motorista do lado direito, como nos caminhões da época: banco de couro, volante deitado e a alavanca de marcha por fora. */
const DRIVER: DriverSeat = { hip: [0.27, BED + 0.275, 0.15], scale: 0.72, lean: 0.06, control: { kind: 'wheel', at: [0.41, 0.985, 0.15], r: 0.092, tilt: 0.65 }, gear: { at: [0.47, BED + 0.03, 0.275], r: 0.24 } };

/** Ponta do cano de escape, embaixo do chassi. */
const EXHAUST: V3 = [0.03, 0.36, -0.3];

/** Frente comum aos caminhões Daimler: chassi, capô, cabine aberta e a plataforma de tábuas. */
function frontAndBed(hull: ReturnType<typeof layers>): void {
  const b = hull.body;
  chassis(b);
  for (const s of [-1, 1]) {
    fender(b, s);
    lamp(b, hull.glass, 1.2, 0.685, s * 0.285, 1, 0.12);
    lamp(b, hull.glass, 0.66, 0.9, s * 0.36, 0.8, 0);
  }
  // capô com o topo em três faces, venezianas e a dobradiça do meio
  convex(
    b,
    mirrored([
      [1.12, 0.53, 0.19],
      [1.12, 0.81, 0.19],
      [1.12, 0.875, 0.125],
      [0.62, 0.53, 0.23],
      [0.62, 0.84, 0.23],
      [0.62, 0.91, 0.15],
    ]),
    GREY,
  );
  box(b, 0.5, 0.012, 0.018, GREY_DK, [0.87, 0.897, 0], [0, 0, -0.07]);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 8; k++) box(b, 0.016, 0.17, 0.014, k % 2 ? GREY_DK : GREY, [1.04 - k * 0.048, 0.68, s * (0.199 + k * 0.0038)], [0, 0, -0.06]);
    box(b, 0.46, 0.012, 0.012, GREY_DK, [0.87, 0.8, s * 0.212], [0, s * 0.08, 0]);
  }
  // radiador: moldura de latão com as quinas de cima cortadas, a colmeia escura e a tampa
  convex(
    b,
    mirrored([
      [1.185, 0.51, 0.215],
      [1.185, 0.84, 0.215],
      [1.185, 0.905, 0.14],
      [1.115, 0.51, 0.215],
      [1.115, 0.84, 0.215],
      [1.115, 0.905, 0.14],
    ]),
    BRASS,
  );
  box(b, 0.008, 0.29, 0.33, VOID, [1.187, 0.68, 0]);
  for (let k = 0; k < 9; k++) box(b, 0.008, 0.29, 0.01, IRON, [1.193, 0.68, (k - 4) * 0.037]);
  cyl(b, 0.03, 0.036, 0.022, BRASS, [1.15, 0.914, 0], undefined, 8);
  cyl(b, 0.017, 0.022, 0.024, BRASS, [1.15, 0.935, 0], undefined, 6);
  // painel corta-fogo e a lanterna de latão no alto
  convex(
    b,
    mirrored([
      [0.63, 0.53, 0.3],
      [0.63, 0.86, 0.3],
      [0.63, 0.955, 0.2],
      [0.56, 0.53, 0.3],
      [0.56, 0.86, 0.3],
      [0.56, 0.955, 0.2],
    ]),
    GREY,
  );
  cyl(b, 0.03, 0.03, 0.035, BRASS, [0.595, 0.965, 0], undefined, 8);
  cyl(b, 0.043, 0.043, 0.045, BRASS, [0.595, 1.0, 0], undefined, 8);
  cyl(b, 0.014, 0.03, 0.03, BRASS, [0.595, 1.037, 0], undefined, 8);
  cyl(b, 0.011, 0.011, 0.09, BRASS, [0.595, 1.09, 0], undefined, 5);
  // cabine aberta: caixa do banco, assento e encosto de couro
  box(b, 0.42, 0.03, HALF * 2 - 0.02, PLANK, [0.36, BED - 0.015, 0]);
  // (26/12) o banco ficou mais curto: sobra o vão para as pernas do motorista até o painel
  crate(b, 0.2, 0.17, 0.66, 0.012, GREY, [0.28, BED + 0.085, 0]);
  crate(b, 0.22, 0.05, 0.62, 0.016, LEATHER, [0.285, BED + 0.195, 0]);
  box(b, 0.05, 0.2, 0.64, LEATHER, [0.17, BED + 0.29, 0], [0, 0, 0.16]);
  for (let k = 0; k < 5; k++) box(b, 0.012, 0.17, 0.008, VOID, [0.199, BED + 0.29, (k - 2) * 0.115], [0, 0, 0.16]);
  box(b, 0.02, 0.24, 0.68, GREY_DK, [0.14, BED + 0.28, 0], [0, 0, 0.16]);
  for (const s of [-1, 1]) {
    prism(
      b,
      [
        [0.33, BED + 0.17],
        [0.3, BED + 0.24],
        [0.16, BED + 0.4],
        [0.12, BED + 0.4],
        [0.16, BED + 0.17],
      ],
      s * 0.325,
      s * 0.345,
      GREY,
    );
    // estante de munição ao lado do banco: caixa aberta com os cartuchos deitados
    box(b, 0.23, 0.215, 0.014, VOID, [0.3, BED + 0.095, s * 0.334]);
    for (const [y, h] of [
      [0.0, 0.012],
      [0.098, 0.012],
      [0.2, 0.016],
    ] as const)
      box(b, 0.25, h, 0.07, GREY, [0.3, BED + y, s * 0.355]);
    for (const x of [0.18, 0.42]) box(b, 0.014, 0.21, 0.07, GREY, [x, BED + 0.1, s * 0.355]);
    for (let row = 0; row < 2; row++) for (let k = 0; k < 4; k++) cyl(b, 0.021, 0.024, 0.05, SHELL, [0.222 + k * 0.052, BED + 0.038 + row * 0.1, s * 0.362], [(s * Math.PI) / 2, 0, 0], 6);
    // caixa do lado do motorista
    crate(b, 0.13, 0.19, 0.045, 0.008, GREY, [0.49, BED + 0.09, s * 0.35]);
  }
  // coluna do volante; o aro e a alavanca de marcha são do motorista (`DRIVER`), que os move
  cyl(b, 0.012, 0.012, 0.26, IRON_DK, [0.488, 0.88, 0.15], [0, 0, 0.65], 5);
  // plataforma: tábuas, a borda de chapa e as travessas
  for (let k = 0; k < 5; k++) box(b, 1.4, 0.028, 0.164, k % 2 ? PLANK : PLANK_DK, [-0.55, BED - 0.012, (k - 2) * 0.172]);
  for (const s of [-1, 1]) {
    box(b, 1.42, 0.05, 0.022, GREY, [-0.55, BED - 0.02, s * (HALF + 0.008)]);
    rivets(b, [0.08, BED - 0.02, s * (HALF + 0.019)], [-1.2, BED - 0.02, s * (HALF + 0.019)], 7, [0, 0, s], 0.012, GREY);
  }
  box(b, 0.022, 0.05, HALF * 2 + 0.03, GREY, [-1.255, BED - 0.02, 0]);
  for (const x of [0.02, -0.42, -1.05]) box(b, 0.045, 0.05, HALF * 2 - 0.04, GREY_DK, [x, BED - 0.055, 0]);
  // por baixo: tanque com cintas, escape e o baú com fechos
  for (const s of [-1, 1]) {
    crate(b, 0.36, 0.17, 0.15, 0.012, GREY, [-0.13, 0.475, s * 0.34]);
    box(b, 0.37, 0.018, 0.16, GREY_DK, [-0.13, 0.545, s * 0.34]);
    for (const x of [-0.02, -0.24]) box(b, 0.022, 0.04, 0.012, BRASS, [x, 0.525, s * 0.42]);
    // para-lama reto de trás
    box(b, 0.02, 0.2, 0.17, GREY_DK, [-1.12, 0.47, s * 0.35], [0, 0, 0.18]);
  }
  cyl(b, 0.075, 0.075, 0.27, GREY_DK, [0.46, 0.47, 0.33], ALONG_X, 10);
  for (const x of [0.38, 0.54]) cyl(b, 0.079, 0.079, 0.02, IRON, [x, 0.47, 0.33], ALONG_X, 10);
  cyl(b, 0.024, 0.024, 0.62, IRON_DK, [0.36, 0.36, -0.3], ALONG_X, 6);
  cyl(b, 0.045, 0.045, 0.24, IRON_DK, [0.3, 0.36, -0.3], ALONG_X, 8);
}

function buildHull(): ModelLayers {
  const hull = layers();
  const b = hull.body;
  frontAndBed(hull);
  // baús de munição atrás: dois embaixo com as cintas em X e a bandeja inclinada em cima
  for (const x of [-0.79, -1.06]) {
    crate(b, 0.255, 0.19, 0.6, 0.012, GREY, [x, BED + 0.1, 0]);
    for (const s of [-1, 1]) for (const a of [0.6, -0.6]) box(b, 0.27, 0.014, 0.008, GREY_DK, [x, BED + 0.1, s * 0.303], [0, 0, a]);
  }
  for (const z of [-0.2, 0.2]) for (const a of [0.62, -0.62]) box(b, 0.008, 0.014, 0.2, GREY_DK, [-1.192, BED + 0.1, z], [a, 0, 0]);
  box(b, 0.6, 0.022, 0.68, PLANK, [-0.95, BED + 0.207, 0]);
  prism(
    b,
    [
      [-0.76, BED + 0.218],
      [-0.76, BED + 0.3],
      [-1.06, BED + 0.385],
      [-1.17, BED + 0.385],
      [-1.17, BED + 0.218],
    ],
    -0.27,
    0.27,
    GREY,
  );
  for (const s of [-1, 1]) {
    box(b, 0.32, 0.016, 0.012, GREY_DK, [-0.91, BED + 0.315, s * 0.274], [0, 0, -0.276]);
    box(b, 0.36, 0.016, 0.012, GREY_DK, [-0.96, BED + 0.24, s * 0.274]);
    box(b, 0.016, 0.16, 0.012, GREY_DK, [-1.06, BED + 0.3, s * 0.274]);
  }
  // base do canhão: disco parafusado e o cone com nervuras
  cyl(b, 0.25, 0.26, 0.03, GREY_DK, [PIVOT[0], BED + 0.015, 0], undefined, 14);
  cyl(b, 0.13, 0.17, 0.17, GREY, [PIVOT[0], BED + 0.115, 0], undefined, 12);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.26;
    box(b, 0.1, 0.11, 0.016, GREY_DK, [PIVOT[0] + Math.cos(a) * 0.17, BED + 0.08, Math.sin(a) * 0.17], [0, -a, 0]);
  }
  // cor da nação, sem insígnia: faixa no capô, tampa dos baús (lê de cima) e a borda da plataforma
  hull.accent.box(0.085, 0.006, 0.29, '#ffffff', [0.74, 0.9, 0], [0, 0, -0.07]);
  hull.accent.box(0.31, 0.006, 0.38, '#ffffff', [-0.91, BED + 0.346, 0], [0, 0, -0.276]);
  for (const s of [-1, 1]) {
    hull.accent.box(0.085, 0.006, 0.102, '#ffffff', [0.74, 0.867, s * 0.187], [s * 0.72, 0, -0.06]);
    hull.accent.box(0.5, 0.034, 0.006, '#ffffff', [-0.4, BED - 0.02, s * (HALF + 0.0215)]);
  }
  return finish1917(hull.build());
}

// ------------------------------------------------------------------ canhão

/** Parte que gira: coluna, berço em garfo, volantes, mira e o assento do apontador. */
function buildMount(): ModelLayers {
  const t = layers();
  const b = t.body;
  const y = GUN_PIVOT[1];
  cyl(b, 0.118, 0.128, 0.2, GREY, [0, 0.1, 0], undefined, 12);
  cyl(b, 0.14, 0.14, 0.03, GREY_DK, [0, 0.2, 0], undefined, 12);
  crate(b, 0.24, 0.07, 0.25, 0.014, GREY, [0, 0.25, 0]);
  for (const s of [-1, 1]) {
    // garfo que segura os munhões
    prism(
      b,
      [
        [-0.12, 0.28],
        [0.12, 0.28],
        [0.055, y + 0.045],
        [-0.055, y + 0.045],
      ],
      s * 0.092,
      s * 0.122,
      GREY,
    );
    cyl(b, 0.042, 0.042, 0.03, GREY_DK, [0, y, s * 0.137], ALONG_Z, 9);
  }
  // volantes de pontaria: o grande de elevação e o pequeno de giro
  const hand = (r: number, at: V3, n: number) => {
    b.add(new THREE.TorusGeometry(r, r * 0.1, 4, 12), BRASS, { pos: at });
    for (let k = 0; k < n; k++) box(b, r * 1.95, r * 0.12, 0.01, GREY_DK, at, [0, 0, (k / n) * Math.PI]);
    cyl(b, r * 0.2, r * 0.2, 0.03, BRASS, at, ALONG_Z, 7);
  };
  hand(0.115, [-0.03, 0.3, 0.205], 3);
  cyl(b, 0.016, 0.016, 0.09, IRON_DK, [-0.03, 0.3, 0.16], ALONG_Z, 5);
  hand(0.062, [0.1, 0.27, -0.185], 2);
  cyl(b, 0.013, 0.013, 0.08, IRON_DK, [0.1, 0.27, -0.15], ALONG_Z, 5);
  // caixa da mira do lado, no braço
  box(b, 0.13, 0.022, 0.022, GREY_DK, [-0.13, 0.36, 0.13]);
  crate(b, 0.1, 0.1, 0.075, 0.01, GREY, [-0.2, 0.38, 0.13]);
  cyl(b, 0.014, 0.014, 0.09, GUNMETAL, [-0.12, 0.415, 0.13], ALONG_X, 6);
  // assento do apontador
  box(b, 0.24, 0.02, 0.026, GREY_DK, [-0.2, 0.13, 0.06], [0, 0, -0.3]);
  crate(b, 0.17, 0.026, 0.16, 0.01, LEATHER, [-0.33, 0.185, 0.06]);
  // anel da cor da nação na coluna
  t.accent.add(new THREE.CylinderGeometry(0.1275, 0.13, 0.05, 12, 1, true), '#ffffff', { pos: [0, 0.075, 0] });
  return finish1917(t.build());
}

/** Canhão comprido: tubo afinando até o anel da boca, cilindros do recuo e a culatra. */
function buildGun(): ModelLayers {
  const l = layers();
  const g = l.body;
  const L = GUN_LEN;
  lathe(
    g,
    [
      [-0.17, 0],
      [-0.17, 0.05],
      [0.02, 0.05],
      [0.03, 0.046],
      [0.24, 0.042],
      [0.25, 0.034],
      [L - 0.05, 0.022],
      [L - 0.045, 0.031],
      [L, 0.031],
      [L, 0.017],
    ],
    GUNMETAL,
    [0, 0, 0],
    9,
  );
  bore(g, L, 0.017, 0.07, 7);
  // berço por baixo e os dois cilindros do recuo por cima
  crate(g, 0.36, 0.05, 0.085, 0.012, GREY, [0.07, -0.05, 0]);
  for (const s of [-1, 1]) cyl(g, 0.018, 0.018, 0.4, GREY_DK, [0.13, 0.058, s * 0.024], ALONG_X, 6);
  box(g, 0.03, 0.06, 0.09, GREY, [0.32, 0.022, 0]);
  // culatra e a alavanca
  crate(g, 0.1, 0.13, 0.125, 0.014, GREY, [-0.17, 0, 0]);
  box(g, 0.02, 0.09, 0.02, BRASS, [-0.19, 0.05, 0.075], [0, 0, 0.5]);
  // caixa em cima
  crate(g, 0.09, 0.05, 0.06, 0.01, GREY_DK, [-0.03, 0.085, 0]);
  cyl(g, 0.036, 0.036, 0.2, GREY_DK, [0, 0, 0], ALONG_Z, 8);
  return finish1917(l.build());
}

export function kruppDaimler(): PilotVehicle {
  const elev = 0.76;
  return {
    hull: buildHull(),
    turret: buildMount(),
    turretPivot: [...PIVOT],
    muzzle: [GUN_PIVOT[0] + GUN_LEN, GUN_PIVOT[1], 0],
    guns: [{ layers: buildGun(), pivot: [...GUN_PIVOT], elev, level: 0.02, muzzle: [GUN_LEN + 0.01, 0, 0], recoil: 0.11 }],
    turretSlew: 2.6,
    shot: 'aa_shell',
    exhaust: EXHAUST,
    driver: DRIVER,
    gear: {
      motion: {
        treads: null,
        wheels: roadWheels(),
      },
    },
  };
}

// ------------------------------------------------------------------ caminhão de carga

/** O mesmo caminhão com carroceria de tábuas e lona em arcos: puxa o obuseiro de cerco e leva a guarnição. */
export function daimlerLorry(): TowedTruck {
  const hull = layers();
  const b = hull.body;
  frontAndBed(hull);
  const [x0, x1] = [-1.235, 0.06];
  const mid = (x0 + x1) / 2;
  const side = 0.2;
  for (const s of [-1, 1]) {
    for (const [y, c] of [
      [0.05, PLANK_DK],
      [0.15, PLANK],
    ] as const)
      box(b, x1 - x0, 0.09, 0.022, c, [mid, BED + y, s * (HALF - 0.012)]);
    for (let k = 0; k < 4; k++) box(b, 0.032, side + 0.02, 0.016, GREY_DK, [x0 + 0.06 + (k * (x1 - x0 - 0.12)) / 3, BED + 0.1, s * (HALF + 0.006)]);
  }
  for (const x of [x0, x1]) box(b, 0.022, side, HALF * 2 - 0.03, PLANK, [x, BED + 0.1, 0]);
  // lona: arco de cinco faces, com os arcos marcando por cima e a boca escura atrás
  const arch: [number, number][] = [
    [HALF - 0.005, side],
    [HALF - 0.005, 0.42],
    [HALF - 0.13, 0.57],
    [0, 0.62],
  ];
  const [c0, c1] = [x0 + 0.01, x1 - 0.01];
  convex(b, mirrored([c0, c1].flatMap((x) => arch.map(([z, y]): V3 => [x, BED + y, z]))), TARP);
  convex(
    b,
    mirrored(arch.map(([z, y]): V3 => [c0 - 0.004, BED + (y === side ? side + 0.02 : y - 0.05), z * 0.84])).concat(
      mirrored(arch.map(([z, y]): V3 => [c0 + 0.02, BED + (y === side ? side + 0.02 : y - 0.05), z * 0.84])),
    ),
    VOID,
  );
  for (let k = 0; k < 4; k++) {
    const x = c0 + 0.03 + (k * (c1 - c0 - 0.06)) / 3;
    for (const s of [-1, 1])
      for (let j = 0; j < 3; j++) {
        const [za, ya] = arch[j]!;
        const [zb, yb] = arch[j + 1]!;
        box(b, 0.024, Math.hypot(zb - za, yb - ya) + 0.006, 0.012, TARP_DK, [x, BED + (ya + yb) / 2, (s * (za + zb)) / 2], [s * Math.atan2(zb - za, yb - ya), 0, 0]);
      }
  }
  // gancho de reboque
  box(b, 0.1, 0.07, 0.24, GREY_DK, [-1.24, 0.49, 0]);
  cyl(b, 0.032, 0.032, 0.07, IRON, [-1.31, 0.475, 0], undefined, 7);
  // cor da nação: faixa no capô, uma cinta larga na lona (lê de cima) e a borda da plataforma
  hull.accent.box(0.085, 0.006, 0.29, '#ffffff', [0.74, 0.9, 0], [0, 0, -0.07]);
  for (const s of [-1, 1]) {
    hull.accent.box(0.085, 0.006, 0.102, '#ffffff', [0.74, 0.867, s * 0.187], [s * 0.72, 0, -0.06]);
    const [[za, ya], [zb, yb]] = [arch[2]!, arch[3]!];
    hull.accent.box(0.22, 0.006, Math.hypot(za - zb, ya - yb), '#ffffff', [mid, BED + (ya + yb) / 2 + 0.004, (s * (za + zb)) / 2], [s * Math.atan2(yb - ya, za - zb), 0, 0]);
    hull.accent.box(0.5, 0.034, 0.006, '#ffffff', [-0.4, BED - 0.02, s * (HALF + 0.0215)]);
  }
  return {
    hull: finish1917(hull.build()),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [0, 0.6, 0],
    exhaust: EXHAUST,
    driver: DRIVER,
    gear: { motion: { treads: null, wheels: roadWheels() } },
    pintle: [-1.31, 0.475, 0],
    tailgate: [-1.32, 0, 0],
  };
}
