/** Rostos da abertura (29/12): começam a baixar já no pedido da partida, enquanto o mapa ainda está sendo montado. */
const FILES = [
  'cabeca.bin',
  ...['vidal', 'lin', 'moreno'].flatMap((w) => [`${w}.bin`, `${w}-farda.bin`, `${w}-cor.webp`, `${w}-relevo.webp`, `${w}-lugar.webp`]),
];

export function preloadAide(): void {
  void import('./AideStage.ts').catch(() => undefined);
  for (const f of FILES) {
    if (f.endsWith('.webp')) {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.src = `/rostos/${f}`;
      kept.push(i);
    } else early.set(f, fetch(`/rostos/${f}`));
  }
  // quem pula ou perde a abertura não fica com isto na memória
  window.setTimeout(() => ((kept.length = 0), early.clear()), 60_000);
}

const kept: HTMLImageElement[] = [];
const early = new Map<string, Promise<Response>>();

/** O pedido adiantado, uma vez só; sem ele (ou se falhou), pede agora. */
export async function fetchFace(name: string): Promise<Response> {
  const e = early.get(name);
  early.delete(name);
  const r = await e?.catch(() => null);
  return r?.ok ? r : fetch(`/rostos/${name}`);
}
