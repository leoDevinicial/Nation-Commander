# Moradias da Grande Guerra, 1914–1945 (23/12)

Pedido do responsável, com fotos de referência (Berlim, Bruxelas, Gante e uma casa de campo italiana): a Europa não pode
virar uma cidade de prédios uniformes. Casa, residencial e lotes residenciais seguem a **região do país**, em qualquer
mapa, só na Grande Guerra. O jogo normal e o mapa Deserto não mudam.

Código: `src/game/render/models/europeHomes.ts`. Só aparência: nenhuma regra lê o estilo.

## Regiões (`epochStyleOf`)

| Região | Países | O que identifica de longe |
|---|---|---|
| `france` | França | pedra clara, mansarda de ardósia com lucarnas, varanda corrida de ferro |
| `flanders` | Bélgica | tijolo com faixas claras, fachada estreita com empena em degraus, janela de sacada em madeira |
| `central` | Alemanha, Áustria-Hungria (Áustria e Hungria) | bloco de aluguel alto, base rusticada, frontões, portal em arco, torreão de esquina; no campo, enxaimel |
| `britain` | Reino Unido, Canadá, Austrália, Estados Unidos | fileira de tijolo, vergas brancas, janela saliente, chaminés com potes, jardinzinho |
| `east` | Rússia, Polônia, Finlândia, Romênia, Bulgária, Sérvia | casa de troncos com janela entalhada; na cidade, reboco colorido e telhado de chapa |
| `med` | Itália, Grécia, Portugal, Espanha, Albânia |
| `japan` | Japão | na cidade, casa de rua (machiya) com treliça de madeira e telha cinza; no campo, telhado de palha e varanda de tábuas |
| `china` | China | tijolo e telha cinza; casa de pátio com portão no canto; na rua, sobrados de lilong com muro e portal de pedra |
| `siam` | Sião/Tailândia | madeira sobre estacas com terraço; na cidade, sobrado de comércio com portas de tábua e janelas em arco |
| `ottoman` | Império Otomano/Turquia | térreo de pedra e andar avançado; na cidade, tábuas deitadas, sacada fechada e beiral largo |
| `brazil` | Brasil | caiada com varanda e telha de barro; na cidade, porão alto com respiros e platibanda | reboco claro, cantos de pedra, venezianas, telha cerâmica |

### Fora da Europa (23/12)
Pedido do responsável: "não pode ficar exagerado, não pode ter estereótipos, respeito total às culturas". Código em
`render/models/worldHomes.ts` (peças comuns às duas em `epochHomeKit.ts`). Regras:
- São as casas comuns de quem morava lá por volta de 1914, com o mesmo grau de detalhe e a mesma paleta envelhecida das europeias.
- **Fora, de propósito:** templo, santuário, mesquita e igreja (prédio é destruído na guerra), telhado de ponta virada, dragão,
  lanterna, torii, letreiro e qualquer escrita. A cor da nação fica na folha da porta, como em todas.
- O residencial são duas fileiras com uma viela no meio, a forma das nagaya, das lilong e das vilas operárias.
- O estágio 3 (1939) usa o desenho liso comum às outras regiões, com a cor e o telhado de cada país.

Base: artigos da Wikipédia em inglês *Machiya*, *Siheyuan* (portão no canto sudeste, casa principal ao norte), *Shikumen*
(portal de pedra, pátio estreito, sobrados de 1910–1919) e *Traditional Thai house* (estacas, terraço, beiral comprido).
As casas otomanas e brasileiras e os sobrados de Bangkok saíram de conhecimento geral. **As fotos de referência não puderam ser
baixadas** (o Wikimedia recusou por excesso de pedidos): vale o responsável, ou alguém de cada país, conferir.
Simplificações: um país inteiro cabe num só jeito de construir, e isso não representa todas as regiões dele.

## Estágios

O estágio é o da arquitetura evolutiva (`shared/sim/architecture.ts`):

