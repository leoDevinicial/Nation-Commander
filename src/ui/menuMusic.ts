import { audioLatency, musicPathGain } from '../game/audio/AudioService.ts';
import { useAppStore } from '../state/useAppStore.ts';
import { useSettingsStore } from '../state/useSettingsStore.ts';

/**
 * Música do menu (`docs/TRILHA_SONORA.md`, "Música do menu"): um laço de 2:36 tocado em todas as telas fora da partida, com o volume e o
 * mudo da música das configurações. Tem contexto próprio, e não o `AudioService`: aquele baixa todas as gravações do combate ao abrir.
 *
 * O laço vem em `MENU_CHUNKS` pedaços FLAC, cortes secos do mesmo arquivo: cada um é agendado na amostra em que o anterior termina, então
 * não há emenda, só dois ficam na memória e o menu começa a tocar com ~1 MB baixado.
 */
export const MENU_CHUNKS = 12;
/** Taxa dos arquivos. O contexto usa a mesma: convertido pedaço a pedaço, cada corte viraria um estalo. */
export const MENU_RATE = 48000;
/** A abertura termina num acorde de ré maior; a música, em ré menor, só entra quando ele já se apagou (s). */
const AFTER_INTRO = 3.6;
const AHEAD = 16;
const FADE = { in: 1.6, out: 1.1, edge: 0.03 };

/** Quando tocar o próximo pedaço: colado no anterior ou, se a rede atrasou, assim que der (`late`: entra com fade). */
export function placeChunk(next: number, now: number): { at: number; late: boolean } {
  return next >= now + 0.02 ? { at: next, late: false } : { at: now + 0.08, late: true };
}

interface Player {
  ctx: AudioContext;
  out: GainNode;
  /** Próximo pedaço e o instante dele (`null` = ainda não começou). */
  index: number;
  next: number | null;
  last: GainNode | null;
  loading: boolean;
  fails: number;
  timer: number;
}

let player: Player | null = null;
let introOut = 0;
let quietTimer = 0;

const level = (): number => {
  const { volumes, muted, musicMuted } = useSettingsStore.getState();
  return muted || musicMuted ? 0 : musicPathGain(volumes.master, volumes.music) * volumes.music;
};
const wanted = (): boolean => {
  const { screen, intro } = useAppStore.getState();
  return screen !== 'game' && intro !== 'play';
};

async function pump(p: Player): Promise<void> {
  const { ctx } = p;
  if (p.loading || p.fails > 4 || ctx.state !== 'running') return;
  if (p.next !== null && p.next - ctx.currentTime > AHEAD) return;
  p.loading = true;
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}music/menu/menu-${String(p.index + 1).padStart(2, '0')}.flac`);
    if (!res.ok) throw new Error(String(res.status));
    const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
    if (player !== p) return;
    const first = p.next === null;
    const wait = Math.max(0.1, (introOut + AFTER_INTRO * 1000 - performance.now()) / 1000);
    const { at, late } = placeChunk(p.next ?? ctx.currentTime + wait, ctx.currentTime);
    const end = at + buffer.length / MENU_RATE;
    const edge = ctx.createGain();
    // o pedaço termina em fade até o seguinte chegar: se a rede falhar, a música some em vez de estalar
    if (first || late) {
      edge.gain.setValueAtTime(0, at);
      edge.gain.linearRampToValueAtTime(1, at + (first ? FADE.in : FADE.edge));
    }
    edge.gain.setValueAtTime(1, end - FADE.edge);
    edge.gain.linearRampToValueAtTime(0, end);
    if (!late && p.last) p.last.gain.cancelScheduledValues(at - FADE.edge - 0.001);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(edge).connect(p.out);
    src.onended = () => edge.disconnect();
    src.start(at);
    p.last = edge;
    p.next = end;
    p.index = (p.index + 1) % MENU_CHUNKS;
    p.fails = 0;
  } catch {
    p.fails++;
  } finally {
    p.loading = false;
  }
}

function open(): Player | null {
  if (typeof AudioContext === 'undefined') return null;
  try {
    const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const ctx = new AudioContext({ latencyHint: audioLatency(phone), sampleRate: MENU_RATE });
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(ctx.destination);
    const p: Player = { ctx, out, index: 0, next: null, last: null, loading: false, fails: 0, timer: 0 };
    p.timer = window.setInterval(() => void pump(p), 1000);
    ctx.addEventListener('statechange', () => void pump(p));
    return p;
  } catch {
    return null;
  }
}

/** Põe o som de acordo com a tela, as configurações e a aba: sai de cena na partida, cala no mudo e com a aba escondida. */
function sync(): void {
  if (!wanted()) {
    const p = player;
    if (!p) return;
    player = null;
    window.clearTimeout(quietTimer);
    window.clearInterval(p.timer);
    p.out.gain.setTargetAtTime(0, p.ctx.currentTime, FADE.out / 4);
    window.setTimeout(() => void p.ctx.close().catch(() => undefined), FADE.out * 1000 + 200);
    return;
  }
  const gain = document.hidden ? 0 : level();
  if (gain > 0) player ??= open();
  const p = player;
  if (!p) return;
  window.clearTimeout(quietTimer);
  p.out.gain.setTargetAtTime(gain, p.ctx.currentTime, 0.12);
  if (gain > 0) {
    // sem gesto o navegador pode recusar: `wake` tenta de novo no primeiro toque
    if (p.ctx.state !== 'running') void p.ctx.resume().catch(() => undefined);
    else void pump(p);
  } else quietTimer = window.setTimeout(() => void p.ctx.suspend().catch(() => undefined), 700);
}

/** Liga a música do menu ao estado do jogo; devolve a função de desligar. */
export function watchMenuMusic(): () => void {
  const wake = () => {
    if (player && player.ctx.state !== 'running' && !document.hidden && level() > 0) void player.ctx.resume().catch(() => undefined);
  };
  const gestures = ['pointerup', 'click', 'keydown'] as const;
  for (const g of gestures) window.addEventListener(g, wake);
  document.addEventListener('visibilitychange', sync);
  const offApp = useAppStore.subscribe((s, was) => {
    if (s.intro === was.intro && s.screen === was.screen) return;
    if (was.intro === 'play' && s.intro === 'out') introOut = performance.now();
    sync();
  });
  const offSettings = useSettingsStore.subscribe((s, was) => {
    if (s.volumes !== was.volumes || s.muted !== was.muted || s.musicMuted !== was.musicMuted) sync();
  });
  sync();
  return () => {
    for (const g of gestures) window.removeEventListener(g, wake);
    document.removeEventListener('visibilitychange', sync);
    offApp();
    offSettings();
    window.clearTimeout(quietTimer);
    if (player) {
      window.clearInterval(player.timer);
      void player.ctx.close().catch(() => undefined);
      player = null;
    }
  };
}
