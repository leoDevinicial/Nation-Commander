import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { modelDetail, PartBuilder, type ModelLayers } from './kit.ts';
import type { UnitMotion } from './unitModels.ts';
import { finishSoldierPart, paint, SURFACE, type V3 } from './soldierPrims.ts';

/**
 * Kit dos veículos no padrão novo (19/12; o tanque-piloto foi aprovado e o padrão foi levado a todos os veículos, pedido
 * do responsável pelo projeto). Tudo o que os veículos dividem fica aqui, para que leiam como uma família só:
 * - a paleta (chapa camuflada em dois tons, galões, aço da esteira, metal, borracha, lona e madeira);
 * - as primitivas de quinas vivas (`box`, `cyl`, `convex`, `crate` com o chanfro desenhado, `lathe` para canos, `prism`
 *   para chapas pelo perfil lateral);
 * - o acabamento (`finishArmor`: normal por face, superfície por cor, camuflagem nas chapas e um tom leve por chapa);
 * - a rodagem cheia: esteira em sapatas (`TrackSpec`, `wrapTrack`, elos animados) e pneus com garras (`tire`), com as
 *   rodas como peças animadas com o pivô no eixo (`unitModels.finishRig`);
 * - a tripulação na escotilha, sem rosto (decisão de arte dos soldados).
 *
 * O tom de cada era vem do material (`eraUnitCamoMaterial`), não da cor do modelo: a mesma tinta em todas as eras, como
 * os soldados. A cor da nação só como faixa (camada `accent`).
 */

// ------------------------------------------------------------------ cores e superfícies

/** Chapas pintadas (levam a camuflagem). */
export const ARMOR = paint('#5b6642', 'armor');
/** Segundo tom de chapa (saias, mantelete, caixas): mesma tinta, peça de outra fornada. */
export const ARMOR_DK = paint('#4f5a3a', 'armor');
/** Galões e caixas de munição: pintados, sem a estampa. */
export const JERRY = paint('#4a5537', 'armor');
export const TRACK = paint('#3a3934', 'tread');
/** Sapatas de reserva e aço gasto: o mesmo aço da esteira, mais claro (ficam ao sol). */
export const SPARE = paint('#57544b', 'tread');
export const STEEL = paint('#45494a', 'metal');
export const GUN = paint('#3c4041', 'gunmetal');
export const RUBBER = paint('#252624', 'rubber');
export const CANVAS = paint('#77704f', 'fabric');
export const WOOD = paint('#6a5538', 'fabric');
/** Tripulação: farda, capacete e a balaclava (sem rosto). */
export const CREW = paint('#4d5434', 'fabric');
export const CREW_HELMET = paint('#434a2f', 'rigid');
export const CREW_MASK = paint('#2a2c27', 'knit');
/** Fundo das grades, furos e frestas: escuro, sem superfície. */
export const VOID = '#151614';
/** Lanternas âmbar de comboio e farol: cores próprias (não são vidro nem a cor da nação). */
export const AMBER = '#c98d2c';

const CAMO = new Set([ARMOR, ARMOR_DK]);
/** Escala da estampa no veículo (a farda usa 1): manchas de ~0,3 a 0,6 de largura num tanque de 2,3. */
export const CAMO_SCALE = 0.11;

/** Miúdo extra (parafusos, alças, grades): só no Alto e no Ultra. */
export const fine = () => modelDetail() !== 'standard';
/** Lados dos cilindros: poucos de propósito (facetas), um pouco mais no Alto e no Ultra. */
export const seg = (n: number) => (modelDetail() === 'cinematic' ? Math.round(n * 1.75) : modelDetail() === 'ultra' ? Math.round(n * 1.4) : n);

// ------------------------------------------------------------------ primitivas

/** Caixa de quinas vivas (as quinas arredondadas do Ultra viram plástico; o chanfro aqui é desenhado). */
export function box(b: PartBuilder, w: number, h: number, d: number, color: string, pos: V3, rot?: V3): void {
  b.add(new THREE.BoxGeometry(w, h, d), color, { pos, rot });
}

export function cyl(b: PartBuilder, rTop: number, rBottom: number, h: number, color: string, pos: V3, rot: V3 | undefined, n: number): void {
  b.add(new THREE.CylinderGeometry(rTop, rBottom, h, seg(n)), color, { pos, rot });
}