| Estágio | Casa | Residencial |
|---|---|---|
| 1 (1914) | casa do campo com horta, varal e cerca | quarteirão popular, sem enfeite, com pátio, galpão e varal |
| 2 (1914) | casa da cidade ou par geminado | quarteirão ornamentado: 3 a 5 andares, loja, ala lateral, esquina, pátio |
| 3 ou mais (1939) | casa de subúrbio dos anos 1930, com jardim | conjunto habitacional liso em volta do gramado |

Na Primeira Guerra a era trava o estágio em 2. O estágio 3 está pronto e testado, mas só aparece quando existir a virada
para a Segunda.

Os lotes ocupam a frente toda da rua, então vizinhos formam fileira; um em cada quatro é uma casa solta. O cartão
Arquitetura segue valendo: fachada = sacadas, telhado = duas ou quatro águas (mansarda na França), tons = paleta da região.

## Cores (23/12, pedidos do responsável)
Tom vintage e rústico: nem o colorido da primeira versão, nem o cinza da segunda ("parece filtro de preto e branco").
Reboco amarelado, tijolo gasto, telha desbotada, ardósia e madeira velha (`PAL`); molduras em creme envelhecido, perto da
cor da parede. As formas não mudaram. Na época, as paredes ganham manchas de sépia onde o desgaste é maior
(`materials.ts`, bloco `grade`).

O mapa fica acinzentado e levemente quente (`epochUniforms.uEpoch`, `gradeGlsl`): 1 na Grande Guerra, 0 no jogo normal.
Pesa 1 na paisagem e no céu, 0,3 nos prédios, soldados e cor da nação, 0,4 no território. Céu fechado e bruma mais perto
em `EPOCH_SKY`. Fogo, tiros e aviões têm material próprio e não passam por aqui.

## Fábrica de veículos (23/12, imagem de exemplo do responsável)
`render/models/epochFactory.ts`, a mesma para todos os países; só a cor da nação muda. Tijolo em relevo só nos cantos.

| | 1914 (era 1) | 1939 (era 2) |
|---|---|---|
| Parede | tijolo, janelas em arco | concreto com pilares, janelas altas e retas |
| Telhado | três águas duplas com claraboias | as mesmas, com faixas de vidro (acendem à noite) e respiros redondos |
| Chaminé | quadrada, de tijolo | redonda, de concreto |
| Cor da nação | viga do portão e anel da chaminé | faixa no alto das paredes e anel da chaminé |
| Tamanho | menor | um pouco maior em largura, fundo e altura, no mesmo terreno de 3×3 |

- Portão, fachada e laje usam `FACTORY_BAY`: a saída do veículo (`rollOutOfFactory`) é a de sempre.
- Fumaça só com a fila andando (`BuildingModel.smokeWhenProducing`).
- Melhorias com peças da época: nível 3 mais carga no pátio, 6 segunda chaminé, 9 caixa-d'água. Nada moderno.
- Tom `epoch` (`BodyTone`): fosco nas duas eras e sem as peças modernas de era. A de 1939 aparece na partida desde
  26/12: na virada, `BuildingVisual.outdated` refaz os prédios que têm outro modelo na nova guerra (fábrica, Base Militar, porto, Centro de
  Comando, Base Aérea e Canhão de Costa). Quem escolhe o modelo é a guerra do país (`opts.war`), porque a era do jogador fica em 1 no modo.

## Base Militar (23/12, imagem de exemplo do responsável)
`render/models/epochBarracks.ts`, a mesma para todos os países, no **terreno de 3×3 células** (`EPOCH_SIZE`; no jogo
normal segue 2×2; ver a seção do porto), a pedido do responsável. Custo, vida e produção não mudam. ~3,7 a 5,2 mil triângulos.

