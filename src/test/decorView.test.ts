import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DecorClass, DecorView, compactInstances, countFor } from '../game/render/decorView.ts';

/**
 * Recorte da decoração pela vista (19/12, `render/decorView.ts`): só desempenho. Nenhuma árvore, arbusto ou pedra que
 * um passe enxergaria pode sair do que esse passe desenha.
 */
describe('recorte da decoração pela vista', () => {
  const CS = 2;
  const W = 96 * CS;
  // uma "árvore" em cada célula, algumas no limite entre blocos (a copa passa para o bloco vizinho)
  const trees: THREE.Box3[] = [];
  for (let z = 0; z < 96; z++) {
    for (let x = 0; x < 96; x++) {
      const cx = x * CS + (x % 16 === 15 ? 1.9 : 1);
      const cz = z * CS + 1;
      trees.push(new THREE.Box3(new THREE.Vector3(cx - 1.6, 0, cz - 1.6), new THREE.Vector3(cx + 1.6, 6, cz + 1.6)));
    }
  }
  const build = (): { view: DecorView; chunks: number[] } => {
    const view = new DecorView(W, W, CS);
    const center = new THREE.Vector3();
    const chunks = trees.map((b) => {
      b.getCenter(center);
      const c = view.chunkOf(center.x, center.z);
      view.grow(c, b);
      return c;
    });
    return { view, chunks };
  };
  const frustumOf = (cam: THREE.Camera): THREE.Frustum => {
    cam.updateMatrixWorld();
    return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  };
  const rng = (() => {
    let s = 12345;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  })();

  it('o mapa de 96 vira 6×6 blocos de 16 células', () => {
    const view = new DecorView(W, W, CS);
    expect([view.nx, view.nz]).toEqual([6, 6]);
    expect(view.chunkOf(-5, -5)).toBe(0);
    expect(view.chunkOf(W + 5, W + 5)).toBe(35);
  });

  it('toda árvore que a câmera, o reflexo ou a sombra enxergam fica num bloco visível para esse passe', () => {
    const { view, chunks } = build();
    const sun = new THREE.DirectionalLight();
    const shadowCam = sun.shadow.camera as THREE.OrthographicCamera;
    const mirrorY = -0.25;
    for (let k = 0; k < 40; k++) {
      const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 600);
      const target = new THREE.Vector3(rng() * W, 0, rng() * W);
      const dist = 12 + rng() * 100;
      const yaw = rng() * Math.PI * 2;
      const pitch = 0.15 + rng() * 1.2;
      cam.position.set(target.x + Math.cos(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, target.z + Math.sin(yaw) * Math.cos(pitch) * dist);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      sun.position.set(target.x + 50, 100, target.z + 30);
      sun.target.position.copy(target);
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
      const half = 24 + rng() * 60;
      Object.assign(shadowCam, { left: -half, right: half, top: half, bottom: -half, near: 10, far: 260 });
      shadowCam.updateProjectionMatrix();
      sun.shadow.updateMatrices(sun);
      view.classify(cam, mirrorY, sun.shadow.getFrustum());
      // câmera do reflexo como o Reflector do three.js a monta (posição e alvo espelhados na água)
      const mirror = cam.clone();
      mirror.position.set(cam.position.x, 2 * mirrorY - cam.position.y, cam.position.z);
      mirror.up.set(0, -1, 0);
      mirror.lookAt(target.x, 2 * mirrorY - target.y, target.z);
      const main = frustumOf(cam);
      const refl = frustumOf(mirror);
      const shadow = sun.shadow.getFrustum();
      trees.forEach((b, i) => {
        const cls = view.cls[chunks[i]!]!;
        if (main.intersectsBox(b)) expect(cls).toBe(DecorClass.Main);
        if (refl.intersectsBox(b)) expect(cls).toBeLessThanOrEqual(DecorClass.Mirror);
        if (shadow.intersectsBox(b)) expect(cls).toBeLessThanOrEqual(DecorClass.Other);
      });
    }
  });

  it('recorta de verdade: com a câmera perto, a maior parte dos blocos sai', () => {
    const { view } = build();
    const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 600);
    cam.position.set(40, 30, 40);
    cam.lookAt(30, 0, 30);
    cam.updateMatrixWorld();
    expect(view.classify(cam, null, null)).toBe(true);
    const none = [...view.cls].filter((c) => c === DecorClass.None).length;
    expect(none).toBeGreaterThan(view.cls.length / 2);
    // o volume de recorte das malhas envolve toda árvore de bloco visível (e não o mapa inteiro)
    const sphere = view.visibleSphere(new THREE.Sphere());
    expect(sphere.radius).toBeLessThan(W * 0.6);
    const corner = new THREE.Vector3();
    const { chunks } = build();
    trees.forEach((b, i) => {
      if (view.cls[chunks[i]!] === DecorClass.None) return;
      for (let k = 0; k < 8; k++) {
        corner.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z);
        expect(corner.distanceTo(sphere.center)).toBeLessThanOrEqual(sphere.radius + 1e-6);
      }
    });
    // a mesma vista de novo não muda nada (nenhum buffer para mandar)
    expect(view.classify(cam, null, null)).toBe(false);
    // a sonda de ambiente olha em volta: tudo visível
    expect(view.classify(cam, null, null, true)).toBe(true);
    expect([...view.cls].every((c) => c === DecorClass.Main)).toBe(true);
  });

  it('o buffer fica na ordem das classes, sem as escondidas e sem repetir instância', () => {
    const n = 500;
    const base = new Float32Array(n * 16).map((_, j) => Math.floor(j / 16) + (j % 16) / 100);
    const colors = new Float32Array(n * 3).map((_, j) => Math.floor(j / 3));
    const hidden = new Uint8Array(n).map(() => (rng() < 0.2 ? 1 : 0));
    const chunk = new Uint16Array(n).map(() => Math.floor(rng() * 9));
    const cls = new Uint8Array(9).map(() => Math.floor(rng() * 4));
    const dst = new Float32Array(n * 16);
    const dstC = new Float32Array(n * 3);
    const [c0, c01, total] = compactInstances(base, colors, hidden, chunk, cls, dst, dstC);
    const want = (k: number) => [...Array(n).keys()].filter((i) => !hidden[i] && cls[chunk[i]!] === k);
    expect(c0).toBe(want(0).length);
    expect(c01).toBe(c0 + want(1).length);
    expect(total).toBe(c01 + want(2).length);
    const ids = [...Array(total).keys()].map((j) => dst[j * 16]!);
    expect(ids.slice(0, c0)).toEqual(want(0));
    expect(ids.slice(c0, c01)).toEqual(want(1));
    expect(ids.slice(c01, total)).toEqual(want(2));
    // matriz inteira e cor da mesma instância
    for (let j = 0; j < total; j++) {
      expect(dst[j * 16 + 15]).toBeCloseTo(ids[j]! + 0.15);
      expect(dstC[j * 3 + 2]).toBe(ids[j]);
    }
  });

  it('cada passe desenha o seu prefixo: câmera, reflexo e o resto', () => {
    const main = new THREE.PerspectiveCamera();
    const mirror = new THREE.PerspectiveCamera();
    const other = new THREE.OrthographicCamera();
    const counts: [number, number, number] = [10, 14, 30];
    expect(countFor(main, main, mirror, counts)).toBe(10);
    expect(countFor(mirror, main, mirror, counts)).toBe(14);
    expect(countFor(other, main, mirror, counts)).toBe(30);
    expect(countFor(main, null, null, counts)).toBe(30);
  });
});