/** Cilindro deitado ao longo de z (rodas, cubos, rolos). */
export const ALONG_Z: V3 = [Math.PI / 2, 0, 0];
/** Cilindro deitado ao longo de x (canos, cabos). */
export const ALONG_X: V3 = [0, 0, Math.PI / 2];

export function convex(b: PartBuilder, pts: V3[], color: string): void {
  b.add(new ConvexGeometry(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))), color);
}

/** Os pontos de um lado (z ≥ 0) espelhados para o outro: sólidos simétricos em z. */
export function mirrored(pts: V3[]): V3[] {
  return pts.flatMap(([x, y, z]) => [[x, y, z] as V3, [x, y, -z] as V3]);
}

/**
 * Chapa pelo perfil lateral (x, y), de `z0` a `z1`: o sólido convexo que o perfil desenha nas duas faces. Com `inset`,
 * a face de `z1` encolhe para dentro (a chapa fecha em cunha, como uma lateral inclinada vista de frente).
 */
export function prism(b: PartBuilder, profile: [number, number][], z0: number, z1: number, color: string, inset = 0): void {
  const pts: V3[] = [];
  let cx = 0;
  let cy = 0;
  for (const [x, y] of profile) {
    cx += x / profile.length;
    cy += y / profile.length;
  }
  for (const [x, y] of profile) {
    pts.push([x, y, z0]);
    pts.push([x + (cx - x) * inset, y + (cy - y) * inset, z1]);
  }
  convex(b, pts, color);
}

/**
 * Caixa com as quinas de cima chanfradas (`c`): a aresta pega a luz e a peça lê como chapa dobrada, não como bloco.
 * `rotY` gira em torno do centro.
 */
export function crate(b: PartBuilder, w: number, h: number, d: number, c: number, color: string, pos: V3, rotY = 0): void {
  const [cx, cy, cz] = pos;
  const co = Math.cos(rotY);
  const si = Math.sin(rotY);
  const pts: V3[] = [];
  const put = (x: number, y: number, z: number) => pts.push([cx + x * co + z * si, cy + y, cz - x * si + z * co]);
  const hw = w / 2;
  const hd = d / 2;
  const hh = h / 2;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      put(sx * hw, -hh, sz * hd);
      put(sx * hw, hh - c, sz * hd);
      put(sx * (hw - c), hh, sz * (hd - c));
    }
  convex(b, pts, color);
}

/**
 * Sólido de revolução ao longo de x: `profile` = [x, raio] de trás para a frente. Seguir para trás num raio menor
 * desenha a parede de dentro (a alma do cano vista pela boca).
 */
export function lathe(b: PartBuilder, profile: [number, number][], color: string, pos: V3, n: number): void {
  const g = new THREE.LatheGeometry(
    profile.map(([x, r]) => new THREE.Vector2(r, x)),
    seg(n),
  );
  g.rotateZ(-Math.PI / 2);
  b.add(g, color, { pos });
}

/** Alma do cano aberta na ponta (`x`): a parede de dentro escura e o fundo, recuados `depth` (de frente se vê o furo). */
export function bore(b: PartBuilder, x: number, r: number, depth: number, n: number): void {
  lathe(
    b,
    [
      [x, r],
      [x - depth, r],
      [x - depth, 0],
    ],
    VOID,
    [0, 0, 0],
    n,
  );
}

/**
 * Sapata da esteira: chapa com a face de fora mais estreita (as garras), centrada em (x, y) com a normal de fora no
 * ângulo `phi` (−π/2 = para baixo, no ramo de baixo). Vista de lado, a fila de sapatas desenha os dentes da esteira.
 */
export function shoe(b: PartBuilder, x: number, y: number, z: number, phi: number, width: number, inner = 0.078, outer = 0.05, h = 0.045): void {
  const nx = Math.cos(phi);
  const ny = Math.sin(phi);
  const tx = -ny;
  const ty = nx;
  const pts: V3[] = [];
  for (const sz of [-1, 1])
    for (const [off, len] of [
      [-h / 2, inner],
      [h / 2, outer],
    ] as const)
      for (const st of [-1, 1]) pts.push([x + nx * off + tx * st * (len / 2), y + ny * off + ty * st * (len / 2), z + (sz * width) / 2]);
  convex(b, pts, TRACK);
}

