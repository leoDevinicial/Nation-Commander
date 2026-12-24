import * as THREE from 'three';
import type { BuildingModel } from './buildingModels.ts';
import { layers, type PartBuilder } from './kit.ts';

/**
 * Arame farpado de 1914 (24/12, `docs/INFANTARIA_EPOCA.md`), pelas duas fotos do responsável: estacas de tronco bruto, tortas,
 * com fios frouxos em várias alturas, voltas soltas por cima e farpas à mostra. Igual para todos os países, sem símbolo.
 *
 * As quatro estacas repetem-se a cada quarto de volta (`WIRE_POSTS`): o jogo gira o modelo por célula, para duas vizinhas não
 * ficarem iguais, e os fios entre células (`WireSpans`, em `render/WireLayer.ts`) acham sempre uma estaca na ponta.
 */
export const WIRE_POSTS: readonly (readonly [number, number])[] = [
  [0.66, 0.58],
  [-0.58, 0.66],
  [-0.66, -0.58],
  [0.58, -0.66],
];
/** Alturas dos fios nas estacas (de baixo para cima). */
export const WIRE_ROWS = [0.2, 0.42, 0.62] as const;

const WOOD = ['#6d5a47', '#5b4a3a', '#7a6650', '#645240'];
const WOOD_CUT = '#a08a6b';
const STEEL = '#4a4440';
const RUST = '#6b4a36';
const BARB = '#a7a099';
const EARTH = '#6f5f47';

/** Sequência repetível em [0, 1). */
export function wireRng(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** Junta fios (tubos de três lados) e farpas (duas agulhas cruzadas) em três malhas: aço, ferrugem e farpas. */
export class WireBundle {
  private readonly tris: Record<'steel' | 'rust' | 'barb', number[]> = { steel: [], rust: [], barb: [] };

  constructor(private readonly rnd: () => number) {}

  /** Fio pelos pontos dados, com uma farpa a cada `gap` de comprimento. */
  strand(pts: THREE.Vector3[], gap = 0.15, r = 0.0105): void {
    const out = this.tris[this.rnd() < 0.4 ? 'rust' : 'steel'];
    const rings: THREE.Vector3[][] = [];
    const dir = new THREE.Vector3();
    const u = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i < pts.length; i++) {
      dir.subVectors(pts[Math.min(pts.length - 1, i + 1)]!, pts[Math.max(0, i - 1)]!).normalize();
      u.set(0, 1, 0);
      if (Math.abs(dir.y) > 0.9) u.set(1, 0, 0);
      v.crossVectors(dir, u).normalize();
      u.crossVectors(v, dir).normalize();
      rings.push([0, 1, 2].map((k) => pts[i]!.clone().addScaledVector(u, Math.cos((k * Math.PI * 2) / 3) * r).addScaledVector(v, Math.sin((k * Math.PI * 2) / 3) * r)));
    }
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < 3; k++) {
        const [a, b, c, d] = [rings[i]![k]!, rings[i]![(k + 1) % 3]!, rings[i + 1]![k]!, rings[i + 1]![(k + 1) % 3]!];
        for (const p of [a, c, b, b, c, d]) out.push(p.x, p.y, p.z);
      }
    let left = gap * (0.3 + this.rnd() * 0.6);
    for (let i = 0; i + 1 < pts.length; i++) {
      const len = pts[i]!.distanceTo(pts[i + 1]!);
      while (left < len) {
        dir.subVectors(pts[i + 1]!, pts[i]!).normalize();
        this.barb(new THREE.Vector3().lerpVectors(pts[i]!, pts[i + 1]!, left / len), dir);
        left += gap * (0.8 + this.rnd() * 0.4);
      }
      left -= len;
    }
  }

  /** Farpa: quatro pontas em cruz, atravessadas no fio. */
  private barb(at: THREE.Vector3, dir: THREE.Vector3): void {
    const u = new THREE.Vector3(this.rnd() - 0.5, this.rnd() - 0.5, this.rnd() - 0.5).cross(dir).normalize();
    const v = new THREE.Vector3().crossVectors(dir, u);
    const out = this.tris.barb;
    const w = 0.0115;
    for (const [a, b] of [
      [u, v],
      [v, u],
    ] as const) {
      const lean = (this.rnd() - 0.5) * 0.05;
      const L = 0.058 + this.rnd() * 0.02;
      const tips = [1, -1].map((s) => at.clone().addScaledVector(a, s * L).addScaledVector(dir, s * lean));
      const mid = [0, 1, 2].map((k) => at.clone().addScaledVector(b, Math.cos((k * Math.PI * 2) / 3) * w).addScaledVector(dir, Math.sin((k * Math.PI * 2) / 3) * w));
      for (let k = 0; k < 3; k++) {
        const [p, q] = [mid[k]!, mid[(k + 1) % 3]!];
        for (const t of [tips[0]!, p, q, tips[1]!, q, p]) out.push(t.x, t.y, t.z);
      }
    }
  }

  /** Fio frouxo de `a` a `b`: cai (`sag` > 0) ou sobe em volta solta (`sag` < 0), com um desvio de lado. */
  span(a: THREE.Vector3, b: THREE.Vector3, sag: number, side = 0, steps = 6, gap = 0.15): void {
    const n = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).normalize();
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const bow = 4 * t * (1 - t);
      const kink = i > 0 && i < steps ? 0.022 : 0;
      const p = new THREE.Vector3().lerpVectors(a, b, t).addScaledVector(n, side * bow + (this.rnd() - 0.5) * 2 * kink);
      p.y = Math.max(0.03, p.y - sag * bow + (this.rnd() - 0.5) * 2 * kink);
      pts.push(p);
    }
    this.strand(pts, gap);
  }

  /** Rolo solto: voltas de mola deitadas de `a` a `b`, o embolado que enche o meio. */
  coil(a: THREE.Vector3, b: THREE.Vector3, radius: number, turns: number, gap = 0.17): void {
    const along = new THREE.Vector3().subVectors(b, a);
    const n = new THREE.Vector3(-along.z, 0, along.x).normalize();
    const seg = 9;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= turns * seg; i++) {
      const t = i / (turns * seg);
      const ang = (i / seg) * Math.PI * 2;
      const r = radius * (0.82 + this.rnd() * 0.3);
      const p = a.clone().addScaledVector(along, t + (this.rnd() - 0.5) * 0.03).addScaledVector(n, Math.cos(ang) * r);
      p.y = Math.max(0.025, a.y + Math.sin(ang) * r);
      pts.push(p);
    }
    this.strand(pts, gap);
  }

  /** Malhas prontas, com a cor de cada uma. */
  build(): { geometry: THREE.BufferGeometry; color: string; barbs: boolean }[] {
    return (
      [
        ['steel', STEEL],
        ['rust', RUST],
        ['barb', BARB],
      ] as const
    )
      .filter(([k]) => this.tris[k].length)
      .map(([k, color]) => {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.tris[k], 3));
        geometry.computeVertexNormals();
        return { geometry, color, barbs: k === 'barb' };
      });
  }
}

