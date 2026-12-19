import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HealthBar } from '../game/render/HealthBar.ts';

/** Barra de vida animada (19/12): só visual; a vida chega por `set` e a barra corre, deixa o rastro e some em fade. */
const parts = (b: HealthBar) => {
  const [bg, chip, fg] = b.group.children as THREE.Mesh[];
  return { bg: bg!, chip: chip!, fg: fg! };
};

describe('barra de vida', () => {
  it('sem tick (recarga) aplica na hora, como antes', () => {
    const b = new HealthBar(1, 1, '#f0b84a');
    b.set(0.4);
    expect(parts(b).fg.scale.x).toBeCloseTo(0.4);
  });

  it('golpe: a barra corre até a vida nova, o rastro segura e escoa, e tudo assenta', () => {
    const b = new HealthBar(1, 1);
    b.set(1);
    for (let i = 0; i < 30; i++) b.tick(1 / 60, true);
    b.set(0.5);
    for (let i = 0; i < 6; i++) b.tick(1 / 60, true);
    const { fg, chip } = parts(b);
    // logo depois: a barra já desceu quase tudo, o rastro mostra o trecho perdido
    expect(fg.scale.x).toBeLessThan(0.65);
    expect(chip.visible).toBe(true);
    expect(chip.scale.x).toBeGreaterThan(0.3);
    for (let i = 0; i < 120; i++) b.tick(1 / 60, true);
    expect(fg.scale.x).toBeCloseTo(0.5, 2);
    expect(chip.visible).toBe(false);
    // o pulso volta ao tamanho normal
    expect(fg.scale.y).toBeCloseTo(0.16, 3);
  });

  it('aparece e some em fade', () => {
    const b = new HealthBar(1, 1);
    b.set(0.7);
    b.tick(1 / 60, true);
    expect(b.group.visible).toBe(true);
    for (let i = 0; i < 60; i++) b.tick(1 / 60, false);
    expect(b.group.visible).toBe(false);
  });
});
