import * as THREE from 'three';
import type { UnitModel } from './models/unitModels.ts';
import { accentMaterial } from './materials.ts';
import { sharedGeometry, sharedMaterial } from './palette.ts';

/**
 * Flâmula da tropa com história (27/12): um mastro fino atrás, com o pano triangular na cor da nação e uma faixa clara por
 * feito. Sem símbolo, letra nem travessa. Só veículos e navios; a infantaria leva só o nome na placa.
 */
const LEN = 0.86;
const TALL = 0.34;

/** Pano com duas faces (o material do lote só desenha a da frente). */
function cloth(x0: number, x1: number, lift: number): THREE.BufferGeometry {
  const h = (x: number) => (TALL * (1 - x / LEN)) / 2;
  const p: number[] = [];
  for (const z of [lift, -lift]) {
    const q = [
      [x0, h(x0), z],
      [x0, -h(x0), z],
      [x1, -h(x1), z],
      [x1, h(x1), z],
    ];
    for (const k of z > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) p.push(...q[k]!);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

const feet = new Map<string, { x: number; y: number; z: number; tall: number }>();
/** Onde o mastro nasce: no canto de trás do casco, na altura da chapa que está ali. */
function footOf(key: string, model: UnitModel, naval: boolean): { x: number; y: number; z: number; tall: number } {
  let f = feet.get(key);
  if (f) return f;
  const geo = model.hull.body;
  geo.computeBoundingBox();
  const b = geo.boundingBox ?? new THREE.Box3(new THREE.Vector3(-0.8, 0, -0.4), new THREE.Vector3(0.8, 0.8, 0.4));
  const len = b.max.x - b.min.x;
  const x = b.min.x + len * (naval ? 0.045 : 0.09);
  const z = naval ? 0 : b.min.z * 0.6;
  const ray = new THREE.Raycaster(new THREE.Vector3(x, b.max.y + 1, z), new THREE.Vector3(0, -1, 0));
  const y = ray.intersectObject(new THREE.Mesh(geo), false)[0]?.point.y ?? b.min.y + (b.max.y - b.min.y) * 0.45;
  f = { x, y: y - 0.02, z, tall: Math.max(0.85, Math.min(1.5, (b.max.y - y) * 0.8 + 0.6)) };
  feet.set(key, f);
  return f;
}

export class Pennant {
  readonly group = new THREE.Group();
  private readonly flag = new THREE.Group();
  private stripes = 0;
  private readonly seed = Math.random() * 6;

  constructor(key: string, model: UnitModel, slot: number, naval: boolean) {
    const f = footOf(key, model, naval);
    this.group.position.set(f.x, f.y, f.z);
    const pole = new THREE.Mesh(
      sharedGeometry('pennant-pole', () => new THREE.CylinderGeometry(0.016, 0.02, 1, 5).translate(0, 0.5, 0)),
      sharedMaterial('pennant-pole', () => new THREE.MeshStandardMaterial({ color: '#2b2e30', roughness: 0.7, flatShading: true })),
    );
    pole.scale.y = f.tall;
    this.flag.position.y = f.tall - TALL / 2 - 0.01;
    this.flag.add(new THREE.Mesh(sharedGeometry('pennant-cloth', () => cloth(0, LEN, 0.004)), accentMaterial(slot)));
    this.group.add(pole, this.flag);
  }

  /** Uma faixa clara por feito (até 4). */
  setFeats(n: number): void {
    for (; this.stripes < Math.min(4, n); this.stripes++) {
      const x = 0.08 + this.stripes * 0.135;
      this.flag.add(
        new THREE.Mesh(
          sharedGeometry(`pennant-stripe-${this.stripes}`, () => cloth(x, x + 0.062, 0.008)),
          sharedMaterial('pennant-stripe', () => new THREE.MeshStandardMaterial({ color: '#efe6cf', roughness: 0.85 })),
        ),
      );
    }
  }

  /**
   * O pano fica sempre de lado para a câmera: visto de frente ou por trás, um triângulo fino some. `facing` é o rumo
   * desenhado da tropa, `yaw` o da câmera e `now` o relógio em ms.
   */
  wave(now: number, facing: number, yaw: number): void {
    this.flag.rotation.y = facing + yaw + 0.3 * Math.sin(now * 0.0036 + this.seed) + 0.12 * Math.sin(now * 0.0091 + this.seed * 2);
  }
}
