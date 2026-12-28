import * as THREE from 'three';
import { glowTexture, streakTexture } from './textures.ts';
import { WATER_FIRES, fireUniforms } from './Water.ts';
import { heatSources } from './vfx/heat.ts';
import { ParticleField } from './vfx/ParticleField.ts';
import { wind } from './vfx/wind.ts';

/**
 * Fogo (08/12, 1.8.8; refeito em 13/12 com o pacote de efeitos). Um prédio danificado pega fogo antes de cair (abaixo
 * de `FIRE_START` da vida), e as explosões deixam fogo para trás (`ignite`): a carcaça de um veículo, a ruína de um
 * prédio, os destroços de um avião, o chão.
 *
 * Cada fogo segue um preset (`FIRE_PRESETS`) com o seu jeito de queimar: quantos focos, se ficam no telhado ou
 * espalhados no chão, largura e altura das línguas, velocidade da tremulação, quanto o vento as deita, a cor (o óleo
 * do veículo queima mais vermelho e escuro), a fumaça (cor, quantidade, subida) e as brasas. Um fogo pequeno não é um
 * incêndio de prédio encolhido.
 *
 * Desenho:
 *  - chamas: quadros voltados para a câmera com shader de chama (ruído subindo, língua que se curva e se parte,
 *    núcleo branco-amarelo, borda laranja, ponta vermelha), deitadas pelo vento, todas num só desenho instanciado;
 *    cada foco vive no seu ritmo: cresce, baixa, quase apaga e volta (`irregular`);
 *  - fumaça: soltada aos poucos no campo de partículas comum, que o vento leva e o fogo ilumina por baixo (cada
 *    nuvem nasce, sobe, abre e some; nada se repete num laço fixo);
 *  - brilho e flare: halo aditivo que pulsa com a chama e um raio horizontal de lente, mais fortes à noite;
 *  - poça de luz no chão, brasas que sobem rodopiando, luz de verdade nos mais perto e reflexo na água;
 *  - ar quente sobre os mais perto da câmera (`vfx/heat.ts`).
 * Tudo isso é só visual: a vida do prédio vem da simulação.
 */

/** Fração da vida abaixo da qual o prédio pega fogo. */
export const FIRE_START = 0.6;

/** Força do incêndio (0 = nenhum, 1 = tomado pelas chamas) pela fração de vida do prédio. */
export function fireLevel(hpFraction: number): number {
  if (hpFraction >= FIRE_START || hpFraction <= 0) return 0;
  return Math.min(1, 0.18 + ((FIRE_START - hpFraction) / (FIRE_START - 0.1)) * 0.82);
}

/** Quantos focos de chama um incêndio de força `level` tem num prédio de lado `size`. */
export function fireSpots(level: number, size: number): number {
  if (level <= 0) return 0;
  const room = size > 3.2 ? 5 : size > 2 ? 4 : 3;
  return Math.max(1, Math.min(room, Math.ceil(level * room)));
}

export interface FireSite {
  id: number;
  x: number;
  z: number;
  /** Lado do prédio (ou da área que queima) no mundo. */
  size: number;
  /** Altura do telhado (fogos no chão: a altura das chamas sobre o chão). */
  height: number;
  /** Força desejada (ver `fireLevel`). */
  level: number;
  /** Preset (`FIRE_PRESETS`); sem ele, incêndio de prédio. */
  preset?: FirePresetName;
  /**
   * 16/12: pontos de apoio do fogo (relativos ao centro em x/z, altura absoluta), achados contra o modelo
   * (`vfx/fireAnchors.ts`). Lidos a cada quadro: quem os move (o desabamento) leva o fogo junto.
   */
  anchors?: readonly { x: number; y: number; z: number }[];
}

export type FireQuality = 'basic' | 'volumetric' | 'cinematic';

export interface FirePreset {
  /** Focos no máximo. */
  spots: number;
  /** Focos no chão, espalhados pela área (ruína, carcaça, chão) em vez de no telhado. */
  ground: boolean;
  /** Raio dos focos em fração do lado. */
  spread: number;
  /** Largura da língua por unidade de tamanho e razão altura/largura. */
  width: number;
  height: number;
  /** Velocidade da tremulação. */
  speed: number;
  /** Quanto o vento deita a chama. */
  lean: number;
  /** Força máxima do brilho da chama. */
  power: number;
  /** 0 chama comum; 1 vermelha e escura (óleo, borracha). */
  tint: number;
  /** Quanto cada foco oscila sozinho (0 firme; 1 morre e volta). */
  irregular: number;
  smoke: { rate: number; size: number; tone: number; rise: number; alpha: number; life: number; tint: readonly [number, number, number] };
  embers: number;
  glow: number;
}

