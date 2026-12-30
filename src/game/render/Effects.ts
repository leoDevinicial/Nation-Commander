import { SHOT_SPEED } from '../../../shared/sim/ballistics.ts';
import * as THREE from 'three';
import { EffectMaterials } from './effectMaterials.ts';
import { climateUniforms } from './materials.ts';
import type { FireLayer } from './FireLayer.ts';
import { glowTexture, muzzleFlameTexture, muzzleStarTexture, streakTexture } from './textures.ts';
import { EXPLOSIONS, spawnExplosion, type ExplosionName, type ExplosionPreset } from './vfx/explosions.ts';
import { addHeat, stepHeat } from './vfx/heat.ts';
import { battleHaze, EPOCH_LAYERS, EPOCH_SWAP, epochLayers, gunBlast, strafeSpurt } from './vfx/epochBlast.ts';
import type { CraterField } from './CraterField.ts';
import { LensFlares } from './vfx/LensFlares.ts';
import { ParticleField } from './vfx/ParticleField.ts';
import type { SandField } from './sandField.ts';
import { stepWind } from './vfx/wind.ts';

/** Cores da areia calcária do Deserto (1.8.43): grão claro, torrão mais escuro (úmido por baixo), nuvem e névoa. */
const SAND_GRAIN = { r: 0.86, g: 0.74, b: 0.55, r1: 0.82, g1: 0.7, b1: 0.52 };
const SAND_CLUMP = { r: 0.66, g: 0.53, b: 0.37, r1: 0.7, g1: 0.57, b1: 0.4 };
const SAND_DUST = { r: 0.7, g: 0.56, b: 0.38, r1: 0.82, g1: 0.71, b1: 0.55 };
const SAND_HAZE = { r: 0.86, g: 0.77, b: 0.62, r1: 0.9, g1: 0.84, b1: 0.72 };

/** Qualidade da fumaça das explosões (ver `SmokeMode` em BuildingVisuals). */
export type ExplosionSmoke = 'basic' | 'volumetric' | 'cinematic';

interface Effect {
  obj: THREE.Object3D;
  age: number;
  life: number;
  update: (t: number) => void;
  dispose: () => void;
}

/**
 * Ligação com a água (14/12): explosão que cai no mar vira explosão na água (coluna, anel e espuma do `WaterFx`), sem
 * cratera nem poeira de terra. O runtime liga quando o mapa tem mar.
 */
export interface WaterHook {
  isWater(x: number, z: number): boolean;
  /** Explosão na superfície; `scale` 1 = explosão comum. */
  blast(at: THREE.Vector3, scale: number): void;
  /**
   * Impacto de míssil no mar (13/12): reação da superfície, coluna em lóbulos, gotas, renda de espuma, ondas, névoa e
   * a água que volta ao normal devagar. Só aparência, disparada pelo evento de impacto que o jogo já tem.
   */
  strike(at: THREE.Vector3, scale: number): void;
  /** Altura da superfície no ponto (a mesma das ondas desenhadas). */
  level(x: number, z: number): number;
}

/** Luz pontual reaproveitada (o número de luzes é fixo para não recompilar shaders). */
interface PooledLight {
  light: THREE.PointLight;
  age: number;
  life: number;
  peak: number;
}

/**
 * Efeitos curtos e contidos: traçantes, clarões e explosões. Disparos e explosões também acendem
 * por um instante o entorno (luzes pontuais de um conjunto fixo, conforme o preset gráfico).
 */
const X_AXIS = new THREE.Vector3(1, 0, 0);
const tmpSide = new THREE.Vector3();
const tmpJet = new THREE.Vector3();
const tmpJet2 = new THREE.Vector3();
const tmpPos = new THREE.Vector3();

/** Dois quads cruzados ao longo de +x (de 0 a 1), um no plano XY e outro no XZ: a chama do clarão vista de lado. */
function flameCrossGeometry(): THREE.BufferGeometry {
  const a = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
  const b = a.clone().rotateX(Math.PI / 2);
  const pos = [...a.attributes.position!.array, ...b.attributes.position!.array];
  const uv = [...a.attributes.uv!.array, ...b.attributes.uv!.array];
  const idx = [...a.index!.array, ...[...b.index!.array].map((i) => i + 4)];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  a.dispose();
  b.dispose();
  return g;
}

export class Effects {
  private readonly lights: PooledLight[] = [];
  private readonly items: Effect[] = [];
  private readonly mats = new EffectMaterials();
  private readonly decalGeo = new THREE.PlaneGeometry(1, 1);
  private readonly sphereGeo = new THREE.SphereGeometry(1, 10, 8);
  /**
   * Pacote de efeitos (13/12): todo o fogo de explosão num desenho instanciado e toda a fumaça, poeira e destroço
   * noutro (ver `vfx/ParticleField.ts`). O `FireLayer` solta a fumaça dos incêndios no mesmo campo.
   */
  readonly fire: ParticleField;
  readonly smokeField: ParticleField;
  /** Névoa d'água (borrifo fino e vapor das explosões no mar), separada da fumaça (13/12). */
  readonly mistField: ParticleField;
  /** Fogo que fica depois das explosões (o runtime liga). */
  fires: FireLayer | null = null;
  /** Flare de lente dos lançamentos (silo e Programa Espacial), preso à câmera; o runtime o avança antes de desenhar. */
  readonly flares: LensFlares;
  /** Tempestade (0..1): vento mais forte. O runtime atualiza pelo clima. */
  storm = 0;
  private time = 0;
  private readonly lineMatLight = new THREE.LineBasicMaterial({ color: '#ffe7a3', transparent: true });
  private readonly lineMatHeavy = new THREE.LineBasicMaterial({ color: '#ffb36b', transparent: true });
  private readonly maxItems: number;
  /** Fração do máximo de efeitos em uso (o KGPS reduz quando o jogo pesa). */
  private budgetFrac = 1;
  /** Fumaça das explosões novas (o KGPS pode baixar até a básica; as em curso terminam como estão). */
  private smokeMode: ExplosionSmoke;

  constructor(
    private readonly scene: THREE.Scene,
    maxItems: number,
    dynamicLights = 0,
    /**
     * Ultra: fumaça volumétrica (várias partículas com volume e giro). Ultra+: coluna mais alta e
     * duradoura, que o vento deita e espalha, com poeira rasteira nas explosões grandes.
     */
    readonly topSmoke: ExplosionSmoke = 'basic',
  ) {
    this.maxItems = maxItems;
    this.smokeMode = topSmoke;
    const cap = topSmoke === 'cinematic' ? 1 : topSmoke === 'volumetric' ? 0.7 : 0.45;
    this.fire = new ParticleField('fire', Math.round(1400 * cap));
    this.smokeField = new ParticleField('smoke', Math.round(2600 * cap));
    this.mistField = new ParticleField('mist', Math.round(900 * cap));
    scene.add(this.fire.mesh, this.smokeField.mesh, this.mistField.mesh);
    this.flares = new LensFlares(scene);
    for (let i = 0; i < dynamicLights; i++) {
      const light = new THREE.PointLight('#ffb36b', 0, 10, 2);
      light.castShadow = false;
      scene.add(light);
      this.lights.push({ light, age: 1, life: 1, peak: 0 });
    }
  }

  /** Acende a luz mais antiga do conjunto em `at` (clarão de disparo ou explosão). */
  private glow(at: THREE.Vector3, color: string, peak: number, range: number, life: number): void {
    if (this.lights.length === 0) return;
    let slot = this.lights[0]!;
    for (const l of this.lights) if (l.age / l.life > slot.age / slot.life) slot = l;
    // não rouba uma luz mais forte que ainda está acesa
    if (slot.age < slot.life && slot.peak * (1 - slot.age / slot.life) > peak) return;
    slot.light.position.copy(at).setY(at.y + 0.8);
    slot.light.color.set(color);
    slot.light.distance = range;
    slot.peak = peak;
    slot.age = 0;
    slot.life = life;
    slot.light.intensity = peak;
  }

  /** Velocidade da partida (1×, 2×...): os tiros aceleram junto, porque o dano chega no relógio da simulação. */
  shotRate = 1;

  tracer(from: THREE.Vector3, to: THREE.Vector3, heavy: boolean): void {
    if (this.items.length >= this.cap) return;
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const material = this.mats.line(heavy ? this.lineMatHeavy : this.lineMatLight);
    const line = new THREE.Line(geo, material);
    this.add(line, heavy ? 0.16 : 0.09, (t) => (material.opacity = 1 - t), () => {
      geo.dispose();
      this.mats.free(material);
    });
    this.flash(from, heavy ? 0.35 : 0.16, '#fff2c0', 0.08);
    if (heavy) {
      this.flash(to, 0.5, '#ff9a4a', 0.22);
      this.glow(from, '#ffd59a', 25, 9, 0.12);
    }
  }

  /** Balas de uma arma automática à espera da vez (`autoFire`): só viram efeito na hora de sair. */
  private readonly queued: { wait: number; from: THREE.Vector3; to: THREE.Vector3; dir: THREE.Vector3; dust: boolean }[] = [];

  /**
   * Rajada comprida (BAR de 1939): cada bala nasce só na hora de sair, para não ocupar de uma vez o limite de efeitos dos
   * aparelhos fracos, e uma a cada três levanta poeira no alvo.
   */
  autoFire(from: THREE.Vector3, to: THREE.Vector3[], gap: number, dir: THREE.Vector3): void {
    if (this.queued.length + to.length > 240) return;
    to.forEach((t, k) => this.queued.push({ wait: (k * gap) / this.shotRate, from, to: t, dir, dust: k % 3 === 0 }));
  }

