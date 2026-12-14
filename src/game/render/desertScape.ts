import * as THREE from 'three';
import { Terrain } from '../../../shared/sim/config.ts';
import { Random } from '../../../shared/sim/Random.ts';
import type { MapData } from '../../../shared/sim/types.ts';
import { withFog } from './materials.ts';
import { PartBuilder } from './models/kit.ts';
import { datePalm } from './models/desertStyle.ts';

/**
 * Paisagem do mapa Deserto (16/12, 1.8.41; só visual, nenhuma regra muda). Em vez de um chão todo de areia, o deserto
 * do Norte da África e da Arábia é um mosaico: o erg (mar de dunas, com cristas no vento e ondulações finas), o reg
 * (planície de cascalho escuro), a crosta clara de sal (sebkha), os oásis de tamareiras nas manchas de "floresta" e o
 * verde irrigado no solo fértil e na beira da água. A vegetação é a do deserto: acácias de copa chata, moitas secas,
 * tufos de capim (halfa) e pedregulhos. O céu é quente e empoeirado (`DESERT_SKY`).
 */

/** Peso de oásis por célula (verde irrigado): floresta, solo fértil, lama e a beira da água. */
export function oasisWeights(map: MapData): Uint8Array {
  const W = map.width;
  const H = map.height;
  const base = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const t = map.terrain[i];
    base[i] = t === Terrain.Forest ? 1 : t === Terrain.Fertile ? 0.75 : t === Terrain.Mud ? 0.55 : 0;
  }
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let w = base[i]!;
      if (map.terrain[i] !== Terrain.Water)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const j = ny * W + nx;
            // a margem da água e a orla do oásis também verdejam, mais fraco
            w = Math.max(w, map.terrain[j] === Terrain.Water ? 0.5 : base[j]! * 0.45);
          }
      out[i * 4] = Math.round(w * 255);
      out[i * 4 + 3] = 255;
    }
  return out;
}

/**
 * GLSL do chão do deserto (entra no `color_fragment` do chão, depois da mistura das texturas). Usa `sw`/`sum` (pesos
 * do terreno), `tuv`, `macro`, `vFogXZ` e as texturas do chão; `uOasis` é o mapa de `oasisWeights`.
 */
export const DESERT_NOISE_GLSL = /* glsl */ `
  float ncDH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float ncDN(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(ncDH(i), ncDH(i + vec2(1.0, 0.0)), f.x), mix(ncDH(i + vec2(0.0, 1.0)), ncDH(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float ncDF(vec2 p) { return ncDN(p) * 0.55 + ncDN(p * 2.03 + 7.1) * 0.3 + ncDN(p * 4.1 + 3.7) * 0.15; }
`;

export const DESERT_GROUND_GLSL = /* glsl */ `
  {
    vec2 p = vFogXZ;
    float soft = (sw.r + sw.g) / sum;
    float oasis = texture2D(uOasis, p / uMapSize).r;
    float nA = ncDF(p * 0.018);
    float nB = ncDF(p * 0.026 + 17.0);
    float nC = ncDF(p * 0.11 + 5.0);
    // erg (dunas) x reg (cascalho): manchas grandes e irregulares
    float erg = smoothstep(0.42, 0.52, nB);
    // dunas transversais ao vento: dente de serra (encosta longa ao vento, face de deslizamento curta na sombra)
    vec2 wd = vec2(0.86, 0.51);
    float along = dot(p, wd) + (nA - 0.5) * 30.0 + (nC - 0.5) * 3.0;
    float s = fract(along / 11.0);
    float lit = s < 0.8 ? s / 0.8 : 1.0 - (s - 0.8) / 0.2;
    lit = mix(0.55, lit, smoothstep(0.3, 0.7, nA) * 0.6 + 0.4);
    // ondulações finas de vento sobre a areia
    float rip = sin(dot(p, vec2(0.47, 0.88)) * 6.0 + nC * 10.0) * 0.5 + 0.5;
    float grain = texture2D(uDirt, tuv * 1.7).r;
    vec3 sandLight = vec3(0.98, 0.70, 0.38);
    vec3 sandDeep = vec3(0.72, 0.43, 0.23);
    vec3 sand = mix(sandDeep, sandLight, lit) * (0.95 + 0.07 * rip) * (0.93 + 0.1 * grain);
    // reg: cascalho escuro avermelhado com pintas
    float peb = step(0.78, ncDN(p * 9.0)) * 0.5 + step(0.82, ncDN(p * 15.0 + 2.0)) * 0.35;
    vec3 reg = mix(vec3(0.50, 0.36, 0.25), vec3(0.64, 0.47, 0.32), nC) * (1.0 - peb * 0.45) * (0.9 + 0.15 * grain);
    vec3 desert = mix(reg, sand, erg);
    // sebkha: crosta de sal clara, rara, nas baixadas do reg
    float salt = smoothstep(0.66, 0.72, nA) * (1.0 - erg);
    desert = mix(desert, vec3(0.9, 0.87, 0.8) * (0.9 + 0.12 * grain) * (0.92 + 0.08 * step(0.5, ncDN(p * 2.0))), salt * 0.85);
    // oásis: verde de palmeiral e roça irrigada, com terra úmida em volta
    vec3 green = texture2D(uGrass, tuv).rgb * vec3(0.72, 0.9, 0.5) * (0.85 + 0.25 * macro);
    vec3 wetSoil = vec3(0.45, 0.34, 0.23) * (0.85 + 0.3 * grain);
    desert = mix(desert, mix(wetSoil, green, smoothstep(0.35, 0.8, oasis)), smoothstep(0.08, 0.6, oasis));
    diffuseColor.rgb = mix(diffuseColor.rgb, desert * (0.94 + 0.06 * vColor.g), soft);
  }
`;

