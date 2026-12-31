import * as THREE from 'three';
import { BUILDINGS, sizeOf, TERRAIN, type BuildingType, type ResourceType, type Terrain } from '../../../shared/sim/config.ts';
import { findPath } from '../../../shared/sim/pathfinding/AStar.ts';
import { Grid } from '../../../shared/sim/pathfinding/Grid.ts';
import type { BuildingSnapshot } from '../../../shared/sim/snapshot.ts';
import { accentMaterial, unitGlassMaterial, walkerPartMaterial } from './materials.ts';
import { epochArmyOf, withArmy } from './models/epochSoldier.ts';
import { civilianMotion, disposeSoldierMotion, recruitMotion, type CivilDress } from './models/soldiers.ts';
import { newWalkerState, WalkerBatch, type WalkerState } from './walkers.ts';

/**
 * Cidadãos no mapa. A simulação conta a população (trabalhadores por edifício e ociosos) e decide
 * a alocação; esta camada a torna visível, um civil por cidadão real, sempre no mesmo número do
 * contador:
 * - quem ganha um posto caminha até o edifício e entra (some enquanto trabalha lá dentro);
 * - quem perde o posto sai pela porta e vira ocioso; ociosos ficam perto do QG e das casas, ou no
 *   ponto para onde o jogador os mandou;
 * - cada civil tem identidade própria: o mesmo boneco que o jogador selecionou é o que caminha
 *   para o trabalho quando a ordem é aceita (ou o ocioso mais próximo, quando a simulação aloca
 *   sozinha);
 * - construtores (01/11) caminham até a obra e trabalham em volta dela, mudando de ponto de tempos em tempos;
 * - recrutas da reserva treinam junto ao quartel (não são selecionáveis).
 * Ociosos e quem está a caminho podem ser selecionados; a ordem de trabalho vai para a simulação
 * (`assign_workers`), o passeio até um ponto é só visual.
 */

export type CitizenJobKind = 'gather' | 'staff' | 'build' | 'idle' | 'recruit';

export interface CitizenJob {
  /** Chave estável: o mesmo cidadão continua no mesmo posto entre snapshots. */
  key: string;
  kind: CitizenJobKind;
  buildingId: number | null;
  resource: ResourceType | null;
}

/**
 * Lista de postos a partir do estado real: um por trabalhador, um por cidadão ocioso e um por
 * recruta da reserva (que treina junto ao quartel).
 */
export function citizenRoster(own: readonly BuildingSnapshot[], idle: number, recruits = 0): CitizenJob[] {
  const jobs: CitizenJob[] = [];
  // plataforma no mar (3.6.0): a turma embarca no Porto, então é até ele que os cidadãos andam
  const port = own.find((b) => b.type === 'port' && b.progress >= 1);
  for (const b of own) {
    if (BUILDINGS[b.type].offshore) {
      const crew = b.progress < 1 ? (b.builders ?? 0) : (b.workers ?? 0) + (b.repairers ?? 0);
      if (port) for (let i = 0; i < crew; i++) jobs.push({ key: `sea${b.id}:${i}`, kind: 'staff', buildingId: port.id, resource: null });
      continue;
    }
    const n = b.progress >= 1 ? (b.workers ?? 0) : 0;
    const gather = BUILDINGS[b.type].gather;
    for (let i = 0; i < n; i++) {
      jobs.push({ key: `b${b.id}:${i}`, kind: gather ? 'gather' : 'staff', buildingId: b.id, resource: gather ? gather.resource : null });
    }
    const builders = b.progress < 1 ? (b.builders ?? 0) : 0;
    for (let i = 0; i < builders; i++) jobs.push({ key: `bb${b.id}:${i}`, kind: 'build', buildingId: b.id, resource: null });
    // reparo (05/12): trabalham do lado de fora, como na obra
    const repairers = b.progress >= 1 ? (b.repairers ?? 0) : 0;
    for (let i = 0; i < repairers; i++) jobs.push({ key: `rp${b.id}:${i}`, kind: 'build', buildingId: b.id, resource: null });
  }
  for (let i = 0; i < Math.max(0, idle); i++) jobs.push({ key: `idle:${i}`, kind: 'idle', buildingId: null, resource: null });
  const barracks = own.filter((b) => b.type === 'barracks' && b.progress >= 1);
  for (let i = 0; i < Math.max(0, recruits); i++) {
    const at = barracks.length ? barracks[i % barracks.length]!.id : null;
    jobs.push({ key: `rec:${i}`, kind: 'recruit', buildingId: at, resource: null });
  }
  return jobs;
}

const HOMES: ReadonlySet<BuildingType> = new Set(['hq', 'house', 'residential']);
const SPEED = 1.5;
const MAX = 220;
/** Quanto tempo (s) uma ordem de trabalho espera a confirmação da simulação. */
const HANDOFF_SECONDS = 6;

