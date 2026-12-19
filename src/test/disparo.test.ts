import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import type { SoldierPose, WeaponProfile } from '../game/render/models/soldiers.ts';
import { UNITS, type UnitType } from '../../shared/sim/config.ts';

/**
 * Disparos (19/12): cada soldado atira da boca da própria arma, no quadro do próprio coice; o canhão do veículo sai
 * da ponta do cano, e o coice balança o chassi contra o rumo do cano e volta. Só visual.
 */

const cam = new THREE.PerspectiveCamera();

/** Ponta da peça no eixo `dir`: o centro dos vértices da face mais avançada (até 2 cm do jogo atrás dela), no mundo. */
function tipAlong(mesh: THREE.Mesh, instance: THREE.Matrix4 | null, dir: THREE.Vector3): THREE.Vector3 {
  mesh.updateWorldMatrix(true, false);
  const m = instance ? mesh.matrixWorld.clone().multiply(instance) : mesh.matrixWorld.clone();
  const pos = mesh.geometry.getAttribute('position')!;
  const pts: THREE.Vector3[] = [];
  let far = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m);
    far = Math.max(far, v.dot(dir));
    pts.push(v);
  }
  const front = pts.filter((v) => v.dot(dir) > far - 0.02);
  return front.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(front.length);
}

describe('disparos', () => {
  for (const [type, armed] of [
    ['infantry', 3],
    ['special_forces', 3],
    ['sniper', 1],
  ] as [UnitType, number][]) {
    it(`${type}: cada soldado armado atira da boca da própria arma, no seu tempo`, () => {
      const v = new UnitVisual(5, type, 0, true);
      v.renderPos.set(3, -2);
      type Man = { def: SoldierPose; armsSlot: number };
      const sq = (v as unknown as { squad: { parts: THREE.InstancedMesh[][]; men: Man[] } }).squad;
      for (let i = 0; i < 120; i++) v.update(1 / 60, false, 0, 1, false, cam);
      const shots: { pos: THREE.Vector3; dir: THREE.Vector3; w: WeaponProfile; i: number; frame: number; tip: THREE.Vector3 }[] = [];
      let frame = 0;
      expect(
        v.fireSquad((pos, dir, w, i) => {
          // a ponta da arma deste soldado no mesmo quadro (a matriz da peça já está posta)
          const man = sq.men[i]!;
          const mesh = sq.parts[man.def.arms]![0]!;
          const A = new THREE.Matrix4();
          mesh.getMatrixAt(man.armsSlot, A);
          shots.push({ pos: pos.clone(), dir: dir.clone(), w, i, frame, tip: tipAlong(mesh, A, dir) });
        }),
      ).toBe(true);
      for (frame = 0; frame < 40; frame++) v.update(1 / 60, false, 0, 1, false, cam);
      expect(shots.length).toBe(armed);
      expect(new Set(shots.map((s) => s.i)).size).toBe(armed);
      for (const s of shots) {
        // sai da ponta do cano: no máximo uns 4 cm do jogo atrás dela e quase nada para o lado
        const back = s.tip.clone().sub(s.pos).dot(s.dir);
        expect(back).toBeGreaterThan(-0.03);
        expect(back).toBeLessThan(0.06);
        const side = s.tip.clone().sub(s.pos).addScaledVector(s.dir, -back).length();
        expect(side).toBeLessThan(0.06);
        // na altura das mãos, apontando para o alvo (rumo 0 = +x)
        expect(s.pos.y).toBeGreaterThan(0.25);
        expect(s.pos.y).toBeLessThan(1.1);
        expect(s.dir.x).toBeGreaterThan(0.8);
        expect(Math.hypot(s.pos.x - 3, s.pos.z + 2)).toBeLessThan(1.4);
      }
      // cada um no seu tempo (atraso por posição na esquadra), não todos no mesmo quadro
      if (armed > 1) expect(new Set(shots.map((s) => s.frame)).size).toBeGreaterThan(1);
      // posições diferentes: ninguém atira da arma do outro
      for (let a = 0; a < shots.length; a++) for (let b = a + 1; b < shots.length; b++) expect(shots[a]!.pos.distanceTo(shots[b]!.pos)).toBeGreaterThan(0.2);
      v.dispose();
    });
  }

  it('esquadra que não anima (longe) ainda solta os tiros, pela boca da esquadra', () => {
    const v = new UnitVisual(5, 'infantry', 0, true);
    let n = 0;
    v.fireSquad(() => n++);
    for (let i = 0; i < 60; i++) v.update(1 / 60, false, 0, 1, false, cam, false, false);
    expect(n).toBe(3);
    v.dispose();
  });

  it('veículo não é esquadra', () => {
    const v = new UnitVisual(5, 'tank', 0, true);
    expect(v.fireSquad(() => {})).toBe(false);
    v.dispose();
  });

  for (const type of ['tank', 'mbt'] as UnitType[]) {
    it(`${type}: o tiro sai da ponta do cano e o chassi balança contra o cano e volta`, () => {
      const v = new UnitVisual(9, type, 0, true);
      const sample = () => ({ pitch: v.body.rotation.z, roll: v.body.rotation.x });
      const settle = () => {
        for (let i = 0; i < 180; i++) v.update(1 / 60, false, 0, 1, false, cam);
      };
      settle();
      const guns = (v as unknown as { guns: { barrel: THREE.Group }[] }).guns;
      const pos = new THREE.Vector3();
      const dir = new THREE.Vector3();
      const base = sample();
      v.fireGun(pos, dir);
      // a ponta do cano no instante do tiro (o recuo só anda no próximo quadro)
      let tip = new THREE.Vector3();
      let far = -Infinity;
      guns[0]!.barrel.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const t = tipAlong(o, null, dir);
        if (t.dot(dir) > far) {
          far = t.dot(dir);
          tip = t;
        }
      });
      const back = tip.clone().sub(pos).dot(dir);
      expect(Math.abs(back)).toBeLessThan(0.08);
      expect(tip.clone().sub(pos).addScaledVector(dir, -back).length()).toBeLessThan(0.06);
      // com a torre à frente: arfagem (o nariz sobe) bem mais que rolagem
      let pitchPeak = 0;
      let rollPeak = 0;
      for (let i = 0; i < 30; i++) {
        v.update(1 / 60, false, 0, 1, false, cam);
        pitchPeak = Math.max(pitchPeak, sample().pitch - base.pitch);
        rollPeak = Math.max(rollPeak, Math.abs(sample().roll - base.roll));
      }
      expect(pitchPeak).toBeGreaterThan(0.008);
      expect(pitchPeak).toBeLessThan(0.05);
      expect(rollPeak).toBeLessThan(pitchPeak * 0.3);
      settle();
      expect(Math.abs(sample().pitch - base.pitch)).toBeLessThan(0.003);
      v.dispose();
    });
  }
});

