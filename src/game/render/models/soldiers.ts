import * as THREE from 'three';
import { C, layers, modelDetail, PartBuilder, type ModelLayers } from './kit.ts';

/**
 * Soldados articulados (06/12). Cada soldado é montado em quatro peças que a animação move à parte:
 * - tronco (quadril, colete, cabeça, capacete e mochila), com a origem no quadril;
 * - braços com a arma, com a origem no meio dos ombros (giram para baixar a arma na marcha e recuam no tiro);
 * - coxa (origem no quadril) e canela com a bota (origem no joelho): a perna dobra no joelho a cada passo.
 * As peças iguais (mesmo uniforme, mesma arma) são compartilhadas: a unidade desenha cada uma em lote
 * (`InstancedMesh`), uma instância por soldado.
 *
 * Estilo: low poly facetado (cascos convexos de poucas faces), cores chapadas, a cor da nação na faixa do capacete e
 * na aba da mochila. As armas seguem as proporções das reais (fuzil ≈ metade da altura do soldado, lança-rojão no
 * ombro), sem copiar um modelo específico.
 *
 * Referencial: frente = +x, cima = +y, direita do soldado = +z. Medidas em unidades do mundo (soldado ≈ 1,07 de altura).
 */

type V3 = [number, number, number];

/** Comprimento da coxa e da canela (a altura do quadril é a soma). */
export const LEG = { thigh: 0.28, shin: 0.26 } as const;
const HIP_Y = LEG.thigh + LEG.shin;
/** Meio dos ombros em relação ao quadril (pivô dos braços). */
const SHOULDER: V3 = [0, 0.3, 0];
/** Afastamento lateral de cada perna. */
const HIP_Z = 0.058;

export type Kit = 'rifle' | 'mg' | 'at' | 'loader' | 'detector' | 'sapper' | 'tape' | 'scout' | 'sf' | 'spy';

interface Uniform {
  cloth: string;
  clothDark: string;
  vest: string;
  pouch: string;
  webbing: string;
  helmet: string;
  pack: string;
  boot: string;
  glove: string;
  skin: string;
}

const UNIFORMS: Record<'army' | 'sf' | 'spy', Uniform> = {
  // espião (06/12): sobretudo e calça escuros, sapato social, mãos sem luva
  spy: { cloth: '#34363a', clothDark: '#2b2d31', vest: '#34363a', pouch: '#34363a', webbing: '#2a2b2e', helmet: '#1e1f22', pack: '#34363a', boot: '#141518', glove: '#c9a083', skin: '#c9a083' },
  army: { cloth: '#505a34', clothDark: '#3f4629', vest: '#47502d', pouch: '#6c6543', webbing: '#363a26', helmet: '#465030', pack: '#585536', boot: '#2a2924', glove: '#34322b', skin: C.skin },
  sf: { cloth: '#3b4144', clothDark: '#2f3437', vest: '#6b6048', pouch: '#5f5641', webbing: '#2c2e2c', helmet: '#4b4a40', pack: '#4e4a3b', boot: '#242320', glove: '#262624', skin: '#b78c69' },
};

const POLYMER = '#2b2d2c';
const GUN_METAL = '#35383b';
const LENS = '#5d7c8e';

/** Um soldado da unidade: onde fica o quadril e quais peças usa. */
export interface SoldierPose {
  /** Quadril (centro, na altura do quadril) no referencial do corpo da unidade. */
  hip: V3;
  /** Índices em `SoldierMotion.parts` (tronco; braços com a arma) e em `SoldierMotion.legs`. */
  torso: number;
  arms: number;
  legs: number;
  /** Pivô dos braços em relação ao quadril. */
  shoulder: V3;
  /** Giro dos braços (rad, em torno de z) em marcha sem alvo: negativo baixa a arma, positivo ergue o tubo no ombro. */
  carry: number;
  /** Atraso do tiro deste soldado (s): a esquadra não dispara toda no mesmo quadro. */
  delay: number;
}

export interface SoldierMotion {
  parts: ModelLayers[];
  legs: { thigh: THREE.BufferGeometry; shin: THREE.BufferGeometry }[];
  soldiers: SoldierPose[];
}

interface Collect {
  parts: ModelLayers[];
  keys: Map<string, number>;
  legs: SoldierMotion['legs'];
  legKeys: Map<string, number>;
  soldiers: SoldierPose[];
  /** Boca da arma de cada peça de braços (a peça é montada uma vez só). */
  muzzles?: Map<number, V3>;
}
let collect: Collect | null = null;

