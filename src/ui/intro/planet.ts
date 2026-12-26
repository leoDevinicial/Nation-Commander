import { COUNTRY_GEO } from '../../../shared/data/geography.ts';
import mapUrl from './planet-map.webp?url';
import { TAU } from './radarScore.ts';

/**
 * O planeta cartográfico do menu (`docs/PLANETA_CARTOGRAFICO.md`). A mesa de radar já é um mapa visto do polo: os círculos dela são
 * paralelos e os raios, meridianos. `wrap` fecha esse disco numa esfera, com a borda presa ao aro até virar meia esfera; o aro
 * graduado não sai do lugar e fica em volta do planeta.
 */
export const PLANET_RADIUS = 0.82;

/** Disco → esfera: `k` 0 = plano, 0,5 = meia esfera do tamanho da mesa, 1 = planeta. Uniforme `uWrap` de `WRAP`. */
export function wrapOf(k: number): [number, number, number, number] {
  const K = Math.PI * k;
  if (k < 0.002) return [0, 1, 0, 1];
  if (k <= 0.5) return [K, 1 / Math.sin(K), 0, K / Math.sin(K)];
  const m = (k - 0.5) * 2;
  const R = 1 + (PLANET_RADIUS - 1) * m * m * (3 - 2 * m);
  return [K, R, R * Math.cos(K), 1];
}

/** O mesmo cálculo do shader, para as etiquetas e os testes. */
export function wrapPoint(w: readonly [number, number, number, number], x: number, z: number, h: number): [number, number, number] {
  const r = Math.hypot(x, z);
  if (r < 1e-6) return [0, h + (w[0] ? w[1] * (1 - Math.cos(w[0])) + w[2] : 0), 0];
  const f = w[0] * r;
  const out = (w[0] ? w[1] * Math.sin(f) : r) + h * Math.sin(f);
  const y = (w[0] ? 2 * w[1] * Math.sin((w[0] + f) / 2) * Math.sin((w[0] - f) / 2) + w[2] : 0) + h * Math.cos(f);
  return [(x / r) * out, y, (z / r) * out];
}

/** `wrap(p, h)`: ponto do disco (x, z) com altura h sobre a superfície. */
export const WRAP = `
uniform vec4 uWrap;
vec3 wrap(vec2 p, float h) {
  float r = length(p);
  vec2 d = r > 1e-5 ? p / r : vec2(0.0, 1.0);
  float f = uWrap.x * r;
  float flat_ = step(uWrap.x, 0.0);
  float s = mix(uWrap.y * sin(f), r, flat_) + h * sin(f);
  /* em produto de senos: com o raio muito grande, a diferença de cossenos perderia a precisão */
  float y = mix(2.0 * uWrap.y * sin(0.5 * (uWrap.x + f)) * sin(0.5 * (uWrap.x - f)) + uWrap.z, 0.0, flat_) + h * cos(f);
  return vec3(d.x * s, y, d.y * s);
}`;

/** `world(a)`: quanto (rad) o feixe já passou do azimute `a` na volta que revela o mundo; negativo = ainda não. */
export const WORLD = `
uniform float uWorld;
float world(float a) {
  if (uWorld < 0.0) return -1.0;
  return uSwept - uWorld - mod(a - uStart - uWorld, ${TAU.toFixed(6)});
}`;

export const EARTH_VS = (head: string, phosphor: string): string => `${head}${phosphor}${WORLD}
layout(location = 0) in vec3 aPos; /* longitude, raio no disco (0 = polo norte, 1 = polo sul), altura 0..1 */
uniform float uLon, uLift, uGlobe;
out vec3 vW, vBary;
out vec2 vLL;
out float vA, vH, vDepth;
void main() {
  float a = uLon - aPos.x;
  float k = clamp(world(a) / 1.3, 0.0, 1.0);
  float rise = 1.0 - pow(1.0 - k, 3.0) * cos(k * 5.0);
  vec3 p = wrap(vec2(sin(a), -cos(a)) * aPos.y, aPos.z * uLift * rise * mix(smoothstep(0.92, 0.62, aPos.y), 1.0, uGlobe));
  int id = gl_VertexID % 3;
  vBary = vec3(id == 0, id == 1, id == 2);
  vW = p;
  vLL = aPos.xy;
  vA = a;
  vH = aPos.z;
  gl_Position = uVP * vec4(p, 1.0);
  vDepth = gl_Position.w;
}`;

