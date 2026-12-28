import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../../shared/sim/config.ts';
import { HALT_REPEAT_MIN, HaltNotices } from '../game/eventText.ts';

describe('avisos de produção parada', () => {
  const min = 60 * TICK_RATE;
  it('armazém que enche e esvazia avisa uma vez, não a cada volta', () => {
    const n = new HaltNotices();
    let shown = 0;
    for (let t = 0; t < 9 * min; t += TICK_RATE) if (!n.muted({ tick: t, buildingType: 'sawmill', reason: 'storage_full' })) shown++;
    expect(shown).toBe(1);
    expect(n.muted({ tick: HALT_REPEAT_MIN.storage_full * min, buildingType: 'sawmill', reason: 'storage_full' })).toBe(false);
  });
  it('armazéns de tipos diferentes não avisam em fila; outro motivo passa', () => {
    const n = new HaltNotices();
    expect(n.muted({ tick: 0, buildingType: 'sawmill', reason: 'storage_full' })).toBe(false);
    expect(n.muted({ tick: 20, buildingType: 'mine', reason: 'storage_full' })).toBe(true);
    expect(n.muted({ tick: 20, buildingType: 'mine', reason: 'no_workers' })).toBe(false);
    expect(n.muted({ tick: HALT_REPEAT_MIN.storageGap * min, buildingType: 'mine', reason: 'storage_full' })).toBe(false);
  });
});
