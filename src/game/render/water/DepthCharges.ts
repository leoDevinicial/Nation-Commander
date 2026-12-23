import * as THREE from 'three';
import { DEPTH_CHARGE } from '../../../../shared/sim/ballistics.ts';
import type { WaterField } from './WaterField.ts';
import type { WaterFx } from './WaterFx.ts';

interface Drum {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** Segundos desde o lançamento (negativo = ainda no trilho), duração do voo e instante da explosão. */
  age: number;
  air: number;
  boom: number;
  spin: number;
  wet: boolean;
  main: boolean;
}

/**
 * Cargas de profundidade do contratorpedeiro (23/12, Grande Guerra): o lançador em Y joga os tambores em arco, eles
 * batem na água, afundam e explodem submersos em volta do submarino. A do meio explode quando o dano entra na simulação
 * (`DEPTH_CHARGE.flight`); as dos lados, logo antes e logo depois. Só visual.
 */
export class DepthCharges {
  private readonly geo = new THREE.CylinderGeometry(0.055, 0.055, 0.15, 10);
  private readonly mat = new THREE.MeshStandardMaterial({ color: '#3f4a45', roughness: 0.6, metalness: 0.4 });
  private readonly live: Drum[] = [];

  constructor(
    private readonly scene: THREE.Object3D,
    private readonly field: WaterField,
    private readonly fx: WaterFx,
  ) {}

  /** `rate` = velocidade da partida (o dano chega no relógio da simulação). */
  drop(fromX: number, fromY: number, fromZ: number, toX: number, toZ: number, rate: number): void {
    if (this.live.length >= 36) return;
    const d = Math.hypot(toX - fromX, toZ - fromZ) || 1;
    // os três caem em linha, de través para quem lança
    const px = -(toZ - fromZ) / d;
    const pz = (toX - fromX) / d;
    for (const k of [0, -1, 1]) {
      const mesh = new THREE.Mesh(this.geo, this.mat);
      mesh.castShadow = true;
      mesh.visible = false;
      this.scene.add(mesh);
      const off = k * 1.05;
      this.live.push({
        mesh,
        from: new THREE.Vector3(fromX, fromY, fromZ),
        to: new THREE.Vector3(toX + px * off, 0, toZ + pz * off),
        age: k ? -0.09 * (k + 1.5) : 0,
        air: 0.85 / rate,
        boom: (DEPTH_CHARGE.flight + k * 0.22) / rate,
        spin: 5 + Math.random() * 4,
        wet: false,
        main: k === 0,
      });
    }
  }

  update(dt: number): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const c = this.live[i]!;
      c.age += dt;
      if (c.age < 0) continue;
      const m = c.mesh;
      m.visible = true;
      const surf = this.field.height(c.to.x, c.to.z);
      if (c.age < c.air) {
        const t = c.age / c.air;
        m.position.lerpVectors(c.from, c.to, t);
        m.position.y = c.from.y * (1 - t) + surf * t + 4 * 1.5 * t * (1 - t);
        m.rotation.set(c.age * c.spin, 0, Math.PI / 2);
      } else {
        if (!c.wet) {
          c.wet = true;
          this.fx.splash(c.to.x, c.to.z, 'small');
        }
        // afunda devagar, com um fio de bolhas
        m.position.set(c.to.x, surf - (c.age - c.air) * 0.55, c.to.z);
        m.rotation.x += dt * 1.2;
      }
      if (c.age >= c.boom) {
        this.fx.underwaterBlast(c.to.x, c.to.z, c.main ? 1.25 : 0.85);
        m.removeFromParent();
        this.live.splice(i, 1);
      }
    }
  }

  /** Quantos tambores estão no ar ou afundando. */
  get count(): number {
    return this.live.length;
  }

  dispose(): void {
    for (const c of this.live) c.mesh.removeFromParent();
    this.live.length = 0;
    this.geo.dispose();
    this.mat.dispose();
  }
}
