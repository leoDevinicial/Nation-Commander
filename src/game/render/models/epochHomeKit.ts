import * as THREE from 'three';
import type { ArchStyle } from '../../../../shared/sim/architecture.ts';
import { K, hipRoof, mix } from './archKit.ts';
import type { layers, PartBuilder } from './kit.ts';

/** Peças comuns das moradias da Grande Guerra: parede, janela, sacada, telhado e chaminé (`europeHomes.ts`, `worldHomes.ts`). */

export interface Pal {
  wall: string;
  trim: string;
  roof: string;
  base: string;
}
export const LOG = '#7f5f3f';
export const TIMBER = '#4d382b';
export const IRON = '#2f3335';
export const STONE = '#978b76';
export const BRICK = '#7c5648';
export const dark = (c: string, k = 0.25) => mix(c, '#000000', k);
export const light = (c: string, k = 0.2) => mix(c, '#ffffff', k);

export type T = ReturnType<typeof layers>;
export type V3 = [number, number, number];
export type Face = '+z' | '-z' | '+x' | '-x';

/** Uma parede: o centro dela no chão e para onde olha. `u` corre ao longo da parede. */
export interface Wall {
  x: number;
  z: number;
  face: Face;
}
export const ANG: Record<Face, number> = {
  '+z': 0,
  '+x': Math.PI / 2,
  '-z': Math.PI,
  '-x': -Math.PI / 2,
};

/** Peça encostada na parede: `u` ao longo, `y` altura, `o` para fora, `roll` gira no plano da parede. Sem o verso, que ninguém vê. */
export function put(b: PartBuilder, w: Wall, u: number, y: number, o: number, bw: number, bh: number, bt: number, color: string, roll = 0): void {
  const a = ANG[w.face];
  const c = Math.round(Math.cos(a));
  const s = Math.round(Math.sin(a));
  if (bt <= 0.02) {
    // vidro e travessa: só a face da frente
    const f = o + bt / 2;
    b.add(new THREE.PlaneGeometry(bw, bh), color, {
      pos: [w.x + u * c + f * s, y, w.z - u * s + f * c],
      rot: [0, a, roll],
    });
    return;
  }
  const g = new THREE.BoxGeometry(bw, bh, bt).toNonIndexed();
  // a última das seis faces da caixa (−z) é o verso
  for (const k of Object.keys(g.attributes)) {
    const at = g.getAttribute(k) as THREE.BufferAttribute;
    g.setAttribute(k, new THREE.BufferAttribute((at.array as Float32Array).slice(0, 30 * at.itemSize), at.itemSize));
  }
  g.clearGroups();
  b.add(g, color, {
    pos: [w.x + u * c + o * s, y, w.z - u * s + o * c],
    rot: [0, a, roll],
  });
}
/** Meio disco em relevo (a metade de baixo fica sempre atrás da moldura): arcos e frontões curvos. */
export function disc(b: PartBuilder, w: Wall, u: number, y: number, o: number, r: number, t: number, color: string): void {
  const a = ANG[w.face];
  const c = Math.round(Math.cos(a));
  const s = Math.round(Math.sin(a));
  const at = (k: number): V3 => [w.x + u * c + k * s, y, w.z - u * s + k * c];
  b.add(new THREE.CircleGeometry(r, 7, 0, Math.PI), color, {
    pos: at(o + t / 2),
    rot: [0, a, 0],
  });
  const rim = new THREE.CylinderGeometry(r, r, t, 7, 1, true, -Math.PI / 2, Math.PI);
  rim.rotateX(Math.PI / 2);
  rim.rotateZ(Math.PI);
  b.add(rim, color, { pos: at(o), rot: [0, a, 0] });
}

export type Hood = 'none' | 'flat' | 'tri' | 'arc' | 'arch' | 'band' | 'shutter' | 'carved';

