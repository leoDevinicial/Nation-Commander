import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { Terrain } from '../../../shared/sim/config.ts';
import { Random } from '../../../shared/sim/Random.ts';
import type { MapData } from '../../../shared/sim/types.ts';
import { epochUniforms, gradeGlsl, windUniforms, withFog } from './materials.ts';
import { createWater, groundHeightTexture, groundTexel, shoreTexture, type WaterHandle, type WaterReflection } from './Water.ts';
import { asphaltTexture, dirtTexture, grassTexture, rockTexture } from './textures.ts';
import { C, PartBuilder } from './models/kit.ts';
import { WATER } from './water/waves.ts';
import { decorKept } from './decorThinning.ts';
import { rectGrid } from './rectGrid.ts';
import { DecorView, compactInstances, countFor } from './decorView.ts';
import { BACKDROP_ORDER, WetBlocks, chunkedMesh, disposeChunks } from './chunkedMesh.ts';
import { detailedTrees } from './Trees.ts';
import { cellHeight, mountainDepth, snowAt } from './relief.ts';
import { coastField, coastHeight, sandWeight } from './coast.ts';
import { mergeOilPools, oilPoolGeometry, oilPoolMaterial } from './oilPool.ts';
import { DESERT_GROUND_GLSL, DESERT_NOISE_GLSL, DESERT_SEA, desertDecor, desertNoiseTexture, oasisWeights, oilClearance } from './desertScape.ts';
import { SAND_COLOR_GLSL, SAND_COMMON_GLSL, SAND_NORMAL_GLSL, SandField } from './sandField.ts';
import { bedTargets, surfaceAt, type GroundGrid } from './roadBed.ts';
import { climateSplat, groundClimate, OUTER_EXT, OUTER_GLSL, outerFogRead, outerGround, type GroundClimate } from './europeGround.ts';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';

/** Tom aplicado sobre a textura de cada terreno (1 = textura pura). */
/** Cor do cume nevado (clareia a textura de rocha). */
/** Tom das rochas no Deserto (1.8.43: calcário claro do Deserto Ocidental egípcio, em vez do arenito avermelhado). */
const SNOW_TINT = new THREE.Color(1.45, 1.45, 1.5);

const TERRAIN_COLORS: Record<Terrain, THREE.Color> = {
  [Terrain.Plains]: new THREE.Color(1, 1, 1),
  [Terrain.Road]: new THREE.Color(1, 1, 1),
  [Terrain.Forest]: new THREE.Color(0.72, 0.8, 0.64),
  [Terrain.Mud]: new THREE.Color(0.6, 0.53, 0.46),
  [Terrain.Water]: new THREE.Color(0.55, 0.62, 0.6),
  [Terrain.Rock]: new THREE.Color(1, 1, 1),
  [Terrain.Fertile]: new THREE.Color(1.02, 0.9, 0.74),
  [Terrain.Ore]: new THREE.Color(1.12, 0.8, 0.68),
};

/** Canal de textura de cada terreno: grama, terra, asfalto, rocha. */
const SPLAT: Record<Terrain, [number, number, number, number]> = {
  [Terrain.Plains]: [255, 0, 0, 0],
  [Terrain.Forest]: [200, 55, 0, 0],
  [Terrain.Fertile]: [30, 225, 0, 0],
  [Terrain.Mud]: [0, 255, 0, 0],
  [Terrain.Water]: [0, 255, 0, 0],
  [Terrain.Road]: [0, 0, 255, 0],
  [Terrain.Rock]: [0, 0, 0, 255],
  [Terrain.Ore]: [0, 40, 0, 215],
};

/**
 * Face da montanha (28/12): a textura da rocha entra pelos três lados (antes só por cima, e na encosta esticava em riscos),
 * em duas escalas, com camadas deitadas nas paredes, cascalho e musgo nos degraus, fendas escuras e o minério em veios de
 * ferrugem. `snowy`: chão nevado (que usa o mesmo canal), liso e sem fenda.
 */
const ROCK_GLSL = /* glsl */ `
float rockDark = 0.0;
vec3 rockSides(vec3 p, vec3 w) {
  vec3 c = vec3(0.0);
  if (w.x > 0.01) c += texture2D(uRock, p.zy).rgb * w.x;
  if (w.y > 0.01) c += texture2D(uRock, p.xz + 0.31).rgb * w.y;
  if (w.z > 0.01) c += texture2D(uRock, p.xy + 0.57).rgb * w.z;
  return c;
}
vec3 rockFace(float red, float snowy) {
  vec3 n = normalize(vRock.xyz);
  vec3 w = n * n;
  w *= w;
  w /= w.x + w.y + w.z;
  vec3 p = vec3(vFogXZ.x, vRock.w, vFogXZ.y);
  vec3 fine = rockSides(p * 0.19, w);
  float big = rockSides(p * 0.047 + 0.13, w).g;
  vec3 c = fine * (0.52 + 1.02 * big);
  // paredes mais frias e escuras; nos degraus, cascalho claro e um pouco de musgo
  float ledge = smoothstep(0.72, 0.93, n.y);
  c *= mix(vec3(0.86, 0.88, 0.93), vec3(1.07, 1.05, 0.98), ledge);
  float moss = ledge * smoothstep(0.46, 0.62, texture2D(uGrass, vFogXZ * 0.045).g * 0.6 + big * 0.5) * (1.0 - smoothstep(1.5, 4.5, vRock.w));
  c = mix(c, texture2D(uGrass, vFogXZ * 0.12).rgb * 0.82, moss * 0.55);
  rockDark = (1.0 - smoothstep(0.12, 0.3, fine.g)) * (1.0 - snowy);
  // minério: veios de ferrugem que seguem as fendas grandes
  float ore = smoothstep(0.2, 0.4, red) * (1.0 - snowy);
  if (ore > 0.0) {
    float v = abs(texture2D(uDirt, vec2(p.x + p.z, p.y * 1.7 + p.z * 0.4) * 0.055).g - 0.36);
    c = mix(c, vec3(0.34, 0.12, 0.055) * (0.7 + fine.g * 1.6), ore * (0.12 + 0.68 * (1.0 - smoothstep(0.015, 0.05, v))));
  }
  return mix(c, vec3(0.5, 0.53, 0.58) * (0.86 + 0.24 * big + 0.1 * fine.g), snowy);
}
`;

/** Rocha lavrada até o fim: quase só terra. */
const WORN_SPLAT: [number, number, number, number] = [0, 175, 0, 80];

/**
 * Solo com texturas reais misturadas por um mapa de pesos (1 texel por célula, filtrado):
 * transições suaves entre grama, terra, asfalto e rocha. Repetição quebrada por variação macro.
 */
