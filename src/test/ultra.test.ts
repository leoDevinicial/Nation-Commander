import { describe, expect, it } from 'vitest';
import { GRAPHICS_PRESETS, HEAVY_PRESETS, PROFILES, detectPreset } from '../lib/graphics.ts';
import { parseSettings } from '../state/useSettingsStore.ts';
import { PartBuilder, setModelDetail } from '../game/render/models/kit.ts';
import { GROUND_MAX, GROUND_MIN, groundHeightTexture } from '../game/render/Water.ts';

describe('preset Ultra', () => {
  it('existe, é o mais caro e nunca é escolhido automaticamente', () => {
    expect(GRAPHICS_PRESETS).toContain('ultra');
    expect(PROFILES.ultra.ultra).toBe(true);
    expect(PROFILES.ultra.shadowMapSize).toBeGreaterThan(PROFILES.high.shadowMapSize);
    expect(PROFILES.ultra.dynamicLights).toBeGreaterThan(PROFILES.high.dynamicLights);
    for (const p of ['low', 'balanced', 'high'] as const) expect(PROFILES[p].ultra).toBe(false);
    for (const hints of [
      { coarsePointer: false, shortSide: 1440, memoryGb: 32, cores: 16 },
      { coarsePointer: true, shortSide: 400 },
    ])
      expect(detectPreset(hints)).not.toBe('ultra');
  });

  it('modelos do Ultra têm arestas arredondadas e mais segmentos (menos "tudo quadrado")', () => {
    const count = () => {
      const b = new PartBuilder();
      b.box(1, 1, 1, '#888888', [0, 0, 0]);
      b.cyl(0.3, 0.3, 1, '#888888', [0, 0, 0]);
      const g = b.build();
      const n = g.getAttribute('position').count;
      g.dispose();
      return n;
    };
    setModelDetail('standard');
    const standard = count();
    setModelDetail('ultra');
    const ultra = count();
    setModelDetail('standard');
    expect(ultra).toBeGreaterThan(standard * 2);
  });

  it('peças minúsculas continuam com quinas vivas (economia de vértices)', () => {
    const verts = () => {
      const b = new PartBuilder();
      b.box(0.02, 0.5, 0.5, '#888888', [0, 0, 0]);
      const g = b.build();
      const n = g.getAttribute('position').count;
      g.dispose();
      return n;
    };
    setModelDetail('ultra');
    const ultra = verts();
    setModelDetail('standard');
    expect(ultra).toBe(verts());
  });

  it('altura do chão para a água: 1 texel por vértice, faixa codificada e limitada', () => {
    const g = groundHeightTexture([GROUND_MIN, 0, -0.7, GROUND_MAX, 5, -5], 3, 2);
    const d = g.texture.image.data as Uint8Array;
    expect([g.texture.image.width, g.texture.image.height]).toEqual([3, 2]);
    expect(d[0]).toBe(0);
    expect(d[3]).toBe(255);
    expect(d[4]).toBe(255);
    expect(d[5]).toBe(0);
    // decodifica com erro abaixo de 1 cm do mapa
    const dec = (v: number) => GROUND_MIN + (v / 255) * (GROUND_MAX - GROUND_MIN);
    expect(Math.abs(dec(d[1]!) - 0)).toBeLessThan(0.005);
    expect(Math.abs(dec(d[2]!) + 0.7)).toBeLessThan(0.005);
    g.texture.dispose();
  });
});

describe('preset Ultra+', () => {
  it('existe, vai além do Ultra em tudo, pede confirmação e nunca é escolhido automaticamente', () => {
    expect(GRAPHICS_PRESETS.at(-1)).toBe('ultraplus');
    expect(HEAVY_PRESETS).toEqual(['ultraplus']);
    const u = PROFILES.ultra;
    const p = PROFILES.ultraplus;
    expect(p.ultra).toBe(true);
    expect(p.cinematic).toBe(true);
    for (const q of ['low', 'balanced', 'high', 'ultra'] as const) expect(PROFILES[q].cinematic).toBe(false);
    expect(p.shadowMapSize).toBeGreaterThan(u.shadowMapSize);
    expect(p.pixelRatioCap).toBeGreaterThan(u.pixelRatioCap);
    expect(p.maxEffects).toBeGreaterThan(u.maxEffects);
    expect(p.dynamicLights).toBeGreaterThan(u.dynamicLights);
    for (const hints of [
      { coarsePointer: false, shortSide: 1440, memoryGb: 64, cores: 32 },
      { coarsePointer: true, shortSide: 400 },
    ])
      expect(detectPreset(hints)).not.toBe('ultraplus');
  });

  it('a escolha fica salva nas configurações', () => {
    const base = parseSettings(null, {
      quality: 'balanced',
      shadows: true,
      adaptiveQuality: true,
      fpsTarget: 'auto',
      panSpeed: 1,
      edgeScroll: false,
      showFps: false,
      reducedMotion: false,
      autoFullscreen: false,
      lockLandscape: false,
      volumes: { master: 0.8, music: 0.35, ui: 0.7, ambient: 0.5, combat: 0.75, production: 0.6 },
      muted: false,
      musicMuted: false,
    localAi: true, showRank: true, matchNews: true,
      haptics: true, tapOrders: true,
      imageFx: {},
    });
    expect(parseSettings(JSON.stringify({ quality: 'ultraplus' }), base).quality).toBe('ultraplus');
  });

  it('modelos do Ultra+ são mais suaves que os do Ultra (mais vértices nas mesmas peças)', () => {
    const count = () => {
      const b = new PartBuilder();
      b.box(1, 1, 1, '#888888', [0, 0, 0]);
      b.box(0.06, 0.5, 0.5, '#888888', [0, 0, 0]);
      b.cyl(0.3, 0.3, 1, '#888888', [0, 0, 0]);
      b.sphere(0.3, '#888888', [0, 0, 0]);
      const g = b.build();
      const n = g.getAttribute('position').count;
      g.dispose();
      return n;
    };
    setModelDetail('ultra');
    const ultra = count();
    setModelDetail('cinematic');
    const cine = count();
    setModelDetail('standard');
    expect(cine).toBeGreaterThan(ultra * 1.5);
  });
});

describe('destruição detalhada dos prédios por preset', () => {
  it('fica fora do Mobile/Baixo e do Equilibrado e liga do Alto para cima', () => {
    expect(PROFILES.low.destruction).toBe(false);
    expect(PROFILES.balanced.destruction).toBe(false);
    for (const p of ['high', 'ultra', 'ultraplus'] as const) expect(PROFILES[p].destruction).toBe(true);
  });
});