  private stepQueue(dt: number): void {
    if (!this.queued.length) return;
    let n = 0;
    for (const q of this.queued) {
      if ((q.wait -= dt) > 0) this.queued[n++] = q;
      else this.bullet(q.from, q.to, { dir: q.dir, dust: q.dust });
    }
    this.queued.length = n;
  }

  /**
   * Tiro de fuzil ou metralhadora (05/11): um traçante curto que viaja do cano ao alvo (antes era uma linha inteira,
   * acesa de uma vez), com clarão na boca na hora da saída e um pouco de poeira ou faísca no impacto. `delay` atrasa
   * a saída (rajadas e pelotões não disparam todos no mesmo quadro).
   */
  bullet(from: THREE.Vector3, to: THREE.Vector3, o: { heavy?: boolean; delay?: number; speed?: number; suppressed?: boolean; dir?: THREE.Vector3; dust?: boolean } = {}): void {
    if (this.items.length >= this.cap) return;
    const heavy = !!o.heavy;
    const delay = (o.delay ?? 0) / this.shotRate;
    const dist = from.distanceTo(to);
    const flight = Math.max(0.05, dist / this.shotRate / (o.speed ?? (heavy ? SHOT_SPEED.tower : SHOT_SPEED.rifle)));
    const life = delay + flight;
    const len = Math.min(dist, heavy ? 1.8 : 1.1);
    const dir = new THREE.Vector3().subVectors(to, from).normalize();
    const pos = new Float32Array(6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const material = this.mats.line(heavy ? this.lineMatHeavy : this.lineMatLight);
    material.opacity = 0;
    const line = new THREE.Line(geo, material);
    line.frustumCulled = false;
    const head = new THREE.Vector3();
    let fired = false;
    this.add(
      line,
      life,
      (t) => {
        const el = t * life - delay;
        if (el < 0) return;
        if (!fired) {
          fired = true;
          // o clarão segue o cano (`o.dir`, a arma do soldado) e não a linha até o alvo; o supressor quase não solta fumaça
          this.muzzleFlash(from, o.dir ?? dir, heavy ? 0.42 : o.suppressed ? 0.08 : 0.22, { smoke: o.suppressed ? 0 : 1 });
          if (heavy) this.glow(from, '#ffd59a', 22, 8, 0.1);
        }
        const k = Math.min(1, el / flight);
        head.lerpVectors(from, to, k);
        const tailK = Math.max(0, k - len / Math.max(dist, 1e-3));
        pos[0] = from.x + (to.x - from.x) * tailK;
        pos[1] = from.y + (to.y - from.y) * tailK;
        pos[2] = from.z + (to.z - from.z) * tailK;
        pos[3] = head.x;
        pos[4] = head.y;
        pos[5] = head.z;
        geo.attributes.position!.needsUpdate = true;
        material.opacity = 0.95;
        if (t >= 1 && this.epoch) this.bulletHit(to, heavy, o.dust !== false);
        else if (t >= 1) {
          // impacto: faísca curta e um sopro de poeira
          this.flash(to, heavy ? 0.32 : 0.07, heavy ? '#ffb36b' : '#ffe2a0', 0.08);
          // poeira translúcida e menor nas armas leves: o sopro opaco cobria o soldado atingido (17/12)
          if (o.dust !== false) this.flash(new THREE.Vector3(to.x, Math.max(0.15, to.y - 0.4), to.z), heavy ? 0.45 : 0.15, '#b9ab8e', 0.35, heavy ? 1 : 0.45);
        }
      },
      () => {
        geo.dispose();
        this.mats.free(material);
      },
    );
  }

  flash(at: THREE.Vector3, size: number, color: string, life: number, alpha = 1): void {
    if (this.items.length >= this.cap) return;
    const material = this.mats.basic({ color, transparent: true, depthWrite: false });
    const m = new THREE.Mesh(this.sphereGeo, material);
    m.position.copy(at);
    m.scale.setScalar(size);
    this.add(m, life, (t) => {
      material.opacity = alpha * (1 - t);
      m.scale.setScalar(size * (1 + t * 0.8));
    }, () => this.mats.free(material));
  }

  private keeperGroup: THREE.Group | null = null;

  /**
   * Guardiões de shader (KAICS Adaptables+ · R-SHD-02): um objeto invisível para cada variante de
   * material que os efeitos (e as camadas de foguetes, aviões e projéteis) criam durante a
   * partida. Ficam na cena até o fim: o pré-aquecimento compila os shaders deles antes do primeiro
   * tiro, e eles seguram os programas compilados. Sem isso, quando a última explosão acaba e o
   * material dela é descartado, o three.js apaga o programa e a próxima explosão compila tudo de
   * novo — uma travada no meio da batalha.
   */
  keepers(): THREE.Group {
    if (this.keeperGroup) return this.keeperGroup;
    const g = new THREE.Group();
    g.name = 'shader-keepers';
    const add = (o: THREE.Object3D) => {
      o.visible = false;
      o.frustumCulled = false;
      g.add(o);
    };
    const geo = this.sphereGeo;
    add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]), this.lineMatLight.clone()));
    add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false })));
    add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#000000', transparent: true, depthWrite: false, opacity: 0 })));
    add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, side: THREE.DoubleSide })));
    // pétalas do clarão de boca (19/12)
    add(new THREE.Mesh((this.flameGeo ??= flameCrossGeometry()), new THREE.MeshBasicMaterial({ map: muzzleFlameTexture(), color: '#ffffff', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending })));
    add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#6b6a66', transparent: true, depthWrite: false, roughness: 1 })));
    add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false })));
    add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, fog: false })));
    this.keeperGroup = g;
    return g;
  }

  /** Limite de efeitos simultâneos em vigor (nunca menos que 8: tiros e explosões continuam visíveis). */
  private get cap(): number {
    return Math.max(8, Math.round(this.maxItems * this.budgetFrac));
  }

  get budget(): number {
    return this.budgetFrac;
  }

  get smoke(): ExplosionSmoke {
    return this.smokeMode;
  }

  /**
   * Orçamento de efeitos (KAICS Adaptables+ · K-05): fração do máximo do preset e a fumaça das
   * explosões novas. Não recompila shaders: só limita quantos efeitos nascem e quão densa é a fumaça.
   */
  setBudget(fraction: number, smoke: ExplosionSmoke): void {
    this.budgetFrac = Math.max(0.1, Math.min(1, fraction));
    this.smokeMode = smoke;
  }

  /**
   * Avisado a cada explosão (08/12, 1.8.9): o runtime usa para tremer a câmera quando ela está perto. Também vale para
   * as explosões dentro dos impactos de míssil e das ignições (o tremor tem teto, não soma além dele).
   */
  onExplosion: ((at: THREE.Vector3, big: boolean) => void) | null = null;
  /** A última explosão grande, para o diagnóstico de quem perde a imagem logo depois de uma. */
  lastBurst: { name: ExplosionName; at: number } | null = null;
  /**
   * Areia do mapa Deserto (1.8.43, `sandField.ts`): com ela, toda explosão no chão abre cratera e joga areia (grãos
   * balísticos, cortina e anel baixo), e a poeira das rodas e dos passos fica cor de areia e mais farta.
   */
  sand: SandField | null = null;
  /** Água do mapa (null sem mar). */
  water: WaterHook | null = null;

  /** O ponto, rente ao chão (não no convés de um navio nem no ar), cai no mar. */
  private wet(at: { x: number; z: number; y?: number }): boolean {
    return !!this.water && (at.y ?? 0) < 0.3 && this.water.isWater(at.x, at.z);
  }

  /**
   * Explosão no mar: o fogo é só um clarão rente à água (não há o que queimar); a água faz o resto (coluna, coroa,
   * névoa, espuma e anéis), na altura da onda desenhada.
   */
  private wetExplosion(at: THREE.Vector3, big: boolean): void {
    const y = this.water!.level(at.x, at.z);
    const p = new THREE.Vector3(at.x, y, at.z);
    this.glow(p, '#ff9a4a', big ? 110 : 40, big ? 14 : 8, big ? 0.5 : 0.3);
    this.lensFlare(new THREE.Vector3(at.x, y + 0.5, at.z), big ? 9 : 5, '#ffd2a0', big ? 0.4 : 0.25, 0.7);
    this.flash(new THREE.Vector3(at.x, y + 0.35, at.z), big ? 1.5 : 0.8, '#ffc27a', big ? 0.22 : 0.14);
    this.water!.blast(p, big ? 1.5 : 0.8);
  }

  /** Densidade das partículas pela qualidade da fumaça e pelo orçamento do KGPS (mesmas formas, menos peças). */
  private get density(): number {
    const q = this.smokeMode === 'cinematic' ? 1 : this.smokeMode === 'volumetric' ? 0.75 : 0.5;
    return q * (0.4 + 0.6 * this.budgetFrac);
  }

  /** Grande Guerra: bombas e granadas levantam terra em vez de bola de fogo. */
  epoch = false;

  /** Crateras do campo de batalha (só no modo; o runtime liga). */
  craters: CraterField | null = null;
  /** Até quando cada véu de fumaça ainda está no ar: com muitos, as explosões novas saem sem ele. */
  private readonly veils: number[] = [];
  /** Coisas marcadas para daqui a pouco, no relógio dos efeitos (param com a pausa). */
  private readonly timers: { wait: number; run: () => void }[] = [];

  /** Faz `run` daqui a `seconds` segundos. */
  later(seconds: number, run: () => void): void {
    if (this.timers.length < 80) this.timers.push({ wait: seconds, run });
  }

  private stepTimers(dt: number): void {
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i]!;
      if ((t.wait -= dt) > 0) continue;
      this.timers.splice(i, 1);
      t.run();
    }
  }

  /** As camadas de cinema da Grande Guerra (`vfx/epochBlast.ts`) e a cratera. */
  private epochBurst(x: number, y: number, z: number, name: ExplosionName, p: ExplosionPreset, sc: number, q: number): void {
    const L = EPOCH_LAYERS[name];
    if (!L) return;
    while (this.veils.length && this.veils[0]! < this.time) this.veils.shift();
    const veil = this.veils.length < 4 + 10 * this.density;
    if (veil && (L.veil ?? 0) > 2) this.veils.push(this.time + 9);
    const f = { fire: this.fire, smoke: this.smokeField };
    epochLayers(f, x, y, z, L, q, sc, veil);
    // a pressão empurra a fumaça que já estava no ar
    this.smokeField.impulse(x, y + 0.5, z, L.r * sc * 4 + 2, p.big ? 3.2 : 1.8);
  }

  /**
   * Navio atingido de morte: explosão no convés, outras pelo casco enquanto ele aderna e, no encouraçado (`capital`), o
   * paiol, que vai pelos ares no meio da sequência. O óleo continua queimando enquanto o casco afunda.
   */
  shipBlast(at: THREE.Vector3, facing: number, length: number, capital: boolean): void {
    const spot = (k: number): THREE.Vector3 => new THREE.Vector3(at.x + Math.cos(facing) * length * k, at.y, at.z + Math.sin(facing) * length * k);
    this.burst(at, 'epoch_ship', { scale: capital ? 1.15 : 0.8 });
    const chain = capital ? [0.5, 1, 2.6, 3.7] : [0.7, 1.7];
    chain.forEach((t, i) => this.later(t, () => this.burst(spot((i % 2 ? -1 : 1) * (0.14 + 0.07 * i)), 'epoch_ship', { scale: (capital ? 0.8 : 0.5) + Math.random() * 0.2 })));
    if (capital) this.later(1.55, () => this.burst(spot(0.2), 'epoch_magazine'));
    for (let k = 0, n = Math.round(14 * (0.4 + 0.6 * this.density)); k < n; k++) {
      const t = 0.5 + (k / n) * 6;
      this.later(t, () => {
        const p = spot((Math.random() - 0.5) * 0.7);
        // no convés, acima da linha d'água: rente a ela, a explosão viraria uma coluna de água
        this.blast(p.setY(at.y + 0.8), (capital ? 1 : 0.6) * (1 - t / 9), 0.9, 2);
        this.oilSmoke(p, capital ? 1.3 : 0.8);
      });
    }
  }

  /** Fumaça de óleo queimando: preta, grossa e sem brasa, que o vento deita. */
  private oilSmoke(at: THREE.Vector3, size: number): void {
    for (let i = 0; i < 2; i++) {
      const k = size * (0.8 + Math.random() * 0.4);
      const c = 0.014 + Math.random() * 0.012;
      this.smokeField.emit({
        x: at.x + (Math.random() - 0.5) * size,
        y: at.y + 0.3 * i,
        z: at.z + (Math.random() - 0.5) * size,
        vx: (Math.random() - 0.5) * 0.5,
        vy: 1.8 + Math.random() * 1.2,
        vz: (Math.random() - 0.5) * 0.5,
        life: 6 + Math.random() * 3,
        s0: k * 0.5,
        s1: k * 2.6,
        grow: 0.55,
        drag: 0.5,
        lift: 0.15,
        windK: 0.9,
        r: c,
        g: c,
        b: c * 1.05,
        r1: 0.075,
        g1: 0.075,
        b1: 0.08,
        alpha: 0.9,
        fadeIn: 0.1,
        fadeOut: 1.5,
        spin: (Math.random() - 0.5) * 0.3,
      });
    }
  }

  /** Sopro de um canhão pesado do modo (língua de fogo, anel de fumaça e o chão varrido). */
  gunBlast(at: THREE.Vector3, dir: THREE.Vector3, size: number): void {
    gunBlast({ fire: this.fire, smoke: this.smokeField }, at, dir, size, at.y < 2.2 && !this.water?.isWater(at.x, at.z), this.density);
  }

  /** Bala que chega (só na Grande Guerra): um palmo de terra que salta, no lugar da bolinha clara do jogo normal. */
  private bulletHit(to: THREE.Vector3, heavy: boolean, dust: boolean): void {
    if (this.wet(to)) return;
    if (heavy) this.flash(to, 0.22, '#ffb36b', 0.07);
    if (!dust) return;
    const k = heavy ? 1.7 : 1;
    for (let i = 0, n = heavy ? 4 : 2; i < n; i++) {
      const t = 0.16 + Math.random() * 0.1;
      this.smokeField.emit({
        x: to.x,
        y: Math.max(0.08, to.y - 0.45),
        z: to.z,
        vx: (Math.random() - 0.5) * 0.9 * k,
        vy: (1.6 + Math.random() * 1.6) * k,
        vz: (Math.random() - 0.5) * 0.9 * k,
        life: 0.55 + Math.random() * 0.4,
        s0: 0.07 * k,
        s1: (0.3 + Math.random() * 0.16) * k,
        grow: 0.6,
        drag: 2.6,
        lift: -4.5,
        windK: 0.4,
        r: t * 1.25,
        g: t,
        b: t * 0.78,
        r1: 0.4,
        g1: 0.36,
        b1: 0.3,
        alpha: 0.75,
      });
    }
  }

  /**
   * Exagero das explosões pela distância da câmera (só na Grande Guerra): rente ao chão valem o tamanho certo; da câmera de
   * comando crescem até 60%, para o impacto continuar a ser lido no meio da tropa.
   */
  viewScale = 1;

  /** Metralha de avião no chão. */
  strafe(at: THREE.Vector3): void {
    if (!this.wet(at)) strafeSpurt({ fire: this.fire, smoke: this.smokeField }, at.x, Math.max(0, at.y), at.z, this.density);
  }

  /** Clarão de artilharia no horizonte (visão rente ao chão): atrás do que está na frente e sem névoa por cima. */
  horizonFlash(at: THREE.Vector3, size: number, peak: number, life: number): void {
    const m = this.mats.sprite({ map: glowTexture(), color: '#ffc58a', transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const sp = new THREE.Sprite(m);
    sp.position.copy(at);
    sp.scale.set(size * 2.6, size, 1);
    this.add(sp, life, (t) => (m.opacity = peak * Math.min(1, t * 9) * (1 - t) * (1 - t)), () => this.mats.free(m));
  }

  /** Fumaça que paira sobre a luta (chamada de segundo em segundo, com os tiros recentes). */
  haze(x: number, z: number): void {
    if (this.smokeField.free > this.smokeField.capacity * 0.35) battleHaze({ fire: this.fire, smoke: this.smokeField }, x, 0, z, this.density);
  }

  /**
   * Foguete V-2: chega mais depressa que o som. Um clarão, a terra que sobe numa coluna só, e os estouros em volta quando ela
   * já está no alto; o ronco da queda só se ouve depois (o `AudioService` cuida disso).
   */
  v2Impact(at: THREE.Vector3, radius: number): void {
    if (this.wet(at)) return this.missileImpact(at, radius);
    this.light(at, '#fff0c8', 640, radius * 10, 1.2);
    this.softFlash(at.clone().setY(2), radius * 8, '#fff4dc', 0.3);
    this.softFlash(at.clone().setY(1), radius * 3, '#ffcf8a', 0.6);
    this.burst(at, 'shell_big', { scale: Math.max(1.8, radius * 0.62) });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.random();
      this.later(0.08 + i * 0.07, () => this.burst(new THREE.Vector3(at.x + Math.cos(a) * radius * 0.7, 0, at.z + Math.sin(a) * radius * 0.7), i % 2 ? 'shell' : 'shell_big'));
    }
    this.plume(at, { count: 14, size: radius, rise: radius * 2.8, life: 16, spread: radius * 0.7, tone: 0.3, delay: 0.02 });
    this.plume(at, { count: 16, size: radius * 0.9, rise: 1, life: 8, spread: radius * 3, ground: true, tone: 0.7 });
    this.scorch({ x: at.x, y: at.z }, radius * 0.8, 60);
  }

  /** Explosão genérica (bomba, mina, granada, carga): `big` escolhe entre os presets `big` e `small`. */
  explosion(at: THREE.Vector3, big: boolean): void {
    this.burst(at, this.epoch ? (big ? 'shell_big' : 'shell') : big ? 'big' : 'small');
  }

  /**
   * Explosão por categoria (`vfx/explosions.ts`): prédio, veículo, aéreo, lança-foguetes, bazuca... Cada preset tem
   * clarão, fogo, fumaça, poeira, destroços, luz e rescaldo próprios. `dir` orienta as explosões direcionais
   * (bazuca); `scale` ajusta o tamanho.
   */
  burst(at: THREE.Vector3, name: ExplosionName, o: { scale?: number; dir?: THREE.Vector3 } = {}): void {
    if (this.epoch) {
      name = EPOCH_SWAP[name] ?? name;
      if (this.viewScale > 1) o = { ...o, scale: (o.scale ?? 1) * this.viewScale };
    }
    const p: ExplosionPreset = EXPLOSIONS[name]!;
    if (p.big) this.lastBurst = { name, at: performance.now() };
    this.onExplosion?.(at, p.big);
    if (!p.air && this.wet(at)) {
      this.wetExplosion(at, p.big);
      return;
    }
    const sc = o.scale ?? 1;
    // explosão no chão nasce no chão (nada flutua sobre a tropa); no ar, onde está
    const y = p.air ? at.y : Math.max(0, at.y);
    // na Grande Guerra as explosões têm muito mais peças: com o ar já cheio (bombardeio, barragem), as novas saem mais ralas
    const room = this.epoch ? Math.min(1, Math.max(0.35, (this.smokeField.free / this.smokeField.capacity) * 1.7)) : 1;
    spawnExplosion({ fire: this.fire, smoke: this.smokeField }, at.x, y, at.z, p, this.density * room, sc, o.dir);
    if (this.epoch) this.epochBurst(at.x, y, at.z, name, p, sc, this.density * room);
    const L = p.light;
    this.glow(new THREE.Vector3(at.x, y + L.y * sc - 0.8, at.z), L.color, L.peak * sc, L.range * Math.sqrt(sc), L.life);
    if (p.lens) this.lensFlare(new THREE.Vector3(at.x, y + p.flash.y * sc + 0.2, at.z), p.lens.width * sc, '#ffc68a', p.lens.life, p.lens.strength);
    // explosão grande: também um flare de lente curto, preso à fonte de verdade (some se tapada ou fora da tela)
    if (p.lens && p.big && p.lens.strength >= 0.45) this.blastFlare(new THREE.Vector3(at.x, y + p.flash.y * sc + 0.2, at.z), p.lens.strength, p.lens.life * 1.6);
    if (p.scorch && !p.air) this.scorch({ x: at.x, y: at.z }, (p.scorch * sc) / (this.epoch ? this.viewScale : 1), 30);
    if (this.sand && !p.air) this.sandBurst(at.x, y, at.z, (p.scorch ?? 0.8) * sc, p.big);
    if (p.heat) addHeat(at.x, y + 0.6 * sc, at.z, p.heat.radius * sc, p.heat.strength, p.heat.life);
    if (p.residual && !p.air && this.fires) this.fires.ignite(at.x, at.z, p.residual.fire as never, p.residual.life * (0.85 + Math.random() * 0.3), p.residual.size * sc, (p.residual.height ?? 0.25) * sc);
  }

  /**
   * Foguete da bazuca: sai do tubo com clarão e sopro para trás (poeira e fumaça clara atrás do atirador), voa
   * rápido deixando um rastro fino de fumaça e explode no alvo com o preset compacto `bazooka`. `tube`: da boca até onde sai o sopro.
   */
  rocketShot(from: THREE.Vector3, to: THREE.Vector3, delay = 0, tube = 0.3): void {
    if (this.items.length >= this.cap) return;
    const dir = new THREE.Vector3().subVectors(to, from);
    const dist = dir.length();
    dir.normalize();
    const flight = Math.max(0.12, dist / SHOT_SPEED.rocket / this.shotRate);
    delay /= this.shotRate;
    const m = this.mats.sprite({ map: glowTexture(), color: '#ffd08a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const head = new THREE.Sprite(m);
    head.scale.setScalar(0.32);
    const pos = new THREE.Vector3();
    let launched = false;
    let trail = 0;
    let last = 0;
    const life = delay + flight;
    this.add(
      head,
      life,
      (t) => {
        const el = t * life - delay;
        if (el < 0) return;
        if (!launched) {
          launched = true;
          this.muzzleFlash(from, dir, 0.32);
          // sopro traseiro: fumaça clara e poeira que saem para trás do tubo
          const q = this.density;
          for (let i = 0, n = Math.max(2, Math.round(6 * q)); i < n; i++) {
            const v = 2.5 + Math.random() * 2.5;
            this.smokeField.emit({
              x: from.x - dir.x * tube,
              y: from.y,
              z: from.z - dir.z * tube,
              vx: (-dir.x + (Math.random() - 0.5) * 0.7) * v,
              vy: 0.3 + Math.random() * 0.6,
              vz: (-dir.z + (Math.random() - 0.5) * 0.7) * v,
              life: 1.2 + Math.random() * 0.8,
              s0: 0.25,
              s1: 1 + Math.random() * 0.5,
              grow: 0.5,
              drag: 3,
              windK: 0.7,
              r: 0.62,
              g: 0.6,
              b: 0.56,
              r1: 0.72,
              g1: 0.7,
              b1: 0.66,
              alpha: 0.55,
            });
          }
          this.glow(from, '#ffd59a', 25, 6, 0.1);
        }
        const k = Math.min(1, el / flight);
        pos.lerpVectors(from, to, k);
        pos.y += Math.sin(k * Math.PI) * dist * 0.025;
        head.position.copy(pos);
        m.opacity = k < 1 ? 1 : 0;
        // rastro: um sopro a cada ~2 cm de voo, fino e claro, que o vento desfaz
        trail += el - last;
        last = el;
        while (trail > 0.018) {
          trail -= 0.018;
          this.smokeField.emit({ x: pos.x, y: pos.y, z: pos.z, life: 0.8 + Math.random() * 0.5, s0: 0.1, s1: 0.45, grow: 0.5, drag: 1, vy: 0.15, windK: 0.6, r: 0.7, g: 0.69, b: 0.66, r1: 0.8, g1: 0.79, b1: 0.76, alpha: 0.45 });
        }
        if (t >= 1) this.burst(to, 'bazooka', { dir });
      },
      () => this.mats.free(m),
    );
  }

  // ------------------------------------------------------------ míssil balístico (cinematográfico)

  /** Luz pontual de curta duração (usa o conjunto fixo de luzes do preset; sem luzes, não faz nada). */
  light(at: THREE.Vector3, color: string, peak: number, range: number, life: number): void {
    this.glow(at, color, peak, range, life);
  }

  /**
   * Nuvem de fumaça grande e lenta (ignição e cogumelo do impacto). `ground` espalha rente ao chão
   * em anel; senão sobe em coluna e, no topo (`cap`), abre para os lados como um cogumelo.
   */
  /**
   * Poeira levantada por rodas e esteiras (14/12, `docs/VEICULOS_ANIMACAO.md`): um sopro baixo, claro e lento que o
   * vento leva; na lama, um respingo escuro que cai logo. `strength` 0..1 pela velocidade. Respeita a densidade.
   */
  vehicleDust(x: number, y: number, z: number, strength: number, mud: boolean, back?: { x: number; z: number }): void {
    if (Math.random() > 0.35 + this.density * 0.65) return;
    const k = 0.4 + 0.6 * strength;
    if (mud) {
      this.smokeField.emit({ x, y, z, vx: (Math.random() - 0.5) * 0.4, vy: 0.5 + Math.random() * 0.3, vz: (Math.random() - 0.5) * 0.4, life: 0.5, s0: 0.05, s1: 0.16 * k, grow: 0.6, drag: 1.5, lift: -2.2, windK: 0.1, r: 0.24, g: 0.19, b: 0.13, r1: 0.3, g1: 0.25, b1: 0.18, alpha: 0.55 });
      return;
    }
    if (this.sand) {
      this.sandWake(x, y, z, k, back);
      return;
    }
    this.smokeField.emit({ x, y, z, vx: (Math.random() - 0.5) * 0.3, vy: 0.12 + Math.random() * 0.1, vz: (Math.random() - 0.5) * 0.3, life: 1.6 + Math.random() * 0.8, s0: 0.15 * k, s1: 0.75 * k, grow: 0.45, drag: 1.2, windK: 0.7, r: 0.62, g: 0.55, b: 0.44, r1: 0.7, g1: 0.65, b1: 0.56, alpha: 0.26 * k });
  }

  /** Fumaça de carvão de chaminé de navio (Grande Guerra): escura e densa na boca, clareia e abre com o vento. */
  funnelSmoke(x: number, y: number, z: number, strength: number): void {
    if (Math.random() > 0.3 + this.density * 0.7) return;
    const k = 0.35 + 0.65 * strength;
    const t = 0.025 + Math.random() * 0.02;
    this.smokeField.emit({ x, y, z, vx: (Math.random() - 0.5) * 0.12, vy: 0.55 + 0.35 * k, vz: (Math.random() - 0.5) * 0.12, life: 2.6 + 2 * k + Math.random(), s0: 0.26, s1: 0.8 + 1.1 * k, grow: 0.55, drag: 0.7, windK: 0.55, r: t, g: t, b: t * 1.03, r1: 0.13, g1: 0.13, b1: 0.135, alpha: 0.35 + 0.45 * k });
  }

  /** Escapamento de motor de 1914: sopro azulado que some logo; `strength` 0..1 (parado, um fio; na arrancada, escuro). */
  exhaust(x: number, y: number, z: number, vx: number, vz: number, strength: number): void {
    if (Math.random() > 0.3 + this.density * 0.7) return;
    const k = 0.35 + 0.65 * strength;
    const t = 0.3 - 0.18 * strength;
    this.smokeField.emit({ x, y, z, vx: vx + (Math.random() - 0.5) * 0.1, vy: 0.14 + 0.12 * k, vz: vz + (Math.random() - 0.5) * 0.1, life: 0.9 + 0.9 * k + Math.random() * 0.3, s0: 0.13, s1: 0.4 + 0.42 * k, grow: 0.55, fadeOut: 0.9, drag: 2, windK: 0.6, r: t, g: t, b: t * 1.08, r1: 0.42, g1: 0.42, b1: 0.45, alpha: 0.32 + 0.48 * k });
  }

  /** Vapor de água fervendo (camisa da metralhadora de 1914): fio branco que sobe e some. */
  vapor(x: number, y: number, z: number, strength: number): void {
    if (Math.random() > 0.3 + this.density * 0.7) return;
    this.smokeField.emit({ x, y, z, vx: (Math.random() - 0.5) * 0.08, vy: 0.3 + 0.15 * strength, vz: (Math.random() - 0.5) * 0.08, life: 0.9 + 0.7 * strength, s0: 0.07, s1: 0.28 + 0.3 * strength, grow: 0.55, fadeOut: 0.9, drag: 1.2, windK: 0.7, r: 0.9, g: 0.92, b: 0.94, r1: 0.95, g1: 0.96, b1: 0.97, alpha: 0.35 + 0.4 * strength });
  }

  /**
   * Areia atrás das rodas e esteiras (Deserto, 1.8.43): o rabo de galo (areia jogada para trás e para cima pela roda,
   * que cai em arco), grãos soltos que caem logo e uma nuvem farta, baixa e lenta, que o vento leva e demora a
   * assentar. `back` é a velocidade da roda para trás (mundo).
   */
  private sandWake(x: number, y: number, z: number, k: number, back?: { x: number; z: number }): void {
    const bx = back?.x ?? 0;
    const bz = back?.z ?? 0;
    // rabo de galo: nuvem densa que sai para trás e para cima e perde força
    this.smokeField.emit({ x, y, z, vx: bx * 0.9 + (Math.random() - 0.5) * 0.5, vy: 0.9 + Math.random() * 0.7 * k, vz: bz * 0.9 + (Math.random() - 0.5) * 0.5, life: 1.1 + Math.random() * 0.5, s0: 0.12 * k, s1: 0.55 * k, grow: 0.5, drag: 2.4, lift: -1.2, windK: 0.35, ...SAND_DUST, alpha: 0.42 * k });
    // nuvem que fica: larga, baixa, levada pelo vento
    this.smokeField.emit({ x, y: y + 0.05, z, vx: bx * 0.25 + (Math.random() - 0.5) * 0.4, vy: 0.18 + Math.random() * 0.15, vz: bz * 0.25 + (Math.random() - 0.5) * 0.4, life: 2.6 + Math.random() * 1.4, s0: 0.25 * k, s1: 1.25 * k, grow: 0.4, drag: 1.1, lift: -0.03, windK: 0.85, ...SAND_HAZE, alpha: 0.3 * k });
    // grãos: lascas pequenas que saem da roda e caem em arco
    if (Math.random() < this.density * k) {
      for (let i = 0; i < 2; i++)
        this.smokeField.emit({ x, y, z, vx: bx * (0.8 + Math.random() * 0.6) + (Math.random() - 0.5) * 0.8, vy: 1.4 + Math.random() * 1.6, vz: bz * (0.8 + Math.random() * 0.6) + (Math.random() - 0.5) * 0.8, life: 0.7 + Math.random() * 0.3, s0: 0.035, s1: 0.03, drag: 0.4, lift: -9.8, windK: 0.08, spin: (Math.random() - 0.5) * 12, ...SAND_GRAIN, alpha: 0.95, fadeOut: 4, ext: 1 });
    }
  }

  /** Pisada na areia (Deserto): um sopro rente ao chão e, às vezes, dois grãos. `strength` pela velocidade. */
  sandStep(x: number, y: number, z: number, strength: number): void {
    if (!this.sand || Math.random() > 0.25 + this.density * 0.75) return;
    const a = Math.random() * Math.PI * 2;
    this.smokeField.emit({ x, y: y + 0.02, z, vx: Math.cos(a) * 0.25, vy: 0.12 + 0.15 * strength, vz: Math.sin(a) * 0.25, life: 0.9 + Math.random() * 0.5, s0: 0.05, s1: 0.22 + 0.18 * strength, grow: 0.4, drag: 2.2, lift: -0.1, windK: 0.6, ...SAND_HAZE, alpha: 0.32 * (0.5 + strength * 0.5) });
    if (strength > 0.6 && Math.random() < 0.5)
      this.smokeField.emit({ x, y: y + 0.03, z, vx: (Math.random() - 0.5) * 0.7, vy: 0.9 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 0.7, life: 0.45, s0: 0.025, s1: 0.02, drag: 0.4, lift: -9.8, windK: 0.05, ...SAND_GRAIN, alpha: 0.9, fadeOut: 4, ext: 1 });
  }

  /**
   * Areia jogada por uma explosão no chão do Deserto (1.8.43), de raio `r` (o mesmo da marca do preset): grãos e
   * torrões balísticos que sobem em leque e caem por gravidade espalhando-se em volta (assentam no chão), a cortina
   * de areia (coluna em cone que sobe rápido e desaba), o anel baixo que corre pelo chão e a névoa fina que o vento
   * leva por vários segundos. Empurra a fumaça que já estava no ar. Respeita a densidade do KGPS.
   */
  sandBurst(x: number, y: number, z: number, r: number, big: boolean): void {
    const d = 0.35 + this.density * 0.65;
    const rr = Math.max(0.5, r);
    const sp = Math.sqrt(rr);
    this.smokeField.impulse(x, y + rr * 0.5, z, rr * 3 + 2, 1.4 + rr * 0.4);
    // grãos e torrões: o grosso do que "espalha"
    const nGrain = Math.round((12 + rr * 12) * d);
    for (let i = 0; i < nGrain; i++) {
      const a = Math.random() * Math.PI * 2;
      const out = (1.2 + Math.random() * 3.2) * sp;
      const clump = Math.random() < 0.25;
      this.smokeField.emit({
        x: x + Math.cos(a) * rr * 0.2,
        y: y + 0.1,
        z: z + Math.sin(a) * rr * 0.2,
        vx: Math.cos(a) * out,
        vy: (3.5 + Math.random() * 5.5) * (0.8 + 0.25 * sp),
        vz: Math.sin(a) * out,
        life: 1.6 + Math.random() * 1.4,
        delay: Math.random() * 0.06,
        s0: clump ? 0.16 + Math.random() * 0.08 : 0.07 + Math.random() * 0.05,
        s1: clump ? 0.13 : 0.06,
        drag: 0.25,
        lift: -9.8,
        windK: 0.06,
        spin: (Math.random() - 0.5) * 14,
        ...(clump ? SAND_CLUMP : SAND_GRAIN),
        alpha: 0.95,
        fadeOut: 5,
        ext: 1,
      });
    }
    // cortina: coluna de areia em cone que sobe rápido e desaba sobre si
    const nCurtain = Math.round((9 + rr * 6) * d);
    for (let i = 0; i < nCurtain; i++) {
      const a = (i / nCurtain) * Math.PI * 2 + Math.random() * 0.5;
      const out = (0.5 + Math.random() * 1.2) * sp;
      this.smokeField.emit({
        x: x + Math.cos(a) * rr * 0.25,
        y: y + 0.1,
        z: z + Math.sin(a) * rr * 0.25,
        vx: Math.cos(a) * out,
        vy: (5.5 + Math.random() * 4.5) * (0.75 + 0.3 * sp),
        vz: Math.sin(a) * out,
        life: 2.6 + Math.random() * 1.2,
        delay: Math.random() * 0.08,
        s0: 0.4 * rr,
        s1: (1.5 + Math.random() * 0.7) * rr,
        grow: 0.45,
        drag: 1.3,
        lift: -4.2,
        windK: 0.35,
        ...SAND_DUST,
        alpha: 0.85,
        fadeOut: 1.8,
      });
    }
    // anel baixo: a areia que corre pelo chão para fora e assenta devagar
    const nRing = Math.round((8 + rr * 3) * d);
    for (let i = 0; i < nRing; i++) {
      const a = (i / nRing) * Math.PI * 2 + Math.random() * 0.4;
      const out = (2.2 + Math.random() * 1.8) * (0.7 + rr * 0.35);
      this.smokeField.emit({
        x: x + Math.cos(a) * rr * 0.4,
        y: y + 0.12,
        z: z + Math.sin(a) * rr * 0.4,
        vx: Math.cos(a) * out,
        vy: 0.3 + Math.random() * 0.4,
        vz: Math.sin(a) * out,
        life: 4 + Math.random() * 2.5,
        delay: 0.05 + Math.random() * 0.1,
        s0: 0.3 * rr,
        s1: (1.6 + Math.random()) * rr,
        grow: 0.35,
        drag: 2,
        lift: -0.08,
        windK: 0.8,
        ...SAND_HAZE,
        alpha: 0.55,
      });
    }
    // névoa fina que fica no ar e vai com o vento (mais nas grandes)
    const nHaze = Math.round((big ? 5 : 2) * d);
    for (let i = 0; i < nHaze; i++)
      this.smokeField.emit({ x: x + (Math.random() - 0.5) * rr, y: y + rr * 0.8, z: z + (Math.random() - 0.5) * rr, vx: 0, vy: 0.25, vz: 0, life: 7 + Math.random() * 4, delay: 0.6 + Math.random() * 0.6, s0: rr, s1: rr * 3.2, grow: 0.5, drag: 0.8, windK: 1, ...SAND_HAZE, alpha: 0.18 });
  }

  plume(at: THREE.Vector3, o: { count: number; size: number; rise: number; life: number; spread: number; ground?: boolean; cap?: boolean; tone?: number; delay?: number }): void {
    const n = Math.max(1, Math.round(o.count * (0.5 + this.density * 0.5)));
    const tone = o.tone ?? 0.5;
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const reach = o.spread * (0.6 + Math.random() * 0.5);
      const rise = o.rise * (0.75 + Math.random() * 0.5);
      const life = o.life * (0.85 + Math.random() * 0.3);
      const sz = o.size * (0.75 + Math.random() * 0.5);
      const delay = ((o.delay ?? 0) + (i / n) * 0.12) * life;
      let vx: number;
      let vy: number;
      let vz: number;
      let drag = 0.9;
      if (o.ground) {
        // anel rente ao chão que se abre e perde força
        vx = Math.cos(angle) * reach * 2.4;
        vz = Math.sin(angle) * reach * 2.4;
        vy = 0.15 + rise * 0.2;
        drag = 2.4;
      } else if (o.cap) {
        // sobe e, já no alto, abre para fora (o "chapéu" do cogumelo)
        vy = rise * 1.2;
        vx = Math.cos(angle) * reach * 0.55;
        vz = Math.sin(angle) * reach * 0.55;
        drag = 1.1;
      } else {
        vy = rise * 0.95;
        vx = Math.cos(angle) * reach * 0.3;
        vz = Math.sin(angle) * reach * 0.3;
      }
      const c0 = tone * 0.45;
      const c1 = c0 + 0.32;
      this.smokeField.emit({
        x: at.x,
        y: at.y + (o.ground ? 0.3 : 0.5),
        z: at.z,
        vx,
        vy,
        vz,
        life,
        delay,
        s0: sz * 0.45,
        s1: sz * 2.35,
        grow: 0.55,
        drag,
        lift: 0.05,
        windK: 0.7,
        r: c0,
        g: c0 * 0.97,
        b: c0 * 0.93,
        r1: c1,
        g1: c1 * 0.97,
        b1: c1 * 0.93,
        alpha: 0.88,
        fadeIn: 0.1,
        fadeOut: 1.2,
        h0: tone < 0.6 ? 0.25 : 0,
      });
    }
  }

  /** Baforada de pó de um pedaço que bate no chão: pequena, baixa e curta (sem empurrar o resto do ar). */
  puff(x: number, y: number, z: number, size: number): void {
    const n = this.density > 0.6 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const c = 0.52 + Math.random() * 0.1;
      const sz = size * (1.2 + Math.random() * 0.8);
      this.smokeField.emit({
        x: x + Math.cos(a) * size * 0.3,
        y: y + 0.05,
        z: z + Math.sin(a) * size * 0.3,
        vx: Math.cos(a) * (0.5 + Math.random() * 0.6),
        vy: 0.25 + Math.random() * 0.3,
        vz: Math.sin(a) * (0.5 + Math.random() * 0.6),
        life: 1.4 + Math.random() * 0.8,
        s0: sz * 0.5,
        s1: sz * 2.2,
        grow: 0.35,
        drag: 2.6,
        lift: -0.08,
        windK: 0.4,
        r: c * 1.02,
        g: c * 0.97,
        b: c * 0.88,
        alpha: 0.55,
        fadeIn: 0.04,
        fadeOut: 1.4,
        h0: 0,
        h1: 0,
      });
    }
  }

  /** Clarões de explosão no flare de lente (no máximo 2 ao mesmo tempo: não vira um flare por estouro). */
  private readonly blasts: { key: string; pos: THREE.Vector3; t: number; life: number; peak: number }[] = [];
  private blastSeq = 0;

  private blastFlare(pos: THREE.Vector3, peak: number, life: number): void {
    if (this.blasts.length >= 2) {
      const weakest = this.blasts.reduce((a, b) => (a.peak * (1 - a.t / a.life) < b.peak * (1 - b.t / b.life) ? a : b));
      if (weakest.peak * (1 - weakest.t / weakest.life) >= peak) return;
      this.blasts.splice(this.blasts.indexOf(weakest), 1);
    }
    this.blasts.push({ key: `blast:${this.blastSeq++}`, pos, t: 0, life, peak });
  }

  /**
   * Poeira de ruptura (16/12): concreto pulverizado quando uma estrutura cede. Não é fumaça: nasce rente ao chão, abre
   * rápido num anel baixo, perde força, desce e assenta (gravidade leve), clara e sem brilho de fogo; some em
   * 5–8 s em vez de subir. `toward` (opcional) desloca a nuvem para o lado da queda. Também empurra a fumaça que já
   * estava no ar (`impulse`).
   */
  dust(x: number, z: number, size: number, o: { toward?: { x: number; z: number }; y?: number; strength?: number } = {}): void {
    const k = o.strength ?? 1;
    const n = Math.max(3, Math.round((5 + size * 2.2) * (0.5 + this.density * 0.5) * k));
    const y0 = o.y ?? 0.15;
    this.smokeField.impulse(x, y0 + size * 0.3, z, size * 1.6 + 2, 1.6 * k);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.8;
      const out = (0.9 + Math.random() * 1.5) * (0.7 + size * 0.18) * k;
      const tx = o.toward ? o.toward.x * 0.9 : 0;
      const tz = o.toward ? o.toward.z * 0.9 : 0;
      const sz = (0.45 + size * 0.2) * (0.7 + Math.random() * 0.6);
      // concreto e terra: bege acinzentado, um pouco diferente em cada nuvem
      const c = 0.5 + Math.random() * 0.12;
      this.smokeField.emit({
        x: x + Math.cos(a) * size * 0.25,
        y: y0 + Math.random() * size * 0.12,
        z: z + Math.sin(a) * size * 0.25,
        vx: Math.cos(a) * out + tx,
        vy: 0.5 + Math.random() * 0.9,
        vz: Math.sin(a) * out + tz,
        life: 5 + Math.random() * 3,
        delay: Math.random() * 0.15,
        s0: sz * 0.5,
        s1: sz * (2.6 + Math.random()),
        grow: 0.35,
        drag: 1.9,
        lift: -0.12,
        windK: 0.45,
        r: c * 1.02,
        g: c * 0.97,
        b: c * 0.88,
        r1: c * 1.08,
        g1: c * 1.04,
        b1: c * 0.96,
        alpha: 0.7,
        fadeIn: 0.05,
        fadeOut: 1.6,
        h0: 0,
        h1: 0,
        spin: (Math.random() - 0.5) * 0.25,
      });
    }
  }

  /** Granada antiaérea de 1914 estourando no céu: estalo curto e uma nuvem preta que fica e se desfaz. */
  flakBurst(at: THREE.Vector3, size: number): void {
    this.flash(at, size * 0.8, '#ffd08a', 0.09);
    for (let i = 0, n = Math.max(3, Math.round(6 * this.density)); i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random();
      const v = 0.5 + Math.random() * 0.7;
      this.smokeField.emit({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * v, vy: (Math.random() - 0.4) * v, vz: Math.sin(a) * v, life: 1.8 + Math.random() * 1.2, s0: size * 0.5, s1: size * 2, grow: 0.35, drag: 2.6, windK: 0.7, r: 0.09, g: 0.085, b: 0.08, r1: 0.3, g1: 0.29, b1: 0.28, alpha: 0.8 });
    }
  }

  /**
   * Clarão de boca de cano (19/12, refeito): a chama vista de lado é um par de quads cruzados no eixo do cano (pétala
   * que abre e afina para a frente, com uma língua menor girada), a vista de frente é a estrela de pontas desiguais, e
   * o núcleo é o brilho macio na boca. Dura 2–4 quadros. `brake` (canhão com freio de boca) solta dois jatos para os
   * lados; `smoke` deixa um fio de fumaça que sai para a frente e sobe. Respeita a profundidade.
   */
  muzzleFlash(at: THREE.Vector3, dir: THREE.Vector3, size: number, o: { brake?: boolean; smoke?: number } = {}): void {
    if (this.items.length >= this.cap) return;
    const life = 0.045 + size * 0.04;
    // núcleo na boca
    const core = this.mats.sprite({ map: glowTexture(), color: '#fff0c8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const cs = new THREE.Sprite(core);
    cs.position.copy(at).addScaledVector(dir, size * 0.12);
    const cz = size * (0.8 + Math.random() * 0.25);
    this.add(cs, life * 1.3, (t) => {
      cs.scale.setScalar(cz * (1 + t * 0.5));
      core.opacity = Math.pow(1 - t, 1.6);
    }, () => this.mats.free(core));
    // estrela de frente, girada ao acaso a cada tiro
    const star = this.mats.sprite({ map: muzzleStarTexture(), color: '#ffcf7a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, rotation: Math.random() * Math.PI * 2 });
    const ss = new THREE.Sprite(star);
    ss.position.copy(at).addScaledVector(dir, size * 0.3);
    const sz = size * (1.1 + Math.random() * 0.4);
    this.add(ss, life, (t) => {
      ss.scale.setScalar(sz * (0.85 + t * 0.4));
      star.opacity = 0.9 * (1 - t);
    }, () => this.mats.free(star));
    // chama de lado: comprimento e abertura variam a cada tiro (nenhum clarão igual ao outro)
    this.flameCross(at, dir, size * (1.5 + Math.random() * 0.7), size * (0.5 + Math.random() * 0.2), life, '#ffc46a');
    if (o.brake) {
      // freio de boca: dois jatos curtos para os lados, no plano do chão
      tmpSide.set(-dir.z, 0, dir.x);
      if (tmpSide.lengthSq() < 1e-6) tmpSide.set(1, 0, 0);
      tmpSide.normalize();
      for (const s of [1, -1]) {
        tmpJet.copy(tmpSide).multiplyScalar(s).addScaledVector(dir, 0.35).normalize();
        this.flameCross(tmpPos.copy(at).addScaledVector(dir, size * 0.08), tmpJet, size * 0.75, size * 0.32, life * 0.9, '#ffb25a');
      }
    }
    if (o.smoke && this.density > 0.3) {
      // fio de fumaça da boca: sai com o gás para a frente, perde velocidade e sobe com o vento
      const n = Math.max(1, Math.round(o.smoke * (0.5 + this.density * 0.5)));
      for (let i = 0; i < n; i++) {
        const sp = 0.6 + Math.random() * 0.8;
        this.smokeField.emit({
          x: at.x + dir.x * size * 0.4,
          y: at.y + dir.y * size * 0.4,
          z: at.z + dir.z * size * 0.4,
          vx: dir.x * sp * (1 + size),
          vy: dir.y * sp + 0.25,
          vz: dir.z * sp * (1 + size),
          life: 0.7 + Math.random() * 0.5 + size * 0.6,
          delay: i * 0.03,
          s0: size * 0.25,
          s1: size * (0.9 + Math.random() * 0.4),
          grow: 0.45,
          drag: 3,
          windK: 0.6,
          r: 0.78,
          g: 0.77,
          b: 0.74,
          r1: 0.84,
          g1: 0.83,
          b1: 0.8,
          alpha: 0.32,
        });
      }
    }
    this.lensFlare(at, size * 4.2, '#ffd9a0', 0.06 + size * 0.05, 0.75);
  }

  /** Par de pétalas cruzadas no eixo `dir` (chama do clarão vista de lado), aditivas, que abrem e apagam. */
  private flameCross(at: THREE.Vector3, dir: THREE.Vector3, length: number, width: number, life: number, color: string): void {
    if (this.items.length >= this.cap) return;
    this.flameGeo ??= flameCrossGeometry();
    const m = this.mats.basic({ map: muzzleFlameTexture(), color, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending });
    const mesh = new THREE.Mesh(this.flameGeo, m);
    mesh.position.copy(at);
    mesh.quaternion.setFromUnitVectors(X_AXIS, tmpJet2.copy(dir).normalize());
    mesh.rotateX(Math.random() * Math.PI);
    mesh.frustumCulled = false;
    this.add(mesh, life, (t) => {
      // abre rápido (o gás sai da boca) e apaga encolhendo na largura
      const open = 1 - Math.pow(1 - Math.min(1, t * 2.2), 2);
      mesh.scale.set(length * (0.55 + 0.45 * open), width * (1 - t * 0.45), width * (1 - t * 0.45));
      m.opacity = Math.pow(1 - t, 1.3);
    }, () => this.mats.free(m));
  }

  private flameGeo: THREE.BufferGeometry | null = null;

  /**
   * Flare de lente (08/12): raio horizontal na tela sobre um clarão (disparo, explosão, ignição), que acende de uma
   * vez e some. Discreto de dia e marcante à noite, quando o clarão é a coisa mais clara da cena.
   */
  lensFlare(at: THREE.Vector3, width: number, color: string, life: number, strength = 1): void {
    if (this.items.length >= this.cap) return;
    const night = climateUniforms.uNight.value;
    const m = this.mats.sprite({ map: streakTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const sp = new THREE.Sprite(m);
    sp.position.copy(at);
    sp.renderOrder = 9;
    const peak = Math.min(1, strength * (0.45 + night * 0.55));
    const w = width * (0.85 + night * 0.35) * (0.9 + Math.random() * 0.2);
    this.add(sp, life, (t) => {
      sp.scale.set(w * (0.8 + t * 0.4), w * 0.075, 1);
      m.opacity = peak * Math.pow(1 - t, 1.6);
    }, () => this.mats.free(m));
  }

  /** Clarão grande e macio (sprite com brilho radial): sem a borda poligonal de uma esfera. */
  softFlash(at: THREE.Vector3, size: number, color: string, life: number): void {
    this.lensFlare(at, size * 2.2, color, life * 1.2, 1);
    const m = this.mats.sprite({ map: glowTexture(), color, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    const sp = new THREE.Sprite(m);
    sp.position.copy(at);
    sp.renderOrder = 20;
    // o clarão principal não conta no limite de efeitos: é um só e marca o instante
    this.scene.add(sp);
    this.items.push({
      obj: sp,
      age: 0,
      life,
      update: (t) => {
        sp.scale.setScalar(size * (0.6 + Math.pow(t, 0.4) * 0.8));
        m.opacity = Math.pow(1 - t, 2);
      },
      dispose: () => this.mats.free(m),
    });
  }

  /** Bola de fogo aditiva (ignições e impactos de míssil): bolas irregulares que crescem, sobem e esfriam. */
  blast(at: THREE.Vector3, size: number, life: number, count = 8): void {
    const n = Math.max(2, Math.round(count * (0.5 + this.density * 0.5)));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * size * 0.25;
      const sz = size * (0.8 + Math.random() * 0.6);
      this.fire.emit({
        x: at.x + Math.cos(a) * r,
        y: at.y + 0.6,
        z: at.z + Math.sin(a) * r,
        vx: Math.cos(a) * size * 0.6,
        vy: size * (0.5 + Math.random() * 0.7),
        vz: Math.sin(a) * size * 0.6,
        life: life * (0.8 + Math.random() * 0.4),
        delay: (i / n) * 0.15 * life,
        s0: sz * 0.3,
        s1: sz * 1.3,
        grow: 0.4,
        drag: 1.6,
        lift: 0.6,
        windK: 0.3,
        r: 1,
        g: 1,
        b: 1,
        alpha: 0.95,
        fadeIn: 0.05,
        fadeOut: 1.1,
        h0: 1,
        h1: 0.15,
        ext: 0.85 + Math.random() * 0.3,
      });
    }
  }

  /** Marca escura de queimado no chão, que esmaece devagar. */
  /** Marca de batalha que fica até o fim da partida (27/12): onde um veículo morreu ou uma ogiva caiu. */
  scar(x: number, z: number, radius: number): void {
    if (this.craters && !this.water?.isWater(x, z)) this.craters.add(x, z, radius, 7200);
  }

  /** Fogos da vitória (27/12): um foguete que sobe e abre em `color`. */
  firework(x: number, y: number, z: number, color: { r: number; g: number; b: number }): void {
    const top = y + 7 + Math.random() * 4;
    const rise = 0.9;
    const v = (top - y) / rise;
    for (let i = 0; i < 9; i++) this.fire.emit({ x, y: y + v * i * 0.09, z, vy: 0.4, life: 0.34, delay: i * 0.09, s0: 0.16, s1: 0.03, r: 1, g: 0.72, b: 0.36, r1: 0.8, g1: 0.35, b1: 0.1, alpha: 0.9 });
    const n = Math.round(30 * Math.min(1.2, this.density));
    const speed = 6 + Math.random() * 1.8;
    // cor cheia: a soma de luz sobre o chão claro lavaria um tom suave até o branco
    const sat = (c: number) => c ** 2.6 * 0.95;
    const [r0, g0, b0] = [sat(color.r), sat(color.g), sat(color.b)];
    for (let i = 0; i < n; i++) {
      // direções espalhadas por igual na esfera
      const cy = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - cy * cy);
      const a = i * 2.39996;
      const s = speed * (0.88 + Math.random() * 0.16);
      const life = 1.5 + Math.random() * 0.6;
      // cada estrela e o rastro dela: as mesmas partidas, uma atrás da outra
      for (let k = 0; k < 4; k++)
        this.fire.emit({ x, y: top, z, vx: Math.cos(a) * r * s, vy: cy * s, vz: Math.sin(a) * r * s, delay: rise + k * 0.045, life: life - k * 0.12, s0: 0.4 - k * 0.07, s1: 0.16 - k * 0.03, drag: 1.5, lift: -1.7, r: r0, g: g0, b: b0, alpha: 0.95 - k * 0.24, fadeIn: 0.02, h0: 1.7, h1: 1.5 });
    }
    this.fire.emit({ x, y: top, z, delay: rise, life: 0.22, s0: 3.4, s1: 1.2, r: 1, g: 0.95, b: 0.85, alpha: 0.7, h0: 1.4, h1: 1 });
  }

  scorch(at: { x: number; y: number }, radius: number, life: number): void {
    // água não queima: sem marca no mar
    if (this.wet({ x: at.x, z: at.y })) return;
    // Grande Guerra: cratera de verdade, que fica no campo por minutos
    if (this.epoch && this.craters) return this.craters.add(at.x, at.y, radius * 1.05, Math.max(200, life * 6) * (0.8 + Math.random() * 0.4));
    // na areia, o chão afunda de verdade (cratera, borda e raios); a marca escura fica mais leve (areia não carboniza)
    this.sand?.crater(at.x, at.y, radius * 0.95, Math.min(1, radius / 2));
    const char = this.sand ? 0.28 : 0.75;
    const material = this.mats.basic({ map: glowTexture(), color: '#000000', transparent: true, depthWrite: false, opacity: 0 });
    const m = new THREE.Mesh(this.decalGeo, material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(at.x, 0.12, at.y);
    m.scale.setScalar(radius * 2.6);
    m.renderOrder = 2;
    // a marca não conta no limite de efeitos (é uma só e precisa durar)
    this.scene.add(m);
    this.items.push({
      obj: m,
      age: 0,
      life,
      update: (t) => (material.opacity = Math.min(1, t * 40) * char * (1 - Math.pow(t, 3))),
      dispose: () => {
        this.mats.free(material);
      },
    });
  }

  /**
   * Ignição do míssil pesado (silo nível 2): clarão maior, luz que cega por um instante, bola de
   * fogo no defletor e uma nuvem enorme que sai em leque pela frente da torre e sobe em coluna.
   */
  heavyIgnition(at: THREE.Vector3): void {
    this.light(at, '#ffe0a8', 520, 40, 1.8);
    this.softFlash(at.clone().setY(2), 22, '#fff6e0', 0.6);
    this.softFlash(at.clone().setY(1), 9, '#ffb760', 1.4);
    this.blast(at.clone().setZ(at.z + 0.8), 3.8, 1.2, 12);
    this.plume(at, { count: 26, size: 4.6, rise: 1.8, life: 10, spread: 11, ground: true, tone: 1 });
    this.plume(at, { count: 12, size: 4, rise: 16, life: 11, spread: 2.6, tone: 0.95, delay: 0.04 });
    this.plume(at.clone().setZ(at.z + 2.5), { count: 10, size: 3.6, rise: 5, life: 8, spread: 4, tone: 0.9, delay: 0.1 });
  }

  /** Ignição no silo: clarão, luz forte e uma nuvem de fumaça que rola pelo chão e sobe. */
  ignition(at: THREE.Vector3): void {
    this.light(at, '#ffd9a0', 260, 26, 1.4);
    this.softFlash(at.clone().setY(1.5), 14, '#fff3d6', 0.5);
    this.blast(at, 2.6, 0.9, 6);
    this.plume(at, { count: 16, size: 3.4, rise: 1.4, life: 7.5, spread: 7, ground: true, tone: 1 });
    this.plume(at, { count: 8, size: 3, rise: 11, life: 8.5, spread: 2, tone: 0.95, delay: 0.05 });
  }

  /** Impacto do míssil: clarão cegante, bola de fogo, cogumelo de fumaça, poeira e queimado. */
  missileImpact(at: THREE.Vector3, radius: number): void {
    // no mar (13/12): a água faz o efeito (coluna, gotas, espuma, ondas, névoa); o fogo é só o clarão inicial e uma
    // fumaça curta e clara. Sem bola de fogo no chão, explosões secundárias, poeira nem cratera.
    if (this.wet(at)) {
      const lv = this.water!.level(at.x, at.z);
      this.water!.strike(new THREE.Vector3(at.x, lv, at.z), Math.min(3.2, 1.2 + radius * 0.35));
      this.light(at.clone().setY(lv + 1), '#fff0c8', 420, radius * 8, 1.3);
      this.softFlash(at.clone().setY(lv + 2), radius * 6, '#ffffff', 0.35);
      this.softFlash(at.clone().setY(lv + 1), radius * 2.6, '#ffd28a', 0.7);
      this.plume(at, { count: 6, size: radius * 0.9, rise: radius * 2.4, life: 6, spread: radius * 0.5, tone: 0.45, delay: 0.05 });
      this.onExplosion?.(at, true);
      return;
    }
    this.light(at, '#fff0c8', 520, radius * 9, 1.8);
    this.softFlash(at.clone().setY(3), radius * 9, '#ffffff', 0.45);
    this.softFlash(at.clone().setY(2), radius * 4, '#ffd28a', 1.2);
    this.blast(at, radius * 1.3, 1.8, 12);
    for (let i = 0; i < 4; i++) this.explosion(new THREE.Vector3(at.x + (Math.random() - 0.5) * radius * 1.6, 0, at.z + (Math.random() - 0.5) * radius * 1.6), i < 2);
    // cogumelo: haste escura que sobe e um chapéu que abre no alto
    this.plume(at, { count: 10, size: radius * 1.1, rise: radius * 3.2, life: 10, spread: radius * 0.4, tone: 0.35 });
    this.plume(at, { count: 14, size: radius * 1.4, rise: radius * 3.8, life: 12, spread: radius * 1.5, cap: true, tone: 0.5, delay: 0.04 });
    this.plume(at, { count: 18, size: radius * 1, rise: 1, life: 6.5, spread: radius * 2.8, ground: true, tone: 0.8 });
    this.scorch({ x: at.x, y: at.z }, radius, 40);
  }

  /**
   * Impacto do míssil pesado: o impacto comum maior, um segundo clarão, um anel de explosões em
   * volta, brasas lançadas para todos os lados e uma poeira mais larga e demorada.
   */
  heavyMissileImpact(at: THREE.Vector3, radius: number): void {
    this.missileImpact(at, radius);
    // no mar, o pesado é o mesmo impacto na água com um segundo clarão (sem anel de explosões nem brasas)
    if (this.wet(at)) {
      this.softFlash(at.clone().setY(5), radius * 9, '#fff8ea', 0.5);
      return;
    }
    this.softFlash(at.clone().setY(5), radius * 12, '#fff8ea', 0.7);
    this.light(at, '#ffd08a', 400, radius * 12, 2.6);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
      const r = radius * (0.7 + Math.random() * 0.35);
      this.explosion(new THREE.Vector3(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r), i % 2 === 0);
    }
    this.plume(at, { count: 22, size: radius * 1.1, rise: 1.4, life: 9, spread: radius * 3.8, ground: true, tone: 0.75, delay: 0.08 });
    for (let i = 0; i < 16; i++) {
      if (this.items.length >= this.cap) return;
      const m = this.mats.sprite({ map: glowTexture(), color: '#ffa648', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const sp = new THREE.Sprite(m);
      const a = Math.random() * Math.PI * 2;
      const v = 5 + Math.random() * 7;
      const vy = 5 + Math.random() * 7;
      sp.scale.setScalar(0.4 + Math.random() * 0.3);
      this.add(sp, 1.8 + Math.random() * 0.8, (t) => {
        const s = t * 2.2;
        sp.position.set(at.x + Math.cos(a) * v * s, Math.max(0.2, 1 + vy * s - 4.9 * s * s), at.z + Math.sin(a) * v * s);
        m.opacity = 1 - t * t;
      }, () => this.mats.free(m));
    }
  }

  /** Interceptação: estouro no céu, nuvem que fica pairando e fragmentos incandescentes caindo. */
  airburst(at: THREE.Vector3): void {
    this.light(at, '#ffffff', 220, 30, 0.6);
    this.softFlash(at, 16, '#ffffff', 0.35);
    this.blast(at, 2.6, 1, 6);
    this.plume(at.clone().setY(at.y - 0.6), { count: 8, size: 1.8, rise: 1.5, life: 6, spread: 3, tone: 0.7 });
    for (let i = 0; i < 7; i++) {
      if (this.items.length >= this.cap) return;
      const m = this.mats.sprite({ map: glowTexture(), color: '#ffb35a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const sp = new THREE.Sprite(m);
      const vx = (Math.random() - 0.5) * 6;
      const vz = (Math.random() - 0.5) * 6;
      const vy = Math.random() * 3;
      sp.scale.setScalar(0.35);
      this.add(sp, 1.6 + Math.random() * 0.6, (t) => {
        const s = t * 1.8;
        sp.position.set(at.x + vx * s, Math.max(0.2, at.y + vy * s - 4.9 * s * s), at.z + vz * s);
        m.opacity = 1 - t;
      }, () => this.mats.free(m));
    }
  }

  private add(obj: THREE.Object3D, life: number, update: (t: number) => void, dispose: () => void): void {
    this.scene.add(obj);
    this.items.push({ obj, age: 0, life, update, dispose });
  }

  update(dt: number): void {
    this.time += dt;
    this.stepQueue(dt);
    this.stepTimers(dt);
    this.craters?.update(dt);
    stepWind(dt, this.storm);
    stepHeat(dt);
    // a fumaça escurece à noite (a luz do fogo por baixo continua)
    this.smokeField.material.uniforms.uDay!.value = 1 - climateUniforms.uNight.value * 0.72;
    this.mistField.material.uniforms.uDay!.value = this.smokeField.material.uniforms.uDay!.value;
    this.mistField.update(dt, this.time);
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      const b = this.blasts[i]!;
      b.t += dt;
      if (b.t >= b.life) {
        this.blasts.splice(i, 1);
        continue;
      }
      const k = 1 - b.t / b.life;
      this.flares.feed(b.key, 'blast', b.pos, b.peak * k * k);
    }
    this.fire.update(dt, this.time);
    this.smokeField.update(dt, this.time);
    for (const l of this.lights) {
      if (l.age >= l.life) continue;
      l.age += dt;
      const t = Math.min(1, l.age / l.life);
      // subida instantânea e queda rápida, como um clarão
      l.light.intensity = l.peak * (1 - t) * (1 - t);
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const e = this.items[i]!;
      e.age += dt;
      const t = Math.min(1, e.age / e.life);
      e.update(t);
      if (t >= 1) {
        e.obj.removeFromParent();
        e.dispose();
        this.items.splice(i, 1);
      }
    }
  }

  dispose(): void {
    for (const e of this.items) {
      e.obj.removeFromParent();
      e.dispose();
    }
    this.items.length = 0;
    this.mats.dispose();
    this.decalGeo.dispose();
    this.queued.length = 0;
    this.timers.length = 0;
    this.craters?.dispose();
    this.fire.dispose();
    this.smokeField.dispose();
    this.mistField.dispose();
    this.flares.dispose();
    for (const l of this.lights) l.light.removeFromParent();
    this.lights.length = 0;
    this.sphereGeo.dispose();
    this.flameGeo?.dispose();
    this.lineMatLight.dispose();
    this.lineMatHeavy.dispose();
    if (this.keeperGroup) {
      for (const o of this.keeperGroup.children) {
        const m = (o as THREE.Mesh).material as THREE.Material;
        this.mats.free(m);
        if (o instanceof THREE.Line) o.geometry.dispose();
      }
      this.keeperGroup.removeFromParent();
      this.keeperGroup = null;
    }
  }
}
