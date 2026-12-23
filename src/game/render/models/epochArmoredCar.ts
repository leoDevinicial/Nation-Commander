import * as THREE from 'three';
import { BARE, DARK, finish1917, HARD, ID, IRON, IRON_DK, PLATE, rivet, rivets } from './epochVehicleKit.ts';
import { layers, PartBuilder, type ModelLayers } from './kit.ts';
import { paint, type V3 } from './soldierPrims.ts';
import { ALONG_X, ALONG_Z, bore, box, convex, crate, cyl, fine, finishGear, lathe, prism, VOID, type PilotVehicle } from './vehicleKit.ts';

/**
 * Blindado da Primeira Grande Guerra: automóvel Delaunay-Belleville (23/12, `docs/VEICULOS_EPOCA.md`), pelas duas vistas de
 * referência do responsável pelo projeto. O mesmo carro para todos os países; o letreiro da referência não entra (nunca há
 * letra, número ou insígnia): no lugar dele vai uma faixa lisa com a cor da nação.
 *
 * O que se reconhece de longe: o capô comprido e estreito entre os para-lamas em arco, a cabine alta com a rampa do
 * para-brisa e as costas redondas, a torre em tambor, a caçamba baixa atrás e as quatro rodas grandes de raios.
 *
 * Referencial: frente = +x, cima = +y, direita = +z. ~2,5 de comprimento e 1,4 de altura (escala dos soldados).
 */

/** Pneu com pó de estrada. */
const TYRE = paint('#5d564e', 'rubber');

const WHEEL = { r: 0.262, w: 0.088, z: 0.47, front: 0.79, rear: -0.82 };
const TURRET_PIVOT: V3 = [-0.24, 1.085, 0];
/** Mais verde que areia, como na referência. */
const GREEN = 0.2;
const TURRET_R = 0.305;
const GUN_PIVOT: V3 = [0.27, 0.15, 0];
const GUN_LEN = 0.36;
/** Fundo e alto da cabine, centro e raio das costas redondas. */
const CAB = { y0: 0.43, y1: 1.075, back: -0.26, r: 0.335 };

// ------------------------------------------------------------------ rodas

