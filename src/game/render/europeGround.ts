import * as THREE from 'three';
import { Terrain } from '../../../shared/sim/config.ts';
import { europeClimate } from '../../../shared/sim/europeMap.ts';
import type { MapData } from '../../../shared/sim/types.ts';

/**
 * Cores do chão no mapa Europa (`docs/MAPA_EUROPA.md`): neve em manchas no norte, campo verde no meio e terra clara e
 * seca no sul. Só visual: usa o mesmo clima do gerador (`europeClimate`), sem nada novo na simulação.
 */
const DRY: [number, number, number] = [1.34, 1.12, 0.78];
const SNOW: [number, number, number] = [1.5, 1.52, 1.6];

export interface GroundClimate {
  /** Quanto de terra seca e de neve há no ponto do mundo (0..1). */
  at(x: number, z: number): { dry: number; snow: number };
  /** Multiplica a cor do vértice. */
  tint(c: THREE.Color, x: number, z: number, snowy: boolean): void;
}

export function groundClimate(map: MapData): GroundClimate {
  const W = map.width * map.cellSize;
  const H = map.height * map.cellSize;
  // manchas grandes e irregulares: a faixa de clima não pode sair reta
  const s = map.seed % 97;
  const wave = (x: number, z: number) => Math.sin(x * 0.071 + s) * Math.sin(z * 0.083 + s * 1.7) * 0.5 + Math.sin(x * 0.19 + z * 0.13 + s) * 0.3 + Math.sin(x * 0.41 - z * 0.37) * 0.2;
  const at = (x: number, z: number) => {
    const { cold, dry } = europeClimate(x / W, z / H + wave(x, z) * 0.035);
    return { dry, snow: THREE.MathUtils.smoothstep(cold + wave(x * 1.6 + 40, z * 1.6) * 0.42, 0.55, 0.95) };
  };
  return {
    at,
    tint(c, x, z, snowy) {
      const k = at(x, z);
      c.r *= 1 + (DRY[0] - 1) * k.dry;
      c.g *= 1 + (DRY[1] - 1) * k.dry;
      c.b *= 1 + (DRY[2] - 1) * k.dry;
      if (snowy) c.lerp(new THREE.Color(...SNOW), k.snow * 0.9);
    },
  };
}

/** Pesos do chão (grama, terra, asfalto, rocha) com o clima: seco troca grama por terra; neve, por rocha clareada. */
export function climateSplat(w: readonly [number, number, number, number], t: Terrain, k: { dry: number; snow: number }): [number, number, number, number] {
  if (t === Terrain.Road || t === Terrain.Water) return [...w];
  const dry = w[0] * k.dry * 0.78;
  const snow = (w[0] - dry) * k.snow * 0.85;
  return [Math.round(w[0] - dry - snow), Math.min(255, Math.round(w[1] + dry)), w[2], Math.min(255, Math.round(w[3] + snow))];
}

/** Quanto do entorno do ponto da borda é mar (0..1), para o cenário de fora do mapa continuar a água. */
export function edgeSea(map: MapData, x: number, z: number): number {
  const cx = Math.max(0, Math.min(map.width - 1, Math.floor(x / map.cellSize)));
  const cy = Math.max(0, Math.min(map.height - 1, Math.floor(z / map.cellSize)));
  let sea = 0;
  let n = 0;
  for (let d = -6; d <= 6; d += 2)
    for (const [ax, ay] of [[cx + d, cy], [cx, cy + d]] as const) {
      if (ax < 0 || ay < 0 || ax >= map.width || ay >= map.height) continue;
      n++;
      if (map.terrain[ay * map.width + ax] === Terrain.Water) sea++;
    }
  return sea / n;
}

/** Mar além do mapa: quatro faixas na linha d'água, na cor do fundo, que somem na neblina. */
export function outerSea(W: number, H: number, level: number, disposables: { dispose: () => void }[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'outer-sea';
  const ext = 260;
  const mat = new THREE.MeshStandardMaterial({ color: '#1d4f63', roughness: 0.42, metalness: 0, envMapIntensity: 0.55 });
  disposables.push(mat);
  for (const [x0, z0, x1, z1] of [[-ext, -ext, W + ext, 0], [-ext, H, W + ext, H + ext], [-ext, 0, 0, H], [W, 0, W + ext, H]] as const) {
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    geo.rotateX(-Math.PI / 2);
    geo.translate((x0 + x1) / 2, level, (z0 + z1) / 2);
    disposables.push(geo);
    g.add(new THREE.Mesh(geo, mat));
  }
  return g;
}
