import * as THREE from 'three';
import type { BuildingModel } from './buildingModels.ts';
import { layers, type ModelLayers, type PartBuilder } from './kit.ts';
import { ALONG_X, ALONG_Z, bore, box, crate, cyl, lathe, prism } from './vehicleKit.ts';

/**
 * Canhão de Costa de 1914 (24/12, `docs/INFANTARIA_EPOCA.md`): peça naval britânica de 6 polegadas (152,4 mm) Mk VII em
 * reparo de costa, pelas fotos do responsável (Bateria de São David, nas Bermudas, e Forte Newhaven). O de 1939 é o
 * de `epochCoastGun16.ts`. O que se reconhece de longe: o poço redondo com a mureta larga, o escudo curvo alto e o tubo
 * comprido. Igual para todos os países, sem símbolo nem número.
 *
 * O poço (com frente em +x) é a construção; a peça gira, eleva e recua à parte (`render/CoastGuns.ts`).
 */

const CONCRETE = '#9a9384';
const CONCRETE_LT = '#aca595';
const CONCRETE_DK = '#7c7567';
const PIT = '#5d584d';
const GRASS = '#565f3a';
const GREEN = '#48594f';
const GREEN_DK = '#3a4941';
const GREEN_LT = '#566a5e';
const STEEL = '#3b3f3e';
const BRASS = '#9a7d45';

/** O que o `CoastGuns` precisa saber de cada peça (uma por guerra). Origem no centro da construção, frente em +x. */
export interface CoastSpec {
  /** Partes: a que gira, a que eleva nos munhões e o tubo, que recua. */
  upper(): ModelLayers;
  cradle(): ModelLayers;
  tube(): ModelLayers;
  trunnion: [number, number, number];
  /** Boca do tubo, a partir dos munhões. */
  muzzle: [number, number, number];
  recoil: number;
  /** Altura do piso da guarnição e a distância mínima do centro ao andar em volta da peça. */
  ledge: number;
  keep: number;
  /** Postos (x, z, rumo) no referencial que gira com a peça; o último é quem observa. */
  stations: readonly [number, number, number][];
  /** Giro (rad/s) seguindo o alvo, elevação parada e elevação pela distância. */
  traverse: number;
  rest: number;
  lift(distance: number): number;
}

const TRUNNION: [number, number, number] = [0.1, 1.06, 0];
const COAST_LEDGE = 0.32;
const TUBE_END = 2.12;

/** Anel (ou setor) de seção dada em (raio, altura), de `from` a `to` radianos (0 = +x). */
export function ring(b: PartBuilder, profile: [number, number][], from: number, to: number, n: number, color: string): void {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n, Math.PI / 2 + from, to - from);
  b.add(g, color);
}

