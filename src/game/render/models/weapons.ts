import * as THREE from 'three';
import { modelDetail, PartBuilder } from './kit.ts';
import { box, cyl, finishSoldierPart, lathe, limb, paint, type V3 } from './soldierPrims.ts';

/**
 * Armas da infantaria (13/12: redesenho a partir das fotos de referência, saíram de `soldiers.ts`). Todas são montadas
 * ao longo de +x a partir da chapa da coronha (`o`), na altura do cano, e devolvem a boca: as mãos, a coronha e a boca
 * são as mesmas de antes (as poses e os efeitos de tiro não mudam).
 *
 * Estilo low poly semi-realista: silhueta e proporções das armas reais (só por fora: nada de mecanismo interno), cores
 * próximas mas separadas por material (`paint`): metal fosco da caixa e do cano, polímero da coronha e do carregador,
 * borracha da soleira, empunhadura texturizada, ferragens pequenas mais claras e lentes lisas. O desgaste leve das quinas
 * de cima sai do acabamento (`finishSoldierPart`). Detalhe fino (fendas, dentes do trilho, estrias) só no Ultra e no
 * Ultra+; no padrão, a forma geral e as cores.
 *
 * Medidas: o soldado tem 1,07 de altura (≈ 1,75 m), então 1 m ≈ 0,61; as armas ganham ~5% para ler de longe.
 * Referencial: frente = +x, cima = +y, direita do soldado = +z.
 */

// ------------------------------------------------------------------ cores e materiais das armas

/** Metal fosco (caixas, tubos, base das miras). */
export const GUN_METAL = paint('#35383b', 'gunmetal');
/** Polímero genérico (metralhadora). */
export const POLYMER = paint('#2b2d2c', 'polymer');
/** Lentes (miras e lunetas): lisas, refletem o céu. */
export const LENS = paint('#5d7c8e', 'lens');

const W = {
  // HK416
  hkPoly: paint('#262827', 'polymer'),
  hkRecv: paint('#2c2e30', 'gunmetal'),
  hkGuard: paint('#2a2c2e', 'gunmetal'),
  hkMag: paint('#2a2b27', 'polymer'),
  hkMagRib: paint('#30312c', 'polymer'),
  hkPanel: paint('#1f2120', 'polymer'),
  // BREN 2
  brPoly: paint('#222423', 'polymer'),
  brAlu: paint('#2d3031', 'gunmetal'),
  brGuard: paint('#272a2a', 'gunmetal'),
  brMag: paint('#2e322f', 'polymer'),
  brMagWin: paint('#4c5550', 'lens'),
  brPanel: paint('#1b1c1c', 'polymer'),
  optic: paint('#1d1f20', 'gunmetal'),
  // comuns
  rail: paint('#1c1e1f', 'gunmetal'),
  slot: '#111213',
  barrel: paint('#323538', 'gunmetal'),
  muzzle: paint('#3c3f41', 'metal'),
  small: paint('#44474a', 'metal'),
  grip: paint('#232524', 'grip'),
  butt: paint('#171819', 'rubber'),
  orange: paint('#c4682c', 'polymer'),
  // lança-rojão
  tube: paint('#3d4233', 'polymer'),
  tubeDark: paint('#2f3329', 'polymer'),
  pad: paint('#1e201d', 'rubber'),
  sight: paint('#26292a', 'polymer'),
  nose: paint('#4b5046', 'gunmetal'),
  stencil: paint('#7f7c60', 'rigid'),
  // fuzil de precisão (17/12)
  mkStock: paint('#2f3329', 'polymer'),
  mkRecv: paint('#2a2c2c', 'gunmetal'),
  mkGuard: paint('#30332d', 'gunmetal'),
  mkScope: paint('#1e2021', 'gunmetal'),
  mkCan: paint('#26282a', 'gunmetal'),
};

const fine = () => modelDetail() !== 'standard';
const cine = () => modelDetail() === 'cinematic';

/**
 * Perfil lateral extrudado em z; no Ultra e no Ultra+ ganha um chanfro de `c` nas quinas (a forma por fora é a mesma).
 */
function sideC(b: PartBuilder, profile: [number, number][], depth: number, color: string, pos: V3, c = 0.0018): void {
  if (!fine()) {
    b.side(profile, depth, color, pos);
    return;
  }
  const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * c,
    bevelEnabled: true,
    bevelThickness: c,
    bevelSize: c,
    bevelOffset: -c,
    bevelSegments: 1,
  });
  g.translate(0, 0, -(depth - 2 * c) / 2);
  b.add(g, color, { pos });
}

/** Furo oval atravessado (fendas do guarda-mão): disco de 6 lados (8 no Ultra+) no eixo z, esticado em x. */
function oval(b: PartBuilder, len: number, h: number, depth: number, color: string, pos: V3): void {
  const g = new THREE.CylinderGeometry(h / 2, h / 2, depth, cine() ? 8 : 6);
  g.rotateX(Math.PI / 2);
  g.scale(len / h, 1, 1);
  b.add(g, color, { pos });
}

