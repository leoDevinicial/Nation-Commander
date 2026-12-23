import * as THREE from 'three';
import { finish1917, rivets, tyreAndRim } from './epochVehicleKit.ts';
import { layers, PartBuilder, type ModelLayers } from './kit.ts';
import { paint, type V3 } from './soldierPrims.ts';
import { ammoStack, type TowedGun } from './towedGuns.ts';
import { ALONG_X, ALONG_Z, bore, box, crate, cyl, finishGear, lathe, prism } from './vehicleKit.ts';

/**
 * Obuseiro de cerco BL de 9,2 polegadas, da Primeira Grande Guerra (23/12, `docs/VEICULOS_EPOCA.md`), pela imagem de
 * referência do responsável pelo projeto (sem o número de série e a marca pintados: nunca há letra nem insígnia).
 *
 * O que se reconhece de longe: o tubo curto e muito grosso erguido entre duas chapas altas em triângulo, com o volante do
 * lado, sobre a plataforma de vigas de aço deitada no chão.
 *
 * A peça real não tem rodas: viajava desmontada em carretas. No jogo ela viaja inteira, erguida em duas rodas de aço e com um
 * cambão; ao montar, a plataforma desce ao chão, o cambão entra nela e as rodas ficam deitadas ao lado.
 *
 * Referencial da peça montada: chão em y = 0, +x = para onde atira.
 */

const OLIVE = paint('#6d7250', 'armor');
const OLIVE_DK = paint('#5b6044', 'armor');
const STEEL_DK = paint('#4a4d3c', 'metal');
const TUBE = paint('#656a4b', 'gunmetal');

/** Plataforma: meio comprimento, meia largura (vigas de lado) e altura. */
const PLAT = { l: 0.98, w: 0.42, h: 0.2 };
/** Centro do giro: à frente do meio da plataforma, porque as chapas se estendem para trás. */
const PIVOT: V3 = [0.4, PLAT.h, 0];
/** Munhão, no referencial da parte de cima. */
const TRUNNION: V3 = [-0.04, 0.88, 0];
const CHEEK = 0.27;
const TUBE_END = 1.42;
const WHEEL = { r: 0.25, w: 0.11, z: 0.56, lift: 0.18 };
const BAR = { len: 0.82, lift: 0.22 };

// ------------------------------------------------------------------ plataforma

function buildBase(): ModelLayers {
  const l = layers();
  const b = l.body;
  const { l: L, w: W, h: H } = PLAT;
  for (const s of [-1, 1]) {
    // viga em I de cada lado: alma recuada, abas e as nervuras de reforço
    box(b, L * 2, H - 0.05, 0.03, OLIVE_DK, [0, H / 2, s * (W - 0.02)]);
    for (const y of [0.015, H - 0.015]) box(b, L * 2, 0.03, 0.11, OLIVE, [0, y, s * W]);
    for (let k = 0; k < 5; k++) box(b, 0.03, H - 0.05, 0.05, OLIVE, [-0.68 + k * 0.34, H / 2, s * (W + 0.025)]);
    for (const x of [-0.8, -0.5, 0.5, 0.8]) cyl(b, 0.016, 0.016, 0.03, STEEL_DK, [x, H / 2, s * (W + 0.005)], ALONG_Z, 6);
  }
  // vigas de ponta, mais largas que a plataforma, com o olhal de içar e o parafuso
  for (const e of [-1, 1]) {
    crate(b, 0.17, H + 0.015, W * 2 + 0.24, 0.016, OLIVE, [e * L, (H + 0.015) / 2, 0]);
    for (const s of [-1, 1]) {
      box(b, 0.03, 0.12, 0.035, OLIVE_DK, [e * (L - 0.02), H + 0.065, s * (W + 0.03)]);
      cyl(b, 0.032, 0.032, 0.02, STEEL_DK, [e * L, H / 2, s * (W + 0.125)], ALONG_Z, 6);
    }
  }
  box(b, L * 2 - 0.1, 0.02, W * 2 - 0.08, OLIVE_DK, [0, H - 0.03, 0]);
  // cor da nação: a alma das vigas entre as nervuras do meio e a tampa da viga de trás (lê de cima)
  for (const s of [-1, 1]) for (const x of [-0.17, 0.17]) l.accent.box(0.27, 0.075, 0.006, '#ffffff', [x, H / 2, s * (W - 0.002)]);
  l.accent.box(0.1, 0.006, W * 2 + 0.06, '#ffffff', [-L, H + 0.018, 0]);
  return finish1917(l.build());
}

