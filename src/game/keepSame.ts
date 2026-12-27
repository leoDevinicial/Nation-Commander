/** Mesmo conteúdo (dados simples de snapshot: números, textos, listas e objetos). */
export function sameData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (!(k in b) || !sameData((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) return false;
  return true;
}

/** Devolve o valor antigo quando o novo diz a mesma coisa: quem compara por referência (os painéis) não se refaz à toa. */
export const keepSame = <T>(prev: T, next: T): T => (sameData(prev, next) ? prev : next);
