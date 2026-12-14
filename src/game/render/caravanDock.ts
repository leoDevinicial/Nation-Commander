/**
 * Doca de carga das caravanas (14/12, `docs/GARAGEM_E_FORMACAO.md`). Só visual.
 *
 * Na simulação a caravana parte do centro do QG e chega ao centro da prefeitura (o trecho até a primeira estrada
 * atravessa o prédio). O desenho nunca mostra o caminhão dentro do edifício. Enquanto a posição da simulação está no
 * terreno do prédio, ele fica estacionado na vaga de carga, sobre a estrada colada ao prédio, de frente para a porta.
 * Na saída, dá ré manobrando até apontar para a estrada.
 * Renda, tempo de viagem e rota seguem os da simulação.
 */

export interface Dock {
  /** Centro do prédio (mundo, plano x/y da simulação) e meia largura do terreno dele. */
  x: number;
  y: number;
  half: number;
  /** Tamanho da célula (a vaga é a célula de estrada colada ao prédio). */
  cell: number;
}

/** O lado da vaga, lembrado por prédio (a caravana no centro do prédio não diz de que lado veio). */
export interface DockSide {
  ux: number;
  uy: number;
}

export interface DrawnPose {
  x: number;
  y: number;
  heading: number;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Meio comprimento do caminhão da caravana (modelo `cargoVehicle('caravan')`, 2,63 de ponta a ponta). */
export const TRUCK_HALF = 1.32;
/** Folga entre o para-choque e a borda do terreno do prédio. */
const GAP = 0.08;

/**
 * Ponto da vaga no lado `u`: o caminhão para com o para-choque colado à borda do terreno do prédio (distância de
 * Chebyshev `half + GAP`), e o corpo dele fica sobre a estrada.
 */
export function bayPoint(d: Dock, u: DockSide): { x: number; y: number } {
  const k =
    (d.half + GAP) / Math.max(Math.abs(u.ux), Math.abs(u.uy), 1e-6) +
    TRUCK_HALF;
  return { x: d.x + u.ux * k, y: d.y + u.uy * k };
}

/** O lado da vaga, arredondado para uma das 8 direções da grade (as estradas ligam pelos lados e pelas quinas). */
export function snapSide(dx: number, dy: number): DockSide {
  const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  const r = (v: number): number => Math.round(v * 1e9) / 1e9;
  return { ux: r(Math.cos(a)), uy: r(Math.sin(a)) };
}

/**
 * Pose desenhada do caminhão perto de uma doca. Devolve null fora do terreno do prédio (o caminhão segue a posição da
 * simulação) e atualiza `mem` com o lado da vaga quando a posição o revela.
 */
export function dockPose(
  x: number,
  y: number,
  heading: number,
  d: Dock,
  mem: { side: DockSide | null },
): DrawnPose | null {
  const dx = x - d.x;
  const dy = y - d.y;
  const cheb = Math.max(Math.abs(dx), Math.abs(dy));
  // a doca começa onde o caminhão estacionado termina: chegando, ele para ali, sem salto
  if (cheb > d.half + d.cell + 1e-3) return null;
  const r = Math.hypot(dx, dy);
  // no meio do prédio a direção é ruído: vale o lado já visto
  if (r > d.half * 0.35) mem.side = snapSide(dx, dy);
  const u = mem.side ?? { ux: 0, uy: 1 };
  const bay = bayPoint(d, u);
  const bayCheb = Math.max(Math.abs(bay.x - d.x), Math.abs(bay.y - d.y));
  if (cheb > bayCheb + 1e-3) return null;
  const inward = Math.atan2(-u.uy, -u.ux);
  const out = Math.cos(heading - Math.atan2(u.uy, u.ux));
  // saída: avança pelo trecho de dentro do prédio (t 0 → 1); o caminhão estacionado de frente dá ré girando
  const full = Math.hypot(bay.x - d.x, bay.y - d.y);
  const t = Math.min(1, r / full);
  if (out > 0.3 && t > 0.01) {
    const e = smooth(t);
    const arc = Math.sin(Math.PI * t);
    // recua um pouco para fora e para o lado enquanto gira meia-volta (o sentido do giro segue o lado do recuo)
    const px = -u.uy;
    const py = u.ux;
    return {
      x: bay.x + u.ux * 0.45 * arc + px * 0.4 * arc,
      y: bay.y + u.uy * 0.45 * arc + py * 0.4 * arc,
      heading: inward + Math.PI * e,
    };
  }
  // chegando, descarregando ou sem estrada: estacionado na vaga, de frente para a porta
  return { x: bay.x, y: bay.y, heading: inward };
}
