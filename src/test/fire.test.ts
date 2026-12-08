import { describe, expect, it } from 'vitest';
import { FIRE_START, fireLevel, fireSpots } from '../game/render/FireLayer.ts';

describe('incêndio dos prédios (1.8.8)', () => {
  it('pega fogo abaixo de 60% da vida e cresce até a ruína', () => {
    expect(fireLevel(1)).toBe(0);
    expect(fireLevel(FIRE_START)).toBe(0);
    expect(fireLevel(0.55)).toBeGreaterThan(0);
    expect(fireLevel(0.3)).toBeGreaterThan(fireLevel(0.5));
    expect(fireLevel(0.05)).toBe(1);
    // prédio destruído (vida 0) não tem incêndio: some com o prédio
    expect(fireLevel(0)).toBe(0);
  });

  it('mais focos com mais fogo, e prédios grandes têm mais lugar para eles', () => {
    expect(fireSpots(0, 3)).toBe(0);
    expect(fireSpots(0.2, 3)).toBe(1);
    expect(fireSpots(1, 1.5)).toBe(3);
    expect(fireSpots(1, 6)).toBe(5);
    expect(fireSpots(0.5, 6)).toBeLessThan(fireSpots(1, 6));
  });
});
