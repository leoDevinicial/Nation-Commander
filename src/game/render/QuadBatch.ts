import * as THREE from 'three';
import { InstanceArena, type Slot } from './instanceArena.ts';

/**
 * Baforadas, clarões e manchas em lote (26/12). Cada baforada de fumaça de projétil ou de chaminé, cada clarão e cada mancha
 * de queimado era um desenho à parte: numa batalha passavam de 300 por passe. Aqui os quadrados vizinhos na ordem de desenho
 * saem juntos, com a mesma conta de cor do three.js (`SpriteMaterial` e `MeshBasicMaterial`).
 *
 * A ordem nunca muda: o `FrameScene` já entrega os transparentes ordenados do fundo para a frente, e só entram no mesmo
 * lote os que são vizinhos nessa ordem. Mistura normal e aditiva cabem no mesmo desenho com a cor pré-multiplicada (a
 * aditiva não cobre o fundo: alfa zero).
 */
const MAX_MAPS = 8;
/** Números por quadrado: centro + mapa, eixo x + opacidade, eixo y + tipo, cor + névoa. */
const STRIDE = 16;
/** Abaixo disso, o desenho comum custa o mesmo. */
export const MIN_RUN = 3;

const BILLBOARD = 1;
const ADDITIVE = 2;
const ONE_SIDED = 4;

interface Corners {
  c: THREE.Vector3;
  x: THREE.Vector3;
  y: THREE.Vector3;
}

const noRender = THREE.Object3D.prototype.onBeforeRender;
const noCompile = THREE.Material.prototype.onBeforeCompile;
const cornersOf = new WeakMap<THREE.BufferGeometry, Corners | null>();

/** Centro e lados de um plano de quatro vértices com as coordenadas de textura do three.js (null: não é um). */
function planeCorners(g: THREE.BufferGeometry): Corners | null {
  let r = cornersOf.get(g);
  if (r !== undefined) return r;
  r = null;
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  if (g.type === 'PlaneGeometry' && p?.count === 4 && uv?.count === 4 && g.index?.count === 6 && !g.attributes.color) {
    const uvOk = [0, 1, 1, 1, 0, 0, 1, 0].every((v, i) => Math.abs((i % 2 ? uv.getY(i >> 1) : uv.getX(i >> 1)) - v) < 1e-6);
    if (uvOk) {
      const v = [0, 1, 2, 3].map((i) => new THREE.Vector3().fromBufferAttribute(p, i));
      r = { c: v[1]!.clone().add(v[2]!).multiplyScalar(0.5), x: v[1]!.clone().sub(v[0]!), y: v[0]!.clone().sub(v[2]!) };
    }
  }
  cornersOf.set(g, r);
  return r;
}

const plainMap = (t: THREE.Texture | null): boolean => !!t && t.offset.x === 0 && t.offset.y === 0 && t.repeat.x === 1 && t.repeat.y === 1 && t.rotation === 0 && t.channel === 0;

/** O objeto pode sair no lote com exatamente a mesma imagem? */
export function batchable(o: THREE.Object3D): boolean {
  const m = (o as THREE.Mesh).material as THREE.SpriteMaterial | THREE.MeshBasicMaterial;
  if (!m || Array.isArray(m) || !m.transparent || m.depthWrite || !m.depthTest || !m.toneMapped || m.premultipliedAlpha || m.alphaTest > 0 || m.alphaMap) return false;
  if (m.depthFunc !== THREE.LessEqualDepth || m.stencilWrite || !m.colorWrite || m.polygonOffset || m.alphaHash || m.onBeforeCompile !== noCompile || o.onBeforeRender !== noRender || o.children.length) return false;
  if (m.blending !== THREE.NormalBlending && m.blending !== THREE.AdditiveBlending) return false;
  if (!plainMap(m.map)) return false;
  if ((o as THREE.Sprite).isSprite) {
    const c = (o as THREE.Sprite).center;
    return (m as THREE.SpriteMaterial).isSpriteMaterial === true && (m as THREE.SpriteMaterial).sizeAttenuation && c.x === 0.5 && c.y === 0.5;
  }
  const b = m as THREE.MeshBasicMaterial;
  return b.isMeshBasicMaterial === true && !(o as THREE.InstancedMesh).isInstancedMesh && !b.wireframe && !b.envMap && !b.aoMap && !b.lightMap && !b.specularMap && !b.vertexColors && b.side !== THREE.BackSide && planeCorners((o as THREE.Mesh).geometry) !== null;
}