export function epochCoastGun(): BuildingModel {
  const l = layers();
  const { body: b, accent: a } = l;
  const T = Math.PI * 2;
  const back = 0.34; // meia abertura da entrada, atrás (−x)
  const [f, t] = [-Math.PI + back, Math.PI - back];
  // talude de terra e grama encostado na mureta
  const g = layers();
  ring(g.body, [[1.97, 0], [1.74, 0.3], [1.62, 0.34]], f, t, 22, GRASS);
  // mureta larga: face de fora, tampo levemente caído para o mar e a face de dentro
  ring(b, [[1.74, 0.2], [1.7, 0.5], [1.64, 0.53]], f, t, 22, CONCRETE_DK);
  ring(b, [[1.64, 0.53], [1.36, 0.56]], f, t, 22, CONCRETE_LT);
  ring(b, [[1.36, 0.56], [1.33, COAST_LEDGE]], f, t, 22, CONCRETE);
  // degrau dos carregadores e o poço do reparo
  ring(b, [[1.34, COAST_LEDGE], [0.84, COAST_LEDGE]], 0, T, 24, CONCRETE);
  ring(b, [[0.84, COAST_LEDGE], [0.82, 0.05]], 0, T, 24, CONCRETE_DK);
  ring(b, [[0.82, 0.05], [0, 0.05]], 0, T, 24, PIT);
  // testas da mureta na entrada, com o piso que chega de trás e dois degraus
  for (const s of [-1, 1]) {
    const an = Math.PI - s * back;
    const [c, d] = [Math.cos(an), Math.sin(an)];
    b.box(0.42, 0.56, 0.06, CONCRETE_DK, [c * 1.54, 0.28, d * 1.54], [0, -an, 0]);
  }
  b.box(0.52, COAST_LEDGE, 0.98, CONCRETE_DK, [-1.52, COAST_LEDGE / 2 - 0.004, 0]);
  b.box(0.14, 0.2, 0.86, CONCRETE, [-1.84, 0.1, 0]);
  b.box(0.12, 0.09, 0.86, CONCRETE_LT, [-1.95, 0.045, 0]);
  // juntas da mureta: rasgos escuros finos, como nas fotos
  for (let i = 0; i < 9; i++) {
    const an = f + ((i + 0.5) / 9) * (t - f);
    b.box(0.3, 0.006, 0.016, CONCRETE_DK, [Math.cos(an) * 1.5, 0.548, Math.sin(an) * 1.5], [0, -an, 0]);
  }
  // nichos de munição na face de dentro, com a boca escura e granadas em pé
  for (const an of [-1.9, 1.9]) {
    const [c, d] = [Math.cos(an), Math.sin(an)];
    b.box(0.05, 0.17, 0.4, '#2e2b26', [c * 1.335, 0.42, d * 1.335], [0, -an, 0]);
    for (let k = -1; k <= 1; k++) {
      const p: [number, number, number] = [c * 1.27 - d * k * 0.11, COAST_LEDGE + 0.075, d * 1.27 + c * k * 0.11];
      b.cyl(0.036, 0.036, 0.15, BRASS, p, undefined, 7);
      b.cyl(0.006, 0.036, 0.08, STEEL, [p[0], p[1] + 0.115, p[2]], undefined, 7);
    }
  }
  // corrimão de ferro dos dois lados da entrada
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const an = Math.PI - s * (back + 0.1 + i * 0.22);
      const an2 = Math.PI - s * (back + 0.1 + (i + 1) * 0.22);
      const at = (q: number): THREE.Vector3 => new THREE.Vector3(Math.cos(q) * 1.6, 0.53, Math.sin(q) * 1.6);
      const [p, q] = [at(an), at(an2)];
      b.cyl(0.013, 0.013, 0.32, STEEL, [p.x, 0.69, p.z], undefined, 5);
      if (i === 3) continue;
      const m = p.clone().add(q).multiplyScalar(0.5);
      for (const y of [0.71, 0.85]) b.box(p.distanceTo(q), 0.018, 0.018, STEEL, [m.x, y, m.z], [0, -Math.atan2(q.z - p.z, q.x - p.x), 0]);
    }
  // cor da nação: faixa lisa na face de dentro da mureta e o rodapé da entrada
  ring(a, [[1.352, 0.54], [1.346, 0.485]], f + 0.02, t - 0.02, 22, '#ffffff');
  a.box(0.02, 0.05, 0.86, '#ffffff', [-1.915, 0.17, 0]);
  return { base: l.build(), detail: null, moving: null, height: 1.5, ground: g.build(), still: coastStill(COAST_1914, 0.1) };
}

