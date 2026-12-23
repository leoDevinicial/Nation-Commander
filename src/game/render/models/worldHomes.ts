import type { ArchStyle } from '../../../../shared/sim/architecture.ts';
import { K, bush, clothesline, fence, hedge, hipRoof, tree } from './archKit.ts';
import { IRON, STONE, balcony, block, chimney, dark, disc, light, opening, put, type Pal, type Row, type T, type Wall } from './epochHomeKit.ts';
import type { PartBuilder } from './kit.ts';

/**
 * Moradias da Grande Guerra fora da Europa (23/12, pedido do responsável: "não pode ficar exagerado, não pode ter
 * estereótipos, respeito total às culturas"; fontes em `docs/ARQUITETURA_EPOCA.md`). São as casas comuns em que as
 * pessoas moravam por volta de 1914, no mesmo grau de detalhe das europeias:
 * - `japan`: casa de campo de telhado de palha com varanda; na cidade, a machiya de treliça de madeira e telha cinza;
 * - `china`: casa de tijolo de três vãos; na cidade, casa de pátio e as vilas de sobrados com portal de pedra (lilong);
 * - `siam`: casa de madeira sobre estacas; na cidade, sobrado de comércio de alvenaria com janelas em arco;
 * - `ottoman`: térreo de pedra e andar de cima avançado; na cidade, casa de tábuas com sacada fechada e beiral largo;
 * - `brazil`: casa caiada com varanda e telha de barro; na cidade, casa de porão alto com platibanda.
 * De fora, de propósito: templo, santuário, mesquita e igreja, telhado de ponta virada, dragão, lanterna, portal
 * torii, letreiro ou qualquer escrita. Nada aqui é monumento. A folha da porta leva a cor da nação, como nas outras.
 */
export type WorldStyle = 'japan' | 'china' | 'siam' | 'ottoman' | 'brazil';
export const WORLD_STYLES: readonly WorldStyle[] = ['japan', 'china', 'siam', 'ottoman', 'brazil'];
export const isWorldStyle = (s: string): s is WorldStyle => (WORLD_STYLES as readonly string[]).includes(s);

/** Mesma ordem do cartão Arquitetura (areia, terra, claro, grafite) e o mesmo tom envelhecido da Europa. */
export const WORLD_PAL: Record<WorldStyle, readonly Pal[]> = {
  japan: [
    { wall: '#c9b48a', trim: '#6b5039', roof: '#62635f', base: '#7d6448' },
    { wall: '#b39267', trim: '#5c432f', roof: '#5b5a55', base: '#6a4f38' },
    { wall: '#d6caae', trim: '#705640', roof: '#6b6c68', base: '#86705a' },
    { wall: '#a59377', trim: '#4b382a', roof: '#535450', base: '#54402f' },
  ],
  china: [
    { wall: '#9c8d73', trim: '#c2b392', roof: '#64645c', base: '#7f7461' },
    { wall: '#93614a', trim: '#c0ae8b', roof: '#5f5d56', base: '#77604f' },
    { wall: '#aea187', trim: '#cbbd9d', roof: '#6d6d65', base: '#8c826e' },
    { wall: '#82776a', trim: '#b3a484', roof: '#55554f', base: '#6a6156' },
  ],
  siam: [
    { wall: '#cfae72', trim: '#d6c59f', roof: '#8d5d47', base: '#968360' },
    { wall: '#b98a5f', trim: '#cdb792', roof: '#84543f', base: '#856c50' },
    { wall: '#d8c8a2', trim: '#cbb78f', roof: '#93674f', base: '#9d8f71' },
    { wall: '#a8977a', trim: '#c4b28e', roof: '#745143', base: '#7c6f59' },
  ],
  ottoman: [
    { wall: '#a07a4c', trim: '#c2a576', roof: '#92604a', base: STONE },
    { wall: '#7f553a', trim: '#a98a62', roof: '#875642', base: '#8a7d68' },
    { wall: '#c6b48c', trim: '#8f7550', roof: '#966650', base: '#a0947c' },
    { wall: '#6d5a48', trim: '#99825f', roof: '#7b5444', base: '#776d5e' },
  ],
  brazil: [
    { wall: '#d2b47c', trim: '#ddcfab', roof: '#95624a', base: '#96805e' },
    { wall: '#c08e6a', trim: '#d6c4a0', roof: '#8c5943', base: '#86684f' },
    { wall: '#ddd0b0', trim: '#c6b48f', roof: '#9a6b53', base: '#a39678' },
    { wall: '#a9a489', trim: '#d0c3a2', roof: '#815746', base: '#7d7862' },
  ],
};

const THATCH = '#8f7c55';
const TEAK = '#7d583b';
const WOOD = '#6a4d37';
const PAINTED = '#647c80';

