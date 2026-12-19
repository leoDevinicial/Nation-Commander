import * as THREE from 'three';
import type { BuildingType } from '../../../../shared/sim/config.ts';
import { layers, PartBuilder, type ModelLayers } from './kit.ts';

/**
 * Arquitetura do mapa Deserto (16/12, pedido do responsável: "influências tajiques e árabes do golfo pérsico para as
 * construções do mapa deserto, que respeitem as culturas completamente, nada genérico ou desrespeitoso").
 *
 * Cada nação segue UMA tradição inteira (nunca uma mistura das duas no mesmo prédio): o Golfo nas nações de vaga par,
 * a tajique nas de vaga ímpar. Fontes e regras de respeito em `docs/ARQUITETURA_DO_DESERTO.md`. Em resumo:
 * - Golfo (casas de coral e gesso do Bastakiya em Dubai, Muharraq no Bahrein, Al Zubarah no Catar, fortes como
 *   Al Jahili e Al Fahidi): torre de vento (barjeel) aberta nos quatro lados com as divisórias em X, platibanda com
 *   ameias pontudas em degrau, as pontas das vigas de mangue (danchal) saindo da parede, nichos verticais rebaixados,
 *   porta de madeira com cravos, pátio interno com tamareira, torre redonda de forte em barro com ameias.
 * - Tajique (casas de pátio com aivan de Istaravshan e Khujand, a casa pamiri "chid", a portaria da Fortaleza de
 *   Hisor): varanda aivan com colunas de madeira entalhada (base em vaso, fuste fino, capitel em degraus), viga pintada,
 *   caiação de ganch, madeira pintada de azul, latada de uva e o kat no pátio, a claraboia em degraus da casa pamiri
 *   (chorkhona), portal pishtaq com moldura de azulejo turquesa e arco quebrado em fundo lápis, e a portaria de Hisor
 *   com duas torres redondas de tijolo cru.
 * O que fica de fora de propósito: mesquitas, minaretes, cúpulas, crescentes, qualquer escrita (caligrafia de mentira
 * desrespeita a escrita de verdade), e clichês (tapete voador, cúpula "de cebola", camelos de enfeite). Prédios são
 * destruídos na guerra: nada religioso entra neles.
 * Só visual: as regras e o tamanho das construções não mudam.
 */

export type DesertTradition = 'gulf' | 'tajik';

/** Tradição da nação (vaga) no mapa Deserto. */
export function traditionFor(slot: number): DesertTradition {
  return ((slot % 2) + 2) % 2 === 0 ? 'gulf' : 'tajik';
}

/** Golfo: gesso (juss) e pedra de coral, madeira de mangue e de teca, cravos de latão, tamareira. */
export const GULF = {
  plaster: '#e6dac0',
  shade: '#cbbd9d',
  coral: '#d8c9ab',
  mud: '#cfb488',
  wood: '#5c3f2a',
  teak: '#6e4a2c',
  brass: '#c7a557',
  void: '#3a3028',
  palmTrunk: '#7a6043',
  palmLeaf: '#5e7b3a',
  ground: '#d9c59c',
  court: '#cbb68c',
} as const;

/** Tajique: caiação de ganch, adobe, terra do telhado, madeira entalhada, madeira pintada de azul, azulejo turquesa e lápis. */
export const TAJIK = {
  ganch: '#efe9dc',
  adobe: '#c8ac82',
  adobeDark: '#a88b63',
  roofEarth: '#b39872',
  /** Chapa dos telhados de quatro águas das cidades tajiques de hoje (Dushanbe, Khujand): vermelho e verde. */
  roofRed: '#a3443a',
  roofGreen: '#3f7f57',
  lawn: '#5f8f45',
  paving: '#cfc9bd',
  brick: '#b98d5e',
  stone: '#968b7b',
  wood: '#8a5a34',
  woodDark: '#663f25',
  blue: '#3b77a6',
  tile: '#2b8c8a',
  lapis: '#284a7c',
  ochre: '#c48a3c',
  void: '#2e2822',
  vine: '#5c8a3b',
  leaf: '#4f7d36',
  ground: '#cfba93',
} as const;

// ------------------------------------------------------------------ peças do Golfo

/** Ameia pontuda (sharafa do Golfo): base reta e ponta de lança, voltada para fora pelo giro `rotY`. */
export function sharafa(b: PartBuilder, x: number, y: number, z: number, rotY: number, k = 1, color: string = GULF.plaster): void {
  const w = 0.06 * k;
  const h = 0.11 * k;
  b.side(
    [
      [-w, 0],
      [w, 0],
      [w, h * 0.4],
      [0, h],
      [-w, h * 0.4],
    ],
    0.045 * k,
    color,
    [x, y, z],
    [0, rotY, 0],
  );
}

/** Ponta de viga de mangue (danchal) saindo da parede, horizontal, apontando pelo giro `rotY` (0 = +z). */
export function danchal(b: PartBuilder, x: number, y: number, z: number, rotY: number, len = 0.13): void {
  b.cyl(0.017, 0.019, len, GULF.wood, [x + Math.sin(rotY) * len * 0.35, y, z + Math.cos(rotY) * len * 0.35], [0, rotY + Math.PI / 2, Math.PI / 2], 4);
}

/**
 * Torre de vento (barjeel): fuste fechado com nichos rebaixados, parte alta aberta nos quatro lados com as divisórias
 * em X que levam o vento para baixo, pilares de canto, capa com ameias e as varas de mangue atravessando o alto.
 */
export function barjeel(b: PartBuilder, x: number, y: number, z: number, w: number, h: number): void {
  const shaft = h * 0.56;
  const open = h * 0.32;
  b.box(w, shaft, w, GULF.plaster, [x, y + shaft / 2, z]);
  // nichos verticais rebaixados no fuste (dois por face)
  for (const [dx, dz, rot] of [
    [0, w / 2, 0],
    [0, -w / 2, 0],
    [w / 2, 0, Math.PI / 2],
    [-w / 2, 0, Math.PI / 2],
  ] as const)
    for (const o of [-w * 0.22, w * 0.22]) {
      const px = x + dx + (rot ? 0 : o);
      const pz = z + dz + (rot ? o : 0);
      b.box(rot ? 0.012 : w * 0.16, shaft * 0.7, rot ? w * 0.16 : 0.012, GULF.shade, [px, y + shaft * 0.52, pz]);
    }
  const y1 = y + shaft;
  // vão escuro, pilares de canto e as divisórias em X
  b.box(w * 0.84, open, w * 0.84, GULF.void, [x, y1 + open / 2, z]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(w * 0.17, open, w * 0.17, GULF.plaster, [x + sx * (w / 2 - w * 0.085), y1 + open / 2, z + sz * (w / 2 - w * 0.085)]);
  for (const r of [Math.PI / 4, -Math.PI / 4]) b.box(w * 1.12, open, 0.022, GULF.shade, [x, y1 + open / 2, z], [0, r, 0]);
  // capa, ameias e varas de mangue
  const y2 = y1 + open;
  b.box(w * 1.1, h * 0.06, w * 1.1, GULF.plaster, [x, y2 + h * 0.03, z]);
  const top = y2 + h * 0.06;
  for (const s of [-1, 1])
    for (const o of [-w * 0.32, 0, w * 0.32]) {
      sharafa(b, x + o, top, z + s * w * 0.5, 0, 0.75);
      sharafa(b, x + s * w * 0.5, top, z + o, Math.PI / 2, 0.75);
    }
  for (const o of [-w * 0.25, w * 0.25]) {
    b.cyl(0.014, 0.014, w + 0.2, GULF.wood, [x, y2 - 0.03, z + o], [0, 0, Math.PI / 2], 5);
    b.cyl(0.014, 0.014, w + 0.2, GULF.wood, [x + o, y2 - 0.06, z], [Math.PI / 2, 0, 0], 5);
  }
}

/** Torre redonda de forte (burj) em barro, levemente afunilada, com ameias e gárgulas de madeira. */
export function burj(b: PartBuilder, x: number, y: number, z: number, r: number, h: number): void {
  b.cyl(r * 0.84, r, h, GULF.mud, [x, y + h / 2, z], undefined, 12);
  b.cyl(r * 0.9, r * 0.86, 0.06, GULF.coral, [x, y + h - 0.03, z], undefined, 12);
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    sharafa(b, x + Math.sin(a) * r * 0.82, y + h, z + Math.cos(a) * r * 0.82, a, 0.9, GULF.mud);
  }
  for (const a of [0.4, 2.5, 4.6]) danchal(b, x + Math.sin(a) * r * 0.86, y + h * 0.82, z + Math.cos(a) * r * 0.86, a, 0.16);
  // seteiras
  for (const a of [0.9, 3.0, 5.1]) b.box(0.03, 0.12, 0.03, GULF.void, [x + Math.sin(a) * r * 0.93, y + h * 0.55, z + Math.cos(a) * r * 0.93], [0, a, 0]);
}

/** Porta de madeira do Golfo com moldura de gesso e cravos de latão (voltada para +z). */
export function gulfDoor(b: PartBuilder, x: number, z: number, w = 0.22, h = 0.36): void {
  b.box(w + 0.08, h + 0.06, 0.03, GULF.shade, [x, 0.04 + (h + 0.06) / 2, z]);
  b.box(w, h, 0.03, GULF.teak, [x, 0.04 + h / 2, z + 0.01]);
  b.box(0.012, h, 0.032, GULF.wood, [x, 0.04 + h / 2, z + 0.012]);
  for (const dy of [0.25, 0.5, 0.75]) for (const dx of [-0.3, 0.3]) b.box(0.014, 0.014, 0.01, GULF.brass, [x + dx * w, 0.04 + h * dy, z + 0.03]);
}

/** Tamareira: tronco em anéis levemente curvo e coroa de folhas pinadas caídas. */
export function datePalm(b: PartBuilder, x: number, z: number, h = 0.85): void {
  for (let k = 0; k < 4; k++) b.cyl(0.03, 0.036, h / 4, GULF.palmTrunk, [x + k * 0.008, 0.04 + (h / 4) * (k + 0.5), z], undefined, 6);
  const top = 0.04 + h;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const leaf = new THREE.BoxGeometry(0.06, 0.012, 0.36);
    leaf.translate(0, 0, 0.18);
    leaf.rotateX(0.55);
    leaf.rotateY(a);
    b.add(leaf, i % 2 ? GULF.palmLeaf : '#6b8a43', { pos: [x + 0.03, top, z] });
  }
}

// ------------------------------------------------------------------ peças tajiques

/**
 * Coluna de madeira do aivan: base entalhada em forma de vaso (kursi), fuste fino octogonal e capital em degraus.
 */
export function aivanColumn(b: PartBuilder, x: number, y: number, z: number, h: number): void {
  b.cyl(0.055, 0.065, 0.07, TAJIK.woodDark, [x, y + 0.035, z], undefined, 8);
  b.sphere(0.05, TAJIK.wood, [x, y + 0.12, z], [1, 1.35, 1], 8);
  b.cyl(0.026, 0.034, h - 0.27, TAJIK.wood, [x, y + 0.17 + (h - 0.27) / 2, z], undefined, 8);
  b.box(0.08, 0.035, 0.08, TAJIK.woodDark, [x, y + h - 0.085, z]);
  b.box(0.12, 0.035, 0.12, TAJIK.wood, [x, y + h - 0.05, z]);
}

/**
 * Varanda aivan ao longo de x (de `x0` a `x1`), encostada na parede em `zWall` e avançando `depth` para +z: colunas,
 * viga pintada (faixa turquesa e ocre), laje de terra caiada e o estrado (supa) de barro.
 */