/** Começa a juntar os soldados de um modelo (chamado por `unitModel`). */
export function beginSoldiers(): void {
  collect = { parts: [], keys: new Map(), legs: [], legKeys: new Map(), soldiers: [] };
}

/** Termina e devolve os soldados juntados (null se o modelo não tem nenhum). */
export function endSoldiers(): SoldierMotion | null {
  const c = collect;
  collect = null;
  if (!c || c.soldiers.length === 0) return null;
  return { parts: c.parts, legs: c.legs, soldiers: c.soldiers };
}

export function disposeSoldierMotion(m: SoldierMotion | null): void {
  if (!m) return;
  for (const p of m.parts) for (const g of [p.body, p.accent, p.glass]) g.dispose();
  for (const l of m.legs) {
    l.thigh.dispose();
    l.shin.dispose();
  }
}

// ------------------------------------------------------------------ primitivas

/** Tronco de pirâmide facetado (casco convexo de 8 pontos): base e topo retangulares, centrado em (cx, cz). */
function taper(b: PartBuilder, color: string, cx: number, cz: number, y0: number, y1: number, hxB: number, hzB: number, hxT: number, hzT: number, topDx = 0): void {
  const pts: V3[] = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      pts.push([cx + sx * hxB, y0, cz + sz * hzB]);
      pts.push([cx + topDx + sx * hxT, y1, cz + sz * hzT]);
    }
  b.convex(pts, color);
}

/** Membro afunilado entre dois pontos (seção de 6 lados). */
function limb(b: PartBuilder, from: V3, to: V3, r0: number, r1: number, color: string): void {
  const a = new THREE.Vector3(...from);
  const c = new THREE.Vector3(...to);
  const dir = c.clone().sub(a);
  const len = dir.length();
  if (len < 1e-4) return;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  const mid = a.add(c).multiplyScalar(0.5);
  const seg = modelDetail() === 'standard' ? 6 : 8;
  // o cilindro vai de -y (r0, em `from`) a +y (r1, em `to`)
  b.add(new THREE.CylinderGeometry(r1, r0, len, seg), color, { pos: [mid.x, mid.y, mid.z], rot: [e.x, e.y, e.z] });
}

/** Caixa de quinas vivas (no soldado, as quinas arredondadas do Ultra não aparecem e custam centenas de triângulos). */
function box(b: PartBuilder, w: number, h: number, d: number, color: string, pos: V3, rot?: V3): void {
  b.add(new THREE.BoxGeometry(w, h, d), color, { pos, rot });
}

/** Cilindro com segmentos limitados (ver `ball`). */
function cyl(b: PartBuilder, rTop: number, rBottom: number, h: number, color: string, pos: V3, rot?: V3, seg = 8): void {
  const d = modelDetail();
  const n = d === 'cinematic' ? Math.min(16, Math.round(seg * 1.6)) : d === 'ultra' ? Math.min(12, Math.round(seg * 1.3)) : seg;
  b.add(new THREE.CylinderGeometry(rTop, rBottom, h, n), color, { pos, rot });
}

/** Esfera com segmentos limitados (a do kit triplica no Ultra+, caro demais para peças pequenas repetidas). */
function ball(b: PartBuilder, r: number, color: string, pos: V3, scale?: V3, seg = 7): void {
  const d = modelDetail();
  const n = d === 'cinematic' ? Math.min(14, seg * 2) : d === 'ultra' ? Math.min(11, Math.round(seg * 1.5)) : seg;
  b.add(new THREE.SphereGeometry(r, n, Math.max(4, n - 2)), color, { pos, scale });
}

/** Calota (parte de cima de uma esfera) facetada: capacetes. `cut` é a fração do meridiano coberta (0,5 = meia esfera). */
function dome(b: PartBuilder, r: number, color: string, pos: V3, scale: V3, cut = 0.56): void {
  const d = modelDetail();
  const seg = d === 'cinematic' ? 14 : d === 'ultra' ? 11 : 8;
  b.add(new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.6)), 0, Math.PI * 2, 0, Math.PI * cut), color, { pos, scale });
}

// ------------------------------------------------------------------ armas (ao longo de +x, a partir da coronha)

type Gun = 'rifle' | 'carbine' | 'mg';

