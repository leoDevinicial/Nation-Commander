/** Fios da cabeça (29/12): fitas finas que sempre olham para a câmera. Cada fio gravado vira uma mecha de alguns fios vizinhos. */
import * as THREE from 'three';
import type { HairLot, PersonData } from './head.ts';

/** Quantos fios saem de cada um gravado. */
const CLUMP: Record<string, number> = {
  cabelo: 6,
  bigode: 3,
  sobrancelha: 2,
  barba: 1,
  cilio: 1,
};
const hash = (n: number): number => {
  const x = Math.sin(n * 91.345 + 47.853) * 47453.5453;
  return x - Math.floor(x);
};

/** Alarga o fio de frente para quem olha (a câmera ou, na sombra, a lâmpada). */
const WIDEN = /* glsl */ `
	vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
	vec3 hairT = normalize( mat3( modelViewMatrix ) * aAlong );`;

/**
 * A luz no fio, e não numa chapa: cada fio é um cilindro. O primeiro brilho é a luz que bate por fora e sai da cor da lâmpada; o segundo entrou,
 * bateu no fundo e saiu mais largo, mais perto da ponta e da cor do cabelo; contra a luz, o fio deixa passar. Nenhum dos três é um reflexo liso.
 */
const STRAND = /* glsl */ `#include <lights_physical_pars_fragment>
varying vec3 vHairT; varying vec3 vHeadN; varying vec2 vLook;
// quadrado sem pow(): com base negativa, ele devolve lixo em algumas placas
float hq( float x ) { return x * x; }
void RE_Direct_Hair( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 T = normalize( vHairT + vec3( 1e-5 ) );
	vec3 L = directLight.direction;
	float tl = clamp( dot( T, L ), - 1.0, 1.0 ), tv = clamp( dot( T, geometryViewDir ), - 1.0, 1.0 );
	float cl = sqrt( max( 0.0, 1.0 - tl * tl ) );
	float bend = asin( tl ) + asin( tv ) + ( vLook.y - 0.5 ) * 0.16;
	vec3 lp = L - T * tl, vp = geometryViewDir - T * tv;
	float around = dot( lp, vp ) / max( 1e-4, length( lp ) * length( vp ) );
	float face = dot( normalize( vHeadN ), L );
	float lit = smoothstep( - 0.3, 0.8, face );
	vec3 tint = material.diffuseColor;
	reflectedLight.directDiffuse += directLight.color * tint * RECIPROCAL_PI * lit * ( 0.3 + 0.7 * cl );
	float outer = exp( - hq( ( bend + 0.07 ) / 0.13 ) ) * sqrt( max( 0.0, 0.5 + 0.5 * around ) );
	float inner = exp( - hq( ( bend - 0.15 ) / 0.26 ) ) * ( 0.35 + 0.65 * max( 0.0, around ) );
	float through = exp( - hq( bend / 0.4 ) ) * pow( max( 0.0, - around ), 5.0 ) * smoothstep( - 0.9, 0.15, face );
	float tip = smoothstep( 0.05, 0.5, vLook.x );
	reflectedLight.directSpecular += directLight.color * cl * tip * ( vec3( 0.022 ) * outer * lit + sqrt( tint ) * tint * 0.26 * inner * lit + sqrt( tint ) * 0.045 * through );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair`;

/** `fine`: fio solto na pele (sobrancelha, cílio, barba); mais fino que um ponto da tela, fica transparente em vez de serrilhar. */
function material(fine: boolean, wide: { value: number }, pixel: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    envMapIntensity: 0.55,
    side: THREE.DoubleSide,
    transparent: fine,
    depthWrite: !fine,
    alphaToCoverage: !fine,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uWide = wide;
    s.uniforms.uPixel = pixel;
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 aAlong;\nattribute float aSide;\nattribute vec2 aLook;\nuniform float uWide;\nuniform float uPixel;\nvarying float vThin;\nvarying vec3 vHairT;\nvarying vec3 vHeadN;\nvarying vec2 vLook;',
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `${WIDEN}
	// apontado bem para a câmera, o fio não tem lado: a sobra mínima evita dividir por zero
	vec3 hairS = normalize( cross( hairT, normalize( - mvPosition.xyz ) ) + vec3( 1e-4, 0.0, 0.0 ) );
	float hairW = abs( aSide ) * uWide;
	float hairMin = - mvPosition.z * uPixel * 0.55;
	vThin = clamp( hairW / hairMin, 0.0, 1.0 );
	mvPosition.xyz += hairS * sign( aSide ) * max( hairW, hairMin );
	vHairT = hairT;
	vHeadN = vNormal;
	vLook = aLook;
	vNormal = normalize( vNormal + hairS * sign( aSide ) * 0.35 );
	gl_Position = projectionMatrix * mvPosition;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('normal *= faceDirection;', '')
      .replace('#include <common>', '#include <common>\nvarying float vThin;')
      .replace('#include <lights_physical_pars_fragment>', STRAND)
      // a ponta some aos poucos. No cabelo cheio só ela: fio fino meio transparente deixaria ver o fundo através da cabeça
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\n\t// na borda de uma fita tão fina, a cor interpolada passa do ponto\n\tdiffuseColor.rgb = clamp( diffuseColor.rgb, 0.0, 1.0 );\n\tdiffuseColor.a *= ${fine ? 'vThin * smoothstep( 1.05, 0.6, vLook.x )' : '1.0 - 0.8 * smoothstep( 0.8 + 0.15 * vLook.y, 1.0, vLook.x )'};`,
      );
  };
  m.customProgramCacheKey = () => (fine ? 'nc-fio-fino' : 'nc-fio');
  return m;
}

