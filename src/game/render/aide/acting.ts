/**
 * Atuação das pessoas da abertura (29/12). A boca é função direta do segundo da voz (nenhum filtro entre o som e o lábio, então ela não atrasa); a
 * expressão é marcada fala por fala, contida, no tempo de cada pessoa. Não sabe nada de three.js.
 */
import { LOOK_KEYS, MANNERS, MOUTH_KEYS, restLook, restMouth, type Look, type Manner, type Mouth, type Who } from './express.ts';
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
const VOWELS = 'aAeEiIoOuUy2';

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
  /** Sílabas fortes: instante e força (1 = a maior do trecho). É nelas que a testa e a cabeça acompanham a fala. */
  beats: { at: number; k: number }[];
  force: (t: number) => number;
  /** Abertura medida na voz. */
  open: (t: number) => number;
}

export function readLips(l: Lips): Track {
  let t = 0;
  const at = l.gaps.map((g) => (t += g / 100));
  const sounds = [...l.sounds].map((s, i) => ({
    s,
    at: at[i]!,
    end: at[i + 1] ?? l.secs,
  }));
  const curve = (text: string, each: number, first: number) => {
    const v = [...text].map((c) => parseInt(c, 36) / 35);
    return (x: number): number => {
      const i = x / each - first;
      const a = Math.floor(i);
      return (v[a] ?? 0) * (1 - (i - a)) + (v[a + 1] ?? 0) * (i - a);
    };
  };
  const force = curve(l.force, 0.04, 0.5);
  const phrases: Track['phrases'] = [];
  const stress = new Map<Track['phrases'][number], number>();
  let best = 0;
  sounds.forEach((q, i) => {
    if (q.s === '_') return;
    if (i === 0 || sounds[i - 1]!.s === '_') {
      phrases.push({ at: q.at, end: q.end, beat: q.at });
      best = 0;
    }
    const p = phrases[phrases.length - 1]!;
    p.end = q.end;
    const k = VOWELS.includes(q.s) ? (q.end - q.at) * force((q.at + q.end) / 2) : 0;
    if (k > best) {
      best = k;
      stress.set(p, k);
      p.beat = (q.at + q.end) / 2;
    }
  });
  const beats: Track['beats'] = [];
  for (const p of phrases) {
    const all = sounds
      .filter((q) => q.at >= p.at && q.end <= p.end + 0.001 && VOWELS.includes(q.s))
      .map((q) => ({
        at: (q.at + q.end) / 2,
        k: ((q.end - q.at) * force((q.at + q.end) / 2)) / (stress.get(p) || 1),
      }))
      .sort((a, b) => b.k - a.k);
    const kept: Track['beats'] = [];
    for (const b of all) if (b.k > 0.5 && kept.every((o) => Math.abs(o.at - b.at) > 0.32)) kept.push(b);
    beats.push(...kept.sort((a, b) => a.at - b.at));
  }
  return {
    secs: l.secs,
    sounds,
    phrases,
    beats,
    force,
    open: curve(l.open, 0.02, 0),
  };
}

/**
 * Boca no segundo `t` da fala. `loud` abre mais (grito). Cada parte tem o próprio tempo, como na boca de verdade: o lábio que encosta é o mais
 * rápido e não espera ninguém; o bico se arma sílabas antes; o queixo é pesado e obedece ao que a gravação deixa ouvir.
 */
