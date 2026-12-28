import * as THREE from 'three';
import { factionColor, factionColorId } from '../factions.ts';

/**
 * Névoa de guerra: textura (1 texel por célula) amostrada pela posição de mundo de cada
 * fragmento. 0 = inexplorado, ~0.45 = explorado fora de visão, 1 = visível.
 */
export const fogUniforms = {
  uFogMap: { value: null as THREE.Texture | null },
  uFogSize: { value: new THREE.Vector2(1, 1) },
};

/** Desgaste triplanar (sujeira, escorridos) aplicado aos modelos, sem precisar de UV. */
export const weatherUniforms = {
  uGrime: { value: null as THREE.Texture | null },
  uGrimeScale: { value: 0.32 },
  uPanes: { value: null as THREE.Texture | null },
};

/**
 * Sombras de nuvens (Ultra+): textura de manchas macias deslocada pelo vento sobre o mapa. Só a
 * luz direta (sol e clarões) é atenuada — a luz do céu continua, como numa tarde parcialmente
 * nublada. `uCloudStrength` 0 desliga sem recompilar.
 */
/** Vento da vegetação: tempo (s) atualizado a cada quadro pela cena ativa. */
export const windUniforms = {
  uWindTime: { value: 0 },
};

export const cloudUniforms = {
  uCloudMap: { value: null as THREE.Texture | null },
  uCloudOffset: { value: new THREE.Vector2() },
  uCloudStrength: { value: 0 },
};

/**
 * Clima e hora do dia (`WeatherSystem`), em todos os materiais do mapa:
 * - `uSnow`: neve acumulada nas faces voltadas para cima (0 = nada, 1 = tudo branco);
 * - `uWet`: chão e telhados molhados na chuva (mais escuros e mais brilhantes);
 * - `uNight`: janelas acesas à noite (só nos vidros com caixilhos).
 * Com os três em 0 o custo é um ramo uniforme.
 */
export const climateUniforms = {
  uSnow: { value: 0 },
  /** Ruído das placas de neve (`snowTexture`, posto pelo `Weather`). */
  uSnowMap: { value: null as THREE.Texture | null },
  uWet: { value: 0 },
  uNight: { value: 0 },
  /** Combate à vista (27/12): quase todas as janelas se apagam. */
  uAlarm: { value: 0 },
};

let cloudShadows = false;
/** Liga as sombras de nuvens nos materiais criados a partir de agora (definido no início da partida). */
export function setCloudShadows(on: boolean): void {
  cloudShadows = on;
}

/** Escala da textura de nuvens no mundo (uma repetição a cada ~220 unidades). */
const CLOUD_SCALE = 0.0045;

/**
 * Tom da Grande Guerra (23/12): 0 no jogo normal (nada muda), 1 na época. Tira cor e um pouco de luz de tudo o que passa
 * pela correção única (chão, água, árvores, prédios, tropas e céu), sem chegar ao preto e branco. Fogo e tiros têm
 * material próprio e ficam vivos.
 */
export const epochUniforms = { uEpoch: { value: 0 } };
const EPOCH_GRADE = { keep: 0.42, dim: 0.95, warm: [1.025, 1.0, 0.95] as const };

/**
 * Correção de cor única (aplicada em céu, terreno, vegetação e modelos, depois do tone mapping):
 * saturação levemente contida, sombras um pouco frias e luzes um pouco quentes. É o que faz
 * peças de origens diferentes parecerem pertencer à mesma foto. Custo: poucas instruções por pixel.
 * `weight`: quanto o tom da época pesa no material (a cor da nação pesa pouco, para continuar legível).
 */
export const gradeGlsl = (weight = 1): string => /* glsl */ `
  {
    vec3 gc = gl_FragColor.rgb;
    float gl = dot(gc, vec3(0.2126, 0.7152, 0.0722));
    gc = mix(vec3(gl), gc, 0.93);
    gc += vec3(-0.006, 0.0, 0.01) * (1.0 - gl) + vec3(0.02, 0.01, -0.012) * gl;
    if (uEpoch > 0.0) {
      vec3 eg = mix(vec3(dot(gc, vec3(0.2126, 0.7152, 0.0722))), gc, ${EPOCH_GRADE.keep.toFixed(2)}) * vec3(${EPOCH_GRADE.warm.map((v) => (v * EPOCH_GRADE.dim).toFixed(3)).join(', ')});
      gc = mix(gc, eg, uEpoch * ${weight.toFixed(2)});
    }
    gl_FragColor.rgb = gc;
  }`;

/**
 * Névoa de guerra aplicada à cor final (requer uFogMap, uFogSize e vFogXZ): inexplorado quase
 * preto, explorado fora de visão dessaturado e escuro, visível com cor plena.
 */
export const FOG_GLSL = /* glsl */ `
  {
    float fogV = texture2D(uFogMap, vFogXZ / uFogSize).r;
    vec3 fogFull = gl_FragColor.rgb;
    vec3 fogGray = vec3(dot(fogFull, vec3(0.299, 0.587, 0.114)));
    vec3 fogSeen = mix(fogGray, fogFull, 0.45) * 0.5;
    vec3 fogHidden = fogGray * 0.12;
    gl_FragColor.rgb = fogV < 0.45
      ? mix(fogHidden, fogSeen, smoothstep(0.0, 0.45, fogV))
      : mix(fogSeen, fogFull, smoothstep(0.45, 1.0, fogV));
  }`;

/** Luz de contorno: o céu "abraça" as bordas dos modelos e separa a silhueta do chão. */
const RIM = new THREE.Color('#9fb6cc');

interface EnhanceOpts {
  /** Intensidade do desgaste (0 = desligado). */
  weather?: number;
  /** Juntas de painéis no desgaste (paredes e chapas; não em vegetação/rochas). */
  seams?: boolean;
  /** Vidros com caixilhos (grade de janelas em vez de desgaste). */
  panes?: boolean;
  /**
   * Balanço ao vento (folhas e arbustos): deslocamento por unidade de altura do modelo. Cada
   * instância tem sua fase (pela posição), e a base fica parada. 0 = sem vento.
   */
  sway?: number;
  /** Lama na parte de baixo do modelo (rodas, esteiras, base das paredes). Os navios (03/11) não têm: padrão true. */
  mud?: boolean;
  /** Altura (no modelo) até onde a lama sobe; padrão 0,6. Nos soldados, só as botas (14/12). */
  mudHeight?: number;
  /** Quanto a lama cobre a cor (padrão 0,38). */
  mudAmount?: number;
  /**
   * Tom sóbrio das construções (19/12, `BUILDING_GRADE`): tira parte da saturação das cores pintadas, baixa os brancos
   * para pedra e concreto e esquenta um pouco o cinza. As cores continuam as mesmas (mesmo tijolo, mesmo telhado), só
   * menos "plástico". A cor da nação e os vidros não passam por aqui.
   */
  grade?: boolean;
  /** Peso do tom da Grande Guerra (padrão 1, ou 0,3 com `grade`; a cor da nação usa 0,3). */
  epoch?: number;
  /** Força da luz de contorno (padrão 0,16; as construções usam menos). */
  rim?: number;
  /** Com `grade`: escurece a base pela altura (construções; padrão sim). As tropas não usam (a altura é do soldado). */
  gradeBase?: boolean;
}

