import * as THREE from 'three';
import { layers, modelDetail, type PartBuilder } from './kit.ts';
import { done, navLights, type ShipModel } from './naval.ts';
import { deckPaint, hullPaint, steel, type V3 } from './navalKit.ts';
import { box, cyl } from './soldierPrims.ts';

/**
 * Submarino da Segunda Grande Guerra: U-boat Tipo XXI (25/12, `docs/VEICULOS_EPOCA.md`), pelo desenho e pela foto que o
 * responsável pelo projeto mandou (o U-3008). O mesmo barco para todos os países; só a cor da nação muda, e o número da
 * torre não entra.
 *
 * O contrário do U-35: um casco feito para andar submerso, liso, sem canhão e sem nada solto no convés. O que o faz ser
 * reconhecido, em ordem:
 * - a torre fechada, comprida e fina: a frente em pé e as costas descendo numa curva;
 * - o casco de costado inclinado, mais largo na linha d'água do que no convés, com a fila de rasgos de alagamento;
 * - a proa cheia, arredondada de perfil, e a popa que se afina até a ponta;
 * - o convés estreito e corrido, sem canhão, sem mastro deitado e sem cabos.
 *
 * Referencial: proa = +x, linha d'água em y = 0. O casco é uma malha de seções próprias (`loft`), porque o perfil não é
 * nem de navio (`shipHull`) nem de revolução (`hullLathe`).
 */

const SIDE = hullPaint('#7c868b');
const LOWER = hullPaint('#6a7378');
const KEEL = hullPaint('#4a4f53');
const DECK = deckPaint('#555b5c');
const TOWER = hullPaint('#848e93');
const TRIM = steel('#565c60');
const DARK = steel('#3a3e42');
const RECESS = hullPaint('#1d2022');
const BRASS = steel('#9a7a3c');
const WHITE = '#ffffff';

const LEN = 4.05;
const HALF = LEN / 2;
/** Altura do convés, calado e meia boca. */
const TOP = 0.165;
const DRAFT = 0.27;
const BEAM = 0.235;
/** A torre: da frente em pé à ponta de trás. */
const SAIL = { front: 0.42, back: -0.42, h: 0.31, half: 0.088 };

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** Linhas do casco em x: convés, quilha, meia boca e meia largura do convés. */
function lines(x: number): { top: number; keel: number; beam: number; deck: number } {
  const u = x / HALF; // −1 popa, +1 proa
  // em planta: a parte cheia um pouco à frente do meio, afinando mais comprido para a popa
  const t = u > 0.08 ? (u - 0.08) / 0.92 : (0.08 - u) / 1.08;
  const plan = u > 0.08 ? Math.pow(1 - Math.pow(t, 2.5), 0.9) : 1 - Math.pow(t, 2.15);
  const beam = Math.max(0.012, BEAM * plan);
  // perfil da proa: um quarto de elipse do fundo até o convés, que só cai no fim
  const bow = clamp01((x - (HALF - 0.52)) / 0.52);
  const nose = clamp01((x - (HALF - 0.1)) / 0.1);
  // popa: o convés desce devagar e o fundo sobe até a ponta do leme
  const aft = clamp01((-0.95 - x) / (HALF - 0.95));
  const top = TOP - 0.05 * nose * nose - 0.125 * Math.pow(aft, 2.4);
  const low = -DRAFT * Math.sqrt(Math.max(0, 1 - Math.pow(bow, 2.4)));
  const keel = Math.min(low + (bow > 0 ? 0.045 * bow ** 3 : 0) + 0.12 * Math.pow(aft, 1.6), top - 0.02);
  return { top, keel, beam, deck: Math.min(beam * 0.8, 0.108 * Math.pow(plan, 0.75) + 0.006) };
}

/** Meia seção da quilha à borda do convés; as linhas 3 e 4 cercam a linha d'água. */
function section(x: number): V3[] {
  const { top, keel, beam, deck } = lines(x);
  const y = (n: number, k: number) => Math.max(n, keel + (top - keel) * k);
  const taper = beam - deck;
  return [
    [x, keel, 0],
    [x, y(keel * 0.86, 0.05), beam * 0.46],
    [x, y(keel * 0.5, 0.18), beam * 0.86],
    [x, y(-0.035, 0.36), beam],
    [x, y(0.022, 0.52), beam * 0.985],
    [x, y(top * 0.58, 0.72), beam - taper * 0.42],
    [x, y(top * 0.93, 0.93), deck + taper * 0.1],
    [x, top, deck],
  ];
}