/** Fuzil, carabina com supressor ou metralhadora; devolve a boca do cano (referencial da arma). */
function gun(b: PartBuilder, kind: Gun, o: V3): V3 {
  const [x, y, z] = o;
  const at = (dx: number, dy: number, dz = 0): V3 => [x + dx, y + dy, z + dz];
  const mg = kind === 'mg';
  const k = mg ? 1.12 : 1;
  // coronha (perfil lateral) e chapa de apoio no ombro
  b.side(
    [
      [0, -0.045 * k],
      [0, 0.02 * k],
      [0.13, 0.024],
      [0.13, -0.012],
      [0.055, -0.045 * k],
    ],
    0.028 * k,
    POLYMER,
    at(0, 0),
  );
  // caixa da culatra, trilho de cima e mira (lente)
  const recLen = mg ? 0.22 : 0.17;
  box(b, recLen, mg ? 0.068 : 0.05, mg ? 0.046 : 0.034, GUN_METAL, at(0.13 + recLen / 2, 0.004));
  box(b, mg ? 0.09 : 0.07, 0.028, 0.026, '#1e2022', at(0.22, mg ? 0.05 : 0.044));
  box(b, 0.006, 0.018, 0.018, LENS, at(mg ? 0.268 : 0.258, mg ? 0.05 : 0.044));
  // empunhadura
  box(b, 0.03, 0.07, 0.028, POLYMER, at(0.155, -0.048), [0, 0, 0.32]);
  if (mg) {
    // caixa de munição ao lado esquerdo, cinta de elos e alça de transporte
    box(b, 0.085, 0.085, 0.06, '#3e4131', at(0.25, -0.07, -0.04));
    box(b, 0.05, 0.012, 0.03, '#8d7340', at(0.25, -0.02, -0.02), [0.4, 0, 0]);
    box(b, 0.07, 0.012, 0.012, GUN_METAL, at(0.42, 0.05));
    for (const dx of [0.39, 0.45]) box(b, 0.01, 0.03, 0.01, GUN_METAL, at(dx, 0.035));
    // camisa do cano (furada), cano, quebra-chamas e bipé recolhido
    cyl(b, 0.024, 0.024, 0.2, '#2f3134', at(0.45, 0), [0, 0, Math.PI / 2], 8);
    cyl(b, 0.013, 0.013, 0.16, GUN_METAL, at(0.63, 0), [0, 0, Math.PI / 2], 6);
    cyl(b, 0.02, 0.018, 0.045, '#1e2022', at(0.73, 0), [0, 0, Math.PI / 2], 6);
    for (const dz of [-0.018, 0.018]) box(b, 0.18, 0.01, 0.01, GUN_METAL, at(0.5, -0.035, dz));
    return at(0.755, 0);
  }
  // carregador curvo
  b.side(
    [
      [0, 0],
      [0.045, 0],
      [0.062, -0.092],
      [0.024, -0.1],
    ],
    0.026,
    '#2f3130',
    at(0.2, -0.02),
  );
  // guarda-mão, massa de mira e cano
  const hgLen = kind === 'carbine' ? 0.12 : 0.15;
  box(b, hgLen, 0.044, 0.04, '#3c3f33', at(0.3 + hgLen / 2, 0.003));
  box(b, 0.01, 0.03, 0.01, GUN_METAL, at(0.29 + hgLen, 0.038));
  if (kind === 'carbine') {
    // supressor grosso no lugar do cano longo
    cyl(b, 0.021, 0.021, 0.11, '#1f2123', at(0.48, 0.006), [0, 0, Math.PI / 2], 8);
    return at(0.535, 0.006);
  }
  cyl(b, 0.011, 0.011, 0.1, GUN_METAL, at(0.5, 0.008), [0, 0, Math.PI / 2], 6);
  cyl(b, 0.017, 0.015, 0.035, '#1e2022', at(0.565, 0.008), [0, 0, Math.PI / 2], 6);
  return at(0.585, 0.008);
}

