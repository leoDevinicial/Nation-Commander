/**
 * Modelo único da superfície do mar (14/12): as mesmas ondas servem ao shader da água (deslocamento dos vértices) e ao
 * jogo (flutuação dos navios, submarinos, borrifos). O GLSL é gerado daqui (`wavesGlsl`), então a onda desenhada e a
 * consultada nunca divergem: mudar um número aqui muda os dois.
 *
 * Coordenadas: mundo (x, z), y para cima; o nível médio do mar é `WATER.level`.
 */

/** Uma onda de Gerstner: direção no plano x-z, comprimento, amplitude e inclinação (Q, 0 = seno puro). */
export interface WaveDef {
  dir: [number, number];
  length: number;
  amp: number;
  steep: number;
}

/** Perturbação local (explosão, borrifo, submarino emergindo): anel que se abre e some, mais um domo no centro. */
export interface DisturbanceDef {
  /** Velocidade da frente do anel (u/s). */
  speed: number;
  /** Número de onda das cristas dentro do anel (rad/u). */
  k: number;
  /** Amortecimento no tempo (1/s). */
  damp: number;
  /** Largura do pacote de ondas no início (u); cresce com a idade. */
  width: number;
  /** Domo (+) ou cratera (−) central, relativo à amplitude, que cai mais rápido que o anel. */
  dome: number;
}

export const WATER = {
  /** Nível médio do mar no mundo (a malha da água fica aqui). */
  level: -0.25,
  /** Faixa de altura do solo codificada na textura que a água lê (`groundHeightTexture`, 8 bits). */
  ground: { min: -0.9, max: 1.1 },
  /** Gravidade na escala do mapa (9,81 m/s² com ~3 m por unidade); frequência w = sqrt(G k). */
  gravity: 3.27,
  /**
   * Ondas da malha: duas ondulações longas de mar aberto, duas médias e uma curta. Direções espalhadas e comprimentos
   * sem múltiplos simples (não formam grade nem repetição visível). A menor fica acima de 3× o espaçamento da malha
   * (0,5 u); o que é menor que isso vai só na normal do fragmento.
   */
  waves: [
    { dir: [1, 0.35], length: 9.3, amp: 0.045, steep: 0.35 },
    { dir: [0.62, -1], length: 6.7, amp: 0.03, steep: 0.4 },
    { dir: [1, 0.9], length: 4.1, amp: 0.024, steep: 0.5 },
    { dir: [-0.4, 1], length: 2.9, amp: 0.016, steep: 0.45 },
    { dir: [0.85, -0.55], length: 1.85, amp: 0.009, steep: 0.35 },
  ] as WaveDef[],
  /** Mar aberto: amplitude cresce longe da costa (distância normalizada de `shoreTexture`). */
  openSea: { near: 0.55, far: 1.25 },
  /** No raso as ondas morrem (profundidade até o solo, em u). */
  calm: { from: 0.03, to: 0.4 },
  /** Estado do mar pelo tempo: tempo bom, chuva e tempestade (multiplica as amplitudes; muda devagar). */
  sea: { clear: 0.85, rain: 1.15, storm: 1.75, follow: 0.08 },
  /** Perturbações locais simultâneas (uniformes do shader; a mais velha é substituída). */
  maxDisturbances: 16,
  disturbance: {
    small: { speed: 2.2, k: 5, damp: 1.6, width: 0.35, dome: 0.4 },
    medium: { speed: 2.8, k: 3.6, damp: 1.1, width: 0.55, dome: 0.6 },
    large: { speed: 3.4, k: 2.4, damp: 0.75, width: 0.9, dome: 0.8 },
    /** Explosão submersa: domo alto que sobe e assenta, anel lento. */
    underwater: { speed: 2.4, k: 2.8, damp: 0.9, width: 0.8, dome: 1.6 },
    /** Submarino emergindo: domo largo e sem anel forte. */
    surfacing: { speed: 1.4, k: 3, damp: 0.7, width: 1.1, dome: 1.2 },
  } satisfies Record<string, DisturbanceDef>,
} as const;

export type DisturbanceKind = keyof typeof WATER.disturbance;

/** Perturbação ativa (x, z, nascimento, amplitude) com os parâmetros do tipo. */
export interface Disturbance {
  x: number;
  z: number;
  t0: number;
  amp: number;
  def: DisturbanceDef;
}

/** Fatores do lugar: amplitude das ondas (0 no raso, maior em mar aberto) e o estado do mar. */
export interface WaveScale {
  /** Multiplicador das amplitudes neste ponto (calma do raso × mar aberto × estado do mar). */
  amp: number;
}

