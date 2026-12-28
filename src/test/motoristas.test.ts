import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import type { UnitType } from '../../shared/sim/config.ts';
import { DriverRig, type DriverInput } from '../game/render/driverRig.ts';
import type { DriverSeat } from '../game/render/models/vehicleKit.ts';
import { EPOCH_VEHICLE_SIZE } from '../game/render/models/enlarge.ts';
import { epochArmyOf, setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { unitModel } from '../game/render/models/unitModels.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';

const mesh = (l: { body: THREE.BufferGeometry }) => [new THREE.Mesh(l.body)];
/** Posto de alavancas (o do Renault até 28/12, quando a escotilha dele fechou). */
const LEVERS: DriverSeat = { hip: [0.6, 0.46, 0], scale: 0.644, lean: 0.04, control: { kind: 'levers', at: [0.736, 0.354, 0], r: 0.22, tilt: 0.35 } };
const still: DriverInput = { steer: 0, speed: 0, jolt: 0 };

describe('condutores e tamanho dos veículos da Grande Guerra', () => {
  beforeEach(() => setEpochArmies(['W1-GBR', 'W1-DEU']));

  it('todo veículo aberto tem alguém dirigindo; o jogo normal não muda', () => {
    for (const t of ['mobile_aa', 'transport_ship'] as UnitType[]) expect(unitModel(t, 1, 0).driver, t).toBeDefined();
    // o Renault anda de escotilha fechada (28/12)
    expect(unitModel('tank', 1, 0).driver).toBeUndefined();
    setEpochArmies(['W2-GBR', 'W2-DEU']);
    expect(unitModel('transport_ship', 1, 0).driver).toBeDefined();
    setEpochArmies([]);
    expect(unitModel('mobile_aa', 1, 0).driver).toBeUndefined();
    expect(unitModel('mobile_aa', 1, 0).size).toBeUndefined();
  });

  it('no volante: as mãos giram o aro, trocam uma de cada vez e não se soltam dele', () => {
    const seat = unitModel('mobile_aa', 1, 0).driver!;
    const rig = new DriverRig(seat, epochArmyOf(0, 1)!, 1, mesh);
    const at = new THREE.Vector3(...seat.control.at).sub(new THREE.Vector3(...seat.hip)).divideScalar(seat.scale);
    const r = seat.control.r / seat.scale;
    const last = rig.grips.map((g) => g.hand.clone());
    let swaps = 0;
    let turned = 0;
    let far = 0;
    for (let i = 0; i < 60 * 12; i++) {
      const t = i / 60;
      rig.update(1 / 60, { steer: Math.sin(t * 1.1) * 0.6, speed: Math.min(2, t), jolt: Math.sin(t * 20) * 3 });
      turned = Math.max(turned, Math.abs(rig.turn.x));
      const g = rig.grips;
      if (g.some((h) => h.swapping)) swaps++;
      g.forEach((h, j) => {
        expect(last[j]!.distanceTo(h.hand)).toBeLessThan(0.09);
        last[j]!.copy(h.hand);
        if (!h.swapping) far = Math.max(far, Math.abs(h.hand.distanceTo(at) - r));
      });
      // o braço nunca estica: o antebraço termina onde está a mão
      rig.group.updateMatrixWorld(true);
      for (const c of rig.group.children) expect(Number.isFinite(c.matrix.elements[12]!)).toBe(true);
    }
    expect(turned).toBeGreaterThan(1.5);
    expect(swaps).toBeGreaterThan(20);
    expect(far).toBeLessThan(0.02);
  });

  it('nas alavancas, vira puxando a alavanca do lado de dentro da curva', () => {
    const rig = new DriverRig(LEVERS, epochArmyOf(0, 1)!, 1, mesh);
    for (let i = 0; i < 120; i++) rig.update(1 / 60, { ...still, speed: 1.5 });
    const [r0, l0] = rig.grips.map((g) => g.hand.x);
    for (let i = 0; i < 90; i++) rig.update(1 / 60, { ...still, speed: 1.5, steer: 0.6 });
    const [r1, l1] = rig.grips.map((g) => g.hand.x);
    expect(r1!).toBeLessThan(r0! - 0.05);
    expect(Math.abs(l1! - l0!)).toBeLessThan(0.03);
  });

  it('os veículos de terra da época são maiores, com o mesmo desenho e no chão', () => {
    for (const w of [1, 2]) {
      setEpochArmies([`W${w}-GBR`, `W${w}-DEU`]);
      for (const t of ['tank', 'apc', 'mobile_aa', 'towed_artillery'] as UnitType[]) {
        const m = unitModel(t, 1, 0);
        expect(m.size, t).toBe(EPOCH_VEHICLE_SIZE);
        // pedir de novo não amplia outra vez
        expect(unitModel(t, 1, 0)).toBe(m);
      }
    }
  });

  it('o condutor anda com o veículo e some quando ele é destruído', () => {
    const v = new UnitVisual(1, 'mobile_aa', 0, true, 1);
    const cam = new THREE.PerspectiveCamera();
    for (let i = 0; i < 60; i++) {
      v.renderPos.x += 0.03;
      v.update(1 / 60, true, null, 1, false, cam);
    }
    v.beginDeath();
    let seen = false;
    v.group.traverseVisible((o) => {
      if ((o as THREE.Mesh).geometry && o.parent?.scale.x === unitModel('mobile_aa', 1, 0).driver!.scale) seen = true;
    });
    expect(seen).toBe(false);
  });
});
