import labels from './mapLabels.json';
import { CAPITALS, GREAT_WAR_NATIONS } from '../../../shared/data/greatWar.ts';

/**
 * Mapa-múndi da Grande Guerra em canvas 2D: fronteiras de julho de 1914 e de setembro de 1939 (aproximadas, montadas do
 * Natural Earth por `scripts/epoca-fronteiras.py`) na projeção Wagner VII, que curva os polos como um globo aberto.
 * Unidade do mapa: a da projeção (largura ~5,33). Só desenho; quem decide a seleção é o `EpochMap`.
 */
export interface MapFeature {
  key: string;
  owner?: string;
  path: Path2D;
  box: [number, number, number, number];
}
export interface WorldMap {
  epoch: 1 | 2;
  features: MapFeature[];
  land: Path2D;
  outline: Path2D;
  grid: Path2D;
}
export interface View {
  /** Centro da tela, em unidades do mapa, e pixels por unidade. */
  x: number;
  y: number;
  k: number;
}

/** Meridiano central: o corte cai no Pacífico, no estreito de Bering, sem partir nenhum país. */
const LON0 = 11;
const RAD = Math.PI / 180;

export function project(lon: number, lat: number): [number, number] {
  let l = lon - LON0;
  if (l < -180) l += 360;
  const st = 0.90631 * Math.sin(lat * RAD);
  const ct = Math.sqrt(1 - st * st);
  const a = (l * RAD) / 3;
  const d = Math.sqrt(2 / (1 + ct * Math.cos(a)));
  return [2.66723 * ct * Math.sin(a) * d, -1.24104 * st * d];
}

/** Meios-eixos do mundo desenhado, em unidades do mapa. */
export const GLOBE = [2.82, 1.57] as const;

const cache = new Map<number, Promise<WorldMap>>();

export function loadWorldMap(epoch: 1 | 2): Promise<WorldMap> {
  let p = cache.get(epoch);
  if (!p) {
    p = fetch(`/epoca/world-${epoch === 1 ? 1914 : 1939}.json`).then(async (r) => {
      if (!r.ok) throw new Error(`mapa ${r.status}`);
      return build(epoch, (await r.json()) as Raw);
    });
    p.catch(() => cache.delete(epoch));
    cache.set(epoch, p);
  }
  return p;
}

interface Raw {
  scale: number;
  features: { k: string; o?: string; p: number[][][] }[];
}

function build(epoch: 1 | 2, raw: Raw): WorldMap {
  const land = new Path2D();
  const features = raw.features.map((f): MapFeature => {
    const path = new Path2D();
    const box: MapFeature['box'] = [9, 9, -9, -9];
    for (const poly of f.p)
      for (const ring of poly) {
        let x = 0;
        let y = 0;
        // o corte do mapa fica entre dois anéis (−169° e 191°): o anel inteiro vai para um lado só
        let sum = 0;
        for (let i = 0; i < ring.length; i += 2) {
          x += ring[i]!;
          sum += x;
        }
        const shift = sum / (ring.length / 2) / raw.scale < LON0 - 180 ? 360 : 0;
        x = 0;
        for (let i = 0; i < ring.length; i += 2) {
          x += ring[i]!;
          y += ring[i + 1]!;
          const lon = Math.max(LON0 - 180, x / raw.scale + shift);
          const [px, py] = project(lon, y / raw.scale);
          if (i) path.lineTo(px, py);
          else path.moveTo(px, py);
          box[0] = Math.min(box[0], px);
          box[1] = Math.min(box[1], py);
          box[2] = Math.max(box[2], px);
          box[3] = Math.max(box[3], py);
        }
        path.closePath();
      }
    land.addPath(path);
    return { key: f.k, owner: f.o, path, box };
  });
  const line = (p: Path2D, pts: [number, number][]) => pts.forEach(([a, b], i) => (i ? p.lineTo(...project(a, b)) : p.moveTo(...project(a, b))));
  const range = (a: number, b: number, s: number) => Array.from({ length: Math.round(Math.abs(b - a) / s) + 1 }, (_, i) => a + Math.sign(b - a) * s * i);
  const W = LON0 - 180;
  const E = LON0 + 179.999;
  // o contorno é o de um globo (convexo), um pouco maior que a projeção: sobra só mar gelado nos polos
  const outline = new Path2D();
  outline.ellipse(0, 0, GLOBE[0], GLOBE[1], 0, 0, Math.PI * 2);
  const grid = new Path2D();
  for (let lon = -165; lon <= 180; lon += 15) line(grid, range(-84, 84, 3).map((v) => [lon, v]));
  for (let lat = -75; lat <= 75; lat += 15) line(grid, range(W, W + 357, 3).map((v) => [v, lat]).concat([[E, lat]]) as [number, number][]);
  return { epoch, features, land, outline, grid };
}

