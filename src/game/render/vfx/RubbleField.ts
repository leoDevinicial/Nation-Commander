import * as THREE from 'three';

/**
 * Pedaços de prédio com física (15/12, `docs/DANO_EM_PREDIOS.md` seção 5). Só visual.
 *
 * Corpos rígidos baratos numa malha instanciada: gravidade, arrasto do ar, giro, quique com perda (restituição), atrito
 * no chão (o giro também freia) e repouso quando param. O chão é o do mapa mais o topo dos prédios (`Ground`): o
 * pedaço que cai num telhado vizinho fica nele. Assentados, ficam um tempo e afundam devagar até sumir.
 */

/** Altura do apoio em (x, z): o chão do mapa ou o telhado de um prédio. */
export type Ground = (x: number, z: number) => number;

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
/** Restituição no quique, atrito no contato e arrasto do ar. */
const BOUNCE = 0.3;
const FRICTION = 0.55;
const DRAG = 0.08;
/** Abaixo disso (vertical e horizontal) o pedaço para. */
const SLEEP_V = 0.55;
const SINK_TIME = 2.5;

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
    const mat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1, metalness: 0 });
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
    this.scale[j + 1] = c.size * (f < 0.3 ? 0.35 + rnd() * 0.2 : 0.6 + rnd() * 0.5);
    this.scale[j + 2] = c.size * (0.7 + rnd() * 0.6);
    this.quat[i]!.setFromEuler(new THREE.Euler(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3));
    this.spin[i]!.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(3 + rnd() * 9);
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
        if (this.rest[i]! < SINK_TIME) this.pos[j + 1]! -= (dt * this.scale[j + 1]!) / SINK_TIME;
        if (this.rest[i]! <= 0) {
          this.state[i] = 0;
          this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
          this.dirty = true;
          continue;
        }
        if (this.rest[i]! >= SINK_TIME) continue;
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
    const g = ground(p[j]!, p[j + 2]!);
    if (p[j + 1]! - half < g) {
      p[j + 1] = g + half;
      if (v[j + 1]! < 0) v[j + 1] = -v[j + 1]! * BOUNCE;
      v[j]! *= FRICTION;
      v[j + 2]! *= FRICTION;
      w.multiplyScalar(0.5);
      if (Math.abs(v[j + 1]!) < SLEEP_V && Math.hypot(v[j]!, v[j + 2]!) < SLEEP_V) {
        v[j] = v[j + 1] = v[j + 2] = 0;
        w.set(0, 0, 0);
        // deita no chão: o eixo mais curto (a altura) fica de pé
        this.quat[i]!.slerp(this.flat(this.quat[i]!), 0.7);
        this.state[i] = 2;
      }
    }
  }

  /** Rotação mais próxima com o pedaço deitado (só o giro em torno do eixo vertical). */
  private flat(q: THREE.Quaternion): THREE.Quaternion {
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(0, e.y, 0, 'YXZ'));
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.removeFromParent();
  }
}
