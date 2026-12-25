import * as THREE from 'three';
import { fuselage, orient, capRing, secAt, topAt, type Sec, type V3, type WingSt } from './aeroKit.ts';
import { AirBuilder, DARK, bar, plate, tone } from './airKit.ts';
import { finishAircraft, type AircraftBuild } from './aircraft.ts';
import type { PartBuilder } from './kit.ts';
import { paint } from './soldierPrims.ts';
import { ALONG_X, ALONG_Z, box, cyl, lathe } from './vehicleKit.ts';

/**
 * Aeronaves da Grande Guerra (23/12, `docs/VEICULOS_EPOCA.md`, seções 5 e 6): iguais para todos os países; só a cor da nação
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
function strut(b: PartBuilder, p: V3, q: V3, w: number, t: number, color: string, sides = 6): void {
  const [a, c] = [new THREE.Vector3(...p), new THREE.Vector3(...q)];
  const up = c.clone().sub(a);
  const len = up.length();
  up.normalize();
  const x = new THREE.Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize();
  const m = new THREE.Matrix4().makeBasis(x, up, x.clone().cross(up));
  const g = new THREE.CylinderGeometry(0.5, 0.5, len, sides, 1, sides < 6);
  g.scale(w, 1, t);
  g.applyMatrix4(m);
  b.add(g, color, { pos: a.add(c).multiplyScalar(0.5).toArray() as V3 });
}

/** Pá de madeira torcida e afilada, da raiz à ponta clara; `a` = ângulo da pá no disco. */
export function blade(b: PartBuilder, x: number, r: number, a: number, wood: string = PROP, tip: string = TIP, N = 6, at: [number, number] = [0, 0]): void {
  // raio, largura, espessura e torção de cada seção
  const st = [
    [0.1, 0.055, 0.04, 1.0],
    [0.28, 0.105, 0.032, 0.8],
    [0.52, 0.125, 0.026, 0.56],
    [0.76, 0.105, 0.018, 0.42],
    [0.88, 0.08, 0.014, 0.36],
    [1, 0.04, 0.01, 0.32],
  ] as const;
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
        pos.push(x + px, at[0] + ca * k * r - sa * pt, at[1] + sa * k * r + ca * pt);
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
  run(0, 5, wood);
  run(4, 6, tip);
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

/** Piloto sem rosto: casaco e capacete de couro, óculos escuros. `dir` = -1 olha para trás. */
export function airman(b: PartBuilder, x: number, y: number, z = 0, k = 1, dir = 1): void {
  const coat = paint('#4a3a2b', 'leather');
  // o do bombardeiro é miúdo na tela: menos faces
  const n = k < 1 ? 6 : 8;
  b.add(new THREE.CylinderGeometry(0.042 * k, 0.052 * k, 0.09 * k, n), coat, { pos: [x, y, z], scale: [0.8, 1, 1.25] });
  cyl(b, 0.03 * k, 0.042 * k, 0.022 * k, paint('#b9ad92', 'fabric'), [x + 0.002 * k, y + 0.052 * k, z], undefined, n);
  b.add(new THREE.SphereGeometry(0.036 * k, n + 1, n - 1), paint('#5a3a26', 'leather'), { pos: [x + 0.004 * k * dir, y + 0.088 * k, z], scale: [1.08, 1.05, 0.95] });
  box(b, 0.014 * k, 0.018 * k, 0.05 * k, paint('#17191b', 'lens'), [x + 0.036 * k * dir, y + 0.092 * k, z]);
}

const SNIPE_WHEEL: V3 = [0.29, -0.445, 0.215];
const WHEEL_R = 0.125;
const SKID: V3 = [-0.8, -0.215, 0];
/** Cauda no chão: quanto o nariz sobe parado, com o patim e as rodas na mesma linha (o avião gira em volta das rodas). */
export function tailSit([ax, ay]: V3, r: number, skid: V3): { pitch: number; axle: [number, number]; r: number } {
  let p = 0;
  // o patim e o pneu na mesma linha do chão
  for (let i = 0; i < 12; i++) p += (r - ay * Math.cos(p) - ax * Math.sin(p) + skid[0] * Math.sin(p) + skid[1] * Math.cos(p)) * 0.8;
  return { pitch: p, axle: [ax, ay], r };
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
  return finishAircraft(k, 4000, { nozzles: [[0.4, -0.2, 0]], tipZ: SPAN, fin: [-0.93, 0.29, 0], gearDrop: drop, tail: tailSit(SNIPE_WHEEL, WHEEL_R, SKID) });
}

// ------------------------------------------------------------------ bombardeiro da Primeira Guerra

/**
 * Handley Page V/1500, pela imagem de referência do responsável (sem as escarapelas): quatro motores em duas naceles entre
 * as asas (hélice de duas pás na frente, de quatro atrás), fuselagem em caixa com a proa à frente das asas, cauda dupla com
 * quatro lemes e dois carrinhos de quatro rodas. Nariz para +x; 1 unidade ≈ 10 m.
 */
const G = {
  span: 1.92,
  up: { le: 0.27, y: 0.575, dih: 0.05 },
  low: { le: 0.27, y: 0.108, dih: 0.05 },
  chord: 0.38,
  /** nacele: centro (y, z) e raio da hélice */
  ny: 0.355,
  nz: 0.4,
  prop: 0.205,
  wheelR: 0.098,
  axle: -0.33,
};
const POST = plate('#585437');
const OLIVE = plate('#4b4830');
const OLIVE_DK = plate('#3d3b28');
const PUSHER = paint('#3b3a36', 'polymer');

/** Seção em caixa de quina chanfrada: x, meia largura, topo, fundo e chanfro. */
type BoxSec = [x: number, w: number, top: number, bot: number, c: number];
function boxHull(b: PartBuilder, secs: BoxSec[], color: string, y = 0, z = 0): void {
  const pos: number[] = [];
  for (const [x, w, t, d, c] of secs)
    for (const [pz, py] of [
      [w, t - c],
      [w - c, t],
      [c - w, t],
      [-w, t - c],
      [-w, d + c],
      [c - w, d],
      [w - c, d],
      [w, d + c],
    ] as const)
      pos.push(x, y + py, z + pz);
  const N = 8;
  const idx: number[] = [];
  for (let s = 0; s + 1 < secs.length; s++)
    for (let i = 0; i < N; i++) {
      const [p, q] = [s * N + i, s * N + ((i + 1) % N)];
      idx.push(p, q, p + N, q, q + N, p + N);
    }
  orient(pos, idx, N);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  b.add(g, color);
  const ring = (s: number) => Array.from({ length: N }, (_, i) => new THREE.Vector3(...(pos.slice((s * N + i) * 3, (s * N + i) * 3 + 3) as V3)));
  capRing(b, ring(0), new THREE.Vector3(-1, 0, 0), color);
  capRing(b, ring(secs.length - 1), new THREE.Vector3(1, 0, 0), color);
}

/** Metralhadora leve num pivô: aponta para `yaw` (0 = frente) com a boca erguida em `el`. */
function flexGun(b: PartBuilder, at: V3, yaw: number, el: number): void {
  const d = new THREE.Vector3(Math.cos(el) * Math.cos(yaw), Math.sin(el), Math.cos(el) * Math.sin(yaw));
  const p = (t: number, h = 0): V3 => [at[0] + d.x * t, at[1] + d.y * t + h, at[2] + d.z * t];
  bar(b, p(-0.05), p(0.03), 0.0085, GUN, 4);
  bar(b, p(0.03), p(0.12), 0.0062, GUN_LT, 4);
  bar(b, p(0.12), p(0.15), 0.0036, GUN, 3);
  // tambor de munição
  cyl(b, 0.016, 0.016, 0.009, GUN_LT, p(-0.005, 0.013), undefined, 6);
  bar(b, [at[0], at[1] - 0.035, at[2]], at, 0.004, GUN_LT, 3);
}

export function buildHandleyPage(): AircraftBuild {
  const k = new AirBuilder();
  const b = k.l.body;
  // fuselagem em caixa: proa curta e chanfrada, corpo reto e a cauda afinando
  const hull: BoxSec[] = [
    [-1.06, 0.03, 0.075, -0.0, 0.01],
    [-0.62, 0.075, 0.1, -0.075, 0.014],
    [-0.1, 0.102, 0.112, -0.115, 0.018],
    [0.72, 0.106, 0.112, -0.118, 0.018],
    [0.845, 0.1, 0.108, -0.098, 0.024],
    [0.88, 0.078, 0.09, -0.065, 0.024],
  ];
  boxHull(b, hull, OLIVE);
  // cavernas: cintas discretas que dividem os painéis de tela
  const at = (x: number): BoxSec => {
    const i = Math.max(
      1,
      hull.findIndex((h) => h[0] >= x),
    );
    const [p, q] = [hull[i - 1]!, hull[i]!];
    const f = (x - p[0]) / (q[0] - p[0]);
    return p.map((v, n) => v + (q[n]! - v) * f) as BoxSec;
  };
  for (const x of [-0.7, -0.22, 0.54]) {
    const [, w, t, d, c] = at(x);
    boxHull(
      b,
      [x - 0.005, x + 0.005].map((q): BoxSec => [q, w + 0.0022, t + 0.0022, d - 0.0022, c]),
      tone(OLIVE, 0.88),
    );
  }
  for (const s of [1, -1]) {
    // porta com janela, janela da popa e a abertura da metralhadora de baixo na proa
    box(b, 0.07, 0.13, 0.006, OLIVE_DK, [0.36, 0.005, s * 0.105]);
    k.l.glass.add(new THREE.BoxGeometry(0.03, 0.036, 0.006), '#ffffff', { pos: [0.36, 0.035, s * 0.108] });
    box(b, 0.026, 0.034, 0.006, DARK, [-0.5, 0.015, s * 0.083]);
    box(b, 0.05, 0.045, 0.008, DARK, [0.8, 0.045, s * 0.103]);
  }
  box(b, 0.008, 0.05, 0.1, DARK, [0.88, 0.035, 0]);
  flexGun(b, [0.87, 0.035, 0.012], 0, 0.02);
  // posto do nariz: aro com duas metralhadoras; cabine de dois lugares com para-brisa; posto do dorso
  const top = 0.112;
  const well = (x: number, r: number) => {
    cyl(b, r, r, 0.006, DARK, [x, top + 0.001, 0], undefined, 12);
    const rim = new THREE.TorusGeometry(r, 0.007, 3, 9);
    rim.rotateX(Math.PI / 2);
    b.add(rim, GUN_LT, { pos: [x, top + 0.006, 0] });
  };
  well(0.79, 0.06);
  airman(b, 0.775, top + 0.012, 0, 0.62);
  for (const z of [0.028, -0.028]) flexGun(b, [0.83, top + 0.052, z], 0, 0.1);
  box(b, 0.12, 0.008, 0.15, DARK, [0.62, top + 0.001, 0]);
  for (const s of [1, -1]) {
    airman(b, 0.6, top + 0.012, s * 0.04, 0.62);
    box(b, 0.13, 0.014, 0.01, LEATHER, [0.62, top + 0.006, s * 0.078]);
  }
  k.l.glass.add(new THREE.BoxGeometry(0.005, 0.05, 0.14), '#ffffff', { pos: [0.688, top + 0.026, 0], rot: [0, 0, 0.35] });
  for (const z of [0.071, 0, -0.071]) bar(b, [0.698, top, z], [0.68, top + 0.053, z], 0.0032, GUN, 4);
  well(-0.34, 0.05);
  for (const z of [0.022, -0.022]) flexGun(b, [-0.38, top + 0.034, z], Math.PI, 0.14);
  // sob a proa: a mira de bombardeio e o farol
  bar(b, [0.74, -0.115, 0.03], [0.73, -0.158, 0.03], 0.006, GUN, 5);
  box(b, 0.04, 0.012, 0.016, GUN_LT, [0.735, -0.16, 0.03]);
  bar(b, [0.62, -0.115, -0.03], [0.62, -0.15, -0.03], 0.006, GUN, 5);
  cyl(b, 0.016, 0.012, 0.03, HUB, [0.63, -0.16, -0.03], ALONG_X, 7);

  // asas: tela com nervuras, pontas em ângulo; a de cima leva a cor da nação nas pontas
  const ribs = [0.3, 0.75, 1.2];
  const wing = (w: typeof G.up, z0: number, tip: number): WingSt[] => {
    const off = (z: number) => w.y + (w.dih * z) / G.span;
    const st: WingSt[] = [
      { le: w.le, at: z0, chord: G.chord, t: 0.07, off: off(z0) },
      { le: w.le, at: tip - 0.14, chord: G.chord, t: 0.066, off: off(tip - 0.14) },
      { le: w.le - 0.06, at: tip - 0.02, chord: G.chord - 0.09, t: 0.06, off: off(tip - 0.02) },
      { le: w.le - 0.1, at: tip, chord: G.chord - 0.17, t: 0.055, off: off(tip) },
    ];
    for (const r of ribs) if (r > z0 + 0.02 && r < tip - 0.16) for (const z of [r - 0.006, r + 0.006]) st.push({ ...st[0]!, at: z, off: off(z) });
    return st.sort((p, q) => p.at - q.at);
  };
  const cloth = (c: THREE.Vector3, n: THREE.Vector3) => (!ribs.some((r) => Math.abs(Math.abs(c.z) - r) < 0.0061) ? canvas(c, n) : n.y < -0.2 ? RIB_LOW : RIB);
  const LOWSPAN = G.span - 0.12;
  k.pair({ st: wing(G.up, 0, G.span), color: cloth, hinge: 0.78, bands: [[G.span - 0.3, G.span + 0.01]], flaps: [{ a0: 1.18, a1: 1.6, role: 'ailR', travel: 0.35 }] });
  k.pair({ st: wing(G.low, 0.1, LOWSPAN), color: cloth, hinge: 0.78, flaps: [{ a0: 1.18, a1: 1.6, role: 'ailR', travel: 0.35 }] });

  // montantes largos em pares e a estaiaria
  const upY = (z: number) => G.up.y + (G.up.dih * z) / G.span;
  const lowY = (z: number) => G.low.y + (G.low.dih * z) / G.span;
  const SP = [0.07, 0.28] as const;
  const T = (i: 0 | 1, z: number, s: number): V3 => [G.up.le - SP[i], upY(z) - 0.008, s * z];
  const F = (i: 0 | 1, z: number, s: number): V3 => [G.low.le - SP[i], lowY(z) + 0.008, s * z];
  const posts = [0.13, G.nz, 0.9, 1.42];
  for (const s of [1, -1]) for (const i of [0, 1] as const) for (const z of posts) strut(b, F(i, z, s), T(i, z, s), z === G.nz ? 0.05 : 0.044, 0.02, POST, 4);
  k.part('wire', [0, 0, 0], [1, 0, 0], 0, (l) => {
    for (const s of [1, -1])
      for (const i of [0, 1] as const)
        for (let j = 1; j < posts.length; j++) {
          const [p, q] = [posts[j - 1]!, posts[j]!];
          // no vão da nacele só passa o tirante de fora
          if (j > 1) bar(l.body, F(i, p, s), T(i, q, s), 0.0026, WIRE, 3);
          bar(l.body, T(i, p, s), F(i, q, s), 0.0026, WIRE, 3);
        }
    for (const s of [1, -1]) bar(l.body, [-0.02, 0.112, s * 0.08], [-0.86, 0.29, s * 0.14], 0.0026, WIRE, 3);
  });

  // naceles: casco facetado, motor em V à mostra em cima, radiador na boca e o eixo longo da hélice de trás
  const { ny, nz } = G;
  const front = 0.47;
  const rear = -0.245;
  for (const s of [1, -1]) {
    const z = s * nz;
    boxHull(
      b,
      [
        [-0.06, 0.05, 0.045, -0.045, 0.02],
        [0, 0.07, 0.062, -0.068, 0.026],
        [0.27, 0.074, 0.066, -0.076, 0.028],
        [0.39, 0.056, 0.05, -0.062, 0.024],
        [0.415, 0.036, 0.032, -0.036, 0.016],
      ],
      OLIVE,
      ny,
      z,
    );
    box(b, 0.05, 0.026, 0.06, DARK, [0.385, ny - 0.045, z], [0, 0, -0.55]);
    box(b, 0.3, 0.02, 0.07, GUN, [0.14, ny + 0.066, z]);
    // dois bancos de seis cilindros e o coletor de escape de cada lado
    for (const v of [1, -1]) {
      for (let i = 0; i < 3; i++) box(b, 0.062, 0.034, 0.03, i % 2 ? CYL : GUN_LT, [0.05 + i * 0.09, ny + 0.086, z + v * 0.022], [v * 0.35, 0, 0]);
      cyl(b, 0.012, 0.012, 0.29, GUN_LT, [0.142, ny + 0.106, z + v * 0.03], ALONG_X, 5);
      cyl(b, 0.01, 0.01, 0.31, CYL, [0.13, ny + 0.076, z + v * 0.052], ALONG_X, 4);
    }
    cyl(b, 0.034, 0.044, 0.09, CYL, [-0.1, ny, z], [0, 0, Math.PI / 2], 8);
    cyl(b, 0.02, 0.03, 0.09, GUN, [-0.185, ny, z], [0, 0, Math.PI / 2], 8);
    // mãos-francesas do berço
    for (const x of [0.2, -0.01]) for (const v of [1, -1]) bar(b, [x, ny - 0.06, z + v * 0.05], [x, lowY(nz) + 0.012, z + v * 0.11], 0.008, POST, 4);
    k.part('prop', [front, ny, z], [1, 0, 0], 0, (l) => {
      for (const a of [0.12, 0.12 + Math.PI]) blade(l.body, front, G.prop, a * s, PROP, TIP, 4, [ny, z]);
      cyl(l.body, 0.026, 0.026, 0.034, PROP, [front, ny, z], ALONG_X, 8);
      cyl(l.body, 0.021, 0.024, 0.012, HUB, [front + 0.022, ny, z], ALONG_X, 8);
      cyl(l.body, 0.012, 0.012, 0.07, HUB, [front - 0.035, ny, z], ALONG_X, 6);
    });
    k.part('prop', [rear, ny, z], [-1, 0, 0], 0, (l) => {
      for (let i = 0; i < 4; i++) blade(l.body, rear, G.prop * 0.9, 0.5 + (i * Math.PI) / 2, PUSHER, PUSHER, 3, [ny, z]);
      cyl(l.body, 0.024, 0.024, 0.036, PUSHER, [rear, ny, z], ALONG_X, 8);
      cyl(l.body, 0.016, 0.011, 0.03, GUN_LT, [rear - 0.03, ny, z], ALONG_X, 6);
    });
  }

  // cauda dupla: dois planos, quatro derivas de topo em ponta e os lemes na cor da nação
  const stab = (y: number, half: number): WingSt[] => [
    { le: -0.83, at: 0, chord: 0.24, t: 0.05, off: y },
    { le: -0.83, at: half - 0.06, chord: 0.24, t: 0.05, off: y },
    { le: -0.87, at: half, chord: 0.15, t: 0.05, off: y },
  ];
  const TAIL = [0.075, 0.275] as const;
  TAIL.forEach((y) => k.pair({ st: stab(y, 0.52), color: canvas, hinge: 0.62, flaps: [{ a0: 0.05, a1: 0.45, role: 'stabR', travel: 0.35 }] }));
  for (const s of [1, -1])
    for (const zf of [0.15, 0.4]) {
      const z = s * zf;
      box(b, 0.075, 0.27, 0.011, OLIVE, [-0.893, 0.212, z]);
      // topo em ponta, por cima da deriva e do leme
      k.solid(
        b,
        [
          { le: -0.85, at: 0.345, chord: 0.185, t: 0.075 },
          { le: -0.87, at: 0.38, chord: 0.12, t: 0.08 },
        ],
        POST,
        { kind: 'v', z },
      );
      k.part('rudder', [-0.935, 0, z], [0, -1, 0], 0.4, (l) => {
        k.solid(
          l.accent,
          [
            { le: -0.937, at: 0.092, chord: 0.1, t: 0.1 },
            { le: -0.937, at: 0.342, chord: 0.1, t: 0.1 },
          ],
          '#ffffff',
          { kind: 'v', z },
        );
      });
    }
  // patim da cauda (não encosta: o avião parado fica nivelado nos dois carrinhos)
  bar(b, [-0.9, 0.0, 0], [-0.99, -0.055, 0], 0.008, POST, 5);
  box(b, 0.05, 0.012, 0.02, HUB, [-1.005, -0.057, 0], [0, 0, 0.25]);

  // trem fixo: dois carrinhos de quatro rodas, pernas em "V" até a asa e a fuselagem, travessa entre eles
  k.part('gear', [0, 0, 0], [0, 0, 1], 0, (l) => {
    const g = l.body;
    const R = G.wheelR;
    const [wx, wy, wz] = [0.12, G.axle, 0.3];
    const hx = 0.107;
    for (const s of [1, -1]) {
      const c: V3 = [wx, wy + 0.03, s * wz];
      strut(g, [wx, wy + 0.02, s * wz], [0.21, lowY(wz) - 0.012, s * (wz + 0.02)], 0.036, 0.024, OLIVE_DK, 4);
      strut(g, [wx, wy + 0.02, s * wz], [0.0, lowY(wz) - 0.012, s * (wz + 0.02)], 0.036, 0.024, OLIVE_DK, 4);
      strut(g, c, [0.2, -0.105, s * 0.085], 0.032, 0.022, OLIVE_DK, 4);
      strut(g, c, [0.04, -0.105, s * 0.085], 0.032, 0.022, OLIVE_DK, 4);
      // mão-francesa comprida para a frente
      strut(g, c, [0.56, -0.11, s * 0.07], 0.026, 0.02, OLIVE_DK, 4);
      box(g, hx * 2 + 0.03, 0.03, 0.03, OLIVE_DK, [wx, wy + 0.008, s * wz]);
      for (const f of [1, -1]) {
        bar(g, [wx + f * hx, wy, s * wz - 0.09], [wx + f * hx, wy, s * wz + 0.09], 0.01, HUB, 5);
        for (const o of [1, -1]) {
          const p: V3 = [wx + f * hx, wy, s * wz + o * 0.066];
          const ring = new THREE.LatheGeometry(
            [
              [R * 0.68, -0.02],
              [R * 0.94, -0.024],
              [R, 0],
              [R * 0.94, 0.024],
              [R * 0.68, 0.02],
            ].map(([r, h]) => new THREE.Vector2(r, h)),
            12,
          );
          ring.rotateX(Math.PI / 2);
          g.add(ring, TYRE, { pos: p });
          for (const q of [1, -1]) {
            const d = new THREE.ConeGeometry(R * 0.7, 0.012, 8, 1, true);
            d.rotateX((q * Math.PI) / 2);
            g.add(d, P.disc, { pos: [p[0], p[1], p[2] + q * 0.025] });
          }
        }
      }
    }
    bar(g, [wx, wy + 0.01, -wz], [wx, wy + 0.01, wz], 0.011, OLIVE_DK, 6);
  });
  const rows = [front, rear].flatMap((x) => [1, -1].map((s): V3 => [x, ny, s * nz]));
  return finishAircraft(k, 4000, { nozzles: rows, tipZ: G.span, fin: [-0.95, 0.38, 0], gearDrop: G.wheelR - G.axle });
}

// ------------------------------------------------------------------ reconhecimento da Primeira Guerra

/**
 * R.E.8 ("Harry Tate"), pelas imagens de referência do responsável (sem as escarapelas e sem os números): dois lugares, asa
 * de cima bem mais comprida que a de baixo, motor em V à mostra com a tomada de ar em cima, dois escapamentos altos à frente
 * da asa e a cauda que sobe. Na escala do Snipe: 1 unidade ≈ 3,65 m, eixo da hélice em y = 0.
 */
const R8 = {
  span: 1.78,
  low: 1.36,
  chord: 0.46,
  up: { le: 0.37, y: 0.4, dih: 0.1 },
  dn: { le: 0.16, y: -0.175, dih: 0.1 },
  strut: 1.02,
  prop: 0.375,
  px: 0.86,
  wheel: [0.36, -0.47, 0.235] as V3,
  wheelR: 0.112,
  skid: [-1.15, -0.13, 0] as V3,
};
const HULL_DK = plate('#3f4130');
const METAL = plate('#868a89');
const METAL_DK = plate('#6b6f6e');
const STACK = paint('#25262a', 'gunmetal');
const DISC = plate('#c9c0a2');

export function buildRe8(): AircraftBuild {
  const k = new AirBuilder();
  const b = k.l.body;
  // fuselagem em caixa: funda na frente, o fundo sobe até a cauda (o "quebrado" do R.E.8)
  const hull: BoxSec[] = [
    [-1.29, 0.014, 0.115, 0.03, 0.005],
    [-0.75, 0.066, 0.13, -0.045, 0.01],
    [-0.34, 0.108, 0.142, -0.14, 0.014],
    [0.06, 0.125, 0.135, -0.2, 0.016],
    [0.42, 0.125, 0.118, -0.205, 0.018],
  ];
  const at = (x: number): BoxSec => {
    const i = Math.max(
      1,
      hull.findIndex((h) => h[0] >= x - 1e-6),
    );
    const [p, q] = [hull[i - 1]!, hull[i]!];
    const f = (x - p[0]) / (q[0] - p[0]);
    return p.map((v, n) => v + (q[n]! - v) * f) as BoxSec;
  };
  const fat = (x: number, e: number): BoxSec => {
    const [, w, t, d, c] = at(x);
    return [x, w + e, t + e, d - e, c];
  };
  boxHull(b, hull, HULL_DK);
  boxHull(k.l.accent, [fat(-0.68, 0.0022), fat(-0.59, 0.0022)], '#ffffff');
  for (const x of [-0.95, 0.12]) boxHull(b, [fat(x - 0.005, 0.0022), fat(x + 0.005, 0.0022)], tone(HULL_DK, 0.85));
  // chapa de metal do nariz: o berço fundo que segura o motor e fecha embaixo da hélice
  boxHull(b, [fat(0.27, 0.003), fat(0.42, 0.003)], METAL);
  boxHull(
    b,
    [
      [0.42, 0.126, 0.02, -0.206, 0.03],
      [0.6, 0.12, 0.012, -0.19, 0.036],
      [0.74, 0.092, 0.0, -0.135, 0.034],
      [0.8, 0.055, -0.012, -0.085, 0.022],
    ],
    METAL,
  );
  for (const s of [1, -1]) {
    // venezianas e tampas do capô, estribo de subir
    for (let i = 0; i < 4; i++) box(b, 0.012, 0.075, 0.006, METAL_DK, [0.47 + i * 0.03, -0.085, s * 0.124], [0, 0, 0.25]);
    box(b, 0.09, 0.07, 0.006, METAL_DK, [0.34, -0.03, s * 0.128]);
    box(b, 0.05, 0.016, 0.012, DARK, [-0.12, -0.12, s * 0.122]);
  }

  // motor em V de doze cilindros, refrigerado a ar: aletas, cabeçotes e o coletor de cada banco
  box(b, 0.36, 0.05, 0.1, GUN, [0.6, 0.02, 0]);
  for (const s of [1, -1]) {
    const lean = s * 0.62;
    const up = (r: number, x: number): V3 => [x, 0.03 + Math.cos(lean) * r, Math.sin(lean) * r];
    for (let i = 0; i < 6; i++) {
      const x = 0.462 + i * 0.054;
      cyl(b, 0.019, 0.021, 0.1, CYL, up(0.065, x), [lean, 0, 0], 6);
      cyl(b, 0.025, 0.025, 0.007, GUN_LT, up(0.07, x), [lean, 0, 0], 6);
      box(b, 0.026, 0.016, 0.026, GUN_LT, up(0.122, x), [lean, 0, 0]);
    }
    // coletor por fora do banco e a chaminé alta de boca cortada, à frente da asa de cima
    const z = s * 0.125;
    cyl(b, 0.017, 0.017, 0.33, STACK, [0.6, 0.1, z], ALONG_X, 7);
    cyl(b, 0.017, 0.012, 0.03, STACK, [0.775, 0.1, z], ALONG_X, 7);
    bar(b, [0.445, 0.095, z], [0.425, 0.17, z * 0.9], 0.021, STACK, 7);
    bar(b, [0.427, 0.16, z * 0.9], [0.408, 0.535, z * 0.72], 0.021, STACK, 7);
    bar(b, [0.408, 0.535, z * 0.72], [0.388, 0.57, z * 0.7], 0.0215, STACK, 7);
    bar(b, [0.388, 0.5702, z * 0.7], [0.3875, 0.5712, z * 0.7], 0.0145, DARK, 7);
    for (const y of [0.22, 0.44]) cyl(b, 0.0245, 0.0245, 0.012, GUN_LT, [0.427 - (y - 0.16) * 0.05, y, z * (0.9 - (y - 0.16) * 0.41)], undefined, 7);
  }
  // tomada de ar em cima do motor, de boca larga
  boxHull(
    b,
    [
      [0.44, 0.03, 0.19, 0.12, 0.012],
      [0.62, 0.05, 0.215, 0.11, 0.016],
      [0.775, 0.066, 0.23, 0.095, 0.018],
    ],
    METAL,
  );
  box(b, 0.008, 0.1, 0.1, DARK, [0.7755, 0.163, 0]);
  for (const z of [0.033, 0, -0.033]) box(b, 0.008, 0.1, 0.004, METAL_DK, [0.778, 0.163, z]);

  // hélice de quatro pás
  k.part('prop', [R8.px, 0, 0], [1, 0, 0], 0, (l) => {
    const m = l.body;
    cyl(m, 0.022, 0.028, 0.1, HUB, [0.81, 0, 0], ALONG_X, 8);
    for (let i = 0; i < 4; i++) blade(m, R8.px, R8.prop, 0.4 + (i * Math.PI) / 2, PROP, WOOD);
    cyl(m, 0.045, 0.045, 0.05, PROP, [R8.px, 0, 0], ALONG_X, 10);
    cyl(m, 0.036, 0.042, 0.016, HUB, [R8.px + 0.03, 0, 0], ALONG_X, 10);
    cyl(m, 0.012, 0.016, 0.022, GUN_LT, [R8.px + 0.047, 0, 0], ALONG_X, 6);
  });

  // asas: a de cima passa muito da de baixo; pontas em ângulo e nervuras num tom abaixo
  const ribs = [0.3, 0.48, 0.66, 0.84, 1.14, 1.32, 1.5];
  const ys = (w: typeof R8.up, z: number) => w.y + (w.dih * z) / R8.span;
  const wing = (w: typeof R8.up, z0: number, tip: number): WingSt[] => {
    const c = R8.chord;
    const st: WingSt[] = [
      { le: w.le, at: z0, chord: c, t: 0.06, off: ys(w, z0) },
      { le: w.le, at: tip - 0.2, chord: c, t: 0.06, off: ys(w, tip - 0.2) },
      { le: w.le - 0.05, at: tip - 0.05, chord: c - 0.06, t: 0.058, off: ys(w, tip - 0.05) },
      { le: w.le - 0.12, at: tip, chord: c - 0.17, t: 0.055, off: ys(w, tip) },
    ];
    for (const r of ribs) if (r > z0 + 0.03 && r < tip - 0.22) for (const z of [r - 0.0065, r + 0.0065]) st.push({ ...st[0]!, at: z, off: ys(w, z) });
    return st.sort((p, q) => p.at - q.at);
  };
  const cloth = (c: THREE.Vector3, n: THREE.Vector3) => (!ribs.some((r) => Math.abs(Math.abs(c.z) - r) < 0.0066) ? canvas(c, n) : n.y < -0.2 ? RIB_LOW : RIB);
  k.pair({ st: wing(R8.up, 0, R8.span), color: cloth, hinge: 0.78, bands: [[R8.span - 0.2, R8.span + 0.01]], flaps: [{ a0: 0.92, a1: 1.54, role: 'ailR', travel: 0.36 }] });
  k.pair({ st: wing(R8.dn, 0.115, R8.low), color: cloth, hinge: 0.78, flaps: [{ a0: 0.7, a1: 1.12, role: 'ailR', travel: 0.36 }] });

  // um par de montantes por lado, montantes do centro e o cavalete em "V" que segura a ponta comprida da asa de cima
  const SP = [0.07, 0.33] as const;
  const T = (i: 0 | 1, z: number, s: number, h = -0.008): V3 => [R8.up.le - SP[i], ys(R8.up, z) + h, s * z];
  const F = (i: 0 | 1, z: number, s: number): V3 => [R8.dn.le - SP[i], ys(R8.dn, z) + 0.008, s * z];
  const crest = (s: number): V3 => [R8.up.le - 0.2, ys(R8.up, R8.strut) + 0.135, s * R8.strut];
  for (const s of [1, -1]) {
    for (const i of [0, 1] as const) {
      strut(b, F(i, R8.strut, s), T(i, R8.strut, s), 0.044, 0.022, WOOD);
      strut(b, [i ? 0.05 : 0.3, 0.115, s * 0.112], T(i, 0.21, s), 0.038, 0.02, WOOD);
      bar(b, T(i, R8.strut, s, 0.02), crest(s), 0.0075, STACK, 5);
    }
    // haste que liga os ailerons das duas asas
    bar(b, [R8.dn.le - 0.4, ys(R8.dn, 1.08) + 0.01, s * 1.08], [R8.up.le - 0.4, ys(R8.up, 1.12) - 0.01, s * 1.12], 0.006, WOOD, 5);
  }
  k.part('wire', [0, 0, 0], [1, 0, 0], 0, (l) => {
    for (const s of [1, -1]) {
      for (const i of [0, 1] as const) {
        bar(l.body, F(i, 0.16, s), T(i, R8.strut - 0.009, s), 0.0034, WIRE, 3);
        bar(l.body, T(i, 0.23, s), F(i, R8.strut - 0.009, s), 0.0034, WIRE, 3);
      }
      // a ponta comprida: um tirante por baixo e um por cima, no meio da corda
      bar(l.body, F(0, R8.strut + 0.009, s), T(0, 1.5, s), 0.0034, WIRE, 3);
      bar(l.body, crest(s), [R8.up.le - 0.2, ys(R8.up, 1.5) + 0.02, s * 1.5], 0.0034, WIRE, 3);
      bar(l.body, crest(s), [R8.up.le - 0.2, R8.up.y + 0.03, s * 0.2], 0.0034, WIRE, 3);
    }
  });

  // cauda: estabilizador largo, deriva pequena e o leme na cor da nação, que desce abaixo da fuselagem
  const TY = 0.085;
  k.pair({
    st: [
      { le: -0.95, at: 0.02, chord: 0.36, t: 0.045, off: TY },
      { le: -1.0, at: 0.4, chord: 0.31, t: 0.045, off: TY },
      { le: -1.08, at: 0.54, chord: 0.18, t: 0.045, off: TY },
    ],
    color: canvas,
    hinge: 0.58,
    flaps: [{ a0: 0.05, a1: 0.5, role: 'stabR', travel: 0.4 }],
  });
  k.surface({
    kind: 'v',
    st: [
      { le: -0.86, at: 0.115, chord: 0.41, t: 0.03 },
      { le: -1.19, at: 0.34, chord: 0.08, t: 0.06 },
    ],
    color: HULL_DK,
  });
  k.part('rudder', [-1.275, 0, 0], [0, -1, 0], 0.45, (l) => {
    const st: WingSt[] = [
      { le: -1.3, at: -0.03, chord: 0.1, t: 0.12 },
      { le: -1.278, at: 0.03, chord: 0.17, t: 0.09 },
      { le: -1.276, at: 0.24, chord: 0.175, t: 0.08 },
      { le: -1.278, at: 0.33, chord: 0.14, t: 0.08 },
      { le: -1.29, at: 0.37, chord: 0.08, t: 0.08 },
    ];
    k.solid(l.accent, st, '#ffffff', { kind: 'v' });
  });
  strut(b, [-0.96, 0.0, 0], [R8.skid[0] + 0.03, R8.skid[1] + 0.03, 0], 0.024, 0.02, WOOD);
  bar(b, [-1.06, 0.02, 0], [-1.085, R8.skid[1] + 0.075, 0], 0.007, P.leg, 5);
  box(b, 0.06, 0.018, 0.026, HUB, [R8.skid[0] + 0.02, R8.skid[1] + 0.011, 0], [0, 0, 0.3]);

  // dois lugares: o piloto sob a asa, com para-brisa, e o observador atrás, no aro giratório com a metralhadora
  const seat = (x: number, r: number, trim: string, lift: number) => {
    const y = at(x)[2] + lift;
    cyl(b, r * 0.96, r * 0.96, 0.004, DARK, [x, y + 0.001, 0], undefined, 14);
    const rim = new THREE.TorusGeometry(r, 0.0095, 5, 16);
    rim.rotateX(Math.PI / 2);
    b.add(rim, trim, { pos: [x, y + 0.004, 0] });
    return y;
  };
  const py = seat(-0.03, 0.082, LEATHER, 0);
  airman(b, -0.045, py + 0.012, 0, 0.95);
  k.l.glass.add(new THREE.CylinderGeometry(0.075, 0.09, 0.075, 6, 1, true, Math.PI / 2 - 1, 2), '#ffffff', { pos: [0.02, py + 0.03, 0], rot: [0, 0, 0.35] });
  // caixa do aro: o costado sobe um pouco em volta do observador
  boxHull(b, [fat(-0.43, 0.004), fat(-0.22, 0.004)].map(([x, w, t, d, c]): BoxSec => [x, w, t + 0.018, d + 0.12, c]), tone(HULL_DK, 1.12));
  const oy = seat(-0.325, 0.09, GUN_LT, 0.022);
  airman(b, -0.31, oy + 0.014, 0, 0.95, -1);
  const g: V3 = [-0.41, oy + 0.085, 0.03];
  for (const z of [0.06, -0.05]) bar(b, [-0.4, oy + 0.004, z], g, 0.0055, GUN_LT, 4);
  bar(b, [g[0] + 0.07, g[1] - 0.012, g[2]], [g[0] - 0.05, g[1] + 0.008, g[2]], 0.0125, GUN, 6);
  bar(b, [g[0] - 0.05, g[1] + 0.008, g[2]], [g[0] - 0.19, g[1] + 0.03, g[2]], 0.0145, GUN_LT, 7);
  bar(b, [g[0] - 0.19, g[1] + 0.03, g[2]], [g[0] - 0.215, g[1] + 0.034, g[2]], 0.007, GUN, 5);
  cyl(b, 0.026, 0.026, 0.014, GUN, [g[0] + 0.0, g[1] + 0.022, g[2]], [0, 0, -0.16], 10);
  // metralhadora fixa do piloto, no costado esquerdo
  cyl(b, 0.0155, 0.0155, 0.22, GUN, [0.42, 0.075, -0.15], ALONG_X, 7);
  box(b, 0.15, 0.042, 0.03, GUN_LT, [0.24, 0.075, -0.145]);
  cyl(b, 0.02, 0.016, 0.026, GUN_LT, [0.54, 0.075, -0.15], ALONG_X, 7);

  // trem fixo: um "V" por lado, eixo e as rodas de disco claro
  k.part('gear', [0, 0, 0], [0, 0, 1], 0, (l) => {
    const m = l.body;
    const [wx, wy, wz] = R8.wheel;
    const R = R8.wheelR;
    for (const s of [1, -1]) {
      const ax: V3 = [wx, wy, s * (wz - 0.045)];
      strut(m, ax, [0.46, -0.19, s * 0.1], 0.042, 0.024, P.leg);
      strut(m, ax, [0.16, -0.19, s * 0.1], 0.038, 0.022, P.leg);
      cyl(m, 0.024, 0.024, 0.03, P.leg, ax, ALONG_Z, 6);
      const ring = new THREE.LatheGeometry(
        [
          [R * 0.78, -0.02],
          [R * 0.93, -0.022],
          [R, -0.01],
          [R, 0.01],
          [R * 0.93, 0.022],
          [R * 0.78, 0.02],
        ].map(([r, h]) => new THREE.Vector2(r, h)),
        20,
      );
      ring.rotateX(Math.PI / 2);
      m.add(ring, TYRE, { pos: [wx, wy, s * wz] });
      for (const f of [1, -1]) {
        const c = new THREE.ConeGeometry(R * 0.8, 0.018, 12, 1, true);
        c.rotateX((f * Math.PI) / 2);
        m.add(c, DISC, { pos: [wx, wy, s * wz + f * 0.027] });
      }
      cyl(m, 0.015, 0.018, 0.09, HUB, [wx, wy, s * wz], ALONG_Z, 7);
    }
    bar(m, [wx, wy, -wz], [wx, wy, wz], 0.012, P.leg, 6);
  });
  return finishAircraft(k, 4000, { nozzles: [[0.38, 0.57, 0]], tipZ: R8.span, fin: [-1.29, 0.36, 0], gearDrop: R8.wheelR - R8.wheel[1], tail: tailSit(R8.wheel, R8.wheelR, R8.skid) });
}
