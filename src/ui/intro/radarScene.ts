import { CONTACTS, START_AZ, TAU, contactAt, sinceHit, swept } from './radarScore.ts';

/**
 * Mesa de radar da abertura (`docs/ABERTURA_RADAR.md`), em WebGL 2 direto: o three.js ainda está sendo baixado quando ela toca.
 * Relevo facetado como o do jogo, que sobe do chão quando o feixe passa pela primeira vez; o brilho é o do fósforo (apaga aos
 * poucos atrás do feixe). Tudo é função do tempo recebido em `render`, sem estado: quadro perdido não atrasa nada.
 */

const PHOSPHOR = `
uniform float uSwept, uStart;
/* x = brilho do fósforo (1 = o feixe acabou de passar), y = quanto o feixe já andou desde a primeira passagem */
vec2 phosphor(vec2 p) {
  float rel = mod(atan(p.x, -p.y) - uStart, ${TAU.toFixed(6)});
  float d = uSwept - rel;
  return d < 0.0 ? vec2(0.0) : vec2(exp(-mod(d, ${TAU.toFixed(6)}) * 0.58), d);
}`;

const HEAD = `#version 300 es
precision highp float;
uniform mat4 uVP;
uniform float uTime, uCurve, uGrid;
/* a mesa se curva como o planeta quando a abertura sai */
vec3 bend(vec3 p) { return vec3(p.x, p.y - uCurve * dot(p.xz, p.xz), p.z); }
`;

const FRAG = `#version 300 es
precision highp float;
uniform float uTime, uCurve, uGrid;
const vec3 BRASS = vec3(0.98, 0.72, 0.28);
const vec3 STEEL = vec3(0.30, 0.47, 0.60);
out vec4 o;
`;

const LAND_VS = `${HEAD}${PHOSPHOR}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aBary;
out vec3 vPos, vNormal, vBary;
out float vRise, vDepth;
void main() {
  float d = phosphor(aPos.xz).y;
  /* sobe com um pequeno excesso e assenta */
  float k = clamp(d / 1.5, 0.0, 1.0);
  float rise = 1.0 - pow(1.0 - k, 3.0) * cos(k * 5.0);
  /* antes da primeira passagem o relevo está no fundo, debaixo da água */
  vec3 p = vec3(aPos.x, mix(-0.05, aPos.y, rise), aPos.z);
  vPos = vec3(aPos.x, aPos.y, aPos.z);
  vNormal = normalize(mix(vec3(0.0, 1.0, 0.0), aNormal, clamp(rise, 0.0, 1.0)));
  vBary = aBary;
  vRise = clamp(d * 3.0, 0.0, 1.0);
  gl_Position = uVP * vec4(bend(p), 1.0);
  vDepth = gl_Position.w;
}`;

const LAND_FS = `${FRAG}${PHOSPHOR}
in vec3 vPos, vNormal, vBary;
in float vRise, vDepth;
uniform vec2 uFog;
void main() {
  vec2 ph = phosphor(vPos.xz);
  float r = length(vPos.xz);
  if (r > 0.985) discard;
  vec3 n = normalize(vNormal);
  /* luz fria de cima e a do feixe, rasante, vinda de onde ele está */
  float key = max(dot(n, normalize(vec3(-0.45, 0.75, -0.5))), 0.0);
  float a = uStart + uSwept;
  vec3 toBeam = normalize(vec3(sin(a), 0.35, -cos(a)) - vec3(vPos.x, 0.0, vPos.z) * 0.6);
  float rim = max(dot(n, toBeam), 0.0);
  float h = clamp(vPos.y / 0.24, 0.0, 1.0);
  vec3 base = mix(vec3(0.050, 0.072, 0.090), vec3(0.175, 0.205, 0.225), h);
  vec3 c = base * (0.18 + 1.9 * key * key);
  float hot = ph.x * ph.x;
  c += BRASS * (hot * (0.03 + 0.62 * rim * rim + 0.10 * h) + ph.x * 0.16 * rim);
  /* arestas das facetas e curvas de nível */
  vec3 w = fwidth(vBary);
  vec3 e = smoothstep(vec3(0.0), w * 1.25, vBary);
  float edge = 1.0 - min(e.x, min(e.y, e.z));
  c += mix(STEEL * 0.22, BRASS * 0.8, ph.x) * edge * (0.10 + 0.42 * hot);
  float lv = vPos.y / 0.03;
  float line = 1.0 - smoothstep(0.0, 1.3, abs(fract(lv - 0.5) - 0.5) / max(fwidth(lv), 1e-4));
  c += mix(STEEL * 0.55, BRASS, ph.x * 0.9) * line * (0.16 + 0.55 * ph.x) * step(0.012, vPos.y);
  /* linha da costa */
  c += mix(STEEL * 0.8, BRASS * 1.2, ph.x) * exp(-pow(vPos.y / max(fwidth(vPos.y) * 1.1, 0.0004), 2.0)) * (0.35 + 0.8 * ph.x);
  /* o que ainda não foi varrido é só um fantasma; debaixo da água escurece */
  c *= mix(0.12, 1.0, vRise) * (vPos.y < 0.0 ? exp(vPos.y * 26.0) : 1.0);
  c *= uGrid * smoothstep(0.985, 0.90, r) * clamp((uFog.y - vDepth) / (uFog.y - uFog.x), 0.16, 1.0);
  o = vec4(c, 1.0);
}`;

