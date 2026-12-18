import * as THREE from 'three';
import type { PartBuilder } from './kit.ts';

/**
 * Kit da arquitetura evolutiva (18/12, `docs/ARQUITETURA_EVOLUTIVA.md`): paletas, aberturas, telhados, muros, quintal
 * e carros, com as mesmas primitivas e cores chapadas do resto do jogo. Os modelos por estágio ficam em
 * `archBuildings.ts`. Coordenadas do edifício: centro na origem, chão em y = 0, frente para +z.
 */

type V3 = [number, number, number];
type Face = '+x' | '-x' | '+z' | '-z';

/** Paleta escolhida pelo estilo (`ArchStyle.p`): areia, terra, claros e grafite. */
export interface ArchPalette {
  wall: string;
  wall2: string;
  trim: string;
  roof: string;
  roof2: string;
  plinth: string;
  door: string;
  wood: string;
}

export const ARCH_PALETTES: readonly ArchPalette[] = [
  { wall: '#dccaa6', wall2: '#c7aa7e', trim: '#f2eadb', roof: '#a6573a', roof2: '#77695a', plinth: '#8f8270', door: '#6b4a32', wood: '#9a6c45' },
  { wall: '#cf9470', wall2: '#a96c50', trim: '#ece2cf', roof: '#6c4a37', roof2: '#5a5f64', plinth: '#7b6454', door: '#4f3a2b', wood: '#86573a' },
  { wall: '#eeece6', wall2: '#cdd5d9', trim: '#ffffff', roof: '#4d697a', roof2: '#8a9198', plinth: '#9ca1a4', door: '#3d5a6c', wood: '#a77d55' },
  { wall: '#5f6469', wall2: '#8d9296', trim: '#dcdfe0', roof: '#2f3438', roof2: '#3f4549', plinth: '#474b4f', door: '#b4803f', wood: '#a26f43' },
];

export const K = {
  lawn: '#6f8f45',
  lawnDark: '#5d7c3a',
  dirt: '#8f7a5a',
  path: '#b8ad99',
  paving: '#a9a59c',
  asphalt: '#55585c',
  hedge: '#4c7436',
  leaf: '#4f7f3e',
  leaf2: '#6a9447',
  trunk: '#6b5038',
  water: '#3ea3c4',
  steel: '#9aa1a8',
  dark: '#33373b',
  glassFrame: '#3a4046',
  solar: '#1d2e4a',
  straw: '#c9b066',
  rust: '#8a5a3c',
  white: '#ffffff',
  concrete: '#b3aea3',
  concreteDark: '#8a857b',
} as const;

const tmp = new THREE.Color();
const tmp2 = new THREE.Color();
/** Mistura duas cores (t = 0: a, 1: b), para gastar e envelhecer a paleta nos estágios baixos. */
export function mix(a: string, b: string, t: number): string {
  return '#' + tmp.set(a).lerp(tmp2.set(b), t).getHexString();
}

const rotOf = (f: Face) => (f === '+z' ? 0 : f === '-z' ? Math.PI : f === '+x' ? Math.PI / 2 : -Math.PI / 2);
/** Ponto deslocado para fora da face (normal da face). */
const out = (f: Face, d: number): V3 => (f === '+z' ? [0, 0, d] : f === '-z' ? [0, 0, -d] : f === '+x' ? [d, 0, 0] : [-d, 0, 0]);
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Janela com moldura e peitoril; `at` é o centro na superfície da parede. */
export function win(b: PartBuilder, g: PartBuilder, at: V3, w: number, h: number, face: Face, frame: string, opts: { sill?: boolean; shutters?: string; mullion?: boolean } = {}): void {
  const r: V3 = [0, rotOf(face), 0];
  b.add(new THREE.BoxGeometry(w + 0.05, h + 0.05, 0.03), frame, { pos: add(at, out(face, 0.005)), rot: r });
  g.add(new THREE.BoxGeometry(w, h, 0.02), '#ffffff', { pos: add(at, out(face, 0.02)), rot: r });
  if (opts.mullion) b.add(new THREE.BoxGeometry(0.018, h, 0.02), frame, { pos: add(at, out(face, 0.03)), rot: r });
  if (opts.sill !== false) b.add(new THREE.BoxGeometry(w + 0.09, 0.025, 0.06), frame, { pos: add([at[0], at[1] - h / 2 - 0.02, at[2]], out(face, 0.03)), rot: r });
  if (opts.shutters) {
    const side = face === '+z' || face === '-z' ? ([1, 0, 0] as V3) : ([0, 0, 1] as V3);
    for (const s of [-1, 1]) {
      const p: V3 = [at[0] + side[0] * s * (w / 2 + 0.06), at[1], at[2] + side[2] * s * (w / 2 + 0.06)];
      b.add(new THREE.BoxGeometry(0.1, h + 0.02, 0.02), opts.shutters, { pos: add(p, out(face, 0.02)), rot: r });
    }
  }
}

