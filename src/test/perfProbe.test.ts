import { describe, expect, it } from 'vitest';
import type { ClientMessage } from '../../shared/protocol.ts';
import { Journey, stepOf, Trail } from '../lib/kapTrail.ts';
import { PerfProbe, scriptName } from '../lib/perfProbe.ts';

/** Quadros lisos de 16 ms até `t` ms; devolve o relógio. */
function smooth(p: PerfProbe, from: number, n: number, cpu = 5, programs = 10): number {
  let t = from;
  for (let i = 0; i < n; i++) p.frame((t += 16), 16, cpu, 200, programs, 30);
  return t;
}

describe('sonda dos engasgos (KAP)', () => {
  it('dá a cada engasgo a causa que tomou o quadro', () => {
    const p = new PerfProbe();
    p.begin(0);
    let t = smooth(p, 0, 1500); // passa dos 20 s de abertura
    p.report(t);
    t = smooth(p, t, 5);
    // cena: o quadro anterior trabalhou 90 ms
    p.frame((t += 16), 16, 90, 200, 10, 30);
    p.frame((t += 100), 100, 5, 200, 10, 30);
    // efeito novo: o quadro anterior compilou programas
    p.frame((t += 16), 16, 80, 200, 14, 30);
    p.frame((t += 90), 90, 5, 200, 14, 30);
    // estado do servidor
    p.state(70);
    p.frame((t += 90), 90, 5, 200, 14, 30);
    // nada explica: placa
    p.frame((t += 90), 90, 5, 200, 14, 30);
    // interface, contada pelo navegador
    p.longFrame({
      start: t,
      duration: 100,
      ui: 80,
      scripts: [{ name: 'index.js:render', ms: 10 }],
    });
    p.frame((t += 100), 100, 5, 200, 14, 30);
    const r = p.report(t + 5000);
    expect(r.why).toEqual({ scene: 1, shader: 1, state: 1, gpu: 1, ui: 1 });
    expect(r.top).toEqual(['index.js:render 10ms']);
    expect(r).toMatchObject({ cpu50: 5, calls: 200, units: 30, frz: 0 });
  });

  it('abertura conta à parte, aba escondida não conta e congelamento sim', () => {
    const p = new PerfProbe();
    p.begin(0);
    let t = smooth(p, 0, 20);
    p.frame((t += 200), 200, 5, 1, 1, 1);
    p.pause();
    p.frame((t += 9000), 9000, 5, 1, 1, 1);
    p.frame((t += 1500), 1500, 5, 1, 1, 1);
    const r = p.report(t + 5000);
    expect(r.why).toEqual({ open: 2 });
    expect(r.frz).toBe(1);
  });

  it('nome do código sem endereço nem o que muda a cada publicação', () => {
    expect(
      scriptName({
        duration: 1,
        sourceURL: 'https://x.y/assets/GameScreen-DhQUwyEe.js',
        sourceFunctionName: 'frame',
      }),
    ).toMatch(/^(GameScreen\.js:frame|fora do site)$/);
    expect(scriptName({ duration: 1, invoker: 'TimerHandler:setTimeout' })).toBe('página:TimerHandler:setTimeout');
  });
});

describe('trilha e jornada (KAP)', () => {
  const build = {
    t: 'cmd',
    cmd: { type: 'build', buildingType: 'house', cx: 3, cy: 4 },
  } as ClientMessage;
  it('guarda os passos sem posição nem alvo, juntando repetidos', () => {
    const tr = new Trail();
    tr.add(stepOf(build)!, 0);
    tr.add(stepOf(build)!, 1000);
    tr.add('tela game', 2000);
    expect(tr.list(12_000)).toEqual(['-11s ordem build x2', '-10s tela game']);
    expect(stepOf({ t: 'chat', text: 'segredo' })).toBeNull();
    for (let i = 0; i < 50; i++) tr.add(`p${i}`, i);
    expect(tr.list(60_000)).toHaveLength(12);
  });

  it('marcos da partida', () => {
    const j = new Journey(0, 1, 1);
    j.note(
      {
        t: 'cmd',
        cmd: { type: 'produce', buildingId: 1, unitType: 'citizen' },
      } as ClientMessage,
      4000,
    );
    j.note(build, 9000);
    j.note(
      {
        t: 'cmd',
        cmd: { type: 'produce', buildingId: 1, unitType: 'recruit' },
      } as ClientMessage,
      30_000,
    );
    expect(j.report(60_000, 2500, 'closed')).toEqual({
      ev: 'play',
      visit: 1,
      match: 1,
      load: 2.5,
      order: 4,
      build: 9,
      unit: 30,
      orders: 3,
      secs: 60,
      end: 'closed',
      idle: 60,
      gap: 60,
    });
  });
});