/** Costado em (x, y) acima da linha d'água: meia boca e a inclinação da chapa (para assentar os rasgos). */
function sideAt(x: number, y: number): { z: number; lean: number } {
  const s = section(x);
  for (let r = 3; r < s.length - 1; r++) {
    const [, y0, z0] = s[r]!;
    const [, y1, z1] = s[r + 1]!;
    if (y <= y1 || r === s.length - 2) {
      const t = clamp01((y - y0) / (y1 - y0 || 1));
      return { z: z0 + (z1 - z0) * t, lean: Math.atan2(z0 - z1, y1 - y0) };
    }
  }
  return { z: s.at(-1)![2], lean: 0 };
}

/** Malha de seções: normais lisas ao longo do casco inteiro, separada em faixas de cor (`bands`: cor de cada fileira). */
function loft(b: PartBuilder, secs: V3[][], bands: string[]): void {
  const n = secs.length;
  const m = secs[0]!.length;
  for (const side of [1, -1]) {
    const pos: number[] = [];
    for (const s of secs) for (const [x, y, z] of s) pos.push(x, y, z * side);
    const idx: number[] = [];
    const rows: number[][] = bands.map(() => []);
    for (let i = 0; i < n - 1; i++)
      for (let r = 0; r < m - 1; r++) {
        const p = i * m + r;
        const quad = side > 0 ? [p, p + m, p + m + 1, p, p + m + 1, p + 1] : [p, p + m + 1, p + m, p, p + 1, p + m + 1];
        idx.push(...quad);
        rows[r]!.push(...quad);
      }
    const whole = new THREE.BufferGeometry();
    whole.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    whole.setIndex(idx);
    whole.computeVertexNormals();
    const byColor = new Map<string, number[]>();
    bands.forEach((c, r) => byColor.set(c, [...(byColor.get(c) ?? []), ...rows[r]!]));
    for (const [color, ids] of byColor) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', whole.getAttribute('position').clone());
      g.setAttribute('normal', whole.getAttribute('normal').clone());
      g.setIndex(ids);
      b.add(g, color);
    }
    whole.dispose();
  }
}

/** Fecha a ponta da malha, de bordo a bordo (`dir` = para onde a face olha em x). */
function endCap(b: PartBuilder, sec: V3[], dir: 1 | -1, bands: string[]): void {
  for (let r = 0; r < sec.length - 1; r++) {
    const [x0, y0, z0] = sec[r]!;
    const [x1, y1, z1] = sec[r + 1]!;
    const quad: V3[] = [
      [x0, y0, z0],
      [x0, y0, -z0],
      [x1, y1, -z1],
      [x1, y1, z1],
    ];
    if (dir < 0) quad.reverse();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => quad[i]!), 3));
    g.computeVertexNormals();
    b.add(g, bands[r]!);
  }
}

