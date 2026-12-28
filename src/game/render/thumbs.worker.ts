import { cellPixels, type ThumbSheet } from './thumbSheet.ts';

/**
 * Miniaturas do HUD fora da página (28/12): recortar a folha, virar PNG e devolver o endereço pronto. Na página, cada
 * imagem parava o jogo no celular, porque o canvas de lá mora na placa de vídeo e o PNG pede os pixels de volta.
 */
const scope = self as unknown as { onmessage: ((e: MessageEvent<ThumbSheet>) => void) | null; postMessage: (m: unknown) => void };
scope.onmessage = async (e) => {
  const { id, px, size, sheet, count } = e.data;
  try {
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const reader = new FileReaderSync();
    const urls: string[] = [];
    for (let cell = 0; cell < count; cell++) {
      const img = ctx.createImageData(size, size);
      cellPixels(img.data, px, size, cell, sheet);
      ctx.putImageData(img, 0, 0);
      urls.push(reader.readAsDataURL(await canvas.convertToBlob({ type: 'image/png' })));
    }
    scope.postMessage({ id, urls });
  } catch {
    scope.postMessage({ id, urls: null });
  }
};

declare class FileReaderSync {
  readAsDataURL(blob: Blob): string;
}
