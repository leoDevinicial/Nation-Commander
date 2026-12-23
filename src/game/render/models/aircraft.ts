import * as THREE from 'three';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { VOID, botAt, canopy, composite, fuselage, hot, metal, nacelle, rod, secAt, topAt, wheel, wing, type Sec, type V3, type WingSt } from './aeroKit.ts';
import { AirBuilder, DARK, bar, finishAir, intake, nozzle, patch, pilot, plate, propeller, slab, store, tone, turbofan, type AirPart } from './airKit.ts';
import { paint } from './soldierPrims.ts';
import { box, lathe } from './vehicleKit.ts';

/**
 * Aeronaves (22/12, Air Update; `docs/AIR_UPDATE.md`). Todas com o nariz para +x, no referencial e na escala dos modelos
 * anteriores (a camada aérea aplica a escala de voo e a do pátio).
 *
 * Padrão dos veículos e soldados-piloto: facetado, tinta fosca com linhas de painel, tom por chapa e peças de verdade
 * (superfícies de comando que mexem, piloto na cabine, duto da entrada de ar, pétalas do bocal, pernas do trem com porta).
 * A cor da nação fica em faixas contidas (deriva, asa), nunca em anéis nem em armamento.
 *
 * As âncoras (`AirAnchors`) dizem onde ficam bocais, pontas das asas e o topo da deriva, para o brilho do motor, as luzes
 * de navegação e as trilhas sem números soltos na camada aérea.
 */

export interface AirAnchors {
  /** bocais (brilho do motor e trilha de condensação) */
  nozzles: V3[];
  /** meia envergadura (luzes de navegação e vapor das pontas) */
  tipZ: number;
  /** topo da deriva (luz anticolisão) */
  fin: V3;
  /** altura das rodas abaixo da origem (para assentar no chão) */
  gearDrop: number;
  /** avião de patim na cauda: arfagem parado no chão e o eixo das rodas (x, y) com o raio, em volta de que ele gira */
  tail?: { pitch: number; axle: [number, number]; r: number };
}

export interface AircraftBuild {
  /** corpo fixo (sem as peças móveis nem o trem) */
  layers: ModelLayers;
  parts: AirPart[];
  legs: AirPart[];
  anchors: AirAnchors;
}

/** Trem desenhado inteiro (cargueiros civis, que só aparecem em rota): uma peça só, que some recolhida. */
const wholeGear = (m: ModelLayers, drop: number): AirPart => ({ role: 'gear', layers: finishAir(m.body.translate(0, drop * 0.4, 0) && m, 1), pivot: [0, -drop * 0.4, 0], axis: [0, 0, 1], travel: 0 });

/** Fecha a montagem: acabamento do corpo e de cada peça móvel com o mesmo painel e a mesma camuflagem. */
export function finishAircraft(k: AirBuilder, panel: number, anchors: AirAnchors, camo?: { colors: Set<string>; scale: number }): AircraftBuild {
  for (const p of [...k.parts, ...k.legs]) finishAir(p.layers, panel, camo);
  return { layers: finishAir(k.l.build(), panel, camo), parts: k.parts, legs: k.legs, anchors };
}

const STEEL = metal('#767c80');
const DKMET = metal('#2b2e31');
const FRAME = paint('#34383a', 'rigid');
const BURNT = paint('#55514c', 'exhaust');
const ANT = paint('#4a4f52', 'rigid');
/** Mísseis e bombas: cores de serviço, sem a cor da nação. */
const MSL = paint('#93989a', 'composite');
const MSL_NOSE = paint('#4b5052', 'composite');
const BOMB = paint('#4c5240', 'composite');
const BOMB_NOSE = paint('#393e33', 'composite');

/** Tom por direção da face: dorso, flanco e barriga (contrassombreamento). */
const shade = (top: string, side: string, belly: string, aft?: { x: number; color: string }) => (c: THREE.Vector3, n: THREE.Vector3) =>
  aft && c.x < aft.x ? aft.color : n.y < -0.35 ? belly : n.y > 0.45 ? top : side;

/**
 * Cabine de caça: banheira escura, piloto(s), capota de vidro que nasce na fuselagem e os arcos da moldura.
 * `xs`/`rise` = perfil da bolha da frente para trás; `arcs` = x das molduras; `w` = largura em relação ao corpo. O último
 * trecho é carenagem pintada (`color`), e tudo o que está sob o vidro é a banheira: o vidro nunca cobre a pintura.
 */
function cabin(k: AirBuilder, body: Sec[], color: string, xs: number[], rise: number[], w: number, arcs: number[], crew: number[], ps = 1): void {
  const cs = xs
    .map((x, i): Sec => {
      const s = secAt(body, x);
      return { x, w: s.w * w, top: s.top * 0.28 + rise[i]!, bot: 0.01, y: (s.y ?? 0) + s.top * 0.73 };
    })
    .reverse();
  canopy(k.l.glass, cs.slice(1), { seg: 10 });
  const b = k.l.body;
  fuselage(b, cs.slice(0, 2), color, { arc: [0.02, Math.PI - 0.02], seg: 10 });
  const half = Math.PI / 2 - Math.acos(w) + 0.035;
  fuselage(b, cs.slice(1).map((c) => secAt(body, c.x)), DARK, { arc: [Math.PI / 2 - half, Math.PI / 2 + half], inflate: 0.002, seg: 6 });
  for (const x of [...arcs, xs[xs.length - 2]!]) {
    const s = secAt(cs, x);
    fuselage(b, [x - 0.006, x + 0.006].map((q) => ({ ...secAt(cs, q), y: s.y, x: q })), FRAME, { arc: [0.02, Math.PI - 0.02], inflate: 0.003, seg: 10 });
  }
  // soleira contínua da capota
  for (const sz of [1, -1])
    for (let i = 1; i + 2 < cs.length; i++) {
      const p = cs[i]!;
      const q = cs[i + 1]!;
      bar(b, [p.x, (p.y ?? 0) + 0.003, sz * p.w], [q.x, (q.y ?? 0) + 0.003, sz * q.w], 0.005, FRAME, 4);
    }
  for (const x of crew) pilot(b, x, topAt(body, x) - 0.004, ps);
}

/** Antena em lâmina: aleta fina e enflechada, com a base dentro da fuselagem. */
const blade = (b: PartBuilder, x: number, y: number, h: number, up = true) =>
  slab(b, [{ le: x + h * 0.6, at: 0, chord: h * 1.15, t: 0.13 }, { le: x + h * 0.02, at: h * 0.9, chord: h * 0.5, t: 0.13 }], 0, 1, 0, h * 0.9, ANT, { kind: 'v', cant: up ? 0 : Math.PI, y: y + (up ? -0.006 : 0.006) });

/** Deriva com a ponta de compósito (antenas) acima da faixa da nação. */
const finTip = (color: string, tip: string, y: number) => (c: THREE.Vector3) => (c.y > y ? tip : color);

// ------------------------------------------------------------------ caça leve (geração 1)

const LF = {
  top: plate('#5c634c'),
  side: plate('#666c55'),
  belly: plate('#98a09a'),
  lip: plate('#7d837a'),
  radome: composite('#33372f'),
};
const LF_CAMO = { colors: new Set([LF.top, LF.side]), scale: 0.2 };

/**
 * Caça leve bimotor (geração 1). Referência de forma: caças leves dos anos 70, com desenho próprio. De longe: nariz muito
 * longo e fino, asa trapezoidal pequena e recuada, traseira larga e chata dos dois motores, mísseis nas pontas.
 */