export function mouthAt(track: Track, t: number, loud: number, out: Mouth): Mouth {
  const at = t + LEAD;
  const sum = SUM;
  for (const k of MOUTH_KEYS) out[k] = sum[k] = 0;
  let near = 0;
  for (const q of track.sounds) {
    if (q.end < at - 0.3) continue;
    if (q.at > at + 0.35) break;
    const shape = SOUNDS[q.s] ?? SOUNDS._!;
    const half = (q.end - q.at) / 2;
    const d = at - (q.at + half);
    const off = Math.max(0, Math.abs(d) - half * 0.55);
    // sons longos se espalham mais; nenhum tão pouco que a boca pule
    const reach = 0.032 + Math.min(0.05, half * 0.45);
    const w = Math.exp(-((off / reach) ** 2)) + 1e-5;
    const quick = Math.exp(-((Math.max(0, Math.abs(d) - half * 0.7) / 0.026) ** 2)) + 1e-5;
    const early = d < 0 ? Math.exp(-((off / (reach * 1.9)) ** 2)) + 1e-5 : w;
    if (shape.seal?.[0] || shape.bite?.[0]) near = Math.max(near, w);
    for (const k in shape) {
      const key = k as keyof Mouth;
      const [v, want] = shape[key]!;
      const c = (key === 'seal' || key === 'bite' ? quick : key === 'round' ? early : w) * want;
      out[key] += v * c;
      sum[key] += c;
    }
  }
  if (!sum.jaw) return out;
  // voz fraca, boca menor: a força da gravação manda na abertura
  const size = (0.68 + 0.42 * track.force(t)) * loud;
  for (const k of MOUTH_KEYS) out[k] = sum[k] ? out[k] / sum[k] : 0;
  // o som diz a forma da boca; quanto o queixo desce, quem diz é a gravação
  // o queixo tem peso: a medida é alisada em volta do instante (antes e depois por igual, então não atrasa)
  const heard = 0.34 * track.open(at) + 0.24 * (track.open(at - 0.022) + track.open(at + 0.022)) + 0.09 * (track.open(at - 0.045) + track.open(at + 0.045));
  out.jaw = (0.64 * out.jaw + 0.28 * heard) * (0.38 + 0.77 * heard) * loud;
  out.low *= size * (0.5 + 0.5 * heard);
  out.up *= 0.5 + 0.5 * size;
  // lábio que fecha, fecha de vez
  out.seal = ss(0.3, 0.75, out.seal);
  out.bite = ss(0.3, 0.8, out.bite);
  // o lábio encosta num estalo, mas o queixo sobe até ele com calma
  out.jaw *= 1 - 0.5 * near;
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
  /** Giro do tronco e peso para o lado. */
  turn?: number;
  sway?: number;
  /** Quanto encara quem joga (1 = olho no olho); 0 olha para onde a pose manda. */
  you?: number;
}
/** Quem diz cada fala e o que sente ao longo dela: em que altura da fala (0 a 1) cada momento começa, e a cara que fica depois. */
interface Score {
  who: Who;
  beats: readonly (readonly [number, Pose])[];
  after: Pose;
  /** Força do aceno na sílaba mais forte. */
  nod: number;
  loud?: number;
}
// prettier-ignore
export const SCORES: Record<string, Score> = {
  // General Henderson: reconhece quem chegou, amolece um instante no "bem-vindo" e volta ao assunto
  'abertura-bemvindo': { who: 'vidal', nod: 0.08, beats: [
    [0, { you: 1, frown: -0.2, browR: 0.55, browL: 0.35, lid: 1.08, pitch: 0.02 }],
    [0.25, { you: 1, frown: -0.3, smileR: 0.75, smileL: 0.52, squint: 0.35, browR: 0.2, browL: 0.1, pitch: 0.05, roll: 0.03 }],
    [0.58, { frown: 0.25, browR: 0.2, yaw: 0.3, gazeX: 0.18, pitch: 0.02 }],
  ], after: { you: 1, frown: 0.18, browR: 0.15, press: 0.25 } },
  // chama a atenção, confere no mapa e volta a encarar
  'abertura-patrulha': { who: 'vidal', nod: 0.08, loud: 1.05, beats: [
    [0, { you: 1, frown: 0.45, browR: 0.45, browL: 0.2, lid: 1.12, lean: 0.1 }],
    [0.37, { frown: 0.75, squint: 0.35, gazeY: -0.2, gazeX: 0.1, pitch: 0.08 }],
    [0.74, { you: 1, frown: 0.7, squint: 0.3, lean: 0.12 }],
  ], after: { you: 1, frown: 0.5, squint: 0.3, press: 0.4 } },
  // lê o mapa, levanta os olhos e manda
  'abertura-atacar': { who: 'vidal', nod: 0.06, beats: [
    [0, { frown: 0.3, gazeY: -0.26, pitch: 0.13, yaw: -0.1 }],
    [0.34, { you: 1, frown: 0.35, browR: 0.35, lid: 1.04, lean: 0.08 }],
    [0.78, { you: 1, frown: 0.75, squint: 0.35, lean: 0.14, pitch: 0.04 }],
  ], after: { you: 1, frown: 0.45, squint: 0.2, press: 0.35 } },
  // solta o ar que prendia; o reconhecimento é um canto de boca que chega aos olhos
  'abertura-eliminada': { who: 'vidal', nod: 0.09, beats: [
    [0, { lid: 0.9, gazeY: -0.12, pitch: 0.05, lift: -0.08, browL: 0.1, browR: 0.1 }],
    [0.52, { you: 1, frown: -0.3, smileR: 0.85, smileL: 0.58, squint: 0.35, browR: 0.25, pitch: 0.03, roll: -0.03 }],
  ], after: { you: 1, frown: -0.2, smileR: 0.42, smileL: 0.24, squint: 0.3 } },
  'abertura-camera': { who: 'vidal', nod: 0.04, beats: [
    [0, { you: 1, browR: 0.4, browL: 0.15, lid: 1.04 }],
    [0.23, { gazeY: -0.2, pitch: 0.09, gazeX: -0.12, frown: 0.2 }],
    [0.55, { you: 1, frown: 0.1, browR: 0.2 }],
    [0.76, { you: 1, browR: 0.4, browL: 0.25, smileR: 0.15, roll: 0.03 }],
  ], after: { you: 1, frown: 0.15, browR: 0.25 } },
  'abertura-reforcos': { who: 'vidal', nod: 0.07, beats: [
    [0, { frown: 0.35, yaw: -0.15, gazeX: -0.18, gazeY: -0.06, squint: 0.2 }],
    [0.3, { you: 1, frown: 0.5, browR: 0.2, lean: 0.08 }],
  ], after: { you: 1, frown: 0.35, press: 0.3 } },
  'abertura-vitoria': { who: 'vidal', nod: 0.08, beats: [
    [0, { you: 1, browR: 0.45, browL: 0.35, lid: 1.05, pitch: -0.05, lift: 0.06, smileR: 0.3, smileL: 0.2 }],
    [0.38, { you: 1, frown: -0.3, smileR: 0.85, smileL: 0.62, squint: 0.35, roll: -0.03 }],
  ], after: { you: 1, smileR: 0.32, smileL: 0.18, squint: 0.3, pitch: 0.03 } },
  // Cabo Lin: acabou de ouvir no fone; custa a acreditar no que diz, e ao calar o olho foge
  'abertura-guerra': { who: 'lin', nod: 0.06, loud: 1.05, beats: [
    [0, { you: 1, worry: 0.75, browL: 0.35, browR: 0.5, lid: 1.18, lean: 0.14, pitch: -0.02, pupil: 0.5 }],
    [0.5, { you: 1, worry: 0.95, frown: 0.45, lid: 1.1, smileL: -0.35, smileR: -0.25, lean: 0.2, chin: 0.2, pupil: 0.6 }],
  ], after: { worry: 0.9, frown: 0.3, lid: 0.98, gazeX: -0.1, gazeY: -0.16, pitch: 0.04, press: 0.45, chin: 0.45, smileL: -0.3, smileR: -0.25, pupil: 0.5 } },
  'abertura-ataque': { who: 'lin', nod: 0.08, loud: 1.05, beats: [
    [0, { you: 1, worry: 0.5, frown: 0.3, browR: 0.3, lid: 1.14, lean: 0.14, pupil: 0.3 }],
    [0.32, { you: 1, worry: 0.7, frown: 0.6, lid: 1.12, squint: 0.15, lean: 0.2, pitch: 0.02, pupil: 0.5 }],
  ], after: { you: 1, worry: 0.6, frown: 0.45, lid: 1.05, press: 0.6, chin: 0.3, pupil: 0.3 } },
  // Sargento Alarcón: responde sem tirar o corpo da linha; na segunda frase, encara e assume
  'abertura-pronto': { who: 'moreno', nod: 0.1, beats: [
    [0, { you: 1, frown: 0.45, squint: 0.35, pitch: -0.02, yaw: -0.08 }],
    [0.32, { frown: 0.5, squint: 0.45, yaw: -0.25, gazeX: -0.25, pitch: -0.01 }],
    [0.6, { you: 1, frown: 0.2, browL: 0.35, browR: 0.2, lid: 1.04, pitch: 0.02 }],
  ], after: { you: 1, frown: 0.35, squint: 0.2, press: 0.5, chin: 0.2, pitch: 0.03 } },
};
const PLAIN: Score = { who: 'vidal', beats: [[0, {}]], after: {}, nod: 0.05 };