/** Lança-rojão no ombro direito (tubo, abertura traseira, ogiva, duas empunhaduras e mira); devolve a ponta da ogiva. */
function launcher(b: PartBuilder): V3 {
  const y = 0.07;
  const z = 0.1;
  const tube = '#4c5233';
  cyl(b, 0.03, 0.03, 0.9, tube, [0.03, y, z], [0, 0, Math.PI / 2], 9);
  // abertura traseira (o tubo alarga), protetor de calor de madeira e anel do meio
  cyl(b, 0.044, 0.03, 0.08, '#3d4229', [-0.4, y, z], [0, 0, Math.PI / 2], 9);
  cyl(b, 0.036, 0.036, 0.16, C.woodDark, [0.0, y, z], [0, 0, Math.PI / 2], 9);
  // ogiva: corpo e cone (mais larga que o tubo, como nos lança-rojões reais)
  cyl(b, 0.046, 0.036, 0.11, '#5c5b3b', [0.53, y, z], [0, 0, Math.PI / 2], 9);
  cyl(b, 0, 0.046, 0.13, '#5c5b3b', [0.65, y, z], [0, 0, -Math.PI / 2], 9);
  // empunhaduras e mira ótica do lado esquerdo
  box(b, 0.028, 0.075, 0.026, GUN_METAL, [0.02, y - 0.055, z], [0, 0, 0.2]);
  box(b, 0.028, 0.065, 0.026, GUN_METAL, [0.2, y - 0.05, z]);
  box(b, 0.075, 0.036, 0.026, '#1e2022', [0.08, y + 0.03, z - 0.042]);
  box(b, 0.006, 0.022, 0.018, LENS, [0.04, y + 0.03, z - 0.042]);
  return [0.71, y, z];
}

/** Arma pendurada nas costas (fuzil de lado, na diagonal), para quem leva outra coisa nas mãos. */
function slungRifle(b: PartBuilder): void {
  const g = new PartBuilder();
  gun(g, 'rifle', [-0.3, 0, 0]);
  const m = new THREE.Matrix4().compose(new THREE.Vector3(-0.19, 0.17, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0.15, 0.9, 'XYZ')), new THREE.Vector3(1, 1, 1));
  b.merge(g.build(), m);
}

// ------------------------------------------------------------------ peças do corpo

/** Tronco com a origem no quadril. `extras` acrescenta o equipamento de cada função. */
function buildTorso(u: Uniform, sf: boolean, extras: (b: PartBuilder, a: PartBuilder) => void, pack = true): ModelLayers {
  const l = layers();
  const b = l.body;
  const a = l.accent;
  // quadril, cinto de guarnição e cantil
  taper(b, u.cloth, 0, 0, -0.06, 0.07, 0.08, 0.118, 0.078, 0.115);
  box(b, 0.17, 0.032, 0.248, u.webbing, [0, 0.06, 0]);
  cyl(b, 0.028, 0.028, 0.07, '#4a4d36', [-0.06, 0.02, 0.125], undefined, 6);
  // barriga e peito (mais largo em cima) e ombros
  taper(b, u.cloth, 0, 0, 0.06, 0.24, 0.074, 0.112, 0.088, 0.138);
  taper(b, u.cloth, 0, 0, 0.24, 0.32, 0.088, 0.138, 0.068, 0.152);
  // colete (placas na frente e atrás) com porta-carregadores e bolsa administrativa
  taper(b, u.vest, 0.004, 0, 0.1, 0.29, 0.099, 0.124, 0.104, 0.13);
  for (const dz of [-0.062, 0, 0.062]) box(b, 0.034, 0.066, 0.05, u.pouch, [0.12, 0.155, dz]);
  box(b, 0.03, 0.042, 0.1, u.pouch, [0.113, 0.228, 0]);
  if (sf) for (const dz of [-0.1, 0.1]) box(b, 0.05, 0.07, 0.03, u.pouch, [0.06, 0.16, dz * 1.28]);
  // pescoço, cabeça e capacete (com faixa na cor da nação)
  cyl(b, 0.034, 0.036, 0.05, u.skin, [0.005, 0.345, 0], undefined, 6);
  ball(b, 0.066, u.skin, [0.008, 0.415, 0], [1, 1.1, 0.95], 7);
  if (sf) {
    // capacete de corte alto: orelhas de fora, trilhos laterais e óculos de visão noturna erguidos
    dome(b, 0.084, u.helmet, [-0.004, 0.432, 0], [1.08, 0.88, 1.02], 0.48);
    for (const dz of [-0.075, 0.075]) box(b, 0.07, 0.016, 0.01, '#2a2b28', [0, 0.44, dz]);
    box(b, 0.022, 0.03, 0.044, GUN_METAL, [0.088, 0.458, 0]);
    for (const dz of [-0.022, 0.022]) cyl(b, 0.015, 0.015, 0.045, '#1e2022', [0.1, 0.49, dz], [0, 0, 0.4], 6);
    cyl(a, 0.092, 0.092, 0.016, '#ffffff', [-0.004, 0.452, 0], undefined, 10);
  } else {
    dome(b, 0.088, u.helmet, [-0.006, 0.428, 0], [1.08, 0.9, 1.02]);
    box(b, 0.02, 0.026, 0.04, GUN_METAL, [0.092, 0.446, 0]);
    cyl(a, 0.096, 0.096, 0.018, '#ffffff', [-0.006, 0.44, 0], undefined, 10);
  }
  if (pack) {
    // mochila de assalto com saco de dormir enrolado em cima; a aba leva a cor da nação
    taper(b, u.pack, -0.158, 0, 0.08, 0.3, 0.05, 0.1, 0.044, 0.094, -0.008);
    for (const dz of [-0.1, 0.1]) box(b, 0.06, 0.09, 0.03, u.pack, [-0.16, 0.15, dz * 1.08]);
    cyl(b, 0.034, 0.034, 0.2, '#6b6a4a', [-0.155, 0.33, 0], [Math.PI / 2, 0, 0], 7);
    box(a, 0.012, 0.06, 0.09, '#ffffff', [-0.21, 0.24, 0]);
  }
  extras(b, a);
  return l.build();
}

