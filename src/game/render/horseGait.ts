/**
 * Trote do cavalo de tração (24/12, só visual): as patas andam em diagonal (a da frente de um lado com a de trás do
 * outro), a pata no chão recua na velocidade do cavalo (não escorrega) e a do ar dobra e avança. Funções puras.
 *
 * Medidas no modelo do cavalo (`models/epochStreet.ts`): frente = +x, chão em y = 0.
 */
export const HORSE = {
  /** Altura da junta da perna no corpo e os dois ossos. */
  hip: 0.178,
  upper: 0.094,
  lower: 0.101,
  /** Pernas: junta (x, z) e a fase no ciclo. */
  legs: [
    { x: 0.1, z: -0.03, at: 0, front: true },
    { x: -0.092, z: 0.03, at: 0.03, front: false },
    { x: 0.1, z: 0.03, at: 0.5, front: true },
    { x: -0.092, z: -0.03, at: 0.53, front: false },
  ],
} as const;

/** Quanto a pata anda em relação ao corpo enquanto está no chão. */
const SWEEP = 0.15;

/** Comprimento da passada (distância por ciclo) na velocidade `v`: mais rápido, passada mais longa. */
export const horseStride = (v: number): number => Math.min(0.62, 0.3 + 0.18 * v);

/** Pata na fase `p` (0–1) da passada `stride`: deslocamento em x em relação à junta, altura e se está no chão. */
export function hoofAt(p: number, stride: number, out: { x: number; y: number; planted: boolean }): void {
  const duty = Math.min(0.6, SWEEP / stride);
  const f = p - Math.floor(p);
  out.planted = f < duty;
  if (out.planted) {
    out.x = SWEEP / 2 - f * stride;
    out.y = 0;
    return;
  }
  const u = (f - duty) / (1 - duty);
  // sai e chega na velocidade do chão, para a pata não bater
  const e = u * u * (3 - 2 * u);
  out.x = -SWEEP / 2 + SWEEP * e;
  out.y = 0.05 * Math.sin(Math.PI * Math.min(1, u * 1.12)) * (1 - 0.35 * u);
}

/**
 * Ângulos da perna (rad em torno de z, 0 = reta para baixo) para a pata em (x, y) da junta a `hip` do chão. A da frente
 * dobra o joelho para a frente; a de trás, o jarrete para trás.
 */
export function horseLeg(hip: number, x: number, y: number, front: boolean, out: { upper: number; lower: number }): void {
  const { upper: a, lower: b } = HORSE;
  const dy = hip - y;
  const d = Math.min(a + b - 1e-4, Math.hypot(x, dy));
  const dir = Math.atan2(x, dy);
  const bend = Math.acos(Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d))));
  const s = front ? 1 : -1;
  out.upper = dir + s * bend;
  const kx = Math.sin(out.upper) * a;
  const ky = Math.cos(out.upper) * a;
  out.lower = Math.atan2(Math.sin(dir) * d - kx, Math.cos(dir) * d - ky);
}

/** Sobe-e-desce do corpo (duas vezes por passada) e o aceno da cabeça, na fase `p`. */
export const horseBob = (p: number): number => 0.0065 * Math.cos((p * 2 - 0.36) * Math.PI * 2);
