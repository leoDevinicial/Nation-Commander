import { describe, expect, it } from 'vitest';
import type { SimEvent } from '../../shared/sim/types.ts';
import type { GeopoliticalView } from '../../shared/strategic/NationalSimulation.ts';
import { describeEvent } from '../game/eventText.ts';
import { atPeaceWith, withoutWar } from '../lib/peace.ts';

/** Avisos de 28/12: ordem contra país em paz e armazém cheio com o valor perdido. */
describe('ordem contra país em paz', () => {
  const view = (extra: Partial<GeopoliticalView> = {}, known = true) =>
    ({ nations: [{ id: 1, isPlayer: true, known }, { id: 100, isPlayer: false, known: true }], treaties: [], wars: [], ...extra }) as unknown as GeopoliticalView;
  const treaty = (t: object) => ({ id: 1, a: 1, b: 0, startDay: 0, endDay: 1e9, ...t });

  it('só vale para país do mapa já encontrado, sem guerra e sem aliança', () => {
    expect(atPeaceWith(view(), 0, 1)).toBe(true);
    expect(atPeaceWith(view({ wars: [[1, 0]] }), 0, 1)).toBe(false);
    expect(atPeaceWith(view({ treaties: [treaty({ type: 'alliance', pact: true })] } as unknown as Partial<GeopoliticalView>), 0, 1)).toBe(false);
    expect(atPeaceWith(view({ treaties: [treaty({ type: 'non_aggression', pact: true })] } as unknown as Partial<GeopoliticalView>), 0, 1)).toBe(true);
    for (const other of [0, -1, 100]) expect(atPeaceWith(view(), 0, other)).toBe(false);
    expect(atPeaceWith(null, 0, 1)).toBe(false);
  });
  it('toque curto: quem não está em guerra mostra a ficha (até aliado); em guerra, o toque é ataque', () => {
    expect(withoutWar(view(), 0, 1)).toBe(true);
    expect(withoutWar(view({ treaties: [treaty({ type: 'alliance', pact: true })] } as unknown as Partial<GeopoliticalView>), 0, 1)).toBe(true);
    expect(withoutWar(view({ wars: [[0, 1]] }), 0, 1)).toBe(false);
    // no Sandbox e na Batalha Rápida não há diplomacia: o toque ataca
    expect(withoutWar(null, 0, 1)).toBe(false);
  });
  it('país que o jogador ainda não encontrou não é citado (KAC)', () => {
    expect(atPeaceWith(view({}, false), 0, 1)).toBe(false);
  });
});

describe('aviso de armazém cheio', () => {
  const e = { type: 'production_halted', tick: 1, id: 5, owner: 0, buildingType: 'mine', reason: 'storage_full', pos: { x: 0, y: 0 } } as unknown as SimEvent;
  it('diz quanto se deixa de ganhar por dia; sem valor, o aviso de sempre', () => {
    expect(describeEvent(e, 0, 42_300)!.text).toContain('US$ 42 mil por dia');
    expect(describeEvent(e, 0)!.text).not.toContain('US$');
    expect(describeEvent(e, 1, 42_300)).toBeNull();
  });
});
