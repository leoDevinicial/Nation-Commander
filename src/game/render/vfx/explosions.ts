import type { ParticleField } from './ParticleField.ts';

/**
 * Explosões por categoria (VFX, 13/12). Um só sistema (os dois campos de partículas) e um preset por tipo de
 * explosão, cada um com a sua sequência, escala, cor e tempo:
 *
 * - prédio (pequeno, médio, grande): clarão, bolas de fogo baixas e irregulares que estouram em sequência, saia de
 *   poeira larga, lascas de entulho, coluna de fumaça longa; depois, ruína queimando;
 * - veículo leve e pesado: clarão seco, bola de fogo curta, fumaça preta de óleo, poeira rente ao chão, fagulhas;
 *   o pesado ainda solta um jato de fogo vertical; depois, carcaça queimando;
 * - lança-foguetes destruído: o pesado mais estalos da munição em sequência (cook-off);
 * - impacto do lança-foguetes: chafariz alto e estreito de terra, bola de fogo achatada e rápida, saia de poeira;
 * - bazuca: compacta e direcional (jato quente e fagulhas na direção do tiro, fumaça clara), sem bola de fogo;
 * - aéreos (drone pequeno, drone grande, avião, bombardeiro): estouro no ar com destroços que caem riscando fumaça,
 *   sem poeira; e a queda no chão de cada um (`*_crash`), que arrasta fogo e deixa os destroços queimando.
 *
 * Só aparência: nada aqui é cálculo de explosão de verdade. As faixas [mín, máx] são sorteadas por partícula.
 */

type Range = readonly [number, number];
type RGB = readonly [number, number, number];

interface FlashC {
  size: number;
  life: number;
  y: number;
  /** Tinta do clarão (o calor 1 da rampa vira branco-amarelo). */
  tint?: RGB;
}
interface FireballC {
  n: number;
  /** Raio em que as bolas nascem. */
  spread: number;
  size: Range;
  /** Quanto cada bola cresce (multiplica o tamanho). */
  grow: number;
  life: Range;
  /** Velocidade para cima e para fora. */
  up: Range;
  out: number;
  heat: Range;
  /** Atraso máximo entre a primeira e a última (estouros em sequência). */
  stagger: number;
  /** Alongamento vertical (menor que 1 achata). */
  stretch?: number;
  y?: number;
}
interface SmokeC {
  n: number;
  spread: number;
  size: Range;
  grow: number;
  life: Range;
  up: Range;
  out: number;
  /** Tom no começo e no fim (0 preto, 1 branco). */
  tone: Range;
  /** Tinta (marrom para poeira de terra, azulado para fumaça de óleo...). */
  tint?: RGB;
  alpha: number;
  delay: Range;
  /** Brilho do fogo na base no começo. */
  glow?: number;
  /** Quantas vezes mais rápido o brilho se apaga (padrão 2: some a um terço da vida) e a nuvem demora mais a ralear. */
  cool?: number;
  windK?: number;
  lift?: number;
  y?: number;
}
interface DustC {
  n: number;
  /** Alcance da saia de poeira. */
  reach: number;
  size: Range;
  life: Range;
  tint: RGB;
  alpha: number;
}
interface DebrisC {
  n: number;
  speed: Range;
  up: Range;
  size: Range;
  life: Range;
  tone: number;
  tint?: RGB;
}
interface SparksC {
  n: number;
  speed: Range;
  up: Range;
  life: Range;
  size?: number;
}
interface JetC {
  /** Coluna de fogo (vertical, ou na direção do tiro com `along`). */
  n: number;
  speed: Range;
  size: Range;
  life: Range;
  delay: number;
  along?: boolean;
}
interface FountainC {
  /** Chafariz de terra que sobe e cai de volta. */
  n: number;
  up: Range;
  spread: number;
  size: Range;
  life: Range;
  tint: RGB;
  /** Quão clara é a terra (padrão 0,32) e quão densa. */
  tone?: number;
  alpha?: number;
}
interface CookoffC {
  /** Estalos menores depois do principal. */
  n: number;
  span: number;
  radius: number;
}

export interface ExplosionPreset {
  flash: FlashC;
  fireball?: FireballC;
  smoke?: SmokeC[];
  dust?: DustC;
  debris?: DebrisC;
  sparks?: SparksC;
  jet?: JetC;
  fountain?: FountainC;
  cookoff?: CookoffC;
  /** Luz pontual (cor, pico, alcance, duração, altura). */
  light: { color: string; peak: number; range: number; life: number; y: number };
  /** Raio horizontal de lente (largura, duração, força). Pequeno de propósito. */
  lens?: { width: number; life: number; strength: number };
  /** Fogo que fica depois (preset do `FireLayer`, duração em segundos e tamanho). */
  residual?: { fire: string; life: number; size: number; height?: number };
  scorch?: number;
  /** Tremor de câmera: explosão grande. */
  big: boolean;
  /** Ar quente que entorta o fundo (força, duração, raio). */
  heat?: { strength: number; life: number; radius: number };
  /** Explosão no ar: sem poeira, sem marca no chão. */
  air?: boolean;
}

const SMOKE_DARK: RGB = [0.95, 0.93, 0.9];
const OIL: RGB = [0.86, 0.86, 0.9];
const EARTH: RGB = [1, 0.86, 0.66];
/** Terra molhada, mais escura que a poeira comum. */
const SOIL: RGB = [0.8, 0.68, 0.54];
/** A mesma terra já em pó, rente ao chão: não pode sair mais clara do que o campo. */
const SOIL_DUST: RGB = [0.42, 0.36, 0.29];
/** Tijolo e reboco moídos (prédios da Grande Guerra). */
const BRICKDUST: RGB = [1, 0.84, 0.72];
const CONCRETE: RGB = [1, 0.95, 0.86];

