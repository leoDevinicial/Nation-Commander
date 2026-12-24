import * as THREE from 'three';
import { buildingBodyMaterial } from './materials.ts';
import { PartBuilder } from './models/kit.ts';
import { WIRE_POSTS, WIRE_ROWS, WireBundle, wireRng } from './models/epochWire.ts';

/** Uma célula de arame pronta e à vista: posição do centro no mundo e altura do chão desenhado. */
export interface WireCell {
  cx: number;
  cy: number;
  owner: number;
  x: number;
  y: number;
  z: number;
}

/** Quarto de volta de cada célula: sai da posição, para duas vizinhas não serem iguais e nada mudar ao recarregar. */
export const wireFacing = (cx: number, cy: number): number => ((((cx * 7 + cy * 13 + ((cx * cy) % 5)) % 4) + 4) % 4) * (Math.PI / 2);

/**
 * Fios entre células vizinhas de Arame Farpado (24/12, só visual): sem eles, cada célula seria um tufo separado. Uma malha só
 * para o mapa, refeita quando uma célula entra ou sai. Usa apenas o que o jogador já vê no snapshot.
 */
export class WireLayer {
  readonly group = new THREE.Group();
  private key = '';

  set(cells: readonly WireCell[]): void {
    const key = cells.map((c) => `${c.cx},${c.cy},${c.owner},${c.y.toFixed(2)}`).join(';');
    if (key === this.key) return;
    this.key = key;
    this.clear();
    const at = new Map(cells.map((c) => [`${c.cx},${c.cy}`, c]));
    const b = new PartBuilder();
    let any = false;
    for (const c of cells)
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [-1, 1],
      ] as const) {
        const n = at.get(`${c.cx + dx},${c.cy + dy}`);
        if (!n || n.owner !== c.owner) continue;
        // na quina, só se não houver célula nenhuma fazendo a ligação
        if (dx && dy && (at.has(`${c.cx + dx},${c.cy}`) || at.has(`${c.cx},${c.cy + dy}`))) continue;
        link(b, c, n, dx, dy);
        any = true;
      }
    if (!any) return;
    const mesh = new THREE.Mesh(b.build(), buildingBodyMaterial());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private clear(): void {
    for (const m of this.group.children) (m as THREE.Mesh).geometry.dispose();
    this.group.clear();
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}

/** Quanto tempo o arame pisado fica no chão (s) e quantos restos cabem no mapa. */
const FLAT_LIFE = 45;
const FLAT_MAX = 40;

/**
 * Arame esmagado ou derrubado (24/12, só visual): as estacas deitam e o resto fica no chão por um tempo. Antes ele caía
 * como prédio, com explosão, tremor e fogo.
 */
export class FlatWires {
  private items: { group: THREE.Group; y: number; t: number }[] = [];

  add(scene: THREE.Object3D, model: THREE.Object3D, at: THREE.Vector3, rotation: number): void {
    const group = new THREE.Group();
    group.position.copy(at);
    group.rotation.y = rotation;
    group.add(model);
    scene.add(group);
    this.items.push({ group, y: at.y, t: 0 });
    while (this.items.length > FLAT_MAX) this.items.shift()!.group.removeFromParent();
  }

  update(dt: number): void {
    this.items = this.items.filter((f) => {
      f.t += dt;
      // deita rápido no começo e assenta; no fim, afunda e some
      f.group.scale.y = 0.14 + 0.86 * Math.max(0, 1 - f.t / 0.45) ** 2;
      const left = FLAT_LIFE - f.t;
      f.group.position.y = f.y - (left < 4 ? (1 - left / 4) * 0.25 : 0);
      if (left > 0) return true;
      f.group.removeFromParent();
      return false;
    });
  }

  dispose(): void {
    for (const f of this.items) f.group.removeFromParent();
    this.items = [];
  }
}

/** Liga duas células: das estacas do lado de cá às do lado de lá, com fios em três alturas e um rolo no vão. */
function link(b: PartBuilder, c: WireCell, n: WireCell, dx: number, dy: number): void {
  const rnd = wireRng(c.cx * 73 + c.cy * 151 + dx * 3 + dy * 7 + 11);
  const w = new WireBundle(rnd);
  // as estacas mais perto do vizinho, na ordem de lado, para os fios saírem em pares
  const side = (o: WireCell, sx: number, sy: number) =>
    WIRE_POSTS.map(([x, z]) => ({ x, z, d: x * sx + z * sy }))
      .sort((p, q) => q.d - p.d)
      .slice(0, dx && dy ? 1 : 2)
      .sort((p, q) => p.x * dy + p.z * dx - (q.x * dy + q.z * dx))
      .map((p) => (h: number) => new THREE.Vector3(o.x + p.x, o.y + h, o.z + p.z));
  const from = side(c, dx, dy);
  const to = side(n, -dx, -dy);
  from.forEach((f, i) => {
    const t = to[i]!;
    WIRE_ROWS.forEach((h, r) => w.span(f(h), t(WIRE_ROWS[(r + i) % 3]!), 0.04 + rnd() * 0.05, (rnd() - 0.5) * 0.1, 5));
    w.span(f(0.66), t(0.68), -0.13, i ? 0.12 : -0.12, 6);
  });
  if (from.length > 1) {
    const mid = (p: ((h: number) => THREE.Vector3)[]) => p[0]!(0.25).lerp(p[1]!(0.25), 0.3 + rnd() * 0.4);
    w.coil(mid(from), mid(to), 0.23, 3);
  }
  for (const m of w.build()) b.add(m.geometry, m.color);
}
