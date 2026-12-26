import type { ExplosionName } from './explosions.ts';
import type { ParticleField } from './ParticleField.ts';

/**
 * Explosões da Grande Guerra em camadas (26/12, `docs/EFEITOS_GRANDE_GUERRA.md`). O preset (`explosions.ts`) faz o clarão,
 * a coluna e a poeira; aqui ficam as camadas que dão escala de cinema, na ordem em que o olho as lê:
 *
 * 1. a frente de choque: um anel claro e raso que corre pelo chão e some em meio segundo;
 * 2. os dedos de terra: jatos em leque, mais finos e rápidos na ponta, que abrem e caem (a silhueta das fotos da época);
 * 3. os torrões: pedaços duros em arco, e cada um dos maiores levanta pó onde cai;
 * 4. o véu: fumaça alta e lenta que o vento deita e que fica pairando depois que tudo acabou;
 * 5. as brasas: nos incêndios, fagulhas que sobem com o ar quente em vez de cair.
 *
 * Só visual. Tudo sai dos dois campos de partículas que já existem: nenhum material, nenhuma luz e nenhum desenho a mais.
 */

type RGB = readonly [number, number, number];
/** Terra revolvida, tijolo moído e fumaça de óleo. */
const SOIL: RGB = [0.8, 0.68, 0.54];
const BRICK: RGB = [0.95, 0.78, 0.66];

export interface Layers {
  /** Raio de referência (unidades do mundo): a cratera de uma granada comum tem ~0,65. */
  r: number;
  shock?: number;
  fingers?: number;
  clods?: number;
  veil?: number;
  embers?: number;
  brick?: boolean;
  /** Tom do véu: 0 preto de óleo, 1 poeira clara. */
  veilTone?: number;
}

/** Que camadas cada explosão ganha (as que não estão aqui só trocam de preset). */
export const EPOCH_LAYERS: Partial<Record<ExplosionName, Layers>> = {
  shell: { r: 0.85, shock: 16, fingers: 7, clods: 12, veil: 2, veilTone: 0.16 },
  shell_big: { r: 1.75, shock: 26, fingers: 11, clods: 26, veil: 5, veilTone: 0.14 },
  wreck: { r: 1, shock: 9, clods: 8, veil: 5, embers: 12, veilTone: 0.06 },
  epoch_building_s: { r: 1.1, shock: 10, clods: 14, veil: 4, embers: 14, brick: true, veilTone: 0.2 },
  epoch_building_m: { r: 1.7, shock: 16, clods: 24, veil: 7, embers: 26, brick: true, veilTone: 0.17 },
  epoch_building_l: { r: 2.5, shock: 22, clods: 36, veil: 10, embers: 40, brick: true, veilTone: 0.14 },
  epoch_ship: { r: 1.5, embers: 22, veil: 7, veilTone: 0.05 },
  epoch_magazine: { r: 2.6, embers: 48, veil: 11, veilTone: 0.05 },
  epoch_crash: { r: 1.5, shock: 14, fingers: 6, clods: 16, veil: 6, embers: 18, veilTone: 0.06 },
};

/** No modo, cada explosão do jogo normal vira a da época. */
export const EPOCH_SWAP: Record<string, ExplosionName> = {
  small: 'shell',
  big: 'shell_big',
  salvo: 'shell',
  building_s: 'epoch_building_s',
  building_m: 'epoch_building_m',
  building_l: 'epoch_building_l',
  vehicle_l: 'wreck',
  vehicle_h: 'wreck',
  rocket_vehicle: 'wreck',
  air_crash: 'epoch_crash',
};

/** Tempo que um torrão leva para voltar ao chão (o arrasto dele é quase nada). */
export const clodFlight = (vy: number, y0: number): number => (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0, y0))) / 9.8;

export interface BlastFields {
  fire: ParticleField;
  smoke: ParticleField;
}