/** Janela com a moldura da região; `y` é o centro. */
export function opening(t: T, w: Wall, u: number, y: number, ww: number, h: number, hood: Hood, trim: string, extra: string, lite = false): void {
  const b = t.body;
  if (lite) {
    // fundos: só moldura e vidro, para sobrar triângulo na fachada
    put(b, w, u, y, 0.008, ww + 0.05, h + 0.05, 0.03, trim);
    put(t.glass, w, u, y, 0.022, ww, h, 0.02, '#ffffff');
    return;
  }
  if (hood === 'arch') {
    disc(b, w, u, y + h / 2, 0.008, ww / 2 + 0.025, 0.03, trim);
    disc(t.glass, w, u, y + h / 2, 0.02, ww / 2, 0.03, '#ffffff');
  }
  put(b, w, u, y, 0.008, ww + 0.05, h + 0.05, 0.03, trim);
  put(t.glass, w, u, y, 0.022, ww, h, 0.02, '#ffffff');
  // travessa da janela: escura de longe, dá a escala da época
  put(b, w, u, y + h * 0.16, 0.034, ww, 0.016, 0.01, trim);
  put(b, w, u, y - h / 2 - 0.03, 0.03, ww + 0.09, 0.028, 0.07, trim);
  const top = y + h / 2;
  if (hood === 'flat') put(b, w, u, top + 0.055, 0.035, ww + 0.12, 0.035, 0.08, trim);
  else if (hood === 'band') put(b, w, u, top + 0.035, 0.012, ww + 0.1, 0.06, 0.035, extra);
  else if (hood === 'tri') {
    put(b, w, u, top + 0.045, 0.03, ww + 0.13, 0.025, 0.07, trim);
    for (const s of [-1, 1]) put(b, w, u + s * (ww + 0.1) * 0.25, top + 0.085, 0.03, (ww + 0.12) * 0.56, 0.026, 0.07, trim, -s * 0.42);
  } else if (hood === 'arc') {
    // frontão curvo: arco claro com o fundo na cor do barrado
    disc(b, w, u, top + 0.005, 0.02, ww * 0.5 + 0.02, 0.05, trim);
    disc(b, w, u, top + 0.012, 0.028, ww * 0.5 - 0.02, 0.05, extra);
    put(b, w, u, y, 0.03, ww + 0.05, h, 0.012, trim);
    put(t.glass, w, u, y, 0.036, ww, h, 0.02, '#ffffff');
  } else if (hood === 'shutter') for (const s of [-1, 1]) put(b, w, u + s * (ww * 0.78 + 0.03), y, 0.022, ww * 0.5, h + 0.03, 0.025, extra);
  else if (hood === 'carved') {
    // moldura entalhada: tábuas pintadas dos lados e o topo recortado
    for (const s of [-1, 1]) put(b, w, u + s * (ww / 2 + 0.045), y, 0.024, 0.045, h + 0.08, 0.03, extra);
    put(b, w, u, top + 0.055, 0.028, ww + 0.19, 0.05, 0.04, extra);
    put(b, w, u, top + 0.1, 0.028, ww * 0.55, 0.05, 0.035, trim);
  }
}

/** Sacada com guarda-corpo de ferro. */
export function balcony(b: PartBuilder, w: Wall, u: number, y: number, bw: number, out = 0.16, slab = '#cdbd9a'): void {
  put(b, w, u, y, out / 2, bw, 0.03, out, slab);
  put(b, w, u, y + 0.15, out - 0.01, bw, 0.016, 0.016, IRON);
  const n = Math.max(3, Math.round(bw / 0.1));
  for (let i = 0; i <= n; i++) put(b, w, u - bw / 2 + 0.008 + (i * (bw - 0.016)) / n, y + 0.08, out - 0.01, 0.01, 0.14, 0.01, IRON);
  for (const s of [-1, 1]) put(b, w, u + s * (bw / 2 - 0.008), y + 0.15, out / 2, 0.014, 0.016, out, IRON);
}