function groundMaterial(
  map: MapData,
  quality: 'low' | 'high',
  disposables: { dispose: () => void }[],
  tint: [number, number, number] = [1, 1, 1],
  desert = false,
  climate: GroundClimate | null = null,
): { mat: THREE.MeshStandardMaterial; repaint: (cells: readonly number[], look?: (i: number) => Terrain | undefined) => void; wear: (cells: readonly number[]) => void; sand: SandField | null } {
  const data = new Uint8Array(map.width * map.height * 4);
  // biomas secos trocam parte da grama por solo exposto (o tom vem de `tint`)
  const dry = Math.max(0, Math.min(0.8, (tint[0] - tint[2]) * 0.9));
  const worn = new Set<number>();
  const paint = (i: number, t?: Terrain) => {
    const kind = t ?? map.terrain[i] ?? Terrain.Plains;
    let w = worn.has(i) && kind !== Terrain.Road ? WORN_SPLAT : SPLAT[kind];
    if (climate) w = climateSplat(w, kind, climate.at(((i % map.width) + 0.5) * map.cellSize, (Math.floor(i / map.width) + 0.5) * map.cellSize));
    const moved = Math.round(w[0] * dry);
    data.set([w[0] - moved, Math.min(255, w[1] + moved), w[2], w[3]], i * 4);
  };
  for (let i = 0; i < map.width * map.height; i++) paint(i);
  const splat = new THREE.DataTexture(data, map.width, map.height, THREE.RGBAFormat);
  splat.magFilter = THREE.LinearFilter;
  splat.minFilter = THREE.LinearFilter;
  splat.needsUpdate = true;
  disposables.push(splat);
  const size = quality === 'high' ? 512 : 256;
  const tex = { uGrass: grassTexture(size), uDirt: dirtTexture(size), uAsphalt: asphaltTexture(size), uRock: rockTexture(size) };
  const mat = withFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.35 }));
  // mapa Deserto (1.8.41): dunas, cascalho, sal e oásis pintados no chão (`desertScape.ts`)
  let oasis: THREE.DataTexture | null = null;
  let noise: THREE.DataTexture | null = null;
  if (desert) {
    oasis = new THREE.DataTexture(oasisWeights(map), map.width, map.height, THREE.RGBAFormat);
    oasis.magFilter = THREE.LinearFilter;
    oasis.minFilter = THREE.LinearFilter;
    oasis.needsUpdate = true;
    disposables.push(oasis);
    noise = desertNoiseTexture();
    disposables.push(noise);
  }
  // areia que guarda crateras, sulcos e pisadas (1.8.43, `sandField.ts`); só no Deserto
  const sand = desert ? new SandField(map.width * map.cellSize, map.height * map.cellSize) : null;
  if (sand) disposables.push(sand);
  const fogCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    fogCompile.call(mat, shader, renderer);
    shader.uniforms.uSplat = { value: splat };
    shader.uniforms.uTint = { value: new THREE.Vector3(...tint) };
    shader.uniforms.uMapSize = { value: new THREE.Vector2(map.width * map.cellSize, map.height * map.cellSize) };
    // mapa Europa: praia de seixo, menos branca, com a beira de dentro irregular (w); nos outros, a de sempre
    shader.uniforms.uShore = { value: climate ? new THREE.Vector4(0.66, 0.58, 0.43, 1) : new THREE.Vector4(0.93, 0.84, 0.63, 0) };
    if (oasis) shader.uniforms.uOasis = { value: oasis };
    if (noise) shader.uniforms.uDNoise = { value: noise };
    if (sand) {
      shader.uniforms.uSand = { value: sand.texture };
      shader.uniforms.uSandSpan = { value: sand.span };
      shader.uniforms.uSandTexel = { value: 1 / sand.size };
      shader.uniforms.uWindTime = windUniforms.uWindTime;
    }
    for (const [k, t] of Object.entries(tex)) shader.uniforms[k] = { value: t };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uTint; uniform vec4 uShore; uniform sampler2D uSplat; uniform vec2 uMapSize; uniform sampler2D uGrass; uniform sampler2D uDirt; uniform sampler2D uAsphalt; uniform sampler2D uRock;' + (oasis ? '\nuniform sampler2D uOasis;' + DESERT_NOISE_GLSL : '') + (sand ? SAND_COMMON_GLSL : ''),
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec4 sw = texture2D(uSplat, vFogXZ / uMapSize);
        float sum = sw.r + sw.g + sw.b + sw.a + 1e-4;
        vec2 tuv = vFogXZ * 0.12;
        vec3 ground = texture2D(uGrass, tuv).rgb * sw.r
          + texture2D(uDirt, tuv * 1.1).rgb * sw.g
          + texture2D(uAsphalt, tuv * 0.8).rgb * sw.b
          + (sw.a > 0.004 ? rockFace(vColor.r - vColor.b, smoothstep(1.2, 1.42, vColor.r)) : vec3(0.0)) * sw.a;
        ground /= sum;
        // variação em grande escala para não denunciar a repetição
        float macro = texture2D(uGrass, vFogXZ * 0.013 + 0.37).g;
        diffuseColor.rgb = ground * vColor.rgb * uTint * (0.86 + 0.28 * macro);
        ${oasis ? DESERT_GROUND_GLSL : ''}
        ${sand ? SAND_COLOR_GLSL : ''}
        // areia da praia (03/11): tom claro e chapado com o grão da textura de terra; não cobre estrada nem ponte
        float sandK = vSand * (1.0 - sw.b / sum);
        // só onde a beira é irregular (ramo uniforme: nos outros mapas o peso é 0 e as duas leituras não mudavam nada)
        if (uShore.w > 0.0) {
          float ragged = texture2D(uGrass, vFogXZ * 0.031).g + texture2D(uDirt, vFogXZ * 0.07).r - macro - 0.35;
          sandK = mix(sandK, smoothstep(0.3, 0.8, sandK + clamp(ragged, -0.5, 0.5) * 2.0 * sandK * (1.0 - sandK)), uShore.w);
        }
        vec3 sandCol = uShore.rgb * (0.86 + 0.2 * texture2D(uDirt, tuv * 1.9).r) * (0.94 + 0.12 * macro);
        diffuseColor.rgb = mix(diffuseColor.rgb, sandCol * uTint, sandK);`,
      );
    // 20/12: grama não espelha o sol; o brilho (direto e do ambiente) cai 35% onde o chão é grama
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <aomap_fragment>',
      '#include <aomap_fragment>\n{ reflectedLight.directDiffuse *= 1.0 - 0.35 * rockDark; float grassK = 1.0 - 0.35 * (sw.r / sum); reflectedLight.directSpecular *= grassK; reflectedLight.indirectSpecular *= grassK; }',
    );
    if (sand) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + SAND_NORMAL_GLSL);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSand;\nvarying float vSand;\nvarying vec4 vRock;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSand = aSand;\nvRock = vec4(normal, position.y);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSand;\nvarying vec4 vRock;')
      // depois de todas as declarações (a névoa declara a posição no chão)
      .replace('void main() {', ROCK_GLSL + 'void main() {');
    // mapa Europa: o mesmo material cobre o chão de fora, que lê o solo e a névoa da borda mais próxima
    if (climate)
      shader.fragmentShader = outerFogRead(shader.fragmentShader)
        .replace('#include <common>', '#include <common>\n' + OUTER_GLSL)
        .replace('texture2D(uSplat, vFogXZ / uMapSize)', 'texture2D(uSplat, outerPoint(vFogXZ, uMapSize).xy / uMapSize)');
  };
  mat.customProgramCacheKey = () => (desert ? 'nc-ground-v9-desert' : climate ? 'nc-ground-v7-outer' : 'nc-ground-v6');
  // células que mudaram de terreno durante a partida (estradas construídas pelos jogadores)
  const repaint = (cells: readonly number[], look?: (i: number) => Terrain | undefined) => {
    for (const i of cells) paint(i, look?.(i));
    if (cells.length) splat.needsUpdate = true;
  };
  /** Rocha e minério esgotados: a face lavrada fica coberta de terra e entulho. */
  const wear = (cells: readonly number[]) => {
    for (const i of cells) {
      worn.add(i);
      paint(i);
    }
    if (cells.length) splat.needsUpdate = true;
  };
  return { mat, repaint, wear, sand };
}

/**
 * Relevo além dos limites do mapa: planície que sobe em morros e montanhas, desaparecendo na
 * neblina do horizonte. Só cenário — fora da área jogável.
 */
function buildSkirt(map: MapData, quality: 'low' | 'high', disposables: { dispose: () => void }[], desert = false): THREE.Object3D {
  const W = map.width * map.cellSize;
  const H = map.height * map.cellSize;
  const ext = 260;
  const seg = quality === 'high' ? 160 : 90;
  const geo = new THREE.PlaneGeometry(W + ext * 2, H + ext * 2, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate(W / 2, 0, H / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const rng = new Random(map.seed ^ 0x51ed);
  const grid = Array.from({ length: 33 * 33 }, () => rng.next());
  const n = (x: number, z: number) => {
    const wrap = (v: number) => ((v % 32) + 32) % 32;
    const gx = wrap(((x + ext) / (W + ext * 2)) * 32);
    const gz = wrap(((z + ext) / (H + ext * 2)) * 32);
    const x0 = Math.min(31, Math.floor(gx));
    const z0 = Math.min(31, Math.floor(gz));
    const tx = gx - x0;
    const tz = gz - z0;
    const v = (i: number, j: number) => grid[(z0 + j) * 33 + x0 + i]!;
    return (v(0, 0) * (1 - tx) + v(1, 0) * tx) * (1 - tz) + (v(0, 1) * (1 - tx) + v(1, 1) * tx) * tz;
  };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dx = Math.max(0, -x, x - W);
    const dz = Math.max(0, -z, z - H);
    const d = Math.hypot(dx, dz);
    const rise = THREE.MathUtils.smoothstep(d, 6, 120);
    const h = d <= 0.01 ? -1.2 : rise * (8 + 60 * n(x, z) * n(x * 1.7, z * 1.7)) + (n(x * 4, z * 4) - 0.5) * 1.5 * rise - 0.3;
    pos.setY(i, h);
    const rocky = THREE.MathUtils.smoothstep(h, 14, 32);
    if (desert) {
      // Deserto (1.8.43): planalto de areia e calcário claro em volta, sem o verde da grama
      colors[i * 3] = 1.12 + rocky * 0.15;
      colors[i * 3 + 1] = 1.04 + rocky * 0.2;
      colors[i * 3 + 2] = 0.86 + rocky * 0.3;
    } else {
      colors[i * 3] = 0.56 + rocky * 0.4;
      colors[i * 3 + 1] = 0.6 + rocky * 0.3;
      colors[i * 3 + 2] = 0.48 + rocky * 0.44;
    }
    uv.setXY(i, x * 0.05, z * 0.05);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: desert ? dirtTexture(quality === 'high' ? 512 : 256) : grassTexture(quality === 'high' ? 512 : 256), roughness: 1, metalness: 0, envMapIntensity: 0.3 });
  // 20/12: a mesma grama de dentro do mapa, com 35% menos brilho do sol
  mat.onBeforeCompile = (shader) => {
    if (!desert) shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular *= 0.65; reflectedLight.indirectSpecular *= 0.65;');
    // 26/12: na Grande Guerra o cenário de fora perde cor junto com o mapa (no jogo normal nada muda)
    shader.uniforms.uEpoch = epochUniforms.uEpoch;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uEpoch;').replace('#include <dithering_fragment>', `#include <dithering_fragment>\nif (uEpoch > 0.0) ${gradeGlsl()}`);
  };
  mat.customProgramCacheKey = () => (desert ? 'nc-skirt-v2-desert' : 'nc-skirt-v2');
  const mesh = chunkedMesh(geo, mat, 110, 0.5, (m) => {
    m.receiveShadow = true;
    m.renderOrder = BACKDROP_ORDER.skirt;
  });
  disposables.push(geo, mat, { dispose: () => disposeChunks(mesh) });
  return mesh;
}