/** Estaca de tronco: afina para cima, torta, com a ponta cortada em bico e um nó. */
function post(b: PartBuilder, x: number, z: number, h: number, leanX: number, leanZ: number, tone: string, r = 0.05): void {
  const rot: [number, number, number] = [leanZ, x * 3 + z, -leanX];
  const up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...rot));
  const at = (t: number): [number, number, number] => [x + up.x * t, up.y * t, z + up.z * t];
  b.cyl(r * 0.82, r, h, tone, at(h / 2 - 0.04), rot, 6);
  b.cyl(r * 0.3, r * 0.82, 0.07, WOOD_CUT, at(h - 0.005), rot, 6);
  b.cyl(r * 0.35, r * 0.5, 0.07, tone, [at(h * 0.6)[0] + r * 0.9, at(h * 0.6)[1], at(h * 0.6)[2]], [rot[0], rot[1], rot[2] - 1.0], 5);
  // terra socada no pé
  b.cyl(r * 1.4, r * 2.5, 0.05, EARTH, [x, 0.02, z], undefined, 7);
}

export function epochWire(): BuildingModel {
  const l = layers();
  const { body: b, accent: a } = l;
  const rnd = wireRng(1917);
  const lean = [
    [0.16, -0.1],
    [-0.2, 0.08],
    [0.1, 0.2],
    [-0.08, -0.22],
  ] as const;
  WIRE_POSTS.forEach(([x, z], i) => post(b, x, z, 0.76 + (i % 3) * 0.05, lean[i]![0], lean[i]![1], WOOD[i]!));
  // estaca do meio e duas escoras curtas, caídas para fora, como na foto da trincheira
  post(b, 0.06, -0.04, 0.8, -0.12, 0.14, WOOD[1]!, 0.055);
  post(b, 0.02, 0.62, 0.46, 0.5, 0.35, WOOD[2]!, 0.036);
  post(b, -0.08, -0.6, 0.44, -0.45, -0.4, WOOD[0]!, 0.036);

  const w = new WireBundle(rnd);
  const on = (i: number, y: number): THREE.Vector3 => {
    const [x, z] = i < 4 ? WIRE_POSTS[i]! : [0.06, -0.04];
    const [lx, lz] = i < 4 ? lean[i]! : [-0.12, 0.14];
    return new THREE.Vector3(x + lx * y, y, z + lz * y);
  };
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    // cerca em volta, três alturas, e as diagonais até a estaca do meio
    WIRE_ROWS.forEach((y, r) => w.span(on(i, y), on(j, WIRE_ROWS[(r + (i % 2)) % 3]!), 0.05 + rnd() * 0.05, (rnd() - 0.5) * 0.08));
    w.span(on(i, 0.62), on(4, 0.3), 0.04, 0.05, 5);
    w.span(on(i, 0.26), on(4, 0.68), 0.05, -0.05, 5);
  }
  // voltas soltas por cima das estacas
  w.span(on(0, 0.7), on(2, 0.66), -0.2, 0.18, 9);
  w.span(on(1, 0.68), on(3, 0.7), -0.15, -0.22, 9);
  // o embolado do meio
  w.coil(new THREE.Vector3(-0.62, 0.27, 0.32), new THREE.Vector3(0.62, 0.27, 0.26), 0.25, 5);
  w.coil(new THREE.Vector3(0.6, 0.25, -0.34), new THREE.Vector3(-0.6, 0.25, -0.3), 0.23, 5);
  // as farpas ficam na camada de detalhe: somem quando a câmera se afasta (metade dos triângulos)
  const far = layers();
  for (const m of w.build()) (m.barbs ? far.body : b).add(m.geometry, m.color);

  // tira de pano da nação amarrada na estaca do meio e numa da ponta: lisa, sem símbolo
  for (const [i, y] of [
    [4, 0.6],
    [0, 0.56],
  ] as const) {
    const p = on(i, y);
    a.cyl(0.062, 0.064, 0.07, '#ffffff', [p.x, p.y, p.z], undefined, 6);
    a.box(0.012, 0.17, 0.06, '#ffffff', [p.x + 0.06, p.y - 0.09, p.z + 0.02], [0.12, 0.3, 0.18]);
  }
  return { base: l.build(), detail: far.build(), moving: null, height: 0.8 };
}
