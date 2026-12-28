import * as THREE from 'three';
import { DrawPool, type PoolLane } from './drawPool.ts';
import { LaneBounds } from './laneBounds.ts';

/**
 * Peças sólidas em lote (25/12). Um veículo tem ~17 malhas (casco, torre, canhão, elos, rodas) e cada uma era uma
 * chamada de desenho por tropa e por passe: 25 veículos na tela passavam de 400 chamadas, o que mais pesa no processador
 * de um Chromebook. Aqui a mesma peça (geometria + material) de todas as tropas da cena sai numa chamada só.
 *
 * Nada muda na animação: as malhas continuam na árvore da tropa, com as próprias matrizes, só que fora da camada
 * desenhada (`layers` vazia). A cada quadro, depois das poses, o lote copia a matriz de mundo de cada peça visível. O
 * material é o mesmo objeto, então a imagem também é.
 */
const START = 16;
/** Quadros sem uso até o lote ser liberado (o tipo de tropa saiu de cena). */
const IDLE_FRAMES = 900;

class Lane {
  mesh: THREE.InstancedMesh;
  used = 0;
  idle = 0;
  private cap = START;
  /** Trecho (em números) que mudou desde o último envio à placa. */
  private from = Infinity;
  private to = 0;
  readonly bounds = new LaneBounds();
  /** Esfera da peça, no modelo. */
  readonly shape: THREE.Sphere;

  constructor(
    readonly geo: THREE.BufferGeometry,
    readonly material: THREE.Material,
    readonly cast: boolean,
    readonly receive: boolean,
    private readonly parent: THREE.Object3D,
    private readonly trash: THREE.InstancedMesh[],
    readonly aside: boolean,
  ) {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    this.shape = geo.boundingSphere!;
    this.mesh = this.make();
  }

  private make(): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(this.geo, this.material, this.cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = this.cast;
    m.receiveShadow = this.receive;
    m.boundingSphere = this.bounds.sphere;
    m.matrixAutoUpdate = false;
    m.count = 0;
    m.visible = false;
    this.parent.add(m);
    return m;
  }

  reserve(n: number): void {
    if (this.used + n > this.cap) {
      const old = this.mesh;
      old.visible = false;
      while (this.cap < this.used + n) this.cap *= 2;
      this.mesh = this.make();
      (this.mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array);
      old.removeFromParent();
      this.trash.push(old);
    }
  }

  /** Escreve uma matriz e guarda o trecho que mudou (prédio parado e tanque parado não são reenviados). */
  write(o: number, m: ArrayLike<number>): void {
    const out = this.mesh.instanceMatrix.array as Float32Array;
    for (let k = 0; k < 16; k++) {
      const x = Math.fround(m[k]!);
      if (out[o + k] === x) continue;
      out[o + k] = x;
      if (o + k < this.from) this.from = o + k;
      if (o + k >= this.to) this.to = o + k + 1;
    }
    this.bounds.addSphere(this.shape, m);
  }

  flush(): void {
    const m = this.mesh;
    m.count = this.used;
    m.visible = this.used > 0;
    if (!this.used) {
      this.idle++;
      return;
    }
    this.idle = 0;
    this.bounds.end();
    if (this.to <= this.from) return;
    // o three.js limpa os trechos ao enviar; se um quadro não foi desenhado, o trecho dele continua na lista
    m.instanceMatrix.addUpdateRange(this.from, this.to - this.from);
    m.instanceMatrix.needsUpdate = true;
    this.from = Infinity;
    this.to = 0;
  }

  /** Sai de cena; a memória da placa é devolvida aos poucos (`SolidBatch.end`). */
  retire(): void {
    this.mesh.removeFromParent();
    this.trash.push(this.mesh);
  }
}

const joined = new THREE.Matrix4();
const local = new THREE.Matrix4();

const noop = THREE.Object3D.prototype.onBeforeRender;