/** Faixa de vidro (pano de vidro) com montantes, para os estágios modernos. */
export function glassBand(b: PartBuilder, g: PartBuilder, at: V3, w: number, h: number, face: Face, frame: string, mullions: number): void {
  const r: V3 = [0, rotOf(face), 0];
  g.add(new THREE.BoxGeometry(w, h, 0.02), '#ffffff', { pos: add(at, out(face, 0.012)), rot: r });
  const side = face === '+z' || face === '-z' ? ([1, 0, 0] as V3) : ([0, 0, 1] as V3);
  for (let i = 0; i <= mullions; i++) {
    const t = -w / 2 + (i * w) / mullions;
    b.add(new THREE.BoxGeometry(0.022, h + 0.02, 0.03), frame, { pos: add([at[0] + side[0] * t, at[1], at[2] + side[2] * t], out(face, 0.02)), rot: r });
  }
  b.add(new THREE.BoxGeometry(w + 0.03, 0.025, 0.04), frame, { pos: add([at[0], at[1] - h / 2, at[2]], out(face, 0.02)), rot: r });
  b.add(new THREE.BoxGeometry(w + 0.03, 0.025, 0.04), frame, { pos: add([at[0], at[1] + h / 2, at[2]], out(face, 0.02)), rot: r });
}

/** Porta (com verga); `at` é o pé da porta, no meio, na superfície da parede. */
export function door(b: PartBuilder, at: V3, w: number, h: number, face: Face, color: string, frame: string): void {
  const r: V3 = [0, rotOf(face), 0];
  b.add(new THREE.BoxGeometry(w + 0.05, h + 0.03, 0.025), frame, { pos: add([at[0], at[1] + (h + 0.03) / 2, at[2]], out(face, 0.004)), rot: r });
  b.add(new THREE.BoxGeometry(w, h, 0.03), color, { pos: add([at[0], at[1] + h / 2, at[2]], out(face, 0.014)), rot: r });
}

/** Telhado de quatro águas (cumeeira ao longo do lado maior). */
export function hipRoof(b: PartBuilder, w: number, d: number, h: number, color: string, at: V3): void {
  const [x, y, z] = at;
  const pts: V3[] = [
    [x - w / 2, y, z - d / 2],
    [x + w / 2, y, z - d / 2],
    [x - w / 2, y, z + d / 2],
    [x + w / 2, y, z + d / 2],
  ];
  if (w >= d) {
    const r = (w - d) / 2;
    pts.push([x - r - 0.001, y + h, z], [x + r + 0.001, y + h, z]);
  } else {
    const r = (d - w) / 2;
    pts.push([x, y + h, z - r - 0.001], [x, y + h, z + r + 0.001]);
  }
  b.convex(pts, color);
}

/** Telhado de uma água (cai para +z quando `toFront`). */
export function shedRoof(b: PartBuilder, w: number, d: number, h: number, color: string, at: V3, toFront = true): void {
  const [x, y, z] = at;
  const hi = toFront ? -1 : 1;
  const t = 0.05;
  const pts: V3[] = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const top = y + (sz === hi ? h : 0);
      pts.push([x + (sx * w) / 2, top, z + (sz * d) / 2], [x + (sx * w) / 2, top + t, z + (sz * d) / 2]);
    }
  b.convex(pts, color);
}

