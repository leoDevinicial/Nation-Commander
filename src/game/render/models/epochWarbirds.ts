import * as THREE from 'three';
import { canopy, fuselage, secAt, secPoint, type Sec, type V3, type WingSt } from './aeroKit.ts';
import { AirBuilder, DARK, bar, patch, plate, slab, tone } from './airKit.ts';
import { finishAircraft, type AircraftBuild } from './aircraft.ts';
import { airman, blade, tailSit } from './epochAircraft.ts';
import type { PartBuilder } from './kit.ts';
import { paint } from './soldierPrims.ts';
import { box, cyl, lathe } from './vehicleKit.ts';

/**
 * Caça e reconhecimento da Segunda Grande Guerra (25/12, `docs/VEICULOS_EPOCA.md`, seção 19), pelas fotos enviadas pelo
 * responsável: Mitsubishi A6M Zero e Lockheed P-38 Lightning. Os mesmos aviões para todos os países; só a cor da nação
 * muda. Círculos, estrelas, números, letreiros e desenhos das fotos não entram.
 *
 * Medidas em metros a partir do nariz, com a linha do motor em y = 0; 1 m = 0,25 nos dois, para o tamanho de um em relação
 * ao outro ser o real.
 */
const M = (m: number) => m * 0.25;
type Row = readonly [x: number, w: number, top: number, bot: number, y?: number];
const sections = (X: (m: number) => number, rows: readonly Row[]): Sec[] => rows.map(([x, w, top, bot, y = 0]) => ({ x: X(x), w: M(w), top: M(top), bot: M(bot), y: M(y) }));

const GUN = paint('#26282a', 'gunmetal');
const STEEL = paint('#8b9093', 'metal');
const EXHAUST = paint('#4b4039', 'gunmetal');
const ENGINE = paint('#3a3c3f', 'gunmetal');
const FIN = paint('#5b5e60', 'gunmetal');
const PROP = paint('#2b2c2e', 'polymer');
const TIP = paint('#c4a040', 'polymer');

/** Capota envidraçada: o vidro, o fundo escuro da cabine, os arcos e as longarinas da armação. */
function greenhouse(k: AirBuilder, secs: Sec[], frame: string, hoops: number[], rails: number[], r = 0.0052): void {
  canopy(k.l.glass, secs, { seg: 8 });
  const at = (x: number, a: number): V3 => {
    const [z, y] = secPoint(secAt(secs, x), a);
    return [x, y, z];
  };
  const N = 8;
  for (const x of hoops) for (let i = 0; i < N; i++) bar(k.l.body, at(x, (i / N) * Math.PI), at(x, ((i + 1) / N) * Math.PI), r, frame, 4);
  const xs = secs.map((s) => s.x);
  for (const a of rails)
    for (const m of a === Math.PI / 2 ? [a] : [a, Math.PI - a]) for (let i = 1; i < xs.length; i++) bar(k.l.body, at(xs[i - 1]!, m), at(xs[i]!, m), r, frame, 4);
}

/** Trecho da fuselagem inteiro na cor da nação. */
function sash(b: PartBuilder, hull: Sec[], x0: number, x1: number, seg: number, at?: V3): void {
  fuselage(b, [secAt(hull, x0), ...hull.filter((s) => s.x > x0 + 1e-3 && s.x < x1 - 1e-3), secAt(hull, x1)], '#ffffff', { seg, inflate: 0.0028, ...(at ? { at } : {}) });
}

// ------------------------------------------------------------------ Mitsubishi A6M Zero

/** Verde bem escuro por cima, cinza claro por baixo, capô preto. */
const Z = {
  top: plate('#273830'),
  topLt: plate('#2c4036'),
  belly: plate('#8f958c'),
  cowl: plate('#25282b'),
  frame: paint('#26362d', 'rigid'),
  /** faixa amarela do bordo de ataque (pintura de serviço, não é marca de país) */
  lead: paint('#c28f34', 'rigid'),
};

