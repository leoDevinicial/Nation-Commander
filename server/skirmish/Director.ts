/**
 * Diretor da Batalha Rápida (27/12, `docs/BATALHA_RAPIDA.md`): monta o cenário, solta as ondas, entrega os reforços
 * e abre o contra-ataque. Só usa a simulação pelas portas normais (tropas, ordens, missão aérea); o jogador não manda
 * nada novo ao servidor, então não há mensagem a validar.
 */
import { BUILDINGS, TICK_RATE, Terrain, type BuildingType, type UnitType } from '../../shared/sim/config.ts';
import type { NationalSimulation } from '../../shared/strategic/NationalSimulation.ts';
import { TECHNOLOGIES, TECH_IDS } from '../../shared/strategic/technologies.ts';
import type { Simulation } from '../../shared/sim/Simulation.ts';
import type { Building, EntityId, Slot, Unit, Vec2 } from '../../shared/sim/types.ts';
import type { TutorialFact } from '../../shared/tutorial/script.ts';
import { OPENING } from '../../shared/skirmish/opening.ts';
import { Opening } from './Opening.ts';
import { SKIRMISH as S, SKIRMISH_TEXT as T, type Force, type SkirmishPhase, type SkirmishView } from '../../shared/skirmish/script.ts';

const EVAL_TICKS = TICK_RATE / 2;
/** De quantos em quantos segundos as tropas da onda que pararam voltam a avançar. */
const NUDGE_S = 3;
/** Estoque que nunca falta: a batalha é sobre as tropas, não sobre a economia. */
const FLOOR = { food: 500, wood: 500, stone: 500, supplies: 600, iron: 600, oil: 600, coal: 200 } as const;
/** Quanto tempo o aviso de reforço fica na tela (s). */
const NEWS_S = 7;

export class SkirmishDirector {
  phase: SkirmishPhase = 'hold';
  /** Ondas já soltas. */
  private wave = 0;
  private waveIds: EntityId[] = [];
  /** Tropas de ondas que demoraram demais: seguem avançando depois que a batalha anda. */
  private stragglers: EntityId[] = [];
  private waveAt = 0;
  private nextAt = S.firstWaveAt * TICK_RATE;
  private outpostIds: EntityId[] = [];
  private rescued = false;
  private thinSince = -1;
  private sorties = 0;
  private sortieAt = 0;
  private news: { text: string; until: number } | null = null;
  private camera: Vec2 | null = null;
  private lastSent = '';
  /** Abertura jogável de quem nunca jogou (29/12); null na Batalha Rápida comum e depois que ela termina. */
  private opening: Opening | null = null;

  constructor(
    readonly sim: Simulation,
    private readonly national: NationalSimulation,
    readonly human: Slot,
    readonly enemy: Slot,
    private readonly send: (view: SkirmishView) => void,
    opening = false,
  ) {
    if (opening) this.opening = new Opening(this);
  }

  /** Pedido da tela na abertura (cena vista, mapa movido, continuar); fora dela, nada. */
  input(msg: { fact?: TutorialFact; skip?: 'step' | 'chapter' }): void {
    this.opening?.input(msg);
  }

  setup(): void {
    const { sim, national, human, enemy } = this;
    national.diplomacy.discover(human, enemy, 'contato', national.day, undefined, true);
    national.diplomacy.discover(enemy, human, 'contato', national.day, undefined, true);
    sim.setMet(human, enemy);
    if (national.declareWar(human, enemy) === null) sim.setWar(human, enemy, true);
    sim.setWar(human, enemy, true);
    for (const slot of [human, enemy]) {
      sim.players[slot]!.era = S.era as (typeof sim.players)[number]['era'];
      const done = national.nation(slot)?.research.done;
      // o arsenal da época inteiro, para os quartéis e a fábrica já treinarem de tudo
      if (done) for (const t of TECH_IDS) if (!done.includes(t) && t !== 'nuclear_weapons' && (TECHNOLOGIES[t].minEra ?? 1) <= S.era) done.push(t);
    }
    // o explorador de cada lado sai de cena: aqui só há tropa de combate
    for (const u of [...sim.units]) sim.entities.delete(u.id);

    const hq = sim.hqOf(human)!;
    this.street(human);
    for (const type of ['barracks', 'factory', 'airbase', 'residential', 'residential', 'house', 'house', 'house', 'farm', 'oil_tank'] as BuildingType[]) this.place(human, type, hq, 2, 16);
    this.towers(human, this.toward(9), 2);
    this.deploy(human, S.army, this.toward(11));

    const foe = sim.hqOf(enemy)!;
    foe.hp = Math.round(foe.maxHp * S.enemyHq);
    this.street(enemy);
    for (const type of ['barracks', 'factory', 'coal_plant', 'residential', 'house', 'house', 'oil_tank'] as BuildingType[]) this.place(enemy, type, foe, 2, 14);
    this.towers(enemy, this.toward(-9), S.garrisonTowers);
    this.deploy(enemy, S.garrison, this.toward(-8));

    this.topUp();
    this.camera = this.toward(14);
    this.opening?.setup();
  }

