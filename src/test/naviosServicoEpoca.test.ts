import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { castleTrawler, riverClyde, xLighter } from '../game/render/models/epochMerchant.ts';
import { setEpochArmies } from '../game/render/models/epochSoldier.ts';
import { setModelDetail } from '../game/render/models/kit.ts';
import { unitModelKey } from '../game/render/models/unitModels.ts';
import { UnitVisual } from '../game/render/UnitVisuals.ts';

const SHIPS = { cargo_ship: riverClyde, fishing_boat: castleTrawler, transport_ship: xLighter };
const TYPES = Object.keys(SHIPS) as (keyof typeof SHIPS)[];

describe('navios de serviço de 1914', () => {
  afterEach(() => {
    setEpochArmies([]);
    setModelDetail('standard');
  });

  it('cabem no orçamento, boiam na linha d’água e levam a cor da nação', () => {
    for (const d of ['standard', 'cinematic'] as const) {
      setModelDetail(d);
      for (const t of TYPES) {
        const m = SHIPS[t]();
        const n = [m.hull.body, m.hull.accent, m.hull.glass].reduce((k, g) => k + g.getAttribute('position').count / 3, 0);
        expect(n, `${t} ${d}`).toBeLessThan(d === 'standard' ? 6200 : 9000);
        expect(m.hull.accent.getAttribute('position').count, t).toBeGreaterThan(0);
        m.hull.body.computeBoundingBox();
        const b = m.hull.body.boundingBox!;
        expect(b.min.y, t).toBeLessThan(-0.1);
        expect(b.max.y, t).toBeGreaterThan(0.5);
        // o casco na água nunca é maior que o modelo, e a fumaça sai de cima do convés
        expect(m.waterline.length, t).toBeLessThanOrEqual(b.max.x - b.min.x + 0.01);
        for (const f of m.funnels) expect(f[1], t).toBeGreaterThan(0.4);
        for (const v of m.hull.body.getAttribute('position').array) expect(Number.isFinite(v)).toBe(true);
      }
    }
  });

  it('só aparecem na Grande Guerra, iguais para todos os países', () => {
    setEpochArmies(['W1-GBR', 'W1-JPN', null]);
    for (const t of TYPES) {
      expect(unitModelKey(t, 1, 0)).toBe(`${t}~w1`);
      expect(unitModelKey(t, 1, 1)).toBe(`${t}~w1`);
      expect(unitModelKey(t, 1, 2)).toBe(t);
    }
  });

  it('andando, soltam fumaça pela chaminé', () => {
    setEpochArmies(['W1-GBR']);
    const cam = new THREE.PerspectiveCamera();
    for (const t of TYPES) {
      const v = new UnitVisual(1, t, 0, true, 1);
      let puffs = 0;
      v.smoke = () => puffs++;
      for (let i = 0; i < 120; i++) {
        v.renderPos.set(i * 0.05, 0);
        v.update(0.05, true, null, 1, false, cam);
      }
      expect(puffs, t).toBeGreaterThan(3);
      v.dispose();
    }
  });
});
