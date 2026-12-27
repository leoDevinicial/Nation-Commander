import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';

/**
 * Nível de detalhe dos modelos. No Ultra, caixas ganham arestas arredondadas (que pegam luz como
 * concreto e chapa reais) e cilindros/esferas têm o dobro de segmentos — menos "tudo quadrado".
 * No Ultra+ ('cinematic') as arestas são ainda mais suaves (chanfro maior, com curvatura) e as
 * peças redondas têm o triplo de segmentos: a forma continua a mesma, mas a leitura fica ≈20%
 * low-poly e 80% realista.
 * Definido antes de os modelos serem montados (os caches são limpos ao fim de cada partida).
 */
export type ModelDetail = 'standard' | 'ultra' | 'cinematic';
let detail: ModelDetail = 'standard';
export function setModelDetail(d: ModelDetail): void {
  detail = d;
}
export function modelDetail(): ModelDetail {
  return detail;
}
/** Peças menores que isto continuam com quinas vivas (economia de vértices sem perda visível). */
const ROUND_MIN = 0.08;
/** No Ultra+, peças um pouco menores também são arredondadas. */
const ROUND_MIN_CINEMATIC = 0.05;

type V3 = [number, number, number];

/** Molde da caixa de aresta redonda: para cada vértice, o canto a que ele pertence (sinais) e a normal. */
const roundMolds = new Map<number, { corner: Int8Array; normal: Float64Array }>();

function roundMold(segments: number): { corner: Int8Array; normal: Float64Array } {
  let m = roundMolds.get(segments);
  if (m) return m;
  const total = segments * 2 + 1;
  const p = loose(new THREE.BoxGeometry(1, 1, 1, total, total, total)).getAttribute('position').array;
  const half = 0.5 / total;
  m = { corner: Int8Array.from(p, Math.sign), normal: new Float64Array(p.length) };
  const n = new THREE.Vector3();
  for (let i = 0; i < p.length; i += 3) {
    n.set(p[i]! - m.corner[i]! * half, p[i + 1]! - m.corner[i + 1]! * half, p[i + 2]! - m.corner[i + 2]! * half).normalize();
    n.toArray(m.normal, i);
  }
  roundMolds.set(segments, m);
  return m;
}

/**
 * A `RoundedBoxGeometry` do three.js, vértice por vértice, sem as coordenadas de textura (27/12): elas custam um arco-cosseno por vértice
 * e eram jogadas fora em seguida, e as caixas são a maior parte de qualquer modelo no Ultra.
 */
function roundedBox(w: number, h: number, d: number, segments: number, radius: number): THREE.BufferGeometry {
  const { corner, normal } = roundMold(segments);
  const r = Math.min(w / 2, h / 2, d / 2, radius);
  const half = [w / 2 - r, h / 2 - r, d / 2 - r];
  const pos = new Float32Array(normal.length);
  for (let i = 0; i < pos.length; i++) pos[i] = half[i % 3]! * corner[i]! + normal[i]! * r;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(normal), 3));
  return g;
}