type Built = { top: number };

/** Treliça: vidro ao fundo e varas de madeira em pé, com a moldura. */
function lattice(t: T, w: Wall, u: number, y: number, ww: number, h: number, color: string, step = 0.055): void {
  put(t.glass, w, u, y, 0.02, ww, h, 0.02, '#ffffff');
  for (const s of [-1, 1]) put(t.body, w, u, y + (s * h) / 2, 0.03, ww + 0.05, 0.03, 0.04, dark(color, 0.12));
  const n = Math.max(2, Math.round(ww / step));
  for (let i = 0; i <= n; i++) put(t.body, w, u - ww / 2 + (i * ww) / n, y, 0.036, 0.018, h, 0.018, color);
}

/** Telhadinho de uma água encostado na fachada. */
function lean(b: PartBuilder, w: Wall, u: number, y: number, len: number, out: number, color: string): void {
  b.box(len, 0.035, out * 1.1, color, [w.x + u, y, w.z + out / 2 - 0.01], [0.38, 0, 0]);
}

/** Porta de folha lisa na cor da nação, com moldura e soleira. */
function leaf(t: T, w: Wall, u: number, h: number, frame: string, y0 = 0.05, ww = 0.17): void {
  put(t.body, w, u, y0 + h / 2 + 0.02, 0.012, ww + 0.07, h + 0.04, 0.04, frame);
  put(t.accent, w, u, y0 + h / 2, 0.032, ww, h, 0.03, '#ffffff');
}

/** Tábuas deitadas: só as sombras das juntas. */
function boards(b: PartBuilder, w: Wall, len: number, y0: number, y1: number, color: string, step = 0.1): void {
  for (let y = y0 + step; y < y1 - 0.02; y += step) put(b, w, 0, y, 0.002, len, 0.014, 0.008, dark(color, 0.24));
}

function sides(x: number, z: number, w: number): Wall[] {
  return [
    { x: x + w / 2, z, face: '+x' },
    { x: x - w / 2, z, face: '-x' },
  ];
}

/** Peça inclinada no plano da lateral, de [y, z] a [y, z]. */
function brace(b: PartBuilder, x: number, a: [number, number], c: [number, number], th: number, color: string): void {
  const [dy, dz] = [c[0] - a[0], c[1] - a[1]];
  b.box(th, th, Math.hypot(dy, dz), color, [x, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2], [-Math.atan2(dy, dz), 0, 0]);
}

/** Escada reta de madeira ou pedra subindo para a casa (de +z para −z). */
function steps(b: PartBuilder, x: number, z: number, h: number, w: number, color: string, n = 4): void {
  for (let i = 0; i < n; i++) b.box(w, 0.03, 0.09, color, [x, 0.05 + (h * (i + 1)) / (n + 1), z - i * 0.075]);
  for (const s of [-1, 1]) brace(b, x + (s * w) / 2, [0.05, z + 0.06], [0.05 + h, z - n * 0.075], 0.03, dark(color, 0.15));
}

// ------------------------------------------------------------------ casa do campo (estágio 1)

