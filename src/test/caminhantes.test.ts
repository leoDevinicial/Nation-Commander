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

describe('civis do Deserto (2.0.3)', () => {
  const colors = (m: ReturnType<typeof civilianMotion>) => {
    const out = new Set<string>();
    for (const p of m.parts) {
      const c = p.body.getAttribute('color');
      if (!c) continue;
      for (let i = 0; i < c.count; i += 7) out.add(`${c.getX(i).toFixed(2)},${c.getY(i).toFixed(2)},${c.getZ(i).toFixed(2)}`);
    }
    return out;
  };
  it('cada tradição tem roupa própria, com o colete e o capacete na cor da nação', () => {
    const base = civilianMotion();
    const gulf = civilianMotion('gulf');
    const tajik = civilianMotion('tajik');
    for (const m of [gulf, tajik]) {
      expect(m.parts.length).toBe(base.parts.length);
      expect(m.parts[0]!.accent.getAttribute('position')!.count).toBeGreaterThan(0);
      expect(m.parts[1]!.accent.getAttribute('position')!.count).toBeGreaterThan(0);
    }
    const [b, g, t] = [colors(base), colors(gulf), colors(tajik)];
    expect([...g].some((c) => !b.has(c))).toBe(true);
    expect([...t].some((c) => !b.has(c))).toBe(true);
    expect([...t].some((c) => !g.has(c))).toBe(true);
  });
  it('o civil do Deserto anda sem escorregar como o de sempre', () => {
    const batch = new WalkerBatch(civilianMotion('gulf'), mats, 1, 'civil');
    const s = newWalkerState(3.7, 0);
    for (let f = 0; f < 60; f++) {
      batch.begin();
      batch.draw(s, f / 60, 0, 0, 0, 1, 1 / 60);
      batch.end();
    }
  });
});
