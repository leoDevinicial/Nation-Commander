import * as THREE from 'three';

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

  constructor(
    private readonly geo: THREE.BufferGeometry,
    private readonly material: THREE.Material,
    private readonly cast: boolean,
    private readonly receive: boolean,
    private readonly parent: THREE.Object3D,
  ) {
    this.mesh = this.make();
  }

  private make(): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(this.geo, this.material, this.cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = this.cast;
    m.receiveShadow = this.receive;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.count = 0;
    m.visible = false;
    this.parent.add(m);
    return m;
  }

  reserve(n: number): Float32Array {
    if (this.used + n > this.cap) {
      const old = this.mesh;
      while (this.cap < this.used + n) this.cap *= 2;
      this.mesh = this.make();
      (this.mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array);
      old.removeFromParent();
      old.dispose();
    }
    return this.mesh.instanceMatrix.array as Float32Array;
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
    m.instanceMatrix.clearUpdateRanges();
    m.instanceMatrix.addUpdateRange(0, this.used * 16);
    m.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}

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
  private readonly lanes = new Map<THREE.BufferGeometry, Lane[]>();

  constructor() {
    this.group.name = 'solids';
  }

  private lane(m: THREE.Mesh): Lane {
    const mat = m.material as THREE.Material;
    let by = this.lanes.get(m.geometry);
    if (!by) this.lanes.set(m.geometry, (by = []));
    for (const l of by) if (l.mesh.material === mat && l.mesh.castShadow === m.castShadow && l.mesh.receiveShadow === m.receiveShadow) return l;
    const l = new Lane(m.geometry, mat, m.castShadow, m.receiveShadow, this.group);
    by.push(l);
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
    for (const by of this.lanes.values()) for (const l of by) l.used = 0;
  }

  /** Peças visíveis de `o` e dos filhos, com as matrizes de mundo já atualizadas neste quadro. */
  add(o: THREE.Object3D): void {
    if (!o.visible) return;
    if ((o as THREE.Mesh).isMesh) {
      if (batchable(o)) {
        o.layers.mask = 0;
        this.put(o);
      } else if (o.layers.mask === 0) o.layers.mask = 1;
    }
    const c = o.children;
    for (let i = 0; i < c.length; i++) this.add(c[i]!);
  }

  /** Devolve as peças de `o` ao desenho próprio (prédio que saiu do quadro ou que vai desabar). */
  static release(o: THREE.Object3D): void {
    if ((o as THREE.Mesh).isMesh && o.layers.mask === 0) o.layers.mask = 1;
    for (const c of o.children) SolidBatch.release(c);
  }

  private put(m: THREE.Mesh): void {
    const w = m.matrixWorld.elements;
    const inst = m as THREE.InstancedMesh;
    const n = inst.isInstancedMesh ? inst.count : 1;
    if (!n) return;
    const l = this.lane(m);
    const out = l.reserve(n);
    let o = l.used * 16;
    l.used += n;
    if (!inst.isInstancedMesh) {
      for (let k = 0; k < 16; k++) out[o + k] = w[k]!;
      return;
    }
    const src = inst.instanceMatrix.array;
    for (let i = 0; i < n; i++, o += 16)
      for (let c = 0; c < 4; c++) {
        const s = i * 16 + c * 4;
        const x = src[s]!;
        const y = src[s + 1]!;
        const z = src[s + 2]!;
        const k = src[s + 3]!;
        for (let r = 0; r < 4; r++) out[o + c * 4 + r] = w[r]! * x + w[4 + r]! * y + w[8 + r]! * z + w[12 + r]! * k;
      }
  }

  end(): void {
    for (const [geo, by] of this.lanes) {
      for (let i = by.length - 1; i >= 0; i--) {
        const l = by[i]!;
        l.flush();
        if (l.idle > IDLE_FRAMES) {
          l.dispose();
          by.splice(i, 1);
        }
      }
      if (!by.length) this.lanes.delete(geo);
    }
  }

  /** Chamadas de desenho do último quadro (diagnóstico). */
  get draws(): number {
    let n = 0;
    for (const by of this.lanes.values()) for (const l of by) if (l.used) n++;
    return n;
  }

  /** As geometrias são dos modelos (compartilhadas); aqui só saem os lotes. */
  dispose(): void {
    for (const by of this.lanes.values()) for (const l of by) l.dispose();
    this.lanes.clear();
  }
}
