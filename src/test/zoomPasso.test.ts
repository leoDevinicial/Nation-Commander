import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CameraController } from '../game/render/CameraController.ts';

describe('passo de zoom', () => {
  it('chega à mesma distância do zoom direto, sem salto, e soma passos seguidos', () => {
    const step = new CameraController(new THREE.PerspectiveCamera(), 200, 200);
    const jump = new CameraController(new THREE.PerspectiveCamera(), 200, 200);
    for (let i = 0; i < 3; i++) {
      step.zoomStep(1.12);
      jump.zoom(1.12);
    }
    let last = step.distance;
    step.tick(1 / 60);
    expect(step.distance).toBeGreaterThan(last);
    for (let i = 0; i < 40; i++) {
      last = step.distance;
      step.tick(1 / 60);
      expect(step.distance).toBeGreaterThanOrEqual(last);
    }
    expect(step.distance).toBeCloseTo(jump.distance, 6);
  });

  it('a pinça e o zoom suave tomam o lugar do passo em curso', () => {
    const c = new CameraController(new THREE.PerspectiveCamera(), 200, 200);
    c.zoomStep(1.5);
    c.zoom(0.5);
    const d = c.distance;
    for (let i = 0; i < 30; i++) c.tick(1 / 60);
    expect(c.distance).toBe(d);
  });
});