| | 1914 (era 1) | 1939 (era 2) |
|---|---|---|
| Alojamento | tendas de lona e um barracão de madeira | dois barracões de madeira, um deles comprido |
| Outro | fogueira com panela e troncos | galpão de teto curvo |
| Cerca | mourões e travessas de madeira | arame, com portal na entrada |
| Caminhão | cabine aberta | cabine fechada, três eixos |

- Comuns: torre de vigia, guarita, tenda da enfermaria, mastro com flâmula lisa, caixas.
- **Enfermaria sem a cruz vermelha**: emblema protegido pelas Convenções de Genebra (e o modo não usa símbolos). É a
  tenda branca com a faixa da nação.
- Cor da nação: faixa da torre, guarita, flâmula, enfermaria, galpão e caminhão.
- Melhorias: nível 3 sacos de areia no portão, 6 alvos de treino, 9 mastro do telégrafo.

## Centro de Comando (23/12, imagem de exemplo do responsável)
`render/models/epochHq.ts`, o mesmo para todos os países, nas 3×3 células de sempre (o começo da partida não muda).
~4,2 a 5,2 mil triângulos.

| | 1914 (era 1) | 1939 (era 2) |
|---|---|---|
| Material | pedra amarelada | concreto mais frio |
| Pórtico | colunas redondas | pilares quadrados |
| Telhado | mastro com flâmula lisa e tirantes, chaminé, caixas | torre de rádio, antenas, guarda-corpo, holofote que gira |
| Outro | três janelas sobre o pórtico | garagem com rampa e o caminhão saindo |

- Comuns: terraço murado com escadaria, bloco de dois andares, torre com a sala envidraçada, alpendre lateral.
- **Sem a coroa e sem a estrela da imagem** (o modo não tem símbolos): painel liso na cor da nação no lugar delas.
- Melhorias: nível 3 mais sacos de areia e carga, 6 duas guaritas, 9 faixas compridas na fachada e outra antena.
- As peças de era e os módulos do Centro de Comando do jogo normal (`HQ_ANCHORS`) não entram nele.

## Porto (23/12, imagem de exemplo do responsável)
`render/models/epochPort.ts`, o mesmo para todos os países, com o cais virado para a água.

**Terreno de 4×4 células** (o do jogo normal segue 2×2), a pedido do responsável, porque o mapa Europa é bem maior. O
lado sai de `sizeIn(tipo, época)` ao construir (`EPOCH_SIZE`, `shared/sim/config.ts`) e fica no próprio prédio
(`Building.size`, no snapshot e no salvamento só quando difere): **para um prédio que já existe, usar sempre `sizeOf(b)`**,
nunca `BUILDINGS[b.type].size`. Custo, vida, manutenção e alcance não mudam. Outro prédio pode crescer na época do mesmo
jeito. Teste em `shared/test/epochPort.test.ts`. Medido em 184 bases (23 países, 8 sementes): já no território inicial, o
de 2×2 caberia em 106 e o de 4×4 cabe em 91; nas outras, é preciso ampliar a fronteira até o mar antes.

| | 1914 (era 1) | 1939 (era 2) |
|---|---|---|
| Armazéns | tijolo | concreto claro |
| Guindaste | um, a vapor (caldeira e chaminé) | dois, elétricos, de lança mais longa |
| Trilho | locomotiva de manobra com três vagões | locomotiva, vagão e vagão-tanque entre os guindastes |

- Comuns: cais de pedra com defensas e cabeços, quatro armazéns, farol na ponta (a lente gira), postes, caminhão e carga.
- Os navios da imagem ficam de fora: no jogo eles são de verdade e atracam ali.
- Cor da nação: faixa sob o beiral dos armazéns, casa do guindaste, farol, locomotiva e caminhão.
- Melhorias: nível 3 mais carga, 6 segundo guindaste (1914) ou tanque de óleo (1939), 9 mastro de sinais com
  bandeirolas lisas.

## Base Aérea de 1914 (23/12, texto e fotos do responsável)
`render/models/epochAirfield.ts`, a mesma para todos os países, no terreno de sempre (5×5 células): uma fazenda adaptada.
Sem asfalto, torre envidraçada, luz de pista, concreto ou radar.

