import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { civilianMotion, recruitMotion, LEG } from '../game/render/models/soldiers.ts';
import { newWalkerState, WalkerBatch, type WalkerStyle } from '../game/render/walkers.ts';

const mats = { body: new THREE.MeshBasicMaterial(), accent: new THREE.MeshBasicMaterial(), glass: new THREE.MeshBasicMaterial() };

/** Anda em linha reta a `speed` e devolve o maior escorregão do pé de apoio e a variação de altura do quadril. */
function walk(style: WalkerStyle, speed: number) {
  const motion = style === 'civil' ? civilianMotion() : recruitMotion();
  const batch = new WalkerBatch(motion, mats, 1, style);
  const s = newWalkerState(3.7, 0);
  const feet = (batch as unknown as { feetMesh: THREE.InstancedMesh }).feetMesh;
  const torso = (batch as unknown as { parts: THREE.InstancedMesh[][] }).parts[motion.soldiers[0]!.torso]![0]!;
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const plant: (THREE.Vector3 | null)[] = [null, null];
  let slip = 0;
  let lo = Infinity;
  let hi = -Infinity;
  const dt = 1 / 60;
  for (let f = 0; f < 60 * 6; f++) {
    const x = speed * f * dt;
    batch.begin();
    batch.draw(s, x, 0, 0, 0, speed, dt);
    batch.end();
    if (f < 120) continue;
    torso.getMatrixAt(0, m);
    p.setFromMatrixPosition(m);
    lo = Math.min(lo, p.y);
    hi = Math.max(hi, p.y);
    for (let j = 0; j < 2; j++) {
      feet.getMatrixAt(j, m);
      p.setFromMatrixPosition(m);
      if (p.y < LEG.sole + 0.002) {
        if (plant[j]) slip = Math.max(slip, Math.hypot(p.x - plant[j]!.x, p.z - plant[j]!.z));
        else plant[j] = p.clone();
      } else plant[j] = null;
    }
  }
  batch.dispose();
  return { slip, bounce: hi - lo };
}

describe('cidadãos e recrutas articulados (13/12)', () => {
  it('recruta marcha sem pular e sem escorregar o pé de apoio', () => {
    const r = walk('drill', 1.5);
    expect(r.bounce).toBeLessThan(0.03);
    expect(r.slip).toBeLessThan(0.06);
  });

  it('cidadão anda solto sem pular e sem escorregar o pé de apoio', () => {
    const r = walk('civil', 1.5);
    expect(r.bounce).toBeLessThan(0.03);
    expect(r.slip).toBeLessThan(0.06);
  });

  it('parado, ninguém sai do lugar nem anda no ar', () => {
    const r = walk('civil', 0);
    expect(r.bounce).toBeLessThan(0.01);
  });
});
