import { DEFAULT_COLOR_ORDER, nationColor, type NationColor, type NationColorId } from '../../shared/colors.ts';

/**
 * Cores das nações (2.4.0): cada jogador escolhe a sua no lobby (`shared/colors.ts`). A partida diz a cor de cada vaga
 * (`setFactionColors`, ao receber o `match_start`); sem isso (menu, servidor antigo), a ordem automática pela vaga.
 * A cor acompanha sigla, nome e ícone na interface: nunca é a única pista.
 */
const matchColors = new Map<number, NationColorId>();

/** Cores de antes da escolha (vaga 0..5), para quem não tem cor na partida. */
export const FACTION_COLORS = DEFAULT_COLOR_ORDER.map((id) => nationColor(id).hex);

export function setFactionColors(players: readonly { slot: number; color?: NationColorId }[]): void {
  matchColors.clear();
  for (const p of players) if (p.color) matchColors.set(p.slot, p.color);
}

export function factionColorId(slot: number): NationColorId {
  return matchColors.get(slot) ?? DEFAULT_COLOR_ORDER[((slot % DEFAULT_COLOR_ORDER.length) + DEFAULT_COLOR_ORDER.length) % DEFAULT_COLOR_ORDER.length]!;
}

export function factionInfo(slot: number): NationColor {
  return nationColor(factionColorId(slot));
}

export function factionColor(slot: number): string {
  return factionInfo(slot).hex;
}

/** Contorno de contraste da cor da vaga (preto, branco, cinza e amarelo precisam dele no terreno). */
export function factionOutline(slot: number): string {
  return factionInfo(slot).outline;
}