/** Trilho de cima (Picatinny): base contínua; no Ultra, o sulco escuro dos lados; no Ultra+, os dentes. */
function topRail(b: PartBuilder, x0: number, x1: number, y: number, w: number, at: (dx: number, dy: number, dz?: number) => V3): void {
  box(b, x1 - x0, 0.005, w, W.rail, at((x0 + x1) / 2, y));
  if (!cine()) {
    // sulco escuro dos lados (uma caixa atravessada); no padrão não aparece na câmera do jogo
    if (fine()) box(b, x1 - x0 - 0.004, 0.0016, w + 0.001, W.slot, at((x0 + x1) / 2, y - 0.0006));
    return;
  }
  const pitch = 0.011;
  for (let x = x0 + pitch / 2; x < x1 - 0.003; x += pitch) box(b, pitch * 0.55, 0.0026, w + 0.0016, W.rail, at(x, y + 0.0036));
}

// ------------------------------------------------------------------ HK416

/**
 * Fuzil de assalto da infantaria. Referência de forma: HK416 A5 (13/12, a partir da foto lateral): coronha de polímero
 * grande e angulosa com o painel diagonal estriado no lado e a soleira de borracha serrilhada; tubo do amortecedor
 * curto; caixa superior com a alavanca de manejo em T, a janela de ejeção e o defletor à direita e o trilho contínuo da
 * caixa até a ponta do guarda-mão; caixa inferior com o poço do carregador, guarda-mato largo, seletor e retém do
 * ferrolho; empunhadura ergonômica (dedo e palma); carregador de polímero curvo com as estrias embaixo; guarda-mão
 * alto com a fileira de fendas ovais em cima e embaixo e os furos redondos no meio; miras rebatíveis erguidas (alça na
 * caixa, massa na ponta do guarda-mão); cano curto e quebra-chamas com as fendas. ≈ 0,51 (0,84 m na escala do
 * soldado). Devolve a boca do cano.
 */
