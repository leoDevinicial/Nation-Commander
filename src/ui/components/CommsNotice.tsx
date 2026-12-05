import { Mic, MessagesSquare } from 'lucide-react';

/**
 * Destaque fixo da 1.8.0 no menu (05/12, pedido do responsável): a atualização de comunicação, com chat na partida
 * (abas Todos e Aliados/Time) e voz. Fica sempre visível, sem botão de fechar.
 */
export function CommsNotice() {
  return (
    <div
      className="flex items-start gap-3 border border-brass-400/60 bg-brass-400/[0.10] px-3 py-2.5 shadow-[0_0_24px_rgb(214_178_94/0.18)]"
      style={{ clipPath: 'polygon(9px 0, 100% 0, 100% calc(100% - 9px), calc(100% - 9px) 100%, 0 100%, 0 9px)' }}
      role="note"
      aria-labelledby="comms-notice-title"
    >
      <span className="mt-0.5 flex shrink-0 items-center gap-1 text-brass-400" aria-hidden>
        <MessagesSquare size={18} />
        <Mic size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 font-display text-[11px] font-semibold tracking-[0.24em] text-brass-400 uppercase">
          Versão 1.8.0
          <span className="tracking-[0.12em] text-ink-400 normal-case">novidade</span>
        </div>
        <div id="comms-notice-title" className="font-display text-lg leading-tight font-bold tracking-wide text-ink-100 uppercase">
          Atualização de comunicação
        </div>
        <p className="mt-0.5 text-sm leading-snug text-ink-200">
          Chat dentro da partida com as abas Todos e Aliados (Time nas partidas em time) e chat de voz: entre no canal, troque e saia quando quiser, com botão para mutar o microfone.
        </p>
      </div>
    </div>
  );
}
