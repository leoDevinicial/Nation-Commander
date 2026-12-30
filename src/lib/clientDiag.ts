import { create } from 'zustand';
import type { ClientDevice, ClientDiagKind } from '../../shared/protocol.ts';
import { gameClient } from '../net/client.ts';
import { useAppStore } from '../state/useAppStore.ts';
import { useSettingsStore } from '../state/useSettingsStore.ts';
import { GAME_VERSION } from '../../shared/version.ts';
import type { DiagContext, PlayDetail } from '../../shared/kap/telemetry.ts';
import { FrameMeter } from './frameMeter.ts';
import { goalStep } from './firstGoals.ts';
import { Journey, stepOf, Trail } from './kapTrail.ts';
import { forgetStop, noteStop } from './stopAsk.ts';
import { useHudStore } from '../state/useHudStore.ts';
import { useNationalStore } from '../state/useNationalStore.ts';
import { useSkirmishStore } from '../state/useSkirmishStore.ts';
import { useOpeningStore } from '../state/useOpeningStore.ts';
import { useTutorialStore } from '../state/useTutorialStore.ts';
import { perfProbe, watchLongFrames } from './perfProbe.ts';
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

/** Estado dos gráficos da partida: `failed`, a imagem não voltou (aviso e nova tentativa); `returning`, está voltando (cobertura). */
export const useGfxHealth = create<{ failed: boolean; returning: boolean }>(() => ({ failed: false, returning: false }));

let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
let gpuName: string | undefined;
let inMatch = false;
/** Relatórios à espera de conexão: guardados no aparelho, porque muita vez o jogador fecha a página logo depois do problema. */
const QUEUE_KEY = 'nc.diagqueue.v1';
interface Item {
  kind: ClientDiagKind;
  detail?: string;
  device: ClientDevice;
  inMatch: boolean;
  at: number;
}
const queue: Item[] = [];
let installed = false;

// ---- contexto do Kaiser Analysis Panel (24/12)
const pageAt = Date.now();
const session = Math.random().toString(36).slice(2, 10);
const trail = new Trail();
const COUNT_KEY = 'nc.kapcount.v1';
let journey: Journey | null = null;
/** A partida em andamento como estava no último batimento: se a página sumir sem avisar, é o que se sabe dela. */
const PLAY_KEY = 'nc.kapplay.v1';
/** Marca mais nova que isto pode ser de outra aba ainda aberta (s de batimento com folga). */
const PLAY_STALE_MS = 25_000;
interface PlayMark {
  at: number;
  rep: PlayDetail;
  trail: string[];
  mode?: string;
}
/** Média móvel do quadro (ms), para saber se estava lento na hora de sair. */
let frameMs = 0;

/** O que está aberto na partida agora, em poucas palavras fixas (nada do que a pessoa escreveu ou escolheu). */
function whereNow(): string {
  const tut = useTutorialStore.getState().view;
  const nat = useNationalStore.getState();
  const hud = useHudStore.getState();
  const place = nat.globeOpen
    ? 'globo'
    : nat.panelOpen
      ? 'painel da nação'
      : hud.mode.kind === 'place'
        ? `posicionando ${hud.mode.buildingType}`
        : hud.mode.kind !== 'normal'
          ? `ferramenta ${hud.mode.kind}`
          : hud.selectedBuilding
            ? `prédio ${hud.selectedBuilding.type}`
            : hud.selectedUnits.length
              ? 'tropas selecionadas'
              : hud.selectedCitizens
                ? 'cidadãos selecionados'
                : 'nada aberto';
  const fight = useSkirmishStore.getState().view;
  if (fight?.opening) return `${place}, abertura ${fight.opening.step}`;
  if (fight) return `${place}, batalha ${fight.phase} ${fight.wave}/${fight.waves}`;
  return tut ? `${place}, tutorial ${tut.index + 1}/${tut.total}` : place + goalStep();
}
/** Quando a tela da partida foi pedida (0: não foi). */
let gameAskedAt = 0;
let outcome: PlayDetail['end'] | null = null;
/** Pediu para se render ou para salvar e sair: o fim da partida que vem depois é a pessoa saindo. */
let leaving: 'left' | 'saved' | null = null;
let playMode: string | undefined;
/** Página fechando: a conexão já não entrega; vai pelo último aviso. */
let closing = false;
/** Endereço http do servidor remoto, para o último aviso ao fechar a página (`main.tsx` informa). */
let beaconBase: (() => string | null) | null = null;
export function setDiagBeacon(base: () => string | null): void {
  beaconBase = base;
}