export function buildLightFighter(): AircraftBuild {
  const k = new AirBuilder();
  const b = k.l.body;
  const body: Sec[] = [
    { x: -0.94, w: 0.104, top: 0.058, bot: 0.056, sq: 3 },
    { x: -0.74, w: 0.12, top: 0.068, bot: 0.07, sq: 3 },
    { x: -0.4, w: 0.122, top: 0.076, bot: 0.08, sq: 3 },
    { x: -0.05, w: 0.106, top: 0.084, bot: 0.082, sq: 2.6 },
    { x: 0.2, w: 0.09, top: 0.09, bot: 0.076, sq: 2.3, chine: 0.2 },
    { x: 0.44, w: 0.082, top: 0.084, bot: 0.068, chine: 0.4, chineY: -0.15 },
    { x: 0.66, w: 0.07, top: 0.066, bot: 0.056, chine: 0.6, chineY: -0.2, y: -0.004 },
    { x: 0.86, w: 0.05, top: 0.043, bot: 0.038, chine: 0.7, chineY: -0.2, y: -0.011 },
    { x: 1.04, w: 0.028, top: 0.021, bot: 0.02, chine: 0.7, chineY: -0.15, y: -0.018 },
    { x: 1.17, w: 0, top: 0, bot: 0, y: -0.022 },
  ];
  const p = shade(LF.top, LF.side, LF.belly, { x: -0.82, color: BURNT });
  const w = shade(LF.top, LF.top, LF.belly);
  fuselage(b, body.slice(0, 8), LF.top, { seg: 14, paint: p, capAft: DARK });
  fuselage(b, body.slice(7), LF.radome, { seg: 14 });
  bar(b, [1.16, -0.022, 0], [1.31, -0.022, 0], 0.004, STEEL, 4);
  cabin(k, body, LF.top, [0.75, 0.68, 0.58, 0.48, 0.38, 0.27, 0.16], [0, 0.03, 0.05, 0.056, 0.05, 0.03, 0], 0.66, [0.63, 0.42], [0.52]);
  // painel antirreflexo à frente do para-brisa
  fuselage(b, [0.74, 0.86].map((x) => secAt(body, x)), LF.radome, { arc: [Math.PI / 2 - 0.6, Math.PI / 2 + 0.6], inflate: 0.0015, seg: 4 });
  // lombada até a deriva
  fuselage(
    b,
    [-0.6, -0.25, 0.02, 0.25].map((x, i): Sec => {
      const s = secAt(body, x);
      return { x, w: s.w * [0.2, 0.28, 0.34, 0.34][i]!, top: s.top * 0.2 + [-0.008, 0.018, 0.024, 0.02][i]!, bot: 0.01, y: (s.y ?? 0) + s.top * 0.86 };
    }),
    LF.top,
    { arc: [0, Math.PI], seg: 6 },
  );
  // dutos laterais com a boca funda, o lábio e a placa separadora
  for (const sz of [1, -1]) {
    const z = sz * 0.12;
    fuselage(
      b,
      [
        { x: -0.42, w: 0.02, top: 0.05, bot: 0.056, sq: 3 },
        { x: -0.05, w: 0.034, top: 0.057, bot: 0.06, sq: 3.6 },
        { x: 0.2, w: 0.034, top: 0.056, bot: 0.056, sq: 4.5 },
      ],
      LF.side,
      { at: [0, -0.014, z], seg: 10, paint: p },
    );
    intake(b, 0.222, -0.014, z, 0.069, 0.1125, LF.side, 0.045, sz as 1 | -1);
    // canhão do nariz: carenagem baixa na própria chapa, com a boca escura na ponta
    lathe(b, [[0.68, 0.002], [0.73, 0.013], [0.84, 0.012]], LF.side, [0, 0.014, sz * 0.05], 7);
    bar(b, [0.83, 0.014, sz * 0.05], [0.852, 0.014, sz * 0.05], 0.006, DARK, 7);
  }
  // sangrias do motor no dorso
  for (const x of [-0.57, -0.65]) patch(b, body, x, x + 0.045, 0.95, 1.2, DKMET, { n: 1 });
  // asa: extensão da raiz fixa, flap e aileron recortados
  const W: WingSt[] = [
    { le: 0.24, at: 0.07, chord: 0.62, t: 0.052, off: -0.042 },
    { le: 0.09, at: 0.3, chord: 0.45, t: 0.048, off: -0.042 },
    { le: -0.29, at: 0.78, chord: 0.18, t: 0.04, off: -0.04 },
  ];
  k.pair({ st: W, color: w, hinge: 0.75, bands: [[0.57, 0.64]], flaps: [{ a0: 0.13, a1: 0.43, role: 'flap', travel: 0.6 }, { a0: 0.45, a1: 0.7, role: 'ailR', travel: 0.4 }] });
  k.pair({
    st: [
      { le: 0.55, at: 0.06, chord: 0.36, t: 0.03, off: -0.03 },
      { le: 0.28, at: 0.18, chord: 0.09, t: 0.03, off: -0.038 },
    ],
    color: w,
  });
  k.allMoving({
    role: 'stabR',
    travel: 0.35,
    st: [
      { le: -0.64, at: 0.115, chord: 0.29, t: 0.042, off: -0.03 },
      { le: -0.86, at: 0.38, chord: 0.12, t: 0.036, off: -0.05 },
    ],
    color: w,
  });
  k.surface({
    kind: 'v',
    st: [
      { le: -0.38, at: 0.06, chord: 0.52, t: 0.05 },
      { le: -0.57, at: 0.2, chord: 0.35, t: 0.046 },
      { le: -0.82, at: 0.5, chord: 0.165, t: 0.042 },
    ],
    color: finTip(LF.top, LF.radome, 0.44),
    hinge: 0.76,
    bands: [[0.36, 0.44]],
    flaps: [{ a0: 0.13, a1: 0.35, role: 'rudder', travel: 0.4 }],
  });
  for (const sz of [1, -1]) {
    nozzle(b, -1.05, -0.002, sz * 0.05, 0.048, 0.12, 10);
    store(b, -0.27, -0.04, sz * 0.8, 0.56, 0.0145, MSL, MSL_NOSE, { fins: 0.042, fore: 0.032 });
    box(b, 0.32, 0.01, 0.022, DKMET, [-0.38, -0.04, sz * 0.783]);
    store(b, -0.03, -0.125, sz * 0.42, 0.4, 0.026, BOMB, BOMB_NOSE, { fins: 0.045, top: -0.05, pylon: LF.lip });
  }
  // tanque ventral
  store(b, 0.0, -0.148, 0, 0.78, 0.045, LF.lip, LF.lip, { fins: 0.05, top: -0.075, pylon: LF.lip });
  blade(b, -0.12, topAt(body, -0.12) + 0.03, 0.03);
  blade(b, 0.34, botAt(body, 0.34), 0.026, false);
  const drop = 0.215;
  const X: V3 = [1, 0, 0];
  k.leg([0.66, -0.05, 0], [0.69, -drop + 0.026, 0], { r: 0.026, w: 0.02, t: 0.009, axis: [0, 0, 1], stow: 1.5, wheels: [[0, 0]], door: { size: [0.13, 0.05, 0.004], at: [0.63, -0.075, 0.03], color: LF.belly } });
  for (const sz of [1, -1])
    k.leg([-0.13, -0.05, sz * 0.16], [-0.15, -drop + 0.034, sz * 0.2], { r: 0.034, w: 0.024, t: 0.012, axis: X, stow: sz * 1.5, wheels: [[0, sz * 0.02]], door: { size: [0.12, 0.09, 0.004], at: [-0.13, -0.1, sz * 0.212], color: LF.belly } });
  return finishAircraft(
    k,
    0.15,
    {
      nozzles: [
        [-1.05, 0, 0.05],
        [-1.05, 0, -0.05],
      ],
      tipZ: 0.82,
      fin: [-0.92, 0.5, 0],
      gearDrop: drop,
    },
    LF_CAMO,
  );
}

// ------------------------------------------------------------------ caça delta com canards (geração 2)

const DC = {
  top: plate('#59626a'),
  side: plate('#6c757b'),
  belly: plate('#8d959a'),
  lip: plate('#7b8489'),
  radome: composite('#3e4549'),
};

/**
 * Caça monomotor de asa delta com canards (geração 2). Referência de forma: caças leves europeus de delta e canard
 * acoplado, com desenho próprio. Planta triangular cheia, canards móveis atrás da cabine, um bocal largo, cinzas de baixa
 * visibilidade.
 */
