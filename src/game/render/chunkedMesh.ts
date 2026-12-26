import * as THREE from 'three';
import type { UvRect } from './water/mirror.ts';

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

  /** `rise`: o quanto a água ainda pode subir acima do nível e quanto avança sobre a margem (malha de ondas). */
  constructor(heights: ArrayLike<number>, nx: number, nz: number, step: number, level: number, blockSteps: number, rise: { up: number; out: number } | null = null, rim = 0) {
    const wetBelow = level + (rise ? 0.15 : 0.02);
    for (let bz = 0; bz < nz - 1; bz += blockSteps)
      for (let bx = 0; bx < nx - 1; bx += blockSteps) {
        const box = new THREE.Box3();
        for (let z = bz; z <= Math.min(nz - 1, bz + blockSteps); z++)
          for (let x = bx; x <= Math.min(nx - 1, bx + blockSteps); x++)
            // o vértice molhado puxa os triângulos em volta: a caixa vai um passo além
            if (heights[z * nx + x]! < wetBelow) {
              box.expandByPoint(new THREE.Vector3((x - 1) * step, level, (z - 1) * step));
              box.expandByPoint(new THREE.Vector3((x + 1) * step, level, (z + 1) * step));
              // mapa Europa: na borda, a água segue `rim` para fora
              if (rim && (x === 0 || z === 0 || x === nx - 1 || z === nz - 1))
                box.expandByPoint(new THREE.Vector3(x === 0 ? -rim : x === nx - 1 ? x * step + rim : x * step, level, z === 0 ? -rim : z === nz - 1 ? z * step + rim : z * step));
            }
        if (box.isEmpty()) continue;
        if (rise) box.expandByVector(new THREE.Vector3(rise.out, rise.up, rise.out));
        this.boxes.push(box.expandByScalar(0.05));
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

  private readonly uv: UvRect = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private readonly corner = new Float64Array(12);

  /** Há água (com a folga) neste retângulo do mapa? */
  touches(x0: number, z0: number, x1: number, z1: number): boolean {
    for (const b of this.boxes) if (b.max.x >= x0 && b.min.x <= x1 && b.max.z >= z0 && b.min.z <= z1) return true;
    return false;
  }

  /**
   * Onde a água dos blocos cai na tela de `pv` (projeção × vista), em frações de 0 a 1; null sem nenhuma. A caixa vai um
   * pouco além do bloco: a onda avança sobre a areia. O que fica atrás da câmera é cortado antes de projetar. Sem objeto
   * novo nenhum: roda todo quadro.
   */
  screenRect(pv: THREE.Matrix4, spread = 1.5): UvRect | null {
    const e = pv.elements;
    const r = this.uv;
    r.x0 = r.y0 = Infinity;
    r.x1 = r.y1 = -Infinity;
    const p = this.corner;
    const W = 1e-3;
    for (const b of this.boxes) {
      // já cobre a tela inteira: nenhum bloco muda mais nada
      if (r.x0 <= 0 && r.y0 <= 0 && r.x1 >= 1 && r.y1 >= 1) break;
      const y = (b.min.y + b.max.y) / 2;
      for (let i = 0; i < 4; i++) {
        const x = i === 0 || i === 3 ? b.min.x - spread : b.max.x + spread;
        const z = i < 2 ? b.min.z - spread : b.max.z + spread;
        p[i * 3] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
        p[i * 3 + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
        p[i * 3 + 2] = e[3]! * x + e[7]! * y + e[11]! * z + e[15]!;
      }
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (let i = 0; i < 4; i++) {
        const n = ((i + 1) % 4) * 3;
        const c = i * 3;
        const aw = p[c + 2]!;
        const cut = aw > W !== p[n + 2]! > W;
        // o canto e, se a aresta cruza o plano da câmera, o ponto do cruzamento
        for (let k = 0; k < 2; k++) {
          if (k === 0 ? !(aw > W) : !cut) continue;
          const f = k === 0 ? 0 : (W - aw) / (p[n + 2]! - aw);
          const w = k === 0 ? aw : W;
          const u = ((p[c]! + (p[n]! - p[c]!) * f) / w) * 0.5 + 0.5;
          const t = ((p[c + 1]! + (p[n + 1]! - p[c + 1]!) * f) / w) * 0.5 + 0.5;
          if (u < x0) x0 = u;
          if (u > x1) x1 = u;
          if (t < y0) y0 = t;
          if (t > y1) y1 = t;
        }
      }
      // bloco inteiro fora da tela não conta
      if (x1 < 0 || y1 < 0 || x0 > 1 || y0 > 1 || x1 < x0) continue;
      r.x0 = Math.min(r.x0, Math.max(0, x0));
      r.y0 = Math.min(r.y0, Math.max(0, y0));
      r.x1 = Math.max(r.x1, Math.min(1, x1));
      r.y1 = Math.max(r.y1, Math.min(1, y1));
    }
    return r.x1 > r.x0 && r.y1 > r.y0 ? r : null;
  }
}

/** Ordem dos sólidos grandes de fundo: depois de tudo que os cobre (25/12), para não pintar o que vai ser tapado. */
export const BACKDROP_ORDER = { ground: 5, skirt: 6, sky: 7 } as const;
