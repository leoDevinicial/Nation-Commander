import * as THREE from 'three';

/**
 * Malha grande dividida em blocos (25/12). O chão do mapa e o relevo em volta eram uma malha só cada: a placa processava
 * os vértices do mapa inteiro em cada passe, mesmo com a câmera olhando um canto. Os blocos dividem os mesmos vértices
 * (posição, normal, cor: os mesmos buffers) e só têm índices próprios, então mexer nos vértices continua valendo para
 * todos e o recorte do three.js descarta os blocos fora da vista. Os triângulos desenhados são exatamente os mesmos.
 */
export function chunkedMesh(geo: THREE.BufferGeometry, material: THREE.Material, span: number, pad: number, setup: (m: THREE.Mesh) => void): THREE.Group {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const index = geo.index!.array;
  const chunks = new Map<string, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]!;
    const b = index[i + 1]!;
    const c = index[i + 2]!;
    const key = `${Math.floor((pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3 / span)},${Math.floor((pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3 / span)}`;
    let l = chunks.get(key);
    if (!l) chunks.set(key, (l = []));
    l.push(a, b, c);
  }
  const group = new THREE.Group();
  const v = new THREE.Vector3();
  for (const idx of chunks.values()) {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(geo.attributes)) g.setAttribute(name, a);
    g.setIndex(pos.count > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    const box = new THREE.Box3();
    for (const k of idx) box.expandByPoint(v.fromBufferAttribute(pos, k));
    // folga: a altura dos vértices pode mudar depois (leito das estradas)
    box.expandByScalar(pad);
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, material);
    m.matrixAutoUpdate = false;
    setup(m);
    group.add(m);
  }
  return group;
}

/** Libera os índices dos blocos (os vértices são da malha original, liberada por quem a criou). */
export function disposeChunks(group: THREE.Object3D): void {
  for (const m of group.children) (m as THREE.Mesh).geometry.dispose();
}

/**
 * Onde há água à vista. Guarda a caixa de cada bloco do mapa com chão abaixo do nível da água; sem nenhum bloco desses no
 * quadro, a água está inteira atrás do chão e nem ela nem o reflexo (que redesenha a cena) precisam ser desenhados.
 */
export class WetBlocks {
  private readonly boxes: THREE.Box3[] = [];
  private readonly frustum = new THREE.Frustum();
  private readonly pv = new THREE.Matrix4();

  constructor(heights: ArrayLike<number>, nx: number, nz: number, step: number, level: number, blockSteps: number) {
    for (let bz = 0; bz < nz - 1; bz += blockSteps)
      for (let bx = 0; bx < nx - 1; bx += blockSteps) {
        const box = new THREE.Box3();
        for (let z = bz; z <= Math.min(nz - 1, bz + blockSteps); z++)
          for (let x = bx; x <= Math.min(nx - 1, bx + blockSteps); x++)
            // o vértice molhado puxa os triângulos em volta: a caixa vai um passo além
            if (heights[z * nx + x]! < level + 0.02) {
              box.expandByPoint(new THREE.Vector3((x - 1) * step, level, (z - 1) * step));
              box.expandByPoint(new THREE.Vector3((x + 1) * step, level, (z + 1) * step));
            }
        if (!box.isEmpty()) this.boxes.push(box.expandByScalar(0.05));
      }
  }

  get count(): number {
    return this.boxes.length;
  }

  /** `camera` com as matrizes atualizadas. */
  inView(camera: THREE.Camera): boolean {
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    for (const b of this.boxes) if (this.frustum.intersectsBox(b)) return true;
    return false;
  }
}

/** Ordem dos sólidos grandes de fundo: depois de tudo que os cobre (25/12), para não pintar o que vai ser tapado. */
export const BACKDROP_ORDER = { ground: 5, skirt: 6, sky: 7 } as const;
