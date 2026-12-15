import type { Terrain, TerrainDef } from './config.ts';
import { inSpring, springGap } from './spring.ts';
import type { MapData } from './types.ts';

/** 16 direções (as 8 vizinhas e os saltos de cavalo): a medida fica a ~3% da reta em qualquer ângulo, perto do andar real
 * das tropas (o caminho do A* é suavizado em linha reta, `Grid.lineWalkable`). */
const STEPS: readonly (readonly [number, number])[] = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
  [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2],
];

/**
 * Custo do caminho mais barato (Dijkstra, 16 direções sem cortar quina, custo do terreno como o A*) do ponto de partida
 * de cada nação até a faixa de captura da Fonte Central. Usado no teste e no script de justiça (`scripts/fonte-justica.ts`).
 */
export function springPathCosts(map: MapData, def: (t: Terrain) => TerrainDef, reach = 4): number[] {
  const site = map.spring;
  if (!site) return [];
  const W = map.width;
  const H = map.height;
  const pass = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && def(map.terrain[y * W + x]!).passable && !inSpring(site, x, y);
  return map.spawns.map((sp) => {
    const dist = new Float64Array(W * H).fill(Infinity);
    const start = sp.cy * W + sp.cx;
    dist[start] = 0;
    // fila de prioridade simples (heap binário)
    const heap: [number, number][] = [[0, start]];
    const push = (d: number, i: number) => {
      heap.push([d, i]);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heap[p]![0] <= heap[k]![0]) break;
        [heap[p], heap[k]] = [heap[k]!, heap[p]!];
        k = p;
      }
    };
    const pop = (): [number, number] => {
      const top = heap[0]!;
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1;
          const r = l + 1;
          let m = k;
          if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l;
          if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k]!, heap[m]!];
          k = m;
        }
      }
      return top;
    };
    while (heap.length) {
      const [d, i] = pop();
      if (d > dist[i]!) continue;
      const x = i % W;
      const y = (i - x) / W;
      if (springGap(site, x + 0.5, y + 0.5) <= reach) return d;
      for (const [dx, dy] of STEPS) {
        const nx = x + dx;
        const ny = y + dy;
        if (!pass(nx, ny)) continue;
        // passo longo (cavalo) ou diagonal: as células cortadas pelo meio também precisam ser transitáveis
        if (Math.abs(dx) + Math.abs(dy) > 1 && (!pass(x + Math.sign(dx), y) || !pass(x, y + Math.sign(dy)) || !pass(x + dx - Math.sign(dx), y + dy - Math.sign(dy)))) continue;
        const j = ny * W + nx;
        // custo médio das células de partida e chegada pelo comprimento do passo
        const c = ((def(map.terrain[i]!).pathCost + def(map.terrain[j]!).pathCost) / 2) * Math.hypot(dx, dy);
        if (d + c < dist[j]!) {
          dist[j] = d + c;
          push(d + c, j);
        }
      }
    }
    return Infinity;
  });
}
