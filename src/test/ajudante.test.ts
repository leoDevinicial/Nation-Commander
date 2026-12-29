// @ts-expect-error a pasta do cliente não tem os tipos do Node
import { readFileSync, statSync } from 'node:fs';
// @ts-expect-error a pasta do cliente não tem os tipos do Node
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { LANGS, type Lang } from '../i18n/index.ts';
import { OPENING, OPENING_STEPS, type SceneShot } from '../../shared/skirmish/opening.ts';
import { Acting, mouthAt, readLips, SCORES, type Direction } from '../game/render/aide/acting.ts';
import { MANNERS, restLook, restMouth, weigh, type Look, type Mouth, type Weights, type Who } from '../game/render/aide/express.ts';
import { express, readHead } from '../game/render/aide/head.ts';
import { LIPS } from '../game/render/aide/lips.ts';
import { sceneSecs, SCENE_CUE, SCENE_SPEAKER, sceneVoice, stepSpeaker, stepVoice } from '../ui/hud/openingVoice.ts';

const WHO = Object.keys(MANNERS) as Who[];
const FACES = ['greet', 'alarm', 'post'] as SceneShot[];
const quiet: Direction = { line: null, track: null, at: 0, stage: null, shock: Infinity, still: false };
const bin = (name: string): ArrayBuffer => new Uint8Array(gunzipSync(readFileSync(`public/rostos/${name}.bin`))).buffer;
const head = readHead(bin('cabeca'));
const moved = (who: Who, m: Partial<Mouth>, l: Partial<Look> = {}): Float32Array => {
  const out = new Float32Array(head.points * 3);
  express(head, new Float32Array(head.points * 3), weigh({ ...restMouth(), ...m }, { ...restLook(), ...l }, MANNERS[who], {}), out);
  return out;
};
const FIRST: Record<string, Who> = { Comandante: 'vidal', Cabo: 'lin', Sargento: 'moreno' };

describe('rostos da abertura', () => {
  it('sabem a boca de toda fala, em todas as línguas, e a legenda diz o nome de quem fala', () => {
    for (const lang of LANGS) {
      const check = (ids: { id: string }[], name: string) => {
        for (const c of ids) {
          const l = LIPS[lang]?.[c.id];
          expect(l, `${lang}/${c.id}`).toBeTruthy();
          expect(l!.gaps.length).toBe(l!.sounds.length);
          expect(statSync(`public/narration/${lang}/${c.id}.mp3`).size).toBeGreaterThan(5000);
          expect(SCORES[c.id]!.who, c.id).toBe(FIRST[name.split(' ')[0]!]);
        }
      };
      for (const s of FACES) check(sceneVoice(s), SCENE_SPEAKER[s]!.name);
      for (const s of OPENING_STEPS) for (const touch of [false, true]) check(stepVoice(s, lang, touch), stepSpeaker(s, lang).name);
    }
  });

  it('fecham os lábios no M, no P e no B e abrem nas vogais, no instante da voz', () => {
    const m = restMouth();
    for (const lang of LANGS)
      for (const [id, l] of Object.entries(LIPS[lang]!)) {
        const t = readLips(l);
        for (const q of t.sounds) {
          const mid = (q.at + q.end) / 2 - 0.035;
          mouthAt(t, mid, 1, m);
          if (q.s === 'm' || q.s === 'p') expect(m.seal, `${lang}/${id} ${q.s} ${q.at}`).toBeGreaterThan(0.9);
          if (q.s === 'a') expect(m.jaw, `${lang}/${id} a ${q.at}`).toBeGreaterThan(0.2);
        }
      }
  });

  it('a cena cabe no prazo, o corte cai na pausa entre as frases e ninguém é cortado no meio da fala', () => {
    for (const lang of LANGS as readonly Lang[]) {
      const secs = sceneSecs(lang);
      expect(Object.values(secs).reduce((a, b) => a + b)).toBeLessThan(OPENING.sceneMax - 2);
      const cut = secs.greet - SCENE_CUE.greet!;
      const t = readLips(LIPS[lang]!['abertura-bemvindo']!);
      expect(cut).toBeLessThan(t.phrases.at(-1)!.at);
      expect(cut).toBeGreaterThan(t.phrases.at(-2)!.end);
      for (const s of ['alarm', 'post'] as const) expect(secs[s] - SCENE_CUE[s]!, `${lang} ${s}`).toBeGreaterThan(LIPS[lang]![sceneVoice(s)[0]!.id]!.secs);
    }
  });

  it('todo músculo pedido existe na malha, e a boca fechada desfaz o queixo aberto', () => {
    const all = Object.fromEntries(Object.keys(restLook()).map((k) => [k, 0.5])) as unknown as Look;
    const w: Weights = {};
    for (const who of WHO) weigh({ jaw: 1, wide: 1, round: 1, up: 1, low: 1, seal: 1, bite: 1, tongue: 1 }, all, MANNERS[who], w);
    for (const k in w) expect(head.shapes.has(k), k).toBe(true);
    // ponto do lábio de baixo que mais desce com o queixo
    const wide = moved('vidal', { jaw: 1 });
    const closed = moved('vidal', { jaw: 1, seal: 1 });
    const shut = head.shapes.get('mouthClose')!;
    let p = 0;
    let best = 0;
    shut.at.forEach((q, i) => {
      if (shut.d[i * 3 + 1]! > best) [best, p] = [shut.d[i * 3 + 1]!, q];
    });
    expect(closed[p * 3 + 1]! - wide[p * 3 + 1]!).toBeGreaterThan(0.03);
  });

  it('cada pessoa diz a mesma coisa do seu jeito', () => {
    const faces = WHO.map((w) => moved(w, { jaw: 0.5, wide: 0.4, up: 0.3, low: 0.3 }, { frown: 0.4 }));
    for (const [a, b] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ] as const) {
      // prettier-ignore
      const far = faces[a]!.reduce((n, v, i) => Math.max(n, Math.abs(v - faces[b]![i]!)), 0);
      expect(far, `${WHO[a]} e ${WHO[b]}`).toBeGreaterThan(0.01);
    }
  });

  it('a atuação é a mesma em qualquer ritmo de quadros e nunca estoura', () => {
    const track = readLips(LIPS.pt!['abertura-guerra']!);
    for (const who of WHO) {
      const run = (fps: number) => {
        const a = new Acting(who, () => 0.5);
        for (let i = 0; i < fps * 3; i++) {
          const t = i / fps;
          a.step(1 / fps, { ...quiet, line: 'abertura-guerra', track, at: t - 0.5, shock: t - 0.1 });
          for (const v of [...Object.values(a.look), ...Object.values(a.head), ...Object.values(a.mouth)]) expect(Math.abs(v)).toBeLessThan(2.5);
        }
        return a.head.yaw;
      };
      expect(run(20)).toBeCloseTo(run(144), 1);
      run(8);
    }
  });
});
