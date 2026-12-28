import { BUILDINGS, OFFSHORE, sizeOf, sizeIn, buildingCost, canAfford, CITY, TERRAIN, ownedOfType, UNITS, type BuildingType, type Stockpile, type Terrain, type UnitType } from './config.ts';
import type { DepositIndex } from './deposits.ts';
import type { EpochWar } from './epochArsenal.ts';
import { chooseClaims, claimedBy, sitesByDeposit } from './gathering.ts';
import { cityCount } from './cities.ts';
import { SPRING, springGap, type SpringSite } from './spring.ts';
import type { Cell, GemNode, Slot } from './types.ts';

const WATER = 4 as Terrain;
const ROAD = 1 as Terrain;
const FOREST = 2 as Terrain;
const MUD = 3 as Terrain;
/** Edifícios de onde saem tropas e veículos: a saída deles não pode ser fechada por outra obra. */
const PRODUCERS = new Set<BuildingType>(Object.values(UNITS).map((u) => u.producedBy));
/** Uma saída é "aberta" se a partir dela dá para andar por pelo menos tantas células livres. */
const EXIT_CELLS = 120;
/** Células livres em volta da poça de uma jazida de petróleo (o desenho da poça passa um pouco das 2×2 células). */
const OIL_MARGIN = 0;

/** Visão mínima do mundo necessária para validar uma construção (usada no servidor e no cliente). */
export interface PlacementWorld {
  width: number;
  height: number;
  cellSize: number;
  terrain: ArrayLike<Terrain>;
  resourceNodes: Cell[];
  /** Jazidas de diamante e jade (2.5.0): cada uma só aceita a extração do seu tipo. */
  gemNodes?: GemNode[];
  /** Campos de petróleo no mar (3.6.0). */
  seaNodes?: Cell[];
  buildings: Iterable<{ type: BuildingType; owner: Slot; cell: Cell; progress: number; hp?: number; claims?: number[]; depositId?: number | null }>;
  /** Células com lote privado do zoneamento (nada se constrói em cima; o dono demole antes). */
  lots?: { has(i: number): boolean };
  /** Nome da cidade de uma sede (QG ou prefeitura), para as mensagens do limite por cidade. */
  cityName?: (seat: { type: BuildingType; cell: Cell }) => string | null;
  units: Iterable<{ type: UnitType; pos: { x: number; y: number } }>;
  resources: Stockpile;
  /** Dono de cada célula (-1 = neutro). */
  territory: ArrayLike<number>;
  /** Fora do território vale (obstáculo perto de um engenheiro): só não pode em país sem guerra. */
  outsideOk?: (owner: number) => boolean;
  /** Colônia (16/11): prefeitura com tropa própria por perto pode ficar em terra neutra (nunca na de outra nação). */
  colonyOk?: boolean;
  /** Plataforma de petróleo (3.6.0): águas neutras ou de quem está em guerra valem com um navio próprio por perto. */
  offshoreOk?: (owner: number) => boolean;
  deposits: DepositIndex;
  /** Células de estrada construídas pelos jogadores (levam tropas, comboios e energia): nada vai em cima delas. */
  builtRoads?: { has(i: number): boolean };
  /** Fonte Central (2.1.0): o bloco e a faixa de captura são de todos; ninguém constrói ali. */
  spring?: SpringSite;
  /** Partida da Grande Guerra: alguns prédios ocupam mais terreno (`sizeIn`). */
  epoch?: EpochWar;
}

/** Mensagem da recusa de obra na área da Fonte Central. */
export const SPRING_AREA_ERROR = 'Área da Fonte Central: ninguém constrói aqui';

/**
 * O chão serve para este tipo de obra? 08/11: mata também serve (as árvores são derrubadas, como na estrada) e a praia
 * (lama) serve para o que fica na margem da água (porto); o resto da lama segue impróprio.
 */
