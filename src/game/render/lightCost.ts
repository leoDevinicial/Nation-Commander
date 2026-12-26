import * as THREE from 'three';

/**
 * Luzes apagadas não custam (26/12). O jogo mantém de 4 a 12 luzes pontuais prontas (tiros, explosões, fogo), quase sempre
 * apagadas: trocar o número de luzes recompilaria todos os shaders. Só que o three.js faz a conta completa de brilho de cada uma
 * em cada pixel, mesmo com a luz apagada ou longe demais para alcançar, e soma zero. Aqui a conta só roda quando a luz chega ao
 * pixel (`directLight.visible` já diz isso). A imagem é exatamente a mesma: o que se pula é somar zero.
 *
 * Precisa valer antes de o primeiro material compilar; o módulo é importado pelo `GameRuntime`.
 */
const CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

/** Aplica a troca no trecho das luzes pontuais (só nele); devolve o mesmo texto se o three.js mudou de forma. */
export function skipDarkPointLights(chunk: string): string {
  const from = chunk.indexOf('getPointLightInfo(');
  const to = chunk.indexOf('#pragma unroll_loop_end', from);
  if (from < 0 || to < 0) return chunk;
  const at = chunk.indexOf(CALL, from);
  // sem o trecho conhecido, ou já trocado
  if (at < 0 || at > to || chunk.slice(0, at).endsWith('if ( directLight.visible ) { ')) return chunk;
  return `${chunk.slice(0, at)}if ( directLight.visible ) { ${CALL} }${chunk.slice(at + CALL.length)}`;
}

const chunks = THREE.ShaderChunk as Record<string, string>;
chunks.lights_fragment_begin = skipDarkPointLights(chunks.lights_fragment_begin!);