const vertexShader = /* glsl */ `
  attribute vec4 aC;
  attribute vec4 aX;
  attribute vec4 aY;
  attribute vec4 aTint;
  varying vec2 vUv;
  varying vec4 vTint;
  flat varying ivec2 vKind;
  flat varying float vFogOn;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    int kind = int(aY.w + 0.5);
    vTint = vec4(aTint.rgb, aX.w);
    vFogOn = aTint.w;
    vKind = ivec2(int(aC.w + 0.5), kind);
    vec4 mvPosition;
    if ((kind & ${BILLBOARD}) != 0) {
      mvPosition = viewMatrix * vec4(aC.xyz, 1.0);
      mvPosition.xy += aX.xy * position.x + aY.xy * position.y;
    } else {
      mvPosition = viewMatrix * vec4(aC.xyz + aX.xyz * position.x + aY.xyz * position.y, 1.0);
    }
    gl_Position = projectionMatrix * mvPosition;
    // plano de uma face só, visto por trás: some, como no desenho comum
    if ((kind & ${ONE_SIDED}) != 0 && dot(cross(aX.xyz, aY.xyz), cameraPosition - aC.xyz) <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    #include <fog_vertex>
  }`;

const fragmentShader = /* glsl */ `
  ${Array.from({ length: MAX_MAPS }, (_, i) => `uniform sampler2D uMap${i};`).join('\n  ')}
  varying vec2 vUv;
  varying vec4 vTint;
  flat varying ivec2 vKind;
  flat varying float vFogOn;
  #include <common>
  #include <fog_pars_fragment>
  vec4 pick(int k, vec2 uv, vec2 dx, vec2 dy) {
    ${Array.from({ length: MAX_MAPS - 1 }, (_, i) => `if (k == ${i}) return textureGrad(uMap${i}, uv, dx, dy);`).join('\n    ')}
    return textureGrad(uMap${MAX_MAPS - 1}, uv, dx, dy);
  }
  void main() {
    vec4 tex = pick(vKind.x, vUv, dFdx(vUv), dFdy(vUv));
    gl_FragColor = vec4(vTint.rgb * tex.rgb, vTint.a * tex.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    vec3 clean = gl_FragColor.rgb;
    #include <fog_fragment>
    vec3 col = vFogOn > 0.5 ? gl_FragColor.rgb : clean;
    gl_FragColor = vec4(col * gl_FragColor.a, (vKind.y & ${ADDITIVE}) != 0 ? 0.0 : gl_FragColor.a);
  }`;

const QUAD = ['aC', 'aX', 'aY', 'aTint'];

class Run {
  readonly mesh: THREE.Mesh;
  /** Os números do lote, no mesmo terreno das tropas: vão à placa no mesmo envio. */
  private slot: Slot;
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private readonly maps: THREE.Texture[] = [];
  private n = 0;

