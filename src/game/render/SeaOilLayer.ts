import * as THREE from 'three';
import type { Cell } from '../../../shared/sim/types.ts';
import { bodyMaterial, withFog } from './materials.ts';
import { PartBuilder } from './models/kit.ts';
import { strut } from './models/rigging.ts';
import { waterField } from './water/WaterField.ts';

/**
 * Campos de petróleo no mar (3.6.0, `docs/PETROLEO_NO_MAR_E_ENERGIA.md`): a mancha de óleo que aflora e uma boia, para o
 * campo ser visto antes de qualquer obra. As duas andam na mesma onda que está desenhada (`waterField`). Com uma
 * plataforma em cima, somem. Só visual.
 */
const SEGMENTS = 18;
/** Anéis da mancha: raio, e a cor e a opacidade de cada um (miolo preto, borda de película furta-cor). */
const RINGS: readonly [r: number, color: string, alpha: number][] = [
  [0, '#0a0b0c', 0.86],
  [0.95, '#0d0e10', 0.84],
  [1.35, '#241a2c', 0.62],
  [1.62, '#3c4d6e', 0.42],
  [1.85, '#7a6a3a', 0.26],
  [2.2, '#5a7a72', 0],
];
/** Longe disto do centro da vista a mancha fica parada (ninguém percebe a onda). */
const LIVE = 70;

/** Boia de sinalização: flutuador, treliça e o topo amarelo; na Grande Guerra, um barril com mastro e lanterna. */
function buoy(epoch: boolean): THREE.BufferGeometry {
  const b = new PartBuilder();
  if (epoch) {
    b.cyl(0.24, 0.24, 0.5, '#7d6248', [0, 0.08, 0], undefined, 9);
    for (const y of [-0.06, 0.22]) b.cyl(0.25, 0.25, 0.04, '#3c3a38', [0, y, 0], undefined, 9);
    strut(b, [0, 0.3, 0], [0, 1.25, 0], 0.05, '#574332');
    b.box(0.16, 0.2, 0.16, '#3c3a38', [0, 1.3, 0]);
    b.box(0.1, 0.12, 0.17, '#e0a94a', [0, 1.3, 0]);
    b.box(0.34, 0.2, 0.02, '#b5402f', [0.19, 1.02, 0]);
  } else {
    b.cyl(0.36, 0.42, 0.2, '#d8a326', [0, 0.06, 0], undefined, 9);
    b.cyl(0.43, 0.43, 0.06, '#2b2d30', [0, 0.0, 0], undefined, 9);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      strut(b, [Math.cos(a) * 0.28, 0.16, Math.sin(a) * 0.28], [Math.cos(a) * 0.08, 1.0, Math.sin(a) * 0.08], 0.05, '#d8a326');
    }
    b.cyl(0.13, 0.13, 0.05, '#2b2d30', [0, 1.0, 0], undefined, 8);
    b.sphere(0.09, '#d8322a', [0, 1.1, 0], undefined, 6);
    b.box(0.24, 0.24, 0.02, '#e8c33c', [0, 0.66, 0], [0, 0, Math.PI / 4]);
  }
  return b.build();
}

interface Site {
  x: number;
  z: number;
  cell: Cell;
  slick: THREE.Mesh;
  float: THREE.Mesh;
  phase: number;
}

export class SeaOilLayer {
  readonly group = new THREE.Group();
  private readonly sites: Site[];
  private readonly slickMat: THREE.MeshStandardMaterial;
  private readonly buoyGeo: THREE.BufferGeometry;
  private readonly n = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(nodes: readonly Cell[], cellSize: number, epoch: boolean) {
    this.group.name = 'sea-oil';
    this.slickMat = withFog(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.16, metalness: 0.1 }));
    this.buoyGeo = buoy(epoch);
    const tint = new THREE.Color();
    this.sites = nodes.map((cell, i) => {
      const x = (cell.cx + 1) * cellSize;
      const z = (cell.cy + 1) * cellSize;
      const pos: number[] = [];
      const col: number[] = [];
      const index: number[] = [];
      RINGS.forEach(([r, color, alpha], k) => {
        tint.set(color);
        for (let s = 0; s < SEGMENTS; s++) {
          const a = (s / SEGMENTS) * Math.PI * 2;
          // contorno irregular, um por campo
          const w = r * (1 + 0.16 * Math.sin(a * 2 + i * 1.7) + 0.09 * Math.sin(a * 3 + i * 2.9 + k * 0.3));
          pos.push(Math.cos(a) * w * 1.15, 0, Math.sin(a) * w);
          col.push(tint.r, tint.g, tint.b, alpha);
        }
      });
      for (let k = 0; k < RINGS.length - 1; k++)
        for (let s = 0; s < SEGMENTS; s++) {
          const [a, b] = [k * SEGMENTS + s, k * SEGMENTS + ((s + 1) % SEGMENTS)];
          index.push(a, b, a + SEGMENTS, b, b + SEGMENTS, a + SEGMENTS);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, j) => (j % 3 === 1 ? 1 : 0)), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
      g.setIndex(index);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3.2);
      const slick = new THREE.Mesh(g, this.slickMat);
      slick.position.set(x, 0, z);
      slick.renderOrder = 1;
      const float = new THREE.Mesh(this.buoyGeo, bodyMaterial());
      float.castShadow = true;
      float.position.set(x + 1.15, -0.25, z - 0.95);
      this.group.add(slick, float);
      const site: Site = { x, z, cell, slick, float, phase: i * 1.9 };
      this.settle(site);
      return site;
    });
  }

  /** Assenta a mancha e a boia na onda do momento. */
  private settle(s: Site): void {
    const p = s.slick.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, waterField.height(s.x + p.getX(i), s.z + p.getZ(i)) + 0.045);
    p.needsUpdate = true;
    const { x, z } = s.float.position;
    s.float.position.y = waterField.height(x, z) - 0.02;
    waterField.normal(x, z, this.n, 0.5);
    s.float.quaternion.setFromUnitVectors(this.up, this.n.lerp(this.up, 0.35).normalize());
  }

  /** Um quadro. `taken` diz se há uma construção conhecida sobre a célula do campo. */
  update(x: number, z: number, moving: boolean, taken: (cell: Cell) => boolean): void {
    for (const s of this.sites) {
      const show = !taken(s.cell);
      s.slick.visible = s.float.visible = show;
      if (show && moving && Math.abs(s.x - x) < LIVE && Math.abs(s.z - z) < LIVE) this.settle(s);
    }
  }

  dispose(): void {
    for (const s of this.sites) s.slick.geometry.dispose();
    this.buoyGeo.dispose();
    this.slickMat.dispose();
    this.group.removeFromParent();
  }
}
