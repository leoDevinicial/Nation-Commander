import { create } from 'zustand';
import { epochOf } from '../../../shared/data/greatWar.ts';
import type { Lang } from '../../i18n/translate.ts';
import { setScenarioStart } from '../../lib/format.ts';
import { useAppStore } from '../../state/useAppStore.ts';

/**
 * Época da interface (modo Grande Guerra, `docs/GRANDE_GUERRA_INTERFACE.md`): 0 = a de sempre (Sala de Situação),
 * 1 = Primeira Grande Guerra (bronze), 2 = Segunda (aço). Segue a época da sala ou da partida (`followEpoch`); fora
 * delas, o endereço ainda abre a pele numa partida comum, para teste (`?epoca=1` ou `?epoca=2`; `?epoca=0` volta).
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

export const useEpochStore = create<{ epoch: Epoch; since: number }>(() => ({ epoch: 0, since: 0 }));

export const useEpoch = (): Epoch => useEpochStore((s) => s.epoch);

/**
 * Troca a época inteira: pele, mapa, nomes, dados e bandeiras das fichas, calendário e jornal. `since` é o dia de jogo em
 * que ela começou: na virada para a Segunda, o calendário recomeça em 1º de setembro de 1939 naquele dia. O CSS e as
 * fontes só são baixados quando alguém usa.
 */
export async function setEpoch(epoch: Epoch, since = 0): Promise<void> {
  if (epoch) await import('./theme.ts');
  if (epoch) document.documentElement.dataset.epoch = String(epoch);
  else delete document.documentElement.dataset.epoch;
  setScenarioStart(epoch ? START[epoch] - since * DAY_MS : null);
  useEpochStore.setState({ epoch, since });
}

/** A aparência acompanha a sala e a partida em que o jogador está; ao sair, volta a de sempre. */
export function followEpoch(): void {
  const { screen, room, match } = useAppStore.getState();
  const here = screen === 'game' ? epochOf(match?.players[0]?.countryId) : screen === 'lobby' ? (room?.epoch ?? 0) : 0;
  const want = here || requested();
  // na Segunda, o calendário conta do dia em que a partida virou
  const since = here === 2 ? (match?.epochSince ?? 0) : 0;
  if (want === wanted && since === wantedSince) return;
  wanted = want;
  wantedSince = since;
  void setEpoch(want, since);
}
let wanted: Epoch = 0;
let wantedSince = 0;

export function initEpoch(): void {
  followEpoch();
  useAppStore.subscribe(followEpoch);
  if (import.meta.env.DEV) (window as unknown as { __setEpoch?: typeof setEpoch }).__setEpoch = setEpoch;
}

const DAY_MS = 86_400_000;
/** Primeiro dia de cada época na partida: a declaração de guerra à Sérvia e a invasão da Polônia. */
const START: Record<1 | 2, number> = { 1: Date.UTC(1914, 6, 28), 2: Date.UTC(1939, 8, 1) };
export const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Dia da época (0 = o primeiro) em que cai uma data histórica (AAAA-MM-DD). */
export const dayOf = (epoch: 1 | 2, date: string): number => Math.round((Date.parse(date) - START[epoch]) / DAY_MS);

export function epochDate(epoch: 1 | 2, day: number, since = useEpochStore.getState().since): { day: number; month: string; year: number } {
  const d = new Date(START[epoch] + Math.max(0, Math.floor(day - since)) * DAY_MS);
  return { day: d.getUTCDate(), month: MONTHS[d.getUTCMonth()]!, year: d.getUTCFullYear() };
}

/** O primeiro dia da época por extenso, na língua da tela ("28 de julho de 1914"; o dia 1 em ordinal, em português e francês). */
export const openingDate = (epoch: 1 | 2, lang: Lang): string => new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : lang, { dateStyle: 'long', timeZone: 'UTC' }).format(START[epoch]).replace(/^1 /, lang === 'pt' ? '1º ' : lang === 'fr' ? '1er ' : '1 ');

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
