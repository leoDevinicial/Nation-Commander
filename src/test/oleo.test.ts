import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { OIL_HALO, mergeOilPools, oilOutline, oilPoolGeometry, oilPoolMaterial } from '../game/render/oilPool.ts';

/** Poça de petróleo das jazidas (2.0.8, `render/oilPool.ts`): só visual. */
describe('poça de petróleo', () => {
  const flat = () => 0;
  const spec = { x: 10, z: -4, r: 0.95, h: 0.028, seed: 3.7 };

  it('o contorno é assimétrico e muda com a semente', () => {
    const k = oilOutline(spec.seed);
    const rs = Array.from({ length: 64 }, (_, i) => k((i / 64) * Math.PI * 2));
    expect(Math.max(...rs) / Math.min(...rs)).toBeGreaterThan(1.15);
    const other = oilOutline(spec.seed + 4.2);
    expect(rs.some((r, i) => Math.abs(r - other((i / 64) * Math.PI * 2)) > 0.05)).toBe(true);
  });

  it('a espessura vai do fundo (grosso) à película (quase nada), e o fundo fica fora do centro', () => {
    const g = oilPoolGeometry(spec, flat, 48);
    const th = g.attributes.aThick!.array as Float32Array;
    const pos = g.attributes.position!.array as Float32Array;
    for (const t of th) expect(t >= 0 && t <= 1).toBe(true);
    // vértice 0 = ponto mais fundo; o último anel = fim da película
    expect(th[0]).toBeGreaterThan(0.9);
    const last = th.slice(th.length - 48);
    expect(Math.max(...last)).toBeLessThan(0.02);
    const off = Math.hypot(pos[0]! - spec.x, pos[2]! - spec.z);
    expect(off).toBeGreaterThan(spec.r * 0.1);
    // a película chega até HALO × raio (com o contorno)
    let far = 0;
    for (let i = 0; i < pos.length; i += 3) far = Math.max(far, Math.hypot(pos[i]! - spec.x, pos[i + 2]! - spec.z));
    expect(far).toBeGreaterThan(spec.r * (OIL_HALO - 0.1));
  });

  it('assenta no chão inclinado: cada vértice fica logo acima do chão e a normal acompanha o declive', () => {
    const slope = (x: number, z: number) => 0.3 * x + 0.1 * Math.sin(z * 3);
    const g = oilPoolGeometry(spec, slope, 48);
    const pos = g.attributes.position!.array as Float32Array;
    const nor = g.attributes.normal!.array as Float32Array;
    for (let i = 0; i < pos.length; i += 3) {
      const above = pos[i + 1]! - slope(pos[i]!, pos[i + 2]!);
      expect(above).toBeGreaterThanOrEqual(0.05 - 1e-4);
      expect(above).toBeLessThan(0.05 + spec.h + 1e-3);
    }
    // o declive em x puxa a normal para −x
    let nx = 0;
    for (let i = 0; i < nor.length; i += 3) nx += nor[i]!;
    expect(nx / (nor.length / 3)).toBeLessThan(-0.15);
  });

  it('a mesma semente dá a mesma poça', () => {
    const a = oilPoolGeometry(spec, flat, 32).attributes.position!.array;
    const b = oilPoolGeometry(spec, flat, 32).attributes.position!.array;
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it('as poças viram uma malha só, com um material para todas', () => {
    const parts = [oilPoolGeometry(spec, flat, 48), oilPoolGeometry({ ...spec, x: 30, seed: 9, thick: 0.6 }, flat, 24)];
    const verts = parts.reduce((s, p) => s + p.attributes.position!.count, 0);
    const idx = parts.reduce((s, p) => s + p.index!.count, 0);
    const g = mergeOilPools(parts)!;
    expect(g.attributes.position!.count).toBe(verts);
    expect(g.index!.count).toBe(idx);
    expect(g.attributes.aThick!.count).toBe(verts);
    expect(Math.max(...(g.index!.array as Uint32Array))).toBe(verts - 1);
    expect(mergeOilPools([])).toBeNull();
    // material físico (verniz e iridescência), programa separado com e sem movimento
    const m = oilPoolMaterial(true);
    expect(m).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect(m.clearcoat).toBeGreaterThan(0);
    expect(m.iridescence).toBeGreaterThan(0);
    expect(m.customProgramCacheKey()).not.toBe(oilPoolMaterial(false).customProgramCacheKey());
  });
});