export const MINIMAP_COLORS: Record<Terrain, string> = {
  [Terrain.Plains]: '#5d7740',
  [Terrain.Road]: '#a08c62',
  [Terrain.Forest]: '#2f4a28',
  [Terrain.Mud]: '#4f3f2d',
  [Terrain.Water]: '#24485a',
  [Terrain.Rock]: '#7a766c',
  [Terrain.Fertile]: '#7d6a3e',
  [Terrain.Ore]: '#8a5a44',
};

const NATURE_URL = '/assets/models/nature/';
const BUSH_MODELS = ['Bush001', 'Bush002'];

export interface TerrainHandle {
  group: THREE.Group;
  /** Carrega modelos do Nature Kit e substitui a vegetação procedural (assíncrono). */
  /** `prepare` compila os shaders do objeto novo antes de ele entrar na cena (sem travada no primeiro quadro). */
  upgrade: (prepare?: (obj: THREE.Object3D) => Promise<unknown>) => Promise<void>;
  /** Superfície da água (oculta durante a medição de exposição para não refletir duas vezes). */
  water: THREE.Mesh;
  /** Tudo o que desenha a água: a malha acima e os blocos da malha de ondas. */
  waterParts: readonly THREE.Object3D[];
  /** Há água no quadro? (a exposição só pode ler a imagem pronta sem água nela) */
  waterSeen: () => boolean;
  /** Reflexo planar do quadro, desenhado antes da cena. */
  reflect: (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => void;
  /** Anima as ondulações da água (segundos). */
  update: (time: number) => void;
  /** Controle do reflexo planar da água (null sem reflexo planar). */
  reflection: WaterHandle['reflection'];
  /** Ondas da água (Alto e acima), que o KGPS pode trocar por um plano simples. */
  waves: WaterHandle['waves'];
  /** Mapa de espuma da água (ver `WaterHandle.setFoam`). */
  setFoam: WaterHandle['setFoam'];
  /**
   * Esconde árvores, arbustos e pedras decorativos que ficam sob construções (retângulos em
   * coordenadas de mundo) e devolve os que voltaram a ficar livres. Retorna true se algo mudou.
   */
  clearUnder: (rects: readonly DecorRect[]) => boolean;
  /** Repinta o solo das células; `look` troca o terreno usado na pintura (túnel com a rocha, diagonal com terra). */
  repaint: (cells: readonly number[], look?: (i: number) => Terrain | undefined) => void;
  /** Altura da malha do chão em (x, z), exata nos triângulos desenhados (costa e leito das estradas incluídos). */
  heightAt: (x: number, z: number) => number;
  /**
   * Leito das estradas (1.8.38, `roadBed.ts`): levanta o chão sob as células de estrada (sem os túneis) até o nível da
   * terra, com talude em volta, e devolve o chão das que saíram. Devolve true se a malha mudou.
   */
  levelRoads: (cells: Iterable<number>) => boolean;
  /**
   * Densidade da decoração (árvores, arbustos, pedras) para o KGPS: 1 = toda; abaixo disso, um
   * subconjunto fixo por posição (ver `decorKept`). As instâncias visíveis são compactadas no
   * começo do buffer, então as escondidas não custam nem vértices. Devolve true se algo mudou.
   */
  setDecorDensity: (density: number) => boolean;
  /**
   * Pedras de depósitos esgotados ficam escuras e menores (a coleta acabou ali). `depleted` diz, pela posição em
   * coordenadas de mundo, se a pedra pertence a um depósito esgotado. Retorna true se algo mudou.
   */
  markDepleted: (depleted: (x: number, z: number) => boolean) => boolean;
  readonly decorDensity: number;
  /** Areia que guarda crateras, sulcos e pisadas (só no mapa Deserto; `sandField.ts`). */
  sand: SandField | null;
  /** Sombra projetada pela decoração (só afeta o passe de sombra; não recompila shaders). */
  setDecorShadows: (on: boolean) => void;
  readonly decorShadows: boolean;
  /**
   * Recorte da decoração pela vista (19/12, `decorView.ts`): chamar a cada quadro antes de desenhar, com a câmera
   * (matrizes atualizadas) e o volume da sombra do sol. `all` deixa tudo visível (sonda de ambiente). Devolve true se
   * os buffers mudaram.
   */
  cullDecor: (camera: THREE.Camera, shadow: THREE.Frustum | null, rest?: boolean, sun?: THREE.Vector3 | null) => boolean;
  dispose: () => void;
}

/**
 * Representação visual do mapa. A simulação é 2D plana; a altura aqui é decorativa e baixa nas
 * áreas passáveis para que unidades e terreno continuem alinhados.
 */
/**
 * Tom do solo por bioma (Fase 8): a batalha local reflete a região escolhida — areia e ocre no
 * árido, verde fechado no tropical, palha nos campos abertos, tons frios no frio.
 */
export const BIOME_TINT: Record<'temperate' | 'arid' | 'tropical' | 'cold' | 'grassland', [number, number, number]> = {
  temperate: [1, 1, 1],
  grassland: [1.08, 1.03, 0.82],
  tropical: [0.8, 1.0, 0.78],
  arid: [1.36, 1.06, 0.66],
  cold: [0.9, 0.97, 1.06],
};

export interface DecorRect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/**
 * Instâncias de decoração que podem ser escondidas sob construções ou rareadas pelo KGPS (matriz e
 * cor originais guardadas; as visíveis vão para o começo do buffer).
 */
interface DecorTrack {
  mesh: THREE.InstancedMesh;
  items: readonly { x: number; z: number }[];
  /** Matriz (16 números) e cor (3) originais de cada instância. */
  base: Float32Array;
  colors: Float32Array | null;
  hidden: Uint8Array;
  /** Bloco da vista de cada instância (`DecorView`). */
  chunk: Uint16Array;
  /** Instâncias desenhadas pela câmera, pela câmera + reflexo e por todas as vistas (`countFor`). */
  counts: [number, number, number, number];
  /** A malha foi criada projetando sombra (o KGPS só desliga e religa o que o preset ligou). */
  shadow: boolean;
}

/** Folga em volta do terreno da construção: a copa ou o arbusto não invade a borda do prédio. */
const DECOR_MARGIN = 0.35;

export function buildTerrain(map: MapData, quality: 'low' | 'high', reflection: WaterReflection = 'sky', ultra = false, cinematic = false, tint: [number, number, number] = [1, 1, 1], waves = ultra, desert = false): TerrainHandle {
  const group = new THREE.Group();
  group.name = 'terrain';
  const W = map.width * map.cellSize;
  const H = map.height * map.cellSize;
  const rng = new Random(map.seed ^ 0x9e3779b9);
  // Ultra+: malha do chão 4× mais fina (relevo e margens mais suaves)
  const sub = cinematic ? (map.width > 216 ? 3 : 4) : quality === 'high' ? 2 : 1;
  const disposables: { dispose: () => void }[] = [];

  const geo = new THREE.PlaneGeometry(W, H, map.width * sub, map.height * sub);
  geo.rotateX(-Math.PI / 2);
  geo.translate(W / 2, 0, H / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  const cellIndex = (x: number, z: number): number => {
    const cx = Math.min(map.width - 1, Math.max(0, Math.floor(x / map.cellSize)));
    const cy = Math.min(map.height - 1, Math.max(0, Math.floor(z / map.cellSize)));
    return cy * map.width + cx;
  };
  // montanhas (03/11): a rocha sobe conforme a distância até a borda do maciço (relief.ts)
  const depth = mountainDepth(map);
  // costa orgânica e areia (03/11): a margem segue uma distância com sinal suavizada, não as bordas das células
  const coast = coastField(map);
  const sand = new Float32Array(pos.count);
  // mapa Europa: neve no norte e terra seca no sul (`europeGround.ts`)
  const climate = map.kind === 'europe' ? groundClimate(map) : null;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    tmp.setRGB(0, 0, 0);
    let height = 0;
    let landH = 0;
    let landN = 0;
    const o = map.cellSize * 0.45;
    for (const ci of [cellIndex(x - o, z - o), cellIndex(x + o, z - o), cellIndex(x - o, z + o), cellIndex(x + o, z + o)]) {
      const t = map.terrain[ci] ?? Terrain.Plains;
      tmp.r += TERRAIN_COLORS[t].r / 4;
      tmp.g += TERRAIN_COLORS[t].g / 4;
      tmp.b += TERRAIN_COLORS[t].b / 4;
      const ch = cellHeight(t, depth[ci]!, ci);
      height += ch / 4;
      if (t !== Terrain.Water) {
        landH += ch;
        landN++;
      }
    }
    if (coast.near(x, z)) {
      const sd = coast.at(x, z);
      height = coastHeight(sd, landN ? Math.max(0, landH / landN) : 0);
      sand[i] = sandWeight(sd, coast.sandReach);
    }
    if (climate && height > -0.3) climate.tint(tmp, x, z, map.terrain[cellIndex(x, z)] !== Terrain.Road);
    // picos nevados: a cor clareia acima de ~8 de altura
    const snow = snowAt(height);
    if (snow > 0) tmp.lerp(SNOW_TINT, snow * 0.85);
    const jitter = 0.93 + rng.next() * 0.12;
    colors[i * 3] = tmp.r * jitter;
    colors[i * 3 + 1] = tmp.g * jitter;
    colors[i * 3 + 2] = tmp.b * jitter;
    // encosta rochosa irregular (facetas low poly); o chão comum quase não treme
    pos.setY(i, height + (rng.next() - 0.5) * (height > 1.2 ? 0.16 * height : 0.05));
    uv.setXY(i, (x / W) * 24, (z / H) * 24);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSand', new THREE.BufferAttribute(sand, 1));
  geo.computeVertexNormals();
  const { mat: groundMat, repaint, wear, sand: sandField } = groundMaterial(map, quality, disposables, tint, desert, climate);
  // em blocos (25/12): só os que cada passe enxerga são processados; os vértices são os mesmos para todos
  const ground = chunkedMesh(geo, groundMat, 16 * map.cellSize, 1.5, (m) => {
    m.receiveShadow = true;
    m.renderOrder = BACKDROP_ORDER.ground;
  });
  ground.name = 'ground';
  group.add(ground);
  disposables.push(geo, groundMat, { dispose: () => disposeChunks(ground) });
  if (!climate) group.add(buildSkirt(map, quality, disposables, desert));

  // alturas do chão para a água: profundidade real, ondas calmas no raso e margem sem corte
  const heights = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) heights[i] = pos.getY(i);
  const groundHeights = groundHeightTexture(heights, map.width * sub + 1, map.height * sub + 1);
  disposables.push(groundHeights.texture);
  const shore = shoreTexture(map, Terrain.Water);
  disposables.push(shore);
  // onde há água (25/12): fora do quadro, nem ela nem o reflexo são desenhados; o reflexo desenha só o pedaço dela (26/12). Com
  // ondas na malha (Ultra) a água sobe e avança sobre a margem: a caixa de cada bloco vai além
  const wet = new WetBlocks(heights, map.width * sub + 1, map.height * sub + 1, map.cellSize / sub, WATER.level, 4 * sub, waves ? { up: 1, out: 3 } : null, climate ? 40 : 0);
  const water = createWater(W, H, reflection, { waves, ground: groundHeights, shore, reflectionSize: cinematic ? 1024 : ultra ? 768 : 512, palette: desert ? DESERT_SEA : undefined, wetAt: (x0, z0, x1, z1) => wet.touches(x0, z0, x1, z1) });
  water.setSeen((pv) => wet.screenRect(pv));
  group.add(water.mesh);
  if (climate) {
    // além da borda: o mesmo chão e o mesmo mar, com o mesmo material (26/12)
    const outGeo = outerGround(map, { nx: map.width * sub + 1, nz: map.height * sub + 1, step: map.cellSize / sub, heights, colors, sand }, quality === 'high');
    const out = chunkedMesh(outGeo, groundMat, 110, 0.5, (m) => {
      m.receiveShadow = true;
      m.renderOrder = BACKDROP_ORDER.skirt;
    });
    out.name = 'outer-ground';
    group.add(out, water.outer(OUTER_EXT));
    disposables.push(outGeo, { dispose: () => disposeChunks(out) });
  }
  disposables.push(water);

  // leito das estradas (16/12, 1.8.38): a malha guarda a altura original (`heights`) e a de agora (`live`); a estrada,
  // a poça de petróleo e o trânsito leem `live`, a mesma superfície desenhada
  const live = Float32Array.from(heights);
  const grid: GroundGrid = { nx: map.width * sub + 1, nz: map.height * sub + 1, step: map.cellSize / sub, y: live };
  let raised = new Map<number, number>();
  let surfaceVersion = 0;
  const normal = geo.attributes.normal as THREE.BufferAttribute;
  const groundData = groundHeights.texture.image.data as Uint8Array;
  const levelRoads = (cells: Iterable<number>): boolean => {
    const next = bedTargets(cells, map.width, map.cellSize, grid);
    const touched: number[] = [];
    const put = (k: number, y: number) => {
      if (live[k] === y) return;
      live[k] = y;
      pos.setY(k, y);
      groundData[k] = groundTexel(y);
      touched.push(k);
    };
    for (const k of raised.keys()) if (!next.has(k)) put(k, heights[k]!);
    for (const [k, t] of next) put(k, Math.max(heights[k]!, t));
    raised = next;
    if (!touched.length) return false;
    // normais só em volta do que mudou (diferença central na grade, como a média das faces num chão regular)
    const { nx, nz, step } = grid;
    const ring = new Set<number>();
    for (const k of touched) {
      const ix = k % nx;
      const iz = (k - ix) / nx;
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const x = ix + dx;
          const z = iz + dz;
          if (x >= 0 && z >= 0 && x < nx && z < nz) ring.add(z * nx + x);
        }
    }
    const n = new THREE.Vector3();
    for (const k of ring) {
      const ix = k % nx;
      const iz = (k - ix) / nx;
      const l = live[iz * nx + Math.max(0, ix - 1)]!;
      const r = live[iz * nx + Math.min(nx - 1, ix + 1)]!;
      const u = live[Math.max(0, iz - 1) * nx + ix]!;
      const d = live[Math.min(nz - 1, iz + 1) * nx + ix]!;
      n.set(l - r, 2 * step, u - d).normalize();
      normal.setXYZ(k, n.x, n.y, n.z);
    }
    pos.needsUpdate = true;
    normal.needsUpdate = true;
    groundHeights.texture.needsUpdate = true;
    surfaceVersion++;
    buildOil(oilCovered);
    return true;
  };
  const heightAt = (x: number, z: number): number => surfaceAt(grid, x, z);