// ------------------------------------------------------------------ acabamento

/** Estampa do veículo: as cores que a levam e a escala (`aCamo`); de 2 em diante é a pintura à mão de 1917 (`withCamo`). */
export interface VehicleCamo {
  camo: Set<string>;
  scale: number;
}
const MODERN: VehicleCamo = { camo: CAMO, scale: CAMO_SCALE };

const ARMOR_SURF = SURFACE.armor;
const tone = new THREE.Vector3();

/**
 * Acabamento das chapas: normal por face, superfície e camuflagem por cor (`finishSoldierPart`), e um tom por chapa: cada
 * plano (normal e distância) tem a sua leve variação (±3%) e as faces de cima ficam um pouco mais claras (tinta
 * queimada de sol). O tom é o mesmo em todos os triângulos de um plano, então a chapa não ganha emenda na diagonal.
 */
export function finishArmor(g: THREE.BufferGeometry, paintwork: VehicleCamo = MODERN): THREE.BufferGeometry {
  finishSoldierPart(g, { facet: true, camo: paintwork.camo, camoScale: paintwork.scale });
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const col = g.getAttribute('color');
  const surf = g.getAttribute('aSurf');
  if (!pos || !nor || !col || !surf) return g;
  for (let i = 0; i + 2 < pos.count; i += 3) {
    if (Math.abs(surf.getX(i) - ARMOR_SURF[0]) > 1e-4 || Math.abs(surf.getY(i) - ARMOR_SURF[1]) > 1e-4) continue;
    const nx = nor.getX(i);
    const ny = nor.getY(i);
    const nz = nor.getZ(i);
    const d = nx * pos.getX(i) + ny * pos.getY(i) + nz * pos.getZ(i);
    tone.set(Math.round(nx * 20), Math.round(ny * 20), Math.round(nz * 20));
    const h = Math.abs(Math.sin(tone.x * 12.9898 + tone.y * 78.233 + tone.z * 37.719 + Math.round(d * 40) * 4.581) * 43758.5453) % 1;
    const k = (1 + (h - 0.5) * 0.06) * (1 + 0.035 * Math.max(0, ny) ** 2);
    for (let j = i; j < i + 3; j++) col.setXYZ(j, col.getX(j) * k, col.getY(j) * k, col.getZ(j) * k);
  }
  col.needsUpdate = true;
  return g;
}

const NO_CAMO = new Set<string>();

/**
 * Peças da rodagem (rodas e elos): facetadas e com superfície, sem a estampa (o `aCamo` vai zerado: é ele que leva a peça
 * ao material do padrão novo, `eraUnitCamoMaterial(era, 'gear')`, com a borracha e o aço pela superfície).
 */
export function finishGear(g: THREE.BufferGeometry): THREE.BufferGeometry {
  return finishSoldierPart(g, { facet: true, camo: NO_CAMO });
}

export function finishLayers(l: ModelLayers, paintwork?: VehicleCamo): ModelLayers {
  finishArmor(l.body, paintwork);
  return l;
}

// ------------------------------------------------------------------ esteira

/** Passo das sapatas (o mesmo que a animação usa para correr a esteira). */
export const PILOT_PITCH = 0.09;
/** Espessura da sapata (o ramo de baixo pisa em `bottomY − SHOE_H / 2`). */
const SHOE_H = 0.045;

/**
 * Medidas da esteira de um lado (as do outro são espelhadas): comprimento, centro (|z|), altura do ramo de cima,
 * largura; rodas de apoio (raio, largura, x dos eixos); motriz (atrás) e tensora (na frente), em x e y; e o ramo de
 * baixo (animado), de −`bottomX` a +`bottomX`, na altura `bottomY`. A volta na motriz e na tensora tem o raio
 * `height − y` da roda (a esteira passa por cima dela no ramo de cima).
 */
export interface TrackSpec {
  length: number;
  z: number;
  height: number;
  width: number;
  wheelR: number;
  wheelW: number;
  wheelY: number;
  wheelXs: number[];
  sprocket: [number, number];
  idler: [number, number];
  wrapR: number;
  bottomX: number;
  bottomY: number;
  /** Roletes de retorno (x) sob o ramo de cima, quando as rodas não chegam até ele. */
  rollers: number[];
}

