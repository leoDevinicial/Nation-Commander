/**
 * Os 23 países do modo Grande Guerra (escolha do responsável, 22/12): nome, governo, capital e entrada em cada guerra.
 * A nação é escolhida na Primeira e evolui para a Segunda; seis mudam de nome no caminho. `iso` é o país do jogo que
 * ocupa o lugar dela enquanto o modo não existe na sala. Só fatos de enciclopédia, com a data da declaração de guerra (ou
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
  n('AUH', 'AUT', s('Áustria-Hungria', 'Império Austro-Húngaro', 'Viena e Budapeste', 'Monarquia dual', '28 jul 1914'), s('Hungria', 'Reino da Hungria', 'Budapeste', 'Regência autoritária', '27 jun 1941', 'HUN'), s('Áustria', 'Parte da Alemanha desde 1938', 'Viena', 'Sob domínio alemão', 'Anexada em 12 mar 1938', 'AUT')),
  n('OTT', 'TUR', s('Império Otomano', 'Império Otomano', 'Constantinopla', 'Monarquia', '29 out 1914'), s('Turquia', 'República da Turquia', 'Ancara', 'República de partido único', '23 fev 1945', 'TUR')),
  n('BGR', 'BGR', s('Bulgária', 'Reino da Bulgária', 'Sófia', 'Monarquia', '14 out 1915'), s('Bulgária', 'Reino da Bulgária', 'Sófia', 'Monarquia autoritária', '1 mar 1941')),
  n('GBR', 'GBR', s('Reino Unido', 'Reino Unido da Grã-Bretanha e Irlanda', 'Londres', 'Monarquia parlamentar', '4 ago 1914'), s('Reino Unido', 'Reino Unido da Grã-Bretanha e Irlanda do Norte', 'Londres', 'Monarquia parlamentar', '3 set 1939')),
  n('FRA', 'FRA', s('França', 'República Francesa', 'Paris', 'República', '3 ago 1914'), s('França', 'República Francesa', 'Paris', 'República', '3 set 1939')),
  n('RUS', 'RUS', s('Império Russo', 'Império Russo', 'São Petersburgo', 'Monarquia', '1 ago 1914'), s('União Soviética', 'União das Repúblicas Socialistas Soviéticas', 'Moscou', 'Ditadura de partido único', '17 set 1939', 'SUN')),
  n('ITA', 'ITA', s('Itália', 'Reino da Itália', 'Roma', 'Monarquia parlamentar', '23 mai 1915'), s('Itália', 'Reino da Itália', 'Roma', 'Ditadura fascista', '10 jun 1940')),
  n('USA', 'USA', s('Estados Unidos', 'Estados Unidos da América', 'Washington', 'República', '6 abr 1917'), s('Estados Unidos', 'Estados Unidos da América', 'Washington', 'República', '8 dez 1941')),
  n('JPN', 'JPN', s('Japão', 'Império do Japão', 'Tóquio', 'Monarquia', '23 ago 1914'), s('Japão', 'Império do Japão', 'Tóquio', 'Monarquia militarista', '7 jul 1937')),
  n('SRB', 'SRB', s('Sérvia', 'Reino da Sérvia', 'Belgrado', 'Monarquia parlamentar', '28 jul 1914'), s('Iugoslávia', 'Reino da Iugoslávia', 'Belgrado', 'Monarquia', '6 abr 1941', 'YUG')),
  n('BEL', 'BEL', s('Bélgica', 'Reino da Bélgica', 'Bruxelas', 'Monarquia parlamentar', '4 ago 1914'), s('Bélgica', 'Reino da Bélgica', 'Bruxelas', 'Monarquia parlamentar', '10 mai 1940')),
  n('ROU', 'ROU', s('Romênia', 'Reino da Romênia', 'Bucareste', 'Monarquia', '27 ago 1916'), s('Romênia', 'Reino da Romênia', 'Bucareste', 'Monarquia autoritária', '22 jun 1941')),
  n('GRC', 'GRC', s('Grécia', 'Reino da Grécia', 'Atenas', 'Monarquia', '27 jun 1917'), s('Grécia', 'Reino da Grécia', 'Atenas', 'Monarquia autoritária', '28 out 1940')),
  n('PRT', 'PRT', s('Portugal', 'República Portuguesa', 'Lisboa', 'República', '9 mar 1916'), s('Portugal', 'República Portuguesa', 'Lisboa', 'Ditadura (Estado Novo)', 'Neutro até o fim')),
  n('BRA', 'BRA', s('Brasil', 'Estados Unidos do Brasil', 'Rio de Janeiro', 'República', '26 out 1917'), s('Brasil', 'Estados Unidos do Brasil', 'Rio de Janeiro', 'Ditadura (Estado Novo)', '22 ago 1942')),
  n('CAN', 'CAN', s('Canadá', 'Domínio do Canadá', 'Ottawa', 'Domínio britânico', '4 ago 1914'), s('Canadá', 'Domínio do Canadá', 'Ottawa', 'Domínio britânico', '10 set 1939')),
  n('AUS', 'AUS', s('Austrália', 'Comunidade da Austrália', 'Melbourne', 'Domínio britânico', '4 ago 1914'), s('Austrália', 'Comunidade da Austrália', 'Camberra', 'Domínio britânico', '3 set 1939')),
  n('CHN', 'CHN', s('China', 'República da China', 'Pequim', 'República', '14 ago 1917'), s('China', 'República da China', 'Chongqing', 'República de partido único', '7 jul 1937')),
  n('THA', 'THA', s('Sião', 'Reino do Sião', 'Bangcoc', 'Monarquia', '22 jul 1917'), s('Tailândia', 'Reino da Tailândia', 'Bangcoc', 'Governo militar sob monarquia', '25 jan 1942')),
  n('POL', 'POL', s('Polônia', 'Terras polonesas sob três impérios', 'Varsóvia', 'Sob domínio estrangeiro', 'Independente em 11 nov 1918'), s('Polônia', 'República da Polônia', 'Varsóvia', 'República autoritária', '1 set 1939')),
  n('FIN', 'FIN', s('Finlândia', 'Grão-Ducado da Finlândia', 'Helsinque', 'Sob o Império Russo', 'Independente em 6 dez 1917'), s('Finlândia', 'República da Finlândia', 'Helsinque', 'República', '30 nov 1939')),
  n('ALB', 'ALB', s('Albânia', 'Principado da Albânia', 'Durrës', 'Monarquia', 'Neutra, mas ocupada na guerra'), s('Albânia', 'Reino da Albânia', 'Tirana', 'Sob ocupação italiana', 'Invadida em 7 abr 1939')),
];

/** Caminhos da nação na Segunda Guerra: um só, ou os dois entre os quais o jogador escolhe na virada de era. */
export const secondWarPaths = (x: GreatWarNation): GreatWarStage[] => (x.choice ? [x.choice, x.stages[1]] : [x.stages[1]]);

export const greatWarByIso = (iso: string): GreatWarNation | undefined => GREAT_WAR_NATIONS.find((x) => x.iso === iso);
export const greatWarByKey = (epoch: 1 | 2, key: string): GreatWarNation | undefined => GREAT_WAR_NATIONS.find((x) => x.stages[epoch - 1]!.key === key || (epoch === 2 && x.choice?.key === key));
