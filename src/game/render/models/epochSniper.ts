import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ArmDress, EpochArmy } from './epochSoldier.ts';
import { layers, modelDetail, PartBuilder, type ModelLayers } from './kit.ts';
import { box, cyl, egg, finishSoldierPart, paint, SURFACE, tube, type V3 } from './soldierPrims.ts';

/**
 * Traje camuflado do atirador de 1914 (25/12, `docs/INFANTARIA_EPOCA.md`): macacão de lona pintado à mão, com capuz, das
 * experiências francesas de 1914–1915, pelas fotos do Musée de l'Armée enviadas pelo responsável. Largo, amarrado na
 * cintura por uma faixa do mesmo pano, carreira de botões, bolso no peito, mangas mais pardas e pernas franzidas no
 * tornozelo. Igual para todos os países.
 *
 * O pano é uma superfície calculada (`Cloth`): as dobras são da forma e as costuras, o bolso e a faixa acompanham o
 * corpo. A trama, os vincos finos e a tinta salpicada saem do material (`aCamo` = `PAINTED`, `withCamo`).
 *
 * As aberturas do capuz são fundos escuros: nem olho, nem boca, nem pele, como em todos os soldados. A cor da nação vai
 * no lenço do pescoço e nas braçadeiras.
 */

/** Valor de `aCamo` que liga o acabamento de lona pintada no material. */
export const PAINTED = -1;

const CLOTH = '#87846c';
const SLEEVE = '#937e60';
const HOOD = '#908a70';
const HEM = '#aea283';
const SEAM = '#5c5747';
const HOLE = paint('#15130f', 'knit');
const LEATHER = paint('#4d3a28', 'leather');
const LEATHER_DK = paint('#362a1f', 'leather');
const BUTTON = paint('#4a3c2b', 'leather');
const BRASS = paint('#77694a', 'metal');
const BAG = paint('#7a7154', 'fabric');
const BAG_DK = paint('#665e47', 'fabric');
const BOOT = paint('#2b2622', 'leather');
const SOLE = paint('#1c1916', 'rubber');
const GLOVE = paint('#4b3d2e', 'leather');
const FACET = { facet: true, camo: new Set<string>() };

/** Superfície: `u` ao longo da peça (sentido do eixo), `a` em volta. */
type Surf = (u: number, a: number) => V3;
const TAU = Math.PI * 2;
const bell = (x: number, c: number, w: number): number => Math.exp(-(((x - c) / w) ** 2));

/** Interpola uma tabela [u, ...valores] em linha reta (as normais lisas saem da média dos dois lados). */
function table(rows: readonly (readonly number[])[]): (u: number) => number[] {
  return (u) => {
    let i = 0;
    while (i < rows.length - 2 && u > rows[i + 1]![0]!) i++;
    const [p, q] = [rows[i]!, rows[i + 1]!];
    const f = THREE.MathUtils.clamp((u - p[0]!) / (q[0]! - p[0]!), 0, 1);
    return p.slice(1).map((v, k) => v + (q[k + 1]! - v) * f);
  };
}

/** Junta retalhos de pano: posição, normal lisa da própria superfície, cor e os atributos do material. */
class Cloth {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly c = new THREE.Color();

