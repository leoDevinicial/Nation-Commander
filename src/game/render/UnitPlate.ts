import * as THREE from 'three';
import type { HealthBar } from './HealthBar.ts';

/**
 * Placa da tropa (2.5.5, desenho do responsável pelo projeto): moldura grafite chanfrada com o ícone da tropa em
 * silhueta, o nome, a barra de vida e "vida / máxima", presa à tropa por um ponteiro. Tamanho fixo na tela (em px),
 * como um painel do HUD, e só para poucas tropas por vez (a do cursor e a seleção pequena; ver `GameRuntime.updatePlates`).
 *
 * O quadro estático (moldura, ícone, nome e números) é desenhado num canvas e só é refeito quando algo nele muda; a
 * barra anda no shader pela própria `HealthBar` da tropa (corre, rastro do golpe, pulso), que segue animando escondida.
 * Só visual: lê a vida do snapshot, nunca a regra.
 */

/** Medidas do desenho, em unidades lógicas do canvas. */
const W = 300;
const H = 98;
/** Ponta do ponteiro (fica sobre a tropa). */
const TIP = { x: 158, y: 95 };
/** Trilha da barra. */
const BAR = { x0: 88, y0: 38, x1: 226, y1: 56 };
/** Caixa do ícone. */
const ICON = { x: 18, y: 10, w: 62, h: 60 };

export type PlateInfo = {
  name: string;
  hp: number;
  maxHp: number;
  color: string;
  icon: HTMLCanvasElement | null;
};

/** Desenho de uma placa: medidas, quadro estático e a barra. O jogo normal usa o `CONSOLE_SKIN`; a Grande Guerra, os de `plateEpoch.ts`. */
export type PlateSkin = {
  w: number;
  h: number;
  tip: { x: number; y: number };
  bar: { x0: number; y0: number; x1: number; y1: number };
  draw: (ctx: CanvasRenderingContext2D, scale: number, info: PlateInfo, shown: number) => void;
  fragment: string;
  /** Cor do rastro do golpe. */
  chip: string;
  color: (f: number, out: THREE.Color) => THREE.Color;
  /** Fontes e imagens prontas (muda uma vez; a placa é refeita quando muda). */
  ready: () => boolean;
};

const vertexShader = /* glsl */ `
  uniform vec3 uAnchor;
  uniform vec2 uPx;
  uniform vec2 uView;
  uniform vec2 uTip;
  uniform float uLift;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 c = projectionMatrix * viewMatrix * vec4(uAnchor, 1.0);
    if (c.w <= 0.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vec2 local = (uv - uTip) * uPx + vec2(0.0, uLift);
    c.xy += local / uView * 2.0 * c.w;
    c.z = -c.w * 0.999;
    gl_Position = c;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uTex;
  uniform vec4 uBar;
  uniform vec2 uBarPx;
  uniform float uFill;
  uniform float uTrail;
  uniform float uTrailA;
  uniform float uPulse;
  uniform float uAlpha;
  uniform vec3 uColor;
  uniform vec3 uChip;
  varying vec2 vUv;
  float sdRound(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  void main() {
    vec4 base = texture2D(uTex, vUv);
    vec3 col = base.rgb;
    float a = base.a;
    vec2 bp = (vUv - uBar.xy) / (uBar.zw - uBar.xy);
    if (bp.x > -0.05 && bp.x < 1.05 && bp.y > -0.2 && bp.y < 1.2) {
      vec2 p = (bp - 0.5) * uBarPx;
      float d = sdRound(p, uBarPx * 0.5, 2.5);
      float aa = fwidth(d) + 1e-4;
      float inside = 1.0 - smoothstep(-aa, aa, d);
      float au = fwidth(bp.x) + 1e-4;
      float fillM = inside * (1.0 - smoothstep(uFill - au, uFill + au, bp.x)) * step(0.0005, uFill);
      float trailM = inside * smoothstep(uFill - au, uFill + au, bp.x) * (1.0 - smoothstep(uTrail - au, uTrail + au, bp.x)) * uTrailA;
      // preenchimento com volume: claro em cima, faixa de brilho, base mais funda e listras diagonais bem leves
      float vy = bp.y;
      vec3 fc = uColor * (0.62 + 0.5 * vy);
      fc += vec3(0.16) * smoothstep(0.55, 0.8, vy) * (1.0 - smoothstep(0.86, 1.0, vy));
      float stripe = step(0.5, fract((p.x - p.y) / 7.0));
      fc *= 1.0 - 0.06 * stripe;
      // ponta que anda e o pulso do golpe
      float edge = exp(-abs(bp.x - uFill) * uBarPx.x / 5.0);
      fc += uColor * edge * (0.18 + 0.5 * uPulse) + vec3(uPulse * 0.22);
      col = mix(col, uChip, trailM);
      col = mix(col, fc, fillM);
      a = max(a, max(fillM, trailM));
    }
    gl_FragColor = vec4(col, a * uAlpha);
    #include <colorspace_fragment>
  }
`;

