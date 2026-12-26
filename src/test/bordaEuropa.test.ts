import { describe, expect, it } from 'vitest';
import { generateMatchMap } from '../../shared/sim/matchMap.ts';
import { OUTER_EXT, outerGround, outerPoint } from '../game/render/europeGround.ts';

describe('além da borda do mapa Europa', () => {
  const map = generateMatchMap(77, { nations: 2, type: 'europe', countries: ['DEU', 'FRA'] });
  const [W, H] = [map.width * map.cellSize, map.height * map.cellSize];

  it('dentro do mapa e na borda, o ponto lido é o próprio ponto', () => {
    const o = { x: 0, z: 0, d: 0 };
    for (const [x, z] of [[0, 0], [W, 40], [30, H], [W / 2, H / 2]] as const) expect(outerPoint(x, z, W, H, o)).toEqual({ x, z, d: 0 });
    outerPoint(-90, H + 90, W, H, o);
    expect(o.x >= 0 && o.x <= W && o.z >= 0 && o.z <= H).toBe(true);
  });

  it('o chão de fora começa na altura e na cor exatas da borda, nos quatro lados, e vai até o horizonte', () => {
    const nx = map.width + 1;
    const nz = map.height + 1;
    const heights = Float32Array.from({ length: nx * nz }, (_, i) => Math.sin(i * 0.37) * 0.2);
    const colors = Float32Array.from({ length: nx * nz * 3 }, (_, i) => (i % 11) / 11);
    const g = outerGround(map, { nx, nz, step: map.cellSize, heights, colors, sand: new Float32Array(nx * nz) }, true);
    const p = g.getAttribute('position');
    const c = g.getAttribute('color');
    const sides = new Set<string>();
    let far = 0;
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getZ(i)];
      far = Math.max(far, -x, -z, x - W, z - H);
      const on = (x === 0 || x === W || z === 0 || z === H) && x >= 0 && x <= W && z >= 0 && z <= H;
      if (!on) continue;
      sides.add(x === 0 ? 'o' : x === W ? 'l' : z === 0 ? 'n' : 's');
      const k = Math.round(z / map.cellSize) * nx + Math.round(x / map.cellSize);
      expect(p.getY(i)).toBeCloseTo(heights[k]!, 4);
      expect(c.getX(i)).toBeCloseTo(colors[k * 3]!, 4);
    }
    expect(sides.size).toBe(4);
    expect(far).toBeCloseTo(OUTER_EXT, 3);
    expect(g.index!.count / 3).toBeLessThan(80_000);
  });
});
