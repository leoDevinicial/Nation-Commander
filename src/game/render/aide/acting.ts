/**
 * Atuação do ajudante de ordens (29/12). A boca é função direta do segundo da voz (nenhum filtro entre o som e o lábio, então ela não atrasa); a
 * expressão é marcada fala por fala, em poses que ele alcança e segura, como num desenho animado. Não sabe nada de three.js.
 */
import { LOOK_KEYS, MOUTH_KEYS, restLook, restMouth, type Look, type Mouth } from './face.ts';
import type { Lips } from './lips.ts';

/** Forma da boca por som: [valor, quanto o som exige aquilo]. O que falta vem dos vizinhos: num "tu", o T já sai de bico. */
type Shape = Partial<Record<keyof Mouth, readonly [number, number]>>;
// prettier-ignore
const VOWEL = (jaw: number, wide: number, round: number, up: number, low: number): Shape => ({ jaw: [jaw, 1], wide: [wide, 1], round: [round, 1], up: [up, 1], low: [low, 1], seal: [0, 1], bite: [0, 1], tongue: [0, 0.6] });
// prettier-ignore
const SOUNDS: Record<string, Shape> = {
  a: VOWEL(0.78, 0.2, 0, 0.3, 0.5), A: VOWEL(0.52, 0.12, 0, 0.2, 0.35), E: VOWEL(0.56, 0.5, 0, 0.35, 0.5), e: VOWEL(0.36, 0.62, 0, 0.35, 0.45), i: VOWEL(0.16, 0.95, 0, 0.35, 0.45), I: VOWEL(0.2, 0.75, 0, 0.3, 0.4),
  O: VOWEL(0.62, 0, 0.5, 0.2, 0.3), o: VOWEL(0.36, 0, 0.85, 0.1, 0.15), 2: VOWEL(0.3, 0, 0.75, 0.15, 0.2), u: VOWEL(0.15, 0, 1, 0.1, 0.1), U: VOWEL(0.18, 0, 0.9, 0.1, 0.1), y: VOWEL(0.12, 0, 1, 0.15, 0.15),
  w: { jaw: [0.12, 1], round: [1, 1.4], wide: [0, 1], low: [0.1, 0.6] }, j: { jaw: [0.14, 0.8], wide: [0.75, 0.8], low: [0.35, 0.6], up: [0.3, 0.5] },
  m: { seal: [1, 5], jaw: [0.08, 1.2], up: [0, 2], low: [0, 2] }, p: { seal: [1, 5], jaw: [0.06, 1.2], up: [0, 2], low: [0, 2] },
  f: { bite: [1, 5], jaw: [0.08, 1.4], up: [0.35, 2], low: [0, 2], seal: [0, 1] }, v: { bite: [1, 5], jaw: [0.1, 1.4], up: [0.3, 2], low: [0, 2], seal: [0, 1] },
  t: { jaw: [0.14, 0.8], tongue: [1, 3], low: [0.25, 0.4], seal: [0, 1] }, n: { jaw: [0.17, 0.7], tongue: [1, 3], low: [0.25, 0.4], seal: [0, 1] }, T: { jaw: [0.16, 0.9], tongue: [1.4, 3], up: [0.3, 0.8], seal: [0, 1] },
  s: { jaw: [0.05, 1.2], wide: [0.45, 0.5], low: [0.45, 0.9], up: [0.3, 0.6], seal: [0, 1] }, S: { jaw: [0.09, 1.1], round: [0.62, 1], low: [0.45, 1], up: [0.4, 1], seal: [0, 1] },
  k: { jaw: [0.24, 0.4], seal: [0, 1] }, r: { jaw: [0.24, 0.4], tongue: [0.5, 0.6], seal: [0, 1] }, _: { jaw: [0, 1], wide: [0, 0.6], round: [0, 0.8], up: [0, 1], low: [0, 1], seal: [0, 1], bite: [0, 1], tongue: [0, 1] },
};
/** O olho aceita a boca um pouco antes do som, nunca depois. */
const LEAD = 0.035;

export interface Sound {
  at: number;
  end: number;
  s: string;
}

/** Uma fala pronta para tocar. */
export interface Track {
  secs: number;
  sounds: Sound[];
  /** Trechos entre pausas: começo, fim e o instante da sílaba mais forte. */
  phrases: { at: number; end: number; beat: number }[];
  force: (t: number) => number;
}