/** Céu e luz do deserto: azul lavado no alto, horizonte de poeira dourada, sol forte e chão que rebate luz quente. */
export const DESERT_SKY = {
  zenith: '#5d8fbf',
  horizon: '#e4cda4',
  haze: '#d9c09a',
  sunColor: '#ffe6bd',
  hemiSky: '#e3d6bf',
  hemiGround: '#a37a4c',
  fogNear: 125,
  fogFar: 440,
};

type Item = { x: number; z: number };
type Track = (mesh: THREE.InstancedMesh, items: readonly Item[]) => void;

/** Palmeira-tamareira em três tamanhos (tronco levemente curvo), de `desertStyle.datePalm`. */
function palmGeometry(h: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  datePalm(b, 0, 0, h);
  return b.build();
}

/** Acácia do deserto: tronco que se abre em dois e copa chata em guarda-chuva. */
function acaciaGeometry(): THREE.BufferGeometry {
  const b = new PartBuilder();
  b.cyl(0.035, 0.05, 0.42, '#6b5440', [0, 0.21, 0], undefined, 5);
  b.cyl(0.022, 0.03, 0.3, '#6b5440', [0.08, 0.5, 0], [0, 0, -0.5], 5);
  b.cyl(0.022, 0.03, 0.3, '#6b5440', [-0.07, 0.5, 0.02], [0, 0, 0.55], 5);
  b.sphere(0.42, '#6f7a3e', [0, 0.7, 0], [1, 0.2, 0.85], 7);
  b.sphere(0.3, '#7d8645', [0.12, 0.76, 0.05], [1, 0.18, 0.9], 6);
  return b.build();
}

/** Moita seca (cinza-oliva e palha). */
function shrubGeometry(): THREE.BufferGeometry {
  const b = new PartBuilder();
  b.sphere(0.2, '#8a8659', [0, 0.09, 0], [1, 0.6, 1], 5);
  b.sphere(0.14, '#9c8c5c', [0.14, 0.07, 0.06], [1, 0.6, 1], 5);
  b.sphere(0.12, '#7c7a52', [-0.1, 0.06, -0.08], [1, 0.6, 1], 5);
  return b.build();
}

/** Tufo de capim halfa: folhas finas abertas em leque. */
function tuftGeometry(): THREE.BufferGeometry {
  const b = new PartBuilder();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    b.box(0.018, 0.26, 0.018, i % 2 ? '#b9a66a' : '#a39258', [Math.cos(a) * 0.03, 0.12, Math.sin(a) * 0.03], [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]);
  }
  return b.build();
}

/** Pedregulhos do reg. */
function pebblesGeometry(): THREE.BufferGeometry {
  const b = new PartBuilder();
  b.sphere(0.12, '#7a6250', [0, 0.04, 0], [1, 0.55, 0.8], 4);
  b.sphere(0.08, '#8d7560', [0.18, 0.03, 0.07], [1, 0.6, 1], 4);
  b.sphere(0.06, '#6a5444', [-0.12, 0.025, 0.12], [1, 0.6, 1], 4);
  return b.build();
}