export function aivan(b: PartBuilder, x0: number, x1: number, zWall: number, depth: number, h: number, y = 0): void {
  const len = x1 - x0;
  const cx = (x0 + x1) / 2;
  const zc = zWall + depth - 0.06;
  b.box(len, 0.05, depth, TAJIK.adobeDark, [cx, y + 0.025, zWall + depth / 2]);
  const n = Math.max(2, Math.round(len / 0.42) + 1);
  for (let i = 0; i < n; i++) aivanColumn(b, x0 + 0.06 + ((len - 0.12) * i) / (n - 1), y + 0.05, zc, h - 0.05);
  b.box(len + 0.04, 0.07, 0.09, TAJIK.woodDark, [cx, y + h + 0.035, zc]);
  b.box(len + 0.04, 0.022, 0.012, TAJIK.tile, [cx, y + h + 0.05, zc + 0.05]);
  b.box(len + 0.04, 0.014, 0.012, TAJIK.ochre, [cx, y + h + 0.022, zc + 0.05]);
  b.box(len + 0.1, 0.05, depth + 0.06, TAJIK.ganch, [cx, y + h + 0.095, zWall + depth / 2 + 0.01]);
}

/** Pontos de um arco quebrado (dois centros) de vão `w`, nascendo em `s` e com raio 0,7·w. */
export function pointedArch(w: number, s: number): [number, number][] {
  const a = w / 2;
  const R = w * 0.7;
  const cx = -a + R;
  const phi = Math.acos((0 - cx) / R);
  const left: [number, number][] = [];
  for (let k = 0; k <= 6; k++) {
    const t = Math.PI - ((Math.PI - phi) * k) / 6;
    left.push([cx + R * Math.cos(t), s + R * Math.sin(t)]);
  }
  const right = left
    .slice(0, -1)
    .reverse()
    .map(([x, y]) => [-x, y] as [number, number]);
  return [[-a, 0], ...left, ...right, [a, 0]];
}

/**
 * Portal pishtaq na face +z: bloco caiado que passa da linha do telhado, moldura de azulejo turquesa, campo lápis e o
 * nicho em arco quebrado.
 */
export function pishtaq(b: PartBuilder, x: number, zFace: number, w: number, h: number): void {
  const d = 0.16;
  b.box(w, h, d, TAJIK.ganch, [x, h / 2, zFace + d / 2]);
  const f = zFace + d + 0.006;
  for (const sx of [-1, 1]) b.box(0.05, h - 0.06, 0.012, TAJIK.tile, [x + sx * (w / 2 - 0.06), (h - 0.06) / 2 + 0.03, f]);
  b.box(w - 0.07, 0.05, 0.012, TAJIK.tile, [x, h - 0.06, f]);
  const aw = w * 0.62;
  const s = h * 0.5;
  b.side(pointedArch(aw + 0.1, s + 0.02), 0.012, TAJIK.lapis, [x, 0, f + 0.004]);
  b.side(pointedArch(aw, s), 0.014, TAJIK.void, [x, 0, f + 0.01]);
  // cornija de madeira no alto
  b.box(w + 0.06, 0.04, d + 0.06, TAJIK.woodDark, [x, h + 0.02, zFace + d / 2]);
}

/** Claraboia em degraus da casa pamiri (chorkhona): quadrados que giram 45° a cada degrau, vistos do telhado. */
export function chorkhona(b: PartBuilder, x: number, y: number, z: number, s: number): void {
  b.box(s, 0.06, s, TAJIK.ganch, [x, y + 0.03, z]);
  for (let k = 0; k < 3; k++) {
    const side = s * (0.8 - k * 0.17);
    b.box(side, 0.045, side, k % 2 ? TAJIK.woodDark : TAJIK.wood, [x, y + 0.06 + k * 0.045 + 0.022, z], [0, k % 2 ? Math.PI / 4 : 0, 0]);
  }
  b.box(s * 0.3, 0.02, s * 0.3, TAJIK.void, [x, y + 0.06 + 3 * 0.045 + 0.01, z], [0, Math.PI / 4, 0]);
}

/**
 * Portaria no feitio da Fortaleza de Hisor: duas torres redondas de tijolo cru, afuniladas, ladeando o portão em arco
 * quebrado; face para +z.
 */
export function hisorGate(b: PartBuilder, x: number, zFace: number, gateW: number, h: number): void {
  const r = Math.max(0.26, gateW * 0.34);
  for (const sx of [-1, 1]) {
    const tx = x + sx * (gateW / 2 + r * 0.75);
    b.cyl(r * 0.78, r, h, TAJIK.brick, [tx, h / 2, zFace], undefined, 12);
    b.cyl(r * 0.86, r * 0.8, 0.07, TAJIK.adobe, [tx, h + 0.035, zFace], undefined, 12);
    for (const a of [0.6, -0.6]) b.box(0.03, 0.1, 0.03, TAJIK.void, [tx + Math.sin(a) * r * 0.86, h * 0.62, zFace + Math.cos(a) * r * 0.86], [0, a, 0]);
  }
  const gh = h * 0.8;
  b.box(gateW + r * 0.4, gh, r * 1.3, TAJIK.brick, [x, gh / 2, zFace]);
  b.box(gateW + r * 0.5, 0.06, r * 1.4, TAJIK.adobe, [x, gh + 0.03, zFace]);
  b.side(pointedArch(gateW * 0.62, gh * 0.4), 0.02, TAJIK.void, [x, 0, zFace + r * 0.65]);
}

/** Latada de uva sobre o pátio: postes, ripas e a folhagem por cima. */
function grapeArbor(b: PartBuilder, x0: number, x1: number, z0: number, z1: number, h = 0.5): void {
  for (const x of [x0, x1]) for (const z of [z0, z1]) b.cyl(0.015, 0.018, h, TAJIK.woodDark, [x, 0.04 + h / 2, z], undefined, 5);
  for (let k = 0; k <= 4; k++) b.box(x1 - x0 + 0.06, 0.015, 0.015, TAJIK.wood, [(x0 + x1) / 2, 0.04 + h, z0 + ((z1 - z0) * k) / 4]);
  for (let i = 0; i < 5; i++) b.sphere(0.12, i % 2 ? TAJIK.vine : TAJIK.leaf, [x0 + ((x1 - x0) * (i + 0.5)) / 5, 0.06 + h + 0.02, (z0 + z1) / 2 + (i % 2 ? 0.08 : -0.08)], [1.4, 0.35, 1.6], 5);
}

/** Árvore de fruta do pátio (damasqueiro): copa clara em duas massas. */
function fruitTree(b: PartBuilder, x: number, z: number): void {
  b.cyl(0.022, 0.034, 0.3, TAJIK.woodDark, [x, 0.19, z], undefined, 5);
  b.sphere(0.17, TAJIK.leaf, [x, 0.46, z], [1, 0.85, 1], 6);
  b.sphere(0.12, '#6c9a45', [x + 0.08, 0.55, z - 0.05], [1, 0.85, 1], 6);
}

// ------------------------------------------------------------------ casas dos lotes

/** Platibanda com sharafat e danchal em volta de um bloco (centro x, z; largura w, fundo d; telhado em y). */
export function gulfParapet(b: PartBuilder, x: number, z: number, w: number, d: number, y: number, poles = true): void {
  for (const s of [-1, 1]) {
    b.box(w, 0.05, 0.035, GULF.plaster, [x, y + 0.025, z + s * (d / 2 - 0.018)]);
    b.box(0.035, 0.05, d, GULF.plaster, [x + s * (w / 2 - 0.018), y + 0.025, z]);
    const nx = Math.max(2, Math.round(w / 0.28));
    for (let i = 0; i < nx; i++) sharafa(b, x - w / 2 + (w * (i + 0.5)) / nx, y + 0.05, z + s * (d / 2 - 0.018), 0, 0.8);
    const nz = Math.max(2, Math.round(d / 0.28));
    for (let i = 0; i < nz; i++) sharafa(b, x + s * (w / 2 - 0.018), y + 0.05, z - d / 2 + (d * (i + 0.5)) / nz, Math.PI / 2, 0.8);
    if (poles) {
      for (let i = 0; i < nx; i++) danchal(b, x - w / 2 + (w * (i + 0.5)) / nx, y - 0.07, z + s * (d / 2), s > 0 ? 0 : Math.PI, 0.1);
      for (let i = 0; i < nz; i++) danchal(b, x + s * (w / 2), y - 0.07, z - d / 2 + (d * (i + 0.5)) / nz, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0.1);
    }
  }
}

/** Nichos verticais rebaixados numa face +z (ao longo de x). */
function gulfNiches(b: PartBuilder, x0: number, x1: number, z: number, y0: number, h: number): void {
  const n = Math.max(2, Math.round((x1 - x0) / 0.18));
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
    b.box(0.07, h, 0.012, GULF.shade, [x, y0 + h / 2, z]);
    sharafa(b, x, y0 + h, z, 0, 0.55, GULF.shade);
  }
}

/** Casa de pátio do Golfo: muro com porta de madeira, bloco de dois andares nos fundos com barjeel, pátio com tamareira. */
function gulfCourtyardHouse(v: number): ModelLayers {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(1.96, 0.04, 1.96, GULF.ground, [0, 0.02, 0]);
  b.box(1.5, 0.012, 1.0, GULF.court, [0, 0.046, 0.25]);
  // muro do pátio (frente e lados) com nichos e a porta
  const wh = 0.5;
  for (const s of [-1, 1]) b.box(0.08, wh, 1.1, GULF.coral, [s * 0.83, 0.04 + wh / 2, 0.3]);
  for (const [x0, x1] of [
    [-0.87, -0.16],
    [0.16, 0.87],
  ] as const) {
    b.box(x1 - x0, wh, 0.08, GULF.coral, [(x0 + x1) / 2, 0.04 + wh / 2, 0.82]);
    gulfNiches(b, x0 + 0.04, x1 - 0.04, 0.865, 0.14, 0.26);
  }
  b.box(0.36, wh + 0.12, 0.1, GULF.plaster, [0, 0.04 + (wh + 0.12) / 2, 0.82]);
  gulfDoor(b, 0, 0.875);
  for (const [x, z, w, d] of [
    [0, 0.82, 1.74, 0.08],
    [-0.83, 0.3, 0.08, 1.1],
    [0.83, 0.3, 0.08, 1.1],
  ] as const) {
    const n = Math.max(2, Math.round(Math.max(w, d) / 0.2));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5;
      sharafa(b, x + (w > d ? t * w : 0), 0.04 + wh, z + (w > d ? 0 : t * d), w > d ? 0 : Math.PI / 2, 0.75, GULF.coral);
    }
  }
  // bloco principal nos fundos
  const bh = v === 0 ? 0.95 : 0.6;
  b.box(1.66, bh, 0.62, GULF.plaster, [0, 0.04 + bh / 2, -0.62]);
  gulfParapet(b, 0, -0.62, 1.66, 0.62, 0.04 + bh);
  gulfNiches(b, -0.75, 0.75, -0.305, 0.1, bh * 0.75);
  // janelas pequenas com venezianas de madeira
  for (const x of [-0.5, 0, 0.5]) {
    g.box(0.12, 0.14, 0.01, '#ffffff', [x, 0.04 + bh * 0.62, -0.3]);
    for (const k of [-1, 1]) b.box(0.06, 0.16, 0.012, GULF.teak, [x + k * 0.09, 0.04 + bh * 0.62, -0.298]);
  }
  gulfDoor(b, 0.25, -0.3, 0.16, 0.3);
  if (v === 0) barjeel(b, -0.5, 0.04 + bh, -0.68, 0.36, 0.75);
  else {
    // casa térrea: a sala de verão de palha de palmeira (arish) no canto do pátio
    b.box(0.5, 0.34, 0.42, '#b79a68', [0.48, 0.04 + 0.17, 0.15]);
    for (let k = 0; k < 6; k++) b.box(0.012, 0.34, 0.43, '#9c8053', [0.25 + k * 0.09, 0.04 + 0.17, 0.15]);
    b.box(0.56, 0.04, 0.48, '#a38556', [0.48, 0.4, 0.15]);
  }
  datePalm(b, v === 0 ? 0.45 : -0.45, 0.3);
  // cor da nação: cortina da porta do pátio e almofada do majlis externo
  a.box(0.16, 0.18, 0.01, '#ffffff', [0, 0.25, 0.81]);
  a.box(0.4, 0.05, 0.16, '#ffffff', [-0.45, 0.07, 0.62]);
  return l.build();
}

