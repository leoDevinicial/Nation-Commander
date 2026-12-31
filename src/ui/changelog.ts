/** Novidades de cada versão, mostradas na área Comunidade e Feedback do menu (mais recente primeiro). */
export const CHANGELOG: { version: string; date: string; title?: string; items: string[] }[] = [
  {
    version: '3.11.0',
    date: '31/12/2026',
    title: 'A sala de operações',
    items: [
      "O menu agora é um lugar: a sala de operações à noite, com o planeta pairando sobre a mesa de situação. As partidas viraram uma lista de ordens, com a principal acesa.",
      "Interface da partida refeita: chapa de equipamento cinza-oliva, teclas de aço e letra cor de osso no lugar do azul-marinho com dourado. A barra de cima e o painel de comando encostam na borda e sobra mais mapa.",
      "Laranja agora quer dizer só aviso e vermelho só perigo; a cor da sua nação aparece limpa. A Grande Guerra segue com a interface própria.",
    ],
  },
  {
    version: '3.10.4',
    date: '30/12/2026',
    title: 'A imagem volta com você',
    items: [
      "Celular: ao sair do jogo e voltar, a imagem do mapa não fica mais caindo e voltando em segundo plano, e a qualidade não baixa mais sozinha por causa disso.",
      "Quando a imagem precisa ser refeita, o mapa volta com a mesma luz. Antes, ficava mais escuro até o fim da partida.",
      "Se a placa de vídeo reiniciar e o navegador recusar o 3D, o jogo tenta de novo sozinho e volta à mesma partida.",
    ],
  },
  {
    version: '3.10.3',
    date: '29/12/2026',
    title: 'Boca e voz no mesmo tempo',
    items: [
      "Boca e voz juntas na abertura: no celular, a boca travava e pulava cerca de dez vezes por segundo. Agora ela acompanha a voz de forma contínua, e a abertura do queixo segue mais de perto cada sílaba gravada.",
    ],
  },
  {
    version: '3.10.2',
    date: '29/12/2026',
    title: 'Rostos no celular',
    items: [
      "Abertura no celular: com internet mais lenta, o General, o Cabo Wùfēi e o Sargento Alarcón não apareciam, só o mapa e a voz. Agora o jogo começa a baixá-los mais cedo e espera por eles.",
      "Quem já joga também conhece a abertura: ela passa uma vez, na próxima Batalha Rápida. Se pular, você vai direto para a batalha.",
    ],
  },
  {
    version: '3.10.1',
    date: '29/12/2026',
    title: 'Passagem limpa',
    items: [
      "Abertura: a câmera agora desliza e tira o Cabo Wùfēi e o Sargento Alarcón de cena antes de o mapa aparecer. O rosto não fica mais transparente por cima das tropas.",
    ],
  },
  {
    version: '3.10.0',
    date: '29/12/2026',
    title: 'Três vozes, três rostos',
    items: [
      "A abertura agora tem gente: o General Henderson recebe você no estado-maior, a Central de rádio avisa da guerra pela voz do Cabo Wùfēi e o Sargento Alarcón responde da linha de frente.",
      "Cada um tem o próprio rosto, a própria voz e o próprio jeito, com a boca acompanhando a fala. Durante as primeiras ordens, quem fala aparece num retrato ao lado do cartão.",
      "Sem cortes entre as cenas e o mapa: a câmera passa pelo ombro do General e entra no mapa da parede, que vira a sua nação.",
    ],
  },
  {
    version: '3.9.0',
    date: '29/12/2026',
    title: 'Primeiro comando',
    items: [
      "Quem entra pela primeira vez já começa no campo: uma cena curta mostra a sua capital, o inimigo a caminho e as suas tropas, com a voz do narrador.",
      "Em cerca de um minuto e meio, três ordens guiadas ensinam a atacar, a mover o mapa e a chamar reforços. Depois é escolher: continuar a batalha, aprender a construir ou ir para o menu.",
      "Dá para pular segurando o botão no alto da tela. Para ver de novo: Configurações, Rever a abertura do jogo.",
    ],
  },
  {
    version: '3.8.3',
    date: '29/12/2026',
    items: [
      "Quem está chegando agora encontra a Batalha Rápida como botão principal do menu.",
      "A primeira partida contra a IA começa no Fácil e mostra três objetivos, um de cada vez, com o lugar certo marcado no mapa.",
    ],
  },
  {
    version: '3.8.2',
    date: '28/12/2026',
    items: [
      "As ruínas dos prédios destruídos somem mais cedo: ficam cerca de um minuto e meio no mapa, em vez de dois e meio, e afundam aos poucos.",
    ],
  },
  {
    version: '3.8.1',
    date: '28/12/2026',
    items: [
      "Produzir um zepelim não congela mais o jogo: a imagem dele já fica pronta na entrada da partida.",
      "Escolher um prédio para construir e ver a obra aparecer pela primeira vez também não trava mais.",
    ],
  },
  {
    version: '3.8.0',
    date: '28/12/2026',
    title: 'PC Update',
    items: [
      "No computador, peças diferentes de tropas, veículos e prédios agora são desenhadas juntas: numa batalha grande, a placa de vídeo recebe cerca de um terço dos comandos de antes.",
      "O jogo usa menos processador em cada quadro, principalmente em partidas longas e cheias. Imagem, resolução, efeitos e física são os mesmos.",
      "Sombras e luzes de explosões e incêndios também ficaram mais leves para o computador, sem mudar o que aparece na tela.",
      "Menos engasgos na entrada da partida e quando a barra de recursos se atualiza.",
      "No celular, as imagens dos botões são preparadas à parte, para o jogo não travar no começo da partida.",
    ],
  },
  {
    version: '3.7.0',
    date: '28/12/2026',
    title: 'Mobile Update',
    items: [
      "O mapa agora fica preso no seu dedo: arrastar, aproximar e girar acontecem exatamente onde você toca. Solte em movimento e ele desliza até parar; um toque segura na hora.",
      "Ordem num toque só: com tropas selecionadas, toque no chão para mover e no inimigo para atacar, sem esperar o toque longo, que continua valendo. Dá para desligar nas Configurações.",
      "Seleção sem abrir menu: segure e arraste para marcar uma área. O novo botão ✕ solta a seleção.",
      "A planta de uma obra anda com o dedo e leva o mapa junto na beira da tela; toque nela para construir. Estradas se desenham arrastando.",
      "Com o celular em pé, o painel de ordens ocupa a largura toda, com abas maiores. A roda de ferramentas abre ao encostar: escorregue até a opção e solte.",
      "Os botões respondem no instante do toque e o aparelho vibra de leve para confirmar (dá para desligar nas Configurações).",
      "Ficou mais fácil acertar as tropas com o dedo: um toque ao lado delas já seleciona, ou manda atacar o inimigo.",
      "Ritmo mais constante: em telas rápidas que o celular não acompanha, os quadros saem em intervalos iguais em vez de aos trancos. A imagem e a resolução são as mesmas.",
      "Menos paradas na entrada e durante a partida, a tela não apaga mais no meio do jogo e puxar um painel para baixo não recarrega a página.",
    ],
  },
  {
    version: '3.6.3',
    date: '28/12/2026',
    title: 'Entrada leve no celular',
    items: [
      "No celular, Alto, Ultra e Ultra+ agora abrem com os ajustes de vídeo leves e sobem aos poucos, em vez de abrir pesados e travar nos primeiros segundos.",
      "No celular, a qualidade só sobe se o jogo continuar no mesmo ritmo, e o ajuste automático reage mais rápido quando a partida fica muito lenta.",
    ],
  },
  {
    version: '3.6.2',
    date: '28/12/2026',
    title: 'Celular leve de novo',
    items: [
      "No celular, a partida voltou a abrir leve: a 3.6.1 tinha esquecido o ajuste que o jogo aprendeu em cada aparelho e recomeçava na qualidade cheia.",
      "Nas qualidades altas, a primeira partida no celular começa em resolução mais leve e sobe só com folga.",
    ],
  },
  {
    version: '3.6.1',
    date: '28/12/2026',
    title: 'Mais nitidez no celular',
    items: [
      "No celular, a imagem ficou bem mais nítida: bordas suavizadas e até o dobro da resolução, com prédios, tropas e estradas definidos em vez de pixelados.",
      "A nitidez sobe sozinha nos primeiros segundos e só fica se o jogo continuar fluido. Se uma batalha pesar, ela cede e volta depois.",
      "O ajuste automático de resolução não pisca mais a tela ao trocar de nível.",
    ],
  },
  {
    version: '3.6.0',
    date: '28/12/2026',
    title: 'Petróleo no mar',
    items: [
      "Diamante e jade viraram recursos estratégicos: cada mina rende por dia mais que um poço de petróleo, mesmo sem vender nada e mesmo com o cofre cheio. Exportar no Terminal Comercial é um ganho a mais.",
      "Quem destrói uma mina de diamante ou uma pedreira de jade leva metade das pedras guardadas pelo dono.",
      "Petróleo no mar: campos marcados por uma mancha de óleo e uma boia nos mapas Oceano Central, Arquipélago e Europa. Com um Porto e um navio por perto, monte a Plataforma de Petróleo, que rende 50% mais que um poço. Navios, aviões e mísseis podem derrubá-la, e o campo fica livre de novo.",
      "Com a pesquisa Refino de petróleo, a Termelétrica a Carvão pode ser melhorada para queimar o Combustível da Refinaria: gera 60 de energia no lugar de 24, com manutenção maior. Sem Combustível, ela volta ao carvão sozinha.",
      "A IA também entra na disputa: abre minas de gemas, ergue plataformas e manda navios contra as suas.",
    ],
  },
  {
    version: '3.5.6',
    date: '28/12/2026',
    items: [
      "O jogo ficou mais fluido em todas as qualidades: a imagem é a mesma, mas o processador trabalha menos em cada quadro.",
      "Batalhas grandes pesam menos: tropas, prédios e árvores iguais são desenhados em sequência, sem refazer as mesmas contas mil vezes por quadro.",
      "Menos pausas curtas: o jogo joga fora menos memória a cada quadro.",
    ],
  },
  {
    version: '3.5.5',
    date: '28/12/2026',
    items: [
      "A IA do Fácil e do Normal ficou mais justa: o exército dela tem limite, as ofensivas crescem aos poucos e duas IAs não caem juntas sobre o mesmo país.",
      "No começo, a IA faz incursões: derruba algumas construções e volta para casa. Só tenta tomar capitais depois dos 32 minutos no Normal e dos 35 no Fácil.",
      "O Fácil voltou a ser o mais fácil: antes, a IA dele juntava mais tropas que a do Normal. Difícil e Brutal não mudaram.",
    ],
  },
  {
    version: '3.5.4',
    date: '28/12/2026',
    items: [
      "Great Wars e jogo normal: as tropas inimigas aparecem em todo o seu território. Antes, longe das construções, elas atacavam sem ser vistas.",
      "Great Wars: o blindado da Primeira Guerra bate menos e sofre mais com tiros de infantaria: três soldados já o derrubam.",
      "A Refinaria pronta pode virar usina: escolha “Gerar energia” no painel dela e ela queima óleo para gerar até 30 de energia.",
      "O aviso de armazém cheio não se repete mais a cada gasto: aparece no máximo uma vez a cada 3 minutos.",
      "Com o ferro cheio, a mina continua tirando carvão: a usina não apaga mais por causa do armazém.",
      "A IA não fica mais parada sem dinheiro e com o armazém cheio: ela vende o que sobra, ajusta o imposto e segura o recrutamento. E uma ofensiva que não avança volta para casa.",
      "Levou tropas a um país em paz? Um cartão avisa que não há guerra, mostra quanto custa declarar e abre a confirmação.",
      "O aviso de armazém cheio e o extrato do caixa agora dizem quanto dinheiro você está deixando de ganhar por dia.",
      "Quem já foi derrotado encontra no menu a opção de sair, no lugar de um botão de rendição que não respondia.",
      "Android: a placa de vídeo grava um pouco menos de dados na memória a cada quadro, com a mesma imagem.",
    ],
  },
  {
    version: '3.5.3',
    date: '28/12/2026',
    items: ["A partida só aparece quando está pronta: o congelamento da entrada e as travadas dos primeiros segundos agora terminam atrás da tela de carregamento."],
  },
  {
    version: '3.5.2',
    date: '28/12/2026',
    items: [
      "Fim das travadas ao selecionar a primeira tropa e ao receber o primeiro avião: tudo fica pronto no carregamento.",
      "Great Wars: o Zepelim ficou 25% maior no céu.",
      "Montanhas novas: as pedras soltas em volta saíram e a rocha ganhou textura mais realista, com camadas, fendas e o minério em veios de ferrugem.",
      "Neve refeita: no chão ela assenta em placas brancas e limpas, e os flocos planam com o vento e giram de perto.",
      "Bombardeiros e Zepelim soltam as bombas do próprio compartimento, uma a uma, com as portas abertas durante toda a passagem.",
      "Great Wars: em 1939, o Lança-Foguetes e as Forças Especiais voltaram a ficar liberados na produção.",
      "Great Wars: o tanque Renault anda com a escotilha e a porta da torre fechadas, e os destroços do Zepelim somem mais cedo.",
    ],
  },
  {
    version: '3.5.1',
    date: '27/12/2026',
    items: ["Com tropas ou um prédio selecionado, o painel pesa menos no processador: ele só se refaz quando algo muda."],
  },
  {
    version: '3.5.0',
    date: '27/12/2026',
    title: 'Batalha Rápida',
    items: [
      "Batalha Rápida: uma batalha curta com a base e as tropas já prontas. Segure quatro ondas, contra-ataque e derrube o Centro de Comando inimigo, em menos de 10 minutos. Está no menu e não conta para patente nem ranking.",
      "Em inglês, espanhol e francês, os nomes das tropas selecionadas agora aparecem traduzidos no painel.",
    ],
  },
  {
    version: '3.4.1',
    date: '27/12/2026',
    items: ["No celular deitado, a placa de vida das tropas ficou menor e sobra mais mapa."],
  },
  {
    version: '3.4.0',
    date: '27/12/2026',
    title: 'Diário da Partida',
    items: [
      "Jornal da partida: 1 a 2 minutos depois, uma manchete curta conta o que cada país fez, sem dizer onde nem quantos. Clique para ler as anteriores, ou desligue nas Configurações.",
      "Edição do fim: quando a partida acaba, a primeira página conta a história toda, com a foto do campo e os segredos de cada lado. Dá para salvar como imagem.",
      "Tropas com história: a unidade que faz algo raro ganha nome, uma flâmula e o registro do que viveu. É memória, sem vantagem. Nas Great Wars, um toque mostra também a história real do veículo.",
      "O mundo reage: ruas se esvaziam perto do combate, as janelas se apagam com o inimigo na porta, falta de comida vira fila, o chão guarda as marcas da batalha e a vitória tem festa.",
      "Great Wars: a placa de vida ganhou o instrumento de cada época. Veículos e navios mostram a vida num velocímetro antigo, com ponteiro e hodômetro; as tropas a pé, num tubo de vidro em 1914 e em lâmpadas em 1939.",
    ],
  },
  {
    version: '3.3.2',
    date: '27/12/2026',
    items: [
      "Cidades cheias e batalhas grandes pesam um pouco menos no processador, com a mesma imagem.",
      "Câmera mais macia no teclado e na borda da tela: ela arranca e para sem tranco, na mesma velocidade.",
      "Ao dar uma ordem às tropas, o anel de seleção pulsa na hora, sem esperar o servidor.",
    ],
  },
  {
    version: '3.3.1',
    date: '27/12/2026',
    items: [
      "Se você largar uma das primeiras partidas no meio, o menu pergunta uma única vez o motivo. É um toque só, e dá para fechar sem responder.",
      "Partidas gastam bem menos internet: cerca de um terço a menos nas grandes batalhas e quase metade no dia a dia da partida. Ajuda mais em celular e conexão fraca.",
      "Menos travadas: erguer e reformar prédios, abrir o globo da diplomacia e plantar lavouras não concentram mais o trabalho num instante só. Os gráficos são os mesmos.",
      "Resposta mais rápida: painéis e som aparecem no instante em que você seleciona ou dá a ordem, a obra pedida fica marcada no lugar na mesma hora e o zoom da roda do mouse desliza em vez de pular.",
    ],
  },
  {
    version: '3.3.0',
    date: '27/12/2026',
    title: 'Música do menu',
    items: [
      "Música própria no menu, composta para o Nations Commander: piano, violoncelo e uma percussão lenta que bate as iniciais N C em código Morse.",
      "Botão no alto do menu para ligar e desligar a música. O volume é o mesmo da música nas Configurações.",
    ],
  },
  {
    version: '3.2.1',
    date: '27/12/2026',
    items: [
      "Celular: correção dos estalos no som, nas músicas e no filme das Great Wars.",
    ],
  },
  {
    version: '3.2.0',
    date: '27/12/2026',
    title: 'Patentes',
    items: [
      "26 patentes, de Sentinela I a Nations Commander, cada uma com a própria insígnia. A sua fica no menu, ao lado do Multijogador.",
      "As patentes sobem nas partidas online entre jogadores com conta: ficar até o fim já conta, e vencer alguém mais forte conta mais. A patente nunca cai, e as partidas antigas também contaram.",
      "Feitas para jogar com calma: depois de quatro partidas em 18 horas a experiência descansa. É só prestígio, sem vantagem na partida, e dá para esconder nas Configurações.",
      "Lista de salas: as do seu nível aparecem primeiro. Todas continuam abertas a todos.",
      "Ranking da temporada: os três primeiros do mês agora são Campeão, Vice-campeão e Terceiro da Temporada, para não confundir com a patente Marechal.",
      "Configurações: a opção \"Partida contra a IA no seu aparelho\" agora fica guardada.",
    ],
  },
  {
    version: '3.1.2',
    date: '26/12/2026',
    items: [
      "Fim do congelamento ao produzir o primeiro veículo da partida, em todas as qualidades gráficas.",
      "Vozes: ao concluir um Grande Projeto, o rádio da obra não fala mais por cima do aviso.",
    ],
  },
  {
    version: '3.1.1',
    date: '26/12/2026',
    items: [
      "Great Wars: o zepelim agora voa com o dobro do tamanho original.",
      "A abertura do jogo ficou mais fluida: tudo é preparado antes de ela começar e ela acompanha a taxa de atualização da sua tela.",
    ],
  },
  {
    version: '3.1.0',
    date: '26/12/2026',
    items: [
      "Great Wars: o zepelim ficou quase duas vezes maior no céu, com sombra à altura. Ele sai do hangar na medida da porta e cresce enquanto sobe.",
      "Great Wars: caminhões abertos, o Renault FT-17 e as lanchas agora têm quem os conduza. As mãos giram o volante, trocam a marcha e puxam as alavancas, e o corpo acompanha as curvas e os solavancos.",
      "Great Wars: veículos de terra 30% maiores, com o mesmo desenho, e três soldados com Panzerschreck na infantaria antitanque de 1939.",
      "Great Wars: avisos falados com voz de rádio da época nos quatro idiomas: tropas, obras, ataques, o zepelim, os foguetes V-2, o armistício e a volta da guerra.",
      "Mapa da Europa: a terra e o mar agora continuam além da borda, com a mesma cor, sem o corte reto nos cantos. O mapa-múndi das duas guerras também ficou fluido ao arrastar e aproximar.",
      "Prédios de frente para a estrada, em todos os modos, e desenho do jogo mais leve, com a mesma imagem.",
      "Quedas de conexão: quem volta em até 10 minutos entra direto na partida, sem passar pelo menu.",
    ],
  },
  {
    version: '3.0.3',
    date: '26/12/2026',
    items: [
      "Abertura nova: uma mesa de radar em 3D, com som, em que o feixe ergue o relevo, acende aviões e navios e escreve o nome do jogo. O botão Pular continua no canto da tela.",
      "Planeta do menu refeito como mapa de radar, em grafite e latão, com litoral, fronteiras e relevo reais. A mesa da abertura se fecha nele sem corte, e o feixe continua girando e acendendo as capitais.",
    ],
  },
  {
    version: '3.0.2',
    date: '26/12/2026',
    items: [
      "Filme da virada de 1914 para 1939: a passagem do B-17 filmado para o avião do jogo ficou contínua, do nariz à cauda, sem cortes nem triângulos na tela, com a luz mudando aos poucos e as hélices girando.",
      "Da segunda vez em diante, dá para pular o filme da virada: segure o botão em forma de película, ou Esc, até a contagem 3, 2, 1 terminar.",
    ],
  },
  {
    version: '3.0.1',
    date: '26/12/2026',
    items: [
      "Great Wars no Sandbox: escolha Época → Grande Guerra (1914) na sala e teste tudo sem esperar. O botão “Ir para 1939”, nas ferramentas do Sandbox, passa para a Segunda Guerra na hora.",
    ],
  },
  {
    version: '3.0.0',
    date: '26/12/2026',
    title: 'Great Wars',
    items: [
      "Great Wars: um modo de jogo inteiro sobre as duas guerras mundiais. Crie uma partida, escolha Época → Grande Guerra (1914) na sala e comece na Primeira Guerra. Aos 26 minutos vem o armistício, um filme com imagens de arquivo conta os vinte anos seguintes, e a mesma partida continua em 1939, na Segunda.",
      "24 países jogáveis num mapa novo da Europa, o maior do jogo, com a costa real e cada país na sua região. Na virada, as fronteiras mudam, e países nascem ou deixam de existir.",
      "Um arsenal para cada guerra, com modelos próprios: do Renault FT-17 ao Pershing, do Sopwith Snipe ao Zero e ao P-38, do Handley Page ao B-17, do Minas Geraes ao King George V, além de submarinos, contratorpedeiros, obuseiros e lança-foguetes.",
      "Armas que só existem neste modo: zepelins com hangar próprio na Primeira Guerra, equipe e ninho de metralhadora, arame farpado, canhão de costa, encouraçado e, a partir de 1939, a base de foguetes V-2.",
      "Infantaria com capacete e farda de cada país, casas e ruas da época conforme a região, interface, mapa-múndi e jornal de 1914 e 1939, e textos curtos de história com as fontes.",
      "A IA planeja ofensivas: reúne as tropas, prepara com artilharia, ataca em conjunto e recua quando não dá certo. Explosões de terra que deixam crateras, trilha sonora própria e sons gravados de armas, motores e navios.",
      "Funciona contra a IA e no multijogador, com vitória só por eliminação. O jogo de sempre, da Guerra Fria ao futuro próximo, continua igual em Época → Hoje.",
    ],
  },
  {
    version: '2.8.3',
    date: '25/12/2026',
    items: [
      "Celular deitado: o botão da mão (controles de toque) não fica mais escondido atrás da barra de cima e agora encosta na borda da tela.",
    ],
  },
  {
    version: '2.8.2',
    date: '25/12/2026',
    items: [
      "Cidades grandes mais leves, com a mesma imagem: prédios iguais e andaimes são desenhados juntos, a fumaça das chaminés gasta bem menos e as ruas vazias não pesam mais.",
    ],
  },
  {
    version: '2.8.1',
    date: '25/12/2026',
    items: [
      "Jogo mais leve em placa integrada, Chromebook e celular, com a mesma imagem: veículos e navios são desenhados juntos, e o chão, as sombras e o reflexo da água só gastam a placa de vídeo quando aparecem na tela.",
    ],
  },
  {
    version: '2.8.0',
    date: '24/12/2026',
    items: [
      "Diagnóstico melhor por dentro: quando o jogo trava, perde a conexão ou dá erro, o relatório técnico enviado agora diz a causa provável, para os consertos saírem mais rápido e mais certeiros. Ele não leva o texto do chat nem posições do mapa.",
    ],
  },
  {
    version: '2.7.2',
    date: '24/12/2026',
    items: [
      "Bem menos quedas de partida: se a conexão pisca por poucos segundos, o jogo volta sozinho sem pausar a partida de ninguém. Quem fica sem internet por mais tempo volta para a mesma partida, em vez de cair numa cópia dela em outro servidor.",
      "A sala de espera não some mais quando o anfitrião troca de aplicativo para mandar o código, o convite por link entra direto e o jogo não desiste de reconectar. Avisos novos dizem o que está acontecendo com a conexão.",
      "Jogo mais leve em batalhas grandes: as esquadras são desenhadas juntas, tropas fora da tela não pesam mais, o minimapa e a IA gastam bem menos processador e as explosões não causam mais engasgos.",
      "Tropas e navios não ficam mais parados quando o destino é muito longe nos mapas grandes. Partidas salvas voltam com os times, as minas, a fronteira e a energia dos lotes no lugar.",
      "Corrigidos: imagem lavada no começo da partida, estrada que sumia antes da boca do túnel, painel do Centro de Comando sem nome nem vida em telas estreitas e muitos textos que apareciam em português nos outros idiomas.",
    ],
  },
  {
    version: '2.7.1',
    date: '22/12/2026',
    items: [
      "Aeronaves refinadas de perto: piloto com assento ejetável, macacão, capacete e viseira, vidro da cabine limpo, entradas de ar com profundidade, antenas finas e janelas e portas assentadas na fuselagem.",
      "O C-5 ganhou o nariz arredondado e um para-brisa de verdade, o bombardeiro ficou mais legível no escuro, e as faixas da nação atravessam a asa inteira. As divisas da pintura e as superfícies que se mexem ficaram limpas, sem linhas.",
      "O bombardeiro voa 25% mais rápido.",
    ],
  },
  {
    version: '2.7.0',
    date: '22/12/2026',
    items: [
      "Air Update: as aeronaves foram redesenhadas, a pedido do responsável pelo projeto. Caça, Gripen, bombardeiro, reconhecimento, drone de ataque e C-5 Galaxy têm chapas facetadas, pintura fosca, tomadas de ar, bocais, armamento e trem de pouso próprios, com a cor da nação só em faixas.",
      "Voo mais realista: o avião inclina antes de virar, ailerons, leme e profundor se mexem, o trem recolhe e baixa, o bombardeiro abre o compartimento de bombas e o C-5 abre a rampa. A decolagem, a aproximação e o pouso ficaram contínuos, e o avião abatido cai em espiral com o nariz para baixo.",
      "Aeronaves e drones voam 15% mais rápido.",
      "Paraquedas novos: cúpula militar de lona verde que abre, infla e balança, uma para cada soldado, que desce pendurado e dobra os joelhos ao tocar o chão. Os veículos descem numa plataforma com três cúpulas, e a lona murcha no chão depois do pouso.",
    ],
  },
  {
    version: '2.6.3',
    date: '22/12/2026',
    items: [
      'Coice mais forte e realista nas tropas terrestres, a pedido do responsável pelo projeto: o cano sobe mais, a arma recua no ombro e o corpo vai para trás, com o Franco Atirador na frente. Nas rajadas, cada tiro dá o seu coice. Tanques e artilharia balançam e escorregam para trás, e o Obuseiro Rebocado pula inteiro a cada disparo.',
    ],
  },
  {
    version: '2.6.2',
    date: '22/12/2026',
    items: [
      'O dano agora entra quando o tiro chega: a vida da tropa ou do prédio só cai no impacto da bala, granada, foguete ou torpedo, e não mais no instante do disparo.',
    ],
  },
  {
    version: '2.6.1',
    date: '22/12/2026',
    items: [
      'Menos quedas em computadores lentos: quando o jogo fica a poucos quadros por segundo, ele não acumula mais atualizações atrasadas nem se dá por desconectado, e o servidor espera mais antes de encerrar a conexão.',
      'O jogo fica mais leve sozinho quando está muito lento, também no computador, e passa para o modo leve se continuar assim. Dá para voltar nas Configurações.',
      'Partida contra a IA não vira mais derrota quando a sua conexão cai e você não volta em um minuto: ela vai para as Partidas salvas e continua de onde parou.',
      'A tela não some mais quando o tradutor do navegador mexe na página durante o jogo.',
    ],
  },
  {
    version: '2.6.0',
    date: '20/12/2026',
    items: [
      "Nova tropa, o Obuseiro Rebocado, a pedido do responsável pelo projeto: sai da Fábrica desde a Guerra Fria, puxado por um caminhão com a guarnição a bordo. Para atirar, ele para e monta: o caminhão solta a peça, os soldados descem, abrem as pernas e apontam o cano; para andar, desmonta antes. Até a Pós-Guerra Fria é o obuseiro clássico de três pernas, que gira para qualquer lado; da Era Digital em diante vira o obuseiro leve moderno, com mais alcance e dano, mas que só atira num setor à frente (selecionado e montado, um leque no chão mostra o setor). A guarnição cai com a vida e, com menos gente, a recarga fica mais lenta. Cada peça tem o seu som de tiro gravado.",
    ],
  },
  {
    version: '2.5.16',
    date: '20/12/2026',
    items: [
      "Montanhas ocas e sem câmera por dentro, a pedido do responsável pelo projeto: a câmera não entra mais no relevo (nem girando com Q ou E e rolando o zoom ao mesmo tempo, nem na visão aproximada, que agora sobe junto com o morro), e as pedras e os veios de minério que ficavam inteiros enterrados na montanha deixaram de ser desenhados. Por fora a montanha está igual, e há menos peso para a placa de vídeo.",
      "Menos brilho onde não faz sentido, a pedido do responsável pelo projeto: a grama reflete 35% menos o sol, o clarão que piscava nas poças de petróleo ao virar a câmera ficou bem mais fraco (o reflexo do céu no óleo continua) e as letras da placa de vida das tropas não acendem mais na tela.",
    ],
  },
  {
    version: '2.5.15',
    date: '19/12/2026',
    items: [
      'Vidros e retrovisores dos veículos mais realistas, a pedido do responsável pelo projeto: o para-brisa usava o vidro dos prédios, com a grade de vidraças que parecia blocos (e acendia janelas à noite). Agora tropas e veículos têm vidro próprio, liso e escurecido, que reflete o céu, com moldura de borracha e palhetas; os retrovisores das cabines ganharam braço em tubo fino, escora e carcaça delgada.',
      'Veículos parados sem tremedeira, a pedido do responsável pelo projeto: a vibração do motor ligado era rápida demais para a tela e aparecia como tremeliques. Agora é um balanço lento e bem leve.',
    ],
  },
  {
    version: '2.5.14',
    date: '19/12/2026',
    items: [
      'Veículos refeitos, a pedido do responsável pelo projeto: Tanque, Tanque Moderno, Veículo Blindado, Artilharia, Lança-Foguetes e Antiaérea Móvel, em todas as eras, ganharam o mesmo visual low poly facetado dos soldados, com chapas de blindagem, camuflagem em manchas grandes, esteiras com as rodas, a roda motriz e as sapatas à mostra, pneus com garras e peças de uso (escotilhas, fumígenos, galões, antenas, cestos e lonas). No Futuro Próximo, a camuflagem ficou num cinza mais claro, que se lê melhor. A cor da nação continua nas faixas, os veículos animam do mesmo jeito e todos seguem dentro do orçamento de triângulos.',
      'Phalanx CIWS Móvel removido do jogo, a pedido do responsável pelo projeto: a tropa e a pesquisa Defesa de ponto saíram da Fábrica e do Centro de Pesquisa. Nas partidas salvas, os que estavam em campo ou na fila viram Antiaérea Móvel e a pesquisa em andamento é devolvida. Contra o Lança-Foguetes, a Antiaérea Móvel do Futuro Próximo continua derrubando parte das salvas.',
      "Construções com tom mais sério, a pedido do responsável pelo projeto: paredes, telhados e pátios ficaram foscos e com cores mais sóbrias (pedra e concreto no lugar do branco de maquete, tijolo e telha no lugar do vermelho e do laranja de brinquedo, ônibus e cúpulas mais discretos) e a base das paredes ganhou peso. Vale para todas as eras, principalmente nos prédios cívicos. A cor da nação e as formas não mudaram.",
      "Vidros e janelas das construções também com tom mais sério, a pedido do responsável pelo projeto: menos espelhados e sem brilho de plástico, como vidro comum de prédio. No Futuro Próximo, os vidros continuam como telas, mais calmos. As janelas que acendem à noite não mudaram.",
      "Tropas com tom mais sério, a pedido do responsável pelo projeto: os soldados deixaram o jeito de soldadinho de brinquedo. A farda, o colete e as bolsas eram o mesmo verde-oliva vivo, como uma peça moldada só; agora são peças diferentes (farda verde-acinzentada, colete e bolsas coiote, bota de couro marrom, capacete fosco), sem o brilho de plástico em nenhuma era. A cor da nação nas faixas e as formas dos soldados não mudaram.",
      "Soldados refeitos, a pedido do responsável pelo projeto: todas as tropas a pé (infantaria, antitanque, forças especiais, engenheiros, explorador, sniper e observador) e os recrutas do quartel ganharam um visual low poly facetado e mais realista, com farda camuflada (floresta no verde, areia no Deserto, cinza nas forças especiais), capacete com cobertura e suporte de visão noturna, colete com placas, porta-carregadores e rádio, mochila de assalto, luvas, joelheiras e botas de cano alto. Cada tropa mantém o seu equipamento, e o espião continua de sobretudo. A cor da nação continua nas faixas, os soldados animam do mesmo jeito e cada esquadra não ficou mais pesada para a placa de vídeo.",
    ],
  },
  {
    version: '2.5.13',
    date: '19/12/2026',
    items: [
      "Painéis solares refeitos, a pedido do responsável pelo projeto: da Era Digital em diante, os telhados ganham arranjos de módulos com moldura de alumínio, em fileiras alinhadas e centradas. Em laje plana ficam num cavalete inclinado; em telhado de duas águas, rentes à água da frente, longe da cumeeira e das claraboias.",
    ],
  },
  {
    version: '2.5.12',
    date: '19/12/2026',
    items: [
      "Construções e veículos menos plastificados, a pedido do responsável pelo projeto: saíram as linhas retas que cortavam paredes, janelas e telhados e as manchas redondas que pareciam bolhas. Fica só um desgaste irregular, como sujeira de verdade.",
      "Contador de vida da placa da tropa com letra reta, a pedido do responsável pelo projeto: os números da vida não ficam mais inclinados.",
      "Jogo mais leve para a placa de vídeo: árvores, arbustos e pedras fora da tela, do reflexo da água e da sombra deixam de ser desenhados. Na câmera padrão, a placa desenha menos da metade dos triângulos de antes, com o mesmo visual. A névoa de guerra também ficou mais leve.",
      "Sem travadinhas na primeira explosão, no primeiro tiro de artilharia, no primeiro prédio atingido e no primeiro lens flare do foguete ou do silo: o jogo prepara esses efeitos no carregamento da partida, em vez de no meio do combate. O visual dos efeitos continua exatamente o mesmo.",
      "Entrada na partida mais suave: os ícones dos botões e da placa da tropa agora são feitos aos poucos, sem o jogo parar esperando a placa de vídeo (antes, uma travada de alguns décimos de segundo logo no começo). Os ícones são exatamente os mesmos.",
    ],
  },
  {
    version: '2.5.11',
    date: '19/12/2026',
    items: [
      "Nations Commander agora em francês: toda a interface, os avisos, as dicas e as novidades, e o narrador do tutorial e o assessor falam francês (o rádio das tropas segue em inglês). Escolha FR no menu; quem entra de um país de língua francesa ou com o navegador em francês já começa nele. O Guia do Comandante em PDF segue em inglês por enquanto.",
    ],
  },
  {
    version: '2.5.10',
    date: '19/12/2026',
    items: [
      "A tropa Sniper ganhou nome próprio em cada idioma, a pedido do responsável pelo projeto: Franco Atirador em português, Francotirador em espanhol e Sniper em inglês.",
      "Balanço da arma na marcha mais forte, a pedido do responsável pelo projeto: o cano varre bem mais para os lados a cada passo, e agora dá para ver da câmera normal.",
    ],
  },
  {
    version: '2.5.9',
    date: '19/12/2026',
    items: [
      "Arma balançando na marcha, a pedido do responsável pelo projeto: enquanto o soldado anda, a arma vai para a esquerda e para a direita no ritmo das pernas, acompanhando o peso que passa de um pé para o outro. Arma leve acompanha o passo de perto; a pesada vai um pouco atrás. Balança menos na corrida, quase nada mirando, e assenta quando ele para.",
    ],
  },
  {
    version: '2.5.7',
    date: '19/12/2026',
    items: [
      "Rádio da tripulação do tanque: de vez em quando, bem raramente, quando um dos seus tanques é atacado, a própria tripulação avisa pelo rádio que está sob ataque. Obrigado ao responsável pelo projeto pela gravação.",
    ],
  },
  {
    version: '2.5.6',
    date: '19/12/2026',
    items: [
      "A barra de vida fina sobre as tropas saiu, a pedido do responsável pelo projeto: a vida das tropas agora aparece só na placa, ao passar o mouse ou selecionar até três tropas. Os navios também ganharam a placa.",
    ],
  },
  {
    version: '2.5.5',
    date: '19/12/2026',
    items: [
      "Placa da tropa, pelo desenho do responsável pelo projeto: ao passar o mouse sobre uma tropa de infantaria ou um veículo, ou ao selecionar até três deles, aparece uma placa grafite de cantos chanfrados com o ícone da tropa em silhueta, o nome, a barra de vida e a vida em números (como 78 / 100), presa à tropa por um ponteiro. A barra desce suave a cada golpe, mostra por um instante o trecho perdido, pulsa de leve, e o número acompanha a barra. A faixa embaixo do ícone tem a cor da nação. Com muitas tropas selecionadas, fica a barra fina.",
    ],
  },
  {
    version: '2.5.4',
    date: '19/12/2026',
    items: [
      "Barra de vida nova, no lugar dos números de dano flutuando: uma cápsula fina de bordas suaves, com a vida em gradiente (verde, âmbar, vermelho) e marcas discretas a cada quarto. A cada golpe ela desce suave, deixa por um instante o trecho perdido em tom claro e pulsa de leve; parada, fica mais discreta, e a tropa selecionada mostra a barra inteira. Quando a tropa cai, a barra esvazia até o fim e some junto com ela.",
    ],
  },
  {
    version: '2.5.3',
    date: '19/12/2026',
    items: [
      "Espuma da água refeita: no lugar da renda de células (que formava uma malha branca densa atrás dos navios), a espuma agora são placas lisas de borda macia que escorrem devagar, com um véu leve onde a água está mais mexida. Bem menos abundante, mais fluida e mais limpa, e a água clara por baixo da esteira ficou mais discreta.",
    ],
  },
  {
    version: '2.5.2',
    date: '19/12/2026',
    items: [
      "Tiro da infantaria mais convincente: o cano salta logo no disparo, o ombro cede junto com a coronha, o tronco balança um pouco para trás e volta, e o cotovelo da mão de apoio absorve o coice. As mãos continuam presas na arma. Metralhadora e fuzil de precisão dão coice mais forte; o lança-rojão, quase nenhum.",
      "Centro de Comando do Deserto no Futuro Próximo: um modelo novo, metade tradição e metade futuro. No Golfo, a casa-sede de pátio continua com o térreo de gesso, os arcos e as ameias, e ganha o andar de vidro atrás de aletas claras, torres de vento modernas com venezianas, pérgola solar, canal de água entre as tamareiras, torre de operações e heliponto do drone. Na tradição tajique, as alas mantêm o telhado verde e as janelas azuis, e a torre sobe com um andar de vidro coroado de azulejo turquesa, além de marquise com luz, painéis solares e o canal de irrigação na praça. Em todas as eras, o radar, os painéis e as antenas do Centro de Comando do Deserto agora ficam apoiados no prédio, e não mais soltos no ar.",
      "Indicadores de dano novos: números de dano discretos sobre as tropas atingidas (branco no dano que você causa, coral nas suas tropas, âmbar no golpe que derruba), que surgem com uma escala curta, sobem devagar e somem em fade. Golpes seguidos na mesma tropa somam no mesmo número, e números vizinhos se afastam para não se cobrir. A barra de vida desce suave, mostra por um instante o trecho perdido em tom claro, pulsa de leve a cada golpe e aparece e some em fade.",
      "Disparos refeitos: cada soldado atira da boca da própria arma, no instante do próprio coice (antes, a esquadra inteira atirava de um ponto só). O clarão da boca virou uma chama de verdade, vista de lado como uma língua de fogo que abre e afina e de frente como uma estrela, diferente a cada tiro, com um fio de fumaça que sai do cano e sobe; o sniper quase não solta fumaça com o supressor, e no antitanque o foguete sai do lançador de um dos dois atiradores.",
      "Veículos atirando com mais peso: o cano corre para trás logo depois do clarão e volta devagar, a torre levanta o cano e escorrega um pouco no anel, e o chassi balança contra o tiro (empina com a torre à frente, tomba de lado com ela de lado) e assenta em duas ou três oscilações; o tanque balança menos que o blindado de rodas e o canhão automático dá um tranco leve a cada tiro da rajada. Canhões e obuses com freio de boca soltam dois jatos de fogo para os lados, e a fumaça do tiro abre num cone a partir da boca.",
    ],
  },
  {
    version: '2.5.1',
    date: '19/12/2026',
    items: [
      "Placa de vídeo: em notebooks com duas placas, o Windows às vezes deixa o navegador na placa integrada, e o jogo roda a 30 FPS num computador que daria 165. Agora, se a partida ficar lenta (abaixo de 40 FPS) na placa integrada, aparece um aviso com o passo a passo para o navegador usar a placa dedicada. Ele aparece uma vez e tem a opção \"Não mostrar de novo\".",
    ],
  },
  {
    version: '2.5.0',
    date: '18/12/2026',
    items: [
      "Obrigado, CommanderChad, pela ideia dos recursos de luxo! O seu documento sobre diamantes e jade, pensado com muito cuidado para não desequilibrar o jogo, deu origem a esta versão inteira. Muito obrigado por construir o jogo junto com a gente.",
      "Diamante (ideia de CommanderChad): chaminés de kimberlito na terra neutra entre as nações, em azul-gelo no minimapa. A Mina de Diamante (QG nível 2, tecla X) é mecanizada: 4 empregos, muita energia e US$ 30 mil por dia de operação. No país o diamante rende pouco; o lucro vem da exportação. Cada chaminé tem 420 e se esgota.",
      "Jade: um veio verde na encosta perto de cada nação (dois na região Serrana). A Pedreira de Jade (tecla V) corta e pule à mão: 10 empregos, pouca energia e US$ 6 mil por dia. O preço é estável: quase se paga no país e rende mais vendido. Cada veio tem 1.100 e se esgota.",
      "Mercado das gemas: o preço mundial do diamante sobe e desce num ciclo longo (até 35% para cima ou para baixo), e cada venda ao mercado mundial derruba um pouco o preço para todas as nações; ele se recupera devagar. O jade oscila pouco. O mundo compra até 12 diamantes e 30 de jade por dia de cada país. Também dá para anunciar, fazer contrato e mandar de presente a aliados. O Terminal Comercial mostra se o preço está subindo ou caindo.",
      "Aprovação: cada trabalhador das pedreiras de jade ajuda, até 3 pontos. A mina de diamante divide o país: com a Assistência a 110% ou mais, a renda chega às regiões (1,5 ponto por mina); abaixo de 90%, ela fica com poucos (menos 2 por mina). Mina parada (armazém cheio, sem gente ou sem luz) ainda paga 30% da operação.",
      "As gemas ficam no cofre do Centro de Comando (60 de cada), nos Armazéns (jade) e na própria mina, e só aparecem na barra de recursos depois da primeira extração. Modelos novos: a cava a céu aberto em bancadas, com caminhão na rampa, esteira e usina de triagem, e a encosta cortada com o veio verde, oficina e cábrea. A IA também explora e vende quando o preço está bom.",
    ],
  },
  {
    version: '2.4.0',
    date: '18/12/2026',
    items: [
      "Obrigado, Fireknight886, pela ideia das cores das nações! A sua sugestão, completa e cuidadosa até nos detalhes de contraste, virou esta versão inteira. Valeu por ajudar a construir o jogo com a gente.",
      "Cores das nações: no lobby, cada jogador escolhe a cor da sua nação entre nove (laranja, azul, vermelho, verde, roxo, preto, branco, cinza e amarelo), com prévia da bandeira e do soldado. Duas nações nunca têm a mesma cor: a escolhida por outra aparece riscada com o nome de quem usa. O anfitrião escolhe a dos bots; quem não escolhe recebe a primeira livre.",
      "A cor aparece nas faixas, bandeiras, insígnias e braçadeiras das tropas, nos prédios, no território, nas fronteiras e no minimapa. Uniformes e cascos continuam iguais. Preto, branco, cinza e amarelo ganham contorno na fronteira, no minimapa e na insígnia para não sumir na neve, na areia ou na sombra, e a sigla do país fica sempre junto da cor.",
      "A cor é só identidade: aliados e inimigos continuam marcados pelos indicadores de relação, e a seleção no minimapa pelo tamanho e pela moldura. A cor fica fixa durante a partida, volta igual ao reconectar e vai no salvamento.",
    ],
  },
  {
    version: '2.3.0',
    date: '18/12/2026',
    items: [
      "Obrigado, SeaMan, pela ideia da arquitetura evolutiva! A sua sugestão, bem pensada e cheia de detalhes, deu origem a todas as novidades desta versão. É muito bom construir o jogo junto com vocês.",
      "Arquitetura evolutiva (sugestão de SeaMan): casas, residenciais, fazendas, escolas e as casas e prédios do zoneamento passam por cinco estágios: Básica, Intermediária, Desenvolvida, Moderna e Avançada. O estágio vem da cidade (serviços, empregos, prédios do governo, estátua), do investimento do país e das melhorias do próprio prédio. Nada moderniza só com o tempo, e a era é o teto: Guerra Fria até Intermediária, Futuro Próximo até Avançada.",
      "Arquitetura: cada estágio tem modelo próprio. Na Básica, casa de alvenaria simples, quintal de terra e horta. Na Moderna, vidro, laje e placas solares. Na Avançada, telhado verde, piscina e pergolado. A fazenda ganha silos, estufas e trator, e a escola ganha quadra coberta, biblioteca e campo. Ao subir de estágio, o prédio fica alguns segundos com andaime de reforma.",
      "Arquitetura: só muda a aparência. Vida, custo, produção e moradia não mudam. O painel do prédio mostra o estágio, o que pesa (cidade, investimento e melhorias) e o que falta para o próximo. Em Estilo, o dono escolhe fachada, telhado e paleta, para um prédio ou para todos os iguais da cidade; cada opção é liberada num estágio. Sem escolha, cada prédio sorteia o seu pela posição.",
      "Mapa Deserto: as casas, residenciais, fazendas e escolas seguem a tradição da nação em todos os estágios. O estágio aparece no acabamento e no que vai no telhado ou no pátio: caixa-d'água e antena, aquecedor solar e ar-condicionado, placas solares e floreiras.",
      "Escola: agora tem melhorias, até o nível 5 (o 4 pede Ensino Superior). Cada nível forma 20% a mais de conhecimento, até 1,8 vez a base no nível 5.",
    ],
  },
  {
    version: '2.2.1',
    date: '18/12/2026',
    items: [
      "Sniper: o tiro ganhou som novo, gravado: estampido seco, corpo grave e o eco rolando pelo terreno aberto até sumir. Ele soa mais pesado que o fuzil comum, mas um pouco abaixo dos canhões.",
    ],
  },
  {
    version: '2.2.0',
    date: '17/12/2026',
    items: [
      "Tropa nova: Sniper. Uma dupla de atirador e observador que sai do Quartel na era 3, com a pesquisa Operações Especiais, até 3 por nação (prontos e na fila). O fuzil de precisão alcança 13, o dobro do fuzil comum, e dois tiros derrubam um soldado, mas ele atira a cada 4,5 s e quase não fere veículos.",
      "Sniper: parado e sem atirar por 3 s, a dupla se ajoelha e se camufla. O inimigo só a vê de perto: a 2 células de uma tropa ou construção, a 5 de um explorador ou a 8 de uma torre ou delegacia. Cada tiro a revela por 4 s. O painel da tropa mostra se ela está camuflada.",
      "Sniper: escolhe primeiro snipers, espiões, engenheiros, antitanque e forças especiais. Com metade da vida o observador cai e a visão diminui. No Futuro Próximo, o fuzil antimaterial fere mais os veículos. Explorador, torre, artilharia, forças especiais e blindados são os contras.",
      "Sniper: modelo próprio, com o atirador de fuzil de luneta, supressor e bipé e o observador de binóculo e rádio. Os dois se ajoelham para mirar. O tiro tem som próprio, abafado, com eco longo. A IA também usa snipers, mais nas dificuldades altas.",
    ],
  },
  {
    version: '2.1.1',
    date: '17/12/2026',
    items: [
      "Explorador: a corrida foi refeita. Antes as pernas davam passinhos curtos embaixo do corpo enquanto ele deslizava; agora a passada é de corrida de verdade, com o pé pousando embaixo do corpo, a perna de trás empurrando, o joelho subindo à frente e o tronco inclinado. O pé continua plantado no chão, sem escorregar.",
    ],
  },
  {
    version: '2.1.0',
    date: '16/12/2026',
    items: [
      "Mapa Deserto: Fonte Central, uma estação de tratamento e bombeamento de água no centro exato do mapa, à mesma distância de todas as nações (pelo caminho, inclusive). Quem a controla recebe comida para as cidades enquanto ela estiver funcionando. Ela não dá vitória e ninguém constrói nem demole ali.",
      "Fonte Central: a posse é das tropas. Tropas a até 4 células tomam a estação em 30 s; com lados em guerra no local, ela fica disputada e não rende. O dono que mantém tropas por perto segura a posse, e o aviso vai para todos quando ela muda de mãos.",
      "Fonte Central: tropas nunca a danificam. Um míssil a põe em manutenção por 3 min, uma ogiva nuclear por 7 min e um espião por 3 min, sem revelar quem mandou. O dono pode mandar até 4 cidadãos para acelerar o reparo. Ela sempre volta a funcionar e fica 60 s protegida depois.",
      "Fonte Central: clique na estação para ver o dono, a disputa e a manutenção. No minimapa ela aparece como uma gota na cor do dono, e o mastro da entrada leva a bandeira do dono. Na manutenção, as comportas fecham, sobem andaimes, a luz amarela pisca e o verde em volta amarela.",
      "IA: as nações da IA disputam a Fonte Central quando têm vantagem e a defendem quando são donas. Nos níveis Fácil e Normal elas disputam menos e mais tarde.",
    ],
  },
  {
    version: '2.0.9',
    date: '16/12/2026',
    items: [
      "Estradas: onde a estrada dobra na diagonal, ela agora faz uma curva suave em vez de um cotovelo com bico, com a calçada e o meio-fio acompanhando a curva. Os traços da faixa central na diagonal ficaram no mesmo espaçamento das retas.",
      "Mapa Deserto: a Fábrica de Veículos e o Centro de Pesquisa Militar mantêm o mesmo desenho, com um toque sutil do clima: telhado e chapas mais claros, queimados de sol, no tom da terra da nação, brises sobre as janelas e areia acumulada no pé das paredes.",
    ],
  },
  {
    version: '2.0.8',
    date: '16/12/2026',
    items: [
      "Poças de petróleo das jazidas refeitas: cada uma tem forma própria, irregular, com a parte mais funda fora do centro e borda arredondada; o óleo grosso fica quase preto e espelhado, e a película fina em volta fica marrom e fosca, com um leve arco-íris. A poça segue o declive e as ondulações do chão, e o óleo se mexe devagar, como óleo e não como água, com uma bolha de vez em quando (parado no gráfico Mobile/Baixo e com movimento reduzido).",
    ],
  },
  {
    version: '2.0.7',
    date: '16/12/2026',
    items: [
      "Mapa Deserto: o chão ficou um pouco mais arenoso. As dunas cobrem uma área um pouco maior, e uma camada fina de areia soprada pelo vento cobre o cascalho e as lajes de calcário, mais grossa nas baixadas, sem esconder as pedras.",
    ],
  },
  {
    version: '2.0.6',
    date: '16/12/2026',
    items: [
      "Mapa Deserto: árvores, arbustos e capim não nascem mais dentro da poça de petróleo das jazidas. O mesmo vale para as árvores e arbustos dos outros mapas.",
    ],
  },
  {
    version: '2.0.5',
    date: '16/12/2026',
    items: [
      "Gráficos Mobile/Baixo e Equilibrado: a destruição detalhada dos prédios saiu desses dois modos para deixar o jogo mais leve. O prédio não racha nem solta pedaços aos poucos e, quando é destruído, some na explosão em vez de desabar e deixar ruína. O fogo nos prédios danificados continua. No Alto, Ultra e Ultra+ nada muda.",
      "Créditos: a trilha sonora original do jogo agora inclui as cinco faixas do mapa Deserto, com o que cada nome quer dizer, quando toca e a música de quais países a inspirou.",
    ],
  },
  {
    version: '2.0.4',
    date: '16/12/2026',
    items: [
      "Mapa Deserto: a areia voltou à qualidade de antes da otimização da 1.8.45. As crateras, os sulcos das rodas e as pisadas tinham parado de aparecer (a atualização das marcas era recusada pela placa de vídeo) e agora voltam a marcar o chão; o cascalho, as lajes de calcário e a crosta de sal voltaram a ter grão fino, sem degraus e sem repetir o mesmo desenho a cada poucos metros. O ganho de desempenho da 1.8.45 continua: o detalhe fino só é calculado onde aparece, e a vegetação segue mais leve.",
    ],
  },
  {
    version: '2.0.3',
    date: '16/12/2026',
    items: [
      "Mapa Deserto: os cidadãos ganharam roupa de trabalho que combina com cada tradição, sem deixar de ser trabalhadores (o colete e o capacete seguem na cor da nação). No Golfo, camisa de algodão cru comprida e de manga longa por fora da calça clara, botina de camurça cor de areia e um pano de sol preso no capacete cobrindo a nuca, nos tons do gesso e do coral das casas. No lado tajique, jaqueta anil como as janelas e a madeira pintada, calça escura e o belbog, a faixa de pano amarrada na cintura, em vermelho de garança. Só roupa do dia a dia de quem trabalha no calor: nada religioso, de cerimônia ou de algum país em particular.",
    ],
  },
  {
    version: '2.0.2',
    date: '16/12/2026',
    items: [
      "A música não passa mais pelo processamento dos efeitos: antes ela dividia com as explosões um compressor que achatava o som e o fazia \"respirar\" junto com os tiros, e um filtro que cortava graves e médios no combate. Agora a trilha toca limpa, como foi gravada; os tiros e explosões continuam com o tratamento deles, e só as explosões grandes abaixam um pouco o volume dela. Um limitador na saída age só se a soma de tudo fosse estourar, para não haver distorção.",
      "Mapa Deserto: a troca entre as músicas não corta mais a introdução da seguinte (a de Uzaq Yollar sumia num fade de 6 s). A próxima faixa começa do início e em volume cheio enquanto a anterior termina sozinha nos últimos segundos, já quase em silêncio; o mesmo vale para o laço de Zawal e Rihla.",
    ],
  },
  {
    version: '2.0.1',
    date: '16/12/2026',
    items: [
      "Trilha do mapa Deserto na qualidade original: as cinco faixas tocam agora pelos arquivos WAV do autor, sem compressão e sem o limitador que achatava o som na 2.0.0. O volume é acertado pelo jogo, sem mexer no áudio.",
    ],
  },
  {
    version: '2.0.0',
    date: '16/12/2026',
    items: [
      "Desert Update: a primeira grande atualização do Nations Commander. O mapa Deserto virou um teatro com identidade própria, e o jogo ganhou doze países. Resumo do que mudou (os detalhes estão nas notas da 1.8.39 à 1.8.48 logo abaixo):",
      "Arquitetura regional: cada nação no Deserto segue uma tradição inteira, a do Golfo Pérsico ou a tajique, da casa ao Centro de Comando, com prefeitura, quartel, mercado, armazém, fazenda, escola, hospital e os lotes das cidades com modelo próprio. Sem misturar as duas e sem nada religioso.",
      "Paisagem e areia: dunas, cascalho, sal, oásis de tamareiras e olivais, céu de poeira e o visual do Deserto Ocidental do Egito. Explosões abrem crateras e jogam areia, veículos deixam sulcos, soldados deixam pisadas, e o vento apaga tudo aos poucos.",
      "Uniforme de deserto para a infantaria, genérico e sem nada de país real, e um mapa bem mais leve: até 7 milhões de triângulos de vegetação viraram ~740 mil, desenhados só quando aparecem na câmera.",
      "Doze países novos: Quirguistão, Tajiquistão, Líbia, Brunei, Bahrein, Omã, Azerbaijão, Turcomenistão, Kuwait, Iêmen, Síria e Iraque, com dados do Banco Mundial e do FMI, liderança e bônus próprio.",
      "Trilha sonora própria do Deserto, com cinco faixas originais: Mahtob, Ẓufār e Uzaq Yollar na construção, Zawal no combate e Rihla no ataque massivo.",
    ],
  },
  {
    version: '1.8.48',
    date: '16/12/2026',
    items: [
      "Mapa Deserto com trilha sonora própria: cinco faixas originais que só tocam nele (os outros mapas seguem com a trilha de sempre). Na construção revezam Mahtob, Ẓufār e Uzaq Yollar; no combate toca Zawal e, no ataque massivo, Rihla. As faixas terminam em fade e emendam por crossfade, também no laço, sem silêncio nem corte. Cada uma parte da música de alguns países como inspiração: são composições novas, sem trechos de canções existentes, e não representam governo, povo, causa nem crença de ninguém.",
      "Mahtob (\"luar\", em tajique), construção: inspirada no Quirguistão, no Tajiquistão e na Arábia Saudita. As referências são as cordas dedilhadas das montanhas da Ásia Central e as escalas da música tradicional da Península Arábica.",
      "Ẓufār (o nome árabe da região de Dhofar, em Omã), construção: inspirada em Brunei, no Bahrein e em Omã. As referências são as canções do mar dos antigos pescadores e mergulhadores de pérolas do Golfo, os ritmos do litoral de Omã e a música malaia de Brunei.",
      "Uzaq Yollar (\"caminhos distantes\", em azerbaijano), construção: inspirada no Azerbaijão, no Turcomenistão e no Kuwait. As referências são o mugham azerbaijano, as cordas do dutar turcomeno e o ritmo das canções populares do Kuwait. É a única faixa com voz.",
      "Zawal (em árabe, o momento em que o sol passa do meio-dia), combate: inspirada em Líbia, Egito e Meridiano. As referências são a percussão e as flautas de cana do norte da África e as orquestras de cordas do Cairo do século XX.",
      "Rihla (\"viagem\", em árabe), ataque massivo: inspirada no Iêmen, na Síria e no Iraque. As referências são o canto e o alaúde de Sanaa, a tradição musical de Alepo e o maqam iraquiano.",
    ],
  },
  {
    version: '1.8.47',
    date: '16/12/2026',
    items: [
      "Doze países novos: Quirguistão, Tajiquistão, Líbia, Brunei, Bahrein, Omã, Azerbaijão, Turcomenistão, Kuwait, Iêmen, Síria e Iraque. Cada um tem capital, cidades, regiões, liderança em 01/01/2026 e indicadores do Banco Mundial e do FMI com a fonte e o ano no cartão do país, além de um bônus pequeno tirado da economia real (petróleo de Burgan e de Sirte, gás de Galkynysh, minas do Tian Shan, terraços do Iêmen, planícies do Eufrates). Nos países divididos aparece o governo reconhecido pela ONU, só com cargo e nome.",
    ],
  },
  {
    version: '1.8.46',
    date: '16/12/2026',
    items: [
      "Mapa Deserto: a infantaria veste uniforme de deserto. Capacete e roupa cor de areia, rosto coberto por balaclava ou lenço areia com óculos de proteção escuros, colete e bolsas cáqui, luvas e botas coiote. É equipamento genérico de clima árido, sem bandeira, insígnia ou uniforme de nenhum país; a cor da nação continua na faixa do capacete e no ombro. O espião segue de terno.",
    ],
  },
  {
    version: '1.8.45',
    date: '16/12/2026',
    items: [
      "Mapa Deserto bem mais leve. A vegetação (tamareiras, oliveiras, figueiras, moitas e pedras) tinha milhares de cópias desenhadas o tempo todo, inclusive fora da tela, e nos gráficos Ultra e Cinemático cada planta ficava duas ou três vezes mais pesada: até 7 milhões de triângulos num mapa de 4 nações. Agora são até ~740 mil, divididos em blocos que só são desenhados quando aparecem na câmera. O chão do deserto lê o ruído de uma textura em vez de calculá-lo em cada pixel, e as marcas na areia vão para a placa de vídeo em poucas chamadas.",
    ],
  },
  {
    version: '1.8.44',
    date: '16/12/2026',
    items: [
      "Mapa Deserto: o Centro de Comando, o armazém, a fazenda, a escola e o hospital ganharam modelo próprio em cada tradição. No Golfo, a casa-sede de pátio com galerias em arco e torres de vento, os depósitos de coral do porto antigo, o palmeiral irrigado pelo falaj, a escola de pátio com painel de gesso entalhado e o hospital de varanda dos anos 1950. No lado tajique, o prédio cívico de telhado verde e pórtico de Dushanbe, o anbor de adobe com fardos de algodão, o pomar de damasco de Isfara, a escola de janelas azuis e o hospital de telhado vermelho com o plátano no jardim. Só visual.",
    ],
  },
  {
    version: '1.8.43',
    date: '16/12/2026',
    items: [
      "Areia de verdade no mapa Deserto: explosões abrem cratera com borda levantada e raios de areia jogada, veículos deixam sulcos (esteira mais larga e funda que pneu) e a infantaria deixa a trilha das pisadas. O vento apaga as marcas aos poucos.",
      "Explosão na areia joga areia: grãos e torrões que sobem e caem espalhados em volta, uma cortina de areia que sobe e desaba e um anel de poeira que corre pelo chão. Rodas e esteiras levantam areia para trás, e os passos soltam um pouco de areia.",
      "Dunas com relevo de verdade (encosta ao vento e face de deslizamento) e ondulações finas que pegam o sol rasante; faixas de areia correm com o vento.",
      "Deserto inspirado no Deserto Ocidental do Egito (Alexandria, Marsa Matruh): areia calcária clara, morros de calcário em camadas, mar Mediterrâneo turquesa, olivais em fileiras, figueiras nos oásis e erva-sal na costa.",
    ],
  },
  {
    version: '1.8.42',
    date: '16/12/2026',
    items: [
      "Correção: o Esc voltou a cancelar a construção, a estrada e a zona e a limpar a seleção. Um painel fechado engolia a tecla desde novembro.",
      "Correção: cada partida fechada ficava inteira na memória do navegador (cerca de 5 MB a cada uma), e o jogo ia ficando mais pesado a cada partida na mesma sessão. Agora a cena antiga é liberada.",
      "Jogar contra a IA funciona mesmo com o servidor fora do ar ou em atualização: a partida roda no seu aparelho, e o botão não fica mais desabilitado à toa.",
      "Pedras de arenito do mapa Deserto num tom mais natural.",
    ],
  },
  {
    version: '1.8.41',
    date: '16/12/2026',
    items: [
      "Mapa Deserto com paisagem de verdade, no clima das músicas: dunas de areia dourada com ondulações de vento, planícies de cascalho, crostas de sal, oásis verdes de tamareiras na beira da água e no solo fértil, acácias, moitas secas, tufos de capim e pedras de arenito. O céu ficou quente e empoeirado, com horizonte dourado. Só visual.",
    ],
  },
  {
    version: '1.8.40',
    date: '16/12/2026',
    items: [
      "Tradição tajique no estilo da Dushanbe de hoje: prédios brancos com telhado de quatro águas vermelho ou verde, e a prefeitura virou uma sede de governo de três andares com praça na frente, mastro alto sobre base redonda, canteiros de grama e chafarizes octogonais. Só no mapa Deserto.",
    ],
  },
  {
    version: '1.8.39',
    date: '16/12/2026',
    items: [
      "Mapa Deserto com arquitetura própria: cada nação segue uma tradição inteira, a do Golfo Pérsico (casas de pátio de coral e gesso com torres de vento, ameias, vigas de mangue, um forte-palácio de governo e o suq coberto de palha) ou a tajique (casas de pátio com aivan de colunas de madeira entalhada, latada de uva, a claraboia da casa pamiri, portal de azulejo turquesa, a portaria da Fortaleza de Hisor e o bazar com casa de chá). Só no mapa Deserto.",
    ],
  },
  {
    version: '1.8.38',
    date: '16/12/2026',
    items: [
      "Estradas na costa e nas ilhotas: o chão embaixo da estrada vira um aterro plano no nível da terra, com um talude de areia até a água. A estrada não afunda mais na areia nem fica torta saindo para o mar, e a poça de petróleo acompanha o chão da ilhota em vez de boiar ou sumir embaixo dele.",
    ],
  },
  {
    version: '1.8.37',
    date: '16/12/2026',
    items: [
      "Estradas na diagonal refeitas: agora seguem contínuas, com a mesma largura das retas e calçada e meio-fio dobrando certinho na emenda, sem a pista estreita colada por cima da reta.",
    ],
  },
  {
    version: '1.8.36',
    date: '16/12/2026',
    items: [
      "O jogo agora mede o FPS de cada partida (média, 1% mais lento e engasgos) e manda junto com o ping no relatório de diagnóstico, para encontrarmos onde ele roda mal e otimizar para esses aparelhos.",
    ],
  },
  {
    version: '1.8.35',
    date: '16/12/2026',
    items: [
      "Veículos mais obedientes: o Lança-Foguetes recua uma vez de um inimigo colado nele, em vez de fugir e girar sem parar; com \"Parar\" ele fica onde está, e uma ordem de atacar alguém colado termina depois do recuo. Veículos parados atirando não giram mais nem dão voltas quando são empurrados pelos vizinhos: ajeitam a posição no lugar.",
    ],
  },
  {
    version: '1.8.34',
    date: '16/12/2026',
    items: [
      "Usina solar: o reflexo do sol nos painéis ficou 15% mais fraco e não ofusca mais a vista de perto.",
    ],
  },
  {
    version: '1.8.33',
    date: '16/12/2026',
    items: [
      "Destruição mais leve e fluida: o dano, o fogo e os blocos que caem dos prédios agora consultam o formato do prédio por um atalho próprio, dezenas de vezes mais rápido. Um bombardeio sobre muitos prédios não trava mais a tela: o estrago aparece aos poucos, um estágio por quadro, e o fogo e os pedaços já sabem onde assentar sem engasgo.",
    ],
  },
  {
    version: '1.8.32',
    date: '15/12/2026',
    items: [
      "Destruição mais satisfatória: os blocos que se soltam dos prédios não param mais no ar. Eles caem na superfície de verdade (telhado, laje ou chão), quicam tombando, deslizam e rolam antes de parar, levantam uma baforada de pó e soltam lascas no choque, e voltam a cair se o prédio de baixo desabar. O prédio que desaba termina com tremor e estrondo.",
    ],
  },
  {
    version: '1.8.31',
    date: '15/12/2026',
    items: [
      "Fogo no lugar certo: as chamas dos prédios nascem no telhado de verdade (antes algumas ficavam no ar, acima do QG, da prefeitura e dos telhados curvos), do lado de onde vieram os golpes. No desabamento o fogo desce junto com o prédio e passa para a ruína; a carcaça do veículo destruído fica no chão enquanto queima. Chama com raiz macia, menos branco e pontas que escurecem; poeira de concreto que assenta, separada da fumaça; e um clarão de lente curto nas explosões grandes.",
    ],
  },
  {
    version: '1.8.30',
    date: '15/12/2026',
    items: [
      "Cidadãos não aparecem mais dentro dos prédios: quem sai do trabalho ou chega para construir num prédio cercado por lotes e outros prédios agora sai pela célula livre mais próxima, em vez de surgir no meio dele (como no portão da fábrica).",
    ],
  },
  {
    version: '1.8.29',
    date: '15/12/2026',
    items: [
      "Prédios agora desabam: ao cair, o prédio treme, tomba para o lado de onde veio o golpe e afunda numa nuvem de poeira, e no lugar fica uma ruína com tocos de parede e entulho por um tempo. Os pedaços que se soltam com o dano caem de verdade: quicam, rolam, param no chão ou no telhado e somem aos poucos. Prédios escuros mostram melhor o estrago.",
    ],
  },
  {
    version: '1.8.28',
    date: '15/12/2026',
    items: [
      "Prédios se deterioram com o dano: a cada 25% de vida perdida aparecem marcas de fogo, buracos, rachaduras, ferragem exposta, telhado afundado e entulho no chão. O estrago fica no lado de onde vieram os tiros, as bombas e os mísseis, e cada prédio quebra do seu jeito. Reparado, ele volta a ficar inteiro.",
    ],
  },
  {
    version: '1.8.27',
    date: '15/12/2026',
    items: [
      "Fábrica de veículos maior: agora ocupa 3×3 células, com o bloco mais largo, quatro dentes de serra no telhado e um pátio na frente do portão por onde os veículos saem. O portão de enrolar volta a aparecer nas fábricas modernizadas.",
      "Vaga do caminhão da caravana refeita: ele estaciona numa célula livre ao lado da estrada que chega ao QG ou à prefeitura, de frente para o prédio, e não mais solto no gramado.",
    ],
  },
  {
    version: '1.8.26',
    date: '14/12/2026',
    items: [
      "Vaga do caminhão da caravana ao lado da estrada: ele sai da pista, estaciona numa baia junto ao QG ou à prefeitura e volta para a estrada na saída. Sem chão livre ao lado, para na estrada como antes.",
    ],
  },
  {
    version: '1.8.25',
    date: '14/12/2026',
    items: [
      "Fábrica de veículos nova: telhado em dente de serra, pórtico amarelo, faixa da sua nação e portão do tamanho dos tanques, sem as miniaturas de veículos no pátio. O portão de enrolar fica fechado enquanto a fábrica produz e sobe quando o veículo fica pronto, e ele sai lá de dentro dirigindo até o lugar dele.",
    ],
  },
  {
    version: '1.8.24',
    date: '14/12/2026',
    items: [
      "Veículos dirigem como veículos: ao receber a ordem de ir para o lado ou para trás, o carro de esteira gira no lugar e só então arranca, e o de rodas faz a curva andando. Ele não desliza mais de lado como se fosse puxado pela posição de destino.",
    ],
  },
  {
    version: '1.8.23',
    date: '14/12/2026',
    items: [
      "Cidadãos e recrutas não atravessam mais prédios nem casas do zoneamento: quando o caminho está bloqueado eles esperam e procuram outro, e quem já estava andando refaz a rota se um prédio novo surgir na frente.",
    ],
  },
  {
    version: '1.8.22',
    date: '14/12/2026',
    items: [
      "Vaga de carga no QG e na prefeitura: o caminhão das caravanas não entra mais no prédio. Ele estaciona numa vaga pintada ao lado da estrada, com a faixa da cor da sua nação, de frente para a porta, e na saída dá ré girando antes de voltar para a estrada.",
      "Recrutas em forma sem invadir os vizinhos: a formação do quartel escolhe o lado com mais espaço livre e nunca ocupa a área de outro prédio, mesmo com muitos recrutas.",
    ],
  },
  {
    version: '1.8.21',
    date: '14/12/2026',
    items: [
      "Veículos com peso de verdade: tanques, blindados, artilharia, lança-foguetes, antiaéreas e o Phalanx móvel aceleram e freiam com o chassi afundando e assentando, inclinam para fora nas curvas, viram com inércia (sem girar de uma vez no lugar) e acompanham o chão: sobem a rampa inclinados, afundam um pouco na lama e não flutuam mais sobre ela.",
      "Rodas e esteiras ligadas ao movimento: cada roda sobe e desce sozinha na suspensão, as rodas da frente dos veículos sobre rodas esterçam na curva, e nas esteiras as rodas de apoio, a roda dentada e a tensora giram junto. No giro parado, uma esteira anda para a frente e a outra para trás.",
      "Cada classe tem o seu jeito de andar (o carro de combate pesado e firme, o blindado leve mais vivo, o caminhão do lança-foguetes balançando mais), o motor vibra de leve com o veículo parado, e os veículos levantam poeira na terra seca e respingam lama no barro.",
    ],
  },
  {
    version: '1.8.20',
    date: '13/12/2026',
    items: [
      "Quedas curtas de conexão não engolem mais as ordens: as ordens dadas nos segundos da queda são enviadas sozinhas quando a conexão volta (sem repetir as que já tinham chegado), e as que ficaram velhas demais aparecem num aviso para você repetir.",
      "Decisões do governo aparecem na hora: orçamento e pesquisa aplicados não voltam mais ao valor antigo por um instante antes de mudar.",
      "Servidor mais liso em partidas grandes: o salvamento automático, que a cada 30 s travava o jogo por um instante, ficou cerca de quatro vezes mais rápido.",
    ],
  },
  {
    version: '1.8.19',
    date: '13/12/2026',
    items: [
      "Painel de conexão (o indicador de ping no topo): nova linha \"Ordens não enviadas\", que conta as ordens dadas enquanto a conexão estava caída ou voltando e que por isso nunca chegaram ao servidor. O servidor também passou a medir quanto tempo cada ordem leva até o resultado sair, para acharmos os atrasos nas partidas de verdade.",
    ],
  },
  {
    version: '1.8.18',
    date: '13/12/2026',
    items: [
      "Soldados mais bem acabados, no mesmo estilo: o ombro deixou de ser uma bola e desce pelo braço, braço e antebraço afinam até o cotovelo e o pulso, o pescoço aparece entre a gola e o capacete, a joelheira assenta no joelho, o bolso da coxa é do tom da calça (só a aba mais escura), o cantil solto nas costas virou uma bolsa presa no cinto e as solas não clareiam mais de lama.",
    ],
  },
  {
    version: '1.8.17',
    date: '13/12/2026',
    items: [
      "Cidadãos e recrutas andam como os soldados: passada de verdade, com o pé firme no chão (sem os pulinhos), cabeça que olha em volta e braços com articulação. O cidadão anda mais solto, com os braços balançando ao lado do corpo e o construtor batendo na obra; o recruta marcha com o fuzil baixo.",
      "Cidadãos e recrutas mais organizados: os recrutas ficam em forma, em fileiras diante do quartel, e os cidadãos à toa se espalham em volta das casas, sem amontoar na porta.",
      "Fuzil nas costas corrigido: o engenheiro e o observador levam o fuzil preso por uma bandoleira, na diagonal por fora da mochila ou do rádio, com a coronha atrás do ombro e o cano para baixo (antes ficava deitado, atravessando a mochila).",
    ],
  },
  {
    version: '1.8.16',
    date: '13/12/2026',
    items: [
      "Soldados com braços de verdade: ombro, cotovelo e pulso dobram conforme a arma, as mãos nunca se soltam dela e a arma fica menos apontada para o chão na marcha.",
      "Bateria Antiaérea redesenhada: lançador maior com seis mísseis, protegido por um talude com sacos de areia, e radar próprio num reboque no canto (o radar não aparece mais dentro do lançador).",
      "Obstáculos antitanque redesenhados: ouriços tchecos de verdade, de pé sobre três pontas, atrás de uma fileira dupla de dentes de dragão de concreto e de uma cerca de arame farpado.",
      "Cabeça e quadril se movem à parte: o soldado olha para o alvo antes de virar o corpo, encosta a cabeça na coronha ao mirar, dá passos ao virar no lugar e cada um tem um jeito próprio de postura e de andar.",
      "Mar mais vivo: as ondas chegam em grupos (umas séries maiores, outras quase lisas), o vento risca a água em manchas mais crespas e mais calmas que andam com ele, e à noite o mar escurece de verdade.",
      "Navios empurram a água: onda na proa, cavado nos costados e o V da esteira na escala de cada casco; a espuma virou uma renda que se desfaz aos poucos, sem as faixas brancas chapadas.",
      "Míssil caindo no mar: clarão que acende a água, coluna d'água em massas que sobem, se abrem e desabam, gotas de vários tamanhos, renda de espuma, ondas de impacto e de recaída, névoa clara (diferente da fumaça) e o mar voltando ao normal devagar. Só aparência, ligada ao impacto que o jogo já tinha.",
    ],
  },
  {
    version: '1.8.15',
    date: '13/12/2026',
    items: [
      "Fogo novo: chamas que tremulam de forma irregular e se inclinam com o vento, fumaça separada da chama (escura e oleosa nos veículos, cinza nas ruínas) e o ar quente ondulando de leve acima do fogo. Veículos destruídos, ruínas e destroços de avião continuam queimando por um tempo e se apagam aos poucos.",
      "Explosões redesenhadas, cada uma do seu jeito: prédios pequenos, médios e grandes (clarão, bola de fogo, poeira de concreto, entulho e ruína em chamas), veículos leves e pesados (o tanque solta um jato de fogo), o lança-foguetes com a munição estourando em sequência, a salva com terra para o alto, o rojão da bazuca com rastro e explosão curta, e drones, aviões e bombardeiros abatidos no ar.",
      "Lançamentos com flare de lente: o míssil do silo acende um flare quente e forte na ignição, e o foguete do Programa Espacial, um flare frio e longo, com anel e reflexos azulados. O flare só aparece com o lançamento na tela, some quando um prédio ou o terreno tapa a chama e é mais discreto de dia.",
    ],
  },
  {
    version: '1.8.14',
    date: '13/12/2026',
    items: [
      "Infantaria corrigida: os três soldados da esquadra agora carregam o mesmo fuzil HK416 (um deles aparecia com a metralhadora das forças especiais).",
      "Navios redesenhados: cascos com proa, costado e popa de verdade, convés, casco pintado abaixo da linha d'água e luzes de navegação à noite. Cada classe se move do seu jeito: a lancha é ágil, e o porta-aviões vira devagar.",
      "Centro de Comando redesenhado em todas as eras (pódio, alas, bloco central, torre de comando e mastro) e mais resistente: 1850 de vida (era 1500).",
      "Força aérea redesenhada: caças, bombardeiro, drones e cargueiros ganharam modelos novos, com asas de perfil real, camuflagem e trem de pouso (estacionados, agora apoiam nas rodas). O C-5 tem modelo próprio, e cada classe voa do seu jeito: o caça vira rápido e inclina muito, e os pesados têm inércia.",
    ],
  },
  {
    version: '1.8.13',
    date: '13/12/2026',
    items: [
      "Soldados redesenhados: sem rosto à mostra, cada um com máscara ou balaclava, capacetes e coberturas variados, roupa em camadas e materiais diferentes (tecido, borracha, placas rígidas e metal).",
      "Espião com chapéu no tamanho certo e um andar furtivo novo: joelhos dobrados, passos curtos e macios, sempre olhando por cima dos ombros.",
      "Armas refeitas a partir de fotos: CZ BREN 2 das forças especiais com mira holográfica e lupa, HK416 da infantaria com guarda-mão de fendas e miras rebatíveis, e um lança-rojão novo de desenho próprio no antitanque (o municiador leva os rojões em estojos selados). Metal, polímero e borracha agora se distinguem.",
    ],
  },
  {
    version: '1.8.12',
    date: '13/12/2026',
    items: [
      'Mar vivo: os navios agora flutuam de verdade nas ondas, subindo e descendo com o mar, inclinando nas curvas, e os grandes balançam menos que os pequenos. O mar fica mais calmo perto da costa e mais bravo em alto-mar, na chuva e na tempestade.',
      'Esteira de espuma que segue a rota do navio, faz a curva junto com ele e some aos poucos, com as ondas em V dos lados. Submarinos mergulham e emergem: submersos aparecem como uma sombra com rastro de bolhas, e ao subir a água ferve em volta.',
      "Explosões no mar viram explosões na água: coluna de água, borrifo e anéis na superfície; debaixo d'água, a superfície estufa antes da coluna branca subir. Submarinos disparam torpedos com rastro, e navios destruídos adernam e afundam.",
      'Soldados com animação nova: a passada acompanha a velocidade, o pé fica plantado no chão e a arma balança com o corpo. Bonecos de formas mais lisas e fuzis HK416 e CZ BREN 2 refeitos a partir de fotos.',
    ],
  },
  {
    version: '1.8.11',
    date: '10/12/2026',
    items: [
      'Obrigado, CommanderChad, Fireknight886 e SeaMan! Vocês estão com a gente desde o começo, de outro país e sem nos conhecer, testando, mandando feedback e trazendo amigos. Como homenagem, cada um ganhou uma estátua no jogo: são os fundadores deste mundo.',
      'Estátuas dos fundadores nas construções Cívicas, em qualquer era (3.500 de pedra e um pouco dos outros recursos, 4×4, uma de cada por nação): a Estátua do Comandante (homenagem a CommanderChad), a Estátua do Cavaleiro (homenagem a Fireknight886) e a Estátua de Poseidon (homenagem a SeaMan). Ao clicar numa delas, a legenda mostra o nome do homenageado.',
      'Cada estátua enfeita a cidade: casas e comércios surgem mais rápido em volta dela. E na área dela (10 células), a Estátua do Comandante faz a Base Militar treinar tropas 20% mais rápido, 30% mais barato e com 10% a mais de vida; a do Cavaleiro faz o mesmo na Fábrica de Veículos e a de Poseidon, nos navios do Porto.',
    ],
  },
  {
    version: '1.8.10',
    date: '10/12/2026',
    items: [
      'Correção: em partidas longas, o jogo podia travar quando aparecia infantaria modernizada, e ao voltar para a partida surgia um erro de WebGL cujo único botão rendia a sua nação. Está corrigido. Desculpe a quem perdeu partidas por causa disso.',
      'Se a partida não carregar na tela, use Recarregar: você volta para a mesma partida e a sua nação continua no jogo. Abandonar agora pede confirmação e avisa que conta como derrota.',
    ],
  },
  {
    version: '1.8.9',
    date: '08/12/2026',
    items: [
      'Tremor de câmera nas explosões quando a câmera está perto: na visão aproximada uma explosão ao lado sacode a tela, no zoom normal só as grandes mexem um pouco e de longe nada muda (desliga com Movimento reduzido).',
      'Som do teclado do QG (e dos outros escritórios) mais baixo, pela metade.',
    ],
  },
  {
    version: '1.8.8',
    date: '08/12/2026',
    items: [
      'Tiros e explosões com pós-processamento de som: de longe perdem o agudo, ganham eco do terreno e reverberação e chegam um instante depois do clarão; de perto ficam secos e encorpados.',
      'Explosões, impactos de míssil e canhões pesados ganharam um subgrave que se sente no peito (melhor com fone ou caixa com grave).',
      'Flare de lente nos disparos, explosões e incêndios: um raio de luz horizontal sobre o clarão, discreto de dia e marcante à noite.',
      'Prédios muito danificados pegam fogo antes de cair: abaixo de 60% da vida surgem chamas no telhado, que crescem e se espalham até a ruína, com brasas, fumaça preta e luz tremulando em volta.',
      'O fogo se reflete na água numa faixa alaranjada que treme com as ondas, e à noite os incêndios iluminam o chão e os prédios próximos.',
    ],
  },
  {
    version: '1.8.7',
    date: '07/12/2026',
    items: [
      'Soldados andam sem pular: passada mais longa e no ritmo da tropa, quadril firme e a perna de apoio dobrando o joelho para o pé ficar no chão.',
      'Armas redesenhadas a partir de referências reais: o fuzil da infantaria segue a forma do HK416 e o das forças especiais a da CZ BREN 2, com supressor, mira e lanterna.',
      'Antitanque com lança-rojão no formato do RPG-7, no tamanho certo (antes era maior que o soldado), apoiado no ombro com as mãos nas duas empunhaduras. O municiador leva as granadas do mesmo desenho.',
      'Drone de ataque no piloto automático: mergulha em linha reta e explode no alvo cerca de 1 segundo depois de chegar (antes podia ficar rodando em volta do ponto), e trava na tropa inimiga que estiver ali, mesmo se ela andar.',
      'Sombras dos drones corrigidas: o drone de vigilância do QG projeta a sombra com a forma dele (antes era um retângulo escuro) e a sombra do drone de ataque e dos aviões ficou macia.',
    ],
  },
  {
    version: '1.8.6',
    date: '07/12/2026',
    items: [
      'Torneio diário: a partida começa às 20h05 de Washington, com 5 minutos de tolerância depois do horário. A sala continua abrindo às 19h45.',
      'Chegou atrasado? Até 7 minutos depois do início você ainda entra pelo cartão do torneio, no lugar de um bot e com o país dele.',
      'No torneio a vitória é só por eliminação, e a IA é sorteada entre Fácil e Normal a cada sala.',
    ],
  },
  {
    version: '1.8.5',
    date: '07/12/2026',
    items: [
      'Torneio diário: todo dia às 20h de Washington (22h em Brasília agora; 21h de março a novembro, no horário de verão dos EUA) há uma partida marcada. Inscreva-se pelo cartão do torneio no menu a qualquer hora do dia; ele mostra o horário no seu relógio.',
      'A sala do torneio abre 15 minutos antes: entre, escolha o país e converse no canal. A partida começa sozinha no horário, com salas de até 4 comandantes e bots completando as vagas.',
      'Lembrete: o botão Agenda põe o torneio no seu calendário (Google, Apple, Outlook) com aviso 15 minutos antes, e o navegador avisa quando a sala abre.',
      'O cartão mostra quem já se inscreveu e quem venceu o torneio do dia anterior.',
    ],
  },
  {
    version: '1.8.4',
    date: '06/12/2026',
    items: [
      'Veículos militares redesenhados, mais encorpados: blindado de 8 rodas com torre aberta e comandante na escotilha, artilharia autopropulsada com torre fechada de verdade e antiaérea com radares e canhões nas laterais.',
      'As peças da modernização (blindagem, rádio, ótica térmica, motor, telêmetro) agora ficam presas ao casco e à torre de cada veículo, sem nada flutuando.',
      'Espião novo: sobretudo, chapéu e maleta, e anda como os soldados.',
      'Teclas da câmera: W A S D Q E só movem e giram a câmera. A visão da rede elétrica passou para P, o engenheiro para C e o submarino para U.',
      'Prefeitura: o chafariz não acende mais como janela à noite, os relógios das laterais ficaram no lugar e a fachada ganhou balaustrada, muretas e bancos.',
      'Estrada diagonal: casas e lojas não nascem mais nas células que a pista corta pela quina.',
      'Bomba nuclear: o cogumelo foi refeito, com chapéu que rola, base escura com brilho de fogo que esfria até o cinza, coluna de fumaça em espiral, colar de condensação e dispersão com o vento.',
    ],
  },
  {
    version: '1.8.3',
    date: '06/12/2026',
    items: [
      'Soldados redesenhados: corpo com colete, bolsas, capacete e mochila, e armas com as proporções reais (fuzil, metralhadora, lança-rojão, carabina com supressor).',
      'Movimento novo da infantaria: o joelho dobra a cada passo, a arma desce na marcha e sobe para mirar, o tronco vira para o alvo e cada soldado dá o seu tiro, com coice.',
      'Esquadras com funções: a infantaria leva um metralhador, o antitanque um municiador com rojões nas costas, os engenheiros o detector de minas e a pá, o explorador o binóculo.',
      'Efeitos de imagem nas Configurações: ligue ou desligue cada um (oclusão de ambiente, feixes de sol, brilho, cor cinematográfica, vinheta, nitidez e efeito miniatura), em qualquer qualidade gráfica.',
      'Placa de vídeo: o jogo agora pede a placa dedicada em todas as telas (antes o globo do menu pedia a integrada). As Configurações mostram a placa em uso e, se for a integrada, como trocar no Windows e no painel da NVIDIA.',
    ],
  },
  {
    version: '1.8.2',
    date: '05/12/2026',
    items: [
      'Reparo por cidadãos: selecione até 4 civis e clique com o botão direito numa construção sua danificada. Eles vão até lá e consertam.',
      'Cada cidadão conserta 1/4 do ritmo; com 4, a vida inteira volta em metade do tempo de obra do prédio (mínimo de 20 s).',
      'O reparo custa um quarto do valor do prédio, pago aos poucos; sem recursos, ele espera.',
      'No painel do prédio danificado há o botão Reparar, que chama os cidadãos livres mais próximos sem precisar selecioná-los.',
      'A IA também repara as construções danificadas longe da linha de frente.',
    ],
  },
  {
    version: '1.8.1',
    date: '05/12/2026',
    items: [
      'Capital ocupada: QG destruído não elimina mais na hora. Se o país ainda tem tropas ou cidades, tem 3 minutos para retomar o QG levando tropas até ele.',
      'Um contador no topo da tela mostra o prazo para quem perdeu a capital e para quem está em guerra com ele.',
      'Domínio terrestre: bomba nuclear, míssil e ataque aéreo não destroem QG nem prefeitura por completo. Para tomar, é preciso infantaria atacando junto.',
      'Capital ocupada não produz nada até ser retomada; retomada, volta com um quarto da vida.',
      'A IA segue a mesma regra: leva infantaria para ocupar a capital inimiga e a segura até o fim do prazo.',
    ],
  },
  {
    version: '1.8.0',
    date: '05/12/2026',
    items: [
      'Chat com abas: Todos e Aliados (no modo time, Time). A mensagem vai só para quem está na aba escolhida.',
      'Chat de voz na sala e na partida, com os canais Todos e Aliados (ou Time). Entre, troque de canal e saia quando quiser.',
      'Botão para mutar o microfone e, com o chat fechado, os controles da voz ficam ao lado do botão do chat.',
      'O canal do seu time é só do seu time: quem não é aliado não lê as mensagens nem entra na conversa.',
    ],
  },
  {
    version: '1.7.0',
    date: '24/11/2026',
    items: [
      'Salvar e sair: no menu de pausa, guarde a partida e continue outro dia pelo menu, em "Partidas salvas". Vale por 30 dias, até 5 partidas por jogador.',
      'Contra a IA, salva na hora. No multijogador, todos os comandantes aceitam; ao reabrir, a partida espera todo mundo entrar e ninguém perde por ausência.',
      'Quem reabre uma partida salva avisa os outros comandantes que estão no menu.',
    ],
  },
  {
    version: '1.6.4',
    date: '23/11/2026',
    items: [
      'Espião (quartel, era 3): o inimigo só o vê bem de perto. Parado perto das construções dele, mostra o que está sendo produzido; em guerra, sabota uma usina por um minuto.',
      'Veja a sua rede elétrica (tecla E ou na roda de ferramentas): estradas que levam energia, prédios com e sem luz e quanto cada rede gera e consome.',
      'Alerta de apagão: diz quanto falta de energia, onde, e oferece construir a usina certa ou subir o nível da eólica e da solar.',
      'Eventos globais: crise do petróleo, inverno rigoroso e alta das commodities mudam a economia de todos no meio da partida (o anfitrião pode desligar na sala).',
      'Ranking da temporada: todo mês, quem tem conta disputa o topo; os três primeiros do mês passado ganham título de Marechal, General e Coronel.',
      'Convide amigos por link: no lobby, "Copiar convite" gera um endereço que leva direto para a sala.',
      'IA mais esperta: usa drones de ataque, faz estradas na diagonal e em túnel e manda dinheiro a aliados em guerra.',
      'Relatório de fim de partida com caixa, energia gerada e abates nos gráficos.',
    ],
  },
  {
    version: '1.6.3',
    date: '23/11/2026',
    items: [
      'Estradas na diagonal: arraste na diagonal e a pista sai inclinada e contínua, levando energia, caminhões e caravanas.',
      'Túneis: a estrada atravessa montanhas e rochas por baixo, de uma ponta a outra (custa 3 vezes mais).',
      'Mais suprimentos: Refinaria e Siderúrgica rendem suprimentos enquanto trabalham, e cada indústria do zoneamento também.',
      'Envie dinheiro do caixa para um aliado, na mesma janela de enviar recursos.',
      'Parque Eólico e Usina Solar sobem até o nível 5: +40% de energia por nível.',
      'Correções: drone em FPV revela a área e não fica girando ao sair; o saldo do caixa não pula mais; construtores não nadam até ilhas; pesqueiro sem botões de ataque; plantação e poça de petróleo não aparecem mais sobre a estrada.',
      'O Guia do Comandante foi atualizado com tudo isso.',
    ],
  },
  {
    version: '1.6.2',
    date: '23/11/2026',
    items: [
      'Servidor novo e bem mais forte: o multijogador e as partidas longas não ficam mais lentas por falta de máquina.',
      'Se o servidor principal sair do ar, o jogo passa sozinho para um servidor reserva e volta quando ele voltar. A partida em andamento continua do último salvamento.',
      'Obrigado a quem apoia o projeto: é assim que o jogo ganha servidores melhores.',
    ],
  },
  {
    version: '1.6.0',
    date: '22/11/2026',
    items: [
      'A partida contra a IA agora roda no seu aparelho: sem lag, sem quedas e sem depender do servidor. Se a internet cair no meio, a partida continua.',
      'Recarregou ou fechou o navegador? Ao abrir o jogo, a partida contra a IA volta de onde parou.',
      'O histórico e as medalhas do perfil continuam contando as partidas contra a IA.',
      'Se o aparelho esquentar em partidas longas, dá para voltar a jogar contra a IA no servidor em Configurações.',
    ],
  },
  {
    version: '1.5.5',
    date: '22/11/2026',
    items: [
      'Mísseis e aviões agora seguem a trajetória calculada no seu navegador: voam lisos do lançamento ao alvo, sem parar e pular no ar, e o servidor só corrige quando algo muda no caminho.',
      'Tropas e veículos andam sem trancos mesmo quando o servidor fica sobrecarregado em partidas longas.',
      'Servidor até 28% mais rápido em batalhas com muitas tropas, com exatamente o mesmo resultado.',
      'Nas partidas longas o servidor atual ainda pode chegar ao limite e deixar a partida mais lenta. É para isso que pedimos ajuda no Patreon: servidores melhores.',
    ],
  },
  {
    version: '1.5.4',
    date: '22/11/2026',
    items: [
      'Corrigida a queda que mandava para a tela de login no meio da partida: ao reconectar, o jogo às vezes tirava o jogador da conta. Agora ele volta direto para a partida.',
      'Corrigida a tela preta ao voltar para uma partida em andamento.',
      'Sumiu o aviso "Mensagem inválida" que aparecia ao recarregar a página durante a partida.',
    ],
  },
  {
    version: '1.5.3',
    date: '21/11/2026',
    items: [
      'Obrigado, CrowdGoesWildWoooo e a comunidade do r/strategygames, pelos comentários sobre a interface poluída. Esta versão nasceu deles.',
      'Interface compacta: o mapa fica livre. Construir, Pesquisa, Nação, Diplomacia, Comércio e Globo estão na roda de ferramentas, no canto de baixo à direita (B abre o Construir).',
      'O painel de comando só aparece quando há algo selecionado, e no celular os controles de toque começam recolhidos.',
      'Guia do Comandante atualizado, agora em português, inglês e espanhol: embarque em navios, paraquedistas do C-5 Galaxy, minas, rodovias, pactos, orçamento novo e reconexão. Baixe em PDF pelo botão Manual do menu.',
      'Manual de cartões revisto, com um cartão novo: mar, ar e estradas.',
    ],
  },
  {
    version: '1.5.2',
    date: '21/11/2026',
    items: [
      'Obrigado, Fireknight886 e SeaMan, por contarem o que aconteceu nas partidas de vocês. Os relatos levaram a todas as correções desta versão.',
      'Conexão bem mais leve: o jogo usa até 35% menos internet numa batalha grande, e até 70% menos quando a câmera está longe da luta.',
      'Ao cair e voltar, o jogo recebe só o que mudou enquanto você estava fora, sem baixar o mapa inteiro de novo.',
      'Mais folga para celulares e computadores mais simples: as mensagens do servidor são lidas fora da parte que desenha o jogo.',
      'Se os gráficos falharem no seu aparelho, o jogo passa sozinho para o modo leve, avisa e deixa voltar nas Configurações. A tela de derrota agora diz quando foi por ficar tempo demais desconectado.',
    ],
  },
  {
    version: '1.5.1',
    date: '20/11/2026',
    items: [
      'Obrigado, Fireknight886, por avisar das quedas nas partidas longas com os amigos. Foi o seu relato que nos levou a estas correções.',
      'Quedas de conexão corrigidas em parte: quem reconecta não é mais tirado da partida por engano, e uma falha passageira no login não desconecta mais ninguém da conta.',
      'Entre jogadores, quando alguém cai, a partida pausa por até 90 s, e há 3 minutos para voltar antes de perder por abandono.',
      'Partidas longas e cheias ainda podem cair. Em breve vamos migrar para servidores melhores.',
    ],
  },
  {
    version: '1.5',
    date: '16/11/2026',
    items: [
      'Orçamento de verdade, como num jogo de cidade: impostos residencial, comercial e industrial e sete áreas (Defesa, Infraestrutura, Educação, Saúde, Segurança, Pesquisa, Assistência) de 50% a 150%, cada uma com custo por dia e efeito no mapa.',
      'Todos os países começam iguais: nada de vantagem pelo PIB ou pelo gasto militar reais. Fica o bônus único de cada país.',
      'O PIB e a aprovação vêm do que acontece no mapa; sem caixa, o orçamento corta as áreas em vez de ficar negativo.',
      'Menu inicial novo, com o globo em tela cheia, os modos em cartões e as novidades à vista.',
      'Acordos comerciais no Globo de verdade: até 4 por país, as potências pedem relação antes e a IA não assina mais com todo mundo.',
      'As novidades de cada versão aparecem uma vez ao entrar no jogo.',
      'Lobby redesenhado: tudo numa tela só, com o código da sala em destaque, quem já está pronto e abas no celular.',
      'O anfitrião escolhe a vitória: só por eliminação ou também por domínio territorial.',
      'Colônias: funde uma prefeitura em terra neutra levando uma tropa ou navio até lá (ilhas desabitadas do Arquipélago).',
      'Prefeituras agora podem ser demolidas.',
      'Silo de mísseis com o dobro do alcance; ogiva nuclear pela metade do custo.',
      'Barra de recursos e abas do painel nacional rolam com a roda do mouse, arrastando ou pelas setas.',
      'Rede bem mais leve: o servidor manda só o que mudou, e tropas, aviões e mísseis andam sem travar.',
      'Estradas inimigas só aparecem depois de vistas (névoa de guerra).',
    ],
  },
  {
    version: '1.4',
    date: '11/11/2026',
    items: [
      'Nova interface Sala de Situação: painéis de comando, cores fixas por recurso, ícones no lugar dos emojis, Globo e painel nacional redesenhados.',
      'Tutorial narrado em português, inglês e espanhol: aprenda o jogo em uns 15 minutos.',
      'Diplomacia no mapa: contato só depois do encontro, modo times, pactos de não agressão e alianças, envio de recursos e tropas a aliados.',
      'Ogiva nuclear no mar levanta um tsunami, com sirene de alerta, que atinge navios e costas.',
      'Pesqueiro automático no Porto (traz comida) e custo crescente para construir várias do mesmo tipo.',
      'Teto de população de 500 e batalhas maiores, com a simulação mais rápida.',
      'Efeitos sonoros gravados em quase todo o combate, na chuva, no vento e no trabalho dos prédios.',
      'Manutenção do exército bem mais barata.',
    ],
  },
  {
    version: '1.3',
    date: '04/11/2026',
    items: [
      'Zoneamento residencial, comercial e industrial: os lotes privados crescem sozinhos e pagam imposto.',
      'Caixa do país com as receitas e despesas de cada dia; fim da dívida pública.',
      'Comércio entre nações por anúncios e contratos, com rodovias, portos e mercado mundial; as cargas podem ser atacadas.',
      'Marinha: navio de transporte, fragata, submarinos, porta-aviões, cargueiro e L402; C-5 com paraquedistas.',
      'Mapas novos: Oceano Central e Arquipélago, montanhas e mapas maiores.',
      'Combustível: veículos e navios gastam petróleo ao andar.',
      'Alertas mundiais (guerra, era, nuclear, Grande Projeto), sirene de ataque e botões Construir e Demolir.',
      'Água natural, com o mar mais escuro no fundo e rastro dos navios.',
      'Idiomas: inglês e espanhol, escolhidos pela região ou no menu.',
      'Trilha sonora original que muda com a tensão da partida.',
    ],
  },
  {
    version: '1.2',
    date: '31/10/2026',
    items: [
      'KAC — Kaiser Anti Cheat: o servidor decide tudo e confere cada ordem; pausa justa entre jogadores (3 por partida, até 60 s), limites contra abuso, contas protegidas e névoa de guerra mais estrita.',
      'Comunidade: chat entre os jogadores no menu, com filtro de ofensas, denúncia e silenciamento.',
      'Feedback: envie sugestões e problemas direto do menu.',
    ],
  },
  {
    version: '1.1',
    date: '31/10/2026',
    items: [
      'Rede elétrica: carvão das minas, termelétrica, parque eólico e usina solar; a energia anda pelas estradas e quartéis, fábricas e defesas param sem luz.',
      'Salas públicas: navegue pelas salas abertas, entre em uma ou crie a sua, com nome e vagas para jogadores ou bots.',
      'Clima pelos países da sala (neve na Europa, chuvas e tempestades), ciclo de dia e noite e vida no mapa (pássaros e cervos).',
      'Aviões mais realistas: decolagem pela pista, rastros, flares e sons novos de caça, bombardeiro e bombas.',
    ],
  },
  {
    version: '1.0',
    date: '31/10/2026',
    items: [
      'Obras mais lentas e estratégicas.',
      'Base Aérea 4×4 com pista maior e os aviões estacionados no pátio.',
      'Domo de Ferro, Phalanx CIWS, Programa Espacial com lançamento cinematográfico e explosões e sons novos.',
    ],
  },
];
