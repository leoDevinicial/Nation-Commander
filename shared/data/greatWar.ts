/**
 * Os 24 países do modo Grande Guerra (escolha do responsável, 22/12): nome, governo, capital e entrada em cada guerra.
 * A nação é escolhida na Primeira e evolui para a Segunda; seis mudam de nome no caminho. `iso` é o país de hoje
 * correspondente (a troca de época na sala usa). Na partida, cada etapa tem o próprio código (`W1-DEU`, `W2-SUN`): ver
 * `greatWarId` e `greatWarPlay.ts`. Só fatos de enciclopédia, com a data da declaração de guerra (ou
 * da invasão sofrida); as fichas completas, com fonte, vêm depois.
 */
export interface GreatWarStage {
  /** Peça do mapa histórico (`public/epoca/world-*.json`). */
  key: string;
  name: string;
  official: string;
  capital: string;
  government: string;
  /** Entrada na guerra, já no formato da ficha. */
  entry: string;
}

export interface GreatWarNation {
  id: string;
  iso: string;
  stages: [GreatWarStage, GreatWarStage];
  /** Outro caminho na Segunda: na virada de era o jogador escolhe entre `stages[1]` e este (Áustria-Hungria: Hungria ou Áustria). */
  choice?: GreatWarStage;
}

const n = (id: string, iso: string, a: Omit<GreatWarStage, 'key'> & { key?: string }, b: Omit<GreatWarStage, 'key'> & { key?: string }, choice?: Omit<GreatWarStage, 'key'> & { key?: string }): GreatWarNation => ({
  id,
  iso,
  stages: [
    { key: id, ...a },
    { key: id, ...b },
  ],
  ...(choice ? { choice: { key: id, ...choice } } : {}),
});
const s = (name: string, official: string, capital: string, government: string, entry: string, key?: string) => ({ name, official, capital, government, entry, ...(key ? { key } : {}) });

