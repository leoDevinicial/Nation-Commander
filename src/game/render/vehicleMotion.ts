import type { UnitType } from '../../../shared/sim/config.ts';

/**
 * Movimento dos veículos motorizados (14/12, `docs/VEICULOS_ANIMACAO.md`). Só visual: a posição e o rumo da
 * simulação são a verdade; daqui sai como o veículo *se mostra* andando por cima deles.
 *
 * - Rumo desenhado com inércia (mola com giro máximo por classe): o casco não vira de uma vez no quadro.
 * - Chassi em três molas (arfagem, rolagem e altura) que perseguem o chão (plano das rodas) mais a resposta à
 *   aceleração (afunda a traseira), à frenagem (mergulha a frente) e à curva (inclina para fora).
 * - Suspensão por roda: cada roda segue o chão sob ela dentro do curso da mola; o casco fica no plano médio.
 * - Esteiras por lado: no giro no lugar os dois lados andam em sentidos opostos; rodas sobre rodas esterçam.
 * - Vibração do motor parado e o ritmo dos elos/rodas em movimento, pequenos e presos ao movimento (nada de sorteio).
 *
 * Sem three.js aqui: a classe só faz contas (testável em `src/test/veiculos.test.ts`); `UnitVisual` aplica a pose.
 */

export type VehicleClass = 'mbt' | 'tank' | 'light_tank' | 'spg' | 'spg_wheeled' | 'mlrs' | 'mlrs_heavy' | 'apc' | 'armored_car' | 'combat_car' | 'aa_truck' | 'field_truck' | 'aa_tracked' | 'aa_wheeled';

/** Mola de segunda ordem: frequência natural (rad/s) e amortecimento (1 = crítico, sem passar do ponto). */
interface Spring {
  omega: number;
  zeta: number;
}

export interface VehicleProfile {
  drive: 'tracks' | 'wheels';
  /** Giro máximo do casco (rad/s) e a mola do rumo. */
  yawRate: number;
  yaw: Spring;
  pitch: Spring;
  roll: Spring;
  heave: Spring;
  /** Arfagem por aceleração (rad por unidade/s²): + ao acelerar (traseira afunda), `brake` ao frear (frente mergulha). */
  accelPitch: number;
  brakePitch: number;
  /** Rolagem na curva (rad por rad/s × unidade/s), para fora da curva. */
  turnRoll: number;
  maxPitch: number;
  maxRoll: number;
  /** Curso da suspensão de cada roda (unidades) e a rapidez com que ela segue o chão (1/s). */
  travel: number;
  wheelRate: number;
  /** Quanto o relevo miúdo do chão chega ao casco (0..1; esteira longa filtra mais). */
  bumpGain: number;
  /** Motor ligado parado: arfagem (rad) e frequência (Hz). Em movimento: o ritmo da esteira/rodas (rad). */
  idle: { amp: number; hz: number };
  run: number;
  /** Esterço máximo das rodas da frente (rad) e quantos eixos esterçam (rodas; 0 nas esteiras). */
  steer: number;
  steerAxles: number;
  /** Poeira por unidade andada (puffs) no chão seco. */
  dust: number;
}

const S = (omega: number, zeta: number): Spring => ({ omega, zeta });

/**
 * Um perfil por classe: massa e suspensão diferentes. Os pesados respondem devagar e quase sem passar do ponto; os
 * leves sobre rodas respondem rápido, balançam mais e assentam com um pequeno repique.
 */