describe('boca do cano de todos os veículos', () => {
  for (const type of Object.keys(UNITS) as UnitType[]) {
    if (UNITS[type].armor !== 'vehicle' || UNITS[type].naval) continue;
    for (const era of [1, 4]) {
      const probe = new UnitVisual(1, type, 0, true, era);
      const guns = (probe as unknown as { guns: { barrel: THREE.Group }[] }).guns;
      const n = guns.length;
      probe.dispose();
      if (!n) continue;
      it(`${type} (era ${era}): cada cano atira da própria ponta`, () => {
        const v = new UnitVisual(1, type, 0, true, era);
        for (let i = 0; i < 30; i++) v.update(1 / 60, false, 0, 1, false, cam, true);
        const gs = (v as unknown as { guns: { barrel: THREE.Group }[] }).guns;
        for (let k = 0; k < gs.length; k++) {
          const pos = new THREE.Vector3();
          const dir = new THREE.Vector3();
          v.fireGun(pos, dir);
          let tip = new THREE.Vector3();
          let far = -Infinity;
          gs[k]!.barrel.traverse((o) => {
            if (!(o instanceof THREE.Mesh)) return;
            const t = tipAlong(o, null, dir);
            if (t.dot(dir) > far) {
              far = t.dot(dir);
              tip = t;
            }
          });
          const back = tip.clone().sub(pos).dot(dir);
          expect(Math.abs(back), `${type} cano ${k}: à frente/atrás`).toBeLessThan(0.1);
          expect(tip.clone().sub(pos).addScaledVector(dir, -back).length(), `${type} cano ${k}: de lado`).toBeLessThan(0.08);
          // deixa o recuo voltar antes do próximo cano
          for (let i = 0; i < 60; i++) v.update(1 / 60, false, 0, 1, false, cam, true);
        }
        v.dispose();
      });
    }
  }
});
