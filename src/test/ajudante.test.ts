// @ts-expect-error a pasta do cliente não tem os tipos do Node
import { readFileSync, statSync } from 'node:fs';
// @ts-expect-error a pasta do cliente não tem os tipos do Node
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { LANGS, type Lang } from '../i18n/index.ts';
import { OPENING, OPENING_STEPS, type SceneShot } from '../../shared/skirmish/opening.ts';
import { VoiceClock } from '../game/audio/voiceClock.ts';
import { Acting, mouthAt, readLips, SCORES, type Direction } from '../game/render/aide/acting.ts';
import { MANNERS, restLook, restMouth, weigh, type Look, type Mouth, type Weights, type Who } from '../game/render/aide/express.ts';
import { express, readHead } from '../game/render/aide/head.ts';
import { LIPS } from '../game/render/aide/lips.ts';
import { sceneSecs, SCENE_CUE, SCENE_SPEAKER, sceneVoice, stepSpeaker, stepVoice } from '../ui/hud/openingVoice.ts';

const WHO = Object.keys(MANNERS) as Who[];
const FACES = ['greet', 'alarm', 'post'] as SceneShot[];
const quiet: Direction = {
  line: null,
  track: null,
  at: 0,
  stage: null,
  shock: Infinity,
  lens: { x: 0, y: 0 },
  soon: false,
  still: false,
};
const bin = (name: string): ArrayBuffer => new Uint8Array(gunzipSync(readFileSync(`public/rostos/${name}.bin`))).buffer;
const head = readHead(bin('cabeca'));
const moved = (who: Who, m: Partial<Mouth>, l: Partial<Look> = {}): Float32Array => {
  const out = new Float32Array(head.points * 3);
  express(head, new Float32Array(head.points * 3), weigh({ ...restMouth(), ...m }, { ...restLook(), ...l }, MANNERS[who], {}), out);
  return out;
};
const FIRST: Record<string, Who> = {
  General: 'vidal',
  Cabo: 'lin',
  Sargento: 'moreno',
};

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
      for (const s of OPENING_STEPS) for (const touch of [false, true]) check(stepVoice(s, touch), stepSpeaker(s).name);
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
          // quem abre o queixo é a gravação: sílaba engolida, boca quase fechada
          if (q.s === 'a' && t.open(mid + 0.035) > 0.3) expect(m.jaw, `${lang}/${id} a ${q.at}`).toBeGreaterThan(0.2);
        }
      }
  });

  it('o queixo anda junto com a abertura medida na voz, em todas as falas', () => {
    const m = restMouth();
    const all: number[] = [];
    for (const lang of LANGS)
      for (const [id, l] of Object.entries(LIPS[lang]!)) {
        const t = readLips(l);
        const a: number[] = [];
        const b: number[] = [];
        for (let s = 0; s < l.secs; s += 0.01) {
          a.push(mouthAt(t, s - 0.035, 1, m).jaw * (1 - m.seal));
          b.push(t.open(s));
        }
        const mean = (v: number[]) => v.reduce((x, y) => x + y, 0) / v.length;
        const [ma, mb] = [mean(a), mean(b)];
        const dot = (p: number[], mp: number, q: number[], mq: number) => p.reduce((n, v, i) => n + (v - mp) * (q[i]! - mq), 0);
        const k = dot(a, ma, b, mb) / Math.sqrt(dot(a, ma, a, ma) * dot(b, mb, b, mb));
        all.push(k);
        expect(k, `${lang}/${id}`).toBeGreaterThan(0.7);
      }
    expect(all.reduce((x, y) => x + y) / all.length).toBeGreaterThan(0.88);
  });

  it('o relógio da voz anda liso mesmo com o som do celular em blocos de 100 ms, com ou sem carimbo', () => {
    for (const stamped of [true, false]) {
      const c = new VoiceClock();
      let before = 0;
      for (let i = 0; i < 400; i++) {
        const now = 5 + i / 60;
        const block = Math.floor((now - 5) / 0.1) * 0.1 + 0.1;
        const t = c.at(now, 1 + block, 0.2, stamped ? { contextTime: 1 + block - 0.25, performanceTime: (5 + block - 0.1) * 1000 } : { contextTime: 0, performanceTime: 0 });
        if (i > 90) {
          expect(t - before, `${stamped} ${i}`).toBeGreaterThan(0.008);
          expect(t - before, `${stamped} ${i}`).toBeLessThan(0.026);
          expect(Math.abs(t - (1 + (now - 5) - 0.15))).toBeLessThan(0.03);
        }
        before = t;
      }
      // saiu da aba e voltou: acerta na hora
      expect(c.at(60, 8, 0.2)).toBeCloseTo(7.8, 5);
    }
  });

  it('o olho salta e para, encara quem joga enquanto a cabeça ainda vira, e pisca com um olho um nada na frente do outro', () => {
    let n = 0;
    const a = new Acting('vidal', () => (n = (n * 16807 + 11) % 2147483647) / 2147483647);
    const track = readLips(LIPS.pt!['abertura-bemvindo']!);
    const lens = { x: -0.35, y: 0 };
    a.step(1 / 60, { ...quiet, lens, stage: { yaw: 0.5, gazeX: 0.1 } });
    let still = 0;
    let uneven = 0;
    let met = Infinity;
    let was = a.look.gazeX + a.head.yaw;
    for (let i = 1; i <= 120; i++) {
      a.step(1 / 60, {
        ...quiet,
        lens,
        line: 'abertura-bemvindo',
        track,
        at: i / 60,
      });
      const at = a.look.gazeX + a.head.yaw;
      if (Math.abs(at - was) < 0.002) still++;
      if (Math.abs(at - lens.x) < 0.06) met = Math.min(met, i / 60);
      if (Math.abs(a.look.shutL - a.look.shutR) > 0.05) uneven++;
      was = at;
    }
    expect(met).toBeLessThan(0.25);
    expect(still).toBeGreaterThan(60);
    expect(uneven).toBeGreaterThan(0);
  });

  it('ninguém se mexe como máquina: a cabeça parte macia, o tronco vem depois e ninguém fica congelado', () => {
    for (const [who, id] of [
      ['vidal', 'abertura-bemvindo'],
      ['lin', 'abertura-guerra'],
      ['moreno', 'abertura-pronto'],
    ] as const) {
      const a = new Acting(who, () => 0.4);
      const track = readLips(LIPS.pt![id]!);
      const fps = 120;
      const yaw: number[] = [];
      const turn: number[] = [];
      let frozen = 0;
      let last = { ...a.head };
      for (let i = 0; i < fps * (track.secs + 1); i++) {
        const at = i / fps - 0.6;
        const on = at >= 0 && at < track.secs;
        a.step(1 / fps, { ...quiet, line: on ? id : null, track: on ? track : null, at, stage: i < fps * 0.4 ? { yaw: 0.6 } : null });
        yaw.push(a.head.yaw);
        turn.push(a.head.turn);
        const speed = Math.hypot(a.head.yaw - last.yaw, a.head.pitch - last.pitch, a.head.roll - last.roll) * fps;
        if (at > 0.6 && speed < 0.02) frozen++;
        last = { ...a.head };
      }
      // quando cada um chega à metade do caminho
      const half = (v: number[]) => v.findIndex((x, i) => i > fps * 0.4 && x < v[Math.floor(fps * 0.4)]! / 2);
      expect(half(turn) - half(yaw), who).toBeGreaterThan(fps * 0.05);
      const jolt = Math.max(...yaw.slice(2).map((v, i) => Math.abs(v - 2 * yaw[i + 1]! + yaw[i]!) * fps * fps));
      expect(jolt, who).toBeLessThan(60);
      expect(frozen / (fps * (track.secs + 0.4)), who).toBeLessThan(0.2);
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
    for (const who of WHO)
      weigh(
        {
          jaw: 1,
          wide: 1,
          round: 1,
          up: 1,
          low: 1,
          seal: 1,
          bite: 1,
          tongue: 1,
        },
        all,
        MANNERS[who],
        w,
      );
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
          a.step(1 / fps, {
            ...quiet,
            line: 'abertura-guerra',
            track,
            at: t - 0.5,
            shock: t - 0.1,
          });
          for (const v of [...Object.values(a.look), ...Object.values(a.head), ...Object.values(a.mouth)]) expect(Math.abs(v)).toBeLessThan(2.5);
        }
        return a.head.yaw;
      };
      expect(run(20)).toBeCloseTo(run(144), 1);
      run(8);
    }
  });
});
