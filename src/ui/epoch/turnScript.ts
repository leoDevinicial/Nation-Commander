import type { Quad } from './historia.ts';

/**
 * Roteiro da passagem de 1914 a 1939 no mapa-múndi: cada fronteira, capital e bandeira muda no ano em que mudou de
 * verdade. Só fatos, em tom neutro e nas quatro línguas (fora dos dicionários, como o resto do estudo de história).
 * `show`: peças do mapa de 1939 que aparecem no passo; `clear`: impérios de 1914 cujo resto fica em cinza (a Boêmia, por
 * exemplo, não é de nenhum país do jogo entre 1918 e 1939). O que sobra muda no último passo.
 */
export interface TurnStep {
  year: number;
  /** Enquadramento: centro (lon, lat) e altura em unidades do mapa; null = o mundo inteiro. */
  at: readonly [number, number, number] | null;
  seconds: number;
  title: Quad;
  text: Quad;
  show?: readonly string[];
  clear?: readonly string[];
  /** Peças que aparecem sem nome (ainda não se chamavam assim) e as que ganham o nome neste passo. */
  unnamed?: readonly string[];
  named?: readonly string[];
  /** Países que trocam de nome sem que a fronteira mude neste passo. */
  renamed?: readonly string[];
  /** Capitais marcadas no mapa durante o passo. */
  pins?: readonly Place[];
  /** Capital que mudou e, se houve, a cidade no meio do caminho. */
  capital?: { from: Place; to: Place; via?: readonly [number, number] };
  /** Bandeiras: a de 1914 e a(s) da Segunda, com o nome de cada país. */
  flag?: { from: FlagOf; to: readonly FlagOf[] };
}
/** Desenho da bandeira (`EpochFlag`) e nome do país. */
type FlagOf = readonly [id: string, name: string];
type Place = readonly [name: string, lon: number, lat: number];

