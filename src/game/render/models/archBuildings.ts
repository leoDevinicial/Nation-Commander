import type { BuildingType } from '../../../../shared/sim/config.ts';
import type { ArchStyle } from '../../../../shared/sim/architecture.ts';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import {
  ARCH_PALETTES,
  CAR_COLORS,
  K,
  acUnit,
  bush,
  car,
  clothesline,
  door,
  fence,
  flatRoof,
  floorWindows,
  garden,
  gardenLamp,
  glassBand,
  hedge,
  hipRoof,
  mix,
  pergola,
  pool,
  roof,
  slimTree,
  solar,
  vault,
  tree,
  waterTank,
  win,
  type ArchPalette,
} from './archKit.ts';

/**
 * Arquitetura evolutiva (18/12, sugestão de SeaMan; `docs/ARQUITETURA_EVOLUTIVA.md`): casa, residencial, fazenda e
 * escola em cinco estágios (Básica, Intermediária, Desenvolvida, Moderna e Avançada), cada um com fachadas (`f`),
 * telhados (`r`) e paletas (`p`) escolhidos pelo estilo do prédio. Só aparência: a regra mora em
 * `shared/sim/architecture.ts`.
 *
 * O que muda de um estágio para o outro (mesmo kit, mesma luz, low poly):
 * 1. Básica: paredes de reboco gasto ou adobe, janelas pequenas de madeira, telha ou chapa, cerca de estaca, horta.
 * 2. Intermediária: reboco pintado, molduras, varanda ou marquise, muro baixo, jardim.
 * 3. Desenvolvida: dois pavimentos, garagem, sacada, laje com platibanda possível, carro na entrada.
 * 4. Moderna: volumes retos, panos de vidro, balanço, laje ou telhado verde, painel solar, pergolado.
 * 5. Avançada: volumes em balanço sobre piscina ou praça, fachada ventilada, telhado verde, luz embutida.
 */

type Built = { base: ModelLayers; height: number };
type T = ReturnType<typeof layers>;

const pal = (s: ArchStyle): ArchPalette => ARCH_PALETTES[s.p % ARCH_PALETTES.length]!;
/** Paleta gasta (estágio 1): cores puxadas para a terra. */
const worn = (P: ArchPalette): ArchPalette => ({
  ...P,
  wall: mix(P.wall, '#b7a283', 0.45),
  wall2: mix(P.wall2, '#a08a6a', 0.45),
  trim: mix(P.trim, '#c9bda5', 0.5),
  roof: mix(P.roof, '#8a6a52', 0.35),
});

// ------------------------------------------------------------------ casa (1×1, chão de ±0,9)

function houseYard(t: T, color: string): void {
  t.body.box(1.84, 0.05, 1.84, color, [0, 0.025, 0]);
}

function houseBasic(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = worn(pal(s));
  houseYard(t, K.lawnDark);
  b.box(0.5, 0.012, 0.6, K.dirt, [0.05, 0.056, 0.6]);
  const [w, h, d, cx, cz] = [1.0, 0.56, 0.8, -0.05, -0.12];
  b.box(w + 0.04, 0.08, d + 0.04, P.plinth, [cx, 0.09, cz]);
  b.box(w, h, d, P.wall, [cx, 0.05 + h / 2 + 0.04, cz]);
  door(b, [cx + 0.18, 0.09, cz + d / 2], 0.2, 0.36, '+z', P.wood, mix(P.wood, '#000000', 0.25));
  win(b, g, [cx - 0.22, 0.42, cz + d / 2], 0.18, 0.16, '+z', P.wood, { shutters: P.wood });
  win(b, g, [cx + w / 2, 0.42, cz - 0.1], 0.16, 0.15, '+x', P.wood, { shutters: P.wood });
  const top = 0.05 + h + 0.04;
  // chapa ondulada (estilo 0) ou telha de quatro águas (estilo 1)
  if (s.r === 1) hipRoof(b, w + 0.14, d + 0.14, 0.34, P.roof, [cx, top, cz]);
  else {
    b.gable(w + 0.16, d + 0.16, 0.3, mix(P.roof2, '#9a9a92', 0.3), [cx, top, cz]);
    for (let i = 0; i < 6; i++) b.box(0.012, 0.012, d + 0.17, mix(P.roof2, '#000000', 0.15), [cx - w / 2 + 0.05 + i * 0.18, top + 0.15, cz]);
  }
  // chaminé de fogão a lenha, varal, horta, tambor de água e cerca de estaca
  b.box(0.1, 0.32, 0.1, mix(P.wall, '#6b5a48', 0.4), [cx - 0.3, top + 0.12, cz - 0.15]);
  clothesline(b, a, 0.5, -0.65, 0.5);
  garden(b, -0.5, 0.55, 0.55, 0.4);
  b.cyl(0.07, 0.07, 0.16, '#3d5a6c', [0.62, 0.13, -0.05], undefined, 8);
  fence(b, 'picket', [-0.86, 0.86], [-0.15, 0.86], P.wood, 0.05);
  fence(b, 'picket', [0.3, 0.86], [0.86, 0.86], P.wood, 0.05);
  a.box(0.1, 0.06, 0.012, '#ffffff', [cx + 0.18, 0.52, cz + d / 2 + 0.02]);
  return top + 0.36;
}

function houseIntermediate(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  houseYard(t, K.lawn);
  b.box(0.3, 0.012, 0.66, K.path, [0.18, 0.056, 0.56]);
  const [w, h, d, cx, cz] = [1.18, 0.66, 0.92, -0.04, -0.14];
  b.box(w + 0.05, 0.1, d + 0.05, P.plinth, [cx, 0.1, cz]);
  b.box(w, h, d, P.wall, [cx, 0.1 + h / 2 + 0.05, cz]);
  b.box(w + 0.02, 0.04, d + 0.02, P.trim, [cx, 0.1 + h + 0.03, cz]);
  door(b, [cx + 0.22, 0.15, cz + d / 2], 0.22, 0.4, '+z', P.door, P.trim);
  for (const x of [-0.3, -0.02]) win(b, g, [cx + x, 0.47, cz + d / 2], 0.2, 0.2, '+z', P.trim, { mullion: true });
  for (const z of [-0.2, 0.15]) win(b, g, [cx + w / 2, 0.47, cz + z], 0.2, 0.2, '+x', P.trim, { mullion: true });
  win(b, g, [cx - w / 2, 0.47, cz], 0.2, 0.2, '-x', P.trim, { mullion: true });
  const top = 0.15 + h;
  const rh = roof(b, s.r, 2, w, d, [cx, top, cz], P.roof, P.trim, 0.42);
  b.box(0.11, 0.34, 0.11, mix(P.wall2, '#7a4a3a', 0.3), [cx + 0.32, top + 0.2, cz - 0.2]);
  // fachada: marquise (0) ou varanda corrida com colunas (1)
  if (s.f === 1) {
    b.box(w + 0.04, 0.04, 0.3, P.roof, [cx, top - 0.05, cz + d / 2 + 0.15], [-0.18, 0, 0]);
    for (const x of [-w / 2 + 0.04, 0, w / 2 - 0.04]) b.box(0.04, top - 0.15, 0.04, P.trim, [cx + x, 0.1 + (top - 0.15) / 2, cz + d / 2 + 0.27]);
    b.box(w, 0.04, 0.3, P.plinth, [cx, 0.11, cz + d / 2 + 0.15]);
  } else {
    b.box(0.42, 0.03, 0.22, P.trim, [cx + 0.22, 0.6, cz + d / 2 + 0.11]);
    b.box(0.36, 0.05, 0.16, P.plinth, [cx + 0.22, 0.08, cz + d / 2 + 0.08]);
  }
  // muro baixo com portão, jardim e árvore
  fence(b, 'wall', [-0.88, 0.88], [0.02, 0.88], P.wall2, 0.05);
  fence(b, 'wall', [0.36, 0.88], [0.88, 0.88], P.wall2, 0.05);
  fence(b, 'metal', [0.02, 0.88], [0.36, 0.88], K.dark, 0.05);
  for (const x of [-0.6, -0.35]) bush(b, x, 0.6, 0.08, K.hedge, 0.05);
  tree(b, 0.62, -0.62, 0.9, K.leaf, 0.05);
  a.box(0.06, 0.08, 0.06, '#ffffff', [0.42, 0.33, 0.86]);
  return top + rh;
}

function houseDeveloped(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  houseYard(t, K.lawn);
  b.box(0.36, 0.012, 0.74, K.paving, [0.58, 0.056, 0.5]);
  const [w, d, cx, cz] = [1.08, 0.9, -0.22, -0.16];
  const h1 = 0.56;
  const h2 = 0.5;
  b.box(w + 0.04, 0.08, d + 0.04, P.plinth, [cx, 0.09, cz]);
  b.box(w, h1, d, P.wall, [cx, 0.13 + h1 / 2, cz]);
  // segundo pavimento: alinhado (0), com sacada (1) ou em balanço para a frente (2)
  const over = s.f === 2 ? 0.16 : 0;
  const y2 = 0.13 + h1;
  b.box(w + 0.02, 0.05, d + 0.02 + over, P.trim, [cx, y2 + 0.025, cz + over / 2]);
  b.box(w, h2, d + over * 0.5, s.f === 2 ? P.wall2 : P.wall, [cx, y2 + 0.05 + h2 / 2, cz + over / 2]);
  const front = cz + d / 2 + over * 0.75;
  door(b, [cx + 0.25, 0.17, cz + d / 2], 0.22, 0.38, '+z', P.door, P.trim);
  win(b, g, [cx - 0.2, 0.42, cz + d / 2], 0.3, 0.22, '+z', P.trim, { mullion: true });
  for (const x of [-0.25, 0.22]) win(b, g, [cx + x, y2 + 0.3, front], 0.24, 0.22, '+z', P.trim, { mullion: true });
  for (const z of [-0.2, 0.18]) {
    win(b, g, [cx - w / 2, 0.42, cz + z], 0.2, 0.2, '-x', P.trim);
    win(b, g, [cx - w / 2, y2 + 0.3, cz + z], 0.2, 0.2, '-x', P.trim);
  }
  if (s.f === 1) {
    b.box(0.6, 0.04, 0.22, P.trim, [cx - 0.05, y2 + 0.04, cz + d / 2 + 0.11]);
    for (let i = 0; i <= 6; i++) b.box(0.012, 0.14, 0.012, K.dark, [cx - 0.35 + i * 0.1, y2 + 0.12, cz + d / 2 + 0.21]);
    b.box(0.6, 0.015, 0.015, K.dark, [cx - 0.05, y2 + 0.19, cz + d / 2 + 0.21]);
  }
  const top = y2 + 0.05 + h2;
  const rh = roof(b, s.r, 3, w, d + over * 0.5, [cx, top, cz + over / 2], P.roof, P.trim, 0.36);
  // garagem lateral com portão de enrolar e carro na entrada
  b.box(0.5, 0.5, 0.7, P.wall2, [0.6, 0.31, -0.25]);
  b.box(0.54, 0.05, 0.74, P.trim, [0.6, 0.585, -0.25]);
  b.box(0.38, 0.34, 0.02, '#8b9096', [0.6, 0.25, 0.105]);
  for (let i = 0; i < 6; i++) b.box(0.38, 0.008, 0.024, '#6e737a', [0.6, 0.1 + i * 0.055, 0.106]);
  car(b, g, 0.58, 0.5, CAR_COLORS[(s.p + s.f) % CAR_COLORS.length]!, Math.PI / 2, 0.05);
  acUnit(b, cx - w / 2 - 0.1, 0.3, cz - 0.2);
  fence(b, 'wall', [-0.88, 0.88], [0.2, 0.88], P.wall2, 0.05);
  hedge(b, [-0.86, 0.75], [0.1, 0.75], 0.14, 0.09, 0.05);
  tree(b, -0.62, -0.68, 0.95, K.leaf2, 0.05);
  a.box(0.4, 0.04, 0.012, '#ffffff', [0.6, 0.53, 0.11]);
  return top + rh;
}