/** Peça que pode ir para o lote: sólida, sem ordem própria de desenho nem tratamento por malha. */
export function batchable(o: THREE.Object3D): o is THREE.Mesh {
  const m = o as THREE.Mesh;
  if (!m.isMesh || m.renderOrder !== 0 || m.onBeforeRender !== noop || Array.isArray(m.material)) return false;
  const mat = m.material;
  if (mat.transparent || !mat.depthWrite || !mat.depthTest || !mat.visible) return false;
  if ((m as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh || m.geometry.morphAttributes.position) return false;
  if ((m as THREE.InstancedMesh).instanceColor || m.geometry.drawRange.count !== Infinity || m.geometry.drawRange.start !== 0) return false;
  // peça espelhada (escala negativa): o lote inverteria as faces dela
  return m.matrixWorld.determinant() > 0;
}

export class SolidBatch {
  readonly group = new THREE.Group();
  private readonly lanes = new Map<THREE.BufferGeometry, (Lane | PoolLane)[]>();
  /** Os mesmos lotes em fila: a volta de cada quadro não passa pelo mapa. */
  private readonly all: (Lane | PoolLane)[] = [];
  /** Lotes aposentados. Devolver um percorre todas as geometrias do jogo: um por quadro, nunca os 17 de um tanque de uma vez. */
  private readonly trash: THREE.InstancedMesh[] = [];

  /** Com `pool` (computador, `drawPool.ts`), os lotes de um material saem numa chamada só. */
  constructor(private readonly pool: DrawPool | null = null) {
    this.group.name = 'solids';
  }

  private lane(m: THREE.Mesh, aside = false): Lane | PoolLane {
    const mat = m.material as THREE.Material;
    let by = this.lanes.get(m.geometry);
    if (!by) this.lanes.set(m.geometry, (by = []));
    for (const l of by) if (l.material === mat && l.cast === m.castShadow && l.receive === m.receiveShadow && l.aside === aside) return l;
    const l =
      this.pool && DrawPool.fits(m.geometry, mat)
        ? this.pool.lane(m.geometry, mat, m.castShadow, m.receiveShadow, { aside })
        : new Lane(m.geometry, mat, m.castShadow, m.receiveShadow, this.group, this.trash, aside);
    by.push(l);
    this.all.push(l);
    return l;
  }

  /** Cria os lotes de um modelo antes de ele aparecer (pré-aquecimento dos shaders). */
  prepare(root: THREE.Object3D): void {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (batchable(o)) this.lane(o);
    });
  }

  begin(): void {
    for (let i = 0; i < this.all.length; i++) {
      const l = this.all[i]!;
      l.used = 0;
      l.bounds.begin();
    }
  }

  /**
   * Peças visíveis de `o` e dos filhos, com as matrizes de mundo já atualizadas neste quadro. `aside`: objeto fora do quadro, num
   * lote à parte, para a câmera do jogo descartar o lote inteiro.
   */
  add(o: THREE.Object3D, aside = false): void {
    if (!o.visible) return;
    if ((o as THREE.Mesh).isMesh) {
      if (batchable(o)) {
        o.layers.mask = 0;
        this.put(o, aside);
      } else if (o.layers.mask === 0) o.layers.mask = 1;
    }
    const c = o.children;
    for (let i = 0; i < c.length; i++) this.add(c[i]!, aside);
  }

  /** Devolve as peças de `o` ao desenho próprio (prédio que saiu do quadro ou que vai desabar). */
  static release(o: THREE.Object3D): void {
    if ((o as THREE.Mesh).isMesh && o.layers.mask === 0) o.layers.mask = 1;
    for (const c of o.children) SolidBatch.release(c);
  }

  private put(m: THREE.Mesh, aside: boolean): void {
    const w = m.matrixWorld.elements;
    const inst = m as THREE.InstancedMesh;
    const n = inst.isInstancedMesh ? inst.count : 1;
    if (!n) return;
    const l = this.lane(m, aside);
    l.reserve(n);
    let o = l.used * 16;
    l.used += n;
    if (!inst.isInstancedMesh) {
      l.write(o, w);
      return;
    }
    const src = inst.instanceMatrix.array;
    for (let i = 0; i < n; i++, o += 16) l.write(o, joined.multiplyMatrices(m.matrixWorld, local.fromArray(src, i * 16)).elements);
  }

  end(): void {
    for (let i = this.all.length - 1; i >= 0; i--) {
      const l = this.all[i]!;
      l.flush();
      if (l.idle <= IDLE_FRAMES) continue;
      l.retire();
      this.all.splice(i, 1);
      const by = this.lanes.get(l.geo)!;
      by.splice(by.indexOf(l), 1);
      if (!by.length) this.lanes.delete(l.geo);
    }
    this.trash.shift()?.dispose();
  }

  /** Chamadas de desenho do último quadro (diagnóstico). */
  get draws(): number {
    let n = 0;
    for (const l of this.all) if (l.used) n++;
    return n;
  }

  /** As geometrias são dos modelos (compartilhadas); aqui só saem os lotes. */
  dispose(): void {
    for (const l of this.all) l.retire();
    this.all.length = 0;
    this.lanes.clear();
    for (const m of this.trash) m.dispose();
    this.trash.length = 0;
  }
}
