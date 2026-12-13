import * as THREE from 'three';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { finishPart } from './soldierPrims.ts';
import { VOID, botAt, canopy, composite, fuselage, halfWidthAt, hot, metal, nacelle, rod, secAt, skin, topAt, wheel, wing, type Sec, type V3 } from './aeroKit.ts';

/**
 * Aeronaves redesenhadas (14/12, `docs/FORCA_AEREA_REDESENHO.md`). Todas com o nariz para +x, no mesmo referencial e
 * escala dos modelos antigos de `military.ts` (a camada aérea aplica a escala de voo e a do pátio).
 *
 * Cada modelo devolve as camadas e, à parte, o trem de pouso (`gear`), que só aparece no pátio, na corrida da decolagem
 * e no pouso. As âncoras (`AirAnchors`) dizem onde ficam bocais, pontas das asas e o topo da deriva, para o brilho do
 * motor, as luzes de navegação e as trilhas sem números soltos na camada aérea.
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
}

export interface AircraftBuild {
  layers: ModelLayers;
  gear: ModelLayers;
  anchors: AirAnchors;
}

const finish = (l: { body: PartBuilder; accent: PartBuilder; glass: PartBuilder; build: () => ModelLayers }): ModelLayers => {
  const m = l.build();
  finishPart(m.body);
  return m;
};

// ------------------------------------------------------------------ caça leve (geração 1)

/** Pintura do caça leve: dorso em dois verdes (camuflagem em facetas), barriga cinza-claro, metal e radome. */
const LF = {
  green: skin('#4b5640'),
  olive: skin('#6f6e52'),
  dark: skin('#383f32'),
  belly: skin('#a9aea6'),
  grey: skin('#8d938b'),
  radome: composite('#3b4038'),
  metal: metal('#2c2f31'),
  steel: metal('#6f757b'),
  nozzle: hot('#4a4440'),
};

/** Camuflagem do dorso: faixas largas que cruzam o avião em diagonal, verde e oliva; barriga clara. */
function lfCamo(c: THREE.Vector3, n: THREE.Vector3): string {
  if (n.y < -0.25) return LF.belly;
  // três tons em manchas largas e irregulares (duas ondas cruzadas), iguais dos dois lados
  const z = Math.abs(c.z);
  const v = Math.sin(c.x * 6.5 + z * 8 + 0.6) + 0.7 * Math.sin(c.x * 2.9 - z * 4.6 + 1.7);
  return v > 0.55 ? LF.olive : v < -0.75 ? LF.dark : LF.green;
}

/**
 * Caça leve bimotor da primeira geração (piloto do redesenho). Referência de forma: caças leves dos anos 70 (nariz de
 * tubarão longo e achatado, asa pequena trapezoidal baixa, extensões da raiz, dois motores lado a lado e
 * estabilizadores baixos), com desenho próprio. O que o diferencia de longe: nariz muito longo e fino, asa pequena bem
 * atrás, traseira larga e chata dos dois motores, mísseis nas pontas.
 */