export interface CitizenAgent {
  readonly id: number;
  job: CitizenJob;
  pos: THREE.Vector2;
  path: THREE.Vector2[];
  /** Espera parado (à toa). */
  wait: number;
  heading: number;
  /** Recruta: rumo do seu lugar na formação (de frente para o quartel). */
  formationHeading?: number;
  phase: number;
  /** Dentro do edifício onde trabalha (não é desenhado). */
  inside: boolean;
  /** Ponto para onde o jogador mandou o ocioso (passeia em volta dele). */
  hold: THREE.Vector2 | null;
  /** Pose articulada (passada, braços, cabeça; 13/12). */
  walk: WalkerState;
}

/** Lugar na formação dos recrutas: posição no mundo e o rumo (de frente para o quartel). */
export interface FormationSlot {
  pos: THREE.Vector2;
  heading: number;
}

/** Recrutas em forma por quartel (8 fileiras de 5); passando disso, os lugares se repetem. */
const FORMATION_MAX = 40;
/** Fila de crise diante da prefeitura: quantos cabem e a distância entre eles. */
const QUEUE = { max: 12, step: 0.36 };
const FORMATION_COLS = 5;

/**
 * Lugares da formação dos recrutas em volta de um quartel (14/12). A formação vai para o lado com mais chão livre
 * (em empate, a frente, +y, como antes). Cada coluna da fileira para no primeiro lugar bloqueado: ninguém fica em
 * cima nem atrás de outro prédio. Se faltar lugar, segue no próximo lado mais livre. `free(cx, cy)` diz se a célula
 * está livre (sem prédio e passável).
 */
export function formationSlots(site: { cx: number; cy: number; size: number; x: number; y: number }, cs: number, free: (cx: number, cy: number) => boolean, max = FORMATION_MAX): FormationSlot[] {
  const half = (site.size * cs) / 2;
  // a pessoa ocupa ~0,6: o lugar e os quatro cantos em volta dele precisam estar em célula livre
  const ok = (x: number, y: number): boolean => {
    for (const [ox, oy] of [
      [0, 0],
      [-0.3, -0.3],
      [0.3, -0.3],
      [-0.3, 0.3],
      [0.3, 0.3],
    ] as const)
      if (!free(Math.floor((x + ox) / cs), Math.floor((y + oy) / cs))) return false;
    return true;
  };
  const sides: [number, number][] = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];
  const bySide = sides.map(([nx, ny]) => {
    const out: FormationSlot[] = [];
    const heading = Math.atan2(-ny, -nx);
    const rows = Math.ceil(max / FORMATION_COLS);
    for (let col = 0; col < FORMATION_COLS; col++) {
      const along = (col - (FORMATION_COLS - 1) / 2) * 0.62;
      for (let row = 0; row < rows; row++) {
        const out_ = half + 0.9 + row * 0.7;
        const x = site.x + nx * out_ - ny * along;
        const y = site.y + ny * out_ + nx * along;
        if (!ok(x, y)) break;
        out.push({ pos: new THREE.Vector2(x, y), heading, row, col } as FormationSlot & { row: number; col: number });
      }
    }
    // ordem de fileira (a da frente primeiro), da esquerda para a direita
    (out as (FormationSlot & { row: number; col: number })[]).sort((a, b) => a.row - b.row || a.col - b.col);
    return out;
  });
  const order = [0, 1, 2, 3].sort((a, b) => bySide[b]!.length - bySide[a]!.length || a - b);
  const slots: FormationSlot[] = [];
  for (const i of order) for (const s of bySide[i]!) if (slots.length < max) slots.push({ pos: s.pos, heading: s.heading });
  // cercado por todos os lados: um lugar na porta, para ninguém sumir
  if (!slots.length) slots.push({ pos: new THREE.Vector2(site.x, site.y + half + 0.6), heading: -Math.PI / 2 });
  return slots;
}

interface Site {
  id: number;
  type: BuildingType;
  cx: number;
  cy: number;
  size: number;
  x: number;
  y: number;
  done: boolean;
}

const NO_LOTS: ReadonlySet<number> = new Set();
/** Tempo por quadro para refazer caminhos depois de uma obra (ms); pelo menos um cidadão por quadro. */
const REROUTE_MS = 1;

function lotsHash(lots: ReadonlySet<number>): number {
  let h = 0;
  for (const c of lots) h = (h + Math.imul(c + 1, 2654435761)) | 0;
  return h;
}

const isWorker = (j: CitizenJob) => j.kind === 'gather' || j.kind === 'staff' || j.kind === 'build';
/** Trabalha dentro do edifício (some do mapa); o construtor fica do lado de fora, na obra. */
const goesInside = (j: CitizenJob) => j.kind === 'gather' || j.kind === 'staff';

