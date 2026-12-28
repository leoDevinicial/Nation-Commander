import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DirectDraw, FrameNumber, recall, remember } from '../game/render/directDraw.ts';
import { FrameScene } from '../game/render/FrameScene.ts';
import { reliefHeight, cellHeight } from '../game/render/relief.ts';
import { Terrain } from '../../shared/sim/config.ts';

/** O que chega à placa: a peça ligada, a matriz, quantos triângulos e quantas cópias. */
interface Draw {
  vao: number;
  matrix: number[];
  count: number;
  n: number;
}

/** Renderizador de mentira com as mesmas regras do three.js: uma peça por geometria (ou malha instanciada) e programa. */
function fake() {
  let bound = 0;
  let believed = 0;
  let made = 0;
  const sent: Draw[] = [];
  const slow: THREE.Object3D[] = [];
  const vaos = new Map<string, number>();
  const uniforms = new Map<string, number[]>();
  const props = new Map<unknown, { currentProgram?: { id: number; getUniforms: () => { setValue: (g: unknown, k: string, m: THREE.Matrix4) => void } } }>();
  const programs = { setValue: (_: unknown, k: string, m: THREE.Matrix4) => void uniforms.set(k, [...m.elements]) };
  const send = (count: number, n: number) => {
    sent.push({ vao: bound, matrix: uniforms.get('modelMatrix')!, count, n });
  };
  const listeners = new Map<string, () => void>();
  const gl = {
    VERTEX_ARRAY_BINDING: 1,
    TRIANGLES: 4,
    UNSIGNED_INT: 5125,
    UNSIGNED_SHORT: 5123,
    getParameter: () => bound,
    bindVertexArray: (v: number) => (bound = v),
    drawElements: (_m: number, count: number) => send(count, 1),
    drawArrays: (_m: number, _s: number, count: number) => send(count, 1),
    drawElementsInstanced: (_m: number, count: number, _t: number, _o: number, n: number) => send(count, n),
    drawArraysInstanced: (_m: number, _s: number, count: number, n: number) => send(count, n),
  };
  const info = { render: { frame: 0, calls: 0 }, update: () => void info.render.calls++ };
  const renderer = {
    info,
    domElement: { addEventListener: (k: string, f: () => void) => void listeners.set(k, f) },
    getContext: () => gl,
    getRenderTarget: () => null,
    properties: { get: (m: unknown) => props.get(m) ?? props.set(m, {}).get(m)! },
    renderBufferDirect(_c: THREE.Camera, _s: THREE.Scene | null, geo: THREE.BufferGeometry, mat: THREE.Material, o: THREE.InstancedMesh, _g: null) {
      // o three.js não confere o que está ligado: se alguém trocou a peça sem devolver, ele desenharia a errada
      expect(bound).toBe(believed);
      slow.push(o);
      const id = (mat as unknown as { id: number }).id * 10 + (o.isInstancedMesh ? 1 : 0) + (o.instanceColor ? 2 : 0);
      renderer.properties.get(mat).currentProgram = { id, getUniforms: () => programs };
      uniforms.set('modelMatrix', [...o.matrixWorld.elements]);
      const key = `${geo.id}/${o.isInstancedMesh ? o.id : 0}/${id}`;
      let v = vaos.get(key);
      if (!v) vaos.set(key, (v = ++made));
      bound = believed = v;
      const n = o.isInstancedMesh ? o.count : 1;
      if (!n) return;
      send(geo.index ? geo.index.count : geo.attributes.position!.count, n);
      info.update();
    },
    render(scene: THREE.Scene, camera: THREE.Camera) {
      info.render.frame++;
      for (const o of scene.children as THREE.Mesh[]) {
        if (!o.isMesh) continue;
        const m = (scene.overrideMaterial ?? o.material) as THREE.Material;
        renderer.renderBufferDirect(camera, scene, o.geometry, m, o as THREE.InstancedMesh, null);
      }
      bound = believed = 0;
    },
  };
  return { renderer, sent, slow, listeners, forgetGpu: () => vaos.clear(), three: renderer as unknown as THREE.WebGLRenderer };
}