/** Cores de atlas velho, escolhidas à mão para vizinhos não se confundirem; as colônias herdam a do dono, mais apagada. */
const TINT: Record<string, string> = {
  DEU: '#3f4043', AUH: '#a98a54', HUN: '#9b7a4a', AUT: '#5f8580', OTT: '#5d7356', TUR: '#5d7356', BGR: '#7f6b86', GBR: '#a4605a', FRA: '#51698a', RUS: '#66794f', SUN: '#8a3f38',
  ITA: '#64804f', USA: '#46607c', JPN: '#b08478', SRB: '#8c4c46', YUG: '#8c4c46', BEL: '#b48a43', ROU: '#b69c5b', GRC: '#6b91a3', PRT: '#57724f', ESP: '#b0784a', BRA: '#586b38',
  CAN: '#8e4a45', AUS: '#a98d5e', CHN: '#b09a6c', THA: '#7d6a92', POL: '#a8707a', FIN: '#8399a4', ALB: '#93803f',
};
const OTHER = '#6d685d';
const EPOCH_PAINT = {
  1: { sea: ['#33393a', '#1d2122'], ink: '#14100c', label: '#efe2c6', glow: null, grain: 0.95, warm: 'rgb(150 112 62 / 0.13)' },
  2: { sea: ['#2c3843', '#151b22'], ink: '#0b0c0e', label: '#efeadb', glow: 'rgb(196 214 230 / 0.6)', grain: 0.85, warm: 'rgb(90 104 122 / 0.08)' },
} as const;

/**
 * Nomes no mapa (`mapLabels.json`, gerado por `scripts/epoca-nomes.py`): cada um traz a maior caixa que cabe dentro do
 * desenho do país, em uma e em duas linhas ([x, y, largura, altura, giro]). O corpo sai do que cabe, até o teto do degrau.
 */
interface MapLabel {
  key: string;
  text: string;
  /** 0 = o maior país, 1 = grandes, 2 = os demais que jogam, 3 = fora do modo. */
  rank: number;
  boxes: number[][];
}
const LABELS: Record<1 | 2, MapLabel[]> = { 1: labels['1914'], 2: labels['1939'] };
/** Teto do corpo por degrau, na visão inteira: poucos tamanhos, para o mapa ler como um conjunto. */
const RANK_SIZE = [23, 19, 12.5, 10];
/** Altura da maiúscula da Besley, em relação ao corpo. */
const CAP_H = 0.7;

export interface DrawOptions {
  width: number;
  height: number;
  dpr: number;
  /** Aproximação relativa à visão inteira (decide os nomes). */
  zoom: number;
  selected?: string | null;
  labels?: boolean;
  /** Cor por país (camada de relações); sem ela, as cores do atlas. */
  colors?: Record<string, string> | null;
  grain?: CanvasPattern | null;
  clouds?: CanvasImageSource | null;
  /** Países pintados como o resto do mundo (os impérios que acabaram, na passagem de 1914 a 1939). */
  mute?: ReadonlySet<string>;
  /** Sem os pontos das capitais (a cena de 1914 a 1939 desenha os dela). */
  noCapitals?: boolean;
  /** Tinta de outra época (o mapa de 1939 em bronze, enquanto a cena não chega nele). */
  paint?: 1 | 2;
  /** Miniatura: só terra e cores. */
  plain?: boolean;
  /** Escala dos nomes (a carta ampliada é pequena e precisa de letra maior). */
  text?: number;
  translate?: (s: string) => string;
}

