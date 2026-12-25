import * as THREE from 'three';
import { combatTyre, BOLT, FIELD, FIELD_DK, FIELD_LT, GUNMETAL, ring, TYRE39 } from './epochKit39.ts';
import { layers, PartBuilder, type ModelLayers } from './kit.ts';
import { paint, type V3 } from './soldierPrims.ts';
import { ammoStack, type TowedGun, type TowedTruck } from './towedGuns.ts';
import { ALONG_X, ALONG_Z, bore, box, convex, crate, cyl, fine, finishGear, finishLayers, lathe, mirrored, VOID } from './vehicleKit.ts';

/**
 * Obuseiro da Segunda Grande Guerra: 10,5 cm leFH 18M (25/12, `docs/VEICULOS_EPOCA.md`), pelas três fotos do responsável
 * pelo projeto, e o caminhão de três toneladas que o puxa. Os mesmos para todos os países; só a cor da nação muda, e
 * nada de insígnia ou letreiro.
 *
 * O que faz o leFH 18M ser reconhecido de longe, em ordem:
 * - o freio de boca grande, de duas janelas, na ponta do cano;
 * - o cilindro grosso por cima do cano e a calha por baixo, os dois terminando em calota: três tubos, um sobre o outro;
 * - o escudo alto, com a corcova no meio e as duas abas dobradas para trás;
 * - as rodas altas de doze raios de madeira, com o aro de aço, coladas no escudo;
 * - as duas pernas compridas, com as pás na ponta.
 *
 * Diferente da peça de 1914, ele viaja e atira sobre as próprias rodas: para montar, as pernas abrem e as pás cravam. O
 * cano só gira 28° para cada lado; além disso, a guarnição gira a carreta inteira (`shift`).
 *
 * Referencial da peça: origem no chão sob o pivô, +x = para onde atira. 1 m ≈ 0,46.
 */

const SPOKE = paint('#a89672', 'fabric');
const FELLOE = paint('#8d7c5c', 'fabric');
const RIM = paint('#5c5148', 'tread');
const PLANK = paint('#8a7655', 'fabric');
const TARP = paint('#7f795c', 'fabric');
const TARP_DK = paint('#6a6549', 'fabric');

const WHEEL = { r: 0.31, w: 0.085, z: 0.41 };
const TRAIL = 1.42;
const HINGE: V3 = [-0.1, 0.3, 0.13];
const PIVOT: V3 = [0, 0.37, 0];
const TRUNNION: V3 = [-0.03, 0.21, 0];
const BORE_LEN = 1.34;

// ------------------------------------------------------------------ rodas

/** Roda de madeira: aro de aço, a cambota em segmentos com as chapas de emenda, doze raios que engrossam e o cubo. */
function spokedWheel(side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const { r, w } = WHEEL;
  const n = fine() ? 36 : 24;
  const h = w / 2;
  ring(
    b,
    [
      [r - 0.02, -h],
      [r, -h * 0.9],
      [r, h * 0.9],
      [r - 0.02, h],
    ],
    n,
    RIM,
  );
  ring(
    b,
    [
      [r - 0.018, h * 0.86],
      [r - 0.066, h * 0.7],
      [r - 0.066, -h * 0.7],
      [r - 0.018, -h * 0.86],
    ],
    n,
    FELLOE,
  );
  const inner = 0.1;
  const outer = r - 0.06;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    // raio: fino no meio da altura e largo no cubo (quatro faces por raio, o bastante para ler)
    const g = new THREE.CylinderGeometry(0.02, 0.026, outer - inner + 0.02, 5);
    g.translate(0, (outer + inner) / 2, 0);
    g.rotateZ(a);
    b.add(g, SPOKE);
    // chapa de emenda na cambota, em raio sim, raio não
    if (k % 2 === 0) {
      const p = new THREE.BoxGeometry(0.046, 0.062, w * 0.84);
      p.translate(0, r - 0.045, 0);
      p.rotateZ(a + Math.PI / 12);
      b.add(p, FIELD_DK);
    }
  }
  cyl(b, 0.112, 0.118, w * 0.9, SPOKE, [0, 0, 0], ALONG_Z, 12);
  cyl(b, 0.078, 0.092, 0.03, FIELD_DK, [0, 0, h * 0.9 + 0.008], ALONG_Z, 12);
  cyl(b, 0.036, 0.042, 0.075, RIM, [0, 0, h + 0.035], ALONG_Z, 9);
  cyl(b, 0.022, 0.022, 0.01, VOID, [0, 0, h + 0.072], ALONG_Z, 7);
  const g = b.build();
  if (side < 0) g.rotateY(Math.PI);
  return finishGear(g);
}