export function buildDeltaFighter(): AircraftBuild {
  const k = new AirBuilder();
  const b = k.l.body;
  const body: Sec[] = [
    { x: -1.04, w: 0.106, top: 0.104, bot: 0.096, sq: 2.1 },
    { x: -0.86, w: 0.134, top: 0.12, bot: 0.114, sq: 2.4 },
    { x: -0.5, w: 0.152, top: 0.13, bot: 0.12, sq: 2.9 },
    { x: -0.1, w: 0.15, top: 0.13, bot: 0.12, sq: 2.9 },
    { x: 0.2, w: 0.13, top: 0.124, bot: 0.112, sq: 2.6 },
    { x: 0.44, w: 0.106, top: 0.114, bot: 0.096, sq: 2.3, chine: 0.3, chineY: -0.2 },
    { x: 0.66, w: 0.087, top: 0.095, bot: 0.08, chine: 0.5, chineY: -0.25, y: -0.005 },
    { x: 0.88, w: 0.062, top: 0.066, bot: 0.056, chine: 0.5, chineY: -0.25, y: -0.012 },
    { x: 1.07, w: 0.034, top: 0.034, bot: 0.03, chine: 0.35, y: -0.018 },
    { x: 1.24, w: 0, top: 0, bot: 0, y: -0.022 },
  ];
  const p = shade(DC.top, DC.side, DC.belly, { x: -0.9, color: BURNT });
  const w = shade(DC.top, DC.top, DC.belly);
  fuselage(b, body.slice(0, 8), DC.top, { seg: 14, paint: p, capAft: DARK });
  fuselage(b, body.slice(7), DC.radome, { seg: 14 });
  bar(b, [1.23, -0.022, 0], [1.38, -0.022, 0], 0.0045, STEEL, 4);
  cabin(k, body, DC.top, [0.88, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3], [0, 0.036, 0.062, 0.068, 0.058, 0.032, 0], 0.68, [0.74, 0.47], [0.62], 1.12);
  // sensor infravermelho à frente do para-brisa
  b.add(new THREE.SphereGeometry(0.0135, 8, 6), paint('#2c353a', 'lens'), { pos: [0.915, topAt(body, 0.915) + 0.001, 0.014] });
  fuselage(
    b,
    [-0.72, -0.35, 0.05, 0.38].map((x, i): Sec => {
      const s = secAt(body, x);
      return { x, w: s.w * [0.26, 0.38, 0.42, 0.36][i]!, top: s.top * 0.2 + [-0.012, 0.022, 0.028, 0.022][i]!, bot: 0.01, y: (s.y ?? 0) + s.top * 0.84 };
    }),
    DC.top,
    { arc: [0, Math.PI], seg: 6 },
  );
  for (const sz of [1, -1]) {
    const z = sz * 0.157;
    fuselage(
      b,
      [
        { x: -0.4, w: 0.02, top: 0.06, bot: 0.07, sq: 3 },
        { x: 0.05, w: 0.044, top: 0.076, bot: 0.076, sq: 3.4 },
        { x: 0.37, w: 0.043, top: 0.07, bot: 0.07, sq: 4.5 },
      ],
      DC.side,
      { at: [0, -0.02, z], seg: 10, paint: p },
    );
    intake(b, 0.395, -0.02, z, 0.0865, 0.1405, DC.side, 0.055, sz as 1 | -1);
  }
  // sangrias do motor no dorso
  patch(b, body, -0.47, -0.39, 0.85, 1.05, DKMET, { n: 1 });
  k.pair({
    st: [
      { le: 0.16, at: 0.12, chord: 1.02, t: 0.042, off: -0.05 },
      { le: -0.05, at: 0.3, chord: 0.8, t: 0.038, off: -0.05 },
      { le: -0.6, at: 0.76, chord: 0.24, t: 0.032, off: -0.046 },
    ],
    color: w,
    hinge: 0.8,
    bands: [[0.6, 0.67]],
    flaps: [{ a0: 0.19, a1: 0.43, role: 'flap', travel: 0.4 }, { a0: 0.45, a1: 0.7, role: 'ailR', travel: 0.42 }],
  });
  k.allMoving({
    role: 'canard',
    travel: 0.4,
    u: 0.5,
    st: [
      { le: 0.5, at: 0.17, chord: 0.24, t: 0.038, off: 0.064 },
      { le: 0.36, at: 0.41, chord: 0.09, t: 0.034, off: 0.074 },
    ],
    color: w,
  });
  k.surface({
    kind: 'v',
    st: [
      { le: -0.36, at: 0.1, chord: 0.6, t: 0.05 },
      { le: -0.5, at: 0.22, chord: 0.45, t: 0.046 },
      { le: -0.84, at: 0.56, chord: 0.2, t: 0.042 },
    ],
    color: finTip(DC.top, DC.radome, 0.49),
    hinge: 0.76,
    bands: [[0.4, 0.49]],
    flaps: [{ a0: 0.17, a1: 0.39, role: 'rudder', travel: 0.4 }],
  });
  nozzle(b, -1.2, 0.003, 0, 0.092, 0.17, 14);
  for (const sz of [1, -1]) {
    store(b, -0.5, -0.05, sz * 0.782, 0.54, 0.0135, MSL, MSL_NOSE, { fins: 0.04, fore: 0.026 });
    box(b, 0.34, 0.012, 0.022, DKMET, [-0.62, -0.05, sz * 0.765]);
    store(b, -0.24, -0.108, sz * 0.52, 0.6, 0.02, MSL, MSL_NOSE, { fins: 0.05, top: -0.056, pylon: DC.lip });
    store(b, -0.1, -0.14, sz * 0.31, 0.5, 0.034, BOMB, BOMB_NOSE, { fins: 0.055, top: -0.058, pylon: DC.lip });
  }
  store(b, 0.02, -0.178, 0, 0.8, 0.048, DC.lip, DC.lip, { fins: 0.055, top: -0.11, pylon: DC.lip });
  blade(b, 0.02, topAt(body, 0.02) + 0.04, 0.034);
  blade(b, 0.62, botAt(body, 0.62), 0.028, false);
  const drop = 0.25;
  k.leg([0.6, -0.07, 0], [0.63, -drop + 0.028, 0], { r: 0.028, w: 0.018, t: 0.011, axis: [0, 0, 1], stow: -1.5, wheels: [[0, 0.016], [0, -0.016]], door: { size: [0.15, 0.06, 0.004], at: [0.56, -0.105, 0.035], color: DC.belly } });
  for (const sz of [1, -1])
    k.leg([-0.3, -0.06, sz * 0.2], [-0.32, -drop + 0.038, sz * 0.24], { r: 0.038, w: 0.026, t: 0.014, axis: [1, 0, 0], stow: sz * 1.5, wheels: [[0, sz * 0.022]], door: { size: [0.14, 0.1, 0.004], at: [-0.3, -0.115, sz * 0.256], color: DC.belly } });
  return finishAircraft(k, 0.17, { nozzles: [[-1.2, 0, 0]], tipZ: 0.8, fin: [-0.98, 0.57, 0], gearDrop: drop });
}

// ------------------------------------------------------------------ drone de reconhecimento (vigas duplas)

const RC = {
  top: plate('#7d8488'),
  belly: plate('#999fa3'),
  dome: composite('#8a9195'),
  dark: plate('#646b70'),
};
const rcPaint = shade(RC.top, RC.top, RC.belly);

/**
 * Drone de reconhecimento de vigas duplas: sem cabine, cúpula lisa da antena e torreta da câmera na frente, corpo curto e
 * gordo, asa alta de planador, cauda em "U" invertido e a hélice propulsora entre as vigas. Trem fixo.
 */
export function buildReconUav(): AircraftBuild {
  const k = new AirBuilder();
  const b = k.l.body;
  const pod: Sec[] = [
    { x: -0.52, w: 0.044, top: 0.045, bot: 0.045 },
    { x: -0.4, w: 0.064, top: 0.074, bot: 0.07, sq: 2.6 },
    { x: -0.1, w: 0.084, top: 0.1, bot: 0.082, sq: 3 },
    { x: 0.25, w: 0.084, top: 0.108, bot: 0.082, sq: 3 },
    { x: 0.48, w: 0.074, top: 0.1, bot: 0.07, sq: 2.6 },
    { x: 0.64, w: 0.058, top: 0.076, bot: 0.05, y: -0.006 },
    { x: 0.75, w: 0.034, top: 0.044, bot: 0.03, y: -0.012 },
    { x: 0.81, w: 0, top: 0, bot: 0, y: -0.014 },
  ];
  fuselage(b, pod.slice(0, 5), RC.top, { seg: 12, paint: rcPaint, capAft: DKMET });
  fuselage(b, pod.slice(4), RC.dome, { seg: 12 });
  bar(b, [0.8, -0.014, 0], [0.92, -0.014, 0], 0.0035, STEEL, 4);
  sensor(k, 0.5, -0.078, 0.042);
  // carenagem da asa e tomada de ar do motor
  fuselage(
    b,
    [
      { x: -0.22, w: 0.03, top: 0.006, bot: 0.01, y: 0.098 },
      { x: -0.05, w: 0.062, top: 0.026, bot: 0.01, y: 0.098, sq: 2.8 },
      { x: 0.18, w: 0.06, top: 0.026, bot: 0.01, y: 0.1, sq: 2.8 },
      { x: 0.27, w: 0.03, top: 0.006, bot: 0.01, y: 0.1 },
    ],
    RC.top,
    { arc: [0, Math.PI], seg: 6 },
  );
  fuselage(b, [{ x: -0.46, w: 0.018, top: 0.004, bot: 0.012, y: 0.062 }, { x: -0.34, w: 0.03, top: 0.028, bot: 0.012, y: 0.078, sq: 3 }, { x: -0.285, w: 0.03, top: 0.03, bot: 0.012, y: 0.084, sq: 3.4 }], RC.top, { arc: [0, Math.PI], seg: 6 });
  intake(b, -0.28, 0.095, 0, 0.056, 0.04, RC.top, 0.012);
  // saídas de ar do motor na própria chapa
  for (const x of [-0.45, -0.39]) patch(b, pod, x, x + 0.035, -0.1, 0.35, DKMET, { n: 1 });
  k.pair({
    st: [
      { le: 0.2, at: 0.05, chord: 0.3, t: 0.13, off: 0.1 },
      { le: 0.18, at: 0.32, chord: 0.27, t: 0.12, off: 0.106 },
      { le: 0.12, at: 1.1, chord: 0.15, t: 0.1, off: 0.135 },
    ],
    color: rcPaint,
    hinge: 0.76,
    bands: [[0.88, 0.97]],
    flaps: [{ a0: 0.36, a1: 0.66, role: 'flap', travel: 0.5 }, { a0: 0.68, a1: 1.05, role: 'ailR', travel: 0.35 }],
  });
  k.pair({
    kind: 'v',
    y: 0.13,
    z: 1.1,
    cant: 0.35,
    st: [
      { le: 0.12, at: 0, chord: 0.15, t: 0.08 },
      { le: 0.05, at: 0.09, chord: 0.09, t: 0.08 },
    ],
    color: RC.dark,
  });
  for (const sz of [1, -1])
    fuselage(
      b,
      [
        { x: -1.02, w: 0.015, top: 0.017, bot: 0.015 },
        { x: -0.4, w: 0.019, top: 0.021, bot: 0.021, sq: 3 },
        { x: 0.1, w: 0.024, top: 0.026, bot: 0.026, sq: 3 },
        { x: 0.24, w: 0.018, top: 0.018, bot: 0.02 },
        { x: 0.29, w: 0, top: 0, bot: 0 },
      ],
      RC.top,
      { at: [0, 0.095, sz * 0.3], seg: 8, paint: rcPaint },
    );
  k.pair({
    kind: 'v',
    y: 0.1,
    z: 0.3,
    cant: -0.18,
    st: [
      { le: -0.76, at: 0, chord: 0.24, t: 0.08 },
      { le: -0.9, at: 0.24, chord: 0.13, t: 0.08 },
    ],
    color: RC.top,
    hinge: 0.72,
    bands: [[0.14, 0.19]],
    flaps: [{ a0: 0.03, a1: 0.135, role: 'rudder', travel: 0.35 }],
  });
  k.pair({
    st: [
      { le: -0.86, at: 0, chord: 0.15, t: 0.08, off: 0.33 },
      { le: -0.88, at: 0.262, chord: 0.14, t: 0.08, off: 0.33 },
    ],
    color: rcPaint,
    hinge: 0.7,
    flaps: [{ a0: 0.02, a1: 0.24, role: 'stabR', travel: 0.35 }],
  });
  propeller(k, -0.57, 0.0, 0, 0.19, 3, true);
  blade(b, -0.2, 0.125, 0.042);
  b.add(new THREE.SphereGeometry(0.04, 9, 6), RC.dome, { pos: [0.05, 0.132, 0], scale: [1.5, 0.45, 1.1] });
  // trem fixo de lâmina, com carenagem
  const drop = 0.19;
  k.leg([0.4, -0.06, 0], [0.42, -drop + 0.023, 0], { r: 0.023, w: 0.016, t: 0.008, axis: [0, 0, 1], stow: 0, wheels: [[0, 0]] });
  for (const sz of [1, -1]) k.leg([0.0, 0.07, sz * 0.3], [-0.02, -drop + 0.03, sz * 0.3], { r: 0.03, w: 0.02, t: 0.009, axis: [0, 0, 1], stow: 0, wheels: [[0, 0]] });
  return finishAircraft(k, 0.13, { nozzles: [[-0.57, 0, 0]], tipZ: 1.12, fin: [-0.93, 0.36, 0], gearDrop: drop });
}