  /**
   * Malha de `us` × `as` da superfície `s`, afastada `off` ao longo da normal. `tone(u, a)` clareia ou escurece a cor.
   */
  sheet(s: Surf, us: readonly number[], as: readonly number[], color: string, off = 0, tone?: (u: number, a: number) => number): this {
    const du = 0.002;
    const da = 0.02;
    const grid = us.map((u) =>
      as.map((a) => {
        const [p0, p1, q0, q1] = [s(u - du, a), s(u + du, a), s(u, a - da), s(u, a + da)];
        const [ux, uy, uz] = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
        const [vx, vy, vz] = [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]];
        const n: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        const len = Math.hypot(...n) || 1;
        const p = s(u, a);
        for (let i = 0; i < 3; i++) {
          n[i] = n[i]! / len;
          p[i] = p[i]! + n[i]! * off;
        }
        // oclusão: faces viradas para baixo um pouco mais escuras, como no resto da farda
        const k = (tone?.(u, a) ?? 1) * (1 - 0.22 * Math.max(0, -n[1]) ** 2);
        this.c.set(color).multiplyScalar(k);
        return { p, n, c: [this.c.r, this.c.g, this.c.b] };
      }),
    );
    for (let i = 0; i < us.length - 1; i++)
      for (let j = 0; j < as.length - 1; j++) {
        const [w, x, y, z] = [grid[i]![j]!, grid[i + 1]![j]!, grid[i + 1]![j + 1]!, grid[i]![j + 1]!];
        for (const v of [w, x, z, x, y, z]) {
          this.pos.push(...v.p);
          this.nor.push(...v.n);
          this.col.push(...v.c);
        }
      }
    return this;
  }

  /** Só posição, normal e cor: peça na cor da nação. */
  plain(): THREE.BufferGeometry {
    const g = this.build();
    g.deleteAttribute('aSurf');
    g.deleteAttribute('aCamo');
    return g;
  }

  build(): THREE.BufferGeometry {
    const n = this.pos.length / 3;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const surf = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) surf.set(SURFACE.fabric, i * 2);
    g.setAttribute('aSurf', new THREE.BufferAttribute(surf, 2));
    g.setAttribute('aCamo', new THREE.BufferAttribute(new Float32Array(n).fill(PAINTED), 1));
    return g;
  }
}

