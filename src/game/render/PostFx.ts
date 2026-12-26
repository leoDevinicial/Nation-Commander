import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FinishPass, type FinishFlags } from './FinishPass.ts';
import type { FrameScene } from './FrameScene.ts';
import { AoBlendPass, PassChain } from './PassChain.ts';
import { heatSources, projectHeat } from './vfx/heat.ts';
import { hideNonSolid, LightShaftsPass, LocalExposurePass } from './UltraPasses.ts';

/**
 * Pós-processamento (06/12: efeitos escolhidos pelo jogador, ver `FX_INFO` em `lib/graphics.ts`).
 * - Oclusão de ambiente (GTAO): escurece cantos, encontros com o chão e frestas e "assenta" os modelos no terreno.
 * - Feixes de luz do sol e exposição local (`UltraPasses.ts`): usam a profundidade da oclusão, por isso vêm com ela.
 * - Brilho (bloom): só o que passa do branco da cena (fogo, clarões, luzes, sol na água).
 * - Acabamento (`FinishPass`): cor cinematográfica, vinheta, nitidez e miniatura, num passe só, trocados na hora.
 * No Ultra+ (cinematográfico) a oclusão e os feixes usam mais amostras.
 */
export interface PostFxUltra {
  sun: THREE.DirectionalLight;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sunDepthSize: number;
  cinematic?: boolean;
}

export interface PostFxOptions {
  ao: boolean;
  /** Feixes de sol + exposição local (precisa da oclusão: a profundidade vem dela). */
  shafts: PostFxUltra | null;
  bloom: boolean;
  cinematic: boolean;
  finish: FinishFlags;
  /** Amostras do antisserrilhado da imagem intermediária (0 sem MSAA). */
  samples: number;
  /** Listas do quadro (26/12): oclusão e feixes desenham só o que usam. */
  frame?: FrameScene | null;
}

/** Bloom: só o que passa do branco da cena (fogo, clarões, brilho do sol na água). */
const BLOOM_STRENGTH = 0.32;
const BLOOM_RADIUS = 0.55;
const BLOOM_THRESHOLD = 0.88;

type Group = { id: 'finish' | 'ao' | 'shafts' | 'bloom'; passes: { enabled: boolean }[] };

export class PostFx {
  private readonly chain: PassChain;
  private readonly ao: GTAOPass | null = null;
  private readonly bloom: UnrealBloomPass | null = null;
  private readonly finish: FinishPass;
  private readonly aoBlend: AoBlendPass | null = null;
  private finishFlags: FinishFlags;
  private readonly extra: { dispose: () => void }[] = [];
  /**
   * Grupos na ordem em que o KGPS os mantém: o nível n liga os n primeiros. O acabamento é o mais barato e o
   * último a sair; o brilho, o primeiro.
   */
  private readonly groups: Group[] = [];
  private kgpsLevel: number;