/** Casa de pátio tajique (havli): bloco caiado com aivan voltado para o pátio, latada de uva, kat e damasqueiro. */
function tajikHavli(roof: string = TAJIK.roofRed): ModelLayers {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(1.96, 0.04, 1.96, TAJIK.ground, [0, 0.02, 0]);
  // muro de adobe com portão de madeira azul
  const wh = 0.42;
  for (const s of [-1, 1]) b.box(0.08, wh, 1.0, TAJIK.adobe, [s * 0.83, 0.04 + wh / 2, 0.35]);
  for (const [x0, x1] of [
    [-0.87, -0.18],
    [0.18, 0.87],
  ] as const)
    b.box(x1 - x0, wh, 0.08, TAJIK.adobe, [(x0 + x1) / 2, 0.04 + wh / 2, 0.82]);
  b.box(0.36, 0.06, 0.12, TAJIK.woodDark, [0, 0.04 + wh + 0.06, 0.82]);
  for (const k of [-1, 1]) b.box(0.15, 0.36, 0.03, TAJIK.blue, [k * 0.08, 0.04 + 0.18, 0.84]);
  // casa: paredes caiadas, telhado plano de terra com beiral de vigas
  const bh = 0.62;
  b.box(1.5, bh, 0.66, TAJIK.ganch, [0, 0.04 + bh / 2, -0.58]);
  b.box(1.5, 0.08, 0.66, TAJIK.adobeDark, [0, 0.04 + 0.04, -0.58]);
  hipRoof(b, 0, 0.04 + bh + 0.02, -0.58, 1.5, 0.66, 0.26, roof, 0.12);
  // janelas e portas de madeira azul que dão para o aivan
  for (const x of [-0.45, 0.45]) {
    g.box(0.18, 0.2, 0.01, '#ffffff', [x, 0.04 + 0.33, -0.245]);
    b.box(0.22, 0.24, 0.008, TAJIK.blue, [x, 0.04 + 0.33, -0.251]);
  }
  b.box(0.2, 0.36, 0.02, TAJIK.blue, [0, 0.04 + 0.23, -0.245]);
  aivan(b, -0.7, 0.7, -0.25, 0.32, 0.5, 0.04);
  // pátio: latada de uva, kat (estrado de madeira) com a manta na cor da nação, damasqueiro e o canteiro
  grapeArbor(b, -0.7, -0.1, 0.25, 0.7);
  b.box(0.42, 0.05, 0.3, TAJIK.wood, [-0.4, 0.2, 0.47]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.03, 0.16, 0.03, TAJIK.woodDark, [-0.4 + sx * 0.18, 0.12, 0.47 + sz * 0.12]);
  a.box(0.38, 0.02, 0.26, '#ffffff', [-0.4, 0.235, 0.47]);
  fruitTree(b, 0.5, 0.45);
  b.box(0.36, 0.03, 0.2, '#6d5a3e', [0.45, 0.055, 0.12]);
  for (let k = 0; k < 3; k++) b.sphere(0.045, TAJIK.vine, [0.33 + k * 0.12, 0.09, 0.12], [1, 0.7, 1], 4);
  return l.build();
}

/** Casa pamiri (chid): pedra e barro, telhado plano com a claraboia em degraus, janelas pequenas, curral de pedra. */
function pamiriHouse(): ModelLayers {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(1.96, 0.04, 1.96, TAJIK.ground, [0, 0.02, 0]);
  const bh = 0.55;
  b.box(1.3, bh, 1.1, TAJIK.stone, [0, 0.04 + bh / 2, -0.35]);
  // reboco de barro na metade de cima e cantos de pedra
  b.box(1.31, bh * 0.45, 1.11, TAJIK.adobe, [0, 0.04 + bh * 0.775, -0.35]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 3; k++) b.box(0.1, 0.08, 0.1, '#857a6b', [sx * 0.62, 0.09 + k * 0.16, -0.35 + sz * 0.52]);
  b.box(1.4, 0.07, 1.2, TAJIK.roofEarth, [0, 0.04 + bh + 0.035, -0.35]);
  chorkhona(b, 0.05, 0.04 + bh + 0.07, -0.4, 0.42);
  // entrada com porta de madeira entalhada e janelas pequenas
  b.box(0.22, 0.36, 0.03, TAJIK.wood, [0.3, 0.04 + 0.18, 0.21]);
  b.box(0.3, 0.05, 0.06, TAJIK.woodDark, [0.3, 0.04 + 0.39, 0.22]);
  for (const x of [-0.35]) {
    g.box(0.12, 0.12, 0.01, '#ffffff', [x, 0.04 + 0.32, 0.206]);
    b.box(0.16, 0.16, 0.008, TAJIK.woodDark, [x, 0.04 + 0.32, 0.2]);
  }
  // muro baixo de pedra seca, lenha empilhada e a manta na cor da nação estendida no muro
  for (const [x, z, w, d] of [
    [0, 0.85, 1.7, 0.1],
    [-0.85, 0.45, 0.1, 0.8],
  ] as const)
    b.box(w, 0.22, d, '#8b8070', [x, 0.04 + 0.11, z]);
  for (let k = 0; k < 4; k++) b.cyl(0.03, 0.03, 0.4, '#7a5a3a', [0.55, 0.07 + k * 0.05, 0.5 + (k % 2) * 0.02], [0, 0, Math.PI / 2], 5);
  a.box(0.3, 0.02, 0.12, '#ffffff', [-0.3, 0.27, 0.85]);
  fruitTree(b, -0.4, 0.4);
  return l.build();
}

const lotCache = new Map<string, ModelLayers>();

/**
 * Casa térrea do lote residencial no mapa Deserto (nível 1): as quatro variações viram duas casas da tradição da nação.
 * Mesmo formato dos lotes comuns: uma célula (−1..1), frente para +z; `back` é a casa da célula de trás do lote fundo.
 */
export function desertLotModel(tradition: DesertTradition, variant: number, back = false): ModelLayers {
  const v = (((variant % 4) + 4) % 4) % 2;
  const key = `${tradition}:${v}:${back}`;
  let m = lotCache.get(key);
  if (!m) {
    m = tradition === 'gulf' ? gulfCourtyardHouse(v) : v === 0 ? tajikHavli() : pamiriHouse();
    // lote fundo: a parte de trás é desenhada no mesmo lugar e giro da frente, uma célula atrás (z de −3 a −1)
    if (back) for (const g of [m.body, m.accent, m.glass]) if (g.getAttribute('position')) g.translate(0, 0, -2);
    lotCache.set(key, m);
  }
  return m;
}

export function disposeDesertLots(): void {
  for (const m of lotCache.values()) for (const g of [m.body, m.accent, m.glass]) g.dispose();
  lotCache.clear();
}

// ------------------------------------------------------------------ prédios do jogo com modelo próprio

/** Fileira de nichos rebaixados numa face: ao longo de `ax` (de `from` a `to`), na face `fixed` com sinal `s`. */
export function niches(b: PartBuilder, ax: 'x' | 'z', from: number, to: number, fixed: number, s: number, y0: number, h: number, color: string = GULF.shade): void {
  const n = Math.max(2, Math.round((to - from) / 0.26));
  for (let i = 0; i < n; i++) {
    const t = from + ((to - from) * (i + 0.5)) / n;
    const f = fixed + s * 0.006;
    if (ax === 'x') {
      b.box(0.08, h, 0.012, color, [t, y0 + h / 2, f]);
      sharafa(b, t, y0 + h, f, 0, 0.6, color);
    } else {
      b.box(0.012, h, 0.08, color, [f, y0 + h / 2, t]);
      sharafa(b, f, y0 + h, t, Math.PI / 2, 0.6, color);
    }
  }
}

/** Bloco caiado do Golfo (centro x, z; w × d; altura h) com platibanda, danchal e nichos nas quatro faces. */
function gulfBlock(b: PartBuilder, x: number, z: number, w: number, d: number, h: number, y = 0.04, color: string = GULF.plaster, plain = false): void {
  b.box(w, h, d, color, [x, y + h / 2, z]);
  gulfParapet(b, x, z, w, d, y + h, !plain);
  if (plain) return;
  for (const s of [-1, 1]) {
    niches(b, 'x', x - w / 2 + 0.12, x + w / 2 - 0.12, z + s * (d / 2), s, y + h * 0.12, h * 0.7);
    niches(b, 'z', z - d / 2 + 0.12, z + d / 2 - 0.12, x + s * (w / 2), s, y + h * 0.12, h * 0.7);
  }
}

/** Mastro com bandeira na cor da nação. */
export function flagpole(b: PartBuilder, a: PartBuilder, x: number, y: number, z: number, h = 1.1): void {
  b.cyl(0.022, 0.03, h, '#8a8478', [x, y + h / 2, z], undefined, 6);
  a.box(0.42, 0.26, 0.015, '#ffffff', [x + 0.23, y + h - 0.16, z]);
}

/** Muro de forte (segmento ao longo de x ou z) com ameias e seteiras, de barro. */
export function fortWall(b: PartBuilder, ax: 'x' | 'z', from: number, to: number, fixed: number, h: number, t: number, color: string, merlon: string): void {
  const len = to - from;
  const c = (from + to) / 2;
  if (ax === 'x') b.box(len, h, t, color, [c, 0.04 + h / 2, fixed]);
  else b.box(t, h, len, color, [fixed, 0.04 + h / 2, c]);
  const n = Math.max(2, Math.round(len / 0.24));
  for (let i = 0; i < n; i++) {
    const p = from + (len * (i + 0.5)) / n;
    if (ax === 'x') sharafa(b, p, 0.04 + h, fixed, 0, 0.9, merlon);
    else sharafa(b, fixed, 0.04 + h, p, Math.PI / 2, 0.9, merlon);
  }
}

/** Golfo, casa (1×1): a casa de pátio com barjeel. */
function gulfHouseModel(): { base: ModelLayers; height: number } {
  return { base: gulfCourtyardHouse(0), height: 1.75 };
}

/** Golfo, residencial (2×2): casa de família de dois andares em L em volta do pátio, duas torres de vento e rawshan. */
function gulfResidential(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(3.96, 0.04, 3.96, GULF.ground, [0, 0.02, 0]);
  b.box(2.6, 0.012, 1.7, GULF.court, [0.35, 0.046, 0.75]);
  // muro do pátio com porta
  for (const [x0, x1] of [
    [-1.85, -0.25],
    [0.25, 1.85],
  ] as const) {
    fortWall(b, 'x', x0, x1, 1.82, 0.55, 0.1, GULF.coral, GULF.coral);
    niches(b, 'x', x0 + 0.08, x1 - 0.08, 1.87, 1, 0.14, 0.3);
  }
  fortWall(b, 'z', 0.0, 1.85, 1.82, 0.55, 0.1, GULF.coral, GULF.coral);
  b.box(0.44, 0.72, 0.12, GULF.plaster, [0, 0.04 + 0.36, 1.82]);
  gulfDoor(b, 0, 1.885, 0.26, 0.42);
  // bloco em L: fundos (dois andares) e ala oeste (um andar)
  gulfBlock(b, 0, -1.05, 3.7, 1.6, 1.45);
  gulfBlock(b, -1.35, 0.55, 1.0, 1.6, 0.85);
  // varanda de madeira saliente (rawshan) no andar de cima, voltada para o pátio
  b.box(1.1, 0.42, 0.2, GULF.teak, [0.6, 0.04 + 1.0, -0.15]);
  for (let k = 0; k < 8; k++) b.box(0.012, 0.36, 0.205, GULF.wood, [0.1 + k * 0.14, 0.04 + 1.0, -0.15]);
  b.box(1.16, 0.05, 0.26, GULF.wood, [0.6, 0.04 + 1.23, -0.15]);
  b.box(1.16, 0.05, 0.26, GULF.wood, [0.6, 0.04 + 0.77, -0.15]);
  // janelas com venezianas, portas para o pátio
  for (const x of [-1.2, -0.5]) {
    g.box(0.16, 0.2, 0.01, '#ffffff', [x, 0.04 + 1.0, -0.245]);
    for (const k of [-1, 1]) b.box(0.08, 0.22, 0.012, GULF.teak, [x + k * 0.12, 0.04 + 1.0, -0.243]);
  }
  gulfDoor(b, -0.4, -0.25, 0.2, 0.38);
  gulfDoor(b, 1.2, -0.25, 0.2, 0.38);
  barjeel(b, -1.2, 0.04 + 1.45, -1.25, 0.5, 1.05);
  barjeel(b, 1.35, 0.04 + 1.45, -1.3, 0.42, 0.85);
  datePalm(b, 0.9, 0.85, 1.1);
  datePalm(b, 0.35, 1.25, 0.8);
  // majlis externo: tapete e almofadas na cor da nação
  b.box(0.9, 0.02, 0.5, '#8a3a2e', [0.5, 0.06, 0.4]);
  a.box(0.9, 0.08, 0.1, '#ffffff', [0.5, 0.1, 0.2]);
  return { base: l.build(), height: 2.6 };
}

