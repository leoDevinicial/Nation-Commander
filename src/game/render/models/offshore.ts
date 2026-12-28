import * as THREE from 'three';
import type { BuildingModel, ModelAnim } from './buildingModels.ts';
import { bar, keg } from './epochBarracks.ts';
import { IRON } from './epochHomeKit.ts';
import { lamp } from './epochCivic.ts';
import { roofX } from './epochTrade.ts';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { railing, strut } from './rigging.ts';

/**
 * Plataforma de Petróleo (3.6.0, `docs/PETROLEO_NO_MAR_E_ENERGIA.md`). O nível do mar fica em y = −0,25 e as pernas descem
 * até o fundo. A leitura de longe vem de três formas: as pernas em X sobre a água, a torre de perfuração e a tocha acesa na
 * ponta da lança. A de hoje é uma jaqueta de aço comum; a da Grande Guerra, uma torre de madeira sobre estacas, como as
 * que já trabalhavam em lagos rasos nos anos 1910. Desenho do jogo, sem uma plataforma real de modelo.
 */
type V3 = [number, number, number];
type Built = Omit<BuildingModel, 'detail'>;
/** Fundo das pernas (some na água) e altura do convés. */
const FOOT = -2.6;
const DECK = 1.25;

const YELLOW = '#d8a326';
const YELLOW_DARK = '#a97b1c';
const STEEL = '#8f979d';
const STEEL_DARK = '#5a6167';
const DECKING = '#6d7276';
const WHITE = '#e9ebe7';
const RUST = '#8a5a3e';

/** Torre treliçada que fecha para cima, com escoras cruzadas em cada lance. */
function derrick(b: PartBuilder, x: number, z: number, y0: number, h: number, half: number, top: number, color: string, brace: string, t: number): void {
  const at = (sx: number, sz: number, k: number): V3 => {
    const w = half + (top - half) * k;
    return [x + sx * w, y0 + h * k, z + sz * w];
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) strut(b, at(sx, sz, 0), at(sx, sz, 1), t, color);
  const steps = [0, 0.27, 0.5, 0.7, 0.87, 1];
  for (let i = 1; i < steps.length; i++) {
    const [p, q] = [steps[i - 1]!, steps[i]!];
    for (const s of [-1, 1]) {
      strut(b, at(-1, s, q), at(1, s, q), t * 0.7, brace);
      strut(b, at(s, -1, q), at(s, 1, q), t * 0.7, brace);
      strut(b, at(-s, s, p), at(s, s, q), t * 0.55, brace);
      strut(b, at(s, -s, p), at(s, s, q), t * 0.55, brace);
    }
  }
}

