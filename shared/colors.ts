/**
 * Cores das nações escolhidas pelo jogador (sugestão de Fireknight886, 2.4.0; `docs/CORES_DAS_NACOES.md`).
 *
 * O id viaja na sala e fica no salvamento; o hexadecimal só existe aqui. Para acrescentar uma cor, basta uma linha nova
 * em `NATION_COLORS` (e o nome nos dicionários en/es). A cor é identidade: nunca diz quem é aliado ou inimigo.
 */
export type NationColorId = 'orange' | 'blue' | 'red' | 'green' | 'purple' | 'black' | 'white' | 'gray' | 'yellow';

export interface NationColor {
  id: NationColorId;
  label: string;
  /** Tom principal (faixas, bandeiras, insígnias, território). */
  hex: string;
  /** Tom escuro (sombras, peças escuras da cor). */
  dark: string;
  /** Contorno de contraste para a cor ser lida sobre qualquer terreno (claro nas escuras, escuro nas claras). */
  outline: string;
  /** Cor do texto sobre a cor (sigla na insígnia). */
  ink: string;
  /** Cores que somem facilmente no terreno ou na neve: ganham contorno na fronteira e borda no minimapa. */
  lowContrast: boolean;
}

/** Ordem de exibição no lobby (a da sugestão). */
export const NATION_COLORS: readonly NationColor[] = [
  { id: 'orange', label: 'Laranja', hex: '#e2862f', dark: '#8a4f17', outline: '#2a1a0c', ink: '#ffffff', lowContrast: false },
  { id: 'blue', label: 'Azul', hex: '#3d8fd6', dark: '#1f4f7a', outline: '#0f2236', ink: '#ffffff', lowContrast: false },
  { id: 'red', label: 'Vermelho', hex: '#d6503f', dark: '#7c2a20', outline: '#2e0f0b', ink: '#ffffff', lowContrast: false },
  { id: 'green', label: 'Verde', hex: '#3fae7a', dark: '#1f6544', outline: '#0e2a1d', ink: '#ffffff', lowContrast: false },
  { id: 'purple', label: 'Roxo', hex: '#9a5fd0', dark: '#55307a', outline: '#1f1030', ink: '#ffffff', lowContrast: false },
  // grafite, não preto puro, para não sumir na sombra
  { id: 'black', label: 'Preto', hex: '#2b2f36', dark: '#16181c', outline: '#e9e6dd', ink: '#ffffff', lowContrast: true },
  { id: 'white', label: 'Branco', hex: '#ecebe6', dark: '#a9a7a0', outline: '#1b1d21', ink: '#15171b', lowContrast: true },
  { id: 'gray', label: 'Cinza', hex: '#8b9199', dark: '#4e535a', outline: '#16181c', ink: '#ffffff', lowContrast: true },
  // mais quente e saturado que a areia do Deserto
  { id: 'yellow', label: 'Amarelo', hex: '#f0c419', dark: '#8f730c', outline: '#211a03', ink: '#15171b', lowContrast: true },
];

const BY_ID = new Map<string, NationColor>(NATION_COLORS.map((c) => [c.id, c]));

/**
 * Ordem de quem não escolhe: as quatro primeiras são as cores de antes da 2.4.0 (azul, vermelho, verde, amarelo), então
 * quem não mexe vê o jogo quase como antes.
 */
export const DEFAULT_COLOR_ORDER: readonly NationColorId[] = ['blue', 'red', 'green', 'yellow', 'purple', 'orange', 'white', 'gray', 'black'];

export function isNationColorId(v: unknown): v is NationColorId {
  return typeof v === 'string' && BY_ID.has(v);
}

export function nationColor(id: NationColorId): NationColor {
  return BY_ID.get(id)!;
}

/**
 * Cor de cada vaga: quem escolheu fica com a sua (a primeira vaga a escolher vence um empate, o que só acontece em
 * dados antigos ou malformados); os demais recebem, pela ordem das vagas, a primeira cor livre de `DEFAULT_COLOR_ORDER`.
 * Duas nações nunca saem com a mesma cor enquanto houver cor livre.
 */
export function resolveColors(players: readonly { slot: number; color?: NationColorId | null }[]): Map<number, NationColorId> {
  const out = new Map<number, NationColorId>();
  const used = new Set<NationColorId>();
  const ordered = [...players].sort((a, b) => a.slot - b.slot);
  for (const p of ordered) {
    if (p.color && isNationColorId(p.color) && !used.has(p.color)) {
      out.set(p.slot, p.color);
      used.add(p.color);
    }
  }
  for (const p of ordered) {
    if (out.has(p.slot)) continue;
    const free = DEFAULT_COLOR_ORDER.find((c) => !used.has(c)) ?? DEFAULT_COLOR_ORDER[p.slot % DEFAULT_COLOR_ORDER.length]!;
    out.set(p.slot, free);
    used.add(free);
  }
  return out;
}
