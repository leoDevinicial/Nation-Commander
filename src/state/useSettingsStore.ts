import { create } from 'zustand';
import { FX_IDS, GRAPHICS_PRESETS, currentDeviceHints, detectPreset, isTouchDevice, type GraphicsPreset, type ImageFx } from '../lib/graphics.ts';
import { DEFAULT_VOLUMES, type Volumes } from '../game/audio/AudioService.ts';

export interface Settings {
  quality: GraphicsPreset;
  shadows: boolean;
  /**
   * Qualidade adaptativa (KGPS): durante a partida, reduz efeitos e resolução quando o quadro
   * fica lento e devolve a qualidade quando sobra folga. Desligada, ele só mede e sugere.
   */
  adaptiveQuality: boolean;
  /**
   * Meta de quadros do KGPS: automática (30 no celular, 60 no PC) ou escolhida pelo jogador.
   * Vale na hora, inclusive no meio da partida.
   */
  fpsTarget: FpsTarget;
  panSpeed: number;
  edgeScroll: boolean;
  showFps: boolean;
  /** Animações de câmera e de fundo reduzidas (além do prefers-reduced-motion do sistema). */
  reducedMotion: boolean;
  /** Entrar em tela cheia ao iniciar uma partida (padrão: ligado em aparelhos de toque). */
  autoFullscreen: boolean;
  /** Em tela cheia, travar a tela na horizontal (onde o aparelho permite). */
  lockLandscape: boolean;
  /** Volume (0..1) de cada canal de áudio e o geral. */
  volumes: Volumes;
  muted: boolean;
  /** Silencia só a trilha sonora (efeitos, alertas e combate seguem tocando). */
  musicMuted: boolean;
  /**
   * Partida contra a IA no próprio aparelho (22/11, `server/local/`): sem lag nem quedas. Desligada, ela roda no
   * servidor, como antes.
   */
  localAi: boolean;
  /** Mostrar as patentes no menu, nas salas e no fim da partida (27/12); escondidas, a experiência segue contando. */
  showRank: boolean;
  /** Jornalzinho da partida (27/12): notícias novas ao lado do minimapa; desligado, elas ficam só no arquivo. */
  matchNews: boolean;
  /** Vibração curta que confirma o toque (28/12, `lib/haptics.ts`); só em aparelhos de toque que vibram. */
  haptics: boolean;
  /** Com tropas selecionadas, o toque curto no chão ou num inimigo já é a ordem (28/12); desligado, só o toque longo. */
  tapOrders: boolean;
  /** Efeitos de imagem trocados pelo jogador (06/12); o que não está aqui segue o preset (`resolveFx`). */
  imageFx: Partial<ImageFx>;
}

export type FpsTarget = 'auto' | 30 | 60;

const KEY = 'nc.settings.v1';

function defaults(): Settings {
  let quality: GraphicsPreset = 'balanced';
  let touch = false;
  try {
    quality = detectPreset(currentDeviceHints());
    touch = isTouchDevice();
  } catch {
    // ambiente sem navigator/screen (testes): mantém equilibrado
  }
  return { quality, shadows: true, adaptiveQuality: true, fpsTarget: 'auto', panSpeed: 1, edgeScroll: false, showFps: false, reducedMotion: false, autoFullscreen: touch, lockLandscape: false, volumes: { ...DEFAULT_VOLUMES }, muted: false, musicMuted: false, localAi: true, showRank: true, matchNews: true, haptics: true, tapOrders: true, imageFx: {} };
}

/** Lê configurações salvas; aceita o formato antigo ('low' | 'high'). */
export function parseSettings(raw: string | null, base: Settings): Settings {
  if (!raw) return base;
  try {
    const p = JSON.parse(raw) as Partial<Record<keyof Settings, unknown>>;
    return {
      quality: GRAPHICS_PRESETS.includes(p.quality as GraphicsPreset) ? (p.quality as GraphicsPreset) : base.quality,
      shadows: typeof p.shadows === 'boolean' ? p.shadows : base.shadows,
      adaptiveQuality: typeof p.adaptiveQuality === 'boolean' ? p.adaptiveQuality : base.adaptiveQuality,
      fpsTarget: p.fpsTarget === 30 || p.fpsTarget === 60 ? p.fpsTarget : 'auto',
      panSpeed: typeof p.panSpeed === 'number' && p.panSpeed >= 0.25 && p.panSpeed <= 3 ? p.panSpeed : base.panSpeed,
      edgeScroll: Boolean(p.edgeScroll),
      showFps: Boolean(p.showFps),
      reducedMotion: Boolean(p.reducedMotion),
      autoFullscreen: typeof p.autoFullscreen === 'boolean' ? p.autoFullscreen : base.autoFullscreen,
      lockLandscape: typeof p.lockLandscape === 'boolean' ? p.lockLandscape : base.lockLandscape,
      volumes: parseVolumes(p.volumes, base.volumes),
      muted: Boolean(p.muted),
      musicMuted: Boolean(p.musicMuted),
      localAi: typeof p.localAi === 'boolean' ? p.localAi : base.localAi,
      showRank: typeof p.showRank === 'boolean' ? p.showRank : base.showRank,
      matchNews: typeof p.matchNews === 'boolean' ? p.matchNews : base.matchNews,
      haptics: typeof p.haptics === 'boolean' ? p.haptics : base.haptics,
      tapOrders: typeof p.tapOrders === 'boolean' ? p.tapOrders : base.tapOrders,
      imageFx: parseImageFx(p.imageFx),
    };
  } catch {
    return base;
  }
}

function parseImageFx(raw: unknown): Partial<ImageFx> {
  const out: Partial<ImageFx> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const id of FX_IDS) {
    const v = (raw as Record<string, unknown>)[id];
    if (typeof v === 'boolean') out[id] = v;
  }
  return out;
}

function parseVolumes(raw: unknown, base: Volumes): Volumes {
  const out = { ...base };
  if (typeof raw !== 'object' || raw === null) return out;
  for (const k of Object.keys(base) as (keyof Volumes)[]) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === 'number' && v >= 0 && v <= 1) out[k] = v;
  }
  return out;
}

function load(): Settings {
  const base = defaults();
  try {
    return parseSettings(localStorage.getItem(KEY), base);
  } catch {
    return base;
  }
}

interface SettingsState extends Settings {
  update: (patch: Partial<Settings>) => void;
  reset: () => void;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...load(),
  update: (patch) => {
    set(patch);
    const { quality, shadows, adaptiveQuality, fpsTarget, panSpeed, edgeScroll, showFps, reducedMotion, autoFullscreen, lockLandscape, volumes, muted, musicMuted, localAi, showRank, matchNews, haptics, tapOrders, imageFx } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ quality, shadows, adaptiveQuality, fpsTarget, panSpeed, edgeScroll, showFps, reducedMotion, autoFullscreen, lockLandscape, volumes, muted, musicMuted, localAi, showRank, matchNews, haptics, tapOrders, imageFx }));
    } catch {
      // armazenamento indisponível: mantém apenas em memória
    }
  },
  reset: () => get().update(defaults()),
}));
