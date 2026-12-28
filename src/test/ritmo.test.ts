import { describe, expect, it } from 'vitest';
import { CalmReads } from '../game/perf/calmReads.ts';
import { FramePacer, PACER } from '../game/perf/pacer.ts';

/** Tela de `hz` com um jogo que leva `cost(t)` ms por quadro desenhado; devolve os intervalos entre os desenhos. */
function play(hz: number, cost: (t: number) => number, secs: number, p = new FramePacer()) {
  const period = 1000 / hz;
  const gaps: number[] = [];
  let slot = 0;
  let last = 0;
  while (slot * period < secs * 1000) {
    const now = slot * period + 1;
    if (p.step(now)) {
      if (last) gaps.push(now - last);
      last = now;
      slot += Math.max(1, Math.ceil(cost(now) / period - 1e-6));
    } else slot++;
  }
  return { p, gaps };
}
/** Custo que alterna: média de uns 70 quadros numa tela de 120. */
const uneven = (t: number) => (Math.sin(t * 12.9898) * 43758.5453) % 1 > 0.2 ? 6 : 14;
const heavy = (t: number) => (Math.abs(Math.sin(t * 12.9898) * 43758.5453) % 1 < 0.3 ? 6 : 14);

describe('ritmo constante no celular', () => {
  it('tela de 120 Hz que o aparelho não acompanha: passa a 60 certinhos', () => {
    const { p, gaps } = play(120, heavy, 20);
    expect(p.locked).toBe(true);
    const tail = gaps.slice(-300);
    expect(tail.every((g) => Math.abs(g - 1000 / 60) < 0.5)).toBe(true);
  });

  it('quem acompanha a tela, ou quase, segue livre', () => {
    expect(play(120, () => 6, 20).p.locked).toBe(false);
    expect(play(120, (t) => (uneven(t) === 14 && t % 7 < 2 ? 14 : 6), 20).p.locked).toBe(false);
  });

  it('60 e 90 Hz nunca são travados', () => {
    expect(play(60, () => 22, 20).p.locked).toBe(false);
    expect(play(90, (t) => (t % 3 < 1 ? 6 : 16), 20).p.locked).toBe(false);
  });

  it('já está parelho na metade (ou abaixo dela): não mexe', () => {
    expect(play(120, () => 12, 20).p.locked).toBe(false);
  });

  it('solta de tempos em tempos e, com folga, fica solto; sem folga, espera cada vez mais', () => {
    const p = new FramePacer();
    const hold = PACER.holdMs / 1000;
    let locks = 0;
    let was = false;
    const watch = { step: (n: number) => { const r = p.step(n); if (p.locked && !was) locks++; was = p.locked; return r; } } as unknown as FramePacer;
    play(120, (t) => (t < hold * 1000 ? heavy(t) : 5), hold + 30, watch);
    expect(p.locked).toBe(false);
    expect(locks).toBeLessThanOrEqual(2);
    locks = 0;
    was = false;
    const q = new FramePacer();
    const w2 = { step: (n: number) => { const r = q.step(n); if (q.locked && !was) locks++; was = q.locked; return r; } } as unknown as FramePacer;
    play(120, heavy, 600, w2);
    // 60 s, 2 min, 4 min… e não uma prova por minuto
    expect(locks).toBeLessThanOrEqual(5);
  });

  it('depois de uma pausa (aba oculta) desenha na hora e mede de novo', () => {
    const { p } = play(120, heavy, 20);
    expect(p.step(60_000)).toBe(true);
  });
});

describe('leitura calma da placa', () => {
  function fakeGl() {
    const log: string[] = [];
    const gl = {
      SYNC_STATUS: 1,
      SIGNALED: 2,
      CONDITION_SATISFIED: 3,
      TIMEOUT_EXPIRED: 4,
      WAIT_FAILED: 5,
      done: false,
      lost: false,
      isContextLost: () => gl.lost,
      getSyncParameter: () => (log.push('status'), gl.done ? 2 : 0),
      clientWaitSync: () => (log.push('wait'), 4),
    };
    return { gl, log };
  }

  it('espera dois quadros, pergunta uma vez por quadro e nunca chama a espera do navegador', () => {
    const { gl, log } = fakeGl();
    let now = 0;
    const r = new CalmReads(gl as never, () => now);
    const ask = () => (gl.clientWaitSync as unknown as (s: object, f: number, t: number) => number)(sync, 1, 0);
    const sync = {};
    for (let i = 0; i < 3; i++) expect(ask()).toBe(gl.TIMEOUT_EXPIRED);
    r.frame();
    ask();
    expect(log).toEqual([]);
    r.frame();
    for (let i = 0; i < 4; i++) ask();
    expect(log).toEqual(['status']);
    gl.done = true;
    r.frame();
    expect(ask()).toBe(gl.CONDITION_SATISFIED);
    expect(log).toEqual(['status', 'status']);
    now = 1;
  });

  it('com a cena parada (sem quadros) a resposta ainda chega, e o contexto perdido não prende ninguém', () => {
    const { gl } = fakeGl();
    let now = 0;
    const r = new CalmReads(gl as never, () => now);
    const ask = (s: object) => (gl.clientWaitSync as unknown as (s: object, f: number, t: number) => number)(s, 1, 0);
    const sync = {};
    gl.done = true;
    ask(sync);
    now = 80;
    expect(ask(sync)).toBe(gl.CONDITION_SATISFIED);
    gl.lost = true;
    expect(ask({})).toBe(gl.WAIT_FAILED);
    r.dispose();
  });
});
