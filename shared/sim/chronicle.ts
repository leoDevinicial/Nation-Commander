/**
 * Diário da partida (27/12, `docs/DIARIO_DA_PARTIDA.md`): o servidor anota os fatos marcantes e deles saem o jornalzinho do
 * lado (1 a 2 minutos depois, igual para todos), a edição do fim da partida e a história das tropas.
 *
 * Só lê a simulação, nunca a muda (nem o sorteio dela). Os fatos vão estruturados: a manchete é escrita no navegador, no
 * idioma de cada um. O que decide a partida é segredo (`own`): até o fim, só o dono recebe.
 */
import type { NationalEvent } from '../strategic/NationalSimulation.ts';
import { TICKS_PER_DAY } from '../strategic/params.ts';
import { AIRSHIP_DOWN } from './air.ts';
import { TICK_RATE, UNITS, type BuildingType, type UnitType } from './config.ts';
import type { Simulation } from './Simulation.ts';
import type { EntityId, SimEvent, Slot, Unit, Vec2 } from './types.ts';

export type FactKind =
  | 'war' | 'pact' | 'alliance' | 'broken'
  | 'capital_fallen' | 'capital_retaken' | 'defeated' | 'city' | 'battle'
  | 'nuclear' | 'missile' | 'tsunami' | 'project' | 'silo' | 'era' | 'turn' | 'satellite' | 'spring'
  | 'build' | 'coast_sinks' | 'ship_sunk' | 'zeppelin' | 'first_air' | 'raid' | 'sabotage'
  | 'trade' | 'cargo_lost' | 'broke' | 'fuel_out' | 'fuel_back' | 'hunger' | 'blackout' | 'power_back'
  | 'unrest' | 'recovery' | 'growth' | 'legend' | 'legend_lost';

export interface Fact {
  id: number;
  /** Dia de jogo em que aconteceu. */
  day: number;
  k: FactKind;
  /** De quem é a notícia e, quando há, a outra parte; com o país de cada um na hora (a virada de 1939 muda o país). */
  s: Slot;
  c: string;
  o?: Slot;
  oc?: string;
  /** O quê: tipo de prédio, navio ou tropa, cidade, era. */
  x?: string;
  /** Versão da manchete, conforme o que veio antes. */
  v?: string;
  /** Números: só na edição do fim e para o dono. */
  n?: number;
  /** Guerra da partida na hora (0 = jogo normal): dá o nome certo do prédio e da tropa. */
  e?: 1 | 2;
  /** Tropa com nome (número e tipo). */
  u?: { no: number; t: string };
  /** Segredo de guerra: até o fim, só o dono soube. */
  own?: true;
}

export type FeatKind = 'outnumbered' | 'last' | 'brink' | 'ace' | 'capital' | 'city' | 'giant' | 'air' | 'zeppelin' | 'raid';

export interface Feat {
  k: FeatKind;
  day: number;
  /** Quantos inimigos (em desvantagem), baixas em volta (última de pé), vida que sobrou em %. */
  n?: number;
  /** Alvo (tipo), cidade ou país. */
  x?: string;
}

/** Tropa com história: terra e mar são unidades; no ar, é a esquadrilha de uma base (`id` é o da base). */
export interface Legend {
  id: EntityId;
  s: Slot;
  c: string;
  no: number;
  /** Tipo da tropa ou `airbase`/`airship_hangar`. */
  t: string;
  born: number;
  kills: number;
  feats: Feat[];
  e?: 1 | 2;
  /** Dia em que foi perdida. */
  lost?: number;
}

export interface MatchChronicle {
  facts: Fact[];
  legends: Legend[];
}

export const CHRONICLE = {
  /** A notícia sai de 1 a 2 minutos depois do fato. */
  delayMinS: 60,
  delayMaxS: 120,
  /** No máximo uma por minuto para cada jogador. */
  gapS: 60,
  legendsPerNation: 5,
  featsPerLegend: 4,
  /** Fatos guardados para a edição do fim e quantos ela mostra. */
  keep: 240,
  finalFacts: 14,
  battleWindowS: 45,
  battleLosses: 12,
  battleGapS: 240,
} as const;

