import { printer } from './sheetPrinter.ts';
import type { Sheet } from './mapSheet.ts';
import { GLOBE, drawSelected, drawWriting, selectedParts, type View, type WorldMap } from './worldMap.ts';

/** Folha pronta: canto no mapa, escala em que foi desenhada e tamanho em pixels de tela. */
interface Placed {
  img: Sheet;
  x: number;
  y: number;
  k: number;
  w: number;
  h: number;
}

export interface MapLook {
  selected: string | null;
  names: boolean;
  colors: Record<string, string> | null;
  translate: (s: string) => string;
}

/** Folha de perto: quanto sobra em volta da tela, para arrastar sem esperar folha nova. */
const MARGIN = 1.36;
const MAX_PIXELS = 9.5e6;
/** Lado máximo de uma folha (textura das placas mais simples). */
const MAX_SIDE = 4096;
const SETTLE_MS = 90;
const FADE_MS = 150;
/** Sobra em volta do mundo inteiro (o brilho da borda, em 1939). */
const PAD = 40;
const MAX_ZOOM = 9;

const drop = (p: Placed | null): void => {
  if (p && 'close' in p.img) p.img.close();
};

export interface Glide {
  /** Velocidade da vista depois de soltar (pixels por ms). */
  vx: number;
  vy: number;
}

/** Aproximação rumo a `want` num quadro de `dt` ms, com o ponto (sx, sy) da tela preso no mesmo lugar do mapa. */
export function easeZoom(v: View, want: number, sx: number, sy: number, dt: number): boolean {
  const left = Math.log(want / v.k);
  const k = Math.abs(left) < 0.0015 ? want : v.k * Math.exp(left * (1 - Math.exp(-dt / 70)));
  v.x += sx / v.k - sx / k;
  v.y += sy / v.k - sy / k;
  v.k = k;
  return k !== want;
}

/** Deslize depois de soltar: perde velocidade aos poucos. Falso quando parou. */
export function glide(v: View, g: Glide, dt: number): boolean {
  const tau = 260;
  const f = 1 - Math.exp(-dt / tau);
  v.x -= (g.vx * tau * f) / v.k;
  v.y -= (g.vy * tau * f) / v.k;
  g.vx *= 1 - f;
  g.vy *= 1 - f;
  return Math.hypot(g.vx, g.vy) > 0.012;
}

/**
 * Mapa-múndi da época na tela (26/12). Antes, cada movimento do mouse redesenhava a carta inteira (sombra borrada do
 * litoral, recorte da terra, papel) e o mapa travava. Agora a carta é impressa em folhas fora da página
 * (`sheetPrinter.ts`): o mundo inteiro, sempre pronto, e uma de perto, refeita quando a mão para. Cada quadro só cola
 * as folhas no lugar e escreve os nomes. Roda, botões e arraste têm inércia.
 */
export class MapSurface {
  readonly view: View = { x: 0, y: 0, k: 0 };
  /** Contornos dos países (para o escolhido); chegam depois da primeira folha. */
  map: WorldMap | null = null;
  calm = false;
  onView: ((v: View) => void) | null = null;
  onFirst: (() => void) | null = null;

