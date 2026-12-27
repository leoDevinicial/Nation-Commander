import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FrameScheduler } from '../game/perf/scheduler.ts';
import { ModelQueue } from '../game/render/modelQueue.ts';
import { EffectMaterials } from '../game/render/effectMaterials.ts';
import { skipDarkPointLights } from '../game/render/lightCost.ts';
import { cropProjection, pixelRect } from '../game/render/water/mirror.ts';
import { FrameScene } from '../game/render/FrameScene.ts';
import { WetBlocks } from '../game/render/chunkedMesh.ts';
import { batchable } from '../game/render/QuadBatch.ts';

/** Otimização de 26/12 (`docs/OTIMIZACAO_26_12.md`): o mesmo trabalho e a mesma imagem, em outra ordem ou em menos desenhos. */
describe('agenda de quadros do KGPS', () => {
  const clock = () => {
    let t = 0;
    return { now: () => t, spend: (ms: number) => (t += ms) };
  };

  it('no máximo um trabalho por quadro, mesmo com dois na hora', () => {
    const c = clock();
    const ran: string[] = [];
    const s = new FrameScheduler();
    for (const id of ['a', 'b']) s.add({ id, maxWait: 100, due: () => !ran.includes(id), run: () => void ran.push(id) });
    expect(s.tick(0, 0, 16, c.now)).not.toBeNull();
    expect(ran).toHaveLength(1);
    s.tick(16, 0, 16, c.now);
    expect([...ran].sort()).toEqual(['a', 'b']);
  });

  it('espera um quadro com folga e, vencido o prazo, roda de qualquer jeito', () => {
    const c = clock();
    let runs = 0;
    const s = new FrameScheduler(0.7);
    s.add({ id: 'pesado', maxWait: 100, due: () => true, run: () => (runs++, c.spend(6)) });
    expect(s.tick(0, 15, 16, c.now)).toBeNull();
    expect(s.tick(50, 15, 16, c.now)).toBeNull();
    expect(s.tick(100, 15, 16, c.now)).toBe('pesado');
    // já sabe o custo (6 ms): 5 + 6 cabem em 70% de 16; 6 + 6, não
    expect(s.tick(116, 6, 16, c.now)).toBeNull();
    expect(s.tick(132, 5, 16, c.now)).toBe('pesado');
    expect(runs).toBe(2);
    expect(s.stats()[0]).toMatchObject({ id: 'pesado', runs: 2, late: 1, costMs: 6 });
  });
});

describe('fila de modelos', () => {
  it('monta cada modelo uma vez, um por passo, e um defeito não para a fila', () => {
    const q = new ModelQueue();
    // cada montagem custa: o relógio anda 5 ms a cada consulta
    let t = 0;
    const step = (): void => q.step(() => (t += 5));
    const made: string[] = [];
    q.want('a', () => void made.push('a'));
    q.want('a', () => void made.push('a de novo'));
    q.want('ruim', () => {
      throw new Error('sem modelo');
    });
    q.want('b', () => void made.push('b'));
    expect(q.pending).toBe(3);
    step();
    expect(made).toEqual(['a']);
    step();
    step();
    step();
    expect(made).toEqual(['a', 'b']);
  });

  it('passa num passo só pelos que já existem (não custam nada) até achar um de verdade', () => {
    const q = new ModelQueue();
    const made: string[] = [];
    let t = 0;
    for (const k of ['pronto 1', 'pronto 2', 'pronto 3']) q.want(k, () => void made.push(k));
    q.want('pesado', () => {
      made.push('pesado');
      t += 12;
    });
    q.want('depois', () => void made.push('depois'));
    q.step(() => t);
    expect(made).toEqual(['pronto 1', 'pronto 2', 'pronto 3', 'pesado']);
    expect(q.pending).toBe(1);
  });

  it('a tropa em produção passa à frente na fila de modelos', () => {
    const q = new ModelQueue();
    const made: string[] = [];
    for (const k of ['a', 'b', 'c']) q.want(k, () => void made.push(k));
    q.first('c');
    q.first('não pedido');
    q.step();
    q.step();
    q.step();
    expect(made).toEqual(['c', 'a', 'b']);
  });
});

