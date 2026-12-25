import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { WetBlocks, chunkedMesh, disposeChunks } from '../game/render/chunkedMesh.ts';
import { SolidBatch, batchable } from '../game/render/SolidBatch.ts';
import { DecorClass, DecorView } from '../game/render/decorView.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import { BuildingVisual } from '../game/render/BuildingVisuals.ts';
import { ChimneySmoke, PUFFS_PER_CHIMNEY } from '../game/render/ChimneySmoke.ts';

// sem canvas no teste: a textura da fumaça não importa aqui
vi.mock('../game/render/textures.ts', async (orig) => ({ ...(await orig<object>()), smokeTexture: () => new THREE.Texture() }));

const camera = (x: number, z: number, h = 30, tx = x, tz = z - 12) => {
  const c = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 600);
  c.position.set(x, h, z);
  c.lookAt(tx, 0, tz);
  c.updateMatrixWorld();
  return c;
};

describe('chão em blocos', () => {
  const plane = () => new THREE.PlaneGeometry(192, 192, 96, 96).rotateX(-Math.PI / 2).translate(96, 0, 96);

  it('tem exatamente os mesmos triângulos, com os vértices compartilhados', () => {
    const geo = plane();
    const g = chunkedMesh(geo, new THREE.MeshBasicMaterial(), 32, 1.5, () => {});
    expect(g.children).toHaveLength(36);
    const tris = (idx: ArrayLike<number>) => Array.from({ length: idx.length / 3 }, (_, i) => `${idx[i * 3]},${idx[i * 3 + 1]},${idx[i * 3 + 2]}`);
    const all = g.children.flatMap((m) => tris((m as THREE.Mesh).geometry.index!.array));
    expect(all.sort()).toEqual(tris(geo.index!.array).sort());
    for (const m of g.children) expect((m as THREE.Mesh).geometry.attributes.position).toBe(geo.attributes.position);
    disposeChunks(g);
  });

  it('nenhum vértice visível fica num bloco recortado', () => {
    const geo = plane();
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const g = chunkedMesh(geo, new THREE.MeshBasicMaterial(), 32, 1.5, () => {});
    const c = camera(60, 90);
    const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    const v = new THREE.Vector3();
    let culled = 0;
    for (const m of g.children as THREE.Mesh[]) {
      if (f.intersectsObject(m)) continue;
      culled++;
      for (const k of m.geometry.index!.array) expect(f.containsPoint(v.fromBufferAttribute(pos, k))).toBe(false);
    }
    expect(culled).toBeGreaterThan(18);
  });
});

describe('água só quando há água no quadro', () => {
  it('acha o trecho molhado e não perde a margem', () => {
    const nx = 97;
    const heights = new Float32Array(nx * nx);
    // lago em volta de (150, 150), num mapa de 192
    for (let z = 0; z < nx; z++) for (let x = 0; x < nx; x++) if (Math.hypot(x * 2 - 150, z * 2 - 150) < 12) heights[z * nx + x] = -1;
    const wet = new WetBlocks(heights, nx, nx, 2, -0.25, 4);
    expect(wet.count).toBeGreaterThan(0);
    expect(wet.inView(camera(150, 162))).toBe(true);
    expect(wet.inView(camera(40, 52))).toBe(false);
    // toda câmera que enxerga um ponto do lago (com a margem) tem de dizer que há água
    for (let x = 30; x < 190; x += 7)
      for (let z = 30; z < 190; z += 7) {
        const c = camera(x, z);
        const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
        let sees = false;
        for (let a = 0; a < 6.28 && !sees; a += 0.2) for (const r of [0, 6, 13]) sees ||= f.containsPoint(new THREE.Vector3(150 + Math.cos(a) * r, -0.25, 150 + Math.sin(a) * r));
        if (sees) expect(wet.inView(c)).toBe(true);
      }
  });

  it('mapa sem água nunca desenha a água', () => {
    expect(new WetBlocks(new Float32Array(100), 10, 10, 2, -0.25, 4).inView(camera(10, 10))).toBe(false);
  });
});

