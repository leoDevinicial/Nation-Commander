import type { HitchCause, PerfDetail } from '../../shared/kap/telemetry.ts';

/**
 * Sonda dos engasgos (KAP, 24/12): diz por que um quadro demorou. O medidor de quadros (`frameMeter.ts`) só conta quantos
 * passaram de 50 ms; aqui cada um deles recebe uma causa, pelo que a página fez entre um quadro e o outro:
 *
 * - `open`: nos primeiros 20 s da partida (mapa montando, sons e modelos chegando);
 * - `shader`: o quadro compilou programas novos da placa de vídeo;
 * - `scene`: a cena 3D (CPU) tomou a maior parte;
 * - `state`: aplicar o estado que veio do servidor tomou a maior parte;
 * - `ui`: o navegador refazendo a tela (interface);
 * - `script`: outro código da página (interface, extensões, coleta de memória);
 * - `gpu`: nada disso explica: a página esperou a placa de vídeo ou o sistema.
 *
 * Só mede. O custo é de algumas somas por quadro.
 */
export const HITCH_MS = 50;
const FREEZE_MS = 1000;
const OPENING_MS = 20_000;
/** Fatia do tempo que uma parte precisa ter para ser a causa. */
const SHARE = 0.4;
/** O navegador entrega os quadros longos com atraso: o engasgo espera por eles antes de receber a causa. */
const SETTLE_MS = 1500;
const SAMPLES = 1024;
const MAX_KEYS = 40;

export interface LongFrame {
  start: number;
  duration: number;
  /** Tempo refazendo a tela no fim do quadro (ms). */
  ui: number;
  scripts: { name: string; ms: number }[];
}

interface Pending {
  from: number;
  to: number;
  scene: number;
  state: number;
  shader: boolean;
  open: boolean;
}

const median = (a: number[], p = 0.5): number | null => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]! * 10) / 10;
};

export class PerfProbe {
  private start = 0;
  private lastCpu = 0;
  private stateMs = 0;
  private programs = 0;
  private grew = false;
  private skip = true;
  private pending: Pending[] = [];
  private longs: LongFrame[] = [];
  private why: Partial<Record<HitchCause, number>> = {};
  private frz = 0;
  private cpu: number[] = [];
  private gpu: number[] = [];
  private calls: number[] = [];
  private i = 0;
  private maxUnits = 0;
  private cap30 = false;
  private top = new Map<string, number>();
  /** Quando saiu a primeira imagem da partida (ms do relógio da página; 0 = ainda não). */
  firstFrameAt = 0;

  /** Partida nova. */
  begin(now: number): void {
    this.start = now;
    this.firstFrameAt = 0;
    this.programs = 0;
    this.clear();
  }

  /** Descarta o que veio antes (aba escondida, cena trocada): o próximo intervalo não descreve um quadro. */
  pause(): void {
    this.skip = true;
  }

  /** Tempo gasto aplicando um estado do servidor. */
  state(ms: number): void {
    this.stateMs += ms;
  }

  gpuSample(ms: number): void {
    if (ms > 0 && ms < 1000) this.push(this.gpu, ms);
  }

  longFrame(f: LongFrame): void {
    this.longs.push(f);
    if (this.longs.length > 60) this.longs.shift();
  }

  /** Fim de um quadro desenhado: `interval` desde o anterior e `cpu` gasto neste. */
  frame(now: number, interval: number, cpu: number, calls: number, programs: number, units: number, cap30 = false): void {
    if (!this.firstFrameAt) this.firstFrameAt = now;
    if (!this.skip && interval > HITCH_MS) {
      this.pending.push({
        from: now - interval,
        to: now,
        scene: this.lastCpu,
        state: this.stateMs,
        shader: this.grew,
        open: now - this.start < OPENING_MS,
      });
      if (interval > FREEZE_MS) this.frz++;
    }
    this.skip = false;
    this.i++;
    // um a cada 8 quadros basta para a mediana e o p95
    if (this.i % 8 === 0) {
      this.push(this.cpu, cpu);
      this.push(this.calls, calls);
    }
    this.lastCpu = cpu;
    this.stateMs = 0;
    this.grew = programs > this.programs;
    this.programs = programs;
    this.maxUnits = Math.max(this.maxUnits, units);
    this.cap30 ||= cap30;
    this.settle(now - SETTLE_MS);
  }

