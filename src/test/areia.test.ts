import { describe, expect, it } from 'vitest';
import { SandField } from '../game/render/sandField.ts';

/** Areia do Deserto (16/12, 1.8.43, `render/sandField.ts`): só visual. */
describe('areia que guarda as marcas', () => {
  it('a cratera afunda no meio, levanta a borda e joga areia para fora', () => {
    const s = new SandField(64, 64);
    s.crater(32, 32, 2, 1);
    const [dep, , churn] = s.sample(32, 32);
    expect(dep).toBeGreaterThan(150);
    expect(churn).toBeGreaterThan(100);
    // borda: logo fora do raio (com folga para a irregularidade), a areia sobe
    let rim = 0;
    for (let a = 0; a < Math.PI * 2; a += 0.1) rim = Math.max(rim, s.sample(32 + Math.cos(a) * 2.45, 32 + Math.sin(a) * 2.45)[1]);
    expect(rim).toBeGreaterThan(60);
    // longe da cratera, nada
    expect(s.sample(32 + 7, 32)).toEqual([0, 0, 0]);
    s.dispose();
  });

  it('o sulco do veículo afunda sob a roda e empurra a areia para os lados', () => {
    const s = new SandField(32, 32);
    s.ruts(16, 16, 0, 0.5, 0.3, 1, 1);
    expect(s.sample(16, 16.5)[0]).toBeGreaterThan(10);
    expect(s.sample(16, 16)[0]).toBe(0);
    const side = Math.max(s.sample(16, 16.5 + 0.38)[1], s.sample(16, 16.5 - 0.38)[1]);
    expect(side).toBeGreaterThan(0);
    s.dispose();
  });

  it('pisadas repetidas abrem um caminho batido', () => {
    const s = new SandField(16, 16);
    s.step(8, 8);
    const one = s.sample(8, 8)[0];
    for (let i = 0; i < 6; i++) s.step(8, 8);
    expect(s.sample(8, 8)[0]).toBeGreaterThan(one * 3);
    s.dispose();
  });

  it('o vento apaga tudo aos poucos e libera os blocos', () => {
    const s = new SandField(64, 64);
    s.crater(20, 20, 2, 1);
    s.ruts(40, 40, 1, 0.5, 0.3, 1, 1);
    expect(s.activeTiles).toBeGreaterThan(0);
    s.update(30);
    const mid = s.sample(20, 20);
    expect(mid[0]).toBeGreaterThan(0);
    expect(mid[2]).toBeLessThan(200);
    for (let i = 0; i < 400; i++) s.update(1);
    expect(s.sample(20, 20)).toEqual([0, 0, 0]);
    expect(s.activeTiles).toBe(0);
    s.dispose();
  });

  it('só a fileira de blocos tocada vai para a placa, sem faixa passando do fim da linha', () => {
    const s = new SandField(256, 256);
    s.texture.updateRanges.length = 0;
    s.step(10, 10);
    s.step(200, 10);
    s.flush();
    const row = s.size * 4;
    const ranges = s.texture.updateRanges;
    // o three.js manda cada faixa como uma linha (altura 1): faixa maior que a linha é recusada pelo WebGL (bug da 1.8.45)
    for (const r of ranges) expect(Math.floor(r.start / row)).toBe(Math.floor((r.start + r.count - 1) / row));
    // as duas pisadas caem na mesma fileira de blocos: uma faixa por linha da fileira, do primeiro ao último bloco tocado
    expect(ranges.length).toBe(32);
    const x0 = (ranges[0]!.start % row) / 4;
    const x1 = x0 + ranges[0]!.count / 4;
    const px = (x: number) => Math.floor((x / s.span) * s.size);
    expect(x0).toBeLessThanOrEqual(px(10));
    expect(x1).toBeGreaterThan(px(200));
    s.dispose();
  });
});
