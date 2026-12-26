import * as THREE from 'three';
import { FABRICS } from '../drape.ts';
import { alongX, bell, Cloth, down, FACET, foreSlack, more, round, sewn, table, upperSlack, type Slack, type Surf } from './epochCloth.ts';
import { face } from './epochSmock.ts';
import type { ArmDress, EpochArmy, EpochSuit, LegSizes } from './epochSoldier.ts';
import { layers, PartBuilder, type ModelLayers } from './kit.ts';
import { box, cyl, egg, finishSoldierPart, limb, paint, ring, tube, type V3 } from './soldierPrims.ts';

/**
 * Espião de 1939 (26/12, `docs/INFANTARIA_EPOCA.md`), pela foto e pelo texto do responsável: um agente à paisana, que precisa passar
 * por gente comum do lugar. Paletó aberto, suéter de tricô com decote em V, camisa clara, calça larga de pregas com a barra
 * virada e sapato. Como nos trajes da SOE, cada país veste o que se usava nele: chapéu de feltro, boina ou boné chato,
 * com gravata (funcionário, professor) ou colarinho aberto (trabalhador), tudo com cor de roupa usada.
 *
 * Rosto facetado sem olho nem boca. A cor da nação fica na barra do suéter, na gravata (ou no lenço do pescoço) e na fita do
 * chapéu: só o dono e quem descobre o espião o veem. Nenhum símbolo nem peça de uniforme.
 */

type Hat = 'fedora' | 'beret' | 'cap';
interface Look {
  hat: Hat;
  hatColor: string;
  jacket: string;
  knit: string;
  trousers: string;
  /** Gravata; sem ela, colarinho aberto com o lenço. */
  tie?: boolean;
  /** Cachimbo, como na foto. */
  pipe?: boolean;
}

const NAVY = '#3a3e45';
const BROWN = '#54463a';
const TWEED = '#665b49';
const GREY = '#5b5b58';
const OLIVE = '#57563f';
const BLUE = '#4a5560';
const CLERK: Look = { hat: 'fedora', hatColor: '#4c4943', jacket: GREY, knit: '#7b7462', trousers: '#4b4a48', tie: true };

/** Por país (a chave de 1939): o jeito comum de vestir, sem caricatura; quem não está aqui usa o `CLERK`. */
const LOOKS: Record<string, Look> = {
  // a foto do responsável: paletó escuro, suéter de tricô, calça cinza e cachimbo
  GBR: { hat: 'cap', hatColor: '#6b6250', jacket: NAVY, knit: '#7f7664', trousers: '#6c6962', pipe: true },
  CAN: { hat: 'cap', hatColor: '#5b5446', jacket: BROWN, knit: '#76705f', trousers: '#5d5a54' },
  AUS: { hat: 'fedora', hatColor: '#7b6a50', jacket: TWEED, knit: '#6d6f5c', trousers: '#5c574e' },
  USA: { hat: 'fedora', hatColor: '#6a5a48', jacket: BROWN, knit: '#7c7a68', trousers: '#6b655a', tie: true },
  // boina e casaco azul de trabalho
  FRA: { hat: 'beret', hatColor: '#2f3035', jacket: BLUE, knit: '#80735c', trousers: '#5c5850', pipe: true },
  BEL: { hat: 'beret', hatColor: '#35332f', jacket: TWEED, knit: '#6e6b66', trousers: '#4f4c47' },
  ESP: { hat: 'beret', hatColor: '#2d2b2b', jacket: BROWN, knit: '#7d6f59', trousers: '#5a5148' },
  // boné chato
  PRT: { hat: 'cap', hatColor: '#4f4a42', jacket: GREY, knit: '#7b6c55', trousers: '#4d473f' },
  SUN: { hat: 'cap', hatColor: '#4a4a45', jacket: OLIVE, knit: '#75695a', trousers: '#45433f' },
  FIN: { hat: 'cap', hatColor: '#55585a', jacket: NAVY, knit: '#8a8677', trousers: '#4d5052' },
  GRC: { hat: 'cap', hatColor: '#3d3b39', jacket: BROWN, knit: '#7a7262', trousers: '#4a4640' },
  TUR: { hat: 'cap', hatColor: '#625845', jacket: GREY, knit: '#75664f', trousers: '#4c4841' },
  BGR: { hat: 'cap', hatColor: '#4b443b', jacket: TWEED, knit: '#706a5b', trousers: '#47423b' },
  YUG: { hat: 'cap', hatColor: '#57524a', jacket: BROWN, knit: '#80755e', trousers: '#4b4843' },
  ALB: { hat: 'cap', hatColor: '#5b5449', jacket: OLIVE, knit: '#7f7763', trousers: '#4c473e' },
  // feltro e gravata
  DEU: { hat: 'fedora', hatColor: '#4a4d47', jacket: GREY, knit: '#696c60', trousers: '#4a4945', tie: true },
  AUT: { hat: 'fedora', hatColor: '#4e5345', jacket: TWEED, knit: '#6c6a5d', trousers: '#4d4a43', tie: true },
  HUN: { hat: 'fedora', hatColor: '#574a3e', jacket: BROWN, knit: '#73694f', trousers: '#4b463e', tie: true },
  ITA: { hat: 'fedora', hatColor: '#5a5147', jacket: NAVY, knit: '#877a63', trousers: '#5f594d', tie: true },
  POL: { hat: 'fedora', hatColor: '#53514d', jacket: TWEED, knit: '#6c7068', trousers: '#4c4b48', tie: true },
  ROU: { hat: 'fedora', hatColor: '#4d443b', jacket: GREY, knit: '#7a6b55', trousers: '#4c4740', tie: true },
  BRA: { hat: 'fedora', hatColor: '#a3957a', jacket: '#93876d', knit: '#6f6a58', trousers: '#857a63', tie: true },
  JPN: { hat: 'fedora', hatColor: '#4b4945', jacket: NAVY, knit: '#76705f', trousers: '#494846', tie: true },
  CHN: { hat: 'fedora', hatColor: '#57534c', jacket: BLUE, knit: '#7a7465', trousers: '#4c4d4d', tie: true },
  THA: { hat: 'fedora', hatColor: '#978a70', jacket: '#8a8069', knit: '#6d6b5a', trousers: '#6a6250', tie: true },
};

