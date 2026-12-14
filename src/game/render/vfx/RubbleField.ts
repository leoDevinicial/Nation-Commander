import * as THREE from "three";

/**
 * Pedaços de prédio com física (15/12, `docs/DANO_EM_PREDIOS.md` seção 5). Só visual.
 *
 * Corpos rígidos baratos numa malha instanciada: gravidade, arrasto do ar, giro, quique com perda (restituição), atrito
 * no chão (o giro também freia) e repouso quando param. O chão é o do mapa mais o topo dos prédios (`Ground`): o
 * pedaço que cai num telhado vizinho fica nele. Assentados, ficam um tempo e afundam devagar até sumir.
 */

/**
 * Altura do apoio em (x, z) para um pedaço com a base na altura `y`: o mais alto que não esteja acima dele (o chão
 * do mapa, o telhado de um prédio, o monte da ruína). Quem está ao lado da parede não "sobe" no telhado.
 */
export type Ground = (x: number, z: number, y?: number) => number;

export interface ChunkSpawn {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Tamanho (aresta média, mundo). */
  size: number;
  color: THREE.Color;
  /** Quanto tempo fica assentado antes de afundar (s). */
  rest?: number;
}

/** Gravidade do jogo (mundo/s²): um pouco abaixo da real, a escala do mapa é de maquete. */
export const RUBBLE_G = 9;
/** Restituição no quique, atrito no choque, atrito de deslizar (1/s) e arrasto do ar. */
const BOUNCE = 0.32;
const IMPACT_FRICTION = 0.72;
const SLIDE = 5.5;
const DRAG = 0.08;
/** Abaixo disso o choque é só contato (não quica). */
const BOUNCE_MIN = 0.7;
/** Abaixo disso (no chão) o pedaço para. */
const SLEEP_V = 0.22;
const SINK_TIME = 2.5;
/** Tempo para o pedaço parado deitar na face (s). */
const SETTLE = 0.35;
/** A cada quanto o pedaço parado confere se o apoio ainda existe (s). */
const RECHECK = 0.3;

/** Choque forte: posição, velocidade do choque e tamanho (poeira e lascas, `GameRuntime`). */
export type ImpactHook = (
  x: number,
  y: number,
  z: number,
  speed: number,
  size: number,
) => void;

export class RubbleField {
  readonly mesh: THREE.InstancedMesh;
  private readonly n: number;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly scale: Float32Array;
  private readonly quat: THREE.Quaternion[];
  private readonly spin: THREE.Vector3[];
  /** 0 livre, 1 voando, 2 parado; tempo de vida restante no repouso. */
  private readonly state: Uint8Array;
  private readonly rest: Float32Array;
  /** Parado há quanto tempo (deita na face nos primeiros `SETTLE` s) e próxima conferência do apoio. */
  private readonly still: Float32Array;
  private readonly check: Float32Array;
  private readonly flatQ: THREE.Quaternion[];
  /** Choques fortes (poeira, lascas). */
  onImpact: ImpactHook | null = null;
  private next = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private dirty = false;