describe('peças sólidas em lote', () => {
  it('cada peça do veículo sai do lote no lugar exato da própria malha', () => {
    const scene = new THREE.Scene();
    const batch = new SolidBatch();
    const tanks = [1, 2, 3].map((id) => new UnitVisual(id, 'tank', 0, true));
    tanks.forEach((t, i) => {
      t.group.position.set(i * 5, 0.2, i * 3);
      t.group.rotation.y = i;
      scene.add(t.group);
    });
    scene.updateMatrixWorld(true);
    // o que as malhas desenhariam sozinhas
    const want: string[] = [];
    const key = (m: THREE.Matrix4) => m.elements.map((e) => (Math.abs(e) < 5e-4 ? 0 : e).toFixed(2)).join();
    const tmp = new THREE.Matrix4();
    for (const t of tanks)
      t.group.traverseVisible((o) => {
        if (!batchable(o)) return;
        const im = o as THREE.InstancedMesh;
        if (!im.isInstancedMesh) want.push(key(o.matrixWorld));
        else for (let i = 0; i < im.count; i++) want.push(key((im.getMatrixAt(i, tmp), tmp.premultiply(o.matrixWorld))));
      });
    batch.begin();
    for (const t of tanks) batch.add(t.group);
    batch.end();
    const got: string[] = [];
    for (const m of batch.group.children as THREE.InstancedMesh[]) for (let i = 0; i < m.count; i++) got.push(key((m.getMatrixAt(i, tmp), tmp)));
    expect(got.sort()).toEqual(want.sort());
    expect(want.length).toBeGreaterThan(30);
    // três tanques custam o mesmo número de chamadas que um
    const three = batch.draws;
    batch.begin();
    batch.add(tanks[0]!.group);
    batch.end();
    expect(batch.draws).toBe(three);
    // e as malhas originais saem do desenho (mas seguem na árvore)
    tanks[0]!.group.traverseVisible((o) => {
      if (batchable(o)) expect(o.layers.mask).toBe(0);
    });
    batch.dispose();
    expect(batch.group.children).toHaveLength(0);
  });

  it('deixa de fora transparente e espelhada, e devolve ao desenho a peça que ficou transparente', () => {
    const batch = new SolidBatch();
    const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const run = () => {
      m.updateMatrixWorld(true);
      batch.begin();
      batch.add(m);
      batch.end();
      return batch.draws;
    };
    expect(run()).toBe(1);
    m.material.transparent = true;
    expect(run()).toBe(0);
    expect(m.layers.mask).toBe(1);
    m.material.transparent = false;
    m.scale.x = -1;
    expect(run()).toBe(0);
    m.scale.x = 1;
    m.visible = false;
    expect(run()).toBe(0);
  });

  it('libera o lote de um modelo que saiu de cena', () => {
    const batch = new SolidBatch();
    const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    m.updateMatrixWorld(true);
    batch.begin();
    batch.add(m);
    batch.end();
    expect(batch.group.children).toHaveLength(1);
    for (let i = 0; i < 1000; i++) {
      batch.begin();
      batch.end();
    }
    expect(batch.group.children).toHaveLength(0);
  });
});

describe('sombra só do que cai em algo visível', () => {
  it('mantém o bloco cuja sombra entra no quadro e tira o que joga sombra para longe', () => {
    const view = new DecorView(192, 192, 2);
    const box = new THREE.Box3();
    for (let z = 0; z < 6; z++)
      for (let x = 0; x < 6; x++) {
        box.min.set(x * 32 + 2, 0, z * 32 + 2);
        box.max.set(x * 32 + 30, 6, z * 32 + 30);
        view.grow(view.chunkOf(x * 32 + 16, z * 32 + 16), box);
      }
    const c = camera(96, 110);
    // volume de luz enorme: sem o teste novo, todo bloco fora do quadro entraria na sombra
    const huge = new THREE.Frustum(
      ...([
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ].map((n) => new THREE.Plane(new THREE.Vector3(...n), 1e4)) as [THREE.Plane, THREE.Plane, THREE.Plane, THREE.Plane, THREE.Plane, THREE.Plane]),
    );
    const sun = new THREE.Vector3(-0.55, 0.62, -0.38).normalize();
    view.classify(c, null, huge);
    const before = [...view.cls];
    view.classify(c, null, huge, false, sun);
    const after = [...view.cls];
    const count = (l: number[], k: DecorClass) => l.filter((v) => v === k).length;
    expect(count(after, DecorClass.Main)).toBe(count(before, DecorClass.Main));
    expect(count(after, DecorClass.Other)).toBeLessThan(count(before, DecorClass.Other));
    // todo ponto de copa cuja sombra cai num ponto visível do chão pertence a um bloco que ficou
    const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    const p = new THREE.Vector3();
    for (let x = 3; x < 190; x += 3)
      for (let z = 3; z < 190; z += 3)
        for (const y of [1, 6]) {
          if (x % 32 < 2 || x % 32 > 30 || z % 32 < 2 || z % 32 > 30) continue;
          p.set(x - (sun.x * y) / sun.y, 0, z - (sun.z * y) / sun.y);
          if (f.containsPoint(p)) expect(after[view.chunkOf(x, z)]).not.toBe(DecorClass.None);
        }
  });
});

