import * as THREE from 'three';

/**
 * Recorte da decoração pela vista (19/12). Árvores, arbustos e pedras são poucas malhas instanciadas que cobrem o mapa
 * inteiro, então o recorte do three.js nunca descartava nada: a placa desenhava toda a floresta em cada passe (sombra,
 * reflexo da água, cena, oclusão de ambiente), mesmo com a câmera olhando um canto do mapa.
 *
 * Aqui o mapa é dividido em blocos e cada bloco recebe uma classe a cada quadro:
 *   0 = a câmera vê, 1 = só o reflexo da água vê, 2 = só a sombra (ou outra vista) alcança, 3 = ninguém vê.
 * As instâncias de cada malha ficam no buffer na ordem dessas classes, e a malha desenha um prefixo por passe
 * (`DecorView.countFor`): a câmera desenha as da classe 0, o reflexo as de 0 e 1, a sombra e as outras vistas todas
 * as visíveis. Nenhuma chamada de desenho a mais; o que cada passe desenha é o mesmo que ele enxergaria antes, só sem
 * o que fica fora dele. O teste é conservador (caixa real das instâncias + folga do balanço ao vento).
 */

/** Lado de um bloco, em células: 6×6 blocos no mapa de 96, 10×10 no de 160. */
export const VIEW_CHUNK_CELLS = 16;
/** Folga em volta da caixa de cada bloco (balanço das copas ao vento, arredondamento). */
const PAD = 1.2;
/** Abaixo de todo chão que recebe sombra (fundo da água). */
const SHADOW_FLOOR = -4;

export const enum DecorClass {
  Main = 0,
  Mirror = 1,
  Other = 2,
  None = 3,
}

export class DecorView {
  readonly nx: number;
  readonly nz: number;
  readonly span: number;
  /** Caixa das instâncias de cada bloco: minX, minY, minZ, maxX, maxY, maxZ. */
  private readonly boxes: Float32Array;
  /** Classe atual de cada bloco (todos visíveis até o primeiro recorte). */
  readonly cls: Uint8Array;
  /** Os blocos que ninguém vê também vão para o buffer, depois de todos os outros (a sonda de ambiente olha em volta inteira). */
  rest = false;

  setRest(on: boolean): void {
    if (on === this.rest) return;
    this.rest = on;
    this.sphereDirty = true;
  }
  private readonly next: Uint8Array;
  private readonly box = new THREE.Box3();
  private readonly mirrored = new THREE.Box3();
  private readonly swept = new THREE.Box3();
  private readonly main = new THREE.Frustum();
  private readonly mainNoFar = new THREE.Frustum();
  private readonly pv = new THREE.Matrix4();
  private readonly union = new THREE.Box3();
  private readonly sphere = new THREE.Sphere();
  private sphereDirty = true;

  constructor(worldW: number, worldH: number, cellSize: number) {
    this.span = VIEW_CHUNK_CELLS * cellSize;
    this.nx = Math.max(1, Math.ceil(worldW / this.span));
    this.nz = Math.max(1, Math.ceil(worldH / this.span));
    const n = this.nx * this.nz;
    this.boxes = new Float32Array(n * 6);
    for (let c = 0; c < n; c++) {
      this.boxes.fill(Infinity, c * 6, c * 6 + 3);
      this.boxes.fill(-Infinity, c * 6 + 3, c * 6 + 6);
    }
    this.cls = new Uint8Array(n);
    this.next = new Uint8Array(n);
  }

  /** Bloco do ponto (x, z) do mundo (fora do mapa, o bloco da borda). */
  chunkOf(x: number, z: number): number {
    const cx = Math.min(this.nx - 1, Math.max(0, Math.floor(x / this.span)));
    const cz = Math.min(this.nz - 1, Math.max(0, Math.floor(z / this.span)));
    return cz * this.nx + cx;
  }

