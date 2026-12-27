import { describe, expect, it } from 'vitest';
import { CHRONICLE, Chronicle, type Fact } from '../../shared/sim/chronicle.ts';
import { TICK_RATE, type BuildingType } from '../../shared/sim/config.ts';
import { Simulation } from '../../shared/sim/Simulation.ts';
import type { SimEvent } from '../../shared/sim/types.ts';
import { flatMap } from '../../shared/test/helpers.ts';
import type { MatchEndInfo } from '../../shared/protocol.ts';
import type { Lang } from '../i18n/translate.ts';
import { factDate } from '../ui/chronicle/date.ts';
import { buildEdition } from '../ui/chronicle/edition.ts';
import { detail, featText, headline, legendName, sectionOf, SECTIONS } from '../ui/chronicle/headlines.ts';
import { realAircraft, realRecord } from '../ui/chronicle/records.ts';
import { useChronicleStore } from '../state/useChronicleStore.ts';

const LANGS: Lang[] = ['pt', 'en', 'es', 'fr'];

/** Só o relógio da simulação anda: o diário lê os eventos que recebe. */
function setup() {
  const sim = new Simulation({ map: flatMap(32), playerCount: 2, startingUnits: [] });
  sim.countries = ['BRA', 'ARG'];
  const c = new Chronicle(sim, 99);
  const news: { s: number; to: number | 'all'; fact: Fact }[] = [];
  let first: readonly SimEvent[] = [];
  const run = (seconds: number, events: readonly SimEvent[] = []) => {
    first = events;
    for (let i = 0; i < seconds * TICK_RATE; i++) {
      (sim as { tick: number }).tick++;
      for (const n of c.tick(first).news) news.push({ s: sim.tick / TICK_RATE, ...n });
      first = [];
    }
  };
  const built = (owner: number, buildingType: BuildingType): SimEvent => ({ type: 'construction_completed', tick: sim.tick, owner, buildingType, id: 1, pos: { x: 5, y: 5 } }) as never;
  const project = (slot: number, buildingType: BuildingType): SimEvent => ({ type: 'world', kind: 'project', phase: 'completed', slot, buildingType, tick: sim.tick }) as never;
  return { sim, c, news, run, built, project };
}

describe('diário da partida', () => {
  it('a notícia sai de 1 a 2 minutos depois, para todos, sem números nem lugar', () => {
    const t = setup();
    t.run(10, [t.built(1, 'coast_gun')]);
    t.run(140);
    const n = t.news.filter((x) => x.fact.k === 'build');
    expect(n).toHaveLength(1);
    expect(n[0]!.to).toBe('all');
    expect(n[0]!.s).toBeGreaterThanOrEqual(CHRONICLE.delayMinS);
    expect(n[0]!.s).toBeLessThanOrEqual(CHRONICLE.delayMaxS + 1);
    expect(JSON.stringify(n[0]!.fact)).not.toMatch(/"pos"|"n":|"id":1,"x"/);
  });

  it('no máximo uma notícia pública por minuto', () => {
    const t = setup();
    t.run(5, (['coast_gun', 'hospital', 'port', 'airbase', 'refinery'] as const).map((b) => t.built(0, b)));
    t.run(300);
    const pub = t.news.filter((x) => x.to === 'all').map((x) => x.s);
    expect(pub.length).toBeGreaterThan(0);
    for (let i = 1; i < pub.length; i++) expect(pub[i]! - pub[i - 1]!).toBeGreaterThanOrEqual(CHRONICLE.gapS);
  });

  it('o silo só o dono lê; na edição do fim, todos', () => {
    const t = setup();
    t.run(150, [t.project(1, 'missile_silo')]);
    const silo = t.news.filter((x) => x.fact.k === 'silo');
    expect(silo.length).toBe(1);
    expect(silo[0]!.to).toBe(1);
    expect(t.c.archiveFor(0).some((f) => f.k === 'silo')).toBe(false);
    expect(t.c.archiveFor(1).some((f) => f.k === 'silo')).toBe(true);
    expect(t.c.final().facts.some((f) => f.k === 'silo')).toBe(true);
  });

  it('salva e volta com a mesma continuação', () => {
    const a = setup();
    a.run(30, [a.built(0, 'coast_gun'), a.built(1, 'hospital')]);
    const back = Chronicle.load(a.sim, JSON.parse(JSON.stringify(a.c.toSave())));
    const more = (c: Chronicle) => {
      const from = a.sim.tick;
      const out: unknown[] = [];
      for (let i = 0; i < 200 * TICK_RATE; i++) {
        (a.sim as { tick: number }).tick++;
        out.push(...c.tick([]).news.map((n) => [a.sim.tick, n]));
      }
      (a.sim as { tick: number }).tick = from;
      return out;
    };
    const one = more(a.c);
    expect(one.length).toBeGreaterThan(0);
    expect(more(back)).toEqual(one);
  });
});

