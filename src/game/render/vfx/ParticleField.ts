import * as THREE from 'three';
import { wind } from './wind.ts';

/**
 * Campo de partículas dos efeitos (VFX, 13/12). Um desenho instanciado para todas as partículas do mesmo tipo, sem
 * material por partícula (antes cada sprite de explosão criava e descartava o seu): `fire` é aditivo (chama, bola de
 * fogo, clarão, fagulha) e `smoke` é translúcido e iluminado (fumaça, poeira, destroço).
 *
 * Cada partícula tem posição, velocidade, arrasto, empuxo, quanto o vento a leva, tamanho que cresce numa curva,
 * cor que esfria de uma ponta à outra, entrada e saída suaves, giro e atraso (nasce invisível e aparece no seu
 * tempo: a sequência de uma explosão inteira sai de uma vez, sem temporizadores). Tudo por `dt`, igual em qualquer
 * taxa de quadros. O formato não é um círculo: o shader corrói a borda com ruído próprio de cada partícula.
 */

/** Uma partícula nova. Campos opcionais têm o padrão indicado. */
export interface Particle {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  /** Duração em segundos. */
  life: number;
  /** Atraso antes de aparecer (s). */
  delay?: number;
  /** Tamanho inicial e final. */
  s0: number;
  s1: number;
  /** Curva do crescimento: 1 linear; menor que 1 abre rápido e desacelera (padrão 0,45). */
  grow?: number;
  /** Arrasto (1/s; padrão 1). */
  drag?: number;
  /** Aceleração vertical (positivo sobe: ar quente; negativo cai: destroço). */
  lift?: number;
  /** Quanto o vento leva (0..1; padrão 0,6). */
  windK?: number;
  rot?: number;
  spin?: number;
  /** Cor no começo e no fim (0..1; o fogo usa como tinta da rampa de calor). */
  r: number;
  g: number;
  b: number;
  r1?: number;
  g1?: number;
  b1?: number;
  /** Opacidade máxima. */
  alpha: number;
  /** Fração da vida para acender (padrão 0,08). */
  fadeIn?: number;
  /** Expoente da saída: maior some mais cedo (padrão 1,3). */
  fadeOut?: number;
  /** Fogo: calor no começo e no fim (1 branco-amarelo, 0 brasa escura). Fumaça: brilho do fogo por baixo. */
  h0?: number;
  h1?: number;
  /** Fogo: alongamento vertical (1 = redondo). Fumaça: 1 = lasca dura (destroço) em vez de nuvem. */
  ext?: number;
}

// layout do estado na CPU (por partícula)
const X = 0,
  Y = 1,
  Z = 2,
  VX = 3,
  VY = 4,
  VZ = 5,
  AGE = 6,
  LIFE = 7,
  S0 = 8,
  S1 = 9,
  GROW = 10,
  DRAG = 11,
  LIFT = 12;
const WK = 13,
  ROT = 14,
  SPIN = 15,
  R0 = 16,
  G0 = 17,
  B0 = 18,
  R1 = 19,
  G1 = 20,
  B1 = 21,
  A = 22,
  FIN = 23,
  FOUT = 24;
const H0 = 25,
  H1 = 26,
  EXT = 27,
  SEED = 28;
const STRIDE = 29;

const noiseGlsl = /* glsl */ `
  float vHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vNoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(vHash(i), vHash(i + vec2(1.0, 0.0)), f.x), mix(vHash(i + vec2(0.0, 1.0)), vHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float vFbm(vec2 p) { return vNoise(p) * 0.55 + vNoise(p * 2.1 + 3.7) * 0.3 + vNoise(p * 4.3 - 1.3) * 0.15; }
`;

