import { Crosshair, Droplets, ShieldCheck, Users, Wrench, X } from 'lucide-react';
import { countryName } from '../../../shared/data/countries.ts';
import { SPRING } from '../../../shared/sim/spring.ts';
import type { GameRuntime } from '../../game/GameRuntime.ts';
import { factionColor } from '../../game/render/palette.ts';
import { useAppStore } from '../../state/useAppStore.ts';
import { useHudStore } from '../../state/useHudStore.ts';
import { Frame } from '../components/Frame.tsx';

function clock(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const CAUSE: Record<string, string> = { missile: 'míssil', nuclear: 'ogiva nuclear', sabotage: 'sabotagem' };

/**
 * Fonte Central (2.1.0, só no Deserto, `docs/FONTE_CENTRAL.md`): cartão aberto pelo clique na estação, no lugar do
 * painel de comando. Mostra o dono, a disputa e a manutenção; o dono escolhe quantos cidadãos mandam no reparo e um
 * espião selecionado pode sabotá-la. Tudo o que aparece vem do snapshot (`SpringView`): nada do que o jogador não vê.
 */
export function SpringPanel({ runtime }: { runtime: GameRuntime }) {
  const open = useHudStore((s) => s.springOpen);
  const v = useHudStore((s) => s.spring);
  const mySlot = useHudStore((s) => s.mySlot);
  const roster = useAppStore((s) => s.match?.players);
  const idle = useHudStore((s) => s.players.find((p) => p.slot === mySlot)?.population?.idle ?? 0);
  if (!open || !v) return null;
  const nameOf = (slot: number) => {
    const p = roster?.find((r) => r.slot === slot);
    return p ? countryName(p.countryId) : `Nação ${slot + 1}`;
  };
  const mine = v.owner === mySlot;
  const ownerText = v.owner < 0 ? 'Sem dono' : mine ? 'Nossa' : nameOf(v.owner);
  const crewTarget = v.crewTarget ?? 0;
  return (
    <Frame
      tour="spring-panel"
      className="pointer-events-auto min-w-0 flex-1 max-sm:portrait:mr-[4rem] max-sm:portrait:flex-none sm:max-w-[30rem]"
      innerClassName="flex min-w-0 flex-col gap-2 p-2.5 sm:p-3"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2">
        <Droplets size={20} className="shrink-0 text-sky-300" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="nc-title truncate text-[17px] leading-none">Fonte Central</div>
          <div className="nc-kicker mt-1 flex items-center gap-1.5">
            {v.owner >= 0 && <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: factionColor(v.owner) }} aria-hidden />}
            <span translate={v.owner >= 0 && !mine ? 'no' : undefined}>{ownerText}</span>
          </div>
        </div>
        <button className="nc-icon-btn" onClick={() => runtime.focusSpring()} aria-label="Ver a Fonte Central" title="Ver a Fonte Central">
          <Crosshair size={16} aria-hidden />
        </button>
        <button className="nc-icon-btn" onClick={() => runtime.closeSpring()} aria-label="Fechar" title="Fechar">
          <X size={16} aria-hidden />
        </button>
      </div>

      <Status v={v} mine={mine} nameOf={nameOf} />

      {mine && v.maint !== undefined && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Users size={14} className="text-brass-400" aria-hidden />
          <span className="text-ink-300">Equipe de manutenção</span>
          <div className="nc-seg" role="group" aria-label="Cidadãos na manutenção">
            {Array.from({ length: SPRING.repairers + 1 }, (_, n) => (
              <button
                key={n}
                className={`nc-icon-btn ${crewTarget === n ? 'is-on' : ''}`}
                aria-pressed={crewTarget === n}
                disabled={n > crewTarget && n - crewTarget > idle}
                onClick={() => runtime.springCrew(n)}
              >
                {n}
              </button>
            ))}
          </div>
          {crewTarget > 0 && (
            <span className="font-mono text-ink-400">{`${v.crew ?? 0}/${crewTarget} no local`}</span>
          )}
        </div>
      )}

      <p className="text-[11px] leading-snug text-ink-400">
        {mine
          ? `Enquanto for nossa e estiver funcionando, rende ${String(SPRING.foodPerSecond).replace('.', ',')} de comida por segundo. Mantenha tropas por perto: inimigos a até ${SPRING.captureCells} células disputam a posse.`
          : `Tropas a até ${SPRING.captureCells} células tomam a posse em ${SPRING.captureSeconds} s, se nenhum inimigo estiver junto. Só rende comida para o dono e não dá vitória. Tropas não a danificam; míssil, ogiva ou espião a param para manutenção.`}
      </p>
    </Frame>
  );
}

function Status({ v, mine, nameOf }: { v: NonNullable<ReturnType<typeof useHudStore.getState>['spring']>; mine: boolean; nameOf: (slot: number) => string }) {
  if (v.maint !== undefined) {
    const done = Math.round((1 - v.maint) * 100);
    return (
      <div className="flex flex-col gap-1 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-amber-300">
          <Wrench size={14} aria-hidden />
          <span>{v.cause ? `Em manutenção (${CAUSE[v.cause] ?? v.cause})` : 'Em manutenção'}</span>
          {v.maintLeft !== undefined && <span className="ml-auto font-mono tabular-nums">{clock(v.maintLeft)}</span>}
        </div>
        <div className="h-1.5 overflow-hidden rounded-sm bg-ink-800" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={100} aria-label="Reparo">
          <div className="h-full bg-amber-400" style={{ width: `${done}%` }} />
        </div>
        <div className="text-ink-400">{`Ela sempre volta a funcionar; depois fica ${SPRING.guardSeconds} s protegida de novos ataques.`}</div>
      </div>
    );
  }
  const lines: { text: string; tone: string }[] = [];
  if (v.guard !== undefined) lines.push({ text: `Protegida de ataques por mais ${v.guard} s`, tone: 'text-sky-300' });
  if (v.state === 'contested') lines.push({ text: 'Disputada: há tropas de lados em guerra no local', tone: 'text-red-300' });
  else if (v.state === 'capturing') {
    const pct = Math.round((v.progress ?? 0) * 100);
    lines.push({ text: v.claimant !== undefined ? `Captura em andamento por ${nameOf(v.claimant)}: ${pct}%` : `Captura em andamento: ${pct}%`, tone: 'text-amber-300' });
  } else if (v.state === 'held' && mine) lines.push({ text: 'Guarnecida pelas nossas tropas', tone: 'text-emerald-300' });
  if (mine) {
    lines.push(
      v.producing
        ? { text: `Rendendo +${String(SPRING.foodPerSecond).replace('.', ',')} de comida por segundo`, tone: 'text-emerald-300' }
        : { text: 'Sem render comida enquanto estiver em disputa', tone: 'text-ink-400' },
    );
    if (v.delivered) lines.push({ text: `Comida entregue desde a posse: ${v.delivered}`, tone: 'text-ink-300' });
  }
  if (!lines.length) lines.push({ text: v.owner < 0 ? 'Ninguém controla a estação' : 'Funcionando', tone: 'text-ink-300' });
  return (
    <div className="flex flex-col gap-0.5 text-xs">
      {lines.map((l) => (
        <div key={l.text} className={`flex items-center gap-1.5 ${l.tone}`}>
          {l.tone === 'text-sky-300' && <ShieldCheck size={13} aria-hidden />}
          <span>{l.text}</span>
        </div>
      ))}
    </div>
  );
}
