/**
 * Fuzil de ferrolho (24/12, só visual): depois de cada tiro o soldado larga o punho, pega a bola do ferrolho, ergue,
 * puxa para trás, empurra, baixa e volta ao punho. A mão direita é parte do antebraço nessas armas (`epochArms`), então
 * basta levar o alvo do braço pelo caminho; a arma ajuda: tomba um pouco para o lado e cede no puxão.
 */
export interface BoltAction {
  /** Do punho até a mão fechada na bola do ferrolho (referencial da arma: frente = +x, direita = +z). */
  reach: readonly [number, number, number];
  /** Curso do ferrolho para trás. */
  throw: number;
  /** Quanto a alavanca sobe antes de abrir; 0 = ferrolho reto (só puxa e empurra). */
  lift: number;
  /** Duração do ciclo (s). */
  secs: number;
}

/** Tempo entre o tiro e a mão sair do punho (s): primeiro o coice assenta. */
export const BOLT_DELAY = 0.15;

const ramp = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Quanto o ferrolho está aberto (0 fechado, 1 no fim do curso) na fração `t` do ciclo. */
export const boltOpen = (t: number): number => ramp(0.32, 0.46, t) * (1 - ramp(0.54, 0.7, t));

/** Quanto a mão está no ferrolho (0 no punho, 1 na bola). */
export const boltGrip = (t: number): number => ramp(0, 0.2, t) * (1 - ramp(0.82, 1, t));

/** Desvio da mão direita em relação ao punho na fração `t` do ciclo (0 e 1 = no punho). */
export function boltHand(b: BoltAction, t: number, out: { x: number; y: number; z: number }): void {
  const g = boltGrip(t);
  const up = ramp(0.2, 0.32, t) * (1 - ramp(0.7, 0.82, t));
  // no caminho de ida e volta a mão passa por fora da arma, não por dentro da madeira
  const around = 4 * g * (1 - g);
  out.x = b.reach[0] * g - b.throw * boltOpen(t);
  out.y = b.reach[1] * g + b.lift * up;
  out.z = b.reach[2] * g + 0.016 * around - b.lift * 0.3 * up;
}
