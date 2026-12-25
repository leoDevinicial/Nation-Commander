import * as THREE from 'three';
import { eraUnitBodyMaterial } from './materials.ts';
import { meshes } from './AirLayer.ts';
import { layerMeshes } from './BuildingVisuals.ts';
import { armAngle, CART_YAW, PIVOT, rocketPose, V2_SCALE, v2Arm, v2Model } from './models/epochRocket.ts';
import type { ModelLayers } from './models/kit.ts';

/** Fase do lançamento desta base: preparo (`k` 0..1), de pé na mesa ou já saindo; nula sem lançamento. */
export type PadPhase = { stage: 'preparing' | 'standing' | 'gone'; k: number } | null;

interface Pad {
  owner: number;
  root: THREE.Group;
  arm: THREE.Group;
  rocket: THREE.Group;
  seen: boolean;
}

/**
 * Carretas das bases de foguetes de 1939 (25/12, só visual): o braço que ergue o V-2 e o foguete que espera deitado. No
 * preparo, o foguete passa a ser o da `AirLayer`, exatamente na mesma pose; depois do lançamento, o próximo ocupa a carreta.
 */
export class RocketPads {
  private readonly pads = new Map<number, Pad>();
  private parts: { arm: ModelLayers; rocket: ModelLayers } | null = null;

  constructor(private readonly scene: THREE.Scene) {}

  begin(): void {
    for (const p of this.pads.values()) p.seen = false;
  }

  keep(id: number, owner: number, at: THREE.Vector3): void {
    let p = this.pads.get(id);
    if (p && p.owner !== owner) {
      p.root.removeFromParent();
      p = undefined;
    }
    if (!p) {
      const parts = (this.parts ??= { arm: v2Arm(), rocket: v2Model() });
      const [root, turn, arm, rocket] = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];
      turn.rotation.y = CART_YAW;
      arm.position.set(PIVOT.s, PIVOT.y, 0);
      arm.add(...layerMeshes(parts.arm, owner));
      // material das máquinas: o dos prédios suja de terra o que está perto de y = 0
      for (const m of arm.children as THREE.Mesh[]) if (m.userData.layer === 'body') m.material = eraUnitBodyMaterial(1, true);
      // o mesmo material do foguete em voo: a troca, no começo do preparo, não aparece
      rocket.add(meshes(parts.rocket, owner, true));
      rocket.scale.setScalar(V2_SCALE);
      rocketPose(0, rocket.position, rocket.quaternion);
      turn.add(arm);
      root.add(turn, rocket);
      this.scene.add(root);
      this.pads.set(id, (p = { owner, root, arm, rocket, seen: true }));
    }
    p.root.position.copy(at);
    p.seen = true;
  }

  end(): void {
    for (const [id, p] of this.pads) {
      if (p.seen) continue;
      p.root.removeFromParent();
      this.pads.delete(id);
    }
  }

  /** `stock`: foguetes prontos da própria base; nulo nas dos outros (o servidor não conta), que mostram sempre um. */
  update(phase: (id: number) => PadPhase, stock: (id: number) => number | null): void {
    for (const [id, p] of this.pads) {
      const f = phase(id);
      p.arm.rotation.z = f?.stage === 'preparing' ? armAngle(f.k) : 0;
      p.rocket.visible = !f && (stock(id) ?? 1) > 0;
    }
  }

  dispose(): void {
    for (const p of this.pads.values()) p.root.removeFromParent();
    this.pads.clear();
    if (this.parts) for (const l of Object.values(this.parts)) for (const k of ['body', 'accent', 'glass'] as const) l[k].dispose();
    this.parts = null;
  }
}