/** Chaminé de tijolo com potes de barro. */
export function chimney(b: PartBuilder, x: number, y: number, z: number, h: number, pots = 2, color = BRICK, w = 0.13): void {
  const len = Math.max(w, pots * 0.085 + 0.04);
  b.box(w, h, len, color, [x, y + h / 2, z]);
  b.box(w + 0.04, 0.035, len + 0.04, dark(color, 0.12), [x, y + h, z]);
  for (let i = 0; i < pots; i++) b.cyl(0.022, 0.03, 0.09, '#a26c50', [x, y + h + 0.06, z + (i - (pots - 1) / 2) * 0.085], undefined, 6);
}

/** Lucarna: janelinha em pé no telhado, com o seu telhadinho. */
export function dormer(t: T, x: number, y: number, z: number, trim: string, roof: string, w = 0.2): void {
  t.body.box(w, 0.24, 0.2, trim, [x, y + 0.1, z - 0.08]);
  t.body.gable(0.26, w + 0.07, 0.09, roof, [x, y + 0.22, z - 0.08], Math.PI / 2);
  t.glass.box(w * 0.6, 0.15, 0.02, '#ffffff', [x, y + 0.11, z + 0.026]);
}

export type RoofKind = 'gable' | 'front' | 'hip' | 'mansard' | 'steps' | 'flat';

export interface Block {
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  fh: number;
  /** Altura extra do térreo (loja, porão alto). */
  ground?: number;
  /** Altura do piso (casa sobre estacas); sem ela, o chão do lote. */
  y?: number;
  p: Pal;
  roof: RoofKind;
  pitch: number;
  bays: number;
  sideBays?: number;
  /** Janela por andar (0 = térreo); o último vale para os de cima. */
  hoods: readonly Hood[];
  extra?: string;
  /** Lado com vizinho encostado: parede cega. */
  blind?: 'x' | 'none';
  winW?: number;
  winH?: number;
  rustic?: boolean;
  quoins?: boolean;
  bands?: boolean;
  door?: 'arch' | 'plain' | 'shop' | null;
  doorBay?: number;
  back?: boolean;
  /** Janelas por andar nos fundos; sem isso, uma a menos que na frente. */
  rearBays?: number;
  /** `false`: empena da frente sem janelinha. */
  attic?: boolean;
  eave?: number;
}

