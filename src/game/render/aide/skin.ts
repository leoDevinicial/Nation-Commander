/** Materiais das pessoas da abertura (29/12): pele que deixa a luz entrar, olho com íris funda, fio de cabelo. */
import * as THREE from 'three';

/** A luz contorna a pele e avermelha na virada da sombra: é o que separa carne de plástico. */
const WRAP = /* glsl */ `
	float skinNL = dot( geometryNormal, directLight.direction );
	vec3 skinWrap = vec3( 0.24, 0.11, 0.08 );
	vec3 irradiance = pow( saturate( ( skinNL + skinWrap ) / ( 1.0 + skinWrap ) ), 1.0 + skinWrap * 1.6 ) * directLight.color;
	float dotNL = saturate( skinNL );`;

export function skinMaterial(color: THREE.Texture, relief: THREE.Texture, wrinkle: { value: THREE.Vector4 }): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    map: color,
    roughness: 0.58,
    specularIntensity: 0.6,
    envMapIntensity: 0.75,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uRelief = { value: relief };
    s.uniforms.uWrinkle = wrinkle;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aShade;\nvarying float vShade;\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = aShade;\nvAt = position;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D uRelief;\nuniform vec4 uWrinkle;\nuniform mat3 normalMatrix;\nfloat hq( float x ) { return x * x; }\nvarying float vShade;\nvarying vec3 vAt;',
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
	vec3 skinDent = texture2D( uRelief, vMapUv ).xyz * 2.0 - 1.0;
	// a ruga aprofunda onde o rosto se dobra: testa, entre as sobrancelhas e do nariz à boca
	float foldBrow = smoothstep( 0.16, 0.3, vAt.y ) * smoothstep( 0.0, 0.2, vAt.z );
	float foldGlab = exp( - hq( vAt.x / 0.12 ) - hq( ( vAt.y - 0.14 ) / 0.13 ) );
	float foldLip = exp( - hq( ( abs( vAt.x ) - 0.32 ) / 0.13 ) - hq( ( vAt.y + 0.55 ) / 0.3 ) );
	float foldEye = exp( - hq( ( abs( vAt.x ) - 0.52 ) / 0.13 ) - hq( ( vAt.y + 0.03 ) / 0.13 ) );
	skinDent *= 1.0 + dot( vec4( foldBrow, foldGlab, foldLip, foldEye ), uWrinkle );
	normal = normalize( normal + normalMatrix * skinDent * 1.15 );`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
	float roughnessFactor = roughness + ( 1.0 - vShade ) * 0.2;`,
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
	vec3 skinShade = pow( vec3( saturate( vShade ) ), vec3( 0.75, 1.05, 1.15 ) );
	reflectedLight.indirectDiffuse *= skinShade;
	reflectedLight.directDiffuse *= mix( vec3( 1.0 ), skinShade, 0.45 );
	reflectedLight.indirectSpecular *= vShade * vShade;
	reflectedLight.directSpecular *= vShade;`,
      )
      .replace(
        '#include <lights_physical_pars_fragment>',
        THREE.ShaderChunk.lights_physical_pars_fragment
          .replace(
            /float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance = dotNL \* directLight\.color;(?=[\s\S]*reflectedLight\.directDiffuse \+= irradiance)/,
            WRAP,
          )
          .replace('reflectedLight.directSpecular += irradiance * specularBRDF', 'reflectedLight.directSpecular += dotNL * directLight.color * specularBRDF'),
      );
  };
  m.customProgramCacheKey = () => 'nc-pele';
  return m;
}

/** Dentro da boca: escurece para o fundo. Os dentes são uma peça só; a separação entre eles é pintada. */
export function mouthMaterial(color: string, roughness: number, teeth: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness,
    envMapIntensity: 0.25,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace(
      '#include <color_fragment>',
      /* glsl */ `
	float deep = smoothstep( -0.32, 0.12, vAt.z );
	diffuseColor.rgb *= 0.12 + 0.88 * deep * deep;
	${teeth ? 'float tooth = atan( vAt.x, vAt.z + 0.24 ) * 4.1;\n\tfloat gap = abs( fract( tooth ) - 0.5 );\n\tdiffuseColor.rgb *= mix( 0.42, 1.0, smoothstep( 0.5, 0.41, gap ) ) * ( 0.9 + 0.12 * sin( floor( tooth ) * 7.3 ) );' : ''}`,
    );
  };
  m.customProgramCacheKey = () => (teeth ? 'nc-dente' : 'nc-lingua');
  return m;
}

/** Olho: branco cansado, íris com fibras e fundo, pupila, e a película molhada por cima. A esfera tem raio 1, com o olhar em +z. */
export function eyeMaterial(look: { cor: number[]; borda: number[]; cansaco: number }, lids: { value: THREE.Vector3 }): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    roughness: 0.42,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1,
    specularIntensity: 0.25,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uIris = { value: new THREE.Vector3(...look.cor) };
    s.uniforms.uRing = { value: new THREE.Vector3(...look.borda) };
    s.uniforms.uTired = { value: look.cansaco };
    s.uniforms.uLids = lids;
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vEye;\nvarying vec3 vEyeView;\nvarying vec3 vSocket;\nvarying vec3 eyeRight;\nvarying vec3 eyeUp;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvEye = position;\nvSocket = normalize( mat3( modelMatrix ) * position );\neyeRight = normalize( normalMatrix * vec3( 1.0, 0.0, 0.0 ) );\neyeUp = normalize( normalMatrix * vec3( 0.0, 1.0, 0.0 ) );\nvEyeView = ( inverse( modelViewMatrix ) * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz - position;',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
varying vec3 vEye; varying vec3 vEyeView; varying vec3 vSocket; varying vec3 eyeRight; varying vec3 eyeUp;
uniform vec3 uIris; uniform vec3 uRing; uniform float uTired; uniform vec3 uLids;
float eyeHash( float n ) { return fract( sin( n * 127.1 ) * 43758.5453 ); }
float eyeNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); float n = i.x + i.y * 57.0;
	return mix( mix( eyeHash( n ), eyeHash( n + 1.0 ), f.x ), mix( eyeHash( n + 57.0 ), eyeHash( n + 58.0 ), f.x ), f.y ); }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
	vec3 eyeP = normalize( vEye );
	vec3 eyeV = normalize( vEyeView );
	// a córnea dobra a luz: a íris fica um pouco para dentro
	vec2 irisP = eyeP.xy - eyeV.xy / max( 0.35, eyeV.z ) * 0.10 * smoothstep( 0.52, 0.2, length( eyeP.xy ) );
	float irisR = length( irisP ) / 0.475;
	float irisA = atan( irisP.y, irisP.x );
	float front = step( 0.0, eyeP.z );
	float fibre = eyeNoise( vec2( irisA * 13.0, irisR * 2.5 ) ) * 0.6 + eyeNoise( vec2( irisA * 31.0 + 9.0, irisR * 4.0 ) ) * 0.4;
	vec3 irisC = uIris * ( 0.55 + 0.95 * fibre ) * ( 1.0 + 0.7 * smoothstep( 0.75, 0.4, irisR ) );
	irisC = mix( irisC, uRing, smoothstep( 0.72, 1.0, irisR ) * 0.85 );
	// a pupila abre e fecha, e a íris se junta em volta dela
	float pupil = clamp( 0.34 + 0.11 * uLids.z, 0.22, 0.48 );
	irisC *= 0.4 + 0.6 * smoothstep( pupil - 0.03, pupil + 0.14, irisR + 0.03 * fibre );
	irisC = mix( vec3( 0.004 ), irisC, smoothstep( pupil - 0.02, pupil + 0.035, irisR ) );
	float side = smoothstep( 0.35, 0.95, length( eyeP.xy ) );
	float vein = smoothstep( 0.08, 0.0, abs( eyeNoise( vec2( irisA * 9.0 + eyeNoise( eyeP.xy * 9.0 ) * 2.0, length( eyeP.xy ) * 5.0 ) ) - 0.5 ) );
	vec3 white = mix( vec3( 0.66, 0.62, 0.57 ), vec3( 0.58, 0.40, 0.33 ), side * ( 0.35 + 0.5 * uTired ) );
	white = mix( white, vec3( 0.50, 0.20, 0.15 ), vein * side * uTired * 0.55 );
	diffuseColor.rgb = mix( white, irisC, front * smoothstep( 1.07, 0.93, irisR ) );
	// a pálpebra de cima faz sombra no olho; a de baixo segura a lágrima
	vec3 sock = normalize( vSocket );
	float across = sock.x * sock.x;
	float up = uLids.x * ( 1.0 - 0.5 * across ), low = uLids.y * ( 1.0 - 0.45 * across );
	float shade = mix( 0.3, 1.0, smoothstep( up + 0.02, up - 0.26, sock.y ) ) * mix( 0.62, 1.0, smoothstep( low - 0.02, low + 0.13, sock.y ) ) * mix( 0.45, 1.0, smoothstep( 0.92, 0.5, abs( sock.x ) ) );
	diffuseColor.rgb *= shade;`,
      )
      // a córnea é mais curva que o olho: é nela que a luz do lugar vira um ponto vivo
      .replace(
        '#include <clearcoat_normal_fragment_begin>',
        /* glsl */ `
	float dome = smoothstep( 0.62, 0.3, length( eyeP.xy ) ) * front;
	vec3 clearcoatNormal = normalize( nonPerturbedNormal + ( eyeRight * eyeP.x + eyeUp * eyeP.y ) * dome * 0.75 );`,
      )
      .replace(
        'vec3 outgoingLight =',
        /* glsl */ `
	// o brilho do olhar: a lâmpada vista na córnea, quebrada pela pálpebra; e o fio de lágrima na beira de baixo
	vec3 lampL = normalize( directionalLights[ 0 ].direction * vec3( 0.8, 0.62, 1.0 ) );
	vec3 lampR = reflect( - normalize( vViewPosition ), clearcoatNormal );
	float lampS = smoothstep( 0.965, 0.988, dot( lampR, lampL ) );
	float tear = smoothstep( 0.05, 0.015, abs( sock.y - low - 0.035 ) ) * smoothstep( 0.85, 0.4, abs( sock.x ) );
	totalEmissiveRadiance += directionalLights[ 0 ].color * ( 0.30 * lampS * smoothstep( up - 0.01, up - 0.1, sock.y ) + 0.045 * tear * ( 0.6 + 0.4 * eyeNoise( sock.xy * 14.0 ) ) );
	clearcoatSpecularIndirect *= shade * 1.5; clearcoatSpecularDirect *= 0.25 * shade;
	vec3 outgoingLight =`,
      );
  };
  m.customProgramCacheKey = () => 'nc-olho';
  return m;
}
