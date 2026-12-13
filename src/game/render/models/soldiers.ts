import * as THREE from 'three';
import { buildHead, HEAD_COLORS, type HeadLook } from './headgear.ts';
import { C, layers, modelDetail, PartBuilder, type ModelLayers } from './kit.ts';
import { band, box, cyl, egg, eulerAlongX, finishSoldierPart, lathe, limb, paint, plate, ring, slab, tube, type V3 } from './soldierPrims.ts';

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
  /** Camisa e calça. */
  cloth: string;
  /** Gola, punhos, bolsos e a barra da calça. */
  clothDark: string;
  /** Colete (no espião, o sobretudo). */
  vest: string;
  pouch: string;
  webbing: string;
  pack: string;
  boot: string;
  sole: string;
  glove: string;
  /** Joelheiras, cotoveleiras e o reforço das luvas (rígidos). */
  pad: string;
}

/**
 * Paleta militar (14/12): verde-oliva, verde-escuro, coiote, cinza e carvão, sem cor saturada (a cor da nação vai só
 * nas faixas e bandeiras). Cada cor carrega o material que representa (`paint`).
 */
const UNIFORMS: Record<'army' | 'sf' | 'spy', Uniform> = {
  // espião (06/12): sobretudo e calça escuros, sapato social e luvas de couro
  spy: {
    cloth: paint('#35373b', 'fabric'),
    clothDark: paint('#2a2c30', 'fabric'),
    vest: paint('#3a3c40', 'fabric'),
    pouch: paint('#36383d', 'fabric'),
    webbing: paint('#1f2023', 'leather'),
    pack: paint('#34363b', 'fabric'),
    boot: paint('#151619', 'leather'),
    sole: paint('#0f1011', 'rubber'),
    glove: paint('#1a1a1c', 'leather'),
    pad: paint('#393b3f', 'fabric'),
  },
  army: {
    cloth: paint('#4b5139', 'fabric'),
    clothDark: paint('#3b4030', 'fabric'),
    vest: paint('#41452f', 'fabric'),
    pouch: paint('#58563c', 'fabric'),
    webbing: paint('#30332a', 'fabric'),
    pack: paint('#535239', 'fabric'),
    boot: paint('#463c30', 'leather'),
    sole: paint('#1f1d1a', 'rubber'),
    glove: paint('#37362f', 'leather'),
    pad: paint('#3d4032', 'rigid'),
  },
  sf: {
    cloth: paint('#3c4245', 'fabric'),
    clothDark: paint('#30353a', 'fabric'),
    vest: paint('#6b6048', 'fabric'),
    pouch: paint('#615743', 'fabric'),
    webbing: paint('#2c2e2c', 'fabric'),
    pack: paint('#4e4a3b', 'fabric'),
    boot: paint('#2c2a26', 'leather'),
    sole: paint('#181817', 'rubber'),
    glove: paint('#272725', 'leather'),
    pad: paint('#323534', 'rigid'),
  },
};

/** Ferragens (fivelas, botões, suportes) e outras cores do equipamento do corpo. */
const HARDWARE = paint('#3a3e40', 'metal');
const SHIRT = paint('#cfcdc5', 'fabric');
const CHARGE = paint('#8a7f55', 'rigid');
const RADIO = paint('#56603f', 'rigid');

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
  /** Jeito de andar: 1 = furtivo (espião: baixo, macio, sem quicar), 0 = de tropa. */
  stealth: number;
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
  // maleta (espião, 14/12): balanço macio e contido, sem chacoalhar (andar furtivo)
  briefcase: { freq: 5, damp: 0.62, heave: 1.1, kick: 0, back: 0, rest: 0 },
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
//
// Redesenho de 14/12 (docs/INFANTARIA_EFEITOS_E_GPU.md, seção 8): soldados sem rosto, cada um da esquadra com a sua
// máscara e cobertura (`headgear.ts`), roupa em camadas (camisa de combate com gola, colete porta-placas com o recorte
// de ombro, cinto de guarnição, mochila com as alças passando pelos ombros), luvas com dedos e polegar, joelheiras e
// cotoveleiras rígidas, calça presa sobre a bota e a bota com cano, peito do pé e sola grossa com salto. As cores
// passam por `paint`: cada uma diz de que material é, e o acabamento (`finishSoldierPart`) dá a aspereza de cada um.

type VestKind = 'plate' | 'heavy' | 'rig' | 'sf';

