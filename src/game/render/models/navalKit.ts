import * as THREE from 'three';
import { modelDetail, type PartBuilder } from './kit.ts';
import { paint } from './soldierPrims.ts';

/**
 * Ferramentas dos navios (14/12). O casco deixou de ser um polígono em planta extrudado na vertical (paredes retas, a
 * mesma proa chanfrada em todos) e passou a ser um casco de verdade em seções: a cada estação do comprimento, uma meia
 * seção de oito pontos (quilha, fundo, bojo, costado submerso, linha d'água, faixa da linha d'água, costado e borda do
 * convés). As linhas (`Lines`) descrevem a forma de cada navio com poucos números: finura da proa, alargamento (flare),
 * lançamento da roda de proa, tosamento, popa de painel ou redonda, fundo chato ou em V, quina furtiva ou costado que
 * fecha para dentro (tumblehome). Daí saem silhuetas diferentes para a traineira, o cargueiro, o navio de desembarque,
 * as três fragatas e o porta-aviões, com o mesmo código.
 *
 * O costado é liso ao longo do casco (normais médias entre estações e entre faixas) e de quina viva na borda do convés,
 * na roda de proa e na quina furtiva: lê como casco de aço na câmera do RTS, sem o facetado de caixa.
 */
export type V3 = [number, number, number];

/** Pintura e acabamento por superfície (aspereza e metal em `SURFACE`). */
export const hullPaint = <T extends string>(hex: T) => paint(hex, 'hull');
export const deckPaint = <T extends string>(hex: T) => paint(hex, 'deck');
export const steel = <T extends string>(hex: T) => paint(hex, 'metal');
export const canvas = <T extends string>(hex: T) => paint(hex, 'fabric');
export const rubber = <T extends string>(hex: T) => paint(hex, 'rubber');

/** Obras vivas (tinta antivegetativa) e faixa da linha d'água. */
export const ANTIFOUL = paint('#7a2b24', 'antifoul');
export const BOOT = paint('#1d1f22', 'antifoul');

/** Linhas do casco: medidas e forma, com a frente em +x e a linha d'água em y = 0. */
export interface Lines {
  /** comprimento na linha d'água e boca máxima */
  L: number;
  B: number;
  /** altura do convés a meia-nau e calado */
  D: number;
  T: number;
  /** fração do comprimento em que a proa afina (0,2 a 0,5) e cheio da linha d'água na proa (1,6 fina, 3 cheia) */
  bow: number;
  bowFull: number;
  /** alargamento: o convés fica mais cheio que a linha d'água na proa (0 a 1,5) */
  flare: number;
  /** avanço da roda de proa no convés (negativo: proa invertida que corta a onda) */
  rake: number;
  /** tosamento: quanto o convés sobe na proa e na popa */
  sheerFwd: number;
  sheerAft?: number;
  /** fração do comprimento em que a popa afina e meia boca do painel de popa (1 = popa larga, 0,3 = redonda) */
  stern: number;
  transom: number;
  /** meia boca do convés no painel de popa (padrão: `transom` + 0,25) */
  sternDeck?: number;
  /** caimento do painel de popa (o convés avança para trás) */
  sternRake?: number;
  /** fundo chato a meia-nau (0 em V, 1 chato) */
  flat: number;
  /** quina furtiva (0 a 1): o costado abre até 60% da altura e fecha para o convés */
  knuckle?: number;
  /** costado que fecha para dentro (0 a 0,3): o convés fica mais estreito que a linha d'água */
  tumble?: number;
  /** subida do fundo na popa (o casco sai da água para o hélice) */
  cutup?: number;
}

/** Uma estação do casco (meia seção em x). */
export interface Station {
  x: number;
  /** meia boca na linha d'água e na borda do convés */
  w: number;
  wd: number;
  /** altura da borda do convés e calado */
  h: number;
  T: number;
  /** avanço do convés em relação à linha d'água (roda inclinada, popa em balanço) */
  dx: number;
  flat: number;
  knuckle: number;
}

/** Casco pronto: estações e consultas para assentar o que vai em cima. */
export interface HullShape {
  L: number;
  B: number;
  stations: Station[];
  /** altura do convés em x (sobe na proa com o tosamento) */
  deckY(x: number): number;
  /** meia boca do convés em x */
  beam(x: number): number;
  /** meia boca do costado em x na altura y (entre a linha d'água e o convés) */
  sideZ(x: number, y: number): number;
  /** x da roda de proa e do painel de popa no convés */
  bowX: number;
  sternX: number;
}

