/** Exporta para o filme o caminhão de 1939 do jogo (`fieldTruck`), face por face e com as mesmas cores: `npx tsx scripts/filme/caminhao_jogo.ts`. */
import * as THREE from 'three';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fieldTruck } from '../../src/game/render/models/epochFieldHowitzer.ts';

type Tri = { p: number[]; c: number[] };
const out: Record<string, Tri> = {};
const put = (name: string, geo: THREE.BufferGeometry | null | undefined, at: [number, number, number] = [0, 0, 0]): void => {
  if (!geo) return;
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute('position');
  const col = g.getAttribute('color');
  const t = (out[name] ??= { p: [], c: [] });
  for (let i = 0; i < pos.count; i++) {
    t.p.push(...[pos.getX(i) + at[0], pos.getY(i) + at[1], pos.getZ(i) + at[2]].map((v) => Math.round(v * 1e5) / 1e5));
    if (i % 3 === 0) t.c.push(...(col ? [col.getX(i), col.getY(i), col.getZ(i)] : [1, 1, 1]).map((v) => Math.round(v * 1e4) / 1e4));
  }
};
const t = fieldTruck();
put('corpo', t.hull.body);
put('nacao', t.hull.accent);
put('vidro', t.hull.glass);
for (const w of t.gear.motion!.wheels) for (const at of w.at) put('roda', w.geo, at as [number, number, number]);
for (const [k, v] of Object.entries(out)) console.log(k, v.p.length / 9, 'faces');
writeFileSync(new URL('../../assets/filme/caminhao-jogo.json.gz', import.meta.url), gzipSync(JSON.stringify(out), { level: 9 }));
