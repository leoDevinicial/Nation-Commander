import { rankGrade, type RankAward, type RankDef, type RankPartKind, type RankRest, type RankSkip } from '../../../shared/rank.ts';
import { t } from '../../i18n/index.ts';

/** O que cada patente conta (mesmos textos das pranchas de `docs/patentes/`). `grade`: o que muda na insígnia de um grau ao outro. */
export const RANK_LORE: Record<string, { metal: string; line: string; from: string; grade?: string }> = {
  sentinela: {
    metal: 'Ferro bruto',
    line: 'Antes de haver uma nação, havia alguém de vigia.',
    from: 'Torre de guarda e o furo de bala do Primeiro Aço',
    grade: 'A luz da torre acende',
  },
  guardiao: {
    metal: 'Aço e ferro',
    line: 'O que chegou até aqui não passou.',
    from: 'Obstáculo antitanque sobre o escudo',
    grade: 'O cruzamento das vigas ganha uma chapa rebitada',
  },
  veterano: {
    metal: 'Aço riscado',
    line: 'Toda esteira deixa marca. Algumas ficam em quem avança.',
    from: 'T26 Pershing e elos de esteira',
    grade: 'Um elo partido é trocado por um novo, de latão',
  },
  baluarte: {
    metal: 'Aço em camadas',
    line: 'Muralha não é a que nunca foi atingida. É a que continua de pé.',
    from: 'Canhão de Costa de 16 polegadas e o mapa Montanhoso',
    grade: 'A muralha racha; no terceiro grau, é remendada',
  },
  capitao: {
    metal: 'Aço temperado',
    line: 'Alguém tem que ser o primeiro a romper a linha.',
    from: 'Renault FT-17, a lâmina e as divisas',
    grade: 'Mais uma divisa',
  },
  armisticio: {
    metal: 'Bronze de canhão',
    line: '11 de novembro de 1918, 11 horas. As armas se calam.',
    from: 'Zepelim, metralhadoras Vickers baixadas e as horas no aro',
    grade: 'A marca das 11 horas acende',
  },
  versalhes: {
    metal: 'Bronze e prata',
    line: '1919. A paz foi assinada. A rachadura ficou.',
    from: 'Obuseiro BL de 9,2 polegadas e o mapa Europa',
    grade: 'Mais um grampo segura as duas metades',
  },
  marechal: {
    metal: 'Prata escura',
    line: 'Terra, mar e ar sob uma só voz.',
    from: 'Encouraçado King George V, B-17 e dois canos de M777',
    grade: 'Cintas de ouro nos canos',
  },
  'uzaq-yollar': {
    metal: 'Latão lixado pela areia',
    line: 'Caminhos distantes. A guerra se ganha antes, na estrada.',
    from: 'Caminhão com o obuseiro M777 e o mapa Deserto',
    grade: 'O aro do sol entra em brasa',
  },
  'grao-mestre': {
    metal: 'Latão e aço negro',
    line: 'Ele não procura o norte. Ele o define.',
    from: 'Obuseiro D-30 visto de cima: o cano é a agulha',
    grade: 'As lanças de aço viram ouro',
  },
  vestfalia: {
    metal: 'Prata maciça',
    line: '1648. Duas espadas no chão e, entre elas, uma fronteira.',
    from: 'As duas metades da ponte e o mapa Rios e Pontes',
    grade: 'A pedra de ouro fecha a ponte',
  },
  soberano: {
    metal: 'Ouro velho',
    line: 'O peso de uma coroa é o que ela pode destruir.',
    from: 'Oito foguetes V-2 e as cinzas do que sobrou',
    grade: 'O fogo volta a arder nas fendas',
  },
  'nations-commander': {
    metal: 'Aço negro e ouro',
    line: 'Todas as forjas. Todas as guerras. Um só comando.',
    from: 'O planeta, o satélite do Programa Espacial e doze lâminas, uma por patente',
  },
};

/** Insígnia (560 px, ou 176 px com `small`). */
export const rankImage = (r: RankDef, small = false): string => `/patentes/${r.id}-${Math.max(1, r.grade)}${small ? '-p' : ''}.webp`;

/** Nome com o grau, já na língua da tela (vai em `title`, `alt` e `aria-label`). */
export const rankTitle = (r: RankDef): string => (r.grade ? `${t(r.name)} ${rankGrade(r)}` : r.name);

/** Por que uma partida não rendeu experiência. */
export const SKIP: Record<RankSkip, string> = {
  short: 'Esta não contou: partidas com menos de 5 minutos ficam de fora.',
  rival: 'Esta não contou: faltou um adversário com conta que jogasse de verdade.',
  idle: 'Esta não contou: quase não houve jogo da sua parte.',
  rest: 'A experiência de hoje já está completa. Esta foi só pelo prazer de jogar.',
};

/** De onde veio a experiência de uma partida. */
export const PART: Record<RankPartKind, string> = {
  presence: 'Presença',
  win: 'Vitória',
  draw: 'Empate',
  tournament: 'Torneio diário',
  rest: 'Quarta partida, metade',
};
export const ODDS: Record<NonNullable<RankAward['odds']>, string> = {
  harder: 'Vitória difícil',
  even: 'Vitória de igual para igual',
  easier: 'Vitória sobre quem tem menos experiência',
};

/** Como estão as partidas de agora. */
export const REST: Record<RankRest, string> = {
  full: 'A próxima partida conta por inteiro.',
  half: 'Já foram três partidas: a próxima conta pela metade.',
  rest: 'A experiência de hoje está completa. Dá para jogar à vontade; ela volta a contar depois de um descanso, e nada se perde.',
};
export const RESULT = {
  win: 'Vitória',
  loss: 'Derrota',
  draw: 'Empate',
} as const;

/** As regras, em poucas frases (as contas estão em `RANK_RULES`). */
export const RULES = [
  'Contam as partidas online entre jogadores com conta, com pelo menos 5 minutos. Contra a IA e no Sandbox, não.',
  'Ficar até o fim vale 40 de experiência, ganhando ou perdendo. Quem sai antes leva pelo tempo que ficou.',
  'Vencer soma 60 num duelo com alguém do seu nível, até 120 contra alguém muito mais forte e quase nada contra quem está começando.',
  'A patente nunca cai. Derrota, férias ou meses fora não tiram nada.',
  'A cada 18 horas, três partidas contam por inteiro e uma pela metade. Jogar o dia inteiro não põe ninguém na frente.',
  'O único bônus é o torneio diário: metade a mais, e ele sempre conta.',
  'É só prestígio: não dá vantagem na partida, não se compra e não tem sorteio.',
];

/** Distância entre a patente do jogador e a da sala. */
export const FIT = {
  near: 'Do seu nível',
  above: 'Mais experientes',
  below: 'Começando agora',
} as const;
