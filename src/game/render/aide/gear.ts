/** Farda e equipamento (29/12), feitos por `scripts/rostos/fardas.py`: uma malha para o corpo e outra para o que vai na cabeça. */
import * as THREE from 'three';
import { open } from './head.ts';

/** Trama de cada pano, no próprio pixel: lã, tricô, lona, aço pintado e couro. */
const WEAVE = /* glsl */ `
varying vec3 vGear; varying vec4 vKind; uniform vec3 uNation; uniform mat3 normalMatrix;
float gH( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
float gN( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( gH( i ), gH( i + vec3( 1, 0, 0 ) ), f.x ), mix( gH( i + vec3( 0, 1, 0 ) ), gH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
		mix( mix( gH( i + vec3( 0, 0, 1 ) ), gH( i + vec3( 1, 0, 1 ) ), f.x ), mix( gH( i + vec3( 0, 1, 1 ) ), gH( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
float gearH( vec3 p, float kind ) {
	if ( kind < 0.5 ) return 0.0;
	if ( kind < 1.5 ) return gN( p * vec3( 60.0, 34.0, 60.0 ) ) * 0.6 + gN( p * vec3( 22.0, 90.0, 22.0 ) ) * 0.4;
	if ( kind < 2.5 ) { float a = atan( p.x, p.z + 0.75 ) * 17.0; return abs( sin( a * 1.6 ) ) * 1.4 + 0.35 * sin( p.y * 80.0 + 2.5 * abs( fract( a * 0.51 ) - 0.5 ) ) + 0.4 * gN( p * 40.0 ); }
	if ( kind < 3.5 ) return ( sin( p.x * 150.0 ) * sin( p.y * 150.0 ) + gN( p * 40.0 ) ) * 0.7;
	if ( kind < 4.5 ) return gN( p * 30.0 ) * 0.25 + gN( p * 7.0 ) * 0.3;
	return gN( p * 26.0 ) * 0.9 + gN( p * 60.0 ) * 0.4;
}`;

export function gearMaterial(accent: string): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 0.6 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNation = { value: new THREE.Color(accent) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aKind;\nvarying vec3 vGear;\nvarying vec4 vKind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGear = position;\nvKind = aKind;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${WEAVE}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
	float gKind = vKind.x * 8.0;
	float gShade = vColor.a;
	// a cor da nação entra gasta, como pano tingido
	float gGrey = dot( uNation, vec3( 0.3, 0.6, 0.1 ) );
	vec3 gBase = pow( mix( vColor.rgb, vec3( 1.0 ), 0.0 ), vec3( 2.2 ) );
	gBase = mix( gBase, mix( vec3( gGrey ), uNation, 0.72 ) * 0.42 + 0.012, vKind.w );
	float gWear = gN( vGear * 3.1 ) * 0.6 + gN( vGear * 9.0 ) * 0.4;
	gBase *= 0.74 + 0.5 * gWear;
	float gThread = gearH( vGear, gKind );
	gBase *= gKind > 0.5 && gKind < 3.5 ? 0.86 + 0.22 * gThread : 1.0;
	float gChip = gKind > 3.5 && gKind < 4.5 ? smoothstep( 0.70, 0.76, gN( vGear * 11.0 ) * 0.62 + gN( vGear * 31.0 ) * 0.38 ) : 0.0;
	gBase = mix( gBase, vec3( 0.075, 0.062, 0.05 ), gChip * 0.55 );
	diffuseColor.rgb = gBase;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vKind.y + ( gWear - 0.5 ) * 0.25, 0.2, 1.0 );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vKind.z;')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
	{ // relevo da trama pela inclinação vizinha
		float e = 0.004;
		vec3 g = vec3( gearH( vGear + vec3( e, 0.0, 0.0 ), gKind ), gearH( vGear + vec3( 0.0, e, 0.0 ), gKind ), gearH( vGear + vec3( 0.0, 0.0, e ), gKind ) ) - gThread;
		normal = normalize( normal - normalMatrix * g * 0.85 );
	}`,
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
	reflectedLight.indirectDiffuse *= gShade * gShade;
	reflectedLight.directDiffuse *= mix( 1.0, gShade, 0.6 );
	reflectedLight.indirectSpecular *= gShade * gShade;
	reflectedLight.directSpecular *= gShade;
	if ( gKind > 0.5 && gKind < 2.5 ) { // penugem da lã contra a luz
		float gRim = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 );
		reflectedLight.directDiffuse += reflectedLight.directDiffuse * gRim * 1.2;
	}`,
      );
  };
  m.customProgramCacheKey = () => 'nc-farda';
  return m;
}

/** Devolve as malhas por grupo: `corpo` e `cabeca`. */
export function readGear(buf: ArrayBuffer): Map<string, THREE.BufferGeometry> {
  const { head, body } = open(buf);
  let p = body;
  const out = new Map<string, THREE.BufferGeometry>();
  for (const [name, n, t] of head as unknown as [string, number, number][]) {
    const pos = Float32Array.from(new Int16Array(buf.slice(p, (p += n * 6))), (v) => v / 6000);
    const tri = new Uint16Array(buf.slice(p, (p += t * 6)));
    const nor = new Int8Array(buf.slice(p, (p += n * 3)));
    p += n % 2;
    const col = new Uint8Array(buf.slice(p, (p += n * 4)));
    const kind = new Uint8Array(buf.slice(p, (p += n * 4)));
    const g = new THREE.BufferGeometry();
    g.setIndex(new THREE.BufferAttribute(tri, 1));
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute(
      'normal',
      new THREE.BufferAttribute(
        Float32Array.from(nor, (v) => v / 127),
        3,
      ),
    );
    g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    g.setAttribute('aKind', new THREE.BufferAttribute(kind, 4, true));
    out.set(name, g);
  }
  return out;
}