  /** Um tick (chamado pela sala depois de `sim.step`). */
  tick(): void {
    const { sim } = this;
    if (sim.ended || sim.tick % EVAL_TICKS !== 0) return;
    this.topUp();
    if (this.news && sim.tick >= this.news.until) this.news = null;
    const hq = sim.hqOf(this.human);
    if (hq && !this.rescued && hq.hp < hq.maxHp * S.rescueBelow) {
      this.rescued = true;
      this.arrive(S.rescue, T.news.rescue);
    }
    const late = this.alive(this.stragglers);
    if (late.length) this.press(late);
    if (this.opening) this.open(this.opening);
    else if (this.phase === 'hold') this.hold();
    else this.offensive();
    this.publish();
  }

  view(): SkirmishView {
    const { sim } = this;
    const part = (slot: Slot) => {
      const hq = sim.hqOf(slot);
      return hq ? Math.round((hq.hp / hq.maxHp) * 50) / 50 : 0;
    };
    const live = this.alive(this.waveIds);
    const op = this.opening;
    const at =
      op ? op.text() : this.phase === 'push' ? T.push : this.phase === 'finish' ? T.finish : live.length ? T.wave[this.wave - 1]! : this.wave ? T.rest : T.ready;
    const marks =
      op ? op.marks() : this.phase === 'push' ? [this.outpostPos()] : this.phase === 'finish' ? [sim.hqOf(this.enemy)?.pos].flatMap((p) => (p ? [{ ...p }] : [])) : live.length ? [this.center(live)] : [];
    return {
      phase: this.phase,
      wave: this.wave,
      waves: S.waves.length,
      title: at.title,
      text: at.text,
      news: this.news?.text ?? null,
      health: { own: part(this.human), enemy: part(this.enemy) },
      marks: marks.map((m) => ({ x: Math.round(m.x), y: Math.round(m.y) })),
      camera: this.camera,
      ...(op ? { opening: op.view() } : {}),
    };
  }

  publish(force = false): void {
    const v = this.view();
    const key = JSON.stringify({ ...v, camera: null });
    if (!force && key === this.lastSent) return;
    this.lastSent = key;
    this.send(v);
    this.camera = null;
  }

  /** Abertura: ela conduz; quando o jogador escolhe continuar, a batalha segue da segunda onda. */
  private open(op: Opening): void {
    op.tick();
    if (!op.over) return;
    this.opening = null;
    this.wave = 1;
    this.stragglers = op.leftovers();
    this.nextAt = this.sim.tick + OPENING.restAfter * TICK_RATE;
    this.arrive(S.waves[0]!.reward, T.news.reward);
  }

  // ------------------------------------------------------------ defesa

  private hold(): void {
    const { sim } = this;
    const live = this.alive(this.waveIds);
    if (this.waveIds.length) {
      const late = sim.tick - this.waveAt > S.waveMax * TICK_RATE;
      if (live.length && !late) {
        this.press(live);
        return;
      }
      // a onda caiu: reforço e respiro
      const w = S.waves[this.wave - 1]!;
      this.stragglers = live.map((u) => u.id);
      this.waveIds = [];
      this.nextAt = sim.tick + w.rest * TICK_RATE;
      if (Object.keys(w.reward).length) this.arrive(w.reward, T.news.reward);
      return;
    }
    if (sim.tick < this.nextAt) return;
    if (this.wave >= S.waves.length) return this.openPush();
    const w = S.waves[this.wave++]!;
    this.waveAt = sim.tick;
    this.waveIds = this.deploy(this.enemy, w.force, this.toward(36, w.flank));
    this.press(this.alive(this.waveIds), true);
  }

  /** As tropas da onda avançam para o Centro de Comando; quem parou no caminho retoma. */
  press(units: Unit[], now = false): void {
    const { sim } = this;
    if (!now && sim.tick % (NUDGE_S * TICK_RATE) !== 0) return;
    const idle = units.filter((u) => u.order.kind === 'idle' && u.engageId === null);
    const hq = sim.hqOf(this.human);
    if (!idle.length || !hq) return;
    const near = idle.filter((u) => Math.hypot(u.pos.x - hq.pos.x, u.pos.y - hq.pos.y) < 14);
    if (near.length) sim.applyCommand(this.enemy, { type: 'attack', unitIds: near.map((u) => u.id), targetId: hq.id });
    const far = idle.filter((u) => !near.includes(u));
    const to = this.toward(4);
    if (far.length) sim.applyCommand(this.enemy, { type: 'attack_move', unitIds: far.map((u) => u.id), x: to.x, y: to.y });
  }