/** Aparência de um soldado: cabeça, colete, mochila e o tom das bolsas (mistura de equipamento na esquadra). */
interface Look {
  head: HeadLook;
  vest: VestKind;
  pack: boolean;
  pouch?: string;
}

/** Tronco com a origem no quadril. `extras` acrescenta o equipamento de cada função. */
function buildTorso(u: Uniform, look: Look, extras: (b: PartBuilder, a: PartBuilder) => void): ModelLayers {
  const l = layers();
  const b = l.body;
  const a = l.accent;
  const F = modelDetail() !== 'standard';
  const pouch = look.pouch ?? u.pouch;
  // corpo: pelve, cintura marcada, caixa torácica mais larga e ombros caídos (camisa de combate)
  tube(
    b,
    [
      [0, -0.075, 0],
      [0, 0.02, 0],
      [0, 0.12, 0],
      [0.006, 0.235, 0],
      [0, 0.3, 0],
    ],
    [0.092, 0.108, 0.096, 0.123, 0.106],
    u.cloth,
    F ? 8 : 6,
    4,
    { ref: [1, 0, 0], ell: [0.66, 1] },
  );
  // trapézio até os ombros (no padrão, as alças do colete e o deltoide do braço já fecham o ombro)
  if (F)
    tube(
      b,
      [
        [-0.006, 0.278, -0.138],
        [-0.004, 0.31, 0],
        [-0.006, 0.278, 0.138],
      ],
      [0.037, 0.05, 0.037],
      u.cloth,
      6,
      3,
      { ref: [0, 1, 0], ell: [0.72, 1] },
    );
  // gola da camisa: a máscara entra nela (sem degrau entre o pescoço e a roupa)
  tube(
    b,
    [
      [0, 0.29, 0],
      [0.006, 0.33, 0],
    ],
    [0.062, 0.048],
    u.clothDark,
    7,
    1,
    { caps: false },
  );
  // cinto de guarnição (largo), fivela, primeiros socorros atrás e cantil do lado
  band(b, 0.084, 0.038, 0.12, 0.034, u.webbing);
  box(b, 0.008, 0.026, 0.04, HARDWARE, [0.084, 0.034, 0]);
  slab(b, 0.08, 0.05, 0.036, pouch, [-0.098, 0.028, 0]);
  if (look.vest !== 'sf') cyl(b, 0.025, 0.025, 0.064, pouch, [-0.05, 0.012, 0.126], undefined, 7);
  vest(b, a, u, look, pouch);
  buildHead({ b, a, g: l.glass }, look.head);
  if (look.pack) {
    // mochila de assalto: corpo chanfrado com o topo arredondado, bolso da frente, tiras de compressão e as alças
    // passando por cima dos ombros até o peito; a etiqueta do bolso leva a cor da nação
    slab(b, 0.17, 0.18, 0.074, u.pack, [-0.148, 0.165, 0], [0, 0, 0.05]);
    tube(
      b,
      [
        [-0.142, 0.256, -0.08],
        [-0.142, 0.256, 0.08],
      ],
      0.036,
      u.pack,
      7,
      1,
      { ref: [1, 0, 0], ell: [1, 0.85] },
    );
    slab(b, 0.12, 0.085, 0.026, u.clothDark, [-0.196, 0.125, 0], [0, 0, 0.05]);
    box(a, 0.006, 0.026, 0.05, '#ffffff', [-0.21, 0.15, 0], [0, 0, 0.05]);
    for (const s of [-1, 1]) {
      tube(
        b,
        [
          [-0.112, 0.262, s * 0.088],
          [-0.034, 0.338, s * 0.094],
          [0.046, 0.326, s * 0.092],
          [0.092, 0.262, s * 0.088],
        ],
        0.013,
        u.pack,
        4,
        3,
        { ref: [0, 1, 0], ell: [0.5, 1.3] },
      );
      if (F) box(b, 0.006, 0.15, 0.012, u.webbing, [-0.186, 0.165, s * 0.07], [0, 0, 0.05]);
    }
  }
  extras(b, a);
  const out = l.build();
  finishSoldierPart(out.body);
  return out;
}

/** Recorte de ombro da placa (contorno em z, y): ombros chanfrados para a coronha encostar. */
const PLATE_CUT: [number, number][] = [
  [-0.1, 0.1],
  [0.1, 0.1],
  [0.102, 0.232],
  [0.064, 0.285],
  [-0.064, 0.285],
  [-0.102, 0.232],
];

