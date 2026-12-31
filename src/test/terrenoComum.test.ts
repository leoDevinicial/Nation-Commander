import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { InstanceArena, letGo, moveIn, replaceWhole, type Slot } from '../game/render/instanceArena.ts';
import { SolidBatch } from '../game/render/SolidBatch.ts';
import { TerritoryLayer } from '../game/render/TerritoryLayer.ts';

describe('terreno comum dos lotes (31/12)', () => {
  it('nenhuma vaga em uso pisa em outra, com lotes crescendo, saindo e voltando', () => {
    const arena = new InstanceArena();
    let seed = 7;
    const rnd = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
    const live: Slot[] = [];
    const check = (): void => {
      const by = new Map<unknown, Slot[]>();
      for (const s of live) by.set(s.page, [...(by.get(s.page) ?? []), s]);
      for (const list of by.values()) {
        list.sort((a, b) => a.at - b.at);
        for (let i = 0; i < list.length; i++) {
          expect(list[i]!.at + list[i]!.cap).toBeLessThanOrEqual(list[i]!.page.size);
          if (i) expect(list[i]!.at).toBeGreaterThanOrEqual(list[i - 1]!.at + list[i - 1]!.cap);
        }
      }
    };
    for (let k = 0; k < 1500; k++) {
      const what = rnd(3);
      if (what === 0 || live.length < 5) live.push(arena.take(rnd(2) ? 16 : 12, 1 + rnd(90)));
      else if (what === 1) arena.give(live.splice(rnd(live.length), 1)[0]!);
      else {
        const i = rnd(live.length);
        live[i] = arena.grow(live[i]!, live[i]!.cap + 1, live[i]!.cap);
        if (live[i]!.cap > 600) arena.give(live.splice(i, 1)[0]!);
      }
      if (k % 50 === 0) check();
    }
    check();
  });

  it('lote que cresce leva junto o que já tinha, e a malha percebe a troca de vaga', () => {
    const arena = new InstanceArena();
    const a = arena.take(16, 4);
    a.view.set(Float32Array.from({ length: 64 }, (_, i) => i));
    const before = a.attribute(16);
    const b = arena.grow(a, 5, 4);
    expect(b.cap).toBe(8);
    expect([...b.view.subarray(0, 64)]).toEqual(Array.from({ length: 64 }, (_, i) => i));
    expect(b.attribute(16)).not.toBe(before);
    expect(b.attribute(16).offset).toBe(b.at * 16);
  });

  it('muitos lotes que mudam no mesmo quadro moram em poucas páginas', () => {
    const batch = new SolidBatch();
    const mats = Array.from({ length: 120 }, () => new THREE.MeshStandardMaterial());
    const geo = new THREE.BoxGeometry();
    const meshes = mats.map((m) => new THREE.Mesh(geo, m));
    batch.begin();
    for (const m of meshes) batch.add(m);
    batch.end();
    const pages = new Set((batch.group.children as THREE.InstancedMesh[]).map((m) => (m.instanceMatrix as unknown as THREE.InterleavedBufferAttribute).data));
    expect(batch.group.children.length).toBe(120);
    expect(pages.size).toBe(1);
  });

  it('malha devolvida não leva a página dos outros', () => {
    const arena = new InstanceArena();
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3);
    mesh.setMatrixAt(2, new THREE.Matrix4().makeTranslation(1, 2, 3));
    moveIn(mesh, arena);
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(2, m);
    expect(m.elements.slice(12, 15)).toEqual([1, 2, 3]);
    const page = (mesh.instanceMatrix as unknown as THREE.InterleavedBufferAttribute).data;
    let seen: unknown = null;
    mesh.addEventListener('dispose', () => (seen = mesh.instanceMatrix));
    mesh.dispose();
    expect((seen as { data?: unknown }).data).toBeUndefined();
    expect(seen).not.toBe(page);
    // e a vaga volta a servir
    expect(arena.take(16, 4).at).toBe(0);
    letGo(mesh);
  });

  it('buffer reescrito inteiro troca de memória; trecho parcial e outros alvos seguem como eram', () => {
    const log: string[] = [];
    const gl = {
      ARRAY_BUFFER: 1,
      DYNAMIC_DRAW: 9,
      bufferData: (t: number, d: Float32Array, u: number) => log.push(`novo ${t} ${d.length} ${u}`),
      bufferSubData: (t: number, at: number, d: Float32Array, from?: number, n?: number) => log.push(`parte ${t} ${at} ${from ?? '-'} ${n ?? d.length}`),
    } as unknown as WebGL2RenderingContext;
    replaceWhole(gl);
    replaceWhole(gl);
    const a = new Float32Array(8);
    gl.bufferSubData(1, 0, a);
    gl.bufferSubData(1, 0, a, 0, 4);
    gl.bufferSubData(1, 16, a, 4, 4);
    gl.bufferSubData(2, 0, a);
    expect(log).toEqual(['novo 1 8 9', 'parte 1 0 0 4', 'parte 1 16 4 4', 'parte 2 0 - 8']);
  });
});

describe('fronteiras (31/12)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('só são refeitas quando algo muda no que o jogador vê', () => {
    const ctx = { createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => {} };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    const W = 8;
    const layer = new TerritoryLayer(W, W, 2, () => 0);
    const land = new Int8Array(W * W).fill(-1);
    const seen = new Uint8Array(W * W).fill(0);
    land[9] = 0;
    seen[9] = 2;
    const borders = (): THREE.Mesh => layer.group.children[layer.group.children.length - 1] as THREE.Mesh;
    layer.update(land, seen);
    const first = borders();
    // território inimigo em terra que ainda não se viu, longe da fronteira
    land[60] = 1;
    layer.update(land.slice(), seen);
    expect(borders()).toBe(first);
    // vizinho que encosta na fronteira à vista muda de dono, mas o lado já era fronteira
    land[10] = 1;
    layer.update(land.slice(), seen);
    expect(borders()).toBe(first);
    // descoberto: aparece
    seen[60] = 1;
    layer.update(land.slice(), seen);
    expect(borders()).not.toBe(first);
    // o meu território cresce: o lado do meio deixa de ser fronteira
    const second = borders();
    land[10] = 0;
    seen[10] = 2;
    layer.update(land.slice(), seen);
    expect(borders()).not.toBe(second);
  });
});
