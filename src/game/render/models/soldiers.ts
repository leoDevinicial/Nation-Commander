import { GRIP_HANDS } from './gripHands.ts';
import * as THREE from 'three';
import { poseArm, type ArmBones } from '../armRig.ts';
import type { BoltAction } from '../boltCycle.ts';
import type { Fabric } from '../drape.ts';
import { HEAD_COLORS, type HeadLook } from './headgear.ts';
import { C, layers, modelDetail, PartBuilder, type ModelLayers } from './kit.ts';
import { band, box, cyl, egg, eulerAlongX, finishSoldierPart, limb, paint, ring, slab, tube, type V3 } from './soldierPrims.ts';
import { pilotArms, pilotHead, pilotLegs, pilotTorso, type VestKind } from './pilotSoldier.ts';
import { antiTankRifle, barRifle, boltRifle, currentArmy, epochArms, epochHead, epochLegs, epochTorso, garandRifle, mannlicherRifle, mosinRifle, panzerschreck, SCHRECK_TUBE, schreckRocket, stg44, type EpochArmy, type EpochLoad } from './epochSoldier.ts';
import { suitcase } from './epochSpy.ts';
import { bren2, GUN_METAL, hk416, launcher, LENS, marksmanRifle, POLYMER, rocketCase, RPG_Y, RPG_Z } from './weapons.ts';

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

