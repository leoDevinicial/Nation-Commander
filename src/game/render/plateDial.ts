import { BRASS_SKIN, brassKit, STEEL_SKIN, steelKit } from './plateEpoch.ts';
import {
  brassFill,
  engraved,
  fit,
  GOTHIC,
  grain,
  head,
  iconKey,
  LAMP_HIGH,
  LAMP_LOW,
  LAMP_MID,
  LIQ_HIGH,
  LIQ_LOW,
  LIQ_MID,
  luminousArrow,
  plumbBob,
  ramp,
  screw,
  SLAB,
  steelPanel,
  Still,
  tinted,
  W,
  type Ctx,
} from './plateKit.ts';
import type { PlateInfo, PlateSkin } from './UnitPlate.ts';

/**
 * Placa dos veículos e navios da Grande Guerra (27/12, pedido do responsável): um velocímetro antigo. O ponteiro marca a
 * vida de 0 a 100, a faixa em volta segue a cor da vida e o número fica num hodômetro de tambores.
 * - 1914: chapa de blindagem rebitada, mostrador esmaltado com aro de latão e ponteiro de aço azulado.
 * - 1939: painel de tanque, mostrador preto com tinta luminosa e uma lâmpada vermelha que pisca com a vida baixa.
 * No golpe o ponteiro treme e cai; um segundo ponteiro, fino, marca por um instante onde a vida estava. Parado, ele vibra
 * de leve com o motor. As tropas a pé seguem nas placas de `plateEpoch.ts`.
 */

const H = 118;
const DIAL = { x: 50, y: 53, r: 48, face: 41.5 };
const TIP = { x: 158, y: 115 };
/** Para a placa redonda, a "barra" é o quadrado do mostrador. */
const FACE = { x0: DIAL.x - DIAL.face, y0: DIAL.y - DIAL.face, x1: DIAL.x + DIAL.face, y1: DIAL.y + DIAL.face };
/** O ponteiro anda 270°, da esquerda de baixo à direita de baixo. */
const SWEEP = Math.PI * 1.5;
/** Ângulo no canvas (0 = direita, horário) para uma fração da vida. */
const at = (f: number) => Math.PI * 0.75 + SWEEP * f;

