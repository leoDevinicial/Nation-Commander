import * as THREE from 'three';

const standard = THREE.Object3D.prototype.updateMatrixWorld;

/**
 * Matrizes de mundo do quadro (27/12): a mesma conta do `updateMatrixWorld` do three.js, só que sem entrar no que está escondido.
 * Mais da metade da árvore de uma cidade cheia são barras de vida, andaimes, tropas fora do quadro e efeitos guardados, e o
 * three.js refazia a matriz de cada peça deles em todo quadro. O objeto escondido fica marcado: ao reaparecer, ele e tudo o que
 * está embaixo são recalculados antes do desenho. Quem consulta um ponto de um objeto escondido (boca da arma de uma tropa
 * fora do quadro) já passa por `updateWorldMatrix`, que não depende desta volta.
 */
export function updateVisibleWorld(o: THREE.Object3D, force = false): void {
  if (!o.visible) {
    if (!o.matrixWorldNeedsUpdate) o.matrixWorldNeedsUpdate = true;
    return;
  }
  // câmera, malha com esqueleto e outros com conta própria
  if (o.updateMatrixWorld !== standard) {
    o.updateMatrixWorld(force);
    return;
  }
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.matrixWorldAutoUpdate) {
      if (o.parent === null) o.matrixWorld.copy(o.matrix);
      else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
    }
    o.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const kids = o.children;
  for (let i = 0; i < kids.length; i++) {
    const k = kids[i]!;
    if (k.visible) updateVisibleWorld(k, force);
    else if (!k.matrixWorldNeedsUpdate) k.matrixWorldNeedsUpdate = true;
  }
}