  /** Aumenta a caixa do bloco `c` para conter `b` (a caixa de uma instância já posicionada). */
  grow(c: number, b: THREE.Box3): void {
    const o = c * 6;
    const a = this.boxes;
    a[o] = Math.min(a[o]!, b.min.x - PAD);
    a[o + 1] = Math.min(a[o + 1]!, b.min.y - PAD);
    a[o + 2] = Math.min(a[o + 2]!, b.min.z - PAD);
    a[o + 3] = Math.max(a[o + 3]!, b.max.x + PAD);
    a[o + 4] = Math.max(a[o + 4]!, b.max.y + PAD);
    a[o + 5] = Math.max(a[o + 5]!, b.max.z + PAD);
    this.sphereDirty = true;
  }

  /**
   * Esfera que envolve todos os blocos visíveis para algum passe (o volume de recorte das malhas: mais barato que
   * percorrer as instâncias e sempre maior que elas).
   */
  visibleSphere(out: THREE.Sphere): THREE.Sphere {
    if (this.sphereDirty) {
      this.sphereDirty = false;
      this.union.makeEmpty();
      const a = this.boxes;
      for (let c = 0; c < this.cls.length; c++) {
        const o = c * 6;
        if ((this.cls[c] === DecorClass.None && !this.rest) || !(a[o]! <= a[o + 3]!)) continue;
        this.box.min.set(a[o]!, a[o + 1]!, a[o + 2]!);
        this.box.max.set(a[o + 3]!, a[o + 4]!, a[o + 5]!);
        this.union.union(this.box);
      }
      if (this.union.isEmpty()) this.sphere.makeEmpty();
      else this.union.getBoundingSphere(this.sphere);
    }
    return out.copy(this.sphere);
  }

  /** A sombra de `this.box` (a caixa arrastada pela luz até abaixo do chão) passa por algo que a câmera ou o reflexo veem? */
  private shadowSeen(sun: THREE.Vector3, mirrorY: number | null): boolean {
    if (sun.y < 0.05) return true;
    const b = this.swept.copy(this.box);
    const t = Math.max(0, this.box.max.y - SHADOW_FLOOR) / sun.y;
    const dx = -sun.x * t;
    const dz = -sun.z * t;
    b.min.x += Math.min(0, dx);
    b.max.x += Math.max(0, dx);
    b.min.z += Math.min(0, dz);
    b.max.z += Math.max(0, dz);
    b.min.y = Math.min(b.min.y, SHADOW_FLOOR);
    if (this.main.intersectsBox(b)) return true;
    if (mirrorY === null) return false;
    const { min, max } = b;
    this.mirrored.min.set(min.x, 2 * mirrorY - max.y, min.z);
    this.mirrored.max.set(max.x, 2 * mirrorY - min.y, max.z);
    return this.mainNoFar.intersectsBox(this.mirrored);
  }

  /**
   * Classifica os blocos para o quadro. `camera` é a câmera do jogo (matrizes atualizadas); `mirrorY`, a altura do
   * plano da água quando o reflexo planar está ligado; `shadow`, o volume da luz do sol. `all` força tudo visível
   * (a sonda de ambiente olha em todas as direções). `sun` (direção para o sol) descarta os blocos cuja sombra não cai
   * em nada que a câmera ou o reflexo mostram (25/12). Devolve true se alguma classe mudou.
   */
  classify(camera: THREE.Camera | null, mirrorY: number | null, shadow: THREE.Frustum | null, all = false, sun: THREE.Vector3 | null = null): boolean {
    const n = this.cls.length;
    if (all || !camera) this.next.fill(DecorClass.Main);
    else {
      this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this.main.setFromProjectionMatrix(this.pv, camera.coordinateSystem, camera.reversedDepth);
      // o reflexo usa a projeção oblíqua (plano próximo na água, plano distante inclinado): sem o plano distante, o
      // teste espelhado nunca recorta algo que o reflexo desenharia
      this.mainNoFar.copy(this.main);
      this.mainNoFar.planes[4]!.set(new THREE.Vector3(0, 0, 0), 1);
      const a = this.boxes;
      for (let c = 0; c < n; c++) {
        const o = c * 6;
        if (!(a[o]! <= a[o + 3]!)) {
          this.next[c] = DecorClass.None;
          continue;
        }
        this.box.min.set(a[o]!, a[o + 1]!, a[o + 2]!);
        this.box.max.set(a[o + 3]!, a[o + 4]!, a[o + 5]!);
        let k: DecorClass = DecorClass.None;
        if (this.main.intersectsBox(this.box)) k = DecorClass.Main;
        else {
          if (mirrorY !== null) {
            // a câmera espelhada vê a caixa espelhada pela água
            this.mirrored.min.set(a[o]!, 2 * mirrorY - a[o + 4]!, a[o + 2]!);
            this.mirrored.max.set(a[o + 3]!, 2 * mirrorY - a[o + 1]!, a[o + 5]!);
            if (this.mainNoFar.intersectsBox(this.mirrored)) k = DecorClass.Mirror;
          }
          if (k === DecorClass.None && shadow && shadow.intersectsBox(this.box) && (!sun || this.shadowSeen(sun, mirrorY))) k = DecorClass.Other;
        }
        this.next[c] = k;
      }
    }
    let changed = false;
    for (let c = 0; c < n; c++) {
      if (this.next[c] !== this.cls[c]) {
        changed = true;
        break;
      }
    }
    if (changed) {
      this.cls.set(this.next);
      this.sphereDirty = true;
    }
    return changed;
  }
}