export function buildZero(): AircraftBuild {
  const X = (m: number) => 0.8 - M(m);
  const st = (z: number, le: number, te: number, t: number, off: number): WingSt => ({ at: M(z), le: X(le), chord: M(te - le), t, off: M(off) });
  const k = new AirBuilder();
  const b = k.l.body;

  // fuselagem que afina sem quebra até a ponta da cauda
  const hull = sections(X, [
    [9.06, 0.02, 0.03, 0.03, 0.2],
    [8.65, 0.09, 0.12, 0.11, 0.17],
    [7.6, 0.21, 0.28, 0.27, 0.1],
    [6.3, 0.35, 0.47, 0.46, 0.03],
    [5.0, 0.46, 0.6, 0.6],
    [3.6, 0.53, 0.64, 0.66],
    [2.4, 0.56, 0.62, 0.66],
    [1.75, 0.56, 0.58, 0.6],
  ]);
  const skin = (c: THREE.Vector3, n: THREE.Vector3) => (n.y < -0.42 ? Z.belly : c.x > X(2.4) ? Z.topLt : Z.top);
  fuselage(b, hull, Z.top, { seg: 14, paint: skin, capFwd: DARK });
  sash(k.l.accent, hull, X(6.95), X(6.45), 14);

  // capô preto e redondo, com as persianas atrás e a boca funda
  lathe(b, [[X(1.95), M(0.56)], [X(1.78), M(0.63)], [X(1.62), M(0.63)]], tone(Z.cowl), [0, 0, 0], 16); // prettier-ignore
  lathe(b, [[X(1.64), M(0.62)], [X(1.1), M(0.63)], [X(0.78), M(0.585)], [X(0.66), M(0.49)], [X(0.72), M(0.44)], [X(0.95), M(0.45)]], Z.cowl, [0, 0, 0], 16); // prettier-ignore
  const back = new THREE.CircleGeometry(M(0.46), 14);
  back.rotateY(Math.PI / 2);
  b.add(back, DARK, { pos: [X(0.98), 0, 0] });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    box(b, 0.03, M(0.2), M(0.13), i % 2 ? ENGINE : FIN, [X(0.88), Math.cos(a) * M(0.31), Math.sin(a) * M(0.31)], [a, 0, 0]);
  }
  // tomada de ar embaixo do capô e um escapamento de cada lado
  fuselage(b, sections(X, [[1.75, 0.09, 0.08, 0.06], [1.2, 0.15, 0.1, 0.13], [0.82, 0.14, 0.1, 0.11]]), Z.cowl, { seg: 8, at: [0, M(-0.6), 0], capFwd: DARK }); // prettier-ignore
  for (const s of [1, -1]) bar(b, [X(1.7), M(-0.4), s * M(0.5)], [X(2.12), M(-0.44), s * M(0.63)], M(0.065), EXHAUST, 7);
  // hélice de três pás e o cone de metal polido
  const px = X(0.44);
  k.part('prop', [px, 0, 0], [1, 0, 0], 0, (l) => {
    for (let q = 0; q < 3; q++) blade(l.body, px, M(1.45), 0.5 + (q * Math.PI * 2) / 3, PROP, TIP, 5);
    lathe(l.body, [[X(0.64), M(0.23)], [X(0.42), M(0.235)], [X(0.2), M(0.18)], [X(0.06), M(0.09)], [X(0), 0]], STEEL, [0, 0, 0], 12); // prettier-ignore
  });

  // asa baixa, de ponta redonda
  const wingY = (z: number) => -0.46 + (z / 6) * 0.56;
  const WING = (
    [
      [0.3, 2.16, 4.72, 0.145],
      [2.7, 2.36, 4.46, 0.13],
      [4.5, 2.52, 4.16, 0.115],
      [5.2, 2.64, 3.98, 0.11],
      [5.65, 2.82, 3.78, 0.1],
      [5.9, 3.04, 3.55, 0.09],
      [6.0, 3.22, 3.36, 0.08],
    ] as const
  ).map(([z, le, te, t]) => st(z, le, te, t, wingY(z)));
  const two = (_: THREE.Vector3, n: THREE.Vector3) => (n.y < -0.2 ? Z.belly : Z.top);
  k.pair({
    st: WING,
    color: two,
    hinge: 0.78,
    bands: [[M(4.0), M(4.75)]],
    flaps: [
      { a0: M(0.7), a1: M(2.6), role: 'flap', travel: 0.7 },
      { a0: M(2.7), a1: M(5.3), role: 'ailR', travel: 0.36 },
    ],
  });
  for (const side of [1, -1] as const) {
    slab(
      b,
      WING.map((s) => ({ ...s, le: s.le + 0.003 })),
      0,
      0.09,
      M(0.85),
      M(2.1),
      Z.lead,
      { side },
      0.05,
    );
    // canhão da asa
    bar(b, [X(2.5), M(wingY(2.35)), side * M(2.35)], [X(1.95), M(wingY(2.35)), side * M(2.35)], M(0.045), GUN, 6);
    // raiz da asa: a carenagem que a une ao corpo
    fuselage(
      b,
      sections(X, [
        [5.05, 0.02, 0.05, 0.03],
        [4.4, 0.16, 0.14, 0.12],
        [3.2, 0.26, 0.2, 0.18],
        [2.2, 0.06, 0.06, 0.08],
      ]),
      Z.top,
      { seg: 8, at: [0, M(-0.42), side * M(0.42)], paint: two },
    );
  }

  // cauda
  const STAB = [st(0, 7.02, 8.42, 0.09, 0.22), st(1.5, 7.3, 8.36, 0.085, 0.22), st(2.0, 7.5, 8.22, 0.08, 0.22), st(2.25, 7.78, 8.0, 0.07, 0.22)];
  k.pair({ st: STAB, color: two, hinge: 0.62, flaps: [{ a0: M(0.22), a1: M(1.95), role: 'stabR', travel: 0.4 }] });
  const fin = (y: number, le: number, te: number, w: number): WingSt => ({ at: M(y), le: X(le), chord: M(te - le), t: w / (te - le) });
  k.solid(b, [fin(0.15, 6.7, 8.1, 0.16), fin(0.45, 7.02, 8.1, 0.15), fin(1.2, 7.42, 8.1, 0.12), fin(1.6, 7.7, 8.1, 0.1), fin(1.72, 7.9, 8.1, 0.08)], Z.top, { kind: 'v' });
  k.part('rudder', [X(8.1), 0, 0], [0, -1, 0], 0.42, (l) =>
    k.solid(l.accent, [fin(-0.02, 8.12, 8.72, 0.1), fin(0.4, 8.12, 8.92, 0.14), fin(1.0, 8.12, 8.86, 0.12), fin(1.45, 8.12, 8.66, 0.1), fin(1.72, 8.12, 8.36, 0.08)], '#ffffff', {
      kind: 'v',
    }),
  );

  // cabine comprida, toda envidraçada
  patch(b, hull, X(5.55), X(2.95), 0.98, Math.PI / 2, DARK, { n: 2, lift: 0.002 });
  airman(b, X(3.95), M(0.72), 0, 0.92);
  box(b, 0.02, M(0.5), M(0.42), DARK, [X(4.35), M(0.78), 0], [0, 0, 0.12]);
  greenhouse(
    k,
    sections(X, [
      [5.75, 0.05, 0.02, 0.1, 0.53],
      [5.2, 0.24, 0.32, 0.1, 0.5],
      [4.4, 0.33, 0.58, 0.1, 0.5],
      [3.7, 0.36, 0.68, 0.1, 0.5],
      [3.25, 0.35, 0.6, 0.1, 0.5],
      [2.72, 0.24, 0.13, 0.1, 0.5],
    ]),
    Z.frame,
    [3.25, 3.7, 4.05, 4.4, 4.8, 5.2].map(X),
    [0.62, Math.PI / 2],
  );
  // mastro da antena, inclinado para trás
  bar(b, [X(4.98), M(0.85), 0], [X(5.16), M(1.78), 0], 0.0075, GUN, 5);

  // trem largo que recolhe para dentro, com as portas presas às pernas, e a bequilha
  const wheel: V3 = [X(2.42), M(-1.95), M(1.75)];
  const r = M(0.31);
  for (const s of [1, -1])
    k.leg([X(2.72), M(wingY(1.75)), s * wheel[2]], [wheel[0], wheel[1], s * wheel[2]], {
      r,
      w: M(0.17),
      t: 0.013,
      axis: [1, 0, 0],
      stow: s * 1.5,
      wheels: [[0, 0]],
      door: { size: [M(0.46), M(1.05), 0.006], at: [X(2.56), M(-1.05), s * (wheel[2] + M(0.13))], color: Z.belly, rot: [0, 0, 0.2] },
    });
  const tw: V3 = [X(8.15), M(-0.42), 0];
  k.leg([X(7.85), M(-0.05), 0], tw, { r: M(0.11), w: 0.018, t: 0.008, axis: [0, 0, 1], stow: -1.3, wheels: [[0, 0]] });

  return finishAircraft(k, 4000, {
    nozzles: [1, -1].map((s): V3 => [X(2.12), M(-0.44), s * M(0.63)]),
    tipZ: M(6),
    fin: [X(8.2), M(1.75), 0],
    gearDrop: r - wheel[1],
    tail: tailSit(wheel, r, [tw[0], tw[1] - M(0.11), 0]),
  });
}