function houseModern(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  houseYard(t, K.lawn);
  b.box(0.42, 0.014, 0.7, K.concrete, [0.52, 0.056, 0.52]);
  for (let i = 0; i < 3; i++) b.box(0.2, 0.014, 0.12, K.concrete, [-0.25, 0.056, 0.5 + i * 0.16]);
  // volume térreo largo e volume de cima em balanço sobre a entrada (fachada 0/1) ou girado para o lado (2)
  const [w1, d1, h1] = [1.3, 0.86, 0.55];
  const [cx, cz] = [-0.18, -0.2];
  b.box(w1, 0.06, d1, K.concreteDark, [cx, 0.08, cz]);
  b.box(w1, h1, d1, P.wall, [cx, 0.11 + h1 / 2, cz]);
  glassBand(b, g, [cx - 0.12, 0.38, cz + d1 / 2], 0.75, 0.42, '+z', K.glassFrame, 4);
  door(b, [cx + 0.42, 0.11, cz + d1 / 2], 0.2, 0.42, '+z', P.wood, K.glassFrame);
  // ripado de madeira ao lado da porta
  for (let i = 0; i < 5; i++) b.box(0.02, h1, 0.02, P.wood, [cx + 0.3 + i * 0.035, 0.11 + h1 / 2, cz + d1 / 2 + 0.015]);
  const y2 = 0.11 + h1;
  b.box(w1 + 0.06, 0.05, d1 + 0.06, P.trim, [cx, y2 + 0.025, cz]);
  const [w2, d2, h2] = s.f === 2 ? [0.7, 1.0, 0.48] : [0.92, 0.78, 0.48];
  const ox = s.f === 2 ? -0.28 : 0.12;
  const oz = s.f === 0 ? 0.18 : s.f === 1 ? 0.05 : -0.05;
  b.box(w2, h2, d2, s.f === 1 ? P.wall2 : P.wall, [cx + ox, y2 + 0.05 + h2 / 2, cz + oz]);
  glassBand(b, g, [cx + ox, y2 + 0.3, cz + oz + d2 / 2], w2 - 0.12, 0.32, '+z', K.glassFrame, 3);
  glassBand(b, g, [cx + ox + w2 / 2, y2 + 0.3, cz + oz], d2 - 0.2, 0.26, '+x', K.glassFrame, 2);
  const top = y2 + 0.05 + h2;
  const rh = roof(b, s.r, 4, w2, d2, [cx + ox, top, cz + oz], P.roof2, P.trim);
  // laje de baixo vira terraço com guarda-corpo de vidro
  g.box(0.02, 0.14, d1 - 0.1, '#ffffff', [cx - w1 / 2 + 0.03, y2 + 0.12, cz]);
  if (s.r !== 2) solar(b, cx + ox, top + 0.08, cz + oz - 0.1, w2 * 0.7, d2 * 0.45, 0.25);
  // pergolado da garagem com carro, piscina pequena (fachada 2) e jardim
  pergola(b, 0.55, 0.42, 0.46, 0.62, 0.42, P.wood);
  car(b, g, 0.55, 0.42, CAR_COLORS[(s.p * 2 + 1) % CAR_COLORS.length]!, Math.PI / 2, 0.05);
  if (s.f === 2) pool(b, 0.45, -0.55, 0.5, 0.42, 0.05);
  else garden(b, 0.52, -0.6, 0.48, 0.3);
  hedge(b, [-0.88, 0.88], [0.2, 0.88], 0.16, 0.1, 0.05);
  for (const x of [-0.75, -0.55]) slimTree(b, x, 0.72, 0.8, 0.05);
  gardenLamp(b, g, -0.05, 0.82, 0.26);
  a.box(0.3, 0.035, 0.012, '#ffffff', [cx + ox, top - 0.06, cz + oz + d2 / 2 + 0.008]);
  return top + rh;
}

function houseAdvanced(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  houseYard(t, K.lawn);
  // deque e piscina de borda infinita diante do térreo envidraçado
  b.box(1.7, 0.03, 0.56, P.wood, [0, 0.065, 0.55]);
  pool(b, 0.25, 0.58, 0.9, 0.34, 0.08);
  const [w1, d1, h1] = [1.36, 0.8, 0.52];
  const cz = -0.25;
  b.box(w1 + 0.05, 0.06, d1 + 0.05, K.concreteDark, [0, 0.08, cz]);
  // térreo quase todo de vidro, com dois pilares
  b.box(0.22, h1, d1, P.wall2, [-w1 / 2 + 0.11, 0.11 + h1 / 2, cz]);
  b.box(w1, h1, 0.1, P.wall2, [0, 0.11 + h1 / 2, cz - d1 / 2 + 0.05]);
  glassBand(b, g, [0.1, 0.11 + h1 / 2, cz + d1 / 2 - 0.02], w1 - 0.26, h1 - 0.04, '+z', K.glassFrame, 5);
  glassBand(b, g, [w1 / 2 - 0.01, 0.11 + h1 / 2, cz], d1 - 0.12, h1 - 0.04, '+x', K.glassFrame, 3);
  // volume de cima em balanço girado sobre a piscina, com fachada ventilada (ripas) e faixa de luz na cor da nação
  const y2 = 0.11 + h1;
  b.box(w1 + 0.08, 0.06, d1 + 0.1, P.trim, [0, y2 + 0.03, cz]);
  const [w2, d2, h2] = [s.f === 1 ? 1.0 : 1.2, 0.74, 0.46];
  const oz = s.f === 2 ? cz - 0.05 : cz + 0.22;
  const ox = s.f === 2 ? 0.12 : -0.1;
  b.box(w2, h2, d2, P.wall, [ox, y2 + 0.06 + h2 / 2, oz]);
  for (let i = 0; i < 12; i++) b.box(0.025, h2 - 0.04, 0.025, P.wood, [ox - w2 / 2 + 0.06 + i * ((w2 - 0.12) / 11), y2 + 0.06 + h2 / 2, oz + d2 / 2 + 0.02]);
  glassBand(b, g, [ox + w2 / 2, y2 + 0.06 + h2 / 2, oz], d2 - 0.16, h2 - 0.12, '+x', K.glassFrame, 2);
  a.box(w2 + 0.02, 0.025, 0.012, '#ffffff', [ox, y2 + 0.07, oz + d2 / 2 + 0.04]);
  const top = y2 + 0.06 + h2;
  const rh = roof(b, s.r === 1 ? 1 : 2, 5, w2, d2, [ox, top, oz], P.roof2, P.trim);
  if (s.r !== 2) solar(b, ox + 0.1, top + 0.1, oz - 0.05, w2 * 0.55, d2 * 0.5, 0.2);
  // carregador do carro elétrico, carro, jardim de luzes e árvores esguias
  b.box(0.05, 0.22, 0.04, '#e9ebec', [0.86, 0.16, -0.72]);
  g.box(0.03, 0.04, 0.01, '#ffffff', [0.86, 0.22, -0.695]);
  car(b, g, 0.66, -0.45, CAR_COLORS[(s.p + 3) % CAR_COLORS.length]!, Math.PI / 2, 0.05);
  for (const [x, z] of [
    [-0.82, 0.82],
    [-0.82, 0.32],
    [0.82, 0.25],
  ] as const)
    slimTree(b, x, z, 0.85, 0.05);
  for (const x of [-0.4, 0.0, 0.4]) gardenLamp(b, g, x, 0.86, 0.18);
  b.box(0.18, 0.1, 0.18, '#cfcac0', [-0.6, 0.1, 0.55]);
  bush(b, -0.6, 0.55, 0.09, K.leaf2, 0.15);
  return top + rh;
}

const HOUSE = [houseBasic, houseIntermediate, houseDeveloped, houseModern, houseAdvanced];

// ------------------------------------------------------------------ residencial (2×2, chão de ±1,85)

function resYard(t: T, color: string): void {
  t.body.box(3.86, 0.06, 3.86, color, [0, 0.03, 0]);
}

function residentialBasic(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = worn(pal(s));
  resYard(t, K.dirt);
  // dois sobrados geminados de dois pavimentos com escada externa, pátio de chão batido, varais e caixa-d'água
  const blocks: [number, number, number][] = s.f === 2 ? [[-0.9, -0.7, 0], [0.9, 0.3, Math.PI / 2]] : [[-0.85, -0.6, 0], [0.95, -0.6, 0]];
  let top = 0;
  for (const [x, z, rot] of blocks) {
    const [w, d, h] = [1.5, 1.2, 1.1];
    const along = rot === 0;
    const bw = along ? w : d;
    const bd = along ? d : w;
    b.box(bw + 0.04, 0.08, bd + 0.04, P.plinth, [x, 0.1, z]);
    b.box(bw, h, bd, P.wall, [x, 0.14 + h / 2, z]);
    b.box(bw + 0.03, 0.04, bd + 0.03, P.trim, [x, 0.14 + h / 2, z]);
    for (const y of [0.42, 0.96]) for (const dx of [-0.45, 0, 0.45]) win(b, g, [x + (along ? dx : bw / 2), y, z + (along ? bd / 2 : dx)], 0.18, 0.18, along ? '+z' : '+x', P.wood, { shutters: P.wood });
    door(b, [x + (along ? -0.25 : bw / 2), 0.14, z + (along ? bd / 2 : 0.25)], 0.2, 0.34, along ? '+z' : '+x', P.wood, P.trim);
    const rt = 0.14 + h;
    if (s.r === 1) hipRoof(b, bw + 0.14, bd + 0.14, 0.4, P.roof, [x, rt, z]);
    else b.gable(along ? bw + 0.14 : bd + 0.14, along ? bd + 0.16 : bw + 0.16, 0.36, mix(P.roof2, '#9a9a92', 0.3), [x, rt, z], along ? 0 : Math.PI / 2);
    top = Math.max(top, rt + 0.4);
    // escada externa de concreto até a porta de cima
    const sx = x + (along ? bw / 2 - 0.1 : bw / 2 + 0.1);
    for (let i = 0; i < 6; i++) b.box(0.16, 0.06, 0.1, P.plinth, [sx + (along ? 0 : 0), 0.12 + i * 0.09, z + (along ? bd / 2 + 0.05 + i * 0.07 : -0.3 + i * 0.07)]);
  }
  waterTank(b, 0.0, 0.06, 0.6, 0.18, '#4b6a7f');
  clothesline(b, a, -0.8, 1.15, 0.8);
  clothesline(b, a, 0.8, 1.3, 0.7);
  garden(b, 1.2, 0.9, 0.7, 0.5);
  b.cyl(0.07, 0.07, 0.16, '#3d5a6c', [-1.55, 0.14, 0.5], undefined, 8);
  fence(b, 'rail', [-1.82, 1.82], [-0.3, 1.82], P.wood, 0.06);
  fence(b, 'rail', [0.3, 1.82], [1.82, 1.82], P.wood, 0.06);
  tree(b, -1.5, 1.4, 1.1, K.leaf, 0.06);
  a.box(0.4, 0.08, 0.012, '#ffffff', [blocks[0]![0], 0.72, blocks[0]![1] + 0.61]);
  return top;
}