/**
 * Golfo, prefeitura (2×2): forte-palácio de governo no feitio do Qasr Al Hosn (Abu Dhabi, sede do governo por dois
 * séculos): muralha branca, torre redonda e torre quadrada com ameias, portão de madeira e o pátio.
 */
function gulfCityHall(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(3.96, 0.04, 3.96, GULF.ground, [0, 0.02, 0]);
  const wh = 1.0;
  fortWall(b, 'x', -1.6, 1.6, 1.6, wh, 0.16, GULF.plaster, GULF.plaster);
  fortWall(b, 'x', -1.6, 1.6, -1.6, wh, 0.16, GULF.plaster, GULF.plaster);
  fortWall(b, 'z', -1.6, 1.6, -1.6, wh, 0.16, GULF.plaster, GULF.plaster);
  fortWall(b, 'z', -1.6, 1.6, 1.6, wh, 0.16, GULF.plaster, GULF.plaster);
  niches(b, 'x', -1.4, -0.4, 1.68, 1, 0.2, 0.6);
  niches(b, 'x', 0.4, 1.4, 1.68, 1, 0.2, 0.6);
  // portão com moldura alta
  b.box(0.7, 1.3, 0.24, GULF.plaster, [0, 0.04 + 0.65, 1.62]);
  gulfDoor(b, 0, 1.745, 0.36, 0.6);
  for (const x of [-0.24, 0, 0.24]) sharafa(b, x, 0.04 + 1.3, 1.62, 0, 1.1);
  // torre redonda (canto noroeste) e torre quadrada de dois andares (canto sudeste)
  burj(b, -1.42, 0.04, -1.42, 0.55, 1.9);
  gulfBlock(b, 1.45, 1.45, 0.8, 0.8, 1.75);
  // casa do governante no pátio
  gulfBlock(b, 0.2, -0.75, 2.4, 1.2, 1.35);
  barjeel(b, 0.9, 0.04 + 1.35, -0.9, 0.48, 0.95);
  datePalm(b, -0.7, 0.6, 1.0);
  b.box(2.2, 0.012, 1.2, GULF.court, [0.2, 0.046, 0.7]);
  flagpole(b, a, -1.42, 0.04 + 1.9 + 0.12, -1.42, 1.2);
  return { base: l.build(), height: 3.1 };
}

/** Golfo, quartel (2×2): forte de barro quadrado (como Al Jahili e os murabba), duas torres redondas na diagonal. */
function gulfBarracks(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(3.96, 0.04, 3.96, GULF.ground, [0, 0.02, 0]);
  const wh = 0.85;
  for (const f of [-1.55, 1.55]) {
    fortWall(b, 'x', -1.55, 1.55, f, wh, 0.18, GULF.mud, GULF.mud);
    fortWall(b, 'z', -1.55, 1.55, f, wh, 0.18, GULF.mud, GULF.mud);
  }
  burj(b, -1.5, 0.04, 1.5, 0.5, 1.6);
  burj(b, 1.5, 0.04, -1.5, 0.5, 1.6);
  // torre quadrada da entrada e o portão
  b.box(0.75, 1.35, 0.5, GULF.mud, [0.6, 0.04 + 0.675, 1.55]);
  for (const x of [0.36, 0.6, 0.84]) sharafa(b, x, 0.04 + 1.35, 1.8, 0, 1, GULF.mud);
  gulfDoor(b, 0.6, 1.805, 0.3, 0.5);
  for (const k of [0.3, 0.9]) danchal(b, k, 1.2, 1.8, 0, 0.14);
  // alojamento baixo encostado no muro de trás, pátio de terra batida
  b.box(2.6, 0.55, 0.8, GULF.coral, [0, 0.04 + 0.275, -0.95]);
  gulfParapet(b, 0, -0.95, 2.6, 0.8, 0.04 + 0.55, true);
  for (let k = 0; k < 5; k++) gulfDoor(b, -1.0 + k * 0.5, -0.545, 0.16, 0.32);
  b.box(2.8, 0.012, 1.6, GULF.court, [0, 0.046, 0.5]);
  flagpole(b, a, 1.5, 0.04 + 1.66, -1.5, 1.1);
  return { base: l.build(), height: 2.8 };
}

/** Golfo, mercado (3×3): suq coberto com palha de palmeira (arish) sobre vigas, lojas de portas de madeira, torre de vento. */
function gulfMarket(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(5.96, 0.04, 5.96, GULF.ground, [0, 0.02, 0]);
  // duas fileiras de lojas e a rua coberta entre elas (ao longo de z)
  for (const s of [-1, 1]) {
    const x = s * 1.75;
    gulfBlock(b, x, 0, 1.6, 5.2, 0.9, 0.04, GULF.plaster, true);
    niches(b, 'z', -2.5, 2.5, x + s * 0.8, s, 0.15, 0.6);
    for (let k = 0; k < 6; k++) {
      const z = -2.15 + k * 0.86;
      b.box(0.03, 0.5, 0.5, GULF.teak, [x - s * 0.81, 0.04 + 0.3, z]);
      for (const dz of [-0.15, 0.15]) b.box(0.035, 0.012, 0.012, GULF.brass, [x - s * 0.825, 0.04 + 0.3, z + dz]);
      // toldo de pano na cor da nação sobre a porta
      a.box(0.22, 0.02, 0.52, '#ffffff', [x - s * 0.92, 0.04 + 0.62, z], [0, 0, s * 0.3]);
    }
  }
  // cobertura da rua: vigas de mangue e esteiras de palha com frestas de luz
  for (let k = 0; k < 9; k++) b.cyl(0.03, 0.03, 2.1, GULF.wood, [0, 0.04 + 0.95, -2.4 + k * 0.6], [0, 0, Math.PI / 2], 5);
  for (let k = 0; k < 8; k++) b.box(1.9, 0.03, 0.42, k % 2 ? '#bfa06e' : '#b0915f', [0, 0.04 + 1.0, -2.1 + k * 0.6]);
  // portais das pontas e a torre de vento no meio
  for (const z of [-2.75, 2.75]) {
    b.box(1.95, 1.25, 0.3, GULF.plaster, [0, 0.04 + 0.625, z]);
    b.box(0.8, 0.9, 0.32, GULF.void, [0, 0.04 + 0.45, z]);
    for (const x of [-0.75, -0.25, 0.25, 0.75]) sharafa(b, x, 0.04 + 1.25, z, 0, 1.1);
  }
  barjeel(b, 1.75, 0.04 + 0.9, 0.4, 0.55, 1.15);
  // sacos de especiarias e cestos na rua
  for (let k = 0; k < 5; k++) b.cyl(0.08, 0.1, 0.16, ['#b5532c', '#d4a531', '#7a8a3a', '#8a4a2a', '#c98b3a'][k]!, [-0.55 + (k % 2) * 1.1, 0.12, -1.8 + k * 0.85], undefined, 7);
  return { base: l.build(), height: 2.4 };
}

/**
 * Telhado de quatro águas em chapa (16/12, referência do responsável: vista aérea de uma cidade tajique, "estilo de
 * Dushanbe"): beiral saliente, caimento baixo e cumeeira ao longo do lado maior.
 */
export function hipRoof(b: PartBuilder, x: number, y: number, z: number, w: number, d: number, h: number, color: string, over = 0.1): void {
  const W = w / 2 + over;
  const D = d / 2 + over;
  const r = Math.max(0, (w - d) / 2);
  const q = Math.max(0, (d - w) / 2);
  b.convex(
    [
      [x - W, y, z - D],
      [x + W, y, z - D],
      [x - W, y, z + D],
      [x + W, y, z + D],
      [x - r, y + h, z - q],
      [x + r, y + h, z + q],
    ],
    color,
  );
  b.box(w + over * 2 + 0.02, 0.03, d + over * 2 + 0.02, color, [x, y - 0.015, z]);
}

/** Bloco tajique caiado com soco de adobe e telhado: de terra com beiral de vigas, ou de quatro águas em chapa. */
function tajikBlock(b: PartBuilder, x: number, z: number, w: number, d: number, h: number, y = 0.04, wall: string = TAJIK.ganch, hip: string | null = TAJIK.roofRed): void {
  b.box(w, h, d, wall, [x, y + h / 2, z]);
  b.box(w + 0.01, 0.1, d + 0.01, TAJIK.adobeDark, [x, y + 0.05, z]);
  if (hip) {
    hipRoof(b, x, y + h + 0.03, z, w, d, Math.min(0.45, Math.min(w, d) * 0.3), hip);
    return;
  }
  b.box(w + 0.14, 0.07, d + 0.14, TAJIK.roofEarth, [x, y + h + 0.035, z]);
  const n = Math.max(3, Math.round(w / 0.2));
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) b.box(0.03, 0.03, 0.07, TAJIK.woodDark, [x - w / 2 + (w * (k + 0.5)) / n, y + h - 0.02, z + s * (d / 2 + 0.02)]);
}

/** Janela de madeira pintada de azul numa face +z. */
export function blueWindow(b: PartBuilder, g: PartBuilder, x: number, y: number, z: number, w = 0.18, h = 0.22): void {
  b.box(w + 0.05, h + 0.05, 0.012, TAJIK.blue, [x, y, z]);
  g.box(w, h, 0.01, '#ffffff', [x, y, z + 0.004]);
  b.box(0.012, h, 0.016, TAJIK.blue, [x, y, z + 0.006]);
}

/** Tajique, casa (1×1): a havli com aivan. */
function tajikHouseModel(): { base: ModelLayers; height: number } {
  return { base: tajikHavli(), height: 1.0 };
}

/** Tajique, residencial (2×2): havli de dois andares com a galeria (aivan) de cima, latada e kat no pátio. */
function tajikResidential(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(3.96, 0.04, 3.96, TAJIK.ground, [0, 0.02, 0]);
  // muro de adobe e portão azul de duas folhas sob um alpendre de madeira
  for (const [x0, x1] of [
    [-1.85, -0.3],
    [0.3, 1.85],
  ] as const)
    b.box(x1 - x0, 0.5, 0.1, TAJIK.adobe, [(x0 + x1) / 2, 0.04 + 0.25, 1.82]);
  for (const s of [-1, 1]) b.box(0.1, 0.5, 1.8, TAJIK.adobe, [s * 1.82, 0.04 + 0.25, 0.95]);
  b.box(0.7, 0.07, 0.3, TAJIK.woodDark, [0, 0.04 + 0.66, 1.82]);
  b.box(0.76, 0.03, 0.36, TAJIK.tile, [0, 0.04 + 0.71, 1.82]);
  for (const k of [-1, 1]) b.box(0.27, 0.5, 0.04, TAJIK.blue, [k * 0.14, 0.04 + 0.25, 1.84]);
  // casa de dois andares nos fundos com as duas galerias
  const h1 = 0.6;
  const h2 = 0.55;
  tajikBlock(b, 0, -1.1, 3.6, 1.4, h1 + h2);
  aivan(b, -1.6, 1.6, -0.4, 0.45, h1 - 0.02, 0.04);
  aivan(b, -1.6, 1.6, -0.4, 0.45, h2 - 0.06, 0.04 + h1 + 0.07);
  for (const x of [-1.2, -0.4, 0.4, 1.2]) {
    blueWindow(b, g, x, 0.04 + 0.34, -0.395);
    blueWindow(b, g, x, 0.04 + h1 + 0.33, -0.395);
  }
  // parapeito de madeira da galeria de cima
  b.box(3.2, 0.03, 0.03, TAJIK.wood, [0, 0.04 + h1 + 0.36, 0.03]);
  for (let k = 0; k < 16; k++) b.box(0.02, 0.2, 0.02, TAJIK.woodDark, [-1.55 + k * 0.207, 0.04 + h1 + 0.25, 0.03]);
  // pátio: latada, kat com a manta, damasqueiros, canteiro
  grapeArbor(b, -1.5, -0.3, 0.6, 1.5, 0.6);
  b.box(0.7, 0.05, 0.45, TAJIK.wood, [-0.9, 0.22, 1.05]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.035, 0.18, 0.035, TAJIK.woodDark, [-0.9 + sx * 0.31, 0.13, 1.05 + sz * 0.19]);
  a.box(0.66, 0.02, 0.4, '#ffffff', [-0.9, 0.255, 1.05]);
  fruitTree(b, 0.9, 0.9);
  fruitTree(b, 1.4, 1.3);
  b.box(0.8, 0.03, 0.35, '#6d5a3e', [0.75, 0.055, 0.3]);
  return { base: l.build(), height: 1.4 };
}

