/** Retângulo no chão (mundo). */
export interface GroundRect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/**
 * Retângulos (prédios, estradas, lotes) separados pelas células que tocam (27/12). Cada árvore e cada pedra perguntava a todos
 * eles se estava embaixo de algum: numa cidade grande são milhares de plantas contra centenas de retângulos a cada obra nova.
 * Aqui só os da célula do ponto são testados; a resposta é a mesma.
 */
export function rectGrid(rects: readonly GroundRect[], margin: number, cell: number, w: number, h: number): (x: number, z: number) => boolean {
  const at = (v: number, n: number): number => Math.max(0, Math.min(n - 1, Math.floor(v / cell)));
  const cells: (GroundRect[] | undefined)[] = new Array(w * h);
  for (const r of rects) {
    const xb = at(r.x1 + margin, w);
    const zb = at(r.z1 + margin, h);
    for (let z = at(r.z0 - margin, h); z <= zb; z++) for (let x = at(r.x0 - margin, w); x <= xb; x++) (cells[z * w + x] ??= []).push(r);
  }
  return (x, z) => {
    const list = cells[at(z, h) * w + at(x, w)];
    if (!list) return false;
    for (const r of list) if (x > r.x0 - margin && x < r.x1 + margin && z > r.z0 - margin && z < r.z1 + margin) return true;
    return false;
  };
}
