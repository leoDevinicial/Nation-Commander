import * as THREE from 'three';
import { dropDepth } from './dropDepth.ts';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Corrente de passes da tela (26/12), no lugar do `EffectComposer` do three.js. A imagem é a mesma; muda onde ela é guardada:
 *
 * - só a cena é desenhada com 4 amostras por pixel. No compositor do three.js os dois alvos herdavam as 4 amostras e a
 *   profundidade, então cada efeito de tela cheia (oclusão, feixes, exposição, tons…) escrevia quatro vezes cada pixel e
 *   ainda juntava as quatro no fim, para guardar quatro valores iguais;
 * - os alvos dos efeitos têm uma amostra e nenhuma profundidade, e só existem depois do primeiro uso.
 */
export class PassChain {
  /** Cena com antisserrilhado; a textura dela é a imagem em luz real antes dos efeitos (a exposição lê daqui). */
  readonly scene: THREE.WebGLRenderTarget;
  private readonly a: THREE.WebGLRenderTarget;
  private readonly b: THREE.WebGLRenderTarget;
  private readonly passes: Pass[] = [];
  /** Chamado com a cena pronta e antes de qualquer efeito (a exposição mede aqui). */
  onScene: (() => void) | null = null;
  private w = 1;
  private h = 1;
  private ratio = 1;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    samples: number,
  ) {
    this.scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, resolveDepthBuffer: false });
    this.scene.texture.name = 'nc.cena';
    this.a = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.b = this.a.clone();
  }

  addPass(p: Pass): void {
    this.passes.push(p);
    p.setSize(this.w * this.ratio, this.h * this.ratio);
  }

  setSize(w: number, h: number, ratio: number): void {
    if (w === this.w && h === this.h && ratio === this.ratio) return;
    this.w = w;
    this.h = h;
    this.ratio = ratio;
    const pw = w * ratio;
    const ph = h * ratio;
    for (const t of [this.scene, this.a, this.b]) t.setSize(pw, ph);
    for (const p of this.passes) p.setSize(pw, ph);
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const autoClear = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(this.scene);
    r.clear();
    r.render(scene, camera);
    // a cena já está na textura: a profundidade não serve mais
    dropDepth(r);
    r.autoClear = autoClear;
    this.onScene?.();
    let read = this.scene;
    let write = this.a;
    let last = this.passes.length - 1;
    while (last >= 0 && !this.passes[last]!.enabled) last--;
    for (let i = 0; i <= last; i++) {
      const p = this.passes[i]!;
      if (!p.enabled) continue;
      p.renderToScreen = i === last;
      p.render(r, write, read, 0, false);
      if (!p.needsSwap) continue;
      read = write;
      write = read === this.a ? this.b : this.a;
    }
    r.setRenderTarget(prev);
  }

  dispose(): void {
    this.scene.dispose();
    this.a.dispose();
    this.b.dispose();
  }
}

/** Oclusão multiplicada sobre a imagem numa passada (antes eram duas: cópia e mistura). */
export class AoBlendPass extends Pass {
  private readonly mat: THREE.ShaderMaterial;
  private readonly quad: FullScreenQuad;

  constructor(ao: THREE.Texture) {
    super();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tAo: { value: ao } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform sampler2D tAo; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv) * texture2D(tAo, vUv); }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    this.mat.uniforms.tDiffuse!.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.mat.dispose();
    this.quad.dispose();
  }
}
