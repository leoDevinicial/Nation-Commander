import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { capRing, orient, secAt, secPoint, type FacePaint, type Sec, type V3, type WingSt } from './aeroKit.ts';
import { layers, PartBuilder, type ModelLayers } from './kit.ts';
import { finishSoldierPart, paint } from './soldierPrims.ts';
import { ALONG_X, ALONG_Z, box, cyl, lathe } from './vehicleKit.ts';

/**
 * Kit das aeronaves no padrão novo (22/12, Air Update; `docs/AIR_UPDATE.md`). O que tirava a cara de brinquedo dos
 * modelos anteriores fica aqui:
 * - **superfícies de comando de verdade**: a asa é cortada na dobradiça e o que vem atrás (flap, aileron, profundor,
 *   leme, canard) é peça própria, com o vão desenhado e o pivô no eixo (`AirPart`), para a camada aérea mexer no voo;
 * - **bocais e entradas de ar fundos** (`nozzle`, `intake`, `turbofan` com as pás), não um disco preto na frente;
 * - **trem de pouso por perna** (`leg`), que recolhe girando na articulação;
 * - **acabamento por face** (`finishAir`): facetado como os veículos, com as linhas de painel no material (`aPanel`).
 * Nariz para +x, asa direita em +z.
 */

/**
 * Papel da peça móvel (quem mexe é `AirLayer`, pelos comandos do `Attitude`). `L`/`R` = esquerda (−z) e direita (+z).
 * `wire` = estaiaria de arame dos biplanos: não se mexe e só é desenhada de perto (longe viraria uma linha tremida).
 */
export type AirRole = 'ailL' | 'ailR' | 'flap' | 'stabL' | 'stabR' | 'rudder' | 'canard' | 'prop' | 'fan' | 'bayL' | 'bayR' | 'ramp' | 'gear' | 'wire';

export interface AirPart {
  role: AirRole;
  /** geometria no referencial do pivô */
  layers: ModelLayers;
  pivot: V3;
  /** eixo de giro; ângulo positivo = bordo de fuga para baixo (asas) ou para a direita (leme) */
  axis: V3;
  /** curso máximo (rad); no trem, na rampa e nas portas, o ângulo recolhido/aberto */
  travel: number;
}

const HOT = paint('#5a524b', 'exhaust');
const HOT_DK = paint('#3d3835', 'exhaust');
const STRUT = paint('#8d9296', 'metal');
const OLEO = paint('#c3c7ca', 'metal');
const TIRE = paint('#1d1e1f', 'rubber');
export const DARK = '#131416';
const DUCT = paint('#24282b', 'rigid');
const BLADE = paint('#858b8f', 'metal');

// ------------------------------------------------------------------ superfícies

/** Meia espessura do perfil em u (0 = bordo de ataque, 1 = bordo de fuga). */
const foil = (u: number) => Math.max(0, 0.5 * (2.969 * Math.sqrt(u) - 1.26 * u - 3.516 * u * u + 2.843 * u ** 3 - 1.036 * u ** 4));
const CUTS = [0, 0.025, 0.12, 0.34, 0.62, 1];

export interface Place {
  kind?: 'h' | 'v';
  side?: 1 | -1;
  cant?: number;
  y?: number;
  z?: number;
}

function stationAt(st: WingSt[], at: number): WingSt {
  let i = 1;
  while (i < st.length - 1 && at > st[i]!.at) i++;
  const a = st[i - 1]!;
  const b = st[i]!;
  const k = (at - a.at) / (b.at - a.at);
  const l = (p: number, q: number) => p + (q - p) * k;
  return { at, le: l(a.le, b.le), chord: l(a.chord, b.chord), t: l(a.t, b.t), off: l(a.off ?? 0, b.off ?? 0) };
}

function put(p: Place, x: number, at: number, h: number): V3 {
  if (p.kind !== 'v') return [x, h + (p.y ?? 0), (p.side ?? 1) * at + (p.z ?? 0)];
  const c = p.cant ?? 0;
  return [x, at * Math.cos(c) - h * Math.sin(c) + (p.y ?? 0), at * Math.sin(c) + h * Math.cos(c) + (p.z ?? 0)];
}