/** Solta as camadas em (x, y, z). `q` é a densidade (0,2 a 1); `veil` diz se ainda cabe fumaça que demora a sair. */
export function epochLayers(f: BlastFields, x: number, y: number, z: number, L: Layers, q: number, scale: number, veil: boolean): void {
  const r = L.r * scale;
  const n = (k = 0) => (k <= 0 ? 0 : Math.max(2, Math.round(k * q)));
  const tint = L.brick ? BRICK : SOIL;

  // 1. frente de choque: fina, clara, muito rápida e rente ao chão
  for (let i = 0, m = n(L.shock); i < m; i++) {
    const a = (i / m) * Math.PI * 2 + Math.random() * 0.25;
    const v = (13 + Math.random() * 3) * Math.sqrt(r);
    f.smoke.emit({
      x: x + Math.cos(a) * r * 0.5,
      y: y + 0.12,
      z: z + Math.sin(a) * r * 0.5,
      vx: Math.cos(a) * v,
      vy: 0.1,
      vz: Math.sin(a) * v,
      life: 0.55 + Math.random() * 0.25,
      s0: 0.35 * r,
      s1: 1.5 * r,
      grow: 0.8,
      drag: 3.4,
      windK: 0.1,
      r: 0.4,
      g: 0.37,
      b: 0.31,
      r1: 0.46,
      g1: 0.42,
      b1: 0.36,
      alpha: 0.42,
      fadeIn: 0.02,
      fadeOut: 1.4,
      spin: 0,
    });
  }

  // 2. dedos de terra: cada jato é uma fila de punhados na mesma direção, o da ponta mais rápido, menor e mais escuro
  const fingers = n(L.fingers);
  const turn = Math.random() * Math.PI * 2;
  for (let i = 0; i < fingers; i++) {
    const a = turn + (i / fingers) * Math.PI * 2 + (Math.random() - 0.5) * 0.7;
    const lean = 0.35 + Math.random() * 0.75;
    const v = (7 + Math.random() * 4.5) * Math.sqrt(r);
    const steps = q > 0.6 ? 8 : 5;
    for (let k = 1; k <= steps; k++) {
      const u = k / steps;
      const tone = 0.04 + 0.02 * (1 - u) + Math.random() * 0.025;
      const w = v * (0.3 + 0.7 * u);
      f.smoke.emit({
        x,
        y: y + 0.15,
        z,
        vx: Math.cos(a) * Math.sin(lean) * w,
        vy: Math.cos(lean) * w * 1.15,
        vz: Math.sin(a) * Math.sin(lean) * w,
        life: 1.1 + 0.5 * u + Math.random() * 0.25,
        s0: (0.55 - 0.3 * u) * r,
        s1: (1.5 - 0.75 * u) * r,
        grow: 0.7,
        drag: 0.7,
        lift: -8,
        windK: 0.12,
        r: SOIL[0] * tone,
        g: SOIL[1] * tone,
        b: SOIL[2] * tone,
        r1: SOIL[0] * (tone + 0.045),
        g1: SOIL[1] * (tone + 0.045),
        b1: SOIL[2] * (tone + 0.045),
        alpha: 0.92,
        fadeIn: 0.02,
        fadeOut: 1.7,
        spin: (Math.random() - 0.5) * 0.6,
      });
    }
  }

  // 3. torrões em arco; um a cada três levanta pó no lugar e na hora em que cai
  for (let i = 0, m = n(L.clods); i < m; i++) {
    const a = Math.random() * Math.PI * 2;
    const out = (1.4 + Math.random() * 3.6) * Math.sqrt(r);
    const vy = (5 + Math.random() * 6.5) * Math.sqrt(r);
    const size = (0.07 + Math.random() * 0.15) * Math.sqrt(r);
    const tone = 0.05 + Math.random() * 0.06;
    const t = clodFlight(vy, 0.2);
    f.smoke.emit({
      x,
      y: y + 0.2,
      z,
      vx: Math.cos(a) * out,
      vy,
      vz: Math.sin(a) * out,
      life: t,
      s0: size,
      s1: size,
      drag: 0.02,
      lift: -9.8,
      windK: 0,
      spin: (Math.random() - 0.5) * 16,
      r: tint[0] * tone,
      g: tint[1] * tone,
      b: tint[2] * tone,
      alpha: 1,
      fadeIn: 0.01,
      fadeOut: 0.12,
      ext: 1,
    });
    if (i % 3 === 0)
      f.smoke.emit({
        x: x + Math.cos(a) * out * t * 0.98,
        y: y + 0.08,
        z: z + Math.sin(a) * out * t * 0.98,
        vy: 0.5,
        life: 0.9 + Math.random() * 0.5,
        delay: t,
        s0: size * 1.2,
        s1: size * 5.5,
        grow: 0.45,
        drag: 2,
        lift: -0.3,
        windK: 0.4,
        r: 0.24,
        g: 0.21,
        b: 0.17,
        r1: 0.34,
        g1: 0.3,
        b1: 0.25,
        alpha: 0.5,
        fadeOut: 1.4,
      });
  }

  // 4. véu: sobe devagar, deita no vento e demora a sumir
  if (veil)
    for (let i = 0, m = n(L.veil); i < m; i++) {
      const u = m > 1 ? i / (m - 1) : 0.5;
      const t0 = L.veilTone ?? 0.3;
      const t1 = Math.min(0.5, t0 + 0.14);
      const c = t0 < 0.12 ? ([1, 0.99, 0.98] as const) : tint;
      f.smoke.emit({
        x: x + (Math.random() - 0.5) * r,
        y: y + r * (0.7 + u * 1.6),
        z: z + (Math.random() - 0.5) * r,
        vx: (Math.random() - 0.5) * 0.5,
        vy: (1 + u * 1.7) * (0.8 + r * 0.25),
        vz: (Math.random() - 0.5) * 0.5,
        life: 9 + Math.random() * 6,
        delay: 0.25 + Math.random() * 0.9,
        s0: r * 0.9,
        s1: r * (3 + Math.random() * 1.1),
        grow: 0.5,
        drag: 0.35,
        lift: 0.05,
        windK: 0.95,
        r: c[0] * t0,
        g: c[1] * t0,
        b: c[2] * t0,
        r1: c[0] * t1,
        g1: c[1] * t1,
        b1: c[2] * t1,
        alpha: 0.5,
        fadeIn: 0.12,
        fadeOut: 1.2,
        h0: L.embers ? 0.3 : 0,
        h1: -0.9,
        spin: (Math.random() - 0.5) * 0.16,
      });
    }

  // 5. brasas: sobem com o calor, vão com o vento e apagam no caminho
  for (let i = 0, m = n(L.embers); i < m; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = Math.random() * 2.4 * r;
    const size = 0.05 + Math.random() * 0.06;
    f.fire.emit({
      x: x + Math.cos(a) * r * 0.5,
      y: y + 0.5 + Math.random() * r,
      z: z + Math.sin(a) * r * 0.5,
      vx: Math.cos(a) * v,
      vy: 2.5 + Math.random() * 4.5,
      vz: Math.sin(a) * v,
      life: 1.8 + Math.random() * 2.6,
      delay: Math.random() * 1.6,
      s0: size,
      s1: size * 0.6,
      grow: 1,
      drag: 1.1,
      lift: 0.7,
      windK: 0.9,
      r: 1,
      g: 0.85,
      b: 0.6,
      alpha: 1,
      fadeIn: 0.03,
      fadeOut: 1.1,
      h0: 0.8,
      h1: 0.32,
      ext: 1.2,
      spin: 0,
    });
  }
}