const mix = (hex: string, to: string, t: number): string => {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(p(hex, i) * (1 - t) + p(to, i) * t)).join(' ')})`;
};

/** Contexto 2D da página ou de um Web Worker (`mapWorker.ts`). */
export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function drawMap(ctx: Ctx2D, map: WorldMap, view: View, o: DrawOptions): void {
  const { width: W, height: H, dpr } = o;
  const ink = o.paint ?? map.epoch;
  const P = EPOCH_PAINT[ink];
  const { k } = view;
  const base = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const world = () => ctx.setTransform(k * dpr, 0, 0, k * dpr, (W / 2 - view.x * k) * dpr, (H / 2 - view.y * k) * dpr);
  const at = (x: number, y: number): [number, number] => [W / 2 + (x - view.x) * k, H / 2 + (y - view.y) * k];
  const px = 1 / k;
  base();
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = 'round';

  // mar: claro onde a luz bate, escuro na borda do mundo
  const [cx, cy] = at(-0.35, -0.3);
  const sea = ctx.createRadialGradient(cx, cy, 0, cx, cy, 2.9 * k);
  sea.addColorStop(0, P.sea[0]);
  sea.addColorStop(1, P.sea[1]);
  world();
  if (P.glow && !o.plain) {
    // aço: o mundo é um globo, com o fio de luz da atmosfera
    ctx.save();
    ctx.shadowColor = P.glow;
    ctx.shadowBlur = 26 * dpr;
    ctx.fillStyle = '#1a222b';
    ctx.fill(map.outline);
    ctx.restore();
  }
  ctx.save();
  ctx.clip(map.outline);
  base();
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, W, H);
  world();
  if (!o.plain) {
    ctx.strokeStyle = 'rgb(222 214 196 / 0.10)';
    ctx.lineWidth = 0.8 * px;
    ctx.stroke(map.grid);
    // rebaixo do litoral: a terra pousa no mar
    ctx.save();
    ctx.shadowColor = 'rgb(0 0 0 / 0.75)';
    ctx.shadowBlur = 9 * dpr;
    ctx.shadowOffsetY = 2 * dpr;
    ctx.fillStyle = P.ink;
    ctx.fill(map.land);
    ctx.restore();
  }
  const [x0, y0, x1, y1] = [view.x - W / 2 / k, view.y - H / 2 / k, view.x + W / 2 / k, view.y + H / 2 / k];
  const visible = map.features.filter((f) => f.box[0] < x1 && f.box[2] > x0 && f.box[1] < y1 && f.box[3] > y0);
  for (const f of visible) {
    const own = f.owner ?? f.key;
    const color = o.mute?.has(own) ? OTHER : o.colors ? (o.colors[own] ?? '#4c4a45') : (TINT[own] ?? OTHER);
    ctx.fillStyle = f.owner || (!TINT[own] && !o.colors) ? mix(color, ink === 1 ? '#4d463b' : '#40454a', f.owner ? 0.42 : 0.12) : color;
    ctx.fill(f.path);
  }
  ctx.strokeStyle = P.ink;
  ctx.lineWidth = (o.plain ? 0.5 : Math.min(1.5, 0.85 + 0.12 * o.zoom)) * px;
  for (const f of visible) ctx.stroke(f.path);
  if (!o.plain && o.grain) {
    base();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = o.grain;
    // o grão acompanha o mapa: refazer a carta em outra posição não troca o desenho do papel
    const [gx, gy] = at(0, 0);
    const paper = () => {
      ctx.translate(gx, gy);
      ctx.fillRect(-gx, -gy, W, H);
    };
    paper();
    ctx.save();
    world();
    ctx.clip(map.land);
    base();
    ctx.globalAlpha = P.grain;
    paper();
    ctx.restore();
    base();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = P.warm;
    ctx.fillRect(0, 0, W, H);
    // tinta velha: o conjunto perde saturação e luz
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = ink === 1 ? 'rgb(196 180 156)' : 'rgb(184 184 184)';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (o.selected) {
    world();
    drawSelected(ctx, selectedParts(map, o.selected), (o.plain ? 2 : 3.6) * px);
  }
  if (!o.plain && o.clouds) {
    const [ax, ay] = at(-2.7, -1.35);
    ctx.globalAlpha = ink === 1 ? 0.3 : 0.5;
    base();
    ctx.drawImage(o.clouds, ax, ay, 5.4 * k, 2.7 * k);
    ctx.globalAlpha = 1;
  }
  if (!o.plain) {
    // a borda do mundo escurece para dentro (curva do globo)
    world();
    for (const [w, a] of [[0.34, 0.1], [0.2, 0.13], [0.1, 0.17]] as const) {
      ctx.strokeStyle = `rgb(0 0 0 / ${a * (ink === 1 ? 0.8 : 1.15)})`;
      ctx.lineWidth = w;
      ctx.stroke(map.outline);
    }
  }
  ctx.restore();
  world();
  ctx.strokeStyle = ink === 1 ? 'rgb(196 160 104 / 0.6)' : 'rgb(206 220 232 / 0.55)';
  ctx.lineWidth = (o.plain ? 0.6 : 1.4) * px;
  ctx.stroke(map.outline);
  base();
  const taken = o.labels ? drawLabels(ctx, map.epoch, at, k, o, P.label) : [];
  if (!o.plain && !o.noCapitals) drawCapitals(ctx, map.epoch, at, o, taken);
}

export const selectedParts = (map: WorldMap, key: string): MapFeature[] => map.features.filter((f) => f.key === key);

/** Contorno claro do país escolhido, em unidades do mapa: fica por dentro da fronteira, sem invadir o vizinho. */
export function drawSelected(ctx: Ctx2D, parts: MapFeature[], width: number): void {
  for (const f of parts) {
    ctx.save();
    ctx.clip(f.path);
    ctx.fillStyle = 'rgb(255 240 205 / 0.10)';
    ctx.fill(f.path);
    ctx.strokeStyle = '#f3e4bd';
    ctx.lineWidth = width;
    ctx.stroke(f.path);
    ctx.restore();
  }
}

/** Nomes e capitais por cima da carta pronta: texto sempre nítido, refeito a cada quadro pelo `MapSurface`. */
export function drawWriting(ctx: CanvasRenderingContext2D, epoch: 1 | 2, view: View, o: DrawOptions): void {
  const at = (x: number, y: number): [number, number] => [o.width / 2 + (x - view.x) * view.k, o.height / 2 + (y - view.y) * view.k];
  ctx.setTransform(o.dpr, 0, 0, o.dpr, 0, 0);
  drawCapitals(ctx, epoch, at, o, o.labels ? drawLabels(ctx, epoch, at, view.k, o, EPOCH_PAINT[epoch].label) : []);
}

/** Larguras de texto já medidas (medir era o que mais pesava nos nomes); zeradas quando a fonte termina de chegar. */
const widths = new Map<string, number>();
export const forgetWidths = (): void => widths.clear();
function widthOf(ctx: Ctx2D, text: string): number {
  const key = `${ctx.font}|${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    if (widths.size > 4000) widths.clear();
    widths.set(key, (w = ctx.measureText(text).width));
  }
  return w;
}

