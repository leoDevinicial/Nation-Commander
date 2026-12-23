import type { BuildingModel } from './buildingModels.ts';
import { bar, hipRoof, keg, truck } from './epochBarracks.ts';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';

/**
 * Porto da Grande Guerra (23/12, pela imagem de exemplo do responsável, `docs/ARQUITETURA_EPOCA.md`): o mesmo para todos os
 * países, no terreno de 4×4 células, com a água do lado +z (o jogo gira o prédio para a margem). Cais de pedra com
 * trilho, armazéns, guindastes de pórtico e farol na ponta. 1914: tijolo e um guindaste a vapor. 1939: concreto e dois
 * guindastes elétricos. O navio atracado da imagem fica de fora: no jogo, os navios são de verdade.
 */
type V3 = [number, number, number];

/** Caixote com uma cinta só (mais leve que o da fábrica: o porto tem muitos). */
function crate(b: PartBuilder, x: number, z: number, s: number, y: number, turn: number): void {
  b.box(s, s * 0.82, s * 0.86, '#8a6a4a', [x, y + s * 0.41, z], [0, turn, 0]);
  b.box(s + 0.02, s * 0.12, s * 0.86 + 0.02, '#594433', [x, y + s * 0.44, z], [0, turn, 0]);
}

const Y = 0.18;
const IRON = '#45463f';
const STEEL = '#53575a';
const TIMBER = '#5d4937';
const DARK = '#2a2723';

const LOOK = {
  1: { yard: '#96897a', edge: '#aea18a', wall: '#a0644a', trim: '#c2b08c', door: '#66513d', roof: '#6d6a63', seam: '#514e49', crane: '#4d4c46', rise: 0.3, up: 0 },
  2: { yard: '#a09a8c', edge: '#b8b09c', wall: '#b9ad92', trim: '#d0c6ac', door: '#5b5f5e', roof: '#64686a', seam: '#4b4e50', crane: '#4a5053', rise: 0.28, up: 0.08 },
} as const;
type Look = (typeof LOOK)[1 | 2];

