import * as THREE from 'three';
import { layers, modelDetail, type PartBuilder, type ModelLayers } from './kit.ts';
import { box, cyl, finishPart } from './soldierPrims.ts';
import { canvas, deckPaint, frustum, hullBand, hullLathe, hullPaint, line, rubber, shipHull, smoothProfile, steel, ANTIFOUL, type HullShape, type Lines } from './navalKit.ts';

/**
 * Navios, low poly, frente para +x e origem na linha d'água (o casco afunda abaixo de y = 0).
 *
 * 14/12 (reforma naval, `docs/NAVIOS_REDESENHO.md`): cascos em seções (`navalKit.shipHull`) com linhas próprias de cada
 * navio, em vez do mesmo polígono extrudado; hierarquia de formas (casco e superestrutura leem de longe; mastros,
 * armas e botes de média distância; guarda-corpos, vigias e marcas de perto) e material por superfície (costado
 * pintado, convés fosco, metal, borracha, lona, vidro). A cor da nação aparece em faixas, número de costado, chaminé e
 * bandeira. Referências de forma: traineira costeira, porta-contêineres, navio de desembarque com doca, fragatas de
 * três gerações, submarinos de ataque e lançador e porta-aviões; o desenho é próprio.
 */
type V3 = [number, number, number];
export interface ShipModel {
  hull: ModelLayers;
  turret: ModelLayers | null;
  turretPivot: V3;
  muzzle: V3;
  navLights?: { at: V3; color: string }[];
}

const FLAT: V3 = [Math.PI / 2, 0, 0];
const WINDOW = '#ffffff';
const DARK = steel('#2b2d31');
const FITTING = steel('#3c4046');
const RAIL = steel('#c9cdd1');
const ORANGE = rubber('#e0752a');
const WHITE_CANVAS = canvas('#efeee8');
const RADOME = hullPaint('#e3e6e8');
const YELLOW = hullPaint('#e2b02c');
const fine = () => modelDetail() !== 'standard';

/**
 * Luzes de navegação (acendem à noite): branca no tope do mastro, encarnada a bombordo (−z), verde a boreste (+z) e
 * branca na popa. Cores do sinal, não da nação.
 */
export function navLights(mastTop: V3, sideX: number, sideY: number, sideZ: number, stern: V3): { at: V3; color: string }[] {
  return [
    { at: mastTop, color: '#fff4d8' },
    { at: [sideX, sideY, -sideZ], color: '#ff3b2f' },
    { at: [sideX, sideY, sideZ], color: '#3dff7a' },
    { at: stern, color: '#fff4d8' },
  ];
}

/** Acabamento: grava as superfícies do corpo (o material naval lê `aSurf`). */
export function done(l: ReturnType<typeof layers>): ModelLayers {
  const m = l.build();
  finishPart(m.body);
  return m;
}

// ------------------------------------------------------------------ detalhes comuns

/** Guarda-corpo ao longo de x, de x0 a x1, na borda do convés (acompanha o tosamento e a boca). */
export function rail(b: PartBuilder, H: HullShape, x0: number, x1: number, side: 1 | -1, h = 0.07, inset = 0.025): void {
  const n = Math.max(2, Math.round((x1 - x0) / 0.3));
  let prev: V3 | null = null;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = H.deckY(x);
    const z = side * Math.max(0.02, H.beam(x) - inset);
    if (fine() || i % 2 === 0) box(b, 0.01, h, 0.01, RAIL, [x, y + h / 2, z]);
    const top: V3 = [x, y + h, z];
    if (prev) line(b, prev, top, RAIL, 0.006);
    prev = top;
  }
}

export function deckRails(b: PartBuilder, H: HullShape, x0: number, x1: number): void {
  rail(b, H, x0, x1, 1);
  rail(b, H, x0, x1, -1);
}

/** Fileira de vigias no costado (os dois bordos), coladas ao casco. */
export function portholes(g: PartBuilder, H: HullShape, x0: number, x1: number, y: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
    const z = H.sideZ(x, y) + 0.004;
    for (const s of [-1, 1]) box(g, 0.045, 0.032, 0.008, WINDOW, [x, y, s * z]);
  }
}

/** Janelas da ponte: faixa de vidro inclinada na frente e nas laterais de um bloco. */
export function bridgeWindows(g: PartBuilder, x: number, y: number, w: number, depth: number, z = 0, tilt = -0.3): void {
  box(g, 0.025, 0.065, w * 0.86, WINDOW, [x, y, z], [0, 0, tilt]);
  for (const s of [-1, 1]) box(g, depth, 0.055, 0.008, WINDOW, [x - depth / 2 - 0.02, y, z + s * (w / 2 + 0.004)]);
}

/** Bote salva-vidas fechado (casco laranja, capota branca) no turco. */
function lifeboat(b: PartBuilder, x: number, y: number, z: number): void {
  hullLathe(
    b,
    [
      [-0.18, 0.0],
      [-0.15, 0.05],
      [0.1, 0.06],
      [0.18, 0.0],
    ],
    ORANGE,
    [x, y, z],
    6,
    0.75,
  );
  box(b, 0.24, 0.05, 0.08, WHITE_CANVAS, [x, y + 0.05, z]);
  for (const dx of [-0.13, 0.13]) box(b, 0.018, 0.16, 0.018, FITTING, [x + dx, y + 0.04, z + Math.sign(z) * 0.06]);
}

/** Balsas salva-vidas em cilindros brancos, em fileira ao longo de x. */
function rafts(b: PartBuilder, x: number, y: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) cyl(b, 0.032, 0.032, 0.1, WHITE_CANVAS, [x + i * 0.075, y, z], [Math.PI / 2, 0, 0], 6);
}

/** Bote inflável de casco rígido (borracha escura, console). */
function rhib(b: PartBuilder, x: number, y: number, z: number): void {
  const R = rubber('#2f3236');
  for (const s of [-1, 1]) cyl(b, 0.025, 0.025, 0.28, R, [x, y + 0.025, z + s * 0.04], [0, 0, Math.PI / 2], 6);
  box(b, 0.26, 0.02, 0.07, hullPaint('#9aa2a7'), [x, y + 0.01, z]);
  box(b, 0.05, 0.04, 0.04, FITTING, [x + 0.03, y + 0.04, z]);
}

/** CIWS: pedestal, cúpula branca do radar e o feixe de canos. */
function ciws(b: PartBuilder, x: number, y: number, z: number): void {
  cyl(b, 0.07, 0.08, 0.06, hullPaint('#b4b9bd'), [x, y + 0.03, z], undefined, 8);
  cyl(b, 0.055, 0.06, 0.1, RADOME, [x, y + 0.11, z], undefined, 8);
  b.sphere(0.055, RADOME, [x, y + 0.16, z], [1, 0.9, 1], 6);
  cyl(b, 0.015, 0.015, 0.16, DARK, [x + 0.1, y + 0.08, z], [0, 0, -Math.PI / 2], 5);
}

/** Lançador vertical (VLS): placa com a grade de tampas. */
function vls(b: PartBuilder, x: number, y: number, rows: number, cols: number): void {
  box(b, rows * 0.085 + 0.04, 0.03, cols * 0.085 + 0.04, hullPaint('#4a5056'), [x, y + 0.015, 0]);
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) box(b, 0.07, 0.012, 0.07, DARK, [x + (i - (rows - 1) / 2) * 0.085, y + 0.036, (j - (cols - 1) / 2) * 0.085]);
}

/** Lançadores antinavio em caixotes inclinados (dois pares, um em cada bordo). */
function harpoons(b: PartBuilder, x: number, y: number): void {
  const C = hullPaint('#7e868c');
  for (const z of [-0.12, 0.12]) for (const k of [0, 1]) box(b, 0.32, 0.055, 0.055, C, [x, y + 0.07 + k * 0.062, z], [0, 0, 0.25]);
  box(b, 0.36, 0.04, 0.34, FITTING, [x, y + 0.02, 0]);
}

/** Radar de busca: barra giratória sobre um mastro curto. */
function radarBar(b: PartBuilder, x: number, y: number, len = 0.36, z = 0): void {
  cyl(b, 0.02, 0.025, 0.08, DARK, [x, y + 0.04, z], undefined, 5);
  box(b, 0.045, 0.065, len, FITTING, [x, y + 0.11, z]);
}

