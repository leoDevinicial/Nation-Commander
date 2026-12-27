import { useEffect, useState } from 'react';
import { rankProgress, RANKS, type RankDef } from '../../../shared/rank.ts';
import { prefersReducedMotion } from '../../lib/graphics.ts';
import { useSettingsStore } from '../../state/useSettingsStore.ts';

/** Barra do degrau atual: corre sozinha até o valor novo. `jump` põe no lugar sem correr (começo de um degrau). */
export function RankBar({ share, jump, className = '' }: { share: number; jump?: boolean; className?: string }) {
  return (
    <span className={`rk-bar ${className}`} aria-hidden>
      <i
        style={{
          transform: `scaleX(${Math.max(0, Math.min(1, share))})`,
          ...(jump ? { transition: 'none' } : {}),
        }}
      />
    </span>
  );
}

export const calmMotion = (): boolean => useSettingsStore.getState().reducedMotion || prefersReducedMotion();

const FILL_MS = 1100;
const FORGE_MS = 1500;

export interface RankRun {
  rank: RankDef;
  share: number;
  jump: boolean;
  /** Quantas patentes novas já apareceram (muda a cada uma: serve de chave para a animação da insígnia). */
  promoted: number;
  done: boolean;
}

/**
 * Leva a barra de uma experiência a outra: enche o degrau, troca a insígnia, começa o degrau seguinte. Sem `to`, fica
 * parada em `from`. Com movimento reduzido vai direto ao fim.
 */
export function useRankRun(from: number, to: number | null): RankRun {
  const [run, setRun] = useState<RankRun | null>(null);
  useEffect(() => {
    if (to === null) return;
    const a = rankProgress(from);
    const b = rankProgress(to);
    const ups = Math.max(0, b.rank.index - a.rank.index);
    const calm = calmMotion();
    const timers: number[] = [];
    let at = calm ? 0 : 450;
    const later = (r: RankRun, wait: number) => {
      timers.push(window.setTimeout(() => setRun(r), at));
      at += wait;
    };
    if (!calm)
      for (let i = 0; i < ups; i++) {
        later(
          {
            rank: RANKS[a.rank.index + i]!,
            share: 1,
            jump: false,
            promoted: i,
            done: false,
          },
          FILL_MS,
        );
        later(
          {
            rank: RANKS[a.rank.index + i + 1]!,
            share: 0,
            jump: true,
            promoted: i + 1,
            done: false,
          },
          FORGE_MS,
        );
      }
    const end: RankRun = {
      rank: b.rank,
      share: b.share,
      jump: calm,
      promoted: ups,
      done: false,
    };
    later(end, calm ? 0 : FILL_MS);
    later({ ...end, done: true }, 0);
    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, [from, to]);
  if (run) return run;
  const p = rankProgress(from);
  return { rank: p.rank, share: p.share, jump: true, promoted: 0, done: false };
}