const HP_HIGH = new THREE.Color('#7ed321');
const HP_MID = new THREE.Color('#e8b53a');
const HP_LOW = new THREE.Color('#e0503f');

/** Cor da barra pela fração: o verde-lima da placa, âmbar e vermelho, em gradiente contínuo. */
export function plateColor(f: number, out: THREE.Color): THREE.Color {
  if (f >= 0.6) return out.copy(HP_MID).lerp(HP_HIGH, Math.min(1, (f - 0.6) / 0.25));
  if (f >= 0.3) return out.copy(HP_LOW).lerp(HP_MID, (f - 0.3) / 0.3);
  return out.copy(HP_LOW);
}

/** Número mostrado: acompanha a barra enquanto ela corre e nunca mostra 0 numa tropa viva. */
export function plateNumber(fill: number, hp: number, maxHp: number): number {
  if (hp <= 0) return 0;
  const n = Math.ceil(fill * maxHp - 0.01);
  return Math.max(1, Math.min(Math.ceil(maxHp), n));
}

function path(ctx: CanvasRenderingContext2D, pts: number[][]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x!, y!) : ctx.moveTo(x!, y!)));
  ctx.closePath();
}

const OUTLINE = [
  [4, 40],
  [18, 8],
  [206, 8],
  [222, 30],
  [290, 30],
  [298, 38],
  [298, 58],
  [290, 66],
  [84, 66],
  [78, 72],
  [18, 72],
];

let fontsReady = typeof document === 'undefined' || !document.fonts;
if (!fontsReady) {
  // as placas são redesenhadas quando as duas fontes chegam (antes só a do nome era esperada, e o contador podia ficar
  // na fonte reserva até a vida mudar)
  void Promise.allSettled([document.fonts.load('italic 700 20px "Barlow Condensed"'), document.fonts.load('normal 600 17px "Barlow Semi Condensed"')]).finally(
    () => (fontsReady = true),
  );
}