/** Faixa plana entre as duas bordas, seção a seção (convés, teto da torre). */
function capStrip(b: PartBuilder, edge: V3[], color: string, lift = 0): void {
  const pos: number[] = [];
  for (let i = 0; i < edge.length - 1; i++) {
    const [xa, ya, za] = edge[i]!;
    const [xb, yb, zb] = edge[i + 1]!;
    pos.push(xa, ya + lift, -za, xa, ya + lift, za, xb, yb + lift, zb, xa, ya + lift, -za, xb, yb + lift, zb, xb, yb + lift, -zb);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  b.add(g, color);
}

/** Rasgo de alagamento no costado, dos dois bordos, deitado na inclinação da chapa. */
function slot(b: PartBuilder, x: number, y: number, len: number, h: number, color: string = RECESS, out = 0.002): void {
  const a = sideAt(x - len / 2, y);
  const c = sideAt(x + len / 2, y);
  const yaw = Math.atan2(c.z - a.z, len);
  for (const s of [1, -1]) box(b, len, h, 0.008, color, [x, y, s * ((a.z + c.z) / 2 + out)], [-s * a.lean, -s * yaw, 0]);
}

// ------------------------------------------------------------------ torre

/** Altura do teto da torre em x: reta na frente e caindo em curva para trás, até o convés. */
function sailTop(x: number): number {
  const t = clamp01((-0.06 - x) / (-0.06 - SAIL.back));
  const nose = clamp01((x - (SAIL.front - 0.06)) / 0.06);
  return SAIL.h * (1 - Math.pow(t, 1.9)) - 0.018 * nose * nose;
}
/** Meia largura da torre em x: ogiva curta na frente, cauda comprida. */
function sailHalf(x: number): number {
  const mid = 0.12;
  const t = x > mid ? (x - mid) / (SAIL.front - mid) : (mid - x) / (mid - SAIL.back);
  return Math.max(0.006, SAIL.half * Math.sqrt(Math.max(0, 1 - Math.pow(t, x > mid ? 2.6 : 2))));
}

function buildSail(b: PartBuilder, a: PartBuilder): void {
  const n = modelDetail() === 'standard' ? 16 : 26;
  const xs = Array.from({ length: n + 1 }, (_, i) => {
    const s = 0.5 - 0.5 * Math.cos((Math.PI * i) / n);
    return SAIL.back + (SAIL.front - SAIL.back) * s;
  });
  const base = TOP - 0.012;
  const sec = xs.map((x): V3[] => {
    const h = Math.max(0.004, sailTop(x)) + 0.012;
    const w = sailHalf(x);
    return [
      [x, base, w * 1.05],
      [x, base + h * 0.5, w],
      [x, base + h * 0.93, w * 0.93],
      [x, base + h, w * 0.8],
    ];
  });
  const skin = [TOWER, TOWER, TOWER];
  loft(b, sec, skin);
  endCap(b, sec.at(-1)!, 1, skin);
  endCap(b, sec[0]!, -1, skin);
  capStrip(
    b,
    sec.map((s) => s[3]!),
    TOWER,
  );
  const top = TOP + SAIL.h;
  // as duas torretas embutidas, na frente e atrás da ponte: cúpulas baixas, rentes ao teto
  for (const [x, r, y] of [
    [0.3, 0.052, top - 0.004],
    [-0.12, 0.05, TOP + sailTop(-0.12) - 0.004],
  ] as const) {
    b.add(new THREE.SphereGeometry(r, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), TOWER, { pos: [x, y, 0], scale: [1.1, 0.72, 1] });
    box(b, 0.05, 0.02, 0.05, RECESS, [x + (x > 0 ? r : -r) * 0.72, y + 0.018, 0]);
  }
  // ponte: o poço aberto no teto, com quem está de quarto
  box(b, 0.17, 0.012, 0.115, RECESS, [0.13, top + 0.001, 0]);
  for (const s of [1, -1]) box(b, 0.18, 0.024, 0.01, TOWER, [0.13, top + 0.008, s * 0.06]);
  box(b, 0.012, 0.045, 0.12, TOWER, [0.222, top + 0.016, 0], [0, 0, -0.25]);
  // periscópios, o tubo de respiro e a antena redonda: quatro peças de alturas diferentes, sem cabos
  for (const [x, z, h, r] of [
    [0.055, 0, 0.27, 0.0125],
    [0.0, 0, 0.2, 0.0145],
  ] as const) {
    cyl(b, r * 1.7, r * 1.9, 0.07, TRIM, [x, top + 0.025, z], undefined, 8);
    cyl(b, r, r, h, DARK, [x, top + h / 2, z], undefined, 7);
    box(b, 0.03, 0.034, 0.026, DARK, [x + 0.005, top + h, z]);
  }
  cyl(b, 0.02, 0.022, 0.13, TRIM, [-0.055, top + 0.045, 0.012], undefined, 8);
  box(b, 0.055, 0.032, 0.046, TRIM, [-0.062, top + 0.115, 0.012]);
  // porta na lateral e a fresta no pé da torre
  for (const s of [1, -1]) {
    box(b, 0.055, 0.12, 0.008, RECESS, [0.2, TOP + 0.085, s * (sailHalf(0.2) + 0.002)], [0, s * 0.06, 0]);
    // cor da nação: um painel de cada lado, onde ia o número
    const x = 0.02;
    a.add(new THREE.BoxGeometry(0.2, 0.13, 0.008), WHITE, { pos: [x, TOP + 0.175, s * (sailHalf(x) * 0.985 + 0.0015)], rot: [s * -0.03, s * -0.035, 0] });
  }
}

// ------------------------------------------------------------------ montagem

/** Hélice de três pás. */
function screw(b: PartBuilder, x: number, y: number, z: number): void {
  cyl(b, 0.012, 0.02, 0.07, BRASS, [x, y, z], [0, 0, Math.PI / 2], 7);
  for (let i = 0; i < 3; i++) {
    const t = (i / 3) * Math.PI * 2 + 0.4;
    box(b, 0.012, 0.08, 0.045, BRASS, [x, y + Math.cos(t) * 0.046, z + Math.sin(t) * 0.046], [t, 0.45, 0]);
  }
}

export function typeXXI(): ShipModel {
  const l = layers();
  const { body: b, accent: a } = l;
  const n = modelDetail() === 'standard' ? 34 : modelDetail() === 'ultra' ? 48 : 64;
  // mais seções nas pontas, onde a forma muda
  const xs = Array.from({ length: n + 1 }, (_, i) => -HALF * Math.cos((Math.PI * i) / n));
  const secs = xs.map(section);
  const skin = [KEEL, KEEL, KEEL, LOWER, SIDE, SIDE, SIDE];
  loft(b, secs, skin);
  endCap(b, secs.at(-1)!, 1, skin);
  endCap(b, secs[0]!, -1, skin);
  capStrip(
    b,
    secs.map((s) => s.at(-1)!),
    DECK,
  );

  // rasgos de alagamento: a fila comprida a meia altura, o par grande da proa e os miúdos das pontas
  for (let i = 0; i < 11; i++) slot(b, -0.86 + i * 0.152, 0.098, 0.12, 0.017);
  for (let i = 0; i < 4; i++) slot(b, -1.2 + i * 0.05, 0.085, 0.032, 0.02);
  slot(b, 1.4, 0.118, 0.15, 0.018);
  slot(b, 1.31, 0.076, 0.07, 0.018);
  for (let i = 0; i < 4; i++) slot(b, 1.72 + i * 0.045, 0.112, 0.018, 0.014);

  // convés: a passadeira do meio, escotilhas rentes, cunhos e as boias de socorro
  const y = (x: number) => lines(x).top;
  for (const [x0, x1] of [
    [0.48, 1.62],
    [-1.3, -0.46],
  ] as const) {
    const k = 6;
    for (let i = 0; i < k; i++) {
      const p = x0 + ((x1 - x0) * i) / k;
      const q = p + (x1 - x0) / k - 0.012;
      box(b, q - p, 0.007, Math.min(0.085, lines((p + q) / 2).deck * 1.05), TRIM, [(p + q) / 2, (y(p) + y(q)) / 2 + 0.003, 0], [0, 0, Math.atan2(y(q) - y(p), q - p)]);
    }
  }
  for (const x of [0.92, -0.78]) cyl(b, 0.034, 0.038, 0.016, DARK, [x, y(x) + 0.009, 0], undefined, 10);
  for (const x of [1.5, 0.6, -0.6, -1.25]) for (const s of [1, -1]) cyl(b, 0.01, 0.012, 0.03, DARK, [x, y(x) + 0.014, s * lines(x).deck * 0.72], undefined, 6);

  buildSail(b, a);

  // popa: lemes de profundidade em planta de flecha, os dois eixos com as hélices e o leme na ponta
  for (const s of [1, -1]) {
    const fin = new THREE.BufferGeometry();
    const f: V3[] = [
      [-1.36, -0.07, s * 0.06],
      [-1.56, -0.07, s * 0.225],
      [-1.68, -0.07, s * 0.225],
      [-1.7, -0.07, s * 0.02],
    ];
    const pos: number[] = [];
    for (const [d, flip] of [
      [0.008, s < 0],
      [-0.008, s > 0],
    ] as const)
      for (const t of [
        [0, 1, 2],
        [0, 2, 3],
      ]) {
        const o = flip ? t : [t[0]!, t[2]!, t[1]!];
        for (const i of o) pos.push(f[i]![0], f[i]![1] + d, f[i]![2]);
      }
    fin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    fin.computeVertexNormals();
    b.add(fin, LOWER);
    box(b, 0.11, 0.016, 0.17, SIDE, [-1.8, -0.07, s * 0.1]);
    cyl(b, 0.012, 0.012, 0.3, TRIM, [-1.6, -0.13, s * 0.115], [0, 0, Math.PI / 2], 6);
    screw(b, -1.76, -0.13, s * 0.115);
    // lemes da proa, recolhidos rente ao casco
    slot(b, 1.42, 0.03, 0.11, 0.022, LOWER, 0.004);
    // tubos de torpedo: três portas de cada lado da proa
    for (let k = 0; k < 3; k++)
      cyl(b, 0.024, 0.024, 0.02, RECESS, [HALF - 0.17 - k * 0.012, -0.03 - k * 0.058, s * (lines(HALF - 0.17).beam * (0.88 - k * 0.12))], [0, s * 0.45, Math.PI / 2], 8);
  }
  box(b, 0.12, 0.15, 0.018, LOWER, [-HALF + 0.06, -0.07, 0]);

  // cor da nação no convés: uma cinta atrás da torre e outra na proa
  for (const [x, w] of [
    [-1.02, 0.12],
    [1.2, 0.12],
  ] as const)
    box(a, w, 0.008, lines(x).deck * 1.94, WHITE, [x, y(x) + 0.008, 0], [0, 0, Math.atan2(y(x + 0.05) - y(x - 0.05), 0.1)]);

  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [HALF, 0, 0],
    navLights: navLights([-0.055, TOP + SAIL.h + 0.15, 0.012], 0.2, TOP + 0.24, 0.092, [-HALF + 0.35, y(-HALF + 0.35) + 0.04, 0]),
  };
}
