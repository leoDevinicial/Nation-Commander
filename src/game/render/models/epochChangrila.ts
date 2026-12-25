import * as THREE from 'three';
import { whaler } from './epochBattleship.ts';
import type { ServiceShip } from './epochMerchant.ts';
import { layers, type PartBuilder } from './kit.ts';
import { done, navLights } from './naval.ts';
import { canvas, deckPaint, frustum, hullPaint, line, shipHull, steel, type HullShape, type Lines, type V3 } from './navalKit.ts';
import { box, cyl } from './soldierPrims.ts';

/**
 * Pesqueiro da Segunda Grande Guerra (25/12, `docs/VEICULOS_EPOCA.md`): homenagem ao Changri-lá, o barco de pesca
 * brasileiro afundado em julho de 1943, com dez pescadores mortos. Do acórdão do processo 812/1943 do Tribunal Marítimo:
 * casco de madeira de 9,5 m por 2,85 m, 1,10 m de pontal, motor de 28 cavalos, um bote, salva-vidas, mastro com a vela de
 * fortuna (uma lona) na popa e a pintura: "o fundo pintado de azul, o compartimento interno branco e a borda vermelha".
 * O costado branco junta esse depoimento ao de outra testemunha ("branco e vermelho"); a casaria e o arranjo do convés não
 * são descritos e seguem os pesqueiros da época.
 *
 * Igual para todos os países. As três cores são do barco; a cor da nação fica só no teto da casaria e nas boias. Sem nome
 * no casco nem bandeira.
 */
const PI = Math.PI;
const BLUE = '#3a77b0';
const BLUE_P = hullPaint(BLUE);
/** Até onde o azul do fundo sobe no costado (fração da altura do convés; 0,6 é a quina das faces do casco). */
const BLUE_TOP = 0.6;
const WHITE = '#dcd9cd';
const PAINT_WHITE = hullPaint(WHITE);
const RED = '#98382f';
const RED_P = hullPaint(RED);
const WOOD = deckPaint('#9a7448');
const WOOD_DARK = deckPaint('#6f5232');
const PLANK = '#a08258';
const SPAR = deckPaint('#a5814f');
const CLOTH = [canvas('#ddd2b6'), canvas('#d3c7a9')] as const;
const ROPE = canvas('#b7a47c');
const NET = canvas('#6f7a6b');
const IRON = steel('#3a3c3e');
const PANE = '#ffffff';
const NATION = '#ffffff';

const LINES: Lines = {
  L: 2.05,
  B: 0.66,
  D: 0.16,
  T: 0.14,
  bow: 0.46,
  bowFull: 2,
  flare: 0.7,
  rake: 0.13,
  sheerFwd: 0.18,
  sheerAft: 0.07,
  stern: 0.36,
  transom: 0.5,
  sternDeck: 0.72,
  sternRake: 0.06,
  flat: 0.45,
  cutup: 0.4,
};
const BULWARK = 0.065;

/** Borda do casco em x, com o avanço da proa e da popa já somado (`dy` acima do convés, `out` para fora do costado). */
const edge = (H: HullShape, dy: number, out = 0): V3[] => H.stations.map((s): V3 => [s.x + s.dx * (1 + dy * 0.6), s.h + dy, Math.max(0, s.wd * 0.985 + out)]);

/** Tira contínua de borda a borda (`lines`: as fiadas, de baixo para cima no costado), nos dois bordos, sem emendas. */
function strip(b: PartBuilder, lines: V3[][], color: string): void {
  const n = lines[0]!.length;
  for (const s of [1, -1]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        lines.flatMap((l) => l.flatMap(([x, y, z]) => [x, y, s * z])),
        3,
      ),
    );
    const idx: number[] = [];
    for (let r = 0; r < lines.length - 1; r++)
      for (let i = 0; i < n - 1; i++) {
        const [p, q, t, u] = [r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i];
        idx.push(...(s > 0 ? [p, q, t, p, t, u] : [p, t, q, p, u, t]));
      }
    g.setIndex(idx);
    g.computeVertexNormals();
    b.add(g.toNonIndexed(), color);
  }
}

/** Fiada do costado na fração `f` da altura do convés (acima da faixa da linha d'água), um fio para fora da pintura. */
const belt = (H: HullShape, f: number, out: number): V3[] =>
  H.stations.map((s): V3 => [s.x + s.dx * Math.pow((s.h * f + s.T) / (s.h + s.T), 1.6), s.h * f, s.w + (s.wd - s.w) * f + out]);

