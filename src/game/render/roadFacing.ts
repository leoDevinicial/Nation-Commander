import type { BuildingType } from '../../../shared/sim/config.ts';

/**
 * Prédio de frente para a estrada (26/12, pedido do responsável): os modelos têm a frente em +z, e todos ficavam virados
 * para o mesmo lado, até o Centro de Comando com a estrada inicial chegando pelos fundos. Só visual: a simulação não tem
 * frente nem fundos. Porto, Canhão de Costa, bases aéreas, silo e defesas têm orientação própria e ficam de fora.
 */
export const FACES_ROAD: ReadonlySet<BuildingType> = new Set<BuildingType>([
  'hq', 'barracks', 'factory', 'warehouse', 'house', 'residential', 'market', 'rail_station', 'research_center', 'city_hall', 'refinery', 'steel_mill', 'hospital', 'school',
  'police_station', 'university', 'coal_plant', 'silo', 'oil_tank', 'sawmill', 'farm', 'financial_center',
]);

/** Até que distância (células) uma estrada que não encosta no prédio ainda diz para onde ele olha. */
const REACH = 6;
/** Uma construção logo na frente vale como estrada mais longe: a porta não abre para a parede do vizinho. */
const BLOCKED = 4;

/** Lados: para fora (dx, dy) e giro do modelo em y que leva +z para lá. Sul primeiro: é a frente sem estrada por perto. */
const SIDES = [
  { dx: 0, dy: 1, turn: 0 },
  { dx: 1, dy: 0, turn: Math.PI / 2 },
  { dx: -1, dy: 0, turn: -Math.PI / 2 },
  { dx: 0, dy: -1, turn: Math.PI },
] as const;

export interface FacingMap {
  road: (cx: number, cy: number) => boolean;
  /** Célula ocupada por outra construção. */
  taken: (cx: number, cy: number) => boolean;
}

/** A estrada encosta neste lado do prédio? */
function touches(m: FacingMap, cx: number, cy: number, size: number, s: (typeof SIDES)[number]): boolean {
  for (let i = 0; i < size; i++) if (m.road(...edge(cx, cy, size, s, i))) return true;
  return false;
}

/** Célula `i` da fileira logo fora do lado `s`. */
function edge(cx: number, cy: number, size: number, s: (typeof SIDES)[number], i: number): [number, number] {
  if (s.dx) return [s.dx > 0 ? cx + size : cx - 1, cy + i];
  return [cx + i, s.dy > 0 ? cy + size : cy - 1];
}

/**
 * Giro do modelo para olhar a estrada. `current` é o giro de um prédio que já está de pé: ele só se vira quando uma
 * estrada encosta nele e nenhuma chega pela frente; estrada que passa ao longe não mexe em prédio pronto.
 */
export function roadFacing(m: FacingMap, cx: number, cy: number, size: number, current?: number): number {
  const mid = (size - 1) / 2;
  if (current !== undefined) {
    const now = SIDES.find((s) => s.turn === current) ?? SIDES[0];
    if (touches(m, cx, cy, size, now) || !SIDES.some((s) => touches(m, cx, cy, size, s))) return current;
  }
  const near: [number, number][] = [];
  for (let y = cy - REACH; y < cy + size + REACH; y++) for (let x = cx - REACH; x < cx + size + REACH; x++) if (m.road(x, y)) near.push([x, y]);
  let best = current ?? 0;
  let cost = Infinity;
  for (const s of SIDES) {
    // meio da fileira da frente
    const fx = cx + mid + s.dx * (mid + 1);
    const fy = cy + mid + s.dy * (mid + 1);
    let c = Infinity;
    for (const [x, y] of near) c = Math.min(c, Math.hypot(x - fx, y - fy));
    if (!touches(m, cx, cy, size, s)) {
      c += 2;
      for (let i = 0; i < size; i++)
        if (m.taken(...edge(cx, cy, size, s, i)) || m.taken(...edge(cx + s.dx, cy + s.dy, size, s, i))) {
          c += BLOCKED;
          break;
        }
    }
    if (c < cost - 1e-6) [cost, best] = [c, s.turn];
  }
  return best;
}