export function buildLightFighter(): AircraftBuild {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const body: Sec[] = [
    { x: -0.98, w: 0.1, top: 0.058, bot: 0.058, sq: 2.6 },
    { x: -0.86, w: 0.112, top: 0.064, bot: 0.066, sq: 2.8 },
    { x: -0.55, w: 0.122, top: 0.07, bot: 0.078, sq: 2.8 },
    { x: -0.2, w: 0.116, top: 0.076, bot: 0.084, sq: 2.6 },
    { x: 0.1, w: 0.1, top: 0.082, bot: 0.082, sq: 2.3 },
    { x: 0.3, w: 0.088, top: 0.088, bot: 0.076, sq: 2.1, chine: 0.15 },
    { x: 0.48, w: 0.082, top: 0.084, bot: 0.068, sq: 2, chine: 0.3, chineY: -0.15 },
    { x: 0.66, w: 0.072, top: 0.068, bot: 0.058, chine: 0.45, chineY: -0.2, y: -0.004 },
    { x: 0.84, w: 0.054, top: 0.046, bot: 0.042, chine: 0.65, chineY: -0.2, y: -0.01 },
    { x: 1.0, w: 0.034, top: 0.026, bot: 0.024, chine: 0.75, chineY: -0.15, y: -0.016 },
    { x: 1.1, w: 0.013, top: 0.01, bot: 0.009, chine: 0.6, y: -0.02 },
    { x: 1.15, w: 0, top: 0, bot: 0, y: -0.021 },
  ];
  fuselage(b, body.slice(0, 10), LF.green, { seg: 14, paint: lfCamo, capAft: LF.metal });
  // radome do nariz em compósito escuro
  fuselage(b, body.slice(9), LF.radome, { seg: 14 });
  rod(b, [1.15, -0.021, 0], [1.29, -0.021, 0], 0.005, LF.steel, 4);

  // capota: para-brisa e bolha moldados sobre o dorso (nascem e morrem na fuselagem)
  const cx = [0.74, 0.68, 0.6, 0.5, 0.4, 0.3, 0.22];
  const bulge = [0.0, 0.03, 0.05, 0.058, 0.052, 0.034, 0.0];
  const cs: Sec[] = cx.map((x, i) => {
    const s = secAt(body, x);
    return { x, w: s.w * 0.62, top: s.top * 0.3 + bulge[i]!, bot: 0.01, y: (s.y ?? 0) + s.top * 0.72 };
  });
  canopy(g, [...cs].reverse());
  // arco do para-brisa e a lombada atrás da cabine até a deriva
  const arch = (x: number) => {
    const s = secAt(cs.slice().reverse(), x);
    fuselage(
      b,
      [0, 0.012].map((d) => ({ ...s, x: x + d - 0.006 })),
      LF.metal,
      { arc: [0.02, Math.PI - 0.02], inflate: 0.004, seg: 12 },
    );
  };
  arch(0.6);
  const spine: Sec[] = [0.24, 0.05, -0.25, -0.5].map((x, i) => {
    const s = secAt(body, x);
    return { x, w: s.w * (0.3 - i * 0.04), top: s.top * 0.25 + [0.012, 0.02, 0.018, 0.01][i]!, bot: 0.01, y: (s.y ?? 0) + s.top * 0.85 };
  });
  fuselage(b, spine.reverse(), LF.green, { arc: [0, Math.PI], seg: 8, paint: lfCamo });

  // entradas de ar em "D" dos dois lados, atrás da cabine, coladas à fuselagem com a placa separadora
  for (const sz of [1, -1]) {
    const duct: Sec[] = [
      { x: -0.18, w: 0.012, top: 0.04, bot: 0.05, sq: 2.4 },
      { x: 0.04, w: 0.034, top: 0.054, bot: 0.06, sq: 2.8 },
      { x: 0.2, w: 0.04, top: 0.056, bot: 0.058, sq: 3 },
      { x: 0.28, w: 0.038, top: 0.052, bot: 0.054, sq: 3 },
    ];
    fuselage(b, duct, LF.green, { at: [0, -0.014, sz * 0.09], seg: 10, capFwd: VOID, paint: lfCamo });
    b.box(0.06, 0.095, 0.005, LF.grey, [0.272, -0.014, sz * 0.082]);
  }

  // asa trapezoidal baixa, fina, com extensão da raiz (LERX) até a frente da entrada de ar
  wing(
    b,
    [
      { le: 0.24, at: 0.06, chord: 0.62, t: 0.05, off: -0.042 },
      { le: 0.1, at: 0.3, chord: 0.46, t: 0.045, off: -0.042 },
      { le: -0.29, at: 0.78, chord: 0.18, t: 0.038, off: -0.04 },
    ],
    LF.green,
    { paint: lfCamo },
  );
  wing(
    b,
    [
      { le: 0.56, at: 0.06, chord: 0.36, t: 0.03, off: -0.03 },
      { le: 0.28, at: 0.175, chord: 0.08, t: 0.03, off: -0.038 },
    ],
    LF.green,
    { paint: lfCamo },
  );
  // faixa da nação no dorso da asa (perto da ponta) e mísseis nas pontas
  wing(
    a,
    [
      { le: -0.09, at: 0.6, chord: 0.24, t: 0.052, off: -0.04 },
      { le: -0.13, at: 0.66, chord: 0.22, t: 0.052, off: -0.04 },
    ],
    '#ffffff',
    { tipCap: true },
  );
  for (const sz of [1, -1]) {
    const z = sz * 0.8;
    nacelle(
      b,
      [
        [-0.5, 0.01],
        [-0.47, 0.014],
        [0.0, 0.014],
        [0.05, 0.01],
        [0.09, 0],
      ],
      skin('#a9aba4'),
      [-0.04, -0.04, z],
      { seg: 8 },
    );
    for (const [x, sp] of [
      [-0.45, 0.045],
      [-0.02, 0.032],
    ] as const) {
      wing(
        b,
        [
          { le: x, at: 0, chord: 0.06, t: 0.06 },
          { le: x - 0.02, at: sp, chord: 0.04, t: 0.06 },
        ],
        skin('#9a9c95'),
        { kind: 'v', y: -0.04, z, mirror: false },
      );
      wing(
        b,
        [
          { le: x, at: 0, chord: 0.06, t: 0.06 },
          { le: x - 0.02, at: sp, chord: 0.04, t: 0.06 },
        ],
        skin('#9a9c95'),
        { kind: 'v', y: -0.04, z, mirror: false, cant: Math.PI },
      );
    }
    b.box(0.3, 0.012, 0.01, LF.metal, [-0.25, -0.03, z]);
  }

  // estabilizadores baixos (de movimento total), com leve anédro
  wing(
    b,
    [
      { le: -0.66, at: 0.08, chord: 0.3, t: 0.04, off: -0.03 },
      { le: -0.86, at: 0.37, chord: 0.12, t: 0.035, off: -0.05 },
    ],
    LF.green,
    { paint: lfCamo },
  );
  // deriva única enflechada com a quilha dorsal; faixa da nação no topo
  const fin = [
    { le: -0.42, at: 0.05, chord: 0.52, t: 0.05 },
    { le: -0.6, at: 0.2, chord: 0.34, t: 0.045 },
    { le: -0.84, at: 0.5, chord: 0.16, t: 0.04 },
  ];
  wing(b, fin, LF.green, { kind: 'v', paint: lfCamo });
  wing(
    a,
    [
      { le: -0.79, at: 0.4, chord: 0.205, t: 0.052 },
      { le: -0.84, at: 0.5, chord: 0.165, t: 0.052 },
    ],
    '#ffffff',
    { kind: 'v', tipCap: true },
  );
  // leme (faixa escura no bordo de fuga) e farol no topo
  b.box(0.025, 0.012, 0.012, LF.metal, [-1.0, 0.5, 0]);

  // dois bocais lado a lado, com o anel quente e a boca escura
  for (const sz of [1, -1])
    nacelle(
      b,
      [
        [-1.04, 0.044],
        [-0.99, 0.047],
        [-0.95, 0.045],
      ],
      LF.nozzle,
      [0, -0.004, sz * 0.048],
      { seg: 10, mouthAft: VOID },
    );
  // tanque ventral com o pilone
  nacelle(
    b,
    [
      [-0.45, 0],
      [-0.38, 0.036],
      [-0.05, 0.05],
      [0.25, 0.04],
      [0.37, 0],
    ],
    LF.belly,
    [-0.05, -0.15, 0],
    { seg: 10 },
  );
  b.box(0.22, 0.05, 0.012, LF.grey, [-0.08, -0.105, 0]);
  // antenas pequenas e luzes (vermelha/verde nas pontas dos mísseis ficam nos sprites da camada aérea)
  b.box(0.04, 0.03, 0.004, LF.metal, [-0.15, topAt(body, -0.15) + 0.012, 0], [0, 0, -0.5]);
  b.box(0.03, 0.025, 0.004, LF.metal, [0.15, botAt(body, 0.15) - 0.01, 0], [0, 0, 0.5]);

  // trem de pouso (só no chão): triciclo, o do nariz mais alto (o caça senta de nariz para cima)
  const gl = layers();
  const gb = gl.body;
  const drop = 0.19;
  rod(gb, [0.68, botAt(body, 0.68), 0], [0.7, -drop + 0.03, 0], 0.008, LF.steel);
  wheel(gb, [0.7, -drop + 0.025, 0], 0.025, 0.018, LF.steel);
  b.box(0.12, 0.004, 0.03, LF.metal, [0.68, botAt(body, 0.68) + 0.001, 0]);
  for (const sz of [1, -1]) {
    const z = sz * 0.17;
    rod(gb, [-0.12, -0.045, z * 0.7], [-0.14, -drop + 0.035, z], 0.01, LF.steel);
    wheel(gb, [-0.14, -drop + 0.03, z + sz * 0.012], 0.032, 0.022, LF.steel);
    gb.box(0.11, 0.07, 0.004, LF.grey, [-0.12, -0.09, z * 0.86]);
  }
  void halfWidthAt;
  return {
    layers: finish(l),
    gear: finish(gl),
    anchors: {
      nozzles: [
        [-1.04, 0, 0.048],
        [-1.04, 0, -0.048],
      ],
      tipZ: 0.82,
      fin: [-0.92, 0.52, 0],
      gearDrop: drop,
    },
  };
}

// ------------------------------------------------------------------ caça delta com canards (geração 2)

const DC = {
  grey: skin('#7b8388'),
  light: skin('#959ca0'),
  dark: skin('#565e64'),
  belly: skin('#a8aeb1'),
  radome: composite('#50575c'),
  metal: metal('#2d3033'),
  steel: metal('#6f767c'),
  nozzle: hot('#4b4642'),
  store: skin('#b3b6b2'),
};

/** Cinza em dois tons: dorso escuro e laterais/barriga claros (a sombra do avião "some" na pintura), em facetas. */
function dcPaint(c: THREE.Vector3, n: THREE.Vector3): string {
  if (n.y < -0.3) return DC.belly;
  if (n.y > 0.4 && Math.abs(c.z) < 0.2) return DC.dark;
  return DC.grey;
}
/** Asas e empenagem: cinza por cima, claro por baixo (sem o dorso escuro, que riscaria os triângulos longos). */
const dcWing = (_c: THREE.Vector3, n: THREE.Vector3) => (n.y < -0.3 ? DC.belly : DC.grey);

