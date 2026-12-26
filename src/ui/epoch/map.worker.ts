import { drawSheet, type SheetJob } from './mapSheet.ts';

/**
 * Folhas do mapa da Grande Guerra fora da página: sombra do litoral, recortes e grão custam dezenas de milissegundos, e
 * aqui não seguram o arraste. Canvas na CPU (`willReadFrequently`) de propósito: na placa, este desenho atrasaria os
 * quadros da página do mesmo jeito.
 */
const scope = self as unknown as { onmessage: ((e: MessageEvent<SheetJob>) => void) | null; postMessage: (m: unknown, t?: Transferable[]) => void };
scope.onmessage = (e) => {
  const { id } = e.data;
  drawSheet(e.data, (w, h) => {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('sem canvas 2D');
    return { canvas, ctx };
  }).then(
    (c) => {
      const sheet = c.transferToImageBitmap();
      scope.postMessage({ id, sheet }, [sheet]);
    },
    () => scope.postMessage({ id, sheet: null }),
  );
};
