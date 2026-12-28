import * as THREE from 'three';
import type { LightBlock } from './lightBlock.ts';

/**
 * Desenho direto (28/12). Numa batalha no Ultra+ são mais de mil chamadas de desenho por quadro, e quase todas são malhas vizinhas
 * com o mesmo material e a mesma câmera (lotes de tropas e prédios, blocos do chão, árvores, casas). Para cada uma o three.js
 * confere de novo o programa, as luzes, o estado da placa e atributo por atributo, só para concluir que nada mudou. Aqui, quando
 * o desenho anterior foi igual em tudo isso, só troca a peça (VAO), manda a matriz se ela for outra, e desenha.
 *
 * Nada muda na imagem: são as mesmas chamadas, na mesma ordem, com o mesmo programa e os mesmos dados. Quem prepara cada malha
 * pela primeira vez continua sendo o three.js; este arquivo só guarda a peça que ele montou. Em qualquer dúvida (material de
 * grupo, arame, faixa parcial, atributo trocado), o caminho é o dele.
 */

/** O que é preciso para desenhar uma malha já montada: uma por geometria (malha comum) ou por malha instanciada, como no three.js. */
class Piece {
  /** VAO de cada programa (`WebGLProgram.id`, nunca reaproveitado). */
  readonly vaos = new Map<number, WebGLVertexArrayObject>();
  readonly index: THREE.BufferAttribute | null;
  readonly indexVersion: number;
  readonly position: unknown;
  readonly matrices: THREE.InstancedBufferAttribute | null;
  readonly colors: THREE.InstancedBufferAttribute | null;
  readonly count: number;
  /** 0 sem índice; 2 ou 4 bytes por índice. */
  readonly bytes: number;
  /** O que na malha escolhe outra versão do programa: instanciada, cor por instância, cor com transparência, tangente. */
  readonly variant: number;
  /** Serve para o desenho direto: triângulos, sem esqueleto, sem lote múltiplo, sem formas que se misturam. */
  readonly ok: boolean;

  constructor(
    readonly geo: THREE.BufferGeometry,
    o: THREE.Mesh | THREE.InstancedMesh,
  ) {
    const a = geo.attributes;
    const inst = (o as THREE.InstancedMesh).isInstancedMesh === true ? (o as THREE.InstancedMesh) : null;
    this.index = geo.index;
    this.indexVersion = geo.index ? geo.index.version : 0;
    this.position = a.position;
    this.matrices = inst && inst.instanceMatrix;
    this.colors = inst && inst.instanceColor;
    this.count = geo.index ? geo.index.count : (a.position?.count ?? 0);
    this.bytes = geo.index ? (geo.index.array as Uint16Array).BYTES_PER_ELEMENT : 0;
    this.variant = (inst ? 1 : 0) | (this.colors ? 2 : 0) | (a.color && a.color.itemSize === 4 ? 4 : 0) | (a.tangent ? 8 : 0);
    const odd = o as { isSkinnedMesh?: boolean; isBatchedMesh?: boolean; morphTexture?: unknown };
    const morph = geo.morphAttributes;
    this.ok =
      o.isMesh === true &&
      !odd.isSkinnedMesh &&
      !odd.isBatchedMesh &&
      !odd.morphTexture &&
      !(geo as THREE.InstancedBufferGeometry).isInstancedBufferGeometry &&
      !morph.position &&
      !morph.normal &&
      !morph.color &&
      this.bytes !== 1;
  }

  /** A malha ainda é a que foi montada? */
  fits(geo: THREE.BufferGeometry, o: THREE.InstancedMesh): boolean {
    return (
      this.geo === geo &&
      this.index === geo.index &&
      (this.index === null || this.index.version === this.indexVersion) &&
      this.position === geo.attributes.position &&
      (this.matrices === null || (o.instanceMatrix === this.matrices && o.instanceColor === this.colors))
    );
  }
}