/** Braços (origem no meio dos ombros) com o que as mãos seguram. */
function buildArms(u: Uniform, hands: { r: V3; l: V3; er: V3; el: V3 }, held: (b: PartBuilder) => void): ModelLayers {
  const l = layers();
  const b = l.body;
  for (const [sh, el, hand] of [
    [[0, -0.005, 0.145], hands.er, hands.r],
    [[0, -0.005, -0.145], hands.el, hands.l],
  ] as [V3, V3, V3][]) {
    ball(b, 0.043, u.cloth, sh, [1, 1.05, 0.9], 6);
    limb(b, sh, el, 0.038, 0.031, u.cloth);
    ball(b, 0.031, u.cloth, el, undefined, 5);
    limb(b, el, hand, 0.03, 0.025, u.cloth);
    box(b, 0.045, 0.04, 0.04, u.glove, hand);
  }
  held(b);
  return l.build();
}

function buildLegs(u: Uniform): { thigh: THREE.BufferGeometry; shin: THREE.BufferGeometry } {
  const t = new PartBuilder();
  taper(t, u.cloth, 0, 0, -LEG.thigh, 0.01, 0.04, 0.038, 0.055, 0.05);
  // bolsos laterais da calça
  box(t, 0.06, 0.07, 0.088, u.clothDark, [0.002, -0.15, 0]);
  const s = new PartBuilder();
  taper(s, u.cloth, 0, 0, -0.19, 0.01, 0.034, 0.033, 0.04, 0.038);
  // joelheira e bota (cano e sola)
  box(s, 0.026, 0.06, 0.06, u.clothDark, [0.04, -0.03, 0]);
  taper(s, u.boot, 0.005, 0, -0.215, -0.15, 0.043, 0.038, 0.038, 0.035);
  box(s, 0.135, 0.05, 0.078, u.boot, [0.028, -LEG.shin + 0.025, 0]);
  return { thigh: t.build(), shin: s.build() };
}

// ------------------------------------------------------------------ funções (kits)

const RIFLE_HANDS = { r: [0.18, -0.012, 0.075] as V3, l: [0.3, -0.004, 0.072] as V3, er: [0.06, -0.14, 0.19] as V3, el: [0.17, -0.11, -0.07] as V3 };
const RIFLE_BUTT: V3 = [0.03, 0.035, 0.075];

interface KitDef {
  uniform: 'army' | 'sf' | 'spy';
  torso: string;
  arms: string;
  carry: number;
  buildTorso: () => ModelLayers;
  buildArms: () => { layers: ModelLayers; muzzle: V3 };
}

function armsWith(u: Uniform, hands: typeof RIFLE_HANDS, held: (b: PartBuilder) => V3): { layers: ModelLayers; muzzle: V3 } {
  let muzzle: V3 = [0.5, 0, 0];
  const layers = buildArms(u, hands, (b) => (muzzle = held(b)));
  return { layers, muzzle };
}

/**
 * Tronco do espião (06/12; antes era um boneco inteiriço, parado): sobretudo com a aba até o meio da coxa, cinto,
 * gola levantada, camisa e gravata (na cor da nação), chapéu de aba com a faixa na cor da nação.
 */