export function worldCottage(t: T, r: WorldStyle, P: Pal, s: ArchStyle, x: number): Built {
  const { body: b } = t;
  const z = -0.2;
  const base = { x, z, floors: 1, fh: 0.5, bays: 3, sideBays: 1, doorBay: 1, winW: 0.16, winH: 0.2 };
  if (r === 'japan') {
    // paredes de barro entre pilares, varanda de tábuas; palha em quatro águas ou telha em duas
    const tiled = s.r === 1;
    const [w, d] = [1.2, 0.72];
    const k = block(t, { ...base, w, d, bays: 0, fh: 0.42, door: null, p: P, roof: tiled ? 'gable' : 'hip', pitch: tiled ? 0.34 : 0.02, hoods: ['none'], eave: 0.12 });
    if (!tiled) {
      // palha grossa: beirada, águas altas e a cumeeira amarrada
      b.box(w + 0.26, 0.09, d + 0.26, dark(THATCH, 0.2), [x, k.eave + 0.02, z]);
      hipRoof(b, w + 0.26, d + 0.26, 0.56, THATCH, [x, k.eave + 0.06, z]);
      b.box(w * 0.46, 0.06, 0.13, dark(THATCH, 0.32), [x, k.eave + 0.62, z]);
      for (const q of [-0.18, 0, 0.18]) b.box(0.04, 0.09, 0.17, WOOD, [x + q, k.eave + 0.62, z]);
    }
    for (const q of [-0.5, -0.17, 0.17, 0.5]) put(b, k.front, q * (w - 0.04), 0.26, 0.012, 0.045, 0.42, 0.03, P.trim);
    for (const q of [-1, 1]) lattice(t, k.front, q * 0.39, 0.27, 0.32, 0.24, P.trim, 0.07);
    leaf(t, k.front, 0, 0.31, P.trim, 0.05, 0.22);
    b.box(w, 0.035, 0.17, light(P.trim, 0.2), [x, 0.12, z + d / 2 + 0.08]);
    for (const q of [-0.55, -0.2, 0.2, 0.55]) b.box(0.03, 0.4, 0.03, P.trim, [x + q, 0.25, z + d / 2 + 0.15]);
    for (const w0 of sides(x, z, w)) for (const q of [-0.3, 0, 0.3]) put(b, w0, q, 0.26, 0.012, 0.04, 0.42, 0.03, P.trim);
    return { top: k.eave + (tiled ? 0.36 : 0.66) };
  }
  if (r === 'china') {
    // três vãos de tijolo, empena reta sem beiral e janelas largas de treliça; uma ala baixa ao lado
    const k = block(t, { ...base, x: x - 0.06, w: 1.26, d: 0.68, bays: 0, door: null, p: P, roof: 'gable', pitch: s.r === 1 ? 0.2 : 0.36, hoods: ['none'], eave: 0.05 });
    for (const q of [-1, 1]) {
      put(b, k.front, q * 0.4, 0.34, 0.012, 0.36, 0.29, 0.03, P.trim);
      lattice(t, k.front, q * 0.4, 0.35, 0.3, 0.23, WOOD, 0.075);
    }
    leaf(t, k.front, 0, 0.36, WOOD, 0.05, 0.2);
    put(b, k.front, 0, k.eave - 0.05, 0.02, 1.26, 0.04, 0.05, WOOD);
    b.box(0.5, 0.02, 0.16, STONE, [x - 0.06, 0.06, z + 0.42]);
    block(t, { ...base, x: x + 0.66, z: 0.2, w: 0.34, d: 0.46, fh: 0.38, bays: 1, door: 'plain', doorBay: 0, p: P, roof: 'gable', pitch: 0.16, hoods: ['none'], back: false, blind: 'x', eave: 0.04 });
    chimney(b, x - 0.5, k.top - 0.1, z - 0.12, 0.2, 1, P.base);
    return { top: k.top };
  }
  if (r === 'siam') {
    // madeira sobre estacas, com o vão livre embaixo, terraço na frente e o beiral comprido
    const y = 0.42;
    const p: Pal = { ...P, wall: light(TEAK, 0.04 + (s.p % 4) * 0.05), trim: '#a88760', base: dark(TEAK, 0.25), roof: s.p === 2 ? THATCH : P.roof };
    const [w, d] = [1.14, 0.64];
    const k = block(t, { ...base, y, z: -0.28, w, d, fh: 0.4, p, roof: s.r === 1 ? 'hip' : 'gable', pitch: s.r === 1 ? 0.4 : 0.52, hoods: ['shutter'], extra: dark(TEAK, 0.15), door: null, eave: 0.13, winH: 0.19 });
    leaf(t, k.front, 0, 0.3, p.trim, y + 0.02);
    for (const w0 of [k.front, { x, z: -0.28 - d / 2, face: '-z' as const }]) for (let i = 0; i <= 6; i++) put(b, w0, -w / 2 + 0.02 + (i * (w - 0.04)) / 6, y + 0.23, 0.004, 0.02, 0.34, 0.012, dark(p.wall, 0.2));
    b.box(w, 0.035, 0.4, '#947148', [x, y + 0.01, 0.24]);
    for (const px of [-0.52, 0, 0.52]) {
      for (const pz of [-0.55, -0.02]) b.cyl(0.028, 0.034, y, dark(TEAK, 0.2), [x + px, y / 2 + 0.02, pz], undefined, 6);
      b.cyl(0.022, 0.028, y + 0.16, dark(TEAK, 0.2), [x + px, (y + 0.16) / 2 + 0.02, 0.42], undefined, 6);
    }
    for (const q of [-0.36, 0.36]) b.box(0.34, 0.022, 0.022, '#947148', [x + q, y + 0.15, 0.42]);
    steps(b, x, 0.74, y - 0.02, 0.24, '#947148');
    // potes de barro para a água da chuva
    for (const q of [0, 1]) b.cyl(0.05, 0.065, 0.14, '#7a5238', [x - 0.68, 0.12, -0.2 + q * 0.17], undefined, 8);
    return { top: k.top };
  }
  if (r === 'ottoman') {
    // térreo de pedra quase cego e o andar de morar avançado, rebocado, com janelas altas em fila
    const [w, d] = [1.06, 0.7];
    block(t, { ...base, w, d, fh: 0.38, p: { ...P, wall: STONE, base: dark(STONE, 0.12), trim: '#7a6248' }, roof: 'flat', pitch: 0, hoods: ['none'], winW: 0.1, winH: 0.12, door: 'plain' });
    const p: Pal = { ...P, wall: light(P.wall, 0.34), trim: WOOD, base: WOOD };
    const k = block(t, { ...base, y: 0.44, z: z + 0.03, w: w + 0.14, d: d + 0.16, fh: 0.46, bays: 5, sideBays: 3, winW: 0.11, winH: 0.24, p, roof: s.r === 1 ? 'gable' : 'hip', pitch: 0.24, hoods: ['none'], door: null, eave: 0.15 });
    for (const q of [-1, 1]) put(b, k.front, q * (w / 2 + 0.045), 0.67, 0.012, 0.045, 0.44, 0.03, WOOD);
    for (const q of [-0.42, 0, 0.42]) brace(b, x + q, [0.28, z + d / 2], [0.44, z + d / 2 + 0.1], 0.03, WOOD);
    chimney(b, x + 0.32, k.top - 0.16, z - 0.12, 0.26, 1, STONE);
    return { top: k.top };
  }
  // Brasil: caiada, barrado pintado, folhas de madeira e a varanda de esteios sob a mesma água do telhado
  const p: Pal = { ...P, wall: light(P.wall, 0.4), base: s.p % 2 ? '#a07a58' : PAINTED };
  const k = block(t, { ...base, z: -0.32, w: 1.3, d: 0.68, fh: 0.46, p, roof: s.r === 1 ? 'hip' : 'gable', pitch: 0.28, hoods: ['shutter'], extra: PAINTED, door: 'plain', eave: 0.09 });
  b.box(1.36, 0.035, 0.46, p.roof, [x, 0.45, 0.21], [0.2, 0, 0]);
  b.box(1.3, 0.05, 0.36, '#a8987a', [x, 0.055, 0.2]);
  for (const q of [-0.6, -0.2, 0.2, 0.6]) b.box(0.035, 0.36, 0.035, WOOD, [x + q, 0.23, 0.36]);
  for (const q of [-0.4, 0.4]) b.box(0.36, 0.022, 0.022, WOOD, [x + q, 0.2, 0.36]);
  return { top: k.top };
}

