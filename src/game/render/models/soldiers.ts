import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { C, layers, modelDetail, PartBuilder, type ModelLayers } from './kit.ts';
import { tubeGeo, type Radius } from './sculpt.ts';

/**
 * Soldados articulados (06/12). Cada soldado é montado em quatro peças que a animação move à parte:
 * - tronco (quadril, colete, cabeça, capacete e mochila), com a origem no quadril;
 * - braços com a arma, com a origem no meio dos ombros (giram para baixar a arma na marcha e recuam no tiro);
 * - coxa (origem no quadril) e canela com a bota (origem no joelho): a perna dobra no joelho a cada passo.
 * As peças iguais (mesmo uniforme, mesma arma) são compartilhadas: a unidade desenha cada uma em lote
 * (`InstancedMesh`), uma instância por soldado.
 *
 * Estilo (13/12, a pedido do responsável pelo projeto: bonecos mais realistas): corpo em volumes lisos (tronco, braços,
 * pernas, cabeça e bota são tubos de raio variável e elipsoides com sombreamento suave, `sculpt.ts`), equipamento de
 * quinas (colete porta-placas, bolsas, mochila chanfrada, armas), cores chapadas e a cor da nação na faixa do capacete,
 * na bandeira do colete e dos braços e na aba da mochila. As armas seguem as proporções das reais (fuzil ≈ metade da
 * altura do soldado, lança-rojão no ombro).
 *
 * Referencial: frente = +x, cima = +y, direita do soldado = +z. Medidas em unidades do mundo (soldado ≈ 1,07 de altura).
 */

type V3 = [number, number, number];

/**
 * Comprimento da coxa e da canela (a altura do quadril é a soma). `ankle` é a distância do joelho ao tornozelo e
 * `sole`, a altura do tornozelo sobre a sola (14/12: o pé virou peça própria, que fica plana no chão e rola do
 * calcanhar para a ponta); `heel` e `toe` são as pontas da sola em relação ao tornozelo, ao longo da frente.
 */
export const LEG = { thigh: 0.28, shin: 0.26, ankle: 0.215, sole: 0.045, heel: -0.036, toe: 0.081 } as const;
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
  /** Como a arma (com os braços) responde ao corpo: peso, amortecimento, coice e pose parada. */
  weapon: WeaponProfile;
}

/**
 * Perfil de movimento de cada coisa que o soldado leva nas mãos (14/12). Os braços e a arma são uma peça só (as mãos
 * nunca se soltam da arma); a peça gira no ombro como uma mola amortecida puxada pela pose pedida e empurrada pelo corpo:
 * - `freq` (rad/s) e `damp` (fração do amortecimento crítico): arma pesada responde devagar e passa um pouco do ponto;
 * - `heave`: quanto o sobe-e-desce do quadril balança a arma (inércia da massa à frente do ombro);
 * - `kick` (rad/s de subida do cano) e `back` (recuo para trás) no tiro;
 * - `rest`: fração da pose de marcha usada parado sem alvo (pronto baixo); 0 = arma à frente.
 */
export interface WeaponProfile {
  freq: number;
  damp: number;
  heave: number;
  kick: number;
  back: number;
  rest: number;
}

export const WEAPON_PROFILES = {
  rifle: { freq: 13, damp: 0.72, heave: 0.9, kick: 2.2, back: 0.03, rest: 0.6 },
  carbine: { freq: 15, damp: 0.78, heave: 0.75, kick: 1.7, back: 0.025, rest: 0.55 },
  mg: { freq: 8.5, damp: 0.68, heave: 1.3, kick: 2.8, back: 0.04, rest: 0.75 },
  at: { freq: 7.5, damp: 0.85, heave: 0.6, kick: 5.5, back: 0.06, rest: 0.85 },
  binoculars: { freq: 11, damp: 0.9, heave: 0.5, kick: 0, back: 0, rest: 1 },
  detector: { freq: 9, damp: 0.8, heave: 0.8, kick: 0, back: 0, rest: 0 },
  briefcase: { freq: 6, damp: 0.35, heave: 2.4, kick: 0, back: 0, rest: 0 },
} satisfies Record<string, WeaponProfile>;

export interface LegParts {
  thigh: THREE.BufferGeometry;
  shin: THREE.BufferGeometry;
  foot: THREE.BufferGeometry;
}

export interface SoldierMotion {
  parts: ModelLayers[];
  legs: LegParts[];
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
    l.foot.dispose();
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
  const n = d === 'cinematic' ? Math.min(14, seg + 4) : d === 'ultra' ? Math.min(12, seg + 2) : seg;
  b.add(new THREE.CylinderGeometry(rTop, rBottom, h, n), color, { pos, rot });
}

/** Sólido de revolução em torno do eixo x (ou y, com `upright`): `profile` = [x, raio] de trás para a frente (ogivas, bocais, supressores). */
function lathe(b: PartBuilder, profile: [number, number][], color: string, pos: V3, seg = 8, upright = false): void {
  const d = modelDetail();
  // poucas faces a mais nos presets altos: o perfil já dá a forma (e são várias por esquadra)
  const n = d === 'cinematic' ? Math.min(12, seg + 3) : d === 'ultra' ? Math.min(10, seg + 1) : seg;
  const g = new THREE.LatheGeometry(
    profile.map(([x, r]) => new THREE.Vector2(r, x)),
    n,
  );
  // o torno gira em torno de y: deita o eixo em +x (ou deixa em pé, para os rojões nas costas)
  if (!upright) g.rotateZ(-Math.PI / 2);
  b.add(g, color, { pos });
}

// ------------------------------------------------------------------ formas lisas (13/12)
//
// O boneco passou de cascos facetados para volumes lisos (tubos de raio variável e elipsoides com sombreamento suave,
// as mesmas ferramentas das estátuas em `sculpt.ts`). O equipamento (placas, bolsas, armas) continua de quinas.

