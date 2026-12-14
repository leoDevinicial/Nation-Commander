import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../../shared/sim/config.ts';
import { BuildingVisual } from '../game/render/BuildingVisuals.ts';
import { damageBudget } from '../game/render/buildingDamage.ts';
import { ModelCollider } from '../game/render/vfx/modelCollider.ts';

const opts = { center: new THREE.Vector2(0, 0), cellSize: 2, mapWidth: 64 };

describe('colisor do modelo (destruição sem engasgo)', () => {
  it('acha a mesma superfície que o Raycaster do three.js, em todos os prédios', () => {
    let rays = 0;
    let wrong = 0;
    const ray = new THREE.Raycaster();
    for (const type of Object.keys(BUILDINGS) as (keyof typeof BUILDINGS)[]) {
      const v = new BuildingVisual(77, type, 0, true, opts);
      v.group.updateMatrixWorld(true);
      const parts = v.bodyParts;
      const col = ModelCollider.from(parts);
      let seed = 3;
      const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 60; i++) {
        const o = new THREE.Vector3((r() - 0.5) * 14, r() * 10, (r() - 0.5) * 14);
        const d = new THREE.Vector3((r() - 0.5) * 4, r() * 4, (r() - 0.5) * 4).sub(o).normalize();
        ray.set(o, d);
        ray.far = 30;
        const a = ray.intersectObject(parts, true)[0];
        const b = col.raycast(o, d, 30);
        rays++;
        // o three só acerta a frente das faces; o colisor acerta os dois lados: pode achar antes, nunca depois
        if (a && (!b || b.t > a.distance + 1e-3)) wrong++;
        if (b) expect(b.point.distanceTo(o.clone().addScaledVector(d, b.t))).toBeLessThan(1e-3);
      }
    }
    expect(rays).toBeGreaterThan(1000);
    expect(wrong).toBe(0);
  });

  it('raio que não passa pelo modelo não acerta nada', () => {
    const col = ModelCollider.from(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2)));
    expect(col.raycast(new THREE.Vector3(5, 5, 5), new THREE.Vector3(0, 1, 0), 50)).toBeNull();
    const hit = col.raycast(new THREE.Vector3(0, 9, 0), new THREE.Vector3(0, -1, 0), 50)!;
    expect(hit.point.y).toBeCloseTo(1, 4);
    expect(Math.abs(hit.normal.y)).toBeCloseTo(1, 4);
  });

  it('um golpe que tira 75% de uma vez monta um estágio de dano por quadro', () => {
    const v = new BuildingVisual(5, 'barracks', 0, true, opts);
    v.noteHit(6, 0);
    const cam = new THREE.PerspectiveCamera();
    const levels: number[] = [];
    for (let k = 0; k < 4; k++) {
      damageBudget.left = 2;
      v.update(1 / 60, 1, 0.2, false, cam, null, false, false, true);
      levels.push(v.damageLevel);
    }
    expect(levels).toEqual([1, 2, 3, 3]);
    // reparo volta de uma vez
    damageBudget.left = 2;
    v.update(1 / 60, 1, 1, false, cam, null, false, false, true);
    expect(v.damageLevel).toBe(0);
  });
});