describe('prédios em lote', () => {
  const make = (id: number, x: number, effects = false) => new BuildingVisual(id, 'warehouse', 0, true, { center: new THREE.Vector2(x, 0), cellSize: 2, mapWidth: 96, effects });
  const shown = (v: BuildingVisual) => {
    const out: number[] = [];
    v.bodyParts.traverse((o) => (o as THREE.Mesh).isMesh && out.push(o.layers.mask));
    return out;
  };

  it('dez prédios iguais custam o mesmo que um, cada um no seu lugar', () => {
    const batch = new SolidBatch();
    const all = Array.from({ length: 10 }, (_, i) => make(i + 1, i * 6));
    const run = (list: BuildingVisual[]) => {
      batch.begin();
      for (const v of list) {
        v.group.updateMatrixWorld(true);
        v.toBatch(batch);
      }
      batch.end();
      return batch.draws;
    };
    const one = run(all.slice(0, 1));
    expect(one).toBeGreaterThan(0);
    expect(run(all)).toBe(one);
    const xs = new Set<number>();
    const m = new THREE.Matrix4();
    for (const c of batch.group.children as THREE.InstancedMesh[]) for (let i = 0; i < c.count; i++) xs.add(Math.round((c.getMatrixAt(i, m), m).elements[12]! / 6));
    for (let i = 0; i < 10; i++) expect(xs.has(i)).toBe(true);
    expect(shown(all[0]!).every((k) => k === 0)).toBe(true);
  });

  it('fora do quadro ou desabando, o prédio volta a ser desenhado sozinho', () => {
    const batch = new SolidBatch();
    const v = make(1, 0);
    const go = () => {
      v.group.updateMatrixWorld(true);
      batch.begin();
      v.toBatch(batch);
      batch.end();
    };
    go();
    expect(shown(v)).toContain(0);
    v.toBatch(null);
    expect(shown(v)).not.toContain(0);
    go();
    const { model } = v.detachForCollapse();
    model.traverse((o) => expect(o.layers.mask).toBe(1));
  });
});

describe('fumaça das chaminés num desenho só', () => {
  it('cada baforada fica onde o sprite antigo ficava, com o mesmo tamanho e opacidade', () => {
    const tops: [number, number, number][] = [
      [1, 4, -1],
      [-2, 5, 0.5],
    ];
    const s = new ChimneySmoke(tops);
    const phase = Array.from({ length: PUFFS_PER_CHIMNEY }, (_, i) => i / PUFFS_PER_CHIMNEY);
    for (let f = 0; f < 200; f++) {
      s.update(0.05);
      for (let i = 0; i < phase.length; i++) phase[i] = (phase[i]! + 0.05 * 0.16) % 1;
    }
    const g = s.mesh.geometry;
    const p = g.getAttribute('aPuff');
    const a = g.getAttribute('aAlpha');
    const at = new THREE.Vector3();
    let k = 0;
    for (const [x, y, z] of tops)
      for (const t of phase) {
        at.fromBufferAttribute(p, k).add(s.mesh.position);
        expect(at.x).toBeCloseTo(x + t * 2.2, 4);
        expect(at.y).toBeCloseTo(y + t * 3.2, 4);
        expect(at.z).toBeCloseTo(z + t * 0.8, 4);
        expect(p.getW(k)).toBeCloseTo(0.5 + t * 2.4, 4);
        expect(a.getX(k)).toBeCloseTo(Math.sin(t * Math.PI) * 0.55, 4);
        // e a esfera do recorte cobre a baforada inteira
        expect(g.boundingSphere!.center.distanceTo(at.sub(s.mesh.position)) + p.getW(k) * Math.SQRT1_2).toBeLessThanOrEqual(g.boundingSphere!.radius + 1e-6);
        k++;
      }
    s.dispose();
  });
});