export function buildOilPlatform(): Built {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  // jaqueta: quatro pernas que abrem para baixo, com escoras em X acima da água
  const leg = (sx: number, sz: number, y: number): V3 => {
    const w = 1.32 + (DECK - y) * 0.09;
    return [sx * w, y, sz * w];
  };
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      strut(b, leg(sx, sz, FOOT), leg(sx, sz, DECK), 0.27, YELLOW, true);
      const [x, , z] = leg(sx, sz, 0);
      b.cyl(0.2, 0.2, 0.16, YELLOW_DARK, [x, 0.02, z], undefined, 8);
      b.cyl(0.21, 0.21, 0.1, RUST, [leg(sx, sz, -0.2)[0], -0.2, leg(sx, sz, -0.2)[2]], undefined, 8);
    }
  for (const s of [-1, 1]) {
    for (const [p, q] of [[-1, 1], [1, -1]] as const) {
      strut(b, leg(p, s, -0.35), leg(q, s, DECK - 0.12), 0.09, YELLOW_DARK, true);
      strut(b, leg(s, p, -0.35), leg(s, q, DECK - 0.12), 0.09, YELLOW_DARK, true);
    }
    strut(b, leg(-1, s, 0.1), leg(1, s, 0.1), 0.09, YELLOW_DARK, true);
    strut(b, leg(s, -1, 0.1), leg(s, 1, 0.1), 0.09, YELLOW_DARK, true);
  }
  // tubos condutores dos poços, no meio da jaqueta, e o atracadouro com a escada
  for (const [x, z] of [[-0.42, -0.42], [-0.15, -0.42], [-0.42, -0.15], [-0.15, -0.15]] as const) strut(b, [x, FOOT, z], [x, DECK, z], 0.1, STEEL_DARK, true);
  b.box(0.95, 0.07, 0.34, DECKING, [0.2, 0.04, 1.66]);
  for (const x of [-0.2, 0.2, 0.6]) b.box(0.08, 0.3, 0.08, '#2b2d30', [x, -0.08, 1.8]);
  strut(b, [0.62, 0.06, 1.62], [1.3, DECK, 1.62], 0.16, STEEL_DARK);

  // convés principal, viga de borda, faixa da nação e guarda-corpo
  b.box(3.3, 0.16, 3.3, STEEL_DARK, [0, DECK, 0]);
  b.box(3.42, 0.06, 3.42, DECKING, [0, DECK + 0.1, 0]);
  for (const s of [-1, 1]) {
    a.box(3.44, 0.15, 0.03, '#ffffff', [0, DECK - 0.01, s * 1.67]);
    a.box(0.03, 0.15, 3.44, '#ffffff', [s * 1.67, DECK - 0.01, 0]);
  }
  const T = DECK + 0.13;
  railing(b, [-1.66, 1.66], [1.66, 1.66], T, 0.2, YELLOW, 6);
  railing(b, [1.66, -1.66], [1.66, 1.66], T, 0.2, YELLOW, 6);
  railing(b, [-1.66, -1.66], [-1.66, 1.66], T, 0.2, YELLOW, 6);

  // torre de perfuração sobre a subestrutura, com a casa do sondador e o tubo de lama
  b.box(1.15, 0.34, 1.15, STEEL, [-0.35, T + 0.17, -0.35]);
  b.box(1.22, 0.05, 1.22, STEEL_DARK, [-0.35, T + 0.36, -0.35]);
  derrick(b, -0.35, -0.35, T + 0.38, 2.62, 0.46, 0.13, WHITE, '#c23a2c', 0.07);
  b.box(0.34, 0.1, 0.34, STEEL_DARK, [-0.35, T + 3.05, -0.35]);
  b.sphere(0.05, '#d8322a', [-0.35, T + 3.14, -0.35], undefined, 6);
  strut(b, [-0.35, T + 0.4, -0.35], [-0.35, T + 2.95, -0.35], 0.05, STEEL_DARK, true);
  b.box(0.36, 0.3, 0.3, YELLOW, [-0.35, T + 0.54, 0.02]);
  g.box(0.28, 0.12, 0.02, '#ffffff', [-0.35, T + 0.6, 0.18]);
  b.box(0.5, 0.05, 0.34, '#4a4f54', [-1.2, T + 0.12, -0.35], [0, 0, -0.35]); // rampa dos tubos
  for (let i = 0; i < 5; i++) strut(b, [-1.52, T + 0.05 + (i % 2) * 0.05, -0.75 + i * 0.07], [-1.52, T + 0.05 + (i % 2) * 0.05, 0.25 + i * 0.07], 0.05, STEEL, true);

  // módulo de processo: vasos, tubulação e gerador próprio
  for (const [z, c] of [[-1.35, WHITE], [-1.02, STEEL]] as const) {
    b.cyl(0.14, 0.14, 0.95, c, [0.98, T + 0.24, z], [0, 0, Math.PI / 2], 10);
    for (const s of [-1, 1]) {
      b.sphere(0.14, c, [0.98 + s * 0.475, T + 0.24, z], [0.4, 1, 1], 8);
      b.box(0.06, 0.14, 0.24, STEEL_DARK, [0.98 + s * 0.3, T + 0.07, z]);
    }
  }
  strut(b, [0.5, T + 0.24, -1.2], [0.2, T + 0.3, -0.6], 0.05, '#c23a2c', true);
  b.box(0.5, 0.34, 0.34, '#3f6d86', [1.3, T + 0.17, -0.5]);
  b.cyl(0.05, 0.05, 0.42, STEEL_DARK, [1.46, T + 0.5, -0.5], undefined, 6);

  // alojamento branco de dois andares, com janelas, e o heliponto na cor da nação por cima
  b.box(1.15, 0.72, 0.85, WHITE, [0.95, T + 0.36, 0.55]);
  for (const y of [0.22, 0.54]) {
    g.box(1.0, 0.11, 0.02, '#ffffff', [0.95, T + y, 0.985]);
    g.box(0.02, 0.11, 0.7, '#ffffff', [1.535, T + y, 0.55]);
  }
  b.box(1.19, 0.04, 0.89, STEEL, [0.95, T + 0.38, 0.55]);
  const hx = 0.98;
  const hz = 0.82;
  const hy = T + 0.93;
  for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.45], [0.4, 0.45]] as const) strut(b, [hx + x * 0.8, T + 0.7, hz + z * 0.6], [hx + x, hy - 0.02, hz + z], 0.05, STEEL_DARK);
  b.cyl(0.78, 0.74, 0.06, DECKING, [hx, hy, hz], [0, Math.PI / 8, 0], 8);
  a.cyl(0.62, 0.62, 0.012, '#ffffff', [hx, hy + 0.034, hz], [0, Math.PI / 8, 0], 8);
  b.cyl(0.52, 0.52, 0.012, '#3b4145', [hx, hy + 0.038, hz], [0, Math.PI / 8, 0], 8);
  for (const s of [-1, 1]) b.box(0.07, 0.012, 0.46, WHITE, [hx + s * 0.14, hy + 0.045, hz]);
  b.box(0.24, 0.012, 0.07, WHITE, [hx, hy + 0.045, hz]);
  // baleeiras laranja penduradas na borda
  for (const z of [0.2, 0.75]) b.sphere(0.13, '#e2641f', [1.76, T + 0.02, z], [0.75, 0.75, 1.5], 7);
  for (const z of [0.2, 0.75]) b.box(0.2, 0.03, 0.03, STEEL_DARK, [1.7, T + 0.18, z]);

  // lança da tocha, para fora da plataforma, com a chama
  const tip: V3 = [-1.92, T + 1.15, 1.92];
  for (const [x, z] of [[-1.5, 1.2], [-1.2, 1.5]] as const) strut(b, [x, T, z], tip, 0.05, YELLOW, true);
  strut(b, [-1.5, T + 0.02, 1.5], tip, 0.04, '#c23a2c', true);
  for (const k of [0.3, 0.6]) strut(b, [-1.5 - 0.42 * k, T + 1.15 * k, 1.2 + 0.72 * k], [-1.2 - 0.72 * k, T + 1.15 * k, 1.5 + 0.42 * k], 0.035, YELLOW_DARK, true);
  b.cyl(0.075, 0.05, 0.12, STEEL_DARK, [tip[0], tip[1] + 0.04, tip[2]], undefined, 7);
  b.add(new THREE.IcosahedronGeometry(0.12, 0), '#ffb03a', { pos: [tip[0], tip[1] + 0.2, tip[2]], scale: [0.8, 1.5, 0.8] });
  b.add(new THREE.IcosahedronGeometry(0.07, 0), '#ffe28a', { pos: [tip[0], tip[1] + 0.15, tip[2]], scale: [0.9, 1.3, 0.9] });

  // guindaste de pedestal, girando devagar
  b.cyl(0.11, 0.14, 0.62, YELLOW, [-1.15, T + 0.31, 1.0], undefined, 8);
  const crane = layers();
  crane.body.box(0.34, 0.24, 0.28, YELLOW, [-0.04, 0.14, 0]);
  crane.glass.box(0.02, 0.1, 0.2, '#ffffff', [0.135, 0.17, 0]);
  for (const s of [-1, 1]) strut(crane.body, [0.1, 0.12, s * 0.08], [1.15, 0.75, s * 0.03], 0.045, YELLOW);
  for (const k of [0.25, 0.5, 0.75]) strut(crane.body, [0.1 + 1.05 * k, 0.12 + 0.63 * k, -0.07], [0.1 + 1.05 * k, 0.12 + 0.63 * k, 0.07], 0.03, YELLOW_DARK);
  strut(crane.body, [1.15, 0.75, 0], [1.15, 0.2, 0], 0.018, '#26282b', true);
  crane.body.box(0.06, 0.08, 0.06, '#c23a2c', [1.15, 0.17, 0]);
  const anims: ModelAnim[] = [{ layers: crane.build(), pivot: [-1.15, T + 0.62, 1.0], motion: { kind: 'swing', axis: 'y', amp: 0.9, speed: 0.22 } }];
  return { base: l.build(), moving: null, anims, height: 4.6, smoke: [[tip[0], tip[1] + 0.35, tip[2]]] };
}

