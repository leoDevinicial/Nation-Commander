import { greatWarOf } from '../../../../shared/data/greatWar.ts';
import type { ArchStyle } from '../../../../shared/sim/architecture.ts';
import { K, bush, clothesline, fence, garden, hedge, hipRoof, mix, tree } from './archKit.ts';
import { BRICK, IRON, LOG, STONE, TIMBER, balcony, bay, block, chimney, dark, dormer, light, logs, opening, put, timber, yard, type Face, type Hood, type Pal, type Row, type T, type Wall } from './epochHomeKit.ts';
import { layers, type ModelLayers } from './kit.ts';
import { WORLD_PAL, WORLD_STYLES, isWorldStyle, worldBlock, worldCottage, worldRow, worldTown, type WorldStyle } from './worldHomes.ts';

/**
 * Moradias europeias de 1914 a 1945 (Grande Guerra, 23/12, referências do responsável; `docs/ARQUITETURA_EPOCA.md`).
 * Seis famílias regionais, cada uma com casa do campo, casa da cidade, prédio de apartamentos e o entreguerras:
 * - `france`: pedra clara, mansarda de ardósia com lucarnas, janelas altas com guarda-corpo de ferro;
 * - `flanders`: tijolo com faixas claras, fachada estreita de empena em degraus, janela de sacada em madeira;
 * - `central`: bloco de aluguel alto, base rusticada, frontões nas janelas, portal em arco e pátio; no campo, enxaimel;
 * - `britain`: fileira de tijolo vermelho, vergas brancas, janela saliente, chaminés com potes e jardinzinho;
 * - `east`: casa de troncos com janelas entalhadas; na cidade, reboco ocre e telhado de chapa;
 * - `med`: reboco claro, cantos de pedra, venezianas verdes, telha cerâmica baixa, sacadas.
 * Estágio 1 e 2 = 1914 (campo/popular e cidade); 3 em diante = 1939 (liso, janelas largas, casa de subúrbio).
 * Nada de símbolo, letreiro ou bandeira. Frente para +z, chão em y = 0. Só aparência.
 */
type EuropeStyle = 'france' | 'flanders' | 'central' | 'britain' | 'east' | 'med';
/** As europeias daqui e as cinco de `worldHomes.ts` (Japão, China, Sião, Otomano e Brasil). */
export type EpochStyle = EuropeStyle | WorldStyle;
export const EPOCH_STYLES: readonly EpochStyle[] = ['france', 'flanders', 'central', 'britain', 'east', 'med', ...WORLD_STYLES];

const COUNTRY_STYLE: Record<string, EpochStyle> = {
  FRA: 'france',
  BEL: 'flanders',
  DEU: 'central',
  AUH: 'central',
  AUT: 'central',
  HUN: 'central',
  GBR: 'britain',
  USA: 'britain',
  CAN: 'britain',
  AUS: 'britain',
  RUS: 'east',
  SUN: 'east',
  POL: 'east',
  FIN: 'east',
  ROU: 'east',
  BGR: 'east',
  SRB: 'east',
  YUG: 'east',
  JPN: 'japan',
  CHN: 'china',
  ITA: 'med',
  GRC: 'med',
  PRT: 'med',
  ESP: 'med',
  ALB: 'med',
  OTT: 'ottoman',
  TUR: 'ottoman',
  BRA: 'brazil',
  THA: 'siam',
};

export function epochStyleOf(countryId: string | undefined): EpochStyle | null {
  const g = countryId ? greatWarOf(countryId) : undefined;
  return g ? (COUNTRY_STYLE[g.nation.id] ?? 'central') : null;
}
export const isEpochStyle = (s: string | null | undefined): s is EpochStyle => !!s && (EPOCH_STYLES as readonly string[]).includes(s);

/**
 * Tom vintage (23/12, pedido do responsável): reboco amarelado, tijolo gasto, telha desbotada e madeira velha. Nem o
 * colorido de antes nem cinza; as molduras são creme envelhecido, perto da parede, para a fachada não virar xadrez.
 */
/** Quatro tons por região, na ordem do cartão Arquitetura: areia, terra, claro, grafite. */
const PAL: Record<EpochStyle, readonly Pal[]> = {
  ...WORLD_PAL,
  france: [
    { wall: '#cdb88e', trim: '#d3c29e', roof: '#606264', base: '#a08e6c' },
    { wall: '#bc9c74', trim: '#cab691', roof: '#676361', base: '#8d765a' },
    { wall: '#d6c8a8', trim: '#d6c8ab', roof: '#636665', base: '#aa9a7c' },
    { wall: '#ab9c82', trim: '#c5b596', roof: '#575858', base: '#857860' },
  ],
  flanders: [
    { wall: '#bb9558', trim: '#ccb994', roof: '#7f5645', base: '#83745f' },
    { wall: '#94553f', trim: '#c8b48f', roof: '#724f42', base: '#776653' },
    { wall: '#cbb994', trim: '#a57157', roof: '#805c4d', base: '#8d8068' },
    { wall: '#7a4a3a', trim: '#bdaa87', roof: '#5d5853', base: '#675a4e' },
  ],
  central: [
    { wall: '#c0a270', trim: '#cebd99', roof: '#7a5647', base: '#937c5a' },
    { wall: '#a67d5a', trim: '#c6b28e', roof: '#6f4f42', base: '#806248' },
    { wall: '#c8bb9c', trim: '#d0c2a6', roof: '#7f5c4b', base: '#988a70' },
    { wall: '#948770', trim: '#bcad8e', roof: '#635349', base: '#72675a' },
  ],
  britain: [
    { wall: '#ae8459', trim: '#cfbf9e', roof: '#62615f', base: '#856648' },
    { wall: '#91503d', trim: '#ccbc9b', roof: '#5d5c5b', base: '#704336' },
    { wall: '#9e5f4a', trim: '#d3c3a5', roof: '#696865', base: '#7c4c3e' },
    { wall: '#704236', trim: '#c1b192', roof: '#535251', base: '#55372d' },
  ],
  east: [
    { wall: '#c69c56', trim: '#d0c09c', roof: '#606857', base: '#958466' },
    { wall: '#ab7457', trim: '#cab894', roof: '#725143', base: '#866f58' },
    { wall: '#b0b397', trim: '#cfc3a6', roof: '#6a6c67', base: '#929078' },
    { wall: '#9f9882', trim: '#c3b698', roof: '#5b5c51', base: '#787460' },
  ],
  med: [
    { wall: '#d6b981', trim: '#d4c29b', roof: '#93624d', base: '#978566' },
    { wall: '#c69368', trim: '#ceb893', roof: '#8b5c49', base: '#8c785e' },
    { wall: '#ddcdaa', trim: '#c1ad87', roof: '#986a53', base: '#9c8d70' },
    { wall: '#baa27e', trim: '#cab996', roof: '#815948', base: '#83735a' },
  ],
};
const SHUTTER: Record<EuropeStyle, string> = { france: '#768783', flanders: '#48604f', central: '#5f664a', britain: '#d2c3a2', east: '#567481', med: '#465f4c' };
// ------------------------------------------------------------------ casa do campo (estágio 1)