/** Vela triangular com barriga: panos verticais costurados, em dois tons de lona, com as duas faces. */
function sail(b: PartBuilder, tack: V3, head: V3, clew: V3, belly: number): void {
  const cols = 4;
  const rows = 5;
  const p = (u: number, v: number): V3 => {
    // u vai do mastro à ponta da retranca; v, da retranca ao tope
    const k = u * (1 - v);
    return [0, 1, 2].map(
      (i) => tack[i]! + (clew[i]! - tack[i]!) * k + (head[i]! - tack[i]!) * v + (i === 2 ? Math.sin(u * PI * 0.92) * Math.sin(Math.min(1, v * 0.9 + 0.12) * PI) * belly : 0),
    ) as V3;
  };
  for (let c = 0; c < cols; c++) {
    const pos: number[] = [];
    for (const side of [1, -1])
      for (let r = 0; r < rows; r++) {
        const q = [p(c / cols, r / rows), p((c + 1) / cols, r / rows), p((c + 1) / cols, (r + 1) / rows), p(c / cols, (r + 1) / rows)].map(
          ([x, y, z]): V3 => [x, y, z + side * 0.0025],
        );
        for (const t of side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...q[t]!);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.add(g, CLOTH[c % 2]!);
  }
}

/** Rolo de cabo ou espinhel no convés. */
const coil = (b: PartBuilder, x: number, y: number, z: number, r: number) =>
  b.add(new THREE.TorusGeometry(r, r * 0.36, 5, 10), ROPE, { pos: [x, y + r * 0.34, z], rot: [PI / 2, 0, 0] });

/** Barco de pesca de 1943 (frente = +x, origem na linha d'água). */
export function changrila(): ServiceShip {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const H = shipHull(b, LINES, { topside: WHITE, deck: PLANK, antifoul: BLUE_P, boot: BLUE_P, bulwark: { h: BULWARK, color: WHITE } });
  const y = (x: number) => H.deckY(x);

  // costado: o azul do fundo sobe acima da linha d'água, a borda vermelha cobre a amurada por fora e vira o corrimão
  strip(b, [belt(H, 0.02, 0.004), belt(H, 0.28, 0.004), belt(H, BLUE_TOP, 0.004)], BLUE_P);
  strip(b, [belt(H, 0.94, 0.006), edge(H, 0, 0.018), edge(H, BULWARK, 0.018)], RED_P);
  strip(b, [edge(H, BULWARK, 0.018), edge(H, BULWARK + 0.012, 0.014), edge(H, BULWARK + 0.012, -0.03), edge(H, BULWARK - 0.004, -0.03)], RED_P);
  const aft = H.stations[0]!;
  const back = belt(H, BLUE_TOP, 0.002)[0]!;
  b.convex(
    [1, -1].flatMap((s): V3[] => [
      [back[0] - 0.006, back[1], s * back[2]],
      [back[0] + 0.02, back[1], s * back[2]],
      [aft.x - 0.014, 0, s * aft.w],
      [aft.x + 0.02, 0, s * aft.w],
      [aft.x - 0.008, -aft.T, 0],
    ]),
    BLUE_P,
  );
  const tip = H.stations.at(-1)!;
  b.convex(
    [1, -1].flatMap((s): V3[] => [
      [tip.x + tip.dx - 0.03, tip.h, s * 0.013],
      [tip.x + tip.dx + 0.022, tip.h + BULWARK + 0.035, s * 0.013],
      [tip.x + tip.dx - 0.02, tip.h + BULWARK + 0.035, s * 0.013],
      [tip.x + 0.02, 0.02, s * 0.011],
      [tip.x - 0.03, 0.02, s * 0.011],
    ]),
    WOOD_DARK,
  );
  const sx = H.sternX;
  const sb = H.beam(-1);
  box(b, 0.018, BULWARK + 0.012, sb * 1.96, RED_P, [sx + 0.006, y(-1.02) + BULWARK / 2, 0]);
  box(b, 0.034, 0.014, sb * 2.02, RED_P, [sx + 0.006, y(-1.02) + BULWARK + 0.007, 0]);

  // casaria de madeira: rodapé vermelho, paredes brancas de tábuas, janelas pequenas e teto na cor da nação
  const cx = -0.12;
  const cy = y(cx) - 0.004;
  frustum(b, cx, cy, 0, 0.44, 0.34, 0.44, 0.34, 0.06, RED_P);
  frustum(b, cx, cy + 0.06, 0, 0.43, 0.33, 0.41, 0.31, 0.24, PAINT_WHITE);
  const top = cy + 0.3;
  b.convex(
    [1, -1].flatMap((s): V3[] => [
      [cx + 0.25, top, s * 0.185],
      [cx - 0.235, top - 0.008, s * 0.185],
      [cx + 0.25, top + 0.014, s * 0.185],
      [cx - 0.235, top + 0.006, s * 0.185],
      [cx + 0.25, top + 0.03, 0],
      [cx - 0.235, top + 0.022, 0],
    ]),
    WOOD_DARK,
  );
  a.convex(
    [1, -1].flatMap((s): V3[] => [
      [cx + 0.238, top + 0.014, s * 0.172],
      [cx - 0.223, top + 0.006, s * 0.172],
      [cx + 0.238, top + 0.022, s * 0.17],
      [cx - 0.223, top + 0.014, s * 0.17],
      [cx + 0.238, top + 0.038, 0],
      [cx - 0.223, top + 0.03, 0],
    ]),
    NATION,
  );
  // janelas com moldura: duas na frente, duas por bordo; porta atrás
  const pane = (p: V3, w: number, h: number, front: boolean) => {
    box(b, front ? 0.008 : w + 0.022, h + 0.022, front ? w + 0.022 : 0.008, WOOD, p);
    box(g, front ? 0.012 : w, h, front ? w : 0.012, PANE, p);
  };
  for (const s of [1, -1]) {
    pane([cx + 0.21, cy + 0.22, s * 0.076], 0.092, 0.07, true);
    for (const x of [0.12, -0.02]) pane([cx + x, cy + 0.22, s * 0.161], 0.08, 0.062, false);
    // boia salva-vidas pendurada na parede
    b.add(new THREE.TorusGeometry(0.036, 0.011, 5, 12), PAINT_WHITE, { pos: [cx - 0.145, cy + 0.2, s * 0.168] });
    for (const t of [0, 1, 2, 3])
      b.add(new THREE.TorusGeometry(0.036, 0.0125, 5, 2, 0.5), RED_P, { pos: [cx - 0.145, cy + 0.2, s * 0.168], rot: [0, 0, (t * PI) / 2 + PI / 4 - 0.25] });
  }
  box(b, 0.008, 0.22, 0.105, WOOD, [cx - 0.214, cy + 0.14, 0.055]);

  // caixa do motor atrás da casaria e o cano de descarga
  frustum(b, -0.47, y(-0.47) - 0.004, 0, 0.24, 0.2, 0.22, 0.18, 0.075, WOOD);
  box(b, 0.24, 0.012, 0.2, WOOD_DARK, [-0.47, y(-0.47) + 0.077, 0]);
  const ex: V3 = [-0.38, y(-0.4) + 0.07, -0.05];
  cyl(b, 0.014, 0.016, 0.3, IRON, [ex[0], ex[1] + 0.15, ex[2]], undefined, 7);
  cyl(b, 0.019, 0.019, 0.03, IRON, [ex[0], ex[1] + 0.3, ex[2]], undefined, 7);

  // vela de fortuna na popa: mastro curto, retranca além da popa, a vela e dois brandais
  const mx = -0.68;
  const my = y(mx);
  const mTop = my + 0.72;
  cyl(b, 0.01, 0.018, mTop - my, SPAR, [mx, (my + mTop) / 2, 0], undefined, 7);
  const boom: V3 = [mx - 0.46, my + 0.21, 0.035];
  line(b, [mx + 0.02, my + 0.16, 0], [boom[0] - 0.03, boom[1] + 0.004, boom[2] + 0.002], SPAR, 0.011, 6);
  sail(b, [mx - 0.016, my + 0.175, 0], [mx - 0.012, mTop - 0.045, 0], boom, 0.05);
  line(b, [boom[0] + 0.05, boom[1], boom[2]], [sx + 0.05, y(-1) + BULWARK, 0], ROPE, 0.005, 4);
  for (const s of [1, -1]) line(b, [mx, mTop - 0.05, 0], [mx + 0.12, y(mx + 0.12) + BULWARK, s * (H.beam(mx + 0.12) - 0.015)], ROPE, 0.004);

  // mastro de vante, curto, com a lanterna
  const fx = 0.42;
  const fTop = y(fx) + 0.52;
  cyl(b, 0.01, 0.017, fTop - y(fx), SPAR, [fx, (y(fx) + fTop) / 2, 0], undefined, 7);
  line(b, [fx, fTop - 0.03, 0], [H.bowX - 0.02, y(1) + BULWARK + 0.03, 0], ROPE, 0.004);

  // convés de proa: porão do gelo com tampa de tábuas, o bote sobre calços, caixas de peixe, rede, espinhéis e boias
  const hy = y(0.24);
  box(b, 0.2, 0.05, 0.22, WOOD_DARK, [0.25, hy + 0.022, 0]);
  for (let i = 0; i < 3; i++) box(b, 0.062, 0.016, 0.235, WOOD, [0.186 + i * 0.065, hy + 0.054, 0]);
  for (const [x, z, r] of [
    [0.55, 0.17, 0.1],
    [0.55, 0.17, -0.05],
  ] as const) {
    const by = y(x) + (r < 0 ? 0.064 : 0.028);
    box(b, 0.13, 0.055, 0.09, WOOD, [x, by, z], [0, r, 0]);
    box(b, 0.112, 0.008, 0.072, NET, [x, by + 0.026, z], [0, r, 0]);
  }
  whaler(b, 0.6, y(0.6) + 0.03, -0.1, 0.5);
  for (const x of [0.48, 0.72]) box(b, 0.02, 0.035, 0.12, WOOD_DARK, [x, y(x) + 0.014, -0.1]);
  b.convex(
    [
      [-0.1, 0, -0.045],
      [0.1, 0.012, -0.045],
      [0.1, 0.012, 0.05],
      [-0.1, 0, 0.05],
      [-0.06, 0.05, -0.02],
      [0.05, 0.06, -0.015],
      [0.04, 0.055, 0.025],
    ].map(([x, dy, z]): V3 => [0.75 + x!, y(0.75) + dy! - 0.006, 0.1 + z!]),
    NET,
  );
  for (const [x, z] of [
    [0.7, 0.13],
    [0.8, 0.09],
    [0.73, 0.06],
  ] as const)
    a.sphere(0.024, NATION, [x, y(x) + 0.055, z], undefined, 7);
  coil(b, 0.93, y(0.93), 0.045, 0.035);
  coil(b, -0.86, y(-0.86), 0.11, 0.045);

  // ferro de quatro braços na proa, bancos corridos e cabeços
  const ax = 0.93;
  line(b, [ax - 0.07, y(ax) + 0.045, -0.02], [ax + 0.07, y(ax) + 0.05, -0.02], IRON, 0.009, 5);
  for (const [dy, dz] of [
    [0.03, 0.03],
    [0.03, -0.03],
    [-0.025, 0.03],
    [-0.025, -0.03],
  ] as const)
    line(b, [ax + 0.07, y(ax) + 0.05, -0.02], [ax + 0.045, y(ax) + 0.05 + dy, -0.02 + dz], IRON, 0.007, 4);
  for (const s of [1, -1]) {
    box(b, 0.022, 0.05, 0.022, WOOD_DARK, [0.98, y(0.98) + 0.03, s * 0.045]);
    box(b, 0.26, 0.012, 0.055, WOOD, [-0.86, y(-0.86) + 0.05, s * (H.beam(-0.86) - 0.045)]);
  }

  // leme de madeira por fora do espelho, com a cana, e o hélice
  box(b, 0.075, 0.27, 0.016, WOOD_DARK, [sx + 0.005, -0.005, 0]);
  line(b, [sx, y(-1) + BULWARK + 0.02, 0], [sx + 0.2, y(-1) + BULWARK + 0.045, 0], SPAR, 0.009, 5);
  for (let i = 0; i < 3; i++) {
    const t = (i / 3) * PI * 2;
    box(b, 0.01, 0.055, 0.028, steel('#a98a45'), [sx + 0.075, -0.085 + Math.cos(t) * 0.032, Math.sin(t) * 0.032], [t, 0.4, 0]);
  }

  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [1, y(0), 0],
    navLights: navLights([fx, fTop + 0.015, 0], cx + 0.12, top + 0.03, 0.15, [sx + 0.02, y(-1) + BULWARK + 0.04, 0]),
    funnels: [[ex[0], ex[1] + 0.33, ex[2]]],
    oilFired: true,
    waterline: { length: LINES.L, beam: LINES.B },
  };
}
