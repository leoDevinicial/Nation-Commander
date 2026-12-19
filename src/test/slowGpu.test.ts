import { describe, expect, it } from 'vitest';
import { classifyGpu } from '../lib/gpuInfo.ts';
import { SlowGpuWatch, SLOW_FPS, WARMUP_MS, WINDOW_MS, slowGpuApplies } from '../lib/slowGpu.ts';

/** Alimenta `secs` segundos a `fps` e diz se o aviso disparou. */
function run(watch: SlowGpuWatch, fps: number, secs: number): boolean {
  const ms = 1000 / fps;
  let fired = false;
  for (let t = 0; t < secs * 1000; t += ms) fired = watch.add(ms) || fired;
  return fired;
}

describe('aviso de jogo lento na placa integrada', () => {
  it('só vale para a integrada e o desenho por software', () => {
    expect(slowGpuApplies(classifyGpu('ANGLE (Intel, Intel(R) UHD Graphics (0x0000A78B) Direct3D11 vs_5_0 ps_5_0, D3D11-32.0.101.7088)'))).toBe(true);
    expect(slowGpuApplies(classifyGpu('Google SwiftShader'))).toBe(true);
    expect(slowGpuApplies(classifyGpu('ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11)'))).toBe(false);
    expect(slowGpuApplies(classifyGpu('Adreno (TM) 740'))).toBe(false);
    expect(slowGpuApplies(classifyGpu(''))).toBe(false);
  });

  it('dispara uma vez com a partida lenta, depois do aquecimento', () => {
    const w = new SlowGpuWatch();
    expect(run(w, 28, (WARMUP_MS - 1000) / 1000)).toBe(false);
    expect(run(w, 28, (WINDOW_MS + 2000) / 1000)).toBe(true);
    expect(run(w, 20, 60)).toBe(false);
  });

  it('não dispara com a partida lisa nem com quadros de aba em segundo plano', () => {
    const w = new SlowGpuWatch();
    expect(run(w, SLOW_FPS + 5, 120)).toBe(false);
    for (let i = 0; i < 200; i++) expect(w.add(5000)).toBe(false);
    expect(run(w, 165, 60)).toBe(false);
  });
});
