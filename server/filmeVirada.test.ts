import { existsSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';

it('filme da virada: os arquivos existem e cabem no orçamento de download', () => {
  const mb = (name: string) => (existsSync(`public/epoca/filme/${name}`) ? statSync(`public/epoca/filme/${name}`).size / 1e6 : 0);
  for (const [name, min, max] of [
    ['1914-1939-720.mp4', 1, 12],
    ['1914-1939-1080.mp4', 1, 22],
    ['1914-1939.m4a', 0.5, 2],
  ] as const) {
    expect(mb(name)).toBeGreaterThan(min);
    expect(mb(name)).toBeLessThan(max);
  }
});