const TABLE_VS = `${HEAD}
layout(location = 0) in vec2 aPos;
uniform float uDrop;
out vec2 vP;
out float vDepth;
void main() {
  vP = aPos;
  gl_Position = uVP * vec4(bend(vec3(aPos.x, uDrop, aPos.y)), 1.0);
  vDepth = gl_Position.w;
}`;

const TABLE_FS = `${FRAG}${PHOSPHOR}
in vec2 vP;
in float vDepth;
uniform vec2 uFog;
uniform vec4 uHits[${CONTACTS.length}];
uniform sampler2D uDial;
uniform float uLayer;
float line(float v, float w) { float f = fwidth(v); return 1.0 - smoothstep(w * f, (w + 1.2) * f, abs(v)); }
/* f vem da grandeza contínua: a derivada do fract salta no meio de cada divisão e desenhava linhas falsas ali */
float every(float v, float step_, float w, float f) { return 1.0 - smoothstep(w * f, (w + 1.2) * f, abs(fract(v / step_ + 0.5) - 0.5) * step_); }
void main() {
  float r = length(vP);
  float az = atan(vP.x, -vP.y);
  float fr = fwidth(r);
  /* pela posição, não pelo ângulo, que salta de +180 para −180 bem na frente */
  float fa = (abs(dot(dFdx(vP), vec2(-vP.y, vP.x))) + abs(dot(dFdy(vP), vec2(-vP.y, vP.x)))) / max(r * r, 1e-4);
  float fog = clamp((uFog.y - vDepth) / (uFog.y - uFog.x), 0.10, 1.0);
  /* a escala abre do centro para fora */
  float open = smoothstep(0.0, 0.12, uGrid * 1.5 - r);
  if (uLayer > 0.5) {
    /* aro de baixo, girando devagar ao contrário: dá espessura à mesa */
    float a2 = az + uTime * 0.05;
    float t = every(a2, ${(TAU / 180).toFixed(6)}, 0.35, fa) * step(1.13, r) * step(r, 1.155);
    float seg = step(fract(a2 / ${(TAU / 6).toFixed(6)}), 0.72);
    float ring = (line(r - 1.17, 0.4) * 0.8 + line(r - 1.27, 0.2) * 0.35) * seg;
    float glow = exp(-pow((r - 1.02) * 9.0, 2.0)) * 0.05;
    o = vec4((BRASS * (t * 0.35 + ring * 0.5) + STEEL * glow) * open * fog, 0.0);
    return;
  }
  vec2 ph = phosphor(vP);
  float inside = 1.0 - smoothstep(0.985, 0.995, r);
  /* lâmina de água: escura, com o reflexo do feixe quebrado em ondas facetadas */
  vec2 q = vP * 15.0;
  vec2 id = floor(q + 0.5 * fract(q.yx * 0.5));
  float wave = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5);
  wave = 0.5 + 0.5 * sin(uTime * 1.6 + wave * 6.283);
  vec3 c = vec3(0.012, 0.026, 0.040) * (0.9 + 0.2 * wave) * inside;
  c += (STEEL * 0.05 + BRASS * 0.17 * ph.x) * ph.x * (0.8 + 0.25 * wave) * inside;
  /* escala: círculos, radiais e aro graduado */
  float rings = every(r, 0.25, 0.25, fr) * step(0.1, r) * step(r, 0.96);
  float fine = every(r, 0.05, 0.0, fr) * step(r, 0.96) * 0.16;
  float spokes = every(az, ${(TAU / 12).toFixed(6)}, 0.2, fa) * step(0.06, r) * step(r, 0.98) * 0.6;
  c += mix(STEEL * 0.36, BRASS * 0.95, ph.x) * (rings + fine + spokes) * (0.42 + 0.7 * ph.x) * inside;
  float rim = line(r - 0.99, 0.9) + line(r - 1.005, 0.2) * 0.5;
  float deg = every(az, ${(TAU / 360).toFixed(6)}, 0.15, fa) * step(1.012, r) * step(r, 1.024) * 0.35;
  deg += every(az, ${(TAU / 72).toFixed(6)}, 0.35, fa) * step(1.012, r) * step(r, 1.034) * 0.7;
  deg += every(az, ${(TAU / 12).toFixed(6)}, 0.9, fa) * step(1.012, r) * step(r, 1.046);
  c += BRASS * (rim * (0.45 + 0.9 * ph.x) + deg * (0.32 + ph.x));
  /* graus, deitados na mesa */
  float v = (1.105 - r) / 0.05;
  if (v > 0.0 && v < 1.0) c += BRASS * texture(uDial, vec2(az / ${TAU.toFixed(6)} + 0.5, v)).r * (0.42 + 0.9 * ph.x);
  /* frente do feixe na mesa */
  float front = mod(uStart + uSwept - az, ${TAU.toFixed(6)});
  float beam = exp(-front * r * 60.0) + 0.35 * exp(-front * 9.0) + exp((front - 6.283185) * r * 220.0);
  c += BRASS * beam * inside * step(0.0, uSwept - 0.001) * 0.75 * smoothstep(0.0, 0.08, uSwept);
  /* eco dos contatos: anel que se abre e a mira que fica */
  for (int i = 0; i < ${CONTACTS.length}; i++) {
    vec4 h = uHits[i];
    if (h.z > 90.0) continue;
    float d = length(vP - h.xy);
    float wide = 0.02 + 0.13 * (1.0 - exp(-h.z * 2.2));
    c += BRASS * line(d - wide, 0.8) * exp(-h.z * 2.4) * 1.3 * inside;
    c += BRASS * exp(-d * d * 1600.0) * (0.10 + 0.9 * exp(-h.z * 2.0)) * inside;
  }
  o = vec4(c * open * mix(fog, 1.0, 0.15), 0.62 * inside * open);
}`;