/** Segmentos a mais nos detalhes Ultra e Ultra+ (a forma é a mesma; só fica mais lisa). */
function more(n: number, ultra: number, cinematic: number): number {
  const d = modelDetail();
  return d === 'cinematic' ? n + cinematic : d === 'ultra' ? n + ultra : n;
}

/**
 * Tubo orgânico pelos pontos `pts` (curva suave), com raio variável (lista de 0 a 1) e seção elíptica: `ell` escala a
 * seção na direção `ref` e na perpendicular. `radial` e `steps` são os do detalhe padrão.
 */
function tube(b: PartBuilder, pts: V3[], radius: Radius, color: string, radial: number, steps: number, o: { ell?: [number, number]; ref?: V3; caps?: boolean } = {}): void {
  b.add(tubeGeo(pts, radius, { radial: more(radial, 1, 2), steps: more(steps, 0, 1), ...o }), color);
}

/** Elipsoide liso (cabeça, músculo, mão, joelheira). */
function egg(b: PartBuilder, pos: V3, r: V3, color: string, seg = 8, rot?: V3): void {
  const n = more(seg, 1, 2);
  b.add(new THREE.SphereGeometry(1, n, Math.max(3, Math.round(n * 0.6))), color, { pos, scale: r, rot });
}

/** Placa com as quinas chanfradas (colete, mochila): casco de 24 pontos, faces planas. */
function slab(b: PartBuilder, w: number, h: number, d: number, color: string, pos: V3, rot?: V3, bevel = 0.3): void {
  const hx = d / 2;
  const hy = h / 2;
  const hz = w / 2;
  const c = Math.min(hx, hy, hz) * bevel * 2;
  const pts: V3[] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        pts.push([sx * (hx - c), sy * hy, sz * (hz - c)]);
        pts.push([sx * hx, sy * (hy - c), sz * (hz - c)]);
        pts.push([sx * (hx - c), sy * (hy - c), sz * hz]);
      }
  const g = new ConvexGeometry(pts.map(([px, py, pz]) => new THREE.Vector3(px, py, pz)));
  b.add(g, color, { pos, rot });
}

/** Anel elíptico em volta do tronco (cinto, faixa do colete): cilindro aberto de raio 1 escalado. */
function band(b: PartBuilder, rx: number, h: number, rz: number, y: number, color: string, x = 0): void {
  b.add(new THREE.CylinderGeometry(1, 1, 1, more(11, 2, 4), 1, true), color, { pos: [x, y, 0], scale: [rx, h, rz] });
}

// ------------------------------------------------------------------ armas (ao longo de +x, a partir da coronha)
//
// Medidas: o soldado tem 1,07 de altura (≈ 1,75 m), então 1 m ≈ 0,61; as armas ganham ~5% para ler de longe.
// A origem `o` fica na chapa da coronha, na altura do cano (linha de mira logo acima).

/**
 * Fuzil de assalto da infantaria. Referência de forma: HK416 A5 (13/12, redesenho a partir da foto lateral): coronha
 * de polímero grande e angulosa sobre o tubo do amortecedor, com a chapa da soleira estriada e o painel diagonal
 * estriado do lado; caixa superior com o trilho contínuo do fim da coronha até a boca do guarda-mão; caixa inferior com
 * o poço do carregador, guarda-mato largo e empunhadura comprida inclinada; carregador de polímero curvo para a frente;
 * guarda-mão longo e alto com duas fileiras de fendas e furos no meio; cano curto com quebra-chamas; massas de mira
 * rebatíveis erguidas (a de trás sobre a caixa, a da frente na ponta do guarda-mão). ≈ 0,51 de comprimento (0,84 m na
 * escala do soldado). Devolve a boca do cano.
 */
