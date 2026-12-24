import { describe, expect, it } from 'vitest';
import { Translator } from './translate.ts';
import { EN } from './en.ts';
import { ES } from './es.ts';
import { FR } from './fr.ts';
import { langForBrowser, langForCountry } from './index.ts';

describe('tradução da interface (04/11)', () => {
  const t = new Translator({ Construir: 'Build', 'Nível {0}: especialização': 'Level {0}: specialization', 'Tempo:': 'Time:', Fazenda: 'Farm', 'armazenamento cheio, produção pausada': 'storage full, production paused', 'Pesquisa: {0}': 'Research: {0}', 'Exige a pesquisa {0}': 'Requires the {0} research', Siderurgia: 'Steelmaking' });
  it('texto exato, com espaços nas pontas preservados', () => {
    expect(t.t('Construir')).toBe('Build');
    expect(t.t('  Construir ')).toBe('  Build ');
  });
  it('molde com lacunas e tradução do que caiu nas lacunas', () => {
    expect(t.t('Nível 6: especialização')).toBe('Level 6: specialization');
    expect(t.t('Pesquisa: Fazenda')).toBe('Research: Farm');
    expect(t.t('Exige a pesquisa Siderurgia')).toBe('Requires the Steelmaking research');
  });
  it('prefixo conhecido seguido de número', () => {
    expect(t.t('Tempo: 12 s')).toBe('Time: 12 s');
  });
  it('prefixo com dois-pontos e o resto traduzido (aviso de prédio parado, 05/11)', () => {
    expect(t.t('Fazenda: armazenamento cheio, produção pausada')).toBe('Farm: storage full, production paused');
  });
  it('sem tradução, fica o original; números puros não mudam', () => {
    expect(t.t('Texto desconhecido')).toBe('Texto desconhecido');
    expect(t.t('1.234')).toBe('1.234');
  });
  it('dicionários cobrem os textos principais e mantêm as lacunas', () => {
    const en = new Translator(EN);
    const es = new Translator(ES);
    expect(en.t('Configurações')).toBe('Settings');
    expect(es.t('Configurações')).toBe('Configuración');
    expect(en.t('Recursos insuficientes: faltam 20 petróleo')).toMatch(/^Not enough resources: missing 20/);
    for (const d of [EN, ES, FR]) for (const [k, v] of Object.entries(d)) expect([...v.matchAll(/\{(\d+)\}/g)].length, k).toBeLessThanOrEqual([...k.matchAll(/\{(\d+)\}/g)].length);
  });
  it('idioma pela região do IP e pelo navegador', () => {
    expect(langForCountry('BR')).toBe('pt');
    expect(langForCountry('pt')).toBe('pt');
    expect(langForCountry('MX')).toBe('es');
    expect(langForCountry('AR')).toBe('es');
    expect(langForCountry('US')).toBe('en');
    expect(langForCountry('DE')).toBe('en');
    expect(langForCountry(null)).toBeNull();
    expect(langForBrowser(['es-419', 'en'])).toBe('es');
    expect(langForBrowser(['fr-FR'])).toBe('fr');
    expect(langForBrowser(['de-DE'])).toBe('en');
    expect(langForCountry('FR')).toBe('fr');
    expect(langForCountry('SN')).toBe('fr');
  });

  it('dica de várias linhas: cada linha é traduzida, sem deixar o resto em português', () => {
    const t = new Translator({ Casa: 'House', 'Mais moradia.': 'More housing.', 'Tempo:': 'Time:', 'Vida:': 'Health:', 'Fronteira: {0} células': 'Border: {0} cells', 'Libera: {0}.': 'Unlocks: {0}.', Tanque: 'Tank', 'Infantaria Antitanque': 'Anti-Tank Infantry', madeira: 'wood', 'US$ {0} mi': 'US$ {0} M' });
    expect(t.t('Casa — Mais moradia.\nTempo: 16s · Vida: 250 · Fronteira: 3 células')).toBe('House — More housing.\nTime: 16s · Health: 250 · Border: 3 cells');
    expect(t.t('Libera: Tanque, Infantaria Antitanque.')).toBe('Unlocks: Tank, Anti-Tank Infantry.');
    expect(t.t('30 madeira + US$ 1 mi')).toBe('30 wood + US$ 1 M');
    expect(t.t('Silo — Mais moradia.')).toBe('Silo — More housing.');
  });

  it('molde de várias linhas segue valendo inteiro, e a lacuna não engole a linha seguinte', () => {
    const t = new Translator({ 'Mina: detona em {0} s. Limite: {1} por nação.': 'Mine: goes off in {0} s. Limit: {1} per nation.', 'Mina: {0}': 'Mine: {0}', 'Um aviso': 'A warning' });
    expect(t.t('Mina: detona em 3 s.\nLimite: 5 por nação.')).toBe('Mine: goes off in 3 s. Limit: 5 per nation.');
    expect(t.t('Mina: pronta\nUm aviso')).toBe('Mine: pronta\nA warning');
  });
});
