import { describe, expect, it } from 'vitest';
import { keepSame } from '../game/keepSame';

describe('painel só se refaz quando algo muda', () => {
  const unit = (hp: number) => ({ id: 1, type: 'tank', hp, mods: ['a'], refit: null as null | { progress: number } });

  it('conteúdo igual mantém a referência antiga', () => {
    const prev = [unit(100), unit(80)];
    expect(keepSame(prev, [unit(100), unit(80)])).toBe(prev);
  });

  it('qualquer diferença entrega o valor novo', () => {
    const prev = [unit(100)];
    for (const next of [[unit(99)], [], [unit(100), unit(100)], [{ ...unit(100), mods: ['a', 'b'] }], [{ ...unit(100), refit: { progress: 0 } }], [{ ...unit(100), camo: true }]]) {
      expect(keepSame<unknown>(prev, next)).toBe(next);
    }
    expect(keepSame<unknown>(null, prev)).toBe(prev);
    expect(keepSame<unknown>(prev, null)).toBe(null);
    expect(keepSame<unknown>({ a: undefined }, { b: undefined })).toEqual({ b: undefined });
  });
});