export function hk416(b: PartBuilder, o: V3): V3 {
  const [x, y, z] = o;
  const at = (dx: number, dy: number, dz = 0): V3 => [x + dx, y + dy, z + dz];
  const F = fine();
  // coronha A5: alta atrás, o alto quase reto (apoio do rosto), embaixo descendo em diagonal até o nariz do tubo
  sideC(
    b,
    [
      [0.006, -0.078],
      [0.006, 0.011],
      [0.02, 0.0145],
      [0.104, 0.0105],
      [0.128, 0.004],
      [0.128, -0.019],
      [0.108, -0.027],
      [0.05, -0.07],
      [0.03, -0.078],
    ],
    0.03,
    W.hkPoly,
    at(0, 0),
  );
  // painel diagonal rebaixado e as estrias (paralelas à linha de baixo)
  box(b, 0.058, 0.017, 0.0306, W.hkPanel, at(0.07, -0.035), [0, 0, 0.62]);
  if (F) for (const k of [-1.5, -0.5, 0.5, 1.5]) box(b, 0.052, 0.0022, 0.0312, W.hkPoly, at(0.07 - k * 0.0021, -0.035 + k * 0.0036), [0, 0, 0.62]);
  // soleira de borracha (serrilhada no Ultra) e o encaixe da bandoleira
  box(b, 0.01, 0.092, 0.032, W.butt, at(0.005, -0.033));
  if (cine()) for (let i = 0; i < 7; i++) box(b, 0.003, 0.004, 0.032, W.butt, at(-0.001, 0.006 - i * 0.0125));
  if (F) cyl(b, 0.0045, 0.0045, 0.0316, W.small, at(0.03, -0.062), [Math.PI / 2, 0, 0], 6);
  // tubo do amortecedor
  cyl(b, 0.0115, 0.0115, 0.026, GUN_METAL, at(0.141, -0.004), [0, 0, Math.PI / 2], 7);
  // caixa superior: alavanca de manejo em T atrás, janela de ejeção, ferrolho auxiliar e defletor à direita
  sideC(
    b,
    [
      [0.15, -0.012],
      [0.15, 0.009],
      [0.156, 0.0125],
      [0.3, 0.0125],
      [0.3, -0.012],
    ],
    0.025,
    W.hkRecv,
    at(0, 0),
    0.0012,
  );
  box(b, 0.012, 0.005, 0.036, W.hkRecv, at(0.153, 0.0125));
  box(b, 0.042, 0.011, 0.003, W.slot, at(0.226, 0.0015, 0.0121));
  if (F) {
    box(b, 0.036, 0.008, 0.002, W.hkRecv, at(0.226, 0.0015, 0.0136));
    cyl(b, 0.0042, 0.0042, 0.014, W.small, at(0.188, 0.004, 0.0135), [0, 0, Math.PI / 2], 6);
    box(b, 0.008, 0.009, 0.005, W.hkRecv, at(0.252, 0.002, 0.0135), [0, 0, 0.5]);
  }
  // trilho contínuo da caixa até a ponta do guarda-mão
  topRail(b, 0.152, 0.456, 0.015, 0.017, at);
  // caixa inferior, poço do carregador alargado, guarda-mato largo, seletor e retém (lado esquerdo)
  box(b, 0.135, 0.019, 0.024, W.hkRecv, at(0.222, -0.0215));
  b.convex(
    [
      [0.235, -0.03, -0.014],
      [0.235, -0.03, 0.014],
      [0.285, -0.03, -0.014],
      [0.285, -0.03, 0.014],
      [0.236, -0.057, -0.0155],
      [0.236, -0.057, 0.0155],
      [0.283, -0.057, -0.0155],
      [0.283, -0.057, 0.0155],
    ].map(([px, py, pz]) => at(px!, py!, pz!)),
    W.hkRecv,
  );
  box(b, 0.05, 0.005, 0.013, W.hkRecv, at(0.21, -0.062));
  box(b, 0.005, 0.03, 0.013, W.hkRecv, at(0.187, -0.048));
  box(b, 0.005, 0.016, 0.004, W.small, at(0.213, -0.044), [0, 0, 0.3]);
  if (F) {
    box(b, 0.014, 0.004, 0.003, W.small, at(0.182, -0.02, -0.0128), [0, 0, -0.5]);
    box(b, 0.008, 0.012, 0.003, W.small, at(0.236, -0.02, -0.0128));
  }
  // empunhadura ergonômica: apoio do dedo na frente e a palma cheia atrás
  sideC(
    b,
    [
      [-0.004, 0],
      [0.032, 0],
      [0.026, -0.02],
      [0.029, -0.03],
      [0.02, -0.06],
      [0.009, -0.09],
      [0.004, -0.098],
      [-0.022, -0.098],
      [-0.024, -0.08],
      [-0.012, -0.04],
    ],
    0.024,
    W.grip,
    at(0.15, -0.034),
  );
  // carregador de polímero curvo para a frente, estrias embaixo e a base mais larga
  sideC(
    b,
    [
      [0, 0],
      [0.045, 0],
      [0.054, -0.05],
      [0.058, -0.098],
      [0.014, -0.103],
      [0.008, -0.052],
    ],
    0.024,
    W.hkMag,
    at(0.237, -0.04),
  );
  if (F)
    for (const [dy, cx] of [
      [-0.07, 0.27],
      [-0.081, 0.271],
      [-0.092, 0.272],
    ] as [number, number][])
      box(b, 0.04, 0.0025, 0.0254, W.hkMagRib, at(cx, -0.04 + dy));
  box(b, 0.05, 0.008, 0.027, W.hkPoly, at(0.272, -0.146), [0, 0, -0.06]);
  // guarda-mão alto com as fendas ovais (cima e baixo) e os furos redondos no meio; atravessam e aparecem dos dois lados
  sideC(
    b,
    [
      [0.3, -0.024],
      [0.3, 0.0125],
      [0.455, 0.0125],
      [0.458, 0.008],
      [0.458, -0.02],
      [0.454, -0.024],
    ],
    0.034,
    W.hkGuard,
    at(0, 0),
    0.0015,
  );
  if (F) {
    for (const dy of [0.004, -0.016]) for (const dx of [0.322, 0.355, 0.388, 0.421]) oval(b, 0.024, 0.0056, 0.0345, W.slot, at(dx, dy));
    for (const dx of [0.333, 0.36, 0.387, 0.414]) box(b, 0.0045, 0.0045, 0.0345, W.slot, at(dx, -0.006));
  } else for (const dy of [0.004, -0.016]) for (const dx of [0.327, 0.375, 0.423]) box(b, 0.03, 0.005, 0.0345, W.slot, at(dx, dy));
  // cano curto e quebra-chamas com as fendas
  cyl(b, 0.0072, 0.0072, 0.036, W.barrel, at(0.474, -0.002), [0, 0, Math.PI / 2], 6);
  lathe(
    b,
    [
      [0.49, 0.0085],
      [0.492, 0.0097],
      [0.512, 0.0097],
      [0.514, 0.0072],
    ],
    W.muzzle,
    at(0, -0.002),
    7,
  );
  if (F) {
    box(b, 0.014, 0.0026, 0.0202, W.slot, at(0.505, -0.002));
    box(b, 0.014, 0.0202, 0.0026, W.slot, at(0.505, -0.002));
  }
  // miras rebatíveis erguidas: alça com a janela sobre a caixa e a massa com as orelhas na ponta do guarda-mão
  box(b, 0.026, 0.006, 0.019, W.rail, at(0.182, 0.0225));
  b.side(
    [
      [-0.01, 0],
      [0.008, 0],
      [0.004, 0.02],
      [-0.006, 0.02],
    ],
    0.014,
    W.rail,
    at(0.18, 0.025),
  );
  if (F) box(b, 0.0025, 0.005, 0.005, W.slot, at(0.172, 0.04));
  box(b, 0.018, 0.006, 0.019, W.rail, at(0.441, 0.0225));
  b.side(
    [
      [-0.008, 0],
      [0.008, 0],
      [0.002, 0.024],
      [-0.002, 0.024],
    ],
    0.016,
    W.rail,
    at(0.441, 0.025),
  );
  if (F) box(b, 0.005, 0.014, 0.004, W.slot, at(0.441, 0.04));
  // anel da bandoleira na frente
  if (F) box(b, 0.008, 0.008, 0.012, W.small, at(0.45, -0.027));
  return at(0.514, -0.002);
}

