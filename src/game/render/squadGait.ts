import { LEG } from './models/soldiers.ts';

/**
 * Locomoção dos soldados articulados (14/12): funções puras usadas por `UnitVisual.poseSquad`.
 *
 * A passada sai da velocidade real da tropa, não de um ciclo fixo. Para cada velocidade há uma cadência (ciclos de
 * dois passos por segundo) e um comprimento de passada (`stride = v / cadência`). O pé de apoio fica plantado: a
 * distância que ele percorre em relação ao quadril durante o apoio (`contact`) é a que o corpo anda nesse tempo, então
 * o pé não escorrega. A perna é resolvida por cinemática inversa de duas peças (coxa e canela até o tornozelo, joelho
 * sempre para a frente), e o pé é peça própria: toca o chão com o calcanhar, fica plano e sai rolando na ponta.
 *
 * Velocidades do jogo: a infantaria anda a 3–3,9 u/s (≈ 5–6 m/s na escala do soldado), ou seja, corre; 1,5–2 u/s na
 * lama e na mata é trote, e só a partida e a parada passam pelo passo. Por isso a corrida tem fase de voo curta, com o
 * quadril quase nivelado (o pedido de 07/12 contra o "pulando" continua valendo).
 */

export interface Gait {
  /** Ciclos por segundo (cada ciclo = um passo de cada perna). */
  cadence: number;
  /** Fração do ciclo em que cada pé fica no chão. */
  duty: number;
  /** Quanto o tornozelo anda em relação ao quadril durante o apoio (= o que o corpo anda nesse tempo). */
  contact: number;
  /** 0 = passo, 1 = corrida. */
  run: number;
  /** Altura máxima do pé no balanço. */
  lift: number;
  /** Quanto o quadril desce (joelhos dobrados). */
  crouch: number;
  /** Inclinação do tronco para a frente (rad). */
  lean: number;
  /** Rolagem do pé: calcanhar no toque (rad, ponta para cima) e ponta na saída (rad, calcanhar para cima). */
  heelStrike: number;
  toeOff: number;
  /** Sobe-e-desce do quadril: positivo = mais alto no meio do apoio (passo); negativo = mais baixo (corrida). */
  bob: number;
  /** Corrida rápida (explorador, 15/12): o joelho sobe e leva o pé além do ponto de toque no balanço (u). */
  drive: number;
  /** Corrida rápida: o apoio vai mais para trás do quadril (pousa embaixo do corpo e empurra lá atrás; u). */
  back: number;
}

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Parâmetros da passada para a velocidade `v` (u/s, sem sinal). `stealth` (0–1, espião; 14/12): andar furtivo, de
 * joelhos dobrados e tronco baixo, passos mais curtos e rápidos, o pé pousando macio (quase sem calcanhar), sem
 * quicar: o corpo desliza. O pé de apoio continua plantado (o contato sai da mesma conta).
 */
export function gaitFor(v: number, out: Gait = {} as Gait, stealth = 0): Gait {
  const run = smoothstep(0.9, 2.4, v);
  const sprint = smoothstep(3.6, 5, v) * (1 - stealth);
  out.run = run;
  // corrida rápida (explorador, 5,2 u/s; 15/12): a passada não cresce além do que a perna alcança, então a cadência
  // sobe e o apoio fica um pouco mais longo; antes o corpo voava 2/3 do ciclo com as pernas quase paradas
  out.cadence = v < 1e-3 ? 0 : (0.9 + 0.1 * v + 0.55 * run + 0.6 * sprint) * (1 + 0.2 * stealth);
  const stride = out.cadence > 0 ? v / out.cadence : 0;
  const duty0 = 0.62 - 0.3 * run;
  out.contact = Math.min(stride * duty0, 0.46 - 0.12 * run + 0.1 * sprint);
  out.duty = stride > 1e-6 ? Math.max(0.12, Math.min(duty0, out.contact / stride)) : duty0;
  out.lift = (0.04 + 0.1 * run + 0.04 * sprint) * (1 - 0.4 * stealth);
  out.crouch = 0.03 - 0.008 * run + 0.012 * sprint + 0.026 * stealth;
  out.drive = 0.1 * sprint;
  out.back = 0.05 * sprint;
  out.lean = 0.05 + 0.1 * run + 0.14 * sprint + 0.13 * stealth;
  out.heelStrike = (0.24 - 0.12 * run) * (1 - 0.65 * stealth);
  out.toeOff = (0.5 + 0.15 * run) * (1 - 0.3 * stealth);
  out.bob = (0.006 - 0.014 * run) * (1 - 0.8 * stealth);
  return out;
}