/** Antena fina (chicote) num ponto. */
function whip(b: PartBuilder, x: number, y: number, z: number, h: number): void {
  cyl(b, 0.006, 0.006, h, DARK, [x, y + h / 2, z], undefined, 3);
}

/** Mastro com a bandeira da nação no topo. */
function mast(b: PartBuilder, a: PartBuilder, x: number, y: number, h: number, z = 0): void {
  cyl(b, 0.018, 0.026, h, DARK, [x, y + h / 2, z], undefined, 5);
  box(a, 0.2, 0.12, 0.012, '#ffffff', [x - 0.11, y + h - 0.08, z]);
}

/** Âncoras e escovéns nos dois bordos da proa, coladas ao costado. */
export function anchors(b: PartBuilder, H: HullShape, x: number, y: number): void {
  const z = H.sideZ(x, y) + 0.006;
  for (const s of [-1, 1]) {
    box(b, 0.07, 0.1, 0.012, DARK, [x, y, s * z]);
    box(b, 0.09, 0.02, 0.014, DARK, [x, y - 0.05, s * z]);
    box(b, 0.04, 0.04, 0.014, FITTING, [x + 0.02, y + 0.06, s * (z - 0.002)]);
  }
}

/** Número de costado: faixa na cor da nação colada aos dois bordos. */
function hullNumber(a: PartBuilder, H: HullShape, x: number, w: number, hTop: number, hBot: number): void {
  hullBand(a, H, x - w / 2, x + w / 2, hTop, hBot, '#ffffff', true, 2);
}

/** Convoo: placa escura, círculo e linhas de pouso. */
function helideck(b: PartBuilder, x: number, y: number, len: number, w: number): void {
  box(b, len, 0.012, w, deckPaint('#3f454c'), [x, y, 0]);
  b.add(new THREE.RingGeometry(w * 0.26, w * 0.3, 16), deckPaint('#e8e8e2'), { pos: [x, y + 0.008, 0], rot: [-Math.PI / 2, 0, 0] });
  box(b, len * 0.9, 0.006, 0.02, deckPaint('#e8e8e2'), [x, y + 0.009, 0]);
  for (const z of [-w / 2 + 0.02, w / 2 - 0.02]) box(b, len, 0.006, 0.015, deckPaint('#e7c23a'), [x, y + 0.009, z]);
}

/** Helicóptero naval estacionado (pás dobradas para trás). */
function helicopter(b: PartBuilder, g: PartBuilder, x: number, y: number, z = 0, color = '#5f6870'): void {
  const C = hullPaint(color);
  hullLathe(
    b,
    [
      [-0.2, 0.03],
      [0.0, 0.07],
      [0.15, 0.065],
      [0.22, 0.03],
    ],
    C,
    [x, y + 0.09, z],
    7,
    1.05,
  );
  box(g, 0.08, 0.05, 0.1, WINDOW, [x + 0.16, y + 0.11, z]);
  box(b, 0.36, 0.035, 0.035, C, [x - 0.33, y + 0.11, z]);
  box(b, 0.05, 0.1, 0.012, C, [x - 0.5, y + 0.15, z]);
  for (const r of [0.08, -0.08, 0.16, -0.16]) box(b, 0.42, 0.008, 0.022, DARK, [x - 0.15, y + 0.18, z + r * 0.4], [0, r, 0]);
  cyl(b, 0.02, 0.03, 0.04, DARK, [x, y + 0.16, z], undefined, 5);
  for (const dz of [-0.06, 0.06]) box(b, 0.02, 0.03, 0.02, DARK, [x, y + 0.015, z + dz]);
}

/** Canhão naval (torre que gira): base, casa da arma e cano. */
function navalGun(t: PartBuilder, color: string, stealth: boolean, twin = false): void {
  const C = hullPaint(color);
  if (stealth) {
    cyl(t, 0.17, 0.19, 0.05, C, [0, 0.025, 0], undefined, 10);
    frustum(t, -0.02, 0.05, 0, 0.4, 0.32, 0.26, 0.22, 0.15, C, 0.02);
    box(t, 0.06, 0.04, 0.12, FITTING, [0.15, 0.13, 0]);
  } else {
    cyl(t, 0.18, 0.2, 0.1, C, [0, 0.05, 0], undefined, 10);
    frustum(t, 0, 0.1, 0, 0.36, 0.3, 0.3, 0.26, 0.15, C, -0.02);
    box(t, 0.12, 0.05, 0.3, C, [-0.12, 0.26, 0]);
  }
  const G = steel('#2f3236');
  for (const z of twin ? [-0.06, 0.06] : [0]) {
    cyl(t, 0.022, 0.03, 0.5, G, [0.38, 0.12, z], [0, 0, -Math.PI / 2], 6);
    cyl(t, 0.03, 0.03, 0.06, G, [0.62, 0.12, z], [0, 0, -Math.PI / 2], 6);
  }
}

/** Faixas de reflexo da linha d'água: só no Ultra (amurada e bordas do convés ganham cantoneira). */
function deckEdge(b: PartBuilder, H: HullShape, x0: number, x1: number, color: string): void {
  if (!fine()) return;
  hullBand(b, H, x0, x1, 0, 0.018, color, true);
}

// ------------------------------------------------------------------ L402

/**
 * Navio de desembarque com doca alagável: casco alto de borda livre grande, com quina furtiva e proa lançada; bloco de
 * superestrutura de faces inclinadas à frente, mastro integrado com radares, pórtico de guindaste com as lanchas de
 * desembarque a meia-nau, convoo à popa com helicóptero e a porta da doca no painel de popa.
 */
export function buildL402(): ShipModel {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 4.8,
    B: 1.32,
    D: 0.6,
    T: 0.24,
    bow: 0.3,
    bowFull: 1.9,
    flare: 0.9,
    rake: 0.28,
    sheerFwd: 0.12,
    stern: 0.07,
    transom: 0.95,
    sternRake: 0.02,
    flat: 0.85,
    knuckle: 0.6,
    cutup: 0.2,
  };
  const H = shipHull(b, lines, { topside: '#454a50', deck: '#33373c' });
  const d = H.deckY(0);
  const SUP = hullPaint('#4d535a');
  const SUP2 = hullPaint('#555b62');
  hullNumber(a, H, 1.35, 0.4, 0.14, 0.3);
  hullBand(a, H, -2.2, 1.0, 0.1, 0.14, '#ffffff', true);
  portholes(g, H, -1.8, 0.9, 0.4, 12);
  anchors(b, H, 1.95, 0.42);
  deckEdge(b, H, -2.35, 2.2, hullPaint('#3a3f44'));
  // superestrutura: dois andares de faces inclinadas, ponte com asas, telhado com balsas
  frustum(b, 0.35, d, 0, 1.85, 1.2, 1.55, 1.04, 0.5, SUP, -0.04);
  frustum(b, 0.42, d + 0.5, 0, 1.2, 0.98, 1.02, 0.86, 0.3, SUP2, -0.03);
  bridgeWindows(g, 0.93, d + 0.68, 0.94, 0.5);
  box(b, 0.26, 0.03, 1.32, SUP, [0.8, d + 0.62, 0]);
  for (const s of [-1, 1]) rafts(b, -0.35, d + 0.56, s * 0.5, 4);
  // mastro integrado (pirâmide) com a esfera do radar, barra de busca, antenas e bandeiras
  frustum(b, 0.38, d + 0.8, 0, 0.5, 0.48, 0.2, 0.2, 0.45, SUP2, -0.02);
  cyl(b, 0.025, 0.035, 0.25, DARK, [0.36, d + 1.37, 0], undefined, 5);
  b.sphere(0.09, RADOME, [0.36, d + 1.55, 0], undefined, 8);
  radarBar(b, 0.36, d + 1.12, 0.42);
  for (const z of [-0.15, 0.15]) whip(b, 0.2, d + 1.0, z, 0.35);
  mast(b, a, -0.45, d + 0.8, 0.5);
  ciws(b, 1.18, d + 0.5, 0);
  // pórtico do guindaste e as lanchas de desembarque (com a rampa) a meia-nau
  const GANTRY = hullPaint('#2e4a40');
  for (const z of [-0.52, 0.52]) box(b, 0.06, 0.55, 0.06, GANTRY, [-0.8, d + 0.275, z]);
  box(b, 0.08, 0.06, 1.12, GANTRY, [-0.8, d + 0.56, 0]);
  for (const z of [-0.33, 0.33]) {
    const LC = hullPaint('#556048');
    frustum(b, -1.05, d, z, 0.52, 0.26, 0.46, 0.22, 0.1, LC);
    box(b, 0.05, 0.12, 0.24, LC, [-0.78, d + 0.08, z], [0, 0, 0.35]);
    box(b, 0.1, 0.06, 0.12, LC, [-1.18, d + 0.13, z]);
  }
  // convoo à popa com helicóptero e porta da doca no painel de popa (dobradiça embaixo)
  helideck(b, -1.85, d + 0.01, 1.0, 1.1);
  helicopter(b, g, -1.85, d + 0.02);
  const sx = H.sternX - 0.006;
  box(b, 0.02, 0.4, 0.66, GANTRY, [sx, 0.32, 0]);
  box(b, 0.025, 0.04, 0.72, DARK, [sx, 0.12, 0]);
  for (const z of [-0.2, 0.2]) box(b, 0.025, 0.36, 0.02, DARK, [sx, 0.32, z]);
  deckRails(b, H, -2.3, 1.4);
  // proa: canhão leve, escotilha e cabrestantes
  cyl(b, 0.08, 0.1, 0.12, SUP, [1.62, H.deckY(1.62) + 0.06, 0], undefined, 8);
  box(b, 0.3, 0.03, 0.03, DARK, [1.78, H.deckY(1.62) + 0.1, 0]);
  for (const z of [-0.15, 0.15]) cyl(b, 0.035, 0.04, 0.04, FITTING, [1.95, H.deckY(1.95) + 0.02, z], undefined, 6);
  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [1.95, H.deckY(1.62) + 0.1, 0],
    navLights: navLights([0.36, d + 1.66, 0], 0.8, d + 0.66, 0.67, [H.sternX + 0.02, d + 0.1, 0]),
  };
}