/** Laje plana com platibanda; telhado verde (grama e arbustos) quando `green`. */
export function flatRoof(b: PartBuilder, w: number, d: number, at: V3, edge: string, green = false): void {
  const [x, y, z] = at;
  b.box(w + 0.04, 0.05, d + 0.04, edge, [x, y + 0.025, z]);
  const t = 0.04;
  b.box(w + 0.04, 0.07, t, edge, [x, y + 0.085, z - d / 2]);
  b.box(w + 0.04, 0.07, t, edge, [x, y + 0.085, z + d / 2]);
  b.box(t, 0.07, d, edge, [x - w / 2, y + 0.085, z]);
  b.box(t, 0.07, d, edge, [x + w / 2, y + 0.085, z]);
  if (green) {
    b.box(w - 0.04, 0.03, d - 0.04, K.lawn, [x, y + 0.065, z]);
    const n = Math.max(2, Math.round(w / 0.35));
    for (let i = 0; i < n; i++) b.sphere(0.06, i % 2 ? K.leaf2 : K.hedge, [x - w / 2 + 0.12 + (i * (w - 0.24)) / Math.max(1, n - 1), y + 0.1, z + (i % 2 ? 0.12 : -0.1) * Math.min(1, d)], [1, 0.7, 1], 5);
  }
}

/** Telhado pelo estilo `r` e pelo estágio: tradicional (duas ou quatro águas) até o 3; nos modernos, laje, uma água ou verde. */
export function roof(b: PartBuilder, r: number, stage: number, w: number, d: number, at: V3, color: string, edge: string, pitch = 0.42): number {
  const modern = stage >= 4;
  if (!modern && r === 0) {
    b.gable(w + 0.12, d + 0.14, pitch, color, at);
    return pitch;
  }
  if (!modern && r === 1) {
    hipRoof(b, w + 0.14, d + 0.14, pitch * 0.85, color, at);
    return pitch * 0.85;
  }
  if (modern && r === 1) {
    shedRoof(b, w + 0.12, d + 0.12, 0.16, color, at, false);
    return 0.2;
  }
  flatRoof(b, w, d, at, edge, r === 2 && stage >= 3);
  return 0.12;
}

export function tree(b: PartBuilder, x: number, z: number, s = 1, leaf: string = K.leaf, y = 0): void {
  b.cyl(0.035 * s, 0.05 * s, 0.32 * s, K.trunk, [x, y + 0.16 * s, z], undefined, 6);
  b.sphere(0.2 * s, leaf, [x, y + 0.42 * s, z], [1, 0.95, 1], 7);
  b.sphere(0.13 * s, mix(leaf, '#ffffff', 0.08), [x + 0.08 * s, y + 0.55 * s, z - 0.04 * s], [1, 0.9, 1], 6);
}

/** Árvore esguia (cipreste de jardim), para os estágios altos. */
export function slimTree(b: PartBuilder, x: number, z: number, s = 1, y = 0): void {
  b.cyl(0.02 * s, 0.03 * s, 0.12 * s, K.trunk, [x, y + 0.06 * s, z], undefined, 5);
  b.cyl(0.02 * s, 0.11 * s, 0.6 * s, K.hedge, [x, y + 0.4 * s, z], undefined, 7);
}

export function bush(b: PartBuilder, x: number, z: number, r = 0.09, color: string = K.hedge, y = 0): void {
  b.sphere(r, color, [x, y + r * 0.6, z], [1, 0.75, 1], 6);
}

/** Cerca viva ao longo de x ou z. */
export function hedge(b: PartBuilder, from: [number, number], to: [number, number], h = 0.16, t = 0.1, y = 0): void {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  b.box(len, h, t, K.hedge, [(from[0] + to[0]) / 2, y + h / 2, (from[1] + to[1]) / 2], [0, -Math.atan2(dz, dx), 0]);
}

