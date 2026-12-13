import { spring } from '../squadGait.ts';
import { WATER } from './waves.ts';
import { waterField, type WaterField } from './WaterField.ts';
import { StampKind } from './FoamField.ts';

/**
 * Flutuação e esteira de um navio (14/12). Só visual: a simulação decide onde o navio está e para onde aponta; aqui
 * o casco senta na água que está desenhada.
 *
 * - Quatro pontos de sondagem (proa, popa, bombordo, boreste) leem a altura do mar (`WaterField`). A média dá a altura
 *   do casco; a diferença proa–popa dá o caturro e a bombordo–boreste dá o jogo. Casco longo "filtra" ondas curtas
 *   sozinho, porque os pontos ficam em fases diferentes: o porta-aviões quase não mexe, o pesqueiro dança.
 * - Molas por eixo (frequência cai com o tamanho do casco): inércia, sem trancos e sem rotação solta.
 * - Andando: a proa sobe com a velocidade (mais nos barcos pequenos), o casco aderna para fora na curva e caturra na
 *   aceleração e na freada.
 * - Esteira: carimbos de espuma deixados pelo caminho real (curva sai curva), mais fortes com a velocidade; parado, o
 *   navio não deixa rastro novo e o que ficou se desfaz devagar.
 * - Submarino: na superfície flutua mais baixo e mais pesado que um navio; andando desce à cota de periscópio (só a
 *   vela fica fora) e, parado, volta à superfície, com espuma, bolhas e o domo de água de cada transição.
 */

export interface FloatPose {
  /** Altura do casco (y da origem do modelo, que fica na linha d'água). */
  y: number;
  /** Caturro (+ = proa para cima) e jogo (+ = boreste para baixo), em rad. */
  pitch: number;
  roll: number;
  /** Submarino: 0 = na superfície, 1 = submerso na cota de periscópio. */
  depth: number;
}

export const FLOAT = {
  /** Frequência das molas (rad/s) para um casco de 1 u; cai com a raiz do comprimento. */
  heaveFreq: 6.5,
  angleFreq: 5.2,
  /** Amortecimento (1 = crítico). Abaixo de 1 o casco passa um pouco do ponto e assenta, como um barco. */
  heaveDamp: 0.55,
  angleDamp: 0.5,
  /** Limites de segurança (rad): o navio nunca deita, mesmo com uma explosão do lado. */
  maxPitch: 0.16,
  maxRoll: 0.2,
  /** Proa sobe com a velocidade: rad por (u/s), dividido pelo comprimento. */
  squat: 0.012,
  /** Adernar na curva: rad por (u/s × rad/s). */
  heel: 0.03,
  /** Caturro na aceleração: rad por (u/s²). */
  surge: 0.02,
  /** Submarino: profundidade do casco na cota de periscópio (u) e tempo da descida (s). */
  sub: { depth: 0.42, dive: 2.8, diveAfter: 1.2, surfaceAfter: 2.6, surfaceDraft: 0.05 },
} as const;

/** Medidas do casco para a sondagem (u). */
export interface HullSize {
  length: number;
  beam: number;
}

export class ShipFloat {
  private readonly heave = { x: NaN, v: 0 };
  private readonly pitchS = { x: 0, v: 0 };
  private readonly rollS = { x: 0, v: 0 };
  private speed = 0;
  private lastSpeed = 0;
  private accel = 0;
  private turn = 0;
  private lastFacing = NaN;
  private travel = 0;
  private lap = Math.random() * 2;
  /** Submarino: profundidade atual (0–1), alvo e há quanto tempo anda/está parado. */
  private depth = 0;
  private depthWant = 0;
  private movingFor = 0;
  private stillFor = 10;
  private side = 1;
  private lastX = NaN;
  private lastZ = NaN;
  readonly pose: FloatPose = { y: WATER.level, pitch: 0, roll: 0, depth: 0 };

  constructor(
    readonly hull: HullSize,
    readonly submarine: boolean,
    private readonly field: WaterField = waterField,
  ) {}

  /** Submarino submerso agora (para o rastro, a mira e a janela de água). */
  get submerged(): number {
    return this.depth;
  }

