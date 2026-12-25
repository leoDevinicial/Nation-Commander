import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { reachable } from '../../shared/sim/MapGen.ts';
import { Simulation } from '../../shared/sim/Simulation.ts';
import { Terrain } from '../../shared/sim/config.ts';
import { generateMatchMap } from '../../shared/sim/matchMap.ts';
import type { ModelLayers } from '../game/render/models/kit.ts';
import { higgins } from '../game/render/models/epochHiggins.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { mountainDepth, reliefHeight } from '../game/render/relief.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';

const cam = new THREE.PerspectiveCamera();
const tris = (l: ModelLayers) => [l.body, l.accent, l.glass].reduce((n, g) => n + (g.getAttribute('position')?.count ?? 0) / 3, 0);
const rampOf = (v: UnitVisual) => (v as unknown as { ramp: THREE.Group }).ramp;

describe('lancha de desembarque Higgins (1939)', () => {
  afterEach(() => {
    setEpochArmies([]);
    disposeUnitModels();
  });

  it('cabe no orçamento, leva a cor da nação e o piso do porão fica acima da água', () => {
    const m = higgins();
    expect(tris(m.hull) + tris(m.ramp.layers)).toBeLessThan(6200);
    for (const l of [m.hull, m.ramp.layers]) expect(l.accent.getAttribute('position').count).toBeGreaterThan(0);
    // raio de cima para baixo no meio do porão: encontra o piso, seco
    const hit = new THREE.Raycaster(new THREE.Vector3(0.9, 3, 0.06), new THREE.Vector3(0, -1, 0)).intersectObject(new THREE.Mesh(m.hull.body))[0]!;
    expect(hit.point.y).toBeGreaterThan(0.06);
    expect(hit.point.y).toBeLessThan(0.15);
  });

  it('é a mesma para todos os países em 1939; o lanchão de 1914 e o navio de hoje não mudam', () => {
    setEpochArmies(['W1-GBR', 'W2-USA', 'W2-JPN', null]);
    expect(unitModelKey('transport_ship', 1, 0)).toBe('transport_ship~w1');
    expect(unitModel('transport_ship', 1, 1)).toBe(unitModel('transport_ship', 1, 2));
    expect(unitModel('transport_ship', 1, 1).ramp).toBeDefined();
    for (const o of [0, 3]) expect(unitModel('transport_ship', 1, o).ramp).toBeUndefined();
  });

  it('no mar aberto a rampa fica fechada; junto da praia, vira a proa para a terra e a baixa; ao sair, recolhe', () => {
    setEpochArmies(['W2-USA']);
    const v = new UnitVisual(1, 'transport_ship', 0, true, 1);
    let shore = 99;
    v.ground = { height: (_x, z) => (z > shore ? 0 : -0.7), surface: () => 'dry' };
    const go = (secs: number, moving: boolean) => {
      for (let t = 0; t < secs; t += 0.05) v.update(0.05, moving, null, 1, false, cam);
    };
    const { up, down } = v.model.ramp!;
    go(5, false);
    expect(rampOf(v).rotation.z).toBeCloseTo(up, 2);
    go(1, true);
    shore = 3;
    go(12, false);
    expect(Math.sin(v.drawnFacing)).toBeGreaterThan(0.98);
    expect(rampOf(v).rotation.z).toBeCloseTo(down, 2);
    go(12, true);
    expect(rampOf(v).rotation.z).toBeCloseTo(up, 2);
    expect(Math.cos(v.drawnFacing)).toBeGreaterThan(0.98);
  });

  it('num desembarque de verdade a rampa baixa voltada para a ilha', () => {
    setEpochArmies(['W2-USA']);
    let landed = 0;
    for (const seed of [1, 2, 3, 4]) {
      const map = generateMatchMap(seed, { nations: 2, type: 'islands' });
      const sim = new Simulation({ map, playerCount: 2, startingUnits: ['infantry'] });
      const W = map.width;
      const coast = (slot: number) => [...reachable(map, map.spawns[slot]!)].flatMap((i) => [i - 1, i + 1, i - W, i + W]).filter((n) => map.terrain[n] === Terrain.Water);
      const cell = (n: number) => sim.grid.cellCenter({ cx: n % W, cy: Math.floor(n / W) });
      sim.setWar(0, 1, true);
      const ship = sim.addUnit('transport_ship', 0, cell(coast(0)[0]!));
      const troop = sim.units.find((u) => u.owner === 0 && u.type === 'infantry')!;
      sim.units.splice(sim.units.indexOf(troop), 1);
      ship.cargo = [troop];
      const to = coast(1);
      const land = cell(to[Math.floor(to.length / 2)]!);
      expect(sim.applyCommand(0, { type: 'unload', shipId: ship.id, x: land.x, y: land.y })).toBeNull();
      for (let n = 0; n < 3000 && ship.order.kind === 'unload'; n++) sim.step();
      expect(ship.cargo).toHaveLength(0);
      const relief = mountainDepth(map);
      const v = new UnitVisual(1, 'transport_ship', 0, true, 1);
      v.ground = { height: (x, z) => reliefHeight(map, relief, x, z), surface: () => 'dry' };
      v.renderPos.set(ship.pos.x, ship.pos.y);
      v.facing = ship.facing;
      for (let t = 0; t < 14; t += 0.05) v.update(0.05, false, null, 1, false, cam);
      if (rampOf(v).rotation.z < v.model.ramp!.down + 0.05) landed++;
    }
    expect(landed).toBe(4);
  });
});
