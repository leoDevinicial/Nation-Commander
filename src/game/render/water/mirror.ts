import * as THREE from 'three';
import { dropDepth } from '../dropDepth.ts';

/** Pedaço da textura do reflexo, em frações de 0 a 1. */
export interface UvRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** O quanto a leitura do reflexo pode andar com as ondulações (`NcWater`: n.xz × 0,09, com |n| ≤ 1, mais a cruz de 0,0026). */
export const MIRROR_MARGIN = 0.095;

const plane = new THREE.Plane();
const normal = new THREE.Vector3();
const at = new THREE.Vector3();
const eye = new THREE.Vector3();
const look = new THREE.Vector3();
const goal = new THREE.Vector3();
const view = new THREE.Vector3();
const turn = new THREE.Matrix4();
const clip = new THREE.Vector4();
const q = new THREE.Vector4();
const pv = new THREE.Matrix4();

/** Retângulo em pixels que contém `r` com a folga, preso aos limites do alvo (null: nada à vista). */
export function pixelRect(r: UvRect, w: number, h: number, margin = MIRROR_MARGIN): [number, number, number, number] | null {
  const x0 = Math.max(0, Math.floor((r.x0 - margin) * w) - 1);
  const y0 = Math.max(0, Math.floor((r.y0 - margin) * h) - 1);
  const x1 = Math.min(w, Math.ceil((r.x1 + margin) * w) + 1);
  const y1 = Math.min(h, Math.ceil((r.y1 + margin) * h) + 1);
  return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null;
}

/** Aperta a projeção `p` no pedaço de pixels dado: o que cai dentro dele sai nos mesmos pixels de antes. */
export function cropProjection(p: THREE.Matrix4, rect: readonly [number, number, number, number], w: number, h: number): void {
  const e = p.elements;
  const kx = w / rect[2];
  const ky = h / rect[3];
  const cx = ((rect[0] + rect[2] / 2) / w) * 2 - 1;
  const cy = ((rect[1] + rect[3] / 2) / h) * 2 - 1;
  for (let c = 0; c < 4; c++) {
    const k = c * 4;
    e[k] = kx * (e[k]! - cx * e[k + 3]!);
    e[k + 1] = ky * (e[k + 1]! - cy * e[k + 3]!);
  }
}

const shown: THREE.Object3D[] = [];
/** Esconde os blocos à vista e depois devolve só os que estavam à vista. */
function hideParts(parts: readonly THREE.Object3D[], hide: boolean): void {
  if (hide) for (const p of parts) if (p.visible) shown.push(p);
  for (const p of shown) p.visible = !hide;
  if (!hide) shown.length = 0;
}

/**
 * Passe do reflexo da água (26/12): a mesma conta do `Reflector` do three.js (câmera espelhada, plano próximo na água), com
 * um acréscimo. A água lê a textura no mesmo ponto da tela em que ela aparece, então só o pedaço da textura atrás da água
 * visível (mais a folga das ondulações) é lido. Antes a cena inteira era desenhada; agora a câmera espelhada é apertada
 * nesse pedaço: os pixels dele saem iguais e o que só apareceria fora dele nem é desenhado.
 */
export function drawMirror(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  mirror: THREE.PerspectiveCamera,
  water: THREE.Object3D,
  /** Blocos da malha de ondas: somem do reflexo junto com a água. */
  parts: readonly THREE.Object3D[],
  target: THREE.WebGLRenderTarget,
  textureMatrix: THREE.Matrix4,
  clipBias: number,
  seen: ((pv: THREE.Matrix4) => UvRect | null) | null,
): void {
  at.setFromMatrixPosition(water.matrixWorld);
  eye.setFromMatrixPosition(camera.matrixWorld);
  turn.extractRotation(water.matrixWorld);
  normal.set(0, 0, 1).applyMatrix4(turn);
  view.subVectors(at, eye);
  if (view.dot(normal) > 0) return;
  view.reflect(normal).negate().add(at);
  turn.extractRotation(camera.matrixWorld);
  look.set(0, 0, -1).applyMatrix4(turn).add(eye);
  goal.subVectors(at, look).reflect(normal).negate().add(at);
  mirror.position.copy(view);
  mirror.up.set(0, 1, 0).applyMatrix4(turn).reflect(normal);
  mirror.lookAt(goal);
  mirror.far = camera.far;
  mirror.updateMatrixWorld();
  mirror.projectionMatrix.copy(camera.projectionMatrix);
  pv.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
  textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(pv).multiply(water.matrixWorld);

  const { width: w, height: h } = target;
  let rect: [number, number, number, number] = [0, 0, w, h];
  if (seen) {
    const uv = seen(pv);
    const r = uv && pixelRect(uv, w, h);
    if (!r) return;
    rect = r;
  }

  // plano próximo oblíquo na altura da água (http://www.terathon.com/code/oblique.html)
  plane.setFromNormalAndCoplanarPoint(normal, at).applyMatrix4(mirror.matrixWorldInverse);
  clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const e = mirror.projectionMatrix.elements;
  q.set((Math.sign(clip.x) + e[8]!) / e[0]!, (Math.sign(clip.y) + e[9]!) / e[5]!, -1, (1 + e[10]!) / e[14]!);
  clip.multiplyScalar(2 / clip.dot(q));
  e[2] = clip.x;
  e[6] = clip.y;
  e[10] = clip.z + 1 - clipBias;
  e[14] = clip.w;
  if (rect[2] < w || rect[3] < h) cropProjection(mirror.projectionMatrix, rect, w, h);

  target.viewport.set(...rect);
  target.scissor.set(...rect);
  target.scissorTest = true;
  water.visible = false;
  hideParts(parts, true);
  const prev = renderer.getRenderTarget();
  const autoShadow = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(target);
  dropDepth(renderer);
  renderer.state.buffers.depth.setMask(true);
  if (!renderer.autoClear) renderer.clear();
  renderer.render(scene, mirror);
  dropDepth(renderer);
  renderer.shadowMap.autoUpdate = autoShadow;
  renderer.setRenderTarget(prev);
  hideParts(parts, false);
  water.visible = true;
}
