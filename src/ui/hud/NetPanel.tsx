import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { gameClient } from '../../net/client.ts';
import type { NetSummary } from '../../net/netStats.ts';
import { REGIONS } from '../../net/regionState.ts';

/** Nome da região pelo id que o servidor informa (sem a lista, mostra o próprio id). */
const regionLabel = (id: string) => REGIONS.find((r) => r.label === id || r.letter === id)?.label ?? id;

/** Lê as medições do cliente uma vez por segundo (sem estado global: o painel só existe enquanto está na tela). */
function useNet(): NetSummary {
  const [s, setS] = useState<NetSummary>(() => gameClient.stats.summary());
  useEffect(() => {
    const t = setInterval(() => setS(gameClient.stats.summary()), 1000);
    return () => clearInterval(t);
  }, []);
  return s;
}

const DOT = { boa: 'bg-signal-green', instável: 'bg-signal-amber', ruim: 'bg-red-400', medindo: 'bg-ink-600' } as const;
const ms = (v: number | null) => (v === null ? '—' : `${Math.round(v)} ms`);

/** Ping na barra superior (KNPS): o ponto colorido resume a qualidade da conexão; o clique abre os detalhes. */
export function NetChip({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const s = useNet();
  return (
    <button
      aria-label="Conexão com o servidor"
      className={`inline-flex min-h-8 min-w-7 items-center justify-center gap-1.5 rounded px-1 font-mono text-xs text-ink-400 hover:text-ink-100 ${open ? 'bg-white/[0.07] text-ink-100' : ''}`}
      onClick={onToggle}
      title="Conexão com o servidor (KNPS): ping, oscilação e cadência"
      aria-expanded={open}
    >
      <span className={`h-2 w-2 rounded-full ${DOT[s.quality]}`} style={{ boxShadow: '0 0 8px currentColor' }} aria-hidden />
      {/* o ping em ms é detalhe técnico: só o ponto colorido na barra (05/11); o número aparece na dica e no painel */}
      <span className="sr-only">{s.netP50 !== null ? `${Math.round(s.netP50)} ms` : s.rttP50 === null ? '— ms' : `${Math.round(s.rttP50)} ms`}</span>
    </button>
  );
}

export function NetPopover({ onClose }: { onClose: () => void }) {
  const s = useNet();
  return (
    <div className="panel w-[min(22rem,calc(100vw-1rem))] bg-ink-900 p-3 text-xs text-ink-200" role="dialog" aria-label="Conexão">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-ink-100">Conexão · KNPS{s.region ? ` · ${regionLabel(s.region)}` : ''}</div>
          <div className={s.quality === 'ruim' ? 'text-red-300' : s.quality === 'instável' ? 'text-signal-amber' : 'text-ink-400'}>
            {s.quality === 'medindo' ? 'medindo…' : `Conexão ${s.quality}`}
            {s.reasons.length ? ` — ${s.reasons.join(', ')}` : ''}
          </div>
        </div>
        <button className="btn min-h-8 px-2" onClick={onClose} aria-label="Fechar">
          <X size={14} aria-hidden />
        </button>
      </div>
      <dl className="mt-2 grid grid-cols-3 gap-x-3 gap-y-1">
        <Stat label="Ping de rede" value={ms(s.netP50)} />
        <Stat label="Rede p95" value={ms(s.netP95)} warn={(s.netP95 ?? 0) > 250} />
        <Stat label="Oscilação" value={ms(s.netJitter ?? s.jitter)} warn={(s.netJitter ?? s.jitter ?? 0) > 40} />
        <Stat label="Ping + página" value={ms(s.rttP50)} />
        <Stat label="Página p95" value={ms(s.rttP95)} />
        <Stat label="Sem resposta" value={`${Math.round(s.unanswered * 100)}%`} warn={s.unanswered > 0.1} />
        <Stat label="Snapshots/s" value={String(s.snapshotsPerSec)} />
        <Stat label="Intervalo p95" value={ms(s.gapP95)} warn={(s.gapP95 ?? 0) > 300} />
        <Stat label="Dados" value={`${s.kbps} kbit/s`} />
        <Stat label="Compressão" value={s.compression} warn={s.compression === 'nenhuma'} />
        <Stat label="Ordens não enviadas" value={String(s.unsentOrders)} warn={s.unsentOrders > 0} />
      </dl>
      <p className="mt-2 text-[11px] text-ink-400">
        Ping de rede é medido pelo servidor (o navegador responde sem passar pelo jogo). Ping + página inclui o tempo que a página leva para ler a resposta: com o jogo travando,
        ele sobe junto. Dados contam o que chega pela rede: o servidor manda só o que mudou desde o último snapshot e comprime (pelo WebSocket ou, sem ele, por conta própria).
      </p>
      {s.unsentOrders > 0 && (
        <p className="mt-1 text-[11px] text-brass-400">Ordens não enviadas foram dadas com a conexão caída ou voltando: o servidor não as recebeu. Confira as tropas e repita a ordem.</p>
      )}
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] text-ink-400">{label}</dt>
      <dd className={`font-mono ${warn ? 'text-signal-amber' : 'text-ink-100'}`}>{value}</dd>
    </div>
  );
}