/** Qual momento da fala vale agora. Quem começa perto de um trecho novo espera por ele: a cara muda na pausa, um pouco antes da palavra. */
function moment(score: Score, track: Track, at: number): number {
  const first = track.phrases[0]!.at;
  const span = track.phrases[track.phrases.length - 1]!.end - first;
  let i = 0;
  for (let k = 1; k < score.beats.length; k++) {
    let from = first + score.beats[k]![0] * span;
    const near = track.phrases.reduce((a, p) => (Math.abs(p.at - from) < Math.abs(a - from) ? p.at : a), Infinity);
    if (Math.abs(near - from) < 0.32) from = near;
    if (at > from - 0.24) i = k;
  }
  return i;
}

/** Molas: vezes por segundo e quanto passam do ponto (1 = nada). A testa responde antes da cabeça. */
const EXTRA = ['pitch', 'yaw', 'roll', 'lift', 'lean', 'turn', 'sway'] as const;
type Key = keyof Look | (typeof EXTRA)[number];
const KEYS: readonly Key[] = [...LOOK_KEYS, ...EXTRA];
// prettier-ignore
const FEEL: Record<Key, readonly [number, number]> = {
  browL: [4.6, 0.72], browR: [4.2, 0.72], frown: [4.6, 0.8], worry: [4, 0.8], lid: [6, 0.8], squint: [4, 0.9], smileL: [2.6, 0.9], smileR: [3, 0.85], sneer: [4.5, 0.8], press: [3.2, 0.9], chin: [3, 0.9],
  gazeX: [11, 1], gazeY: [11, 1], shutL: [20, 1], shutR: [20, 1], pupil: [0.8, 1],
  pitch: [2.7, 0.7], yaw: [2.3, 0.78], roll: [1.9, 0.8], lift: [2, 0.8], lean: [1.5, 0.85], turn: [1.15, 0.85], sway: [0.8, 1],
};
/**
 * Antes da mola, o pedido passa por um arranque macio (vezes por segundo): músculo nenhum parte de uma vez. Como cada parte tem o seu, elas saem em
 * fila, como em gente: olhos, testa, cabeça e por último os ombros.
 */
