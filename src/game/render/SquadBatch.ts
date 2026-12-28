import * as THREE from 'three';
import type { DrapeData } from './drape.ts';
import { DrawPool, type PoolLane } from './drawPool.ts';
import { LaneBounds } from './laneBounds.ts';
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
/** Alcance de uma peça da esquadra a partir do corpo da tropa, com folga (a esquadra cabe em ~2 unidades; jogada por uma explosão, ~4). */
const REACH = 8;

class Lane {
  mesh: THREE.InstancedMesh;
  used = 0;
  private cap = START;
  private readonly geo = new THREE.BufferGeometry();
  /** `aPartX/Y/Z` (e o pano) num buffer só por grupo: um envio à placa por quadro em vez de três. */
  private rows: THREE.InstancedInterleavedBuffer | null = null;
  /** Movimento do pano (`drape.ts`), só nas peças com `aCloth`. */
  private cloth: THREE.InstancedInterleavedBuffer | null = null;
  readonly bounds = new LaneBounds();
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
    mesh.boundingSphere = this.bounds.sphere;
    mesh.matrixAutoUpdate = false;
    mesh.count = 0;
    mesh.visible = false;
    const rows = (names: string[]): THREE.InstancedInterleavedBuffer => {
      const b = new THREE.InstancedInterleavedBuffer(new Float32Array(this.cap * 4 * names.length), 4 * names.length).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
      names.forEach((n, i) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(b, 4, i * 4)));
      return b;
    };
    if (this.part) this.rows = rows(['aPartX', 'aPartY', 'aPartZ']);
    if (this.drape) {
      this.cloth = rows(['aSway', 'aLag']);
      mesh.customDepthMaterial = drapeDepthMaterial();
    }
    this.parent.add(mesh);
    return mesh;
  }

  private grow(need: number): void {
    const old = this.mesh;
    const oldRows = this.rows;
    const oldCloth = this.cloth;
    while (this.cap < need) this.cap *= 2;
    this.mesh = this.make();
    this.mesh.instanceMatrix.array.set(old.instanceMatrix.array);
    if (oldRows) this.rows!.array.set(oldRows.array);
    if (oldCloth) this.cloth!.array.set(oldCloth.array);
    old.removeFromParent();
    old.dispose();
  }

  /** Junta as `n` peças de uma tropa: `w` é a matriz de mundo do corpo e `src`, as matrizes locais. */
  add(w: ArrayLike<number>, src: ArrayLike<number>, n: number, drape?: DrapeData): void {
    if (this.used + n > this.cap) this.grow(this.used + n);
    const out = this.mesh.instanceMatrix.array as Float32Array;
    const rows = this.rows?.array as Float32Array | undefined;
    this.bounds.add(w[12]!, w[13]!, w[14]!, REACH);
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
        if (rows) {
          const p = (this.used + i) * 12 + c;
          rows[p] = x;
          rows[p + 4] = y;
          rows[p + 8] = z;
        }
      }
    }
    if (this.drape && drape) {
      const cloth = this.cloth!.array as Float32Array;
      for (let i = 0; i < drape.sway.length; i += 4)
        for (let c = 0; c < 4; c++) {
          cloth[(this.used * 4 + i) * 2 + c] = drape.sway[i + c]!;
          cloth[(this.used * 4 + i) * 2 + 4 + c] = drape.lag[i + c]!;
        }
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
    this.bounds.end();
    for (const r of [this.rows, this.cloth]) {
      if (!r) continue;
      r.clearUpdateRanges();
      r.addUpdateRange(0, this.used * r.stride);
      r.needsUpdate = true;
    }
  }
}

export class SquadBatch {
  readonly group = new THREE.Group();
  /** Por geometria da peça e material. */
  private readonly lanes = new Map<THREE.BufferGeometry, Map<THREE.Material, Lane | PoolLane>>();
  /** Os mesmos lotes em fila: a volta de cada quadro não passa pelos mapas. */
  private readonly all: (Lane | PoolLane)[] = [];

  /** Com `pool` (computador, `drawPool.ts`), as peças de um material saem numa chamada só; o pano dos trajes segue à parte. */
  constructor(private readonly pool: DrawPool | null = null) {
    this.group.name = 'squads';
  }

  private lane(mesh: THREE.InstancedMesh, era: number): Lane | PoolLane {
    let by = this.lanes.get(mesh.geometry);
    if (!by) this.lanes.set(mesh.geometry, (by = new Map()));
    const mat = mesh.material as THREE.Material;
    let l = by.get(mat);
    if (!l) {
      const part = !!mesh.userData.unitPart;
      const drape = !!mesh.geometry.getAttribute('aCloth');
      const own = part ? unitPartMaterial(era, true, drape) : ((mesh.userData.drapeMaterial as THREE.Material | undefined) ?? mat);
      l = this.pool && !drape && DrawPool.fits(mesh.geometry, own) ? this.pool.lane(mesh.geometry, own, true, true, { part }) : new Lane(mesh.geometry, own, part, this.group);
      by.set(mat, l);
      this.all.push(l);
    }
    return l;
  }

  /** Cria os lotes de um modelo antes de ele aparecer (pré-aquecimento dos shaders). */
  prepare(s: SquadSource): void {
    for (const m of s.meshes) this.lane(m, s.era);
  }

  begin(): void {
    for (let i = 0; i < this.all.length; i++) {
      const l = this.all[i]!;
      l.used = 0;
      l.bounds.begin();
    }
  }

  /** Tropa visível neste quadro, já posada. */
  add(s: SquadSource): void {
    s.body.updateWorldMatrix(true, false);
    const w = s.body.matrixWorld.elements;
    for (const m of s.meshes) {
      if (!m.count) continue;
      const l = this.lane(m, s.era);
      if (l instanceof Lane) l.add(w, m.instanceMatrix.array, m.count, m.userData.drape as DrapeData | undefined);
      else l.addParts(w, m.instanceMatrix.array, m.count, REACH);
    }
  }

  end(): void {
    for (let i = 0; i < this.all.length; i++) this.all[i]!.flush();
  }

  /** Chamadas de desenho do último quadro (diagnóstico). */
  get draws(): number {
    let n = 0;
    for (const l of this.all) if (l.used) n++;
    return n;
  }

  /** As geometrias das peças são dos modelos (compartilhadas); aqui só saem os lotes. */
  dispose(): void {
    for (const l of this.all) if (l instanceof Lane) l.mesh.dispose();
    this.all.length = 0;
    this.lanes.clear();
    this.group.clear();
  }
}