export const EXPLOSIONS: Record<string, ExplosionPreset> = {
  // ------------------------------------------------------------ genéricas (bomba, mina, granada, carga perdida)
  small: {
    flash: { size: 1.7, life: 0.13, y: 0.5 },
    fireball: { n: 5, spread: 0.35, size: [0.55, 0.95], grow: 2, life: [0.35, 0.6], up: [0.8, 1.6], out: 0.9, heat: [1, 0.2], stagger: 0.08 },
    smoke: [{ n: 6, spread: 0.4, size: [0.7, 1.1], grow: 3, life: [2, 3.2], up: [0.9, 1.6], out: 0.4, tone: [0.14, 0.42], alpha: 0.72, delay: [0.05, 0.2], glow: 0.5 }],
    dust: { n: 5, reach: 1.6, size: [0.6, 0.9], life: [1.4, 2], tint: EARTH, alpha: 0.42 },
    sparks: { n: 6, speed: [2, 5], up: [2, 5], life: [0.4, 0.8] },
    light: { color: '#ff9a48', peak: 60, range: 10, life: 0.5, y: 0.8 },
    lens: { width: 6, life: 0.35, strength: 0.35 },
    big: false,
  },
  big: {
    flash: { size: 3.6, life: 0.18, y: 0.9 },
    fireball: { n: 9, spread: 0.9, size: [1, 1.7], grow: 2.1, life: [0.55, 0.95], up: [1.2, 2.4], out: 1.4, heat: [1, 0.15], stagger: 0.16, stretch: 0.9 },
    smoke: [{ n: 10, spread: 1, size: [1.2, 1.8], grow: 3.2, life: [3.5, 5.5], up: [1.4, 2.6], out: 0.6, tone: [0.12, 0.45], alpha: 0.75, delay: [0.08, 0.3], glow: 0.6 }],
    dust: { n: 10, reach: 3.4, size: [0.9, 1.4], life: [2, 3], tint: EARTH, alpha: 0.5 },
    debris: { n: 8, speed: [2, 5], up: [3, 7], size: [0.12, 0.22], life: [1.4, 2.2], tone: 0.18, tint: EARTH },
    sparks: { n: 10, speed: [3, 7], up: [3, 7], life: [0.5, 1] },
    light: { color: '#ff8a3a', peak: 160, range: 18, life: 0.9, y: 1.2 },
    lens: { width: 12, life: 0.6, strength: 0.6 },
    scorch: 1.2,
    big: true,
    heat: { strength: 0.6, life: 2.5, radius: 2.4 },
  },

  // ------------------------------------------------------------ prédios
  building_s: {
    flash: { size: 3.2, life: 0.2, y: 1.1 },
    fireball: { n: 8, spread: 0.9, size: [0.9, 1.5], grow: 1.9, life: [0.6, 1.1], up: [0.5, 1.3], out: 1.1, heat: [0.95, 0.12], stagger: 0.45, stretch: 0.8, y: 0.8 },
    smoke: [{ n: 9, spread: 1, size: [1.1, 1.7], grow: 3, life: [5, 7.5], up: [1, 1.8], out: 0.5, tone: [0.1, 0.4], alpha: 0.78, delay: [0.1, 0.6], glow: 0.7 }],
    dust: { n: 12, reach: 3.6, size: [1, 1.5], life: [2.6, 3.8], tint: CONCRETE, alpha: 0.55 },
    debris: { n: 12, speed: [1.5, 4], up: [2.5, 6], size: [0.14, 0.3], life: [1.8, 2.8], tone: 0.35, tint: CONCRETE },
    sparks: { n: 8, speed: [2, 4], up: [3, 6], life: [0.6, 1.2] },
    light: { color: '#ff8a3a', peak: 150, range: 16, life: 1.1, y: 1.5 },
    lens: { width: 9, life: 0.6, strength: 0.45 },
    residual: { fire: 'ruin', life: 35, size: 2 },
    scorch: 1.4,
    big: true,
    heat: { strength: 0.7, life: 4, radius: 2.5 },
  },
  building_m: {
    flash: { size: 4.6, life: 0.24, y: 1.6 },
    fireball: { n: 12, spread: 1.6, size: [1.2, 2], grow: 1.9, life: [0.7, 1.3], up: [0.5, 1.4], out: 1.4, heat: [0.95, 0.1], stagger: 0.8, stretch: 0.78, y: 1 },
    smoke: [
      { n: 13, spread: 1.6, size: [1.5, 2.3], grow: 3, life: [7, 10], up: [1.1, 2], out: 0.6, tone: [0.09, 0.4], alpha: 0.8, delay: [0.15, 0.9], glow: 0.7 },
      { n: 5, spread: 2.2, size: [1.2, 1.8], grow: 2.4, life: [4, 6], up: [0.2, 0.5], out: 1.2, tone: [0.45, 0.6], tint: CONCRETE, alpha: 0.5, delay: [0, 0.3], windK: 0.4 },
    ],
    dust: { n: 16, reach: 5.2, size: [1.3, 2], life: [3.2, 4.6], tint: CONCRETE, alpha: 0.58 },
    debris: { n: 18, speed: [2, 5], up: [3, 7.5], size: [0.16, 0.36], life: [2, 3.2], tone: 0.34, tint: CONCRETE },
    sparks: { n: 12, speed: [2.5, 5], up: [3, 7], life: [0.7, 1.4] },
    light: { color: '#ff8436', peak: 220, range: 22, life: 1.4, y: 2 },
    lens: { width: 12, life: 0.7, strength: 0.5 },
    residual: { fire: 'ruin', life: 50, size: 3 },
    scorch: 2,
    big: true,
    heat: { strength: 0.8, life: 5, radius: 3.4 },
  },
  building_l: {
    flash: { size: 6, life: 0.28, y: 2.2 },
    fireball: { n: 16, spread: 2.6, size: [1.5, 2.5], grow: 1.9, life: [0.8, 1.5], up: [0.6, 1.6], out: 1.7, heat: [0.95, 0.1], stagger: 1.3, stretch: 0.75, y: 1.3 },
    smoke: [
      { n: 18, spread: 2.4, size: [1.9, 2.8], grow: 3, life: [9, 13], up: [1.2, 2.2], out: 0.7, tone: [0.08, 0.38], alpha: 0.82, delay: [0.2, 1.4], glow: 0.75 },
      { n: 8, spread: 3, size: [1.5, 2.2], grow: 2.4, life: [5, 7], up: [0.2, 0.5], out: 1.5, tone: [0.45, 0.62], tint: CONCRETE, alpha: 0.5, delay: [0, 0.4], windK: 0.4 },
    ],
    dust: { n: 22, reach: 7, size: [1.6, 2.4], life: [3.8, 5.4], tint: CONCRETE, alpha: 0.6 },
    debris: { n: 24, speed: [2.5, 6], up: [3.5, 8.5], size: [0.18, 0.42], life: [2.2, 3.4], tone: 0.33, tint: CONCRETE },
    sparks: { n: 16, speed: [3, 6], up: [4, 8], life: [0.8, 1.6] },
    cookoff: { n: 3, span: 1.6, radius: 2 },
    light: { color: '#ff8436', peak: 300, range: 28, life: 1.8, y: 2.6 },
    lens: { width: 15, life: 0.8, strength: 0.55 },
    residual: { fire: 'ruin', life: 70, size: 4.5 },
    scorch: 2.8,
    big: true,
    heat: { strength: 0.9, life: 6, radius: 4.5 },
  },

  // ------------------------------------------------------------ veículos
  vehicle_l: {
    flash: { size: 2.2, life: 0.12, y: 0.6 },
    fireball: { n: 6, spread: 0.4, size: [0.7, 1.1], grow: 1.9, life: [0.35, 0.6], up: [1.2, 2.2], out: 0.9, heat: [1, 0.18], stagger: 0.1, stretch: 1.1, y: 0.5 },
    smoke: [{ n: 8, spread: 0.4, size: [0.8, 1.2], grow: 3.2, life: [3.5, 5], up: [1.4, 2.2], out: 0.3, tone: [0.06, 0.3], tint: OIL, alpha: 0.82, delay: [0.05, 0.3], glow: 0.6 }],
    dust: { n: 6, reach: 2, size: [0.6, 0.9], life: [1.2, 1.8], tint: EARTH, alpha: 0.45 },
    debris: { n: 7, speed: [2, 4.5], up: [3, 6], size: [0.1, 0.18], life: [1.2, 1.8], tone: 0.16 },
    sparks: { n: 12, speed: [2.5, 6], up: [3, 7], life: [0.5, 1] },
    light: { color: '#ff9a48', peak: 90, range: 12, life: 0.6, y: 0.9 },
    lens: { width: 7, life: 0.4, strength: 0.4 },
    residual: { fire: 'vehicle', life: 16, size: 0.9, height: 0.55 },
    scorch: 0.9,
    big: false,
    heat: { strength: 0.5, life: 2, radius: 1.4 },
  },
  vehicle_h: {
    flash: { size: 3, life: 0.15, y: 0.7 },
    fireball: { n: 8, spread: 0.6, size: [0.9, 1.4], grow: 2, life: [0.45, 0.8], up: [1, 2], out: 1.1, heat: [1, 0.15], stagger: 0.12, stretch: 1, y: 0.6 },
    jet: { n: 9, speed: [6, 10], size: [0.45, 0.8], life: [0.4, 0.7], delay: 0.18 },
    smoke: [{ n: 11, spread: 0.6, size: [1, 1.5], grow: 3.4, life: [5, 7], up: [1.6, 2.6], out: 0.4, tone: [0.05, 0.28], tint: OIL, alpha: 0.85, delay: [0.05, 0.45], glow: 0.7 }],
    dust: { n: 10, reach: 2.8, size: [0.8, 1.2], life: [1.6, 2.4], tint: EARTH, alpha: 0.52 },
    debris: { n: 10, speed: [2, 5], up: [3.5, 7.5], size: [0.12, 0.24], life: [1.4, 2.2], tone: 0.15 },
    sparks: { n: 16, speed: [3, 7], up: [4, 9], life: [0.6, 1.2] },
    light: { color: '#ff8a3a', peak: 150, range: 15, life: 0.9, y: 1 },
    lens: { width: 9, life: 0.5, strength: 0.5 },
    residual: { fire: 'vehicle', life: 26, size: 1.2, height: 0.6 },
    scorch: 1.2,
    big: true,
    heat: { strength: 0.7, life: 3, radius: 1.8 },
  },
  rocket_vehicle: {
    flash: { size: 3, life: 0.15, y: 0.7 },
    fireball: { n: 8, spread: 0.6, size: [0.9, 1.4], grow: 2, life: [0.45, 0.8], up: [1, 2], out: 1.1, heat: [1, 0.15], stagger: 0.12, y: 0.6 },
    smoke: [{ n: 12, spread: 0.7, size: [1, 1.5], grow: 3.4, life: [5, 7.5], up: [1.6, 2.6], out: 0.4, tone: [0.07, 0.32], tint: OIL, alpha: 0.82, delay: [0.05, 1.6], glow: 0.6 }],
    dust: { n: 10, reach: 2.8, size: [0.8, 1.2], life: [1.6, 2.4], tint: EARTH, alpha: 0.5 },
    debris: { n: 10, speed: [2, 5], up: [3.5, 7.5], size: [0.12, 0.24], life: [1.4, 2.2], tone: 0.15 },
    sparks: { n: 14, speed: [3, 8], up: [4, 10], life: [0.6, 1.3] },
    cookoff: { n: 6, span: 2.4, radius: 0.8 },
    light: { color: '#ff9440', peak: 150, range: 15, life: 1, y: 1 },
    lens: { width: 9, life: 0.5, strength: 0.5 },
    residual: { fire: 'vehicle', life: 28, size: 1.2, height: 0.6 },
    scorch: 1.3,
    big: true,
    heat: { strength: 0.7, life: 3.5, radius: 1.8 },
  },

  // ------------------------------------------------------------ lança-foguetes (impacto de cada foguete)
  salvo: {
    flash: { size: 2, life: 0.09, y: 0.35, tint: [1, 0.95, 0.85] },
    fireball: { n: 4, spread: 0.3, size: [0.6, 0.95], grow: 2.4, life: [0.22, 0.38], up: [0.4, 0.8], out: 2.2, heat: [1, 0.3], stagger: 0.03, stretch: 0.55, y: 0.3 },
    fountain: { n: 9, up: [5, 8.5], spread: 0.25, size: [0.35, 0.6], life: [1.1, 1.6], tint: EARTH },
    smoke: [{ n: 4, spread: 0.4, size: [0.7, 1], grow: 2.6, life: [2, 3], up: [0.6, 1.1], out: 0.6, tone: [0.3, 0.5], tint: EARTH, alpha: 0.6, delay: [0.05, 0.2], glow: 0.3 }],
    dust: { n: 8, reach: 2.8, size: [0.6, 0.9], life: [1.6, 2.4], tint: EARTH, alpha: 0.5 },
    debris: { n: 6, speed: [2, 4], up: [4, 7], size: [0.08, 0.14], life: [1, 1.5], tone: 0.3, tint: EARTH },
    light: { color: '#ffb060', peak: 70, range: 9, life: 0.3, y: 0.6 },
    lens: { width: 5, life: 0.25, strength: 0.35 },
    scorch: 0.9,
    big: false,
  },

  // ------------------------------------------------------------ Grande Guerra (25/12): granada de alto-explosivo
  // quase sem fogo: o clarão some num instante e o que se vê é a terra, numa coluna alta e escura que cai de volta
  shell: {
    flash: { size: 2.6, life: 0.08, y: 0.9, tint: [1, 0.9, 0.76] },
    fireball: { n: 5, spread: 0.3, size: [0.6, 0.9], grow: 1.7, life: [0.13, 0.24], up: [0.3, 0.6], out: 1, heat: [0.8, 0.2], stagger: 0.02, stretch: 0.6, y: 0.2 },
    fountain: { n: 38, up: [0.8, 10.5], spread: 0.34, size: [0.6, 1.05], life: [1.4, 2.2], tint: SOIL, tone: 0.045, alpha: 0.95 },
    smoke: [{ n: 9, spread: 0.6, size: [0.8, 1.2], grow: 2.9, life: [2.8, 4.4], up: [1.1, 2.1], out: 0.4, tone: [0.05, 0.17], tint: SOIL, alpha: 0.72, delay: [0.08, 0.35], windK: 0.8 }],
    dust: { n: 7, reach: 2.4, size: [0.6, 0.95], life: [2, 3.2], tint: SOIL_DUST, alpha: 0.5 },
    debris: { n: 9, speed: [1.5, 3.6], up: [5, 9], size: [0.07, 0.15], life: [1.2, 1.9], tone: 0.07, tint: SOIL },
    light: { color: '#ffb060', peak: 90, range: 12, life: 0.2, y: 0.5 },
    scorch: 0.65,
    big: false,
  },
  shell_big: {
    flash: { size: 4, life: 0.09, y: 1.5, tint: [1, 0.9, 0.76] },
    fireball: { n: 7, spread: 0.45, size: [0.6, 0.95], grow: 1.7, life: [0.14, 0.26], up: [0.4, 0.9], out: 1.4, heat: [0.85, 0.2], stagger: 0.04, stretch: 0.6, y: 0.3 },
    fountain: { n: 66, up: [1, 16], spread: 0.6, size: [1.05, 1.9], life: [1.9, 3], tint: SOIL, tone: 0.04, alpha: 0.95 },
    smoke: [{ n: 16, spread: 1.2, size: [1.4, 2.1], grow: 2.9, life: [3.4, 5.6], up: [1.4, 2.8], out: 0.7, tone: [0.045, 0.16], tint: SOIL, alpha: 0.66, delay: [0.08, 0.5], windK: 0.8 }],
    dust: { n: 12, reach: 4, size: [0.9, 1.4], life: [2.6, 4.2], tint: SOIL_DUST, alpha: 0.55 },
    debris: { n: 16, speed: [2, 5], up: [6, 12], size: [0.09, 0.22], life: [1.5, 2.4], tone: 0.07, tint: SOIL },
    light: { color: '#ffb060', peak: 140, range: 18, life: 0.24, y: 0.9 },
    scorch: 1.5,
    big: true,
  },
  // veículo da época destruído: estouro seco dentro do casco, fumaça preta de óleo e o fogo que fica na carcaça
  wreck: {
    flash: { size: 2, life: 0.08, y: 0.6 },
    fireball: { n: 5, spread: 0.35, size: [0.55, 0.85], grow: 1.6, life: [0.22, 0.42], up: [0.7, 1.4], out: 0.8, heat: [0.9, 0.2], stagger: 0.16, y: 0.5 },
    smoke: [{ n: 16, spread: 0.4, size: [0.8, 1.2], grow: 3, life: [4.5, 7.5], up: [1.3, 2.3], out: 0.35, tone: [0.02, 0.109], tint: OIL, alpha: 0.85, delay: [0.02, 1.1], glow: 0.2, cool: 8, windK: 0.9, y: 0.6 }],
    dust: { n: 7, reach: 2.2, size: [0.6, 0.9], life: [1.6, 2.6], tint: SOIL, alpha: 0.45 },
    debris: { n: 9, speed: [1.5, 3.8], up: [3, 6], size: [0.07, 0.16], life: [1, 1.6], tone: 0.18 },
    light: { color: '#ffa552', peak: 65, range: 9, life: 0.35, y: 0.8 },
    // o jato pela escotilha e a munição que estala depois
    jet: { n: 9, speed: [6, 12], size: [0.28, 0.5], life: [0.3, 0.6], delay: 0.05 },
    sparks: { n: 14, speed: [2, 5.5], up: [3, 7.5], life: [0.6, 1.2], size: 0.1 },
    cookoff: { n: 6, span: 4.5, radius: 0.5 },
    residual: { fire: 'vehicle', life: 34, size: 1, height: 0.5 },
    scorch: 0.9,
    big: false,
  },

  // prédio da época: tijolo, madeira e telha; o fogo é baixo, estoura em sequência por dentro e a fumaça fica preta por muito tempo
  epoch_building_s: {
    flash: { size: 1.8, life: 0.08, y: 0.7, tint: [1, 0.9, 0.76] },
    fountain: { n: 34, up: [0.8, 7], spread: 0.9, size: [0.9, 1.6], life: [1.7, 2.8], tint: BRICKDUST, tone: 0.13, alpha: 0.85 },
    fireball: { n: 7, spread: 0.6, size: [0.5, 0.85], grow: 1.8, life: [0.35, 0.65], up: [0.8, 2], out: 1, heat: [0.92, 0.12], stagger: 0.55, y: 0.6 },
    smoke: [{ n: 9, spread: 0.7, size: [0.9, 1.3], grow: 3, life: [5, 8], up: [1.3, 2.6], out: 0.5, tone: [0.032, 0.134], alpha: 0.82, delay: [0.05, 0.9], glow: 0.24, cool: 9, windK: 0.9, y: 0.7 }],
    dust: { n: 11, reach: 3, size: [0.8, 1.2], life: [2.6, 4.2], tint: BRICKDUST, alpha: 0.6 },
    debris: { n: 14, speed: [1.5, 4.2], up: [3.5, 8], size: [0.09, 0.22], life: [1.2, 2], tone: 0.34, tint: BRICKDUST },
    light: { color: '#ff9a48', peak: 80, range: 11, life: 0.7, y: 0.9 },
    residual: { fire: 'ruin', life: 45, size: 2 },
    scorch: 1.2,
    big: false,
  },
  epoch_building_m: {
    flash: { size: 2.9, life: 0.1, y: 1, tint: [1, 0.9, 0.76] },
    fountain: { n: 58, up: [1, 10], spread: 1.4, size: [1.5, 2.5], life: [2.2, 3.6], tint: BRICKDUST, tone: 0.13, alpha: 0.86 },
    fireball: { n: 12, spread: 1.1, size: [0.7, 1.2], grow: 1.9, life: [0.45, 0.85], up: [1, 2.8], out: 1.4, heat: [0.94, 0.1], stagger: 0.95, y: 0.7 },
    smoke: [{ n: 15, spread: 1.2, size: [1.3, 1.9], grow: 3, life: [7, 11], up: [1.7, 3.4], out: 0.7, tone: [0.024, 0.126], alpha: 0.85, delay: [0.05, 1.5], glow: 0.24, cool: 9, windK: 0.9, y: 0.9 }],
    dust: { n: 17, reach: 4.8, size: [1.1, 1.7], life: [3.4, 5.4], tint: BRICKDUST, alpha: 0.62 },
    debris: { n: 24, speed: [2, 5.6], up: [4.5, 10], size: [0.11, 0.3], life: [1.4, 2.4], tone: 0.34, tint: BRICKDUST },
    sparks: { n: 16, speed: [2, 6], up: [3, 8], life: [0.6, 1.3], size: 0.12 },
    light: { color: '#ff9440', peak: 140, range: 16, life: 1.1, y: 1.4 },
    residual: { fire: 'ruin', life: 65, size: 3 },
    scorch: 2,
    big: true,
    heat: { strength: 0.7, life: 5, radius: 2.4 },
  },
  epoch_building_l: {
    flash: { size: 4.2, life: 0.12, y: 1.4, tint: [1, 0.9, 0.76] },
    fountain: { n: 84, up: [1.2, 13], spread: 2.1, size: [2.1, 3.5], life: [2.8, 4.6], tint: BRICKDUST, tone: 0.13, alpha: 0.88 },
    fireball: { n: 18, spread: 1.8, size: [1, 1.7], grow: 2, life: [0.55, 1.05], up: [1.2, 3.6], out: 1.9, heat: [0.96, 0.1], stagger: 1.5, y: 0.9 },
    smoke: [{ n: 24, spread: 1.9, size: [1.8, 2.6], grow: 3, life: [9, 14], up: [2, 4.4], out: 0.9, tone: [0.02, 0.118], alpha: 0.86, delay: [0.05, 2.2], glow: 0.24, cool: 9, windK: 0.9, y: 1.2 }],
    dust: { n: 24, reach: 7, size: [1.5, 2.3], life: [4.2, 6.6], tint: BRICKDUST, alpha: 0.64 },
    debris: { n: 36, speed: [2.5, 7], up: [5.5, 12], size: [0.14, 0.38], life: [1.6, 2.8], tone: 0.34, tint: BRICKDUST },
    sparks: { n: 26, speed: [3, 8], up: [4, 10], life: [0.8, 1.6], size: 0.14 },
    light: { color: '#ff9040', peak: 210, range: 22, life: 1.5, y: 2 },
    residual: { fire: 'ruin', life: 90, size: 4.5 },
    scorch: 2.9,
    big: true,
    heat: { strength: 0.9, life: 7, radius: 3.2 },
  },
  // navio: a explosão nasce no convés, o óleo queima preto e alto
  epoch_ship: {
    flash: { size: 2.6, life: 0.1, y: 0.4 },
    fireball: { n: 9, spread: 0.7, size: [0.7, 1.15], grow: 2, life: [0.4, 0.8], up: [1.2, 3.4], out: 1.2, heat: [1, 0.12], stagger: 0.4, y: 0.3 },
    smoke: [{ n: 13, spread: 0.7, size: [1.1, 1.6], grow: 3.1, life: [6, 10], up: [1.6, 3.2], out: 0.5, tone: [0.016, 0.101], tint: OIL, alpha: 0.86, delay: [0.03, 1], glow: 0.24, cool: 9, windK: 1, y: 0.5 }],
    debris: { n: 16, speed: [2, 5.5], up: [4, 9], size: [0.09, 0.22], life: [1.4, 2.4], tone: 0.18 },
    sparks: { n: 18, speed: [2.5, 7], up: [3, 8], life: [0.7, 1.4], size: 0.12 },
    light: { color: '#ff9440', peak: 150, range: 16, life: 0.9, y: 1 },
    big: true,
    air: true,
  },
  // paiol do encouraçado: uma coluna de fogo mais alta que o mastro e a fumaça que abre em cima
  epoch_magazine: {
    flash: { size: 5.5, life: 0.16, y: 0.9 },
    jet: { n: 22, speed: [14, 30], size: [0.9, 1.7], life: [0.5, 1.05], delay: 0 },
    fireball: { n: 20, spread: 1.4, size: [1.2, 2], grow: 2.1, life: [0.7, 1.3], up: [2.5, 8], out: 2, heat: [1, 0.1], stagger: 0.6, y: 0.5 },
    smoke: [
      { n: 26, spread: 1.4, size: [2, 2.9], grow: 3.2, life: [11, 17], up: [4, 9], out: 0.9, tone: [0.012, 0.084], tint: OIL, alpha: 0.9, delay: [0.05, 1.4], glow: 0.24, cool: 9, windK: 0.9, y: 0.8 },
    ],
    debris: { n: 40, speed: [3, 9], up: [8, 17], size: [0.12, 0.36], life: [2.2, 3.6], tone: 0.16 },
    sparks: { n: 40, speed: [4, 11], up: [7, 16], life: [1, 2.2], size: 0.15 },
    light: { color: '#ffa050', peak: 420, range: 36, life: 1.6, y: 3 },
    lens: { width: 9, life: 0.4, strength: 0.4 },
    big: true,
    air: true,
  },
  // avião de lona e madeira (ou de alumínio, em 1939) que se espatifa: terra, gasolina e uma coluna preta
  epoch_crash: {
    flash: { size: 2.4, life: 0.1, y: 0.4, tint: [1, 0.9, 0.76] },
    fireball: { n: 11, spread: 0.8, size: [0.8, 1.35], grow: 2, life: [0.45, 0.9], up: [0.8, 2.6], out: 2.2, heat: [1, 0.12], stagger: 0.35, y: 0.4 },
    fountain: { n: 22, up: [1.4, 9], spread: 0.36, size: [0.5, 0.95], life: [1.3, 2.1], tint: SOIL, tone: 0.045, alpha: 0.9 },
    smoke: [{ n: 14, spread: 0.6, size: [1, 1.5], grow: 3.2, life: [6, 10], up: [1.6, 3.2], out: 0.5, tone: [0.016, 0.105], tint: OIL, alpha: 0.85, delay: [0.05, 0.9], glow: 0.24, cool: 9, windK: 0.95 }],
    dust: { n: 12, reach: 4, size: [0.8, 1.3], life: [2.2, 3.6], tint: SOIL, alpha: 0.52 },
    debris: { n: 20, speed: [2.5, 7], up: [3, 8], size: [0.1, 0.26], life: [1.4, 2.4], tone: 0.3 },
    sparks: { n: 16, speed: [3, 7], up: [2, 6], life: [0.6, 1.2] },
    light: { color: '#ff8a3a', peak: 130, range: 15, life: 0.9, y: 0.9 },
    residual: { fire: 'wreck', life: 30, size: 1.3 },
    scorch: 1.2,
    big: true,
    heat: { strength: 0.7, life: 4, radius: 1.8 },
  },

  // ------------------------------------------------------------ bazuca (impacto)
  bazooka: {
    flash: { size: 1.2, life: 0.07, y: 0.6, tint: [1, 1, 0.92] },
    jet: { n: 7, speed: [5, 9], size: [0.22, 0.4], life: [0.14, 0.26], delay: 0, along: true },
    fireball: { n: 3, spread: 0.12, size: [0.35, 0.55], grow: 1.8, life: [0.16, 0.26], up: [0.3, 0.6], out: 0.6, heat: [1, 0.4], stagger: 0.02, y: 0.6 },
    smoke: [{ n: 5, spread: 0.2, size: [0.45, 0.7], grow: 3, life: [1.6, 2.4], up: [0.5, 0.9], out: 0.5, tone: [0.55, 0.7], alpha: 0.6, delay: [0.03, 0.12], windK: 0.8, y: 0.6 }],
    sparks: { n: 14, speed: [3, 8], up: [1, 4], life: [0.25, 0.55], size: 0.1 },
    dust: { n: 3, reach: 1, size: [0.4, 0.6], life: [0.8, 1.2], tint: EARTH, alpha: 0.35 },
    light: { color: '#ffd59a', peak: 45, range: 7, life: 0.18, y: 0.7 },
    lens: { width: 3.5, life: 0.18, strength: 0.3 },
    big: false,
  },

  // ------------------------------------------------------------ aéreos
  air_drone: {
    flash: { size: 0.9, life: 0.08, y: 0 },
    fireball: { n: 3, spread: 0.12, size: [0.3, 0.5], grow: 1.8, life: [0.2, 0.32], up: [0, 0.4], out: 0.6, heat: [1, 0.3], stagger: 0.03 },
    smoke: [{ n: 4, spread: 0.15, size: [0.35, 0.55], grow: 2.6, life: [1.6, 2.4], up: [0.1, 0.4], out: 0.3, tone: [0.1, 0.35], alpha: 0.7, delay: [0.02, 0.1], windK: 0.9 }],
    debris: { n: 5, speed: [1, 2.5], up: [0, 1.5], size: [0.06, 0.1], life: [1.2, 2], tone: 0.2 },
    sparks: { n: 10, speed: [1.5, 4], up: [0, 2.5], life: [0.5, 1], size: 0.08 },
    light: { color: '#ffb060', peak: 30, range: 6, life: 0.25, y: 0 },
    lens: { width: 3, life: 0.2, strength: 0.25 },
    big: false,
    air: true,
  },
  air_uav: {
    flash: { size: 1.5, life: 0.1, y: 0 },
    fireball: { n: 5, spread: 0.3, size: [0.5, 0.8], grow: 1.9, life: [0.3, 0.5], up: [0, 0.5], out: 0.9, heat: [1, 0.22], stagger: 0.08 },
    smoke: [
      { n: 6, spread: 0.3, size: [0.6, 0.9], grow: 2.8, life: [2.4, 3.4], up: [0.1, 0.5], out: 0.4, tone: [0.08, 0.32], alpha: 0.75, delay: [0.03, 0.2], windK: 0.9, glow: 0.4 },
    ],
    debris: { n: 8, speed: [1.5, 3.5], up: [0, 2], size: [0.08, 0.14], life: [1.6, 2.4], tone: 0.2 },
    sparks: { n: 12, speed: [2, 5], up: [0, 3], life: [0.6, 1.2] },
    light: { color: '#ffa050', peak: 55, range: 9, life: 0.35, y: 0 },
    lens: { width: 4.5, life: 0.28, strength: 0.3 },
    big: false,
    air: true,
  },
  air_plane: {
    flash: { size: 2.4, life: 0.12, y: 0 },
    fireball: { n: 8, spread: 0.5, size: [0.8, 1.3], grow: 2, life: [0.45, 0.8], up: [0, 0.6], out: 1.6, heat: [1, 0.18], stagger: 0.12, stretch: 0.85 },
    smoke: [{ n: 9, spread: 0.6, size: [0.9, 1.4], grow: 3, life: [3, 4.5], up: [0, 0.4], out: 0.6, tone: [0.07, 0.3], alpha: 0.78, delay: [0.05, 0.3], windK: 1, glow: 0.55 }],
    debris: { n: 12, speed: [2, 5], up: [-0.5, 2.5], size: [0.1, 0.2], life: [2, 3.2], tone: 0.18 },
    sparks: { n: 18, speed: [2.5, 6], up: [-1, 3], life: [0.8, 1.6] },
    light: { color: '#ff9a48', peak: 110, range: 14, life: 0.55, y: 0 },
    lens: { width: 7, life: 0.4, strength: 0.4 },
    big: false,
    air: true,
  },
  air_bomber: {
    flash: { size: 3.6, life: 0.16, y: 0 },
    fireball: { n: 12, spread: 1, size: [1, 1.7], grow: 2, life: [0.6, 1], up: [0, 0.7], out: 2, heat: [1, 0.15], stagger: 0.35, stretch: 0.85 },
    smoke: [{ n: 13, spread: 1, size: [1.2, 1.8], grow: 3, life: [4, 6], up: [0, 0.5], out: 0.8, tone: [0.06, 0.3], alpha: 0.8, delay: [0.05, 0.5], windK: 1, glow: 0.6 }],
    debris: { n: 18, speed: [2.5, 6], up: [-0.5, 3], size: [0.14, 0.28], life: [2.4, 3.6], tone: 0.16 },
    sparks: { n: 24, speed: [3, 7], up: [-1, 3.5], life: [1, 1.8] },
    light: { color: '#ff9040', peak: 170, range: 18, life: 0.8, y: 0 },
    lens: { width: 10, life: 0.5, strength: 0.5 },
    big: true,
    air: true,
  },
  air_crash: {
    flash: { size: 2.4, life: 0.14, y: 0.4 },
    fireball: { n: 8, spread: 0.6, size: [0.8, 1.3], grow: 2.2, life: [0.45, 0.8], up: [0.4, 1], out: 2.2, heat: [1, 0.15], stagger: 0.2, stretch: 0.6, y: 0.4 },
    smoke: [
      { n: 9, spread: 0.6, size: [1, 1.5], grow: 3.2, life: [4.5, 6.5], up: [1.3, 2.2], out: 0.5, tone: [0.05, 0.28], tint: OIL, alpha: 0.82, delay: [0.05, 0.5], glow: 0.65 },
    ],
    dust: { n: 10, reach: 3.4, size: [0.8, 1.2], life: [1.8, 2.6], tint: EARTH, alpha: 0.5 },
    debris: { n: 10, speed: [2.5, 6], up: [2, 5], size: [0.1, 0.22], life: [1.2, 2], tone: 0.16 },
    sparks: { n: 14, speed: [3, 7], up: [2, 5], life: [0.5, 1] },
    light: { color: '#ff8a3a', peak: 120, range: 14, life: 0.8, y: 0.9 },
    lens: { width: 8, life: 0.45, strength: 0.45 },
    residual: { fire: 'wreck', life: 22, size: 1.3 },
    scorch: 1.3,
    big: true,
    heat: { strength: 0.6, life: 3, radius: 1.8 },
  },
  drone_crash: {
    flash: { size: 1.2, life: 0.1, y: 0.3 },
    fireball: { n: 3, spread: 0.2, size: [0.35, 0.55], grow: 1.9, life: [0.25, 0.4], up: [0.4, 0.8], out: 0.8, heat: [1, 0.25], stagger: 0.05, y: 0.3 },
    smoke: [{ n: 4, spread: 0.2, size: [0.45, 0.7], grow: 2.8, life: [2.2, 3.2], up: [0.8, 1.4], out: 0.3, tone: [0.08, 0.32], alpha: 0.75, delay: [0.03, 0.2], glow: 0.4 }],
    dust: { n: 4, reach: 1.2, size: [0.4, 0.6], life: [1, 1.5], tint: EARTH, alpha: 0.4 },
    sparks: { n: 8, speed: [1.5, 4], up: [1.5, 3.5], life: [0.4, 0.8], size: 0.08 },
    light: { color: '#ffa050', peak: 40, range: 7, life: 0.35, y: 0.5 },
    residual: { fire: 'small', life: 9, size: 0.5 },
    scorch: 0.5,
    big: false,
  },
};

