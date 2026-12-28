import { BUILDINGS, TICK_RATE, UNITS, deploys, type BuildingType } from './config.ts';
import type { Command } from './commands.ts';
import type { Difficulty } from './difficulty.ts';
import type { Simulation } from './Simulation.ts';
import type { Building, Slot, Unit, Vec2 } from './types.ts';

/**
 * Estado-maior da IA na Grande Guerra (26/12, `docs/IA_GRANDE_GUERRA.md`). No jogo normal a onda recebe uma ordem só ("avance
 * até o QG inimigo") e cada tropa chega na sua hora. Aqui a ofensiva é uma operação com fases, como as da época:
 *
 * 1. reunião: a onda se junta fora do alcance das defesas, num ponto do caminho por terra;
 * 2. barragem: a artilharia abre fogo sobre a frente e a força aérea ataca o mesmo setor;
 * 3. assalto: o grosso avança com os blindados na frente e, com gente bastante, um grupo dá a volta pelo flanco; quem fica
 *    sem alvo recebe o próximo, e reforços saem da base em grupos;
 * 4. retirada: vencida na linha de frente, a onda recua para casa em vez de morrer aos poucos.
 *
 * Usa só o que a IA vê (`canSee`) e os prédios que já descobriu (`air.isKnown`), e devolve os comandos comuns do jogador.
 */
export interface Operation {
  phase: 'gather' | 'barrage' | 'assault' | 'withdraw';
  since: number;
  /** Tropas da operação (as que caem saem da lista). */
  units: number[];
  /** As que dão a volta pelo flanco. */
  flankers: number[];
  /** Maior força que a operação já teve. */
  power: number;
  stage: Vec2;
  /** Ponto do flanco, ou null num ataque de frente. */
  flank: Vec2 | null;
  target: Vec2;
  slot: Slot;
  /** Prazo da reunião (tick). */
  deadline: number;
  lastReinforce: number;
  /** Tropas já enviadas, contando os reforços (as que caem não abrem vaga). */
  sent?: number;
  /** Assalto: último avanço (tick em que caiu um prédio do inimigo) e quantos prédios dele a IA conhecia de pé. */
  gain?: number;
  standing?: number;
}

/**
 * Ritmo das ofensivas da Grande Guerra (26/12, pedido do responsável: "realmente equilibrada"). Por terra a IA atacava cedo demais
 * (Brutal aos 6:00, Normal aos 10:00, com tudo o que tinha) e pelo mar tarde demais; agora a hora é a mesma para as duas, a primeira
 * ofensiva é pequena no Fácil e no Normal e cada uma pode ser um pouco maior que a anterior.
 */
interface PaceDef {
  /** Primeira ofensiva (min de partida). */
  firstAttackMinutes: number;
  /** Tropas da primeira ofensiva e quanto o limite cresce a cada uma. */
  firstCap: number;
  capStep: number;
  /** Descanso máximo (min): passado isto, a IA ataca com o que tiver em casa (pelo menos `smallWave`). */
  maxRestMinutes: number;
  smallWave: number;
  /** As IAs se revezam: ninguém abre ofensiva contra um país até tantos segundos depois da ofensiva de outra IA (0 = não esperam). */
  turnSeconds: number;
  /** Com os reforços, uma ofensiva leva até isto vezes o limite dela. */
  reinforced: number;
}
export const PACE: Record<Difficulty, PaceDef> = {
  easy: { firstAttackMinutes: 15.5, firstCap: 5, capStep: 2, maxRestMinutes: 9, smallWave: 4, turnSeconds: 180, reinforced: 1 },
  normal: { firstAttackMinutes: 12, firstCap: 6, capStep: 3, maxRestMinutes: 7, smallWave: 4, turnSeconds: 100, reinforced: 1.2 },
  hard: { firstAttackMinutes: 10, firstCap: 14, capStep: 5, maxRestMinutes: 5, smallWave: 5, turnSeconds: 0, reinforced: 1.5 },
  brutal: { firstAttackMinutes: 8, firstCap: 24, capStep: 8, maxRestMinutes: 4, smallWave: 6, turnSeconds: 0, reinforced: 1.5 },
};
/** Limite de tropas da ofensiva de número `n` (0 = a primeira). */
export const waveCap = (d: Difficulty, n: number): number => PACE[d].firstCap + PACE[d].capStep * n;
/** Quem está atacando quem agora (só entre as IAs da mesma partida; refeito a cada segundo enquanto a ofensiva dura, não vai no salvamento). */
const fronts = new WeakMap<Simulation, Map<Slot, { target: Slot; tick: number }>>();
export function markFront(sim: Simulation, slot: Slot, target: Slot): void {
  let m = fronts.get(sim);
  if (!m) fronts.set(sim, (m = new Map()));
  m.set(slot, { target, tick: sim.tick });
}
/** Outra IA está em ofensiva contra este país, ou acabou de sair de uma. */
export function underAttack(sim: Simulation, slot: Slot, target: Slot): boolean {
  for (const [s, f] of fronts.get(sim) ?? []) if (s !== slot && f.target === target && sim.tick - f.tick <= TICK_RATE * PACE[sim.difficulty].turnSeconds) return true;
  return false;
}

