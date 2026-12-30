import { describe, expect, it } from 'vitest';
import type { DropDetail, PerfDetail } from '../../shared/kap/telemetry.ts';
import { parseDiagContext } from '../../shared/kap/telemetry.ts';
import { classifyGpu, gpuLabel } from '../../shared/gpu.ts';
import type { DiagRow } from '../insights.ts';
import { allRows } from '../insights.ts';
import { analyze, browserOf, type KapInput } from './analyze.ts';
import { BEACON_POLICY, BeaconGate, parseBeacon } from './beacon.ts';
import { explainDrop, explainError, GFX, GFX_HIDDEN, lostWhileHidden, signature } from './rules.ts';
import { fisher, mannWhitney, quantile, silence } from './stats.ts';

const NOW = Date.parse('2026-12-24T15:00:00Z');
const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const EDGE = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0';

function row(over: Partial<DiagRow> & { v?: string; ago?: number }): DiagRow {
  const { v = '2.8.0', ago = H, ...r } = over;
  return {
    kind: 'perf',
    detail: null,
    device: {
      gpu: 'NVIDIA GeForce RTX 4050',
      quality: 'high',
      ...({ userAgent: EDGE } as object),
    },
    game_version: v,
    created_at: iso(NOW - ago),
    user_id: 'a',
    guest: false,
    in_match: true,
    ...r,
  };
}
const perf = (r: Partial<PerfDetail>) =>
  JSON.stringify({
    secs: 600,
    frames: 36000,
    avgFps: 90,
    low1Fps: 45,
    worstMs: 60,
    hitchesPerMin: 1,
    ...r,
  });
const drop = (d: Partial<DropDetail>) =>
  JSON.stringify({
    ev: 'drop',
    how: 'silence',
    age: 300,
    quiet: 5000,
    off: 2000,
    tries: 1,
    rtt50: 60,
    rtt95: 90,
    jit: 5,
    ...d,
  });
const base = (diags: DiagRow[], over: Partial<KapInput> = {}): KapInput => ({
  profiles: [{ id: 'a', username: 'ana', created_at: iso(NOW - 40 * 24 * H) }],
  matches: [],
  players: [],
  diags,
  ...over,
});
const inc = (i: KapInput, id: string) => analyze(i, NOW)[30].incidents.find((x) => x.id === id);

describe('KAP: contas', () => {
  it('Fisher, silêncio, mediana e Mann-Whitney batem com valores conhecidos', () => {
    // tabela 3/3 contra 0/3: 1 em 20
    expect(fisher(3, 3, 3, 6)).toBeCloseTo(0.05, 6);
    expect(fisher(0, 3, 3, 6)).toBeCloseTo(1, 6);
    expect(silence(0.1, 30)).toBeCloseTo(0.0424, 3);
    expect(quantile([1, 2, 3, 4])).toBe(2.5);
    const a = Array.from({ length: 12 }, (_, i) => 50 + i);
    expect(
      mannWhitney(
        a,
        a.map((x) => x + 20),
      ),
    ).toBeLessThan(0.001);
    expect(mannWhitney(a, a)).toBeGreaterThan(0.9);
    expect(mannWhitney([5, 5, 5], [5, 5, 5])).toBe(1);
  });
});

describe('KAP: erros', () => {
  it('o mesmo erro em publicações diferentes tem uma assinatura só', () => {
    const a = "Uncaught TypeError: Cannot read properties of undefined (reading 'count') @ GameScreen-DhQUwyEe.js:675:44074";
    const b = "Uncaught TypeError: Cannot read properties of undefined (reading 'count') @ GameScreen-cDKHe31r.js:567:44064";
    expect(signature(a)).toBe(signature(b));
    expect(signature(a)).toContain('GameScreen.js');
    expect(explainError(a).title).toContain('"count"');
  });

  it('reconhece as causas dos erros que já aconteceram', () => {
    expect(explainError('promessa: Failed to fetch dynamically imported module: https://nationcommander.vercel.app/assets/es-CnvoXzB7.js').id).toBe('arquivo-antigo');
    expect(explainError('cena da partida: THREE.WebGLRenderer: Error creating WebGL context. at new Od').id).toBe('sem-webgl');
    expect(explainError('Uncaught Error: Minified React error #185; visit https://react.dev/errors/185').id).toBe('react-185');
    expect(explainError("NotFoundError: Failed to execute 'removeChild' on 'Node'").id).toBe('dom-externo');
    for (const t of ['Uncaught  @ index-CNIkuxZ0.js:9:98035', 'promessa: Ma', ''])
      expect(explainError(t)).toMatchObject({
        title: expect.stringMatching(/^Erro sem mensagem/),
        confidence: 'baixa',
      });
  });
});

