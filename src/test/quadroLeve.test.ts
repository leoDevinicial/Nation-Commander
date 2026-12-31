import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CameraController } from '../game/render/CameraController.ts';
import { SquadBatch } from '../game/render/SquadBatch.ts';
import { SolidBatch } from '../game/render/SolidBatch.ts';
import { updateVisibleWorld } from '../game/render/worldMatrices.ts';

const same = (a: THREE.Object3D, b: THREE.Object3D): void => expect(a.matrixWorld.elements).toEqual(b.matrixWorld.elements);

/** Árvore de quatro níveis; uma parte tem matriz fixa, como as peças dos lotes e da decoração. */
function tree(seed: number): { root: THREE.Scene; all: THREE.Object3D[] } {
  let s = seed;
  const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  const root = new THREE.Scene();
  root.matrixWorldAutoUpdate = false;
  const all: THREE.Object3D[] = [];
  const grow = (p: THREE.Object3D, d: number): void => {
    for (let i = 0; i < 3; i++) {
      const o = new THREE.Group();
      o.position.set(rnd() * 10, rnd() * 10, rnd() * 10);
      o.rotation.set(rnd(), rnd(), rnd());
      o.scale.setScalar(0.5 + rnd());
      if (rnd() < 0.3) {
        o.updateMatrix();
        o.matrixAutoUpdate = false;
      }
      p.add(o);
      all.push(o);
      if (d) grow(o, d - 1);
    }
  };
  grow(root, 3);
  return { root, all };
}

describe('matrizes de mundo só do que aparece', () => {
  it('dão o mesmo que o three.js em tudo o que está visível, com peças sumindo, voltando e andando', () => {
    const a = tree(7);
    const b = tree(7);
    let s = 99;
    const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
    const shown = (o: THREE.Object3D): boolean => o.visible && (!o.parent || shown(o.parent));
    for (let frame = 0; frame < 60; frame++) {
      for (let k = 0; k < 12; k++) {
        const i = Math.floor(rnd() * a.all.length);
        const vis = rnd() < 0.5;
        const x = rnd() * 9;
        for (const t of [a, b]) {
          t.all[i]!.visible = vis;
          t.all[(i * 7) % t.all.length]!.position.x = x;
        }
      }
      updateVisibleWorld(a.root);
      b.root.updateMatrixWorld();
      a.all.forEach((o, i) => shown(o) && same(o, b.all[i]!));
      // a boca da arma de uma tropa fora do quadro: `updateWorldMatrix` não depende da volta do quadro
      const h = a.all.findIndex((o) => !shown(o));
      if (h >= 0) {
        for (const t of [a, b]) t.all[h]!.updateWorldMatrix(true, false);
        const live = (o: THREE.Object3D | null): boolean => !o || o.parent === null || (o.matrixAutoUpdate && live(o.parent));
        if (live(a.all[h]!)) same(a.all[h]!, b.all[h]!);
      }
    }
  });
});