const BOOT_H = 0.045;

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Estações a partir das linhas: mais densas nas pontas (onde a forma muda), mais estações no Ultra. */
export function stations(l: Lines): Station[] {
  const det = modelDetail();
  const n = det === 'cinematic' ? 34 : det === 'ultra' ? 26 : 18;
  const u0 = l.stern;
  const u1 = 1 - l.bow;
  const out: Station[] = [];
  for (let i = 0; i <= n; i++) {
    // distribuição em cosseno, puxada para a proa (onde a curva é mais forte)
    const s = i / n;
    const u = 0.5 - 0.5 * Math.cos(Math.PI * Math.pow(s, 0.92));
    out.push(stationAt(l, u, u0, u1));
  }
  return out;
}

function stationAt(l: Lines, u: number, u0: number, u1: number): Station {
  const x = (u - 0.5) * l.L;
  const tb = u > u1 ? (u - u1) / (1 - u1) : 0;
  const ts = u < u0 ? (u0 - u) / u0 : 0;
  const half = l.B / 2;
  let w = half;
  let wd = half * (1 - (l.tumble ?? 0));
  if (tb > 0) {
    w = half * Math.max(0, 1 - Math.pow(tb, l.bowFull));
    // o convés afina mais tarde que a linha d'água (alargamento); a ponta dos dois chega a zero junto
    wd = half * (1 - (l.tumble ?? 0)) * Math.max(0, 1 - Math.pow(tb, l.bowFull + l.flare * 1.6));
  }
  if (ts > 0) {
    const k = Math.pow(ts, 1.7);
    w = half * (1 + (l.transom - 1) * k);
    // a popa redonda fecha também no convés, um pouco menos (o balanço da popa)
    wd *= 1 + ((l.sternDeck ?? Math.min(1, l.transom + 0.25)) - 1) * k;
  }
  const h = l.D + l.sheerFwd * tb * tb + (l.sheerAft ?? 0) * ts * ts;
  // o fundo sobe na popa (cutup) e um pouco na proa (pé da roda)
  const T = l.T * (1 - (l.cutup ?? 0.35) * smooth(ts) - 0.45 * Math.pow(tb, 2.5));
  const dx = l.rake * tb * tb - (l.sternRake ?? 0) * ts * ts;
  return { x, w, wd, h, T: Math.max(0.02, T), dx, flat: l.flat * (1 - Math.pow(tb, 1.4)) * (1 - 0.5 * ts), knuckle: l.knuckle ?? 0 };
}

/** Meia seção (z ≥ 0) da estação: oito pontos da quilha à borda do convés. */
function section(s: Station): V3[] {
  const { w, wd, h, T, flat } = s;
  const shift = (y: number) => s.dx * Math.pow(Math.max(0, (y + T) / (h + T)), 1.6);
  const p = (z: number, y: number): V3 => [s.x + shift(y), y, z];
  const top = w + (wd - w) * 0.6;
  return [
    p(0, -T),
    p(w * flat * 0.85, -T * (0.98 - 0.08 * (1 - flat))),
    p(w * (0.62 + 0.3 * flat), -T * (0.55 + 0.25 * flat)),
    p(w * 0.975, -T * 0.28),
    p(w, 0),
    p(w + (wd - w) * (BOOT_H / h), BOOT_H),
    p(top + s.knuckle * Math.max(w, wd) * 0.07, h * 0.6),
    p(wd, h),
  ];
}

const ROWS = 7;
/** faixas de cor: 0–3 obras vivas, 4 linha d'água, 5–6 costado */
const BAND_OF = [0, 0, 0, 0, 1, 2, 2];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
};