const SKIN = '#b28c62';
const STUBBLE = '#a37d57';
const HAIR = paint('#3f3126', 'fabric');
const SHIRT = '#cbc4b2';
const LINING = '#2c2a27';
const LEATHER = paint('#6a4a31', 'leather');
const LEATHER_DK = paint('#412d1f', 'leather');
const SHOE = paint('#35281f', 'leather');
const SOLE = paint('#1d1916', 'rubber');
const BRASS = paint('#8a744a', 'metal');

const shade = (hex: string, k: number): string => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

// ------------------------------------------------------------------ paletó, suéter e camisa

const HEM = -0.15;
// [y, meia espessura x, meia largura z, avanço em x]
const COAT = table([
  [HEM, 0.112, 0.146, 0],
  [-0.06, 0.104, 0.134, 0],
  [0.05, 0.093, 0.12, 0],
  [0.12, 0.1, 0.13, 0.002],
  [0.2, 0.106, 0.146, 0.004],
  [0.25, 0.1, 0.152, 0.003],
  [0.285, 0.084, 0.14, 0],
  [0.312, 0.064, 0.098, -0.002],
  [0.336, 0.05, 0.058, -0.004],
]);
/** Abertura do paletó (meio ângulo): larga no peito e na barra, presa só pelo caimento. */
const gape = (y: number): number => 0.46 + 0.2 * bell(y, 0.2, 0.09) + 0.2 * THREE.MathUtils.smoothstep(-y, 0, 0.15);
const NECKLINE = { bottom: 0.186, top: 0.325, half: 0.62 };
const vee = (y: number): number => NECKLINE.half * THREE.MathUtils.clamp((y - NECKLINE.bottom) / (NECKLINE.top - NECKLINE.bottom), 0, 1);

const coatAt: Surf = (y, a) => {
  const [rx, rz, cx] = COAT(y) as [number, number, number];
  const k = 1 + 0.022 * Math.cos(a * 5 + 0.7) * THREE.MathUtils.smoothstep(-y, 0, 0.12) + 0.014 * Math.sin(a * 3 + y * 40) * bell(y, 0.08, 0.05);
  return [cx + Math.cos(a) * rx * k, y, Math.sin(a) * rz * k];
};
const under =
  (k: number): Surf =>
  (y, a) => {
    const [rx, rz, cx] = COAT(y) as [number, number, number];
    return [cx + Math.cos(a) * rx * k, y, Math.sin(a) * rz * k];
  };