// ------------------------------------------------------------------ fragatas

/**
 * Fragata da Guerra Fria: casco fino de proa lançada e alargada, tosamento forte; superestrutura em degraus com a
 * ponte, chaminé com faixa da nação, mastro treliçado com vergas e radares, torre dupla na proa, lançador
 * antissubmarino, lançador antiaéreo de braço duplo à ré, botes e guarda-corpos.
 */
export function buildFrigateEra1(): ShipModel {
  const l = layers();
  const t = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 4.6,
    B: 1.0,
    D: 0.4,
    T: 0.22,
    bow: 0.38,
    bowFull: 1.75,
    flare: 1.1,
    rake: 0.32,
    sheerFwd: 0.2,
    sheerAft: 0.02,
    stern: 0.12,
    transom: 0.72,
    sternRake: 0.05,
    flat: 0.4,
    cutup: 0.45,
  };
  const H = shipHull(b, lines, { topside: '#8e969b', deck: '#6c6f66' });
  const d = H.deckY(0);
  const SUP = hullPaint('#9aa2a7');
  const SUP2 = hullPaint('#a3abb0');
  hullNumber(a, H, 1.1, 0.36, 0.1, 0.24);
  portholes(g, H, -1.4, 0.6, 0.28, 10);
  anchors(b, H, 1.8, 0.34);
  deckEdge(b, H, -2.3, 2.3, hullPaint('#7d858a'));
  // superestrutura em degraus com a ponte e as asas
  frustum(b, -0.1, d, 0, 1.4, 0.74, 1.34, 0.7, 0.32, SUP);
  frustum(b, 0.25, d + 0.32, 0, 0.72, 0.62, 0.64, 0.58, 0.28, SUP2, -0.02);
  bridgeWindows(g, 0.59, d + 0.52, 0.6, 0.4);
  box(b, 0.2, 0.025, 0.88, SUP, [0.5, d + 0.6, 0]);
  rail(b, H, -0.1, 0.6, 1, 0.06, H.beam(0) - 0.3);
  // chaminé com faixa da nação e tampa preta
  frustum(b, -0.45, d + 0.32, 0, 0.42, 0.34, 0.3, 0.3, 0.46, SUP, -0.03);
  a.add(new THREE.BoxGeometry(0.32, 0.08, 0.33), '#ffffff', { pos: [-0.48, d + 0.66, 0] });
  box(b, 0.3, 0.04, 0.3, DARK, [-0.48, d + 0.8, 0]);
  // mastro treliçado com vergas, radares e antenas
  const LAT = steel('#3c4046');
  for (const z of [-0.08, 0.08]) line(b, [0.1, d + 0.6, z * 2.2], [0.15, d + 1.32, 0], LAT, 0.014, 4);
  line(b, [0.25, d + 0.6, 0], [0.15, d + 1.32, 0], LAT, 0.014, 4);
  box(b, 0.04, 0.03, 0.52, LAT, [0.15, d + 1.15, 0]);
  radarBar(b, 0.15, d + 1.28, 0.4);
  box(b, 0.12, 0.12, 0.12, RADOME, [0.15, d + 0.92, 0]);
  whip(b, 0.15, d + 1.4, 0, 0.3);
  mast(b, a, -1.75, d, 0.6);
  // lançador antissubmarino à frente da ponte e lançador antiaéreo de braço duplo à ré
  const dx = H.deckY(0.95);
  box(b, 0.22, 0.1, 0.24, hullPaint('#7d858a'), [0.95, dx + 0.05, 0]);
  for (const z of [-0.06, 0.06]) box(b, 0.2, 0.04, 0.04, FITTING, [1.0, dx + 0.13, z], [0, 0, 0.3]);
  cyl(b, 0.1, 0.12, 0.12, SUP, [-1.25, d + 0.06, 0], undefined, 8);
  for (const z of [-0.07, 0.07]) box(b, 0.3, 0.04, 0.04, RADOME, [-1.2, d + 0.16, z], [0, 0, 0.2]);
  // botes, balsas, cargas de profundidade na popa e guarda-corpos
  lifeboat(b, -0.35, d + 0.38, 0.42);
  lifeboat(b, -0.35, d + 0.38, -0.42);
  rafts(b, 0.0, d + 0.36, 0.38, 3);
  for (const z of [-0.3, 0.3]) for (let i = 0; i < 3; i++) cyl(b, 0.03, 0.03, 0.05, DARK, [-2.0 + i * 0.07, d + 0.03, z], undefined, 6);
  deckRails(b, H, -2.25, 1.2);
  navalGun(t.body, '#9aa2a7', false, true);
  const px = 1.38;
  return {
    hull: done(l),
    turret: done(t),
    turretPivot: [px, H.deckY(px) + 0.02, 0],
    muzzle: [0.65, 0.12, 0],
    navLights: navLights([0.15, d + 1.72, 0], 0.5, d + 0.64, 0.45, [H.sternX + 0.02, d + 0.08, 0]),
  };
}

/**
 * Fragata moderna (eras 2 e 3): casco com quina furtiva e popa de painel; superestrutura de faces inclinadas, mastro
 * fechado com radares planos, VLS e canhão furtivo na proa, CIWS, antinavio a meia-nau, hangar com helicóptero no
 * convoo e botes infláveis em nichos.
 */