/** Parte que gira: pedestal, mesa, escudo curvo e a plataforma de trás. Origem no centro do poço, no chão. */
function coastGunUpper(): ModelLayers {
  const l = layers();
  const b = l.body;
  cyl(b, 0.3, 0.44, 0.4, GREEN_DK, [0, 0.25, 0], undefined, 12);
  cyl(b, 0.46, 0.46, 0.05, STEEL, [0, 0.075, 0], undefined, 12);
  for (let k = 0; k < 10; k++) {
    const an = ((k + 0.5) / 10) * Math.PI * 2;
    cyl(b, 0.02, 0.02, 0.03, STEEL, [Math.cos(an) * 0.41, 0.11, Math.sin(an) * 0.41], undefined, 6);
  }
  cyl(b, 0.42, 0.42, 0.07, GREEN, [0, 0.48, 0], undefined, 14);
  // cavalete: duas faces que sobem até os munhões
  for (const s of [-1, 1]) {
    prism(b, [[-0.26, 0.5], [0.34, 0.5], [0.22, 1.12], [0.0, 1.12]], s * 0.2, s * 0.26, GREEN_DK);
    cyl(b, 0.085, 0.085, 0.05, GREEN_LT, [TRUNNION[0], TRUNNION[1], s * 0.28], ALONG_Z, 9);
    // volantes de giro e de elevação
    b.add(new THREE.TorusGeometry(0.1, 0.012, 4, 12), STEEL, { pos: [-0.24, 0.84, s * 0.33] });
    for (let k = 0; k < 2; k++) box(b, 0.19, 0.018, 0.012, STEEL, [-0.24, 0.84, s * 0.33], [0, 0, k * (Math.PI / 2) + 0.4]);
    cyl(b, 0.014, 0.014, 0.1, STEEL, [-0.24, 0.84, s * 0.29], ALONG_Z, 5);
  }
  // escudo: chapa curva alta, aberta atrás, com a fenda do tubo no meio (duas metades e a testa de cima e de baixo)
  const R = 0.5;
  const shell = (from: number, to: number, y0: number, y1: number, n: number) => {
    ring(b, [[R, y0], [R, y1]], from, to, n, GREEN);
    ring(b, [[R - 0.035, y1], [R - 0.035, y0]], from, to, n, GREEN_DK);
    ring(b, [[R, y1], [R - 0.035, y1]], from, to, n, GREEN_LT);
  };
  const slit = 0.3;
  shell(-2.0, -slit, 0.56, 1.42, 9);
  shell(slit, 2.0, 0.56, 1.42, 9);
  shell(-slit, slit, 0.56, 0.86, 3);
  shell(-slit, slit, 1.3, 1.42, 3);
  // abas de reforço: rebites grandes numa fileira de cada lado
  for (const s of [-1, 1])
    for (let k = 0; k < 6; k++)
      for (const y of [0.63, 1.35]) {
        const an = s * (0.42 + k * 0.29);
        cyl(b, 0.014, 0.014, 0.014, GREEN_LT, [Math.cos(an) * (R + 0.005), y, Math.sin(an) * (R + 0.005)], [0, -an, Math.PI / 2], 5);
      }
  // luneta de pontaria em cima do escudo
  box(b, 0.1, 0.05, 0.05, STEEL, [0.08, 1.445, -0.3]);
  cyl(b, 0.026, 0.02, 0.42, STEEL, [0.14, 1.49, -0.3], ALONG_X, 7);
  // plataforma dos artilheiros, em balanço sobre o poço, com as mãos-francesas
  box(b, 0.5, 0.025, 0.74, STEEL, [-0.56, 0.5, 0]);
  for (const s of [-1, 1]) box(b, 0.46, 0.03, 0.03, GREEN_DK, [-0.5, 0.39, s * 0.3], [0, 0, -0.42]);
  // cor da nação: a borda de cima do escudo
  ring(l.accent, [[R + 0.006, 1.31], [R + 0.006, 1.4]], -2.0, 2.0, 16, '#ffffff');
  return l.build();
}