describe('KAP: quedas', () => {
  const quiet = { crowd: false, lag: null };
  const d = (x: Partial<DropDetail>): DropDetail => ({
    ev: 'drop',
    how: 'silence',
    age: 100,
    quiet: 5000,
    off: 1000,
    tries: 1,
    rtt50: 60,
    rtt95: 90,
    jit: 5,
    ...x,
  });
  it('separa a culpa do jogador, do servidor e do caminho', () => {
    expect(explainDrop(d({ code: 1012, how: 'close' }), quiet).id).toBe('queda-reinicio');
    expect(explainDrop(d({ hid: 'now' }), quiet).side).toBe('jogador');
    expect(explainDrop(d({ noNet: true }), quiet).id).toBe('queda-sem-internet');
    expect(explainDrop(d({ stall: 9000 }), quiet).id).toBe('queda-pagina-travada');
    expect(explainDrop(d({}), { crowd: true, lag: null }).side).toBe('servidor');
    expect(explainDrop(d({}), { crowd: false, lag: 5000 }).id).toBe('queda-laco');
    expect(explainDrop(d({ rtt95: 900 }), quiet).id).toBe('queda-rede-ruim');
    expect(explainDrop(d({}), quiet)).toMatchObject({
      id: 'queda-corte',
      confidence: 'baixa',
    });
  });

  it('a mesma queda vista pelo jogador e pelo servidor conta uma vez, com o atraso do servidor', () => {
    const at = NOW - 2 * H;
    const i = base([row({ detail: drop({ off: 3000 }), created_at: iso(at + 3000) })], {
      matches: [
        {
          id: 'm',
          started_at: iso(at - H),
          ended_at: iso(at + H),
          duration_seconds: 7200,
          mode: 'pvp',
          end_reason: 'forfeit',
          game_version: '2.8.0',
          conn: [
            {
              slot: 0,
              drops: 1,
              longestOfflineS: 3,
              causes: { 'conexão perdida': 1 },
              events: [
                {
                  at: iso(at + 1000),
                  s: 3600,
                  cause: 'conexão perdida',
                  code: 1006,
                  age: 300,
                  rtt: 60,
                  missed: 1,
                  lag: 4200,
                  off: 2,
                },
              ],
            },
          ],
        },
      ],
      players: [
        {
          match_id: 'm',
          slot: 0,
          player_id: 'a',
          is_ai: false,
          country_id: 'BRA',
          result: 'loss',
        },
      ],
    });
    const r = analyze(i, NOW)[30];
    expect(r.network.drops).toBe(1);
    expect(r.network.causes[0]).toMatchObject({
      id: 'queda-laco',
      side: 'servidor',
      n: 1,
    });
    expect(r.health.dropFree).toEqual({ ok: 0, total: 1 });
  });

  it('duas pessoas caindo juntas apontam para o servidor', () => {
    const r = analyze(base([row({ detail: drop({}) }), row({ detail: drop({}), user_id: 'b', ago: H - 4000 })]), NOW)[30];
    expect(r.network.causes).toEqual([expect.objectContaining({ id: 'queda-coletiva', n: 2, people: 2 })]);
  });
});

