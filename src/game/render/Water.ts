import { OUTER_GLSL, outerFogRead } from './europeGround.ts';
import { drawMirror, type UvRect } from './water/mirror.ts';
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { FOG_GLSL, climateUniforms, epochUniforms, fogUniforms, gradeGlsl } from './materials.ts';
import { SKY } from './Sky.ts';
import { WATER, disturbGlsl, shipsGlsl, wavesGlsl } from './water/waves.ts';
import { WATER_FLASHES, WATER_SHIPS, WATER_SUBS, waterField } from './water/WaterField.ts';
import { wind } from './vfx/wind.ts';

/**
 * Superfície da água com reflexo.
 * - `planar` (preset Alto): espelho real da cena (céu, árvores, prédios, unidades) renderizado
 *   de uma câmera refletida, distorcido por ondulações.
 * - `sky`: reflexo analítico do céu (gradiente + brilho do sol), sem passada extra.
 * Nos dois casos a mistura segue Fresnel: olhando de cima vê-se mais a cor da água, rente ao
 * horizonte vê-se mais o reflexo — como na água de verdade.
 */
export type WaterReflection = 'planar' | 'sky';

/** Faixa de altura do solo codificada na textura (o relevo decorativo fica entre -0,7 e 0,9). */
export const GROUND_MIN = WATER.ground.min;
export const GROUND_MAX = WATER.ground.max;

export interface GroundHeight {
  texture: THREE.DataTexture;
  /** Vértices da malha do chão em x e z. */
  res: THREE.Vector2;
}

/**
 * Alturas da malha do chão numa textura (1 texel por vértice, 8 bits na faixa GROUND_MIN–MAX,
 * ~0,008 de precisão), lida pela água para saber a profundidade real em cada ponto.
 */
export function groundHeightTexture(heights: ArrayLike<number>, nx: number, nz: number): GroundHeight {
  const data = new Uint8Array(nx * nz);
  for (let i = 0; i < nx * nz; i++) data[i] = groundTexel(heights[i]!);
  const texture = new THREE.DataTexture(data, nx, nz, THREE.RedFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, res: new THREE.Vector2(nx, nz) };
}

/** Valor do texel (8 bits) da altura `h` do chão na textura de `groundHeightTexture`. */
export function groundTexel(h: number): number {
  return Math.round(THREE.MathUtils.clamp((h - GROUND_MIN) / (GROUND_MAX - GROUND_MIN), 0, 1) * 255);
}

/**
 * Distância até a costa (03/11), uma célula por texel: 0 na margem, 1 a `SHORE_CELLS` células ou mais mar adentro. A
 * água usa como profundidade aparente: turquesa no raso, azul que escurece quanto mais longe da costa (o mapa não tem
 * fundo real além da margem) e as cáusticas só no raso.
 */
export const SHORE_CELLS = 30;
/** Incêndios refletidos na água (os mais perto da câmera; ver `FireLayer`). */
export const WATER_FIRES = 8;
/**
 * Incêndios para a água (08/12), ligados por referência ao material (como a névoa): posição e força de cada um
 * (`w`, já com o reforço da noite). A água desenha o reflexo tremido de cada chama e o brilho laranja na superfície.
 */