/**
 * Tajique, prefeitura (2×2), no feitio dos hukumat das cidades tajiques de hoje (referência do responsável, 16/12):
 * prédio administrativo branco de três andares com telhado de quatro águas vermelho, entrada central saliente com
 * colunas, e a praça na frente com o mastro alto sobre a base redonda, canteiros geométricos e fontes octogonais.
 */
function tajikCityHall(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(3.96, 0.04, 3.96, TAJIK.paving, [0, 0.02, 0]);
  // prédio nos fundos
  const h = 1.25;
  b.box(3.3, h, 1.2, TAJIK.ganch, [0, 0.04 + h / 2, -1.2]);
  b.box(3.32, 0.1, 1.22, TAJIK.ochre, [0, 0.04 + 0.05, -1.2]);
  for (const y of [0.45, 0.86]) b.box(3.32, 0.025, 1.22, '#d9d2c4', [0, 0.04 + y, -1.2]);
  hipRoof(b, 0, 0.04 + h + 0.02, -1.2, 3.3, 1.2, 0.4, TAJIK.roofRed, 0.12);
  for (let f = 0; f < 3; f++)
    for (let k = 0; k < 9; k++) {
      const x = -1.45 + k * 0.3625;
      if (Math.abs(x) < 0.3) continue;
      g.box(0.16, 0.22, 0.01, '#ffffff', [x, 0.04 + 0.25 + f * 0.41, -0.595]);
      b.box(0.2, 0.03, 0.02, '#d9d2c4', [x, 0.04 + 0.12 + f * 0.41, -0.59]);
    }
  // entrada saliente com colunas e frontão baixo
  b.box(0.7, h + 0.15, 0.3, TAJIK.ganch, [0, 0.04 + (h + 0.15) / 2, -0.47]);
  for (const x of [-0.25, -0.08, 0.08, 0.25]) b.cyl(0.035, 0.04, 0.8, '#f3efe6', [x, 0.04 + 0.4, -0.3], undefined, 8);
  b.box(0.72, 0.08, 0.12, '#f3efe6', [0, 0.04 + 0.84, -0.3]);
  g.box(0.3, 0.5, 0.01, '#ffffff', [0, 0.04 + 0.27, -0.315]);
  hipRoof(b, 0, 0.04 + h + 0.17, -0.47, 0.7, 0.3, 0.18, TAJIK.roofRed, 0.05);
  // praça: eixo central, mastro sobre a base redonda vermelha e branca
  b.box(0.5, 0.012, 2.4, '#e3ddd0', [0, 0.046, 0.75]);
  b.cyl(0.42, 0.45, 0.05, '#b04a3e', [0, 0.065, 0.55], undefined, 16);
  b.cyl(0.3, 0.32, 0.06, '#efe9dc', [0, 0.115, 0.55], undefined, 16);
  b.cyl(0.03, 0.045, 3.2, '#d8d8d4', [0, 0.14 + 1.6, 0.55], undefined, 8);
  a.box(0.8, 0.46, 0.015, '#ffffff', [0.42, 0.14 + 3.0, 0.55]);
  // canteiros em gramado e as fontes octogonais
  for (const sx of [-1, 1]) {
    for (const zc of [0.2, 1.3]) {
      b.box(1.2, 0.03, 0.8, TAJIK.lawn, [sx * 1.15, 0.055, zc]);
      b.box(0.05, 0.032, 0.8, '#e3ddd0', [sx * 1.15, 0.057, zc]);
      for (const dx of [-0.45, 0.45]) b.sphere(0.09, '#4f7d36', [sx * 1.15 + dx, 0.17, zc + 0.3], [1, 1.3, 1], 5);
    }
    b.cyl(0.24, 0.26, 0.07, '#e3ddd0', [sx * 0.62, 0.075, 1.0], undefined, 8);
    b.cyl(0.19, 0.19, 0.02, '#4a8fa3', [sx * 0.62, 0.115, 1.0], undefined, 8);
    b.cyl(0.03, 0.04, 0.16, '#e3ddd0', [sx * 0.62, 0.17, 1.0], undefined, 6);
  }
  b.cyl(0.3, 0.32, 0.07, '#e3ddd0', [0, 0.075, 1.65], undefined, 8);
  b.cyl(0.25, 0.25, 0.02, '#4a8fa3', [0, 0.115, 1.65], undefined, 8);
  // postes de luz ao longo do eixo
  for (const z of [0.0, 1.1]) for (const sx of [-1, 1]) {
    b.cyl(0.012, 0.016, 0.45, '#5a5f63', [sx * 0.33, 0.27, z], undefined, 5);
    b.sphere(0.03, '#f2eedc', [sx * 0.33, 0.5, z], undefined, 5);
  }
  return { base: l.build(), height: 3.4 };
}

/** Tajique, quartel (2×2): recinto de tijolo cru com a portaria no feitio da Fortaleza de Hisor. */
function tajikBarracks(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(3.96, 0.04, 3.96, TAJIK.ground, [0, 0.02, 0]);
  const wh = 0.75;
  for (const [ax, f] of [
    ['x', -1.6],
    ['z', -1.6],
    ['z', 1.6],
  ] as const) {
    if (ax === 'x') b.box(3.3, wh, 0.18, TAJIK.brick, [0, 0.04 + wh / 2, f]);
    else b.box(0.18, wh, 3.3, TAJIK.brick, [f, 0.04 + wh / 2, 0]);
  }
  for (const [x0, x1] of [
    [-1.65, -0.75],
    [0.75, 1.65],
  ] as const)
    b.box(x1 - x0, wh, 0.18, TAJIK.brick, [(x0 + x1) / 2, 0.04 + wh / 2, 1.6]);
  // cinta de barro no alto dos muros
  for (const s of [-1, 1]) {
    b.box(3.36, 0.05, 0.22, TAJIK.adobe, [0, 0.04 + wh + 0.025, s * 1.6]);
    b.box(0.22, 0.05, 3.36, TAJIK.adobe, [s * 1.6, 0.04 + wh + 0.025, 0]);
  }
  hisorGate(b, 0, 1.6, 0.6, 1.45);
  // torres redondas menores nos cantos de trás
  for (const x of [-1.55, 1.55]) {
    b.cyl(0.26, 0.32, 1.05, TAJIK.brick, [x, 0.04 + 0.525, -1.55], undefined, 10);
    b.cyl(0.3, 0.28, 0.06, TAJIK.adobe, [x, 0.04 + 1.08, -1.55], undefined, 10);
  }
  // alojamento com aivan para o pátio
  tajikBlock(b, 0, -0.9, 2.6, 0.9, 0.62, 0.04, TAJIK.adobe, TAJIK.roofGreen);
  aivan(b, -1.2, 1.2, -0.45, 0.35, 0.55, 0.04);
  flagpole(b, a, -1.55, 0.04 + 1.11, -1.55, 1.0);
  return { base: l.build(), height: 2.3 };
}

/** Tajique, mercado (3×3): bazar de bancas sob telhados de madeira em fileiras e a choikhona (casa de chá) com kats. */
function tajikMarket(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(5.96, 0.04, 5.96, TAJIK.ground, [0, 0.02, 0]);
  const goods = ['#d4a531', '#b5532c', '#7a9a3a', '#c98b3a', '#8a4a6a', '#e0c070'];
  // três fileiras de bancas (ao longo de x), cortadas pela rua do meio; cada lado com cobertura sobre postes e a viga
  // pintada
  for (const [row, z] of [-0.9, 0.5, 1.9].entries())
    for (const side of [-1, 1]) {
      const x0 = side * 0.45;
      const x1 = side * 2.5;
      const cx = (x0 + x1) / 2;
      const n = 3;
      for (let k = 0; k <= n; k++) for (const dz of [-0.3, 0.3]) b.cyl(0.025, 0.03, 0.7, TAJIK.wood, [x0 + ((x1 - x0) * k) / n, 0.04 + 0.35, z + dz], undefined, 6);
      b.box(2.1, 0.05, 0.08, TAJIK.woodDark, [cx, 0.04 + 0.72, z + 0.3]);
      b.box(2.1, 0.02, 0.012, TAJIK.tile, [cx, 0.04 + 0.72, z + 0.345]);
      b.box(2.2, 0.05, 0.85, '#9a6c42', [cx, 0.04 + 0.78, z]);
      for (let k = 0; k < n; k++) {
        const x = x0 + ((x1 - x0) * (k + 0.5)) / n;
        b.box(0.6, 0.3, 0.45, TAJIK.wood, [x, 0.04 + 0.15, z - 0.05]);
        for (let m = 0; m < 2; m++) b.sphere(0.075, goods[(k + m + row + (side > 0 ? 2 : 0)) % goods.length]!, [x - 0.13 + m * 0.26, 0.04 + 0.34, z - 0.05], [1.2, 0.7, 1.2], 4);
      }
      // panos bordados (suzani) na cor da nação pendurados na frente das bancas
      a.box(1.9, 0.12, 0.012, '#ffffff', [cx, 0.04 + 0.64, z + 0.42]);
    }
  // portão de entrada da rua: dois pilares entalhados, viga pintada e um telhadinho de terra
  for (const sx of [-1, 1]) aivanColumn(b, sx * 0.4, 0.04, 2.75, 1.15);
  b.box(1.0, 0.09, 0.14, TAJIK.woodDark, [0, 0.04 + 1.2, 2.75]);
  b.box(1.0, 0.03, 0.012, TAJIK.tile, [0, 0.04 + 1.21, 2.83]);
  b.box(1.0, 0.018, 0.012, TAJIK.ochre, [0, 0.04 + 1.17, 2.83]);
  b.box(1.15, 0.06, 0.4, TAJIK.roofEarth, [0, 0.04 + 1.28, 2.75]);
  // choikhona: aivan de colunas altas, telhado de terra e kats com mantas
  // (nos fundos, com o aivan voltado para as bancas)
  tajikBlock(b, 0, -2.45, 4.6, 0.8, 1.0, 0.04, TAJIK.ganch, TAJIK.roofGreen);
  aivan(b, -2.2, 2.2, -2.05, 0.7, 0.9, 0.04);
  for (const x of [-1.4, 0, 1.4]) {
    b.box(0.8, 0.05, 0.42, TAJIK.wood, [x, 0.26, -1.68]);
    a.box(0.76, 0.02, 0.38, '#ffffff', [x, 0.295, -1.68]);
  }
  return { base: l.build(), height: 1.6 };
}

