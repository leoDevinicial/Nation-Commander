import type { Quad } from './historia.ts';

/**
 * Filme da virada (25/12, `docs/FILME_DA_VIRADA.md`): imagens de arquivo de 1918 a 1939 que viram o jogo. O vídeo vai
 * mudo e sem letras; as legendas (quatro línguas), o grão e as facetas da passagem são desenhados por cima, e o som toca
 * pelo `AudioService`, no volume do jogador.
 */
const DIR = '/epoca/filme/1914-1939';
/** Fim do vídeo, em segundos; daí em diante o relógio segue sozinho até as facetas sumirem. */
export const FILM_END = 57;
/** As facetas brancas começam a cobrir a tela, a cobrem toda (o jogo volta por baixo) e acabam de sumir. */
export const FACETS = { from: 56, full: 56.68, gone: 57.95 } as const;
/** A cena 3D fica parada enquanto ninguém a vê: depois de trocar as tropas de época, e até pouco antes de aparecer. */
export const STILL = { from: 6, to: 54 } as const;
/** O grão da película sai quando a imagem já virou low poly. */
export const GRAIN_END = 51.6;
/** Sem começar (ou parado) por este tempo, a cena do mapa-múndi entra no lugar do vídeo. */
export const STALL_MS = 8000;

export interface Cue {
  from: number;
  to: number;
  text: Quad;
  sub?: Quad;
  /** No meio do quadro (abertura), embaixo sobre a imagem, ou o título da Segunda. */
  at: 'mid' | 'low' | 'title';
}

/** Só datas e fatos. As cenas da rua (1918) e do B-17 (por volta de 1943) nunca levam data própria. */
export const CUES: readonly Cue[] = [
  {
    from: 0.35,
    to: 4.1,
    at: 'mid',
    text: ['11 de novembro de 1918', 'November 11, 1918', '11 de noviembre de 1918', '11 novembre 1918'],
    sub: ['As armas se calam.', 'The guns fall silent.', 'Las armas callan.', 'Les armes se taisent.'],
  },
  { from: 17.75, to: 19.4, at: 'low', text: ['Versalhes, 28 de junho de 1919', 'Versailles, June 28, 1919', 'Versalles, 28 de junio de 1919', 'Versailles, 28 juin 1919'] },
  {
    from: 22.5,
    to: 25.75,
    at: 'low',
    text: ['Impérios acabam. Países nascem.', 'Empires end. Nations are born.', 'Caen imperios. Nacen países.', 'Des empires s’effacent. Des pays naissent.'],
  },
  { from: 26.5, to: 28.8, at: 'low', text: ['Vinte anos para reconstruir.', 'Twenty years to rebuild.', 'Veinte años para reconstruir.', 'Vingt ans pour reconstruire.'] },
  {
    from: 41.35,
    to: 44.2,
    at: 'low',
    text: ['1º de setembro de 1939', 'September 1, 1939', '1 de septiembre de 1939', '1er septembre 1939'],
    sub: ['A guerra volta à Europa.', 'War returns to Europe.', 'La guerra vuelve a Europa.', 'La guerre revient en Europe.'],
  },
  {
    from: 52.75,
    to: 56,
    at: 'title',
    text: ['1939', '1939', '1939', '1939'],
    sub: ['Segunda Guerra Mundial', 'Second World War', 'Segunda Guerra Mundial', 'Seconde Guerre mondiale'],
  },
];

export const cueAt = (t: number): number => CUES.findIndex((c) => t >= c.from && t < c.to);

/** Celular, tela pequena, internet lenta ou economia de dados: 720p (1,5 Mbps; o de 1080p pede 3). */
export function filmSize(): 720 | 1080 {
  const net = (navigator as { connection?: { saveData?: boolean; downlink?: number } }).connection;
  return net?.saveData || (net?.downlink ?? 10) < 6 || matchMedia('(pointer: coarse)').matches || Math.max(screen.width, screen.height) * devicePixelRatio < 1500 ? 720 : 1080;
}
export const filmUrl = (size: 720 | 1080): string => `${DIR}-${size}.mp4`;
export const FILM_SOUND = `${DIR}.m4a`;

let ready: { stop: AbortController; url: string | null } | null = null;

/**
 * Baixa o filme inteiro antes da hora, para ninguém esperar o vídeo: quase 4 minutos antes, no primeiro aviso do
 * armistício (`EpochCountdown`), sem disputar a rede com a partida; e na escolha do país, para quem voltou no meio.
 */
