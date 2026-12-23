import { describe, expect, it } from 'vitest';
import { CITY_NAMES, nextCityName } from '../data/cities.ts';
import { COUNTRIES, GREAT_WAR_COUNTRIES, countryCode, countryInEpoch, countryName, isCountryId } from '../data/countries.ts';
import { geoOf } from '../data/geography.ts';
import { greatWarCities, greatWarProfile, greatWarScale } from '../data/greatWarPlay.ts';
import { greatWarOf } from '../data/greatWar.ts';
import { sectorById, sectorsOf } from '../data/sectors.ts';
import { countryBonus } from '../sim/countryBonus.ts';

describe('Grande Guerra: os 24 países na partida', () => {
  it('cada um tem capital, cidades sem repetir, região, bônus, tamanho e setor', () => {
    expect(GREAT_WAR_COUNTRIES).toHaveLength(24);
    const seen = new Set<string>();
    for (const { id, name } of GREAT_WAR_COUNTRIES) {
      expect(isCountryId(id)).toBe(true);
      expect(countryName(id)).toBe(name);
      expect(countryCode(id)).toMatch(/^[A-Z]{3}$/);
      const capital = geoOf(id)!.capital.name;
      // a capital da ficha e a do Centro de Comando são a mesma
      expect(greatWarOf(id)!.stage.capital).toContain(capital);
      const cities = greatWarCities(id)!;
      expect(cities).toHaveLength(16);
      expect(cities).not.toContain(capital);
      // dois países numa partida nunca disputam o mesmo nome (só o Newcastle inglês e o australiano existem de verdade)
      for (const c of cities) {
        if (c !== 'Newcastle' && c !== 'Trípoli') expect(seen.has(c), c).toBe(false);
        seen.add(c);
      }
      expect(nextCityName(id, new Set())).toBe(cities[0]);
      expect(greatWarProfile(id)).toBeDefined();
      expect(countryBonus(id).title).not.toBe('');
      expect(greatWarScale(id)!.gdpUsd).toBeGreaterThan(0);
      expect(sectorsOf(id)).toHaveLength(1);
      expect(sectorById(sectorsOf(id)[0]!.id)?.countryId).toBe(id);
    }
  });

  it('bônus: nenhum depende de tropa de hoje e todos ficam na mesma faixa', () => {
    for (const { id } of GREAT_WAR_COUNTRIES) {
      const b = countryBonus(id);
      expect(b.unitCostMul ?? b.unitHpMul ?? b.aircraftCostMul ?? b.aaMul).toBeUndefined();
      const gather = Object.values(b.gatherMul ?? {}).reduce((a, m) => a + (m - 1), 0);
      expect(gather).toBeLessThanOrEqual(0.301);
    }
  });

  it('vai e volta entre as épocas; o jogo de hoje não muda', () => {
    expect(countryInEpoch('TUR', 1)).toBe('W1-OTT');
    expect(countryInEpoch('W1-OTT', 0)).toBe('TUR');
    expect(countryInEpoch('ARG', 1)).toBeUndefined();
    expect(countryInEpoch('W1-ALB', 0)).toBeUndefined(); // não é jogável hoje
    expect(countryName('DEU')).toBe('Alemanha');
    expect(countryName('W1-DEU')).toBe('Império Alemão');
    expect(countryName('W2-SUN')).toBe('União Soviética');
    expect(isCountryId('W2-SUN')).toBe(false);
    expect(COUNTRIES.every((c) => geoOf(c.id)?.id === c.id && CITY_NAMES[c.id])).toBe(true);
  });
});