/** Torreta giroestabilizada: colar, garfo, bola e as duas janelas (térmica e luz do dia). */
function sensor(k: AirBuilder, x: number, y: number, r: number): void {
  const b = k.l.body;
  b.add(new THREE.CylinderGeometry(r * 0.85, r * 0.95, r * 0.7, 9), DKMET, { pos: [x, y, 0] });
  for (const sz of [1, -1]) box(b, r * 0.7, r * 1.2, r * 0.18, DKMET, [x, y - r * 0.8, sz * r * 0.95]);
  b.add(new THREE.SphereGeometry(r, 10, 7), paint('#5a6064', 'rigid'), { pos: [x, y - r * 1.05, 0] });
  box(b, r * 0.12, r * 0.62, r * 0.6, paint('#171b1f', 'lens'), [x + r * 0.9, y - r * 1.05, r * 0.32]);
  box(b, r * 0.12, r * 0.4, r * 0.36, paint('#3a2b20', 'lens'), [x + r * 0.9, y - r * 1.0, -r * 0.42]);
}

// ------------------------------------------------------------------ drone de ataque

const DR = {
  top: plate('#4d5459'),
  belly: plate('#6a7176'),
  dome: composite('#5a6165'),
};
const drPaint = shade(DR.top, DR.top, DR.belly);
/** x do cubo da hélice do drone de ataque (as pás são peça que gira). */
export const ATTACK_DRONE_PROP_X = -1.06;

/**
 * Drone de ataque de longa autonomia: cúpula alta da antena de satélite, asa de alongamento muito grande, cauda em "V" com
 * quilha ventral, turboélice atrás e quatro cabides armados. Cinza-chumbo fosco.
 */
export function buildAttackDrone(): AircraftBuild {
  const k = new AirBuilder();
  const b = k.l.body;
  const body: Sec[] = [
    { x: -1.03, w: 0.036, top: 0.038, bot: 0.038 },
    { x: -0.88, w: 0.052, top: 0.056, bot: 0.056, sq: 2.6 },
    { x: -0.5, w: 0.07, top: 0.072, bot: 0.07, sq: 3 },
    { x: 0.0, w: 0.078, top: 0.08, bot: 0.074, sq: 3 },
    { x: 0.38, w: 0.08, top: 0.098, bot: 0.074, sq: 2.7 },
    { x: 0.6, w: 0.082, top: 0.128, bot: 0.07, sq: 2.3 },
    { x: 0.78, w: 0.076, top: 0.13, bot: 0.06, y: -0.004 },
    { x: 0.91, w: 0.056, top: 0.096, bot: 0.045, y: -0.01 },
    { x: 1.0, w: 0.027, top: 0.046, bot: 0.022, y: -0.015 },
    { x: 1.035, w: 0, top: 0, bot: 0, y: -0.017 },
  ];
  fuselage(b, body.slice(0, 6), DR.top, { seg: 12, paint: drPaint });
  fuselage(b, body.slice(5), DR.dome, { seg: 12 });
  bar(b, [1.03, -0.017, 0], [1.16, -0.017, 0], 0.0035, STEEL, 4);
  // tomada de ar dorsal e escapes laterais queimados
  fuselage(
    b,
    [
      { x: -0.66, w: 0.02, top: 0.008, bot: 0.01, y: 0.066 },
      { x: -0.5, w: 0.036, top: 0.028, bot: 0.01, y: 0.07, sq: 3 },
      { x: -0.39, w: 0.034, top: 0.03, bot: 0.01, y: 0.073, sq: 3 },
    ],
    DR.top,
    { arc: [0, Math.PI], seg: 6 },
  );
  box(b, 0.006, 0.024, 0.056, DARK, [-0.388, 0.086, 0]);
  for (const sz of [1, -1]) {
    lathe(b, [[-0.86, 0.012], [-0.82, 0.018], [-0.76, 0.012]], BURNT, [0, 0.012, sz * 0.055], 7);
    box(b, 0.14, 0.034, 0.004, BURNT, [-0.93, 0.008, sz * 0.05], [0, sz * 0.1, 0]);
  }
  k.pair({
    st: [
      { le: 0.16, at: 0.05, chord: 0.24, t: 0.14, off: 0.03 },
      { le: 0.14, at: 0.4, chord: 0.2, t: 0.13, off: 0.05 },
      { le: 0.07, at: 1.7, chord: 0.11, t: 0.12, off: 0.19 },
    ],
    color: drPaint,
    hinge: 0.74,
    bands: [[1.36, 1.48]],
    flaps: [{ a0: 0.2, a1: 0.95, role: 'flap', travel: 0.5 }, { a0: 0.98, a1: 1.62, role: 'ailR', travel: 0.35 }],
  });
  k.pair({
    kind: 'v',
    z: 0.02,
    cant: 0.78,
    st: [
      { le: -0.7, at: 0.03, chord: 0.28, t: 0.08 },
      { le: -0.9, at: 0.42, chord: 0.13, t: 0.07 },
    ],
    color: DR.top,
    hinge: 0.7,
    bands: [[0.29, 0.35]],
    flaps: [{ a0: 0.08, a1: 0.28, role: 'stabR', travel: 0.4 }],
  });
  k.surface({
    kind: 'v',
    cant: Math.PI,
    st: [
      { le: -0.76, at: 0.0, chord: 0.24, t: 0.08 },
      { le: -0.94, at: 0.26, chord: 0.1, t: 0.07 },
    ],
    color: DR.top,
  });
  lathe(b, [[-1.05, 0.03], [-1.02, 0.041], [-0.97, 0.04]], DKMET, [0, 0, 0], 10);
  propeller(k, ATTACK_DRONE_PROP_X - 0.02, 0, 0, 0.25, 4, true);
  sensor(k, 0.68, -0.076, 0.046);
  for (const sz of [1, -1]) {
    // trilho duplo de mísseis por dentro, bomba guiada por fora
    const y1 = 0.045;
    box(b, 0.15, 0.05, 0.012, DKMET, [0.06, y1 - 0.02, sz * 0.52]);
    box(b, 0.2, 0.01, 0.07, DKMET, [0.06, y1 - 0.045, sz * 0.52]);
    for (const dz of [-0.026, 0.026]) store(b, 0.07, y1 - 0.068, sz * 0.52 + dz, 0.32, 0.015, BOMB, MSL_NOSE, { fins: 0.03 });
    store(b, 0.05, 0.012, sz * 0.86, 0.38, 0.03, BOMB, BOMB_NOSE, { fins: 0.05, top: 0.09, pylon: DKMET });
  }
  blade(b, 0.1, topAt(body, 0.1), 0.05);
  for (const x of [-0.25, 0.25]) blade(b, x, botAt(body, x), 0.036, false);
  const drop = 0.3;
  k.leg([0.8, -0.05, 0], [0.78, -drop + 0.03, 0], { r: 0.03, w: 0.022, t: 0.01, axis: [0, 0, 1], stow: -1.5, wheels: [[0, 0]] });
  for (const sz of [1, -1]) k.leg([0.0, -0.05, sz * 0.06], [-0.06, -drop + 0.04, sz * 0.27], { r: 0.04, w: 0.026, t: 0.012, axis: [0, 0, 1], stow: -1.5, wheels: [[0, sz * 0.018]] });
  return finishAircraft(k, 0.15, { nozzles: [[-1.08, 0, 0]], tipZ: 1.7, fin: [-0.96, 0.32, 0], gearDrop: drop });
}

// ------------------------------------------------------------------ bombardeiro estratégico

const BM = {
  top: plate('#3b4246'),
  side: plate('#4a5257'),
  belly: plate('#5c6469'),
  lip: plate('#4a5155'),
  radome: composite('#292d30'),
};
const bmPaint = shade(BM.top, BM.side, BM.belly);
/** Asa do bombardeiro (a mesma planta das bombas de `bomberStoresModel`): bordo de ataque da raiz e da ponta. */
export const BOMBER_WING = { rootX: 0.08, rootZ: 0.36, tipX: -0.64, tipZ: 1.24, chordRoot: 0.5, chordTip: 0.17 };