export const VEHICLE_PROFILES: Record<VehicleClass, VehicleProfile> = {
  // Carro de combate principal: o mais pesado; esteira longa, barras de torção duras, quase nada de rolagem
  mbt: { drive: 'tracks', yawRate: 1.1, yaw: S(5, 1), pitch: S(7, 0.62), roll: S(8, 0.7), heave: S(9, 0.7), accelPitch: 0.0045, brakePitch: 0.0065, turnRoll: 0.0035, maxPitch: 0.045, maxRoll: 0.03, travel: 0.018, wheelRate: 16, bumpGain: 0.55, idle: { amp: 0.0011, hz: 9 }, run: 0.0024, steer: 0, steerAxles: 0, dust: 1.1 },
  // Renault FT-17 (Grande Guerra): curto, alto e quase sem suspensão — gira no lugar com facilidade, cabeceia muito e treme com o motor
  light_tank: { drive: 'tracks', yawRate: 1.5, yaw: S(6, 1), pitch: S(8, 0.45), roll: S(9, 0.5), heave: S(12, 0.6), accelPitch: 0.008, brakePitch: 0.0105, turnRoll: 0.004, maxPitch: 0.07, maxRoll: 0.035, travel: 0.012, wheelRate: 20, bumpGain: 0.9, idle: { amp: 0.0022, hz: 7 }, run: 0.004, steer: 0, steerAxles: 0, dust: 0.7 },
  // Tanque de geração anterior: pesado, um pouco mais vivo que o MBT
  tank: { drive: 'tracks', yawRate: 1.3, yaw: S(5.5, 1), pitch: S(7.5, 0.55), roll: S(8.5, 0.62), heave: S(10, 0.65), accelPitch: 0.0055, brakePitch: 0.0075, turnRoll: 0.0045, maxPitch: 0.05, maxRoll: 0.035, travel: 0.02, wheelRate: 17, bumpGain: 0.6, idle: { amp: 0.0014, hz: 10 }, run: 0.0028, steer: 0, steerAxles: 0, dust: 1 },
  // Obuseiro autopropulsado de lagartas: torre alta e pesada atrás — rolagem que demora e assenta devagar
  spg: { drive: 'tracks', yawRate: 0.9, yaw: S(4.2, 1), pitch: S(6, 0.6), roll: S(5.5, 0.55), heave: S(8, 0.7), accelPitch: 0.0065, brakePitch: 0.008, turnRoll: 0.005, maxPitch: 0.05, maxRoll: 0.045, travel: 0.02, wheelRate: 14, bumpGain: 0.65, idle: { amp: 0.0012, hz: 8.5 }, run: 0.0026, steer: 0, steerAxles: 0, dust: 1 },
  // Obuseiro sobre caminhão 6×6 (Futuro Próximo): molas longas de caminhão, mergulho forte na frenagem
  spg_wheeled: { drive: 'wheels', yawRate: 0.85, yaw: S(4, 1), pitch: S(5.5, 0.45), roll: S(5, 0.5), heave: S(7, 0.55), accelPitch: 0.008, brakePitch: 0.011, turnRoll: 0.008, maxPitch: 0.055, maxRoll: 0.05, travel: 0.04, wheelRate: 12, bumpGain: 0.85, idle: { amp: 0.0016, hz: 12 }, run: 0.0014, steer: 0.42, steerAxles: 1, dust: 0.8 },
  // Lança-foguetes 6×6: caminhão carregado com o casulo alto atrás — o que mais rola na curva
  mlrs: { drive: 'wheels', yawRate: 0.95, yaw: S(4.4, 1), pitch: S(5.5, 0.45), roll: S(4.8, 0.48), heave: S(7, 0.55), accelPitch: 0.0085, brakePitch: 0.012, turnRoll: 0.01, maxPitch: 0.055, maxRoll: 0.055, travel: 0.042, wheelRate: 12, bumpGain: 0.9, idle: { amp: 0.0018, hz: 13 }, run: 0.0015, steer: 0.45, steerAxles: 1, dust: 0.8 },
  // Lança-foguetes 8×8 blindado (Futuro Próximo): mais pesado e baixo, dois eixos de direção
  mlrs_heavy: { drive: 'wheels', yawRate: 0.85, yaw: S(4, 1), pitch: S(6, 0.5), roll: S(5.5, 0.55), heave: S(7.5, 0.6), accelPitch: 0.007, brakePitch: 0.01, turnRoll: 0.0075, maxPitch: 0.05, maxRoll: 0.045, travel: 0.036, wheelRate: 13, bumpGain: 0.8, idle: { amp: 0.0015, hz: 12 }, run: 0.0013, steer: 0.4, steerAxles: 2, dust: 0.8 },
  // Blindado de transporte sobre rodas: o mais leve e rápido — responde já e repica um pouco ao parar
  apc: { drive: 'wheels', yawRate: 1.9, yaw: S(7.5, 1), pitch: S(8.5, 0.38), roll: S(7.5, 0.42), heave: S(10, 0.45), accelPitch: 0.0075, brakePitch: 0.01, turnRoll: 0.0095, maxPitch: 0.06, maxRoll: 0.06, travel: 0.045, wheelRate: 18, bumpGain: 1, idle: { amp: 0.0022, hz: 14 }, run: 0.0016, steer: 0.45, steerAxles: 2, dust: 0.9 },
  // Delaunay-Belleville (Grande Guerra): chassi de automóvel com a blindagem alta — feixe de molas mole, rola na curva e só a frente esterça
  armored_car: { drive: 'wheels', yawRate: 1.7, yaw: S(6.5, 1), pitch: S(6.5, 0.36), roll: S(5.5, 0.38), heave: S(8, 0.42), accelPitch: 0.009, brakePitch: 0.0125, turnRoll: 0.0115, maxPitch: 0.065, maxRoll: 0.07, travel: 0.04, wheelRate: 16, bumpGain: 1.05, idle: { amp: 0.0024, hz: 9 }, run: 0.002, steer: 0.5, steerAxles: 1, dust: 0.9 },
  // Humber (Segunda Grande Guerra): chassi 4×4 de caminhão, pesado e curto — firme na curva, mergulha ao frear; só a frente esterça
  combat_car: { drive: 'wheels', yawRate: 1.7, yaw: S(6.5, 1), pitch: S(7.2, 0.42), roll: S(6.4, 0.46), heave: S(9, 0.48), accelPitch: 0.008, brakePitch: 0.0115, turnRoll: 0.0095, maxPitch: 0.06, maxRoll: 0.055, travel: 0.045, wheelRate: 17, bumpGain: 1, idle: { amp: 0.0019, hz: 11 }, run: 0.0017, steer: 0.48, steerAxles: 1, dust: 1 },
  // Caminhão de três toneladas (Segunda Grande Guerra): molas longas, mais solto que o de 1914 e menos alto
  field_truck: { drive: 'wheels', yawRate: 1.2, yaw: S(5.2, 1), pitch: S(6, 0.44), roll: S(5.4, 0.46), heave: S(7.8, 0.52), accelPitch: 0.0075, brakePitch: 0.0105, turnRoll: 0.009, maxPitch: 0.055, maxRoll: 0.055, travel: 0.04, wheelRate: 14, bumpGain: 0.95, idle: { amp: 0.0017, hz: 10 }, run: 0.0015, steer: 0.46, steerAxles: 1, dust: 0.9 },
  // Krupp-Daimler (Grande Guerra): caminhão comprido com o canhão alto no meio — vira devagar, rola e demora a assentar
  aa_truck: { drive: 'wheels', yawRate: 1.15, yaw: S(5, 1), pitch: S(5.8, 0.42), roll: S(5, 0.44), heave: S(7.5, 0.5), accelPitch: 0.0075, brakePitch: 0.0105, turnRoll: 0.01, maxPitch: 0.055, maxRoll: 0.06, travel: 0.036, wheelRate: 13, bumpGain: 0.95, idle: { amp: 0.0022, hz: 8 }, run: 0.0018, steer: 0.45, steerAxles: 1, dust: 0.9 },
  // Antiaérea de lagartas: chassi médio e ágil, torre leve
  aa_tracked: { drive: 'tracks', yawRate: 1.5, yaw: S(6, 1), pitch: S(8, 0.55), roll: S(8.5, 0.6), heave: S(10, 0.62), accelPitch: 0.006, brakePitch: 0.008, turnRoll: 0.005, maxPitch: 0.05, maxRoll: 0.04, travel: 0.022, wheelRate: 17, bumpGain: 0.7, idle: { amp: 0.0016, hz: 11 }, run: 0.0028, steer: 0, steerAxles: 0, dust: 0.9 },
  // Antiaérea 8×8 (Futuro Próximo): plataforma sobre rodas com radar alto — rolagem contida
  aa_wheeled: { drive: 'wheels', yawRate: 1.2, yaw: S(5.5, 1), pitch: S(7, 0.5), roll: S(6.5, 0.55), heave: S(9, 0.55), accelPitch: 0.0065, brakePitch: 0.009, turnRoll: 0.0075, maxPitch: 0.05, maxRoll: 0.045, travel: 0.038, wheelRate: 15, bumpGain: 0.85, idle: { amp: 0.0018, hz: 13 }, run: 0.0013, steer: 0.42, steerAxles: 2, dust: 0.8 },
};

