import { describe, expect, it, vi } from 'vitest';

// a luz das luminárias pinta uma textura num canvas: no Node, um canvas de mentira que aceita tudo
vi.hoisted(() => {
  const ctx: unknown = new Proxy({}, { get: (_t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
});

const { RoadLayer } = await import('../game/render/RoadLayer.ts');

describe('Boca do túnel (24/12)', () => {
  it('fica reta na encosta, com a base enterrada', () => {
    // estrada reta em x pela linha 3, com túnel nas células 5 e 6, num chão inclinado de lado
    const W = 12;
    const cells = new Set(Array.from({ length: 8 }, (_, k) => 3 * W + 2 + k));
    const layer = new RoadLayer(2, W, 8, (_x, z) => z * 0.2, 1);
    layer.set(cells, (i) => cells.has(i), new Set(), new Set([3 * W + 5, 3 * W + 6]));
    const p = layer.mesh.geometry.getAttribute('position');
    const range = (z0: number, z1: number) => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < p.count; i++) {
        if (p.getZ(i) < z0 || p.getZ(i) > z1 || p.getX(i) < 9.8 || p.getX(i) > 10.4) continue;
        lo = Math.min(lo, p.getY(i));
        hi = Math.max(hi, p.getY(i));
      }
      return { lo, hi };
    };
    const a = range(5.9, 6.6);
    const b = range(7.4, 8.1);
    expect(a.hi).toBeCloseTo(b.hi, 2);
    expect(a.lo).toBeLessThan(6 * 0.2 - 0.05);
  });
});