function hk416(b: PartBuilder, o: V3): V3 {
  const [x, y, z] = o;
  const at = (dx: number, dy: number, dz = 0): V3 => [x + dx, y + dy, z + dz];
  const poly = '#262827';
  const recv = '#2b2d2f';
  const rail = '#1c1e1f';
  const slot = '#111213';
  const fine = modelDetail() !== 'standard';
  // coronha (perfil: em cima reta, embaixo descendo até a soleira alta), soleira estriada e painel diagonal
  b.side(
    [
      [0.004, -0.074],
      [0.004, 0.008],
      [0.014, 0.0105],
      [0.127, 0.0105],
      [0.127, -0.022],
      [0.098, -0.03],
      [0.04, -0.074],
    ],
    0.028,
    poly,
    at(0, 0),
  );
  box(b, 0.009, 0.084, 0.03, '#171819', at(0.0045, -0.032));
  box(b, 0.07, 0.01, 0.0292, '#1b1c1d', at(0.07, -0.038), [0, 0, 0.62]);
  if (fine) box(b, 0.034, 0.006, 0.0292, slot, at(0.048, -0.004));
  // tubo do amortecedor, porca e chapa traseira
  cyl(b, 0.0115, 0.0115, 0.03, GUN_METAL, at(0.141, -0.004), [0, 0, Math.PI / 2], 7);
  // caixa superior (com a alavanca de manejo atrás) e trilho contínuo até a ponta do guarda-mão
  box(b, 0.13, 0.027, 0.025, recv, at(0.219, -0.0005));
  box(b, 0.32, 0.006, 0.017, rail, at(0.3, 0.016));
  box(b, 0.014, 0.006, 0.02, rail, at(0.158, 0.011));
  box(b, 0.02, 0.012, 0.004, GUN_METAL, at(0.215, 0.0, 0.0135));
  // caixa inferior, poço do carregador e guarda-mato largo com o gatilho
  box(b, 0.125, 0.02, 0.024, recv, at(0.219, -0.024));
  b.convex(
    [
      [0.235, -0.03, -0.014],
      [0.235, -0.03, 0.014],
      [0.283, -0.03, -0.014],
      [0.283, -0.03, 0.014],
      [0.236, -0.057, -0.015],
      [0.236, -0.057, 0.015],
      [0.282, -0.057, -0.015],
      [0.282, -0.057, 0.015],
    ].map(([px, py, pz]) => at(px!, py!, pz!)),
    recv,
  );
  box(b, 0.05, 0.005, 0.012, recv, at(0.21, -0.062));
  box(b, 0.005, 0.03, 0.012, recv, at(0.188, -0.048));
  box(b, 0.005, 0.016, 0.004, GUN_METAL, at(0.213, -0.044), [0, 0, 0.3]);
  // empunhadura comprida, inclinada para trás
  b.side(
    [
      [0, 0],
      [0.038, 0],
      [0.028, -0.05],
      [0.022, -0.09],
      [0.016, -0.1],
      [-0.012, -0.1],
      [-0.01, -0.072],
    ],
    0.026,
    poly,
    at(0.15, -0.034),
  );
  // carregador de polímero curvo para a frente, com a base mais larga
  b.side(
    [
      [0, 0],
      [0.045, 0],
      [0.054, -0.05],
      [0.058, -0.1],
      [0.014, -0.104],
      [0.008, -0.052],
    ],
    0.024,
    poly,
    at(0.237, -0.04),
  );
  box(b, 0.05, 0.008, 0.027, '#1b1c1d', at(0.272, -0.146));
  // guarda-mão longo e alto: duas fileiras de fendas e os furos no meio (atravessam, aparecem dos dois lados)
  box(b, 0.17, 0.04, 0.034, recv, at(0.37, -0.004));
  const slots = fine ? [0.315, 0.355, 0.395, 0.432] : [0.322, 0.372, 0.422];
  for (const dy of [0.007, -0.017]) for (const dx of slots) box(b, fine ? 0.026 : 0.032, 0.005, 0.0345, slot, at(dx, dy));
  if (fine) for (const dx of [0.325, 0.365, 0.405]) box(b, 0.008, 0.008, 0.0345, slot, at(dx, -0.005));
  // cano curto e quebra-chamas
  cyl(b, 0.0075, 0.0075, 0.04, GUN_METAL, at(0.475, -0.002), [0, 0, Math.PI / 2], 6);
  lathe(
    b,
    [
      [0.492, 0.0085],
      [0.494, 0.0095],
      [0.512, 0.0095],
      [0.514, 0.007],
    ],
    rail,
    at(0, -0.002),
    6,
  );
  // massas de mira rebatíveis erguidas: alça com a janela atrás e a massa na ponta do guarda-mão
  box(b, 0.03, 0.01, 0.018, rail, at(0.185, 0.024));
  box(b, 0.007, 0.022, 0.014, rail, at(0.178, 0.039));
  box(b, 0.016, 0.01, 0.018, rail, at(0.44, 0.024));
  box(b, 0.005, 0.03, 0.005, rail, at(0.443, 0.042));
  return at(0.514, -0.002);
}

/**
 * Fuzil das forças especiais. Referência de forma: CZ BREN 2 (13/12, redesenho a partir da foto lateral): coronha
 * dobrável esqueletada (chapa alta de borracha, apoio de rosto reto em cima e a barra de baixo subindo na diagonal até
 * a dobradiça, com o vão aberto), caixa superior de alumínio com o trilho contínuo do fim da coronha até o fim do
 * guarda-mão, guarda-mão quadrado M-LOK com as fendas nos lados, alavanca de manejo do lado esquerdo, caixa inferior
 * de polímero com o guarda-mato em ângulo emendado no poço do carregador, empunhadura com sulcos, carregador de
 * polímero quase reto com a janela, cano exposto com quebra-chamas, luneta de aumento variável (ocular larga atrás,
 * objetiva na frente, torres em cima e do lado) numa base de duas argolas e as massas de mira rebatidas no trilho.
 * ≈ 0,47 de comprimento (0,77 m na escala do soldado, +5% para ler de longe). Devolve a boca do cano.
 */