/** Quintal com muro baixo em vez de cerca de madeira. */
const WALLED: readonly EpochStyle[] = ['med', 'france', 'china', 'ottoman', 'brazil'];

function cottage(t: T, r: EpochStyle, s: ArchStyle, x = 0): number {
  const { body: b, accent: a } = t;
  const P = PAL[r][s.p % 4]!;
  const hip = s.r === 1;
  const base = {
    x,
    z: -0.18,
    w: 1.24,
    d: 0.82,
    floors: 1,
    fh: 0.5,
    bays: 3,
    sideBays: 1,
    doorBay: 1,
    door: 'plain' as const,
    winW: 0.16,
    winH: 0.2,
  };
  let k: { eave: number; top: number; front: Wall };
  if (isWorldStyle(r)) k = { ...worldCottage(t, r, P, s, x), eave: 0, front: { x, z: 0, face: '+z' } };
  else if (r === 'central') {
    const p = { ...P, wall: '#cdb990', base: STONE };
    k = block(t, {
      ...base,
      d: 0.86,
      p,
      roof: hip ? 'hip' : 'gable',
      pitch: 0.56,
      hoods: ['none'],
      eave: 0.1,
    });
    for (const w of [k.front, { x, z: base.z - 0.43, face: '-z' as const }]) timber(b, w, 1.24, 0.15, 0.4, 6);
    for (const f of [-1, 1]) timber(b, { x: x + f * 0.62, z: base.z, face: f > 0 ? '+x' : '-x' }, 0.86, 0.15, 0.4, 4);
    chimney(b, x + 0.28, k.top - 0.16, base.z, 0.3, 1);
  } else if (r === 'east') {
    const p = {
      ...P,
      wall: LOG,
      trim: '#dbcba8',
      base: STONE,
      roof: s.p === 2 ? '#74674f' : '#665039',
    };
    k = block(t, {
      ...base,
      w: 1.12,
      d: 0.86,
      p,
      roof: hip ? 'hip' : 'front',
      pitch: 0.52,
      hoods: ['carved'],
      extra: SHUTTER.east,
      eave: 0.11,
    });
    logs(b, x, base.z, 1.12, 0.86, 0.15, 0.38, LOG);
    chimney(b, x + 0.2, k.top - 0.2, base.z - 0.14, 0.3, 1, '#d2c19c');
    // varandinha de entrada
    b.gable(0.3, 0.42, 0.13, p.roof, [x, 0.5, base.z + 0.55], Math.PI / 2);
    for (const q of [-1, 1]) b.box(0.035, 0.44, 0.035, '#9a7850', [x + q * 0.16, 0.28, base.z + 0.66]);
    // pilha de lenha
    for (let i = 0; i < 6; i++) b.cyl(0.035, 0.035, 0.26, i % 2 ? '#9a7850' : '#7f5f3f', [x - 0.72, 0.09 + Math.floor(i / 3) * 0.065, -0.3 + (i % 3) * 0.07], [0, 0, Math.PI / 2], 6);
  } else if (r === 'med') {
    // casa rebocada com barrado e cantos de pedra, telhado baixo de beiral largo e venezianas (foto de referência)
    k = block(t, {
      ...base,
      w: 1.28,
      p: { ...P, base: STONE },
      roof: hip ? 'hip' : 'gable',
      pitch: 0.27,
      hoods: ['shutter'],
      extra: SHUTTER.med,
      quoins: true,
      eave: 0.13,
    });
    b.box(1.33, 0.17, base.d + 0.05, STONE, [x, 0.13, base.z]);
    chimney(b, x + 0.34, k.top - 0.12, base.z - 0.1, 0.24, 1, P.wall);
    b.box(1.5, 0.012, 0.3, '#bfb7a5', [x, 0.056, 0.42]);
  } else if (r === 'france') {
    k = block(t, {
      ...base,
      p: { ...P, wall: mix(P.wall, STONE, 0.35) },
      roof: hip ? 'hip' : 'gable',
      pitch: 0.55,
      hoods: ['shutter'],
      extra: SHUTTER.france,
      quoins: true,
    });
    dormer(t, x - 0.3, k.eave + 0.08, base.z + 0.34, P.trim, P.roof);
    dormer(t, x + 0.3, k.eave + 0.08, base.z + 0.34, P.trim, P.roof);
    for (const q of [-1, 1]) chimney(b, x + q * 0.55, k.top - 0.12, base.z, 0.26, 1, STONE);
  } else if (r === 'flanders') {
    // fazenda caiada: barrado preto, telha vermelha, empenas de tijolo
    k = block(t, {
      ...base,
      w: 1.36,
      d: 0.76,
      p: { ...P, wall: '#d5c6a4', base: '#3b3a38', roof: '#7f5a48' },
      roof: hip ? 'hip' : 'gable',
      pitch: 0.48,
      hoods: ['shutter'],
      extra: SHUTTER.flanders,
    });
    if (!hip) for (const q of [-1, 1]) b.gable(0.05, 0.84, 0.54, BRICK, [x + q * 0.69, k.eave, base.z]);
    chimney(b, x + 0.42, k.top - 0.1, base.z, 0.26, 1);
  } else {
    // chalé de tijolo: portal com telhadinho, chaminés nas pontas
    k = block(t, {
      ...base,
      p: P,
      roof: hip ? 'hip' : 'gable',
      pitch: 0.46,
      hoods: ['band'],
      extra: P.trim,
    });
    b.gable(0.2, 0.36, 0.13, P.roof, [x, 0.47, base.z + 0.5], Math.PI / 2);
    for (const q of [-1, 1]) chimney(b, x + q * (hip ? 0.36 : 0.52), k.top - 0.14, base.z, 0.3, 2);
    hedge(b, [x + 0.2, 0.84], [x + 0.84, 0.84], 0.15, 0.1, 0.05);
  }
  // quintal: caminho, horta, varal, cerca
  b.box(0.22, 0.012, 0.62, K.path, [x, 0.057, 0.58]);
  garden(b, x - 0.52, 0.58, 0.5, 0.36);
  clothesline(b, a, x + 0.52, 0.5, 0.42);
  if (r === 'japan') hedge(b, [x - 0.86, 0.86], [x - 0.16, 0.86], 0.14, 0.09, 0.05);
  else if (r !== 'britain') fence(b, WALLED.includes(r) ? 'wall' : 'picket', [x - 0.86, 0.86], [x - 0.16, 0.86], WALLED.includes(r) ? '#a9a08e' : '#816a4d', 0.05);
  tree(b, x + 0.7, -0.72, 0.8, K.leaf, 0.05);
  return k.top + 0.2;
}