/**
 * Caça monomotor de asa delta com canards (geração 2). Referência de forma: caças leves europeus de delta e canard
 * acoplado, com desenho próprio. Silhueta: asa em delta grande e baixa, canards logo atrás da cabine, entradas de ar
 * laterais sob eles, deriva alta única, um bocal largo. Longe do caça leve: planta triangular cheia (sem a asa
 * pequena e a cauda horizontal), um motor só, nariz mais curto e grosso, cinza.
 */
export function buildDeltaFighter(): AircraftBuild {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const body: Sec[] = [
    { x: -1.1, w: 0.1, top: 0.1, bot: 0.09, sq: 2.1 },
    { x: -0.98, w: 0.128, top: 0.118, bot: 0.11, sq: 2.3 },
    { x: -0.6, w: 0.15, top: 0.13, bot: 0.12, sq: 2.6 },
    { x: -0.2, w: 0.152, top: 0.13, bot: 0.12, sq: 2.7 },
    { x: 0.15, w: 0.135, top: 0.125, bot: 0.115, sq: 2.5 },
    { x: 0.4, w: 0.11, top: 0.118, bot: 0.1, sq: 2.2, chine: 0.2, chineY: -0.2 },
    { x: 0.62, w: 0.09, top: 0.1, bot: 0.085, chine: 0.35, chineY: -0.25, y: -0.004 },
    { x: 0.84, w: 0.068, top: 0.074, bot: 0.064, chine: 0.35, chineY: -0.25, y: -0.01 },
    { x: 1.0, w: 0.046, top: 0.048, bot: 0.042, chine: 0.25, y: -0.016 },
    { x: 1.14, w: 0.022, top: 0.022, bot: 0.02, y: -0.02 },
    { x: 1.22, w: 0, top: 0, bot: 0, y: -0.022 },
  ];
  fuselage(b, body.slice(0, 9), DC.grey, { seg: 14, paint: dcPaint, capAft: DC.metal });
  fuselage(b, body.slice(8), DC.radome, { seg: 14 });
  rod(b, [1.22, -0.022, 0], [1.38, -0.022, 0], 0.005, DC.steel, 4);
  // capota em bolha de uma peça, mais alta e curta que a do caça leve
  const cx = [0.86, 0.8, 0.72, 0.62, 0.52, 0.43, 0.36];
  const bulge = [0, 0.032, 0.058, 0.066, 0.058, 0.034, 0];
  const cs: Sec[] = cx.map((x, i) => {
    const s = secAt(body, x);
    return { x, w: s.w * 0.62, top: s.top * 0.28 + bulge[i]!, bot: 0.01, y: (s.y ?? 0) + s.top * 0.74 };
  });
  canopy(g, [...cs].reverse());
  const arch = secAt([...cs].reverse(), 0.76);
  fuselage(
    b,
    [0, 0.012].map((d) => ({ ...arch, x: 0.754 + d })),
    DC.metal,
    { arc: [0.02, Math.PI - 0.02], inflate: 0.004, seg: 12 },
  );
  // lombada larga do dorso até a deriva (o motor único sob ela)
  const spine: Sec[] = [0.38, 0.1, -0.3, -0.7].map((x, i) => {
    const s = secAt(body, x);
    return { x, w: s.w * [0.32, 0.42, 0.42, 0.3][i]!, top: s.top * 0.2 + [0.012, 0.026, 0.026, 0.014][i]!, bot: 0.01, y: (s.y ?? 0) + s.top * 0.84 };
  });
  fuselage(b, spine.reverse(), DC.dark, { arc: [0, Math.PI], seg: 8, paint: dcPaint });
  // entradas de ar laterais em "D", à frente da asa, sob os canards
  for (const sz of [1, -1]) {
    const duct: Sec[] = [
      { x: -0.25, w: 0.01, top: 0.05, bot: 0.06, sq: 2.4 },
      { x: 0.1, w: 0.046, top: 0.074, bot: 0.074, sq: 2.8 },
      { x: 0.36, w: 0.05, top: 0.07, bot: 0.07, sq: 3.2 },
      { x: 0.44, w: 0.046, top: 0.066, bot: 0.066, sq: 3.2 },
    ];
    fuselage(b, duct, DC.grey, { at: [0, -0.02, sz * 0.12], seg: 10, capFwd: VOID, paint: dcPaint });
    b.box(0.06, 0.13, 0.005, DC.light, [0.43, -0.02, sz * 0.104]);
  }
  // asa em delta com o bordo de ataque quebrado (mais enflechado na raiz) e pontas cortadas com trilho de míssil
  wing(
    b,
    [
      { le: 0.14, at: 0.1, chord: 1.02, t: 0.04, off: -0.05 },
      { le: -0.06, at: 0.3, chord: 0.78, t: 0.036, off: -0.05 },
      { le: -0.6, at: 0.76, chord: 0.22, t: 0.03, off: -0.046 },
    ],
    DC.grey,
    { paint: dcWing },
  );
  // canards: deltas pequenos logo atrás da cabine, acima das entradas de ar
  wing(
    b,
    [
      { le: 0.5, at: 0.13, chord: 0.24, t: 0.035, off: 0.04 },
      { le: 0.37, at: 0.4, chord: 0.09, t: 0.03, off: 0.045 },
    ],
    DC.grey,
    { paint: dcWing },
  );
  // faixa da nação nos canards e no topo da deriva
  wing(
    a,
    [
      { le: 0.4, at: 0.33, chord: 0.12, t: 0.042, off: 0.044 },
      { le: 0.37, at: 0.4, chord: 0.092, t: 0.042, off: 0.045 },
    ],
    '#ffffff',
  );
  // trilhos e mísseis nas pontas, cabides sob a asa com mísseis maiores
  for (const sz of [1, -1]) {
    const z = sz * 0.78;
    b.box(0.26, 0.014, 0.012, DC.metal, [-0.66, -0.05, z]);
    nacelle(
      b,
      [
        [-0.42, 0.009],
        [-0.39, 0.012],
        [0.0, 0.012],
        [0.05, 0.008],
        [0.08, 0],
      ],
      DC.store,
      [-0.42, -0.05, z],
      { seg: 8 },
    );
    const mz = sz * 0.44;
    b.box(0.2, 0.04, 0.012, DC.light, [-0.34, -0.085, mz]);
    nacelle(
      b,
      [
        [-0.3, 0.012],
        [-0.27, 0.017],
        [0.16, 0.017],
        [0.22, 0.01],
        [0.26, 0],
      ],
      DC.store,
      [-0.3, -0.122, mz],
      { seg: 8 },
    );
    for (const [x, sp] of [
      [-0.56, 0.04],
      [-0.16, 0.026],
    ] as const)
      for (const cant of [Math.PI / 2, -Math.PI / 2])
        wing(
          b,
          [
            { le: x, at: 0, chord: 0.06, t: 0.06 },
            { le: x - 0.02, at: sp, chord: 0.04, t: 0.06 },
          ],
          DC.store,
          { kind: 'v', y: -0.122, z: mz, mirror: false, cant },
        );
  }
  // deriva alta e grande, com a ponta cortada e o farol
  wing(
    b,
    [
      { le: -0.5, at: 0.08, chord: 0.6, t: 0.05 },
      { le: -0.68, at: 0.25, chord: 0.42, t: 0.045 },
      { le: -0.96, at: 0.62, chord: 0.17, t: 0.04 },
    ],
    DC.grey,
    { kind: 'v', paint: dcWing },
  );
  wing(
    a,
    [
      { le: -0.905, at: 0.52, chord: 0.205, t: 0.052 },
      { le: -0.96, at: 0.62, chord: 0.17, t: 0.052 },
    ],
    '#ffffff',
    { kind: 'v' },
  );
  b.box(0.05, 0.014, 0.014, DC.metal, [-1.1, 0.62, 0]);
  // bocal único largo: anel quente, pétalas escuras e a boca
  nacelle(
    b,
    [
      [-1.2, 0.085],
      [-1.15, 0.094],
      [-1.1, 0.098],
    ],
    DC.nozzle,
    [0, 0, 0],
    { seg: 14, mouthAft: VOID },
  );
  // pequenas aletas ventrais sob a traseira e a antena do dorso
  for (const sz of [1, -1])
    wing(
      b,
      [
        { le: -0.78, at: 0, chord: 0.2, t: 0.05 },
        { le: -0.86, at: 0.08, chord: 0.1, t: 0.05 },
      ],
      DC.grey,
      { kind: 'v', y: -0.09, z: sz * 0.06, mirror: false, cant: Math.PI - sz * 0.5 },
    );
  b.box(0.05, 0.035, 0.004, DC.metal, [0.25, topAt(body, 0.25) + 0.02, 0], [0, 0, -0.5]);

  // trem de pouso: o do nariz sob a cabine, os principais saindo da fuselagem para fora
  const gl = layers();
  const gb = gl.body;
  const drop = 0.2;
  rod(gb, [0.74, botAt(body, 0.74), 0], [0.76, -drop + 0.03, 0], 0.009, DC.steel);
  wheel(gb, [0.76, -drop + 0.026, 0], 0.026, 0.018, DC.steel);
  for (const sz of [1, -1]) {
    rod(gb, [-0.25, -0.1, sz * 0.12], [-0.28, -drop + 0.035, sz * 0.2], 0.011, DC.steel);
    wheel(gb, [-0.28, -drop + 0.032, sz * 0.212], 0.034, 0.024, DC.steel);
    gb.box(0.13, 0.08, 0.004, DC.light, [-0.25, -0.13, sz * 0.15]);
  }
  return {
    layers: finish(l),
    gear: finish(gl),
    anchors: { nozzles: [[-1.2, 0, 0]], tipZ: 0.8, fin: [-1.08, 0.64, 0], gearDrop: drop },
  };
}

