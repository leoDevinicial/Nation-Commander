import type { BuildingType } from '../../../../shared/sim/config.ts';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { blueWindow, blueWindowX, chinar, datePalm, flagpole, fortWall, GULF, gulfArcade, gulfDoor, hipRoof, poplar, sharafa, TAJIK, type DesertTradition } from './desertStyle.ts';
import type { EraAnchors } from './hq.ts';

/**
 * Centro de Comando do mapa Deserto no Futuro Próximo (19/12, pedido do responsável: "futurismo misturado com essa
 * vibe bem desértica, não totalmente futurista, meio que uma mistura, agridoce").
 *
 * A regra é a mesma da arquitetura do Deserto (`desertStyle.ts`, `docs/ARQUITETURA_DO_DESERTO.md`): cada nação segue a
 * sua tradição inteira, sem nada religioso nem escrita. O que muda na era 4 é que a tradição ganha a técnica de hoje
 * sem perder a planta, a cor e o ritmo:
 * - Golfo: a mesma casa-sede de pátio em U. O térreo segue em gesso e coral com os nichos e a galeria em arcos; o andar
 *   de cima vira vidro atrás de aletas verticais claras (os nichos verticais relidos como quebra-sol, como nas fachadas
 *   novas de Abu Dhabi e Doha). As torres de vento (barjeel) viram torres de vento modernas de taipa com venezianas
 *   escuras e anel de luz (a torre de vento de Masdar é a referência de forma), meio pátio coberto por uma pérgola
 *   fotovoltaica, um canal de água (falaj) entre as tamareiras, a torre de operações de taipa com a sala de vidro e o
 *   heliponto do drone. As ameias (sharafa) ficam na coroa dos blocos e no portão.
 * - Tajique: o mesmo prédio cívico em U. As alas mantêm o telhado verde de quatro águas e as janelas azuis; o bloco do
 *   fundo ganha laje fina em balanço, pérgola fotovoltaica e heliponto; a torre central sobe com um andar de vidro num
 *   quadro de ganch coroado por uma faixa de azulejo turquesa; o pórtico de colunas ganha marquise com luz; na praça,
 *   o canal de irrigação (aryk) com plátanos e choupos.
 * Cor da nação só nas faixas de luz, no heliponto e na bandeira (a camada `accent` brilha na era 4). Só visual.
 */

type V3 = [number, number, number];

/** Taipa (terra socada) e compósito claro: os dois materiais "novos" que conversam com o gesso e o coral. */
const RAMMED = '#c9ad84';
const RAMMED_D = '#b39570';
const FIN = '#efe7d6';
const LOUVER = '#3d3a36';
const WATER = '#4f8fa0';
const STEEL = '#8a8478';

/** Aletas verticais claras numa face (ao longo de `ax`, entre `from` e `to`, na linha `fixed`, para fora em `s`). */
function fins(b: PartBuilder, ax: 'x' | 'z', from: number, to: number, fixed: number, s: number, y0: number, h: number, step = 0.22): void {
  const n = Math.max(2, Math.round((to - from) / step));
  for (let i = 0; i <= n; i++) {
    const p = from + ((to - from) * i) / n;
    if (ax === 'x') b.box(0.026, h, 0.075, FIN, [p, y0 + h / 2, fixed + s * 0.038]);
    else b.box(0.075, h, 0.026, FIN, [fixed + s * 0.038, y0 + h / 2, p]);
  }
}

/**
 * Coroa da laje: mureta fina em volta e as ameias (sharafa) só nas bordas de fora (`edges`: −z, +z, −x, +x); para o
 * pátio, a borda fica lisa (o orçamento de triângulos vai para a fachada que se vê de fora).
 */
function crown(b: PartBuilder, x: number, z: number, w: number, d: number, y: number, edges: { nz?: boolean; pz?: boolean; nx?: boolean; px?: boolean }): void {
  for (const s of [-1, 1]) {
    b.box(w, 0.05, 0.035, FIN, [x, y + 0.025, z + s * (d / 2 - 0.018)]);
    b.box(0.035, 0.05, d, FIN, [x + s * (w / 2 - 0.018), y + 0.025, z]);
  }
  const nx = Math.max(2, Math.round(w / 0.3));
  const nz = Math.max(2, Math.round(d / 0.3));
  for (const [on, s] of [
    [edges.nz, -1],
    [edges.pz, 1],
  ] as const)
    if (on) for (let i = 0; i < nx; i++) sharafa(b, x - w / 2 + (w * (i + 0.5)) / nx, y + 0.05, z + s * (d / 2 - 0.018), 0, 0.8, FIN);
  for (const [on, s] of [
    [edges.nx, -1],
    [edges.px, 1],
  ] as const)
    if (on) for (let i = 0; i < nz; i++) sharafa(b, x + s * (w / 2 - 0.018), y + 0.05, z - d / 2 + (d * (i + 0.5)) / nz, Math.PI / 2, 0.8, FIN);
}