export type ExplosionName = keyof typeof EXPLOSIONS;

/** Preset de destruição de prédio pelo tamanho da base (lado no mundo). */
export function buildingExplosion(size: number): ExplosionName {
  return size >= 4.2 ? 'building_l' : size >= 2.6 ? 'building_m' : 'building_s';
}

const HEAVY = new Set(['tank', 'mbt', 'artillery']);

/** Preset de destruição de uma tropa motorizada pelo tipo. */
export function vehicleExplosion(type: string): ExplosionName {
  if (type === 'rocket_artillery') return 'rocket_vehicle';
  return HEAVY.has(type) ? 'vehicle_h' : 'vehicle_l';
}

/** Preset do abate de uma aeronave (no ar) pelo tipo. */
export function airExplosion(type: string): ExplosionName {
  if (type === 'drone') return 'air_drone';
  if (type === 'recon') return 'air_uav';
  if (type === 'bomber' || type === 'airlifter' || type === 'transport' || type === 'zeppelin') return 'air_bomber';
  return 'air_plane';
}

// ---------------------------------------------------------------- execução

const rnd = (r: Range) => r[0] + Math.random() * (r[1] - r[0]);

export interface BurstFields {
  fire: ParticleField;
  smoke: ParticleField;
}

/**
 * Solta todas as partículas de um preset. `q` (0..1) é a densidade do preset gráfico e do orçamento do KGPS (menos
 * partículas, mesmas formas); `scale` multiplica o tamanho; `dir` (x, z, unitário) orienta jato e fagulhas da bazuca.
 */