const EASE = (k: Key): number =>
  k === 'turn' || k === 'sway' || k === 'lean' ? 2.4 : k === 'pitch' || k === 'yaw' || k === 'roll' || k === 'lift' ? 4.6 : k.startsWith('smile') ? 4.5 : 8;

const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
function ss(a: number, b: number, t: number): number {
  const x = clamp((t - a) / (b - a));
  return x * x * (3 - 2 * x);
}

/** O que a cena pede à pessoa agora. */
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
  /** Onde está quem joga, visto do rosto, em radianos (x para a esquerda da pessoa, y para cima). */
  lens: { x: number; y: number };
  /** A fala foi pedida e a voz ainda não chegou: enche o peito. */
  soon: boolean;
  /** Animações reduzidas: cabeça e corpo quase parados. */
  still: boolean;
}

/** Vaivém lento que nunca se repete igual: ninguém fica imóvel, mas também não balança no compasso. */
const drift = (t: number, s: number): number =>
  (Math.sin(t * 0.71 + s) + 0.7 * Math.sin(t * 1.63 + s * 2.1) + 0.42 * Math.sin(t * 2.87 + s * 3.7) + 0.16 * Math.sin(t * 5.3 + s * 5.9)) / 2.28;
/** Sorteio fixo por instante: a mesma fala sai sempre com os mesmos gestos, mas nenhum igual ao outro. De -1 a 1. */
const chance = (x: number): number => {
  const v = Math.sin(x * 127.1 + 3.7) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};

