/**
 * Partitura da abertura (`docs/ABERTURA_RADAR.md`): um relógio só para a imagem, o título e o som. Tudo aqui é função pura do
 * tempo (segundos desde o começo); a cena desenha, as letras nascem e os toques soam nos mesmos instantes.
 */
export const TAU = Math.PI * 2;
/** Duração da abertura antes da passagem para o planeta do menu, e da passagem (s). */
export const PLAY = 7.2;
export const PLAY_REDUCED = 2.6;
export const OUT = 2.7;

/** Volta do feixe (s), quando ele começa a girar e quanto leva para embalar. */
const PERIOD = 3.4;
const OMEGA = TAU / PERIOD;
const SPIN_AT = 0.3;
const SPIN_UP = 0.3;

/** Ângulo total já varrido (rad), sem voltar a zero a cada volta. */
export function swept(t: number): number {
  const u = t - SPIN_AT;
  return u <= 0 ? 0 : OMEGA * (u - SPIN_UP * (1 - Math.exp(-u / SPIN_UP)));
}

/** O feixe no menu: a mesma volta, só que calma (rad/s). */
const OMEGA_MENU = TAU / 15;
/** Quando o mapa do mundo começa a tomar o lugar do relevo, ainda com a mesa aberta; quem pula antes disso começa na hora. */
export const WORLD_AT = 6.0;
/** Parte da passagem em que o feixe completa a volta que revela o mundo. */
const WORLD_DONE = 0.76 * OUT;

/** Ângulo do feixe em que o mundo começa a aparecer atrás dele; `out` = instante em que a abertura saiu. */
export const worldFrom = (out: number): number => swept(Math.min(WORLD_AT, out));

/**
 * O mesmo feixe, da abertura ao menu: na saída ele acelera um pouco, fecha uma volta inteira (é ela que troca o relevo pelo mundo)
 * e se acalma, sem salto de posição nem de velocidade.
 */
export function beamAngle(t: number, out: number): number {
  if (t <= out) return swept(t);
  const u = t - out;
  const a = swept(out);
  const b = worldFrom(out) + TAU;
  const va = Math.max(0, (swept(out + 0.01) - swept(out - 0.01)) / 0.02);
  const vb = 1.2;
  if (u < WORLD_DONE) {
    const k = u / WORLD_DONE;
    return a + va * WORLD_DONE * (k - 2 * k ** 2 + k ** 3) + (b - a) * (3 * k ** 2 - 2 * k ** 3) + vb * WORLD_DONE * (k ** 3 - k ** 2);
  }
  const v = u - WORLD_DONE;
  return b + OMEGA_MENU * v + (vb - OMEGA_MENU) * 1.3 * (1 - Math.exp(-v / 1.3));
}

/** O feixe cruza o fundo da mesa, da esquerda para a direita, atrás do título: é aí que as letras nascem. */
const TITLE_FROM = -0.95;
const TITLE_TO = 0.95;
const TITLE_AT = 1.35;
/** Azimute de partida (0 = fundo da mesa; cresce no sentido do relógio). */
export const START_AZ = TITLE_FROM - swept(TITLE_AT);

/** Instante em que o feixe passa pelo azimute `az` na volta `turn` (0 = a primeira). */
export function hitTime(az: number, turn = 0): number {
  const goal = ((((az - START_AZ) % TAU) + TAU) % TAU) + TAU * turn;
  let lo = 0;
  let hi = SPIN_AT + SPIN_UP + goal / OMEGA + 1;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (swept(m) < goal) lo = m;
    else hi = m;
  }
  return hi;
}

/** Instante em que nasce a letra na fração `f` (0 = esquerda, 1 = direita) da largura do título. */
export const letterTime = (f: number): number => hitTime(TITLE_FROM + (TITLE_TO - TITLE_FROM) * Math.min(1, Math.max(0, f)));

export interface Contact {
  /** posição no começo (mesa de raio 1; x para a direita, z para quem olha), rumo (rad, 0 = fundo) e velocidade por segundo */
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** altura do voo; 0 = navio */
  alt: number;
  tag: string;
}

/** Contatos do radar: três aeronaves em formação, uma sozinha e dois navios. */
export const CONTACTS: readonly Contact[] = [
  { x: -0.6, z: 0.3, heading: 1.15, speed: 0.032, alt: 0.2, tag: 'TK 4127 · FL 310' },
  { x: -0.7, z: 0.27, heading: 1.15, speed: 0.032, alt: 0.18, tag: '' },
  { x: -0.63, z: 0.41, heading: 1.15, speed: 0.032, alt: 0.18, tag: '' },
  { x: 0.7, z: 0.1, heading: -1.9, speed: 0.045, alt: 0.27, tag: 'TK 4131 · FL 390' },
  { x: 0.52, z: 0.46, heading: -1.0, speed: 0.013, alt: 0, tag: 'SK 0218 · 22 KT' },
  { x: 0.62, z: 0.52, heading: -1.0, speed: 0.013, alt: 0, tag: '' },
];

export function contactAt(c: Contact, t: number): { x: number; z: number; az: number } {
  const x = c.x + Math.sin(c.heading) * c.speed * t;
  const z = c.z - Math.cos(c.heading) * c.speed * t;
  return { x, z, az: Math.atan2(x, -z) };
}

/** Segundos desde que o feixe tocou o contato pela última vez (`Infinity` = ainda não tocou). */
export function sinceHit(c: Contact, t: number): number {
  const { az } = contactAt(c, t);
  const rel = (((az - START_AZ) % TAU) + TAU) % TAU;
  const d = swept(t) - rel;
  return d < 0 ? Infinity : (d % TAU) / OMEGA;
}

/** Os toques do som: cada contato com etiqueta responde ao feixe (`pan` −1..1, `near` 0..1 = perto de quem olha). */
export function pings(until: number): { at: number; pan: number; near: number; air: boolean; turn: number }[] {
  const out: { at: number; pan: number; near: number; air: boolean; turn: number }[] = [];
  for (const c of CONTACTS) {
    if (!c.tag) continue;
    for (let turn = 0; ; turn++) {
      // o contato anda: duas passadas acertam o azimute do instante do toque
      let at = hitTime(contactAt(c, 0).az, turn);
      for (let i = 0; i < 3; i++) at = hitTime(contactAt(c, at).az, turn);
      if (at > until) break;
      const p = contactAt(c, at);
      out.push({ at, pan: Math.max(-1, Math.min(1, p.x * 1.1)), near: (p.z + 1) / 2, air: c.alt > 0, turn });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
