import { afterEach, describe, expect, it } from 'vitest';
import w1914 from '../../public/epoca/world-1914.json?raw';
import w1939 from '../../public/epoca/world-1939.json?raw';
import { GREAT_WAR_NATIONS, greatWarByKey, secondWarPaths } from '../../shared/data/greatWar.ts';
import { formatDate, setScenarioStart } from '../lib/format.ts';
import labels from '../ui/epoch/mapLabels.json';
import { dayOf, epochDate, localDate } from '../ui/epoch/epoch.ts';
import { FIGURES, NEWS, STUDY, peopleText } from '../ui/epoch/historia.ts';
import { flagFiles, flagIds } from '../ui/epoch/EpochFlag.tsx';
import { GLOBE, project } from '../ui/epoch/worldMap.ts';

interface Raw {
  scale: number;
  features: { k: string; o?: string; p: number[][][] }[];
}
const load = (y: number) => JSON.parse(y === 1914 ? w1914 : w1939) as Raw;

describe('Grande Guerra: interface de época', () => {
  afterEach(() => setScenarioStart(null));

  it('tem 23 países, cada um com bandeira e peça no mapa das duas épocas', () => {
    expect(GREAT_WAR_NATIONS).toHaveLength(23);
    expect([...flagIds].sort()).toEqual(GREAT_WAR_NATIONS.flatMap((n) => (n.choice ? [n.id, n.choice.key] : [n.id])).sort());
    for (const [i, year] of [1914, 1939].entries()) {
      const keys = new Set(load(year).features.map((f) => f.k));
      for (const n of GREAT_WAR_NATIONS) expect(keys, `${n.stages[i]!.name} em ${year}`).toContain(n.stages[i]!.key);
    }
  });

  it('a Áustria-Hungria escolhe entre Áustria e Hungria na Segunda', () => {
    const auh = GREAT_WAR_NATIONS.find((n) => n.id === 'AUH')!;
    expect(secondWarPaths(auh).map((x) => x.name)).toEqual(['Áustria', 'Hungria']);
    for (const p of secondWarPaths(auh)) {
      expect(greatWarByKey(2, p.key)).toBe(auh);
      expect(load(1939).features.some((f) => f.k === p.key)).toBe(true);
    }
    expect(greatWarByKey(1, 'AUT')).toBeUndefined();
    expect(GREAT_WAR_NATIONS.filter((n) => secondWarPaths(n).length > 1)).toEqual([auh]);
  });

  it('toda bandeira em imagem tem o arquivo na pasta pública', () => {
    const files = Object.keys(import.meta.glob('../../public/epoca/bandeiras/*.webp')).map((f) => f.replace(/.*\/|\.webp$/g, ''));
    expect([...new Set(flagFiles)].sort()).toEqual(files.sort());
  });

  it('cada país tem população e texto de estudo da época certa, nas quatro línguas', () => {
    for (const e of [1, 2] as const) {
      const keys = GREAT_WAR_NATIONS.flatMap((n) => (e === 1 ? [n.stages[0]] : secondWarPaths(n)).map((x) => x.key)).sort();
      expect(Object.keys(FIGURES[e]).sort()).toEqual(keys);
      expect(Object.keys(STUDY[e]).sort()).toEqual(keys);
      for (const q of [...Object.values(STUDY[e]), ...NEWS[e].flatMap((n) => [n.head, n.body])]) {
        expect(q).toHaveLength(4);
        expect(q.every((x) => x.trim().length > 5), q[0]).toBe(true);
      }
    }
    expect(peopleText(1.1, 'pt')).toBe('1,1 milhão');
    expect(peopleText(441.5, 'en')).toBe('441.5 million');
  });

  it('o jornal sai em ordem de data, dentro da época', () => {
    for (const e of [1, 2] as const) {
      const days = NEWS[e].map((n) => dayOf(e, n.date));
      expect(days.every((d, i) => d > (days[i - 1] ?? 0)), `época ${e}`).toBe(true);
    }
    expect(dayOf(1, '1914-08-04')).toBe(7);
  });

  it('na virada, o calendário da Segunda começa no dia em que ela aconteceu', () => {
    expect(epochDate(2, 640, 640)).toEqual({ day: 1, month: 'set', year: 1939 });
    expect(epochDate(2, 642, 640)).toEqual({ day: 3, month: 'set', year: 1939 });
  });

  it('todo país que joga tem lugar calculado para o nome nas duas épocas', () => {
    for (const [i, year] of (['1914', '1939'] as const).entries()) {
      const byKey = new Map(labels[year].map((l) => [l.key, l]));
      for (const n of GREAT_WAR_NATIONS) {
        const l = byKey.get(n.stages[i]!.key);
        expect(l?.text, `${n.stages[i]!.name} em ${year}`).toBeTruthy();
        for (const b of l!.boxes) expect(b[2]! > 0 && b[3]! > 0, l!.text).toBe(true);
      }
    }
  });

  it('toda colônia aponta para um dono que existe no mapa', () => {
    for (const year of [1914, 1939]) {
      const { features } = load(year);
      const keys = new Set(features.map((f) => f.k));
      for (const f of features) if (f.o) expect(keys, `${f.k} em ${year}`).toContain(f.o);
    }
  });

  it('toda a terra cabe no contorno do globo desenhado', () => {
    for (const year of [1914, 1939]) {
      const { features, scale } = load(year);
      for (const f of features)
        for (const ring of f.p.flat()) {
          let x = 0;
          let y = 0;
          for (let i = 0; i < ring.length; i += 2) {
            x += ring[i]!;
            y += ring[i + 1]!;
            const [px, py] = project(x / scale, y / scale);
            expect((px / GLOBE[0]) ** 2 + (py / GLOBE[1]) ** 2, `${f.k} ${x / scale},${y / scale}`).toBeLessThan(1);
          }
        }
    }
  });

  it('as datas começam na declaração de guerra e seguem o dia de jogo', () => {
    expect(epochDate(1, 0)).toEqual({ day: 28, month: 'jul', year: 1914 });
    expect(epochDate(2, 30)).toEqual({ day: 1, month: 'out', year: 1939 });
    expect(localDate('1 out 1939', 'en')).toBe('1 Oct 1939');
    expect(localDate('Neutro até o fim', 'fr')).toBe('Neutro até o fim');
    expect(formatDate('2026-01-01')).toBe('01/01/2026');
    setScenarioStart(Date.UTC(1914, 6, 28));
    expect(formatDate('2026-01-02')).toBe('29/07/1914');
  });
});