export class Acting {
  readonly mouth = restMouth();
  readonly look = restLook();
  /** Cabeça: baixar, girar, tombar; corpo: ombros, avanço, giro do tronco, peso de um lado para o outro e ar no peito. */
  readonly head = { pitch: 0, yaw: 0, roll: 0, lift: 0, lean: 0, turn: 0, sway: 0, lung: 0 };
  private readonly x = new Float64Array(KEYS.length);
  private readonly v = new Float64Array(KEYS.length);
  /** O pedido já amaciado, e a velocidade dele. */
  private readonly gx = new Float64Array(KEYS.length);
  private readonly gv = new Float64Array(KEYS.length);
  private readonly want = {} as Record<Key, number>;
  private you = 0;
  private clock = 0;
  private blinkAt = 1.6;
  private blinkK = 1;
  /** Quando fechou os olhos pela última vez. */
  private blinked = -9;
  private spot = '';
  private held: Score = PLAIN;
  /** Segundos desde a última palavra. */
  private hush = 9;
  /** Segundos desde que a gravação acabou. */
  private quiet = 9;
  private breath = 0;
  private pull = 0;
  private fresh = true;
  /** O olho: onde está fixado no mundo, de onde saltou, quando e em quanto tempo, e o ponto do rosto da outra pessoa em que descansa. */
  private readonly eye = {
    x: 0,
    y: 0,
    fromX: 0,
    fromY: 0,
    toX: 0,
    toY: 0,
    go: -1,
    secs: 0.03,
    offX: 0,
    offY: 0,
    next: 0,
  };

  private readonly manner: Manner;

  constructor(
    who: Who,
    private readonly random: () => number = Math.random,
  ) {
    this.manner = MANNERS[who];
  }

  /** Esquece a pose de antes: na tomada nova a pessoa já aparece como está. */
  reset(): void {
    this.fresh = true;
    this.v.fill(0);
    this.gv.fill(0);
    this.held = PLAIN;
    this.hush = 9;
    for (const k of MOUTH_KEYS) this.mouth[k] = 0;
  }

