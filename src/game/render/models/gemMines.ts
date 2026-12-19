import * as THREE from 'three';
import { C, layers, type PartBuilder } from './kit.ts';
import { railing, strut } from './rigging.ts';
import type { BuildingModel, ModelAnim } from './buildingModels.ts';

/**
 * Extração de luxo (2.5.0, ideia de CommanderChad; docs/DIAMANTES_E_JADE.md). As duas leem de longe por cor e forma,
 * e são o oposto uma da outra, como na regra:
 *
 * - **Mina de Diamante:** cava a céu aberto em bancadas sobre a chaminé de kimberlito (o fundo azul-escuro), muita
 *   máquina e pouca gente: caminhão subindo a rampa, esteira até a usina de triagem (telhado em serra com claraboias
 *   azul-gelo), chaminé do britador e cerca de segurança. A pedra-símbolo, lapidada, fica no pilar da entrada.
 * - **Pedreira de Jade:** encosta cortada à mão em degraus, com o veio verde exposto, blocos serrados em paletes,
 *   oficina aberta com bancadas (o trabalho é de gente) e uma cábrea de madeira que balança um bloco.
 *
 * Terreno 2×2 (≈ 4×4 unidades), frente para +z como as outras coletas.
 */

type V3 = [number, number, number];
type Built = Omit<BuildingModel, 'detail'>;

/** Geometria com normais por face (aparência facetada do low poly). */
function flat(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  n.deleteAttribute('normal');
  n.computeVertexNormals();
  return n;
}

/** Bacia em degraus girada em volta do eixo y: perfil de fora (alto) para dentro (fundo), normais para cima e para dentro. */
function bowl(b: PartBuilder, profile: [number, number][], color: string, pos: V3, segments = 9): void {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  b.add(flat(new THREE.LatheGeometry(pts, segments)), color, { pos });
}

// ------------------------------------------------------------------ diamante

const PIT_GROUND = '#9c9283';
const BENCH = '#8a7f70';
const BENCH_DARK = '#6f665a';
const KIMBERLITE = '#2f4a6b';
const KIMBERLITE_LIGHT = '#4d6f96';
const PLANT = '#c9c6bd';
const PLANT_DARK = '#9b978d';
const ICE = '#bfe6f2';
const TRUCK = '#d9a521';
const FENCE = '#5d636b';