// ------------------------------------------------------------------ Lockheed P-38 Lightning

/** Verde-oliva por cima e cinza neutro por baixo. */
const L = {
  top: plate('#494c36'),
  topDk: plate('#3f422f'),
  belly: plate('#868c8d'),
  frame: paint('#3b3e2d', 'rigid'),
};
/** Distância do centro a cada viga da cauda (m). */
const BOOM = 2.44;

export function buildLightning(): AircraftBuild {
  const X = (m: number) => 1.02 - M(m);
  const st = (z: number, le: number, te: number, t: number, off: number): WingSt => ({ at: M(z), le: X(le), chord: M(te - le), t, off: M(off) });
  const k = new AirBuilder();
  const b = k.l.body;
  const two = (_: THREE.Vector3, n: THREE.Vector3) => (n.y < -0.35 ? L.belly : L.top);

  // ---------------------------------------------------------------- gôndola do piloto
  const pod = sections(X, [
    [7.6, 0.02, 0.03, 0.03, 0.12],
    [6.7, 0.17, 0.2, 0.2, 0.1],
    [5.6, 0.36, 0.44, 0.42, 0.05],
    [4.3, 0.47, 0.58, 0.6],
    [3.0, 0.5, 0.6, 0.66],
    [1.9, 0.46, 0.5, 0.6, -0.02],
    [0.95, 0.35, 0.36, 0.45, -0.08],
    [0.3, 0.19, 0.18, 0.24, -0.14],
    [0, 0.03, 0.03, 0.03, -0.17],
  ]);
  fuselage(b, pod, L.top, { seg: 14, paint: two });
  // reconhecimento: no lugar das armas, o nariz leva as janelas das câmeras (dos lados e embaixo)
  patch(k.l.glass, pod, X(1.62), X(1.1), -0.3, 0.42, '#ffffff', { n: 2, lift: 0.005 });
  patch(b, pod, X(1.72), X(1.0), -0.44, 0.56, L.topDk, { n: 3, lift: 0.0022 });
  cyl(b, M(0.17), M(0.2), M(0.06), L.belly, [X(1.35), M(-0.575), 0], undefined, 10);
  cyl(k.l.glass, M(0.13), M(0.13), M(0.02), '#ffffff', [X(1.35), M(-0.61), 0], undefined, 10);

  // cabine em bolha, que desce atrás até a gôndola
  patch(b, pod, X(4.7), X(2.4), 0.9, Math.PI / 2, DARK, { n: 2, lift: 0.002 });
  airman(b, X(3.45), M(0.7), 0, 0.95);
  box(b, 0.02, M(0.55), M(0.46), DARK, [X(3.85), M(0.76), 0], [0, 0, 0.12]);
  greenhouse(
    k,
    sections(X, [
      [5.35, 0.08, 0.05, 0.1, 0.46],
      [4.6, 0.32, 0.46, 0.1, 0.46],
      [3.8, 0.41, 0.72, 0.1, 0.46],
      [3.1, 0.42, 0.74, 0.1, 0.46],
      [2.65, 0.39, 0.52, 0.1, 0.46],
      [2.2, 0.27, 0.1, 0.1, 0.44],
    ]),
    L.frame,
    [2.65, 3.1, 3.8, 4.6].map(X),
    [0.7],
    0.006,
  );

  // ---------------------------------------------------------------- vigas: motor, turbocompressor, radiadores e cauda
  const boom = sections(X, [
    [11.0, 0.08, 0.1, 0.1, 0.16],
    [9.9, 0.17, 0.19, 0.19, 0.13],
    [8.3, 0.25, 0.28, 0.28, 0.07],
    [6.7, 0.36, 0.41, 0.4, 0.02],
    [5.0, 0.43, 0.51, 0.5],
    [3.4, 0.45, 0.52, 0.58],
    [2.5, 0.41, 0.45, 0.52],
    [2.0, 0.345, 0.35, 0.37],
  ]);
  for (const s of [1, -1]) {
    const z = s * M(BOOM);
    fuselage(b, boom, L.top, { seg: 12, at: [0, 0, z], paint: two, capFwd: DARK });
    sash(k.l.accent, boom, X(9.45), X(8.95), 12, [0, 0, z]);
    // queixo com as tomadas de ar dos radiadores de óleo
    fuselage(b, sections(X, [[3.9, 0.12, 0.1, 0.08], [3.0, 0.33, 0.2, 0.26], [2.2, 0.31, 0.18, 0.24]]), L.belly, { seg: 10, at: [0, M(-0.42), z], paint: two, capFwd: DARK }); // prettier-ignore
    box(b, 0.012, M(0.4), M(0.05), L.belly, [X(2.18), M(-0.45), z]);
    // turbocompressor: o disco escuro no dorso, atrás do motor
    cyl(b, M(0.31), M(0.34), M(0.12), ENGINE, [X(5.55), M(0.46), z], [0, 0, 0.05], 12);
    cyl(b, M(0.21), M(0.21), M(0.03), EXHAUST, [X(5.55), M(0.535), z], [0, 0, 0.05], 10);
    cyl(b, M(0.08), M(0.1), M(0.07), FIN, [X(5.55), M(0.56), z], [0, 0, 0.05], 7);
    // radiadores: uma caixa arredondada de cada lado da viga, aberta na frente
    for (const m of [1, -1])
      fuselage(b, sections(X, [[8.5, 0.05, 0.16, 0.16], [8.0, 0.19, 0.29, 0.29], [7.2, 0.22, 0.34, 0.34], [6.75, 0.18, 0.29, 0.29]]), L.top, { seg: 10, at: [0, M(0.03), z + m * M(0.33)], paint: two, capFwd: DARK, capAft: DARK }); // prettier-ignore
    // hélices que giram em sentidos contrários; a cinta do cone leva a cor da nação
    const px = X(1.74);
    k.part('prop', [px, 0, z], [s, 0, 0], 0, (l) => {
      for (let q = 0; q < 3; q++) blade(l.body, px, M(1.75), 0.35 + (s * 0.4) + (q * Math.PI * 2) / 3, PROP, TIP, 5, [0, z]); // prettier-ignore
      lathe(l.accent, [[X(1.98), M(0.335)], [X(1.66), M(0.31)]], '#ffffff', [0, 0, z], 12); // prettier-ignore
      lathe(l.body, [[X(1.66), M(0.31)], [X(1.38), M(0.2)], [X(1.16), M(0.08)], [X(1.08), 0]], L.topDk, [0, 0, z], 12); // prettier-ignore
    });
  }

  // ---------------------------------------------------------------- asa e cauda
  const wingY = (z: number) => -0.16 + (z / 7.92) * 0.78;
  const WING = (
    [
      [0, 3.2, 6.25, 0.15],
      [BOOM, 3.42, 5.95, 0.14],
      [6.6, 3.92, 5.2, 0.12],
      [7.35, 4.06, 5.02, 0.11],
      [7.75, 4.24, 4.82, 0.1],
      [7.92, 4.42, 4.62, 0.08],
    ] as const
  ).map(([z, le, te, t]) => st(z, le, te, t, wingY(z)));
  k.pair({
    st: WING,
    color: two,
    hinge: 0.76,
    bands: [[M(5.35), M(6.35)]],
    flaps: [
      { a0: M(0.55), a1: M(1.9), role: 'flap', travel: 0.6 },
      { a0: M(3.0), a1: M(4.3), role: 'flap', travel: 0.6 },
      { a0: M(4.4), a1: M(7.3), role: 'ailR', travel: 0.34 },
    ],
  });
  // estabilizador de viga a viga, com um toco para fora de cada lado
  const STAB = [st(0, 10.05, 11.2, 0.1, 0.18), st(2.7, 10.05, 11.2, 0.1, 0.18), st(3.1, 10.2, 11.08, 0.09, 0.18), st(3.3, 10.45, 10.85, 0.08, 0.18)];
  k.pair({ st: STAB, color: two, hinge: 0.58, flaps: [{ a0: M(0.01), a1: M(2.2), role: 'stabR', travel: 0.34 }] });
  // contrapesos do profundor, no meio
  bar(b, [X(10.6), M(-0.14), 0], [X(10.6), M(0.5), 0], 0.006, L.topDk, 5);
  for (const y of [-0.16, 0.52]) box(b, M(0.26), 0.016, 0.016, L.topDk, [X(10.55), M(y), 0]);
  // derivas ovais, acima e abaixo da viga, com as pontas na cor da nação
  const oval = (y: number, le: number, te: number): WingSt => ({ at: M(y), le: X(le), chord: M(te - le), t: 0.11 / (te - le) });
  const FINS = [
    oval(-0.82, 10.5, 10.75),
    oval(-0.68, 10.2, 11.05),
    oval(-0.35, 9.95, 11.32),
    oval(0.2, 9.82, 11.46),
    oval(0.8, 9.92, 11.38),
    oval(1.2, 10.14, 11.18),
    oval(1.42, 10.4, 10.95),
    oval(1.5, 10.55, 10.8),
  ];
  k.pair({
    kind: 'v',
    z: M(BOOM),
    st: FINS,
    color: L.top,
    hinge: 0.62,
    bands: [
      [M(-0.83), M(-0.5)],
      [M(1.02), M(1.51)],
    ],
    flaps: [{ a0: M(-0.6), a1: M(1.25), role: 'rudder', travel: 0.4 }],
  });

  // ---------------------------------------------------------------- trem triciclo, que recolhe para trás
  const floor = M(-2.34);
  const [rn, rm] = [M(0.33), M(0.43)];
  k.leg([X(2.05), M(-0.5), 0], [X(1.92), floor + rn, 0], { r: rn, w: M(0.2), t: 0.013, axis: [0, 0, 1], stow: -1.5, wheels: [[0, 0]] });
  for (const s of [1, -1])
    k.leg([X(4.75), M(-0.4), s * M(BOOM)], [X(4.95), floor + rm, s * M(BOOM)], { r: rm, w: M(0.24), t: 0.016, axis: [0, 0, 1], stow: -1.5, wheels: [[0, 0]] });

  return finishAircraft(k, 4000, {
    nozzles: [1, -1].map((s): V3 => [X(5.55), M(0.56), s * M(BOOM)]),
    tipZ: M(7.92),
    fin: [X(10.6), M(1.5), M(BOOM)],
    gearDrop: -floor,
  });
}