/**
 * Esteira pelas medidas principais: as rodas assentam nas sapatas do ramo de baixo, a motriz e a tensora ficam nas
 * pontas (a `inset` do fim) e a volta delas encosta no ramo de cima.
 */
export function trackSpec(o: {
  length: number;
  z: number;
  height?: number;
  width?: number;
  wheelR: number;
  wheelW?: number;
  wheelXs: number[];
  hubY?: number;
  inset?: number;
  rollers?: number[];
}): TrackSpec {
  const height = o.height ?? 0.465;
  const hubY = o.hubY ?? 0.3;
  const inset = o.inset ?? 0.03;
  const bottomY = 0.04;
  const L = o.length / 2;
  return {
    length: o.length,
    z: o.z,
    height,
    width: o.width ?? 0.3,
    wheelR: o.wheelR,
    wheelW: o.wheelW ?? 0.2,
    wheelY: bottomY + SHOE_H / 2 + o.wheelR,
    wheelXs: o.wheelXs,
    sprocket: [-(L - inset), hubY],
    idler: [L - inset, hubY],
    wrapR: height - hubY,
    bottomX: L - 0.17,
    bottomY,
    rollers: o.rollers ?? [],
  };
}

/** A volta da esteira em sapatas inclinadas (estática, no casco): rampa do ramo de baixo e meia-volta na tensora e na motriz. */
export function wrapTrack(b: PartBuilder, t: TrackSpec, z: number): void {
  for (const dir of [1, -1]) {
    const [cx, cy] = dir > 0 ? t.idler : t.sprocket;
    // ponto onde a rampa encontra a roda: o ângulo de −60° (frente) ou −120° (atrás)
    const a0 = dir > 0 ? -Math.PI / 3 : (-2 * Math.PI) / 3;
    const ex = cx + Math.cos(a0) * t.wrapR;
    const ey = cy + Math.sin(a0) * t.wrapR;
    const sx = dir * t.bottomX;
    const run = Math.hypot(ex - sx, ey - t.bottomY);
    const steps = Math.max(1, Math.round(run / PILOT_PITCH));
    const ramp = Math.atan2(ey - t.bottomY, ex - sx);
    for (let k = 0; k < steps; k++) {
      const s = (k + 0.5) / steps;
      // normal de fora da rampa: perpendicular, para baixo e para fora
      shoe(b, sx + (ex - sx) * s, t.bottomY + (ey - t.bottomY) * s, z, ramp - (dir * Math.PI) / 2, t.width + 0.02);
    }
    // meia-volta: da rampa até o alto (π/2), pela frente (frente) ou por trás (motriz)
    const a1 = Math.PI / 2;
    const span = dir > 0 ? a1 - a0 : a0 + 2 * Math.PI - a1;
    const n = Math.max(2, Math.round((span * t.wrapR) / PILOT_PITCH));
    for (let k = 0; k <= n; k++) {
      const a = dir > 0 ? a0 + (span * k) / n : a0 - (span * k) / n;
      shoe(b, cx + Math.cos(a) * t.wrapR, cy + Math.sin(a) * t.wrapR, z, a, t.width + 0.02);
    }
  }
  // roletes de retorno sob o ramo de cima (presos ao casco)
  const side = Math.sign(z) || 1;
  for (const x of t.rollers) {
    cyl(b, 0.05, 0.05, t.width * 0.7, STEEL, [x, t.height - 0.075, z], ALONG_Z, 8);
    cyl(b, 0.025, 0.03, 0.06, ARMOR_DK, [x, t.height - 0.075, z - side * (t.width * 0.35 + 0.03)], ALONG_Z, 6);
  }
}

