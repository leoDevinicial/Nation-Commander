import { countryCode } from '../data/countries.ts';
import { EUROPE_GEMS, EUROPE_LAND, EUROPE_OIL, EUROPE_RANGES, EUROPE_SITES, EUROPE_STRAITS } from '../data/europeShape.ts';
import { CELL_SIZE, TERRAIN, Terrain, type GemType } from './config.ts';
import { reachable } from './MapGen.ts';
import { sharedSeaNodes } from './seaOil.ts';
import type { Random } from './Random.ts';
import type { RegionProfile } from './matchMap.ts';
import type { Cell, GemNode, MapData } from './types.ts';

/**
 * Mapa Europa (Grande Guerra, `docs/MAPA_EUROPA.md`): meio continente, meio arquipélago, o maior do jogo. A costa é a
 * verdadeira (`europeShape.ts`), deformada para caber bases; a semente muda o recorte fino, a mata, os campos e a serra.
 * Não há simetria: cada nação começa na sua região de verdade (ou na mais próxima livre), sempre perto do mar, com o
 * mesmo kit de recursos das outras.
 */

/** Lado do mapa: maior que qualquer outro com o mesmo número de nações. */
/** Terra fértil garantida a cada país: células até esta distância da base (cerca de seis fazendas). */
const FIELD_REACH = 15;
const FIELD_MIN = 56;

export const europeSize = (nations: number): number => (nations <= 2 ? 240 : nations <= 4 ? 264 : 288);

export type EuropeSite = keyof typeof EUROPE_SITES;
export const EUROPE_SITE_NAME: Record<EuropeSite, string> = {
  britain: 'Grã-Bretanha',
  iberia: 'Península Ibérica',
  france: 'Oeste da França',
  lowlands: 'Flandres',
  germany: 'Norte da Alemanha',
  scandinavia: 'Escandinávia',
  finland: 'Finlândia',
  petersburg: 'Golfo da Finlândia',
  poland: 'Vístula',
  adriatic: 'Alto Adriático',
  italy: 'Península Itálica',
  balkans: 'Bálcãs',
  greece: 'Grécia',
  blacksea: 'Costa do Mar Negro',
  ukraine: 'Ucrânia',
  anatolia: 'Anatólia',
  egypt: 'Egito',
  maghreb: 'Magrebe',
};

/** Região de cada país. Os de fora da Europa começam onde lutaram ou desembarcaram, ou numa região sem dono na lista. */
const HOME: Record<string, EuropeSite> = {
  DEU: 'germany',
  AUH: 'adriatic',
  OTT: 'anatolia',
  BGR: 'blacksea',
  GBR: 'britain',
  FRA: 'france',
  RUS: 'petersburg',
  ITA: 'italy',
  USA: 'maghreb',
  JPN: 'ukraine',
  SRB: 'balkans',
  BEL: 'lowlands',
  ROU: 'blacksea',
  GRC: 'greece',
  PRT: 'iberia',
  ESP: 'iberia',
  BRA: 'iberia',
  CAN: 'scandinavia',
  AUS: 'egypt',
  CHN: 'ukraine',
  THA: 'egypt',
  POL: 'poland',
  FIN: 'finland',
  ALB: 'balkans',
};
const SITE_KEYS = Object.keys(EUROPE_SITES) as EuropeSite[];

/**
 * Região de cada nação: a de casa, salvo quando duas ficariam perto demais; aí a combinação que menos desloca todo
 * mundo. Só depende dos países e do número de nações (a sala mostra o mesmo resultado).
 */
