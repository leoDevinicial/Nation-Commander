import { Crosshair, Landmark } from 'lucide-react';
import { countryName } from '../../../shared/data/countries.ts';
import type { GameRuntime } from '../../game/GameRuntime.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { useHudStore } from '../../state/useHudStore.ts';

function clock(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Capital ocupada (05/12): o QG caiu com infantaria inimiga por perto, mas o país ainda tem tropas ou cidades. O dono
 * vê quanto tempo resta para retomá-lo; quem está em guerra com ele vê quanto falta para a eliminação.
 */
export function CapitalAlert({ runtime }: { runtime: GameRuntime }) {
  const mySlot = useHudStore((s) => s.mySlot);
  const players = useHudStore((s) => s.players);
  const fallen = players.filter((p) => p.capitalLeft !== undefined && !p.defeated);
  const roster = useAppStore((s) => s.match?.players);
  if (!fallen.length) return null;
  return (
    <div className="pointer-events-none absolute top-16 left-1/2 z-30 flex w-[min(30rem,calc(100vw-1rem))] -translate-x-1/2 flex-col gap-1.5 sm:top-14">
      {fallen.map((p) => {
        const mine = p.slot === mySlot;
        const left = p.capitalLeft ?? 0;
        const info = roster?.find((r) => r.slot === p.slot);
        const who = info ? countryName(info.countryId) : 'Inimigo';
        return (
          <div
            key={p.slot}
            role="alert"
            className={`panel pointer-events-auto flex items-center gap-2.5 p-2.5 text-xs ${mine ? 'border-red-400/60' : 'border-amber-300/50'}`}
          >
            <Landmark size={20} className={`shrink-0 ${mine ? 'text-red-400' : 'text-amber-300'}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-ink-100">
                {mine ? 'Nossa capital foi ocupada!' : `Capital de ${who} ocupada`}
              </div>
              <div className="mt-0.5 text-ink-400">
                {mine
                  ? 'Leve tropas ao QG e expulse a infantaria inimiga, ou o país será eliminado.'
                  : 'Mantenha a infantaria junto ao QG até o fim do prazo para eliminar o país.'}
              </div>
            </div>
            <div className={`font-mono text-2xl font-bold tabular-nums ${mine ? 'text-red-300' : 'text-amber-200'}`} aria-label="Tempo restante">
              {clock(left)}
            </div>
            <button className="nc-icon-btn" onClick={() => runtime.focusHq(p.slot)} aria-label="Ver o QG" title="Ver o QG">
              <Crosshair size={16} aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