function residentialIntermediate(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  resYard(t, K.lawn);
  // bloco de três pavimentos (escada central) com sacadas e jardim na frente
  const [w, d, cx, cz] = [2.9, 1.6, 0, -0.45];
  const fh = 0.56;
  b.box(w + 0.06, 0.1, d + 0.06, P.plinth, [cx, 0.11, cz]);
  for (let f = 0; f < 3; f++) {
    const y = 0.16 + f * fh;
    b.box(w, fh, d, f % 2 && s.f === 1 ? P.wall2 : P.wall, [cx, y + fh / 2, cz]);
    b.box(w + 0.03, 0.035, d + 0.03, P.trim, [cx, y + fh, cz]);
    floorWindows(b, g, cx, cz, w, d, y + 0.3, 0.22, P.trim, 6, 3);
    if (f > 0)
      for (const x of [-0.95, 0.95]) {
        b.box(0.62, 0.035, 0.22, P.trim, [cx + x, y + 0.04, cz + d / 2 + 0.11]);
        for (let i = 0; i <= 5; i++) b.box(0.012, 0.16, 0.012, K.dark, [cx + x - 0.3 + i * 0.12, y + 0.12, cz + d / 2 + 0.215]);
        b.box(0.62, 0.015, 0.015, K.dark, [cx + x, y + 0.2, cz + d / 2 + 0.215]);
      }
  }
  // caixa de escada com porta de vidro
  b.box(0.5, 3 * fh + 0.15, 0.18, P.wall2, [cx, 0.16 + (3 * fh + 0.15) / 2, cz + d / 2 + 0.09]);
  glassBand(b, g, [cx, 0.16 + 1.3, cz + d / 2 + 0.18], 0.3, 1.0, '+z', P.trim, 1);
  door(b, [cx, 0.16, cz + d / 2 + 0.18], 0.26, 0.4, '+z', P.door, P.trim);
  const top = 0.16 + 3 * fh;
  const rh = roof(b, s.r, 2, w, d, [cx, top, cz], P.roof, P.trim, 0.55);
  // jardim, bicicletário, bancos, árvores e muro baixo
  b.box(1.6, 0.014, 0.8, K.path, [0, 0.066, 1.0]);
  for (const x of [-1.4, 1.4]) tree(b, x, 1.0, 1.15, K.leaf, 0.06);
  for (const x of [-0.85, 0.85]) b.box(0.36, 0.05, 0.1, P.wood, [x, 0.14, 1.3]);
  for (let i = 0; i < 4; i++) b.cyl(0.06, 0.06, 0.01, K.dark, [1.55, 0.13, 0.3 + i * 0.12], [0, 0, Math.PI / 2], 8);
  fence(b, 'wall', [-1.84, 1.84], [-0.4, 1.84], P.wall2, 0.06);
  fence(b, 'wall', [0.4, 1.84], [1.84, 1.84], P.wall2, 0.06);
  a.box(0.5, 0.08, 0.012, '#ffffff', [cx, top - 0.12, cz + d / 2 + 0.19]);
  return top + rh;
}

function residentialDeveloped(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  resYard(t, K.paving);
  // quatro pavimentos sobre um térreo de lojas com toldos (na cor da nação), sacadas coloridas e estacionamento
  const [w, d, cx, cz] = s.f === 2 ? [2.4, 2.0, -0.5, -0.4] : [3.0, 1.5, 0, -0.6];
  const fh = 0.5;
  b.box(w, 0.6, d, K.concreteDark, [cx, 0.36, cz]);
  glassBand(b, g, [cx, 0.36, cz + d / 2], w - 0.3, 0.42, '+z', K.glassFrame, 6);
  for (let i = 0; i < 3; i++) a.box(w / 3 - 0.12, 0.03, 0.26, '#ffffff', [cx - w / 3 + (i * w) / 3, 0.62, cz + d / 2 + 0.12], [0.3, 0, 0]);
  for (let f = 0; f < 4; f++) {
    const y = 0.66 + f * fh;
    b.box(w, fh, d, P.wall, [cx, y + fh / 2, cz]);
    floorWindows(b, g, cx, cz, w, d, y + 0.26, 0.2, P.trim, 7, 4);
    // sacadas alternadas
    for (let k = 0; k < 3; k++) {
      if ((k + f) % 2 && s.f !== 1) continue;
      const x = cx - w / 3 + (k * w) / 3;
      b.box(0.6, 0.18, 0.2, k % 2 ? P.wall2 : P.trim, [x, y + 0.1, cz + d / 2 + 0.1]);
    }
  }
  const top = 0.66 + 4 * fh;
  b.box(w + 0.06, 0.05, d + 0.06, P.trim, [cx, top + 0.025, cz]);
  const rh = roof(b, s.r === 1 ? 1 : s.r, 3, w, d, [cx, top + 0.05, cz], P.roof, P.trim, 0.5);
  waterTank(b, cx + w / 2 - 0.35, top + 0.1, cz - 0.3, 0.16, '#d9dcdd');
  acUnit(b, cx - w / 2 + 0.3, top + 0.08, cz - 0.3);
  // estacionamento e árvores na calçada
  const pz = s.f === 2 ? 1.3 : 1.15;
  b.box(3.5, 0.012, 0.9, K.asphalt, [0, 0.066, pz]);
  for (let i = 0; i < 5; i++) b.box(0.02, 0.014, 0.6, '#ffffff', [-1.4 + i * 0.7, 0.07, pz]);
  for (let i = 0; i < 4; i++) if ((i + s.p) % 3 !== 0) car(b, g, -1.05 + i * 0.7, pz, CAR_COLORS[(i + s.p) % CAR_COLORS.length]!, 0, 0.06);
  if (s.f === 2) {
    tree(b, 1.3, -1.2, 1.2, K.leaf2, 0.06);
    tree(b, 1.4, -0.2, 1.0, K.leaf, 0.06);
    b.box(1.0, 0.03, 1.4, K.lawn, [1.3, 0.075, -0.7]);
  }
  for (const x of [-1.7, 1.7]) tree(b, x, 0.4, 0.95, K.leaf, 0.06);
  return top + 0.05 + rh;
}

function residentialModern(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  resYard(t, K.paving);
  // cinco pavimentos em faixas horizontais de vidro, lajes salientes e sacadas desencontradas; terraço no topo
  const [w, d, cx, cz] = [2.7, 1.55, s.f === 2 ? -0.35 : 0, -0.55];
  const fh = 0.46;
  b.box(w, 0.5, d, K.concreteDark, [cx, 0.31, cz]);
  glassBand(b, g, [cx, 0.31, cz + d / 2], w - 0.2, 0.42, '+z', K.glassFrame, 7);
  for (let f = 0; f < 5; f++) {
    const y = 0.56 + f * fh;
    const shift = s.f === 1 ? (f % 2 ? 0.12 : -0.12) : 0;
    b.box(w + 0.18, 0.05, d + 0.22, P.trim, [cx + shift, y + 0.025, cz + 0.05]);
    b.box(w, fh - 0.05, d, P.wall, [cx, y + 0.05 + (fh - 0.05) / 2, cz]);
    glassBand(b, g, [cx, y + 0.25, cz + d / 2], w - 0.1, 0.3, '+z', K.glassFrame, 8);
    glassBand(b, g, [cx + w / 2, y + 0.25, cz], d - 0.2, 0.3, '+x', K.glassFrame, 4);
    glassBand(b, g, [cx - w / 2, y + 0.25, cz], d - 0.2, 0.3, '-x', K.glassFrame, 4);
    // floreiras nas sacadas
    if (f % 2 === 0) for (const x of [-0.9, 0.3]) b.box(0.4, 0.06, 0.06, K.hedge, [cx + x + shift, y + 0.08, cz + d / 2 + 0.14]);
  }
  const top = 0.56 + 5 * fh;
  b.box(w + 0.18, 0.06, d + 0.22, P.trim, [cx, top + 0.03, cz + 0.05]);
  // terraço: pergolado, painéis solares e (telhado verde) gramado
  if (s.r === 2) flatRoof(b, w - 0.1, d - 0.1, [cx, top + 0.04, cz], P.trim, true);
  pergola(b, cx - w / 2 + 0.55, cz + 0.1, 0.8, 0.9, 0.34, P.wood, top + 0.06);
  for (const [x, z] of [[-0.6, -0.2], [0.3, -0.2]] as const) solar(b, cx + x + 0.4, top + 0.06, cz + z, 0.7, 0.5, 0.28);
  b.box(0.5, 0.4, 0.5, P.wall2, [cx + w / 2 - 0.35, top + 0.26, cz + 0.3]);
  // praça com canteiros, árvores e bicicletas
  b.box(3.6, 0.015, 1.1, K.concrete, [0, 0.07, 1.25]);
  for (const x of [-1.2, 0, 1.2]) {
    b.box(0.5, 0.12, 0.5, '#cfcac0', [x, 0.12, 1.25]);
    tree(b, x, 1.25, 1.0, K.leaf2, 0.18);
  }
  if (s.f === 2) for (let i = 0; i < 3; i++) car(b, g, 1.4, -1.2 + i * 0.5, CAR_COLORS[(i + s.p) % CAR_COLORS.length]!, Math.PI / 2, 0.06);
  a.box(w * 0.6, 0.04, 0.012, '#ffffff', [cx, 0.54, cz + d / 2 + 0.03]);
  return top + 0.45;
}