export const EARTH_FS = (frag: string, phosphor: string): string => `${frag}${phosphor}${WORLD}
in vec3 vW, vBary;
in vec2 vLL;
in float vA, vH, vDepth;
uniform vec2 uFog;
uniform vec3 uEye;
uniform float uGlobe, uMapOn;
uniform sampler2D uMap;
float every(float v, float step_, float w, float f) { return 1.0 - smoothstep(w * f, (w + 1.2) * f, abs(fract(v / step_ + 0.5) - 0.5) * step_); }
void main() {
  float seen = world(vA);
  if (seen < 0.0) discard;
  float front = mod(uSwept - (vA - uStart), ${TAU.toFixed(6)});
  /* a frente do feixe é um corte seco: o último pixel antes dele já clareia, senão a linha sai serrilhada */
  float lead = smoothstep(${TAU.toFixed(6)} - 1.6 * fwidth(vA), ${TAU.toFixed(6)}, front);
  /* no menu o feixe é mais discreto, para os textos por cima */
  float ph = mix(exp(-front * 0.58), 1.0, lead) * mix(1.0, 0.66, uGlobe);
  float r = vLL.y;
  /* mapa: costa em cima; embaixo, fronteira (esquerda) */
  float u = vLL.x / ${TAU.toFixed(6)} + 0.5;
  float v = clamp(r, 0.001, 0.999);
  float d = mix(-2.4, (texture(uMap, vec2(u, v * 0.66667)).r * 255.0 - 128.0) / 127.0 * 2.4, uMapOn);
  float frontier = texture(uMap, vec2(clamp(fract(u), 0.0008, 0.9992) * 0.5, 0.66667 + clamp(v, 0.002, 0.998) * 0.33333)).r * 1.2;
  float fd = max(fwidth(d), 0.02);
  float land = smoothstep(-0.6, 0.6, d / fd);
  /* normal da faceta, válida em qualquer ponto do caminho entre a mesa e a esfera */
  vec3 eye = normalize(uEye - vW);
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  n *= dot(n, eye) < 0.0 ? -1.0 : 1.0;
  float facing = max(dot(n, eye), 0.0);
  vec3 L = normalize(mix(vec3(-0.45, 0.75, -0.5), vec3(-0.62, 0.62, 0.55), uGlobe));
  float key = max(dot(n, L), 0.0);
  float a = uStart + uSwept;
  float rim = max(dot(n, normalize(vec3(sin(a), 0.35, -cos(a)))), 0.0);
  float hot = ph * ph;

  /* terra: o mesmo grafite facetado da mesa */
  vec3 soil = mix(vec3(0.070, 0.082, 0.092), vec3(0.215, 0.220, 0.215), sqrt(vH)) * (0.30 + 1.75 * key);
  /* no mapa plano a Antártida se espalha pela borda inteira: fica só insinuada */
  soil *= mix(1.0 - 0.75 * smoothstep(0.80, 0.92, r), 1.0, uGlobe);
  soil += BRASS * (hot * (0.05 + 0.30 * rim * rim + 0.12 * vH) + ph * 0.07 * rim);
  vec3 w = fwidth(vBary);
  vec3 e = smoothstep(vec3(0.0), w * 1.25, vBary);
  float edge = 1.0 - min(e.x, min(e.y, e.z));
  soil += mix(STEEL * 0.16, BRASS * 0.6, ph) * edge * (0.10 + 0.34 * hot);
  float lv = vH / 0.125;
  float level = 1.0 - smoothstep(0.0, 1.25, abs(fract(lv - 0.5) - 0.5) / max(fwidth(lv), 1e-4));
  soil += mix(STEEL * 0.42 + BRASS * 0.10, BRASS, ph * 0.9) * level * (0.24 + 0.55 * ph) * step(0.03, vH) * mix(smoothstep(0.92, 0.80, r), 1.0, uGlobe);
  soil += mix(STEEL * 0.5, BRASS * 0.75, ph) * smoothstep(0.30, 0.13, frontier) * (0.26 + 0.40 * ph) * smoothstep(0.0, 0.2, d);

  /* mar: azul-aço quase preto, com as linhas de costa das cartas antigas */
  vec3 sea = vec3(0.012, 0.026, 0.040) * (0.75 + 1.1 * key);
  sea += (STEEL * 0.05 + BRASS * 0.10 * ph) * ph;
  vec3 off = abs(vec3(d) + vec3(0.55, 1.15, 1.75)) / fd;
  float o1 = dot(1.0 - smoothstep(0.0, 1.2, off), vec3(0.55, 0.32, 0.18));
  sea += mix(STEEL * 0.7, BRASS * 0.8, ph) * o1 * (0.35 + 0.5 * ph) * smoothstep(0.35, 0.10, fd);
  vec3 c = mix(sea, soil, land);

  /* paralelos e meridianos: os círculos e raios da mesa, presos ao mapa */
  float fr = fwidth(r);
  float fl = fwidth(vLL.x);
  float grid = every(r, 0.25, 0.25, fr) * step(0.1, r) * step(r, 0.96) + every(vLL.x, ${(TAU / 12).toFixed(6)}, 0.2, fl) * step(0.06, r) * step(r, 0.96) * 0.6;
  float fine = every(r, 0.05, 0.0, fr) * 0.16 * (1.0 - uGlobe);
  fine += (every(r, ${(1 / 12).toFixed(6)}, 0.0, fr) + every(vLL.x, ${(TAU / 24).toFixed(6)}, 0.0, fl) * step(0.14, r) * step(r, 0.86)) * 0.22 * uGlobe;
  c += mix(STEEL * 0.36, BRASS * 0.95, ph) * (grid + fine) * (0.42 + 0.7 * ph) * mix(1.0, 0.62 - 0.30 * land, uGlobe);

  /* litoral aceso */
  float shore = 1.0 - smoothstep(0.35, 1.55, abs(d) / fd);
  c += mix(STEEL * 0.35 + BRASS * 0.42, BRASS * 1.25, ph) * shore * (0.55 + 0.75 * ph);
  c += BRASS * exp(-abs(d) * 3.2) * (0.030 + 0.16 * ph) * uMapOn;

  /* frente do feixe */
  c += BRASS * mix(exp(-front * r * 60.0) + 0.30 * exp(-front * 9.0), 1.3, lead) * mix(0.75, 0.42, uGlobe) * smoothstep(0.0, 0.05, r);

  /* volume da esfera: o lado da sombra escurece e o contorno pega uma luz fina */
  c *= mix(1.0, 0.34 + 0.80 * smoothstep(-0.35, 0.75, dot(normalize(vW), L)), uGlobe);
  c += (STEEL * 0.42 + BRASS * 0.10) * pow(1.0 - facing, 3.6) * uGlobe * (0.35 + 0.9 * smoothstep(-0.5, 0.8, dot(normalize(vW), L)));
  c *= clamp((uFog.y - vDepth) / (uFog.y - uFog.x), 0.16, 1.0);
  o = vec4(c, 1.0);
}`;