/** Classe de movimento do veículo na era dada (a era 4 troca alguns de lagartas por rodas); null se não é veículo. */
export function vehicleClass(type: UnitType, era = 1, modelKey?: string): VehicleClass | null {
  // veículos da Grande Guerra: modelo próprio, movimento próprio
  if (modelKey === 'tank~w1') return 'light_tank';
  if (modelKey === 'rocket_artillery~w2') return 'tank';
  if (modelKey === 'apc~w1') return 'armored_car';
  if (modelKey === 'apc~w2') return 'combat_car';
  if (modelKey === 'towed_artillery~w2') return 'field_truck';
  if (modelKey === 'mobile_aa~w1' || modelKey === 'towed_artillery~w1') return 'aa_truck';
  switch (type) {
    case 'mbt':
      return 'mbt';
    case 'tank':
      return 'tank';
    case 'artillery':
      return era >= 4 ? 'spg_wheeled' : 'spg';
    case 'rocket_artillery':
      return era >= 4 ? 'mlrs_heavy' : 'mlrs';
    case 'towed_artillery':
      return 'mlrs';
    case 'apc':
      return 'apc';
    case 'mobile_aa':
      return era >= 4 ? 'aa_wheeled' : 'aa_tracked';
    default:
      return null;
  }
}

/** Tipo de chão sob o veículo (poeira, lama e o relevo miúdo). */
export type Surface = 'road' | 'dry' | 'grass' | 'mud';

/** Onde o veículo consulta o chão: altura (a mesma do terreno desenhado) e tipo de superfície. */
export interface VehicleGround {
  height(x: number, z: number): number;
  surface(x: number, z: number): Surface;
}

/** Chão plano e seco (testes, miniaturas e partida sem terreno ligado). */
export const FLAT_GROUND: VehicleGround = { height: () => 0, surface: () => 'dry' };

/** Relevo miúdo por superfície (amplitude, unidades) e quanto o veículo afunda nela. */
const SURFACE: Record<Surface, { bump: number; sink: number }> = {
  road: { bump: 0.004, sink: 0 },
  dry: { bump: 0.02, sink: 0 },
  grass: { bump: 0.026, sink: 0.004 },
  mud: { bump: 0.03, sink: 0.028 },
};

/**
 * Relevo miúdo do chão em (x, z): ondulações fixas no mundo (o mesmo veículo passando no mesmo lugar sacode igual,
 * e dois veículos em fila sobem a mesma lombada). Amplitude 1; escalada pela superfície.
 */
export function bumpAt(x: number, z: number): number {
  return Math.sin(x * 1.7 + Math.sin(z * 0.9) * 1.3) * 0.5 + Math.sin(z * 2.3 + x * 0.6) * 0.3 + Math.sin((x + z) * 4.1) * 0.2;
}