export const groundOk = (type: BuildingType, t: Terrain | undefined): boolean =>
  t !== undefined &&
  (BUILDINGS[type].offshore ? t === WATER : TERRAIN[t].buildable || t === FOREST || (t === MUD && !!BUILDINGS[type].nearWater));

/** Motivo pelo qual não se pode construir, ou null se a posição é válida. */
export function placementError(w: PlacementWorld, slot: Slot, type: BuildingType, cell: Cell): string | null {
  const def = BUILDINGS[type];
  const size = sizeIn(type, w.epoch);
  if (!def.buildable) return 'Este edifício não pode ser construído';
  const buildings = [...w.buildings];
  if (def.perNation && ownedOfType(buildings, slot, type) >= def.perNation) return `${def.label}: limite de ${def.perNation} por nação`;
  // só os prédios que tocam o terreno da obra (quase sempre nenhum): cada célula não precisa olhar todos os do mapa
  const under = buildings.filter((b) => {
    const s = sizeOf(b);
    return cell.cx < b.cell.cx + s && cell.cx + size > b.cell.cx && cell.cy < b.cell.cy + s && cell.cy + size > b.cell.cy;
  });
  let foreign = -1;
  let outside = false;
  for (let y = cell.cy; y < cell.cy + size; y++) {
    for (let x = cell.cx; x < cell.cx + size; x++) {
      if (x < 0 || y < 0 || x >= w.width || y >= w.height) return 'Fora do mapa';
      const t = w.terrain[y * w.width + x];
      if (!groundOk(type, t)) return def.offshore ? `${def.label}: só no mar, sobre um campo de petróleo` : 'Terreno impróprio para construção';
      if (w.spring && springGap(w.spring, x + 0.5, y + 0.5) <= SPRING.captureCells + 1) return SPRING_AREA_ERROR;
      // a estrada construída leva tropas, comboios e energia: nada vai em cima dela (as do mapa seguem livres)
      if (t === ROAD && w.builtRoads?.has(y * w.width + x)) return 'Estrada no caminho: construa ao lado dela';
      const occupied = under.some((b) => {
        const s = sizeOf(b);
        return x >= b.cell.cx && x < b.cell.cx + s && y >= b.cell.cy && y < b.cell.cy + s;
      });
      if (occupied) return 'Local ocupado';
      if (w.lots?.has(y * w.width + x)) return 'Lote privado no lugar (zoneamento): demolir antes';
      const owner = w.territory[y * w.width + x] ?? -1;
      if (owner !== slot) {
        outside = true;
        if (owner >= 0) foreign = owner;
      }
    }
  }
  if (def.offshore) {
    // no mar: as próprias águas valem sempre; as neutras e as do inimigo, para quem tem um navio ali
    if (outside && !w.offshoreOk) return `${def.label}: fora das suas águas, leve um navio seu a até ${OFFSHORE.rangeCells} células do campo`;
    if (foreign >= 0 && !w.offshoreOk!(foreign)) return 'Águas de outra nação: não é possível construir aqui';
  } else if (w.outsideOk && outside) {
    if (foreign >= 0 && !w.outsideOk(foreign)) return 'Território de outra nação: não é possível construir aqui';
  } else if (type === 'city_hall' && outside && foreign < 0) {
    // colônia: terra neutra só com uma tropa ou navio próprio por perto (quem nunca chegou lá não funda cidade)
    if (!w.colonyOk) return `Fora do seu território: para fundar uma cidade em terra neutra, leve uma tropa ou navio a até ${CITY.colonyRangeCells} células`;
  } else {
    if (foreign >= 0) return 'Território de outra nação: não é possível construir aqui';
    if (outside) return 'Fora do seu território: amplie a fronteira com casas, bases ou torres';
  }
  // a poça de petróleo (2×2 células a partir da jazida) e uma célula de margem em volta ficam reservadas para o poço
  const node = def.gather?.terrain === null && !def.gather.sea ? (def.gather.node ?? 'oil') : null;
  if (node !== 'oil') {
    for (const n of w.resourceNodes) {
      const overlaps = cell.cx < n.cx + 2 + OIL_MARGIN && cell.cx + size > n.cx - OIL_MARGIN && cell.cy < n.cy + 2 + OIL_MARGIN && cell.cy + size > n.cy - OIL_MARGIN;
      if (overlaps) return 'Jazida de petróleo: aqui só cabe um Poço de Petróleo';
    }
  }
  // 2.5.0: a chaminé de kimberlito e o veio de jade ficam para a extração do seu tipo
  for (const n of w.gemNodes ?? []) {
    if (n.gem === node) continue;
    if (cell.cx < n.cx + 2 && cell.cx + size > n.cx && cell.cy < n.cy + 2 && cell.cy + size > n.cy)
      return n.gem === 'diamond' ? 'Chaminé de kimberlito: aqui só cabe uma Mina de Diamante' : 'Veio de jade: aqui só cabe uma Pedreira de Jade';
  }
  if (type === 'city_hall') {
    // cidades espaçadas: a prefeitura precisa de distância de outra prefeitura e de qualquer QG
    const c = { x: cell.cx + size / 2, y: cell.cy + size / 2 };
    for (const b of buildings) {
      if (b.type !== 'city_hall' && b.type !== 'hq') continue;
      const s = sizeOf(b);
      if (Math.hypot(b.cell.cx + s / 2 - c.x, b.cell.cy + s / 2 - c.y) < CITY.spacingCells)
        return `Muito perto de ${b.type === 'hq' ? 'um Centro de Comando' : 'outra cidade'}: prefeituras ficam a pelo menos ${CITY.spacingCells} células de outra prefeitura ou do QG`;
    }
  }
  // limite por cidade (a construção pertence ao QG ou à prefeitura mais próxima)
  if (def.perCity) {
    const { seat, count } = cityCount(buildings, slot, type, cell);
    if (!seat) return `${def.label}: precisa de um Centro de Comando ou de uma prefeitura`;
    if (count >= def.perCity) {
      const name = w.cityName?.(seat);
      return `${name ?? (seat.type === 'hq' ? 'A capital' : 'Esta cidade')} já tem ${def.perCity}× ${def.label} (máximo ${def.perCity} por cidade): funde outra cidade ou construa perto de outra prefeitura`;
    }
  }
  // junto de outra construção própria (o forno ao lado da floresta de eucalipto)
  if (def.nearType) {
    const near = def.nearType;
    const ok = buildings.some((b) => {
      if (b.owner !== slot || b.type !== near.type || (b.hp !== undefined && b.hp <= 0)) return false;
      const s = sizeOf(b);
      const gapX = Math.max(0, b.cell.cx - (cell.cx + size), cell.cx - (b.cell.cx + s));
      const gapY = Math.max(0, b.cell.cy - (cell.cy + size), cell.cy - (b.cell.cy + s));
      return Math.max(gapX, gapY) <= near.cells;
    });
    if (!ok) return `${def.label}: fica a até ${near.cells} células desta construção sua: ${BUILDINGS[near.type].label}`;
  }
  const cs = w.cellSize;
  const minX = cell.cx * cs;
  const minY = cell.cy * cs;
  const maxX = (cell.cx + size) * cs;
  const maxY = (cell.cy + size) * cs;
  for (const u of w.units) {
    const r = UNITS[u.type].radius;
    if (u.pos.x + r > minX && u.pos.x - r < maxX && u.pos.y + r > minY && u.pos.y - r < maxY) return 'Há unidades no local';
  }
  if (def.nearWater) {
    // o cais precisa encostar na água: ao menos duas células de água em volta do terreno
    let water = 0;
    for (let y = cell.cy - 1; y <= cell.cy + size; y++)
      for (let x = cell.cx - 1; x <= cell.cx + size; x++) {
        const inside = x >= cell.cx && x < cell.cx + size && y >= cell.cy && y < cell.cy + size;
        if (inside || x < 0 || y < 0 || x >= w.width || y >= w.height) continue;
        if (w.terrain[y * w.width + x] === WATER) water++;
      }
    if (water < 2) return `${def.label}: precisa ficar na margem da água`;
    // 03/11: lagoa pequena não serve (os navios ficariam presos): a água em volta precisa ser um mar ou um lago grande
    if ((type === 'port' || type === 'coast_gun') && !bigWaterNear(w, cell, size, PORT_MIN_WATER)) return `${def.label}: essa água é uma lagoa pequena; construa na margem do mar`;
  }
  if (def.gather) {
    // mesma regra do servidor: a coleta não conta células embaixo de edifícios (nem embaixo do próprio)
    const covered = new Set<number>();
    for (const b of [...buildings, { type, cell, size }]) {
      const s = sizeOf(b);
      for (let y = b.cell.cy; y < b.cell.cy + s; y++) for (let x = b.cell.cx; x < b.cell.cx + s; x++) covered.add(y * w.width + x);
    }
    const oil = def.gather?.terrain === null;
    const choice = chooseClaims(w, w.deposits, type, cell, claimedBy(buildings, type), sitesByDeposit(buildings), (i) => w.territory[i] === slot && (oil || !covered.has(i)));
    if (choice.error) return choice.error;
  }
  const blocked = exitBlocked(w, buildings, slot, type, cell, size);
  if (blocked) return blocked;
  // custo crescente: cada edifício do mesmo tipo encarece o próximo
  if (!canAfford(w.resources, buildingCost(type, ownedOfType(buildings, slot, type)))) return 'Recursos insuficientes';
  return null;
}