/**
 * Tom sóbrio (19/12): saturação que fica (cor sóbria e cor viva), quanto os brancos descem, a mistura para o cinza
 * quente e o peso da base (quanto escurece no pé da parede e até que altura). Pedra calcária e concreto em vez de branco
 * de maquete; tijolo, telha e cúpula de cobre em vez de vermelho e verde de brinquedo.
 */
const BUILDING_GRADE = { satMuted: 0.84, satVivid: 0.64, whiteDrop: 0.2, warm: [1.025, 1.0, 0.95] as const, baseShade: 0.86, baseHeight: 2.4 };

/**
 * Injeta no shader padrão do three.js a névoa de guerra (sempre) e, opcionalmente, o desgaste
 * triplanar em espaço do objeto: concreto manchado, metal com escorridos e sujeira acumulada.
 */
export function withFog<T extends THREE.Material>(material: T, opts: EnhanceOpts = {}): T {
  const weather = opts.weather ?? 0;
  const panes = opts.panes ?? false;
  const ch = opts.seams ? 'g' : 'r';
  const sway = opts.sway ?? 0;
  const clouds = cloudShadows;
  // prédios e soldados já têm o tom sóbrio (`grade`): quase não perdem cor, para a casa não parecer foto em preto e branco
  const epochWeight = opts.epoch ?? (opts.grade ? 0.3 : 1);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFogMap = fogUniforms.uFogMap;
    if (sway) shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uFogSize = fogUniforms.uFogSize;
    shader.uniforms.uSnow = climateUniforms.uSnow;
    shader.uniforms.uSnowMap = climateUniforms.uSnowMap;
    shader.uniforms.uWet = climateUniforms.uWet;
    shader.uniforms.uNight = climateUniforms.uNight;
    shader.uniforms.uAlarm = climateUniforms.uAlarm;
    shader.uniforms.uEpoch = epochUniforms.uEpoch;
    if (clouds) {
      shader.uniforms.uCloudMap = cloudUniforms.uCloudMap;
      shader.uniforms.uCloudOffset = cloudUniforms.uCloudOffset;
      shader.uniforms.uCloudStrength = cloudUniforms.uCloudStrength;
    }
    let vs = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFogXZ;' + (weather || panes ? '\nvarying vec3 vObjPos;\nvarying vec3 vObjNormal;\n#ifdef OBJ_WORLD\n#ifdef USE_BATCHING\nvec4 aPartX, aPartY, aPartZ;\n#else\nattribute vec4 aPartX;\nattribute vec4 aPartY;\nattribute vec4 aPartZ;\n#endif\n#endif' : ''))
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 fogWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fogWp = instanceMatrix * fogWp;
        #endif
        fogWp = modelMatrix * fogWp;
        vFogXZ = fogWp.xz;`,
      );
    if (weather || panes)
      vs = vs.replace(
        '#include <begin_vertex>',
        // peça de um modelo desenhada em lote dentro dele (soldados articulados): a posição "do objeto" é a do
        // modelo inteiro, para a lama ficar nos pés e não na peça toda
        '#include <begin_vertex>\nvObjPos = position;\nvObjNormal = normal;\n#ifdef OBJ_WORLD\nvec4 oP = vec4(position, 1.0);\nvObjPos = vec3(dot(aPartX, oP), dot(aPartY, oP), dot(aPartZ, oP));\nvObjNormal = vec3(dot(aPartX.xyz, normal), dot(aPartY.xyz, normal), dot(aPartZ.xyz, normal));\n#elif defined(OBJ_INSTANCED) && defined(USE_INSTANCING)\nvObjPos = (instanceMatrix * vec4(position, 1.0)).xyz;\nvObjNormal = mat3(instanceMatrix) * normal;\n#endif',
      );
    if (sway)
      vs = vs.replace('#include <common>', '#include <common>\nuniform float uWindTime;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          // vento: a árvore inteira (tronco e copa juntos) dobra devagar, mais no alto e nada na base (curva, não
          // inclinação reta), em ondas lentas e suaves que mudam de fase de uma árvore para outra; um sopro ainda mais
          // lento varia a força. Sem tremor rápido: o balanço é macio e só levemente perceptível.
          vec3 wBase = vec3(0.0);
          #ifdef USE_INSTANCING
            wBase = instanceMatrix[3].xyz;
          #endif
          float wY = max(position.y, 0.0);
          float wH = wY * sqrt(wY) * ${(sway * 0.75).toFixed(4)};
          float wPh = dot(wBase.xz, vec2(0.37, 0.53));
          float wT = uWindTime;
          float gust = 0.7 + 0.3 * sin(wT * 0.23 + wPh * 0.15);
          transformed.x += (sin(wT * 0.9 + wPh) * 0.75 + sin(wT * 1.45 + wPh * 1.3) * 0.25) * wH * gust;
          transformed.z += (sin(wT * 0.7 + wPh * 1.3 + 1.7) * 0.45 + sin(wT * 1.2 + wPh * 0.7) * 0.15) * wH * gust;
        }`,
      );
    shader.vertexShader = vs;
    let fs = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform sampler2D uFogMap;\nuniform vec2 uFogSize;\nvarying vec2 vFogXZ;\nuniform float uSnow;\nuniform sampler2D uSnowMap;\nuniform float uWet;\nuniform float uNight;\nuniform float uAlarm;\nuniform float uEpoch;' +
        (weather ? '\nuniform sampler2D uGrime;\nuniform float uGrimeScale;\nuniform vec3 uRimColor;\nvarying vec3 vObjPos;\nvarying vec3 vObjNormal;\nfloat vGrimeV = 1.0;' : '') +
        (panes ? '\nuniform sampler2D uPanes;\nvarying vec3 vObjPos;\nvarying vec3 vObjNormal;' : '') +
        (clouds ? '\nuniform sampler2D uCloudMap;\nuniform vec2 uCloudOffset;\nuniform float uCloudStrength;' : ''),
    );
    if (clouds)
      fs = fs.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        // força 0 (KGPS: nuvens desligadas) pula a leitura da textura: ramo uniforme, sem custo
        if (uCloudStrength > 0.0) {
          float cloudS = texture2D(uCloudMap, vFogXZ * ${CLOUD_SCALE} + uCloudOffset).r;
          float cloudLit = 1.0 - uCloudStrength * cloudS;
          reflectedLight.directDiffuse *= cloudLit;
          reflectedLight.directSpecular *= cloudLit;
        }`,
      );
    if (panes) {
      shader.uniforms.uPanes = weatherUniforms.uPanes;
      fs = fs.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 pw = pow(abs(normalize(vObjNormal)), vec3(4.0));
        pw /= (pw.x + pw.y + pw.z + 1e-5);
        vec3 pp = vObjPos * 1.6;
        vec3 pane = texture2D(uPanes, pp.zy).rgb * pw.x + texture2D(uPanes, pp.xz).rgb * pw.y + texture2D(uPanes, pp.xy).rgb * pw.z;
        diffuseColor.rgb *= pane * 1.4;`,
      ).replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uNight > 0.0) {
          // à noite, parte das janelas acende (luz quente), escolhidas por vidraça
          vec3 cellP = floor(vObjPos * 1.6 * 4.0);
          float lit = step(0.45 + 0.45 * uAlarm, fract(sin(dot(cellP, vec3(12.99, 78.23, 37.71))) * 43758.55));
          float paneL = dot(pane, vec3(0.333));
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.38) * uNight * lit * smoothstep(0.45, 0.8, paneL) * 1.6;
        }`,
      );
    }
    if (weather) {
      shader.uniforms.uGrime = weatherUniforms.uGrime;
      shader.uniforms.uGrimeScale = weatherUniforms.uGrimeScale;
      shader.uniforms.uRimColor = { value: RIM };
      fs = fs
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          ${
            opts.grade
              ? `{
            vec3 gc = diffuseColor.rgb;
            float gl = dot(gc, vec3(0.299, 0.587, 0.114));
            // a cor viva (amarelo de ônibus, laranja, verde-água) perde mais saturação que a já sóbria (cinza, pedra)
            float gMax = max(gc.r, max(gc.g, gc.b));
            float gSat = (gMax - min(gc.r, min(gc.g, gc.b))) / max(gMax, 1e-3);
            gc = mix(vec3(gl), gc, mix(${BUILDING_GRADE.satMuted.toFixed(3)}, ${BUILDING_GRADE.satVivid.toFixed(3)}, smoothstep(0.35, 0.9, gSat)));
            gc *= 1.0 - ${BUILDING_GRADE.whiteDrop.toFixed(3)} * smoothstep(0.5, 0.95, gl);
            gc *= vec3(${BUILDING_GRADE.warm.map((v) => v.toFixed(3)).join(', ')});
            // peso: a base da parede um pouco mais escura que o alto (luz rebatida do chão, anos de chuva e poeira)
            ${opts.gradeBase === false ? '' : `gc *= mix(${BUILDING_GRADE.baseShade.toFixed(3)}, 1.0, smoothstep(0.0, ${BUILDING_GRADE.baseHeight.toFixed(2)}, vObjPos.y));`}
            diffuseColor.rgb = gc;
          }`
              : ''
          }
          vec3 tw = pow(abs(normalize(vObjNormal)), vec3(4.0));
          tw /= (tw.x + tw.y + tw.z + 1e-5);
          vec3 gp = vObjPos * uGrimeScale;
          float grime = texture2D(uGrime, gp.zy).${ch} * tw.x + texture2D(uGrime, gp.xz).${ch} * tw.y + texture2D(uGrime, gp.xy).${ch} * tw.z;
          grime = smoothstep(0.15, 1.0, grime);
          vGrimeV = grime;
          // poeira e lama acumuladas na parte de baixo (rodas, esteiras, base das paredes)
          float nearGround = 1.0 - smoothstep(0.0, ${(opts.mudHeight ?? 0.6).toFixed(3)}, vObjPos.y);
          diffuseColor.rgb *= mix(1.0, grime, ${weather.toFixed(2)});
          ${
            opts.grade && opts.gradeBase !== false
              ? `// Grande Guerra: parede envelhecida, com manchas de sépia onde o desgaste é maior (fumaça de carvão, chuva)
          if (uEpoch > 0.0) diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.8, 0.66, 0.48), vec3(1.05, 1.0, 0.92), grime), uEpoch);`
              : ''
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.3, 0.22), nearGround * ${opts.mud === false ? '0.0' : (opts.mudAmount ?? 0.38).toFixed(2)});`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += uRimColor * rimF * ${(opts.rim ?? 0.16).toFixed(3)} * (0.35 + 0.65 * diffuseColor.rgb);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + (1.0 - vGrimeV) * 0.45, 0.05, 1.0);`,
        );
    }
    // chuva: tudo um pouco mais escuro e liso (brilho de molhado); neve: faces para cima ficam brancas, com falhas
    fs = fs
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (uWet > 0.0) diffuseColor.rgb *= 1.0 - 0.3 * uWet;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // molhado: superfície lisa e brilhante (reflete o céu), como telhado e asfalto depois da chuva
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.32, uWet);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uSnow > 0.0) {
          vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          // placas de borda irregular e macia, com pó ralo em volta (28/12; antes, manchas translúcidas)
          vec2 sn = texture2D(uSnowMap, vFogXZ * 0.021).rg;
          float grain = texture2D(uSnowMap, vFogXZ * 0.17).g;
          float edge = sn.r * 0.82 + sn.g * 0.1 + grain * 0.08;
          float lie = uSnow * 1.18 - edge;
          float up = smoothstep(0.55, 0.82, dot(normal, upV));
          float snowK = smoothstep(-0.03, 0.12, lie) * up;
          float dust = smoothstep(-0.24, 0.02, lie) * up * (0.16 + 0.12 * grain);
          // branco na luz, azulado nas baixadas da placa; a beirada tem uma sombra fina, que dá espessura
          vec3 snowC = mix(vec3(0.7, 0.77, 0.88), vec3(0.93, 0.95, 0.98), clamp(0.35 + lie * 2.2 + (grain - 0.5) * 0.35, 0.0, 1.0));
          diffuseColor.rgb *= 1.0 - 0.14 * smoothstep(-0.1, 0.0, lie) * (1.0 - snowK) * up;
          diffuseColor.rgb = mix(diffuseColor.rgb, snowC, max(snowK * 0.96, dust));
          roughnessFactor = mix(roughnessFactor, 0.78, snowK);
        }`,
      );
    shader.fragmentShader = fs.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
        ${gradeGlsl(epochWeight)}
        ${FOG_GLSL}`,
    );
  };
  material.customProgramCacheKey = () => `nc-fog-v10-w${weather}-p${panes ? 1 : 0}-${ch}-c${clouds ? 1 : 0}-s${sway}-m${opts.mud === false ? 0 : 1}-h${opts.mudHeight ?? 0.6}-a${opts.mudAmount ?? 0.38}-g${opts.grade ? 1 : 0}${opts.gradeBase === false ? 'n' : ''}-r${opts.rim ?? 0.16}-e${epochWeight}`;
  return material;
}

const cache = new Map<string, THREE.Material>();

function cached<T extends THREE.Material>(key: string, make: () => T, opts: EnhanceOpts = {}): T {
  let m = cache.get(key) as T | undefined;
  if (!m) {
    m = withFog(make(), opts);
    cache.set(key, m);
  }
  return m;
}

/** Corpo dos modelos: cores de vértice com desgaste (concreto manchado, metal sujo). */
// 14/12: o corpo dos edifícios também lê `aSurf` (o Centro de Comando separa concreto, aço pintado e metal); sem o
// atributo, nada muda
export const bodyMaterial = () =>
  withSurf(cached('body', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.12, envMapIntensity: 0.7 }), { weather: 0.9, seams: true }));

/**
 * Corpo das construções na Guerra Fria (19/12): separado do corpo das tropas e veículos. Fosco (concreto, reboco,
 * tijolo e telha não brilham como plástico), quase sem metal, pouco reflexo do céu, contorno discreto e o tom sóbrio
 * (`grade`). Os lotes do zoneamento usam o mesmo.
 */
export const buildingBodyMaterial = () =>
  withSurf(
    cached('building-body', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.04, envMapIntensity: 0.55 }), {
      weather: 0.9,
      seams: true,
      grade: true,
      rim: 0.07,
    }),
  );

/**
 * Material por vértice (14/12): `aSurf` (gravado por `finishSoldierPart`/`finishPart`) desvia a aspereza e o metal de
 * cada superfície (tecido, borracha, metal das armas; costado, convés e obras vivas dos navios); sem o atributo, fica
 * como era.
 */
export function withSurf<T extends THREE.Material>(m: T): T {
  if (m.userData.surf) return m;
  m.userData.surf = true;
  const fogCompile = m.onBeforeCompile.bind(m);
  const fogKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    fogCompile(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aSurf;\nvarying vec2 vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSurf;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + vSurf.x, 0.08, 1.0);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = clamp(metalnessFactor + vSurf.y, 0.0, 1.0);');
  };
  m.customProgramCacheKey = () => fogKey() + '-surf1';
  return m;
}

/**
 * Camuflagem dos uniformes (19/12, soldado-piloto): estampa de manchas em três tons tirados da própria cor do tecido
 * (marrom, escuro e claro), então a mesma estampa vira floresta no verde e deserto na areia. Só nas peças com `aCamo`
 * (gravado por `finishSoldierPart`); sem o atributo, nada muda. A estampa usa a posição da própria peça (antes da
 * instância), então acompanha o braço e a perna na animação sem escorregar. Bordas suavizadas pela derivada (sem serrilhado).
 * Veículos (19/12, tanque-piloto): o valor de `aCamo` é a escala da estampa (1 na farda, ~0,1 no tanque) e o tom claro
 * pesa `vehicleLight` nas manchas grandes.
 * Grande Guerra (23/12, FT-17): `aCamo` ≥ 1,5 troca a estampa pela pintura à mão de 1917: ondas largas em pé, areia e
 * verde-acinzentado, com um pouco de marrom, de borda seca.
 * Trajes dos atiradores (25/12, `epochCloth.ts`): `aCamo` = -1 (`PAINTED`) é a lona pintada de 1914 e -2 (`SWAMP`), a
 * estampa Sumpfmuster 43 de 1939, as duas com trama e vincos em relevo.
 */
const CAMO = { scale: 30, brown: [0.66, 0.58, 0.47] as const, deep: 0.46, light: [1.24, 1.2, 1.06] as const, vehicleLight: 0.5 };
function withCamo<T extends THREE.Material>(m: T): T {
  if (m.userData.camo) return m;
  m.userData.camo = true;
  const prev = m.onBeforeCompile.bind(m);
  const prevKey = m.customProgramCacheKey.bind(m);
  const v3 = (a: readonly number[]) => `vec3(${a.map((x) => x.toFixed(3)).join(', ')})`;
  m.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCamo;\nvarying float vCamo;\nvarying vec3 vCamoP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCamo = aCamo;\nvCamoP = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vCamo;
        varying vec3 vCamoP;
        float camoH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float camoN(vec3 x) {
          vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(camoH(i), camoH(i + vec3(1, 0, 0)), f.x), mix(camoH(i + vec3(0, 1, 0)), camoH(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(camoH(i + vec3(0, 0, 1)), camoH(i + vec3(1, 0, 1)), f.x), mix(camoH(i + vec3(0, 1, 1)), camoH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }
        // a mesma malha de ruído sem suavizar: contornos de quina, como manchas recortadas
        float camoL(vec3 x) {
          vec3 i = floor(x); vec3 f = fract(x);
          return mix(mix(mix(camoH(i), camoH(i + vec3(1, 0, 0)), f.x), mix(camoH(i + vec3(0, 1, 0)), camoH(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(camoH(i + vec3(0, 0, 1)), camoH(i + vec3(1, 0, 1)), f.x), mix(camoH(i + vec3(0, 1, 1)), camoH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }
        // altura do pano: dobras compridas e macias, com uma vinca mais marcada aqui e ali
        float clothH(vec3 p) {
          vec3 q = vec3(p.x * 0.8 + p.z * 0.6, p.y, p.z * 0.8 - p.x * 0.6);
          q.y += (camoN(q * 14.0 + 3.0) - 0.5) * 0.05;
          float a = camoN(q * vec3(27.0, 11.0, 27.0));
          float b = camoN(q * vec3(21.0, 46.0, 21.0) + 17.0);
          float c = 1.0 - abs(2.0 * a - 1.0);
          return a * 0.5 + b * 0.38 + (1.0 - c * c * c) * 0.12;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 clothG = vec3(0.0);
        if (vCamo < -0.5) {
          // trajes dos atiradores da Grande Guerra; o detalhe fino some com a distância (derivada), sem cintilar
          vec3 tc = diffuseColor.rgb;
          if (vCamo < -1.5) {
            // Sumpfmuster 43 (1939): fundo bege, verde de borda esfumada, manchas marrons de quina viva e o "chuvisco"
            // de riscos em pé; o resto do valor (vCamo + 2) desloca o desenho de uma peça para a outra
            vec3 mp = vCamoP + vec3(0.37, 0.61, 0.23) * (vCamo + 2.0) * 9.0;
            vec3 mq = vec3(mp.x * 0.8 + mp.z * 0.6, mp.y + mp.x * 0.3 - mp.z * 0.2, mp.z * 0.8 - mp.x * 0.6);
            float ma = camoL(mq * vec3(15.0, 23.0, 15.0)) * 0.72 + camoL(mq * vec3(31.0, 47.0, 31.0) + 5.0) * 0.28;
            float mb = camoL(mq * vec3(17.0, 27.0, 17.0) + 43.0);
            tc = mix(tc, tc * vec3(0.5, 0.64, 0.44), smoothstep(0.41, 0.55, ma));
            float mw = 0.7 * fwidth(mb) + 0.004;
            tc = mix(tc, diffuseColor.rgb * vec3(0.47, 0.36, 0.38), smoothstep(0.68 - mw, 0.68 + mw, mb));
            // o risco corre em pé; em volta do corpo conta-se pela direção que atravessa a face
            vec3 gn = abs(normalize(cross(dFdx(vCamoP), dFdy(vCamoP)) + 1e-9));
            vec2 rq = vec2((gn.x > gn.z ? mp.z : mp.x) * 300.0, mp.y * 24.0);
            rq.y += camoH(vec3(floor(rq.x), 3.0, 1.0)) * 7.0;
            float rf = (1.0 - smoothstep(0.5, 1.5, length(fwidth(vCamoP)) * 300.0)) * smoothstep(0.92, 0.7, gn.y);
            float rl = step(0.7, camoH(vec3(floor(rq), 5.0))) * smoothstep(0.0, 0.25, fract(rq.y)) * smoothstep(1.0, 0.55, fract(rq.y));
            rl *= smoothstep(0.5, 0.25, abs(fract(rq.x) - 0.5));
            tc *= 1.0 - 0.5 * rl * rf;
          } else {
            // lona pintada à mão (1914): demãos largas de borda macia e tinta salpicada
            vec3 tr = vec3(vCamoP.x * 0.8 + vCamoP.z * 0.6, vCamoP.y + vCamoP.x * 0.35, vCamoP.z * 0.8 - vCamoP.x * 0.6);
            vec3 tq = tr * vec3(13.0, 8.0, 13.0);
            tq += (vec3(camoN(tr * 24.0 + 5.0), camoN(tr * 24.0 + 19.0), camoN(tr * 24.0 + 37.0)) - 0.5) * 1.1;
            float ta = camoN(tq) * 0.7 + camoN(tq * 2.7 + 3.0) * 0.3;
            float tb = camoN(tq * 1.4 + 31.0) * 0.65 + camoN(tq * 3.1 + 7.0) * 0.35;
            tc *= mix(vec3(1.0), vec3(0.66, 0.76, 0.66), smoothstep(0.42, 0.72, ta));
            tc *= mix(vec3(1.0), vec3(0.86, 0.7, 0.54), smoothstep(0.5, 0.76, tb) * 0.8);
            tc *= mix(vec3(1.0), vec3(1.16, 1.12, 1.03), smoothstep(0.42, 0.2, ta));
            // salpicos: gotas miúdas e desiguais, mais juntas onde a demão é escura
            vec3 sq = tr * 330.0;
            float sf = 1.0 - smoothstep(0.5, 1.7, length(fwidth(sq)));
            float sp = camoN(sq) * 0.55 + camoN(tr * 140.0 + 9.0) * 0.45;
            tc *= 1.0 - 0.34 * sf * smoothstep(0.56, 0.8, sp + 0.14 * ta);
          }
          // ondas do pano: a altura e a inclinação dela (três amostras a mais), usadas também no relevo
          float ck = 1.0 - smoothstep(0.02, 0.07, length(fwidth(vCamoP)));
          float ch = clothH(vCamoP);
          clothG = (vec3(clothH(vCamoP + vec3(0.004, 0.0, 0.0)), clothH(vCamoP + vec3(0.0, 0.004, 0.0)), clothH(vCamoP + vec3(0.0, 0.0, 0.004))) - ch) * (0.0125 * ck / 0.004);
          tc *= mix(1.0, 0.78 + 0.4 * ch, ck);
          // trama: fios cruzados
          vec3 wq = vCamoP * 620.0;
          float wf = 1.0 - smoothstep(0.6, 2.0, length(fwidth(wq)));
          tc *= 1.0 + 0.16 * wf * (sin(wq.x) + sin(wq.y) + sin(wq.z)) * 0.3333;
          diffuseColor.rgb = tc;
        } else if (vCamo > 1.5) {
          vec3 hp = vCamoP * vec3(4.3, 1.7, 4.3);
          hp += (vec3(camoN(vCamoP * 5.0 + 7.0), 0.5, camoN(vCamoP * 5.0 + 41.0)) - 0.5) * 1.1;
          float ha = camoN(hp + 2.0);
          float hb = camoN(hp * 1.15 + 23.0);
          // parte de verde: 2 = meio a meio; o que passa disso baixa o corte
          float hk = 0.47 - (vCamo - 2.0) * 0.5;
          float hw = 0.7 * (fwidth(ha) + fwidth(hb)) + 0.002;
          float hg = smoothstep(hk - hw, hk + hw, ha);
          float hm = smoothstep(0.7 - hw, 0.7 + hw, hb) * (1.0 - hg);
          diffuseColor.rgb *= mix(mix(vec3(1.0), vec3(0.52, 0.44, 0.44), hm), vec3(0.29, 0.47, 0.76), hg);
        } else if (vCamo > 0.001) {
          // domínio torcido: manchas de contorno orgânico (não bolhas redondas), um pouco esticadas na vertical; o valor
          // de aCamo é a escala (1 na farda; menor no veículo, manchas maiores)
          vec3 cq = vCamoP * vec3(${CAMO.scale.toFixed(1)}, ${(CAMO.scale * 0.72).toFixed(1)}, ${CAMO.scale.toFixed(1)}) * vCamo;
          cq += (vec3(camoN(cq * 0.55 + 3.0), camoN(cq * 0.55 + 17.0), camoN(cq * 0.55 + 29.0)) - 0.5) * 1.6;
          float ca = camoN(cq) * 0.7 + camoN(cq * 2.6 + 11.0) * 0.3;
          float cb = camoN(cq * 1.3 + 31.0) * 0.7 + camoN(cq * 2.8 + 5.0) * 0.3;
          float cw = 0.6 * (fwidth(ca) + fwidth(cb)) + 0.002;
          float cDark = smoothstep(0.54 - cw, 0.54 + cw, ca);
          float cDeep = smoothstep(0.64 - cw, 0.64 + cw, ca) * smoothstep(0.5 - cw, 0.5 + cw, cb);
          float cLight = smoothstep(0.58 - cw, 0.58 + cw, cb) * (1.0 - cDark);
          vec3 cc = diffuseColor.rgb;
          // no veículo (escala < 1) o tom claro pesa menos: manchas grandes claras deixavam o tanque cáqui de longe
          float cLk = vCamo < 0.5 ? ${CAMO.vehicleLight.toFixed(2)} : 1.0;
          cc = mix(cc, cc * ${v3(CAMO.brown)}, cDark);
          cc = mix(cc, cc * ${CAMO.deep.toFixed(3)}, cDeep);
          cc = mix(cc, cc * ${v3(CAMO.light)}, cLight * cLk);
          diffuseColor.rgb = cc;
        }`,
      )
      // pano molhado escurece, mas não brilha como telhado (vem depois da chuva de `withFog`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (vCamo < -0.5) roughnessFactor = max(roughnessFactor, 0.74);')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (vCamo < -0.5) {
          // relevo da lona: inclina a normal pela inclinação das ondas (as derivadas da posição são lisas no triângulo)
          vec3 bx = dFdx(-vViewPosition);
          vec3 by = dFdy(-vViewPosition);
          vec3 b1 = cross(by, normal);
          vec3 b2 = cross(normal, bx);
          float bd = dot(bx, b1);
          vec3 bg = sign(bd) * (dot(clothG, dFdx(vCamoP)) * b1 + dot(clothG, dFdy(vCamoP)) * b2);
          normal = normalize(abs(bd) * normal - bg);
        }`,
      );
  };
  m.customProgramCacheKey = () => prevKey() + '-camo7';
  return m;
}

/**
 * Caimento do pano (25/12, `drape.ts`): `aCloth` é a costura de cada vértice (x: folga; y: altura do vinco; z: quanto é
 * saia) e a instância traz o movimento do momento (`aLag`: deslocamento do pano solto, em w a dobra da junta; `aSway`: os
 * quatro panos da saia). A estampa e a trama seguem presas ao pano (posição de repouso), a normal acompanha a saia.
 */
const DRAPE_GLSL = `
attribute vec3 aCloth;
attribute vec4 aLag;
attribute vec4 aSway;
void drapeCloth(inout vec3 p, inout vec3 n) {
  vec3 rest = p;
  // pano solto: sai para o lado que puxa; do outro lado o corpo segura
  float pull = length(aLag.xyz);
  if (pull > 1e-5) p += aLag.xyz * aCloth.x * (0.2 + 0.8 * smoothstep(-0.6, 0.8, dot(n, aLag.xyz) / pull));
  p += n * aCloth.y * aLag.w;
  if (aCloth.z > 0.0) {
    // saia: gira em volta da dobra do quadril, com a frente e as costas de cada lado no seu ângulo
    // (o lado da coxa erguida vai inteiro com ela; o pano só começa a descer depois da parte de dentro da perna)
    float sr = smoothstep(0.0, 0.13, rest.z), sl = smoothstep(-0.13, 0.0, rest.z);
    float front = max(mix(aSway.x, aSway.y, sr), mix(aSway.x, aSway.y, sl));
    float back = min(mix(aSway.z, aSway.w, sr), mix(aSway.z, aSway.w, sl));
    // coxa bem erguida: o lado de fora também sobe com ela
    float fwd = smoothstep(-0.085, 0.085, rest.x + 0.07 * smoothstep(0.5, 1.2, front));
    float a = mix(back, front, fwd) * aCloth.z;
    vec2 o = vec2(0.06 * (2.0 * fwd - 1.0), 0.03);
    float c = cos(a), s = sin(a);
    p.xy = o + mat2(c, s, -s, c) * (p.xy - o);
    n.xy = mat2(c, s, -s, c) * n.xy;
  }
}`;
function withDrape<T extends THREE.Material>(m: T): T {
  if (m.userData.drape) return m;
  m.userData.drape = true;
  const prev = m.onBeforeCompile.bind(m);
  const prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying float vFold;${DRAPE_GLSL}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 drapeP = position;\ndrapeCloth(drapeP, objectNormal);\nvFold = aCloth.y * aLag.w;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = drapeP;');
    // fundo do vinco mais escuro, crista mais clara
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFold;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= clamp(1.0 + vFold * 24.0, 0.7, 1.12);');
  };
  m.customProgramCacheKey = () => prevKey() + '-drape3';
  return m;
}

let drapeDepth: THREE.MeshDepthMaterial | null = null;
/** Sombra das peças de pano: o mesmo movimento do desenho. */
export function drapeDepthMaterial(): THREE.MeshDepthMaterial {
  if (!drapeDepth) {
    drapeDepth = new THREE.MeshDepthMaterial();
    drapeDepth.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>${DRAPE_GLSL}`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 drapeN = normal;\ndrapeCloth(transformed, drapeN);');
    };
    drapeDepth.customProgramCacheKey = () => 'drape-depth3';
  }
  return drapeDepth;
}