/** Cambão de reboque (só na marcha; montada, fica recolhido dentro da plataforma). Aponta para -x da dobradiça. */
function buildBar(): ModelLayers {
  const l = layers();
  box(l.body, BAR.len - 0.04, 0.06, 0.08, OLIVE_DK, [-BAR.len / 2 + 0.02, 0, 0]);
  l.body.add(new THREE.TorusGeometry(0.036, 0.012, 5, 8), STEEL_DK, { pos: [-BAR.len, 0, 0], rot: [Math.PI / 2, 0, 0] });
  return finish1917(l.build());
}

/** Roda de transporte: aro de aço com oito raios chatos. */
function buildWheel(side: number): THREE.BufferGeometry {
  const b = new PartBuilder();
  tyreAndRim(b, WHEEL.r, WHEEL.w, OLIVE_DK);
  for (let k = 0; k < 4; k++) box(b, (WHEEL.r - 0.06) * 2, 0.034, 0.026, OLIVE, [0, 0, 0], [0, 0, (k / 4) * Math.PI]);
  cyl(b, 0.055, 0.055, WHEEL.w * 0.9, STEEL_DK, [0, 0, side * 0.01], ALONG_Z, 8);
  return finishGear(b.build());
}

// ------------------------------------------------------------------ parte que gira