const vertex = /* glsl */ `
  attribute vec4 aP;  // posição e tamanho
  attribute vec4 aC;  // cor e opacidade
  attribute vec4 aM;  // giro, semente, calor/brilho, alongamento/dureza
  uniform float uStretch; // 1: o fogo usa aM.w como alongamento vertical
  varying vec2 vUv;
  varying vec4 vC;
  varying vec4 vM;
  varying float vGround;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vC = aC;
    vM = aM;
    vec4 mvPosition = viewMatrix * vec4(aP.xyz, 1.0);
    vec2 q = position.xy;
    if (uStretch > 0.5) q.y *= aM.w;
    float c = cos(aM.x), s = sin(aM.x);
    vec2 o = vec2(c * q.x - s * q.y, s * q.x + c * q.y) * aP.w;
    mvPosition.xy += o;
    // altura do vértice no mundo (eixos da câmera) e um puxão para a câmera: o quad não corta reto no chão
    float wy = aP.y + viewMatrix[1][0] * o.x + viewMatrix[1][1] * o.y;
    vGround = wy / max(0.05, aP.w * 0.45);
    if (uStretch < 0.5) mvPosition.z += aP.w * 0.35;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const fireFragment = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec4 vC;
  varying vec4 vM;
  #include <fog_pars_fragment>
  ${noiseGlsl}
  vec3 heatRamp(float h) {
    vec3 c = mix(vec3(0.16, 0.03, 0.01), vec3(0.72, 0.12, 0.02), smoothstep(0.05, 0.3, h));
    c = mix(c, vec3(1.0, 0.42, 0.07), smoothstep(0.28, 0.55, h));
    c = mix(c, vec3(1.0, 0.76, 0.32), smoothstep(0.55, 0.8, h));
    return mix(c, vec3(1.0, 0.96, 0.84), smoothstep(0.82, 1.0, h));
  }
  void main() {
    if (vC.a <= 0.001) discard;
    vec2 p = vUv - 0.5;
    float d = length(p) * 2.0;
    float seed = vM.y;
    // turbulência própria que sobe e gira: borda irregular, nunca um disco liso
    float n = vFbm(p * 3.2 + vec2(seed * 17.0, seed * 9.0 - uTime * 0.9));
    float n2 = vNoise(p * 7.0 + vec2(-seed * 5.0, uTime * 1.7));
    float heat = vM.z;
    // quanto mais fria, mais a borda se parte (a bola de fogo vira farrapos antes de sumir)
    float erode = mix(1.25, 0.55, heat);
    float edge = d + (n - 0.5) * erode + (n2 - 0.5) * 0.25;
    float a = 1.0 - smoothstep(0.38, 0.98, edge);
    if (a <= 0.004) discard;
    float h = heat * (1.18 - d * 0.75) * (0.7 + n * 0.6);
    vec3 col = heatRamp(clamp(h, 0.0, 1.0)) * vC.rgb;
    float alpha = a * vC.a;
    #ifdef USE_FOG
      float fogF = smoothstep(fogNear, fogFar, vFogDepth);
      alpha *= 1.0 - fogF * 0.85;
    #endif
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const smokeFragment = /* glsl */ `
  uniform float uTime;
  uniform float uDay;
  varying vec2 vUv;
  varying vec4 vC;
  varying vec4 vM;
  varying float vGround;
  #include <fog_pars_fragment>
  ${noiseGlsl}
  void main() {
    if (vC.a <= 0.001) discard;
    vec2 p = vUv - 0.5;
    float d = length(p) * 2.0;
    float seed = vM.y;
    float a;
    float n = vFbm(p * 2.4 + vec2(seed * 13.0 + uTime * 0.04, seed * 7.0 - uTime * 0.06));
    if (vM.w > 0.5) {
      // lasca: polígono irregular de bordas duras (o destroço low poly)
      float ang = atan(p.y, p.x) / 6.2831 + 0.5;
      float k = floor(ang * 6.0);
      float r = 0.62 + 0.32 * vHash(vec2(k, seed * 31.0));
      a = 1.0 - step(r, d);
    } else {
      // nuvem: borda corroída por ruído e miolo com rolos mais densos e mais ralos
      float n2 = vNoise(p * 6.0 + seed * 3.0 + uTime * 0.1);
      a = (1.0 - smoothstep(0.2, 1.0, d + (n - 0.5) * 0.95)) * (0.55 + 0.45 * n2);
      // rente ao chão a nuvem se dissolve em vez de cortar reto
      a *= smoothstep(-0.1, 1.0, vGround);
    }
    if (a <= 0.004) discard;
    // luz: alto mais claro que a base (o sol de cima), e o fogo acende a base por dentro
    float lit = mix(0.6, 1.12, clamp(vUv.y + (n - 0.5) * 0.5, 0.0, 1.0)) * uDay;
    vec3 col = vC.rgb * lit;
    col += vec3(1.0, 0.42, 0.1) * max(vM.z, 0.0) * (1.0 - vUv.y * 0.7) * (0.6 + n * 0.6);
    gl_FragColor = vec4(col, a * vC.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/**
 * Névoa d'água (13/12): borrifo fino e vapor de uma explosão no mar. Diferente da fumaça de propósito: clara e
 * azulada, rala (nunca opaca), com fiapos esticados em vez de rolos, sem o brilho do fogo por baixo e que se dissolve
 * rente à água. Escurece à noite como a fumaça (`uDay`).
 */
const mistFragment = /* glsl */ `
  uniform float uTime;
  uniform float uDay;
  varying vec2 vUv;
  varying vec4 vC;
  varying vec4 vM;
  varying float vGround;
  #include <fog_pars_fragment>
  ${noiseGlsl}
  void main() {
    if (vC.a <= 0.001) discard;
    vec2 p = vUv - 0.5;
    float seed = vM.y;
    // fiapos: ruído esticado na horizontal que corre devagar, sobre uma borda macia e larga
    vec2 q = vec2(p.x * 1.6, p.y * 3.4);
    float n = vFbm(q * 2.2 + vec2(seed * 11.0 + uTime * 0.12, seed * 5.0 - uTime * 0.05));
    float d = length(p) * 2.0;
    float a = (1.0 - smoothstep(0.15, 1.0, d + (n - 0.5) * 0.7)) * (0.35 + 0.65 * smoothstep(0.3, 0.75, n));
    a *= smoothstep(-0.2, 0.8, vGround);
    if (a <= 0.004) discard;
    // claro em cima, um pouco mais azul embaixo (a água por baixo)
    float lit = mix(0.82, 1.08, clamp(vUv.y + (n - 0.5) * 0.4, 0.0, 1.0));
    vec3 col = vC.rgb * lit * mix(0.32, 1.0, uDay) * mix(vec3(0.92, 0.97, 1.03), vec3(1.0), vUv.y);
    gl_FragColor = vec4(col, a * vC.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

export type FieldKind = 'fire' | 'smoke' | 'mist';

export class ParticleField {
  readonly mesh: THREE.Mesh;
  private readonly state: Float32Array;
  private readonly aP: THREE.InstancedBufferAttribute;
  private readonly aC: THREE.InstancedBufferAttribute;
  private readonly aM: THREE.InstancedBufferAttribute;
  private readonly geo: THREE.InstancedBufferGeometry;
  readonly material: THREE.ShaderMaterial;
  private n = 0;
  private seedNext = 0.137;

  constructor(
    readonly kind: FieldKind,
    readonly capacity: number,
  ) {
    this.state = new Float32Array(capacity * STRIDE);
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aP = attr();
    this.aC = attr();
    this.aM = attr();
    geo.setAttribute('aP', this.aP);
    geo.setAttribute('aC', this.aC);
    geo.setAttribute('aM', this.aM);
    geo.instanceCount = 0;
    this.geo = geo;
    const fire = kind === 'fire';
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uDay: { value: 1 }, uStretch: { value: fire ? 1 : 0 } }]),
      vertexShader: vertex,
      fragmentShader: fire ? fireFragment : kind === 'mist' ? mistFragment : smokeFragment,
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    // a fumaça antes do fogo: a chama aditiva brilha por cima da própria fumaça
    this.mesh.renderOrder = fire ? 7 : 6;
    this.mesh.name = `vfx-${kind}`;
  }

  /** Partículas vivas (inclusive as que ainda esperam o atraso). */
  get count(): number {
    return this.n;
  }

  get free(): number {
    return this.capacity - this.n;
  }

  /** Acrescenta uma partícula (sem lugar, a mais antiga cede o seu). */
  emit(p: Particle): void {
    let i = this.n;
    if (i >= this.capacity) {
      // cheio: troca a que está mais perto do fim
      let best = 0;
      let bestK = -1;
      for (let j = 0; j < this.n; j += 7) {
        const o = j * STRIDE;
        const k = this.state[o + AGE]! / this.state[o + LIFE]!;
        if (k > bestK) [bestK, best] = [k, j];
      }
      i = best;
    } else this.n++;
    const s = this.state;
    const o = i * STRIDE;
    s[o + X] = p.x;
    s[o + Y] = p.y;
    s[o + Z] = p.z;
    s[o + VX] = p.vx ?? 0;
    s[o + VY] = p.vy ?? 0;
    s[o + VZ] = p.vz ?? 0;
    s[o + AGE] = -(p.delay ?? 0);
    s[o + LIFE] = Math.max(0.02, p.life);
    s[o + S0] = p.s0;
    s[o + S1] = p.s1;
    s[o + GROW] = p.grow ?? 0.45;
    s[o + DRAG] = p.drag ?? 1;
    s[o + LIFT] = p.lift ?? 0;
    s[o + WK] = p.windK ?? 0.6;
    s[o + ROT] = p.rot ?? Math.random() * Math.PI * 2;
    s[o + SPIN] = p.spin ?? (Math.random() - 0.5) * 0.6;
    s[o + R0] = p.r;
    s[o + G0] = p.g;
    s[o + B0] = p.b;
    s[o + R1] = p.r1 ?? p.r;
    s[o + G1] = p.g1 ?? p.g;
    s[o + B1] = p.b1 ?? p.b;
    s[o + A] = p.alpha;
    s[o + FIN] = p.fadeIn ?? 0.08;
    s[o + FOUT] = p.fadeOut ?? 1.3;
    s[o + H0] = p.h0 ?? 0;
    s[o + H1] = p.h1 ?? p.h0 ?? 0;
    s[o + EXT] = p.ext ?? (this.kind === 'fire' ? 1 : 0);
    this.seedNext = (this.seedNext + 0.6180339) % 1;
    s[o + SEED] = this.seedNext;
  }

  /** Avança `dt` segundos e escreve os atributos do desenho. `time` anima o ruído das bordas. */
  /**
   * Golpe de ar (16/12): um desabamento ou explosão empurra para fora a fumaça e a poeira que já estão no ar, mais
   * perto mais forte, com um pouco de subida. Uma passada só pelo campo, na hora do evento.
   */
  impulse(x: number, y: number, z: number, radius: number, strength: number): void {
    const s = this.state;
    const r2 = radius * radius;
    for (let i = 0; i < this.n; i++) {
      const o = i * STRIDE;
      if (s[o + AGE]! < 0) continue;
      const dx = s[o + X]! - x;
      const dy = s[o + Y]! - y;
      const dz = s[o + Z]! - z;
      const d2 = dx * dx + dy * dy * 0.5 + dz * dz;
      if (d2 > r2) continue;
      const d = Math.sqrt(d2) || 0.001;
      const k = strength * (1 - d / radius) ** 2;
      s[o + VX] = s[o + VX]! + (dx / d) * k;
      s[o + VZ] = s[o + VZ]! + (dz / d) * k;
      s[o + VY] = s[o + VY]! + k * 0.35;
    }
  }

  update(dt: number, time: number): void {
    this.material.uniforms.uTime!.value = time;
    const s = this.state;
    const wx = wind.x * wind.speed * wind.gust;
    const wz = wind.z * wind.speed * wind.gust;
    const P = this.aP.array as Float32Array;
    const C = this.aC.array as Float32Array;
    const M = this.aM.array as Float32Array;
    let i = 0;
    while (i < this.n) {
      const o = i * STRIDE;
      let age = s[o + AGE]!;
      const life = s[o + LIFE]!;
      if (dt > 0) {
        age += dt;
        s[o + AGE] = age;
      }
      if (age >= life) {
        // morta: a última toma o lugar (o conjunto continua contíguo, um desenho só)
        this.n--;
        if (i !== this.n) s.copyWithin(o, this.n * STRIDE, this.n * STRIDE + STRIDE);
        continue;
      }
      const q = i * 4;
      if (age < 0) {
        C[q + 3] = 0;
        P[q + 3] = 0;
        i++;
        continue;
      }
      if (dt > 0) {
        const drag = Math.exp(-s[o + DRAG]! * dt);
        s[o + VX] = s[o + VX]! * drag;
        s[o + VY] = (s[o + VY]! + s[o + LIFT]! * dt) * drag;
        s[o + VZ] = s[o + VZ]! * drag;
        const wk = s[o + WK]!;
        s[o + X] = s[o + X]! + (s[o + VX]! + wx * wk) * dt;
        s[o + Y] = s[o + Y]! + s[o + VY]! * dt;
        s[o + Z] = s[o + Z]! + (s[o + VZ]! + wz * wk) * dt;
        s[o + ROT] = s[o + ROT]! + s[o + SPIN]! * dt;
        // destroço não atravessa o chão: assenta
        if (s[o + Y]! < 0.08 && s[o + LIFT]! < 0) {
          s[o + Y] = 0.08;
          s[o + VY] = 0;
          s[o + VX] = s[o + VX]! * 0.5;
          s[o + VZ] = s[o + VZ]! * 0.5;
          s[o + SPIN] = 0;
        }
      }
      const k = age / life;
      const g = 1 - Math.pow(1 - k, 1 / Math.max(0.05, s[o + GROW]!));
      const size = s[o + S0]! + (s[o + S1]! - s[o + S0]!) * g;
      const fin = s[o + FIN]!;
      const alpha = s[o + A]! * Math.min(1, k / Math.max(0.001, fin)) * Math.pow(1 - k, s[o + FOUT]!);
      P[q] = s[o + X]!;
      P[q + 1] = s[o + Y]!;
      P[q + 2] = s[o + Z]!;
      P[q + 3] = size;
      C[q] = s[o + R0]! + (s[o + R1]! - s[o + R0]!) * k;
      C[q + 1] = s[o + G0]! + (s[o + G1]! - s[o + G0]!) * k;
      C[q + 2] = s[o + B0]! + (s[o + B1]! - s[o + B0]!) * k;
      C[q + 3] = alpha;
      M[q] = s[o + ROT]!;
      M[q + 1] = s[o + SEED]!;
      M[q + 2] = s[o + H0]! + (s[o + H1]! - s[o + H0]!) * k;
      M[q + 3] = s[o + EXT]!;
      i++;
    }
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n > 0) {
      this.aP.needsUpdate = true;
      this.aC.needsUpdate = true;
      this.aM.needsUpdate = true;
      this.aP.addUpdateRange(0, this.n * 4);
      this.aC.addUpdateRange(0, this.n * 4);
      this.aM.addUpdateRange(0, this.n * 4);
    }
  }

  clear(): void {
    this.n = 0;
    this.geo.instanceCount = 0;
  }

  dispose(): void {
    this.geo.dispose();
    this.material.dispose();
    this.mesh.removeFromParent();
  }
}
