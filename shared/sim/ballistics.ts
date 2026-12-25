import { TICK_RATE } from './config.ts';
import type { UnitType } from './config.ts';

/**
 * Tempo de voo dos tiros (22/12): o dano só entra quando o projétil chega. As velocidades são as mesmas que o cliente
 * desenha (`render/Projectiles.ts`, `Effects.bullet`, `Effects.rocketShot`), para a vida cair junto com o impacto na
 * tela. O lança-foguetes tem a própria regra de salva (`salvoFlightTicks`).
 */
export const SHOT_SPEED = {
  /** Fuzil e metralhadora. */
  rifle: 55,
  sniper: 140,
  /** Foguete da infantaria antitanque. */
  rocket: 26,
  /** Flecha do canhão de tanque. */
  apfsds: 75,
  flak: 55,
  twin: 65,
  autocannon: 60,
  /** Torre, QG e quem atira da névoa. */
  tower: 70,
} as const;

/** Granada em arco (artilharia, obuseiro, fragata): saída mais o tempo de cruzar a distância. */
export const HOWITZER_FLIGHT = { base: 0.45, speed: 20 } as const;
export const howitzerFlight = (distance: number): number => HOWITZER_FLIGHT.base + distance / HOWITZER_FLIGHT.speed;

/** O torpedo leva sempre 1 s (o tempo da gravação). */
export const TORPEDO_SECONDS = 1;

/**
 * Cargas de profundidade do contratorpedeiro (23/12, só na Grande Guerra): a única arma de navio de superfície contra
 * submarino. Alcance curto (o navio precisa chegar quase em cima) e `flight` segundos entre o lançamento e a explosão.
 */
export const DEPTH_CHARGE = { damage: 130, range: 4, cooldown: 3.5, flight: 2 } as const;

/** Blindado: três rajadas por tiro, com este intervalo em segundos; cada uma leva um terço do dano. */
export const APC_BURST = { count: 3, gap: 0.3 } as const;

/** Metralhadora da Grande Guerra: rajada de oito tiros na cadência da gravação; o dano entra em quatro partes, espalhadas por ela. */
export const MG_BURST = { rounds: 8, gap: 0.115, hits: 4 } as const;

/**
 * BAR das Forças Especiais de 1939: fogo automático contínuo, ~500 tiros por minuto. Sete tiros enchem a cadência da tropa
 * (0,85 s), então uma rajada emenda na seguinte enquanto houver alvo. Só desenho e som: o dano é o de sempre, num impacto.
 */
export const BAR_FIRE = { rounds: 7, gap: 0.12 } as const;

/** Do disparo ao coice do soldado do meio da esquadra (`soldier(..., delay)`), em segundos. */
const SQUAD_DELAY = 0.1;

function flightSeconds(type: UnitType | null, distance: number, war: 0 | 1 | 2): number {
  switch (type) {
    case 'artillery':
    case 'towed_artillery':
    case 'frigate':
    case 'battleship':
      return howitzerFlight(distance);
    case 'submarine':
    case 'missile_submarine':
      return TORPEDO_SECONDS;
    case 'tank':
    case 'mbt':
      return distance / SHOT_SPEED.apfsds;
    case 'apc':
      return distance / SHOT_SPEED.autocannon;
    case 'mobile_aa':
      return distance / SHOT_SPEED.flak;
    case 'at_infantry':
      return SQUAD_DELAY + distance / (war === 1 ? SHOT_SPEED.rifle : SHOT_SPEED.rocket);
    case 'sniper':
      return SQUAD_DELAY + distance / SHOT_SPEED.sniper;
    case null:
      return distance / SHOT_SPEED.tower;
    default:
      return SQUAD_DELAY + distance / SHOT_SPEED.rifle;
  }
}

/**
 * Ticks até cada impacto de um disparo (`null` = construção). Arredonda para cima e soma um tick: o aviso do tiro pode
 * esperar o próximo snapshot, e a vida nunca pode cair antes de o projétil chegar. `war` é a guerra
 * do dono na Grande Guerra (0 fora do modo): em 1914 a infantaria antitanque usa fuzil, e a bala chega na velocidade dele; em 1939, foguete. `depth`: carga de profundidade.
 */
export function shotImpacts(type: UnitType | null, distance: number, war: 0 | 1 | 2 = 0, depth = false): number[] {
  const first = depth ? DEPTH_CHARGE.flight : flightSeconds(type, distance, war);
  const [n, gap] = type === 'apc' ? [APC_BURST.count, APC_BURST.gap] : type === 'machine_gun' ? [MG_BURST.hits, (MG_BURST.gap * MG_BURST.rounds) / MG_BURST.hits] : [1, 0];
  return Array.from({ length: n }, (_, i) => Math.ceil((first + i * gap) * TICK_RATE - 1e-6) + 1);
}