describe('materiais dos efeitos', () => {
  it('reaproveita o do mesmo tipo com a cor e a opacidade novas, e nunca o mesmo para dois efeitos', () => {
    const pool = new EffectMaterials();
    const p = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    const a = pool.sprite({ ...p, color: '#ff0000', opacity: 0, rotation: 2 });
    const b = pool.sprite({ ...p, color: '#00ff00' });
    expect(b).not.toBe(a);
    a.opacity = 0.3;
    pool.free(a);
    pool.free(a);
    const c = pool.sprite({ ...p, color: '#0000ff' });
    expect(c).toBe(a);
    expect([c.color.getHexString(), c.opacity, c.rotation]).toEqual(['0000ff', 1, 0]);
    expect(pool.sprite({ ...p, color: '#0000ff' })).not.toBe(c);
    // outra mistura é outro programa: nunca sai da mesma fila
    pool.free(c);
    expect(pool.sprite({ ...p, blending: THREE.NormalBlending })).not.toBe(c);
  });
});

describe('luzes apagadas', () => {
  it('o trecho do three.js que soma as luzes pontuais ainda é o conhecido', () => {
    const out = skipDarkPointLights(THREE.ShaderChunk.lights_fragment_begin);
    // já aplicado ao carregar o módulo, ou aplicado agora: nunca duas vezes
    expect(out.match(/directLight\.visible/g)!.length).toBeGreaterThanOrEqual(1);
    expect(skipDarkPointLights(out)).toBe(out);
  });
});

describe('reflexo só atrás da água à vista', () => {
  it('apertar a câmera no pedaço deixa cada ponto no mesmo pixel', () => {
    const w = 960;
    const h = 540;
    const cam = new THREE.PerspectiveCamera(40, w / h, 0.5, 600);
    const rect = pixelRect({ x0: 0.4, y0: 0.5, x1: 0.7, y1: 0.8 }, w, h)!;
    const p = cam.projectionMatrix.clone();
    cropProjection(p, rect, w, h);
    for (const v of [new THREE.Vector3(1, 2, -20), new THREE.Vector3(3, 1, -40), new THREE.Vector3(0, 0, -7)]) {
      const a = v.clone().applyMatrix4(cam.projectionMatrix);
      const b = v.clone().applyMatrix4(p);
      expect(rect[0] + ((b.x + 1) / 2) * rect[2]).toBeCloseTo(((a.x + 1) / 2) * w, 6);
      expect(rect[1] + ((b.y + 1) / 2) * rect[3]).toBeCloseTo(((a.y + 1) / 2) * h, 6);
      expect(b.z).toBeCloseTo(a.z, 9);
    }
  });

  it('o pedaço cabe no alvo e some quando não há água', () => {
    expect(pixelRect({ x0: 0, y0: 0, x1: 1, y1: 1 }, 100, 50)).toEqual([0, 0, 100, 50]);
    expect(pixelRect({ x0: 1.5, y0: 0, x1: 1.6, y1: 1 }, 100, 50)).toBeNull();
  });
});

