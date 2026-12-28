import { describe, expect, it } from 'vitest';
import { MOBILE_TARGET, PHONE, knob, runner, setup } from './perfHarness.ts';
import type { ProfileStore } from '../game/perf/kgps.ts';
import { PaceGuard, SHARP_PIXELS, sharpRatio, sharpSteps } from '../lib/sharpness.ts';

/** Botão de resolução como no celular: 0 a 3 são os níveis de sempre, 4 a 6 os extras. */
const res = () => knob('resolution', { levels: 7, floor: 0, rest: 3, helps: ['gpu'] });
const phone = (r: ReturnType<typeof res>, store?: ProfileStore, adaptive = true) => setup([r], { caps: PHONE, target: MOBILE_TARGET, store, adaptive });
/** Custo da placa por nível: 1,6× a cada degrau extra. */
const gpu = (base: number, level: number) => base * 1.6 ** Math.max(-3, level - 3);

describe('teto de resolução do celular', () => {
  it('sai do total de pixels da tela, nunca abaixo do preset nem acima do aparelho', () => {
    const r = sharpRatio({ dpr: 3, width: 393, height: 852 }, 1);
    expect(r).toBeGreaterThan(1.8);
    expect(393 * 852 * r * r).toBeLessThanOrEqual(SHARP_PIXELS.match + 1);
    expect(sharpRatio({ dpr: 1.5, width: 360, height: 640 }, 1)).toBe(1.5);
    expect(sharpRatio({ dpr: 2, width: 800, height: 1280 }, 1.25)).toBe(1.25);
    expect(sharpRatio({ dpr: 3, width: 393, height: 852, memoryGb: 2 }, 1)).toBe(1);
  });
  it('poucos degraus crescentes que terminam no teto', () => {
    const s = sharpSteps(1, 1.95);
    expect(s).toHaveLength(3);
    expect(s.at(-1)).toBeCloseTo(1.95);
    expect(s[0]).toBeGreaterThan(1.15);
    expect(sharpSteps(1, 1.05)).toEqual([]);
  });
});

describe('KGPS: níveis extras', () => {
  it('com folga, sobe até o topo sem perder ritmo, e a próxima partida já começa nele', () => {
    let saved: Record<string, number> | null = null;
    const store: ProfileStore = { load: () => saved, save: (l) => (saved = l) };
    const r = res();
    const { kgps } = phone(r, store);
    expect(r.state.level).toBe(3);
    runner(kgps, () => ({ cpu: 5, gpu: gpu(3.5, r.state.level) })).run(60_000);
    expect(r.state.level).toBe(6);
    expect(kgps.fidelity()).toBe(1);
    const again = res();
    phone(again, store);
    expect(again.state.level).toBe(6);
  });

  it('para no degrau antes de o jogo cair de 60 para 30, mesmo com a meta em 30', () => {
    const r = res();
    const { kgps } = phone(r);
    const run = runner(kgps, () => ({ cpu: 5, gpu: gpu(9, r.state.level) }));
    let slow = 0;
    for (let i = 0; i < 200; i++) {
      run.run(1000);
      if (r.state.level > 4) slow++;
    }
    expect(r.state.level).toBe(4);
    expect(kgps.last!.p50).toBeLessThan(17);
    // uma prova curta em mais de três minutos
    expect(slow).toBeLessThanOrEqual(6);
  });

  it('batalha pesa na placa: devolve os extras; depois a nitidez volta', () => {
    const r = res();
    const { kgps } = phone(r);
    let base = 3.5;
    const run = runner(kgps, () => ({ cpu: 5, gpu: gpu(base, r.state.level) }));
    run.run(60_000);
    expect(r.state.level).toBe(6);
    base = 10;
    run.run(9_000);
    expect(r.state.level).toBe(3);
    base = 3.5;
    run.run(150_000);
    expect(r.state.level).toBe(6);
  });

  it('se o motivo é o processador, a nitidez fica', () => {
    const r = res();
    const { kgps } = phone(r);
    let cpu = 5;
    const run = runner(kgps, () => ({ cpu, gpu: gpu(3.5, r.state.level) }));
    run.run(60_000);
    cpu = 25;
    run.run(120_000);
    expect(r.state.level).toBe(6);
  });

  it('aparelho fraco desce como sempre desceu', () => {
    const r = res();
    const { kgps } = phone(r);
    runner(kgps, () => ({ cpu: 5, gpu: gpu(45, r.state.level) })).run(60_000);
    expect(r.state.level).toBeLessThan(3);
  });

  it('qualidade adaptativa desligada: fica na densidade do preset; religada, volta a subir', () => {
    const r = res();
    const { kgps } = phone(r, undefined, false);
    const run = runner(kgps, () => ({ cpu: 5, gpu: 4 }));
    run.run(30_000);
    expect(r.state.level).toBe(3);
    kgps.setAdaptive(true, run.clock.now);
    run.run(60_000);
    expect(r.state.level).toBe(6);
    kgps.setAdaptive(false, run.clock.now);
    expect(r.state.level).toBe(3);
  });
});