/**
 * Corpo de uma peça desenhada em lote dentro de um modelo (soldados articulados, 06/12): o mesmo material da tropa
 * na era, mas o desgaste e a lama usam a posição da peça no modelo (a matriz da instância), não a da peça sozinha.
 * `world`: lote da cena inteira (`SquadBatch`), com a matriz de mundo na instância e a da peça no modelo em `aPart*`.
 * `drape`: peça de pano solto (trajes dos atiradores da Grande Guerra), só no lote.
 */
export const unitPartMaterial = (era: number, world = false, drape = false): THREE.Material => {
  // Futuro Próximo (13/12): o compósito dos veículos deixava os soldados quase pretos; no tecido, tom mais claro e
  // menos metal (os veículos seguem com UNIT_ERA_BODY[4])
  // 19/12 (tom mais sério, pedido do responsável pelo projeto): tecido fosco em todas as eras (antes, nas eras 2–4, o
  // soldado herdava o brilho e o metal da lataria dos veículos e parecia de plástico), pouco reflexo do céu, contorno
  // discreto e o tom sóbrio sem o escurecimento da base; o metal das armas e das ferragens segue pelo `aSurf`
  const d = era === 4 ? { color: '#aeb6c1', roughness: 0.8, metalness: 0.08 } : UNIT_ERA_BODY[era] ? { ...UNIT_ERA_BODY[era]!, roughness: 0.82, metalness: 0.08 } : undefined;
  const m = cached(
    `unit-part${world ? '-world' : ''}${drape ? '-drape' : ''}-e${d ? era : 0}`,
    () => {
      const m = d
        ? new THREE.MeshStandardMaterial({ vertexColors: true, color: d.color, roughness: d.roughness, metalness: d.metalness, envMapIntensity: 0.5 })
        : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.08, envMapIntensity: 0.5 });
      m.defines = world ? { OBJ_WORLD: '' } : { OBJ_INSTANCED: '' };
      return m;
    },
    // com a posição da peça no modelo, a poeira do chão fica nas botas (14/12: só até o cano; antes subia até o quadril
    // e deixava a calça toda bege); desgaste em manchas leves (sem os escorridos das chapas): tecido sujo, não metal
    { weather: d ? 0.45 : 0.55, mudHeight: 0.1, mudAmount: 0.12, grade: true, gradeBase: false, rim: 0.06 },
  );
  withCamo(withSurf(m));
  return drape ? withDrape(m) : m;
};

