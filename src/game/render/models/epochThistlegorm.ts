import * as THREE from 'three';
import { anchor, davit, porthole, whaler } from './epochBattleship.ts';
import { counter, cowl, funnel, hatch, island, rails, winch, type ServiceShip } from './epochMerchant.ts';
import { forecastle } from './epochYukikaze.ts';
import { layers, type PartBuilder } from './kit.ts';
import { bridgeWindows, done, navLights } from './naval.ts';
import { canvas, deckPaint, frustum, hullBand, hullPaint, line, shipHull, steel, type Lines, type V3 } from './navalKit.ts';
import { box, cyl } from './soldierPrims.ts';

/**
 * Cargueiro da Segunda Grande Guerra (25/12, `docs/VEICULOS_EPOCA.md`): SS Thistlegorm, a vapor, de 1940, pelas fotos do
 * lançamento e pelo desenho do naufrágio que o responsável enviou. Casco de aço comprido de proa reta e inclinada, castelo
 * de proa curto que desce em curva, ponte em andares a meia-nau, separada da chaminé por um porão, cinco porões, dois
 * mastros com paus de carga e a carga ferroviária no convés: vagões-tanque, vagões fechados e duas locomotivas.
 *
 * Igual para todos os países. As fotos são em preto e branco: os tons de cinza são escolha nossa. A cor da nação fica na
 * faixa da chaminé, na lona da ponte e num filete do costado. Sem nome, número nem bandeira. A peça da popa vai coberta
 * de lona: o cargueiro não tem arma no jogo.
 */
const PI = Math.PI;
const WHITE = '#ffffff';
const SIDE = '#475462';
const HULL = hullPaint(SIDE);
const GREY = hullPaint('#8b9296');
const GREY2 = hullPaint('#7c8388');
const PLANK = '#75705f';
const DECK = deckPaint(PLANK);
const ROOF = deckPaint('#646a6e');
const TIMBER = deckPaint('#8d7048');
const IRON = steel('#34373b');
const FIT = steel('#50555a');
const FUNNEL = hullPaint('#3d4144');
const RED = hullPaint('#70443a');
const TARP = canvas('#6d6a55');
const RAFT = canvas('#a59a80');
const LOCO = hullPaint('#33383a');
const WAGON = hullPaint('#6f5a45');
const TANK = hullPaint('#7b7f78');

const LINES: Lines = {
  L: 5.6,
  B: 0.9,
  D: 0.34,
  T: 0.26,
  bow: 0.25,
  bowFull: 2.3,
  flare: 0.35,
  rake: 0.13,
  sheerFwd: 0.08,
  sheerAft: 0.05,
  stern: 0.24,
  transom: 0.1,
  sternDeck: 0.5,
  sternRake: 0.1,
  flat: 0.95,
  cutup: 0.6,
};

/** Rodas e estrado de um veículo ferroviário calçado no convés. */
function bogies(b: PartBuilder, x: number, y: number, z: number, len: number): void {
  box(b, len, 0.016, 0.1, IRON, [x, y + 0.04, z]);
  for (const s of [1, -1]) for (const k of [-0.32, 0.32]) cyl(b, 0.024, 0.024, 0.012, IRON, [x + k * len, y + 0.024, z + s * 0.042], [PI / 2, 0, 0], 6);
}

/** Vagão-tanque (os dois junto do primeiro porão). */
function tankWagon(b: PartBuilder, x: number, y: number, z: number): void {
  bogies(b, x, y, z, 0.34);
  cyl(b, 0.056, 0.056, 0.31, TANK, [x, y + 0.1, z], [0, 0, PI / 2], 10);
  cyl(b, 0.022, 0.026, 0.03, TANK, [x, y + 0.165, z], undefined, 7);
  for (const k of [-0.09, 0.09]) cyl(b, 0.0585, 0.0585, 0.012, IRON, [x + k, y + 0.1, z], [0, 0, PI / 2], 10);
}