// ------------------------------------------------------------------ fuzil de precisão (sniper, 17/12)

/**
 * Fuzil do sniper (17/12, desenho próprio a partir da imagem de referência do responsável: não copia um fuzil real).
 * Ferrolho, coronha de polímero com apoio de rosto alto e soleira de borracha, empunhadura, carregador curto, caixa com
 * a alavanca do ferrolho à direita, trilho longo, luneta grande (ocular, torres de elevação e deriva, objetiva alargada
 * com a lente), guarda-mão comprido e liso, cano longo com o supressor grosso na ponta e o bipé dobrado embaixo do
 * guarda-mão. ≈ 0,8 (1,3 m na escala do soldado): bem mais comprido que o HK416, lê como sniper de longe. Devolve a boca
 * do supressor.
 */
export function marksmanRifle(b: PartBuilder, o: V3): V3 {
  const [x, y, z] = o;
  const at = (dx: number, dy: number, dz = 0): V3 => [x + dx, y + dy, z + dz];
  const F = fine();
  // coronha: soleira alta atrás, o alto reto (apoio de rosto) e embaixo subindo até a empunhadura
  sideC(
    b,
    [
      [0.008, -0.088],
      [0.008, 0.012],
      [0.03, 0.016],
      [0.15, 0.01],
      [0.16, -0.016],
      [0.13, -0.03],
      [0.07, -0.05],
      [0.03, -0.088],
    ],
    0.03,
    W.mkStock,
    at(0, 0),
  );
  // apoio de rosto regulável (mais alto, para a luneta) e a soleira de borracha
  box(b, 0.08, 0.012, 0.026, W.mkStock, at(0.075, 0.022));
  if (F) for (const dx of [0.05, 0.1]) box(b, 0.006, 0.012, 0.006, W.small, at(dx, 0.013, 0.012));
  box(b, 0.012, 0.1, 0.034, W.butt, at(0.004, -0.038));
  // empunhadura em pé, atrás do gatilho
  sideC(
    b,
    [
      [-0.004, 0],
      [0.03, 0],
      [0.026, -0.03],
      [0.016, -0.075],
      [-0.012, -0.075],
      [-0.01, -0.03],
    ],
    0.024,
    W.grip,
    at(0.16, -0.026),
  );
  // guarda-mato e gatilho
  box(b, 0.05, 0.005, 0.014, W.mkRecv, at(0.2, -0.052));
  box(b, 0.005, 0.026, 0.014, W.mkRecv, at(0.226, -0.04));
  // caixa da culatra (redonda por cima) e a alavanca do ferrolho à direita, com a bola na ponta
  sideC(
    b,
    [
      [0.16, -0.026],
      [0.16, 0.008],
      [0.17, 0.014],
      [0.33, 0.014],
      [0.34, 0.006],
      [0.34, -0.026],
    ],
    0.028,
    W.mkRecv,
    at(0, 0),
    0.0015,
  );
  limb(b, at(0.2, 0.006, 0.014), at(0.188, -0.012, 0.042), 0.004, 0.004, W.small);
  cyl(b, 0.008, 0.008, 0.012, W.small, at(0.186, -0.015, 0.046), [Math.PI / 2, 0, 0], 7);
  // carregador curto (5 tiros) à frente do gatilho
  box(b, 0.044, 0.04, 0.024, W.hkMag, at(0.27, -0.046));
  box(b, 0.048, 0.006, 0.026, W.mkStock, at(0.27, -0.068));
  // trilho de cima até a metade do guarda-mão
  topRail(b, 0.17, 0.44, 0.017, 0.018, at);
  // luneta: dois anéis no trilho, tubo, ocular alargada atrás, torres e a objetiva grande na frente
  for (const dx of [0.215, 0.31]) {
    box(b, 0.016, 0.022, 0.02, W.mkScope, at(dx, 0.03));
    if (F) box(b, 0.006, 0.006, 0.03, W.small, at(dx, 0.025));
  }
  const sy = 0.05;
  lathe(
    b,
    [
      [0.15, 0.017],
      [0.175, 0.017],
      [0.19, 0.012],
      [0.34, 0.012],
      [0.37, 0.021],
      [0.392, 0.021],
    ],
    W.mkScope,
    at(0, sy),
    9,
  );
  cyl(b, 0.019, 0.019, 0.002, LENS, at(0.393, sy), [0, 0, Math.PI / 2], 9);
  cyl(b, 0.015, 0.015, 0.002, LENS, at(0.149, sy), [0, 0, Math.PI / 2], 9);
  cyl(b, 0.01, 0.011, 0.022, W.mkScope, at(0.262, sy + 0.018), undefined, 8);
  cyl(b, 0.01, 0.011, 0.02, W.mkScope, at(0.262, sy, 0.018), [Math.PI / 2, 0, 0], 8);
  if (F) cyl(b, 0.008, 0.008, 0.016, W.mkScope, at(0.262, sy, -0.016), [Math.PI / 2, 0, 0], 7);
  // guarda-mão comprido e liso, com as fendas no Ultra
  sideC(
    b,
    [
      [0.34, -0.024],
      [0.34, 0.012],
      [0.58, 0.012],
      [0.585, 0.006],
      [0.585, -0.018],
      [0.578, -0.024],
    ],
    0.032,
    W.mkGuard,
    at(0, 0),
    0.0015,
  );
  if (F) for (const dx of [0.39, 0.44, 0.49, 0.54]) oval(b, 0.03, 0.006, 0.0325, W.slot, at(dx, -0.004));
  // bipé dobrado embaixo do guarda-mão: base, duas pernas para trás e os pés
  box(b, 0.022, 0.012, 0.026, W.mkRecv, at(0.555, -0.03));
  for (const dz of [-0.009, 0.009]) {
    limb(b, at(0.55, -0.034, dz), at(0.42, -0.034, dz), 0.0045, 0.004, W.small);
    box(b, 0.012, 0.006, 0.008, W.butt, at(0.418, -0.034, dz));
  }
  // cano longo e supressor grosso
  cyl(b, 0.0075, 0.0085, 0.1, W.barrel, at(0.635, -0.004), [0, 0, Math.PI / 2], 7);
  lathe(
    b,
    [
      [0.68, 0.009],
      [0.686, 0.0175],
      [0.8, 0.0175],
      [0.806, 0.012],
      [0.807, 0.005],
    ],
    W.mkCan,
    at(0, -0.004),
    9,
  );
  if (F) for (const dx of [0.7, 0.785]) cyl(b, 0.0182, 0.0182, 0.004, W.muzzle, at(dx, -0.004), [0, 0, Math.PI / 2], 9);
  return at(0.807, -0.004);
}