  private readonly ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private look: MapLook;
  private home: { x: number; y: number } = { x: 0, y: 0 };
  private world: Placed | null = null;
  private oldWorld: Placed | null = null;
  private near: Placed | null = null;
  private oldNear: Placed | null = null;
  private fadeAt = 0;
  private mark: (Placed & { key: string }) | null = null;
  private stamp = 0;
  private busy = false;
  private raf = 0;
  private last = 0;
  private stillSince = 0;
  private stale = true;
  private dead = false;
  private zoomTo: { k: number; sx: number; sy: number } | null = null;
  private fly: { from: View; to: View; t: number; ms: number } | null = null;
  private slide: Glide | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly epoch: 1 | 2,
    look: MapLook,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.look = look;
  }

  /** Escala da visão inteira: a borda do mundo sangra um pouco para fora, como na carta de referência. */
  get fitK(): number {
    return Math.max(this.w / (GLOBE[0] * 2), (this.h - 62) / 3.05);
  }

  resize(w: number, h: number): void {
    if (!w || !h) return;
    const zoom = this.view.k ? this.view.k / this.fitK : 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    [this.w, this.h, this.dpr] = [w, h, dpr];
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    if (zoom) this.view.k = zoom * this.fitK;
    else Object.assign(this.view, this.whole());
    this.clamp(this.view);
    this.renew();
    // trocar o tamanho apaga o canvas: pinta já, sem um quadro vazio
    this.compose(performance.now());
    this.kick();
  }

  /** Primeira vista: um pouco para o lado da capital do jogador. */
  setHome(x: number): void {
    this.home = { x: x * 0.25, y: -9 };
  }

  setLook(look: MapLook): void {
    const recolor = look.colors !== this.look.colors;
    const pick = look.selected !== this.look.selected;
    this.look = look;
    if (pick) this.clearMark();
    if (recolor) this.renew();
    this.kick();
  }

  setMap(map: WorldMap): void {
    this.map = map;
    this.kick();
  }

  // ------------------------------------------------------------ movimento

  grab(): void {
    this.zoomTo = this.fly = this.slide = null;
  }

  drag(dx: number, dy: number): void {
    this.view.x -= dx / this.view.k;
    this.view.y -= dy / this.view.k;
    this.kick();
  }

  release(vx = 0, vy = 0): void {
    if (!this.calm && Math.hypot(vx, vy) > 0.08) this.slide = { vx, vy };
    this.kick();
  }

  /** Aproxima ou afasta em volta do ponto (sx, sy), medido do centro da tela. `now`: sem suavizar (dois dedos). */
  zoomBy(f: number, sx: number, sy: number, now = false): void {
    this.fly = this.slide = null;
    const k = Math.max(this.fitK, Math.min(this.fitK * MAX_ZOOM, (now ? this.view.k : (this.zoomTo?.k ?? this.view.k)) * f));
    if (now || this.calm) {
      this.zoomTo = null;
      easeZoom(this.view, k, sx, sy, Infinity);
    } else this.zoomTo = { k, sx, sy };
    this.kick();
  }

  flyTo(x: number, y: number, zoom: number): void {
    this.go({ x, y, k: this.fitK * zoom });
  }

  showWorld(): void {
    this.go(this.whole());
  }

  private whole(): View {
    // y = −9 encosta no alto: o arco do globo aparece logo abaixo da barra
    return { x: this.home.x, y: this.home.y || -9, k: this.fitK };
  }

  private go(to: View): void {
    this.zoomTo = this.slide = null;
    this.clamp(to);
    if (this.calm) Object.assign(this.view, to);
    else this.fly = { from: { ...this.view }, to, t: 0, ms: 520 + 180 * Math.min(2, Math.abs(Math.log(to.k / this.view.k))) };
    this.kick();
  }

  /** Não deixa o mundo sair da tela; no lado das fichas sobra folga para tirar um país de trás delas. */
  private clamp(v: View): void {
    const { w, h } = this;
    const mx = Math.max(0, GLOBE[0] - w / 2 / v.k) + Math.min(300, w * 0.2) / v.k;
    v.x = Math.max(-mx, Math.min(mx, v.x));
    const top = -GLOBE[1] - 14 / v.k + (h / 2 - (w < 1024 || h < 520 ? 48 : 62)) / v.k;
    const low = GLOBE[1] - h / 2 / v.k;
    v.y = low < top ? top : Math.max(top, Math.min(low, v.y));
  }

  // ------------------------------------------------------------ quadro

  private kick(): void {
    if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number): void => {
    this.raf = 0;
    if (!this.w) return;
    const dt = Math.min(50, this.last ? now - this.last : 16);
    const v = this.view;
    const before = { ...v };
    let moving = false;
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / f.ms);
      const e = f.t * f.t * f.t * (f.t * (f.t * 6 - 15) + 10);
      v.k = f.from.k * (f.to.k / f.from.k) ** e;
      // o centro anda junto com a escala: o destino não foge da tela no começo da aproximação
      const s = Math.abs(f.to.k - f.from.k) < 1e-6 ? e : (1 / f.from.k - 1 / v.k) / (1 / f.from.k - 1 / f.to.k);
      v.x = f.from.x + (f.to.x - f.from.x) * s;
      v.y = f.from.y + (f.to.y - f.from.y) * s;
      if (f.t >= 1) this.fly = null;
      else moving = true;
    }
    if (this.zoomTo) {
      if (easeZoom(v, this.zoomTo.k, this.zoomTo.sx, this.zoomTo.sy, dt)) moving = true;
      else this.zoomTo = null;
    }
    if (this.slide) {
      if (glide(v, this.slide, dt)) moving = true;
      else this.slide = null;
    }
    this.clamp(v);
    if (v.x !== before.x || v.y !== before.y || v.k !== before.k) this.stillSince = now;
    const fading = this.compose(now);
    this.order(now);
    const waiting = !this.busy && this.wants() !== null;
    // parado com o botão apertado não precisa de quadro: o próximo movimento chama
    if (moving || fading || waiting) {
      this.last = now;
      this.kick();
    } else this.last = 0;
  };

  private put(p: Placed, alpha = 1): void {
    const { ctx, view: v } = this;
    const s = v.k / p.k;
    if (alpha <= 0) return;
    ctx.globalAlpha = Math.min(1, alpha);
    const [x, y] = [this.w / 2 + (p.x - v.x) * v.k, this.h / 2 + (p.y - v.y) * v.k];
    if (Math.abs(p.img.width * p.k - p.w * v.k * this.dpr) < p.k) {
      // mesma escala da tela: cópia de pixel para pixel, nítida e muito mais barata sem placa de vídeo
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(p.img, Math.round(x * this.dpr), Math.round(y * this.dpr));
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    } else ctx.drawImage(p.img, x, y, p.w * s, p.h * s);
    ctx.globalAlpha = 1;
  }

  /** Cola as folhas e escreve os nomes. Devolve se ainda há uma folha aparecendo. */
  private compose(now: number): boolean {
    const { ctx, w, h, dpr, view: v } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!this.world) return false;
    ctx.imageSmoothingQuality = 'medium';
    const t = this.calm ? 1 : (now - this.fadeAt) / FADE_MS;
    // perto da visão inteira a folha do mundo já é nítida: a de perto sai aos poucos
    const close = (v.k / this.fitK - 1) / 0.08;
    // a folha de perto já cobre a tela: a do mundo, por baixo, não aparece
    const hidden = this.near && close >= 1 && t >= 1 && this.covers(this.near);
    if (!hidden) {
      if (this.oldWorld) this.put(this.oldWorld);
      this.put(this.world, this.oldWorld ? t : 1);
    }
    if (this.oldNear) this.put(this.oldNear, close);
    if (this.near) this.put(this.near, Math.min(t, close));
    if (t >= 1) {
      drop(this.oldWorld);
      drop(this.oldNear);
      this.oldWorld = this.oldNear = null;
    }
    this.markCountry(now);
    if (this.mark) this.put(this.mark);
    const { look } = this;
    drawWriting(ctx, this.epoch, v, { width: w, height: h, dpr, zoom: v.k / this.fitK, selected: look.selected, labels: look.names, translate: look.translate });
    this.onView?.(v);
    return t < 1;
  }

  /** Contorno do país escolhido, guardado numa folha do tamanho dele; refeito nítido quando o mapa para. */
  private markCountry(now: number): void {
    const key = this.look.selected;
    if (!key || !this.map) return;
    const v = this.view;
    const still = now - this.stillSince > SETTLE_MS;
    if (this.mark && (!still || (Math.abs(this.mark.k / v.k - 1) < 1e-3 && this.covers(this.mark, true)))) return;
    const parts = selectedParts(this.map, key);
    if (!parts.length) return;
    // o que do país está na tela, com sobra
    const [mx, my] = [(this.w * MARGIN) / 2 / v.k, (this.h * MARGIN) / 2 / v.k];
    const pad = 3 / v.k;
    const x0 = Math.max(v.x - mx, Math.min(...parts.map((p) => p.box[0])) - pad);
    const y0 = Math.max(v.y - my, Math.min(...parts.map((p) => p.box[1])) - pad);
    const x1 = Math.min(v.x + mx, Math.max(...parts.map((p) => p.box[2])) + pad);
    const y1 = Math.min(v.y + my, Math.max(...parts.map((p) => p.box[3])) + pad);
    if (x1 <= x0 || y1 <= y0) return;
    const [cw, ch] = [Math.ceil((x1 - x0) * v.k), Math.ceil((y1 - y0) * v.k)];
    const img = document.createElement('canvas');
    img.width = Math.ceil(cw * this.dpr);
    img.height = Math.ceil(ch * this.dpr);
    const g = img.getContext('2d')!;
    const s = v.k * this.dpr;
    g.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
    g.lineJoin = 'round';
    drawSelected(g, parts, 3.6 / v.k);
    this.mark = { key, img, x: x0, y: y0, k: v.k, w: img.width / this.dpr, h: img.height / this.dpr };
  }

  private clearMark(): void {
    this.mark = null;
  }

  /** A folha cobre a tela? `mark`: a do país escolhido só precisa cobrir a parte dele que aparece. */
  private covers(p: Placed, mark = false): boolean {
    const v = this.view;
    let [x0, y0, x1, y1] = [v.x - this.w / 2 / v.k, v.y - this.h / 2 / v.k, v.x + this.w / 2 / v.k, v.y + this.h / 2 / v.k];
    if (mark) {
      const b = selectedParts(this.map!, this.look.selected!).map((f) => f.box);
      x0 = Math.max(x0, Math.min(...b.map((q) => q[0])));
      y0 = Math.max(y0, Math.min(...b.map((q) => q[1])));
      x1 = Math.min(x1, Math.max(...b.map((q) => q[2])));
      y1 = Math.min(y1, Math.max(...b.map((q) => q[3])));
      if (x1 <= x0 || y1 <= y0) return true;
    } else {
      // fora do mundo não há o que desenhar
      x0 = Math.max(x0, -GLOBE[0]);
      y0 = Math.max(y0, -GLOBE[1]);
      x1 = Math.min(x1, GLOBE[0]);
      y1 = Math.min(y1, GLOBE[1]);
    }
    const e = 1.5 / v.k;
    return x0 >= p.x - e && y0 >= p.y - e && x1 <= p.x + p.w / p.k + e && y1 <= p.y + p.h / p.k + e;
  }

  // ------------------------------------------------------------ folhas

  /** Tamanho ou cores novas: as folhas prontas ficam na tela até as outras chegarem. */
  private renew(): void {
    this.stamp++;
    this.stale = true;
    this.clearMark();
  }

  private wants(): 'world' | 'near' | null {
    if (this.stale) return 'world';
    const v = this.view;
    if (v.k < this.fitK * 1.02) return null;
    return this.near && Math.abs(this.near.k / v.k - 1) < 1e-3 && this.covers(this.near) ? null : 'near';
  }

  private order(now: number): void {
    const kind = this.wants();
    if (this.busy || !kind) return;
    const v = this.view;
    // em movimento só vale pedir quando a folha atual já não serve nem esticada
    if (kind === 'near' && now - this.stillSince < SETTLE_MS && !(this.near && !this.covers(this.near) && !this.zoomTo && !this.fly)) return;
    const [w, h] = kind === 'world' ? [GLOBE[0] * 2 * this.fitK + PAD * 2, GLOBE[1] * 2 * this.fitK + PAD * 2] : [this.w * MARGIN, this.h * MARGIN];
    const at = kind === 'world' ? { x: 0, y: 0, k: this.fitK } : { ...v };
    const dpr = Math.min(this.dpr, Math.sqrt(MAX_PIXELS / (w * h)), MAX_SIDE / w, MAX_SIDE / h);
    const { stamp } = this;
    this.busy = true;
    if (kind === 'world') this.stale = false;
    void printer.print({ epoch: this.epoch, ...at, width: w, height: h, dpr, zoom: at.k / this.fitK, colors: this.look.colors }).then((img) => {
      this.busy = false;
      const p = img && { img, x: at.x - w / 2 / at.k, y: at.y - h / 2 / at.k, k: at.k, w, h };
      if (this.dead || stamp !== this.stamp || !p) {
        drop(p);
        if (!this.dead && p) this.kick();
        return;
      }
      if (kind === 'world') {
        const first = !this.world;
        drop(this.oldWorld);
        this.oldWorld = this.world;
        this.world = p;
        // a folha de perto é do tamanho ou das cores de antes
        drop(this.oldNear);
        this.oldNear = null;
        drop(this.near);
        this.near = null;
        if (first) this.onFirst?.();
      } else {
        drop(this.oldNear);
        this.oldNear = this.near;
        this.near = p;
      }
      this.fadeAt = performance.now();
      this.kick();
    });
  }

  dispose(): void {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    for (const p of [this.world, this.oldWorld, this.near, this.oldNear]) drop(p);
    this.world = this.oldWorld = this.near = this.oldNear = this.mark = null;
  }
}