// ------------------------------------------------------------------ drone de reconhecimento (vigas duplas)

const RC = {
  body: skin('#a3a9ad'),
  light: skin('#b4b9bc'),
  belly: skin('#bfc3c5'),
  dark: skin('#6e757a'),
  dome: composite('#c7cbcc'),
  metal: metal('#33373b'),
  steel: metal('#767c81'),
};
const rcPaint = (_c: THREE.Vector3, n: THREE.Vector3) => (n.y < -0.35 ? RC.belly : RC.body);

/**
 * Drone de reconhecimento de vigas duplas (nariz para +x). Linguagem de não tripulado: sem cabine, a frente é a
 * cúpula lisa da antena e a torreta da câmera; corpo curto e gordo (equipamento e combustível), asa alta reta e longa,
 * duas vigas que levam a cauda em "U" invertido (duas derivas ligadas pelo estabilizador) e a hélice propulsora entre
 * elas. Longe dos caças: proporção de planador, sem bico, cauda vazada.
 */
export function buildReconUav(): AircraftBuild {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const pod: Sec[] = [
    { x: -0.5, w: 0.03, top: 0.035, bot: 0.04 },
    { x: -0.42, w: 0.06, top: 0.07, bot: 0.07, sq: 2.2 },
    { x: -0.1, w: 0.085, top: 0.1, bot: 0.085, sq: 2.4 },
    { x: 0.25, w: 0.085, top: 0.11, bot: 0.085, sq: 2.4 },
    { x: 0.5, w: 0.075, top: 0.1, bot: 0.07, sq: 2.2 },
    { x: 0.66, w: 0.058, top: 0.075, bot: 0.05, y: -0.006 },
    { x: 0.76, w: 0.035, top: 0.045, bot: 0.03, y: -0.012 },
    { x: 0.8, w: 0, top: 0, bot: 0, y: -0.014 },
  ];
  fuselage(b, pod.slice(0, 5), RC.body, { seg: 12, paint: rcPaint });
  fuselage(b, pod.slice(4), RC.dome, { seg: 12 });
  // torreta da câmera sob o nariz: base, bola e a janela
  nacelle(
    b,
    [
      [-0.03, 0.02],
      [0, 0.034],
      [0.03, 0.02],
    ],
    RC.metal,
    [0.58, -0.075, 0],
    { seg: 8, sy: 0.5, sz: 1 },
  );
  b.sphere(0.042, RC.light, [0.58, -0.11, 0], [1, 1, 1], 10);
  g.box(0.012, 0.026, 0.032, '#ffffff', [0.62, -0.11, 0]);
  // asa alta reta, longa e afilada, com as pontas viradas para cima (winglets) na cor da nação
  wing(
    b,
    [
      { le: 0.2, at: 0.06, chord: 0.3, t: 0.13, off: 0.1 },
      { le: 0.18, at: 0.32, chord: 0.27, t: 0.12, off: 0.106 },
      { le: 0.12, at: 1.1, chord: 0.15, t: 0.1, off: 0.135 },
    ],
    RC.body,
    { paint: rcPaint },
  );
  for (const sz of [1, -1])
    wing(
      a,
      [
        { le: 0.12, at: 0, chord: 0.15, t: 0.08 },
        { le: 0.06, at: 0.09, chord: 0.09, t: 0.08 },
      ],
      '#ffffff',
      { kind: 'v', y: 0.135, z: sz * 1.1, mirror: false, cant: sz * 0.35 },
    );
  // vigas da cauda: nascem na asa, finas e longas
  for (const sz of [1, -1]) {
    const boom: Sec[] = [
      { x: -1.0, w: 0.016, top: 0.018, bot: 0.016 },
      { x: -0.4, w: 0.02, top: 0.022, bot: 0.022 },
      { x: 0.1, w: 0.024, top: 0.026, bot: 0.026 },
      { x: 0.24, w: 0.018, top: 0.018, bot: 0.02 },
      { x: 0.28, w: 0, top: 0, bot: 0 },
    ];
    fuselage(b, boom, RC.body, { at: [0, 0.095, sz * 0.3], seg: 8, paint: rcPaint });
    // derivas nas pontas das vigas, inclinadas para dentro, com o topo na cor da nação
    wing(
      b,
      [
        { le: -0.78, at: 0, chord: 0.24, t: 0.08 },
        { le: -0.9, at: 0.24, chord: 0.12, t: 0.08 },
      ],
      RC.body,
      { kind: 'v', y: 0.1, z: sz * 0.3, mirror: false, cant: -sz * 0.18 },
    );
    wing(
      a,
      [
        { le: -0.87, at: 0.19, chord: 0.14, t: 0.09 },
        { le: -0.9, at: 0.24, chord: 0.12, t: 0.09 },
      ],
      '#ffffff',
      { kind: 'v', y: 0.1, z: sz * 0.3, mirror: false, cant: -sz * 0.18 },
    );
    // carenagem do trem principal sob a viga
    rod(b, [0.02, 0.07, sz * 0.3], [0.0, -0.08, sz * 0.3], 0.008, RC.metal);
  }
  // estabilizador ligando as derivas no topo (cauda em "U" invertido)
  wing(
    b,
    [
      { le: -0.84, at: 0, chord: 0.15, t: 0.08, off: 0.31 },
      { le: -0.86, at: 0.26, chord: 0.13, t: 0.08, off: 0.32 },
    ],
    RC.body,
    { paint: rcPaint },
  );
  // motor atrás do corpo e o cubo da hélice propulsora (as pás em `buildReconUav` também: girar o grupo pede um modelo
  // à parte; aqui elas ficam em disco borrado, que lê bem em voo)
  nacelle(
    b,
    [
      [-0.6, 0.02],
      [-0.55, 0.035],
      [-0.5, 0.032],
    ],
    RC.dark,
    [0, 0.005, 0],
    { seg: 10 },
  );
  b.cyl(0.0, 0.026, 0.05, RC.metal, [-0.62, 0.005, 0], [0, 0, Math.PI / 2], 8);
  for (let k = 0; k < 3; k++) {
    const ang = (k / 3) * Math.PI * 2 + 0.4;
    b.box(0.008, 0.19, 0.03, RC.metal, [-0.6, 0.005 + Math.cos(ang) * 0.095, Math.sin(ang) * 0.095], [ang, 0, 0.18]);
  }
  // antenas de enlace (lâmina no dorso e o domo achatado)
  b.box(0.06, 0.05, 0.005, RC.metal, [-0.2, 0.12, 0], [0, 0, -0.45]);
  b.sphere(0.04, RC.dome, [0.05, 0.13, 0], [1.4, 0.35, 1.1], 10);
  // trem fixo: nariz e as rodas sob as vigas (sempre baixado: avião lento de pista curta)
  rod(b, [0.6, -0.04, 0], [0.6, -0.16, 0], 0.007, RC.metal);
  wheel(b, [0.6, -0.17, 0], 0.022, 0.016, RC.steel);
  for (const sz of [1, -1]) wheel(b, [0.0, -0.09, sz * 0.3], 0.03, 0.018, RC.steel);
  return {
    layers: finish(l),
    gear: layers().build(),
    anchors: { nozzles: [[-0.62, 0.005, 0]], tipZ: 1.12, fin: [-0.86, 0.34, 0], gearDrop: 0.19 },
  };
}