/** Metralha no chão (caça que ataca em voo baixo): cada bala levanta um jato curto de terra. */
export function strafeSpurt(f: BlastFields, x: number, y: number, z: number, q: number): void {
  for (let i = 0, m = q > 0.6 ? 4 : 2; i < m; i++) {
    const t = 0.2 + Math.random() * 0.08;
    f.smoke.emit({
      x,
      y: y + 0.05,
      z,
      vx: (Math.random() - 0.5) * 0.7,
      vy: 1.6 + i * 1.1,
      vz: (Math.random() - 0.5) * 0.7,
      life: 0.7 + Math.random() * 0.25,
      s0: 0.1,
      s1: 0.42 - i * 0.05,
      grow: 0.6,
      drag: 1,
      lift: -6,
      windK: 0.2,
      r: SOIL[0] * t,
      g: SOIL[1] * t,
      b: SOIL[2] * t,
      r1: 0.45,
      g1: 0.4,
      b1: 0.33,
      alpha: 0.85,
      fadeIn: 0.02,
      fadeOut: 1.5,
    });
  }
  f.smoke.emit({
    x,
    y: y + 0.1,
    z,
    vy: 0.3,
    life: 2 + Math.random(),
    s0: 0.2,
    s1: 0.95,
    grow: 0.45,
    drag: 1.4,
    windK: 0.7,
    r: 0.5,
    g: 0.44,
    b: 0.36,
    r1: 0.6,
    g1: 0.55,
    b1: 0.47,
    alpha: 0.28,
  });
}