/** Nichos verticais rebaixados e retos numa face (como `niches`, sem a ponta). */
function slots(b: PartBuilder, ax: 'x' | 'z', from: number, to: number, fixed: number, s: number, y0: number, h: number): void {
  const n = Math.max(2, Math.round((to - from) / 0.26));
  for (let i = 0; i < n; i++) {
    const t = from + ((to - from) * (i + 0.5)) / n;
    const f = fixed + s * 0.006;
    if (ax === 'x') b.box(0.08, h, 0.012, GULF.shade, [t, y0 + h / 2, f]);
    else b.box(0.012, h, 0.08, GULF.shade, [f, y0 + h / 2, t]);
  }
}

/** Faixa de luz na cor da nação numa face (camada `accent`). */
function ledX(a: PartBuilder, x: number, y: number, z: number, len: number): void {
  a.box(len, 0.024, 0.014, '#ffffff', [x, y, z]);
}
function ledZ(a: PartBuilder, x: number, y: number, z: number, len: number): void {
  a.box(0.014, 0.024, len, '#ffffff', [x, y, z]);
}

/**
 * Torre de vento moderna: fuste de taipa com sulcos, a parte alta aberta com venezianas horizontais escuras nos quatro
 * lados, anel de luz e a capa clara com duas ameias por face (a herança).
 */
