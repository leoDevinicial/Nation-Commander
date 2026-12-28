import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { DrawPool, PoolLane, Shelf } from '../game/render/drawPool.ts';
import { FrameScene } from '../game/render/FrameScene.ts';
import { LightBlock, pointLightBlock } from '../game/render/lightBlock.ts';
import { SolidBatch } from '../game/render/SolidBatch.ts';
import { isComputer } from '../lib/graphics.ts';

/** Só o que o poço usa do three.js; a textura nunca chega à placa, então ele pede o envio inteiro. */
function fakeRenderer(): THREE.WebGLRenderer {
  const props = new WeakMap<object, object>();
  const get = (o: object): object => {
    if (!props.has(o)) props.set(o, {});
    return props.get(o)!;
  };
  return {
    domElement: { addEventListener: () => {} },
    getContext: () => ({ getExtension: () => null }),
    properties: { get },
    shadowMap: { render: () => {} },
    info: { render: { triangles: 0, frame: 0 } },
  } as unknown as THREE.WebGLRenderer;
}

const box = (w: number): THREE.BufferGeometry => {
  const g = new THREE.BoxGeometry(w, 1, 1);
  g.deleteAttribute('uv');
  return g;
};
const part = (g: THREE.BufferGeometry, m: THREE.Material, x: number): THREE.Mesh => {
  const o = new THREE.Mesh(g, m);
  o.position.x = x;
  o.castShadow = o.receiveShadow = true;
  o.updateMatrixWorld(true);
  return o;
};

function fill(batch: SolidBatch, pool: DrawPool, parts: THREE.Object3D[]): void {
  batch.begin();
  for (const o of parts) batch.add(o);
  batch.end();
  pool.end();
}

describe('poço de desenho (computador)', () => {
  it('a prateleira devolve o espaço e junta os vizinhos', () => {
    const s = new Shelf(10);
    expect([s.take(4), s.take(4), s.take(4)]).toEqual([0, 4, -1]);
    s.give(0, 4);
    s.give(4, 4);
    expect(s.take(10)).toBe(0);
  });

  it('peças diferentes do mesmo material saem numa malha só, com as matrizes certas', () => {
    const pool = new DrawPool(fakeRenderer());
    const batch = new SolidBatch(pool);
    const mat = new THREE.MeshStandardMaterial();
    const [a, b] = [box(1), box(2)];
    fill(batch, pool, [part(a, mat, 3), part(b, mat, 5), part(a, mat, 7)]);
    expect(pool.draws).toBe(1);
    expect(pool.size).toEqual({ pages: 1, meshes: 1, lanes: 2 });
    const mesh = pool.group.children[0] as THREE.Mesh & { lanes: PoolLane[]; _multiDrawStarts: Int32Array & { instances: Int32Array } };
    const [la, lb] = mesh.lanes as [PoolLane, PoolLane];
    expect([la.used, lb.used]).toEqual([2, 1]);
    const x = (l: PoolLane, i: number): number => pool.store.data[(l.at + i * 4) * 4 + 12]!;
    expect([x(la, 0), x(la, 1), x(lb, 0)]).toEqual([3, 7, 5]);
    // os vértices de cada peça estão no trecho dela, sem índice
    const pos = mesh.geometry.getAttribute('position');
    expect(pos.getX(lb.seg.at)).toBe(b.getAttribute('position').getX(b.index!.getX(0)));
  });

  it('cada câmera recebe só os lotes que alcança', () => {
    const pool = new DrawPool(fakeRenderer());
    const batch = new SolidBatch(pool);
    const mat = new THREE.MeshStandardMaterial();
    fill(batch, pool, [part(box(1), mat, 0), part(box(1), mat, 500)]);
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    cam.position.z = 10;
    cam.updateMatrixWorld(true);
    const mesh = pool.group.children[0] as THREE.Mesh & { _multiDrawStarts: { instances: Int32Array }; _multiDrawCount: number };
    (mesh.onBeforeRender as (r: unknown, s: unknown, c: THREE.Camera) => void)(null, null, cam);
    expect([mesh._multiDrawCount, ...mesh._multiDrawStarts.instances.slice(0, 2)]).toEqual([1, 1, 0]);
  });

  it('o lote que cresce leva as matrizes junto, e o espaço antigo volta', () => {
    const pool = new DrawPool(fakeRenderer());
    const batch = new SolidBatch(pool);
    const mat = new THREE.MeshStandardMaterial();
    const g = box(1);
    fill(batch, pool, Array.from({ length: 70 }, (_, i) => part(g, mat, i)));
    const lane = (pool.group.children[0] as unknown as { lanes: PoolLane[] }).lanes[0]!;
    expect(lane.used).toBe(70);
    for (let i = 0; i < 70; i++) expect(pool.store.data[(lane.at + i * 4) * 4 + 12]).toBe(i);
  });

  it('sombra e oclusão usam as formas juntas, sem separar por material', () => {
    const renderer = fakeRenderer();
    const pool = new DrawPool(renderer);
    const batch = new SolidBatch(pool);
    const g = box(1);
    fill(batch, pool, [part(g, new THREE.MeshStandardMaterial(), 0), part(g, new THREE.MeshStandardMaterial(), 1), part(g, new THREE.MeshStandardMaterial(), 2)]);
    expect([pool.draws, pool.shapes.length]).toEqual([3, 1]);
    const scene = new THREE.Scene();
    scene.add(pool.group);
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    cam.position.z = 10;
    scene.updateMatrixWorld(true);
    cam.updateMatrixWorld(true);
    const fs = new FrameScene(renderer, scene);
    fs.shapes = pool.shapes;
    fs.collect(cam);
    expect([fs.counts.all, fs.counts.solid, fs.counts.casters]).toEqual([3, 1, 1]);
  });

  it('material com textura pelo mapa da peça fica fora do poço', () => {
    expect(DrawPool.fits(box(1), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }))).toBe(false);
    expect(DrawPool.fits(box(1), new THREE.MeshStandardMaterial())).toBe(true);
  });

  it('lote vazio não vai para a placa', () => {
    const scene = new THREE.Scene();
    const inst = new THREE.InstancedMesh(box(1), new THREE.MeshStandardMaterial(), 4);
    scene.add(inst);
    const cam = new THREE.PerspectiveCamera();
    const fs = new FrameScene(fakeRenderer(), scene);
    inst.count = 0;
    fs.collect(cam);
    expect(fs.counts.all).toBe(0);
    inst.count = 1;
    fs.collect(cam);
    expect(fs.counts.all).toBe(1);
  });
});