export function prepareFilm(): void {
  if (ready) return;
  const mine = (ready = { stop: new AbortController(), url: null as string | null });
  fetch(filmUrl(filmSize()), { signal: mine.stop.signal, priority: 'low' })
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
    .then((b) => {
      if (ready === mine) mine.url = URL.createObjectURL(b);
    })
    .catch(() => {
      if (ready === mine) ready = null;
    });
}

/** Endereço para tocar agora: o que já está na memória ou, se ainda não chegou inteiro, direto do servidor. */
export function takeFilm(): string {
  if (ready?.url) return ready.url;
  ready?.stop.abort();
  ready = null;
  return filmUrl(filmSize());
}

export function dropFilm(): void {
  if (ready?.url) URL.revokeObjectURL(ready.url);
  ready?.stop.abort();
  ready = null;
}

// ------------------------------------------------------------ pular só depois da primeira vez

/** O filme de arquivo e a cena do mapa que entra no lugar dele contam separado: quem só viu o mapa ainda não viu o filme. */
export type Scene = 'film' | 'map';
const seenKey = (s: Scene): string => `nc.virada.visto.${s}`;
/** Sem armazenamento no navegador, vale para esta visita. */
const seenNow = new Set<Scene>();

export function sceneSeen(s: Scene): boolean {
  if (seenNow.has(s)) return true;
  try {
    return localStorage.getItem(seenKey(s)) === '1';
  } catch {
    return false;
  }
}

/** Só quando a cena chega ao fim sem ser pulada: fechar a página no meio não conta. */
export function markSceneSeen(s: Scene): void {
  seenNow.add(s);
  try {
    localStorage.setItem(seenKey(s), '1');
  } catch {
    // fica só na memória
  }
}

// ------------------------------------------------------------ facetas brancas da passagem

export interface Facet {
  pts: readonly [number, number, number, number, number, number];
  rgb: string;
  /** Quando aparece e quando some. */
  in: number;
  out: number;
}

const smooth = (x: number): number => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};
export const facetAlpha = (f: Facet, t: number): number => smooth((t - f.in) / 0.2) * (1 - smooth((t - f.out) / 0.3));

/** Triângulos de uma malha torta que cobre a tela: entram de baixo para cima e se abrem do centro para fora. */
export function facetsFor(w: number, h: number): Facet[] {
  let s = 12;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const cell = Math.max(44, Math.max(w, h) / 24);
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  const grid: [number, number][] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const edgeX = i === 0 || i === cols;
      const edgeY = j === 0 || j === rows;
      grid.push([(i / cols) * w + (edgeX ? 0 : (rnd() - 0.5) * cell * 0.8), (j / rows) * h + (edgeY ? 0 : (rnd() - 0.5) * cell * 0.8)]);
    }
  const out: Facet[] = [];
  const add = (a: [number, number], b: [number, number], c: [number, number]) => {
    const x = (a[0] + b[0] + c[0]) / 3 / w;
    const y = (a[1] + b[1] + c[1]) / 3 / h;
    const cloud = Math.sin(x * 7.9 + 1) * Math.cos(y * 6.5 + 0.4) * 0.5 + 0.5;
    const v = 0.93 + 0.075 * rnd() - 0.05 * y;
    const tone = (k: number) => Math.round(255 * Math.min(1, v + k));
    out.push({
      pts: [...a, ...b, ...c],
      rgb: `rgb(${tone(-0.04)} ${tone(-0.008)} ${tone(0.016)})`,
      in: FACETS.from + 0.42 * (0.55 * (1 - 0.6 * y) + 0.45 * cloud) + rnd() * 0.06,
      out: FACETS.full + 0.06 + 0.62 * Math.min(1, Math.hypot(x - 0.5, (y - 0.5) * 0.7) * 1.25) + rnd() * 0.12,
    });
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const [a, b, c, d] = [grid[j * (cols + 1) + i]!, grid[j * (cols + 1) + i + 1]!, grid[(j + 1) * (cols + 1) + i]!, grid[(j + 1) * (cols + 1) + i + 1]!];
      if (rnd() < 0.5) {
        add(a, b, c);
        add(b, d, c);
      } else {
        add(a, b, d);
        add(a, d, c);
      }
    }
  return out;
}

export function drawFacets(g: CanvasRenderingContext2D, facets: readonly Facet[], t: number): void {
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.lineWidth = 1.2;
  for (const f of facets) {
    const a = facetAlpha(f, t);
    if (a <= 0.004) continue;
    const [x1, y1, x2, y2, x3, y3] = f.pts;
    g.globalAlpha = a;
    g.fillStyle = g.strokeStyle = f.rgb;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.lineTo(x3, y3);
    g.closePath();
    g.fill();
    // o contorno da mesma cor fecha a emenda entre vizinhas
    if (a > 0.98) g.stroke();
  }
  g.globalAlpha = 1;
}
