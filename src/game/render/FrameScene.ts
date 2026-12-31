import * as THREE from 'three';
import { FrameNumber } from './directDraw.ts';
import type { InstanceArena } from './instanceArena.ts';
import { batchable, MIN_RUN, QuadBatch } from './QuadBatch.ts';

/**
 * A cena do quadro, percorrida uma vez só (26/12). O three.js percorre a árvore inteira em cada passe: numa batalha no Ultra+
 * são cinco passes por quadro (sombra, reflexo, cena, normais da oclusão, sol) e mais de 3 mil nós em cada um, quase todos
 * grupos, peças fora de camada ou objetos escondidos. Aqui uma volta só separa o que cada passe desenha:
 *
 * - `all`: luzes, sólidos e transparentes, já na ordem em que o three.js os ordenaria (reflexo e outras câmeras); a câmera do
 *   jogo usa a mesma lista sem os sólidos fora do quadro (28/12): o recorte é feito uma vez, e não em cada passe;
 * - `solid`: só superfícies que gravam profundidade e estão no quadro (oclusão), com as malhas comuns antes das instanciadas: o passe usa um
 *   material só para tudo, e cada troca entre comum e instanciada fazia o three.js escolher o programa de novo;
 * - `casters`: só quem faz sombra; `flat`: sólidos que não fazem sombra (o chão), para o passe do sol.
 *
 * Durante os passes, `scene.children` aponta para a lista do passe; depois volta a árvore de verdade. O que se vê é igual: os
 * mesmos objetos, na mesma ordem. Transparentes com opacidade zero (nada a desenhar) saem da lista.
 */
type Pass = 'all' | 'solid' | 'casters' | 'flat';
const PASSES = ['solid', 'casters', 'flat'] as const;
type Drawable = THREE.Object3D & { isMesh?: boolean; isLine?: boolean; isPoints?: boolean; isSprite?: boolean; isLight?: boolean; isGroup?: boolean; isInstancedMesh?: boolean; isBatchedMesh?: boolean; geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; boundingSphere?: THREE.Sphere | null; instanceColor?: unknown; count?: number; sortSphere?: THREE.Sphere; shaped?: boolean };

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
const frustum = new THREE.Frustum();
const sphere = new THREE.Sphere();
const noRender = THREE.Object3D.prototype.onBeforeRender;

// a profundidade entra como −1/0/1: devolver a diferença criava um número novo na memória a cada comparação
const byMaterial = (a: Item, b: Item): number => a.order - b.order || a.material - b.material || a.variant - b.variant || (a.z < b.z ? -1 : a.z > b.z ? 1 : a.id - b.id);
const byDepth = (a: Item, b: Item): number => a.order - b.order || (b.z < a.z ? -1 : b.z > a.z ? 1 : a.id - b.id);

/**
 * Lista reaproveitada de um quadro para o outro: `length = 0` joga a memória fora e ela nasce de novo no quadro seguinte (dezenas
 * de KB por quadro). O tamanho só encolhe no fim (`end`), quando a lista fica mesmo menor.
 */
class Bag<T> {
  readonly items: T[] = [];
  n = 0;

  add(x: T): void {
    this.items[this.n++] = x;
  }

  /** Corta a sobra do quadro anterior e devolve a lista pronta. */
  end(): T[] {
    if (this.items.length > this.n) this.items.length = this.n;
    return this.items;
  }
}

/** Nada a desenhar: transparente comum com opacidade zero. */
function unseen(o: Drawable, m: THREE.Material): boolean {
  if (m.opacity > 0 || !m.transparent || m.depthWrite || o.onBeforeRender !== noRender) return false;
  const k = m as THREE.Material & { isSpriteMaterial?: boolean; isMeshBasicMaterial?: boolean; isLineBasicMaterial?: boolean };
  return (k.isSpriteMaterial === true || k.isMeshBasicMaterial === true || k.isLineBasicMaterial === true) && (m.blending === THREE.NormalBlending || m.blending === THREE.AdditiveBlending);
}

/** Lote vazio neste quadro. */
function empty(o: Drawable): boolean {
  if (o.onBeforeRender !== noRender) return false;
  return o.isInstancedMesh ? o.count === 0 : (o.geometry as THREE.InstancedBufferGeometry).instanceCount === 0 || o.geometry.drawRange.count === 0;
}