it('vigia do menu avisa uma vez só', () => {
  const g = new PaceGuard();
  let hits = 0;
  for (let i = 0; i < 200; i++) if (g.slow(33)) hits++;
  expect(hits).toBe(1);
  const ok = new PaceGuard();
  for (let i = 0; i < 200; i++) expect(ok.slow(i % 10 ? 16.7 : 300)).toBe(false);
});

describe('KGPS: primeira partida no celular em qualidade alta', () => {
  const high = () => knob('resolution', { levels: 8, floor: 3, emergencyFloor: 0, helps: ['gpu'] });
  const start = (saved: Record<string, number> | null, adaptive = true) => {
    const r = high();
    const { kgps } = setup([r], { caps: PHONE, target: MOBILE_TARGET, adaptive, firstRun: { resolution: 2 }, store: { load: () => saved, save: () => {} } });
    return { r, kgps };
  };
  it('sem ajuste aprendido começa leve e sobe com folga', () => {
    const { r, kgps } = start(null);
    expect(r.state.level).toBe(2);
    runner(kgps, () => ({ cpu: 5, gpu: 4 })).run(120_000);
    expect(r.state.level).toBe(7);
  });
  it('o aprendido manda, e com o ajuste automático desligado vale a qualidade escolhida', () => {
    expect(start({ resolution: 5 }).r.state.level).toBe(5);
    expect(start({ shadows: 1 }).r.state.level).toBe(7);
    expect(start(null, false).r.state.level).toBe(7);
  });
});

describe('KGPS: qualidade alta num celular que não aguenta', () => {
  const f = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
  const scene = (weight: number, firstRun: Record<string, number>) => {
    const res = knob('resolution', { levels: 8, floor: 3, emergencyFloor: 0, helps: ['gpu'] });
    const fx = ['a', 'b', 'c'].map((id) => knob(id, { levels: 3, helps: ['gpu'] }));
    const { kgps } = setup([res, ...fx], { caps: PHONE, target: MOBILE_TARGET, firstRun, cfg: { keepPace: true, collapseSamples: 8 } });
    const gpu = () => weight * f[res.state.level]! ** 2 * (0.4 + 0.1 * fx.reduce((a, k) => a + k.state.level, 0));
    return { gpu, run: runner(kgps, () => ({ cpu: 6, gpu: gpu() })) };
  };
  it('começa leve e nunca troca o ritmo por qualidade', () => {
    const { gpu, run } = scene(150, { resolution: 2, a: 0, b: 0, c: 0 });
    let slow = 0;
    for (let i = 0; i < 180; i++) {
      run.run(1000);
      if (gpu() > 17) slow++;
    }
    expect(gpu()).toBeLessThan(17);
    expect(slow).toBeLessThanOrEqual(15);
  });
  it('se abrir na qualidade cheia a 6 quadros, sai do buraco em até 12 s', () => {
    const { gpu, run } = scene(180, {});
    run.run(12_000);
    expect(gpu()).toBeLessThan(34);
  });
});
