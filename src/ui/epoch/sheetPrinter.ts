import { drawSheet, type Sheet, type SheetJob } from './mapSheet.ts';

/** Quem desenha as folhas: um Web Worker; sem ele (navegador antigo, falha ao abrir), a própria página. */
class SheetPrinter {
  private worker: Worker | null = null;
  private broken = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined';
  private readonly waiting = new Map<number, { job: SheetJob; done: (s: Sheet | null) => void }>();
  private next = 1;

  print(job: Omit<SheetJob, 'id'>): Promise<Sheet | null> {
    const full = { ...job, id: this.next++ };
    return new Promise((done) => {
      if (this.broken) return void this.here(full, done);
      this.waiting.set(full.id, { job: full, done });
      this.open()?.postMessage(full);
    });
  }

  private open(): Worker | null {
    if (this.worker) return this.worker;
    try {
      const w = new Worker(new URL('./map.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ id: number; sheet: ImageBitmap | null }>) => {
        const x = this.waiting.get(e.data.id);
        this.waiting.delete(e.data.id);
        if (!x) return e.data.sheet?.close();
        if (e.data.sheet) x.done(e.data.sheet);
        else this.here(x.job, x.done);
      };
      w.onerror = () => this.giveUp();
      return (this.worker = w);
    } catch {
      this.giveUp();
      return null;
    }
  }

  /** O Worker não abriu ou morreu: o que estava na fila sai pela página. */
  private giveUp(): void {
    this.broken = true;
    this.worker?.terminate();
    this.worker = null;
    for (const x of this.waiting.values()) this.here(x.job, x.done);
    this.waiting.clear();
  }

  private here(job: SheetJob, done: (s: Sheet | null) => void): void {
    drawSheet<HTMLCanvasElement>(job, (w, h) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      return { canvas, ctx: canvas.getContext('2d')! };
    }).then(done, () => done(null));
  }
}

export const printer = new SheetPrinter();