// ------------------------------------------------------------------ prédios cívicos e de produção (1.8.44)
//
// Cada modelo parte de uma referência real (ver `docs/ARQUITETURA_DO_DESERTO.md`, seção 1.8.44), sem citar pessoas,
// governantes ou sedes de poder de hoje, sem emblema nenhum (o hospital se reconhece pela forma, nunca por cruz ou
// crescente) e sem escrita.

/** Arco pleno (semicírculo sobre pés retos) de vão `w`, nascendo em `s`. */
function roundArch(w: number, s: number): [number, number][] {
  const r = w / 2;
  const pts: [number, number][] = [[-r, 0]];
  for (let k = 0; k <= 5; k++) {
    const t = Math.PI - (Math.PI * k) / 5;
    pts.push([Math.cos(t) * r, s + Math.sin(t) * r]);
  }
  pts.push([r, 0]);
  return pts;
}

/**
 * Galeria em arcos numa face (Golfo): vãos escuros em arco pleno ao longo de `len`, centrados em (cx, cz) na face,
 * voltados pelo giro `rotY` (0 = +z, π/2 = +x), com o parapeito de madeira quando `rail`.
 */
export function gulfArcade(b: PartBuilder, cx: number, cz: number, len: number, rotY: number, y0: number, h: number, rail = false): void {
  const n = Math.max(2, Math.round(len / 0.5));
  const aw = (len / n) * 0.68;
  const c = Math.cos(rotY);
  const sn = Math.sin(rotY);
  for (let i = 0; i < n; i++) {
    const lx = -len / 2 + (len * (i + 0.5)) / n;
    b.side(roundArch(aw, h - aw / 2 - 0.02), 0.014, GULF.void, [cx + c * lx, y0, cz - sn * lx], [0, rotY, 0]);
  }
  if (rail) b.box(len, 0.05, 0.03, GULF.teak, [cx + sn * 0.02, y0 + 0.2, cz + c * 0.02], [0, rotY, 0]);
}

/** Ghaf (Prosopis cineraria), a árvore nativa do Golfo: tronco torto e copa larga, baixa, de folha miúda cinza-verde. */
function ghafTree(b: PartBuilder, x: number, z: number, k = 1): void {
  b.cyl(0.03 * k, 0.05 * k, 0.4 * k, '#6b5a45', [x, 0.04 + 0.2 * k, z], [0.1, 0, 0.12], 6);
  b.sphere(0.36 * k, '#7d8a5c', [x + 0.04, 0.04 + 0.5 * k, z], [1.15, 0.5, 1], 7);
  b.sphere(0.24 * k, '#8b9868', [x - 0.12 * k, 0.04 + 0.42 * k, z + 0.1 * k], [1.2, 0.45, 1], 6);
}

/** Choupo (terak), a árvore alta e estreita que margeia ruas, canais e pátios no Tajiquistão. */
export function poplar(b: PartBuilder, x: number, z: number, h = 1.5): void {
  b.cyl(0.018, 0.026, h * 0.3, '#8f8a78', [x, 0.04 + h * 0.15, z], undefined, 5);
  b.sphere(0.13, '#587e3a', [x, 0.04 + h * 0.62, z], [1, (h * 0.78) / 0.26, 1], 6);
}

/** Plátano (chinar), árvore de copa enorme e casca clara que faz sombra em praças e jardins tajiques. */
export function chinar(b: PartBuilder, x: number, z: number, k = 1): void {
  b.cyl(0.05 * k, 0.08 * k, 0.6 * k, '#a59c86', [x, 0.04 + 0.3 * k, z], undefined, 7);
  b.sphere(0.5 * k, TAJIK.leaf, [x, 0.04 + 0.85 * k, z], [1, 0.72, 1], 8);
  b.sphere(0.32 * k, '#5d8c40', [x + 0.25 * k, 0.04 + 1.0 * k, z - 0.12 * k], [1, 0.8, 1], 7);
  b.sphere(0.3 * k, '#46722f', [x - 0.28 * k, 0.04 + 0.78 * k, z + 0.15 * k], [1, 0.8, 1], 7);
}

/** Janela de moldura azul numa face ±x (`s` = lado). */
export function blueWindowX(b: PartBuilder, g: PartBuilder, x: number, y: number, z: number, s: number, w = 0.18, h = 0.22): void {
  b.box(0.012, h + 0.05, w + 0.05, TAJIK.blue, [x + s * 0.006, y, z]);
  g.box(0.01, h, w, '#ffffff', [x + s * 0.012, y, z]);
}

/**
 * Golfo, Centro de Comando (3×3): casa-sede de pátio no feitio das grandes casas do bairro histórico de Al Shindagha
 * (Dubai, fim do séc. XIX): dois andares de coral e gesso em U em volta do pátio, galerias em arco viradas para dentro,
 * quatro torres de vento nos cantos, muro de frente com o portão; mastro com a bandeira e a antena de rádio.
 */
function gulfHQ(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(5.96, 0.04, 5.96, GULF.ground, [0, 0.02, 0]);
  b.box(3.1, 0.012, 2.9, GULF.court, [0, 0.046, 0.35]);
  const h = 1.9;
  // blocos lisos por dentro (as galerias fazem a face do pátio); nichos só nas faces de fora
  gulfBlock(b, 0, -1.9, 5.0, 1.5, h, 0.04, GULF.plaster, true);
  for (const s of [-1, 1]) gulfBlock(b, s * 2.05, 0.35, 0.9, 3.0, h, 0.04, GULF.plaster, true);
  niches(b, 'x', -2.3, 2.3, -2.65, -1, 0.04 + h * 0.12, h * 0.7);
  for (const s of [-1, 1]) niches(b, 'z', -1.0, 1.7, s * 2.5, s, 0.04 + h * 0.12, h * 0.7);
  // galerias do pátio, nos dois andares
  gulfArcade(b, 0, -1.14, 3.0, 0, 0.06, 0.85);
  gulfArcade(b, 0, -1.14, 3.0, 0, 1.0, 0.8, true);
  for (const s of [-1, 1]) {
    gulfArcade(b, s * 1.59, 0.35, 2.7, -s * (Math.PI / 2), 0.06, 0.85);
    gulfArcade(b, s * 1.59, 0.35, 2.7, -s * (Math.PI / 2), 1.0, 0.8, true);
  }
  // muro da frente e o portão
  fortWall(b, 'x', -1.6, -0.5, 1.8, 0.9, 0.14, GULF.coral, GULF.coral);
  fortWall(b, 'x', 0.5, 1.6, 1.8, 0.9, 0.14, GULF.coral, GULF.coral);
  b.box(1.0, 1.35, 0.26, GULF.plaster, [0, 0.04 + 0.675, 1.8]);
  for (const x of [-0.3, 0, 0.3]) sharafa(b, x, 0.04 + 1.35, 1.8, 0, 1.1);
  gulfDoor(b, 0, 1.935, 0.36, 0.62);
  // torres de vento nos cantos dos fundos (os quartos de verão), uma menor na ala da frente
  barjeel(b, -2.1, 0.04 + h, -2.2, 0.5, 1.0);
  barjeel(b, 2.1, 0.04 + h, -2.2, 0.5, 1.0);
  barjeel(b, 2.05, 0.04 + h, 1.35, 0.42, 0.8);
  datePalm(b, -0.8, 0.9, 1.1);
  datePalm(b, 0.9, 0.2, 0.95);
  flagpole(b, a, 0, 0.04 + h + 0.05, -1.9, 1.3);
  // antena de rádio de comando (treliça simples)
  b.cyl(0.018, 0.03, 1.5, '#8a8478', [1.0, 0.04 + h + 0.75, -2.1], undefined, 5);
  for (const y of [0.5, 0.9, 1.25]) b.box(0.3 - y * 0.12, 0.015, 0.015, '#8a8478', [1.0, 0.04 + h + y, -2.1]);
  return { base: l.build(), height: 3.6 };
}

/**
 * Golfo, armazém (3×3): os depósitos de mercadoria do porto antigo (Deira, Al Ras): fileiras de depósitos de coral com
 * portas de teca, pátio de carga sob a cobertura de palha de palmeira (arish) em postes de mangue, caixas, sacos,
 * cestos de folha de palmeira e jarras de barro; a lona na cor da nação.
 */
function gulfWarehouse(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(5.96, 0.04, 5.96, GULF.ground, [0, 0.02, 0]);
  b.box(4.0, 0.012, 3.6, GULF.court, [0.6, 0.046, 0.6]);
  gulfBlock(b, 0, -2.3, 5.4, 1.2, 1.0, 0.04, GULF.coral, true);
  gulfBlock(b, -2.3, 0.6, 1.2, 4.0, 1.0, 0.04, GULF.coral, true);
  niches(b, 'x', -2.6, 2.6, -2.9, -1, 0.15, 0.65);
  for (let k = 0; k < 7; k++) gulfDoor(b, -2.3 + k * 0.77, -1.69, 0.36, 0.55);
  for (let k = 0; k < 5; k++) {
    const z = -1.0 + k * 0.8;
    b.box(0.03, 0.61, 0.44, GULF.shade, [-1.69, 0.04 + 0.3, z]);
    b.box(0.03, 0.55, 0.36, GULF.teak, [-1.68, 0.04 + 0.275, z]);
    for (const dz of [-0.1, 0.1]) b.box(0.01, 0.014, 0.014, GULF.brass, [-1.665, 0.04 + 0.3, z + dz]);
  }
  barjeel(b, 1.8, 1.04, -2.4, 0.42, 0.8);
  // cobertura de palha sobre o pátio de carga
  for (const x of [-0.6, 0.9, 2.4]) for (const z of [-0.9, 1.3]) b.cyl(0.03, 0.035, 1.05, GULF.wood, [x, 0.04 + 0.525, z], undefined, 5);
  for (const z of [-0.9, 1.3]) b.cyl(0.03, 0.03, 3.3, GULF.wood, [0.9, 1.1, z], [0, 0, Math.PI / 2], 5);
  for (let k = 0; k < 6; k++) b.box(3.4, 0.03, 0.42, k % 2 ? '#bfa06e' : '#b0915f', [0.9, 1.14, -1.0 + k * 0.48]);
  // mercadoria: caixas, sacos, cestos e jarras
  for (const [x, z, n] of [
    [-0.3, -0.4, 3],
    [0.2, -0.3, 2],
    [1.6, 0.3, 2],
  ] as const)
    for (let k = 0; k < n; k++) b.box(0.32, 0.26, 0.32, k % 2 ? '#8a6a44' : '#7a5c3a', [x, 0.04 + 0.13 + k * 0.26, z]);
  for (let k = 0; k < 6; k++) b.sphere(0.13, '#c9b48a', [0.4 + (k % 3) * 0.26, 0.13, 1.0 + Math.floor(k / 3) * 0.24], [1, 0.7, 1.2], 5);
  for (let k = 0; k < 4; k++) b.cyl(0.11, 0.08, 0.2, '#b89456', [2.2 + (k % 2) * 0.26, 0.14, -0.4 + Math.floor(k / 2) * 0.28], undefined, 7);
  for (let k = 0; k < 3; k++) b.sphere(0.12, '#a5643a', [-1.2 + k * 0.28, 0.16, 2.3], [1, 1.25, 1], 6);
  // pilha coberta com lona na cor da nação
  b.box(0.9, 0.45, 0.7, '#7a5c3a', [0.9, 0.04 + 0.225, 2.1]);
  a.box(0.96, 0.04, 0.76, '#ffffff', [0.9, 0.5, 2.1]);
  a.box(0.96, 0.3, 0.02, '#ffffff', [0.9, 0.36, 2.47]);
  return { base: l.build(), height: 2.0 };
}

/**
 * Golfo, fazenda (2×2): palmeiral irrigado pelo falaj (os canais de Al Ain, patrimônio da UNESCO): canal de gesso com
 * água correndo e os ramais, tamareiras em fileira com alfafa por baixo, muro baixo de barro, poço com a armação de
 * madeira e roldana, casinha de barro e o abrigo de palha (arish) com o pano na cor da nação.
 */
