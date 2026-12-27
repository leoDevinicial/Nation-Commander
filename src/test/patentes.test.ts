import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RANKS, TOP_RANK, type RankView } from '../../shared/rank.ts';
import { EN as en } from '../i18n/en.ts';
import { ES as es } from '../i18n/es.ts';
import { FR as fr } from '../i18n/fr.ts';
import { useAppStore } from '../state/useAppStore.ts';
import { onRankMessage, useRankStore } from '../state/useRankStore.ts';
import { useSettingsStore } from '../state/useSettingsStore.ts';
import { FIT, ODDS, PART, RANK_LORE, rankImage, REST, RESULT, RULES, SKIP } from '../ui/ranks/lore.ts';

const view = (exp: number): RankView => ({
  exp,
  games: 1,
  wins: 0,
  rest: 'full',
  recent: [],
});

describe('patentes no cliente', () => {
  const disk = new Map<string, string>();
  beforeEach(() => {
    disk.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => disk.get(k) ?? null,
      setItem: (k: string, v: string) => void disk.set(k, v),
      removeItem: (k: string) => void disk.delete(k),
    });
    useAppStore.setState({ authUserId: null });
    useRankStore.setState({
      view: null,
      gain: null,
      seen: 0,
      serverHas: false,
    });
  });

  afterEach(() => void vi.unstubAllGlobals());

  it('as 26 têm insígnia grande, pequena e história', () => {
    const files = Object.keys(import.meta.glob('/public/patentes/*.webp')).map((f) => f.replace('/public', ''));
    for (const r of RANKS) {
      expect(files).toContain(rankImage(r));
      expect(files).toContain(rankImage(r, true));
      expect(RANK_LORE[r.id]?.line).toBeTruthy();
    }
  });

  it('todo texto está nas três línguas', () => {
    const texts = [
      ...RANKS.map((r) => r.name).filter((n) => n !== RANKS[TOP_RANK]!.name),
      ...Object.values(RANK_LORE).flatMap((l) => Object.values(l)),
      ...[SKIP, PART, ODDS, REST, RESULT, FIT].flatMap((o) => Object.values(o)),
      ...RULES,
    ];
    for (const [lang, dict] of Object.entries({ en, es, fr } as Record<string, Record<string, string>>))
      expect(
        texts.filter((s) => !dict[s]),
        lang,
      ).toEqual([]);
  });

  it('o ganho do fim da partida chega com a patente nova e só some do aviso quando é vista', () => {
    useAppStore.setState({ authUserId: 'conta-a' });
    onRankMessage({ t: 'rank', view: view(0) });
    expect(useRankStore.getState()).toMatchObject({
      serverHas: true,
      seen: 0,
      gain: null,
    });
    onRankMessage({
      t: 'rank',
      view: view(RANKS[2]!.at),
      gain: { before: 0, exp: RANKS[2]!.at, parts: [] },
    });
    expect(useRankStore.getState().gain?.before).toBe(0);
    expect(useRankStore.getState().seen).toBe(0);
    useRankStore.getState().markSeen();
    expect(useRankStore.getState().seen).toBe(2);
  });

  it('trocar de conta nunca mostra a patente da outra pessoa', () => {
    useAppStore.setState({ authUserId: 'conta-b' });
    onRankMessage({ t: 'rank', view: view(900) });
    useAppStore.setState({ authUserId: 'conta-c' });
    expect(useRankStore.getState()).toMatchObject({
      view: null,
      gain: null,
      seen: 0,
    });
  });

  it('visitante não recebe patente', () => {
    onRankMessage({ t: 'rank', view: null });
    expect(useRankStore.getState()).toMatchObject({
      serverHas: true,
      view: null,
    });
  });

  it('esconder as patentes fica guardado no aparelho', () => {
    useSettingsStore.getState().update({ showRank: false, matchNews: true, localAi: false });
    expect(JSON.parse([...disk.values()][0]!)).toMatchObject({
      showRank: false, matchNews: true,
      localAi: false,
    });
    useSettingsStore.getState().update({ showRank: true, matchNews: true, localAi: true });
  });
});
