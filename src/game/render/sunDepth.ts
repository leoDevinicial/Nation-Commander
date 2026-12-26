import * as THREE from 'three';

interface GlTarget {
  __webglFramebuffer?: WebGLFramebuffer;
}

/** Copiou uma vez com erro (placa que não reduz profundidade na cópia): não tenta de novo nesta página. */
let broken = false;
let checked = false;

/**
 * Copia a profundidade do mapa de sombra para um alvo menor, direto na placa (26/12). É uma cópia de textura, sem desenhar
 * nada: os dois alvos guardam a mesma profundidade de 24 bits vista da mesma câmera. Falso quando não dá (quem chama desenha
 * a cena do sol como antes).
 */
export function copyShadowDepth(renderer: THREE.WebGLRenderer, from: THREE.RenderTarget | null, to: THREE.WebGLRenderTarget): boolean {
  if (broken || !from?.depthTexture || !to.depthTexture || from.depthTexture.type !== to.depthTexture.type || from.depthTexture.format !== to.depthTexture.format) return false;
  const props = renderer.properties as unknown as { get: (o: object) => GlTarget };
  if (!props.get(to).__webglFramebuffer) renderer.initRenderTarget(to);
  const src = props.get(from).__webglFramebuffer;
  const dst = props.get(to).__webglFramebuffer;
  if (!src || !dst) return false;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const { state } = renderer;
  const prev = renderer.getRenderTarget();
  if (!checked) while (gl.getError() !== gl.NO_ERROR && !gl.isContextLost()) continue;
  state.setScissorTest(false);
  state.bindFramebuffer(gl.READ_FRAMEBUFFER, src);
  state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst);
  gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  renderer.setRenderTarget(prev);
  // uma conferência só: perguntar por erro a cada quadro seguraria a placa
  if (!checked) {
    checked = true;
    broken = gl.getError() !== gl.NO_ERROR;
  }
  return !broken;
}