/** Colete: porta-placas (comum, pesado ou de forças especiais) ou colete de peito sem placas. */
function vest(b: PartBuilder, a: PartBuilder, u: Uniform, look: Look, pouch: string): void {
  const F = modelDetail() !== 'standard';
  const flap = u.webbing;
  if (look.vest === 'rig') {
    // colete de peito: painel com quatro bolsas sobre a camisa e o arnês cruzado nas costas
    slab(b, 0.2, 0.085, 0.03, u.vest, [0.09, 0.17, 0], [0, 0, -0.05]);
    for (const dz of [-0.072, -0.024, 0.024, 0.072]) {
      slab(b, 0.042, 0.064, 0.026, pouch, [0.114, 0.165, dz], [0, 0, -0.05]);
      if (F) box(b, 0.03, 0.012, 0.044, flap, [0.118, 0.192, dz], [0, 0, -0.05]);
    }
    for (const s of [-1, 1])
      tube(
        b,
        [
          [0.088, 0.208, s * 0.085],
          [0.032, 0.326, s * 0.082],
          [-0.05, 0.312, s * 0.07],
          [-0.088, 0.2, -s * 0.03],
          [-0.084, 0.11, -s * 0.085],
        ],
        0.012,
        u.webbing,
        4,
        5,
        { ref: [0, 1, 0], ell: [0.5, 1.3] },
      );
    box(a, 0.004, 0.022, 0.034, '#ffffff', [0.13, 0.2, -0.045]);
    return;
  }
  const sf = look.vest === 'sf';
  const thick = sf ? 0.026 : 0.034;
  // placas da frente e de trás com o recorte de ombro e chanfro, a faixa da cintura e as placas laterais
  plate(b, PLATE_CUT, 0.066, 0.066 + thick, 0.12, u.vest, -0.06, [0.08, 0.19]);
  // a placa de trás some atrás da mochila
  if (!look.pack || F) plate(b, PLATE_CUT, -0.064, -0.064 - thick, 0.12, u.vest, 0.05, [-0.08, 0.19]);
  band(b, 0.09, 0.08, 0.124, 0.13, u.vest);
  for (const s of [-1, 1]) slab(b, 0.024, 0.08, 0.075, u.vest, [-0.004, 0.14, s * 0.124]);
  // alças acolchoadas dos ombros
  for (const s of [-1, 1])
    tube(
      b,
      [
        [0.074, 0.268, s * 0.07],
        [0.024, 0.335, s * 0.075],
        [-0.036, 0.335, s * 0.075],
        [-0.072, 0.27, s * 0.07],
      ],
      0.016,
      u.vest,
      4,
      3,
      { ref: [0, 1, 0], ell: [0.45, 1.3] },
    );
  // porta-carregadores com as abas e, em cima, a bolsa administrativa com a bandeira da nação
  const front = 0.066 + thick;
  for (const dz of sf ? [-0.048, 0, 0.048] : [-0.056, 0, 0.056]) {
    slab(b, 0.05, 0.068, 0.03, pouch, [front + 0.012, 0.142, dz], [0, 0, -0.06]);
    if (F) {
      slab(b, 0.054, 0.022, 0.034, flap, [front + 0.014, 0.17, dz], [0, 0, -0.06]);
      box(b, 0.006, 0.012, 0.012, HARDWARE, [front + 0.03, 0.172, dz]);
    }
  }
  slab(b, 0.11, 0.046, 0.022, pouch, [front + 0.004, 0.232, 0], [0, 0, -0.06]);
  box(a, 0.004, 0.022, 0.034, '#ffffff', [front + 0.016, 0.236, -0.03], [0, 0, -0.06]);
  if (look.vest === 'heavy') {
    // pesado (metralhador): protetor de pescoço, aba da virilha e bolsa grande de munição no quadril esquerdo
    tube(
      b,
      [
        [0.012, 0.316, -0.074],
        [0.06, 0.31, -0.03],
        [0.07, 0.306, 0],
        [0.06, 0.31, 0.03],
        [0.012, 0.316, 0.074],
      ],
      0.02,
      u.vest,
      5,
      5,
      { ref: [0, 1, 0], ell: [1.1, 0.75] },
    );
    slab(b, 0.11, 0.095, 0.02, u.vest, [0.092, -0.022, 0], [0, 0, -0.14]);
    slab(b, 0.07, 0.075, 0.07, pouch, [0.035, 0.005, -0.126]);
    box(b, 0.075, 0.016, 0.074, flap, [0.035, 0.044, -0.126]);
  } else if (sf) {
    // forças especiais: bolsa canguru sob os carregadores, rádio com antena, bolsa extra e o coldre no quadril
    slab(b, 0.15, 0.04, 0.024, pouch, [front + 0.006, 0.094, 0], [0, 0, -0.06]);
    slab(b, 0.05, 0.065, 0.03, u.pouch, [-0.004, 0.15, -0.14]);
    tube(b, [[-0.02, 0.18, -0.14], [-0.034, 0.33, -0.136], [-0.05, 0.47, -0.12]], 0.003, '#1a1b1c', 3, 3);
    slab(b, 0.05, 0.06, 0.026, u.pouch, [0.0, 0.14, 0.137]);
    box(b, 0.05, 0.075, 0.024, '#232524', [0.0, -0.025, 0.13], [0, 0, -0.15]);
    box(b, 0.03, 0.03, 0.018, '#1a1b1c', [-0.01, 0.025, 0.13], [0, 0, 0.35]);
  } else {
    // rádio pequeno no lado esquerdo
    slab(b, 0.03, 0.07, 0.044, pouch, [-0.008, 0.15, -0.138]);
  }
}

