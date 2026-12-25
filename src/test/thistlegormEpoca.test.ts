import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { thistlegorm } from '../game/render/models/epochThistlegorm.ts';
import { setModelDetail } from '../game/render/models/kit.ts';
import { disposeUnitModels, unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';
import { NEWS } from '../ui/epoch/historia.ts';

afterEach(() => {
  setEpochArmies([]);
  setModelDetail('standard');
  disposeUnitModels();
});

describe('cargueiro Thistlegorm (1939)', () => {
  it('cabe no orçamento, boia na linha d’água e tem a cor da nação', () => {
    for (const d of ['standard', 'cinematic'] as const) {
      setModelDetail(d);
      const m = thistlegorm();
      const n = [m.hull.body, m.hull.accent, m.hull.glass].reduce((k, g) => k + g.getAttribute('position').count / 3, 0);
      expect(n, d).toBeLessThan(d === 'standard' ? 6800 : 10000);
      expect(m.hull.accent.getAttribute('position').count).toBeGreaterThan(0);
      const p = m.hull.body.getAttribute('position') as THREE.BufferAttribute;
      const box = new THREE.Box3().setFromBufferAttribute(p);
      expect(box.min.y).toBeLessThan(-0.2);
      for (const v of p.array) expect(Number.isFinite(v)).toBe(true);
      // proporção real: 126,5 m por 17,7 m (o desenho é um pouco mais largo para ler de longe)
      const size = box.getSize(new THREE.Vector3());
      expect(size.x / size.z).toBeGreaterThan(5.5);
      expect(size.x / size.z).toBeLessThan(7.2);
      expect(m.turret).toBeNull();
    }
  });

  it('é o mesmo para todos os países em 1939; o de 1914 e o do jogo normal não mudam', () => {
    setEpochArmies(['GBR', 'W1-GBR', 'W2-GBR', 'W2-DEU']);
    expect(unitModelKey('cargo_ship', 1, 0)).not.toContain('~');
    expect(unitModelKey('cargo_ship', 1, 1)).toBe('cargo_ship~w1');
    expect(unitModelKey('cargo_ship', 1, 2)).toBe('cargo_ship~w2');
    expect(unitModel('cargo_ship', 1, 2)).toBe(unitModel('cargo_ship', 1, 3));
    expect(unitModel('cargo_ship', 1, 2)).not.toBe(unitModel('cargo_ship', 1, 1));
  });

  it('andando, solta fumaça pela chaminé', () => {
    setEpochArmies(['W2-GBR']);
    const cam = new THREE.PerspectiveCamera();
    const v = new UnitVisual(1, 'cargo_ship', 0, true, 1);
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

it('o jornal dá o Changri-lá depois da entrada do Brasil na guerra, nas quatro línguas', () => {
  const boat = NEWS[2].findIndex((n) => n.head[0]!.includes('Changri-lá'));
  const war = NEWS[2].findIndex((n) => n.head[0] === 'Brasil entra na guerra');
  expect(NEWS[2][boat]!.date).toBe('1943-07-05');
  expect(boat).toBeGreaterThan(war);
  for (const t of [...NEWS[2][boat]!.head, ...NEWS[2][boat]!.body]) expect(t.length).toBeGreaterThan(10);
});
