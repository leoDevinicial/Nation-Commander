import type { Lang } from '../../i18n/translate.ts';

/** Um texto nas quatro línguas, escrito à mão (fora do dicionário). */
export type Quad = readonly [pt: string, en: string, es: string, fr: string];
const AT: Record<Lang, number> = { pt: 0, en: 1, es: 2, fr: 3 };
export const say = (q: Quad, lang: Lang): string => q[AT[lang]]!;