/** Roda de automóvel: pneu estreito, aro, raios finos cruzados e o cubo para fora (vê-se através dela). */
function wheel(side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const { r, w } = WHEEL;
  const ring = (profile: [number, number][], n: number, color: string) => {
    const g = new THREE.LatheGeometry(
      profile.map(([a, z]) => new THREE.Vector2(a, z)),
      n,
    );
    g.rotateX(Math.PI / 2);
    b.add(g, color);
  };
  const h = w / 2;
  const n = fine() ? 28 : 20;
  ring(
    [
      [r - 0.052, -h * 0.8],
      [r - 0.012, -h],
      [r, -h * 0.45],
      [r, h * 0.45],
      [r - 0.012, h],
      [r - 0.052, h * 0.8],
    ],
    n,
    TYRE,
  );
  ring(
    [
      [r - 0.052, h * 0.8],
      [r - 0.07, h * 0.5],
      [r - 0.07, -h * 0.5],
      [r - 0.052, -h * 0.8],
    ],
    n,
    IRON_DK,
  );
  // raios: saem do cubo ora de um lado, ora do outro, e se cruzam
  const spokes = 14;
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2;
    const lean = k % 2 ? 0.22 : -0.22;
    const z0 = k % 2 ? side * 0.05 : -side * 0.012;
    const p0 = new THREE.Vector3(Math.cos(a - lean) * 0.045, Math.sin(a - lean) * 0.045, z0);
    const p1 = new THREE.Vector3(Math.cos(a) * (r - 0.066), Math.sin(a) * (r - 0.066), 0);
    const d = p1.clone().sub(p0);
    const g = new THREE.CylinderGeometry(0.0062, 0.0062, d.length(), 3, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    b.add(g, IRON, { pos: [(p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2] });
  }
  cyl(b, 0.052, 0.052, 0.09, IRON, [0, 0, side * 0.018], ALONG_Z, 9);
  // calota do cubo: cone truncado, virado para fora
  b.add(new THREE.CylinderGeometry(0.022, 0.036, 0.035, 7), BARE, { pos: [0, 0, side * 0.078], rot: [(side * Math.PI) / 2, 0, 0] });
  return finishGear(b.build());
}

// ------------------------------------------------------------------ casco

/** Anel da cabine na altura `y`: frente reta com as quinas cortadas e as costas em meio círculo. */
function cabRing(y: number, xf: number, zf: number, xs: number, r: number): V3[] {
  const pts: V3[] = [];
  for (const s of [-1, 1]) pts.push([xf, y, s * zf], [xs, y, s * r]);
  for (let k = 0; k <= 7; k++) {
    const a = Math.PI / 2 + (k / 7) * Math.PI;
    pts.push([CAB.back + Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  return pts;
}

function chassis(b: PartBuilder): void {
  const { r, z, front, rear } = WHEEL;
  // duas longarinas de ponta a ponta, com a ponta da frente curvada para o feixe de molas
  for (const s of [-1, 1]) {
    box(b, 2.12, 0.065, 0.045, HARD, [-0.06, 0.375, s * 0.2]);
    box(b, 0.2, 0.05, 0.04, HARD, [1.05, 0.335, s * 0.2], [0, 0, -0.42]);
    // feixes de molas: três lâminas arqueadas em cada roda
    for (const x of [front, rear]) {
      for (let k = 0; k < 2; k++) {
        const L = 0.42 - k * 0.14;
        prism(
          b,
          [
            [x - L / 2, 0.31 - k * 0.016],
            [x, 0.268 - k * 0.016],
            [x + L / 2, 0.31 - k * 0.016],
            [x, 0.284 - k * 0.016],
          ],
          s * 0.255,
          s * 0.295,
          k ? IRON_DK : IRON,
        );
      }
      cyl(b, 0.016, 0.016, 0.09, HARD, [x + 0.21, 0.312, s * 0.25], ALONG_Z, 5);
    }
    // manga do eixo da frente
    box(b, 0.05, 0.085, 0.05, HARD, [front, r, s * (z - 0.085)]);
  }
  for (const x of [front, rear]) cyl(b, 0.024, 0.024, z * 2 - 0.06, HARD, [x, r - 0.012, 0], ALONG_Z, 6);
  // diferencial e o cardã
  cyl(b, 0.075, 0.075, 0.1, IRON_DK, [rear, r, 0], ALONG_X, 8);
  cyl(b, 0.02, 0.02, 1.05, IRON_DK, [-0.28, 0.3, 0], ALONG_X, 5);
}

/** Para-lama da frente: chapa em arco sobre a roda, mais baixa atrás. */
function fender(b: PartBuilder, s: number): void {
  const cx = WHEEL.front;
  const cy = WHEEL.r + 0.015;
  const R = 0.335;
  const a0 = 0.8;
  const steps = 7;
  const at = (k: number): [number, number] => {
    // da ponta da frente (levemente erguida) até quase o estribo
    const a = a0 + (k / steps) * 2.12;
    const rr = R + (k === 0 ? 0.02 : 0) + Math.max(0, k - 4) * 0.012;
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
  };
  for (let k = 0; k < steps; k++) {
    const [x0, y0] = at(k);
    const [x1, y1] = at(k + 1);
    const pts: V3[] = [];
    // a chapa desce um pouco para fora, como telhado
    for (const [z, d] of [
      [0.375, 0],
      [0.52, 0],
      [0.56, 0.022],
    ] as const)
      for (const t of [0, 0.014]) pts.push([x0, y0 - d - t, s * z], [x1, y1 - d - t, s * z]);
    convex(b, pts, PLATE);
  }
  // suportes até o chassi
  box(b, 0.03, 0.03, 0.2, HARD, [cx + 0.02, 0.575, s * 0.29], [s * 0.25, 0, 0]);
  box(b, 0.03, 0.03, 0.2, HARD, [cx - 0.3, 0.41, s * 0.3], [0, 0, 0]);
}

/** Farol grande de carbureto: balde em cone, aro e o vidro, num garfo sobre o para-lama. */
function lamp(b: PartBuilder, glass: PartBuilder, s: number): void {
  const x = 0.965;
  const y = 0.76;
  const z = s * 0.3;
  lathe(
    b,
    [
      [-0.1, 0],
      [-0.095, 0.03],
      [-0.03, 0.072],
      [0.035, 0.078],
      [0.05, 0.086],
      [0.066, 0.086],
      [0.066, 0.07],
      [0.052, 0.066],
    ],
    HARD,
    [x, y, z],
    10,
  );
  glass.add(new THREE.CylinderGeometry(0.07, 0.07, 0.006, 10), '#ffffff', { pos: [x + 0.056, y, z], rot: ALONG_X });
  for (const k of [-1, 1]) box(b, 0.02, 0.11, 0.012, IRON_DK, [x, y - 0.05, z + k * 0.088]);
  box(b, 0.03, 0.02, 0.19, IRON_DK, [x, y - 0.1, z]);
  box(b, 0.026, 0.14, 0.026, IRON_DK, [x - 0.03, y - 0.165, z], [0, 0, 0.3]);
}

function buildHull(): ModelLayers {
  const hull = layers();
  const b = hull.body;
  chassis(b);
  for (const s of [-1, 1]) {
    fender(b, s);
    lamp(b, hull.glass, s);
    // estribo: duas tábuas chapeadas entre os para-lamas, com os pés
    box(b, 0.88, 0.034, 0.125, PLATE, [-0.09, 0.325, s * 0.43]);
    box(b, 0.86, 0.03, 0.105, BARE, [-0.09, 0.292, s * 0.425]);
    rivets(b, [0.3, 0.325, s * 0.4925], [-0.48, 0.325, s * 0.4925], 5, [0, 0, s], 0.011);
    for (const x of [0.2, -0.4]) box(b, 0.04, 0.03, 0.2, HARD, [x, 0.35, s * 0.3]);
  }
  // capô: estreito na frente, abrindo até a cabine; topo em três faces
  {
    const pts: V3[] = [];
    for (const s of [-1, 1]) pts.push([1.0, 0.4, s * 0.19], [1.0, 0.75, s * 0.19], [0.985, 0.79, s * 0.15], [0.32, 0.4, s * 0.262], [0.32, 0.79, s * 0.262], [0.32, 0.85, s * 0.19]);
    convex(b, pts, PLATE);
    // nariz: a chapa de baixo em cunha, com a tampa da manivela
    convex(
      b,
      [-1, 1].flatMap((s): V3[] => [
        [1.0, 0.402, s * 0.19],
        [1.03, 0.385, s * 0.185],
        [1.03, 0.29, s * 0.18],
        [0.99, 0.235, s * 0.17],
        [0.7, 0.3, s * 0.18],
        [0.7, 0.402, s * 0.19],
      ]),
      PLATE,
    );
    box(b, 0.012, 0.05, 0.045, BARE, [1.033, 0.34, 0]);
    rivets(b, [1.032, 0.31, -0.15], [1.032, 0.31, 0.15], 4, [1, 0, 0]);
    for (const s of [-1, 1]) rivets(b, [1.0, 0.45, s * 0.165], [1.0, 0.72, s * 0.165], 3, [1, 0, 0], 0.016);
    rivets(b, [1.0, 0.43, -0.07], [1.0, 0.43, 0.07], 2, [1, 0, 0], 0.016);
    // junta do meio e as laterais: friso da tampa, fechos e a dobradiça com a cabine
    box(b, 0.66, 0.012, 0.016, HARD, [0.655, 0.826, 0], [0, 0, -0.09]);
    for (const s of [-1, 1]) {
      const yaw = s * Math.atan2(0.072, 0.68);
      box(b, 0.66, 0.012, 0.012, HARD, [0.66, 0.64, s * 0.229], [0, yaw, 0]);
      for (const x of [0.84, 0.5]) box(b, 0.035, 0.05, 0.018, HARD, [x, 0.64, s * (0.21 + (0.92 - x) * 0.1)], [0, yaw, 0]);
      rivets(b, [0.94, 0.7, s * 0.198], [0.42, 0.72, s * 0.253], 4, [0.1, 0, s]);
      rivets(b, [0.94, 0.46, s * 0.198], [0.42, 0.46, s * 0.253], 3, [0.1, 0, s]);
    }
  }
  // cabine: a rampa do para-brisa, as laterais retas e as costas redondas, numa chapa só
  convex(b, [...cabRing(CAB.y0, 0.36, 0.26, 0.24, CAB.r), ...cabRing(0.84, 0.36, 0.25, 0.2, CAB.r), ...cabRing(CAB.y1, 0.0, 0.17, -0.07, CAB.r - 0.012)], PLATE);
  cyl(b, TURRET_R + 0.012, TURRET_R + 0.012, 0.016, HARD, [TURRET_PIVOT[0], CAB.y1 + 0.004, 0], undefined, 14);
  {
    // para-brisa: a fresta do motorista na rampa e a tampa erguida por dois braços
    const ang = Math.atan2(CAB.y1 - 0.84, -0.36);
    const nx = Math.sin(ang);
    const ny = -Math.cos(ang);
    const on = (t: number, up: number): [number, number] => [0.36 - 0.36 * t + nx * up, 0.84 + (CAB.y1 - 0.84) * t + ny * up];
    const [vx, vy] = on(0.74, 0.002);
    box(b, 0.085, 0.012, 0.25, VOID, [vx, vy, 0], [0, 0, ang - Math.PI]);
    const [fx, fy] = on(0.86, 0.045);
    box(b, 0.1, 0.012, 0.28, PLATE, [fx, fy, 0], [0, 0, ang - Math.PI + 0.42]);
    for (const s of [-1, 1]) box(b, 0.012, 0.05, 0.012, IRON_DK, [vx + 0.012, vy + 0.028, s * 0.125]);
    const [wx, wy] = on(0.4, 0.004);
    box(b, 0.012, 0.012, 0.36, HARD, [wx, wy, 0], [0, 0, ang]);
    for (const t of [0.12, 0.52]) {
      const [rx, ry] = on(t, 0);
      for (const s of [-1, 1]) rivets(b, [rx, ry, s * 0.15], [rx, ry, s * 0.15], 1, [nx, ny, 0]);
    }
  }
  for (const s of [-1, 1]) {
    const z = s * CAB.r;
    // janela lateral com a aba
    box(b, 0.13, 0.062, 0.012, VOID, [0.0, 0.93, z - s * 0.003]);
    box(b, 0.17, 0.012, 0.055, PLATE, [0.0, 0.978, z + s * 0.016], [s * 0.45, 0, 0]);
    // porta: a chapa sobreposta, as duas dobradiças e a maçaneta
    box(b, 0.25, 0.3, 0.014, PLATE, [-0.02, 0.68, z + s * 0.004]);
    for (const y of [0.8, 0.56]) box(b, 0.09, 0.026, 0.014, HARD, [0.11, y, z + s * 0.014]);
    box(b, 0.022, 0.045, 0.016, HARD, [-0.12, 0.7, z + s * 0.015]);
    // costuras de rebites: em volta da porta, na emenda das costas e na bainha
    rivets(b, [0.2, 0.5, z], [0.2, 0.8, z], 4, [0, 0, s]);
    rivets(b, [-0.18, 0.5, z], [-0.18, 1.0, z], 5, [0, 0, s]);
    rivets(b, [0.14, 0.462, z], [-0.24, 0.462, z], 4, [0, 0, s]);
    rivets(b, [-0.09, 1.045, s * (CAB.r - 0.009)], [-0.24, 1.045, s * (CAB.r - 0.009)], 2, [0, 0, s]);
    box(b, 0.012, 0.6, 0.008, HARD, [-0.245, 0.75, z - s * 0.001]);
    // quina entre o capô e a cabine
    box(b, 0.016, 0.38, 0.016, HARD, [0.335, 0.62, s * 0.27]);
    // cor da nação: faixa lisa na lateral, onde a referência traz o letreiro
    hull.accent.box(0.4, 0.085, 0.006, '#ffffff', [-0.015, 0.68, z + s * 0.0125]);
  }
  for (let k = 1; k < 7; k++) {
    // costas redondas: rebites em cima e embaixo
    const a = Math.PI / 2 + (k / 7) * Math.PI;
    const n: V3 = [Math.cos(a), 0, Math.sin(a)];
    for (const y of [0.9, 1.04]) rivet(b, [CAB.back + n[0] * (CAB.r - 0.006), y, n[2] * (CAB.r - 0.006)], n);
  }
  // guincho e o cilindro de ar atrás da cabine, do lado esquerdo
  cyl(b, 0.07, 0.07, 0.03, HARD, [-0.63, 0.88, -0.2], ALONG_X, 9);
  cyl(b, 0.045, 0.05, 0.12, IRON, [-0.7, 0.89, -0.2], ALONG_X, 8);
  cyl(b, 0.024, 0.024, 0.14, IRON_DK, [-0.68, 0.8, -0.22], ALONG_X, 6);
  // caçamba: fundo, quatro tábuas chapeadas e o baú de baixo
  {
    const x0 = -0.6;
    const x1 = -1.24;
    const xm = (x0 + x1) / 2;
    const zw = 0.36;
    box(b, x0 - x1, 0.022, zw * 2, HARD, [xm, 0.715, 0]);
    for (const s of [-1, 1]) {
      box(b, x0 - x1, 0.115, 0.022, PLATE, [xm, 0.775, s * zw]);
      box(b, x0 - x1 + 0.02, 0.014, 0.036, HARD, [xm, 0.837, s * zw]);
      rivets(b, [-0.66, 0.745, s * (zw + 0.011)], [-1.19, 0.745, s * (zw + 0.011)], 5, [0, 0, s], 0.011);
      // mão-francesa e a perna de trás
      box(b, 0.16, 0.022, 0.022, HARD, [-1.17, 0.645, s * 0.33], [0, 0, -0.95]);
      box(b, 0.024, 0.2, 0.024, HARD, [-1.13, 0.47, s * 0.2]);
    }
    box(b, 0.022, 0.115, zw * 2, PLATE, [x1, 0.775, 0]);
    box(b, 0.036, 0.014, zw * 2 + 0.02, HARD, [x1, 0.837, 0]);
    box(b, 0.022, 0.115, zw * 2, PLATE, [x0, 0.775, 0]);
    // baú sob o assoalho, com o vão da roda
    for (const s of [-1, 1])
      prism(
        b,
        [
          [-0.62, 0.705],
          [-0.62, 0.58],
          [-0.7, 0.565],
          [-0.98, 0.565],
          [-1.12, 0.6],
          [-1.12, 0.705],
        ],
        s * 0.1,
        s * 0.33,
        PLATE,
      );
    // carga: caixa de munição, lata e a lona enrolada
    crate(b, 0.2, 0.1, 0.17, 0.012, BARE, [-0.98, 0.776, 0.2]);
    box(b, 0.21, 0.014, 0.03, HARD, [-0.98, 0.8, 0.2]);
    crate(b, 0.13, 0.12, 0.12, 0.012, HARD, [-0.78, 0.785, 0.22]);
    cyl(b, 0.05, 0.05, 0.5, BARE, [-1.17, 0.78, 0], ALONG_Z, 8);
    cyl(b, 0.056, 0.056, 0.06, HARD, [-1.0, 0.75, -0.18], undefined, 8);
  }
  // mastro atrás da torre
  cyl(b, 0.012, 0.014, 0.26, DARK, [-0.6, 1.14, 0.12], undefined, 5);
  cyl(b, 0.007, 0.007, 0.3, DARK, [-0.6, 1.42, 0.12], undefined, 4);
  box(b, 0.022, 0.02, 0.022, HARD, [-0.6, 1.57, 0.12]);
  box(b, 0.05, 0.03, 0.04, HARD, [-0.585, 1.03, 0.115]);
  // cor da nação de cima: faixa atravessada no capô
  const stripe = new PartBuilder();
  for (const s of [-1, 0, 1]) stripe.box(0.1, 0.006, s ? 0.083 : 0.35, '#ffffff', [0.5, s ? 0.806 : 0.836, s * 0.213], [s * 0.72, 0, -0.085]);
  hull.accent.merge(stripe.build(), ID);
  return finish1917(hull.build(), GREEN);
}

// ------------------------------------------------------------------ torre

function buildTurret(): ModelLayers {
  const t = layers();
  const b = t.body;
  const N = 14;
  const H = 0.265;
  const ring = (r: number, y: number): V3[] => Array.from({ length: N }, (_, k): V3 => [Math.cos(((k + 0.5) / N) * Math.PI * 2) * r, y, Math.sin(((k + 0.5) / N) * Math.PI * 2) * r]);
  convex(b, [...ring(TURRET_R, 0), ...ring(TURRET_R, H)], PLATE);
  convex(b, [...ring(TURRET_R - 0.002, H - 0.002), ...ring(TURRET_R - 0.12, H + 0.026)], PLATE);
  // alçapão do teto
  crate(b, 0.17, 0.02, 0.19, 0.008, BARE, [-0.04, H + 0.034, 0]);
  box(b, 0.03, 0.02, 0.05, HARD, [-0.11, H + 0.048, 0]);
  const inr = TURRET_R * Math.cos(Math.PI / N);
  for (let k = 0; k < N; k++) {
    // rebites no alto e no pé de cada chapa, e uma costura em pé a cada três
    const a = (k / N) * Math.PI * 2;
    const n: V3 = [Math.cos(a), 0, Math.sin(a)];
    if (k !== 0) for (const y of [0.028, H - 0.028]) rivet(b, [n[0] * inr, y, n[2] * inr], n);
    if (k % 3 === 2) for (const y of [0.1, 0.17]) rivet(b, [n[0] * inr, y, n[2] * inr], n);
  }
  // moldura do canhão: chapa, o vão e o berço
  box(b, 0.024, 0.19, 0.2, PLATE, [inr + 0.004, 0.142, 0]);
  box(b, 0.012, 0.13, 0.125, VOID, [inr + 0.013, 0.142, 0]);
  for (const s of [-1, 1]) for (const y of [0.065, 0.22]) rivet(b, [inr + 0.016, y, s * 0.083], [1, 0, 0], 0.01);
  // porta das costas com as dobradiças
  box(b, 0.014, 0.19, 0.125, BARE, [-inr - 0.004, 0.135, 0]);
  for (const y of [0.075, 0.195]) box(b, 0.018, 0.026, 0.05, HARD, [-inr - 0.012, y, 0.06]);
  // cor da nação: anel no teto (o que se lê na câmera do jogo)
  t.accent.add(new THREE.CylinderGeometry(TURRET_R - 0.105, TURRET_R + 0.002, 0.026, N, 1, true, Math.PI / N), '#ffffff', { pos: [0, H + 0.0155, 0] });
  return finish1917(t.build(), GREEN);
}

/** Metralhadora pesada com a camisa de água: tubo grosso, o anel da boca e o berço. */
function buildGun(): ModelLayers {
  const l = layers();
  const g = l.body;
  const L = GUN_LEN;
  lathe(
    g,
    [
      [-0.04, 0],
      [-0.04, 0.036],
      [0.07, 0.036],
      [0.075, 0.03],
      [L - 0.055, 0.027],
      [L - 0.05, 0.036],
      [L, 0.036],
      [L, 0.017],
    ],
    DARK,
    [0, 0, 0],
    10,
  );
  bore(g, L, 0.017, 0.06, 7);
  crate(g, 0.07, 0.075, 0.075, 0.012, HARD, [0.035, -0.035, 0]);
  box(g, 0.014, 0.02, 0.01, DARK, [L - 0.02, 0.044, 0]);
  return finish1917(l.build());
}

// ------------------------------------------------------------------ montagem

export function delaunayBelleville(): PilotVehicle {
  return {
    hull: buildHull(),
    turret: buildTurret(),
    turretPivot: [...TURRET_PIVOT],
    muzzle: [GUN_PIVOT[0] + GUN_LEN + 0.01, GUN_PIVOT[1], 0],
    guns: [{ layers: buildGun(), pivot: [...GUN_PIVOT], elev: 0, muzzle: [GUN_LEN + 0.01, 0, 0], recoil: 0.04 }],
    turretSlew: 2.6,
    shot: 'autocannon',
    gear: {
      motion: {
        treads: null,
        wheels: [1, -1].map((s) => ({ geo: wheel(s), at: [WHEEL.front, WHEEL.rear].map((x): V3 => [x, WHEEL.r, s * WHEEL.z]), r: WHEEL.r, kind: 'tire' as const })),
      },
    },
  };
}
