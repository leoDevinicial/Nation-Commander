import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { rectGrid, type GroundRect } from '../game/render/rectGrid.ts';
import { PartBuilder, setModelDetail } from '../game/render/models/kit.ts';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

function rng(seed: number): () => number {
  let s = seed;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

describe('plantas embaixo de obras (27/12)', () => {
  it('a grade responde igual a perguntar a todos os retângulos', () => {
    const rnd = rng(3);
    const margin = 0.35;
    const rects: GroundRect[] = Array.from({ length: 140 }, () => {
      const x0 = Math.floor(rnd() * 42) * 2 - 2;
      const z0 = Math.floor(rnd() * 42) * 2 - 2;
      return { x0, z0, x1: x0 + 1 + rnd() * 6, z1: z0 + 1 + rnd() * 6 };
    });
    const under = rectGrid(rects, margin, 2, 40, 40);
    let hits = 0;
    for (let i = 0; i < 6000; i++) {
      const x = rnd() * 84 - 2;
      const z = rnd() * 84 - 2;
      const want = rects.some((r) => x > r.x0 - margin && x < r.x1 + margin && z > r.z0 - margin && z < r.z1 + margin);
      if (want) hits++;
      expect(under(x, z)).toBe(want);
    }
    expect(hits).toBeGreaterThan(500);
  });
});

describe('montagem de modelos (27/12)', () => {
  it('a peça sai igual à que o three.js abriria', () => {
    for (const make of [() => new THREE.CylinderGeometry(0.4, 0.5, 1, 9), () => new THREE.IcosahedronGeometry(1, 0), () => new THREE.BoxGeometry(1, 2, 3)]) {
      const src = make();
      const want = src.index ? src.toNonIndexed() : src.clone();
      const m = new THREE.Matrix4().compose(new THREE.Vector3(1, 2, 3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 1, 2)), new THREE.Vector3(1, 0.5, 2));
      want.applyMatrix4(m);
      const got = new PartBuilder().add(make(), '#336699', { pos: [1, 2, 3], rot: [0.3, 1, 2], scale: [1, 0.5, 2] }).build();
      expect(got.getAttribute('position').array).toEqual(want.getAttribute('position').array);
      expect(got.getAttribute('normal').array).toEqual(want.getAttribute('normal').array);
    }
  });

  it('a caixa de aresta redonda é a do three.js, vértice por vértice', () => {
    for (const [detail, seg, cap, k] of [
      ['cinematic', 2, 0.09, 0.26],
      ['ultra', 1, 0.06, 0.18],
    ] as const) {
      setModelDetail(detail);
      for (const [w, h, d] of [[1, 2, 3], [0.1, 0.4, 0.2], [2.6, 0.09, 1.1]] as const) {
        const want = new RoundedBoxGeometry(w, h, d, seg, Math.min(cap, Math.min(w, h, d) * k));
        const got = new PartBuilder().box(w, h, d, '#888888', [0, 0, 0]).build();
        expect(got.getAttribute('position').array).toEqual(want.getAttribute('position').array);
        expect(got.getAttribute('normal').count).toBe(want.getAttribute('normal').count);
        got.getAttribute('normal').array.forEach((v, j) => expect(v).toBeCloseTo(want.getAttribute('normal').array[j]!, 6));
      }
    }
    setModelDetail('standard');
  });
});
