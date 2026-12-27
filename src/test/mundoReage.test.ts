import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { BuildingSnapshot } from '../../shared/sim/snapshot.ts';
import { CitizenLayer } from '../game/render/CitizenLayer.ts';
import { CityTraffic } from '../game/render/CityTraffic.ts';
import { unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { Pennant } from '../game/render/pennant.ts';

/** O mundo que reage (27/12, `docs/DIARIO_DA_PARTIDA.md`): só visual. */
describe('o mundo reage', () => {
  it('sem comida, os ociosos fazem fila diante do centro de comando; com comida, a fila acaba', () => {
    const W = 40;
    const l = new CitizenLayer({ width: W, height: W, cellSize: 1, terrain: new Array(W * W).fill(0) }, 0, () => 0);
    const hq = { id: 1, type: 'hq', owner: 0, cx: 14, cy: 14, hp: 100, maxHp: 100, progress: 1, level: 1, spec: null, queue: [], rally: null, workers: 0 } as unknown as BuildingSnapshot;
    const run = (s: number) => {
      for (let t = 0; t < s; t += 0.1) l.update(0.1);
    };
    /** Quantos estão a um passo de outro, na mesma linha. */
    const lined = () => {
      const v = l.visible();
      return v.filter((a) => v.some((b) => a.id !== b.id && Math.min(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) < 0.2 && Math.hypot(a.x - b.x, a.y - b.y) < 0.75)).length;
    };
    l.sync([hq], [hq], 8);
    run(40);
    const loose = lined();
    l.crisis = true;
    run(60);
    expect(lined()).toBeGreaterThanOrEqual(7);
    expect(loose).toBeLessThan(6);
    l.crisis = false;
    run(60);
    expect(lined()).toBeLessThan(6);
  });

  it('a rua se esvazia perto do combate e volta a ter carros depois', () => {
    const roads = new Set(Array.from({ length: 30 }, (_, i) => 40 + i));
    const t = new CityTraffic(2, 40, 3, () => 0, 30);
    t.setRoads(roads, new Set());
    t.setActivity(60, 40, 30);
    const run = (s: number) => {
      for (let i = 0; i < s * 20; i++) t.update(0.05);
    };
    const cars = () => (t as unknown as { cars: { from: number }[] }).cars;
    run(20);
    const before = cars().length;
    expect(before).toBeGreaterThan(8);
    t.setDanger([{ x: 30, y: 3 }]);
    run(8);
    expect(cars().filter((c) => Math.hypot((c.from % 40) * 2 + 1 - 30, 0) < 18)).toHaveLength(0);
    t.setDanger([]);
    run(25);
    expect(cars().length).toBeGreaterThanOrEqual(before - 2);
  });

  it('flâmula assentada no casco, uma faixa por feito, sem travessa', () => {
    for (const type of ['tank', 'apc', 'artillery', 'mobile_aa', 'frigate'] as const) {
      const model = unitModel(type, 1);
      const p = new Pennant(unitModelKey(type, 1), model, 0, type === 'frigate');
      p.setFeats(2);
      p.setFeats(2);
      const flag = p.group.children[1]!;
      expect(flag.children).toHaveLength(3);
      p.setFeats(9);
      expect(flag.children).toHaveLength(5);
      const hull = new THREE.Box3().setFromBufferAttribute(model.hull.body.getAttribute('position') as THREE.BufferAttribute);
      const at = p.group.position;
      expect(at.x).toBeGreaterThan(hull.min.x);
      expect(at.x).toBeLessThan(hull.max.x);
      expect(at.y).toBeGreaterThanOrEqual(hull.min.y - 0.05);
      expect(at.y).toBeLessThan(hull.max.y);
    }
  });
});