function residentialAdvanced(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  resYard(t, K.lawn);
  // prédio em degraus com terraços-jardim (cada andar recua) e uma torre envidraçada; praça com espelho d'água
  const fh = 0.44;
  const cz = -0.45;
  const base = 0.08;
  let top = 0;
  const floors = 6;
  for (let f = 0; f < floors; f++) {
    const y = base + f * fh;
    const back = s.f === 1 ? f * 0.1 : f * 0.14;
    const w = 3.2 - (s.f === 2 ? f * 0.25 : 0);
    const d = 1.9 - back;
    const z = cz - back / 2;
    b.box(w + 0.08, 0.05, d + 0.08, P.trim, [0, y + 0.025, z]);
    b.box(w - 0.1, fh - 0.05, d - 0.1, f % 2 ? P.wall2 : P.wall, [0, y + 0.05 + (fh - 0.05) / 2, z - 0.05]);
    glassBand(b, g, [0, y + 0.24, z - 0.05 + (d - 0.1) / 2], w - 0.3, 0.3, '+z', K.glassFrame, 9);
    glassBand(b, g, [(w - 0.1) / 2, y + 0.24, z - 0.05], d - 0.4, 0.3, '+x', K.glassFrame, 4);
    glassBand(b, g, [-(w - 0.1) / 2, y + 0.24, z - 0.05], d - 0.4, 0.3, '-x', K.glassFrame, 4);
    // jardim do terraço na frente de cada andar
    if (f > 0) {
      b.box(w - 0.2, 0.03, 0.1, K.lawn, [0, y + 0.06, z + d / 2 - 0.02]);
      for (let i = 0; i < 5; i++) bush(b, -w / 2 + 0.3 + i * ((w - 0.6) / 4), z + d / 2 - 0.02, 0.06, i % 2 ? K.leaf2 : K.hedge, y + 0.07);
    }
    top = y + fh;
  }
  a.box(2.6, 0.03, 0.012, '#ffffff', [0, base + 0.06, cz + 0.97]);
  // telhado: verde com painéis solares (ou só solar)
  const tw = 3.2 - (s.f === 2 ? (floors - 1) * 0.25 : 0);
  const td = 1.9 - (floors - 1) * (s.f === 1 ? 0.1 : 0.14);
  flatRoof(b, tw - 0.1, td - 0.1, [0, top, cz - ((floors - 1) * (s.f === 1 ? 0.1 : 0.14)) / 2 - 0.05], P.trim, s.r !== 0);
  if (s.r !== 2) for (const x of [-0.8, 0.4]) solar(b, x + 0.2, top + 0.08, cz - 0.6, 0.8, 0.4, 0.25);
  // praça: espelho d'água, bancos, árvores esguias, luzes e carregadores
  b.box(3.7, 0.015, 1.0, K.concrete, [0, 0.07, 1.3]);
  pool(b, -0.6, 1.3, 1.3, 0.4, 0.07);
  for (const x of [0.5, 1.0, 1.5]) slimTree(b, x, 1.3, 0.95, 0.07);
  for (const x of [-1.6, -1.0, -0.2, 0.3, 1.2]) gardenLamp(b, g, x, 1.72, 0.22);
  for (const x of [1.65, 1.75]) b.box(0.05, 0.22, 0.04, '#e9ebec', [x, 0.18, -1.6]);
  return top + 0.2;
}

const RESIDENTIAL = [residentialBasic, residentialIntermediate, residentialDeveloped, residentialModern, residentialAdvanced];

// ------------------------------------------------------------------ fazenda (2×2, baixa: a área é das plantações)

function barn(b: PartBuilder, a: PartBuilder, x: number, z: number, w: number, d: number, h: number, wall: string, roofC: string, rot = 0): void {
  const along = rot === 0;
  const bw = along ? w : d;
  const bd = along ? d : w;
  b.box(bw, h, bd, wall, [x, 0.06 + h / 2, z]);
  b.gable(along ? bw + 0.1 : bd + 0.1, along ? bd + 0.12 : bw + 0.12, h * 0.55, roofC, [x, 0.06 + h, z], along ? 0 : Math.PI / 2);
  // portão de celeiro com o X
  const fx = along ? x : x + bw / 2 + 0.005;
  const fz = along ? z + bd / 2 + 0.005 : z;
  const ry = along ? 0 : Math.PI / 2;
  b.box(h * 0.55, h * 0.6, 0.02, '#f0e9dc', [fx, 0.06 + h * 0.3, fz], [0, ry, 0]);
  b.box(h * 0.72, 0.03, 0.025, '#f0e9dc', [fx, 0.06 + h * 0.3, fz], [0, ry, 0.8]);
  b.box(h * 0.72, 0.03, 0.025, '#f0e9dc', [fx, 0.06 + h * 0.3, fz], [0, ry, -0.8]);
  a.box(h * 0.3, 0.06, 0.012, '#ffffff', [fx, 0.06 + h * 0.8, fz], [0, ry, 0]);
}

function siloMetal(b: PartBuilder, x: number, z: number, r: number, h: number): void {
  b.cyl(r, r, h, '#c3c8cc', [x, 0.06 + h / 2, z], undefined, 12);
  for (let i = 1; i < 4; i++) b.cyl(r + 0.006, r + 0.006, 0.015, '#9aa1a8', [x, 0.06 + (i * h) / 4, z], undefined, 12);
  b.cyl(0.02, r + 0.02, r * 0.7, '#b3b9be', [x, 0.06 + h + r * 0.35, z], undefined, 12);
}

function greenhouse(b: PartBuilder, g: PartBuilder, x: number, z: number, w: number, d: number, h: number): void {
  b.box(w, 0.04, d, K.concreteDark, [x, 0.08, z]);
  g.box(w - 0.02, h * 0.55, d - 0.02, '#ffffff', [x, 0.1 + h * 0.275, z]);
  g.side(
    [
      [-(d - 0.02) / 2, 0],
      [(d - 0.02) / 2, 0],
      [0, h * 0.45],
    ],
    w - 0.02,
    '#ffffff',
    [x, 0.1 + h * 0.55, z],
    [0, Math.PI / 2, 0],
  );
  const n = Math.max(2, Math.round(w / 0.22));
  for (let i = 0; i <= n; i++) b.box(0.018, h, 0.018, K.steel, [x - w / 2 + (i * w) / n, 0.1 + h / 2, z + d / 2]);
  for (let i = 0; i < n; i++) b.box(w / n - 0.06, 0.04, d - 0.1, K.leaf2, [x - w / 2 + ((i + 0.5) * w) / n, 0.12, z]);
}

function farmhouse(t: T, P: ArchPalette, x: number, z: number, stage: number, r: number): void {
  const { body: b, glass: g } = t;
  const [w, d, h] = stage >= 4 ? [1.1, 0.8, 0.55] : [1.0, 0.8, 0.6];
  b.box(w + 0.04, 0.06, d + 0.04, P.plinth, [x, 0.09, z]);
  b.box(w, h, d, P.wall, [x, 0.12 + h / 2, z]);
  door(b, [x + 0.25, 0.12, z + d / 2], 0.2, 0.38, '+z', stage === 1 ? P.wood : P.door, P.trim);
  if (stage >= 4) glassBand(b, g, [x - 0.15, 0.12 + h / 2, z + d / 2], 0.5, 0.34, '+z', K.glassFrame, 3);
  else win(b, g, [x - 0.2, 0.42, z + d / 2], 0.2, 0.2, '+z', P.trim, stage === 1 ? { shutters: P.wood } : { mullion: true });
  win(b, g, [x - w / 2, 0.42, z], 0.2, 0.2, '-x', P.trim);
  const top = 0.12 + h;
  if (stage >= 4) roof(b, r, stage, w, d, [x, top, z], P.roof2, P.trim);
  else if (stage === 1 || r === 0) b.gable(w + 0.12, d + 0.14, 0.38, stage === 1 ? K.straw : P.roof, [x, top, z]);
  else hipRoof(b, w + 0.12, d + 0.14, 0.34, P.roof, [x, top, z]);
  if (stage >= 2 && stage <= 3) {
    b.box(w, 0.03, 0.24, P.roof, [x, top - 0.08, z + d / 2 + 0.12], [-0.2, 0, 0]);
    for (const dx of [-w / 2 + 0.04, w / 2 - 0.04]) b.box(0.035, top - 0.2, 0.035, P.trim, [x + dx, 0.12 + (top - 0.2) / 2, z + d / 2 + 0.22]);
  }
}

function farmBasic(t: T, s: ArchStyle): number {
  const { body: b, accent: a } = t;
  const P = worn(pal(s));
  b.box(3.9, 0.06, 3.9, '#7d8a4c', [0, 0.03, 0]);
  b.box(0.5, 0.012, 2.4, K.dirt, [0.1, 0.066, 0.6]);
  farmhouse(t, P, -0.9, 0.85, 1, s.r);
  // paiol de tábuas com cobertura de palha, palheiro, poço, carroça e cerca de varas
  const bx = s.f === 1 ? -0.9 : 0.95;
  b.box(1.0, 0.6, 0.8, P.wood, [bx, 0.36, -0.85]);
  for (let i = 0; i < 7; i++) b.box(0.012, 0.6, 0.012, mix(P.wood, '#000000', 0.25), [bx - 0.45 + i * 0.15, 0.36, -0.44]);
  b.gable(1.12, 0.95, 0.42, K.straw, [bx, 0.66, -0.85]);
  for (const [x, z] of [
    [1.2, 0.5],
    [1.5, 0.85],
  ] as const) {
    b.cyl(0.16, 0.22, 0.26, K.straw, [x, 0.19, z], undefined, 8);
    b.cyl(0.0, 0.16, 0.16, mix(K.straw, '#ffffff', 0.1), [x, 0.4, z], undefined, 8);
  }
  b.cyl(0.14, 0.14, 0.18, '#9a8f80', [-0.1, 0.15, -0.2], undefined, 10);
  for (const sx of [-1, 1]) b.box(0.03, 0.34, 0.03, P.wood, [-0.1 + sx * 0.14, 0.3, -0.2]);
  b.box(0.34, 0.03, 0.03, P.wood, [-0.1, 0.46, -0.2]);
  // carroça
  b.box(0.42, 0.08, 0.26, P.wood, [0.6, 0.2, 0.15]);
  for (const sz of [-1, 1]) b.cyl(0.1, 0.1, 0.02, mix(P.wood, '#000000', 0.3), [0.6, 0.14, 0.15 + sz * 0.14], [Math.PI / 2, 0, 0], 10);
  b.box(0.36, 0.02, 0.02, P.wood, [0.95, 0.18, 0.15]);
  fence(b, 'rail', [-1.85, -1.85], [1.85, -1.85], P.wood, 0.06);
  fence(b, 'rail', [-1.85, -1.85], [-1.85, 0.2], P.wood, 0.06);
  garden(b, -1.25, -0.2, 0.7, 0.5);
  a.box(0.12, 0.2, 0.012, '#ffffff', [-1.6, 0.5, 1.4]);
  b.box(0.02, 0.6, 0.02, P.wood, [-1.66, 0.36, 1.4]);
  return 1.1;
}