  constructor(
    quad: THREE.BufferGeometry,
    blank: THREE.Texture,
    private readonly arena: InstanceArena,
  ) {
    this.slot = arena.take(STRIDE, 8);
    this.geo.setAttribute('position', quad.attributes.position!);
    this.geo.setAttribute('uv', quad.attributes.uv!);
    this.geo.setIndex(quad.index);
    const uniforms: Record<string, THREE.IUniform> = THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
    for (let i = 0; i < MAX_MAPS; i++) uniforms[`uMap${i}`] = { value: blank };
    this.mat = new THREE.ShaderMaterial({
      name: 'NcQuads',
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      fog: true,
      // o lado de trás já some no vértice
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.bind();
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.name = 'quads';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    // a esfera nunca é usada, mas o three.js a pediria para ordenar
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  }

  private bind(): void {
    QUAD.forEach((name, i) => this.geo.setAttribute(name, this.slot.attribute(4, i * 4)));
  }

  begin(): void {
    this.n = 0;
    this.maps.length = 0;
  }

  /** Falso quando a textura não cabe mais neste lote. */
  add(o: THREE.Object3D): boolean {
    const m = (o as THREE.Mesh).material as THREE.SpriteMaterial | THREE.MeshBasicMaterial;
    let k = this.maps.indexOf(m.map!);
    if (k < 0) {
      if (this.maps.length >= MAX_MAPS) return false;
      k = this.maps.push(m.map!) - 1;
    }
    const at = this.n * STRIDE;
    if (this.n >= this.slot.cap) {
      this.slot = this.arena.grow(this.slot, this.n + 1, this.n);
      this.bind();
    }
    const d = this.slot.view;
    const e = o.matrixWorld.elements;
    let kind = m.blending === THREE.AdditiveBlending ? ADDITIVE : 0;
    if ((o as THREE.Sprite).isSprite) {
      kind |= BILLBOARD;
      const sx = Math.hypot(e[0]!, e[1]!, e[2]!);
      const sy = Math.hypot(e[4]!, e[5]!, e[6]!);
      const r = (m as THREE.SpriteMaterial).rotation;
      const cos = Math.cos(r);
      const sin = Math.sin(r);
      d[at] = e[12]!;
      d[at + 1] = e[13]!;
      d[at + 2] = e[14]!;
      d[at + 4] = cos * sx;
      d[at + 5] = sin * sx;
      d[at + 6] = 0;
      d[at + 8] = -sin * sy;
      d[at + 9] = cos * sy;
      d[at + 10] = 0;
    } else {
      if (m.side === THREE.FrontSide) kind |= ONE_SIDED;
      const { c, x, y } = planeCorners((o as THREE.Mesh).geometry)!;
      for (let i = 0; i < 3; i++) {
        const a = e[i]!;
        const b = e[4 + i]!;
        const g = e[8 + i]!;
        d[at + i] = a * c.x + b * c.y + g * c.z + e[12 + i]!;
        d[at + 4 + i] = a * x.x + b * x.y + g * x.z;
        d[at + 8 + i] = a * y.x + b * y.y + g * y.z;
      }
    }
    d[at + 3] = k;
    d[at + 7] = m.opacity;
    d[at + 11] = kind;
    d[at + 12] = m.color.r;
    d[at + 13] = m.color.g;
    d[at + 14] = m.color.b;
    d[at + 15] = m.fog ? 1 : 0;
    this.n++;
    return true;
  }

  end(blank: THREE.Texture): void {
    this.geo.instanceCount = this.n;
    if (this.n) this.slot.touch();
    for (let i = 0; i < MAX_MAPS; i++) this.mat.uniforms[`uMap${i}`]!.value = this.maps[i] ?? blank;
  }

  dispose(): void {
    // a página é de todos: sai da geometria antes de o three.js apagar os buffers dela
    for (const name of QUAD) this.geo.deleteAttribute(name);
    this.arena.give(this.slot);
    this.geo.dispose();
    this.mat.dispose();
  }
}

export class QuadBatch {
  private readonly quad = new THREE.PlaneGeometry(1, 1);
  private readonly blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  private readonly runs: Run[] = [];
  private used = 0;

  constructor(private readonly arena = new InstanceArena()) {
    this.blank.needsUpdate = true;
  }

  /** Malha que segura o programa de vídeo desde o pré-aquecimento. */
  keeper(): THREE.Mesh {
    const r = this.run(0);
    r.begin();
    r.end(this.blank);
    return r.mesh;
  }

  private run(i: number): Run {
    return (this.runs[i] ??= new Run(this.quad, this.blank, this.arena));
  }

  begin(): void {
    this.used = 0;
  }

  /**
   * Junta os objetos `list[from..to)` (vizinhos na ordem de desenho) e põe as malhas dos lotes em `out`, na mesma ordem.
   */
  pack(list: readonly THREE.Object3D[], from: number, to: number, out: { add: (o: THREE.Object3D) => void }): void {
    let i = from;
    while (i < to) {
      const r = this.run(this.used++);
      r.begin();
      while (i < to && r.add(list[i]!)) i++;
      r.end(this.blank);
      out.add(r.mesh);
    }
  }

  /** Lotes no último quadro (diagnóstico). */
  get draws(): number {
    return this.used;
  }

  dispose(): void {
    for (const r of this.runs) r.dispose();
    this.runs.length = 0;
    this.quad.dispose();
    this.blank.dispose();
  }
}