describe('KAP: desempenho e grupos', () => {
  it('engasgo vira a causa medida; relatório antigo diz que não foi medido', () => {
    expect(
      inc(
        base([
          row({
            detail: perf({ hitchesPerMin: 8, why: { shader: 20, gpu: 3 } }),
          }),
        ]),
        'engasgo-shader',
      ),
    ).toMatchObject({ confidence: 'alta', events: 1 });
    expect(inc(base([row({ detail: perf({ hitchesPerMin: 8 }) })]), 'engasgo-indefinido')!.confidence).toBe('baixa');
    expect(inc(base([row({ detail: perf({ avgFps: 20, cpu50: 8, gpu50: 40 }) })]), 'lento-gpu')).toBeTruthy();
    expect(inc(base([row({ detail: perf({ avgFps: 30, cap30: true }) })]), 'lento-economia')!.priority).toBe(3);
  });

  it('aponta o grupo afetado só com prova', () => {
    const many: DiagRow[] = [];
    for (let i = 0; i < 6; i++)
      many.push(
        row({
          user_id: `i${i}`,
          device: { gpu: 'Intel(R) UHD Graphics 620' },
          detail: perf({ avgFps: 22 }),
        }),
      );
    for (let i = 0; i < 8; i++) many.push(row({ user_id: `n${i}`, detail: perf({}) }));
    const x = inc(base(many), 'lento-integrada')!;
    expect(x.segments[0]).toMatchObject({
      label: 'Placa integrada',
      hit: 6,
      size: 6,
      otherHit: 0,
      otherSize: 8,
    });
    expect(x).toMatchObject({ people: 6, base: 14, priority: 1 });
    // com uma pessoa só, nada de apontar grupo
    expect(inc(base([many[0]!, ...many.slice(6)]), 'lento-integrada')!.segments).toEqual([]);
  });

  it('diz se parou de verdade ou se falta amostra', () => {
    const err = (v: string, ago: number) => row({ kind: 'error', detail: 'TypeError: x is not a function', v, ago });
    const runs = (v: string, n: number, ago: number) => Array.from({ length: n }, (_, i) => row({ v, ago: ago - i * 1000, detail: perf({}) }));
    const old = [...runs('2.7.0', 10, 200 * H), err('2.7.0', 201 * H), err('2.7.0', 202 * H), err('2.7.0', 203 * H)];
    const id = 'erro:TypeError: x is not a function';
    expect(inc(base([...old, ...runs('2.8.0', 30, 50 * H)]), id)!.status).toBe('resolvido');
    expect(inc(base([...old, ...runs('2.8.0', 2, 50 * H)]), id)!.status).toBe('quieto');
    expect(inc(base([...runs('2.7.0', 12, 200 * H), err('2.8.0', H)]), id)!.status).toBe('novo');
    expect(inc(base([...old, ...runs('2.8.0', 25, 100 * H), err('2.9.0', H)]), id)!.status).toBe('voltou');
  });

  it('compara versões no mesmo tipo de aparelho', () => {
    const runs = (v: string, fps: number, ago: number) => Array.from({ length: 10 }, (_, i) => row({ v, ago: ago - i * 1000, detail: perf({ avgFps: fps + i }) }));
    const [b, a] = analyze(base([...runs('2.7.0', 50, 100 * H), ...runs('2.8.0', 90, 50 * H)]), NOW)[30].versions;
    expect(a).toMatchObject({ version: '2.7.0', verdict: 'primeira' });
    expect(b).toMatchObject({ version: '2.8.0', verdict: 'melhor' });
  });
});

describe('KAP: causas que só aparecem cruzando os relatórios', () => {
  // números de uma partida real de 17/12, em notebooks fracos
  const seq = [9.1, 10.1, 9.1, 6.9, 3.3];
  const slow = (who: string) =>
    seq.map((avgFps, i) => row({ user_id: who, ago: (60 - i * 10) * 60_000, detail: perf({ avgFps, hitchesPerMin: 400, secs: 590, final: i === 4, pingP50: 400, pingP95: 600 }) }));

  it('FPS caindo na mesma partida vira um problema próprio', () => {
    const x = inc(base([...slow('a'), ...slow('b')]), 'piora-com-o-tempo')!;
    expect(x).toMatchObject({ events: 2, people: 2, priority: 1 });
    expect(x.samples[0]!.text).toContain('9,1 → 10,1 → 9,1 → 6,9 → 3,3');
    // partida estável não entra
    expect(inc(base(seq.map((_, i) => row({ ago: (60 - i * 10) * 60_000, detail: perf({ final: i === 4 }) }))), 'piora-com-o-tempo')).toBeUndefined();
  });

  it('queda de quem estava a 9 FPS é lentidão, não rede, e o ping dessa hora não conta', () => {
    const r = analyze(
      base(slow('a'), {
        matches: [
          {
            id: 'm',
            started_at: iso(NOW - 70 * 60_000),
            ended_at: iso(NOW - 19 * 60_000),
            duration_seconds: 3000,
            mode: 'pvp',
            end_reason: 'forfeit',
            game_version: '2.8.0',
            conn: [{ slot: 0, drops: 4, longestOfflineS: 14, causes: { 'ping sem resposta': 4 } }],
          },
        ],
        players: [{ match_id: 'm', slot: 0, player_id: 'a', is_ai: false, country_id: 'BRA', result: 'loss' }],
      }),
      NOW,
    )[30];
    expect(r.network.causes).toEqual([expect.objectContaining({ id: 'queda-lentidao', side: 'jogador', n: 4 })]);
    expect(r.network.pingP50).toBeNull();
    expect(r.incidents.some((i) => i.id === 'ping-longe')).toBe(false);
  });

  it('outra gente jogando bem não prova que o problema acabou', () => {
    const bad = [1, 2, 3].map((i) => row({ user_id: 'x', v: '2.2.0', ago: 200 * H + i, detail: perf({ avgFps: 9 }), device: { gpu: 'Intel(R) UHD Graphics' } }));
    const x = inc(base([...bad, ...Array.from({ length: 40 }, (_, i) => row({ ago: H + i, detail: perf({}) }))]), 'lento-integrada')!;
    expect(x.status).toBe('ativo');
    expect(x.statusNote).toContain('não jogou as versões seguintes');
  });
});

