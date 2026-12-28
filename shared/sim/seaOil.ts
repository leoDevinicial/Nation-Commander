import { Terrain } from './config.ts';
import type { Cell } from './types.ts';

/**
 * Campos de petróleo no mar (3.6.0, `docs/PETROLEO_NO_MAR_E_ENERGIA.md`): onde ficam. Só em mar aberto (longe da margem, com
 * espaço para os navios passarem em volta) e, de propósito, no meio do caminho entre duas nações: ninguém começa com um
 * campo dentro de casa. Tudo sai do terreno pronto, sem sorteio: a mesma semente dá os mesmos campos.
 */
export const SEA_OIL = {
  /** Corpo d'água mínimo (células): em lagoa não há disputa nem porto. */
  minWater: 260,
  /** Distância mínima até a terra (células) e da borda do mapa. */
  shore: 3,
  border: 5,
  /** Longe de qualquer Centro de Comando (fora do território inicial). */
  minHome: 17,
  /** Entre dois campos. */
  apart: 11,
} as const;

/** Para cada célula de um mar grande, a distância até a terra (0 = terra, lagoa ou perto da borda). */
export function openSea(terrain: ArrayLike<Terrain>, w: number, h: number): Uint8Array {
  const water = (i: number) => terrain[i] === Terrain.Water;
  const big = new Uint8Array(w * h);
  const seen = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || !water(i)) continue;
    const body = [i];
    seen[i] = 1;
    for (let q = 0; q < body.length; q++) {
      const c = body[q]!;
      const x = c % w;
      for (const n of [x > 0 ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w]) {
        if (n < 0 || n >= w * h || seen[n] || !water(n)) continue;
        seen[n] = 1;
        body.push(n);
      }
    }
    if (body.length >= SEA_OIL.minWater) for (const c of body) big[c] = 1;
  }
  // distância até a terra, em duas passadas (inteira, pela maior das duas direções)
  const d = new Uint8Array(w * h);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 250 : d[y * w + x]!);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) d[y * w + x] = water(y * w + x) ? Math.min(249, Math.min(at(x - 1, y), at(x, y - 1), at(x - 1, y - 1), at(x + 1, y - 1)) + 1) : 0;
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) if (d[y * w + x]) d[y * w + x] = Math.min(d[y * w + x]!, Math.min(at(x + 1, y), at(x, y + 1), at(x + 1, y + 1), at(x - 1, y + 1)) + 1);
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    const y = (i - x) / w;
    if (!big[i] || x < SEA_OIL.border || y < SEA_OIL.border || x >= w - SEA_OIL.border - 1 || y >= h - SEA_OIL.border - 1) d[i] = 0;
  }
  return d;
}

/** O bloco 2×2 a partir da célula cabe no mar aberto? */
export const seaFits = (sea: Uint8Array, w: number, c: Cell): boolean => {
  const i = c.cy * w + c.cx;
  return c.cx >= 0 && c.cy >= 0 && c.cx < w - 1 && [i, i + 1, i + w, i + w + 1].every((k) => (sea[k] ?? 0) >= SEA_OIL.shore);
};

export const seaApart = (list: readonly Cell[], c: Cell, d: number = SEA_OIL.apart): boolean => list.every((o) => Math.hypot(o.cx - c.cx, o.cy - c.cy) >= d);

/** Distâncias do campo aos Centros de Comando, da menor para a maior. */
const homes = (spawns: readonly Cell[], c: Cell): number[] => spawns.map((s) => Math.hypot(s.cx - c.cx, s.cy - c.cy)).sort((a, b) => a - b);

/** Nota de um campo disputado: perto de duas nações quase por igual (menor é melhor). */
export function disputeScore(spawns: readonly Cell[], c: Cell): number {
  const [a = 0, b = a] = homes(spawns, c);
  return a < SEA_OIL.minHome ? Infinity : a + (b - a) * 1.6;
}

/**
 * Mapas simétricos: um campo por nação (dois nos mapas de mar, com o segundo fora da linha do primeiro), cada um a cópia
 * girada do outro, para ninguém ter o mar mais rico. `rot` gira a âncora de um bloco 2×2 para o setor `k`.
 */
export function symmetricSeaNodes(terrain: ArrayLike<Terrain>, size: number, spawns: readonly Cell[], rot: (c: Cell, k: number) => Cell, rings: number): Cell[] {
  const sea = openSea(terrain, size, size);
  const out: Cell[] = [];
  for (let r = 0; r < rings; r++) {
    let best: Cell[] | null = null;
    let bs = Infinity;
    for (let i = 0; i < size * size; i++) {
      if (sea[i]! < SEA_OIL.shore) continue;
      const c = { cx: i % size, cy: Math.floor(i / size) };
      const s = disputeScore(spawns, c);
      if (s >= bs) continue;
      const set = spawns.map((_, k) => rot(c, k));
      if (!set.every((o, k) => seaFits(sea, size, o) && seaApart(out, o) && seaApart(set.slice(0, k), o))) continue;
      bs = s;
      best = set;
    }
    if (!best) break;
    out.push(...best);
  }
  return out;
}

/** Mapa sem simetria (Europa): cada nação puxa um campo, o mais disputado ao alcance dela. */
export function sharedSeaNodes(terrain: ArrayLike<Terrain>, size: number, spawns: readonly Cell[]): Cell[] {
  const sea = openSea(terrain, size, size);
  const out: Cell[] = [];
  for (const sp of spawns) {
    let best: Cell | null = null;
    let bs = Infinity;
    for (let i = 0; i < size * size; i++) {
      if (sea[i]! < SEA_OIL.shore) continue;
      const c = { cx: i % size, cy: Math.floor(i / size) };
      const own = Math.hypot(sp.cx - c.cx, sp.cy - c.cy);
      const [near = 0, second = near] = homes(spawns, c);
      if (near < SEA_OIL.minHome) continue;
      const s = own + (second - near) * 0.5;
      if (s >= bs || !seaFits(sea, size, c) || !seaApart(out, c, SEA_OIL.apart * 1.5)) continue;
      bs = s;
      best = c;
    }
    if (best) out.push(best);
  }
  return out;
}
