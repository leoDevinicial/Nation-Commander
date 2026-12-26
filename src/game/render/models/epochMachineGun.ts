import * as THREE from 'three';
import { layers, modelDetail, PartBuilder, type ModelLayers } from './kit.ts';
import { box, cyl, finishSoldierPart, limb, paint, type V3 } from './soldierPrims.ts';

/**
 * Metralhadora Vickers da equipe de 1914 (23/12, pelas três fotos de referência do responsável; `docs/INFANTARIA_EPOCA.md`):
 * camisa de água canelada com a tampa de latão e o bocal em copo, caixa da culatra preta com a manivela do lado direito,
 * bloco de alimentação de latão, punhos de pá em madeira, tripé de três pernas tubulares com o volante de elevação e a
 * caixa de madeira de onde a fita sobe. Sem inscrições (1 m ≈ 0,61, como os fuzis; camisa e pernas um pouco mais grossas
 * para a leitura de longe).
 *
 * Todas as peças têm a origem no eixo onde a arma apoia no tripé; `render/mgRig.ts` monta, desmonta e carrega.
 */
export interface MachineGunModel {
  gun: ModelLayers;
  /** Coluna do tripé com o arco e o volante de elevação. */
  post: ModelLayers;
  /** Uma perna deitada em +x, da dobradiça à sapata (`LEG_LEN`). */
  leg: ModelLayers;
  /** Caixa de munição aberta, com a base no chão. */
  box: ModelLayers;
  /** Um trecho da fita de lona com um cartucho (em pé, a fita sobe em +y). */
  link: ModelLayers;
  /** Meio dos punhos, boca do cano e entrada da fita no referencial da arma. */
  grips: V3;
  muzzle: V3;
  feed: V3;
  /** Tripé próprio (sapatas no chão, comprimento da perna deitada e a barra entre as de trás, que são as duas primeiras). */
  tripod?: { feet: [number, number][]; legLen: number; bar: ModelLayers };
  /** Lado da fita e do municiador: 1 = direita (padrão), −1 = esquerda. */
  side?: 1 | -1;
  /** Refrigerada a ar: nunca solta vapor. */
  air?: boolean;
  /** Quanto a arma treme no apoio a cada tiro (1 = Vickers). */
  kick?: number;
}

/** Eixo da arma acima do apoio, altura do apoio e a dobradiça das pernas (abaixo do apoio). */
export const AXIS = 0.045;
export const PIVOT_Y = 0.375;
export const HINGE = 0.185;
export const LEG_LEN = 0.3;
/** Sapatas no chão, a partir do apoio (x, z): duas à frente e a comprida atrás, entre as pernas do atirador. */
export const FEET: [number, number][] = [
  [0.19, 0.17],
  [0.19, -0.17],
  [-0.35, 0],
];

const BLACK = paint('#434643', 'gunmetal');
const JACKET = paint('#6a6850', 'gunmetal');
const GREEN = paint('#646b4d', 'gunmetal');
const COPPER = paint('#9a7350', 'metal');
const BRASS = paint('#c9a35a', 'metal');
const WOOD = paint('#96623a', 'polymer');
const CASE = paint('#86683f', 'polymer');
const CASE_DARK = paint('#5b4629', 'polymer');
const RED = paint('#94402f', 'rubber');
const WEBBING = paint('#b9ab84', 'fabric');
const X: V3 = [0, 0, Math.PI / 2];

