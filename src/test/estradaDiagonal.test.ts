import { describe, expect, it, vi } from 'vitest';

// a luz das luminárias pinta uma textura num canvas: no Node, um canvas de mentira que aceita tudo
vi.hoisted(() => {
  const ctx: unknown = new Proxy({}, { get: (_t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
});

const { RoadLayer } = await import('../game/render/RoadLayer.ts');

/** Vértices da malha de estradas (x, y, z). */
function verts(l: InstanceType<typeof RoadLayer>): number[][] {
  const p = l.mesh.geometry.getAttribute('position');
  const out: number[][] = [];
  for (let i = 0; i < p.count; i++) out.push([p.getX(i), p.getY(i), p.getZ(i)]);
  return out;
}

describe('estrada na diagonal (16/12): faixa contínua, sem placa por cima da peça reta', () => {
  const W = 10;
  const cs = 2;
  // reta para leste, desce em diagonal duas células e segue reta
  const cells = [
    [1, 1],
    [2, 1],
    [3, 2],
    [4, 3],
    [5, 3],
  ];
  const set = new Set(cells.map(([x, y]) => y! * W + x!));
  const layer = new RoadLayer(cs, W, 8, () => 0, 1);
  layer.set(set, (i) => set.has(i));
  const v = verts(layer);

  it('monta sem pontos inválidos', () => {
    expect(v.length).toBeGreaterThan(100);
    for (const p of v) for (const c of p) expect(Number.isFinite(c)).toBe(true);
  });

  it('nada fica alto acima da calçada (a pista não é mais uma placa sobre a peça reta)', () => {
    // só postes e luminárias passam da altura do meio-fio; perto do eixo da pista não há nada alto
    const low = v.filter(([, y]) => y! > 0.13);
    for (const [x, , z] of low) {
      // longe do centro de qualquer célula de estrada diagonal (a pista fica livre)
      for (const [cx, cy] of [
        [3, 2],
        [4, 3],
      ])
        expect(Math.hypot(x! - (cx! + 0.5) * cs, z! - (cy! + 0.5) * cs)).toBeGreaterThan(cs * 0.3);
    }
  });

  it('a calçada da diagonal não invade as células de terra além da largura da faixa', () => {
    // a faixa (pista + calçadas) tem meia-largura de meia célula: nenhum vértice baixo passa disso da linha central
    const line = (x: number, z: number) => {
      // distância à polilinha do eixo: centros das células na ordem
      const pts = cells.map(([cx, cy]) => [(cx! + 0.5) * cs, (cy! + 0.5) * cs]);
      let best = Infinity;
      for (let k = 0; k + 1 < pts.length; k++) {
        const [ax, az] = pts[k]!;
        const [bx, bz] = pts[k + 1]!;
        const dx = bx! - ax!;
        const dz = bz! - az!;
        const t = Math.max(0, Math.min(1, ((x - ax!) * dx + (z - az!) * dz) / (dx * dx + dz * dz)));
        best = Math.min(best, Math.hypot(x - ax! - dx * t, z - az! - dz * t));
      }
      return best;
    };
    for (const [x, y, z] of v) if (y! < 0.13) expect(line(x!, z!)).toBeLessThan(cs * 0.5 * Math.SQRT2 + 1e-3);
  });

  it('a dobra de 45° é uma curva: o lado de fora não forma bico no centro da célula (2.0.9)', () => {
    // célula (2, 1): saídas O e SE; o lado de fora da dobra aponta para o bissetor do ângulo de 225° (para o norte)
    const cx = 2.5 * cs;
    const cz = 1.5 * cs;
    const bis = -67.5 * (Math.PI / 180);
    let far = 0;
    for (const [x, y, z] of v) {
      if (y! > 0.13) continue;
      const dx = x! - cx;
      const dz = z! - cz;
      let da = Math.atan2(dz, dx) - bis;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) < (12 * Math.PI) / 180 && Math.hypot(dx, dz) < cs) far = Math.max(far, Math.hypot(dx, dz));
    }
    // em esquadro (até 16/12) a borda ia a ~1,08 × meia célula; na curva fica dentro da meia célula
    expect(far).toBeGreaterThan(cs * 0.3);
    expect(far).toBeLessThan(cs * 0.5 + 1e-3);
  });
});