export function buildFrigateEra2(): ShipModel {
  const l = layers();
  const t = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 4.8,
    B: 1.05,
    D: 0.46,
    T: 0.22,
    bow: 0.36,
    bowFull: 1.8,
    flare: 0.9,
    rake: 0.28,
    sheerFwd: 0.12,
    stern: 0.08,
    transom: 0.86,
    sternRake: 0.02,
    flat: 0.5,
    knuckle: 0.8,
    cutup: 0.35,
  };
  const H = shipHull(b, lines, { topside: '#b6bdc2', deck: '#5a6168' });
  const d = H.deckY(0);
  const SUP = hullPaint('#c4cbcf');
  const SUP2 = hullPaint('#cdd3d6');
  hullNumber(a, H, 1.2, 0.36, 0.1, 0.26);
  anchors(b, H, 1.9, 0.36);
  deckEdge(b, H, -2.4, 2.3, hullPaint('#a5adb2'));
  // ponte e hangar, faces inclinadas
  frustum(b, 0.3, d, 0, 1.12, 0.9, 0.9, 0.76, 0.42, SUP, -0.03);
  frustum(b, 0.34, d + 0.42, 0, 0.6, 0.68, 0.5, 0.58, 0.24, SUP2, -0.03);
  bridgeWindows(g, 0.6, d + 0.55, 0.6, 0.36);
  frustum(b, -0.8, d, 0, 1.1, 0.94, 0.98, 0.82, 0.36, SUP);
  box(b, 0.02, 0.28, 0.6, FITTING, [-1.355, d + 0.15, 0]);
  // mastro fechado com radares planos, antenas e bandeira
  frustum(b, 0.33, d + 0.66, 0, 0.34, 0.34, 0.2, 0.2, 0.42, hullPaint('#3d434a'));
  for (const s of [-1, 1]) box(b, 0.16, 0.15, 0.01, hullPaint('#5d646a'), [0.33, d + 0.84, s * 0.14], [s * 0.17, 0, 0]);
  radarBar(b, 0.33, d + 1.08, 0.36);
  for (const z of [-0.1, 0.1]) whip(b, 0.25, d + 1.08, z, 0.28);
  mast(b, a, 0.33, d + 1.2, 0.22);
  // chaminé baixa com faixa da nação e radar de ré
  frustum(b, -0.61, d + 0.36, 0, 0.38, 0.42, 0.3, 0.34, 0.22, SUP);
  a.add(new THREE.BoxGeometry(0.31, 0.05, 0.36), '#ffffff', { pos: [-0.61, d + 0.5, 0] });
  b.sphere(0.07, RADOME, [-0.98, d + 0.48, 0], undefined, 8);
  // VLS na proa, CIWS sobre o hangar, antinavio a meia-nau, botes infláveis nos nichos
  vls(b, 1.18, H.deckY(1.18), 3, 4);
  ciws(b, -1.05, d + 0.36, 0);
  harpoons(b, -0.12, d);
  for (const s of [-1, 1]) {
    box(b, 0.36, 0.12, 0.04, hullPaint('#3f454b'), [-0.15, d + 0.14, s * 0.47]);
    rhib(b, -0.15, d + 0.08, s * 0.41);
  }
  rafts(b, 0.05, d + 0.04, 0.4, 3);
  rafts(b, 0.05, d + 0.04, -0.4, 3);
  // convoo com helicóptero
  helideck(b, -1.87, d + 0.01, 0.78, 0.9);
  helicopter(b, g, -1.87, d + 0.02);
  deckRails(b, H, -2.35, 1.4);
  navalGun(t.body, '#c4cbcf', true);
  const px = 1.68;
  return {
    hull: done(l),
    turret: done(t),
    turretPivot: [px, H.deckY(px) + 0.02, 0],
    muzzle: [0.65, 0.12, 0],
    navLights: navLights([0.33, d + 1.44, 0], 0.55, d + 0.5, 0.46, [H.sternX + 0.02, d + 0.08, 0]),
  };
}

/**
 * Fragata do Futuro Próximo: casco de costado que fecha para dentro (tumblehome) com proa invertida que corta a onda,
 * quase sem tosamento; uma superestrutura só, de faces lisas, com o mastro integrado em pirâmide e as antenas planas nas
 * quatro faces; segunda torre com o radar de busca, VLS duplo, canhão furtivo, CIWS e convoo com helicóptero.
 */
export function buildFrigateEra4(): ShipModel {
  const l = layers();
  const t = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 5.0,
    B: 1.12,
    D: 0.5,
    T: 0.24,
    bow: 0.4,
    bowFull: 1.55,
    flare: 0,
    rake: -0.24,
    sheerFwd: 0.02,
    stern: 0.06,
    transom: 0.9,
    sternRake: -0.04,
    flat: 0.55,
    tumble: 0.16,
    cutup: 0.3,
  };
  const H = shipHull(b, lines, { topside: '#a9b6c0', deck: '#4b525a' });
  const d = H.deckY(0);
  const SUP = hullPaint('#b9c5ce');
  const ARR = hullPaint('#56616b');
  hullNumber(a, H, 1.2, 0.38, 0.1, 0.27);
  anchors(b, H, 1.85, 0.36);
  deckEdge(b, H, -2.45, 2.2, hullPaint('#97a4ae'));
  // superestrutura única de faces lisas, da ponte ao hangar
  frustum(b, -0.2, d, 0, 2.2, 0.92, 1.8, 0.7, 0.44, SUP, -0.06);
  frustum(b, 0.3, d + 0.44, 0, 0.86, 0.68, 0.62, 0.52, 0.28, SUP, -0.04);
  bridgeWindows(g, 0.64, d + 0.6, 0.56, 0.34, 0, -0.45);
  // mastro integrado: pirâmide alta com as antenas planas nas quatro faces e o radar no topo
  frustum(b, 0.3, d + 0.72, 0, 0.48, 0.46, 0.18, 0.18, 0.62, SUP);
  for (const s of [-1, 1]) {
    box(b, 0.22, 0.2, 0.012, ARR, [0.3, d + 0.95, s * 0.16], [s * 0.24, 0, 0]);
    box(b, 0.012, 0.2, 0.2, ARR, [0.3 + s * 0.17, d + 0.95, 0], [0, 0, -s * 0.24]);
  }
  cyl(b, 0.025, 0.035, 0.2, DARK, [0.3, d + 1.42, 0], undefined, 5);
  b.sphere(0.11, RADOME, [0.3, d + 1.56, 0], [1, 0.85, 1], 10);
  for (const z of [-0.1, 0.1]) whip(b, 0.18, d + 1.3, z, 0.3);
  mast(b, a, -0.6, d + 0.44, 0.55);
  // segunda torre (radar de busca) com a faixa da nação; VLS duplo, CIWS, antinavio
  frustum(b, -0.62, d + 0.44, 0, 0.46, 0.6, 0.36, 0.46, 0.28, SUP);
  radarBar(b, -0.62, d + 0.72, 0.42);
  a.add(new THREE.BoxGeometry(0.4, 0.05, 0.56), '#ffffff', { pos: [-0.62, d + 0.6, 0] });
  vls(b, 1.3, H.deckY(1.3), 4, 4);
  vls(b, -0.1, d + 0.44, 2, 3);
  ciws(b, -1.12, d + 0.44, 0);
  ciws(b, 0.84, d + 0.44, 0);
  harpoons(b, -1.5, d);
  for (const s of [-1, 1]) {
    box(b, 0.34, 0.1, 0.03, hullPaint('#3f454b'), [-0.45, d + 0.14, s * 0.47]);
    rhib(b, -0.45, d + 0.06, s * 0.41);
  }
  helideck(b, -1.95, d + 0.01, 0.82, 0.92);
  helicopter(b, g, -1.95, d + 0.02);
  deckRails(b, H, -2.4, -1.4);
  navalGun(t.body, '#b9c5ce', true);
  const px = 1.8;
  return {
    hull: done(l),
    turret: done(t),
    turretPivot: [px, H.deckY(px) + 0.02, 0],
    muzzle: [0.65, 0.12, 0],
    navLights: navLights([0.3, d + 1.7, 0], 0.62, d + 0.5, 0.42, [H.sternX + 0.02, d + 0.08, 0]),
  };
}

// ------------------------------------------------------------------ submarinos

/** Posição (modelo) da tampa do tubo da frente do Submarino Lançador: a dobradiça em `UnitVisual.setTubeOpen`. */
export const SSBN_FRONT_TUBE = { x: 0.5, top: 0.466, z: 0.11 } as const;