  // ------------------------------------------------------------ contra-ataque

  private openPush(): void {
    const { sim, enemy, human } = this;
    this.phase = 'push';
    this.sortieAt = sim.tick + S.sortie.every * TICK_RATE;
    const at = this.outpostPos();
    const towers = this.towers(enemy, at, S.outpostTowers);
    this.outpostIds = [...towers.map((b) => b.id), ...this.deploy(enemy, S.outpost, this.toward(S.outpostAt * this.span() + 3))];
    this.arrive(S.column, T.news.column);
    // os caças da base abrem o caminho: derrubam uma torre do posto
    const base = sim.buildings.find((b) => b.owner === human && b.type === 'airbase');
    if (base && towers.length) {
      sim.air.embarkFighters(base, 4);
      // o reconhecimento já achou o posto: aparece no mapa enquanto os caças atacam
      for (const b of towers) (sim.air.known[human] ??= new Set()).add(b.id);
      sim.air.reveals.push({ owner: human, pos: at, radius: 14, untilTick: sim.tick + 40 * TICK_RATE });
      const planes = sim.air.aircraftAt(base.id).map((a) => a.id);
      sim.air.launchMission(human, base.id, planes.slice(0, 2), 'strike', { buildingId: towers[0]!.id });
      if (towers[1]) sim.air.launchMission(human, base.id, planes.slice(2, 4), 'strike', { buildingId: towers[1].id });
    }
  }

  private offensive(): void {
    const { sim } = this;
    if (this.phase === 'push' && !this.outpostIds.some((id) => (sim.entities.get(id)?.hp ?? 0) > 0)) {
      this.phase = 'finish';
      this.outpostIds = [];
      this.arrive({ tank: 2, infantry: 2 }, T.news.reward);
    }
    const raid = this.alive(this.waveIds);
    if (raid.length) this.press(raid);
    if (sim.tick >= this.sortieAt && this.sorties < S.sortie.max) {
      this.sorties++;
      this.sortieAt = sim.tick + S.sortie.every * TICK_RATE;
      const side = this.sorties % 2 ? 12 : -12;
      const ids = this.deploy(this.enemy, S.sortie.force, this.toward(-14, side));
      this.waveIds = [...raid.map((u) => u.id), ...ids];
      this.press(this.alive(ids), true);
    }
    // o exército acabou no caminho: chega mais uma coluna (a batalha nunca trava no fim)
    const mine = sim.units.filter((u) => u.owner === this.human && u.hp > 0).length;
    if (mine >= S.refillBelow) this.thinSince = -1;
    else if (this.thinSince < 0) this.thinSince = sim.tick;
    else if (sim.tick - this.thinSince >= S.refillAfter * TICK_RATE) {
      this.thinSince = -1;
      this.arrive(S.refill, T.news.reward);
    }
  }

  // ------------------------------------------------------------ ajudantes

  alive(ids: readonly EntityId[]): Unit[] {
    return ids.flatMap((id) => {
      const u = this.sim.entities.get(id);
      return u && u.kind === 'unit' && u.hp > 0 ? [u] : [];
    });
  }

  center(us: readonly Unit[]): Vec2 {
    return { x: us.reduce((s, u) => s + u.pos.x, 0) / us.length, y: us.reduce((s, u) => s + u.pos.y, 0) / us.length };
  }

  /** Tropas próprias que chegam por trás da base e o aviso na tela. */
  arrive(force: Force, text: string = T.news.reward): void {
    const ids = this.deploy(this.human, force, this.toward(5));
    const to = this.toward(11);
    this.sim.applyCommand(this.human, { type: 'attack_move', unitIds: ids, x: to.x, y: to.y });
    this.news = { text, until: this.sim.tick + NEWS_S * TICK_RATE };
  }

  /** Distância entre as bases, em células. */
  private span(): number {
    const [a, b] = this.sim.map.spawns;
    return Math.hypot(b!.cx - a!.cx, b!.cy - a!.cy);
  }

  /** Ponto na linha entre as bases, a `cells` do jogador (negativo: a partir da base inimiga), com desvio lateral. */
  toward(cells: number, side = 0): Vec2 {
    const { map } = this.sim;
    const a = map.spawns[this.human]!;
    const b = map.spawns[this.enemy]!;
    const d = this.span();
    const k = cells >= 0 ? cells : d + cells;
    const ux = (b.cx - a.cx) / d;
    const uy = (b.cy - a.cy) / d;
    return { x: (a.cx + 0.5 + ux * k - uy * side) * map.cellSize, y: (a.cy + 0.5 + uy * k + ux * side) * map.cellSize };
  }