/**
 * Braços (origem no meio dos ombros) com o que as mãos seguram: deltoide, braço com o bíceps, cotoveleira rígida,
 * antebraço afinando até o punho da manga, luva com a palma, os dedos fechados e o polegar (ao longo do antebraço) e a
 * bandeira da nação no alto do braço. `pads`: protetores de ombro do colete pesado.
 */
function buildArms(u: Uniform, hands: { r: V3; l: V3; er: V3; el: V3 }, held: (b: PartBuilder) => void, patch = true, pads = false): ModelLayers {
  const l = layers();
  const b = l.body;
  const F = modelDetail() !== 'standard';
  for (const [sh, el, hand, s] of [
    [[0, -0.008, 0.142], hands.er, hands.r, 1],
    [[0, -0.008, -0.142], hands.el, hands.l, -1],
  ] as [V3, V3, V3, number][]) {
    egg(b, sh, [0.048, 0.05, 0.044], u.cloth, 6);
    if (pads) egg(b, [sh[0] - 0.002, sh[1] + 0.01, sh[2] + s * 0.008], [0.054, 0.036, 0.05], u.vest, 6);
    tube(b, [sh, el], [0.042, 0.039, 0.031], u.cloth, 7, 2, { caps: false });
    const lerp = (t: number): V3 => [el[0] + (hand[0] - el[0]) * t, el[1] + (hand[1] - el[1]) * t, el[2] + (hand[2] - el[2]) * t];
    const d: V3 = [hand[0] - el[0], hand[1] - el[1], hand[2] - el[2]];
    const len = Math.hypot(...d);
    const dir: V3 = [d[0] / len, d[1] / len, d[2] / len];
    const rot = eulerAlongX(dir);
    egg(b, el, [0.031, 0.029, 0.031], u.pad, 5);
    tube(b, [el, lerp(0.8)], [0.032, 0.03, 0.025], u.cloth, 7, 2, { caps: false });
    // punho da manga por cima da luva
    tube(b, [lerp(0.7), lerp(0.8)], [0.029, 0.028], u.clothDark, 6, 1, { caps: false });
    // luva: dorso e palma, dedos fechados à frente e o polegar
    egg(b, lerp(0.9), [0.03, 0.023, 0.026], u.glove, 5, rot);
    egg(b, [hand[0] + dir[0] * 0.014, hand[1] + dir[1] * 0.014 - 0.008, hand[2] + dir[2] * 0.014], [0.018, 0.02, 0.023], u.glove, 4, rot);
    if (F) egg(b, [hand[0] + 0.008, hand[1] + 0.012, hand[2] - s * 0.016], [0.015, 0.009, 0.009], u.glove, 4, rot);
    if (F) egg(b, [lerp(0.92)[0], lerp(0.92)[1] + 0.017, lerp(0.92)[2]], [0.018, 0.006, 0.018], u.pad, 4, rot);
    if (patch) {
      const t = 0.32;
      l.accent.add(new THREE.BoxGeometry(0.03, 0.036, 0.004), '#ffffff', {
        pos: [sh[0] + (el[0] - sh[0]) * t, sh[1] + (el[1] - sh[1]) * t, sh[2] + (el[2] - sh[2]) * t + s * 0.042],
      });
    }
  }
  held(b);
  const out = l.build();
  finishSoldierPart(out.body);
  return out;
}