/**
 * Peças dos cidadãos e recrutas articulados (13/12): desenhadas em lote com a matriz de mundo na instância, então o
 * desgaste fica na posição da própria peça (sem a lama pela altura do modelo, que dependeria do relevo).
 */
// 19/12 (padrão novo dos soldados): o recruta leva a camuflagem da farda (`aCamo`); os cidadãos não têm o atributo e
// não mudam
export const walkerPartMaterial = () =>
  withCamo(withSurf(cached('walker-part', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.1, envMapIntensity: 0.7 }), { weather: 0.35 })));

/** Vidros escuros e reflexivos (refletem o céu pelo mapa de ambiente). */
export const glassMaterial = () =>
  cached('glass', () => new THREE.MeshStandardMaterial({ color: '#56656e', emissive: '#0b141a', emissiveIntensity: 0.35, roughness: 0.14, metalness: 0.65, envMapIntensity: 1.3 }), { panes: true });

/**
 * Vidro das tropas e veículos (19/12, pedido do responsável pelo projeto): vidro de verdade, liso e escurecido, que
 * reflete o céu, com um pó leve. Sem as vidraças do vidro dos prédios (`panes`: a grade quadriculada parecia blocos e
 * acendia janelas à noite num para-brisa).
 */
export const unitGlassMaterial = () =>
  cached('unit-glass', () => new THREE.MeshStandardMaterial({ color: '#27333a', emissive: '#060b0e', emissiveIntensity: 0.3, roughness: 0.08, metalness: 0.35, envMapIntensity: 1.25 }), {
    weather: 0.2,
  });