// ------------------------------------------------------------------ fachadas da cidade

export function worldRow(t: T, r: WorldStyle, P: Pal, o: Row): number {
  const { body: b } = t;
  const n = (k: number) => Math.max(1, Math.round(o.w / k));
  const common = { x: o.x, z: o.z, w: o.w, d: o.d, floors: o.floors, blind: o.open ? ('none' as const) : ('x' as const), sideBays: Math.max(1, Math.round(o.d / 0.5)) };
  const units = n(0.98);
  const uw = o.w / units;
  const mid = (i: number) => -o.w / 2 + (i + 0.5) * uw;
  if (r === 'japan') {
    // machiya: treliça embaixo, telhadinho corrido e o andar de cima baixo com janela gradeada; cumeeira ao longo da rua
    const fh = 0.42;
    const k = block(t, { ...common, fh, bays: 0, rearBays: units * 2, p: P, roof: o.s.r === 1 && o.open ? 'hip' : 'gable', pitch: 0.3, hoods: ['none'], door: null, winW: 0.2, winH: 0.18, eave: 0.12 });
    put(b, k.front, 0, 0.05 + fh / 2, 0.01, o.w, fh, 0.03, P.trim);
    for (let i = 0; i < units; i++) {
      const u = mid(i);
      const f: Wall = { ...k.front, z: k.front.z + 0.02 };
      lattice(t, f, u - uw * 0.16, 0.24, uw * 0.54, 0.24, light(P.trim, 0.14));
      leaf(t, f, u + uw * 0.31, 0.31, dark(P.trim, 0.1), 0.05, uw * 0.2);
      for (let q = 1; q < o.floors; q++) {
        const y = 0.05 + q * fh + 0.23;
        if (o.s.f === 1 || o.fine) {
          lattice(t, k.front, u, y, uw * 0.66, 0.18, P.trim);
          if (o.s.f === 1) put(b, k.front, u, y - 0.09, 0.09, uw * 0.74, 0.02, 0.12, P.trim);
        } else for (const e of [-0.22, 0.22]) lattice(t, k.front, u + e * uw, y, uw * 0.26, 0.15, P.trim);
      }
      for (const e of [-1, 1]) put(b, k.front, u + (e * (uw - 0.05)) / 2, 0.05 + (k.eave - 0.05) / 2, 0.02, 0.045, k.eave - 0.05, 0.04, dark(P.trim, 0.1));
    }
    for (let q = 1; q < o.floors; q++) lean(b, k.front, 0, 0.05 + q * fh + 0.03, o.w + (o.open ? 0.1 : 0), 0.24, P.roof);
    return k.top + 0.05;
  }
  if (r === 'china') {
    // lilong: muro alto com portal de pedra na frente, pátio estreito e o sobrado atrás; faixas de tijolo claro
    const yardD = 0.26;
    const wallH = 0.64;
    const bays = Math.max(2, n(0.4));
    const k = block(t, { ...common, z: o.z - yardD / 2, d: o.d - yardD, fh: 0.46, p: P, roof: 'gable', pitch: o.s.r === 1 ? 0.22 : 0.34, bays, hoods: ['none'], door: null, winW: 0.17, winH: 0.26, bands: true, eave: 0.06 });
    const zf = o.z + o.d / 2 - 0.03;
    b.box(o.w, wallH, 0.06, P.wall, [o.x, 0.05 + wallH / 2, zf]);
    b.box(o.w + 0.01, 0.035, 0.09, P.trim, [o.x, 0.05 + wallH, zf]);
    const f: Wall = { x: o.x, z: zf + 0.03, face: '+z' };
    put(b, f, 0, 0.5, 0.004, o.w, 0.03, 0.012, light(P.trim, 0.05));
    for (let i = 0; i < units; i++) {
      const u = mid(i);
      for (const e of [-1, 1]) put(b, f, u + e * 0.15, 0.27, 0.02, 0.07, 0.44, 0.05, light(P.trim, 0.12));
      put(b, f, u, 0.52, 0.022, 0.42, 0.07, 0.06, light(P.trim, 0.12));
      if (o.fine) disc(b, f, u, 0.555, 0.02, 0.14, 0.05, light(P.trim, 0.12));
      put(b, f, u, 0.27, 0.004, 0.24, 0.42, 0.012, '#2f2822');
      put(t.accent, f, u, 0.265, 0.012, 0.2, 0.41, 0.03, '#ffffff');
    }
    // empenas dos vizinhos: o muro divisório passa um pouco do telhado
    for (let i = 0; i <= units; i++) b.box(0.05, wallH, yardD, dark(P.wall, 0.08), [o.x - o.w / 2 + 0.025 + (i * (o.w - 0.05)) / units, 0.05 + wallH / 2, zf - yardD / 2]);
    if (o.s.f === 1) balcony(b, k.front, 0, 0.05 + 0.46 + 0.05, o.w * 0.6, 0.12, P.trim);
    return k.top + 0.05;
  }
  if (r === 'siam') {
    // sobrado de comércio: portas de tábua em toda a frente e janelas em arco com folhas de madeira
    const fh = 0.46;
    const bays = Math.max(2, n(0.46));
    const k = block(t, { ...common, fh, p: P, roof: o.s.r === 1 ? 'hip' : 'gable', pitch: 0.32, bays, hoods: ['none', 'arch'], door: 'shop', winW: 0.16, winH: 0.22, bands: true, eave: 0.09 });
    // a porta de tábuas cobre a vitrine europeia do `block`
    put(b, k.front, 0, 0.25, 0.06, o.w - 0.06, 0.42, 0.06, TEAK);
    const m = Math.round(o.w / 0.11);
    for (let i = 1; i < m; i++) put(b, k.front, -o.w / 2 + (i * o.w) / m, 0.25, 0.095, 0.012, 0.38, 0.008, dark(TEAK, 0.35));
    for (let i = 0; i < units; i++) put(t.accent, k.front, mid(i) + uw * 0.18, 0.23, 0.095, 0.18, 0.34, 0.02, '#ffffff');
    lean(b, k.front, 0, 0.05 + fh + 0.02, o.w, 0.26, P.roof);
    for (let i = 0; i <= units * 2; i++) put(b, k.front, -o.w / 2 + 0.035 + (i * (o.w - 0.07)) / (units * 2), 0.05 + fh + (k.eave - 0.05 - fh) / 2, 0.018, 0.06, k.eave - 0.05 - fh, 0.04, P.trim);
    if (o.fine) put(b, k.front, 0, k.eave - 0.05, 0.05, o.w + 0.02, 0.05, 0.11, P.trim);
    if (o.s.f === 1) for (let f = 1; f < o.floors; f++) balcony(b, k.front, 0, 0.05 + f * fh + 0.09, uw * 0.6, 0.15, P.trim);
    return k.top + 0.05;
  }
  if (r === 'ottoman') {
    // tábuas deitadas, janelas estreitas e altas, a sacada fechada sobre mãos-francesas e o beiral largo
    const fh = 0.44;
    const bays = Math.max(2, n(0.3));
    const k = block(t, { ...common, fh, ground: 0.04, p: P, roof: o.s.r === 1 && !o.open ? 'gable' : 'hip', pitch: 0.26, bays, hoods: ['none'], door: 'plain', doorBay: bays - 1, winW: 0.11, winH: 0.27, eave: 0.14 });
    boards(b, k.front, o.w, 0.05 + fh, k.eave - 0.03, P.wall, 0.075);
    put(b, k.front, 0, 0.05 + 0.1, 0.012, o.w, 0.2, 0.03, STONE);
    if (o.open) for (const w0 of sides(o.x, o.z, o.w)) boards(b, w0, o.d, 0.05 + fh, k.eave - 0.03, P.wall);
    for (const e of [-1, 1]) put(b, k.front, e * (o.w / 2 - 0.025), 0.05 + (k.eave - 0.05) / 2, 0.012, 0.05, k.eave - 0.07, 0.03, P.trim);
    const list = units > 1 ? [mid(0), mid(units - 1)] : [0];
    for (const u of list) {
      const cw = Math.min(0.56, uw * 0.6);
      const h = (o.floors - 1 - (o.s.f === 1 ? 0 : o.floors > 2 ? 1 : 0)) * fh - 0.05;
      const y0 = 0.05 + 0.04 + fh + 0.02;
      const out = 0.24;
      const zf = k.front.z + out;
      b.box(cw, h, out + 0.02, light(P.wall, 0.14), [o.x + u, y0 + h / 2, k.front.z + out / 2]);
      const cf: Wall = { x: o.x + u, z: zf + 0.01, face: '+z' };
      boards(b, cf, cw, y0, y0 + h, light(P.wall, 0.14), 0.075);
      const fl = Math.max(1, Math.round(h / fh));
      for (let f = 0; f < fl; f++) for (const e of [-0.27, 0.27]) opening(t, cf, e * cw, y0 + f * fh + 0.21, 0.13, 0.25, 'none', P.trim, P.base);
      b.box(cw + 0.06, 0.03, out + 0.06, P.trim, [o.x + u, y0, k.front.z + out / 2]);
      b.box(cw + 0.08, 0.035, out + 0.07, y0 + h > k.eave - 0.1 ? P.trim : P.roof, [o.x + u, y0 + h, k.front.z + out / 2]);
      for (const e of [-1, 1]) brace(b, o.x + u + e * cw * 0.42, [y0 - 0.17, k.front.z], [y0, zf - 0.02], 0.028, dark(P.trim, 0.3));
    }
    chimney(b, o.x + o.w * 0.3, k.top - 0.18, o.z - o.d * 0.2, 0.26, 1, '#8b6a52');
    return k.top + 0.08;
  }
  // Brasil: porão alto com respiros, janelas compridas de moldura clara e a platibanda escondendo o telhado
  const fh = 0.47;
  const bays = Math.max(2, n(0.36));
  const parapet = o.s.r === 0;
  const k = block(t, { ...common, fh, ground: 0.12, p: P, roof: o.open && !parapet ? 'hip' : 'gable', pitch: parapet ? 0.16 : 0.26, bays, hoods: o.fine ? ['flat', 'arch', 'none'] : ['none'], extra: PAINTED, door: null, winW: 0.15, winH: 0.29, quoins: false, bands: true, eave: parapet ? 0 : 0.1 });
  b.box(o.w + 0.03, 0.13, o.d + 0.03, P.base, [o.x, 0.115, o.z]);
  for (let i = 0; i < bays; i++) put(b, k.front, -o.w / 2 + ((i + 0.5) * o.w) / bays, 0.12, 0.022, 0.09, 0.045, 0.01, '#2f2a25');
  // a porta ocupa o vão da ponta de cada casa, com o degrau
  for (let i = 0; i < units; i++) {
    const per = bays / units;
    const u = -o.w / 2 + ((Math.floor((i + 1) * per) - 0.5) * o.w) / bays;
    leaf(t, k.front, u, 0.46, P.trim, 0.12, 0.18);
    put(t.body, k.front, u, 0.085, 0.07, 0.26, 0.07, 0.14, light(P.base, 0.15));
  }
  for (const e of [-1, 1]) put(b, k.front, e * (o.w / 2 - 0.035), 0.05 + (k.eave - 0.05) / 2, 0.012, 0.07, k.eave - 0.07, 0.035, P.trim);
  if (parapet) {
    put(b, k.front, 0, k.eave + 0.11, -0.03, o.w, 0.24, 0.07, P.wall);
    put(b, k.front, 0, k.eave + 0.235, -0.02, o.w + 0.02, 0.035, 0.12, P.trim);
    if (o.fine) for (let i = 0; i < units; i++) put(b, k.front, mid(i), k.eave + 0.11, 0.008, uw * 0.5, 0.11, 0.012, light(P.wall, 0.16));
  }
  if (o.s.f === 1) for (let f = 1; f < o.floors; f++) balcony(b, k.front, 0, 0.05 + 0.12 + f * fh + 0.05, o.w * 0.5, 0.15, P.trim);
  return Math.max(k.top, k.eave + 0.25) + 0.05;
}

