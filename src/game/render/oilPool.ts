import * as THREE from 'three';
import { windUniforms, withFog } from './materials.ts';

/**
 * Poça de petróleo das jazidas (2.0.8; só visual). Óleo cru é grosso: forma uma poça de borda abaulada (menisco), com
 * uma película fina em volta, e quase não se mexe. Aqui:
 *
 * - **Geometria** (`oilPoolGeometry`): anéis polares com contorno assimétrico (três harmônicos e um alongamento por
 *   semente), o ponto mais fundo deslocado do centro, menisco na borda e película fina em volta; o atributo `aThick`
 *   (0 = película, 1 = o mais fundo) leva a espessura ao material. Assentada vértice a vértice no chão desenhado, com a
 *   normal refeita depois (acompanha o declive e as irregularidades do terreno).
 * - **Material** (`oilPoolMaterial`): um só por terreno, para todas as poças. Pela espessura: cor (âmbar-escuro na
 *   película, quase preto no fundo), aspereza (película fosca de poeira, fundo espelhado) e iridescência (arco-íris só
 *   onde o filme é fino, com a espessura do filme variando devagar).
 * - **Viscosidade**: ondulação muito lenta e de amplitude baixa na normal (períodos de dezenas de segundos) e bolhas
 *   raras que incham devagar e somem, calculadas no pixel (nenhuma malha a mais). Com movimento reduzido, para.
 *
 * Estilo: material procedural, sem textura fotográfica nem mapas PBR (diretriz low poly do projeto).
 */

/** Anéis do corpo da poça (0 = centro, 1 = borda do menisco) e da película (até `HALO`). */
const RINGS = [0, 0.22, 0.42, 0.58, 0.71, 0.81, 0.88, 0.93, 0.97, 1, 1.06, 1.13, 1.2] as const;
/** Quanto do menisco entra na normal (a borda fica arredondada sem virar parede espelhada). */
export const NORMAL_FLATTEN = 0.2;
/** Fim da película fina, em frações do raio do corpo. */
export const OIL_HALO = 1.2;