function buildUpper(): ModelLayers {
  const l = layers();
  const b = l.body;
  // mesa de giro: tambor parafusado e o anel de cima
  cyl(b, 0.37, 0.39, 0.13, OLIVE_DK, [0, 0.065, 0], undefined, 12);
  cyl(b, 0.33, 0.35, 0.07, OLIVE, [0, 0.165, 0], undefined, 12);
  for (let k = 0; k < 12; k++) {
    const a = ((k + 0.5) / 12) * Math.PI * 2;
    box(b, 0.022, 0.03, 0.03, STEEL_DK, [Math.cos(a) * 0.372, 0.085, Math.sin(a) * 0.372], [0, -a, 0]);
  }
  const base = 0.2;
  for (const s of [-1, 1]) {
    const z0 = s * (CHEEK - 0.018);
    const z1 = s * (CHEEK + 0.018);
    // chapa em triângulo: a rampa comprida atrás, o ombro na frente e a cauda baixa
    prism(
      b,
      [
        [-0.17, 0.84],
        [-0.1, 0.93],
        [0.04, 0.93],
        [0.1, 0.84],
        [0.3, base + 0.36],
        [0.3, base],
        [-0.46, base],
        [-0.76, 0.33],
      ],
      z0,
      z1,
      OLIVE,
    );
    prism(
      b,
      [
        [0.298, base + 0.36],
        [0.4, base + 0.31],
        [0.4, base],
        [0.298, base],
      ],
      z0,
      z1,
      OLIVE,
    );
    prism(
      b,
      [
        [-0.759, 0.33],
        [-0.45, base],
        [-0.98, 0.07],
        [-1.28, 0.07],
        [-1.28, 0.13],
        [-0.98, 0.19],
      ],
      z0,
      z1,
      OLIVE,
    );
    // aba da beira de trás (dá espessura à rampa) e a cantoneira de baixo
    box(b, 0.79, 0.022, 0.075, OLIVE_DK, [-0.47, 0.595, s * CHEEK], [0, 0, 0.714]);
    box(b, 0.76, 0.028, 0.06, OLIVE_DK, [0.02, base + 0.014, s * (CHEEK + 0.03)]);
    // munhão: mancal com a capa por cima e a tampa de oito lados
    cyl(b, 0.115, 0.115, 0.05, OLIVE_DK, [TRUNNION[0], TRUNNION[1], s * (CHEEK + 0.025)], ALONG_Z, 8);
    cyl(b, 0.075, 0.08, 0.035, OLIVE, [TRUNNION[0], TRUNNION[1], s * (CHEEK + 0.062)], [(s * Math.PI) / 2, 0, 0], 8);
    crate(b, 0.13, 0.075, 0.085, 0.012, OLIVE, [TRUNNION[0] + 0.03, 1.005, s * CHEEK]);
    // volante de elevação: aro, cinco raios e o suporte embaixo
    const hw: V3 = [0.04, 0.5, s * (CHEEK + 0.085)];
    b.add(new THREE.TorusGeometry(0.142, 0.015, 4, 14), OLIVE_DK, { pos: hw });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.3;
      box(b, 0.13, 0.034, 0.016, OLIVE, [hw[0] + Math.cos(a) * 0.07, hw[1] + Math.sin(a) * 0.07, hw[2]], [0, 0, a]);
    }
    cyl(b, 0.032, 0.032, 0.04, STEEL_DK, hw, ALONG_Z, 7);
    cyl(b, 0.022, 0.022, 0.08, STEEL_DK, [hw[0], hw[1], s * (CHEEK + 0.045)], ALONG_Z, 6);
    crate(b, 0.1, 0.09, 0.05, 0.01, OLIVE_DK, [0.05, 0.31, s * (CHEEK + 0.035)]);
    // caixinhas de lado e as fileiras de rebites
    box(b, 0.04, 0.07, 0.03, OLIVE_DK, [-0.19, 0.31, s * (CHEEK + 0.03)]);
    box(b, 0.055, 0.035, 0.03, OLIVE_DK, [0.24, 0.4, s * (CHEEK + 0.03)]);
    rivets(b, [-0.64, 0.38, s * (CHEEK + 0.018)], [-0.22, 0.745, s * (CHEEK + 0.018)], 6, [0, 0, s], 0.011, OLIVE);
    // estribo do artilheiro, com a mão-francesa
    box(b, 0.34, 0.02, 0.13, OLIVE_DK, [-0.84, 0.3, s * (CHEEK + 0.08)]);
    box(b, 0.02, 0.11, 0.09, OLIVE_DK, [-0.82, 0.245, s * (CHEEK + 0.05)], [s * 0.5, 0, 0]);
    // alça da quina da frente
    for (const y of [base + 0.05, base + 0.3]) box(b, 0.1, 0.03, 0.03, OLIVE_DK, [0.44, y, s * (CHEEK + 0.01)]);
    box(b, 0.03, 0.28, 0.03, OLIVE_DK, [0.485, base + 0.175, s * (CHEEK + 0.01)]);
  }
  // travessa da frente (com o eixo saindo), piso e a cauda
  crate(b, 0.13, 0.3, CHEEK * 2 - 0.03, 0.016, OLIVE, [0.33, base + 0.15, 0]);
  cyl(b, 0.034, 0.034, 0.12, OLIVE_DK, [0.44, base + 0.13, 0.04], ALONG_X, 8);
  cyl(b, 0.045, 0.045, 0.03, STEEL_DK, [0.405, base + 0.13, 0.04], ALONG_X, 8);
  box(b, 0.7, 0.025, CHEEK * 2, OLIVE_DK, [-0.05, base + 0.012, 0]);
  box(b, 0.9, 0.02, CHEEK * 2, OLIVE_DK, [-0.84, 0.128, 0], [0, 0, 0.12]);
  crate(b, 0.06, 0.07, CHEEK * 2 + 0.1, 0.01, OLIVE, [-1.29, 0.1, 0]);
  // cilindro em pé atrás, do lado do artilheiro
  cyl(b, 0.05, 0.05, 0.15, OLIVE_DK, [-0.56, 0.72, -CHEEK + 0.06], undefined, 8);
  cyl(b, 0.058, 0.058, 0.025, OLIVE, [-0.56, 0.75, -CHEEK + 0.06], undefined, 8);
  cyl(b, 0.028, 0.034, 0.03, STEEL_DK, [-0.56, 0.81, -CHEEK + 0.06], undefined, 7);
  cyl(b, 0.02, 0.02, 0.24, STEEL_DK, [-0.56, 0.54, -CHEEK + 0.06], undefined, 6);
  box(b, 0.05, 0.05, 0.07, OLIVE_DK, [-0.56, 0.46, -CHEEK + 0.035]);
  // cor da nação: a capa dos munhões
  for (const s of [-1, 1]) l.accent.box(0.11, 0.006, 0.066, '#ffffff', [TRUNNION[0] + 0.03, 1.0455, s * CHEEK]);
  return finish1917(l.build());
}