const WOOD = '#7d6248';
const WOOD_DARK = '#574332';
const WOOD_LIGHT = '#98805f';
const ZINC = '#7c8180';

/** Grande Guerra: torre de madeira e casa de bombas sobre estacas, com o batelão dos barris encostado. Igual para todos os países. */
export function epochOilPlatform(): BuildingModel {
  const l = layers();
  const small = layers();
  const { body: b, accent: a } = l;
  const d = small.body;
  const D = 0.72;
  // estacas em grade, amarradas por travessas e escoras
  const at = [-1.55, -0.55, 0.5, 1.55];
  for (const [i, x] of at.entries())
    for (const [k, z] of at.entries()) {
      strut(b, [x + (((i * 3 + k) % 3) - 1) * 0.03, FOOT, z], [x, D, z], 0.15, (i + k) % 2 ? WOOD_DARK : '#4b3a2c', true);
    }
  for (const s of [-1.55, 1.55]) {
    strut(b, [-1.55, 0.12, s], [1.55, 0.12, s], 0.08, WOOD_DARK);
    strut(b, [s, 0.12, -1.55], [s, 0.12, 1.55], 0.08, WOOD_DARK);
    strut(b, [-1.55, -0.3, s], [-0.55, D, s], 0.06, WOOD_DARK);
    strut(b, [1.55, -0.3, s], [0.5, D, s], 0.06, WOOD_DARK);
    strut(b, [s, -0.3, -1.55], [s, D, -0.55], 0.06, WOOD_DARK);
    strut(b, [s, -0.3, 1.55], [s, D, 0.5], 0.06, WOOD_DARK);
  }
  // tablado de pranchas
  for (let i = 0; i < 9; i++) b.box(3.5, 0.08, 0.36, i % 2 ? WOOD : WOOD_LIGHT, [0, D + 0.04, -1.56 + i * 0.39]);
  const T = D + 0.08;
  a.box(3.52, 0.09, 0.03, '#ffffff', [0, D, 1.77]);
  a.box(3.52, 0.09, 0.03, '#ffffff', [0, D, -1.77]);
  railing(b, [-1.7, -1.7], [1.7, -1.7], T, 0.26, WOOD_DARK, 6);
  railing(b, [-1.7, -1.7], [-1.7, 0.6], T, 0.26, WOOD_DARK, 4);
  // torre de madeira, a faixa da nação e a roldana da coroa
  derrick(b, 0.55, -0.55, T, 2.85, 0.72, 0.2, WOOD, WOOD_LIGHT, 0.09);
  b.box(0.56, 0.06, 0.56, WOOD_DARK, [0.55, T + 2.88, -0.55]);
  a.box(0.58, 0.1, 0.58, '#ffffff', [0.55, T + 2.78, -0.55]);
  b.cyl(0.13, 0.13, 0.06, IRON, [0.55, T + 3.04, -0.55], [Math.PI / 2, 0, 0], 10);
  strut(b, [0.55, T + 0.3, -0.44], [0.55, T + 3.0, -0.44], 0.03, IRON, true);
  b.cyl(0.1, 0.13, 0.36, IRON, [0.55, T + 0.18, -0.55], undefined, 8);
  // casa de bombas de tábuas com telhado de zinco e a chaminé de ferro da caldeira
  b.box(1.15, 0.62, 0.95, WOOD, [-0.95, T + 0.31, -0.75]);
  b.gable(1.15, 0.95, 0.28, WOOD, [-0.95, T + 0.62, -0.75]);
  roofX(b, -0.95, T + 0.62, -0.75, 1.15, 0.95, 0.28, ZINC, '#5f6463');
  b.box(0.28, 0.46, 0.03, WOOD_DARK, [-0.95, T + 0.23, -0.265]);
  l.glass.box(0.2, 0.18, 0.02, '#ffffff', [-0.6, T + 0.36, -0.265]);
  b.cyl(0.075, 0.09, 1.3, IRON, [-1.3, T + 1.1, -0.95], undefined, 8);
  b.cyl(0.11, 0.08, 0.08, IRON, [-1.3, T + 1.77, -0.95], undefined, 8);
  // balancim que bombeia ao lado da torre
  for (const s of [-1, 1]) bar(b, [-0.12, T, -0.55 + s * 0.16], [-0.12, T + 0.78, -0.55], 0.08, WOOD_DARK);
  const beam = layers();
  beam.body.box(1.3, 0.12, 0.1, WOOD, [0.02, 0.03, 0]);
  bar(beam.body, [0.64, 0, 0], [0.64, -0.5, 0], 0.03, IRON);
  bar(beam.body, [-0.56, 0, 0], [-0.56, -0.44, 0], 0.045, WOOD_LIGHT);
  // dornas de óleo e barris
  for (const [x, z, r, h] of [[-0.95, 0.7, 0.42, 0.68], [0.05, 0.85, 0.34, 0.52]] as const) {
    b.cyl(r, r * 1.06, h, WOOD_LIGHT, [x, T + h / 2, z], undefined, 12);
    for (const t of [0.14, 0.52, 0.88]) b.cyl(r * (1.075 - 0.06 * t), r * (1.08 - 0.06 * t), 0.035, IRON, [x, T + h * t, z], undefined, 12);
    b.cyl(r * 0.9, r * 0.9, 0.02, '#1d1a18', [x, T + h + 0.005, z], undefined, 12);
  }
  bar(b, [0.4, T + 0.36, -0.3], [0.05, T + 0.5, 0.6], 0.06, IRON);
  for (const [x, z] of [[0.75, 1.3], [0.98, 1.34], [1.2, 1.28], [0.85, 1.08]] as const) keg(d, x, z, T);
  // guincho de madeira e o batelão encostado
  bar(b, [1.4, T, 0.75], [1.4, T + 0.95, 0.75], 0.08, WOOD_DARK);
  bar(b, [1.4, T + 0.92, 0.75], [1.95, T + 0.7, 1.25], 0.06, WOOD);
  strut(d, [1.95, T + 0.7, 1.25], [1.95, 0.2, 1.25], 0.02, IRON, true);
  b.box(0.42, 0.2, 1.25, '#4d3b2d', [1.93, -0.16, 0.75]);
  b.box(0.34, 0.03, 1.15, WOOD, [1.93, -0.05, 0.75]);
  for (const z of [0.45, 0.75, 1.05]) keg(d, 1.93, z, -0.04);
  lamp(d, small.glass, 1.5, -1.45, T);
  const parts: ModelLayers = l.build();
  return {
    base: parts,
    detail: small.build(),
    moving: null,
    height: 4.1,
    tone: 'epoch',
    smoke: [[-1.3, T + 1.85, -0.95]],
    anims: [{ layers: beam.build(), pivot: [-0.12, T + 0.8, -0.55], motion: { kind: 'swing', axis: 'z', amp: 0.16, speed: 1.6 } }],
  };
}