// ------------------------------------------------------------------ casa da cidade (estágio 2)

export function worldTown(t: T, r: WorldStyle, pal: readonly Pal[], s: ArchStyle): number {
  const { body: b } = t;
  const P = pal[s.p % 4]!;
  if (r === 'japan') {
    // casa de rua funda, jardinzinho ao lado e o depósito de paredes grossas no fundo
    const top = worldRow(t, r, P, { x: -0.36, z: -0.02, w: 1.0, d: 1.26, floors: 2, fine: true, s, seed: 1, open: true });
    block(t, { x: 0.54, z: -0.5, w: 0.52, d: 0.6, floors: 2, fh: 0.36, p: { ...P, wall: '#d3c7ab', trim: '#bfb294', base: '#5a5750' }, roof: 'front', attic: false, pitch: 0.22, bays: 1, sideBays: 1, hoods: ['none'], door: 'plain', winW: 0.12, winH: 0.12, eave: 0.06 });
    fence(b, 'wall', [0.2, 0.78], [0.88, 0.78], P.trim, 0.05);
    tree(b, 0.6, 0.3, 0.75, K.leaf, 0.05);
    bush(b, 0.34, 0.5, 0.08, K.hedge, 0.05);
    for (const q of [0, 1, 2]) b.box(0.1, 0.014, 0.08, STONE, [0.34 + q * 0.03, 0.058, 0.3 - q * 0.16]);
    return top;
  }
  if (r === 'china') {
    // casa de pátio: a principal ao fundo, duas alas e o portão no canto direito da frente
    const main = block(t, { x: 0, z: -0.56, w: 1.62, d: 0.56, floors: 1, fh: 0.54, p: P, roof: 'gable', pitch: s.r === 1 ? 0.24 : 0.36, bays: 0, rearBays: 3, hoods: ['none'], door: null, sideBays: 1, eave: 0.06 });
    for (const q of [-1, 1]) lattice(t, main.front, q * 0.42, 0.36, 0.4, 0.26, WOOD, 0.08);
    leaf(t, main.front, 0, 0.4, WOOD, 0.05, 0.22);
    for (const q of [-0.68, -0.18, 0.18, 0.68]) put(b, main.front, q, 0.32, 0.03, 0.045, 0.52, 0.045, WOOD);
    for (const q of [-1, 1]) {
      const wx = q * 0.66;
      block(t, { x: wx, z: 0.17, w: 0.42, d: 0.74, floors: 1, fh: 0.42, p: P, roof: 'front', attic: false, pitch: 0.18, bays: 0, hoods: ['none'], door: null, sideBays: 0, back: false, eave: 0.04 });
      const inner: Wall = { x: wx - q * 0.21, z: 0.17, face: q > 0 ? '-x' : '+x' };
      lattice(t, inner, 0, 0.28, 0.46, 0.2, WOOD, 0.08);
    }
    b.box(0.86, 0.02, 0.74, '#a69a82', [0, 0.06, 0.12]);
    b.box(1.28, 0.44, 0.07, P.wall, [-0.24, 0.27, 0.8]);
    b.box(1.32, 0.04, 0.12, P.roof, [-0.24, 0.5, 0.8]);
    block(t, { x: 0.64, z: 0.76, w: 0.46, d: 0.24, floors: 1, fh: 0.48, p: P, roof: 'gable', pitch: 0.14, bays: 0, hoods: ['none'], door: null, sideBays: 0, back: false, blind: 'x', eave: 0.03 });
    leaf(t, { x: 0.64, z: 0.88, face: '+z' }, 0, 0.36, WOOD, 0.05, 0.2);
    tree(b, -0.14, 0.24, 0.8, K.leaf2, 0.05);
    return main.top;
  }
  if (r === 'siam') {
    // casa de madeira de dois andares da Bangkok da época: quatro águas, varanda em cima e folhas em todas as janelas
    const p: Pal = { ...P, wall: light(P.wall, 0.08), base: P.base };
    const k = block(t, { x: -0.06, z: -0.24, w: 1.24, d: 0.82, floors: 2, fh: 0.47, p, roof: s.r === 1 ? 'gable' : 'hip', pitch: 0.42, bays: 4, sideBays: 2, hoods: ['shutter'], extra: '#6f7357', door: 'plain', doorBay: 1, winW: 0.13, winH: 0.27, eave: 0.13 });
    boards(b, k.front, 1.24, 0.55, k.eave - 0.02, p.wall);
    b.box(0.72, 0.04, 0.3, p.trim, [-0.22, 0.55, k.front.z + 0.15]);
    for (const q of [-0.54, -0.22, 0.1]) b.box(0.04, 0.88, 0.04, p.trim, [q, 0.49, k.front.z + 0.27]);
    b.box(0.72, 0.022, 0.022, p.trim, [-0.22, 0.73, k.front.z + 0.27]);
    for (let i = 1; i < 9; i++) if (i !== 4) b.box(0.014, 0.17, 0.014, p.trim, [-0.54 + i * 0.08, 0.64, k.front.z + 0.27]);
    b.box(0.82, 0.035, 0.42, p.roof, [-0.22, 0.96, k.front.z + 0.17], [0.24, 0, 0]);
    fence(b, 'picket', [-0.86, 0.86], [-0.36, 0.86], '#a08a66', 0.05);
    fence(b, 'picket', [-0.04, 0.86], [0.86, 0.86], '#a08a66', 0.05);
    b.box(0.22, 0.012, 0.5, K.path, [-0.2, 0.057, 0.6]);
    tree(b, 0.68, 0.42, 0.95, K.leaf, 0.05);
    return k.top;
  }
  const top = worldRow(t, r, P, { x: -0.1, z: -0.16, w: r === 'brazil' ? 1.14 : 1.18, d: 0.94, floors: 2, fine: true, s, seed: s.p, open: true });
  if (r === 'ottoman') {
    fence(b, 'wall', [0.5, 0.42], [0.88, 0.42], STONE, 0.05);
    fence(b, 'wall', [0.88, 0.42], [0.88, -0.6], STONE, 0.05);
    tree(b, 0.7, 0.0, 0.85, K.leaf, 0.05);
    b.box(1.76, 0.02, 0.36, '#9d907a', [0, 0.055, 0.7]);
  } else {
    // entrada lateral com varandinha e grade baixa na rua
    b.box(0.3, 0.12, 0.62, P.base, [0.63, 0.11, -0.2]);
    for (const zz of [-0.46, 0.06]) b.box(0.025, 0.5, 0.025, IRON, [0.76, 0.42, zz]);
    b.box(0.36, 0.03, 0.72, P.roof, [0.64, 0.68, -0.2], [0, 0, -0.16]);
    fence(b, 'metal', [-0.86, 0.86], [0.42, 0.86], IRON, 0.05);
    fence(b, 'metal', [0.64, 0.86], [0.86, 0.86], IRON, 0.05);
    for (const x of [-0.6, 0]) bush(b, x, 0.62, 0.09, K.hedge, 0.05);
    tree(b, 0.68, 0.46, 0.8, K.leaf2, 0.05);
  }
  return top;
}