export function europeStarts(countries: readonly (string | undefined)[]): EuropeSite[] {
  const key = countries.join();
  if (lastStarts?.key === key) return lastStarts.sites;
  const n = countries.length;
  const dist = (a: EuropeSite, b: EuropeSite) => Math.hypot(EUROPE_SITES[a][0] - EUROPE_SITES[b][0], EUROPE_SITES[a][1] - EUROPE_SITES[b][1]);
  // sem país definido: espalhados
  const spread: EuropeSite[] = ['germany', 'france', 'anatolia', 'petersburg', 'italy', 'britain'];
  const home = countries.map((c, i) => HOME[c ? countryCode(c) : ''] ?? spread[i % spread.length]!);
  const options = home.map((h) => SITE_KEYS.map((s) => ({ s, cost: s === h ? 0 : 40 + dist(h, s) })).sort((a, b) => a.cost - b.cost));
  // folga mínima entre bases: ~41 células por terra e ~36 com a Mancha no meio; cede se não couber
  for (let cells = 41; ; cells -= 4) {
    const gap = (a: EuropeSite, b: EuropeSite) => ((a === 'britain' || b === 'britain' ? cells - 5 : cells) * 1000) / europeSize(n);
    let best: EuropeSite[] | null = null;
    let bestCost = Infinity;
    const pick: EuropeSite[] = [];
    const walk = (i: number, cost: number) => {
      if (i === n) {
        best = [...pick];
        bestCost = cost;
        return;
      }
      for (const { s, cost: c } of options[i]!) {
        if (cost + c >= bestCost) return; // em ordem de custo: daqui para a frente só piora
        if (pick.some((p) => p === s || dist(p, s) < gap(p, s))) continue;
        pick.push(s);
        walk(i + 1, cost + c);
        pick.pop();
      }
    };
    walk(0, 0);
    if (best) {
      lastStarts = { key, sites: best };
      return best;
    }
  }
}
let lastStarts: { key: string; sites: EuropeSite[] } | null = null;

/**
 * A base começa isolada por mar da maioria das outras? A IA nacional prioriza a marinha nesse caso (sempre no
 * Arquipélago; no mapa Europa, quem começa numa ilha ou do outro lado do Mediterrâneo).
 */
export function navalStart(map: MapData, slot: number): boolean {
  if (map.kind !== 'europe') return map.kind === 'islands';
  const own = map.spawns[slot];
  if (!own) return false;
  const land = reachable(map, own);
  const others = map.spawns.filter((s) => s !== own);
  return others.filter((s) => !land.has(s.cy * map.width + s.cx)).length * 2 > others.length;
}

/** Clima do ponto (0..1 do lado): frio do norte e secura do sul. Vale para o gerador e para as cores do chão. */
export function europeClimate(u: number, v: number): { cold: number; dry: number } {
  const step = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // o interior da Anatólia e da Ibéria é mais seco que a costa italiana na mesma altura
  const south = v + 0.05 * step(0.6, 0.95, u) + 0.05 * step(0.25, 0.05, u);
  return { cold: step(0.34, 0.1, v), dry: step(0.68, 0.86, south) };
}

/** Terra (1) e mar (0) numa grade de `side` × `side`, por varredura de linhas (par-ímpar por massa de terra). */
export function landMask(side: number): Uint8Array {
  const out = new Uint8Array(side * side);
  const k = side / 1000;
  for (const rings of EUROPE_LAND)
    for (let y = 0; y < side; y++) {
      const py = (y + 0.5) / k;
      const cuts: number[] = [];
      for (const r of rings)
        for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
          const yi = r[i + 1]!;
          const yj = r[j + 1]!;
          if (yi > py !== yj > py) cuts.push(((r[j]! - r[i]!) * (py - yi)) / (yj - yi) + r[i]!);
        }
      cuts.sort((a, b) => a - b);
      for (let c = 0; c + 1 < cuts.length; c += 2) out.fill(1, y * side + Math.max(0, Math.round(cuts[c]! * k)), y * side + Math.max(0, Math.min(side, Math.round(cuts[c + 1]! * k))));
    }
  return out;
}

interface Ctx {
  rng: Random;
  noise: (rng: Random, size: number, scale: number) => (x: number, y: number) => number;
  region: (countryId: string | undefined) => RegionProfile;
}