/** Berço: calha embaixo do tubo, a braçadeira larga, o freio de recuo embaixo e o recuperador em cima. */
function buildCradle(): ModelLayers {
  const l = layers();
  const b = l.body;
  cyl(b, 0.05, 0.05, CHEEK * 2 - 0.02, STEEL_DK, [0, 0, 0], ALONG_Z, 8);
  for (const s of [-1, 1]) crate(b, 0.72, 0.1, 0.05, 0.012, OLIVE_DK, [0.2, -0.05, s * 0.158]);
  // braçadeira de oito lados com as orelhas parafusadas
  const strap = new THREE.LatheGeometry(
    [
      [0.15, -0.05],
      [0.185, -0.05],
      [0.185, 0.05],
      [0.15, 0.05],
    ].map(([r, x]) => new THREE.Vector2(r, x)),
    8,
  );
  strap.rotateY(Math.PI / 8);
  strap.rotateZ(-Math.PI / 2);
  b.add(strap, OLIVE, { pos: [0.55, 0, 0] });
  for (const s of [-1, 1]) {
    box(b, 0.08, 0.2, 0.035, OLIVE, [0.55, -0.16, s * 0.135]);
    cyl(b, 0.02, 0.02, 0.03, STEEL_DK, [0.55, -0.16, s * 0.158], ALONG_Z, 6);
    box(b, 0.24, 0.022, 0.045, OLIVE_DK, [0.7, 0.02, s * 0.145]);
  }
  // freio de recuo: cilindro grosso por baixo, em dois diâmetros
  cyl(b, 0.062, 0.062, 0.3, OLIVE_DK, [0.24, -0.235, 0], ALONG_X, 9);
  cyl(b, 0.088, 0.088, 0.46, OLIVE, [0.62, -0.235, 0], ALONG_X, 9);
  cyl(b, 0.098, 0.098, 0.05, OLIVE_DK, [0.83, -0.235, 0], ALONG_X, 9);
  // recuperador em cima, com o segundo cilindro curto e a estrela de aperto na frente
  cyl(b, 0.055, 0.055, 0.56, OLIVE, [0.24, 0.215, 0.03], ALONG_X, 8);
  cyl(b, 0.064, 0.064, 0.04, OLIVE_DK, [0.5, 0.215, 0.03], ALONG_X, 8);
  cyl(b, 0.046, 0.046, 0.24, OLIVE, [0.3, 0.306, 0.03], ALONG_X, 8);
  cyl(b, 0.05, 0.05, 0.03, OLIVE_DK, [0.4, 0.306, 0.03], ALONG_X, 8);
  crate(b, 0.12, 0.07, 0.16, 0.012, OLIVE_DK, [0.56, 0.205, 0]);
  for (let k = 0; k < 3; k++) box(b, 0.035, 0.16, 0.03, OLIVE, [0.62, 0.265, 0], [(k / 3) * Math.PI, 0, 0]);
  cyl(b, 0.034, 0.034, 0.09, STEEL_DK, [0.65, 0.265, 0], ALONG_X, 7);
  return finish1917(l.build());
}

