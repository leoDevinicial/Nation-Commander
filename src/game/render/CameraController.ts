import * as THREE from 'three';

/** Inclinação da câmera de comando (~54°) e a mais baixa da visão aproximada (~17°). */
const RTS_PITCH = 0.95;
const LOW_PITCH = 0.3;
/** Zoom mínimo normal e o da visão aproximada (bem rente às tropas). */
const RTS_MIN = 16;
/** Teclado e borda da tela: unidades por segundo (no zoom 48), giro em rad/s e o quanto a velocidade se aproxima da pedida. */
const PAN_SPEED = 40;
const SPIN_SPEED = 1.6;
const DRIVE_RATE = 24;

/**
 * Tremor de uma explosão a `dist` da câmera (08/12, 1.8.9). Alcance e força na escala da câmera: na visão aproximada
 * (~5 unidades) sacode bem, no zoom mínimo do RTS (~16) só a explosão grande mexe um pouco, e mais alto nada.
 */
export function blastShakeAmount(dist: number, big: boolean): number {
  const reach = big ? 45 : 30;
  if (dist >= reach) return 0;
  return (big ? 0.75 : 0.45) * Math.pow(1 - dist / reach, 1.5);
}
/**
 * Na Grande Guerra a explosão grande chega também à câmera alta: um tranco seco e curto, que se sente mais do que se vê
 * (26/12). De perto vale o maior dos dois.
 */
export function epochShakeAmount(dist: number, big: boolean): number {
  const reach = big ? 120 : 55;
  const far = dist >= reach ? 0 : (big ? 0.5 : 0.26) * Math.pow(1 - dist / reach, 1.1);
  return Math.max(far, blastShakeAmount(dist, big) * 1.15);
}
const CLOSE_MIN = 3.2;
/** Distância em que a visão aproximada já volta à inclinação de comando. */
const CLOSE_FAR = 24;

const smoothstep = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * Câmera RTS: alvo no plano, distância (zoom), guinada (rotação) e inclinação. Na visão aproximada
 * o zoom chega bem perto e a câmera abaixa conforme se aproxima (quase na altura das tropas),
 * olhando para o corpo da unidade em vez do chão; a passagem entre os modos é suave.
 */