/** O mesmo fio visto da lâmpada: o cabelo faz sombra nele mesmo e na testa. */
function shadowMaterial(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aAlong;\nattribute float aSide;').replace(
      '#include <project_vertex>',
      /* glsl */ `${WIDEN}
	mvPosition.xyz += normalize( cross( hairT, vec3( 0.0, 0.0, 1.0 ) ) + vec3( 1e-4, 0.0, 0.0 ) ) * sign( aSide ) * 0.0045;
	gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  m.customProgramCacheKey = () => 'nc-fio-sombra';
  return m;
}

/** Um lote de fios por malha. Os que mexem (sobrancelha, cílio, bigode, barba) seguem o ponto da pele em que nascem. */
export class Hair {
  readonly root = new THREE.Group();
  private readonly wide = { value: 1 };
  private readonly pixel = { value: 0.001 };
  private readonly mats = [material(false, this.wide, this.pixel), material(true, this.wide, this.pixel)] as const;
  private readonly shade = shadowMaterial();
  private readonly thick: { mesh: THREE.Mesh; many: number }[] = [];
  private readonly moving: {
    geo: THREE.BufferGeometry;
    base: Float32Array;
    at: Uint16Array;
  }[] = [];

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
    // cabelo raspado não faz mecha
    const many = lot.points < 4 ? 1 : (CLUMP[lot.name] ?? 1);
    const n = lot.points;
    const verts = lot.strands * many * n * 2;
    const pos = new Float32Array(verts * 3);
    const along = new Float32Array(verts * 3);
    const nor = new Float32Array(verts * 3);
    const side = new Float32Array(verts);
    const look = new Float32Array(verts * 2);
    // mecha solta (cabelo) junta as pontas; pelo do rosto cresce cada um por si
    const lock = lot.moves ? 0 : 0.55;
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
        const own = hash(id + 0.53);
        // um ou outro fio escapa da mecha
        const stray = !lot.moves && own > 0.95 ? 1.7 : 1;
        const spread = m ? lot.width * 3.4 * stray : 0;
        const thick = lot.width * (0.65 + 0.7 * hash(id + 0.17));
        const jx = (hash(id) - 0.5) * 2 * spread;
        const jy = (hash(id + 0.31) - 0.5) * 2 * spread;
        const jz = (hash(id + 0.67) - 0.5) * 2 * spread;
        const tone = Math.min(1, Math.max(0, h.look[s0 + s]! / 255 + (hash(id + 0.9) - 0.5) * 0.3));
        for (let k = 0; k < n; k++) {
          const f = k / (n - 1);
          const a = Math.max(0, k - 1) * 3;
          const b = Math.min(n - 1, k + 1) * 3;
          c.copy(dark).lerp(light, tone * (0.75 + 0.25 * f));
          // junto do couro a luz quase não chega; fios de dentro da mecha, menos ainda
          const root = lot.moves ? 0.72 + 0.28 * f : (0.3 + 0.7 * Math.min(1, f * 1.9)) * (0.78 + 0.22 * own);
          const fan = stray > 1 ? 0.5 + 1.6 * f * f : 1 + 0.35 * f - lock * f * f * 1.4;
          const wave = lot.moves ? 0 : Math.sin(f * 5 + own * 40) * lot.width * 0.8 * f;
          for (let e = 0; e < 2; e++) {
            const i = v * 3;
            pos[i] = rx + pt[k * 3]! + jx * fan + wave;
            pos[i + 1] = ry + pt[k * 3 + 1]! + jy * fan;
            pos[i + 2] = rz + pt[k * 3 + 2]! + jz * fan + wave;
            along[i] = pt[b]! - pt[a]!;
            along[i + 1] = pt[b + 1]! - pt[a + 1]!;
            along[i + 2] = pt[b + 2]! - pt[a + 2]!;
            nor[i] = rx / out;
            nor[i + 1] = (ry - 0.1) / out;
            nor[i + 2] = (rz + 0.75) / out;
            side[v] = ((e ? 1 : -1) * thick * (k === n - 1 ? 0.12 : 1 - 0.55 * f * f)) / 2;
            look[v * 2] = f;
            look[v * 2 + 1] = own;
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
    g.setAttribute('aLook', new THREE.BufferAttribute(look, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
    if (lot.moves) this.moving.push({ geo: g, base: pos.slice(), at });
    const fine = (lot.moves && lot.name !== 'bigode') || lot.width < 0.004;
    const mesh = new THREE.Mesh(g, this.mats[fine ? 1 : 0]);
    if (!lot.moves && !fine) {
      this.thick.push({ mesh, many });
      // na sombra bastam duas camadas
      mesh.castShadow = true;
      mesh.customDepthMaterial = this.shade;
      const full = { count: Infinity };
      mesh.onBeforeShadow = () => {
        full.count = g.drawRange.count;
        g.setDrawRange(0, (index.length / many) * 2);
      };
      mesh.onAfterShadow = () => g.setDrawRange(0, full.count);
    }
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