/** Armazém com a cumeeira ao longo de x, lanternim no alto e portas grandes para o cais (+z). */
function shed(b: PartBuilder, g: PartBuilder, a: PartBuilder, L: Look, x: number, z: number, w: number, dep: number, wall: number, doors: number, vent: boolean): void {
  const top = Y + wall;
  const rise = L.rise * (dep / 1.0);
  b.box(w + 0.05, 0.1, dep + 0.05, '#77716a', [x, Y + 0.05, z]);
  b.box(w, wall, dep, L.wall, [x, Y + wall / 2, z]);
  b.gable(w, dep, rise, L.wall, [x, top, z]);
  const ang = Math.atan2(rise, dep / 2);
  const slope = Math.hypot(rise, dep / 2);
  const seams = Math.round(w / 0.3);
  for (const s of [-1, 1]) {
    const at = (up: number, dx = 0): V3 => [x + dx, top + rise / 2 - 0.012 + Math.cos(ang) * up, z + s * (dep / 4 + 0.03) + s * Math.sin(ang) * up];
    b.box(w + 0.12, 0.035, slope + 0.1, L.roof, at(0.02), [s * ang, 0, 0]);
    for (let i = 0; i < seams; i++) b.box(0.018, 0.014, slope + 0.08, L.seam, at(0.043, (i + 0.5) * (w / seams) - w / 2), [s * ang, 0, 0]);
  }
  if (vent) {
    // lanternim: a segunda água, mais alta, da imagem
    const vy = top + rise;
    b.box(w * 0.86, 0.12, dep * 0.26, L.trim, [x, vy, z]);
    for (const s of [-1, 1]) {
      g.box(w * 0.78, 0.05, 0.012, '#ffffff', [x, vy + 0.02, z + s * (dep * 0.13 + 0.004)]);
      b.box(w * 0.9, 0.03, dep * 0.19, L.roof, [x, vy + 0.095, z + s * dep * 0.082], [s * ang, 0, 0]);
    }
    b.box(w * 0.92, 0.03, 0.04, L.seam, [x, vy + 0.13, z]);
  } else b.box(w + 0.14, 0.04, 0.06, L.seam, [x, top + rise + 0.03, z]);
  // faixa da nação sob o beiral, dos dois lados
  for (const s of [-1, 1]) a.box(w + 0.012, 0.06, 0.02, '#ffffff', [x, top - 0.07, z + s * (dep / 2 + 0.006)]);
  // pilares, portas e janelas
  const bays = doors * 2 + 1;
  for (let i = 0; i <= bays; i++) b.box(0.045, wall - 0.1, 0.03, L.trim, [x - w / 2 + (i * w) / bays, Y + (wall - 0.1) / 2, z + dep / 2 + 0.008]);
  const bw = (w / bays) * 0.72;
  for (let i = 0; i < bays; i++) {
    const wx = x - w / 2 + ((i + 0.5) * w) / bays;
    for (const s of [-1, 1]) {
      const fz = z + s * (dep / 2 + 0.006);
      if (s < 0 && i % 2 === 1) continue;
      if (i % 2 === 1) {
        b.box(bw * 1.12, wall * 0.68, 0.02, L.trim, [wx, Y + wall * 0.34, fz]);
        b.box(bw * 0.94, wall * 0.6, 0.03, L.door, [wx, Y + wall * 0.3, fz]);
        b.box(0.014, wall * 0.6, 0.012, DARK, [wx, Y + wall * 0.3, fz + 0.014]);
      } else {
        b.box(bw * 0.92, 0.18, 0.02, L.trim, [wx, Y + wall * 0.52, fz]);
        g.box(bw * 0.76, 0.13, 0.02, '#ffffff', [wx, Y + wall * 0.52, fz + s * 0.005]);
        if (s > 0) b.box(0.012, 0.13, 0.01, L.trim, [wx, Y + wall * 0.52, fz + 0.018]);
      }
    }
  }
  for (const s of [-1, 1]) {
    b.box(0.02, wall * 0.66, dep * 0.36, L.trim, [x + s * (w / 2 + 0.004), Y + wall * 0.33, z]);
    b.box(0.03, wall * 0.6, dep * 0.3, L.door, [x + s * (w / 2 + 0.004), Y + wall * 0.3, z]);
  }
}

