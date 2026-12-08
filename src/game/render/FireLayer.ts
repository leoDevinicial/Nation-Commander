import * as THREE from 'three';
import { cinematicSmokeTexture, glowTexture, streakTexture, volumetricSmokeTexture } from './textures.ts';
import { WATER_FIRES, fireUniforms } from './Water.ts';

/**
 * Incêndio dos prédios (08/12, 1.8.8). Um prédio danificado começa a pegar fogo antes de cair: abaixo de
 * `FIRE_START` da vida surgem as primeiras chamas no telhado, que se multiplicam e crescem até a ruína.
 *
 * Cada incêndio tem:
 *  - chamas: quadros voltados para a câmera com um shader de chama animado (ruído subindo, língua que se curva e
 *    se parte, núcleo branco-amarelo, borda laranja e ponta vermelha), todas num só desenho instanciado;
 *  - brilho e flare: halo aditivo que pulsa com a chama e um raio horizontal de lente, mais fortes à noite;
 *  - poça de luz no chão: disco aditivo laranja (a luz do fogo no chão, mesmo sem luz dinâmica);
 *  - brasas que sobem rodopiando e apagam no ar;
 *  - fumaça escura de fuligem, deitada pelo vento;
 *  - luz de verdade (as `lights` luzes pontuais da reserva, para os incêndios mais perto da câmera), tremulando;
 *  - reflexo na água (`fireUniforms`, ver `Water.ts`).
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
  /** Lado do prédio no mundo. */
  size: number;
  /** Altura do telhado. */
  height: number;
  /** Força desejada (ver `fireLevel`). */
  level: number;
}

export type FireQuality = 'basic' | 'volumetric' | 'cinematic';