/** Roda de apoio com aro de borracha, disco no tom da chapa, cubo e dois rebaixos (mostram o giro). `side` = lado de fora (±z). */
export function trackRoadWheel(t: TrackSpec, side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const r = t.wheelR;
  const w = t.wheelW;
  cyl(b, r, r, w, RUBBER, [0, 0, 0], ALONG_Z, 10);
  const f = side * (w / 2);
  cyl(b, r * 0.78, r * 0.84, 0.016, ARMOR_DK, [0, 0, f + side * 0.008], ALONG_Z, 10);
  cyl(b, r * 0.3, r * 0.34, 0.03, STEEL, [0, 0, f + side * 0.02], ALONG_Z, 6);
  for (const a of [0, Math.PI]) box(b, r * 0.24, r * 0.16, 0.008, VOID, [Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, f + side * 0.017], [0, 0, a]);
  if (fine()) for (let k = 0; k < 6; k++) box(b, 0.014, 0.014, 0.01, STEEL, [Math.cos((k * Math.PI) / 3) * r * 0.22, Math.sin((k * Math.PI) / 3) * r * 0.22, f + side * 0.037]);
  return finishGear(b.build());
}

/** Motriz dentada (atrás): disco, a coroa de dentes e o cubo para fora. */
export function trackSprocket(t: TrackSpec, side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const r = t.wrapR - 0.025;
  cyl(b, r, r, 0.16, STEEL, [0, 0, 0], ALONG_Z, 10);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    box(b, 0.045, 0.04, 0.14, STEEL, [Math.cos(a) * (r + 0.01), Math.sin(a) * (r + 0.01), 0], [0, 0, a]);
  }
  cyl(b, r * 0.43, r * 0.5, 0.05, ARMOR_DK, [0, 0, side * 0.1], ALONG_Z, 6);
  return finishGear(b.build());
}

/** Tensora (frente): roda dupla lisa com cubo. */
export function trackIdler(t: TrackSpec, side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const r = t.wrapR - 0.035;
  cyl(b, r, r, t.wheelW, STEEL, [0, 0, 0], ALONG_Z, 10);
  cyl(b, r - 0.01, r - 0.01, 0.03, VOID, [0, 0, 0], ALONG_Z, 10);
  cyl(b, r * 0.38, r * 0.46, 0.04, ARMOR_DK, [0, 0, side * (t.wheelW / 2 + 0.015)], ALONG_Z, 6);
  box(b, 0.035, 0.035, 0.012, VOID, [r * 0.54, 0, side * (t.wheelW / 2 + 0.002)]);
  return finishGear(b.build());
}

/**
 * Elos animados de um lado: o ramo de baixo em sapatas com garras (as que pisam no chão e aparecem por baixo das rodas)
 * e o de cima em chapas finas (fica escondido sob o para-lama; só as pontas aparecem).
 */
export function trackLinks(t: TrackSpec, z: number): { top: THREE.BufferGeometry; bottom: THREE.BufferGeometry } {
  const top = new PartBuilder();
  const bottom = new PartBuilder();
  for (let x = -t.length / 2 + 0.06; x <= t.length / 2 - 0.06 - PILOT_PITCH; x += PILOT_PITCH) {
    const p = new THREE.PlaneGeometry(0.075, t.width);
    p.rotateX(-Math.PI / 2);
    top.add(p, TRACK, { pos: [x, t.height, z] });
  }
  for (let x = -t.bottomX + PILOT_PITCH / 2; x <= t.bottomX - PILOT_PITCH / 2 + 1e-6; x += PILOT_PITCH) shoe(bottom, x, t.bottomY, z, -Math.PI / 2, t.width + 0.02);
  return { top: finishGear(top.build()), bottom: finishGear(bottom.build()) };
}

/** Rodas de apoio (os dois lados), motriz e tensora nas medidas da esteira. */
export function trackGear(t: TrackSpec): { road: V3[]; sprockets: V3[]; idlers: V3[] } {
  const road: V3[] = [];
  for (const s of [-1, 1]) for (const x of t.wheelXs) road.push([x, t.wheelY, s * t.z]);
  return {
    road,
    sprockets: [-1, 1].map((s): V3 => [t.sprocket[0], t.sprocket[1], s * t.z]),
    idlers: [-1, 1].map((s): V3 => [t.idler[0], t.idler[1], s * t.z]),
  };
}

// ------------------------------------------------------------------ pneus

/**
 * Pneu de veículo sobre rodas, com o pivô no eixo: banda em garras alternadas (desenham a direção da rodagem e mostram o
 * giro), aro no tom da chapa com o rebaixo, cubo com o tampão e as porcas (no Alto e no Ultra). `side` = lado de fora.
 */
