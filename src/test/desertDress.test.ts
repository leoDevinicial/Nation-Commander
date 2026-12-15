import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setModelDetail } from '../game/render/models/kit.ts';
import { buildingModel } from '../game/render/models/buildingModels.ts';
import { desertTone } from '../game/render/models/desertDress.ts';

const tris = (gs: (THREE.BufferGeometry | undefined)[]) => gs.reduce((n, g) => n + (g?.index ? g.index.count : (g?.getAttribute('position')?.count ?? 0)) / 3, 0);
const lum = ([r, g, b]: [number, number, number]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Fábrica e Centro de Pesquisa Militar no mapa Deserto (2.0.9, `render/models/desertDress.ts`): só visual. */
describe('toque do Deserto na fábrica e no centro de pesquisa', () => {
  it('o neutro escuro quase não muda, o tom médio clareia e o resto fica como é', () => {
    const wall: [number, number, number] = [0.2, 0.21, 0.23];
    const roof: [number, number, number] = [0.33, 0.38, 0.43];
    for (const tr of ['gulf', 'tajik'] as const) {
      expect(Math.abs(lum(desertTone(...wall, tr)) - lum(wall))).toBeLessThan(0.08);
      expect(lum(desertTone(...roof, tr))).toBeGreaterThan(lum(roof) + 0.05);
      // amarelo do pórtico, laranja, branco: intocados
      expect(desertTone(0.69, 0.54, 0.17, tr)).toEqual([0.69, 0.54, 0.17]);
      expect(desertTone(0.85, 0.47, 0.18, tr)).toEqual([0.85, 0.47, 0.18]);
      expect(desertTone(0.91, 0.92, 0.9, tr)).toEqual([0.91, 0.92, 0.9]);
    }
    // as duas tradições não ficam iguais
    expect(desertTone(...roof, 'gulf')).not.toEqual(desertTone(...roof, 'tajik'));
  });

  it('mantém o desenho (portão, partes animadas) e cabe no orçamento de triângulos', () => {
    setModelDetail('standard');
    for (const type of ['factory', 'research_center'] as const) {
      for (const level of [1, 3]) {
        const plain = buildingModel(type, level);
        for (const tr of ['gulf', 'tajik'] as const) {
          const m = buildingModel(type, level, null, tr);
          expect(m).not.toBe(plain);
          expect(m.height).toBe(plain.height);
          expect(!!m.shutter).toBe(!!plain.shutter);
          expect(m.anims?.length ?? 0).toBe(plain.anims?.length ?? 0);
          const n = tris([m.base.body, m.base.accent, m.base.glass]);
          const n0 = tris([plain.base.body, plain.base.accent, plain.base.glass]);
          // só brises e areia a mais
          expect(n).toBeGreaterThan(n0);
          expect(n - n0).toBeLessThan(400);
          expect(n).toBeLessThan(6200);
          // a mesma variante volta do cache
          expect(buildingModel(type, level, null, tr)).toBe(m);
        }
      }
    }
  });

  it('os outros prédios industriais e militares seguem como são no Deserto', () => {
    for (const type of ['coal_plant', 'tower', 'oil_well'] as const) expect(buildingModel(type, 1, null, 'gulf')).toBe(buildingModel(type, 1));
  });
});