export function readLips(l: Lips): Track {
  let t = 0;
  const at = l.gaps.map((g) => (t += g / 100));
  const sounds = [...l.sounds].map((s, i) => ({
    s,
    at: at[i]!,
    end: at[i + 1] ?? l.secs,
  }));
  const power = [...l.force].map((c) => parseInt(c, 36) / 35);
  const force = (x: number): number => {
    const i = x / 0.04 - 0.5;
    const a = Math.floor(i);
    return (power[a] ?? 0) * (1 - (i - a)) + (power[a + 1] ?? 0) * (i - a);
  };
  const phrases: Track['phrases'] = [];
  let best = 0;
  sounds.forEach((q, i) => {
    if (q.s === '_') return;
    if (i === 0 || sounds[i - 1]!.s === '_') {
      phrases.push({ at: q.at, end: q.end, beat: q.at });
      best = 0;
    }
    const p = phrases[phrases.length - 1]!;
    p.end = q.end;
    const k = 'aAeEiIoOuUy2'.includes(q.s) ? (q.end - q.at) * force((q.at + q.end) / 2) : 0;
    if (k > best) {
      best = k;
      p.beat = (q.at + q.end) / 2;
    }
  });
  return { secs: l.secs, sounds, phrases, force };
}

/** Boca no segundo `t` da fala. `loud` abre mais (grito). */
export function mouthAt(track: Track, t: number, loud: number, out: Mouth): Mouth {
  const at = t + LEAD;
  const sum = SUM;
  for (const k of MOUTH_KEYS) out[k] = sum[k] = 0;
  let total = 0;
  for (const q of track.sounds) {
    if (q.end < at - 0.3) continue;
    if (q.at > at + 0.3) break;
    const shape = SOUNDS[q.s] ?? SOUNDS._!;
    const half = (q.end - q.at) / 2;
    const off = Math.max(0, Math.abs(at - (q.at + half)) - half * 0.55);
    // sons longos se espalham mais; nenhum tão pouco que a boca pule
    const reach = 0.032 + Math.min(0.05, half * 0.45);
    const w = Math.exp(-((off / reach) ** 2)) + 1e-5;
    total += w;
    for (const k in shape) {
      const key = k as keyof Mouth;
      const [v, want] = shape[key]!;
      out[key] += v * w * want;
      sum[key] += w * want;
    }
  }
  if (!total) return out;
  // voz fraca, boca menor: a força da gravação manda na abertura
  const size = (0.68 + 0.42 * track.force(t)) * loud;
  for (const k of MOUTH_KEYS) out[k] = sum[k] ? out[k] / sum[k] : 0;
  out.jaw *= size;
  out.low *= size;
  out.up *= 0.5 + 0.5 * size;
  // lábio que fecha, fecha de vez
  out.seal = ss(0.35, 0.8, out.seal);
  out.bite = ss(0.3, 0.8, out.bite);
  out.jaw *= 1 - 0.45 * Math.max(out.seal, out.bite);
  return out;
}
const SUM = restMouth();

/** Pose: o que muda em relação ao rosto em repouso, mais a cabeça (baixar, girar, tombar) e o corpo (subir os ombros, vir à frente). */
interface Pose extends Partial<Look> {
  pitch?: number;
  yaw?: number;
  roll?: number;
  lift?: number;
  lean?: number;
}
/** Como ele diz cada fala: uma pose por trecho entre pausas e a que fica depois dela. */
interface Score {
  phrases: readonly Pose[];
  after: Pose;
  /** Força do aceno na sílaba mais forte. */
  nod: number;
  loud?: number;
}
const STERN: Pose = { frown: 0.55, squint: 0.3 };
const WARM: Pose = {
  smileR: 0.55,
  smileL: 0.25,
  squint: 0.35,
  browL: 0.15,
  browR: 0.3,
};
const SHOUT: Pose = {
  frown: 1,
  squint: 0.25,
  sneer: 0.75,
  lid: 1.12,
  pitch: 0.06,
  lean: 0.3,
  lift: 0.12,
};
// prettier-ignore
const SCORES: Record<string, Score> = {
  // chega, reconhece quem manda e, no fim, mostra o país com orgulho
  '1.1': { nod: 0.1, phrases: [{ browL: 0.45, browR: 0.6, smileR: 0.3, lid: 1.1, pitch: -0.05 }, { ...WARM, pitch: 0.05, roll: -0.05 }, { ...WARM, yaw: 0.35, gazeX: 0.2 }], after: WARM },
  'aviso-war_us': { nod: 0.12, loud: 1.3, phrases: [{ ...SHOUT, yaw: -0.06 }], after: { ...STERN, frown: 0.9, lift: 0.08 } },
  // viu primeiro: os olhos vão ao inimigo e voltam
  '5.1': { nod: 0.1, loud: 1.15, phrases: [{ browL: 0.6, browR: 0.6, lid: 1.25, frown: 0.3, lean: 0.12 }, { ...STERN, yaw: 0.28, gazeX: 0.28, lid: 1.08 }], after: STERN },
  // baixa os olhos para o mapa, depois manda
  '5.2': { nod: 0.07, phrases: [{ frown: 0.25, gazeY: -0.24, pitch: 0.12, yaw: -0.08 }, { ...STERN, browR: 0.35, lean: 0.1 }], after: { ...STERN, browR: 0.35 } },
  '5.3': { nod: 0.1, phrases: [{ browL: 0.35, browR: 0.35, lid: 0.95, pitch: -0.05, lift: -0.05 }, { ...WARM, smileR: 0.8, smileL: 0.5, roll: 0.05 }], after: { ...WARM, smileR: 0.7, smileL: 0.4 } },
  '1.2': { nod: 0.05, phrases: [{ browR: 0.35, browL: 0.2, yaw: 0.12 }, { gazeY: -0.2, pitch: 0.08, gazeX: -0.12 }, { browR: 0.3, browL: 0.3 }], after: { browR: 0.35, smileR: 0.25 } },
  '4.3': { nod: 0.08, phrases: [{ browL: 0.3, browR: 0.5, yaw: -0.2, gazeX: -0.15 }, { ...STERN, frown: 0.35 }], after: { frown: 0.25, browR: 0.3 } },
  'aviso-attack': { nod: 0.12, loud: 1.3, phrases: [{ browL: 0.7, browR: 0.7, worry: 0.6, lid: 1.35, yaw: 0.3, gazeX: 0.15, lift: 0.1 }, { ...SHOUT }], after: { ...STERN, frown: 0.85, worry: 0.2 } },
  // orgulho contido: sorri e fecha com um aceno
  '9.4': { nod: 0.11, phrases: [{ browL: 0.6, browR: 0.6, lid: 1.15, smileR: 0.75, smileL: 0.7, pitch: -0.09, lift: 0.08 }, { ...WARM, smileR: 0.75, smileL: 0.5, roll: -0.05 }], after: { ...WARM, smileR: 0.75, smileL: 0.5, pitch: 0.04 } },
};
const PLAIN: Score = { phrases: [{}], after: {}, nod: 0.05 };