  constructor(max = 480) {
    this.n = max;
    // pedra de concreto facetada (icosaedro achatado): leitura de entulho em qualquer ângulo
    const geo = new THREE.IcosahedronGeometry(0.5, 0);
    geo.scale(1, 0.7, 0.85);
    const mat = new THREE.MeshStandardMaterial({
      flatShading: true,
      roughness: 1,
      metalness: 0,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.scale = new Float32Array(max * 3);
    this.quat = Array.from({ length: max }, () => new THREE.Quaternion());
    this.spin = Array.from({ length: max }, () => new THREE.Vector3());
    this.state = new Uint8Array(max);
    this.rest = new Float32Array(max);
    this.still = new Float32Array(max);
    this.check = new Float32Array(max);
    this.flatQ = Array.from({ length: max }, () => new THREE.Quaternion());
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) {
      this.mesh.setMatrixAt(i, zero);
      this.mesh.setColorAt(i, new THREE.Color(0.5, 0.5, 0.5));
    }
  }

  /** Pedaços em uso (voando ou parados). */
  get active(): number {
    let c = 0;
    for (let i = 0; i < this.n; i++) if (this.state[i]) c++;
    return c;
  }

  spawn(c: ChunkSpawn, rnd: () => number = Math.random): void {
    // cheio: reaproveita o mais antigo (o anel do índice)
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    const j = i * 3;
    this.pos[j] = c.x;
    this.pos[j + 1] = c.y;
    this.pos[j + 2] = c.z;
    this.vel[j] = c.vx;
    this.vel[j + 1] = c.vy;
    this.vel[j + 2] = c.vz;
    // forma de cada pedaço: lajota, bloco ou lasca
    const f = rnd();
    this.scale[j] = c.size * (0.8 + rnd() * 0.6);
    this.scale[j + 1] =
      c.size * (f < 0.3 ? 0.35 + rnd() * 0.2 : 0.6 + rnd() * 0.5);
    this.scale[j + 2] = c.size * (0.7 + rnd() * 0.6);
    this.quat[i]!.setFromEuler(
      new THREE.Euler(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3),
    );
    this.spin[i]!.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)
      .normalize()
      .multiplyScalar(3 + rnd() * 9);
    this.state[i] = 1;
    this.rest[i] = (c.rest ?? 18) + SINK_TIME;
    this.mesh.setColorAt(i, c.color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.dirty = true;
  }

  /** Um passo de física (subpassos para pedaços rápidos não atravessarem o chão). */
  update(dt: number, ground: Ground): void {
    if (dt <= 0) return;
    const steps = Math.min(4, Math.ceil(dt / (1 / 60)));
    const h = dt / steps;
    for (let i = 0; i < this.n; i++) {
      const st = this.state[i]!;
      if (!st) continue;
      const j = i * 3;
      if (st === 1) {
        for (let k = 0; k < steps; k++) this.step(i, j, h, ground);
      } else {
        // parado: conta o tempo e afunda devagar no fim (o entulho "assenta" no chão)
        this.rest[i]! -= dt;
        if (this.rest[i]! < SINK_TIME)
          this.pos[j + 1]! -= (dt * this.scale[j + 1]!) / SINK_TIME;
        if (this.rest[i]! <= 0) {
          this.state[i] = 0;
          this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
          this.dirty = true;
          continue;
        }
        // o apoio sumiu (o prédio de baixo caiu ou foi demolido): volta a cair
        this.check[i]! -= dt;
        if (this.check[i]! <= 0 && this.rest[i]! > SINK_TIME) {
          this.check[i] = RECHECK;
          const g = ground(
            this.pos[j]!,
            this.pos[j + 2]!,
            this.pos[j + 1]! - this.scale[j + 1]! * 0.35,
          );
          if (this.pos[j + 1]! - this.scale[j + 1]! * 0.35 > g + 0.12) {
            this.state[i] = 1;
            this.still[i] = 0;
            continue;
          }
        }
        // deitando na face, sem tranco
        const settling = this.still[i]! < SETTLE;
        if (settling) {
          this.still[i]! += dt;
          this.quat[i]!.slerp(this.flatQ[i]!, Math.min(1, dt * 9));
        }
        if (!settling && this.rest[i]! >= SINK_TIME) continue;
      }
      this.v.set(this.pos[j]!, this.pos[j + 1]!, this.pos[j + 2]!);
      this.s.set(this.scale[j]!, this.scale[j + 1]!, this.scale[j + 2]!);
      this.mesh.setMatrixAt(i, this.m.compose(this.v, this.quat[i]!, this.s));
      this.dirty = true;
    }
    if (this.dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.dirty = false;
    }
  }

  private step(i: number, j: number, h: number, ground: Ground): void {
    const p = this.pos;
    const v = this.vel;
    v[j + 1]! -= RUBBLE_G * h;
    const drag = 1 - DRAG * h;
    v[j]! *= drag;
    v[j + 1]! *= drag;
    v[j + 2]! *= drag;
    p[j]! += v[j]! * h;
    p[j + 1]! += v[j + 1]! * h;
    p[j + 2]! += v[j + 2]! * h;
    const w = this.spin[i]!;
    const ang = w.length() * h;
    if (ang > 1e-5) {
      this.q.setFromAxisAngle(this.v.copy(w).normalize(), ang);
      this.quat[i]!.premultiply(this.q);
    }
    const half = this.scale[j + 1]! * 0.35;
    // a base antes deste passo decide o que está embaixo (o telhado só conta para quem vem de cima)
    const g = ground(p[j]!, p[j + 2]!, p[j + 1]! - half - v[j + 1]! * h);
    if (p[j + 1]! - half >= g) return;
    p[j + 1] = g + half;
    const impact = -v[j + 1]!;
    const size = (this.scale[j]! + this.scale[j + 2]!) * 0.5;
    if (impact > BOUNCE_MIN) {
      // choque: quica com perda, perde parte do deslize e sai tombando de novo (cada quique é diferente)
      v[j + 1] = impact * BOUNCE;
      v[j]! *= IMPACT_FRICTION;
      v[j + 2]! *= IMPACT_FRICTION;
      w.multiplyScalar(0.55).add(
        this.v
          .set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
          .multiplyScalar(impact * 2.2),
      );
      if (impact > 2.6) this.onImpact?.(p[j]!, g, p[j + 2]!, impact, size);
      return;
    }
    // contato: desliza freando e rola (o giro acompanha o deslocamento, eixo = cima × velocidade)
    v[j + 1] = 0;
    const k = Math.exp(-SLIDE * h);
    v[j]! *= k;
    v[j + 2]! *= k;
    const r = Math.max(0.03, size * 0.5);
    w.set(v[j + 2]! / r, 0, -v[j]! / r).multiplyScalar(0.6);
    if (Math.hypot(v[j]!, v[j + 2]!) < SLEEP_V) {
      v[j] = v[j + 1] = v[j + 2] = 0;
      w.set(0, 0, 0);
      // deita no chão aos poucos: o eixo mais curto (a altura) fica de pé
      this.flatQ[i]!.copy(this.flat(this.quat[i]!));
      this.still[i] = 0;
      this.check[i] = RECHECK + Math.random() * RECHECK;
      this.state[i] = 2;
    }
  }

  /** Rotação mais próxima com o pedaço deitado (só o giro em torno do eixo vertical). */
  private flat(q: THREE.Quaternion): THREE.Quaternion {
    const e = new THREE.Euler().setFromQuaternion(q, "YXZ");
    return new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0, e.y, 0, "YXZ"),
    );
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.removeFromParent();
  }
}