  /** Um quadro. `x`/`z` e `facing` (rad, no plano x-z da simulação) vêm da interpolação. */
  update(dt: number, x: number, z: number, facing: number): FloatPose {
    if (dt <= 0) return this.pose;
    const f = this.field;
    // quanto andou para a frente neste quadro (ré: negativo); salto grande (reaparecer na visão) não conta
    let step = 0;
    if (!Number.isNaN(this.lastX)) {
      const dx = x - this.lastX;
      const dz = z - this.lastZ;
      if (dx * dx + dz * dz < 9) step = dx * Math.cos(facing) + dz * Math.sin(facing);
    }
    this.lastX = x;
    this.lastZ = z;
    const { length: L, beam: B } = this.hull;
    // velocidade e curva filtradas (a interpolação entre snapshots tem pequenos trancos)
    const inst = step / dt;
    this.speed += (inst - this.speed) * (1 - Math.exp(-dt * 3));
    this.accel += ((this.speed - this.lastSpeed) / dt - this.accel) * (1 - Math.exp(-dt * 4));
    this.lastSpeed = this.speed;
    if (!Number.isNaN(this.lastFacing)) {
      const d = Math.atan2(Math.sin(facing - this.lastFacing), Math.cos(facing - this.lastFacing));
      this.turn += (d / dt - this.turn) * (1 - Math.exp(-dt * 3));
    }
    this.lastFacing = facing;
    const c = Math.cos(facing);
    const s = Math.sin(facing);
    // sondagem: proa e popa a 42% do comprimento, costados a meia boca
    const a = L * 0.42;
    const b = B * 0.5;
    const hBow = f.height(x + c * a, z + s * a);
    const hStern = f.height(x - c * a, z - s * a);
    // boreste = +z do modelo, que no mundo é (−sen, cos) do rumo
    const hStar = f.height(x - s * b, z + c * b);
    const hPort = f.height(x + s * b, z - c * b);
    const mean = (hBow + hStern + hPort + hStar) * 0.25;
    const dbg = f.debugProbes;
    if (dbg) dbg.push(x + c * a, hBow, z + s * a, x - c * a, hStern, z - s * a, x - s * b, hStar, z + c * b, x + s * b, hPort, z - c * b);
    const sz = Math.sqrt(Math.max(0.6, L));
    // submarino: decide a cota pela marcha (andando mergulha, parado sobe)
    const v = Math.abs(this.speed);
    if (this.submarine) this.updateDepth(dt, v, x, z, facing);
    const d = this.depth;
    // alvo da altura: o casco acompanha o mar; o submarino na superfície fica mais fundo e, submerso, sente pouco
    // da onda (só a vela rompe a superfície)
    const draft = this.submarine ? FLOAT.sub.surfaceDraft : 0;
    const surfaceY = mean - draft;
    const deepY = WATER.level - FLOAT.sub.depth + (mean - WATER.level) * 0.25;
    const wantY = surfaceY + (deepY - surfaceY) * d;
    if (Number.isNaN(this.heave.x)) this.heave.x = wantY;
    spring(this.heave, wantY, FLOAT.heaveFreq / sz, FLOAT.heaveDamp + d * 0.4, dt);
    // ângulos: da superfície, mais o comportamento de quem anda
    const wavePitch = Math.atan2(hBow - hStern, 2 * a) * (1 - d * 0.85);
    const waveRoll = Math.atan2(hPort - hStar, 2 * b) * 0.85 * (1 - d * 0.9);
    const squat = (FLOAT.squat * v) / sz;
    // curva para boreste (rumo crescendo): o casco aderna para fora, bombordo desce (jogo negativo)
    const heel = -this.turn * v * FLOAT.heel * (this.submarine ? 0.5 : 1);
    const surge = -this.accel * FLOAT.surge;
    // submarino: a proa aponta para onde vai (desce mergulhando, sobe emergindo)
    const plane = this.submarine ? (d - this.depthWant) * 0.12 : 0;
    const wantPitch = clamp(wavePitch + squat + surge + plane, FLOAT.maxPitch);
    const wantRoll = clamp(waveRoll + heel, FLOAT.maxRoll);
    spring(this.pitchS, wantPitch, FLOAT.angleFreq / sz, FLOAT.angleDamp + d * 0.4, dt);
    spring(this.rollS, wantRoll, (FLOAT.angleFreq * 0.85) / sz, FLOAT.angleDamp + d * 0.4, dt);
    this.pose.y = this.heave.x;
    this.pose.pitch = clamp(this.pitchS.x, FLOAT.maxPitch);
    this.pose.roll = clamp(this.rollS.x, FLOAT.maxRoll);
    this.pose.depth = d;
    this.wake(dt, x, z, c, s, step);
    return this.pose;
  }