describe('KAP: placas', () => {
  it('nomes e tipos que apareceram de verdade', () => {
    const jsl = 'ANGLE (Intel, Vulkan 1.3.289 (Intel(R) UHD Graphics (JSL) (0x00004E55)), Intel open-source Mesa driver)';
    const r3 = 'ANGLE (AMD, AMD Radeon R3 Graphics (stoney LLVM 15.0.7), OpenGL ES 3.2)';
    expect(gpuLabel(jsl)).toBe('Intel UHD Graphics');
    expect(gpuLabel(r3)).toBe('AMD Radeon R3 Graphics');
    expect(gpuLabel('ANGLE (Intel, Intel(R) HD Graphics 400 Direct3D11 vs_5_0 ps_5_0), or similar')).toBe('Intel HD Graphics 400');
    expect([classifyGpu(jsl), classifyGpu(r3)]).toEqual(['integrated', 'integrated']);
  });
});

describe('KAP: jornada, contexto e entrada', () => {
  it('funil da primeira partida e onde desistem', () => {
    const play = (x: object) =>
      row({
        detail: JSON.stringify({
          ev: 'play',
          visit: 1,
          match: 1,
          orders: 0,
          secs: 90,
          end: 'closed',
          ...x,
        }),
      });
    const j = analyze(
      base([
        play({ load: 4 }),
        play({
          load: 6,
          order: 20,
          build: 60,
          secs: 1200,
          orders: 30,
          end: 'win',
        }),
        play({ match: 5, secs: 50 }),
      ]),
      NOW,
    )[7].journey;
    expect(j).toMatchObject({ matches: 3, firstMatches: 2, loadP50: 5 });
    expect(j.funnel.map((x) => x.n)).toEqual([2, 2, 1, 1, 0, 1, 1]);
    expect(j.leaveAt.find((x) => x.label === '1–3')!.count).toBe(1);
  });

  it('por que param: respostas, sinais e últimos momentos, sem nome e sem sandbox', () => {
    let n = 0;
    const ev = (d: object, ctx: object = {}) => row({ user_id: `p${n++}`, detail: JSON.stringify(d), device: { ctx } as DiagRow['device'] });
    const play = { ev: 'play', visit: 1, match: 1, orders: 2, secs: 90, end: 'gone', at: 'prédio hq', idle: 50, gap: 62, fps: 18 };
    const j = analyze(
      base([
        ev(play, { mode: 'vs_ai', trail: ['-90s tela game', '-60s ordem build'] }),
        ev({ ...play, end: 'saved' }),
        ev(play, { mode: 'sandbox' }),
        ev({ ev: 'why', why: 'lost', match: 1, secs: 90, end: 'gone' }),
        // recarregou no meio e seguiu na mesma partida: não largou
        row({ detail: JSON.stringify(play), user_id: 'b', created_at: iso(NOW - H) }),
        row({ detail: JSON.stringify({ ...play, match: 2, secs: 600, end: 'win' }), user_id: 'b', created_at: iso(NOW - H + 660_000) }),
        ev({ ev: 'why', why: 'inventado', match: 1, secs: 90, end: 'gone' }),
      ]),
      NOW,
    )[7].journey;
    expect(j.answers).toEqual([{ label: 'Não entendi o que fazer', n: 1 }]);
    expect(j).toMatchObject({ quits: 1, stuck: 1, slow: 1 });
    expect(j.lasts).toHaveLength(1);
    expect(j.lasts[0]).toMatchObject({ open: 'prédio hq', gap: 62, fps: 18, steps: ['-60s ordem build'] });
  });

  it('a visita de um convidado que depois entra na conta é a mesma pessoa', () => {
    const r = analyze(
      base([
        row({
          user_id: null,
          guest: true,
          display_name: 'página fechada',
          device: { ctx: { ses: 'abc' } } as DiagRow['device'],
          detail: perf({}),
        }),
        row({
          device: { ctx: { ses: 'abc' } } as DiagRow['device'],
          detail: perf({}),
        }),
      ]),
      NOW,
    )[30];
    expect(r.health.people).toBe(1);
  });

  it('relatório estranho não derruba a análise nem vaza id de conta', () => {
    const bad = [
      '{',
      '[]',
      'null',
      '{"avgFps":"x"}',
      '{"avgFps":10,"why":7}',
      '{"avgFps":10,"hitchesPerMin":9,"why":{"x":3,"__proto__":1},"top":[1]}',
      '{"ev":"drop"}',
      '{"ev":"play","secs":"a"}',
      '{"ev":"drop","off":1,"age":1,"how":"??"}',
    ];
    const out = analyze(base(bad.map((detail) => row({ detail, user_id: 'conta-secreta', device: null }))), NOW);
    expect(JSON.stringify(out)).not.toContain('conta-secreta');
    expect(analyze(base([]), NOW)[7].incidents).toEqual([]);
  });

  it('contexto só com campos conhecidos, curtos e com limite', () => {
    const c = parseDiagContext({
      v: '2.8.0',
      ses: 'x'.repeat(90),
      up: -1,
      ago: 1e12,
      scr: '<b>jogo</b>',
      trail: Array.from({ length: 40 }, () => 'y'.repeat(200)),
      hack: 1,
      tr: 'sim',
    })!;
    expect(c).not.toHaveProperty('hack');
    expect(c).not.toHaveProperty('up');
    expect(c).not.toHaveProperty('ago');
    expect(c).not.toHaveProperty('tr');
    expect(c.ses).toHaveLength(12);
    expect(c.scr).toBe('bjogo/b');
    expect(c.trail).toHaveLength(12);
    expect(c.trail![0]).toHaveLength(48);
    expect(parseDiagContext([1])).toBeUndefined();
  });

  it('último aviso: só diagnóstico, sem conta, com teto por IP', () => {
    const item = { t: 'client_diag', kind: 'error', detail: 'x' };
    const recs = parseBeacon(
      JSON.stringify({
        items: [item, { t: 'cmd' }, { ...item, user_id: 'a', display_name: 'ana' }, ...Array(20).fill(item)],
      }),
      '2.8.0',
    );
    expect(recs.length).toBeLessThanOrEqual(BEACON_POLICY.maxItems);
    expect(recs.every((r) => r.user_id === null && r.guest && r.display_name === 'página fechada')).toBe(true);
    expect(parseBeacon('lixo', 'x')).toEqual([]);
    let t = 1e6;
    const g = new BeaconGate(() => t);
    for (let i = 0; i < BEACON_POLICY.perIp; i++) expect(g.allow('1')).toBe(true);
    expect(g.allow('1')).toBe(false);
    expect(g.allow('2')).toBe(true);
    t += BEACON_POLICY.windowMs;
    expect(g.allow('1')).toBe(true);
  });

  it('lê o banco inteiro, além das 1000 linhas por pedido', async () => {
    const all = Array.from({ length: 2300 }, (_, i) => i);
    const r = await allRows(async (a, b) => ({
      data: all.slice(a, b + 1),
      error: null,
    }));
    expect(r.data).toHaveLength(2300);
    expect(browserOf(EDGE)).toBe('Edge');
  });
});