// ------------------------------------------------------------------ fachadas da cidade

/** Um prédio de rua no jeito da região, com vizinhos encostados dos dois lados (salvo `open`). */
function rowHouse(t: T, r: EpochStyle, o: Row): number {
  const { body: b } = t;
  const P = PAL[r][o.s.p % 4]!;
  if (isWorldStyle(r)) return worldRow(t, r, P, o);
  const balc = o.s.f === 1;
  const n = (k: number) => Math.max(1, Math.round(o.w / k));
  const blind = o.open ? ('none' as const) : ('x' as const);
  const common = {
    x: o.x,
    z: o.z,
    w: o.w,
    d: o.d,
    floors: o.floors,
    blind,
    sideBays: Math.max(1, Math.round(o.d / 0.45)),
  };
  const door = o.shop ? ('shop' as const) : ('plain' as const);
  if (r === 'france') {
    const bays = n(0.34);
    const k = block(t, {
      ...common,
      fh: 0.44,
      ground: 0.06,
      p: P,
      roof: o.s.r === 1 || o.fine ? 'mansard' : 'gable',
      pitch: o.fine ? 0.44 : 0.36,
      bays,
      hoods: o.fine ? ['none', 'flat', 'flat', 'none'] : ['none', 'none'],
      winW: 0.15,
      winH: 0.3,
      bands: o.fine,
      door: o.shop ? 'shop' : o.w > 1 ? 'arch' : 'plain',
      rustic: o.fine && !o.shop,
    });
    // varanda corrida no segundo e no último andar (Paris); guarda-corpo nas outras janelas
    if (o.fine || balc) for (const f of o.floors > 3 ? [1, o.floors - 1] : [1]) balcony(b, k.front, 0, 0.05 + 0.06 + f * 0.44 + 0.06, o.w - 0.1, 0.12, P.trim);
    for (const q of [-1, 1]) chimney(b, o.x + q * (o.w / 2 - 0.09), k.top - 0.2, o.z - 0.05, 0.36, 3, mix(P.base, BRICK, 0.4));
    return k.top + 0.25;
  }
  if (r === 'flanders') {
    const bays = Math.max(2, n(0.36));
    const k = block(t, {
      ...common,
      fh: 0.42,
      ground: 0.04,
      p: P,
      roof: o.s.r === 1 && !o.fine ? 'gable' : 'steps',
      pitch: Math.min(0.72, o.w * 0.62),
      bays,
      hoods: o.fine ? ['arch', 'arch', 'band'] : ['band'],
      extra: P.trim,
      winW: 0.15,
      winH: 0.23,
      door,
      doorBay: 0,
    });
    // faixas claras no tijolo
    const front = k.front;
    for (let f = 0; f < o.floors; f++) for (const y of o.fine ? [0.2, 0.33] : [0.33]) put(b, front, 0, 0.09 + f * 0.42 + y, 0.004, o.w, 0.02, 0.012, P.trim);
    if (balc || (o.fine && o.seed % 2)) bay(t, front, 0, 0.05 + 0.04 + 0.42 + 0.08, 0.4 * Math.max(1, o.floors - 2), o.w * 0.5, 0.14, '#5f3c30', '#7b4e3c', '#5f3c30');
    chimney(b, o.x + o.w / 2 - 0.1, k.eave + 0.1, o.z - o.d * 0.3, 0.55, 2, dark(P.wall, 0.12));
    return k.top + 0.05;
  }
  if (r === 'central') {
    const bays = n(0.33);
    const k = block(t, {
      ...common,
      fh: 0.43,
      ground: 0.05,
      p: P,
      roof: o.s.r === 1 && o.open ? 'hip' : 'gable',
      pitch: 0.4,
      bays,
      hoods: o.fine ? ['none', 'arc', 'tri', 'flat', 'none'] : ['none', 'flat', 'none'],
      winW: 0.15,
      winH: 0.27,
      bands: o.fine,
      rustic: o.fine && !o.shop,
      door: o.shop ? 'shop' : o.w > 0.9 ? 'arch' : 'plain',
    });
    put(b, k.front, 0, k.eave - 0.05, 0.05, o.w + 0.02, 0.07, 0.12, P.trim);
    if (o.fine) for (let i = 0; i < Math.round(o.w / 0.1); i++) put(b, k.front, -o.w / 2 + 0.05 + i * 0.1, k.eave - 0.11, 0.045, 0.035, 0.05, 0.07, P.trim);
    if (balc) for (let f = 1; f < o.floors - 1; f++) balcony(b, k.front, 0, 0.1 + f * 0.43 + 0.06, 0.42, 0.16, P.trim);
    for (const [q, zz] of [
      [-0.32, -0.12],
      [0.3, 0.1],
    ] as const)
      chimney(b, o.x + q * o.w, k.top - 0.22, o.z + zz, 0.38, 2);
    return k.top + 0.25;
  }
  if (r === 'britain') {
    const bays = Math.max(2, n(0.42));
    const k = block(t, {
      ...common,
      fh: 0.44,
      p: P,
      roof: o.s.r === 1 && o.open ? 'hip' : 'gable',
      pitch: 0.36,
      bays,
      hoods: ['band'],
      extra: P.trim,
      winW: 0.17,
      winH: 0.26,
      door,
      doorBay: bays - 1,
    });
    // janela saliente ao lado da porta; nos prédios altos sobe todos os andares
    if (!o.shop)
      bay(
        t,
        k.front,
        -o.w / 2 + o.w / bays / 2 + 0.02,
        0.05,
        o.floors > 2 || balc ? 0.43 * Math.min(o.floors, 4) - 0.04 : 0.42,
        Math.min(0.42, o.w * 0.44),
        0.13,
        o.fine ? P.trim : P.wall,
        P.trim,
        P.roof,
      );
    if (o.fine) put(b, k.front, o.w / 2 - o.w / bays / 2, 0.52, 0.07, 0.32, 0.035, 0.16, P.trim);
    for (const zz of [0.02]) chimney(b, o.x + o.w / 2 - 0.08, k.top - 0.16, o.z + zz, 0.36, 4);
    return k.top + 0.28;
  }
  if (r === 'east') {
    const bays = n(0.38);
    const k = block(t, {
      ...common,
      fh: 0.45,
      p: P,
      roof: o.s.r === 1 || o.open ? 'hip' : 'gable',
      pitch: 0.3,
      bays,
      hoods: o.fine ? ['arch', 'flat', 'none'] : ['none'],
      winW: 0.16,
      winH: 0.25,
      bands: o.fine,
      door: o.shop ? 'shop' : o.w > 1.2 ? 'arch' : 'plain',
    });
    // pilastras brancas sobre o reboco colorido
    if (o.fine) for (const q of [-1, 1]) put(b, k.front, q * (o.w / 2 - 0.05), 0.05 + (k.eave - 0.05) / 2, 0.015, 0.09, k.eave - 0.08, 0.04, P.trim);
    if (balc) balcony(b, k.front, 0, 0.05 + 0.45 + 0.07, 0.5, 0.17, P.trim);
    // frontãozinho no meio do beiral
    if (o.fine && o.w > 0.9) {
      put(b, k.front, 0, k.eave + 0.07, -0.02, 0.5, 0.16, 0.08, P.wall);
      b.gable(0.12, 0.58, 0.14, P.trim, [o.x, k.eave + 0.15, k.front.z - 0.03], Math.PI / 2);
    }
    chimney(b, o.x - o.w * 0.28, k.top - 0.2, o.z, 0.32, 1, '#cdbc98', 0.15);
    return k.top + 0.15;
  }
  const bays = n(0.42);
  const k = block(t, {
    ...common,
    fh: 0.46,
    p: P,
    roof: o.s.r === 1 || o.open ? 'hip' : 'gable',
    pitch: 0.24,
    bays,
    hoods: ['none', 'shutter'],
    extra: o.seed % 3 === 2 ? '#6e5039' : SHUTTER.med,
    winW: 0.15,
    winH: 0.27,
    quoins: o.fine,
    door: o.shop ? 'shop' : o.w > 0.9 ? 'arch' : 'plain',
    eave: 0.1,
  });
  for (let f = 1; f < o.floors; f++) if (balc || f === 1) balcony(b, k.front, balc ? 0 : ((o.seed % 2) - 0.5) * 0.3, 0.05 + f * 0.46 + 0.07, balc ? o.w * 0.62 : 0.4, 0.17, P.trim);
  if (o.fine) put(b, k.front, 0, k.eave - 0.04, 0.05, o.w + 0.04, 0.05, 0.12, dark(P.trim, 0.12));
  chimney(b, o.x + o.w * 0.3, k.top - 0.14, o.z - 0.1, 0.22, 1, P.wall);
  return k.top + 0.1;
}