/** Roda que encosta no chão (ou na esteira), no referencial do veículo: x para a frente, z para o lado. */
export interface Contact {
  x: number;
  z: number;
  /** Fração do esterço (1 no eixo da frente, 0 nos que não esterçam). */
  steer: number;
}

/** Contatos do veículo a partir das rodas do modelo (`road` e `tire`), com o esterço dos eixos da frente. */
export function contactsFor(wheels: readonly { x: number; z: number }[], steerAxles: number): Contact[] {
  const axles = [...new Set(wheels.map((w) => Math.round(w.x * 1000) / 1000))].sort((a, b) => b - a);
  const steering = new Set(axles.slice(0, steerAxles));
  // os eixos que não esterçam definem o ponto em torno do qual o veículo gira (meio deles)
  const fixed = axles.filter((a) => !steering.has(a));
  const pivot = fixed.length ? fixed.reduce((s, a) => s + a, 0) / fixed.length : 0;
  const front = axles[0] ?? 0;
  return wheels.map((w) => {
    const ax = Math.round(w.x * 1000) / 1000;
    const k = steering.has(ax) && front > pivot ? (ax - pivot) / (front - pivot) : 0;
    return { x: w.x, z: w.z, steer: k };
  });
}

export interface VehiclePose {
  /**
   * Posição desenhada (plano x/z do mundo). 14/12: o veículo dirige atrás da posição da simulação (vira, depois anda
   * para a frente) em vez de ser arrastado de lado por ela; fica sempre a menos de `maxLag` dela. Ver `drive`.
   */
  x: number;
  z: number;
  /** Altura do chassi (mundo), arfagem (+ = frente sobe) e rolagem (+ = lado +z desce), em rad. */
  y: number;
  pitch: number;
  roll: number;
  /** Rumo desenhado (mesma convenção do `facing` da simulação). */
  yaw: number;
  /** Velocidade para a frente (unidades/s, negativa na ré) e giro do casco (rad/s), filtrados. */
  speed: number;
  yawRate: number;
  /** Esterço das rodas da frente (rad, mesma convenção do rumo). */
  steer: number;
  /** Distância andada por lado: esteira/rodas do lado +z e do lado −z. */
  travelPos: number;
  travelNeg: number;
  /** Deslocamento vertical de cada roda (ordem de `contacts`), no referencial do casco. */
  wheelY: Float32Array;
  /** 0 parado, 1 andando (suaviza a entrada e a saída do ritmo de marcha). */
  going: number;
  /** Rodas, esteiras ou esterço mudaram neste passo (senão as matrizes das rodas ficam como estão). */
  changed: boolean;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Aceleração da mola de segunda ordem (integrada por Euler semi-implícito; estável no passo usado, ver `MAX_STEP`). */
function springAccel(x: number, v: number, target: number, s: Spring): number {
  return s.omega * s.omega * (target - x) - 2 * s.zeta * s.omega * v;
}

/** Quinas onde o chão é amostrado (frente/trás × lado +z/−z), em frações do meio-comprimento e da meia-largura. */
const CORNERS: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** Passo máximo de integração: quadros longos (FPS baixo, unidade animada a cada 2 quadros) viram subpassos. */
const MAX_STEP = 1 / 45;

/** Motorista (`VehicleMotion.drive`): folga máxima até a posição da simulação (mais um tanto por unidade/s). */
const MAX_LAG = 0.9;
const LAG_PER_SPEED = 0.45;
/** Folga extra enquanto o veículo ainda está virando para o destino (some quando ele aponta). */
const TURN_LAG = 2.5;
/** Ganho de seguir (folga de cruzeiro = velocidade / ganho), aceleração e frenagem (unidades/s²). */
const FOLLOW_GAIN = 4;
const ACCEL = 3;
const BRAKE = 4.5;
/** Giro do motorista em relação ao `yawRate` do perfil, e raio mínimo de curva dos veículos de rodas. */
export const PIVOT_GAIN = 2.5;
const TURN_RADIUS = 1.1;
const WHEEL_CREEP_TURN = 0.6;
/** Chegou (com folga para não ficar indo e voltando) e ré curta para alvo logo atrás. */
const ARRIVE_IN = 0.12;
const REVERSE_ANGLE = 2.3;
/** Simulação quase parada (unidades/s): desvios até `NUDGE_OUT` são ajeitados no lugar (chega de novo abaixo de `NUDGE_IN`). */
const NUDGE_SPEED = 0.6;
const NUDGE_OUT = 0.9;
const NUDGE_IN = 0.6;
const REVERSE_DIST = 0.9;
/** Distância em que um ponto da manobra de saída conta como alcançado. */
const SCRIPT_REACH = 0.5;

export class VehicleMotion {
  readonly profile: VehicleProfile;
  readonly pose: VehiclePose;
  private readonly contacts: Contact[];
  /** Meia-distância entre os eixos extremos e entre os lados (onde o chão é amostrado). */
  private readonly halfLen: number;
  private readonly halfWid: number;
  /** Bitola usada para a diferença de velocidade entre os lados no giro. */
  private readonly gauge: number;
  private readonly wheelbase: number;
  private started = false;
  private lastX = 0;
  private lastZ = 0;
  private yawV = 0;
  private pitchV = 0;
  private rollV = 0;
  private heaveV = 0;
  private lastSpeed = 0;
  private accel = 0;
  /** Motorista: velocidade desenhada (para a frente; negativa na ré), ritmo da simulação e "chegou". */
  private v = 0;
  private tSpeed = 0;
  private arrived = true;
  private turnErr = 0;
  private lagAllow = 0;
  private cruise = 0;
  /**
   * Saída da fábrica (14/12): pontos a seguir antes de ir atrás da simulação (o primeiro, em linha reta pelo portão)
   * e a velocidade da manobra. Enquanto houver pontos, não há teto de folga.
   */
  private script: { x: number; z: number }[] = [];
  private scriptSpeed = 0;
  /** Espera antes de arrancar (o portão da fábrica ainda subindo), em s. */
  private scriptWait = 0;
  private clock = Math.random() * 10;
  /** Poeira pendente (puffs) a emitir pela `UnitVisual`. */
  dustDue = 0;
  surface: Surface = 'dry';

