import { describe, expect, it } from 'vitest';
import { easeZoom, glide } from '../ui/epoch/MapSurface.ts';

describe('mapa da Grande Guerra: movimento', () => {
  it('a aproximação prende o ponto do cursor no mesmo lugar do mapa e chega ao fim', () => {
    const v = { x: 0.4, y: -0.2, k: 300 };
    const [sx, sy] = [210, -95];
    const [mx, my] = [v.x + sx / v.k, v.y + sy / v.k];
    let n = 0;
    while (easeZoom(v, 1200, sx, sy, 16)) {
      expect(v.x + sx / v.k).toBeCloseTo(mx, 9);
      expect(v.y + sy / v.k).toBeCloseTo(my, 9);
      expect(++n).toBeLessThan(60);
    }
    expect(v.k).toBe(1200);
  });

  it('o deslize para, e anda o mesmo tanto a 30 ou a 144 quadros por segundo', () => {
    const run = (dt: number) => {
      const v = { x: 0, y: 0, k: 100 };
      const g = { vx: 1.5, vy: 0 };
      let n = 0;
      while (glide(v, g, dt)) expect(++n).toBeLessThan(1000);
      return v.x;
    };
    expect(run(33)).toBeLessThan(0);
    expect(run(33)).toBeCloseTo(run(7), 1);
  });
});