// ------------------------------------------------------------------ carreta

function buildBase(): ModelLayers {
  const l = layers();
  const b = l.body;
  const y = WHEEL.r;
  // eixo e a caixa do meio, com os braços até os cubos
  cyl(b, 0.038, 0.038, WHEEL.z * 2 - 0.08, FIELD_DK, [0, y, 0], ALONG_Z, 8);
  crate(b, 0.27, 0.15, 0.34, 0.03, FIELD, [-0.01, y - 0.01, 0]);
  cyl(b, 0.15, 0.17, 0.05, FIELD_DK, [0, PIVOT[1] - 0.03, 0], undefined, 12);
  for (const s of [1, -1]) {
    crate(b, 0.13, 0.1, 0.12, 0.02, FIELD_DK, [0.05, y - 0.005, s * 0.27]);
    // tambor do freio por dentro da roda
    cyl(b, 0.095, 0.095, 0.03, FIELD_DK, [0, y, s * (WHEEL.z - 0.062)], ALONG_Z, 10);
  }
  // escudo de baixo: duas chapas curtas e a aba que dobra, abaixo do eixo
  for (const s of [1, -1])
    convex(
      b,
      [
        [0.16, y + 0.045, s * 0.02],
        [0.16, y + 0.045, s * 0.29],
        [0.172, y + 0.045, s * 0.02],
        [0.172, y + 0.045, s * 0.29],
        [0.205, y - 0.13, s * 0.02],
        [0.205, y - 0.13, s * 0.25],
        [0.217, y - 0.13, s * 0.02],
        [0.217, y - 0.13, s * 0.25],
      ],
      FIELD_LT,
    );
  // dobradiças das pernas
  for (const s of [1, -1]) cyl(b, 0.036, 0.036, 0.17, BOLT, [HINGE[0], HINGE[1], s * HINGE[2]], undefined, 8);
  return finishLayers(l.build());
}