const WEIGHT: Record<FactKind, number> = {
  war: 9, pact: 5, alliance: 6, broken: 8,
  capital_fallen: 10, capital_retaken: 9, defeated: 10, city: 8, battle: 8,
  nuclear: 10, missile: 6, tsunami: 9, project: 7, silo: 8, era: 6, turn: 9, satellite: 8, spring: 6,
  build: 4, coast_sinks: 8, ship_sunk: 6, zeppelin: 8, first_air: 6, raid: 5, sabotage: 6,
  trade: 4, cargo_lost: 5, broke: 6, fuel_out: 6, fuel_back: 4, hunger: 6, blackout: 5, power_back: 3,
  unrest: 6, recovery: 5, growth: 4, legend: 7, legend_lost: 8,
};

/** Só o dono sabe até o fim da partida. */
const SECRET: ReadonlySet<FactKind> = new Set(['silo', 'sabotage', 'broke', 'fuel_out', 'fuel_back', 'hunger', 'blackout', 'power_back', 'unrest', 'recovery', 'legend', 'legend_lost']);

/** Primeira obra de cada tipo na partida que vira notícia, e o peso dela. */
const NEWS_BUILDS: Partial<Record<BuildingType, number>> = {
  coast_gun: 6, hospital: 4, university: 4, school: 3, port: 4, airbase: 5, refinery: 5, steel_mill: 4, factory: 4, market: 3,
  city_hall: 5, rail_station: 4, nuclear_plant: 6, solar_farm: 4, wind_farm: 3, hydro_dam: 5, diamond_mine: 5, jade_quarry: 5, oil_platform: 5,
  research_center: 4, financial_center: 5, honor_commander: 4, honor_knight: 4, honor_seaman: 4,
};

const GIANTS: ReadonlySet<string> = new Set(['battleship', 'aircraft_carrier', 'missile_submarine']);
/** O que não luta, ou não deve aparecer nem para o dono como herói. */
const NO_LEGEND: ReadonlySet<UnitType> = new Set(['spy', 'engineer', 'scout', 'cargo_ship', 'fishing_boat', 'transport_ship']);
const POWER_PLANTS: ReadonlySet<string> = new Set(['coal_plant', 'nuclear_plant', 'solar_farm', 'wind_farm', 'hydro_dam']);
const GROWTH_STEPS = [50, 100, 150, 200];

const S = TICK_RATE;
const near = (a: Vec2, b: Vec2, r: number) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= r * r;

interface Pending {
  f: Fact;
  w: number;
  due: number;
  dead: number;
}
interface Death {
  t: number;
  owner: Slot;
  killer: Slot | null;
  type: string;
  unit: boolean;
  pos: Vec2;
}
interface Mood {
  broke?: boolean;
  fuel?: boolean;
  hunger?: boolean;
  dark?: boolean;
  unrest?: boolean;
  grown?: number;
  /** Quando cada crise começou: a volta ao normal só é notícia se ela durou. */
  since?: Record<string, number>;
}
interface Log {
  s: Slot;
  t: string;
  born: number;
  kills: number;
  feats: Feat[];
  /** Vida mais baixa (%) no último combate e quando: só vira história se a tropa escapar. */
  close?: { n: number; t: number };
}

export interface ChronicleSave {
  nextId: number;
  rng: number;
  facts: { f: Fact; w: number }[];
  pending: Pending[];
  sent: number[];
  lastPublic: number;
  lastOwn: [Slot, number][];
  seen: string[];
  gaps: [string, number][];
  mood: [Slot, Mood][];
  logs: [EntityId, Log][];
  legends: Legend[];
  portRaid: [Slot, number][];
}

/** Quem precisa receber o quê, a cada chamada de `tick`. */
export interface ChronicleOut {
  news: { to: Slot | 'all'; fact: Fact }[];
  legends: Legend[];
}

