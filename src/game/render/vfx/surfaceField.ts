import * as THREE from "three";
import { ModelCollider, type ColliderHit } from "./modelCollider.ts";

/**
 * Altura real do topo de um prédio (16/12): grade de raios verticais contra o modelo, feita uma vez por modelo. Os
 * pedaços que caem num prédio param na superfície que existe (telhado, laje, torre), não numa caixa invisível na
 * altura do tipo: antes, no QG, o "telhado" ficava a 5,1 e os blocos paravam no ar ao lado do prédio.
 */
export class SurfaceField {
  private constructor(
    private readonly cx: number,
    private readonly cz: number,
    private readonly half: number,
    private readonly n: number,
    private readonly h: Float32Array,
  ) {}

  /** Lado da grade pelo tamanho do prédio (célula de ~0,7 mundo, de 5 a 9). */
  static cells(footprint: number): number {
    return Math.max(5, Math.min(9, Math.round(footprint / 0.7)));
  }

  static build(
    targets: THREE.Object3D | ModelCollider,
    center: THREE.Vector3,
    footprint: number,
    top: number,
  ): SurfaceField {
    const col = targets instanceof ModelCollider ? targets : ModelCollider.from(targets);
    const n = SurfaceField.cells(footprint);
    const half = footprint / 2;
    const h = new Float32Array(n * n);
    for (let iz = 0; iz < n; iz++)
      for (let ix = 0; ix < n; ix++) {
        from.set(
          center.x - half + ((ix + 0.5) / n) * footprint,
          top + 8,
          center.z - half + ((iz + 0.5) / n) * footprint,
        );
        const hit = col.raycast(from, down, top + 12, hitOut);
        h[iz * n + ix] = hit ? Math.max(0, hit.point.y) : 0;
      }
    return new SurfaceField(center.x, center.z, half, n, h);
  }

  /** Altura do modelo em (x, z), ou -1 fora da área do prédio. */
  at(x: number, z: number): number {
    const u = (x - this.cx + this.half) / (this.half * 2);
    const v = (z - this.cz + this.half) / (this.half * 2);
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return -1;
    return this.h[Math.floor(v * this.n) * this.n + Math.floor(u * this.n)]!;
  }
}

const hitOut: ColliderHit = { t: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), lum: 0.5 };
const from = new THREE.Vector3();
const down = new THREE.Vector3(0, -1, 0);