/** Perna: viga de caixa que desce até o chão, a pá dobrada na ponta e as alças; a da direita leva o olhal de reboque. */
function buildTrail(side: number): ModelLayers {
  const l = layers();
  const b = l.body;
  const L = TRAIL;
  convex(
    b,
    mirrored([
      [0.02, 0.06, 0.042],
      [0.02, -0.07, 0.042],
      [-0.3, 0.05, 0.05],
      [-0.3, -0.11, 0.05],
      [-L, -0.2, 0.034],
      [-L, -0.275, 0.034],
    ]),
    FIELD,
  );
  // tampa da viga e a caixa de ferramentas em cima
  convex(
    b,
    mirrored([
      [0.0, 0.066, 0.034],
      [-0.3, 0.058, 0.056],
      [-L + 0.06, -0.186, 0.04],
      [0.0, 0.054, 0.034],
      [-0.3, 0.044, 0.056],
      [-L + 0.06, -0.2, 0.04],
    ]),
    FIELD_LT,
  );
  crate(b, 0.22, 0.05, 0.075, 0.01, FIELD_DK, [-0.62, 0.012, 0]);
  // pá: chapa larga cravada, com a nervura e a aba de pisar
  convex(
    b,
    [
      [-L - 0.0, -0.17, 0.13],
      [-L - 0.0, -0.17, -0.13],
      [-L + 0.02, -0.18, 0.13],
      [-L + 0.02, -0.18, -0.13],
      [-L - 0.09, -0.315, 0.11],
      [-L - 0.09, -0.315, -0.11],
      [-L - 0.07, -0.32, 0.11],
      [-L - 0.07, -0.32, -0.11],
    ],
    FIELD_DK,
  );
  convex(
    b,
    mirrored([
      [-L + 0.12, -0.2, 0.012],
      [-L - 0.02, -0.18, 0.012],
      [-L - 0.07, -0.29, 0.012],
      [-L + 0.1, -0.27, 0.012],
    ]),
    FIELD,
  );
  // alça de manobra
  for (const x of [-L + 0.22, -L + 0.34]) box(b, 0.018, 0.05, 0.018, BOLT, [x, -0.135 - (x + L - 0.28) * 0.0, side * 0.045]);
  box(b, 0.15, 0.018, 0.018, BOLT, [-L + 0.28, -0.115, side * 0.045], [0, 0, 0.2]);
  if (side > 0) {
    box(b, 0.12, 0.045, 0.05, FIELD_DK, [-L - 0.04, -0.215, -0.045]);
    b.add(new THREE.TorusGeometry(0.036, 0.013, 5, 8), BOLT, { pos: [-L - 0.13, -0.215, -0.05], rot: [Math.PI / 2, 0, 0] });
  }
  l.accent.box(0.17, 0.008, 0.06, '#ffffff', [-0.98, -0.07, 0], [0, 0, 0.209]);
  return finishLayers(l.build());
}

// ------------------------------------------------------------------ escudo e berço