describe('luzes num bloco só', () => {
  // se uma atualização do three.js mudar a declaração, a troca deixa de acontecer em silêncio: este teste avisa
  it('o trecho do three.js continua no formato esperado', () => {
    const next = pointLightBlock(THREE.ShaderChunk.lights_pars_begin);
    expect(next).toContain('uniform NcPointLights');
    expect(next).not.toContain('uniform PointLight pointLights');
    expect(next).toMatch(/struct PointLight \{\s*vec3 position;\s*vec3 color;\s*float distance;\s*float decay;\s*\};/);
  });

  it('só reescreve o buffer quando alguma luz mudou', () => {
    const before = THREE.ShaderChunk.lights_pars_begin;
    const sent: Float32Array[] = [];
    const gl = { createBuffer: () => ({}), bindBuffer: () => {}, bufferData: () => {}, bindBufferBase: () => {}, bufferSubData: (_t: number, _o: number, d: Float32Array, _s: number, n: number) => sent.push(d.slice(0, n)) };
    const block = LightBlock.create({ getContext: () => gl, domElement: { addEventListener: () => {} } } as unknown as THREE.WebGLRenderer)!;
    THREE.ShaderChunk.lights_pars_begin = before;
    const l = { position: new THREE.Vector3(1, 2, 3), color: new THREE.Color(4, 5, 6), distance: 7, decay: 2 };
    block.write([l]);
    block.write([l]);
    expect(sent.map((x) => [...x])).toEqual([[1, 2, 3, 0, 4, 5, 6, 7, 2, 0, 0, 0]]);
    l.position.x = 9;
    block.write([l]);
    expect(sent).toHaveLength(2);
  });
});

describe('isComputer', () => {
  afterEach(() => vi.unstubAllGlobals());
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143', 0, true],
    ['Mozilla/5.0 (X11; CrOS x86_64 14541) Chrome/143', 0, true],
    ['Mozilla/5.0 (Linux; Android 15) Chrome/143 Mobile', 5, false],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', 5, false],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 5, false],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 0, true],
  ])('%s', (userAgent, maxTouchPoints, want) => {
    vi.stubGlobal('navigator', { userAgent, maxTouchPoints });
    expect(isComputer()).toBe(want);
  });
});