describe('manchetes', () => {
  const base = { id: 1, day: 40, s: 0, c: 'BRA', o: 1, oc: 'ARG' } as const;
  const kinds: Partial<Fact>[] = [
    ...(['war', 'pact', 'alliance', 'broken', 'capital_fallen', 'capital_retaken', 'defeated', 'battle', 'nuclear', 'missile', 'tsunami', 'silo', 'turn', 'satellite', 'spring', 'zeppelin', 'first_air', 'raid', 'sabotage', 'trade', 'cargo_lost', 'broke', 'fuel_out', 'fuel_back', 'hunger', 'blackout', 'power_back', 'unrest', 'recovery', 'growth'] as const).map((k) => ({ k })),
    { k: 'battle', v: 'rout' },
    { k: 'blackout', v: 'attack' },
    { k: 'city', x: 'Rosário' },
    ...['2', '3', '4'].map((x) => ({ k: 'era', x }) as const),
    ...['coast_gun', 'hospital', 'university', 'school', 'port', 'airbase', 'refinery', 'steel_mill', 'factory', 'market', 'city_hall', 'rail_station', 'nuclear_plant', 'solar_farm', 'wind_farm', 'hydro_dam', 'diamond_mine', 'jade_quarry', 'research_center', 'financial_center', 'honor_commander', 'honor_knight', 'honor_seaman'].map((x) => ({ k: 'build', x }) as const),
    ...['raided', 'peace'].map((v) => ({ k: 'build', x: 'coast_gun', v }) as const),
    ...['airship_hangar', 'space_center'].map((x) => ({ k: 'project', x }) as const),
    ...(['ship_sunk', 'coast_sinks'] as const).map((k) => ({ k, x: 'frigate' })),
    ...['outnumbered', 'last', 'brink', 'ace', 'capital', 'city', 'giant', 'air', 'zeppelin', 'raid'].map((v) => ({ k: 'legend', v, x: v === 'giant' ? 'battleship' : 'X', u: { no: 3, t: 'tank' } }) as const),
    { k: 'legend_lost', u: { no: 2, t: 'battleship' } },
  ];

  it('todo fato vira frase nas quatro línguas, sem sobra de modelo', () => {
    for (const lang of LANGS)
      for (const c of ['BRA', 'USA'])
        for (const e of [undefined, 1, 2] as const)
          for (const id of [1, 2, 3])
            for (const k of kinds) {
              const f = { ...base, ...k, id, c, ...(e ? { e } : {}) } as Fact;
              const h = headline(f, lang);
              expect(h, `${lang} ${f.k} ${f.x ?? ''}`).toMatch(/^.{6,90}$/);
              expect(h).not.toMatch(/[{}[\]|]|undefined/);
              expect(SECTIONS[sectionOf(f.k, f.x)]).toBeTruthy();
              expect(detail({ ...f, n: 5 }, lang) ?? 'ok').not.toMatch(/[{}]/);
            }
  });

  it('português: país no plural pede verbo no plural', () => {
    expect(headline({ ...base, k: 'defeated', c: 'USA' }, 'pt')).toBe('Estados Unidos capitulam');
    expect(headline({ ...base, k: 'defeated' }, 'pt')).toBe('Brasil capitula');
    // "de Brasil" e "em Brasil" não existem
    for (const k of kinds) expect(headline({ ...base, ...k } as Fact, 'pt')).not.toMatch(/\b(de|em) (Brasil|Argentina)/);
  });

  it('nomes de tropa, feitos e datas', () => {
    expect(legendName({ no: 3, t: 'tank' }, 'pt')).toBe('3ª Blindada');
    expect(legendName({ no: 1, t: 'tank' }, 'fr')).toBe('1re blindée');
    expect(legendName({ no: 11, t: 'tank' }, 'en')).toBe('11th Armoured');
    expect(featText({ k: 'outnumbered', day: 3, n: 6 }, 1, 'pt')).toBe('Lutou contra 6 de uma vez');
    for (const lang of LANGS) {
      expect(factDate(31, undefined, lang)).toMatch(/2026/);
      expect(factDate(0, 1, lang)).toMatch(/1914/);
    }
  });

  it('história real só na Grande Guerra, nas quatro línguas', () => {
    expect(realRecord('tank', 1)!.name).toMatch(/Renault/);
    expect(realRecord('tank', 0)).toBeNull();
    expect(realAircraft('bomber', 2)!.name).toMatch(/B-17/);
    for (const q of [...realRecord('tank', 2)!.text]) expect(q.length).toBeGreaterThan(30);
  });

  it('edição do fim: vencedor, fatos e tropas', () => {
    const facts = [{ ...base, k: 'war' }, { ...base, id: 2, k: 'silo', own: true }] as Fact[];
    const legends = [{ id: 9, s: 0, c: 'BRA', no: 1, t: 'tank', born: 2, kills: 7, feats: [{ k: 'ace', day: 9, n: 5 }] }];
    const end = { players: [{ slot: 0, countryId: 'BRA', result: 'win' }, { slot: 1, countryId: 'ARG', result: 'loss' }], chronicle: { facts, legends }, durationSeconds: 600 } as unknown as MatchEndInfo;
    const ed = buildEdition(end, 'pt', '10:00');
    expect(ed.lead).toBe('Brasil vence a guerra');
    expect(ed.items).toHaveLength(2);
    expect(ed.items[1]!.body).toBe('Só se soube agora.');
    expect(ed.troops[0]!.name).toBe('1ª Blindada');
  });

  it('o arquivo da reconexão não vira aviso novo', () => {
    const s = useChronicleStore.getState();
    s.reset();
    s.onNews([{ ...base, k: 'war' } as Fact], true);
    expect(useChronicleStore.getState().queue).toHaveLength(0);
    s.onNews([{ ...base, id: 2, k: 'pact' } as Fact], false);
    s.onNews([{ ...base, id: 2, k: 'pact' } as Fact], false);
    expect(useChronicleStore.getState()).toMatchObject({ queue: [{ id: 2 }], facts: [{ id: 1 }, { id: 2 }] });
    s.reset();
  });
});