export const fireUniforms = {
  uFires: { value: Array.from({ length: WATER_FIRES }, () => new THREE.Vector4()) },
  uFireCount: { value: 0 },
};
export function shoreTexture(map: { width: number; height: number; terrain: ArrayLike<number> }, water: number): THREE.DataTexture {
  const { width: w, height: h } = map;
  const dist = new Uint8Array(w * h).fill(255);
  const queue: number[] = [];
  for (let i = 0; i < w * h; i++)
    if (map.terrain[i] !== water) {
      dist[i] = 0;
      queue.push(i);
    }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q]!;
    const x = i % w;
    const y = (i - x) / w;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      if (dist[n] !== 255) continue;
      dist[n] = Math.min(254, dist[i]! + 1);
      queue.push(n);
    }
  }
  const data = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) data[i] = Math.round(Math.min(1, dist[i]! / SHORE_CELLS) * 255);
  const texture = new THREE.DataTexture(data, w, h, THREE.RedFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const GROUND_GLSL = /* glsl */ `
  float groundHeight(vec2 xz) {
    vec2 uv = (xz / uFogSize * (uGroundRes - 1.0) + 0.5) / uGroundRes;
    return ${GROUND_MIN.toFixed(2)} + texture2D(uGround, uv).r * ${(GROUND_MAX - GROUND_MIN).toFixed(2)};
  }`;

const vertexShader = /* glsl */ `
  uniform mat4 textureMatrix;
  uniform float uTime;
  uniform float uWaves;
  uniform sampler2D uGround;
  uniform vec2 uGroundRes;
  uniform vec2 uFogSize;
  uniform float uSea;
  uniform sampler2D uShore;
  uniform float uHasShore;
  varying vec4 vReflUv;
  varying vec3 vWorld;
  varying vec2 vFogXZ;
  varying vec3 vWaveN;
  varying float vCrest;
  #include <fog_pars_vertex>
  ${GROUND_GLSL}
  // ondas e perturbações geradas de water/waves.ts: as mesmas que o jogo consulta (WaterField)
  ${wavesGlsl()}
  ${disturbGlsl()}
  ${shipsGlsl(WATER_SHIPS)}
  void main() {
    vReflUv = textureMatrix * vec4(position, 1.0);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec3 off = vec3(0.0);
    vec3 n = vec3(0.0, 1.0, 0.0);
    if (uWaves > 0.5) {
      // ondas morrem no raso (a linha d'água não sobe nem desce pelo barranco), crescem em mar aberto e com o tempo
      float calm = smoothstep(${WATER.calm.from.toFixed(3)}, ${WATER.calm.to.toFixed(3)}, wp.y - groundHeight(wp.xz));
      float offs = uHasShore > 0.5 ? texture2D(uShore, wp.xz / uFogSize).r : 0.6;
      float scale = calm * mix(${WATER.openSea.near.toFixed(3)}, ${WATER.openSea.far.toFixed(3)}, smoothstep(0.0, 0.5, offs)) * uSea;
      waterWaves(wp.xz, scale, off, n);
      // perturbações locais (explosões, borrifos, submarinos): só altura, na posição de repouso como o jogo consulta
      float e = 0.2;
      // e a água empurrada pelos cascos (onda de proa, cavado, braços do "V"), só no desenho
      float hs = shipH(wp.xz);
      float h0 = disturbH(wp.xz) + hs;
      off.y += h0;
      // a crista que acende espuma é só a do mar (a espuma da proa vem dos carimbos do casco)
      off.y -= hs;
      vCrest = off.y;
      off.y += hs;
      n.x -= (disturbH(wp.xz + vec2(e, 0.0)) + shipH(wp.xz + vec2(e, 0.0)) - h0) / e;
      n.z -= (disturbH(wp.xz + vec2(0.0, e)) + shipH(wp.xz + vec2(0.0, e)) - h0) / e;
    }
    wp.xyz += off;
    vWaveN = normalize(n);
    if (uWaves < 0.5) vCrest = off.y;
    vWorld = wp.xyz;
    vFogXZ = wp.xz;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const fragmentShader = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform float uPlanar;
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform sampler2D uFogMap;
  uniform vec2 uFogSize;
  uniform float uWaves;
  uniform sampler2D uGround;
  uniform vec2 uGroundRes;
  uniform sampler2D uShore;
  uniform float uHasShore;
  uniform vec3 uMid;
  uniform float uNatural;
  uniform vec3 uAbyss;
  uniform sampler2D uFoamMap;
  uniform float uFoamOn;
  uniform vec2 uFoamTexel;
  uniform float uSea;
  uniform vec4 uSubs[${WATER_SUBS}];
  uniform vec3 uSubK[${WATER_SUBS}];
  uniform int uSubCount;
  uniform vec4 uFires[${WATER_FIRES}];
  uniform int uFireCount;
  uniform float uNight;
  uniform float uEpoch;
  uniform vec4 uFlash[${WATER_FLASHES}];
  varying vec4 vReflUv;
  varying vec3 vWorld;
  varying vec2 vFogXZ;
  varying vec3 vWaveN;
  varying float vCrest;
  #include <common>
  #include <fog_pars_fragment>
  ${GROUND_GLSL}
  float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float wNoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y);
  }
  // normal da superfície por diferença finita de duas camadas de ondulação em direções diferentes
  vec3 ripples(vec2 p) {
    float t = uTime;
    vec2 a = p * 0.9 + vec2(t * 0.35, t * 0.22);
    vec2 b = p * 2.3 - vec2(t * 0.28, -t * 0.4);
    float e = 0.15;
    float h0 = wNoise(a) + 0.5 * wNoise(b);
    float hx = wNoise(a + vec2(e, 0.0)) + 0.5 * wNoise(b + vec2(e, 0.0));
    float hz = wNoise(a + vec2(0.0, e)) + 0.5 * wNoise(b + vec2(0.0, e));
    return normalize(vec3((h0 - hx) * 2.6, 1.0, (h0 - hz) * 2.6));
  }
  vec2 wHash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
  // cáusticas estilizadas: distância até a borda das células de Voronoi, que se mexem devagar
  float cells(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 o = wHash2(i + g);
        o = 0.5 + 0.38 * sin(uTime * 0.5 + 6.2831 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
      }
    return sqrt(d2) - sqrt(d1);
  }
  // facetas low poly: grade triangular em coordenadas inclinadas; cada triângulo tem a sua inclinação, que muda
  // devagar (xz = inclinação da normal, w = brilho 0..1)
  vec3 facet(vec2 p) {
    vec2 q = vec2(p.x + p.y * 0.57735, p.y * 1.1547);
    vec2 c = floor(q);
    vec2 fr = fract(q);
    float tri = step(fr.y, fr.x);
    float h = wHash(c + tri * vec2(17.31, 5.71));
    float a = h * 6.2831 + uTime * (0.25 + 0.2 * h);
    return vec3(cos(a), sin(a), 0.5 + 0.5 * sin(uTime * 0.6 + h * 6.2831));
  }
  // água natural estilizada (opção 2): ruído em várias oitavas, com o domínio torcido para não formar grade
  float fbm(vec2 p) {
    float a = 0.5;
    float s = 0.0;
    for (int i = 0; i < 4; i++) {
      s += a * wNoise(p);
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
      a *= 0.5;
    }
    return s;
  }
  // normal de ondulações que andam em duas direções (vento e marulho), suaves e sem facetas
  vec3 swell(vec2 p) {
    float t = uTime;
    vec2 w = vec2(fbm(p * 0.35 + t * 0.05), fbm(p * 0.35 - t * 0.04 + 3.1)) * 1.6;
    vec2 a = p * 0.75 + w + vec2(t * 0.30, t * 0.12);
    vec2 b = p * 1.9 - w * 0.5 - vec2(t * 0.22, -t * 0.33);
    float e = 0.12;
    float h0 = fbm(a) + 0.45 * fbm(b);
    float hx = fbm(a + vec2(e, 0.0)) + 0.45 * fbm(b + vec2(e, 0.0));
    float hz = fbm(a + vec2(0.0, e)) + 0.45 * fbm(b + vec2(0.0, e));
    return vec3((h0 - hx) * 1.9, h0, (h0 - hz) * 1.9);
  }
  // submarinos submersos (14/12): quanto da água por cima de um casco (elipse no rumo, 0–1)
  float subWindow(vec2 p) {
    float m = 0.0;
    for (int i = 0; i < ${WATER_SUBS}; i++) {
      if (i >= uSubCount) break;
      vec4 sb = uSubs[i];
      vec3 k = uSubK[i];
      vec2 d = p - sb.xy;
      float along = dot(d, sb.zw) / (k.x * 0.55);
      float side = (d.x * sb.w - d.y * sb.z) / (k.y * 0.8);
      m = max(m, (1.0 - smoothstep(0.1, 1.0, along * along + side * side)) * k.z);
    }
    return m;
  }
  void main() {
    // rajadas (13/12): manchas largas de água mais crespa que andam com o vento (mais ondulação, menos reflexo do
    // céu, mais cintilação) entre trechos lisos; o domínio torcido evita manchas redondas iguais
    vec2 windDir = vec2(${wind.x.toFixed(3)}, ${wind.z.toFixed(3)});
    vec2 gp = vWorld.xz * 0.045 - windDir * uTime * 0.04;
    float gust = smoothstep(0.36, 0.7, fbm(gp + vec2(fbm(vWorld.xz * 0.017 + 4.1), fbm(vWorld.xz * 0.017 - 2.3)) * 1.8));
    float chopK = mix(0.55, 1.55, gust);
    // superfície facetada (low poly): a normal vem do triângulo, com só um pouco da ondulação fina por cima
    vec3 fa1 = facet(vWorld.xz * 0.42);
    vec3 fa2 = facet(vWorld.xz * 0.95 + 3.7);
    vec3 rip = ripples(vWorld.xz);
    vec3 n = normalize(vec3((fa1.x * 0.085 + fa2.x * 0.035 + rip.x * 0.2) * chopK + vWaveN.x, 1.0, (fa1.y * 0.085 + fa2.y * 0.035 + rip.z * 0.2) * chopK + vWaveN.z));
    vec3 sw = vec3(0.0);
    if (uNatural > 0.5) {
      sw = swell(vWorld.xz);
      n = normalize(vec3((sw.x * 0.26 + rip.x * 0.05) * chopK + vWaveN.x * 0.45, 1.0, (sw.z * 0.26 + rip.z * 0.05) * chopK + vWaveN.z * 0.45));
    }
    // espuma e água mexida (FoamField): esteiras, anéis, fervura; a agitação entorta a normal do reflexo
    vec2 fuv = vWorld.xz / uFogSize;
    vec4 fm = uFoamOn > 0.5 ? texture2D(uFoamMap, fuv) : vec4(0.0);
    if (uFoamOn > 0.5 && fm.g > 0.004) {
      float gx = texture2D(uFoamMap, fuv + vec2(uFoamTexel.x, 0.0)).g - texture2D(uFoamMap, fuv - vec2(uFoamTexel.x, 0.0)).g;
      float gz = texture2D(uFoamMap, fuv + vec2(0.0, uFoamTexel.y)).g - texture2D(uFoamMap, fuv - vec2(0.0, uFoamTexel.y)).g;
      // agitação fina: ruído rápido onde a água está mexida (picado, não liso)
      vec2 chop = vec2(wNoise(vWorld.xz * 6.0 + uTime * 2.3), wNoise(vWorld.xz * 6.0 - uTime * 2.1 + 5.0)) - 0.5;
      n = normalize(n + vec3(gx * 1.6 + chop.x * fm.g * 0.9, 0.0, gz * 1.6 + chop.y * fm.g * 0.9));
    }
    vec3 v = normalize(cameraPosition - vWorld);
    float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
    vec3 r = reflect(-v, n);
    vec3 refl;
    if (uPlanar > 0.5) {
      vec4 uv = vReflUv;
      // a imagem refletida treme com as ondulações (mais longe, mais esticada) e é amostrada
      // em cruz para suavizar o serrilhado, como a água de verdade borra o reflexo
      uv.xy += n.xz * uv.w * (0.05 + 0.04 * uWaves);
      vec2 px = vec2(0.0018, 0.0026) * uv.w;
      refl = texture2DProj(tDiffuse, uv).rgb * 0.4
        + texture2DProj(tDiffuse, uv + vec4(px.x, 0.0, 0.0, 0.0)).rgb * 0.15
        + texture2DProj(tDiffuse, uv - vec4(px.x, 0.0, 0.0, 0.0)).rgb * 0.15
        + texture2DProj(tDiffuse, uv + vec4(0.0, px.y, 0.0, 0.0)).rgb * 0.15
        + texture2DProj(tDiffuse, uv - vec4(0.0, px.y, 0.0, 0.0)).rgb * 0.15;
      // a água absorve um pouco: o reflexo fica levemente mais escuro e esverdeado
      refl *= vec3(0.86, 0.93, 0.95);
    } else {
      refl = mix(uHorizon, uZenith, pow(clamp(r.y, 0.0, 1.0), 0.55));
    }
    float mirrorK = uPlanar > 0.5 ? 0.3 : 0.16;
    // degradê pela distância até a costa: turquesa na beira, azul-médio, azul-profundo em mar aberto
    #ifdef OUTER_SEA
    // mar além do mapa: segue a cor da borda e vira mar aberto com a distância
    vec3 edgeP = outerPoint(vWorld.xz, uFogSize);
    // o espelho só cobre a faixa junto da borda (WetBlocks): dali em diante, só o céu
    refl = mix(refl, mix(uHorizon, uZenith, pow(clamp(r.y, 0.0, 1.0), 0.55)), smoothstep(6.0, 38.0, edgeP.z));
    float off = mix(texture2D(uShore, edgeP.xy / uFogSize).r, 0.8, smoothstep(0.0, 40.0, edgeP.z));
    #else
    float off = uHasShore > 0.5 ? texture2D(uShore, vWorld.xz / uFogSize).r : 0.6;
    #endif
    vec3 base;
    if (uNatural > 0.5) {
      // quanto mais longe da costa (mais fundo), mais escuro: turquesa, azul-médio, azul-profundo e quase marinho
      base = mix(uShallow, uMid, smoothstep(0.0, 0.14, off));
      base = mix(base, uDeep, smoothstep(0.12, 0.5, off));
      base = mix(base, uAbyss, smoothstep(0.45, 1.0, off));
    } else {
      base = mix(uShallow, uMid, smoothstep(0.0, 0.15, off));
      base = mix(base, uDeep, smoothstep(0.14, 0.47, off));
    }
    // facetas triangulares (low poly) em duas escalas, com brilho que muda devagar
    float fa = fa1.z * 0.65 + fa2.z * 0.35;
    // natural: manchas largas de cor (vento, profundidade) no lugar dos triângulos
    base *= uNatural > 0.5 ? 0.88 + 0.22 * smoothstep(0.25, 0.75, sw.y) : 0.86 + 0.28 * fa;
    // rajada: água crespa um pouco mais escura e azulada; noite: a cor própria da água quase some (fica o reflexo)
    base *= mix(1.07, 0.84, gust);
    base *= mix(1.0, mix(0.26, 0.42, smoothstep(0.0, 0.2, off)), uNight);
    // reflexo visível mesmo na câmera alta do RTS (fator mínimo), mais forte rente ao horizonte
    // reflexo bem presente mesmo na câmera alta do RTS (planar mais forte), e quase espelho
    // rente ao horizonte (Fresnel)
    // a água crespa espelha menos o céu (o reflexo se parte nas ondulações)
    vec3 col = mix(base, refl, clamp((mirrorK + fres * (uNatural > 0.5 ? 1.0 : 0.85)) * mix(1.03, 0.8, gust), 0.0, 0.9));
    float sd = max(dot(r, uSunDir), 0.0);
    if (uNatural > 0.5) {
      // cáusticas macias só no raso: duas camadas de ruído cruzadas, sem o mosaico de células
      float c1 = 1.0 - abs(fbm(vWorld.xz * 1.1 + vec2(uTime * 0.18, uTime * 0.11)) * 2.0 - 1.0);
      float c2 = 1.0 - abs(fbm(vWorld.xz * 1.3 - vec2(uTime * 0.13, -uTime * 0.16) + 4.0) * 2.0 - 1.0);
      float caustN = pow(c1 * c2, 6.0);
      col += vec3(0.6, 0.9, 0.9) * caustN * mix(0.14, 0.0, smoothstep(0.0, 0.12, off)) * (1.0 - uNight);
      // sol: faixa de brilho larga e cintilação nas pontas das ondulações (mais nas rajadas)
      col += uSunColor * (pow(sd, 90.0) * 0.3 + pow(sd, 12.0) * 0.035);
      col += uSunColor * smoothstep(0.992, 1.0, sd) * step(0.7, wNoise(vWorld.xz * 9.0 + uTime * 2.0)) * 0.5 * mix(0.5, 1.6, gust);
    } else {
      // linhas de luz das cáusticas, mais fortes no raso e fracas em mar aberto
      float edgeC = cells(vWorld.xz * 0.5);
      float caust = 1.0 - smoothstep(0.0, 0.05, edgeC);
      col += vec3(0.55, 0.85, 0.9) * caust * mix(0.3, 0.04, smoothstep(0.0, 0.5, off));
      // brilho especular do sol nas ondulações
      col += uSunColor * (pow(sd, 120.0) * 0.6 + pow(sd, 20.0) * 0.06);
    }
    // cristas das ondulações um pouco mais claras: a superfície "mexe" mesmo vista de cima
    col += vec3(0.05, 0.06, 0.06) * smoothstep(0.2, 0.6, n.x + n.z) * (1.0 - uNight * 0.7);
    // incêndios (08/12): o reflexo de cada chama se parte nas ondulações numa faixa tremida que vem na direção da
    // câmera (especular estreito e cintilação), e a superfície perto do fogo pega um brilho laranja
    if (uFireCount > 0) {
      vec3 fireC = vec3(0.0);
      for (int i = 0; i < ${WATER_FIRES}; i++) {
        if (i >= uFireCount) break;
        vec4 fr = uFires[i];
        vec3 toF = fr.xyz - vWorld;
        float dist = length(toF);
        vec3 L = toF / max(dist, 0.001);
        // faixa esticada: estreita de lado (azimute) e longa na elevação, como o reflexo de uma luz na água
        // ondulada; as ondulações da normal (r) a partem em pedaços que tremem
        float az = 1.0 - dot(normalize(r.xz + 1e-4), normalize(L.xz + 1e-4));
        float de = r.y - L.y;
        float streak = exp(-az / 0.0035) * exp(-de * de / 0.05);
        float flick = 0.75 + 0.25 * wNoise(vec2(uTime * 6.0 + float(i) * 3.1, vWorld.x * 0.7 + vWorld.z * 0.7));
        float spark = step(0.5, wNoise(vWorld.xz * 6.0 + vec2(uTime * 1.7, -uTime * 2.3)));
        float spec = streak * (0.55 + 0.9 * spark) + pow(max(dot(r, L), 0.0), 300.0) * 1.5;
        float near = 1.0 / (1.0 + dist * dist * 0.01);
        fireC += vec3(1.0, 0.3, 0.04) * spec * fr.w * near * flick * 0.38;
        fireC += vec3(1.0, 0.32, 0.06) * fr.w * 0.14 / (1.0 + dist * dist * 0.22) * flick;
      }
      // onde o reflexo é forte ele cobre o azul (somado, laranja sobre azul sairia rosado)
      float fireA = clamp(dot(fireC, vec3(0.45, 0.45, 0.1)) * 1.6, 0.0, 0.85);
      col = col * (1.0 - fireA) + fireC;
    }
    float alpha = 0.9;
    // espuma: branca de dia, cinza-azulada à noite (não acende sozinha no escuro)
    vec3 foamW = mix(vec3(1.0), vec3(0.34, 0.4, 0.5), uNight);
    // profundidade real até o solo neste ponto (a margem é onde ela chega a zero)
    #ifdef OUTER_SEA
    float depth = mix(vWorld.y - groundHeight(edgeP.xy), 2.0, smoothstep(0.0, 18.0, edgeP.z));
    #else
    float depth = vWorld.y - groundHeight(vWorld.xz);
    #endif
    float shallow = 1.0 - smoothstep(0.0, 0.3, depth);
    col = mix(col, col * vec3(1.02, 1.08, 1.05) + vec3(0.01, 0.025, 0.02), shallow * 0.5);
    if (uNatural > 0.5) {
      // natural: a água fica mais transparente no raso (a areia do fundo aparece) e a espuma da margem tem borda
      // recortada pelo ruído, com ou sem ondas na malha
      alpha = mix(0.93, 0.5, 1.0 - smoothstep(0.0, 0.45, depth));
      float flowN = fbm(vWorld.xz * 2.4 + vec2(uTime * 0.5, -uTime * 0.35));
      float reachN = 0.09 + 0.04 * sin(uTime * 1.1 + vWorld.x * 0.6 + vWorld.z * 0.45) + flowN * 0.06;
      float edgeN = smoothstep(0.0, 0.02, depth) * (1.0 - smoothstep(reachN * 0.45, reachN, depth));
      float crestN = smoothstep(0.1, 0.13, vCrest / max(uSea, 0.5)) * smoothstep(0.55, 0.75, flowN);
      float foamN = clamp(edgeN * smoothstep(0.35, 0.55, flowN + 0.15) + crestN * 0.3, 0.0, 1.0);
      col = mix(col, vec3(0.9, 0.94, 0.94) * foamW, foamN * 0.85);
      alpha = max(alpha, foamN);
    } else if (uWaves > 0.5) {
      alpha = mix(0.92, 0.72, shallow);
      // espuma: faixa fina sobre a água logo antes da margem, que avança e recua um pouco (sem
      // passar para o solo), e cristas das ondas maiores
      float flow = wNoise(vWorld.xz * 2.2 + vec2(uTime * 0.6, -uTime * 0.4)) * wNoise(vWorld.xz * 4.7 - uTime * 0.3);
      float reach = 0.07 + 0.03 * sin(uTime * 1.3 + vWorld.x * 0.7 + vWorld.z * 0.4);
      float edge = smoothstep(0.0, 0.025, depth) * (1.0 - smoothstep(reach * 0.5, reach, depth));
      float crest = smoothstep(0.075, 0.1, vCrest) * smoothstep(0.35, 0.6, flow);
      float foam = clamp(edge * smoothstep(0.12, 0.38, flow) + crest * 0.35, 0.0, 1.0);
      col = mix(col, vec3(0.86, 0.9, 0.9) * foamW, foam * 0.75);
      alpha = max(alpha, foam);
    }
    // mar grosso (chuva e tempestade): água mais cinza e cristas de espuma partidas pelo vento
    float rough = clamp((uSea - 0.9) / 0.85, 0.0, 1.0);
    if (rough > 0.0) {
      col = mix(col, col * vec3(0.78, 0.84, 0.86) + vec3(0.03, 0.035, 0.04), rough * 0.6);
      // carneiros: só nas cristas mais altas, em fiapos (ruído fino), e nunca cobrindo o mar
      float caps = smoothstep(0.1, 0.16, vCrest) * smoothstep(0.62, 0.85, wNoise(vWorld.xz * 1.7 + uTime * 0.4)) * smoothstep(0.35, 0.7, wNoise(vWorld.xz * 6.5 - uTime * 0.8));
      col = mix(col, vec3(0.86, 0.9, 0.9) * foamW, caps * rough * 0.55);
    }
    if (uFoamOn > 0.5 && fm.r > 0.008) {
      // espuma (19/12, refeita): placas lisas de borda macia que escorrem devagar (ruído com o domínio torcido duas
      // vezes, marmorizado), com um véu leve por baixo onde a espuma é densa. Sem células: nada de malha ou renda.
      // Pouca espuma é só uma ou outra placa pequena; muita junta as placas, sem nunca cobrir tudo de branco.
      float fr = fm.r;
      vec2 w0 = vWorld.xz * 1.25;
      vec2 fq = vec2(fbm(w0 + vec2(uTime * 0.03, -uTime * 0.02)), fbm(w0 + vec2(5.2, 1.3) - uTime * 0.025));
      vec2 fw = vec2(fbm(w0 + fq * 2.2 + vec2(1.7, 9.2) + uTime * 0.04), fbm(w0 + fq * 2.2 + vec2(8.3, 2.8) - uTime * 0.035));
      float body = fbm(w0 * 1.6 + fw * 1.8);
      float dens = clamp(fr * 0.85, 0.0, 1.0);
      float thr = mix(0.62, 0.5, dens);
      float sheet = smoothstep(thr, thr + 0.1, body);
      float veil = smoothstep(0.35, 0.85, dens) * smoothstep(thr - 0.14, thr + 0.02, body) * 0.28;
      float fa = max(sheet, veil) * smoothstep(0.06, 0.32, fr);
      // água aerada por baixo: turquesa clara onde a esteira mexeu, antes e depois da espuma
      col = mix(col, col * 1.1 + vec3(0.05, 0.11, 0.1) * (1.0 - uNight * 0.7), smoothstep(0.02, 0.45, fr) * 0.18);
      col = mix(col, vec3(0.86, 0.92, 0.92) * foamW, fa * mix(0.42, 0.74, dens));
      alpha = max(alpha, fa * 0.85);
    }
    // clarão de explosão (13/12): a superfície em volta pega luz quente que apaga em ~1 s; acende mais a espuma e o
    // reflexo do clarão cintila nas ondulações (nada de disco brilhante: cai com a distância e com a idade)
    for (int i = 0; i < ${WATER_FLASHES}; i++) {
      vec4 fl = uFlash[i];
      float age = uTime - fl.z;
      if (fl.w <= 0.0 || age < 0.0 || age > 3.5) continue;
      float d = distance(vWorld.xz, fl.xy);
      float R = 2.0 + 3.0 * fl.w;
      float k = fl.w * exp(-age * 2.6) / (1.0 + d * d / (R * R) * 3.0);
      vec3 L = normalize(vec3(fl.x, ${WATER.level.toFixed(2)} + 1.2 + fl.w, fl.y) - vWorld);
      float spec = pow(max(dot(r, L), 0.0), 40.0);
      float lit = 0.3 + spec * 1.6 + fm.r * 0.5;
      col += vec3(1.0, 0.7, 0.4) * k * lit * mix(0.8, 1.4, uNight);
    }
    // submarino submerso: a água por cima fica mais rala e o casco aparece como sombra escura esverdeada
    if (uSubCount > 0) {
      float sw = subWindow(vWorld.xz);
      alpha *= 1.0 - sw * 0.5;
      col = mix(col, col * vec3(0.85, 0.96, 0.96), sw * 0.25);
    }
    // borda suave exatamente onde a água encontra o solo (sem serrilhado nem corte seco)
    alpha *= smoothstep(0.0, 0.035, depth);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
    ${gradeGlsl()}
    ${FOG_GLSL}
  }`;

function uniforms(): Record<string, THREE.IUniform> {
  return {
    tDiffuse: { value: null },
    color: { value: new THREE.Color(1, 1, 1) },
    textureMatrix: { value: new THREE.Matrix4() },
    uPlanar: { value: 0 },
    uWaves: { value: 0 },
    uGround: { value: null },
    uGroundRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    // água estilizada (03/11): turquesa na costa, azul-médio e azul-profundo em mar aberto
    uDeep: { value: new THREE.Color('#0f355c') },
    /** Mar aberto, longe de qualquer costa (03/11, pedido do usuário: "quanto mais profundo mais escuro"). */
    uAbyss: { value: new THREE.Color('#061a33') },
    uFoamMap: { value: null },
    uFoamOn: { value: 0 },
    uFoamTexel: { value: new THREE.Vector2(1 / 512, 1 / 512) },
    ...waterField.uniforms,
    uFires: fireUniforms.uFires,
    uFireCount: fireUniforms.uFireCount,
    uNight: climateUniforms.uNight,
    uEpoch: epochUniforms.uEpoch,
    uFlash: waterField.uniforms.uFlash,
    uMid: { value: new THREE.Color('#1f73a0') },
    /** Água natural estilizada (opção 2): ondulação suave, cáusticas macias, raso transparente e espuma recortada. */
    uNatural: { value: 1 },
    uShallow: { value: new THREE.Color('#2fa6b0') },
    uShore: { value: null },
    uHasShore: { value: 0 },
    uZenith: { value: SKY.zenith },
    uHorizon: { value: SKY.horizon },
    uSunDir: { value: SKY.sunDir },
    uSunColor: { value: SKY.sunColor },
    ...THREE.UniformsLib.fog,
  };
}

export interface WaterHandle {
  mesh: THREE.Mesh;
  /** Há água no quadro? Escondida, o reflexo também não é desenhado; ao voltar, é refeito no mesmo quadro. */
  show(on: boolean): void;
  update(time: number): void;
  dispose(): void;
  /**
   * Reflexo planar (preset Alto+): o espelho redesenha a cena inteira; com intervalo N ele é
   * atualizado só a cada N quadros (o KGPS usa isso quando o quadro está pesado).
   */
  reflection: {
    readonly interval: number;
    setInterval(n: number): void;
    /** Só céu: sem a passada do espelho (o reflexo analítico do céu assume, sem recompilar). */
    readonly sky: boolean;
    setSky(on: boolean): void;
  } | null;
  /**
   * Ondas (Ultra): malha fina deslocada pelas ondas ↔ plano simples, sem recompilar (o shader lê
   * `uWaves`). Null fora do Ultra. KAICS Adaptables+ · K-09.
   */
  waves: { readonly on: boolean; set(on: boolean): void } | null;
  /** Desenha o reflexo do quadro, antes da cena (nada sem reflexo planar ou sem água à vista). */
  reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void;
  /** Mar além da borda do mapa, até `ext`: o mesmo shader, sem ondas nem espuma, com o espelho só junto da borda. */
  outer(ext: number): THREE.Group;
  /** Tudo o que desenha a água: a malha e, com ondas, os blocos dela. */
  parts: readonly THREE.Mesh[];
  /** Onde a água aparece na tela (`WetBlocks.screenRect`): o reflexo só desenha esse pedaço (26/12). */
  setSeen(f: ((pv: THREE.Matrix4) => UvRect | null) | null): void;
  /** Mapa de espuma e agitação (`FoamField`): esteiras, anéis e fervura presos à superfície. */
  setFoam(texture: THREE.Texture | null, width: number, height: number): void;
}

export interface WaterOptions {
  /** Ultra: ondas de Gerstner na malha, espuma e transparência rasa perto da margem. */
  waves?: boolean;
  /** Altura do solo (ver `groundHeightTexture`): calma das ondas no raso, espuma e borda na margem. */
  ground?: GroundHeight | null;
  /** Resolução da textura do reflexo planar (px). */
  reflectionSize?: number;
  /** Distância até a costa (ver `shoreTexture`): degradê de cor e cáusticas. */
  shore?: THREE.DataTexture | null;
  /** Cores do mar (raso, médio, fundo); sem ela, as padrão. O Deserto usa o turquesa do Mediterrâneo de Alexandria. */
  palette?: { shallow: string; mid: string; deep: string };
  /** Há água neste retângulo do mapa? Sem isso, todos os blocos da malha de ondas são desenhados. */
  wetAt?: (x0: number, z0: number, x1: number, z1: number) => boolean;
}

/** Malha com esfera própria para a ordem dos transparentes (lida pelo `FrameScene`). */
export type SortedMesh = THREE.Mesh & { sortSphere?: THREE.Sphere };

/** Blocos por lado da malha de ondas. */
const WAVE_BLOCKS = 12;
/** Folga da caixa de cada bloco: ondas, coluna de explosão e onda de proa. */
const WAVE_PAD = 2.5;

function waveBlocks(full: THREE.PlaneGeometry, W: number, H: number, seg: number, wetAt: WaterOptions['wetAt'] | null): THREE.BufferGeometry[] {
  const index = full.index!.array;
  const out: THREE.BufferGeometry[] = [];
  const edge = (i: number): number => Math.round((i * seg) / WAVE_BLOCKS);
  for (let j = 0; j < WAVE_BLOCKS; j++)
    for (let i = 0; i < WAVE_BLOCKS; i++) {
      const [x0, x1, z0, z1] = [edge(i), edge(i + 1), edge(j), edge(j + 1)];
      if (x1 <= x0 || z1 <= z0) continue;
      const rect = [(x0 / seg) * W, (z0 / seg) * H, (x1 / seg) * W, (z1 / seg) * H] as const;
      if (wetAt && !wetAt(...rect)) continue;
      const idx = new Uint32Array((x1 - x0) * (z1 - z0) * 6);
      let n = 0;
      for (let z = z0; z < z1; z++) {
        const from = (z * seg + x0) * 6;
        for (let k = from; k < from + (x1 - x0) * 6; k++) idx[n++] = index[k]!;
      }
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(full.attributes)) g.setAttribute(name, a);
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      // o plano está deitado: x do mapa = x + W/2, z do mapa = H/2 − y
      const box = new THREE.Box3(new THREE.Vector3(rect[0] - W / 2 - WAVE_PAD, H / 2 - rect[3] - WAVE_PAD, -WAVE_PAD), new THREE.Vector3(rect[2] - W / 2 + WAVE_PAD, H / 2 - rect[1] + WAVE_PAD, WAVE_PAD));
      g.boundingBox = box;
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      out.push(g);
    }
  return out;
}

