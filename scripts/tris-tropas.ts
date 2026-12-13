/**
 * Triângulos por tropa de infantaria em cada detalhe (padrão, Ultra, Ultra+), somando as peças de cada soldado.
 * Uso: npx tsx scripts/tris-tropas.ts [tipo,tipo...]
 */
import type * as THREE from 'three';
import { setModelDetail, type ModelDetail } from '../src/game/render/models/kit.ts';
import { unitModel, disposeUnitModels } from '../src/game/render/models/unitModels.ts';
import type { UnitType } from '../shared/sim/config.ts';

const tris = (g: THREE.BufferGeometry | undefined) => (g ? (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3 : 0);
const types = (process.argv[2] ?? 'infantry,at_infantry,special_forces,engineer,spy').split(',') as UnitType[];
for (const d of ['standard', 'ultra', 'cinematic'] as ModelDetail[]) {
  setModelDetail(d);
  disposeUnitModels();
  const row: string[] = [];
  for (const t of types) {
    const m = unitModel(t, 3);
    let n = tris(m.hull.body) + tris(m.hull.accent) + tris(m.hull.glass);
    const s = m.motion.soldiers;
    if (s)
      for (const p of s.soldiers) {
        for (const i of [p.torso, p.head, p.arms, ...p.upper, ...p.fore]) for (const g of [s.parts[i]!.body, s.parts[i]!.accent, s.parts[i]!.glass]) n += tris(g);
        n += 2 * (tris(s.legs[p.legs]!.thigh) + tris(s.legs[p.legs]!.shin));
      }
    row.push(`${t} ${Math.round(n)}`);
  }
  console.log(d.padEnd(10), row.join(' | '));
}