export type Kit = 'rifle' | 'mg' | 'at' | 'loader' | 'detector' | 'sapper' | 'tape' | 'scout' | 'sf' | 'spy' | 'sniper' | 'spotter' | 'gunner' | 'mg_gunner' | 'mg_loader';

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
  // 19/12 (tom mais sério, pedido do responsável pelo projeto): a farda, o colete e as bolsas eram o mesmo verde-oliva
  // vivo e o soldado parecia moldado numa peça só (soldadinho de brinquedo). Agora é um conjunto de peças diferentes:
  // farda verde-acinzentada, colete e bolsas coiote, cinto escuro e bota de couro marrom, tudo menos saturado
  army: {
    cloth: paint('#5a5c4a', 'fabric'),
    clothDark: paint('#494b3d', 'fabric'),
    vest: paint('#665b46', 'fabric'),
    pouch: paint('#5f5541', 'fabric'),
    webbing: paint('#3b382f', 'fabric'),
    pack: paint('#56533f', 'fabric'),
    boot: paint('#4a3e31', 'leather'),
    sole: paint('#1f1d1b', 'rubber'),
    glove: paint('#35322c', 'leather'),
    pad: paint('#47483c', 'rigid'),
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

/**
 * Uniforme de deserto (16/12, 1.8.46; só no mapa Deserto): roupa areia de duas cores, colete e bolsas cáqui, luvas e
 * bota coiote, capacete areia, rosto coberto por balaclava ou lenço areia e óculos de proteção escuros. É equipamento
 * genérico de clima árido: nenhuma bandeira, insígnia, brasão ou corte de uniforme de um país real. A cor da nação
 * continua só nas faixas, como em qualquer mapa.
 */
const DESERT_UNIFORMS: Record<'army' | 'sf', Uniform> = {
  army: {
    cloth: paint('#b7a07a', 'fabric'),
    clothDark: paint('#9b845f', 'fabric'),
    vest: paint('#9b8560', 'fabric'),
    pouch: paint('#8d7853', 'fabric'),
    webbing: paint('#7a6749', 'fabric'),
    pack: paint('#a38c65', 'fabric'),
    boot: paint('#9c7f5a', 'leather'),
    sole: paint('#3b3229', 'rubber'),
    glove: paint('#86704d', 'leather'),
    pad: paint('#8c7856', 'rigid'),
  },
  sf: {
    cloth: paint('#a8926d', 'fabric'),
    clothDark: paint('#8d7856', 'fabric'),
    vest: paint('#8f7b5a', 'fabric'),
    pouch: paint('#857153', 'fabric'),
    webbing: paint('#6a5a41', 'fabric'),
    pack: paint('#8a7656', 'fabric'),
    boot: paint('#8a7050', 'leather'),
    sole: paint('#2f2923', 'rubber'),
    glove: paint('#7d6849', 'leather'),
    pad: paint('#7a6a4e', 'rigid'),
  },
};
const DESERT_HELMET = paint('#bca57c', 'rigid');
const DESERT_HELMET_B = paint('#ad9670', 'rigid');
const DESERT_SF_HELMET = paint('#97825f', 'rigid');
const DESERT_KNIT = paint('#a89170', 'knit');
const DESERT_KNIT_B = paint('#937c5b', 'knit');
const DESERT_RUBBER = paint('#6f6249', 'rubber');
const DESERT_FABRIC = paint('#a08a64', 'fabric');

/** Teatro dos uniformes: o mapa Deserto veste a infantaria de areia (`setSoldierTheater`, antes de montar os modelos). */
export type SoldierTheater = 'default' | 'desert';
let theater: SoldierTheater = 'default';
export function setSoldierTheater(t: SoldierTheater): void {
  theater = t;
}
export function soldierTheater(): SoldierTheater {
  return theater;
}

/** Uniforme do tipo no teatro atual (o espião segue de terno em qualquer mapa). */
function uniformOf(kind: 'army' | 'sf' | 'spy'): Uniform {
  return theater === 'desert' && kind !== 'spy' ? DESERT_UNIFORMS[kind] : UNIFORMS[kind];
}

/**
 * A mesma combinação de cada posição da esquadra, nas cores do deserto: capacete areia (o das forças especiais, coiote),
 * malha e lenço areia, borracha cáqui, sem a rede verde no capacete; os óculos de proteção baixados sobre os olhos.
 */
function desertLook(look: Look, kit: Kit): Look {
  const h = look.head;
  const maskColor = h.mask === 'gas' || h.mask === 'plate' ? DESERT_RUBBER : h.mask === 'shemagh' ? DESERT_FABRIC : kit === 'sf' ? DESERT_KNIT_B : DESERT_KNIT;
  const helmetColor = h.helmet === 'highcut' ? DESERT_SF_HELMET : h.helmetColor === ARMY_HELMET_B ? DESERT_HELMET_B : h.helmet === 'combat' ? DESERT_HELMET : DESERT_FABRIC;
  const eyes = h.eyes === 'none' && !h.gogglesUp && h.mask !== 'gas' ? 'goggles' : h.eyes;
  return { ...look, head: { ...h, maskColor, helmetColor, eyes, scrim: false }, pouch: look.pouch ? DESERT_UNIFORMS.army.pouch : look.pouch };
}

/** Ferragens (fivelas, botões, suportes) e outras cores do equipamento do corpo. */
/** Acabamento facetado (19/12, padrão novo) das peças que não saem de `pilotSoldier.ts`: espião e cidadãos. */
const FACET = { facet: true };
const HARDWARE = paint('#3a3e40', 'metal');
const SHIRT = paint('#cfcdc5', 'fabric');
const CHARGE = paint('#8a7f55', 'rigid');
const RADIO = paint('#56603f', 'rigid');


/** Um soldado da unidade: onde fica o quadril e quais peças usa. */
export interface SoldierPose {
  /** Quadril (centro, na altura do quadril) no referencial do corpo da unidade. */
  hip: V3;
  /** Índices em `SoldierMotion.parts` (tronco; cabeça; arma com as mãos; braço e antebraço, direito e esquerdo) e em `SoldierMotion.legs`. */
  torso: number;
  head: number;
  arms: number;
  upper: [number, number];
  fore: [number, number];
  /** Ossos dos dois braços (direito, esquerdo), no referencial dos ombros. */
  bones: [ArmBones, ArmBones];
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
  /** Sniper e observador (17/12): ajoelham para mirar e quando camuflados, em vez da base de tiro em pé. */
  kneel: boolean;
  /** Boca da arma no referencial da peça dos braços (o ombro): de onde sai o tiro deste soldado (19/12). */
  muzzle: V3;
  /** Traje de pano solto (atiradores da Grande Guerra): como o tecido pesa e se move (`drape.ts`). */
  fabric?: Fabric;
  /** Fuzil de ferrolho (Grande Guerra): a mão direita maneja o ferrolho depois de cada tiro. */
  bolt?: BoltAction;
}

/**
 * Perfil de movimento de cada coisa que o soldado leva nas mãos (14/12). Os braços e a arma são uma peça só (as mãos
 * nunca se soltam da arma); a peça gira no ombro como uma mola amortecida puxada pela pose pedida e empurrada pelo corpo:
 * - `freq` (rad/s) e `damp` (fração do amortecimento crítico): arma pesada responde devagar e passa um pouco do ponto;
 * - `heave`: quanto o sobe-e-desce do quadril balança a arma (inércia da massa à frente do ombro);
 * - `kick` (rad/s de subida do cano) e `back` (recuo para trás) no tiro;
 *   (22/12: coice mais forte e realista, a pedido do responsável; numa rajada cada tiro empurra de novo, `BURST_KICK`);
 * - `rest`: fração da pose de marcha usada parado sem alvo (pronto baixo); 0 = arma à frente;
 * - `shove` (19/12): quanto o coice chega ao corpo: o ombro da coronha cede para trás com a arma, o tronco balança um
 *   pouco para trás e volta (0 = nada; 1 = fuzil). O tubo sem recuo quase não empurra.
 */
export interface WeaponProfile {
  freq: number;
  damp: number;
  heave: number;
  kick: number;
  back: number;
  rest: number;
  shove: number;
}

export const WEAPON_PROFILES = {
  rifle: { freq: 13, damp: 0.72, heave: 0.9, kick: 5.4, back: 0.06, rest: 0.6, shove: 2.4 },
  // STG44 (infantaria de 1939): pesada, com o cartucho curto; coice brando, em rajada
  assault: { freq: 11, damp: 0.74, heave: 1, kick: 4.2, back: 0.05, rest: 0.6, shove: 1.9 },
  // BAR (Forças Especiais de 1939): quase 9 kg e cartucho inteiro de fuzil; anda pesada e cada tiro empurra
  bar: { freq: 9.5, damp: 0.72, heave: 1.15, kick: 4.8, back: 0.058, rest: 0.66, shove: 2.2 },
  // M1 Garand (engenheiros de 1939): semiautomático, o coice do fuzil sem o trabalho do ferrolho
  semi: { freq: 12.5, damp: 0.74, heave: 0.92, kick: 5.2, back: 0.058, rest: 0.6, shove: 2.3 },
  // Panzerschreck: tubo comprido com escudo; o rojão sai pelos dois lados, quase não empurra
  schreck: { freq: 7, damp: 0.86, heave: 0.62, kick: 5, back: 0.05, rest: 0.85, shove: 1.3 },
  carbine: { freq: 15, damp: 0.78, heave: 0.75, kick: 4.8, back: 0.055, rest: 0.55, shove: 2.1 },
  mg: { freq: 8.5, damp: 0.68, heave: 1.3, kick: 4.6, back: 0.06, rest: 0.75, shove: 2 },
  at: { freq: 7.5, damp: 0.85, heave: 0.6, kick: 8, back: 0.085, rest: 0.85, shove: 1.7 },
  binoculars: { freq: 11, damp: 0.9, heave: 0.5, kick: 0, back: 0, rest: 1, shove: 0 },
  // fuzil de precisão (sniper, 17/12): comprido e pesado na ponta (supressor), coice forte e lento
  marksman: { freq: 9.5, damp: 0.8, heave: 1.05, kick: 10, back: 0.12, rest: 0.7, shove: 4.8 },
  detector: { freq: 9, damp: 0.8, heave: 0.8, kick: 0, back: 0, rest: 0, shove: 0 },
  // maleta (espião, 14/12): balanço macio e contido, sem chacoalhar (andar furtivo)
  briefcase: { freq: 5, damp: 0.62, heave: 1.1, kick: 0, back: 0, rest: 0, shove: 0 },
  // Equipe de Metralhadora (23/12): a arma apoiada no tripé quase não mexe o atirador; o municiador só guia a fita
  vickers: { freq: 8, damp: 0.8, heave: 0.8, kick: 0.4, back: 0, rest: 1, shove: 1 },
  belt: { freq: 8, damp: 0.85, heave: 0.7, kick: 0, back: 0, rest: 1, shove: 0 },
  // granada nas mãos (municiador do obuseiro, 19/12): pesada, firme junto ao peito
  shell: { freq: 7, damp: 0.85, heave: 0.7, kick: 0, back: 0, rest: 0, shove: 0 },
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
  /** Boca da arma e ossos dos braços de cada peça de arma (a peça é montada uma vez só). */
  muzzles?: Map<number, V3>;
  bones?: Map<number, [ArmBones, ArmBones]>;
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

// ------------------------------------------------------------------ armas
//
// Fuzis e lança-rojão em `weapons.ts` (13/12). A metralhadora continua aqui.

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

/**
 * Fuzil pendurado nas costas (13/12, refeito), para quem leva outra coisa nas mãos. O mesmo HK416 das mãos, sem mudar
 * nada nele: deitado de lado sobre as costas (a face lateral virada para trás), na diagonal, com a coronha alta atrás do
 * ombro direito e o cano descendo para o quadril esquerdo, e encostado por fora do que houver nas costas (colete,
 * mochila ou rádio: a superfície é medida nas peças já montadas, então nunca atravessa). Vai fundido na peça do
 * tronco, então acompanha o corpo em toda animação. A bandoleira sai da coronha, passa sobre o ombro direito, cruza o
 * peito até o quadril esquerdo e volta à argola da frente do fuzil.
 */
function slungRifle(b: PartBuilder, strap: string, gun: (g: PartBuilder) => void = (g) => void hk416(g, [0, 0, 0])): void {
  const tilt = 0.44;
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  // eixos do fuzil no tronco: cano (x do fuzil) descendo para a esquerda, topo (y) para a direita, lateral (z) para trás
  const along = new THREE.Vector3(0, -c, -s);
  const top = new THREE.Vector3(0, -s, c);
  const side = new THREE.Vector3().crossVectors(along, top);
  const butt = new THREE.Vector3(0, 0.37, 0.1);
  // costas medidas ao longo do caminho do fuzil (ombro direito até o quadril esquerdo), mais a meia-espessura da arma
  const back = b.backAt(-0.05, 0.38, 0.16);
  butt.x = (Number.isFinite(back) ? back : -0.11) - 0.03;
  const g = new PartBuilder();
  gun(g);
  const m = new THREE.Matrix4().makeBasis(along, top, side).setPosition(butt);
  b.merge(g.build(), m);
  // bandoleira: argola da coronha → sobre o ombro direito → peito → quadril esquerdo → argola da frente
  const at = (t: number, up = 0): V3 => {
    const p = butt.clone().addScaledVector(along, t).addScaledVector(top, up);
    return [p.x, p.y, p.z];
  };
  const pts: V3[] = [at(0.04, -0.02), [-0.06, 0.345, 0.118], [0.03, 0.33, 0.12], [0.1, 0.2, 0.03], [0.09, 0.07, -0.1], [-0.04, 0.03, -0.14], at(0.48, -0.02)];
  for (let i = 0; i < pts.length - 1; i++) limb(b, pts[i]!, pts[i + 1]!, 0.009, 0.009, strap);
}

// ------------------------------------------------------------------ peças do corpo
//
// Redesenho de 14/12 (docs/INFANTARIA_EFEITOS_E_GPU.md, seção 8): soldados sem rosto, cada um da esquadra com a sua
// máscara e cobertura (`headgear.ts`), roupa em camadas (camisa de combate com gola, colete porta-placas com o recorte
// de ombro, cinto de guarnição, mochila com as alças passando pelos ombros), luvas com dedos e polegar, joelheiras e
// cotoveleiras rígidas, calça presa sobre a bota e a bota com cano, peito do pé e sola grossa com salto. As cores
// passam por `paint`: cada uma diz de que material é, e o acabamento (`finishSoldierPart`) dá a aspereza de cada um.
//
// Padrão novo (19/12, docs/SOLDADO_PILOTO.md): tronco, braços, pernas e cabeça dos militares saem de `pilotSoldier.ts`
// (facetado, proporções de adulto equipado, equipamento com espessura e camuflagem na farda); aqui ficam a aparência de
// cada posição, o equipamento de cada tropa, as mãos na arma e o espião (sobretudo, só facetado).

/** Aparência de um soldado: cabeça, colete, mochila e o tom das bolsas (mistura de equipamento na esquadra). */
interface Look {
  head: HeadLook;
  vest: VestKind;
  pack: boolean;
  pouch?: string;
}

/**
 * Braços em ossos (13/12). A peça da arma leva as mãos (luvas) e a arma, no referencial dos ombros; o braço e o
 * antebraço de cada lado são peças próprias, montadas ao longo de +x a partir da articulação (ombro e cotovelo), que a
 * animação liga por cinemática inversa (`armRig.ts`): o ombro fica no tronco, o pulso fica na arma e o cotovelo dobra
 * entre os dois com o comprimento fixo dos ossos. A luva cobre o pulso (a mão dobra no punho sem fresta) e o cotovelo
 * tem a sua bola no começo do antebraço.
 */
interface ArmBuild {
  gun: ModelLayers;
  /** Braço e antebraço, direito e esquerdo. */
  upper: [ModelLayers, ModelLayers];
  fore: [ModelLayers, ModelLayers];
  bones: [ArmBones, ArmBones];
}

/** Ombros (centro da articulação), no referencial dos ombros: direito (+z) e esquerdo. */
const SHOULDER_JOINT: [V3, V3] = [
  [0, -0.008, 0.142],
  [0, -0.008, -0.142],
];

function buildArms(u: Uniform, hands: { r: V3; l: V3; er: V3; el: V3 }, held: (b: PartBuilder) => void, patch = true, pads = false): ArmBuild {
  const gun = layers();
  const g = gun.body;
  const F = modelDetail() !== 'standard';
  const upper: ModelLayers[] = [];
  const fore: ModelLayers[] = [];
  const bones: ArmBones[] = [];
  for (const [sh, el, hand, s] of [
    [SHOULDER_JOINT[0], hands.er, hands.r, 1],
    [SHOULDER_JOINT[1], hands.el, hands.l, -1],
  ] as [V3, V3, V3, number][]) {
    const lerp = (t: number): V3 => [el[0] + (hand[0] - el[0]) * t, el[1] + (hand[1] - el[1]) * t, el[2] + (hand[2] - el[2]) * t];
    const d: V3 = [hand[0] - el[0], hand[1] - el[1], hand[2] - el[2]];
    const len = Math.hypot(...d);
    const dir: V3 = [d[0] / len, d[1] / len, d[2] / len];
    const rot = eulerAlongX(dir);
    const wrist = lerp(0.8);
    const L1 = Math.hypot(el[0] - sh[0], el[1] - sh[1], el[2] - sh[2]);
    const L2 = len * 0.8;
    bones.push({ shoulder: sh, elbow: el, wrist, upper: L1, fore: L2 });
    // braço: deltoide no ombro e a manga até o cotovelo (ao longo de +x; z = lado de fora)
    const ua = layers();
    // ombro (13/12): o deltoide é uma capa achatada que desce pelo braço (antes uma bola), e o braço afina do bíceps
    // até o cotovelo, um pouco achatado de frente (não é um cano)
    egg(ua.body, [L1 * 0.12, 0.004, s * 0.004], [0.06, 0.044, 0.043], u.cloth, 6);
    if (pads) egg(ua.body, [L1 * 0.1, 0.012, s * 0.01], [0.052, 0.03, 0.048], u.vest, 6);
    tube(ua.body, [[0, 0, 0], [L1 * 0.45, 0, 0], [L1, 0, 0]], [0.04, 0.041, 0.03], u.cloth, F ? 7 : 6, F ? 3 : 1, { caps: false, ref: [0, 1, 0], ell: [1, 0.9] });
    // dobra da manga na parte de dentro do cotovelo (só nos detalhes altos)
    if (F) tube(ua.body, [[L1 * 0.8, -0.002, 0], [L1 * 0.98, -0.002, 0]], [0.033, 0.031], u.clothDark, 6, 1, { caps: false });
    if (patch) ua.accent.add(new THREE.BoxGeometry(0.036, 0.03, 0.004), '#ffffff', { pos: [L1 * 0.32, 0, s * 0.042] });
    const upperOut = ua.build();
    finishSoldierPart(upperOut.body, FACET);
    upper.push(upperOut);
    // antebraço: bola do cotovelo, manga e o punho da manga por cima da luva (até o pulso)
    const fa = layers();
    // cotovelo menor (cotoveleira só quando o kit tem) e o antebraço mais cheio perto do cotovelo, afinando no pulso
    egg(fa.body, [0, 0, 0], [0.029, 0.027, 0.029], pads ? u.pad : u.cloth, 5);
    tube(fa.body, [[0, 0, 0], [L2 * 0.35, 0, 0], [L2, 0, 0]], [0.031, 0.033, 0.025], u.cloth, F ? 7 : 6, F ? 3 : 1, { caps: false, ref: [0, 1, 0], ell: [1, 0.88] });
    tube(fa.body, [[L2 * 0.875, 0, 0], [L2, 0, 0]], [0.029, 0.028], u.clothDark, 6, 1, { caps: false });
    const foreOut = fa.build();
    finishSoldierPart(foreOut.body, FACET);
    fore.push(foreOut);
    // luva (na peça da arma): dorso e palma cobrindo o pulso, dedos fechados à frente e o polegar
    egg(g, lerp(0.9), [0.032, 0.024, 0.027], u.glove, 5, rot);
    egg(g, [hand[0] + dir[0] * 0.014, hand[1] + dir[1] * 0.014 - 0.008, hand[2] + dir[2] * 0.014], [0.018, 0.02, 0.023], u.glove, 4, rot);
    if (F) egg(g, [hand[0] + 0.008, hand[1] + 0.012, hand[2] - s * 0.016], [0.015, 0.009, 0.009], u.glove, 4, rot);
    if (F) egg(g, [lerp(0.92)[0], lerp(0.92)[1] + 0.017, lerp(0.92)[2]], [0.018, 0.006, 0.018], u.pad, 4, rot);
  }
  held(g);
  const out = gun.build();
  finishSoldierPart(out.body, FACET);
  return { gun: out, upper: upper as [ModelLayers, ModelLayers], fore: fore as [ModelLayers, ModelLayers], bones: bones as [ArmBones, ArmBones] };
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
    [0.066, 0.059, 0.045],
    u.cloth,
    7,
    3,
    { ref: [1, 0, 0], ell: [1, 0.9] },
  );
  if (tactical) {
    // bolso da coxa (13/12): do tom da calça, colado à perna e um pouco para o lado; só a aba é mais escura
    slab(t, 0.05, 0.062, 0.012, u.cloth, [0.05, -0.15, 0.012], [0, 0.25, -0.03], 0.2);
    slab(t, 0.054, 0.016, 0.016, u.clothDark, [0.052, -0.118, 0.012], [0, 0.25, -0.03], 0.2);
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
    // joelheira rígida (13/12): capa arredondada sobre a rótula, na junta, com a tira atrás do joelho
    egg(s, [0.036, -0.006, 0], [0.022, 0.036, 0.036], u.pad, 5);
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
  return { thigh: finishSoldierPart(t.build(), FACET), shin: finishSoldierPart(s.build(), FACET), foot: finishSoldierPart(f.build(), FACET) };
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
/** Fuzil de precisão (17/12): a mão direita na empunhadura e a esquerda bem à frente, no guarda-mão comprido. */
const MARKSMAN_HANDS = { r: [0.205, 0.004, 0.07] as V3, l: [0.42, 0.016, 0.062] as V3, er: [0.05, -0.125, 0.2] as V3, el: [0.22, -0.095, -0.05] as V3 };
/** Equipe de Metralhadora (23/12): as duas mãos lado a lado, nos punhos da arma, nas pernas do tripé ou na fita. */
const GRIPS_POSE = { r: [GRIP_HANDS.x, GRIP_HANDS.y, GRIP_HANDS.half] as V3, l: [GRIP_HANDS.x, GRIP_HANDS.y, -GRIP_HANDS.half] as V3, er: [0.03, -0.14, 0.19] as V3, el: [0.03, -0.14, -0.19] as V3 };
/** STG44: a mão direita no punho inclinado e a esquerda na telha, à frente do carregador comprido. */
const STG_HANDS = { r: [0.216, -0.002, 0.07] as V3, l: [0.418, 0.028, 0.062] as V3, er: [0.05, -0.125, 0.2] as V3, el: [0.22, -0.095, -0.05] as V3 };
/** BAR: a mão direita no pescoço da coronha e a esquerda embaixo da telha grossa. */
const BAR_HANDS = { r: [0.196, 0.008, 0.07] as V3, l: [0.42, 0.016, 0.064] as V3, er: [0.05, -0.125, 0.2] as V3, el: [0.22, -0.1, -0.05] as V3 };
/** Panzerschreck: a mão direita no gatilho e a esquerda na empunhadura da frente, as duas embaixo do tubo, atrás do escudo. */
const SCHRECK_HANDS = { r: [0.12, SCHRECK_TUBE.y - 0.062, SCHRECK_TUBE.z] as V3, l: [0.192, SCHRECK_TUBE.y - 0.058, SCHRECK_TUBE.z - 0.004] as V3, er: [0.01, -0.12, 0.2] as V3, el: [0.11, -0.085, -0.04] as V3 };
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
  buildArms: () => { arms: ArmBuild; muzzle: V3 };
  head: HeadLook;
  bolt?: BoltAction;
}

/**
 * Braços com a arma (19/12): os militares usam os braços do padrão novo (`pilotArms`, facetados, camuflados, luvas);
 * o espião (`patch = false`) segue com as mangas do sobretudo, só facetadas.
 */
function armsWith(u: Uniform, hands: { r: V3; l: V3; er: V3; el: V3 }, held: (b: PartBuilder) => V3, patch = true, pads = false): { arms: ArmBuild; muzzle: V3 } {
  let muzzle: V3 = [0.5, 0, 0];
  const hold = (b: PartBuilder) => void (muzzle = held(b));
  const arms = patch ? pilotArms(u, SHOULDER_JOINT, hands, hold, pads) : buildArms(u, hands, hold, patch, pads);
  return { arms, muzzle };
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
  const out = l.build();
  finishSoldierPart(out.body, FACET);
  return out;
}

// ------------------------------------------------------------------ aparência de cada soldado da esquadra

// 19/12: capacete pintado em verde-acinzentado fosco (antes um verde vivo, de plástico)
const ARMY_HELMET = paint('#52563f', 'rigid');
const ARMY_HELMET_B = paint('#5c5a45', 'rigid');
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
  const look = baseLook(kit, slot);
  return theater === 'desert' && kit !== 'spy' ? desertLook(look, kit) : look;
}

function baseLook(kit: Kit, slot: number): Look {
  switch (kit) {
    case 'rifle':
      // 13/12: a esquadra toda leva o HK416; a posição do meio guarda a aparência do antigo metralhador
      if (slot === 1) return { head: { mask: 'respirator', maskColor: K.knitCharcoal, helmet: 'combat', helmetColor: ARMY_HELMET_B, eyes: 'goggles', scrim: true }, vest: 'heavy', pack: false };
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
    // sniper e observador (17/12, pela imagem de referência): capacete de combate, balaclava e óculos escuros
    case 'sniper':
      return { head: { mask: 'balaclava', maskColor: K.knitOlive, helmet: 'combat', helmetColor: ARMY_HELMET_B, eyes: 'goggles' }, vest: 'plate', pack: false, pouch: RANGER };
    case 'spotter':
      return { head: { mask: 'balaclava', maskColor: K.knitCharcoal, helmet: 'combat', helmetColor: ARMY_HELMET, eyes: 'goggles' }, vest: 'plate', pack: false };
    // guarnição do obuseiro (19/12): capacete, abafador de ouvido (o tiro é alto) e colete leve, sem mochila
    case 'gunner':
    case 'mg_gunner':
    case 'mg_loader':
      return slot % 2
        ? { head: { mask: 'shemagh', maskColor: K.knitCoyote, helmet: 'combat', helmetColor: ARMY_HELMET_B, eyes: 'glasses', earPro: true }, vest: 'rig', pack: false }
        : { head: { mask: 'balaclava', maskColor: K.knitOlive, helmet: 'combat', helmetColor: ARMY_HELMET, eyes: 'none', earPro: true }, vest: 'rig', pack: false };
  }
}

/**
 * Pescoço (13/12): a cabeça é peça própria, com a origem na base do pescoço (dentro da gola), para girar e acenar
 * sem levar o tronco junto. Fica no tronco (no referencial do quadril) em `NECK`.
 */
export const NECK: V3 = [0, 0.33, 0];
const HEAD_LIFT = 0.012;

/** Cabeça da Grande Guerra no mesmo pivô. */
const epochHeadPart = (u: EpochArmy, slot = 0): ModelLayers => onNeck(u.suit ? u.suit.head(slot) : epochHead(u));
// padrão novo (19/12, `pilotSoldier.ts`): cabeça facetada, cobertura camuflada (menos o chapéu do espião)
const headPart = (look: HeadLook): ModelLayers => onNeck(pilotHead(look));

function onNeck(out: ModelLayers): ModelLayers {
  // a cabeça sobe 1,2 cm sobre o pivô (13/12): aparece o pescoço entre a gola e a cobertura
  for (const g of [out.body, out.accent, out.glass]) if (g.getAttribute('position')) g.translate(-NECK[0], -NECK[1] + HEAD_LIFT, -NECK[2]);
  return out;
}

function kitDef(kit: Kit, slot: number): KitDef {
  const army = currentArmy();
  if (army) return { ...epochKit(army, kit, slot), head: SPY_LOOK };
  return { ...kitBase(kit, slot), head: kit === 'spy' ? SPY_LOOK : lookFor(kit, slot).head };
}

/** Granada de artilharia nas mãos (guarnição do obuseiro): corpo, cinta de forçamento e ogiva, apontada à frente. */
function shellHeld(b: PartBuilder): void {
  const g = new THREE.LatheGeometry(
    [
      [0, 0],
      [0.034, 0],
      [0.036, 0.02],
      [0.039, 0.025],
      [0.036, 0.032],
      [0.036, 0.2],
      [0.026, 0.29],
      [0.008, 0.33],
      [0, 0.33],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    7,
  );
  // junto ao peito, de ponta para cima e para a frente (a base apoiada na mão de baixo)
  g.rotateZ(-Math.PI / 2 + 0.75);
  b.add(g, '#5c6141', { pos: [0.06, -0.27, 0] });
  // espoleta na ponta, no mesmo eixo
  const tilt = -Math.PI / 2 + 0.75;
  const tip = 0.33 + 0.02;
  b.add(new THREE.CylinderGeometry(0.012, 0.02, 0.04, 6).rotateZ(tilt), '#8c7a3e', { pos: [0.06 - Math.sin(tilt) * tip, -0.27 + Math.cos(tilt) * tip, 0] });
}

/** Binóculo nas duas mãos (explorador e observador do sniper): no peito andando, nos olhos com alvo. */
function binocularArms(): { arms: ArmBuild; muzzle: V3 } {
  const u = uniformOf('army');
  return armsWith(u, { r: [0.1, 0.105, 0.05], l: [0.1, 0.105, -0.05], er: [0.03, -0.15, 0.17], el: [0.03, -0.15, -0.17] }, (b) => {
    for (const dz of [-0.03, 0.03]) cyl(b, 0.024, 0.026, 0.09, '#24272a', [0.14, 0.115, dz], [0, 0, Math.PI / 2], 7);
    box(b, 0.03, 0.02, 0.03, '#24272a', [0.13, 0.13, 0]);
    return [0.2, 0.11, 0];
  });
}

/** O pouco que o explorador de 1939 leva: porta-mapas, estojo do binóculo e o lenço no pescoço (liso, na cor da nação). */
function scoutKit(b: PartBuilder, a: PartBuilder, u: EpochArmy): void {
  slab(b, 0.012, 0.1, 0.085, u.web, [-0.004, -0.03, 0.142], [0.1, Math.PI / 2, 0]);
  slab(b, 0.016, 0.046, 0.09, u.webDark, [-0.004, 0.002, 0.15], [0.1, Math.PI / 2, 0]);
  slab(b, 0.05, 0.062, 0.055, u.webDark, [0.052, -0.005, -0.128], [0, 0.9, 0]);
  ring(a, [0.0, 0.338, 0], 0.066, 0.068, 0.017, '#ffffff', -0.12);
  a.convex(
    [
      [0.064, 0.344, -0.024],
      [0.064, 0.344, 0.024],
      [0.088, 0.322, -0.018],
      [0.088, 0.322, 0.018],
      [0.108, 0.262, 0.004],
      [0.092, 0.27, 0],
    ],
    '#ffffff',
  );
}

/** Do punho à bola do ferrolho de cada arma da época (as medidas saem dos modelos em `epochSoldier.ts`). */
const BOLT = {
  rifle: { reach: [0.028, 0.03, 0.05], throw: 0.075, lift: 0.034, secs: 0.74 },
  // Mosin-Nagant 91/30: alavanca comprida virada para baixo
  scoped: { reach: [0.05, 0.023, 0.044], throw: 0.08, lift: 0.036, secs: 1.05 },
  // Mannlicher M1895: ferrolho reto, só puxa e empurra
  straight: { reach: [0.048, 0.05, 0.042], throw: 0.08, lift: 0, secs: 0.95 },
  at: { reach: [0.082, 0.048, 0.05], throw: 0.1, lift: 0.045, secs: 1.2 },
} satisfies Record<string, BoltAction>;

/**
 * As mesmas funções com a farda, o equipamento e as armas da Grande Guerra (23/12, `epochSoldier.ts`): fuzil de ferrolho
 * para quase todos, a STG44 da Infantaria e a BAR das Forças Especiais de 1939, o M1 dos engenheiros, o Panzerschreck do antitanque, o de luneta para o atirador e o fuzil antitanque; nada de colete, rádio de mochila ou detector.
 */
function epochKit(u: EpochArmy, kit: Kit, slot: number): Omit<KitDef, 'head'> {
  const load: EpochLoad = kit === 'rifle' || kit === 'sf' ? (slot === 1 ? 'roll' : slot === 2 ? 'light' : 'pack') : kit === 'loader' ? (u.war === 2 ? 'none' : 'pack') : kit === 'gunner' || kit === 'mg_gunner' || kit === 'mg_loader' ? 'none' : 'light';
  const arms = (hands: { r: V3; l: V3; er: V3; el: V3 }, held: (b: PartBuilder) => V3, loose = false): { arms: ArmBuild; muzzle: V3 } => {
    let muzzle: V3 = [0.5, 0, 0];
    const built = epochArms(u, SHOULDER_JOINT, hands, (b) => void (muzzle = held(b)), loose, u.suit?.sleeves);
    return { arms: built, muzzle };
  };
  const slung = (b: PartBuilder) => slungRifle(b, u.webDark, (g) => void (u.war === 2 ? garandRifle(g, [-0.1, 0, 0]) : boltRifle(g, [-0.1, 0, 0], u.war)));
  const def = (a: KitDef['arms'], carry: number, buildArms: KitDef['buildArms'], extras?: (b: PartBuilder, a: PartBuilder) => void): Omit<KitDef, 'head'> => ({
    uniform: 'army',
    torso: `${kit}:${slot}`,
    arms: a,
    carry,
    buildTorso: () => (u.suit ? u.suit.torso(slot) : epochTorso(u, load, extras)),
    buildArms,
    bolt: a === 'rifle' ? BOLT.rifle : a === 'at' ? BOLT.at : a === 'marksman' ? (u.war === 1 ? BOLT.straight : BOLT.scoped) : undefined,
  });
  const rifle = () => arms(MARKSMAN_HANDS, (b) => boltRifle(b, RIFLE_BUTT, u.war), true);
  const garand = () => arms(RIFLE_HANDS, (b) => garandRifle(b, RIFLE_BUTT));
  // o fuzil comum de cada guerra: ferrolho em 1914, o M1 em 1939
  const [own, long] = u.war === 2 ? (['semi', garand] as const) : (['rifle', rifle] as const);
  const glasses = () =>
    arms({ r: [0.1, 0.105, 0.05], l: [0.1, 0.105, -0.05], er: [0.03, -0.15, 0.17], el: [0.03, -0.15, -0.17] }, (b) => {
      for (const dz of [-0.03, 0.03]) cyl(b, 0.022, 0.028, 0.09, '#2c2723', [0.14, 0.115, dz], [0, 0, Math.PI / 2], 7);
      box(b, 0.03, 0.018, 0.03, '#8d7b52', [0.13, 0.13, 0]);
      return [0.2, 0.11, 0];
    });
  switch (kit) {
    case 'spy':
      // à paisana (1939): a mala de couro na direita e a outra mão no bolso do paletó
      return def('briefcase', 0, () =>
        arms({ r: [0.03, -0.29, 0.172], l: [-0.008, -0.312, -0.094], er: [0.0, -0.15, 0.178], el: [-0.05, -0.14, -0.205] }, (b) => {
          suitcase(b, [0.03, -0.4, 0.182]);
          return [0.2, -0.1, 0];
        }),
      );
    case 'at':
      if (u.war === 2) return def('schreck', 0.2, () => arms(SCHRECK_HANDS, (b) => panzerschreck(b)));
      return def('at', -0.2, () => arms({ r: [0.24, -0.022, 0.07], l: [0.375, 0.006, 0.062], er: [0.06, -0.14, 0.2], el: [0.2, -0.11, -0.05] }, (b) => antiTankRifle(b, RIFLE_BUTT), true));
    case 'sniper':
      return def('marksman', -0.5, () => arms(MARKSMAN_HANDS, (b) => (u.war === 1 ? mannlicherRifle(b, RIFLE_BUTT) : mosinRifle(b, RIFLE_BUTT)), true));
    case 'scout':
      if (u.war === 2)
        // 1939: leve, com o estojo do binóculo no cinto, o porta-mapas e a corda enrolada; o fuzil vai nas costas
        return def('binoculars', -1.15, glasses, (b, a) => {
          slung(b);
          scoutKit(b, a, u);
        });
      return def('binoculars', -1.15, glasses, slung);
    case 'spotter':
      return def('binoculars', -1.15, glasses, slung);
    case 'detector':
      // sondagem de minas à mão: a vara comprida com a ponta de aço
      return def(
        'detector',
        0,
        () =>
          arms({ r: [0.12, -0.13, 0.08], l: [0.22, -0.18, 0.01], er: [0.03, -0.15, 0.19], el: [0.13, -0.15, -0.08] }, (b) => {
            limb(b, [0.0, -0.05, 0.12], [0.58, -0.68, 0.0], 0.012, 0.011, C.wood);
            limb(b, [0.58, -0.68, 0.0], [0.68, -0.79, -0.02], 0.01, 0.003, C.metal);
            return [0.2, -0.1, 0.08];
          }),
        slung,
      );
    case 'sapper':
      // pá e picareta cruzadas nas costas
      return def(own, -0.42, long, (b) => {
        limb(b, [-0.13, 0.06, 0.08], [-0.15, 0.44, -0.08], 0.011, 0.011, C.wood);
        box(b, 0.014, 0.12, 0.09, C.metal, [-0.152, 0.48, -0.097], [0.4, 0, 0]);
        limb(b, [-0.15, 0.06, -0.08], [-0.165, 0.44, 0.08], 0.011, 0.011, C.wood);
        box(b, 0.02, 0.022, 0.2, C.metal, [-0.168, 0.44, 0.08], [0.4, 0, 0]);
      });
    case 'tape':
      return def(own, -0.42, long, (b, a) => {
        // rolo de arame com a fita da nação
        cyl(b, 0.062, 0.062, 0.05, C.metal, [-0.13, 0.17, 0], [0, 0, Math.PI / 2], 9);
        cyl(a, 0.045, 0.045, 0.056, '#ffffff', [-0.13, 0.17, 0], [0, 0, Math.PI / 2], 9);
      });
    case 'gunner':
      return def('shell', 0, () =>
        arms({ r: [0.07, -0.24, 0.07], l: [0.2, -0.13, -0.04], er: [-0.04, -0.2, 0.17], el: [0.05, -0.22, -0.18] }, (b) => {
          shellHeld(b);
          return [0.5, -0.05, 0];
        }),
      );
    case 'mg_gunner':
    case 'mg_loader':
      return def(kit === 'mg_gunner' ? 'vickers' : 'belt', 0, () => arms(GRIPS_POSE, () => [0.5, 0, 0]));
    case 'loader':
      if (u.war === 2)
        // terceiro da equipe do Panzerschreck: o mesmo lança-rojão dos outros dois, com um rojão em pé nas costas
        return def('schreck', 0.2, () => arms(SCHRECK_HANDS, (b) => panzerschreck(b)), (b) => schreckRocket(b, [-0.165, 0.06, 0]));
      return def('rifle', -0.42, rifle);
    case 'rifle':
      if (u.war === 2) return def('assault', -0.42, () => arms(STG_HANDS, (b) => stg44(b, RIFLE_BUTT)));
      return def('rifle', -0.42, rifle);
    case 'sf':
      return u.war === 2 ? def('bar', -0.44, () => arms(BAR_HANDS, (b) => barRifle(b, RIFLE_BUTT))) : def('rifle', -0.42, rifle);
    default:
      return def('rifle', -0.42, rifle);
  }
}

function kitBase(kit: Kit, slot: number): Omit<KitDef, 'head'> {
  const u = uniformOf(kit === 'sf' ? 'sf' : kit === 'spy' ? 'spy' : 'army');
  const look = lookFor(kit, slot);
  const torsoKey = `${kit}:${slot}`;
  // tronco do padrão novo (19/12, `pilotSoldier.ts`): o colete e a mochila da posição e o equipamento da tropa por cima
  const body = (extras?: (b: PartBuilder, a: PartBuilder) => void) => pilotTorso(u, { vest: look.vest, pack: look.pack, pouch: look.pouch ?? u.pouch }, extras);
  const plain = () => body();
  const rifleArms = () => armsWith(u, RIFLE_HANDS, (b) => hk416(b, RIFLE_BUTT));
  switch (kit) {
    case 'rifle':
      return { uniform: 'army', torso: torsoKey, arms: 'rifle', carry: -0.42, buildTorso: plain, buildArms: rifleArms };
    case 'mg':
      return {
        uniform: 'army',
        torso: torsoKey,
        arms: 'mg',
        carry: -0.38,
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
        buildArms: () => armsWith(u, RPG_HANDS, (b) => launcher(b)),
      };
    case 'loader':
      return {
        uniform: 'army',
        torso: torsoKey,
        arms: 'rifle',
        carry: -0.42,
        // dois rojões de reserva presos nas costas, no suporte de tiras
        buildTorso: () =>
          body((b) => {
            // rojões de reserva nos estojos selados, em pé (os mesmos do lança-rojão)
            for (const dz of [-0.05, 0.05]) rocketCase(b, [-0.2, 0.1, dz]);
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
        buildTorso: () => body((b) => slungRifle(b, u.webbing)),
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
        carry: -0.42,
        // mochila de cargas (blocos presos por tiras) e a pá por cima
        buildTorso: () =>
          body((b) => {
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
        carry: -0.42,
        // rolo da fita de demarcação no cinto (na cor da nação), atrás dos carregadores do lado esquerdo
        buildTorso: () => body((_b, a) => cyl(a, 0.05, 0.05, 0.04, '#ffffff', [-0.064, 0.04, -0.17], [Math.PI / 2, 0, 0], 9)),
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
          body((b, a) => {
            slab(b, 0.17, 0.24, 0.1, RADIO, [-0.15, 0.18, 0], [0, 0, 0.04]);
            for (const y of [0.1, 0.24]) box(b, 0.104, 0.014, 0.176, u.webbing, [-0.15, y, 0]);
            box(b, 0.03, 0.05, 0.06, HARDWARE, [-0.205, 0.26, 0.03]);
            limb(b, [-0.18, 0.3, 0.06], [-0.2, 0.95, 0.06], 0.006, 0.004, GUN_METAL);
            box(a, 0.04, 0.04, 0.04, '#ffffff', [-0.2, 0.96, 0.06]);
            slungRifle(b, u.webbing);
          }),
        buildArms: binocularArms,
      };
    case 'sniper':
      return {
        uniform: 'army',
        torso: torsoKey,
        arms: 'marksman',
        carry: -0.5,
        // bolsa de munição e a mochila pequena com a capa da arma enrolada em cima
        buildTorso: () =>
          body((b) => {
            slab(b, 0.14, 0.16, 0.05, u.pack, [-0.13, 0.19, 0], [0, 0, 0.04]);
            cyl(b, 0.03, 0.03, 0.17, u.pouch, [-0.15, 0.29, 0], [Math.PI / 2, 0, 0], 8);
            for (const dz of [-0.05, 0.05]) box(b, 0.064, 0.008, 0.012, u.webbing, [-0.15, 0.29, dz]);
          }),
        buildArms: () => armsWith(u, MARKSMAN_HANDS, (b) => marksmanRifle(b, RIFLE_BUTT)),
      };
    case 'spotter':
      return {
        uniform: 'army',
        torso: torsoKey,
        arms: 'binoculars',
        carry: -1.15,
        // rádio nas costas com a antena (ponta na cor da nação; mais baixa que a do explorador) e a carabina pendurada
        buildTorso: () =>
          body((b, a) => {
            slab(b, 0.16, 0.22, 0.1, RADIO, [-0.15, 0.18, 0], [0, 0, 0.04]);
            for (const y of [0.1, 0.23]) box(b, 0.104, 0.014, 0.166, u.webbing, [-0.15, y, 0]);
            box(b, 0.03, 0.05, 0.06, HARDWARE, [-0.205, 0.25, -0.03]);
            limb(b, [-0.18, 0.28, -0.05], [-0.21, 0.74, -0.05], 0.006, 0.004, GUN_METAL);
            box(a, 0.035, 0.035, 0.035, '#ffffff', [-0.21, 0.75, -0.05]);
            slungRifle(b, u.webbing);
          }),
        buildArms: binocularArms,
      };
    case 'gunner':
      return {
        uniform: 'army',
        torso: torsoKey,
        arms: 'shell',
        carry: 0,
        // sem a carabina nas costas (fica no caminhão; e poupa triângulos: a peça já leva 3 ou 4); nas mãos, a granada
        // junto ao peito, de ponta para cima
        buildTorso: () => body(() => {}),
        buildArms: () =>
          armsWith(u, { r: [0.07, -0.24, 0.07], l: [0.2, -0.13, -0.04], er: [-0.04, -0.2, 0.17], el: [0.05, -0.22, -0.18] }, (b) => {
            shellHeld(b);
            return [0.5, -0.05, 0];
          }),
      };
    case 'mg_gunner':
    case 'mg_loader':
      // só existe na Grande Guerra (`epochKit`); aqui, a farda de hoje para quem monta o modelo sem exército
      return { uniform: 'army', torso: torsoKey, arms: kit === 'mg_gunner' ? 'vickers' : 'belt', carry: 0, buildTorso: () => body(() => {}), buildArms: () => armsWith(u, GRIPS_POSE, () => [0.5, 0, 0]) };
    case 'sf':
      return {
        uniform: 'sf',
        torso: torsoKey,
        arms: 'carbine',
        carry: -0.45,
        buildTorso: () =>
          body((b) => {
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
  // pernas do padrão novo (19/12) nos militares; o espião segue com calça social e sapato, só facetados
  const army = currentArmy();
  const legsOf = () => (army ? (army.suit ? army.suit.legs(army, LEG) : epochLegs(army, LEG)) : def.uniform === 'spy' ? buildLegs(uniformOf('spy'), false) : pilotLegs(uniformOf(def.uniform), LEG));
  const hip: V3 = [x, HIP_Y, z];
  if (!collect) {
    // parado: arma baixa, pernas retas (cada peça na sua pose de repouso, fundidas)
    const torso = def.buildTorso();
    const head = army ? epochHeadPart(army, slot) : headPart(def.head);
    const built = def.buildArms();
    const legs = legsOf();
    const pieces = restPieces(hip, def.carry * 0.7, built.arms.bones);
    const list: [ModelLayers, THREE.Matrix4][] = [
      [torso, pieces.torso],
      [head, pieces.head],
      [built.arms.gun, pieces.gun],
      [built.arms.upper[0], pieces.upper[0]!],
      [built.arms.upper[1], pieces.upper[1]!],
      [built.arms.fore[0], pieces.fore[0]!],
      [built.arms.fore[1], pieces.fore[1]!],
    ];
    for (const [layer, m] of list) {
      l.body.merge(layer.body, m);
      l.accent.merge(layer.accent, m);
      l.glass.merge(layer.glass, m);
    }
    for (const dz of [-HIP_Z, HIP_Z]) {
      l.body.merge(legs.thigh, new THREE.Matrix4().makeTranslation(x, HIP_Y, z + dz));
      l.body.merge(legs.shin, new THREE.Matrix4().makeTranslation(x, HIP_Y - LEG.thigh, z + dz));
      l.body.merge(legs.foot, new THREE.Matrix4().makeTranslation(x, LEG.sole, z + dz));
    }
    for (const [layer] of list) for (const g of [layer.body, layer.accent, layer.glass]) g.dispose();
    for (const g of [legs.thigh, legs.shin, legs.foot]) g.dispose();
    return muzzleOf(hip, built.muzzle);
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
  const head = part(`head:${def.torso}`, () => (army ? epochHeadPart(army, slot) : headPart(def.head)));
  // arma, braços e antebraços saem da mesma montagem (os ossos medem a peça da arma)
  const armsKey = `arms:${def.arms}`;
  let arms = c.keys.get(armsKey);
  if (arms === undefined) {
    const built = def.buildArms();
    arms = part(armsKey, () => built.arms.gun);
    part(`${armsKey}:upperR`, () => built.arms.upper[0]);
    part(`${armsKey}:upperL`, () => built.arms.upper[1]);
    part(`${armsKey}:foreR`, () => built.arms.fore[0]);
    part(`${armsKey}:foreL`, () => built.arms.fore[1]);
    (c.muzzles ??= new Map()).set(arms, built.muzzle);
    (c.bones ??= new Map()).set(arms, built.arms.bones);
  }
  const upper: [number, number] = [c.keys.get(`${armsKey}:upperR`)!, c.keys.get(`${armsKey}:upperL`)!];
  const fore: [number, number] = [c.keys.get(`${armsKey}:foreR`)!, c.keys.get(`${armsKey}:foreL`)!];
  const legsKey = def.uniform;
  let legs = c.legKeys.get(legsKey);
  if (legs === undefined) {
    legs = c.legs.length;
    c.legs.push(legsOf());
    c.legKeys.set(legsKey, legs);
  }
  c.soldiers.push({
    hip,
    torso,
    head,
    arms,
    upper,
    fore,
    bones: c.bones!.get(arms)!,
    legs,
    shoulder: SHOULDER,
    carry: def.carry,
    delay,
    weapon: WEAPON_PROFILES[def.arms],
    stealth: kit === 'spy' ? 1 : 0,
    kneel: kit === 'sniper' || kit === 'spotter',
    muzzle: c.muzzles!.get(arms)!,
    bolt: def.bolt,
    fabric: army?.suit?.fabric,
  });
  return muzzleOf(hip, c.muzzles!.get(arms)!);
}

/**
 * Pose de repouso de um soldado (quadril em `hip`, arma girada `carry` no ombro), peça a peça: para o soldado fundido
 * parado e as miniaturas. Os braços saem da mesma conta da animação (`poseArm`).
 */
function restPieces(hip: V3, carry: number, bones: [ArmBones, ArmBones]): { torso: THREE.Matrix4; head: THREE.Matrix4; gun: THREE.Matrix4; upper: THREE.Matrix4[]; fore: THREE.Matrix4[] } {
  const torso = new THREE.Matrix4().makeTranslation(...hip);
  const head = torso.clone().multiply(new THREE.Matrix4().makeTranslation(...NECK));
  const shoulders = torso.clone().multiply(new THREE.Matrix4().makeTranslation(...SHOULDER));
  const gun = shoulders.clone().multiply(new THREE.Matrix4().makeRotationZ(carry));
  const upper = [new THREE.Matrix4(), new THREE.Matrix4()];
  const fore = [new THREE.Matrix4(), new THREE.Matrix4()];
  for (let j = 0; j < 2; j++) poseArm(bones[j]!, shoulders, gun, null, upper[j]!, fore[j]!);
  return { torso, head, gun, upper, fore };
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
    // arma à frente (sem o giro da marcha)
    const p = restPieces(s.hip, 0, s.bones);
    out.push({ layers: m.parts[s.torso]!, matrix: p.torso });
    out.push({ layers: m.parts[s.head]!, matrix: p.head });
    out.push({ layers: m.parts[s.arms]!, matrix: p.gun });
    for (let j = 0; j < 2; j++) {
      out.push({ layers: m.parts[s.upper[j]!]!, matrix: p.upper[j]! });
      out.push({ layers: m.parts[s.fore[j]!]!, matrix: p.fore[j]! });
    }
    const legs = m.legs[s.legs]!;
    for (const dz of LEG_SIDE) {
      out.push({ layers: { body: legs.thigh, accent: empty, glass: empty }, matrix: new THREE.Matrix4().makeTranslation(s.hip[0], s.hip[1], s.hip[2] + dz) });
      out.push({ layers: { body: legs.shin, accent: empty, glass: empty }, matrix: new THREE.Matrix4().makeTranslation(s.hip[0], s.hip[1] - LEG.thigh, s.hip[2] + dz) });
      out.push({ layers: { body: legs.foot, accent: empty, glass: empty }, matrix: new THREE.Matrix4().makeTranslation(s.hip[0], LEG.sole, s.hip[2] + dz) });
    }
  }
  return out;
}

// ------------------------------------------------------------------ cidadãos e recrutas articulados (13/12)

/** Macacão de trabalho, botina e luva de couro: civil, sem nada de tático. */
const CIVIL: Uniform = {
  cloth: paint('#4f5e6c', 'fabric'),
  clothDark: paint('#435160', 'fabric'),
  vest: paint('#4f5e6c', 'fabric'),
  pouch: paint('#4a5866', 'fabric'),
  webbing: paint('#3a2f25', 'leather'),
  pack: paint('#4f5e6c', 'fabric'),
  boot: paint('#3a2f25', 'leather'),
  sole: paint('#1d1a17', 'rubber'),
  glove: paint('#8a6a48', 'leather'),
  pad: paint('#4f5e6c', 'fabric'),
};
const CIVIL_SKIN = paint('#c49a74', 'fabric');
const CIVIL_BELT = paint('#3a2f25', 'leather');

/**
 * Roupa do civil no mapa Deserto (2.0.3, `docs/ARQUITETURA_DO_DESERTO.md`), pela tradição da nação (`traditionFor`).
 * Continua sendo roupa de trabalho, com o colete e o capacete na cor da nação; só o corte e as cores mudam, de leve,
 * para combinar com o mapa. Nada religioso, nada de traje de cerimônia, nenhum símbolo: o que um trabalhador ao ar
 * livre veste no calor.
 * - Golfo: camisa larga e comprida de algodão cru, manga longa até o pulso, calça clara, pano de sol caindo do
 *   capacete sobre a nuca e botina de camurça areia (os tons do gesso e do coral das casas do Golfo).
 * - Tajique: jaqueta de trabalho anil (o azul das janelas e da madeira pintada), calça escura e o belbog, a faixa de
 *   pano dobrada e amarrada na cintura, em vermelho de garança.
 * - Grande Guerra (24/12, igual em todos os países): camisa crua de manga arregaçada, colete de lã na cor da nação, lenço
 *   no pescoço, calça de lã escura, boina chata e botina. Nada de colete refletivo nem capacete de obra em 1914.
 */
export type CivilDress = 'gulf' | 'tajik' | 'epoch';
interface CivilOutfit {
  u: Uniform;
  trousers: string;
  /** Até onde a manga cobre o antebraço (fração). */
  sleeve: number;
}
const CIVIL_OUTFIT: Record<CivilDress, CivilOutfit> = {
  gulf: {
    u: {
      ...CIVIL,
      cloth: paint('#dccfb3', 'fabric'),
      clothDark: paint('#c7b898', 'fabric'),
      vest: paint('#dccfb3', 'fabric'),
      boot: paint('#a2835e', 'leather'),
      sole: paint('#5e4e3c', 'rubber'),
      glove: paint('#cdb991', 'fabric'),
    },
    trousers: paint('#cbbc9c', 'fabric'),
    sleeve: 0.86,
  },
  tajik: {
    u: {
      ...CIVIL,
      cloth: paint('#3b5682', 'fabric'),
      clothDark: paint('#2f4669', 'fabric'),
      vest: paint('#3b5682', 'fabric'),
      boot: paint('#4c3727', 'leather'),
      glove: paint('#8a6a48', 'leather'),
    },
    trousers: paint('#4a463f', 'fabric'),
    sleeve: 0.7,
  },
  epoch: {
    u: {
      ...CIVIL,
      cloth: paint('#c9bda0', 'fabric'),
      clothDark: paint('#b3a688', 'fabric'),
      vest: paint('#c9bda0', 'fabric'),
      boot: paint('#41301f', 'leather'),
      glove: CIVIL_SKIN,
    },
    trousers: paint('#55493c', 'fabric'),
    sleeve: 0.34,
  },
};
const TWEED = paint('#6d6150', 'fabric');
const TWEED_DK = paint('#4f4639', 'fabric');
const HAIR = paint('#4a3a2c', 'fabric');
/** Pano de sol do Golfo e faixa (belbog) tajique. */
const GULF_SHADE = paint('#e6dcc4', 'fabric');
const TAJIK_SASH = paint('#a9523b', 'fabric');
const TAJIK_SASH_EDGE = paint('#c78a4e', 'fabric');

/**
 * Braços do civil soltos ao lado do corpo (no referencial dos ombros): a "peça da arma" é só um pivô invisível que
 * balança; o pulso fica preso nele e o cotovelo dobra por IK, como no soldado.
 */
function civilBones(): [ArmBones, ArmBones] {
  const out: ArmBones[] = [];
  for (const s of [1, -1]) {
    const sh: V3 = [0, -0.008, 0.142 * s];
    const el: V3 = [-0.025, -0.2, 0.158 * s];
    const wr: V3 = [0.028, -0.385, 0.152 * s];
    out.push({ shoulder: sh, elbow: el, wrist: wr, upper: Math.hypot(el[0] - sh[0], el[1] - sh[1], el[2] - sh[2]), fore: Math.hypot(wr[0] - el[0], wr[1] - el[1], wr[2] - el[2]) });
  }
  return out as [ArmBones, ArmBones];
}

/**
 * Civil trabalhador articulado (13/12): as mesmas proporções e a mesma perna do soldado (para usar a passada de
 * `squadGait.ts`), com macacão, cinto, colete refletivo e capacete na cor da nação, e braços soltos com as mãos à mostra.
 * Peças: tronco, cabeça, pivô dos braços (vazio), braço e antebraço de cada lado; uma perna.
 */
export function civilianMotion(dress: CivilDress | null = null): SoldierMotion {
  const fit = dress ? CIVIL_OUTFIT[dress] : null;
  const u = fit?.u ?? CIVIL;
  const torso = layers();
  const t = torso.body;
  egg(t, [0, 0.02, 0], [0.078, 0.075, 0.112], dress === 'epoch' ? fit!.trousers : u.cloth, 7);
  egg(t, [0.004, 0.17, 0], [0.084, 0.16, 0.128], u.cloth, 8);
  if (dress === 'gulf') {
    // camisa solta por fora da calça: a barra abre um pouco sobre o alto da coxa (sem cinto à mostra)
    t.add(new THREE.CylinderGeometry(0.94, 1.12, 1, modelDetail() === 'standard' ? 12 : 16, 1, true), u.cloth, { pos: [0.004, -0.005, 0], scale: [0.082, 0.13, 0.12] });
  } else if (dress === 'tajik') {
    // belbog: faixa de pano larga dobrada na cintura, com a borda clara e o nó caindo do lado
    band(t, 0.088, 0.05, 0.126, 0.07, TAJIK_SASH);
    band(t, 0.089, 0.008, 0.127, 0.048, TAJIK_SASH_EDGE);
    egg(t, [0.03, 0.07, 0.118], [0.018, 0.02, 0.014], TAJIK_SASH, 5);
    slab(t, 0.026, 0.07, 0.008, TAJIK_SASH, [0.034, 0.025, 0.124], [0.12, 0, 0.08], 0.2);
  } else band(t, 0.08, 0.03, 0.115, 0.055, CIVIL_BELT);
  egg(t, [0.004, 0.305, 0], [0.034, 0.03, 0.034], CIVIL_SKIN, 6);
  // colete (cor da nação): refletivo hoje, de lã em 1914 com a frente aberta na camisa
  if (dress === 'epoch') egg(torso.accent, [0.004, 0.166, 0], [0.0925, 0.15, 0.1385], '#ffffff', 8);
  else egg(torso.accent, [0.006, 0.2, 0], [0.091, 0.115, 0.135], '#ffffff', 8);
  const head = layers();
  egg(head.body, [0.008, 0.072, 0], [0.066, 0.078, 0.06], CIVIL_SKIN, 7);
  if (dress === 'epoch') {
    slab(t, 0.046, 0.11, 0.016, u.cloth, [0.083, 0.24, 0], [0, 0, 0.32]);
    // lenço no pescoço (cor da nação), cabelo na nuca e a boina chata com a pala curta
    band(torso.accent, 0.05, 0.026, 0.055, 0.312, '#ffffff');
    egg(head.body, [-0.012, 0.085, 0], [0.06, 0.066, 0.063], HAIR, 6);
    egg(head.body, [-0.004, 0.13, 0], [0.09, 0.03, 0.084], TWEED, 8);
    band(head.body, 0.071, 0.02, 0.069, 0.108, TWEED_DK);
    slab(head.body, 0.085, 0.01, 0.05, TWEED_DK, [0.086, 0.106, 0], [0, 0, -0.22]);
  } else {
    // capacete de obra (cor da nação) com a aba
    egg(head.accent, [0.004, 0.112, 0], [0.078, 0.052, 0.072], '#ffffff', 8);
    head.accent.add(new THREE.CylinderGeometry(0.088, 0.09, 0.012, 12), '#ffffff', { pos: [0.012, 0.098, 0] });
  }
  if (dress === 'gulf') {
    // pano de sol preso sob a aba do capacete, caindo sobre a nuca e um pouco dos lados
    // casca aberta na frente (de lado a lado pela nuca), um pouco mais larga embaixo
    const L = Math.PI * 1.2;
    head.body.add(new THREE.CylinderGeometry(0.074, 0.088, 0.085, modelDetail() === 'standard' ? 9 : 13, 1, true, (3 * Math.PI) / 2 - L / 2, L), GULF_SHADE, { pos: [-0.004, 0.058, 0], scale: [1, 1, 1.05] });
  }
  const bones = civilBones();
  const upper: ModelLayers[] = [];
  const fore: ModelLayers[] = [];
  for (const b of bones) {
    const ua = layers();
    egg(ua.body, [0, 0, 0], [0.044, 0.046, 0.042], u.cloth, 6);
    tube(ua.body, [[0, 0, 0], [b.upper, 0, 0]], [0.038, 0.034, 0.03], u.cloth, 7, 2, { caps: false });
    upper.push(ua.build());
    const fa = layers();
    egg(fa.body, [0, 0, 0], [0.03, 0.028, 0.03], u.cloth, 5);
    tube(fa.body, [[0, 0, 0], [b.fore, 0, 0]], [0.03, 0.026], CIVIL_SKIN, 6, 2, { caps: false });
    tube(fa.body, [[0, 0, 0], [b.fore * (fit?.sleeve ?? 0.55), 0, 0]], [0.033, dress === 'gulf' ? 0.033 : 0.031], u.cloth, 7, 1, { caps: false });
    egg(fa.body, [b.fore + 0.022, -0.004, 0], [0.032, 0.026, 0.022], u.glove, 5);
    fore.push(fa.build());
  }
  const pivot = layers();
  const parts = [torso.build(), head.build(), pivot.build(), upper[0]!, upper[1]!, fore[0]!, fore[1]!];
  for (const p of parts) finishSoldierPart(p.body, FACET);
  return {
    parts,
    legs: [buildLegs(fit ? { ...u, cloth: fit.trousers } : u, false)],
    soldiers: [
      {
        hip: [0, HIP_Y, 0],
        torso: 0,
        head: 1,
        arms: 2,
        upper: [3, 4],
        fore: [5, 6],
        bones,
        legs: 0,
        shoulder: SHOULDER,
        carry: 0,
        delay: 0,
        weapon: { freq: 6, damp: 0.5, heave: 0.6, kick: 0, back: 0, rest: 0, shove: 0 },
        stealth: 0,
        kneel: false,
        muzzle: [0, 0, 0],
      },
    ],
  };
}

/** Recruta da reserva articulado (13/12): o fuzileiro da infantaria, sozinho, com as peças separadas. */
export function recruitMotion(): SoldierMotion {
  beginSoldiers();
  const l = layers();
  soldier(l, 0, 0, 'rifle');
  const merged = l.build();
  for (const g of [merged.body, merged.accent, merged.glass]) g.dispose();
  return endSoldiers()!;
}

/** Peças de um condutor da Grande Guerra (26/12, `render/driverRig.ts`): a farda do país, sem mochila nem capote, e a mão solta. */
export interface DriverParts {
  torso: ModelLayers;
  head: ModelLayers;
  upper: [ModelLayers, ModelLayers];
  fore: [ModelLayers, ModelLayers];
  /** Mão fechada (origem no pulso, dedos para +x): segura o aro do volante ou a alavanca. */
  hand: THREE.BufferGeometry;
  legs: LegParts;
  bones: [ArmBones, ArmBones];
}

export function driverParts(army: EpochArmy): DriverParts {
  const u: EpochArmy = { ...army, coat: false };
  // braços um pouco abertos, à frente do peito: só dão as medidas dos ossos
  const reach = (s: number) => ({ el: [0.03, -0.155, s * 0.18] as V3, hand: [0.25, -0.12, s * 0.15] as V3 });
  const [r, l] = [reach(1), reach(-1)];
  const arms = epochArms(u, SHOULDER_JOINT, { r: r.hand, l: l.hand, er: r.el, el: l.el }, () => {});
  for (const g of [arms.gun.body, arms.gun.accent, arms.gun.glass]) g.dispose();
  const h = new PartBuilder();
  const glove = paint('#4a3a2b', 'leather');
  egg(h, [0.014, 0, 0], [0.03, 0.021, 0.026], glove, 5);
  egg(h, [0.042, -0.012, 0], [0.018, 0.024, 0.027], glove, 5);
  egg(h, [0.03, 0.014, 0.012], [0.022, 0.01, 0.01], glove, 4);
  return { torso: epochTorso(u, 'none'), head: epochHeadPart(u, 0), upper: arms.upper, fore: arms.fore, hand: finishSoldierPart(h.build(), FACET), legs: epochLegs(u, LEG), bones: arms.bones };
}
