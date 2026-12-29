/**
 * Uma pessoa em cena (29/12, `docs/AJUDANTE_DE_ORDENS.md`): cabeça, olhos, dentes, cabelo e farda. Os arquivos ficam em `public/rostos/` e só são
 * baixados na abertura.
 */
import * as THREE from 'three';
import { express, readHead, readPerson, Smooth, type HeadData, type PersonData } from './head.ts';
import type { Who } from './express.ts';
import { gearMaterial, readGear } from './gear.ts';
import { Hair } from './hair.ts';
import { fetchFace } from './preload.ts';
import { eyeMaterial, mouthMaterial, skinMaterial } from './skin.ts';

const DIR = '/rostos/';
let head: Promise<HeadData> | null = null;
const file = async (name: string): Promise<ArrayBuffer> => {
  const r = await fetchFace(name);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  // gravados comprimidos: o servidor não comprime este tipo de arquivo
  return new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
};
export const picture = async (name: string, srgb: boolean): Promise<THREE.Texture> => {
  const t = await new THREE.TextureLoader().loadAsync(DIR + name);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** Cor dos dentes: os do sargento têm vinte anos de café e cigarro de trincheira. */
const TEETH: Record<Who, string> = { vidal: '#cfc6b2', lin: '#cfc6b2', moreno: '#85745a' };

export class Person {
  readonly root = new THREE.Group();
  /** Gira no alto do pescoço: tudo o que é da cabeça. */
  readonly skull = new THREE.Group();
  readonly body = new THREE.Group();
  private readonly points: Float32Array;
  private readonly skin: Smooth;
  private readonly mesh: THREE.Mesh;
  private readonly inner: { smooth: Smooth; mesh: THREE.Mesh }[] = [];
  private readonly eyes: THREE.Mesh[] = [];
  private readonly hair: Hair;
  /** Altura da beira das duas pálpebras (raios do olho) e a pupila, um por olho. */
  private readonly lids = [new THREE.Vector3(0.36, -0.36, 0), new THREE.Vector3(0.36, -0.36, 0)];
  /** Pontos da beira de cima e da de baixo, no meio de cada olho. */
  private readonly edge: (readonly [number, number])[];
  private readonly wrinkle = { value: new THREE.Vector4() };

  static async load(who: Who, accent: string): Promise<Person> {
    head ??= readHeadFile();
    const [h, bin, color, relief, gear] = await Promise.all([
      head,
      file(`${who}.bin`),
      picture(`${who}-cor.webp`, true),
      picture(`${who}-relevo.webp`, false),
      file(`${who}-farda.bin`),
    ]);
    return new Person(h, readPerson(bin, h.points), color, relief, readGear(gear), accent, TEETH[who]);
  }

  private constructor(
    private readonly data: HeadData,
    private readonly who: PersonData,
    color: THREE.Texture,
    relief: THREE.Texture,
    gear: Map<string, THREE.BufferGeometry>,
    accent: string,
    teeth: string,
  ) {
    this.points = new Float32Array(who.rest);
    const flat = (quads: Uint16Array): Smooth => new Smooth(data.points, quads, quads, new Float32Array(data.points * 2));
    const cells = data.quads.map((v) => data.pointOf[v]!);
    this.skin = new Smooth(
      data.points,
      cells,
      data.quads,
      Float32Array.from(data.uv, (v) => v / 65535),
    );
    this.mesh = new THREE.Mesh(this.geometry(this.skin), skinMaterial(color, relief, this.wrinkle));
    this.mesh.geometry.setAttribute(
      'aShade',
      new THREE.BufferAttribute(
        this.skin.spread(who.shade).map((v) => v / 255),
        1,
      ),
    );
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.skull.add(this.mesh);
    // prettier-ignore
    for (const [quads, c, rough] of [[data.teeth, teeth, 0.72], [data.tongue, '#7a3a35', 0.85]] as const) {
      const smooth = flat(quads);
      const mesh = new THREE.Mesh(this.geometry(smooth), mouthMaterial(c, rough, quads === data.teeth));
      mesh.receiveShadow = true;
      this.inner.push({ smooth, mesh });
      this.skull.add(mesh);
    }
    const ball = new THREE.SphereGeometry(1, 40, 28);
    this.edge = who.eyes.map((e) => lidEdge(who.rest, e));
    who.eyes.forEach(([x, y, z, r], i) => {
      const e = new THREE.Mesh(ball, eyeMaterial(who.iris, { value: this.lids[i]! }));
      e.position.set(x, y, z);
      e.scale.setScalar(r);
      e.receiveShadow = true;
      e.rotation.order = 'YXZ';
      this.eyes.push(e);
      this.skull.add(e);
    });
    const cloth = gearMaterial(accent);
    for (const [name, g] of gear) {
      const mesh = new THREE.Mesh(g, cloth);
      mesh.castShadow = mesh.receiveShadow = true;
      (name === 'cabeca' ? this.skull : this.body).add(mesh);
    }
    this.hair = new Hair(who);
    this.skull.add(this.hair.root);
    this.root.add(this.skull, this.body);
    this.pose({}, 0, 0);
  }

  private geometry(s: Smooth): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setIndex(new THREE.BufferAttribute(s.index, 1));
    g.setAttribute('position', new THREE.BufferAttribute(s.position, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(s.normal, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(s.uv, 2));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
    return g;
  }

  /** Expressão (0 a 1 por unidade) e para onde os olhos vão, em radianos (x para a esquerda dele, y para cima). */
  pose(weights: Readonly<Record<string, number>>, gazeX: number, gazeY: number, pupil = 0): void {
    express(this.data, this.who.rest, weights, this.points);
    for (const { smooth, mesh } of [{ smooth: this.skin, mesh: this.mesh }, ...this.inner]) {
      smooth.update(this.points);
      mesh.geometry.attributes.position!.needsUpdate = true;
      mesh.geometry.attributes.normal!.needsUpdate = true;
    }
    this.hair.follow(this.points, this.who.rest);
    // os dois olhos se encontram em quem está na frente
    this.eyes.forEach((e, i) => e.rotation.set(-gazeY, gazeX + (i ? 0.018 : -0.018), 0));
    const w = (k: string): number => weights[k] ?? 0;
    this.wrinkle.value.set(
      1.5 * w('browInnerUp') + 1.1 * (w('browOuterUpLeft') + w('browOuterUpRight')),
      1.3 * (w('browDownLeft') + w('browDownRight')),
      1.1 * (w('mouthSmileLeft') + w('mouthSmileRight')) + w('noseSneerLeft'),
      0.5 * (w('cheekSquintLeft') + w('cheekSquintRight')),
    );
    // a sombra e a lágrima seguem a pálpebra de verdade, ponto a ponto
    this.edge.forEach(([up, low], i) => {
      const [, y, , r] = this.who.eyes[i]!;
      this.lids[i]!.set((this.points[up * 3 + 1]! - y) / r, (this.points[low * 3 + 1]! - y) / r, pupil);
    });
  }

  /** Cabelo mais leve quando o rosto aparece pequeno. */
  detail(share: number, pixel: number): void {
    this.hair.detail(share, pixel);
  }

  dispose(): void {
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      const m = o.material as THREE.MeshStandardMaterial;
      m.map?.dispose();
      m.dispose();
    });
  }
}
/** Os pontos da pele que encostam no olho, bem no meio dele: o mais baixo de cima e o mais alto de baixo. */
function lidEdge(rest: Float32Array, [x, y, z, r]: readonly [number, number, number, number]): readonly [number, number] {
  let up = 0;
  let low = 0;
  let a = Infinity;
  let b = -Infinity;
  for (let p = 0; p < rest.length; p += 3) {
    const dy = (rest[p + 1]! - y) / r;
    const far = Math.hypot(rest[p]! - x, rest[p + 1]! - y, rest[p + 2]! - z) / r;
    if (Math.abs(rest[p]! - x) > 0.22 * r || rest[p + 2]! < z + 0.6 * r || far > 1.16) continue;
    if (dy > 0 && dy < a) [a, up] = [dy, p / 3];
    if (dy < 0 && dy > b) [b, low] = [dy, p / 3];
  }
  return [up, low];
}
const readHeadFile = async (): Promise<HeadData> => readHead(await file('cabeca.bin'));
