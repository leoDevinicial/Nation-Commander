import * as THREE from 'three';
import { batchable, MIN_RUN, QuadBatch } from './QuadBatch.ts';

/**
 * A cena do quadro, percorrida uma vez só (26/12). O three.js percorre a árvore inteira em cada passe: numa batalha no Ultra+
 * são cinco passes por quadro (sombra, reflexo, cena, normais da oclusão, sol) e mais de 3 mil nós em cada um, quase todos
 * grupos, peças fora de camada ou objetos escondidos. Aqui uma volta só separa o que cada passe desenha:
 *
 * - `all`: luzes, sólidos e transparentes, já na ordem em que o three.js os ordenaria (câmera do jogo e reflexo);
 * - `solid`: só superfícies que gravam profundidade (oclusão), com as malhas comuns antes das instanciadas: o passe usa um
 *   material só para tudo, e cada troca entre comum e instanciada fazia o three.js escolher o programa de novo;
 * - `casters`: só quem faz sombra; `flat`: sólidos que não fazem sombra (o chão), para o passe do sol.
 *
 * Durante os passes, `scene.children` aponta para a lista do passe; depois volta a árvore de verdade. O que se vê é igual: os
 * mesmos objetos, na mesma ordem. Transparentes com opacidade zero (nada a desenhar) saem da lista.
 */
type Pass = 'all' | 'solid' | 'casters' | 'flat';
type Drawable = THREE.Object3D & { isMesh?: boolean; isLine?: boolean; isPoints?: boolean; isSprite?: boolean; isLight?: boolean; isGroup?: boolean; isInstancedMesh?: boolean; geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; boundingSphere?: THREE.Sphere | null; instanceColor?: unknown; sortSphere?: THREE.Sphere };

interface Item {
  o: Drawable;
  order: number;
  material: number;
  variant: number;
  z: number;
  id: number;
  quad: boolean;
}

const EMPTY: THREE.Object3D[] = [];
const v = new THREE.Vector4();
const pv = new THREE.Matrix4();
const noRender = THREE.Object3D.prototype.onBeforeRender;

// a profundidade entra como −1/0/1: devolver a diferença criava um número novo na memória a cada comparação
const byMaterial = (a: Item, b: Item): number => a.order - b.order || a.material - b.material || a.variant - b.variant || (a.z < b.z ? -1 : a.z > b.z ? 1 : a.id - b.id);
const byDepth = (a: Item, b: Item): number => a.order - b.order || (b.z < a.z ? -1 : b.z > a.z ? 1 : a.id - b.id);

/** Nada a desenhar: transparente comum com opacidade zero. */
function unseen(o: Drawable, m: THREE.Material): boolean {
  if (m.opacity > 0 || !m.transparent || m.depthWrite || o.onBeforeRender !== noRender) return false;
  const k = m as THREE.Material & { isSpriteMaterial?: boolean; isMeshBasicMaterial?: boolean; isLineBasicMaterial?: boolean };
  return (k.isSpriteMaterial === true || k.isMeshBasicMaterial === true || k.isLineBasicMaterial === true) && (m.blending === THREE.NormalBlending || m.blending === THREE.AdditiveBlending);
}