// ------------------------------------------------------------------ casa da cidade (estágio 2)

function townHouse(t: T, r: EpochStyle, s: ArchStyle): number {
  const { body: b } = t;
  if (isWorldStyle(r)) return worldTown(t, r, PAL[r], s);
  let top: number;
  if (r === 'britain') {
    // par de casas geminadas, espelhadas em cor
    const p2 = { ...s, p: s.p };
    top = rowHouse(t, r, {
      x: -0.41,
      z: -0.2,
      w: 0.82,
      d: 0.92,
      floors: 2,
      fine: true,
      s: p2,
      seed: 1,
      open: false,
    });
    rowHouse(t, r, {
      x: 0.41,
      z: -0.2,
      w: 0.82,
      d: 0.92,
      floors: 2,
      fine: true,
      s: p2,
      seed: 2,
      open: false,
    });
    for (const x of [-0.41, 0.41]) {
      b.box(0.18, 0.012, 0.5, K.path, [x + 0.2, 0.057, 0.6]);
      hedge(b, [x - 0.38, 0.84], [x + 0.08, 0.84], 0.15, 0.09, 0.05);
      bush(b, x - 0.2, 0.62, 0.08, K.leaf2, 0.05);
    }
    fence(b, 'wall', [0, 0.34], [0, 0.84], PAL.britain[s.p % 4]!.wall, 0.05);
  } else if (r === 'flanders') {
    top = rowHouse(t, r, {
      x: -0.36,
      z: -0.1,
      w: 0.72,
      d: 1.0,
      floors: 3,
      fine: true,
      s,
      seed: 1,
    });
    rowHouse(t, r, {
      x: 0.36,
      z: -0.1,
      w: 0.72,
      d: 1.0,
      floors: 2,
      fine: true,
      s: { ...s, f: 0, p: (s.p + 1) % 3 },
      seed: 2,
    });
    b.box(1.5, 0.02, 0.36, '#9d907a', [0, 0.06, 0.66]);
  } else {
    const floors = r === 'france' || r === 'central' ? 3 : 2;
    top = rowHouse(t, r, {
      x: -0.1,
      z: -0.16,
      w: 1.22,
      d: 0.92,
      floors,
      fine: true,
      s,
      seed: s.p,
      open: true,
    });
    b.box(0.26, 0.012, 0.56, K.path, [-0.1, 0.057, 0.58]);
    fence(b, 'metal', [-0.86, 0.86], [-0.26, 0.86], IRON, 0.05);
    fence(b, 'metal', [0.06, 0.86], [0.86, 0.86], IRON, 0.05);
    for (const x of [-0.6, 0.3]) bush(b, x, 0.6, 0.09, K.hedge, 0.05);
    tree(b, 0.72, 0.35, 0.85, r === 'east' ? K.leaf2 : K.leaf, 0.05);
  }
  return top;
}

