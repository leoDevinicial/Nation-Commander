import * as THREE from 'three';

/** Peças comuns das placas da Grande Guerra (`plateEpoch.ts`, a pé; `plateDial.ts`, veículos e navios): metal, parafusos, letra e tinta. */

export type Ctx = CanvasRenderingContext2D;
export const W = 300;
export const SLAB = '"Besley", "Rockwell", "Georgia", serif';
export const GOTHIC = '"League Gothic", "Bahnschrift", "Arial Narrow", sans-serif';

/** Fontes e a textura riscada do metal (a mesma dos botões da época), pedidas na primeira placa. */
export class Kit {
  private asked = false;
  private ok = false;
  image: HTMLImageElement | null = null;
  constructor(
    private readonly font: string,
    private readonly src: string,
  ) {}
  ready(): boolean {
    if (!this.asked) {
      this.asked = true;
      if (typeof document === 'undefined') return (this.ok = true);
      const img = new Image();
      img.src = this.src;
      const pic = img.decode().then(() => void (this.image = img));
      void Promise.allSettled([document.fonts?.load(this.font), pic]).finally(() => (this.ok = true));
    }
    return this.ok;
  }
}

/** O quadro sem o número muda pouco: fica guardado por tropa (até 6), e cada golpe só redesenha o número. */
export class Still {
  private readonly kept = new Map<string, HTMLCanvasElement>();
  put(ctx: Ctx, key: string, paint: (c: Ctx) => void): void {
    const { width, height } = ctx.canvas;
    const full = `${key}|${width}`;
    let c = this.kept.get(full);
    if (!c) {
      c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      paint(c.getContext('2d')!);
      if (this.kept.size >= 6) this.kept.delete(this.kept.keys().next().value!);
    }
    // o usado por último vai para o fim da fila
    this.kept.delete(full);
    this.kept.set(full, c);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(c, 0, 0);
  }
}

/** Metal riscado por cima do que já está pintado dentro do recorte. */
export function grain(ctx: Ctx, img: HTMLImageElement | null, amount: number): void {
  if (!img) return;
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha = amount;
  ctx.drawImage(img, 0, 0, W, W);
  ctx.restore();
}

/** Texto gravado: o fio claro na borda de baixo é a luz pegando no corte. */
export function engraved(ctx: Ctx, text: string, x: number, y: number, ink: string, lip: string): void {
  ctx.fillStyle = lip;
  ctx.fillText(text, x, y + 0.8);
  ctx.fillStyle = ink;
  ctx.fillText(text, x, y);
}

export function fit(ctx: Ctx, text: string, font: (px: number) => string, from: number, min: number, width: number): void {
  let px = from;
  ctx.font = font(px);
  while (px > min && ctx.measureText(text).width > width) ctx.font = font((px -= 0.5));
}

/** Parafuso de fenda; o ângulo varia porque ninguém aperta todos iguais. */
export function screw(ctx: Ctx, x: number, y: number, r: number, turn: number, light: string, dark: string): void {
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, light);
  g.addColorStop(1, dark);
  ctx.beginPath();
  ctx.arc(x, y, r + 0.7, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.fillStyle = 'rgba(12,9,6,0.85)';
  ctx.fillRect(-r * 0.8, -0.45, r * 1.6, 0.9);
  ctx.restore();
}

let tintCanvas: HTMLCanvasElement | null = null;
/** O ícone é um modelo cinza com luz própria; multiplicado pela tinta, vira gravura (escura) ou fósforo (claro). */
export function tinted(icon: HTMLCanvasElement, ink: string): HTMLCanvasElement {
  const c = (tintCanvas ??= document.createElement('canvas'));
  c.width = icon.width;
  c.height = icon.height;
  const x = c.getContext('2d')!;
  x.drawImage(icon, 0, 0);
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = ink;
  x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(icon, 0, 0);
  return c;
}

export const head = /* glsl */ `
  uniform sampler2D uTex;
  uniform vec4 uBar;
  uniform vec2 uBarPx;
  uniform float uFill;
  uniform float uTrail;
  uniform float uTrailA;
  uniform float uPulse;
  uniform float uAlpha;
  uniform float uTime;
  uniform vec3 uColor;
  uniform vec3 uChip;
  varying vec2 vUv;
  float sdRound(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
`;

export function brassFill(ctx: Ctx, y0: number, y1: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#d9b271');
  g.addColorStop(0.18, '#b48a4c');
  g.addColorStop(0.55, '#8e6a38');
  g.addColorStop(1, '#5f4524');
  return g;
}

/** Lascas da pintura: x, y, raios e giro. */
const CHIPS = [
  [6.5, 11.5, 4.2, 1.1, -0.78],
  [10.5, 9, 2.6, 0.8, 0.1],
  [4, 19, 0.8, 2.4, 0],
  [293.6, 68.4, 4.8, 1.3, -0.78],
  [288.5, 71, 3.4, 0.9, 0],
  [296, 61.5, 0.8, 2.6, 0.05],
  [294.5, 12, 2.3, 0.8, 0.78],
  [6.2, 68.6, 2.6, 0.9, 0.78],
  [121, 71.4, 5.2, 0.8, 0],
  [131, 71.5, 1.4, 0.7, 0],
  [204, 8.8, 3.2, 0.7, 0],
  [243, 71.5, 2.2, 0.7, 0],
] as const;