/** Cerca: de estaca de madeira (`picket`), de tábuas rústicas (`rail`), metálica (`metal`) ou muro baixo (`wall`). */
export function fence(b: PartBuilder, kind: 'picket' | 'rail' | 'metal' | 'wall', from: [number, number], to: [number, number], color: string, y = 0): void {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  const rot: V3 = [0, -Math.atan2(dz, dx), 0];
  const mid: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  if (kind === 'wall') {
    b.box(len, 0.2, 0.06, color, [mid[0], y + 0.1, mid[1]], rot);
    b.box(len + 0.02, 0.025, 0.08, mix(color, '#ffffff', 0.25), [mid[0], y + 0.21, mid[1]], rot);
    return;
  }
  const n = Math.max(2, Math.round(len / (kind === 'picket' ? 0.12 : kind === 'metal' ? 0.09 : 0.3)));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const h = kind === 'rail' ? 0.24 : kind === 'metal' ? 0.22 : 0.18;
    const w = kind === 'metal' ? 0.012 : 0.03;
    b.box(w, h, w, color, [from[0] + dx * t, y + h / 2, from[1] + dz * t]);
  }
  const rails = kind === 'rail' ? [0.1, 0.2] : kind === 'metal' ? [0.21] : [0.06, 0.14];
  for (const ry of rails) b.box(len, 0.02, 0.015, color, [mid[0], y + ry, mid[1]], rot);
}

/** Carro de passeio; `rot` gira em y. */
export function car(b: PartBuilder, g: PartBuilder, x: number, z: number, color: string, rot = 0, y = 0): void {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const p = (dx: number, dy: number, dz: number): V3 => [x + dx * c + dz * s, y + dy, z - dx * s + dz * c];
  b.box(0.42, 0.1, 0.2, color, p(0, 0.09, 0), [0, rot, 0]);
  b.box(0.24, 0.08, 0.18, color, p(-0.02, 0.18, 0), [0, rot, 0]);
  g.box(0.22, 0.06, 0.185, '#ffffff', p(-0.02, 0.185, 0), [0, rot, 0]);
  for (const wx of [-0.13, 0.13]) for (const wz of [-0.1, 0.1]) b.cyl(0.04, 0.04, 0.03, K.dark, p(wx, 0.045, wz), [Math.PI / 2, rot, 0], 8);
}

/** Mesa de painéis solares inclinada, no chão ou no telhado (y = base). */
export function solar(b: PartBuilder, x: number, y: number, z: number, w: number, d: number, tilt = 0.32): void {
  b.box(w, 0.025, d, K.solar, [x, y + 0.06 + (Math.sin(tilt) * d) / 2, z], [-tilt, 0, 0]);
  for (let i = 1; i < Math.round(w / 0.18); i++) b.box(0.008, 0.03, d, '#9aa5b5', [x - w / 2 + i * 0.18, y + 0.062 + (Math.sin(tilt) * d) / 2, z], [-tilt, 0, 0]);
  for (const sx of [-1, 1]) b.box(0.02, 0.06 + Math.sin(tilt) * d * 0.9, 0.02, K.steel, [x + (sx * w) / 2.3, y + 0.04, z - d / 2.5]);
}

export function acUnit(b: PartBuilder, x: number, y: number, z: number): void {
  b.box(0.16, 0.1, 0.12, '#d7dadb', [x, y + 0.05, z]);
  b.cyl(0.04, 0.04, 0.012, '#6b7176', [x + 0.02, y + 0.05, z + 0.062], [Math.PI / 2, 0, 0], 8);
}

export function waterTank(b: PartBuilder, x: number, y: number, z: number, r = 0.12, color: string = '#2f5d8a'): void {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.02, 0.16, 0.02, K.steel, [x + sx * r * 0.7, y + 0.08, z + sz * r * 0.7]);
  b.cyl(r, r, 0.2, color, [x, y + 0.26, z], undefined, 10);
}

export function pool(b: PartBuilder, x: number, z: number, w: number, d: number, y = 0): void {
  b.box(w + 0.08, 0.03, d + 0.08, '#e3ddd0', [x, y + 0.015, z]);
  b.box(w, 0.012, d, K.water, [x, y + 0.035, z]);
}

