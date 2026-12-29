/**
 * Cabeça das pessoas da abertura (29/12, `docs/AJUDANTE_DE_ORDENS.md`): lê o que `scripts/rostos/exportar.py` gravou, soma as expressões e
 * alisa a malha (Catmull-Clark, um nível). Não sabe nada de luz nem de atuação.
 */

export interface HeadData {
  points: number;
  /** Um vértice por (ponto, lugar na folha). */
  verts: number;
  quads: Uint16Array;
  pointOf: Uint16Array;
  uv: Uint16Array;
  teeth: Uint16Array;
  tongue: Uint16Array;
  shapes: Map<string, { at: Uint16Array; d: Int8Array; k: number }>;
}
export interface PersonData {
  rest: Float32Array;
  /** Quanto de luz do ambiente chega a cada ponto (0 a 255). */
  shade: Uint8Array;
  eyes: [number, number, number, number][];
  iris: { cor: number[]; borda: number[]; cansaco: number };
  hair?: { lots: HairLot[]; colors: Record<string, [string, string]>; root: Uint16Array; off: Int16Array; look: Uint8Array };
}
export interface HairLot {
  name: string;
  strands: number;
  points: number;
  /** Largura do fio (unidades da cabeça). */
  width: number;
  moves: boolean;
}

export function open(buf: ArrayBuffer): { head: Record<string, never>; body: number } {
  const n = new DataView(buf).getUint32(0, true);
  return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Record<string, never>, body: 4 + n };
}

export function readHead(buf: ArrayBuffer): HeadData {
  const { head, body } = open(buf);
  const h = head as unknown as { pontos: number; vertices: number; quads: number; dentes: number; lingua: number; formas: [string, number, number][] };
  let p = body;
  const u16 = (n: number): Uint16Array => {
    const a = new Uint16Array(buf.slice(p, p + n * 2));
    p += n * 2;
    return a;
  };
  const quads = u16(h.quads * 4);
  const pointOf = u16(h.vertices);
  const uv = u16(h.vertices * 2);
  const teeth = u16(h.dentes * 4);
  const tongue = u16(h.lingua * 4);
  const shapes: HeadData['shapes'] = new Map();
  for (const [name, n, k] of h.formas) {
    const at = u16(n);
    const d = new Int8Array(buf, p, n * 3);
    p += n * 3 + (n % 2);
    shapes.set(name, { at, d, k });
  }
  return { points: h.pontos, verts: h.vertices, quads, pointOf, uv, teeth, tongue, shapes };
}

const UNIT = 8192;
export function readPerson(buf: ArrayBuffer, points: number): PersonData {
  const { head, body } = open(buf);
  const h = head as unknown as { olhos: PersonData['eyes']; iris: PersonData['iris']; pelos?: HairLot[]; fios: Record<string, [string, string]> };
  const raw = new Int16Array(buf.slice(body, body + points * 6));
  const out: PersonData = { rest: Float32Array.from(raw, (v) => v / UNIT), shade: new Uint8Array(buf.slice(body + points * 6, body + points * 7)), eyes: h.olhos, iris: h.iris };
  if (h.pelos) {
    let p = body + points * 7 + (points % 2);
    const n = h.pelos.reduce((s, l) => s + l.strands, 0);
    const m = h.pelos.reduce((s, l) => s + l.strands * l.points, 0);
    const root = new Uint16Array(buf.slice(p, (p += n * 2)));
    const off = new Int16Array(buf.slice(p, (p += m * 6)));
    out.hair = { lots: h.pelos, colors: h.fios, root, off, look: new Uint8Array(buf.slice(p, p + n)) };
  }
  return out;
}

/** Uma superfície de quadriláteros alisada um nível: índices fixos, posições e normais refeitas a cada quadro. */
export class Smooth {
  readonly index: Uint32Array;
  readonly uv: Float32Array;
  readonly position: Float32Array;
  readonly normal: Float32Array;
  private readonly pts: Float32Array;
  private readonly nor: Float32Array;
  private readonly tris: Uint32Array;
  /** Ponto liso de cada vértice desenhado. */
  private readonly from: Uint32Array;
  private readonly edges: Uint32Array;
  /** Faces dos dois lados de cada aresta (a borda repete a mesma, com a marca em `open`). */
  private readonly sides: Uint32Array;
  private readonly open: Uint8Array;
  private readonly val: Uint8Array;
  private readonly rim: Uint8Array;