/** Quebra em duas linhas no espaço que mais equilibra as duas. */
function halves(text: string): string[] | null {
  const w = text.split(' ');
  if (w.length < 2) return null;
  let best: string[] | null = null;
  for (let i = 1; i < w.length; i++) {
    const cut = [w.slice(0, i).join(' '), w.slice(i).join(' ')];
    if (!best || Math.max(cut[0]!.length, cut[1]!.length) < Math.max(best[0]!.length, best[1]!.length)) best = cut;
  }
  return best;
}

/** Só os nomes dos países que passam no filtro, por cima de um mapa já desenhado (na mesma vista). */
export function drawNames(ctx: CanvasRenderingContext2D, epoch: 1 | 2, view: View, o: DrawOptions, only: (key: string) => boolean): void {
  ctx.setTransform(o.dpr, 0, 0, o.dpr, 0, 0);
  drawLabels(ctx, epoch, (x, y) => [o.width / 2 + (x - view.x) * view.k, o.height / 2 + (y - view.y) * view.k], view.k, o, EPOCH_PAINT[o.paint ?? epoch].label, only);
}

function drawLabels(ctx: Ctx2D, epoch: 1 | 2, at: (x: number, y: number) => [number, number], k: number, o: DrawOptions, color: string, only?: (key: string) => boolean): Rect[] {
  const taken: Rect[] = [];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const spaced = 'letterSpacing' in ctx;
  const fit = o.text ?? Math.max(0.7, Math.min(1.15, o.width / 1600));
  for (const l of LABELS[epoch]) {
    if (only && !only(l.key)) continue;
    const caps = l.rank < 2;
    const track = caps ? 0.13 : 0.04;
    const lead = caps ? 1.12 : 1.06;
    // Besley nas duas épocas: é a letra do mapa; a League Gothic só cuida dos painéis do aço
    const font = (s: number) => `${l.rank < 3 ? 700 : 500} ${s}px Besley, Rockwell, Georgia, serif`;
    const said = o.translate ? o.translate(l.text) : l.text;
    const whole = caps ? said.toUpperCase() : said;
    // nome muito inclinado chama mais o olho que os vizinhos: um degrau menor devolve o peso
    const top = RANK_SIZE[l.rank]! * fit * Math.min(o.zoom, 4) ** 0.7 * (Math.abs(l.boxes[0]![4]!) > 30 ? 0.8 : 1);
    ctx.font = font(100);
    if (spaced) ctx.letterSpacing = '0px';
    let pick: { size: number; lines: string[]; box: number[]; em: number } | null = null;
    for (const lines of [halves(whole), [whole]]) {
      if (!lines) continue;
      // sem caixa própria para duas linhas (nome de uma palavra só em português), vale a de uma
      const box = l.boxes[lines.length - 1] ?? l.boxes[0]!;
      const em = Math.max(...lines.map((t) => widthOf(ctx, t) / 100 + track * (t.length - 1)));
      const size = Math.min(top, (box[2]! * k * 0.88) / em, (box[3]! * k * 0.9) / (CAP_H + lead * (lines.length - 1)));
      if (!pick || size > pick.size * 1.02) pick = { size, lines, box, em };
    }
    if (!pick || pick.size < (o.text ? 6.5 : 7.5)) continue;
    const { size, lines, box } = pick;
    const [cx, y] = at(box[0]!, box[1]!);
    let x = cx;
    if (o.text && !box[4]) {
      // no quadro da Europa, país cortado pela moldura: o nome recua para dentro em vez de encostar nela
      const half = (pick.em * size) / 2 + 9;
      if (x < o.width && x > o.width - half) x = o.width - half;
    }
    if (x < -120 || y < -60 || x > o.width + 120 || y > o.height + 60) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(box[4]! * RAD);
    ctx.font = font(size);
    if (spaced) ctx.letterSpacing = `${(size * track).toFixed(2)}px`;
    // o espaçamento sobra depois da última letra: meio passo para o lado devolve o centro
    const dx = spaced ? (size * track) / 2 : 0;
    const first = (CAP_H - lead * (lines.length - 1)) / 2;
    ctx.lineWidth = Math.max(1.6, size * 0.13);
    ctx.strokeStyle = 'rgb(16 12 8 / 0.32)';
    ctx.fillStyle = l.rank < 3 ? color : 'rgb(226 216 194 / 0.72)';
    for (const pass of ['strokeText', 'fillText'] as const) lines.forEach((t, i) => ctx[pass](t, dx, (first + lead * i) * size));
    ctx.restore();
    // área ocupada, em quadrados ao longo da linha (acompanha o giro), para os nomes das capitais desviarem
    const h = size * (CAP_H + lead * (lines.length - 1)) + 4;
    const w = pick.em * size;
    const n = Math.max(1, Math.ceil(w / h));
    for (let i = 0; i < n; i++) {
      const d = ((i + 0.5) / n - 0.5) * w;
      const [tx, ty] = [x + d * Math.cos(box[4]! * RAD), y + d * Math.sin(box[4]! * RAD)];
      taken.push([tx - h / 2, ty - h / 2, tx + h / 2, ty + h / 2]);
    }
  }
  return taken;
}