/** Posições e normais sem índice, numa geometria nova: o que o `toNonIndexed` faria, sem copiar o resto (27/12). */
function loose(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const index = source.index;
  for (const name of ['position', 'normal']) {
    const a = source.getAttribute(name) as THREE.BufferAttribute | undefined;
    if (!a) continue;
    const src = a.array;
    if (!index) {
      out.setAttribute(name, new THREE.BufferAttribute(Float32Array.from(src), 3));
      continue;
    }
    const n = index.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const k = index.getX(i) * 3;
      arr[i * 3] = src[k]!;
      arr[i * 3 + 1] = src[k + 1]!;
      arr[i * 3 + 2] = src[k + 2]!;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  return out;
}

export interface PartOpts {
  pos?: V3;
  rot?: V3;
  scale?: V3;
}

/**
 * Monta um modelo low-poly a partir de primitivas. Cada peça recebe uma cor de vértice e todas
 * são fundidas numa única geometria (uma chamada de desenho por camada de material).
 */
export class PartBuilder {
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly tmpColor = new THREE.Color();

  /**
   * O ponto mais atrás (menor x) das peças já juntadas dentro da faixa de altura e de largura dada: a superfície das
   * costas onde algo vai ser encostado (fuzil pendurado sobre o colete, a mochila ou o rádio, 13/12).
   */
  backAt(yMin: number, yMax: number, zAbs: number): number {
    let min = Infinity;
    for (const g of this.parts) {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        if (y < yMin || y > yMax || Math.abs(p.getZ(i)) > zAbs) continue;
        min = Math.min(min, p.getX(i));
      }
    }
    return min;
  }

  add(source: THREE.BufferGeometry, color: THREE.ColorRepresentation, o: PartOpts = {}): this {
    const g = loose(source);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(o.pos ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))),
      new THREE.Vector3(...(o.scale ?? [1, 1, 1])),
    );
    g.applyMatrix4(m);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const n = g.getAttribute('position').count;
    const c = this.tmpColor.set(color);
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    // mantém só os atributos comuns para a fusão
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name);
    this.parts.push(g);
    source.dispose();
    return this;
  }

  /** Junta uma geometria já pintada (cores de vértice próprias) com a transformação dada (peças montadas à parte). */
  merge(source: THREE.BufferGeometry, matrix: THREE.Matrix4): this {
    if (!source.getAttribute('position')) return this;
    const g = source.index ? source.toNonIndexed() : source.clone();
    g.applyMatrix4(matrix);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name);
    this.parts.push(g);
    return this;
  }

  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, pos: V3, rot?: V3): this {
    const m = Math.min(w, h, d);
    const geo =
      detail === 'cinematic' && m >= ROUND_MIN_CINEMATIC
        ? roundedBox(w, h, d, 2, Math.min(0.09, m * 0.26))
        : detail === 'ultra' && m >= ROUND_MIN
          ? roundedBox(w, h, d, 1, Math.min(0.06, m * 0.18))
          : new THREE.BoxGeometry(w, h, d);
    return this.add(geo, color, { pos, rot });
  }

  cyl(rTop: number, rBottom: number, h: number, color: THREE.ColorRepresentation, pos: V3, rot?: V3, segments = 10): this {
    const seg = detail === 'cinematic' ? Math.min(48, segments * 3) : detail === 'ultra' ? Math.min(32, segments * 2) : segments;
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, seg), color, { pos, rot });
  }

  sphere(r: number, color: THREE.ColorRepresentation, pos: V3, scale?: V3, segments = 8): this {
    const seg = detail === 'cinematic' ? Math.min(36, segments * 3) : detail === 'ultra' ? Math.min(24, segments * 2) : segments;
    return this.add(new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)), color, { pos, scale });
  }

  /** Perfil lateral (x, y) extrudado ao longo de z, centrado em z = 0. */
  side(profile: [number, number][], depth: number, color: THREE.ColorRepresentation, pos: V3 = [0, 0, 0], rot?: V3): this {
    const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    return this.add(g, color, { pos, rot });
  }

  /** Perfil em planta (x, z) extrudado para cima (y) com altura h. */
  plan(profile: [number, number][], h: number, color: THREE.ColorRepresentation, pos: V3 = [0, 0, 0]): this {
    const shape = new THREE.Shape(profile.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    return this.add(g, color, { pos });
  }

  /**
   * Casco facetado: envoltória convexa dos pontos (faces planas, uma cor). Bom para blindagem com chanfros e
   * cunhas, em que cada face pega a luz de um jeito.
   */
  convex(points: V3[], color: THREE.ColorRepresentation): this {
    return this.add(new ConvexGeometry(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))), color);
  }

  /** Telhado de duas águas ao longo de x. */
  gable(w: number, d: number, h: number, color: THREE.ColorRepresentation, pos: V3, rotY = 0): this {
    return this.side(
      [
        [-d / 2, 0],
        [d / 2, 0],
        [0, h],
      ],
      w,
      color,
      pos,
      [0, Math.PI / 2 + rotY, 0],
    );
  }

  get isEmpty(): boolean {
    return this.parts.length === 0;
  }

  build(): THREE.BufferGeometry {
    if (this.parts.length === 0) return new THREE.BufferGeometry();
    const merged = mergeGeometries(this.parts, false);
    if (!merged) throw new Error('Falha ao fundir geometrias do modelo');
    merged.computeBoundingSphere();
    for (const p of this.parts) p.dispose();
    this.parts.length = 0;
    return merged;
  }
}

/** Camadas de um modelo: corpo (cores de vértice), detalhes da facção e vidros. */
export interface ModelLayers {
  body: THREE.BufferGeometry;
  accent: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
}

export function layers(): { body: PartBuilder; accent: PartBuilder; glass: PartBuilder; build: () => ModelLayers } {
  const body = new PartBuilder();
  const accent = new PartBuilder();
  const glass = new PartBuilder();
  return { body, accent, glass, build: () => ({ body: body.build(), accent: accent.build(), glass: glass.build() }) };
}

/** Paleta comum aos modelos (tons militares e de construção civil). */
export const C = {
  olive: '#5d6542',
  oliveDark: '#474e33',
  oliveLight: '#737b55',
  khaki: '#8a8160',
  track: '#2c2d2a',
  rubber: '#232422',
  metal: '#626870',
  metalDark: '#3c4046',
  steel: '#8b9198',
  skin: '#c49a74',
  boot: '#2a2924',
  concrete: '#aaa597',
  concreteDark: '#807b70',
  concreteLight: '#c0bbb0',
  asphalt: '#45484c',
  roof: '#676b70',
  roofRed: '#9a4434',
  brick: '#a0583f',
  wood: '#8a6a45',
  woodDark: '#5e4630',
  sandbag: '#a8996e',
  yellow: '#d6a92c',
  white: '#d9d8d0',
  red: '#b93a2e',
  crop: '#9fae4a',
  cropRipe: '#c9b452',
  soil: '#5a4430',
  stone: '#9a968d',
  oil: '#1d1c1a',
} as const;