  step(dt: number, d: Direction): void {
    const t = (this.clock += dt);
    const { want, manner } = this;
    for (const k of KEYS) want[k] = 0;
    want.lid = 1;
    this.you = 0;
    const score = d.line ? (SCORES[d.line] ?? PLAIN) : null;
    if (score) this.held = score;
    let spot = 'calado';
    let inhale = d.soon ? 1 : 0;
    if (score && d.track) {
      const { phrases, beats } = d.track;
      const end = phrases[phrases.length - 1]!.end;
      const over = d.at > end + 0.05;
      const i = moment(score, d.track, d.at);
      this.put(over ? score.after : score.beats[i]![1]);
      spot = over ? 'fim' : `${d.line}${i}`;
      this.hush = Math.max(0, d.at - end);
      // a sílaba forte puxa a testa e, a mais forte de cada trecho, a cabeça
      for (const b of beats) {
        // o pedido sai um pouco antes: a cabeça tem peso e só chega em cima da sílaba
        const s = d.at - b.at + 0.07;
        if (s < -0.45 || s > 0.6) continue;
        const main = b.k > 0.99;
        const hit = ss(-0.2, -0.02, s) * (1 - ss(0.03, 0.55, s)) * b.k;
        // toma impulso para o outro lado antes de descer, e cada gesto pega um caminho: nunca é o mesmo aceno repetido
        const wind = ss(-0.45, -0.22, s) * (1 - ss(-0.2, -0.04, s)) * b.k;
        const own = chance(b.at);
        const size = score.nod * (main ? 1.15 : 0.55) * (1 + 0.3 * own);
        want.pitch += size * (hit - 0.35 * wind);
        want.yaw += size * 0.7 * chance(b.at + 0.31) * hit;
        want.roll += size * 0.6 * chance(b.at + 0.67) * hit;
        want.lean += size * 0.5 * hit;
        want.browL += (main ? 0.24 : 0.1) * hit;
        want.browR += (main ? 0.24 : 0.16) * hit;
        want.squint += 0.08 * hit;
      }
      // toma ar nas pausas de verdade
      phrases.forEach((p, k) => {
        if (k && p.at - phrases[k - 1]!.end > 0.26) inhale = Math.max(inhale, ss(-0.34, -0.2, d.at - p.at) * (1 - ss(-0.2, -0.09, d.at - p.at)));
      });
      mouthAt(d.track, d.at, score.loud ?? 1, this.mouth);
      // a voz entra já no meio do som: a boca chega nele em poucos centésimos, sem aparecer aberta de um quadro para o outro
      const enter = ss(-0.02, 0.07, d.at);
      this.mouth.jaw *= enter;
      this.mouth.low *= enter;
      this.mouth.up *= enter;
      this.quiet = 0;
      // entre um gesto e outro a cabeça segue a melodia da voz
      const { force } = d.track;
      const tune = (force(d.at - 0.05) + force(d.at + 0.07) + force(d.at + 0.19)) / 3 - 0.45;
      want.pitch -= 0.05 * tune;
      want.browL += 0.12 * tune;
      want.browR += 0.16 * tune;
    } else {
      this.put(this.held.after);
      this.hush += dt;
      // a boca volta ao repouso sem pressa, os lábios antes do queixo
      const go = 0.25 + 0.75 * ss(0, 0.12, this.quiet);
      for (const k of MOUTH_KEYS) this.mouth[k] *= Math.exp(-dt * go * (k === 'jaw' ? 9 : 13));
      this.quiet += dt;
    }
    // acabou de falar: junta os lábios e solta
    const h = this.hush;
    want.press += 0.45 * ss(0.12, 0.35, h) * (1 - ss(0.6, 1.1, h));
    this.pull += (inhale - this.pull) * (1 - Math.exp(-dt * 26));
    this.breath += (this.pull - this.breath) * (1 - Math.exp(-dt * 20));
    this.mouth.jaw = Math.hypot(this.mouth.jaw, 0.16 * this.breath);
    this.mouth.low = Math.hypot(this.mouth.low, 0.12 * this.breath * (1 - this.mouth.seal));
    want.lift += 0.05 * this.breath;
    want.pitch -= 0.02 * this.breath;
    want.press *= 1 - this.breath;
    if (d.stage) {
      this.you = 0;
      this.put(d.stage, true);
    }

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
      want.press += 0.6 * shut;
      want.pupil += fear - shut;
      want.pitch += 0.2 * shut - 0.04 * fear;
      want.yaw -= 0.22 * shut;
      want.roll += 0.14 * shut;
      want.lift += 0.2 * shut + 0.1 * fear;
    }
    // para onde os olhos vão, no mundo: quem joga, ou o que a pose pede. A cabeça acompanha só uma parte
    const { you } = this;
    const lookX = (want.yaw + want.gazeX) * (1 - you) + d.lens.x * you;
    const lookY = (want.gazeY - (want.gazeY < 0 ? want.pitch * 0.5 : 0)) * (1 - you) + d.lens.y * you;
    want.yaw += you * d.lens.x * 0.5;
    // o tronco vai atrás da cabeça, só uma parte, e bem depois
    want.turn += want.yaw * 0.34;

