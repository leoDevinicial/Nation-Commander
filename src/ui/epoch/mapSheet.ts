import { drawMap, loadWorldMap, type Ctx2D, type WorldMap } from './worldMap.ts';

/** Pedido de uma folha da carta: a vista, o tamanho em pixels de tela e a densidade. */
export interface SheetJob {
  id: number;
  epoch: 1 | 2;
  x: number;
  y: number;
  k: number;
  width: number;
  height: number;
  dpr: number;
  zoom: number;
  colors: Record<string, string> | null;
}
export type Sheet = ImageBitmap | HTMLCanvasElement;

interface Art {
  grain: ImageBitmap | null;
  clouds: ImageBitmap | null;
}
let art: Promise<Art> | null = null;
const picture = (src: string): Promise<ImageBitmap | null> =>
  fetch(src)
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
    .then((b) => createImageBitmap(b))
    .catch(() => null);

const paint = (ctx: Ctx2D, map: WorldMap, a: Art, j: SheetJob): void =>
  drawMap(ctx, map, { x: j.x, y: j.y, k: j.k }, {
    width: j.width,
    height: j.height,
    dpr: j.dpr,
    zoom: j.zoom,
    colors: j.colors,
    noCapitals: true,
    grain: a.grain && ctx.createPattern(a.grain, 'repeat'),
    clouds: a.clouds,
  });

/** Desenha a folha (mar, terra, fronteiras, papel e nuvens; sem nomes nem país escolhido) no contexto que `make` der. */
export async function drawSheet<C>(j: SheetJob, make: (w: number, h: number) => { canvas: C; ctx: Ctx2D }): Promise<C> {
  art ??= Promise.all([picture('/epoca/mapa-grao.webp'), picture('/epoca/nuvens.webp')]).then(([grain, clouds]) => ({ grain, clouds }));
  const [map, a] = await Promise.all([loadWorldMap(j.epoch), art]);
  const { canvas, ctx } = make(Math.round(j.width * j.dpr), Math.round(j.height * j.dpr));
  paint(ctx, map, a, j);
  return canvas;
}
