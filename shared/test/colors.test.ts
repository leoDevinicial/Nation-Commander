import { describe, expect, it } from 'vitest';
import { DEFAULT_COLOR_ORDER, NATION_COLORS, isNationColorId, nationColor, resolveColors } from '../colors.ts';

describe('paleta das nações (2.4.0)', () => {
  it('nove cores com id único, e a sugestão inteira', () => {
    expect(new Set(NATION_COLORS.map((c) => c.id)).size).toBe(NATION_COLORS.length);
    expect(NATION_COLORS.map((c) => c.id).sort()).toEqual(['black', 'blue', 'gray', 'green', 'orange', 'purple', 'red', 'white', 'yellow']);
    expect([...DEFAULT_COLOR_ORDER].sort()).toEqual(NATION_COLORS.map((c) => c.id).sort());
    expect(isNationColorId('red')).toBe(true);
    expect(isNationColorId('#ff0000')).toBe(false);
  });

  it('o contorno contrasta com a cor (luminância bem diferente)', () => {
    const lum = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
    };
    const ratio = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x! + 0.05) / (y! + 0.05);
    };
    for (const c of NATION_COLORS) {
      expect(ratio(c.hex, c.outline), c.id).toBeGreaterThanOrEqual(3);
      expect(ratio(c.hex, c.ink), c.id).toBeGreaterThanOrEqual(2.5);
    }
  });

  it('resolve: escolhidas primeiro, as demais na primeira livre, sem repetir', () => {
    const r = resolveColors([{ slot: 0 }, { slot: 1, color: 'blue' }, { slot: 2 }, { slot: 3, color: 'white' }]);
    expect(r.get(1)).toBe('blue');
    expect(r.get(3)).toBe('white');
    expect(r.get(0)).toBe('red');
    expect(r.get(2)).toBe('green');
    const six = resolveColors([0, 1, 2, 3, 4, 5].map((slot) => ({ slot })));
    expect(new Set(six.values()).size).toBe(6);
    expect(nationColor(six.get(0)!).label).toBe('Azul');
  });
});