type Rect = [x0: number, y0: number, x1: number, y1: number];
/** Aproximação em que os nomes das capitais aparecem; antes dela, só o do país escolhido. */
const CAPITAL_ZOOM = 2.4;

/**
 * Capitais: anel e ponto, a convenção dos atlas. A do país escolhido fica em latão, maior e sempre com nome; as outras
 * ganham nome ao aproximar, quando há espaço livre em volta.
 */
function drawCapitals(ctx: Ctx2D, epoch: 1 | 2, at: (x: number, y: number) => [number, number], o: DrawOptions, taken: Rect[]): void {
  const list = CAPITALS[epoch]
    .map((c) => ({ ...c, on: c.key === o.selected, p: at(...project(c.lon, c.lat)) }))
    .filter(({ p: [x, y] }) => x > -20 && y > -20 && x < o.width + 20 && y < o.height + 20)
    .sort((a, b) => Number(b.on) - Number(a.on));
  const r = Math.min(3.6, 1.9 + 0.35 * o.zoom);
  for (const { p, on } of list) {
    const [x, y] = p;
    const q = on ? r + 1.1 : r;
    taken.push([x - q - 1, y - q - 1, x + q + 1, y + q + 1]);
    const disc = (radius: number, color: string) => {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    };
    disc(q + 1, 'rgb(14 11 8 / 0.85)');
    disc(q, on ? '#f0c878' : '#efe2c6');
    disc(q * 0.62, '#1a1510');
    disc(q * 0.34, on ? '#f0c878' : '#efe2c6');
  }
  if (!o.labels) return;
  const size = Math.min(13, 9 + 0.7 * o.zoom) * (o.text ? 0.9 : 1);
  ctx.textAlign = 'left';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  for (const { p, on, name } of list) {
    if (!on && (o.text || o.zoom < CAPITAL_ZOOM)) continue;
    const said = o.translate ? o.translate(name) : name;
    ctx.font = `${on ? 700 : 500} ${size}px Besley, Rockwell, Georgia, serif`;
    const w = widthOf(ctx, said);
    const h = size * CAP_H;
    const g = r + 4;
    const [x, y] = p;
    const spots = [[x + g, y - h / 2], [x - g - w, y - h / 2], [x - w / 2, y - g - h], [x - w / 2, y + g], [x + g * 0.7, y - g - h * 0.6], [x + g * 0.7, y + g * 0.6], [x - g * 0.7 - w, y - g - h * 0.6], [x - g * 0.7 - w, y + g * 0.6]] as const;
    const over = ([a, b]: readonly [number, number]) =>
      taken.reduce((n, t) => n + Math.max(0, Math.min(a + w + 2, t[2]) - Math.max(a - 2, t[0])) * Math.max(0, Math.min(b + h + 2, t[3]) - Math.max(b - 2, t[1])), 0) + (a < 4 || b < 4 || a + w > o.width - 4 || b + h > o.height - 4 ? 1e4 : 0);
    const best = spots.map((s) => ({ s, n: over(s) })).sort((a, b) => a.n - b.n)[0]!;
    if (best.n > 0 && !on) continue;
    const [a, b] = best.s;
    taken.push([a, b, a + w, b + h]);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgb(14 11 8 / 0.8)';
    ctx.strokeText(said, a, b + h);
    ctx.fillStyle = on ? '#f0c878' : 'rgb(239 226 198 / 0.92)';
    ctx.fillText(said, a, b + h);
  }
}

/** Capital tocada: o país dela, quando o toque cai em cima do ponto (os pequenos são difíceis de acertar). */
export function pickCapital(epoch: 1 | 2, x: number, y: number, reach: number): string | null {
  let best: string | null = null;
  for (const c of CAPITALS[epoch]) {
    const [cx, cy] = project(c.lon, c.lat);
    const d = Math.hypot(cx - x, cy - y);
    if (d < reach) [best, reach] = [c.key, d];
  }
  return best;
}

/** País sob o ponto (coordenadas do mapa): a peça e o dono dela. */
export function pick(ctx: CanvasRenderingContext2D, map: WorldMap, x: number, y: number): MapFeature | null {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const hit = map.features.find((f) => x >= f.box[0] && x <= f.box[2] && y >= f.box[1] && y <= f.box[3] && ctx.isPointInPath(f.path, x, y)) ?? null;
  ctx.restore();
  return hit;
}

export const nationKeys = (epoch: 1 | 2): string[] => GREAT_WAR_NATIONS.map((n) => n.stages[epoch - 1]!.key);