const BEAM_VS = `${HEAD}${PHOSPHOR}
layout(location = 0) in vec3 aPos; /* raio, altura 0..1, atraso */
out vec3 vB;
void main() {
  float a = uStart + uSwept - aPos.z * 0.34;
  vB = aPos;
  vec3 p = vec3(sin(a) * aPos.x, aPos.y * 0.46 * (0.35 + 0.65 * aPos.x), -cos(a) * aPos.x);
  gl_Position = uVP * vec4(bend(p), 1.0);
}`;
const BEAM_FS = `${FRAG}
in vec3 vB;
uniform float uSwept;
void main() {
  float up = pow(1.0 - vB.y, 2.2);
  float streak = 0.75 + 0.25 * sin(vB.x * 46.0 - uTime * 7.0) * sin(vB.x * 17.0 + uTime * 3.0);
  float lead = vB.z < 0.001 ? 0.40 : 0.075 * pow(1.0 - vB.z, 1.6);
  float core = vB.z < 0.001 ? exp(-vB.y * 26.0) * 0.8 : 0.0;
  o = vec4(BRASS * (up * lead * streak + core) * smoothstep(0.0, 0.10, vB.x) * smoothstep(0.985, 0.90, vB.x) * smoothstep(0.0, 0.5, uSwept) * uGrid, 0.0);
}`;