/** Só a aba de baixo balança; o peito fica quase preso. */
const coatSlack: Slack = ([, y]) => {
  const skirt = THREE.MathUtils.smoothstep(-y, -0.02, 0.05);
  return [skirt * (0.15 + 0.5 * THREE.MathUtils.smoothstep(-y, 0, 0.15)) + 0.12 * bell(y, 0.1, 0.05), 0, skirt * 0.85];
};

function torso(look: Look): ModelLayers {
  const l = layers();
  const b = l.body;
  const c = new Cloth(0);
  // quadril da calça, com o cós, por baixo do suéter
  c.sheet(under(0.9), [-0.1, -0.05, -0.015], round(10), look.trousers, 0, (y) => 0.86 + y);
  egg(b, [0, -0.07, 0], [0.078, 0.06, 0.1], paint(shade(look.trousers, 0.85), 'fabric'), 7);
  // suéter: fiadas de tricô (só a parte que o paletó deixa ver), com o decote em V
  const knit = under(0.94);
  const rows = 12;
  const [k0, k1] = [0.0, 0.3];
  for (let i = 0; i < rows; i++) {
    const [y0, y1] = [k0 + ((k1 - k0) * i) / rows, k0 + ((k1 - k0) * (i + 1)) / rows];
    const mid = (y0 + y1) / 2;
    const ribbed: Surf = (y, a) => {
      const p = knit(y, a);
      const out = 1 + 0.028 * (1 - Math.abs((y - mid) / ((y1 - y0) / 2)));
      return [p[0] * out, y, p[2] * out];
    };
    for (const s of [-1, 1]) {
      const side: Surf = (y, k) => ribbed(y, s * vee(y) + (0.95 - vee(y)) * k);
      c.sheet(side, [y0, mid, y1], s > 0 ? [0, 0.5, 1] : [-1, -0.5, 0], look.knit, 0, () => (i % 2 ? 1.08 : 0.86));
    }
  }
  // camisa no decote
  const shirt: Surf = (y, k) => knit(y, k * (vee(y) + 0.09));
  c.sheet(shirt, [NECKLINE.bottom - 0.01, 0.21, 0.235, 0.285, 0.325], [-1, -0.4, 0.4, 1], SHIRT, -0.004, (y, k) => 0.9 + 0.08 * Math.abs(k) + 0.3 * (y - 0.25));

  // paletó: pano grosso, gasto na barra, e o forro escuro
  c.slack = coatSlack;
  const shell: Surf = (y, k) => coatAt(y, THREE.MathUtils.lerp(gape(y), Math.PI * 2 - gape(y), k));
  const ks = Array.from({ length: more(14) + 1 }, (_, i) => i / more(14));
  const wear = (y: number) => 0.95 + 0.1 * THREE.MathUtils.smoothstep(y, 0.05, 0.28) - 0.12 * THREE.MathUtils.smoothstep(-y, 0.08, 0.15);
  const ys = [HEM, -0.09, -0.03, 0.05, 0.12, 0.2, 0.25, 0.285, 0.312, 0.336];
  c.sheet(shell, ys, ks, look.jacket, 0, (y) => wear(y));
  for (const strip of [
    [0, 0.1],
    [0.9, 1],
  ])
    c.sheet((y, k) => shell(y, 1 - k), [HEM, -0.03, 0.05, 0.2], strip, LINING, 0.004);
  const inner: Surf = (u, a) => {
    const p = coatAt(HEM, -a);
    const k = 1 - 0.6 * u;
    return [p[0] * k, p[1] + 0.05 * u, p[2] * k];
  };
  c.sheet(inner, [0, 1], round(12), LINING);
  for (const s of [-1, 1]) {
    // lapela larga: nasce no botão, abre no peito, com o bico, e vira gola
    const lapel: Surf = (y, k) => {
      const wide = 0.1 + 0.36 * THREE.MathUtils.smoothstep(y, 0.09, 0.235) - 0.12 * THREE.MathUtils.smoothstep(y, 0.24, 0.3);
      return coatAt(y, s * (gape(y) - 0.03) + wide * k);
    };
    c.sheet(lapel, [0.075, 0.13, 0.19, 0.236], s > 0 ? [0, 0.5, 1] : [-1, -0.5, 0], look.jacket, 0.0065, (y) => 1.2 + 0.3 * (y - 0.15));
    c.sheet(lapel, [0.246, 0.285, 0.33], s > 0 ? [0, 0.5, 1] : [-1, -0.5, 0], look.jacket, 0.0075, () => 1.1);
    // bolso com aba
    const pocket: Surf = (y, k) => coatAt(y, s * 1.12 + k * 0.26);
    c.sheet(pocket, [-0.068, -0.036], [-1, 0, 1], look.jacket, 0.004, () => 0.74);
    // colarinho da camisa por cima da gola
    b.convex(
      [
        [0.052, 0.342, s * 0.022],
        [0.03, 0.35, s * 0.05],
        [0.076, 0.296, s * 0.036],
        [0.066, 0.312, s * 0.056],
        [0.06, 0.34, s * 0.024],
      ],
      paint(SHIRT, 'fabric'),
    );
  }
  // gola atrás do pescoço e os botões
  c.sheet(
    (y, a) => {
      const p = coatAt(y, a);
      const k = 1.06;
      return [p[0] * k, y + 0.008, p[2] * k];
    },
    [0.305, 0.338],
    [1.1, 1.8, 2.5, 3.14, 3.8, 4.5, 5.18],
    look.jacket,
    0.002,
    () => 1.1,
  );
  for (const y of [0.0, 0.055]) {
    const p = coatAt(y, gape(y) + 0.09);
    egg(b, [p[0] + 0.003, y, p[2] + 0.002], [0.006, 0.008, 0.008], paint('#26231f', 'rigid'), 5);
  }
  // pescoço
  tube(
    b,
    [
      [-0.004, 0.28, 0],
      [0.004, 0.38, 0],
    ],
    [0.042, 0.039],
    paint(SKIN, 'fabric'),
    8,
    1,
    { caps: false },
  );

  // cor da nação: a barra canelada do suéter, o debrum do decote e a gravata (ou o lenço)
  const a = new Cloth(0);
  const band: Surf = (y, k) => {
    const p = knit(y, k);
    const out = 1.03 + 0.012 * Math.cos(k * 60);
    return [p[0] * out, y, p[2] * out];
  };
  a.sheet(
    band,
    [-0.034, -0.017, 0.004],
    Array.from({ length: 13 }, (_, i) => -0.96 + i * 0.16),
    '#ffffff',
    0,
    (_y, k) => 0.86 + 0.14 * Math.cos(k * 39),
  );
  for (const s of [-1, 1]) {
    const trim: Surf = (y, k) => knit(y, s * vee(y) + k * 0.1);
    a.sheet(trim, [NECKLINE.bottom - 0.016, 0.21, 0.25, 0.3], s > 0 ? [-0.2, 1] : [-1, 0.2], '#ffffff', 0.006, () => 0.86);
  }
  const acc = l.accent;
  if (look.tie) {
    acc.convex(
      [
        [0.074, 0.318, -0.013],
        [0.074, 0.318, 0.013],
        [0.088, 0.312, -0.009],
        [0.088, 0.312, 0.009],
        [0.09, 0.288, -0.007],
        [0.09, 0.288, 0.007],
        [0.078, 0.29, 0],
      ],
      '#ffffff',
    );
    acc.convex(
      [
        [0.09, 0.29, -0.007],
        [0.09, 0.29, 0.007],
        [0.108, 0.2, -0.016],
        [0.108, 0.2, 0.016],
        [0.112, 0.18, 0],
        [0.095, 0.2, 0],
      ],
      '#ffffff',
    );
  } else {
    // lenço dado no pescoço, que aparece também atrás da gola
    ring(acc, [-0.002, 0.342, 0], 0.052, 0.054, 0.013, '#ffffff', -0.12);
    egg(acc, [0.064, 0.322, 0], [0.016, 0.022, 0.018], '#ffffff', 5);
  }
  acc.merge(a.plain(), new THREE.Matrix4());
  return { body: sewn(c, b, () => [0, 0, 0]), accent: acc.build(), glass: l.glass.build() };
}