function buildSpyTorso(u: Uniform): ModelLayers {
  const l = layers();
  const b = l.body;
  const a = l.accent;
  const coat = '#3b3d40';
  taper(b, coat, 0, 0, -0.17, 0.07, 0.112, 0.138, 0.084, 0.12);
  taper(b, coat, 0, 0, 0.06, 0.24, 0.08, 0.12, 0.092, 0.142);
  taper(b, coat, 0, 0, 0.24, 0.32, 0.092, 0.142, 0.07, 0.15);
  box(b, 0.19, 0.03, 0.29, '#2a2b2e', [0, 0.08, 0]);
  for (const y of [0.0, 0.13, 0.2]) box(b, 0.012, 0.016, 0.016, '#1c1d20', [0.088 + y * 0.03, y, 0.03]);
  box(b, 0.02, 0.1, 0.06, '#d8d6cf', [0.094, 0.27, 0]);
  box(a, 0.012, 0.11, 0.022, '#ffffff', [0.1, 0.25, 0]);
  taper(b, coat, -0.012, 0, 0.29, 0.36, 0.07, 0.11, 0.062, 0.092);
  cyl(b, 0.034, 0.036, 0.05, u.skin, [0.005, 0.345, 0], undefined, 6);
  ball(b, 0.066, u.skin, [0.008, 0.415, 0], [1, 1.1, 0.95], 7);
  cyl(b, 0.14, 0.14, 0.014, '#1e1f22', [0, 0.468, 0], undefined, 12);
  cyl(b, 0.074, 0.084, 0.09, '#1e1f22', [0, 0.52, 0], undefined, 10);
  cyl(a, 0.085, 0.085, 0.024, '#ffffff', [0, 0.488, 0], undefined, 10);
  return l.build();
}