/** Tubo (recua): grosso e facetado, com o anel da boca, a culatra e o gancho que puxa a haste do freio. */
function buildTube(): ModelLayers {
  const l = layers();
  const g = l.body;
  const X = TUBE_END;
  lathe(
    g,
    [
      [-0.36, 0],
      [-0.36, 0.13],
      [-0.33, 0.15],
      [0.5, 0.15],
      [0.62, 0.138],
      [X - 0.17, 0.122],
      [X - 0.16, 0.138],
      [X - 0.015, 0.138],
      [X, 0.125],
      [X, 0.088],
    ],
    TUBE,
    [0, 0, 0],
    10,
  );
  bore(g, X, 0.088, 0.24, 10);
  // culatra: bloco com a alavanca
  cyl(g, 0.1, 0.1, 0.06, STEEL_DK, [-0.38, 0, 0], ALONG_X, 9);
  box(g, 0.03, 0.18, 0.03, STEEL_DK, [-0.41, 0.03, 0.07], [0.6, 0, 0]);
  // gancho sob o tubo e a haste do freio
  crate(g, 0.3, 0.05, 0.13, 0.01, OLIVE, [1.02, -0.135, 0]);
  crate(g, 0.17, 0.08, 0.11, 0.01, OLIVE_DK, [0.98, -0.185, 0]);
  cyl(g, 0.034, 0.034, 0.24, STEEL_DK, [0.96, -0.235, 0], ALONG_X, 7);
  // cor da nação: uma cinta no tubo, atrás do anel da boca
  l.accent.add(new THREE.CylinderGeometry(0.126, 0.1275, 0.07, 10, 1, true), '#ffffff', { pos: [X - 0.25, 0, 0], rot: [0, 0, -Math.PI / 2] });
  return finish1917(l.build());
}

/** O obuseiro de 9,2 polegadas, montado como na referência. */
export function siegeHowitzer(): TowedGun {
  const ammo = layers();
  ammoStack(ammo.body, -1.15, 1.05, -0.35, 0.058, 0.3);
  const y = 0.1;
  return {
    base: buildBase(),
    foot: null,
    wheels: {
      axle: [0, WHEEL.r - WHEEL.lift, 0],
      r: WHEEL.r,
      w: WHEEL.w,
      z: WHEEL.z,
      raise: 0,
      tires: [buildWheel(-1), buildWheel(1)],
      aside: [0.42, 0.98],
    },
    lift: WHEEL.lift,
    trails: [{ layers: buildBar(), hinge: [PLAT.l, y, 0], fired: [Math.PI, 0], travel: [Math.PI, -BAR.lift], stow: BAR.len + 0.06 }],
    upper: { layers: buildUpper(), pivot: PIVOT, travel: 0 },
    cradle: { layers: buildCradle(), pivot: TRUNNION, fired: 0.42, travel: 0.2 },
    barrel: { layers: buildTube(), muzzle: [TUBE_END + 0.03, 0, 0], recoil: 0.26 },
    travelYaw: 0,
    hitch: [PLAT.l + Math.cos(BAR.lift) * BAR.len, y + Math.sin(BAR.lift) * BAR.len, 0],
    arc: Math.PI,
    // a peça pesa toneladas: a plataforma mal se mexe
    jolt: 0.75,
    stations: [
      [-1.5, 0.62, -0.45],
      [-1.5, -0.6, 0.4],
      [-0.75, -0.98, 0.35],
    ],
    ammo: finish1917(ammo.build()),
  };
}
