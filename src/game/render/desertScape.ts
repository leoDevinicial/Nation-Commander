import * as THREE from 'three';
import { Terrain } from '../../../shared/sim/config.ts';
import { Random } from '../../../shared/sim/Random.ts';
import type { MapData } from '../../../shared/sim/types.ts';
import { withFog } from './materials.ts';
import { PartBuilder, modelDetail, setModelDetail } from './models/kit.ts';
import { GULF } from './models/desertStyle.ts';
import { SPRING_GROUND_CELLS } from './models/springStation.ts';
import { springGap } from '../../../shared/sim/spring.ts';

/**
 * Paisagem do mapa Deserto (16/12, 1.8.41; só visual, nenhuma regra muda). Em vez de um chão todo de areia, o deserto
 * do Norte da África e da Arábia é um mosaico: o erg (mar de dunas, com cristas no vento e ondulações finas), o reg
 * (planície de cascalho escuro), a crosta clara de sal (sebkha), os oásis de tamareiras nas manchas de "floresta" e o
 * verde irrigado no solo fértil e na beira da água. A vegetação é a do deserto: acácias de copa chata, moitas secas,
 * tufos de capim (halfa) e pedregulhos. O céu é quente e empoeirado (`DESERT_SKY`).
 */

/**
 * Raio da mancha de petróleo de cada jazida (o solo encharcado tem 1,55 e a borda irregular passa um pouco), mais a
 * copa de uma planta: nada da vegetação nasce dentro dele.
 */
export const OIL_CLEAR = 2.1;