export const TURN_STEPS: readonly TurnStep[] = [
  {
    year: 1914,
    at: [20, 47, 0.8],
    seconds: 3.4,
    title: ['Julho de 1914', 'July 1914', 'Julio de 1914', 'Juillet 1914'],
    text: [
      'O mundo no começo da Primeira Guerra.',
      'The world at the start of the First World War.',
      'El mundo al comienzo de la Primera Guerra.',
      'Le monde au début de la Première Guerre.',
    ],
  },
  {
    year: 1918,
    at: [17, 47, 0.52],
    seconds: 5.2,
    title: ['A Áustria-Hungria deixa de existir', 'Austria-Hungary ceases to exist', 'Austria-Hungría deja de existir', 'L’Autriche-Hongrie cesse d’exister'],
    text: [
      'Derrotado, o império se divide. Áustria e Hungria passam a ser dois países, e o sul se une à Sérvia num só reino.',
      'Defeated, the empire breaks up. Austria and Hungary become two countries, and the south joins Serbia in a single kingdom.',
      'Derrotado, el imperio se divide. Austria y Hungría pasan a ser dos países, y el sur se une a Serbia en un solo reino.',
      'Vaincu, l’empire se divise. L’Autriche et la Hongrie deviennent deux pays, et le sud s’unit à la Serbie en un seul royaume.',
    ],
    clear: ['AUH', 'SRB', 'MNE'],
    unnamed: ['YUG'],
    renamed: ['DEU'],
    pins: [
      ['Viena', 16.37, 48.21],
      ['Budapeste', 19.04, 47.5],
    ],
    show: ['AUT', 'HUN', 'YUG', 'POL', 'ROU', 'ITA', 'FRA', 'BEL', 'EST', 'LVA', '_LIT', 'FIN', 'BGR', 'GRC', 'TZA', 'RWA', 'BDI', 'NAM', 'CMR', 'TGO'],
    flag: {
      from: ['AUH', 'Áustria-Hungria'],
      to: [
        ['AUT', 'Áustria'],
        ['AUH', 'Hungria'],
      ],
    },
  },
  {
    year: 1922,
    at: [60, 53, 1.02],
    seconds: 4.6,
    title: [
      'O Império Russo dá lugar à União Soviética',
      'The Russian Empire gives way to the Soviet Union',
      'El Imperio ruso da paso a la Unión Soviética',
      'L’Empire russe laisse place à l’Union soviétique',
    ],
    text: [
      'A monarquia caiu em 1917. Moscou é a capital desde 1918.',
      'The monarchy fell in 1917. Moscow has been the capital since 1918.',
      'La monarquía cayó en 1917. Moscú es la capital desde 1918.',
      'La monarchie est tombée en 1917. Moscou est la capitale depuis 1918.',
    ],
    clear: ['RUS'],
    show: ['SUN', '_TUV', 'IRL', 'EGY'],
    capital: { from: ['Petrogrado', 30.31, 59.94], to: ['Moscou', 37.62, 55.75] },
    flag: { from: ['RUS', 'Império Russo'], to: [['RUS', 'União Soviética']] },
  },
  {
    year: 1923,
    at: [36, 37.5, 0.62],
    seconds: 4.8,
    title: ['O Império Otomano dá lugar à Turquia', 'The Ottoman Empire gives way to Turkey', 'El Imperio otomano da paso a Turquía', 'L’Empire ottoman laisse place à la Turquie'],
    text: [
      'A república nasce em outubro, com a capital em Ancara. França e Reino Unido administram Síria, Líbano, Palestina e Iraque.',
      'The republic is born in October, with its capital in Ankara. France and the United Kingdom administer Syria, Lebanon, Palestine and Iraq.',
      'La república nace en octubre, con la capital en Ankara. Francia y el Reino Unido administran Siria, Líbano, Palestina e Irak.',
      'La république naît en octobre, avec Ankara pour capitale. La France et le Royaume-Uni administrent la Syrie, le Liban, la Palestine et l’Irak.',
    ],
    clear: ['OTT'],
    show: ['TUR', 'SYR', 'LBN', 'ISR', 'JOR', 'PSX', 'IRQ', 'SAU', 'YEM', 'KWT'],
    capital: { from: ['Constantinopla', 28.98, 41.01], to: ['Ancara', 32.86, 39.93] },
    flag: { from: ['OTT', 'Império Otomano'], to: [['OTT', 'Turquia']] },
  },
  {
    year: 1929,
    at: [19, 44, 0.38],
    seconds: 4.2,
    title: ['Nasce o nome Iugoslávia', 'The name Yugoslavia is born', 'Nace el nombre de Yugoslavia', 'Naissance du nom de Yougoslavie'],
    text: [
      'É como passa a se chamar o reino criado em 1918. Belgrado segue como capital.',
      'It is the new name of the kingdom created in 1918. Belgrade remains the capital.',
      'Así pasa a llamarse el reino creado en 1918. Belgrado sigue siendo la capital.',
      'C’est le nouveau nom du royaume créé en 1918. Belgrade reste la capitale.',
    ],
    named: ['YUG'],
    pins: [['Belgrado', 20.46, 44.81]],
    flag: { from: ['SRB', 'Sérvia'], to: [['SRB', 'Iugoslávia']] },
  },
  {
    year: 1937,
    at: [111, 32, 0.72],
    seconds: 5,
    title: [
      'A capital da China recua para Chongqing',
      'China’s capital withdraws to Chongqing',
      'La capital de China se repliega a Chongqing',
      'La capitale chinoise se replie à Chongqing',
    ],
    text: [
      'Em 1928, ela tinha saído de Pequim para Nanquim. Com a invasão japonesa, o governo vai para o interior.',
      'In 1928 it had moved from Beijing to Nanjing. With the Japanese invasion, the government goes inland.',
      'En 1928 había pasado de Pekín a Nankín. Con la invasión japonesa, el gobierno va al interior.',
      'En 1928, elle était passée de Pékin à Nankin. Avec l’invasion japonaise, le gouvernement gagne l’intérieur.',
    ],
    show: ['_MCK', 'CHN'],
    renamed: ['IRN'],
    capital: { from: ['Pequim', 116.41, 39.9], via: [118.8, 32.06], to: ['Chongqing', 106.55, 29.56] },
    flag: { from: ['CHN', 'China'], to: [['CHN', 'China']] },
  },
  {
    year: 1939,
    at: [103, 14, 0.52],
    seconds: 4,
    title: ['O Sião passa a se chamar Tailândia', 'Siam is renamed Thailand', 'Siam pasa a llamarse Tailandia', 'Le Siam devient la Thaïlande'],
    text: [
      'A mudança é de junho, pouco mais de dois meses antes da nova guerra.',
      'The change comes in June, just over two months before the new war.',
      'El cambio es de junio, poco más de dos meses antes de la nueva guerra.',
      'Le changement date de juin, un peu plus de deux mois avant la nouvelle guerre.',
    ],
    show: ['THA'],
    pins: [['Bangkok', 100.5, 13.75]],
    flag: { from: ['THA', 'Sião'], to: [['THA', 'Tailândia']] },
  },
  {
    year: 1939,
    at: null,
    seconds: 5,
    title: ['1º de setembro de 1939', 'September 1, 1939', '1 de septiembre de 1939', '1er septembre 1939'],
    text: [
      'A Alemanha invade a Polônia. Dois dias depois, Reino Unido e França declaram guerra.',
      'Germany invades Poland. Two days later, the United Kingdom and France declare war.',
      'Alemania invade Polonia. Dos días después, el Reino Unido y Francia declaran la guerra.',
      'L’Allemagne envahit la Pologne. Deux jours plus tard, le Royaume-Uni et la France déclarent la guerre.',
    ],
  },
];