// ------------------------------------------------------------------ cabeça e chapéu

function hatOn(b: PartBuilder, a: PartBuilder, look: Look): void {
  const C = paint(look.hatColor, 'fabric');
  const D = paint(shade(look.hatColor, 0.72), 'fabric');
  const n = more(12);
  if (look.hat === 'fedora') {
    // aba que cai na frente e sobe atrás; copa com o vinco no alto e os dois beliscões
    const brim = new THREE.CylinderGeometry(1, 1, 1, n, 1);
    const pos = brim.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      pos.setXYZ(i, x * 0.122, y * 0.008 - 0.02 * Math.max(0, x) ** 2 + 0.016 * Math.max(0, -x) ** 2 + 0.012 * z * z, z * 0.112);
    }
    brim.computeVertexNormals();
    b.add(brim, C, { pos: [0.004, 0.482, 0], rot: [0.05, 0, -0.06] });
    const crown = new THREE.LatheGeometry(
      [
        [0.074, 0],
        [0.073, 0.03],
        [0.067, 0.068],
        [0.052, 0.086],
        [0.026, 0.08],
        [0, 0.078],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      n,
    );
    const cp = crown.getAttribute('position');
    for (let i = 0; i < cp.count; i++) {
      const [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
      const top = THREE.MathUtils.smoothstep(y, 0.04, 0.085);
      cp.setXYZ(i, x * 1.1, y - 0.016 * top * bell(z, 0, 0.02) - 0.012 * top * Math.max(0, x / 0.07), z * (1 - 0.3 * top * Math.max(0, x / 0.07)));
    }
    crown.computeVertexNormals();
    b.add(crown, C, { pos: [0.002, 0.484, 0], rot: [0.05, 0, -0.06] });
    a.add(new THREE.CylinderGeometry(0.0755, 0.0765, 0.024, n, 1, true), '#ffffff', { pos: [0.003, 0.5, 0], rot: [0.05, 0, -0.06], scale: [1.1, 1, 1] });
    return;
  }
  if (look.hat === 'beret') {
    // boina: a copa mole que cai para um lado e o cabinho no meio
    const crown = new THREE.SphereGeometry(1, n, 6);
    const p = crown.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      p.setXYZ(i, x * 0.104, y * (y > 0 ? 0.034 : 0.022) - 0.03 * Math.max(0, z) ** 2 + 0.004 * Math.sin(x * 9 + z * 7), z * 0.108);
    }
    crown.computeVertexNormals();
    b.add(crown, C, { pos: [-0.006, 0.518, 0.018], rot: [0.16, 0, 0.1] });
    cyl(b, 0.003, 0.004, 0.018, D, [-0.008, 0.556, 0.012], undefined, 5);
    return;
  }
  // boné chato de pano: copa baixa puxada para a frente, por cima da pala curta
  const crown = new THREE.SphereGeometry(1, n, 6);
  const p = crown.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    p.setXYZ(i, x * 0.102, y * (y > 0 ? 0.046 : 0.018) - 0.026 * Math.max(0, x) ** 2 + 0.01 * Math.max(0, -x), z * 0.092);
  }
  crown.computeVertexNormals();
  b.add(crown, C, { pos: [0.008, 0.505, 0] });
  b.convex(
    [-1, 1].flatMap((s): V3[] => [
      [0.05, 0.494, s * 0.056],
      [0.05, 0.484, s * 0.058],
      [0.108, 0.476, s * 0.038],
      [0.106, 0.47, s * 0.038],
      [0.122, 0.471, 0],
      [0.12, 0.465, 0],
    ]),
    D,
  );
  egg(b, [0.004, 0.55, 0], [0.008, 0.005, 0.008], D, 5);
}