export const GREAT_WAR_NATIONS: readonly GreatWarNation[] = [
  n('DEU', 'DEU', s('Império Alemão', 'Império Alemão', 'Berlim', 'Monarquia', '1 ago 1914'), s('Alemanha', 'Reich Alemão (Terceiro Reich)', 'Berlim', 'Ditadura nazista', '1 set 1939')),
  n('AUH', 'AUT', s('Áustria-Hungria', 'Império Austro-Húngaro', 'Viena e Budapeste', 'Monarquia dual', '28 jul 1914'), s('Hungria', 'Reino da Hungria', 'Budapeste', 'Regência autoritária', '27 jun 1941', 'HUN'), s('Áustria', 'Estado Federal da Áustria', 'Viena', 'Governo autoritário', 'Não entrou como país próprio', 'AUT')),
  n('OTT', 'TUR', s('Império Otomano', 'Império Otomano', 'Constantinopla', 'Monarquia', '29 out 1914'), s('Turquia', 'República da Turquia', 'Ancara', 'República de partido único', '23 fev 1945', 'TUR')),
  n('BGR', 'BGR', s('Bulgária', 'Reino da Bulgária', 'Sófia', 'Monarquia', '14 out 1915'), s('Bulgária', 'Reino da Bulgária', 'Sófia', 'Monarquia autoritária', '1 mar 1941')),
  n('GBR', 'GBR', s('Reino Unido', 'Reino Unido da Grã-Bretanha e Irlanda', 'Londres', 'Monarquia parlamentar', '4 ago 1914'), s('Reino Unido', 'Reino Unido da Grã-Bretanha e Irlanda do Norte', 'Londres', 'Monarquia parlamentar', '3 set 1939')),
  n('FRA', 'FRA', s('França', 'República Francesa', 'Paris', 'República', '3 ago 1914'), s('França', 'República Francesa', 'Paris', 'República', '3 set 1939')),
  n('RUS', 'RUS', s('Império Russo', 'Império Russo', 'Petrogrado', 'Monarquia', '1 ago 1914'), s('União Soviética', 'União das Repúblicas Socialistas Soviéticas', 'Moscou', 'Ditadura de partido único', '17 set 1939', 'SUN')),
  n('ITA', 'ITA', s('Itália', 'Reino da Itália', 'Roma', 'Monarquia parlamentar', '23 mai 1915'), s('Itália', 'Reino da Itália', 'Roma', 'Ditadura fascista', '10 jun 1940')),
  n('USA', 'USA', s('Estados Unidos', 'Estados Unidos da América', 'Washington', 'República', '6 abr 1917'), s('Estados Unidos', 'Estados Unidos da América', 'Washington', 'República', '8 dez 1941')),
  n('JPN', 'JPN', s('Japão', 'Império do Japão', 'Tóquio', 'Monarquia', '23 ago 1914'), s('Japão', 'Império do Japão', 'Tóquio', 'Monarquia militarista', '7 jul 1937')),
  n('SRB', 'SRB', s('Sérvia', 'Reino da Sérvia', 'Belgrado', 'Monarquia parlamentar', '28 jul 1914'), s('Iugoslávia', 'Reino da Iugoslávia', 'Belgrado', 'Monarquia', '6 abr 1941', 'YUG')),
  n('BEL', 'BEL', s('Bélgica', 'Reino da Bélgica', 'Bruxelas', 'Monarquia parlamentar', '4 ago 1914'), s('Bélgica', 'Reino da Bélgica', 'Bruxelas', 'Monarquia parlamentar', '10 mai 1940')),
  n('ROU', 'ROU', s('Romênia', 'Reino da Romênia', 'Bucareste', 'Monarquia', '27 ago 1916'), s('Romênia', 'Reino da Romênia', 'Bucareste', 'Monarquia autoritária', '22 jun 1941')),
  n('GRC', 'GRC', s('Grécia', 'Reino da Grécia', 'Atenas', 'Monarquia', '27 jun 1917'), s('Grécia', 'Reino da Grécia', 'Atenas', 'Monarquia autoritária', '28 out 1940')),
  n('PRT', 'PRT', s('Portugal', 'República Portuguesa', 'Lisboa', 'República', '9 mar 1916'), s('Portugal', 'República Portuguesa', 'Lisboa', 'Ditadura (Estado Novo)', 'Neutro até o fim')),
  n('ESP', 'ESP', s('Espanha', 'Reino da Espanha', 'Madri', 'Monarquia parlamentar', 'Neutra até o fim'), s('Espanha', 'Estado Espanhol', 'Madri', 'Ditadura militar', 'Não declarou guerra')),
  n('BRA', 'BRA', s('Brasil', 'Estados Unidos do Brasil', 'Rio de Janeiro', 'República', '26 out 1917'), s('Brasil', 'Estados Unidos do Brasil', 'Rio de Janeiro', 'Ditadura (Estado Novo)', '22 ago 1942')),
  n('CAN', 'CAN', s('Canadá', 'Domínio do Canadá', 'Ottawa', 'Domínio britânico', '4 ago 1914'), s('Canadá', 'Domínio do Canadá', 'Ottawa', 'Domínio britânico', '10 set 1939')),
  n('AUS', 'AUS', s('Austrália', 'Comunidade da Austrália', 'Camberra', 'Domínio britânico', '4 ago 1914'), s('Austrália', 'Comunidade da Austrália', 'Camberra', 'Domínio britânico', '3 set 1939')),
  n('CHN', 'CHN', s('China', 'República da China', 'Pequim', 'República', '14 ago 1917'), s('China', 'República da China', 'Chongqing', 'República de partido único', '7 jul 1937')),
  n('THA', 'THA', s('Sião', 'Reino do Sião', 'Bangcoc', 'Monarquia', '22 jul 1917'), s('Tailândia', 'Reino da Tailândia', 'Bangcoc', 'Governo militar sob monarquia', '25 jan 1942')),
  n('POL', 'POL', s('Polônia', 'Reino da Polônia', 'Varsóvia', 'Independente no jogo', 'Independente em 11 nov 1918'), s('Polônia', 'República da Polônia', 'Varsóvia', 'República autoritária', '1 set 1939')),
  n('FIN', 'FIN', s('Finlândia', 'Grão-Ducado da Finlândia', 'Helsinque', 'Independente no jogo', 'Independente em 6 dez 1917'), s('Finlândia', 'República da Finlândia', 'Helsinque', 'República', '30 nov 1939')),
  n('ALB', 'ALB', s('Albânia', 'Principado da Albânia', 'Durrës', 'Monarquia', 'Neutra, mas ocupada na guerra'), s('Albânia', 'Reino da Albânia', 'Tirana', 'Monarquia', 'Invadida em 7 abr 1939')),
];