/** Detalhes na cor da facção (faixas, bandeiras, insígnias), com pintura gasta. */
export const accentMaterial = (slot: number, drape = false) => {
  const m = cached(
    `accent-${factionColorId(slot)}${drape ? '-drape' : ''}`,
    () => new THREE.MeshStandardMaterial({ color: factionColor(slot), roughness: 0.6, metalness: 0.1, envMapIntensity: 0.6 }),
    { weather: 0.5, epoch: 0.3 },
  );
  return drape ? withDrape(m) : m;
};

/**
 * Aparência por era (docs/BALANCEAMENTO_E_PROGRESSAO.md, lote 1, §3.1). O corpo dos modelos usa
 * cores de vértice; a era muda o tom (multiplicado nelas), o brilho e o metal:
 * 1 Guerra Fria — concreto e pintura gastos (material base);
 * 2 Pós-Guerra Fria — galpões metálicos pré-fabricados, cinza-azulado;
 * 3 Era Digital — vidro e aço claros e lisos;
 * 4 Futuro Próximo — compósito escuro, vidros como telas e faixas de LED na cor da facção.
 */
// 19/12 (tom mais sério, pedido do responsável pelo projeto): cada era continua com o seu tom e o seu brilho, um passo
// mais fosca e menos metálica (o painel pré-fabricado, o aço e o compósito brilhavam como plástico), com o tom sóbrio
// das construções e o contorno discreto
const ERA_BODY: Record<number, { color: string; roughness: number; metalness: number; env: number }> = {
  2: { color: '#d4d9dd', roughness: 0.78, metalness: 0.16, env: 0.72 },
  3: { color: '#e6eaec', roughness: 0.64, metalness: 0.24, env: 0.9 },
  4: { color: '#a5aebb', roughness: 0.5, metalness: 0.4, env: 1.05 },
};

