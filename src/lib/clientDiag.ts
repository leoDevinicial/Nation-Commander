import { create } from 'zustand';
import type { ClientDevice, ClientDiagKind } from '../../shared/protocol.ts';
import { gameClient } from '../net/client.ts';
import { useAppStore } from '../state/useAppStore.ts';
import { useSettingsStore } from '../state/useSettingsStore.ts';
import { FrameMeter } from './frameMeter.ts';
import { PROFILES, type GraphicsPreset } from './graphics.ts';
import { VerySlowWatch } from './slowGpu.ts';

/**
 * Diagnóstico do navegador e modo leve automático (21/11).
 *
 * Num relato de 20/11, um jogador teve 8 quedas "conexão perdida" numa partida e a tela ficou branca com a interface
 * viva: a parte gráfica estourava no aparelho dele e derrubava a página. O servidor só via a conexão sumir. Agora:
 * - o navegador conta ao servidor quando perde os gráficos, quando a página anterior morreu no meio de uma partida e
 *   os primeiros erros da página, com a placa de vídeo e a memória do aparelho (`client_diag`);
 * - nesses casos o jogo passa sozinho para a qualidade mínima (modo leve), avisa e deixa voltar nas Configurações.
 */

const SESSION_KEY = 'nc.session.v1';
const SAFE_KEY = 'nc.safemode.v1';
/** Batimento da sessão em partida: uma marca a cada tanto, para saber se a página morreu no meio. */
const BEAT_MS = 10_000;
/** Depois disso, a marca velha é de outra visita, não de uma página que acabou de morrer. */
const ABRUPT_WINDOW_MS = 15 * 60_000;
/** Gráficos perdidos sem volta depois deste tempo: modo leve e convite para recarregar. */
export const CONTEXT_RESTORE_WAIT_MS = 6000;
const MAX_ERRORS = 5;
const MAX_QUEUE = 10;

interface SessionMark {
  at: number;
  inMatch: boolean;
  visible: boolean;
  quality: string;
}

interface SafeMode {
  from: GraphicsPreset;
  shadows: boolean;
  reason: string;
  at: number;
  /** Ligado porque a partida rodava a poucos quadros por segundo (22/12), não por falha dos gráficos. */
  slow?: boolean;
}

/** Estado dos gráficos da partida, para a tela de jogo mostrar o aviso de recarregar. */
export const useGfxHealth = create<{ failed: boolean }>(() => ({ failed: false }));

let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
let gpuName: string | undefined;
let inMatch = false;
const queue: { kind: ClientDiagKind; detail?: string; device: ClientDevice; inMatch: boolean }[] = [];
let installed = false;

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* sem armazenamento: o diagnóstico só não lembra */
  }
}

/** Nome da placa de vídeo (do contexto da partida, se houver; senão de um contexto descartável, uma vez). */
function gpu(): string | undefined {
  if (gpuName !== undefined) return gpuName || undefined;
  gpuName = '';
  try {
    let ctx = gl;
    let temp: HTMLCanvasElement | null = null;
    if (!ctx) {
      temp = document.createElement('canvas');
      // pede a dedicada como o jogo pede: um contexto low-power aberto antes pode prender o navegador na integrada
      const attrs: WebGLContextAttributes = { powerPreference: 'high-performance' };
      ctx = (temp.getContext('webgl2', attrs) ?? temp.getContext('webgl', attrs)) as WebGLRenderingContext | null;
    }
    if (ctx) {
      const ext = ctx.getExtension('WEBGL_debug_renderer_info');
      const name: unknown = ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER);
      gpuName = typeof name === 'string' ? name.slice(0, 160) : '';
      if (temp) ctx.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    /* navegador sem WebGL ou que bloqueia a consulta */
  }
  return gpuName || undefined;
}

/** O que o diagnóstico conta do aparelho: placa de vídeo, memória, núcleos, tela, toque, qualidade e navegador. */
export function deviceInfo(): ClientDevice {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const d: ClientDevice = {
    screen: `${screen.width}x${screen.height}@${Math.round((window.devicePixelRatio || 1) * 100) / 100}`,
    touch: 'ontouchstart' in window || navigator.maxTouchPoints > 0,
    quality: useSettingsStore.getState().quality,
    userAgent: navigator.userAgent.slice(0, 300),
  };
  const g = gpu();
  if (g) d.gpu = g;
  if (typeof nav.deviceMemory === 'number') d.memoryGb = nav.deviceMemory;
  if (navigator.hardwareConcurrency) d.cores = navigator.hardwareConcurrency;
  return d;
}

