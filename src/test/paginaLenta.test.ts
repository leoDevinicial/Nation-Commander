import { describe, expect, it } from 'vitest';
import { installDomGuard } from '../lib/domGuard.ts';
import { VerySlowWatch } from '../lib/slowGpu.ts';
import { MOBILE_TARGET, PC, knob, runner, setup } from './perfHarness.ts';

/** Página lenta ou alterada por fora (22/12): modo leve automático, níveis de colapso do KGPS e proteção do DOM. */
describe('partida a poucos quadros por segundo', () => {
  const run = (w: VerySlowWatch, fps: number, secs: number) => {
    let hit = 0;
    for (let i = 0; i < fps * secs; i++) if (w.add(1000 / fps)) hit++;
    return hit;
  };
  it('só age com 2 blocos seguidos abaixo de 12 FPS, e uma vez só', () => {
    const w = new VerySlowWatch();
    expect(run(w, 5, 45)).toBe(0); // aquecimento + 1 bloco
    expect(run(w, 5, 60)).toBe(1);
    expect(run(w, 5, 120)).toBe(0);
    const ok = new VerySlowWatch();
    expect(run(ok, 20, 300)).toBe(0);
    // um bloco ruim entre bons (combate pesado) não troca nada
    const mix = new VerySlowWatch();
    expect(run(mix, 60, 20) + run(mix, 5, 22) + run(mix, 60, 45) + run(mix, 5, 18)).toBe(0);
  });

  it('os níveis de colapso só entram abaixo de ~15 FPS, também no PC', () => {
    const at = (gpuFull: number) => {
      const k = knob('k', { levels: 4, floor: 2, helps: ['gpu'] });
      k.spec.collapseFloor = 0;
      const { kgps } = setup([k], { caps: PC, target: MOBILE_TARGET });
      runner(kgps, () => ({ cpu: 5, gpu: gpuFull * [0.4, 0.55, 0.75, 1][k.state.level]! }), { vsync: 0.01 }).run(40_000);
      return k.state.level;
    };
    expect(at(240)).toBe(0); // ~4 FPS
    expect(at(62)).toBe(2); // ~16 FPS: para no piso normal
  });
});

/** Árvore mínima com as mesmas recusas do navegador. */
class N {
  parentNode: N | null = null;
  kids: N[] = [];
  constructor(readonly name: string) {}
  insertBefore(node: N, ref: N | null): N {
    if (ref && ref.parentNode !== this) throw new Error('NotFoundError');
    if (node.parentNode) node.parentNode.kids = node.parentNode.kids.filter((x) => x !== node);
    this.kids.splice(ref ? this.kids.indexOf(ref) : this.kids.length, 0, node);
    node.parentNode = this;
    return node;
  }
  removeChild(node: N): N {
    if (node.parentNode !== this) throw new Error('NotFoundError');
    this.kids = this.kids.filter((x) => x !== node);
    node.parentNode = null;
    return node;
  }
}

describe('proteção do DOM contra o tradutor do navegador', () => {
  class G extends N {}
  G.prototype.insertBefore = N.prototype.insertBefore;
  G.prototype.removeChild = N.prototype.removeChild;
  const repaired: string[] = [];
  installDomGuard(G.prototype as never, (w) => repaired.push(w));
  const names = (n: N) => n.kids.map((k) => k.name);

  it('operação normal passa igual; a que ia falhar é reparada', () => {
    const root = new G('root');
    const [text, b, c] = [new G('texto'), new G('b'), new G('c')];
    root.insertBefore(text, null);
    root.insertBefore(b, text);
    expect(names(root)).toEqual(['b', 'texto']);
    expect(repaired).toEqual([]);
    // o tradutor troca o texto por <font> (o original sai da página)
    const font = new G('font');
    root.insertBefore(font, text);
    root.removeChild(text);
    expect(() => root.insertBefore(c, text)).not.toThrow();
    expect(names(root)).toEqual(['b', 'font', 'c']);
    expect(() => root.removeChild(text)).not.toThrow();
    // ou embrulha o elemento: o novo entra antes de quem o contém, e tirar o elemento tira o embrulho
    const wrap = new G('wrap');
    root.insertBefore(wrap, b);
    wrap.insertBefore(b, null);
    root.insertBefore(new G('d'), b);
    expect(names(root)).toEqual(['d', 'wrap', 'font', 'c']);
    root.removeChild(b);
    expect(names(root)).toEqual(['d', 'font', 'c']);
    expect(repaired).toEqual(['insertBefore', 'removeChild', 'insertBefore', 'removeChild']);
  });
});