/** Corpo de um prédio: base, paredes, janelas dos quatro lados, cornija e telhado. Devolve a altura da parede e a do cume. */
export function block(t: T, o: Block): { eave: number; top: number; front: Wall } {
  const { body: b, accent: a, glass: g } = t;
  const { x, z, w, d, p, fh } = o;
  const g0 = o.ground ?? 0;
  const y0 = o.y ?? 0.05;
  const H = o.floors * fh + g0;
  const wall = o.p.wall;
  b.box(w, H, d, wall, [x, y0 + H / 2, z]);
  b.box(w + 0.04, 0.1, d + 0.04, p.base, [x, y0 + 0.05, z]);
  const front: Wall = { x, z: z + d / 2, face: '+z' };
  const rear: Wall = { x, z: z - d / 2, face: '-z' };
  const right: Wall = { x: x + w / 2, z, face: '+x' };
  const left: Wall = { x: x - w / 2, z, face: '-x' };
  if (o.rustic) {
    b.box(w + 0.025, fh + g0 - 0.04, d + 0.025, p.base, [x, y0 + (fh + g0 - 0.04) / 2, z]);
    for (let i = 1; i < 4; i++) b.box(w + 0.034, 0.014, d + 0.034, dark(p.base, 0.22), [x, y0 + (i * (fh + g0)) / 4, z]);
  }
  // cintas entre os andares e a cornija
  for (let f = 1; f < o.floors; f++) if (o.bands || f === 1) b.box(w + 0.05, 0.028, d + 0.05, p.trim, [x, y0 + g0 + f * fh, z]);
  const eave = y0 + H;
  if (o.roof !== 'gable' && o.roof !== 'front') b.box(w + 0.1, 0.05, d + 0.1, p.trim, [x, eave - 0.02, z]);
  if (o.quoins)
    for (const sx of [-1, 1])
      for (let y = y0 + 0.12, i = 0; y < eave - 0.06; y += 0.11, i++) b.box(i % 2 ? 0.1 : 0.15, 0.085, i % 2 ? 0.15 : 0.1, light(p.base, 0.12), [x + sx * (w / 2 - 0.035), y, z + d / 2 - 0.035]);
  const ww = o.winW ?? 0.16;
  const wh = o.winH ?? 0.27;
  const rears = o.rearBays ?? Math.max(1, o.bays - 1);
  const doorBay = o.doorBay ?? Math.floor(o.bays / 2);
  const hood = (f: number) => {
    const h = o.hoods[Math.min(f, o.hoods.length - 1)] ?? 'none';
    // no último andar o frontão bateria na cornija
    return f > 0 && f === o.floors - 1 && (h === 'tri' || h === 'arc') ? 'none' : h;
  };
  const at = (n: number, len: number, i: number) => -len / 2 + ((i + 0.5) * len) / n;
  for (let f = 0; f < o.floors; f++) {
    const y = y0 + (f ? g0 : g0 / 2) + f * fh + fh * 0.53;
    for (let i = 0; i < o.bays; i++) {
      if (f === 0 && o.door !== null && (i === doorBay || o.door === 'shop')) continue;
      opening(t, front, at(o.bays, w, i), y, ww, wh, hood(f), p.trim, o.extra ?? p.base);
    }
    if (o.back !== false) for (let i = 0; i < rears; i++) opening(t, rear, at(rears, w, i), y, ww, wh * 0.9, 'none', p.trim, p.base, true);
    if (o.blind !== 'x')
      for (let i = 0; i < (o.sideBays ?? 2); i++) for (const s of [right, left]) opening(t, s, at(o.sideBays ?? 2, d, i), y, ww, wh, f === 0 ? hood(0) : hood(f), p.trim, o.extra ?? p.base);
  }
  // porta: a folha leva a cor da nação
  const du = at(o.bays, w, doorBay);
  const dh = Math.min(fh + g0 - 0.12, 0.4);
  if (o.door === 'shop') {
    // vitrine de esquina: vidro largo, moldura de madeira e toldo, sem letreiro
    put(b, front, 0, y0 + 0.24, 0.02, w - 0.12, 0.4, 0.05, dark(p.base, 0.45));
    put(g, front, -w * 0.13, y0 + 0.26, 0.05, w * 0.56, 0.26, 0.02, '#ffffff');
    put(b, front, w * 0.32, y0 + 0.2, 0.05, 0.17, 0.34, 0.02, '#4a3324');
    // toldo de lona cinza; a cor da nação fica só na barra
    put(b, front, -w * 0.1, y0 + 0.45, 0.11, w * 0.68, 0.03, 0.2, '#6a5c47');
    put(a, front, -w * 0.1, y0 + 0.425, 0.2, w * 0.68, 0.045, 0.024, '#ffffff');
  } else if (o.door === 'arch') {
    disc(b, front, du, y0 + 0.05 + dh * 0.72, 0.02, 0.17, 0.06, p.trim);
    put(b, front, du, y0 + 0.05 + dh * 0.36, 0.02, 0.34, dh * 0.72, 0.06, p.trim);
    disc(b, front, du, y0 + 0.05 + dh * 0.72, 0.03, 0.125, 0.06, '#2b2622');
    put(a, front, du, y0 + 0.05 + dh * 0.36, 0.04, 0.25, dh * 0.72, 0.05, '#ffffff');
  } else if (o.door === 'plain') {
    put(b, front, du, y0 + 0.05 + dh / 2, 0.01, 0.24, dh + 0.04, 0.035, p.trim);
    put(a, front, du, y0 + 0.05 + dh / 2 - 0.03, 0.028, 0.17, dh - 0.06, 0.03, '#ffffff');
    put(b, front, du, y0 + 0.035, 0.08, 0.3, 0.07, 0.16, light(p.base, 0.15));
  }
  // telhado
  const e = o.eave ?? 0.07;
  let top = eave + o.pitch;
  const r = p.roof;
  if (o.roof === 'gable') {
    // empena na cor da parede e as duas águas por cima
    b.gable(w, d, o.pitch, wall, [x, eave, z]);
    const run = d / 2 + e;
    const ang = Math.atan2(o.pitch, d / 2);
    for (const s of [-1, 1]) b.box(w + (o.blind === 'x' ? 0.0 : e * 2), 0.045, run / Math.cos(ang), r, [x, eave + o.pitch + 0.02 - (Math.tan(ang) * run) / 2, z + (s * run) / 2], [s * ang, 0, 0]);
    b.box(w + (o.blind === 'x' ? 0 : e * 2), 0.04, 0.07, dark(r, 0.18), [x, top + 0.035, z]);
  } else if (o.roof === 'front' || o.roof === 'steps') {
    b.gable(d, w, o.pitch, wall, [x, eave, z], Math.PI / 2);
    const over = o.roof === 'steps' ? 0 : e;
    const run = w / 2 + (o.blind === 'x' ? 0 : e);
    const ang = Math.atan2(o.pitch, w / 2);
    for (const s of [-1, 1])
      b.box(
        run / Math.cos(ang),
        0.045,
        d + over * 2 - (o.roof === 'steps' ? 0.08 : 0),
        r,
        [x + (s * run) / 2, eave + o.pitch + 0.02 - (Math.tan(ang) * run) / 2, z - (o.roof === 'steps' ? 0.04 : 0)],
        [0, 0, -s * ang],
      );
    if (o.roof === 'steps') {
      // empena em degraus, com capas claras e o pináculo
      const n = 4;
      const sh = (o.pitch + 0.1) / n;
      for (let i = 0; i < n; i++) {
        const sw = w * (1 - i / n);
        put(b, front, 0, eave + sh * (i + 0.5), -0.03, sw, sh, 0.09, wall);
        for (const s of [-1, 1]) put(b, front, s * (sw / 2 - w / n / 4), eave + sh * (i + 1) + 0.012, -0.03, w / n / 2 + 0.02, 0.028, 0.12, p.trim);
      }
      put(b, front, 0, eave + sh * n + 0.07, -0.03, 0.06, 0.14, 0.07, p.trim);
      top = eave + sh * n + 0.14;
    }
    if (o.attic !== false) opening(t, front, 0, eave + o.pitch * 0.34, ww * 0.9, wh * 0.62, o.roof === 'steps' ? 'arch' : 'none', p.trim, p.base);
  } else if (o.roof === 'hip') {
    // encostado nos vizinhos, o beiral não passa da divisa
    const ex = o.blind === 'x' ? 0.02 : e * 2;
    hipRoof(b, w + ex, d + e * 2, o.pitch, r, [x, eave + 0.005, z]);
    if (e > 0.1) b.box(w + ex * 0.85, 0.03, d + e * 1.7, dark(p.trim, 0.3), [x, eave - 0.005, z]);
  } else if (o.roof === 'mansard') {
    const h1 = o.pitch * 0.72;
    const inset = 0.13;
    const pts: V3[] = [];
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) pts.push([x + sx * (w / 2 + 0.03), eave, z + sz * (d / 2 + 0.03)], [x + sx * (w / 2 - (o.blind === 'x' ? 0.02 : inset)), eave + h1, z + sz * (d / 2 - inset)]);
    b.convex(pts, r);
    hipRoof(b, w - (o.blind === 'x' ? 0.02 : inset * 2) + 0.04, d - inset * 2 + 0.04, o.pitch - h1, light(r, 0.1), [x, eave + h1, z]);
    for (let i = 0; i < o.bays; i++)
      if (o.bays < 4 || i % 2 === 0 || o.bays % 2 === 0) dormer(t, x + at(o.bays, w, i), eave + (o.pitch < 0.4 ? -0.04 : 0.01), z + d / 2 - 0.02, p.trim, dark(r, 0.1), 0.18);
  } else {
    b.box(w + 0.06, 0.1, d + 0.06, p.trim, [x, eave + 0.03, z]);
    b.box(w - 0.06, 0.02, d - 0.06, '#766d5e', [x, eave + 0.08, z]);
    top = eave + 0.1;
  }
  return { eave, top, front };
}