/**
 * Bombardeiro estratégico de asa em flecha (em 1/1,3 do voo): corpo largo e achatado fundido às luvas da asa, nariz longo
 * com para-brisa facetado, quatro motores em duas naceles caixote, deriva alta e o compartimento de bombas com portas que
 * abrem sobre o alvo.
 */
export function buildBomber(): AircraftBuild {
  const k = new AirBuilder();
  const { body: b, accent: a, glass: g } = k.l;
  const body: Sec[] = [
    { x: -1.42, w: 0.02, top: 0.018, bot: 0.014 },
    { x: -1.2, w: 0.07, top: 0.052, bot: 0.046, sq: 2.4 },
    { x: -0.92, w: 0.128, top: 0.086, bot: 0.076, sq: 2.8 },
    { x: -0.45, w: 0.172, top: 0.112, bot: 0.1, sq: 3 },
    { x: 0.15, w: 0.186, top: 0.126, bot: 0.11, sq: 2.8 },
    { x: 0.65, w: 0.162, top: 0.118, bot: 0.1, sq: 2.5, chine: 0.3 },
    { x: 0.98, w: 0.13, top: 0.096, bot: 0.078, chine: 0.5, chineY: -0.2, y: -0.008 },
    { x: 1.2, w: 0.09, top: 0.062, bot: 0.053, chine: 0.55, chineY: -0.2, y: -0.018 },
    { x: 1.38, w: 0.047, top: 0.032, bot: 0.028, chine: 0.45, y: -0.026 },
    { x: 1.52, w: 0, top: 0, bot: 0, y: -0.032 },
  ];
  fuselage(b, body.slice(0, 8), BM.top, { seg: 16, paint: bmPaint, capAft: DKMET });
  fuselage(b, body.slice(7), BM.radome, { seg: 16 });
  bar(b, [1.51, -0.032, 0], [1.59, -0.032, 0], 0.0035, STEEL, 4);
  // cabine: para-brisa facetado com montantes, janelas laterais e dois pilotos atrás do vidro
  const ws: Sec[] = [1.22, 1.14, 1.05, 0.95].map((x, i) => {
    const s = secAt(body, x);
    return { x, w: s.w * [0.5, 0.62, 0.64, 0.56][i]!, top: s.top * 0.25 + [0, 0.024, 0.03, 0.006][i]!, bot: 0.005, y: (s.y ?? 0) + s.top * 0.75 };
  });
  const wsr = [...ws].reverse();
  canopy(g, wsr.slice(1), { seg: 8 });
  fuselage(b, wsr.slice(1), DARK, { arc: [0.03, Math.PI - 0.03], seg: 8, inflate: -0.002 });
  fuselage(b, [{ ...wsr[0]! }, { ...wsr[1]! }], BM.top, { arc: [0.02, Math.PI - 0.02], seg: 8, inflate: 0.001 });
  for (const x of [1.055, 1.14]) fuselage(b, [x - 0.006, x + 0.006].map((q) => ({ ...secAt(wsr, x), x: q })), FRAME, { arc: [0.03, Math.PI - 0.03], inflate: 0.003, seg: 8 });
  for (const [p, q] of [[1.05, 1.14], [1.14, 1.22]] as const) bar(b, [p, topOf(wsr, p), 0], [q, topOf(wsr, q), 0], 0.005, FRAME, 4);
  patch(b, body, 0.875, 0.925, 0.42, 0.66, paint('#1d2428', 'lens'), { n: 1 });
  // faixa curta da nação no dorso, atrás da cabine
  fuselage(a, [0.42, 0.56].map((x) => secAt(body, x)), '#ffffff', { arc: [Math.PI / 2 - 0.75, Math.PI / 2 + 0.75], inflate: 0.002, seg: 8 });
  // receptáculo de reabastecimento e as lombadas de antenas
  patch(b, body, 0.72, 0.83, Math.PI / 2 - 0.2, Math.PI / 2 + 0.2, tone(BM.belly), { both: false, n: 2 });
  fuselage(b, [{ x: -0.2, w: 0.02, top: 0.006, bot: 0.01, y: 0.12 }, { x: 0, w: 0.045, top: 0.026, bot: 0.01, y: 0.122 }, { x: 0.22, w: 0.02, top: 0.006, bot: 0.01, y: 0.124 }], BM.radome, { arc: [0, Math.PI], seg: 6 });
  // luvas: a fuselagem se abre em asa
  k.pair({
    st: [
      { le: 0.95, at: 0.08, chord: 1.95, t: 0.07, off: -0.03 },
      { le: 0.55, at: 0.2, chord: 1.5, t: 0.065, off: -0.026 },
      { le: 0.1, at: 0.4, chord: 0.72, t: 0.075, off: -0.02 },
    ],
    color: bmPaint,
  });
  const W = BOMBER_WING;
  const at = (z: number): WingSt => {
    const u = (z - W.rootZ) / (W.tipZ - W.rootZ);
    return { le: W.rootX + 0.02 + (W.tipX - W.rootX - 0.02) * u, at: z, chord: W.chordRoot + 0.04 + (W.chordTip - W.chordRoot - 0.04) * u, t: 0.078 - 0.016 * u, off: -0.018 + 0.006 * u };
  };
  k.pair({
    st: [at(W.rootZ), at(0.8), at(W.tipZ)],
    color: bmPaint,
    hinge: 0.74,
    bands: [[1.05, 1.15]],
    flaps: [{ a0: 0.44, a1: 0.78, role: 'flap', travel: 0.55 }, { a0: 0.8, a1: 1.04, role: 'ailR', travel: 0.35 }],
  });
  for (const sz of [1, -1]) {
    const pn = shade(BM.lip, BM.lip, BM.belly, { x: -0.86, color: BURNT });
    fuselage(
      b,
      [
        { x: -0.98, w: 0.118, top: 0.044, bot: 0.05, sq: 3.6 },
        { x: -0.7, w: 0.134, top: 0.052, bot: 0.066, sq: 4 },
        { x: -0.42, w: 0.134, top: 0.052, bot: 0.064, sq: 4 },
        { x: -0.27, w: 0.128, top: 0.05, bot: 0.06, sq: 5 },
      ],
      BM.lip,
      { at: [0, -0.1, sz * 0.31], seg: 16, paint: pn, capAft: DARK },
    );
    for (const e of [0.247, 0.373]) {
      intake(b, -0.255, -0.105, sz * e, 0.127, 0.11, BM.lip, 0.05);
      nozzle(b, -1.09, -0.102, sz * e, 0.052, 0.14, 12);
    }
  }
  k.allMoving({
    role: 'stabR',
    travel: 0.3,
    st: [
      { le: -0.95, at: 0.09, chord: 0.31, t: 0.052, off: 0.05 },
      { le: -1.18, at: 0.48, chord: 0.12, t: 0.046, off: 0.065 },
    ],
    color: bmPaint,
  });
  k.surface({
    kind: 'v',
    st: [
      { le: -0.66, at: 0.06, chord: 0.62, t: 0.05 },
      { le: -0.86, at: 0.26, chord: 0.41, t: 0.048 },
      { le: -1.07, at: 0.6, chord: 0.21, t: 0.045 },
    ],
    color: finTip(BM.top, BM.radome, 0.53),
    hinge: 0.74,
    bands: [[0.44, 0.53]],
    flaps: [{ a0: 0.12, a1: 0.43, role: 'rudder', travel: 0.35 }],
  });
  // compartimento de bombas: vão escuro com a carga dentro e as duas portas de chapa
  const by = botAt(body, 0.1);
  box(b, 0.74, 0.012, 0.19, DARK, [0.1, by + 0.0045, 0]);
  for (const dz of [-0.045, 0.045]) for (const x of [-0.08, 0.26]) store(b, x, by + 0.012, dz, 0.3, 0.02, BOMB, BOMB_NOSE, { fins: 0.024 });
  for (const sz of [1, -1])
    k.part(sz > 0 ? 'bayR' : 'bayL', [0.1, by - 0.004, sz * 0.1], [sz, 0, 0], 1.35, (l) => {
      box(l.body, 0.76, 0.006, 0.098, BM.belly, [0.1, by - 0.012, sz * 0.05]);
      for (const x of [-0.2, 0.1, 0.4]) box(l.body, 0.012, 0.006, 0.09, DKMET, [x, by - 0.006, sz * 0.05]);
    });
  blade(b, 0.62, topAt(body, 0.62), 0.036);
  for (const x of [0.75, -0.7]) blade(b, x, botAt(body, x), 0.036, false);
  const drop = 0.28;
  k.leg([1.0, -0.07, 0], [1.02, -drop + 0.03, 0], { r: 0.03, w: 0.02, t: 0.013, axis: [0, 0, 1], stow: -1.5, wheels: [[0, 0.022], [0, -0.022]], door: { size: [0.18, 0.07, 0.005], at: [0.95, -0.105, 0.045], color: BM.belly } });
  for (const sz of [1, -1])
    k.leg([-0.15, -0.06, sz * 0.19], [-0.17, -drop + 0.036, sz * 0.19], {
      r: 0.036,
      w: 0.024,
      t: 0.018,
      axis: [0, 0, 1],
      stow: -1.5,
      wheels: [[0.05, 0.03], [0.05, -0.03], [-0.05, 0.03], [-0.05, -0.03]],
      door: { size: [0.22, 0.09, 0.005], at: [-0.1, -0.13, sz * 0.245], color: BM.belly },
    });
  return finishAircraft(k, 0.2, {
    nozzles: [
      [-1.09, -0.102, 0.247],
      [-1.09, -0.102, -0.247],
      [-1.09, -0.102, 0.373],
      [-1.09, -0.102, -0.373],
    ],
    tipZ: 1.24,
    fin: [-1.25, 0.61, 0],
    gearDrop: drop,
  });
}
const topOf = (secs: Sec[], x: number) => topAt(secs, x) + 0.002;

