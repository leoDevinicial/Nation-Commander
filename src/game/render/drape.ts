import * as THREE from 'three';

/**
 * Caimento dos trajes de pano (25/12, `docs/TECIDO_DOS_TRAJES.md`): peso, inércia e contato do tecido com o corpo, só no
 * desenho. Híbrido, porque simular a malha inteira por soldado não cabe num RTS no navegador:
 *
 * - aqui, poucas molas por soldado: um ponto solto em cada peça (tronco, capuz, mangas, pernas), que segue o osso com o
 *   atraso do material, e quatro panos de saia (frente e costas, direita e esquerda) que caem pela gravidade e são
 *   empurrados pelas coxas;
 * - na placa de vídeo (`withDrape`, `materials.ts`), cada vértice se move conforme a folga que a costura lhe deu
 *   (`aCloth`): o pano sai para o lado que puxa e, do outro, encosta no corpo.
 *
 * Nada aqui lê nem muda a simulação do jogo.
 */
export interface Fabric {
  /** Rapidez com que o pano solto volta ao lugar (rad/s): leve responde logo, pesado demora. */
  freq: number;
  /** Amortecimento (fração do crítico): baixo balança mais de uma vez, alto só assenta. */
  damp: number;
  /** Arrasto do ar (1/s): o pano leve fica para trás enquanto o soldado anda. */
  drag: number;
  /** Quanto o pano solto pende pelo próprio peso (unidades do modelo). */
  sag: number;
  /** Até onde o pano solto se afasta do lugar. */
  reach: number;
  /** Rigidez da saia: 0 pende reta para o chão, 1 acompanha a inclinação do tronco. */
  stiff: number;
  /** Rapidez da saia ao cair e balançar (rad/s). */
  swing: number;
  /** Altura dos vincos que se formam ao dobrar. */
  crease: number;
}

/**
 * Valores de desenho, afinados no olho para os materiais se distinguirem lado a lado; não são medidas de laboratório.
 * `wool` ainda não veste ninguém: é a referência de pano pesado da comparação e dos capotes da próxima etapa.
 */
export const FABRICS = {
  /** Lona de linho pintada (1914): armada, dobra em poucos vincos fundos e assenta logo. */
  canvas: { freq: 17, damp: 0.62, drag: 0.4, sag: 0.005, reach: 0.014, stiff: 0.55, swing: 10, crease: 1.25 },
  /** Algodão estampado (Tarnhemd de 1939): leve, solto, responde ao passo e balança antes de assentar. */
  cotton: { freq: 11, damp: 0.34, drag: 1.7, sag: 0.008, reach: 0.032, stiff: 0.12, swing: 7.5, crease: 0.8 },
  /** Lã grossa: pende mais, demora a sair e a parar, quase não balança. */
  wool: { freq: 7, damp: 0.85, drag: 0.5, sag: 0.012, reach: 0.024, stiff: 0.3, swing: 5, crease: 0.6 },
} satisfies Record<string, Fabric>;

/** O que o shader lê por instância: `sway` = ângulos dos quatro panos da saia; `lag` = deslocamento do pano solto e vinco. */
export class DrapeData {
  readonly sway: Float32Array;
  readonly lag: Float32Array;
  constructor(count: number) {
    this.sway = new Float32Array(count * 4);
    this.lag = new Float32Array(count * 4);
  }
}

const STEP = 1 / 50;
const MAX_STEPS = 8;
/** Fim de curso da saia (rad): um pouco além da coxa na horizontal. */
const MAX_SWAY = 1.9;
/** Folga entre a coxa e o pano (rad), na frente e atrás. */
export const SLACK = { front: 0.2, back: 0.16 } as const;

const at = new THREE.Vector3();
const off = new THREE.Vector3();
const turn = new THREE.Matrix4();

/** Um ponto de pano preso por mola a um lugar do corpo, no referencial do chão. */
class Loose {
  readonly p = new THREE.Vector3();
  readonly v = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private set = false;

  step(to: THREE.Vector3, dt: number, f: Fabric): void {
    // primeira vez, ou salto (teletransporte, volta de fora do quadro): começa assentado
    if (!this.set || to.distanceToSquared(this.last) > 0.36) {
      this.set = true;
      this.p.copy(to);
      this.v.set(0, 0, 0);
      this.last.copy(to);
      return;
    }
    if (dt <= 0) return;
    const n = Math.min(MAX_STEPS, Math.ceil(dt / STEP));
    const h = Math.min(dt / n, 1 / 25);
    const k = f.freq * f.freq;
    const c = 2 * f.damp * f.freq;
    for (const a of ['x', 'y', 'z'] as const) {
      const from = this.last[a];
      const va = (to[a] - from) / dt;
      for (let i = 1; i <= n; i++) {
        const goal = from + ((to[a] - from) * i) / n;
        this.v[a] += (k * (goal - this.p[a]) + c * (va - this.v[a]) - f.drag * this.v[a]) * h;
        this.p[a] += this.v[a] * h;
      }
    }
    this.last.copy(to);
    // o pano tem comprimento: chega ao fim da folga e vai junto
    off.subVectors(this.p, to);
    const d = off.length();
    if (d > f.reach) this.p.copy(to).addScaledVector(off, f.reach / d);
  }
}

/** Peças soltas de um soldado, na ordem em que `UnitVisuals` as passa. */
export const LOOSE = { torso: 0, head: 1, upper: 2, fore: 4, leg: 6, count: 10 } as const;

