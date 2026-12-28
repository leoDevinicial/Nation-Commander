import * as THREE from 'three';
import { LaneBounds } from './laneBounds.ts';

/**
 * Poço de desenho (28/12, 3.8.0, só no computador). Os lotes já juntavam peças iguais, mas cada peça diferente (um telhado, uma
 * roda, um capacete) ainda era uma chamada por passe: numa partida longa, mais de mil por quadro, e cada uma troca de geometria,
 * de buffer e às vezes de programa. Aqui as geometrias que usam o mesmo material moram num buffer só, as matrizes de todas as
 * peças moram numa textura só, e uma chamada (`WEBGL_multi_draw`) desenha todas elas.
 *
 * A imagem é a mesma: mesmos vértices, mesmas matrizes, mesmo material. O shader só lê a matriz da textura em vez do atributo
 * (`batching_pars_vertex` e `batching_vertex`, trocados abaixo; o resto do shader enxerga `instanceMatrix` como sempre). Cada
 * lote continua sendo recortado pela câmera de cada passe, com a própria esfera.
 *
 * Sem a extensão, ou se a placa errar a prova (`poolSupported`), os lotes voltam a ser malhas instanciadas comuns.
 */

/** Largura da textura de matrizes, em texels (potência de dois: a conta no shader é um deslocamento de bits). */
const WIDTH = 1024;
const SHIFT = Math.log2(WIDTH);
const ROW = WIDTH * 4;
const START_ROWS = 32;
/** Vértices por página de geometria: as páginas nunca crescem (trocar o atributo de geometria já desenhada é proibido). */
const PAGE = 1 << 17;
/** A primeira página de cada conjunto de atributos: os conjuntos raros nunca passam dela, e reservar a grande custaria um engasgo. */
const FIRST_PAGE = 1 << 15;
/** Lotes por chamada, no começo. */
const SLOTS = 32;

// O three.js só passa por estes dois trechos quando a malha é `isBatchedMesh`, que no jogo é só a deste arquivo. Eles leem a
// matriz e entregam o resto do shader ao caminho das malhas instanciadas, que já está em todos os materiais.
const chunks = THREE.ShaderChunk as Record<string, string>;
chunks.batching_pars_vertex = /* glsl */ `
#ifdef USE_BATCHING
  #define NC_POOL
  uniform highp sampler2D batchingTexture;
  uniform highp usampler2D batchingIdTexture;
  vec4 ncTexel(const in int i) { return texelFetch(batchingTexture, ivec2(i & ${WIDTH - 1}, i >> ${SHIFT}), 0); }
  mat4 instanceMatrix;
  #undef USE_BATCHING
  #define USE_INSTANCING
#endif
`;
chunks.batching_vertex = /* glsl */ `
#ifdef NC_POOL
  uvec2 ncLane = texelFetch(batchingIdTexture, ivec2(gl_DrawID, 0), 0).rg;
  int ncAt = int(ncLane.r) + gl_InstanceID * 4;
  instanceMatrix = mat4(ncTexel(ncAt), ncTexel(ncAt + 1), ncTexel(ncAt + 2), ncTexel(ncAt + 3));
  #ifdef OBJ_WORLD
    int ncPart = int(ncLane.g) + gl_InstanceID * 3;
    aPartX = ncTexel(ncPart);
    aPartY = ncTexel(ncPart + 1);
    aPartZ = ncTexel(ncPart + 2);
  #endif
#endif
`;

interface MultiDraw {
  multiDrawArraysWEBGL: (mode: number, starts: Int32Array, so: number, counts: Int32Array, co: number, n: number) => void;
  multiDrawArraysInstancedWEBGL: (mode: number, starts: Int32Array, so: number, counts: Int32Array, co: number, instances: Int32Array, io: number, n: number) => void;
}
type Starts = Int32Array & { instances?: Int32Array };

/**
 * Prova rápida na placa: quatro pontos, dois desenhos de duas instâncias. Se algum não cair no lugar, o número do desenho ou o da
 * instância não funciona direito nesta máquina e o poço fica desligado.
 */
