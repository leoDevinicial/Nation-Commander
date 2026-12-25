import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { modelDetail, type PartBuilder } from './kit.ts';
import { finishSoldierPart, SURFACE, type V3 } from './soldierPrims.ts';

/**
 * Corte e costura dos trajes camuflados dos atiradores (25/12, `epochSniper.ts` e `epochSmock.ts`): o pano é uma
 * superfície calculada, com as dobras na forma; costuras, bolsos e fitas são retalhos da mesma superfície. A estampa, a
 * trama e o relevo do tecido saem do material (`withCamo`), pelo valor de `aCamo` de cada retalho.
 */

/** Lona pintada à mão (atirador de 1914). */
export const PAINTED = -1;
/** Estampa Sumpfmuster 43 (atirador de 1939). Até mais 0,45 para baixo só desloca o desenho, para as peças não se repetirem. */
export const SWAMP = -2;

export const FACET = { facet: true, camo: new Set<string>() };

/** Superfície: `u` ao longo da peça (sentido do eixo), `a` em volta. */
export type Surf = (u: number, a: number) => V3;
/**
 * Costura de um ponto do pano para o caimento (`drape.ts`, `aCloth`): folga (0 preso, 1 solto), altura do vinco que se
 * forma quando a junta dobra (com sinal: crista ou fundo) e quanto é saia (gira com as coxas).
 */
export type Slack = (p: V3) => V3;
export const PINNED: Slack = () => [0, 0, 0];
export const TAU = Math.PI * 2;
export const bell = (x: number, c: number, w: number): number => Math.exp(-(((x - c) / w) ** 2));

/** Interpola uma tabela [u, ...valores] em linha reta (as normais lisas saem da média dos dois lados). */
export function table(rows: readonly (readonly number[])[]): (u: number) => number[] {
  return (u) => {
    let i = 0;
    while (i < rows.length - 2 && u > rows[i + 1]![0]!) i++;
    const [p, q] = [rows[i]!, rows[i + 1]!];
    const f = THREE.MathUtils.clamp((u - p[0]!) / (q[0]! - p[0]!), 0, 1);
    return p.slice(1).map((v, k) => v + (q[k + 1]! - v) * f);
  };
}

/** Junta retalhos de pano: posição, normal lisa da própria superfície, cor e os atributos do material. */
export class Cloth {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly fin: number[] = [];
  private readonly hang: number[] = [];
  private readonly c = new THREE.Color();
  /** Folga dos próximos retalhos. */
  slack: Slack = PINNED;

  /** `camo`: acabamento do material (`PAINTED`, `SWAMP`) dos próximos retalhos. */
  constructor(public camo: number) {}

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
          this.fin.push(this.camo);
          this.hang.push(...this.slack(v.p));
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
    g.setAttribute('aCamo', new THREE.Float32BufferAttribute(this.fin, 1));
    g.setAttribute('aCloth', new THREE.Float32BufferAttribute(this.hang, 3));
    return g;
  }
}

const steps = (from: number, to: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
export const more = (n: number): number => (modelDetail() === 'standard' ? n : modelDetail() === 'ultra' ? Math.round(n * 1.3) : Math.round(n * 1.6));
/** Volta inteira, com a emenda atrás. */
export const round = (n: number): number[] => steps(-Math.PI, Math.PI, more(n));

/** Junta o pano (liso) e as ferragens (facetadas) numa peça só; `slack`: a folga do pano debaixo delas. */
export function sewn(cloth: Cloth, gear?: PartBuilder, slack: Slack = PINNED): THREE.BufferGeometry {
  const c = cloth.build();
  if (!gear || gear.isEmpty) return c;
  const g = gear.build();
  finishSoldierPart(g, FACET);
  const at = g.getAttribute('position');
  const hang = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) hang.set(slack([at.getX(i), at.getY(i), at.getZ(i)]), i * 3);
  g.setAttribute('aCloth', new THREE.BufferAttribute(hang, 3));
  const out = mergeGeometries([c, g], false);
  if (!out) throw new Error('Falha ao costurar o traje do atirador');
  c.dispose();
  g.dispose();
  out.computeBoundingSphere();
  return out;
}

/** Tubo de pano no eixo +x do osso. */
export const alongX =
  (r: (u: number) => number, fold: (u: number, a: number) => number): Surf =>
  (u, a) => {
    const k = r(u) * (1 + fold(u, a));
    return [u, Math.sin(a) * k, Math.cos(a) * k * 0.96];
  };

/** Tubo de pano que desce no eixo −y do osso (pernas): tabela de [raio, avanço em x]. */
export const down =
  (r: (y: number) => number[], fold: (y: number, a: number) => number): Surf =>
  (y, a) => {
    const [k, cx] = r(y) as [number, number];
    const f = k * (1 + fold(y, a));
    return [cx + Math.cos(a) * f, y, Math.sin(a) * f * 0.93];
  };

/** Folga das mangas ao longo do osso: presa no ombro e no punho, solta no meio, com os vincos junto do cotovelo. */
export const upperSlack =
  (L: number): Slack =>
  ([x, y, z]) => [
    0.85 * bell(x, L * 0.72, L * 0.42),
    0.0085 * Math.sin(x * 105 + Math.atan2(y, z)) * bell(x, L * 0.86, L * 0.24) * (1 - THREE.MathUtils.smoothstep(x, L, L + 0.03)),
    0,
  ];
export const foreSlack =
  (L: number): Slack =>
  ([x, y, z]) => [
    0.25 + 0.65 * bell(x, L * 0.4, L * 0.4),
    0.0085 * Math.sin(x * 105 - Math.atan2(y, z)) * bell(x, L * 0.12, L * 0.26) * THREE.MathUtils.smoothstep(x, -0.035, 0),
    0,
  ];