export class CitizenLayer {
  readonly group = new THREE.Group();
  /** Civis articulados (13/12): andar solto, braços balançando. */
  private readonly civil: WalkerBatch;
  /** Recrutas: o fuzileiro da infantaria, com o andar da tropa. */
  private readonly drill: WalkerBatch;
  private readonly motions: ReturnType<typeof civilianMotion>[];
  /** Anel de seleção sob os civis selecionados. */
  private readonly rings: THREE.InstancedMesh;
  private readonly ringGeo = new THREE.RingGeometry(0.34, 0.46, 20).rotateX(-Math.PI / 2);
  private readonly ringMat = new THREE.MeshBasicMaterial({ color: '#8fe0a4', transparent: true, opacity: 0.9, depthWrite: false });
  private nextId = 1;
  /** Civis com posto de trabalho (chave do posto → civil). */
  private workers = new Map<string, CitizenAgent>();
  private idle: CitizenAgent[] = [];
  private recruits = new Map<string, CitizenAgent>();
  /** Civis selecionados pelo jogador. */
  readonly selected = new Set<number>();
  /** Ordens de trabalho enviadas: civil → edifício, até a simulação confirmar. */
  private handoffs = new Map<number, { buildingId: number; until: number }>();
  private sites = new Map<number, Site>();
  private grid: Grid;
  /** Pedaço de terra de cada célula (23/11): cidadão não atravessa o mar a pé. */
  private readonly land: Int32Array;
  private gridKey = '';
  private readonly m = new THREE.Matrix4();
  private time = 0;

  constructor(
    private readonly map: { width: number; height: number; cellSize: number; terrain: Terrain[] },
    owner: number,
    private readonly heightAt: (x: number, z: number) => number,
    /** Roupa dos civis no mapa Deserto, pela tradição da nação (2.0.3); fora dele, o macacão de sempre. */
    dress: CivilDress | null = null,
  ) {
    this.motions = [civilianMotion(dress), withArmy(epochArmyOf(owner), recruitMotion)];
    const mats = { body: walkerPartMaterial(), accent: accentMaterial(owner), glass: unitGlassMaterial() };
    this.civil = new WalkerBatch(this.motions[0]!, mats, MAX, 'civil');
    this.drill = new WalkerBatch(this.motions[1]!, mats, MAX, 'drill');
    this.group.add(this.civil.group, this.drill.group);
    this.rings = new THREE.InstancedMesh(this.ringGeo, this.ringMat, MAX);
    this.rings.count = 0;
    this.rings.frustumCulled = false;
    this.group.add(this.rings);
    this.grid = new Grid(map.width, map.height, map.cellSize, map.terrain);
    this.land = landComponents(map.width, map.height, map.terrain);
  }

  /** Pedaço de terra (ilha ou continente) da posição; -1 na água. */
  private landAt(x: number, y: number): number {
    const cs = this.map.cellSize;
    const cx = Math.min(this.map.width - 1, Math.max(0, Math.floor(x / cs)));
    const cy = Math.min(this.map.height - 1, Math.max(0, Math.floor(y / cs)));
    return this.land[cy * this.map.width + cx] ?? -1;
  }

  /** Mesma ilha (ou algum dos dois na água/borda, onde não dá para saber). */
  private sameLand(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
    const la = this.landAt(a.x, a.y);
    const lb = this.landAt(b.x, b.y);
    return la < 0 || lb < 0 || la === lb;
  }

  /** Todos os civis (sem os recrutas). */
  private *civilians(): Generator<CitizenAgent> {
    yield* this.workers.values();
    yield* this.idle;
  }

