import * as THREE from 'three';
import type { PlateInfo, PlateSkin } from './UnitPlate.ts';

/**
 * Placas da tropa da Grande Guerra (27/12, pedido do responsável; `docs/GRANDE_GUERRA_INTERFACE.md`, "Placa da tropa").
 * Cada guerra tem o próprio instrumento, na mesma posição e no mesmo tamanho da placa normal:
 * - 1914: chapa de latão gravada, o retrato da tropa num mostrador esmaltado e a vida como líquido num tubo de vidro (o
 *   nível de uma caldeira). No golpe o líquido balança e solta bolhas; o que se perdeu escorre como um filme no vidro.
 *   O ponteiro é um fio de prumo.
 * - 1939: painel de aço pintado, letreiro preto gravado e a vida em doze janelas acesas. As que o golpe tirou queimam em
 *   laranja e se apagam. O número é um contador de tambores e o ponteiro, uma agulha de instrumento de bordo.
 * Sem símbolo nenhum: a nação é só a cor. Só visual; a vida vem da `HealthBar`, como na placa normal.
 */

type Ctx = CanvasRenderingContext2D;
const W = 300;
const SLAB = '"Besley", "Rockwell", "Georgia", serif';
const GOTHIC = '"League Gothic", "Bahnschrift", "Arial Narrow", sans-serif';