/**
 * Bombas guiadas sob as asas e as luvas do bombardeiro (mesmo referencial de `airframe('bomber')`): corpo verde-escuro,
 * ogiva, asas dobradas e cabide. Modelo à parte: some na volta, depois que a esquadrilha despejou a carga.
 */
export function buildBomberStores(): ModelLayers {
  const l = layers();
  const lead = (z: number) => BOMBER_WING.rootX + ((BOMBER_WING.tipX - BOMBER_WING.rootX) * (z - BOMBER_WING.rootZ)) / (BOMBER_WING.tipZ - BOMBER_WING.rootZ);
  for (const sz of [1, -1])
    for (const [x, z] of [
      [lead(0.6) - 0.13, 0.6],
      [lead(0.8) - 0.1, 0.8],
      [lead(0.99) - 0.07, 0.99],
    ] as const) {
      store(l.body, x, -0.086, sz * z, 0.4, 0.036, BOMB, BOMB_NOSE, { fins: 0.056, top: -0.022, pylon: BM.lip });
      // asas planadoras dobradas e a cinta do cabide
      box(l.body, 0.16, 0.006, 0.02, BOMB_NOSE, [x - 0.02, -0.05, sz * z]);
    }
  return finishAir(l.build(), 0.2);
}

// ------------------------------------------------------------------ cargueiros

const CG = {
  white: plate('#dfe2e3'),
  belly: plate('#b9bec1'),
  grey: plate('#a9aeb1'),
  dark: metal('#2a2d30'),
  steel: metal('#80868b'),
  prop: metal('#1d1f21'),
  nozzle: hot('#5a5550'),
  intake: plate('#c7cbcd'),
};
const cgPaint = (_c: THREE.Vector3, n: THREE.Vector3) => (n.y < -0.4 ? CG.belly : CG.white);

/** Hélice de seis pás em disco (eixo em x) com o cubo em cone. */
function prop6(b: PartBuilder, x: number, y: number, z: number, r: number): void {
  b.cyl(0, 0.035, 0.08, CG.prop, [x + 0.04, y, z], [0, 0, -Math.PI / 2], 10);
  for (let k = 0; k < 6; k++) {
    const ang = (k / 6) * Math.PI * 2 + 0.3;
    b.box(0.008, r, 0.04, CG.prop, [x, y + Math.cos(ang) * r * 0.5, z + Math.sin(ang) * r * 0.5], [ang, 0, 0.14]);
  }
}

/** Janelas da cabine de comando: para-brisa em faixa e as laterais, sobre o nariz. */
function cockpitGlass(g: PartBuilder, body: Sec[], x0: number, x1: number, h: number): void {
  const secs: Sec[] = [x1, (x0 + x1) / 2, x0].map((x, i) => {
    const s = secAt(body, x);
    return { x, w: s.w * 0.96, top: s.top * 0.12 + [0, h, h * 0.7][i]!, bot: 0.004, y: (s.y ?? 0) + s.top * 0.6 };
  });
  canopy(g, secs.reverse(), { seg: 8 });
}

/**
 * Cargueiro turboélice das eras 1 e 2 (nariz para +x, em 1/1,7 do voo): fuselagem cilíndrica de barriga chata, nariz
 * redondo e curto, asa alta reta com dois turboélices de hélice de seis pás, carenagens do trem nas laterais e cauda
 * que sobe com a rampa; empenagem convencional (estabilizador na fuselagem). Branco-gelo, barriga cinza; a nação na
 * deriva.
 */
export function buildTurbopropCargo(): AircraftBuild {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const body: Sec[] = [
    { x: -1.06, w: 0.022, top: 0.03, bot: 0.012, y: 0.07 },
    { x: -0.95, w: 0.05, top: 0.05, bot: 0.03, y: 0.06 },
    { x: -0.7, w: 0.09, top: 0.08, bot: 0.06, y: 0.03, sq: 2.3 },
    { x: -0.45, w: 0.112, top: 0.106, bot: 0.1, y: 0.005, sq: 2.5 },
    { x: 0.4, w: 0.114, top: 0.11, bot: 0.104, sq: 2.6 },
    { x: 0.8, w: 0.11, top: 0.104, bot: 0.1, sq: 2.4 },
    { x: 0.96, w: 0.09, top: 0.084, bot: 0.08, y: -0.006 },
    { x: 1.06, w: 0.058, top: 0.05, bot: 0.05, y: -0.012 },
    { x: 1.11, w: 0, top: 0, bot: 0, y: -0.016 },
  ];
  fuselage(b, body, CG.white, { seg: 14, paint: cgPaint });
  cockpitGlass(g, body, 0.9, 1.02, 0.03);
  for (const sz of [1, -1]) for (let k = 0; k < 4; k++) g.box(0.03, 0.026, 0.004, '#ffffff', [0.62 - k * 0.12, 0.04, sz * 0.112]);
  // carenagens do trem nas laterais (sponsons)
  for (const sz of [1, -1])
    fuselage(
      b,
      [
        { x: -0.25, w: 0.01, top: 0.03, bot: 0.03 },
        { x: -0.12, w: 0.04, top: 0.05, bot: 0.05, sq: 2.6 },
        { x: 0.22, w: 0.04, top: 0.05, bot: 0.05, sq: 2.6 },
        { x: 0.32, w: 0.01, top: 0.03, bot: 0.03 },
      ],
      CG.white,
      { at: [0, -0.07, sz * 0.105], seg: 8, paint: cgPaint },
    );
  // asa alta, reta e longa, afilada fora das naceles, com a carenagem sobre a fuselagem
  wing(
    b,
    [
      { le: 0.25, at: 0.05, chord: 0.3, t: 0.13, off: 0.11 },
      { le: 0.25, at: 0.45, chord: 0.29, t: 0.13, off: 0.112 },
      { le: 0.18, at: 1.3, chord: 0.15, t: 0.1, off: 0.13 },
    ],
    CG.white,
    { paint: cgPaint },
  );
  fuselage(
    b,
    [
      { x: -0.1, w: 0.04, top: 0.01, bot: 0.01, y: 0.1 },
      { x: 0.05, w: 0.08, top: 0.03, bot: 0.01, y: 0.1, sq: 2.6 },
      { x: 0.25, w: 0.07, top: 0.03, bot: 0.01, y: 0.1, sq: 2.6 },
      { x: 0.32, w: 0.03, top: 0.01, bot: 0.01, y: 0.1 },
    ],
    CG.white,
    { seg: 8, arc: [0, Math.PI] },
  );
  // turboélices: nacele sob a asa, escape em cima, hélice
  for (const sz of [1, -1]) {
    const z = sz * 0.42;
    nacelle(
      b,
      [
        [-0.2, 0.02],
        [-0.05, 0.05],
        [0.25, 0.056],
        [0.34, 0.046],
      ],
      CG.white,
      [0, 0.08, z],
      { seg: 10, sy: 1.15 },
    );
    nacelle(
      b,
      [
        [-0.04, 0.012],
        [0.0, 0.016],
        [0.04, 0.012],
      ],
      CG.dark,
      [0.0, 0.135, z],
      { seg: 6, mouthAft: VOID },
    );
    prop6(b, 0.37, 0.08, z, 0.21);
  }
  // empenagem convencional: estabilizador na fuselagem, deriva com o leme; a nação na deriva
  wing(
    b,
    [
      { le: -0.78, at: 0.03, chord: 0.24, t: 0.09, off: 0.07 },
      { le: -0.92, at: 0.42, chord: 0.12, t: 0.08, off: 0.075 },
    ],
    CG.white,
    { paint: cgPaint },
  );
  wing(
    a,
    [
      { le: -0.66, at: 0.08, chord: 0.36, t: 0.09 },
      { le: -0.86, at: 0.42, chord: 0.18, t: 0.08 },
    ],
    '#ffffff',
    { kind: 'v', y: 0.06 },
  );
  wing(
    b,
    [
      { le: -0.4, at: 0.07, chord: 0.3, t: 0.04 },
      { le: -0.66, at: 0.1, chord: 0.04, t: 0.04 },
    ],
    CG.white,
    { kind: 'v', y: 0.06 },
  );
  // contorno da rampa e da porta de carga
  b.box(0.3, 0.004, 0.16, CG.grey, [-0.6, botAt(body, -0.6) + 0.04, 0], [0, 0, 0.18]);
  // trem: bequilha e as rodas sob as carenagens
  const gl = layers();
  const gb = gl.body;
  const drop = 0.2;
  rod(gb, [0.88, botAt(body, 0.88), 0], [0.88, -drop + 0.025, 0], 0.01, CG.steel);
  wheel(gb, [0.88, -drop + 0.024, 0], 0.024, 0.02, CG.steel);
  for (const sz of [1, -1]) for (const dx of [-0.06, 0.14]) wheel(gb, [dx, -drop + 0.03, sz * 0.105], 0.03, 0.03, CG.steel);
  for (const sz of [1, -1]) gb.box(0.26, 0.05, 0.01, CG.steel, [0.04, -drop + 0.06, sz * 0.105]);
  return { layers: finishAir(l.build(), 0.16), parts: [], legs: [wholeGear(gl.build(), drop)], anchors: { nozzles: [[0.0, 0.135, 0.42]], tipZ: 1.3, fin: [-0.9, 0.5, 0], gearDrop: drop } };
}