/** Capitais: um ponto que o feixe acende; o país do jogador tem um anel que pulsa. */
export const CITY_VS = (head: string, phosphor: string): string => `${head}${phosphor}${WORLD}
layout(location = 0) in vec3 aPos; /* longitude, raio no disco, 1 = país do jogador */
uniform float uLon, uScale;
uniform vec3 uEye;
out vec3 vL;
void main() {
  float a = uLon - aPos.x;
  vec3 p = wrap(vec2(sin(a), -cos(a)) * aPos.y, 0.008);
  float ph = exp(-mod(uSwept - (a - uStart), ${TAU.toFixed(6)}) * 0.9);
  float f = dot(normalize(wrap(vec2(sin(a), -cos(a)) * aPos.y, 1.0) - p), normalize(uEye - p));
  vL = vec3((0.42 + 1.1 * ph) * smoothstep(0.02, 0.25, f) * step(0.05, world(a)), ph, aPos.z);
  gl_Position = uVP * vec4(p, 1.0);
  gl_PointSize = uScale * mix(7.0 + 5.0 * ph, 34.0, aPos.z);
}`;
export const CITY_FS = (frag: string): string => `${frag}
in vec3 vL;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float dot_ = vL.z > 0.5 ? smoothstep(0.30, 0.16, d) : smoothstep(0.55, 0.30, d) + 0.35 * exp(-d * d * 5.0) * vL.y;
  float k = fract(uTime * 0.45);
  float ring = vL.z * (smoothstep(0.09, 0.0, abs(d - 0.28 - 0.62 * k)) * (1.0 - k) + 0.45 * smoothstep(0.07, 0.0, abs(d - 0.45)));
  o = vec4(mix(BRASS, vec3(1.0, 0.90, 0.62), 0.55) * (dot_ + ring) * vL.x * smoothstep(1.0, 0.85, d), 0.0);
}`;

