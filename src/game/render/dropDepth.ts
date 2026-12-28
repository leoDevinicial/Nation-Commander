import type * as THREE from 'three';

/**
 * Só no Android (28/12): no Safari o mesmo aviso já deixou a tela preta (WebKit 280799, contornado pela Apple), e no computador a
 * placa não ganha nada com ele.
 */
const ACTIVE = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
const DEPTH_ONLY = [0x8d00]; // DEPTH_ATTACHMENT

/**
 * Avisa a placa de que a profundidade do alvo ligado não interessa mais: ninguém a lê depois de desenhado, e sem o aviso a placa do
 * celular a grava na memória (e a relê) a cada quadro. A cor nunca entra: a imagem é a mesma.
 */
export function dropDepth(renderer: THREE.WebGLRenderer): void {
  if (!ACTIVE) return;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  gl.invalidateFramebuffer(gl.FRAMEBUFFER, DEPTH_ONLY);
}
