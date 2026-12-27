import type { Lang } from '../../i18n/translate.ts';
import { epochDate, localDate } from '../epoch/epoch.ts';

const START = Date.UTC(2026, 0, 1);

/** Data do fato no calendário da partida (o da época, na Grande Guerra). */
export function factDate(day: number, war: 1 | 2 | undefined, lang: Lang): string {
  if (war) {
    // 1914 começa no dia 0; só a segunda época conta a partir do dia da virada
    const d = war === 1 ? epochDate(1, day, 0) : epochDate(2, day);
    return localDate(`${d.day} ${d.month} ${d.year}`, lang);
  }
  return new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(START + day * 86_400_000);
}
