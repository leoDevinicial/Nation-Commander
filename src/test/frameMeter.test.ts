import { describe, expect, it } from 'vitest';
import { FrameMeter } from '../lib/frameMeter.ts';

describe('medidor de quadros da partida (FPS no relatório do navegador)', () => {
  it('FPS médio, 1% pior e engasgos', () => {
    const m = new FrameMeter();
    // 60 s a 60 FPS, com um engasgo de 120 ms a cada 10 s
    for (let i = 0; i < 3600; i++) m.add(i % 600 === 0 ? 120 : 1000 / 60);
    const r = m.report()!;
    expect(r.avgFps).toBeGreaterThan(57);
    expect(r.avgFps).toBeLessThan(60.5);
    expect(r.worstMs).toBe(120);
    expect(r.hitchesPerMin).toBeGreaterThan(5);
    expect(r.hitchesPerMin).toBeLessThan(7);
    // 1% de 3600 = 36 quadros: 6 de 120 ms e 30 de ~17 ms
    expect(r.low1Fps).toBeLessThan(40);
    expect(r.low1Fps).toBeGreaterThan(20);
  });

  it('ignora aba em segundo plano e não relata medição curta', () => {
    const m = new FrameMeter();
    for (let i = 0; i < 600; i++) m.add(16.7);
    m.add(25_000);
    expect(m.report()).toBeNull();
    for (let i = 0; i < 1500; i++) m.add(16.7);
    expect(m.report()!.worstMs).toBe(17);
  });
});