/** Teste rápido "cai na mancha de alguma jazida?" (centro da poça em `(cx + 1, cy + 1)` células, como no `TerrainFactory`). */
export function oilClearance(map: MapData): (x: number, z: number) => boolean {
  const cs = map.cellSize;
  const centers = map.resourceNodes.map((n) => [(n.cx + 1) * cs, (n.cy + 1) * cs] as const);
  const r2 = OIL_CLEAR * OIL_CLEAR;
  return (x, z) => centers.some(([ox, oz]) => (x - ox) * (x - ox) + (z - oz) * (z - oz) < r2);
}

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
  uniform sampler2D uDNoise;
  // ruído de valor de baixa frequência: textura de meia precisão (2.0.4), 8 texels por ponto da grade, período 64
  float ncDV(vec2 p) { return texture2D(uDNoise, p * (1.0 / 64.0)).r; }
  // três oitavas em escalas que não se alinham (a mesma soma do ruído procedural de antes da 1.8.45)
  float ncDF(vec2 p) { return ncDV(p) * 0.55 + ncDV(p * 2.03 + 7.1) * 0.3 + ncDV(p * 4.1 + 3.7) * 0.15; }
  // ruído fino (seixo, sal, rajadas) calculado no pixel, sem repetição: hash sem seno (Hoskins), mais barato
  float ncDH(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float ncDN(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(ncDH(i), ncDH(i + vec2(1.0, 0.0)), f.x), mix(ncDH(i + vec2(0.0, 1.0)), ncDH(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`;

/** Pontos da grade do ruído em cada lado da textura (repete sem emenda) e texels por ponto. */
const NOISE_PERIOD = 64;
const NOISE_RES = 8;

/**
 * Ruído de valor do chão do Deserto pré-calculado. Na 1.8.45 a textura tinha 256 px de 8 bits com a soma das três
 * oitavas já pronta: a oitava fina ficava com 1 texel por ponto da grade (sumia), os valores andavam em degraus de
 * 1/255 e o ruído fino se repetia a cada poucos metros. Desde a 2.0.4: só o ruído de valor, em meia precisão, com
 * 8 texels por ponto da grade (512 px); o shader soma as oitavas lendo-a três vezes (`ncDF`), e o ruído fino volta a
 * ser calculado no pixel (`ncDN`).
 */
export function desertNoiseTexture(): THREE.DataTexture {
  const rng = new Random(0x9e37);
  const lattice = new Float32Array(NOISE_PERIOD * NOISE_PERIOD);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rng.next();
  const at = (a: number, b: number): number => lattice[(((b % NOISE_PERIOD) + NOISE_PERIOD) % NOISE_PERIOD) * NOISE_PERIOD + (((a % NOISE_PERIOD) + NOISE_PERIOD) % NOISE_PERIOD)]!;
  const side = NOISE_PERIOD * NOISE_RES;
  const data = new Uint16Array(side * side);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      // centro do texel, para a leitura bilinear cair sobre o valor certo
      const px = (x + 0.5) / NOISE_RES;
      const py = (y + 0.5) / NOISE_RES;
      const ix = Math.floor(px);
      const iy = Math.floor(py);
      let fx = px - ix;
      let fy = py - iy;
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
      const bot = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
      data[y * side + x] = THREE.DataUtils.toHalfFloat(top + (bot - top) * fy);
    }
  const tex = new THREE.DataTexture(data, side, side, THREE.RedFormat, THREE.HalfFloatType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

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
    // (2.0.7) um pouco mais de dunas: o limiar desceu de 0,42–0,52 para 0,38–0,48
    float erg = smoothstep(0.38, 0.48, nB);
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
    // (2.0.4) o ruído fino é calculado só onde aparece: cascalho fora das dunas, sal nas baixadas do reg
    vec3 desert = sand;
    if (erg < 0.999) {
      float peb = step(0.78, ncDN(p * 9.0)) * 0.5 + step(0.82, ncDN(p * 15.0 + 2.0)) * 0.35;
      float slab = smoothstep(0.62, 0.7, ncDN(p * 0.9 + 11.0));
      vec3 reg = mix(vec3(0.62, 0.53, 0.42), vec3(0.78, 0.69, 0.55), nC) * (1.0 - peb * 0.38) * (0.9 + 0.15 * grain);
      reg = mix(reg, vec3(0.86, 0.81, 0.71) * (0.92 + 0.1 * grain), slab * 0.6);
      // (2.0.7) véu de areia soprada sobre o cascalho, mais grosso nas baixadas: o reg fica arenoso, sem sumir
      reg = mix(reg, sand * 0.97, 0.2 + 0.15 * smoothstep(0.35, 0.65, nC));
      desert = mix(reg, sand, erg);
      // sebkha: crosta de sal clara, rara, nas baixadas do reg
      float salt = smoothstep(0.66, 0.72, nA) * (1.0 - erg);
      if (salt > 0.0) desert = mix(desert, vec3(0.9, 0.87, 0.8) * (0.9 + 0.12 * grain) * (0.92 + 0.08 * step(0.5, ncDN(p * 2.0))), salt * 0.85);
    }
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

/**
 * Palmeira-tamareira da paisagem em três tamanhos (1.8.45): a mesma silhueta da `desertStyle.datePalm`, mas leve
 * (tronco em dois gomos de 5 faces e 7 folhas, ~120 triângulos), porque o deserto tem milhares delas.
 */
function palmGeometry(h: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  b.cyl(0.028, 0.038, h * 0.55, GULF.palmTrunk, [0, 0.04 + h * 0.275, 0], undefined, 5);
  b.cyl(0.026, 0.03, h * 0.47, GULF.palmTrunk, [0.012, 0.04 + h * 0.765, 0], [0, 0, -0.04], 5);
  const top = 0.04 + h;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = new THREE.BoxGeometry(0.065, 0.012, 0.38);
    leaf.translate(0, 0, 0.19);
    leaf.rotateX(0.55);
    leaf.rotateY(a);
    b.add(leaf, i % 2 ? GULF.palmLeaf : '#6b8a43', { pos: [0.015, top, 0] });
  }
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
  b.sphere(0.27, '#8a9670', [0.12, 0.55, 0.03], [1, 0.62, 0.95], 6);
  b.sphere(0.25, '#7f8c66', [-0.12, 0.54, -0.07], [1, 0.6, 1], 6);
  b.sphere(0.22, '#95a07b', [0, 0.66, 0.08], [1, 0.58, 0.95], 5);
  return b.build();
}

/** Figueira de roça: copa baixa, larga e fechada, verde mais escuro; tronco curto que se divide perto do chão. */
function figGeometry(): THREE.BufferGeometry {
  const b = new PartBuilder();
  b.cyl(0.035, 0.05, 0.22, '#8a8173', [0.04, 0.11, 0], [0, 0, -0.3], 5);
  b.sphere(0.37, '#56703a', [0, 0.38, 0], [1, 0.5, 0.95], 6);
  b.sphere(0.24, '#628042', [0.18, 0.43, 0.1], [1, 0.48, 1], 5);
  return b.build();
}

/** Erva-sal (Atriplex) da costa: moita baixa e cheia, cinza-prateada. */
function saltbushGeometry(): THREE.BufferGeometry {
  const b = new PartBuilder();
  b.sphere(0.2, '#a3a690', [0, 0.08, 0], [1, 0.5, 1], 6);
  b.sphere(0.15, '#b0b39c', [0.15, 0.06, 0.05], [1, 0.5, 1], 5);
  b.sphere(0.13, '#979a84', [-0.12, 0.06, -0.08], [1, 0.5, 1], 5);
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
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    b.box(0.022, 0.26, 0.018, i % 2 ? '#b9a66a' : '#a39258', [Math.cos(a) * 0.03, 0.12, Math.sin(a) * 0.03], [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35]);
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
  // a vegetação usa sempre o detalhe padrão do kit: são milhares de cópias, e o Ultra e o Cinemático dobram e
  // triplicam as faces de cada esfera e cilindro (1.8.45: até 7 milhões de triângulos num mapa de 4 nações)
  const detail = modelDetail();
  setModelDetail('standard');
  try {
    return buildDesertDecor(map, quality, groundY, track, disposables);
  } finally {
    setModelDetail(detail);
  }
}

/** Lado do bloco da vegetação (células): cada bloco é uma malha própria, e o que sai da câmera não é desenhado. */
const DECOR_CHUNK = 40;

function buildDesertDecor(map: MapData, quality: 'low' | 'high', groundY: (x: number, z: number) => number, track: Track, disposables: { dispose: () => void }[]): THREE.Group {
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
        else if (!lite && r < 0.1) tufts.push(at());
        else if (r < (lite ? 0.06 : 0.17)) pebbles.push(at());
      } else if ((t === Terrain.Rock || t === Terrain.Ore) && rng.next() < 0.25 && near(cx, cy, Terrain.Plains)) {
        pebbles.push(at());
      }
    }

  // nada nasce na poça de petróleo das jazidas (a árvore e o capim saíam de dentro do óleo)
  const onOil = oilClearance(map);
  // nem na Fonte Central (2.1.0): o complexo, as faixas de plantio e a calçada em volta têm desenho próprio
  const sp = map.spring;
  const onSpring = (x: number, z: number) => !!sp && springGap(sp, x / cs, z / cs) <= SPRING_GROUND_CELLS;
  for (const list of [...palms, acacias, olives, figs, saltbush, shrubs, tufts, pebbles]) {
    let w = 0;
    for (const it of list) if (!onOil(it.x, it.z) && !onSpring(it.x, it.z)) list[w++] = it;
    list.length = w;
  }

  const family = (name: string, geo: THREE.BufferGeometry, items: Placed[], scale: number, sway: number, shadow: boolean, jitter: number): void => {
    if (!items.length) {
      geo.dispose();
      return;
    }
    const mat = withFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true }), { weather: 0.25, sway });
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    // um bloco por região do mapa, para o recorte pela câmera (uma malha só para o mapa inteiro nunca sai da tela)
    const span = DECOR_CHUNK * cs;
    const chunks = new Map<number, Placed[]>();
    for (const it of items) {
      const key = Math.floor(it.z / span) * 1024 + Math.floor(it.x / span);
      let list = chunks.get(key);
      if (!list) chunks.set(key, (list = []));
      list.push(it);
    }
    for (const list of chunks.values()) {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      im.name = name;
      list.forEach((it, i) => {
        const sc = scale * it.s;
        q.setFromAxisAngle(up, it.r);
        m.compose(new THREE.Vector3(it.x, groundY(it.x, it.z), it.z), q, new THREE.Vector3(sc, sc, sc));
        im.setMatrixAt(i, m);
        const h = (Math.sin(it.x * 12.9898 + it.z * 78.233) * 43758.5453) % 1;
        const k = 1 - jitter / 2 + Math.abs(h) * jitter;
        im.setColorAt(i, c.setRGB(k, k * (0.98 + Math.abs(h) * 0.04), k * 0.96));
      });
      im.computeBoundingSphere();
      im.castShadow = shadow;
      im.receiveShadow = true;
      g.add(im);
      track(im, list);
    }
    disposables.push(geo, mat);
  };
  // tamareiras de ~1,9 a 2,6 de altura; a coroa balança
  family('palm', palmGeometry(0.8), palms[0]!, 2.0, 0.03, true, 0.22);
  family('palm', palmGeometry(0.95), palms[1]!, 2.0, 0.03, true, 0.22);
  family('palm', palmGeometry(1.1), palms[2]!, 2.0, 0.03, true, 0.22);
  family('acacia', acaciaGeometry(), acacias, 1.5, 0.015, true, 0.2);
  family('olive', oliveGeometry(), olives, 1.7, 0.02, true, 0.2);
  family('fig', figGeometry(), figs, 1.8, 0.02, true, 0.2);
  family('saltbush', saltbushGeometry(), saltbush, 1.3, 0.03, !lite, 0.2);
  family('shrub', shrubGeometry(), shrubs, 1.3, 0.03, !lite, 0.25);
  family('tuft', tuftGeometry(), tufts, 1.2, 0.05, false, 0.2);
  family('pebbles', pebblesGeometry(), pebbles, 1.4, 0, false, 0.3);
  return g;
}