  constructor(
    private readonly points: number,
    /** Pontos de cada quadrilátero. */
    private readonly quads: Uint16Array,
    /** Vértice da folha de cada canto e a folha deles. */
    corner: Uint16Array,
    sheet: ArrayLike<number>,
  ) {
    const nq = quads.length / 4;
    const edgeOf = new Map<number, number>();
    const edges: number[] = [];
    const sides: number[] = [];
    const count: number[] = [];
    const qe = new Uint32Array(nq * 4);
    this.val = new Uint8Array(points);
    this.rim = new Uint8Array(points);
    for (let q = 0; q < nq; q++)
      for (let c = 0; c < 4; c++) {
        const a = quads[q * 4 + c]!;
        const b = quads[q * 4 + ((c + 1) % 4)]!;
        const key = a < b ? a * 65536 + b : b * 65536 + a;
        let e = edgeOf.get(key);
        if (e === undefined) {
          e = count.length;
          edgeOf.set(key, e);
          edges.push(a, b);
          sides.push(q, q);
          count.push(0);
          this.val[a]!++;
          this.val[b]!++;
        } else sides[e * 2 + 1] = q;
        count[e]!++;
        qe[q * 4 + c] = e;
      }
    this.edges = Uint32Array.from(edges);
    this.sides = Uint32Array.from(sides);
    this.open = Uint8Array.from(count, (n) => (n === 1 ? 1 : 0));
    this.open.forEach((o, e) => {
      if (o) this.rim[edges[e * 2]!] = this.rim[edges[e * 2 + 1]!] = 1;
    });
    const ne = count.length;
    const fine = points + ne + nq;
    this.pts = new Float32Array(fine * 3);
    this.nor = new Float32Array(fine * 3);
    // vértices desenhados: o ponto liso mais o lugar na folha
    const seen = new Map<string, number>();
    const from: number[] = [];
    const uv: number[] = [];
    const vert = (p: number, u: number, v: number): number => {
      const key = `${p}|${u.toFixed(5)}|${v.toFixed(5)}`;
      let i = seen.get(key);
      if (i === undefined) {
        i = from.length;
        seen.set(key, i);
        from.push(p);
        uv.push(u, v);
      }
      return i;
    };
    const index: number[] = [];
    const tris: number[] = [];
    for (let q = 0; q < nq; q++) {
      const U = [0, 1, 2, 3].map((c) => sheet[corner[q * 4 + c]! * 2]!);
      const W = [0, 1, 2, 3].map((c) => sheet[corner[q * 4 + c]! * 2 + 1]!);
      const mid = (a: number[]): number => (a[0]! + a[1]! + a[2]! + a[3]!) / 4;
      const f = points + ne + q;
      for (let c = 0; c < 4; c++) {
        const n = (c + 1) % 4;
        const l = (c + 3) % 4;
        const p = [quads[q * 4 + c]!, points + qe[q * 4 + c]!, f, points + qe[q * 4 + l]!];
        const uu = [U[c]!, (U[c]! + U[n]!) / 2, mid(U), (U[c]! + U[l]!) / 2];
        const vv = [W[c]!, (W[c]! + W[n]!) / 2, mid(W), (W[c]! + W[l]!) / 2];
        const v = p.map((x, i) => vert(x, uu[i]!, vv[i]!));
        index.push(v[0]!, v[1]!, v[2]!, v[0]!, v[2]!, v[3]!);
        tris.push(p[0]!, p[1]!, p[2]!, p[0]!, p[2]!, p[3]!);
      }
    }
    this.index = Uint32Array.from(index);
    this.tris = Uint32Array.from(tris);
    this.from = Uint32Array.from(from);
    this.uv = Float32Array.from(uv);
    this.position = new Float32Array(from.length * 3);
    this.normal = new Float32Array(from.length * 3);
  }

  /** Leva um valor por ponto da malha crua aos vértices desenhados. */
  spread(value: ArrayLike<number>): Float32Array {
    const { points, edges, open, quads } = this;
    return Float32Array.from(this.from, (p) => {
      if (p < points) return value[p]!;
      if (p < points + open.length) return (value[edges[(p - points) * 2]!]! + value[edges[(p - points) * 2 + 1]!]!) / 2;
      const q = (p - points - open.length) * 4;
      return (value[quads[q]!]! + value[quads[q + 1]!]! + value[quads[q + 2]!]! + value[quads[q + 3]!]!) / 4;
    });
  }

