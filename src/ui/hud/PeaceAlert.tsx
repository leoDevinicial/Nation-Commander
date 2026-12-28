import { useEffect } from 'react';
import { Handshake, ShieldAlert, Swords, X } from 'lucide-react';
import { formatUsd } from '../../lib/format.ts';
import { atPeaceWith, previewWar } from '../../lib/peace.ts';
import { useHudStore } from '../../state/useHudStore.ts';
import { useNationalStore } from '../../state/useNationalStore.ts';

/** O cartão some sozinho depois disto (ms); outra ordem recusada o traz de volta. */
const PEACE_ALERT_MS = 25_000;

/**
 * Ordem de entrar ou atacar um país com quem não há guerra (28/12): o servidor recusa, e a linha no registro passava despercebida.
 * O cartão diz com quem, quanto custa declarar, o que falta, e abre a confirmação de guerra de sempre.
 */
export function PeaceAlert({ mySlot, nameOf }: { mySlot: number; nameOf: (id: number) => string }) {
  const block = useHudStore((s) => s.peaceBlock);
  const view = useNationalStore((s) => s.diplomacy);
  const me = useNationalStore((s) => s.nations.find((n) => n.slot === mySlot));
  const stock = useHudStore((s) => s.players.find((p) => p.slot === mySlot)?.resources ?? null);
  const close = () => useHudStore.setState({ peaceBlock: null });
  useEffect(() => {
    if (!block) return;
    const t = window.setTimeout(close, PEACE_ALERT_MS);
    return () => window.clearTimeout(t);
  }, [block]);
  if (!block || !view || !me || !atPeaceWith(view, mySlot, block.slot)) return null;
  const name = nameOf(block.slot);
  const p = previewWar(view, me, stock, block.slot);
  const pact = view.treaties.some((t) => t.pact && ((t.a === mySlot && t.b === block.slot) || (t.a === block.slot && t.b === mySlot)));
  const national = useNationalStore.getState();
  return (
    <div className="panel pointer-events-auto w-full border-brass-400/50 p-2.5 text-xs" role="alert">
      <div className="flex items-start gap-2">
        <ShieldAlert size={18} className="mt-0.5 shrink-0 text-brass-400" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-ink-100">{`Você não está em guerra com ${name}`}</div>
          <div className="mt-0.5 text-ink-200">Sem guerra declarada, suas tropas não entram no território nem atacam.</div>
          {!pact && <div className="mt-1 text-ink-200">{`Declarar guerra custa ${formatUsd(p.costs.usd)}, ${p.costs.supplies} de suprimentos e ${p.costs.oil} de petróleo.`}</div>}
          {p.blockers[0] && <div className="mt-1 text-red-300">{p.blockers[0]}</div>}
        </div>
        <button className="nc-icon-btn -mt-1 -mr-1" onClick={close} aria-label="Fechar">
          <X size={14} aria-hidden />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {!pact && (
          <button
            className="btn btn-danger px-2 py-1 text-xs"
            onClick={() => {
              national.setWarTarget(block.slot);
              close();
            }}
          >
            <Swords size={14} aria-hidden /> Declarar guerra
          </button>
        )}
        <button
          className="btn px-2 py-1 text-xs"
          onClick={() => {
            national.openGlobe(view.nations.find((n) => n.id === block.slot)?.countryId ?? null);
            close();
          }}
        >
          <Handshake size={14} aria-hidden /> Abrir diplomacia
        </button>
      </div>
    </div>
  );
}