function bren2(b: PartBuilder, o: V3): V3 {
  const [x, y, z] = o;
  const at = (dx: number, dy: number, dz = 0): V3 => [x + dx, y + dy, z + dz];
  const poly = '#222423';
  const alu = '#2d3031';
  const rail = '#1b1d1e';
  const slot = '#121314';
  const glassMag = '#3a3f3b';
  const optic = '#1d1f20';
  // coronha esqueletada (perfil com o vão) e chapa de borracha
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
  const sg = new THREE.ExtrudeGeometry(stock, { depth: 0.022, bevelEnabled: false });
  sg.translate(0, 0, -0.011);
  b.add(sg, poly, { pos: at(0, 0) });
  box(b, 0.01, 0.072, 0.027, '#161718', at(0.004, -0.016));
  // dobradiça e caixa superior de alumínio com o trilho contínuo; janela de ejeção à direita e alavanca à esquerda
  box(b, 0.014, 0.034, 0.026, GUN_METAL, at(0.107, -0.002));
  box(b, 0.15, 0.022, 0.025, alu, at(0.189, 0.006));
  box(b, 0.28, 0.006, 0.017, rail, at(0.252, 0.02));
  box(b, 0.012, 0.007, 0.012, GUN_METAL, at(0.236, 0.01, -0.017));
  // guarda-mão quadrado M-LOK com duas fendas de cada lado e o batente da mão embaixo
  box(b, 0.13, 0.031, 0.03, '#272a2a', at(0.327, -0.001));
  for (const dx of [0.3, 0.352]) box(b, 0.026, 0.006, 0.0312, slot, at(dx, 0.001));
  box(b, 0.012, 0.012, 0.012, poly, at(0.36, -0.022));
  // caixa inferior de polímero, poço do carregador alargado e guarda-mato em ângulo até o poço
  box(b, 0.13, 0.02, 0.027, poly, at(0.18, -0.014));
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
    poly,
  );
  box(b, 0.048, 0.005, 0.008, poly, at(0.181, -0.04), [0, 0, 0.29]);
  box(b, 0.005, 0.016, 0.004, GUN_METAL, at(0.17, -0.031), [0, 0, 0.25]);
  // empunhadura inclinada com sulcos (perfil) e carregador com a base mais larga
  b.side(
    [
      [0.0, 0.0],
      [0.03, 0.0],
      [0.022, -0.026],
      [0.018, -0.036],
      [0.014, -0.05],
      [-0.006, -0.05],
      [-0.006, -0.042],
      [0.0, -0.03],
    ],
    0.024,
    poly,
    at(0.128, -0.022),
  );
  b.side(
    [
      [0, 0],
      [0.042, 0],
      [0.05, -0.06],
      [0.012, -0.064],
    ],
    0.022,
    glassMag,
    at(0.206, -0.034),
  );
  box(b, 0.044, 0.008, 0.026, poly, at(0.237, -0.1));
  box(b, 0.026, 0.03, 0.0225, '#4c5550', at(0.226, -0.06));
  // cano exposto e quebra-chamas
  cyl(b, 0.0055, 0.0055, 0.06, GUN_METAL, at(0.42, 0), [0, 0, Math.PI / 2], 6);
  lathe(
    b,
    [
      [0.447, 0.0075],
      [0.472, 0.0065],
    ],
    rail,
    at(0, 0),
    6,
  );
  // luneta de aumento variável numa base de duas argolas
  box(b, 0.07, 0.006, 0.014, GUN_METAL, at(0.188, 0.026));
  for (const dx of [0.165, 0.21]) box(b, 0.008, 0.018, 0.02, GUN_METAL, at(dx, 0.034));
  lathe(
    b,
    [
      [0.128, 0.0125],
      [0.152, 0.0125],
      [0.16, 0.0085],
      [0.218, 0.0085],
      [0.23, 0.0115],
      [0.244, 0.0115],
    ],
    optic,
    at(0, 0.042),
    7,
  );
  cyl(b, 0.006, 0.006, 0.012, optic, at(0.188, 0.055), undefined, 5);
  if (modelDetail() !== 'standard') cyl(b, 0.006, 0.006, 0.012, optic, at(0.188, 0.042, -0.012), [Math.PI / 2, 0, 0], 5);
  box(b, 0.002, 0.022, 0.022, LENS, at(0.129, 0.042));
  box(b, 0.002, 0.02, 0.02, LENS, at(0.243, 0.042));
  // massas de mira rebatidas (atrás e na frente do trilho) e lanterna à direita
  box(b, 0.014, 0.012, 0.014, rail, at(0.382, 0.028));
  cyl(b, 0.0065, 0.0075, 0.034, '#1a1b1c', at(0.355, 0.004, 0.024), [0, 0, Math.PI / 2], 6);
  return at(0.472, 0);
}

/** Metralhadora de apoio (caixa de munição, camisa do cano furada, bipé recolhido). Devolve a boca do cano. */
function machineGun(b: PartBuilder, o: V3): V3 {
  const [x, y, z] = o;
  const at = (dx: number, dy: number, dz = 0): V3 => [x + dx, y + dy, z + dz];
  b.side(
    [
      [0, -0.05],
      [0, 0.022],
      [0.13, 0.024],
      [0.13, -0.012],
      [0.06, -0.05],
    ],
    0.03,
    POLYMER,
    at(0, 0),
  );
  box(b, 0.22, 0.068, 0.046, GUN_METAL, at(0.24, 0.004));
  box(b, 0.09, 0.028, 0.026, '#1e2022', at(0.22, 0.05));
  box(b, 0.006, 0.018, 0.018, LENS, at(0.268, 0.05));
  box(b, 0.03, 0.07, 0.028, POLYMER, at(0.155, -0.048), [0, 0, -0.3]);
  box(b, 0.085, 0.085, 0.06, '#3e4131', at(0.25, -0.07, -0.04));
  box(b, 0.05, 0.012, 0.03, '#8d7340', at(0.25, -0.02, -0.02), [0.4, 0, 0]);
  box(b, 0.07, 0.012, 0.012, GUN_METAL, at(0.42, 0.05));
  for (const dx of [0.39, 0.45]) box(b, 0.01, 0.03, 0.01, GUN_METAL, at(dx, 0.035));
  cyl(b, 0.024, 0.024, 0.2, '#2f3134', at(0.45, 0), [0, 0, Math.PI / 2], 8);
  cyl(b, 0.013, 0.013, 0.12, GUN_METAL, at(0.61, 0), [0, 0, Math.PI / 2], 6);
  cyl(b, 0.02, 0.018, 0.04, '#1e2022', at(0.69, 0), [0, 0, Math.PI / 2], 6);
  for (const dz of [-0.018, 0.018]) box(b, 0.18, 0.01, 0.01, GUN_METAL, at(0.5, -0.035, dz));
  return at(0.71, 0);
}

/** Altura e afastamento do tubo do lança-rojão: apoiado no alto do ombro direito, ao lado do capacete. */
const RPG_Y = 0.062;
const RPG_Z = 0.105;

/**
 * Lança-rojão no ombro direito. Referência de forma: RPG-7 com a granada PG-7 (tubo fino de aço, bocal traseiro em
 * sino, protetor de calor de madeira no meio, empunhadura do gatilho e empunhadura da frente embaixo, luneta do
 * lado esquerdo e a ogiva em fuso, bem mais larga que o tubo). ≈ 1,4 m com a granada. Devolve a ponta da ogiva.
 */