export const eraBodyMaterial = (era: number) => {
  const d = ERA_BODY[era];
  if (!d) return buildingBodyMaterial();
  return withSurf(
    cached(`body-e${era}`, () => new THREE.MeshStandardMaterial({ vertexColors: true, color: d.color, roughness: d.roughness, metalness: d.metalness, envMapIntensity: d.env }), {
      weather: era >= 3 ? 0.45 : 0.75,
      seams: true,
      grade: true,
      rim: 0.07,
    }),
  );
};

/**
 * Vidro e janelas das construções (19/12, tom mais sério, pedido do responsável pelo projeto): separado do vidro das
 * tropas e veículos. Vidro comum de prédio, um pouco fosco e sem espelho de plástico; as janelas que acendem à noite
 * continuam iguais. Os lotes do zoneamento usam o mesmo.
 */
export const buildingGlassMaterial = () =>
  cached('building-glass', () => new THREE.MeshStandardMaterial({ color: '#4d5a60', emissive: '#0a1115', emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.35, envMapIntensity: 0.85 }), {
    panes: true,
  });

// 19/12: Era Digital e Futuro Próximo com menos espelho e menos brilho (a era 4 segue com os vidros como telas, mais calmos)
export const eraGlassMaterial = (era: number) => {
  if (era <= 2) return buildingGlassMaterial();
  return era === 3
    ? cached('glass-e3', () => new THREE.MeshStandardMaterial({ color: '#62798a', emissive: '#10242f', emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.5, envMapIntensity: 1.1 }), { panes: true })
    : cached('glass-e4', () => new THREE.MeshStandardMaterial({ color: '#43606f', emissive: '#23708f', emissiveIntensity: 0.55, roughness: 0.18, metalness: 0.45, envMapIntensity: 1.05 }), { panes: true });
};

