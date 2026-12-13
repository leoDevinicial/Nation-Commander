import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../../shared/sim/config.ts';
import { setModelDetail } from '../game/render/models/kit.ts';
import { buildingModel } from '../game/render/models/buildingModels.ts';
import { buildEraProps } from '../game/render/models/eraProps.ts';
import { HQ_ANCHORS, HQ_PODIUM } from '../game/render/models/hq.ts';

const SPECS = [null, 'admin', 'logistics_hub', 'fortified'] as const;
const count = (gs: (THREE.BufferGeometry | undefined)[]) => gs.reduce((n, g) => n + (g?.getAttribute('position')?.count ?? 0) / 3, 0);

describe('Centro de Comando (14/12)', () => {
  it('tem 1850 de vida (+350)', () => {
    expect(BUILDINGS.hq.maxHp).toBe(1850);
  });

  it('monta em todos os níveis e especializações, dentro do orçamento de triângulos', () => {
    setModelDetail('standard');
    for (const spec of SPECS) {
      for (let level = 1; level <= 10; level++) {
        const m = buildingModel('hq', level, spec as never);
        const base = count([m.base.body, m.base.accent, m.base.glass]);
        const detail = m.detail ? count([m.detail.body, m.detail.accent, m.detail.glass]) : 0;
        const moving = m.moving ? count([m.moving.layers.body, m.moving.layers.accent, m.moving.layers.glass]) : 0;
        expect(base).toBeGreaterThan(1500);
        // orçamento de ~6 mil por prédio, com todos os módulos do nível 10 (14/12: 4,2 mil no nível 1, até 6,1 mil)
        if (level === 1) expect(base + moving).toBeLessThan(5000);
        expect(base + detail + moving).toBeLessThan(6500);
        // a base e os módulos fundidos mantêm o atributo de superfície do mesmo tamanho
        const surf = m.base.body.getAttribute('aSurf');
        expect(surf).toBeTruthy();
        expect(surf.count).toBe(m.base.body.getAttribute('position').count);
      }
    }
  });

  it('as âncoras ficam sobre o telhado do modelo', () => {
    const m = buildingModel('hq', 1, null);
    m.base.body.computeBoundingBox();
    const top = m.base.body.boundingBox!.max.y;
    expect(HQ_ANCHORS.wingRoof).toBeGreaterThan(HQ_PODIUM + 1);
    expect(HQ_ANCHORS.centerRoof).toBeGreaterThan(HQ_ANCHORS.wingRoof);
    expect(HQ_ANCHORS.towerRoof[1]).toBeGreaterThan(HQ_ANCHORS.centerRoof);
    expect(HQ_ANCHORS.mastTop[1]).toBeLessThanOrEqual(top + 0.01);
    // tudo dentro do terreno de 3 células (6 m)
    for (const p of [HQ_ANCHORS.radar, HQ_ANCHORS.dish, HQ_ANCHORS.mastTop, ...HQ_ANCHORS.solar]) {
      expect(Math.abs(p[0])).toBeLessThan(3);
      expect(Math.abs(p[2])).toBeLessThan(3);
    }
  });

  it('as peças de era montam nas quatro eras', () => {
    for (let era = 1; era <= 4; era++) {
      const p = buildEraProps('hq', 6, 6, era, 0);
      expect(p.group).toBeInstanceOf(THREE.Group);
      if (era >= 2) expect(p.radar).not.toBeNull();
      if (era === 4) expect(p.drone).not.toBeNull();
    }
  });
});