const srvTag = (url: string | undefined): string | undefined => (!url ? undefined : url === 'local:' ? 'local' : /railway/i.test(url) ? 'railway' : /onrender/i.test(url) ? 'render' : 'outro');

function context(at: number): DiagContext {
  const app = useAppStore.getState();
  const room = app.room;
  const now = Date.now();
  const c: DiagContext = { v: GAME_VERSION, ses: session, up: Math.round((at - pageAt) / 1000), scr: app.screen, trail: trail.list(at) };
  if (now - at > 1500) c.ago = Math.round((now - at) / 1000);
  const srv = srvTag(gameClient.serverUrl);
  if (srv) c.srv = srv;
  if (srv === 'local') c.local = true;
  if (inMatch && room) {
    c.mode = playMode ?? room.mode;
    if (room.mapType) c.map = room.mapType;
    if (journey) c.min = Math.floor(journey.secs(at) / 60);
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    if (document.documentElement.lang) c.lang = document.documentElement.lang;
    if (/translated-(ltr|rtl)/.test(document.documentElement.className ?? '')) c.tr = true;
  }
  const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
  if (heap) c.heap = Math.round(heap / 1048576);
  const net = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
  if (net) c.net = net;
  return c;
}

/** O relatório como vai na mensagem (com o atraso, se ficou guardado). */
function wireOf({ at, ...item }: Item) {
  const ago = Math.round((Date.now() - at) / 1000);
  return { t: 'client_diag' as const, ...item, device: { ...item.device, ctx: { ...item.device.ctx, ...(ago > 1 ? { ago } : {}) } } };
}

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
export function reportDiag(kind: ClientDiagKind, detail?: string, ctx?: DiagContext, at = Date.now()): void {
  const item: Item = { kind, ...(detail ? { detail: detail.slice(0, 600) } : {}), device: { ...deviceInfo(), ctx: { ...context(at), ...ctx } }, inMatch, at };
  if (!closing && gameClient.status === 'connected' && gameClient.send(wireOf(item))) return;
  if (queue.length < MAX_QUEUE) queue.push(item);
  write(QUEUE_KEY, queue);
}

function flush(): void {
  if (!queue.length) return;
  while (queue.length && gameClient.status === 'connected') {
    if (!gameClient.send(wireOf(queue[0]!))) break;
    queue.shift();
  }
  write(QUEUE_KEY, queue.length ? queue : null);
}

/** Fechando a página: manda o que falta por um aviso que o navegador entrega mesmo depois de fechar. */
function lastWords(): void {
  closing = true;
  if (inMatch) {
    sendPerf(true);
    endJourney('closed');
  }
  const base = beaconBase?.();
  if (!queue.length || !base || typeof navigator.sendBeacon !== 'function') return;
  try {
    if (navigator.sendBeacon(`${base}/diag`, JSON.stringify({ items: queue.slice(0, 6).map(wireOf) }))) {
      queue.splice(0, 6);
      write(QUEUE_KEY, queue.length ? queue : null);
    }
  } catch {
    // fica guardado para a próxima visita
  }
}

function reportNow(end: PlayDetail['end']): PlayDetail | null {
  if (!journey) return null;
  const rep = journey.report(Date.now(), perfProbe.firstFrameAt ? performance.timeOrigin + perfProbe.firstFrameAt : 0, end, frameMs ? 1000 / frameMs : 0);
  // a qualidade da partida vai junto: a do aparelho é a de quando o aviso sai, que pode já ser outra
  return { ...rep, q: useSettingsStore.getState().quality };
}