interface StaffDef {
  /** A partir de quantas tropas de choque um grupo ataca pelo flanco (0 = nunca). */
  flankFrom: number;
  /** Recua com menos que esta fração da força inimiga à vista na frente (0 = nunca recua). */
  withdrawBelow: number;
  /** Reforços: tamanho do grupo e intervalo (s). */
  reinforce: number;
  reinforceSeconds: number;
  /** Barragem: duração (s) depois da primeira peça em posição. */
  barrageSeconds: number;
  /** Fração do intervalo entre ondas que vale depois de uma operação terminada. */
  restMul: number;
}
export const STAFF: Record<Difficulty, StaffDef> = {
  easy: { flankFrom: 0, withdrawBelow: 0, reinforce: 5, reinforceSeconds: 60, barrageSeconds: 14, restMul: 1 },
  normal: { flankFrom: 12, withdrawBelow: 0.35, reinforce: 4, reinforceSeconds: 40, barrageSeconds: 18, restMul: 1 },
  hard: { flankFrom: 9, withdrawBelow: 0.45, reinforce: 3, reinforceSeconds: 25, barrageSeconds: 22, restMul: 0.6 },
  brutal: { flankFrom: 7, withdrawBelow: 0.5, reinforce: 3, reinforceSeconds: 18, barrageSeconds: 24, restMul: 0.5 },
};

/** Distância da reunião até o prédio inimigo mais próximo (fora do alcance da torre, 13, com folga) e até a capital, sem nada descoberto. */
const STANDOFF = 21;
const STANDOFF_BLIND = 36;
/** Reunida: esta fração das tropas a até este raio do ponto. */
const GATHERED = 0.75;
const GATHER_RADIUS = 11;
/** Força média de uma tropa contra a de um prédio armado (o prédio não persegue ninguém). */
const TURRET_WEIGHT = 0.7;
/** Alcance da barragem a partir da reunião: a artilharia avança o necessário para atirar, não atravessa a cidade. */
const BARRAGE_REACH = 34;
const BARRAGE_MAX_TICKS = TICK_RATE * 50;
/**
 * Prazo do assalto (28/12): sem derrubar nada por `ASSAULT_STALE_TICKS`, ou depois de `ASSAULT_MAX_TICKS` no total, a ofensiva acaba.
 * Sem ele, no Fácil (que nunca recua) uma tropa presa no caminho deixava a operação aberta para sempre e, com o revezamento, as
 * outras IAs esperavam a vez sem nunca atacar.
 */
export const ASSAULT_STALE_TICKS = TICK_RATE * 60 * 4;
export const ASSAULT_MAX_TICKS = TICK_RATE * 60 * 12;
/** Prédios que atiram: a barragem começa por eles. */
const GUNS: ReadonlySet<BuildingType> = new Set(['tower', 'mg_nest', 'hq']);

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
export const isGun = (u: Unit): boolean => u.type === 'towed_artillery' || u.type === 'artillery' || u.type === 'rocket_artillery';
const centre = (us: readonly Unit[]): Vec2 => ({ x: us.reduce((a, u) => a + u.pos.x, 0) / us.length, y: us.reduce((a, u) => a + u.pos.y, 0) / us.length });