  constructor(profile: VehicleProfile, contacts: Contact[], gauge: number) {
    this.profile = profile;
    this.contacts = contacts;
    let maxX = 0.5;
    let maxZ = 0.3;
    for (const c of contacts) {
      maxX = Math.max(maxX, Math.abs(c.x));
      maxZ = Math.max(maxZ, Math.abs(c.z));
    }
    this.halfLen = maxX;
    this.halfWid = maxZ;
    this.gauge = gauge || maxZ;
    // entre-eixos: do eixo da frente ao meio dos eixos que não esterçam (o ponto em torno do qual o veículo gira)
    const front = contacts.find((c) => c.steer > 0.99);
    const fixed = contacts.filter((c) => c.steer === 0);
    const pivot = fixed.length ? fixed.reduce((a, c) => a + c.x, 0) / fixed.length : 0;
    this.wheelbase = front ? Math.max(0.4, front.x - pivot) : maxX;
    this.pose = { x: 0, z: 0, y: 0, pitch: 0, roll: 0, yaw: 0, speed: 0, yawRate: 0, steer: 0, travelPos: 0, travelNeg: 0, wheelY: new Float32Array(contacts.length), going: 0, changed: true };
  }

  /** Rodas que encostam no chão, na ordem de `pose.wheelY`. */
  /** Aceleração para a frente (u/s²), suavizada: o esforço do motor. */
  get effort(): number {
    return this.accel;
  }

  get contactList(): readonly Contact[] {
    return this.contacts;
  }

  /** Coloca o veículo de uma vez (entrada em cena): sem molas carregadas, já assentado no chão. */
  place(x: number, z: number, heading: number, ground: VehicleGround): void {
    this.started = true;
    this.lastX = x;
    this.lastZ = z;
    this.pose.x = x;
    this.pose.z = z;
    this.pose.yaw = heading;
    this.yawV = this.pitchV = this.rollV = this.heaveV = 0;
    this.lastSpeed = this.accel = 0;
    this.v = this.tSpeed = this.lagAllow = this.cruise = 0;
    this.arrived = true;
    const t = this.groundTarget(x, z, heading, ground);
    this.sampled = true;
    this.settled = false;
    this.pose.changed = true;
    this.pose.y = t.y;
    this.pose.pitch = t.pitch;
    this.pose.roll = t.roll;
  }