export function poolSupported(renderer: THREE.WebGLRenderer): boolean {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const ext = gl.getExtension?.('WEBGL_multi_draw') as MultiDraw | null;
  if (!ext || !ext.multiDrawArraysInstancedWEBGL || gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 4) return false;
  const made: (() => void)[] = [];
  try {
    const shader = (type: number, src: string): WebGLShader => {
      const s = gl.createShader(type)!;
      made.push(() => gl.deleteShader(s));
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const p = gl.createProgram()!;
    made.push(() => gl.deleteProgram(p));
    gl.attachShader(p, shader(gl.VERTEX_SHADER, '#version 300 es\n#extension GL_ANGLE_multi_draw : require\nvoid main() { gl_PointSize = 1.0; gl_Position = vec4((float(gl_DrawID * 2 + gl_InstanceID) + 0.5) / 2.0 - 1.0, 0.0, 0.0, 1.0); }'));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float;\nout vec4 c;\nvoid main() { c = vec4(1.0); }'));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false;
    const rb = gl.createRenderbuffer();
    const fb = gl.createFramebuffer();
    made.push(
      () => gl.deleteFramebuffer(fb),
      () => gl.deleteRenderbuffer(rb),
    );
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 5, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
    gl.viewport(0, 0, 4, 1);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindVertexArray(null);
    gl.useProgram(p);
    ext.multiDrawArraysInstancedWEBGL(gl.POINTS, new Int32Array(2), 0, new Int32Array([1, 1]), 0, new Int32Array([2, 2]), 0, 2);
    const px = new Uint8Array(20);
    gl.readPixels(0, 0, 5, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return px[0] === 255 && px[4] === 255 && px[8] === 255 && px[12] === 255 && px[16] === 0 && gl.getError() === gl.NO_ERROR;
  } catch {
    return false;
  } finally {
    gl.useProgram(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    for (const f of made) f();
    renderer.resetState();
  }
}

/** Espaço repartido em trechos: pega o primeiro que cabe e junta os vizinhos na devolução. */
export class Shelf {
  private readonly free: { at: number; n: number }[];

  constructor(size: number) {
    this.free = size ? [{ at: 0, n: size }] : [];
  }

  take(n: number): number {
    for (let i = 0; i < this.free.length; i++) {
      const f = this.free[i]!;
      if (f.n < n) continue;
      const at = f.at;
      f.at += n;
      f.n -= n;
      if (!f.n) this.free.splice(i, 1);
      return at;
    }
    return -1;
  }

  give(at: number, n: number): void {
    let i = 0;
    while (i < this.free.length && this.free[i]!.at < at) i++;
    this.free.splice(i, 0, { at, n });
    for (const k of [i, i - 1]) {
      const a = this.free[k];
      const b = this.free[k + 1];
      if (a && b && a.at + a.n === b.at) {
        a.n += b.n;
        this.free.splice(k + 1, 1);
      }
    }
  }
}

/** Matrizes de todas as peças do poço, numa textura de números; só as linhas que mudaram vão para a placa. */
class Store {
  data = new Float32Array(START_ROWS * ROW);
  texture = this.make();
  private rows = START_ROWS;
  private dirty = new Uint8Array(START_ROWS);
  private readonly shelf = new Shelf(START_ROWS * WIDTH);

  private make(): THREE.DataTexture {
    const t = new THREE.DataTexture(this.data, WIDTH, this.data.length / ROW, THREE.RGBAFormat, THREE.FloatType);
    t.needsUpdate = true;
    return t;
  }

  /** `n` texels seguidos. */
  take(n: number): number {
    let at = this.shelf.take(n);
    while (at < 0) {
      const old = this.data;
      const was = this.texture;
      this.data = new Float32Array(old.length * 2);
      this.data.set(old);
      this.shelf.give(this.rows * WIDTH, this.rows * WIDTH);
      this.rows *= 2;
      this.dirty = new Uint8Array(this.rows);
      this.texture = this.make();
      was.dispose();
      at = this.shelf.take(n);
    }
    return at;
  }

  give(at: number, n: number): void {
    this.shelf.give(at, n);
  }

  /** O número `i` mudou. */
  touch(i: number): void {
    this.dirty[(i / ROW) | 0] = 1;
  }

  touchRange(from: number, to: number): void {
    for (let r = (from / ROW) | 0; r * ROW < to; r++) this.dirty[r] = 1;
  }

  /**
   * Manda para a placa, numa chamada só, da primeira à última linha que mudou. O caminho do three.js faria uma por linha, e cada
   * uma custa caro no processo gráfico do navegador.
   */
  flush(renderer: THREE.WebGLRenderer): void {
    let from = -1;
    let to = 0;
    for (let r = 0; r < this.rows; r++) {
      if (!this.dirty[r]) continue;
      this.dirty[r] = 0;
      if (from < 0) from = r;
      to = r + 1;
    }
    if (from < 0) return;
    const made = (renderer.properties.get(this.texture) as { __webglTexture?: WebGLTexture }).__webglTexture;
    // textura nova (ou contexto restaurado): o three.js cria e manda inteira
    if (!made) {
      this.texture.needsUpdate = true;
      return;
    }
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const state = renderer.state as unknown as { bindTexture: (target: number, t: WebGLTexture) => void; pixelStorei: (k: number, v: number) => void };
    state.bindTexture(gl.TEXTURE_2D, made);
    state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false as unknown as number);
    state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false as unknown as number);
    state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, from, WIDTH, to - from, gl.RGBA, gl.FLOAT, this.data, from * ROW);
  }
}

