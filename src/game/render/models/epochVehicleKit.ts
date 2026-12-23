import * as THREE from 'three';
import type { ModelLayers, PartBuilder } from './kit.ts';
import { paint, type V3 } from './soldierPrims.ts';
import { fine, finishLayers } from './vehicleKit.ts';

/**
 * O que os veículos da Primeira Grande Guerra dividem (`docs/VEICULOS_EPOCA.md`): a paleta, a camuflagem pintada à mão e as
 * chapas rebitadas. Um só lugar, para o tanque, o blindado e os próximos lerem como a mesma família.
 */

/** Chapa: areia; as manchas verde-acinzentadas saem do shader (camuflagem pintada à mão, `aCamo` ≥ 2). */
export const PLATE = paint('#a3835c', 'armor');
/** Chapas sem mancha: portas abertas (a face de dentro, crua) e caixas. */
export const BARE = paint('#8d7a5d', 'armor');
/** Por dentro da caixa do motorista. */
export const INSIDE = paint('#76603f', 'armor');
/** Esteira e rodagem: aço com barro seco. */
export const IRON = paint('#6a5b4d', 'tread');
export const IRON_DK = paint('#51463c', 'tread');
/** Canhão e a mola; ferragens e travessas pintadas. */
export const DARK = paint('#38352f', 'gunmetal');
export const HARD = paint('#575044', 'armor');

/**
 * Acabamento com a pintura de 1917 nas chapas `PLATE` (`aCamo` ≥ 2, `withCamo`). `green`: 0 = areia e verde meio a meio;
 * até 0,5, mais verde.
 */
export const finish1917 = (l: ModelLayers, green = 0): ModelLayers => finishLayers(l, { camo: new Set<string>([PLATE]), scale: 2 + green });

export const ID = new THREE.Matrix4();

/** Rebite: cabeça baixa de quatro faces (seis no Alto), com a base na chapa e apontando para `n`. */
export function rivet(b: PartBuilder, at: V3, n: V3, r = 0.0135, color: string = PLATE): void {
  const g = new THREE.ConeGeometry(r * 1.1, r * 0.75, fine() ? 6 : 4, 1, true);
  g.translate(0, r * 0.36, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n).normalize()));
  b.add(g, color, { pos: at });
}
/** Fileira de `n` rebites de `a` até `c`. */
export function rivets(b: PartBuilder, a: V3, c: V3, n: number, normal: V3, r?: number, color?: string): void {
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0.5 : i / (n - 1);
    rivet(b, [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k, a[2] + (c[2] - a[2]) * k], normal, r, color);
  }
}

/** Pneu com pó de estrada. */
const TYRE = paint('#5d564e', 'rubber');
/** Pneu estreito e aro das rodas de 1914 (eixo em z); os raios e o cubo são de cada carro. */
export function tyreAndRim(b: PartBuilder, r: number, w: number, rim: string = IRON_DK): void {
  const ring = (profile: [number, number][], n: number, color: string) => {
    const g = new THREE.LatheGeometry(
      profile.map(([a, z]) => new THREE.Vector2(a, z)),
      n,
    );
    g.rotateX(Math.PI / 2);
    b.add(g, color);
  };
  const h = w / 2;
  const n = fine() ? 28 : 20;
  ring(
    [
      [r - 0.052, -h * 0.8],
      [r - 0.012, -h],
      [r, -h * 0.45],
      [r, h * 0.45],
      [r - 0.012, h],
      [r - 0.052, h * 0.8],
    ],
    n,
    TYRE,
  );
  ring(
    [
      [r - 0.052, h * 0.8],
      [r - 0.07, h * 0.5],
      [r - 0.07, -h * 0.5],
      [r - 0.052, -h * 0.8],
    ],
    n,
    rim,
  );
}