/** Metade do escudo (z ≥ 0), espelhada; inclinado para trás: `back` = quanto recua por altura. */
function buildUpper(): ModelLayers {
  const l = layers();
  const b = l.body;
  // reparo: as duas munhoneiras e a mesa
  cyl(b, 0.13, 0.145, 0.04, FIELD_DK, [0, 0.01, 0], undefined, 12);
  for (const s of [1, -1]) {
    convex(
      b,
      [-0.018, 0.018].flatMap((d): V3[] => [
        [-0.17, 0.02, s * 0.115 + d],
        [0.13, 0.02, s * 0.115 + d],
        [0.05, 0.24, s * 0.115 + d],
        [-0.09, 0.25, s * 0.115 + d],
      ]),
      FIELD,
    );
    cyl(b, 0.036, 0.036, 0.05, BOLT, [TRUNNION[0], TRUNNION[1], s * 0.14], ALONG_Z, 8);
  }
  const X0 = 0.17;
  const back = 0.3;
  const T = 0.013;
  /** Ponto da chapa: altura `y`, afastamento `z` e o recuo da aba. */
  const at = (y: number, z: number, aft = 0): V3 => [X0 - y * back - aft, y, z];
  const plate = (pts: V3[], color: string) =>
    convex(
      b,
      pts.flatMap(([x, y, z]): V3[] => [
        [x, y, z],
        [x - T, y - T * back, z],
      ]),
      color,
    );
  const WING = 0.14;
  for (const s of [1, -1]) {
    // painel do meio: da fenda do cano até a dobra, subindo para a corcova
    plate([at(-0.02, s * 0.085), at(-0.02, s * 0.2), at(0.47, s * 0.255), at(0.55, s * 0.18), at(0.585, s * 0.085)], FIELD);
    // aba: dobrada para trás, mais larga em cima e cortada embaixo para livrar a roda
    plate([at(0.02, s * 0.2), at(0.16, s * 0.41, WING), at(0.41, s * 0.44, WING), at(0.455, s * 0.4, WING * 0.86), at(0.47, s * 0.255)], FIELD);
    // aba de cantoneira na dobra, com as cabeças dos rebites
    const n = fine() ? 7 : 5;
    for (let k = 0; k < n; k++) {
      const y = 0.02 + (k / (n - 1)) * 0.43;
      const z = 0.2 + ((y + 0.02) / 0.49) * 0.055;
      const p = at(y, s * (z - 0.016));
      box(b, 0.014, 0.014, 0.014, FIELD_DK, [p[0] + 0.003, p[1], p[2]]);
    }
    // braços que seguram o escudo por trás
    cyl(b, 0.012, 0.012, 0.24, BOLT, [0.03, 0.19, s * 0.185], [0, s * 0.35, 0.95], 5);
  }
  // corcova por cima da fenda: fecha o arco (o vão continua aberto para o cano subir)
  plate([at(0.525, 0.087), at(0.525, -0.087), at(0.59, 0.087), at(0.59, -0.087), at(0.612, 0.04), at(0.612, -0.04)], FIELD);
  // portinhola da pontaria (à esquerda) e o estojo cilíndrico amarrado na chapa direita
  {
    const p = at(0.42, -0.19);
    box(b, 0.012, 0.075, 0.085, VOID, [p[0] + 0.001, p[1], p[2]], [0, 0, back * 0.95]);
    const q = at(0.17, 0.155);
    cyl(b, 0.031, 0.031, 0.23, FIELD_LT, [q[0] + 0.036, q[1], q[2]], [0, 0, back * 0.95], 9);
    for (const d of [-0.07, 0.07]) {
      const c = at(0.17 + d, 0.155);
      cyl(b, 0.035, 0.035, 0.016, BOLT, [c[0] + 0.036, c[1], c[2]], [0, 0, back * 0.95], 9);
    }
  }
  // volantes, a luneta panorâmica e o assento do apontador, à esquerda
  cyl(b, 0.05, 0.05, 0.012, BOLT, [-0.12, 0.19, -0.2], ALONG_Z, 10);
  cyl(b, 0.045, 0.045, 0.012, BOLT, [-0.2, 0.1, -0.2], ALONG_X, 10);
  crate(b, 0.05, 0.12, 0.05, 0.01, FIELD_DK, [-0.04, 0.32, -0.17]);
  cyl(b, 0.016, 0.02, 0.07, GUNMETAL, [-0.04, 0.41, -0.17], undefined, 7);
  box(b, 0.1, 0.02, 0.1, FIELD_DK, [-0.32, 0.0, -0.26]);
  box(b, 0.22, 0.026, 0.03, FIELD_DK, [-0.2, -0.01, -0.2]);
  // cor da nação: uma faixa em cada aba do escudo, na frente e atrás
  for (const s of [1, -1]) {
    const mid = at(0.31, s * 0.345, WING * 0.66);
    const yaw = -s * Math.atan2(WING, 0.2);
    l.accent.box(0.022, 0.13, 0.12, '#ffffff', [mid[0] - 0.004, mid[1], mid[2]], [0, yaw, 0]);
  }
  return finishLayers(l.build());
}

/** Berço: a calha comprida sob o cano e o recuperador por cima, os dois com calota na ponta, e a braçadeira da frente. */
function buildCradle(): ModelLayers {
  const l = layers();
  const b = l.body;
  const cap = (x0: number, x1: number, r: number, y: number, c: string) =>
    lathe(
      b,
      [
        [x0, 0],
        [x0, r],
        [x1 - r * 0.5, r],
        [x1 - r * 0.12, r * 0.72],
        [x1, r * 0.3],
        [x1, 0],
      ],
      c,
      [0, y, 0],
      10,
    );
  // calha: caixa de lados retos, com as guias saltadas, e a calota do freio na ponta
  crate(b, 0.94, 0.085, 0.115, 0.012, FIELD, [0.17, -0.098, 0]);
  box(b, 0.94, 0.02, 0.14, FIELD_DK, [0.17, -0.056, 0]);
  cap(0.5, 0.72, 0.047, -0.1, FIELD_LT);
  // recuperador
  cap(-0.34, 0.52, 0.054, 0.128, FIELD);
  cyl(b, 0.058, 0.058, 0.03, FIELD_DK, [0.36, 0.128, 0], ALONG_X, 10);
  // braçadeira da frente: liga os três tubos
  for (const s of [1, -1]) box(b, 0.03, 0.24, 0.014, FIELD_DK, [0.42, 0.005, s * 0.068]);
  box(b, 0.03, 0.02, 0.14, FIELD_DK, [0.42, 0.072, 0]);
  // munhões
  cyl(b, 0.03, 0.03, 0.25, BOLT, [0, -0.05, 0], ALONG_Z, 8);
  // equilibrador: o tubo oblíquo de cada lado
  for (const s of [1, -1]) cyl(b, 0.022, 0.022, 0.24, FIELD_DK, [0.13, -0.13, s * 0.082], [0, 0, 1.15], 7);
  return finishLayers(l.build());
}