/** Junta triângulos (posição e normal por vértice) numa geometria não indexada. */
class TriSink {
  pos: number[] = [];
  nor: number[] = [];
  tri(a: V3, b: V3, c: V3, na?: V3, nb?: V3, nc?: V3): void {
    const fn = cross(sub(b, a), sub(c, a));
    if (Math.hypot(fn[0], fn[1], fn[2]) < 1e-10) return;
    const f = norm(fn);
    this.pos.push(...a, ...b, ...c);
    this.nor.push(...(na ?? f), ...(nb ?? f), ...(nc ?? f));
  }
  /** Triângulo com a face virada para `want` (inverte a ordem se preciso). */
  facing(a: V3, b: V3, c: V3, want: V3): void {
    const fn = cross(sub(b, a), sub(c, a));
    if (fn[0] * want[0] + fn[1] * want[1] + fn[2] * want[2] < 0) this.tri(a, c, b);
    else this.tri(a, b, c);
  }
  geo(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    return g;
  }
}

export interface HullPaint {
  topside: string;
  deck: string;
  antifoul?: string;
  boot?: string;
  /** borda falsa (amurada) sobre a borda do convés: altura, cor e trecho em x */
  bulwark?: { h: number; color: string; from?: number; to?: number };
}

/**
 * Casco a partir das linhas: obras vivas, faixa da linha d'água, costado (liso entre estações, quina viva na borda e
 * na quina furtiva), convés, painel de popa e amurada. Tudo na camada do corpo.
 */