/** Manda um diagnóstico ao servidor (ou guarda até a conexão voltar, que é justamente quando ele mais importa). */
export function reportDiag(kind: ClientDiagKind, detail?: string): void {
  const item = { kind, ...(detail ? { detail: detail.slice(0, 600) } : {}), device: deviceInfo(), inMatch };
  if (gameClient.status === 'connected' && gameClient.send({ t: 'client_diag', ...item })) return;
  if (queue.length < MAX_QUEUE) queue.push(item);
}

function flush(): void {
  while (queue.length && gameClient.status === 'connected') {
    if (!gameClient.send({ t: 'client_diag', ...queue[0]! })) return;
    queue.shift();
  }
}

/**
 * Passa para a qualidade mínima, guardando a anterior para o jogador voltar nas Configurações. Vale a partir da
 * próxima cena (a de agora já está montada). Não faz nada se a qualidade já é a mínima.
 */
export function enterSafeMode(reason: string, slow = false): boolean {
  const s = useSettingsStore.getState();
  if (s.quality === 'low' && !s.shadows) return false;
  if (!read<SafeMode>(SAFE_KEY)) write(SAFE_KEY, { from: s.quality, shadows: s.shadows, reason, at: Date.now(), ...(slow ? { slow: true } : {}) } satisfies SafeMode);
  s.update({ quality: 'low', shadows: false });
  reportDiag('safe_mode', `${reason} (antes: ${s.quality}${s.shadows ? ', sombras' : ''})`);
  useAppStore
    .getState()
    .pushToast(
      'info',
      slow
        ? 'O jogo está muito lento neste aparelho e passou para o modo leve. Recarregue a página para aplicar agora (a partida continua). Dá para voltar nas Configurações.'
        : 'Os gráficos falharam neste aparelho: o jogo passou para o modo leve. Dá para voltar nas Configurações.',
    );
  return true;
}

/** Modo leve ligado automaticamente (null: não está). */
export function safeModeInfo(): SafeMode | null {
  return read<SafeMode>(SAFE_KEY);
}

/** O jogador escolheu a qualidade por conta própria: o modo leve automático deixa de valer. */
export function forgetSafeMode(): void {
  write(SAFE_KEY, null);
}

/** Volta para a qualidade de antes do modo leve. */
export function exitSafeMode(): void {
  const prev = read<SafeMode>(SAFE_KEY);
  write(SAFE_KEY, null);
  if (prev) useSettingsStore.getState().update({ quality: prev.from, shadows: prev.shadows });
}

function mark(): void {
  if (!inMatch) return write(SESSION_KEY, null);
  write(SESSION_KEY, { at: Date.now(), inMatch, visible: document.visibilityState === 'visible', quality: useSettingsStore.getState().quality } satisfies SessionMark);
}

/**
 * A página anterior morreu no meio de uma partida, com a aba visível (sem fechar nem trocar de página)? É o caso da
 * aba que o navegador derruba por falta de memória ou de placa de vídeo. Aba em segundo plano que o sistema fecha
 * não conta (no celular isso é normal).
 */
export function wasAbruptEnd(m: SessionMark | null, now: number): boolean {
  return !!m && m.inMatch && m.visible && now - m.at < ABRUPT_WINDOW_MS;
}

/** Quadros da partida (16/12): FPS medido no aparelho, mandado ao fim e a cada `PERF_EVERY_MS` (`perf`). */
const PERF_EVERY_MS = 10 * 60_000;
const meter = new FrameMeter();
let verySlow = new VerySlowWatch();
let perfRaf = 0;
let perfLast = 0;
let perfSent = 0;

function perfFrame(t: number): void {
  if (perfLast) {
    meter.add(t - perfLast);
    // a poucos quadros por segundo a página não dá conta nem da rede (22/12): modo leve a partir da próxima cena. No
    // preset mínimo não há para onde ir: aí quem alivia é o ajuste durante a partida (KGPS)
    if (verySlow.add(t - perfLast) && useSettingsStore.getState().quality !== 'low') enterSafeMode('poucos quadros por segundo na partida', true);
  }
  perfLast = t;
  perfRaf = requestAnimationFrame(perfFrame);
  if (Date.now() - perfSent > PERF_EVERY_MS) sendPerf(false);
}

/** Relatório de FPS da partida (com o ping e a qualidade); `final` ao sair dela. */
function sendPerf(final: boolean): void {
  perfSent = Date.now();
  const rep = meter.report();
  meter.reset();
  if (!rep) return;
  const net = gameClient.stats.summary();
  const s = useSettingsStore.getState();
  reportDiag('perf', JSON.stringify({ ...rep, final, quality: s.quality, shadows: s.shadows && PROFILES[s.quality].shadows, pingP50: net.rttP50, pingP95: net.rttP95, unsent: net.unsentOrders }));
}

