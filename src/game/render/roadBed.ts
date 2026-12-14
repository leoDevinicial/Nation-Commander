/**
 * Leito das estradas (16/12, 1.8.38; pedido do usuário: "a estrada entra na areia da costa e fica tudo jogado
 * esquisito na ilhota com poça de petróleo").
 *
 * Perto da água o chão desenhado segue a costa orgânica (`coast.ts`): desce em rampa até o fundo, e o ruído da margem
 * chega a pôr parte de uma célula de terra abaixo da linha d'água. A estrada, por sua vez, era assentada numa conta de
 * altura que não conhece a costa (`reliefHeight`), então flutuava sobre a água ou afundava na areia. Agora:
 * - a malha do chão sob cada estrada é levantada até o leito (aterro): dentro da célula, nunca abaixo de `BED`; em volta,
 *   um talude que desce até `BED - DROP` a `MARGIN` células, e nunca rebaixa o que já está mais alto (pé de montanha);
 * - a estrada, as poças de petróleo e o trânsito leem a altura da própria malha (`surfaceAt`), a mesma que se vê.
 * Só visual: a simulação continua na grade.
 */

/** Altura do leito (chão plano da terra). */
export const BED = 0;
/** Alcance do talude em volta da célula da estrada (células). */
export const MARGIN = 0.6;
/** Quanto o talude desce até o fim do alcance (do leito até perto do fundo d'água). */
export const DROP = 0.75;

/** Grade de vértices do chão: `nx` × `nz` vértices, passo `step`, vértice (ix, iz) em (ix·step, iz·step). */
export interface GroundGrid {
  nx: number;
  nz: number;
  step: number;
  /** Altura de cada vértice (índice iz·nx + ix). */
  y: ArrayLike<number>;
}

/**
 * Altura da superfície em (x, z), exata nos triângulos da malha (a mesma divisão do `PlaneGeometry`: cada quadrado
 * vira os triângulos a-b-d e b-c-d, com a diagonal de (ix, iz+1) a (ix+1, iz)).
 */
export function surfaceAt(g: GroundGrid, x: number, z: number): number {
  const gx = Math.min(g.nx - 1 - 1e-6, Math.max(0, x / g.step));
  const gz = Math.min(g.nz - 1 - 1e-6, Math.max(0, z / g.step));
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const i = iz * g.nx + ix;
  const a = g.y[i]!;
  const b = g.y[i + g.nx]!;
  const c = g.y[i + g.nx + 1]!;
  const d = g.y[i + 1]!;
  if (fx + fz <= 1) return a + (d - a) * fx + (b - a) * fz;
  return c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
}

/**
 * Altura mínima de cada vértice afetado pelas estradas (`cells`, índices da grade do mapa de largura `w`): `BED`
 * dentro da célula e o talude em volta. Vértices fora do alcance não aparecem.
 */
export function bedTargets(
  cells: Iterable<number>,
  w: number,
  cellSize: number,
  grid: Pick<GroundGrid, "nx" | "nz" | "step">,
): Map<number, number> {
  const out = new Map<number, number>();
  const reach = MARGIN * cellSize;
  const { nx, nz, step } = grid;
  for (const c of cells) {
    const cx = c % w;
    const cy = (c - cx) / w;
    const x0 = cx * cellSize;
    const z0 = cy * cellSize;
    const x1 = x0 + cellSize;
    const z1 = z0 + cellSize;
    const ia = Math.max(0, Math.ceil((x0 - reach) / step - 1e-6));
    const ib = Math.min(nx - 1, Math.floor((x1 + reach) / step + 1e-6));
    const ja = Math.max(0, Math.ceil((z0 - reach) / step - 1e-6));
    const jb = Math.min(nz - 1, Math.floor((z1 + reach) / step + 1e-6));
    for (let j = ja; j <= jb; j++) {
      const z = j * step;
      const dz = Math.max(0, z0 - z, z - z1);
      for (let i = ia; i <= ib; i++) {
        const x = i * step;
        const dx = Math.max(0, x0 - x, x - x1);
        const d = Math.hypot(dx, dz);
        if (d > reach + 1e-6) continue;
        const t = Math.min(1, d / reach);
        const target = BED - DROP * t * t * (3 - 2 * t);
        const k = j * nx + i;
        const prev = out.get(k);
        if (prev === undefined || target > prev) out.set(k, target);
      }
    }
  }
  return out;
}