function world(seed: number): { scene: THREE.Scene; camera: THREE.PerspectiveCamera } {
  let s = seed;
  const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  const geos = [new THREE.BoxGeometry(1, 1, 1), new THREE.SphereGeometry(1, 6, 4), new THREE.ConeGeometry(1, 2, 5).toNonIndexed()];
  const mats = [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), new THREE.MeshBasicMaterial()];
  const scene = new THREE.Scene();
  for (let i = 0; i < 120; i++) {
    const g = geos[Math.floor(rnd() * 3)]!;
    const m = mats[Math.floor(i / 40)]!;
    const o = rnd() < 0.5 ? new THREE.InstancedMesh(g, m, 4) : new THREE.Mesh(g, m);
    if (o instanceof THREE.InstancedMesh) {
      o.count = Math.floor(rnd() * 5);
      if (rnd() < 0.2) o.setColorAt(0, new THREE.Color(1, 0, 0));
    }
    o.receiveShadow = rnd() < 0.8;
    if (rnd() < 0.4) o.position.set(rnd() * 60 - 30, rnd() * 4, rnd() * 60 - 30);
    if (rnd() < 0.1) o.scale.x = -1;
    scene.add(o);
  }
  scene.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 80);
  camera.position.set(0, 12, 24);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return { scene, camera };
}

describe('desenho direto', () => {
  it('manda à placa exatamente o mesmo que o three.js, na mesma ordem, e só usa o caminho dele quando algo muda', () => {
    const { scene, camera } = world(5);
    const plain = fake();
    const quick = fake();
    const direct = new DirectDraw(quick.three);
    const normals = new THREE.MeshNormalMaterial();
    for (let frame = 0; frame < 4; frame++) {
      for (const f of [plain, quick]) {
        f.sent.length = f.slow.length = 0;
        f.three.render(scene, camera);
        scene.overrideMaterial = normals;
        f.three.render(scene, camera);
        scene.overrideMaterial = null;
      }
      const shape = (d: Draw) => ({ matrix: d.matrix, count: d.count, n: d.n });
      expect(quick.sent.map(shape)).toEqual(plain.sent.map(shape));
    }
    expect(direct.hits).toBeGreaterThan(100);
    expect(quick.slow.length).toBeLessThan(plain.slow.length * 0.9);
  });

  it('a peça ligada é a da malha, mesmo com geometria devolvida, malha crescida e contexto gráfico restaurado', () => {
    const f = fake();
    new DirectDraw(f.three);
    const mat = new THREE.MeshStandardMaterial();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const geo = new THREE.BoxGeometry();
    const meshes = [0, 1, 2].map(() => new THREE.InstancedMesh(geo, mat, 2));
    scene.add(...meshes);
    const draw = (): number[] => {
      f.sent.length = f.slow.length = 0;
      f.three.render(scene, camera);
      return f.sent.map((d) => d.vao);
    };
    const first = draw();
    expect(new Set(first).size).toBe(3);
    // no segundo quadro só o primeiro passa pelo three.js, com as mesmas peças
    expect(draw()).toEqual(first);
    expect(f.slow).toEqual([meshes[0]]);
    // a geometria foi devolvida: o three.js apagou as peças, e nenhuma antiga pode voltar
    f.forgetGpu();
    geo.dispose();
    const second = draw();
    expect(second.some((v) => first.includes(v))).toBe(false);
    // matrizes trocadas (o lote cresceu): peça nova só dela
    meshes[1]!.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(64), 16);
    draw();
    expect(f.slow).toEqual([meshes[0], meshes[1]]);
    f.forgetGpu();
    f.listeners.get('webglcontextrestored')!();
    expect(draw().some((v) => second.includes(v))).toBe(false);
    expect(f.slow).toHaveLength(3);
  });

  it('os passes de um quadro contam como um só para o envio dos dados, e o quadro seguinte é outro', () => {
    const { renderer, three } = fake();
    const n = new FrameNumber(three);
    renderer.info.render.frame = 41;
    const seen: number[] = [];
    for (let i = 0; i < 2; i++) {
      n.hold();
      for (let p = 0; p < 3; p++) {
        renderer.info.render.frame++;
        seen.push(renderer.info.render.frame);
      }
      n.release();
      renderer.info.render.frame++;
    }
    expect(new Set(seen.slice(0, 3)).size).toBe(1);
    expect(seen[3]).toBeGreaterThan(seen[2]!);
    expect(new Set(seen.slice(3)).size).toBe(1);
  });
});