// ------------------------------------------------------------------ entreguerras (estágio 3 em diante)

/** Tijolo à vista também nos anos 1930. */
const BRICKED: readonly EpochStyle[] = ['britain', 'flanders', 'china'];

/** Casa de subúrbio dos anos 1930: menos enfeite, telhado marcado, janela larga e garagem nenhuma. */
function suburban(t: T, r: EpochStyle, s: ArchStyle): number {
  const { body: b } = t;
  const P = PAL[r][s.p % 4]!;
  const smooth: Pal = {
    ...P,
    wall: BRICKED.includes(r) ? P.wall : light(P.wall, 0.3),
    trim: '#dccdac',
    base: BRICKED.includes(r) ? dark(P.wall, 0.15) : P.base,
  };
  const flat = r === 'flanders' || r === 'ottoman' || ((r === 'med' || r === 'brazil') && s.f === 1);
  const low = r === 'med' || r === 'brazil';
  const w = 1.36;
  const k = block(t, {
    x: 0,
    z: -0.2,
    w,
    d: 0.84,
    floors: 2,
    fh: 0.42,
    p: smooth,
    roof: flat ? 'flat' : r === 'central' && s.r === 0 ? 'gable' : 'hip',
    pitch: low ? 0.24 : r === 'central' ? 0.46 : 0.42,
    bays: 4,
    sideBays: 1,
    hoods: low ? ['none', 'shutter'] : ['none'],
    extra: SHUTTER.med,
    winW: 0.22,
    winH: 0.2,
    door: 'plain',
    doorBay: 1,
    eave: r === 'central' ? 0.03 : 0.09,
  });
  if (r === 'britain') {
    // par geminado: reboco branco em cima, duas janelas salientes de dois andares e enxaimel fingido na empena
    b.box(w + 0.012, 0.4, 0.852, '#d5c6a4', [0, 0.05 + 0.42 + 0.21, -0.2]);
    for (let i = 0; i < 4; i++) opening(t, { ...k.front, z: k.front.z + 0.006 }, -w / 2 + ((i + 0.5) * w) / 4, 0.7, 0.2, 0.2, 'none', '#ffffff', '');
    for (const x of [-0.48, 0.48]) {
      bay(t, k.front, x, 0.05, 0.84, 0.44, 0.15, P.wall, '#dfd0b0', null);
      b.gable(0.3, 0.5, 0.26, '#d5c6a4', [x, 0.89, k.front.z + 0.02], Math.PI / 2);
      for (const q of [-1, 1]) b.box(0.36, 0.035, 0.36, P.roof, [x + q * 0.13, 1.05, k.front.z + 0.02], [0, 0, -q * 0.8]);
      for (const q of [-0.08, 0, 0.08]) b.box(0.022, 0.13 - Math.abs(q), 0.02, TIMBER, [x + q, 0.95, k.front.z + 0.18]);
    }
    chimney(b, 0, k.top - 0.14, -0.2, 0.36, 4);
    hedge(b, [-0.85, 0.84], [-0.1, 0.84], 0.16, 0.1, 0.05);
    hedge(b, [0.1, 0.84], [0.85, 0.84], 0.16, 0.1, 0.05);
  } else {
    // canto envidraçado ou sacada lisa: o toque moderno
    put(b, k.front, w * 0.25, 0.55, 0.1, 0.56, 0.035, 0.22, smooth.trim);
    put(b, k.front, w * 0.25, 0.63, 0.2, 0.56, 0.12, 0.025, smooth.trim);
    if (r === 'flanders') for (const y of [0.2, 0.34, 0.76]) put(b, k.front, 0, y, 0.004, w, 0.02, 0.014, P.trim);
    if (r === 'east') b.box(0.4, 0.95, 0.12, light(P.wall, 0.45), [-0.17, 0.52, k.front.z + 0.02]);
    if (r === 'east') for (const y of [0.3, 0.55, 0.8]) t.glass.box(0.12, 0.16, 0.02, '#ffffff', [-0.17, y + 0.02, k.front.z + 0.085]);
    if (!flat) chimney(b, 0.4, k.top - 0.22, -0.3, 0.3, 1);
    fence(b, 'wall', [-0.86, 0.86], [-0.3, 0.86], P.base, 0.05);
    fence(b, 'wall', [-0.05, 0.86], [0.86, 0.86], P.base, 0.05);
  }
  b.box(0.2, 0.012, 0.6, K.path, [-0.17, 0.057, 0.56]);
  garden(b, 0.5, 0.56, 0.5, 0.3);
  tree(b, -0.68, 0.54, 0.8, K.leaf2, 0.05);
  return k.top + 0.2;
}