/** A partida começou ou terminou nesta página (a tela de jogo avisa). */
export function setInMatch(v: boolean): void {
  const was = inMatch;
  if (was && !v) {
    // o relatório final ainda conta como da partida
    sendPerf(true);
    cancelAnimationFrame(perfRaf);
  }
  inMatch = v;
  if (!v) useGfxHealth.setState({ failed: false });
  if (v && !was && typeof requestAnimationFrame === 'function') {
    meter.reset();
    verySlow = new VerySlowWatch();
    perfLast = 0;
    perfSent = Date.now();
    perfRaf = requestAnimationFrame(perfFrame);
  }
  mark();
}

/** Gráficos da partida: o runtime avisa quando perde e quando recupera o contexto. */
export const gfxEvents = {
  attach(ctx: WebGLRenderingContext | WebGL2RenderingContext): void {
    gl = ctx;
    // lê já: depois que o contexto se perde, o navegador não informa mais a placa
    gpuName = undefined;
    gpu();
  },
  /** A cena foi fechada (15/12): solta o contexto, que prenderia o canvas e a cena antiga na memória. */
  detach(ctx: WebGLRenderingContext | WebGL2RenderingContext): void {
    if (gl === ctx) gl = null;
  },
  timer: 0 as ReturnType<typeof setTimeout> | 0,
  lost(): void {
    reportDiag('context_lost');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = 0;
      reportDiag('context_failed', `sem restaurar em ${CONTEXT_RESTORE_WAIT_MS / 1000} s`);
      enterSafeMode('gráficos perdidos na partida');
      useGfxHealth.setState({ failed: true });
    }, CONTEXT_RESTORE_WAIT_MS);
  },
  restored(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = 0;
    useGfxHealth.setState({ failed: false });
    reportDiag('context_restored');
  },
};

/**
 * Texto de um erro para o diagnóstico, com nome e o começo da pilha. O Chrome entrega vazia a mensagem do evento quando o
 * erro é um `DOMException` relançado pelo React: o relatório de 20/12 dizia só "Uncaught" (22/12).
 */
export function errorText(err: unknown): string {
  if (!(err instanceof Error) && !(typeof DOMException !== 'undefined' && err instanceof DOMException)) return String(err);
  const head = `${err.name}: ${err.message}`;
  const at = (err.stack ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('at ') || l.includes('@'))
    .slice(0, 5)
    .map((l) => l.replace(/https?:\/\/[^/]+\/(assets\/)?/g, ''))
    .join(' | ');
  return at ? `${head} | ${at}` : head;
}

let domRepaired = false;
/** A proteção do DOM evitou um erro (uma vez por página basta para saber que o tradutor ou uma extensão está ativo). */
export function noteDomRepair(what: string): void {
  if (domRepaired) return;
  domRepaired = true;
  // fora da operação do React que está no meio
  setTimeout(() => reportDiag('error', `página alterada por fora (tradutor ou extensão): ${what} reparado`), 0);
}

/** Liga o diagnóstico (uma vez, na abertura da página). */
export function installClientDiag(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const prev = read<SessionMark>(SESSION_KEY);
  write(SESSION_KEY, null);
  if (wasAbruptEnd(prev, Date.now())) {
    reportDiag('abrupt_end', `página anterior terminou no meio da partida (qualidade ${prev!.quality})`);
    enterSafeMode('a página anterior caiu no meio da partida');
  }
  gameClient.onStatus((st) => st === 'connected' && flush());
  setInterval(mark, BEAT_MS);
  document.addEventListener('visibilitychange', mark);
  // saída limpa (fechar a aba, recarregar, trocar de página): não é queda
  window.addEventListener('pagehide', () => write(SESSION_KEY, null));
  const seen = new Set<string>();
  const onError = (text: string) => {
    if (seen.size >= MAX_ERRORS || seen.has(text)) return;
    seen.add(text);
    reportDiag('error', text);
  };
  // só erros de script (falha ao carregar imagem ou som também dispara 'error', sem mensagem)
  window.addEventListener('error', (e) => e.message && onError(`${e.error ? errorText(e.error) : e.message} @ ${String(e.filename).split('/').pop()}:${e.lineno}:${e.colno}`));
  window.addEventListener('unhandledrejection', (e) => onError(`promessa: ${errorText(e.reason)}`));
}