/** Célula âncora (canto superior esquerdo) para centralizar um edifício sob o cursor. */
export function anchorForCursor(type: BuildingType, cursor: Cell, resourceNodes: Cell[], gemNodes: GemNode[] = [], epoch: EpochWar = false, seaNodes: Cell[] = []): Cell {
  const g = BUILDINGS[type].gather;
  if (g?.terrain === null) {
    // encaixa na jazida (do tipo da extração) mais próxima do cursor, se houver uma a até 2 células
    let best: Cell | null = null;
    let bestD = Infinity;
    const nodes: Cell[] = g.sea ? seaNodes : g.node ? gemNodes.filter((n) => n.gem === g.node) : resourceNodes;
    for (const n of nodes) {
      const d = Math.hypot(n.cx + 0.5 - cursor.cx, n.cy + 0.5 - cursor.cy);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    if (best && bestD <= 2.5) return { ...best };
  }
  const s = sizeIn(type, epoch);
  return { cx: cursor.cx - Math.floor((s - 1) / 2), cy: cursor.cy - Math.floor((s - 1) / 2) };
}

/**
 * A obra fecharia a saída de um quartel ou fábrica (os veículos nasceriam presos)? Compara o antes e o depois: só
 * recusa se a saída estava aberta e deixaria de estar (um edifício já cercado pelo relevo não trava as obras vizinhas).
 */
function exitBlocked(w: PlacementWorld, all: { type: BuildingType; owner: Slot; cell: Cell; size?: number }[], slot: Slot, type: BuildingType, cell: Cell, size: number): string | null {
  // o arame farpado não fecha saída nenhuma: dá para passar por ele
  if (BUILDINGS[type].wire) return null;
  const buildings = all.filter((b) => !BUILDINGS[b.type].wire);
  const producers = buildings.filter((b) => b.owner === slot && PRODUCERS.has(b.type) && near(b, cell, size));
  if (PRODUCERS.has(type)) producers.push({ type, owner: slot, cell, size });
  if (!producers.length) return null;
  const occupied = new Set<number>();
  for (const b of buildings) {
    const s = sizeOf(b);
    for (let y = b.cell.cy; y < b.cell.cy + s; y++) for (let x = b.cell.cx; x < b.cell.cx + s; x++) occupied.add(y * w.width + x);
  }
  const added = new Set<number>();
  for (let y = cell.cy; y < cell.cy + size; y++) for (let x = cell.cx; x < cell.cx + size; x++) added.add(y * w.width + x);
  const free = (x: number, y: number, withNew: boolean) => {
    if (x < 0 || y < 0 || x >= w.width || y >= w.height) return false;
    const i = y * w.width + x;
    const t = w.terrain[i];
    return t !== undefined && TERRAIN[t].passable && !occupied.has(i) && !(withNew && added.has(i));
  };
  for (const p of producers) {
    const isNew = p.cell === cell;
    const before = isNew || open(w, p, (x, y) => free(x, y, false));
    if (before && !open(w, p, (x, y) => free(x, y, true))) return isNew ? `${BUILDINGS[type].label}: sem saída livre para as tropas aqui` : `Fecharia a saída do edifício ${BUILDINGS[p.type].label}: deixe um caminho livre`;
  }
  return null;
}

function near(b: { type: BuildingType; cell: Cell; size?: number }, cell: Cell, size: number): boolean {
  const s = sizeOf(b);
  return b.cell.cx - 2 <= cell.cx + size && cell.cx <= b.cell.cx + s + 2 && b.cell.cy - 2 <= cell.cy + size && cell.cy <= b.cell.cy + s + 2;
}

/** Busca em largura a partir das células em volta do edifício: alcança `EXIT_CELLS` células livres? */
function open(w: PlacementWorld, b: { type: BuildingType; cell: Cell; size?: number }, free: (x: number, y: number) => boolean): boolean {
  const s = sizeOf(b);
  const seen = new Set<number>();
  const queue: number[] = [];
  for (let y = b.cell.cy - 1; y <= b.cell.cy + s; y++)
    for (let x = b.cell.cx - 1; x <= b.cell.cx + s; x++) {
      const ring = x === b.cell.cx - 1 || y === b.cell.cy - 1 || x === b.cell.cx + s || y === b.cell.cy + s;
      if (ring && free(x, y)) {
        const i = y * w.width + x;
        if (!seen.has(i)) {
          seen.add(i);
          queue.push(i);
        }
      }
    }
  for (let q = 0; q < queue.length && seen.size < EXIT_CELLS; q++) {
    const i = queue[q]!;
    const x = i % w.width;
    const y = (i - x) / w.width;
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as const) {
      if (!free(nx, ny)) continue;
      const n = ny * w.width + nx;
      if (seen.has(n)) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  return seen.size >= EXIT_CELLS;
}

/** Células de água ligadas que o Porto precisa ter à frente (menos que isso é lagoa e prenderia os navios). */
export const PORT_MIN_WATER = 120;

/** Alguma água encostada no terreno pertence a um corpo d'água com pelo menos `min` células? (busca limitada) */
function bigWaterNear(w: { width: number; height: number; terrain: ArrayLike<number> }, cell: { cx: number; cy: number }, size: number, min: number): boolean {
  const seen = new Set<number>();
  for (let y = cell.cy - 1; y <= cell.cy + size; y++)
    for (let x = cell.cx - 1; x <= cell.cx + size; x++) {
      if (x < 0 || y < 0 || x >= w.width || y >= w.height) continue;
      const start = y * w.width + x;
      if (w.terrain[start] !== WATER || seen.has(start)) continue;
      const stack = [start];
      let n = 0;
      while (stack.length) {
        const i = stack.pop()!;
        if (seen.has(i) || w.terrain[i] !== WATER) continue;
        seen.add(i);
        if (++n >= min) return true;
        const cx = i % w.width;
        if (cx > 0) stack.push(i - 1);
        if (cx < w.width - 1) stack.push(i + 1);
        if (i >= w.width) stack.push(i - w.width);
        if (i + w.width < w.width * w.height) stack.push(i + w.width);
      }
    }
  return false;
}
