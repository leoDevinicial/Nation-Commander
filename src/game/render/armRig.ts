import * as THREE from 'three';

/**
 * Braço dos soldados em ossos (13/12): ombro (no tronco), braço até o cotovelo e antebraço até o pulso, que fica preso
 * na arma (a mão é parte da peça da arma, então nunca se solta dela). Cada frame a arma vai para a pose pedida e o
 * braço é resolvido por cinemática inversa de duas peças com os comprimentos fixos do modelo: os ossos não esticam, o
 * cotovelo dobra o quanto precisa e fica do lado indicado pelo polo (o cotovelo de repouso, levado junto com a arma).
 *
 * Funções puras, sem alocação por chamada (as saídas são passadas por quem chama).
 */

/** Medidas de um braço no referencial dos ombros (origem no meio dos ombros, frente = +x, direita = +z). */
export interface ArmBones {
  /** Centro da articulação do ombro, no tronco. */
  shoulder: [number, number, number];
  /** Cotovelo na pose em que a peça da arma foi montada (vira o polo, levado junto com a arma). */
  elbow: [number, number, number];
  /** Pulso, preso na peça da arma (a luva cobre a articulação). */
  wrist: [number, number, number];
  /** Comprimento do braço (ombro → cotovelo) e do antebraço (cotovelo → pulso). */
  upper: number;
  fore: number;
}

const dir = new THREE.Vector3();
const pole = new THREE.Vector3();
const side = new THREE.Vector3();
const up = new THREE.Vector3();
const xAxis = new THREE.Vector3();
const basis = new THREE.Matrix4();

/**
 * Cotovelo para o ombro `s`, o pulso `w` e o polo `p` (todos no mesmo referencial). Fora de alcance, o braço estica
 * na direção do pulso e devolve quanto falta (o chamador estica os dois ossos por igual, no máximo uns 5%).
 */
export function solveArm(s: THREE.Vector3, w: THREE.Vector3, p: THREE.Vector3, L1: number, L2: number, outElbow: THREE.Vector3): number {
  dir.subVectors(w, s);
  const dist = dir.length();
  if (dist < 1e-6) {
    outElbow.copy(s).addScaledVector(pole.subVectors(p, s).normalize(), L1);
    return 1;
  }
  dir.divideScalar(dist);
  const d = Math.min(L1 + L2 - 1e-5, Math.max(Math.abs(L1 - L2) + 1e-5, dist));
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  // direção do polo, sem a parte ao longo do ombro → pulso
  pole.subVectors(p, s);
  pole.addScaledVector(dir, -pole.dot(dir));
  if (pole.lengthSq() < 1e-10) pole.set(0, -1, 0).addScaledVector(dir, -dir.y);
  pole.normalize();
  outElbow.copy(s).addScaledVector(dir, a).addScaledVector(pole, h);
  return dist / (L1 + L2);
}

/**
 * Matriz de um osso que vai de `from` até `to`: x ao longo do osso, z o mais perto possível de `lateral` (o lado de
 * fora do braço, para a insígnia e o cotovelo ficarem no lugar), escala `stretch` só no comprimento.
 */
export function boneMatrix(from: THREE.Vector3, to: THREE.Vector3, lateral: THREE.Vector3, stretch: number, out: THREE.Matrix4): THREE.Matrix4 {
  xAxis.subVectors(to, from).normalize();
  side.copy(lateral).addScaledVector(xAxis, -lateral.dot(xAxis));
  if (side.lengthSq() < 1e-8) side.set(0, 0, 1).addScaledVector(xAxis, -xAxis.z);
  side.normalize();
  up.crossVectors(side, xAxis);
  basis.makeBasis(xAxis.multiplyScalar(stretch), up, side);
  out.copy(basis);
  out.setPosition(from);
  return out;
}

const S = new THREE.Vector3();
const W = new THREE.Vector3();
const P = new THREE.Vector3();
const E = new THREE.Vector3();
const lat = new THREE.Vector3();

/**
 * Pose de um braço: `shoulderFrame` leva o referencial dos ombros (no tronco) e `gunFrame` o da peça da arma (as duas
 * matrizes no mesmo espaço, o do corpo da unidade). `lift` desloca a articulação do ombro (clavícula) no referencial
 * dos ombros; `tuck` (0–1) recolhe o cotovelo para junto do corpo. Escreve as matrizes do braço e do antebraço e devolve
 * quanto o braço precisou esticar (1 = nada).
 */
export function poseArm(
  b: ArmBones,
  shoulderFrame: THREE.Matrix4,
  gunFrame: THREE.Matrix4,
  lift: { x: number; y: number; z: number } | null,
  outUpper: THREE.Matrix4,
  outFore: THREE.Matrix4,
  elbowOut?: THREE.Vector3,
  tuck = 0,
): number {
  S.set(b.shoulder[0] + (lift?.x ?? 0), b.shoulder[1] + (lift?.y ?? 0), b.shoulder[2] + (lift?.z ?? 0)).applyMatrix4(shoulderFrame);
  W.set(b.wrist[0], b.wrist[1], b.wrist[2]).applyMatrix4(gunFrame);
  // polo: o cotovelo de repouso, levado com a arma, um pouco para baixo e para fora (cotovelo nunca entra no peito);
  // com a arma baixa (`tuck`), o cotovelo desce e se recolhe para junto do corpo
  const out = Math.sign(b.shoulder[2]);
  P.set(b.elbow[0], b.elbow[1] - 0.04 - 0.1 * tuck, b.elbow[2] + out * (0.03 - 0.06 * tuck)).applyMatrix4(gunFrame);
  const reach = solveArm(S, W, P, b.upper, b.fore, E);
  // fora de alcance: os dois ossos esticam por igual até o pulso (no máximo 6%; além disso a mão fica onde der)
  const k = reach > 1 ? Math.min(1.06, reach) : 1;
  if (k > 1)
    E.subVectors(W, S)
      .multiplyScalar(b.upper / (b.upper + b.fore))
      .add(S);
  lat.setFromMatrixColumn(shoulderFrame, 2).normalize();
  boneMatrix(S, E, lat, k, outUpper);
  boneMatrix(E, W, lat, k, outFore);
  if (elbowOut) elbowOut.copy(E);
  return reach;
}
