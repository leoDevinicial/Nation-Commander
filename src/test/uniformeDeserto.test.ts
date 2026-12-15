import { afterEach, describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { unitModel, unitModelKey } from '../game/render/models/unitModels.ts';
import { setSoldierTheater } from '../game/render/models/soldiers.ts';

/** Cores médias (R, G, B) das peças dos soldados de um modelo. */
function meanColor(type: Parameters<typeof unitModel>[0]): [number, number, number] {
  const parts = unitModel(type).motion.soldiers!.parts;
  let r = 0, g = 0, b = 0, n = 0;
  for (const p of parts) {
    const c = (p.body as THREE.BufferGeometry).getAttribute('color');
    if (!c) continue;
    for (let i = 0; i < c.count; i++) {
      r += c.getX(i);
      g += c.getY(i);
      b += c.getZ(i);
      n++;
    }
  }
  return [r / n, g / n, b / n];
}

/** Uniforme de deserto (1.8.46): só no mapa Deserto, só a infantaria, sem mudar peças nem orçamento. */
describe('uniforme de deserto', () => {
  afterEach(() => setSoldierTheater('default'));

  it('a infantaria troca de modelo no Deserto; veículos e espião, não', () => {
    setSoldierTheater('desert');
    expect(unitModelKey('infantry')).toBe('infantry~desert');
    expect(unitModelKey('special_forces')).toBe('special_forces~desert');
    expect(unitModelKey('tank')).toBe('tank');
    expect(unitModelKey('spy')).toBe('spy');
    setSoldierTheater('default');
    expect(unitModelKey('infantry')).toBe('infantry');
  });

  it('cores de areia: mais claras e mais quentes que o verde-oliva, com as mesmas peças', () => {
    const olive = meanColor('infantry');
    const partsOlive = unitModel('infantry').motion.soldiers!.parts.length;
    setSoldierTheater('desert');
    const sand = meanColor('infantry');
    expect(unitModel('infantry').motion.soldiers!.parts.length).toBe(partsOlive);
    expect(sand[0] + sand[1] + sand[2]).toBeGreaterThan((olive[0] + olive[1] + olive[2]) * 1.3);
    // areia: o vermelho passa o azul com folga (tom quente)
    expect(sand[0] - sand[2]).toBeGreaterThan(olive[0] - olive[2]);
  });
});
