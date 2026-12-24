import { describe, expect, it } from 'vitest';
import { MinimapCells, cellColor } from '../ui/hud/minimapCells.ts';

const px = (v: number) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, v >>> 24];

describe('minimapa: território e névoa numa imagem', () => {
  it('a cor é a mesma de pintar o tom da nação e a névoa por cima, um depois do outro', () => {
    const bg = [120, 140, 80];
    const rgb = [200, 40, 30] as const;
    for (const edge of [false, true])
      for (const [fog, f] of [[0, 0.92], [1, 0.5], [2, 0]] as const) {
        const a = edge ? 0.85 : 0.18;
        const [r, g, b, alpha] = px(cellColor(rgb, edge, fog)) as [number, number, number, number];
        [r, g, b].forEach((c, i) => {
          const twice = (bg[i]! * (1 - a) + rgb[i]! * a) * (1 - f) + [8, 12, 17][i]! * f;
          expect(Math.abs((bg[i]! * (255 - alpha) + c * alpha) / 255 - twice)).toBeLessThan(1.2);
        });
      }
    expect(cellColor(null, false, 2)).toBe(0);
  });

  it('marca a borda onde o dono muda e refaz quando o território troca', () => {
    const m = new MinimapCells(4, 3, ['#ff0000', '#0000ff']);
    const fog = new Uint8Array(12).fill(2);
    const t = Int8Array.from([-1, -1, -1, -1, 0, 0, 0, 1, 0, 0, 0, 1]);
    m.update(t, fog);
    expect(m.pixels[0]).toBe(0);
    expect(m.pixels[8]).toBe(cellColor([255, 0, 0], false, 2));
    expect(m.pixels[4]).toBe(cellColor([255, 0, 0], true, 2));
    expect(m.pixels[10]).toBe(cellColor([255, 0, 0], true, 2));
    expect(m.pixels[11]).toBe(cellColor([0, 0, 255], true, 2));
    fog[8] = 0;
    m.update(t, fog);
    expect(m.pixels[8]).toBe(cellColor([255, 0, 0], false, 0));
    m.update(new Int8Array(12).fill(-1), fog);
    expect(m.pixels[8]).toBe(cellColor(null, false, 0));
    expect(m.pixels[4]).toBe(0);
  });
});