export function tire(r: number, w: number, side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  const core = r * 0.96;
  cyl(b, core, core, w, RUBBER, [0, 0, 0], ALONG_Z, 14);
  // garras baixas, alternadas de um lado e do outro da banda (de lado o pneu segue redondo; de cima, a banda em espinha)
  const n = 12;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const off = (k % 2 ? 1 : -1) * w * 0.24;
    // x = espessura (vira o raio no giro), y = ao longo da banda, z = de través; inclinada em torno do raio (espinha)
    const lug = new THREE.BoxGeometry(r * 0.07, r * 0.17, w * 0.5);
    lug.rotateX(k % 2 ? 0.45 : -0.45);
    lug.rotateZ(a);
    lug.translate(Math.cos(a) * (core + r * 0.015), Math.sin(a) * (core + r * 0.015), off);
    b.add(lug, RUBBER);
  }
  const f = side * (w / 2);
  // aro: disco rebaixado no tom da chapa, a borda de aço e o cubo com o tampão
  cyl(b, r * 0.6, r * 0.62, 0.02, ARMOR_DK, [0, 0, f + side * 0.004], ALONG_Z, 12);
  cyl(b, r * 0.26, r * 0.3, 0.05, STEEL, [0, 0, f + side * 0.02], ALONG_Z, 6);
  for (const a of [0.4, 0.4 + Math.PI]) box(b, r * 0.18, r * 0.1, 0.008, VOID, [Math.cos(a) * r * 0.44, Math.sin(a) * r * 0.44, f + side * 0.015], [0, 0, a]);
  if (fine()) for (let k = 0; k < 8; k++) box(b, 0.016, 0.016, 0.012, STEEL, [Math.cos((k * Math.PI) / 4) * r * 0.38, Math.sin((k * Math.PI) / 4) * r * 0.38, f + side * 0.018]);
  return finishGear(b.build());
}

// ------------------------------------------------------------------ peças de uso

/**
 * Tripulante na escotilha, sem rosto (decisão de arte dos soldados: balaclava escura, capacete e fone), no referencial
 * da peça em que está; `facing` gira em torno do eixo vertical.
 */
export function hatchCrew(b: PartBuilder, x: number, y: number, z: number, facing = 0): void {
  const co = Math.cos(facing);
  const si = Math.sin(facing);
  const at = (dx: number, dy: number, dz: number): V3 => [x + dx * co + dz * si, y + dy, z - dx * si + dz * co];
  crate(b, 0.15, 0.16, 0.22, 0.03, CREW, at(0, 0.07, 0), facing);
  // braços apoiados na borda da escotilha
  box(b, 0.16, 0.045, 0.05, CREW, at(0.07, 0.03, 0.1), [0, facing, -0.2]);
  box(b, 0.14, 0.045, 0.05, CREW, at(0.08, 0.03, -0.1), [0, facing, -0.15]);
  cyl(b, 0.032, 0.036, 0.04, CREW_MASK, at(0.005, 0.17, 0), undefined, 6);
  b.add(new THREE.SphereGeometry(0.058, seg(7), 5), CREW_MASK, { pos: at(0.01, 0.215, 0), scale: [1, 1.08, 0.94] });
  b.add(new THREE.SphereGeometry(0.072, seg(8), 4, 0, Math.PI * 2, 0, Math.PI / 2), CREW_HELMET, { pos: at(0, 0.228, 0), scale: [1.06, 0.78, 1] });
  for (const s of [-1, 1]) box(b, 0.03, 0.05, 0.02, GUN, at(0.0, 0.215, s * 0.06), [0, facing, 0]);
}

/** Galão de 20 l (pintado, com a alça e a nervura em X no Alto). */
export function jerrycan(b: PartBuilder, pos: V3, rotY = 0): void {
  crate(b, 0.075, 0.15, 0.11, 0.012, JERRY, pos, rotY);
  box(b, 0.04, 0.02, 0.012, JERRY, [pos[0], pos[1] + 0.085, pos[2]], [0, rotY, 0]);
}