/**
 * Países que na época estavam sob domínio de outro e que no jogo são independentes (decisão do responsável, 23/12:
 * nenhum país começa anexado). A ficha conta o que aconteceu de verdade e avisa que aqui é diferente.
 */
export const FREE_IN_GAME: Record<1 | 2, readonly string[]> = { 1: ['POL', 'FIN'], 2: ['AUT', 'ALB'] };

export interface GreatWarCapital {
  key: string;
  name: string;
  lon: number;
  lat: number;
}
const at = (list: string): GreatWarCapital[] =>
  list.split('; ').map((x) => {
    const [key, name, lon, lat] = x.split(', ');
    return { key: key!, name: name!, lon: Number(lon), lat: Number(lat) };
  });
const SAME = 'GBR, Londres, -0.13, 51.51; FRA, Paris, 2.35, 48.86; DEU, Berlim, 13.4, 52.52; BGR, Sófia, 23.32, 42.7; ITA, Roma, 12.5, 41.9; USA, Washington, -77.04, 38.9; JPN, Tóquio, 139.69, 35.68; BEL, Bruxelas, 4.35, 50.85; ROU, Bucareste, 26.1, 44.43; GRC, Atenas, 23.73, 37.98; PRT, Lisboa, -9.14, 38.72; ESP, Madri, -3.7, 40.42; BRA, Rio de Janeiro, -43.17, -22.91; CAN, Ottawa, -75.7, 45.42; AUS, Camberra, 149.13, -35.28; THA, Bangcoc, 100.5, 13.75; POL, Varsóvia, 21.01, 52.23; FIN, Helsinque, 24.94, 60.17';
/** Capitais marcadas no mapa-múndi, por peça (lista do responsável, 23/12). A Áustria-Hungria tem duas. */
export const CAPITALS: Record<1 | 2, readonly GreatWarCapital[]> = {
  1: at(`${SAME}; AUH, Viena, 16.37, 48.21; AUH, Budapeste, 19.04, 47.5; OTT, Constantinopla, 28.98, 41.01; RUS, Petrogrado, 30.31, 59.94; SRB, Belgrado, 20.45, 44.79; CHN, Pequim, 116.41, 39.9; ALB, Durrës, 19.45, 41.32`),
  2: at(`${SAME}; AUT, Viena, 16.37, 48.21; HUN, Budapeste, 19.04, 47.5; TUR, Ancara, 32.86, 39.93; SUN, Moscou, 37.62, 55.75; YUG, Belgrado, 20.45, 44.79; CHN, Chongqing, 106.55, 29.56; ALB, Tirana, 19.82, 41.33`),
};

/** Caminhos da nação na Segunda Guerra: um só, ou os dois entre os quais o jogador escolhe na virada de era. */
export const secondWarPaths = (x: GreatWarNation): GreatWarStage[] => (x.choice ? [x.choice, x.stages[1]] : [x.stages[1]]);

export const greatWarByIso = (iso: string): GreatWarNation | undefined => GREAT_WAR_NATIONS.find((x) => x.iso === iso);
export const greatWarByKey = (epoch: 1 | 2, key: string): GreatWarNation | undefined => GREAT_WAR_NATIONS.find((x) => x.stages[epoch - 1]!.key === key || (epoch === 2 && x.choice?.key === key));