export function generateEuropeMap(seed: number, n: number, countries: readonly string[] | undefined, ctx: Ctx): MapData {
  const size = europeSize(n);
  const { rng, noise } = ctx;
  const relief = noise(rng, size, 11);
  const moisture = noise(rng, size, 8);
  const detail = noise(rng, size, 3.5);
  const coastX = noise(rng, size, 5);
  const coastY = noise(rng, size, 5);
  const k = size / 1000;
  const terrain = new Array<Terrain>(size * size).fill(Terrain.Water);
  const channel = new Uint8Array(size * size);
  const inside = (x: number, y: number) => x >= 1 && y >= 1 && x < size - 1 && y < size - 1;
  const get = (x: number, y: number) => terrain[y * size + x]!;
  const set = (x: number, y: number, t: Terrain) => {
    if (inside(x, y) && !channel[y * size + x]) terrain[y * size + x] = t;
  };
  const around = (cx: number, cy: number, r: number, f: (x: number, y: number, d: number) => void) => {
    for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(size - 1, cy + r); y++)
      for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(size - 1, cx + r); x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= r) f(x, y, d);
      }
  };
  /** Anda pela linha (milésimos) de meia em meia célula: posição na grade e distância percorrida. */
  const along = (line: readonly number[], f: (x: number, y: number, s: number) => void) => {
    let s = 0;
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax, ay, bx, by] = [line[i]! * k, line[i + 1]! * k, line[i + 2]! * k, line[i + 3]! * k];
      const len = Math.hypot(bx - ax, by - ay);
      for (let t = 0; t < len; t += 0.5) f(ax + ((bx - ax) * t) / len, ay + ((by - ay) * t) / len, s + t);
      s += len;
    }
  };

  // --- costa: a verdadeira, com recortes de ±1,5 célula que mudam com a semente. Lida de uma máscara com o dobro da
  // resolução (preenchida por linha), que é muito mais barato que testar o polígono em cada célula
  const fine = size * 2;
  const mask = landMask(fine);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const px = Math.max(0, Math.min(fine - 1, Math.floor((x + 0.5 + (coastX(x, y) - 0.5) * 3) * 2)));
      const py = Math.max(0, Math.min(fine - 1, Math.floor((y + 0.5 + (coastY(x, y) - 0.5) * 3) * 2)));
      if (mask[py * fine + px]) terrain[y * size + x] = Terrain.Plains;
    }

  // --- braços de mar: largura mínima para os navios passarem. Ficam reservados: nem base nem jazida aterra o canal
  for (const line of EUROPE_STRAITS)
    along(line, (px, py) =>
      around(px, py, 2.7, (x, y) => {
        terrain[y * size + x] = Terrain.Water;
        channel[y * size + x] = 1;
      }),
    );

  // --- bases: o melhor chão perto da região (o kit inteiro em terra e o mar por perto) e o lado para onde ele abre
  const starts = europeStarts(Array.from({ length: n }, (_, i) => countries?.[i]));
  const spawns: Cell[] = [];
  const facing: { x: number; y: number }[] = [];
  const landFrac = (cx: number, cy: number, r: number) => {
    let land = 0;
    let all = 0;
    for (let a = 0; a < 24; a++)
      for (let d = 2; d <= r; d += 3) {
        const x = Math.round(cx + d * Math.cos((a * Math.PI) / 12));
        const y = Math.round(cy + d * Math.sin((a * Math.PI) / 12));
        all += d;
        if (x >= 1 && y >= 1 && x < size - 1 && y < size - 1 && get(x, y) !== Terrain.Water) land += d;
      }
    return land / all;
  };
  const KIT: { along: number; across: number; t: Terrain; r: (p: RegionProfile) => number }[] = [
    { along: -5, across: -6, t: Terrain.Rock, r: (p) => (p === 'forest' ? 1.8 : 2.1) },
    { along: 9, across: 4, t: Terrain.Rock, r: (p) => (p === 'mountains' ? 2.8 : 2.3) },
    { along: 6.5, across: 4.5, t: Terrain.Ore, r: (p) => (p === 'mountains' ? 2.6 : p === 'fertile' ? 2.2 : 2.4) },
    { along: -3, across: 8, t: Terrain.Forest, r: (p) => (p === 'forest' ? 3.4 : p === 'oil' ? 2 : 2.6) },
    { along: 6, across: -6, t: Terrain.Fertile, r: (p) => (p === 'fertile' ? 3.2 : p === 'oil' || p === 'mountains' ? 1.9 : 2.4) },
  ];
  const MASSIFS = [
    [5, -13, 4.6],
    [13, 9, 4.2],
  ] as const;
  const edge = 19;
  /** Distância até a base mais próxima já posta ou à região de quem ainda não tem base. */
  const near = (cx: number, cy: number, own: EuropeSite) =>
    Math.min(...starts.map((o, i) => (o === own ? Infinity : spawns[i] ? Math.hypot(cx - spawns[i].cx, cy - spawns[i].cy) : Math.hypot(cx - EUROPE_SITES[o][0] * k, cy - EUROPE_SITES[o][1] * k))));
  for (const site of starts) {
    const [sx, sy] = [EUROPE_SITES[site][0] * k, EUROPE_SITES[site][1] * k];
    let best = { cx: Math.round(sx), cy: Math.round(sy) };
    let score = -Infinity;
    for (let dy = -9; dy <= 9; dy++)
      for (let dx = -9; dx <= 9; dx++) {
        const cx = Math.max(edge, Math.min(size - 1 - edge, Math.round(sx) + dx));
        const cy = Math.max(edge, Math.min(size - 1 - edge, Math.round(sy) + dy));
        // chão inteiro até 16 células; dali a 30, um pouco de mar (porto cedo)
        const v = 3 * landFrac(cx, cy, 16) - Math.max(0, landFrac(cx, cy, 26) - 0.8) * 7 - Math.hypot(dx, dy) * 0.02 - Math.max(0, 40 - near(cx, cy, site)) * 0.25;
        if (v > score) {
          score = v;
          best = { cx, cy };
        }
      }
    spawns.push(best);
    let dir = { x: 1, y: 0 };
    let bestLand = -1;
    for (let a = 0; a < 16; a++) {
      const f = { x: Math.cos((a * Math.PI) / 8), y: Math.sin((a * Math.PI) / 8) };
      let land = 0;
      for (const [al, ac] of [[-5, -6], [9, 4], [6.5, 4.5], [-3, 8], [6, -6], [3, 10], [-1, -11], [10, -13], [5, -13], [13, 9], [-8, 1], [16, 11], [8, -16]] as const) {
        const x = Math.round(best.cx + al * f.x - ac * f.y);
        const y = Math.round(best.cy + al * f.y + ac * f.x);
        if (inside(x, y) && get(x, y) !== Terrain.Water) land++;
        // jazida nunca em cima de um canal
        for (const [ox, oy] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]] as const) if (inside(x + ox, y + oy) && channel[(y + oy) * size + x + ox]) land -= 3;
      }
      if (land > bestLand) {
        bestLand = land;
        dir = f;
      }
    }
    facing.push(dir);
  }
  const at = (s: number, al: number, ac: number) => ({ x: spawns[s]!.cx + al * facing[s]!.x - ac * facing[s]!.y, y: spawns[s]!.cy + al * facing[s]!.y + ac * facing[s]!.x });
  const nearBase = (x: number, y: number) => Math.min(...spawns.map((s) => Math.hypot(x - s.cx, y - s.cy)));
  // aterra só o que faltar para a base e o kit ficarem em terra
  const fill = (cx: number, cy: number, r: number) => around(cx, cy, r, (x, y) => get(x, y) === Terrain.Water && set(x, y, Terrain.Plains));
  for (let s = 0; s < n; s++) {
    fill(spawns[s]!.cx, spawns[s]!.cy, 11.5);
    for (const [al, ac, r] of [[5, -13, 5.5], [13, 9, 5.5], [10, -13, 4], [-1, -11, 4], [3, 10, 4]] as const) {
      const p = at(s, al, ac);
      fill(p.x, p.y, r);
    }
  }
  // poças que sobraram do recorte viram terra; ilhotas de poucas células viram mar
  const seen = new Uint8Array(size * size);
  for (let start = 0; start < terrain.length; start++) {
    if (seen[start]) continue;
    const water = terrain[start] === Terrain.Water;
    const comp = [start];
    seen[start] = 1;
    for (let q = 0; q < comp.length; q++) {
      const i = comp[q]!;
      const x = i % size;
      for (const nb of [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, i - size, i + size]) {
        if (nb < 0 || nb >= terrain.length || seen[nb] || (terrain[nb] === Terrain.Water) !== water) continue;
        seen[nb] = 1;
        comp.push(nb);
      }
    }
    if (comp.length < (water ? 26 : 14)) for (const i of comp) terrain[i] = water ? Terrain.Plains : Terrain.Water;
  }

  // --- distância até a água (praia e chão de dentro)
  const shore = new Float32Array(size * size).fill(99);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if (get(x, y) === Terrain.Water) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (x + dx >= 0 && y + dy >= 0 && x + dx < size && y + dy < size) shore[(y + dy) * size + x + dx] = Math.min(shore[(y + dy) * size + x + dx]!, Math.hypot(dx, dy));
  // --- chão: mata fechada e lagos no norte, campo aberto no meio, seco no sul
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (terrain[i] === Terrain.Water) continue;
      const { cold, dry } = europeClimate(x / size, y / size);
      // praia em trechos (mais no sul); no resto da costa o campo chega até a água
      if (shore[i]! < 1.1 + 0.9 * detail(x, y) && coastX(x, y) * 0.7 + detail(y, x) * 0.3 < 0.4 + 0.22 * dry) {
        terrain[i] = Terrain.Mud;
        continue;
      }
      // o ponto lido treme: sem isso as manchas saem com o recorte quadrado do ruído
      const wx = x + (coastX(y, x) - 0.5) * 11;
      const wy = y + (coastY(y, x) - 0.5) * 11;
      const e = relief(wx, wy) * 0.75 + detail(x, y) * 0.25;
      const m = moisture(wy, wx) * 0.85 + detail(y, x) * 0.15;
      if (e < 0.07 + 0.1 * cold - 0.06 * dry && shore[i]! > 3) terrain[i] = Terrain.Water;
      else if (e < 0.15 + 0.1 * cold - 0.06 * dry) terrain[i] = Terrain.Mud;
      else if (e > 0.83) terrain[i] = detail(x, y) > 0.62 && e > 0.86 ? Terrain.Ore : Terrain.Rock;
      else if (m > 0.65 - 0.14 * cold + 0.15 * dry) terrain[i] = Terrain.Forest;
      else if (m < 0.34 - 0.16 * cold - 0.18 * dry && e > 0.38 && e < 0.66) terrain[i] = Terrain.Fertile;
    }

  // --- cordilheiras: maciços ao longo da linha, com passos (a cada ~24 células) e minério no sopé
  for (const { line, w } of EUROPE_RANGES) {
    const phase = rng.next() * 8;
    const half = w * k * 1.15;
    along(line, (px, py, s) => {
      const g = (s + phase) % 24;
      if (g < 4.5 && s > 4) return;
      const r = half * (0.7 + 0.6 * detail(px, py)) * Math.min(1, 0.55 + Math.min(g - 4.5, 24 - g) * 0.14 + (s <= 4 ? 0.4 : 0));
      around(px, py, r, (x, y, d) => {
        const t = get(x, y);
        if (t === Terrain.Water || nearBase(x, y) < 17 || shore[y * size + x]! < 1.5) return;
        if (d > r - 1.3 && t !== Terrain.Rock && detail(x * 1.3, y * 1.3) > 0.6) set(x, y, Terrain.Ore);
        else set(x, y, Terrain.Rock);
      });
    });
  }

  // --- bases
  const paintKit = (free: (x: number, y: number) => boolean) => {
    for (let s = 0; s < n; s++)
      for (const item of KIT) {
        const p = at(s, item.along, item.across);
        const r = item.r(ctx.region(countries?.[s]));
        around(Math.round(p.x), Math.round(p.y), r, (x, y) => free(x, y) && set(x, y, item.t));
      }
  };
  for (let s = 0; s < n; s++) {
    // chão limpo em volta e nada de lago, lama ou mata cerrada até o kit
    around(spawns[s]!.cx, spawns[s]!.cy, 13, (x, y, d) => (d < 7.5 || [Terrain.Water, Terrain.Rock, Terrain.Ore].includes(get(x, y))) && shore[y * size + x]! >= 1 && set(x, y, Terrain.Plains));
    around(spawns[s]!.cx, spawns[s]!.cy, 7.5, (x, y) => set(x, y, Terrain.Plains));
    for (const [al, ac, r0] of MASSIFS) {
      const m = at(s, al, ac);
      const toBase = { x: spawns[s]!.cx - m.x, y: spawns[s]!.cy - m.y };
      const len = Math.hypot(toBase.x, toBase.y);
      around(m.x, m.y, r0 * 1.25, (x, y, d) => {
        if (get(x, y) === Terrain.Water || d > r0 * (0.8 + 0.45 * detail(x, y))) return;
        set(x, y, d > r0 - 2.3 && ((x - m.x) * toBase.x + (y - m.y) * toBase.y) / (d * len || 1) > 0.3 ? Terrain.Ore : Terrain.Rock);
      });
    }
  }
  paintKit(() => true);
  // terra fértil mínima (24/12): o clima deixava o Império Otomano e a Austrália com uma fazenda só, e a França com dez.
  // Quem tem menos que o mínimo ganha campos em volta da base, só sobre a planície livre
  const FIELDS = [[-9, 0], [0, 12], [1, -9], [12, -1], [-11, 7], [-10, -11], [8, 12], [-14, -3]] as const;
  for (let s = 0; s < n; s++) {
    const count = () => {
      let c = 0;
      around(spawns[s]!.cx, spawns[s]!.cy, FIELD_REACH, (x, y) => get(x, y) === Terrain.Fertile && c++);
      return c;
    };
    for (const [al, ac] of FIELDS) {
      if (count() >= FIELD_MIN) break;
      const p = at(s, al, ac);
      around(Math.round(p.x), Math.round(p.y), 2.6, (x, y) => inside(x, y) && get(x, y) === Terrain.Plains && Math.hypot(x - spawns[s]!.cx, y - spawns[s]!.cy) > 6 && set(x, y, Terrain.Fertile));
    }
  }

  // --- jazidas: as de casa e, em terra neutra, uma de petróleo e uma de diamante por nação (a mais próxima livre)
  const resourceNodes: Cell[] = [];
  const gemNodes: GemNode[] = [];
  const apart = (c: Cell, d: number) => [...resourceNodes, ...gemNodes].every((o) => Math.max(Math.abs(o.cx - c.cx), Math.abs(o.cy - c.cy)) >= d);
  const clear = (c: Cell) => {
    for (let dy = -2; dy <= 3; dy++) for (let dx = -2; dx <= 3; dx++) if ((dx - 0.5) ** 2 + (dy - 0.5) ** 2 <= 7) set(c.cx + dx, c.cy + dy, Terrain.Plains);
  };
  const oil = (c: Cell) => {
    clear(c);
    resourceNodes.push(c);
  };
  const gem = (c: Cell, g: GemType) => {
    clear(c);
    gemNodes.push({ ...c, gem: g });
  };
  const cellOf = (p: { x: number; y: number }): Cell => ({ cx: Math.round(p.x), cy: Math.round(p.y) });
  /** Chão livre perto de um ponto de riqueza: terra, longe das bases, sem encostar noutra jazida. */
  const neutral = (list: readonly number[], i: number): Cell | null => {
    const [px, py] = [list[i]! * k, list[i + 1]! * k];
    let best: Cell | null = null;
    let bd = 99;
    around(Math.max(5, Math.min(size - 6, px)), Math.max(5, Math.min(size - 6, py)), 7, (x, y, d) => {
      if (d >= bd || x < 5 || y < 5 || x > size - 7 || y > size - 7 || nearBase(x, y) < 22 || !apart({ cx: x, cy: y }, 8)) return;
      for (let dy = -1; dy <= 2; dy++) for (let dx = -1; dx <= 2; dx++) if (get(x + dx, y + dy) === Terrain.Water) return;
      bd = d;
      best = { cx: x, cy: y };
    });
    return best;
  };
  const share = (list: readonly number[], add: (c: Cell) => void) => {
    const used = new Set<number>();
    for (const sp of spawns) {
      const order = list.map((_, i) => i).filter((i) => i % 2 === 0).sort((a, b) => Math.hypot(list[a]! * k - sp.cx, list[a + 1]! * k - sp.cy) - Math.hypot(list[b]! * k - sp.cx, list[b + 1]! * k - sp.cy));
      for (const i of order) {
        if (used.has(i)) continue;
        const c = neutral(list, i);
        if (!c) continue;
        used.add(i);
        add(c);
        break;
      }
    }
  };
  for (let s = 0; s < n; s++) {
    oil(cellOf(at(s, 3, 10)));
    oil(cellOf(at(s, -1, -11)));
    if (ctx.region(countries?.[s]) === 'oil') oil(cellOf(at(s, -8, 1)));
  }
  for (let s = 0; s < n; s++) {
    gem(cellOf(at(s, 10, -13)), 'jade');
    if (ctx.region(countries?.[s]) === 'mountains') gem(cellOf(at(s, -7, -13)), 'jade');
  }
  share(EUROPE_OIL, oil);
  share(EUROPE_GEMS, (c) => gem(c, 'diamond'));
  const onNode = (x: number, y: number) => [...resourceNodes, ...gemNodes].some((nd) => x >= nd.cx && x <= nd.cx + 1 && y >= nd.cy && y <= nd.cy + 1);
  paintKit((x, y) => !onNode(x, y));

  // --- passagens: cada bolsão de terra fechado por serra (vale, base, jazida) ganha um corte até o resto da sua terra
  openPockets(terrain, size, onNode);
  const seaNodes = sharedSeaNodes(terrain, size, spawns);
  return { width: size, height: size, cellSize: CELL_SIZE, seed: seed >>> 0, terrain, resourceNodes, gemNodes, ...(seaNodes.length ? { seaNodes } : {}), spawns, kind: 'europe' };
}