/** Folga do plano próximo do reflexo na altura da água. */
const CLIP_BIAS = 0.02;

export function createWater(W: number, H: number, mode: WaterReflection, opts: WaterOptions = {}): WaterHandle {
  const seg = opts.waves ? Math.min(864, Math.round(Math.max(W, H) * 2)) : 1;
  const full = new THREE.PlaneGeometry(W, H, seg, seg);
  // malha de ondas em blocos (26/12): os mesmos triângulos, mas só os blocos à vista e com água vão para a placa; a malha
  // da água fica vazia e só dispara o reflexo
  const blocks = opts.waves ? waveBlocks(full, W, H, seg, opts.wetAt ?? null) : null;
  const geo = blocks ? new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3)) : full;
  // com ondas, um plano simples fica pronto para o KGPS trocar quando o quadro pesa
  const flat = opts.waves ? new THREE.PlaneGeometry(W, H, 1, 1) : null;
  let mesh: THREE.Mesh;
  let material: THREE.ShaderMaterial;
  let reflection: WaterHandle['reflection'] = null;
  let restart = () => {};
  let reflect: WaterHandle['reflect'] = () => {};
  const parts: THREE.Mesh[] = [];
  /** Fora do espelho: tudo o que lê a imagem dele (desenhar um desses no reflexo leria a textura que está sendo escrita). */
  const masked: THREE.Object3D[] = [];
  let seen: ((pv: THREE.Matrix4) => UvRect | null) | null = null;
  if (mode === 'planar') {
    const reflector = new Reflector(geo, {
      textureWidth: opts.reflectionSize ?? 512,
      textureHeight: opts.reflectionSize ?? 512,
      clipBias: CLIP_BIAS,
      multisample: 0,
      shader: { name: 'NcWater', uniforms: uniforms(), vertexShader, fragmentShader },
    });
    material = reflector.material as THREE.ShaderMaterial;
    material.uniforms.uPlanar!.value = 1;
    mesh = reflector;
    // pular a atualização mantém textura e matriz do quadro anterior juntas: o reflexo só atrasa
    const image = reflector.getRenderTarget();
    const matrix = material.uniforms.textureMatrix!.value as THREE.Matrix4;
    // com o reflexo pulando quadros (KGPS), a câmera anda sobre a textura velha: aí ela sai inteira
    const draw = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void =>
      drawMirror(renderer, scene, camera as THREE.PerspectiveCamera, reflector.getReflectionCamera(camera) as THREE.PerspectiveCamera, reflector, masked, image, matrix, CLIP_BIAS, interval === 1 ? seen : null);
    let interval = 1;
    let frame = 0;
    let sky = false;
    restart = () => (frame = 0);
    // o reflexo sai antes da cena, e não no meio dela (26/12): desenhar outro alvo no meio do passe obriga a placa (a do celular
    // mais que todas) a guardar e reler a imagem pela metade, e o three.js trocava o estado das luzes duas vezes por quadro
    reflector.onBeforeRender = () => {};
    reflect = (renderer, scene, camera) => {
      if (mesh.visible && !sky && frame++ % interval === 0) draw(renderer, scene, camera);
    };
    reflection = {
      get interval() {
        return interval;
      },
      setInterval: (n) => {
        interval = Math.max(1, Math.round(n));
        frame = 0;
      },
      get sky() {
        return sky;
      },
      setSky: (on) => {
        sky = on;
        // uniforme, não define: o mesmo programa de shader serve aos dois modos
        material.uniforms.uPlanar!.value = on ? 0 : 1;
        frame = 0;
      },
    };
  } else {
    material = new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader, fragmentShader });
    mesh = new THREE.Mesh(geo, material);
  }
  // as cópias feitas pelo Reflector quebrariam o vínculo com a névoa de guerra: religa por referência
  material.uniforms.uFogMap = fogUniforms.uFogMap;
  material.uniforms.uFogSize = fogUniforms.uFogSize;
  material.uniforms.uFires = fireUniforms.uFires;
  material.uniforms.uFireCount = fireUniforms.uFireCount;
  material.uniforms.uNight = climateUniforms.uNight;
  material.uniforms.uEpoch = epochUniforms.uEpoch;
  // estado do mar, perturbações e submarinos: os mesmos objetos que o jogo consulta (WaterField)
  Object.assign(material.uniforms, waterField.uniforms);
  if (opts.palette) {
    (material.uniforms.uShallow!.value as THREE.Color).set(opts.palette.shallow);
    (material.uniforms.uMid!.value as THREE.Color).set(opts.palette.mid);
    (material.uniforms.uDeep!.value as THREE.Color).set(opts.palette.deep);
  }
  waterField.attach({ W, H, wavesOn: !!opts.waves, ground: opts.ground?.texture ?? null, groundRes: opts.ground?.res, shore: opts.shore ?? null });
  if (opts.waves) material.uniforms.uWaves!.value = 1;
  if (opts.ground) {
    material.uniforms.uGround!.value = opts.ground.texture;
    material.uniforms.uGroundRes!.value = opts.ground.res;
  }
  if (opts.shore) {
    material.uniforms.uShore!.value = opts.shore;
    material.uniforms.uHasShore!.value = 1;
  }
  material.transparent = true;
  material.fog = true;
  material.depthWrite = false;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(W / 2, -0.25, H / 2);
  mesh.renderOrder = 0;
  if (blocks) {
    mesh.frustumCulled = false;
    // na ordem dos transparentes, os blocos valem como a malha única: o centro do mapa
    const sort = new THREE.Sphere(new THREE.Vector3(), Math.hypot(W, H) / 2);
    (mesh as SortedMesh).sortSphere = sort;
    for (const g of blocks) {
      const m = new THREE.Mesh(g, material) as SortedMesh;
      m.matrixAutoUpdate = false;
      m.sortSphere = sort;
      parts.push(m);
      masked.push(m);
      mesh.add(m);
    }
  }
  const waves: WaterHandle['waves'] = flat
    ? {
        get on() {
          return material.uniforms.uWaves!.value > 0.5 && mesh.geometry === geo;
        },
        set: (on) => {
          mesh.geometry = on ? geo : flat;
          for (const p of parts) p.visible = on;
          material.uniforms.uWaves!.value = on ? 1 : 0;
          waterField.wavesOn = on;
        },
      }
    : null;
  const setFoam = (texture: THREE.Texture | null, width: number, height: number): void => {
    const u = material.uniforms;
    u.uFoamMap!.value = texture;
    u.uFoamOn!.value = texture ? 1 : 0;
    (u.uFoamTexel!.value as THREE.Vector2).set(1 / Math.max(1, width), 1 / Math.max(1, height));
  };
  const extra: { dispose(): void }[] = [];
  const outer = (ext: number): THREE.Group => {
    const g = new THREE.Group();
    g.name = 'outer-sea';
    const u = material.uniforms;
    const mat = new THREE.ShaderMaterial({ defines: { OUTER_SEA: 1 }, vertexShader, fragmentShader: outerFogRead(fragmentShader).replace('#include <common>', '#include <common>\n' + OUTER_GLSL), transparent: true, fog: true, depthWrite: false });
    mat.uniforms = { ...u, uWaves: { value: 0 }, uFoamOn: { value: 0 } };
    extra.push(mat);
    const sort = new THREE.Sphere(new THREE.Vector3(W / 2, mesh.position.y, H / 2), 1);
    for (const [x0, z0, x1, z1] of [[-ext, -ext, W + ext, 0], [-ext, H, W + ext, H + ext], [-ext, 0, 0, H], [W, 0, W + ext, H]] as const) {
      const plane = new THREE.PlaneGeometry(x1 - x0, z1 - z0).translate((x0 + x1) / 2 - W / 2, H / 2 - (z0 + z1) / 2, 0);
      extra.push(plane);
      const m = new THREE.Mesh(plane, mat) as SortedMesh;
      m.sortSphere = sort;
      masked.push(m);
      g.add(m);
    }
    // no mesmo referencial da água de dentro: é dele que sai a posição no espelho
    g.rotation.copy(mesh.rotation);
    g.position.copy(mesh.position);
    return g;
  };
  return {
    mesh,
    parts,
    outer,
    show: (on) => {
      if (on && !mesh.visible) restart();
      mesh.visible = on;
    },
    reflection,
    reflect: (r, sc, c) => reflect(r, sc, c),
    setSeen: (f) => (seen = f),
    waves,
    setFoam,
    update: (time) => {
      material.uniforms.uTime!.value = time;
      waterField.endFrame();
    },
    dispose: () => {
      geo.dispose();
      full.dispose();
      for (const g of blocks ?? []) g.dispose();
      flat?.dispose();
      for (const e of extra) e.dispose();
      material.dispose();
      if (mesh instanceof Reflector) mesh.dispose();
    },
  };
}
