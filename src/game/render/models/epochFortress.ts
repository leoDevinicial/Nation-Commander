import * as THREE from 'three';
import { fuselage, secAt, secPoint, type Sec, type V3, type WingSt } from './aeroKit.ts';
import { AirBuilder, DARK, bar, patch, plate, slab, tone } from './airKit.ts';
import { finishAircraft, type AircraftBuild } from './aircraft.ts';
import { blade, tailSit } from './epochAircraft.ts';
import { paint } from './soldierPrims.ts';
import { ALONG_X, box, convex, cyl, lathe } from './vehicleKit.ts';

/**
 * Bombardeiro da Segunda Grande Guerra: B-17 Flying Fortress (25/12, `docs/VEICULOS_EPOCA.md`), pela foto e pelo desenho
 * técnico enviados pelo responsável (a versão G, com a torre sob o nariz). O mesmo avião para todos os países; só a cor
 * da nação muda. Estrelas, letras, números e o desenho do nariz das referências não entram.
 *
 * Medidas lidas do desenho em metros, a partir da ponta do nariz (`X`), com o eixo da fuselagem em y = 0; 1 m = 0,1.
 */
const X = (m: number) => 0.72 - m * 0.1;
const M = (m: number) => m * 0.1;

/** Alumínio nu, polido: o brilho vem do material, então o tom de base é médio. */
const ALU = paint('#7f878b', 'metal');
const ALU_LT = paint('#8b9396', 'metal');
const ALU_DK = paint('#737b80', 'metal');
const COWL = paint('#767e82', 'metal');
/** Pintura fosca à frente da cabine, contra o reflexo do sol. */
const MATTE = plate('#4a4e39');
/** Cinza fosco nos cortes entre a asa e as superfícies móveis. */
const JOINT = paint('#70777a', 'fabric');
const BOOT = paint('#26272a', 'rubber');
const ENGINE = paint('#3a3c3f', 'gunmetal');
const FIN = paint('#5b5e60', 'gunmetal');
const GUN = paint('#26282a', 'gunmetal');
const STEEL = paint('#7b8083', 'metal');
const PROP = paint('#2b2c2e', 'polymer');
const TIP = paint('#c4a040', 'polymer');

/** Fuselagem: x (m), meia largura, dorso e barriga (m). O calombo do meio é a cabine e a sala de rádio. */
const HULL: Sec[] = (
  [
    [22.0, 0.2, 0.62, -0.12],
    [21.2, 0.34, 0.72, 0.06],
    [19, 0.5, 0.82, 0.36],
    [16, 0.78, 0.96, 0.78],
    [13, 1.0, 1.06, 1.1],
    [10.7, 1.12, 1.14, 1.25],
    [10.1, 1.14, 1.42, 1.27],
    [6.6, 1.15, 1.5, 1.27],
    [4.1, 1.13, 1.5, 1.22],
    [3.3, 1.08, 1.02, 1.17],
    [2.0, 0.97, 0.92, 1.02],
    [0.85, 0.74, 0.7, 0.8],
  ] as const
).map(([x, w, top, bot]) => ({ x: X(x), w: M(w), top: M(top), bot: M(bot) }));

/** Onde ficam os motores (z) e a boca de cada um (x), em metros. */
const ENGINES = [
  { z: 3.05, x: 3.25 },
  { z: 6.75, x: 3.6 },
] as const;
const PROP_R = 1.74;
const NAC_Y = -0.3;

const HALF = 15.8;
/** Altura da asa: sai de baixo da fuselagem e sobe pouco até a ponta. */
const wingY = (z: number) => -0.56 + (z / HALF) * 0.95;
const st = (z: number, le: number, te: number, t: number, off: number): WingSt => ({ at: M(z), le: X(le), chord: M(te - le), t, off: M(off) });
const WING: WingSt[] = (
  [
    [0.6, 4.95, 10.75, 0.18],
    [8.2, 6.12, 10.32, 0.15],
    [14.0, 7.02, 9.98, 0.12],
    [15.1, 7.36, 9.76, 0.11],
    [15.6, 7.78, 9.42, 0.1],
    [HALF, 8.2, 9.0, 0.09],
  ] as const
).map(([z, le, te, t]) => st(z, le, te, t, wingY(z)));