const steps = (from: number, to: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
const more = (n: number): number => (modelDetail() === 'standard' ? n : modelDetail() === 'ultra' ? Math.round(n * 1.3) : Math.round(n * 1.6));
/** Volta inteira, com a emenda atrás. */
const round = (n: number): number[] => steps(-Math.PI, Math.PI, more(n));

/** Junta o pano (liso) e as ferragens (facetadas) numa peça só. */
function sewn(cloth: Cloth, gear?: PartBuilder): THREE.BufferGeometry {
  const c = cloth.build();
  if (!gear || gear.isEmpty) return c;
  const g = gear.build();
  finishSoldierPart(g, FACET);
  const out = mergeGeometries([c, g], false);
  if (!out) throw new Error('Falha ao costurar o traje do atirador');
  c.dispose();
  g.dispose();
  out.computeBoundingSphere();
  return out;
}

// ------------------------------------------------------------------ tronco

/** Altura da faixa da cintura. */
const WAIST = 0.05;
// [y, meia espessura x, meia largura z, avanço em x]
const BODY = table([
  [-0.1, 0.07, 0.088, 0],
  [-0.055, 0.1, 0.124, 0],
  [-0.005, 0.11, 0.132, 0],
  [0.026, 0.092, 0.115, 0],
  [WAIST, 0.087, 0.111, 0],
  [0.074, 0.092, 0.116, 0],
  [0.108, 0.109, 0.136, 0.004],
  [0.16, 0.106, 0.138, 0.006],
  [0.23, 0.108, 0.15, 0.006],
  [0.28, 0.092, 0.146, 0.002],
  [0.315, 0.07, 0.106, 0],
  [0.345, 0.056, 0.064, 0],
]);

/** O corpo do macacão: `phase` muda as dobras de um soldado para o outro. */
const bodyOf =
  (phase: number): Surf =>
  (y, a) => {
    const [rx, rz, cx] = BODY(y) as [number, number, number];
    // franzido junto da faixa, dobras que caem do ombro e papos de pano acima e abaixo da cintura
    const gather = 0.05 * Math.cos(a * 8 + phase) * (bell(y, WAIST + 0.05, 0.03) + bell(y, WAIST - 0.05, 0.035));
    const drape = 0.028 * Math.sin(a * 3 + y * 26 + phase) * bell(y, 0.17, 0.08) + 0.03 * Math.sin(a * 5 - y * 40 + phase) * bell(y, -0.07, 0.05);
    const k = 1 + gather + drape;
    return [cx + Math.cos(a) * rx * k, y, Math.sin(a) * rz * k];
  };

/** Tronco: macacão, carreira de botões, bolso, remendo, faixa amarrada e o pouco equipamento que se leva. */
export function sniperTorso(slot: number): ModelLayers {
  const l = layers();
  const S = bodyOf(slot * 2.1);
  const cloth = new Cloth();
  // sujeira: barra e barriga mais escuras (quem atira deitado), ombros desbotados
  const wear = (y: number, a: number) => 0.9 + 0.16 * THREE.MathUtils.smoothstep(y, 0, 0.3) - 0.07 * Math.max(0, Math.cos(a)) * (1 - THREE.MathUtils.smoothstep(y, 0.05, 0.25));
  cloth.sheet(S, [-0.1, -0.06, -0.012, 0.026, 0.074, 0.106, 0.16, 0.215, 0.26, 0.3, 0.33], round(14), CLOTH, 0, wear);
  // vista dos botões, com a costura da beirada
  const up = [-0.075, -0.012, 0.026, 0.074, 0.106, 0.16, 0.215, 0.26, 0.31];
  cloth.sheet(S, up, [-0.15, 0, 0.17], CLOTH, 0.0045, (y, a) => wear(y, a) * 1.06);
  cloth.sheet(S, up, [0.17, 0.21], SEAM, 0.0035);
  // bolso do peito com a aba, à esquerda do soldado; remendo costurado à direita
  const pocket = (y0: number, y1: number, a0: number, a1: number, off: number, tone: number) => {
    cloth.sheet(S, [y0 - 0.004, y1], [a0 - 0.035, (a0 + a1) / 2, a1 + 0.035], SEAM, off * 0.45);
    cloth.sheet(S, [y0, y1], [a0, (a0 + a1) / 2, a1], CLOTH, off, () => tone);
  };
  pocket(0.158, 0.222, -0.95, -0.42, 0.007, 1.02);
  pocket(0.2, 0.228, -0.98, -0.39, 0.0115, 1.1);
  if (slot === 0) pocket(0.105, 0.15, 0.62, 1.0, 0.004, 0.84);
  else pocket(0.17, 0.215, 0.72, 1.12, 0.004, 1.16);
  // costura dos ombros e a do lado
  for (const s of [-1, 1]) cloth.sheet(S, [0.106, 0.16, 0.21, 0.25], [s * 1.62 - 0.016, s * 1.62 + 0.016], SEAM, 0.0012);
  // faixa do mesmo pano em duas voltas tortas, com o nó e as pontas caídas
  const sash =
    (lift: number, r: number): Surf =>
    (t, a) => {
      const p = S(WAIST, a);
      const k = 1 + r + 0.012 * Math.cos((t * Math.PI) / 0.018);
      return [p[0] * k, WAIST + t + lift * Math.sin(a + 0.6), p[2] * k];
    };
  const turn = round(11);
  cloth.sheet(sash(0.006, 0.1), [-0.021, -0.006, 0.008], turn, HEM, 0, () => 0.78);
  cloth.sheet(sash(-0.007, 0.14), [-0.007, 0.006, 0.02], turn, HEM, 0, (t) => (t > 0.01 ? 0.98 : 0.9));
  const end = (z: number, len: number, lean: number) => {
    // ponta da faixa: tira chata que cai pela frente da coxa
    const tail: Surf = (y, a) => [0.118 - (WAIST - y) * 0.03 + 0.004 * Math.sin(y * 70), y, z + (WAIST - y) * lean + a * 0.014];
    cloth.sheet(tail, [WAIST - len, WAIST - len * 0.5, WAIST], [-1, 1], HEM, 0, (y) => 0.8 + (y - WAIST + len) * 1.2);
  };
  end(0.03, 0.1, 0.18);
  end(0.05, 0.075, 0.42);

  const b = l.body;
  egg(b, [0.106, WAIST + 0.002, 0.036], [0.017, 0.018, 0.022], paint('#8d8064', 'fabric'), 6);
  // botões da vista e dos bolsos
  const at = (y: number, a: number, off: number): V3 => {
    const p = S(y, a);
    return [p[0] + Math.cos(a) * off, y, p[2] + Math.sin(a) * off];
  };
  for (const y of [-0.055, 0.1, 0.152, 0.204, 0.256]) cyl(b, 0.0068, 0.0068, 0.005, BUTTON, at(y, 0.02, 0.007), [0, 0, Math.PI / 2], 6);
  cyl(b, 0.0055, 0.0055, 0.005, BUTTON, at(0.206, -0.68, 0.0135), [0, 0.68, Math.PI / 2], 5);
  // cartucheira de couro no lado direito da faixa e bornal de lona atrás do quadril
  const bag = (w: number, h: number, d: number, color: string, flap: string, y: number, a: number) => {
    const p = at(y, a, d * 0.5 + 0.008);
    box(b, d, h, w, color, p, [0, -a, 0]);
    box(b, d * 1.14, h * 0.46, w * 1.07, flap, [p[0], p[1] + h * 0.3, p[2]], [0, -a, 0]);
    box(b, 0.006, h * 0.3, 0.012, BRASS, at(y - h * 0.02, a, d * 1.1 + 0.008), [0, -a, 0]);
  };
  bag(0.056, 0.05, 0.034, LEATHER, LEATHER_DK, 0.036, 0.82);
  bag(0.05, 0.05, 0.034, LEATHER, LEATHER_DK, 0.036, -0.72);
  bag(0.092, 0.088, 0.036, BAG, BAG_DK, -0.012, slot === 0 ? -2.0 : 2.0);
  // correia do bornal a tiracolo, sobre o pano
  const side = slot === 0 ? 1 : -1;
  const over: V3[] = [
    at(0.045, -side * 2.0, 0.014),
    at(0.15, -side * 2.6, 0.012),
    at(0.27, side * 2.5, 0.012),
    [-0.01, 0.332, side * 0.098],
    at(0.27, side * 0.75, 0.012),
    at(0.17, side * 0.05, 0.016),
    at(0.08, -side * 0.9, 0.014),
    at(0.03, -side * 1.75, 0.016),
  ];
  tube(b, over, 0.0085, BAG_DK, 3, 10, { ref: [0, 1, 0], ell: [0.45, 1.3] });

  return { body: sewn(cloth, b), accent: l.accent.build(), glass: l.glass.build() };
}

// ------------------------------------------------------------------ capuz

// [y, meia espessura x, meia largura z, avanço em x]
const COWL = table([
  [0.29, 0.096, 0.118, -0.006],
  [0.32, 0.082, 0.096, -0.006],
  [0.345, 0.078, 0.084, -0.004],
  [0.38, 0.088, 0.083, 0],
  [0.415, 0.095, 0.086, -0.002],
  [0.45, 0.096, 0.086, -0.008],
  [0.485, 0.085, 0.078, -0.018],
  [0.516, 0.062, 0.057, -0.032],
  [0.54, 0.033, 0.03, -0.048],
  [0.554, 0.004, 0.004, -0.06],
]);

/** Capuz: cheio, com a ponta caída para trás, franzido no pescoço e a barra solta sobre os ombros. */
const cowlOf =
  (phase: number): Surf =>
  (y, a) => {
    const [rx, rz, cx] = COWL(y) as [number, number, number];
    const front = Math.max(0, Math.cos(a));
    const k =
      1 +
      0.05 * Math.cos(a * 9 + phase) * bell(y, 0.335, 0.022) +
      0.035 * Math.sin(a * 4 + y * 60 + phase) * bell(y, 0.45, 0.06) * (1 - front) +
      0.03 * Math.cos(a * 6 + phase) * bell(y, 0.295, 0.015) +
      // o pano assenta no nariz e afunda nas órbitas
      // aba do capuz: o rolo de pano que emoldura o rosto
      0.15 * bell(Math.abs(a), 1.12, 0.17) * bell(y, 0.425, 0.07) +
      0.05 * bell(a, 0, 0.2) * bell(y, 0.412, 0.022) -
      0.045 * bell(Math.abs(a), 0.46, 0.24) * bell(y, 0.437, 0.018);
    return [cx + Math.cos(a) * rx * k, y, Math.sin(a) * rz * k];
  };

/** Cabeça: o capuz com as três aberturas debruadas (fundo escuro, sem rosto) e o lenço na cor da nação. */
export function sniperHead(slot: number): ModelLayers {
  const l = layers();
  const S = cowlOf(slot * 1.7);
  const cloth = new Cloth();
  // colunas da malha mais juntas na frente, com uma em cada lado e outra no alto da aba
  const half = [0.3, 0.62, 0.92, 1.12, 1.36, 1.85, 2.45];
  const around = [-Math.PI, ...half.map((a) => -a).reverse(), 0, ...half, Math.PI];
  // o rosto do capuz fica à sombra da aba
  const shade = (y: number, a: number) => (0.86 + 0.18 * THREE.MathUtils.smoothstep(y, 0.33, 0.47)) * (1 - 0.32 * bell(Math.abs(a), 0.9, 0.16) * bell(y, 0.42, 0.07));
  cloth.sheet(S, [0.3, 0.33, 0.36, 0.388, 0.414, 0.437, 0.462, 0.488, 0.518, 0.54, 0.554], around, HOOD, 0, shade);
  // costuras: a do meio, da testa à nuca, e as duas que armam a aba
  cloth.sheet(S, [0.36, 0.414, 0.462, 0.518, 0.54], [Math.PI - 0.045, Math.PI + 0.045], SEAM, 0.0014, () => 1.15);
  cloth.sheet(S, [0.462, 0.488, 0.518, 0.54], [-0.045, 0.045], SEAM, 0.0014, () => 1.15);
  for (const s of [-1, 1]) cloth.sheet(S, [0.36, 0.414, 0.462, 0.488, 0.518], [s * 1.36 - 0.02, s * 1.36 + 0.02], SEAM, 0.0014, () => 1.1);

  const b = l.body;
  // abertura: fundo escuro colado no pano e o debrum grosso em volta, os dois seguindo a superfície
  const hole = (ca: number, cy: number, w: number, h: number, shape: (t: number) => [number, number]) => {
    const n = modelDetail() === 'standard' ? 8 : 14;
    const p = (t: number, k: number, off: number): V3 => {
      const [x, y] = shape(t);
      const a = ca + x * w * k;
      const q = S(cy + y * h * k, a);
      return [q[0] + Math.cos(a) * off, q[1], q[2] + Math.sin(a) * off];
    };
    const v: number[] = [];
    const mid = p(0, 0, 0.0035);
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [(i / n) * TAU, ((i + 1) / n) * TAU];
      v.push(...mid, ...p(t1, 1, 0.003), ...p(t0, 1, 0.003));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    b.add(g, HOLE);
    // debrum: tira virada, alta na beirada de dentro
    const rim: number[] = [];
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [(i / n) * TAU, ((i + 1) / n) * TAU];
      const [a0, a1, m0, m1, z0, z1] = [p(t0, 0.93, 0.003), p(t1, 0.93, 0.003), p(t0, 1.06, 0.0068), p(t1, 1.06, 0.0068), p(t0, 1.2, 0.001), p(t1, 1.2, 0.001)];
      rim.push(...a0, ...a1, ...m1, ...a0, ...m1, ...m0, ...m0, ...m1, ...z1, ...m0, ...z1, ...z0);
    }
    const e = new THREE.BufferGeometry();
    e.setAttribute('position', new THREE.Float32BufferAttribute(rim, 3));
    e.computeVertexNormals();
    b.add(e, paint('#93886c', 'fabric'));
  };
  // as dos olhos largas, retas em cima e caídas para fora; a da boca, um triângulo de cantos moles
  for (const s of [-1, 1]) hole(s * 0.46, 0.437, 0.34, 0.0185, (t) => [Math.cos(t), Math.sin(t) * (Math.sin(t) > 0 ? 0.72 : 1) - 0.22 * s * Math.cos(t)]);
  hole(0, 0.389, 0.25, 0.0135, (t) => [Math.cos(t) * (1 - 0.45 * Math.sin(t)), Math.sin(t)]);

  // a frente do capuz desce solta sobre o peito, de barra torta
  const bib: Surf = (u, a) => {
    const v = -u;
    const q = S(0.372 - 0.02 * v, a * 0.88);
    const y = 0.372 - v * (0.112 + 0.012 * Math.sin(a * 5 + slot * 2) - 0.03 * a * a);
    const fall = 0.026 * Math.sin(Math.min(1, v * 1.25) * 1.4) + 0.008 * Math.cos(a * 9 + slot) * v;
    return [q[0] + 0.0015 + fall, y, q[2] * (1 + 0.12 * v) + a * 0.012 * v];
  };
  cloth.sheet(bib, [-1, -0.92, -0.62, -0.3, 0], [-1, -0.62, -0.3, 0, 0.3, 0.62, 1], HOOD, 0, (u, a) => (u < -0.95 ? 0.66 : 0.92 + 0.06 * u + 0.05 * Math.cos(a * 9 + slot)));

  // lenço da nação: volta de pano na base do capuz, por baixo da frente, com a ponta caindo nas costas
  const scarf = new Cloth();
  const wrap: Surf = (v, a) => {
    const q = S(0.33, a);
    const k = 1.05 + 0.15 * Math.sin(v * Math.PI) + 0.035 * Math.sin(a * 7 + v * 5 + slot) - 0.1 * bell(a, 0, 0.7);
    return [q[0] * k, 0.312 + 0.04 * v + 0.007 * Math.cos(a * 2), q[2] * k];
  };
  const folds = (v: number, a: number) => 0.8 + 0.2 * v + 0.08 * Math.sin(a * 7 + v * 5 + slot);
  scarf.sheet(wrap, [0, 0.35, 0.7, 1], round(12), '#ffffff', 0, folds);
  const tip: Surf = (v, a) => {
    const w = 0.06 * v;
    return [-0.108 - 0.012 * (1 - v) - 0.005 * Math.cos(a * 3) + Math.abs(a) * w * 0.3, 0.235 + 0.09 * v, -a * w];
  };
  scarf.sheet(tip, [0, 0.5, 1], [-1, -0.4, 0.4, 1], '#ffffff', 0, (v) => 0.82 + 0.14 * v);
  return { body: sewn(cloth, b), accent: scarf.plain(), glass: l.glass.build() };
}