// ------------------------------------------------------------------ BREN 2

/**
 * Fuzil das forças especiais. Referência de forma: CZ BREN 2 (13/12, a partir da foto lateral): coronha dobrável e
 * regulável esqueletada com o apoio de rosto em cima e a soleira de borracha; dobradiça; caixa superior de alumínio com
 * a alavanca de manejo do lado esquerdo e a janela à direita; trilho de cima contínuo da dobradiça até o bloco da massa;
 * guarda-mão com trilhos estriados nos lados e embaixo; bloco de gases com a massa de mira alta; cano exposto com o
 * freio de boca furado; caixa inferior de polímero com o painel do seletor (ponto laranja), guarda-mato em ângulo e
 * empunhadura angulosa com sulcos; carregador curvo de polímero fumê com a janela; mira holográfica de janela aberta e
 * a lupa rebatível atrás dela. ≈ 0,47 (0,77 m na escala do soldado, +5% para ler de longe). Devolve a boca do cano.
 */
export function bren2(b: PartBuilder, o: V3): V3 {
  const [x, y, z] = o;
  const at = (dx: number, dy: number, dz = 0): V3 => [x + dx, y + dy, z + dz];
  const F = fine();
  // coronha esqueletada (perfil com o vão) e o apoio de rosto em cima
  const stock = new THREE.Shape(
    (
      [
        [0.008, -0.05],
        [0.008, 0.017],
        [0.02, 0.021],
        [0.092, 0.021],
        [0.1, 0.014],
        [0.1, -0.012],
        [0.09, -0.019],
        [0.026, -0.05],
      ] as [number, number][]
    ).map(([px, py]) => new THREE.Vector2(px, py)),
  );
  stock.holes.push(
    new THREE.Path(
      (
        [
          [0.026, -0.027],
          [0.076, -0.007],
          [0.082, 0.007],
          [0.026, 0.007],
        ] as [number, number][]
      ).map(([px, py]) => new THREE.Vector2(px, py)),
    ),
  );
  const sg = new THREE.ExtrudeGeometry(stock, {
    depth: 0.022,
    bevelEnabled: false,
  });
  sg.translate(0, 0, -0.011);
  b.add(sg, W.brPoly, { pos: at(0, 0) });
  sideC(
    b,
    [
      [0.024, 0.021],
      [0.03, 0.03],
      [0.08, 0.03],
      [0.088, 0.021],
    ],
    0.02,
    W.brPoly,
    at(0, 0),
    0.0012,
  );
  // trava do regulador embaixo e soleira de borracha (estriada no Ultra)
  if (F) box(b, 0.014, 0.006, 0.012, W.small, at(0.06, -0.038), [0, 0, 0.46]);
  box(b, 0.01, 0.074, 0.027, W.butt, at(0.004, -0.016));
  if (cine()) for (let i = 0; i < 6; i++) box(b, 0.003, 0.004, 0.027, W.butt, at(-0.0015, 0.016 - i * 0.012));
  // dobradiça (pino em pé no Ultra)
  box(b, 0.014, 0.034, 0.026, GUN_METAL, at(0.107, -0.002));
  if (F) cyl(b, 0.0035, 0.0035, 0.038, W.small, at(0.112, -0.002, 0.009), undefined, 6);
  // caixa superior de alumínio: janela de ejeção à direita, alavanca de manejo à esquerda, frisos dos lados
  sideC(
    b,
    [
      [0.114, -0.005],
      [0.114, 0.014],
      [0.12, 0.017],
      [0.27, 0.017],
      [0.27, -0.005],
    ],
    0.025,
    W.brAlu,
    at(0, 0),
    0.0012,
  );
  box(b, 0.04, 0.01, 0.002, W.slot, at(0.2, 0.006, 0.0128));
  box(b, 0.012, 0.007, 0.014, W.small, at(0.236, 0.01, -0.017));
  if (F) box(b, 0.12, 0.0018, 0.0256, W.brAlu, at(0.19, -0.0015));
  // trilho de cima contínuo
  topRail(b, 0.116, 0.43, 0.0195, 0.017, at);
  // guarda-mão com os trilhos estriados nos lados (uma barra atravessada aparece dos dois lados) e embaixo
  sideC(
    b,
    [
      [0.27, -0.016],
      [0.27, 0.0145],
      [0.4, 0.0145],
      [0.4, -0.012],
      [0.396, -0.016],
    ],
    0.028,
    W.brGuard,
    at(0, 0),
    0.0014,
  );
  box(b, 0.122, 0.009, 0.0326, W.rail, at(0.334, 0.0005));
  if (F) {
    const n = cine() ? 13 : 9;
    for (let i = 0; i < n; i++) box(b, 0.0034, 0.0094, 0.0332, W.slot, at(0.278 + (i * 0.112) / (n - 1), 0.0005));
  } else box(b, 0.116, 0.0018, 0.0332, W.slot, at(0.334, 0.0005));
  box(b, 0.11, 0.0045, 0.016, W.rail, at(0.338, -0.0185));
  if (cine()) for (let i = 0; i < 7; i++) box(b, 0.0034, 0.0016, 0.0166, W.slot, at(0.29 + i * 0.016, -0.021));
  if (F) box(b, 0.012, 0.012, 0.012, W.brPoly, at(0.36, -0.024));
  // bloco de gases com a massa de mira alta (as orelhas de proteção no Ultra) e o cano exposto
  box(b, 0.024, 0.024, 0.022, GUN_METAL, at(0.414, 0.002));
  box(b, 0.014, 0.012, 0.016, W.rail, at(0.416, 0.02));
  if (F) {
    box(b, 0.0035, 0.014, 0.0035, W.rail, at(0.417, 0.032));
    for (const s of [-1, 1]) box(b, 0.008, 0.014, 0.002, W.rail, at(0.417, 0.031, s * 0.006));
  }
  cyl(b, 0.0055, 0.0055, 0.03, W.barrel, at(0.44, 0), [0, 0, Math.PI / 2], 6);
  // freio de boca com as janelas
  lathe(
    b,
    [
      [0.448, 0.0065],
      [0.45, 0.0088],
      [0.47, 0.0088],
      [0.472, 0.0066],
    ],
    W.muzzle,
    at(0, 0),
    F ? 7 : 6,
  );
  if (F) for (const dx of [0.455, 0.464]) box(b, 0.0045, 0.0105, 0.019, W.slot, at(dx, 0));
  // caixa inferior de polímero com o painel do seletor e o ponto laranja (dos dois lados), poço e guarda-mato em ângulo
  box(b, 0.13, 0.02, 0.027, W.brPoly, at(0.18, -0.014));
  // (uma caixa atravessada aparece dos dois lados)
  box(b, 0.026, 0.012, 0.0278, W.brPanel, at(0.152, -0.013));
  box(b, 0.0045, 0.0045, 0.0292, W.orange, at(0.144, -0.011));
  if (F) box(b, 0.01, 0.003, 0.0302, W.small, at(0.157, -0.009), [0, 0, 0.4]);
  b.convex(
    [
      [0.205, -0.004, -0.016],
      [0.205, -0.004, 0.016],
      [0.25, -0.004, -0.016],
      [0.25, -0.004, 0.016],
      [0.2, -0.036, -0.017],
      [0.2, -0.036, 0.017],
      [0.252, -0.036, -0.017],
      [0.252, -0.036, 0.017],
    ].map(([px, py, pz]) => at(px!, py!, pz!)),
    W.brPoly,
  );
  box(b, 0.048, 0.005, 0.009, W.brPoly, at(0.181, -0.04), [0, 0, 0.29]);
  if (F) box(b, 0.005, 0.016, 0.004, W.small, at(0.17, -0.031), [0, 0, 0.25]);
  // empunhadura angulosa com os sulcos dos dedos na frente
  sideC(
    b,
    [
      [0.0, 0.0],
      [0.03, 0.0],
      [0.024, -0.014],
      [0.027, -0.022],
      [0.021, -0.031],
      [0.022, -0.04],
      [0.015, -0.052],
      [-0.007, -0.052],
      [-0.007, -0.042],
      [0.0, -0.03],
    ],
    0.024,
    W.grip,
    at(0.128, -0.022),
  );
  // carregador curvo fumê, a janela e a base acompanhando a curva
  sideC(
    b,
    [
      [0, 0],
      [0.042, 0],
      [0.05, -0.03],
      [0.06, -0.062],
      [0.02, -0.069],
      [0.011, -0.034],
    ],
    0.022,
    W.brMag,
    at(0.206, -0.034),
  );
  box(b, 0.022, 0.026, 0.0226, W.brMagWin, at(0.234, -0.06), [0, 0, 0.12]);
  box(b, 0.046, 0.007, 0.026, W.brPoly, at(0.246, -0.105), [0, 0, 0.15]);
  // mira holográfica: base no trilho, caixa da bateria, janela aberta (laterais, teto e o vidro) e botões atrás
  box(b, 0.056, 0.006, 0.022, GUN_METAL, at(0.205, 0.025));
  box(b, 0.05, 0.011, 0.024, W.optic, at(0.207, 0.033));
  if (F) {
    for (const s of [-1, 1]) box(b, 0.046, 0.021, 0.0032, W.optic, at(0.21, 0.0475, s * 0.0106));
    box(b, 0.05, 0.004, 0.0244, W.optic, at(0.21, 0.0595));
    box(b, 0.0018, 0.018, 0.018, LENS, at(0.22, 0.0475));
  } else box(b, 0.046, 0.025, 0.024, W.optic, at(0.21, 0.049)); // no padrão, a janela vira um bloco (não aparece de longe)
  if (F) box(b, 0.004, 0.006, 0.014, W.small, at(0.182, 0.036));
  // lupa rebatível atrás: base, torre e o tubo com as lentes
  if (F) {
    box(b, 0.026, 0.006, 0.02, GUN_METAL, at(0.142, 0.025));
    box(b, 0.014, 0.012, 0.012, GUN_METAL, at(0.142, 0.033));
  } else box(b, 0.02, 0.018, 0.014, GUN_METAL, at(0.142, 0.031));
  cyl(b, 0.0095, 0.0095, 0.036, W.optic, at(0.142, 0.049), [0, 0, Math.PI / 2], 7);
  box(b, 0.0016, 0.014, 0.014, LENS, at(0.1155, 0.049));
  if (F) {
    cyl(b, 0.0112, 0.0105, 0.01, W.optic, at(0.121, 0.049), [0, 0, Math.PI / 2], 8);
    box(b, 0.0016, 0.013, 0.013, LENS, at(0.1605, 0.049));
    // alça de mira de reserva rebatida no trilho
    box(b, 0.012, 0.006, 0.014, W.rail, at(0.12, 0.0255));
  }
  return at(0.472, 0);
}