function rpg7(b: PartBuilder): V3 {
  const y = RPG_Y;
  const z = RPG_Z;
  const steel = '#30332d';
  // bocal traseiro em sino, tubo e anel da boca
  lathe(b, [[-0.25, 0.032], [-0.215, 0.024], [-0.19, 0.017], [-0.17, 0.016]], steel, [0, y, z], 9);
  cyl(b, 0.016, 0.016, 0.5, steel, [0.08, y, z], [0, 0, Math.PI / 2], 8);
  cyl(b, 0.019, 0.019, 0.022, steel, [0.32, y, z], [0, 0, Math.PI / 2], 8);
  // protetor de calor de madeira (onde o tubo apoia no ombro)
  cyl(b, 0.024, 0.024, 0.15, C.wood, [0.015, y, z], [0, 0, Math.PI / 2], 8);
  // empunhadura do gatilho (com o guarda-mato) e empunhadura da frente
  box(b, 0.024, 0.062, 0.022, '#2a2622', [0.118, y - 0.052, z], [0, 0, -0.22]);
  box(b, 0.034, 0.006, 0.01, steel, [0.14, y - 0.04, z]);
  box(b, 0.022, 0.05, 0.022, '#2a2622', [0.19, y - 0.044, z]);
  // alças de mira (atrás e na boca) e luneta do lado esquerdo, presa num suporte
  box(b, 0.012, 0.016, 0.012, steel, [0.1, y + 0.022, z]);
  box(b, 0.008, 0.022, 0.008, steel, [0.3, y + 0.024, z]);
  box(b, 0.03, 0.014, 0.024, steel, [0.13, y + 0.006, z - 0.026]);
  box(b, 0.085, 0.026, 0.024, '#24272a', [0.13, y + 0.024, z - 0.04]);
  cyl(b, 0.014, 0.011, 0.024, '#161718', [0.077, y + 0.026, z - 0.04], [0, 0, Math.PI / 2], 7);
  box(b, 0.004, 0.016, 0.016, LENS, [0.174, y + 0.026, z - 0.04]);
  // granada: motor fino saindo da boca e a ogiva em fuso, mais larga que o tubo, com a espoleta na ponta
  lathe(
    b,
    [
      [0.33, 0.013],
      [0.37, 0.013],
      [0.39, 0.024],
      [0.44, 0.034],
      [0.475, 0.034],
      [0.54, 0.016],
      [0.59, 0.004],
      [0.605, 0],
    ],
    '#56593c',
    [0, y, z],
    9,
  );
  return [0.605, y, z];
}

/** Arma pendurada nas costas (fuzil de lado, na diagonal), para quem leva outra coisa nas mãos. */
function slungRifle(b: PartBuilder): void {
  const g = new PartBuilder();
  hk416(g, [-0.27, 0, 0]);
  const m = new THREE.Matrix4().compose(new THREE.Vector3(-0.19, 0.17, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0.15, 0.9, 'XYZ')), new THREE.Vector3(1, 1, 1));
  b.merge(g.build(), m);
}

// ------------------------------------------------------------------ peças do corpo

/**
 * Cabeça com a origem no quadril: crânio e queixo lisos, nariz, orelhas e óculos balísticos envolventes (dão a frente
 * do rosto de longe). `ears` = false quando o fone do capacete cobre as orelhas.
 */
function head(b: PartBuilder, u: Uniform, o: { glasses: boolean; ears: boolean }): void {
  tube(b, [[0.004, 0.305, 0], [0.012, 0.372, 0]], [0.037, 0.033], u.skin, 6, 1, { caps: false });
  egg(b, [0.006, 0.424, 0], [0.062, 0.068, 0.057], u.skin, 9);
  egg(b, [0.028, 0.389, 0], [0.045, 0.04, 0.046], u.skin, 6);
  box(b, 0.016, 0.026, 0.014, u.skin, [0.068, 0.415, 0], [0, 0, 0.32]);
  if (o.ears) for (const s of [-1, 1]) egg(b, [0.004, 0.418, s * 0.057], [0.013, 0.019, 0.008], u.skin, 4);
  if (o.glasses)
    tube(
      b,
      [
        [0.026, 0.433, -0.056],
        [0.058, 0.433, -0.04],
        [0.07, 0.432, 0],
        [0.058, 0.433, 0.04],
        [0.026, 0.433, 0.056],
      ],
      0.012,
      '#15181b',
      3,
      4,
      { ref: [0, 1, 0], ell: [1, 0.4] },
    );
}

/**
 * Capacete balístico (perfil torneado com a borda), com a capa na cor do uniforme e a faixa na cor da nação. O das
 * forças especiais é de corte alto (as orelhas de fora, com o fone do rádio), com trilhos dos lados, contrapeso atrás
 * e os óculos de visão noturna erguidos; o do exército, de corte comum, só com o suporte da visão noturna.
 */
