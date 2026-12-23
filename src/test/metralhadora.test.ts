import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MACHINE_GUN } from '../../shared/sim/config.ts';
import { MgRig } from '../game/render/mgRig.ts';
import { vickers } from '../game/render/models/epochMachineGun.ts';
import type { ModelLayers } from '../game/render/models/kit.ts';

/** Equipe de Metralhadora (23/12): a arma assenta no tripé, gira só no setor e não refaz a montagem ao entrar na tela. */
const mat = new THREE.MeshBasicMaterial();
const rigOf = () => new MgRig(vickers(), (l: ModelLayers, n) => [new THREE.InstancedMesh(l.body, mat, n)]);
const pose = (rig: MgRig, dt: number, aim: number | null) => {
  rig.step(dt, aim);
  const id = new THREE.Matrix4();
  rig.hold(0, new THREE.Matrix4(), id, id);
  rig.hold(1, new THREE.Matrix4(), id, id);
  rig.write();
};
const barrel = (rig: MgRig) => new THREE.Vector3(1, 0, 0).transformDirection(rig.gunM);

describe('montagem da metralhadora', () => {
  it('já montada, aparece montada; o cano aponta para a frente', () => {
    const rig = rigOf();
    rig.setLay(1, 0);
    pose(rig, 0, null);
    expect(rig.d).toBe(1);
    expect(barrel(rig).x).toBeCloseTo(1, 3);
  });

  it('em marcha, vai no ombro virada para trás; monta aos poucos', () => {
    const rig = rigOf();
    pose(rig, 1 / 60, null);
    expect(barrel(rig).x).toBeLessThan(-0.5);
    rig.setLay(1, 0);
    let last = rig.d;
    for (let i = 0; i < MACHINE_GUN.laySeconds * 60; i++) {
      pose(rig, 1 / 60, null);
      expect(rig.d - last).toBeLessThan(0.03);
      last = rig.d;
    }
    expect(rig.d).toBe(1);
  });

  it('segue o alvo só dentro do setor', () => {
    const rig = rigOf();
    rig.setLay(1, 0);
    pose(rig, 0, null);
    for (let i = 0; i < 120; i++) pose(rig, 1 / 60, 1.5);
    const d = barrel(rig);
    expect(Math.atan2(d.z, d.x)).toBeCloseTo(MACHINE_GUN.arc, 2);
  });
});
