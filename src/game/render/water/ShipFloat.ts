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
 * - Perfil por classe (14/12, `SHIP_PROFILES`): o barco é leve (mola rápida e pouco amortecida, proa que sobe, aderna
 *   na curva e balança parado), o navio é o meio-termo, o porta-aviões é contido (quase não aderna nem balança) e o
 *   submarino é pesado e liso. O mergulho e a subida andam em curva suave (devagar no começo e no fim), e a proa
 *   embica pela velocidade da descida, não pela distância que falta.
 */

/** Classe de movimento do casco. */
export type ShipClass = 'boat' | 'ship' | 'destroyer' | 'capital' | 'carrier' | 'sub';

export interface ShipProfile {
  /** Multiplica a frequência das molas (mais = responde mais rápido). */
  freq: number;
  /** Amortecimento das molas (1 = crítico; abaixo passa do ponto e assenta). */
  damp: number;
  /** Quanto o casco sente a inclinação da onda (0–1+). */
  wave: number;
  /** Multiplicadores da proa que sobe, do adernar na curva e do caturro na aceleração. */
  squat: number;
  heel: number;
  surge: number;
  /** Balanço parado (rad) e o período dele (s): o mar nunca está liso de todo. */
  idle: number;
  idlePeriod: number;
  /** Tempo do rumo desenhado alcançar o da simulação (s) e amortecimento do giro: inércia na guinada. */
  yawTime: number;
  yawDamp: number;
  /** Espuma da esteira (multiplica a intensidade). */
  wake: number;
}

