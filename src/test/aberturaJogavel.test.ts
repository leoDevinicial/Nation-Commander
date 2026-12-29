import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OPENING_STEPS, OPENING_TEXT } from '../../shared/skirmish/opening.ts';
import { EN } from '../i18n/en.ts';
import { ES } from '../i18n/es.ts';
import { FR } from '../i18n/fr.ts';
import { LANGS } from '../i18n/index.ts';
import { worthAsking } from '../lib/stopAsk.ts';
import { markOpening, openingDue, openingOnBattle } from '../state/useOpeningStore.ts';
import { phaseVoice, sceneVoice, stepVoice } from '../ui/hud/openingVoice.ts';

/** Só os nomes dos arquivos: nada é carregado. */
const RECORDED = new Set(Object.keys(import.meta.glob('/public/narration/**/*.mp3', { query: '?url' })));

const store = new Map<string, string>();
const session = new Map<string, string>();
const box = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
const guest = { guest: true, known: false };
const account = { guest: false, known: true };

describe('abertura jogável', () => {
  beforeEach(() => {
    store.clear();
    session.clear();
    vi.stubGlobal('localStorage', box(store));
    vi.stubGlobal('sessionStorage', box(session));
  });

  // antes de qualquer `markOpening`: a marca também vale na memória
  it('quem já joga a encontra uma vez, na Batalha Rápida, mesmo tendo visto a versão sem rostos', () => {
    store.set('nc.skirmish.v1', '1');
    store.set('nc.opening.v1', '1');
    expect(openingDue(null, guest)).toBe(false);
    expect(openingOnBattle()).toBe(true);
    markOpening();
    expect(openingOnBattle()).toBe(false);
    store.clear();
    expect(openingOnBattle()).toBe(false);
  });

  it('abre uma vez, só para quem nunca jogou', () => {
    expect(openingDue(null, guest)).toBe(true);
    markOpening();
    expect(openingDue(null, guest)).toBe(false);
    for (const [k, v] of [['nc.skirmish.v1', '1'], ['nc.tutorial.v1', 'done'], ['nc.kapcount.v1', '{"visits":2,"matches":1}']] as const) {
      store.clear();
      store.set(k, v);
      expect(openingDue(null, guest), k).toBe(false);
    }
  });

  it('conta antiga em aparelho novo, convite de amigo e perfil desconhecido vão direto ao menu', () => {
    const now = Date.parse('2026-12-29T12:00:00Z');
    expect(openingDue('2026-12-29T11:59:00Z', account, now)).toBe(true);
    expect(openingDue('2026-11-01T00:00:00Z', account, now)).toBe(false);
    expect(openingDue(null, { guest: false, known: false }, now)).toBe(false);
    session.set('nc.invite.v1', 'ABCDE');
    expect(openingDue(null, guest, now)).toBe(false);
  });

  it('pular não vira pergunta de por que parou', () => {
    expect(worthAsking({ match: 1, secs: 40, end: 'left', mode: 'abertura' })).toBe(false);
    expect(worthAsking({ match: 1, secs: 40, end: 'left', mode: 'skirmish' })).toBe(true);
  });

  it('todo texto tem tradução e toda fala tem gravação', () => {
    for (const t of Object.values(OPENING_TEXT).flatMap((x) => [x.title, x.text])) for (const d of [EN, ES, FR]) expect(d[t], t).toBeTruthy();
    for (const lang of LANGS) {
      const clips = [...sceneVoice('greet'), ...sceneVoice('alarm'), ...sceneVoice('post'), ...phaseVoice('finish')];
      for (const s of OPENING_STEPS) for (const touch of [false, true]) clips.push(...stepVoice(s, touch));
      for (const c of clips) {
        expect(RECORDED.has(`/public/narration/${lang}/${c.id}.mp3`), `${lang}/${c.id}`).toBe(true);
      }
    }
  });

  it('no toque, a voz não manda usar o botão direito', () => {
    expect(stepVoice('order', true).some((c) => c.id === 'abertura-atacar')).toBe(false);
  });
});
