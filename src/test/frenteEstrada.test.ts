import { describe, expect, it } from 'vitest';
import { roadFacing, type FacingMap } from '../game/render/roadFacing.ts';

const [S, E, W, N] = [0, Math.PI / 2, -Math.PI / 2, Math.PI];
const map = (roads: [number, number][], taken: [number, number][] = []): FacingMap => {
  const r = new Set(roads.map(String));
  const t = new Set(taken.map(String));
  return { road: (x, y) => r.has(`${x},${y}`), taken: (x, y) => t.has(`${x},${y}`) };
};

describe('prédio de frente para a estrada', () => {
  // Centro de Comando 3×3 em (10..12, 10..12), estrada inicial de 4 células saindo do meio de cada lado
  it.each([
    ['sul', S, [11, 13], [0, 1]],
    ['leste', E, [13, 11], [1, 0]],
    ['oeste', W, [9, 11], [-1, 0]],
    ['norte', N, [11, 9], [0, -1]],
  ] as const)('estrada inicial ao %s', (_, turn, at, d) => {
    expect(roadFacing(map([0, 1, 2, 3].map((k) => [at[0] + d[0] * k, at[1] + d[1] * k])), 10, 10, 3)).toBe(turn);
  });

  it('sem estrada por perto, a frente fica para o sul', () => {
    expect(roadFacing(map([[40, 40]]), 10, 10, 3)).toBe(S);
  });

  it('armazém inicial: olha para a estrada que passa perto, não para a parede do vizinho', () => {
    const hq: [number, number][] = [];
    for (let y = 10; y < 13; y++) for (let x = 10; x < 13; x++) hq.push([x, y]);
    const road = [13, 14, 15, 16].map((y): [number, number] => [11, y]);
    expect(roadFacing(map(road, hq), 14, 10, 2)).toBe(S);
    expect(roadFacing(map([9, 8, 7, 6].map((y): [number, number] => [11, y]), hq), 14, 10, 2)).toBe(N);
  });

  it('prédio pronto só se vira quando uma estrada encosta e nenhuma chega pela frente', () => {
    expect(roadFacing(map([[15, 11]]), 10, 10, 3, S)).toBe(S); // passa ao longe
    expect(roadFacing(map([[13, 11]]), 10, 10, 3, S)).toBe(E); // encostou de lado
    expect(roadFacing(map([[13, 11], [10, 13]]), 10, 10, 3, S)).toBe(S); // já tem uma na frente
    expect(roadFacing(map([]), 10, 10, 3, E)).toBe(E); // a estrada foi demolida
  });
});
