import type { PlayDetail } from '../../shared/kap/telemetry.ts';

/**
 * Pergunta de um toque para quem larga uma das primeiras partidas (28/12, `docs/KAISER_ANALYSIS_PANEL.md`, "Por que param"). Uma vez
 * por aparelho: mostrada, nunca mais volta, respondida ou não.
 */
const KEY = 'nc.stop.v1';
/** Só quem está começando; quem já jogou mais sabe por que sai. */
const FIRST_MATCHES = 3;
const MIN_SECS = 15;

export interface StopPending {
  match: number;
  secs: number;
  end: PlayDetail['end'];
  mode?: string;
}

const read = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    // sem armazenamento não dá para lembrar que já perguntou: não pergunta
    return 'done';
  }
};
const write = (v: string | null): void => {
  try {
    if (v === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, v);
  } catch {
    /* sem armazenamento */
  }
};

const tutorialDone = (): boolean => {
  try {
    return localStorage.getItem('nc.tutorial.v1') === 'done';
  } catch {
    return false;
  }
};

/** A partida foi largada no meio? Só então vale perguntar. */
export function worthAsking(p: StopPending): boolean {
  // o sandbox não tem fim: sair dele não é desistir
  // pular a abertura também não: o botão está lá para isso
  if (p.mode === 'sandbox' || p.mode === 'abertura' || (p.mode === 'tutorial' && tutorialDone())) return false;
  return p.match <= FIRST_MATCHES && p.secs >= MIN_SECS && (p.end === 'left' || p.end === 'closed' || p.end === 'gone');
}

export function noteStop(p: StopPending): void {
  if (read() !== 'done' && worthAsking(p)) write(JSON.stringify(p));
}

/** Voltou a jogar antes de responder: a parada não foi uma parada. */
export function forgetStop(): void {
  if (read() !== 'done') write(null);
}

export function pendingStop(): StopPending | null {
  const raw = read();
  if (!raw || raw === 'done') return null;
  try {
    const p = JSON.parse(raw) as StopPending;
    return worthAsking(p) ? p : null;
  } catch {
    return null;
  }
}

export function stopShown(): void {
  write('done');
}