  /** Atualiza os postos com o snapshot, mantendo cada civil e movendo quem mudou de posto. */
  sync(allBuildings: readonly BuildingSnapshot[], own: readonly BuildingSnapshot[], idle: number, recruits = 0, lots: ReadonlySet<number> = NO_LOTS): void {
    const cs = this.map.cellSize;
    this.sites.clear();
    for (const b of own) {
      const size = sizeOf(b);
      this.sites.set(b.id, { id: b.id, type: b.type, cx: b.cx, cy: b.cy, size, x: (b.cx + size / 2) * cs, y: (b.cy + size / 2) * cs, done: b.progress >= 1 });
    }
    // grade de caminhos com os prédios como obstáculos (refeita só quando o conjunto muda)
    // 14/12: os lotes do zoneamento (casas, comércio, indústria) também são obstáculo
    const key = `${allBuildings.map((b) => b.id).join(',')}|${lots.size}:${lotsHash(lots)}`;
    if (key !== this.gridKey) {
      this.gridKey = key;
      this.grid = new Grid(this.map.width, this.map.height, cs, this.map.terrain);
      for (const b of allBuildings) this.grid.setOccupied({ cx: b.cx, cy: b.cy }, sizeOf(b), b.id);
      const lotSet = new Set(lots);
      this.grid.blocker = (cx, cy) => lotSet.has(cy * this.map.width + cx);
      this.formations.clear();
      this.queues.clear();
      this.rerouteAll();
    }
    const jobs = citizenRoster(own, idle, recruits);
    const workerJobs = jobs.filter(isWorker).slice(0, MAX);
    const idleCount = Math.min(Math.max(0, idle), Math.max(0, MAX - workerJobs.length));

    // quem continua no mesmo posto fica; quem perdeu o posto fica livre
    const nextWorkers = new Map<string, CitizenAgent>();
    const wanted = new Set(workerJobs.map((j) => j.key));
    const freed: CitizenAgent[] = [];
    for (const [k, a] of this.workers) {
      if (wanted.has(k)) nextWorkers.set(k, a);
      else freed.push(a);
    }
    const pool = [...this.idle];
    const take = (list: CitizenAgent[], a: CitizenAgent) => list.splice(list.indexOf(a), 1)[0]!;
    for (const job of workerJobs) {
      if (nextWorkers.has(job.key)) continue;
      const site = this.sites.get(job.buildingId!);
      // 1) o civil que o jogador mandou para este edifício; 2) o ocioso mais próximo; 3) quem saiu de outro posto; 4) um novo, de casa
      const ordered = [...pool, ...freed].find((a) => this.handoffs.get(a.id)?.buildingId === job.buildingId);
      let a: CitizenAgent | undefined = ordered ? take(pool.includes(ordered) ? pool : freed, ordered) : undefined;
      if (!a && pool.length) a = take(pool, this.nearest(pool, site));
      if (!a && freed.length) a = take(freed, this.nearest(freed, site));
      if (a) {
        this.handoffs.delete(a.id);
        this.leaveBuilding(a);
        a.hold = null;
        a.path = [];
        a.wait = 0;
      } else a = this.spawn(job);
      a.job = job;
      nextWorkers.set(job.key, a);
    }
    // ociosos: os que sobraram e os que perderam o posto (saem pela porta)
    const nextIdle: CitizenAgent[] = [];
    for (const a of [...pool, ...freed]) {
      if (nextIdle.length >= idleCount) break;
      this.leaveBuilding(a);
      a.job = { key: `idle:${a.id}`, kind: 'idle', buildingId: null, resource: null };
      nextIdle.push(a);
    }
    while (nextIdle.length < idleCount) nextIdle.push(this.spawn({ key: 'idle', kind: 'idle', buildingId: null, resource: null }));
    this.workers = nextWorkers;
    this.idle = nextIdle;

    // recrutas: postos fixos junto ao quartel
    const nextRec = new Map<string, CitizenAgent>();
    for (const job of jobs.filter((j) => j.kind === 'recruit').slice(0, MAX)) {
      const a = this.recruits.get(job.key) ?? this.spawn(job);
      a.job = job;
      nextRec.set(job.key, a);
    }
    this.recruits = nextRec;

    // seleção e ordens só valem para civis que ainda existem e estão à vista
    const alive = new Set([...this.civilians()].map((a) => a.id));
    for (const id of [...this.selected]) if (!alive.has(id)) this.selected.delete(id);
    for (const [id, h] of [...this.handoffs]) if (!alive.has(id) || h.until < this.time) this.handoffs.delete(id);
  }

