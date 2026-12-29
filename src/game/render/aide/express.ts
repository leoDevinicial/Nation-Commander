/**
 * Do que se sente para o que o rosto faz (29/12): boca e expressão em poucos números, traduzidas para os músculos da malha (52 unidades). Cada
 * pessoa tem o próprio jeito: a cara que faz sem querer, o lado da boca por que fala, quanto abre, como pisca.
 */
export type Who = 'vidal' | 'moreno' | 'lin';

export interface Mouth {
  jaw: number;
  wide: number;
  round: number;
  up: number;
  low: number;
  /** Lábios encostados (M, P, B). */
  seal: number;
  /** Dente no lábio (F, V). */
  bite: number;
  tongue: number;
}
export interface Look {
  browL: number;
  browR: number;
  frown: number;
  worry: number;
  /** 1 = aberto como em repouso; 0 fecha. */
  lid: number;
  squint: number;
  smileL: number;
  smileR: number;
  sneer: number;
  /** Lábios apertados (engole em seco, segura o que ia dizer) e queixo franzido. */
  press: number;
  chin: number;
  gazeX: number;
  gazeY: number;
  /** Quanto cada olho está fechado agora por uma piscada: nunca os dois iguais. */
  shutL: number;
  shutR: number;
  /** Pupila: acima de zero, aberta (escuro, medo); abaixo, fechada (clarão). */
  pupil: number;
}
export const restMouth = (): Mouth => ({
  jaw: 0,
  wide: 0,
  round: 0,
  up: 0,
  low: 0,
  seal: 0,
  bite: 0,
  tongue: 0,
});
export const restLook = (): Look => ({
  browL: 0,
  browR: 0,
  frown: 0,
  worry: 0,
  lid: 1,
  squint: 0,
  smileL: 0,
  smileR: 0,
  sneer: 0,
  press: 0,
  chin: 0,
  gazeX: 0,
  gazeY: 0,
  shutL: 0,
  shutR: 0,
  pupil: 0,
});
export const MOUTH_KEYS = Object.keys(restMouth()) as (keyof Mouth)[];
export const LOOK_KEYS = Object.keys(restLook()) as (keyof Look)[];

export type Weights = Record<string, number>;
export interface Manner {
  /** Cara de sempre. */
  rest: Weights;
  /** Lado por que fala: 1 = esquerda da pessoa, −1 = direita, 0 = reto. */
  side: number;
  /** Quanto abre a boca e quanto o rosto se mexe. */
  open: number;
  face: number;
  /** Rapidez da cabeça e do rosto (1 = comum). */
  pace: number;
  /** Segundos entre piscadas e quanto dura cada uma (1 = comum). */
  blink: number;
  shut: number;
  /** Segundos que o olho para em cada ponto antes de saltar para outro. */
  dart: number;
}
export const MANNERS: Record<Who, Manner> = {
  // poupa tudo: fala por baixo do bigode, pálpebra pesada, uma sobrancelha só
  vidal: {
    rest: {
      browDownLeft: 0.3,
      browDownRight: 0.2,
      eyeWideLeft: 0.42,
      eyeWideRight: 0.4,
      mouthPressLeft: 0.12,
      mouthPressRight: 0.12,
    },
    side: -0.25,
    open: 1.2,
    face: 0.92,
    pace: 0.72,
    blink: 4.6,
    shut: 1.08,
    dart: 1.5,
  },
  // fala com o canto da boca e o queixo para a frente
  moreno: {
    rest: {
      jawForward: 0.18,
      browDownLeft: 0.22,
      browDownRight: 0.14,
      eyeSquintLeft: 0.12,
      eyeSquintRight: 0.04,
      eyeWideLeft: 0.42,
      eyeWideRight: 0.46,
      mouthPressRight: 0.1,
    },
    side: 0.75,
    open: 0.95,
    face: 0.95,
    pace: 1,
    blink: 3.8,
    shut: 0.95,
    dart: 1.1,
  },
  // moço e sério além da idade: segura o que sente, olha firme; a tensão só escapa no cenho e no maxilar
  lin: {
    rest: { browDownLeft: 0.14, browDownRight: 0.1, eyeSquintLeft: 0.06, eyeSquintRight: 0.03, mouthPressLeft: 0.14, mouthPressRight: 0.1 },
    side: 0.15,
    open: 0.85,
    face: 0.92,
    pace: 1.1,
    blink: 3.4,
    shut: 0.88,
    dart: 0.95,
  },
};

