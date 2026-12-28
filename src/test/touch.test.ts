import { describe, expect, it, vi } from 'vitest';
import { LONG_PRESS_MS, TAP_MAX_MS, TAP_SLOP, TouchGestures, type GestureHandlers, type Timer } from '../game/input/TouchGestures.ts';

function setup(box = false) {
  const calls: string[] = [];
  const h: GestureHandlers = {
    tap: (x, y, d) => calls.push(`tap ${x},${y}${d ? ' double' : ''}`),
    longPress: (x, y) => void calls.push(`long ${x},${y}`),
    pan: (dx, dy) => calls.push(`pan ${+dx.toFixed(3)},${+dy.toFixed(3)}`),
    fling: (vx, vy) => calls.push(`fling ${Math.round(vx)},${Math.round(vy)}`),
    pinch: (s, r, dx, dy) => calls.push(`pinch ${s.toFixed(2)} ${r.toFixed(2)} ${dx},${dy}`),
    box: (x0, y0, x1, y1, done) => calls.push(`box ${x0},${y0}-${x1},${y1}${done ? ' done' : ''}`),
    cancel: () => calls.push('cancel'),
  };
  let pending: { fn: () => void; id: number } | null = null;
  const timer: Timer = {
    set: (fn) => {
      pending = { fn, id: 1 };
      return 1;
    },
    clear: () => (pending = null),
  };
  const g = new TouchGestures(h, () => box, timer);
  return { g, calls, fireTimer: () => pending?.fn(), hasTimer: () => pending !== null };
}

