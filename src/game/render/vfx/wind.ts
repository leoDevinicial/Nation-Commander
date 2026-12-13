/**
 * Vento dos efeitos (VFX, 13/12). Fogo, fumaça, brasas e poeira de explosão seguem a mesma direção dominante (a
 * mesma do incêndio de 1.8.8), com rajadas lentas por cima; a tempestade sopra mais forte. Só visual.
 */
export const wind = {
  /** Direção no plano do mapa (x, z), unitária. */
  x: 0.94,
  z: 0.34,
  /** Velocidade base (unidades do mundo por segundo). */
  speed: 1,
  /** Rajada atual (multiplica a velocidade; ~0,75 a 1,3). */
  gust: 1,
  /** Relógio interno das rajadas. */
  t: 0,
};

/** Avança as rajadas; `storm` (0..1) vem do clima e deixa o vento mais forte e irregular. */
export function stepWind(dt: number, storm = 0): void {
  wind.t += dt;
  const t = wind.t;
  wind.speed = 1 + storm * 1.4;
  wind.gust = 1 + 0.18 * Math.sin(t * 0.37) + 0.1 * Math.sin(t * 1.13 + 1.7) + storm * 0.15 * Math.sin(t * 2.9);
}

/** Velocidade horizontal do vento agora, por eixo. */
export function windVel(): { x: number; z: number } {
  const v = wind.speed * wind.gust;
  return { x: wind.x * v, z: wind.z * v };
}
