/** Cobertura do carregamento da partida, igual no menu (abertura jogável, 29/12), na baixa da tela do jogo e na montagem da cena. */
export function MatchCover({ part = 0.12, done = false }: { part?: number; done?: boolean }) {
  return (
    <div className={`absolute inset-0 z-[45] flex items-center justify-center bg-ink-950 ${done ? 'scene-fade pointer-events-none' : ''}`} role="status" aria-live="polite" aria-hidden={done}>
      <div className="text-center text-ink-400">
        Preparando o teatro de operações…
        <div className="mx-auto mt-3 h-1 w-40 overflow-hidden rounded bg-ink-800">
          <div className="h-full origin-left bg-brass-400 transition-transform duration-1000" style={{ transform: `scaleX(${part})` }} />
        </div>
      </div>
    </div>
  );
}
