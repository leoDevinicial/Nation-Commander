import { describe, expect, it } from "vitest";
import {
  BED,
  bedTargets,
  DROP,
  surfaceAt,
  type GroundGrid,
} from "../game/render/roadBed.ts";

/** Leito das estradas na costa e na ilhota (1.8.38, `render/roadBed.ts`). */
describe("leito das estradas", () => {
  const cs = 2;
  const sub = 2;
  const w = 6;
  const grid = { nx: w * sub + 1, nz: w * sub + 1, step: cs / sub };

  it("a superfície é a dos triângulos desenhados", () => {
    // quadrado único: a=0 (0,0), d=1 (1,0), b=2 (0,1), c=4 (1,1); diagonal de b a d
    const g: GroundGrid = { nx: 2, nz: 2, step: 1, y: [0, 1, 2, 4] };
    expect(surfaceAt(g, 0, 0)).toBeCloseTo(0);
    expect(surfaceAt(g, 1, 1)).toBeCloseTo(4);
    expect(surfaceAt(g, 0.5, 0.5)).toBeCloseTo(1.5); // na diagonal: média de b e d
    expect(surfaceAt(g, 0.25, 0.25)).toBeCloseTo(0.75);
    expect(surfaceAt(g, 0.75, 0.75)).toBeCloseTo(0.25 * 2 + 0.25 * 1 + 0.5 * 4);
  });

  it("a célula da estrada fica no leito e o talude desce até o fim do alcance", () => {
    const cell = 2 * w + 2; // célula (2, 2): x e z de 4 a 6
    const t = bedTargets([cell], w, cs, grid);
    // vértices dentro da célula (bordas incluídas): no leito
    for (const [ix, iz] of [
      [4, 4],
      [5, 5],
      [6, 6],
      [4, 6],
    ] as const)
      expect(t.get(iz * grid.nx + ix)).toBe(BED);
    // um passo (1 unidade = 0,5 célula) para fora: no talude, abaixo do leito e acima do fundo
    const side = t.get(5 * grid.nx + 3)!;
    expect(side).toBeLessThan(BED);
    expect(side).toBeGreaterThan(BED - DROP);
    // dois passos para fora (1 célula): fora do alcance
    expect(t.has(5 * grid.nx + 2)).toBe(false);
  });

  it("células vizinhas ficam com o maior alvo (sem degrau entre elas)", () => {
    const t = bedTargets([2 * w + 2, 2 * w + 3], w, cs, grid);
    for (let ix = 4; ix <= 8; ix++) expect(t.get(5 * grid.nx + ix)).toBe(BED);
  });
});
