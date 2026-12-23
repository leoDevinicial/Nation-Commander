import * as THREE from 'three';
import { fuselage, orient, capRing, secAt, topAt, type Sec, type V3, type WingSt } from './aeroKit.ts';
import { AirBuilder, DARK, bar, plate, tone } from './airKit.ts';
import { finishAircraft, type AircraftBuild } from './aircraft.ts';
import type { PartBuilder } from './kit.ts';
import { paint } from './soldierPrims.ts';
import { ALONG_X, ALONG_Z, box, cyl, lathe } from './vehicleKit.ts';

/**
 * Aeronaves da Grande Guerra (23/12, `docs/VEICULOS_EPOCA.md`, seção 5): iguais para todos os países; só a cor da nação
 * muda. Nenhum símbolo, letra ou escarapela: as marcas da referência viram a cor da nação (leme, faixa da fuselagem e
 * pontas da asa de cima).
 *
 * Caça da Primeira Guerra: Sopwith Snipe, pela imagem de referência do responsável. Nariz para +x, eixo do motor em y = 0;
 * 1 unidade ≈ 3,65 m.
 */
const P = {
  /** tela cáqui das asas e da cauda: por cima mais fechada, por baixo o linho claro; nervuras um tom abaixo */
  wing: plate('#7d7150'),
  linen: plate('#b09c66'),
  /** tela verde-oliva da fuselagem e chapa do nariz */
  hull: plate('#53563a'),
  nose: plate('#5c5f41'),
  cowl: plate('#7e8283'),
  cowlDk: plate('#666a6d'),
  leg: paint('#4e5036', 'rigid'),
  disc: plate('#66673f'),
};
const RIB = tone(P.wing, 0.93);
const RIB_LOW = tone(P.linen, 0.93);
const canvas = (_: THREE.Vector3, n: THREE.Vector3) => (n.y < -0.2 ? P.linen : P.wing);
const WOOD = paint('#7c4726', 'polymer');
const PROP = paint('#9a5a30', 'polymer');
const TIP = paint('#d9d3c2', 'polymer');
const HUB = paint('#6c7074', 'gunmetal');
const GUN = paint('#2c2e30', 'gunmetal');
const GUN_LT = paint('#474a4c', 'gunmetal');
const CYL = paint('#34363a', 'gunmetal');
const LEATHER = paint('#6b3d26', 'leather');
const WIRE = paint('#4a4536', 'metal');
const TYRE = paint('#262523', 'rubber');

/** Meia envergadura, corda, diedro e altura das asas (a de cima fica um pouco à frente da de baixo). */
const SPAN = 1.3;
const UP = { le: 0.36, y: 0.375, dih: 0.07 };
const LOW = { le: 0.21, y: -0.135, dih: 0.1 };
const CHORD = 0.43;
/** Onde fica o par de montantes (z) e as longarinas (x a partir do bordo de ataque). */
const STRUT_Z = 0.98;
const SPARS = [0.09, 0.31] as const;

/** Estações da asa com a ponta cortada em ângulo, da raiz `z0` à ponta. */
const planform = (w: typeof UP, z0: number): WingSt[] => {
  const off = (z: number) => w.y + w.dih * (z / SPAN);
  return [
    { le: w.le, at: z0, chord: CHORD, t: 0.062, off: off(z0) },
    { le: w.le, at: 1.13, chord: CHORD, t: 0.062, off: off(1.13) },
    { le: w.le - 0.075, at: 1.265, chord: CHORD - 0.11, t: 0.06, off: off(1.265) },
    { le: w.le - 0.13, at: SPAN, chord: CHORD - 0.2, t: 0.055, off: off(SPAN) },
  ];
};
const RIBS = [0.27, 0.42, 0.57, 0.72, 0.87, 1.02];

/** Montante de madeira de `p` a `q`: tábua com a largura `w` no sentido do voo e a espessura `t` de lado. */
function strut(b: PartBuilder, p: V3, q: V3, w: number, t: number, color: string): void {
  const [a, c] = [new THREE.Vector3(...p), new THREE.Vector3(...q)];
  const up = c.clone().sub(a);
  const len = up.length();
  up.normalize();
  const x = new THREE.Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize();
  const m = new THREE.Matrix4().makeBasis(x, up, x.clone().cross(up));
  const g = new THREE.CylinderGeometry(0.5, 0.5, len, 6, 1);
  g.scale(w, 1, t);
  g.applyMatrix4(m);
  b.add(g, color, { pos: a.add(c).multiplyScalar(0.5).toArray() as V3 });
}