interface Uniforms {
  setValue: (gl: WebGL2RenderingContext, name: string, value: unknown) => void;
}
interface Program {
  id: number;
  getUniforms: () => Uniforms;
}
type Direct = (camera: THREE.Camera, scene: THREE.Scene | null, geometry: THREE.BufferGeometry, material: THREE.Material, object: THREE.Object3D, group: unknown) => void;
interface Internals {
  renderBufferDirect: Direct;
  render: (scene: THREE.Object3D, camera: THREE.Camera) => void;
  properties: { get: (o: unknown) => MaterialState };
  info: { render: { frame: number; calls: number }; update: (count: number, mode: number, instances: number) => void };
}

/** O que o three.js guarda de um material depois de escolher o programa dele (`updateCommonMaterialProperties` e `getProgram`). */
const CHOICE = [
  'currentProgram',
  'uniformsList',
  'uniforms',
  '__version',
  'lightsStateVersion',
  'needsLights',
  'lightProbeGrid',
  'environment',
  'envMap',
  'envMapRotation',
  'fog',
  'outputColorSpace',
  'toneMapping',
  'batching',
  'batchingColor',
  'instancing',
  'instancingColor',
  'instancingMorph',
  'skinning',
  'morphTargets',
  'morphNormals',
  'morphColors',
  'morphTargetsCount',
  'numClippingPlanes',
  'numIntersection',
  'vertexAlphas',
  'vertexTangents',
] as const;
type Choice = { currentProgram?: Program } & { [K in Exclude<(typeof CHOICE)[number], 'currentProgram'>]?: unknown };
type MaterialState = Choice & { ncKey?: number; ncChoices?: (Choice | undefined)[] };

function copy(from: Choice, to: Choice): Choice {
  const a = from as Record<string, unknown>;
  const b = to as Record<string, unknown>;
  for (let i = 0; i < CHOICE.length; i++) b[CHOICE[i]!] = a[CHOICE[i]!];
  return to;
}

/**
 * O three.js lembra só o último programa escolhido para cada material. Um material usado na tela e no reflexo, ou numa malha comum e
 * num lote, alterna entre dois: a cada troca ele monta de novo a descrição inteira do programa para achar um que já existe (no
 * Equilibrado, todos os materiais, duas vezes por quadro). Aqui a escolha de cada situação fica guardada e volta para o lugar
 * antes do desenho. É só um lembrete: o three.js confere tudo por cima e, se algo mudou, escolhe de novo como sempre.
 */
export function recall(p: MaterialState, key: number, version: number): void {
  if (p.ncKey === key || p.ncKey === undefined) return;
  const c = p.ncChoices?.[key];
  // outras luzes, outro conjunto de uniformes ou material alterado: a escolha guardada não vale mais
  if (c && c.__version === version && p.__version === version && c.uniforms === p.uniforms && c.lightsStateVersion === p.lightsStateVersion) copy(c, p);
}

/** Guarda a escolha que acabou de valer para a situação `key`. */
export function remember(p: MaterialState, key: number): void {
  const c = p.ncChoices?.[key];
  if (p.ncKey === key && c && c.currentProgram === p.currentProgram && c.uniformsList === p.uniformsList && c.lightsStateVersion === p.lightsStateVersion && c.envMap === p.envMap && c.fog === p.fog && c.__version === p.__version) return;
  p.ncKey = key;
  (p.ncChoices ??= [])[key] = copy(p, c ?? {});
}

export class DirectDraw {
  /** Desligado, tudo passa pelo three.js (comparação de imagem). */
  enabled = true;
  /** Desenhos diretos desde o início (diagnóstico). */
  hits = 0;

  private material: THREE.Material | null = null;
  private version = 0;
  private side: THREE.Side = THREE.FrontSide;
  private receive = false;
  private variant = 0;
  private camera: THREE.Camera | null = null;
  private scene: THREE.Scene | null = null;
  private program = 0;
  private uniforms: Uniforms | null = null;
  /** Matriz de mundo que está na placa e se ela espelha a malha. */
  private readonly matrix = new Float64Array(16);
  private flipped = false;
  /** A peça que o three.js acredita estar ligada; volta antes do próximo desenho dele. */
  private anchor: WebGLVertexArrayObject | null = null;
  private moved = false;