/** Enxaimel: travessas, montantes e escoras de madeira escura sobre o reboco. */
export function timber(b: PartBuilder, w: Wall, len: number, y0: number, h: number, bays: number): void {
  for (const y of [y0 + 0.02, y0 + h - 0.02]) put(b, w, 0, y, 0.012, len, 0.04, 0.03, TIMBER);
  for (let i = 0; i <= bays; i++) put(b, w, -len / 2 + 0.02 + (i * (len - 0.04)) / bays, y0 + h / 2, 0.012, 0.035, h, 0.03, TIMBER);
  for (const s of [-1, 1]) put(b, w, s * (len / 2 - len / bays / 2), y0 + h / 2, 0.011, 0.03, h * 1.08, 0.026, TIMBER, s * 0.5);
}

/** Troncos encaixados: linhas horizontais e as pontas cruzadas nos cantos. */
export function logs(b: PartBuilder, x: number, z: number, w: number, d: number, y0: number, h: number, color: string): void {
  const n = Math.round(h / 0.085);
  for (let i = 0; i < n; i++) {
    const y = y0 + ((i + 0.5) * h) / n;
    if (i % 2) b.box(w + 0.025, 0.03, d + 0.025, dark(color, 0.22), [x, y, z]);
    for (const s of [-1, 1]) {
      if (i % 2) b.box(w + 0.16, 0.05, 0.06, light(color, 0.12), [x, y, z + s * (d / 2 - 0.03)]);
      else b.box(0.06, 0.05, d + 0.16, light(color, 0.12), [x + s * (w / 2 - 0.03), y, z]);
    }
  }
}