export function spawnExplosion(f: BurstFields, x: number, y: number, z: number, p: ExplosionPreset, q: number, scale = 1, dir?: { x: number; y: number; z: number }): void {
  const n = (k: number) => (k <= 0 ? 0 : Math.max(1, Math.round(k * q)));
  const s = scale;
  // clarão: núcleo quente e curto, mais um halo largo e fraco que some mais devagar
  const t = p.flash.tint ?? [1, 1, 1];
  f.fire.emit({
    x,
    y: y + p.flash.y * s,
    z,
    life: p.flash.life,
    s0: p.flash.size * 0.45 * s,
    s1: p.flash.size * s,
    grow: 0.3,
    r: t[0],
    g: t[1],
    b: t[2],
    alpha: 1,
    fadeIn: 0.02,
    fadeOut: 2,
    h0: 1,
    h1: 0.85,
    windK: 0,
    spin: 0,
  });
  f.fire.emit({
    x,
    y: y + p.flash.y * s,
    z,
    life: p.flash.life * 2.6,
    s0: p.flash.size * 0.9 * s,
    s1: p.flash.size * 1.7 * s,
    grow: 0.4,
    r: 0.55,
    g: 0.45,
    b: 0.35,
    alpha: 0.22,
    fadeIn: 0.05,
    fadeOut: 1.6,
    h0: 0.75,
    h1: 0.4,
    windK: 0,
    spin: 0,
  });

  const fb = p.fireball;
  if (fb)
    for (let i = 0, m = n(fb.n); i < m; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * fb.spread * s;
      const out = fb.out * (0.5 + Math.random() * 0.7) * s;
      const size = rnd(fb.size) * s;
      // as primeiras nascem no centro e quentes; as atrasadas, mais para fora: o fogo "rola" em sequência
      const k = m > 1 ? i / (m - 1) : 0;
      f.fire.emit({
        x: x + Math.cos(a) * r,
        y: y + (fb.y ?? 0.5) * s + Math.random() * 0.3 * s,
        z: z + Math.sin(a) * r,
        vx: Math.cos(a) * out,
        vy: rnd(fb.up) * s,
        vz: Math.sin(a) * out,
        life: rnd(fb.life),
        delay: k * fb.stagger * (0.6 + Math.random() * 0.4),
        s0: size * 0.45,
        s1: size * fb.grow,
        grow: 0.4,
        drag: 2.2,
        lift: 0.8 * s,
        windK: 0.35,
        r: 1,
        g: 1,
        b: 1,
        alpha: 0.95,
        fadeIn: 0.06,
        fadeOut: 1.15,
        h0: fb.heat[0] * (0.9 + Math.random() * 0.1),
        h1: fb.heat[1],
        ext: (fb.stretch ?? 1) * (0.85 + Math.random() * 0.3),
        spin: (Math.random() - 0.5) * 1.2,
      });
    }

  for (const sm of p.smoke ?? [])
    for (let i = 0, m = n(sm.n); i < m; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * sm.spread * s;
      const out = sm.out * (0.5 + Math.random() * 0.8) * s;
      const tint = sm.tint ?? SMOKE_DARK;
      const t0 = sm.tone[0] * (0.85 + Math.random() * 0.3);
      const t1 = sm.tone[1] * (0.9 + Math.random() * 0.2);
      const size = rnd(sm.size) * s;
      f.smoke.emit({
        x: x + Math.cos(a) * r,
        y: y + (sm.y ?? 0.6) * s,
        z: z + Math.sin(a) * r,
        vx: Math.cos(a) * out,
        vy: rnd(sm.up) * s,
        vz: Math.sin(a) * out,
        life: rnd(sm.life),
        delay: rnd(sm.delay),
        s0: size * 0.5,
        s1: size * sm.grow,
        grow: 0.55,
        drag: 0.55,
        lift: (sm.lift ?? 0.15) * s,
        windK: sm.windK ?? 0.75,
        r: tint[0] * t0,
        g: tint[1] * t0,
        b: tint[2] * t0,
        r1: tint[0] * t1,
        g1: tint[1] * t1,
        b1: tint[2] * t1,
        alpha: sm.alpha * (0.8 + Math.random() * 0.25),
        fadeIn: 0.1,
        fadeOut: sm.cool ? 0.9 : 1.4,
        h0: sm.glow ?? 0,
        h1: -(sm.glow ?? 0) * (sm.cool ?? 2),
        spin: (Math.random() - 0.5) * 0.35,
      });
    }

  const du = p.dust;
  if (du && !p.air)
    for (let i = 0, m = n(du.n); i < m; i++) {
      // saia de poeira: anel rente ao chão que corre para fora e perde força (arrasto alto)
      const a = (i / m) * Math.PI * 2 + Math.random() * 0.5;
      const v = du.reach * 2.2 * (0.7 + Math.random() * 0.5) * s;
      const size = rnd(du.size) * s;
      const tone = 0.48 + Math.random() * 0.1;
      f.smoke.emit({
        x: x + Math.cos(a) * 0.3 * s,
        y: 0.25,
        z: z + Math.sin(a) * 0.3 * s,
        vx: Math.cos(a) * v,
        vy: 0.25,
        vz: Math.sin(a) * v,
        life: rnd(du.life),
        delay: Math.random() * 0.06,
        s0: size * 0.5,
        s1: size * 2.4,
        grow: 0.5,
        drag: 2.6,
        lift: 0.05,
        windK: 0.5,
        r: du.tint[0] * tone,
        g: du.tint[1] * tone,
        b: du.tint[2] * tone,
        r1: du.tint[0] * (tone + 0.1),
        g1: du.tint[1] * (tone + 0.1),
        b1: du.tint[2] * (tone + 0.1),
        alpha: du.alpha,
        fadeIn: 0.05,
        fadeOut: 1.6,
        spin: (Math.random() - 0.5) * 0.4,
      });
    }

  const fo = p.fountain;
  if (fo)
    for (let i = 0, m = n(fo.n); i < m; i++) {
      // chafariz: terra lançada para cima num cone estreito, que cai de volta e abre
      const a = Math.random() * Math.PI * 2;
      const sp = fo.spread * Math.random() * 3 * s;
      // coluna da época: com menos punhados (aparelho leve) cada um é maior, para ela continuar cheia
      const full = fo.tone === undefined ? 1 : Math.min(1.45, 1 / Math.sqrt(Math.max(0.3, q)));
      const size = rnd(fo.size) * s * full;
      const tone = fo.tone === undefined ? 0.32 + Math.random() * 0.12 : fo.tone * (0.8 + Math.random() * 0.6);
      const pale = fo.tone === undefined ? 0.15 : fo.tone * 0.9;
      f.smoke.emit({
        x,
        y: y + 0.2,
        z,
        vx: Math.cos(a) * sp,
        // coluna fechada: cada punhado de terra fica numa faixa da altura, sem vão no meio
        vy: (fo.tone === undefined ? rnd(fo.up) : fo.up[0] + ((i + Math.random()) / m) * (fo.up[1] - fo.up[0])) * s,
        vz: Math.sin(a) * sp,
        life: rnd(fo.life),
        delay: Math.random() * 0.05,
        s0: size * 0.6,
        s1: size * 2.6,
        grow: 0.6,
        drag: 0.9,
        lift: -7,
        windK: 0.3,
        r: fo.tint[0] * tone,
        g: fo.tint[1] * tone,
        b: fo.tint[2] * tone,
        r1: fo.tint[0] * (tone + pale),
        g1: fo.tint[1] * (tone + pale),
        b1: fo.tint[2] * (tone + pale),
        alpha: fo.alpha ?? 0.75,
        fadeIn: 0.03,
        fadeOut: 1.8,
      });
    }

  const de = p.debris;
  if (de)
    for (let i = 0, m = n(de.n); i < m; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rnd(de.speed) * s;
      const tint = de.tint ?? [1, 1, 1];
      const tone = de.tone * (0.7 + Math.random() * 0.6);
      f.smoke.emit({
        x: x + Math.cos(a) * 0.2 * s,
        y: y + 0.5 * s,
        z: z + Math.sin(a) * 0.2 * s,
        vx: Math.cos(a) * v,
        vy: rnd(de.up) * s,
        vz: Math.sin(a) * v,
        life: rnd(de.life),
        s0: rnd(de.size) * s,
        s1: rnd(de.size) * s,
        drag: 0.3,
        lift: -9.8,
        windK: 0,
        spin: (Math.random() - 0.5) * 14,
        r: tint[0] * tone,
        g: tint[1] * tone,
        b: tint[2] * tone,
        alpha: 1,
        fadeIn: 0.01,
        fadeOut: 4,
        ext: 1,
      });
    }

  const sp = p.sparks;
  if (sp)
    for (let i = 0, m = n(sp.n); i < m; i++) {
      let vx: number;
      let vz: number;
      let vy = rnd(sp.up) * s;
      const v = rnd(sp.speed) * s;
      if (dir) {
        // bazuca: cone na direção do tiro (e um pouco para trás, ricocheteando)
        const back = Math.random() < 0.3 ? -0.6 : 1;
        vx = (dir.x * back + (Math.random() - 0.5) * 0.9) * v;
        vz = (dir.z * back + (Math.random() - 0.5) * 0.9) * v;
        vy += dir.y * v * 0.5;
      } else {
        const a = Math.random() * Math.PI * 2;
        vx = Math.cos(a) * v;
        vz = Math.sin(a) * v;
      }
      const size = (sp.size ?? 0.14) * s * (0.7 + Math.random() * 0.6);
      f.fire.emit({
        x,
        y: y + 0.5 * s,
        z,
        vx,
        vy,
        vz,
        life: rnd(sp.life),
        s0: size,
        s1: size * 0.4,
        grow: 1,
        drag: 0.6,
        lift: -9,
        windK: 0.1,
        r: 1,
        g: 0.9,
        b: 0.75,
        alpha: 1,
        fadeIn: 0.01,
        fadeOut: 1.5,
        h0: 0.95,
        h1: 0.4,
        ext: 1.6,
        spin: 0,
      });
    }

  const je = p.jet;
  if (je)
    for (let i = 0, m = n(je.n); i < m; i++) {
      // jato: língua de fogo estreita (para cima no veículo pesado; na direção do tiro na bazuca)
      const v = rnd(je.speed) * s;
      const d = je.along && dir ? dir : { x: 0, y: 1, z: 0 };
      const w = 0.12;
      const size = rnd(je.size) * s;
      f.fire.emit({
        x,
        y: y + 0.6 * s,
        z,
        vx: (d.x + (Math.random() - 0.5) * w) * v,
        vy: (d.y + (Math.random() - 0.5) * w) * v,
        vz: (d.z + (Math.random() - 0.5) * w) * v,
        life: rnd(je.life),
        delay: je.delay + (i / m) * 0.08,
        s0: size,
        s1: size * 1.8,
        grow: 0.5,
        drag: 3.2,
        windK: 0.2,
        r: 1,
        g: 1,
        b: 1,
        alpha: 0.9,
        fadeIn: 0.04,
        fadeOut: 1.2,
        h0: 1,
        h1: 0.3,
        ext: je.along ? 1 : 1.8,
      });
    }

  const co = p.cookoff;
  if (co)
    for (let i = 0; i < co.n; i++) {
      // estalos: clarão pequeno com fagulhas, em momentos sorteados depois do principal
      const at = 0.35 + Math.random() * co.span;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * co.radius * s;
      const cx = x + Math.cos(a) * r;
      const cz = z + Math.sin(a) * r;
      f.fire.emit({
        x: cx,
        y: y + 0.6 * s,
        z: cz,
        life: 0.18,
        delay: at,
        s0: 0.5 * s,
        s1: 1.2 * s,
        grow: 0.3,
        r: 1,
        g: 1,
        b: 1,
        alpha: 1,
        fadeIn: 0.02,
        fadeOut: 1.6,
        h0: 1,
        h1: 0.5,
        windK: 0,
      });
      for (let k = 0; k < 4; k++) {
        const b = Math.random() * Math.PI * 2;
        const v = (2 + Math.random() * 4) * s;
        f.fire.emit({
          x: cx,
          y: y + 0.6 * s,
          z: cz,
          vx: Math.cos(b) * v,
          vy: (2 + Math.random() * 4) * s,
          vz: Math.sin(b) * v,
          life: 0.5 + Math.random() * 0.4,
          delay: at,
          s0: 0.12 * s,
          s1: 0.05 * s,
          grow: 1,
          drag: 0.6,
          lift: -9,
          windK: 0.1,
          r: 1,
          g: 0.9,
          b: 0.75,
          alpha: 1,
          fadeIn: 0.01,
          h0: 0.95,
          h1: 0.4,
          ext: 1.6,
          spin: 0,
        });
      }
    }
}