export class CameraController {
  readonly target = new THREE.Vector3();
  distance = 48;
  yaw = Math.PI / 4;
  readonly maxDistance = 110;
  panSpeed = 1;
  /** Visão aproximada ligada (o zoom mínimo e a inclinação mudam). */
  closeUp = false;
  /** 0 = câmera de comando, 1 = visão aproximada (anda suave entre os dois). */
  private blend = 0;
  /** Distância para onde o zoom está indo (aproximação suave). */
  private goal: number | null = null;
  /** Destino do passo de zoom em curso (`zoomStep`). */
  private wheel: number | null = null;
  private readonly bounds: { w: number; h: number };
  /** Tremor (0..1), que decai sozinho; o deslocamento cresce com o quadrado (pancadas secas). */
  private trauma = 0;
  private shakeTime = 0;
  /**
   * Altura do chão desenhado (20/12): a câmera nunca entra no relevo (montanha, encosta). Sem ela, o olho podia
   * descer para dentro da montanha na visão aproximada e mostrar o avesso do terreno e as pedras enterradas.
   */
  ground: ((x: number, z: number) => number) | null = null;
  /** Folga mínima entre o olho e o chão (acima do plano de corte próximo). */
  private static readonly CLEARANCE = 1.4;

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    worldW: number,
    worldH: number,
  ) {
    this.bounds = { w: worldW, h: worldH };
  }

  get minDistance(): number {
    return this.closeUp ? CLOSE_MIN : RTS_MIN;
  }

  /** Inclinação atual: a de comando, ou mais baixa quanto mais perto na visão aproximada. */
  get pitch(): number {
    const low = LOW_PITCH + (RTS_PITCH - LOW_PITCH) * smoothstep((this.distance - CLOSE_MIN) / (CLOSE_FAR - CLOSE_MIN));
    return RTS_PITCH + (low - RTS_PITCH) * this.blend;
  }

  /** Leva a câmera a um lugar; nada do deslize do teclado sobra (a não ser acompanhando uma tropa, `chasing`). */
  lookAt(x: number, z: number, chasing = false): void {
    if (!chasing) this.vel.x = this.vel.z = 0;
    this.target.set(x, 0, z);
    this.clamp();
  }

  /** Move no referencial da tela (dx para a direita, dz para "cima"). */
  pan(dx: number, dz: number): void {
    const s = (this.distance / 48) * this.panSpeed;
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.target.addScaledVector(right, dx * s).addScaledVector(fwd, dz * s);
    this.clamp();
  }

  /** Velocidade atual da câmera pelo teclado e pela borda da tela (referencial da tela, giro em rad/s). */
  private readonly vel = { x: 0, z: 0, spin: 0 };

  /**
   * Teclado e borda da tela (27/12): `dx`, `dz` e `spin` são as direções pedidas (−1 a 1). A velocidade é a de sempre; ela só
   * arranca e para em ~0,1 s em vez de num salto. O movimento começa no quadro da tecla.
   */
  drive(dx: number, dz: number, spin: number, dt: number): void {
    const v = this.vel;
    const k = 1 - Math.exp(-dt * DRIVE_RATE);
    const to = (a: number, b: number): number => (Math.abs(b - a) < 0.004 * Math.max(1, Math.abs(b)) ? b : a + (b - a) * k);
    v.x = to(v.x, dx * PAN_SPEED);
    v.z = to(v.z, dz * PAN_SPEED);
    v.spin = to(v.spin, spin * SPIN_SPEED);
    if (v.x || v.z) this.pan(v.x * dt, v.z * dt);
    if (v.spin) this.rotate(v.spin * dt);
  }

  zoom(factor: number): void {
    this.goal = null;
    this.wheel = null;
    this.distance = THREE.MathUtils.clamp(this.distance * factor, this.minDistance, this.maxDistance);
  }

  /**
   * Um passo de zoom (roda do mouse, botão): mesma distância final de `zoom`, percorrida em ~0,1 s em vez de um salto. Passos seguidos
   * somam sobre o destino, e o movimento já começa no quadro do clique.
   */
  zoomStep(factor: number): void {
    this.goal = null;
    this.wheel = THREE.MathUtils.clamp((this.wheel ?? this.distance) * factor, this.minDistance, this.maxDistance);
  }

  /** Aproxima (ou afasta) suavemente até `d`. */
  zoomTo(d: number): void {
    this.wheel = null;
    this.goal = THREE.MathUtils.clamp(d, this.minDistance, this.maxDistance);
  }

  /** Tremor de câmera (ignição de míssil, impacto). Soma ao tremor atual, até 1. */
  shake(amount: number, cap = 1): void {
    // `cap`: tremores leves não passam do teto, mesmo somados (mas não reduzem um tremor maior)
    if (this.trauma >= cap) return;
    this.trauma = Math.min(cap, this.trauma + amount);
  }

  /** Decai o tremor e anda as transições; chamar uma vez por quadro antes de `apply`. */
  tick(dt: number): void {
    this.shakeTime += dt;
    this.trauma = Math.max(0, this.trauma - dt * 0.9);
    const want = this.closeUp ? 1 : 0;
    this.blend += (want - this.blend) * (1 - Math.exp(-dt * 4));
    if (Math.abs(want - this.blend) < 1e-3) this.blend = want;
    if (this.goal !== null) {
      this.distance += (this.goal - this.distance) * (1 - Math.exp(-dt * 3.5));
      if (Math.abs(this.goal - this.distance) < 0.02) {
        this.distance = this.goal;
        this.goal = null;
      }
    }
    if (this.wheel !== null) {
      this.distance += (this.wheel - this.distance) * (1 - Math.exp(-dt * 26));
      if (Math.abs(this.wheel / this.distance - 1) < 0.002) {
        this.distance = this.wheel;
        this.wheel = null;
      }
    }
    // saindo da visão aproximada, o zoom volta ao mínimo normal
    if (!this.closeUp && this.distance < RTS_MIN && this.goal === null) this.goal = RTS_MIN;
  }

  rotate(delta: number): void {
    this.yaw += delta;
  }

  private clamp(): void {
    this.target.x = THREE.MathUtils.clamp(this.target.x, 0, this.bounds.w);
    this.target.z = THREE.MathUtils.clamp(this.target.z, 0, this.bounds.h);
  }

  apply(): void {
    const pitch = this.pitch;
    // de perto, mira o corpo das tropas (não o chão sob elas)
    // 20/12: de perto, o alvo fica sobre o chão desenhado (no alto do morro, não dentro dele)
    const floorY = this.ground && this.blend > 0 ? this.blend * Math.max(0, this.ground(this.target.x, this.target.z)) : 0;
    const lookY = floorY + this.blend * 0.6 * (1 - smoothstep((this.distance - CLOSE_MIN) / (CLOSE_FAR - CLOSE_MIN)));
    const horiz = Math.cos(pitch) * this.distance;
    this.camera.position.set(this.target.x + Math.sin(this.yaw) * horiz, lookY + Math.sin(pitch) * this.distance, this.target.z + Math.cos(this.yaw) * horiz);
    if (this.trauma > 0) {
      // ruído suave (senos de frequências primas): treme sem "saltar" de quadro em quadro
      const a = this.trauma * this.trauma * (0.4 + this.distance * 0.012);
      const t = this.shakeTime * 31;
      this.camera.position.x += a * (Math.sin(t) * 0.6 + Math.sin(t * 2.3) * 0.4);
      this.camera.position.y += a * (Math.sin(t * 1.7 + 1) * 0.6 + Math.sin(t * 3.1) * 0.4) * 0.6;
      this.camera.position.z += a * (Math.sin(t * 1.3 + 2) * 0.6 + Math.sin(t * 2.9) * 0.4);
    }
    this.keepAboveGround();
    this.camera.lookAt(this.target.x, lookY, this.target.z);
  }

  /** Levanta o olho para fora do relevo: o chão sob ele, em volta (o plano de corte próximo) e no meio do caminho. */
  private keepAboveGround(): void {
    const g = this.ground;
    if (!g) return;
    const p = this.camera.position;
    const r = 1.2;
    let floor = Math.max(g(p.x, p.z), g(p.x + r, p.z), g(p.x - r, p.z), g(p.x, p.z + r), g(p.x, p.z - r));
    // o raio até o alvo também não pode atravessar a encosta (olhando para um vale atrás do morro)
    for (const t of [0.25, 0.5]) {
      const x = p.x + (this.target.x - p.x) * t;
      const z = p.z + (this.target.z - p.z) * t;
      floor = Math.max(floor, g(x, z) - (p.y - this.target.y) * t * 0.6);
    }
    floor += CameraController.CLEARANCE;
    if (p.y < floor) p.y = floor;
  }
}