/** Halo em volta do planeta: uma luz rasa, por trás de tudo. */
export const HALO_VS = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;
export const HALO_FS = (frag: string): string => `${frag}
uniform vec3 uDisc; /* centro e raio, em pixels do desenho */
uniform float uGlow;
void main() {
  vec2 q = (gl_FragCoord.xy - uDisc.xy) / uDisc.z;
  float d = length(q);
  if (d < 0.9) discard;
  float lit = 0.45 + 0.55 * dot(q / d, normalize(vec2(-0.7, 0.7)));
  o = vec4((STEEL * 0.30 * exp(-(d - 1.0) * 9.0) + (STEEL * 0.05 + BRASS * 0.018) * exp(-(d - 1.0) * 2.2)) * uGlow * lit, 0.0);
}`;

// ------------------------------------------------------------------ malha e mapa

const rnd = (x: number, y: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Malha facetada do mundo no disco (longitude, raio, altura), com triângulos de `step` graus; `height(u, v)` lê o relevo (0..1). */
export function buildEarth(step: number, height: (u: number, v: number) => number): Float32Array {
  const M = Math.round(180 / step);
  const rings: number[][][] = [];
  for (let j = 0; j <= M; j++) {
    const n = j === 0 ? 1 : Math.max(j > M * 0.6 ? 48 : 6, Math.round((360 * Math.sin((Math.PI * j) / M)) / (step * 1.12)));
    const ring: number[][] = [];
    for (let i = 0; i < n; i++) {
      const lon = ((i + (j & 1) * 0.5 + (rnd(i, j) - 0.5) * 0.5) / n - 0.5) * TAU;
      const r = j === 0 || j === M ? j / M : (j + (rnd(j + 40, i) - 0.5) * 0.5) / M;
      ring.push([lon, r, height((lon / TAU + 1.5) % 1, r)]);
    }
    // fecha a volta repetindo o primeiro ponto uma volta adiante: a longitude segue contínua no triângulo
    ring.push([ring[0]![0]! + TAU, ring[0]![1]!, ring[0]![2]!]);
    rings.push(ring);
  }
  const out: number[] = [];
  const push = (...t: number[][]) => t.forEach((p) => out.push(p[0]!, p[1]!, p[2]!));
  for (let j = 0; j < M; j++) {
    const [a, b] = [rings[j]!, rings[j + 1]!];
    let i = 0;
    let k = 0;
    while (i < a.length - 1 || k < b.length - 1) {
      const nextA = i < a.length - 1 ? a[i + 1]![0]! : Infinity;
      const nextB = k < b.length - 1 ? b[k + 1]![0]! : Infinity;
      if (nextB <= nextA) push(j === 0 ? [(b[k]![0]! + nextB) / 2, 0, a[0]![2]!] : a[i]!, b[k]!, b[++k]!);
      else if (j === 0) break;
      else push(a[i]!, b[k]!, a[++i]!);
    }
  }
  return new Float32Array(out);
}

export function buildCities(home: string | undefined): Float32Array {
  return new Float32Array(COUNTRY_GEO.flatMap((g) => [(g.capital.lon * Math.PI) / 180, (90 - g.capital.lat) / 180, g.id === home ? 1 : 0]));
}

/** Mapa pronto para a placa e a leitura do relevo (0..1) para a malha. */
export async function loadPlanetMap(): Promise<{ image: ImageBitmap; height: (u: number, v: number) => number }> {
  const res = await fetch(mapUrl);
  if (!res.ok) throw new Error(`mapa do planeta: HTTP ${res.status}`);
  const image = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' });
  const [W, H] = [512, 256];
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, image.width / 2, (image.height * 2) / 3, image.width / 2, image.height / 3, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;
  return { image, height: (u, v) => Math.max(0, px[(Math.min(H - 1, Math.floor(v * H)) * W + (Math.floor(u * W) % W)) * 4]! / 255 - 0.03) / 0.97 };
}
