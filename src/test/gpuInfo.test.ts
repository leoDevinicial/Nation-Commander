import { describe, expect, it } from 'vitest';
import { classifyGpu, gpuLabel } from '../lib/gpuInfo.ts';

describe('placa de vídeo em uso', () => {
  it('separa dedicada, integrada, software e celular pelo nome do WebGL', () => {
    expect(classifyGpu('ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('dedicated');
    expect(classifyGpu('ANGLE (AMD, AMD Radeon RX 6600 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('dedicated');
    expect(classifyGpu('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('integrated');
    expect(classifyGpu('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('integrated');
    expect(classifyGpu('ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('integrated');
    expect(classifyGpu('ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('integrated');
    expect(classifyGpu('ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('dedicated');
    expect(classifyGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)')).toBe('software');
    expect(classifyGpu('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('software');
    expect(classifyGpu('Adreno (TM) 650')).toBe('mobile');
    expect(classifyGpu(null)).toBe('unknown');
  });

  it('mostra um nome curto', () => {
    expect(gpuLabel('ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('NVIDIA GeForce GTX 1650');
    expect(gpuLabel('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('Intel UHD Graphics 620');
    expect(gpuLabel('Apple GPU')).toBe('Apple GPU');
  });
});

describe('efeitos de imagem', () => {
  it('seguem o preset e respeitam o que o jogador trocou', async () => {
    const { presetFx, resolveFx } = await import('../lib/graphics.ts');
    expect(presetFx('low')).toMatchObject({ ao: false, bloom: false, grade: false });
    expect(presetFx('ultraplus')).toMatchObject({ ao: true, sunShafts: true, bloom: true });
    const fx = resolveFx('low', { grade: true, bloom: true });
    expect(fx).toMatchObject({ ao: false, bloom: true, grade: true, vignette: false });
  });

  it('configuração salva com lixo é descartada', async () => {
    const { parseSettings } = await import('../state/useSettingsStore.ts');
    const base = parseSettings(null, { quality: 'balanced', shadows: true, adaptiveQuality: true, fpsTarget: 'auto', panSpeed: 1, edgeScroll: false, showFps: false, reducedMotion: false, autoFullscreen: false, lockLandscape: false, volumes: { master: 0.8, music: 0.35, ui: 0.7, ambient: 0.5, combat: 0.75, production: 0.6 }, muted: false, musicMuted: false, localAi: true, showRank: true, matchNews: true, haptics: true, tapOrders: true, imageFx: {} });
    const s = parseSettings(JSON.stringify({ imageFx: { grade: true, bloom: 'sim', hack: true } }), base);
    expect(s.imageFx).toEqual({ grade: true });
  });
});