describe('escolha de programa guardada', () => {
  const uniforms = {};
  const state = (program: string, version = 3, lights = 7) => ({ currentProgram: program as never, uniformsList: [program], uniforms, __version: version, lightsStateVersion: lights, toneMapping: program === 'tela' ? 4 : 0 });

  it('volta a de cada situação ao alternar entre a tela e o reflexo', () => {
    const p = { ...state('tela') } as Parameters<typeof recall>[0];
    recall(p, 0, 3);
    remember(p, 0);
    Object.assign(p, state('reflexo'));
    remember(p, 1);
    recall(p, 0, 3);
    expect(p).toMatchObject({ currentProgram: 'tela', toneMapping: 4, uniformsList: ['tela'] });
    remember(p, 0);
    recall(p, 1, 3);
    expect(p).toMatchObject({ currentProgram: 'reflexo', toneMapping: 0, uniformsList: ['reflexo'] });
  });

  it('não volta se as luzes, os uniformes ou o material mudaram: quem escolhe é o three.js', () => {
    for (const change of [{ lightsStateVersion: 8 }, { uniforms: {} }, { __version: 4 }]) {
      const p = { ...state('tela') } as Parameters<typeof recall>[0];
      remember(p, 0);
      Object.assign(p, state('reflexo'), change);
      remember(p, 1);
      recall(p, 0, p.__version as number);
      expect(p.currentProgram).toBe('reflexo');
    }
  });
});

describe('listas por câmera', () => {
  it('a câmera do jogo recebe só o que está no quadro; as outras, tudo, na mesma ordem', () => {
    const { scene, camera } = world(11);
    const seen: [THREE.Camera, THREE.Object3D[]][] = [];
    const renderer = { sortObjects: true, shadowMap: { enabled: false, render: () => {} }, render: (s: THREE.Scene, c: THREE.Camera) => void seen.push([c, [...s.children]]) } as unknown as THREE.WebGLRenderer;
    const frame = new FrameScene(renderer, scene);
    const mirror = camera.clone();
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let i = 0; i < 3; i++) {
      seen.length = 0;
      frame.collect(camera);
      frame.run(() => {
        renderer.render(scene, camera);
        renderer.render(scene, mirror);
        renderer.render(scene, camera);
      });
      const [mine, all, again] = seen.map((x) => x[1]);
      // os lotes com zero peças não têm o que desenhar (28/12, 3.8.0)
      const full = scene.children.filter((o) => (o as THREE.InstancedMesh).count !== 0);
      expect(full.length).toBeGreaterThan(100);
      expect(new Set(all)).toEqual(new Set(full));
      expect(all).toHaveLength(full.length);
      const inView = all!.filter((o) => frustum.intersectsObject(o as THREE.Mesh));
      expect(inView.length).toBeGreaterThan(20);
      expect(inView.length).toBeLessThan(115);
      expect(mine).toEqual(inView);
      expect(again).toEqual(mine);
    }
    scene.remove(...scene.children.slice(0, 100));
    seen.length = 0;
    frame.collect(camera);
    frame.run(() => renderer.render(scene, mirror));
    expect(seen[0]![1]).toHaveLength(scene.children.filter((o) => (o as THREE.InstancedMesh).count !== 0).length);
  });
});

it('a altura do relevo segue a média das quatro células em volta', () => {
  const map = { width: 6, height: 5, cellSize: 2, terrain: Array.from({ length: 30 }, (_, i) => [Terrain.Plains, Terrain.Water, Terrain.Rock, Terrain.Mud][(i * 7) % 4]!) } as unknown as Parameters<typeof reliefHeight>[0];
  const depth = Uint8Array.from({ length: 30 }, (_, i) => i % 4);
  for (let x = -1; x < 13; x += 0.37)
    for (let z = -1; z < 11; z += 0.41) {
      const at = (px: number, pz: number): number => {
        const i = Math.min(4, Math.max(0, Math.floor(pz / 2))) * 6 + Math.min(5, Math.max(0, Math.floor(px / 2)));
        return cellHeight(map.terrain[i], depth[i]!, i);
      };
      const o = 0.9;
      expect(reliefHeight(map, depth, x, z)).toBe((at(x - o, z - o) + at(x + o, z - o) + at(x - o, z + o) + at(x + o, z + o)) / 4);
    }
});