/** [população em milhões, PIB em bilhões de dólares internacionais de 1990], por peça do mapa (fontes em `src/ui/epoch/historia.ts`). */
export const GREAT_WAR_FIGURES: Record<1 | 2, Record<string, readonly [number, number?]>> = {
  1: {
    DEU: [67, 244.3], AUH: [50.6, 100.5], OTT: [23, 25.3], BGR: [4.8, 7.4], GBR: [46, 226.4], FRA: [39.8, 138.7], RUS: [173.2, 257.7], ITA: [35.6, 91.3],
    USA: [96.5, 511.6], JPN: [55.1, 76.5], SRB: [4.5], BEL: [7.4], ROU: [7.7, 11.7], GRC: [4.8, 7.7], PRT: [6, 7.4], ESP: [20], BRA: [25, 20.3], CAN: [7.2], AUS: [5],
    CHN: [441.5, 243.7], THA: [8.4, 7], POL: [12.2], FIN: [3.2, 3.7], ALB: [0.8],
  },
  2: {
    DEU: [68.6, 351.4], AUT: [6.8, 24.2], HUN: [9.2, 24.3], TUR: [17.4], BGR: [6.6, 10.5], GBR: [47.5, 284.2], FRA: [42, 185.6], SUN: [167, 359], ITA: [43.4, 140.8],
    USA: [130.5, 800.3], JPN: [71.9, 169.4], YUG: [16.1, 21.9], BEL: [8.4, 39.6], ROU: [15.6, 19.4], GRC: [7.1, 19.3], PRT: [7.6, 12.9], ESP: [25.3, 51.1], BRA: [40.3], CAN: [11.3], AUS: [7],
    CHN: [411.7, 320.5], THA: [15, 12.5], POL: [35.1, 76.6], FIN: [3.7, 12.7], ALB: [1.1],
  },
};

/**
 * Código de país da época na partida: `W1-` ou `W2-` e a peça do mapa. É diferente do código de hoje de propósito: nome,
 * capital, cidades e dados saem certos em qualquer tela só pelo código, e a virada de era é trocar um pelo outro.
 */
export const greatWarId = (epoch: 1 | 2, key: string): string => `W${epoch}-${key}`;

export function greatWarOf(countryId: string): { epoch: 1 | 2; nation: GreatWarNation; stage: GreatWarStage } | undefined {
  const m = /^W([12])-([A-Z]{3})$/.exec(countryId);
  if (!m) return undefined;
  const epoch = Number(m[1]) as 1 | 2;
  const nation = greatWarByKey(epoch, m[2]!);
  if (!nation) return undefined;
  return { epoch, nation, stage: epoch === 2 && nation.choice && nation.choice.key === m[2] ? nation.choice : nation.stages[epoch - 1]! };
}

/**
 * Virada de era: o código do país na Segunda. Só a Áustria-Hungria tem dois caminhos: `pick` é a peça escolhida (`AUT` ou
 * `HUN`); sem escolha, ou com uma que não é dela, vale o primeiro da ficha (Hungria).
 */
export function afterTurn(countryId: string, pick?: string): string {
  const g = greatWarOf(countryId);
  if (!g || g.epoch === 2) return countryId;
  const stage = secondWarPaths(g.nation).find((s) => s.key === pick) ?? g.nation.stages[1];
  return greatWarId(2, stage.key);
}

/** Peças entre as quais o jogador escolhe na virada de era (vazia para quem tem um caminho só). */
export function turnOptions(countryId: string): string[] {
  const g = greatWarOf(countryId);
  return g?.epoch === 1 && g.nation.choice ? secondWarPaths(g.nation).map((s) => s.key) : [];
}

/** Peça do mapa em que um país aparece na época pedida; na dela, vale a escolha do jogador (a Áustria, não a Hungria). */
export function keyInEpoch(countryId: string, epoch: 1 | 2): string | undefined {
  const g = greatWarOf(countryId);
  return g?.epoch === epoch ? g.stage.key : greatWarNation(countryId)?.stages[epoch - 1]?.key;
}

/** Época de um código de país: 0 = o jogo de hoje. */
export const epochOf = (countryId: string | undefined): 0 | 1 | 2 => (countryId && greatWarOf(countryId)?.epoch) || 0;

/** A nação da época por qualquer código: o dela ou o do país de hoje. */
export const greatWarNation = (countryId: string): GreatWarNation | undefined => greatWarOf(countryId)?.nation ?? greatWarByIso(countryId);