describe('listas do quadro (`FrameScene`)', () => {
  const setup = () => {
    const renderer = { sortObjects: true, shadowMap: { enabled: false, render: () => {} } } as unknown as THREE.WebGLRenderer;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 200);
    camera.position.set(0, 0, 20);
    camera.updateMatrixWorld();
    return { renderer, scene, camera, frame: new FrameScene(renderer, scene) };
  };
  const box = new THREE.BoxGeometry(1, 1, 1);

  it('sólidos antes, transparentes do fundo para a frente, e a árvore volta inteira mesmo com erro num passe', () => {
    const { renderer, scene, camera, frame } = setup();
    const glass = () => new THREE.MeshBasicMaterial({ transparent: true });
    const near = new THREE.Mesh(box, glass());
    near.position.z = 10;
    const far = new THREE.Mesh(box, glass());
    far.position.z = -10;
    const solid = new THREE.Mesh(box, new THREE.MeshStandardMaterial());
    const child = new THREE.Mesh(box, new THREE.MeshStandardMaterial());
    solid.add(child);
    const hidden = new THREE.Mesh(box, new THREE.MeshStandardMaterial());
    hidden.visible = false;
    const light = new THREE.PointLight();
    const group = new THREE.Group();
    group.add(near, far);
    scene.add(group, solid, hidden, light);
    scene.updateMatrixWorld(true);
    const before = scene.children;
    frame.collect(camera);
    let seen: THREE.Object3D[] = [];
    let kids = -1;
    expect(() =>
      frame.run(() => {
        seen = [...scene.children];
        kids = solid.children.length;
        throw new Error('passe com defeito');
      }),
    ).toThrow('passe com defeito');
    expect(seen).toHaveLength(5);
    expect(seen).not.toContain(hidden);
    expect(seen.indexOf(solid)).toBeLessThan(seen.indexOf(far));
    expect(seen.indexOf(far)).toBeLessThan(seen.indexOf(near));
    // o filho já está na lista: não pode ser desenhado de novo dentro do pai
    expect(kids).toBe(0);
    expect(scene.children).toBe(before);
    expect(solid.children).toEqual([child]);
    expect(renderer.sortObjects).toBe(true);
  });

  it('só junta em lote os quadrados vizinhos na ordem de profundidade', () => {
    const { scene, camera, frame } = setup();
    const map = new THREE.Texture();
    const puff = (z: number) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
      s.position.z = z;
      scene.add(s);
      return s;
    };
    const sprites = [-8, -7, -6, 0, 1, 2, 3].map(puff);
    // um vidro no meio: o que está atrás e o que está à frente dele não podem ir no mesmo desenho
    const glass = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ transparent: true }));
    glass.position.z = -3;
    scene.add(glass);
    scene.updateMatrixWorld(true);
    expect(batchable(sprites[0]!)).toBe(true);
    expect(batchable(glass)).toBe(false);
    frame.collect(camera);
    let seen: THREE.Object3D[] = [];
    frame.run(() => (seen = [...scene.children]));
    expect(frame.counts.quads).toBe(2);
    expect(seen).toHaveLength(3);
    expect(seen[1]).toBe(glass);
  });
});

describe('onde a água aparece na tela', () => {
  it('o retângulo cobre toda a água à vista e some quando ela sai do quadro', () => {
    const n = 33;
    const h = new Float32Array(n * n).fill(1);
    for (let z = 10; z < 14; z++) for (let x = 10; x < 20; x++) h[z * n + x] = -1;
    const wet = new WetBlocks(h, n, n, 1, 0, 8);
    const cam = new THREE.PerspectiveCamera(40, 1.6, 0.5, 300);
    const pvOf = (x: number, z: number) => {
      cam.position.set(x, 12, z + 14);
      cam.lookAt(x, 0, z);
      cam.updateMatrixWorld();
      return new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    };
    const pv = pvOf(18, 14);
    const r = wet.screenRect(pv)!;
    for (let z = 10; z < 14; z++)
      for (let x = 10; x < 20; x++) {
        const p = new THREE.Vector3(x, 0, z).applyMatrix4(pv);
        const u = p.x / 2 + 0.5;
        const v = p.y / 2 + 0.5;
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        expect(u).toBeGreaterThanOrEqual(r.x0);
        expect(u).toBeLessThanOrEqual(r.x1);
        expect(v).toBeGreaterThanOrEqual(r.y0);
        expect(v).toBeLessThanOrEqual(r.y1);
      }
    expect(wet.screenRect(pvOf(200, 200))).toBeNull();
  });
});
