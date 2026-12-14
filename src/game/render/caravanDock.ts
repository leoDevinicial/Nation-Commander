/**
 * Doca de carga das caravanas (14/12; vaga por célula em 15/12, `docs/GARAGEM_E_FORMACAO.md`). Só visual.
 *
 * Na simulação a caravana parte do centro do QG e chega ao centro da prefeitura: entra no prédio por uma célula de
 * estrada colada a ele (`roadRing` da simulação) e segue reto até o centro. O desenho nunca mostra o caminhão dentro do
 * edifício. Quando a caravana chega à estrada colada ao prédio, a vaga é escolhida numa célula livre vizinha dessa
 * estrada e encostada no prédio (`chooseBay`); o caminhão sai da pista, estaciona de frente para o prédio e, na saída,
 * dá ré girando e volta para a mesma estrada. Sem célula livre, a vaga fica sobre a própria estrada.
 * Renda, tempo de viagem e rota seguem os da simulação.
 */

export interface Dock {
  /** Centro do prédio (mundo, plano x/y da simulação) e meia largura do terreno dele. */
  x: number;
  y: number;
  half: number;
  /** Tamanho da célula (largura da estrada). */
  cell: number;
  /** Centros das células de estrada coladas ao prédio (inclusive na quina), por onde a caravana entra e sai. */
  roads?: readonly { x: number; y: number }[];
  /** Chão livre para a vaga (sem estrada, prédio, lote nem água)? */
  free?: (x: number, y: number) => boolean;
}

/** Vaga escolhida: onde o caminhão para, o rumo dele (nariz para o prédio) e a estrada por onde ele entrou. */
export interface Bay {
  x: number;
  y: number;
  heading: number;
  rx: number;
  ry: number;
}

/** Memória por prédio: a vaga em uso (a camada desenha a baia nela). */
export interface DockMem {
  bay: Bay | null;
}

export interface DrawnPose {
  x: number;
  y: number;
  heading: number;
}

/** Meio comprimento do caminhão da caravana (modelo `cargoVehicle('caravan')`, 2,63 de ponta a ponta). */
export const TRUCK_HALF = 1.32;
/** Folga entre o para-choque e a borda do terreno do prédio. */
const GAP = 0.08;
/** Fração do trecho estrada → centro em que o caminhão dá ré ao sair (o resto é a curva de volta à estrada). */
const REVERSE = 0.4;

interface P {
  x: number;
  y: number;
}

/** Curva de Hermite: posição e tangente em s (0..1). */
function hermite(p0: P, t0: P, p1: P, t1: P, s: number): { x: number; y: number; dx: number; dy: number } {
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  const d00 = 6 * s2 - 6 * s;
  const d10 = 3 * s2 - 4 * s + 1;
  const d01 = -6 * s2 + 6 * s;
  const d11 = 3 * s2 - 2 * s;
  return {
    x: h00 * p0.x + h10 * t0.x + h01 * p1.x + h11 * t1.x,
    y: h00 * p0.y + h10 * t0.y + h01 * p1.y + h11 * t1.y,
    dx: d00 * p0.x + d10 * t0.x + d01 * p1.x + d11 * t1.x,
    dy: d00 * p0.y + d10 * t0.y + d01 * p1.y + d11 * t1.y,
  };
}

/** Vaga de frente para a borda do prédio, alinhada com a célula (fx, fy) que encosta nessa borda. */
function bayAt(d: Dock, fx: number, fy: number, rx: number, ry: number): Bay | null {
  const ox = fx - d.x;
  const oy = fy - d.y;
  const edge = d.half + d.cell / 2;
  const k = d.half + GAP + TRUCK_HALF;
  if (Math.abs(Math.abs(ox) - edge) < 1e-3 && Math.abs(oy) < d.half)
    return { x: d.x + Math.sign(ox) * k, y: fy, heading: Math.atan2(0, -Math.sign(ox)), rx, ry };
  if (Math.abs(Math.abs(oy) - edge) < 1e-3 && Math.abs(ox) < d.half)
    return { x: fx, y: d.y + Math.sign(oy) * k, heading: Math.atan2(-Math.sign(oy), 0), rx, ry };
  return null;
}

/**
 * Escolhe a vaga para quem entra pela estrada (rx, ry): uma célula livre vizinha dela (norte/sul/leste/oeste) e
 * encostada numa borda do prédio, de preferência com a célula de trás também livre (o caminhão é mais comprido que a
 * célula). Sem nenhuma, a vaga fica na própria estrada (na quina, apontando na diagonal para o prédio).
 */