export class Chronicle {
  private nextId = 1;
  private facts: { f: Fact; w: number }[] = [];
  private pending: Pending[] = [];
  /** Ids dos fatos que já saíram (o arquivo do jornal de quem volta de uma queda). */
  private sent: number[] = [];
  private lastPublic = -Infinity;
  private lastOwn = new Map<Slot, number>();
  private seen = new Set<string>();
  private gaps = new Map<string, number>();
  private mood = new Map<Slot, Mood>();
  private logs = new Map<EntityId, Log>();
  private legends: Legend[] = [];
  private portRaid = new Map<Slot, number>();
  /** Perdas dos últimos segundos (não vão no salvamento: valem por menos de um minuto). */
  private deaths: Death[] = [];
  private battles = new Map<string, { f: Fact; t: number }>();
  private dirty = new Set<Legend>();

  constructor(
    private readonly sim: Simulation,
    private rng: number,
  ) {
    sim.feats = [];
  }

  /** Sorteio próprio (nunca o da simulação). */
  private rand(): number {
    this.rng = (this.rng + 0x6d2b79f5) >>> 0;
    let x = Math.imul(this.rng ^ (this.rng >>> 15), 1 | this.rng);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  }

  private get day(): number {
    return Math.floor(this.sim.tick / TICKS_PER_DAY);
  }

  private get war(): 1 | 2 | undefined {
    return (this.sim.greatWar as number) ? (this.sim.greatWar as 1 | 2) : undefined;
  }

  private country(s: Slot): string {
    return this.sim.countries[s] ?? '';
  }

  private once(key: string): boolean {
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    return true;
  }

  private spaced(key: string, seconds: number): boolean {
    if (this.sim.tick - (this.gaps.get(key) ?? -Infinity) < seconds * S) return false;
    this.gaps.set(key, this.sim.tick);
    return true;
  }

  private add(k: FactKind, s: Slot, more: Partial<Fact> = {}, weight = WEIGHT[k]): void {
    const { sim } = this;
    if (!sim.players[s]) return;
    // número com saltos sorteados: em sequência, um buraco contaria a quem lê a rede que houve um segredo
    this.nextId += 1 + Math.floor(this.rand() * 6);
    const f: Fact = { id: this.nextId, day: this.day, k, s, c: this.country(s), ...more };
    if (f.o !== undefined) f.oc = this.country(f.o);
    if (this.war) f.e = this.war;
    if (SECRET.has(k)) f.own = true;
    this.facts.push({ f, w: weight });
    if (this.facts.length > CHRONICLE.keep) {
      // sai o mais fraco (o mais antigo entre iguais)
      let i = 0;
      for (let j = 1; j < this.facts.length; j++) if (this.facts[j]!.w < this.facts[i]!.w) i = j;
      this.facts.splice(i, 1);
    }
    const { delayMinS, delayMaxS } = CHRONICLE;
    // um pouco sorteado: ninguém calcula pela notícia a hora exata em que a obra ficou pronta
    const due = sim.tick + Math.round((delayMinS + this.rand() * (delayMaxS - delayMinS) * 0.6) * S);
    this.pending.push({ f, w: weight, due, dead: sim.tick + delayMaxS * S });
  }

  // ------------------------------------------------------------- fatos

  tick(events: readonly SimEvent[], national: readonly NationalEvent[] = []): ChronicleOut {
    const { sim } = this;
    this.deaths = this.deaths.filter((d) => sim.tick - d.t < 60 * S);
    for (const e of events) this.simEvent(e);
    for (const e of national) this.nationalEvent(e);
    // depois dos eventos: as perdas deste tick já estão na conta
    for (const { by, victim } of sim.feats?.splice(0) ?? []) if (by.kind === 'unit') this.unitKill(by, victim);
    if (sim.tick % (5 * S) === 0) this.people();
    const news = sim.tick % S === 0 ? this.publish() : [];
    const legends = [...this.dirty];
    this.dirty.clear();
    return { news, legends };
  }