/** Vagão fechado de madeira, com o teto de lona. */
function boxWagon(b: PartBuilder, x: number, y: number, z: number): void {
  bogies(b, x, y, z, 0.3);
  box(b, 0.29, 0.1, 0.105, WAGON, [x, y + 0.1, z]);
  box(b, 0.07, 0.085, 0.112, deckPaint('#5c4a38'), [x, y + 0.098, z]);
  b.convex(
    [-0.15, 0.15].flatMap((dx): V3[] => [
      [x + dx, y + 0.15, z - 0.056],
      [x + dx, y + 0.15, z + 0.056],
      [x + dx, y + 0.17, z - 0.025],
      [x + dx, y + 0.17, z + 0.025],
    ]),
    TARP,
  );
}

/** Locomotiva a vapor (sem o tênder): caldeira, chaminé, domo, cabine, cilindros e rodas motrizes. */
function locomotive(b: PartBuilder, x: number, y: number, z: number): void {
  box(b, 0.46, 0.018, 0.1, IRON, [x, y + 0.065, z]);
  cyl(b, 0.043, 0.047, 0.3, LOCO, [x + 0.07, y + 0.122, z], [0, 0, -PI / 2], 8);
  cyl(b, 0.045, 0.045, 0.012, IRON, [x + 0.222, y + 0.122, z], [0, 0, -PI / 2], 8);
  cyl(b, 0.016, 0.013, 0.036, IRON, [x + 0.185, y + 0.18, z], undefined, 7);
  cyl(b, 0.013, 0.02, 0.026, LOCO, [x + 0.07, y + 0.174, z], undefined, 6);
  box(b, 0.12, 0.115, 0.1, LOCO, [x - 0.14, y + 0.13, z]);
  box(b, 0.14, 0.012, 0.115, IRON, [x - 0.145, y + 0.193, z]);
  for (const s of [1, -1]) {
    for (const k of [-0.13, -0.05, 0.03, 0.11]) cyl(b, 0.034, 0.034, 0.012, IRON, [x + k, y + 0.034, z + s * 0.045], [PI / 2, 0, 0], 7);
    cyl(b, 0.019, 0.019, 0.055, FIT, [x + 0.185, y + 0.05, z + s * 0.05], [0, 0, PI / 2], 7);
    line(b, [x + 0.16, y + 0.045, s * 0.056 + z], [x - 0.13, y + 0.035, s * 0.056 + z], FIT, 0.006, 4);
  }
}

