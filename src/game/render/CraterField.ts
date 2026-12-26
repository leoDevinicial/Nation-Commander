import * as THREE from 'three';

/**
 * Crateras do campo de batalha (26/12, só na Grande Guerra). Cada granada deixa um buraco com borda erguida e terra jogada
 * em volta, que fica minutos no chão: quem passa horas brigando pelo mesmo lugar o transforma no terreno das fotos.
 *
 * Um desenho só para todas. A mistura multiplica o chão que já está desenhado (`2 × origem × destino`; 0,5 é neutro):
 * luz, noite, neve e névoa de guerra valem sozinhas, sem textura nova nem material iluminado.
 */
const vertex = /* glsl */ `
  attribute vec4 aAt;   // centro e raio
  attribute vec3 aInfo; // semente, quando nasceu, quanto dura
  uniform float uNow;
  varying vec2 vP;
  varying float vSeed;
  varying float vK;
  void main() {
    vP = position.xz * 2.6;
    vSeed = aInfo.x;
    float age = uNow - aInfo.y;
    vK = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(aInfo.z * 0.6, aInfo.z, age));
    vec3 w = aAt.xyz + vec3(position.x, 0.0, position.z) * 2.6 * aAt.w;
    if (vK <= 0.0) w = vec3(0.0, -50.0, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }`;

const fragment = /* glsl */ `
  uniform vec2 uSun;
  varying vec2 vP;
  varying float vSeed;
  varying float vK;
  // altura do buraco (1 = raio): bacia, borda e a terra jogada em raios
  float height(vec2 p) {
    float a = atan(p.y, p.x);
    float wob = 1.0 + 0.13 * sin(a * 3.0 + vSeed) + 0.07 * sin(a * 7.0 + vSeed * 1.7);
    float q = length(p) / wob;
    float bowl = -0.62 * (1.0 - smoothstep(0.0, 0.95, q));
    float rim = 0.26 * exp(-pow((q - 1.08) / 0.3, 2.0));
    float rays = max(0.0, sin(a * 9.0 + vSeed * 2.3) * 0.6 + sin(a * 17.0 + vSeed) * 0.4);
    return bowl + rim + 0.035 * rays * (1.0 - smoothstep(1.1, 2.3, q)) * smoothstep(0.9, 1.3, q);
  }
  void main() {
    if (vK <= 0.003) discard;
    float d = length(vP);
    if (d > 2.55) discard;
    float e = 0.05;
    vec2 g = vec2(height(vP + vec2(e, 0.0)) - height(vP - vec2(e, 0.0)), height(vP + vec2(0.0, e)) - height(vP - vec2(0.0, e))) / (2.0 * e);
    // encosta virada para o sol clareia, a outra escurece
    float lit = clamp(-dot(g, uSun) * 0.2, -0.14, 0.06);
    float a = atan(vP.y, vP.x);
    float rays = max(0.0, sin(a * 9.0 + vSeed * 2.3) * 0.6 + sin(a * 17.0 + vSeed) * 0.4);
    // terra revolvida (mais escura e úmida) no buraco e em volta; queimado no fundo
    float soil = max(1.0 - smoothstep(0.95, 1.9, d), rays * (1.0 - smoothstep(1.2, 2.4, d)) * 0.45);
    vec3 c = mix(vec3(0.5), vec3(0.325, 0.3, 0.285), soil);
    c *= 1.0 - 0.42 * (1.0 - smoothstep(0.15, 0.8, d));
    c = clamp(c + lit, 0.06, 0.85);
    gl_FragColor = vec4(mix(vec3(0.5), c, vK), 1.0);
  }`;

export class CraterField {
  readonly mesh: THREE.Mesh;
  private readonly at: THREE.InstancedBufferAttribute;
  private readonly info: THREE.InstancedBufferAttribute;
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private next = 0;
  private now = 0;
  private used = 0;

  constructor(
    readonly capacity: number,
    /** Altura do chão desenhado. */
    private readonly ground: (x: number, z: number) => number,
    sun: { x: number; z: number },
  ) {
    const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.getAttribute('position'));
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('aAt', this.at);
    this.geo.setAttribute('aInfo', this.info);
    this.geo.instanceCount = 0;
    const l = Math.hypot(sun.x, sun.z) || 1;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uNow: { value: 0 }, uSun: { value: new THREE.Vector2(sun.x / l, sun.z / l) } },
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      blending: THREE.CustomBlending,
      blendSrc: THREE.DstColorFactor,
      blendDst: THREE.SrcColorFactor,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.name = 'crateras';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    // visível desde o começo, com zero crateras: o shader compila no carregamento, e não na primeira explosão
  }

  get count(): number {
    return this.used;
  }

  /** Abre uma cratera de raio `r` que dura `life` segundos (sem vaga, a mais antiga cede a dela). */
  add(x: number, z: number, r: number, life: number): void {
    // tiro no mesmo buraco: a cratera maior fica (e recomeça a contar), sem uma por cima da outra até o chão virar preto
    let i = -1;
    for (let k = 0; k < this.used && i < 0; k++) {
      const R = this.at.getW(k);
      if (this.now - this.info.getY(k) > this.info.getZ(k)) continue;
      if (Math.hypot(this.at.getX(k) - x, this.at.getZ(k) - z) > 0.75 * Math.max(R, r)) continue;
      if (R >= r) {
        // já inteira no chão: só dura mais (o nascimento fica, para não piscar)
        this.info.setZ(k, Math.max(this.info.getZ(k), this.now - this.info.getY(k) + life));
        this.info.needsUpdate = true;
        return;
      }
      i = k;
    }
    if (i < 0) {
      i = this.next;
      this.next = (this.next + 1) % this.capacity;
      this.used = Math.min(this.capacity, this.used + 1);
    }
    // o meio do quadrado assenta no ponto mais alto em volta, para a encosta não engolir a borda
    const y = Math.max(this.ground(x, z), this.ground(x + r, z), this.ground(x - r, z), this.ground(x, z + r), this.ground(x, z - r));
    this.at.setXYZW(i, x, y + 0.05, z, r);
    this.info.setXYZ(i, Math.random() * 100, this.now, life);
    this.at.needsUpdate = this.info.needsUpdate = true;
    this.geo.instanceCount = this.used;
  }

  update(dt: number): void {
    this.now += dt;
    this.mat.uniforms.uNow!.value = this.now;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