// ------------------------------------------------------------------ drone de ataque

const DR = {
  body: skin('#5d6368'),
  light: skin('#6d7378'),
  belly: skin('#7c8286'),
  dome: composite('#686e72'),
  metal: metal('#2b2e31'),
  steel: metal('#6c7277'),
  store: skin('#4f5550'),
  bomb: skin('#5b604f'),
};
const drPaint = (_c: THREE.Vector3, n: THREE.Vector3) => (n.y < -0.35 ? DR.belly : DR.body);
/** x do cubo da hélice do drone de ataque (as pás giram num modelo à parte). */
export const ATTACK_DRONE_PROP_X = -1.06;

/**
 * Drone de ataque de longa autonomia (nariz para +x): corpo esguio com a cúpula alta da antena de satélite (a "cabeça"
 * sem janela), asa reta de alongamento muito grande, cauda em "V" para cima com a quilha ventral que protege a hélice,
 * turboélice atrás e quatro cabides armados. Cinza-chumbo fosco: mais escuro e maior que o de reconhecimento, que é
 * claro, curto e de vigas duplas.
 */
export function buildAttackDrone(): ModelLayers {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const body: Sec[] = [
    { x: -1.02, w: 0.034, top: 0.036, bot: 0.036 },
    { x: -0.9, w: 0.05, top: 0.055, bot: 0.055, sq: 2.2 },
    { x: -0.5, w: 0.07, top: 0.072, bot: 0.07, sq: 2.4 },
    { x: 0.0, w: 0.078, top: 0.08, bot: 0.074, sq: 2.4 },
    { x: 0.4, w: 0.08, top: 0.1, bot: 0.074, sq: 2.3 },
    { x: 0.62, w: 0.082, top: 0.13, bot: 0.07, sq: 2.1 },
    { x: 0.8, w: 0.075, top: 0.13, bot: 0.06, sq: 2, y: -0.004 },
    { x: 0.92, w: 0.055, top: 0.095, bot: 0.045, y: -0.01 },
    { x: 1.0, w: 0.026, top: 0.045, bot: 0.022, y: -0.015 },
    { x: 1.03, w: 0, top: 0, bot: 0, y: -0.017 },
  ];
  fuselage(b, body.slice(0, 6), DR.body, { seg: 12, paint: drPaint });
  // cúpula do satélite (compósito) cobrindo o nariz
  fuselage(b, body.slice(5), DR.dome, { seg: 12 });
  rod(b, [1.03, -0.017, 0], [1.15, -0.017, 0], 0.004, DR.steel, 4);
  // tomadas de ar do motor no dorso e os escapes laterais
  b.box(0.1, 0.012, 0.05, DR.metal, [-0.45, 0.074, 0]);
  for (const sz of [1, -1])
    nacelle(
      b,
      [
        [-0.06, 0.012],
        [0, 0.018],
        [0.04, 0.012],
      ],
      DR.metal,
      [-0.78, 0, sz * 0.058],
      { seg: 6, mouthAft: VOID },
    );
  // asa reta muito longa (envergadura ~1,8× o comprimento), afilada, com diedro e as pontas na cor da nação
  const W = [
    { le: 0.16, at: 0.06, chord: 0.24, t: 0.14, off: 0.03 },
    { le: 0.14, at: 0.4, chord: 0.2, t: 0.13, off: 0.05 },
    { le: 0.07, at: 1.7, chord: 0.11, t: 0.12, off: 0.19 },
  ];
  wing(b, W, DR.body, { paint: drPaint });
  wing(
    a,
    [
      { le: 0.08, at: 1.6, chord: 0.12, t: 0.14, off: 0.178 },
      { le: 0.07, at: 1.7, chord: 0.11, t: 0.14, off: 0.19 },
    ],
    '#ffffff',
  );
  // cauda em "V" para cima e a quilha ventral
  for (const sz of [1, -1]) {
    wing(
      b,
      [
        { le: -0.72, at: 0.03, chord: 0.28, t: 0.08 },
        { le: -0.9, at: 0.4, chord: 0.12, t: 0.07 },
      ],
      DR.body,
      { kind: 'v', z: sz * 0.02, mirror: false, cant: -sz * 0.78, paint: drPaint },
    );
    wing(
      a,
      [
        { le: -0.873, at: 0.33, chord: 0.14, t: 0.09 },
        { le: -0.9, at: 0.4, chord: 0.12, t: 0.09 },
      ],
      '#ffffff',
      { kind: 'v', z: sz * 0.02, mirror: false, cant: -sz * 0.78 },
    );
  }
  wing(
    b,
    [
      { le: -0.76, at: 0.0, chord: 0.24, t: 0.08 },
      { le: -0.94, at: 0.26, chord: 0.1, t: 0.07 },
    ],
    DR.body,
    { kind: 'v', mirror: false, cant: Math.PI, paint: drPaint },
  );
  // cone do motor e o cubo da hélice (as pás giram em `droneProp`)
  nacelle(
    b,
    [
      [-1.06, 0.03],
      [-1.02, 0.04],
      [-0.98, 0.036],
    ],
    DR.light,
    [0, 0, 0],
    { seg: 10 },
  );
  b.cyl(0.0, 0.034, 0.06, DR.metal, [ATTACK_DRONE_PROP_X - 0.04, 0, 0], [0, 0, Math.PI / 2], 10);
  // torreta de sensores giroestabilizada sob o nariz, com o anel na cor da nação
  b.cyl(0.03, 0.035, 0.04, DR.metal, [0.68, -0.08, 0], undefined, 10);
  b.sphere(0.05, DR.light, [0.68, -0.125, 0], [1, 1, 1], 12);
  g.box(0.012, 0.026, 0.044, '#ffffff', [0.728, -0.125, 0]);
  a.cyl(0.052, 0.052, 0.01, '#ffffff', [0.68, -0.097, 0], undefined, 12);
  // cabides: míssil guiado por dentro, bomba guiada por fora
  for (const sz of [1, -1])
    for (const [zz, kind] of [
      [0.52, 'missile'],
      [0.86, 'bomb'],
    ] as const) {
      const y = 0.03 + zz * 0.1 - 0.01;
      b.box(0.13, 0.03, 0.012, DR.metal, [0.06, y - 0.03, sz * zz]);
      if (kind === 'missile') {
        nacelle(
          b,
          [
            [-0.16, 0.013],
            [-0.13, 0.019],
            [0.12, 0.019],
            [0.17, 0.008],
            [0.19, 0],
          ],
          DR.store,
          [0.06, y - 0.065, sz * zz],
          { seg: 8 },
        );
        for (const cant of [Math.PI / 2, -Math.PI / 2])
          wing(
            b,
            [
              { le: -0.1, at: 0, chord: 0.05, t: 0.06 },
              { le: -0.12, at: 0.03, chord: 0.03, t: 0.06 },
            ],
            DR.store,
            { kind: 'v', y: y - 0.065, z: sz * zz, mirror: false, cant },
          );
      } else {
        nacelle(
          b,
          [
            [-0.17, 0.01],
            [-0.12, 0.032],
            [0.08, 0.034],
            [0.15, 0.02],
            [0.19, 0],
          ],
          DR.bomb,
          [0.05, y - 0.07, sz * zz],
          { seg: 8 },
        );
        for (const cant of [Math.PI / 2, -Math.PI / 2])
          wing(
            b,
            [
              { le: -0.09, at: 0, chord: 0.06, t: 0.06 },
              { le: -0.11, at: 0.035, chord: 0.04, t: 0.06 },
            ],
            DR.bomb,
            { kind: 'v', y: y - 0.07, z: sz * zz, mirror: false, cant },
          );
      }
    }
  // antenas (lâmina no dorso e chicotes na barriga)
  b.box(0.05, 0.06, 0.005, DR.metal, [0.1, 0.11, 0], [0, 0, -0.4]);
  for (const x of [-0.25, 0.25]) b.box(0.025, 0.045, 0.005, DR.metal, [x, -0.09, 0], [0, 0, 0.4]);
  // trem de pouso alto (folga para a hélice)
  rod(b, [0.78, -0.06, 0], [0.78, -0.25, 0], 0.009, DR.metal);
  wheel(b, [0.78, -0.26, 0], 0.03, 0.022, DR.steel);
  for (const sz of [1, -1]) {
    rod(b, [0.0, -0.05, sz * 0.06], [-0.06, -0.25, sz * 0.27], 0.011, DR.metal);
    wheel(b, [-0.06, -0.26, sz * 0.28], 0.04, 0.026, DR.steel);
  }
  return finish(l);
}