// ------------------------------------------------------------------ lança-rojão

/** Altura e afastamento do tubo do lança-rojão: apoiado no alto do ombro direito, ao lado do capacete. */
export const RPG_Y = 0.062;
export const RPG_Z = 0.105;

/**
 * Lança-rojão de ombro (13/12: desenho próprio, não é cópia de nenhuma arma real). Tubo grosso de compósito verde-oliva
 * com o rojão já dentro, cintas de metal, bocal traseiro em cone com a abertura escura, almofada de ombro e apoio de
 * rosto de borracha, empunhadura do gatilho e empunhadura da frente num trilho embaixo, mira de dia em bloco do lado
 * esquerdo com a ocular, alça de transporte em cima, quadro da mira rebatível na frente e a boca alargada com a ponta
 * cega do rojão aparecendo. ≈ 1,35 m. Devolve a boca do tubo (no mesmo lugar da arma antiga).
 */
export function launcher(b: PartBuilder): V3 {
  const y = RPG_Y;
  const z = RPG_Z;
  const F = fine();
  const p = (dx: number, dy = 0, dz = 0): V3 => [dx, y + dy, z + dz];
  // bocal traseiro em cone, com a abertura escura
  lathe(
    b,
    [
      [-0.27, 0.031],
      [-0.262, 0.032],
      [-0.228, 0.025],
      [-0.205, 0.0215],
    ],
    GUN_METAL,
    p(0),
    F ? 9 : 7,
  );
  cyl(b, 0.028, 0.028, 0.004, W.slot, p(-0.262), [0, 0, Math.PI / 2], F ? 9 : 7);
  // tubo, cintas e a faixa clara de marcação
  cyl(b, 0.021, 0.021, 0.78, W.tube, p(0.18), [0, 0, Math.PI / 2], F ? 10 : 8);
  for (const dx of F ? [-0.19, 0.27, 0.55] : [-0.19, 0.55]) cyl(b, 0.0235, 0.0235, 0.02, GUN_METAL, p(dx), [0, 0, Math.PI / 2], F ? 9 : 7);
  if (F) cyl(b, 0.0215, 0.0215, 0.012, W.stencil, p(0.46), [0, 0, Math.PI / 2], 10);
  // almofada de ombro e apoio de rosto (lado esquerdo)
  cyl(b, 0.026, 0.026, 0.12, W.pad, p(0), [0, 0, Math.PI / 2], 8);
  box(b, 0.1, 0.022, 0.012, W.pad, p(0.0, 0.006, -0.024));
  // trilho de baixo, empunhadura do gatilho (com o guarda-mato) e empunhadura da frente
  box(b, 0.15, 0.008, 0.016, GUN_METAL, p(0.135, -0.025));
  sideC(
    b,
    [
      [0, 0],
      [0.03, 0],
      [0.026, -0.03],
      [0.024, -0.062],
      [0.002, -0.066],
      [-0.006, -0.03],
    ],
    0.022,
    W.grip,
    p(0.103, -0.028),
  );
  if (F) {
    box(b, 0.034, 0.004, 0.01, GUN_METAL, p(0.148, -0.052));
    box(b, 0.004, 0.022, 0.01, GUN_METAL, p(0.165, -0.042));
    box(b, 0.004, 0.014, 0.004, W.small, p(0.14, -0.038), [0, 0, 0.3]);
  }
  sideC(
    b,
    [
      [0, 0],
      [0.024, 0],
      [0.021, -0.05],
      [0.002, -0.05],
    ],
    0.02,
    W.grip,
    p(0.178, -0.028),
  );
  // mira de dia em bloco do lado esquerdo, presa numa ponte; ocular de borracha atrás e o vidro na frente
  box(b, 0.03, 0.012, 0.026, GUN_METAL, p(0.13, 0.008, -0.026));
  sideC(
    b,
    [
      [0.08, 0.0],
      [0.08, 0.026],
      [0.162, 0.026],
      [0.18, 0.012],
      [0.18, 0.0],
    ],
    0.026,
    W.sight,
    p(0, 0.012, -0.046),
  );
  cyl(b, 0.011, 0.012, 0.018, W.pad, p(0.071, 0.025, -0.046), [0, 0, Math.PI / 2], F ? 8 : 6);
  box(b, 0.0018, 0.012, 0.018, LENS, p(0.181, 0.018, -0.046));
  // alça de transporte em cima
  box(b, 0.13, 0.008, 0.014, W.tubeDark, p(0.27, 0.044));
  for (const dx of [0.215, 0.325]) box(b, 0.012, 0.024, 0.012, W.tubeDark, p(dx, 0.03));
  // quadro da mira rebatível na frente (erguido) e o pino de trás
  for (const s of [-1, 1]) box(b, 0.004, 0.026, 0.003, GUN_METAL, p(0.5, 0.032, s * 0.009));
  box(b, 0.004, 0.003, 0.021, GUN_METAL, p(0.5, 0.0445));
  if (F) box(b, 0.014, 0.008, 0.014, GUN_METAL, p(0.5, 0.022));
  if (F) box(b, 0.008, 0.012, 0.008, GUN_METAL, p(0.04, 0.026));
  // boca alargada e a ponta cega do rojão
  lathe(
    b,
    [
      [0.565, 0.0215],
      [0.592, 0.0255],
      [0.605, 0.0265],
      [0.605, 0.0225],
      [0.59, 0.0205],
    ],
    GUN_METAL,
    p(0),
    F ? 10 : 8,
  );
  lathe(
    b,
    [
      [0.55, 0.019],
      [0.575, 0.016],
      [0.592, 0.009],
      [0.598, 0],
    ],
    W.nose,
    p(0),
    F ? 9 : 7,
  );
  if (F) box(b, 0.008, 0.006, 0.008, W.small, p(-0.12, -0.024));
  return p(0.605);
}

