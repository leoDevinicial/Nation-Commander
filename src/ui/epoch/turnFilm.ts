import { CAPITALS } from '../../../shared/data/greatWar.ts';
import { TURN_STEPS } from './turnScript.ts';
import { GLOBE, drawMap, drawNames, project, type DrawOptions, type View, type WorldMap } from './worldMap.ts';

/**
 * Desenho da passagem de 1914 a 1939 (25/12): planos do mapa-múndi com aproximação lenta e corte por fusão. Em cada um,
 * o mapa de antes e o de depois são fotografados uma vez; o quadro só compõe as fotos, e por isso anda liso também em
 * placa fraca. Os planos seguintes são montados aos poucos, durante o atual.
 */
export interface FilmArt {
  grain: CanvasPattern | null;
  clouds: CanvasImageSource | null;
}
interface Shot {
  view: View;
  before: HTMLCanvasElement;
  after: HTMLCanvasElement;
  names: HTMLCanvasElement | null;
  namesAfter: HTMLCanvasElement | null;
}
/** Aproximação lenta do plano, e a folga com que as fotos são tiradas para ela. */
const PUSH = 0.055;
const FADE = 0.75;
/** Início e fim da mudança dentro do plano (s). */
const CHANGE = [1, 2.9] as const;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const LAST = TURN_STEPS.length;
export const TURN_SECONDS = TURN_STEPS.reduce((n, s) => n + s.seconds, 0);

/** Plano e tempo dentro dele; depois do último, o plano do próprio país (`LAST`), que fica até o jogador sair. */
export function stepAt(time: number): { step: number; at: number } {
  let t = time;
  for (let i = 0; i < TURN_STEPS.length; i++) {
    if (t < TURN_STEPS[i]!.seconds) return { step: i, at: t };
    t -= TURN_STEPS[i]!.seconds;
  }
  return { step: LAST, at: t };
}

export class TurnFilm {
  private shots = new Map<number, Shot>();
  private last: HTMLCanvasElement = document.createElement('canvas');
  private step = -1;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly old: WorldMap,
    private readonly now: WorldMap,
    private readonly art: FilmArt,
    /** Peça do jogador no mapa de 1939 (plano final). */
    private readonly own: string,
    private readonly say: (s: string) => string,
    /** Sem movimento de câmera nem mancha que cresce (preferência do sistema). */
    private readonly still: boolean,
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  private resize(): void {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    if (r.width === this.w && r.height === this.h && dpr === this.dpr) return;
    [this.w, this.h, this.dpr] = [r.width, r.height, dpr];
    this.canvas.width = Math.round(r.width * dpr);
    this.canvas.height = Math.round(r.height * dpr);
    this.shots.clear();
    this.last.width = 0;
  }

  private viewOf(step: number): View {
    const cap = CAPITALS[2].find((c) => c.key === this.own);
    const at = step === LAST ? (cap ? ([cap.lon, cap.lat, 0.62] as const) : null) : TURN_STEPS[step]!.at;
    if (!at) return { x: 0, y: 0.05, k: Math.min(this.w / (GLOBE[0] * 2.04), this.h / (GLOBE[1] * 2.3)) };
    const [x, y] = project(at[0], at[1]);
    // o texto ocupa a faixa de baixo: o assunto fica um pouco acima do centro. Em pé, a largura manda
    const k = Math.min(this.h / at[2], this.w / (at[2] * 0.95));
    return { x, y: y + (0.07 * this.h) / k, k };
  }

  private photo(paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    paint(c.getContext('2d')!);
    return c;
  }