/** Lançadores de fumígenos em leque (três tubos) presos numa base; `s` = lado (±z), `yaw` = abertura do leque. */
export function smokeBank(b: PartBuilder, x: number, y: number, z: number, s: number, n = 3, yaw = 0.5): void {
  box(b, 0.08, 0.04, 0.04 + n * 0.035, ARMOR_DK, [x, y, z], [0, s * yaw, 0]);
  for (let k = 0; k < n; k++) cyl(b, 0.024, 0.024, 0.12, GUN, [x + 0.04 - k * 0.04, y + 0.05, z + s * (k - (n - 1) / 2) * 0.035], [s * 0.55, s * yaw, -0.75], 6);
}

/** Antena: base e a vareta, inclinada `lean` para trás. */
export function antenna(b: PartBuilder, x: number, y: number, z: number, h: number, lean = 0.06): void {
  box(b, 0.04, 0.04, 0.04, STEEL, [x, y, z]);
  cyl(b, 0.007, 0.007, h, GUN, [x - Math.sin(lean) * h * 0.5, y + h / 2, z], [0, 0, lean], 4);
}

/** Farol com a grade de proteção, voltado para +x (`glass` = camada de vidro). */
export function headlight(b: PartBuilder, glass: PartBuilder, x: number, y: number, z: number): void {
  box(b, 0.07, 0.065, 0.09, ARMOR_DK, [x, y, z]);
  glass.box(0.012, 0.045, 0.06, '#ffffff', [x + 0.04, y, z]);
  box(b, 0.012, 0.012, 0.1, STEEL, [x + 0.062, y + 0.04, z]);
  if (fine()) box(b, 0.012, 0.06, 0.012, STEEL, [x + 0.062, y + 0.008, z]);
}

// ------------------------------------------------------------------ montagem

/** Rodagem de um veículo no padrão novo: a esteira (com as rodas dela) ou os pneus. */
export interface PilotGear {
  track?: TrackSpec;
  /** Rodagem com peças próprias (FT-17: a esteira que circula inteira e as rodas de tamanhos diferentes). */
  motion?: Pick<UnitMotion, 'treads' | 'wheels'>;
  tires?: { at: V3[]; r: number; w: number }[];
}

/**
 * Posto do condutor de um veículo aberto (26/12, `render/driverRig.ts`): onde o quadril assenta (ou fica, de pé), a escala
 * do boneco e o que ele tem nas mãos. `wheel`: volante de centro `at`, raio `r` e aro inclinado `tilt` (0 = deitado,
 * π/2 = em pé, de frente para quem dirige); `draw` = o volante é do rig (gira), senão já está no casco. `levers`: duas
 * alavancas de direção com o pé em `at` (±z) e o comprimento `r`.
 */
export interface DriverSeat {
  hip: V3;
  scale: number;
  stand?: boolean;
  /** Inclinação do tronco para a frente, em repouso (rad). */
  lean: number;
  control: { kind: 'wheel' | 'levers'; at: V3; r: number; tilt: number };
  /** Alavanca de marcha do lado direito (só com volante): o pé e o comprimento. */
  gear?: { at: V3; r: number };
}

/** Um veículo no padrão novo: as peças do `UnitModel` (ver `unitModels.ts`) e a rodagem, que vai para o rig. */
export interface PilotVehicle {
  hull: ModelLayers;
  turret: ModelLayers | null;
  turretPivot: V3;
  muzzle: V3;
  guns?: { layers: ModelLayers; pivot: V3; elev: number; muzzle: V3; recoil: number; /** Elevação ao mirar no chão; sem ela, o cano fica em `elev`. */ level?: number }[];
  pod?: { layers: ModelLayers; hinge: V3; tubes: V3[]; stowed: number; raised: number; /** Tinta das ogivas à vista nas bocas (sem ela, a clara dos foguetes de hoje). */ nose?: string };
  turretSlew?: number;
  shot?: 'apfsds' | 'howitzer' | 'flak' | 'twin' | 'autocannon' | 'light_gun' | 'aa_shell' | 'quad';
  glow?: { at: V3; normal: V3; r: number; color: string }[];
  launchers?: V3[];
  /** Saída do escapamento no casco (motores de 1914): sopro de fumaça, forte na arrancada. */
  exhaust?: V3;
  driver?: DriverSeat;
  gear: PilotGear;
}