// ------------------------------------------------------------------ bombardeiro estratégico

const BM = {
  body: skin('#30363c'),
  panel: skin('#3a4148'),
  belly: skin('#454c53'),
  radome: composite('#25292d'),
  metal: metal('#1c1f22'),
  steel: metal('#5d636a'),
  nozzle: hot('#3e3935'),
};
const bmPaint = (_c: THREE.Vector3, n: THREE.Vector3) => (n.y < -0.35 ? BM.belly : BM.body);
/** Asa do bombardeiro (a mesma planta das bombas de `bomberStoresModel`): bordo de ataque da raiz e da ponta. */
export const BOMBER_WING = { rootX: 0.08, rootZ: 0.36, tipX: -0.64, tipZ: 1.24, chordRoot: 0.5, chordTip: 0.17 };

/**
 * Bombardeiro estratégico de asa em flecha (nariz para +x, desenhado em unidades de 1/1,3 do voo). Corpo largo e
 * achatado fundido às luvas da asa (a fuselagem "vira" asa), nariz longo e baixo com radome, para-brisa facetado,
 * quatro motores em duas naceles caixote sob as luvas, deriva alta com o estabilizador embaixo e cauda em ferrão.
 * Cinza-chumbo; a nação numa faixa estreita do dorso, no topo da deriva e nas pontas das asas.
 */