/** Cargueiro de 1940 (frente = +x, origem na linha d'água). */
export function thistlegorm(): ServiceShip {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const base = shipHull(b, LINES, { topside: SIDE, deck: PLANK, boot: RED });
  const H = forecastle(b, base, { x: 1.86, ramp: 0.14, h: 0.14, side: HULL, deck: DECK });
  const y = (x: number) => H.deckY(x);
  const D = y(0);
  const ISLE = 0.09;

  // meia-nau e tombadilho; popa redonda; filete da nação, vigias e âncoras
  island(b, base, -1.18, 0.5, ISLE, HULL, DECK);
  island(b, base, H.sternX + 0.01, -2.28, ISLE, HULL, DECK);
  counter(b, base, LINES.sternRake!, 0.18, HULL, DECK, ISLE + 0.004);
  hullBand(a, base, -2.3, 1.72, 0.05, 0.078, WHITE, true, 22);
  for (let i = 0; i < 5; i++) porthole(b, base, -0.98 + i * 0.32, 0.215);
  for (let i = 0; i < 3; i++) porthole(b, H, 2.05 + i * 0.13, 0.41);
  anchor(b, H, 2.46, 0.34, 0.95);
  rails(b, H, 2.02, 2.68, 0, 4);
  rails(b, base, -2.72, -2.32, ISLE, 3);
  rails(b, base, 0.56, 1.8, 0, 5);
  rails(b, base, -2.22, -1.24, 0, 4);
  winch(b, 2.4, y(2.4), 1);
  for (const s of [1, -1]) for (const x of [2.2, 2.56]) cyl(b, 0.013, 0.015, 0.035, IRON, [x, y(x) + 0.017, s * 0.1], undefined, 6);

  // cinco porões: dois à vante, o pequeno entre a ponte e a chaminé e dois à ré
  const iy = D + ISLE;
  hatch(b, 1.5, y(1.5), 0.4, 0.36);
  hatch(b, 0.8, y(0.8), 0.42, 0.38);
  hatch(b, -0.3, iy, 0.2, 0.36);
  hatch(b, -1.44, y(-1.44), 0.36, 0.36);
  hatch(b, -2.03, y(-2.03), 0.34, 0.32);

  // ponte: três andares em degraus, a casa do leme com janelas e as asas com a lona da nação
  const bx = 0.16;
  frustum(b, bx, iy - 0.004, 0, 0.5, 0.68, 0.5, 0.68, 0.15, GREY);
  box(b, 0.56, 0.014, 0.8, ROOF, [bx, iy + 0.153, 0]);
  frustum(b, bx + 0.02, iy + 0.16, 0, 0.4, 0.54, 0.4, 0.54, 0.14, GREY);
  box(b, 0.46, 0.014, 0.88, ROOF, [bx + 0.02, iy + 0.307, 0]);
  frustum(b, bx + 0.05, iy + 0.314, 0, 0.24, 0.36, 0.24, 0.35, 0.15, GREY2);
  box(b, 0.29, 0.014, 0.42, ROOF, [bx + 0.05, iy + 0.471, 0]);
  bridgeWindows(g, bx + 0.174, iy + 0.405, 0.35, 0.17, 0, 0);
  bridgeWindows(g, bx + 0.224, iy + 0.245, 0.46, 0.22, 0, 0);
  for (const s of [1, -1]) {
    for (const x of [-0.16, -0.05, 0.06, 0.17]) box(g, 0.045, 0.045, 0.008, WHITE, [bx + x, iy + 0.085, s * 0.342]);
    a.add(new THREE.BoxGeometry(0.42, 0.065, 0.01), WHITE, { pos: [bx + 0.03, iy + 0.345, s * 0.435] });
    a.add(new THREE.BoxGeometry(0.01, 0.065, 0.24), WHITE, { pos: [bx + 0.245, iy + 0.345, s * 0.315] });
    for (const x of [-0.18, 0.21]) line(b, [bx + x, iy, s * 0.415], [bx + x, iy + 0.305, s * 0.415], FIT, 0.008, 5);
  }
  // bússola e projetor de sinais sobre o teto
  cyl(b, 0.014, 0.018, 0.05, TIMBER, [bx + 0.05, iy + 0.5, 0], undefined, 7);
  cyl(b, 0.02, 0.02, 0.03, FIT, [bx - 0.03, iy + 0.51, 0.13], [0, 0, PI / 2], 7);

  // casa das caldeiras e máquinas: chaminé alta, ventiladores, claraboia, casa do telégrafo e baleeiras
  frustum(b, -0.79, iy - 0.004, 0, 0.7, 0.5, 0.7, 0.5, 0.13, GREY);
  box(b, 0.76, 0.014, 0.74, ROOF, [-0.79, iy + 0.133, 0]);
  const by = iy + 0.14;
  const mouth = funnel(b, a, -0.62, by, 0.56, 0.098, FUNNEL, 0.03);
  frustum(b, -1.04, by, 0, 0.17, 0.24, 0.16, 0.22, 0.09, GREY2);
  for (const s of [1, -1]) {
    b.convex(
      [-0.9, -0.76].flatMap((x): V3[] => [
        [x, by, 0],
        [x, by + 0.06, 0],
        [x, by, s * 0.09],
      ]),
      GREY,
    );
    for (const x of [-1.02, -0.86, -0.7, -0.54]) box(b, 0.03, 0.03, 0.008, IRON, [x, iy + 0.07, s * 0.252]);
    cowl(b, -0.47, by, s * 0.15, 0.16, 0.044, GREY);
    cowl(b, -0.77, by, s * 0.17, 0.12, 0.038, GREY);
    whaler(b, -0.84, by + 0.045, s * 0.335, 0.4);
    for (const x of [-0.98, -0.7]) davit(b, x, by - 0.09, s * 0.255, s);
    for (const x of [-0.95, -0.73]) box(b, 0.02, 0.06, 0.05, TIMBER, [x, by + 0.022, s * 0.33]);
  }

  // mastros com a mesa de carga, guinchos ao pé e quatro paus: dois içados, dois arriados sobre os porões
  const top = D + 1.12;
  for (const [mx, up] of [
    [1.15, 1],
    [-1.74, -1],
  ] as const) {
    const y0 = y(mx);
    cyl(b, 0.014, 0.029, top - y0, GREY2, [mx, (y0 + top) / 2, 0], undefined, 8);
    box(b, 0.06, 0.02, 0.26, IRON, [mx, top - 0.26, 0]);
    box(b, 0.15, 0.05, 0.24, GREY2, [mx, y0 + 0.025, 0]);
    for (const k of [1, -1]) winch(b, mx + k * 0.12, y0, 0.6);
    for (const s of [1, -1]) {
      const heel: V3 = [mx, y0 + 0.11, s * 0.09];
      const tip: V3 = [mx + up * 0.4, y0 + 0.56, s * 0.2];
      line(b, heel, tip, GREY2, 0.012, 6);
      line(b, tip, [mx, top - 0.26, s * 0.11], IRON, 0.0035);
      line(b, heel, [mx - up * 0.46, y0 + 0.115, s * 0.1], GREY2, 0.012, 6);
      line(b, [mx, top - 0.26, s * 0.12], [mx - up * 0.1, y0, s * 0.41], IRON, 0.004);
      // balsa salva-vidas inclinada nos ovéns
      box(b, 0.15, 0.1, 0.024, RAFT, [mx - up * 0.12, y0 + 0.047, s * 0.375], [s * 0.35, 0, 0]);
    }
  }

  // carga no convés, como no desenho do naufrágio
  for (const s of [1, -1]) {
    tankWagon(b, 1.5, y(1.5), s * 0.285);
    boxWagon(b, 0.8, y(0.8), s * 0.32);
    locomotive(b, -1.45, y(-1.45), s * 0.3);
  }

  // popa: casa do leme, plataforma redonda com a peça coberta de lona e a roda do leme de emergência
  const py = y(-2.5) + ISLE;
  frustum(b, -2.4, py, 0, 0.16, 0.28, 0.15, 0.27, 0.1, GREY);
  cyl(b, 0.13, 0.11, 0.05, GREY2, [-2.63, py + 0.025, 0], undefined, 12);
  b.convex(
    [
      [-2.55, 0.05, 0.055],
      [-2.55, 0.05, -0.055],
      [-2.71, 0.05, 0.05],
      [-2.71, 0.05, -0.05],
      [-2.58, 0.13, 0.025],
      [-2.58, 0.13, -0.025],
      [-2.67, 0.135, 0.02],
      [-2.67, 0.135, -0.02],
      [-2.86, 0.135, 0.012],
      [-2.86, 0.135, -0.012],
      [-2.86, 0.105, 0],
    ].map(([x, dy, z]): V3 => [x!, py + dy!, z!]),
    TARP,
  );

  // hélice e leme
  for (let i = 0; i < 4; i++) {
    const t = (i / 4) * PI * 2 + 0.4;
    box(b, 0.014, 0.1, 0.05, steel('#a98a45'), [-2.5, -0.13 + Math.cos(t) * 0.055, Math.sin(t) * 0.055], [t, 0.45, 0]);
  }
  box(b, 0.11, 0.22, 0.02, RED, [-2.6, -0.1, 0]);

  return {
    hull: done(l),
    turret: null,
    turretPivot: [0, 0, 0],
    muzzle: [2.6, D + 0.1, 0],
    navLights: navLights([1.15, top + 0.02, 0], bx + 0.05, iy + 0.4, 0.44, [-2.4, py + 0.12, 0]),
    funnels: [mouth],
    waterline: { length: LINES.L, beam: LINES.B },
  };
}
