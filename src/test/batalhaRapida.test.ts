import { describe, expect, it } from 'vitest';
import { SKIRMISH_TEXT as T } from '../../shared/skirmish/script.ts';
import { EN } from '../i18n/en.ts';
import { ES } from '../i18n/es.ts';
import { FR } from '../i18n/fr.ts';

// fica aqui, e não em server/: a montagem do servidor (Dockerfile) não tem a pasta src
describe('Batalha Rápida', () => {
  it('todo texto da batalha tem tradução', () => {
    const texts: string[] = [T.ready, ...T.wave, T.rest, T.push, T.finish].flatMap((t): string[] => [t.title, t.text]).concat(Object.values(T.news));
    for (const t of texts) for (const d of [EN, ES, FR]) expect(d[t], t).toBeTruthy();
  });
});