// ------------------------------------------------------------------ mangas

/** Tubo de pano no eixo +x do osso. */
const alongX =
  (r: (u: number) => number, fold: (u: number, a: number) => number): Surf =>
  (u, a) => {
    const k = r(u) * (1 + fold(u, a));
    return [u, Math.sin(a) * k, Math.cos(a) * k * 0.96];
  };

/** Mangas largas, mais pardas que o corpo, com o pano juntando no cotovelo e a barra solta no punho. */
export const SNIPER_SLEEVES: ArmDress = {
  glove: GLOVE,
  upper(L, side) {
    const r = table([
      [-0.05, 0.004],
      [-0.032, 0.04],
      [0, 0.056],
      [L * 0.45, 0.055],
      [L * 0.85, 0.052],
      [L + 0.02, 0.043],
      [L + 0.04, 0.004],
    ]);
    const S = alongX(
      (u) => r(u)[0]!,
      (u, a) => 0.05 * Math.sin(u * 70 + a * 2 + side) * bell(u, L * 0.95, 0.06) + 0.03 * Math.sin(a * 4 + u * 20),
    );
    const c = new Cloth().sheet(S, [-0.05, -0.032, 0, L * 0.35, L * 0.7, L * 0.92, L + 0.02, L + 0.04], round(8), SLEEVE, 0, (u) => 1.04 - 0.1 * (u / L));
    // costura do ombro
    c.sheet(S, [0.006, 0.013], round(8), SEAM, 0.0015);
    // braçadeira de pano da nação, justa sobre a manga
    const accent = new Cloth().sheet(S, [L * 0.33, L * 0.5, L * 0.67], round(8), '#ffffff', 0.0035, (u) => 0.93 + 0.07 * Math.sin(u * 90));
    return { body: c.build(), accent: accent.plain(), glass: new THREE.BufferGeometry() };
  },
  fore(L, side) {
    const r = table([
      [-0.042, 0.004],
      [-0.022, 0.041],
      [0, 0.049],
      [L * 0.4, 0.052],
      [L * 0.75, 0.047],
      [L * 1.02, 0.045],
    ]);
    const S = alongX(
      (u) => r(u)[0]!,
      (u, a) => 0.055 * Math.sin(u * 62 - a * 2 + side) * bell(u, 0.045, 0.03) + 0.04 * Math.sin(a * 5 + side) * bell(u, L * 0.95, 0.05),
    );
    const c = new Cloth().sheet(S, [-0.042, -0.022, 0, 0.032, 0.065, L * 0.55, L * 0.8, L * 1.02], round(8), SLEEVE, 0, (u) => 0.98 - 0.14 * (u / L));
    // barra virada do punho e o escuro de dentro da manga
    c.sheet(S, [L * 0.88, L * 1.02], round(8), HEM, 0.003, () => 0.82);
    const inside: Surf = (u, a) => {
      const p = S(L * 1.02, a);
      const k = (u - L * 1.02) / 0.02 + 1;
      return [L * 1.02 + (1 - k) * -0.012, p[1] * (1 - 0.6 * (k - 1)), p[2] * (1 - 0.6 * (k - 1))];
    };
    c.sheet(inside, [L * 1.02, L * 1.02 + 0.02], round(8), '#3b352a');
    return { body: c.build(), accent: new THREE.BufferGeometry(), glass: new THREE.BufferGeometry() };
  },
};