function helmet(b: PartBuilder, a: PartBuilder, u: Uniform, sf: boolean): void {
  const h = new PartBuilder();
  const ha = new PartBuilder();
  const rim = sf ? 0.014 : 0;
  const seg = more(10, 2, 4);
  const fine = modelDetail() !== 'standard';
  const shell = new THREE.LatheGeometry(
    (
      [
        [0.083, rim],
        [0.087, rim + 0.006],
        [0.084, 0.04],
        [0.066, 0.075],
        [0.034, 0.093],
        [0, 0.097],
      ] as [number, number][]
    ).map(([r, py]) => new THREE.Vector2(r, py)),
    seg,
  );
  h.add(shell, u.helmet);
  if (fine) h.add(new THREE.TorusGeometry(0.0845, 0.0045, 3, seg), u.helmet, { pos: [0, rim + 0.002, 0], rot: [Math.PI / 2, 0, 0] });
  ha.add(new THREE.LatheGeometry([new THREE.Vector2(0.0885, rim + 0.012), new THREE.Vector2(0.0878, rim + 0.026)], seg), '#ffffff');
  if (sf) {
    // suporte da visão noturna na frente
    box(h, 0.014, 0.026, 0.03, GUN_METAL, [0.086, 0.045, 0], [0, 0, -0.25]);
    for (const s of [-1, 1]) box(h, 0.07, 0.012, 0.008, '#2a2b28', [0, 0.034, s * 0.083]);
    box(h, 0.022, 0.036, 0.05, u.pouch, [-0.09, 0.04, 0], [0, 0, 0.3]);
    for (const s of [-1, 1]) cyl(h, 0.013, 0.013, 0.044, '#1e2022', [0.1, 0.082, s * 0.02], [0, 0, 0.45], 5);
  } else {
    // óculos de proteção presos na frente do capacete, com a tira em volta
    h.add(new THREE.LatheGeometry([new THREE.Vector2(0.0865, 0.038), new THREE.Vector2(0.084, 0.05)], seg), '#2b2a25');
    slab(h, 0.074, 0.026, 0.02, '#2b2a25', [0.084, 0.046, 0], [0, 0, -0.35]);
    box(h, 0.004, 0.017, 0.062, '#3e4c52', [0.0945, 0.048, 0], [0, 0, -0.35]);
  }
  const m = new THREE.Matrix4().compose(new THREE.Vector3(-0.004, 0.428, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.1)), new THREE.Vector3(1.07, 1, 1.02));
  b.merge(h.build(), m);
  a.merge(ha.build(), m);
  if (sf) {
    // fone do rádio por cima das orelhas, com o microfone na frente da boca
    for (const s of [-1, 1]) cyl(b, 0.026, 0.026, 0.022, '#262827', [0.002, 0.418, s * 0.062], [Math.PI / 2, 0, 0], 6);
    tube(b, [[0.012, 0.402, 0.074], [0.05, 0.382, 0.06], [0.074, 0.384, 0.024]], 0.0035, '#1a1b1c', 3, 3);
  } else if (modelDetail() !== 'standard') {
    // jugular até o queixo
    tube(b, [[-0.004, 0.43, -0.062], [0.03, 0.37, -0.04], [0.052, 0.356, 0], [0.03, 0.37, 0.04], [-0.004, 0.43, 0.062]], 0.004, u.webbing, 3, 5);
  }
}

/** Tronco com a origem no quadril. `extras` acrescenta o equipamento de cada função. */
function buildTorso(u: Uniform, sf: boolean, extras: (b: PartBuilder, a: PartBuilder) => void, pack = true): ModelLayers {
  const l = layers();
  const b = l.body;
  const a = l.accent;
  // quadril e tronco num volume só (mais largo no peito, cintura marcada), ombros caídos até o braço
  tube(
    b,
    [
      [0, -0.07, 0],
      [0, 0.02, 0],
      [0, 0.13, 0],
      [0.004, 0.245, 0],
      [0, 0.312, 0],
    ],
    [0.094, 0.112, 0.1, 0.127, 0.104],
    u.cloth,
    8,
    5,
    { ref: [1, 0, 0], ell: [0.66, 1] },
  );
  // trapézio até os ombros (no padrão, o deltoide do braço já fecha o ombro)
  if (modelDetail() !== 'standard')
    tube(
    b,
    [
      [-0.004, 0.282, -0.142],
      [-0.004, 0.312, 0],
      [-0.004, 0.282, 0.142],
    ],
    [0.036, 0.05, 0.036],
    u.cloth,
    6,
    3,
    { ref: [0, 1, 0], ell: [0.72, 1] },
  );
  // cinto de guarnição com a fivela e a bolsa de descarte atrás
  band(b, 0.081, 0.03, 0.117, 0.035, u.webbing);
  box(b, 0.008, 0.024, 0.04, GUN_METAL, [0.081, 0.035, 0]);
  if (modelDetail() !== 'standard') box(b, 0.04, 0.05, 0.08, u.pouch, [-0.088, 0.01, 0.03]);
  // colete porta-placas: placas da frente e de trás, faixa em volta da cintura e as alças dos ombros
  slab(b, 0.2, 0.17, 0.032, u.vest, [0.082, 0.19, 0], [0, 0, -0.06]);
  slab(b, 0.2, 0.18, 0.03, u.vest, [-0.079, 0.195, 0], [0, 0, 0.05]);
  band(b, 0.088, 0.085, 0.121, 0.12, u.vest);
  for (const s of [-1, 1])
    tube(
      b,
      [
        [0.074, 0.268, s * 0.071],
        [0.024, 0.333, s * 0.076],
        [-0.036, 0.333, s * 0.076],
        [-0.072, 0.27, s * 0.071],
      ],
      0.015,
      u.vest,
      4,
      3,
      { ref: [0, 1, 0], ell: [0.45, 1.25] },
    );
  // porta-carregadores com as abas, bolsa administrativa com a bandeira da nação e rádio do lado esquerdo
  for (const dz of [-0.056, 0, 0.056]) {
    box(b, 0.03, 0.066, 0.05, u.pouch, [0.108, 0.142, dz]);
    if (modelDetail() !== 'standard') box(b, 0.034, 0.016, 0.053, u.webbing, [0.11, 0.172, dz]);
  }
  box(b, 0.022, 0.046, 0.12, u.pouch, [0.104, 0.232, 0]);
  box(a, 0.004, 0.024, 0.036, '#ffffff', [0.116, 0.238, -0.03]);
  box(b, 0.044, 0.07, 0.03, u.pouch, [-0.008, 0.14, -0.134]);
  if (sf) {
    // antena do rádio, bolsas extras dos lados e coldre da pistola no quadril direito
    tube(b, [[-0.02, 0.17, -0.138], [-0.034, 0.33, -0.136], [-0.05, 0.47, -0.12]], 0.003, '#1a1b1c', 3, 3);
    box(b, 0.05, 0.06, 0.026, u.pouch, [0.0, 0.14, 0.134]);
    box(b, 0.05, 0.075, 0.024, '#232524', [0.0, -0.025, 0.128], [0, 0, -0.15]);
    box(b, 0.03, 0.03, 0.018, '#1a1b1c', [-0.01, 0.025, 0.128], [0, 0, 0.35]);
  } else {
    cyl(b, 0.026, 0.026, 0.066, '#4a4d36', [-0.055, 0.01, 0.124], undefined, 6);
  }
  // exército: colete com gola protetora em volta do pescoço
  if (!sf) b.add(new THREE.TorusGeometry(0.052, 0.015, 3, more(9, 2, 4)), u.vest, { pos: [0.002, 0.312, 0], rot: [Math.PI / 2, 0, 0], scale: [0.95, 1.12, 1] });
  head(b, u, { glasses: true, ears: !sf });
  helmet(b, a, u, sf);
  if (pack) {
    // mochila de assalto (cantos chanfrados), bolsas dos lados e o saco de dormir enrolado em cima; a aba leva a cor da nação
    slab(b, 0.17, 0.21, 0.07, u.pack, [-0.142, 0.185, 0], [0, 0, 0.05]);
    for (const s of [-1, 1]) box(b, 0.055, 0.085, 0.028, u.pack, [-0.14, 0.15, s * 0.098]);
    cyl(b, 0.034, 0.034, 0.2, '#6b6a4a', [-0.14, 0.315, 0], [Math.PI / 2, 0, 0], 7);
    box(a, 0.008, 0.06, 0.1, '#ffffff', [-0.18, 0.245, 0], [0, 0, 0.05]);
  }
  extras(b, a);
  return l.build();
}

