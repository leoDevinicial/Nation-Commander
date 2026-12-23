import { describe, expect, it } from 'vitest';
import { modsFor } from '../../shared/sim/modernization.ts';
import { epochEquipment, hasEpochEquipment } from '../game/render/models/epochEquipment.ts';

describe('melhorias visíveis nos veículos de 1914', () => {
  it('cada pacote põe a sua peça, leve e com geometria válida', () => {
    for (const type of ['tank', 'apc', 'mobile_aa'] as const) {
      expect(hasEpochEquipment(type)).toBe(true);
      let sum = 0;
      for (const mod of modsFor(type)) {
        const eq = epochEquipment(type, [mod])!;
        let tris = 0;
        for (const l of [eq.hull, eq.turret])
          for (const g of [l.body, l.glass]) {
            const p = g.getAttribute('position');
            if (!p) continue;
            expect(Array.from(p.array).every(Number.isFinite)).toBe(true);
            tris += (g.index?.count ?? p.count) / 3;
          }
        expect(tris, `${type} ${mod}`).toBeGreaterThan(20);
        sum += tris;
      }
      expect(sum, type).toBeLessThan(1500);
    }
    // navios e obuseiro: a melhoria vale, sem peça no modelo
    expect(epochEquipment('submarine', ['digital_radio'])).toBeNull();
    expect(epochEquipment('towed_artillery', ['digital_radio'])).toBeNull();
  });
});