/**
 * Sopro de peça pesada: a língua de fogo na frente do cano, a fumaça que sai em anel e rola para a frente, e o chão debaixo da
 * boca varrido pela pressão.
 */
export function gunBlast(f: BlastFields, at: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, size: number, ground: boolean, q: number): void {
  const n = (k: number) => Math.max(2, Math.round(k * q));
  for (let i = 0, m = n(6); i < m; i++) {
    const v = (4 + i * 2.4) * size;
    f.fire.emit({
      x: at.x,
      y: at.y,
      z: at.z,
      vx: dir.x * v,
      vy: dir.y * v,
      vz: dir.z * v,
      life: 0.1 + i * 0.022,
      s0: 0.34 * size,
      s1: (0.95 - i * 0.07) * size,
      grow: 0.5,
      drag: 4,
      windK: 0,
      r: 1,
      g: 0.95,
      b: 0.85,
      alpha: 0.95,
      fadeIn: 0.02,
      fadeOut: 1.2,
      h0: 1,
      h1: 0.35,
    });
  }
  // eixos do anel: dois vetores perpendiculares ao cano
  const sx = -dir.z;
  const sz = dir.x;
  const sl = Math.hypot(sx, sz) || 1;
  for (let i = 0, m = n(12); i < m; i++) {
    const a = (i / m) * Math.PI * 2;
    const c = Math.cos(a) * 1.5 * size;
    const u = Math.sin(a) * 1.5 * size;
    const fwd = (3.2 + Math.random() * 2.2) * size;
    const t = 0.55 + Math.random() * 0.12;
    f.smoke.emit({
      x: at.x,
      y: at.y,
      z: at.z,
      vx: dir.x * fwd + (sx / sl) * c,
      vy: dir.y * fwd + u,
      vz: dir.z * fwd + (sz / sl) * c,
      life: 2.4 + Math.random() * 1.6,
      delay: 0.03,
      s0: 0.24 * size,
      s1: 1.5 * size,
      grow: 0.5,
      drag: 2.1,
      lift: 0.12,
      windK: 0.8,
      r: t,
      g: t * 0.97,
      b: t * 0.92,
      r1: 0.74,
      g1: 0.72,
      b1: 0.69,
      alpha: 0.5,
      fadeIn: 0.05,
      h0: 0.55,
      h1: -2.5,
    });
  }
  if (!ground) return;
  for (let i = 0, m = n(9); i < m; i++) {
    const a = (i / m) * Math.PI * 2 + Math.random() * 0.4;
    const v = (3.4 + Math.random() * 1.6) * size;
    f.smoke.emit({
      x: at.x + dir.x * 0.3 + Math.cos(a) * 0.2,
      y: 0.14,
      z: at.z + dir.z * 0.3 + Math.sin(a) * 0.2,
      vx: Math.cos(a) * v + dir.x * 1.4,
      vy: 0.2,
      vz: Math.sin(a) * v + dir.z * 1.4,
      life: 1.5 + Math.random(),
      s0: 0.22 * size,
      s1: 1.25 * size,
      grow: 0.5,
      drag: 2.8,
      windK: 0.5,
      r: 0.56,
      g: 0.49,
      b: 0.4,
      r1: 0.64,
      g1: 0.58,
      b1: 0.5,
      alpha: 0.4,
    });
  }
}

/** Fumaça de batalha: véu ralo e baixo que fica sobre o lugar da luta e o vento arrasta. */
export function battleHaze(f: BlastFields, x: number, y: number, z: number, q: number): void {
  const t = 0.42 + Math.random() * 0.08;
  const a = Math.random() * Math.PI * 2;
  const d = Math.random() * 5;
  for (let i = 0, m = q > 0.6 ? 2 : 1; i < m; i++)
    f.smoke.emit({
      x: x + Math.cos(a + i) * d,
      y: y + 0.7 + Math.random() * 0.8,
      z: z + Math.sin(a + i) * d,
      vy: 0.08,
      life: 10 + Math.random() * 5,
      s0: 2.4,
      s1: 6.5,
      grow: 0.6,
      drag: 0.4,
      windK: 0.55,
      r: t,
      g: t * 0.97,
      b: t * 0.9,
      r1: t + 0.1,
      g1: (t + 0.1) * 0.97,
      b1: (t + 0.1) * 0.92,
      alpha: 0.13,
      fadeIn: 0.25,
      fadeOut: 1,
      spin: 0.03,
    });
}
