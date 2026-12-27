import { MessageCircleQuestion, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { StopWhy } from '../../../shared/kap/telemetry.ts';
import { reportDiag } from '../../lib/clientDiag.ts';
import { pendingStop, stopShown, type StopPending } from '../../lib/stopAsk.ts';

const OPTIONS: [StopWhy, string][] = [
  ['lost', 'Não entendi o que fazer'],
  ['slow', 'Estava lento'],
  ['dull', 'Achei parado'],
  ['busy', 'Só precisei sair'],
];

/** Uma pergunta, um toque, uma vez só: por que a pessoa largou a primeira partida. Fica na página, sem cobrir nada. */
export function StopQuestion({ canTutorial, canBattle, onTutorial, onBattle, onSettings, onOpen }: { canTutorial: boolean; canBattle: boolean; onBattle: () => void; onTutorial: () => void; onSettings: () => void; onOpen: (open: boolean) => void }) {
  const [ask, setAsk] = useState<StopPending | null>(null);
  const [said, setSaid] = useState<StopWhy | null>(null);
  // espera um pouco: ao recarregar no meio da partida, o jogo passa pelo menu antes de voltar para ela
  useEffect(() => {
    const t = window.setTimeout(() => {
      const p = pendingStop();
      if (!p) return;
      stopShown();
      setAsk(p);
      onOpen(true);
    }, 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!ask) return null;
  const answer = (why: StopWhy) => {
    reportDiag('perf', JSON.stringify({ ev: 'why', why, ...ask }));
    setSaid(why);
  };
  const close = () => {
    if (!said) reportDiag('perf', JSON.stringify({ ev: 'why', why: 'skip', ...ask }));
    setAsk(null);
    onOpen(false);
  };
  return (
    <div
      role="group"
      aria-labelledby="stop-title"
      className="mt-4 max-w-[560px] border border-brass-400/50 bg-ink-950/75 px-3 py-2.5"
      style={{ clipPath: 'polygon(7px 0, 100% 0, 100% 100%, 0 100%, 0 7px)' }}
    >
      <div className="flex items-center gap-2">
        <MessageCircleQuestion size={16} className="shrink-0 text-brass-400" aria-hidden />
        <span id="stop-title" className="min-w-0 flex-1 text-sm font-semibold text-ink-100">
          {said ? <span key="thanks">Obrigado! Isso ajuda a melhorar o jogo.</span> : <span key="ask">O que te fez parar a última partida?</span>}
        </span>
        <button className="nc-icon-btn" onClick={close} title="Fechar" aria-label="Fechar">
          <X size={14} aria-hidden />
        </button>
      </div>
      {!said && (
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {OPTIONS.map(([why, label]) => (
            <button key={why} className="btn min-h-10 px-2 text-xs" onClick={() => answer(why)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {said === 'lost' && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-300">
          <span className="min-w-0 flex-1">O tutorial mostra o caminho passo a passo, em uns 15 minutos.</span>
          <button className="btn btn-primary min-h-9 px-3 text-xs" disabled={!canTutorial} onClick={onTutorial}>
            Começar o tutorial
          </button>
        </div>
      )}
      {said === 'dull' && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-300">
          <span className="min-w-0 flex-1">A Primeira Batalha já começa com base e tropas prontas.</span>
          <button className="btn btn-primary min-h-9 px-3 text-xs" disabled={!canBattle} onClick={onBattle}>
            Entrar na batalha
          </button>
        </div>
      )}
      {said === 'slow' && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-300">
          <span className="min-w-0 flex-1">Baixar a qualidade gráfica costuma resolver.</span>
          <button className="btn btn-primary min-h-9 px-3 text-xs" onClick={onSettings}>
            Abrir Configurações
          </button>
        </div>
      )}
    </div>
  );
}
