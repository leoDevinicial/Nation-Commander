/**
 * Reconhecimento de gestos de toque, independente do Three.js e do DOM (testável).
 *
 * Mapeamento:
 * - toque curto ............ tap (selecionar / confirmar / ordem, conforme a ferramenta)
 * - dois toques rápidos .... tap duplo (selecionar todas as unidades do tipo na tela)
 * - toque longo parado ..... ordem contextual (equivale ao botão direito); sem ordem a dar, segurar e arrastar marca uma área
 * - toque e arrasto ........ tocar e, no toque seguinte, já arrastar: também marca uma área
 * - arrastar o que se pega . a planta de uma obra anda com o dedo (`grab`)
 * - arrastar com um dedo ... mover a câmera (ou desenhar retângulo, na ferramenta "Área")
 * - dois dedos ............. pinça = zoom, giro = rotação, arrasto do ponto médio = câmera
 *
 * Mobile Update (28/12, `docs/MOBILE_UPDATE.md`): o arrasto e a pinça passam também o ponto do dedo (o chão fica preso nele),
 * nada salta quando um limiar é vencido, soltar o mapa em movimento o deixa deslizar (`fling`) e, ao tirar um dos dois
 * dedos da pinça, o que ficou continua arrastando.
 *
 * Limiares evitam comandos acidentais: o movimento só vira arrasto depois de TAP_SLOP px,
 * e um gesto de dois dedos cancela o toque e o toque longo em andamento.
 */
export const TAP_SLOP = 10;
/** Sem buraco entre os dois: até aqui é toque, daqui em diante é toque longo. */
export const TAP_MAX_MS = 420;
export const LONG_PRESS_MS = 420;
/** Intervalo máximo entre soltar o primeiro toque e iniciar o segundo. */
export const DOUBLE_TAP_MS = 350;
export const DOUBLE_TAP_SLOP = 28;
/** Variação mínima da distância entre os dedos (fração) antes de aplicar zoom. */
export const PINCH_DEADZONE = 0.03;
/** Giro mínimo (rad) antes de aplicar rotação; no meio de um zoom, só um giro decidido. */
export const TWIST_DEADZONE = 0.06;
export const TWIST_DEADZONE_ZOOMING = 0.16;
/** Deslize ao soltar: tempo olhado para medir a velocidade, pausa que o cancela e velocidade mínima (px/s). */
export const FLING_WINDOW_MS = 90;
export const FLING_REST_MS = 45;
export const FLING_MIN = 140;

export interface TouchPoint {
  id: number;
  x: number;
  y: number;
  t: number;
  /** Primeiro dedo de um novo gesto (PointerEvent.isPrimary). */
  primary?: boolean;
}

export interface GestureHandlers {
  tap(x: number, y: number, double: boolean): void;
  /** `true`: nada a ordenar aqui; se o dedo andar sem soltar, marca uma área. */
  longPress(x: number, y: number): boolean | void;
  /** Dedo parado que pode virar toque longo (`true`) e o fim dessa espera (`false`). */
  press?(on: boolean, x: number, y: number): void;
  /** O segundo toque que vira arrasto marca uma área? */
  tapBox?(): boolean;
  /** Um dedo começou a arrastar em x/y: há algo ali para levar? Se `true`, o gesto inteiro vai para `carry`. */
  grab?(x: number, y: number): boolean;
  carry?(x: number, y: number, done: boolean): void;
  /** x/y = onde o dedo está agora. */
  pan(dx: number, dy: number, x: number, y: number): void;
  /** scale > 1 = dedos afastando (aproximar); rotate em rad; dx/dy = arrasto do ponto médio, que agora está em x/y. */
  pinch(scale: number, rotate: number, dx: number, dy: number, x: number, y: number): void;
  /** Dedo encostou na tela: um deslize em curso para na hora. */
  hold?(): void;
  /** Dedo solto com o mapa em movimento (px/s). */
  fling?(vx: number, vy: number): void;
  box(x0: number, y0: number, x1: number, y1: number, done: boolean): void;
  /** Gesto abandonado (ex.: retângulo interrompido por um segundo dedo). */
  cancel(): void;
}

export interface Timer {
  set(fn: () => void, ms: number): number;
  clear(id: number): void;
}

const defaultTimer: Timer = {
  set: (fn, ms) => window.setTimeout(fn, ms) as unknown as number,
  clear: (id) => window.clearTimeout(id),
};

type Phase = 'idle' | 'pending' | 'drag' | 'box' | 'carry' | 'held' | 'multi' | 'consumed';