  constructor(
    renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    opts: PostFxOptions,
  ) {
    this.chain = new PassChain(renderer, opts.samples);
    const cine = opts.cinematic;
    const aoOn = opts.ao || !!opts.shafts;
    if (aoOn) {
      const ao = new GTAOPass(scene, camera, 1, 1);
      ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.5, thickness: 1.5, scale: 1.1, samples: cine ? 20 : 12 });
      ao.updatePdMaterial({ radius: 6, rings: cine ? 3 : 2, samples: cine ? 16 : 12 });
      ao.blendIntensity = 1;
      drawSolidsOnly(ao, scene, opts.frame ?? null);
      // o passe só calcula; quem multiplica a imagem é o seguinte (feixes, ou o passe próprio sem eles)
      ao.output = GTAOPass.OUTPUT.Off;
      ao.needsSwap = false;
      this.chain.addPass(ao);
      this.ao = ao;
      this.aoBlend = new AoBlendPass(ao.gtaoMap);
      this.chain.addPass(this.aoBlend);
      this.extra.push(this.aoBlend);
    }
    const shaftPasses: { enabled: boolean }[] = [];
    if (opts.shafts && this.ao) {
      const ao = this.ao;
      const u = opts.shafts;
      const shafts = new LightShaftsPass(scene, camera, u.sun, () => ao.depthTexture ?? null, u.sunDir, u.sunColor, u.sunDepthSize, cine ? 48 : undefined, opts.frame ?? null, ao.gtaoMap);
      const local = new LocalExposurePass();
      this.chain.addPass(shafts);
      this.chain.addPass(local);
      this.extra.push(shafts, local);
      shaftPasses.push(shafts, local);
    }
    if (opts.bloom) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM_STRENGTH, BLOOM_RADIUS, BLOOM_THRESHOLD);
      this.chain.addPass(this.bloom);
    }
    this.chain.addPass(new OutputPass());
    this.finishFlags = { ...opts.finish };
    this.finish = new FinishPass(opts.finish);
    this.chain.addPass(this.finish);
    // grupos presentes, na ordem de permanência
    const finishProxy = { enabled: true };
    this.groups.push({ id: 'finish', passes: [finishProxy] });
    if (this.ao) this.groups.push({ id: 'ao', passes: [this.ao] });
    if (shaftPasses.length) this.groups.push({ id: 'shafts', passes: shaftPasses });
    if (this.aoBlend) this.aoBlend.enabled = !shaftPasses.length;
    if (this.bloom) this.groups.push({ id: 'bloom', passes: [this.bloom] });
    this.kgpsLevel = this.groups.length;
  }

  /** Nível máximo do KGPS (0 = sem pós-processamento). */
  get maxLevel(): number {
    return this.groups.length;
  }

  /** Nomes dos níveis para o painel de desempenho. */
  get levelLabels(): string[] {
    const name = { finish: 'acabamento', ao: 'oclusão', shafts: 'feixes de sol', bloom: 'brilho' } as const;
    const out = ['desligados'];
    for (let i = 1; i <= this.groups.length; i++) out.push(this.groups.slice(0, i).map((g) => name[g.id]).join(' + '));
    return out;
  }

  /** Grupo ligado no nível i+1 (para o custo de cada degrau do KGPS). */
  groupAt(i: number): Group['id'] | undefined {
    return this.groups[i]?.id;
  }

  /** Nível em vigor (o KGPS só muda por `setLevel`). */
  get level(): number {
    return this.kgpsLevel;
  }

  setLevel(level: number): void {
    this.kgpsLevel = Math.max(0, Math.min(this.groups.length, level));
    this.groups.forEach((g, i) => {
      for (const p of g.passes) p.enabled = i < this.kgpsLevel;
    });
    // com os feixes ligados, a oclusão entra na passada deles
    const on = (id: Group['id']) => this.groups.some((g, i) => g.id === id && i < this.kgpsLevel);
    if (this.aoBlend) this.aoBlend.enabled = on('ao') && !on('shafts');
    this.applyFinish();
  }

  /** Efeitos leves trocados na hora pelo jogador. */
  setFinish(flags: FinishFlags): void {
    this.finishFlags = { ...flags };
    this.applyFinish();
  }

  /** Há algo a desenhar além da cena (se não, o jogo desenha direto, sem o custo do compositor). */
  get needed(): boolean {
    if (this.kgpsLevel >= 1 && heatSources.length > 0) return true;
    return this.kgpsLevel > 1 || (this.kgpsLevel === 1 && (this.groups.length > 1 || this.finish.active));
  }

  private applyFinish(): void {
    const on = this.kgpsLevel >= 1;
    this.finish.setFlags(on ? this.finishFlags : { grade: false, vignette: false, sharpen: false, tiltShift: false });
  }

  /** Película e tranco da Grande Guerra (ver `FinishPass.setEpoch`). */
  setEpoch(film: number, hit: number): void {
    this.finish.setEpoch(film, hit);
  }

  setSize(w: number, h: number, pixelRatio: number): void {
    this.chain.setSize(w, h, pixelRatio);
  }

  /** Projeta o ar quente do quadro no passe de acabamento (só com o acabamento ligado pelo KGPS). */
  private heat(): void {
    const n = this.kgpsLevel >= 1 ? projectHeat(this.camera, this.camera.aspect, this.finish.heatSlots) : 0;
    if (this.kgpsLevel < 1) heatSources.length = 0;
    this.finish.setHeat(n, performance.now() / 1000);
  }

  render(): void {
    this.heat();
    this.chain.render(this.scene, this.camera);
  }

  /** `f` recebe a cena em luz real, antes dos efeitos (a exposição mede daqui). */
  onScene(f: (hdr: THREE.Texture) => void): void {
    this.chain.onScene = () => f(this.chain.scene.texture);
  }

  /** Compila antes da partida o shader do acabamento, que pode começar desligado (ver `FinishPass.warm`). */
  warm(renderer: THREE.WebGLRenderer): void {
    try {
      this.finish.warm(renderer);
    } catch {
      // sem compilação antecipada: compila na primeira vez que ligar
    }
  }

  dispose(): void {
    this.bloom?.dispose();
    for (const p of this.extra) p.dispose();
    this.ao?.dispose();
    this.finish.dispose();
    this.chain.dispose();
  }
}

/**
 * O GTAO só deve "ver" superfícies sólidas. Camadas sobrepostas e transparentes que não gravam
 * profundidade (fronteiras, água, céu, fumaça, barras de vida) entrariam no passe de normais e
 * apareceriam como manchas pretas — por isso ficam de fora, junto com pontos e linhas.
 */
function drawSolidsOnly(pass: GTAOPass, scene: THREE.Scene, frame: FrameScene | null): void {
  const internal = pass as unknown as { _overrideVisibility: () => void; _visibilityCache: THREE.Object3D[]; _renderOverride: (...a: unknown[]) => void };
  internal._overrideVisibility = () => {
    if (!frame?.active) hideNonSolid(scene, internal._visibilityCache);
  };
  // com as listas do quadro, o passe recebe a de sólidos pronta em vez de percorrer a cena para esconder o resto
  const draw = internal._renderOverride.bind(pass);
  internal._renderOverride = (...a) => {
    if (!frame?.use('solid', () => draw(...a))) draw(...a);
  };
}
