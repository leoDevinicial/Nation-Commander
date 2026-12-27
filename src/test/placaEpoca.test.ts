import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BRASS_SKIN, STEEL_SKIN } from '../game/render/plateEpoch.ts';
import { CONSOLE_SKIN } from '../game/render/UnitPlate.ts';

/** Placas da Grande Guerra (27/12): cada guerra com o próprio instrumento, na mesma leitura da placa normal. */
describe('placas da Grande Guerra', () => {
  it('mesma largura e ponteiro no mesmo lugar: a placa não pula na virada de 1939', () => {
    for (const s of [BRASS_SKIN, STEEL_SKIN]) {
      expect(s.w).toBe(CONSOLE_SKIN.w);
      expect(s.tip.x).toBe(CONSOLE_SKIN.tip.x);
      expect(s.tip.y).toBeLessThan(s.h);
      expect(s.bar.x1 - s.bar.x0).toBeGreaterThan(110);
    }
  });

  it('a cor continua dizendo a vida: verde cheio, âmbar no meio, vermelho baixo', () => {
    const c = new THREE.Color();
    for (const s of [BRASS_SKIN, STEEL_SKIN]) {
      s.color(1, c);
      expect(c.g).toBeGreaterThan(c.r);
      s.color(0.6, c);
      expect(c.r).toBeGreaterThan(c.g);
      expect(c.g).toBeGreaterThan(c.b * 2);
      s.color(0.1, c);
      expect(c.r).toBeGreaterThan(c.g * 3);
    }
  });

  it('o shader de cada placa usa as variáveis que a `UnitPlate` alimenta', () => {
    for (const s of [BRASS_SKIN, STEEL_SKIN]) for (const u of ['uTex', 'uBar', 'uFill', 'uTrail', 'uPulse', 'uAlpha', 'uTime']) expect(s.fragment).toContain(u);
  });
});
