import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Iluminação adaptativa: exposição que se ajusta ao que está na tela (como o olho ou uma câmera),
 * sombras concentradas onde o jogador está olhando e reflexos que acompanham o cenário ao redor.
 * Só muda a imagem — nunca o estado do jogo.
 */

const MEASURE_W = 32;
const MEASURE_H = 18;
/** Intervalo entre medições: o normal e o da vista parada no celular (ms). */
const MEASURE_MS = 600;
const MEASURE_IDLE_MS = 2000;
/** Luminância média (linear) de referência: medida em vistas típicas da base, 0,10–0,16. */
export const EXPOSURE_KEY = 0.13;
export const EXPOSURE_MIN = 0.8;
export const EXPOSURE_MAX = 1.45;
/** Fração da correção aplicada: 1 = adaptação total; menor preserva a intenção artística. */
const ADAPT_STRENGTH = 0.5;

/** Exposição-alvo para uma luminância média medida (função pura, testada). */
export function targetExposure(avgLuminance: number): number {
  if (!(avgLuminance > 0)) return 1;
  const raw = Math.pow(EXPOSURE_KEY / avgLuminance, ADAPT_STRENGTH);
  return THREE.MathUtils.clamp(raw, EXPOSURE_MIN, EXPOSURE_MAX);
}

/**
 * Média logarítmica da luminância de pixels RGBA lineares, ignorando o que está quase preto
 * (áreas inexploradas da névoa de guerra não devem "acender" o resto da cena).
 */
export function logAverageLuminance(rgba: ArrayLike<number>, decode: (v: number) => number = (v) => v): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const l = 0.2126 * decode(rgba[i]!) + 0.7152 * decode(rgba[i + 1]!) + 0.0722 * decode(rgba[i + 2]!);
    if (l < 0.012) continue;
    sum += Math.log(l + 1e-4);
    n++;
  }
  return n === 0 ? 0 : Math.exp(sum / n);
}

/**
 * Mede a luminância média da cena numa miniatura (32×18) a cada ~0,6 s, com leitura assíncrona
 * (sem travar a GPU), e aproxima a exposição suavemente — leva ~1 s para se adaptar.
 */
export class AdaptiveExposure {
  private readonly rt = new THREE.WebGLRenderTarget(MEASURE_W, MEASURE_H, { type: THREE.HalfFloatType });
  private readonly buf = new Uint16Array(MEASURE_W * MEASURE_H * 4);
  private pending = false;
  private last = 0;
  private target = 1;
  current = 1;
  /** Última luminância média medida (para diagnóstico). */
  lastAverage = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly base: number,
    /** Celular (28/12): com a vista parada e a luz igual, mede menos vezes; cada leitura faz a página esperar a placa. */
    private readonly thrifty = false,
  ) {}

  /** Está na hora de medir? */
  due(now: number): boolean {
    return !this.pending && now - this.last > this.gap;
  }

  private gap = MEASURE_MS;
  private readonly seen = { x: 0, z: 0, d: 0 };

  /** A vista mudou de verdade: volta a medir no ritmo normal. */
  look(target: { x: number; z: number }, distance: number): void {
    const s = this.seen;
    if (Math.abs(target.x - s.x) + Math.abs(target.z - s.z) < distance * 0.12 && Math.abs(distance / s.d - 1) < 0.08) return;
    s.x = target.x;
    s.z = target.z;
    s.d = distance;
    this.gap = MEASURE_MS;
  }

  private settle(avg: number): void {
    const next = targetExposure(avg);
    this.gap = this.thrifty && Math.abs(next - this.target) < 0.012 ? Math.min(MEASURE_IDLE_MS, this.gap * 1.6) : MEASURE_MS;
    this.target = next;
  }

  private quad: FullScreenQuad | null = null;

  /**
   * Mede pela imagem da cena que o quadro acabou de desenhar (26/12), em vez de desenhar tudo de novo: uma leitura por ponto da
   * miniatura. Só vale sem água na vista (a medição sempre deixou a água de fora).
   */
  sample(hdr: THREE.Texture, now: number): void {
    this.last = now;
    const r = this.renderer;
    this.quad ??= new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: null } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv); }',
        depthTest: false,
        depthWrite: false,
      }),
    );
    (this.quad.material as THREE.ShaderMaterial).uniforms.tDiffuse!.value = hdr;
    const prev = r.getRenderTarget();
    r.setRenderTarget(this.rt);
    this.quad.render(r);
    r.setRenderTarget(prev);
    this.read();
  }

  /** Aproxima a exposição do alvo da última medição. */
  adapt(dt: number): void {
    this.current += (this.target - this.current) * (1 - Math.exp(-dt * 1.6));
    this.renderer.toneMappingExposure = this.base * this.current;
  }

  /** Mede desenhando a cena sem a água numa miniatura. */
  measure(scene: THREE.Scene, camera: THREE.Camera, now: number, hide: readonly THREE.Object3D[]): void {
    this.last = now;
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const autoShadow = r.shadowMap.autoUpdate;
    const vis = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.rt);
    r.render(scene, camera);
    r.setRenderTarget(prev);
    r.shadowMap.autoUpdate = autoShadow;
    hide.forEach((o, i) => (o.visible = vis[i]!));
    this.read();
  }

  private read(): void {
    this.pending = true;
    this.renderer.readRenderTargetPixelsAsync(this.rt, 0, 0, MEASURE_W, MEASURE_H, this.buf)
      .then(() => {
        const avg = logAverageLuminance(this.buf, THREE.DataUtils.fromHalfFloat);
        this.lastAverage = avg;
        if (avg > 0) this.settle(avg);
      })
      .catch(() => {
        // contexto perdido ou leitura indisponível: mantém a exposição atual
      })
      .finally(() => (this.pending = false));
  }

  dispose(): void {
    this.rt.dispose();
    (this.quad?.material as THREE.Material | undefined)?.dispose();
    this.quad?.dispose();
  }
}