/** Guindaste de cais: pórtico de quatro pernas sobre o trilho, casa que gira e lança treliçada sobre a água. */
function crane(b: PartBuilder, a: PartBuilder, g: PartBuilder, L: Look, x: number, z: number, turn: number, steam: boolean): void {
  const h = 0.78;
  const foot = 0.33;
  const head = 0.19;
  const y0 = Y + 0.09;
  const leg = (sx: number, sz: number, t: number): V3 => [x + sx * (foot + (head - foot) * t), y0 + h * t, z + sz * (foot + (head - foot) * t)];
  const C4 = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  C4.forEach(([sx, sz], i) => {
    const [nx, nz] = C4[(i + 1) % 4]!;
    bar(b, leg(sx, sz, 0), leg(sx, sz, 1), 0.07, L.crane);
    b.box(0.17, 0.09, 0.1, DARK, [x + sx * foot, Y + 0.05, z + sz * foot]);
    // travas altas: por baixo passa o trem
    bar(b, leg(sx, sz, 0.62), leg(nx, nz, 0.62), 0.045, L.crane);
    bar(b, leg(sx, sz, 0.62), leg(nx, nz, 1), 0.03, STEEL);
  });
  const y = y0 + h;
  b.box(0.52, 0.07, 0.52, L.crane, [x, y + 0.02, z]);
  b.cyl(0.17, 0.2, 0.1, IRON, [x, y + 0.1, z], undefined, 12);
  // a partir daqui tudo gira com a casa: frente em (sin, cos)
  const [s, c] = [Math.sin(turn), Math.cos(turn)];
  const at = (side: number, up: number, front: number): V3 => [x + side * c + front * s, y + up, z - side * s + front * c];
  const rot: V3 = [0, turn, 0];
  b.box(0.4, 0.32, 0.5, STEEL, at(0, 0.31, -0.06), rot);
  b.box(0.44, 0.035, 0.54, L.seam, at(0, 0.485, -0.06), rot);
  a.box(0.408, 0.07, 0.508, '#ffffff', at(0, 0.41, -0.06), rot);
  g.box(0.24, 0.11, 0.02, '#ffffff', at(0.05, 0.3, 0.195), rot);
  for (const k of [-1, 1]) g.box(0.02, 0.11, 0.16, '#ffffff', at(k * 0.204, 0.28, 0.04), rot);
  b.box(0.36, 0.2, 0.14, IRON, at(0, 0.27, -0.37), rot); // contrapeso
  if (steam) {
    b.cyl(0.075, 0.075, 0.3, IRON, at(-0.1, 0.62, -0.18), undefined, 8);
    b.cyl(0.035, 0.045, 0.34, DARK, at(-0.1, 0.92, -0.18), undefined, 8);
  }
  // lança: quatro banzos que afinam até a ponta, com o zigue-zague
  const root = { up: 0.2, front: 0.2, w: 0.13, d: 0.1 };
  const reach = steam ? 1.0 : 1.12;
  const rise = steam ? 1.05 : 1.3;
  const chord = (sx: number, su: number, t: number): V3 => at(sx * root.w * (1 - t * 0.78), root.up + rise * t + su * root.d * (1 - t * 0.6), root.front + reach * t - su * root.d * (1 - t * 0.6));
  for (const sx of [-1, 1]) {
    for (const su of [-1, 1]) bar(b, chord(sx, su, 0), chord(sx, su, 1), 0.03, L.crane);
    for (let i = 0; i < 6; i++) bar(b, chord(sx, i % 2 ? 1 : -1, i / 6), chord(sx, i % 2 ? -1 : 1, (i + 1) / 6), 0.02, L.crane);
  }
  for (let i = 1; i < 4; i++) bar(b, chord(-1, 1, i / 4), chord(1, 1, i / 4), 0.018, L.crane);
  // cavalete, estais, polia, cabo e gancho
  const apex = at(0, 0.86, -0.14);
  for (const k of [-1, 1]) {
    bar(b, at(k * 0.16, 0.48, 0.08), apex, 0.035, L.crane);
    bar(b, at(k * 0.16, 0.48, -0.28), apex, 0.035, L.crane);
  }
  const tip = at(0, root.up + rise, root.front + reach + 0.02);
  bar(b, apex, tip, 0.014, DARK);
  b.cyl(0.07, 0.07, 0.05, DARK, tip, [0, turn, Math.PI / 2], 8);
  const hook: V3 = [tip[0], Y + 0.72, tip[2]];
  bar(b, tip, hook, 0.012, DARK);
  b.box(0.05, 0.09, 0.05, IRON, hook);
  b.box(0.22, 0.16, 0.18, '#8a6a4a', [hook[0], hook[1] - 0.2, hook[2]], rot);
  for (const k of [-1, 1]) bar(b, [hook[0], hook[1] - 0.03, hook[2]], [hook[0] + k * 0.1, hook[1] - 0.12, hook[2]], 0.01, DARK);
}

