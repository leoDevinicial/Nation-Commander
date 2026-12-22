import { GREAT_WAR_NATIONS } from '../../../shared/data/greatWar.ts';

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
  DEU: '#3f4043', AUH: '#a98a54', HUN: '#9b7a4a', OTT: '#5d7356', TUR: '#5d7356', BGR: '#7f6b86', GBR: '#a4605a', FRA: '#51698a', RUS: '#66794f', SUN: '#8a3f38',
  ITA: '#64804f', USA: '#46607c', JPN: '#b08478', SRB: '#8c4c46', YUG: '#8c4c46', BEL: '#b48a43', ROU: '#b69c5b', GRC: '#6b91a3', PRT: '#57724f', BRA: '#586b38',
  CAN: '#8e4a45', AUS: '#a98d5e', CHN: '#b09a6c', THA: '#7d6a92', POL: '#a8707a', FIN: '#8399a4',
};
const OTHER = '#6d685d';
const EPOCH_PAINT = {
  1: { sea: ['#33393a', '#1d2122'], ink: '#14100c', label: '#efe2c6', glow: null, grain: 0.95, warm: 'rgb(150 112 62 / 0.13)' },
  2: { sea: ['#2c3843', '#151b22'], ink: '#0b0c0e', label: '#efeadb', glow: 'rgb(196 214 230 / 0.6)', grain: 0.85, warm: 'rgb(90 104 122 / 0.08)' },
} as const;

/** Nome no mapa: onde, tamanho (px na visão inteira), inclinação e a partir de qual aproximação aparece. */
type Label = [key: string, text: string, lon: number, lat: number, size: number, from?: number, turn?: number];
const LABELS: Record<1 | 2, Label[]> = {
  1: [
    ['RUS', 'Império|Russo', 98, 61, 25], ['USA', 'Estados|Unidos', -99, 40, 17], ['CAN', 'Canadá', -107, 57, 18], ['BRA', 'Brasil', -52, -10, 20], ['CHN', 'China', 104, 34, 20], ['AUS', 'Austrália', 134, -25, 18],
    ['OTT', 'Império|Otomano', 34.5, 38.9, 6.4, 1.5], ['DEU', 'Império|Alemão', 10.6, 51.3, 6.6, 1.5], ['AUH', 'Áustria-Hungria', 18.6, 47.4, 5.6, 1.5], ['FRA', 'França', 2.4, 46.8, 7.6, 1.5], ['GBR', 'Reino|Unido', -1.6, 53, 4.6, 1.7], ['ITA', 'Itália', 12.6, 42.7, 5, 1.7, 38],
    ['JPN', 'Japão', 138.6, 36.6, 7, 1.5, -38], ['THA', 'Sião', 101.6, 15.4, 7.4, 1.3], ['FIN', 'Finlândia', 26.6, 63.6, 5.4, 1.7], ['POL', 'Polônia', 21.1, 52, 3.8, 2.2], ['PRT', 'Portugal', -8.1, 39.6, 3.1, 2.8, -84], ['GRC', 'Grécia', 22, 39.4, 3.4, 2.6],
    ['BGR', 'Bulgária', 25.2, 42.6, 3.5, 2.6], ['ROU', 'Romênia', 25.8, 44.5, 3.4, 2.6], ['SRB', 'Sérvia', 21.2, 43.4, 3, 2.8], ['BEL', 'Bélgica', 4.6, 50.6, 2.3, 3.2],
    ['', 'Espanha', -3.6, 40, 6, 1.9], ['', 'Argentina', -65.5, -35.5, 10.5, 1.0], ['', 'México', -103, 24.5, 9.5, 1.0, 28], ['', 'Pérsia', 54, 32.6, 8.5, 1.25], ['', 'Índia|Britânica', 78.6, 22.5, 10.5], ['', 'Suécia', 15.4, 62.2, 4.4, 2, -66], ['', 'Etiópia', 39.6, 8.4, 7, 1.4], ['', 'África Ocidental|Francesa', -2, 16.6, 8, 1.15], ['', 'Congo|Belga', 23.4, -2.8, 8.5, 1.05], ['', 'Índias Orientais Holandesas', 116, -1.2, 7, 1.4], ['', 'África do Sul', 23.6, -30.4, 6.6, 1.3],
  ],
  2: [
    ['SUN', 'União|Soviética', 95, 61, 27], ['USA', 'Estados|Unidos', -99, 40, 19], ['CAN', 'Canadá', -107, 57, 20], ['BRA', 'Brasil', -52, -10, 23], ['CHN', 'China', 104, 34, 22], ['AUS', 'Austrália', 134, -25, 20],
    ['DEU', 'Alemanha', 11, 51, 7, 1.5], ['FRA', 'França', 2.4, 46.8, 8.4, 1.5], ['GBR', 'Reino|Unido', -1.6, 53, 5.2, 1.7], ['ITA', 'Itália', 12.6, 42.7, 5.4, 1.7, 38], ['TUR', 'Turquia', 35, 39, 8.4, 1.5], ['JPN', 'Japão', 138.6, 36.6, 7.6, 1.5, -38], ['THA', 'Tailândia', 101.6, 15.6, 5.6, 1.5], ['FIN', 'Finlândia', 26.4, 63.6, 6, 1.7],
    ['POL', 'Polônia', 21.8, 51.9, 5.8, 1.7], ['HUN', 'Hungria', 19.9, 47.3, 3.7, 2.4], ['ROU', 'Romênia', 25.6, 45.8, 5, 2], ['YUG', 'Iugoslávia', 18.9, 44.1, 4, 2.2], ['BGR', 'Bulgária', 25.2, 42.6, 3.8, 2.6], ['GRC', 'Grécia', 22, 39.4, 3.7, 2.6], ['BEL', 'Bélgica', 4.6, 50.6, 2.5, 3.2], ['PRT', 'Portugal', -8.1, 39.6, 3.4, 2.8, -84],
    ['', 'Espanha', -3.6, 40, 6.6, 1.9], ['', 'Argentina', -65.5, -35.5, 12, 1.0], ['', 'México', -103, 24.5, 10.5, 1.0, 28], ['', 'Irã', 54, 32.6, 10, 1.25], ['', 'Índia|Britânica', 78.6, 22.5, 11.5], ['', 'Suécia', 15.4, 62.2, 5, 2, -66], ['', 'África Ocidental|Francesa', -2, 16.6, 9, 1.15], ['', 'Congo|Belga', 23.4, -2.8, 9.5, 1.05], ['', 'Índias Orientais Holandesas', 116, -1.2, 8, 1.4], ['JPN', 'Manchúria', 126, 46, 7, 1.5], ['', 'África do Sul', 23.6, -30.4, 7.4, 1.3], ['', 'Líbia', 17.6, 27, 9, 1.2],
  ],
};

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