describe('gestos de toque', () => {
  it('toque curto e parado vira tap; dois toques próximos viram tap duplo', () => {
    const { g, calls } = setup();
    g.down({ id: 1, x: 100, y: 100, t: 0 });
    g.up({ id: 1, x: 102, y: 101, t: 120 });
    g.down({ id: 2, x: 104, y: 100, t: 300 });
    g.up({ id: 2, x: 104, y: 100, t: 380 });
    expect(calls).toEqual(['tap 102,101', 'tap 104,100 double']);
  });

  it('toque lento demais não é tap (evita comando acidental)', () => {
    const { g, calls } = setup();
    g.down({ id: 1, x: 0, y: 0, t: 0 });
    g.up({ id: 1, x: 0, y: 0, t: 500 });
    expect(calls).toEqual([]);
  });

  it('movimento pequeno não arrasta; acima do limiar vira arrasto de câmera sem tap', () => {
    const { g, calls } = setup();
    g.down({ id: 1, x: 0, y: 0, t: 0 });
    g.move({ id: 1, x: TAP_SLOP - 2, y: 0, t: 10 });
    expect(calls).toEqual([]);
    g.move({ id: 1, x: 30, y: 0, t: 20 });
    g.move({ id: 1, x: 40, y: 5, t: 30 });
    g.up({ id: 1, x: 40, y: 5, t: 90 });
    // o mapa parte da borda do limiar (10 px), sem saltar
    expect(calls).toEqual(['pan 20,0', 'pan 10,5']);
  });

  it('toque longo parado dispara ordem contextual uma vez e não gera tap', () => {
    const { g, calls, fireTimer } = setup();
    g.down({ id: 1, x: 50, y: 60, t: 0 });
    fireTimer();
    g.up({ id: 1, x: 50, y: 60, t: LONG_PRESS_MS + 10 });
    expect(calls).toEqual(['long 50,60']);
  });

  it('arrastar cancela o toque longo', () => {
    const { g, calls, hasTimer } = setup();
    g.down({ id: 1, x: 0, y: 0, t: 0 });
    g.move({ id: 1, x: 40, y: 0, t: 50 });
    expect(hasTimer()).toBe(false);
    expect(calls).toEqual(['pan 30,0']);
  });

  it('dois dedos: pinça vira zoom e giro, sem tap ao soltar', () => {
    const { g, calls } = setup();
    g.down({ id: 1, x: 100, y: 100, t: 0 });
    g.down({ id: 2, x: 200, y: 100, t: 10 });
    g.move({ id: 2, x: 300, y: 100, t: 20 }); // distância dobra
    g.up({ id: 2, x: 300, y: 100, t: 30 });
    g.up({ id: 1, x: 100, y: 100, t: 40 });
    // a partir da borda da zona morta (3%), sem salto
    expect(calls).toEqual(['pinch 1.94 0.00 50,0']);
  });

  it('variações mínimas dentro da zona morta não aplicam zoom', () => {
    const { g, calls } = setup();
    g.down({ id: 1, x: 100, y: 100, t: 0 });
    g.down({ id: 2, x: 200, y: 100, t: 0 });
    g.move({ id: 2, x: 201, y: 100, t: 10 });
    expect(calls[0]?.startsWith('pinch 1.00 0.00')).toBe(true);
  });

  it('soltar o mapa em movimento o deixa deslizar; parar o dedo antes de soltar, não', () => {
    const { g, calls } = setup();
    g.down({ id: 1, x: 0, y: 0, t: 0 });
    for (let i = 1; i <= 6; i++) g.move({ id: 1, x: i * 16, y: 0, t: i * 16 });
    g.up({ id: 1, x: 96, y: 0, t: 104 });
    expect(calls.at(-1)).toBe('fling 1000,0');
    calls.length = 0;
    g.down({ id: 1, x: 0, y: 0, t: 1000 });
    for (let i = 1; i <= 6; i++) g.move({ id: 1, x: i * 16, y: 0, t: 1000 + i * 16 });
    g.up({ id: 1, x: 96, y: 0, t: 1300 });
    expect(calls.some((c) => c.startsWith('fling'))).toBe(false);
  });

  it('tirar um dedo da pinça deixa o outro arrastando, sem virar toque nem deslize', () => {
    const { g, calls } = setup();
    g.down({ id: 1, x: 100, y: 100, t: 0 });
    g.down({ id: 2, x: 200, y: 100, t: 10 });
    g.up({ id: 2, x: 200, y: 100, t: 30 });
    g.move({ id: 1, x: 104, y: 100, t: 40 });
    g.up({ id: 1, x: 104, y: 100, t: 45 });
    expect(calls).toEqual(['pan 4,0']);
  });

  it('no meio de um zoom, um giro pequeno dos dedos não vira a câmera', () => {
    const { g, calls } = setup();
    g.down({ id: 1, x: 100, y: 100, t: 0 });
    g.down({ id: 2, x: 200, y: 100, t: 0 });
    g.move({ id: 2, x: 260, y: 116, t: 20 }); // ~0,1 rad
    expect(calls[0]).toMatch(/^pinch 1\.\d+ 0\.00/);
  });

  it('entre o toque e o toque longo não há tempo morto', () => {
    expect(TAP_MAX_MS).toBe(LONG_PRESS_MS);
  });

  it('ferramenta Área: arrastar desenha retângulo e conclui ao soltar', () => {
    const { g, calls } = setup(true);
    g.down({ id: 1, x: 10, y: 10, t: 0 });
    g.move({ id: 1, x: 60, y: 40, t: 50 });
    g.up({ id: 1, x: 80, y: 50, t: 400 });
    expect(calls).toEqual(['box 10,10-60,40', 'box 10,10-80,50 done']);
  });

  it('segundo dedo durante o retângulo cancela a seleção por área', () => {
    const { g, calls } = setup(true);
    g.down({ id: 1, x: 10, y: 10, t: 0 });
    g.move({ id: 1, x: 60, y: 40, t: 50 });
    g.down({ id: 2, x: 200, y: 200, t: 60 });
    expect(calls.at(-1)).toBe('cancel');
  });

  it('pointercancel do navegador descarta o gesto sem comandos', () => {
    const { g, calls } = setup();
    g.down({ id: 1, x: 10, y: 10, t: 0 });
    g.cancelPointer(1);
    g.up({ id: 1, x: 10, y: 10, t: 50 });
    expect(calls).toEqual([]);
    expect(g.active).toBe(false);
  });

  it('usa o temporizador do navegador por padrão', () => {
    vi.stubGlobal('window', { setTimeout: vi.fn(() => 7), clearTimeout: vi.fn() });
    const g = new TouchGestures({ tap() {}, longPress() {}, pan() {}, pinch() {}, box() {}, cancel() {} }, () => false);
    g.down({ id: 1, x: 0, y: 0, t: 0 });
    expect((window as unknown as { setTimeout: ReturnType<typeof vi.fn> }).setTimeout).toHaveBeenCalledWith(expect.any(Function), LONG_PRESS_MS);
    vi.unstubAllGlobals();
  });
});

describe('robustez', () => {
  it('um novo dedo primário descarta pontos órfãos de um gesto anterior', () => {
    const calls: string[] = [];
    const g = new TouchGestures(
      { tap: () => calls.push('tap'), longPress() {}, pan: (dx) => calls.push(`pan ${dx}`), pinch: () => calls.push('pinch'), box() {}, cancel() {} },
      () => false,
      { set: () => 1, clear: () => {} },
    );
    g.down({ id: 1, x: 0, y: 0, t: 0, primary: true });
    g.down({ id: 2, x: 50, y: 0, t: 0 });
    // o navegador perdeu os pointerup; o próximo toque deve funcionar como um dedo só
    g.down({ id: 3, x: 100, y: 100, t: 500, primary: true });
    g.move({ id: 3, x: 140, y: 100, t: 520 });
    expect(calls).toEqual(['pan 30']);
  });
});