export const eraAccentMaterial = (slot: number, era: number) =>
  era < 4
    ? accentMaterial(slot)
    : cached(`accent-${factionColorId(slot)}-e4`, () => new THREE.MeshStandardMaterial({ color: factionColor(slot), emissive: factionColor(slot), emissiveIntensity: 0.55, roughness: 0.4, metalness: 0.3 }), { weather: 0.2 });

/**
 * Corpo das tropas por era: as que saem da fábrica numa era nova (ou são modernizadas) ganham a
 * pintura dela — cinza-oliva na Pós-Guerra Fria, camuflagem digital clara na Era Digital e
 * compósito escuro no Futuro Próximo.
 */
const UNIT_ERA_BODY: Record<number, { color: string; roughness: number; metalness: number }> = {
  2: { color: '#c9cdbd', roughness: 0.7, metalness: 0.22 },
  3: { color: '#b7c2a6', roughness: 0.6, metalness: 0.25 },
  4: { color: '#8e97a4', roughness: 0.42, metalness: 0.45 },
};

export const eraUnitBodyMaterial = (era: number, naval = false) => {
  const d = UNIT_ERA_BODY[era];
  // navios (03/11): pintura naval lisa; o desgaste das tropas sujava de bege os cascos grandes e curvos
  if (naval)
    return withSurf(
      cached(
        `unit-body-naval-e${era}`,
        () => new THREE.MeshStandardMaterial({ vertexColors: true, color: d?.color ?? '#ffffff', roughness: d ? d.roughness + 0.1 : 0.78, metalness: d?.metalness ?? 0.15, envMapIntensity: 0.7 }),
        { weather: 0.15, mud: false },
      ),
    );
  if (!d) return bodyMaterial();
  return cached(`unit-body-e${era}`, () => new THREE.MeshStandardMaterial({ vertexColors: true, color: d.color, roughness: d.roughness, metalness: d.metalness, envMapIntensity: 0.8 }), { weather: 0.7, seams: true });
};

/**
 * Corpo dos veículos no padrão novo (19/12, tanque-piloto, `models/pilotTank.ts`): o tom e o desgaste da era, a
 * superfície por vértice (`aSurf`: tinta fosca da blindagem, aço da esteira, borracha) e a camuflagem em manchas grandes
 * (`aCamo`). A tinta de blindado é fosca: um passo mais áspera e menos metálica que a lataria das outras tropas da era.
 * Só as peças com `aCamo` usam este material (`UnitVisual`); as outras seguem com `eraUnitBodyMaterial`.
 * `raised`: torre e canhão. A lama do shader vai pela altura local da peça, e a torre e o cano ficam perto de y = 0 no
 * próprio referencial: sem isto, saíam inteiros cor de barro (o tanque anterior tinha o cano bege por isso). `'gear'`:
 * rodas e elos da esteira (19/12), com um pó leve por igual no lugar da lama.
 */
export const eraUnitCamoMaterial = (era: number, raised: boolean | 'gear' = false): THREE.Material => {
  // Futuro Próximo (19/12, todos os veículos no padrão novo): o compósito cinza-azulado da era num tom mais claro, o
  // mesmo da farda (`unitPartMaterial`); o da lataria antiga (#8e97a4) multiplicava a tinta camuflada até quase o preto
  const d = era === 4 ? { ...UNIT_ERA_BODY[4]!, color: '#aeb6c1' } : UNIT_ERA_BODY[era];
  const m = cached(
    `unit-camo2-e${d ? era : 1}${raised === 'gear' ? '-gear' : raised ? '-up' : ''}`,
    () =>
      d
        ? new THREE.MeshStandardMaterial({
            vertexColors: true,
            color: d.color,
            roughness: Math.min(0.9, Math.max(0.66, d.roughness + 0.12)),
            metalness: Math.min(0.18, Math.max(0.06, d.metalness - 0.1)),
            envMapIntensity: 0.65,
          })
        : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.1, envMapIntensity: 0.6 }),
    raised === 'gear'
      ? // rodas e elos: o referencial é o do eixo (a peça inteira fica "perto do chão"), então só um pó leve por igual
        { weather: d ? 0.7 : 0.9, grade: true, gradeBase: false, rim: 0.06, mudHeight: 4, mudAmount: 0.16 }
      : { weather: d ? 0.7 : 0.9, seams: true, grade: true, gradeBase: false, rim: 0.06, mud: !raised },
  );
  return withCamo(withSurf(m));
};

/**
 * Lataria queimada dos veículos destruídos da Grande Guerra (25/12): as cores do modelo quase apagadas, sem brilho. As
 * mesmas opções da torre no `eraUnitCamoMaterial`, então usa um programa que já existe e nada compila na explosão.
 */
export const charredMaterial = (): THREE.Material =>
  withCamo(
    withSurf(
      cached('unit-charred', () => new THREE.MeshStandardMaterial({ vertexColors: true, color: '#857769', roughness: 0.96, metalness: 0.05, envMapIntensity: 0.4 }), {
        weather: 0.9,
        seams: true,
        grade: true,
        gradeBase: false,
        rim: 0.06,
        mud: false,
      }),
    ),
  );

/**
 * Tom do corpo de um modelo que não segue o tom geral da era. `desert` (19/12): o Centro de Comando do Deserto no Futuro
 * Próximo tem as cores de terra, gesso e taipa desenhadas no próprio modelo; o compósito cinza-azulado da era 4 as
 * apagava. Ele fica com o brilho e o metal da era, num branco quente que quase não tinge.
 * `epoch` (23/12): prédio da Grande Guerra, sempre fosco, sem o painel metálico das eras modernas.
 */
