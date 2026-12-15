import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { buildingModel } from '../game/render/models/buildingModels.ts';
import { DESERT_MODELS, desertLotModel, desertModel, pointedArch, traditionFor } from '../game/render/models/desertStyle.ts';

const tris = (g: THREE.BufferGeometry) => {
  const p = g.getAttribute('position');
  if (!p) return 0;
  return (g.index ? g.index.count : p.count) / 3;
};

/** Arquitetura do mapa Deserto (16/12, `render/models/desertStyle.ts`, `docs/ARQUITETURA_DO_DESERTO.md`). */
describe('arquitetura do deserto', () => {
  it('cada nação segue uma tradição inteira (vaga par: Golfo, ímpar: tajique)', () => {
    expect([0, 1, 2, 3, 4, 5].map(traditionFor)).toEqual(['gulf', 'tajik', 'gulf', 'tajik', 'gulf', 'tajik']);
  });

  it('os modelos das duas tradições ficam no orçamento low poly e dentro do terreno', () => {
    for (const tradition of ['gulf', 'tajik'] as const)
      for (const type of DESERT_MODELS) {
        const m = desertModel(type, tradition)!;
        const n = tris(m.base.body) + tris(m.base.accent) + tris(m.base.glass);
        expect(n, `${type} ${tradition}`).toBeGreaterThan(300);
        expect(n, `${type} ${tradition}`).toBeLessThan(6200);
        // cor da nação presente (bandeira, toldo, manta)
        expect(tris(m.base.accent), `${type} ${tradition}`).toBeGreaterThan(0);
        m.base.body.computeBoundingBox();
        const box = m.base.body.boundingBox!;
        const half = (type === 'house' ? 2 : type === 'market' || type === 'hq' || type === 'warehouse' ? 6 : 4) / 2;
        expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z), `${type} ${tradition}`).toBeLessThanOrEqual(half + 0.12);
        expect(box.max.y, `${type} ${tradition}`).toBeLessThanOrEqual(m.height + 0.05);
      }
  });

  it('só troca o modelo quando há tradição (fora do Deserto, o de sempre)', () => {
    expect(buildingModel('house', 1, null, 'gulf')).not.toBe(buildingModel('house', 1, null, null));
    expect(buildingModel('coal_plant', 1, null, 'gulf')).toBe(buildingModel('coal_plant', 1, null, null));
    // fábrica (2.0.9): mesmo desenho, só com o toque do clima (`desertDress.ts`)
    expect(buildingModel('factory', 1, null, 'gulf')).not.toBe(buildingModel('factory', 1, null, null));
  });

  it('casas dos lotes nas duas tradições, e a de trás do lote fundo uma célula atrás', () => {
    for (const tradition of ['gulf', 'tajik'] as const)
      for (const v of [0, 1]) {
        const front = desertLotModel(tradition, v);
        const back = desertLotModel(tradition, v, true);
        expect(tris(front.body)).toBeLessThan(2500);
        back.body.computeBoundingBox();
        expect(back.body.boundingBox!.max.z).toBeLessThanOrEqual(-0.9);
      }
  });

  it('arco quebrado: simétrico, com o topo acima do nascimento', () => {
    const pts = pointedArch(1, 0.5);
    const top = Math.max(...pts.map(([, y]) => y));
    expect(top).toBeGreaterThan(0.75);
    for (const [x, y] of pts) expect(pts.some(([x2, y2]) => Math.abs(x2 + x) < 1e-6 && Math.abs(y2 - y) < 1e-6)).toBe(true);
  });
});