  /**
   * Avança `dt` segundos com a posição e o rumo da simulação já interpolados. `moving` é a ordem de andar (a
   * vibração de marcha só existe com ela). Retorna a pose (o mesmo objeto, reaproveitado).
   */
  step(dt: number, x: number, z: number, heading: number, moving: boolean, ground: VehicleGround): VehiclePose {
    if (!this.started) this.place(x, z, heading, ground);
    if (dt <= 0) return this.pose;
    const P = this.profile;
    const pose = this.pose;
    const fresh = Number.isNaN(this.lastX);
    const tdx = fresh ? 0 : x - this.lastX;
    const tdz = fresh ? 0 : z - this.lastZ;
    this.lastX = x;
    this.lastZ = z;
    // salto (reposicionamento, volta de queda): assenta de novo em vez de "voar" até lá
    if (tdx * tdx + tdz * tdz > 9 || (!this.script.length && (x - pose.x) ** 2 + (z - pose.z) ** 2 > 25)) {
      this.script.length = 0;
      this.place(x, z, heading, ground);
      return pose;
    }
    // ritmo da simulação (filtrado): teto da velocidade desenhada e folga permitida
    this.tSpeed += (Math.hypot(tdx, tdz) / dt - this.tSpeed) * (1 - Math.exp(-dt * 6));
    // velocidade de cruzeiro da tropa (lembrada por uns segundos: a simulação parou, o desenho ainda alcança no ritmo dela)
    this.cruise = Math.max(this.tSpeed, this.cruise * Math.exp(-dt / 4));
    const yaw0 = pose.yaw;
    const x0 = pose.x;
    const z0 = pose.z;
    const n = Math.max(1, Math.ceil(dt / MAX_STEP));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const w = this.script[0];
      if (w && this.scriptWait > 0) {
        this.scriptWait -= h;
      } else if (w) {
        this.drive(h, w.x, w.z, heading, this.scriptSpeed);
        if ((w.x - pose.x) ** 2 + (w.z - pose.z) ** 2 < SCRIPT_REACH * SCRIPT_REACH) {
          this.script.shift();
          // fim da manobra: a folga que sobrou só encolhe daqui em diante
          if (!this.script.length) this.lagAllow = Math.hypot(x - pose.x, z - pose.z);
        }
      } else this.drive(h, x, z, heading);
    }
    // nunca longe demais da posição real (clique, tiro e seleção continuam valendo nela): o resto vem de lado
    const ex = x - pose.x;
    const ez = z - pose.z;
    const lag = Math.hypot(ex, ez);
    // manobrando (ainda longe do rumo do destino) a folga cresce: vira primeiro, sem escorregar de lado
    const turning = clamp((this.turnErr - 0.3) / 1.2, 0, 1);
    const base = MAX_LAG + this.tSpeed * LAG_PER_SPEED + TURN_LAG * turning;
    // a folga ganha na manobra só encolhe quando o veículo de fato alcança (nunca é tirada de lado)
    this.lagAllow = base >= this.lagAllow ? base : Math.max(base, Math.min(this.lagAllow, lag));
    const maxLag = this.lagAllow;
    if (!this.script.length && lag > maxLag) {
      const k = (lag - maxLag) / lag;
      pose.x += ex * k;
      pose.z += ez * k;
    }
    const dx = pose.x - x0;
    const dz = pose.z - z0;
    const dYaw = wrap(pose.yaw - yaw0);
    // andado no sentido da frente desenhada (ré: negativo); a parte de lado é o que o rumo atrasado não cobre
    const fwd = dx * Math.cos(pose.yaw) + dz * Math.sin(pose.yaw);
    const rawSpeed = fwd / dt;
    // velocidade filtrada: a interpolação entre snapshots tem pequenos trancos que não são aceleração
    const speed = this.lastSpeed + (rawSpeed - this.lastSpeed) * (1 - Math.exp(-dt * 5));
    const rawAccel = (speed - this.lastSpeed) / dt;
    this.accel += (rawAccel - this.accel) * (1 - Math.exp(-dt * 8));
    this.lastSpeed = speed;
    pose.speed = speed;
    pose.yawRate = dYaw / dt;
    // esteiras: o lado de dentro da curva anda menos (no giro no lugar, para trás); rodas: idem (diferencial)
    pose.travelPos += fwd - dYaw * this.gauge;
    pose.travelNeg += fwd + dYaw * this.gauge;
    const going = moving && Math.abs(speed) > 0.05;
    pose.going += ((going ? 1 : 0) - pose.going) * (1 - Math.exp(-dt * 4));
    // esterço: geometria de Ackermann aproximada (giro/velocidade × entre-eixos), suavizado
    if (P.steer > 0) {
      const v = Math.abs(speed) > 0.3 ? speed : 0.3 * Math.sign(speed || 1);
      const want = clamp(Math.atan((this.wheelbase * pose.yawRate) / v), -P.steer, P.steer) * (Math.abs(pose.yawRate) > 0.02 ? 1 : 0);
      pose.steer += (want - pose.steer) * (1 - Math.exp(-dt * 6));
    }
    // alvo do chassi: plano do chão sob as rodas + aceleração/frenagem + curva
    // parado no mesmo lugar e rumo: o chão já amostrado vale (a maioria das tropas está parada)
    const still = dx === 0 && dz === 0 && dYaw === 0 && this.sampled;
    const g = still ? this.target : this.groundTarget(pose.x, pose.z, pose.yaw, ground);
    this.sampled = true;
    const accelTerm = this.accel >= 0 ? this.accel * P.accelPitch : this.accel * P.brakePitch;
    // marcha à ré: o sentido do coice inverte (a frente sobe ao frear a ré)
    const dirSign = speed < -0.05 ? -1 : 1;
    const wantPitch = clamp(g.pitch + accelTerm * dirSign, g.pitch - P.maxPitch, g.pitch + P.maxPitch);
    const wantRoll = clamp(g.roll - pose.yawRate * speed * P.turnRoll, g.roll - P.maxRoll, g.roll + P.maxRoll);
    this.clock += dt;
    for (let i = 0; i < n; i++) {
      this.pitchV += springAccel(pose.pitch, this.pitchV, wantPitch, P.pitch) * h;
      pose.pitch += this.pitchV * h;
      this.rollV += springAccel(pose.roll, this.rollV, wantRoll, P.roll) * h;
      pose.roll += this.rollV * h;
      this.heaveV += springAccel(pose.y, this.heaveV, g.y, P.heave) * h;
      pose.y += this.heaveV * h;
    }
    // suspensão de cada roda: o chão sob ela menos o plano do casco, dentro do curso da mola
    const kW = 1 - Math.exp(-dt * P.wheelRate);
    let wheelMove = 0;
    const c = Math.cos(pose.yaw);
    const s = Math.sin(pose.yaw);
    const amp = SURFACE[this.surface].bump * P.bumpGain;
    // rodas assentadas e nada andou: ficam onde estão (sem refazer as contas de cada roda)
    for (let i = 0; i < this.contacts.length && !(still && this.settled); i++) {
      const w = this.contacts[i]!;
      const wx = pose.x + w.x * c - w.z * s;
      const wz = pose.z + w.x * s + w.z * c;
      const ground = this.bilinear(w.x, w.z) + bumpAt(wx, wz) * amp;
      const plane = pose.y + Math.sin(pose.pitch) * w.x - Math.sin(pose.roll) * w.z;
      const want = clamp(ground - plane, -P.travel, P.travel);
      const d = (want - pose.wheelY[i]!) * kW;
      pose.wheelY[i]! += d;
      wheelMove = Math.max(wheelMove, Math.abs(d));
    }
    if (!(still && this.settled)) this.settled = still && wheelMove < 1e-6;
    // a pose das rodas mudou neste quadro? (parado e assentado: a `UnitVisual` não refaz as matrizes)
    pose.changed = wheelMove > 1e-5 || Math.abs(fwd) > 1e-6 || Math.abs(dYaw) > 1e-6 || Math.abs(pose.steer) > 1e-4;
    // poeira: proporcional ao andado, só no chão seco ou na lama (respingo), nunca parado
    if (going && this.surface !== 'road') this.dustDue += Math.abs(fwd) * P.dust * (this.surface === 'grass' ? 0.4 : 1);
    return pose;
  }

