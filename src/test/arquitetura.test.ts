import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ARCH_STYLE_COUNT, archEffectiveStyle } from '../../shared/sim/architecture.ts';
import { setModelDetail } from '../game/render/models/kit.ts';
import { buildingModel } from '../game/render/models/buildingModels.ts';
import { lotModelStaged } from '../game/render/models/zoneLots.ts';

const count = (gs: (THREE.BufferGeometry | undefined)[]) => gs.reduce((n, g) => n + (g?.getAttribute('position')?.count ?? 0) / 3, 0);
const TYPES = ['house', 'residential', 'farm', 'school'] as const;
const sizeOf = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

describe('arquitetura evolutiva: modelos (18/12)', () => {
  it('os 5 estágios de cada tipo, em todos os estilos, montam dentro do orçamento e no chão do prédio', () => {
    setModelDetail('standard');
    for (const type of TYPES)
      for (let stage = 1; stage <= 5; stage++)
        for (let f = 0; f < ARCH_STYLE_COUNT.f; f++)
          for (let r = 0; r < ARCH_STYLE_COUNT.r; r++)
            for (let p = 0; p < ARCH_STYLE_COUNT.p; p++) {
              const m = buildingModel(type, 1, null, null, { stage, style: { f, r, p } });
              const tris = count([m.base.body, m.base.accent, m.base.glass]) + (m.detail ? count([m.detail.body, m.detail.accent, m.detail.glass]) : 0);
              expect(tris, `${type} ${stage} ${f}${r}${p}`).toBeGreaterThan(300);
              expect(tris, `${type} ${stage} ${f}${r}${p}`).toBeLessThan(6000);
              // nada passa do lote do prédio nem afunda no chão
              const half = (type === 'house' ? 1 : 2) + 0.02;
              const box = sizeOf(m.base.body);
              expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z), `${type} ${stage}`).toBeLessThanOrEqual(half);
              expect(box.min.y, `${type} ${stage}`).toBeGreaterThanOrEqual(-0.05);
              expect(m.height).toBeGreaterThan(0.3);
            }
  }, 20_000); // monta centenas de modelos: passa dos 5 s padrão com a máquina ocupada

  it('estágios diferentes dão modelos diferentes; o estágio alto é mais elaborado que o básico', () => {
    for (const type of TYPES) {
      const style = archEffectiveStyle(3, 4, 5, null);
      const a = buildingModel(type, 1, null, null, { stage: 1, style });
      const e = buildingModel(type, 1, null, null, { stage: 5, style });
      expect(a.base.body).not.toBe(e.base.body);
      expect(count([e.base.body, e.base.glass])).not.toBe(count([a.base.body, a.base.glass]));
    }
  });

  it('Deserto: a tradição se mantém em todos os estágios e o estágio só acrescenta peças de uso', () => {
    for (const trad of ['gulf', 'tajik'] as const)
      for (const type of TYPES) {
        const two = buildingModel(type, 1, null, trad, { stage: 2, style: { f: 0, r: 0, p: 0 } });
        const plain = buildingModel(type, 1, null, trad);
        // estágio 2 é o modelo da tradição sem mudança
        expect(count([two.base.body])).toBe(count([plain.base.body]));
        for (let stage = 3; stage <= 5; stage++) {
          const m = buildingModel(type, 1, null, trad, { stage, style: { f: 2, r: 2, p: 3 } });
          const tris = count([m.base.body, m.base.accent, m.base.glass]);
          expect(count([m.base.body])).toBeGreaterThan(count([plain.base.body]));
          // o residencial do Golfo já tinha 6,1 mil; as peças de uso somam pouco
          expect(tris - count([plain.base.body, plain.base.accent, plain.base.glass])).toBeLessThan(700);
          // o estilo não muda nada no Deserto
          const other = buildingModel(type, 1, null, trad, { stage, style: { f: 0, r: 0, p: 0 } });
          expect(other.base.body).toBe(m.base.body);
        }
      }
  });

  it('lotes residenciais: frente e fundo de cada estágio montam leves; comércio e indústria não mudam', () => {
    for (const level of [1, 2])
      for (let stage = 1; stage <= 5; stage++)
        for (let v = 0; v < 4; v++) {
          const front = lotModelStaged('res', v, level, stage, false);
          const back = lotModelStaged('res', v, level, stage, true);
          const tris = count([front.body, front.accent, front.glass]) + count([back.body, back.accent, back.glass]);
          expect(tris, `L${level} ${stage} ${v}`).toBeLessThan(4500);
          // o fundo novo (estágios 1, 4 e 5 da casa; 4 e 5 do prédio) fica atrás (z de −1 a −3), a frente no lote (−1 a 1);
          // o fundo de sempre (2 e 3) continua a casa da frente de propósito
          const fresh = stage >= 4 || (stage === 1 && level === 1);
          if (fresh) expect(sizeOf(back.body).max.z, `fundo L${level} ${stage} ${v}`).toBeLessThanOrEqual(-0.9);
          expect(sizeOf(front.body).min.z).toBeGreaterThanOrEqual(-1.05);
        }
    expect(lotModelStaged('com', 1, 1, 5, false)).toBe(lotModelStaged('com', 1, 1, 1, false));
  });
});