/** Conjunto habitacional do entreguerras: barras lisas em volta do jardim, sacadas de canto e faixa de janelas. */
function estate(t: T, r: EpochStyle, s: ArchStyle): number {
  const { body: b, glass: g } = t;
  const P = PAL[r][s.p % 4]!;
  const brick = BRICKED.includes(r);
  const wall = brick ? P.wall : light(P.wall, 0.42);
  yard(b, 1.9, K.lawn);
  const floors = r === 'japan' || r === 'siam' ? 3 : 4;
  const fh = 0.42;
  let top = 0;
  const bar = (x: number, z: number, w: number, d: number, main: Face) => {
    const H = floors * fh;
    b.box(w, H, d, wall, [x, 0.05 + H / 2, z]);
    b.box(w + 0.03, 0.12, d + 0.03, dark(P.base, 0.1), [x, 0.11, z]);
    const tiled = !brick && s.r === 1;
    if (tiled) hipRoof(b, w + 0.14, d + 0.14, 0.28, P.roof, [x, 0.05 + H, z]);
    else {
      b.box(w + 0.1, 0.06, d + 0.1, '#d2c2a0', [x, 0.05 + H + 0.03, z]);
      b.box(w - 0.02, 0.02, d - 0.02, '#766d5e', [x, 0.05 + H + 0.07, z]);
    }
    top = Math.max(top, 0.05 + H + (tiled ? 0.28 : 0.1));
    const long = main === '+x' || main === '-x' ? d : w;
    const walls: [Wall, number][] = [
      [{ x, z: z + d / 2, face: '+z' }, w],
      [{ x, z: z - d / 2, face: '-z' }, w],
      [{ x: x + w / 2, z, face: '+x' }, d],
      [{ x: x - w / 2, z, face: '-x' }, d],
    ];
    for (const [wl, len] of walls) {
      const n = Math.max(1, Math.round(len / 0.5));
      for (let f = 0; f < floors; f++) {
        const y = 0.05 + f * fh + fh * 0.56;
        for (let i = 0; i < n; i++)
          opening(t, wl, -len / 2 + ((i + 0.5) * len) / n, y, len === long ? 0.27 : 0.2, 0.2, r === 'med' || r === 'brazil' ? 'shutter' : 'none', '#dccdac', SHUTTER.med, wl.face !== '+z' && wl.face !== main);
      }
      // escada com janela corrida e as sacadas brancas empilhadas no lado principal
      if (wl.face === main) {
        for (const u of len > 2.4 ? [-len * 0.25, len * 0.25] : [0]) {
          put(b, wl, u, 0.05 + H / 2, 0.03, 0.26, H, 0.08, brick ? '#d8c8a4' : P.wall);
          put(g, wl, u, 0.05 + H * 0.58, 0.075, 0.12, H * 0.66, 0.02, '#ffffff');
          put(t.accent, wl, u, 0.05 + 0.17, 0.08, 0.17, 0.3, 0.02, '#ffffff');
          put(b, wl, u, 0.42, 0.13, 0.36, 0.03, 0.2, '#dccdac');
        }
        for (let f = 1; f < floors; f++)
          for (const q of [-1, 1]) {
            const u = q * (len / 2 - 0.27);
            put(b, wl, u, 0.05 + f * fh + 0.03, 0.12, 0.54, 0.035, 0.24, '#d2c2a0');
            put(b, wl, u, 0.05 + f * fh + 0.12, 0.23, 0.54, 0.15, 0.025, '#dccdac');
          }
      }
    }
  };
  bar(-0.05, 1.18, 3.2, 0.78, '+z');
  bar(-1.38, -0.55, 0.78, 2.3, '+x');
  if (s.f !== 2) bar(1.2, -0.75, 0.78, 1.9, '+x');
  for (const [x, z] of [
    [-0.35, 0.25],
    [0.35, -0.5],
    [-0.3, -1.3],
  ] as const)
    tree(b, x, z, 1.1, K.leaf, 0.05);
  b.box(0.2, 0.012, 2.3, K.path, [0.05, 0.057, -0.5]);
  clothesline(b, t.accent, 0.3, 0.35, 0.5);
  return top;
}

// ------------------------------------------------------------------ prédio de apartamentos (2×2 células)