export const SHIP_PROFILES: Record<ShipClass, ShipProfile> = {
  boat: { freq: 1.2, damp: 0.42, wave: 1.1, squat: 1.8, heel: 1.5, surge: 1.4, idle: 0.018, idlePeriod: 3.2, yawTime: 0.35, yawDamp: 0.8, wake: 0.85 },
  ship: { freq: 1, damp: 0.55, wave: 1, squat: 1, heel: 1, surge: 1, idle: 0.008, idlePeriod: 5.5, yawTime: 0.7, yawDamp: 0.95, wake: 1 },
  // contratorpedeiro de 1918: comprido, estreito e leve; aderna na curva e deixa esteira forte
  destroyer: { freq: 1.1, damp: 0.5, wave: 1.05, squat: 1.25, heel: 1.5, surge: 1.15, idle: 0.011, idlePeriod: 4.4, yawTime: 0.6, yawDamp: 0.92, wake: 1.2 },
  // encouraçado de 1910: muito peso de blindagem e torres; vira devagar e quase não aderna
  capital: { freq: 0.86, damp: 0.7, wave: 0.72, squat: 0.6, heel: 0.65, surge: 0.65, idle: 0.0045, idlePeriod: 7.5, yawTime: 1.15, yawDamp: 1, wake: 1.15 },
  carrier: { freq: 0.8, damp: 0.8, wave: 0.6, squat: 0.45, heel: 0.45, surge: 0.5, idle: 0.003, idlePeriod: 9, yawTime: 1.3, yawDamp: 1, wake: 1.25 },
  sub: { freq: 0.85, damp: 0.72, wave: 0.9, squat: 0.6, heel: 0.6, surge: 0.7, idle: 0.004, idlePeriod: 7, yawTime: 0.95, yawDamp: 1, wake: 0.9 },
};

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
  /** Velocidade atual do casco (u/s, com sinal), medida pelo caminho desenhado. */
  get velocity(): number {
    return this.speed;
  }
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
  /**
   * Submarino de 1914: era um barco de superfície que mergulhava para atacar. Com `cruises`, a marcha não o faz mergulhar;
   * quem decide é `alarm` (alvo na mira ou torpedo recém-disparado).
   */
  cruises = false;
  alarm = false;
  private clock = Math.random() * 20;
  /** Submarino: profundidade sem a curva (anda em linha) e a velocidade da descida (para o embicar). */
  private depthLin = 0;
  private depthRate = 0;
  readonly profile: ShipProfile;
  private lastX = NaN;
  private lastZ = NaN;
  readonly pose: FloatPose = { y: WATER.level, pitch: 0, roll: 0, depth: 0 };

  constructor(
    readonly hull: HullSize,
    readonly submarine: boolean,
    private readonly field: WaterField = waterField,
    cls: ShipClass = submarine ? 'sub' : 'ship',
  ) {
    this.profile = SHIP_PROFILES[cls];
  }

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
    const P = this.profile;
    this.clock += dt;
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
    spring(this.heave, wantY, (FLOAT.heaveFreq * P.freq) / sz, P.damp * (FLOAT.heaveDamp / 0.55) + d * 0.3, dt);
    // ângulos: da superfície, mais o comportamento de quem anda
    const wavePitch = Math.atan2(hBow - hStern, 2 * a) * (1 - d * 0.85) * P.wave;
    const waveRoll = Math.atan2(hPort - hStar, 2 * b) * 0.85 * (1 - d * 0.9) * P.wave;
    const squat = (FLOAT.squat * v * P.squat) / sz;
    // curva para boreste (rumo crescendo): o casco aderna para fora, bombordo desce (jogo negativo)
    const heel = -this.turn * v * FLOAT.heel * P.heel;
    const surge = -this.accel * FLOAT.surge * P.surge;
    // submarino: a proa embica pela velocidade da descida (para baixo mergulhando, para cima emergindo)
    const plane = this.submarine ? -this.depthRate * FLOAT.sub.dive * 0.09 : 0;
    // balanço parado: duas ondas lentas fora de fase, some com a marcha e no fundo
    const calm = (1 - Math.min(1, v / 1.5)) * (1 - d);
    const w = (Math.PI * 2) / P.idlePeriod;
    const idleRoll = P.idle * calm * Math.sin(this.clock * w);
    const idlePitch = P.idle * 0.45 * calm * Math.sin(this.clock * w * 0.71 + 1.3);
    const wantPitch = clamp(wavePitch + squat + surge + plane + idlePitch, FLOAT.maxPitch);
    const wantRoll = clamp(waveRoll + heel + idleRoll, FLOAT.maxRoll);
    spring(this.pitchS, wantPitch, (FLOAT.angleFreq * P.freq) / sz, P.damp * (FLOAT.angleDamp / 0.55) + d * 0.3, dt);
    spring(this.rollS, wantRoll, (FLOAT.angleFreq * 0.85 * P.freq) / sz, P.damp * (FLOAT.angleDamp / 0.55) + d * 0.3, dt);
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
    if (this.cruises) this.depthWant = this.alarm ? 1 : 0;
    else if (this.movingFor > S.diveAfter) this.depthWant = 1;
    else if (this.stillFor > S.surfaceAfter) this.depthWant = 0;
    const fx = this.field.fx;
    if (fx && before !== this.depthWant) {
      if (this.depthWant === 1) fx.diving(x, z, facing, this.hull.length);
      else fx.surfacing(x, z, facing, this.hull.length, S.dive);
    }
    // descida e subida suaves: a fração anda em linha e a cota segue a curva (devagar no começo e no fim)
    const step = dt / S.dive;
    const prev = this.depth;
    const lin = this.depthLin;
    this.depthLin = lin < this.depthWant ? Math.min(this.depthWant, lin + step) : Math.max(this.depthWant, lin - step);
    const t = this.depthLin;
    this.depth = t * t * (3 - 2 * t);
    this.depthRate = (this.depth - prev) / dt;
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
    const k = Math.min(1, v / 4) * this.profile.wake;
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
    // os carimbos se somam pelo caminho: cada um leva pouca espuma, então o miolo é denso perto da popa e se
    // desfaz em fios mais atrás (13/12)
    fx.stamp({ x: px, z: pz, vx: c * back * v * 0.25, vz: s * back * v * 0.25, life, r0: B * 0.35, r1: B * (0.9 + 0.8 * k), foam: 0.15 * k + 0.04, rough: 0.7 * k, stretch: 1.4 });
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