  private nearest(list: CitizenAgent[], site: Site | undefined): CitizenAgent {
    if (!site) return list[0]!;
    let best = list[0]!;
    let bd = Infinity;
    for (const a of list) {
      const d = (a.pos.x - site.x) ** 2 + (a.pos.y - site.y) ** 2 + (a.inside ? 1e6 : 0) + (this.sameLand(a.pos, site) ? 0 : 1e9);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best;
  }

  /** Quem estava dentro de um edifício reaparece na porta. */
  private leaveBuilding(a: CitizenAgent): void {
    if (!a.inside) return;
    a.inside = false;
    const site = a.job.buildingId !== null ? this.sites.get(a.job.buildingId) : undefined;
    if (site) a.pos.copy(this.doorPoint(site, site));
    a.path = [];
    a.wait = 0.5 + Math.random();
  }

  private spawn(job: CitizenJob): CitizenAgent {
    // novos cidadãos saem de casa (QG ou moradia mais próxima do posto) e caminham até ele
    const target = job.buildingId !== null ? this.sites.get(job.buildingId) : undefined;
    // recrutas saem do próprio quartel, onde foram alistados
    // em outra ilha (prefeitura nova do outro lado do mar): sem casa na mesma terra, aparece já na obra (chegou de barco)
    const home = job.kind === 'recruit' && target ? target : (this.nearestHome(target ?? null) ?? target ?? null);
    const start = home ? this.doorPoint(home, target ?? home) : new THREE.Vector2(this.map.width, this.map.height);
    const id = this.nextId++;
    const heading = Math.random() * Math.PI * 2;
    return {
      id,
      job: job.kind === 'idle' ? { ...job, key: `idle:${id}` } : job,
      pos: start,
      path: [],
      wait: Math.random() * 0.8,
      heading,
      phase: Math.random() * 10,
      inside: false,
      hold: null,
      walk: newWalkerState(id * 1.618, heading),
    };
  }

  private nearestHome(near: Site | null): Site | null {
    let best: Site | null = null;
    let bd = Infinity;
    for (const s of this.sites.values()) {
      if (!s.done || !HOMES.has(s.type) || (near && !this.sameLand(s, near))) continue;
      const d = near ? (s.x - near.x) ** 2 + (s.y - near.y) ** 2 : s.type === 'hq' ? 0 : 1;
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  /** Ponto livre junto ao prédio, do lado voltado para `toward`, com pequena variação. */
  private doorPoint(s: Site, toward: { x: number; y: number }): THREE.Vector2 {
    const cs = this.map.cellSize;
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (let y = s.cy - 1; y <= s.cy + s.size; y++)
      for (let x = s.cx - 1; x <= s.cx + s.size; x++) {
        const ring = x === s.cx - 1 || y === s.cy - 1 || x === s.cx + s.size || y === s.cy + s.size;
        if (!ring || !this.grid.isPassable(x, y)) continue;
        const wx = (x + 0.5) * cs;
        const wy = (y + 0.5) * cs;
        const d = (wx - toward.x) ** 2 + (wy - toward.y) ** 2 + Math.random() * cs * cs * 2;
        if (d < bd) {
          bd = d;
          best = [wx, wy];
        }
      }
    if (!best) {
      // 16/12: anel todo tomado (lotes e prédios encostados): a célula livre mais perto, nunca o centro do prédio
      const near = this.grid.nearestPassable({ cx: s.cx + Math.floor(s.size / 2), cy: s.cy + Math.floor(s.size / 2) }, s.size + 8);
      if (!near) return new THREE.Vector2(s.x, s.y);
      best = [(near.cx + 0.5) * cs, (near.cy + 0.5) * cs];
    }
    return new THREE.Vector2(best[0] + (Math.random() - 0.5) * cs * 0.7, best[1] + (Math.random() - 0.5) * cs * 0.7);
  }

  private route(a: CitizenAgent, to: THREE.Vector2): void {
    const cs = this.map.cellSize;
    const start = { cx: Math.floor(a.pos.x / cs), cy: Math.floor(a.pos.y / cs) };
    const goal = { cx: Math.floor(to.x / cs), cy: Math.floor(to.y / cs) };
    // outra ilha: a pé não chega; aparece do outro lado (como se tivesse ido de barco), em vez de nadar
    if (!this.sameLand(a.pos, to)) {
      a.pos.copy(to);
      a.path = [];
      return;
    }
    // 14/12: nunca em linha reta por cima de prédio. Destino em célula ocupada vai para a célula livre mais perto;
    // sem caminho, fica onde está e tenta de novo daqui a pouco.
    let dest = to;
    if (!this.grid.isPassable(goal.cx, goal.cy)) {
      const near = this.grid.nearestPassable(goal, 6);
      if (!near) return this.stay(a);
      goal.cx = near.cx;
      goal.cy = near.cy;
      dest = new THREE.Vector2((near.cx + 0.5) * cs, (near.cy + 0.5) * cs);
    }
    if (start.cx === goal.cx && start.cy === goal.cy) {
      a.path = [dest];
      return;
    }
    const cells = findPath(this.grid, start, goal, { maxExpanded: 6000 });
    if (!cells) {
      // preso dentro de um prédio sem caminho até o destino: sai para a célula livre mais perto em vez de ficar lá dentro
      if (!this.grid.isPassable(start.cx, start.cy)) {
        const out = this.grid.nearestPassable(start, 8);
        if (out) a.pos.set((out.cx + 0.5) * cs, (out.cy + 0.5) * cs);
      }
      return this.stay(a);
    }
    a.path = cells.slice(1, -1).map((c) => new THREE.Vector2((c.cx + 0.5) * cs, (c.cy + 0.5) * cs));
    // saindo de dentro de um prédio (ou de um que acabou de surgir em cima dele): primeiro para a célula livre
    if (!this.grid.isPassable(start.cx, start.cy) && cells.length > 1) {
      const c = cells[1]!;
      if (a.path[0]?.x !== (c.cx + 0.5) * cs || a.path[0]?.y !== (c.cy + 0.5) * cs) a.path.unshift(new THREE.Vector2((c.cx + 0.5) * cs, (c.cy + 0.5) * cs));
    }
    a.path.push(dest);
  }

  private stay(a: CitizenAgent): void {
    a.path = [];
    a.wait = 1.5 + Math.random() * 2;
  }

  /** Quem ainda vai conferir o caminho depois de uma mudança na grade. */
  private readonly recheck = new Set<CitizenAgent>();

  /**
   * A grade mudou (prédio ou lote novo): quem estava andando confere o caminho. 27/12: só refaz a rota quem de fato ficou com
   * algo na frente, e aos poucos (`stepRoutes`); antes todos buscavam caminho no mesmo instante e o jogo engasgava a cada obra.
   */
  private rerouteAll(): void {
    for (const a of [...this.civilians(), ...this.recruits.values()]) if (!a.inside && a.path.length) this.recheck.add(a);
  }

  private stepRoutes(): void {
    if (!this.recheck.size) return;
    const until = performance.now() + REROUTE_MS;
    for (const a of this.recheck) {
      this.recheck.delete(a);
      if (a.inside || !a.path.length || this.clear(a)) continue;
      this.route(a, a.path[a.path.length - 1]!.clone());
      if (performance.now() >= until) return;
    }
  }

  /** O caminho que falta segue livre? (a mesma regra da busca: na diagonal, as duas quinas também) */
  private clear(a: CitizenAgent): boolean {
    const cs = this.map.cellSize;
    let cx = Math.floor(a.pos.x / cs);
    let cy = Math.floor(a.pos.y / cs);
    if (!this.grid.isPassable(cx, cy)) return false;
    for (const p of a.path) {
      const nx = Math.floor(p.x / cs);
      const ny = Math.floor(p.y / cs);
      if (!this.grid.isPassable(nx, ny)) return false;
      if (nx !== cx && ny !== cy && !(this.grid.isPassable(nx, cy) && this.grid.isPassable(cx, ny))) return false;
      cx = nx;
      cy = ny;
    }
    return true;
  }

  /**
   * Lugar do recruta na formação diante do quartel: fileiras de 5, lado a lado. 14/12: a formação vai para o lado do
   * quartel com mais chão livre e cada lugar só fica em célula livre. Antes as fileiras cresciam sempre para +y e,
   * com muitos recrutas, entravam no prédio da frente. Ver `formationSlots`.
   */
  private formationSlot(a: CitizenAgent, site: Site): THREE.Vector2 {
    const n = Number(a.job.key.slice(4)) || 0;
    const barracks = [...this.sites.values()].filter((s) => s.type === 'barracks' && s.done).length || 1;
    const k = Math.floor(n / barracks);
    const f = this.formation(site);
    const slot = f[k % f.length]!;
    a.formationHeading = slot.heading;
    return slot.pos;
  }

  /** Formação calculada por quartel (refeita quando a grade muda: prédio novo ou demolido). */
  private formations = new Map<number, FormationSlot[]>();

  private formation(site: Site): FormationSlot[] {
    let f = this.formations.get(site.id);
    if (!f) {
      f = formationSlots(site, this.map.cellSize, (cx, cy) => this.grid.isPassable(cx, cy), FORMATION_MAX);
      this.formations.set(site.id, f);
    }
    return f;
  }

  /** Decide o próximo destino quando o cidadão termina a espera. */
  private plan(a: CitizenAgent): void {
    const site = a.job.buildingId !== null ? this.sites.get(a.job.buildingId) : undefined;
    if (a.job.kind === 'build' && site) {
      // construtor: vai até um ponto em volta da obra, martela um pouco e troca de ponto
      const spot = this.doorPoint(site, { x: site.x + (Math.random() - 0.5) * 20, y: site.y + (Math.random() - 0.5) * 20 });
      this.route(a, spot);
      return;
    }
    if (isWorker(a.job) && site) {
      // a caminho do trabalho: vai até a porta e entra
      const door = this.doorPoint(site, a.pos);
      if (a.pos.distanceTo(door) < this.map.cellSize * 1.2) {
        a.inside = true;
        this.selected.delete(a.id);
        return;
      }
      this.route(a, door);
      return;
    }
    if (a.hold) {
      // mandado pelo jogador: fica por ali, com passos curtos
      const cs = this.map.cellSize;
      this.route(a, new THREE.Vector2(a.hold.x + (Math.random() - 0.5) * cs * 1.5, a.hold.y + (Math.random() - 0.5) * cs * 1.5));
      return;
    }
    if (a.job.kind === 'recruit' && site) {
      // recrutas em forma (13/12): fileiras alinhadas diante do quartel, todos virados para o mesmo lado, em vez de
      // um bolo em volta da porta; cada um vai para o seu lugar e fica lá
      const slot = this.formationSlot(a, site);
      if (a.pos.distanceTo(slot) > 0.15) this.route(a, slot);
      else {
        a.heading = a.formationHeading ?? -Math.PI / 2;
        a.wait = 6 + Math.random() * 6;
      }
      return;
    }
    const anchor = site ?? this.nearestHome(null);
    if (!anchor) {
      a.wait = 2;
      return;
    }
    if (a.job.kind === 'idle' && this.crisis) {
      // crise (27/12): em vez de passear, quem está sem trabalho faz fila diante da prefeitura
      const place = this.queuePlace(a, anchor);
      if (place) {
        if (a.pos.distanceTo(place.pos) > 0.15) this.route(a, place.pos);
        else {
          a.heading = place.heading;
          a.wait = 4 + Math.random() * 5;
        }
        return;
      }
    }
    if (a.job.kind === 'idle') {
      // ociosos espalhados (13/12): cada um tem o seu canto num anel em volta de casa (ângulo e raio pelo id), e passeia
      // só um pouco em volta dele, sem amontoar na porta
      const cs = this.map.cellSize;
      const ang = a.id * 2.39996;
      const rad = (anchor.size / 2 + 1.2 + (a.id % 3) * 0.9) * cs;
      const cx = anchor.x + Math.cos(ang) * rad + (Math.random() - 0.5) * cs * 0.8;
      const cy = anchor.y + Math.sin(ang) * rad + (Math.random() - 0.5) * cs * 0.8;
      const cell = { cx: Math.floor(cx / cs), cy: Math.floor(cy / cs) };
      if (this.grid.isPassable(cell.cx, cell.cy)) {
        this.route(a, new THREE.Vector2(cx, cy));
        return;
      }
    }
    // ocioso: passeio curto em volta de casa; recruta: em volta do quartel
    this.route(a, this.doorPoint(anchor, { x: anchor.x + (Math.random() - 0.5) * 8, y: anchor.y + (Math.random() - 0.5) * 8 }));
  }

  /** Falta comida ou dinheiro no país: os ociosos fazem fila. Só visual. */
  crisis = false;
  private queues = new Map<number, FormationSlot[]>();

  /** Lugar na fila: ao longo do lado da prefeitura que tem mais chão livre, um atrás do outro; sem lugar, null. */
  private queuePlace(a: CitizenAgent, site: Site): FormationSlot | null {
    let q = this.queues.get(site.id);
    if (!q) {
      q = [];
      const cs = this.map.cellSize;
      const r = (site.size / 2 + 0.32) * cs;
      for (const [nx, ny] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
        const line: FormationSlot[] = [];
        for (let i = 0; i < QUEUE.max; i++) {
          const along = i * QUEUE.step - (site.size / 2) * cs * 0.4;
          const pos = new THREE.Vector2(site.x + nx * r + ny * along, site.y + ny * r + nx * along);
          if (!this.grid.isPassable(Math.floor(pos.x / cs), Math.floor(pos.y / cs))) break;
          // todos olham para o começo da fila
          line.push({ pos, heading: Math.atan2(nx, -ny) });
        }
        if (line.length > q.length) q = line;
      }
      this.queues.set(site.id, q);
    }
    return q[this.idle.indexOf(a)] ?? null;
  }

  // ------------------------------------------------------------ seleção e ordens

  /** Civis à vista (fora dos edifícios), com a posição atual. */
  visible(): { id: number; x: number; y: number }[] {
    const out = [];
    for (const a of this.civilians()) if (!a.inside) out.push({ id: a.id, x: a.pos.x, y: a.pos.y });
    return out;
  }

  /** Resumo da seleção para o HUD. */
  selectionInfo(): { idle: number; going: number } | null {
    if (!this.selected.size) return null;
    let idle = 0;
    let going = 0;
    for (const a of this.civilians()) {
      if (!this.selected.has(a.id)) continue;
      if (isWorker(a.job)) going++;
      else idle++;
    }
    return { idle, going };
  }

  /**
   * Fontes da ordem de trabalho para a simulação (0 = ocioso; id do edifício = realocação) e
   * registro de quem deve caminhar para o novo posto quando a simulação confirmar.
   */
  orderWork(buildingId: number): number[] {
    const sources: number[] = [];
    for (const a of this.civilians()) {
      // construtores não saem da obra por ordem de trabalho (a simulação os aloca sozinha)
      if (!this.selected.has(a.id) || a.job.buildingId === buildingId || a.job.kind === 'build') continue;
      sources.push(isWorker(a.job) ? a.job.buildingId! : 0);
      this.handoffs.set(a.id, { buildingId, until: this.time + HANDOFF_SECONDS });
    }
    return sources;
  }

  /**
   * Reparo (05/12): até `room` civis selecionados (fora quem já está numa obra) ficam marcados para o reparo do edifício;
   * quando a simulação confirmar, são eles que caminham até lá. Devolve quantos foram e quantos ficaram de fora.
   */
  orderRepair(buildingId: number, room: number): { sent: number; left: number } {
    let sent = 0;
    let left = 0;
    for (const a of this.civilians()) {
      if (!this.selected.has(a.id) || a.job.kind === 'build') continue;
      if (sent >= room) {
        left++;
        continue;
      }
      this.handoffs.set(a.id, { buildingId, until: this.time + HANDOFF_SECONDS });
      sent++;
    }
    return { sent, left };
  }

  /** Manda os ociosos selecionados até um ponto (só visual: continuam ociosos). */
  orderMove(p: { x: number; y: number }): number {
    let n = 0;
    for (const a of this.idle) {
      if (!this.selected.has(a.id)) continue;
      a.hold = new THREE.Vector2(p.x, p.y);
      this.route(a, new THREE.Vector2(p.x + (Math.random() - 0.5) * 1.2, p.y + (Math.random() - 0.5) * 1.2));
      n++;
    }
    return n;
  }

  update(dt: number): void {
    this.time += dt;
    this.stepRoutes();
    let s = 0;
    this.civil.begin();
    this.drill.begin();
    for (const a of [...this.civilians(), ...this.recruits.values()]) {
      if (a.inside) continue;
      if (a.path.length > 0) {
        const t = a.path[0]!;
        const dx = t.x - a.pos.x;
        const dy = t.y - a.pos.y;
        const d = Math.hypot(dx, dy);
        const step = SPEED * dt;
        if (d <= step) {
          a.pos.copy(t);
          a.path.shift();
          if (a.path.length === 0) {
            // chegou: o trabalhador entra; os demais ficam um pouco à toa
            if (goesInside(a.job)) {
              a.inside = true;
              this.selected.delete(a.id);
              continue;
            }
            a.wait = a.job.kind === 'recruit' ? 0.3 : a.job.kind === 'build' ? 3 + Math.random() * 4 : a.hold ? 4 + Math.random() * 6 : 2 + Math.random() * 6;
          }
        } else {
          a.pos.x += (dx / d) * step;
          a.pos.y += (dy / d) * step;
          a.heading = Math.atan2(-dy, dx);
        }
      } else {
        a.wait -= dt;
        if (a.wait <= 0) this.plan(a);
        if (a.inside) continue;
      }
      const moving = a.path.length > 0;
      const ground = this.heightAt(a.pos.x, a.pos.y);
      if (a.job.kind === 'recruit') {
        // recrutas em treino: o andar da tropa (passo firme, fuzil baixo)
        this.drill.draw(a.walk, a.pos.x, ground, a.pos.y, a.heading, moving ? SPEED : 0, dt);
        continue;
      }
      // construtor parado: de frente para a obra, batendo com a mão direita
      const site = !moving && a.job.kind === 'build' && a.job.buildingId !== null ? this.sites.get(a.job.buildingId) : undefined;
      if (site) a.heading = Math.atan2(-(site.y - a.pos.y), site.x - a.pos.x);
      this.civil.draw(a.walk, a.pos.x, ground, a.pos.y, a.heading, moving ? SPEED : 0, dt, site ? 'hammer' : 'none');
      if (this.selected.has(a.id) && s < MAX) {
        this.m.makeTranslation(a.pos.x, ground + 0.05, a.pos.y);
        this.rings.setMatrixAt(s++, this.m);
      }
    }
    this.civil.end();
    this.drill.end();
    this.rings.count = s;
    if (s) this.rings.instanceMatrix.needsUpdate = true;
  }

  get count(): number {
    return this.workers.size + this.idle.length + this.recruits.size;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.civil.dispose();
    this.drill.dispose();
    for (const m of this.motions) disposeSoldierMotion(m);
    this.rings.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
  }
}

/** Rotula os pedaços de terra transitável ligados entre si (vizinhança de 4; pontes contam como terra). */
export function landComponents(width: number, height: number, terrain: readonly Terrain[]): Int32Array {
  const out = new Int32Array(width * height).fill(-1);
  const stack: number[] = [];
  let label = 0;
  for (let i = 0; i < width * height; i++) {
    if (out[i] !== -1 || !TERRAIN[terrain[i]!].passable) continue;
    out[i] = label;
    stack.push(i);
    while (stack.length) {
      const c = stack.pop()!;
      const x = c % width;
      const y = (c - x) / width;
      for (const n of [x > 0 ? c - 1 : -1, x < width - 1 ? c + 1 : -1, y > 0 ? c - width : -1, y < height - 1 ? c + width : -1])
        if (n >= 0 && out[n] === -1 && TERRAIN[terrain[n]!].passable) {
          out[n] = label;
          stack.push(n);
        }
    }
    label++;
  }
  return out;
}