/** Cano (recua): culatra de bloco deslizante, a luva até o meio, o tubo e o freio de boca de duas janelas. */
function buildBarrel(): ModelLayers {
  const l = layers();
  const b = l.body;
  const L = BORE_LEN;
  crate(b, 0.17, 0.15, 0.16, 0.018, GUNMETAL, [-0.39, 0.005, 0]);
  box(b, 0.05, 0.11, 0.17, BOLT, [-0.41, 0.005, 0]);
  box(b, 0.022, 0.022, 0.1, BOLT, [-0.4, 0.05, 0.115], [0, 0.4, 0]);
  lathe(
    b,
    [
      [-0.32, 0],
      [-0.32, 0.062],
      [0.44, 0.06],
      [0.46, 0.05],
      [L - 0.33, 0.043],
      [L - 0.325, 0.051],
      [L - 0.235, 0.051],
      [L - 0.215, 0.062],
      [L - 0.03, 0.07],
      [L, 0.056],
      [L, 0.036],
    ],
    FIELD,
    [0, 0, 0],
    12,
  );
  bore(b, L, 0.036, 0.1, 9);
  // freio de boca: as duas janelas de cada lado e as abas que saltam entre elas
  for (const s of [1, -1]) {
    for (const x of [L - 0.175, L - 0.09]) box(b, 0.048, 0.078, 0.02, VOID, [x, 0, s * 0.0575]);
    for (const x of [L - 0.133, L - 0.045]) crate(b, 0.034, 0.092, 0.024, 0.006, FIELD_LT, [x, 0, s * 0.061]);
  }
  l.accent.cyl(0.0465, 0.0465, 0.05, '#ffffff', [L - 0.45, 0, 0], [0, 0, Math.PI / 2], 12);
  return finishLayers(l.build());
}

/** Pernas na marcha: a ponta sobe até o gancho. */
const TRAIL_LIFT = -0.2;

export function fieldHowitzer(): TowedGun {
  const closed = Math.atan2(HINGE[2] - 0.05, TRAIL);
  const eye = new THREE.Vector3(-TRAIL - 0.13, -0.215, -0.05).applyAxisAngle(new THREE.Vector3(0, 0, 1), TRAIL_LIFT).applyAxisAngle(new THREE.Vector3(0, 1, 0), -closed);
  const ammo = layers();
  ammoStack(ammo.body, -0.95, 1.05, -0.35, 0.04, 0.3);
  if (fine()) ammoStack(ammo.body, -1.25, 0.92, -0.2, 0.04, 0.3);
  return {
    base: buildBase(),
    foot: null,
    wheels: { axle: [0, WHEEL.r, 0], r: WHEEL.r, w: WHEEL.w, z: WHEEL.z, raise: 0, tires: [spokedWheel(-1), spokedWheel(1)], painted: true },
    trails: [-1, 1].map((s) => ({
      layers: buildTrail(s),
      hinge: [HINGE[0], HINGE[1], s * HINGE[2]] as V3,
      fired: [s * 0.46, 0] as [number, number],
      travel: [-s * closed, TRAIL_LIFT] as [number, number],
    })),
    upper: { layers: buildUpper(), pivot: [...PIVOT], travel: 0 },
    cradle: { layers: buildCradle(), pivot: [...TRUNNION], fired: 0.3, travel: 0.02 },
    barrel: { layers: buildBarrel(), muzzle: [BORE_LEN + 0.02, 0, 0], recoil: 0.34 },
    travelYaw: Math.PI,
    hitch: [HINGE[0] + eye.x, HINGE[1] + eye.y, 0],
    arc: 0.49,
    shift: true,
    jolt: 1.5,
    // municiador atrás da culatra entre as pernas, apontador no volante da esquerda e quem comanda por fora
    stations: [
      [-0.86, 0.16, 0],
      [-0.4, -0.3, 0.12],
      [-0.5, 0.78, -0.3],
    ],
    ammo: finishLayers(ammo.build()),
  };
}