/** Pergolado (vigas sobre pilares de altura `h`, a partir de `y`), sobre um carro, um deque ou um terraço. */
export function pergola(b: PartBuilder, x: number, z: number, w: number, d: number, h: number, color: string, y = 0): void {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.035, h, 0.035, color, [x + (sx * (w - 0.04)) / 2, y + h / 2, z + (sz * (d - 0.04)) / 2]);
  for (const sz of [-1, 1]) b.box(w + 0.06, 0.03, 0.03, color, [x, y + h, z + (sz * (d - 0.04)) / 2]);
  const n = Math.max(3, Math.round(w / 0.09));
  for (let i = 0; i < n; i++) b.box(0.018, 0.03, d + 0.06, color, [x - w / 2 + (i + 0.5) * (w / n), y + h + 0.03, z]);
}

/** Cobertura em arco (meio cilindro aberto) ao longo de x, com o eixo na altura `y`. */
export function vault(b: PartBuilder, x: number, y: number, z: number, r: number, len: number, color: string, segments = 10): void {
  b.add(new THREE.CylinderGeometry(r, r, len, segments, 1, true, 0, Math.PI), color, { pos: [x, y, z], rot: [0, 0, Math.PI / 2] });
}

/** Varal com roupa (a roupa é da cor da nação). */
export function clothesline(b: PartBuilder, a: PartBuilder, x: number, z: number, len = 0.5): void {
  for (const s of [-1, 1]) b.box(0.02, 0.3, 0.02, K.dark, [x + (s * len) / 2, 0.15, z]);
  b.box(len, 0.006, 0.006, '#e6e6e6', [x, 0.29, z]);
  for (let i = 0; i < 3; i++) (i === 1 ? a : b).box(0.08, 0.1, 0.006, i === 1 ? '#ffffff' : ['#d8d2c4', '#7c94b2', '#c47b5b'][i]!, [x - len / 3 + (i * len) / 3, 0.235, z]);
}

/** Horta em canteiros. */
export function garden(b: PartBuilder, x: number, z: number, w: number, d: number): void {
  b.box(w, 0.04, d, '#5e4a34', [x, 0.02, z]);
  const rows = Math.max(2, Math.round(d / 0.12));
  for (let i = 0; i < rows; i++) for (let k = 0; k < Math.max(2, Math.round(w / 0.12)); k++) b.sphere(0.035, i % 2 ? K.leaf2 : K.leaf, [x - w / 2 + 0.06 + k * 0.12, 0.06, z - d / 2 + 0.06 + i * 0.12], [1, 0.7, 1], 4);
}

/** Poste de luz de jardim (a luz entra na camada de vidro, que acende à noite). */
export function gardenLamp(b: PartBuilder, g: PartBuilder, x: number, z: number, h = 0.3): void {
  b.box(0.02, h, 0.02, K.dark, [x, h / 2, z]);
  g.box(0.05, 0.05, 0.05, '#ffffff', [x, h + 0.02, z]);
}

/** Andar com faixa de janelas em todas as faces, para os prédios de apartamentos. */
export function floorWindows(b: PartBuilder, g: PartBuilder, cx: number, cz: number, w: number, d: number, y: number, h: number, frame: string, perW: number, perD: number): void {
  for (let i = 0; i < perW; i++) {
    const x = cx - w / 2 + ((i + 0.5) * w) / perW;
    win(b, g, [x, y, cz + d / 2], 0.2, h, '+z', frame, { sill: false });
    win(b, g, [x, y, cz - d / 2], 0.2, h, '-z', frame, { sill: false });
  }
  for (let i = 0; i < perD; i++) {
    const z = cz - d / 2 + ((i + 0.5) * d) / perD;
    win(b, g, [cx + w / 2, y, z], 0.2, h, '+x', frame, { sill: false });
    win(b, g, [cx - w / 2, y, z], 0.2, h, '-x', frame, { sill: false });
  }
}

/** Cores de carro (sorteio estável pelo estilo). */
export const CAR_COLORS = ['#b5452f', '#2f5d8a', '#d8d6cf', '#3a3d40', '#c9a13b', '#5d7a4a'] as const;