/** Quarteirão de aluguel: três prédios encostados na rua, uma ala lateral e o pátio atrás. */
function tenement(t: T, r: EpochStyle, s: ArchStyle, fine: boolean): number {
  const { body: b, accent: a } = t;
  yard(b, 1.92, '#a39a88');
  if (isWorldStyle(r)) return worldBlock(t, r, PAL[r], s, fine);
  const floors = { france: 5, flanders: 4, central: 5, britain: 4, east: 3, med: 4 }[r] - (fine ? 0 : 1);
  const d = 1.05;
  const z = 1.15;
  // larguras e alturas desiguais: a rua não sai de uma régua só
  const cuts: [number, number, number][] =
    r === 'flanders'
      ? [
          [-1.4, 0.78, 0],
          [-0.62, 0.78, -1],
          [0.16, 0.78, 0],
          [0.95, 0.8, 0],
        ]
      : r === 'britain'
        ? [
            [-1.32, 0.96, 0],
            [-0.36, 0.96, 0],
            [0.6, 0.96, 0],
          ]
        : [
            [-1.15, 1.36, 0],
            [0.2, 1.34, r === 'central' ? 0 : -1],
          ];
  let top = 0;
  cuts.forEach(([x, w, df], i) => {
    const p = r === 'britain' ? s.p : (s.p + i) % (r === 'flanders' ? 3 : 4);
    top = Math.max(
      top,
      rowHouse(t, r, {
        x,
        z,
        w,
        d,
        floors: Math.max(2, floors + df),
        fine,
        s: { f: i === 1 ? 1 - Math.min(1, s.f) : s.f, r: s.r, p },
        seed: i + s.p,
        shop: i === 0,
      }),
    );
  });
  // esquina e ala que desce a rua do lado, com janelas para fora e para o pátio
  const P = PAL[r][(s.p + (r === 'britain' ? 0 : 2)) % (r === 'flanders' ? 3 : 4)]!;
  const cx = r === 'flanders' ? 1.52 : r === 'britain' ? 1.45 : 1.33;
  const fh = 0.44;
  const hoods: readonly Hood[] = r === 'med' ? ['none', 'shutter'] : r === 'britain' || r === 'flanders' ? ['band'] : fine ? ['none', 'flat', 'none'] : ['none'];
  const cw = 1.85 - (cx - (r === 'flanders' ? 0.17 : r === 'britain' ? 0.37 : 0.46));
  const wx = 1.85 - cw / 2;
  const wing = block(t, {
    x: wx,
    z: -0.32,
    w: cw,
    d: 1.9,
    floors: Math.max(2, floors - 1),
    fh,
    p: P,
    roof: r === 'france' ? 'mansard' : 'hip',
    pitch: r === 'med' || r === 'east' ? 0.24 : 0.36,
    bays: 1,
    sideBays: 4,
    hoods,
    extra: r === 'med' ? SHUTTER.med : P.trim,
    winW: 0.16,
    winH: 0.27,
    door: null,
    bands: fine,
  });
  // a esquina: mais alta que os vizinhos, com cunhais
  const corner = block(t, {
    x: wx,
    z,
    w: cw,
    d: d + 0.04,
    floors,
    fh,
    ground: 0.05,
    p: P,
    roof: r === 'france' ? 'mansard' : 'hip',
    pitch: r === 'med' || r === 'east' ? 0.26 : 0.42,
    bays: cw > 0.7 ? 2 : 1,
    sideBays: 2,
    hoods,
    extra: r === 'med' ? SHUTTER.med : P.trim,
    winW: 0.16,
    winH: 0.27,
    door: null,
    quoins: fine,
    rustic: fine && (r === 'central' || r === 'france'),
    back: false,
  });
  chimney(b, wx, wing.top - 0.16, -0.7, 0.32, 2, r === 'med' || r === 'east' ? P.wall : BRICK);
  if (r === 'central' && fine) {
    // torreão de esquina da foto: um andar a mais, cornija larga
    b.box(cw * 0.7, 0.36, 0.62, P.wall, [1.85 - cw * 0.35, corner.eave + 0.16, z + d / 2 - 0.29]);
    b.box(cw * 0.7 + 0.14, 0.05, 0.76, P.trim, [1.85 - cw * 0.35, corner.eave + 0.36, z + d / 2 - 0.29]);
    opening(t, { x: 1.85 - cw * 0.35, z: z + d / 2 + 0.02, face: '+z' }, 0, corner.eave + 0.18, 0.14, 0.14, 'arch', P.trim, '');
    opening(t, { x: 1.85, z: z + d / 2 - 0.29, face: '+x' }, 0, corner.eave + 0.18, 0.14, 0.14, 'arch', P.trim, '');
    hipRoof(b, cw * 0.7 + 0.12, 0.74, 0.3, P.roof, [1.85 - cw * 0.35, corner.eave + 0.385, z + d / 2 - 0.29]);
    top = Math.max(top, corner.eave + 0.7);
  }
  // pátio: galpão baixo, varal, bomba de água e árvores
  const p0 = PAL[r][s.p % 4]!;
  block(t, {
    x: -1.35,
    z: -1.35,
    w: 0.95,
    d: 0.7,
    floors: 1,
    fh: 0.42,
    p: { ...p0, wall: mix(p0.wall, BRICK, 0.35) },
    roof: 'gable',
    pitch: 0.2,
    bays: 2,
    sideBays: 1,
    hoods: ['none'],
    winW: 0.14,
    winH: 0.16,
    door: 'plain',
    doorBay: 0,
  });
  clothesline(b, a, -0.4, -0.35, 0.7);
  tree(b, -0.1, -1.25, 1.2, K.leaf, 0.05);
  tree(b, -1.45, -0.2, 1, K.leaf2, 0.05);
  b.cyl(0.03, 0.04, 0.26, IRON, [-0.75, 0.18, -0.9], undefined, 6);
  fence(b, 'wall', [-1.86, -1.84], [1.2, -1.84], p0.base, 0.05);
  fence(b, 'wall', [-1.86, -1.84], [-1.86, 0.6], p0.base, 0.05);
  return Math.max(top, corner.top);
}

// ------------------------------------------------------------------ entradas usadas pelo jogo

/** Casa ou residencial da época (`stage`: 1 e 2 = 1914; 3 em diante = 1939). */
export function epochHome(type: 'house' | 'residential', r: EpochStyle, stage: number, s: ArchStyle): { base: ModelLayers; height: number } {
  const t = layers();
  let height: number;
  if (type === 'house') {
    yard(t.body, 0.92, stage === 1 ? K.lawnDark : K.lawn);
    height = stage <= 1 ? cottage(t, r, s) : stage === 2 ? townHouse(t, r, s) : suburban(t, r, s);
  } else height = stage <= 2 ? tenement(t, r, s, stage === 2) : estate(t, r, s);
  return { base: t.build(), height };
}

const lots = new Map<string, ModelLayers>();