describe('imagem perdida: escondido não é defeito (30/12)', () => {
  it('separa pelo que o navegador diz e, nas versões antigas, pelo último passo', () => {
    expect(lostWhileHidden('escondido há 200 s, 60 FPS', undefined)).toBe(true);
    expect(lostWhileHidden('à vista, 60 FPS', ['-3s esconde a aba'])).toBe(false);
    expect(lostWhileHidden(null, ['-90s ordem build', '-60s esconde a aba'])).toBe(true);
    expect(lostWhileHidden(null, ['-90s esconde a aba', '-60s volta para a aba'])).toBe(false);
    expect(lostWhileHidden(null, undefined)).toBe(false);
  });

  it('a perda à vista continua grave; a escondida vira aviso leve', () => {
    expect(GFX_HIDDEN.severity).toBeLessThan(GFX.context_lost.severity);
    const kap = JSON.stringify(
      analyze(
        base([
          row({ kind: 'context_lost', detail: 'escondido há 200 s, 60 FPS' }),
          row({ kind: 'context_lost', detail: 'à vista, 60 FPS', user_id: 'b' }),
        ]),
        NOW,
      ),
    );
    expect(kap).toContain(GFX_HIDDEN.title);
    expect(kap).toContain(GFX.context_lost.title);
  });
});