  private build(step: number): Shot {
    const made = this.shots.get(step);
    if (made) return made;
    const view = this.viewOf(step);
    const o: DrawOptions = { width: this.w, height: this.h, dpr: this.dpr, zoom: view.k / Math.max(this.w / (GLOBE[0] * 2), this.h / 3.05), translate: this.say, ...this.art };
    const finished = (selected?: string) => this.photo((g) => drawMap(g, this.now, view, { ...o, labels: true, selected: selected ?? null }));
    let shot: Shot;
    if (step === LAST) {
      const c = finished(this.own);
      shot = { view, before: c, after: c, names: null, namesAfter: null };
    } else {
      // tudo o que mudou até o plano anterior (`before`) e o que muda neste (`after`), ainda em bronze
      const fresh = this.photo((g) => drawMap(g, this.now, view, { ...o, paint: 1, noCapitals: true }));
      const state = (upto: number): HTMLCanvasElement => {
        const { shown, cleared } = this.known(upto);
        const area = new Path2D();
        for (const f of this.now.features) if (shown.has(f.key)) area.addPath(f.path);
        return this.photo((g) => {
          drawMap(g, this.old, view, { ...o, noCapitals: true, mute: cleared });
          const world = () => g.setTransform(view.k * o.dpr, 0, 0, view.k * o.dpr, (o.width / 2 - view.x * view.k) * o.dpr, (o.height / 2 - view.y * view.k) * o.dpr);
          g.save();
          world();
          g.clip(area);
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.drawImage(fresh, 0, 0);
          g.restore();
          world();
          g.strokeStyle = 'rgb(20 16 12 / 0.8)';
          g.lineWidth = 1 / view.k;
          g.stroke(area);
        });
      };
      const names = (upto: number) =>
        this.photo((g) => {
          const { shown, cleared, unnamed, renamed } = this.known(upto);
          const fresh = (k: string) => shown.has(k) || renamed.has(k);
          drawNames(g, 1, view, o, (k) => !fresh(k) && !cleared.has(k));
          drawNames(g, 2, view, { ...o, paint: 1 }, (k) => fresh(k) && !unnamed.has(k));
        });
      const last = step === LAST - 1;
      const before = state(step - 1);
      const n = names(step - 1);
      shot = { view, before, after: last ? finished() : step ? state(step) : before, names: n, namesAfter: last ? null : step ? names(step) : n };
    }
    this.shots.set(step, shot);
    return shot;
  }

  private known(upto: number) {
    const [shown, cleared, unnamed, renamed] = [new Set<string>(), new Set<string>(), new Set<string>(), new Set<string>()];
    for (const s of TURN_STEPS.slice(0, upto + 1)) {
      s.show?.forEach((k) => shown.add(k));
      s.clear?.forEach((k) => cleared.add(k));
      s.renamed?.forEach((k) => renamed.add(k));
      s.unnamed?.forEach((k) => unnamed.add(k));
      s.named?.forEach((k) => unnamed.delete(k));
    }
    return { shown, cleared, unnamed, renamed };
  }

