import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CameraController } from '../game/render/CameraController.ts';

const W = 844;
const H = 390;

function setup(yaw = 0.7, distance = 48) {
  const cam = new THREE.PerspectiveCamera(40, W / H, 0.5, 600);
  const c = new CameraController(cam, 400, 400);
  c.lookAt(200, 200);
  c.yaw = yaw;
  c.distance = distance;
  return { cam, c };
}

/** Chão sob um ponto da tela pela câmera de verdade (a mesma conta do clique). */
function ground(cam: THREE.PerspectiveCamera, c: CameraController, nx: number, ny: number): THREE.Vector3 {
  c.apply();
  cam.updateMatrixWorld();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(nx, ny), cam);
  return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3())!;
}

describe('câmera no toque', () => {
  it('o chão sob o dedo continua sob o dedo ao arrastar, em qualquer giro, zoom e canto da tela', () => {
    for (const yaw of [0, 0.7, 2.4, -1.9])
      for (const d of [16, 48, 110])
        for (const [x0, y0, x1, y1] of [
          [0, 0, 0.3, 0.2],
          [-0.8, 0.7, -0.4, 0.5],
          [0.6, -0.8, 0.5, -0.1],
        ] as const) {
          const { cam, c } = setup(yaw, d);
          const before = ground(cam, c, x0, y0);
          c.drag(x0, y0, x1, y1);
          expect(ground(cam, c, x1, y1).distanceTo(before)).toBeLessThan(1e-3);
        }
  });

  it('a pinça amplia e gira em volta do ponto entre os dedos', () => {
    const { cam, c } = setup();
    const before = ground(cam, c, 0.5, -0.4);
    c.pinch(0.7, 0.3, 0.5, -0.4, 0.45, -0.3);
    expect(c.distance).toBeCloseTo(33.6);
    expect(ground(cam, c, 0.45, -0.3).distanceTo(before)).toBeLessThan(1e-3);
  });

  it('no limite do zoom a pinça não empurra o mapa', () => {
    const { c } = setup(0.7, 16);
    c.pinch(0.5, 0, 0.5, 0.5, 0.5, 0.5);
    expect(c.distance).toBe(16);
    expect(c.target.x).toBeCloseTo(200);
    expect(c.target.z).toBeCloseTo(200);
  });

  it('o deslize anda a mesma distância a 30, 60 ou 120 quadros, para sozinho e na hora em que se pede', () => {
    const run = (fps: number) => {
      const { c } = setup();
      c.glide(900, 0, H / 2);
      for (let i = 0; i < fps * 3; i++) c.tick(1 / fps);
      expect(c.gliding).toBe(false);
      return Math.hypot(c.target.x - 200, c.target.z - 200);
    };
    const [a, b, d] = [run(30), run(60), run(120)];
    expect(a).toBeGreaterThan(5);
    expect(Math.abs(a - b)).toBeLessThan(a * 0.02);
    expect(Math.abs(b - d)).toBeLessThan(a * 0.02);
    const { c } = setup();
    c.glide(900, 0, H / 2);
    c.tick(1 / 60);
    c.stopGlide();
    const x = c.target.x;
    c.tick(1 / 60);
    expect(c.target.x).toBe(x);
  });

  it('teclado, minimapa e borda do mapa encerram o deslize', () => {
    const { c } = setup();
    c.glide(900, 0, H / 2);
    c.lookAt(100, 100);
    expect(c.gliding).toBe(false);
    c.glide(900, 0, H / 2);
    c.drive(1, 0, 0, 1 / 60);
    expect(c.gliding).toBe(false);
  });

  it('na visão rasante o dedo no horizonte ainda move o mapa', () => {
    const { c } = setup(0, 4);
    c.closeUp = true;
    for (let i = 0; i < 200; i++) c.tick(1 / 30);
    c.drag(0, 0.95, 0.2, 0.95);
    expect(Math.hypot(c.target.x - 200, c.target.z - 200)).toBeGreaterThan(0.05);
    expect(Math.hypot(c.target.x - 200, c.target.z - 200)).toBeLessThan(5);
  });
});