/** Gerador pseudoaleatório pequeno e determinístico (mesma semente, mesma poça). */
function rng(seed: number): () => number {
  let s = Math.floor(Math.abs(seed) * 1e4) % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export interface OilPoolSpec {
  x: number;
  z: number;
  /** Raio médio do corpo da poça. */
  r: number;
  /** Altura do menisco no ponto mais fundo. */
  h: number;
  seed: number;
  /** Espessura máxima (1 no corpo principal; menos nas pocinhas satélites). */
  thick?: number;
  /** Altura da base acima do chão (fica sobre a mancha de solo encharcado). */
  base?: number;
}

/** Contorno da poça: raio relativo por ângulo (alongamento + três harmônicos com fases da semente). */
export function oilOutline(seed: number): (a: number) => number {
  const r = rng(seed + 0.5);
  const axis = r() * Math.PI;
  const stretch = 1.12 + r() * 0.35;
  const h = [1, 2, 3].map(() => ({ ph: r() * Math.PI * 2 }));
  const amp = [0.0, 0.14, 0.08, 0.05];
  return (a: number) => {
    const c = Math.cos(a - axis);
    const s = Math.sin(a - axis);
    const ell = 1 / Math.sqrt((c * c) / (stretch * stretch) + s * s);
    let w = 1;
    for (let k = 1; k <= 3; k++) w += amp[k]! * Math.sin(a * (k + 1) + h[k - 1]!.ph);
    return (ell / Math.sqrt(stretch)) * w;
  };
}

/**
 * Malha de uma poça já assentada no chão (`ground(x, z)` = altura do chão desenhado). `segments` = divisões do
 * contorno (menos no Baixo).
 */
export function oilPoolGeometry(spec: OilPoolSpec, ground: (x: number, z: number) => number, segments = 48): THREE.BufferGeometry {
  const { x, z, r, h, seed } = spec;
  const thickMax = spec.thick ?? 1;
  const base = spec.base ?? 0.05;
  const outline = oilOutline(seed);
  const rr = rng(seed + 1.5);
  // o ponto mais fundo fica fora do centro (o óleo escorreu para um lado)
  const da = rr() * Math.PI * 2;
  const dd = r * (0.12 + rr() * 0.18);
  const deep = { x: Math.cos(da) * dd, z: Math.sin(da) * dd };
  const pos: number[] = [];
  // posições com o menisco achatado, só para a normal: a parede da borda tem 3 cm; com a normal de verdade ela vira
  // um espelho de lado (Fresnel rasante) e a poça ganha um anel claro
  const flat: number[] = [];
  const thick: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j < RINGS.length; j++) {
    const u = RINGS[j]!;
    const ringN = j === 0 ? 1 : segments;
    for (let i = 0; i < ringN; i++) {
      const a = (i / segments) * Math.PI * 2;
      const k = outline(a);
      const body = Math.min(u, 1);
      // o miolo puxa para o ponto mais fundo; a borda segue o contorno
      const ox = Math.cos(a) * u * r * k + deep.x * (1 - body);
      const oz = Math.sin(a) * u * r * k + deep.z * (1 - body);
      // menisco: topo quase plano que cai arredondado na borda; mais alto do lado do ponto mais fundo
      const side = 0.8 + 0.2 * Math.cos(a - da);
      let y: number;
      let t: number;
      if (u <= 1) {
        y = h * side * Math.sqrt(Math.max(0, 1 - u ** 10));
        t = thickMax * (0.16 + 0.84 * (1 - u ** 3)) * (0.85 + 0.15 * side);
      } else {
        // película fina que se espalha em volta do corpo
        const f = (OIL_HALO - u) / (OIL_HALO - 1);
        y = 0.003 * f;
        t = 0.22 * f * thickMax;
      }
      const wx = x + ox;
      const wz = z + oz;
      const gy = ground(wx, wz) + base;
      pos.push(wx, gy + y, wz);
      flat.push(wx, gy + y * NORMAL_FLATTEN, wz);
      thick.push(Math.min(1, Math.max(0, t)));
    }
  }
  // centro ligado ao primeiro anel; depois, anel a anel
  const at = (j: number, i: number) => (j === 0 ? 0 : 1 + (j - 1) * segments + (i % segments));
  for (let i = 0; i < segments; i++) idx.push(0, at(1, i + 1), at(1, i));
  for (let j = 1; j < RINGS.length - 1; j++)
    for (let i = 0; i < segments; i++) idx.push(at(j, i), at(j, i + 1), at(j + 1, i), at(j + 1, i), at(j, i + 1), at(j + 1, i + 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
  g.setAttribute('aThick', new THREE.Float32BufferAttribute(thick, 1));
  g.setIndex(idx);
  // normal depois de assentar: a poça segue o declive e as irregularidades do chão (menisco achatado, ver `flat`)
  g.computeVertexNormals();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  return g;
}

/** Junta várias poças numa malha só (um desenho para todas as jazidas). */
export function mergeOilPools(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (!parts.length) return null;
  let verts = 0;
  let tris = 0;
  for (const p of parts) {
    verts += p.attributes.position!.count;
    tris += p.index!.count;
  }
  const pos = new Float32Array(verts * 3);
  const nor = new Float32Array(verts * 3);
  const th = new Float32Array(verts);
  const idx = new Uint32Array(tris);
  let v = 0;
  let t = 0;
  for (const p of parts) {
    pos.set(p.attributes.position!.array as Float32Array, v * 3);
    nor.set(p.attributes.normal!.array as Float32Array, v * 3);
    th.set(p.attributes.aThick!.array as Float32Array, v);
    const src = p.index!.array;
    for (let i = 0; i < src.length; i++) idx[t + i] = src[i]! + v;
    v += p.attributes.position!.count;
    t += src.length;
    p.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aThick', new THREE.BufferAttribute(th, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

/** Cor do óleo pela espessura: película âmbar-escura sobre a terra, fundo quase preto. */
export const OIL_THIN = new THREE.Color(0.06, 0.036, 0.018);
export const OIL_DEEP = new THREE.Color(0.011, 0.009, 0.007);

/**
 * Material das poças (um por terreno). `motion` liga a ondulação e as bolhas (desligado no Baixo: a poça fica parada,
 * com a mesma cor e o mesmo brilho).
 */
export function oilPoolMaterial(motion: boolean): THREE.MeshPhysicalMaterial {
  const mat = withFog(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.06,
      metalness: 0.08,
      clearcoat: 1,
      clearcoatRoughness: 0.07,
      iridescence: 0.85,
      iridescenceIOR: 1.47,
      iridescenceThicknessRange: [180, 640],
      envMapIntensity: 0.95,
      specularIntensity: 1,
    }),
  );
  const fogCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    fogCompile.call(mat, shader, renderer);
    shader.uniforms.uOilTime = windUniforms.uWindTime;
    shader.uniforms.uOilThin = { value: OIL_THIN };
    shader.uniforms.uOilDeep = { value: OIL_DEEP };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aThick;\nvarying float vThick;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvThick = aThick;');
    let fs = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vThick;
        uniform float uOilTime;
        uniform vec3 uOilThin;
        uniform vec3 uOilDeep;
        float oilH(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // espessura: a película deixa passar o tom da terra encharcada; o fundo é quase preto
        float oilK = smoothstep(0.04, 0.42, vThick);
        diffuseColor.rgb = mix(uOilThin, uOilDeep, oilK);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // película fosca (poeira grudada), corpo liso como espelho
        roughnessFactor = mix(0.75, 0.08, smoothstep(0.2, 0.34, vThick));`,
      )
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
        // 20/12: o clarão do sol que piscava ao virar a câmera fica bem mais fraco (o reflexo do céu continua)
        reflectedLight.directSpecular *= 0.3;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect *= 0.3;
        #endif`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
        {
          // película: óleo fino sobre terra encharcada reflete pouco (o reflexo rasante do céu a deixava bege-clara)
          float filmK = mix(0.1, 1.0, smoothstep(0.2, 0.36, vThick));
          material.specularF90 *= filmK;
          material.specularColor *= filmK;
        }
        #ifdef USE_CLEARCOAT
          // o verniz espelhado é do óleo grosso; na película fosca ele some (senão a borda vira um anel claro)
          material.clearcoat *= smoothstep(0.22, 0.36, vThick);
        #endif
        #ifdef USE_IRIDESCENCE
          // arco-íris de filme fino: forte na película, quase nada onde o óleo é grosso; a espessura do filme anda devagar
          material.iridescence *= mix(0.18, 0.1, smoothstep(0.15, 0.6, vThick));
          float filmN = sin(vFogXZ.x * 1.3 + uOilTime * 0.05) * sin(vFogXZ.y * 1.1 - uOilTime * 0.04) * 0.5 + 0.5;
          material.iridescenceThickness = mix(iridescenceThicknessMinimum, iridescenceThicknessMaximum, clamp(filmN * 0.7 + vThick * 0.3, 0.0, 1.0));
        #endif`,
      );
    if (motion)
      fs = fs.replace(
        '#include <clearcoat_normal_fragment_maps>',
        `#include <clearcoat_normal_fragment_maps>
        {
          // viscosidade: ondulação larga e muito lenta (dezenas de segundos), só onde o óleo é grosso
          vec2 op = vFogXZ;
          float ot = uOilTime;
          float deepW = smoothstep(0.3, 0.8, vThick);
          vec2 og = vec2(cos(op.x * 2.1 + op.y * 0.7 + ot * 0.16), cos(op.y * 1.8 - op.x * 0.5 - ot * 0.13)) * 0.035 * deepW;
          // bolhas raras: incham devagar a partir do fundo e somem; uma no máximo por casa de 0,6
          vec2 oc = floor(op * 1.6);
          float oh = oilH(oc);
          if (oh > 0.62 && deepW > 0.0) {
            vec2 bc = (oc + 0.25 + 0.5 * vec2(oilH(oc + 7.1), oilH(oc + 3.3))) / 1.6;
            float life = fract(ot / (9.0 + 6.0 * oh) + oh * 5.0);
            float br = 0.13 * smoothstep(0.0, 0.85, life) * step(life, 0.93);
            vec2 bd = op - bc;
            float b2 = dot(bd, bd);
            // domo: a inclinação aponta para fora do centro da bolha (limitada na borda, onde a bolha encosta no óleo)
            if (b2 < br * br) {
              vec2 bg = -bd / sqrt(br * br - b2 + 0.0004) * 0.55 * deepW;
              og += bg / max(1.0, length(bg) / 1.4);
            }
          }
          vec3 ov = (viewMatrix * vec4(og.x, 0.0, og.y, 0.0)).xyz;
          normal = normalize(normal - ov);
          #ifdef USE_CLEARCOAT
            clearcoatNormal = normalize(clearcoatNormal - ov);
          #endif
        }`,
      );
    shader.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => (motion ? 'nc-oil-v3-m' : 'nc-oil-v3');
  return mat;
}
