import * as THREE from 'three';
import type { DrapeData } from './drape.ts';
import { DrawPool, type PoolLane } from './drawPool.ts';
import { InstanceArena, letGo, pointAt, type Slot } from './instanceArena.ts';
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

const START = 8;
/** Alcance de uma peça da esquadra a partir do corpo da tropa, com folga (a esquadra cabe em ~2 unidades; jogada por uma explosão, ~4). */
const REACH = 8;

/** Linhas da matriz da peça no modelo e movimento do pano (`drape.ts`), quatro números cada. */
const ROWS = ['aPartX', 'aPartY', 'aPartZ'];
const CLOTH = ['aSway', 'aLag'];

class Lane {
  readonly mesh: THREE.InstancedMesh;
  used = 0;
  private readonly geo = new THREE.BufferGeometry();
  /** Onde os números moram (`instanceArena.ts`): matrizes, linhas da peça (só a farda) e pano (só nas peças com `aCloth`). */
  private mats: Slot;
  private rows: Slot | null = null;
  private cloth: Slot | null = null;
  readonly bounds = new LaneBounds();
  private readonly drape: boolean;

  constructor(
    base: THREE.BufferGeometry,
    material: THREE.Material,
    /** Material da farda: precisa da matriz da peça no modelo. */
    part: boolean,
    parent: THREE.Object3D,
    private readonly arena: InstanceArena,
  ) {
    for (const [name, a] of Object.entries(base.attributes)) this.geo.setAttribute(name, a);
    this.geo.setIndex(base.index);
    this.drape = !!base.getAttribute('aCloth');
    this.mats = arena.take(16, START);
    if (part) this.rows = arena.take(12, START);
    if (this.drape) this.cloth = arena.take(8, START);
    const mesh = (this.mesh = new THREE.InstancedMesh(this.geo, material, 1));
    if (this.drape) mesh.customDepthMaterial = drapeDepthMaterial();
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.boundingSphere = this.bounds.sphere;
    mesh.matrixAutoUpdate = false;
    mesh.count = 0;
    mesh.visible = false;
    this.point();
    parent.add(mesh);
  }

  /** Liga a malha às vagas. A troca é percebida pela matriz (`Piece.fits`, no desenho direto), por isso as três mudam juntas. */
  private point(): void {
    pointAt(this.mesh, this.mats);
    if (this.rows) for (let i = 0; i < 3; i++) this.geo.setAttribute(ROWS[i]!, this.rows.attribute(4, i * 4));
    if (this.cloth) for (let i = 0; i < 2; i++) this.geo.setAttribute(CLOTH[i]!, this.cloth.attribute(4, i * 4));
  }

  private grow(need: number): void {
    this.mats = this.arena.grow(this.mats, need, this.used);
    if (this.rows) this.rows = this.arena.grow(this.rows, need, this.used);
    if (this.cloth) this.cloth = this.arena.grow(this.cloth, need, this.used);
    this.point();
  }

  /** Junta as `n` peças de uma tropa: `w` é a matriz de mundo do corpo e `src`, as matrizes locais. */
  add(w: ArrayLike<number>, src: ArrayLike<number>, n: number, drape?: DrapeData): void {
    if (this.used + n > this.mats.cap) this.grow(this.used + n);
    const out = this.mats.view;
    const rows = this.rows?.view;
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
      const cloth = this.cloth!.view;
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
    this.bounds.end();
    this.mats.touch();
    this.rows?.touch();
    this.cloth?.touch();
  }
}

export class SquadBatch {
  readonly group = new THREE.Group();
  /** Por geometria da peça e material. */
  private readonly lanes = new Map<THREE.BufferGeometry, Map<THREE.Material, Lane | PoolLane>>();
  /** Os mesmos lotes em fila: a volta de cada quadro não passa pelos mapas. */
  private readonly all: (Lane | PoolLane)[] = [];

  /** Com `pool` (computador, `drawPool.ts`), as peças de um material saem numa chamada só; o pano dos trajes segue à parte. */
  constructor(
    private readonly pool: DrawPool | null = null,
    private readonly arena = new InstanceArena(),
  ) {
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
      l = this.pool && !drape && DrawPool.fits(mesh.geometry, own) ? this.pool.lane(mesh.geometry, own, true, true, { part }) : new Lane(mesh.geometry, own, part, this.group, this.arena);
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
    for (const l of this.all) {
      if (!(l instanceof Lane)) continue;
      letGo(l.mesh);
      l.mesh.dispose();
    }
    this.all.length = 0;
    this.lanes.clear();
    this.group.clear();
  }
}
