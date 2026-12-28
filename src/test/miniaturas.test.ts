import { describe, expect, it } from 'vitest';
import { cellPixels, SheetCutter, shotsNow } from '../game/render/thumbSheet.ts';

describe('miniaturas dos botões', () => {
  it('recorta cada quadrado da folha e desvira a imagem', () => {
    const size = 2;
    const sheet = 2;
    // folha 4×4 com o número do ponto no vermelho, primeira linha = a de baixo
    const px = new Uint8Array(4 * 4 * 4);
    for (let i = 0; i < 16; i++) px[i * 4] = i;
    const red = (cell: number) => {
      const out = new Uint8ClampedArray(size * size * 4);
      cellPixels(out, px, size, cell, sheet);
      return [0, 1, 2, 3].map((i) => out[i * 4]);
    };
    expect(red(0)).toEqual([4, 5, 0, 1]);
    expect(red(1)).toEqual([6, 7, 2, 3]);
    expect(red(2)).toEqual([12, 13, 8, 9]);
    expect(red(3)).toEqual([14, 15, 10, 11]);
  });

  it('com a partida à vista faz uma por quadro e nunca passa da folha', () => {
    expect(shotsNow(true, 4, 0, 16)).toBe(4);
    expect(shotsNow(false, 4, 0, 16)).toBe(1);
    // abriu no meio da folha e voltou a correr (ou o contrário): cabe só o que falta
    expect(shotsNow(true, 4, 14, 16)).toBe(2);
    let used = 0;
    for (let i = 0; i < 74; i++) {
      used += shotsNow(i % 3 === 0, 4, used, 16);
      expect(used).toBeLessThanOrEqual(16);
      if (used === 16) used = 0;
    }
  });

  it('worker que quebra devolve o serviço para a página', async () => {
    const g = globalThis as Record<string, unknown>;
    const old = [g['Worker'], g['OffscreenCanvas']];
    g['Worker'] = g['OffscreenCanvas'] = class {};
    const fake = { postMessage() {}, terminate() {}, onerror: null as null | (() => void), onmessage: null };
    const cutter = new SheetCutter(() => fake as unknown as Worker);
    const job = cutter.cut(new Uint8Array(4), 1, 1, 1);
    fake.onerror!();
    expect(await job).toBeNull();
    expect(await cutter.cut(new Uint8Array(4), 1, 1, 1)).toBeNull();
    [g['Worker'], g['OffscreenCanvas']] = old;
  });
});
