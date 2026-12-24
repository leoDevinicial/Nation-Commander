import { describe, expect, it } from 'vitest';
import { EN as en } from '../i18n/en.ts';
import { ES as es } from '../i18n/es.ts';
import { FR as fr } from '../i18n/fr.ts';
import { Translator } from '../i18n/translate.ts';

describe('Tradução das recusas do servidor (24/12)', () => {
  it('a lista do que falta sai traduzida, com as quantidades', () => {
    expect(new Translator(en).t('Recursos insuficientes: faltam 9 de suprimentos, 34 de pedra')).toBe('Not enough resources: missing 9 supplies, 34 stone');
    expect(new Translator(es).t('Recursos insuficientes: faltam 28 de suprimentos')).toBe('Recursos insuficientes: faltan 28 de suministros');
    expect(new Translator(fr).t('Recursos insuficientes: faltam 33 de madeira, 19 de pedra')).toContain('33 de bois, 19 de pierre');
  });
  it('nenhum dicionário repete uma lacuna que o texto original não tem', () => {
    for (const [name, dict] of Object.entries({ en, es, fr }))
      for (const [k, v] of Object.entries(dict)) {
        const holes = new Set(k.match(/\{\d+\}/g) ?? []);
        for (const h of v.match(/\{\d+\}/g) ?? []) expect(holes.has(h), `${name}: ${k}`).toBe(true);
      }
  });
});