/** Pá de madeira torcida e afilada, da raiz à ponta clara; `a` = ângulo da pá no disco. */
function blade(b: PartBuilder, x: number, r: number, a: number): void {
  // raio, largura, espessura e torção de cada seção
  const st = [
    [0.1, 0.055, 0.04, 1.0],
    [0.28, 0.105, 0.032, 0.8],
    [0.52, 0.125, 0.026, 0.56],
    [0.76, 0.105, 0.018, 0.42],
    [0.88, 0.08, 0.014, 0.36],
    [1, 0.04, 0.01, 0.32],
  ] as const;
  const N = 6;
  const [ca, sa] = [Math.cos(a), Math.sin(a)];
  const run = (from: number, to: number, color: string) => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (const [k, w, t, tw] of st.slice(from, to))
      for (let i = 0; i < N; i++) {
        const u = (i / N) * Math.PI * 2;
        const cw = Math.cos(u) * w * 0.5 * r * 2;
        const ct = Math.sin(u) * t * 0.5;
        const px = Math.sin(tw) * cw + Math.cos(tw) * ct;
        const pt = Math.cos(tw) * cw - Math.sin(tw) * ct;
        pos.push(x + px, ca * k * r - sa * pt, sa * k * r + ca * pt);
      }
    for (let s = 0; s + 1 < to - from; s++)
      for (let i = 0; i < N; i++) {
        const [p, q] = [s * N + i, s * N + ((i + 1) % N)];
        idx.push(p, q, p + N, q, q + N, p + N);
      }
    orient(pos, idx, N);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    b.add(g, color);
    const last = Array.from({ length: N }, (_, i) => new THREE.Vector3(...(pos.slice(-3 * (N - i), pos.length - 3 * (N - i) + 3 || undefined) as V3)));
    capRing(b, last, new THREE.Vector3(0, ca, sa), color);
  };
  run(0, 5, PROP);
  run(4, 6, TIP);
}

/** Metralhadora sobre o nariz: camisa do cano com os furos sugeridos por anéis, boca, caixa e o punho de armar. */
function noseGun(b: PartBuilder, z: number): void {
  const y = 0.224;
  cyl(b, 0.0165, 0.0165, 0.2, GUN, [0.45, y, z], ALONG_X, 7);
  for (const x of [0.385, 0.45, 0.515]) cyl(b, 0.0195, 0.0195, 0.014, GUN_LT, [x, y, z], ALONG_X, 7);
  cyl(b, 0.021, 0.0165, 0.03, GUN_LT, [0.563, y, z], ALONG_X, 7);
  cyl(b, 0.009, 0.009, 0.006, DARK, [0.5795, y, z], ALONG_X, 6);
  box(b, 0.19, 0.045, 0.033, GUN, [0.255, y - 0.004, z]);
  box(b, 0.07, 0.012, 0.027, GUN_LT, [0.29, y + 0.023, z]);
  bar(b, [0.36, y + 0.012, z], [0.36, y + 0.045, z], 0.0035, GUN_LT, 4);
  box(b, 0.03, 0.05, 0.02, GUN_LT, [0.4, y - 0.035, z]);
}

/** Piloto sem rosto: casaco e capacete de couro, óculos escuros. */
function airman(b: PartBuilder, x: number, y: number): void {
  const coat = paint('#4a3a2b', 'leather');
  b.add(new THREE.CylinderGeometry(0.042, 0.052, 0.09, 8), coat, { pos: [x, y, 0], scale: [0.8, 1, 1.25] });
  cyl(b, 0.03, 0.042, 0.022, paint('#b9ad92', 'fabric'), [x + 0.002, y + 0.052, 0], undefined, 8);
  b.add(new THREE.SphereGeometry(0.036, 9, 7), paint('#5a3a26', 'leather'), { pos: [x + 0.004, y + 0.088, 0], scale: [1.08, 1.05, 0.95] });
  box(b, 0.014, 0.018, 0.05, paint('#17191b', 'lens'), [x + 0.036, y + 0.092, 0]);
}