    // respiração e vaivém discretos: a cabeça não fica boiando nem presa
    const calm = d.still ? 0 : manner.face;
    const p = t * manner.pace;
    want.yaw += 0.034 * drift(p, 1) * calm;
    want.pitch += 0.022 * drift(p, 4) * calm;
    want.roll += 0.026 * drift(p, 7) * calm;
    want.lean += 0.03 * drift(p * 0.7, 2) * calm;
    want.sway += 0.05 * drift(p * 0.6, 5) * calm;
    want.turn += 0.03 * drift(p * 0.6, 8) * calm;
    // o rosto calado também não congela, e os dois lados nunca fazem o mesmo
    want.browL += 0.07 * drift(p, 11) * calm;
    want.browR += 0.07 * drift(p, 14) * calm;
    want.frown += 0.05 * drift(p, 17) * calm;
    want.squint += 0.05 * drift(p, 20) * calm;
    want.press += 0.08 * Math.max(0, drift(p, 23)) * calm;
    this.air(dt, inhale, d.line !== null);
    if (d.still) for (const k of EXTRA) want[k] *= 0.3;
    const snap = this.fresh;
    this.settle(dt);
    // ninguém vira a cabeça em linha reta: no meio do giro ela baixa um pouco e tomba para dentro da curva
    const spin = this.v[KEYS.indexOf('yaw')]! / (d.still ? 6 : 1.6);
    this.head.pitch += (0.05 * spin * spin) / (1 + spin * spin);
    this.head.roll -= (0.05 * spin) / Math.sqrt(1 + spin * spin);
    this.gaze(t, lookX, lookY, snap);
    // muda de momento, quase sempre pisca
    if (spot !== this.spot) {
      if (this.spot && t - this.blinked > manner.blink * 0.62) this.blinkAt = t + 0.02;
      this.spot = spot;
    }
    this.blink(t);
  }

  /**
   * O olho não desliza: salta em centésimos de segundo e para. Parado, segura o ponto enquanto a cabeça anda (o giro dela é descontado), e de
   * quando em quando salta entre os olhos e a boca de quem ele encara, ou pelo que está examinando.
   */
  private gaze(t: number, x: number, y: number, snap: boolean): void {
    const { eye: e, manner, you, look, head } = this;
    const r = this.random;
    if (t > e.next) {
      e.next = t + manner.dart * (0.45 + 1.1 * r());
      const wide = you > 0.5 ? 0.026 : 0.05;
      e.offX = (r() - 0.5) * 2 * wide;
      e.offY = (r() - 0.6) * wide;
    }
    const toX = x + e.offX;
    const toY = y + e.offY;
    if (snap) Object.assign(e, { x: toX, y: toY, toX, toY, go: -1 });
    const moving = t - e.go < e.secs;
    const far = Math.hypot(toX - e.toX, toY - e.toY);
    if (!moving && far > 0.012) {
      Object.assign(e, {
        fromX: e.x,
        fromY: e.y,
        toX,
        toY,
        go: t,
        secs: 0.024 + 0.12 * far,
      });
      // num salto grande a pálpebra quase sempre desce junto
      if (far > 0.2 && t - this.blinked > manner.blink * 0.62) this.blinkAt = t;
    }
    const k = ss(0, 1, (t - e.go) / e.secs);
    e.x = e.fromX + (e.toX - e.fromX) * k;
    e.y = e.fromY + (e.toY - e.fromY) * k;
    if (snap) [e.x, e.y, e.fromX, e.fromY] = [toX, toY, toX, toY];
    look.gazeX = clamp(e.x - head.yaw, -0.5, 0.5);
    look.gazeY = clamp(e.y + head.pitch, -0.32, 0.26);
  }

  /** Desce num golpe e sobe devagar; um olho sai na frente do outro, algumas nem chegam a fechar, algumas vêm em par. */
  private blink(t: number): void {
    const { manner, look } = this;
    const q = manner.shut;
    const b = t - this.blinkAt;
    if (b > 0.34 * q) {
      const r = this.random();
      this.blinkAt = r < 0.12 && this.blinkK === 1 ? t + 0.05 : t + manner.blink * (0.5 + 1.1 * this.random());
      this.blinkK = r > 0.78 ? 0.72 : 1;
    }
    if (b > 0 && b < 0.2) this.blinked = t;
    const at = (s: number): number => {
      if (s <= 0) return 0;
      const up = clamp((s - 0.1 * q) / (0.22 * q));
      return this.blinkK * ss(0, 0.075 * q, s) * (1 - up) ** 1.7;
    };
    look.shutL = at(b);
    look.shutR = at(b - 0.012);
    // o globo desce um nada junto com a pálpebra
    look.gazeY -= 0.05 * look.shutL;
  }

  private lungs = 0.4;
  private tide = 0;
  /** Ar no peito: calado, vai e vem sem compasso certo (encher é mais rápido que soltar); falando, gasta-se ao longo da frase e volta na pausa. */
  private air(dt: number, inhale: number, talking: boolean): void {
    this.tide += (dt * this.manner.pace) / (3.9 + 0.7 * drift(this.clock, 30));
    const c = this.tide % 1;
    const rest = c < 0.38 ? ss(0, 0.38, c) : 1 - ss(0.38, 0.92, c);
    const to = inhale > 0.05 ? 1.25 : talking ? 0.1 : 0.15 + 0.7 * rest;
    this.lungs += (to - this.lungs) * (1 - Math.exp(-dt * (inhale > 0.05 ? 7 : talking ? 1.1 : 5)));
    this.head.lung = this.lungs;
  }

  private put(p: Pose, over = false): void {
    for (const k in p) {
      if (k === 'you') {
        this.you = p.you!;
        continue;
      }
      const key = k as Key;
      if (over || key === 'lid') this.want[key] = p[key]!;
      else this.want[key] += p[key]!;
    }
  }

  private settle(dt: number): void {
    const { x, v, gx, gv, want } = this;
    const { pace } = this.manner;
    KEYS.forEach((k, i) => {
      if (this.fresh) x[i] = gx[i] = want[k];
      spring(gx, gv, i, want[k], EASE(k), 1, dt);
      const [hz, z] = FEEL[k];
      spring(x, v, i, gx[i]!, hz * pace, z, dt);
    });
    this.fresh = false;
    LOOK_KEYS.forEach((k, i) => (this.look[k] = x[i]!));
    EXTRA.forEach((k, i) => (this.head[k] = x[LOOK_KEYS.length + i]!));
  }
}

/** Mola resolvida exata: qualquer ritmo de quadros dá o mesmo movimento e ela nunca estoura. */
function spring(x: Float64Array, v: Float64Array, i: number, to: number, hz: number, z: number, dt: number): void {
  const w = hz * 2 * Math.PI;
  const a = x[i]! - to;
  const b = v[i]!;
  const e = Math.exp(-z * w * dt);
  if (z >= 1) {
    const c = b + w * a;
    x[i] = to + (a + c * dt) * e;
    v[i] = (b - w * c * dt) * e;
    return;
  }
  const wd = w * Math.sqrt(1 - z * z);
  const c = (b + z * w * a) / wd;
  const [co, si] = [Math.cos(wd * dt), Math.sin(wd * dt)];
  x[i] = to + e * (a * co + c * si);
  v[i] = e * ((c * wd - z * w * a) * co - (a * wd + z * w * c) * si);
}
