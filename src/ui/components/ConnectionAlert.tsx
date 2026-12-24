import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { gameClient } from '../../net/client.ts';
import { REPLACED_CLOSE, RESTART_DETAIL } from '../../net/GameClient.ts';
import { LOCAL_URL } from '../../net/localSocket.ts';
import { useAppStore } from '../../state/useAppStore.ts';

/** A queda curta volta antes disso (ms) e não merece aviso no meio da tela. */
const SHOW_AFTER_MS = 2500;
/** Demorando mais que isto (ms), oferece tentar na hora. */
const RETRY_AFTER_MS = 12_000;

/**
 * Aviso de conexão na sala e na partida (24/12). Antes só um ícone no canto (no celular, sem texto) dizia que a partida
 * estava parada, e a conta aberta em outra aba aparecia como "Reconectando…" para sempre.
 */
export function ConnectionAlert() {
  const status = useAppStore((s) => s.connStatus);
  const detail = useAppStore((s) => s.connDetail);
  const down = status !== 'connected' && status !== 'idle';
  const replaced = status === 'failed' && gameClient.lastCloseCode === REPLACED_CLOSE;
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (!down) return;
    const a = setTimeout(() => setStage(1), SHOW_AFTER_MS);
    const b = setTimeout(() => setStage(2), RETRY_AFTER_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
      setStage(0);
    };
  }, [down]);

  if (!down || (!replaced && stage === 0)) return null;
  const offline = navigator.onLine === false;
  const local = gameClient.serverUrl === LOCAL_URL;
  const [title, text] = replaced
    ? ['Sua conta foi aberta em outra aba ou aparelho', 'O jogo continua lá. Para jogar aqui, assuma o controle.']
    : local
      ? ['Retomando a partida…', 'A partida contra a IA está guardada neste aparelho.']
      : offline
        ? ['Seu aparelho está sem internet', 'O jogo volta sozinho assim que a internet voltar.']
        : detail === RESTART_DETAIL
          ? ['Servidor atualizando', 'A partida foi guardada e continua em instantes.']
          : ['A conexão caiu. Reconectando…', 'Seu lugar está guardado: você volta de onde parou.'];
  return (
    <div className="panel pointer-events-auto fixed top-28 left-1/2 z-50 flex w-[min(24rem,calc(100vw-1rem))] -translate-x-1/2 items-center gap-3 border-brass-400/50 p-3 text-xs sm:top-24" role="alert">
      <WifiOff size={18} className="shrink-0 text-brass-400" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-ink-100">{title}</div>
        <div className="mt-0.5 text-ink-400">{text}</div>
      </div>
      {(replaced || stage === 2) && (
        <button className="btn btn-primary shrink-0 px-2 py-1 text-xs" onClick={() => gameClient.retry()}>
          {replaced ? 'Jogar aqui' : 'Tentar de Novo'}
        </button>
      )}
    </div>
  );
}
