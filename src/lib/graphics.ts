/**
 * Presets gráficos. Controlam apenas custo de renderização (resolução, sombras, efeitos,
 * vegetação, camadas decorativas do globo) — nunca regras ou resultados da simulação.
 */
export type GraphicsPreset = 'low' | 'balanced' | 'high' | 'ultra' | 'ultraplus';

export const GRAPHICS_PRESETS: readonly GraphicsPreset[] = ['low', 'balanced', 'high', 'ultra', 'ultraplus'];

/**
 * Versão do visual dos presets: sobe quando o custo ou a aparência dos presets mudam (novos
 * efeitos, modelos, água…). O ajuste aprendido pelo KGPS em cada aparelho vale só para a mesma
 * versão (ver `profileKey`), para não reaplicar ajustes de um visual antigo.
 */
export const GRAPHICS_REVISION = 5;

/** Presets que pedem confirmação (aviso de desempenho) antes de serem ativados. */
export const HEAVY_PRESETS: readonly GraphicsPreset[] = ['ultraplus'];

export const PRESET_LABELS: Record<GraphicsPreset, string> = {
  low: 'Mobile/Baixo',
  balanced: 'Equilibrado',
  high: 'Alto',
  ultra: 'Ultra',
  ultraplus: 'Ultra+',
};

export interface GraphicsProfile {
  /** Limite do devicePixelRatio aplicado ao renderizador. */
  pixelRatioCap: number;
  antialias: boolean;
  /** Sombras dinâmicas permitidas pelo preset (o jogador ainda pode desligá-las). */
  shadows: boolean;
  shadowMapSize: number;
  /** Detalhe do terreno e densidade de vegetação. */
  terrain: 'low' | 'high';
  /** Máximo de efeitos simultâneos (traçantes, clarões, explosões). */
  maxEffects: number;
  /** Oclusão de ambiente em espaço de tela (sombras de contato e cantos). */
  ao: boolean;
  /** Reflexo da água: espelho real da cena ('planar') ou só do céu ('sky'). */
  reflections: 'planar' | 'sky';
  /** Exposição que se adapta à luminosidade da tela. */
  adaptiveExposure: boolean;
  /** Luzes pontuais de disparos e explosões (0 = desligado). */
  dynamicLights: number;
  /** Mapa de ambiente atualizado com o cenário ao redor da câmera. */
  envProbe: boolean;
  /**
   * Recursos só do Ultra (placas de vídeo dedicadas): modelos arredondados e com mais segmentos,
   * água com ondas físicas e espuma, fumaça volumétrica, feixes de luz do sol na névoa e
   * exposição local que clareia regiões em sombra.
   */
  ultra: boolean;
  /** Ondas na malha da água, espuma nas cristas e rastro mais visível (03/11: do Alto para cima). */
  waterWaves: boolean;
  /**
   * Ultra+ (cinematográfico): vai além do Ultra — modelos bem mais arredondados (≈20% low-poly,
   * 80% realista), sombras de alta resolução com penumbra larga, sombras de nuvens que se movem
   * sobre o mapa, fumaça densa que se espalha com o vento, brilho (bloom) em fogo e reflexos,
   * feixes de sol com mais amostras e reflexos de ambiente mais nítidos.
   */
  cinematic: boolean;
  /**
   * Destruição detalhada dos prédios (2.0.5): estágios de dano no modelo, pedaços com física e desabamento com
   * ruína. Sem ela (Mobile/Baixo e Equilibrado), o prédio destruído some na explosão; o fogo continua.
   */
  destruction: boolean;
  /** Globo do menu. */
  globe: { textureWidth: number; clouds: boolean; stars: number; maxFps: number };
}

export const PROFILES: Record<GraphicsPreset, GraphicsProfile> = {
  low: {
    pixelRatioCap: 1,
    antialias: false,
    shadows: false,
    shadowMapSize: 1024,
    terrain: 'low',
    maxEffects: 60,
    ao: false,
    reflections: 'sky',
    adaptiveExposure: false,
    dynamicLights: 0,
    envProbe: false,
    ultra: false,
    waterWaves: false,
    cinematic: false,
    destruction: false,
    globe: { textureWidth: 1024, clouds: false, stars: 400, maxFps: 60 },
  },
  balanced: {
    pixelRatioCap: 1.25,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    terrain: 'high',
    maxEffects: 120,
    ao: false,
    reflections: 'planar',
    adaptiveExposure: true,
    dynamicLights: 2,
    envProbe: false,
    ultra: false,
    waterWaves: false,
    cinematic: false,
    destruction: false,
    globe: { textureWidth: 2048, clouds: true, stars: 1200, maxFps: 60 },
  },
  high: {
    pixelRatioCap: 2,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    terrain: 'high',
    maxEffects: 160,
    ao: true,
    reflections: 'planar',
    adaptiveExposure: true,
    dynamicLights: 4,
    envProbe: true,
    ultra: false,
    waterWaves: true,
    cinematic: false,
    destruction: true,
    globe: { textureWidth: 4096, clouds: true, stars: 2000, maxFps: 60 },
  },
  ultra: {
    pixelRatioCap: 2,
    antialias: true,
    shadows: true,
    shadowMapSize: 4096,
    terrain: 'high',
    maxEffects: 220,
    ao: true,
    reflections: 'planar',
    adaptiveExposure: true,
    dynamicLights: 6,
    envProbe: true,
    ultra: true,
    waterWaves: true,
    cinematic: false,
    destruction: true,
    globe: { textureWidth: 4096, clouds: true, stars: 2400, maxFps: 60 },
  },
  ultraplus: {
    pixelRatioCap: 2.5,
    antialias: true,
    shadows: true,
    shadowMapSize: 8192,
    terrain: 'high',
    maxEffects: 300,
    ao: true,
    reflections: 'planar',
    adaptiveExposure: true,
    dynamicLights: 8,
    envProbe: true,
    ultra: true,
    waterWaves: true,
    cinematic: true,
    destruction: true,
    globe: { textureWidth: 4096, clouds: true, stars: 3000, maxFps: 60 },
  },
};