/**
 * Braços (origem no meio dos ombros) com o que as mãos seguram: deltoide, braço com o bíceps, cotoveleira, antebraço
 * afinando até o punho, luva com o polegar e a bandeira da nação no alto do braço.
 */
function buildArms(u: Uniform, hands: { r: V3; l: V3; er: V3; el: V3 }, held: (b: PartBuilder) => void, patch = true): ModelLayers {
  const l = layers();
  const b = l.body;
  for (const [sh, el, hand, s] of [
    [[0, -0.008, 0.142], hands.er, hands.r, 1],
    [[0, -0.008, -0.142], hands.el, hands.l, -1],
  ] as [V3, V3, V3, number][]) {
    egg(b, sh, [0.046, 0.047, 0.042], u.cloth, 5);
    // exército: protetor de ombro do colete por cima do deltoide
    if (u === UNIFORMS.army) egg(b, [sh[0] - 0.002, sh[1] + 0.006, sh[2] + s * 0.006], [0.05, 0.036, 0.046], u.vest, 5);
    tube(b, [sh, el], [0.04, 0.036, 0.03], u.cloth, 6, 2, { caps: false });
    egg(b, el, [0.031, 0.031, 0.031], u.clothDark, 5);
    const wrist: V3 = [el[0] + (hand[0] - el[0]) * 0.82, el[1] + (hand[1] - el[1]) * 0.82, el[2] + (hand[2] - el[2]) * 0.82];
    tube(b, [el, wrist], [0.031, 0.029, 0.023], u.cloth, 6, 2, { caps: false });
    egg(b, hand, [0.026, 0.024, 0.021], u.glove, 5);
    if (modelDetail() !== 'standard')
      egg(b, [hand[0] + 0.01, hand[1] + 0.012, hand[2] - s * 0.014], [0.014, 0.009, 0.009], u.glove, 4);
    if (patch) {
      const t = 0.32;
      l.accent.add(new THREE.BoxGeometry(0.03, 0.036, 0.004), '#ffffff', {
        pos: [sh[0] + (el[0] - sh[0]) * t, sh[1] + (el[1] - sh[1]) * t, sh[2] + (el[2] - sh[2]) * t + s * 0.039],
      });
    }
  }
  held(b);
  return l.build();
}

/**
 * Coxa (origem no quadril), canela (origem no joelho, até o tornozelo) e pé (origem no tornozelo). Calça com bolso
 * lateral e joelheira; bota de cano alto com o pé arredondado e a sola, em peça própria para ficar plana no chão
 * (14/12). O espião usa calça social e sapato baixo.
 */
function buildLegs(u: Uniform, tactical = true): LegParts {
  const t = new PartBuilder();
  tube(
    t,
    [
      [0, 0.016, 0],
      [0.005, -0.12, 0],
      [0.006, -LEG.thigh - 0.004, 0],
    ],
    [0.062, 0.054, 0.043],
    u.cloth,
    7,
    3,
    { ref: [1, 0, 0], ell: [1, 0.92] },
  );
  if (tactical) box(t, 0.05, 0.066, 0.096, u.clothDark, [0.004, -0.155, 0]);
  const s = new PartBuilder();
  tube(
    s,
    [
      [0.006, 0.012, 0],
      [-0.004, -0.075, 0],
      [0.002, -0.19, 0],
    ],
    [0.043, 0.045, 0.033],
    u.cloth,
    7,
    3,
    { ref: [1, 0, 0], ell: [1, 0.92] },
  );
  if (tactical) egg(s, [0.037, -0.018, 0], [0.02, 0.036, 0.036], u.webbing, 5);
  // cano da bota até o tornozelo (o pé continua na peça de baixo)
  tube(s, [[0.003, tactical ? -0.168 : -0.2, 0], [0, -LEG.ankle - 0.008, 0]], [0.038, 0.04], u.boot, 7, 1, { caps: false });
  const f = new PartBuilder();
  // pé: tornozelo, peito do pé arredondado até a ponta e a sola com o salto (origem no tornozelo)
  egg(f, [0, -0.006, 0], [0.036, 0.026, 0.037], u.boot, 6);
  tube(
    f,
    [
      [LEG.heel + 0.004, -0.019, 0],
      [0.022, -0.022, 0],
      [LEG.toe - 0.008, -0.028, 0],
    ],
    [0.03, 0.032, 0.022],
    u.boot,
    6,
    3,
    { ref: [0, 1, 0], ell: [0.65, 1] },
  );
  box(f, LEG.toe - LEG.heel, 0.013, 0.062, '#1b1a17', [(LEG.toe + LEG.heel) / 2, -LEG.sole + 0.0065, 0]);
  return { thigh: t.build(), shin: s.build(), foot: f.build() };
}

// ------------------------------------------------------------------ funções (kits)