export const TURN_LABELS = {
  yours: ['Sua nação em 1939', 'Your nation in 1939', 'Tu nación en 1939', 'Votre nation en 1939'],
  wasCapital: ['Capital em 1914', 'Capital in 1914', 'Capital en 1914', 'Capitale en 1914'],
  wasFlag: ['Bandeira em 1914', 'Flag in 1914', 'Bandera en 1914', 'Drapeau en 1914'],
  capital: ['Capital', 'Capital', 'Capital', 'Capitale'],
  skip: ['Pular', 'Skip', 'Saltar', 'Passer'],
  hold: ['segure', 'hold', 'mantén pulsado', 'maintenir'],
  go: ['Ver o mundo de 1939', 'See the world of 1939', 'Ver el mundo de 1939', 'Voir le monde de 1939'],
  replay: ['Rever de 1914 a 1939', 'Replay 1914 to 1939', 'Volver a ver de 1914 a 1939', 'Revoir de 1914 à 1939'],
  ask: ['Qual país você vai comandar?', 'Which country will you command?', '¿Qué país vas a comandar?', 'Quel pays allez-vous diriger ?'],
  why: [
    'A Áustria-Hungria se dividiu em 1918. Seu exército, seu território e suas cidades continuam com você; mudam o nome, a capital e a bandeira.',
    'Austria-Hungary broke up in 1918. Your army, territory and cities stay with you; the name, capital and flag change.',
    'Austria-Hungría se dividió en 1918. Tu ejército, tu territorio y tus ciudades siguen contigo; cambian el nombre, la capital y la bandera.',
    'L’Autriche-Hongrie s’est divisée en 1918. Votre armée, votre territoire et vos villes restent à vous ; le nom, la capitale et le drapeau changent.',
  ],
  pickAUT: ['Comandar a Áustria', 'Command Austria', 'Comandar Austria', 'Diriger l’Autriche'],
  pickHUN: ['Comandar a Hungria', 'Command Hungary', 'Comandar Hungría', 'Diriger la Hongrie'],
  left: [
    'Sem resposta, você segue com a Hungria em',
    'With no answer, you continue as Hungary in',
    'Sin respuesta, sigues con Hungría en',
    'Sans réponse, vous continuez avec la Hongrie dans',
  ],
  wait: [
    'Outro comandante está escolhendo o país dele.',
    'Another commander is choosing their country.',
    'Otro comandante está eligiendo su país.',
    'Un autre commandant choisit son pays.',
  ],
} as const satisfies Record<string, Quad>;