  private push(a: number[], v: number): void {
    if (a.length < SAMPLES) a.push(v);
    else a[Math.floor(this.i / 8) % SAMPLES] = v;
  }

  private settle(until: number): void {
    while (this.pending.length && this.pending[0]!.to <= until) {
      const h = this.pending.shift()!;
      const c = this.explain(h);
      this.why[c] = (this.why[c] ?? 0) + 1;
    }
    while (this.longs.length && this.longs[0]!.start + this.longs[0]!.duration < until - 5000) this.longs.shift();
  }

  private explain(h: Pending): HitchCause {
    const span = h.to - h.from;
    let ui = 0;
    let js = 0;
    for (const f of this.longs) {
      if (f.start + f.duration <= h.from || f.start >= h.to) continue;
      ui += f.ui;
      for (const s of f.scripts) {
        js += s.ms;
        if (this.top.size < MAX_KEYS || this.top.has(s.name)) this.top.set(s.name, (this.top.get(s.name) ?? 0) + s.ms);
      }
    }
    if (h.open) return 'open';
    const parts: [HitchCause, number][] = [
      [h.shader ? 'shader' : 'scene', h.scene],
      ['state', h.state],
      ['ui', ui],
      ['script', Math.max(0, js - h.scene - h.state)],
    ];
    const [cause, ms] = parts.reduce((a, b) => (b[1] > a[1] ? b : a));
    return ms >= span * SHARE ? cause : 'gpu';
  }

  /** Campos do relatório de FPS e recomeço da contagem. */
  report(now: number): Partial<PerfDetail> {
    this.settle(now);
    const out: Partial<PerfDetail> = {};
    if (this.cpu.length) {
      out.why = { ...this.why };
      out.cpu50 = median(this.cpu)!;
      out.cpu95 = median(this.cpu, 0.95)!;
      out.gpu50 = median(this.gpu);
      out.calls = Math.round(median(this.calls)!);
      out.units = this.maxUnits;
      out.frz = this.frz;
      if (this.cap30) out.cap30 = true;
      const top = [...this.top]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([k, ms]) => `${k} ${Math.round(ms)}ms`);
      if (top.length) out.top = top;
    }
    this.clear();
    return out;
  }

  private clear(): void {
    this.pending = [];
    this.why = {};
    this.frz = 0;
    this.cpu = [];
    this.gpu = [];
    this.calls = [];
    this.maxUnits = 0;
    this.cap30 = false;
    this.top.clear();
    this.skip = true;
    this.stateMs = 0;
  }
}

export const perfProbe = new PerfProbe();

interface LoafScript {
  duration: number;
  invoker?: string;
  sourceURL?: string;
  sourceFunctionName?: string;
  sourceCharPosition?: number;
}

/** "GameScreen.js:frame", sem o endereço do site nem o código que muda a cada publicação. */
export function scriptName(s: LoafScript): string {
  const file = (s.sourceURL ?? '')
    .split('?')[0]!
    .split('/')
    .pop()!
    .replace(/-[\w-]{8}\.js$/, '.js');
  const own = !s.sourceURL || (typeof location !== 'undefined' && s.sourceURL.startsWith(location.origin));
  // código de fora do site é extensão ou tradutor: basta saber que é de fora
  if (!own) return 'fora do site';
  const at = s.sourceFunctionName || (s.sourceCharPosition ? `@${s.sourceCharPosition}` : '');
  return `${file || 'página'}:${at || s.invoker?.slice(0, 24) || '?'}`.slice(0, 44);
}

/** Liga a escuta dos quadros longos do navegador (Chrome e parentes; nos outros, a causa sai só pelo que o jogo mede). */
export function watchLongFrames(probe: PerfProbe = perfProbe): void {
  try {
    if (typeof PerformanceObserver === 'undefined' || !PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')) return;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & {
        styleAndLayoutStart?: number;
        scripts?: LoafScript[];
      })[])
        probe.longFrame({
          start: e.startTime,
          duration: e.duration,
          ui: e.styleAndLayoutStart ? Math.max(0, e.startTime + e.duration - e.styleAndLayoutStart) : 0,
          scripts: (e.scripts ?? []).map((s) => ({
            name: scriptName(s),
            ms: s.duration,
          })),
        });
    }).observe({ type: 'long-animation-frame', buffered: false });
  } catch {
    // navegador sem a medição: segue sem ela
  }
}