  private updateDepth(dt: number, v: number, x: number, z: number, facing: number): void {
    const S = FLOAT.sub;
    if (v > 0.5) {
      this.movingFor += dt;
      this.stillFor = 0;
    } else if (v < 0.25) {
      this.stillFor += dt;
      this.movingFor = 0;
    }
    const before = this.depthWant;
    if (this.movingFor > S.diveAfter) this.depthWant = 1;
    else if (this.stillFor > S.surfaceAfter) this.depthWant = 0;
    const fx = this.field.fx;
    if (fx && before !== this.depthWant) {
      if (this.depthWant === 1) fx.diving(x, z, facing, this.hull.length);
      else fx.surfacing(x, z, facing, this.hull.length, S.dive);
    }
    // descida e subida suaves (devagar no começo e no fim)
    const step = dt / S.dive;
    const prev = this.depth;
    this.depth = this.depth < this.depthWant ? Math.min(this.depthWant, this.depth + step) : Math.max(this.depthWant, this.depth - step);
    // a vela rompe a superfície: espuma e bolhas enquanto desce
    if (fx && this.depth > 0 && this.depth < 1 && prev !== this.depth && Math.random() < dt * 6) {
      fx.bubbles(x + (Math.random() - 0.5) * this.hull.length * 0.6, z + (Math.random() - 0.5) * this.hull.beam, 1);
    }
  }

  /** Esteira: espuma pelo caminho real, proporcional à velocidade; parado, nada novo. */
  private wake(dt: number, x: number, z: number, c: number, s: number, step: number): void {
    const fx = this.field.fx;
    if (!fx) return;
    const { length: L, beam: B } = this.hull;
    const v = Math.abs(this.speed);
    const d = this.depth;
    // casco parado: a água bate no costado de vez em quando (espuma fraca rente ao casco)
    this.lap -= dt;
    if (v < 0.3 && d < 0.5) {
      if (this.lap <= 0) {
        this.lap = 1.4 + Math.random() * 1.6;
        this.side = -this.side;
        const along = (Math.random() - 0.5) * L * 0.7;
        fx.stamp({ x: x + c * along - s * B * 0.55 * this.side, z: z + s * along + c * B * 0.55 * this.side, life: 3.5, r0: B * 0.25, r1: B * 0.55, foam: 0.18, rough: 0.25 });
      }
      return;
    }
    if (v < 0.15) return;
    this.travel += Math.abs(step);
    const spacing = Math.min(0.7, Math.max(0.22, L * 0.07)) * (d > 0.6 ? 0.6 : 1);
    if (this.travel < spacing) return;
    this.travel %= spacing;
    const k = Math.min(1, v / 4);
    const dir = Math.sign(this.speed) || 1;
    const back = -dir;
    if (d > 0.6) {
      // submerso: só a vela e o periscópio riscam a água (rastro fino) e a hélice mexe a água por baixo
      const sx = x + c * L * 0.08;
      const sz2 = z + s * L * 0.08;
      fx.stamp({ x: sx, z: sz2, vx: c * back * 0.3, vz: s * back * 0.3, life: 4 + 3 * k, r0: B * 0.3, r1: B * 0.75, foam: 0.22 * k, rough: 0.5 * k, stretch: 1.6 });
      fx.stamp({ x: x - c * L * 0.5, z: z - s * L * 0.5, life: 5, r0: B * 0.4, r1: B * 1.2, foam: 0.05, rough: 0.55 * k, kind: StampKind.Boil });
      return;
    }
    const life = 5 + 6 * k;
    // turbilhão da hélice atrás da popa: largo, forte e que se abre
    const px = x - c * dir * L * 0.5;
    const pz = z - s * dir * L * 0.5;
    fx.stamp({ x: px, z: pz, vx: c * back * v * 0.25, vz: s * back * v * 0.25, life, r0: B * 0.35, r1: B * (0.9 + 0.8 * k), foam: 0.3 * k + 0.08, rough: 0.7 * k, stretch: 1.4 });
    // ondas de Kelvin: espuma nascida nos ombros da proa, empurrada para fora e para trás (braços do "V")
    if (d < 0.3) {
      const bx = x + c * dir * L * 0.32;
      const bz = z + s * dir * L * 0.32;
      for (const sd of [-1, 1]) {
        const nx = -s * sd;
        const nz = c * sd;
        const out = v * 0.32;
        fx.stamp({
          x: bx + nx * B * 0.5,
          z: bz + nz * B * 0.5,
          vx: nx * out + c * back * v * 0.12,
          vz: nz * out + s * back * v * 0.12,
          life: life * 0.8,
          r0: B * 0.15,
          r1: B * (0.4 + 0.3 * k),
          foam: 0.2 * k,
          rough: 0.45 * k,
          stretch: 1.8,
        });
      }
      // onda da proa: espuma colada na roda de proa
      fx.stamp({ x: x + c * dir * L * 0.47, z: z + s * dir * L * 0.47, life: 1.2, r0: B * 0.3, r1: B * 0.45, foam: 0.35 * k, rough: 0.3 * k });
    }
  }
}

function clamp(v: number, m: number): number {
  return Math.max(-m, Math.min(m, v));
}
