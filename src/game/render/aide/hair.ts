/** Fios da cabeça (29/12): fitas finas que sempre olham para a câmera. Cada fio gravado vira uma mecha de alguns fios vizinhos. */
import * as THREE from 'three';
import type { HairLot, PersonData } from './head.ts';

/** Quantos fios saem de cada um gravado. */
const CLUMP: Record<string, number> = { cabelo: 6, bigode: 3, sobrancelha: 2, barba: 1, cilio: 1 };
const hash = (n: number): number => {
  const x = Math.sin(n * 91.345 + 47.853) * 47453.5453;
  return x - Math.floor(x);
};

/** `fine`: fio solto na pele (sobrancelha, cílio, barba); mais fino que um ponto da tela, fica transparente em vez de serrilhar. */
function material(fine: boolean, wide: { value: number }, pixel: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, envMapIntensity: 0.4, side: THREE.DoubleSide, transparent: fine, depthWrite: !fine });
  m.onBeforeCompile = (s) => {
    s.uniforms.uWide = wide;
    s.uniforms.uPixel = pixel;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aAlong;\nattribute float aSide;\nuniform float uWide;\nuniform float uPixel;\nvarying float vThin;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
	vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
	vec3 hairT = normalize( normalMatrix * aAlong );
	vec3 hairS = normalize( cross( hairT, normalize( - mvPosition.xyz ) ) );
	float hairW = abs( aSide ) * uWide;
	float hairMin = - mvPosition.z * uPixel * 0.55;
	vThin = clamp( hairW / hairMin, 0.0, 1.0 );
	mvPosition.xyz += hairS * sign( aSide ) * max( hairW, hairMin );
	// arredonda o fio: a luz corre de um lado para o outro
	vNormal = normalize( vNormal * 0.8 + hairS * sign( aSide ) * 0.55 );
	gl_Position = projectionMatrix * mvPosition;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('normal *= faceDirection;', '')
      .replace('#include <common>', '#include <common>\nvarying float vThin;')
      .replace('#include <color_fragment>', `#include <color_fragment>${fine ? '\n\tdiffuseColor.a *= vThin;' : ''}`);
  };
  m.customProgramCacheKey = () => (fine ? 'nc-fio-fino' : 'nc-fio');
  return m;
}

/** Um lote de fios por malha. Os que mexem (sobrancelha, cílio, bigode, barba) seguem o ponto da pele em que nascem. */
export class Hair {
  readonly root = new THREE.Group();
  private readonly wide = { value: 1 };
  private readonly pixel = { value: 0.001 };
  private readonly mats = [material(false, this.wide, this.pixel), material(true, this.wide, this.pixel)] as const;
  private readonly thick: { mesh: THREE.Mesh; many: number }[] = [];
  private readonly moving: { geo: THREE.BufferGeometry; base: Float32Array; at: Uint16Array }[] = [];

  constructor(who: PersonData) {
    const h = who.hair;
    if (!h) return;
    let s0 = 0;
    let p0 = 0;
    for (const lot of h.lots) {
      this.root.add(this.build(lot, h, who, s0, p0));
      s0 += lot.strands;
      p0 += lot.strands * lot.points * 3;
    }
  }

