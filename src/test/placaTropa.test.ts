import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { plateColor, plateNumber } from '../game/render/UnitPlate.ts';

/** Placa da tropa (2.5.5): só visual; o número acompanha a barra e a cor segue a fração. */
describe('placa da tropa', () => {
  it('o número acompanha a barra enquanto ela corre e assenta na vida do snapshot', () => {
    expect(plateNumber(1, 78, 100)).toBe(100);
    expect(plateNumber(0.9, 78, 100)).toBe(90);
    expect(plateNumber(0.78, 78, 100)).toBe(78);
  });

  it('tropa viva nunca mostra 0, morta mostra 0', () => {
    expect(plateNumber(0.001, 0.2, 100)).toBe(1);
    expect(plateNumber(0, 0, 100)).toBe(0);
  });

  it('verde cheio, vermelho baixo', () => {
    const c = new THREE.Color();
    plateColor(1, c);
    expect(c.g).toBeGreaterThan(c.r);
    plateColor(0.1, c);
    expect(c.r).toBeGreaterThan(c.g);
  });
});