/** Trecho de asa fechado: da corda `u0` à `u1` e da envergadura `a0` à `a1` (as faces do corte também são desenhadas). */
export function slab(b: PartBuilder, st: WingSt[], u0: number, u1: number, a0: number, a1: number, color: string | FacePaint, p: Place = {}, grow = 0): void {
  const us = [u0, ...CUTS.filter((u) => u > u0 + 0.02 && u < u1 - 0.02), u1];
  const loop: [number, number][] = [];
  for (let i = us.length - 1; i >= 0; i--) loop.push([us[i]!, foil(us[i]!)]);
  for (let i = u0 <= 0 ? 1 : 0; i < us.length - (u1 >= 1 ? 1 : 0); i++) loop.push([us[i]!, -foil(us[i]!)]);
  const rows = [a0, ...st.map((s) => s.at).filter((a) => a > a0 + 1e-3 && a < a1 - 1e-3), a1].map((a) => stationAt(st, a));
  const pos: number[] = [];
  for (const s of rows) for (const [u, h] of loop) pos.push(...put(p, s.le - u * s.chord, s.at, (s.off ?? 0) + h * s.t * s.chord * (1 + grow)));
  const L = loop.length;
  const idx: number[] = [];
  for (let r = 0; r + 1 < rows.length; r++)
    for (let k = 0; k < L; k++) {
      const a = r * L + k;
      const c = r * L + ((k + 1) % L);
      idx.push(a, c, a + L, c, c + L, a + L);
    }
  orient(pos, idx, L);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  paintInto(b, g, color);
  const ring = (r: number) => Array.from({ length: L }, (_, k) => new THREE.Vector3(...(pos.slice((r * L + k) * 3, (r * L + k) * 3 + 3) as V3)));
  const first = ring(0);
  const last = ring(rows.length - 1);
  const dir = last[0]!.clone().sub(first[0]!);
  const flat = typeof color === 'string' ? color : color(first[0]!, new THREE.Vector3(0, 1, 0));
  capRing(b, first, dir.clone().negate(), flat);
  capRing(b, last, dir, flat);
}

