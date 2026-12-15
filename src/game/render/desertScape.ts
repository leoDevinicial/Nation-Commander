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
    ncSandSoft = soft;
    float oasis = texture2D(uOasis, p / uMapSize).r;
    float nA = ncDF(p * 0.018);
    float nB = ncDF(p * 0.026 + 17.0);
    float nC = ncDF(p * 0.11 + 5.0);
    // erg (dunas) x reg (cascalho): manchas grandes e irregulares
    float erg = smoothstep(0.42, 0.52, nB);
    ncErg = erg;
    // dunas transversais ao vento: dente de serra (encosta longa ao vento, face de deslizamento curta na sombra)
    vec2 wd = vec2(0.86, 0.51);
    float along = dot(p, wd) + (nA - 0.5) * 30.0 + (nC - 0.5) * 3.0;
    float s = fract(along / 11.0);
    ncDuneS = s;
    ncDuneK = smoothstep(0.3, 0.7, nA) * 0.6 + 0.4;
    ncRipPh = dot(p, vec2(0.47, 0.88)) * 6.0 + nC * 10.0;
    float lit = s < 0.8 ? s / 0.8 : 1.0 - (s - 0.8) / 0.2;
    lit = mix(0.55, lit, smoothstep(0.3, 0.7, nA) * 0.6 + 0.4);
    // ondulações finas de vento sobre a areia
    float rip = sin(ncRipPh) * 0.5 + 0.5;
    float grain = texture2D(uDirt, tuv * 1.7).r;
    // areia calcária do Deserto Ocidental egípcio (Alexandria, Marsa Matruh; 1.8.43): creme quase branca ao sol,
    // dourada clara na sombra da duna, longe do vermelho do arenito
    vec3 sandLight = vec3(0.92, 0.77, 0.54);
    vec3 sandDeep = vec3(0.70, 0.54, 0.35);
    vec3 sand = mix(sandDeep, sandLight, lit) * (0.95 + 0.07 * rip) * (0.93 + 0.1 * grain);
    // reg: planalto de calcário com cascalho bege e cinza, pintas de seixo mais escuro e lajes claras
    float peb = step(0.78, ncDN(p * 9.0)) * 0.5 + step(0.82, ncDN(p * 15.0 + 2.0)) * 0.35;
    float slab = smoothstep(0.62, 0.7, ncDN(p * 0.9 + 11.0));
    vec3 reg = mix(vec3(0.62, 0.53, 0.42), vec3(0.78, 0.69, 0.55), nC) * (1.0 - peb * 0.38) * (0.9 + 0.15 * grain);
    reg = mix(reg, vec3(0.86, 0.81, 0.71) * (0.92 + 0.1 * grain), slab * 0.6);
    vec3 desert = mix(reg, sand, erg);
    // sebkha: crosta de sal clara, rara, nas baixadas do reg
    float salt = smoothstep(0.66, 0.72, nA) * (1.0 - erg);
    desert = mix(desert, vec3(0.9, 0.87, 0.8) * (0.9 + 0.12 * grain) * (0.92 + 0.08 * step(0.5, ncDN(p * 2.0))), salt * 0.85);
    // oásis: verde de palmeiral e roça irrigada, com terra úmida em volta
    // oásis e roça irrigada: verde-oliva acinzentado (oliveira, figueira) em vez de gramado
    vec3 green = texture2D(uGrass, tuv).rgb * vec3(0.78, 0.86, 0.52) * (0.8 + 0.25 * macro);
    vec3 wetSoil = vec3(0.45, 0.34, 0.23) * (0.85 + 0.3 * grain);
    desert = mix(desert, mix(wetSoil, green, smoothstep(0.35, 0.8, oasis)), smoothstep(0.08, 0.6, oasis));
    // rocha: calcário claro em camadas (o relevo do Deserto Ocidental), não o ocre do arenito
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2));
    float strata = 0.92 + 0.08 * sin(dot(p, vec2(0.21, 0.13)) * 3.0 + nC * 4.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.85, 0.71) * (0.55 + 0.7 * lum) * strata, (sw.a / sum) * 0.85);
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

/**
 * Mar do Deserto (1.8.43): o Mediterrâneo de Alexandria e Marsa Matruh, turquesa leitoso e claro sobre o fundo de
 * areia branca no raso, azul-petróleo mais fundo.
 */
export const DESERT_SEA = { shallow: '#55d6c8', mid: '#1f9fb8', deep: '#155a86' };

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

/**
 * Oliveira da costa de Marsa Matruh (1.8.43): tronco baixo, torto e grosso, que se abre em galhos; copa em tufos
 * arredondados verde-prata, mais larga que alta.
 */