function disc(ctx: Ctx, r: number, fill: string | CanvasGradient): void {
  ctx.beginPath();
  ctx.arc(DIAL.x, DIAL.y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function sheen(ctx: Ctx, r: number, stops: readonly (readonly [number, string])[]): CanvasGradient {
  const g = ctx.createLinearGradient(DIAL.x - r, DIAL.y - r, DIAL.x + r, DIAL.y + r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** Trilha da faixa, traços a cada 5 e números a cada 20. */
function scaleMarks(ctx: Ctx, ink: string, track: string, font: (px: number) => string, px: number): void {
  const { x, y, face } = DIAL;
  ctx.beginPath();
  ctx.arc(x, y, face * 0.865, at(0), at(1));
  ctx.strokeStyle = track;
  ctx.lineWidth = face * 0.13;
  ctx.stroke();
  ctx.strokeStyle = ink;
  for (let i = 0; i <= 20; i++) {
    const a = at(i / 20);
    const long = i % 2 === 0;
    const r1 = face * 0.775;
    const r0 = r1 - (long ? 4.6 : 2.4);
    ctx.lineWidth = long ? 1.3 : 0.7;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.fillStyle = ink;
  ctx.font = font(px);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= 5; i++) {
    const a = at(i / 5);
    ctx.fillText(String(i * 20), x + Math.cos(a) * face * 0.53, y + Math.sin(a) * face * 0.53 + 0.6);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/** Rebite de cabeça redonda. */
function rivet(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x + 0.5, y + 0.8, r + 0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.5, 0.2, x, y, r);
  g.addColorStop(0, '#b9ad97');
  g.addColorStop(0.5, '#6f6657');
  g.addColorStop(1, '#38332b');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
}

type Box = { x: number; y: number; w: number; h: number };
const boxes = new WeakMap<HTMLCanvasElement, Box>();
/** Onde o desenho começa e termina dentro do ícone: veículo alto ou comprido cabe inteiro na janela. */
function boundsOf(icon: HTMLCanvasElement): Box {
  const hit = boxes.get(icon);
  if (hit) return hit;
  const { width, height } = icon;
  const a = icon.getContext('2d')!.getImageData(0, 0, width, height).data;
  let x0 = width;
  let y0 = height;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (a[(y * width + x) * 4 + 3]! > 24) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x + 1);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y + 1);
      }
  const box = x1 > x0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: width, h: height };
  boxes.set(icon, box);
  return box;
}

/** Janela do retrato do veículo, de lado. */
function portrait(ctx: Ctx, icon: HTMLCanvasElement | null, ink: string, fill: CanvasGradient): void {
  ctx.beginPath();
  ctx.roundRect(106, 46, 66, 33, 2.5);
  ctx.fillStyle = fill;
  ctx.fill();
  if (!icon) return;
  ctx.save();
  ctx.clip();
  const b = boundsOf(icon);
  const k = Math.min(60 / b.w, 27 / b.h);
  ctx.drawImage(tinted(icon, ink), b.x, b.y, b.w, b.h, 139 - (b.w * k) / 2, 61.5 - (b.h * k) / 2, b.w * k, b.h * k);
  ctx.restore();
}

type Drums = { cell: number; x: number; y: number; h: number; font: string; ink: string; faint: string; edge: string; mid: string; base: number };

/** Hodômetro: um algarismo por roda, com a sombra do cilindro; os zeros à esquerda ficam apagados. */
function odometer(ctx: Ctx, shown: number, max: string, d: Drums): number {
  const text = String(shown).padStart(max.length, '0');
  const lead = text.length - String(shown).length;
  const g = ctx.createLinearGradient(0, d.y, 0, d.y + d.h);
  g.addColorStop(0, d.edge);
  g.addColorStop(0.45, d.mid);
  g.addColorStop(1, d.edge);
  ctx.font = d.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (let i = 0; i < text.length; i++) {
    const x = d.x + i * d.cell;
    ctx.fillStyle = g;
    ctx.fillRect(x + 0.45, d.y, d.cell - 0.9, d.h);
    ctx.fillStyle = i < lead ? d.faint : d.ink;
    ctx.fillText(text[i]!, x + d.cell / 2, d.y + d.base);
  }
  ctx.textAlign = 'left';
  return d.x + d.cell * text.length;
}

/** Largura de cada roda: vidas de quatro algarismos (navios) cabem na mesma janela. */
const cellOf = (max: string) => (max.length > 3 ? 13 : 15);

// ------------------------------------------------------------------ 1914

const ironStill = new Still();

function paintIron(ctx: Ctx, scale: number, info: PlateInfo): void {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  plumbBob(ctx, TIP.x, TIP.y);
  // chapa de blindagem pintada, com a fila de rebites
  const plate = () => {
    ctx.beginPath();
    ctx.roundRect(DIAL.x, 15, 247, 71, 3);
  };
  plate();
  const iron = ctx.createLinearGradient(0, 15, 0, 86);
  iron.addColorStop(0, '#6d6149');
  iron.addColorStop(0.1, '#574d39');
  iron.addColorStop(1, '#352f23');
  ctx.fillStyle = iron;
  ctx.fill();
  ctx.save();
  ctx.clip();
  grain(ctx, brassKit.image, 1);
  // ferrugem escorrendo de dois rebites
  for (const [x, len] of [
    [214, 9],
    [291.5, 13],
  ] as const) {
    const rust = ctx.createLinearGradient(0, 20, 0, 20 + len);
    rust.addColorStop(0, 'rgba(122,58,22,0.75)');
    rust.addColorStop(1, 'rgba(122,58,22,0)');
    ctx.fillStyle = rust;
    ctx.fillRect(x - 1.1, 20, 2.2, len);
  }
  ctx.fillStyle = 'rgba(255,240,206,0.22)';
  ctx.fillRect(DIAL.x, 15.6, 247, 1);
  ctx.restore();
  plate();
  ctx.strokeStyle = 'rgba(16,12,7,0.95)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const x = 98 + i * 38.7;
    if (i > 0) rivet(ctx, x, 19.6, 1.8);
    if (i > 0) rivet(ctx, x, 82, 1.8);
  }

  // nome
  fit(ctx, info.name, (px) => `700 ${px}px ${SLAB}`, 17, 10, 184);
  engraved(ctx, info.name, 106, 39.5, '#f2d79f', 'rgba(0,0,0,0.75)');

  // retrato esmaltado e a janela do hodômetro, os dois com aro de latão
  ctx.beginPath();
  ctx.roundRect(104, 44, 70, 37, 3.5);
  ctx.fillStyle = brassFill(ctx, 44, 81);
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,10,4,0.9)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const enamel = ctx.createLinearGradient(0, 46, 0, 79);
  enamel.addColorStop(0, '#f3e9cf');
  enamel.addColorStop(1, '#cbb78b');
  portrait(ctx, info.icon, '#a8825a', enamel);
  const cells = String(Math.ceil(info.maxHp));
  ctx.beginPath();
  ctx.roundRect(180, 49, cellOf(cells) * cells.length + 6, 27, 2.5);
  ctx.fillStyle = brassFill(ctx, 49, 76);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#120d08';
  ctx.fillRect(182, 51, cellOf(cells) * cells.length + 2, 23);

  // mostrador: aro torneado, anel esmaltado na cor da nação, esmalte creme com fio de rachadura
  disc(ctx, DIAL.r + 1, 'rgba(18,11,5,0.95)');
  disc(ctx, DIAL.r, sheen(ctx, DIAL.r, [[0, '#f6dba0'], [0.35, '#b48a4c'], [0.7, '#664924'], [1, '#a98246']]));
  disc(ctx, DIAL.r - 2.6, info.color);
  disc(ctx, DIAL.r - 5.4, sheen(ctx, DIAL.r, [[0, '#4d3719'], [1, '#e9ca8b']]));
  const face = ctx.createRadialGradient(DIAL.x - 9, DIAL.y - 12, 4, DIAL.x, DIAL.y, DIAL.face);
  face.addColorStop(0, '#f7eed6');
  face.addColorStop(0.7, '#e8dab8');
  face.addColorStop(1, '#bda77b');
  disc(ctx, DIAL.face, face);
  ctx.strokeStyle = 'rgba(92,70,40,0.35)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(DIAL.x + 8, DIAL.y + 40);
  ctx.lineTo(DIAL.x + 11, DIAL.y + 27);
  ctx.lineTo(DIAL.x + 7, DIAL.y + 19);
  ctx.stroke();
  scaleMarks(ctx, '#24190e', 'rgba(86,68,42,0.34)', (px) => `700 ${px}px ${SLAB}`, 8.6);
  screw(ctx, DIAL.x - 6, DIAL.y + 33, 1.7, 0.5, '#e7c88a', '#6b4d28');
  screw(ctx, DIAL.x + 6, DIAL.y + 33, 1.7, 1.9, '#e7c88a', '#6b4d28');
}

