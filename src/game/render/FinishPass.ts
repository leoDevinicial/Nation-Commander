import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Acabamento da imagem (06/12): um passe só, depois do OutputPass (imagem já em sRGB), com quatro efeitos opcionais
 * que o jogador liga e desliga na hora:
 * - nitidez: realça as arestas (diferença do pixel para a média dos vizinhos, com limite para não criar halos);
 * - miniatura (tilt-shift): desfoca o alto e a base da tela em disco, com a faixa do meio nítida;
 * - cor cinematográfica: curva de contraste suave, cor mais viva nas áreas apagadas, sombras um pouco frias e luz quente;
 * - vinheta: escurece de leve os cantos.
 * Um pontilhado de 1/255 no fim evita faixas no céu e na névoa.
 */
export interface FinishFlags {
  grade: boolean;
  vignette: boolean;
  sharpen: boolean;
  tiltShift: boolean;
}

export class FinishPass extends Pass {
  private readonly material: THREE.ShaderMaterial;
  private readonly quad: FullScreenQuad;

  constructor(flags: FinishFlags) {
    super();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uTexel: { value: new THREE.Vector2(1, 1) },
        uAspect: { value: 1 },
        uGrade: { value: 0 },
        uVignette: { value: 0 },
        uSharpen: { value: 0 },
        uTilt: { value: 0 },
        uTiltRadius: { value: 3 },
      },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform vec2 uTexel;
        uniform float uAspect, uGrade, uVignette, uSharpen, uTilt, uTiltRadius;
        varying vec2 vUv;

        float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

        void main() {
          vec3 c = texture2D(tDiffuse, vUv).rgb;

          // miniatura: raio do desfoque cresce do centro (faixa nítida de ~40% da altura) para o alto e a base
          if (uTilt > 0.5) {
            float d = abs(vUv.y - 0.5) * 2.0;
            float r = smoothstep(0.38, 1.0, d) * uTiltRadius;
            if (r > 0.25) {
              vec3 acc = c;
              float wsum = 1.0;
              // disco de 16 amostras em espiral (ângulo de ouro)
              for (int i = 1; i <= 16; i++) {
                float fi = float(i);
                float a = fi * 2.39996;
                float rr = sqrt(fi / 16.0) * r;
                vec2 o = vec2(cos(a), sin(a)) * rr * uTexel;
                acc += texture2D(tDiffuse, vUv + o).rgb;
                wsum += 1.0;
              }
              c = acc / wsum;
            }
          }

          // nitidez: só na faixa nítida quando a miniatura está ligada
          if (uSharpen > 0.0) {
            vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb;
            vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
            vec3 e = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb;
            vec3 w = texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb;
            vec3 avg = (n + s + e + w) * 0.25;
            vec3 detail = clamp(c - avg, -0.08, 0.08);
            float keep = uTilt > 0.5 ? 1.0 - smoothstep(0.3, 0.6, abs(vUv.y - 0.5) * 2.0) : 1.0;
            c += detail * uSharpen * keep;
          }

          if (uGrade > 0.0) {
            // contraste em S (suave) em volta do meio-tom
            vec3 sc = c * c * (3.0 - 2.0 * c);
            c = mix(c, sc, 0.22);
            // vivacidade: aumenta mais a saturação do que está apagado
            float l = luma(c);
            float sat = max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
            c = mix(vec3(l), c, 1.0 + 0.22 * (1.0 - sat));
            // tom: sombras levemente frias, luz levemente quente
            c += vec3(-0.012, 0.004, 0.022) * (1.0 - l) * (1.0 - l);
            c += vec3(0.030, 0.014, -0.018) * l * l;
          }

          if (uVignette > 0.0) {
            vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
            float v = smoothstep(1.05, 0.35, length(p) * 1.15);
            c *= mix(1.0, v, 0.32);
          }

          c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
          gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
    this.setFlags(flags);
  }

  setFlags(f: FinishFlags): void {
    const u = this.material.uniforms;
    u.uGrade!.value = f.grade ? 1 : 0;
    u.uVignette!.value = f.vignette ? 1 : 0;
    u.uSharpen!.value = f.sharpen ? 0.9 : 0;
    u.uTilt!.value = f.tiltShift ? 1 : 0;
    this.enabled = f.grade || f.vignette || f.sharpen || f.tiltShift;
  }

  get active(): boolean {
    return this.enabled;
  }

  setSize(w: number, h: number): void {
    this.material.uniforms.uTexel!.value.set(1 / Math.max(1, w), 1 / Math.max(1, h));
    this.material.uniforms.uAspect!.value = w / Math.max(1, h);
    // desfoque proporcional à resolução (o mesmo desfoque visível em 1080p e em 4K)
    this.material.uniforms.uTiltRadius!.value = Math.max(2, (h / 1080) * 5);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    this.material.uniforms.tDiffuse!.value = readBuffer.texture;
    if (this.renderToScreen) renderer.setRenderTarget(null);
    else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
    }
    this.quad.render(renderer);
  }

  dispose(): void {
    this.material.dispose();
    this.quad.dispose();
  }
}