export function shipHull(b: PartBuilder, lines: Lines, paintOf: HullPaint): HullShape {
  const st = stations(lines);
  const secs = st.map(section);
  const n = st.length;
  const hardRow = (r: number) => r === 6 && (lines.knuckle ?? 0) > 0;
  // normais por vértice: soma das normais das faces vizinhas; nas linhas de quina viva, uma soma para cima e outra para baixo
  const up: V3[][] = secs.map(() => Array.from({ length: ROWS + 1 }, (): V3 => [0, 0, 0]));
  const down: V3[][] = secs.map(() => Array.from({ length: ROWS + 1 }, (): V3 => [0, 0, 0]));
  const quadN = (i: number, r: number): V3 => {
    const A = secs[i]![r]!;
    const B = secs[i + 1]![r]!;
    const C = secs[i + 1]![r + 1]!;
    const D = secs[i]![r + 1]!;
    return cross(sub(C, A), sub(D, B));
  };
  for (let i = 0; i < n - 1; i++)
    for (let r = 0; r < ROWS; r++) {
      const f = quadN(i, r);
      for (const k of [i, i + 1]) {
        up[k]![r] = add3(up[k]![r]!, f);
        down[k]![r + 1] = add3(down[k]![r + 1]!, f);
      }
    }
  const vn = (i: number, r: number, side: 'up' | 'down'): V3 => {
    if (hardRow(r) || r === ROWS) return norm(side === 'up' ? up[i]![r]! : down[i]![r]!);
    return norm(add3(up[i]![r]!, down[i]![r]!));
  };
  const sinks = [new TriSink(), new TriSink(), new TriSink()];
  const mirror = (v: V3): V3 => [v[0], v[1], -v[2]];
  for (let i = 0; i < n - 1; i++)
    for (let r = 0; r < ROWS; r++) {
      const s = sinks[BAND_OF[r]!]!;
      const A = secs[i]![r]!;
      const B = secs[i + 1]![r]!;
      const C = secs[i + 1]![r + 1]!;
      const D = secs[i]![r + 1]!;
      const nA = vn(i, r, 'up');
      const nB = vn(i + 1, r, 'up');
      const nC = vn(i + 1, r + 1, 'down');
      const nD = vn(i, r + 1, 'down');
      s.tri(A, B, C, nA, nB, nC);
      s.tri(A, C, D, nA, nC, nD);
      // bordo de bombordo: espelho em z, ordem invertida
      s.tri(mirror(A), mirror(C), mirror(B), mirror(nA), mirror(nC), mirror(nB));
      s.tri(mirror(A), mirror(D), mirror(C), mirror(nA), mirror(nD), mirror(nC));
    }
  const colors = [paintOf.antifoul ?? ANTIFOUL, paintOf.boot ?? BOOT, hullPaint(paintOf.topside)];
  sinks.forEach((s, k) => {
    const g = s.geo();
    if (g) b.add(g, colors[k]!);
  });
  // convés: faixa entre as bordas, estação a estação; painel de popa e, se a proa não fecha, a frente
  const deck = new TriSink();
  const UP: V3 = [0, 1, 0];
  for (let i = 0; i < n - 1; i++) {
    const a = secs[i]![ROWS]!;
    const c = secs[i + 1]![ROWS]!;
    deck.facing(mirror(a), a, c, UP);
    deck.facing(mirror(a), c, mirror(c), UP);
  }
  const caps = new TriSink();
  for (const [i, want] of [
    [0, [-1, 0, 0]],
    [n - 1, [1, 0, 0]],
  ] as const) {
    const s = secs[i]!;
    const st0 = st[i]!;
    if (st0.w < 1e-3 && st0.wd < 1e-3) continue;
    const c: V3 = [st0.x + st0.dx * 0.4, (st0.h - st0.T) / 2, 0];
    for (let r = 0; r < ROWS; r++) {
      caps.facing(c, s[r]!, s[r + 1]!, want as V3);
      caps.facing(c, mirror(s[r]!), mirror(s[r + 1]!), want as V3);
    }
    // fecha o painel de bordo a bordo, sob a borda do convés (23/12: ficava um triângulo aberto na popa)
    caps.facing(c, s[ROWS]!, mirror(s[ROWS]!), want as V3);
  }
  const dg = deck.geo();
  if (dg) b.add(dg, deckPaint(paintOf.deck));
  const cg = caps.geo();
  if (cg) b.add(cg, hullPaint(paintOf.topside));
  // amurada: parede fina sobre a borda do convés (face de fora e de dentro) e o topo
  if (paintOf.bulwark) {
    const { h: bh, color, from = -Infinity, to = Infinity } = paintOf.bulwark;
    const wall = new TriSink();
    for (let i = 0; i < n - 1; i++) {
      const s0 = st[i]!;
      const s1 = st[i + 1]!;
      if (s1.x < from || s0.x > to) continue;
      const e0 = secs[i]![ROWS]!;
      const e1 = secs[i + 1]![ROWS]!;
      const t0: V3 = [e0[0] + s0.dx * 0.04, e0[1] + bh, e0[2] * 0.985];
      const t1: V3 = [e1[0] + s1.dx * 0.04, e1[1] + bh, e1[2] * 0.985];
      const in0: V3 = [e0[0], e0[1], Math.max(0, e0[2] - 0.018)];
      const in1: V3 = [e1[0], e1[1], Math.max(0, e1[2] - 0.018)];
      const ti0: V3 = [t0[0], t0[1], Math.max(0, t0[2] - 0.018)];
      const ti1: V3 = [t1[0], t1[1], Math.max(0, t1[2] - 0.018)];
      for (const m of [false, true]) {
        const f = (v: V3) => (m ? mirror(v) : v);
        const out: V3 = [0, 0, m ? -1 : 1];
        const inn: V3 = [0, 0, m ? 1 : -1];
        wall.facing(f(e0), f(e1), f(t1), out);
        wall.facing(f(e0), f(t1), f(t0), out);
        wall.facing(f(in0), f(ti1), f(in1), inn);
        wall.facing(f(in0), f(ti0), f(ti1), inn);
        wall.facing(f(t0), f(t1), f(ti1), UP);
        wall.facing(f(t0), f(ti1), f(ti0), UP);
      }
    }
    const wg = wall.geo();
    if (wg) b.add(wg, hullPaint(color));
  }
  const at = (x: number): Station => {
    if (x <= st[0]!.x) return st[0]!;
    for (let i = 0; i < n - 1; i++) {
      const a = st[i]!;
      const c = st[i + 1]!;
      if (x <= c.x) {
        const t = (x - a.x) / (c.x - a.x || 1);
        return { ...a, w: a.w + (c.w - a.w) * t, wd: a.wd + (c.wd - a.wd) * t, h: a.h + (c.h - a.h) * t, dx: a.dx + (c.dx - a.dx) * t };
      }
    }
    return st[n - 1]!;
  };
  const last = st[n - 1]!;
  return {
    L: lines.L,
    B: lines.B,
    stations: st,
    deckY: (x) => at(x).h,
    beam: (x) => at(x).wd,
    sideZ: (x, y) => {
      const s = at(x);
      const t = Math.min(1, Math.max(0, y / s.h));
      // a quina furtiva leva o costado um pouco para fora a 60% da altura
      const k = s.knuckle * Math.max(s.w, s.wd) * 0.07 * (t < 0.6 ? t / 0.6 : (1 - t) / 0.4);
      return s.w + (s.wd - s.w) * t + k;
    },
    bowX: last.x + last.dx,
    sternX: st[0]!.x + st[0]!.dx,
  };
}

