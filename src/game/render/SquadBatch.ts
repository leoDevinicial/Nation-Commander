import * as THREE from 'three';
import type { DrapeData } from './drape.ts';
import { drapeDepthMaterial, unitPartMaterial } from './materials.ts';

/**
 * Esquadras em lote (24/12). Cada esquadra tem ~20 malhas (tronco, cabeça, braços, pernas, arma) e cada malha era uma
 * chamada de desenho por tropa: 60 tropas de infantaria passavam de mil chamadas por quadro. Aqui as peças iguais de
 * todas as tropas da cena saem juntas, numa chamada por peça.
 *
 * A pose não muda de lugar: `UnitVisual` segue escrevendo as matrizes nas malhas dela, que saem da cena e só guardam
 * os números. A cada quadro, depois das poses e do corte pelo quadro, o lote junta matriz da tropa × matriz da peça.
 * A imagem é a mesma: a matriz da peça no modelo (`aPart*`) mantém a sujeira e a poeira das botas no lugar.
 */
export interface SquadSource {
  readonly era: number;
  /** Malhas das peças, com as matrizes no referencial de `body`. */
  readonly meshes: readonly THREE.InstancedMesh[];
  readonly body: THREE.Object3D;
}

const START = 128;

class Lane {
  mesh: THREE.InstancedMesh;
  used = 0;
  private cap = START;
  private readonly geo = new THREE.BufferGeometry();
  private rows: THREE.InstancedBufferAttribute[] = [];
  /** Movimento do pano (`drape.ts`), só nas peças com `aCloth`. */
  private cloth: THREE.InstancedBufferAttribute[] = [];
  private readonly drape: boolean;

  constructor(
    base: THREE.BufferGeometry,
    private readonly material: THREE.Material,
    /** Material da farda: precisa da matriz da peça no modelo. */
    private readonly part: boolean,
    private readonly parent: THREE.Object3D,
  ) {
    for (const [name, a] of Object.entries(base.attributes)) this.geo.setAttribute(name, a);
    this.geo.setIndex(base.index);
    this.drape = !!base.getAttribute('aCloth');
    this.mesh = this.make();
  }

  private make(): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(this.geo, this.material, this.cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.count = 0;
    mesh.visible = false;
    const row = (name: string) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      this.geo.setAttribute(name, a);
      return a;
    };
    if (this.part) this.rows = ['aPartX', 'aPartY', 'aPartZ'].map(row);
    if (this.drape) {
      this.cloth = ['aSway', 'aLag'].map(row);
      mesh.customDepthMaterial = drapeDepthMaterial();
    }
    this.parent.add(mesh);
    return mesh;
  }

  private grow(need: number): void {
    const old = this.mesh;
    const oldRows = [...this.rows, ...this.cloth];
    while (this.cap < need) this.cap *= 2;
    this.mesh = this.make();
    this.mesh.instanceMatrix.array.set(old.instanceMatrix.array);
    [...this.rows, ...this.cloth].forEach((r, i) => r.array.set(oldRows[i]!.array));
    old.removeFromParent();
    old.dispose();
  }

  /** Junta as `n` peças de uma tropa: `w` é a matriz de mundo do corpo e `src`, as matrizes locais. */
  add(w: ArrayLike<number>, src: ArrayLike<number>, n: number, drape?: DrapeData): void {
    if (this.used + n > this.cap) this.grow(this.used + n);
    const out = this.mesh.instanceMatrix.array as Float32Array;
    const [rx, ry, rz] = this.rows.map((r) => r.array as Float32Array);
    for (let i = 0; i < n; i++) {
      const s = i * 16;
      const o = (this.used + i) * 16;
      for (let c = 0; c < 4; c++) {
        const x = src[s + c * 4]!;
        const y = src[s + c * 4 + 1]!;
        const z = src[s + c * 4 + 2]!;
        const k = c === 3 ? 1 : 0;
        out[o + c * 4] = w[0]! * x + w[4]! * y + w[8]! * z + w[12]! * k;
        out[o + c * 4 + 1] = w[1]! * x + w[5]! * y + w[9]! * z + w[13]! * k;
        out[o + c * 4 + 2] = w[2]! * x + w[6]! * y + w[10]! * z + w[14]! * k;
        out[o + c * 4 + 3] = k;
        if (rx) {
          const p = (this.used + i) * 4 + c;
          rx[p] = x;
          ry![p] = y;
          rz![p] = z;
        }
      }
    }
    if (this.drape && drape) {
      (this.cloth[0]!.array as Float32Array).set(drape.sway, this.used * 4);
      (this.cloth[1]!.array as Float32Array).set(drape.lag, this.used * 4);
    }
    this.used += n;
  }

  flush(): void {
    const m = this.mesh;
    m.count = this.used;
    m.visible = this.used > 0;
    if (!this.used) return;
    m.instanceMatrix.clearUpdateRanges();
    m.instanceMatrix.addUpdateRange(0, this.used * 16);
    m.instanceMatrix.needsUpdate = true;
    for (const r of [...this.rows, ...this.cloth]) {
      r.clearUpdateRanges();
      r.addUpdateRange(0, this.used * 4);
      r.needsUpdate = true;
    }
  }
}

export class SquadBatch {
  readonly group = new THREE.Group();
  /** Por geometria da peça e material. */
  private readonly lanes = new Map<THREE.BufferGeometry, Map<THREE.Material, Lane>>();

  constructor() {
    this.group.name = 'squads';
  }

  private lane(mesh: THREE.InstancedMesh, era: number): Lane {
    let by = this.lanes.get(mesh.geometry);
    if (!by) this.lanes.set(mesh.geometry, (by = new Map()));
    const mat = mesh.material as THREE.Material;
    let l = by.get(mat);
    if (!l) {
      const part = !!mesh.userData.unitPart;
      const drape = !!mesh.geometry.getAttribute('aCloth');
      by.set(
        mat,
        (l = new Lane(mesh.geometry, part ? unitPartMaterial(era, true, drape) : ((mesh.userData.drapeMaterial as THREE.Material | undefined) ?? mat), part, this.group)),
      );
    }
    return l;
  }

  /** Cria os lotes de um modelo antes de ele aparecer (pré-aquecimento dos shaders). */
  prepare(s: SquadSource): void {
    for (const m of s.meshes) this.lane(m, s.era);
  }

  begin(): void {
    for (const by of this.lanes.values()) for (const l of by.values()) l.used = 0;
  }

  /** Tropa visível neste quadro, já posada. */
  add(s: SquadSource): void {
    s.body.updateWorldMatrix(true, false);
    const w = s.body.matrixWorld.elements;
    for (const m of s.meshes) if (m.count) this.lane(m, s.era).add(w, m.instanceMatrix.array, m.count, m.userData.drape as DrapeData | undefined);
  }

  end(): void {
    for (const by of this.lanes.values()) for (const l of by.values()) l.flush();
  }

  /** Chamadas de desenho do último quadro (diagnóstico). */
  get draws(): number {
    let n = 0;
    for (const by of this.lanes.values()) for (const l of by.values()) if (l.used) n++;
    return n;
  }

  /** As geometrias das peças são dos modelos (compartilhadas); aqui só saem os lotes. */
  dispose(): void {
    for (const by of this.lanes.values()) for (const l of by.values()) l.mesh.dispose();
    this.lanes.clear();
    this.group.clear();
  }
}