/** A virada dentro da partida: aviso do armistício, cessar-fogo e volta da guerra em 1939 (`EpochCountdown.tsx`). */
export const CLOCK_LABELS = {
  armistice: ['Armistício em', 'Armistice in', 'Armisticio en', 'Armistice dans'],
  why: [
    'A guerra está no fim. Em 11 de novembro de 1918 o fogo cessa para todos, e a partida segue em 1939. Tudo o que você construiu continua seu.',
    'The war is nearing its end. On November 11, 1918 all sides cease fire, and the match moves on to 1939. Everything you built stays yours.',
    'La guerra llega a su fin. El 11 de noviembre de 1918 cesa el fuego para todos y la partida sigue en 1939. Todo lo que construiste sigue siendo tuyo.',
    'La guerre touche à sa fin. Le 11 novembre 1918, tous cessent le feu et la partie continue en 1939. Tout ce que vous avez construit reste à vous.',
  ],
  day: ['11 de novembro de 1918, 11 horas', 'November 11, 1918, 11 a.m.', '11 de noviembre de 1918, 11 horas', '11 novembre 1918, 11 heures'],
  cease: ['Cessa o fogo em todas as frentes', 'The guns fall silent on every front', 'Cesa el fuego en todos los frentes', 'Le feu cesse sur tous les fronts'],
  resume: ['A guerra recomeça em', 'War resumes in', 'La guerra vuelve en', 'La guerre reprend dans'],
  truce: [
    'Trégua: ninguém atira nem entra em terra inimiga. Ordens de ataque ficam guardadas até lá.',
    'Truce: no one fires or enters enemy land. Attack orders are held until then.',
    'Tregua: nadie dispara ni entra en tierra enemiga. Las órdenes de ataque quedan guardadas hasta entonces.',
    'Trêve : personne ne tire ni n’entre en terre ennemie. Les ordres d’attaque sont gardés jusque-là.',
  ],
  back: ['A guerra recomeçou', 'War has resumed', 'La guerra ha vuelto', 'La guerre a repris'],
  title: ['O que chegou com 1939', 'What 1939 brings', 'Lo que trae 1939', 'Ce qu’apporte 1939'],
  changed: [
    'Seu exército, sua marinha e sua aviação já usam o equipamento de 1939. Prédios foram reconstruídos e tropas, recompostas.',
    'Your army, navy and air force now use 1939 equipment. Buildings have been rebuilt and troops brought back to full strength.',
    'Tu ejército, tu marina y tu aviación ya usan el equipo de 1939. Los edificios se reconstruyeron y las tropas se recompusieron.',
    'Votre armée, votre marine et votre aviation utilisent le matériel de 1939. Les bâtiments ont été reconstruits et les troupes recomplétées.',
  ],
  ready: ['Já pode treinar na Base Militar', 'Ready to train at the Military Base', 'Ya se puede entrenar en la Base Militar', 'Disponible à la Base militaire'],
  military: ['Pesquise no Centro de Pesquisa:', 'Research at the Research Center:', 'Investiga en el Centro de Investigación:', 'À rechercher au Centre de recherche :'],
  national: ['Pesquise no painel da Nação:', 'Research in the Nation panel:', 'Investiga en el panel de la Nación:', 'À rechercher dans le panneau Nation :'],
  project: ['Grande Projeto: um por nação', 'Great Project: one per nation', 'Gran Proyecto: uno por nación', 'Grand Projet : un par nation'],
  close: ['Fechar', 'Close', 'Cerrar', 'Fermer'],
} as const satisfies Record<string, Quad>;