export class FrameScene {
  readonly quads: QuadBatch;
  private readonly lists: Record<Pass, THREE.Object3D[]> = { all: [], solid: [], casters: [], flat: [] };
  /** O que a câmera do jogo desenha: `all` sem os sólidos fora do quadro. */
  private view: THREE.Object3D[] = [];
  private readonly lights = new Bag<THREE.Object3D>();
  private readonly opaque = new Bag<Item>();
  /** Sólidos fora do quadro da câmera: só o reflexo e outras câmeras os veem. */
  private readonly aside = new Bag<Item>();
  private readonly clear = new Bag<Item>();
  /** Transparentes prontos (com os lotes no lugar) e grupos com ordem própria: iguais para todas as câmeras. */
  private readonly tail = new Bag<THREE.Object3D>();
  private readonly pool: Item[] = [];
  private used = 0;
  /** `all` montada neste quadro? (só quando alguma câmera além da do jogo desenha) */
  private whole = false;
  private readonly bags = { view: new Bag<THREE.Object3D>(), all: new Bag<THREE.Object3D>(), solid: new Bag<THREE.Object3D>(), casters: new Bag<THREE.Object3D>(), flat: new Bag<THREE.Object3D>() };
  private readonly plain: Record<'solid' | 'casters' | 'flat', Bag<THREE.Object3D>[]> = {
    solid: [new Bag(), new Bag(), new Bag(), new Bag()],
    casters: [new Bag(), new Bag(), new Bag(), new Bag()],
    flat: [new Bag(), new Bag(), new Bag(), new Bag()],
  };
  /** Objetos desenháveis com filhos: durante os passes, os filhos (já nas listas) ficam de fora. */
  private readonly nested: { o: THREE.Object3D; kids: THREE.Object3D[] }[] = [];
  private nests = 0;
  private real: THREE.Object3D[] | null = null;
  /** Grupos com ordem própria: por último, como no three.js. */
  private readonly late: THREE.Object3D[] = [];
  private readonly ordered = new Bag<THREE.Object3D>();
  private mask = 1;
  private camera: THREE.Camera | null = null;
  /** Sobe a cada mapa de sombra redesenhado (o passe do sol reaproveita o mapa). */
  shadowVersion = 0;
  /** Malhas de forma do poço (`DrawPool.shapes`): entram nos passes que só olham a forma. */
  shapes: readonly THREE.Mesh[] = [];
  /** Os passes contam como um quadro só para o three.js: ele envia os dados de cada geometria uma vez, e não em cada passe. */
  private readonly frameNumber: FrameNumber;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    arena?: InstanceArena,
  ) {
    this.quads = new QuadBatch(arena);
    this.frameNumber = new FrameNumber(renderer);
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
    // outra câmera (reflexo, mapa de ambiente) vê o que está fora do quadro da câmera do jogo: a lista inteira
    const render = renderer.render as THREE.WebGLRenderer['render'] | undefined;
    if (render)
      renderer.render = (s, camera) => {
        if (!this.real || s !== this.scene || camera === this.camera || s.children !== this.view) return render.call(renderer, s, camera);
        s.children = this.everything();
        try {
          render.call(renderer, s, camera);
        } finally {
          s.children = this.view;
        }
      };
  }

  /** A cena está com as listas do quadro no lugar da árvore? */
  get active(): boolean {
    return this.real !== null;
  }

  /** Dentro do quadro da câmera do jogo no último `item` (a mesma conta do three.js). */
  private inside = true;

  private item(o: Drawable, m: THREE.Material, quad: boolean): Item {
    let it = this.pool[this.used++];
    if (!it) this.pool.push((it = { o, order: 0, material: 0, variant: 0, z: 0, id: 0, quad: false }));
    it.o = o;
    it.order = o.renderOrder;
    it.material = (m as unknown as { id: number }).id;
    it.variant = o.isBatchedMesh ? 3 : o.isInstancedMesh ? 2 : 0;
    it.id = o.id;
    it.quad = quad;
    // a mesma profundidade que o three.js usa para ordenar
    this.inside = true;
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
      sphere.copy(s!).applyMatrix4(o.matrixWorld);
      v.set(sphere.center.x, sphere.center.y, sphere.center.z, 1);
      if (o.frustumCulled) this.inside = o.sortSphere ? frustum.intersectsObject(o) : frustum.intersectsSphere(sphere);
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
        this.lights.add(o);
      } else if (o.isMesh || o.isSprite || o.isLine || o.isPoints) {
        overlay = this.draw(o, overlay) || overlay;
        if (kids.length) {
          const n = (this.nested[this.nests++] ??= { o, kids });
          n.o = o;
          n.kids = kids;
        }
      }
    }
    for (let i = 0; i < kids.length; i++) {
      const k = kids[i] as Drawable;
      // escondido, ou peça sem filhos que já saiu num lote: mais da metade da árvore, sem entrar em cada um
      if (!k.visible || (k.layers.mask === 0 && k.children.length === 0)) continue;
      this.visit(k, overlay);
    }
  }

  /** Põe o objeto nas listas; devolve se ele é camada sobreposta (os filhos também ficam fora da oclusão). */
  private draw(o: Drawable, overlay: boolean): boolean {
    const multi = Array.isArray(o.material);
    const m = multi ? (o.material as THREE.Material[])[0]! : (o.material as THREE.Material);
    if (!m) return false;
    const over = overlay || (!multi && !m.depthWrite) || !o.isMesh;
    if (!multi && (!m.visible || unseen(o, m))) return over;
    // lote sem nenhuma peça agora (foguetes, aves, anéis): o three.js trocaria de programa só para desenhar zero
    if (empty(o)) return over;
    // material transparente (ou lista deles) depois dos sólidos, do fundo para a frente
    const clear = !multi && m.transparent;
    const it = this.item(o, m, clear && batchable(o));
    (clear ? this.clear : this.inside ? this.opaque : this.aside).add(it);
    // quatro levas: comum, instanciada, instanciada com cor e poço (cada uma é uma variante do material do passe)
    // a forma das peças do poço vai por `shapes`, sem separar por material
    if (o.shaped) return over;
    const k = o.isBatchedMesh ? 3 : !o.isInstancedMesh ? 0 : o.instanceColor ? 2 : 1;
    if (!over) {
      if (this.inside) this.plain.solid[k]!.add(o);
      if (!o.castShadow) this.plain.flat[k]!.add(o);
    }
    if (o.castShadow && !o.isSprite) this.plain.casters[k]!.add(o);
    return over;
  }

  /** Percorre a cena com as matrizes de mundo prontas e a câmera no lugar final do quadro. */
  collect(camera: THREE.Camera): void {
    this.camera = camera;
    this.mask = camera.layers.mask;
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv, camera.coordinateSystem, camera.reversedDepth);
    this.used = this.nests = this.late.length = 0;
    this.lights.n = this.opaque.n = this.aside.n = this.clear.n = this.tail.n = this.ordered.n = 0;
    for (const p of PASSES) for (const l of this.plain[p]) l.n = 0;
    const top = this.scene.children;
    for (let i = 0; i < top.length; i++) this.visit(top[i] as Drawable, false);
    for (const m of this.shapes) {
      if (!m.visible) continue;
      this.plain.solid[3]!.add(m);
      this.plain[m.castShadow ? 'casters' : 'flat'][3]!.add(m);
    }
    // vizinhos que cabem num lote viram um desenho só
    const clear = this.clear.end().sort(byDepth);
    for (const it of clear) this.ordered.add(it.o);
    const list = this.ordered.end();
    this.quads.begin();
    for (let i = 0; i < list.length; ) {
      let j = i;
      while (j < list.length && clear[j]!.quad) j++;
      if (j - i >= MIN_RUN) {
        this.quads.pack(list, i, j, this.tail);
        i = j;
      } else {
        const end = Math.max(j, i + 1);
        for (; i < end; i++) this.tail.add(list[i]!);
      }
    }
    if (this.late.length > 1) this.late.sort((a, b) => a.renderOrder - b.renderOrder);
    for (const o of this.late) this.tail.add(o);
    this.tail.end();
    this.lights.end();
    const { view } = this.bags;
    view.n = 0;
    for (const o of this.lights.items) view.add(o);
    for (const it of this.opaque.end().sort(byMaterial)) view.add(it.o);
    for (const o of this.tail.items) view.add(o);
    this.view = view.end();
    this.whole = false;
    for (const p of PASSES) {
      const out = this.bags[p];
      out.n = 0;
      // em todas as listas: com outro conjunto de luzes, o three.js refaria os programas a cada passe
      if (p !== 'casters') for (const o of this.lights.items) out.add(o);
      for (const l of this.plain[p]) for (let i = 0; i < l.n; i++) out.add(l.items[i]!);
      this.lists[p] = out.end();
      for (const l of this.plain[p]) l.end();
    }
  }

  /** A lista inteira, com os sólidos fora do quadro da câmera, na mesma ordem: montada na primeira vez que outra câmera desenha. */
  private everything(): THREE.Object3D[] {
    if (this.whole) return this.lists.all;
    this.whole = true;
    const { all } = this.bags;
    all.n = 0;
    for (const o of this.lights.items) all.add(o);
    const a = this.opaque.items;
    const b = this.aside.end().sort(byMaterial);
    for (let i = 0, j = 0; i < a.length || j < b.length; ) {
      if (j >= b.length || (i < a.length && byMaterial(a[i]!, b[j]!) <= 0)) all.add(a[i++]!.o);
      else all.add(b[j++]!.o);
    }
    for (const o of this.tail.items) all.add(o);
    return (this.lists.all = all.end());
  }

  /** Roda os passes do quadro com as listas no lugar da árvore. */
  run(passes: () => void): void {
    const r = this.renderer;
    const sort = r.sortObjects;
    this.real = this.scene.children;
    this.scene.children = this.view;
    for (let i = 0; i < this.nests; i++) this.nested[i]!.o.children = EMPTY;
    // as listas já estão na ordem do three.js
    r.sortObjects = false;
    this.frameNumber.hold();
    try {
      passes();
    } finally {
      this.frameNumber.release();
      r.sortObjects = sort;
      this.scene.children = this.real;
      this.real = null;
      for (let i = 0; i < this.nests; i++) this.nested[i]!.o.children = this.nested[i]!.kids;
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
    return { all: this.whole ? l.all.length : this.view.length + this.aside.n, solid: l.solid.length, casters: l.casters.length, flat: l.flat.length, quads: this.quads.draws };
  }

  dispose(): void {
    this.quads.dispose();
  }
}