/** Molas: vezes por segundo e quanto passam do ponto (1 = nada). A testa responde antes da cabeça. */
const EXTRA = ['pitch', 'yaw', 'roll', 'lift', 'lean'] as const;
type Key = keyof Look | (typeof EXTRA)[number];
const KEYS: readonly Key[] = [...LOOK_KEYS, ...EXTRA];
// prettier-ignore
const FEEL: Record<Key, readonly [number, number]> = {
  browL: [4.6, 0.72], browR: [4.2, 0.72], frown: [4.6, 0.8], worry: [4, 0.8], lid: [6, 0.8], squint: [4, 0.9], smileL: [2.6, 0.9], smileR: [3, 0.85], sneer: [4.5, 0.8], gazeX: [11, 1], gazeY: [11, 1],
  pitch: [2.7, 0.7], yaw: [2.3, 0.78], roll: [1.9, 0.8], lift: [2, 0.8], lean: [1.8, 0.85],
};

const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
function ss(a: number, b: number, t: number): number {
  const x = clamp((t - a) / (b - a));
  return x * x * (3 - 2 * x);
}

/** O que a cena pede ao ajudante agora. */
export interface Direction {
  /** Qual fala é (`null`: calado). */
  line: string | null;
  track: Track | null;
  /** Segundo da fala que se ouve. */
  at: number;
  /** Pose de cena, por cima da fala: para onde olha antes de falar, por exemplo. */
  stage: Pose | null;
  /** Segundos desde o clarão que o assustou; infinito, nada. */
  shock: number;
  /** Animações reduzidas: cabeça e corpo quase parados. */
  still: boolean;
}

export class Acting {
  readonly mouth = restMouth();
  readonly look = restLook();
  /** Cabeça: baixar, girar, tombar; corpo: ombros e avanço. */
  readonly head = { pitch: 0, yaw: 0, roll: 0, lift: 0, lean: 0 };
  private readonly x = new Float64Array(KEYS.length);
  private readonly v = new Float64Array(KEYS.length);
  private readonly want = {} as Record<Key, number>;
  private clock = 0;
  private blinkAt = 1.6;
  private spot = '';
  private held: Score = PLAIN;
  private fresh = true;

  constructor(private readonly random: () => number = Math.random) {}