export function chooseBay(d: Dock, rx: number, ry: number): Bay {
  const c = d.cell;
  let best: Bay | null = null;
  let bestScore = -1;
  for (const [dx, dy] of [
    [c, 0],
    [-c, 0],
    [0, c],
    [0, -c],
  ] as const) {
    const fx = rx + dx;
    const fy = ry + dy;
    if (!d.free?.(fx, fy)) continue;
    const bay = bayAt(d, fx, fy, rx, ry);
    if (!bay) continue;
    const back = d.free(fx - Math.cos(bay.heading) * c, fy - Math.sin(bay.heading) * c) ? 1 : 0;
    if (back > bestScore) {
      best = bay;
      bestScore = back;
    }
  }
  if (best) return best;
  const onRoad = bayAt(d, rx, ry, rx, ry);
  if (onRoad) return onRoad;
  // estrada na quina: na diagonal, com o para-choque na quina do terreno
  const ux = Math.sign(rx - d.x) * Math.SQRT1_2;
  const uy = Math.sign(ry - d.y) * Math.SQRT1_2;
  const k = (d.half + GAP) / Math.SQRT1_2 + TRUCK_HALF;
  return { x: d.x + ux * k, y: d.y + uy * k, heading: Math.atan2(-uy, -ux), rx, ry };
}

/**
 * Pose desenhada do caminhão perto de uma doca, ou null quando ele segue a posição da simulação (na estrada). Atualiza
 * `mem.bay` quando a caravana chega a uma estrada colada ao prédio.
 */
export function dockPose(x: number, y: number, heading: number, d: Dock, mem: DockMem): DrawnPose | null {
  const cheb = Math.max(Math.abs(x - d.x), Math.abs(y - d.y));
  if (cheb > d.half + d.cell * 1.6) return null;
  // na estrada colada ao prédio: é por ela que a caravana entra (ou sai)
  if (cheb > d.half + 1e-6 && d.roads?.length) {
    let near: P | null = null;
    let nd = Infinity;
    for (const r of d.roads) {
      const q = Math.hypot(r.x - x, r.y - y);
      if (q < nd) {
        nd = q;
        near = r;
      }
    }
    if (near && nd < d.cell * 0.75 && (!mem.bay || mem.bay.rx !== near.x || mem.bay.ry !== near.y))
      mem.bay = chooseBay(d, near.x, near.y);
  }
  const bay = mem.bay;
  if (!bay) return null;
  // progresso no trecho reto estrada → centro do prédio (0 na estrada, 1 no centro)
  const vx = d.x - bay.rx;
  const vy = d.y - bay.ry;
  const L2 = vx * vx + vy * vy;
  if (L2 < 1e-9) return null;
  const L = Math.sqrt(L2);
  const along = ((x - bay.rx) * vx + (y - bay.ry) * vy) / L2;
  const off = Math.abs((x - bay.rx) * vy - (y - bay.ry) * vx) / L;
  if (along <= 0 || off > d.cell * 0.5) return null;
  const s = Math.min(1, along);
  if (s >= 0.999) return { x: bay.x, y: bay.y, heading: bay.heading };
  const R = { x: bay.rx, y: bay.ry };
  const fwd = { x: Math.cos(bay.heading), y: Math.sin(bay.heading) };
  const span = Math.hypot(bay.x - R.x, bay.y - R.y) + 1;
  const outward = Math.cos(heading - Math.atan2(-vy, -vx)) > 0.3;
  if (!outward) {
    // chegando: sai da pista em curva e entra na vaga de frente para o prédio
    const p = hermite(R, { x: (vx / L) * span * 0.4, y: (vy / L) * span * 0.4 }, bay, { x: fwd.x * span, y: fwd.y * span }, s);
    return { x: p.x, y: p.y, heading: Math.atan2(p.dy, p.dx) };
  }
  // saindo: ré em curva (a traseira vai para longe da estrada e o nariz gira para ela), depois volta à estrada
  const side = (R.x - bay.x) * -fwd.y + (R.y - bay.y) * fwd.x >= 0 ? 1 : -1;
  const q = { x: -fwd.y * side, y: fwd.x * side };
  const B = { x: bay.x - fwd.x - q.x * 0.6, y: bay.y - fwd.y - q.y * 0.6 };
  // direção do movimento no fim da ré; o nariz aponta para o lado oposto
  const m = { x: -fwd.x * 0.4 - q.x, y: -fwd.y * 0.4 - q.y };
  if (s > 1 - REVERSE) {
    const k = (1 - s) / REVERSE;
    const p = hermite(bay, { x: -fwd.x * 1.5, y: -fwd.y * 1.5 }, B, { x: m.x * 1.5, y: m.y * 1.5 }, k);
    return { x: p.x, y: p.y, heading: Math.atan2(-p.dy, -p.dx) };
  }
  const k = 1 - s / (1 - REVERSE);
  const p = hermite(B, { x: -m.x * span, y: -m.y * span }, R, { x: (-vx / L) * span, y: (-vy / L) * span }, k);
  return { x: p.x, y: p.y, heading: Math.atan2(p.dy, p.dx) };
}