export interface StaffContext {
  sim: Simulation;
  slot: Slot;
  /** Onde a retirada termina. */
  home: Vec2;
  strength: (u: Unit) => number;
  /** Tropas que outra parte da IA já usa nesta avaliação (defesa, ocupação da capital). */
  committed: Set<number>;
  /** Tropa desembarcada: não há para onde recuar. */
  stand?: boolean;
}

/** Prédios do inimigo que a IA já descobriu e que ainda estão de pé. */
function knownOf(c: StaffContext, foe: Slot): Building[] {
  return c.sim.buildings.filter((b) => b.owner === foe && b.hp > 0 && b.fallenUntil === undefined && c.sim.air.isKnown(c.slot, b.id));
}

/** Planeja a operação: ponto de reunião no caminho por terra e, com gente, o flanco. Sem caminho, ataca direto. */
export function openOperation(c: StaffContext, wave: readonly Unit[], objective: { pos: Vec2; slot: Slot }, cmds: Command[]): Operation {
  const { sim } = c;
  const def = STAFF[sim.difficulty];
  const from = centre(wave);
  const known = knownOf(c, objective.slot);
  const route = sim.landRoute(from, objective.pos);
  let stage = c.home;
  let length = dist(c.home, objective.pos);
  let axis = { x: objective.pos.x - from.x, y: objective.pos.y - from.y };
  if (route && route.length > 1) {
    length = 0;
    let i = 0;
    for (; i < route.length; i++) {
      const p = route[i]!;
      if (dist(p, objective.pos) < STANDOFF_BLIND || known.some((b) => dist(p, b.pos) < STANDOFF)) break;
      if (i) length += dist(p, route[i - 1]!);
      stage = p;
    }
    axis = { x: objective.pos.x - stage.x, y: objective.pos.y - stage.y };
  }
  const len = Math.hypot(axis.x, axis.y) || 1;
  const shock = wave.filter((u) => !isGun(u) && !deploys(u.type));
  let flank: Vec2 | null = null;
  let flankers: number[] = [];
  if (def.flankFrom && shock.length >= def.flankFrom) {
    // o lado alterna pela hora da ofensiva: dois ataques seguidos não vêm sempre pelo mesmo flanco
    const side = Math.floor(sim.tick / (TICK_RATE * 60)) % 2 ? 1 : -1;
    for (const s of [side, -side]) {
      const p = sim.clampToMap({ x: objective.pos.x - (axis.y / len) * 26 * s, y: objective.pos.y + (axis.x / len) * 26 * s });
      if (!sim.landRoute(stage, p)) continue;
      flank = p;
      // os mais rápidos dão a volta: um terço da força de choque
      flankers = [...shock]
        .sort((a, b) => UNITS[b.type].speed - UNITS[a.type].speed || a.id - b.id)
        .slice(0, Math.floor(shock.length / 3))
        .map((u) => u.id);
      break;
    }
  }
  const units = wave.map((u) => u.id);
  cmds.push({ type: 'attack_move', unitIds: units, x: stage.x, y: stage.y });
  return {
    phase: 'gather',
    since: sim.tick,
    units,
    flankers,
    power: wave.reduce((a, u) => a + c.strength(u), 0),
    stage: { ...stage },
    flank,
    target: { ...objective.pos },
    slot: objective.slot,
    // o mais lento anda a ~2,6 por segundo; mais que isto, a onda segue sem os atrasados
    deadline: sim.tick + Math.round(TICK_RATE * (15 + (length / 2.6) * 1.2)),
    lastReinforce: sim.tick,
    sent: units.length,
  };
}

/** Cabeça de praia: a tropa que acabou de desembarcar se junta onde está e segue nas fases de sempre. */
export function landOperation(c: StaffContext, landed: readonly Unit[], target: Vec2, foe: Slot): Operation {
  return {
    phase: 'gather',
    since: c.sim.tick,
    units: landed.map((u) => u.id),
    flankers: [],
    power: landed.reduce((a, u) => a + c.strength(u), 0),
    stage: centre(landed),
    flank: null,
    target: { ...target },
    slot: foe,
    deadline: c.sim.tick + TICK_RATE * 12,
    lastReinforce: c.sim.tick,
    sent: landed.length,
  };
}