const flameVertex = /* glsl */ `
  attribute vec4 aFlame;   // x, y, z da base e semente
  attribute vec3 aShape;   // largura, altura e força
  uniform float uTime;
  varying vec2 vUv;
  varying float vSeed;
  varying float vPower;
  void main() {
    vUv = uv;
    vSeed = aFlame.w;
    vPower = aShape.z;
    // quadro voltado para a câmera: o lado é o da tela; o "para cima" fica entre o vertical do mundo e o da tela,
    // para a chama ter altura tanto na câmera baixa quanto na alta do RTS
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 up = normalize(vec3(0.0, 1.0, 0.0) * 0.55 + camUp * 0.45);
    // a chama "respira": altura e largura oscilam um pouco, cada uma no seu ritmo
    float breath = 1.0 + 0.12 * sin(uTime * (5.0 + aFlame.w * 3.0) + aFlame.w * 20.0) + 0.06 * sin(uTime * 11.0 + aFlame.w * 7.0);
    vec3 p = aFlame.xyz + right * (position.x * aShape.x) + up * ((position.y + 0.5) * aShape.y * breath);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

const flameFragment = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  varying vec2 vUv;
  varying float vSeed;
  varying float vPower;
  float fHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float fNoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    float y = vUv.y;
    float x = (vUv.x - 0.5) * 2.0;
    float t = uTime + vSeed * 13.0;
    // turbulência subindo: duas camadas de ruído em escalas e velocidades diferentes
    float n1 = fNoise(vec2(x * 2.2 + vSeed * 9.0, y * 2.6 - t * 2.6));
    float n2 = fNoise(vec2(x * 5.0 - vSeed * 4.0, y * 5.5 - t * 4.4));
    float turb = n1 * 0.65 + n2 * 0.35;
    // a língua se curva mais no alto
    x += (turb - 0.5) * 0.7 * y + sin(t * 1.7 + y * 3.0) * 0.08 * y;
    float width = mix(0.95, 0.12, pow(y, 1.35));
    float body = 1.0 - smoothstep(width * 0.55, width, abs(x));
    // a ponta se parte em pedaços que sobem e somem
    float top = 1.0 - smoothstep(0.32, 0.95, y + (turb - 0.5) * 0.55);
    float base = smoothstep(0.0, 0.1, y);
    float f = clamp(body * top * base, 0.0, 1.0);
    if (f < 0.01) discard;
    // calor: núcleo branco-amarelo embaixo e no centro, laranja no corpo, vermelho escuro nas pontas
    float heat = f * (1.05 - y * 0.75) * (1.0 - 0.45 * abs(x) / max(width, 0.05));
    vec3 col = mix(vec3(0.7, 0.08, 0.01), vec3(1.0, 0.38, 0.04), smoothstep(0.08, 0.45, heat));
    col = mix(col, vec3(1.0, 0.7, 0.22), smoothstep(0.5, 0.8, heat));
    col = mix(col, vec3(1.0, 0.93, 0.7), smoothstep(0.85, 1.0, heat));
    // à noite a chama domina a cena (o bloom do Ultra+ espalha o excesso)
    float k = vPower * (0.9 + uNight * 0.35);
    gl_FragColor = vec4(col * k, f * min(0.9, vPower * 1.2));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const emberVertex = /* glsl */ `
  attribute float aLife;
  attribute float aSize;
  varying float vLife;
  void main() {
    vLife = aLife;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (300.0 / max(1.0, -mv.z)) * (0.4 + 0.6 * (1.0 - aLife));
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

const WIND = new THREE.Vector2(0.94, 0.34);

interface Spot {
  x: number;
  y: number;
  z: number;
  seed: number;
  /** Fração do incêndio em que este foco acende (os primeiros acendem antes). */
  from: number;
}

interface Burn {
  site: FireSite;
  /** Força atual (anda até a desejada; ao sumir o prédio, apaga em menos de 1 s). */
  level: number;
  gone: boolean;
  spots: Spot[];
  group: THREE.Group;
  glow: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  flare: THREE.Sprite;
  flareMat: THREE.SpriteMaterial;
  pool: THREE.Mesh;
  poolMat: THREE.MeshBasicMaterial;
  smoke: { s: THREE.Sprite; m: THREE.SpriteMaterial; phase: number; spot: number; spin: number; side: number }[];
  emberAcc: number;
  t: number;
}

const POOL_GEO = new THREE.PlaneGeometry(1, 1);

export class FireLayer {
  readonly group = new THREE.Group();
  private readonly burns = new Map<number, Burn>();
  private readonly flames: THREE.InstancedMesh;
  private readonly flameAttr: { base: THREE.InstancedBufferAttribute; shape: THREE.InstancedBufferAttribute };
  private readonly flameMat: THREE.ShaderMaterial;
  private readonly maxFlames: number;
  private readonly embers: THREE.Points;
  private readonly emberPos: Float32Array;
  private readonly emberVel: Float32Array;
  private readonly emberLife: Float32Array;
  private readonly emberRate: Float32Array;
  private readonly emberMat: THREE.ShaderMaterial;
  private emberNext = 0;
  private readonly lights: THREE.PointLight[] = [];
  private readonly smokeMap: THREE.Texture;
  private readonly smokeCount: number;
  /** Incêndios desenhados no máximo (os mais perto da câmera). */
  private readonly maxBurns: number;
  private time = 0;

  constructor(
    scene: THREE.Scene,
    private readonly quality: FireQuality,
    lightCount: number,
  ) {
    this.group.name = 'fires';
    scene.add(this.group);
    this.maxBurns = quality === 'cinematic' ? 28 : quality === 'volumetric' ? 20 : 12;
    this.maxFlames = this.maxBurns * 5;
    this.smokeCount = quality === 'cinematic' ? 14 : quality === 'volumetric' ? 9 : 5;
    // a fumaça simples das chaminés é rala demais para um incêndio: o básico também usa a volumétrica (só a textura)
    this.smokeMap = quality === 'cinematic' ? cinematicSmokeTexture() : volumetricSmokeTexture();

    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    const base = new THREE.InstancedBufferAttribute(new Float32Array(this.maxFlames * 4), 4);
    const shape = new THREE.InstancedBufferAttribute(new Float32Array(this.maxFlames * 3), 3);
    base.setUsage(THREE.DynamicDrawUsage);
    shape.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aFlame', base);
    geo.setAttribute('aShape', shape);
    this.flameAttr = { base, shape };
    this.flameMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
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
      uniforms: { uNight: this.flameMat.uniforms.uNight! },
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

  private create(site: FireSite): Burn {
    const group = new THREE.Group();
    group.position.set(site.x, 0, site.z);
    this.group.add(group);
    // focos fixos pelo id do prédio: o mesmo prédio queima sempre nos mesmos lugares
    let s = (site.id * 2654435761) >>> 0;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const spots: Spot[] = [];
    for (let i = 0; i < 5; i++) {
      const r = site.size * (i === 0 ? 0.05 : 0.18 + rnd() * 0.16);
      const a = rnd() * Math.PI * 2;
      spots.push({
        x: Math.cos(a) * r,
        y: site.height * (i === 0 ? 0.97 : 0.82 + rnd() * 0.16),
        z: Math.sin(a) * r,
        seed: rnd(),
        from: i / 5,
      });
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
    const smoke: Burn['smoke'] = [];
    for (let i = 0; i < this.smokeCount; i++) {
      const m = new THREE.SpriteMaterial({ map: this.smokeMap, color: '#1c1a18', transparent: true, depthWrite: false, opacity: 0 });
      const sp = new THREE.Sprite(m);
      group.add(sp);
      smoke.push({ s: sp, m, phase: i / this.smokeCount, spot: i % 3, spin: (Math.random() - 0.5) * 0.5, side: (Math.random() - 0.5) * 2 });
    }
    return { site, level: 0, gone: false, spots, group, glow, glowMat, flare, flareMat, pool, poolMat, smoke, emberAcc: 0, t: Math.random() * 10 };
  }

  private remove(b: Burn): void {
    b.group.removeFromParent();
    b.glowMat.dispose();
    b.flareMat.dispose();
    b.poolMat.dispose();
    for (const p of b.smoke) p.m.dispose();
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

  /**
   * Um quadro: `sites` são os prédios visíveis com fogo (força desejada > 0). Incêndios que sumiram da lista apagam
   * sozinhos. `night` (0..1) reforça brilho, flare, luz e reflexo; `camera` escolhe quais ganham luz e reflexo.
   */
  update(dt: number, sites: readonly FireSite[], camera: THREE.Camera, night: number, paused = false): void {
    this.time += paused ? 0 : dt;
    const t = this.time;
    this.flameMat.uniforms.uTime!.value = t;
    this.flameMat.uniforms.uNight!.value = night;
    const seen = new Set<number>();
    for (const site of sites) {
      seen.add(site.id);
      let b = this.burns.get(site.id);
      if (!b) {
        if (this.burns.size >= this.maxBurns * 2) continue;
        b = this.create(site);
        this.burns.set(site.id, b);
      }
      b.site = site;
      b.gone = false;
    }
    for (const b of this.burns.values()) if (!seen.has(b.site.id)) b.gone = true;

    // os mais perto da câmera são desenhados (e, desses, os mais perto ganham luz e reflexo)
    const cam = camera.position;
    const order = [...this.burns.values()].sort((a, b) => (a.site.x - cam.x) ** 2 + (a.site.z - cam.z) ** 2 - ((b.site.x - cam.x) ** 2 + (b.site.z - cam.z) ** 2));
    let flames = 0;
    let water = 0;
    let light = 0;
    const base = this.flameAttr.base.array as Float32Array;
    const shape = this.flameAttr.shape.array as Float32Array;
    const nightK = 0.55 + 0.45 * night;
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
      if (!paused) b.t += dt;
      const { site } = b;
      const lv = b.level;
      const size = site.size;
      // escala do efeito: cresce com o prédio só até um teto (um QG de 6 unidades não pede chamas de 7)
      const vs = Math.min(size, 3);
      // tremulação comum ao incêndio: o brilho, a luz e o reflexo pulsam juntos
      const flick = 0.82 + 0.1 * Math.sin(b.t * 9.1) + 0.06 * Math.sin(b.t * 15.7 + 1.3) + 0.05 * Math.sin(b.t * 23.3 + 2.1);
      const spotsOn = fireSpots(lv, size);
      let topY = 0;
      for (let i = 0; i < spotsOn && flames < this.maxFlames; i++) {
        const sp = b.spots[i]!;
        // cada foco cresce do zero quando acende
        const own = Math.min(1, (lv - sp.from * 0.6) * 2.5 + 0.35);
        const w = vs * (0.16 + lv * 0.2) * (i === 0 ? 1.15 : 0.85) * own;
        const h = w * (1.6 + lv * 0.45);
        topY = Math.max(topY, sp.y + h);
        base[flames * 4] = site.x + sp.x;
        base[flames * 4 + 1] = sp.y - h * 0.08;
        base[flames * 4 + 2] = site.z + sp.z;
        base[flames * 4 + 3] = sp.seed;
        shape[flames * 3] = w;
        shape[flames * 3 + 1] = h;
        shape[flames * 3 + 2] = Math.min(1, 0.55 + lv * 0.6) * own;
        flames++;
        // um segundo quadro, girado de lado, no foco principal dos incêndios fortes: a chama tem volume
        if (i === 0 && lv > 0.5 && flames < this.maxFlames) {
          base[flames * 4] = site.x + sp.x + w * 0.18;
          base[flames * 4 + 1] = sp.y - h * 0.08;
          base[flames * 4 + 2] = site.z + sp.z - w * 0.12;
          base[flames * 4 + 3] = sp.seed + 0.37;
          shape[flames * 3] = w * 0.8;
          shape[flames * 3 + 1] = h * 1.15;
          shape[flames * 3 + 2] = shape[(flames - 1) * 3 + 2]! * 0.85;
          flames++;
        }
        // brasas
        if (!paused) {
          b.emberAcc += dt * (2 + lv * 7) * (this.quality === 'basic' ? 0.5 : 1);
          while (b.emberAcc > 1) {
            b.emberAcc -= 1;
            this.spawnEmber(site.x + sp.x, sp.y + h * 0.4, site.z + sp.z, lv);
          }
        }
      }
      const center = b.spots[0]!;
      const cy = center.y + vs * 0.25 * (0.6 + lv);
      // halo: grande e macio, pulsa com a chama
      b.glow.position.set(center.x, cy, center.z);
      b.glow.scale.setScalar(vs * (1.1 + lv * 1.1) * (0.92 + flick * 0.1));
      b.glowMat.opacity = Math.min(1, lv * 0.55 * flick * nightK * 1.3);
      // flare de lente: raio horizontal na tela, discreto de dia e marcante à noite
      b.flare.position.set(center.x, cy, center.z);
      b.flare.scale.set(vs * (2.2 + lv * 2.6) * (0.9 + flick * 0.15), vs * 0.26 * (0.7 + lv * 0.6), 1);
      b.flareMat.opacity = Math.min(1, lv * flick * (0.18 + night * 0.55));
      // luz do fogo no chão em volta
      b.pool.scale.setScalar(size * 0.6 + vs * (1.6 + lv * 1.8));
      b.poolMat.opacity = Math.min(1, lv * flick * (0.12 + night * 0.4));
      this.updateSmoke(b, dt, paused, topY, vs);
      // reflexo na água e luz de verdade: só os mais perto
      if (water < WATER_FIRES) {
        const v = fireUniforms.uFires.value[water]!;
        v.set(site.x + center.x, Math.max(cy, 0.6), site.z + center.z, lv * flick * (0.35 + night * 1.15) * (0.6 + vs * 0.2));
        water++;
      }
      if (light < this.lights.length) {
        const l = this.lights[light]!;
        l.position.set(site.x + center.x, cy + 0.4, site.z + center.z);
        l.distance = vs * 4 + 8;
        l.intensity = lv * flick * (14 + vs * 6) * (0.6 + night * 1.2);
        light++;
      }
    }
    for (let i = light; i < this.lights.length; i++) this.lights[i]!.intensity = 0;
    fireUniforms.uFireCount.value = water;
    this.flames.count = flames;
    this.flameAttr.base.needsUpdate = true;
    this.flameAttr.shape.needsUpdate = true;
    this.updateEmbers(paused ? 0 : dt);
  }

  private updateSmoke(b: Burn, dt: number, paused: boolean, topY: number, vs: number): void {
    const lv = b.level;
    const size = b.site.size;
    for (const p of b.smoke) {
      if (!paused) p.phase = (p.phase + dt * (this.quality === 'cinematic' ? 0.11 : 0.16)) % 1;
      const t = p.phase;
      const sp = b.spots[p.spot % Math.max(1, fireSpots(lv, size))]!;
      const drift = Math.pow(t, 1.5) * (4 + lv * 5);
      const spread = Math.pow(t, 1.2) * 1.6 * p.side;
      const rise = Math.pow(t, 0.6) * (3.5 + lv * 5);
      p.s.position.set(
        sp.x + drift * WIND.x - spread * WIND.y + Math.sin(t * 7 + p.side * 3) * 0.3 * t,
        Math.max(topY * 0.85, sp.y + vs * 0.4) + rise,
        sp.z + drift * WIND.y + spread * WIND.x,
      );
      const sc = vs * (0.6 + lv * 0.4) + Math.pow(t, 0.8) * (3 + lv * 5);
      p.s.scale.setScalar(sc);
      p.m.rotation += p.spin * dt;
      // fuligem: preta e densa na saída, cinza-escura ao abrir
      const c = 0.07 + t * 0.2;
      p.m.color.setRGB(c, c * 0.96, c * 0.92);
      p.m.opacity = Math.min(1, t * 7) * Math.pow(1 - t, 1.2) * Math.min(1, lv * 1.6) * 0.92;
    }
  }

  private updateEmbers(dt: number): void {
    const n = this.emberLife.length;
    for (let i = 0; i < n; i++) {
      const life = this.emberLife[i]!;
      if (life <= 0 || life >= 1) continue;
      const nl = life + dt * this.emberRate[i]!;
      this.emberLife[i] = nl >= 1 ? 0 : nl;
      const j = i * 3;
      // sobem com o calor, são levadas pelo vento e rodopiam
      this.emberVel[j] = this.emberVel[j]! + (WIND.x * 0.9 - this.emberVel[j]! * 0.3) * dt + Math.sin(nl * 20 + i) * dt * 2;
      this.emberVel[j + 2] = this.emberVel[j + 2]! + (WIND.y * 0.9 - this.emberVel[j + 2]! * 0.3) * dt + Math.cos(nl * 17 + i) * dt * 2;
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
    for (const l of this.lights) l.removeFromParent();
    this.group.removeFromParent();
    fireUniforms.uFireCount.value = 0;
  }
}