function gulfFarm(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(3.96, 0.04, 3.96, GULF.ground, [0, 0.02, 0]);
  // canal principal e ramais
  b.box(3.7, 0.1, 0.16, GULF.plaster, [0, 0.09, -0.2]);
  b.box(3.7, 0.02, 0.08, '#4f8fa0', [0, 0.135, -0.2]);
  for (const x of [-0.95, 0.65]) {
    b.box(0.12, 0.08, 1.85, GULF.plaster, [x, 0.08, 0.83]);
    b.box(0.06, 0.02, 1.85, '#4f8fa0', [x, 0.115, 0.83]);
  }
  // canteiros de alfafa e as tamareiras
  for (const x of [-1.45, -0.15, 1.35]) b.box(0.9, 0.05, 1.7, '#6e8f3e', [x, 0.065, 0.85]);
  for (const x of [-1.6, -1.0, -0.4, 0.2, 1.0, 1.6]) for (const z of [0.25, 1.05, 1.7]) datePalm(b, x, z, 0.8 + ((x * 7 + z * 3) % 0.3));
  // muro baixo de barro nos fundos e nos lados
  b.box(3.9, 0.3, 0.1, GULF.mud, [0, 0.19, -1.9]);
  for (const s of [-1, 1]) b.box(0.1, 0.3, 3.8, GULF.mud, [s * 1.92, 0.19, 0]);
  // casinha de barro e o arish
  gulfBlock(b, 1.2, -1.25, 1.0, 0.9, 0.6, 0.04, GULF.mud, true);
  gulfDoor(b, 1.2, -0.79, 0.2, 0.36);
  b.box(0.8, 0.5, 0.7, '#b39567', [0.2, 0.29, -1.3]);
  b.box(0.88, 0.04, 0.78, '#a8885a', [0.2, 0.56, -1.3]);
  b.box(0.26, 0.36, 0.02, GULF.void, [0.2, 0.22, -0.945]);
  a.box(0.3, 0.36, 0.015, '#ffffff', [0.2, 0.25, -0.93], [0.15, 0, 0]);
  // poço: boca de pedra, armação de madeira e roldana
  b.cyl(0.2, 0.22, 0.18, GULF.coral, [-1.25, 0.13, -1.25], undefined, 10);
  b.cyl(0.15, 0.15, 0.02, GULF.void, [-1.25, 0.225, -1.25], undefined, 10);
  for (const s of [-1, 1]) b.box(0.05, 0.62, 0.05, GULF.wood, [-1.25 + s * 0.24, 0.35, -1.25]);
  b.box(0.56, 0.05, 0.05, GULF.wood, [-1.25, 0.66, -1.25]);
  b.cyl(0.05, 0.05, 0.04, GULF.teak, [-1.25, 0.6, -1.25], [0, 0, Math.PI / 2], 8);
  return { base: l.build(), height: 1.6 };
}

/**
 * Golfo, escola (2×2): no feitio da Escola Al Ahmadiya (Dubai, 1912), a primeira escola formal da cidade: dois andares
 * em volta de um pátio, galerias em arco viradas para dentro com parapeito de madeira, painel de gesso entalhado sobre
 * a porta da frente, janelas de venezianas de teca, uma torre de vento e a árvore ghaf no pátio.
 */
function gulfSchool(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(3.96, 0.04, 3.96, GULF.ground, [0, 0.02, 0]);
  b.box(1.7, 0.012, 1.7, GULF.court, [0, 0.046, 0]);
  const h = 1.3;
  gulfBlock(b, 0, 1.3, 3.5, 0.9, h, 0.04, GULF.plaster, true);
  gulfBlock(b, 0, -1.3, 3.5, 0.9, h, 0.04, GULF.plaster, true);
  for (const s of [-1, 1]) gulfBlock(b, s * 1.3, 0, 0.9, 1.7, h, 0.04, GULF.plaster, true);
  // nichos nas faces de fora
  for (const s of [-1, 1]) {
    niches(b, 'x', -1.6, 1.6, s * 1.75, s, 0.16, 0.95);
    niches(b, 'z', -1.6, 1.6, s * 1.75, s, 0.16, 0.95);
  }
  // galerias do pátio nos dois andares
  for (const [cx, cz, r] of [
    [0, 0.84, Math.PI],
    [0, -0.84, 0],
    [-0.84, 0, Math.PI / 2],
    [0.84, 0, -Math.PI / 2],
  ] as const) {
    gulfArcade(b, cx, cz, 1.6, r, 0.06, 0.6);
    gulfArcade(b, cx, cz, 1.6, r, 0.7, 0.55, true);
  }
  // porta da frente sob o painel de gesso entalhado (losangos e frisos, sem escrita)
  b.box(0.8, 1.12, 0.06, GULF.plaster, [0, 0.04 + 0.56, 1.78]);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) b.box(0.07, 0.07, 0.012, GULF.shade, [-0.24 + c * 0.16, 0.04 + 0.76 + r * 0.14, 1.815], [0, 0, Math.PI / 4]);
  b.box(0.74, 0.03, 0.012, GULF.shade, [0, 0.04 + 0.66, 1.815]);
  gulfDoor(b, 0, 1.815, 0.3, 0.5);
  for (const x of [-1.25, -0.7, 0.7, 1.25]) {
    b.box(0.2, 0.26, 0.02, GULF.teak, [x, 0.04 + 0.95, 1.765]);
    b.box(0.24, 0.03, 0.04, GULF.shade, [x, 0.04 + 0.8, 1.77]);
  }
  barjeel(b, 1.3, 0.04 + h, -1.3, 0.45, 0.9);
  ghafTree(b, 0.1, 0.05, 0.85);
  flagpole(b, a, -1.4, 0.04 + h + 0.05, 1.4, 0.8);
  return { base: l.build(), height: 2.6 };
}

/**
 * Golfo, hospital (2×2): no feitio do primeiro hospital de Dubai (anos 1950): bloco branco baixo de dois andares, varanda
 * comprida de pilares quadrados na frente, janelas de cima com treliça de madeira, caixa-d'água no telhado, o alpendre
 * da entrada das ambulâncias e o jardim de tamareiras. Sem emblema: o toldo da entrada leva a cor da nação.
 */
function gulfHospital(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(3.96, 0.04, 3.96, GULF.ground, [0, 0.02, 0]);
  const h = 1.2;
  b.box(3.4, h, 1.6, GULF.plaster, [0, 0.04 + h / 2, -0.9]);
  b.box(3.46, 0.08, 1.66, '#efe6d0', [0, 0.04 + h + 0.04, -0.9]);
  // varanda de pé-direito duplo: piso, pilares e laje
  b.box(3.4, 0.05, 0.62, '#d6c8a8', [0, 0.065, 0.2]);
  for (let k = 0; k < 8; k++) b.box(0.1, h, 0.1, GULF.plaster, [-1.6 + k * (3.2 / 7), 0.04 + h / 2, 0.45]);
  b.box(3.5, 0.08, 0.78, GULF.plaster, [0, 0.04 + h - 0.02, 0.15]);
  // portas e janelas embaixo, treliças de madeira em cima
  for (let k = 0; k < 7; k++) {
    const x = -1.35 + k * 0.45;
    b.box(0.2, 0.4, 0.012, GULF.teak, [x, 0.04 + 0.22, -0.094]);
    b.box(0.24, 0.3, 0.04, GULF.teak, [x, 0.04 + 0.85, -0.1]);
    for (let j = 0; j < 4; j++) b.box(0.012, 0.26, 0.045, GULF.wood, [x - 0.09 + j * 0.06, 0.04 + 0.85, -0.095]);
  }
  for (let k = 0; k < 4; k++) g.box(0.16, 0.2, 0.01, '#ffffff', [-1.2 + k * 0.8, 0.04 + 0.85, -1.705]);
  // caixa-d'água no telhado
  b.cyl(0.22, 0.22, 0.36, '#c9c2b0', [1.1, 0.04 + h + 0.3, -1.2], undefined, 10);
  for (const s of [-1, 1]) b.box(0.04, 0.14, 0.04, '#8a8478', [1.1 + s * 0.15, 0.04 + h + 0.08, -1.2]);
  // alpendre da entrada das ambulâncias, com o toldo na cor da nação
  for (const [x, z] of [
    [-1.6, 0.6],
    [-0.6, 0.6],
    [-1.6, 1.5],
    [-0.6, 1.5],
  ] as const)
    b.box(0.06, 0.75, 0.06, GULF.plaster, [x, 0.04 + 0.375, z]);
  b.box(1.2, 0.06, 1.1, GULF.plaster, [-1.1, 0.04 + 0.78, 1.05]);
  a.box(1.22, 0.06, 0.03, '#ffffff', [-1.1, 0.04 + 0.74, 1.61]);
  b.box(1.0, 0.012, 1.6, '#cfc4ad', [-1.1, 0.046, 1.1]);
  // jardim
  for (const x of [0.5, 1.4]) b.box(0.7, 0.12, 1.0, '#5d7a3a', [x, 0.1, 1.2]);
  datePalm(b, 0.5, 1.2, 0.95);
  datePalm(b, 1.45, 1.35, 1.1);
  return { base: l.build(), height: 2.0 };
}

/**
 * Tajique, Centro de Comando (3×3): prédio cívico no feitio dos edifícios públicos de Dushanbe (não imita nenhuma sede
 * de poder): bloco branco de dois andares em U com torre central mais alta, pórtico de pilares de capitel de ganch,
 * moldura de azulejo turquesa na entrada da torre, telhados verdes de quatro águas, praça com gramados e o mastro.
 */
function tajikHQ(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(5.96, 0.04, 5.96, TAJIK.ground, [0, 0.02, 0]);
  b.box(4.6, 0.014, 1.9, TAJIK.paving, [0, 0.047, 1.9]);
  for (const s of [-1, 1]) b.box(1.2, 0.05, 1.0, TAJIK.lawn, [s * 1.6, 0.065, 2.2]);
  tajikBlock(b, 0, -1.4, 4.6, 1.6, 1.6, 0.04, TAJIK.ganch, TAJIK.roofGreen);
  for (const s of [-1, 1]) tajikBlock(b, s * 1.85, 0.4, 0.9, 2.0, 1.2, 0.04, TAJIK.ganch, TAJIK.roofGreen);
  tajikBlock(b, 0, -1.25, 1.3, 1.2, 2.5, 0.04, TAJIK.ganch, TAJIK.roofGreen);
  // pórtico de pilares com capitel de ganch
  b.box(2.5, 0.08, 0.8, TAJIK.stone, [0, 0.08, -0.2]);
  for (let k = 0; k < 6; k++) {
    const x = -1.05 + k * 0.42;
    b.box(0.1, 1.35, 0.1, TAJIK.ganch, [x, 0.12 + 0.675, 0.1]);
    b.box(0.16, 0.06, 0.16, TAJIK.ochre, [x, 0.12 + 1.37, 0.1]);
  }
  b.box(2.6, 0.12, 0.8, TAJIK.ganch, [0, 1.6, -0.25]);
  b.box(2.62, 0.03, 0.012, TAJIK.tile, [0, 1.6, 0.156]);
  // entrada da torre: moldura de azulejo e painel lápis
  b.box(0.7, 1.0, 0.012, TAJIK.tile, [0, 0.62, -0.64]);
  b.box(0.56, 0.86, 0.014, TAJIK.lapis, [0, 0.6, -0.635]);
  g.box(0.36, 0.6, 0.01, '#ffffff', [0, 0.42, -0.628]);
  // janelas azuis
  for (const y of [0.55, 1.2]) {
    for (const x of [-2.05, -1.65, -1.25, 1.25, 1.65, 2.05]) blueWindow(b, g, x, y, -0.594);
    for (const x of [-0.4, 0.4]) blueWindow(b, g, x, y + 0.75, -0.644);
  }
  for (const s of [-1, 1]) for (const x of [-0.2, 0.2]) blueWindow(b, g, s * 1.85 + x, 0.6, 1.406);
  // mastro da praça sobre base redonda
  b.cyl(0.3, 0.34, 0.12, TAJIK.stone, [0, 0.1, 2.3], undefined, 10);
  flagpole(b, a, 0, 0.16, 2.3, 2.0);
  for (const x of [-2.4, 2.4]) b.sphere(0.16, TAJIK.leaf, [x, 0.2, 2.6], [1, 0.8, 1], 6);
  return { base: l.build(), height: 3.4 };
}