  private simEvent(e: SimEvent): void {
    const { sim } = this;
    switch (e.type) {
      case 'world':
        if (e.kind === 'war' && e.other !== undefined) this.add('war', e.slot, { o: e.other });
        // o silo decide a partida: só o dono lê, e todos na edição do fim
        else if (e.kind === 'project' && e.phase === 'completed') this.add(e.buildingType === 'missile_silo' ? 'silo' : 'project', e.slot, { x: e.buildingType });
        else if (e.kind === 'era' && e.phase === 'completed' && this.once(`era${e.era}`)) this.add('era', e.slot, { x: String(e.era) });
        return;
      case 'construction_completed':
        return this.built(e.owner, e.buildingType);
      case 'destroyed':
        return this.destroyed(e);
      case 'capital':
        if (e.phase === 'fallen') {
          this.add('capital_fallen', e.owner, { ...(e.by !== null ? { o: e.by } : {}) });
          if (e.by !== null) this.hero(e.by, e.pos, { k: 'capital', x: this.country(e.owner) });
        } else if (e.phase === 'retaken') this.add('capital_retaken', e.owner);
        return;
      case 'player_defeated':
        return this.add('defeated', e.slot);
      case 'city_captured':
        this.add('city', e.owner, { o: e.victim, x: e.city });
        return this.hero(e.owner, e.pos, { k: 'city', x: e.city });
      case 'spring':
        if (e.phase === 'captured' && e.owner >= 0) this.add('spring', e.owner as Slot);
        return;
      case 'space':
        if (e.state === 'orbit') this.add('satellite', e.owner);
        return;
      case 'tsunami':
        return this.add('tsunami', e.owner);
      case 'missile':
        if (e.state !== 'impact') return;
        if (e.nuclear) this.add('nuclear', e.owner, { o: e.targetOwner });
        else if (e.targetOwner !== e.owner && this.spaced('missile', 300)) this.add('missile', e.owner, { o: e.targetOwner });
        return;
      case 'dogfight':
        if (e.kill) this.airKill(e.owner, e.victim, e.missionId, e.targetMissionId);
        return;
      case 'aircraft_lost':
        if (e.aircraftType === 'zeppelin') this.add('zeppelin', e.owner);
        return;
      case 'air_strike':
        if (e.destroyed && this.spaced('raid', 240)) this.add('raid', e.owner, { o: e.victim, x: e.buildingType });
        return;
      case 'air_mission':
        if (e.phase === 'result') this.raidOver(e.missionId);
        return;
      case 'sabotage':
        return this.add('sabotage', e.owner, { o: e.victim, x: e.buildingType });
      case 'trade_sold':
        if (e.seller >= 0 && e.buyer >= 0 && sim.players[e.seller] && sim.players[e.buyer] && this.once(`trade${Math.min(e.seller, e.buyer)}-${Math.max(e.seller, e.buyer)}`)) this.add('trade', e.seller, { o: e.buyer });
        return;
      case 'shipment_lost':
        if (sim.players[e.seller] && this.spaced('cargo', 300)) this.add('cargo_lost', e.seller, { x: e.mode });
        return;
      case 'fuel':
        return this.crisis(e.owner, 'fuel', e.state === 'out');
      case 'blackout':
        return this.crisis(e.owner, 'dark', true, sim.tick - (this.gaps.get(`plant${e.owner}`) ?? -Infinity) < 90 * S ? 'attack' : undefined);
      default:
    }
  }

  private nationalEvent(e: NationalEvent): void {
    if (e.type !== 'diplomacy') return;
    const ev = e.event;
    const pair = (a: number, b: number) => !!this.sim.players[a] && !!this.sim.players[b];
    if (ev.type === 'treaty_signed' && pair(ev.treaty.a, ev.treaty.b)) {
      const k = ev.treaty.type === 'alliance' ? 'alliance' : ev.treaty.type === 'nonaggression' ? 'pact' : null;
      if (k) this.add(k, ev.treaty.a, { o: ev.treaty.b });
    } else if (ev.type === 'pact_broken' && pair(ev.treaty.a, ev.treaty.b)) this.add('broken', ev.breaker, { o: ev.breaker === ev.treaty.a ? ev.treaty.b : ev.treaty.a });
  }

  private built(owner: Slot, type: BuildingType): void {
    const w = NEWS_BUILDS[type];
    // o canhão de costa é notícia em cada país; o resto, só o primeiro da partida
    if (!w || !this.once(type === 'coast_gun' ? `build-${type}-${owner}` : `build-${type}`)) return;
    const { sim } = this;
    const raided = sim.tick - (this.portRaid.get(owner) ?? -Infinity) < 600 * S;
    const peace = !sim.players.some((p) => p.slot !== owner && !p.defeated && sim.hostile(owner, p.slot));
    this.add('build', owner, { x: type, ...(type === 'coast_gun' && raided ? { v: 'raided' } : type === 'coast_gun' && peace ? { v: 'peace' } : {}) }, w);
  }

