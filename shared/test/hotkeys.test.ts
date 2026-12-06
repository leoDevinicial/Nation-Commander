import { describe, expect, it } from 'vitest';
import { BUILDINGS, MILITARY_RESEARCH, UNITS } from '../sim/config.ts';

// 06/12: W A S D movem e Q/E giram a câmera; um atalho nessas letras disparava junto (girar com E treinava engenheiro)
describe('atalhos de teclado', () => {
  const camera = ['W', 'A', 'S', 'D', 'Q', 'E'];

  it('nenhuma tropa, construção ou pesquisa usa as teclas da câmera', () => {
    const keys = [
      ...Object.values(UNITS).map((u) => u.hotkey),
      ...Object.values(BUILDINGS).map((b) => b.hotkey),
      ...Object.values(MILITARY_RESEARCH).map((r) => r.hotkey),
    ];
    for (const k of keys) expect(camera).not.toContain(k);
  });

  it('cada prédio produtor tem atalhos sem repetição', () => {
    const by = new Map<string, string[]>();
    for (const u of Object.values(UNITS)) by.set(u.producedBy, [...(by.get(u.producedBy) ?? []), u.hotkey]);
    for (const keys of by.values()) expect(new Set(keys).size).toBe(keys.length);
  });
});