  /**
   * Veículo novo saindo da fábrica (14/12): começa parado em (x, z) com o rumo `heading` (lá dentro, atrás do portão),
   * passa pelos `waypoints` a `speed` unidades/s e depois vai atrás da posição da simulação como sempre.
   */
  rollOut(x: number, z: number, heading: number, waypoints: readonly { x: number; z: number }[], speed: number, ground: VehicleGround, wait = 0): void {
    this.place(x, z, heading, ground);
    // a posição da simulação ainda não é conhecida aqui: o primeiro passo não conta como salto
    this.lastX = Number.NaN;
    this.script = waypoints.map((w) => ({ x: w.x, z: w.z }));
    this.scriptSpeed = Math.max(0.5, speed);
    this.scriptWait = waypoints.length ? Math.max(0, wait) : 0;
    this.arrived = false;
  }

  /** Ainda na manobra de saída da fábrica. */
  get rollingOut(): boolean {
    return this.script.length > 0;
  }

  /**
   * Motorista (14/12): um subpasso dirigindo a posição desenhada até a da simulação. O carro de esteira gira no lugar
   * até apontar e só então acelera; o de rodas precisa rolar para virar (raio mínimo `TURN_RADIUS`), então faz a
   * curva andando devagar. Perto do destino, para e assume o rumo da simulação (mira, desdobramento). Alvo logo atrás:
   * ré curta, sem dar a volta.
   */
  private drive(h: number, x: number, z: number, heading: number, scripted = 0): void {
    const P = this.profile;
    const pose = this.pose;
    const tracks = P.drive === 'tracks';
    const ex = x - pose.x;
    const ez = z - pose.z;
    const dist = Math.hypot(ex, ez);
    // simulação parada (atirando, empurrada pelos vizinhos): desvio curto é ajeitado no lugar, sem manobra; senão o
    // veículo girava e dava voltas atrás de cada empurrão de poucos centímetros (16/12)
    // (parado, só sai do lugar quando a simulação se afasta mais que `NUDGE_OUT`: um empurrão rápido não vira manobra)
    const slow = this.tSpeed < NUDGE_SPEED;
    const inR = slow ? NUDGE_IN : ARRIVE_IN;
    if (scripted || (this.arrived ? dist > NUDGE_OUT : dist > inR)) this.arrived = false;
    else this.arrived = true;
    let dir = 1;
    let err: number;
    let vCmd = 0;
    if (this.arrived) {
      this.turnErr = 0;
      // parado: encosta na posição real sem pressa (diferença pequena) e gira para o rumo dela
      // (com a simulação andando rápido, espera: ou ela volta, ou passa de `NUDGE_OUT` e a manobra começa)
      const k = (1 - Math.exp(-h * 2.5)) * clamp(1 - this.tSpeed / 2, 0, 1);
      pose.x += ex * k;
      pose.z += ez * k;
      err = wrap(heading - pose.yaw);
    } else {
      err = wrap(Math.atan2(ez, ex) - pose.yaw);
      if (Math.abs(err) > REVERSE_ANGLE && dist < REVERSE_DIST) {
        dir = -1;
        err = wrap(err + Math.PI);
      }
      this.turnErr = Math.abs(err);
      const vMax = scripted || Math.max(this.cruise * 1.25, 0.8);
      const align = Math.max(0, Math.cos(err));
      // na manobra de saída não freia nos pontos do caminho (só segue para o próximo)
      const want = scripted ? vMax : Math.min(vMax, dist * FOLLOW_GAIN);
      vCmd = want * align * align * align;
      // rodas: sem rolar não vira (curva andando devagar)
      if (!tracks) vCmd = Math.max(vCmd, want * 0.45);
      vCmd *= dir;
    }
    const speeding = vCmd * this.v >= 0 && Math.abs(vCmd) > Math.abs(this.v);
    const a = (speeding ? ACCEL : BRAKE) * h;
    this.v += clamp(vCmd - this.v, -a, a);
    // giro: esteira gira no lugar; roda só com o veículo rolando (mais um resto lento para acertar o rumo parado)
    // (parado, acerta o rumo da simulação no giro da classe; manobrando, um tanto de giro com pouca velocidade)
    const cap = tracks ? P.yawRate * PIVOT_GAIN : this.arrived ? P.yawRate : Math.min(P.yawRate * PIVOT_GAIN, Math.abs(this.v) / TURN_RADIUS + WHEEL_CREEP_TURN);
    const acc = P.yaw.omega * P.yaw.omega * err - 2 * P.yaw.zeta * P.yaw.omega * this.yawV;
    this.yawV = clamp(this.yawV + acc * h, -cap, cap);
    if (Math.abs(err) < 1e-4 && Math.abs(this.yawV) < 1e-3) this.yawV = 0;
    pose.yaw = wrap(pose.yaw + this.yawV * h);
    pose.x += Math.cos(pose.yaw) * this.v * h;
    pose.z += Math.sin(pose.yaw) * this.v * h;
  }