function drawIron(ctx: Ctx, scale: number, info: PlateInfo, shown: number): void {
  const max = String(Math.ceil(info.maxHp));
  ironStill.put(ctx, `${info.name}|${info.color}|${max.length}|${brassKit.ready() ? 1 : 0}|${iconKey(info.icon)}`, (c) => paintIron(c, scale, info));
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const cell = cellOf(max);
  const end = odometer(ctx, shown, max, { cell, x: 183, y: 51.5, h: 22, font: `700 ${cell + 1.5}px ${SLAB}`, ink: '#24170c', faint: 'rgba(36,23,12,0.22)', edge: '#8d7a56', mid: '#f7efd9', base: 16.6 });
  fit(ctx, `/${max}`, (px) => `700 ${px}px ${SLAB}`, 13, 8, 291 - end - 6);
  engraved(ctx, `/${max}`, end + 6, 68.5, '#e9d3a4', 'rgba(0,0,0,0.7)');
}

// ------------------------------------------------------------------ 1939

const tankStill = new Still();

function paintTank(ctx: Ctx, scale: number, info: PlateInfo): void {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  luminousArrow(ctx, TIP.x, TIP.y);
  steelPanel(ctx, 30, 15, 297, 86, steelKit.image);
  // letreiro gravado
  const name = info.name.toUpperCase();
  ctx.beginPath();
  ctx.roundRect(104, 20.5, 187, 20.5, 1.5);
  ctx.fillStyle = '#131415';
  ctx.fill();
  ctx.strokeStyle = 'rgba(200,205,204,0.3)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  screw(ctx, 109.5, 30.8, 2.3, 0.9, '#c9cdcc', '#5d6261');
  screw(ctx, 285.5, 30.8, 2.3, -0.3, '#c9cdcc', '#5d6261');
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0.8px';
  fit(ctx, name, (px) => `400 ${px}px ${GOTHIC}`, 20, 11, 162);
  ctx.fillStyle = '#e9e6d8';
  ctx.fillText(name, 116, 37.8);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  // retrato no visor, com a faixa da nação embaixo
  ctx.beginPath();
  ctx.roundRect(104, 44, 70, 37, 3.5);
  ctx.fillStyle = '#121414';
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,196,196,0.35)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  const glass = ctx.createLinearGradient(0, 46, 0, 79);
  glass.addColorStop(0, '#070909');
  glass.addColorStop(1, '#1d2422');
  portrait(ctx, info.icon, '#eef2d6', glass);
  ctx.fillStyle = info.color;
  ctx.fillRect(108, 76, 62, 3);
  // calha do hodômetro
  const cells = String(Math.ceil(info.maxHp));
  ctx.beginPath();
  ctx.roundRect(180, 49, cellOf(cells) * cells.length + 6, 27, 2);
  ctx.fillStyle = '#0a0b0c';
  ctx.fill();
  ctx.strokeStyle = 'rgba(205,210,208,0.4)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // mostrador: flange preta com quatro parafusos, aro de aço e face preta fosca
  disc(ctx, DIAL.r + 1, 'rgba(6,7,8,0.95)');
  disc(ctx, DIAL.r, sheen(ctx, DIAL.r, [[0, '#4b5052'], [0.4, '#1d1f20'], [1, '#2f3334']]));
  for (const a of [0.25, 0.75, 1.25, 1.75]) screw(ctx, DIAL.x + Math.cos(a * Math.PI) * 45, DIAL.y + Math.sin(a * Math.PI) * 45, 1.9, a * 5, '#c4c9c8', '#5a5f5e');
  disc(ctx, DIAL.r - 5.2, sheen(ctx, DIAL.r, [[0, '#2a2d2e'], [0.5, '#9ba19f'], [1, '#d7dcd8']]));
  const face = ctx.createRadialGradient(DIAL.x, DIAL.y - 6, 4, DIAL.x, DIAL.y, DIAL.face);
  face.addColorStop(0, '#1c1f1f');
  face.addColorStop(1, '#090a0a');
  disc(ctx, DIAL.face, face);
  scaleMarks(ctx, '#dfe6b4', 'rgba(210,220,190,0.13)', (px) => `400 ${px}px ${GOTHIC}`, 11.5);
}