/** Lote residencial do zoneamento: ocupa a frente toda da rua, então vizinhos formam fileira. */
export function epochLotModel(r: EpochStyle, variant: number, level: number, stage: number, back: boolean): ModelLayers {
  const v = ((variant % 4) + 4) % 4;
  const st = Math.max(1, Math.min(3, Math.round(stage)));
  const tall = level >= 2;
  const key = `${r}|${v}|${tall ? 2 : 1}|${st}|${back ? 1 : 0}`;
  const hit = lots.get(key);
  if (hit) return hit;
  const t = layers();
  const { body: b } = t;
  const s: ArchStyle = { f: v % 2, r: v >> 1, p: (v + (tall ? 1 : 0)) % 4 };
  const P = PAL[r][s.p]!;
  if (back) {
    // fundos: quintal murado com anexo baixo (z de −1 a −3)
    b.box(1.96, 0.04, 1.96, tall ? '#a39a88' : K.lawnDark, [0, 0.02, -2]);
    block(t, {
      x: v % 2 ? 0.45 : -0.45,
      z: -2.35,
      w: 0.95,
      d: 0.85,
      floors: tall ? 2 : 1,
      fh: 0.42,
      p: { ...P, wall: mix(P.wall, BRICK, 0.25) },
      roof: 'gable',
      pitch: 0.24,
      bays: 2,
      sideBays: 1,
      hoods: ['none'],
      winW: 0.14,
      winH: 0.18,
      door: 'plain',
      doorBay: 0,
    });
    tree(b, v % 2 ? -0.5 : 0.5, -1.7, 1, K.leaf, 0.04);
    clothesline(b, t.accent, v % 2 ? -0.5 : 0.5, -2.5, 0.5);
    for (const q of [-1, 1]) fence(b, 'wall', [q * 0.95, -1.05], [q * 0.95, -2.95], P.base, 0.04);
  } else {
    b.box(1.98, 0.04, 1.98, '#9d907a', [0, 0.02, 0]);
    if (st === 3) {
      if (tall) {
        // prédio liso dos anos 1930 encostado nos vizinhos
        const wall = BRICKED.includes(r) ? P.wall : light(P.wall, 0.4);
        const k = block(t, {
          x: 0,
          z: -0.05,
          w: 1.96,
          d: 1.3,
          floors: 4,
          fh: 0.42,
          p: { ...P, wall, trim: '#d2c2a0' },
          roof: 'flat',
          pitch: 0.1,
          bays: 4,
          hoods: r === 'med' ? ['none', 'shutter'] : ['none'],
          extra: SHUTTER.med,
          blind: 'x',
          winW: 0.26,
          winH: 0.2,
          door: 'plain',
          doorBay: 1,
        });
        for (let f = 1; f < 4; f++) {
          put(b, k.front, 0.73, 0.08 + f * 0.42, 0.1, 0.46, 0.035, 0.2, '#d2c2a0');
          put(b, k.front, 0.73, 0.17 + f * 0.42, 0.19, 0.46, 0.14, 0.025, '#dccdac');
        }
      } else suburban(t, r, s);
    } else if (tall) {
      const floors = { france: 4, flanders: 4, central: 4, britain: 3, east: 3, med: 3, japan: 2, china: 2, siam: 2, ottoman: 3, brazil: 2 }[r] + (st === 2 && v === 0 ? 1 : 0);
      if (r === 'flanders' || r === 'britain') {
        rowHouse(t, r, {
          x: -0.49,
          z: -0.05,
          w: 0.98,
          d: 1.3,
          floors,
          fine: st === 2,
          s,
          seed: v,
          shop: v === 1,
        });
        rowHouse(t, r, {
          x: 0.49,
          z: -0.05,
          w: 0.98,
          d: 1.3,
          floors: floors - (r === 'flanders' ? 1 : 0),
          fine: st === 2,
          s: { ...s, p: r === 'flanders' ? (s.p + 1) % 4 : s.p, f: 0 },
          seed: v + 1,
        });
      } else
        rowHouse(t, r, {
          x: 0,
          z: -0.05,
          w: 1.96,
          d: 1.3,
          floors,
          fine: st === 2,
          s,
          seed: v,
          shop: v % 2 === 1,
        });
    } else if (v === 3 || (r === 'east' && st === 1)) {
      // uma casa solta com quintal quebra a fileira
      b.box(1.9, 0.02, 1.9, K.lawnDark, [0, 0.045, 0]);
      cottage(t, r, { ...s, f: 0 });
    } else {
      const two = r === 'britain' || r === 'flanders' || v === 0;
      const floors = st === 2 && r !== 'britain' ? 3 : 2;
      if (two) {
        rowHouse(t, r, {
          x: -0.49,
          z: -0.12,
          w: 0.98,
          d: 1.1,
          floors: r === 'east' ? 2 : floors,
          fine: st === 2,
          s,
          seed: v,
        });
        rowHouse(t, r, {
          x: 0.49,
          z: -0.12,
          w: 0.98,
          d: 1.1,
          floors: r === 'britain' ? floors : 2,
          fine: st === 2,
          s: { f: 0, r: s.r, p: r === 'britain' ? s.p : (s.p + 1) % 4 },
          seed: v + 1,
        });
      } else
        rowHouse(t, r, {
          x: 0,
          z: -0.12,
          w: 1.96,
          d: 1.1,
          floors: 2,
          fine: st === 2,
          s,
          seed: v,
          shop: v === 2,
        });
      if (r === 'britain') {
        hedge(b, [-0.9, 0.84], [-0.1, 0.84], 0.14, 0.09, 0.04);
        hedge(b, [0.1, 0.84], [0.9, 0.84], 0.14, 0.09, 0.04);
      }
    }
  }
  const m = t.build();
  lots.set(key, m);
  return m;
}

export function disposeEpochLots(): void {
  for (const m of lots.values()) for (const g of [m.body, m.accent, m.glass]) g.dispose();
  lots.clear();
}
