import { describe, expect, it } from 'vitest';
import { MAP_TYPES, generateMatchMap } from '../sim/matchMap.ts';
import { SPRING, springCenter, springGap } from '../sim/spring.ts';
import { springPathCosts } from '../sim/springFairness.ts';
import { TERRAIN, Terrain } from '../sim/config.ts';

/** Fonte Central (2.1.0, `docs/FONTE_CENTRAL.md`): o lugar no mapa. As regras estão em `springRules.test.ts`. */
describe('Fonte Central: o mapa', () => {
  it('só o Deserto tem a fonte, e ela fica no centro exato', () => {
    for (const type of MAP_TYPES)
      for (const n of [2, 3, 4, 5, 6]) {
        const map = generateMatchMap(11, { nations: n, type });
        if (type !== 'desert') {
          expect(map.spring, `${type} ${n}`).toBeUndefined();
          continue;
        }
        const s = map.spring!;
        expect(s.size).toBe(SPRING.size);
        const c = springCenter(s);
        expect(c.x).toBe(map.width / 2);
        expect(c.y).toBe(map.height / 2);
      }
  });

  it('todas as nações ficam à mesma distância, em linha reta e pelo caminho no terreno', () => {
    for (const n of [2, 3, 4, 5, 6])
      for (const seed of [1, 7, 23, 404]) {
        const map = generateMatchMap(seed, { nations: n, type: 'desert' });
        const c = springCenter(map.spring!);
        const line = map.spawns.map((p) => Math.hypot(p.cx + 0.5 - c.x, p.cy + 0.5 - c.y));
        // os pontos de partida são células inteiras giradas: arredondam até ~0,8 célula
        expect(Math.max(...line) - Math.min(...line), `${n} nações, semente ${seed}`).toBeLessThan(1);
        const path = springPathCosts(map, (t) => TERRAIN[t]);
        for (const p of path) expect(Number.isFinite(p), `${n} nações, semente ${seed}: alcança a fonte`).toBe(true);
        const rel = (Math.max(...path) - Math.min(...path)) / Math.min(...path);
        // 2 e 4 nações: simetria exata; 3, 5 e 6: o terreno polar arredonda um pouco (medido: até ~3%)
        expect(rel, `${n} nações, semente ${seed}: diferença pelo caminho`).toBeLessThan(n === 2 || n === 4 ? 0.005 : 0.04);
      }
  });

  it('em volta do bloco é planície livre: sem jazida, sem rocha, sem água', () => {
    for (const n of [2, 3, 6])
      for (const seed of [2, 9]) {
        const map = generateMatchMap(seed, { nations: n, type: 'desert' });
        const s = map.spring!;
        for (let y = 0; y < map.height; y++)
          for (let x = 0; x < map.width; x++) {
            if (springGap(s, x + 0.5, y + 0.5) > SPRING.captureCells + 2) continue;
            expect(map.terrain[y * map.width + x], `${n} nações (${x},${y})`).toBe(Terrain.Plains);
          }
        for (const nd of map.resourceNodes) expect(springGap(s, nd.cx + 1, nd.cy + 1)).toBeGreaterThan(SPRING.captureCells + 2);
      }
  });
});