function head(look: Look): ModelLayers {
  const l = layers();
  const b = l.body;
  // cabeça: volume da nuca e do maxilar por trás do rosto facetado, cabelo e orelhas
  egg(b, [-0.004, 0.436, 0], [0.066, 0.082, 0.062], paint(SKIN, 'fabric'), 8);
  face(b, SKIN, STUBBLE);
  egg(b, [-0.016, 0.458, 0], [0.066, 0.062, 0.068], HAIR, 8);
  for (const s of [-1, 1]) {
    egg(b, [0.002, 0.428, s * 0.066], [0.013, 0.019, 0.007], paint(SKIN, 'fabric'), 5);
    box(b, 0.016, 0.034, 0.008, HAIR, [0.02, 0.446, s * 0.0625]);
  }
  hatOn(b, l.accent, look);
  if (look.pipe) {
    limb(b, [0.066, 0.384, 0.014], [0.12, 0.356, 0.042], 0.004, 0.005, paint('#241d18', 'rigid'));
    cyl(b, 0.012, 0.01, 0.03, paint('#4a2f1f', 'rigid'), [0.126, 0.366, 0.044], undefined, 7);
  }
  const out = l.build();
  finishSoldierPart(out.body, FACET);
  return out;
}

// ------------------------------------------------------------------ mangas e pernas