  /** Peças por geometria (malha comum) e por malha instanciada; some junto com elas. */
  private pieces = new WeakMap<object, Piece>();
  /** Geometria ou malha devolvida: o three.js apagou as peças dela. */
  private readonly forget = (e: { target: unknown }): void => {
    this.pieces.get(e.target as object)?.vaos.clear();
  };
  private readonly byGeometry = new WeakMap<THREE.BufferGeometry, Set<object>>();

  constructor(renderer: THREE.WebGLRenderer, lights: LightBlock | null = null) {
    const r = renderer as unknown as Internals;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const plain = r.renderBufferDirect;
    // as luzes pontuais desta câmera vão para o bloco no primeiro material iluminado de cada desenho de cena
    let lit = lights === null;
    const light = (p: MaterialState): boolean => {
      const points = p.needsLights ? (p.uniforms as { pointLights?: { value: Parameters<LightBlock['write']>[0] } } | undefined)?.pointLights?.value : undefined;
      if (points) lights!.write(points);
      return points !== undefined;
    };
    const three: Direct = (camera, scene, geometry, material, object, group) => {
      if (lit) return plain(camera, scene, geometry, material, object, group);
      const p = r.properties.get(material);
      lit = light(p);
      plain(camera, scene, geometry, material, object, group);
      // material que acabou de compilar: vale do próximo desenho em diante
      if (!lit) lit = light(p);
    };
    const draw: Direct = (camera, scene, geometry, material, object, group) => {
      if (!this.enabled) return three(camera, scene, geometry, material, object, group);
      const o = object as THREE.InstancedMesh;
      const color = geometry.attributes.color;
      const key = (renderer.getRenderTarget() === null ? 0 : 1) | (o.isInstancedMesh ? 2 : 0) | (o.instanceColor ? 4 : 0) | (color && color.itemSize === 4 ? 8 : 0) | (geometry.attributes.tangent ? 16 : 0) | ((object as unknown as { isBatchedMesh?: boolean }).isBatchedMesh ? 32 : 0);
      const p = r.properties.get(material);
      recall(p, key, material.version);
      three(camera, scene, geometry, material, object, group);
      remember(p, key);
    };
    const render = r.render;
    r.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      const o = object as THREE.InstancedMesh;
      const inst = o.isInstancedMesh === true;
      let piece: Piece | undefined;
      if (this.enabled && group === null && o.isMesh === true && (material as THREE.MeshBasicMaterial).wireframe !== true && geometry.drawRange.count === Infinity && geometry.drawRange.start === 0) {
        piece = this.pieces.get(inst ? o : geometry);
        if (piece === undefined || !piece.fits(geometry, o)) piece = this.piece(inst ? o : geometry, geometry, o);
      }
      if (piece === undefined || !piece.ok) {
        this.settle(gl);
        draw(camera, scene, geometry, material, object, group);
        return;
      }
      const e = object.matrixWorld.elements;
      if (
        material === this.material &&
        camera === this.camera &&
        scene === this.scene &&
        piece.variant === this.variant &&
        material.version === this.version &&
        material.side === this.side &&
        object.receiveShadow === this.receive &&
        (material as THREE.ShaderMaterial).uniformsNeedUpdate !== true
      ) {
        const vao = piece.vaos.get(this.program);
        const same = this.sameMatrix(e);
        if (vao !== undefined && (same || object.matrixWorld.determinant() < 0 === this.flipped)) {
          if (!same) {
            const u = this.uniforms!;
            u.setValue(gl, 'modelViewMatrix', object.modelViewMatrix);
            u.setValue(gl, 'normalMatrix', object.normalMatrix);
            u.setValue(gl, 'modelMatrix', object.matrixWorld);
            this.matrix.set(e);
          }
          const n = inst ? o.count : 1;
          this.hits++;
          if (n === 0) return;
          gl.bindVertexArray(vao);
          this.moved = true;
          const type = piece.bytes === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
          if (inst) {
            if (piece.bytes) gl.drawElementsInstanced(gl.TRIANGLES, piece.count, type, 0, n);
            else gl.drawArraysInstanced(gl.TRIANGLES, 0, piece.count, n);
          } else if (piece.bytes) gl.drawElements(gl.TRIANGLES, piece.count, type, 0);
          else gl.drawArrays(gl.TRIANGLES, 0, piece.count);
          r.info.update(piece.count, gl.TRIANGLES, n);
          return;
        }
      }
      this.settle(gl);
      const before = r.info.render.calls;
      draw(camera, scene, geometry, material, object, group);
      const program = r.properties.get(material).currentProgram;
      // sem desenho (lote vazio): o three.js montou a peça, mas não há como saber se foi ela
      if (!program || r.info.render.calls === before ) return;
      let vao = piece.vaos.get(program.id);
      if (vao === undefined) {
        vao = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject;
        if (!vao) return;
        piece.vaos.set(program.id, vao);
      }
      this.material = material;
      this.version = material.version;
      this.side = material.side;
      this.receive = object.receiveShadow;
      this.variant = piece.variant;
      this.camera = camera;
      this.scene = scene;
      this.program = program.id;
      this.uniforms = program.getUniforms();
      this.matrix.set(e);
      this.flipped = object.matrixWorld.determinant() < 0;
      this.anchor = vao;
    };
    // contexto gráfico restaurado: as peças antigas não existem mais
    renderer.domElement?.addEventListener('webglcontextrestored', () => (this.pieces = new WeakMap()));
    // cada desenho de cena recomeça do zero: alvo, luzes e tom podem ser outros
    r.render = (scene, camera) => {
      this.settle(gl);
      lit = lights === null;
      try {
        render.call(renderer, scene, camera);
      } finally {
        // no fim o three.js já desligou a peça: só esquecer
        this.moved = false;
        this.material = null;
        this.anchor = null;
      }
    };
  }

  private piece(key: object, geo: THREE.BufferGeometry, o: THREE.InstancedMesh): Piece {
    const old = this.pieces.get(key);
    const p = new Piece(geo, o);
    this.pieces.set(key, p);
    // quem devolve a geometria apaga as peças dela e as das malhas instanciadas que a usam
    let users = this.byGeometry.get(geo);
    if (!users) {
      this.byGeometry.set(geo, (users = new Set()));
      geo.addEventListener('dispose', () => {
        for (const k of this.byGeometry.get(geo) ?? []) this.pieces.get(k)?.vaos.clear();
        this.byGeometry.get(geo)?.clear();
      });
    }
    users.add(key);
    if (key !== geo && !old) o.addEventListener('dispose', this.forget as never);
    return p;
  }

  private sameMatrix(e: readonly number[]): boolean {
    const m = this.matrix;
    for (let i = 15; i >= 0; i--) if (m[i] !== e[i]) return false;
    return true;
  }

  /** O three.js volta a mandar: religa a peça que ele acha que está ligada. */
  private settle(gl: WebGL2RenderingContext): void {
    if (this.moved) {
      gl.bindVertexArray(this.anchor);
      this.moved = false;
    }
    this.material = null;
    this.anchor = null;
  }
}

/**
 * Número do quadro para o three.js (`info.render.frame`). Ele confere e envia os dados de cada geometria uma vez por "quadro", mas
 * conta um quadro novo a cada passe: com cinco passes, conferia tudo cinco vezes. Entre `hold` e `release` (os passes de um quadro
 * nosso, em que nada na cena muda) o número fica parado.
 */
export class FrameNumber {
  private held = false;
  private n = 0;
  private render: object | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer) {}

  hold(): void {
    const info = this.renderer.info?.render;
    if (!info) return;
    // contexto gráfico restaurado: o three.js troca o objeto
    if (info !== this.render) {
      this.render = info;
      this.n = info.frame;
      Object.defineProperty(info, 'frame', {
        configurable: true,
        enumerable: true,
        get: () => this.n,
        set: (v: number) => {
          if (!this.held) this.n = v;
        },
      });
    }
    this.n++;
    this.held = true;
  }

  release(): void {
    this.held = false;
    this.n++;
  }
}