  private destroyed(e: Extract<SimEvent, { type: 'destroyed' }>): void {
    const { sim } = this;
    const unit = e.entity === 'unit';
    this.deaths.push({ t: sim.tick, owner: e.owner, killer: e.killerOwner, type: e.entityType, unit, pos: { ...e.pos } });
    if (!unit) {
      if (e.killerOwner !== null && e.killerOwner !== e.owner) {
        if (e.entityType === 'port') this.portRaid.set(e.owner, sim.tick);
        if (POWER_PLANTS.has(e.entityType)) this.gaps.set(`plant${e.owner}`, sim.tick);
      }
      return;
    }
    const lost = this.legends.find((l) => l.id === e.id && l.lost === undefined);
    if (lost) {
      lost.lost = this.day;
      this.dirty.add(lost);
      this.add('legend_lost', lost.s, { u: { no: lost.no, t: lost.t }, ...(e.killerOwner !== null && e.killerOwner !== e.owner ? { o: e.killerOwner } : {}) });
    }
    this.logs.delete(e.id);
    const by = e.killerOwner;
    if (by === null || by === e.owner || !sim.players[by]) return;
    // abatido por um canhão de costa: a notícia continua a da obra
    const gun = sim.feats?.find((f) => f.victim.id === e.id && f.by.kind === 'building' && f.by.type === 'coast_gun');
    const def = UNITS[e.entityType as UnitType];
    if (gun && this.spaced(`coast${by}`, 300)) this.add('coast_sinks', by, { o: e.owner, x: e.entityType });
    else if (def?.naval && (GIANTS.has(e.entityType) || this.once('ship')) && this.spaced('ship', 180)) this.add('ship_sunk', by, { o: e.owner, x: e.entityType }, GIANTS.has(e.entityType) ? 8 : 5);
    const pair = this.deaths.filter((d) => d.unit && sim.tick - d.t < CHRONICLE.battleWindowS * S && ((d.owner === e.owner && d.killer === by) || (d.owner === by && d.killer === e.owner)));
    const key = `${Math.min(by, e.owner)}-${Math.max(by, e.owner)}`;
    const on = this.battles.get(key);
    if (on && sim.tick - on.t < CHRONICLE.battleWindowS * S) {
      // a mesma batalha segue: a conta cresce e, se o outro lado também perde, não é mais massacre
      on.f.n = (on.f.n ?? 0) + 1;
      on.t = sim.tick;
      if (e.owner === on.f.s) delete on.f.v;
      return;
    }
    if (pair.length < CHRONICLE.battleLosses || !this.spaced(`battle${key}`, CHRONICLE.battleGapS)) return;
    const mine = pair.filter((d) => d.owner === by).length;
    this.add('battle', by, { o: e.owner, n: pair.length, ...(mine * 4 > pair.length ? {} : { v: 'rout' }) });
    this.battles.set(key, { f: this.facts.at(-1)!.f, t: sim.tick });
  }

  /** Crise que começa e, se durou, a volta ao normal. */
  private crisis(s: Slot, key: 'fuel' | 'hunger' | 'dark' | 'broke' | 'unrest', on: boolean, v?: string): void {
    const m = this.mood.get(s) ?? {};
    this.mood.set(s, m);
    // no começo todo país ainda está montando a rede e o estoque: não é crise
    if (!!m[key] === on || this.sim.players[s]?.defeated || (on && this.sim.tick < 300 * S)) return;
    const { tick } = this.sim;
    if (on) {
      const kind = ({ fuel: 'fuel_out', hunger: 'hunger', dark: 'blackout', broke: 'broke', unrest: 'unrest' } as const)[key];
      m[key] = true;
      (m.since ??= {})[key] = tick;
      if (this.spaced(`${kind}${s}`, 420)) this.add(kind, s, v ? { v } : {});
      else delete m.since[key];
      return;
    }
    m[key] = false;
    const since = m.since?.[key];
    if (since === undefined) return;
    delete m.since![key];
    const back = ({ fuel: 'fuel_back', dark: 'power_back', unrest: 'recovery', hunger: null, broke: null } as const)[key];
    if (back && tick - since > 60 * S) this.add(back, s);
  }