function endJourney(end: PlayDetail['end']): void {
  if (!journey) return;
  write(PLAY_KEY, null);
  // partida aberta e fechada na hora não diz nada
  const rep = reportNow(outcome ?? (end === 'left' && leaving === 'saved' ? 'saved' : end))!;
  journey = null;
  if (rep.secs >= 5) {
    reportDiag('perf', JSON.stringify(rep));
    noteStop({ match: rep.match, secs: rep.secs, end: rep.end, ...(playMode ? { mode: playMode } : {}) });
  }
  else {
    // partida aberta e fechada na hora não vale como partida do jogador
    const n = read<{ visits: number; matches: number }>(COUNT_KEY);
    if (n) write(COUNT_KEY, { ...n, matches: Math.max(0, n.matches - 1) });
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
  const rep = reportNow('gone');
  if (rep) write(PLAY_KEY, { at: Date.now(), rep, trail: trail.list(Date.now()), ...(playMode ? { mode: playMode } : {}) } satisfies PlayMark);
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
    if (t - perfLast < 1000) frameMs = frameMs ? frameMs + (t - perfLast - frameMs) * 0.02 : t - perfLast;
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
  const why = perfProbe.report(performance.now());
  if (!rep) return;
  const net = gameClient.stats.summary();
  const s = useSettingsStore.getState();
  const body = { ...rep, final, quality: s.quality, shadows: s.shadows && PROFILES[s.quality].shadows, pingP50: net.rttP50, pingP95: net.rttP95, unsent: net.unsentOrders, ...why };
  // o relatório tem teto de 600 letras: os trechos de código saem primeiro
  while (JSON.stringify(body).length > 600 && body.top?.length) body.top = body.top.slice(0, -1);
  reportDiag('perf', JSON.stringify(body));
}

/** A partida começou ou terminou nesta página (a tela de jogo avisa). */
export function setInMatch(v: boolean): void {
  const was = inMatch;
  if (was && !v) {
    // o relatório final ainda conta como da partida
    sendPerf(true);
    endJourney('left');
    cancelAnimationFrame(perfRaf);
  }
  inMatch = v;
  if (!v) useGfxHealth.setState({ failed: false, returning: false });
  if (v && !was && typeof requestAnimationFrame === 'function') {
    meter.reset();
    verySlow = new VerySlowWatch();
    perfLast = 0;
    perfSent = Date.now();
    perfProbe.begin(performance.now());
    const n = read<{ visits: number; matches: number }>(COUNT_KEY) ?? { visits: 1, matches: 0 };
    // a abertura (29/12) não gasta a primeira visita: quem pula ainda encontra o menu de quem está chegando
    const opening = useOpeningStore.getState().on;
    if (!opening) write(COUNT_KEY, { ...n, matches: n.matches + 1 });
    outcome = null;
    leaving = null;
    frameMs = 0;
    playMode = opening ? 'abertura' : useAppStore.getState().room?.mode;
    forgetStop();
    // conta desde que a tela da partida foi pedida: baixar e montar a cena faz parte do carregamento
    const now = Date.now();
    journey = new Journey(gameAskedAt && now - gameAskedAt < 180_000 ? gameAskedAt : now, n.visits, n.matches + 1);
    gameAskedAt = 0;
    trail.add('entra na partida', Date.now());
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
  /** O sistema tirou a imagem. A contagem até desistir é do `ContextGuard`, que sabe se o jogo está à vista (30/12). */
  lost(detail?: string): void {
    reportDiag('context_lost', detail);
  },
  /** À vista e sem imagem até o fim do prazo. */
  failed(detail: string): void {
    reportDiag('context_failed', detail);
    enterSafeMode('gráficos perdidos na partida');
    useGfxHealth.setState({ failed: true, returning: false });
  },
  returning(on: boolean): void {
    if (useGfxHealth.getState().returning !== on) useGfxHealth.setState({ returning: on });
  },
  restored(detail?: string): void {
    useGfxHealth.setState({ failed: false });
    reportDiag('context_restored', detail);
  },
};

/**
 * Texto de um erro para o diagnóstico, com nome e o começo da pilha. O Chrome entrega vazia a mensagem do evento quando o
 * erro é um `DOMException` relançado pelo React: o relatório de 20/12 dizia só "Uncaught" (22/12).
 */
export function errorText(err: unknown): string {
  if (!(err instanceof Error) && !(typeof DOMException !== 'undefined' && err instanceof DOMException)) {
    // o que não é erro de verdade ("[object Object]") ganha o tipo e os campos (24/12)
    if (!err || typeof err !== 'object') return `${typeof err}: ${String(err).slice(0, 200)}`;
    return `${(err as object).constructor?.name ?? 'objeto'} {${Object.keys(err).slice(0, 8).join(', ')}} ${String((err as { message?: unknown }).message ?? '').slice(0, 200)}`.trim();
  }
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
  const waiting = read<Item[]>(QUEUE_KEY);
  if (Array.isArray(waiting)) queue.push(...waiting.slice(-MAX_QUEUE));
  const n = read<{ visits: number; matches: number }>(COUNT_KEY);
  write(COUNT_KEY, { visits: (n?.visits ?? 0) + 1, matches: n?.matches ?? 0 });
  watchLongFrames();
  gameClient.onDrop((d) => {
    trail.add('volta da queda', Date.now());
    reportDiag('perf', JSON.stringify(d));
  });
  gameClient.onSend((m) => {
    const step = stepOf(m);
    if (step) trail.add(step, Date.now());
    journey?.note(m, Date.now());
    if (m.t === 'surrender') leaving = 'left';
    else if (m.t === 'suspend') leaving = m.action === 'decline' ? null : 'saved';
  });
  gameClient.on((m) => {
    if (m.t !== 'match_end') return;
    if (leaving === 'left') {
      outcome = leaving;
      return;
    }
    const me = useAppStore.getState().match?.yourSlot;
    const mine = m.end.players.find((p) => p.slot === me)?.result;
    if (mine === 'win' || mine === 'loss' || mine === 'draw') outcome = mine;
  });
  useAppStore.subscribe((s, p) => {
    if (s.screen === p.screen) return;
    if (s.screen === 'game') gameAskedAt = Date.now();
    trail.add(`tela ${s.screen}`, Date.now());
  });
  const prev = read<SessionMark>(SESSION_KEY);
  write(SESSION_KEY, null);
  if (wasAbruptEnd(prev, Date.now())) {
    reportDiag('abrupt_end', `página anterior terminou no meio da partida (qualidade ${prev!.quality})`);
    enterSafeMode('a página anterior caiu no meio da partida');
  }
  const lost = read<PlayMark>(PLAY_KEY);
  // a partida de outra aba ainda aberta continua batendo: fica para ela
  if (lost?.rep && Date.now() - lost.at > PLAY_STALE_MS) {
    write(PLAY_KEY, null);
    const mode = typeof lost.mode === 'string' ? { mode: lost.mode } : {};
    reportDiag('perf', JSON.stringify(lost.rep), { trail: lost.trail, ...mode }, lost.at);
    noteStop({ match: lost.rep.match, secs: lost.rep.secs, end: 'gone', ...mode });
  }
  const touched = () => {
    if (!journey) return;
    const j = journey;
    // depois do clique: conta o que ele abriu
    setTimeout(() => j === journey && j.input(Date.now(), whereNow()), 0);
  };
  window.addEventListener('pointerdown', touched, { capture: true, passive: true });
  window.addEventListener('keydown', touched, { capture: true, passive: true });
  gameClient.onStatus((st) => st === 'connected' && flush());
  setInterval(mark, BEAT_MS);
  document.addEventListener('visibilitychange', () => {
    perfProbe.pause();
    if (!document.hidden) journey?.back(Date.now());
    trail.add(document.hidden ? 'esconde a aba' : 'volta para a aba', Date.now());
    mark();
  });
  window.addEventListener('pageshow', () => (closing = false));
  // saída limpa (fechar a aba, recarregar, trocar de página): não é queda
  window.addEventListener('pagehide', () => {
    lastWords();
    write(SESSION_KEY, null);
  });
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