export const FIRE_PRESETS = {
  /** Incêndio de prédio: focos no telhado, línguas altas, fuligem preta e densa. */
  building: {
    spots: 5,
    ground: false,
    spread: 0.34,
    width: 1,
    height: 1,
    speed: 1,
    lean: 0.35,
    power: 1,
    tint: 0,
    irregular: 0.35,
    smoke: { rate: 3.2, size: 1.2, tone: 0.09, rise: 1.6, alpha: 0.85, life: 7.5, tint: [0.95, 0.92, 0.9] },
    embers: 7,
    glow: 1,
  },
  /** Fogo pequeno e localizado (destroço de drone, faísca que pegou): uma ou duas línguas finas e rápidas. */
  small: {
    spots: 2,
    ground: true,
    spread: 0.25,
    width: 0.75,
    height: 1.25,
    speed: 1.45,
    lean: 0.55,
    power: 0.8,
    tint: 0.15,
    irregular: 0.55,
    smoke: { rate: 1.1, size: 0.5, tone: 0.22, rise: 1.1, alpha: 0.6, life: 4, tint: [0.95, 0.93, 0.9] },
    embers: 1.5,
    glow: 0.5,
  },
  /** Carcaça de veículo: línguas baixas e largas, vermelhas, tremulação rápida, fumaça preta de óleo. */
  vehicle: {
    spots: 3,
    ground: true,
    spread: 0.3,
    width: 1.05,
    height: 0.85,
    speed: 1.3,
    lean: 0.6,
    power: 0.9,
    tint: 0.75,
    irregular: 0.45,
    smoke: { rate: 3.6, size: 0.85, tone: 0.04, rise: 1.9, alpha: 0.9, life: 6.5, tint: [0.88, 0.88, 0.93] },
    embers: 2.5,
    glow: 0.75,
  },
  /** Ruína de prédio: focos baixos espalhados pelo entulho, que morrem e voltam; fumaça cinza-amarronzada. */
  ruin: {
    spots: 5,
    ground: true,
    spread: 0.45,
    width: 0.8,
    height: 0.9,
    speed: 0.85,
    lean: 0.5,
    power: 0.85,
    tint: 0.35,
    irregular: 0.75,
    smoke: { rate: 2.4, size: 1.1, tone: 0.2, rise: 1.3, alpha: 0.7, life: 8, tint: [1, 0.94, 0.86] },
    embers: 4,
    glow: 0.8,
  },
  /** Destroços de avião: uma língua forte e outras pequenas espalhadas, fumaça preta. */
  wreck: {
    spots: 4,
    ground: true,
    spread: 0.4,
    width: 0.95,
    height: 1,
    speed: 1.2,
    lean: 0.55,
    power: 0.95,
    tint: 0.55,
    irregular: 0.5,
    smoke: { rate: 3, size: 0.9, tone: 0.05, rise: 1.8, alpha: 0.85, life: 6.5, tint: [0.9, 0.9, 0.94] },
    embers: 3,
    glow: 0.8,
  },
  /** Chão queimando (depois de bombardeio ou míssil): muitas línguas baixas, fumaça clara e espalhada. */
  ground: {
    spots: 5,
    ground: true,
    spread: 0.5,
    width: 0.65,
    height: 0.95,
    speed: 1.1,
    lean: 0.7,
    power: 0.75,
    tint: 0.25,
    irregular: 0.8,
    smoke: { rate: 2, size: 1, tone: 0.32, rise: 1, alpha: 0.55, life: 7, tint: [1, 0.96, 0.9] },
    embers: 3,
    glow: 0.6,
  },
} satisfies Record<string, FirePreset>;

export type FirePresetName = keyof typeof FIRE_PRESETS;