/**
 * Quantas instâncias (do começo do buffer) o passe desenha: `counts` = [classe 0, classes 0–1, classes 0–2, tudo].
 * `main` é a câmera do jogo e `mirror` a câmera do reflexo da água; qualquer outra vista desenha todas as visíveis.
 */
export function countFor(camera: THREE.Camera, main: THREE.Camera | null, mirror: THREE.Camera | null, counts: readonly number[]): number {
  if (camera === main) return counts[0]!;
  if (camera === mirror) return counts[1]!;
  return counts[3] ?? counts[2]!;
}

/**
 * Copia as instâncias visíveis para o começo de `dst` (matrizes, 16 números) e `dstC` (cores, 3), na ordem das classes
 * dos blocos: primeiro as que a câmera vê, depois as que só o reflexo vê, depois as que só a sombra alcança. As
 * escondidas (sob prédios, rareadas pelo KGPS) e as dos blocos que ninguém vê ficam de fora. Com `rest`, as dos blocos
 * que ninguém vê vão no fim. Devolve os prefixos [classe 0, classes 0–1, classes 0–2, tudo o que está no buffer].
 */
export function compactInstances(
  base: Float32Array,
  colors: Float32Array | null,
  hidden: Uint8Array,
  chunk: Uint16Array,
  cls: Uint8Array,
  dst: Float32Array,
  dstC: Float32Array | null,
  rest = false,
): [number, number, number, number] {
  const n = hidden.length;
  let c0 = 0;
  let c1 = 0;
  let c2 = 0;
  let c3 = 0;
  for (let i = 0; i < n; i++) {
    if (hidden[i]) continue;
    const k = cls[chunk[i]!];
    if (k === DecorClass.Main) c0++;
    else if (k === DecorClass.Mirror) c1++;
    else if (k === DecorClass.Other) c2++;
    else if (rest) c3++;
  }
  let o0 = 0;
  let o1 = c0;
  let o2 = c0 + c1;
  let o3 = o2 + c2;
  for (let i = 0; i < n; i++) {
    if (hidden[i]) continue;
    const k = cls[chunk[i]!];
    const j = k === DecorClass.Main ? o0++ : k === DecorClass.Mirror ? o1++ : k === DecorClass.Other ? o2++ : rest ? o3++ : -1;
    if (j < 0) continue;
    // cópia à mão: sem `subarray`, nenhum objeto novo por instância (nada para o coletor de lixo)
    const si = i * 16;
    const di = j * 16;
    for (let q = 0; q < 16; q++) dst[di + q] = base[si + q]!;
    if (colors && dstC) {
      dstC[j * 3] = colors[i * 3]!;
      dstC[j * 3 + 1] = colors[i * 3 + 1]!;
      dstC[j * 3 + 2] = colors[i * 3 + 2]!;
    }
  }
  return [c0, c0 + c1, c0 + c1 + c2, c0 + c1 + c2 + c3];
}