/** Farol na ponta do cais: base de pedra, torre branca que afina, varanda e a lanterna. Devolve o centro da lanterna. */
function lighthouse(b: PartBuilder, a: PartBuilder, g: PartBuilder, L: Look, x: number, z: number): V3 {
  b.box(0.6, 0.16, 0.6, L.edge, [x, Y + 0.08, z]);
  b.box(0.48, 0.14, 0.48, L.yard, [x, Y + 0.23, z]);
  const y = Y + 0.3;
  b.cyl(0.145, 0.215, 1.1, '#d8d0bc', [x, y + 0.55, z], undefined, 10);
  a.cyl(0.176, 0.187, 0.17, '#ffffff', [x, y + 0.6, z], undefined, 10);
  b.box(0.12, 0.24, 0.04, TIMBER, [x, y + 0.12, z - 0.2]);
  for (const k of [0.36, 0.86]) g.box(0.06, 0.09, 0.03, '#ffffff', [x, y + k, z + 0.215 - k * 0.055]);
  b.cyl(0.23, 0.17, 0.07, L.edge, [x, y + 1.13, z], undefined, 10);
  // guarda-corpo
  for (let i = 0; i < 8; i++) {
    const t = (i * Math.PI) / 4;
    const u = t + Math.PI / 4;
    bar(b, [x + Math.cos(t) * 0.21, y + 1.16, z + Math.sin(t) * 0.21], [x + Math.cos(t) * 0.21, y + 1.26, z + Math.sin(t) * 0.21], 0.014, DARK);
    bar(b, [x + Math.cos(t) * 0.21, y + 1.26, z + Math.sin(t) * 0.21], [x + Math.cos(u) * 0.21, y + 1.26, z + Math.sin(u) * 0.21], 0.013, DARK);
  }
  g.cyl(0.1, 0.1, 0.18, '#ffffff', [x, y + 1.26, z], undefined, 8);
  for (let i = 0; i < 8; i++)
    bar(
      b,
      [x + Math.cos((i * Math.PI) / 4) * 0.104, y + 1.17, z + Math.sin((i * Math.PI) / 4) * 0.104],
      [x + Math.cos((i * Math.PI) / 4) * 0.104, y + 1.35, z + Math.sin((i * Math.PI) / 4) * 0.104],
      0.016,
      DARK,
    );
  b.cyl(0.02, 0.15, 0.13, IRON, [x, y + 1.41, z], undefined, 8);
  b.cyl(0.012, 0.012, 0.12, DARK, [x, y + 1.52, z], undefined, 5);
  return [x, y + 1.26, z];
}

/** Vagão de carga: 0 plataforma com caixas, 1 fechado, 2 tanque. Eixo ao longo de x. */
function wagon(b: PartBuilder, x: number, z: number, kind: 0 | 1 | 2): void {
  const y = Y + 0.03;
  b.box(0.5, 0.045, 0.24, IRON, [x, y + 0.12, z]);
  for (const dx of [-0.15, 0.15]) for (const s of [-1, 1]) b.cyl(0.05, 0.05, 0.03, DARK, [x + dx, y + 0.05, z + s * 0.1], [Math.PI / 2, 0, 0], 6);
  if (kind === 1) {
    b.box(0.46, 0.24, 0.25, '#6e5a45', [x, y + 0.26, z]);
    b.box(0.5, 0.03, 0.29, '#55534d', [x, y + 0.39, z]);
    for (const s of [-1, 1]) b.box(0.14, 0.2, 0.02, TIMBER, [x, y + 0.25, z + s * 0.126]);
  } else if (kind === 2) {
    b.cyl(0.115, 0.115, 0.46, '#5f6462', [x, y + 0.26, z], [0, 0, Math.PI / 2], 10);
    b.cyl(0.04, 0.04, 0.06, IRON, [x, y + 0.39, z], undefined, 8);
  } else {
    b.box(0.46, 0.09, 0.24, '#75614a', [x, y + 0.18, z]);
    b.box(0.42, 0.05, 0.2, '#3a3733', [x, y + 0.235, z]);
  }
}

/** Locomotiva de manobra a vapor, de frente para +x. */
function engine(b: PartBuilder, a: PartBuilder, x: number, z: number): void {
  const y = Y + 0.03;
  b.box(0.56, 0.05, 0.24, DARK, [x, y + 0.12, z]);
  b.cyl(0.095, 0.095, 0.34, '#3f4441', [x + 0.09, y + 0.24, z], [0, 0, Math.PI / 2], 10);
  b.cyl(0.03, 0.04, 0.14, DARK, [x + 0.2, y + 0.38, z], undefined, 8);
  b.cyl(0.03, 0.03, 0.06, '#8d7644', [x + 0.05, y + 0.35, z], undefined, 8);
  b.box(0.18, 0.28, 0.24, '#3f4441', [x - 0.17, y + 0.28, z]);
  b.box(0.22, 0.03, 0.28, DARK, [x - 0.17, y + 0.435, z]);
  a.box(0.184, 0.05, 0.246, '#ffffff', [x - 0.17, y + 0.22, z]);
  for (const s of [-1, 1]) for (const dx of [-0.18, 0, 0.18]) b.cyl(0.06, 0.06, 0.03, '#5a4038', [x + dx, y + 0.06, z + s * 0.11], [Math.PI / 2, 0, 0], 6);
}