/** Berço (eleva em volta dos munhões): calha, cilindros do freio e da mola por baixo. */
function coastGunCradle(): ModelLayers {
  const l = layers();
  const b = l.body;
  crate(b, 1.0, 0.13, 0.27, 0.02, GREEN_DK, [0, -0.09, 0]);
  cyl(b, 0.045, 0.045, 0.52, STEEL, [0, 0, 0], ALONG_Z, 8);
  for (const s of [-1, 1]) {
    cyl(b, 0.052, 0.052, 1.02, GREEN, [-0.2, -0.2, s * 0.075], ALONG_X, 9);
    cyl(b, 0.06, 0.06, 0.05, STEEL, [-0.7, -0.2, s * 0.075], ALONG_X, 9);
    cyl(b, 0.06, 0.06, 0.05, STEEL, [0.3, -0.2, s * 0.075], ALONG_X, 9);
  }
  crate(b, 0.1, 0.2, 0.26, 0.015, GREEN, [-0.45, -0.13, 0]);
  return l.build();
}

/** Tubo (recua): longo, em três diâmetros, com o reforço da boca, a culatra de parafuso e a alavanca. */
function coastGunTube(): ModelLayers {
  const l = layers();
  const b = l.body;
  const X = TUBE_END;
  lathe(
    b,
    [
      [-0.96, 0],
      [-0.96, 0.135],
      [-0.9, 0.15],
      [-0.66, 0.15],
      [-0.65, 0.132],
      [0.42, 0.125],
      [0.43, 0.108],
      [0.96, 0.096],
      [0.97, 0.088],
      [X - 0.14, 0.064],
      [X - 0.05, 0.075],
      [X, 0.072],
      [X, 0.045],
    ],
    GREEN,
    [0, 0, 0],
    14,
  );
  bore(b, X, 0.045, 0.22, 12);
  cyl(b, 0.155, 0.155, 0.05, GREEN_LT, [-0.72, 0, 0], ALONG_X, 14);
  cyl(b, 0.09, 0.1, 0.09, STEEL, [-1.0, 0, 0], [0, 0, -Math.PI / 2], 10);
  cyl(b, 0.03, 0.03, 0.05, BRASS, [-1.06, 0, 0], ALONG_X, 7);
  box(b, 0.035, 0.035, 0.26, STEEL, [-1.0, 0.02, 0.15], [0.35, 0, 0]);
  box(b, 0.12, 0.14, 0.05, STEEL, [-0.92, 0, 0.15]);
  // cor da nação: uma cinta no tubo, à frente do escudo
  l.accent.add(new THREE.CylinderGeometry(0.0925, 0.0985, 0.12, 14, 1, true), '#ffffff', { pos: [0.89, 0, 0], rot: [0, 0, -Math.PI / 2] });
  return l.build();
}

export const COAST_1914: CoastSpec = {
  upper: coastGunUpper,
  cradle: coastGunCradle,
  tube: coastGunTube,
  trunnion: TRUNNION,
  ledge: COAST_LEDGE,
  muzzle: [TUBE_END + 0.03, 0, 0],
  recoil: 0.24,
  keep: 1.08,
  stations: [
    [-1.13, 0.34, -0.25],
    [-1.08, -0.46, 0.35],
    [-0.12, -1.18, 0.05],
  ],
  traverse: 1.6,
  rest: 0.06,
  lift: (d) => THREE.MathUtils.clamp(0.04 + d * 0.0055, 0.04, 0.3),
};

/** A peça parada, com o tubo erguido `lift`: miniatura do painel e fantasma da obra. */
export function coastStill(spec: CoastSpec, lift: number): ModelLayers {
  const out = layers();
  const at = new THREE.Matrix4().makeTranslation(...spec.trunnion).multiply(new THREE.Matrix4().makeRotationZ(lift));
  for (const [part, m] of [
    [spec.upper(), new THREE.Matrix4()],
    [spec.cradle(), at],
    [spec.tube(), at],
  ] as const)
    for (const k of ['body', 'accent', 'glass'] as const) {
      out[k].merge(part[k], m);
      part[k].dispose();
    }
  return out.build();
}
