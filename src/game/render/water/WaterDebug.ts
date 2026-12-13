import * as THREE from 'three';
import { WATER } from './waves.ts';
import type { WaterField } from './WaterField.ts';

/**
 * Depuração da água (14/12), só em desenvolvimento: `localStorage.ncWaterDebug = '1'` e recarregar.
 * - Grade de pontos amarelos na altura que o JOGO calcula (`WaterField.height`) em volta da câmera: se a malha
 *   desenhada passa por eles, a onda visível e a consultada estão sincronizadas.
 * - Pontos vermelhos: sondas dos cascos (proa, popa, costados) neste quadro.
 * - Anéis ciano: frente de cada perturbação local viva.
 */
export class WaterDebug {
  readonly group = new THREE.Group();
  private readonly grid: THREE.Points;
  private readonly probes: THREE.Points;
  private readonly rings: THREE.LineLoop[] = [];
  private readonly center = new THREE.Vector2();
  static readonly GRID = 25;
  static readonly STEP = 0.8;

  static enabled(): boolean {
    try {
      return import.meta.env.DEV && globalThis.localStorage?.getItem('ncWaterDebug') === '1';
    } catch {
      return false;
    }
  }

  constructor(private readonly field: WaterField) {
    const n = WaterDebug.GRID * WaterDebug.GRID;
    this.grid = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)),
      new THREE.PointsMaterial({ color: '#ffe14d', size: 4, sizeAttenuation: false, depthTest: false }),
    );
    this.probes = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(256 * 3), 3)),
      new THREE.PointsMaterial({ color: '#ff3b3b', size: 7, sizeAttenuation: false, depthTest: false }),
    );
    this.grid.renderOrder = this.probes.renderOrder = 50;
    this.grid.frustumCulled = this.probes.frustumCulled = false;
    this.group.add(this.grid, this.probes);
    for (let i = 0; i < WATER.maxDisturbances; i++) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k < 48; k++) pts.push(new THREE.Vector3(Math.cos((k / 48) * Math.PI * 2), 0, Math.sin((k / 48) * Math.PI * 2)));
      const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#43e6ff', depthTest: false }));
      ring.visible = false;
      ring.renderOrder = 50;
      this.rings.push(ring);
      this.group.add(ring);
    }
    field.debugProbes = [];
  }

  /** Centro da grade (o alvo da câmera). */
  setCenter(x: number, z: number): void {
    this.center.set(x, z);
  }

  update(): void {
    const f = this.field;
    const g = WaterDebug.GRID;
    const pos = this.grid.geometry.getAttribute('position') as THREE.BufferAttribute;
    const cx = Math.round(this.center.x / WaterDebug.STEP) * WaterDebug.STEP;
    const cz = Math.round(this.center.y / WaterDebug.STEP) * WaterDebug.STEP;
    for (let i = 0; i < g; i++)
      for (let j = 0; j < g; j++) {
        const x = cx + (i - g / 2) * WaterDebug.STEP;
        const z = cz + (j - g / 2) * WaterDebug.STEP;
        pos.setXYZ(i * g + j, x, f.isWater(x, z) ? f.height(x, z) : -50, z);
      }
    pos.needsUpdate = true;
    const probes = f.debugProbes ?? [];
    const pp = this.probes.geometry.getAttribute('position') as THREE.BufferAttribute;
    const n = Math.min(256, probes.length / 3);
    for (let i = 0; i < n; i++) pp.setXYZ(i, probes[i * 3]!, probes[i * 3 + 1]!, probes[i * 3 + 2]!);
    pp.needsUpdate = true;
    this.probes.geometry.setDrawRange(0, n);
    probes.length = 0;
    const live = f.activeDisturbances();
    this.rings.forEach((r, i) => {
      const d = live[i];
      r.visible = !!d;
      if (!d) return;
      const age = f.time - d.t0;
      const rad = Math.max(0.1, d.def.speed * age);
      r.position.set(d.x, WATER.level + 0.05, d.z);
      r.scale.set(rad, 1, rad);
    });
  }

  dispose(): void {
    this.field.debugProbes = null;
    this.group.traverse((o) => {
      if (o instanceof THREE.Points || o instanceof THREE.LineLoop) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.group.removeFromParent();
  }
}