/** Preenche `out` com os músculos do momento. */
export function weigh(m: Mouth, l: Look, who: Manner, out: Weights): Weights {
  for (const k in out) out[k] = 0;
  const add = (k: string, v: number): void => void (out[k] = (out[k] ?? 0) + v);
  const both = (k: string, v: number, lean = 0): void => {
    add(`${k}Left`, v * (1 + lean));
    add(`${k}Right`, v * (1 - lean));
  };
  for (const k in who.rest) add(k, who.rest[k]!);
  const jaw = Math.max(0, m.jaw) * 0.42 * who.open;
  const lean = who.side * 0.22;
  add('jawOpen', jaw);
  // lábio fechado com o queixo aberto: a boca sobe junto; o resto aperta
  const shut = Math.max(m.seal, m.bite * 0.62);
  add('mouthClose', jaw * shut * 0.95);
  const press = Math.max(0, l.press) * (1 - Math.min(1, m.jaw * 3)) * who.face;
  both('mouthPress', 0.42 * m.seal + 0.55 * press, 0.2 * who.side);
  add('mouthRollLower', 0.12 * m.seal + 0.62 * m.bite + 0.28 * press);
  add('mouthRollUpper', 0.14 * m.seal + 0.2 * press);
  add('mouthShrugLower', 0.5 * Math.max(0, l.chin) * who.face);
  add('mouthPucker', 0.5 * m.round);
  add('mouthFunnel', 0.34 * m.round);
  both('mouthStretch', 0.26 * m.wide, lean);
  both('mouthSmile', 0.1 * m.wide, lean);
  both('mouthUpperUp', 0.34 * m.up, lean);
  both('mouthLowerDown', 0.44 * m.low * (1 - m.seal), lean);
  add('jawLeft', 0.12 * who.side * jaw);

  const f = who.face;
  // boca bem aberta puxa a bochecha e, com ela, a pálpebra de baixo
  const tug = 0.1 * Math.max(0, m.jaw);
  for (const [side, b, s, shut] of [
    ['Left', l.browL, l.smileL, l.shutL],
    ['Right', l.browR, l.smileR, l.shutR],
  ] as const) {
    // prettier-ignore
    add(`browOuterUp${side}`, Math.max(0, b) * 0.62 * f);
    add(`browDown${side}`, (Math.max(0, -b) * 0.6 + l.frown * 0.62) * f + 0.06 * shut);
    add(`mouthSmile${side}`, Math.max(0, s) * 0.62 * f);
    add(`mouthFrown${side}`, Math.max(0, -s) * 0.5 * f);
    add(`cheekSquint${side}`, (Math.max(0, s) * 0.55 + Math.max(0, l.squint) * 0.22 + tug) * f + 0.12 * shut);
    add(`eyeSquint${side}`, Math.max(0, l.squint) * 0.6 * f + 0.2 * shut);
    add(`eyeWide${side}`, Math.max(0, l.lid - 1) * 1.25 * f);
    add(`eyeBlink${side}`, Math.min(1, Math.max(0, 1 - l.lid * (1 - Math.min(1, Math.max(0, shut))))));
    add(`noseSneer${side}`, Math.max(0, l.sneer) * 0.45 * f);
    // a pálpebra acompanha o olhar
    add(`eyeLookDown${side}`, Math.max(0, -l.gazeY) * 1.7);
    add(`eyeLookUp${side}`, Math.max(0, l.gazeY) * 1.5);
  }
  add('browInnerUp', (Math.max(0, l.worry) * 0.75 + Math.max(0, l.browL + l.browR) * 0.16) * f);
  // testa que se desarma desfaz a cara de sempre, mas não passa do liso
  for (const k in out) if (out[k]! < 0) out[k] = 0;
  return out;
}