  step(dt: number, d: Direction): void {
    const t = (this.clock += dt);
    const { want } = this;
    for (const k of KEYS) want[k] = 0;
    want.lid = 1;
    const score = d.line ? (SCORES[d.line] ?? PLAIN) : null;
    if (score) this.held = score;
    let spot = 'calado';
    if (score && d.track) {
      const { phrases } = d.track;
      // a expressão chega um pouco antes da palavra: primeiro ele sente, depois diz
      let i = 0;
      while (i + 1 < phrases.length && d.at > phrases[i + 1]!.at - 0.16) i++;
      const over = d.at > phrases[phrases.length - 1]!.end + 0.05;
      this.put(over ? score.after : score.phrases[Math.min(i, score.phrases.length - 1)]!);
      spot = over ? 'fim' : `${d.line}${i}`;
      // um aceno por trecho, na sílaba mais forte
      const b = d.at - phrases[i]!.beat;
      const hit = over ? 0 : ss(-0.2, -0.02, b) * (1 - ss(0.02, 0.4, b));
      want.pitch += score.nod * hit;
      want.browL += 0.25 * hit;
      want.browR += 0.25 * hit;
      mouthAt(d.track, d.at, score.loud ?? 1, this.mouth);
    } else {
      this.put(this.held.after);
      // a boca volta ao repouso sem pressa
      for (const k of MOUTH_KEYS) this.mouth[k] *= Math.exp(-dt * 14);
    }
    if (d.stage) this.put(d.stage, true);

    // susto: tudo fecha num golpe, os olhos abrem depois
    if (!d.still && d.shock >= 0 && d.shock < 1.1) {
      const shut = ss(0, 0.05, d.shock) * (1 - ss(0.16, 0.34, d.shock));
      const fear = ss(0.16, 0.3, d.shock) * (1 - ss(0.65, 1.1, d.shock));
      want.frown = Math.max(want.frown, shut);
      want.squint += 1.1 * shut;
      want.sneer += 0.7 * shut;
      want.lid = Math.min(want.lid, 1 - 0.95 * shut) + 0.4 * fear;
      want.browL += 0.7 * fear;
      want.browR += 0.7 * fear;
      want.worry += 0.6 * fear;
      want.pitch += 0.2 * shut - 0.04 * fear;
      want.yaw -= 0.22 * shut;
      want.roll += 0.14 * shut;
      want.lift += 0.2 * shut + 0.1 * fear;
    }
    // pisca quando muda de ideia (trecho novo) ou depois de um bom tempo; nunca ao acaso no meio da palavra
    if (spot !== this.spot) {
      if (this.spot && t > this.blinkAt - 2.2) this.blinkAt = t;
      this.spot = spot;
    }
    const b = t - this.blinkAt;
    if (b > 0.24) this.blinkAt = t + 2.6 + this.random() * 2;
    const blink = b > 0 ? ss(0, 0.07, b) * (1 - ss(0.1, 0.22, b)) : 0;

    // respiração discreta no corpo: a cabeça não fica boiando
    want.lift += 0.018 * Math.sin(t * 1.5);
    if (d.still) for (const k of EXTRA) want[k] *= 0.3;
    this.settle(dt);
    this.look.lid = Math.max(0, this.look.lid * (1 - blink));
  }

  private put(p: Pose, over = false): void {
    for (const k in p) {
      const key = k as Key;
      if (over || key === 'lid') this.want[key] = p[key]!;
      else this.want[key] += p[key]!;
    }
  }

  /** Mola resolvida exata: qualquer ritmo de quadros dá o mesmo movimento e ela nunca estoura. */
  private settle(dt: number): void {
    const { x, v, want } = this;
    KEYS.forEach((k, i) => {
      const to = want[k];
      if (this.fresh) x[i] = to;
      const [hz, z] = FEEL[k];
      const w = hz * 2 * Math.PI;
      const a = x[i]! - to;
      const b = v[i]!;
      const e = Math.exp(-z * w * dt);
      if (z >= 1) {
        const c = b + w * a;
        x[i] = to + (a + c * dt) * e;
        v[i] = (b - w * c * dt) * e;
      } else {
        const wd = w * Math.sqrt(1 - z * z);
        const c = (b + z * w * a) / wd;
        const [co, si] = [Math.cos(wd * dt), Math.sin(wd * dt)];
        x[i] = to + e * (a * co + c * si);
        v[i] = e * ((c * wd - z * w * a) * co - (a * wd + z * w * c) * si);
      }
    });
    this.fresh = false;
    LOOK_KEYS.forEach((k, i) => (this.look[k] = x[i]!));
    EXTRA.forEach((k, i) => (this.head[k] = x[LOOK_KEYS.length + i]!));
    // os olhos chegam antes e seguram o alvo enquanto a cabeça vai atrás
    this.look.gazeX = clamp(this.look.gazeX + (want.yaw - this.head.yaw), -0.45, 0.45);
    this.look.gazeY = clamp(this.look.gazeY + (this.head.pitch - (want.gazeY < 0 ? this.head.pitch * 0.5 : 0)) * 0.9, -0.3, 0.25);
  }
}