/** Artilharia naval: os navios de escolta parados atiram no prédio conhecido mais perto, dentro do alcance de cada um. */
export function navalGunfire(c: StaffContext, foe: Slot, ships: readonly Unit[], cmds: Command[]): void {
  for (const s of ships) {
    if (s.order.kind !== 'idle' || s.engageId !== null || UNITS[s.type].submarine) continue;
    const b = nextBuilding(c, foe, s.pos, UNITS[s.type].weapon.range + 6);
    if (b) cmds.push({ type: 'attack', unitIds: [s.id], targetId: b.id });
  }
}

/** Prédio conhecido que vale a pena agora, visto de `at` (o mais perto, com os que atiram na frente). */
function nextBuilding(c: StaffContext, foe: Slot, at: Vec2, reach: number): Building | null {
  let best: Building | null = null;
  let score = Infinity;
  for (const b of knownOf(c, foe)) {
    // com 1 de vida, só a infantaria derruba (domínio terrestre): quem cuida é a ocupação
    if (b.type === 'barbed_wire' || b.hp <= 1) continue;
    const d = dist(b.pos, at);
    if (d > reach) continue;
    const s = d * (GUNS.has(b.type) ? 0.6 : 1);
    if (s < score) {
      score = s;
      best = b;
    }
  }
  return best;
}

/** Força inimiga que a IA vê em volta de um ponto: tropas e prédios que atiram. */
export function enemyPower(c: StaffContext, at: Vec2, radius: number): number {
  const { sim, slot } = c;
  let sum = 0;
  for (const u of sim.units) if (sim.hostile(slot, u.owner) && dist(u.pos, at) < radius && sim.canSee(slot, u)) sum += c.strength(u);
  for (const b of sim.buildings) {
    const w = BUILDINGS[b.type].weapon;
    if (!w || b.progress < 1 || b.hp <= 0 || !sim.hostile(slot, b.owner) || dist(b.pos, at) > radius || !sim.canSee(slot, b)) continue;
    sum += Math.sqrt((w.damage / w.cooldown) * b.hp) * TURRET_WEIGHT;
  }
  return sum;
}

/**
 * Um passo da operação (uma vez por segundo). `fresh`: tropas paradas na base que podem reforçar. Devolve null quando a
 * operação acaba (tropas perdidas, retirada completa ou inimigo eliminado).
 */