function kitDef(kit: Kit): KitDef {
  const u = UNIFORMS[kit === 'sf' ? 'sf' : kit === 'spy' ? 'spy' : 'army'];
  const plain = () => buildTorso(u, false, () => {});
  const rifleArms = () => armsWith(u, RIFLE_HANDS, (b) => gun(b, 'rifle', RIFLE_BUTT));
  switch (kit) {
    case 'rifle':
      return { uniform: 'army', torso: 'army', arms: 'rifle', carry: -0.55, buildTorso: plain, buildArms: rifleArms };
    case 'mg':
      return { uniform: 'army', torso: 'army', arms: 'mg', carry: -0.45, buildTorso: plain, buildArms: () => armsWith(u, RIFLE_HANDS, (b) => gun(b, 'mg', [0.02, 0.03, 0.075])) };
    case 'at':
      return {
        uniform: 'army',
        torso: 'army',
        arms: 'at',
        // marcha: o tubo vai apoiado no ombro, apontado para o alto
        carry: 0.38,
        buildTorso: plain,
        buildArms: () => armsWith(u, { r: [0.02, -0.02, 0.1], l: [0.2, -0.015, 0.1], er: [-0.02, -0.13, 0.2], el: [0.1, -0.15, -0.05] }, (b) => launcher(b)),
      };
    case 'loader':
      return {
        uniform: 'army',
        torso: 'loader',
        arms: 'rifle',
        carry: -0.55,
        // dois rojões de reserva presos nas costas no lugar do saco de dormir
        buildTorso: () =>
          buildTorso(u, false, (b) => {
            for (const dz of [-0.055, 0.055]) {
              cyl(b, 0.042, 0.042, 0.26, '#5c5b3b', [-0.215, 0.26, dz], undefined, 8);
              cyl(b, 0, 0.042, 0.1, '#5c5b3b', [-0.215, 0.44, dz], undefined, 8);
            }
          }),
        buildArms: rifleArms,
      };
    case 'detector':
      return {
        uniform: 'army',
        torso: 'slung',
        arms: 'detector',
        carry: 0,
        buildTorso: () => buildTorso(u, false, (b) => slungRifle(b)),
        // detector de minas: haste até o chão, à frente, e o prato rente ao solo
        buildArms: () =>
          armsWith(u, { r: [0.12, -0.13, 0.08], l: [0.22, -0.18, 0.01], er: [0.03, -0.15, 0.19], el: [0.13, -0.15, -0.08] }, (b) => {
            limb(b, [0.06, -0.09, 0.08], [0.62, -0.78, 0.03], 0.011, 0.009, GUN_METAL);
            box(b, 0.07, 0.045, 0.045, '#2f3432', [0.12, -0.1, 0.08]);
            cyl(b, 0.11, 0.11, 0.022, '#2f3432', [0.67, -0.8, 0.03], [0, 0, 0.12], 10);
            return [0.2, -0.1, 0.08];
          }),
      };
    case 'sapper':
      return {
        uniform: 'army',
        torso: 'sapper',
        arms: 'rifle',
        carry: -0.55,
        // mochila de cargas (blocos) e a pá presa por cima
        buildTorso: () =>
          buildTorso(u, false, (b) => {
            for (const [dy, dz] of [
              [0.13, -0.05],
              [0.13, 0.05],
              [0.21, 0],
            ] as [number, number][])
              box(b, 0.03, 0.06, 0.08, '#8a7f55', [-0.215, dy, dz]);
            limb(b, [-0.2, 0.1, 0.1], [-0.22, 0.48, -0.06], 0.012, 0.012, C.wood);
            box(b, 0.02, 0.1, 0.08, C.metal, [-0.22, 0.52, -0.075], [0.4, 0, 0]);
          }),
        buildArms: rifleArms,
      };
    case 'tape':
      return {
        uniform: 'army',
        torso: 'tape',
        arms: 'rifle',
        carry: -0.55,
        // rolo da fita de demarcação no cinto (na cor da nação)
        buildTorso: () => buildTorso(u, false, (_b, a) => cyl(a, 0.05, 0.05, 0.04, '#ffffff', [0.02, 0.04, -0.14], [Math.PI / 2, 0, 0], 9)),
        buildArms: rifleArms,
      };
    case 'scout':
      return {
        uniform: 'army',
        torso: 'scout',
        arms: 'binoculars',
        // andando, o binóculo desce para o peito
        carry: -1.15,
        // rádio nas costas com antena alta (ponta na cor da nação) e o fuzil pendurado
        buildTorso: () =>
          buildTorso(
            u,
            false,
            (b, a) => {
              taper(b, '#56603f', -0.15, 0, 0.06, 0.3, 0.05, 0.09, 0.045, 0.085);
              box(b, 0.03, 0.05, 0.06, GUN_METAL, [-0.2, 0.25, 0.02]);
              limb(b, [-0.18, 0.3, 0.06], [-0.2, 0.95, 0.06], 0.006, 0.004, GUN_METAL);
              box(a, 0.04, 0.04, 0.04, '#ffffff', [-0.2, 0.96, 0.06]);
              slungRifle(b);
            },
            false,
          ),
        buildArms: () =>
          armsWith(u, { r: [0.1, 0.105, 0.05], l: [0.1, 0.105, -0.05], er: [0.03, -0.15, 0.17], el: [0.03, -0.15, -0.17] }, (b) => {
            for (const dz of [-0.03, 0.03]) cyl(b, 0.024, 0.026, 0.09, '#24272a', [0.14, 0.115, dz], [0, 0, Math.PI / 2], 7);
            box(b, 0.03, 0.02, 0.03, '#24272a', [0.13, 0.13, 0]);
            return [0.2, 0.11, 0];
          }),
      };
    case 'sf':
      return {
        uniform: 'sf',
        torso: 'sf',
        arms: 'carbine',
        carry: -0.6,
        buildTorso: () =>
          buildTorso(
            u,
            true,
            (b) => {
              // mochila pequena de assalto
              taper(b, u.pack, -0.15, 0, 0.12, 0.28, 0.04, 0.085, 0.036, 0.08);
            },
            false,
          ),
        buildArms: () => armsWith(u, RIFLE_HANDS, (b) => gun(b, 'carbine', RIFLE_BUTT)),
      };
    case 'spy':
      return {
        uniform: 'spy',
        torso: 'spy',
        arms: 'briefcase',
        carry: 0,
        buildTorso: () => buildSpyTorso(u),
        // braços soltos ao lado do corpo, a maleta na mão direita
        buildArms: () =>
          armsWith(u, { r: [0.03, -0.29, 0.165], l: [0.05, -0.28, -0.16], er: [0.0, -0.15, 0.165], el: [0.02, -0.15, -0.165] }, (b) => {
            box(b, 0.2, 0.15, 0.06, '#4a3523', [0.03, -0.39, 0.175]);
            box(b, 0.07, 0.02, 0.02, '#2a1d13', [0.03, -0.305, 0.175]);
            box(b, 0.2, 0.012, 0.062, '#6b5236', [0.03, -0.36, 0.175]);
            return [0.2, -0.1, 0];
          }),
      };
  }
}

/**
 * Soldado com o quadril em (x, z) no referencial da unidade. Dentro de `unitModel` vira peças animadas; fora (recruta
 * da reserva, desenhado em lote) é fundido parado em `l`. Devolve a boca da arma com a mira à frente.
 */
