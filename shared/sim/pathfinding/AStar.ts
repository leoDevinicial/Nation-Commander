import type { Cell } from '../types.ts';
import type { Grid } from './Grid.ts';

const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/** Heap binário mínimo sobre índices de célula, ordenado por `f`. */
class MinHeap {
  private readonly items: number[] = [];
  constructor(private readonly f: Float64Array) {}

  get size(): number {
    return this.items.length;
  }

  push(v: number): void {
    const a = this.items;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.f[a[p]!]! <= this.f[a[i]!]!) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }

  pop(): number {
    const a = this.items;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.f[a[l]!]! < this.f[a[m]!]!) m = l;
        if (r < a.length && this.f[a[r]!]! < this.f[a[m]!]!) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }
    return top;
  }
}

export interface PathOptions {
  /** Limite de nós expandidos para proteger o orçamento de CPU. */
  maxExpanded?: number;
  /** Peso da estimativa: acima de 1, chega ao destino abrindo bem menos células, por um caminho pouco mais longo. */
  weight?: number;
}

/** Memória de trabalho reaproveitada entre buscas do mesmo tamanho (24/12: cada busca criava e zerava ~2 MB nos mapas grandes). */
interface Scratch {
  n: number;
  run: number;
  g: Float64Array;
  f: Float64Array;
  came: Int32Array;
  /** Busca em que a célula foi vista e em que foi fechada: valor de outra busca não conta. */
  seen: Uint32Array;
  closed: Uint32Array;
}
let scratch: Scratch | null = null;
function scratchFor(n: number): Scratch {
  if (!scratch || scratch.n !== n || scratch.run >= 0xfffffffe)
    scratch = { n, run: 0, g: new Float64Array(n), f: new Float64Array(n), came: new Int32Array(n), seen: new Uint32Array(n), closed: new Uint32Array(n) };
  scratch.run++;
  return scratch;
}

/**
 * Regiões ligadas da grade (0 = intransitável): duas células só têm caminho entre si se estiverem na mesma. Vale também
 * para o A* em diagonal, que exige as duas vizinhas livres.
 */
export function connectedRegions(grid: Grid): Int32Array {
  const w = grid.width;
  const label = new Int32Array(w * grid.height).fill(-1);
  const stack: number[] = [];
  let next = 0;
  const visit = (cx: number, cy: number, id: number) => {
    if (!grid.inBounds(cx, cy)) return;
    const i = cy * w + cx;
    if (label[i] !== -1) return;
    if (!grid.isPassable(cx, cy)) label[i] = 0;
    else {
      label[i] = id;
      stack.push(i);
    }
  };
  for (let i = 0; i < label.length; i++) {
    if (label[i] !== -1) continue;
    visit(i % w, Math.floor(i / w), next + 1);
    if (!stack.length) continue;
    next++;
    while (stack.length) {
      const c = stack.pop()!;
      const cx = c % w;
      const cy = (c - cx) / w;
      visit(cx + 1, cy, next);
      visit(cx - 1, cy, next);
      visit(cx, cy + 1, next);
      visit(cx, cy - 1, next);
    }
  }
  return label;
}

/**
 * A* em 8 direções sem cortar quinas de células bloqueadas.
 * Retorna a lista de células do início ao fim (inclusive), ou null se não houver caminho.
 */
export function findPath(grid: Grid, start: Cell, goal: Cell, opts: PathOptions = {}): Cell[] | null {
  if (!grid.inBounds(start.cx, start.cy) || !grid.isPassable(goal.cx, goal.cy)) return null;
  const maxExpanded = opts.maxExpanded ?? grid.width * grid.height;
  const w = 0.7 * (opts.weight ?? 1);
  const n = grid.width * grid.height;
  const { g, f, came, seen, closed, run } = scratchFor(n);
  const heap = new MinHeap(f);

  const startI = grid.index(start.cx, start.cy);
  const goalI = grid.index(goal.cx, goal.cy);
  const h = (cx: number, cy: number) => {
    const dx = Math.abs(cx - goal.cx);
    const dy = Math.abs(cy - goal.cy);
    // heurística octil com custo mínimo de terreno (estrada) para manter admissibilidade
    return w * (dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy));
  };

  seen[startI] = run;
  came[startI] = -1;
  g[startI] = 0;
  f[startI] = h(start.cx, start.cy);
  heap.push(startI);
  let expanded = 0;

  while (heap.size > 0) {
    const cur = heap.pop();
    if (closed[cur] === run) continue;
    if (cur === goalI) return reconstruct(grid, came, cur);
    closed[cur] = run;
    if (++expanded > maxExpanded) return null;

    const cx = cur % grid.width;
    const cy = (cur - cx) / grid.width;
    for (const [dx, dy, step] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!grid.isPassable(nx, ny)) continue;
      if (dx !== 0 && dy !== 0 && (!grid.isPassable(cx + dx, cy) || !grid.isPassable(cx, cy + dy))) continue;
      const ni = grid.index(nx, ny);
      if (closed[ni] === run) continue;
      const cost = g[cur]! + step * grid.pathCost(nx, ny);
      if (seen[ni] !== run || cost < g[ni]!) {
        seen[ni] = run;
        g[ni] = cost;
        f[ni] = cost + h(nx, ny);
        came[ni] = cur;
        heap.push(ni);
      }
    }
  }
  return null;
}

function reconstruct(grid: Grid, came: Int32Array, end: number): Cell[] {
  const out: Cell[] = [];
  let cur = end;
  while (cur !== -1) {
    const cx = cur % grid.width;
    out.push({ cx, cy: (cur - cx) / grid.width });
    cur = came[cur]!;
  }
  return out.reverse();
}
