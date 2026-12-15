import { setModelDetail } from '../game/render/models/kit.ts';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Terrain } from '../../shared/sim/config.ts';
import { generateMatchMap } from '../../shared/sim/matchMap.ts';
import { OIL_CLEAR, desertDecor, oasisWeights } from '../game/render/desertScape.ts';

/** Paisagem do mapa Deserto (16/12, 1.8.41, `render/desertScape.ts`): só visual. */
describe('paisagem do deserto', () => {
  const map = generateMatchMap(7, { nations: 2, type: 'desert' });

  it('o oásis verdeja na floresta, no solo fértil e na beira da água, e o resto fica seco', () => {
    const w = oasisWeights(map);
    let dry = 0;
    map.terrain.forEach((t, i) => {
      if (t === Terrain.Forest) expect(w[i * 4]).toBe(255);
      if (t === Terrain.Plains && w[i * 4] === 0) dry++;
    });
    expect(dry).toBeGreaterThan(map.terrain.filter((t) => t === Terrain.Plains).length * 0.6);
  });

  it('tamareiras e figueiras nos oásis, olival e vegetação seca esparsa, tudo registrado para sumir sob construções', () => {
    const tracked: number[] = [];
    const disposables: { dispose: () => void }[] = [];
    const g = desertDecor(map, 'high', () => 0, (mesh, items) => tracked.push(items.length, mesh.count), disposables);
    const meshes = g.children as THREE.InstancedMesh[];
    expect(meshes.length).toBeGreaterThanOrEqual(5);
    expect(tracked.length).toBe(meshes.length * 2);
    const forest = map.terrain.filter((t) => t === Terrain.Forest).length;
    const palms = meshes.filter((m) => m.name === 'palm').reduce((n, m) => n + m.count, 0);
    // (1.8.43) parte do palmeiral virou figueira
    expect(palms).toBeGreaterThanOrEqual(forest * 1.8);
    const total = meshes.reduce((n, m) => n + m.count, 0);
    expect(total).toBeLessThan(map.width * map.height * 0.4);
    for (const d of disposables) d.dispose();
  });
  it('vegetação leve em qualquer detalhe e dividida em blocos para o recorte pela câmera (1.8.45)', () => {
    const tris = (detail: 'standard' | 'cinematic'): number => {
      setModelDetail(detail);
      const g = desertDecor(map, 'high', () => 0, () => {}, []);
      setModelDetail('standard');
      let n = 0;
      for (const m of g.children as THREE.InstancedMesh[]) {
        const geo = m.geometry;
        n += ((geo.index ? geo.index.count : geo.attributes.position!.count) / 3) * m.count;
      }
      return n;
    };
    expect(tris('cinematic')).toBe(tris('standard'));
    const g = desertDecor(map, 'high', () => 0, () => {}, []);
    const side = Math.max(map.width, map.height) * map.cellSize;
    for (const m of g.children as THREE.InstancedMesh[]) expect(m.boundingSphere!.radius).toBeLessThan(side * 0.5);
  });

  it('nada da vegetação nasce na poça de petróleo das jazidas', () => {
    expect(map.resourceNodes.length).toBeGreaterThan(0);
    const placed: { x: number; z: number }[] = [];
    desertDecor(map, 'high', () => 0, (_mesh, items) => placed.push(...items), []);
    expect(placed.length).toBeGreaterThan(100);
    const cs = map.cellSize;
    for (const n of map.resourceNodes) {
      const ox = (n.cx + 1) * cs;
      const oz = (n.cy + 1) * cs;
      for (const it of placed) expect(Math.hypot(it.x - ox, it.z - oz)).toBeGreaterThanOrEqual(OIL_CLEAR);
    }
  });
});