/** Fontes e a textura riscada do metal (a mesma dos botões da época), pedidas na primeira placa. */
class Kit {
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
class Still {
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
function grain(ctx: Ctx, img: HTMLImageElement | null, amount: number): void {
  if (!img) return;
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha = amount;
  ctx.drawImage(img, 0, 0, W, W);
  ctx.restore();
}

/** Texto gravado: o fio claro na borda de baixo é a luz pegando no corte. */
function engraved(ctx: Ctx, text: string, x: number, y: number, ink: string, lip: string): void {
  ctx.fillStyle = lip;
  ctx.fillText(text, x, y + 0.8);
  ctx.fillStyle = ink;
  ctx.fillText(text, x, y);
}

function fit(ctx: Ctx, text: string, font: (px: number) => string, from: number, min: number, width: number): void {
  let px = from;
  ctx.font = font(px);
  while (px > min && ctx.measureText(text).width > width) ctx.font = font((px -= 0.5));
}

/** Parafuso de fenda; o ângulo varia porque ninguém aperta todos iguais. */
function screw(ctx: Ctx, x: number, y: number, r: number, turn: number, light: string, dark: string): void {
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
function tinted(icon: HTMLCanvasElement, ink: string): HTMLCanvasElement {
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

const head = /* glsl */ `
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

// ------------------------------------------------------------------ 1914

const BRASS = { w: W, h: 106, tip: { x: 158, y: 103 }, bar: { x0: 90, y0: 39, x1: 216, y1: 56 } };
const DIAL = { x: 41, y: 40, r: 36 };
const brassKit = new Kit('700 18px "Besley"', '/epoca/bronze-tecla.webp');
const brassStill = new Still();

/** Chapa com os cantos recortados para dentro, como as plaquetas de fabricante. */
function makersPlate(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - r, y0);
  ctx.arc(x1, y0, r, Math.PI, Math.PI / 2, true);
  ctx.lineTo(x1, y1 - r);
  ctx.arc(x1, y1, r, -Math.PI / 2, Math.PI, true);
  ctx.lineTo(x0, y1);
  ctx.closePath();
}

function brassFill(ctx: Ctx, y0: number, y1: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#d9b271');
  g.addColorStop(0.18, '#b48a4c');
  g.addColorStop(0.55, '#8e6a38');
  g.addColorStop(1, '#5f4524');
  return g;
}

function paintBrass(ctx: Ctx, scale: number, info: PlateInfo): void {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const { bar, tip } = BRASS;
  // fio de prumo: sai por trás da chapa e termina na ponta, em cima da tropa
  ctx.strokeStyle = '#d8c7a2';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(tip.x, 66);
  ctx.lineTo(tip.x, 81);
  ctx.stroke();
  const bob = ctx.createLinearGradient(tip.x - 7, 0, tip.x + 7, 0);
  bob.addColorStop(0, '#6d4f29');
  bob.addColorStop(0.35, '#f0d294');
  bob.addColorStop(0.6, '#b58b4b');
  bob.addColorStop(1, '#4d371b');
  ctx.beginPath();
  ctx.moveTo(tip.x - 2.4, 79);
  ctx.lineTo(tip.x + 2.4, 79);
  ctx.lineTo(tip.x + 2.4, 82);
  ctx.quadraticCurveTo(tip.x + 7.5, 83, tip.x + 6.6, 88);
  ctx.lineTo(tip.x, tip.y - 1);
  ctx.lineTo(tip.x - 6.6, 88);
  ctx.quadraticCurveTo(tip.x - 7.5, 83, tip.x - 2.4, 82);
  ctx.closePath();
  ctx.fillStyle = bob;
  ctx.fill();
  ctx.strokeStyle = 'rgba(24,16,8,0.85)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // chapa de latão com moldura e miolo mais escuro (o fundo atacado por ácido das plaquetas)
  makersPlate(ctx, DIAL.x, 9, 297, 71, 8);
  ctx.fillStyle = brassFill(ctx, 9, 71);
  ctx.fill();
  ctx.save();
  ctx.clip();
  grain(ctx, brassKit.image, 0.9);
  ctx.restore();
  ctx.strokeStyle = 'rgba(22,14,6,0.9)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  makersPlate(ctx, DIAL.x, 13.5, 292.5, 66.5, 9);
  const well = ctx.createLinearGradient(0, 13, 0, 67);
  well.addColorStop(0, '#20170e');
  well.addColorStop(1, '#3a2b1a');
  ctx.fillStyle = well;
  ctx.fill();
  ctx.save();
  ctx.clip();
  grain(ctx, brassKit.image, 0.55);
  ctx.restore();
  ctx.strokeStyle = 'rgba(246,218,160,0.5)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // mostrador: aro torneado, anel esmaltado na cor da nação e a gravura da tropa sobre esmalte creme
  const { x, y, r } = DIAL;
  const ring = (radius: number, fill: string | CanvasGradient) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  ring(r + 1, 'rgba(18,11,5,0.95)');
  const outer = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  outer.addColorStop(0, '#f3d79b');
  outer.addColorStop(0.35, '#b48a4c');
  outer.addColorStop(0.7, '#6b4d28');
  outer.addColorStop(1, '#a37c43');
  ring(r, outer);
  const inner = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  inner.addColorStop(0, '#5a4020');
  inner.addColorStop(1, '#e9ca8b');
  ring(r - 4, inner);
  ring(r - 5.4, info.color);
  ring(r - 9, '#2a1d10');
  const face = ctx.createRadialGradient(x - 7, y - 9, 3, x, y, r - 9);
  face.addColorStop(0, '#f4ead0');
  face.addColorStop(0.75, '#e2d2ac');
  face.addColorStop(1, '#b59f74');
  ring(r - 9.8, face);
  if (info.icon) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r - 10, 0, Math.PI * 2);
    ctx.clip();
    const s = (r - 9) * 1.92;
    ctx.drawImage(tinted(info.icon, '#a8825a'), x - s / 2, y - s / 2, s, s);
    ctx.restore();
  }
  // reflexo do vidro
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r - 12.5, Math.PI * 1.08, Math.PI * 1.42);
  ctx.stroke();
  ctx.lineCap = 'butt';

  // nome em latão
  ctx.textBaseline = 'alphabetic';
  fit(ctx, info.name, (px) => `700 ${px}px ${SLAB}`, 17, 10, 184);
  engraved(ctx, info.name, 85, 31.5, '#efcf93', 'rgba(0,0,0,0.7)');
  screw(ctx, 281, 25, 3.1, 0.6, '#f0d294', '#6b4d28');

  // tubo de vidro: soquetes de latão nas pontas e o vidro vazio (o líquido é do shader)
  const mid = (bar.y0 + bar.y1) / 2;
  const cap = (cx: number) => {
    ctx.beginPath();
    ctx.roundRect(cx - 4, bar.y0 - 2.6, 8, bar.y1 - bar.y0 + 5.2, 1.6);
    ctx.fillStyle = brassFill(ctx, bar.y0 - 2.6, bar.y1 + 2.6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,10,4,0.9)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = 'rgba(16,10,4,0.45)';
    ctx.fillRect(cx - 0.5, bar.y0 - 1.6, 1, bar.y1 - bar.y0 + 3.2);
  };
  ctx.fillStyle = 'rgba(8,6,4,0.75)';
  ctx.fillRect(bar.x0 - 2, bar.y0 - 1.4, bar.x1 - bar.x0 + 4, bar.y1 - bar.y0 + 2.8);
  cap(bar.x0 - 3.4);
  cap(bar.x1 + 3.4);

  // plaqueta esmaltada do número
  ctx.beginPath();
  ctx.roundRect(226, mid - 10, 61, 20, 2.5);
  const enamel = ctx.createLinearGradient(0, mid - 10, 0, mid + 10);
  enamel.addColorStop(0, '#f6eed8');
  enamel.addColorStop(1, '#d8c79f');
  ctx.fillStyle = enamel;
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,10,4,0.95)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // lascas no esmalte, onde o ferro aparece
  ctx.fillStyle = '#4a2f1c';
  for (const [cx, cy, cr] of [
    [227.4, mid + 8.6, 1.7],
    [285.8, mid - 8.4, 1.3],
    [231, mid + 9.6, 0.8],
  ] as const) {
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBrass(ctx: Ctx, scale: number, info: PlateInfo, shown: number): void {
  brassStill.put(ctx, `${info.name}|${info.color}|${info.icon ? 1 : 0}|${brassKit.ready() ? 1 : 0}|${iconKey(info.icon)}`, (c) => paintBrass(c, scale, info));
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const num = `${shown} / ${Math.ceil(info.maxHp)}`;
  fit(ctx, num, (px) => `700 ${px}px ${SLAB}`, 12.5, 8, 55);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#2b1c10';
  ctx.fillText(num, 256.5, 51.9);
  ctx.textAlign = 'left';
}

/** Líquido no vidro: cilindro com reflexo, menisco que balança no golpe, bolhas e o filme do que escorreu. */
const brassFragment = /* glsl */ `
  ${head}
  void main() {
    vec4 base = texture2D(uTex, vUv);
    vec3 col = base.rgb;
    float a = base.a;
    vec2 bp = (vUv - uBar.xy) / (uBar.zw - uBar.xy);
    if (bp.x > -0.02 && bp.x < 1.02 && bp.y > -0.1 && bp.y < 1.1) {
      vec2 p = (bp - 0.5) * uBarPx;
      float d = sdRound(p, uBarPx * 0.5, 2.0);
      float aa = fwidth(d) + 1e-4;
      float glass = 1.0 - smoothstep(-aa, aa, d);
      float v = p.y / (uBarPx.y * 0.5);
      float tube = sqrt(max(0.0, 1.0 - v * v * 0.94));
      float px = bp.x * uBarPx.x;
      // superfície do líquido: côncava em repouso, inclinada e trêmula logo depois do golpe
      float slosh = uPulse * (sin(uTime * 19.0) * v * 5.0 + sin(uTime * 31.0 + v * 3.0) * 1.4);
      float level = uFill * uBarPx.x - 1.8 * (1.0 - v * v) + slosh * step(0.001, uFill) * step(uFill, 0.999);
      float wet = (1.0 - smoothstep(level - 0.8, level + 0.8, px)) * step(0.0005, uFill);
      wet = mix(wet, 1.0, step(0.9995, uFill));
      // vidro vazio
      vec3 c = vec3(0.016, 0.013, 0.009) + vec3(0.05, 0.043, 0.032) * tube * tube;
      // filme que escorre no trecho perdido
      float film = smoothstep(level - 0.8, level + 0.8, px) * (1.0 - smoothstep(uTrail * uBarPx.x - 1.0, uTrail * uBarPx.x + 1.0, px)) * uTrailA;
      float run = 0.62 + 0.38 * sin(px * 1.9 + sin(px * 0.7) * 2.0);
      c = mix(c, mix(uColor, uChip, 0.55), film * run * smoothstep(1.0, -0.9, v * (0.4 + run)));
      // líquido: fundo nas bordas do tubo, aceso no meio
      vec3 liq = uColor * (0.12 + 0.95 * tube * tube) * (0.86 + 0.14 * v) + uColor * uPulse * 0.2;
      liq += uColor * 0.35 * exp(-abs(px - level) / 2.2);
      // bolhas do golpe, subindo perto da superfície
      for (int i = 0; i < 4; i++) {
        float k = float(i);
        float t = fract(uTime * (0.9 + 0.23 * k) + k * 0.37);
        vec2 q = vec2(px - level + 7.0 + k * 9.0 + sin(uTime * 6.0 + k) * 1.2, p.y - mix(-0.5, 0.42, t) * uBarPx.y);
        float b = length(q) - (0.9 + 0.35 * k);
        liq += vec3(0.55, 0.55, 0.45) * (1.0 - smoothstep(0.0, 0.9, abs(b))) * uPulse;
      }
      c = mix(c, liq, wet);
      // escala gravada no vidro: traço longo a cada quarto, curto a cada vigésimo
      float t20 = abs(fract(bp.x * 20.0 + 0.5) - 0.5) / 20.0 * uBarPx.x;
      float t4 = abs(fract(bp.x * 4.0 + 0.5) - 0.5) / 4.0 * uBarPx.x;
      float mark = max((1.0 - smoothstep(0.2, 0.85, t20)) * step(0.62, v), (1.0 - smoothstep(0.3, 0.95, t4)) * step(0.05, v));
      mark *= step(0.02, bp.x) * step(bp.x, 0.98);
      c = mix(c, vec3(0.93, 0.88, 0.74), mark * 0.62);
      // reflexos do vidro
      c += vec3(0.62, 0.6, 0.52) * smoothstep(0.2, 0.0, abs(v - 0.46)) * 0.42;
      c += vec3(0.3, 0.27, 0.2) * smoothstep(0.12, 0.0, abs(v + 0.72)) * 0.4;
      col = mix(col, c, glass);
      a = max(a, glass);
    }
    gl_FragColor = vec4(col, a * uAlpha);
    #include <colorspace_fragment>
  }
`;

const LIQ_HIGH = new THREE.Color('#7ba32a');
const LIQ_MID = new THREE.Color('#d08a22');
const LIQ_LOW = new THREE.Color('#c23722');
const LAMP_HIGH = new THREE.Color('#a9df4e');
const LAMP_MID = new THREE.Color('#ffb13b');
const LAMP_LOW = new THREE.Color('#ff4a2c');

const ramp = (high: THREE.Color, mid: THREE.Color, low: THREE.Color) => (f: number, out: THREE.Color) =>
  f >= 0.6 ? out.copy(mid).lerp(high, Math.min(1, (f - 0.6) / 0.25)) : f >= 0.3 ? out.copy(low).lerp(mid, (f - 0.3) / 0.3) : out.copy(low);

export const BRASS_SKIN: PlateSkin = {
  ...BRASS,
  draw: drawBrass,
  fragment: brassFragment,
  chip: '#cdb98a',
  color: ramp(LIQ_HIGH, LIQ_MID, LIQ_LOW),
  ready: () => brassKit.ready(),
};

// ------------------------------------------------------------------ 1939

const STEEL = { w: W, h: 100, tip: { x: 158, y: 97 }, bar: { x0: 88, y0: 41, x1: 216, y1: 57 } };
/** Janelas acesas da barra. */
const LAMPS = 12;
const steelKit = new Kit('400 20px "League Gothic"', '/epoca/aco-tecla.webp');
const steelStill = new Still();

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

function chamfer(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, c: number): void {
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

function paintSteel(ctx: Ctx, scale: number, info: PlateInfo): void {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const { bar, tip } = STEEL;
  // agulha de instrumento: haste preta e ponta com tinta luminosa
  ctx.beginPath();
  ctx.moveTo(tip.x - 2.6, 68);
  ctx.lineTo(tip.x + 2.6, 68);
  ctx.lineTo(tip.x + 2.6, 77);
  ctx.lineTo(tip.x + 7.4, 81);
  ctx.lineTo(tip.x, tip.y - 0.5);
  ctx.lineTo(tip.x - 7.4, 81);
  ctx.lineTo(tip.x - 2.6, 77);
  ctx.closePath();
  ctx.fillStyle = '#121314';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(tip.x - 4.4, 82);
  ctx.lineTo(tip.x + 4.4, 82);
  ctx.lineTo(tip.x, tip.y - 4);
  ctx.closePath();
  ctx.fillStyle = '#e4e7bb';
  ctx.fill();
  ctx.fillRect(tip.x - 0.8, 73, 1.6, 7);

  // painel pintado de cinza de campanha, gasto nas quinas até o aço
  chamfer(ctx, 3, 8, 297, 72, 6);
  const paint = ctx.createLinearGradient(0, 8, 0, 72);
  paint.addColorStop(0, '#6a7069');
  paint.addColorStop(0.12, '#545a54');
  paint.addColorStop(1, '#383d3a');
  ctx.fillStyle = paint;
  ctx.fill();
  ctx.save();
  ctx.clip();
  grain(ctx, steelKit.image, 1);
  // lascas onde a mão e o joelho batem: quase todas perto das quinas, e cada uma do seu tamanho
  ctx.fillStyle = 'rgba(196,202,200,0.7)';
  for (const [cx, cy, rx, ry, turn] of CHIPS) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, turn, 0, Math.PI * 2);
    ctx.fill();
  }
  // luz de cima na quina dobrada
  ctx.fillStyle = 'rgba(226,232,228,0.28)';
  ctx.fillRect(3, 8.6, 294, 1.1);
  ctx.restore();
  chamfer(ctx, 3, 8, 297, 72, 6);
  ctx.strokeStyle = 'rgba(10,11,12,0.95)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // janela do retrato: aro preto, fundo escuro e a silhueta clara; a faixa da nação é tinta no aro
  ctx.beginPath();
  ctx.roundRect(11, 13, 66, 54, 5);
  ctx.fillStyle = '#17191a';
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,196,196,0.35)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = info.color;
  ctx.fillRect(17, 61.4, 54, 3.4);
  ctx.beginPath();
  ctx.roundRect(15, 16.5, 58, 43, 3);
  const glass = ctx.createLinearGradient(0, 16, 0, 60);
  glass.addColorStop(0, '#070909');
  glass.addColorStop(1, '#1b2220');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // retículo discreto, de visor
  ctx.strokeStyle = 'rgba(190,214,150,0.16)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let i = 1; i < 6; i++) {
    ctx.moveTo(15 + (58 / 6) * i, 55);
    ctx.lineTo(15 + (58 / 6) * i, i === 3 ? 48 : 60);
  }
  ctx.moveTo(15, 55);
  ctx.lineTo(73, 55);
  ctx.stroke();
  if (info.icon) ctx.drawImage(tinted(info.icon, '#eef2d6'), 16, 9.5, 56, 56);
  const shine = ctx.createLinearGradient(15, 16, 45, 60);
  shine.addColorStop(0, 'rgba(255,255,255,0.16)');
  shine.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.fillRect(15, 16, 58, 44);
  ctx.restore();

  // letreiro preto gravado em branco, preso por dois parafusos
  const name = info.name.toUpperCase();
  ctx.beginPath();
  ctx.roundRect(83, 13.5, 207, 20.5, 1.5);
  ctx.fillStyle = '#131415';
  ctx.fill();
  ctx.strokeStyle = 'rgba(200,205,204,0.3)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  screw(ctx, 88.5, 23.8, 2.3, 1.1, '#c9cdcc', '#5d6261');
  screw(ctx, 284.5, 23.8, 2.3, -0.4, '#c9cdcc', '#5d6261');
  ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0.8px';
  fit(ctx, name, (px) => `400 ${px}px ${GOTHIC}`, 20, 11, 180);
  ctx.fillStyle = '#e9e6d8';
  ctx.fillText(name, 95, 30.8);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  // calha das lâmpadas
  ctx.beginPath();
  ctx.roundRect(bar.x0 - 4, bar.y0 - 3, bar.x1 - bar.x0 + 8, bar.y1 - bar.y0 + 6, 2);
  ctx.fillStyle = '#0b0c0d';
  ctx.fill();
  ctx.strokeStyle = 'rgba(205,210,208,0.28)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

/** Contador de tambores: cada algarismo na própria roda, com a sombra do cilindro; a vida máxima vai pintada ao lado. */
function drawSteel(ctx: Ctx, scale: number, info: PlateInfo, shown: number): void {
  steelStill.put(ctx, `${info.name}|${info.color}|${steelKit.ready() ? 1 : 0}|${iconKey(info.icon)}`, (c) => paintSteel(c, scale, info));
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const max = String(Math.ceil(info.maxHp));
  const text = String(shown).padStart(max.length, '0');
  const cell = max.length > 3 ? 8.6 : 10.4;
  const x0 = 226;
  const y0 = 39;
  const h = 20;
  ctx.fillStyle = '#0b0c0d';
  ctx.fillRect(x0 - 1.5, y0 - 1.2, cell * text.length + 3, h + 2.4);
  ctx.font = `400 18px ${GOTHIC}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const drum = ctx.createLinearGradient(0, y0, 0, y0 + h);
  drum.addColorStop(0, '#060707');
  drum.addColorStop(0.45, '#34383a');
  drum.addColorStop(1, '#070808');
  const lead = text.length - String(shown).length;
  for (let i = 0; i < text.length; i++) {
    const x = x0 + i * cell;
    ctx.fillStyle = drum;
    ctx.fillRect(x + 0.4, y0, cell - 0.8, h);
    // zeros à esquerda existem no tambor, mas apagados: o número se lê limpo
    ctx.fillStyle = i < lead ? 'rgba(240,238,224,0.2)' : '#f0eee0';
    ctx.fillText(text[i]!, x + cell / 2, y0 + 16.4);
  }
  const left = x0 + cell * text.length + 5;
  ctx.textAlign = 'left';
  fit(ctx, `/${max}`, (px) => `400 ${px}px ${GOTHIC}`, 15, 9, 291 - left);
  engraved(ctx, `/${max}`, left, y0 + 15.4, '#dcdccb', 'rgba(0,0,0,0.6)');
}

/** Doze janelas de vidro: a última acesa enfraquece aos poucos; as perdidas queimam e apagam. */
const steelFragment = /* glsl */ `
  ${head}
  void main() {
    vec4 base = texture2D(uTex, vUv);
    vec3 col = base.rgb;
    float a = base.a;
    vec2 bp = (vUv - uBar.xy) / (uBar.zw - uBar.xy);
    if (bp.x > 0.0 && bp.x < 1.0 && bp.y > 0.0 && bp.y < 1.0) {
      float n = ${LAMPS}.0;
      float i = floor(bp.x * n);
      vec2 size = vec2(uBarPx.x / n, uBarPx.y);
      vec2 p = vec2((fract(bp.x * n) - 0.5) * size.x, (bp.y - 0.5) * size.y);
      float d = sdRound(p, size * 0.5 - vec2(0.75, 0.2), 1.3);
      float aa = fwidth(p.y) + 1e-4;
      float win = 1.0 - smoothstep(-aa, aa, d);
      float on = clamp(uFill * n - i, 0.0, 1.0);
      on = on > 0.0 ? 0.3 + 0.7 * on : 0.0;
      float was = clamp(uTrail * n - i, 0.0, 1.0) * uTrailA * (1.0 - on);
      // tremida elétrica no golpe
      float jit = fract(sin(dot(vec2(i, floor(uTime * 28.0)), vec2(12.99, 78.23))) * 43758.5);
      on *= 1.0 - uPulse * 0.55 * jit;
      vec2 q = p / (size * 0.5);
      float glow = exp(-dot(q * vec2(0.75, 0.95), q * vec2(0.75, 0.95)) * 0.95);
      // vidro apagado, com o reflexo de cima e a cor ainda visível de leve
      vec3 c = vec3(0.012, 0.014, 0.013) + uColor * 0.014;
      c += uColor * on * (0.34 + 0.86 * glow) + vec3(0.9, 0.9, 0.7) * on * pow(glow, 6.0) * 0.26;
      c += uChip * was * (0.35 + 0.95 * glow);
      c += vec3(0.05) * smoothstep(0.35, 0.85, q.y) * (1.0 - smoothstep(0.85, 1.0, q.y));
      col = mix(col, c, win);
      a = max(a, win);
    }
    gl_FragColor = vec4(col, a * uAlpha);
    #include <colorspace_fragment>
  }
`;

export const STEEL_SKIN: PlateSkin = {
  ...STEEL,
  draw: drawSteel,
  fragment: steelFragment,
  chip: '#ff7a24',
  color: ramp(LAMP_HIGH, LAMP_MID, LAMP_LOW),
  ready: () => steelKit.ready(),
};

const iconIds = new WeakMap<HTMLCanvasElement, number>();
let nextIcon = 1;
/** Duas tropas diferentes podem ter o mesmo nome e cor: o retrato entra na chave do quadro guardado. */
function iconKey(icon: HTMLCanvasElement | null): number {
  if (!icon) return 0;
  let id = iconIds.get(icon);
  if (!id) iconIds.set(icon, (id = nextIcon++));
  return id;
}
