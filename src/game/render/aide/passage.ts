/**
 * Passagem entre um rosto e o mapa (29/12): o quadro do rosto é guardado e se desfaz por cima do mapa vivo. O escuro cede primeiro e as luzes ficam
 * por último; o mapa começa na luz do lugar de onde a câmera veio e clareia aos poucos.
 */
import * as THREE from 'three';

const VERT = 'varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

export class Passage {
  private shot: THREE.FramebufferTexture | null = null;
  private readonly cam = new THREE.Camera();
  private readonly size = new THREE.Vector2();
  private readonly plane = new THREE.PlaneGeometry(2, 2);
  // já vem com o tom e a cor da tela: sai como entrou. O que sobra do mapa vai no alfa
  private readonly melt = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, uGone: { value: 0 }, uDust: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
uniform sampler2D map; uniform float uGone, uDust, uTime, uAspect; varying vec2 vAt;
float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + 1.0 ), f.x ), f.y ); }
void main() {
	vec3 c = texture2D( map, vAt ).rgb;
	vec2 p = vec2( vAt.x * uAspect, vAt.y ) * 2.6 + vec2( uTime * 0.5, 0.0 );
	float n = noise( p ) * 0.6 + noise( p * 2.3 + 7.0 ) * 0.4;
	float key = mix( min( 1.0, dot( c, vec3( 0.3, 0.6, 0.1 ) ) * 1.3 ), n, uDust ) * 0.55;
	float left = 1.0 - smoothstep( key, key + 0.45, uGone );
	gl_FragColor = vec4( c * left, 1.0 - left );
}`,
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.SrcAlphaFactor,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  /** Multiplica o mapa pela luz do lugar anterior. */
  private readonly light = new THREE.ShaderMaterial({
    uniforms: { uTint: { value: new THREE.Vector3(1, 1, 1) } },
    vertexShader: VERT,
    fragmentShader: `uniform vec3 uTint; varying vec2 vAt; void main() { vec2 p = vAt - 0.5; gl_FragColor = vec4( pow( uTint, vec3( 1.0 + 1.6 * dot( p, p ) ) ), 1.0 ); }`,
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly quads = [this.light, this.melt].map((m) => {
    const q = new THREE.Mesh(this.plane, m);
    q.frustumCulled = false;
    return q;
  });

  constructor(private readonly gl: THREE.WebGLRenderer) {}

  /** Compila atrás da cobertura de carregamento. */
  async warm(): Promise<void> {
    this.fit();
    await Promise.all(this.quads.map((q) => this.gl.compileAsync(q, this.cam)));
  }

  private fit(): THREE.FramebufferTexture {
    const { size } = this;
    this.gl.getDrawingBufferSize(size);
    if (this.shot?.image.width === size.x && this.shot.image.height === size.y) return this.shot;
    this.shot?.dispose();
    this.shot = new THREE.FramebufferTexture(size.x, size.y);
    // a tela do jogo pode não ter alfa, e aí a cópia só é aceita sem ele
    this.shot.format = THREE.RGBFormat;
    this.shot.internalFormat = 'RGB8';
    this.melt.uniforms.map!.value = this.shot;
    this.melt.uniforms.uAspect!.value = size.x / size.y;
    return this.shot;
  }

  /** Guarda o que está na tela agora. */
  keep(): void {
    this.gl.copyFramebufferToTexture(this.fit());
  }

  /** Por cima do mapa já desenhado: a luz (`tint`, 1 = nenhuma) e o que resta do rosto (`gone` de 0 a 1). */
  lay(tint: readonly [number, number, number] | null, gone: number, dust: number, time: number): void {
    const { gl, light, melt } = this;
    const auto = gl.autoClear;
    gl.autoClear = false;
    gl.setRenderTarget(null);
    if (tint) {
      (light.uniforms.uTint!.value as THREE.Vector3).set(...tint);
      gl.render(this.quads[0]!, this.cam);
    }
    if (gone < 1) {
      Object.assign(melt.uniforms.uGone!, { value: gone });
      Object.assign(melt.uniforms.uDust!, { value: dust });
      Object.assign(melt.uniforms.uTime!, { value: time });
      gl.render(this.quads[1]!, this.cam);
    }
    gl.autoClear = auto;
  }

  dispose(): void {
    this.shot?.dispose();
    this.plane.dispose();
    this.light.dispose();
    this.melt.dispose();
  }
}