const WHEEL: V3 = [X(4.95), M(-2.4), M(3.05)];
const WHEEL_R = M(0.7);
const TAIL_WHEEL: V3 = [X(16.9), M(-1.28), 0];
const TAIL_R = M(0.32);

export function buildFortress(): AircraftBuild {
  const k = new AirBuilder();
  const b = k.l.body;
  const g = k.l.glass;

  // ---------------------------------------------------------------- fuselagem
  // chapas de alumínio nu: trechos de tom um pouco diferente (como na foto), sem linhas desenhadas
  const bays = [X(1.9), X(4.1), X(6.6), X(10.1), X(13), X(16), X(19)];
  const skin = (c: THREE.Vector3, n: THREE.Vector3) => {
    const i = bays.filter((x) => c.x < x).length;
    return n.y < -0.62 ? ALU_DK : i % 3 === 1 ? COWL : n.y > 0.62 ? ALU_LT : ALU;
  };
  fuselage(b, HULL, ALU, { seg: 14, paint: skin, capAft: ALU_DK, capFwd: DARK });
  // nariz envidraçado, com a armação
  const nose: Sec[] = (
    [
      [0.86, 0.73, 0.69, 0.79, 0],
      [0.4, 0.58, 0.54, 0.6, -0.03],
      [0.1, 0.32, 0.3, 0.33, -0.06],
      [0, 0, 0, 0, -0.08],
    ] as const
  ).map(([x, w, top, bot, y]) => ({ x: X(x), w: M(w), top: M(top), bot: M(bot), y: M(y) }));
  fuselage(g, nose, '#ffffff', { seg: 10 });
  for (const a of [0.55, Math.PI - 0.55, Math.PI * 1.5]) {
    const at = (s: Sec): V3 => {
      const [z, y] = secPoint(s, a);
      return [s.x, y * 1.02, z * 1.02];
    };
    for (let i = 0; i < 2; i++) bar(b, at(nose[i]!), at(nose[i + 1]!), 0.0042, ALU_DK, 4);
  }
  // faixa fosca à frente do para-brisa
  patch(b, HULL, X(3.28), X(0.9), 0.98, Math.PI / 2, MATTE, { n: 2, lift: 0.0026 });
  // para-brisa na rampa da cabine, janelas do lado e as do bombardeador
  patch(g, HULL, X(4.02), X(3.36), 0.62, 1.05, '#ffffff', { n: 1, lift: 0.003 });
  patch(g, HULL, X(4.02), X(3.36), 1.11, 1.53, '#ffffff', { n: 1, lift: 0.003 });
  for (const [x0, x1] of [
    [4.75, 4.15],
    [5.45, 4.87],
  ] as const)
    patch(g, HULL, X(x0), X(x1), 0.72, 1.06, '#ffffff', { n: 1, lift: 0.003 });
  for (const [x0, x1] of [
    [1.85, 1.35],
    [2.75, 2.25],
  ] as const)
    patch(g, HULL, X(x0), X(x1), 0.08, 0.44, '#ffffff', { n: 1, lift: 0.003 });
  // sala de rádio: a claraboia atrás do calombo e a janela do lado
  patch(g, HULL, X(10.0), X(8.9), 1.2, Math.PI / 2, '#ffffff', { n: 1, lift: 0.003 });
  patch(g, HULL, X(9.6), X(9.15), 0.35, 0.62, '#ffffff', { n: 1, lift: 0.003 });

  // ---------------------------------------------------------------- postos de tiro
  const pairOfGuns = (p: V3, d: V3, len: number, gap: number, r = 0.0058) => {
    for (const s of [1, -1]) {
      const a: V3 = [p[0], p[1], p[2] + s * gap];
      bar(b, a, [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len], r, GUN, 5);
    }
  };
  // torre do dorso, logo atrás da cabine: anel de metal e a cúpula
  {
    const x = X(5.75);
    const y = M(1.5);
    cyl(b, 0.052, 0.058, 0.03, ALU_DK, [x, y + 0.006, 0], undefined, 10);
    const dome = new THREE.SphereGeometry(0.051, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(1, 0.95, 1);
    g.add(dome, '#ffffff', { pos: [x, y + 0.02, 0] });
    for (const s of [1, -1]) box(b, 0.085, 0.034, 0.014, ALU_DK, [x + 0.012, y + 0.036, s * 0.027]);
    pairOfGuns([x + 0.04, y + 0.037, 0], [1, 0.06, 0], 0.12, 0.027);
  }
  // torre do queixo, sob o nariz
  {
    const secs: Sec[] = [
      { x: X(1.95), w: M(0.26), top: M(0.3), bot: M(0.12) },
      { x: X(1.65), w: M(0.42), top: M(0.35), bot: M(0.3) },
      { x: X(1.0), w: M(0.42), top: M(0.35), bot: M(0.32) },
      { x: X(0.72), w: M(0.28), top: M(0.2), bot: M(0.2) },
    ];
    fuselage(b, secs, ALU_DK, { seg: 8, at: [0, M(-0.98), 0], capAft: ALU_DK, capFwd: DARK });
    pairOfGuns([X(0.85), M(-1.0), 0], [1, -0.03, 0], 0.1, 0.022);
  }
  // torre esférica sob a barriga, com a vigia redonda
  {
    const [x, y] = [X(11.1), M(-1.42)];
    cyl(b, 0.062, 0.062, 0.03, ALU_DK, [x, M(-1.16), 0], undefined, 10);
    b.add(new THREE.SphereGeometry(0.056, 10, 7), ALU, { pos: [x, y, 0] });
    const eye = new THREE.CircleGeometry(0.026, 8);
    eye.rotateY(-Math.PI / 2);
    g.add(eye, '#ffffff', { pos: [x - 0.0565, y - 0.002, 0] });
    pairOfGuns([x - 0.03, y + 0.004, 0], [-1, -0.05, 0], 0.115, 0.036);
  }
  // janelas da cintura, com uma metralhadora de cada lado, e as do nariz
  patch(b, HULL, X(14.2), X(12.9), -0.16, 0.44, DARK, { n: 4, lift: 0.0045 });
  for (const s of [1, -1]) {
    bar(b, [X(13.4), M(0.16), s * M(0.9)], [X(14.2), M(0.12), s * M(1.75)], 0.0062, GUN, 5);
    bar(b, [X(2.1), M(0.05), s * M(0.9)], [X(1.3), M(0.02), s * M(1.24)], 0.005, GUN, 5);
  }
  // posto da cauda: a cabine envidraçada e as duas metralhadoras
  {
    const secs: Sec[] = [
      { x: X(22.55), w: M(0.2), top: M(0.16), bot: M(0.24) },
      { x: X(22.2), w: M(0.32), top: M(0.3), bot: M(0.34) },
      { x: X(21.0), w: M(0.36), top: M(0.32), bot: M(0.38) },
    ];
    fuselage(b, secs, ALU_DK, { seg: 8, at: [0, M(0.42), 0], capAft: DARK });
    patch(g, HULL, X(21.7), X(21.1), 0.9, Math.PI / 2, '#ffffff', { n: 1, lift: 0.008 });
    pairOfGuns([X(22.5), M(0.4), 0], [-1, 0, 0], 0.08, 0.011);
  }

  // ---------------------------------------------------------------- asas e cauda
  // os cortes da dobradiça (face virada para trás, ou a tampa, que chega com a normal exata para cima) ficam foscos: no
  // metal polido eles pegavam luz pelo vão e desenhavam um tracejado na asa
  const cut = (n: THREE.Vector3) => Math.abs(n.x) > 0.95 || n.y > 0.99995;
  const metal = (c: THREE.Vector3, n: THREE.Vector3) => (cut(n) ? JOINT : n.y < -0.2 ? ALU_DK : Math.abs(c.z) > M(8.2) ? ALU_LT : ALU);
  k.pair({
    st: WING,
    color: metal,
    hinge: 0.8,
    bands: [[M(12.1), M(14.0)]],
    flaps: [
      { a0: M(1.5), a1: M(8.2), role: 'flap', travel: 0.6 },
      { a0: M(8.2), a1: M(14.0), role: 'ailR', travel: 0.32 },
    ],
  });
  const STAB: WingSt[] = [st(0, 16.5, 20.15, 0.1, 0.34), st(5.4, 17.75, 20.0, 0.09, 0.34), st(6.2, 18.15, 19.8, 0.085, 0.34), st(6.55, 18.6, 19.4, 0.08, 0.34)];
  k.pair({ st: STAB, color: metal, hinge: 0.62, flaps: [{ a0: M(0.7), a1: M(5.4), role: 'stabR', travel: 0.36 }] });
  // borracha preta contra o gelo no bordo de ataque das asas e da cauda
  for (const side of [1, -1] as const) {
    const lip = (w: WingSt[], a0: number, a1: number, u: number) =>
      slab(
        b,
        w.map((s) => ({ ...s, le: s.le + 0.003 })),
        0,
        u,
        M(a0),
        M(a1),
        BOOT,
        { side },
        0.05,
      );
    lip(WING, 8.6, 15.0, 0.05);
    lip(STAB, 1.2, 6.1, 0.06);
  }
  // deriva: a crista comprida que nasce no dorso e sobe em curva até o topo redondo
  const fin = (y: number, le: number, te: number, w: number): WingSt => ({ at: M(y), le: X(le), chord: M(te - le), t: w / (te - le) });
  k.solid(
    b,
    [
      fin(0.6, 10.9, 20.3, 0.3),
      fin(1.12, 12.6, 20.3, 0.3),
      fin(1.4, 14.6, 20.3, 0.3),
      fin(1.8, 16.1, 20.3, 0.3),
      fin(2.5, 17.05, 20.3, 0.29),
      fin(3.6, 17.7, 20.3, 0.26),
      fin(4.25, 18.15, 20.3, 0.22),
      fin(4.6, 18.75, 20.1, 0.16),
    ],
    ALU,
    {
      kind: 'v',
    },
  );
  k.part('rudder', [X(19.75), 0, 0], [0, -1, 0], 0.4, (l) =>
    k.solid(l.accent, [fin(0.98, 19.6, 21.05, 0.3), fin(3.6, 19.6, 21.0, 0.27), fin(4.25, 19.6, 20.75, 0.23), fin(4.62, 19.65, 20.3, 0.17)], '#ffffff', { kind: 'v' }),
  );

  // ---------------------------------------------------------------- motores
  for (const s of [1, -1])
    for (const [i, e] of ENGINES.entries()) {
      const z = s * M(e.z);
      const y = M(NAC_Y + i * 0.12);
      const f = X(e.x);
      // capô curto e redondo, com as persianas de refrigeração atrás
      lathe(
        b,
        [
          [f - 0.155, 0.064],
          [f - 0.15, 0.076],
          [f - 0.115, 0.078],
        ],
        ALU_DK,
        [0, y, z],
        12,
      );
      lathe(
        b,
        [
          [f - 0.118, 0.076],
          [f - 0.05, 0.079],
          [f - 0.012, 0.074],
          [f, 0.062],
          [f - 0.02, 0.056],
          [f - 0.045, 0.056],
        ],
        COWL,
        [0, y, z],
        12,
      );
      const back = new THREE.CircleGeometry(0.058, 12);
      back.rotateY(Math.PI / 2);
      b.add(back, DARK, { pos: [f - 0.042, y, z] });
      // os nove cilindros do motor radial e a caixa da redução
      for (let c = 0; c < 9; c++) {
        const a = (c / 9) * Math.PI * 2;
        box(b, 0.02, 0.03, 0.017, c % 2 ? ENGINE : FIN, [f - 0.03, y + Math.cos(a) * 0.036, z + Math.sin(a) * 0.036], [a, 0, 0]);
      }
      lathe(
        b,
        [
          [f - 0.035, 0.026],
          [f - 0.012, 0.022],
          [f + 0.004, 0.013],
        ],
        STEEL,
        [0, y, z],
        8,
      );
      // nacele: do capô até sumir na asa; a de dentro é mais funda, porque guarda a roda
      const deep = i === 0 ? 1.12 : 1;
      fuselage(
        b,
        [
          { x: X(9.0), w: M(0.1), top: M(0.1), bot: M(0.1), y: M(wingY(e.z) - NAC_Y - i * 0.12 - 0.05) },
          { x: X(7.6), w: M(0.4), top: M(0.5), bot: M(0.42 * deep), y: M(-0.04) },
          { x: X(6.0), w: M(0.6), top: M(0.62), bot: M(0.64 * deep) },
          { x: f - 0.12, w: M(0.67), top: M(0.67), bot: M(0.67) },
        ],
        ALU,
        { seg: 10, at: [0, y, z], paint: (_, n) => (n.y > 0.62 ? ALU_LT : n.y < -0.5 ? ALU_DK : ALU) },
      );
      // turbocompressor embaixo da nacele
      cyl(b, 0.026, 0.03, 0.02, ENGINE, [X(6.6), y - M(0.6 * deep), z], undefined, 8);
      const px = f + 0.016;
      k.part('prop', [px, y, z], [1, 0, 0], 0, (l) => {
        for (let q = 0; q < 3; q++) blade(l.body, px, M(PROP_R), 0.3 + i * 0.7 + (q * Math.PI * 2) / 3, PROP, TIP, 4, [y, z]);
        lathe(
          l.body,
          [
            [px - 0.014, 0.017],
            [px + 0.012, 0.016],
            [px + 0.034, 0.008],
            [px + 0.038, 0],
          ],
          STEEL,
          [0, y, z],
          7,
        );
      });
    }

  // ---------------------------------------------------------------- compartimento de bombas
  // duas portas sob a barriga, entre as asas; por trás delas, o vão escuro
  const [bx0, bx1] = [X(9.1), X(6.7)];
  const belly = (x: number, a: number, lift: number): V3 => {
    const [z, y] = secPoint(secAt(HULL, x), a);
    const f = 1 + lift / Math.hypot(z, y);
    return [x, y * f, z * f];
  };
  const DOWN = Math.PI * 1.5;
  for (const s of [1, -1]) {
    const arc = [0.012, 0.26, 0.5].map((a) => DOWN + s * a);
    convex(
      b,
      [bx0 + 0.006, bx1 - 0.006].flatMap((x) => arc.flatMap((a) => [belly(x, a, 0.0012), belly(x, a, -0.01)])),
      DARK,
    );
    const hinge = belly((bx0 + bx1) / 2, arc[2]!, 0.004);
    k.part(s > 0 ? 'bayR' : 'bayL', hinge, [s, 0, 0], 1.35, (l) =>
      convex(
        l.body,
        [bx0, bx1].flatMap((x) => arc.flatMap((a) => [belly(x, a, 0.0062), belly(x, a, 0.0016)])),
        tone(ALU_DK, 0.94),
      ),
    );
  }

  // ---------------------------------------------------------------- cor da nação na fuselagem
  // uma cinta larga entre a cintura e a cauda (o leme e as faixas das asas completam)
  {
    const ends = [X(16.4), X(15.0)].map((x) => secAt(HULL, x));
    fuselage(
      k.l.accent,
      [
        { ...ends[0]!, x: X(16.4) },
        { ...secAt(HULL, X(16)), x: X(16) },
        { ...ends[1]!, x: X(15.0) },
      ],
      '#ffffff',
      { seg: 14, inflate: 0.0024 },
    );
  }

  // ---------------------------------------------------------------- trem de pouso
  for (const s of [1, -1])
    k.leg([X(5.35), M(-0.62), s * WHEEL[2]], [WHEEL[0], WHEEL[1], s * WHEEL[2]], { r: WHEEL_R, w: 0.042, t: 0.012, axis: [0, 0, 1], stow: 1.5, wheels: [[0, 0]] });
  k.leg([X(16.6), M(-0.5), 0], TAIL_WHEEL, { r: TAIL_R, w: 0.02, t: 0.007, axis: [0, 0, 1], stow: -1.35, wheels: [[0, 0]] });
  // antena curta no dorso
  bar(b, [X(11.6), M(1.1), 0], [X(11.7), M(1.75), 0], 0.004, ALU_DK, 4);
  cyl(b, 0.006, 0.006, 0.02, STEEL, [X(4.6), M(-1.3), 0], ALONG_X, 5);

  const nozzles = [1, -1].flatMap((s) => ENGINES.map((e, i): V3 => [X(9.2), M(wingY(e.z) + i * 0.02), s * M(e.z)]));
  return finishAircraft(k, 4000, {
    nozzles,
    tipZ: M(HALF),
    fin: [X(20), M(4.7), 0],
    gearDrop: WHEEL_R - WHEEL[1],
    tail: tailSit(WHEEL, WHEEL_R, [TAIL_WHEEL[0], TAIL_WHEEL[1] - TAIL_R, 0]),
  });
}