function oliveGeometry(): THREE.BufferGeometry {
  const b = new PartBuilder();
  b.cyl(0.05, 0.075, 0.3, '#6e6350', [0, 0.15, 0], [0.12, 0, 0.1], 6);
  b.cyl(0.03, 0.045, 0.26, '#6e6350', [0.07, 0.38, 0.02], [0, 0, -0.6], 5);
  b.cyl(0.03, 0.045, 0.24, '#6e6350', [-0.06, 0.37, -0.03], [0.3, 0, 0.55], 5);
  b.sphere(0.26, '#8a9670', [0.13, 0.55, 0.03], [1, 0.62, 0.95], 6);
  b.sphere(0.24, '#7f8c66', [-0.12, 0.54, -0.05], [1, 0.6, 1], 6);
  b.sphere(0.22, '#95a07b', [0, 0.66, 0.08], [1, 0.58, 0.95], 6);
  b.sphere(0.17, '#87936c', [0.02, 0.5, -0.17], [1, 0.6, 1], 5);
  return b.build();
}

/** Figueira de roça: copa baixa, larga e fechada, verde mais escuro; tronco curto que se divide perto do chão. */
function figGeometry(): THREE.BufferGeometry {
  const b = new PartBuilder();
  b.cyl(0.035, 0.05, 0.22, '#8a8173', [0.04, 0.11, 0], [0, 0, -0.3], 5);
  b.cyl(0.035, 0.05, 0.22, '#8a8173', [-0.04, 0.11, 0.02], [0.1, 0, 0.35], 5);
  b.sphere(0.36, '#56703a', [0, 0.38, 0], [1, 0.5, 0.95], 7);
  b.sphere(0.24, '#628042', [0.18, 0.42, 0.1], [1, 0.48, 1], 6);
  b.sphere(0.22, '#4e6634', [-0.16, 0.36, -0.1], [1, 0.5, 1], 6);
  return b.build();
}

/** Erva-sal (Atriplex) da costa: moita baixa e cheia, cinza-prateada. */
function saltbushGeometry(): THREE.BufferGeometry {
  const b = new PartBuilder();
  b.sphere(0.2, '#a3a690', [0, 0.08, 0], [1, 0.5, 1], 6);
  b.sphere(0.15, '#b0b39c', [0.15, 0.06, 0.05], [1, 0.5, 1], 5);
  b.sphere(0.13, '#979a84', [-0.12, 0.06, -0.08], [1, 0.5, 1], 5);
  b.sphere(0.1, '#a9ab95', [0.02, 0.05, 0.16], [1, 0.55, 1], 5);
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
  // calcário: lascas claras, uma ou outra mais escura (sílex)
  b.sphere(0.12, '#c7b89b', [0, 0.04, 0], [1, 0.55, 0.8], 4);
  b.sphere(0.08, '#d6c9ad', [0.18, 0.03, 0.07], [1, 0.6, 1], 4);
  b.sphere(0.06, '#8c7a63', [-0.12, 0.025, 0.12], [1, 0.6, 1], 4);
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
  const olives: Placed[] = [];
  const figs: Placed[] = [];
  const saltbush: Placed[] = [];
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
        // (1.8.43) com figueiras entre as palmeiras, como nos pomares da costa
        const n = lite ? 2 : 3;
        for (let k = 0; k < n; k++) (rng.next() < 0.3 ? figs : palms[Math.floor(rng.next() * 3)]!).push(at());
        if (!lite && rng.next() < 0.6) shrubs.push(at());
      } else if (t === Terrain.Fertile) {
        // olival em fileiras (Marsa Matruh): duas oliveiras alinhadas por célula, às vezes uma palmeira
        if (rng.next() < 0.18) palms[Math.floor(rng.next() * 3)]!.push(at());
        else
          for (let k = 0; k < (lite ? 1 : 2); k++)
            olives.push({ x: bx + cs * (0.28 + 0.44 * k), z: bz + cs * 0.5 + (rng.next() - 0.5) * 0.15, s: 0.85 + rng.next() * 0.3, r: rng.next() * Math.PI * 2 });
      } else if (t === Terrain.Plains) {
        const wet = near(cx, cy, Terrain.Water) || near(cx, cy, Terrain.Forest);
        const r = rng.next();
        if (wet && r < 0.22) palms[Math.floor(rng.next() * 3)]!.push(at());
        else if (wet && r < 0.34) saltbush.push(at());
        else if (r < 0.006) acacias.push(at());
        else if (r < 0.014) olives.push(at());
        else if (r < 0.03) saltbush.push(at());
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
  family(oliveGeometry(), olives, 1.7, 0.02, true, 0.2);
  family(figGeometry(), figs, 1.8, 0.02, true, 0.2);
  family(saltbushGeometry(), saltbush, 1.3, 0.03, !lite, 0.2);
  family(shrubGeometry(), shrubs, 1.3, 0.03, !lite, 0.25);
  family(tuftGeometry(), tufts, 1.2, 0.05, false, 0.2);
  family(pebblesGeometry(), pebbles, 1.4, 0, false, 0.3);
  return g;
}