  // posições da vegetação e das rochas (sementes determinísticas)
  const trees: { x: number; z: number; s: number; r: number; v: number }[] = [];
  const bushes: { x: number; z: number; s: number; r: number; v: number }[] = [];
  for (let cy = 0; cy < map.height; cy++) {
    for (let cx = 0; cx < map.width; cx++) {
      const t = map.terrain[cy * map.width + cx];
      const bx = cx * map.cellSize;
      const bz = cy * map.cellSize;
      if (desert) continue;
      if (t === Terrain.Forest) {
        const n = quality === 'high' ? 2 : 1;
        for (let k = 0; k < n; k++) trees.push({ x: bx + 0.3 + rng.next() * 1.4, z: bz + 0.3 + rng.next() * 1.4, s: 0.8 + rng.next() * 0.5, r: rng.next() * 6.28, v: rng.next() });
      } else if (t === Terrain.Plains && quality === 'high' && rng.next() < 0.025) {
        bushes.push({ x: bx + rng.next() * 2, z: bz + rng.next() * 2, s: 0.5 + rng.next() * 0.4, r: rng.next() * 6.28, v: rng.next() });
      }
    }
  }

  // nem árvore nem arbusto na poça de petróleo das jazidas
  const onOil = oilClearance(map);
  for (const list of [trees, bushes]) {
    let w = 0;
    for (const it of list) if (!onOil(it.x, it.z)) list[w++] = it;
    list.length = w;
  }

