import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildingModel } from '../game/render/models/buildingModels.ts';
import { roofSampler } from '../game/render/models/eraProps.ts';
import type { ModelLayers } from '../game/render/models/kit.ts';

/**
 * Centro de Comando do Deserto (19/12): no Futuro Próximo ganha o modelo que mistura a tradição com a técnica nova, e
 * em todas as eras as peças de era se apoiam em pontos do próprio modelo (antes usavam os do Centro de Comando de fora
 * do Deserto e ficavam no ar).
 */

const tris = (l: ModelLayers) => [l.body, l.accent, l.glass].reduce((n, g) => n + (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3, 0);

function rootOf(l: ModelLayers): THREE.Group {
  const root = new THREE.Group();
  for (const g of [l.body, l.accent, l.glass]) if (g.getAttribute('position')) root.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial()));
  return root;
}

describe('Centro de Comando do Deserto', () => {
  for (const tr of ['gulf', 'tajik'] as const) {
    it(`${tr}: modelo próprio só no Futuro Próximo, com tom de areia e no orçamento`, () => {
      const old = buildingModel('hq', 1, null, tr, null, 3);
      const fut = buildingModel('hq', 1, null, tr, null, 4);
      expect(fut.base).not.toBe(old.base);
      expect(fut.tone).toBe('desert');
      expect(old.tone).toBeUndefined();
      // fora do Deserto, a era não troca o modelo
      expect(buildingModel('hq', 1, null, null, null, 4).base).toBe(buildingModel('hq', 1, null, null, null, 1).base);
      const n = tris(fut.base) + (fut.panels ? tris(fut.panels) : 0);
      expect(n).toBeLessThan(6500);
    });

    for (const era of [3, 4]) {
      it(`${tr}, era ${era}: radar, painéis, antenas e heliponto apoiados no modelo`, () => {
        const m = buildingModel('hq', 1, null, tr, null, era);
        const A = m.eraAnchors!;
        expect(A).toBeDefined();
        const roof = roofSampler(rootOf(m.base));
        // o pé do radar e as mesas de painéis estão na superfície embaixo deles
        const [rx, ry, rz] = A.radar;
        expect(Math.abs((roof(rx, rz) ?? -9) - ry), 'radar').toBeLessThan(0.06);
        for (const [x, y, z] of A.solar) expect(Math.abs((roof(x, z) ?? -9) - y), 'painel').toBeLessThan(0.06);
        // as antenas ficam no topo de um mastro desenhado: logo abaixo dele ainda há modelo
        if (A.mastTop) expect(roof(A.mastTop[0], A.mastTop[2]) ?? -9, 'mastro').toBeGreaterThan(A.mastTop[1] - 0.1);
        // o drone paira acima do heliponto, sem nada entre os dois
        if (A.drone) {
          const pad = roof(A.drone[0], A.drone[2]) ?? -9;
          expect(pad).toBeGreaterThan(1);
          expect(A.drone[1] - pad).toBeGreaterThan(0.8);
          expect(A.drone[1] - pad).toBeLessThan(1.6);
        }
      });
    }
  }
});