  draw(time: number): number {
    this.resize();
    if (!this.w || !this.h) return 0;
    const { step, at } = stepAt(time);
    const g = this.ctx;
    if (step !== this.step) {
      // o último quadro do plano que sai segue por baixo enquanto o novo entra
      if (this.step >= 0) {
        this.last.width = this.canvas.width;
        this.last.height = this.canvas.height;
        this.last.getContext('2d')!.drawImage(this.canvas, 0, 0);
      }
      this.shots.delete(this.step);
      this.step = step;
    }
    const s = this.build(step);
    const length = step === LAST ? 14 : TURN_STEPS[step]!.seconds;
    const zoom = this.still ? 1 : 1 + PUSH * Math.min(1.4, at / length);
    const turn = this.still ? smooth(1, 1.6, at) : smooth(CHANGE[0], CHANGE[1], at);
    const D = this.dpr;
    const [cx, cy] = [(this.w / 2) * D, (this.h / 2) * D];
    const camera = () => g.setTransform(zoom, 0, 0, zoom, cx * (1 - zoom), cy * (1 - zoom));
    const full = (c: HTMLCanvasElement, alpha: number) => {
      if (alpha <= 0) return;
      g.globalAlpha = alpha;
      g.drawImage(c, 0, 0);
      g.globalAlpha = 1;
    };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#050504';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    camera();
    full(s.before, 1);
    if (step < LAST && turn > 0 && s.after !== s.before) {
      const cfg = TURN_STEPS[step]!;
      const seed = cfg.capital?.to ?? cfg.pins?.[0];
      if (this.still || !seed || step === LAST - 1) full(s.after, turn);
      else {
        // a mudança sai da capital nova e se espalha, com a borda macia
        const [x, y] = this.at(s.view, seed[1], seed[2]);
        const r = turn * Math.hypot(this.w, this.h) * 0.85 * D;
        const m = this.mask(s.after, x * D, y * D, r);
        g.drawImage(m, 0, 0);
      }
    }
    if (s.names) full(s.names, s.names === s.namesAfter ? 1 : 1 - turn);
    if (s.namesAfter && s.names !== s.namesAfter) full(s.namesAfter, turn);
    if (step < LAST) this.capitals(step, at, s.view, zoom);
    // entrada: fusão com o plano anterior, ou do preto
    const enter = smooth(0, step ? FADE : 1.4, at);
    if (enter < 1) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1 - enter;
      if (step && this.last.width === this.canvas.width) g.drawImage(this.last, 0, 0);
      else {
        g.fillStyle = '#050504';
        g.fillRect(0, 0, this.canvas.width, this.canvas.height);
      }
      g.globalAlpha = 1;
    } else if (at > CHANGE[1] + 0.2 && step < LAST) this.build(step + 1);
    return step;
  }

  private scratch: HTMLCanvasElement | null = null;
  private mask(img: HTMLCanvasElement, x: number, y: number, r: number): HTMLCanvasElement {
    const c = (this.scratch ??= document.createElement('canvas'));
    if (c.width !== this.canvas.width || c.height !== this.canvas.height) {
      c.width = this.canvas.width;
      c.height = this.canvas.height;
    }
    const g = c.getContext('2d')!;
    g.globalCompositeOperation = 'copy';
    const soft = g.createRadialGradient(x, y, r * 0.72, x, y, r);
    soft.addColorStop(0, '#000');
    soft.addColorStop(1, 'transparent');
    g.fillStyle = soft;
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-in';
    g.drawImage(img, 0, 0);
    return c;
  }

  private at(v: View, lon: number, lat: number): [number, number] {
    const [x, y] = project(lon, lat);
    return [this.w / 2 + (x - v.x) * v.k, this.h / 2 + (y - v.y) * v.k];
  }

  /** Capitais do plano: a antiga se apaga, o governo atravessa o mapa e a nova acende. */
  private capitals(step: number, at: number, v: View, zoom: number): void {
    const g = this.ctx;
    const D = this.dpr;
    const { capital, pins } = TURN_STEPS[step]!;
    const spot = (lon: number, lat: number): [number, number] => {
      const [x, y] = this.at(v, lon, lat);
      return [(this.w / 2 + (x - this.w / 2) * zoom) * D, (this.h / 2 + (y - this.h / 2) * zoom) * D];
    };
    g.setTransform(1, 0, 0, 1, 0, 0);
    const u = D * Math.max(0.66, Math.min(1.35, this.h / 760, this.w / 900));
    const mark = ([x, y]: [number, number], name: string, alpha: number, lit: boolean, side: 1 | -1 = 1) => {
      if (alpha <= 0) return;
      g.globalAlpha = alpha;
      for (const [r, c] of [
        [8.4, 'rgb(14 11 8 / 0.9)'],
        [7, lit ? '#f0c878' : '#d8c9a8'],
        [4.4, '#1a1510'],
        [2.3, lit ? '#f0c878' : '#d8c9a8'],
      ] as const) {
        g.beginPath();
        g.arc(x, y, r * u, 0, Math.PI * 2);
        g.fillStyle = c;
        g.fill();
      }
      g.font = `700 ${19 * u}px Besley, Rockwell, Georgia, serif`;
      g.textAlign = side > 0 ? 'left' : 'right';
      g.textBaseline = 'middle';
      g.lineWidth = 5 * u;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgb(14 11 8 / 0.85)';
      const said = this.say(name);
      g.strokeText(said, x + 15 * u * side, y);
      g.fillStyle = lit ? '#f6d794' : '#e6dabd';
      g.fillText(said, x + 15 * u * side, y);
      g.globalAlpha = 1;
    };
    pins?.forEach(([name, lon, lat], i) => mark(spot(lon, lat), name, smooth(1.4, 2.2, at), true, i || pins.length === 1 ? 1 : -1));
    if (!capital) return;
    const a = spot(capital.from[1], capital.from[2]);
    const b = spot(capital.to[1], capital.to[2]);
    const path = [a, ...(capital.via ? [spot(...capital.via)] : []), b];
    const go = smooth(1.3, 3.1, at) * (path.length - 1);
    const leg = Math.min(path.length - 2, Math.floor(go));
    const [p, q] = [path[leg]!, path[leg + 1]!];
    const f = go - leg;
    const [x, y] = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
    const west = b[0] >= a[0] ? -1 : 1;
    mark(a, capital.from[0], smooth(0.5, 1.1, at) * (1 - 0.72 * smooth(2.4, 3.2, at)), at < 1.3, west);
    if (go > 0 && go < path.length - 1) {
      g.beginPath();
      g.arc(x, y, 5.6 * u, 0, Math.PI * 2);
      g.fillStyle = 'rgb(14 11 8 / 0.85)';
      g.fill();
      g.beginPath();
      g.arc(x, y, 4 * u, 0, Math.PI * 2);
      g.fillStyle = '#f0c878';
      g.fill();
    }
    mark(b, capital.to[0], smooth(2.9, 3.4, at), true, west > 0 ? -1 : 1);
  }
}
