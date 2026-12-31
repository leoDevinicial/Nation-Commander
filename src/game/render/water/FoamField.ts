import * as THREE from 'three';

/**
 * Mapa de espuma e agitação da superfície (14/12): uma textura vista de cima cobrindo o mapa inteiro (R = espuma,
 * G = água mexida, que entorta a normal do reflexo), redesenhada a cada quadro a partir de "carimbos" com posição,
 * deriva, idade e vida. A água lê a textura no ponto do mundo, então a esteira, o anel de uma explosão ou a espuma de
 * um submarino emergindo ficam presos à superfície, sobem e descem com ela e somem aos poucos.
 *
 * Os carimbos ficam num anel de tamanho fixo (sem criar objetos por quadro); o mais antigo dá lugar ao novo. A idade
 * é calculada no shader pelo relógio da água, então a CPU só escreve quando um carimbo nasce.
 */

export const enum StampKind {
  /** Mancha de espuma (esteira, casco, borrifo caindo). */
  Blob = 0,
  /** Anel que se abre do tamanho inicial ao final (ondulação de impacto). */
  Ring = 1,
  /** Fervura: espuma em células, sem contorno redondo (bolhas chegando à superfície). */
  Boil = 2,
}

export interface Stamp {
  x: number;
  z: number;
  /** Deriva inicial (u/s), freada com o tempo (a espuma da esteira se abre e para). */
  vx?: number;
  vz?: number;
  /** Atraso do nascimento (s). */
  delay?: number;
  life: number;
  /** Raio no nascimento e no fim (u). */
  r0: number;
  r1: number;
  /** Quanto de espuma (R) e de agitação (G), 0–1. */
  foam: number;
  rough: number;
  kind?: StampKind;
  /** Alongamento na direção da deriva (1 = redondo). */
  stretch?: number;
}

const vertexShader = /* glsl */ `
  attribute vec4 aA; // x, z, vx, vz
  attribute vec4 aB; // nascimento, vida, raio inicial, raio final
  attribute vec4 aC; // espuma, agitação, tipo, alongamento
  uniform float uTime;
  uniform vec2 uSize;
  varying vec2 vQ;
  varying float vFade;
  varying vec3 vC;
  varying float vSeed;
  void main() {
    float age = uTime - aB.x;
    float t = age / aB.y;
    if (age < 0.0 || t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    // deriva freada: anda rápido no começo e para (a espuma se espalha e assenta)
    vec2 drift = aA.zw * (1.0 - exp(-age * 0.9)) / 0.9;
    float r = mix(aB.z, aB.w, sqrt(t));
    float sp = length(aA.zw);
    vec2 fwd = sp > 1e-4 ? aA.zw / sp : vec2(1.0, 0.0);
    vec2 side = vec2(-fwd.y, fwd.x);
    vec2 q = position.xy;
    vec2 p = aA.xy + drift + (fwd * q.x * aC.w + side * q.y) * r;
    gl_Position = vec4(p / uSize * 2.0 - 1.0, 0.0, 1.0);
    vQ = q;
    // entra rápido e sai devagar
    vFade = min(1.0, age * 10.0) * pow(1.0 - t, 1.4);
    vC = aC.xyz;
    vSeed = fract(aB.x * 13.17 + aA.x * 0.37);
  }`;

const fragmentShader = /* glsl */ `
  varying vec2 vQ;
  varying float vFade;
  varying vec3 vC;
  varying float vSeed;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    float r = length(vQ);
    if (r > 1.0) discard;
    float m;
    vec2 np = vQ * 3.0 + vSeed * 17.0;
    if (vC.z > 1.5) {
      // fervura: células de bolhas
      m = smoothstep(0.35, 0.75, n2(vQ * 5.0 + vSeed * 9.0)) * (1.0 - smoothstep(0.5, 1.0, r));
    } else if (vC.z > 0.5) {
      // anel: faixa estreita perto da borda, partida pelo ruído
      float bq = (r - 0.86) / 0.09;
      float band = exp(-bq * bq);
      m = band * (0.55 + 0.45 * n2(np * 2.0));
    } else {
      m = (1.0 - smoothstep(0.25, 1.0, r)) * (0.45 + 0.55 * n2(np));
    }
    m *= vFade;
    gl_FragColor = vec4(vC.x * m, vC.y * m, 0.0, 1.0);
  }`;

