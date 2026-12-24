/** Classe e nome curto da placa de vídeo pelo texto do WebGL (puro; usado no jogo e no Kaiser Analysis Panel). */
export type GpuKind = 'dedicated' | 'integrated' | 'software' | 'mobile' | 'unknown';

/** O que o WebGL informa da placa (ex.: "ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)"). */
export function classifyGpu(renderer: string | null | undefined): GpuKind {
  if (!renderer) return 'unknown';
  const r = renderer.toLowerCase();
  // desenho por software: sem aceleração de hardware (ou driver bloqueado)
  if (/swiftshader|llvmpipe|softpipe|microsoft basic render|software adapter|lavapipe/.test(r)) return 'software';
  if (/adreno|mali|powervr|apple gpu|immortalis|xclipse|videocore/.test(r)) return 'mobile';
  // Radeon R3/R5/R7 "Graphics" é o vídeo embutido das APUs antigas, não a placa R7/R9 (24/12)
  if (/radeon(\(tm\))? r\d graphics/.test(r)) return 'integrated';
  if (/nvidia|geforce|quadro|rtx|gtx|radeon rx|radeon pro|radeon\(tm\) r[579] |radeon r[579] |arc\(tm\) a|intel\(r\) arc|\barc a\d/.test(r)) return 'dedicated';
  // Intel HD/UHD/Iris e os Radeon das APUs Ryzen ("AMD Radeon(TM) Graphics", "Vega 8 Graphics", "780M")
  if (/intel|iris|uhd graphics|hd graphics|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|radeon\(tm\) \d{3}m|radeon \d{3}m/.test(r)) return 'integrated';
  if (/apple m\d/.test(r)) return 'dedicated';
  return 'unknown';
}

/** Nome curto para a tela: tira o "ANGLE (...)" e os detalhes do Direct3D. */
export function gpuLabel(renderer: string | null | undefined): string {
  if (!renderer) return 'desconhecida';
  // Linux e ChromeOS: "ANGLE (Intel, Vulkan 1.3.289 (Intel(R) UHD Graphics (JSL) (0x4E55)), ...)"
  const vk = /Vulkan [\d.]+ \((.+?)(?: \([^()]*\))? \(0x[0-9a-f]+\)\)/i.exec(renderer)?.[1];
  const m = /^ANGLE \((?:[^,]+),\s*(.+?)(?:\s+Direct3D.*|\s+\(0x[0-9a-f]+\).*|,\s*[^,]*)?\)$/i.exec(renderer.trim());
  const name = (vk ?? m?.[1] ?? /^ANGLE \([^,]+,\s*(.+?) Direct3D/i.exec(renderer)?.[1] ?? renderer)
    .replace(/\s*\([^()]*LLVM[^()]*\)/i, '')
    .replace(/\(R\)|\(TM\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return name.slice(0, 80);
}
