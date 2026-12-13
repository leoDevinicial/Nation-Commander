import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setModelDetail, type ModelDetail } from '../game/render/models/kit.ts';
import { LEG } from '../game/render/models/soldiers.ts';
import { disposeUnitModels, unitModel } from '../game/render/models/unitModels.ts';
import type { UnitType } from '../../shared/sim/config.ts';
import { gaitFor } from '../game/render/squadGait.ts';

/** Redesenho dos soldados (14/12): sem rosto, máscaras variadas, materiais por superfície e orçamento de triângulos. */

const SQUADS: UnitType[] = ['infantry', 'at_infantry', 'special_forces', 'engineer', 'scout', 'spy'];
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;

function colorsOf(g: THREE.BufferGeometry): Set<string> {
  const out = new Set<string>();
  const c = g.getAttribute('color');
  const tmp = new THREE.Color();
  if (!c) return out;
  for (let i = 0; i < c.count; i++) out.add(tmp.setRGB(c.getX(i), c.getY(i), c.getZ(i)).getHexString());
  return out;
}

function withDetail<T>(d: ModelDetail, f: () => T): T {
  setModelDetail(d);
  disposeUnitModels();
  try {
    return f();
  } finally {
    setModelDetail('standard');
    disposeUnitModels();
  }
}

describe('soldados: sem rosto, variados e enxutos', () => {
  it('nenhuma pele à mostra: todo rosto fica coberto', () => {
    // tons de pele usados antes do redesenho (kit `C.skin`, forças especiais e espião); o acabamento escurece até 22%
    // as faces viradas para baixo, então compara com folga
    const skins = ['c49a74', 'b78c69', 'c9a083'].map((h) => new THREE.Color('#' + h));
    for (const t of SQUADS) {
      const m = unitModel(t).motion.soldiers!;
      for (const p of m.parts)
        for (const hex of colorsOf(p.body)) {
          const c = new THREE.Color('#' + hex);
          for (const s of skins) {
            const k = c.r / Math.max(1e-4, s.r);
            const near = k > 0.74 && k < 1.06 && Math.abs(c.g - s.g * k) < 0.012 && Math.abs(c.b - s.b * k) < 0.012;
            expect(near, `${t}: cor de pele ${hex}`).toBe(false);
          }
        }
    }
  });

  it('cada soldado da esquadra tem o seu tronco (máscara, cobertura e colete), não uma cópia', () => {
    for (const t of ['infantry', 'at_infantry', 'special_forces', 'engineer'] as UnitType[]) {
      const m = unitModel(t).motion.soldiers!;
      const torsos = new Set(m.soldiers.map((s) => s.torso));
      expect(torsos.size, t).toBe(3);
      // a cabeça (máscara e cobertura) é peça própria desde o rig de 13/12: a variação conta tronco + cabeça
      const sizes = new Set(m.soldiers.map((s) => tris(m.parts[s.torso]!.body) + tris(m.parts[s.head]!.body)));
      expect(sizes.size, t).toBeGreaterThan(1);
    }
  });

  it('toda peça do corpo leva o material por superfície (aSurf) e o tecido difere da ferragem', () => {
    const m = unitModel('infantry').motion.soldiers!;
    for (const p of m.parts) expect(p.body.getAttribute('aSurf')).toBeTruthy();
    for (const l of m.legs) for (const g of [l.thigh, l.shin, l.foot]) expect(g.getAttribute('aSurf')).toBeTruthy();
    const rough = new Set<number>();
    for (const i of [m.soldiers[0]!.torso, m.soldiers[0]!.head]) {
      const s = m.parts[i]!.body.getAttribute('aSurf');
      for (let k = 0; k < s.count; k++) rough.add(Math.round(s.getX(k) * 100));
    }
    // pelo menos tecido, malha, rígido e metal no tronco e na cabeça do fuzileiro
    expect(rough.size).toBeGreaterThanOrEqual(4);
  });

  it('a sola da bota continua no chão (pé plantado)', () => {
    const m = unitModel('infantry').motion.soldiers!;
    for (const l of m.legs) {
      l.foot.computeBoundingBox();
      expect(l.foot.boundingBox!.min.y).toBeCloseTo(-LEG.sole, 3);
    }
  });

  it('orçamento de triângulos no detalhe padrão (≈ 6 mil por esquadra)', () => {
    withDetail('standard', () => {
      for (const t of SQUADS) {
        const m = unitModel(t, 3);
        const s = m.motion.soldiers!;
        let n = tris(m.hull.body) + tris(m.hull.accent) + tris(m.hull.glass);
        for (const p of s.soldiers) {
          for (const i of [p.torso, p.head, p.arms, ...p.upper, ...p.fore]) for (const g of [s.parts[i]!.body, s.parts[i]!.accent, s.parts[i]!.glass]) n += tris(g);
          const l = s.legs[p.legs]!;
          n += 2 * (tris(l.thigh) + tris(l.shin) + tris(l.foot));
        }
        expect(n, t).toBeLessThan(7200);
      }
    });
  });

  it('espião anda furtivo: mais baixo, sem quicar, pé macio e sem escorregar', () => {
    for (const v of [1.2, 2.5, 4.4]) {
      const tropa = gaitFor(v, undefined, 0);
      const esp = gaitFor(v, undefined, 1);
      expect(esp.crouch).toBeGreaterThan(tropa.crouch);
      expect(esp.lean).toBeGreaterThan(tropa.lean);
      expect(Math.abs(esp.bob)).toBeLessThan(Math.abs(tropa.bob) * 0.3 + 1e-9);
      expect(esp.heelStrike).toBeLessThan(tropa.heelStrike);
      expect(esp.lift).toBeLessThan(tropa.lift);
      // pé plantado: no apoio o tornozelo anda exatamente o que o corpo anda (contato = passada × apoio)
      const stride = v / esp.cadence;
      expect(esp.contact).toBeCloseTo(stride * esp.duty, 6);
    }
    expect(unitModel('spy').motion.soldiers!.soldiers[0]!.stealth).toBe(1);
    expect(unitModel('infantry').motion.soldiers!.soldiers.every((s) => s.stealth === 0)).toBe(true);
  });
});