export function buildDiamondMine(): Built {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  b.box(3.9, 0.06, 3.9, PIT_GROUND, [0, 0.03, 0]);

  // cava em bancadas: borda de terra batida (o dique de estéril em volta), três bancadas e o fundo de kimberlito
  const px = -0.5;
  const pz = -0.35;
  // a cava assenta sobre a laje do terreno (o fundo fica acima dela, senão a laje o cobre)
  const py = 0.1;
  bowl(
    b,
    [
      [1.42, -0.04],
      [1.26, 0.34],
      [1.12, 0.34],
    ],
    BENCH_DARK,
    [px, py, pz],
  );
  bowl(
    b,
    [
      [1.12, 0.34],
      [0.98, 0.22],
      [0.86, 0.22],
      [0.74, 0.12],
      [0.62, 0.12],
    ],
    BENCH,
    [px, py, pz],
  );
  // a bancada de baixo já corta o kimberlito (o azul sobe pela parede da cava)
  bowl(
    b,
    [
      [0.62, 0.12],
      [0.5, 0.03],
      [0.4, 0.03],
    ],
    '#4a5f78',
    [px, py, pz],
  );
  bowl(
    b,
    [
      [0.4, 0.03],
      [0.3, -0.04],
      [0.0, -0.04],
    ],
    KIMBERLITE,
    [px, py, pz],
    7,
  );
  // blocos de kimberlito desmontados no fundo (azul-escuro, a "pedra-mãe" do diamante)
  for (const [x, z, s] of [
    [-0.12, 0.08, 0.11],
    [0.1, -0.1, 0.09],
    [0.16, 0.12, 0.07],
  ] as const)
    b.add(new THREE.IcosahedronGeometry(s, 0), KIMBERLITE_LIGHT, { pos: [px + x, py + 0.0, pz + z], scale: [1.2, 0.8, 1] });
  // rampa de acesso cortada na parede (do fundo à borda, pelo lado da frente)
  const r0: V3 = [px + 0.32, py + 0.04, pz + 0.18];
  const r1: V3 = [px + 0.55, py + 0.36, pz + 1.22];
  {
    const dx = r1[0] - r0[0];
    const dy = r1[1] - r0[1];
    const dz = r1[2] - r0[2];
    const len = Math.hypot(dx, dy, dz);
    b.box(0.26, 0.05, len, '#a39785', [(r0[0] + r1[0]) / 2, (r0[1] + r1[1]) / 2, (r0[2] + r1[2]) / 2], [-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0]);
  }

  // usina de triagem (britador, lavagem, separação por raio X) com telhado em serra e claraboias azul-gelo
  const ux = 1.05;
  const uz = 0.85;
  b.box(1.4, 0.72, 1.0, PLANT, [ux, 0.42, uz]);
  b.box(1.46, 0.06, 1.06, PLANT_DARK, [ux, 0.08, uz]);
  for (let i = 0; i < 3; i++) {
    const x = ux - 0.47 + i * 0.47;
    b.side(
      [
        [-0.235, 0],
        [0.235, 0],
        [0.235, 0.26],
      ],
      1.0,
      PLANT_DARK,
      [x, 0.78, uz - 0.5],
    );
    g.box(0.02, 0.24, 0.94, ICE, [x + 0.225, 0.9, uz]);
  }
  a.box(1.42, 0.1, 0.02, '#ffffff', [ux, 0.62, uz + 0.51]); // faixa da nação na fachada
  g.box(0.9, 0.18, 0.02, '#9fc4d2', [ux - 0.1, 0.4, uz + 0.51]);
  b.box(0.36, 0.44, 0.03, '#3a3d40', [ux + 0.45, 0.28, uz + 0.51]); // portão de carga
  // chaminé do britador (a silhueta alta) com a faixa da nação
  b.cyl(0.13, 0.17, 1.9, PLANT_DARK, [1.55, 1.0, -1.3], undefined, 8);
  a.cyl(0.175, 0.175, 0.14, '#ffffff', [1.55, 1.62, -1.3], undefined, 8);
  b.cyl(0.15, 0.13, 0.08, '#4a4d50', [1.55, 1.98, -1.3], undefined, 8);
  // ciclone e silo de concentrado ao lado da usina
  b.cyl(0.24, 0.24, 0.55, '#b5b2a8', [1.5, 0.5, -0.45], undefined, 8);
  b.cyl(0.24, 0.05, 0.3, '#b5b2a8', [1.5, 0.08 + 0.0, -0.45], undefined, 8);
  b.cyl(0.26, 0.24, 0.1, PLANT_DARK, [1.5, 0.82, -0.45], undefined, 8);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) strut(b, [1.5 + sx * 0.17, 0.06, -0.45 + sz * 0.17], [1.5 + sx * 0.17, 0.3, -0.45 + sz * 0.17], 0.04, FENCE);
  // esteira da borda da cava à usina, com os cavaletes
  const c0: V3 = [px + 0.95, py + 0.38, pz + 0.55];
  const c1: V3 = [ux - 0.62, 0.86, uz - 0.05];
  strut(b, c0, c1, 0.12, '#41454a');
  for (const k of [0.3, 0.65]) {
    const x = c0[0] + (c1[0] - c0[0]) * k;
    const y = c0[1] + (c1[1] - c0[1]) * k;
    const z = c0[2] + (c1[2] - c0[2]) * k;
    strut(b, [x, 0.06, z], [x, y - 0.06, z], 0.05, FENCE);
  }

  // cofre da triagem: bloco baixo blindado ao lado do portão, com a pedra lapidada no pilar da entrada
  b.box(0.5, 0.34, 0.44, '#7d8188', [-0.2, 0.23, 1.45]);
  b.box(0.54, 0.05, 0.48, '#5d6168', [-0.2, 0.42, 1.45]);
  b.box(0.12, 0.5, 0.12, PLANT_DARK, [0.25, 0.31, 1.7]);
  b.add(new THREE.OctahedronGeometry(0.17, 0), ICE, { pos: [0.25, 0.75, 1.7], scale: [1, 1.35, 1] });
  a.box(0.14, 0.04, 0.14, '#ffffff', [0.25, 0.58, 1.7]);

  // cerca de segurança na frente e no flanco, com luminárias
  railing(b, [-1.9, 1.88], [-0.55, 1.88], 0.06, 0.34, FENCE, 4);
  railing(b, [0.5, 1.88], [1.88, 1.88], 0.06, 0.34, FENCE, 4);
  railing(b, [-1.9, 1.88], [-1.9, -1.88], 0.06, 0.34, FENCE, 8);
  for (const [x, z] of [
    [-1.9, 1.88],
    [1.88, 1.88],
  ] as const) {
    strut(b, [x, 0.06, z], [x, 0.78, z], 0.04, FENCE, true);
    b.box(0.1, 0.05, 0.1, '#f2e6a0', [x, 0.8, z]);
  }

  // caminhão fora de estrada subindo e descendo a rampa
  const anims: ModelAnim[] = [];
  const truck = layers();
  truck.body.box(0.2, 0.09, 0.3, TRUCK, [0, 0.1, 0]);
  truck.body.box(0.22, 0.1, 0.18, TRUCK, [0, 0.19, -0.05], [-0.15, 0, 0]);
  truck.body.box(0.16, 0.08, 0.08, '#3a3d40', [0, 0.18, 0.12]);
  truck.glass.box(0.14, 0.04, 0.01, '#9fc4d2', [0, 0.19, 0.165]);
  for (const sx of [-1, 1]) for (const sz of [-0.09, 0.1]) truck.body.cyl(0.05, 0.05, 0.04, C.rubber, [sx * 0.11, 0.05, sz], [0, 0, Math.PI / 2], 6);
  const dir: V3 = [r1[0] - r0[0], r1[1] - r0[1], r1[2] - r0[2]];
  const dl = Math.hypot(...dir);
  anims.push({
    layers: truck.build(),
    pivot: [r0[0], r0[1] + 0.02, r0[2]],
    motion: { kind: 'shuttle', dir: [dir[0] / dl, dir[1] / dl, dir[2] / dl], length: dl * 0.92, speed: 0.12 },
  });
  // minério correndo na esteira
  const cdir: V3 = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]];
  const cl = Math.hypot(...cdir);
  for (let i = 0; i < 3; i++) {
    const ore = layers();
    ore.body.add(new THREE.IcosahedronGeometry(0.05, 0), KIMBERLITE_LIGHT, { pos: [0, 0.08, 0], scale: [1.2, 0.8, 1] });
    anims.push({
      layers: ore.build(),
      pivot: [...c0],
      motion: { kind: 'slide', dir: [cdir[0] / cl, cdir[1] / cl, cdir[2] / cl], length: cl, speed: 0.35, phase: i / 3, fade: 0.1 },
    });
  }
  return { base: l.build(), moving: null, anims, height: 2.0, smoke: [[1.55, 2.05, -1.3]] };
}

