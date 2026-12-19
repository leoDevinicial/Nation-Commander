import * as THREE from 'three';
import { sharedGeometry, sharedMaterial } from './palette.ts';

const HP_HIGH = new THREE.Color('#5cc47a');
const HP_MID = new THREE.Color('#e0b44c');
const HP_LOW = new THREE.Color('#e05a4c');
const CHIP = new THREE.Color('#f3e6c8');
const WHITE = new THREE.Color('#ffffff');
const tmpQ = new THREE.Quaternion();

/** Cor da vida pela fração, em gradiente contínuo (verde → âmbar → vermelho), sem degraus. */
function hpColor(f: number, out: THREE.Color): THREE.Color {
  if (f >= 0.6) return out.copy(HP_MID).lerp(HP_HIGH, Math.min(1, (f - 0.6) / 0.25));
  if (f >= 0.3) return out.copy(HP_LOW).lerp(HP_MID, (f - 0.3) / 0.3);
  return out.copy(HP_LOW);
}

/**
 * Barra de vida em billboard. A cor muda com a fração e o comprimento também (não só cor).
 *
 * Com `tick` chamado a cada quadro (tropas e prédios, 19/12), a barra anima sozinha, só no visual (a vida é a do
 * snapshot):
 * - o preenchimento corre até a vida nova em vez de saltar, e a cor passa em gradiente;
 * - o trecho perdido fica um instante num tom claro e então escoa até a vida atual (o "rastro" do golpe);
 * - cada golpe dá um pulso curto na barra (cresce um pouco e clareia) e volta;
 * - aparece e some em fade, sem estalo.
 * Sem `tick` (barra de recarga), `set` aplica na hora, como antes.
 */
export class HealthBar {
  readonly group = new THREE.Group();
  private readonly bg: THREE.Mesh;
  private readonly fg: THREE.Mesh;
  private readonly chip: THREE.Mesh;
  private readonly width: number;
  private readonly fixedColor: string | null;
  private readonly fgH: number;
  private readonly bgMat: THREE.MeshBasicMaterial;
  private readonly fgMat: THREE.MeshBasicMaterial;
  private readonly chipMat: THREE.MeshBasicMaterial;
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

  /** `color` fixa a cor da barra (ex.: recarga); sem ela, a cor acompanha a fração (vida). */
  constructor(width: number, height: number, color: string | null = null, thickness = 1) {
    this.fixedColor = color;
    this.width = width;
    this.fgH = 0.16 * thickness;
    const geo = sharedGeometry('hpbar-plane', () => new THREE.PlaneGeometry(1, 1));
    this.bgMat = new THREE.MeshBasicMaterial({ color: '#0b0f14', depthTest: false, transparent: true, opacity: 0.85, toneMapped: false });
    this.bg = new THREE.Mesh(geo, this.bgMat);
    this.bg.scale.set(width + 0.12, 0.26 * thickness, 1);
    this.bg.renderOrder = 10;
    this.chipMat = new THREE.MeshBasicMaterial({ color: CHIP, depthTest: false, transparent: true, opacity: 0, toneMapped: false });
    this.chip = new THREE.Mesh(geo, this.chipMat);
    this.chip.scale.set(0, this.fgH, 1);
    this.chip.position.z = 0.0005;
    this.chip.renderOrder = 11;
    this.chip.visible = false;
    this.fgMat = new THREE.MeshBasicMaterial({ color: color ?? '#5cc47a', depthTest: false, transparent: true, toneMapped: false });
    this.fg = new THREE.Mesh(geo, this.fgMat);
    this.fg.scale.set(width, this.fgH, 1);
    this.fg.position.z = 0.001;
    this.fg.renderOrder = 12;
    this.group.add(this.bg, this.chip, this.fg);
    this.group.position.y = height;
    this.group.visible = false;
  }

  set(fraction: number): void {
    const f = Math.max(0, Math.min(1, fraction));
    if (!this.animated || !this.primed) {
      // primeira vida conhecida (ou barra sem animação): aplica direto, sem rastro
      this.primed = true;
      this.shown = this.trail = this.target = f;
      this.draw(f, f);
      if (!this.fixedColor) this.fgMat.color.copy(hpColor(f, this.color));
      return;
    }
    // golpe: o rastro segura onde a vida estava e a barra pulsa
    if (f < this.target - 1e-4) {
      this.trail = Math.max(this.trail, this.shown);
      this.hold = 0.34;
      this.pulse = Math.min(1, this.pulse + 0.55 + Math.min(0.45, (this.target - f) * 4));
    }
    this.target = f;
  }

  /** Anima a barra (a vida chega por `set`) e a mostra ou esconde em fade. */
  tick(dt: number, visible: boolean): void {
    this.animated = true;
    const k = (rate: number) => 1 - Math.exp(-dt * rate);
    this.alpha += ((visible ? 1 : 0) - this.alpha) * k(visible ? 16 : 9);
    if (!visible && this.alpha < 0.02) this.alpha = 0;
    this.group.visible = this.alpha > 0;
    if (!this.group.visible) {
      // escondida: fica pronta na vida atual, sem rastro velho para a próxima vez
      this.shown = this.trail = this.target;
      this.hold = this.pulse = 0;
      return;
    }
    // preenchimento: desce rápido (o golpe se lê na hora) e sobe devagar (reparo, cura)
    this.shown += (this.target - this.shown) * k(this.target < this.shown ? 22 : 6);
    if (this.hold > 0) this.hold -= dt;
    else this.trail += (this.shown - this.trail) * k(5.5);
    if (this.trail < this.shown) this.trail = this.shown;
    this.pulse *= Math.exp(-dt * 9);
    this.draw(this.shown, this.trail);
    const fg = this.fixedColor ? this.color.set(this.fixedColor) : hpColor(this.shown, this.color);
    this.fgMat.color.copy(fg).lerp(WHITE, this.pulse * 0.32);
    const p = this.pulse * this.pulse;
    this.fg.scale.y = this.fgH * (1 + 0.45 * p);
    this.chip.scale.y = this.fgH * (1 + 0.3 * p);
    this.bg.scale.y = (this.fgH / 0.16) * 0.26 * (1 + 0.12 * p);
    this.bgMat.opacity = 0.85 * this.alpha;
    this.fgMat.opacity = this.alpha;
    // o rastro escurece enquanto escoa (a parte que some vai apagando)
    const gap = this.trail - this.shown;
    this.chipMat.opacity = this.alpha * Math.min(0.9, gap * 30) * (this.hold > 0 ? 1 : 0.75);
  }

  private draw(f: number, trail: number): void {
    this.fg.scale.x = Math.max(1e-4, this.width * f);
    this.fg.position.x = -(this.width * (1 - f)) / 2;
    const gap = Math.max(0, trail - f);
    this.chip.visible = gap > 1e-3;
    if (!this.chip.visible) return;
    this.chip.scale.x = this.width * gap;
    this.chip.position.x = -this.width / 2 + this.width * (f + gap / 2);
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
    this.fgMat.dispose();
    this.bgMat.dispose();
    this.chipMat.dispose();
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