export interface DeviceHints {
  coarsePointer: boolean;
  /** navigator.deviceMemory (GB), quando o navegador informa. */
  memoryGb?: number;
  cores?: number;
  shortSide: number;
}

/** Escolha inicial conservadora: aparelhos de toque ou modestos começam no preset baixo. */
export function detectPreset(h: DeviceHints): GraphicsPreset {
  if (h.coarsePointer && h.shortSide < 820) return 'low';
  if ((h.memoryGb !== undefined && h.memoryGb <= 4) || (h.cores !== undefined && h.cores <= 4)) return 'low';
  return 'balanced';
}

export function currentDeviceHints(): DeviceHints {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    coarsePointer: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
    memoryGb: nav.deviceMemory,
    cores: nav.hardwareConcurrency || undefined,
    shortSide: Math.min(window.screen?.width ?? window.innerWidth, window.screen?.height ?? window.innerHeight),
  };
}

/** A consulta fica guardada (é lida em todo quadro); o resultado dela segue vivo. */
let calm: { by: typeof matchMedia; q: MediaQueryList } | null = null;

export function prefersReducedMotion(): boolean {
  if (typeof matchMedia !== 'function') return false;
  if (calm?.by !== matchMedia) calm = { by: matchMedia, q: matchMedia('(prefers-reduced-motion: reduce)') };
  return calm!.q.matches;
}

/** Computador (também o de tela sensível ao toque): tudo o que não é celular nem tablet. */
export function isComputer(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  // o iPad diz que é um Mac
  return !/Android|iPhone|iPad|iPod|Mobile/i.test(ua) && !(/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function isTouchDevice(): boolean {
  return typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
}

/**
 * Efeitos de imagem (pós-processamento) que o jogador liga e desliga por conta própria (06/12), em qualquer preset.
 * Cada um começa no valor do preset (`presetFx`) e pode ser trocado nas Configurações (`Settings.imageFx` guarda só o
 * que o jogador mudou). Os três primeiros recriam passes pesados e valem na próxima partida; os outros quatro são um
 * passe só, barato, e mudam na hora.
 */
export type FxId = 'ao' | 'sunShafts' | 'bloom' | 'grade' | 'vignette' | 'sharpen' | 'tiltShift';
export const FX_IDS: readonly FxId[] = ['ao', 'sunShafts', 'bloom', 'grade', 'vignette', 'sharpen', 'tiltShift'];
/** Efeitos que montam passes próprios (custo maior): mudam a partir da próxima partida. */
export const FX_STRUCTURAL: readonly FxId[] = ['ao', 'sunShafts', 'bloom'];
export type ImageFx = Record<FxId, boolean>;

export const FX_INFO: Record<FxId, { label: string; desc: string; cost: 'leve' | 'médio' | 'pesado' }> = {
  ao: { label: 'Oclusão de ambiente', desc: 'Sombra de contato nos cantos, frestas e onde prédios e tropas tocam o chão.', cost: 'pesado' },
  sunShafts: { label: 'Feixes de luz do sol', desc: 'Raios de sol na névoa e luz que clareia as áreas em sombra.', cost: 'pesado' },
  bloom: { label: 'Brilho (bloom)', desc: 'Fogo, clarões, luzes e reflexos do sol brilham e se espalham.', cost: 'médio' },
  grade: { label: 'Cor cinematográfica', desc: 'Contraste e cor de filme: sombras levemente frias, luz quente e cores mais vivas.', cost: 'leve' },
  vignette: { label: 'Vinheta', desc: 'Escurece de leve os cantos da tela e puxa o olhar para o centro.', cost: 'leve' },
  sharpen: { label: 'Nitidez', desc: 'Realça as arestas dos modelos e do terreno (bom com resolução reduzida).', cost: 'leve' },
  tiltShift: { label: 'Efeito miniatura', desc: 'Desfoca o alto e a base da tela, como uma maquete fotografada de perto.', cost: 'leve' },
};

/** O que cada preset liga por conta própria. */
export function presetFx(q: GraphicsPreset): ImageFx {
  const p = PROFILES[q];
  return { ao: p.ao, sunShafts: p.ultra, bloom: p.cinematic, grade: false, vignette: false, sharpen: false, tiltShift: false };
}

/** Preset + escolhas do jogador. */
export function resolveFx(q: GraphicsPreset, overrides: Partial<ImageFx> | undefined): ImageFx {
  const base = presetFx(q);
  for (const id of FX_IDS) if (typeof overrides?.[id] === 'boolean') base[id] = overrides[id];
  return base;
}
