import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { MACHINE_GUN } from '../../shared/sim/config.ts';
import { MgRig } from '../game/render/mgRig.ts';
import { browningM2 } from '../game/render/models/epochBrowning.ts';
import { vickers } from '../game/render/models/epochMachineGun.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { buildingModel } from '../game/render/models/buildingModels.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { stillSoldiers } from '../game/render/models/soldiers.ts';
import { NestCrews } from '../game/render/NestCrews.ts';
import type { ModelLayers } from '../game/render/models/kit.ts';

/** Equipe de Metralhadora (23/12): a arma assenta no tripé, gira só no setor e não refaz a montagem ao entrar na tela. */
const mat = new THREE.MeshBasicMaterial();
const rigOf = (gun = vickers()) => new MgRig(gun, (l: ModelLayers, n) => [new THREE.InstancedMesh(l.body, mat, n)]);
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

describe('Browning M2 de 1939', () => {
  afterEach(() => {
    setEpochArmies([]);
    disposeUnitModels();
  });
  const tris = (g: THREE.BufferGeometry) => (g.index?.count ?? g.getAttribute('position')?.count ?? 0) / 3;

  it('em 1914 a equipe leva a Vickers; em 1939, a M2, sempre dentro do orçamento', () => {
    setEpochArmies(['W1-GBR', 'W2-GBR']);
    const [old, now] = [unitModel('machine_gun', 1, 0), unitModel('machine_gun', 1, 1)];
    expect(unitModelKey('machine_gun', 1, 1)).toBe('machine_gun~w2-GBR');
    expect([old.mg!.air, now.mg!.air]).toEqual([undefined, true]);
    // 1,65 m a 0,61: bem mais comprida que a Vickers
    expect(now.mg!.muzzle[0] - now.mg!.grips[0]).toBeCloseTo(1.65 * 0.61, 1);
    const m = now.mg!;
    let n = stillSoldiers(now.motion.soldiers).reduce((k, p) => k + tris(p.layers.body) + tris(p.layers.accent), 0);
    for (const [l, c] of [[m.gun, 1], [m.post, 1], [m.leg, 3], [m.box, 1], [m.link, 11], [m.tripod!.bar, 1]] as const) n += c * (tris(l.body) + tris(l.accent));
    expect(n).toBeLessThan(6500);
  });

  it('a boca aponta para a frente, o municiador fica à esquerda e a arma a ar não solta vapor', () => {
    const rig = rigOf(browningM2());
    rig.setLay(1, 0);
    pose(rig, 0, null);
    expect(barrel(rig).x).toBeCloseTo(1, 3);
    const at = new THREE.Vector3().setFromMatrixPosition(rig.place(1, [0, 0, 0], new THREE.Matrix4()));
    expect(at.z).toBeLessThan(-0.3);
    for (let i = 0; i < 200; i++) rig.shot();
    let puffs = 0;
    for (let i = 0; i < 120; i++) puffs += rig.steam(1 / 60);
    expect(puffs).toBe(0);
  });

  it('na virada o ninho troca a dupla e o que tem em volta', () => {
    expect(buildingModel('mg_nest', 1, null, 'britain', null, 1).base).not.toBe(buildingModel('mg_nest', 1, null, 'britain', null, 2).base);
    setEpochArmies(['W1-GBR']);
    const nests = new NestCrews(new THREE.Scene(), () => undefined);
    const sync = () => (nests.begin(), nests.keep(5, 0, true, 0, 0, 0), nests.end(), [...nests.visuals].map((v) => v.modelKey));
    expect(sync()).toEqual(['machine_gun~w1-GBR']);
    setEpochArmies(['W2-GBR']);
    expect(sync()).toEqual(['machine_gun~w2-GBR']);
    nests.dispose();
  });

  it('o explorador de 1939 troca o capacete pelo gorro; o de 1914 e a infantaria, não', () => {
    setEpochArmies(['W1-GBR', 'W2-GBR']);
    const head = (t: 'scout' | 'infantry', o: number) => {
      const s = unitModel(t, 1, o).motion.soldiers!;
      const g = s.parts[s.soldiers[0]!.head]!.body;
      g.computeBoundingBox();
      return g.boundingBox!.max.z;
    };
    expect(head('scout', 1)).toBeLessThan(head('infantry', 1) * 0.75);
    expect(head('scout', 0)).toBeCloseTo(head('infantry', 0), 3);
  });
});
