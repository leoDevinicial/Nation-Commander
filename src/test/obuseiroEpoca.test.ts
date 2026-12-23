import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import type { ModelLayers } from '../game/render/models/kit.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import { vehicleClass } from '../game/render/vehicleMotion.ts';

const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;
const all = (l: ModelLayers) => tris(l.body) + tris(l.accent) + tris(l.glass);
const cam = new THREE.PerspectiveCamera();
type Rig = { root: THREE.Group; carriage: THREE.Group; wheels: THREE.Mesh[] };
const rigOf = (v: UnitVisual) => (v as unknown as { towed: Rig }).towed;

afterEach(() => {
  setEpochArmies([]);
  disposeUnitModels();
});

describe('Obuseiro BL de 9,2 polegadas (Primeira Grande Guerra)', () => {
  it('é o mesmo para todos os países da época, e o obuseiro do jogo normal não muda', () => {
    const normal = unitModelKey('towed_artillery', 1);
    setEpochArmies(['BRA', 'W1-DEU', 'W1-GBR']);
    expect(unitModelKey('towed_artillery', 1, 0)).toBe(normal);
    expect(unitModelKey('towed_artillery', 1, 1)).toBe('towed_artillery~w1');
    expect(unitModel('towed_artillery', 1, 1)).toBe(unitModel('towed_artillery', 1, 2));
    expect(vehicleClass('towed_artillery', 1, 'towed_artillery~w1')).toBe('aa_truck');
    expect(unitModel('towed_artillery', 1, 0).towed!.gun.lift).toBeUndefined();
  });

  it('peça e caminhão cabem cada um no orçamento e mostram a cor da nação', () => {
    setEpochArmies(['W1-GBR']);
    const m = unitModel('towed_artillery', 1, 0);
    const g = m.towed!.gun;
    let gun = g.wheels.tires.reduce((n, t) => n + tris(t), 0);
    for (const l of [g.base, g.upper.layers, g.cradle.layers, g.barrel.layers, g.ammo, ...g.trails.map((t) => t.layers)]) gun += all(l);
    const truck = all(m.hull) + m.motion.wheels.reduce((n, w) => n + tris(w.geo) * w.at.length, 0);
    expect(gun).toBeLessThanOrEqual(6000);
    expect(truck).toBeLessThanOrEqual(6000);
    for (const l of [m.hull, g.base, g.barrel.layers]) expect(tris(l.accent)).toBeGreaterThan(0);
  });

  it('viaja sobre as rodas e, montada, desce a plataforma ao chão com as rodas deitadas ao lado', () => {
    setEpochArmies(['W1-GBR']);
    const v = new UnitVisual(1, 'towed_artillery', 0, true);
    const rig = rigOf(v);
    const settle = () => {
      for (let i = 0; i < 700; i++) v.update(1 / 60, false, null, 1, false, cam);
      v.group.updateMatrixWorld(true);
    };
    const floor = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o, true).min.y;
    const plate = rig.carriage.children[0]!;
    settle();
    expect(floor(plate)).toBeGreaterThan(0.08);
    for (const w of rig.wheels) expect(floor(w)).toBeCloseTo(0, 1);
    v.setLay(1, 0);
    settle();
    expect(floor(plate)).toBeCloseTo(0, 2);
    for (const w of rig.wheels) {
      const b = new THREE.Box3().setFromObject(w, true);
      expect(b.min.y).toBeGreaterThan(-0.03);
      expect(b.max.y).toBeLessThan(0.2);
    }
    // o cambão recolhe: nada passa da viga da frente
    const bar = v.model.towed!.gun.trails[0]!;
    expect(bar.stow!).toBeGreaterThan(v.model.towed!.gun.hitch[0] - bar.hinge[0]);
    v.dispose();
  });
});