/** Leme de cauda em perfil trapezoidal, girado em torno do eixo do casco (`roll`). */
function fin(b: PartBuilder, x: number, root: number, span: number, tip: number, color: string, roll: number, y: number, r0: number): void {
  // perfil no plano x-y (raiz no casco, ponta para cima), espessura em z; depois gira em torno de x
  const geo = new THREE.ExtrudeGeometry(
    new THREE.Shape([
      new THREE.Vector2(-root / 2, 0),
      new THREE.Vector2(root / 2, 0),
      new THREE.Vector2(root / 2 - (root - tip) * 0.3, span),
      new THREE.Vector2(root / 2 - (root - tip) * 0.3 - tip, span),
    ]),
    { depth: 0.024, bevelEnabled: false },
  );
  geo.translate(0, r0 * 0.6, -0.012);
  b.add(geo, color, { pos: [x, y, 0], rot: [roll, 0, 0] });
}

/** Vela (torre) em perfil de asa: planta em gota extrudada na vertical, com o topo um pouco mais estreito. */
function sail(b: PartBuilder, x: number, y0: number, len: number, thick: number, h: number, color: string): void {
  const n = fine() ? 14 : 9;
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    // perfil simétrico: bordo de ataque redondo, fuga afinando (z = espessura × forma)
    const u = i / n;
    const z = (thick / 2) * (1.48 * Math.sqrt(u) - 0.63 * u - 1.76 * u * u + 1.42 * u * u * u - 0.51 * u ** 4) * 1.6;
    pts.push([x + len / 2 - u * len, Math.max(0.004, z)]);
  }
  const outline = [
    ...pts,
    ...pts
      .slice(1, -1)
      .reverse()
      .map(([px, pz]) => [px, -pz] as [number, number]),
  ];
  // `plan` extruda na vertical; duas camadas: corpo e o topo arredondado mais estreito
  b.plan(outline, h * 0.92, color, [0, y0, 0]);
  b.plan(
    outline.map(([px, pz]) => [x + (px - x) * 0.94, pz * 0.86]),
    h * 0.08,
    color,
    [0, y0 + h * 0.92, 0],
  );
}

/**
 * Submarinos: corpo de revolução liso com o revestimento anecoico (borracha escura), convés de casco plano com as
 * aberturas de alagamento, vela em perfil de asa com os lemes horizontais e os mastros. O de ataque é curto e em gota,
 * com leme em X e hélice carenado; o lançador é longo, de corpo paralelo, com a corcova dos tubos atrás da vela, leme
 * em cruz com as placas nas pontas e hélice de sete pás.
 */
function submarine(missile: boolean): ShipModel {
  const l = layers();
  const { body: b, accent: a } = l;
  const L = missile ? 4.6 : 3.8;
  const r = missile ? 0.36 : 0.3;
  const SKIN = rubber(missile ? '#222528' : '#25292c');
  const CASING = deckPaint('#2f3337');
  const yc = 0.02;
  const half = L / 2;
  // casco: proa em elipse, corpo paralelo, cauda em cone longo
  const ctrl: [number, number][] = missile
    ? [
        [-half, 0],
        [-half + 0.12, r * 0.28],
        [-half + 0.7, r * 0.78],
        [-half + 1.35, r],
        [half - 0.75, r],
        [half - 0.3, r * 0.82],
        [half - 0.08, r * 0.45],
        [half, 0],
      ]
    : [
        [-half, 0],
        [-half + 0.1, r * 0.3],
        [-half + 0.65, r * 0.8],
        [-half + 1.25, r],
        [half - 0.7, r],
        [half - 0.28, r * 0.84],
        [half - 0.07, r * 0.48],
        [half, 0],
      ];
  hullLathe(b, smoothProfile(ctrl, 4), SKIN, [0, yc, 0], 16, 0.96);
  // convés de casco plano por cima (onde a tripulação anda na superfície) e aberturas de alagamento
  const cx0 = -half + 1.0;
  const cx1 = half - 0.55;
  box(b, cx1 - cx0, 0.03, r * 0.5, CASING, [(cx0 + cx1) / 2, yc + r * 0.96 - 0.002, 0]);
  const holes = fine() ? 14 : 8;
  for (let i = 0; i < holes; i++)
    for (const s of [-1, 1]) box(b, 0.07, 0.022, 0.01, steel('#141618'), [cx0 + 0.2 + (i * (cx1 - cx0 - 0.4)) / (holes - 1), yc - 0.05, s * r * 0.955]);
  for (const x of [cx1 - 0.15, cx0 + 0.2]) box(b, 0.035, 0.035, 0.035, FITTING, [x, yc + r + 0.03, 0]);
  // vela com lemes horizontais, mastros e a faixa da nação
  const sx = missile ? 1.0 : 0.65;
  const sh = missile ? 0.5 : 0.46;
  const sy = yc + r * 0.9;
  sail(b, sx, sy, missile ? 0.68 : 0.6, 0.2, sh, SKIN);
  for (const s of [-1, 1]) box(b, 0.16, 0.022, 0.24, SKIN, [sx + 0.08, sy + sh * 0.62, s * 0.2]);
  for (const [dx, h] of [
    [0.08, 0.3],
    [-0.02, 0.24],
    [-0.12, 0.17],
  ] as const)
    cyl(b, 0.015, 0.015, h, FITTING, [sx + dx, sy + sh + h / 2, 0], undefined, 5);
  box(b, 0.06, 0.035, 0.03, FITTING, [sx + 0.08, sy + sh + 0.31, 0]);
  a.add(new THREE.BoxGeometry(0.1, 0.06, 0.012), '#ffffff', { pos: [sx - 0.14, sy + sh + 0.2, 0] });
  for (const s of [-1, 1]) a.add(new THREE.BoxGeometry(0.3, 0.07, 0.01), '#ffffff', { pos: [sx + 0.02, sy + sh * 0.4, s * 0.1] });
  // cauda: lemes, hélice e (no de ataque) a carenagem do hélice
  const tx = -half + 0.32;
  if (missile) {
    for (const roll of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) fin(b, tx, 0.36, 0.3, 0.18, SKIN, roll, yc, 0.22);
    for (const s of [-1, 1]) box(b, 0.14, 0.012, 0.05, SKIN, [tx - 0.06, yc, s * 0.49]);
    const PROP = steel('#a8792f');
    for (let i = 0; i < 7; i++) box(b, 0.025, 0.15, 0.05, PROP, [-half - 0.04, yc, 0], [(i / 7) * Math.PI * 2, 0, 0.3]);
    cyl(b, 0.035, 0.05, 0.08, PROP, [-half - 0.04, yc, 0], [0, 0, Math.PI / 2], 6);
  } else {
    for (const roll of [Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4, -Math.PI / 4]) fin(b, tx, 0.32, 0.24, 0.16, SKIN, roll, yc, 0.2);
    // hélice carenado: anel aberto em volta da ponta da cauda
    b.add(new THREE.CylinderGeometry(0.12, 0.13, 0.16, fine() ? 18 : 12, 1, true), SKIN, { pos: [-half + 0.02, yc, 0], rot: [0, 0, Math.PI / 2] });
    cyl(b, 0.035, 0.05, 0.1, steel('#3a3e42'), [-half - 0.02, yc, 0], [0, 0, Math.PI / 2], 6);
  }
  // lemes de proa (o de ataque os leva na vela)
  if (missile) for (const s of [-1, 1]) box(b, 0.2, 0.022, 0.18, SKIN, [half - 0.7, yc + 0.05, s * (r + 0.05)]);
  if (missile) {
    // corcova dos tubos de mísseis atrás da vela, com rampas suaves na frente e atrás, as tampas e as dobradiças
    const top = SSBN_FRONT_TUBE.top - 0.006;
    b.side(
      [
        [-1.25, 0],
        [0.82, 0],
        [0.72, top - (yc + r - 0.13) - 0.02],
        [0.62, top - (yc + r - 0.13)],
        [-1.0, top - (yc + r - 0.13)],
        [-1.12, top - (yc + r - 0.13) - 0.03],
      ],
      r * 1.2,
      SKIN,
      [0, yc + r - 0.13, 0],
    );
    for (let i = 0; i < 6; i++)
      for (const z of [-SSBN_FRONT_TUBE.z, SSBN_FRONT_TUBE.z]) {
        box(b, 0.14, 0.012, 0.14, FITTING, [SSBN_FRONT_TUBE.x - (5 - i) * 0.27, top + 0.0, z]);
        box(b, 0.02, 0.02, 0.1, steel('#55595e'), [SSBN_FRONT_TUBE.x - 0.07 - (5 - i) * 0.27, top + 0.005, z]);
      }
  }
  const st = sy + sh;
  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [half, 0.05, 0],
    navLights: navLights([sx + 0.08, st + 0.36, 0], sx + 0.1, st - 0.04, 0.09, [-half + 0.5, yc + r + 0.06, 0]),
  };
}