const FLAT_VS = `${HEAD}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;
out vec4 vC;
void main() { vC = aColor; gl_Position = uVP * vec4(bend(aPos), 1.0); }`;
const FLAT_FS = `${FRAG}in vec4 vC; void main() { o = vC; }`;

const DUST_VS = `${HEAD}${PHOSPHOR}
layout(location = 0) in vec4 aPos;
uniform float uScale;
out float vL;
void main() {
  vec3 p = aPos.xyz;
  p.x += 0.03 * sin(uTime * 0.31 + aPos.w * 40.0);
  p.y = fract(p.y + uTime * 0.012 * (0.4 + aPos.w)) * 0.75;
  float ph = phosphor(p.xz).x;
  gl_Position = uVP * vec4(bend(p), 1.0);
  gl_PointSize = uScale * (0.5 + 1.1 * aPos.w) / gl_Position.w;
  vL = (0.06 + 0.6 * ph) * (0.4 + 0.6 * aPos.w) * sin(3.1416 * p.y / 0.75) * smoothstep(0.5, 1.1, gl_Position.w) * uGrid;
}`;
const DUST_FS = `${FRAG}in float vL; void main() { float d = length(gl_PointCoord - 0.5); o = vec4(BRASS * vL * smoothstep(0.5, 0.1, d), 0.0); }`;

// ------------------------------------------------------------------ relevo

function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = x - ix;
  const v = y - iy;
  const s = (k: number) => k * k * (3 - 2 * k);
  const a = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * s(u);
  const b = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * s(u);
  return a + (b - a) * s(v);
}
/** Altura do terreno (0 = nível do mar): duas costas com serra e um estreito no meio, lugar nenhum do mundo real. */
export function landHeight(x: number, z: number): number {
  const wx = x + 0.12 * (noise(x * 3 + 9, z * 3) - 0.5);
  const wz = z + 0.12 * (noise(x * 3, z * 3 + 5) - 0.5);
  // o estreito desce da esquerda, ao fundo, para a direita, à frente
  const strait = Math.abs(wz - 0.75 * wx - 0.02 + 0.16 * Math.sin(wx * 4.2));
  const coast = strait * 0.62 - 0.2 - 0.13 * Math.min(1, Math.max(0, (z + 0.1) / 0.6)) + 0.42 * (noise(wx * 3.3 + 3, wz * 3.3 + 7) - 0.5) + 0.12 * (noise(wx * 9, wz * 9) - 0.5);
  if (coast <= 0) return Math.max(-0.05, coast * 0.35);
  const ridge = 1 - Math.abs(2 * noise(wx * 4.6 + 21, wz * 4.6 + 4) - 1);
  // serra alta no fundo; na frente, só morros, para não esconder a mesa
  const tall = 0.34 + 0.66 * Math.min(1, Math.max(0, (0.45 - z) / 0.7));
  const h = Math.min(1, coast * 7) * (0.03 + 0.27 * tall * ridge ** 2 * Math.min(1, coast * 3.6) + 0.045 * tall * noise(wx * 11, wz * 11));
  // os contatos no mar e a borda ficam livres
  return h * Math.min(1, (1.02 - Math.hypot(x, z)) * 5);
}