/**
 * Tajique, armazém (3×3): depósito de adobe (anbor) de telhado de terra com beiral de vigas e a galeria de colunas de
 * madeira (aivan) na frente para a carga, portas azuis, um galpão caiado de telhado vermelho, fardos de algodão,
 * sacos, a carroça de rodas altas (arba) e a fileira de choupos; o pano sobre os fardos na cor da nação.
 */
function tajikWarehouse(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(5.96, 0.04, 5.96, TAJIK.ground, [0, 0.02, 0]);
  tajikBlock(b, -0.3, -1.9, 4.8, 1.6, 1.1, 0.04, TAJIK.adobe, null);
  aivan(b, -2.6, 2.0, -1.1, 0.6, 1.0, 0.04);
  for (let k = 0; k < 5; k++) b.box(0.36, 0.6, 0.03, TAJIK.blue, [-2.1 + k * 0.92, 0.04 + 0.35, -1.085]);
  tajikBlock(b, 2.1, 0.3, 1.4, 2.2, 1.0, 0.04, TAJIK.ganch, TAJIK.roofRed);
  b.box(0.03, 0.6, 0.7, TAJIK.blue, [1.385, 0.04 + 0.35, 0.3]);
  // fardos de algodão amarrados, com o pano por cima
  for (let k = 0; k < 6; k++) {
    const x = -1.9 + (k % 3) * 0.46;
    const y = 0.04 + 0.16 + Math.floor(k / 3) * 0.32;
    b.box(0.42, 0.3, 0.32, '#f1ede4', [x, y, 0.4]);
    for (const dx of [-0.1, 0.1]) b.box(0.02, 0.31, 0.33, TAJIK.woodDark, [x + dx, y, 0.4]);
  }
  a.box(1.4, 0.03, 0.4, '#ffffff', [-1.44, 0.04 + 0.64, 0.4]);
  for (let k = 0; k < 5; k++) b.sphere(0.13, '#c9b48a', [-0.6 + k * 0.26, 0.13, 1.1], [1, 0.7, 1.2], 5);
  // arba: carroça de rodas altas, varais à frente
  const cx = 0.7;
  const cz = 1.6;
  for (const s of [-1, 1]) {
    b.cyl(0.36, 0.36, 0.04, TAJIK.wood, [cx + s * 0.34, 0.4, cz], [0, 0, Math.PI / 2], 12);
    b.cyl(0.3, 0.3, 0.05, TAJIK.void, [cx + s * 0.34, 0.4, cz], [0, 0, Math.PI / 2], 12);
    for (let k = 0; k < 4; k++) b.box(0.03, 0.6, 0.03, TAJIK.woodDark, [cx + s * 0.34, 0.4, cz], [(k * Math.PI) / 4, 0, 0]);
  }
  b.box(0.6, 0.06, 0.8, TAJIK.wood, [cx, 0.62, cz]);
  for (const s of [-1, 1]) b.box(0.04, 0.04, 1.0, TAJIK.woodDark, [cx + s * 0.22, 0.5, cz + 0.8], [0.35, 0, 0]);
  for (let k = 0; k < 5; k++) poplar(b, -2.7, -0.3 + k * 0.6, 1.5);
  return { base: l.build(), height: 2.2 };
}

/**
 * Tajique, fazenda (2×2): pomar de damasco do vale de Isfara: damasqueiros em fileira com as valas de irrigação (aryk),
 * casinha caiada de telhado de terra com os damascos secando em tabuleiros no telhado, o kat debaixo da árvore com a
 * manta na cor da nação e os choupos na beira.
 */
function tajikFarm(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(3.96, 0.04, 3.96, TAJIK.ground, [0, 0.02, 0]);
  for (const x of [-1.0, -0.2]) {
    b.box(0.16, 0.03, 3.3, '#9c8460', [x, 0.055, 0.45]);
    b.box(0.08, 0.02, 3.3, '#4f8fa0', [x, 0.065, 0.45]);
  }
  for (const x of [-1.4, -0.6, 0.2]) for (const z of [-0.2, 0.6, 1.4]) {
    fruitTree(b, x, z);
    for (let k = 0; k < 3; k++) b.sphere(0.025, '#e08a2a', [x + Math.cos(k * 2.1) * 0.15, 0.42, z + Math.sin(k * 2.1) * 0.15], undefined, 4);
  }
  // casinha e os damascos secando no telhado
  tajikBlock(b, 1.1, -1.2, 1.3, 1.0, 0.6, 0.04, TAJIK.ganch, null);
  aivan(b, 0.5, 1.7, -0.7, 0.35, 0.55, 0.04);
  for (let k = 0; k < 4; k++) {
    const x = 0.75 + (k % 2) * 0.5;
    const z = -1.45 + Math.floor(k / 2) * 0.45;
    b.box(0.42, 0.02, 0.34, TAJIK.wood, [x, 0.04 + 0.68, z]);
    b.box(0.38, 0.015, 0.3, '#e08a2a', [x, 0.04 + 0.7, z]);
  }
  for (let k = 0; k < 2; k++) {
    b.box(0.5, 0.25, 0.04, TAJIK.woodDark, [-1.2 + k * 0.6, 0.165, -1.5]);
    b.box(0.5, 0.015, 0.34, '#e08a2a', [-1.2 + k * 0.6, 0.3, -1.38]);
  }
  // kat com a manta
  b.box(0.7, 0.12, 0.6, TAJIK.wood, [0.95, 0.1, 0.95]);
  for (const s of [-1, 1]) b.box(0.7, 0.14, 0.03, TAJIK.woodDark, [0.95, 0.23, 0.95 + s * 0.29]);
  a.box(0.6, 0.02, 0.5, '#ffffff', [0.95, 0.17, 0.95]);
  for (let k = 0; k < 4; k++) poplar(b, 1.82, -0.2 + k * 0.6, 1.4);
  return { base: l.build(), height: 1.6 };
}

/**
 * Tajique, escola (2×2): escola de Dushanbe: dois andares caiados em L com as fileiras de janelas de moldura azul,
 * telhado verde de quatro águas, a galeria de colunas (aivan) no térreo, pátio com a trave de futebol e os choupos.
 */
function tajikSchool(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(3.96, 0.04, 3.96, TAJIK.ground, [0, 0.02, 0]);
  b.box(2.6, 0.012, 2.2, TAJIK.paving, [0.5, 0.046, 0.6]);
  tajikBlock(b, -0.2, -1.2, 3.4, 1.2, 1.25, 0.04, TAJIK.ganch, TAJIK.roofGreen);
  tajikBlock(b, -1.4, 0.4, 1.0, 2.0, 1.25, 0.04, TAJIK.ganch, TAJIK.roofGreen);
  for (const y of [0.42, 0.98]) {
    for (let k = 0; k < 5; k++) blueWindow(b, g, -0.55 + k * 0.42, y, -0.594);
    for (let k = 0; k < 4; k++) blueWindowX(b, g, -0.9, y, -0.25 + k * 0.42, 1);
  }
  aivan(b, -0.8, 1.45, -0.6, 0.45, 0.62, 0.04);
  // trave de futebol e banco
  for (const s of [-1, 1]) b.box(0.03, 0.3, 0.03, '#f2f0ea', [1.2, 0.19, 0.9 + s * 0.3]);
  b.box(0.03, 0.03, 0.63, '#f2f0ea', [1.2, 0.34, 0.9]);
  b.box(0.5, 0.05, 0.14, TAJIK.wood, [0.2, 0.15, 1.5]);
  for (let k = 0; k < 4; k++) poplar(b, -0.6 + k * 0.7, 1.82, 1.5);
  flagpole(b, a, 1.6, 0.04, -0.3, 1.3);
  return { base: l.build(), height: 2.0 };
}

/**
 * Tajique, hospital (2×2): bloco caiado de três andares de telhado vermelho de quatro águas, três fileiras de janelas
 * azuis, entrada sob o aivan de colunas, jardim com o plátano (chinar), o tanque d'água (hauz) e bancos. Sem emblema:
 * a bandeira da nação no mastro do jardim.
 */
function tajikHospital(): { base: ModelLayers; height: number } {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(3.96, 0.04, 3.96, TAJIK.ground, [0, 0.02, 0]);
  b.box(3.6, 0.05, 2.0, TAJIK.lawn, [0, 0.065, 0.85]);
  b.box(0.8, 0.012, 2.0, TAJIK.paving, [0, 0.095, 0.85]);
  tajikBlock(b, 0, -1.0, 3.4, 1.4, 1.65, 0.04, TAJIK.ganch, TAJIK.roofRed);
  for (const y of [0.38, 0.88, 1.38]) for (let k = 0; k < 8; k++) {
    const x = -1.45 + k * 0.415;
    if (Math.abs(x) < 0.4 && y < 0.5) continue;
    blueWindow(b, g, x, y, -0.294);
  }
  aivan(b, -0.55, 0.55, -0.3, 0.55, 0.7, 0.04);
  g.box(0.4, 0.5, 0.01, '#ffffff', [0, 0.32, -0.29]);
  chinar(b, -1.15, 1.0, 1);
  // hauz: tanque de pedra com água
  b.box(0.95, 0.12, 0.65, TAJIK.stone, [0.95, 0.12, 0.95]);
  b.box(0.8, 0.02, 0.5, '#4f8fa0', [0.95, 0.18, 0.95]);
  for (const z of [0.4, 1.5]) b.box(0.5, 0.05, 0.14, TAJIK.wood, [0.95, 0.16, z]);
  flagpole(b, a, 1.7, 0.09, 1.7, 1.2);
  return { base: l.build(), height: 2.3 };
}

/** Prédios que no mapa Deserto trocam de modelo pela tradição da nação. */
export const DESERT_MODELS: readonly BuildingType[] = ['house', 'residential', 'city_hall', 'barracks', 'market', 'hq', 'warehouse', 'farm', 'school', 'hospital'];

/** Modelo de cada prédio nas duas tradições (Golfo, tajique). */
const DESERT_BUILDERS: Record<string, [() => { base: ModelLayers; height: number }, () => { base: ModelLayers; height: number }]> = {
  house: [gulfHouseModel, tajikHouseModel],
  residential: [gulfResidential, tajikResidential],
  city_hall: [gulfCityHall, tajikCityHall],
  barracks: [gulfBarracks, tajikBarracks],
  market: [gulfMarket, tajikMarket],
  hq: [gulfHQ, tajikHQ],
  warehouse: [gulfWarehouse, tajikWarehouse],
  farm: [gulfFarm, tajikFarm],
  school: [gulfSchool, tajikSchool],
  hospital: [gulfHospital, tajikHospital],
};

const modelCache = new Map<string, { base: ModelLayers; height: number }>();

/**
 * Modelo da tradição (centrado na origem, piso em y = 0, frente para +z) ou null para os tipos que ficam como são. Sem
 * os módulos de melhoria (o nível continua no painel).
 */
export function desertModel(type: BuildingType, tradition: DesertTradition): { base: ModelLayers; height: number } | null {
  if (!DESERT_MODELS.includes(type)) return null;
  const key = `${type}:${tradition}`;
  let m = modelCache.get(key);
  if (!m) {
    m = DESERT_BUILDERS[type]![tradition === 'gulf' ? 0 : 1]();
    // altura do modelo pelo que foi desenhado (barra de vida, peças de era e câmera usam)
    let top = 0;
    for (const geo of [m.base.body, m.base.accent, m.base.glass]) {
      if (!geo.getAttribute('position')) continue;
      geo.computeBoundingBox();
      top = Math.max(top, geo.boundingBox!.max.y);
    }
    m.height = Math.max(m.height * 0.6, top);
    modelCache.set(key, m);
  }
  return m;
}

/** Esquece os modelos guardados (as geometrias são descartadas por `disposeBuildingModels`). */
export function forgetDesertModels(): void {
  modelCache.clear();
}