const tint = new THREE.Color();
function paintInto(b: PartBuilder, src: THREE.BufferGeometry, color: string | FacePaint): void {
  const g = src.toNonIndexed();
  src.dispose();
  g.computeVertexNormals();
  if (typeof color === 'string') {
    b.add(g, color);
    return;
  }
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Vector3();
  const nn = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(p, i + k));
    nn.fromBufferAttribute(n, i);
    tint.set(color(c.multiplyScalar(1 / 3), nn));
    for (let k = 0; k < 3; k++) tint.toArray(col, (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  b.merge(g, new THREE.Matrix4());
  g.dispose();
}

/** Uma superfície de comando no bordo de fuga: trecho da envergadura, papel e curso. */
export interface Flap {
  a0: number;
  a1: number;
  role: AirRole;
  travel: number;
}

export interface SurfaceSpec extends Place {
  st: WingSt[];
  color: string | FacePaint;
  /** posição da dobradiça na corda (padrão 0,74) */
  hinge?: number;
  flaps?: Flap[];
  /** trechos da envergadura na cor da nação */
  bands?: [number, number][];
}

/** Montagem de uma aeronave: o corpo fixo (`l`), as peças móveis e as pernas do trem. */
export class AirBuilder {
  readonly l = layers();
  readonly parts: AirPart[] = [];
  readonly legs: AirPart[] = [];

  /** Peça móvel desenhada por `draw` em coordenadas do avião; a geometria vai para o referencial do pivô. */
  part(role: AirRole, pivot: V3, axis: V3, travel: number, draw: (l: ReturnType<typeof layers>) => void): void {
    const l = layers();
    draw(l);
    const m = l.build();
    for (const g of [m.body, m.accent, m.glass]) if (g.getAttribute('position')) g.translate(-pivot[0], -pivot[1], -pivot[2]);
    const a = new THREE.Vector3(...axis).normalize();
    (role === 'gear' ? this.legs : this.parts).push({ role, layers: m, pivot, axis: [a.x, a.y, a.z], travel });
  }

  /** Asa, estabilizador ou deriva com as superfícies de comando recortadas. */
  surface(o: SurfaceSpec): void {
    const { st, flaps = [], bands = [] } = o;
    const u = flaps.length ? (o.hinge ?? 0.74) : 1;
    const a0 = st[0]!.at;
    const a1 = st[st.length - 1]!.at;
    const inBand = (m: number) => bands.some(([p, q]) => m > p && m < q);
    const runs = (cuts: number[]) => {
      const c = [...new Set([a0, a1, ...cuts.filter((x) => x > a0 && x < a1)])].sort((p, q) => p - q);
      return c.slice(1).map((x, i) => [c[i]!, x] as const);
    };
    const edges = bands.flat();
    for (const [p, q] of runs(edges)) slab(inBand((p + q) / 2) ? this.l.accent : this.l.body, st, 0, u, p, q, inBand((p + q) / 2) ? '#ffffff' : o.color, o);
    if (u >= 1) return;
    // bordo de fuga fixo entre as superfícies móveis
    for (const [p, q] of runs([...edges, ...flaps.flatMap((f) => [f.a0, f.a1])])) {
      const m = (p + q) / 2;
      if (flaps.some((f) => m > f.a0 && m < f.a1)) continue;
      slab(inBand(m) ? this.l.accent : this.l.body, st, u, 1, p, q, inBand(m) ? '#ffffff' : o.color, o);
    }
    const gap = 0.0008;
    // a superfície móvel se distingue pelo tom, não por um vão escuro (que de longe virava uma linha tracejada)
    const base = o.color;
    const flapColor = typeof base === 'string' ? tone(base) : (c: THREE.Vector3, n: THREE.Vector3) => tone(base(c, n));
    for (const f of flaps) {
      const at = (a: number) => {
        const s = stationAt(st, a);
        return new THREE.Vector3(...put(o, s.le - u * s.chord, a, s.off ?? 0));
      };
      const p = at(f.a0);
      const axis = at(f.a1).sub(p).normalize();
      if (o.kind === 'v' ? axis.y < 0 : axis.z < 0) axis.negate();
      // cauda em V: na metade esquerda, "bordo de fuga para baixo" é o giro contrário
      if (o.kind === 'v' && f.role === 'stabL') axis.negate();
      this.part(f.role, [p.x, p.y, p.z], [axis.x, axis.y, axis.z], f.travel, (l) => {
        const c = [f.a0 + gap, ...edges.filter((e) => e > f.a0 + gap && e < f.a1 - gap), f.a1 - gap].sort((p, q) => p - q);
        for (let i = 1; i < c.length; i++) {
          const band = inBand((c[i - 1]! + c[i]!) / 2);
          slab(band ? l.accent : l.body, st, u + 0.002, 1, c[i - 1]!, c[i]!, band ? '#ffffff' : flapColor, o);
        }
      });
    }
  }

  /** Superfície inteira, sem cortes, na camada dada (leme que é uma peça só). */
  solid(b: PartBuilder, st: WingSt[], color: string, p: Place = {}): void {
    slab(b, st, 0, 1, st[0]!.at, st[st.length - 1]!.at, color, p);
  }

  /** As duas metades de uma superfície espelhada (z > 0 e z < 0); os papéis `ailR`/`stabR` trocam de lado. */
  pair(o: SurfaceSpec): void {
    for (const side of [1, -1] as const)
      this.surface({
        ...o,
        side,
        cant: side * (o.cant ?? 0),
        z: side * (o.z ?? 0),
        flaps: o.flaps?.map((f) => ({ ...f, role: side > 0 ? f.role : f.role === 'ailR' ? 'ailL' : f.role === 'stabR' ? 'stabL' : f.role })),
      });
  }

  /** Superfície de movimento total (estabilizador de caça, canard): gira inteira num eixo em `u` da corda da raiz. */
  allMoving(o: SurfaceSpec & { role: 'stabR' | 'canard'; travel: number; u?: number }): void {
    for (const side of [1, -1] as const) {
      const r = o.st[0]!;
      const pivot = put({ ...o, side }, r.le - (o.u ?? 0.55) * r.chord, r.at, r.off ?? 0);
      this.part(o.role === 'canard' ? 'canard' : side > 0 ? 'stabR' : 'stabL', pivot, [0, 0, 1], o.travel, (l) => {
        const cuts = [r.at, ...(o.bands ?? []).flat(), o.st[o.st.length - 1]!.at];
        const c = [...new Set(cuts)].sort((p, q) => p - q);
        for (let i = 1; i < c.length; i++) {
          const m = (c[i - 1]! + c[i]!) / 2;
          const band = (o.bands ?? []).some(([p, q]) => m > p && m < q);
          slab(band ? l.accent : l.body, o.st, 0, 1, c[i - 1]!, c[i]!, band ? '#ffffff' : o.color, { ...o, side });
        }
      });
    }
  }

  /**
   * Perna do trem: articulação em `at`, roda(s) em `foot`; haste, amortecedor polido, braço de arrasto e a porta. Recolhe
   * girando `stow` em torno de `axis`. `wheels` = deslocamentos (x, z) das rodas em torno do pé.
   */
  leg(at: V3, foot: V3, o: { r: number; w: number; t: number; axis: V3; stow: number; wheels: [number, number][]; door?: { size: V3; at: V3; color: string; rot?: V3 } }): void {
    this.part('gear', at, o.axis, o.stow, (l) => {
      const b = l.body;
      const mid: V3 = [at[0] + (foot[0] - at[0]) * 0.55, at[1] + (foot[1] - at[1]) * 0.55, at[2] + (foot[2] - at[2]) * 0.55];
      bar(b, at, mid, o.t, STRUT);
      bar(b, mid, foot, o.t * 0.66, OLEO);
      bar(b, [at[0] + o.r * 2.2, at[1], at[2]], mid, o.t * 0.5, STRUT);
      const xs = o.wheels.map((w) => w[0]);
      const zs = o.wheels.map((w) => w[1]);
      if (Math.max(...xs) > Math.min(...xs)) bar(b, [foot[0] + Math.min(...xs), foot[1], foot[2]], [foot[0] + Math.max(...xs), foot[1], foot[2]], o.t * 0.7, STRUT);
      const hz = Math.max(...zs.map(Math.abs));
      for (const x of new Set(xs)) if (hz > 0) bar(b, [foot[0] + x, foot[1], foot[2] - hz], [foot[0] + x, foot[1], foot[2] + hz], o.t * 0.5, STRUT);
      for (const [dx, dz] of o.wheels) {
        cyl(b, o.r, o.r, o.w, TIRE, [foot[0] + dx, foot[1], foot[2] + dz], ALONG_Z, 10);
        cyl(b, o.r * 0.55, o.r * 0.55, o.w * 1.08, STRUT, [foot[0] + dx, foot[1], foot[2] + dz], ALONG_Z, 7);
      }
      if (o.door) box(b, ...o.door.size, o.door.color, o.door.at, o.door.rot);
    });
  }
}

export function bar(b: PartBuilder, p: V3, q: V3, r: number, color: string, n = 5): void {
  const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  const len = d.length();
  if (len < 1e-5) return;
  const g = new THREE.CylinderGeometry(r, r, len, n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  b.add(g, color, { pos: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2] });
}

// ------------------------------------------------------------------ motores e armas

/** Bocal convergente visto por trás: pétalas alternadas por fora, parede interna escura e o fundo recuado. */
export function nozzle(b: PartBuilder, x: number, y: number, z: number, r: number, len: number, petals = 12): void {
  for (let k = 0; k < petals; k++) {
    const a = ((k + 0.5) / petals) * Math.PI * 2;
    const w = 2 * Math.tan(Math.PI / petals);
    const g = new THREE.BufferGeometry();
    const c = Math.cos(a);
    const s = Math.sin(a);
    const pt = (px: number, rr: number, t: number): V3 => [px, y + s * rr + c * t * rr * w * 0.48, z + c * rr - s * t * rr * w * 0.48];
    const A = pt(x + len, r, -1);
    const B = pt(x + len, r, 1);
    const C = pt(x, r * 0.8, -1);
    const D = pt(x, r * 0.8, 1);
    const tri = new THREE.Vector3(...B).sub(new THREE.Vector3(...A)).cross(new THREE.Vector3(...C).sub(new THREE.Vector3(...A)));
    const out = tri.y * s + tri.z * c > 0;
    g.setAttribute('position', new THREE.Float32BufferAttribute((out ? [A, B, C, B, D, C] : [A, C, B, B, C, D]).flat(), 3));
    b.add(g, k % 2 ? HOT : HOT_DK);
  }
  lathe(
    b,
    [
      [x + len * 0.9, 0],
      [x + len * 0.9, r * 0.55],
      [x, r * 0.7],
      [x, r * 0.8],
    ],
    DARK,
    [0, y, z],
    petals,
  );
}

/** Malha de quadros entre fileiras de pontos, com a frente de cada quadro para `out` (ponto médio → direção). */
function loft(b: PartBuilder, rows: V3[][], out: (c: THREE.Vector3) => THREE.Vector3, color: string, closed = true): void {
  const pos: number[] = [];
  const [A, B, C] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let r = 0; r + 1 < rows.length; r++) {
    const p = rows[r]!;
    const q = rows[r + 1]!;
    for (let k = 0; k < (closed ? p.length : p.length - 1); k++) {
      const n = (k + 1) % p.length;
      for (const t of [
        [p[k]!, p[n]!, q[k]!],
        [p[n]!, q[n]!, q[k]!],
      ] as const) {
        A.set(...t[0]);
        B.set(...t[1]);
        C.set(...t[2]);
        const face = B.clone().sub(A).cross(C.clone().sub(A));
        const mid = A.clone().add(B).add(C).multiplyScalar(1 / 3);
        const o = face.dot(out(mid)) >= 0 ? t : [t[0], t[2], t[1]];
        for (const v of o) pos.push(...v);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  b.add(g, color);
}

/**
 * Boca de entrada de ar (22/12, refeita): anel contínuo de cantos arredondados, com o lábio de cima avançado (`rake`), a
 * parede de dentro que afina e o fundo escuro. `plate` = lado do corpo (±1) onde fica a placa separadora.
 */
export function intake(b: PartBuilder, x: number, y: number, z: number, w: number, h: number, lip: string, rake = 0.04, side: 0 | 1 | -1 = 0): void {
  const ring = (s: number, x0: number, lean: number): V3[] =>
    Array.from({ length: 16 }, (_, k) => {
      const [dz, dy] = secPoint({ x: 0, w: (w / 2) * s, top: (h / 2) * s, bot: (h / 2) * s, sq: 4.5 }, (k / 16) * Math.PI * 2 + Math.PI / 16);
      return [x0 + lean * (dy / h + 0.5), y + dy, z + dz];
    });
  const axis = (c: THREE.Vector3) => new THREE.Vector3(0, c.y - y, c.z - z);
  const front = ring(0.95, x + 0.006, rake);
  const inner = ring(0.87, x + 0.001, rake);
  const deep = ring(0.74, x - 0.075, 0);
  loft(b, [ring(1, x - 0.035, 0), ring(1, x, rake), front], axis, lip);
  loft(b, [front, inner], () => new THREE.Vector3(1, 0, 0), lip);
  loft(b, [inner, deep], (c) => axis(c).negate(), DUCT);
  capRing(b, deep.map((p) => new THREE.Vector3(...p)), new THREE.Vector3(1, 0, 0), DARK);
  if (side)
    slab(b, [{ le: x + 0.05, at: y - h * 0.46, chord: 0.11, t: 0.05 }, { le: x + 0.05 + rake, at: y + h * 0.46, chord: 0.11 + rake, t: 0.05 }], 0, 1, y - h * 0.46, y + h * 0.46, lip, { kind: 'v', z: z - side * (w * 0.5 + 0.003) });
}

/** Chapa assentada na fuselagem (janela, porta, grelha, receptáculo): segue as seções entre `x0` e `x1`, dos dois lados. */
export function patch(b: PartBuilder, secs: Sec[], x0: number, x1: number, a0: number, a1: number, color: string, o: { both?: boolean; n?: number; lift?: number } = {}): void {
  const xs = [x0, ...secs.map((s) => s.x).filter((x) => x > x0 + 1e-3 && x < x1 - 1e-3), x1];
  const n = o.n ?? 3;
  for (const m of o.both === false ? [1] : [1, -1]) {
    const rows = xs.map((x) => {
      const s = secAt(secs, x);
      return Array.from({ length: n + 1 }, (_, k): V3 => {
        const [z, y] = secPoint(s, a0 + ((a1 - a0) * k) / n);
        const cy = s.y ?? 0;
        const f = 1 + (o.lift ?? 0.0022) / Math.hypot(z, y - cy);
        return [x, cy + (y - cy) * f, m * z * f];
      });
    });
    loft(b, rows, (c) => new THREE.Vector3(0, c.y - (secAt(secs, c.x).y ?? 0), c.z), color, false);
  }
}

/**
 * Turbofan: capô externo curto, núcleo longo com o cone de escape, e o rotor com as pás numa peça própria que gira
 * (`fan`). `cowl` = cor do capô; `ring` pinta o aro da boca.
 */
export function turbofan(k: AirBuilder, x: number, y: number, z: number, r: number, len: number, cowl: string, core: string, lip: string): void {
  const b = k.l.body;
  const f = x + len / 2;
  lathe(
    b,
    [
      [x - len * 0.18, r * 0.72],
      [x - len * 0.18, r * 0.82],
      [x + len * 0.12, r],
      [f - r * 0.25, r * 1.02],
      [f - r * 0.06, r * 0.97],
    ],
    cowl,
    [0, y, z],
    14,
  );
  lathe(
    b,
    [
      [f - r * 0.06, r * 0.97],
      [f, r * 0.91],
      [f - r * 0.05, r * 0.84],
    ],
    lip,
    [0, y, z],
    14,
  );
  lathe(
    b,
    [
      [f - r * 0.05, r * 0.84],
      [f - r * 0.7, r * 0.8],
      [f - r * 0.7, 0],
    ],
    DARK,
    [0, y, z],
    14,
  );
  // núcleo e o cone quente
  lathe(
    b,
    [
      [x - len * 0.5, r * 0.36],
      [x - len * 0.3, r * 0.55],
      [x - len * 0.17, r * 0.72],
    ],
    core,
    [0, y, z],
    12,
  );
  lathe(
    b,
    [
      [x - len * 0.62, 0],
      [x - len * 0.48, r * 0.24],
      [x - len * 0.5, r * 0.36],
    ],
    HOT_DK,
    [0, y, z],
    10,
  );
  k.part('fan', [f - r * 0.55, y, z], [1, 0, 0], 0, (l) => {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      box(l.body, 0.006, r * 0.6, r * 0.25, BLADE, [f - r * 0.55, y + Math.cos(a) * r * 0.5, z + Math.sin(a) * r * 0.5], [a, 0, 0.5]);
    }
    cyl(l.body, 0.001, r * 0.24, r * 0.4, STRUT, [f - r * 0.38, y, z], [0, 0, -Math.PI / 2], 8);
  });
}

/** Míssil ou bomba num cabide: corpo torneado, ogiva em outra cor, aletas em X (frente opcional) e o pilone até `top`. */
export function store(b: PartBuilder, x: number, y: number, z: number, len: number, r: number, body: string, nose: string, o: { top?: number; pylon?: string; fins?: number; fore?: number; blunt?: boolean } = {}): void {
  const h = len / 2;
  lathe(
    b,
    [
      [-h, 0],
      [-h, r * 0.7],
      [-h * 0.8, r],
      [h * 0.62, r],
    ],
    body,
    [x, y, z],
    8,
  );
  lathe(
    b,
    [
      [h * 0.62, r],
      [h * 0.86, r * (o.blunt ? 0.8 : 0.6)],
      [h, 0],
    ],
    nose,
    [x, y, z],
    8,
  );
  const fin = (fx: number, span: number, c: number) => {
    for (const a of [Math.PI / 4, -Math.PI / 4]) box(b, c, 0.005, span * 2, body, [x + fx, y, z], [a, 0, 0]);
  };
  fin(-h * 0.78, o.fins ?? r * 2.6, len * 0.13);
  if (o.fore) fin(h * 0.3, o.fore, len * 0.09);
  if (o.top !== undefined) box(b, len * 0.42, o.top - y - r * 0.6, Math.max(0.01, r * 0.55), o.pylon ?? body, [x, (o.top + y + r * 0.6) / 2, z]);
}

/**
 * Piloto sem rosto (decisão de arte dos soldados): assento ejetável com encosto de cabeça, tronco e ombros em macacão,
 * braços no manche, capacete com a viseira na própria curva e a máscara; à frente, o painel com o visor.
 */
export function pilot(b: PartBuilder, x: number, y: number, s = 1): void {
  const suit = paint('#4d5434', 'fabric');
  const vest = paint('#3a3f2c', 'fabric');
  const seat = paint('#2a2d2f', 'rigid');
  const hx = x - 0.004 * s;
  const hy = y + 0.043 * s;
  box(b, 0.014 * s, 0.075 * s, 0.044 * s, seat, [x - 0.036 * s, y + 0.016 * s, 0], [0, 0, 0.16]);
  box(b, 0.018 * s, 0.022 * s, 0.03 * s, seat, [x - 0.04 * s, y + 0.05 * s, 0], [0, 0, 0.16]);
  b.add(new THREE.CylinderGeometry(0.02 * s, 0.017 * s, 0.036 * s, 7), vest, { pos: [x - 0.016 * s, y + 0.004 * s, 0], scale: [0.75, 1, 1.25] });
  for (const m of [1, -1]) {
    b.add(new THREE.SphereGeometry(0.0105 * s, 6, 4), suit, { pos: [x - 0.015 * s, y + 0.017 * s, m * 0.026 * s] });
    bar(b, [x - 0.014 * s, y + 0.015 * s, m * 0.028 * s], [x + 0.022 * s, y - 0.006 * s, m * 0.018 * s], 0.0068 * s, suit);
  }
  b.add(new THREE.SphereGeometry(0.0185 * s, 9, 7), paint('#a9aca6', 'rigid'), { pos: [hx, hy, 0], scale: [1.12, 1.04, 0.94] });
  b.add(new THREE.SphereGeometry(0.0195 * s, 7, 3, Math.PI - 1.15, 2.3, 1.02, 0.78), paint('#1b2024', 'lens'), { pos: [hx + 0.0006 * s, hy, 0], scale: [1.12, 1.04, 0.96] });
  b.add(new THREE.CylinderGeometry(0.0058 * s, 0.0078 * s, 0.014 * s, 6), DARK, { pos: [hx + 0.0165 * s, hy - 0.012 * s, 0], rot: [0, 0, -1.1] });
  // painel sob a capota e o visor
  box(b, 0.05 * s, 0.016 * s, 0.062 * s, seat, [x + 0.075 * s, y + 0.004 * s, 0], [0, 0, -0.18]);
  box(b, 0.003 * s, 0.018 * s, 0.022 * s, paint('#31424a', 'lens'), [x + 0.066 * s, y + 0.021 * s, 0], [0, 0, 0.5]);
}

/** Hélice (eixo x) como peça que gira: pás torcidas e afiladas, pontas claras e o cone. */
export function propeller(k: AirBuilder, x: number, y: number, z: number, r: number, blades: number, aft: boolean): void {
  k.part('prop', [x, y, z], [1, 0, 0], 0, (l) => {
    const c = paint('#25282a', 'polymer');
    for (let i = 0; i < blades; i++) {
      const a = (i / blades) * Math.PI * 2 + 0.4;
      for (const [q, w, tw] of [
        [0.3, 0.17, 0.75],
        [0.66, 0.2, 0.42],
        [0.93, 0.13, 0.25],
      ] as const) box(l.body, 0.007, r * (q > 0.9 ? 0.14 : 0.38), r * w, q > 0.9 ? paint('#a9a48f', 'polymer') : c, [x, y + Math.cos(a) * r * q, z + Math.sin(a) * r * q], [a, tw * 0.5, 0]);
    }
    cyl(l.body, 0.002, r * 0.17, r * 0.4, c, [x + (aft ? -r * 0.18 : r * 0.18), y, z], [0, 0, aft ? Math.PI / 2 : -Math.PI / 2], 9);
  });
}

export { ALONG_X };

// ------------------------------------------------------------------ acabamento

const panelled = new Set<string>();
/** Cor de chapa: recebe as linhas de painel do material (`aPanel`). */
export function plate<T extends string>(hex: T): T {
  panelled.add(hex.toLowerCase());
  return paint(hex, 'airframe');
}

const toned = new Map<string, string>();
/** Tom um pouco mais escuro da mesma chapa (superfícies móveis, portas): separa a peça sem desenhar linha. */
export function tone(hex: string, k = 0.86): string {
  const key = hex + k;
  let t = toned.get(key);
  if (!t) {
    t = plate('#' + tint.set(hex).multiplyScalar(k).getHexString());
    toned.set(key, t);
  }
  return t;
}

/**
 * Acabamento da camada do corpo: normal por face, superfície por cor, camuflagem nas cores de `camo` e `aPanel` (1 /
 * lado do painel, 0 = sem linhas) nas chapas. `panel` = lado do painel em unidades do desenho.
 */
export function finishAir(m: ModelLayers, panel: number, camo?: { colors: Set<string>; scale: number }): ModelLayers {
  const g = m.body;
  const col = g.getAttribute('color');
  if (!col) return m;
  const out = new Float32Array(col.count);
  const memo = new Map<number, number>();
  for (let i = 0; i < col.count; i++) {
    const key = Math.round(col.getX(i) * 4095) * 16777216 + Math.round(col.getY(i) * 4095) * 4096 + Math.round(col.getZ(i) * 4095);
    let v = memo.get(key);
    if (v === undefined) {
      tint.setRGB(col.getX(i), col.getY(i), col.getZ(i));
      v = panelled.has('#' + tint.getHexString()) ? 1 / panel : 0;
      memo.set(key, v);
    }
    out[i] = v;
  }
  finishSoldierPart(g, { facet: true, camo: new Set([...(camo?.colors ?? [])].flatMap((c) => [c, tone(c)])), camoScale: camo?.scale ?? 1 });
  g.setAttribute('aPanel', new THREE.BufferAttribute(out, 1));
  calmSkin(g, out);
  return m;
}

/**
 * Chapa em quadrilátero pega a luz inteira: os dois triângulos de cada quadro torcido da fuselagem dividem a diagonal (o
 * lado mais comprido dos dois) e ficam com a mesma normal, sem o zigue-zague claro e escuro. As quinas de verdade ficam.
 */
function calmSkin(g: THREE.BufferGeometry, skin: Float32Array): void {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  if (g.index || !nor) return;
  const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  const key = (v: THREE.Vector3) => `${Math.round(v.x * 2000)},${Math.round(v.y * 2000)},${Math.round(v.z * 2000)}`;
  const open = new Map<string, { i: number; n: THREE.Vector3 }>();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    if (!skin[i]) continue;
    P.forEach((v, k) => v.fromBufferAttribute(pos, i + k));
    let far = 0;
    for (let k = 1; k < 3; k++) if (P[k]!.distanceToSquared(P[(k + 1) % 3]!) > P[far]!.distanceToSquared(P[(far + 1) % 3]!)) far = k;
    const edge = [key(P[far]!), key(P[(far + 1) % 3]!)].sort().join('|');
    // normal com o peso da área
    const n = new THREE.Vector3().crossVectors(P[1].clone().sub(P[0]), P[2].clone().sub(P[0]));
    const mate = open.get(edge);
    if (!mate) {
      open.set(edge, { i, n });
      continue;
    }
    if (mate.n.dot(n) < 0.8 * mate.n.length() * n.length()) continue;
    open.delete(edge);
    n.add(mate.n).normalize();
    for (let k = 0; k < 3; k++) {
      nor.setXYZ(i + k, n.x, n.y, n.z);
      nor.setXYZ(mate.i + k, n.x, n.y, n.z);
    }
  }
}

/** Funde peças (na posição neutra) às camadas: o avião parado, a miniatura e o cargueiro do comércio. */
export function fuse(base: ModelLayers | null, parts: AirPart[]): ModelLayers {
  const one = (key: keyof ModelLayers): THREE.BufferGeometry => {
    const list: THREE.BufferGeometry[] = [];
    if (base?.[key].getAttribute('position')) list.push(base[key].clone());
    for (const p of parts) if (p.layers[key].getAttribute('position')) list.push(p.layers[key].clone().translate(...p.pivot));
    if (!list.length) return new THREE.BufferGeometry();
    const g = mergeGeometries(list, false);
    if (!g) throw new Error('Falha ao fundir as peças da aeronave');
    for (const x of list) x.dispose();
    g.computeBoundingSphere();
    return g;
  };
  return { body: one('body'), accent: one('accent'), glass: one('glass') };
}
