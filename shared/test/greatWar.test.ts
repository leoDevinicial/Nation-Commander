import { describe, expect, it } from 'vitest';
import { CITY_NAMES, nextCityName } from '../data/cities.ts';
import { COUNTRIES, GREAT_WAR_COUNTRIES, countryCode, countryInEpoch, countryName, isCountryId } from '../data/countries.ts';
import { geoOf } from '../data/geography.ts';
import { citiesAfterTurn, greatWarCities, greatWarProfile, greatWarScale } from '../data/greatWarPlay.ts';
import { CAPITALS, GREAT_WAR_NATIONS, afterTurn, greatWarId, greatWarOf, keyInEpoch, secondWarPaths, turnOptions } from '../data/greatWar.ts';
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

  it('virada de era: todo país tem capital, 16 cidades e o mesmo bônus em 1939', () => {
    for (const n of GREAT_WAR_NATIONS) {
      const from = greatWarId(1, n.id);
      for (const s of secondWarPaths(n)) {
        const to = afterTurn(from, s.key);
        expect(greatWarOf(to)?.stage).toBe(s);
        const cap = CAPITALS[2].find((c) => c.key === s.key)!;
        const geo = geoOf(to)!.capital;
        expect([geo.name, geo.lat, geo.lon], to).toEqual([cap.name, cap.lat, cap.lon]);
        const cities = greatWarCities(to)!;
        expect(cities.length, to).toBeGreaterThanOrEqual(16);
        expect(new Set(cities).size).toBe(cities.length);
        expect(cities).not.toContain(cap.name);
        expect({ ...countryBonus(to), title: '' }).toEqual({ ...countryBonus(from), title: '' });
        expect(greatWarProfile(to)).toBe(greatWarProfile(from));
        expect(sectorsOf(to)).toHaveLength(1);
      }
    }
    expect(afterTurn('W1-AUH')).toBe('W2-HUN');
    expect(afterTurn('W1-DEU', 'AUT')).toBe('W2-DEU');
    expect(turnOptions('W1-AUH')).toEqual(['AUT', 'HUN']);
    expect(turnOptions('W1-DEU')).toEqual([]);
    expect(turnOptions('W2-AUT')).toEqual([]);
    expect(keyInEpoch('W2-AUT', 2)).toBe('AUT');
    expect(keyInEpoch('W1-AUH', 2)).toBe('HUN');
  });

  it('virada de era: a prefeitura que virou capital cede o nome, e as rebatizadas acompanham', () => {
    expect(citiesAfterTurn('W1-RUS', 'W2-SUN', ['Moscou', 'Tsaritsyn', 'Kiev'])).toEqual(['Leningrado', 'Stalingrado', 'Kiev']);
    expect(citiesAfterTurn('W1-OTT', 'W2-TUR', ['Angorá', 'Esmirna', 'Bagdá'])).toEqual(['Istambul', 'Izmir', 'Bagdá']);
    expect(citiesAfterTurn('W1-CHN', 'W2-CHN', ['Xangai', 'Chongqing'])).toEqual(['Xangai', 'Pequim']);
    expect(citiesAfterTurn('W1-AUH', 'W2-HUN', ['Budapeste', 'Debrecen'])).toEqual(['Szeged', 'Debrecen']);
    expect(citiesAfterTurn('W1-AUH', 'W2-AUT', ['Budapeste'])).toEqual(['Graz']);
    expect(citiesAfterTurn('W1-ALB', 'W2-ALB', ['Tirana'])).toEqual(['Durrës']);
  });
});