export function soldier(l: { body: PartBuilder; accent: PartBuilder; glass: PartBuilder }, x: number, z: number, kit: Kit, delay = 0): V3 {
  const def = kitDef(kit);
  const hip: V3 = [x, HIP_Y, z];
  if (!collect) {
    // parado: arma baixa, pernas retas
    const torso = def.buildTorso();
    const arms = def.buildArms();
    const legs = buildLegs(UNIFORMS[def.uniform]);
    const tm = new THREE.Matrix4().makeTranslation(...hip);
    const am = tm.clone().multiply(new THREE.Matrix4().makeTranslation(...SHOULDER)).multiply(new THREE.Matrix4().makeRotationZ(def.carry * 0.7));
    for (const [layer, m] of [
      [torso, tm],
      [arms.layers, am],
    ] as const) {
      l.body.merge(layer.body, m);
      l.accent.merge(layer.accent, m);
      l.glass.merge(layer.glass, m);
    }
    for (const dz of [-HIP_Z, HIP_Z]) {
      l.body.merge(legs.thigh, new THREE.Matrix4().makeTranslation(x, HIP_Y, z + dz));
      l.body.merge(legs.shin, new THREE.Matrix4().makeTranslation(x, HIP_Y - LEG.thigh, z + dz));
    }
    for (const g of [torso.body, torso.accent, torso.glass, arms.layers.body, arms.layers.accent, arms.layers.glass, legs.thigh, legs.shin]) g.dispose();
    return muzzleOf(hip, arms.muzzle);
  }
  const c = collect;
  const part = (key: string, make: () => ModelLayers): number => {
    let i = c.keys.get(key);
    if (i === undefined) {
      i = c.parts.length;
      c.parts.push(make());
      c.keys.set(key, i);
    }
    return i;
  };
  const torso = part(`torso:${def.torso}`, def.buildTorso);
  let muzzle: V3 = [0.5, 0, 0];
  const arms = part(`arms:${def.arms}`, () => {
    const built = def.buildArms();
    muzzle = built.muzzle;
    return built.layers;
  });
  // peça já montada: a boca da arma é a mesma do primeiro soldado com ela
  const known = c.muzzles?.get(arms);
  if (known) muzzle = known;
  else (c.muzzles ??= new Map()).set(arms, muzzle);
  let legs = c.legKeys.get(def.uniform);
  if (legs === undefined) {
    legs = c.legs.length;
    c.legs.push(buildLegs(UNIFORMS[def.uniform]));
    c.legKeys.set(def.uniform, legs);
  }
  c.soldiers.push({ hip, torso, arms, legs, shoulder: SHOULDER, carry: def.carry, delay });
  return muzzleOf(hip, muzzle);
}

function muzzleOf(hip: V3, m: V3): V3 {
  return [hip[0] + SHOULDER[0] + m[0], hip[1] + SHOULDER[1] + m[1], hip[2] + SHOULDER[2] + m[2]];
}

/** Lado de cada perna do soldado (as duas coxas ficam a ±HIP_Z do quadril). */
export const LEG_SIDE = [-HIP_Z, HIP_Z] as const;

/** Soldados parados (arma à frente, pernas retas), para miniaturas: cada peça com a sua transformação. */
export function stillSoldiers(m: SoldierMotion | null): { layers: ModelLayers; matrix: THREE.Matrix4 }[] {
  if (!m) return [];
  const empty = new THREE.BufferGeometry();
  const out: { layers: ModelLayers; matrix: THREE.Matrix4 }[] = [];
  for (const s of m.soldiers) {
    const tm = new THREE.Matrix4().makeTranslation(...s.hip);
    out.push({ layers: m.parts[s.torso]!, matrix: tm });
    out.push({ layers: m.parts[s.arms]!, matrix: tm.clone().multiply(new THREE.Matrix4().makeTranslation(...s.shoulder)) });
    const legs = m.legs[s.legs]!;
    for (const dz of LEG_SIDE) {
      out.push({ layers: { body: legs.thigh, accent: empty, glass: empty }, matrix: new THREE.Matrix4().makeTranslation(s.hip[0], s.hip[1], s.hip[2] + dz) });
      out.push({ layers: { body: legs.shin, accent: empty, glass: empty }, matrix: new THREE.Matrix4().makeTranslation(s.hip[0], s.hip[1] - LEG.thigh, s.hip[2] + dz) });
    }
  }
  return out;
}