  // decoração que some sob construções, que o KGPS pode rarear e que sai do buffer fora de todas as vistas (19/12,
  // `decorView.ts`); as malhas são registradas ao serem criadas
  const tracks: DecorTrack[] = [];
  let density = 1;
  let decorShadows = true;
  const view = new DecorView(W, H, map.cellSize);
  let viewCam: THREE.Camera | null = null;
  let mirrorCam: THREE.Camera | null = null;
  const trackMat = new THREE.Matrix4();
  const trackBox = new THREE.Box3();
  const track = (mesh: THREE.InstancedMesh, items: readonly { x: number; z: number }[]): void => {
    const n = items.length;
    const base = Float32Array.from((mesh.instanceMatrix.array as Float32Array).subarray(0, n * 16));
    const colors = mesh.instanceColor ? Float32Array.from((mesh.instanceColor.array as Float32Array).subarray(0, n * 3)) : null;
    // caixa real de cada instância no seu bloco (a vista recorta pelo que a malha de fato ocupa)
    const geo = mesh.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const chunk = new Uint16Array(n);
    for (let i = 0; i < n; i++) {
      chunk[i] = view.chunkOf(items[i]!.x, items[i]!.z);
      trackBox.copy(geo.boundingBox!).applyMatrix4(trackMat.fromArray(base, i * 16));
      view.grow(chunk[i]!, trackBox);
    }
    const shadow = mesh.castShadow;
    mesh.castShadow = shadow && decorShadows;
    const t: DecorTrack = { mesh, items, base, colors, hidden: new Uint8Array(n), chunk, counts: [n, n, n, n], shadow };
    // cada passe desenha só o prefixo do buffer que enxerga (câmera, reflexo, sombra e outras vistas)
    mesh.onBeforeRender = (_r, _s, camera) => {
      mesh.count = countFor(camera, viewCam, mirrorCam, t.counts);
    };
    mesh.onBeforeShadow = () => {
      mesh.count = t.counts[2];
    };
    tracks.push(t);
    compact(t);
  };
  /** Põe as instâncias visíveis no começo do buffer, na ordem das classes da vista (câmera, reflexo, o resto). */
  const compact = (t: DecorTrack): void => {
    const dstC = t.mesh.instanceColor ? (t.mesh.instanceColor.array as Float32Array) : null;
    const [c0, c01, seen, total] = compactInstances(t.base, t.colors, t.hidden, t.chunk, view.cls, t.mesh.instanceMatrix.array as Float32Array, dstC, view.rest);
    t.counts[0] = c0;
    t.counts[1] = c01;
    t.counts[2] = seen;
    t.counts[3] = total;
    // só a parte usada vai para a placa
    t.mesh.instanceMatrix.clearUpdateRanges();
    t.mesh.instanceMatrix.addUpdateRange(0, Math.max(1, total) * 16);
    t.mesh.instanceMatrix.needsUpdate = true;
    if (t.mesh.instanceColor) {
      t.mesh.instanceColor.clearUpdateRanges();
      t.mesh.instanceColor.addUpdateRange(0, Math.max(1, total) * 3);
      t.mesh.instanceColor.needsUpdate = true;
    }
    // o volume de recorte cobre todos os blocos visíveis (o `count` muda por passe; com o volume nulo o three.js o
    // recalcularia sobre o prefixo do último passe e a sombra perderia árvores)
    t.mesh.count = total;
    t.mesh.boundingSphere ??= new THREE.Sphere();
    if (total > 0) view.visibleSphere(t.mesh.boundingSphere);
    else t.mesh.boundingSphere.makeEmpty();
    t.mesh.boundingBox = null;
  };
  let lastRects: readonly DecorRect[] = [];
  /** Recalcula o que fica visível e compacta as instâncias visíveis no começo do buffer. */
  const refresh = (force = false): boolean => {
    let changed = false;
    const covered = rectGrid(lastRects, DECOR_MARGIN, map.cellSize, map.width, map.height);
    for (const t of tracks) {
      let dirty = force;
      t.items.forEach((it, i) => {
        const hide = covered(it.x, it.z) || !decorKept(it.x, it.z, density) ? 1 : 0;
        if (hide === t.hidden[i]) return;
        t.hidden[i] = hide;
        dirty = true;
      });
      if (!dirty) continue;
      compact(t);
      changed = true;
    }
    return changed;
  };
  const cullDecor = (camera: THREE.Camera, shadow: THREE.Frustum | null, rest = false, sun: THREE.Vector3 | null = null): boolean => {
    water.show(wet.inView(camera));
    const refl = water.reflection;
    const planar = !!refl && !refl.sky && water.mesh.visible;
    viewCam = camera;
    mirrorCam = planar ? (water.mesh as Reflector).getReflectionCamera(camera) : null;
    const wider = view.rest !== rest;
    view.setRest(rest);
    if (!view.classify(camera, planar ? water.mesh.position.y : null, shadow, false, sun) && !wider) return false;
    for (const t of tracks) compact(t);
    return true;
  };
  const clearUnder = (rects: readonly DecorRect[]): boolean => {
    lastRects = rects;
    // jazidas de petróleo com algo por cima: a poça some (o centro da jazida dentro de um retângulo)
    const cs = map.cellSize;
    const covered = new Set<number>();
    // (2.5.0) as jazidas de gemas vêm depois das de petróleo, na mesma contagem
    [...map.resourceNodes, ...(map.gemNodes ?? [])].forEach((n, i) => {
      const x = (n.cx + 1) * cs;
      const z = (n.cy + 1) * cs;
      if (rects.some((r) => x + cs * 0.75 > r.x0 && x - cs * 0.75 < r.x1 && z + cs * 0.75 > r.z0 && z - cs * 0.75 < r.z1)) covered.add(i);
    });
    buildOil(covered);
    return refresh();
  };
  const setDecorDensity = (d: number): boolean => {
    const next = Math.max(0, Math.min(1, d));
    if (next === density) return false;
    density = next;
    return refresh();
  };
  const setDecorShadows = (on: boolean): void => {
    decorShadows = on;
    for (const t of tracks) t.mesh.castShadow = on && t.shadow;
  };