const EMPTY = () => new THREE.BufferGeometry();

function sleevesOf(look: Look): ArmDress {
  return {
    glove: paint(SKIN, 'fabric'),
    upper(L, side) {
      const r = table([
        [-0.034, 0.004],
        [-0.024, 0.026],
        [0, 0.042],
        [L * 0.5, 0.045],
        [L * 0.85, 0.043],
        [L + 0.018, 0.04],
        [L + 0.036, 0.004],
      ]);
      const S = alongX(
        (u) => r(u)[0]!,
        (u, a) => 0.045 * Math.sin(u * 70 + a * 2 + side) * bell(u, L * 0.95, 0.05) + 0.02 * Math.sin(a * 4 + u * 20 + side),
      );
      const c = new Cloth(0);
      c.slack = upperSlack(L);
      c.sheet(S, [-0.034, -0.024, 0, L * 0.4, L * 0.75, L * 0.95, L + 0.018, L + 0.036], round(8), look.jacket, 0, (u) => 1.03 - 0.06 * (u / L));
      return { body: c.build(), accent: EMPTY(), glass: EMPTY() };
    },
    fore(L, side) {
      const r = table([
        [-0.04, 0.004],
        [-0.02, 0.038],
        [0, 0.046],
        [L * 0.45, 0.046],
        [L * 0.8, 0.042],
        [L * 1.02, 0.041],
      ]);
      const S = alongX(
        (u) => r(u)[0]!,
        (u, a) => 0.045 * Math.sin(u * 64 - a * 2 + side) * bell(u, 0.04, 0.03) + 0.02 * Math.sin(a * 4 + side),
      );
      const c = new Cloth(0);
      c.slack = foreSlack(L);
      // cotovelo e punho mais gastos
      c.sheet(
        S,
        [-0.04, -0.02, 0, 0.032, 0.07, L * 0.6, L * 0.85, L * 1.02],
        round(8),
        look.jacket,
        0,
        (u) => 0.98 + 0.16 * bell(u, 0, 0.03) - 0.12 * THREE.MathUtils.smoothstep(u, L * 0.8, L),
      );
      c.slack = () => [0, 0, 0];
      const cuff = alongX(
        () => 0.035,
        () => 0,
      );
      c.sheet(cuff, [L * 0.94, L * 1.1], round(8), SHIRT, 0, () => 0.9);
      const inside: Surf = (k, a) => {
        const p = S(L * 1.02, a);
        return [L * 1.02 - 0.01 * k, p[1] * (1 - 0.5 * k), p[2] * (1 - 0.5 * k)];
      };
      c.sheet(inside, [0, 1], round(8), LINING);
      return { body: c.build(), accent: EMPTY(), glass: EMPTY() };
    },
  };
}