/**
 * Rojão de reserva do municiador: o mesmo do lança-rojão, guardado no estojo selado de compósito (tampas de borracha e a
 * cinta), em pé nas costas. `pos` é o centro de baixo do estojo.
 */
export function rocketCase(b: PartBuilder, pos: V3): void {
  const [x, y, z] = pos;
  cyl(b, 0.024, 0.024, 0.25, W.tube, [x, y + 0.125, z], undefined, fine() ? 8 : 7);
  const n = fine() ? 8 : 7;
  for (const dy of [0.008, 0.242]) cyl(b, 0.026, 0.026, 0.018, W.pad, [x, y + dy, z], undefined, n);
  if (fine()) {
    cyl(b, 0.0255, 0.0255, 0.014, GUN_METAL, [x, y + 0.15, z], undefined, 8);
    box(b, 0.012, 0.05, 0.008, W.pad, [x - 0.026, y + 0.125, z]);
  }
}

/** Uma arma sozinha, com o acabamento das peças do soldado (para os testes e para a bancada de inspeção). */
export function weaponGeometry(kind: 'hk416' | 'bren2' | 'launcher'): {
  geo: THREE.BufferGeometry;
  muzzle: V3;
} {
  const b = new PartBuilder();
  const muzzle = kind === 'hk416' ? hk416(b, [0, 0, 0]) : kind === 'bren2' ? bren2(b, [0, 0, 0]) : launcher(b);
  return { geo: finishSoldierPart(b.build()), muzzle };
}