export type BodyTone = 'desert' | 'epoch';

const desertBodyMaterial = () =>
  withSurf(
    cached('body-e4-desert', () => new THREE.MeshStandardMaterial({ vertexColors: true, color: '#f6f1ea', roughness: 0.62, metalness: 0.12, envMapIntensity: 0.95 }), {
      weather: 0.5,
      seams: true,
      grade: true,
      rim: 0.07,
    }),
  );

/** Material da camada de um modelo (corpo, cor da facção ou vidro) na era dada. */
export function eraLayerMaterial(layer: 'body' | 'accent' | 'glass', owner: number, era: number, tone: BodyTone | null = null): THREE.Material {
  if (tone === 'epoch') era = 1;
  if (layer === 'body' && tone === 'desert' && era >= 4) return desertBodyMaterial();
  return layer === 'body' ? eraBodyMaterial(era) : layer === 'accent' ? eraAccentMaterial(owner, era) : eraGlassMaterial(era);
}

/** Gramado e terra batida que vêm no modelo de um prédio (23/12, campo de aviação): o acabamento do solo do mapa. */
export const groundMaterial = (): THREE.Material => cached('building-ground', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.3 }));

export function disposeMaterials(): void {
  for (const m of cache.values()) m.dispose();
  cache.clear();
}

/**
 * Corpo das aeronaves (14/12): tinta fosca com o acabamento por superfície (`aSurf`: fuselagem, compósito, bocais,
 * pneus). Sem a névoa de guerra do mapa (a aeronave nossa sobre área inexplorada continua visível).
 */
let airBody: THREE.Material | null = null;
export const aircraftBodyMaterial = (): THREE.Material =>
  (airBody ??= withPanels(withCamo(withSurf(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.2, envMapIntensity: 0.55 })))));

/** Vidro das cabines (22/12): fumê e transparente, para o piloto e o painel aparecerem de perto. */
let airGlass: THREE.Material | null = null;
export const aircraftGlassMaterial = (): THREE.Material =>
  (airGlass ??= new THREE.MeshStandardMaterial({ color: '#2b3a42', emissive: '#070c10', roughness: 0.12, metalness: 0.55, transparent: true, opacity: 0.62, envMapIntensity: 1.2, flatShading: true }));

/**
 * Pele das aeronaves (22/12, Air Update): linhas de painel, tom levemente próprio por chapa e escorrido fino para trás,
 * no espaço da peça (sem textura). `aPanel` = 1 / lado do painel (0 = peça sem chapa: metal, pneu, míssil). As linhas
 * somem com a distância pela derivada: de longe o avião volta a ser cor chapada, sem serrilhado.
 */
function withPanels<T extends THREE.Material>(m: T): T {
  const prev = m.onBeforeCompile.bind(m);
  const prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPanel;\nvarying float vPanel;\nvarying vec3 vPanP;\nvarying vec3 vPanN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPanel = aPanel;\nvPanP = position;\nvPanN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vPanel;
        varying vec3 vPanP;
        varying vec3 vPanN;
        float panTone = 0.0;
        float panLine(float v, float w) {
          float fw = fwidth(v) + 1e-5;
          float d = 0.5 - abs(fract(v) - 0.5);
          return (1.0 - smoothstep(w, w + fw * 1.2, d)) * (1.0 - smoothstep(0.12, 0.4, fw));
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (vPanel > 0.001) {
          vec3 an = abs(vPanN);
          // plano da chapa: por cima e por baixo, x e z; nas laterais, x e y (junta mais estreita, corpo mais fino)
          vec2 pq = an.y > 0.55 ? vPanP.xz : vec2(vPanP.x, vPanP.y * 1.6);
          pq *= vPanel;
          // juntas em posições irregulares (retas, mas sem passo fixo) e só parte dos trechos aparece: chapa, não tijolo
          pq = vec2(pq.x * 0.42, pq.y * 0.5);
          pq += vec2(0.3 * sin(pq.x * 2.3 + 0.7), 0.24 * sin(pq.y * 2.9 + 1.9));
          vec2 cell = floor(pq);
          float ph = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
          float hx = fract(sin(dot(vec2(floor(pq.x + 0.5), cell.y), vec2(39.346, 11.135))) * 24634.6345);
          float hy = fract(sin(dot(vec2(cell.x, floor(pq.y + 0.5)), vec2(73.156, 52.235))) * 31643.1873);
          float line = max(panLine(pq.x, 0.003) * step(0.45, hx), panLine(pq.y, 0.003) * step(0.8, hy));
          // poucas e suaves (pedido do responsável, 22/12): a forma do avião vem antes das juntas
          // escorrido: ruído esticado no sentido do voo
          float st = camoN(vec3(vPanP.x * 2.2, vPanP.y * 16.0, vPanP.z * 16.0));
          panTone = ph - 0.5;
          diffuseColor.rgb *= (1.0 + panTone * 0.015) * (0.95 + 0.09 * st) * (1.0 - 0.17 * line);
        }`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + panTone * 0.03, 0.08, 1.0);');
  };
  m.customProgramCacheKey = () => prevKey() + '-air2';
  return m;
}

/**
 * Tecido do zepelim (23/12, Grande Guerra): material próprio de cada dirigível, porque ele fica translúcido quando tapa
 * o que o jogador comanda e porque queima. `burn.x` é o x do casco onde o fogo começou e `burn.y`, o quanto ele já
 * correu para cada lado (menor que 0 = inteiro): o tecido escurece na frente do fogo, brilha na borda e some atrás dela.
 */
export function airshipMaterial(o: { color?: THREE.ColorRepresentation; burn: { value: THREE.Vector2 } }): THREE.MeshStandardMaterial {
  const painted = o.color === undefined;
  const base = new THREE.MeshStandardMaterial({ vertexColors: painted, color: o.color ?? '#ffffff', roughness: 0.78, metalness: painted ? 0.14 : 0.06, envMapIntensity: 0.5, side: THREE.DoubleSide, transparent: true });
  const m = painted ? withPanels(withCamo(withSurf(base))) : base;
  const prev = m.onBeforeCompile.bind(m);
  const prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.uniforms.uBurn = o.burn;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBurnX;\nvarying vec3 vBurnP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBurnP = position + vec3(aBurnX, 0.0, 0.0);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBurnP;\nuniform vec2 uBurn;\nfloat burnEdge = 9.0;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (uBurn.y >= 0.0) {
          vec3 q = vBurnP;
          float n = sin(q.x * 5.1 + q.y * 7.3) * 0.22 + sin(q.z * 9.7 - q.x * 3.9 + q.y * 4.1) * 0.16 + sin(q.x * 17.0 + q.z * 21.0) * 0.06;
          burnEdge = abs(q.x - uBurn.x) + n - q.y * 0.35 - uBurn.y;
          if (burnEdge < 0.0) discard;
          diffuseColor.rgb *= mix(0.12, 1.0, smoothstep(0.05, 0.9, burnEdge));
        }`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (uBurn.y >= 0.0) totalEmissiveRadiance += mix(vec3(3.4, 0.75, 0.08), vec3(0.0), smoothstep(0.0, 0.3, burnEdge));');
  };
  m.customProgramCacheKey = () => prevKey() + '-airship1';
  return m;
}
