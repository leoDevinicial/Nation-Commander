import { describe, expect, it } from 'vitest';
import { LANGS } from '../i18n/index.ts';
import { OPENING_STEPS, type SceneShot } from '../../shared/skirmish/opening.ts';
import { Acting, mouthAt, readLips, type Direction } from '../game/render/aide/acting.ts';
import { buildFace, restLook, restMouth, shapeFace } from '../game/render/aide/face.ts';
import { LIPS } from '../game/render/aide/lips.ts';
import { sceneSecs, sceneVoice, stepVoice } from '../ui/hud/openingVoice.ts';

const quiet: Direction = { line: null, track: null, at: 0, stage: null, shock: Infinity, still: false };
const f = buildFace();
const shaped = (m: Partial<ReturnType<typeof restMouth>>, l: Partial<ReturnType<typeof restLook>> = {}) => {
  const out = new Float32Array(f.rest.length);
  shapeFace(f, { ...restMouth(), ...m }, { ...restLook(), ...l }, out);
  return (k: string) => [...out.subarray(f.at[k]! * 3, f.at[k]! * 3 + 3)] as [number, number, number];
};

describe('ajudante de ordens', () => {
  it('sabe a boca de toda fala da abertura, em todas as línguas', () => {
    for (const lang of LANGS) {
      const clips = (['greet', 'alarm'] as SceneShot[]).flatMap((s) => sceneVoice(s, lang));
      for (const s of OPENING_STEPS) for (const touch of [false, true]) clips.push(...stepVoice(s, lang, touch));
      for (const c of clips) {
        const l = LIPS[lang]?.[c.id];
        expect(l, `${lang}/${c.id}`).toBeTruthy();
        expect(l!.gaps.length).toBe(l!.sounds.length);
        if (c.to) expect(l!.secs).toBeCloseTo(c.to, 1);
      }
    }
  });

  it('fecha os lábios no M, no P e no B e abre nas vogais, no instante da voz', () => {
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

  it('o corte para a capital cai na pausa entre as duas frases', () => {
    for (const lang of LANGS) {
      const cut = sceneSecs(lang).greet - 0.75;
      const t = readLips(LIPS[lang]!['1.1']!);
      const last = t.phrases.at(-1)!;
      expect(cut).toBeLessThan(last.at);
      expect(cut).toBeGreaterThan(t.phrases.at(-2)!.end);
    }
  });

  it('o rosto é simétrico, fecha a boca de vez e fecha os olhos', () => {
    const p = shaped({ jaw: 0.3, seal: 1 });
    for (const [a, b] of [['ui', 'li'], ['q1', 'r1'], ['q2', 'r2']] as const) expect(p(a)[1]).toBeCloseTo(p(b)[1], 5); // prettier-ignore
    const o = shaped({ jaw: 0.8, wide: 0.3 });
    expect(o('ui')[1] - o('li')[1]).toBeGreaterThan(0.15);
    for (const k of ['co', 'bM', 'kF', 'u2']) {
      expect(o(k)[0]).toBeCloseTo(-o('-' + k)[0], 5);
      expect(o(k)[1]).toBeCloseTo(o('-' + k)[1], 5);
    }
    const s = shaped({}, { lid: 0 });
    expect(s('u2')[1]).toBeCloseTo(s('d2')[1], 2);
  });

  it('a atuação é a mesma em qualquer ritmo de quadros e nunca estoura', () => {
    const track = readLips(LIPS.pt!['aviso-war_us']!);
    const run = (fps: number) => {
      const a = new Acting(() => 0.5);
      for (let i = 0; i < fps * 3; i++) {
        const t = i / fps;
        a.step(1 / fps, { ...quiet, line: 'aviso-war_us', track, at: t - 0.5, shock: t - 0.1 });
        for (const v of [...Object.values(a.look), ...Object.values(a.head), ...Object.values(a.mouth)]) expect(Math.abs(v)).toBeLessThan(2.5);
      }
      return a.head.yaw;
    };
    expect(run(20)).toBeCloseTo(run(144), 1);
    run(8);
  });
});