const TAU = Math.PI * 2;

interface Prepared {
  dx: number;
  dz: number;
  k: number;
  w: number;
  amp: number;
  q: number;
}
const PREP: Prepared[] = WATER.waves.map((wv) => {
  const n = Math.hypot(wv.dir[0], wv.dir[1]);
  const k = TAU / wv.length;
  return { dx: wv.dir[0] / n, dz: wv.dir[1] / n, k, w: Math.sqrt(WATER.gravity * k), amp: wv.amp, q: wv.steep };
});

/** Deslocamento de Gerstner do ponto da malha em repouso (x, z): soma em `out` (dx, dy, dz). */
export function gerstnerOffset(x: number, z: number, t: number, scale: number, out: { x: number; y: number; z: number }): void {
  out.x = 0;
  out.y = 0;
  out.z = 0;
  for (const p of PREP) {
    const f = p.k * (p.dx * x + p.dz * z) - p.w * t;
    const c = Math.cos(f);
    const a = p.amp * scale;
    out.x += p.q * a * p.dx * c;
    out.z += p.q * a * p.dz * c;
    out.y += a * Math.sin(f);
  }
}

/** Altura do pacote de uma perturbação na distância `d` e idade `age` (s). Mesma fórmula do GLSL (`disturbGlsl`). */
export function disturbanceHeight(d: number, age: number, amp: number, def: DisturbanceDef): number {
  if (age < 0) return 0;
  const env = amp * Math.exp(-age * def.damp);
  if (Math.abs(env) < 1e-5) return 0;
  const r = def.speed * age;
  const w = def.width + age * 0.35;
  const s = (d - r) / w;
  const ring = (Math.exp(-s * s) * Math.cos((d - r) * def.k)) / (1 + d * 0.25);
  const dw = def.width * 1.4;
  const dome = def.dome * Math.exp(-(d * d) / (dw * dw)) * Math.exp(-age * def.damp * 1.8) * Math.min(1, age * 6);
  return env * (ring + dome);
}

/**
 * Trecho GLSL das ondas, gerado das mesmas constantes. Usa `uniform float uSea` (estado do mar) e define
 * `void waterWaves(vec2 p, float scale, inout vec3 off, inout vec3 n)`.
 */
export function wavesGlsl(): string {
  const f = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
  const lines = PREP.map((p) => `    gerstner(vec2(${f(p.dx)}, ${f(p.dz)}), ${f(p.k)}, ${f(p.w)}, ${f(p.amp)} * scale, ${f(p.q)}, p, off, n);`);
  return /* glsl */ `
  void gerstner(vec2 d, float k, float w, float A, float Q, vec2 p, inout vec3 off, inout vec3 n) {
    float f = k * dot(d, p) - w * uTime;
    float c = cos(f);
    float s = sin(f);
    off.xz += Q * A * d * c;
    off.y += A * s;
    n.xz -= d * k * A * c;
    n.y -= Q * k * A * s;
  }
  void waterWaves(vec2 p, float scale, inout vec3 off, inout vec3 n) {
${lines.join('\n')}
  }`;
}

/** Trecho GLSL das perturbações locais (`uDist`: x, z, nascimento, amplitude; `uDistK`: velocidade, k, amortecimento, largura; `uDistD`: domo). */
export function disturbGlsl(): string {
  return /* glsl */ `
  uniform vec4 uDist[${WATER.maxDisturbances}];
  uniform vec4 uDistK[${WATER.maxDisturbances}];
  uniform float uDistD[${WATER.maxDisturbances}];
  float disturbH(vec2 p) {
    float h = 0.0;
    for (int i = 0; i < ${WATER.maxDisturbances}; i++) {
      vec4 e = uDist[i];
      float age = uTime - e.z;
      if (e.w == 0.0 || age < 0.0) continue;
      vec4 k = uDistK[i];
      float env = e.w * exp(-age * k.z);
      if (abs(env) < 1e-5) continue;
      float d = distance(p, e.xy);
      float r = k.x * age;
      float w = k.w + age * 0.35;
      float s = (d - r) / w;
      float ring = exp(-s * s) * cos((d - r) * k.y) / (1.0 + d * 0.25);
      float dw = k.w * 1.4;
      float dome = uDistD[i] * exp(-(d * d) / (dw * dw)) * exp(-age * k.z * 1.8) * min(1.0, age * 6.0);
      h += env * (ring + dome);
    }
    return h;
  }`;
}
