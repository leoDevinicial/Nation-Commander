/**
 * Placa de vídeo em uso pelo navegador (06/12).
 *
 * Em notebooks com duas placas (integrada + dedicada), quem escolhe a placa do navegador é o sistema: o Windows costuma
 * mandar o navegador para a integrada ("economia de energia"). O jogo pede a dedicada em todos os contextos WebGL
 * (`powerPreference: 'high-performance'`), mas isso é só um pedido; quando o navegador fica na integrada mesmo assim,
 * as Configurações mostram a placa em uso e como trocar.
 */

export type GpuKind = 'dedicated' | 'integrated' | 'software' | 'mobile' | 'unknown';

/** O que o WebGL informa da placa (ex.: "ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)"). */
export function classifyGpu(renderer: string | null | undefined): GpuKind {
  if (!renderer) return 'unknown';
  const r = renderer.toLowerCase();
  // desenho por software: sem aceleração de hardware (ou driver bloqueado)
  if (/swiftshader|llvmpipe|softpipe|microsoft basic render|software adapter|lavapipe/.test(r)) return 'software';
  if (/adreno|mali|powervr|apple gpu|immortalis|xclipse|videocore/.test(r)) return 'mobile';
  if (/nvidia|geforce|quadro|rtx|gtx|radeon rx|radeon pro|radeon\(tm\) r[579] |radeon r[579] |arc\(tm\) a|intel\(r\) arc|\barc a\d/.test(r)) return 'dedicated';
  // Intel HD/UHD/Iris e os Radeon das APUs Ryzen ("AMD Radeon(TM) Graphics", "Vega 8 Graphics", "780M")
  if (/intel|iris|uhd graphics|hd graphics|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|radeon\(tm\) \d{3}m|radeon \d{3}m/.test(r)) return 'integrated';
  if (/apple m\d/.test(r)) return 'dedicated';
  return 'unknown';
}

/** Nome curto para a tela: tira o "ANGLE (...)" e os detalhes do Direct3D. */
export function gpuLabel(renderer: string | null | undefined): string {
  if (!renderer) return 'desconhecida';
  const m = /^ANGLE \((?:[^,]+),\s*(.+?)(?:\s+Direct3D.*|\s+\(0x[0-9a-f]+\).*|,\s*[^,]*)?\)$/i.exec(renderer.trim());
  const name = (m?.[1] ?? renderer).replace(/\(R\)|\(TM\)/gi, '').replace(/\s+/g, ' ').trim();
  return name.slice(0, 80);
}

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