function farmIntermediate(t: T, s: ArchStyle): number {
  const { body: b, accent: a } = t;
  const P = pal(s);
  b.box(3.9, 0.06, 3.9, '#6f7f3e', [0, 0.03, 0]);
  b.box(0.55, 0.012, 2.6, K.dirt, [0.15, 0.066, 0.5]);
  farmhouse(t, P, -0.9, 0.85, 2, s.r);
  // celeiro vermelho (ou da paleta), silo de alvenaria, galinheiro, trator antigo, bebedouro
  barn(b, a, s.f === 1 ? -0.8 : 0.85, -0.85, 1.25, 1.0, 0.85, s.p === 3 ? '#7a3b33' : mix(P.wall2, '#8a3b30', 0.6), P.roof2, 0);
  b.cyl(0.32, 0.32, 1.5, '#cfc6b2', [s.f === 1 ? 0.6 : -0.75, 0.81, -0.9], undefined, 12);
  b.sphere(0.32, P.roof2, [s.f === 1 ? 0.6 : -0.75, 1.56, -0.9], [1, 0.6, 1], 12);
  b.box(0.4, 0.22, 0.3, P.wood, [1.3, 0.17, 0.55]);
  b.gable(0.44, 0.34, 0.14, P.roof, [1.3, 0.28, 0.55]);
  b.box(0.5, 0.08, 0.14, '#8d9296', [0.75, 0.1, 0.9]);
  b.box(0.48, 0.02, 0.12, K.water, [0.75, 0.14, 0.9]);
  // trator
  b.box(0.34, 0.16, 0.2, '#b94a2c', [0.35, 0.2, 0.15]);
  b.box(0.14, 0.16, 0.16, '#b94a2c', [0.25, 0.36, 0.15]);
  for (const sz of [-1, 1]) {
    b.cyl(0.12, 0.12, 0.05, K.dark, [0.22, 0.14, 0.15 + sz * 0.12], [Math.PI / 2, 0, 0], 10);
    b.cyl(0.07, 0.07, 0.04, K.dark, [0.48, 0.1, 0.15 + sz * 0.11], [Math.PI / 2, 0, 0], 8);
  }
  fence(b, 'picket', [-1.85, -1.85], [1.85, -1.85], '#efe9dc', 0.06);
  fence(b, 'picket', [1.85, -1.85], [1.85, 1.2], '#efe9dc', 0.06);
  tree(b, -1.5, -0.1, 1.2, K.leaf, 0.06);
  tree(b, -1.55, 1.55, 1.0, K.leaf2, 0.06);
  return 1.75;
}

function farmDeveloped(t: T, s: ArchStyle): number {
  const { body: b, accent: a } = t;
  const P = pal(s);
  b.box(3.9, 0.06, 3.9, '#6f7f3e', [0, 0.03, 0]);
  b.box(3.6, 0.012, 0.6, K.paving, [0, 0.066, 0.05]);
  farmhouse(t, P, -1.0, 1.0, 3, s.r);
  // galpão de estrutura metálica com cobertura em arco, dois silos metálicos com elevador, barracão de máquinas
  const gx = s.f === 2 ? -0.6 : 0.65;
  b.box(1.9, 0.7, 1.1, '#b9bec2', [gx, 0.41, -1.15]);
  for (let i = 0; i < 9; i++) b.box(0.012, 0.7, 0.02, '#9aa1a8', [gx - 0.92 + i * 0.23, 0.41, -0.59]);
  vault(b, gx, 0.76, -1.15, 0.56, 1.94, P.roof2, 12);
  for (const sx of [-1, 1]) b.side(Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * Math.PI) * 0.55, Math.sin((i / 8) * Math.PI) * 0.55] as [number, number]), 0.02, '#b9bec2', [gx + sx * 0.95, 0.76, -1.15], [0, Math.PI / 2, 0]);
  b.box(0.7, 0.5, 0.02, '#787f86', [gx, 0.31, -0.585]);
  a.box(0.5, 0.06, 0.012, '#ffffff', [gx, 0.7, -0.58]);
  const sx = s.f === 2 ? 0.9 : -0.95;
  for (const dz of [-0.55, 0.0]) siloMetal(b, sx + (s.f === 2 ? 0.3 : 0), -1.3 + dz + 0.6, 0.27, 1.25);
  b.box(0.06, 1.7, 0.06, K.steel, [sx + (s.f === 2 ? 0.0 : 0.35), 0.91, -1.0]);
  b.box(0.04, 0.04, 0.6, K.steel, [sx + (s.f === 2 ? 0.15 : 0.18), 1.6, -1.0], [0.5, 0, 0]);
  // barracão aberto com trator e caminhão graneleiro no pátio
  b.box(1.0, 0.04, 0.7, P.roof2, [0.9, 0.7, 1.05]);
  for (const [x, z] of [
    [0.45, 0.75],
    [1.35, 0.75],
    [0.45, 1.35],
    [1.35, 1.35],
  ] as const)
    b.box(0.04, 0.64, 0.04, K.steel, [x, 0.38, z]);
  b.box(0.4, 0.2, 0.24, '#3f7f3a', [0.9, 0.22, 1.05]);
  b.box(0.16, 0.18, 0.2, '#3f7f3a', [0.78, 0.4, 1.05]);
  for (const sz of [-1, 1]) b.cyl(0.13, 0.13, 0.06, K.dark, [0.78, 0.15, 1.05 + sz * 0.14], [Math.PI / 2, 0, 0], 10);
  b.box(0.7, 0.24, 0.28, '#c9a13b', [-0.2, 0.24, 0.05]);
  b.box(0.22, 0.24, 0.26, '#d8d6cf', [0.24, 0.24, 0.05]);
  for (const x of [-0.4, 0.0, 0.25]) for (const sz of [-1, 1]) b.cyl(0.07, 0.07, 0.04, K.dark, [x, 0.1, 0.05 + sz * 0.14], [Math.PI / 2, 0, 0], 8);
  fence(b, 'metal', [-1.85, -1.85], [1.85, -1.85], K.steel, 0.06);
  for (const x of [-1.6, -0.2]) tree(b, x, 1.6, 1.0, K.leaf, 0.06);
  return 1.9;
}

function farmModern(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  b.box(3.9, 0.06, 3.9, '#6f7f3e', [0, 0.03, 0]);
  b.box(3.7, 0.012, 0.5, K.asphalt, [0, 0.066, 0.25]);
  // estufas em fila, unidade de beneficiamento com doca, silos com transportador, caixa-d'água, solar no telhado
  for (let i = 0; i < 3; i++) greenhouse(b, g, -1.2 + i * 0.92 + (s.f === 1 ? 0.3 : 0), -1.2, 0.82, 1.1, 0.55);
  const px = s.f === 2 ? -0.95 : 0.95;
  b.box(1.3, 0.62, 0.9, '#d9dcdd', [px, 0.37, 1.1]);
  b.box(1.36, 0.05, 0.96, P.trim, [px, 0.7, 1.1]);
  solar(b, px, 0.72, 1.1, 1.1, 0.7, 0.18);
  glassBand(b, g, [px, 0.4, 1.1 - 0.45], 0.8, 0.2, '-z', K.glassFrame, 4);
  b.box(0.9, 0.12, 0.2, K.concreteDark, [px, 0.12, 0.6]);
  for (const dx of [-0.25, 0.25]) b.box(0.34, 0.42, 0.02, '#8b9096', [px + dx, 0.33, 0.645 - 0.01]);
  a.box(0.9, 0.06, 0.012, '#ffffff', [px, 0.58, 0.64]);
  const sx = s.f === 2 ? 0.7 : -0.9;
  for (let i = 0; i < 3; i++) siloMetal(b, sx - 0.3 + i * 0.32, 0.95, 0.15, 1.25);
  b.box(0.05, 0.05, 1.0, K.steel, [sx, 1.45, 0.95], [0, Math.PI / 2, 0]);
  waterTank(b, s.f === 2 ? 1.55 : -1.6, 0.06, 1.55, 0.18, '#d9dcdd');
  // trator moderno e plantadeira
  b.box(0.38, 0.2, 0.24, '#2f6f9a', [0.0, 0.24, 0.25]);
  g.box(0.18, 0.16, 0.22, '#ffffff', [-0.07, 0.42, 0.25]);
  for (const sz of [-1, 1]) b.cyl(0.14, 0.14, 0.07, K.dark, [-0.08, 0.16, 0.25 + sz * 0.15], [Math.PI / 2, 0, 0], 12);
  b.box(0.06, 0.06, 0.8, '#c9a13b', [0.32, 0.12, 0.25]);
  fence(b, 'metal', [-1.85, 1.85], [1.85, 1.85], K.steel, 0.06);
  return 1.75;
}

