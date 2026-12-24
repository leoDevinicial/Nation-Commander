/**
 * Placa de vídeo em uso pelo navegador (06/12).
 *
 * Em notebooks com duas placas (integrada + dedicada), quem escolhe a placa do navegador é o sistema: o Windows costuma
 * mandar o navegador para a integrada ("economia de energia"). O jogo pede a dedicada em todos os contextos WebGL
 * (`powerPreference: 'high-performance'`), mas isso é só um pedido; quando o navegador fica na integrada mesmo assim,
 * as Configurações mostram a placa em uso e como trocar.
 */

export { classifyGpu, gpuLabel, type GpuKind } from '../../shared/gpu.ts';

let cached: string | null | undefined;

/** Lê a placa num contexto descartável, pedindo a dedicada como o jogo pede (uma vez por página). */
export function probeGpu(): string | null {
  if (cached !== undefined) return cached;
  cached = null;
  try {
    const canvas = document.createElement('canvas');
    const attrs: WebGLContextAttributes = { powerPreference: 'high-performance' };
    const gl = (canvas.getContext('webgl2', attrs) ?? canvas.getContext('webgl', attrs)) as WebGLRenderingContext | null;
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const name: unknown = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      cached = typeof name === 'string' && name ? name.slice(0, 200) : null;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    /* navegador sem WebGL ou que esconde a placa */
  }
  return cached;
}
