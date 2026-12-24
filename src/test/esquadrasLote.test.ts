import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { SquadBatch } from '../game/render/SquadBatch.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { disposeUnitModels } from '../game/render/models/unitModels.ts';

const cam = new THREE.PerspectiveCamera();
afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

const posed = (id: number, type: 'infantry' | 'machine_gun' | 'tank', x: number, z: number) => {
  const u = new UnitVisual(id, type, 0, true);
  u.facing = 0.4 * id;
  for (let i = 0; i < 80; i++) {
    u.renderPos.set(x + i * 0.01, z);
    u.update(1 / 60, true, null, 1, false, cam);
  }
  return u;
};
const lanes = (b: SquadBatch) => b.group.children as THREE.InstancedMesh[];

describe('esquadras em lote', () => {
  it('cada peça sai com a mesma matriz de mundo de antes, e as iguais numa chamada só', () => {
    setEpochArmies(['W1-GBR']);
    const units = [posed(1, 'infantry', 3, 4), posed(2, 'infantry', -8, 20), posed(3, 'machine_gun', 40, 7)];
    const want = new Map<THREE.BufferGeometry, number[][]>();
    const m = new THREE.Matrix4();
    let alone = 0;
    for (const u of units) {
      u.group.updateMatrixWorld(true);
      u.group.traverse((o) => {
        const mesh = o as THREE.InstancedMesh;
        if (!mesh.isInstancedMesh || !mesh.count) return;
        alone++;
        const pos = mesh.geometry.attributes.position as unknown as THREE.BufferGeometry;
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m);
          m.premultiply(mesh.matrixWorld);
          want.set(pos, [...(want.get(pos) ?? []), [...m.elements]]);
        }
      });
    }
    const batch = new SquadBatch();
    batch.begin();
    for (const u of units) batch.add(u.toBatch()!);
    batch.end();
    const got = new Map<THREE.BufferGeometry, number[][]>();
    for (const l of lanes(batch))
      for (let i = 0; i < l.count; i++) {
        l.getMatrixAt(i, m);
        const pos = l.geometry.attributes.position as unknown as THREE.BufferGeometry;
        got.set(pos, [...(got.get(pos) ?? []), [...m.elements]]);
      }
    expect(got.size).toBe(want.size);
    for (const [pos, list] of want) {
      const mine = got.get(pos)!;
      expect(mine).toHaveLength(list.length);
      list.forEach((e, i) => e.forEach((v, k) => expect(mine[i]![k]).toBeCloseTo(v, 4)));
    }
    expect(batch.draws).toBeLessThan(alone);
    for (const u of units) u.dispose();
    batch.dispose();
  });

  it('cresce sem perder peças, some quando ninguém está no quadro e acompanha a troca de era', () => {
    const u = posed(4, 'infantry', 0, 0);
    const s = u.toBatch()!;
    const batch = new SquadBatch();
    batch.begin();
    for (let i = 0; i < 80; i++) batch.add(s);
    batch.end();
    const total = s.meshes.reduce((n, m) => n + m.count, 0) * 80;
    expect(lanes(batch).reduce((n, l) => n + l.count, 0)).toBe(total);
    const m = new THREE.Matrix4();
    const l = lanes(batch).reduce((a, b) => (b.count > a.count ? b : a));
    const per = l.count / 80;
    const first = (l.getMatrixAt(0, m), [...m.elements]);
    l.getMatrixAt(per * 79, m);
    expect([...m.elements]).toEqual(first);
    batch.begin();
    batch.end();
    expect(batch.draws).toBe(0);
    expect(lanes(batch).every((x) => !x.visible)).toBe(true);
    const before = lanes(batch).length;
    u.setEra(3);
    batch.begin();
    batch.add(s);
    batch.end();
    expect(lanes(batch).length).toBeGreaterThan(before);
    u.dispose();
    batch.dispose();
  });

  it('veículo não entra no lote', () => {
    const u = posed(5, 'tank', 0, 0);
    expect(u.toBatch()).toBeNull();
    u.dispose();
  });
});