describe('gestos novos do celular (Mobile Update)', () => {
  const p = (id: number, x: number, y: number, t: number) => ({ id, x, y, t });
  function rig(over: Partial<GestureHandlers> = {}) {
    const calls: string[] = [];
    const h: GestureHandlers = {
      tap: () => calls.push('tap'),
      longPress: () => void calls.push('long'),
      pan: () => calls.push('pan'),
      pinch: () => calls.push('pinch'),
      box: (x0, y0, x1, y1, done) => calls.push(`box ${x0},${y0}-${x1},${y1}${done ? ' done' : ''}`),
      cancel: () => calls.push('cancel'),
      press: (on) => calls.push(on ? 'anel' : 'sem anel'),
      ...over,
    };
    let fn: (() => void) | null = null;
    const g = new TouchGestures(h, () => false, { set: (f) => ((fn = f), 1), clear: () => (fn = null) });
    return { g, calls, hold: () => fn?.() };
  }

  it('segurar sem ordem a dar e arrastar marca uma área; com ordem dada, o arrasto não faz nada', () => {
    const a = rig({ longPress: () => true });
    a.g.down(p(1, 50, 50, 0));
    a.hold();
    a.g.move(p(1, 90, 80, 500));
    a.g.up(p(1, 120, 90, 600));
    expect(a.calls).toEqual(['anel', 'sem anel', 'box 50,50-90,80', 'box 50,50-120,90 done']);
    const b = rig({ longPress: () => false });
    b.g.down(p(1, 50, 50, 0));
    b.hold();
    b.g.move(p(1, 90, 80, 500));
    b.g.up(p(1, 120, 90, 600));
    expect(b.calls).toEqual(['anel', 'sem anel']);
  });

  it('segurar e soltar sem arrastar não marca área', () => {
    const { g, calls, hold } = rig({ longPress: () => true });
    g.down(p(1, 50, 50, 0));
    hold();
    g.up(p(1, 52, 50, 600));
    expect(calls).toEqual(['anel', 'sem anel']);
  });

  it('tocar e arrastar no toque seguinte marca uma área, se o jogo deixar; senão, move o mapa', () => {
    for (const ok of [true, false]) {
      const { g, calls } = rig({ tapBox: () => ok, press: undefined });
      g.down(p(1, 50, 50, 0));
      g.up(p(1, 50, 50, 60));
      g.down(p(2, 52, 50, 200));
      g.move(p(2, 100, 90, 240));
      expect(calls).toEqual(['tap', ok ? 'box 52,50-100,90' : 'pan']);
    }
  });

  it('a planta pega pelo dedo vai com ele até soltar; um segundo dedo a deixa onde está', () => {
    const got: string[] = [];
    const over = { press: undefined, grab: (x: number) => x < 100, carry: (x: number, y: number, done: boolean) => void got.push(`${x},${y}${done ? ' fim' : ''}`) };
    const a = rig(over);
    a.g.down(p(1, 50, 50, 0));
    a.g.move(p(1, 80, 50, 20));
    a.g.move(p(1, 90, 60, 40));
    a.g.up(p(1, 90, 60, 60));
    expect(got).toEqual(['80,50', '90,60', '90,60 fim']);
    expect(a.calls).toEqual([]);
    const b = rig(over);
    b.g.down(p(1, 50, 50, 0));
    b.g.move(p(1, 80, 50, 20));
    b.g.down(p(2, 200, 50, 40));
    expect(b.calls).toEqual(['cancel']);
    const c = rig(over);
    c.g.down(p(1, 150, 50, 0));
    c.g.move(p(1, 180, 50, 20));
    expect(c.calls).toEqual(['pan']);
  });

  it('o anel some quando o dedo arrasta, solta ou ganha companhia', () => {
    for (const end of ['move', 'up', 'down'] as const) {
      const { g, calls } = rig();
      g.down(p(1, 50, 50, 0));
      g[end](p(end === 'down' ? 2 : 1, end === 'move' ? 90 : 50, 50, 50));
      expect(calls.filter((c) => c.includes('anel'))).toEqual(['anel', 'sem anel']);
    }
  });
});