function buildLand(): Float32Array {
  const S = 0.036;
  const n = Math.ceil(1.05 / S);
  const at = (i: number, j: number): [number, number, number] => {
    const x = (i + (j & 1) * 0.5 + (hash(i, j) - 0.5) * 0.55) * S;
    const z = (j + (hash(j + 40, i) - 0.5) * 0.55) * S * 0.88;
    return [x, landHeight(x, z), z];
  };
  const out: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => {
    if (Math.max(a[1]!, b[1]!, c[1]!) < -0.03 || Math.min(Math.hypot(a[0]!, a[2]!), Math.hypot(b[0]!, b[2]!), Math.hypot(c[0]!, c[2]!)) > 0.99) return;
    const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
    const v = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
    let nx = u[1]! * v[2]! - u[2]! * v[1]!;
    let ny = u[2]! * v[0]! - u[0]! * v[2]!;
    let nz = u[0]! * v[1]! - u[1]! * v[0]!;
    const l = Math.hypot(nx, ny, nz) * (ny < 0 ? -1 : 1) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    [a, b, c].forEach((p, k) => out.push(p[0]!, p[1]!, p[2]!, nx, ny, nz, +(k === 0), +(k === 1), +(k === 2)));
  };
  const m = Math.ceil(n / 0.88);
  for (let j = -m; j < m; j++) {
    for (let i = -n - 1; i < n; i++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
      if (j & 1) {
        tri(a, b, d);
        tri(a, d, c);
      } else {
        tri(a, b, c);
        tri(b, d, c);
      }
    }
  }
  return new Float32Array(out);
}

/** Disco em malha polar (precisa de vértices para se curvar). */
function buildTable(radius: number): Float32Array {
  const out: number[] = [];
  const R = 14;
  const A = 72;
  const p = (i: number, k: number) => [Math.sin((k / A) * TAU) * (i / R) * radius, Math.cos((k / A) * TAU) * (i / R) * radius];
  for (let i = 0; i < R; i++) for (let k = 0; k < A; k++) out.push(...p(i, k), ...p(i + 1, k), ...p(i + 1, k + 1), ...p(i, k), ...p(i + 1, k + 1), ...p(i, k + 1));
  return new Float32Array(out);
}

const SLICES = 14;
function buildBeam(): Float32Array {
  const out: number[] = [];
  const R = 12;
  for (let s = SLICES - 1; s >= 0; s--) {
    const lag = s / SLICES;
    for (let i = 0; i < R; i++) {
      const [a, b] = [i / R, (i + 1) / R];
      out.push(a, 0, lag, b, 0, lag, b, 1, lag, a, 0, lag, b, 1, lag, a, 1, lag);
    }
  }
  return new Float32Array(out);
}

// ------------------------------------------------------------------ câmera

type Mat = Float32Array;
function viewProjection(eye: number[], target: number[], fovY: number, aspect: number, shiftX: number, shiftY: number): Mat {
  const norm = (v: number[]) => {
    const l = Math.hypot(...v) || 1;
    return v.map((k) => k / l);
  };
  const cross = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
  const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  const z = norm([eye[0]! - target[0]!, eye[1]! - target[1]!, eye[2]! - target[2]!]);
  const x = norm(cross([0, 1, 0], z));
  const y = cross(z, x);
  const f = 1 / Math.tan(fovY / 2);
  const [near, far] = [0.05, 14];
  const row = [
    [...x, -dot(x, eye)],
    [...y, -dot(y, eye)],
    [...z, -dot(z, eye)],
  ];
  const m = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const vz = row[2]![c]!;
    // deslocamento da lente: a mesa anda na tela sem mudar a perspectiva
    m[c * 4] = (f / aspect) * row[0]![c]! - shiftX * vz;
    m[c * 4 + 1] = f * row[1]![c]! - shiftY * vz;
    m[c * 4 + 2] = ((far + near) / (near - far)) * vz + (c === 3 ? (2 * far * near) / (near - far) : 0);
    m[c * 4 + 3] = -vz;
  }
  return m;
}

const FOV = 0.72;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (k: number) => 1 - (1 - clamp01(k)) ** 3;
const easeInOut = (k: number) => clamp01(k) ** 2 * (3 - 2 * clamp01(k));

/** Onde a mesa pousa na saída: centro e raio do globo do menu (px do CSS, a partir do meio da tela). */
export interface Landing {
  radiusPx: number;
  offsetX: number;
  offsetY: number;
}

export interface RadarFrame {
  /** etiquetas dos contatos na tela (px do CSS), na ordem de `CONTACTS`; `glow` 0 = some */
  tags: { x: number; y: number; glow: number }[];
  /** posição do feixe na largura da tela (0..1) quando ele passa pelo fundo; `null` = está na frente */
  beamX: number | null;
}