export const buildSubmarine = (): ShipModel => submarine(false);
export const buildMissileSubmarine = (): ShipModel => submarine(true);

// ------------------------------------------------------------------ porta-aviões

/** Caça estacionado no convés: fuselagem, asa em delta (dobrada ou não), empenagens duplas e capota de vidro. */
function deckJet(b: PartBuilder, g: PartBuilder, x: number, z: number, y: number, rot: number, folded = true): void {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const at = (dx: number, dz: number, dy = 0): V3 => [x + dx * c - dz * s, y + dy, z + dx * s + dz * c];
  const yaw: V3 = [0, -rot, 0];
  const J = hullPaint('#7b8389');
  const J2 = hullPaint('#6d747a');
  box(b, 0.46, 0.06, 0.07, J, at(0, 0, 0.04), yaw);
  box(b, 0.1, 0.04, 0.05, J, at(0.27, 0, 0.04), yaw);
  box(g, 0.1, 0.035, 0.05, WINDOW, at(0.13, 0, 0.08), yaw);
  const span = folded ? 0.13 : 0.2;
  b.side(
    [
      [0.08, 0],
      [-0.14, span],
      [-0.2, span],
      [-0.16, 0],
      [-0.2, -span],
      [-0.14, -span],
    ],
    0.015,
    J2,
    at(0, 0, 0.04),
    [Math.PI / 2, 0, rot],
  );
  if (folded) for (const dz of [-1, 1]) box(b, 0.1, 0.07, 0.012, J2, at(-0.16, dz * 0.135, 0.07), [dz * 1.2, -rot, 0]);
  for (const dz of [-0.04, 0.04]) box(b, 0.08, 0.1, 0.01, J2, at(-0.19, dz, 0.09), [0.25 * Math.sign(dz), -rot, 0]);
  for (const dz of [-0.07, 0.07]) box(b, 0.06, 0.012, 0.08, J2, at(-0.2, dz * 1.6, 0.05), yaw);
  for (const [dx, dz] of [
    [0.18, 0],
    [-0.04, -0.05],
    [-0.04, 0.05],
  ] as const)
    box(b, 0.015, 0.03, 0.015, DARK, at(dx, dz, 0.015), yaw);
}

/**
 * Porta-aviões: o maior navio do jogo. Casco de proa lançada com alargamento forte até o convés de voo, que passa muito
 * da boca (balanços dos dois lados, proa e popa); pista angulada a bombordo com as marcas, cabos de parada,
 * catapultas, elevadores nas bordas, aberturas do hangar no costado, passadiços sob a borda; ilha a boreste em quatro
 * níveis (ponte, controle de voo, radares planos, mastro com radome e antenas, chaminé com a faixa da nação),
 * sponsons com CIWS, caças com as asas dobradas, helicópteros e tratores.
 */
export function buildCarrier(): ShipModel {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 7.6,
    B: 1.5,
    D: 0.66,
    T: 0.3,
    bow: 0.3,
    bowFull: 1.9,
    flare: 1.4,
    rake: 0.45,
    sheerFwd: 0.04,
    stern: 0.1,
    transom: 0.86,
    sternRake: 0.28,
    flat: 0.9,
    cutup: 0.3,
  };
  const H = shipHull(b, lines, { topside: '#6f777e', deck: '#4a5057' });
  const HULL = hullPaint('#6f777e');
  const UNDER = hullPaint('#5f676e');
  const FD = deckPaint('#3b4047');
  const LINE_W = deckPaint('#e3e3dc');
  const LINE_Y = deckPaint('#e3bf3a');
  const LINE_R = deckPaint('#b8413a');
  const fy = 0.82;
  const top = fy + 0.07;
  // aberturas do hangar no costado, número de costado e a faixa na linha d'água
  for (const x of [-1.6, 1.0]) hullBand(b, H, x - 0.4, x + 0.4, 0.38, 0.6, hullPaint('#2c3035'), false, 2);
  hullNumber(a, H, 2.9, 0.5, 0.06, 0.24);
  portholes(g, H, -3.2, 2.4, 0.3, 22);
  anchors(b, H, 3.3, 0.45);
  // convés de voo: planta com a pista angulada a bombordo e balanço dos dois bordos; parte de baixo e passadiços
  const deckPlan: [number, number][] = [
    [-4.05, -0.9],
    [-3.2, -1.1],
    [-0.2, -1.36],
    [2.1, -1.05],
    [3.3, -0.62],
    [4.15, -0.36],
    [4.25, 0.1],
    [4.05, 0.55],
    [2.6, 0.95],
    [-2.6, 1.0],
    [-4.05, 0.9],
  ];
  b.side(deckPlan, 0.07, FD, [0, fy + 0.035, 0], FLAT);
  b.side(
    deckPlan.map(([x, z]) => [x * 0.97, z * 0.9]),
    0.12,
    UNDER,
    [0, fy - 0.06, 0],
    FLAT,
  );
  // passadiços sob a borda do convés, seguindo a planta (de fora, um pouco abaixo)
  const CAT = steel('#353a40');
  for (const [p, q] of [
    [deckPlan[1]!, deckPlan[2]!],
    [deckPlan[2]!, deckPlan[3]!],
    [deckPlan[8]!, deckPlan[9]!],
  ] as const) {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const out = p[1] < 0 ? -0.05 : 0.05;
    box(b, len * 0.92, 0.025, 0.09, CAT, [(p[0] + q[0]) / 2, fy - 0.03, (p[1] + q[1]) / 2 + out], [0, -ang, 0]);
  }
  // marcas: linha central da pista angulada, faixas, zona de pouso, linha de proa, catapultas e cabos de parada
  const ang = 0.15;
  box(b, 5.2, 0.008, 0.03, LINE_W, [-1.0, top, -0.5], [0, ang, 0]);
  for (const dz of [-0.3, 0.3]) box(b, 5.2, 0.008, 0.02, LINE_Y, [-1.0, top + 0.001, -0.5 + dz], [0, ang, 0]);
  for (let i = 0; i < 9; i++) box(b, 0.2, 0.009, 0.03, LINE_W, [-3.6 + i * 0.32, top + 0.001, -0.06 - i * 0.048]);
  for (let i = 0; i < 4; i++) box(b, 0.012, 0.01, 0.6, steel('#24272b'), [-2.9 + i * 0.22, top + 0.002, -0.2 - i * 0.03], [0, ang, 0]);
  box(b, 0.04, 0.009, 1.5, LINE_R, [-3.75, top + 0.001, -0.1]);
  for (const z of [-0.12, 0.3]) {
    box(b, 1.7, 0.009, 0.022, steel('#22262a'), [3.15, top + 0.001, z]);
    box(b, 0.08, 0.05, 0.14, FITTING, [2.25, top + 0.025, z], [0, 0, -0.5]);
  }
  box(b, 6.8, 0.008, 0.02, LINE_Y, [0.0, top, 0.48]);
  a.add(new THREE.BoxGeometry(0.55, 0.012, 0.34), '#ffffff', { pos: [3.45, top + 0.002, 0.1] });
  // elevadores nas bordas (plataformas recortadas, um pouco abaixo do convés)
  for (const [x, z] of [
    [0.9, -1.15],
    [-1.5, 0.98],
    [0.2, 0.98],
  ] as const) {
    box(b, 0.6, 0.06, 0.36, FD, [x, fy + 0.03, z]);
    box(b, 0.62, 0.008, 0.38, steel('#2a2e33'), [x, top + 0.001, z]);
  }
  // ilha a boreste: quatro níveis, janelas, radares planos, controle de voo, chaminé e mastro
  const iz = 0.74;
  const IS = hullPaint('#6b737a');
  const IS2 = hullPaint('#737b82');
  frustum(b, -0.4, top, iz, 1.1, 0.4, 1.0, 0.34, 0.38, IS);
  frustum(b, -0.34, top + 0.38, iz, 0.94, 0.36, 0.86, 0.32, 0.24, IS2);
  frustum(b, -0.2, top + 0.62, iz, 0.62, 0.34, 0.52, 0.3, 0.2, IS, -0.02);
  for (const y of [0.16, 0.3]) for (const s of [-1, 1]) box(g, 0.86, 0.03, 0.008, WINDOW, [-0.4, top + y, iz + s * 0.2]);
  bridgeWindows(g, 0.07, top + 0.72, 0.3, 0.42, iz, -0.35);
  bridgeWindows(g, -0.7, top + 0.52, 0.3, 0.2, iz, 0.35);
  for (const s of [-1, 1]) box(b, 0.18, 0.16, 0.012, hullPaint('#4d555c'), [0.04, top + 0.5, iz + s * 0.19], [s * 0.12, 0, 0]);
  box(b, 0.012, 0.16, 0.18, hullPaint('#4d555c'), [0.1, top + 0.5, iz], [0, 0, -0.12]);
  frustum(b, -0.68, top + 0.62, iz, 0.26, 0.26, 0.22, 0.22, 0.3, IS2, -0.02);
  a.add(new THREE.BoxGeometry(0.24, 0.06, 0.25), '#ffffff', { pos: [-0.7, top + 0.84, iz] });
  box(b, 0.22, 0.03, 0.22, DARK, [-0.71, top + 0.93, iz]);
  cyl(b, 0.025, 0.04, 0.5, DARK, [-0.15, top + 1.07, iz], undefined, 5);
  box(b, 0.045, 0.07, 0.34, FITTING, [-0.15, top + 1.1, iz]);
  b.sphere(0.075, RADOME, [-0.15, top + 1.36, iz], undefined, 8);
  for (const dz of [-0.1, 0.1]) whip(b, -0.28, top + 0.82, iz + dz, 0.4);
  box(a, 0.2, 0.12, 0.012, '#ffffff', [-0.26, top + 1.24, iz]);
  for (const s of [-1, 1]) a.add(new THREE.BoxGeometry(0.3, 0.16, 0.008), '#ffffff', { pos: [-0.25, top + 0.28, iz + s * 0.205] });
  // sponsons com CIWS e lançadores nos cantos
  for (const [x, z] of [
    [3.3, 0.72],
    [-3.6, -1.0],
    [-3.6, 0.92],
    [1.6, -1.22],
  ] as const) {
    box(b, 0.32, 0.05, 0.26, UNDER, [x, fy - 0.1, z]);
    ciws(b, x, fy - 0.07, z);
  }
  // caças com as asas dobradas na fila de boreste e na popa, um pronto na catapulta, helicópteros e tratores
  for (let i = 0; i < 4; i++) deckJet(b, g, 2.7 - i * 0.48, 0.62, top, Math.PI * 0.82);
  for (let i = 0; i < 3; i++) deckJet(b, g, -2.7 + i * 0.5, 0.7, top, Math.PI * 1.2);
  deckJet(b, g, 3.0, -0.12, top, 0, false);
  helicopter(b, g, -1.1, top, 0.62, '#6a7278');
  helicopter(b, g, -3.5, top, 0.3, '#6a7278');
  for (const [x, z] of [
    [0.9, 0.5],
    [-2.3, 0.35],
    [1.9, 0.75],
  ] as const)
    box(b, 0.1, 0.05, 0.07, YELLOW, [x, top + 0.025, z]);
  // ligações casco-convés na proa e na popa (o balanço não flutua no ar)
  frustum(b, 3.75, 0.5, 0, 0.6, 0.6, 0.9, 1.0, fy - 0.5, HULL, 0.15);
  frustum(b, -3.7, 0.4, 0, 0.6, 1.3, 0.7, 1.7, fy - 0.4, HULL, -0.1);
  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [4.2, top, 0],
    navLights: navLights([-0.15, top + 1.46, iz], 0.1, top + 0.72, iz + 0.2, [-4.0, top + 0.02, 0]).map((n, i) => (i === 1 ? { ...n, at: [-0.4, fy - 0.05, -1.3] as V3 } : n)),
  };
}