export interface FootPose {
  /** Tornozelo em relação ao quadril, na direção da frente (x) e altura sobre o chão (y). */
  x: number;
  y: number;
  /** Ângulo do pé (rad, + = ponta para cima). */
  pitch: number;
  /** Pé no chão. */
  planted: boolean;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Onde fica o pé de uma perna na fase `p` (0–1; 0 = toque do calcanhar). `dir` = 1 andando para a frente, -1 de ré.
 * O apoio leva o tornozelo de +contact/2 a -contact/2 em ritmo constante (o pé parado no chão); o balanço o traz de
 * volta pelo alto, com o calcanhar subindo cedo na corrida.
 */
export function footAt(g: Gait, p: number, dir: number, out: FootPose): FootPose {
  const D = g.contact;
  let x: number;
  let lift = 0;
  let pitch: number;
  if (p < g.duty) {
    const s = p / g.duty;
    x = D / 2 - s * D - g.back;
    pitch = s < 0.18 ? g.heelStrike * (1 - s / 0.18) ** 2 : s > 0.62 ? -g.toeOff * ((s - 0.62) / 0.38) ** 1.6 : 0;
    out.planted = true;
  } else {
    const u = (p - g.duty) / (1 - g.duty);
    const e = u * u * (3 - 2 * u);
    // corrida rápida: o joelho puxa o pé à frente do ponto de toque e ele volta um pouco ao pousar (puxada)
    x = -D / 2 + D * e + g.drive * Math.sin(Math.PI * e) * e - g.back;
    // na corrida o calcanhar sobe logo depois da saída; no passo, o pé mal sai do chão; na corrida rápida o ponto
    // mais alto vem mais tarde, com o joelho à frente (em vez do calcanhar chutando para trás)
    const up = Math.pow(u, 1 - 0.4 * g.run + 3 * g.drive);
    lift = g.lift * Math.sin(Math.PI * up);
    pitch = lerp(-g.toeOff, g.heelStrike, e);
    out.planted = false;
  }
  // rolagem: o pé gira no calcanhar (ponta para cima) ou na ponta (calcanhar para cima); o tornozelo acompanha
  const pivot = pitch >= 0 ? LEG.heel : LEG.toe;
  const c = Math.cos(pitch);
  const sn = Math.sin(pitch);
  const ax = -pivot * c - LEG.sole * sn;
  const ay = -pivot * sn + LEG.sole * c;
  out.x = (x + pivot + ax) * dir;
  out.y = lift + ay;
  out.pitch = pitch * dir;
  return out;
}

export interface LegAngles {
  /** Giro da coxa e da canela em torno do eixo lateral (0 = na vertical, + = para a frente). */
  thigh: number;
  shin: number;
}

/**
 * Cinemática inversa de duas peças no plano da passada: quadril na altura `hy`, tornozelo em (`ax`, `ay`) em relação
 * à frente do quadril e ao chão. O joelho dobra sempre para a frente; fora de alcance, a perna fica esticada na direção
 * do pé.
 */
export function solveLeg(hy: number, ax: number, ay: number, out: LegAngles): LegAngles {
  const L1 = LEG.thigh;
  const L2 = LEG.ankle;
  const dx = ax;
  const dy = hy - ay;
  const d = Math.min(L1 + L2 - 1e-4, Math.max(Math.abs(L1 - L2) + 1e-4, Math.hypot(dx, dy)));
  const toFoot = Math.atan2(dx, dy);
  const atHip = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  out.thigh = toFoot + atHip;
  const kx = Math.sin(out.thigh) * L1;
  const ky = -Math.cos(out.thigh) * L1;
  out.shin = Math.atan2(dx - kx, ky + dy);
  return out;
}

/** Altura máxima do quadril que ainda deixa o tornozelo em (`ax`, `ay`) ao alcance da perna (quase esticada). */
export function hipReach(ax: number, ay: number): number {
  const L = LEG.thigh + LEG.ankle - 0.003;
  return Math.abs(ax) >= L ? ay : ay + Math.sqrt(L * L - ax * ax);
}

/**
 * Mola amortecida (segunda ordem) para um valor: puxada para `target` com frequência `freq` (rad/s) e amortecimento
 * `damp` (1 = crítico), mais uma aceleração externa `push`. Integra em subpassos de até 1/60 s (estável com quadros
 * longos, unidade longe animada a cada 2 quadros).
 */
export function spring(s: { x: number; v: number }, target: number, freq: number, damp: number, dt: number, push = 0): void {
  let left = dt;
  while (left > 1e-6) {
    const h = Math.min(left, 1 / 60);
    const a = freq * freq * (target - s.x) - 2 * damp * freq * s.v + push;
    s.v += a * h;
    s.x += s.v * h;
    left -= h;
  }
}