export function buildBomber(): AircraftBuild {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const body: Sec[] = [
    { x: -1.3, w: 0.016, top: 0.014, bot: 0.012 },
    { x: -1.2, w: 0.066, top: 0.05, bot: 0.044, sq: 2.3 },
    { x: -0.95, w: 0.125, top: 0.085, bot: 0.074, sq: 2.6 },
    { x: -0.45, w: 0.17, top: 0.112, bot: 0.1, sq: 2.8 },
    { x: 0.15, w: 0.186, top: 0.126, bot: 0.11, sq: 2.6 },
    { x: 0.65, w: 0.162, top: 0.118, bot: 0.1, sq: 2.3, chine: 0.2 },
    { x: 0.98, w: 0.13, top: 0.094, bot: 0.078, chine: 0.35, chineY: -0.2, y: -0.008 },
    { x: 1.22, w: 0.086, top: 0.058, bot: 0.05, chine: 0.4, chineY: -0.2, y: -0.018 },
    { x: 1.4, w: 0.04, top: 0.028, bot: 0.024, chine: 0.3, y: -0.026 },
    { x: 1.5, w: 0, top: 0, bot: 0, y: -0.03 },
  ];
  fuselage(b, body.slice(0, 8), BM.body, { seg: 14, paint: bmPaint });
  fuselage(b, body.slice(7), BM.radome, { seg: 14 });
  rod(b, [1.5, -0.03, 0], [1.62, -0.03, 0], 0.005, BM.steel, 4);
  // faixa estreita da nação no dorso, do para-brisa até a deriva
  fuselage(
    a,
    body.slice(2, 7).map((s) => ({ ...s })),
    '#ffffff',
    { arc: [Math.PI / 2 - 0.13, Math.PI / 2 + 0.13], inflate: 0.003, seg: 6 },
  );
  // para-brisa facetado (quatro painéis em V) e as janelas laterais
  const ws: Sec[] = [1.24, 1.16, 1.06, 0.98].map((x, i) => {
    const s = secAt(body, x);
    return { x, w: s.w * [0.5, 0.6, 0.62, 0.55][i]!, top: s.top * 0.25 + [0, 0.02, 0.026, 0.008][i]!, bot: 0.005, y: (s.y ?? 0) + s.top * 0.75 };
  });
  canopy(g, ws.reverse(), { seg: 6 });
  // luvas: a fuselagem se abre em asa (raiz longa e grossa, fundida ao corpo)
  wing(
    b,
    [
      { le: 0.95, at: 0.08, chord: 1.95, t: 0.07, off: -0.03 },
      { le: 0.55, at: 0.2, chord: 1.5, t: 0.065, off: -0.026 },
      { le: 0.1, at: 0.4, chord: 0.72, t: 0.075, off: -0.02 },
    ],
    BM.body,
    { paint: bmPaint, tipCap: false },
  );
  // asas em flecha, com a ponta na cor da nação
  const W = BOMBER_WING;
  wing(
    b,
    [
      { le: W.rootX + 0.02, at: W.rootZ, chord: W.chordRoot + 0.04, t: 0.075, off: -0.018 },
      { le: W.tipX + (W.rootX - W.tipX) * 0.12, at: W.tipZ - 0.11, chord: W.chordTip + 0.04, t: 0.06, off: -0.012 },
    ],
    BM.body,
    { paint: bmPaint, tipCap: false },
  );
  wing(
    a,
    [
      { le: W.tipX + (W.rootX - W.tipX) * 0.12, at: W.tipZ - 0.11, chord: W.chordTip + 0.04, t: 0.06, off: -0.012 },
      { le: W.tipX, at: W.tipZ, chord: W.chordTip, t: 0.06, off: -0.012 },
    ],
    '#ffffff',
  );
  // naceles: duas por lado (dois motores cada), caixotes de cantos redondos sob as luvas
  for (const sz of [1, -1]) {
    const nac: Sec[] = [
      { x: -0.98, w: 0.11, top: 0.04, bot: 0.05, sq: 3.2 },
      { x: -0.7, w: 0.13, top: 0.05, bot: 0.064, sq: 3.4 },
      { x: -0.42, w: 0.13, top: 0.05, bot: 0.062, sq: 3.4 },
      { x: -0.3, w: 0.12, top: 0.046, bot: 0.056, sq: 3.4 },
    ];
    fuselage(b, nac, BM.panel, { at: [0, -0.098, sz * 0.31], seg: 12, capFwd: BM.metal, paint: (_c, n) => (n.y < -0.35 ? BM.belly : BM.panel) });
    for (const e of [0.24, 0.38])
      nacelle(
        b,
        [
          [-1.04, 0.046],
          [-1.0, 0.052],
          [-0.96, 0.05],
        ],
        BM.nozzle,
        [0, -0.098, sz * e],
        { seg: 10, mouthAft: VOID },
      );
    // estabilizador baixo na base da deriva
  }
  wing(
    b,
    [
      { le: -0.96, at: 0.05, chord: 0.3, t: 0.05, off: 0.05 },
      { le: -1.17, at: 0.47, chord: 0.11, t: 0.045, off: 0.065 },
    ],
    BM.body,
    { paint: bmPaint },
  );
  // deriva alta inclinada; o topo na cor da nação
  wing(
    b,
    [
      { le: -0.72, at: 0.06, chord: 0.56, t: 0.05 },
      { le: -0.9, at: 0.3, chord: 0.37, t: 0.048 },
      { le: -1.07, at: 0.6, chord: 0.2, t: 0.045 },
    ],
    BM.body,
    { kind: 'v' },
  );
  wing(
    a,
    [
      { le: -1.04, at: 0.5, chord: 0.236, t: 0.056 },
      { le: -1.07, at: 0.6, chord: 0.205, t: 0.056 },
    ],
    '#ffffff',
    { kind: 'v' },
  );
  // ferrão da cauda e portas do compartimento de bombas
  nacelle(
    b,
    [
      [-1.45, 0],
      [-1.4, 0.012],
      [-1.28, 0.025],
    ],
    BM.metal,
    [0, 0, 0],
    { seg: 8 },
  );
  for (const dz of [-0.05, 0.05]) b.box(0.72, 0.006, 0.085, BM.metal, [0.1, botAt(body, 0.1) + 0.001, dz]);
  // antenas pequenas do dorso
  b.box(0.06, 0.04, 0.005, BM.metal, [0.5, topAt(body, 0.5) + 0.015, 0], [0, 0, -0.5]);

  // trem: bequilha sob a cabine e dois trucks principais entre as naceles e o corpo
  const gl = layers();
  const gb = gl.body;
  const drop = 0.22;
  rod(gb, [1.0, botAt(body, 1.0), 0], [1.0, -drop + 0.03, 0], 0.012, BM.steel);
  for (const dz of [-0.025, 0.025]) wheel(gb, [1.0, -drop + 0.028, dz], 0.028, 0.02, BM.steel);
  for (const sz of [1, -1]) {
    rod(gb, [-0.15, -0.09, sz * 0.15], [-0.15, -drop + 0.04, sz * 0.15], 0.016, BM.steel);
    for (const dx of [-0.06, 0.06]) for (const dz of [-0.03, 0.03]) wheel(gb, [-0.15 + dx, -drop + 0.034, sz * 0.15 + dz], 0.034, 0.022, BM.steel);
  }
  return {
    layers: finish(l),
    gear: finish(gl),
    anchors: {
      nozzles: [
        [-1.02, -0.1, 0.24],
        [-1.02, -0.1, -0.24],
        [-1.02, -0.1, 0.38],
        [-1.02, -0.1, -0.38],
      ],
      tipZ: 1.24,
      fin: [-1.22, 0.62, 0],
      gearDrop: drop,
    },
  };
}

// ------------------------------------------------------------------ cargueiros

const CG = {
  white: skin('#dfe2e3'),
  belly: skin('#b9bec1'),
  grey: skin('#a9aeb1'),
  dark: metal('#2a2d30'),
  steel: metal('#80868b'),
  prop: metal('#1d1f21'),
  nozzle: hot('#5a5550'),
  intake: skin('#c7cbcd'),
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
  return { layers: finish(l), gear: finish(gl), anchors: { nozzles: [[0.0, 0.135, 0.42]], tipZ: 1.3, fin: [-0.9, 0.5, 0], gearDrop: drop } };
}