// ------------------------------------------------------------------ cargueiro

const CONTAINERS = ['#c4562f', '#2f6d96', '#e0a43a', '#4f7a3c', '#9b3e3e', '#dad6cc', '#3b3f47'].map((c) => hullPaint(c));

/**
 * Cargueiro: casco cheio de fundo chato, proa com bulbo e roda lançada, popa redonda em balanço; superestrutura branca
 * em quatro andares à ré com as asas da ponte, chaminé com a cor da nação, baias de contêineres com as tampas de
 * escotilha e as pontes de peação, dois guindastes, mastro de proa, bote de queda livre na rampa de popa.
 */
export function buildCargoShip(): ShipModel {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 4.6,
    B: 1.2,
    D: 0.46,
    T: 0.26,
    bow: 0.26,
    bowFull: 2.8,
    flare: 0.5,
    rake: 0.16,
    sheerFwd: 0.1,
    stern: 0.22,
    transom: 0.42,
    sternRake: 0.2,
    flat: 0.95,
    cutup: 0.55,
  };
  const H = shipHull(b, lines, { topside: '#23324a', deck: '#7c3f34', bulwark: { h: 0.08, color: '#23324a', from: 1.5 } });
  const d = H.deckY(0);
  const WH = hullPaint('#e9e9e4');
  const WH2 = hullPaint('#efefea');
  // bulbo de proa
  hullLathe(
    b,
    smoothProfile(
      [
        [-0.35, 0.0],
        [-0.15, 0.09],
        [0.12, 0.1],
        [0.26, 0.06],
        [0.3, 0],
      ],
      3,
    ),
    ANTIFOUL,
    [H.bowX - 0.36, -0.15, 0],
    10,
  );
  anchors(b, H, 1.95, 0.42);
  hullBand(a, H, -1.9, 1.7, 0.09, 0.13, '#ffffff', true);
  deckEdge(b, H, -2.2, 2.1, hullPaint('#1a2638'));
  // superestrutura branca em andares (o de cima recuado), janelas, asas da ponte, chaminé na cor da nação
  frustum(b, -1.78, d, 0, 0.74, 1.0, 0.72, 0.98, 0.44, WH);
  frustum(b, -1.75, d + 0.44, 0, 0.64, 0.92, 0.6, 0.9, 0.2, WH2);
  box(b, 0.36, 0.035, 1.3, WH, [-1.53, d + 0.66, 0]);
  bridgeWindows(g, -1.43, d + 0.56, 0.86, 0.5);
  for (const y of [0.12, 0.24, 0.36]) for (const s of [-1, 1]) box(g, 0.56, 0.035, 0.008, WINDOW, [-1.78, d + y, s * 0.495]);
  for (const y of [0.12, 0.24, 0.36]) box(g, 0.008, 0.035, 0.8, WINDOW, [-1.408, d + y, 0]);
  frustum(b, -2.06, d + 0.44, 0, 0.3, 0.32, 0.24, 0.28, 0.42, WH, -0.02);
  a.add(new THREE.BoxGeometry(0.25, 0.12, 0.29), '#ffffff', { pos: [-2.07, d + 0.76, 0] });
  box(b, 0.24, 0.03, 0.27, DARK, [-2.07, d + 0.87, 0]);
  mast(b, a, -1.66, d + 0.68, 0.32);
  radarBar(b, -1.82, d + 0.68, 0.3);
  // bote de queda livre na rampa de popa e turcos
  const rx = -2.3;
  box(b, 0.05, 0.22, 0.05, FITTING, [rx + 0.05, d + 0.11, 0.3]);
  hullLathe(
    b,
    [
      [-0.2, 0],
      [-0.16, 0.06],
      [0.12, 0.07],
      [0.2, 0],
    ],
    ORANGE,
    [rx, d + 0.24, 0.3],
    6,
  );
  // contêineres em baias, com as tampas de escotilha e as pontes de peação entre elas
  let k = 0;
  const bays = 6;
  for (let i = 0; i < bays; i++) {
    const x = -1.18 + i * 0.47;
    const yd = H.deckY(x);
    box(b, 0.44, 0.05, 1.0, hullPaint('#556070'), [x, yd + 0.025, 0]);
    const tiers = [3, 2, 3, 3, 2, 1][i]!;
    for (const z of [-0.36, -0.12, 0.12, 0.36])
      for (let j = 0; j < tiers - (Math.abs(z) > 0.3 && i === 5 ? 1 : 0); j++) {
        const cy = yd + 0.14 + j * 0.17;
        box(b, 0.42, 0.165, 0.23, CONTAINERS[k++ % CONTAINERS.length]!, [x, cy, z]);
        if (fine()) box(b, 0.425, 0.008, 0.235, steel('#2a2e33'), [x, cy + 0.083, z]);
      }
    if (i < bays - 1) for (const s of [-1, 1]) box(b, 0.025, 0.3, 0.025, steel('#58616b'), [x + 0.235, yd + 0.15, s * 0.48]);
  }
  // guindastes: coluna, cabine e lança
  for (const [cx, cz] of [
    [-0.47, -0.5],
    [0.95, -0.5],
  ] as const) {
    const yd = H.deckY(cx);
    cyl(b, 0.06, 0.07, 0.55, YELLOW, [cx, yd + 0.275, cz], undefined, 6);
    box(b, 0.12, 0.1, 0.12, YELLOW, [cx, yd + 0.58, cz]);
    line(b, [cx, yd + 0.6, cz], [cx + 0.75, yd + 0.88, cz * 0.4], YELLOW, 0.025, 4);
  }
  // mastro de proa com luz, cabrestantes, guarda-corpos
  const mx = 1.95;
  cyl(b, 0.02, 0.025, 0.5, WH, [mx, H.deckY(mx) + 0.25, 0], undefined, 5);
  b.sphere(0.025, hullPaint('#f2e6a0'), [mx, H.deckY(mx) + 0.52, 0], undefined, 5);
  for (const z of [-0.2, 0.2]) cyl(b, 0.04, 0.045, 0.05, FITTING, [2.05, H.deckY(2.05) + 0.025, z], undefined, 6);
  for (const z of [-0.3, 0.3]) cyl(b, 0.035, 0.04, 0.05, FITTING, [-2.05, d + 0.025, z], undefined, 6);
  deckRails(b, H, -2.25, -1.3);
  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [2.3, d, 0],
    navLights: navLights([1.95, H.deckY(1.95) + 0.56, 0], -1.45, d + 0.7, 0.64, [H.sternX + 0.02, d + 0.1, 0]),
  };
}