const flameVertex = /* glsl */ `
  attribute vec4 aFlame;   // x, y, z da base e semente
  attribute vec3 aShape;   // largura, altura e força
  attribute vec3 aStyle;   // velocidade, deitar ao vento, cor (0 comum, 1 óleo)
  uniform float uTime;
  uniform vec2 uWind;
  varying vec2 vUv;
  varying float vSeed;
  varying float vPower;
  varying float vSpeed;
  varying float vTint;
  void main() {
    vUv = uv;
    vSeed = aFlame.w;
    vPower = aShape.z;
    vSpeed = aStyle.x;
    vTint = aStyle.z;
    // quadro voltado para a câmera: o lado é o da tela; o "para cima" fica entre o vertical do mundo e o da tela,
    // para a chama ter altura tanto na câmera baixa quanto na alta do RTS
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 up = normalize(vec3(0.0, 1.0, 0.0) * 0.55 + camUp * 0.45);
    float t = uTime * aStyle.x;
    // a chama "respira": altura e largura oscilam, cada uma no seu ritmo
    // frequências incomensuráveis: o ciclo nunca se repete à vista
    float breath = 1.0 + 0.1 * sin(t * (5.0 + aFlame.w * 3.0) + aFlame.w * 20.0) + 0.05 * sin(t * 11.3 + aFlame.w * 7.0) + 0.04 * sin(t * 2.71 + aFlame.w * 3.1);
    float hy = (position.y + 0.5);
    vec3 p = aFlame.xyz + right * (position.x * aShape.x) + up * (hy * aShape.y * breath);
    // o vento deita a ponta (a base fica no lugar) e a rajada balança
    float sway = 0.75 + 0.25 * sin(t * 1.7 + aFlame.w * 9.0);
    p.xz += uWind * aStyle.y * hy * hy * aShape.y * sway;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

const flameFragment = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  varying vec2 vUv;
  varying float vSeed;
  varying float vPower;
  varying float vSpeed;
  varying float vTint;
  float fHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float fNoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    float y = vUv.y;
    float x = (vUv.x - 0.5) * 2.0;
    float t = uTime * vSpeed + vSeed * 13.0;
    // turbulência subindo: três camadas de ruído em escalas e velocidades diferentes
    float n1 = fNoise(vec2(x * 2.2 + vSeed * 9.0, y * 2.6 - t * 2.6));
    float n2 = fNoise(vec2(x * 5.0 - vSeed * 4.0, y * 5.5 - t * 4.4));
    float n3 = fNoise(vec2(x * 9.0 + vSeed * 2.0, y * 10.0 - t * 6.3));
    float turb = n1 * 0.55 + n2 * 0.3 + n3 * 0.15;
    // a língua se curva mais no alto e se divide em duas de vez em quando
    x += (turb - 0.5) * 0.75 * y + sin(t * 1.7 + y * 3.0) * 0.08 * y;
    float split = smoothstep(0.35, 0.9, y) * smoothstep(0.55, 0.8, fNoise(vec2(vSeed * 5.0, t * 0.6)));
    x = mix(x, abs(x) * 1.6 - 0.35, split * 0.6);
    float width = mix(0.95, 0.12, pow(y, 1.35));
    float body = 1.0 - smoothstep(width * 0.5, width, abs(x));
    // a ponta se parte em pedaços que sobem e somem
    float top = 1.0 - smoothstep(0.3, 0.95, y + (turb - 0.5) * 0.6);
    // 16/12: raiz macia e irregular (a chama nasce do material, não de uma linha reta sobre o telhado)
    float base = smoothstep(0.0, 0.2, y + (n2 - 0.5) * 0.14 * (1.0 - abs(x)));
    float f = clamp(body * top * base, 0.0, 1.0);
    if (f < 0.01) discard;
    // calor: o corpo é laranja e amarelo (fuligem incandescente), branco só num miolo pequeno logo acima da raiz,
    // a raiz no centro um pouco menos acesa (gás ainda sem ar) e as pontas esfriando em vermelho escuro
    float heat = f * (1.02 - y * 0.8) * (1.0 - 0.5 * abs(x) / max(width, 0.05));
    heat *= 1.0 - vTint * 0.3;
    heat *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.18, y)) * (1.0 - abs(x));
    vec3 col = mix(vec3(0.55, 0.06, 0.01), vec3(1.0, 0.34, 0.03), smoothstep(0.08, 0.42, heat));
    col = mix(col, vec3(1.0, 0.62, 0.16), smoothstep(0.52, 0.84, heat));
    col = mix(col, vec3(1.0, 0.86, 0.55), smoothstep(0.9, 1.0, heat) * 0.8);
    // pontas: a fuligem esfria e escurece antes de virar fumaça
    float soot = smoothstep(0.55, 0.95, y + (n1 - 0.5) * 0.3);
    col = mix(col, vec3(0.28, 0.07, 0.02), soot * 0.65);
    // óleo: ponta mais escura e avermelhada, quase fuligem
    col = mix(col, col * vec3(0.95, 0.55, 0.35), vTint * smoothstep(0.4, 0.9, y));
    // o brilho muda de região para região (nunca uma massa uniforme acendendo junto)
    float region = 0.78 + 0.44 * fNoise(vec2(x * 1.7 + vSeed * 3.0, y * 1.9 - t * 1.3));
    // à noite a chama domina a cena (o bloom do Ultra+ espalha o excesso)
    float k = vPower * (0.9 + uNight * 0.35) * region;
    gl_FragColor = vec4(col * k, f * min(0.9, vPower * 1.2) * (1.0 - soot * 0.35));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const emberVertex = /* glsl */ `
  attribute float aLife;
  attribute float aSize;
  uniform float uPx;
  varying float vLife;
  void main() {
    vLife = aLife;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = uPx * aSize * (300.0 / max(1.0, -mv.z)) * (0.4 + 0.6 * (1.0 - aLife));
    gl_Position = projectionMatrix * mv;
  }`;

const emberFragment = /* glsl */ `
  uniform float uNight;
  varying float vLife;
  void main() {
    if (vLife <= 0.0 || vLife >= 1.0) discard;
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c) * 4.0;
    if (d > 1.0) discard;
    float a = (1.0 - d) * (1.0 - vLife) * min(1.0, vLife * 8.0);
    vec3 col = mix(vec3(1.0, 0.85, 0.45), vec3(1.0, 0.3, 0.05), vLife);
    gl_FragColor = vec4(col * (1.3 + uNight * 0.8), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

interface Spot {
  x: number;
  y: number;
  z: number;
  seed: number;
  /** Fração do incêndio em que este foco acende (os primeiros acendem antes). */
  from: number;
  /** Afastamento do foco em relação ao seu ponto de apoio (focos a mais que pontos). */
  jx: number;
  jz: number;
  /** Altura sobre o apoio (fogos no chão: sobre o monte, a carcaça ou o terreno). */
  lift: number;
}

interface Burn {
  site: FireSite;
  preset: FirePreset;
  /** Força atual (anda até a desejada; ao sumir o prédio, apaga em menos de 1 s). */
  level: number;
  gone: boolean;
  spots: Spot[];
  /** Próxima consulta do apoio (fogos no chão). */
  supportAt: number;
  group: THREE.Group;
  glow: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  flare: THREE.Sprite;
  flareMat: THREE.SpriteMaterial;
  pool: THREE.Mesh;
  poolMat: THREE.MeshBasicMaterial;
  smokeAcc: number;
  emberAcc: number;
  t: number;
}

/** Fogo passageiro (depois de uma explosão), que se apaga sozinho. */
interface Transient {
  site: FireSite;
  age: number;
  life: number;
}

const POOL_GEO = new THREE.PlaneGeometry(1, 1);

/** Força de um foco agora: o próprio ritmo dele (cresce, baixa, quase apaga e volta). */
export function spotPulse(seed: number, t: number, irregular: number): number {
  const a = Math.sin(t * (0.31 + seed * 0.4) + seed * 40) * 0.5 + Math.sin(t * (0.83 + seed * 0.3) + seed * 17) * 0.3 + Math.sin(t * 1.9 + seed * 7) * 0.2;
  return Math.max(0.12, 1 - irregular * 0.55 * (1 - a));
}

export class FireLayer {
  readonly group = new THREE.Group();

  setPixelScale(k: number): void {
    this.pixelScale.value = k;
  }

  private readonly burns = new Map<number, Burn>();
  private readonly transients: Transient[] = [];
  private transientId = -1;
  private readonly flames: THREE.InstancedMesh;
  private readonly flameAttr: { base: THREE.InstancedBufferAttribute; shape: THREE.InstancedBufferAttribute; style: THREE.InstancedBufferAttribute };
  private readonly flameMat: THREE.ShaderMaterial;
  /** Fagulhas em pixels: acompanham a resolução extra do celular. */
  private readonly pixelScale = { value: 1 };
  private readonly maxFlames: number;
  private readonly embers: THREE.Points;
  private readonly emberPos: Float32Array;
  private readonly emberVel: Float32Array;
  private readonly emberLife: Float32Array;
  private readonly emberRate: Float32Array;
  private readonly emberMat: THREE.ShaderMaterial;
  private emberNext = 0;
  private readonly lights: THREE.PointLight[] = [];
  /** Fumaça no campo comum dos efeitos (ou num próprio, se o fogo existir sozinho). */
  private readonly smokeField: ParticleField;
  private readonly ownSmoke: boolean;
  private readonly smokeK: number;
  /** Incêndios desenhados no máximo (os mais perto da câmera). */
  private readonly maxBurns: number;
  private time = 0;

  constructor(
    scene: THREE.Scene,
    private readonly quality: FireQuality,
    lightCount: number,
    smoke?: ParticleField,
  ) {
    this.group.name = 'fires';
    scene.add(this.group);
    this.maxBurns = quality === 'cinematic' ? 32 : quality === 'volumetric' ? 24 : 14;
    this.maxFlames = this.maxBurns * 6;
    this.smokeK = quality === 'cinematic' ? 1 : quality === 'volumetric' ? 0.75 : 0.45;
    this.ownSmoke = !smoke;
    this.smokeField = smoke ?? new ParticleField('smoke', 600);
    if (this.ownSmoke) this.group.add(this.smokeField.mesh);

    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    const base = new THREE.InstancedBufferAttribute(new Float32Array(this.maxFlames * 4), 4);
    const shape = new THREE.InstancedBufferAttribute(new Float32Array(this.maxFlames * 3), 3);
    const style = new THREE.InstancedBufferAttribute(new Float32Array(this.maxFlames * 3), 3);
    for (const a of [base, shape, style]) a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aFlame', base);
    geo.setAttribute('aShape', shape);
    geo.setAttribute('aStyle', style);
    this.flameAttr = { base, shape, style };
    this.flameMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uNight: { value: 0 }, uWind: { value: new THREE.Vector2() } },
      vertexShader: flameVertex,
      fragmentShader: flameFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.flames = new THREE.InstancedMesh(geo, this.flameMat, this.maxFlames);
    this.flames.count = 0;
    this.flames.frustumCulled = false;
    this.flames.renderOrder = 6;
    this.group.add(this.flames);

    const nEmbers = quality === 'cinematic' ? 360 : quality === 'volumetric' ? 200 : 90;
    this.emberPos = new Float32Array(nEmbers * 3);
    this.emberVel = new Float32Array(nEmbers * 3);
    this.emberLife = new Float32Array(nEmbers);
    this.emberRate = new Float32Array(nEmbers);
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(this.emberPos, 3).setUsage(THREE.DynamicDrawUsage));
    eg.setAttribute('aLife', new THREE.BufferAttribute(this.emberLife, 1).setUsage(THREE.DynamicDrawUsage));
    const sizes = new Float32Array(nEmbers);
    for (let i = 0; i < nEmbers; i++) sizes[i] = 0.06 + Math.random() * 0.08;
    eg.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.emberMat = new THREE.ShaderMaterial({
      uniforms: { uNight: this.flameMat.uniforms.uNight!, uPx: this.pixelScale },
      vertexShader: emberVertex,
      fragmentShader: emberFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.embers = new THREE.Points(eg, this.emberMat);
    this.embers.frustumCulled = false;
    this.embers.renderOrder = 7;
    this.group.add(this.embers);

    for (let i = 0; i < lightCount; i++) {
      const l = new THREE.PointLight('#ff8a3c', 0, 12, 2);
      l.castShadow = false;
      this.group.add(l);
      this.lights.push(l);
    }
  }

  /** Quantos incêndios estão acesos agora (para testes e o painel de desempenho). */
  get active(): number {
    let n = 0;
    for (const b of this.burns.values()) if (b.level > 0.01) n++;
    return n;
  }

  /**
   * Fogo que fica depois de uma explosão: queima `life` segundos numa área de lado `size` e apaga aos poucos (os
   * focos morrem um a um no último terço). Devolve o id do fogo.
   */
  ignite(x: number, z: number, preset: FirePresetName, life: number, size: number, height = 0): number {
    if (this.transients.length >= 40) this.transients.shift();
    const id = this.transientId--;
    this.transients.push({ site: { id, x, z, size, height, level: 0, preset }, age: 0, life });
    return id;
  }

  /** Fogos passageiros ainda acesos (testes). */
  get transientCount(): number {
    return this.transients.length;
  }

  private create(site: FireSite): Burn {
    const preset: FirePreset = FIRE_PRESETS[site.preset ?? 'building'];
    const group = new THREE.Group();
    group.position.set(site.x, 0, site.z);
    this.group.add(group);
    // focos fixos pelo id: o mesmo prédio queima sempre nos mesmos lugares
    let s = (Math.abs(site.id) * 2654435761) >>> 0;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const spots: Spot[] = [];
    for (let i = 0; i < preset.spots; i++) {
      const r = site.size * (i === 0 ? 0.05 : preset.spread * (0.5 + rnd() * 0.5));
      const a = rnd() * Math.PI * 2;
      const y = preset.ground ? site.height * (0.35 + rnd() * 0.65) + 0.05 : site.height * (i === 0 ? 0.97 : 0.82 + rnd() * 0.16);
      const jr = site.size * 0.09 * rnd();
      const ja = rnd() * Math.PI * 2;
      spots.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, seed: rnd(), from: i / preset.spots, jx: Math.cos(ja) * jr, jz: Math.sin(ja) * jr, lift: preset.ground ? (y - 0.05) * 0.25 : 0 });
    }
    const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: '#ff7a2a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const glow = new THREE.Sprite(glowMat);
    glow.renderOrder = 5;
    group.add(glow);
    const flareMat = new THREE.SpriteMaterial({ map: streakTexture(), color: '#ffb066', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const flare = new THREE.Sprite(flareMat);
    flare.renderOrder = 8;
    group.add(flare);
    const poolMat = new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#ff6a1e', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const pool = new THREE.Mesh(POOL_GEO, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.14;
    pool.renderOrder = 3;
    group.add(pool);
    return { site, preset, level: 0, gone: false, spots, group, glow, glowMat, flare, flareMat, pool, poolMat, smokeAcc: Math.random(), emberAcc: 0, t: Math.random() * 10, supportAt: 0 };
  }

  /**
   * Assenta os focos na superfície que existe agora (16/12): nos pontos achados contra o modelo, quando o prédio os
   * dá (e eles andam junto no desabamento), e, nos fogos no chão, sobre o apoio real (`support`: monte da ruína,
   * carcaça, terreno), consultado a cada 0,25 s. Nada fica preso a uma altura fixa.
   */
  private place(b: Burn): void {
    const an = b.site.anchors;
    if (an && an.length) {
      for (let i = 0; i < b.spots.length; i++) {
        const sp = b.spots[i]!;
        const a = an[i % an.length]!;
        const extra = i >= an.length;
        sp.x = a.x + (extra ? sp.jx : 0);
        sp.y = a.y;
        sp.z = a.z + (extra ? sp.jz : 0);
      }
      return;
    }
    if (!b.preset.ground || !this.support || this.time < b.supportAt) return;
    b.supportAt = this.time + 0.25;
    for (const sp of b.spots) sp.y = this.support(b.site.x + sp.x, b.site.z + sp.z) + sp.lift + 0.05;
  }

  /** Altura do apoio em (x, z) para os fogos no chão (o `GameRuntime` liga: ruínas, carcaças, terreno). */
  support: ((x: number, z: number) => number) | null = null;

  /** Força atual do incêndio `id` (0 se não queima): o desabamento continua o fogo do prédio. */
  levelOf(id: number): number {
    return this.burns.get(id)?.level ?? 0;
  }

  private remove(b: Burn): void {
    b.group.removeFromParent();
    b.glowMat.dispose();
    b.flareMat.dispose();
    b.poolMat.dispose();
    this.burns.delete(b.site.id);
  }

  private spawnEmber(x: number, y: number, z: number, power: number): void {
    const n = this.emberLife.length;
    const i = this.emberNext;
    this.emberNext = (i + 1) % n;
    this.emberPos[i * 3] = x + (Math.random() - 0.5) * 0.4;
    this.emberPos[i * 3 + 1] = y;
    this.emberPos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
    this.emberVel[i * 3] = (Math.random() - 0.5) * 0.8;
    this.emberVel[i * 3 + 1] = 1.2 + Math.random() * 1.8 * (0.6 + power * 0.6);
    this.emberVel[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
    this.emberLife[i] = 0.001;
    this.emberRate[i] = 1 / (1.4 + Math.random() * 1.6);
  }

  /** Força dos fogos passageiros pela idade: acende em ~1 s, queima e apaga no último terço. */
  private stepTransients(dt: number): void {
    for (let i = this.transients.length - 1; i >= 0; i--) {
      const tr = this.transients[i]!;
      tr.age += dt;
      const k = tr.age / tr.life;
      if (k >= 1) {
        this.transients.splice(i, 1);
        continue;
      }
      tr.site.level = Math.min(1, tr.age * 1.2) * (k < 0.65 ? 1 : Math.max(0, (1 - k) / 0.35)) * 0.95;
    }
  }

  /**
   * Um quadro: `sites` são os prédios visíveis com fogo (força desejada > 0). Incêndios que sumiram da lista apagam
   * sozinhos. `night` (0..1) reforça brilho, flare, luz e reflexo; `camera` escolhe quais ganham luz e reflexo.
   */
  update(dt: number, sites: readonly FireSite[], camera: THREE.Camera, night: number, paused = false): void {
    const step = paused ? 0 : dt;
    this.time += step;
    const t = this.time;
    this.flameMat.uniforms.uTime!.value = t;
    this.flameMat.uniforms.uNight!.value = night;
    const wv = wind.speed * wind.gust;
    this.flameMat.uniforms.uWind!.value.set(wind.x * wv * 0.42, wind.z * wv * 0.42);
    this.stepTransients(step);
    const seen = new Set<number>();
    const visit = (site: FireSite) => {
      seen.add(site.id);
      let b = this.burns.get(site.id);
      if (!b) {
        if (this.burns.size >= this.maxBurns * 2) return;
        b = this.create(site);
        this.burns.set(site.id, b);
      }
      b.site = site;
      b.gone = false;
      this.place(b);
    };
    for (const site of sites) visit(site);
    for (const tr of this.transients) if (tr.site.level > 0) visit(tr.site);
    for (const b of this.burns.values()) if (!seen.has(b.site.id)) b.gone = true;

    // os mais perto da câmera são desenhados (e, desses, os mais perto ganham luz e reflexo)
    const cam = camera.position;
    const order = [...this.burns.values()].sort((a, b) => (a.site.x - cam.x) ** 2 + (a.site.z - cam.z) ** 2 - ((b.site.x - cam.x) ** 2 + (b.site.z - cam.z) ** 2));
    let flames = 0;
    let water = 0;
    let light = 0;
    let heat = 0;
    const base = this.flameAttr.base.array as Float32Array;
    const shape = this.flameAttr.shape.array as Float32Array;
    const style = this.flameAttr.style.array as Float32Array;
    const nightK = 0.38 + 0.62 * night;
    for (let k = 0; k < order.length; k++) {
      const b = order[k]!;
      const want = b.gone ? 0 : b.site.level;
      // acende em ~2 s, cresce com o dano e, sem o prédio, apaga rápido
      const rate = b.gone ? 2.5 : want > b.level ? 0.6 : 0.3;
      b.level += (want - b.level) * Math.min(1, dt * rate * 3);
      if (b.gone && b.level < 0.02) {
        this.remove(b);
        continue;
      }
      const shown = k < this.maxBurns && b.level > 0.01;
      b.group.visible = shown;
      if (!shown) continue;
      b.t += step;
      const { site, preset } = b;
      const lv = b.level;
      const size = site.size;
      // escala do efeito: cresce com a área só até um teto (um QG de 6 unidades não pede chamas de 7)
      const vs = Math.min(size, 3);
      // tremulação comum ao fogo: o brilho, a luz e o reflexo pulsam juntos
      const sp0 = preset.speed;
      const flick = 0.82 + 0.1 * Math.sin(b.t * 9.1 * sp0) + 0.06 * Math.sin(b.t * 15.7 * sp0 + 1.3) + 0.05 * Math.sin(b.t * 23.3 * sp0 + 2.1);
      const spotsOn = Math.min(preset.spots, preset.ground ? Math.max(1, Math.ceil(lv * preset.spots)) : fireSpots(lv, size));
      let topY = 0;
      let liveSum = 0;
      for (let i = 0; i < spotsOn && flames < this.maxFlames; i++) {
        const sp = b.spots[i]!;
        // cada foco cresce do zero quando acende e tem o seu ritmo próprio
        const own = Math.min(1, (lv - sp.from * 0.6) * 2.5 + 0.35) * spotPulse(sp.seed, b.t, preset.irregular);
        liveSum += own;
        const w = vs * (0.16 + lv * 0.2) * (i === 0 ? 1.15 : 0.85) * own * preset.width;
        const h = w * (1.6 + lv * 0.45) * preset.height * (0.9 + 0.2 * sp.seed);
        topY = Math.max(topY, sp.y + h);
        const power = Math.min(1, 0.55 + lv * 0.6) * Math.min(1, own * 1.3) * preset.power;
        const put = (dx: number, dz: number, ww: number, hh: number, pw: number, seed: number) => {
          base[flames * 4] = site.x + sp.x + dx;
          // a raiz macia começa rente à superfície (antes 8% para dentro: o telhado cortava a chama numa reta)
          base[flames * 4 + 1] = sp.y - hh * 0.02;
          base[flames * 4 + 2] = site.z + sp.z + dz;
          base[flames * 4 + 3] = seed;
          shape[flames * 3] = ww;
          shape[flames * 3 + 1] = hh;
          shape[flames * 3 + 2] = pw;
          style[flames * 3] = sp0 * (0.85 + seed * 0.3);
          style[flames * 3 + 1] = preset.lean;
          style[flames * 3 + 2] = preset.tint;
          flames++;
        };
        put(0, 0, w, h, power, sp.seed);
        // segunda língua, menor e defasada, nos focos fortes: a chama tem volume e nunca é igual de dois lados
        if ((i === 0 && lv > 0.5) || (preset.ground && own > 0.7 && i < 2))
          if (flames < this.maxFlames) put(w * 0.22, -w * 0.14, w * 0.75, h * (0.8 + sp.seed * 0.5), power * 0.8, (sp.seed + 0.37) % 1);
        // brasas
        if (!paused) {
          b.emberAcc += dt * preset.embers * (0.3 + lv) * own * (this.quality === 'basic' ? 0.5 : 1) * 0.5;
          while (b.emberAcc > 1) {
            b.emberAcc -= 1;
            this.spawnEmber(site.x + sp.x, sp.y + h * 0.4, site.z + sp.z, lv);
          }
        }
      }
      const center = b.spots[0]!;
      const cy = center.y + vs * 0.25 * (0.6 + lv);
      const live = Math.min(1, liveSum / Math.max(1, spotsOn) + 0.2);
      const glowK = preset.glow * live;
      // halo: grande e macio, pulsa com a chama
      b.glow.position.set(center.x, cy, center.z);
      b.glow.scale.setScalar(vs * (1.1 + lv * 1.1) * (0.92 + flick * 0.1) * (0.6 + preset.glow * 0.4));
      b.glowMat.opacity = Math.min(1, lv * 0.55 * flick * nightK * 1.3 * glowK);
      // flare de lente: raio horizontal na tela, discreto de dia e marcante à noite
      b.flare.position.set(center.x, cy, center.z);
      b.flare.scale.set(vs * (2.2 + lv * 2.6) * (0.9 + flick * 0.15), vs * 0.26 * (0.7 + lv * 0.6), 1);
      b.flareMat.opacity = Math.min(1, lv * flick * (0.14 + night * 0.5) * glowK);
      // luz do fogo no chão em volta
      b.pool.scale.setScalar(size * 0.6 + vs * (1.6 + lv * 1.8));
      b.poolMat.opacity = Math.min(1, lv * flick * (0.06 + night * 0.46) * glowK);
      this.emitSmoke(b, dt, paused, topY, vs);
      // ar quente: só os mais perto
      if (heat < 4 && lv > 0.25) {
        heatSources.push({ x: site.x + center.x, y: topY + vs * 0.4, z: site.z + center.z, radius: vs * (0.55 + lv * 0.5), strength: lv * 0.75 * live });
        heat++;
      }
      // reflexo na água e luz de verdade: só os mais perto
      if (water < WATER_FIRES) {
        const v = fireUniforms.uFires.value[water]!;
        v.set(site.x + center.x, Math.max(cy, 0.6), site.z + center.z, lv * flick * (0.35 + night * 1.15) * (0.6 + vs * 0.2) * glowK);
        water++;
      }
      if (light < this.lights.length) {
        const l = this.lights[light]!;
        l.position.set(site.x + center.x, cy + 0.4, site.z + center.z);
        l.distance = vs * 4 + 8;
        l.intensity = lv * flick * (14 + vs * 6) * (0.3 + night * 1.5) * glowK;
        light++;
      }
    }
    for (let i = light; i < this.lights.length; i++) this.lights[i]!.intensity = 0;
    fireUniforms.uFireCount.value = water;
    this.flames.count = flames;
    this.flameAttr.base.needsUpdate = true;
    this.flameAttr.shape.needsUpdate = true;
    this.flameAttr.style.needsUpdate = true;
    this.updateEmbers(step);
    if (this.ownSmoke) this.smokeField.update(step, t);
  }

  /**
   * Fumaça: nuvens soltas aos poucos de um foco aceso (o mais forte solta mais), que sobem, abrem, clareiam e são
   * levadas pelo vento. A base sai acesa pelo fogo.
   */
  private emitSmoke(b: Burn, dt: number, paused: boolean, topY: number, vs: number): void {
    if (paused) return;
    const sm = b.preset.smoke;
    const lv = b.level;
    b.smokeAcc += dt * sm.rate * (0.35 + lv * 0.8) * this.smokeK * (0.6 + vs * 0.25);
    const spots = Math.max(1, Math.min(b.preset.spots, Math.ceil(lv * b.preset.spots)));
    while (b.smokeAcc > 1) {
      b.smokeAcc -= 1;
      const sp = b.spots[Math.floor(Math.random() * spots)]!;
      const size = sm.size * (0.5 + vs * 0.3) * (0.6 + lv * 0.4) * (0.75 + Math.random() * 0.5);
      const tone = sm.tone * (0.8 + Math.random() * 0.4);
      const end = Math.min(0.62, tone + 0.28 + Math.random() * 0.1);
      const [tr, tg, tb] = sm.tint;
      this.smokeField.emit({
        x: b.site.x + sp.x + (Math.random() - 0.5) * 0.3 * vs,
        y: Math.max(topY * 0.85, sp.y + vs * 0.3),
        z: b.site.z + sp.z + (Math.random() - 0.5) * 0.3 * vs,
        vx: (Math.random() - 0.5) * 0.3,
        vy: sm.rise * (0.6 + lv * 0.6) * (0.8 + Math.random() * 0.4),
        vz: (Math.random() - 0.5) * 0.3,
        life: sm.life * (0.75 + Math.random() * 0.5) * (0.7 + lv * 0.3),
        s0: size * 0.6,
        s1: size * (2.4 + lv * 0.9),
        grow: 0.6,
        drag: 0.35,
        lift: 0.12,
        windK: 0.95,
        r: tr * tone,
        g: tg * tone,
        b: tb * tone,
        r1: tr * end,
        g1: tg * end,
        b1: tb * end,
        alpha: sm.alpha * Math.min(1, lv * 1.6),
        fadeIn: 0.12,
        fadeOut: 1.25,
        // o fogo acende só a base da nuvem nova (some no primeiro terço da vida)
        h0: 0.32 * b.preset.glow,
        h1: -0.64 * b.preset.glow,
        spin: (Math.random() - 0.5) * 0.3,
      });
    }
  }

  private updateEmbers(dt: number): void {
    const n = this.emberLife.length;
    const wv = wind.speed * wind.gust;
    const wx = wind.x * wv;
    const wz = wind.z * wv;
    for (let i = 0; i < n; i++) {
      const life = this.emberLife[i]!;
      if (life <= 0 || life >= 1) continue;
      const nl = life + dt * this.emberRate[i]!;
      this.emberLife[i] = nl >= 1 ? 0 : nl;
      const j = i * 3;
      // sobem com o calor, são levadas pelo vento e rodopiam
      this.emberVel[j] = this.emberVel[j]! + (wx * 0.9 - this.emberVel[j]! * 0.3) * dt + Math.sin(nl * 20 + i) * dt * 2;
      this.emberVel[j + 2] = this.emberVel[j + 2]! + (wz * 0.9 - this.emberVel[j + 2]! * 0.3) * dt + Math.cos(nl * 17 + i) * dt * 2;
      this.emberVel[j + 1] = this.emberVel[j + 1]! * (1 - dt * 0.4);
      this.emberPos[j] = this.emberPos[j]! + this.emberVel[j]! * dt;
      this.emberPos[j + 1] = this.emberPos[j + 1]! + this.emberVel[j + 1]! * dt;
      this.emberPos[j + 2] = this.emberPos[j + 2]! + this.emberVel[j + 2]! * dt;
    }
    const g = this.embers.geometry;
    g.attributes.position!.needsUpdate = true;
    g.attributes.aLife!.needsUpdate = true;
  }

  dispose(): void {
    for (const b of [...this.burns.values()]) this.remove(b);
    this.flames.geometry.dispose();
    this.flameMat.dispose();
    this.embers.geometry.dispose();
    this.emberMat.dispose();
    if (this.ownSmoke) this.smokeField.dispose();
    for (const l of this.lights) l.removeFromParent();
    this.group.removeFromParent();
    fireUniforms.uFireCount.value = 0;
  }
}
