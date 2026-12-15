/**
 * Fonte Central (2.1.0): mede, no mapa Deserto, a distância de cada nação até o bloco central, em linha reta e pelo
 * caminho mais barato no terreno (o custo do A*, 16 direções sem cortar quina; `springPathCosts`). Uso:
 *   npx tsx scripts/fonte-justica.ts [sementes=20]
 */
import { TERRAIN } from '../shared/sim/config.ts';
import { generateMatchMap } from '../shared/sim/matchMap.ts';
import { springPathCosts } from '../shared/sim/springFairness.ts';

const seeds = Number(process.argv[2] ?? 20);
for (let n = 2; n <= 6; n++) {
  let worstLine = 0;
  let worstPath = 0;
  for (let s = 1; s <= seeds; s++) {
    const map = generateMatchMap(s * 7919, { nations: n, type: 'desert' });
    const site = map.spring!;
    const ctr = { x: site.cx + site.size / 2, y: site.cy + site.size / 2 };
    const line = map.spawns.map((p) => Math.hypot(p.cx + 0.5 - ctr.x, p.cy + 0.5 - ctr.y));
    const path = springPathCosts(map, (t) => TERRAIN[t]);
    worstLine = Math.max(worstLine, Math.max(...line) - Math.min(...line));
    const rel = (Math.max(...path) - Math.min(...path)) / Math.min(...path);
    worstPath = Math.max(worstPath, rel);
  }
  console.log(`${n} nações: diferença em linha reta até ${worstLine.toFixed(2)} células; pelo caminho até ${(worstPath * 100).toFixed(1)}%`);
}