function windTower(b: PartBuilder, a: PartBuilder, x: number, y: number, z: number, w: number, h: number): void {
  const shaft = h * 0.62;
  const open = h * 0.3;
  b.box(w, shaft, w, RAMMED, [x, y + shaft / 2, z]);
  for (const k of [0.3, 0.55, 0.8]) b.box(w + 0.006, 0.012, w + 0.006, RAMMED_D, [x, y + shaft * k, z]);
  const y1 = y + shaft;
  b.box(w * 0.82, open, w * 0.82, LOUVER, [x, y1 + open / 2, z]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(w * 0.14, open, w * 0.14, RAMMED, [x + sx * (w / 2 - w * 0.07), y1 + open / 2, z + sz * (w / 2 - w * 0.07)]);
  for (let k = 0; k < 3; k++) {
    const yy = y1 + open * (0.22 + k * 0.28);
    for (const s of [-1, 1]) {
      b.box(w * 0.74, 0.02, 0.05, LOUVER, [x, yy, z + s * w * 0.42], [s * 0.5, 0, 0]);
      b.box(0.05, 0.02, w * 0.74, LOUVER, [x + s * w * 0.42, yy, z], [0, 0, -s * 0.5]);
    }
  }
  const y2 = y1 + open;
  for (const s of [-1, 1]) {
    ledX(a, x, y2 - 0.02, z + s * (w / 2 + 0.008), w);
    ledZ(a, x + s * (w / 2 + 0.008), y2 - 0.02, z, w);
  }
  b.box(w * 1.16, 0.05, w * 1.16, FIN, [x, y2 + 0.025, z]);
  for (const s of [-1, 1])
    for (const o of [-w * 0.24, w * 0.24]) {
      sharafa(b, x + o, y2 + 0.05, z + s * w * 0.52, 0, 0.7, FIN);
      sharafa(b, x + s * w * 0.52, y2 + 0.05, z + o, Math.PI / 2, 0.7, FIN);
    }
}

/** Mesa de painéis fotovoltaicos (camada de painéis) sobre pés, inclinada para o sol (norte = −z). */
function pvTable(pv: PartBuilder, b: PartBuilder, x: number, y: number, z: number, w: number, d: number, legs = true): void {
  // células azul-escuras (material dos painéis) sobre a moldura de alumínio
  pv.box(w - 0.03, 0.02, d - 0.03, '#1f2f4c', [x, y + 0.25, z], [-0.22, 0, 0]);
  b.box(w, 0.018, d, '#b9bfc5', [x, y + 0.236, z], [-0.22, 0, 0]);
  if (!legs) return;
  for (const sx of [-1, 1])
    for (const [dz, h] of [
      [-d * 0.4, 0.16],
      [d * 0.4, 0.33],
    ] as const)
      b.box(0.03, h, 0.03, STEEL, [x + sx * w * 0.42, y + h / 2, z + dz]);
}

/** Heliponto do drone: disco escuro com o anel na cor da nação. */
function dronePad(b: PartBuilder, a: PartBuilder, x: number, y: number, z: number, r = 0.38): void {
  a.cyl(r, r, 0.014, '#ffffff', [x, y + 0.007, z], undefined, 16);
  b.cyl(r * 0.86, r * 0.86, 0.02, LOUVER, [x, y + 0.012, z], undefined, 16);
  b.box(r * 0.9, 0.004, 0.05, FIN, [x, y + 0.024, z]);
  b.box(0.05, 0.004, r * 0.9, FIN, [x, y + 0.024, z]);
}

/** Mastro treliçado de comunicações; devolve o topo. */
function lattice(b: PartBuilder, x: number, y: number, z: number, h: number): V3 {
  b.cyl(0.018, 0.03, h, STEEL, [x, y + h / 2, z], undefined, 5);
  for (const k of [0.33, 0.6, 0.84]) b.box(0.3 - k * 0.14, 0.015, 0.015, STEEL, [x, y + h * k, z]);
  return [x, y + h, z];
}

/** Golfo, Futuro Próximo. */
function gulfHQFuture(): { base: ModelLayers; panels: ModelLayers; height: number; anchors: EraAnchors } {
  const l = layers();
  const pvl = layers();
  const { body: b, accent: a, glass: g } = l;
  const pv = pvl.body;
  b.box(5.96, 0.04, 5.96, GULF.ground, [0, 0.02, 0]);
  // praça da frente em pedra clara com a linha de luz que leva ao portão
  b.box(2.4, 0.012, 1.0, '#e2d6bd', [0, 0.046, 2.45]);
  a.box(0.05, 0.006, 0.95, '#ffffff', [0, 0.055, 2.45]);
  b.box(3.1, 0.012, 2.9, GULF.court, [0, 0.046, 0.35]);
  const H0 = 1.0;
  const H1 = 0.9;
  const y1 = 0.04 + H0 + 0.06;
  const R = y1 + H1 + 0.07;
  // blocos: fundo (5,0 × 1,5) e alas (0,9 × 3,0), térreo de gesso e andar de vidro atrás das aletas
  const blocks: [number, number, number, number, Parameters<typeof crown>[6]][] = [
    [0, -1.9, 5.0, 1.5, { nz: true, nx: true, px: true }],
    [-2.05, 0.35, 0.9, 3.0, { nx: true, pz: true }],
    [2.05, 0.35, 0.9, 3.0, { px: true, pz: true }],
  ];
  for (const [x, z, w, d, edges] of blocks) {
    b.box(w, H0, d, GULF.plaster, [x, 0.04 + H0 / 2, z]);
    b.box(w + 0.08, 0.06, d + 0.08, FIN, [x, 0.04 + H0 + 0.03, z]);
    g.box(w - 0.1, H1, d - 0.1, '#ffffff', [x, y1 + H1 / 2, z]);
    b.box(w + 0.1, 0.07, d + 0.1, FIN, [x, R - 0.035, z]);
    crown(b, x, z, w, d, R, edges);
  }
  // nichos do térreo nas faces de fora, retos (a ponta fica para as ameias e o portão)
  slots(b, 'x', -2.3, 2.3, -2.65, -1, 0.04 + H0 * 0.12, H0 * 0.72);
  for (const s of [-1, 1]) slots(b, 'z', -1.0, 1.7, s * 2.5, s, 0.04 + H0 * 0.12, H0 * 0.72);
  // galeria em arcos do térreo no pátio
  gulfArcade(b, 0, -1.14, 3.0, 0, 0.06, 0.85);
  for (const s of [-1, 1]) gulfArcade(b, s * 1.59, 0.35, 2.7, -s * (Math.PI / 2), 0.06, 0.85);
  // aletas do andar de cima, em todas as faces à vista
  fins(b, 'x', -2.45, 2.45, -2.6, -1, y1, H1);
  fins(b, 'x', -1.55, 1.55, -1.2, 1, y1, H1);
  for (const s of [-1, 1]) {
    fins(b, 'z', -2.6, 1.8, s * 2.45, s, y1, H1);
    fins(b, 'z', -1.1, 1.8, s * 1.65, -s, y1, H1);
    fins(b, 'x', s * 1.65, s * 2.45, 1.8, 1, y1, H1);
  }
  // faixas de luz na laje entre os andares
  ledX(a, 0, 0.04 + H0 + 0.03, -2.69, 5.08);
  ledX(a, 0, 0.04 + H0 + 0.03, -1.11, 3.2);
  for (const s of [-1, 1]) {
    ledZ(a, s * 2.54, 0.04 + H0 + 0.03, 0.35 - 0.75, 4.5);
    ledX(a, s * 2.05, 0.04 + H0 + 0.03, 1.89, 0.98);
  }
  // muro da frente e o portão (ameias e porta de teca), com a bandeira em cima
  fortWall(b, 'x', -1.6, -0.5, 1.8, 0.9, 0.14, GULF.coral, GULF.coral);
  fortWall(b, 'x', 0.5, 1.6, 1.8, 0.9, 0.14, GULF.coral, GULF.coral);
  b.box(1.0, 1.35, 0.26, GULF.plaster, [0, 0.04 + 0.675, 1.8]);
  for (const x of [-0.3, 0, 0.3]) sharafa(b, x, 0.04 + 1.35, 1.8, 0, 1.1);
  gulfDoor(b, 0, 1.935, 0.36, 0.62);
  g.box(0.5, 0.12, 0.01, '#ffffff', [0, 0.04 + 0.78, 1.94]);
  ledX(a, 0, 0.04 + 1.18, 1.94, 0.86);
  flagpole(b, a, 0.36, 0.04 + 1.35, 1.8, 1.0);
  // meio pátio sob a pérgola fotovoltaica; na outra metade, o canal de água entre as tamareiras
  for (const x of [-1.4, 1.4]) b.cyl(0.035, 0.035, 2.25, FIN, [x, 0.04 + 1.125, 0.25], undefined, 6);
  b.box(3.0, 0.05, 0.06, FIN, [0, 2.3, 0.25]);
  for (const x of [-1.0, 0, 1.0]) b.box(0.05, 0.05, 1.42, FIN, [x, 2.3, -0.46]);
  for (const x of [-1.0, 0, 1.0]) for (const z of [-0.82, -0.12]) pvTable(pv, b, x, 2.08, z, 0.92, 0.64, false);
  b.box(0.36, 0.02, 1.5, GULF.shade, [0, 0.05, 1.0]);
  b.box(0.26, 0.022, 1.4, WATER, [0, 0.052, 1.0]);
  datePalm(b, -0.75, 1.05, 1.15);
  datePalm(b, 0.8, 0.7, 1.0);
  // torres de vento modernas nos cantos, como as antigas
  windTower(b, a, -2.1, R, -2.2, 0.5, 1.2);
  windTower(b, a, 2.1, R, -2.2, 0.5, 1.2);
  windTower(b, a, 2.05, R, 1.35, 0.42, 0.95);
  // torre de operações: fuste de taipa e a sala de vidro sob a laje, com faixa de luz
  const tx = -0.95;
  const tz = -1.95;
  const top = 3.35;
  b.box(0.7, top - R, 0.7, RAMMED, [tx, R + (top - R) / 2, tz]);
  for (const s of [-1, 1]) {
    b.box(0.05, top - R - 0.2, 0.012, RAMMED_D, [tx + s * 0.18, R + (top - R) / 2, tz + 0.356]);
    b.box(0.012, top - R - 0.2, 0.05, RAMMED_D, [tx + s * 0.356, R + (top - R) / 2, tz + 0.18]);
  }
  b.box(0.9, 0.05, 0.9, FIN, [tx, top + 0.025, tz]);
  g.box(0.86, 0.38, 0.86, '#ffffff', [tx, top + 0.24, tz]);
  for (const s of [-1, 1]) for (const k of [-1, 1]) b.box(0.04, 0.38, 0.04, FIN, [tx + s * 0.43, top + 0.24, tz + k * 0.43]);
  b.box(1.08, 0.06, 1.08, FIN, [tx, top + 0.46, tz]);
  for (const s of [-1, 1]) {
    ledX(a, tx, top + 0.415, tz + s * 0.548, 1.08);
    ledZ(a, tx + s * 0.548, top + 0.415, tz, 1.08);
  }
  // heliponto do drone e o mastro de comunicações no telhado do fundo
  dronePad(b, a, 0.75, R, -1.9);
  const mast = lattice(b, 1.5, R, -2.4, 1.5);
  return {
    base: l.build(),
    panels: pvl.build(),
    height: 4.0,
    anchors: { radar: [tx, top + 0.49, tz], solar: [], mastTop: mast, led: [], drone: [0.75, R + 1.25, -1.9] },
  };
}

/** Tajique, Futuro Próximo. */
function tajikHQFuture(): { base: ModelLayers; panels: ModelLayers; height: number; anchors: EraAnchors } {
  const l = layers();
  const pvl = layers();
  const { body: b, accent: a, glass: g } = l;
  const pv = pvl.body;
  b.box(5.96, 0.04, 5.96, TAJIK.ground, [0, 0.02, 0]);
  b.box(4.6, 0.014, 1.9, TAJIK.paving, [0, 0.047, 1.9]);
  for (const s of [-1, 1]) b.box(1.2, 0.05, 1.0, TAJIK.lawn, [s * 1.6, 0.065, 2.2]);
  // canal de irrigação (aryk) na beira da praça
  b.box(4.5, 0.02, 0.16, TAJIK.stone, [0, 0.05, 1.32]);
  b.box(4.4, 0.022, 0.1, WATER, [0, 0.052, 1.32]);
  // bloco do fundo: ganch com soco de adobe, laje fina em balanço e faixa de luz sob a laje
  const bh = 1.6;
  b.box(4.6, bh, 1.6, TAJIK.ganch, [0, 0.04 + bh / 2, -1.4]);
  b.box(4.61, 0.1, 1.61, TAJIK.adobeDark, [0, 0.09, -1.4]);
  const R = 0.04 + bh + 0.06;
  b.box(4.95, 0.06, 1.95, '#e9e4da', [0, R - 0.03, -1.4]);
  ledX(a, 0, R - 0.075, -0.6 + 0.01, 4.6);
  ledX(a, 0, R - 0.075, -2.2 - 0.01, 4.6);
  // alas: o telhado verde de quatro águas de sempre
  for (const s of [-1, 1]) {
    b.box(0.9, 1.2, 2.0, TAJIK.ganch, [s * 1.85, 0.04 + 0.6, 0.4]);
    b.box(0.91, 0.1, 2.01, TAJIK.adobeDark, [s * 1.85, 0.09, 0.4]);
    hipRoof(b, s * 1.85, 0.04 + 1.2 + 0.03, 0.4, 0.9, 2.0, 0.27, TAJIK.roofGreen);
  }
  // torre central: ganch até 1,8, andar de vidro num quadro de ganch e a faixa de azulejo turquesa no alto
  const tz = -1.25;
  const t0 = 1.84;
  const t1 = 3.1;
  b.box(1.3, t0 - 0.04, 1.2, TAJIK.ganch, [0, 0.04 + (t0 - 0.04) / 2, tz]);
  g.box(1.2, t1 - t0, 1.1, '#ffffff', [0, (t0 + t1) / 2, tz]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.14, t1 - t0, 0.14, TAJIK.ganch, [sx * 0.58, (t0 + t1) / 2, tz + sz * 0.53]);
  for (const y of [t0 + 0.42, t0 + 0.84]) {
    b.box(1.32, 0.03, 0.03, TAJIK.ganch, [0, y, tz + 0.6]);
    b.box(1.32, 0.03, 0.03, TAJIK.ganch, [0, y, tz - 0.6]);
  }
  b.box(1.42, 0.16, 1.32, TAJIK.ganch, [0, t1 + 0.08, tz]);
  b.box(1.44, 0.05, 1.34, TAJIK.tile, [0, t1 + 0.1, tz]);
  b.box(1.5, 0.05, 1.4, '#e9e4da', [0, t1 + 0.185, tz]);
  for (const s of [-1, 1]) {
    ledX(a, 0, t1 - 0.03, tz + s * 0.62, 1.3);
    ledZ(a, s * 0.66, t1 - 0.03, tz, 1.2);
  }
  // pórtico de colunas sob a marquise com luz na borda; entrada da torre em moldura de azulejo e painel lápis
  b.box(2.5, 0.08, 0.8, TAJIK.stone, [0, 0.08, -0.2]);
  for (let k = 0; k < 6; k++) {
    const x = -1.05 + k * 0.42;
    b.box(0.09, 1.35, 0.09, TAJIK.ganch, [x, 0.12 + 0.675, 0.1]);
    b.box(0.15, 0.06, 0.15, TAJIK.ochre, [x, 0.12 + 1.37, 0.1]);
  }
  b.box(2.8, 0.07, 1.0, '#e9e4da', [0, 1.56, -0.15]);
  ledX(a, 0, 1.52, 0.36, 2.8);
  b.box(2.62, 0.03, 0.012, TAJIK.tile, [0, 1.48, 0.356]);
  b.box(0.7, 1.0, 0.012, TAJIK.tile, [0, 0.62, -0.64]);
  b.box(0.56, 0.86, 0.014, TAJIK.lapis, [0, 0.6, -0.635]);
  g.box(0.36, 0.6, 0.01, '#ffffff', [0, 0.42, -0.628]);
  // janelas azuis, agora altas e estreitas
  for (const x of [-2.05, -1.65, -1.25, 1.25, 1.65, 2.05]) {
    blueWindow(b, g, x, 0.55, -0.594, 0.14, 0.3);
    blueWindow(b, g, x, 1.2, -0.594, 0.14, 0.3);
  }
  for (const s of [-1, 1]) {
    for (const x of [-0.2, 0.2]) blueWindow(b, g, s * 1.85 + x, 0.6, 1.406, 0.14, 0.3);
    for (const z of [0, 0.8]) blueWindowX(b, g, s * 2.3, 0.6, z, s, 0.14, 0.3);
  }
  // telhado do fundo: pérgola fotovoltaica à direita, heliponto e mastro à esquerda
  for (const x of [0.95, 1.85]) pvTable(pv, b, x, R, -1.4, 0.82, 1.1);
  dronePad(b, a, -1.55, R, -1.35);
  const mast = lattice(b, -0.85, R, -1.95, 1.4);
  // praça: mastro da bandeira, plátanos e choupos
  b.cyl(0.3, 0.34, 0.12, TAJIK.stone, [0, 0.1, 2.3], undefined, 10);
  flagpole(b, a, 0, 0.16, 2.3, 2.0);
  chinar(b, -2.45, 2.55, 0.8);
  chinar(b, 2.45, 2.55, 0.8);
  for (const x of [-2.6, 2.6]) poplar(b, x, 1.5, 1.4);
  return {
    base: l.build(),
    panels: pvl.build(),
    height: 3.8,
    anchors: { radar: [0, t1 + 0.21, tz], solar: [], mastTop: mast, led: [], drone: [-1.55, R + 1.25, -1.35] },
  };
}

const cache = new Map<DesertTradition, ReturnType<typeof gulfHQFuture>>();

/**
 * Modelo do Futuro Próximo (era 4) no mapa Deserto, ou null para os tipos que ficam no modelo da tradição. Hoje só o
 * Centro de Comando.
 */
export function desertFutureModel(type: BuildingType, tradition: DesertTradition): ReturnType<typeof gulfHQFuture> | null {
  if (type !== 'hq') return null;
  let m = cache.get(tradition);
  if (!m) cache.set(tradition, (m = tradition === 'gulf' ? gulfHQFuture() : tajikHQFuture()));
  return m;
}

/** Esquece os modelos guardados (as geometrias são descartadas por `disposeBuildingModels`). */
export function forgetDesertFuture(): void {
  cache.clear();
}

/**
 * Pontos das peças de era nos Centros de Comando do Deserto das eras 2 e 3 (o modelo da tradição): sem eles, o radar,
 * os painéis e as antenas usavam os pontos do Centro de Comando de fora do Deserto e ficavam no ar (relato de 19/12).
 * O Golfo tem telhado plano atrás da platibanda; o tajique, telhados de quatro águas: o radar vai na cumeeira do fundo,
 * sem painéis nem antenas no mastro da bandeira.
 */
export const DESERT_HQ_ANCHORS: Record<DesertTradition, EraAnchors> = {
  gulf: {
    radar: [2.05, 1.94, 0.15],
    solar: [[-1.15, 1.94, -1.85]],
    mastTop: [1.0, 3.44, -2.1],
    led: [
      [0, 1.8, -2.68, 5.0, 0],
      [2.53, 1.8, 0.35, 3.0, Math.PI / 2],
      [-2.53, 1.8, 0.35, 3.0, Math.PI / 2],
    ],
  },
  tajik: {
    radar: [1.4, 0.04 + 1.6 + 0.03 + 0.45, -1.4],
    solar: [],
    mastTop: null,
    led: [
      [0, 1.52, -2.215, 4.6, 0],
      [2.315, 1.12, 0.4, 2.0, Math.PI / 2],
      [-2.315, 1.12, 0.4, 2.0, Math.PI / 2],
    ],
  },
};