// ------------------------------------------------------------------ pernas

const down =
  (r: (y: number) => number[], fold: (y: number, a: number) => number): Surf =>
  (y, a) => {
    const [k, cx] = r(y) as [number, number];
    const f = k * (1 + fold(y, a));
    return [cx + Math.cos(a) * f, y, Math.sin(a) * f * 0.93];
  };

/** Pernas do macacão: larguíssimas, joelho gasto de terra e a barra amarrada no tornozelo, sobre a bota escura. */
export function sniperLegs(leg: { thigh: number; ankle: number; sole: number; heel: number; toe: number }): {
  thigh: THREE.BufferGeometry;
  shin: THREE.BufferGeometry;
  foot: THREE.BufferGeometry;
} {
  const T = leg.thigh;
  const A = leg.ankle;
  const thigh = down(
    table([
      [-T - 0.048, 0.004, 0.006],
      [-T - 0.026, 0.047, 0.006],
      [-T + 0.02, 0.066, 0.006],
      [-0.17, 0.079, 0.005],
      [-0.06, 0.082, 0.002],
      [0.03, 0.068, 0],
    ]),
    (y, a) => 0.035 * Math.sin(a * 5 + y * 16) + 0.04 * Math.sin(y * 62 + a * 2) * bell(y, -T + 0.02, 0.05),
  );
  const t = new Cloth().sheet(
    thigh,
    [-T - 0.048, -T - 0.026, -T + 0.012, -T + 0.045, -0.17, -0.07, 0.03],
    round(10),
    CLOTH,
    0,
    (y) => 0.86 + 0.1 * THREE.MathUtils.smoothstep(y, -T, -0.05),
  );
  for (const s of [1, -1]) t.sheet(thigh, [-T + 0.045, -0.17, -0.07], [s * 1.57 - 0.03, s * 1.57 + 0.03], SEAM, 0.0012);
  const shin = down(
    table([
      [-A - 0.012, 0.052, 0],
      [-A + 0.012, 0.043, 0],
      [-A + 0.04, 0.061, 0],
      [-0.12, 0.066, 0],
      [-0.05, 0.064, 0.002],
      [0.026, 0.055, 0.006],
      [0.05, 0.004, 0.006],
    ]),
    (y, a) => 0.07 * Math.cos(a * 8) * bell(y, -A + 0.005, 0.03) + 0.045 * Math.sin(y * 58 + a * 2) * bell(y, -A + 0.06, 0.06) + 0.03 * Math.sin(a * 4 + y * 30),
  );
  const mud = (y: number, a: number) => 0.92 - 0.16 * THREE.MathUtils.smoothstep(-y, 0.06, A) - 0.1 * bell(y, 0, 0.045) * Math.max(0, Math.cos(a));
  const s = new Cloth().sheet(shin, [-A - 0.012, -A + 0.012, -A + 0.03, -A + 0.055, -0.11, -0.055, -0.01, 0.026, 0.05], round(10), CLOTH, 0, mud);
  // joelheira costurada (só na frente) e o cordão da barra
  s.sheet(shin, [-0.055, -0.02, 0.022], [-0.8, -0.27, 0.27, 0.8], SLEEVE, 0.003, () => 0.8);
  s.sheet(shin, [-A + 0.006, -A + 0.018], round(8), SEAM, 0.004);

  const f = new PartBuilder();
  egg(f, [0, 0.004, 0], [0.043, 0.036, 0.043], BOOT, 6);
  f.convex(
    [-1, 1].flatMap((k): V3[] => [
      [leg.heel - 0.004, 0.004, k * 0.033],
      [leg.heel - 0.006, -0.032, k * 0.036],
      [0.032, 0.006, k * 0.031],
      [leg.toe - 0.008, -0.01, k * 0.029],
      [leg.toe + 0.006, -0.032, k * 0.025],
    ]),
    BOOT,
  );

  box(f, leg.toe - leg.heel + 0.014, 0.014, 0.07, SOLE, [(leg.toe + leg.heel) / 2, -leg.sole + 0.007, 0]);
  return { thigh: t.build(), shin: s.build(), foot: finishSoldierPart(f.build(), FACET) };
}

/** Exército "do atirador": o mesmo traje para todos os países, com chave própria (um modelo só na memória). */
export const sniperArmy = (a: EpochArmy): EpochArmy => ({ ...a, key: 'w1-traje', suit: true });