export class RadarScene {
  readonly canvas = document.createElement('canvas');
  private readonly gl: WebGL2RenderingContext;
  private readonly programs = new Map<string, { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }>();
  private readonly meshes = new Map<string, { vao: WebGLVertexArrayObject; buf: WebGLBuffer; count: number }>();
  private readonly dial: WebGLTexture;
  private width = 1;
  private height = 1;
  private ratio = 1;
  private lost = false;

  /** Lança um erro sem WebGL 2: quem chama fica com o fundo simples. */
  constructor(private readonly host: HTMLElement, private readonly maxRatio: number) {
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('sem WebGL 2');
    this.gl = gl;
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    this.canvas.addEventListener('webglcontextlost', () => (this.lost = true));
    this.program('land', LAND_VS, LAND_FS);
    this.program('table', TABLE_VS, TABLE_FS);
    this.program('beam', BEAM_VS, BEAM_FS);
    this.program('flat', FLAT_VS, FLAT_FS);
    this.program('dust', DUST_VS, DUST_FS);
    this.mesh('land', buildLand(), [3, 3, 3]);
    this.mesh('table', buildTable(1.3), [2]);
    this.mesh('beam', buildBeam(), [3]);
    this.mesh('flat', new Float32Array(0), [3, 4]);
    const dust = new Float32Array(260 * 4);
    for (let i = 0; i < 260; i++) {
      const a = hash(i, 1) * TAU;
      const r = Math.sqrt(hash(i, 2)) * 1.25;
      dust.set([Math.sin(a) * r, hash(i, 3), Math.cos(a) * r, hash(i, 4)], i * 4);
    }
    this.mesh('dust', dust, [4]);
    this.dial = gl.createTexture();
    this.drawDial();
    // a fonte dos números pode chegar depois do primeiro quadro
    void document.fonts?.load('500 40px "JetBrains Mono"').then(() => !this.lost && this.drawDial(), () => undefined);
    host.appendChild(this.canvas);
    this.resize();
  }

