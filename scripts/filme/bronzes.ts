// As três estátuas dos fundadores do jogo (docs/ESTATUAS_DOS_FUNDADORES.md) viram bronzes de mesa no filme. Uso: npx tsx scripts/filme/bronzes.ts pasta
import { writeFileSync } from 'node:fs';
import type { BufferGeometry } from 'three';
import { setModelDetail } from '../../src/game/render/models/kit.ts';
import { buildHonorCommander, buildHonorKnight, buildHonorSeaman } from '../../src/game/render/models/statues.ts';
setModelDetail('cinematic');
for (const [nome, f] of [['chad', buildHonorCommander], ['knight', buildHonorKnight], ['seaman', buildHonorSeaman]] as const) {
  type Peca = BufferGeometry & { build?: () => BufferGeometry }; const base = f().base as unknown as Record<string, Peca | undefined>; const tudo: number[] = [];
  for (const c of ['body', 'accent']) {
    const p = base[c]; if (!p) continue; let g: BufferGeometry = p.build ? p.build() : p; if (g.index) g = g.toNonIndexed();
    for (const v of g.getAttribute('position').array as Float32Array) tudo.push(Math.round(v * 1e4) / 1e4);
  }
  writeFileSync(`${process.argv[2]}/est-${nome}.json`, JSON.stringify(tudo));
}