/** Turbofan em pilone: nacele com a boca de entrada, o aro na cor da nação (opcional) e o cone de saída. */
function cargoFan(b: PartBuilder, a: PartBuilder | null, x: number, y: number, z: number, r: number, len: number, color: string): void {
  nacelle(
    b,
    [
      [-len * 0.5, r * 0.62],
      [-len * 0.3, r * 0.92],
      [len * 0.3, r],
      [len * 0.5, r * 0.96],
    ],
    color,
    [x, y, z],
    { seg: 12, mouthFwd: VOID },
  );
  nacelle(
    b,
    [
      [-len * 0.5 - 0.07, r * 0.15],
      [-len * 0.5, r * 0.5],
    ],
    CG.nozzle,
    [x, y, z],
    { seg: 10 },
  );
  b.cyl(r * 0.28, r * 0.28, 0.01, CG.steel, [x + len * 0.5 - 0.004, y, z], [0, 0, Math.PI / 2], 10);
  if (a) a.cyl(r * 1.01, r * 1.01, 0.03, '#ffffff', [x + len * 0.38, y, z], [0, 0, Math.PI / 2], 12);
}

/**
 * Cargueiro pesado civil das eras 3 e 4 (transporte comercial; nariz para +x, em 1/2 do voo, já esticado): bimotor de
 * asa baixa enflechada, fuselagem longa e redonda de cabine alta, dois turbofans grandes sob as asas, empenagem
 * convencional enflechada e porta de carga lateral. Branco com barriga cinza; a nação na deriva e nos aros dos motores.
 * Longe do transporte militar: asa baixa, dois motores, cauda baixa, branco.
 */
export function buildHeavyCargo(): AircraftBuild {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const body: Sec[] = [
    { x: -1.62, w: 0.02, top: 0.03, bot: 0.01, y: 0.1 },
    { x: -1.45, w: 0.08, top: 0.1, bot: 0.05, y: 0.07 },
    { x: -1.1, w: 0.17, top: 0.18, bot: 0.15, y: 0.025, sq: 2.1 },
    { x: -0.8, w: 0.2, top: 0.205, bot: 0.2, sq: 2.1 },
    { x: 0.9, w: 0.2, top: 0.205, bot: 0.2, sq: 2.1 },
    { x: 1.2, w: 0.185, top: 0.2, bot: 0.17, y: -0.01, sq: 2 },
    { x: 1.4, w: 0.13, top: 0.15, bot: 0.11, y: -0.03 },
    { x: 1.52, w: 0.06, top: 0.07, bot: 0.05, y: -0.045 },
    { x: 1.56, w: 0, top: 0, bot: 0, y: -0.05 },
  ];
  fuselage(b, body, CG.white, { seg: 16, paint: cgPaint });
  cockpitGlass(g, body, 1.28, 1.44, 0.04);
  for (const sz of [1, -1]) for (let k = 0; k < 5; k++) g.box(0.03, 0.03, 0.004, '#ffffff', [1.12 - k * 0.07, 0.07, sz * 0.198]);
  // porta de carga lateral (contorno) e a faixa da nação ao longo do corpo
  b.box(0.36, 0.22, 0.004, CG.grey, [-0.7, 0.02, 0.201]);
  fuselage(a, body.slice(2, 6), '#ffffff', { arc: [-0.12, 0.02], inflate: 0.003, seg: 16 });
  fuselage(a, body.slice(2, 6), '#ffffff', { arc: [Math.PI - 0.02, Math.PI + 0.12], inflate: 0.003, seg: 16 });
  // asa baixa enflechada com quebra na raiz e diedro, e a carenagem da raiz
  wing(
    b,
    [
      { le: 0.5, at: 0.12, chord: 0.86, t: 0.12, off: -0.15 },
      { le: 0.22, at: 0.62, chord: 0.5, t: 0.11, off: -0.11 },
      { le: -0.48, at: 1.7, chord: 0.17, t: 0.09, off: -0.02 },
    ],
    CG.white,
    { paint: cgPaint },
  );
  wing(
    b,
    [
      { le: -0.5, at: 0, chord: 0.14, t: 0.08 },
      { le: -0.6, at: 0.22, chord: 0.08, t: 0.07 },
    ],
    CG.white,
    { kind: 'v', y: -0.03, z: 1.7, mirror: false, cant: 0.25 },
  );
  wing(
    b,
    [
      { le: -0.5, at: 0, chord: 0.14, t: 0.08 },
      { le: -0.6, at: 0.22, chord: 0.08, t: 0.07 },
    ],
    CG.white,
    { kind: 'v', y: -0.03, z: -1.7, mirror: false, cant: -0.25 },
  );
  // dois turbofans grandes sob as asas, em pilones
  for (const sz of [1, -1]) {
    const z = sz * 0.62;
    b.box(0.32, 0.08, 0.025, CG.white, [0.16, -0.12, z]);
    cargoFan(b, a, 0.3, -0.2, z, 0.1, 0.46, CG.intake);
  }
  // empenagem convencional enflechada
  wing(
    b,
    [
      { le: -1.08, at: 0.05, chord: 0.36, t: 0.09, off: 0.06 },
      { le: -1.4, at: 0.64, chord: 0.13, t: 0.08, off: 0.1 },
    ],
    CG.white,
    { paint: cgPaint },
  );
  wing(
    a,
    [
      { le: -0.98, at: 0.14, chord: 0.5, t: 0.1 },
      { le: -1.22, at: 0.5, chord: 0.3, t: 0.09 },
      { le: -1.45, at: 0.86, chord: 0.17, t: 0.08 },
    ],
    '#ffffff',
    { kind: 'v', y: 0.06 },
  );
  // trem: bequilha e dois trucks de quatro rodas sob a raiz da asa
  const gl = layers();
  const gb = gl.body;
  const drop = 0.3;
  rod(gb, [1.25, botAt(body, 1.25), 0], [1.25, -drop + 0.03, 0], 0.012, CG.steel);
  for (const dz of [-0.025, 0.025]) wheel(gb, [1.25, -drop + 0.028, dz], 0.028, 0.02, CG.steel);
  for (const sz of [1, -1]) {
    rod(gb, [0.05, -0.15, sz * 0.2], [0.05, -drop + 0.04, sz * 0.2], 0.016, CG.steel);
    for (const dx of [-0.06, 0.06]) for (const dz of [-0.03, 0.03]) wheel(gb, [0.05 + dx, -drop + 0.034, sz * 0.2 + dz], 0.034, 0.024, CG.steel);
  }
  return {
    layers: finishAir(l.build(), 0.2),
    parts: [],
    legs: [wholeGear(gl.build(), drop)],
    anchors: {
      nozzles: [
        [0.02, -0.2, 0.62],
        [0.02, -0.2, -0.62],
      ],
      tipZ: 1.75,
      fin: [-1.52, 0.92, 0],
      gearDrop: drop,
    },
  };
}

// ------------------------------------------------------------------ transporte estratégico (C-5)

const AL = {
  top: plate('#565d60'),
  side: plate('#61686b'),
  belly: plate('#7b8285'),
  cowl: plate('#6d7477'),
  dark: plate('#3f4648'),
};
const alPaint = shade(AL.top, AL.side, AL.belly);

/**
 * Transporte estratégico militar (o C-5 dos paraquedistas; em 1/2 do voo): fuselagem enorme de barriga chata, o convés da
 * cabine em cima do nariz que abre inteiro, asa alta enflechada com anédro, quatro turbofans de grande diâmetro, cauda em T
 * e quatro trucks de rodas. A rampa traseira abre no lançamento.
 */