  /** Faixa com os graus de 30 em 30 (000 = fundo da mesa), enrolada no aro pelo shader. */
  private drawDial(): void {
    const { gl } = this;
    const c = document.createElement('canvas');
    c.width = 4096;
    c.height = 48;
    const g = c.getContext('2d')!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff';
    g.font = '500 40px "JetBrains Mono", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let d = 0; d < 360; d += 30) {
      const u = (d / 360 + 0.5) % 1;
      for (const x of u === 0 ? [0, c.width] : [u * c.width]) {
        g.save();
        g.translate(x, c.height / 2 + 1);
        // na metade da frente o número se vira para quem olha
        if (d > 90 && d < 270) g.rotate(Math.PI);
        g.fillText(String(d).padStart(3, '0'), 0, 1);
        g.restore();
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.dial);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private program(name: string, vs: string, fs: string): void {
    const { gl } = this;
    const p = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    this.programs.set(name, { p, u: new Map() });
  }

  private use(name: string): (u: string) => WebGLUniformLocation | null {
    const { gl } = this;
    const pr = this.programs.get(name)!;
    if (!pr.u.size && !gl.getProgramParameter(pr.p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`abertura (${name}): ${gl.getProgramInfoLog(pr.p) ?? ''}`);
    gl.useProgram(pr.p);
    return (u) => {
      if (!pr.u.has(u)) pr.u.set(u, gl.getUniformLocation(pr.p, u));
      return pr.u.get(u)!;
    };
  }

  private mesh(name: string, data: Float32Array, sizes: number[]): void {
    const { gl } = this;
    const vao = gl.createVertexArray();
    const buf = gl.createBuffer();
    const stride = sizes.reduce((a, b) => a + b, 0);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    let at = 0;
    sizes.forEach((n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, at * 4);
      at += n;
    });
    gl.bindVertexArray(null);
    this.meshes.set(name, { vao, buf, count: data.length / stride });
  }

  private draw(name: string, mode?: number): void {
    const m = this.meshes.get(name)!;
    this.gl.bindVertexArray(m.vao);
    this.gl.drawArrays(mode ?? this.gl.TRIANGLES, 0, m.count);
  }

  resize(): void {
    const r = this.host.getBoundingClientRect();
    this.width = Math.max(1, r.width);
    this.height = Math.max(1, r.height);
    this.ratio = Math.min(this.maxRatio, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.ratio);
    this.canvas.height = Math.round(this.height * this.ratio);
  }

  /** `t` = segundos desde o começo; `out` = 0..1 da saída, em que a mesa se curva e vai para o lugar do globo (`land`); `still` = sem movimento. */
  render(t: number, out: number, still: boolean, land: Landing): RadarFrame | null {
    if (this.lost) return null;
    const { gl } = this;
    const aspect = this.width / this.height;
    const e = still ? 1 : easeOut(t / 5.4);
    const x = still ? 0 : easeInOut(out * 1.45);
    // retrato: a mesa passa um pouco das laterais e fica mais de cima, para encher a altura
    const tall = clamp01((1.1 - aspect) / 0.5);
    const fit = Math.max(1, 0.98 / aspect);
    const pitch = mix(mix(0.15, 0.47, e) + 0.3 * tall, 1.12, x);
    const dist = mix(mix(1.8, 2.78, e) * fit, this.height / (2 * land.radiusPx * Math.tan(FOV / 2)), x);
    const yaw = still ? 0 : mix(-0.42, 0, e) + 0.018 * Math.sin(t * 0.7) + x * 0.25;
    const eye = [Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist];
    const vp = viewProjection(eye, [0, 0.03, 0], FOV, aspect, mix(0, (2 * land.offsetX) / this.width, x), mix(-0.01 - 0.1 * tall, (-2 * land.offsetY) / this.height, x));
    const curve = 0.5 * x;
    const grid = still ? 1 : easeOut((t - 0.05) / 1.6);
    const sweep = swept(t);
    const common = (name: string) => {
      const u = this.use(name);
      gl.uniformMatrix4fv(u('uVP'), false, vp);
      gl.uniform1f(u('uTime'), t);
      gl.uniform1f(u('uCurve'), curve);
      gl.uniform1f(u('uGrid'), grid);
      gl.uniform1f(u('uSwept'), sweep);
      gl.uniform1f(u('uStart'), START_AZ);
      gl.uniform2f(u('uFog'), dist - 0.7, dist + 1.9);
      return u;
    };

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    common('land');
    this.draw('land');

    // daqui em diante, cor já multiplicada: alfa 0 = só soma luz
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    const spots = CONTACTS.map((c) => ({ c, ...contactAt(c, t), age: sinceHit(c, t) }));
    const table = common('table');
    gl.bindTexture(gl.TEXTURE_2D, this.dial);
    gl.uniform4fv(table('uHits'), new Float32Array(spots.flatMap((s) => [s.x, s.z, Math.min(99, s.age), s.c.alt])));
    gl.uniform1f(table('uLayer'), 1);
    gl.uniform1f(table('uDrop'), -0.09);
    this.draw('table');
    gl.uniform1f(table('uLayer'), 0);
    gl.uniform1f(table('uDrop'), 0);
    this.draw('table');

    const flat = this.contacts(spots, eye);
    const fm = this.meshes.get('flat')!;
    gl.bindBuffer(gl.ARRAY_BUFFER, fm.buf);
    gl.bufferData(gl.ARRAY_BUFFER, flat, gl.DYNAMIC_DRAW);
    fm.count = flat.length / 7;
    common('flat');
    this.draw('flat');
    common('beam');
    this.draw('beam');
    const dust = common('dust');
    gl.uniform1f(dust('uScale'), 0.0085 * this.canvas.height);
    this.draw('dust', gl.POINTS);
    gl.bindVertexArray(null);

    const project = (px: number, py: number, pz: number) => {
      const y = py - curve * (px * px + pz * pz);
      const w = vp[3]! * px + vp[7]! * y + vp[11]! * pz + vp[15]!;
      return { x: ((vp[0]! * px + vp[4]! * y + vp[8]! * pz + vp[12]!) / w) * 0.5 + 0.5, y: 0.5 - ((vp[1]! * px + vp[5]! * y + vp[9]! * pz + vp[13]!) / w) * 0.5 };
    };
    const a = START_AZ + sweep;
    const far = Math.cos(a) > 0.1 && sweep > 0;
    return {
      tags: spots.map((s) => {
        const p = project(s.x, s.c.alt + 0.02, s.z);
        return { x: p.x * this.width, y: p.y * this.height, glow: s.age === Infinity ? 0 : Math.min(1, s.age * 5) * (0.28 + 0.72 * Math.exp(-s.age * 1.1)) * (1 - clamp01(out * 3)) };
      }),
      beamX: far ? project(Math.sin(a) * 0.9, 0.1, -Math.cos(a) * 0.9).x : null,
    };
  }

  /** Marcas dos contatos: dardo facetado (avião) ou casco (navio), haste até a mesa e rastro. */
  private contacts(spots: { c: (typeof CONTACTS)[number]; x: number; z: number; age: number }[], eye: number[]): Float32Array {
    const out: number[] = [];
    for (const { c, x, z, age } of spots) {
      if (age === Infinity) continue;
      const born = clamp01(age * 6);
      const lit = (0.3 + 1.1 * Math.exp(-age * 1.5)) * born;
      const [s, k] = [Math.sin(c.heading), -Math.cos(c.heading)];
      // frente (f), lado (r) e altura (h) no rumo do contato
      const at = (f: number, r: number, h: number) => [x + s * f - k * r, c.alt + h, z + k * f + s * r];
      const tri = (a: number[], b: number[], d: number[], l: number, al = 1) => {
        for (const p of [a, b, d]) out.push(p[0]!, p[1]!, p[2]!, 1.0 * l, 0.8 * l, 0.45 * l, al);
      };
      if (c.alt > 0) {
        const [nose, l, r, tail, top] = [at(0.04, 0, 0), at(-0.024, -0.03, 0), at(-0.024, 0.03, 0), at(-0.012, 0, 0), at(-0.014, 0, 0.011)];
        tri(nose, l, tail, lit * 0.45);
        tri(nose, r, tail, lit * 0.35);
        tri(nose, l, top, lit * 0.95);
        tri(nose, r, top, lit * 0.7);
      } else {
        const [bow, a, b, d, e, top] = [at(0.034, 0, 0.008), at(0.008, -0.008, 0.008), at(0.008, 0.008, 0.008), at(-0.03, -0.007, 0.008), at(-0.03, 0.007, 0.008), at(-0.006, 0, 0.026)];
        tri(bow, a, b, lit * 0.9);
        tri(a, d, e, lit * 0.6);
        tri(a, e, b, lit * 0.6);
        tri(a, top, d, lit);
        tri(b, top, e, lit * 0.7);
      }
      // faixas finas viradas para a câmera
      const strip = (p: number[], q: number[], w: number, lp: number, lq: number) => {
        const d = [q[0]! - p[0]!, q[1]! - p[1]!, q[2]! - p[2]!];
        const v = [eye[0]! - p[0]!, eye[1]! - p[1]!, eye[2]! - p[2]!];
        const n = [d[1]! * v[2]! - d[2]! * v[1]!, d[2]! * v[0]! - d[0]! * v[2]!, d[0]! * v[1]! - d[1]! * v[0]!];
        const l = w / (Math.hypot(...n) || 1);
        const side = (pt: number[], g: number) => [pt[0]! + n[0]! * l * g, pt[1]! + n[1]! * l * g, pt[2]! + n[2]! * l * g];
        for (const [pt, g, lum] of [[p, 1, lp], [p, -1, lp], [q, 1, lq], [q, 1, lq], [p, -1, lp], [q, -1, lq]] as const) out.push(...side(pt, g), 1.0 * lum, 0.74 * lum, 0.32 * lum, 0);
      };
      if (c.alt > 0) strip([x, 0, z], [x, c.alt, z], 0.0012, lit * 0.12, lit * 0.6);
      const len = c.alt > 0 ? 0.3 : 0.12;
      strip(at(-0.02, 0, 0), at(-len, 0, 0), 0.0022, lit * 0.55, 0);
    }
    return new Float32Array(out);
  }

  dispose(): void {
    this.lost = true;
    this.canvas.remove();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