  /** A cada 5 s: gente, caixa, comida e luz de cada país. */
  private people(): void {
    const { sim } = this;
    for (const [id, l] of this.logs) {
      if (!l.close || sim.tick - l.close.t < 40 * S) continue;
      const { n } = l.close;
      delete l.close;
      if (sim.entities.get(id)) this.feat(id, l, { k: 'brink', n });
    }
    if (sim.tick < 180 * S) return;
    for (const p of sim.players) {
      if (p.defeated || sim.isSandbox(p.slot)) continue;
      const n = sim.national;
      this.crisis(p.slot, 'hunger', p.hungry);
      if (n) {
        const fund = n.worksFundUsd(p.slot);
        const m = this.mood.get(p.slot);
        // com folga para voltar: não fica entrando e saindo da crise no mesmo minuto
        this.crisis(p.slot, 'broke', m?.broke ? fund < 5e7 : fund <= 1e6);
        const a = n.approval?.(p.slot) ?? 50;
        this.crisis(p.slot, 'unrest', m?.unrest ? a < 50 : a < 30);
      }
      const m = this.mood.get(p.slot) ?? {};
      this.mood.set(p.slot, m);
      if (m.dark && !sim.buildings.some((b) => b.owner === p.slot && b.status === 'no_power')) this.crisis(p.slot, 'dark', false);
      const step = GROWTH_STEPS.filter((g) => p.citizens >= g).at(-1) ?? 0;
      if (step > (m.grown ?? 0)) {
        m.grown = step;
        if (this.once(`grown${step}`)) this.add('growth', p.slot, { n: step }, 3 + GROWTH_STEPS.indexOf(step));
      }
    }
  }

  /** Virada de 1914 para 1939: os países já trocaram. */
  turned(): void {
    for (const p of this.sim.players) if (!p.defeated) return this.add('turn', p.slot);
  }

  // ------------------------------------------------------------- tropas

  private log(id: EntityId, s: Slot, t: string): Log {
    let l = this.logs.get(id);
    if (!l) this.logs.set(id, (l = { s, t, born: this.day, kills: 0, feats: [] }));
    return l;
  }

  /** Um abate de uma tropa: só o que é raro vira história. */
  private unitKill(u: Unit, victim: { type: string; kind: string; owner: Slot }): void {
    const { sim } = this;
    if (NO_LEGEND.has(u.type) || u.hp <= 0 || !sim.entities.get(u.id)) return;
    const l = this.log(u.id, u.owner, u.type);
    l.kills++;
    if (victim.kind === 'unit' && GIANTS.has(victim.type) && !GIANTS.has(u.type)) this.feat(u.id, l, { k: 'giant', x: victim.type });
    const naval = !!UNITS[u.type].naval;
    let foes = 0;
    let friends = 0;
    for (const o of sim.units) {
      if (o.hp <= 0 || !UNITS[o.type].weapon.damage || !near(o.pos, u.pos, naval ? 26 : 16)) continue;
      if (o.owner === u.owner) friends++;
      else if (sim.hostile(u.owner, o.owner)) foes++;
    }
    if (foes >= 4 && foes >= 3 * friends) this.feat(u.id, l, { k: 'outnumbered', n: foes });
    else if (friends <= 1) {
      const fallen = this.deaths.filter((d) => d.unit && d.owner === u.owner && near(d.pos, u.pos, 22)).length;
      if (fallen >= 4) this.feat(u.id, l, { k: 'last', n: fallen });
    }
    const left = u.hp / u.maxHp;
    if (left < 0.2 && l.kills >= 3) l.close = { n: Math.min(l.close?.n ?? 100, Math.max(1, Math.round(left * 100))), t: sim.tick };
    if (l.kills === 10) this.feat(u.id, l, { k: 'ace', n: 10 });
    const known = this.legends.find((x) => x.id === u.id);
    if (known) {
      known.kills = l.kills;
      if (l.kills % 5 === 0) this.dirty.add(known);
    }
  }