/** Janela saliente (bay window) de um ou mais andares, com três faces. */
export function bay(t: T, front: Wall, u: number, y0: number, h: number, w: number, out: number, color: string, trim: string, cap: string | null): void {
  const b = t.body;
  const x = front.x + u;
  const z = front.z;
  const prof = (k: number): [number, number][] => [
    [-w / 2 - k, 0],
    [-w * 0.28 - k * 0.6, out + k],
    [w * 0.28 + k * 0.6, out + k],
    [w / 2 + k, 0],
  ];
  b.plan(prof(0), h, color, [x, y0, z]);
  const floors = Math.max(1, Math.round(h / 0.42));
  for (let f = 0; f < floors; f++) {
    const y = y0 + ((f + 0.55) * h) / floors;
    t.glass.plan(prof(0.008), (h / floors) * 0.56, '#ffffff', [x, y - (h / floors) * 0.28, z]);
    for (const s of [-1, 1]) {
      b.box(0.035, (h / floors) * 0.6, 0.035, trim, [x + s * w * 0.28, y, z + out + 0.002]);
    }
    b.plan(prof(0.02), 0.03, trim, [x, y + (h / floors) * 0.3, z]);
    b.plan(prof(0.025), 0.03, trim, [x, y - (h / floors) * 0.31, z]);
  }
  if (cap) b.convex([...prof(0.04).map(([px, pz]): V3 => [x + px, y0 + h, z + pz]), [x - w * 0.24, y0 + h + 0.13, z], [x + w * 0.24, y0 + h + 0.13, z]], cap);
}

export function yard(b: PartBuilder, half: number, color: string = K.lawnDark): void {
  b.box(half * 2, 0.05, half * 2, color, [0, 0.025, 0]);
}

/** Um prédio de rua, com vizinhos encostados dos dois lados (salvo `open`). */
export interface Row {
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  /** Popular (sem enfeite) ou ornamentada. */
  fine: boolean;
  s: ArchStyle;
  seed: number;
  shop?: boolean;
  open?: boolean;
}
