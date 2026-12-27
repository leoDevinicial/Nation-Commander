import { describe, expect, it } from 'vitest';
import { awardFor, RANK_NAMES, RANK_RULES, rankGrade, rankProgress, RANKS, roomFit, skillAfter, TOP_RANK, type RankMatch, type RankSeat } from '../rank.ts';

const seat = (slot: number, userId: string | null, p: Partial<RankSeat> = {}): RankSeat => ({
  slot,
  userId,
  isAI: false,
  team: null,
  result: 'loss',
  activity: 40,
  stay: 3600,
  quit: false,
  ...p,
});
const match = (seats: RankSeat[], p: Partial<RankMatch> = {}): RankMatch => ({
  seconds: 3600,
  tournament: false,
  seats,
  ...p,
});
const even = () => 1000;
const total = (m: RankMatch, slot: number, skill: (u: string | null) => number = even, recent = 0) => awardFor(m, slot, skill, recent).exp;

describe('escada das patentes', () => {
  it('26 patentes, na ordem combinada, com o Baluarte até o III e o topo único', () => {
    expect(RANKS).toHaveLength(26);
    expect(TOP_RANK).toBe(25);
    expect(RANKS.map((r) => `${r.name} ${rankGrade(r)}`.trim()).slice(0, 10)).toEqual([
      'Sentinela I',
      'Sentinela II',
      'Guardião I',
      'Guardião II',
      'Veterano I',
      'Veterano II',
      'Baluarte I',
      'Baluarte II',
      'Baluarte III',
      'Capitão I',
    ]);
    expect(RANKS[TOP_RANK]).toMatchObject({
      id: 'nations-commander',
      name: 'Nations Commander',
      grade: 0,
    });
    expect(new Set(RANKS.map((r) => r.name)).size).toBe(RANK_NAMES.length);
    // cada degrau é maior ou igual ao anterior: sem salto escondido no fim
    const steps = RANKS.slice(1).map((r, i) => r.at - RANKS[i]!.at);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThanOrEqual(steps[i - 1]!);
  });

  it('a experiência leva à patente certa e a barra nunca passa do degrau', () => {
    expect(rankProgress(0)).toMatchObject({
      rank: { index: 0 },
      into: 0,
      need: 70,
      share: 0,
    });
    for (const r of RANKS) expect(rankProgress(r.at).rank.index).toBe(r.index);
    expect(rankProgress(RANKS[5]!.at - 1).rank.index).toBe(4);
    expect(rankProgress(1e6)).toMatchObject({
      rank: { index: TOP_RANK },
      next: null,
      share: 1,
    });
  });
});