describe('lote de sólidos', () => {
  const setup = (): { batch: SolidBatch; mesh: THREE.Mesh; page: () => THREE.InterleavedBuffer; lane: () => THREE.InstancedMesh } => {
    const batch = new SolidBatch();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const frame = (): void => {
      mesh.updateMatrixWorld();
      batch.begin();
      batch.add(mesh);
      batch.end();
    };
    frame();
    (mesh as unknown as { frame: () => void }).frame = frame;
    const lane = (): THREE.InstancedMesh => batch.group.children[0] as THREE.InstancedMesh;
    return { batch, mesh, lane, page: () => (lane().instanceMatrix as unknown as THREE.InterleavedBufferAttribute).data };
  };

  it('não reenvia à placa o prédio parado, e reenvia quando ele anda', () => {
    const { mesh, page, lane } = setup();
    const frame = (mesh as unknown as { frame: () => void }).frame;
    const v = page().version;
    frame();
    frame();
    expect(page().version).toBe(v);
    mesh.position.x = 3;
    frame();
    expect(page().version).toBeGreaterThan(v);
    // a página vai inteira (memória nova, sem esperar a placa): nenhum trecho pela metade
    expect(page().updateRanges).toEqual([]);
    const m = new THREE.Matrix4();
    lane().getMatrixAt(0, m);
    expect(m.elements[12]).toBe(3);
  });

  it('devolve um lote aposentado por quadro', () => {
    const batch = new SolidBatch();
    const meshes = Array.from({ length: 5 }, () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    batch.begin();
    for (const m of meshes) batch.add(m);
    batch.end();
    let gone = 0;
    for (const c of batch.group.children) c.addEventListener('dispose' as never, () => gone++);
    let worst = 0;
    for (let i = 0; i < 910; i++) {
      const was = gone;
      batch.begin();
      batch.end();
      worst = Math.max(worst, gone - was);
    }
    expect(batch.group.children.length).toBe(0);
    expect(gone).toBe(5);
    expect(worst).toBe(1);
  });
});

describe('lote de esquadras', () => {
  it('leva a matriz da peça e a do mundo de cada soldado, também depois de o lote crescer', () => {
    const n = 200;
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), n);
    mesh.userData.unitPart = true;
    const m = new THREE.Matrix4();
    const at = (i: number): THREE.Matrix4 => m.makeRotationY(i * 0.1).setPosition(i * 0.01, 1, -i * 0.02);
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, at(i));
    const body = new THREE.Group();
    body.position.set(40, 2, 60);
    body.rotation.y = 0.7;
    const batch = new SquadBatch();
    batch.begin();
    batch.add({ era: 1, meshes: [mesh], body });
    batch.end();
    const lane = batch.group.children[0] as THREE.InstancedMesh;
    expect(lane.count).toBe(n);
    const world = new THREE.Matrix4();
    for (const i of [0, 7, 150, n - 1]) {
      const part = at(i).clone();
      lane.getMatrixAt(i, world);
      const want = body.matrixWorld.clone().multiply(part);
      world.elements.forEach((v, k) => expect(v).toBeCloseTo(want.elements[k]!, 4));
      const e = part.elements;
      (['aPartX', 'aPartY', 'aPartZ'] as const).forEach((name, r) => {
        const a = lane.geometry.getAttribute(name);
        [a.getX(i), a.getY(i), a.getZ(i), a.getW(i)].forEach((v, c) => expect(v).toBeCloseTo(e[c * 4 + r]!, 5));
      });
    }
    // a esfera do lote contém todos
    expect(lane.boundingSphere!.containsPoint(body.position)).toBe(true);
  });
});

describe('câmera pelo teclado', () => {
  const run = (fps: number, held: number, total: number): { at: number; first: number; steady: number } => {
    const c = new CameraController(new THREE.PerspectiveCamera(), 1000, 1000);
    c.yaw = 0;
    c.lookAt(500, 500);
    let first = 0;
    let steady = 0;
    for (let i = 0; i < Math.round(total * fps); i++) {
      const x = c.target.x;
      c.drive(i < Math.round(held * fps) ? 1 : 0, 0, 0, 1 / fps);
      if (i === 0) first = c.target.x - x;
      if (i === Math.round(held * fps) - 1) steady = (c.target.x - x) * fps;
    }
    return { at: c.target.x - 500, first, steady };
  };

  it('anda já no primeiro quadro, chega à velocidade de sempre e percorre a mesma distância', () => {
    for (const fps of [30, 60, 144]) {
      const r = run(fps, 1, 2);
      expect(r.first).toBeGreaterThan(0);
      expect(r.steady).toBeCloseTo(40, 0);
      expect(Math.abs(r.at - 40)).toBeLessThan(0.6);
    }
  });

  it('solta a tecla e para; levada a um lugar, não desliza', () => {
    const c = new CameraController(new THREE.PerspectiveCamera(), 1000, 1000);
    c.lookAt(500, 500);
    for (let i = 0; i < 30; i++) c.drive(1, 0, 0, 1 / 60);
    c.lookAt(200, 200);
    c.drive(0, 0, 0, 1 / 60);
    expect(c.target.x).toBe(200);
    for (let i = 0; i < 30; i++) c.drive(1, 0, 0, 1 / 60);
    for (let i = 0; i < 30; i++) c.drive(0, 0, 0, 1 / 60);
    const x = c.target.x;
    c.drive(0, 0, 0, 1 / 60);
    expect(c.target.x).toBe(x);
  });
});