/**
 * Coxa (origem no quadril), canela (origem no joelho, até o tornozelo) e pé (origem no tornozelo). Calça com o bolso
 * da coxa e a joelheira rígida com a tira; a barra da calça presa sobre a bota de cano alto; pé com o peito arredondado
 * e a sola grossa com o salto, em peça própria para ficar plana no chão. O espião usa calça social e sapato baixo.
 */
function buildLegs(u: Uniform, tactical = true): LegParts {
  const F = modelDetail() !== 'standard';
  const t = new PartBuilder();
  tube(
    t,
    [
      [0, 0.018, 0],
      [0.006, -0.12, 0],
      [0.006, -LEG.thigh - 0.004, 0],
    ],
    [0.064, 0.056, 0.044],
    u.cloth,
    7,
    3,
    { ref: [1, 0, 0], ell: [1, 0.9] },
  );
  if (tactical) {
    slab(t, 0.058, 0.07, 0.016, u.clothDark, [0.054, -0.152, 0], [0, 0, -0.03]);
    if (F) slab(t, 0.062, 0.02, 0.02, u.clothDark, [0.056, -0.116, 0], [0, 0, -0.03]);
  }
  const s = new PartBuilder();
  tube(
    s,
    [
      [0.006, 0.012, 0],
      [-0.004, -0.075, 0],
      [0.002, -0.17, 0],
    ],
    [0.044, 0.046, 0.036],
    u.cloth,
    7,
    3,
    { ref: [1, 0, 0], ell: [1, 0.92] },
  );
  if (tactical) {
    // joelheira rígida com a tira atrás do joelho
    egg(s, [0.034, -0.016, 0], [0.018, 0.036, 0.034], u.pad, 5);
    if (F) ring(s, [0.004, -0.03, 0], 0.046, 0.046, 0.16, u.webbing, 0, 9);
    // barra da calça presa sobre o cano da bota
    tube(
      s,
      [
        [0.002, -0.156, 0],
        [0.002, -0.178, 0],
      ],
      [0.043, 0.045],
      u.cloth,
      7,
      1,
      { caps: false },
    );
  }
  tube(
    s,
    [
      [0.003, tactical ? -0.17 : -0.2, 0],
      [0, -LEG.ankle - 0.008, 0],
    ],
    [0.039, 0.041],
    u.boot,
    7,
    1,
    { caps: false },
  );
  if (tactical && F) box(s, 0.006, 0.036, 0.022, u.webbing, [0.04, -0.198, 0]);
  const f = new PartBuilder();
  // pé: tornozelo, peito do pé até a biqueira e a sola com o salto, de borracha (origem no tornozelo)
  egg(f, [0, -0.006, 0], [0.037, 0.027, 0.038], u.boot, 6);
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
  slab(f, 0.066, 0.016, LEG.toe - LEG.heel + 0.006, u.sole, [(LEG.toe + LEG.heel) / 2, -LEG.sole + 0.008, 0], undefined, 0.35);
  if (tactical) slab(f, 0.06, 0.024, 0.042, u.sole, [LEG.heel + 0.018, -LEG.sole + 0.012, 0], undefined, 0.3);
  return { thigh: finishSoldierPart(t.build()), shin: finishSoldierPart(s.build()), foot: finishSoldierPart(f.build()) };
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

function armsWith(u: Uniform, hands: { r: V3; l: V3; er: V3; el: V3 }, held: (b: PartBuilder) => V3, patch = true, pads = false): { layers: ModelLayers; muzzle: V3 } {
  let muzzle: V3 = [0.5, 0, 0];
  const layers = buildArms(u, hands, (b) => (muzzle = held(b)), patch, pads);
  return { layers, muzzle };
}

/**
 * Tronco do espião (06/12; refeito em 14/12): sobretudo de volumes lisos até o meio da coxa, cinto, gola levantada,
 * camisa e gravata (na cor da nação), máscara de neoprene com o cachecol e o chapéu de aba com a faixa da nação.
 */
function buildSpyTorso(u: Uniform): ModelLayers {
  const l = layers();
  const b = l.body;
  const a = l.accent;
  const coat = u.vest;
  tube(
    b,
    [
      [0, -0.2, 0],
      [0, -0.06, 0],
      [0, 0.09, 0],
      [0.006, 0.235, 0],
      [0, 0.302, 0],
    ],
    [0.132, 0.114, 0.1, 0.124, 0.108],
    coat,
    9,
    5,
    { ref: [1, 0, 0], ell: [0.7, 1] },
  );
  tube(
    b,
    [
      [-0.006, 0.276, -0.142],
      [-0.004, 0.312, 0],
      [-0.006, 0.276, 0.142],
    ],
    [0.04, 0.052, 0.04],
    coat,
    6,
    3,
    { ref: [0, 1, 0], ell: [0.72, 1] },
  );
  band(b, 0.077, 0.03, 0.112, 0.08, u.webbing);
  // decote em V com a camisa e a gravata, botões e a gola levantada em volta do pescoço
  b.convex(
    [
      [0.082, 0.3, -0.04],
      [0.082, 0.3, 0.04],
      [0.088, 0.2, 0],
      [0.07, 0.3, 0],
    ],
    SHIRT,
  );
  a.convex(
    [
      [0.087, 0.29, -0.009],
      [0.087, 0.29, 0.009],
      [0.093, 0.205, 0],
      [0.082, 0.28, 0],
    ],
    '#ffffff',
  );
  for (const y of [0.0, 0.13, 0.19]) box(b, 0.008, 0.014, 0.014, HARDWARE, [0.086 + y * 0.025, y, 0.026]);
  tube(
    b,
    [
      [-0.006, 0.29, 0],
      [0.002, 0.36, 0],
    ],
    [0.07, 0.064],
    coat,
    9,
    1,
    { caps: false },
  );
  buildHead({ b, a, g: l.glass }, SPY_LOOK);
  const out = l.build();
  finishSoldierPart(out.body);
  return out;
}

// ------------------------------------------------------------------ aparência de cada soldado da esquadra

const ARMY_HELMET = paint('#4b5434', 'rigid');
const ARMY_HELMET_B = paint('#56583d', 'rigid');
const SF_HELMET = paint('#4b4a40', 'rigid');
const HOOD = paint('#4a5131', 'fabric');
const BOONIE = paint('#6a6148', 'fabric');
const HAT = paint('#1e1f23', 'fabric');
const SCARF = paint('#3f3f43', 'fabric');
const COYOTE = paint('#75674a', 'fabric');
const RANGER = paint('#4d5538', 'fabric');
const K = HEAD_COLORS;

const SPY_LOOK: HeadLook = { mask: 'neoprene', maskColor: SCARF, helmet: 'fedora', helmetColor: HAT, eyes: 'glasses' };

/**
 * Cada função e posição na esquadra tem a sua combinação de máscara, cobertura, colete e mochila: a esquadra não é
 * feita de cópias. Infantaria: balaclava e óculos (líder), metralhador de respirador com rede no capacete e colete
 * pesado, fuzileiro de lenço com abafadores; antitanque: máscara de gás, balaclava com rede e o municiador de capuz e
 * respirador; forças especiais: máscara rígida, visão noturna baixada e respirador, todos de corte alto; engenheiros:
 * máscara de gás com abafadores, respirador e balaclava aberta; explorador de chapéu de abas e lenço.
 */
function lookFor(kit: Kit, slot: number): Look {
  switch (kit) {
    case 'rifle':
      return slot === 2
        ? { head: { mask: 'shemagh', maskColor: K.knitCoyote, helmet: 'combat', helmetColor: ARMY_HELMET, eyes: 'glasses', earPro: true }, vest: 'plate', pack: true, pouch: COYOTE }
        : { head: { mask: 'balaclava', maskColor: K.knitOlive, helmet: 'combat', helmetColor: ARMY_HELMET, eyes: 'goggles' }, vest: 'plate', pack: true };
    case 'mg':
      return { head: { mask: 'respirator', maskColor: K.knitCharcoal, helmet: 'combat', helmetColor: ARMY_HELMET_B, eyes: 'goggles', scrim: true }, vest: 'heavy', pack: false };
    case 'at':
      return slot === 1
        ? { head: { mask: 'balaclava', maskColor: K.knitBlack, helmet: 'combat', helmetColor: ARMY_HELMET_B, eyes: 'glasses', scrim: true }, vest: 'plate', pack: false, pouch: RANGER }
        : { head: { mask: 'gas', maskColor: K.rubberOd, helmet: 'combat', helmetColor: ARMY_HELMET, eyes: 'none', gogglesUp: true }, vest: 'plate', pack: false };
    case 'loader':
      return { head: { mask: 'respirator', maskColor: K.knitOlive, helmet: 'hood', helmetColor: HOOD, eyes: 'goggles' }, vest: 'rig', pack: false, pouch: COYOTE };
    case 'detector':
      return { head: { mask: 'gas', maskColor: K.rubber, helmet: 'combat', helmetColor: ARMY_HELMET, eyes: 'none', earPro: true }, vest: 'rig', pack: false };
    case 'sapper':
      return { head: { mask: 'respirator', maskColor: K.knitCharcoal, helmet: 'combat', helmetColor: ARMY_HELMET_B, eyes: 'goggles', scrim: true }, vest: 'plate', pack: false, pouch: COYOTE };
    case 'tape':
      return { head: { mask: 'balaclava', maskColor: K.knitCharcoal, helmet: 'combat', helmetColor: ARMY_HELMET, eyes: 'none', gogglesUp: true }, vest: 'plate', pack: true };
    case 'scout':
      return { head: { mask: 'shemagh', maskColor: K.knitCoyote, helmet: 'boonie', helmetColor: BOONIE, eyes: 'goggles' }, vest: 'rig', pack: false };
    case 'sf':
      if (slot === 1) return { head: { mask: 'balaclava', maskColor: K.knitBlack, helmet: 'highcut', helmetColor: SF_HELMET, eyes: 'nvgDown' }, vest: 'sf', pack: false };
      if (slot === 2) return { head: { mask: 'respirator', maskColor: K.knitBlack, helmet: 'highcut', helmetColor: SF_HELMET, eyes: 'glasses', nvgUp: true }, vest: 'sf', pack: false };
      return { head: { mask: 'plate', maskColor: K.rigidGrey, helmet: 'highcut', helmetColor: SF_HELMET, eyes: 'none', nvgUp: true }, vest: 'sf', pack: false };
    case 'spy':
      return { head: SPY_LOOK, vest: 'rig', pack: false };
  }
}

function kitDef(kit: Kit, slot: number): KitDef {
  const u = UNIFORMS[kit === 'sf' ? 'sf' : kit === 'spy' ? 'spy' : 'army'];
  const look = lookFor(kit, slot);
  const torsoKey = `${kit}:${slot}`;
  const plain = () => buildTorso(u, look, () => {});
  const rifleArms = () => armsWith(u, RIFLE_HANDS, (b) => hk416(b, RIFLE_BUTT));
  switch (kit) {
    case 'rifle':
      return { uniform: 'army', torso: torsoKey, arms: 'rifle', carry: -0.55, buildTorso: plain, buildArms: rifleArms };
    case 'mg':
      return {
        uniform: 'army',
        torso: torsoKey,
        arms: 'mg',
        carry: -0.45,
        buildTorso: plain,
        buildArms: () => armsWith(u, MG_HANDS, (b) => machineGun(b, [0.02, 0.03, 0.075]), true, true),
      };
    case 'at':
      return {
        uniform: 'army',
        torso: torsoKey,
        arms: 'at',
        // marcha: o tubo vai apoiado no ombro, apontado para o alto
        carry: 0.38,
        buildTorso: plain,
        buildArms: () => armsWith(u, RPG_HANDS, (b) => rpg7(b)),
      };
    case 'loader':
      return {
        uniform: 'army',
        torso: torsoKey,
        arms: 'rifle',
        carry: -0.55,
        // dois rojões de reserva presos nas costas, no suporte de tiras
        buildTorso: () =>
          buildTorso(u, look, (b) => {
            // granadas PG-7 em pé, a ogiva em fuso para cima (as mesmas do lança-rojão)
            for (const dz of [-0.05, 0.05]) {
              cyl(b, 0.013, 0.013, 0.12, GUN_METAL, [-0.2, 0.17, dz], undefined, 6);
              lathe(b, [[0.23, 0.013], [0.25, 0.024], [0.3, 0.034], [0.335, 0.034], [0.4, 0.016], [0.45, 0.004], [0.465, 0]], '#56593c', [-0.2, 0, dz], 7, true);
            }
            slab(b, 0.15, 0.2, 0.03, u.webbing, [-0.15, 0.17, 0]);
            for (const y of [0.13, 0.24]) box(b, 0.022, 0.018, 0.15, u.webbing, [-0.19, y, 0]);
          }),
        buildArms: rifleArms,
      };
    case 'detector':
      return {
        uniform: 'army',
        torso: torsoKey,
        arms: 'detector',
        carry: 0,
        buildTorso: () => buildTorso(u, look, (b) => slungRifle(b)),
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
        torso: torsoKey,
        arms: 'rifle',
        carry: -0.55,
        // mochila de cargas (blocos presos por tiras) e a pá por cima
        buildTorso: () =>
          buildTorso(u, look, (b) => {
            slab(b, 0.16, 0.2, 0.05, u.pack, [-0.14, 0.17, 0], [0, 0, 0.05]);
            for (const [dy, dz] of [
              [0.13, -0.045],
              [0.13, 0.045],
              [0.215, 0],
            ] as [number, number][])
              slab(b, 0.08, 0.06, 0.03, CHARGE, [-0.18, dy, dz]);
            box(b, 0.006, 0.17, 0.016, u.webbing, [-0.197, 0.17, 0]);
            limb(b, [-0.2, 0.1, 0.1], [-0.22, 0.48, -0.06], 0.012, 0.012, C.wood);
            box(b, 0.02, 0.1, 0.08, C.metal, [-0.22, 0.52, -0.075], [0.4, 0, 0]);
          }),
        buildArms: rifleArms,
      };
    case 'tape':
      return {
        uniform: 'army',
        torso: torsoKey,
        arms: 'rifle',
        carry: -0.55,
        // rolo da fita de demarcação no cinto (na cor da nação)
        buildTorso: () => buildTorso(u, look, (_b, a) => cyl(a, 0.05, 0.05, 0.04, '#ffffff', [0.02, 0.04, -0.142], [Math.PI / 2, 0, 0], 9)),
        buildArms: rifleArms,
      };
    case 'scout':
      return {
        uniform: 'army',
        torso: torsoKey,
        arms: 'binoculars',
        // andando, o binóculo desce para o peito
        carry: -1.15,
        // rádio nas costas com antena alta (ponta na cor da nação) e o fuzil pendurado
        buildTorso: () =>
          buildTorso(u, look, (b, a) => {
            slab(b, 0.17, 0.24, 0.1, RADIO, [-0.15, 0.18, 0], [0, 0, 0.04]);
            for (const y of [0.1, 0.24]) box(b, 0.104, 0.014, 0.176, u.webbing, [-0.15, y, 0]);
            box(b, 0.03, 0.05, 0.06, HARDWARE, [-0.205, 0.26, 0.03]);
            limb(b, [-0.18, 0.3, 0.06], [-0.2, 0.95, 0.06], 0.006, 0.004, GUN_METAL);
            box(a, 0.04, 0.04, 0.04, '#ffffff', [-0.2, 0.96, 0.06]);
            slungRifle(b);
          }),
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
        torso: torsoKey,
        arms: 'carbine',
        carry: -0.6,
        buildTorso: () =>
          buildTorso(u, look, (b) => {
            // mochila pequena de assalto (bolsa de hidratação) com as tiras de compressão
            slab(b, 0.15, 0.17, 0.05, u.pack, [-0.13, 0.2, 0], [0, 0, 0.04]);
            if (modelDetail() !== 'standard') for (const y of [0.15, 0.25]) box(b, 0.054, 0.012, 0.152, u.webbing, [-0.132, y, 0]);
          }),
        buildArms: () => armsWith(u, BREN_HANDS, (b) => bren2(b, BREN_BUTT)),
      };
    case 'spy':
      return {
        uniform: 'spy',
        torso: torsoKey,
        arms: 'briefcase',
        carry: 0,
        buildTorso: () => buildSpyTorso(u),
        // braços soltos ao lado do corpo, a maleta na mão direita
        buildArms: () =>
          armsWith(
            u,
            { r: [0.03, -0.29, 0.165], l: [0.05, -0.28, -0.16], er: [0.0, -0.15, 0.165], el: [0.02, -0.15, -0.165] },
            (b) => {
              box(b, 0.2, 0.15, 0.06, '#4a3523', [0.03, -0.39, 0.175]);
              box(b, 0.07, 0.02, 0.02, '#2a1d13', [0.03, -0.305, 0.175]);
              box(b, 0.2, 0.012, 0.062, '#6b5236', [0.03, -0.36, 0.175]);
              return [0.2, -0.1, 0];
            },
            false,
          ),
      };
  }
}

/**
 * Soldado com o quadril em (x, z) no referencial da unidade. Dentro de `unitModel` vira peças animadas; fora (recruta
 * da reserva, desenhado em lote) é fundido parado em `l`. Devolve a boca da arma com a mira à frente.
 */
export function soldier(l: { body: PartBuilder; accent: PartBuilder; glass: PartBuilder }, x: number, z: number, kit: Kit, delay = 0, slot = 0): V3 {
  const def = kitDef(kit, slot);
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
  c.soldiers.push({ hip, torso, arms, legs, shoulder: SHOULDER, carry: def.carry, delay, weapon: WEAPON_PROFILES[def.arms], stealth: kit === 'spy' ? 1 : 0 });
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
