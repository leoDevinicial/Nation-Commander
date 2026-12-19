import { useEffect, useState } from 'react';
import { Cpu, X } from 'lucide-react';
import type { GameRuntime } from '../../game/GameRuntime.ts';
import { classifyGpu, gpuLabel } from '../../lib/gpuInfo.ts';
import { SlowGpuWatch, muteSlowGpu, slowGpuApplies, slowGpuMuted } from '../../lib/slowGpu.ts';

/** Fechado nesta sessão (vale para as próximas partidas até recarregar a página). */
let closedThisSession = false;

/**
 * Cartão de jogo lento na placa integrada (19/12, 2.5.1): aparece uma vez quando a partida roda abaixo de 40 FPS e o
 * navegador está na placa integrada ou sem aceleração, com o passo a passo para usar a placa dedicada. Regra em
 * `lib/slowGpu.ts`.
 */
export function GpuSlowAlert({ runtime }: { runtime: GameRuntime }) {
  const kind = classifyGpu(runtime.gpuName);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (closedThisSession || !slowGpuApplies(kind) || slowGpuMuted()) return;
    const watch = new SlowGpuWatch();
    let last = 0;
    let raf = requestAnimationFrame(function tick(t) {
      if (last && watch.add(t - last)) {
        setShow(true);
        return;
      }
      last = t;
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [kind]);

  if (!show) return null;
  const close = () => {
    closedThisSession = true;
    setShow(false);
  };
  const never = () => {
    muteSlowGpu();
    close();
  };
  return (
    <div className="panel pointer-events-auto absolute top-28 left-1/2 z-30 w-[min(26rem,calc(100vw-1rem))] -translate-x-1/2 border-brass-400/50 p-3 text-xs sm:top-24" role="alert">
      <div className="flex items-start gap-2">
        <Cpu size={18} className="mt-0.5 shrink-0 text-brass-400" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-ink-100">O jogo está lento e pode estar na placa de vídeo mais fraca</div>
          <div className="mt-0.5 text-ink-400">
            Placa em uso:{' '}
            <b className="text-ink-200" translate="no">
              {gpuLabel(runtime.gpuName)}
            </b>
          </div>
        </div>
        <button className="nc-icon-btn -mt-1 -mr-1" onClick={close} aria-label="Fechar">
          <X size={14} aria-hidden />
        </button>
      </div>
      {kind === 'software' ? (
        <div className="mt-2 space-y-1 text-ink-300">
          <p>O navegador está desenhando sem a placa de vídeo. Ligue a aceleração de hardware:</p>
          <ol className="list-decimal space-y-0.5 pl-5">
            <li>
              Chrome e Edge: Configurações → Sistema → <b>Usar aceleração de hardware quando disponível</b>.
            </li>
            <li>Reinicie o navegador. Se continuar, atualize o driver da placa de vídeo.</li>
          </ol>
        </div>
      ) : (
        <div className="mt-2 space-y-1 text-ink-300">
          <p>Se o seu computador tem placa de vídeo dedicada (NVIDIA ou AMD), o Windows pode ter deixado o navegador na integrada. Para trocar:</p>
          <ol className="list-decimal space-y-0.5 pl-5">
            <li>
              Configurações do Windows → Sistema → Tela → <b>Elementos gráficos</b>.
            </li>
            <li>
              <b>Adicionar aplicativo de área de trabalho</b> → escolha o navegador:{' '}
              <span className="font-mono text-[11px] text-ink-200" translate="no">
                C:\Program Files\Google\Chrome\Application\chrome.exe
              </span>{' '}
              (Edge:{' '}
              <span className="font-mono text-[11px] text-ink-200" translate="no">
                C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe
              </span>
              ).
            </li>
            <li>
              Clique no navegador na lista → <b>Alto desempenho</b> → Salvar.
            </li>
            <li>Feche o navegador por completo (também o ícone perto do relógio) e abra de novo.</li>
          </ol>
          <p className="text-ink-400">No notebook, deixe o carregador ligado. A placa em uso fica em Configurações › Qualidade gráfica.</p>
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap justify-end gap-1.5">
        <button className="btn px-2 py-1 text-xs" onClick={never}>
          Não mostrar de novo
        </button>
        <button className="btn btn-primary px-2 py-1 text-xs" onClick={close}>
          Entendi
        </button>
      </div>
    </div>
  );
}
