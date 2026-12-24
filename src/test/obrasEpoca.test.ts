import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FlatWires } from '../game/render/WireLayer.ts';
import { PartBuilder } from '../game/render/models/kit.ts';
import { BURY, epochDerrick, epochTunnelPortal } from '../game/render/models/epochWorks.ts';

vi.hoisted(() => {
  const ctx: unknown = new Proxy({}, { get: (_t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
});

const { RoadLayer } = await import('../game/render/RoadLayer.ts');

/** Estrada reta em x pela linha 3, com túnel nas células 5 e 6, numa encosta inclinada de lado. */
function road(epoch: boolean, tunnel = true) {
  const W = 12;
  const cells = new Set(Array.from({ length: 8 }, (_, k) => 3 * W + 2 + k));
  const layer = new RoadLayer(2, W, 8, (_x, z) => z * 0.2, 1, epoch);
  layer.set(cells, (i) => cells.has(i), new Set(), new Set(tunnel ? [3 * W + 5, 3 * W + 6] : []));
  return layer.mesh.geometry;
}

describe('Obras de 1914', () => {
  it('a boca de túnel é leve, fecha o vão e tem a base enterrada', () => {
    const b = new PartBuilder();
    epochTunnelPortal(b, 0, 0, 1, 0);
    const g = b.build();
    g.computeBoundingBox();
    const box = g.boundingBox!;
    expect(g.getAttribute('position').count / 3).toBeLessThan(900);
    expect(box.min.y).toBeLessThanOrEqual(-BURY + 0.01);
    expect(box.max.y).toBeLessThan(1.9);
    // entra na montanha (+x) e quase não avança sobre a pista
    expect(box.max.x).toBeGreaterThan(1.5);
    expect(box.min.x).toBeGreaterThan(-0.3);
  });

  it('os dois portais ficam retos na encosta, no modo e no jogo normal', () => {
    for (const epoch of [true, false]) {
      const p = road(epoch).getAttribute('position');
      // topo das duas metades (de um lado e do outro da pista) na mesma altura, apesar do chão inclinado
      const top = (from: number, to: number, x0: number, x1: number) => {
        let y = -Infinity;
        for (let i = 0; i < p.count; i++) if (p.getZ(i) >= from && p.getZ(i) <= to && p.getX(i) > x0 && p.getX(i) < x1) y = Math.max(y, p.getY(i));
        return y;
      };
      expect(top(5.9, 6.6, 9.8, 10.4)).toBeCloseTo(top(7.4, 8.1, 9.8, 10.4), 2);
    }
  });

  it('o guindaste de madeira gira pela lança, como o de hoje', () => {
    const m = new THREE.MeshBasicMaterial();
    const g = epochDerrick(4, 3, m, m);
    expect(g.userData.jib).toBeInstanceOf(THREE.Group);
    expect((g.userData.jib as THREE.Group).children.length).toBeGreaterThan(3);
  });
});

describe('Arame pisado', () => {
  it('deita, fica um tempo no chão e some', () => {
    const scene = new THREE.Scene();
    const flat = new FlatWires();
    flat.add(scene, new THREE.Group(), new THREE.Vector3(1, 0.5, 2), 1);
    expect(scene.children).toHaveLength(1);
    flat.update(1);
    expect(scene.children[0]!.scale.y).toBeCloseTo(0.14, 2);
    flat.update(20);
    expect(scene.children).toHaveLength(1);
    flat.update(30);
    expect(scene.children).toHaveLength(0);
  });
});