  /** Quem estava mais perto da capital ou da cidade tomada: a infantaria primeiro. */
  private hero(s: Slot, pos: Vec2, f: Omit<Feat, 'day'>): void {
    let best: Unit | null = null;
    let bestD = 26 * 26;
    for (const u of this.sim.units) {
      if (u.owner !== s || u.hp <= 0 || NO_LEGEND.has(u.type)) continue;
      const d = ((u.pos.x - pos.x) ** 2 + (u.pos.y - pos.y) ** 2) * (UNITS[u.type].armor === 'vehicle' ? 1.6 : 1);
      if (d < bestD) [best, bestD] = [u, d];
    }
    if (best) this.feat(best.id, this.log(best.id, s, best.type), f);
  }

  private airKill(owner: Slot, victim: Slot, missionId: number, targetId: number): void {
    const { air } = this.sim;
    const mission = air.missions.find((m) => m.id === missionId);
    // a missão do zepelim ainda está na lista no tick em que ele cai
    const down = air.missions.find((m) => m.id === targetId);
    const zeppelin = !!down && down.result?.text === AIRSHIP_DOWN;
    if (!zeppelin && this.once('air')) this.add('first_air', owner, { o: victim });
    const base = mission && this.sim.entities.get(mission.baseId);
    if (!base || base.kind !== 'building') return;
    const l = this.log(base.id, owner, base.type);
    l.kills++;
    if (zeppelin) this.feat(base.id, l, { k: 'zeppelin' });
    else if (l.kills === 3) this.feat(base.id, l, { k: 'air', n: 3 });
    const known = this.legends.find((x) => x.id === base.id);
    if (known) {
      known.kills = l.kills;
      this.dirty.add(known);
    }
  }

  private raidOver(missionId: number): void {
    const m = this.sim.air.missions.find((x) => x.id === missionId);
    const base = m && this.sim.entities.get(m.baseId);
    if (!m || !base || base.kind !== 'building' || m.kind !== 'strike' || !m.result?.destroyed || !m.aircraft.length) return;
    const l = this.log(base.id, m.owner, base.type);
    if (m.targetType && !l.feats.some((f) => f.k === 'raid')) this.feat(base.id, l, { k: 'raid', x: m.targetType });
  }

  private feat(id: EntityId, l: Log, f: Omit<Feat, 'day'>): void {
    // o mesmo feito não se repete na ficha: vale o maior número
    const same = l.feats.find((x) => x.k === f.k && (f.k === 'outnumbered' || f.k === 'last' || f.k === 'brink' || x.x === f.x));
    if (same) {
      if (f.n === undefined || same.n === undefined || (f.k === 'brink' ? f.n >= same.n : f.n <= same.n)) return;
      same.n = f.n;
      same.day = this.day;
    } else {
      if (l.feats.length >= CHRONICLE.featsPerLegend) return;
      l.feats.push({ ...f, day: this.day });
    }
    const known = this.legends.find((x) => x.id === id);
    if (known) {
      known.kills = l.kills;
      known.feats = l.feats;
      this.dirty.add(known);
      return;
    }
    // tomar uma capital ou uma cidade já basta; nos outros, é preciso ter lutado um pouco antes
    if (!l.feats.some((x) => x.k === 'capital' || x.k === 'city' || x.k === 'giant' || x.k === 'zeppelin') && l.kills < 3) return;
    const mine = this.legends.filter((x) => x.s === l.s);
    if (mine.length >= CHRONICLE.legendsPerNation) return;
    const used = new Set(mine.filter((x) => x.t === l.t).map((x) => x.no));
    let no = 1 + Math.floor(this.rand() * 9);
    while (used.has(no)) no++;
    const born: Legend = { id, s: l.s, c: this.country(l.s), no, t: l.t, born: l.born, kills: l.kills, feats: l.feats, ...(this.war ? { e: this.war } : {}) };
    this.legends.push(born);
    this.dirty.add(born);
    this.add('legend', l.s, { u: { no, t: l.t }, v: f.k, ...(f.x ? { x: f.x } : {}), ...(f.n ? { n: f.n } : {}) });
  }

  // ------------------------------------------------------------- jornal