// ------------------------------------------------------------------ caminhão de três toneladas

const T_WHEEL = { r: 0.222, w: 0.12, front: 0.86, rear: -0.68, zf: 0.385, zr: 0.35 };
const BED = 0.52;
const HALF = 0.47;

/** Para-lama em arco sobre a roda: chapas em volta do centro, de `a0` a `a1` (0 = frente, 90° = em cima). */
function arch(b: PartBuilder, x: number, y: number, r: number, z0: number, z1: number, a0: number, a1: number, n: number, color: string): void {
  const p = (a: number, rr: number, z: number): V3 => [x + Math.cos(a) * rr, y + Math.sin(a) * rr, z];
  for (let k = 0; k < n; k++) {
    const u = a0 + ((a1 - a0) * k) / n;
    const v = a0 + ((a1 - a0) * (k + 1)) / n;
    convex(
      b,
      [u, v].flatMap((a) => [z0, z1].flatMap((z) => [p(a, r, z), p(a, r + 0.02, z)])),
      color,
    );
  }
}

/** Caminhão de capô arredondado, cabine fechada de chapa e carroceria de tábuas com a lona em arcos. */
export function fieldTruck(): TowedTruck {
  const l = layers();
  const b = l.body;
  const g = l.glass;
  // longarinas, eixos e o tanque
  for (const s of [1, -1]) box(b, 2.36, 0.075, 0.05, BOLT, [-0.06, 0.4, s * 0.19]);
  for (const x of [T_WHEEL.front, T_WHEEL.rear]) {
    cyl(b, 0.03, 0.03, 0.66, BOLT, [x, T_WHEEL.r, 0], ALONG_Z, 7);
    for (const s of [1, -1]) box(b, 0.44, 0.03, 0.05, BOLT, [x, 0.3, s * 0.23]);
  }
  crate(b, 0.13, 0.13, 0.16, 0.03, BOLT, [T_WHEEL.rear, T_WHEEL.r, 0]);
  crate(b, 0.26, 0.13, 0.13, 0.03, FIELD_DK, [0.06, 0.38, -0.36]);
  // capô: estreito na frente, de topo redondo, com a grade em pé
  convex(
    b,
    mirrored([
      [0.5, 0.44, 0.3],
      [1.14, 0.44, 0.19],
      [1.14, 0.75, 0.185],
      [1.1, 0.85, 0.115],
      [1.09, 0.875, 0.05],
      [0.5, 0.79, 0.3],
      [0.5, 0.9, 0.2],
      [0.5, 0.945, 0.08],
    ]),
    FIELD,
  );
  convex(
    b,
    mirrored([
      [1.13, 0.46, 0.165],
      [1.165, 0.46, 0.155],
      [1.155, 0.76, 0.155],
      [1.12, 0.835, 0.09],
      [1.13, 0.76, 0.165],
      [1.1, 0.84, 0.09],
    ]),
    VOID,
  );
  for (let k = -2; k <= 2; k++) box(b, 0.02, 0.33 - Math.abs(k) * 0.035, 0.016, FIELD_LT, [1.158, 0.63 - Math.abs(k) * 0.016, k * 0.058], [0, 0, 0.03]);
  // venezianas do capô
  for (const s of [1, -1]) for (let k = 0; k < 4; k++) box(b, 0.02, 0.13, 0.012, FIELD_DK, [0.66 + k * 0.08, 0.66, s * (0.281 - k * 0.0137)], [0, s * 0.17, 0.15]);
  // para-lamas da frente: arco cheio que desce até o estribo
  for (const s of [1, -1]) {
    const [z0, z1] = s > 0 ? [0.24, 0.47] : [-0.47, -0.24];
    arch(b, T_WHEEL.front, T_WHEEL.r, 0.262, z0, z1, 0.25, 2.5, 6, FIELD);
    convex(
      b,
      [z0, z1].flatMap((z): V3[] => [
        [0.66, 0.39, z],
        [0.655, 0.365, z],
        [0.5, 0.3, z],
        [0.5, 0.275, z],
      ]),
      FIELD,
    );
    box(b, 0.5, 0.025, 0.15, FIELD_DK, [0.27, 0.288, s * 0.395]);
    // farol em pé sobre o para-lama
    cyl(b, 0.062, 0.046, 0.075, FIELD_DK, [1.03, 0.6, s * 0.27], [0, 0, -Math.PI / 2], 10);
    g.cyl(0.05, 0.05, 0.008, '#ffffff', [1.071, 0.6, s * 0.27], [0, 0, -Math.PI / 2], 10);
  }
  crate(b, 0.055, 0.075, 0.86, 0.014, FIELD_DK, [1.23, 0.4, 0]);
  for (const s of [1, -1]) box(b, 0.12, 0.04, 0.04, BOLT, [1.17, 0.4, s * 0.19]);
  // cabine: chapa com o teto arredondado e o para-brisa um pouco deitado
  convex(
    b,
    mirrored([
      [0.02, 0.42, 0.42],
      [0.52, 0.42, 0.42],
      [0.54, 0.84, 0.41],
      [0.02, 0.86, 0.42],
      [0.44, 1.14, 0.37],
      [0.4, 1.2, 0.3],
      [0.02, 1.15, 0.38],
      [0.05, 1.22, 0.3],
    ]),
    FIELD,
  );
  for (const s of [1, -1]) {
    g.box(0.012, 0.21, 0.31, '#ffffff', [0.503, 0.99, s * 0.18], [0, 0, 0.32]);
    // porta: o vidro, a fresta e o trinco
    g.box(0.27, 0.2, 0.012, '#ffffff', [0.27, 0.99, s * 0.4], [s * -0.13, 0, 0]);
    for (const x of [0.09, 0.47]) box(b, 0.012, 0.38, 0.01, FIELD_DK, [x, 0.65, s * 0.421]);
    box(b, 0.05, 0.016, 0.02, BOLT, [0.14, 0.8, s * 0.43]);
  }
  box(b, 0.028, 0.24, 0.03, FIELD_DK, [0.506, 0.99, 0], [0, 0, 0.32]);
  // estepe deitado atrás da cabine, sob a carroceria, e o escapamento
  cyl(b, 0.18, 0.18, 0.08, TYRE39, [-0.02, 0.4, 0.3], ALONG_Z, 12);
  cyl(b, 0.02, 0.02, 0.34, BOLT, [-0.98, 0.33, -0.27], ALONG_X, 6);
  // carroceria: assoalho, tábuas e montantes
  const [x0, x1] = [-1.24, -0.03];
  const mid = (x0 + x1) / 2;
  crate(b, x1 - x0, 0.05, HALF * 2, 0.012, FIELD_DK, [mid, BED - 0.01, 0]);
  const side = 0.24;
  for (const s of [1, -1]) {
    for (const y of [0.06, 0.17]) box(b, x1 - x0, 0.098, 0.026, y > 0.1 ? PLANK : FELLOE, [mid, BED + y + 0.01, s * (HALF - 0.014)]);
    for (let k = 0; k < 4; k++) box(b, 0.036, side + 0.03, 0.018, FIELD_DK, [x0 + 0.06 + (k * (x1 - x0 - 0.12)) / 3, BED + 0.12, s * (HALF + 0.006)]);
    // para-lama de trás: três chapas sob a carroceria
    arch(b, T_WHEEL.rear, T_WHEEL.r, 0.25, s > 0 ? 0.26 : -0.46, s > 0 ? 0.46 : -0.26, 0.45, 2.7, 4, FIELD_DK);
  }
  for (const x of [x0, x1]) box(b, 0.026, side, HALF * 2 - 0.03, PLANK, [x, BED + 0.125, 0]);
  // lona: arco de faces, com as costuras dos arcos por cima e a boca escura atrás
  const bow: [number, number][] = [
    [HALF - 0.006, side],
    [HALF - 0.012, 0.48],
    [HALF - 0.13, 0.63],
    [0, 0.69],
  ];
  const [c0, c1] = [x0 + 0.008, x1 - 0.008];
  convex(b, mirrored([c0, c1].flatMap((x) => bow.map(([z, y]): V3 => [x, BED + y, z]))), TARP);
  convex(b, mirrored([c0 - 0.004, c0 + 0.02].flatMap((x) => bow.map(([z, y]): V3 => [x, BED + (y === side ? side + 0.02 : y - 0.05), z * 0.84]))), VOID);
  for (let k = 0; k < 4; k++) {
    const x = c0 + 0.03 + (k * (c1 - c0 - 0.06)) / 3;
    for (const s of [1, -1])
      for (let j = 0; j < 3; j++) {
        const [za, ya] = bow[j]!;
        const [zb, yb] = bow[j + 1]!;
        box(b, 0.026, Math.hypot(zb - za, yb - ya) + 0.006, 0.012, TARP_DK, [x, BED + (ya + yb) / 2, (s * (za + zb)) / 2], [s * Math.atan2(zb - za, yb - ya), 0, 0]);
      }
  }
  // gancho
  box(b, 0.1, 0.075, 0.26, FIELD_DK, [-1.24, 0.4, 0]);
  cyl(b, 0.032, 0.032, 0.07, BOLT, [-1.31, 0.4, 0], undefined, 7);
  // cor da nação: o capô, a cinta larga na lona e as portas
  l.accent.box(0.2, 0.006, 0.12, '#ffffff', [0.72, 0.924, 0], [0, 0, -0.12]);
  for (const s of [1, -1]) {
    const [[za, ya], [zb, yb]] = [bow[2]!, bow[3]!];
    l.accent.box(0.24, 0.006, Math.hypot(za - zb, ya - yb), '#ffffff', [mid, BED + (ya + yb) / 2 + 0.004, (s * (za + zb)) / 2], [s * Math.atan2(yb - ya, za - zb), 0, 0]);
    l.accent.box(0.22, 0.11, 0.008, '#ffffff', [0.28, 0.66, s * 0.424]);
  }
  const wheel = (s: number, dish: number) => combatTyre(T_WHEEL.r, T_WHEEL.w, s, FIELD_LT, FIELD_DK, dish);
  return {
    hull: finishLayers(l.build()),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [0, 0.6, 0],
    exhaust: [-1.16, 0.33, -0.27],
    gear: {
      motion: {
        treads: null,
        wheels: [1, -1].flatMap((s) => [
          { geo: wheel(s, 0.1), at: [[T_WHEEL.front, T_WHEEL.r, s * T_WHEEL.zf] as V3], r: T_WHEEL.r, kind: 'tire' as const },
          { geo: wheel(s, 0.5), at: [[T_WHEEL.rear, T_WHEEL.r, s * (T_WHEEL.zr + 0.05)] as V3], r: T_WHEEL.r, kind: 'tire' as const },
        ]),
      },
    },
    pintle: [-1.31, 0.4, 0],
    tailgate: [-1.3, 0, 0],
  };
}