export class SoldierDrape {
  private readonly spots = Array.from({ length: LOOSE.count }, () => new Loose());
  /** Panos da saia: frente direita, frente esquerda, costas direita, costas esquerda (ângulo do quadril, + = para a frente). */
  readonly flaps = [0, 1, 2, 3].map(() => ({ x: 0, v: 0, lim: 0 }));

  constructor(readonly fabric: Fabric) {}

  /**
   * Pano solto de uma peça: `body` leva o corpo da tropa ao chão, `m` é a peça no corpo e `anchor`, o lugar mais solto
   * dela. `fold` (0..1) é quanto a peça está dobrada. Grava em `out` o deslocamento no referencial da peça.
   */
  hang(spot: number, body: THREE.Matrix4, m: THREE.Matrix4, anchor: readonly [number, number, number], fold: number, dt: number, out: DrapeData, slot: number): void {
    const f = this.fabric;
    turn.multiplyMatrices(body, m);
    at.set(...anchor).applyMatrix4(turn);
    const s = this.spots[spot]!;
    s.step(at, dt, f);
    off.subVectors(s.p, at);
    off.y -= f.sag;
    // para o referencial da peça (rotação: a inversa é a transposta)
    const e = turn.elements;
    const o = slot * 4;
    for (let i = 0; i < 3; i++) out.lag[o + i] = off.x * e[i * 4]! + off.y * e[i * 4 + 1]! + off.z * e[i * 4 + 2]!;
    out.lag[o + 3] = fold * f.crease;
  }

  /**
   * Saia: `thighs` são os ângulos das coxas (direita, esquerda) no referencial do tronco, `plumb` o da vertical e
   * `accel` a aceleração para a frente (unidades/s²). A coxa que sobe leva o pano da frente; quando desce, ele cai no
   * tempo dele. O mesmo atrás, com a perna que fica.
   */
  skirt(thighs: readonly [number, number], plumb: number, accel: number, dt: number, out: DrapeData, slot: number): void {
    const f = this.fabric;
    const rest = THREE.MathUtils.clamp(plumb, -1.2, 1.2) * (1 - f.stiff);
    const n = dt > 0 ? Math.min(MAX_STEPS, Math.ceil(dt / STEP)) : 0;
    const h = n ? Math.min(dt / n, 1 / 25) : 0;
    const w2 = f.swing * f.swing;
    const push = THREE.MathUtils.clamp(accel, -8, 8) * 2.2 * (1 - f.stiff * 0.6);
    for (let i = 0; i < 4; i++) {
      const p = this.flaps[i]!;
      const front = i < 2;
      const mate = this.flaps[i ^ 1]!;
      // com a coxa na horizontal o pano deita nela: a folga some
      const th = thighs[i & 1]!;
      const lim = th + (front ? -SLACK.front : SLACK.back) * Math.max(0, Math.cos(th));
      if (!n) {
        p.x = front ? Math.max(rest, lim) : Math.min(rest, lim);
        p.v = 0;
      }
      const rate = n ? (lim - p.lim) / dt : 0;
      for (let k = 0; k < n; k++) {
        // o pano é um só: cada lado puxa um pouco o vizinho
        p.v += (w2 * (rest - p.x) + w2 * 0.35 * (mate.x - p.x) - 2 * f.damp * f.swing * p.v - push) * h;
        p.x += p.v * h;
        const now = p.lim + ((lim - p.lim) * (k + 1)) / n;
        if (front ? p.x < now : p.x > now) {
          p.x = now;
          p.v = front ? Math.max(p.v, rate * 0.6) : Math.min(p.v, rate * 0.6);
        }
      }
      // quadro muito lento: o pano não dá a volta no corpo
      if (Math.abs(p.x) > MAX_SWAY) {
        p.x = Math.sign(p.x) * MAX_SWAY;
        p.v = 0;
      }
      p.lim = lim;
      out.sway[slot * 4 + i] = p.x;
    }
  }
}

const ld = new THREE.Matrix4();
/** Ângulo da coxa (matriz `thigh`) visto do tronco (`torso`), no plano do passo; + = joelho para a frente. */
export function thighAngle(torso: THREE.Matrix4, thigh: THREE.Matrix4): number {
  const t = torso.elements;
  const g = thigh.elements;
  // eixo −y da coxa no referencial do tronco
  const x = -(g[4]! * t[0]! + g[5]! * t[1]! + g[6]! * t[2]!);
  const y = -(g[4]! * t[4]! + g[5]! * t[5]! + g[6]! * t[6]!);
  return Math.atan2(x, -y);
}
/** Ângulo do prumo (para onde a gravidade puxa) visto do tronco. */
export function plumbAngle(body: THREE.Matrix4, torso: THREE.Matrix4): number {
  const e = ld.multiplyMatrices(body, torso).elements;
  return Math.atan2(-e[1]!, e[5]!);
}
/** Quanto dois ossos seguidos estão dobrados, 0 (retos) a 1 (fechados), pelo eixo `axis` (coluna) de cada um. */
export function bend(a: THREE.Matrix4, b: THREE.Matrix4, axis: 0 | 1): number {
  const i = axis * 4;
  const d = a.elements[i]! * b.elements[i]! + a.elements[i + 1]! * b.elements[i + 1]! + a.elements[i + 2]! * b.elements[i + 2]!;
  return THREE.MathUtils.clamp((1 - d) / 1.4, 0, 1);
}