  /** O fato como os outros o leem: sem números nem o prédio atingido (só o que a manchete diz). */
  private static open(f: Fact): Fact {
    if (f.own) return f;
    const out = { ...f };
    delete out.n;
    if (f.k === 'raid') delete out.x;
    return out;
  }

  private publish(): ChronicleOut['news'] {
    const { tick } = this.sim;
    const gap = CHRONICLE.gapS * S;
    const out: ChronicleOut['news'] = [];
    this.pending = this.pending.filter((p) => p.dead >= tick);
    const take = (ok: (p: Pending) => boolean): Fact | null => {
      const best = this.pending.filter((p) => p.due <= tick && ok(p)).sort((a, b) => b.w - a.w || a.f.id - b.f.id)[0];
      if (!best) return null;
      this.pending = this.pending.filter((p) => p !== best);
      this.sent.push(best.f.id);
      return Chronicle.open(best.f);
    };
    if (tick - this.lastPublic >= gap) {
      const f = take((p) => !p.f.own);
      if (f) {
        this.lastPublic = tick;
        out.push({ to: 'all', fact: f });
      }
    }
    for (const p of this.sim.players) {
      if (tick - Math.max(this.lastPublic, this.lastOwn.get(p.slot) ?? -Infinity) < gap / 2) continue;
      const f = take((q) => !!q.f.own && q.f.s === p.slot);
      if (!f) continue;
      this.lastOwn.set(p.slot, tick);
      out.push({ to: p.slot, fact: f });
    }
    return out;
  }

  /** Arquivo do jornal de um jogador: o que já saiu para ele (reconexão e retomada). */
  archiveFor(slot: Slot): Fact[] {
    const sent = new Set(this.sent);
    return this.facts.filter(({ f }) => sent.has(f.id) && (!f.own || f.s === slot)).map(({ f }) => Chronicle.open(f)).slice(-40);
  }

  legendsOf(slot: Slot): Legend[] {
    return this.legends.filter((l) => l.s === slot);
  }

  /** Edição do fim: os fatos de mais peso, na ordem em que aconteceram, com os segredos de todos. */
  final(): MatchChronicle {
    const per = new Map<string, number>();
    const pick = [...this.facts]
      .sort((a, b) => b.w - a.w || b.f.id - a.f.id)
      .filter(({ f, w }) => {
        const n = (per.get(f.k) ?? 0) + 1;
        per.set(f.k, n);
        return n <= (w >= 10 ? 5 : f.k === 'build' ? 3 : 2);
      })
      .slice(0, CHRONICLE.finalFacts)
      .map(({ f }) => f)
      .sort((a, b) => a.id - b.id);
    return { facts: pick, legends: this.legends };
  }

  // ------------------------------------------------------------- salvamento

  toSave(): ChronicleSave {
    return {
      nextId: this.nextId,
      rng: this.rng,
      facts: this.facts,
      pending: this.pending,
      sent: this.sent,
      lastPublic: Number.isFinite(this.lastPublic) ? this.lastPublic : -1e9,
      lastOwn: [...this.lastOwn],
      seen: [...this.seen],
      gaps: [...this.gaps],
      mood: [...this.mood],
      logs: [...this.logs],
      legends: this.legends,
      portRaid: [...this.portRaid],
    };
  }

  static load(sim: Simulation, saved: ChronicleSave): Chronicle {
    const s = JSON.parse(JSON.stringify(saved)) as ChronicleSave;
    const c = new Chronicle(sim, s.rng);
    c.nextId = s.nextId;
    c.facts = s.facts;
    c.pending = s.pending;
    c.sent = s.sent;
    c.lastPublic = s.lastPublic;
    c.lastOwn = new Map(s.lastOwn);
    c.seen = new Set(s.seen);
    c.gaps = new Map(s.gaps);
    c.mood = new Map(s.mood);
    c.logs = new Map(s.logs);
    c.legends = s.legends;
    c.portRaid = new Map(s.portRaid);
    // a ficha e o registro da mesma tropa dividem os feitos
    for (const l of c.legends) {
      const log = c.logs.get(l.id);
      if (log) log.feats = l.feats;
    }
    return c;
  }
}