  private outpostPos(): Vec2 {
    return this.toward(S.outpostAt * this.span());
  }

  /** Põe as tropas em volta de um ponto, só em chão livre. */
  deploy(owner: Slot, force: Force, at: Vec2): EntityId[] {
    const { sim } = this;
    const { grid } = sim;
    const c = grid.worldToCell(at);
    const spots: Vec2[] = [];
    const list = (Object.entries(force) as [UnitType, number][]).flatMap(([t, n]) => Array.from({ length: n }, () => t));
    for (let r = 0; r <= 14 && spots.length < list.length; r++)
      for (let dy = -r; dy <= r && spots.length < list.length; dy++)
        for (let dx = -r; dx <= r && spots.length < list.length; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const cell = { cx: c.cx + dx, cy: c.cy + dy };
          if (!sim.footprintFree(cell, 1)) continue;
          const p = grid.cellCenter(cell);
          if (sim.units.some((u) => Math.hypot(u.pos.x - p.x, u.pos.y - p.y) < 1.6)) continue;
          spots.push(p);
        }
    const facing = this.toward(owner === this.human ? this.span() : 0);
    return list.slice(0, spots.length).map((t, i) => {
      const u = sim.addUnit(t, owner, spots[i]!);
      u.facing = Math.atan2(facing.y - u.pos.y, facing.x - u.pos.x);
      return u.id;
    });
  }

  private towers(owner: Slot, at: Vec2, n: number): Building[] {
    const { sim } = this;
    const c = sim.grid.worldToCell(at);
    const out: Building[] = [];
    // uma de cada lado do caminho, para a passagem ficar no meio
    for (let i = 0; i < n; i++) {
      const want = { cx: c.cx + (i % 2 ? 4 : -4), cy: c.cy + (i % 2 ? -4 : 4) };
      const cell = this.free('tower', want, 0, 5);
      if (cell) out.push(sim.addBuilding('tower', owner, cell, 1));
    }
    return out;
  }

  private free(type: BuildingType, near: { cx: number; cy: number }, min: number, max: number, byRoad = false): { cx: number; cy: number } | null {
    const { sim } = this;
    const size = BUILDINGS[type].size;
    const W = sim.map.width;
    const road = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < sim.map.height && sim.map.terrain[y * W + x] === Terrain.Road;
    for (let r = min; r <= max; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const cell = { cx: near.cx + dx, cy: near.cy + dy };
          if (!sim.footprintFree(cell, size)) continue;
          if (byRoad) {
            let touches = false;
            for (let k = 0; k < size && !touches; k++)
              touches = road(cell.cx + k, cell.cy - 1) || road(cell.cx + k, cell.cy + size) || road(cell.cx - 1, cell.cy + k) || road(cell.cx + size, cell.cy + k);
            if (!touches) continue;
          }
          return cell;
        }
    return null;
  }

  private place(owner: Slot, type: BuildingType, near: Building, min: number, max: number): void {
    const cell = this.free(type, near.cell, min, max, true) ?? this.free(type, near.cell, min, max);
    if (cell) this.sim.addBuilding(type, owner, cell, 1);
  }

  /** Ruas da base: uma cruz a partir do Centro de Comando, por onde os prédios se alinham. */
  private street(owner: Slot): void {
    const { sim } = this;
    const { cx, cy } = sim.map.spawns[owner]!;
    const W = sim.map.width;
    const cells: number[] = [];
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const)
      for (let k = 2; k <= 13; k++) {
        const c = { cx: cx + dx * k, cy: cy + dy * k };
        if (!sim.footprintFree(c, 1)) break;
        cells.push(c.cy * W + c.cx);
      }
    for (const i of cells) {
      const prev = sim.map.terrain[i]!;
      sim.map.terrain[i] = Terrain.Road;
      sim.grid.terrain[i] = Terrain.Road;
      sim.roads.push({ i, owner, ...(prev === Terrain.Fertile ? { prev } : {}) });
    }
  }

  private topUp(): void {
    const { sim, national, human } = this;
    const p = sim.players[human]!;
    const grant: Partial<Record<keyof typeof FLOOR, number>> = {};
    for (const [r, min] of Object.entries(FLOOR) as [keyof typeof FLOOR, number][]) {
      const have = (p.resources as Record<string, number>)[r] ?? 0;
      if (have < min) grant[r] = min - have;
    }
    if (Object.keys(grant).length) sim.grantResources(human, grant);
    if (p.recruits < 6) p.recruits = 6;
    const pop = sim.population(human);
    if (pop.idle < 4 && pop.total < pop.cap) p.citizens += Math.min(4 - pop.idle, pop.cap - pop.total);
    const n = national.nation(human);
    if (n && n.works.fundUsd < n.dayUsd * 200) n.works.fundUsd = n.dayUsd * 200;
  }
}
