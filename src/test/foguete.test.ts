import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { sizeIn } from '../../shared/sim/config.ts';
import { buildingModel } from '../game/render/models/buildingModels.ts';
import { armAngle, RAISED_AT, rocketAngle, rocketHeading, rocketPose, TABLE, V2_BASE, V2_SCALE, v2Model } from '../game/render/models/epochRocket.ts';
import { EPOCH_STYLES } from '../game/render/models/europeHomes.ts';
import { RocketPads, type PadPhase } from '../game/render/RocketPads.ts';

const box = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);

describe('V-2 e a base de foguetes de 1939', () => {
  it('o foguete deitado não toca o chão, cabe no terreno e fica de pé no centro da mesa', () => {
    const half = sizeIn('missile_silo', true);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    for (let k = 0; k <= 1.0001; k += 0.02) {
      rocketPose(rocketAngle(k), pos, quat);
      const b = box(v2Model().body.applyMatrix4(new THREE.Matrix4().compose(pos, quat, new THREE.Vector3().setScalar(V2_SCALE))));
      expect(b.min.y).toBeGreaterThan(0.1);
      expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z)).toBeLessThan(half);
    }
    expect(Math.hypot(pos.x, pos.z)).toBeLessThan(1e-6);
    expect(pos.y).toBeCloseTo(TABLE + V2_BASE * V2_SCALE, 5);
    // a decolagem começa no mesmo giro: nada de salto entre a mesa e o voo
    expect(rocketHeading(new THREE.Vector3(0, 1, 0), new THREE.Quaternion()).angleTo(quat)).toBeLessThan(1e-4);
  });

  it('o braço sobe com o foguete, solta e deita vazio antes do fim do preparo', () => {
    expect(armAngle(0)).toBe(0);
    expect(armAngle(RAISED_AT)).toBeCloseTo(Math.PI / 2, 5);
    expect(armAngle(1)).toBeCloseTo(0, 5);
    for (let k = 0.02; k < 1; k += 0.02) expect(Math.abs(armAngle(k) - armAngle(k - 0.02))).toBeLessThan(0.17);
  });

  it('é a mesma base para todos os países, dentro do terreno e no orçamento', () => {
    const half = sizeIn('missile_silo', true);
    for (const level of [1, 2]) {
      const m = buildingModel('missile_silo', level, null, 'france', null, 2);
      for (const st of EPOCH_STYLES) expect(buildingModel('missile_silo', level, null, st, null, 2)).toBe(m);
      let tris = 0;
      for (const l of [m.base, m.detail!, m.ground!, m.still!])
        for (const g of [l.body, l.accent, l.glass]) {
          if (!g.getAttribute('position')) continue;
          tris += g.getAttribute('position').count / 3;
          const b = box(g);
          expect(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z)).toBeLessThan(half);
        }
      expect(tris).toBeLessThan(level === 1 ? 6900 : 9000);
    }
    // no jogo normal, o silo de sempre
    expect(buildingModel('missile_silo', 1).hatch).toHaveLength(2);
  });

  it('a carreta mostra o foguete que espera e o entrega ao lançamento', () => {
    const scene = new THREE.Scene();
    const pads = new RocketPads(scene);
    pads.begin();
    pads.keep(7, 0, new THREE.Vector3(3, 0, 4));
    pads.end();
    const root = scene.children[0] as THREE.Group;
    const [arm, rocket] = [root.children[0]!.children[0]!, root.children[1]!];
    const show = (phase: PadPhase, stock: number | null) => {
      pads.update(
        () => phase,
        () => stock,
      );
      return rocket.visible;
    };
    expect(show(null, 1)).toBe(true);
    expect(show(null, 0)).toBe(false);
    // base de outro país: o estoque dele não é conhecido, e a carreta não o entrega
    expect(show(null, null)).toBe(true);
    expect(show({ stage: 'preparing', k: 0.4 }, 1)).toBe(false);
    expect(arm.rotation.z).toBeGreaterThan(0.5);
    pads.begin();
    pads.end();
    expect(scene.children).toHaveLength(0);
  });
});
