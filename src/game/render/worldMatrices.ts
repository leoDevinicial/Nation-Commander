import * as THREE from 'three';

const standard = THREE.Object3D.prototype.updateMatrixWorld;
const compose = THREE.Object3D.prototype.updateMatrix;

/** O que a volta anterior deixou anotado em cada objeto. */
interface Walked extends THREE.Object3D {
  /** Volta em que as contas dele foram conferidas; -1 se alguém mexeu na matriz depois disso. */
  ncWalk?: number;
  /** Posição, giro e escala com que a matriz foi feita. */
  ncPose?: Float64Array;
  ncUnder?: THREE.Object3D | null;
}

// uma peça posicionada à mão (`updateWorldMatrix` da boca da arma, da torre) refaz a matriz fora da volta: a anotação dela não vale mais
THREE.Object3D.prototype.updateMatrix = function (this: Walked): void {
  if (this.ncWalk !== undefined) this.ncWalk = -1;
  compose.call(this);
};

let walk = 0;

/**
 * Matrizes de mundo do quadro (27/12): a mesma conta do `updateMatrixWorld` do three.js, só que sem entrar no que está escondido.
 * Mais da metade da árvore de uma cidade cheia são barras de vida, andaimes, tropas fora do quadro e efeitos guardados, e o
 * three.js refazia a matriz de cada peça deles em todo quadro. O objeto escondido fica marcado: ao reaparecer, ele e tudo o que
 * está embaixo são recalculados antes do desenho. Quem consulta um ponto de um objeto escondido (boca da arma de uma tropa
 * fora do quadro) já passa por `updateWorldMatrix`, que não depende desta volta.
 *
 * 31/12: o que está parado também não refaz a conta. Prédio, árvore e as peças fixas de um tanque têm a mesma posição, giro e escala do
 * quadro anterior; a volta confere os dez números e segue adiante com a matriz que já está pronta.
 */
export function updateVisibleWorld(root: THREE.Object3D): void {
  walk++;
  visit(root, false);
}

function visit(o: Walked, force: boolean): void {
  if (!o.visible) {
    if (!o.matrixWorldNeedsUpdate) o.matrixWorldNeedsUpdate = true;
    return;
  }
  // câmera, malha com esqueleto e outros com conta própria
  if (o.updateMatrixWorld !== standard) {
    o.updateMatrixWorld(force);
    return;
  }
  if (o.matrixAutoUpdate && !still(o)) compose.call(o);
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
    if (k.visible) visit(k, force);
    else if (!k.matrixWorldNeedsUpdate) k.matrixWorldNeedsUpdate = true;
  }
}

/** Nada mudou desde a volta anterior: mesmo pai, mesma pose, e ninguém refez a matriz no meio. Anota a pose de agora. */
function still(o: Walked): boolean {
  const p = o.position;
  const q = o.quaternion;
  const s = o.scale;
  let k = o.ncPose;
  if (k === undefined) k = o.ncPose = new Float64Array(10);
  // o que tem eixo próprio ou ficou fora da árvore na última volta passa pela conta inteira
  const same =
    o.ncWalk === walk - 1 &&
    o.ncUnder === o.parent &&
    o.pivot === null &&
    k[0] === p.x &&
    k[1] === p.y &&
    k[2] === p.z &&
    k[3] === q.x &&
    k[4] === q.y &&
    k[5] === q.z &&
    k[6] === q.w &&
    k[7] === s.x &&
    k[8] === s.y &&
    k[9] === s.z;
  o.ncWalk = walk;
  if (same) return true;
  o.ncUnder = o.parent;
  k[0] = p.x;
  k[1] = p.y;
  k[2] = p.z;
  k[3] = q.x;
  k[4] = q.y;
  k[5] = q.z;
  k[6] = q.w;
  k[7] = s.x;
  k[8] = s.y;
  k[9] = s.z;
  return false;
}