/**
 * Posição de tiro do fuzil: coronha no bolso do ombro direito, rosto na coronha (a linha de mira na altura dos olhos),
 * mão direita na empunhadura e a esquerda no guarda-mão; cotovelo direito aberto para fora, o esquerdo embaixo da arma.
 */
const RIFLE_BUTT: V3 = [0.035, 0.058, 0.068];
const RIFLE_HANDS = { r: [0.2, 0.006, 0.07] as V3, l: [0.35, 0.02, 0.062] as V3, er: [0.05, -0.125, 0.2] as V3, el: [0.2, -0.095, -0.05] as V3 };
/**
 * CZ BREN 2 (13/12): a luneta fica mais baixa que a mira holográfica do HK416, então a arma sobe um pouco no ombro para
 * o olho ficar atrás da ocular; mão direita na empunhadura e a esquerda embaixo do guarda-mão, atrás do batente.
 */
const BREN_BUTT: V3 = [0.035, 0.062, 0.068];
const BREN_HANDS = { r: [0.18, 0.012, 0.068] as V3, l: [0.33, 0.034, 0.064] as V3, er: [0.05, -0.12, 0.2] as V3, el: [0.19, -0.09, -0.05] as V3 };
/** Metralhadora: mais pesada, a mão esquerda segura por baixo, perto da caixa. */
const MG_HANDS = { r: [0.18, -0.012, 0.075] as V3, l: [0.3, -0.004, 0.072] as V3, er: [0.06, -0.14, 0.19] as V3, el: [0.17, -0.11, -0.07] as V3 };
/**
 * Lança-rojão: mão direita na empunhadura do gatilho, logo à frente do ombro (cotovelo para baixo, colado ao corpo);
 * a esquerda na empunhadura da frente, com o antebraço cruzando o peito.
 */
const RPG_HANDS = { r: [0.118, RPG_Y - 0.06, RPG_Z] as V3, l: [0.19, RPG_Y - 0.05, RPG_Z - 0.004] as V3, er: [0.01, -0.12, 0.2] as V3, el: [0.11, -0.085, -0.04] as V3 };

interface KitDef {
  uniform: 'army' | 'sf' | 'spy';
  torso: string;
  arms: keyof typeof WEAPON_PROFILES;
  carry: number;
  buildTorso: () => ModelLayers;
  buildArms: () => { layers: ModelLayers; muzzle: V3 };
}

function armsWith(u: Uniform, hands: { r: V3; l: V3; er: V3; el: V3 }, held: (b: PartBuilder) => V3, patch = true): { layers: ModelLayers; muzzle: V3 } {
  let muzzle: V3 = [0.5, 0, 0];
  const layers = buildArms(u, hands, (b) => (muzzle = held(b)), patch);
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
  head(b, u, { glasses: false, ears: true });
  cyl(b, 0.14, 0.14, 0.014, '#1e1f22', [0, 0.468, 0], undefined, 12);
  cyl(b, 0.074, 0.084, 0.09, '#1e1f22', [0, 0.52, 0], undefined, 10);
  cyl(a, 0.085, 0.085, 0.024, '#ffffff', [0, 0.488, 0], undefined, 10);
  return l.build();
}

function kitDef(kit: Kit): KitDef {
  const u = UNIFORMS[kit === 'sf' ? 'sf' : kit === 'spy' ? 'spy' : 'army'];
  const plain = () => buildTorso(u, false, () => {});
  const rifleArms = () => armsWith(u, RIFLE_HANDS, (b) => hk416(b, RIFLE_BUTT));
  switch (kit) {
    case 'rifle':
      return { uniform: 'army', torso: 'army', arms: 'rifle', carry: -0.55, buildTorso: plain, buildArms: rifleArms };
    case 'mg':
      return { uniform: 'army', torso: 'army', arms: 'mg', carry: -0.45, buildTorso: plain, buildArms: () => armsWith(u, MG_HANDS, (b) => machineGun(b, [0.02, 0.03, 0.075])) };
    case 'at':
      return {
        uniform: 'army',
        torso: 'army',
        arms: 'at',
        // marcha: o tubo vai apoiado no ombro, apontado para o alto
        carry: 0.38,
        buildTorso: plain,
        buildArms: () => armsWith(u, RPG_HANDS, (b) => rpg7(b)),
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
            // granadas PG-7 em pé, a ogiva em fuso para cima (as mesmas do lança-rojão)
            for (const dz of [-0.05, 0.05]) {
              cyl(b, 0.013, 0.013, 0.12, GUN_METAL, [-0.2, 0.17, dz], undefined, 6);
              lathe(b, [[0.23, 0.013], [0.25, 0.024], [0.3, 0.034], [0.335, 0.034], [0.4, 0.016], [0.45, 0.004], [0.465, 0]], '#56593c', [-0.2, 0, dz], 7, true);
            }
            box(b, 0.022, 0.02, 0.15, u.webbing, [-0.19, 0.24, 0]);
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
        buildArms: () => armsWith(u, BREN_HANDS, (b) => bren2(b, BREN_BUTT)),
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
          }, false),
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
    const legs = buildLegs(UNIFORMS[def.uniform], def.uniform !== 'spy');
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
      l.body.merge(legs.foot, new THREE.Matrix4().makeTranslation(x, LEG.sole, z + dz));
    }
    for (const g of [torso.body, torso.accent, torso.glass, arms.layers.body, arms.layers.accent, arms.layers.glass, legs.thigh, legs.shin, legs.foot]) g.dispose();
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
    c.legs.push(buildLegs(UNIFORMS[def.uniform], def.uniform !== 'spy'));
    c.legKeys.set(def.uniform, legs);
  }
  c.soldiers.push({ hip, torso, arms, legs, shoulder: SHOULDER, carry: def.carry, delay, weapon: WEAPON_PROFILES[def.arms] });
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
      out.push({ layers: { body: legs.foot, accent: empty, glass: empty }, matrix: new THREE.Matrix4().makeTranslation(s.hip[0], LEG.sole, s.hip[2] + dz) });
    }
  }
  return out;
}
