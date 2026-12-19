import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import { NECK, type SoldierPose } from '../game/render/models/soldiers.ts';
import { poseArm, solveArm } from '../game/render/armRig.ts';
import type { UnitType } from '../../shared/sim/config.ts';

/**
 * Rig dos soldados (13/12): braço e antebraço em ossos com cinemática inversa, mãos presas na arma, cabeça no
 * pescoço. Os ossos nunca mudam de tamanho (no máximo 6% fora de alcance), as juntas não se separam e a mão segue a
 * arma em qualquer pose (parado, andando, correndo, virando, mirando).
 */

const cam = new THREE.PerspectiveCamera();
const SQUADS: UnitType[] = ['infantry', 'at_infantry', 'special_forces', 'engineer', 'scout', 'spy'];

describe('braços em ossos', () => {
  it('a cinemática inversa mantém os comprimentos e põe o cotovelo do lado do polo', () => {
    const s = new THREE.Vector3(0, 0, 0.14);
    const e = new THREE.Vector3();
    for (let i = 0; i < 50; i++) {
      const w = new THREE.Vector3(0.1 + (i % 5) * 0.05, -0.15 + (i % 7) * 0.04, 0.05 + (i % 3) * 0.04);
      const p = new THREE.Vector3(0.05, -0.2, 0.3);
      const reach = solveArm(s, w, p, 0.16, 0.15, e);
      if (reach >= 1 || reach < 0.1) continue;
      expect(e.distanceTo(s)).toBeCloseTo(0.16, 4);
      expect(e.distanceTo(w)).toBeCloseTo(0.15, 4);
      // o cotovelo fica do mesmo lado do polo em relação à reta ombro → pulso
      const axis = w.clone().sub(s).normalize();
      const toE = e.clone().sub(s);
      const toP = p.clone().sub(s);
      toE.addScaledVector(axis, -toE.dot(axis));
      toP.addScaledVector(axis, -toP.dot(axis));
      expect(toE.dot(toP)).toBeGreaterThan(0);
    }
  });

  it('não aloca por chamada e devolve o alcance', () => {
    const bones = {
      shoulder: [0, 0, 0.14] as [number, number, number],
      elbow: [0.05, -0.15, 0.2] as [number, number, number],
      wrist: [0.2, -0.1, 0.05] as [number, number, number],
      upper: 0.16,
      fore: 0.15,
    };
    const u = new THREE.Matrix4();
    const f = new THREE.Matrix4();
    const r = poseArm(bones, new THREE.Matrix4(), new THREE.Matrix4(), null, u, f);
    expect(r).toBeGreaterThan(0.3);
    expect(r).toBeLessThan(1);
  });

  for (const type of SQUADS) {
    it(`${type}: mão presa na arma, juntas unidas e cabeça no pescoço em qualquer pose`, () => {
      const v = new UnitVisual(31, type, 0, true);
      type Man = { def: SoldierPose; torsoSlot: number; headSlot: number; armsSlot: number; upperSlot: [number, number]; foreSlot: [number, number] };
      const sq = (v as unknown as { squad: { parts: THREE.InstancedMesh[][]; men: Man[] } }).squad;
      const T = new THREE.Matrix4();
      const H = new THREE.Matrix4();
      const A = new THREE.Matrix4();
      const U = new THREE.Matrix4();
      const F = new THREE.Matrix4();
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      const sc = new THREE.Vector3();
      let worstWrist = 0;
      let worstElbow = 0;
      let worstShoulder = 0;
      let worstNeck = 0;
      let maxStretch = 0;
      // parado, andando, correndo, virando no lugar, parando e mirando (e atirando) para os lados
      const plan = (i: number) => (i < 60 ? 0 : i < 180 ? 1.4 : i < 300 ? 3.4 : i < 360 ? 0 : 0);
      for (let i = 0; i < 480; i++) {
        const speed = plan(i);
        v.renderPos.x += speed / 60;
        if (i >= 300 && i < 360) v.facing += 0.05;
        const aim = i >= 400 ? (i % 80 < 40 ? 0.6 : -0.6) : null;
        // mirando, atira em rajadas (coice no ombro, cano e tronco; 19/12)
        if (i >= 400 && i % 9 === 0) v.onFire();
        v.update(1 / 60, speed > 0, aim, 1, false, cam);
        if (i < 30) continue;
        for (const man of sq.men) {
          const d = man.def;
          sq.parts[d.torso]![0]!.getMatrixAt(man.torsoSlot, T);
          sq.parts[d.head]![0]!.getMatrixAt(man.headSlot, H);
          sq.parts[d.arms]![0]!.getMatrixAt(man.armsSlot, A);
          // cabeça: o pivô fica no pescoço do tronco
          a.set(...NECK).applyMatrix4(T);
          b.setFromMatrixPosition(H);
          worstNeck = Math.max(worstNeck, a.distanceTo(b));
          for (const j of [0, 1]) {
            const bone = d.bones[j]!;
            sq.parts[d.upper[j]!]![0]!.getMatrixAt(man.upperSlot[j]!, U);
            sq.parts[d.fore[j]!]![0]!.getMatrixAt(man.foreSlot[j]!, F);
            sc.setFromMatrixScale(U);
            maxStretch = Math.max(maxStretch, sc.x);
            // ombro preso ao tronco (a clavícula só desloca uns centímetros)
            a.set(d.shoulder[0] + bone.shoulder[0], d.shoulder[1] + bone.shoulder[1], d.shoulder[2] + bone.shoulder[2]).applyMatrix4(T);
            worstShoulder = Math.max(worstShoulder, a.distanceTo(b.setFromMatrixPosition(U)));
            // cotovelo: fim do braço = início do antebraço
            a.set(bone.upper, 0, 0).applyMatrix4(U);
            worstElbow = Math.max(worstElbow, a.distanceTo(b.setFromMatrixPosition(F)));
            // pulso: fim do antebraço = pulso da peça da arma (onde fica a luva)
            a.set(bone.fore, 0, 0).applyMatrix4(F);
            b.set(...bone.wrist).applyMatrix4(A);
            worstWrist = Math.max(worstWrist, a.distanceTo(b));
          }
        }
      }
      expect(worstNeck, 'pescoço').toBeLessThan(1e-4);
      expect(worstElbow, 'cotovelo').toBeLessThan(1e-4);
      expect(worstShoulder, 'ombro').toBeLessThan(0.05);
      expect(worstWrist, 'pulso').toBeLessThan(1e-4);
      expect(maxStretch, 'osso esticado').toBeLessThanOrEqual(1.06 + 1e-6);
      v.dispose();
    });
  }

  // controles do tiro (19/12): o coice chega ao corpo e volta; o cano salta logo; o ombro da coronha cede com a arma
  for (const type of ['infantry', 'sniper'] as UnitType[]) {
    it(`${type}: o tiro balança o tronco para trás, o cano salta logo e tudo volta`, () => {
      // dois iguais (mesmo id, mesmo jeito e respiração): só um atira; a diferença é o efeito do tiro
      const shooter = new UnitVisual(7, type, 0, true);
      const twin = new UnitVisual(7, type, 0, true);
      type Man = { def: SoldierPose; torsoSlot: number; armsSlot: number };
      const squadOf = (v: UnitVisual) => (v as unknown as { squad: { parts: THREE.InstancedMesh[][]; men: Man[]; clock: number; phase: number } }).squad;
      // o relógio e a fase do ciclo nascem sorteados: o gêmeo copia os do atirador
      squadOf(twin).clock = squadOf(shooter).clock;
      squadOf(twin).phase = squadOf(shooter).phase;
      const T = new THREE.Matrix4();
      const A = new THREE.Matrix4();
      const e = new THREE.Euler();
      const sample = (v: UnitVisual) => {
        const sq = squadOf(v);
        const man = sq.men[0]!;
        sq.parts[man.def.torso]![0]!.getMatrixAt(man.torsoSlot, T);
        sq.parts[man.def.arms]![0]!.getMatrixAt(man.armsSlot, A);
        const torso = e.setFromRotationMatrix(T, 'YZX').z;
        const gun = e.setFromRotationMatrix(T.clone().invert().multiply(A), 'YZX').z;
        return { torso, gun };
      };
      const both = () => {
        for (const v of [shooter, twin]) v.update(1 / 60, false, 0, 1, false, cam);
        const s = sample(shooter);
        const r = sample(twin);
        return { torso: s.torso - r.torso, gun: s.gun - r.gun };
      };
      for (let i = 0; i < 240; i++) both();
      shooter.onFire();
      let torsoPeak = 0;
      let gunPeak = 0;
      let gunPeakAt = 0;
      let end = { torso: 0, gun: 0 };
      for (let i = 0; i < 90; i++) {
        end = both();
        torsoPeak = Math.max(torsoPeak, end.torso);
        if (end.gun > gunPeak) {
          gunPeak = end.gun;
          gunPeakAt = i;
        }
      }
      // tronco: para trás entre ~0,4° e 3°
      expect(torsoPeak).toBeGreaterThan(0.007);
      expect(torsoPeak).toBeLessThan(0.055);
      // cano: sobe e chega ao pico em até ~100 ms depois do tiro (atraso de cada soldado incluso)
      expect(gunPeak).toBeGreaterThan(0.02);
      expect(gunPeakAt).toBeLessThanOrEqual(6);
      // e tudo volta
      expect(Math.abs(end.torso)).toBeLessThan(0.002);
      expect(Math.abs(end.gun)).toBeLessThan(0.004);
      shooter.dispose();
      twin.dispose();
    });
  }
});
