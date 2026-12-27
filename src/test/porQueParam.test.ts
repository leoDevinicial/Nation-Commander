import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Journey } from '../lib/kapTrail.ts';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});
const { forgetStop, noteStop, pendingStop, stopShown } = await import('../lib/stopAsk.ts');

describe('por que o novato para (3.3.1)', () => {
  beforeEach(() => store.clear());
  const stop = { match: 1, secs: 90, end: 'left' as const, mode: 'vs_ai' };

  it('pergunta uma vez só, respondida ou não', () => {
    noteStop(stop);
    expect(pendingStop()).toMatchObject({ match: 1 });
    stopShown();
    expect(pendingStop()).toBeNull();
    noteStop(stop);
    expect(pendingStop()).toBeNull();
  });

  it('não pergunta a quem terminou, salvou, já tem prática, estava no sandbox ou voltou a jogar', () => {
    for (const p of [{ end: 'loss' as const }, { end: 'saved' as const }, { match: 4 }, { mode: 'sandbox' }, { secs: 6 }]) {
      noteStop({ ...stop, ...p });
      expect(pendingStop()).toBeNull();
    }
    noteStop(stop);
    forgetStop();
    expect(pendingStop()).toBeNull();
  });

  it('tutorial concluído não é partida largada; no meio, é', () => {
    noteStop({ ...stop, mode: 'tutorial' });
    expect(pendingStop()).not.toBeNull();
    store.set('nc.tutorial.v1', 'done');
    expect(pendingStop()).toBeNull();
  });

  it('a maior pausa conta a do fim e não o tempo fora da aba', () => {
    const j = new Journey(0, 1, 1);
    j.input(10_000, 'nada aberto');
    j.back(300_000);
    j.input(305_000, 'globo');
    expect(j.report(350_000, 0, 'closed', 31.6)).toMatchObject({ at: 'globo', idle: 45, gap: 45, fps: 32 });
  });
});