/** Calça larga de pregas, com a barra virada caindo sobre o sapato. */
function legsOf(look: Look, leg: LegSizes): { thigh: THREE.BufferGeometry; shin: THREE.BufferGeometry; foot: THREE.BufferGeometry } {
  const [T, A] = [leg.thigh, leg.ankle];
  const thigh = down(
    table([
      [-T - 0.044, 0.004, 0.006],
      [-T - 0.024, 0.044, 0.006],
      [-T + 0.02, 0.064, 0.005],
      [-0.15, 0.07, 0.004],
      [-0.05, 0.073, 0.001],
      [0.03, 0.062, 0],
    ]),
    (y, a) => 0.05 * bell(a, 0.15, 0.2) + 0.03 * Math.sin(a * 5 + y * 14) + 0.035 * Math.sin(y * 60 + a * 2) * bell(y, -T + 0.02, 0.045),
  );
  const t = new Cloth(0);
  t.slack = ([x, y, z]) => [0.6 * bell(y, -0.16, 0.09), 0.007 * Math.sin(y * 95 + Math.atan2(z, x) * 2) * bell(y, -T + 0.03, 0.05), 0];
  t.sheet(
    thigh,
    [-T - 0.044, -T - 0.024, -T + 0.012, -T + 0.05, -0.15, -0.06, 0.03],
    round(10),
    look.trousers,
    0,
    (y, a) => 0.9 + 0.08 * THREE.MathUtils.smoothstep(y, -T, -0.05) + 0.08 * bell(a, 0.15, 0.12),
  );
  const shin = down(
    table([
      [-A - 0.016, 0.06, 0.006],
      [-A + 0.03, 0.061, 0.003],
      [-0.1, 0.063, 0],
      [-0.04, 0.062, 0.003],
      [0.024, 0.052, 0.006],
      [0.044, 0.004, 0.006],
    ]),
    (y, a) => 0.05 * bell(a, 0.05, 0.2) + 0.035 * Math.sin(y * 55 + a * 2) * bell(y, -A + 0.045, 0.045) + 0.02 * Math.sin(a * 4 + y * 26),
  );
  const s = new Cloth(0);
  s.slack = ([x, y, z]) => [0.5 * bell(y, -0.14, 0.08), 0.007 * Math.sin(y * 95 - Math.atan2(z, x) * 2) * bell(y, -0.04, 0.05), 0];
  s.sheet(
    shin,
    [-A - 0.016, -A + 0.02, -A + 0.055, -0.1, -0.045, 0, 0.024, 0.044],
    round(10),
    look.trousers,
    0,
    (y, a) => 0.93 - 0.12 * THREE.MathUtils.smoothstep(-y, 0.08, A) + 0.08 * bell(a, 0.05, 0.12),
  );
  // barra virada e o fundo escuro dela
  s.sheet(shin, [-A - 0.018, -A + 0.014], round(10), look.trousers, 0.006, () => 1.06);
  const inside: Surf = (k, a) => {
    const p = shin(-A - 0.016, -a);
    return [p[0] * (1 - 0.4 * k), p[1] + 0.012 * k, p[2] * (1 - 0.4 * k)];
  };
  s.sheet(inside, [0, 1], round(10), LINING);
  const f = new PartBuilder();
  egg(f, [0, 0.002, 0], [0.037, 0.034, 0.036], paint('#55504a', 'knit'), 6);
  f.convex(
    [-1, 1].flatMap((k): V3[] => [
      [leg.heel, -0.004, k * 0.028],
      [leg.heel - 0.002, -0.032, k * 0.031],
      [0.03, -0.002, k * 0.027],
      [0.06, -0.012, k * 0.028],
      [leg.toe - 0.004, -0.02, k * 0.022],
      [leg.toe + 0.006, -0.032, k * 0.019],
    ]),
    SHOE,
  );
  box(f, leg.toe - leg.heel + 0.01, 0.012, 0.058, SOLE, [(leg.toe + leg.heel) / 2, -leg.sole + 0.006, 0]);
  return { thigh: t.build(), shin: s.build(), foot: finishSoldierPart(f.build(), FACET) };
}

/** Mala de couro gasta, com as cantoneiras, as duas correias e os fechos. */
export function suitcase(b: PartBuilder, [x, y, z]: V3): void {
  box(b, 0.22, 0.145, 0.062, LEATHER, [x, y, z]);
  box(b, 0.224, 0.006, 0.066, LEATHER_DK, [x, y + 0.03, z]);
  for (const s of [-1, 1]) {
    box(b, 0.016, 0.15, 0.067, LEATHER_DK, [x + s * 0.06, y, z]);
    box(b, 0.014, 0.016, 0.07, BRASS, [x + s * 0.06, y + 0.045, z]);
    for (const k of [-1, 1]) box(b, 0.026, 0.026, 0.066, LEATHER_DK, [x + s * 0.1, y + k * 0.062, z]);
  }
  tube(
    b,
    [
      [x - 0.036, y + 0.072, z],
      [x - 0.026, y + 0.096, z],
      [x + 0.026, y + 0.096, z],
      [x + 0.036, y + 0.072, z],
    ],
    0.006,
    LEATHER_DK,
    4,
    4,
  );
}

const suits = new Map<string, EpochSuit>();
/** Exército "do espião" de 1939: a roupa civil do país no lugar da farda. */
export function spyArmy(a: EpochArmy): EpochArmy {
  const country = a.key.replace(/^w2-/, '');
  let suit = suits.get(country);
  if (!suit) {
    const look = LOOKS[country] ?? CLERK;
    suits.set(country, (suit = { fabric: FABRICS.wool, torso: () => torso(look), head: () => head(look), sleeves: sleevesOf(look), legs: (_u, leg) => legsOf(look, leg) }));
  }
  return { ...a, coat: false, suit };
}
export const SPY_LOOKS: Readonly<Record<string, Look>> = LOOKS;