export function buildStrategicAirlifter(): AircraftBuild {
  const k = new AirBuilder();
  const { body: b, accent: a, glass: g } = k.l;
  const body: Sec[] = [
    { x: -1.66, w: 0.03, top: 0.034, bot: 0.014, y: 0.19 },
    { x: -1.42, w: 0.1, top: 0.09, bot: 0.05, y: 0.15, sq: 2.3 },
    { x: -1.1, w: 0.185, top: 0.165, bot: 0.125, y: 0.065, sq: 2.7 },
    { x: -0.78, w: 0.225, top: 0.22, bot: 0.2, sq: 3 },
    { x: -0.2, w: 0.23, top: 0.222, bot: 0.21, sq: 3.1 },
    { x: 0.85, w: 0.23, top: 0.222, bot: 0.21, sq: 3 },
    { x: 1.12, w: 0.216, top: 0.21, bot: 0.196, y: -0.008, sq: 2.6 },
    { x: 1.3, w: 0.19, top: 0.178, bot: 0.178, y: -0.02, sq: 2.35 },
    { x: 1.45, w: 0.145, top: 0.128, bot: 0.14, y: -0.038, sq: 2.15 },
    { x: 1.54, w: 0.094, top: 0.078, bot: 0.092, y: -0.054 },
    { x: 1.59, w: 0.045, top: 0.036, bot: 0.045, y: -0.063 },
    { x: 1.605, w: 0, top: 0, bot: 0, y: -0.066 },
  ];
  fuselage(b, body, AL.top, { seg: 18, paint: alPaint });
  // convés superior: da cabine até a raiz da asa, com o para-brisa em faixa e montantes
  const hump: Sec[] = [0.42, 0.7, 1.0, 1.21, 1.34].map((x, i) => {
    const s = secAt(body, x);
    return { x, w: s.w * [0.42, 0.62, 0.66, 0.64, 0.56][i]!, top: [0.035, 0.07, 0.082, 0.08, 0.026][i]! + s.top * 0.2, bot: 0.02, y: (s.y ?? 0) + s.top * 0.68 };
  });
  fuselage(b, hump, AL.top, { seg: 10, arc: [0, Math.PI], paint: alPaint, capFwd: AL.top });
  const win = [1.215, 1.275, 1.328].map((x) => secAt(hump, x));
  const wa = 0.62;
  fuselage(b, win, DARK, { arc: [wa, Math.PI - wa], inflate: 0.005, seg: 8 });
  fuselage(g, win, '#ffffff', { arc: [wa, Math.PI - wa], inflate: 0.007, seg: 8 });
  // moldura e quatro montantes, assentados na curva do vidro
  for (const [x, d] of [[1.212, 0.006], [1.331, 0.006]] as const) fuselage(b, [x - d, x + d].map((q) => secAt(hump, q)), FRAME, { arc: [wa - 0.03, Math.PI - wa + 0.03], inflate: 0.008, seg: 8 });
  for (let i = 0; i <= 4; i++) {
    const t = wa + ((Math.PI - 2 * wa) * i) / 4;
    const q = (s: Sec): V3 => [s.x, (s.y ?? 0) + (s.top + 0.008) * Math.sin(t), (s.w + 0.008) * Math.cos(t)];
    bar(b, q(win[0]!), q(win[2]!), 0.004, FRAME, 4);
  }
  // junta do nariz basculante, portas laterais e janelinhas do convés
  fuselage(b, [1.097, 1.105].map((x) => secAt(body, x)), tone(AL.side, 0.6), { inflate: 0.002, seg: 18 });
  patch(b, body, -0.66, -0.575, -0.32, 0.16, tone(AL.side));
  patch(b, body, 0.91, 0.97, -0.24, 0.16, tone(AL.side));
  for (const sz of [1, -1]) {
    // carenagens das rodas: caixa longa de cantos chanfrados
    fuselage(
      b,
      [
        { x: -0.52, w: 0.02, top: 0.04, bot: 0.03 },
        { x: -0.36, w: 0.07, top: 0.086, bot: 0.078, sq: 3.2 },
        { x: 0.42, w: 0.07, top: 0.086, bot: 0.078, sq: 3.2 },
        { x: 0.6, w: 0.02, top: 0.04, bot: 0.03 },
      ],
      AL.side,
      { at: [0, -0.155, sz * 0.205], seg: 10, paint: alPaint },
    );
  }
  // faixa da nação no flanco, atrás da asa
  for (const c of [0, Math.PI]) fuselage(a, [-0.98, -0.84].map((x) => secAt(body, x)), '#ffffff', { arc: [c - 0.75, c + 0.75], inflate: 0.0025, seg: 6 });
  const W: WingSt[] = [
    { le: 0.48, at: 0.1, chord: 0.78, t: 0.12, off: 0.21 },
    { le: 0.3, at: 0.5, chord: 0.6, t: 0.11, off: 0.19 },
    { le: -0.45, at: 1.7, chord: 0.2, t: 0.09, off: 0.06 },
  ];
  k.pair({ st: W, color: alPaint, hinge: 0.76, flaps: [{ a0: 0.26, a1: 0.7, role: 'flap', travel: 0.6 }, { a0: 0.72, a1: 1.14, role: 'flap', travel: 0.6 }, { a0: 1.18, a1: 1.62, role: 'ailR', travel: 0.32 }] });
  fuselage(
    b,
    [
      { x: -0.42, w: 0.05, top: 0.012, bot: 0.01, y: 0.205 },
      { x: -0.12, w: 0.14, top: 0.056, bot: 0.01, y: 0.208, sq: 2.8 },
      { x: 0.34, w: 0.135, top: 0.06, bot: 0.01, y: 0.208, sq: 2.8 },
      { x: 0.52, w: 0.06, top: 0.03, bot: 0.01, y: 0.208 },
    ],
    AL.top,
    { seg: 8, arc: [0, Math.PI] },
  );
  const nozzles: V3[] = [];
  for (const sz of [1, -1])
    for (const zz of [0.62, 1.12]) {
      const u = (zz - 0.5) / 1.2;
      const le = 0.3 - 0.75 * u;
      const wy = 0.19 - 0.13 * u;
      const y = wy - 0.155;
      // pilone enflechado, à frente do bordo de ataque
      slab(b, [{ le: le + 0.17, at: y + 0.06, chord: 0.3, t: 0.07 }, { le: le + 0.02, at: wy + 0.012, chord: 0.34, t: 0.06 }], 0, 1, y + 0.06, wy + 0.012, AL.side, { kind: 'v', z: sz * zz });
      turbofan(k, le + 0.1, y, sz * zz, 0.082, 0.36, AL.cowl, AL.dark, STEEL);
      // carenagens dos trilhos do flap
      box(b, 0.2, 0.022, 0.018, AL.side, [le - 0.42 + 0.12 * u, wy - 0.022, sz * (zz + 0.14)], [0, 0, 0.08]);
      nozzles.push([le - 0.12, y, sz * zz]);
    }
  k.surface({
    kind: 'v',
    y: 0.1,
    st: [
      { le: -0.94, at: 0.12, chord: 0.58, t: 0.1 },
      { le: -1.18, at: 0.4, chord: 0.4, t: 0.09 },
      { le: -1.44, at: 0.9, chord: 0.27, t: 0.09 },
    ],
    color: AL.top,
    hinge: 0.72,
    bands: [[0.62, 0.76]],
    flaps: [{ a0: 0.2, a1: 0.5, role: 'rudder', travel: 0.35 }, { a0: 0.515, a1: 0.61, role: 'rudder', travel: 0.35 }],
  });
  // carenagem do encontro do T
  fuselage(b, [{ x: -1.8, w: 0.006, top: 0.006, bot: 0.006, y: 1.01 }, { x: -1.55, w: 0.034, top: 0.034, bot: 0.03, y: 1.01 }, { x: -1.36, w: 0.03, top: 0.03, bot: 0.028, y: 1.01 }, { x: -1.28, w: 0, top: 0, bot: 0, y: 1.01 }], AL.top, { seg: 8 });
  k.pair({
    st: [
      { le: -1.36, at: 0.02, chord: 0.34, t: 0.08, off: 1.015 },
      { le: -1.63, at: 0.64, chord: 0.14, t: 0.07, off: 0.99 },
    ],
    color: alPaint,
    hinge: 0.72,
    flaps: [{ a0: 0.06, a1: 0.58, role: 'stabR', travel: 0.35 }],
  });
  // rampa traseira: vão escuro sob a cauda e a chapa que desce no lançamento
  const rx0 = -0.74;
  const rx1 = -1.2;
  const ry0 = botAt(body, rx0);
  const ry1 = botAt(body, rx1);
  const ra = Math.atan2(ry1 - ry0, rx1 - rx0);
  const rl = Math.hypot(rx1 - rx0, ry1 - ry0);
  const rot: V3 = [0, 0, ra - Math.PI];
  box(b, rl, 0.008, 0.25, DARK, [(rx0 + rx1) / 2, (ry0 + ry1) / 2 - 0.001, 0], rot);
  k.part('ramp', [rx0, ry0 - 0.004, 0], [0, 0, 1], 0.62, (l) => {
    box(l.body, rl, 0.01, 0.26, AL.belly, [(rx0 + rx1) / 2, (ry0 + ry1) / 2 - 0.008, 0], rot);
    for (const dz of [-0.08, 0, 0.08]) box(l.body, rl * 0.94, 0.006, 0.012, AL.dark, [(rx0 + rx1) / 2, (ry0 + ry1) / 2 - 0.0145, dz], rot);
  });
  blade(b, 0.2, 0.27, 0.05);
  for (const x of [0.7, -0.55]) blade(b, x, botAt(body, x), 0.04, false);
  const drop = 0.34;
  k.leg([1.16, -0.17, 0], [1.18, -drop + 0.032, 0], { r: 0.032, w: 0.022, t: 0.016, axis: [0, 0, 1], stow: -1.5, wheels: [[0, 0.045], [0, 0.017], [0, -0.017], [0, -0.045]] });
  for (const sz of [1, -1])
    for (const x of [-0.18, 0.22])
      k.leg([x, -0.2, sz * 0.205], [x, -drop + 0.038, sz * 0.205], { r: 0.038, w: 0.028, t: 0.022, axis: [1, 0, 0], stow: sz * 1.5, wheels: [[0.055, 0.036], [0.055, -0.036], [-0.055, 0.036], [-0.055, -0.036]] });
  return finishAircraft(k, 0.21, { nozzles, tipZ: 1.7, fin: [-1.5, 1.06, 0], gearDrop: drop });
}

/** Escala as três camadas; os padrões no espaço da peça (painéis e camuflagem) acompanham o tamanho. */
export function scaled(m: ModelLayers, k: number): ModelLayers {
  for (const geo of [m.body, m.accent, m.glass])
    if (geo.getAttribute('position')) {
      geo.scale(k, k, k);
      geo.computeBoundingSphere();
      geo.boundingBox = null;
      for (const name of ['aPanel', 'aCamo']) {
        const at = geo.getAttribute(name);
        if (at) for (let i = 0; i < at.count; i++) at.setX(i, at.getX(i) / k);
      }
    }
  return m;
}