  /**
   * Vibração do motor (parado) e o ritmo da marcha (elos da esteira, rodas): arfagem extra (rad) e altura extra.
   * Pequena e presa ao movimento: some ao desligar a marcha, não é sorteio.
   */
  vibration(): { pitch: number; y: number } {
    const P = this.profile;
    const pose = this.pose;
    const t = this.clock;
    // motor parado (19/12): um balanço lento e pequeno. Os 9–14 Hz do perfil, desenhados a 30–60 quadros por segundo,
    // viravam tremedeira (cada quadro pegava a onda num ponto ao acaso); agora a 18% do ritmo e com metade da amplitude
    const w = P.idle.hz * 0.18 * Math.PI * 2;
    const idle = P.idle.amp * 0.5 * (Math.sin(t * w) * 0.6 + Math.sin(t * w * 1.37) * 0.4);
    // esteira: um "tranco" por elo que passa (frequência = velocidade / passo do elo); rodas: um por volta da banda
    const phase = (P.drive === 'tracks' ? (pose.travelPos + pose.travelNeg) * 0.5 / 0.09 : (pose.travelPos + pose.travelNeg) * 0.5 / 0.18) * Math.PI * 2;
    const run = P.run * pose.going * Math.min(1, Math.abs(pose.speed) / 2) * Math.sin(phase);
    // a altura do motor parado segue a onda suave (o valor absoluto fazia um bico a cada meia volta, o dobro do ritmo)
    return { pitch: idle * (1 - 0.5 * pose.going) + run, y: (idle + P.idle.amp * 0.5) * 0.6 * (1 - pose.going) + Math.abs(run) * 0.8 };
  }

  /** Alturas do chão nas quatro quinas (frente/trás × lado +z/−z) do último quadro, para as rodas no meio. */
  private readonly corners = [0, 0, 0, 0];
  private readonly bumped = [0, 0, 0, 0];

  private bilinear(lx: number, lz: number): number {
    const u = clamp((lx / this.halfLen + 1) / 2, 0, 1);
    const v = clamp((lz / this.halfWid + 1) / 2, 0, 1);
    const [fp, fn, bp, bn] = this.corners as [number, number, number, number];
    const front = fn + (fp - fn) * v;
    const back = bn + (bp - bn) * v;
    return back + (front - back) * u;
  }

  /** Chão sob o veículo: altura média, arfagem e rolagem do plano das quatro quinas (mais o relevo miúdo). */
  private readonly target = { y: 0, pitch: 0, roll: 0 };
  /** O chão já foi amostrado ao menos uma vez; as rodas pararam de se mexer (parado no mesmo lugar). */
  private sampled = false;
  private settled = false;

  private groundTarget(x: number, z: number, yaw: number, ground: VehicleGround): { y: number; pitch: number; roll: number } {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const L = this.halfLen;
    const W = this.halfWid;
    this.surface = ground.surface(x, z);
    const surf = SURFACE[this.surface];
    const amp = surf.bump * this.profile.bumpGain;
    for (let i = 0; i < 4; i++) {
      const lx = CORNERS[i]![0] * L;
      const lz = CORNERS[i]![1] * W;
      const wx = x + lx * c - lz * s;
      const wz = z + lx * s + lz * c;
      const hgt = ground.height(wx, wz);
      this.corners[i] = hgt;
      this.bumped[i] = hgt + bumpAt(wx, wz) * amp;
    }
    const [fp, fn, bp, bn] = this.bumped as [number, number, number, number];
    const t = this.target;
    t.y = (fp + fn + bp + bn) / 4 - surf.sink;
    t.pitch = Math.atan2((fp + fn - bp - bn) / 2, 2 * L);
    t.roll = -Math.atan2((fp + bp - fn - bn) / 2, 2 * W);
    return t;
  }
}
