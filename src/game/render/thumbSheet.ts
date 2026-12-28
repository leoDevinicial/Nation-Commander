/** Uma folha de miniaturas a recortar: `sheet` quadrados de `size` por lado, `count` deles ocupados. */
export interface ThumbSheet {
  id: number;
  px: Uint8Array;
  size: number;
  sheet: number;
  count: number;
}

/** Copia um quadrado da folha (que vem da placa de baixo para cima) para `out`, de cima para baixo. */
export function cellPixels(out: Uint8ClampedArray, px: Uint8Array, size: number, cell = 0, sheet = 1): void {
  const x0 = (cell % sheet) * size;
  const y0 = Math.floor(cell / sheet) * size;
  for (let y = 0; y < size; y++) {
    const from = ((y0 + size - 1 - y) * size * sheet + x0) * 4;
    out.set(px.subarray(from, from + size * 4), y * size * 4);
  }
}

/** Quantas miniaturas fotografar neste quadro: `rush` (cena ainda coberta) anda depressa; com a partida à vista, uma. Nunca passa da folha. */
export const shotsNow = (rush: boolean, perFrame: number, used: number, sheetCells: number): number => Math.min(rush ? perFrame : 1, sheetCells - used);

/** Recorta folhas num Web Worker que vive só enquanto há miniaturas a fazer. Sem ele, `cut` devolve nulo e a página faz o serviço. */
export class SheetCutter {
  private worker: Worker | null = null;
  private waiting = new Map<number, (urls: string[] | null) => void>();
  private id = 0;

  constructor(make: () => Worker) {
    try {
      if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return;
      this.worker = make();
      this.worker.onmessage = (e: MessageEvent<{ id: number; urls: string[] | null }>) => {
        this.waiting.get(e.data.id)?.(e.data.urls);
        this.waiting.delete(e.data.id);
      };
      this.worker.onerror = () => this.close();
    } catch {
      this.worker = null;
    }
  }

  cut(px: Uint8Array, size: number, sheet: number, count: number): Promise<string[] | null> {
    const w = this.worker;
    if (!w) return Promise.resolve(null);
    const id = ++this.id;
    return new Promise((ok) => {
      this.waiting.set(id, ok);
      // cópia de propósito (sem transferir): se o worker falhar, a página ainda tem os pixels
      w.postMessage({ id, px, size, sheet, count } satisfies ThumbSheet);
    });
  }

  close(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const ok of this.waiting.values()) ok(null);
    this.waiting.clear();
  }
}