describe('o que uma partida rende', () => {
  it('todos ganham pela presença; a vitória soma pela dificuldade', () => {
    const m = match([seat(0, 'a', { result: 'win' }), seat(1, 'b')]);
    expect(total(m, 0)).toBe(100);
    expect(total(m, 1)).toBe(40);
    // vencer alguém muito melhor vale mais que vencer alguém muito pior
    const skill = (u: string | null) => (u === 'a' ? 900 : 1300);
    const hard = awardFor(m, 0, skill, 0);
    const easy = awardFor(match([seat(0, 'a'), seat(1, 'b', { result: 'win' })]), 1, skill, 0);
    expect(hard.odds).toBe('harder');
    expect(easy.odds).toBe('easier');
    expect(hard.exp).toBeGreaterThan(140);
    expect(easy.exp).toBeLessThan(55);
    // três nações iguais: um terço de chance, vitória maior que no um contra um
    expect(total(match([seat(0, 'a', { result: 'win' }), seat(1, 'b'), seat(2, 'c')]), 0)).toBe(120);
  });

  it('nunca tira experiência de ninguém', () => {
    for (const result of ['win', 'loss', 'draw'] as const)
      for (const quit of [false, true])
        for (const stay of [0, 200, 400, 3600])
          for (const recent of [0, 3, 4, 9])
            for (const tournament of [false, true])
              expect(
                awardFor(
                  match([seat(0, 'a', { result, quit, stay }), seat(1, 'b')], {
                    tournament,
                  }),
                  0,
                  even,
                  recent,
                ).exp,
              ).toBeGreaterThanOrEqual(0);
  });

  it('não conta: contra a IA, contra convidado, só entre aliados, partida curta ou sem jogar', () => {
    const why = (m: RankMatch, slot = 0) => awardFor(m, slot, even, 0).skip;
    expect(why(match([seat(0, 'a', { result: 'win' }), seat(1, null, { isAI: true })]))).toBe('rival');
    expect(why(match([seat(0, 'a', { result: 'win' }), seat(1, null)]))).toBe('rival');
    expect(why(match([seat(0, 'a', { team: 1, result: 'win' }), seat(1, 'b', { team: 1, result: 'win' }), seat(2, null, { isAI: true })]))).toBe('rival');
    expect(why(match([seat(0, 'a', { result: 'win' }), seat(1, 'b', { activity: 1 })]))).toBe('rival');
    expect(why(match([seat(0, 'a', { result: 'win' }), seat(1, 'b', { quit: true, stay: 90 }), seat(2, null, { isAI: true })]))).toBe('rival');
    expect(why(match([seat(0, 'a', { result: 'win', stay: 200 }), seat(1, 'b', { stay: 200 })], { seconds: 200 }))).toBe('short');
    expect(why(match([seat(0, 'a', { activity: 0 }), seat(1, 'b')]))).toBe('idle');
    expect(why(match([seat(0, 'a'), seat(1, 'a', { result: 'win' })]))).toBe('rival');
  });

  it('quem se rende recebe pelo tempo que ficou', () => {
    const m = (stay: number) => match([seat(0, 'a', { quit: true, stay }), seat(1, 'b', { result: 'win' })]);
    expect(total(m(600), 0)).toBe(20);
    expect(total(m(1200), 0)).toBe(40);
    expect(total(m(3000), 0)).toBe(40);
    expect(total(match([seat(0, 'a', { team: 1, quit: true, stay: 600, result: 'win' }), seat(1, 'b', { team: 1, result: 'win' }), seat(2, 'c', { team: 2 })]), 0)).toBeLessThan(
      total(match([seat(0, 'a', { team: 1, result: 'win' }), seat(1, 'b', { team: 1, result: 'win' }), seat(2, 'c', { team: 2 })]), 0),
    );
  });

  it('descanso: três inteiras, uma pela metade e depois nada; o torneio vale inteiro com bônus', () => {
    const m = match([seat(0, 'a', { result: 'win' }), seat(1, 'b')]);
    expect([0, 1, 2, 3, 4, 7].map((n) => total(m, 0, even, n))).toEqual([100, 100, 100, 50, 0, 0]);
    expect(awardFor(m, 0, even, 4).skip).toBe('rest');
    expect(total({ ...m, tournament: true }, 0, even, 7)).toBe(150);
    // as partes mostradas na tela sempre somam o total
    for (const n of [0, 3])
      for (const t of [false, true]) {
        const a = awardFor({ ...m, tournament: t }, 0, even, n);
        expect(a.parts.reduce((s, p) => s + p.exp, 0)).toBe(a.exp);
      }
  });
});

describe('nível de habilidade', () => {
  it('sobe de quem vence e desce de quem perde; partida curta não mexe', () => {
    const m = match([seat(0, 'a', { result: 'win' }), seat(1, 'b')]);
    const s = skillAfter(m, even, () => 20);
    expect(s.get('a')).toBe(1000 + RANK_RULES.skill.k / 2);
    expect(s.get('b')).toBe(1000 - RANK_RULES.skill.k / 2);
    expect(skillAfter({ ...m, seconds: 60 }, even, () => 20).size).toBe(0);
  });

  it('vencer sempre o mesmo adversário rende cada vez menos', () => {
    const r = new Map([
      ['a', 1000],
      ['b', 1000],
    ]);
    const skill = (u: string | null) => r.get(u ?? '') ?? 1000;
    const got: number[] = [];
    for (let i = 0; i < 12; i++) {
      const m = match([seat(0, 'a', { result: 'win' }), seat(1, 'b')]);
      got.push(total(m, 0, skill));
      for (const [u, v] of skillAfter(m, skill, () => i)) r.set(u, v);
    }
    for (let i = 1; i < got.length; i++) expect(got[i]!).toBeLessThanOrEqual(got[i - 1]!);
    expect(got.at(-1)).toBeLessThan(70);
  });
});

describe('salas perto do nível', () => {
  it('compara com a média da sala', () => {
    expect(roomFit(3, [])).toEqual({ distance: 0, fit: 'near' });
    expect(roomFit(3, [5, 6]).fit).toBe('near');
    expect(roomFit(3, [14]).fit).toBe('above');
    expect(roomFit(20, [2, 4]).fit).toBe('below');
  });
});