export function stepOperation(c: StaffContext, op: Operation, fresh: readonly Unit[], cmds: Command[], barrage: () => void, cap = Infinity): Operation | null {
  const { sim } = c;
  const def = STAFF[sim.difficulty];
  const alive = op.units.map((id) => sim.entities.get(id)).filter((u): u is Unit => !!u && u.kind === 'unit' && u.owner === c.slot && u.hp > 0 && !u.refit);
  op.units = alive.map((u) => u.id);
  if (!alive.length || sim.players[op.slot]?.defeated) return null;
  const free = alive.filter((u) => !c.committed.has(u.id));
  const age = sim.tick - op.since;
  const enter = (phase: Operation['phase']) => {
    op.phase = phase;
    op.since = sim.tick;
  };
  const idle = (u: Unit) => u.order.kind === 'idle' && u.engageId === null;
  const send = (us: readonly Unit[], to: Vec2, type: 'attack_move' | 'move' = 'attack_move') => {
    if (us.length) cmds.push({ type, unitIds: us.map((u) => u.id), x: to.x, y: to.y });
  };

  if (op.phase === 'withdraw') {
    const back = alive.filter((u) => dist(u.pos, c.home) < 16).length;
    if (back >= alive.length * 0.7 || age > TICK_RATE * 90) return null;
    return op;
  }

  // retirada: a frente (quem está no assalto ou perto do ponto de reunião) está muito mais fraca que o inimigo à vista
  const lead = [...alive].sort((a, b) => dist(a.pos, op.target) - dist(b.pos, op.target))[0]!;
  const front = alive.filter((u) => dist(u.pos, lead.pos) < 18);
  const mine = front.reduce((a, u) => a + c.strength(u), 0);
  op.power = Math.max(
    op.power,
    alive.reduce((a, u) => a + c.strength(u), 0),
  );
  if (def.withdrawBelow && !c.stand && mine < op.power * 0.55) {
    const foe = enemyPower(c, lead.pos, 17);
    if (foe > 0 && mine < foe * def.withdrawBelow) {
      send(alive, c.home, 'move');
      enter('withdraw');
      return op;
    }
  }

  // reforços: grupos que saem da base e alcançam a operação
  // (até o limite da ofensiva: sem ele, o ataque pequeno do começo virava uma fila sem fim)
  fresh = fresh.slice(0, Math.max(0, Math.ceil(cap * PACE[sim.difficulty].reinforced) - (op.sent ?? op.units.length)));
  if (fresh.length >= def.reinforce && sim.tick - op.lastReinforce >= def.reinforceSeconds * TICK_RATE) {
    op.lastReinforce = sim.tick;
    op.sent = (op.sent ?? op.units.length) + fresh.length;
    op.units.push(...fresh.map((u) => u.id));
    send(fresh, op.phase === 'assault' ? lead.pos : op.stage);
  }

  const guns = free.filter(isGun);
  if (op.phase === 'gather') {
    const near = alive.filter((u) => dist(u.pos, op.stage) < GATHER_RADIUS).length;
    // tropa que parou no meio do caminho (brigou com alguém) volta a andar para o ponto
    if (age % (TICK_RATE * 5) < TICK_RATE)
      send(
        free.filter((u) => idle(u) && dist(u.pos, op.stage) > GATHER_RADIUS),
        op.stage,
      );
    if (near < alive.length * GATHERED && sim.tick < op.deadline) return op;
    barrage();
    enter(guns.length ? 'barrage' : 'assault');
    if (!guns.length) advance(op, free, send);
    return op;
  }

  // a artilharia escolhe o próximo prédio assim que o anterior cai, na barragem e depois dela
  for (const g of guns) {
    const o = g.order;
    if (o.kind === 'attack') {
      const t = sim.entities.get(o.targetId);
      if (t && t.hp > 1) continue;
    } else if (g.engageId !== null) continue;
    const at = op.phase === 'barrage' ? op.stage : g.pos;
    const b = nextBuilding(c, op.slot, at, op.phase === 'barrage' ? BARRAGE_REACH : 60);
    if (b) cmds.push({ type: 'attack', unitIds: [g.id], targetId: b.id });
    else if (op.phase === 'assault' && idle(g) && dist(g.pos, lead.pos) > 12) send([g], lead.pos);
  }

  if (op.phase === 'barrage') {
    const firing = guns.some((g) => g.order.kind === 'attack' && g.cooldown > 0);
    const long = def.barrageSeconds * TICK_RATE;
    if (guns.length && age < (firing ? long : BARRAGE_MAX_TICKS)) return op;
    enter('assault');
    advance(op, free, send);
    return op;
  }

  // assalto parado: volta para casa (a tropa desembarcada fica onde está e se junta à próxima leva)
  const standing = knownOf(c, op.slot).length;
  if (op.gain === undefined || op.gain < op.since || standing < (op.standing ?? 0)) op.gain = sim.tick;
  op.standing = standing;
  if (age > ASSAULT_MAX_TICKS || sim.tick - op.gain > ASSAULT_STALE_TICKS) {
    if (c.stand) return null;
    send(alive, c.home, 'move');
    enter('withdraw');
    return op;
  }

  // assalto: quem ficou parado sem alvo segue para o próximo prédio conhecido; sem nenhum, para a capital e daí pelo território
  if (age % (TICK_RATE * 3) < TICK_RATE) {
    const stuck = free.filter((u) => !isGun(u) && idle(u));
    if (stuck.length) {
      const at = centre(stuck);
      const b = nextBuilding(c, op.slot, at, Infinity);
      const to = b ? b.pos : dist(at, op.target) > 14 ? op.target : (sim.territoryNear(op.slot, at) ?? op.target);
      send(stuck, to);
    }
  }
  return op;
}

/** Ordem de assalto: blindados na frente do grosso e o grupo do flanco pela volta. */
function advance(op: Operation, free: readonly Unit[], send: (us: readonly Unit[], to: Vec2) => void): void {
  const flank = new Set(op.flank ? op.flankers : []);
  const shock = free.filter((u) => !isGun(u));
  send(
    shock.filter((u) => !flank.has(u.id)),
    op.target,
  );
  if (op.flank)
    send(
      shock.filter((u) => flank.has(u.id)),
      op.flank,
    );
}