// ------------------------------------------------------------------ jade

const HILL = '#8f8b78';
const HILL_DARK = '#757261';
const CUT = '#a9ab97';
const JADE = '#4f9a78';
const JADE_LIGHT = '#79c4a0';
const JADE_DARK = '#356f55';
const TIMBER = '#8a6844';
const TIMBER_DARK = '#5f4530';

export function buildJadeQuarry(): Built {
  const l = layers();
  const { body: b, accent: a } = l;
  b.box(3.9, 0.06, 3.9, '#958d7a', [0, 0.03, 0]);
  // encosta ao fundo, cortada em degraus pela frente
  b.convex(
    [
      [-1.95, 0.06, -1.95],
      [1.95, 0.06, -1.95],
      [1.95, 0.06, -0.7],
      [-1.95, 0.06, -0.55],
      [-1.7, 1.1, -1.5],
      [1.7, 1.25, -1.55],
      [-1.5, 1.05, -0.95],
      [1.55, 1.15, -1.05],
      [0.1, 1.35, -1.7],
    ],
    HILL,
  );
  b.convex(
    [
      [1.2, 0.06, -0.7],
      [1.95, 0.06, -0.7],
      [1.95, 0.06, 0.2],
      [1.5, 0.06, 0.35],
      [1.7, 0.7, -0.6],
      [1.85, 0.5, -0.05],
    ],
    HILL_DARK,
  );
  // degraus de corte (faces lisas e claras: a pedra foi serrada) com o veio de jade exposto
  b.box(2.6, 0.5, 0.36, CUT, [-0.35, 0.31, -0.48]);
  b.box(2.3, 0.42, 0.3, CUT, [-0.3, 0.77, -0.82]);
  for (const [x, y, z, w, h] of [
    [-0.75, 0.3, -0.29, 0.95, 0.26],
    [0.3, 0.4, -0.29, 0.6, 0.18],
    [-0.35, 0.8, -0.66, 1.2, 0.24],
    [0.6, 0.72, -0.66, 0.45, 0.16],
  ] as const)
    b.box(w, h, 0.02, JADE, [x, y, z]);
  // nódulos de jade na crista
  for (const [x, y, z, s] of [
    [-1.1, 1.02, -1.05, 0.17],
    [0.6, 1.08, -1.1, 0.14],
    [1.25, 0.98, -1.0, 0.12],
  ] as const)
    b.add(new THREE.IcosahedronGeometry(s, 0), JADE_DARK, { pos: [x, y, z], scale: [1.3, 0.8, 1] });

  // blocos serrados em paletes (verde-jade em vários tons), prontos para a oficina
  for (const [x, z, c, s] of [
    [-1.35, 0.35, JADE, 0.3],
    [-1.0, 0.4, JADE_LIGHT, 0.24],
    [-1.2, 0.72, JADE_DARK, 0.26],
    [-0.75, 0.78, JADE, 0.2],
  ] as const) {
    b.box(s + 0.06, 0.04, s + 0.06, TIMBER, [x, 0.08, z]);
    b.box(s, s * 0.75, s, c, [x, 0.1 + (s * 0.75) / 2, z]);
  }
  b.box(0.18, 0.14, 0.18, JADE_LIGHT, [-1.0, 0.36, 0.4]);

  // oficina aberta: pilares de madeira, telhado de duas águas e bancadas de corte e polimento
  const wx = 0.75;
  const wz = 0.95;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.08, 0.7, 0.08, TIMBER_DARK, [wx + sx * 0.6, 0.41, wz + sz * 0.42]);
  b.gable(1.45, 1.05, 0.38, '#7a5a3c', [wx, 0.76, wz]);
  a.box(1.47, 0.07, 0.02, '#ffffff', [wx, 0.72, wz + 0.53]); // beiral na cor da nação
  for (const dx of [-0.3, 0.3]) {
    b.box(0.42, 0.06, 0.26, TIMBER, [wx + dx, 0.38, wz + 0.05]);
    for (const sx of [-1, 1]) b.box(0.04, 0.32, 0.04, TIMBER_DARK, [wx + dx + sx * 0.17, 0.22, wz + 0.05]);
    b.box(0.14, 0.08, 0.12, JADE_LIGHT, [wx + dx, 0.45, wz + 0.05]);
  }
  b.cyl(0.1, 0.1, 0.04, '#8c9096', [wx + 0.3, 0.45, wz - 0.2], [Math.PI / 2, 0, 0], 8); // disco de serra
  // peças polidas na frente da oficina (o produto)
  for (const [x, z, s] of [
    [wx - 0.35, wz + 0.75, 0.08],
    [wx - 0.15, wz + 0.8, 0.06],
    [wx + 0.1, wz + 0.74, 0.07],
  ] as const)
    b.add(new THREE.IcosahedronGeometry(s, 0), JADE_LIGHT, { pos: [x, 0.12, z], scale: [1.2, 0.7, 1] });
  // carrinho de mão e trilha de pedra até a estrada
  for (let z = 1.25; z < 1.95; z += 0.2) b.box(0.3, 0.02, 0.14, '#a69d88', [-0.15, 0.07, z]);

  // cábrea de madeira (pernas em A e mastro) com o bloco pendurado balançando
  const anims: ModelAnim[] = [];
  const cx = -0.35;
  const cz = 0.15;
  strut(b, [cx - 0.35, 0.06, cz + 0.15], [cx, 1.45, cz - 0.15], 0.07, TIMBER_DARK);
  strut(b, [cx + 0.35, 0.06, cz + 0.15], [cx, 1.45, cz - 0.15], 0.07, TIMBER_DARK);
  strut(b, [cx, 0.06, cz - 0.75], [cx, 1.45, cz - 0.15], 0.06, TIMBER_DARK);
  b.cyl(0.07, 0.07, 0.12, '#4a4d50', [cx, 1.38, cz - 0.1], [0, 0, Math.PI / 2], 6);
  const hoist = layers();
  strut(hoist.body, [0, 0, 0], [0, -0.85, 0], 0.015, '#2a2b2c', true);
  hoist.body.box(0.22, 0.04, 0.22, '#3f4245', [0, -0.86, 0]);
  hoist.body.box(0.24, 0.18, 0.2, JADE, [0, -0.97, 0]);
  anims.push({ layers: hoist.build(), pivot: [cx, 1.4, cz - 0.08], motion: { kind: 'swing', axis: 'x', amp: 0.08, speed: 0.9 } });
  return { base: l.build(), moving: null, anims, height: 1.5 };
}