// ------------------------------------------------------------------ residencial (2×2 células)

/** Duas fileiras com uma viela no meio: assim eram as nagaya, as lilong, as vilas operárias e as ruas de sobrados. */
export function worldBlock(t: T, r: WorldStyle, pal: readonly Pal[], s: ArchStyle, fine: boolean): number {
  const { body: b, accent: a } = t;
  const front = { japan: 2, china: fine ? 3 : 2, siam: fine ? 3 : 2, ottoman: fine ? 4 : 3, brazil: 2 }[r];
  const rear = r === 'brazil' && !fine ? 1 : 2;
  const tone = (i: number) => pal[r === 'china' ? s.p % 4 : (s.p + i) % 4]!;
  let top = 0;
  for (const [i, x] of [-1.24, 0, 1.24].entries()) {
    const d = i === 1 && r === 'ottoman' ? -1 : 0;
    top = Math.max(top, worldRow(t, r, tone(i), { x, z: 1.18, w: 1.24, d: 1.0, floors: front + d, fine, s: { ...s, f: i === 1 ? 1 - Math.min(1, s.f) : Math.min(1, s.f) }, seed: i }));
  }
  for (const [i, x] of [-1.24, 0].entries()) top = Math.max(top, worldRow(t, r, tone(i + 1), { x, z: -1.14, w: 1.24, d: 1.0, floors: rear, fine: false, s: { ...s, f: 0 }, seed: i + 3 }));
  // viela calçada, poço e quintal comum no canto
  b.box(3.7, 0.02, 0.7, '#a89c86', [0, 0.055, 0]);
  b.box(1.1, 0.02, 1.3, K.lawnDark, [1.26, 0.055, -1.14]);
  b.cyl(0.12, 0.13, 0.16, STONE, [0.86, 0.13, -0.05], undefined, 8);
  clothesline(b, a, 1.25, -0.9, 0.6);
  tree(b, 1.45, -1.45, 1.15, K.leaf, 0.05);
  tree(b, -1.7, 0.02, 0.6, K.leaf2, 0.05);
  if (r === 'japan') hedge(b, [0.7, -1.82], [1.84, -1.82], 0.18, 0.1, 0.05);
  else fence(b, 'wall', [0.7, -1.84], [1.86, -1.84], pal[s.p % 4]!.base, 0.05);
  return top;
}