export class FrameScene {
  readonly quads = new QuadBatch();
  private readonly lists: Record<Pass, THREE.Object3D[]> = { all: [], solid: [], casters: [], flat: [] };
  private readonly opaque: Item[] = [];
  private readonly clear: Item[] = [];
  private readonly pool: Item[] = [];
  private used = 0;
  private readonly plain: Record<'solid' | 'casters' | 'flat', THREE.Object3D[][]> = { solid: [[], [], []], casters: [[], [], []], flat: [[], [], []] };
  /** Objetos desenháveis com filhos: durante os passes, os filhos (já nas listas) ficam de fora. */
  private readonly nested: { o: THREE.Object3D; kids: THREE.Object3D[] }[] = [];
  private real: THREE.Object3D[] | null = null;
  /** Grupos com ordem própria: por último, como no three.js. */
  private readonly late: THREE.Object3D[] = [];
  private readonly ordered: THREE.Object3D[] = [];
  private mask = 1;
  private camera: THREE.Camera | null = null;
  /** Sobe a cada mapa de sombra redesenhado (o passe do sol reaproveita o mapa). */
  shadowVersion = 0;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
  ) {
    const sm = renderer.shadowMap as THREE.WebGLShadowMap & { render: (lights: THREE.Light[], scene: THREE.Object3D, camera: THREE.Camera) => void };
    const draw = sm.render.bind(sm);
    sm.render = (lights, s, camera) => {
      const due = sm.enabled && (sm.autoUpdate || sm.needsUpdate) && lights.length > 0;
      if (due) this.shadowVersion++;
      if (!due || !this.real || s !== this.scene) return draw(lights, s, camera);
      const prev = this.scene.children;
      this.scene.children = this.lists.casters;
      try {
        draw(lights, s, camera);
      } finally {
        this.scene.children = prev;
      }
    };
  }

  /** A cena está com as listas do quadro no lugar da árvore? */
  get active(): boolean {
    return this.real !== null;
  }

  private item(o: Drawable, m: THREE.Material, quad: boolean): Item {
    let it = this.pool[this.used++];
    if (!it) this.pool.push((it = { o, order: 0, material: 0, variant: 0, z: 0, id: 0, quad: false }));
    it.o = o;
    it.order = o.renderOrder;
    it.material = (m as unknown as { id: number }).id;
    it.variant = o.isInstancedMesh ? 2 : 0;
    it.id = o.id;
    it.quad = quad;
    // a mesma profundidade que o three.js usa para ordenar
    if (o.isSprite) v.set(o.matrixWorld.elements[12]!, o.matrixWorld.elements[13]!, o.matrixWorld.elements[14]!, 1);
    else {
      const g = o.geometry;
      let s = o.sortSphere ?? o.boundingSphere;
      if (s === undefined) {
        if (!g.boundingSphere) g.computeBoundingSphere();
        s = g.boundingSphere;
      } else if (s === null) {
        (o as unknown as THREE.InstancedMesh).computeBoundingSphere();
        s = o.boundingSphere;
      }
      v.set(s!.center.x, s!.center.y, s!.center.z, 1).applyMatrix4(o.matrixWorld);
    }
    const e = pv.elements;
    it.z = (e[2]! * v.x + e[6]! * v.y + e[10]! * v.z + e[14]!) / (e[3]! * v.x + e[7]! * v.y + e[11]! * v.z + e[15]!);
    return it;
  }

  private visit(o: Drawable, overlay: boolean): void {
    if (!o.visible) return;
    // apareceu depois da volta das matrizes deste quadro (`updateVisibleWorld`): recalcula agora
    if (o.matrixWorldNeedsUpdate) o.updateMatrixWorld();
    const lod = o as unknown as THREE.LOD;
    if (lod.isLOD && lod.autoUpdate) lod.update(this.camera!);
    const kids = o.children;
    if (o.layers.mask & this.mask) {
      if (o.isGroup) {
        // grupo com ordem própria: o three.js ordena o grupo inteiro por ela; vai como está
        if (o.renderOrder !== 0) {
          this.late.push(o);
          return;
        }
      } else if (o.isLight) {
        // em todas as listas: com outro conjunto de luzes, o three.js refaria os programas a cada passe
        this.lists.all.push(o);
        this.lists.solid.push(o);
        this.lists.flat.push(o);
      } else if (o.isMesh || o.isSprite || o.isLine || o.isPoints) {
        overlay = this.draw(o, overlay) || overlay;
        if (kids.length) this.nested.push({ o, kids });
      }
    }
    for (let i = 0; i < kids.length; i++) this.visit(kids[i] as Drawable, overlay);
  }

  /** Põe o objeto nas listas; devolve se ele é camada sobreposta (os filhos também ficam fora da oclusão). */
  private draw(o: Drawable, overlay: boolean): boolean {
    const multi = Array.isArray(o.material);
    const m = multi ? (o.material as THREE.Material[])[0]! : (o.material as THREE.Material);
    if (!m) return false;
    const over = overlay || (!multi && !m.depthWrite) || !o.isMesh;
    if (!multi && (!m.visible || unseen(o, m))) return over;
    // material transparente (ou lista deles) depois dos sólidos, do fundo para a frente
    const clear = !multi && m.transparent;
    (clear ? this.clear : this.opaque).push(this.item(o, m, clear && batchable(o)));
    // três levas: comum, instanciada e instanciada com cor (cada uma é uma variante do material do passe)
    const k = !o.isInstancedMesh ? 0 : o.instanceColor ? 2 : 1;
    if (!over) {
      this.plain.solid[k]!.push(o);
      if (!o.castShadow) this.plain.flat[k]!.push(o);
    }
    if (o.castShadow && !o.isSprite) this.plain.casters[k]!.push(o);
    return over;
  }

  /** Percorre a cena com as matrizes de mundo prontas e a câmera no lugar final do quadro. */
  collect(camera: THREE.Camera): void {
    this.camera = camera;
    this.mask = camera.layers.mask;
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.used = 0;
    this.opaque.length = this.clear.length = this.nested.length = this.ordered.length = this.late.length = 0;
    for (const l of Object.values(this.lists)) l.length = 0;
    for (const p of Object.values(this.plain)) for (const l of p) l.length = 0;
    const top = this.scene.children;
    for (let i = 0; i < top.length; i++) this.visit(top[i] as Drawable, false);
    this.opaque.sort(byMaterial);
    this.clear.sort(byDepth);
    const all = this.lists.all;
    for (const it of this.opaque) all.push(it.o);
    // vizinhos que cabem num lote viram um desenho só
    const list = this.ordered;
    for (const it of this.clear) list.push(it.o);
    this.quads.begin();
    for (let i = 0; i < list.length; ) {
      let j = i;
      while (j < list.length && this.clear[j]!.quad) j++;
      if (j - i >= MIN_RUN) {
        this.quads.pack(list, i, j, all);
        i = j;
      } else {
        const end = Math.max(j, i + 1);
        for (; i < end; i++) all.push(list[i]!);
      }
    }
    this.late.sort((a, b) => a.renderOrder - b.renderOrder);
    for (const o of this.late) all.push(o);
    for (const k of ['solid', 'casters', 'flat'] as const) for (const l of this.plain[k]) for (const o of l) this.lists[k].push(o);
  }

  /** Roda os passes do quadro com as listas no lugar da árvore. */
  run(passes: () => void): void {
    const r = this.renderer;
    const sort = r.sortObjects;
    this.real = this.scene.children;
    this.scene.children = this.lists.all;
    for (const n of this.nested) n.o.children = EMPTY;
    // as listas já estão na ordem do three.js
    r.sortObjects = false;
    try {
      passes();
    } finally {
      r.sortObjects = sort;
      this.scene.children = this.real;
      this.real = null;
      for (const n of this.nested) n.o.children = n.kids;
    }
  }

  /** Passe auxiliar com outra lista; falso quando a cena está com a árvore de verdade (quem chama usa o caminho antigo). */
  use(pass: Pass, draw: () => void): boolean {
    if (!this.real) return false;
    const prev = this.scene.children;
    this.scene.children = this.lists[pass];
    try {
      draw();
    } finally {
      this.scene.children = prev;
    }
    return true;
  }

  /** Tamanho das listas do último quadro (diagnóstico). */
  get counts(): Record<Pass, number> & { quads: number } {
    const l = this.lists;
    return { all: l.all.length, solid: l.solid.length, casters: l.casters.length, flat: l.flat.length, quads: this.quads.draws };
  }

  dispose(): void {
    this.quads.dispose();
  }
}
