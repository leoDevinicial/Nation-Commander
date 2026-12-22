import { create } from 'zustand';
import type { Lang } from '../../i18n/translate.ts';
import { setScenarioStart } from '../../lib/format.ts';

/**
 * Época da interface (modo Grande Guerra, `docs/GRANDE_GUERRA_INTERFACE.md`): 0 = a de sempre (Sala de Situação),
 * 1 = Primeira Grande Guerra (bronze), 2 = Segunda (aço). O modo ainda não existe na sala: por enquanto a interface só
 * abre pelo endereço (`?epoca=1` ou `?epoca=2`; `?epoca=0` volta), e não muda nenhuma regra da partida.
 */
export type Epoch = 0 | 1 | 2;

const KEY = 'nc.epoca';

function requested(): Epoch {
  try {
    const q = new URLSearchParams(location.search).get('epoca');
    if (q !== null) sessionStorage.setItem(KEY, q);
    const v = Number(q ?? sessionStorage.getItem(KEY));
    return v === 1 || v === 2 ? v : 0;
  } catch {
    return 0;
  }
}

export const useEpochStore = create<{ epoch: Epoch }>(() => ({ epoch: 0 }));

export const useEpoch = (): Epoch => useEpochStore((s) => s.epoch);

/** Troca a pele inteira (o CSS e as fontes da época só são baixados quando alguém a usa). */
export async function setEpoch(epoch: Epoch): Promise<void> {
  if (epoch) await import('./theme.ts');
  if (epoch) document.documentElement.dataset.epoch = String(epoch);
  else delete document.documentElement.dataset.epoch;
  setScenarioStart(epoch ? START[epoch] : null);
  useEpochStore.setState({ epoch });
}

export function initEpoch(): void {
  const e = requested();
  if (e) void setEpoch(e);
  if (import.meta.env.DEV) (window as unknown as { __setEpoch?: typeof setEpoch }).__setEpoch = setEpoch;
}

/** Primeiro dia de cada época na partida: a declaração de guerra à Sérvia e a invasão da Polônia. */
const START: Record<1 | 2, number> = { 1: Date.UTC(1914, 6, 28), 2: Date.UTC(1939, 8, 1) };
export const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function epochDate(epoch: 1 | 2, day: number): { day: number; month: string; year: number } {
  const d = new Date(START[epoch] + Math.max(0, Math.floor(day)) * 86_400_000);
  return { day: d.getUTCDate(), month: MONTHS[d.getUTCMonth()]!, year: d.getUTCFullYear() };
}

export const EPOCH_LABEL: Record<1 | 2, string> = { 1: 'Primeira Grande Guerra', 2: 'Segunda Grande Guerra' };

/** Meses abreviados nas outras línguas (as datas da época são montadas aqui, fora do dicionário). */
const MONTHS_IN: Partial<Record<Lang, string[]>> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
};

/** Troca o mês de uma data escrita em português ("28 jul 1914") pelo da língua da tela. */
export function localDate(text: string, lang: Lang): string {
  const to = MONTHS_IN[lang];
  return to ? text.replace(/(\d{1,2}) ([a-z]{3}) (\d{4})/, (_, d: string, m: string, y: string) => `${d} ${to[MONTHS.indexOf(m)] ?? m} ${y}`) : text;
}