/**
 * Escala do modelo no jogo: a cena abaixo é montada num quadrado de ±`E` e ampliada para o terreno de 4×4 células
 * (8 unidades), o tamanho do porto na Grande Guerra (`EPOCH_SIZE`, `shared/sim/config.ts`).
 */
const SCALE = 1.6;
const E = 2.45;

/** Porto da época: `war` 1 (1914) ou 2 (1939); `level` acrescenta equipamento da época. */
export function epochPort(war: 1 | 2, level: number): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a, glass: g } = l;
  const d = small.body;
  const L = LOOK[war];
  const two = war === 2 || level >= 6;

  // pátio e cais de pedra: capa clara, face em blocos, defensas de madeira e cabeços
  b.box(E * 2, Y, E * 2, L.yard, [0, Y / 2, 0]);
  b.box(E * 2, 0.05, 0.32, L.edge, [0, Y, E - 0.15]);
  b.box(E * 2, 0.5, 0.1, '#7a7265', [0, -0.08, E - 0.04]);
  for (let i = 0; i < 11; i++) {
    const x = -2.2 + i * 0.44;
    d.box(0.016, 0.3, 0.012, '#5f584e', [x + 0.2, -0.02, E + 0.014]);
    if (i % 2 === 0) b.box(0.09, 0.5, 0.07, TIMBER, [x, -0.05, E + 0.02]);
    else {
      d.cyl(0.045, 0.055, 0.09, DARK, [x, Y + 0.07, E - 0.12], undefined, 6);
      d.cyl(0.065, 0.065, 0.025, DARK, [x, Y + 0.12, E - 0.12], undefined, 6);
    }
  }
  // juntas das lajes do pátio
  for (const x of [-1.62, -0.54, 0.54, 1.62]) d.box(0.014, 0.006, 3.3, L.edge, [x, Y + 0.003, -0.75]);
  d.box(E * 2, 0.006, 0.014, L.edge, [0, Y + 0.003, 0.72]);

  // trilho ao longo do cais, sob os guindastes
  const rz = 1.42;
  for (let i = 0; i < 16; i++) d.box(0.07, 0.02, 0.36, TIMBER, [-2.32 + i * 0.309, Y + 0.01, rz]);
  for (const s of [-1, 1]) b.box(E * 2 - 0.04, 0.03, 0.025, IRON, [0, Y + 0.025, rz + s * 0.1]);

  // armazéns: o grande no fundo, um menor na frente, outro à direita e o depósito do pátio
  shed(b, g, a, L, -1.42, -1.52, 1.72, 1.24, 0.7 + L.up, 2, true);
  shed(b, g, a, L, -1.5, 0.1, 1.44, 0.72, 0.46 + L.up * 0.5, 2, false);
  shed(b, g, a, L, 0.82, -1.82, 1.6, 0.86, 0.54 + L.up * 0.5, 2, false);
  shed(b, g, a, L, 1.72, -0.62, 1.0, 0.62, 0.4 + L.up * 0.5, 1, false);

  crane(b, a, g, L, 0.86, rz, 0.3, war === 1);
  if (two) crane(b, a, g, L, -0.62, rz, -0.24, war === 1);
  const lamp = lighthouse(b, a, g, L, 2.06, 2.02);

  // composição parada no trilho; com dois guindastes, o último vagão espera entre os dois
  wagon(b, -2.12, rz, 0);
  engine(b, a, two ? -1.5 : -0.34, rz);
  if (two) wagon(b, 0.12, rz, war === 2 ? 2 : 1);
  else {
    wagon(b, -1.55, rz, 1);
    wagon(b, -0.98, rz, 1);
  }

  // carga no pátio
  const pile = (x: number, z: number, n: number, high: boolean) => {
    for (let i = 0; i < n; i++) crate(d, x + i * 0.23, z, 0.2, Y, i % 2 ? 0.05 : -0.04);
    if (high) for (let i = 0; i < n - 1; i++) crate(d, x + 0.115 + i * 0.23, z, 0.18, Y + 0.17, 0.06);
  };
  pile(-0.36, -0.42, 3, true);
  pile(-0.32, 0.5, 2, true);
  pile(0.28, 0.42, 3, true);
  pile(1.5, 0.92, 2, true);
  for (const [x, z] of [
    [2.18, 0.98],
    [2.3, 1.14],
  ] as const)
    keg(d, x, z);
  // rolos de corda na beira
  for (const x of [-1.52, 0.28])
    for (const [r, h] of [
      [0.085, 0.02],
      [0.07, 0.05],
    ] as const)
      d.cyl(r, r, 0.03, '#b19c72', [x, Y + 0.03 + h, 2.14], undefined, 7);
  truck(b, g, a, 1.7, 0.36, war);

  // postes de luz na beira do cais
  for (const x of [-2.3, -1.06, 0.1, 1.46]) {
    b.cyl(0.014, 0.022, 0.62, DARK, [x, Y + 0.31, 2.18], undefined, 5);
    g.box(0.06, 0.08, 0.06, '#ffffff', [x, Y + 0.65, 2.18]);
    hipRoof(b, 0.06, 0.04, DARK, [x, Y + 0.71, 2.18]);
  }

  // melhorias da época: 3 mais carga, 6 segundo guindaste (1914) ou tanque de óleo (1939), 9 mastro de sinais
  if (level >= 3) {
    pile(0.36, -0.42, 2, true);
    pile(0.42, -1.12, 3, false);
    pile(1.9, -1.2, 2, false);
  }
  if (level >= 6 && war === 2) {
    const [x, z] = [2.06, -1.94];
    b.cyl(0.3, 0.3, 0.6, '#8b8f8a', [x, Y + 0.3, z], undefined, 10);
    b.cyl(0.02, 0.32, 0.08, '#6b6f6c', [x, Y + 0.64, z], undefined, 10);
    a.cyl(0.306, 0.306, 0.08, '#ffffff', [x, Y + 0.45, z], undefined, 10);
  }
  if (level >= 9) {
    const [x, z] = [-2.3, 1.98];
    b.cyl(0.018, 0.03, 1.9, TIMBER, [x, Y + 0.95, z], undefined, 6);
    b.box(0.6, 0.025, 0.025, TIMBER, [x + 0.16, Y + 1.55, z]);
    // bandeirolas lisas, só na cor da nação
    for (let i = 0; i < 3; i++) a.box(0.13, 0.1, 0.012, '#ffffff', [x + 0.05 + i * 0.16, Y + 1.46, z]);
    bar(b, [x, Y + 1.8, z], [x, Y, z - 0.44], 0.01, DARK);
    bar(b, [x, Y + 1.8, z], [x + 0.36, Y, z], 0.01, DARK);
  }

  // lente do farol, girando devagar dentro da lanterna
  const lens = layers();
  lens.body.box(0.02, 0.12, 0.1, '#ffe9a8', [0.03, 0, 0]);
  lens.body.cyl(0.025, 0.025, 0.13, '#8d7644', [0, 0, 0], undefined, 6);
  const grow = (m: ModelLayers): ModelLayers => {
    for (const k of [m.body, m.accent, m.glass]) if (k.getAttribute('position')) k.scale(SCALE, SCALE, SCALE);
    return m;
  };
  return {
    base: grow(l.build()),
    detail: grow(small.build()),
    moving: { layers: grow(lens.build()), pivot: [lamp[0] * SCALE, lamp[1] * SCALE, lamp[2] * SCALE], kind: 'spin' },
    height: 4.1,
    tone: 'epoch',
  };
}