  /** `src`: posição de cada ponto da malha crua. */
  update(src: Float32Array): void {
    const { pts, nor, quads, edges, sides, open, val, rim, points, tris, from, position, normal } = this;
    const nq = quads.length / 4;
    const ne = open.length;
    const E = points * 3;
    const Q = (points + ne) * 3;
    for (let q = 0; q < nq; q++) {
      const a = quads[q * 4]! * 3;
      const b = quads[q * 4 + 1]! * 3;
      const c = quads[q * 4 + 2]! * 3;
      const d = quads[q * 4 + 3]! * 3;
      const o = Q + q * 3;
      for (let k = 0; k < 3; k++) pts[o + k] = (src[a + k]! + src[b + k]! + src[c + k]! + src[d + k]!) / 4;
    }
    // ponto velho: (F + 2R + (n − 3)P) / n, somado pelas arestas e faces em volta
    pts.fill(0, 0, E);
    for (let e = 0; e < ne; e++) {
      const a = edges[e * 2]!;
      const b = edges[e * 2 + 1]!;
      const o = E + e * 3;
      const f = Q + sides[e * 2]! * 3;
      const g = Q + sides[e * 2 + 1]! * 3;
      const edge = open[e];
      const na = val[a]!;
      const nb = val[b]!;
      for (let k = 0; k < 3; k++) {
        const pa = src[a * 3 + k]!;
        const pb = src[b * 3 + k]!;
        const m = (pa + pb) / 2;
        const ff = (pts[f + k]! + pts[g + k]!) / 2;
        pts[o + k] = edge ? m : (m + ff) / 2;
        // cada face entra por duas arestas do ponto: metade em cada
        if (!rim[a]) pts[a * 3 + k]! += (ff + 2 * m) / (na * na);
        else if (edge) pts[a * 3 + k]! += m / 4;
        if (!rim[b]) pts[b * 3 + k]! += (ff + 2 * m) / (nb * nb);
        else if (edge) pts[b * 3 + k]! += m / 4;
      }
    }
    for (let p = 0; p < points; p++) {
      const n = val[p]!;
      if (!n) continue;
      const w = rim[p] ? 0.5 : (n - 3) / n;
      for (let k = 0; k < 3; k++) pts[p * 3 + k]! += w * src[p * 3 + k]!;
    }
    nor.fill(0);
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i]! * 3;
      const b = tris[i + 1]! * 3;
      const c = tris[i + 2]! * 3;
      const ax = pts[a]!, ay = pts[a + 1]!, az = pts[a + 2]!; // prettier-ignore
      const ux = pts[b]! - ax, uy = pts[b + 1]! - ay, uz = pts[b + 2]! - az; // prettier-ignore
      const vx = pts[c]! - ax, vy = pts[c + 1]! - ay, vz = pts[c + 2]! - az; // prettier-ignore
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; // prettier-ignore
      nor[a]! += x;
      nor[a + 1]! += y;
      nor[a + 2]! += z; // prettier-ignore
      nor[b]! += x;
      nor[b + 1]! += y;
      nor[b + 2]! += z; // prettier-ignore
      nor[c]! += x;
      nor[c + 1]! += y;
      nor[c + 2]! += z; // prettier-ignore
    }
    for (let i = 0; i < from.length; i++) {
      const p = from[i]! * 3;
      const o = i * 3;
      const l = 1 / (Math.hypot(nor[p]!, nor[p + 1]!, nor[p + 2]!) || 1);
      for (let k = 0; k < 3; k++) {
        position[o + k] = pts[p + k]!;
        normal[o + k] = nor[p + k]! * l;
      }
    }
  }
}

/** Soma as expressões pedidas ao rosto em repouso. */
export function express(data: HeadData, rest: Float32Array, weights: Readonly<Record<string, number>>, out: Float32Array): void {
  out.set(rest);
  for (const name in weights) {
    const w = weights[name]!;
    const s = data.shapes.get(name);
    if (!s || Math.abs(w) < 0.002) continue;
    const { at, d } = s;
    const k = s.k * w;
    for (let i = 0; i < at.length; i++) {
      const p = at[i]! * 3;
      out[p]! += d[i * 3]! * k;
      out[p + 1]! += d[i * 3 + 1]! * k;
      out[p + 2]! += d[i * 3 + 2]! * k;
    }
  }
}