/** Turbofan em pilone: nacele com a boca de entrada, o aro na cor da nação (opcional) e o cone de saída. */
function turbofan(b: PartBuilder, a: PartBuilder | null, x: number, y: number, z: number, r: number, len: number, color: string): void {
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
    turbofan(b, a, 0.3, -0.2, z, 0.1, 0.46, CG.intake);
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
    layers: finish(l),
    gear: finish(gl),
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

const AL = {
  grey: skin('#6f767a'),
  light: skin('#7f868a'),
  belly: skin('#8a9094'),
  dark: metal('#2a2d30'),
  steel: metal('#6c7277'),
  intake: skin('#5f666b'),
};
const alPaint = (_c: THREE.Vector3, n: THREE.Vector3) => (n.y < -0.4 ? AL.belly : AL.grey);

/**
 * Transporte estratégico militar (o C-5 dos paraquedistas; nariz para +x, em 1/2 do voo): fuselagem enorme de barriga
 * chata com a corcova da cabine em cima do nariz (o nariz inteiro abre para cima), asa alta enflechada com anédro
 * (pontas caídas), quatro turbofans em pilones, cauda em T alta e as carenagens de muitas rodas. Cinza militar fosco;
 * a nação só numa faixa da deriva e no topo do "T".
 */
export function buildStrategicAirlifter(): AircraftBuild {
  const l = layers();
  const { body: b, accent: a, glass: g } = l;
  const body: Sec[] = [
    { x: -1.62, w: 0.03, top: 0.03, bot: 0.012, y: 0.2 },
    { x: -1.45, w: 0.09, top: 0.08, bot: 0.04, y: 0.16 },
    { x: -1.1, w: 0.19, top: 0.16, bot: 0.12, y: 0.07, sq: 2.4 },
    { x: -0.8, w: 0.23, top: 0.22, bot: 0.2, sq: 2.8 },
    { x: 0.9, w: 0.23, top: 0.22, bot: 0.21, sq: 2.8 },
    { x: 1.2, w: 0.21, top: 0.2, bot: 0.19, y: -0.01, sq: 2.5 },
    { x: 1.4, w: 0.15, top: 0.13, bot: 0.15, y: -0.03, sq: 2.2 },
    { x: 1.52, w: 0.07, top: 0.06, bot: 0.07, y: -0.04 },
    { x: 1.56, w: 0, top: 0, bot: 0, y: -0.04 },
  ];
  fuselage(b, body, AL.grey, { seg: 16, paint: alPaint });
  // corcova da cabine sobre o nariz (o nariz abre por baixo dela) e o para-brisa
  const hump: Sec[] = [0.7, 0.95, 1.2, 1.36].map((x, i) => {
    const s = secAt(body, x);
    return { x, w: s.w * [0.3, 0.55, 0.55, 0.3][i]!, top: [0.01, 0.07, 0.07, 0.02][i]!, bot: 0.02, y: (s.y ?? 0) + s.top * 0.9 };
  });
  fuselage(b, hump, AL.grey, { seg: 12, arc: [0, Math.PI] });
  const wsc: Sec[] = [1.34, 1.27, 1.2].map((x, i) => ({ x, w: 0.1, top: [0.012, 0.05, 0.06][i]!, bot: 0.005, y: secAt(hump, x).y! }));
  canopy(g, wsc.reverse(), { seg: 8 });
  // carenagens laterais longas das rodas
  for (const sz of [1, -1])
    fuselage(
      b,
      [
        { x: -0.5, w: 0.02, top: 0.04, bot: 0.04 },
        { x: -0.3, w: 0.07, top: 0.08, bot: 0.08, sq: 2.8 },
        { x: 0.45, w: 0.07, top: 0.08, bot: 0.08, sq: 2.8 },
        { x: 0.6, w: 0.02, top: 0.04, bot: 0.04 },
      ],
      AL.grey,
      { at: [0, -0.15, sz * 0.205], seg: 8, paint: alPaint },
    );
  // asa alta enflechada com anédro, carenagem da raiz no dorso
  wing(
    b,
    [
      { le: 0.48, at: 0.1, chord: 0.78, t: 0.12, off: 0.21 },
      { le: 0.3, at: 0.5, chord: 0.6, t: 0.11, off: 0.19 },
      { le: -0.45, at: 1.7, chord: 0.2, t: 0.09, off: 0.06 },
    ],
    AL.grey,
    { paint: alPaint },
  );
  fuselage(
    b,
    [
      { x: -0.35, w: 0.06, top: 0.01, bot: 0.01, y: 0.21 },
      { x: -0.1, w: 0.14, top: 0.05, bot: 0.01, y: 0.21, sq: 2.6 },
      { x: 0.35, w: 0.13, top: 0.05, bot: 0.01, y: 0.21, sq: 2.6 },
      { x: 0.52, w: 0.05, top: 0.01, bot: 0.01, y: 0.21 },
    ],
    AL.grey,
    { seg: 10, arc: [0, Math.PI] },
  );
  // quatro turbofans em pilones sob a asa
  for (const sz of [1, -1])
    for (const zz of [0.62, 1.12]) {
      const u = (zz - 0.5) / 1.2;
      const le = 0.3 + (-0.45 - 0.3) * u;
      const wy = 0.19 + (0.06 - 0.19) * u;
      b.box(0.3, 0.1, 0.022, AL.grey, [le - 0.12, wy - 0.06, sz * zz]);
      turbofan(b, null, le + 0.02, wy - 0.15, sz * zz, 0.075, 0.38, AL.light);
    }
  // cauda em T: deriva alta enflechada e o estabilizador no topo
  wing(
    b,
    [
      { le: -1.0, at: 0.14, chord: 0.52, t: 0.1 },
      { le: -1.24, at: 0.5, chord: 0.34, t: 0.09 },
      { le: -1.46, at: 0.92, chord: 0.24, t: 0.09 },
    ],
    AL.grey,
    { kind: 'v', y: 0.1 },
  );
  wing(
    a,
    [
      { le: -1.33, at: 0.66, chord: 0.31, t: 0.1 },
      { le: -1.4, at: 0.8, chord: 0.27, t: 0.1 },
    ],
    '#ffffff',
    { kind: 'v', y: 0.1, tipCap: false },
  );
  wing(
    b,
    [
      { le: -1.36, at: 0.04, chord: 0.32, t: 0.08, off: 1.02 },
      { le: -1.62, at: 0.62, chord: 0.13, t: 0.07, off: 1.0 },
    ],
    AL.grey,
    { paint: alPaint },
  );
  wing(
    a,
    [
      { le: -1.58, at: 0.52, chord: 0.17, t: 0.09, off: 1.0 },
      { le: -1.62, at: 0.62, chord: 0.13, t: 0.09, off: 1.0 },
    ],
    '#ffffff',
  );
  // contorno da rampa traseira
  b.box(0.36, 0.004, 0.26, AL.dark, [-1.2, botAt(body, -1.2) + 0.03, 0], [0, 0, 0.3]);
  // trem: bequilha dupla e quatro fileiras de rodas sob as carenagens
  const gl = layers();
  const gb = gl.body;
  const drop = 0.33;
  rod(gb, [1.2, botAt(body, 1.2), 0], [1.2, -drop + 0.03, 0], 0.014, AL.steel);
  for (const dz of [-0.04, -0.013, 0.013, 0.04]) wheel(gb, [1.2, -drop + 0.03, dz], 0.03, 0.022, AL.steel);
  for (const sz of [1, -1]) for (const dx of [-0.2, -0.06, 0.08, 0.22]) wheel(gb, [dx, -drop + 0.036, sz * 0.2], 0.036, 0.03, AL.steel);
  return {
    layers: finish(l),
    gear: finish(gl),
    anchors: {
      nozzles: [
        [-0.15, -0.07, 0.62],
        [-0.15, -0.07, -0.62],
      ],
      tipZ: 1.72,
      fin: [-1.55, 1.04, 0],
      gearDrop: drop,
    },
  };
}

/** Escala as três camadas (o modelo novo no tamanho do antigo). */
export function scaled(m: ModelLayers, k: number): ModelLayers {
  for (const geo of [m.body, m.accent, m.glass])
    if (geo.getAttribute('position')) {
      geo.scale(k, k, k);
      geo.computeBoundingSphere();
      geo.boundingBox = null;
    }
  return m;
}