export class FoamField {
  readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly mesh: THREE.Mesh;
  private readonly aA: THREE.InstancedBufferAttribute;
  private readonly aB: THREE.InstancedBufferAttribute;
  private readonly aC: THREE.InstancedBufferAttribute;
  private readonly material: THREE.ShaderMaterial;
  private next = 0;
  private dirtyFrom = Infinity;
  private dirtyTo = -1;
  /** Relógio em que o último carimbo termina de sumir. */
  private until = -Infinity;
  /** Relógio do mapa desenhado; null: precisa redesenhar. */
  private drawn: number | null = null;
  private readonly clearWas = new THREE.Color();
  /** Fração do orçamento em uso (o KGPS reduz: menos carimbos novos, os vivos seguem). */
  budget = 1;

  constructor(
    W: number,
    H: number,
    resolution: number,
    readonly capacity: number,
  ) {
    const aspect = W / H;
    const rw = aspect >= 1 ? resolution : Math.round(resolution * aspect);
    const rh = aspect >= 1 ? Math.round(resolution / aspect) : resolution;
    this.target = new THREE.WebGLRenderTarget(rw, rh, { depthBuffer: false, stencilBuffer: false, type: THREE.UnsignedByteType, generateMipmaps: false });
    this.target.texture.minFilter = THREE.LinearFilter;
    this.target.texture.magFilter = THREE.LinearFilter;
    const base = new THREE.InstancedBufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    base.setIndex([0, 1, 2, 0, 2, 3]);
    this.aA = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.aB = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4).fill(-1e6), 4);
    this.aC = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    for (let i = 0; i < capacity; i++) this.aB.setY(i, 1);
    for (const a of [this.aA, this.aB, this.aC]) a.setUsage(THREE.DynamicDrawUsage);
    base.setAttribute('aA', this.aA);
    base.setAttribute('aB', this.aB);
    base.setAttribute('aC', this.aC);
    base.instanceCount = capacity;
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSize: { value: new THREE.Vector2(W, H) } },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(base, this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  get texture(): THREE.Texture {
    return this.target.texture;
  }

  /** Novo carimbo no relógio `time`. Devolve false quando o orçamento do quadro recusou. */
  add(s: Stamp, time: number): boolean {
    if (this.budget < 1 && Math.random() > this.budget) return false;
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    this.aA.setXYZW(i, s.x, s.z, s.vx ?? 0, s.vz ?? 0);
    this.aB.setXYZW(i, time + (s.delay ?? 0), Math.max(0.05, s.life), s.r0, s.r1);
    this.aC.setXYZW(i, s.foam, s.rough, s.kind ?? StampKind.Blob, s.stretch ?? 1);
    // folga: a idade é conferida no shader, com metade das casas
    this.until = Math.max(this.until, time + (s.delay ?? 0) + Math.max(0.05, s.life) + 0.25);
    this.dirtyFrom = Math.min(this.dirtyFrom, i);
    this.dirtyTo = Math.max(this.dirtyTo, i);
    return true;
  }

  /** A placa perdeu a imagem: o mapa volta a ser desenhado mesmo sem espuma. */
  lost(): void {
    this.drawn = null;
  }

  /** Redesenha o mapa (um quadro): os carimbos envelhecem pelo relógio da água. Mar limpo e já desenhado limpo não gasta o passe. */
  render(renderer: THREE.WebGLRenderer, time: number): void {
    if (this.drawn !== null && this.dirtyTo < 0 && (time === this.drawn || (this.drawn > this.until && time > this.until))) return;
    this.drawn = time;
    if (this.dirtyTo >= 0) {
      for (const a of [this.aA, this.aB, this.aC]) {
        a.clearUpdateRanges();
        a.addUpdateRange(this.dirtyFrom * 4, (this.dirtyTo - this.dirtyFrom + 1) * 4);
        a.needsUpdate = true;
      }
      this.dirtyFrom = Infinity;
      this.dirtyTo = -1;
    }
    this.material.uniforms.uTime!.value = time;
    const prev = renderer.getRenderTarget();
    const prevClear = renderer.getClearColor(this.clearWas);
    const prevAlpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 1);
    // o `render` já limpa; limpar antes era um segundo passe
    if (!renderer.autoClear) renderer.clear(true, false, false);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(prev);
    renderer.setClearColor(prevClear, prevAlpha);
  }

  dispose(): void {
    this.target.dispose();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