  // árvores com folhagem detalhada (procedurais, prontas na hora); rochas e arbustos podem
  // trocar pelos modelos do Nature Kit em seguida
  group.add(detailedTrees(trees, { lite: quality === 'low', tint: FOLIAGE_TINT, hash: hash2, track }, disposables));
  const decor = new THREE.Group();
  // 28/12: a montanha é só o maciço, sem pedra solta em volta; o minério é o veio ferruginoso na textura do chão, e o
  // depósito esgotado vira entulho de terra ali mesmo
  const spent = new Set<number>();
  const markDepleted = (depleted: (x: number, z: number) => boolean): boolean => {
    const fresh: number[] = [];
    for (let i = 0; i < map.terrain.length; i++) {
      const t = map.terrain[i];
      if ((t !== Terrain.Rock && t !== Terrain.Ore) || spent.has(i)) continue;
      if (!depleted(((i % map.width) + 0.5) * map.cellSize, (Math.floor(i / map.width) + 0.5) * map.cellSize)) continue;
      spent.add(i);
      fresh.push(i);
    }
    wear(fresh);
    return fresh.length > 0;
  };
  group.add(decor);
  if (desert) group.add(desertDecor(map, quality, heightAt, track, disposables));

  // jazidas de petróleo: solo encharcado em volta, poça de óleo cru (espessa e espelhada, com o
  // brilho furta-cor do óleo), respingos, bolhas e as estacas de prospecção
  // 23/11: a poça some quando uma estrada, um lote ou uma construção passa por cima (antes o óleo aparecia sobre o
  // asfalto); as malhas são refeitas só quando o conjunto de jazidas cobertas muda
  const oilMat = withFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  // óleo cru (2.0.8, `oilPool.ts`): material único pela espessura, com viscosidade e bolhas no shader
  const slickMat = oilPoolMaterial(quality !== 'low');
  disposables.push(oilMat, slickMat);
  const oilMeshes: THREE.Mesh[] = [];
  let oilKey: string | null = null;
  let oilCovered: ReadonlySet<number> = new Set();
  // 1.8.38: as estacas de prospecção que caem sobre uma estrada, um lote ou um prédio somem (antes ficavam no asfalto)
  const underRect = (x: number, z: number) => lastRects.some((r) => x > r.x0 - 0.1 && x < r.x1 + 0.1 && z > r.z0 - 0.1 && z < r.z1 + 0.1);
  /**
   * Deita a poça no chão desenhado (1.8.38): antes ficava numa altura fixa e, na ilhota ou na costa, boiava acima do
   * chão rebaixado ou sumia por baixo dele. Os triângulos são divididos no passo da malha antes de assentar.
   */
  const drapeOil = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    const t = new TessellateModifier(grid.step, 4).modify(g.index ? g.toNonIndexed() : g);
    if (t !== g) g.dispose();
    const p = t.attributes.position as THREE.BufferAttribute;
    // as normais vêm interpoladas da peça (o óleo continua liso; o declive da ilhota é suave)
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + surfaceAt(grid, p.getX(i), p.getZ(i)));
    t.computeBoundingSphere();
    return t;
  };
  // a poça é gerada já assentada no chão desenhado, vértice a vértice (`oilPool.ts`)
  const oilGround = (x: number, z: number): number => surfaceAt(grid, x, z);
  const segs = quality === 'low' ? 28 : 48;
  const buildOil = (covered: ReadonlySet<number>): void => {
    oilCovered = covered;
    const stakes: boolean[] = [];
    map.resourceNodes.forEach((n, ni) => {
      if (covered.has(ni)) return;
      for (let k = 0; k < 4; k++) stakes.push(!underRect((n.cx + 1) * map.cellSize + Math.cos(k * 1.57 + 0.4) * 1.45, (n.cy + 1) * map.cellSize + Math.sin(k * 1.57 + 0.4) * 1.45));
    });
    const key = `${[...covered].sort((a, b) => a - b).join(',')}|${surfaceVersion}|${stakes.map(Number).join('')}`;
    if (key === oilKey) return;
    oilKey = key;
    for (const m of oilMeshes) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    oilMeshes.length = 0;
    const oil = new PartBuilder();
    const pools: THREE.BufferGeometry[] = [];
    map.resourceNodes.forEach((n, ni) => {
      if (covered.has(ni)) return;
      const x = (n.cx + 1) * map.cellSize;
      const z = (n.cy + 1) * map.cellSize;
      const seed = hash2(x, z) * 100;
      // mancha de solo encharcado (mais larga e irregular que a poça)
      oil.add(blobGeometry(1.55, 0.22, seed + 7), '#3a3328', { pos: [x, 0.032, z] });
      oil.add(blobGeometry(1.25, 0.18, seed + 3), '#2a241c', { pos: [x, 0.036, z] });
      // poça principal: contorno assimétrico, menisco na borda, fundo fora do centro e película fina em volta
      pools.push(oilPoolGeometry({ x, z, r: 0.95, h: 0.028, seed }, oilGround, segs));
      // pocinhas satélites, mais rasas
      for (let k = 0; k < 3; k++) {
        const a = seed * 1.7 + k * 2.1;
        const d = 1.15 + 0.2 * Math.sin(seed + k * 3.1);
        const r = 0.13 + 0.08 * Math.abs(Math.sin(a * 2.3));
        pools.push(oilPoolGeometry({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, r, h: 0.014, seed: seed + k * 11, thick: 0.6 }, oilGround, Math.max(16, segs >> 1)));
      }
      for (let k = 0; k < 4; k++) {
        const px = x + Math.cos(k * 1.57 + 0.4) * 1.45;
        const pz = z + Math.sin(k * 1.57 + 0.4) * 1.45;
        if (underRect(px, pz)) continue;
        oil.cyl(0.03, 0.03, 0.5, C.wood, [px, 0.25, pz], undefined, 5);
        oil.box(0.12, 0.06, 0.02, C.yellow, [px, 0.47, pz]);
      }
    });
    // jazidas de gemas (2.5.0): afloramento visível de longe, pela cor, antes de qualquer obra
    const nOil = map.resourceNodes.length;
    (map.gemNodes ?? []).forEach((n, gi) => {
      if (covered.has(nOil + gi)) return;
      const x = (n.cx + 1) * map.cellSize;
      const z = (n.cy + 1) * map.cellSize;
      gemOutcrop(oil, n.gem, x, z, hash2(x, z) * 100, underRect);
    });
    if (!oil.isEmpty) {
      const m = new THREE.Mesh(drapeOil(oil.build()), oilMat);
      m.receiveShadow = true;
      group.add(m);
      oilMeshes.push(m);
    }
    const slick = mergeOilPools(pools);
    if (slick) {
      const m = new THREE.Mesh(slick, slickMat);
      m.receiveShadow = true;
      group.add(m);
      oilMeshes.push(m);
    }
  };
  buildOil(new Set());
  disposables.push({ dispose: () => oilMeshes.forEach((m) => m.geometry.dispose()) });

  const upgrade = async (prepare?: (obj: THREE.Object3D) => Promise<unknown>): Promise<void> => {
    const loader = new GLTFLoader();
    const load = async (name: string, weather: number, sway = 0): Promise<{ geo: THREE.BufferGeometry; mat: THREE.Material; height: number } | null> => {
      try {
        const gltf = await loader.loadAsync(`${NATURE_URL}${name}.glb`);
        let found: THREE.Mesh | null = null;
        gltf.scene.traverse((o) => {
          if (!found && (o as THREE.Mesh).isMesh) found = o as THREE.Mesh;
        });
        if (!found) return null;
        const mesh = found as THREE.Mesh;
        mesh.updateWorldMatrix(true, false);
        const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
        geo.computeBoundingBox();
        const height = geo.boundingBox!.max.y - geo.boundingBox!.min.y;
        // arbustos balançam ao vento: amplitude relativa à altura do modelo (o topo anda ~4% dela)
        const mat = withFog((mesh.material as THREE.Material).clone(), { weather, sway: sway && height > 0 ? Math.round((sway / height) * 1e4) / 1e4 : 0 });
        // Ultra: sombreamento suave (copas e rochas sem facetas marcadas)
        if ('flatShading' in mat) (mat as THREE.MeshStandardMaterial).flatShading = !ultra;
        return { geo, mat, height };
      } catch {
        return null;
      }
    };
    // as rochas ficam nas formações procedurais (low poly da casa); do kit vêm só os arbustos
    const bushKit = (await Promise.all(BUSH_MODELS.map((n) => load(n, 0.4, 0.04)))).filter((x) => x !== null);
    if (bushKit.length === 0) return;
    const bushMesh = instanced(bushKit, bushes, 0.7, 0, true, FOLIAGE_TINT, track);
    if (prepare) await prepare(bushMesh).catch(() => undefined);
    decor.add(bushMesh);
    for (const t of tracks) {
      t.hidden.fill(0);
      t.mesh.castShadow = decorShadows && t.shadow;
    }
    refresh(true);
    for (const k of bushKit) disposables.push(k.geo, k.mat);
  };

  return {
    group,
    upgrade,
    water: water.mesh,
    waterParts: [water.mesh, ...water.parts],
    waterSeen: () => water.mesh.visible,
    reflect: (renderer, scene, camera) => water.reflect(renderer, scene, camera),
    update: water.update,
    reflection: water.reflection,
    waves: water.waves,
    setFoam: water.setFoam,
    clearUnder,
    markDepleted,
    repaint,
    sand: sandField,
    heightAt,
    levelRoads,
    setDecorDensity,
    get decorDensity() {
      return density;
    },
    setDecorShadows,
    cullDecor,
    get decorShadows() {
      return decorShadows;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/** Pseudoaleatório estável por posição (mesma variação a cada partida no mesmo mapa). */
/** Fator de raio orgânico (ondulações suaves de baixa frequência) no ângulo `a`. */
function blobK(a: number, wobble: number, seed: number): number {
  return 1 + wobble * (0.55 * Math.sin(a * 2 + seed) + 0.3 * Math.sin(a * 3 + seed * 1.7) + 0.15 * Math.sin(a * 5 + seed * 2.3));
}

/**
 * Mancha/poça de contorno orgânico, triangulada em leque a partir do centro (o contorno é
 * estrelado, então o leque nunca falha). Com `h > 0`, a borda sobe num quarto de círculo até o
 * topo plano (menisco do óleo espesso); com `h = 0` é uma mancha plana. Deitada no chão (y para cima).
 */
function blobGeometry(r: number, wobble: number, seed: number, h = 0, segments = 48): THREE.BufferGeometry {
  const rings = h > 0 ? 5 : 1;
  const bevel = Math.min(0.09, r * 0.3);
  const pos: number[] = [0, h, 0];
  const idx: number[] = [];
  for (let j = 0; j < rings; j++) {
    // j = 0: borda no chão; o último anel é a quina do topo
    const t = rings > 1 ? (j / (rings - 1)) * (Math.PI / 2) : 0;
    const inset = h > 0 ? bevel * (1 - Math.cos(t)) : 0;
    const y = h > 0 ? h * Math.sin(t) : 0;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const rr = r * blobK(a, wobble, seed) - inset;
      pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
    }
  }
  const ring = (j: number, i: number) => 1 + j * segments + (i % segments);
  for (let j = 0; j < rings - 1; j++)
    for (let i = 0; i < segments; i++) idx.push(ring(j, i), ring(j + 1, i), ring(j, i + 1), ring(j, i + 1), ring(j + 1, i), ring(j + 1, i + 1));
  for (let i = 0; i < segments; i++) idx.push(0, ring(rings - 1, i + 1), ring(rings - 1, i));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Afloramento de uma jazida de gemas (2.5.0, `docs/DIAMANTES_E_JADE.md`). Chaminé de kimberlito: mancha circular de
 * rocha azul-escura com cascalho claro em volta, blocos facetados e brilhos azul-gelo; estacas de prospecção com
 * bandeirola azul. Veio de jade: lajes cinza-esverdeadas com blocos verdes expostos; bandeirolas verdes.
 */
function gemOutcrop(b: PartBuilder, gem: 'diamond' | 'jade', x: number, z: number, seed: number, under: (x: number, z: number) => boolean): void {
  const rnd = (k: number) => Math.abs(Math.sin(seed * 12.9898 + k * 78.233)) % 1;
  if (gem === 'diamond') {
    b.add(blobGeometry(1.5, 0.12, seed + 5), '#878072', { pos: [x, 0.03, z] });
    b.add(blobGeometry(1.15, 0.1, seed + 9), '#3f4855', { pos: [x, 0.036, z] });
    for (let k = 0; k < 6; k++) {
      const a = seed + k * 1.05;
      const d = 0.25 + rnd(k) * 0.75;
      const s = 0.1 + rnd(k + 7) * 0.12;
      b.add(new THREE.IcosahedronGeometry(s, 0), k % 2 ? '#4b5665' : '#56657a', { pos: [x + Math.cos(a) * d, s * 0.35, z + Math.sin(a) * d], scale: [1.25, 0.75, 1], rot: [0, a, 0] });
    }
    for (let k = 0; k < 4; k++) {
      const a = seed * 0.7 + k * 1.6;
      const d = 0.2 + rnd(k + 20) * 0.6;
      b.add(new THREE.OctahedronGeometry(0.045, 0), '#dff4fb', { pos: [x + Math.cos(a) * d, 0.07, z + Math.sin(a) * d], scale: [1, 1.3, 1] });
    }
  } else {
    b.add(blobGeometry(1.45, 0.2, seed + 5), '#6c7562', { pos: [x, 0.03, z] });
    b.add(blobGeometry(0.95, 0.25, seed + 13), '#4e7a63', { pos: [x, 0.035, z] });
    for (let k = 0; k < 3; k++) {
      const a = seed + k * 1.3;
      const d = 0.15 + rnd(k) * 0.8;
      const s = 0.16 + rnd(k + 3) * 0.16;
      b.add(new THREE.IcosahedronGeometry(s, 0), '#7f7d6b', { pos: [x + Math.cos(a) * d, s * 0.3, z + Math.sin(a) * d], scale: [1.4, 0.6, 1.1], rot: [0, a, 0] });
    }
    for (let k = 0; k < 6; k++) {
      const a = seed * 0.9 + k * 1.05;
      const d = 0.1 + rnd(k + 11) * 0.75;
      const s = 0.16 + rnd(k + 15) * 0.14;
      b.add(new THREE.IcosahedronGeometry(s, 0), k % 2 ? '#4f9a78' : '#79c4a0', { pos: [x + Math.cos(a) * d, s * 0.5, z + Math.sin(a) * d], scale: [1.2, 0.85, 1], rot: [0, a, 0] });
    }
  }
  const flag = gem === 'diamond' ? '#bfe6f2' : '#3fbf98';
  for (let k = 0; k < 3; k++) {
    const px = x + Math.cos(k * 2.09 + 0.9) * 1.5;
    const pz = z + Math.sin(k * 2.09 + 0.9) * 1.5;
    if (under(px, pz)) continue;
    b.cyl(0.03, 0.03, 0.5, C.wood, [px, 0.25, pz], undefined, 5);
    b.box(0.12, 0.07, 0.02, flag, [px + 0.06, 0.45, pz]);
  }
}

function hash2(x: number, z: number): number {
  const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * Variação natural por instância: folhagens menos saturadas e com tons diferentes (verde-oliva,
 * seco, escuro), rochas com brilho variável. Evita a cara de "brinquedo" de cópias idênticas.
 */
const FOLIAGE_TINT = (h: number, out: THREE.Color): THREE.Color => {
  const b = 0.7 + h * 0.3;
  const dry = Math.max(0, h - 0.75) * 1.2;
  return out.setRGB(b * (0.82 + dry), b * 0.9, b * (0.7 - dry * 0.3));
};

/** Distribui instâncias de uma família de modelos entre variantes, normalizadas pela altura. */
function instanced(
  kit: { geo: THREE.BufferGeometry; mat: THREE.Material; height: number }[],
  items: { x: number; z: number; s: number; r: number; v: number }[],
  targetHeight: number,
  y: number,
  shadows = true,
  tint?: (h: number, out: THREE.Color) => THREE.Color,
  track?: (mesh: THREE.InstancedMesh, items: readonly { x: number; z: number }[]) => void,
): THREE.Group {
  const g = new THREE.Group();
  kit.forEach((k, idx) => {
    const mine = items.filter((it) => Math.floor(it.v * kit.length) === idx);
    if (!mine.length) return;
    const im = new THREE.InstancedMesh(k.geo, k.mat, mine.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const color = new THREE.Color();
    mine.forEach((it, i) => {
      const sc = (targetHeight / k.height) * it.s;
      q.setFromAxisAngle(up, it.r);
      m.compose(new THREE.Vector3(it.x, y, it.z), q, new THREE.Vector3(sc, sc, sc));
      im.setMatrixAt(i, m);
      if (tint) im.setColorAt(i, tint(hash2(it.x, it.z), color));
    });
    im.castShadow = shadows;
    im.receiveShadow = true;
    g.add(im);
    track?.(im, mine);
  });
  return g;
}