/** Cauda no chão: quanto o nariz sobe parado e a altura da origem com a arfagem `p` (o avião gira em volta das rodas). */
export const SNIPE_WHEEL: V3 = [0.29, -0.445, 0.215];
const WHEEL_R = 0.125;
const SKID: V3 = [-0.8, -0.215, 0];
export function snipeTail(): { pitch: number; axle: [number, number]; r: number } {
  const [ax, ay] = SNIPE_WHEEL;
  let p = 0;
  // o patim e o pneu na mesma linha do chão
  for (let i = 0; i < 12; i++) p += (WHEEL_R + ay * -1 * Math.cos(p) - ax * Math.sin(p) + SKID[0] * Math.sin(p) + SKID[1] * Math.cos(p)) * 0.8;
  return { pitch: p, axle: [ax, ay], r: WHEEL_R };
}

export function buildSnipe(): AircraftBuild {
  const k = new AirBuilder();
  const b = k.l.body;
  const body: Sec[] = [
    { x: -0.93, w: 0.012, top: 0.02, bot: 0.03, y: 0.035 },
    { x: -0.72, w: 0.045, top: 0.05, bot: 0.06, y: 0.025, sq: 2.3 },
    { x: -0.4, w: 0.105, top: 0.105, bot: 0.115, y: 0.01, sq: 2.3 },
    { x: -0.1, w: 0.155, top: 0.16, bot: 0.165, sq: 2.2 },
    { x: 0.2, w: 0.183, top: 0.183, bot: 0.183 },
    { x: 0.42, w: 0.187, top: 0.187, bot: 0.187 },
  ];
  const N = 14;
  // faixa da fuselagem (branca na referência) na cor da nação: o trecho inteiro do corpo é dela
  const band: [number, number] = [-0.505, -0.44];
  const cut = (x0: number, x1: number): Sec[] => [secAt(body, x0), ...body.filter((s) => s.x > x0 + 1e-3 && s.x < x1 - 1e-3), secAt(body, x1)];
  fuselage(b, cut(-0.93, band[0]), P.hull, { seg: N });
  fuselage(k.l.accent, cut(...band), '#ffffff', { seg: N, inflate: 0.0012 });
  fuselage(b, cut(band[1], 0.13), P.hull, { seg: N });
  fuselage(b, cut(0.13, 0.42), P.nose, { seg: N, inflate: 0.002 });
  // cinta da chapa do nariz com o fecho
  fuselage(
    b,
    [0.185, 0.2].map((x) => secAt(body, x)),
    tone(P.nose),
    { seg: N, inflate: 0.005 },
  );
  for (const s of [1, -1]) box(b, 0.05, 0.032, 0.016, tone(P.nose, 0.78), [0.193, 0.03, s * 0.187]);

  // capô anelar do motor: borda chanfrada, boca funda e o cárter; os cilindros giram com a hélice (motor rotativo)
  lathe(
    b,
    [
      [0.36, 0.188],
      [0.385, 0.203],
      [0.56, 0.207],
    ],
    P.cowl,
    [0, 0, 0],
    16,
  );
  lathe(
    b,
    [
      [0.56, 0.207],
      [0.625, 0.188],
      [0.642, 0.16],
    ],
    P.cowl,
    [0, 0, 0],
    16,
  );
  lathe(
    b,
    [
      [0.642, 0.16],
      [0.63, 0.15],
      [0.47, 0.158],
    ],
    P.cowlDk,
    [0, 0, 0],
    16,
  );
  lathe(
    b,
    [
      [0.47, 0.158],
      [0.47, 0],
    ],
    DARK,
    [0, 0, 0],
    16,
  );
  const px = 0.7;
  k.part('prop', [px, 0, 0], [1, 0, 0], 0, (l) => {
    const m = l.body;
    cyl(m, 0.042, 0.05, 0.13, CYL, [0.55, 0, 0], ALONG_X, 9);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const at = (r: number): V3 => [0.55, Math.cos(a) * r, Math.sin(a) * r];
      const rot: V3 = [a, 0, 0];
      cyl(m, 0.019, 0.022, 0.075, CYL, at(0.086), rot, 6);
      // aletas do cilindro e o cabeçote
      for (const r of [0.07, 0.095]) cyl(m, 0.026, 0.026, 0.006, GUN_LT, at(r), rot, 6);
      cyl(m, 0.014, 0.014, 0.018, GUN_LT, at(0.131), rot, 5);
      bar(m, [0.585, Math.cos(a) * 0.045, Math.sin(a) * 0.045], [0.585, Math.cos(a) * 0.13, Math.sin(a) * 0.13], 0.004, GUN_LT, 4);
    }
    cyl(m, 0.02, 0.02, 0.1, HUB, [0.65, 0, 0], ALONG_X, 8);
    for (const a of [0.55, 0.55 + Math.PI]) blade(m, px, 0.36, a);
    cyl(m, 0.047, 0.047, 0.05, PROP, [px, 0, 0], ALONG_X, 10);
    cyl(m, 0.04, 0.044, 0.016, HUB, [px + 0.03, 0, 0], ALONG_X, 10);
    cyl(m, 0.014, 0.018, 0.022, GUN_LT, [px + 0.045, 0, 0], ALONG_X, 6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      cyl(m, 0.0055, 0.0055, 0.006, GUN_LT, [px + 0.04, Math.cos(a) * 0.03, Math.sin(a) * 0.03], ALONG_X, 5);
    }
  });

  // asas de tela com as nervuras num tom abaixo; aileron nas quatro
  const cloth = (c: THREE.Vector3, n: THREE.Vector3) => (!RIBS.some((r) => Math.abs(Math.abs(c.z) - r) < 0.0065) ? canvas(c, n) : n.y < -0.2 ? RIB_LOW : RIB);
  const ribbed = (st: WingSt[]): WingSt[] => {
    const out = [...st];
    for (const r of RIBS)
      for (const at of [r - 0.0065, r + 0.0065]) {
        const f = (at - st[0]!.at) / (st[1]!.at - st[0]!.at);
        out.push({ ...st[0]!, at, off: st[0]!.off! + (st[1]!.off! - st[0]!.off!) * f });
      }
    return out.sort((p, q) => p.at - q.at);
  };
  const ail = [{ a0: 0.74, a1: 1.115, role: 'ailR' as const, travel: 0.4 }];
  k.pair({ st: ribbed(planform(UP, 0)), color: cloth, hinge: 0.77, bands: [[1.13, SPAN + 0.01]], flaps: ail });
  k.pair({ st: ribbed(planform(LOW, 0.13)), color: cloth, hinge: 0.77, flaps: ail });

  // montantes entre as asas, montantes do centro e a estaiaria de arame (peça à parte: longe da câmera ela some)
  const upY = (z: number) => UP.y + (UP.dih * z) / SPAN;
  const lowY = (z: number) => LOW.y + (LOW.dih * z) / SPAN;
  const top = (i: 0 | 1, z: number, s: number): V3 => [UP.le - SPARS[i], upY(z) - 0.008, s * z];
  const foot = (i: 0 | 1, z: number, s: number): V3 => [LOW.le - SPARS[i], lowY(z) + 0.008, s * z];
  for (const s of [1, -1])
    for (const i of [0, 1] as const) {
      strut(b, foot(i, STRUT_Z, s), top(i, STRUT_Z, s), 0.042, 0.022, WOOD);
      strut(b, [i ? 0.02 : 0.24, 0.13, s * 0.115], top(i, 0.23, s), 0.036, 0.02, WOOD);
    }
  k.part('wire', [0, 0, 0], [1, 0, 0], 0, (l) => {
    for (const s of [1, -1])
      for (const i of [0, 1] as const) {
        bar(l.body, foot(i, 0.17, s), top(i, STRUT_Z - 0.009, s), 0.0036, WIRE, 3);
        bar(l.body, top(i, 0.25, s), foot(i, STRUT_Z - 0.009, s), 0.0036, WIRE, 3);
      }
  });

  // cauda: estabilizador com o profundor, deriva baixa e o leme alto de canto redondo na cor da nação
  const T: WingSt[] = [
    { le: -0.63, at: 0.02, chord: 0.31, t: 0.05, off: 0.05 },
    { le: -0.68, at: 0.3, chord: 0.26, t: 0.05, off: 0.05 },
    { le: -0.76, at: 0.41, chord: 0.14, t: 0.05, off: 0.05 },
  ];
  k.pair({ st: T, color: canvas, hinge: 0.56, flaps: [{ a0: 0.05, a1: 0.4, role: 'stabR', travel: 0.4 }] });
  k.surface({
    kind: 'v',
    st: [
      { le: -0.62, at: 0.05, chord: 0.25, t: 0.05 },
      { le: -0.8, at: 0.235, chord: 0.07, t: 0.05 },
    ],
    color: P.hull,
  });
  k.part('rudder', [-0.872, 0, 0], [0, -1, 0], 0.45, (l) => {
    const st: WingSt[] = [
      { le: -0.875, at: 0.0, chord: 0.11, t: 0.12 },
      { le: -0.872, at: 0.05, chord: 0.155, t: 0.09 },
      { le: -0.872, at: 0.2, chord: 0.16, t: 0.08 },
      { le: -0.874, at: 0.262, chord: 0.14, t: 0.08 },
      { le: -0.885, at: 0.295, chord: 0.09, t: 0.08 },
    ];
    k.solid(l.accent, st, '#ffffff', { kind: 'v' });
  });
  // patim da cauda
  strut(b, [-0.62, -0.03, 0], [SKID[0] + 0.03, SKID[1] + 0.03, 0], 0.024, 0.02, WOOD);
  bar(b, [-0.72, -0.03, 0], [-0.735, SKID[1] + 0.085, 0], 0.007, P.leg, 5);
  box(b, 0.06, 0.018, 0.026, HUB, [SKID[0] + 0.02, SKID[1] + 0.011, 0], [0, 0, 0.35]);

  // cabine aberta: banheira escura, aro de couro, piloto e o para-brisa atrás das metralhadoras
  const cx = -0.055;
  const cy = topAt(body, cx);
  b.add(new THREE.CylinderGeometry(1, 1, 0.004, 14), DARK, { pos: [cx, cy - 0.006, 0], rot: [0, 0, 0.1], scale: [0.098, 1, 0.078] });
  const rim = new THREE.TorusGeometry(1, 0.13, 5, 16);
  rim.rotateX(Math.PI / 2);
  rim.scale(0.1, 0.1, 0.08);
  b.add(rim, LEATHER, { pos: [cx, cy - 0.001, 0], rot: [0, 0, 0.1] });
  airman(b, cx - 0.018, cy + 0.006);
  for (const z of [0.042, -0.042]) noseGun(b, z);
  const glass = new THREE.CylinderGeometry(0.075, 0.09, 0.075, 6, 1, true, Math.PI / 2 - 1, 2);
  k.l.glass.add(glass, '#ffffff', { pos: [0.028, topAt(body, 0.08) + 0.03, 0], rot: [0, 0, 0.35] });

  // trem fixo: dois "V", eixo entre as rodas e as rodas de disco fechado
  k.part('gear', [0, 0, 0], [0, 0, 1], 0, (l) => {
    const g = l.body;
    const [wx, wy, wz] = SNIPE_WHEEL;
    for (const s of [1, -1]) {
      const ax: V3 = [wx, wy, s * (wz - 0.045)];
      strut(g, ax, [0.36, -0.165, s * 0.09], 0.042, 0.024, P.leg);
      strut(g, ax, [0.08, -0.155, s * 0.085], 0.036, 0.022, P.leg);
      cyl(g, 0.026, 0.026, 0.03, P.leg, [wx, wy, s * (wz - 0.045)], ALONG_Z, 6);
      const at: V3 = [wx, wy, s * wz];
      const ring = new THREE.LatheGeometry(
        [
          [0.098, -0.02],
          [0.116, -0.022],
          [WHEEL_R, -0.01],
          [WHEEL_R, 0.01],
          [0.116, 0.022],
          [0.098, 0.02],
        ].map(([r, h]) => new THREE.Vector2(r, h)),
        20,
      );
      ring.rotateX(Math.PI / 2);
      g.add(ring, TYRE, { pos: at });
      // disco de lona, cônico, dos dois lados
      for (const f of [1, -1]) {
        const c = new THREE.ConeGeometry(0.1, 0.018, 12, 1, true);
        c.rotateX((f * Math.PI) / 2);
        g.add(c, P.disc, { pos: [wx, wy, s * wz + f * 0.027] });
      }
      cyl(g, 0.017, 0.02, 0.09, HUB, at, ALONG_Z, 7);
    }
    bar(g, [wx, wy, -wz], [wx, wy, wz], 0.013, P.leg, 6);
  });
  const drop = WHEEL_R - SNIPE_WHEEL[1];
  return finishAircraft(k, 4000, { nozzles: [[0.4, -0.2, 0]], tipZ: SPAN, fin: [-0.93, 0.29, 0], gearDrop: drop, tail: snipeTail() });
}
