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

/** Quanto o cenário de fora do mapa Europa se estende além da borda. */
export const OUTER_EXT = 260;

/**
 * Além da borda do mapa Europa (26/12, `docs/MAPA_EUROPA.md`): o que há na beira continua para fora. Cada ponto de fora
 * lê a borda mais próxima, com um desvio que cresce com a distância (a costa segue em curvas, nunca em listras retas).
 * A mesma conta no processador (altura da malha) e nos shaders do chão e da água (tipo de solo, névoa, cor do mar).
 */
export function outerPoint(x: number, z: number, W: number, H: number, out: { x: number; z: number; d: number }): { x: number; z: number; d: number } {
  const cx = Math.max(0, Math.min(W, x));
  const cz = Math.max(0, Math.min(H, z));
  const d = Math.hypot(x - cx, z - cz);
  const k = Math.min(d * 0.45, 34);
  out.x = Math.max(0, Math.min(W, cx + (Math.sin(z * 0.031 + x * 0.017 + 1.3) + 0.5 * Math.sin(z * 0.083 - x * 0.041)) * k));
  out.z = Math.max(0, Math.min(H, cz + (Math.sin(x * 0.029 - z * 0.019 + 2.1) + 0.5 * Math.sin(x * 0.077 + z * 0.037)) * k));
  out.d = d;
  return out;
}

/** `outerPoint` no shader (xy = ponto da borda, z = distância) e a névoa de guerra, que além da borda vai para perto de "já visto". */
export const OUTER_GLSL = /* glsl */ `
  vec3 outerPoint(vec2 p, vec2 size) {
    vec2 c = clamp(p, vec2(0.0), size);
    float d = length(p - c);
    float k = min(d * 0.45, 34.0);
    c += vec2(sin(p.y * 0.031 + p.x * 0.017 + 1.3) + 0.5 * sin(p.y * 0.083 - p.x * 0.041), sin(p.x * 0.029 - p.y * 0.019 + 2.1) + 0.5 * sin(p.x * 0.077 + p.y * 0.037)) * k;
    return vec3(clamp(c, vec2(0.0), size), d);
  }
  float outerFog(sampler2D fogMap, vec2 p, vec2 size) {
    vec3 o = outerPoint(p, size);
    return mix(texture2D(fogMap, o.xy / size).r, 0.3, smoothstep(0.0, 45.0, o.z));
  }`;

/** Troca, no shader pronto, a leitura da névoa de guerra pela que vale também fora do mapa. */
export const outerFogRead = (fragment: string): string => fragment.replaceAll('texture2D(uFogMap, vFogXZ / uFogSize).r', 'outerFog(uFogMap, vFogXZ, uFogSize)');

/** Vértices do chão do mapa, de onde o relevo de fora tira altura, cor e areia. */
export interface GroundEdge {
  nx: number;
  nz: number;
  step: number;
  heights: ArrayLike<number>;
  colors: Float32Array;
  sand: Float32Array;
}

/**
 * Chão além do mapa Europa: um anel em volta (nada embaixo do mapa), fino junto da borda e largo no horizonte, que começa
 * na altura exata da beira e segue em campo, em morros baixos ou no fundo do mar. Usa o material do próprio chão.
 */
export function outerGround(map: MapData, edge: GroundEdge, high: boolean): THREE.BufferGeometry {
  const W = map.width * map.cellSize;
  const H = map.height * map.cellSize;
  const rows = high ? 40 : 22;
  const cells = high ? 2 : 4;
  const inner = map.cellSize * 0.5;
  const lines = (size: number, n: number): number[] => {
    const out: number[] = [];
    const at = (k: number) => OUTER_EXT * (0.12 * k + 0.88 * k ** 2.6);
    for (let i = rows; i >= 1; i--) out.push(-at(i / rows));
    out.push(0, inner);
    for (let c = cells; c < n - 1; c += cells) out.push(c * map.cellSize);
    out.push(size - inner, size);
    for (let i = 1; i <= rows; i++) out.push(size + at(i / rows));
    return out;
  };
  const xs = lines(W, map.width);
  const zs = lines(H, map.height);
  const under = (v: number, size: number) => v > 0 && v < size;
  const ids = new Map<number, number>();
  const pos: number[] = [];
  const color: number[] = [];
  const sand: number[] = [];
  const index: number[] = [];
  const o = { x: 0, z: 0, d: 0 };
  const smooth = THREE.MathUtils.smoothstep;
  const vertex = (i: number, j: number): number => {
    const key = j * xs.length + i;
    const had = ids.get(key);
    if (had !== undefined) return had;
    const x = xs[i]!;
    const z = zs[j]!;
    outerPoint(x, z, W, H, o);
    const g = Math.round(o.z / edge.step) * edge.nx + Math.round(o.x / edge.step);
    const y0 = edge.heights[g]!;
    let y = y0;
    // quanto da beira é mar, sem os recortes: lagoa e riacho da borda fecham logo, a costa grande segue
    const s = o.d > 0 ? [0, -5, 5].reduce((a, k) => a + edgeSea(map, o.x + k, o.z) + edgeSea(map, o.x, o.z + k), 0) / 6 : 0;
    const sea = smooth(s, 0.3, 0.62);
    if (under(x, W) && under(z, H)) y -= 0.5;
    else if (o.d > 0) {
      const open = (1 - s) ** 2;
      const hills = smooth(o.d, 8, 130) * (3 + 13 * (0.5 + 0.5 * Math.sin(x * 0.043 + Math.sin(z * 0.031) * 2)) * (0.5 + 0.5 * Math.sin(z * 0.051 - Math.sin(x * 0.027) * 2))) * open;
      y = THREE.MathUtils.lerp(y0, THREE.MathUtils.lerp(0.02 + hills, -3, sea), smooth(o.d, 0, 11));
    }
    const id = pos.length / 3;
    ids.set(key, id);
    pos.push(x, y, z);
    color.push(edge.colors[g * 3]!, edge.colors[g * 3 + 1]!, edge.colors[g * 3 + 2]!);
    // praia: a da borda some em poucos passos e dá lugar à da costa de fora
    sand.push(THREE.MathUtils.lerp(edge.sand[g]!, 0.7 * smooth(sea, 0.02, 0.2) * smooth(o.d, 4, 12), smooth(o.d, 1, 9)));
    return id;
  };
  for (let j = 0; j < zs.length - 1; j++)
    for (let i = 0; i < xs.length - 1; i++) {
      if (xs[i]! >= inner && xs[i + 1]! <= W - inner && zs[j]! >= inner && zs[j + 1]! <= H - inner) continue;
      const [a, b, c, d] = [vertex(i, j), vertex(i, j + 1), vertex(i + 1, j), vertex(i + 1, j + 1)];
      index.push(a, b, c, b, d, c);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setAttribute('aSand', new THREE.Float32BufferAttribute(sand, 1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