export function chamfer(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, c: number): void {
  ctx.beginPath();
  ctx.moveTo(x0 + c, y0);
  ctx.lineTo(x1 - c, y0);
  ctx.lineTo(x1, y0 + c);
  ctx.lineTo(x1, y1 - c);
  ctx.lineTo(x1 - c, y1);
  ctx.lineTo(x0 + c, y1);
  ctx.lineTo(x0, y1 - c);
  ctx.lineTo(x0, y0 + c);
  ctx.closePath();
}

/** Painel de aço pintado de cinza de campanha, gasto nas quinas até o metal. */
export function steelPanel(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, image: HTMLImageElement | null): void {
  // painel pintado de cinza de campanha, gasto nas quinas até o aço
  chamfer(ctx, x0, y0, x1, y1, 6);
  const paint = ctx.createLinearGradient(0, y0, 0, y1);
  paint.addColorStop(0, '#6a7069');
  paint.addColorStop(0.12, '#545a54');
  paint.addColorStop(1, '#383d3a');
  ctx.fillStyle = paint;
  ctx.fill();
  ctx.save();
  ctx.clip();
  grain(ctx, image, 1);
  // lascas onde a mão e o joelho batem: quase todas perto das quinas, e cada uma do seu tamanho
  ctx.fillStyle = 'rgba(196,202,200,0.7)';
  for (const [cx, cy, rx, ry, turn] of CHIPS) {
    ctx.beginPath();
    ctx.ellipse(cx, cy > 40 ? cy + y1 - 72 : cy + y0 - 8, rx, ry, turn, 0, Math.PI * 2);
    ctx.fill();
  }
  // luz de cima na quina dobrada
  ctx.fillStyle = 'rgba(226,232,228,0.28)';
  ctx.fillRect(x0, y0 + 0.6, x1 - x0, 1.1);
  ctx.restore();
  chamfer(ctx, x0, y0, x1, y1, 6);
  ctx.strokeStyle = 'rgba(10,11,12,0.95)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** Fio de prumo de 1914, com a ponta em (x, y). */
export function plumbBob(ctx: Ctx, x: number, y: number): void {
  // fio de prumo: sai por trás da chapa e termina na ponta, em cima da tropa
  ctx.strokeStyle = '#d8c7a2';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(x, y - 37);
  ctx.lineTo(x, y - 22);
  ctx.stroke();
  const bob = ctx.createLinearGradient(x - 7, 0, x + 7, 0);
  bob.addColorStop(0, '#6d4f29');
  bob.addColorStop(0.35, '#f0d294');
  bob.addColorStop(0.6, '#b58b4b');
  bob.addColorStop(1, '#4d371b');
  ctx.beginPath();
  ctx.moveTo(x - 2.4, y - 24);
  ctx.lineTo(x + 2.4, y - 24);
  ctx.lineTo(x + 2.4, y - 21);
  ctx.quadraticCurveTo(x + 7.5, y - 20, x + 6.6, y - 15);
  ctx.lineTo(x, y - 1);
  ctx.lineTo(x - 6.6, y - 15);
  ctx.quadraticCurveTo(x - 7.5, y - 20, x - 2.4, y - 21);
  ctx.closePath();
  ctx.fillStyle = bob;
  ctx.fill();
  ctx.strokeStyle = 'rgba(24,16,8,0.85)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Agulha de instrumento de 1939, com a ponta em (x, y). */
export function luminousArrow(ctx: Ctx, x: number, y: number): void {
  // agulha de instrumento: haste preta e ponta com tinta luminosa
  ctx.beginPath();
  ctx.moveTo(x - 2.6, y - 29);
  ctx.lineTo(x + 2.6, y - 29);
  ctx.lineTo(x + 2.6, y - 20);
  ctx.lineTo(x + 7.4, y - 16);
  ctx.lineTo(x, y - 0.5);
  ctx.lineTo(x - 7.4, y - 16);
  ctx.lineTo(x - 2.6, y - 20);
  ctx.closePath();
  ctx.fillStyle = '#121314';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 4.4, y - 15);
  ctx.lineTo(x + 4.4, y - 15);
  ctx.lineTo(x, y - 4);
  ctx.closePath();
  ctx.fillStyle = '#e4e7bb';
  ctx.fill();
  ctx.fillRect(x - 0.8, y - 24, 1.6, 7);
}

export const LIQ_HIGH = new THREE.Color('#7ba32a');
export const LIQ_MID = new THREE.Color('#d08a22');
export const LIQ_LOW = new THREE.Color('#c23722');
export const LAMP_HIGH = new THREE.Color('#a9df4e');
export const LAMP_MID = new THREE.Color('#ffb13b');
export const LAMP_LOW = new THREE.Color('#ff4a2c');

export const ramp = (high: THREE.Color, mid: THREE.Color, low: THREE.Color) => (f: number, out: THREE.Color) =>
  f >= 0.6 ? out.copy(mid).lerp(high, Math.min(1, (f - 0.6) / 0.25)) : f >= 0.3 ? out.copy(low).lerp(mid, (f - 0.3) / 0.3) : out.copy(low);

const iconIds = new WeakMap<HTMLCanvasElement, number>();
let nextIcon = 1;
/** Duas tropas diferentes podem ter o mesmo nome e cor: o retrato entra na chave do quadro guardado. */
export function iconKey(icon: HTMLCanvasElement | null): number {
  if (!icon) return 0;
  let id = iconIds.get(icon);
  if (!id) iconIds.set(icon, (id = nextIcon++));
  return id;
}