- **Campo de grama** irregular, com a faixa de pouso roçada, o rastro das rodas e o círculo e os cantos riscados a cal
  (o círculo é o da foto aérea de Fowlmere). As vagas e o eixo do pouso são os do jogo normal (`AIRBASE_SLOTS`,
  `AIRBASE_RUNWAY`), então voo, pouso e regras não mudam; nada pode ficar em cima deles (há teste).
- **Dois hangares Bessonneau** de lona sobre armação de madeira: teto abaulado, laterais inclinadas, cortinas recolhidas,
  cordas e escoras. **Um hangar permanente** de teto curvo de chapa, contrafortes e portas de correr de madeira.
- **Fila de trás:** casa de fazenda que virou o comando, alojamento, oficina (com uma asa nos cavaletes), telheiro de
  combustível com tambores, caminhão, caixotes, cerca e sebe, ligados por caminhos de terra.
- **Chão em camada própria** (`BuildingModel.ground`, `groundMaterial`): o material das paredes pinta lama perto do solo e
  deixava a grama cinza, parecendo concreto.
- **Cor da nação:** faixa nos hangares, toldo do comando, flâmula lisa e anel da biruta.
- **Melhorias:** nível 3 barraca e mais tambores; 5 mastro de telégrafo sem fio e sacos de areia.
- **Som:** oficina no lugar do jato parado do jogo normal (`GameRuntime.updateProductionSound`).
- **Inventado** (não estava nas fotos): a faixa da nação na lona, a disposição exata das construções e a casa de fazenda,
  que segue a recomendação do texto. A biruta e o telégrafo são da época, mas não vieram das fotos.
- De 7,7 a 8,2 mil triângulos, acima dos ~6 mil de costume, pelo terreno grande; ~1,2 mil somem de longe.

## Base Aérea de 1939 (26/12, foto aérea do responsável)
`render/models/epochAirbase39.ts`, igual para todos os países e só na guerra de 1939; mesmas vagas, pista e regras de sempre.
- Da foto: hangar duplo de telhado claro sobre a laje, alojamentos compridos (um deles na diagonal), bloco branco de telhado plano,
  galpão escuro, pista pavimentada com a volta de taxiamento e a língua de areia ao lado.
- Escolhas minhas: tanques de combustível, caminhão, biruta e a flâmula na cor da nação. Nível 3 ganha caixa-d'água; nível 5, torre de
  controle sobre o bloco branco e uma antiaérea em sacos de areia. Sem letras, números nem símbolos.
- ~5,0 a 5,7 mil triângulos (limite do teste: 8,3 mil, o mesmo da de 1914).

## Hangar de Zepelins (23/12, duas fotos do responsável)
`render/models/epochAirshipHangar.ts`, prédio `airship_hangar`: o primeiro Grande Projeto de 1914, 6×6 células, um por nação, o
mesmo para todos os países. Não existe no jogo normal. Regras do zepelim em `VEICULOS_EPOCA.md`, seção 11.

- **Das fotos:** galpão de seção poligonal, treliça de aço por dentro, faixas de janela no chanfro do teto, piso de tábuas, porta
  pequena clara no fundo, as duas folhas gigantes de topo inclinado abertas para os lados (uma coluna de janelas em cada)
  e o mastro de amarração em tripé sobre rodas. A inscrição da foto ficou de fora.
- **Inventado:** a faixa da nação no teto e nas folhas, a flâmula lisa, o reservatório de hidrogênio, os cilindros, as duas
  casas, o caminhão, os sacos de lastro e a cerca.
- Cerca de 7,1 mil triângulos, acima dos ~6 mil de costume, por ser o maior terreno do jogo.
- O vão da boca e o corredor do dirigível ficam livres (há teste): nada pode ser posto neles.

