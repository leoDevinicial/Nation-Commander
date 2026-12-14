/**
 * Doca de carga das caravanas (14/12, `docs/GARAGEM_E_FORMACAO.md`). Só visual.
 *
 * Na simulação a caravana parte do centro do QG e chega ao centro da prefeitura (o trecho até a primeira estrada
 * atravessa o prédio). O desenho nunca mostra o caminhão dentro do edifício. Enquanto a posição da simulação está no
 * terreno do prédio, ele fica estacionado na vaga de carga, numa baia ao lado da estrada colada ao prédio (fora da
 * pista), de frente para a porta. Chegando, sai da pista para a baia; na saída, dá ré manobrando e volta à estrada.
 * Renda, tempo de viagem e rota seguem os da simulação.
 */

export interface Dock {
  /** Centro do prédio (mundo, plano x/y da simulação) e meia largura do terreno dele. */
  x: number;
  y: number;
  half: number;
  /** Tamanho da célula (largura da estrada). */
  cell: number;
  /** Chão livre para a baia ao lado da estrada (sem prédio, lote nem água)? Sem ela, a vaga fica sobre a estrada. */
  free?: (x: number, y: number) => boolean;
}

/**
 * O lado da vaga, lembrado por prédio (a caravana no centro do prédio não diz de que lado veio). `lat`: de que lado da
 * estrada fica a baia (+1, −1, ou 0 = sobre a estrada, quando não há chão livre ao lado).
 */
export interface DockSide {
  ux: number;
  uy: number;
  lat?: number;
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
/** Trecho da estrada em que o caminhão sai da pista para a baia (e volta a ela na saída). */
export const BAY_RAMP = 2.6;

/** Distância da baia, medida ao longo do lado `u`, do centro do prédio até o centro do caminhão estacionado. */
function along(d: Dock, u: DockSide): number {
  return (d.half + GAP) / Math.max(Math.abs(u.ux), Math.abs(u.uy), 1e-6) + TRUCK_HALF;
}

/** Afastamento da baia em relação ao meio da estrada: meia pista mais meio caminhão e uma folga. */
export function bayOffset(d: Dock): number {
  return d.cell / 2 + 0.7;
}

/**
 * Ponto da vaga no lado `u` (14/12): o caminhão para com o para-choque colado à borda do terreno do prédio, numa baia
 * ao lado da estrada (`u.lat`), fora da pista. Sem chão livre ao lado, sobre a estrada.
 */
export function bayPoint(d: Dock, u: DockSide): { x: number; y: number } {
  const k = along(d, u);
  const l = (u.lat ?? 0) * bayOffset(d);
  return { x: d.x + u.ux * k - u.uy * l, y: d.y + u.uy * k + u.ux * l };
}

/** O lado da vaga, arredondado para uma das 8 direções da grade (as estradas ligam pelos lados e pelas quinas). */
export function snapSide(dx: number, dy: number): DockSide {
  const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  const r = (v: number): number => Math.round(v * 1e9) / 1e9;
  return { ux: r(Math.cos(a)), uy: r(Math.sin(a)) };
}

/** Escolhe o lado da baia: o primeiro com chão livre sob ela e no trecho em que o caminhão sai da pista. */
function pickLat(d: Dock, u: DockSide): number {
  if (!d.free) return 0;
  const k = along(d, u);
  const l = bayOffset(d);
  for (const sgn of [1, -1]) {
    let ok = true;
    for (const t of [-TRUCK_HALF * 0.8, 0, TRUCK_HALF * 0.8, TRUCK_HALF + BAY_RAMP * 0.4])
      if (!d.free(d.x + u.ux * (k + t) - u.uy * l * sgn, d.y + u.uy * (k + t) + u.ux * l * sgn)) ok = false;
    if (ok) return sgn;
  }
  return 0;
}

/**
 * Pose desenhada do caminhão perto de uma doca. Devolve null longe dela (o caminhão segue a posição da simulação) e
 * atualiza `mem` com o lado da vaga quando a posição o revela. No trecho `BAY_RAMP` antes da vaga, o caminhão sai da
 * pista para a baia (chegando) ou volta a ela (saindo), em curva suave.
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
  if (cheb > d.half + d.cell + BAY_RAMP + 1e-3) return null;
  const r = Math.hypot(dx, dy);
  // no meio do prédio a direção é ruído: vale o lado já visto
  if (r > d.half * 0.35) {
    const s = snapSide(dx, dy);
    if (!mem.side || mem.side.ux !== s.ux || mem.side.uy !== s.uy) mem.side = { ...s, lat: pickLat(d, s) };
  }
  const u = mem.side ?? { ux: 0, uy: 1, lat: pickLat(d, { ux: 0, uy: 1 }) };
  mem.side ??= u;
  const k = along(d, u);
  const L = (u.lat ?? 0) * bayOffset(d);
  const px = -u.uy;
  const py = u.ux;
  const ra = dx * u.ux + dy * u.uy;
  const outward = Math.cos(heading - Math.atan2(u.uy, u.ux)) > 0.3;
  if (ra > k) {
    // fora da vaga, na estrada: sai da pista (ou volta a ela) no trecho da rampa
    if (ra > k + BAY_RAMP || L === 0) return null;
    const s = (ra - k) / BAY_RAMP;
    const lat = L * (1 - smooth(s));
    const dl = (-L * 6 * s * (1 - s)) / BAY_RAMP;
    const tx = u.ux + px * dl;
    const ty = u.uy + py * dl;
    return { x: x + px * lat, y: y + py * lat, heading: outward ? Math.atan2(ty, tx) : Math.atan2(-ty, -tx) };
  }
  const bay = bayPoint(d, u);
  const inward = Math.atan2(-u.uy, -u.ux);
  // saída: avança pelo trecho de dentro do prédio (t 0 → 1); o caminhão estacionado de frente dá ré girando
  const t = Math.min(1, Math.max(0, ra) / k);
  if (outward && t > 0.01) {
    const e = smooth(t);
    const arc = Math.sin(Math.PI * t);
    // recua um pouco para fora e para o lado da baia (longe da estrada) enquanto gira meia-volta
    const side = (u.lat ?? 1) || 1;
    return {
      x: bay.x + u.ux * 0.45 * arc + px * 0.4 * arc * side,
      y: bay.y + u.uy * 0.45 * arc + py * 0.4 * arc * side,
      heading: inward + Math.PI * e * side,
    };
  }
  // chegando, descarregando ou sem estrada: estacionado na vaga, de frente para a porta
  return { x: bay.x, y: bay.y, heading: inward };
}