/** Camisa de água canelada: prisma cujo raio alterna entre a crista e o fundo das caneluras. */
function fluted(b: PartBuilder, x0: number, x1: number, r: number, ribs: number): void {
  const n = ribs * 2;
  const v: number[] = [];
  const p = (i: number, x: number): V3 => {
    const a = (i / n) * Math.PI * 2;
    const k = i % 2 ? r : r * 0.88;
    return [x, AXIS + Math.sin(a) * k, Math.cos(a) * k];
  };
  for (let i = 0; i < n; i++) {
    const [a, c, d, e] = [p(i, x0), p(i + 1, x0), p(i + 1, x1), p(i, x1)];
    v.push(...a, ...c, ...d, ...a, ...d, ...e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  b.add(g, JACKET);
}

const done = (l: ReturnType<typeof layers>): ModelLayers => {
  const out = l.build();
  finishSoldierPart(out.body, { facet: true });
  return out;
};

export function vickers(): MachineGunModel {
  const fine = modelDetail() !== 'standard';
  const seg = fine ? 14 : 10;
  const L = layers();
  const b = L.body;
  const y = AXIS;
  // camisa de água entre os dois anéis lisos, a tampa acobreada e o bocal em copo
  fluted(b, 0.066, 0.352, 0.05, fine ? 14 : 10);
  cyl(b, 0.0515, 0.0515, 0.034, BLACK, [0.05, y, 0], X, seg);
  cyl(b, 0.0515, 0.0515, 0.03, JACKET, [0.362, y, 0], X, seg);
  cyl(b, 0.049, 0.049, 0.008, COPPER, [0.38, y, 0], X, seg);
  cyl(b, 0.02, 0.02, 0.05, BLACK, [0.405, y - 0.006, 0], X, 8);
  cyl(b, 0.026, 0.021, 0.018, COPPER, [0.436, y - 0.006, 0], [0, 0, -Math.PI / 2], 8);
  // bujões vermelhos da água, bujão do vapor e a massa de mira
  box(b, 0.018, 0.018, 0.014, RED, [0.07, y + 0.056, 0.006]);
  cyl(b, 0.009, 0.009, 0.018, BRASS, [0.352, y - 0.057, 0.008], [0, 0, 0], 6);
  for (const s of [-1, 1]) box(b, 0.016, 0.018, 0.004, BLACK, [0.352, y + 0.058, s * 0.009]);
  // caixa da culatra, com a tampa mais estreita e a alça de mira deitada
  box(b, 0.28, 0.08, 0.046, BLACK, [-0.106, y - 0.004, 0]);
  box(b, 0.25, 0.014, 0.036, BLACK, [-0.11, y + 0.041, 0]);
  box(b, 0.1, 0.008, 0.02, GREEN, [-0.13, y + 0.052, 0]);
  box(b, 0.008, 0.026, 0.02, BLACK, [-0.182, y + 0.058, 0]);
  // bloco de alimentação de latão, atravessado na frente da caixa
  box(b, 0.05, 0.034, 0.084, BRASS, [0.004, y + 0.012, 0]);
  // manivela e a mola do lado direito
  cyl(b, 0.014, 0.014, 0.016, GREEN, [-0.176, y - 0.012, 0.03], [Math.PI / 2, 0, 0], 7);
  limb(b, [-0.176, y - 0.012, 0.037], [-0.116, y - 0.004, 0.037], 0.007, 0.006, GREEN);
  cyl(b, 0.007, 0.007, 0.022, BLACK, [-0.114, y - 0.004, 0.042], [Math.PI / 2, 0, 0], 6);
  box(b, 0.11, 0.02, 0.012, BLACK, [-0.09, y - 0.026, -0.028]);
  // punhos de pá: duas travessas e os cabos de madeira torneada
  for (const s of [-1, 1]) {
    for (const dy of [0.036, -0.036]) limb(b, [-0.24, y + dy * 0.9, s * 0.012], [-0.29, y + dy, s * 0.034], 0.0065, 0.0065, BLACK);
    cyl(b, 0.0095, 0.0135, 0.034, WOOD, [-0.29, y + 0.016, s * 0.034], [0, 0, 0], 7);
    cyl(b, 0.0135, 0.0095, 0.034, WOOD, [-0.29, y - 0.016, s * 0.034], [0, 0, 0], 7);
  }
  box(b, 0.008, 0.024, 0.022, BLACK, [-0.254, y, 0]);
  // munhão que assenta no tripé
  box(b, 0.05, 0.03, 0.036, GREEN, [0, 0.0, 0]);
  const gun = done(L);

  // coluna: garfo, anel de latão, corpo afunilado e a junta das pernas; atrás, o arco com o volante de latão
  const P = layers();
  const p = P.body;
  for (const s of [-1, 1]) box(p, 0.04, 0.05, 0.01, GREEN, [0, -0.012, s * 0.026]);
  cyl(p, 0.024, 0.024, 0.02, BRASS, [0, -0.046, 0], [0, 0, 0], 8);
  cyl(p, 0.035, 0.035, 0.008, GREEN, [0, -0.058, 0], [0, 0, 0], 9);
  cyl(p, 0.025, 0.038, 0.1, GREEN, [0, -0.112, 0], [0, 0, 0], 8);
  cyl(p, 0.03, 0.03, 0.1, GREEN, [0.004, -HINGE + 0.004, 0], [Math.PI / 2, 0, 0], 8);
  for (const s of [-1, 1]) cyl(p, 0.022, 0.022, 0.012, COPPER, [0.004, -HINGE + 0.004, s * 0.056], [Math.PI / 2, 0, 0], 7);
  limb(p, [-0.02, -0.036, 0], [-0.072, -0.07, 0], 0.014, 0.014, GREEN);
  limb(p, [-0.072, -0.07, 0], [-0.1, -0.13, 0], 0.014, 0.012, GREEN);
  limb(p, [-0.1, -0.13, 0], [-0.125, 0.004, 0], 0.011, 0.007, GREEN);
  cyl(p, 0.013, 0.013, 0.034, BRASS, [-0.1, -0.15, 0], [0, 0, 0], 7);
  cyl(p, 0.036, 0.036, 0.009, BRASS, [-0.1, -0.166, 0], [0, 0, 0], fine ? 12 : 9);
  limb(p, [0.01, -HINGE, 0.056], [0.03, -HINGE + 0.075, 0.066], 0.005, 0.005, COPPER);
  const post = done(P);

  const G = layers();
  limb(G.body, [0, 0, 0], [0.04, 0, 0], 0.02, 0.0165, GREEN);
  limb(G.body, [0.04, 0, 0], [LEG_LEN - 0.012, 0, 0], 0.0165, 0.0145, GREEN);
  cyl(G.body, 0.018, 0.028, 0.014, BLACK, [LEG_LEN - 0.004, 0, 0], [0, 0, Math.PI / 2], 8);
  const leg = done(G);

  // caixa de madeira com a tampa aberta para o lado, cantoneiras e a faixa lisa na cor da nação
  const C = layers();
  const c = C.body;
  box(c, 0.17, 0.115, 0.078, CASE, [0, 0.0575, 0]);
  box(c, 0.15, 0.006, 0.058, CASE_DARK, [0, 0.116, 0]);
  for (const s of [-1, 1]) box(c, 0.012, 0.12, 0.084, CASE_DARK, [s * 0.076, 0.06, 0]);
  box(c, 0.17, 0.008, 0.075, CASE, [0, 0.092, 0.072], [0.75, 0, 0]);
  limb(c, [-0.09, 0.075, -0.02], [-0.09, 0.075, 0.02], 0.006, 0.006, CASE_DARK);
  box(C.accent, 0.075, 0.032, 0.0825, '#ffffff', [0, 0.05, 0]);
  const ammo = done(C);

  const K = layers();
  box(K.body, 0.024, 0.037, 0.004, WEBBING, [-0.004, 0, 0]);
  cyl(K.body, 0.0052, 0.0052, 0.036, BRASS, [-0.008, 0, 0.004], X, 5);
  cyl(K.body, 0.001, 0.0042, 0.018, COPPER, [0.019, 0, 0.004], [0, 0, -Math.PI / 2], 5);
  const link = done(K);
  return { gun, post, leg, box: ammo, link, grips: [-0.29, y, 0], muzzle: [0.446, y - 0.006, 0], feed: [0.004, y + 0.008, 0.044] };
}

export function disposeMachineGun(m: MachineGunModel): void {
  for (const l of [m.gun, m.post, m.leg, m.box, m.link, ...(m.tripod ? [m.tripod.bar] : [])]) for (const g of [l.body, l.accent, l.glass]) g.dispose();
}
