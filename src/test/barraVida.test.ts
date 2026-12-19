import { describe, expect, it } from 'vitest';
import { HealthBar } from '../game/render/HealthBar.ts';

/** Barra de vida animada (19/12): só visual; a vida chega por `set` e a barra corre, deixa o rastro e some em fade. */
const run = (b: HealthBar, n: number, visible = true, focus = false) => {
  for (let i = 0; i < n; i++) b.tick(1 / 60, visible, focus);
};

describe('barra de vida', () => {
  it('sem tick (recarga) aplica na hora, como antes', () => {
    const b = new HealthBar(1, 1, '#f0b84a');
    b.set(0.4);
    expect(b.fill).toBeCloseTo(0.4);
  });

  it('golpe: a barra corre até a vida nova, o rastro segura e escoa, e tudo assenta', () => {
    const b = new HealthBar(1, 1);
    b.set(1);
    run(b, 30);
    b.set(0.5);
    run(b, 6);
    // logo depois: a barra já desceu quase tudo, o rastro mostra o trecho perdido e a barra pulsa
    expect(b.fill).toBeLessThan(0.65);
    expect(b.trailEnd).toBeGreaterThan(b.fill + 0.3);
    expect(b.thickness).toBeGreaterThan(0.2);
    run(b, 120);
    expect(b.fill).toBeCloseTo(0.5, 2);
    expect(b.trailEnd).toBeCloseTo(b.fill, 3);
    expect(b.thickness).toBeCloseTo(0.2, 3);
  });

  it('parada fica discreta; selecionada fica inteira', () => {
    const b = new HealthBar(1, 1);
    b.set(0.8);
    run(b, 240);
    expect(b.opacity).toBeLessThan(0.6);
    run(b, 60, true, true);
    expect(b.opacity).toBeGreaterThan(0.95);
  });

  it('aparece e some em fade', () => {
    const b = new HealthBar(1, 1);
    b.set(0.7);
    b.tick(1 / 60, true);
    expect(b.group.visible).toBe(true);
    run(b, 60, false);
    expect(b.group.visible).toBe(false);
  });

  it('kill esvazia a barra e a apaga', () => {
    const b = new HealthBar(1, 1);
    b.set(0.6);
    run(b, 30);
    b.kill();
    run(b, 12, false);
    expect(b.group.visible).toBe(true);
    expect(b.fill).toBeLessThan(0.1);
    run(b, 90, false);
    expect(b.group.visible).toBe(false);
  });
});
