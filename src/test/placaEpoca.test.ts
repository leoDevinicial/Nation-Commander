import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BRASS_SKIN, STEEL_SKIN } from '../game/render/plateEpoch.ts';
import { DIAL_1914, DIAL_1939, epochPlate } from '../game/render/plateDial.ts';
import { CONSOLE_SKIN, plateWidth } from '../game/render/UnitPlate.ts';

/** Placas da Grande Guerra (27/12): cada guerra com o próprio instrumento, na mesma leitura da placa normal. */
describe('placas da Grande Guerra', () => {
  it('mesma largura e ponteiro no mesmo lugar: a placa não pula na virada de 1939', () => {
    for (const s of [BRASS_SKIN, STEEL_SKIN]) {
      expect(s.w).toBe(CONSOLE_SKIN.w);
      expect(s.tip.x).toBe(CONSOLE_SKIN.tip.x);
      expect(s.tip.y).toBeLessThan(s.h);
      expect(s.bar.x1 - s.bar.x0).toBeGreaterThan(110);
    }
    for (const s of [DIAL_1914, DIAL_1939]) {
      expect(s.w).toBe(CONSOLE_SKIN.w);
      expect(s.tip.x).toBe(CONSOLE_SKIN.tip.x);
      // o mostrador é redondo e cabe inteiro na placa
      expect(s.bar.x1 - s.bar.x0).toBeCloseTo(s.bar.y1 - s.bar.y0);
      expect(s.bar.y0).toBeGreaterThan(0);
      expect(s.bar.y1).toBeLessThan(s.h);
    }
  });

  it('no celular a placa é menor, em pé e deitado', () => {
    expect(plateWidth(390, 844)).toBe(196);
    expect(plateWidth(844, 390)).toBe(196);
    expect(plateWidth(1280, 720)).toBe(246);
    expect(plateWidth(1024, 768)).toBe(246);
  });

  it('veículos e navios usam o velocímetro; quem anda a pé fica com o instrumento da época', () => {
    expect(epochPlate(1, true)).toBe(DIAL_1914);
    expect(epochPlate(2, true)).toBe(DIAL_1939);
    expect(epochPlate(1, false)).toBe(BRASS_SKIN);
    expect(epochPlate(2, false)).toBe(STEEL_SKIN);
  });

  it('a cor continua dizendo a vida: verde cheio, âmbar no meio, vermelho baixo', () => {
    const c = new THREE.Color();
    for (const s of [BRASS_SKIN, STEEL_SKIN, DIAL_1914, DIAL_1939]) {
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
    for (const s of [BRASS_SKIN, STEEL_SKIN, DIAL_1914, DIAL_1939]) for (const u of ['uTex', 'uBar', 'uFill', 'uTrail', 'uPulse', 'uAlpha', 'uTime']) expect(s.fragment).toContain(u);
  });
});