export class TouchGestures {
  private readonly pts = new Map<number, TouchPoint>();
  private start: TouchPoint | null = null;
  private phase: Phase = 'idle';
  private longTimer: number | null = null;
  /** Últimas posições do arrasto de um dedo (para a velocidade ao soltar). */
  private trail: TouchPoint[] = [];
  private lastTap: { x: number; y: number; t: number } | null = null;
  /** O dedo atual encostou logo depois de um toque no mesmo lugar. */
  private second = false;
  private pressing = false;
  private multi: { dist: number; angle: number; mx: number; my: number; zoomActive: boolean; twistActive: boolean } | null = null;

  constructor(
    private readonly h: GestureHandlers,
    /** Ferramenta "Área": arrastar com um dedo desenha o retângulo em vez de mover a câmera. */
    private readonly boxMode: () => boolean,
    private readonly timer: Timer = defaultTimer,
  ) {}

  get active(): boolean {
    return this.pts.size > 0;
  }

  /** O dedo está movendo o mapa, uma área ou uma planta agora (o trabalho que pode esperar, espera). */
  get moving(): boolean {
    return this.phase === 'drag' || this.phase === 'multi' || this.phase === 'box' || this.phase === 'carry';
  }

  down(p: TouchPoint): void {
    // um novo dedo "primário" significa que o gesto anterior acabou, mesmo que o navegador
    // tenha perdido algum pointerup/pointercancel: descarta pontos órfãos
    if (p.primary && this.pts.size > 0) {
      if (this.phase === 'box' || this.phase === 'carry') this.h.cancel();
      this.pts.clear();
      this.reset();
    }
    this.pts.set(p.id, { ...p });
    this.h.hold?.();
    if (this.pts.size === 1) {
      this.start = { ...p };
      this.phase = 'pending';
      this.second = this.follows(p);
      this.armLongPress();
    } else if (this.pts.size === 2) {
      if (this.phase === 'box' || this.phase === 'carry') this.h.cancel();
      this.clearLongPress();
      this.phase = 'multi';
      this.multi = this.measure();
    }
  }

  move(p: TouchPoint): void {
    const prev = this.pts.get(p.id);
    if (!prev) return;
    this.pts.set(p.id, { ...p });
    if (this.phase === 'multi' && this.pts.size >= 2) {
      this.updateMulti();
      return;
    }
    if (this.pts.size !== 1 || !this.start) return;
    const far = Math.hypot(p.x - this.start.x, p.y - this.start.y);
    if ((this.phase === 'pending' || this.phase === 'held') && far > TAP_SLOP) {
      const held = this.phase === 'held';
      this.clearLongPress();
      if (!held && this.h.grab?.(this.start.x, this.start.y)) {
        this.phase = 'carry';
        this.h.carry?.(p.x, p.y, false);
        return;
      }
      this.phase = held || this.boxMode() || (this.second && this.h.tapBox?.()) ? 'box' : 'drag';
      // o arrasto começa na borda do limiar: o mapa parte de onde está, sem um salto do tamanho dele
      if (this.phase === 'drag') {
        const k = 1 - TAP_SLOP / far;
        this.trail = [{ ...p }];
        this.h.pan((p.x - this.start.x) * k, (p.y - this.start.y) * k, p.x, p.y);
      } else this.h.box(this.start.x, this.start.y, p.x, p.y, false);
      return;
    }
    if (this.phase === 'drag') {
      this.trail.push({ ...p });
      while (p.t - this.trail[0]!.t > FLING_WINDOW_MS) this.trail.shift();
      this.h.pan(p.x - prev.x, p.y - prev.y, p.x, p.y);
    } else if (this.phase === 'box') this.h.box(this.start.x, this.start.y, p.x, p.y, false);
    else if (this.phase === 'carry') this.h.carry?.(p.x, p.y, false);
  }

  /** Encostou de novo logo depois do último toque, no mesmo lugar? */
  private follows(p: TouchPoint): boolean {
    const last = this.lastTap;
    return !!last && p.t - last.t <= DOUBLE_TAP_MS && Math.hypot(p.x - last.x, p.y - last.y) <= DOUBLE_TAP_SLOP;
  }

  up(p: TouchPoint): void {
    if (!this.pts.has(p.id)) return;
    this.pts.delete(p.id);
    const start = this.start;
    if (this.phase === 'multi') {
      this.leaveMulti();
      return;
    }
    if (this.pts.size > 0) return;
    this.clearLongPress();
    if (start && this.phase === 'pending' && p.t - start.t <= TAP_MAX_MS && Math.hypot(p.x - start.x, p.y - start.y) <= TAP_SLOP) {
      const double = this.second;
      this.lastTap = double ? null : { x: p.x, y: p.y, t: p.t };
      this.h.tap(p.x, p.y, double);
    } else if (start && this.phase === 'box') {
      this.h.box(start.x, start.y, p.x, p.y, true);
    } else if (this.phase === 'carry') this.h.carry?.(p.x, p.y, true);
    else if (this.phase === 'drag') this.release(p.t);
    this.reset();
  }