/**
 * Pesqueiro: traineira costeira, bem menor que o cargueiro. Casco verde-escuro com tosamento forte (proa alta), amurada
 * clara e faixa da nação, convés de madeira, timoneira à vante com as janelas da frente inclinadas, mastro com as
 * tangones abertas, pórtico de popa com o cabo e o tambor da rede, boias e caixas de peixe.
 */
export function buildFishingBoat(): ShipModel {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const lines: Lines = {
    L: 2.5,
    B: 0.84,
    D: 0.3,
    T: 0.2,
    bow: 0.42,
    bowFull: 1.9,
    flare: 1.0,
    rake: 0.14,
    sheerFwd: 0.2,
    sheerAft: 0.04,
    stern: 0.22,
    transom: 0.55,
    sternRake: 0.06,
    flat: 0.35,
    cutup: 0.4,
  };
  const H = shipHull(b, lines, { topside: '#1f5a46', deck: '#9a7451', bulwark: { h: 0.08, color: '#e8e4da' } });
  const d = H.deckY(0);
  hullBand(a, H, -1.15, 1.1, 0.04, 0.08, '#ffffff', true);
  // timoneira à vante: casa branca, janelas da frente inclinadas para fora, teto com beiral
  const WH = hullPaint('#eeeee8');
  const wx = 0.38;
  const wy = H.deckY(wx - 0.3);
  frustum(b, wx, wy, 0, 0.62, 0.56, 0.6, 0.52, 0.38, WH, 0.03);
  box(b, 0.74, 0.035, 0.64, hullPaint('#dcdcd4'), [wx + 0.04, wy + 0.4, 0]);
  const BLUE = '#3f6fb3';
  for (const x of [wx - 0.18, wx, wx + 0.18]) for (const s of [-1, 1]) box(g, 0.13, 0.11, 0.008, BLUE, [x, wy + 0.27, s * 0.268]);
  for (const z of [-0.16, 0, 0.16]) box(g, 0.008, 0.12, 0.13, BLUE, [wx + 0.33, wy + 0.28, z], [0, 0, 0.12]);
  box(g, 0.008, 0.15, 0.1, BLUE, [wx - 0.31, wy + 0.2, 0.12]);
  // teto: radome, holofote, mastro com a bandeira e a luz; escapamento
  cyl(b, 0.07, 0.07, 0.05, RADOME, [wx + 0.1, wy + 0.44, 0.1], undefined, 8);
  box(b, 0.18, 0.03, 0.08, RADOME, [wx - 0.14, wy + 0.43, -0.12]);
  whip(b, wx - 0.07, wy + 0.42, 0.18, 0.5);
  mast(b, a, wx - 0.33, wy + 0.42, 0.62);
  b.sphere(0.025, hullPaint('#f2e6a0'), [wx - 0.33, wy + 1.05, 0], undefined, 5);
  cyl(b, 0.04, 0.045, 0.34, steel('#2f3236'), [wx - 0.42, wy + 0.17, -0.2], undefined, 6);
  // tangones: duas varas abertas do mastro de pesca (silhueta da traineira), com os cabos
  const POLE = steel('#9aa0a5');
  const mx = -0.15;
  const my = d + 0.75;
  cyl(b, 0.02, 0.025, 0.75, POLE, [mx, d + 0.375, 0], undefined, 5);
  for (const s of [-1, 1]) {
    line(b, [mx, d + 0.5, s * 0.08], [mx - 0.05, d + 0.95, s * 0.72], POLE, 0.012, 4);
    line(b, [mx, my, 0], [mx - 0.05, d + 0.95, s * 0.72], DARK, 0.005);
    line(b, [mx - 0.05, d + 0.95, s * 0.72], [mx - 0.25, 0.05, s * 0.7], DARK, 0.004);
  }
  // pórtico de popa em A, cabos, tambor da rede, boias e caixas de peixe
  const GA = steel('#c9cbc8');
  const gx = -1.02;
  for (const s of [-1, 1]) line(b, [gx + 0.04, d, s * 0.3], [gx - 0.06, d + 0.68, s * 0.3], GA, 0.025, 4);
  box(b, 0.06, 0.06, 0.66, GA, [gx - 0.06, d + 0.68, 0]);
  line(b, [gx - 0.06, d + 0.68, 0], [mx, my, 0], DARK, 0.006);
  line(b, [gx - 0.12, d + 0.64, 0], [gx - 0.14, d + 0.12, 0], DARK, 0.006);
  cyl(b, 0.12, 0.12, 0.4, steel('#5a5f66'), [-0.55, d + 0.14, 0], [Math.PI / 2, 0, 0], 10);
  cyl(b, 0.125, 0.125, 0.3, canvas('#2e7d6b'), [-0.55, d + 0.14, 0], [Math.PI / 2, 0, 0], 10);
  box(b, 0.18, 0.05, 0.36, canvas('#3a4a3a'), [-0.55, d + 0.28, 0]);
  for (const z of [-0.33, 0.33]) b.sphere(0.065, ORANGE, [-1.15, d + 0.05, z], undefined, 7);
  b.sphere(0.055, ORANGE, [-0.82, d + 0.06, -0.3], undefined, 7);
  const BOX = rubber('#3d82b8');
  for (const [x, z, y] of [
    [-0.82, 0.18, 0],
    [-0.82, 0.31, 0],
    [-0.96, 0.25, 0.07],
  ] as const)
    box(b, 0.12, 0.07, 0.11, BOX, [x, d + 0.035 + y, z]);
  anchors(b, H, 0.98, 0.26);
  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [1.3, d, 0],
    navLights: navLights([wx - 0.33, wy + 1.1, 0], wx + 0.1, wy + 0.28, 0.29, [H.sternX + 0.02, d + 0.1, 0]),
  };
}