function farmAdvanced(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  b.box(3.9, 0.06, 3.9, '#6f7f3e', [0, 0.03, 0]);
  b.box(3.7, 0.012, 0.5, K.asphalt, [0, 0.066, 0.3]);
  // fazenda vertical (torre envidraçada com prateleiras verdes), estufas automáticas, campo solar, heliponto de drones
  const vx = s.f === 2 ? 1.0 : -1.0;
  b.box(1.1, 0.08, 1.1, K.concreteDark, [vx, 0.1, -1.0]);
  for (let f = 0; f < 4; f++) {
    const y = 0.14 + f * 0.42;
    b.box(1.0, 0.04, 1.0, P.trim, [vx, y, -1.0]);
    b.box(0.86, 0.05, 0.86, K.leaf2, [vx, y + 0.05, -1.0]);
    g.box(0.98, 0.36, 0.98, '#ffffff', [vx, y + 0.22, -1.0]);
  }
  b.box(1.04, 0.06, 1.04, P.trim, [vx, 1.86, -1.0]);
  a.box(1.0, 0.04, 0.012, '#ffffff', [vx, 1.8, -0.49]);
  b.cyl(0.18, 0.18, 0.04, '#e9ebec', [vx, 1.91, -1.0], undefined, 12);
  // drone de pulverização pousado
  b.box(0.12, 0.04, 0.12, '#33373b', [vx, 1.96, -1.0]);
  for (const [dx, dz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const)
    b.cyl(0.05, 0.05, 0.008, '#8b9198', [vx + dx * 0.1, 1.99, -1.0 + dz * 0.1], undefined, 8);
  const gx = -vx;
  for (let i = 0; i < 2; i++) greenhouse(b, g, gx - 0.35 + i * 0.75, -1.1, 0.68, 1.3, 0.6);
  // campo solar e carregador do trator elétrico
  for (let i = 0; i < 3; i++) solar(b, (s.f === 1 ? -0.4 : 0.6) - 0.6 + i * 0.6, 0.06, 1.25, 0.5, 0.55, 0.32);
  b.box(0.06, 0.24, 0.05, '#e9ebec', [s.f === 1 ? 1.3 : -1.5, 0.18, 0.75]);
  b.box(0.42, 0.18, 0.26, '#e9ebec', [s.f === 1 ? 1.0 : -1.1, 0.2, 0.75]);
  g.box(0.2, 0.14, 0.24, '#ffffff', [s.f === 1 ? 0.92 : -1.18, 0.36, 0.75]);
  for (const sz of [-1, 1]) b.cyl(0.11, 0.11, 0.06, K.dark, [s.f === 1 ? 0.92 : -1.18, 0.13, 0.75 + sz * 0.15], [Math.PI / 2, 0, 0], 12);
  // silos automáticos
  for (let i = 0; i < 2; i++) siloMetal(b, (s.f === 1 ? -1.4 : 1.4) + i * (s.f === 1 ? 0.35 : -0.35), 0.55, 0.15, 1.1);
  fence(b, 'metal', [-1.85, 1.85], [1.85, 1.85], K.steel, 0.06);
  for (const x of [-1.6, 1.6]) slimTree(b, x, 1.65, 0.9, 0.06);
  return 2.0;
}

const FARM = [farmBasic, farmIntermediate, farmDeveloped, farmModern, farmAdvanced];

// ------------------------------------------------------------------ escola (2×2)

function schoolYard(t: T, color: string): void {
  t.body.box(3.7, 0.1, 3.7, K.concreteDark, [0, 0.05, 0]);
  t.body.box(3.5, 0.012, 3.5, color, [0, 0.106, 0]);
}

function flag(b: PartBuilder, a: PartBuilder, x: number, z: number, h: number): void {
  b.cyl(0.015, 0.02, h, '#d9dcdd', [x, 0.1 + h / 2, z], undefined, 6);
  a.box(0.26, 0.16, 0.01, '#ffffff', [x + 0.14, 0.1 + h - 0.1, z]);
}

function schoolBasic(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = worn(pal(s));
  schoolYard(t, K.dirt);
  // escola de uma sala: bloco com varanda, sino no poste, mastro com bandeira, horta e bancos de tábua
  const [w, d, h, cx, cz] = [1.9, 1.1, 0.72, -0.2, -0.9];
  b.box(w + 0.05, 0.1, d + 0.05, P.plinth, [cx, 0.15, cz]);
  b.box(w, h, d, P.wall, [cx, 0.2 + h / 2, cz]);
  for (const x of [-0.6, -0.2, 0.2, 0.6]) win(b, g, [cx + x, 0.58, cz + d / 2], 0.22, 0.24, '+z', P.wood, { shutters: P.wood });
  door(b, [cx + 0.85, 0.2, cz + d / 2], 0.22, 0.42, '+z', P.wood, P.trim);
  const top = 0.2 + h;
  if (s.r === 1) hipRoof(b, w + 0.16, d + 0.16, 0.42, P.roof, [cx, top, cz]);
  else b.gable(w + 0.16, d + 0.5, 0.42, mix(P.roof2, '#9a9a92', 0.3), [cx, top, cz + 0.17]);
  for (const x of [-w / 2 + 0.05, 0, w / 2 - 0.05]) b.box(0.04, top - 0.25, 0.04, P.wood, [cx + x, 0.2 + (top - 0.25) / 2, cz + d / 2 + 0.3]);
  // sino
  b.box(0.04, 0.8, 0.04, P.wood, [1.15, 0.5, -0.5]);
  b.box(0.22, 0.04, 0.04, P.wood, [1.15, 0.9, -0.5]);
  b.cyl(0.03, 0.07, 0.09, '#b8902e', [1.15, 0.84, -0.5], undefined, 8);
  flag(b, a, -1.4, 0.6, 1.2);
  garden(b, 0.9, 0.9, 1.0, 0.6);
  for (const x of [-0.7, 0.0]) b.box(0.5, 0.05, 0.12, P.wood, [x, 0.25, 0.4]);
  fence(b, 'rail', [-1.8, 1.8], [-0.2, 1.8], P.wood, 0.1);
  fence(b, 'rail', [0.4, 1.8], [1.8, 1.8], P.wood, 0.1);
  tree(b, -1.3, 1.3, 1.2, K.leaf, 0.1);
  return top + 0.42;
}

function schoolIntermediate(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  schoolYard(t, '#8f8b82');
  // pavilhão térreo de quatro salas com galeria coberta, diretoria, quadra de areia e pátio
  const [w, d, h, cx, cz] = [3.0, 1.0, 0.7, 0, -1.15];
  b.box(w + 0.05, 0.08, d + 0.05, P.plinth, [cx, 0.15, cz]);
  b.box(w, h, d, P.wall, [cx, 0.19 + h / 2, cz]);
  b.box(w + 0.03, 0.12, d + 0.03, P.wall2, [cx, 0.19 + 0.06, cz]);
  for (let i = 0; i < 6; i++) win(b, g, [cx - 1.25 + i * 0.5, 0.58, cz + d / 2], 0.3, 0.26, '+z', P.trim, { mullion: true });
  const top = 0.19 + h;
  roof(b, s.r, 2, w, d + 0.6, [cx, top, cz + 0.3], P.roof, P.trim, 0.42);
  for (let i = 0; i < 7; i++) b.box(0.05, top - 0.15, 0.05, P.trim, [cx - 1.45 + i * 0.483, 0.15 + (top - 0.15) / 2, cz + d / 2 + 0.55]);
  // diretoria em L (fachada 1: à esquerda; 0/2: à direita)
  const ax = s.f === 1 ? -1.3 : 1.3;
  b.box(0.8, 0.66, 1.1, P.wall2, [ax, 0.48, 0.15]);
  roof(b, s.r, 2, 0.8, 1.1, [ax, 0.81, 0.15], P.roof, P.trim, 0.32);
  win(b, g, [ax + (s.f === 1 ? 0.4 : -0.4), 0.5, 0.15], 0.26, 0.24, s.f === 1 ? '+x' : '-x', P.trim, { mullion: true });
  door(b, [ax, 0.15, 0.7], 0.24, 0.42, '+z', P.door, P.trim);
  a.box(0.5, 0.1, 0.012, '#ffffff', [ax, 0.7, 0.71]);
  // quadra de areia e pátio com árvores
  const qx = -ax * 0.45;
  b.box(1.5, 0.02, 1.0, '#cdb48a', [qx, 0.12, 0.5]);
  for (const sx of [-1, 1]) {
    b.box(0.03, 0.5, 0.03, K.steel, [qx + sx * 0.75, 0.37, 0.5]);
  }
  b.box(1.5, 0.12, 0.01, '#f0f0f0', [qx, 0.55, 0.5]);
  flag(b, a, ax, 1.4, 1.3);
  for (const x of [-1.5, 1.5]) tree(b, x, 1.45, 1.1, K.leaf, 0.1);
  fence(b, 'wall', [-1.8, 1.8], [-0.4, 1.8], P.wall2, 0.1);
  fence(b, 'wall', [0.4, 1.8], [1.8, 1.8], P.wall2, 0.1);
  return top + 0.42;
}

function schoolDeveloped(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  schoolYard(t, '#8f8b82');
  // prédio em L de dois andares com torre do relógio, ginásio coberto, quadra e ônibus escolar
  const wing = (x: number, z: number, w: number, d: number, alongX: boolean) => {
    b.box(w, 1.15, d, P.wall, [x, 0.67, z]);
    b.box(w + 0.04, 0.06, d + 0.04, P.trim, [x, 0.66, z]);
    if (s.r === 2) flatRoof(b, w, d, [x, 1.245, z], P.trim, false);
    else if (s.r === 1) hipRoof(b, w + 0.1, d + 0.1, 0.36, P.roof, [x, 1.245, z]);
    else b.gable(alongX ? w + 0.1 : d + 0.1, alongX ? d + 0.12 : w + 0.12, 0.42, P.roof, [x, 1.245, z], alongX ? 0 : Math.PI / 2);
  };
  const m = s.f === 1 ? -1 : 1;
  wing(0.15 * m, -1.15, 3.1, 1.0, true);
  wing(-1.05 * m, 0.15, 1.0, 1.6, false);
  for (const y of [0.42, 0.95])
    for (let i = 0; i < 6; i++) {
      const x = (-1.05 + i * 0.47) * m;
      if (Math.abs(x - 0.15 * m) < 0.3) continue;
      win(b, g, [x, y, -0.65], 0.24, 0.26, '+z', P.trim, { mullion: true });
    }
  for (const y of [0.42, 0.95]) for (let i = 0; i < 3; i++) win(b, g, [-0.55 * m, y, -0.35 + i * 0.45], 0.24, 0.26, m > 0 ? '+x' : '-x', P.trim);
  // torre do relógio na entrada
  const ex = 0.15 * m;
  b.box(0.55, 2.0, 0.5, P.wall2, [ex, 1.1, -0.7]);
  b.box(0.6, 0.06, 0.55, P.trim, [ex, 2.08, -0.7]);
  b.cyl(0.0, 0.43, 0.45, P.roof, [ex, 2.33, -0.7], [0, Math.PI / 4, 0], 4);
  b.cyl(0.17, 0.17, 0.03, '#f2f0ea', [ex, 1.82, -0.44], [Math.PI / 2, 0, 0], 14);
  b.box(0.02, 0.12, 0.02, K.dark, [ex, 1.86, -0.42]);
  b.box(0.9, 0.05, 0.5, P.trim, [ex, 0.62, -0.3]);
  for (const dx of [-0.38, 0.38]) b.cyl(0.035, 0.035, 0.52, P.trim, [ex + dx, 0.36, -0.1], undefined, 8);
  door(b, [ex, 0.1, -0.45], 0.3, 0.42, '+z', P.door, P.trim);
  a.box(0.56, 0.1, 0.02, '#ffffff', [ex, 1.3, -0.445]);
  // quadra poliesportiva, ônibus e árvores
  const [qx, qz] = [0.85 * m, 0.55];
  b.box(1.55, 0.02, 1.05, '#3f7a5f', [qx, 0.12, qz]);
  for (const z of [-0.48, 0.48]) b.box(1.45, 0.012, 0.03, '#ffffff', [qx, 0.135, qz + z]);
  b.box(0.03, 0.012, 0.99, '#ffffff', [qx, 0.135, qz]);
  for (const sx of [-1, 1]) {
    b.box(0.04, 0.6, 0.04, K.steel, [qx + sx * 0.8, 0.42, qz]);
    b.box(0.03, 0.22, 0.32, '#f0f0f0', [qx + sx * 0.76, 0.68, qz]);
  }
  const [bx, bz] = [0.65 * m, 1.55];
  b.box(1.1, 0.34, 0.36, '#e2b12e', [bx, 0.38, bz]);
  b.box(1.12, 0.03, 0.38, K.dark, [bx, 0.24, bz]);
  for (let i = 0; i < 6; i++) g.box(0.13, 0.12, 0.02, '#ffffff', [bx - 0.45 + i * 0.17, 0.46, bz + 0.18]);
  for (const x of [-0.35, 0.4]) for (const sz of [-1, 1]) b.cyl(0.08, 0.08, 0.06, K.dark, [bx + x, 0.19, bz + sz * 0.17], [Math.PI / 2, 0, 0], 10);
  for (const [x, z] of [
    [-0.25, 0.35],
    [-0.15, 1.05],
  ] as const)
    tree(b, x * m, z, 1.1, K.leaf, 0.1);
  return 2.6;
}

function schoolModern(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  schoolYard(t, K.concrete);
  // bloco de aulas de três andares com painéis coloridos, biblioteca envidraçada, laboratórios no topo, quadra coberta
  const m = s.f === 1 ? -1 : 1;
  const [w, d, cx, cz] = [2.5, 0.95, -0.45 * m, -1.25];
  const fh = 0.52;
  for (let f = 0; f < 3; f++) {
    const y = 0.11 + f * fh;
    b.box(w + 0.1, 0.05, d + 0.1, P.trim, [cx, y + 0.025, cz]);
    b.box(w, fh - 0.05, d, P.wall, [cx, y + 0.05 + (fh - 0.05) / 2, cz]);
    glassBand(b, g, [cx, y + 0.28, cz + d / 2], w - 0.1, 0.3, '+z', K.glassFrame, 8);
    // painéis coloridos (a cor da nação entra num deles)
    for (let k = 0; k < 4; k++) (k === f ? a : b).box(0.28, 0.32, 0.02, k === f ? '#ffffff' : ['#d9a23a', '#5e9a8a', '#c4654a', '#6b7fb0'][(k + s.p) % 4]!, [cx - w / 2 + 0.3 + k * 0.62, y + 0.28, cz + d / 2 + 0.035]);
  }
  const top = 0.11 + 3 * fh;
  b.box(w + 0.1, 0.06, d + 0.1, P.trim, [cx, top + 0.03, cz]);
  roof(b, s.r, 4, w, d, [cx, top + 0.06, cz], P.roof2, P.trim);
  for (const x of [-0.7, 0.1]) b.box(0.5, 0.26, 0.5, '#d9dcdd', [cx + x, top + 0.2, cz]);
  for (const x of [-0.85, -0.55, 0.0, 0.25]) b.cyl(0.04, 0.04, 0.2, K.steel, [cx + x, top + 0.38, cz - 0.1], undefined, 8);
  // biblioteca: volume baixo envidraçado com laje que avança
  const lx = 1.15 * m;
  b.box(1.1, 0.06, 1.5, K.concreteDark, [lx, 0.14, -0.55]);
  g.box(1.0, 0.6, 1.4, '#ffffff', [lx, 0.47, -0.55]);
  for (let i = 0; i <= 5; i++) b.box(0.02, 0.6, 0.02, K.glassFrame, [lx - 0.5 + i * 0.2, 0.47, 0.16]);
  b.box(1.3, 0.06, 1.7, P.trim, [lx, 0.8, -0.5]);
  for (let i = 0; i < 4; i++) b.box(0.8, 0.3, 0.06, '#7a5a3c', [lx, 0.33, -1.0 + i * 0.3]);
  // quadra coberta com estrutura metálica e arquibancada
  const qx = -0.45 * m;
  b.box(2.2, 0.02, 1.3, '#3f6f8a', [qx, 0.12, 0.85]);
  for (const z of [-0.6, 0.6]) b.box(2.1, 0.012, 0.03, '#ffffff', [qx, 0.135, 0.85 + z]);
  for (const x of [-1.05, 1.05]) for (const z of [0.2, 1.5]) b.box(0.05, 0.9, 0.05, K.steel, [qx + x, 0.55, z]);
  vault(b, qx, 0.95, 0.85, 0.7, 2.3, P.roof2);
  solar(b, lx, 0.83, 0.6, 0.9, 0.5, 0.2);
  for (const z of [0.5, 1.3]) slimTree(b, lx + 0.4 * m, z, 1.0, 0.1);
  flag(b, a, lx - 0.4 * m, 1.55, 1.4);
  return top + 0.55;
}

function schoolAdvanced(t: T, s: ArchStyle): number {
  const { body: b, accent: a, glass: g } = t;
  const P = pal(s);
  schoolYard(t, K.lawn);
  // complexo em degraus com telhados verdes, átrio de vidro, observatório, campo com pista e cobertura solar
  const m = s.f === 1 ? -1 : 1;
  const blocks: [number, number, number, number, number][] = [
    [-0.6 * m, -1.2, 2.3, 1.0, 3],
    [1.15 * m, -0.6, 1.0, 1.9, 2],
  ];
  let top = 0;
  for (const [x, z, w, d, floors] of blocks) {
    for (let f = 0; f < floors; f++) {
      const y = 0.11 + f * 0.5;
      const inset = f * 0.08;
      b.box(w - inset + 0.08, 0.05, d - inset + 0.08, P.trim, [x, y + 0.025, z]);
      b.box(w - inset, 0.45, d - inset, f % 2 ? P.wall2 : P.wall, [x, y + 0.05 + 0.225, z]);
      glassBand(b, g, [x, y + 0.28, z + (d - inset) / 2], w - inset - 0.15, 0.3, '+z', K.glassFrame, Math.round(w * 3));
    }
    const ty = 0.11 + floors * 0.5;
    const wi = w - (floors - 1) * 0.08;
    const di = d - (floors - 1) * 0.08;
    flatRoof(b, wi, di, [x, ty, z], P.trim, s.r !== 1);
    if (s.r !== 2) solar(b, x, ty + 0.06, z - 0.1, wi * 0.6, di * 0.4, 0.22);
    top = Math.max(top, ty + 0.15);
  }
  // átrio de vidro entre os blocos, com a faixa da nação
  g.box(0.7, 1.2, 0.9, '#ffffff', [0.6 * m, 0.71, -1.0]);
  for (let i = 0; i <= 3; i++) b.box(0.02, 1.2, 0.02, K.glassFrame, [0.6 * m - 0.35 + i * 0.233, 0.71, -0.55]);
  b.box(0.76, 0.05, 0.96, P.trim, [0.6 * m, 1.33, -1.0]);
  a.box(0.7, 0.05, 0.012, '#ffffff', [0.6 * m, 1.24, -0.545]);
  // observatório (domo de pesquisa, não religioso: domo metálico com a fenda)
  const ox = -1.4 * m;
  b.box(0.36, 0.2, 0.36, P.trim, [ox, 1.71, -1.5]);
  b.sphere(0.2, '#c9ced3', [ox, 1.83, -1.5], [1, 0.8, 1], 10);
  b.box(0.06, 0.16, 0.36, K.dark, [ox, 1.9, -1.5]);
  // campo com pista de corrida e cobertura solar do estacionamento
  b.box(2.2, 0.02, 1.3, K.lawnDark, [-0.45 * m, 0.12, 0.85]);
  b.box(2.4, 0.015, 0.08, '#b5523a', [-0.45 * m, 0.125, 0.15]);
  b.box(2.4, 0.015, 0.08, '#b5523a', [-0.45 * m, 0.125, 1.55]);
  for (const sx of [-1, 1]) b.box(0.08, 0.015, 1.48, '#b5523a', [-0.45 * m + sx * 1.16, 0.125, 0.85]);
  for (const sx of [-1, 1]) {
    b.box(0.03, 0.22, 0.4, '#f0f0f0', [-0.45 * m + sx * 0.98, 0.24, 0.85]);
  }
  const px = 1.2 * m;
  for (let i = 0; i < 2; i++) {
    b.box(0.04, 0.5, 0.04, K.steel, [px, 0.36, 0.7 + i * 0.75]);
    solar(b, px, 0.55, 0.7 + i * 0.75, 0.8, 0.55, 0.12);
    car(b, g, px, 0.7 + i * 0.75, CAR_COLORS[(i + s.p) % CAR_COLORS.length]!, Math.PI / 2, 0.11);
  }
  for (const z of [0.25, 1.5]) slimTree(b, -1.65 * m, z, 1.0, 0.1);
  return Math.max(top, 2.05);
}

const SCHOOL = [schoolBasic, schoolIntermediate, schoolDeveloped, schoolModern, schoolAdvanced];

// ------------------------------------------------------------------ catálogo

const BUILDERS: Partial<Record<BuildingType, ((t: T, s: ArchStyle) => number)[]>> = {
  house: HOUSE,
  residential: RESIDENTIAL,
  farm: FARM,
  school: SCHOOL,
};

/** Modelo do estágio e estilo (sem cache: `buildingModel` guarda o resultado). */
export function archModel(type: BuildingType, stage: number, style: ArchStyle): Built | null {
  const list = BUILDERS[type];
  if (!list) return null;
  const st = Math.max(1, Math.min(5, Math.round(stage)));
  const t = layers();
  const height = list[st - 1]!(t, style);
  return { base: t.build(), height };
}

/** Prédio de apartamentos de lote (nível 2 do zoneamento) nos estágios 4 e 5: faixas de vidro, lajes salientes, terraço. */
export function archLotApartment(stage: number, variant: number): ModelLayers {
  const t = layers();
  const { body: b, accent: a, glass: g } = t;
  const P = ARCH_PALETTES[(variant + 2) % 4]!;
  b.box(1.96, 0.04, 1.96, K.paving, [0, 0.02, 0]);
  const floors = stage >= 5 ? 6 : 5;
  const [w, d, cz] = [1.4, 1.2, -0.2];
  const fh = 0.42;
  b.box(w, 0.42, d, K.concreteDark, [0, 0.25, cz]);
  glassBand(b, g, [0, 0.25, cz + d / 2], w - 0.2, 0.34, '+z', K.glassFrame, 5);
  for (let f = 0; f < floors - 1; f++) {
    const y = 0.46 + f * fh;
    b.box(w + 0.14, 0.04, d + 0.16, P.trim, [0, y + 0.02, cz + 0.04]);
    b.box(w, fh - 0.04, d, f % 2 && stage >= 5 ? P.wall2 : P.wall, [0, y + 0.04 + (fh - 0.04) / 2, cz]);
    glassBand(b, g, [0, y + 0.22, cz + d / 2], w - 0.1, 0.26, '+z', K.glassFrame, 5);
    glassBand(b, g, [w / 2, y + 0.22, cz], d - 0.2, 0.26, '+x', K.glassFrame, 3);
    glassBand(b, g, [-w / 2, y + 0.22, cz], d - 0.2, 0.26, '-x', K.glassFrame, 3);
    if (stage >= 5) b.box(w - 0.1, 0.05, 0.06, K.hedge, [0, y + 0.06, cz + d / 2 + 0.11]);
  }
  const top = 0.46 + (floors - 1) * fh;
  flatRoof(b, w, d, [0, top, cz], P.trim, stage >= 5);
  if (stage < 5 || variant % 2) solar(b, 0.1, top + 0.08, cz - 0.1, w * 0.6, d * 0.4, 0.25);
  a.box(w * 0.7, 0.035, 0.012, '#ffffff', [0, 0.44, cz + d / 2 + 0.09]);
  for (const x of [-0.6, 0.6]) slimTree(b, x, 0.75, 0.75, 0.04);
  b.box(0.6, 0.012, 0.4, K.concrete, [0, 0.045, 0.7]);
  return t.build();
}

/** Casa de lote residencial do zoneamento nos estágios 1, 4 e 5 (o mesmo desenho da casa, no chão do lote). */
export function archLotHouse(stage: number, variant: number): ModelLayers {
  const t = layers();
  const st = Math.max(1, Math.min(5, Math.round(stage)));
  HOUSE[st - 1]!(t, { f: variant % 3, r: variant % 3, p: (variant + 1) % 4 });
  return t.build();
}

/**
 * Fundo do lote fundo (a célula de trás, z de -1 a -3) nos estágios 1, 4 e 5. No 1, quintal de terra com puxadinho,
 * varal e horta; no 4, gramado com deque, churrasqueira e cerca viva; no 5, piscina, pergolado e luzes de jardim.
 * Prédio (nível 2) ganha estacionamento arborizado e, no 5, quadra e parquinho.
 */
export function archLotBack(stage: number, variant: number, level: number): ModelLayers {
  const t = layers();
  const { body: b, accent: a, glass: g } = t;
  const v = ((variant % 4) + 4) % 4;
  const P = ARCH_PALETTES[(v + 1) % 4]!;
  if (stage <= 1) {
    b.box(1.96, 0.04, 1.96, mix(K.lawn, K.dirt, 0.65), [0, 0.02, -2]);
    // puxadinho de madeira com telha gasta
    b.box(0.6, 0.42, 0.5, mix(P.wood, '#b9a78a', 0.3), [-0.45, 0.25, -1.45]);
    shedRoofLot(b, 0.7, 0.6, mix(P.roof, '#8a7c6a', 0.45), [-0.45, 0.46, -1.45]);
    door(b, [-0.45, 0.04, -1.195], 0.16, 0.3, '+z', mix(P.door, '#7b6a55', 0.3), K.dark);
    clothesline(b, a, 0.35, -1.5, 0.6);
    garden(b, 0.3, -2.35, 0.7, 0.45);
    fence(b, 'rail', [-0.95, -2.95], [0.95, -2.95], mix(P.wood, '#9b8a70', 0.4));
    tree(b, -0.6, -2.5, 0.85);
    b.box(0.16, 0.2, 0.16, K.rust, [0.75, 0.12, -1.25]);
    return t.build();
  }
  b.box(1.96, 0.04, 1.96, K.lawn, [0, 0.02, -2]);
  if (level >= 2) {
    // estacionamento arborizado do prédio
    b.box(1.7, 0.012, 1.0, K.asphalt, [0, 0.046, -1.7]);
    for (let k = 0; k < 4; k++) b.box(0.015, 0.014, 0.36, '#e6e3da', [-0.75 + k * 0.5, 0.054, -1.55]);
    for (let k = 0; k < 3; k++) car(b, g, -0.5 + k * 0.5, -1.55, CAR_COLORS[(v + k) % CAR_COLORS.length]!, Math.PI / 2);
    for (const x of [-0.8, 0, 0.8]) slimTree(b, x, -2.3, 0.9);
    if (stage >= 5) {
      b.box(0.9, 0.02, 0.55, '#4f8a5b', [-0.4, 0.045, -2.65]);
      for (const x of [-0.82, 0.02]) b.box(0.02, 0.22, 0.02, K.white, [x, 0.15, -2.65]);
      b.box(0.5, 0.03, 0.4, '#d8c49a', [0.55, 0.04, -2.65]);
      b.box(0.04, 0.22, 0.04, '#c9493a', [0.45, 0.15, -2.65]);
      b.box(0.3, 0.02, 0.06, '#e0b43c', [0.6, 0.24, -2.65]);
      for (const x of [-0.9, 0.9]) gardenLamp(b, g, x, -2.0, 0.34);
    } else {
      bush(b, -0.6, -2.7, 0.12);
      bush(b, 0.55, -2.7, 0.1);
    }
    hedge(b, [-0.97, -2.96], [0.97, -2.96], 0.18);
    return t.build();
  }
  // casa moderna (4) e avançada (5): deque, churrasqueira, cerca viva; piscina e pergolado no 5
  b.box(0.9, 0.04, 0.5, P.wood, [-0.3, 0.06, -1.35]);
  b.box(0.2, 0.22, 0.16, P.plinth, [0.55, 0.15, -1.3]);
  b.box(0.06, 0.14, 0.06, K.dark, [0.55, 0.32, -1.3]);
  if (stage >= 5) {
    pool(b, -0.15, -2.15, 1.0, 0.55);
    pergola(b, -0.3, -1.35, 0.85, 0.48, 0.34, P.wood, 0.08);
    for (const x of [-0.85, 0.85]) gardenLamp(b, g, x, -2.6, 0.3);
    for (let k = 0; k < 3; k++) b.box(0.12, 0.03, 0.26, K.white, [0.6, 0.06, -1.95 - k * 0.2]);
    slimTree(b, 0.75, -2.7, 0.9);
  } else {
    garden(b, 0.4, -2.3, 0.6, 0.45);
    tree(b, -0.55, -2.4, 0.95);
    bush(b, 0.75, -1.8, 0.1);
  }
  hedge(b, [-0.97, -2.96], [0.97, -2.96], 0.2);
  hedge(b, [-0.97, -1.05], [-0.97, -2.96], 0.2);
  hedge(b, [0.97, -1.05], [0.97, -2.96], 0.2);
  return t.build();
}

function shedRoofLot(b: PartBuilder, w: number, d: number, color: string, at: [number, number, number]): void {
  b.box(w, 0.04, d, color, [at[0], at[1] + 0.03, at[2]], [0.12, 0, 0]);
}

// ------------------------------------------------------------------ Deserto: a casa da tradição, com o conforto do estágio

/**
 * No mapa Deserto as casas, os residenciais, as fazendas e as escolas seguem a tradição da nação (`desertStyle.ts`) em
 * todos os estágios: o desenho não muda nem se mistura. O estágio aparece no acabamento e no telhado plano, com peças
 * de uso, sem enfeite: no 1 a caiação gasta pela poeira; a partir do 3, caixa-d'água e antena; do 4, aquecedor solar
 * e condensador do ar; no 5, placas solares e floreiras de terraço.
 */
export function desertArchExtras(base: ModelLayers, half: number, stage: number, seed: number): ModelLayers | null {
  if (stage === 2) return null;
  const t = layers();
  const { body: b, glass: g } = t;
  // pontos de telhado plano, do mais alto para o mais baixo
  const spots: [number, number, number][] = [];
  const n = 7;
  // casa de telhado inclinado (tajique) não tem laje: as peças vão para o pátio, no chão livre
  const scan = (roof: boolean) => {
    for (let i = 0; i < n; i++)
      for (let k = 0; k < n; k++) {
        const x = (-0.75 + (1.5 * i) / (n - 1)) * half;
        const z = (-0.75 + (1.5 * k) / (n - 1)) * half;
        const c = surfaceAt(base.body, x, z);
        if (!c || c.ny < 0.97 || (roof ? c.y < 0.45 : c.y > 0.2)) continue;
        // plano o bastante em volta (não é aresta nem ameia; no pátio, longe de parede e de árvore)
        const r = roof ? 0.12 : 0.22;
        const near = [surfaceAt(base.body, x + r, z), surfaceAt(base.body, x - r, z), surfaceAt(base.body, x, z + r), surfaceAt(base.body, x, z - r)];
        if (near.some((p) => !p || Math.abs(p.y - c.y) > 0.02)) continue;
        spots.push([x, c.y, z]);
      }
  };
  scan(true);
  if (spots.length < 3) scan(false);
  spots.sort((a, c) => c[1] - a[1] || ((a[0] * 7 + a[2] * 13 + seed) % 3) - ((c[0] * 7 + c[2] * 13 + seed) % 3));
  const used: [number, number][] = [];
  const take = (gap: number): [number, number, number] | null => {
    for (const s of spots) if (used.every(([x, z]) => Math.hypot(x - s[0], z - s[2]) > gap)) {
      used.push([s[0], s[2]]);
      return s;
    }
    return null;
  };
  if (stage >= 3) {
    const w = take(0.3);
    if (w) waterTank(b, w[0], w[1], w[2], 0.1, '#d9dcdd');
    const d = take(0.25);
    if (d) {
      b.box(0.02, 0.16, 0.02, K.dark, [d[0], d[1] + 0.08, d[2]]);
      b.sphere(0.07, '#e3e5e6', [d[0], d[1] + 0.19, d[2]], [1, 1, 0.35], 8);
    }
  }
  if (stage >= 4) {
    const s = take(0.3);
    if (s) {
      solar(b, s[0], s[1], s[2], 0.28, 0.22, 0.4);
      b.cyl(0.04, 0.04, 0.26, '#d9dcdd', [s[0], s[1] + 0.2, s[2] - 0.14], [0, 0, Math.PI / 2], 8);
    }
    const ac = take(0.22);
    if (ac) acUnit(b, ac[0], ac[1], ac[2]);
  }
  if (stage >= 5) {
    for (let i = 0; i < 2; i++) {
      const s = take(0.35);
      if (s) solar(b, s[0], s[1], s[2], 0.34, 0.26, 0.3);
    }
    for (let i = 0; i < 2; i++) {
      const p = take(0.2);
      if (p) {
        b.box(0.2, 0.08, 0.08, '#b9a98a', [p[0], p[1] + 0.04, p[2]]);
        bush(b, p[0], p[2], 0.06, K.leaf2, p[1] + 0.06);
      }
    }
    const l = take(0.2);
    if (l) gardenLamp(b, g, l[0], l[2], 0.12);
  }
  return t.build();
}

/** Altura e inclinação (normal y) da superfície mais alta do modelo no ponto (x, z), ou null fora dele. */
export function surfaceAt(geo: import('three').BufferGeometry, x: number, z: number): { y: number; ny: number } | null {
  const p = geo.getAttribute('position');
  if (!p) return null;
  let best: { y: number; ny: number } | null = null;
  for (let i = 0; i + 2 < p.count; i += 3) {
    const ax = p.getX(i);
    const az = p.getZ(i);
    const bx = p.getX(i + 1);
    const bz = p.getZ(i + 1);
    const cx = p.getX(i + 2);
    const cz = p.getZ(i + 2);
    if (x < Math.min(ax, bx, cx) || x > Math.max(ax, bx, cx) || z < Math.min(az, bz, cz) || z > Math.max(az, bz, cz)) continue;
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 1e-9) continue;
    const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det;
    const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
    const l3 = 1 - l1 - l2;
    if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
    const y = l1 * p.getY(i) + l2 * p.getY(i + 1) + l3 * p.getY(i + 2);
    if (best && y <= best.y) continue;
    // normal da face
    const ux = bx - ax;
    const uy = p.getY(i + 1) - p.getY(i);
    const uz = bz - az;
    const vx = cx - ax;
    const vy = p.getY(i + 2) - p.getY(i);
    const vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    best = { y, ny: Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1) };
  }
  return best;
}

/** Cópia da geometria com as cores puxadas para a poeira (estágio 1 no Deserto). */
export function dusty(geo: import('three').BufferGeometry, amount = 0.22): import('three').BufferGeometry {
  const out = geo.clone();
  const c = out.getAttribute('color');
  if (!c) return out;
  const dust = [0.69, 0.6, 0.46];
  for (let i = 0; i < c.count; i++) {
    c.setXYZ(i, c.getX(i) + (dust[0]! - c.getX(i)) * amount, c.getY(i) + (dust[1]! - c.getY(i)) * amount, c.getZ(i) + (dust[2]! - c.getZ(i)) * amount);
  }
  c.needsUpdate = true;
  return out;
}
