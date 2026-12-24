import { describe, expect, it } from 'vitest';
import { ProgramKeeper } from '../game/perf/programKeeper.ts';

describe('programas de vídeo presos durante a partida', () => {
  it('cada programa ganha um uso a mais, uma vez só, e o descarte do material não o apaga', () => {
    const k = new ProgramKeeper();
    const list = [{ usedTimes: 1 }, { usedTimes: 3 }];
    k.hold(list);
    k.hold(list);
    expect(list.map((p) => p.usedTimes)).toEqual([2, 4]);
    list[0]!.usedTimes--;
    expect(list[0]!.usedTimes).toBeGreaterThan(0);
    list.push({ usedTimes: 1 });
    k.hold(list);
    expect(list.map((p) => p.usedTimes)).toEqual([1, 4, 2]);
  });

  it('respeita o teto e recomeça quando o contexto gráfico é recriado', () => {
    const k = new ProgramKeeper(2);
    k.hold([{ usedTimes: 1 }, { usedTimes: 1 }, { usedTimes: 1 }]);
    expect(k.count).toBe(2);
    const next = [{ usedTimes: 1 }];
    k.hold(next);
    expect(next[0]!.usedTimes).toBe(2);
    k.hold(null);
    expect(k.count).toBe(1);
  });
});