  /** Um dedo saiu da pinça: com um só, ele continua arrastando (sem virar toque); com dois ou mais, a pinça segue com os que ficaram. */
  private leaveMulti(): void {
    if (this.pts.size === 0) this.reset();
    else if (this.pts.size === 1) {
      const p = this.pts.values().next().value as TouchPoint;
      this.start = { ...p };
      this.trail = [];
      this.multi = null;
      this.phase = 'drag';
    } else this.multi = this.measure();
  }

  /** Velocidade do dedo nos últimos instantes; parou antes de soltar, ou o rastro é curto demais, o mapa fica onde está. */
  private release(t: number): void {
    const a = this.trail[0];
    const b = this.trail.at(-1);
    if (!a || !b || b.t - a.t < 20 || t - b.t > FLING_REST_MS) return;
    const vx = ((b.x - a.x) * 1000) / (b.t - a.t);
    const vy = ((b.y - a.y) * 1000) / (b.t - a.t);
    if (Math.hypot(vx, vy) >= FLING_MIN) this.h.fling?.(vx, vy);
  }

  /** pointercancel: o navegador assumiu o gesto; descarta sem gerar comandos. */
  cancelPointer(id: number): void {
    if (!this.pts.delete(id)) return;
    if (this.phase === 'box' || this.phase === 'carry') this.h.cancel();
    if (this.phase === 'multi') this.leaveMulti();
    else if (this.pts.size === 0) this.reset();
    else this.phase = 'consumed';
  }

  private reset(): void {
    this.clearLongPress();
    this.start = null;
    this.multi = null;
    this.trail = [];
    this.phase = 'idle';
  }

  private armLongPress(): void {
    this.clearLongPress();
    this.longTimer = this.timer.set(() => {
      this.longTimer = null;
      if (this.phase !== 'pending' || !this.start || this.pts.size !== 1) return;
      const cur = this.pts.values().next().value as TouchPoint;
      this.endPress();
      this.phase = this.h.longPress(cur.x, cur.y) === true ? 'held' : 'consumed';
    }, LONG_PRESS_MS);
    if (this.start) {
      this.pressing = true;
      this.h.press?.(true, this.start.x, this.start.y);
    }
  }

  private endPress(): void {
    if (!this.pressing) return;
    this.pressing = false;
    this.h.press?.(false, 0, 0);
  }

  private clearLongPress(): void {
    if (this.longTimer !== null) this.timer.clear(this.longTimer);
    this.longTimer = null;
    this.endPress();
  }

  private measure(): NonNullable<TouchGestures['multi']> {
    const [a, b] = [...this.pts.values()] as [TouchPoint, TouchPoint];
    return {
      dist: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
      angle: Math.atan2(b.y - a.y, b.x - a.x),
      mx: (a.x + b.x) / 2,
      my: (a.y + b.y) / 2,
      zoomActive: this.multi?.zoomActive ?? false,
      twistActive: this.multi?.twistActive ?? false,
    };
  }

  private updateMulti(): void {
    const prev = this.multi;
    const cur = this.measure();
    if (!prev) {
      this.multi = cur;
      return;
    }
    let scale = cur.dist / prev.dist;
    let rot = wrapAngle(cur.angle - prev.angle);
    // zonas mortas: só começa a dar zoom/girar depois de uma intenção clara, e a partir da borda da zona (sem salto)
    if (!prev.zoomActive) {
      if (Math.abs(scale - 1) < PINCH_DEADZONE) scale = 1;
      else {
        cur.zoomActive = true;
        scale /= scale > 1 ? 1 + PINCH_DEADZONE : 1 - PINCH_DEADZONE;
      }
    }
    if (!prev.twistActive) {
      const dead = cur.zoomActive ? TWIST_DEADZONE_ZOOMING : TWIST_DEADZONE;
      if (Math.abs(rot) < dead) rot = 0;
      else {
        cur.twistActive = true;
        rot -= Math.sign(rot) * dead;
      }
    }
    // enquanto o gesto não "engata", mantém a referência para acumular a variação
    if (!cur.zoomActive) cur.dist = prev.dist;
    if (!cur.twistActive) cur.angle = prev.angle;
    this.multi = cur;
    this.h.pinch(scale, rot, cur.mx - prev.mx, cur.my - prev.my, cur.mx, cur.my);
  }
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}