/**
 * Liga os bolsões andáveis da mesma massa de terra: do maior trecho, uma busca pela terra (rocha custa caro, água não
 * passa) chega a cada bolsão grande, e a rocha do caminho vira passagem.
 */
function openPockets(terrain: Terrain[], size: number, onNode: (x: number, y: number) => boolean): void {
  const near = (i: number) => {
    const x = i % size;
    return [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, i - size, i + size].filter((v) => v >= 0 && v < terrain.length);
  };
  const flood = (start: number, ok: (i: number) => boolean, mark: Int32Array, id: number) => {
    const out = [start];
    mark[start] = id;
    for (let q = 0; q < out.length; q++)
      for (const nb of near(out[q]!))
        if (!mark[nb] && ok(nb)) {
          mark[nb] = id;
          out.push(nb);
        }
    return out;
  };
  const passable = (i: number) => TERRAIN[terrain[i]!].passable;
  const land = new Int32Array(terrain.length);
  for (let start = 0, id = 1; start < terrain.length; start++) {
    if (land[start] || terrain[start] === Terrain.Water) continue;
    const mass = flood(start, (i) => terrain[i] !== Terrain.Water, land, id++);
    if (mass.length < 40) continue;
    const walk = new Int32Array(terrain.length);
    let w = 1;
    const parts = mass.filter(passable).flatMap((i) => (walk[i] ? [] : [flood(i, passable, walk, w++)])).sort((a, b) => b.length - a.length);
    if (parts.length < 2) continue;
    // 0-1: distância em rocha a partir do trecho principal
    const from = new Int32Array(terrain.length).fill(-2);
    let front = parts[0]!;
    for (const i of front) from[i] = -1;
    while (front.length) {
      const next: number[] = [];
      for (let q = 0; q < front.length; q++)
        for (const nb of near(front[q]!)) {
          if (from[nb] !== -2 || terrain[nb] === Terrain.Water) continue;
          from[nb] = front[q]!;
          if (passable(nb)) front.push(nb);
          else next.push(nb);
        }
      front = next;
    }
    for (const part of parts.slice(1)) {
      if (part.length < 12) continue;
      for (let i = part[0]!; i >= 0 && from[i]! !== -1; i = from[i]!) {
        for (const c of [i, i + 1, i + size]) if (c < terrain.length && c % size !== 0 && !passable(c) && terrain[c] !== Terrain.Water && !onNode(c % size, Math.floor(c / size))) terrain[c] = Terrain.Road;
      }
    }
  }
}