type Raw = { array: THREE.TypedArray; stride: number; offset: number; size: number; normalized: boolean };
function raw(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Raw {
  const i = a as THREE.InterleavedBufferAttribute;
  return i.isInterleavedBufferAttribute
    ? { array: i.data.array as THREE.TypedArray, stride: i.data.stride, offset: i.offset, size: a.itemSize, normalized: a.normalized }
    : { array: a.array as THREE.TypedArray, stride: a.itemSize, offset: 0, size: a.itemSize, normalized: a.normalized };
}

/** Atributos que nem toda peça tem: o que falta entra zerado, que é o que a placa lê de um atributo ausente. */
const OPTIONAL: Record<string, number> = { aSurf: 2, aCamo: 1 };
/** Só as lê quem usa textura pelo mapa da peça (`MAPS`), que não entra no poço. */
const UNUSED = new Set(['uv', 'uv1', 'uv2']);
const MAPS = ['map', 'alphaMap', 'normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'lightMap', 'displacementMap'] as const;

interface Segment {
  page: Page;
  at: number;
  n: number;
  users: number;
}

/** Uma página de geometria: as peças com os mesmos atributos, uma atrás da outra. */
class Page {
  readonly geo = new THREE.BufferGeometry();
  readonly shelf: Shelf;
  readonly segments = new Map<THREE.BufferGeometry, Segment>();

  constructor(
    readonly sign: string,
    size: number,
    like: Map<string, Raw>,
  ) {
    this.shelf = new Shelf(size);
    for (const [name, r] of like) {
      const make = r.array.constructor as new (n: number) => THREE.TypedArray;
      this.geo.setAttribute(name, new THREE.BufferAttribute(new make(size * r.size), r.size, r.normalized));
    }
    // o recorte é do poço (por lote), nunca da geometria
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
  }

  put(src: THREE.BufferGeometry, from: Map<string, Raw>, n: number): Segment | null {
    const at = this.shelf.take(n);
    if (at < 0) return null;
    const index = src.index?.array;
    for (const [name, r] of from) {
      const a = this.geo.getAttribute(name) as THREE.BufferAttribute;
      const out = a.array;
      const { array, stride, offset, size } = r;
      if (array.length)
        for (let i = 0, o = at * size; i < n; i++) {
          let s = (index ? index[i]! : i) * stride + offset;
          for (let k = 0; k < size; k++) out[o++] = array[s++]!;
        }
      else out.fill(0, at * size, (at + n) * size);
      a.addUpdateRange(at * size, n * size);
      a.needsUpdate = true;
    }
    const seg = { page: this, at, n, users: 0 };
    this.segments.set(src, seg);
    return seg;
  }
}

const pv = new THREE.Matrix4();
const frustum = new THREE.Frustum();

/** Todos os lotes de um material numa página: uma chamada de desenho. Para o three.js, é uma `BatchedMesh`. */
class PoolMesh extends THREE.Mesh {
  readonly isBatchedMesh = true;
  readonly boundingSphere = new THREE.Sphere();
  readonly lanes: (PoolLane | null)[] = [];
  // o que o three.js lê de uma `BatchedMesh`
  _matricesTexture: THREE.DataTexture;
  _indirectTexture: THREE.DataTexture;
  readonly _colorsTexture = null;
  _multiDrawStarts: Starts;
  _multiDrawCounts: Int32Array;
  _multiDrawCount = 0;
  private cap = SLOTS;
  /** Começo de cada lote na textura: matrizes e peças no modelo. */
  private ids: Uint32Array;
  private readonly union = new LaneBounds();
  /**
   * Malha de cor cujos lotes também estão numa malha de forma (`DrawPool.shapes`): nos passes que só olham a forma (sombra,
   * oclusão, sol), o `FrameScene` usa a outra e esta fica de fora.
   */
  shaped = false;

  constructor(
    readonly page: Page,
    material: THREE.Material,
    cast: boolean,
    receive: boolean,
    private readonly store: Store,
  ) {
    super(page.geo, material);
    this.name = 'pool';
    this.castShadow = cast;
    this.receiveShadow = receive;
    this.matrixAutoUpdate = false;
    this.visible = false;
    this._matricesTexture = store.texture;
    this.ids = new Uint32Array(this.cap * 2);
    this._indirectTexture = this.idTexture();
    this._multiDrawStarts = this.starts();
    this._multiDrawCounts = new Int32Array(this.cap);
    this.onBeforeRender = (_r, _s, camera) => this.cull(camera);
    this.onBeforeShadow = (_r, _o, _c, camera) => this.cull(camera);
  }

  private starts(): Starts {
    const s: Starts = new Int32Array(this.cap);
    s.instances = new Int32Array(this.cap);
    return s;
  }

  private idTexture(): THREE.DataTexture {
    const t = new THREE.DataTexture(this.ids, this.cap, 1, THREE.RGIntegerFormat, THREE.UnsignedIntType);
    t.needsUpdate = true;
    return t;
  }

  override raycast(): void {}

  join(l: PoolLane): number {
    let i = this.lanes.indexOf(null);
    if (i < 0) i = this.lanes.length;
    this.lanes[i] = l;
    if (i >= this.cap) {
      const { ids, _multiDrawStarts: s, _multiDrawCounts: c } = this;
      this.cap *= 2;
      this.ids = new Uint32Array(this.cap * 2);
      this.ids.set(ids);
      this._indirectTexture.dispose();
      this._indirectTexture = this.idTexture();
      this._multiDrawStarts = this.starts();
      this._multiDrawStarts.set(s);
      this._multiDrawCounts = new Int32Array(this.cap);
      this._multiDrawCounts.set(c);
    }
    this._multiDrawStarts[i] = l.seg.at;
    this._multiDrawCounts[i] = l.seg.n;
    this.place(i, l);
    return i;
  }

  place(i: number, l: PoolLane): void {
    this.ids[i * 2] = l.at;
    this.ids[i * 2 + 1] = l.at + l.cap * 4;
    this._indirectTexture.needsUpdate = true;
  }

  leave(i: number): void {
    this.lanes[i] = null;
    this._multiDrawStarts[i] = this._multiDrawCounts[i] = 0;
    while (this.lanes.length && this.lanes[this.lanes.length - 1] === null) this.lanes.pop();
  }

  /** Fecha o quadro: esfera que envolve os lotes em uso. */
  close(): void {
    this._matricesTexture = this.store.texture;
    this.union.begin();
    let any = false;
    for (let i = 0; i < this.lanes.length; i++) {
      const l = this.lanes[i];
      if (!l?.used) continue;
      const { center, radius } = l.bounds.sphere;
      this.union.add(center.x, center.y, center.z, radius);
      any = true;
    }
    this.visible = any;
    if (!any) return;
    this.union.end();
    this.boundingSphere.copy(this.union.sphere);
  }

  /** Só os lotes que esta câmera alcança; os outros ficam com zero instâncias, no mesmo lugar da fila. */
  private cull(camera: THREE.Camera): void {
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const inst = this._multiDrawStarts.instances!;
    let n = 0;
    for (let i = 0; i < this.lanes.length; i++) {
      const l = this.lanes[i];
      const k = l && l.used && frustum.intersectsSphere(l.bounds.sphere) ? l.used : 0;
      inst[i] = k;
      if (k) n = i + 1;
    }
    this._multiDrawCount = n;
  }
}

interface LaneOptions {
  /** Com a matriz da peça no modelo (`aPart*`). */
  part?: boolean;
  cap?: number;
  /** Peças fora do quadro, num lote à parte (`SolidBatch.add`). */
  aside?: boolean;
}

/** Um lote do poço: uma peça com um material, em várias posições. */
export class PoolLane {
  used = 0;
  idle = 0;
  at: number;
  cap: number;
  readonly aside: boolean;
  readonly bounds = new LaneBounds();
  readonly shape: THREE.Sphere;
  readonly seg: Segment;
  private readonly slot: number;
  private readonly shapeSlot: number;
  private readonly texels: number;

  constructor(
    private readonly pool: DrawPool,
    private readonly mesh: PoolMesh,
    private readonly shapeMesh: PoolMesh | null,
    seg: Segment,
    readonly geo: THREE.BufferGeometry,
    readonly material: THREE.Material,
    readonly cast: boolean,
    readonly receive: boolean,
    { part = false, cap = 16, aside = false }: LaneOptions,
  ) {
    this.cap = cap;
    this.aside = aside;
    this.seg = seg;
    seg.users++;
    this.texels = part ? 7 : 4;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    this.shape = geo.boundingSphere!;
    this.at = pool.store.take(cap * this.texels);
    this.slot = mesh.join(this);
    this.shapeSlot = shapeMesh ? shapeMesh.join(this) : -1;
  }

  reserve(n: number): void {
    if (this.used + n <= this.cap) return;
    const { store } = this.pool;
    const { at: was, cap: old } = this;
    while (this.cap < this.used + n) this.cap *= 2;
    this.at = store.take(this.cap * this.texels);
    const d = store.data;
    d.copyWithin(this.at * 4, was * 4, (was + old * 4) * 4);
    if (this.texels === 7) d.copyWithin((this.at + this.cap * 4) * 4, (was + old * 4) * 4, (was + old * 7) * 4);
    store.touchRange(this.at * 4, (this.at + this.cap * this.texels) * 4);
    store.give(was, old * this.texels);
    this.mesh.place(this.slot, this);
    this.shapeMesh?.place(this.shapeSlot, this);
  }

  /** Escreve uma matriz no lugar `o` (em números) do lote; o que não mudou não é reenviado. */
  write(o: number, m: ArrayLike<number>): void {
    const { store } = this.pool;
    const out = store.data;
    const p = this.at * 4 + o;
    let hit = false;
    for (let k = 0; k < 16; k++) {
      const x = Math.fround(m[k]!);
      if (out[p + k] === x) continue;
      out[p + k] = x;
      hit = true;
    }
    if (hit) {
      store.touch(p);
      store.touch(p + 15);
    }
    this.bounds.addSphere(this.shape, m);
  }

  /** Peças de uma tropa: matriz de mundo (`w` × peça) e, no lote da farda, a da peça no modelo. */
  addParts(w: ArrayLike<number>, src: ArrayLike<number>, n: number, reach: number): void {
    this.reserve(n);
    const { store } = this.pool;
    const out = store.data;
    const base = this.at * 4 + this.used * 16;
    const rows = this.texels === 7 ? (this.at + this.cap * 4) * 4 + this.used * 12 : -1;
    this.bounds.add(w[12]!, w[13]!, w[14]!, reach);
    const w0 = w[0]!, w1 = w[1]!, w2 = w[2]!, w4 = w[4]!, w5 = w[5]!, w6 = w[6]!, w8 = w[8]!, w9 = w[9]!, w10 = w[10]!;
    for (let i = 0; i < n; i++) {
      const s = i * 16;
      const o = base + s;
      const p = rows + i * 12;
      for (let c = 0; c < 4; c++) {
        const x = src[s + c * 4]!;
        const y = src[s + c * 4 + 1]!;
        const z = src[s + c * 4 + 2]!;
        const k = c === 3 ? 1 : 0;
        out[o + c * 4] = w0 * x + w4 * y + w8 * z + w[12]! * k;
        out[o + c * 4 + 1] = w1 * x + w5 * y + w9 * z + w[13]! * k;
        out[o + c * 4 + 2] = w2 * x + w6 * y + w10 * z + w[14]! * k;
        out[o + c * 4 + 3] = k;
        if (rows >= 0) {
          out[p + c] = x;
          out[p + c + 4] = y;
          out[p + c + 8] = z;
        }
      }
    }
    store.touchRange(base, base + n * 16);
    if (rows >= 0) store.touchRange(rows, rows + n * 12);
    this.used += n;
  }

  flush(): void {
    if (this.used) {
      this.idle = 0;
      this.bounds.end();
    } else this.idle++;
  }

  retire(): void {
    this.mesh.leave(this.slot);
    this.shapeMesh?.leave(this.shapeSlot);
    this.pool.store.give(this.at, this.cap * this.texels);
    this.pool.free(this.geo, this.seg);
  }
}

export class DrawPool {
  readonly group = new THREE.Group();
  readonly store = new Store();
  private readonly pages: Page[] = [];
  private readonly meshes: PoolMesh[] = [];
  /**
   * As mesmas peças sem separar por material, para os passes que só olham a forma (sombra, normais da oclusão, profundidade do
   * sol): neles o material é um só. Ficam fora da árvore; quem as desenha é o `FrameScene`.
   */
  readonly shapes: PoolMesh[] = [];

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.group.name = 'pool';
    this.group.matrixAutoUpdate = false;
    const hook = (): void => {
      const ext = (renderer.getContext() as WebGL2RenderingContext).getExtension('WEBGL_multi_draw') as (MultiDraw & { ncPool?: boolean }) | null;
      if (!ext || ext.ncPool) return;
      ext.ncPool = true;
      const plain = ext.multiDrawArraysWEBGL.bind(ext);
      // o three.js desenha uma peça por comando; os lotes do poço levam também quantas instâncias cada um tem
      ext.multiDrawArraysWEBGL = (mode, starts: Starts, so, counts, co, n) => {
        const inst = starts.instances;
        if (!inst) return plain(mode, starts, so, counts, co, n);
        ext.multiDrawArraysInstancedWEBGL(mode, starts, 0, counts, 0, inst, 0, n);
        let extra = 0;
        for (let i = 0; i < n; i++) extra += counts[i]! * (inst[i]! - 1);
        renderer.info.render.triangles += extra / 3;
      };
    };
    hook();
    renderer.domElement.addEventListener('webglcontextrestored', hook);
  }

  /** A peça cabe no poço? (sem textura pelo mapa da peça, forma que se mistura nem atributo por instância) */
  static fits(geo: THREE.BufferGeometry, material: THREE.Material): boolean {
    const m = material as unknown as Record<string, unknown>;
    for (const k of MAPS) if (m[k]) return false;
    if (Object.keys(geo.morphAttributes).length || (geo as THREE.InstancedBufferGeometry).isInstancedBufferGeometry) return false;
    for (const name in geo.attributes) if ((geo.attributes[name] as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) return false;
    return (geo.index?.count ?? geo.attributes.position?.count ?? 0) > 0;
  }

  lane(geo: THREE.BufferGeometry, material: THREE.Material, cast: boolean, receive: boolean, opts: LaneOptions = {}): PoolLane {
    const seg = this.segment(geo);
    let mesh = this.meshes.find((m) => m.page === seg.page && m.material === material && m.castShadow === cast && m.receiveShadow === receive);
    let shape: PoolMesh | null = null;
    if (!mesh) {
      mesh = new PoolMesh(seg.page, material, cast, receive, this.store);
      // recorte por transparência ou por plano muda a forma: esse material faz a própria sombra
      mesh.shaped = material.alphaTest === 0 && !material.alphaHash && !material.alphaToCoverage && !material.clippingPlanes;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
    if (mesh.shaped) {
      const same = (m: THREE.Material): boolean => m.side === material.side && m.shadowSide === material.shadowSide;
      shape = this.shapes.find((m) => m.page === seg.page && m.castShadow === cast && same(m.material as THREE.Material)) ?? null;
      if (!shape) this.shapes.push((shape = new PoolMesh(seg.page, material, cast, false, this.store)));
    }
    return new PoolLane(this, mesh, shape, seg, geo, material, cast, receive, opts);
  }

  private segment(geo: THREE.BufferGeometry): Segment {
    for (const p of this.pages) {
      const s = p.segments.get(geo);
      if (s) return s;
    }
    const from = new Map<string, Raw>();
    for (const name of Object.keys(geo.attributes).sort()) if (!UNUSED.has(name)) from.set(name, raw(geo.attributes[name]!));
    for (const name in OPTIONAL) if (!from.has(name)) from.set(name, { array: new Float32Array(0), stride: 0, offset: 0, size: OPTIONAL[name]!, normalized: false });
    const sign = [...from]
      .map(([k, r]) => `${k}${r.size}${r.array.constructor.name}${r.normalized}`)
      .sort()
      .join();
    const n = geo.index?.count ?? geo.attributes.position!.count;
    for (const p of this.pages) {
      const s = p.sign === sign && p.put(geo, from, n);
      if (s) return s;
    }
    const page = new Page(sign, Math.max(this.pages.some((p) => p.sign === sign) ? PAGE : FIRST_PAGE, n), from);
    this.pages.push(page);
    return page.put(geo, from, n)!;
  }

  /** Lote aposentado: a geometria sai da página quando ninguém mais a usa. */
  free(geo: THREE.BufferGeometry, seg: Segment): void {
    if (--seg.users > 0) return;
    seg.page.segments.delete(geo);
    seg.page.shelf.give(seg.at, seg.n);
  }

  /** Depois que todos os lotes fecharam o quadro. */
  end(): void {
    this.store.flush(this.renderer);
    for (let i = 0; i < this.meshes.length; i++) this.meshes[i]!.close();
    for (let i = 0; i < this.shapes.length; i++) this.shapes[i]!.close();
  }

  /** Chamadas de desenho do último quadro (diagnóstico). */
  get draws(): number {
    let n = 0;
    for (const m of this.meshes) if (m.visible) n++;
    return n;
  }

  /** Tamanho do poço (diagnóstico). */
  get size(): { pages: number; meshes: number; lanes: number } {
    let lanes = 0;
    for (const m of this.meshes) for (const l of m.lanes) if (l) lanes++;
    return { pages: this.pages.length, meshes: this.meshes.length, lanes };
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of [...this.meshes, ...this.shapes]) m._indirectTexture.dispose();
    for (const p of this.pages) p.geo.dispose();
    this.store.texture.dispose();
    this.meshes.length = this.shapes.length = this.pages.length = 0;
  }
}
