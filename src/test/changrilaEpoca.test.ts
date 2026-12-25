import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { changrila } from '../game/render/models/epochChangrila.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { setModelDetail } from '../game/render/models/kit.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';

afterEach(() => {
  setEpochArmies([]);
  setModelDetail('standard');
  disposeUnitModels();
});

describe('pesqueiro Changri-lá (1939)', () => {
  it('cabe no orçamento, boia na linha d’água, com a vela na popa e a cor da nação', () => {
    for (const d of ['standard', 'cinematic'] as const) {
      setModelDetail(d);
      const m = changrila();
      const n = [m.hull.body, m.hull.accent, m.hull.glass].reduce((k, g) => k + g.getAttribute('position').count / 3, 0);
      expect(n, d).toBeLessThan(d === 'standard' ? 6200 : 9000);
      expect(m.hull.accent.getAttribute('position').count).toBeGreaterThan(0);
      const p = m.hull.body.getAttribute('position');
      const box = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute);
      expect(box.min.y).toBeLessThan(-0.1);
      for (const v of p.array) expect(Number.isFinite(v)).toBe(true);
      // o ponto mais alto do barco é o mastro da vela, atrás da casaria
      let top = 0;
      for (let i = 1; i < p.count; i++) if (p.getY(i) > p.getY(top)) top = i;
      expect(p.getX(top)).toBeLessThan(-0.4);
    }
  });

  it('é o mesmo para todos os países em 1939; o de 1914 e o do jogo normal não mudam', () => {
    setEpochArmies(['BRA', 'W1-BRA', 'W2-BRA', 'W2-GBR']);
    expect(unitModelKey('fishing_boat', 1, 0)).not.toContain('~');
    expect(unitModelKey('fishing_boat', 1, 1)).toBe('fishing_boat~w1');
    expect(unitModelKey('fishing_boat', 1, 2)).toBe('fishing_boat~w2');
    expect(unitModel('fishing_boat', 1, 2)).toBe(unitModel('fishing_boat', 1, 3));
  });

  it('andando, solta fumaça pelo cano do motor', () => {
    setEpochArmies(['W2-BRA']);
    const cam = new THREE.PerspectiveCamera();
    const v = new UnitVisual(1, 'fishing_boat', 0, true, 1);
    let puffs = 0;
    v.smoke = () => puffs++;
    for (let i = 0; i < 120; i++) {
      v.renderPos.set(i * 0.05, 0);
      v.update(0.05, true, null, 1, false, cam);
    }
    expect(puffs).toBeGreaterThan(3);
    v.dispose();
  });
});
