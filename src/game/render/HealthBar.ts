import * as THREE from 'three';
import { sharedGeometry, sharedMaterial } from './palette.ts';

const HP_HIGH = new THREE.Color('#5cc47a');
const HP_MID = new THREE.Color('#e0b44c');
const HP_LOW = new THREE.Color('#e05a4c');
const CHIP = new THREE.Color('#f3e6c8');
const WHITE = new THREE.Color('#ffffff');
const tmpQ = new THREE.Quaternion();

/** Época das barras (0 = jogo normal, 1 = 1914, 2 = 1939); uma só para todas, como a pele do HUD (`plateEpoch.ts`). */
export const healthBarEra = { value: 0 };

/** Cor da vida pela fração, em gradiente contínuo (verde → âmbar → vermelho), sem degraus. */
function hpColor(f: number, out: THREE.Color): THREE.Color {
  if (f >= 0.6) return out.copy(HP_MID).lerp(HP_HIGH, Math.min(1, (f - 0.6) / 0.25));
  if (f >= 0.3) return out.copy(HP_LOW).lerp(HP_MID, (f - 0.3) / 0.3);
  return out.copy(HP_LOW);
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * A barra inteira num quad só: cápsula escura com a trilha, o preenchimento de pontas redondas com um brilho de cima,
 * o rastro do golpe, as marcas a cada quarto da vida e o brilho na ponta que anda. Borda suavizada por `fwidth`
 * (nítida em qualquer zoom, sem serrilhado).
 */
const fragmentShader = /* glsl */ `
  uniform vec2 uSize;
  uniform float uFill;
  uniform float uTrail;
  uniform float uTrailA;
  uniform float uPulse;
  uniform float uAlpha;
  uniform float uTicks;
  uniform float uEra;
  uniform vec3 uColor;
  uniform vec3 uChip;
  varying vec2 vUv;
  float sdRound(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  void main() {
    vec2 p = (vUv - 0.5) * uSize;
    // 1914: tubo de vidro com aro de latão; 1939: janelas acesas numa calha de aço
    bool tube = uEra > 0.5 && uEra < 1.5;
    bool lamps = uEra > 1.5;
    float dOut = sdRound(p, uSize * 0.5, uSize.y * (lamps ? 0.16 : 0.5));
    float aa = fwidth(dOut) + 1e-5;
    float outer = 1.0 - smoothstep(-aa, aa, dOut);
    if (outer <= 0.0) discard;
    // trilha interna (o vão entre a borda e o preenchimento é o contorno escuro)
    float inset = uSize.y * 0.2;
    vec2 ib = max(uSize * 0.5 - inset, vec2(1e-4));
    float dIn = sdRound(p, ib, lamps ? ib.y * 0.2 : ib.y);
    float inner = 1.0 - smoothstep(-aa, aa, dIn);
    float len = 2.0 * ib.x;
    float u = (p.x + ib.x) / len;
    float au = aa / len;
    float fillM = inner * (1.0 - smoothstep(uFill - au, uFill + au, u)) * step(0.0005, uFill);
    float trailM = inner * smoothstep(uFill - au, uFill + au, u) * (1.0 - smoothstep(uTrail - au, uTrail + au, u)) * uTrailA;
    vec3 track = vec3(0.035, 0.042, 0.055);
    vec3 col = mix(track, vec3(0.1, 0.11, 0.13), inner * 0.55);
    if (uEra > 0.5) col = mix(tube ? vec3(0.36, 0.235, 0.1) * (0.8 + 0.7 * vUv.y) : vec3(0.13, 0.14, 0.135) * (0.8 + 0.6 * vUv.y), track, inner);
    // preenchimento: claro em cima, mais fundo embaixo (volume sem textura) e o pulso do golpe clareando
    float vy = clamp(p.y / ib.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 fc = uColor * (0.78 + 0.34 * vy) + vec3(uPulse * 0.28);
    if (tube) {
      float r = sqrt(max(0.0, 1.0 - pow(vy * 2.0 - 1.0, 2.0) * 0.9));
      fc = uColor * (0.42 + 0.72 * r) + vec3(0.34, 0.32, 0.26) * smoothstep(0.14, 0.0, abs(vy - 0.76)) + vec3(uPulse * 0.22);
    }
    col = mix(col, uChip, trailM);
    col = mix(col, fc, fillM);
    if (lamps) {
      float cells = max(6.0, floor(uSize.x / uSize.y * 0.8));
      float g = abs(fract(u * cells + 0.5) - 0.5) / cells * len;
      col = mix(track, col, max(smoothstep(uSize.y * 0.03, uSize.y * 0.03 + aa * 1.5, g), 1.0 - inner));
    }
    // marcas a cada quarto: só dentro do preenchimento, finas e discretas (contam a vida sem números)
    if (uTicks > 0.5 && !lamps) {
      float t = fract(u * uTicks);
      float d = min(t, 1.0 - t) / uTicks * len;
      float tick = 1.0 - smoothstep(0.0, aa * 1.5 + uSize.y * 0.035, d);
      col = mix(col, track, tick * fillM * 0.5);
    }
    // brilho macio na ponta do preenchimento (a vida "anda" ali)
    float edge = exp(-abs(u - uFill) * len / (uSize.y * 0.45)) * inner * step(0.0005, uFill);
    col += uColor * edge * (0.12 + 0.35 * uPulse);
    float a = max(outer * (uEra > 0.5 ? 0.88 : 0.62), max(fillM, trailM));
    gl_FragColor = vec4(col, a * uAlpha);
    #include <colorspace_fragment>
  }
`;

/**
 * Barra de vida em billboard (19/12, refeita como cápsula em shader). A vida aparece pelo comprimento, pela cor e pelas
 * marcas a cada quarto; não há números flutuando.
 *
 * Com `tick` chamado a cada quadro (tropas e prédios), a barra anima sozinha, só no visual (a vida é a do snapshot):
 * - o preenchimento corre até a vida nova em vez de saltar, e a cor passa em gradiente;
 * - o trecho perdido fica um instante num tom claro e então escoa até a vida atual (o rastro do golpe);
 * - cada golpe dá um pulso curto (a barra engrossa um pouco e clareia) e acende o brilho da ponta;
 * - sem golpe por alguns segundos e sem foco (seleção), ela fica mais discreta; aparece e some em fade;
 * - `kill` esvazia a barra até o fim e a apaga junto com a queda da tropa.
 * Sem `tick` (barra de recarga), `set` aplica na hora, como antes.
 */
export class HealthBar {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private readonly width: number;
  private readonly height: number;
  private readonly fixedColor: string | null;
  private readonly color = new THREE.Color();
  /** Animada por `tick` (senão, `set` aplica direto). */
  private animated = false;
  private target = 1;
  private shown = 1;
  private trail = 1;
  private hold = 0;
  private pulse = 0;
  private alpha = 0;
  private primed = false;
  /** Segundos desde o último golpe (a barra parada fica discreta). */
  private quiet = 99;
  private dead = false;

  /** `color` fixa a cor da barra (ex.: recarga); sem ela, a cor acompanha a fração (vida). */
  constructor(width: number, height: number, color: string | null = null, thickness = 1) {
    this.fixedColor = color;
    this.width = width + 0.08;
    this.height = 0.2 * thickness;
    const geo = sharedGeometry('hpbar-plane', () => new THREE.PlaneGeometry(1, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uSize: { value: new THREE.Vector2(this.width, this.height) },
        uFill: { value: 1 },
        uTrail: { value: 1 },
        uTrailA: { value: 0 },
        uPulse: { value: 0 },
        uAlpha: { value: 1 },
        uTicks: { value: color ? 0 : 4 },
        uEra: healthBarEra,
        uColor: { value: new THREE.Color(color ?? '#5cc47a') },
        uChip: { value: CHIP.clone() },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.scale.set(this.width, this.height, 1);
    this.mesh.renderOrder = 12;
    this.group.add(this.mesh);
    this.group.position.y = height;
    this.group.visible = false;
  }

  /** Vida desenhada agora (0–1), sem o rastro. */
  get fill(): number {
    return this.mat.uniforms.uFill!.value as number;
  }

  /** Até onde vai o rastro do golpe (0–1); igual a `fill` quando não há rastro. */
  get trailEnd(): number {
    return (this.mat.uniforms.uTrailA!.value as number) > 0.001 ? (this.mat.uniforms.uTrail!.value as number) : this.fill;
  }

  /** Espessura atual (cresce no pulso do golpe e volta). */
  get thickness(): number {
    return this.mesh.scale.y;
  }

  /** Opacidade atual (0–1). */
  get opacity(): number {
    return this.alpha;
  }

  /** Pulso do último golpe (0–1, decai sozinho). */
  get pulseLevel(): number {
    return this.pulse;
  }

  /** Placa da tropa à vista (2.5.5): a barra segue animando (a placa lê `fill`, `trailEnd` e o pulso), mas não se desenha. */
  suppressed = false;

  set(fraction: number): void {
    if (this.dead) return;
    const f = Math.max(0, Math.min(1, fraction));
    if (!this.animated || !this.primed) {
      // primeira vida conhecida (ou barra sem animação): aplica direto, sem rastro
      this.primed = true;
      this.shown = this.trail = this.target = f;
      this.draw(f, f, 0);
      if (!this.fixedColor) (this.mat.uniforms.uColor!.value as THREE.Color).copy(hpColor(f, this.color));
      return;
    }
    // golpe: o rastro segura onde a vida estava e a barra pulsa
    if (f < this.target - 1e-4) {
      this.trail = Math.max(this.trail, this.shown);
      this.hold = 0.34;
      this.quiet = 0;
      this.pulse = Math.min(1, this.pulse + 0.55 + Math.min(0.45, (this.target - f) * 4));
    }
    this.target = f;
  }

  /** A tropa caiu: a barra esvazia até o fim com o último pulso e some em seguida (chame `tick` na queda). */
  kill(): void {
    if (this.dead) return;
    if (this.group.visible && this.alpha > 0.05) {
      this.set(0);
      this.pulse = 1;
    }
    this.dead = true;
  }

  /**
   * Anima a barra (a vida chega por `set`) e a mostra ou esconde em fade. `focus` (tropa selecionada) mantém a barra
   * inteira; sem ela, a barra parada há alguns segundos fica mais discreta.
   */
  tick(dt: number, visible: boolean, focus = false): void {
    this.animated = true;
    const k = (rate: number) => 1 - Math.exp(-dt * rate);
    this.quiet += dt;
    if (this.dead) visible = this.quiet < 0.55 && this.alpha > 0.02;
    const rest = focus || this.quiet < 2.5 || this.fixedColor ? 1 : 0.55;
    const want = visible ? rest : 0;
    this.alpha += (want - this.alpha) * k(want > this.alpha ? 16 : this.dead ? 7 : 4);
    if (want === 0 && this.alpha < 0.02) this.alpha = 0;
    this.group.visible = this.alpha > 0;
    if (!this.group.visible) {
      // escondida: fica pronta na vida atual, sem rastro velho para a próxima vez
      this.shown = this.trail = this.target;
      this.hold = this.pulse = 0;
      this.draw(this.target, this.target, 0);
      return;
    }
    // preenchimento: desce rápido (o golpe se lê na hora) e sobe devagar (reparo, cura)
    this.shown += (this.target - this.shown) * k(this.target < this.shown ? 20 : 6);
    if (Math.abs(this.target - this.shown) < 1e-4) this.shown = this.target;
    if (this.hold > 0) this.hold -= dt;
    else this.trail += (this.shown - this.trail) * k(5.5);
    if (this.trail - this.shown < 1e-4) this.trail = this.shown;
    this.pulse *= Math.exp(-dt * 8);
    const gap = this.trail - this.shown;
    this.draw(this.shown, this.trail, Math.min(0.92, gap * 30) * (this.hold > 0 ? 1 : 0.8));
    const u = this.mat.uniforms;
    const fg = this.fixedColor ? this.color.set(this.fixedColor) : hpColor(this.shown, this.color);
    (u.uColor!.value as THREE.Color).copy(fg).lerp(WHITE, this.pulse * 0.18);
    u.uPulse!.value = this.pulse;
    u.uAlpha!.value = this.alpha;
    // o golpe engrossa a barra um instante (de cima e de baixo) e ela volta
    const p = this.pulse * this.pulse;
    const h = this.height * (1 + 0.28 * p);
    this.mesh.scale.y = h;
    (u.uSize!.value as THREE.Vector2).set(this.width, h);
    if (this.suppressed) this.group.visible = false;
  }

  private draw(f: number, trail: number, trailA: number): void {
    const u = this.mat.uniforms;
    u.uFill!.value = f;
    u.uTrail!.value = Math.max(f, trail);
    u.uTrailA!.value = trail - f > 1e-3 ? trailA : 0;
  }

  face(camera: THREE.Camera): void {
    this.group.quaternion.copy(camera.quaternion);
    // compensa a rotação do pai para manter o billboard
    const parent = this.group.parent;
    if (parent) {
      parent.getWorldQuaternion(tmpQ);
      this.group.quaternion.premultiply(tmpQ.invert());
    }
  }

  dispose(): void {
    this.mat.dispose();
  }
}

export function selectionRing(radius: number, color: string): THREE.Mesh {
  const geo = sharedGeometry(`ring-${radius}`, () => new THREE.RingGeometry(radius, radius + 0.14, 32));
  const m = new THREE.Mesh(
    geo,
    sharedMaterial(`ring-${color}`, () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false })),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.06;
  m.visible = false;
  return m;
}
