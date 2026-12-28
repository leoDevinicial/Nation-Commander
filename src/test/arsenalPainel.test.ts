import { describe, expect, it } from 'vitest';
import runtime from '../game/GameRuntime.ts?raw';
import painel from '../ui/hud/CommandPanel.tsx?raw';

describe('arsenal da Grande Guerra no painel', () => {
  // `epoch: true` quer dizer 1914: em 1939 o Lança-Foguetes e as Forças Especiais ficavam bloqueados (28/12)
  it('o painel e o jogo passam a guerra (1 ou 2), nunca só "é da época"', () => {
    for (const src of [painel, runtime]) {
      expect(src.length).toBeGreaterThan(1000);
      expect(src).not.toMatch(/epoch: (!!|true)/);
    }
  });
});