function drawTank(ctx: Ctx, scale: number, info: PlateInfo, shown: number): void {
  const max = String(Math.ceil(info.maxHp));
  tankStill.put(ctx, `${info.name}|${info.color}|${max.length}|${steelKit.ready() ? 1 : 0}|${iconKey(info.icon)}`, (c) => paintTank(c, scale, info));
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const cell = cellOf(max);
  const end = odometer(ctx, shown, max, { cell, x: 183, y: 51.5, h: 22, font: `400 22px ${GOTHIC}`, ink: '#f0eee0', faint: 'rgba(240,238,224,0.2)', edge: '#050606', mid: '#373b3d', base: 18.8 });
  fit(ctx, `/${max}`, (px) => `400 ${px}px ${GOTHIC}`, 17, 10, 291 - end - 6);
  engraved(ctx, `/${max}`, end + 6, 69, '#dcdccb', 'rgba(0,0,0,0.6)');
}

/** Faixa da vida, ponteiro com sombra, ponteiro do golpe, vidro e (em 1939) a lâmpada de aviso. */
const dialFragment = (radium: boolean) => /* glsl */ `
  ${head}
  float hand(vec2 p, float f, float tip, float tail, float wide) {
    float a = (f - 0.5) * ${SWEEP.toFixed(5)};
    vec2 dir = vec2(sin(a), cos(a));
    float along = dot(p, dir);
    float side = abs(dot(p, vec2(dir.y, -dir.x)));
    float w = wide * (along > 0.0 ? mix(1.0, 0.22, along / tip) : 1.35);
    return max(side - w, max(along - tip, -tail - along));
  }
  void main() {
    vec4 base = texture2D(uTex, vUv);
    vec3 col = base.rgb;
    vec2 bp = (vUv - uBar.xy) / (uBar.zw - uBar.xy);
    vec2 p = (bp - 0.5) * 2.0;
    float r = length(p);
    if (r < 1.0) {
      float px = 2.0 / uBarPx.x;
      // tremor: o motor em marcha lenta e o tranco do golpe
      float fill = uFill + (sin(uTime * 41.0) * 0.0022 + sin(uTime * 27.0) * 0.0016) * step(0.001, uFill) + sin(uTime * 34.0) * uPulse * 0.028;
      fill = clamp(fill, -0.01, 1.01);
      float f = atan(p.x, p.y) / ${SWEEP.toFixed(5)} + 0.5;
      float af = px / (r * ${SWEEP.toFixed(5)} + 1e-3);
      float ring = smoothstep(0.795, 0.795 + px, r) * (1.0 - smoothstep(0.93 - px, 0.93, r)) * step(0.0, f) * step(f, 1.0);
      float on = ring * (1.0 - smoothstep(uFill - af, uFill + af, f)) * step(0.0005, uFill);
      float lost = ring * smoothstep(uFill - af, uFill + af, f) * (1.0 - smoothstep(uTrail - af, uTrail + af, f)) * uTrailA;
      float bulge = 1.0 - pow(abs(r - 0.862) / 0.068, 2.0) * 0.4;
      col = mix(col, uChip, lost * 0.85);
      col = mix(col, ${radium ? 'uColor * bulge * 1.1 + uColor * uPulse * 0.25' : 'pow(uColor, vec3(1.25)) * bulge * 0.82'}, on);
      ${
        radium
          ? `col += uColor * 0.12 * exp(-abs(r - 0.78) * 14.0) * step(0.0, f) * (1.0 - smoothstep(uFill, uFill + 0.02, f)) * step(0.0005, uFill);
      // lâmpada de aviso: acende abaixo de 30% e pisca devagar
      float lr = length(p - vec2(0.0, -0.66));
      float low = (1.0 - smoothstep(0.28, 0.32, uFill)) * (0.62 + 0.38 * sin(uTime * 5.0));
      vec3 lens = mix(vec3(0.1, 0.012, 0.008), vec3(1.0, 0.13, 0.05), low) + vec3(0.5) * smoothstep(0.045, 0.0, length(p - vec2(-0.03, -0.63)));
      col = mix(col, vec3(0.3, 0.31, 0.3), 1.0 - smoothstep(0.13, 0.13 + px, lr));
      col = mix(col, lens, 1.0 - smoothstep(0.1, 0.1 + px, lr));
      col += vec3(0.9, 0.12, 0.04) * low * exp(-lr * lr * 26.0) * 0.4;`
          : ''
      }
      // sombra do ponteiro no fundo da caixa
      float sh = hand(p - vec2(0.035, -0.05), fill, 0.84, 0.24, 0.05);
      col *= 1.0 - 0.4 * (1.0 - smoothstep(-0.02, 0.05, sh));
      // ponteiro do golpe: fino, some com o rastro
      float gd = hand(p, max(uTrail, uFill), 0.9, 0.0, 0.026);
      col = mix(col, vec3(0.78, 0.09, 0.04), (1.0 - smoothstep(-px * 0.5, px * 0.5, gd)) * smoothstep(0.0, 0.25, uTrailA));
      float nd = hand(p, fill, 0.84, 0.24, 0.05);
      float needle = 1.0 - smoothstep(-px * 0.5, px * 0.5, nd);
      ${
        radium
          ? `vec3 steel = mix(vec3(0.02), vec3(0.83, 0.88, 0.55), 1.0 - smoothstep(-0.018, -0.004, nd));
      steel = mix(vec3(0.83, 0.88, 0.55), steel, 1.0 - smoothstep(0.55, 0.7, r));`
          : 'vec3 steel = mix(vec3(0.02, 0.03, 0.06), vec3(0.055, 0.1, 0.22), smoothstep(0.0, -0.03, nd));'
      }
      col = mix(col, steel, needle);
      // eixo
      float hub = 1.0 - smoothstep(0.125, 0.125 + px, r);
      vec3 cap = ${radium ? 'vec3(0.1, 0.105, 0.105)' : 'vec3(0.5, 0.34, 0.14)'} * (1.0 + 1.1 * dot(p, vec2(-3.6, 4.2)));
      col = mix(col, max(cap, vec3(0.01)), hub);
      // vidro: reflexo largo em cima e a borda mais funda
      float shine = smoothstep(0.96, 0.9, length(p - vec2(-0.04, 0.05))) * smoothstep(0.86, 1.0, length(p - vec2(0.12, -0.2)));
      col += vec3(${radium ? '0.075' : '0.1'}) * shine * step(0.0, p.y - p.x * 0.6);
      col *= 1.0 - 0.35 * smoothstep(0.93, 1.0, r);
    }
    gl_FragColor = vec4(col, base.a * uAlpha);
    #include <colorspace_fragment>
  }
`;

const common = { w: W, h: H, tip: TIP, bar: FACE };

export const DIAL_1914: PlateSkin = {
  ...common,
  draw: drawIron,
  fragment: dialFragment(false),
  chip: '#8a3a22',
  color: ramp(LIQ_HIGH, LIQ_MID, LIQ_LOW),
  ready: () => brassKit.ready(),
};

export const DIAL_1939: PlateSkin = {
  ...common,
  draw: drawTank,
  fragment: dialFragment(true),
  chip: '#ff7a24',
  color: ramp(LAMP_HIGH, LAMP_MID, LAMP_LOW),
  ready: () => steelKit.ready(),
};

/** Placa da Grande Guerra: velocímetro para veículos e navios, o instrumento da época para quem anda a pé. */
export const epochPlate = (war: number, vehicle: boolean): PlateSkin => (war === 1 ? (vehicle ? DIAL_1914 : BRASS_SKIN) : vehicle ? DIAL_1939 : STEEL_SKIN);