interface Placed extends Item {
  s: number;
  r: number;
}

/** Vegetação e pedras do deserto, decoração que some sob construções e que o KGPS pode rarear (`track`). */
export function desertDecor(map: MapData, quality: 'low' | 'high', groundY: (x: number, z: number) => number, track: Track, disposables: { dispose: () => void }[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'desert-decor';
  const rng = new Random(map.seed ^ 0x5a4a2d);
  const cs = map.cellSize;
  const W = map.width;
  const palms: Placed[][] = [[], [], []];
  const acacias: Placed[] = [];
  const shrubs: Placed[] = [];
  const tufts: Placed[] = [];
  const pebbles: Placed[] = [];
  const lite = quality === 'low';
  const near = (cx: number, cy: number, t: Terrain): boolean => {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && y >= 0 && x < W && y < map.height && map.terrain[y * W + x] === t) return true;
      }
    return false;
  };
  for (let cy = 0; cy < map.height; cy++)
    for (let cx = 0; cx < W; cx++) {
      const t = map.terrain[cy * W + cx];
      const bx = cx * cs;
      const bz = cy * cs;
      const at = (): Placed => ({ x: bx + 0.2 + rng.next() * (cs - 0.4), z: bz + 0.2 + rng.next() * (cs - 0.4), s: 0.8 + rng.next() * 0.45, r: rng.next() * Math.PI * 2 });
      if (t === Terrain.Forest) {
        // palmeiral do oásis: tamareiras em touceira, capim por baixo
        const n = lite ? 2 : 3;
        for (let k = 0; k < n; k++) palms[Math.floor(rng.next() * 3)]!.push(at());
        if (!lite && rng.next() < 0.6) shrubs.push(at());
      } else if (t === Terrain.Fertile) {
        if (rng.next() < 0.18) palms[Math.floor(rng.next() * 3)]!.push(at());
      } else if (t === Terrain.Plains) {
        const wet = near(cx, cy, Terrain.Water) || near(cx, cy, Terrain.Forest);
        const r = rng.next();
        if (wet && r < 0.22) palms[Math.floor(rng.next() * 3)]!.push(at());
        else if (r < 0.012) acacias.push(at());
        else if (r < (lite ? 0.04 : 0.07)) shrubs.push(at());
        else if (!lite && r < 0.13) tufts.push(at());
        else if (r < (lite ? 0.06 : 0.17)) pebbles.push(at());
      } else if ((t === Terrain.Rock || t === Terrain.Ore) && rng.next() < 0.25 && near(cx, cy, Terrain.Plains)) {
        pebbles.push(at());
      }
    }

  const family = (geo: THREE.BufferGeometry, items: Placed[], scale: number, sway: number, shadow: boolean, jitter: number): void => {
    if (!items.length) {
      geo.dispose();
      return;
    }
    const mat = withFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true }), { weather: 0.25, sway });
    const im = new THREE.InstancedMesh(geo, mat, items.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    items.forEach((it, i) => {
      const sc = scale * it.s;
      q.setFromAxisAngle(up, it.r);
      m.compose(new THREE.Vector3(it.x, groundY(it.x, it.z), it.z), q, new THREE.Vector3(sc, sc, sc));
      im.setMatrixAt(i, m);
      const h = (Math.sin(it.x * 12.9898 + it.z * 78.233) * 43758.5453) % 1;
      const k = 1 - jitter / 2 + Math.abs(h) * jitter;
      im.setColorAt(i, c.setRGB(k, k * (0.98 + Math.abs(h) * 0.04), k * 0.96));
    });
    im.castShadow = shadow;
    im.receiveShadow = true;
    g.add(im);
    track(im, items);
    disposables.push(geo, mat);
  };
  // tamareiras de ~1,9 a 2,6 de altura; a coroa balança
  family(palmGeometry(0.8), palms[0]!, 2.0, 0.03, true, 0.22);
  family(palmGeometry(0.95), palms[1]!, 2.0, 0.03, true, 0.22);
  family(palmGeometry(1.1), palms[2]!, 2.0, 0.03, true, 0.22);
  family(acaciaGeometry(), acacias, 1.5, 0.015, true, 0.2);
  family(shrubGeometry(), shrubs, 1.3, 0.03, !lite, 0.25);
  family(tuftGeometry(), tufts, 1.2, 0.05, false, 0.2);
  family(pebblesGeometry(), pebbles, 1.4, 0, false, 0.3);
  return g;
}