  private build(lot: HairLot, h: NonNullable<PersonData['hair']>, who: PersonData, s0: number, p0: number): THREE.Mesh {
    const many = CLUMP[lot.name] ?? 1;
    const n = lot.points;
    const verts = lot.strands * many * n * 2;
    const pos = new Float32Array(verts * 3);
    const along = new Float32Array(verts * 3);
    const nor = new Float32Array(verts * 3);
    const side = new Float32Array(verts);
    const col = new Float32Array(verts * 3);
    const at = new Uint16Array(verts);
    const index = new Uint32Array(lot.strands * many * (n - 1) * 6);
    const [dark, light] = (h.colors[lot.name] ?? ['#222', '#444']).map((c) => new THREE.Color(c)) as [THREE.Color, THREE.Color];
    const c = new THREE.Color();
    const pt = new Float32Array(n * 3);
    let v = 0;
    // as mechas saem em camadas: desenhar só as primeiras deixa o cabelo mais leve, sem falhas
    const layer = lot.strands * (n - 1) * 6;
    for (let s = 0; s < lot.strands; s++) {
      const r = h.root[s0 + s]!;
      const [rx, ry, rz] = [who.rest[r * 3]!, who.rest[r * 3 + 1]!, who.rest[r * 3 + 2]!];
      const o = p0 + s * n * 3;
      for (let k = 0; k < n * 3; k++) pt[k] = h.off[o + k]! / 8192;
      // para fora da cabeça, visto do meio do crânio
      const out = Math.hypot(rx, ry - 0.1, rz + 0.75) || 1;
      for (let m = 0; m < many; m++) {
        let t = m * layer + s * (n - 1) * 6;
        const id = (s0 + s) * 7 + m;
        const spread = m ? lot.width * 2.6 : 0;
        const jx = (hash(id) - 0.5) * 2 * spread;
        const jy = (hash(id + 0.31) - 0.5) * 2 * spread;
        const jz = (hash(id + 0.67) - 0.5) * 2 * spread;
        const tone = Math.min(1, Math.max(0, h.look[s0 + s]! / 255 + (hash(id + 0.9) - 0.5) * 0.5));
        for (let k = 0; k < n; k++) {
          const f = k / (n - 1);
          const a = Math.max(0, k - 1) * 3;
          const b = Math.min(n - 1, k + 1) * 3;
          c.copy(dark).lerp(light, tone * (0.75 + 0.25 * f));
          const root = lot.moves ? 0.8 + 0.2 * f : 0.42 + 0.58 * Math.min(1, f * 2.2);
          for (let e = 0; e < 2; e++) {
            const i = v * 3;
            pos[i] = rx + pt[k * 3]! + jx * (0.6 + f);
            pos[i + 1] = ry + pt[k * 3 + 1]! + jy * (0.6 + f);
            pos[i + 2] = rz + pt[k * 3 + 2]! + jz * (0.6 + f);
            along[i] = pt[b]! - pt[a]!;
            along[i + 1] = pt[b + 1]! - pt[a + 1]!;
            along[i + 2] = pt[b + 2]! - pt[a + 2]!;
            nor[i] = rx / out;
            nor[i + 1] = (ry - 0.1) / out;
            nor[i + 2] = (rz + 0.75) / out;
            side[v] = ((e ? 1 : -1) * lot.width * (k === n - 1 ? 0.12 : 1 - 0.55 * f * f)) / 2;
            col[i] = c.r * root;
            col[i + 1] = c.g * root;
            col[i + 2] = c.b * root;
            at[v++] = r;
          }
          if (k < n - 1) {
            const q = v - 2;
            index.set([q, q + 1, q + 2, q + 1, q + 3, q + 2], t);
            t += 6;
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const p = new THREE.BufferAttribute(pos, 3);
    if (lot.moves) p.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', p);
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('aAlong', new THREE.BufferAttribute(along, 3));
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
    if (lot.moves) this.moving.push({ geo: g, base: pos.slice(), at });
    const fine = (lot.moves && lot.name !== 'bigode') || lot.width < 0.004;
    const mesh = new THREE.Mesh(g, this.mats[fine ? 1 : 0]);
    if (!lot.moves && !fine) this.thick.push({ mesh, many });
    if (fine) mesh.renderOrder = 2;
    mesh.receiveShadow = true;
    mesh.name = lot.name;
    return mesh;
  }

  /** `share`: parte das mechas a desenhar (0 a 1), mais grossas quando são menos. `pixel`: tamanho de um ponto da tela a uma unidade de distância. */
  detail(share: number, pixel: number): void {
    this.pixel.value = pixel;
    let wide = 1;
    for (const { mesh, many } of this.thick) {
      const k = Math.max(1, Math.round(many * share));
      mesh.geometry.setDrawRange(0, (mesh.geometry.index!.count / many) * k);
      wide = Math.sqrt(many / k);
    }
    this.wide.value = wide;
  }

  /** Leva os fios com a pele. */
  follow(points: Float32Array, rest: Float32Array): void {
    for (const { geo, base, at } of this.moving) {
      const p = geo.attributes.position as THREE.BufferAttribute;
      const a = p.array as Float32Array;
      for (let v = 0; v < at.length; v++) {
        const r = at[v]! * 3;
        const i = v * 3;
        a[i] = base[i]! + points[r]! - rest[r]!;
        a[i + 1] = base[i + 1]! + points[r + 1]! - rest[r + 1]!;
        a[i + 2] = base[i + 2]! + points[r + 2]! - rest[r + 2]!;
      }
      p.needsUpdate = true;
    }
  }
}