## Torre, Centro de Pesquisa, Prefeitura e Hospital (23/12)
`render/models/epochCivic.ts`, os mesmos para todos os países, no terreno do jogo normal. Sem imagem de exemplo do responsável: saíram
de pesquisa. Só aparência: custo, vida, alcance e efeito não mudam. ~1,6 a 4,1 mil triângulos. Valem nas duas eras até existir o de 1939.

| Prédio | O que identifica | Base | Inventado |
|---|---|---|---|
| Torre de Vigilância | postes de tronco, três plataformas desencontradas, escadas de mão, cabine de tábuas aberta | fotos do Australian War Memorial: [La Fère, 1917](https://www.awm.gov.au/collection/C339815) (plataformas e escadas) e [Bazentin Wood, 1917](https://www.awm.gov.au/collection/C274032) (cabine) | as das fotos ficam em árvores; aqui a armação é própria. Metralhadora e luneta |
| Centro de Pesquisa | tijolo amarelo, pilastras marrons, empena em frontão, lanternim | [prédio R52 de Farnborough](https://britishlistedbuildings.co.uk/101390502-building-r52-at-former-royal-aircraft-establishment-site-rushmoor-empress-ward), planejado em 1916 para o túnel de vento | o duto do lado de fora (no de verdade fica dentro), as chapas de prova e o laboratório baixo |
| Prefeitura | relógio no eixo, mansarda de ardósia, sacada, torrinha, praça | tipo comum das [prefeituras francesas](https://www.sortiraparis.com/en/what-to-visit-in-paris/history-heritage/articles/340409-why-do-the-town-halls-of-paris-and-ile-de-france-often-feature-a-bell-tower-or-a-small-turret-on-their-rooftops) | não é um prédio real; vale para todos os países |
| Hospital | duas enfermarias compridas com ventilação na cumeeira e varanda com leitos, jardim no meio | plano em pavilhões, de conhecimento geral | a disposição exata |

- **O Hospital usava o modelo de hoje, com cruz vermelha e heliponto.** Agora leva só a faixa da nação, inclusive na ambulância.
- Relógio sem números e coluna de avisos com cartazes lisos. Hélice de duas pás: a de quatro lembraria uma cruz.
- Partes que se mexem: a hélice do túnel e, do nível 6 em diante, as conchas da estação do tempo.
- Melhorias (níveis 3, 6 e 9): torre com sacos de areia, lanterna de sinais e flâmula; pesquisa com tambores, estação do tempo e faixas;
  prefeitura com canteiro, anexo e faixas; hospital com varal, reservatório de água e terceiro andar.
- Fontes de texto lidas só no resumo da busca; as fotos da torre foram vistas. O Wikimedia recusou as buscas por excesso de pedidos.

## Terminal Comercial, Armazém, Refinaria, Delegacia e Escola (23/12)
`render/models/epochTrade.ts`, mesmas regras da seção anterior (iguais para todos, só aparência, ~1,5 a 4,5 mil triângulos). Feitos
só com fontes de texto, lidas no resumo da busca; nenhuma foto vista.

| Prédio | O que identifica | Base | Inventado |
|---|---|---|---|
| Terminal Comercial | mercado de ferro e vidro sobre murada de tijolo, lanternim ventilado; carroças, barracas e os 2 caminhões | [pavilhões de Baltard em Les Halles](https://www.wikipedia.org/wiki/Les_Halles), Paris | portada, escritório da balança, pátio |
| Armazém | três naves de tijolo, porta de carga em cada andar e viga da talha; toras, pedra, ferro e carvão no pátio | conhecimento geral, sem fonte | tudo, como conjunto |
| Refinaria | fileira de alambiques deitados em alvenaria, com fornalha, condensador de tábuas com água e chaminés | [Pioneer Oil Refinery](https://elsmerecanyon.com/pioneerrefinery/refining/refining.htm) (alambiques em alvenaria, tina de madeira) e a bateria de alambiques de [Wood River, 1917–18](https://madison-historical.siue.edu/archive/collections/show/11) | tamanho dos tanques, passadiço, casa de bombas |
| Delegacia | tijolo e pedra, empena na entrada, lampiões e grade; bicicleta no lugar da viatura | delegacias eduardianas tombadas, com lampiões e gradis ([exemplo](https://historicengland.org.uk/listing/the-list/list-entry/1130397)) | a fachada e as bicicletas |
| Escola | bloco central de janelas altas, uma ala de entrada de cada lado, torrinha do sino e recreio | tipo comum do fim do século XIX ([exemplo](https://sah-archipedia.org/buildings/RI-01-WO3)) | telheiro, gangorra, horta |

- Mexem-se: a carga na talha do Armazém e o sino da Escola. A Refinaria solta fumaça pelas duas chaminés.
- A Escola da época não segue o estágio da arquitetura evolutiva (o modelo é um só); a regra dela não muda.
- Coisa escura e baixa clareia com a poeira do material (`mudHeight`): o monte de carvão é alto e quase preto por isso.
- Texto da Delegacia no modo: ronda a pé e de bicicleta (`arsenal.ts`), nas quatro línguas.

## Prédios que ainda usam o modelo de hoje
- **Refeitos em 24/12:** usina a carvão e os sete de `epochIndustry.ts` (fim do doc).
- **Serve como está:** Pedreira de jade.

## Regras de arte
- Nenhum símbolo, letreiro ou bandeira; nada religioso. A cor da nação fica na porta, na barra do toldo e na roupa do varal.
- Sem carro, painel solar ou ar-condicionado.
- Até 6,3 mil triângulos por quarteirão e 2,9 mil por lote com fundos. Relevos de parede não têm verso (`put`, `disc`).

Teste: `src/test/arquiteturaEpoca.test.ts`.

## Rua e termelétrica de 1914 (24/12)
- **Rua** (`render/models/epochStreet.ts`): carroça, charrete, automóvel aberto e furgão no lugar dos carros de hoje
  (`CityTraffic`, mais devagar); caminhão de 1914 e cargueiro a vapor nas caravanas e no comércio (`CargoLayer.epoch`).
  Desenhos do jogo, sem um veículo real de modelo.
- **Estrada** (`RoadLayer`, `EPOCH`): macadame com guia de pedra, sem faixa, sem faixa de pedestre; a rodovia perde canteiro,
  guard-rail e placa.
- **Termelétrica** (`epochCoalPlant` em `epochTrade.ts`): tijolo, duas chaminés e pátio de carvão; igual para todos.
- Comércio por avião bloqueado em 1914 (`modeBlocker`).
- Ainda com o modelo de hoje, entre os que dá para construir em 1914: pedreira de jade e estátuas
  dos fundadores (servem). A estação ferroviária não conta: saiu do jogo em 02/11
  (`buildable: false`) e nunca aparece no modo.

### Cavalos e rodas em movimento (24/12)

As carroças são puxadas a trote (`render/horseGait.ts`): pernas em diagonal, com a pata plantada parada no chão enquanto o
corpo passa por cima, e pelagens variadas. As rodas de carroças e automóveis giram na medida do caminho andado. Tudo em
lote (`CityTraffic`, cinco malhas a mais, só neste modo). Teste em `src/test/animacoesEpoca.test.ts`.

## Indústria e extração de 1914 (24/12, `render/models/epochIndustry.ts`)
Iguais para todos os países, até ~3 mil triângulos, com peças novas nos níveis 3, 6 e 9. Desenho do jogo a partir das máquinas
comuns da época; as buscas por fotos no acervo da Wikimedia não deram resultado, então nenhum copia um lugar real.
- **Siderúrgica:** alto-forno com carrinho no elevador inclinado, três regeneradores de cúpula, casa de corrida e baias de minério.
- **Silo:** torre de grãos de madeira, duas tulhas de aduelas ligadas por calhas e alpendre de descarga.
- **Tanque de petróleo:** chapas rebitadas, dique de terra, escada de madeira, bomba manual e tanque deitado.
- **Serraria:** galpão aberto, serra circular e carro das toras em movimento, locomóvel a vapor.
- **Pedreira:** bancadas de rocha, guindaste de mastro que gira com o bloco, guincho a vapor e telheiro.
- **Mina:** castelete com as duas polias girando, casa do guincho, via com vagonete e caixa de minério.
- **Mina de diamante:** cava em bancadas, andaime com cabos e caçambas, bacia de lavagem que gira.
- **Vaga de carga** (`epochLoadingBay`): chão de pedra, guia de madeira e frades, sem pintura nem placa.
- **Poço de petróleo** (`epochOilWell`): torre de madeira treliçada, balancim tocado por correia pela locomóvel, dornas de aduelas e
  carroça de barris.
- **Fazenda** (`epochFarm`): celeiro de tábuas, casa caiada, cata-vento da água girando, medas de feno, horta e cercado de ovelhas; não
  segue os estágios da arquitetura evolutiva.
- **Universidade** (`epochUniversity`, em `epochCivic.ts`): o prédio do jogo por `buildUniversity(look)`, com as cores trocadas, telhado de
  ardósia com águas-furtadas e chaminés, lampiões, flâmula e um óculo no lugar do brasão. Mudança no modelo do jogo normal vale nos dois.

## Obras de 1914 (24/12, `render/models/epochWorks.ts`)

Segunda busca de erros de época. Desenho genérico da época, sem foto de referência do responsável:
- **Boca de túnel** em arco de pedra (aduelas, cunhais, cornija), no lugar do portal de concreto com faixa de aviso.
- **Guindaste e andaime de obra** de madeira com cabos (`epochDerrick`, `timber`), no lugar da grua amarela.
- **Arame farpado pisado** pelo tanque deita no chão e some depois de 45 s (`FlatWires`). Antes pegava fogo e explodia como
  um prédio (`NO_FIRE` no `GameRuntime`); também não passa mais pelos estágios de dano.

Textos do modo que ainda falavam do jogo de hoje: nomes de tropa e pesquisa nas recusas do servidor (`unitLabelIn`,
`researchLabelIn`), descrição da dificuldade sem mísseis (`difficultyText`), frete aéreo escondido no Comércio e nos
presentes, "Mapa-múndi" em vez de "Globo". Recusas e pedidos de facção foram reescritos sem erro de gênero ou número, e
as listas com quantidade ("9 de suprimentos, 34 de pedra") agora saem traduzidas.

A busca: cerca de 19 partidas simuladas com invariantes (nenhuma quebrada), 417 mensagens do servidor conferidas nas
três línguas, todos os painéis lidos e fotos da cidade inimiga. Em aberto: o visual do
Explorador e a guarnição do Krupp-Daimler. A antena do Centro de Comando de 1914 fica (decisão do responsável, 24/12).

## De frente para a estrada (26/12, todos os modos)

Pedido do responsável: o Centro de Comando, o armazém e os demais ficavam de costas para a estrada inicial. Todo modelo tem a frente em +z;
`render/roadFacing.ts` escolhe o giro do desenho (a simulação não muda):

- vira para o lado em que a estrada encosta; sem nenhuma encostada, para a mais próxima (até 6 células), evitando abrir a porta para a parede do vizinho;
- prédio pronto só se vira quando uma estrada encosta nele e nenhuma chega pela frente; a prévia de construção já mostra o lado;
- vale para os tipos de `FACES_ROAD`. Porto, Canhão de Costa, bases aéreas, silos, minas e defesas mantêm a orientação própria;
- o veículo novo sai pelo portão girado (`rollOutOfFactory`) e a fumaça segue o vento do mapa.

Teste em `src/test/frenteEstrada.test.ts`.