/**
 * Corpo de revolução ao longo de x (casco de submarino, bulbo de proa, cúpulas): `profile` = [x, raio] de trás para a
 * frente; `squash` achata a seção na vertical (casco de pressão com o convés plano por cima).
 */
export function hullLathe(b: PartBuilder, profile: [number, number][], color: string, pos: V3 = [0, 0, 0], seg = 14, squash = 1): void {
  const det = modelDetail();
  const n = det === 'cinematic' ? seg * 2 : det === 'ultra' ? Math.round(seg * 1.5) : seg;
  const g = new THREE.LatheGeometry(
    profile.map(([x, r]) => new THREE.Vector2(Math.max(0, r), x)),
    n,
  );
  g.rotateZ(-Math.PI / 2);
  b.add(g, color, { pos, scale: [1, squash, 1] });
}

/**
 * Perfil liso por pontos de controle (Catmull-Rom): devolve `[x, r]` com `k` passos por trecho (o casco do submarino
 * vem de seis ou sete pontos e fica liso no Ultra).
 */
export function smoothProfile(pts: [number, number][], k: number): [number, number][] {
  const det = modelDetail();
  const steps = det === 'cinematic' ? k * 2 : det === 'ultra' ? Math.round(k * 1.5) : k;
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b0: number, c: number, d: number) => 0.5 * (2 * b0 + (-a + c) * t + (2 * a - 5 * b0 + 4 * c - d) * t2 + (-a + 3 * b0 - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), Math.max(0, f(p0[1], p1[1], p2[1], p3[1]))]);
    }
  }
  out.push(pts[pts.length - 1]!);
  return out;
}

/**
 * Bloco de superestrutura com as quatro faces inclinadas (furtivo) ou retas: base `w0 × d0` e topo `w1 × d1`
 * (x × z), deslocado em x (`lean`, a frente da ponte que cai para trás).
 */
export function frustum(b: PartBuilder, x: number, y: number, z: number, w0: number, d0: number, w1: number, d1: number, h: number, color: string, lean = 0): void {
  const pts: V3[] = [];
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    pts.push([x + (sx * w0) / 2, y, z + (sz * d0) / 2]);
    pts.push([x + (sx * w1) / 2 + lean, y + h, z + (sz * d1) / 2]);
  }
  b.convex(pts, color);
}

/** Cabo ou vergôntea fina entre dois pontos. */
export function line(b: PartBuilder, p: V3, q: V3, color: string, r = 0.008, seg = 3): void {
  const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  const len = d.length();
  if (len < 1e-5) return;
  const geo = new THREE.CylinderGeometry(r, r, len, seg);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  b.add(geo, color, { pos: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], rot: [e.x, e.y, e.z] });
}

/**
 * Faixa pintada no costado (os dois bordos), colada ao casco: de `lo` a `hi` de altura, de x0 a x1. Com `fromDeck`, as
 * alturas contam para baixo a partir da borda do convés (acompanha o tosamento). Faixa da nação, número de costado,
 * faixa de vigias e aberturas do hangar.
 */
export function hullBand(b: PartBuilder, H: HullShape, x0: number, x1: number, lo: number, hi: number, color: string, fromDeck = false, steps = 0): void {
  const n = steps || Math.max(2, Math.ceil((x1 - x0) / 0.25));
  const sink = new TriSink();
  const pt = (x: number, y: number, side: number): V3 => {
    const yy = fromDeck ? H.deckY(x) - y : y;
    return [x, yy, side * (H.sideZ(x, yy) + 0.005)];
  };
  for (let i = 0; i < n; i++) {
    const xa = x0 + ((x1 - x0) * i) / n;
    const xb = x0 + ((x1 - x0) * (i + 1)) / n;
    for (const side of [1, -1]) {
      const want: V3 = [0, 0, side];
      const A = pt(xa, fromDeck ? hi : lo, side);
      const B = pt(xb, fromDeck ? hi : lo, side);
      const C = pt(xb, fromDeck ? lo : hi, side);
      const D = pt(xa, fromDeck ? lo : hi, side);
      sink.facing(A, B, C, want);
      sink.facing(A, C, D, want);
    }
  }
  const g = sink.geo();
  if (g) b.add(g, color);
}