export function drawMap(ctx: CanvasRenderingContext2D, map: WorldMap, view: View, o: DrawOptions): void {
  const { width: W, height: H, dpr } = o;
  const P = EPOCH_PAINT[map.epoch];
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
    const color = o.colors ? (o.colors[own] ?? '#4c4a45') : (TINT[own] ?? OTHER);
    ctx.fillStyle = f.owner || (!TINT[own] && !o.colors) ? mix(color, map.epoch === 1 ? '#4d463b' : '#40454a', f.owner ? 0.42 : 0.12) : color;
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
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    world();
    ctx.clip(map.land);
    base();
    ctx.globalAlpha = P.grain;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = P.warm;
    ctx.fillRect(0, 0, W, H);
    // tinta velha: o conjunto perde saturação e luz
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = map.epoch === 1 ? 'rgb(196 180 156)' : 'rgb(184 184 184)';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
  const sel = o.selected ? map.features.filter((f) => f.key === o.selected) : [];
  for (const f of sel) {
    world();
    // o contorno claro fica por dentro da fronteira, sem invadir o vizinho
    ctx.save();
    ctx.clip(f.path);
    ctx.fillStyle = 'rgb(255 240 205 / 0.10)';
    ctx.fill(f.path);
    ctx.strokeStyle = '#f3e4bd';
    ctx.lineWidth = (o.plain ? 2 : 3.6) * px;
    ctx.stroke(f.path);
    ctx.restore();
  }
  if (!o.plain && o.clouds) {
    const [ax, ay] = at(-2.7, -1.35);
    ctx.globalAlpha = map.epoch === 1 ? 0.3 : 0.5;
    base();
    ctx.drawImage(o.clouds, ax, ay, 5.4 * k, 2.7 * k);
    ctx.globalAlpha = 1;
  }
  if (!o.plain) {
    // a borda do mundo escurece para dentro (curva do globo)
    world();
    for (const [w, a] of [[0.34, 0.1], [0.2, 0.13], [0.1, 0.17]] as const) {
      ctx.strokeStyle = `rgb(0 0 0 / ${a * (map.epoch === 1 ? 0.8 : 1.15)})`;
      ctx.lineWidth = w;
      ctx.stroke(map.outline);
    }
  }
  ctx.restore();
  world();
  ctx.strokeStyle = map.epoch === 1 ? 'rgb(196 160 104 / 0.6)' : 'rgb(206 220 232 / 0.55)';
  ctx.lineWidth = (o.plain ? 0.6 : 1.4) * px;
  ctx.stroke(map.outline);
  base();
  if (o.labels) drawLabels(ctx, map.epoch, at, o, P.label);
}

function drawLabels(ctx: CanvasRenderingContext2D, epoch: 1 | 2, at: (x: number, y: number) => [number, number], o: DrawOptions, color: string): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fit = o.text ?? Math.max(0.62, Math.min(1.15, o.width / 1600));
  for (const [key, text, lon, lat, size, from = 0, turn = 0] of LABELS[epoch]) {
    if (o.zoom < from) continue;
    const s = size * fit * (from ? Math.min(o.zoom, 6) : Math.min(o.zoom, 3) ** 0.75);
    if (s < 7.5) continue;
    const [x, y] = at(...project(lon, lat));
    if (x < -80 || y < -40 || x > o.width + 80 || y > o.height + 40) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn * RAD);
    // Besley nas duas épocas: é a letra do mapa; a League Gothic só cuida dos painéis do aço
    ctx.font = `${key ? 700 : 500} ${s}px Besley, Rockwell, Georgia, serif`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(s * (size > 12 ? 0.16 : 0.07)).toFixed(1)}px`;
    const lines = (o.translate ? o.translate(text.replace('|', ' ')) : text.replace('|', ' ')) === text.replace('|', ' ') ? text.split('|') : [o.translate!(text.replace('|', ' '))];
    lines.forEach((l, i) => {
      const t = size > 12 ? l.toUpperCase() : l;
      const ly = (i - (lines.length - 1) / 2) * s * 1.18;
      ctx.lineWidth = Math.max(2, s * 0.2);
      ctx.strokeStyle = 'rgb(16 12 8 / 0.3)';
      ctx.strokeText(t, 0, ly);
      ctx.fillStyle = key ? color : 'rgb(226 216 194 / 0.72)';
      ctx.fillText(t, 0, ly);
    });
    ctx.restore();
  }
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