/** Desenha o quadro estático da placa (tudo menos o preenchimento da barra). */
export function drawPlate(ctx: CanvasRenderingContext2D, scale: number, info: PlateInfo, shown: number): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.lineJoin = 'miter';
  // corpo: grafite translúcido com um brilho de vidro em cima
  path(ctx, OUTLINE);
  const body = ctx.createLinearGradient(0, 8, 0, 72);
  body.addColorStop(0, 'rgba(46,50,54,0.92)');
  body.addColorStop(0.45, 'rgba(24,26,29,0.9)');
  body.addColorStop(1, 'rgba(14,15,17,0.92)');
  ctx.fillStyle = body;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const sheen = ctx.createLinearGradient(0, 8, 120, 72);
  sheen.addColorStop(0, 'rgba(255,255,255,0.07)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);
  // caixa do ícone, um tom mais clara, e a divisa do cabeçalho
  path(ctx, [
    [4, 40],
    [18, 8],
    [80, 8],
    [80, 72],
    [18, 72],
  ]);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(214,220,226,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(80.5, 9);
  ctx.lineTo(80.5, 71);
  ctx.moveTo(81, 30.5);
  ctx.lineTo(221, 30.5);
  ctx.stroke();
  // faixa da cor da nação na base do ícone
  ctx.fillStyle = info.color;
  ctx.fillRect(20, 68.5, 58, 3);
  ctx.restore();
  // contorno claro, mais forte em cima
  path(ctx, OUTLINE);
  const rim = ctx.createLinearGradient(0, 8, 0, 72);
  rim.addColorStop(0, 'rgba(232,236,240,0.85)');
  rim.addColorStop(1, 'rgba(150,156,162,0.6)');
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // seta branca na ponta esquerda
  ctx.strokeStyle = 'rgba(240,242,244,0.9)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(12, 37);
  ctx.lineTo(9, 40);
  ctx.lineTo(12, 43);
  ctx.stroke();
  // ícone em silhueta, centrado na caixa
  if (info.icon) {
    const s = Math.min(ICON.w, ICON.h);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 1;
    ctx.drawImage(info.icon, ICON.x + (ICON.w - s) / 2, ICON.y + (ICON.h - s) / 2, s, s);
    ctx.restore();
  }
  // nome: condensada em itálico, caixa alta; encolhe para caber no cabeçalho
  const name = info.name.toUpperCase();
  let size = 20;
  ctx.font = `italic 700 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  while (size > 12 && ctx.measureText(name).width > 118) {
    size -= 1;
    ctx.font = `italic 700 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  }
  // 20/12: letra clara, mas sem acender (o branco puro estourava no brilho da tela)
  ctx.fillStyle = '#c3c8cd';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 2;
  ctx.fillText(name, 90, 26);
  ctx.shadowBlur = 0;
  // trilha da barra: escura, funda, com um fio claro embaixo
  const bw = BAR.x1 - BAR.x0;
  const bh = BAR.y1 - BAR.y0;
  ctx.beginPath();
  ctx.roundRect(BAR.x0 - 1.5, BAR.y0 - 1.5, bw + 3, bh + 3, 4);
  ctx.fillStyle = 'rgba(160,166,172,0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(BAR.x0, BAR.y0, bw, bh, 2.5);
  const track = ctx.createLinearGradient(0, BAR.y0, 0, BAR.y1);
  track.addColorStop(0, 'rgba(4,5,6,0.95)');
  track.addColorStop(1, 'rgba(22,24,26,0.95)');
  ctx.fillStyle = track;
  ctx.fill();
  // vida / máxima: letra reta (19/12, pedido do responsável pelo projeto)
  const num = `${shown} / ${Math.ceil(info.maxHp)}`;
  let ns = 17;
  ctx.font = `normal 600 ${ns}px "Barlow Semi Condensed", "Arial Narrow", sans-serif`;
  while (ns > 11 && ctx.measureText(num).width > 290 - BAR.x1 - 7) {
    ns -= 1;
    ctx.font = `normal 600 ${ns}px "Barlow Semi Condensed", "Arial Narrow", sans-serif`;
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#b9bfc5';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 2;
  ctx.fillText(num, 290, 53);
  ctx.shadowBlur = 0;
  ctx.textAlign = 'left';
  // ponteiro: ponto, haste e triângulo claro apontando para a tropa
  ctx.fillStyle = 'rgba(236,238,240,0.92)';
  ctx.beginPath();
  ctx.arc(TIP.x, 70.5, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(TIP.x - 0.6, 70, 1.2, 9);
  path(ctx, [
    [TIP.x - 8, 80],
    [TIP.x + 8, 80],
    [TIP.x, TIP.y - 1],
  ]);
  ctx.fillStyle = 'rgba(232,234,236,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,22,24,0.7)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export const CONSOLE_SKIN: PlateSkin = {
  w: W,
  h: H,
  tip: TIP,
  bar: BAR,
  draw: drawPlate,
  fragment: fragmentShader,
  chip: '#f3e6c8',
  color: plateColor,
  ready: () => fontsReady,
};

/** Largura da placa em px: menor no celular, em pé ou deitado (a tela deitada é larga, mas baixa). */
export const plateWidth = (w: number, h: number): number => (w < 700 || h < 500 ? 196 : 246);

/** Uma placa: quad em espaço de tela com o canvas do quadro e a barra no shader. */
export class UnitPlate {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly tex: THREE.CanvasTexture;
  private readonly scale: number;
  private drawnKey = '';
  /** Tropa mostrada (null = livre). */
  id: number | null = null;
  bar: HealthBar | null = null;
  anchor: THREE.Object3D | null = null;
  wanted = false;
  alpha = 0;
  private readonly color = new THREE.Color();

  constructor(px: number, pixelRatio: number, readonly skin: PlateSkin = CONSOLE_SKIN) {
    const { w: W, h: H, tip: TIP, bar: BAR } = skin;
    this.scale = (px / W) * pixelRatio;
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.ceil(W * this.scale);
    this.canvas.height = Math.ceil(H * this.scale);
    this.ctx = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.generateMipmaps = false;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.magFilter = THREE.LinearFilter;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTex: { value: this.tex },
        uAnchor: { value: new THREE.Vector3() },
        uPx: { value: new THREE.Vector2(px, (px * H) / W) },
        uView: { value: new THREE.Vector2(1, 1) },
        uTip: { value: new THREE.Vector2(TIP.x / W, 1 - TIP.y / H) },
        uLift: { value: 0 },
        uBar: { value: new THREE.Vector4(BAR.x0 / W, 1 - BAR.y1 / H, BAR.x1 / W, 1 - BAR.y0 / H) },
        uBarPx: { value: new THREE.Vector2(((BAR.x1 - BAR.x0) * px) / W, ((BAR.y1 - BAR.y0) * px) / W) },
        uFill: { value: 1 },
        uTrail: { value: 1 },
        uTrailA: { value: 0 },
        uPulse: { value: 0 },
        uAlpha: { value: 0 },
        uColor: { value: new THREE.Color() },
        uChip: { value: new THREE.Color(skin.chip) },
        uTime: { value: 0 },
      },
      vertexShader,
      fragmentShader: skin.fragment,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 14;
    this.mesh.visible = false;
  }

  /** Atualiza a placa: posição sobre a tropa, barra pela `HealthBar` e o quadro quando o texto muda. */
  update(dt: number, info: PlateInfo | null, viewW: number, viewH: number): void {
    const k = 1 - Math.exp(-dt * (this.wanted ? 14 : 9));
    this.alpha += ((this.wanted ? 1 : 0) - this.alpha) * k;
    if (!this.wanted && this.alpha < 0.01) this.alpha = 0;
    this.mesh.visible = this.alpha > 0 && this.anchor !== null;
    if (!this.mesh.visible) return;
    const u = this.mat.uniforms;
    this.anchor!.getWorldPosition(u.uAnchor!.value as THREE.Vector3);
    (u.uView!.value as THREE.Vector2).set(viewW, viewH);
    // entra subindo um pouco e sai descendo, junto com o fade
    const e = 1 - this.alpha;
    u.uLift!.value = -e * e * 8;
    u.uAlpha!.value = this.alpha;
    u.uTime!.value = ((u.uTime!.value as number) + dt) % 1000;
    const b = this.bar;
    if (b) {
      const fill = b.fill;
      const trail = b.trailEnd;
      u.uFill!.value = fill;
      u.uTrail!.value = trail;
      u.uTrailA!.value = trail - fill > 1e-3 ? Math.min(0.92, (trail - fill) * 30) : 0;
      u.uPulse!.value = b.pulseLevel;
      this.skin.color(fill, u.uColor!.value as THREE.Color).lerp(this.color.set('#ffffff'), b.pulseLevel * 0.15);
    }
    if (info) {
      const shown = plateNumber(b ? b.fill : info.hp / info.maxHp, info.hp, info.maxHp);
      const key = `${info.name}|${shown}|${Math.ceil(info.maxHp)}|${info.color}|${info.icon ? 1 : 0}|${this.skin.ready() ? 1 : 0}`;
      if (key !== this.drawnKey) {
        this.drawnKey = key;
        this.skin.draw(this.ctx, this.scale, info, shown);
        this.tex.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.tex.dispose();
  }
}