/**
 * Sombras que acompanham a câmera: o volume de sombra do sol cobre só a área visível (e cresce
 * com o zoom), então a mesma resolução de mapa de sombra fica bem mais nítida perto do jogador.
 * O centro é "encaixado" na grade de texels para a sombra não tremer quando a câmera anda.
 */
export class ShadowFollow {
  private half = 0;

  constructor(
    private readonly sun: THREE.DirectionalLight,
    private readonly sunDir: THREE.Vector3,
    private readonly maxHalf: number,
  ) {}

  update(target: THREE.Vector3, distance: number): void {
    const half = THREE.MathUtils.clamp(Math.ceil(distance * 1.15 / 4) * 4, 24, this.maxHalf);
    const sc = this.sun.shadow.camera;
    if (half !== this.half) {
      this.half = half;
      sc.left = -half;
      sc.right = half;
      sc.top = half;
      sc.bottom = -half;
      sc.updateProjectionMatrix();
    }
    const texel = (half * 2) / this.sun.shadow.mapSize.x;
    const x = Math.round(target.x / texel) * texel;
    const z = Math.round(target.z / texel) * texel;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + this.sunDir.x * 120, this.sunDir.y * 120, z + this.sunDir.z * 120);
  }
}

/**
 * Sonda de ambiente: a cada poucos segundos (se a câmera andou), captura, uma face por quadro, um cubo de 64 px do
 * cenário em volta do ponto observado e o usa como mapa de ambiente. Vidros, metais e água
 * passam a refletir o terreno, as árvores e os prédios reais da região, não só o céu.
 */
export class EnvironmentProbe {
  private readonly cubeRT: THREE.WebGLCubeRenderTarget;
  private readonly cam: THREE.CubeCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private env: THREE.WebGLRenderTarget | null = null;
  private last = -Infinity;
  private readonly at = new THREE.Vector3(Infinity, 0, 0);

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    /** Resolução do cubo (Ultra+: 128, reflexos mais nítidos) e intervalo mínimo entre capturas. */
    size = 64,
    private readonly interval = 2500,
  ) {
    this.cubeRT = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
    this.cam = new THREE.CubeCamera(1, 400, this.cubeRT);
    this.pmrem = new THREE.PMREMGenerator(renderer);
  }

  /** A próxima chamada de `update` vai capturar (passou o intervalo e a câmera andou)? */
  due(target: THREE.Vector3, now: number): boolean {
    return !(now - this.last < this.interval || this.at.distanceToSquared(target) < 64);
  }

  /** Passo da captura em andamento: 0 a 5, as faces do cubo; 6, o filtro; −1, parada. */
  private step = -1;

  /** Contexto gráfico devolvido: o que foi capturado se perdeu, e a próxima folga captura de novo, mesmo com a câmera parada. */
  reset(): void {
    this.step = -1;
    this.last = -Infinity;
    this.at.set(Infinity, 0, 0);
  }

  /** Há uma captura em andamento? (o próximo passo cabe em qualquer quadro com folga) */
  get busy(): boolean {
    return this.step >= 0;
  }

  /** O próximo passo desenha a cena? (precisa da decoração em volta inteira) */
  get drawsScene(): boolean {
    return this.step < 6;
  }

  /** Começa uma captura (se for a hora); os passos vêm um por quadro em `advance`. */
  begin(target: THREE.Vector3, now: number): boolean {
    if (this.busy || !this.due(target, now)) return false;
    this.last = now;
    this.at.copy(target);
    this.cam.position.set(target.x, 7, target.z);
    this.cam.updateMatrixWorld();
    if (this.cam.coordinateSystem !== this.renderer.coordinateSystem) {
      this.cam.coordinateSystem = this.renderer.coordinateSystem;
      this.cam.updateCoordinateSystem();
    }
    this.step = 0;
    return true;
  }

  /**
   * Um passo da captura (26/12): uma face do cubo ou o filtro final. Antes as seis faces e o filtro caíam no mesmo quadro (sete
   * desenhos da cena de uma vez: um engasgo a cada captura). O mapa de ambiente só troca no fim, inteiro. Devolve true ao trocar.
   */
  advance(hide: readonly THREE.Object3D[]): boolean {
    if (this.step < 0) return false;
    const r = this.renderer;
    if (this.step === 6) {
      this.step = -1;
      // sempre a mesma textura (28/12): uma nova a cada captura fazia todos os materiais escolherem o programa de novo no mesmo quadro
      this.env = this.pmrem.fromCubemap(this.cubeRT.texture, this.env);
      this.scene.environment = this.env.texture;
      return true;
    }
    const vis = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    const autoShadow = r.shadowMap.autoUpdate;
    const prev = r.getRenderTarget();
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.cubeRT, this.step);
    r.render(this.scene, this.cam.children[this.step] as THREE.PerspectiveCamera);
    r.setRenderTarget(prev);
    r.shadowMap.autoUpdate = autoShadow;
    hide.forEach((o, i) => (o.visible = vis[i]!));
    this.step++;
    return false;
  }

  dispose(): void {
    this.env?.dispose();
    this.cubeRT.dispose();
    this.pmrem.dispose();
  }
}
