import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildingCost, emptyStockpile, STARTING_RESOURCES } from '../../shared/sim/config.ts';
import { askEasy, closeGoals, currentGoal, isRookie, missing, takeEasy } from '../lib/firstGoals.ts';

const store = new Map<string, string>();
const played = (n: number) => store.set('nc.kapcount.v1', JSON.stringify({ visits: 1, matches: n }));

describe('primeira partida', () => {
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  });

  it('um objetivo de cada vez; a Base Militar só vale pronta', () => {
    const own: { type: 'hq' | 'sawmill' | 'farm' | 'barracks'; progress: number }[] = [{ type: 'hq', progress: 1 }];
    expect(currentGoal(own)).toBe('sawmill');
    own.push({ type: 'sawmill', progress: 0 });
    expect(currentGoal(own)).toBe('farm');
    own.push({ type: 'farm', progress: 0 });
    expect(currentGoal(own)).toBe('barracks');
    own.push({ type: 'barracks', progress: 0.5 });
    expect(currentGoal(own)).toBe('barracks');
    own[3]!.progress = 1;
    expect(currentGoal(own)).toBeNull();
  });

  it('o estoque do começo paga a serraria e a fazenda, e a Base Militar diz o que falta', () => {
    const have = { ...STARTING_RESOURCES };
    for (const g of ['sawmill', 'farm'] as const) {
      expect(missing(have, buildingCost(g, 0))).toBeNull();
      for (const [r, n] of Object.entries(buildingCost(g, 0))) have[r as keyof typeof have] -= n;
    }
    expect(missing(have, buildingCost('barracks', 0))).toEqual({ label: 'Madeira', have: 55, need: 200 });
    // quem gastou toda a madeira ainda consegue a serraria
    expect(missing({ ...emptyStockpile(), supplies: 200 }, buildingCost('sawmill', 0))).toBeNull();
  });

  it('o Fácil vale uma vez por sala e só para quem está começando', () => {
    askEasy();
    expect(takeEasy()).toBe(true);
    expect(takeEasy()).toBe(false);
    played(3);
    askEasy();
    expect(takeEasy()).toBe(false);
    // a terceira partida já entrou na conta quando a tela abre
    expect(isRookie(true)).toBe(true);
    played(1);
    closeGoals();
    expect(isRookie()).toBe(false);
  });
});
