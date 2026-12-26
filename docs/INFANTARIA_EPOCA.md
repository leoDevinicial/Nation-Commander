# Infantaria da Grande Guerra (23/12)

Tropas a pé do modo Grande Guerra, pela imagem de exemplo do responsável (soldado de 1914 e soldado de 1939). Tudo em
`src/game/render/models/epochSoldier.ts`; os kits de `soldiers.ts` chamam `epochKit` quando há farda da época.

## 1. O que muda e o que não muda
- **Não muda:** esqueleto, marcha, mira, coice, queda e regras. O jogo normal e o Deserto ficam iguais (mesmas chaves de modelo).
- **Muda:** farda lisa facetada (sem camuflagem), gola de lapela, correame em Y, cartucheiras, bornal, cantil, luvas escuras.
- **1914:** mochila de couro com manta, perneira enrolada ou bota; capote em França, Bélgica, Romênia, Sérvia e Rússia (a aba
  é presa à coxa, abre na frente e acompanha o passo).
- **1939:** cartucheiras triplas, marmita, rolo no cinto e estojo da máscara. **Só aparece com a virada de era**; armamento
  e detalhes de cada país ainda serão escolhidos pelo responsável.
- **Nenhum símbolo** (os emblemas dos capacetes da imagem saíram). Sem olhos, boca ou pele: placa lisa na máscara.
- Cor da nação: faixa do capacete, braçadeiras nos dois braços e rolo da mochila, para ler de cima.
- O espião segue de sobretudo e chapéu.

## 2. Países
`EPOCH_UNIFORMS[1 | 2]`: capacete, cor da farda e opções (capote, bota, correame). Cores de tom aproximado, não medidas.

| Capacete em 1914 | Países |
|---|---|
| Aço com crista | França, Itália, Bélgica, Romênia, Grécia, Sérvia |
| Aço com saia | Alemanha, Áustria-Hungria, Bulgária |
| Prato de aba larga | Reino Unido, Estados Unidos, Canadá, Portugal |
| Gorro de pelo | Rússia, Finlândia |
| Turbante de pano armado | Otomano |
| Feltro de aba dobrada | Austrália |
| Gorro de quatro pontas | Polônia |
| Quepe | Japão, Brasil, China, Sião, Espanha (cáqui de 1914; o capacete de aço só veio depois da guerra) |
| Gorro de feltro claro | Albânia (escolha provisória) |

A farda segue o **dono** da tropa: `setEpochArmies` recebe os países por vaga no começo da partida e a chave do modelo ganha
`~w1-FRA`. Vale para tropa, recrutas do quartel, guarnição do obuseiro, miniaturas e ícone da placa.

## 3. Armas e tiro
- `boltRifle`: em 1914 o fuzil curto britânico escolhido. A versão provisória de 1939 deixou de ser usada em 25/12.
- `mosinRifle` (25/12): **Mosin-Nagant 91/30 com luneta PU**, do atirador de 1939, igual para todos os países. A foto enviada pelo
  responsável é do 7.62 TKIV 85 finlandês, de 1984–85, sobre a mesma ação; o modelo é o da Segunda Guerra, pelas medidas
  publicadas (sem foto de referência). Ferrolho próprio (`BOLT.scoped`). O som segue o do Mannlicher até haver gravação.
- `stg44` (25/12): a arma da **Infantaria de 1939**, igual para todos os países, pelas duas fotos enviadas pelo responsável
  (medidas em pixels da foto, `STG`). Sem as marcações da arma real. Automática: sem ciclo de ferrolho, perfil `assault`, rajada
  de 3 ou 4 tiros a cada 0,11 s (`GameRuntime`). Dano, alcance e cadência da regra não mudam. O som (`stg44`) é provisório, feito
  com tiros que o jogo já tinha. Recrutas de 1939 também. 
- `barRifle` (25/12): **BAR**, das **Forças Especiais de 1939**, igual para todos os países, pelas três fotos enviadas pelo responsável
  (medidas em pixels da primeira, `BAR`). Sem o bipé da segunda foto e sem as marcações da arma real. Perfil `bar`, pesada. **Fogo
  automático contínuo** (`BAR_FIRE`: 7 tiros a cada 0,12 s, que enchem a cadência de 0,85 s; uma rajada emenda na outra). As balas nascem uma
  a uma (`Effects.autoFire`), para não tomar o limite de efeitos do celular. Dano, alcance e cadência da regra não mudam. O som (`bar`) é provisório, feito com tiros que o jogo
  já tinha. **As Forças Especiais ainda não são produzidas no modo:** não estão no arsenal de 1914 e entram com o de 1939.
- `garandRifle` (25/12): **M1 Garand** dos **engenheiros de 1939**, pela foto enviada pelo responsável. Ele escreveu "Carabina M1", que é outra
  arma, menor; vale a foto até ele dizer o contrário. Semiautomático, perfil `semi`, 1 ou 2 tiros. Também é o fuzil do municiador do
  Panzerschreck e o que vai nas costas do explorador, do observador e do sondador de minas. Som `garand` provisório.
- `panzerschreck` (25/12): **Infantaria Antitanque de 1939**, pela foto enviada e pelas medidas publicadas (1,64 m): escudo com janela, aro de
  arame atrás. Dois atiradores e o municiador com dois rojões nas costas (`schreckRocket`). Perfil `schreck`; solta foguete
  (`rocketShot`, sopro atrás do tubo) e o dano chega na velocidade do foguete (`Simulation.warOf`, `shotImpacts(..., war)`). O valor do
  dano não mudou. Descrição própria na tela (`UNIT_TEXT_1939`). Som `panzerschreck` provisório.
- `mannlicherRifle`: Mannlicher M1895 com luneta do atirador de 1914, pelas duas fotos enviadas pelo responsável.
- `antiTankRifle`: fuzil antitanque Godsal pela foto enviada pelo responsável (cano comprido e nu, punho reto de madeira, boca em
  corneta com dois discos, sem bipé), no lugar do foguete, só em 1914. O dano chega na velocidade da bala
  (`shotImpacts(..., 1)`); o valor do dano não mudou.
- Um tiro por soldado, sem rajada; o `heavy_rifle` é a gravação do Godsal enviada pelo responsável; o `bolt_rifle` reaproveita uma que já existia.
- Engenheiro: vara de sondagem no lugar do detector, pá e picareta nas costas.

Orçamento: até 6.300 triângulos por esquadra. Teste em `src/test/soldadosEpoca.test.ts`.

### Traje camuflado do atirador de 1914 (25/12, pelas fotos do traje do Musée de l'Armée enviadas pelo responsável)

`render/models/epochSniper.ts`. O atirador e o observador da Primeira Guerra trocam a farda do país pelo macacão camuflado francês
de 1914–1915. É o mesmo para todos os países (decisão nossa, como nos veículos) e fica um modelo só na memória (`sniperArmy`,
chave `w1-traje`); 1939 e o jogo normal não mudam. Era peça experimental de atirador, não farda de regulamento.

- **Das fotos:** macacão largo com capuz, três aberturas debruadas, frente do capuz solta sobre o peito, carreira de botões, bolso no
  peito, faixa do mesmo pano amarrada na cintura, corpo cinza-esverdeado salpicado, mangas mais pardas, pernas franzidas no
  tornozelo e sapato escuro. Sem folhas, galhos nem fios. A jaqueta de Guingot ficou de fora: é outra peça.
- **Decisão nossa:** cor da nação no lenço (atrás e dos lados) e nas braçadeiras; cartucheiras e bornal; remendo e joelhos gastos.
  As aberturas são fundos escuros: nem olho, nem boca, nem pele. O observador não leva mais o fuzil nas costas, que escondia o traje.
- **Tecido:** o pano é uma superfície calculada (`Cloth`): dobras na forma, com costuras e bolsos que acompanham o corpo. A lona sai do
  material, sem textura: `aCamo = PAINTED` (−1) liga em `withCamo` as demãos de tinta, os salpicos, a trama e o relevo das ondas
  (`clothH`), que somem com a distância. Nenhuma outra tropa entra nesse ramo.
- 6.226 triângulos na dupla (teto de 6.300). Teste em `src/test/atiradorEpoca.test.ts` (os dois trajes).

### Tarnhemd do atirador de 1939 (25/12, pelas duas fotos e a descrição do responsável)

`render/models/epochSmock.ts`. Atirador e observador da Segunda Guerra vestem a túnica com capuz e véu em Sumpfmuster 43, a mesma
para todos os países, por cima da **calça e das botas da farda de cada um**. O Mosin-Nagant segue.

- **Das fotos e da descrição:** túnica larga de vestir pela cabeça, V do peito fechado por cordão em X, pontas do cordão do capuz,
  aberturas verticais no peito com o avesso claro, cintura franzida com o cadarço verde caído, mangas largas com a faixa do punho,
  forro claro no capuz. Fosca e rústica; **nada de ghillie** (folhas, franjas, fios) nem correias por cima: a estampa é a protagonista.
- **Estampa** (`SWAMP`, −2, em `withCamo`): fundo bege, verde de borda esfumada, marrom de quina viva e o chuvisco de riscos em pé. Os
  centésimos abaixo de −2 deslocam o desenho, para as peças e os dois soldados não se repetirem. A de 1944 tem bordas mais difusas:
  não é esta. As fontes abertas divergem no detalhe; o estudo de Daniel Peterson citado pelo responsável não foi consultado.
- **Rosto facetado sem feições** (25/12, pela imagem do responsável): testa em dois planos, quina do nariz no meio, barba por fazer mais
  escura e queixo largo (`FACE`, `epochSmock.ts`). Sem olho, sobrancelha nem boca. É a **única tropa** com rosto à mostra; o véu escuro
  desceu e pende solto debaixo do queixo.
- Cor da nação no lenço da gola, atrás do cordão, e nas braçadeiras.
- **O pano se move por conta própria** nos dois trajes (saia empurrada pelas coxas, mangas, capuz e véu): `docs/TECIDO_DOS_TRAJES.md`.
- Corte e costura comuns aos dois trajes em `epochCloth.ts`; peças ligadas por `EpochArmy.suit` (`SniperSuit`). Cerca de 5 mil
  triângulos na dupla.

## 4. Equipe de Metralhadora (23/12)
`UNITS.machine_gun` (`epochOnly`), Base Militar, sem pesquisa. Vickers pelas três fotos do responsável.
- **Regra** (`MACHINE_GUN`, a montagem do obuseiro: `Unit.lay`/`aim`, `deploys`, `layTicks`): monta em 3 s e só então atira;
  cobre ±40°. Alvo fora do setor: ergue e vira o tripé (volta a 40% da montagem). Desmonta em metade do tempo antes de andar.
  Parada 3 s sem ordem, monta sozinha virada para onde andou. Montada, não persegue.
- **Força:** montada e de frente, vence três Infantarias; perde para as mesmas três pelo lado ou de surpresa, e para cinco de
  frente (`shared/test/machineGun.test.ts`). Quase não fere veículo nem prédio.
- **Rajada:** `MG_BURST` (8 tiros, 0,115 s), a cadência medida na gravação; o dano entra em quatro partes.
- **Modelo** (`render/models/epochMachineGun.ts`): camisa canelada, tampa e bocal, alimentação e volante de latão, punhos de
  madeira, manivela à direita, três pernas tubulares, fita de lona que sobe da caixa de madeira. Sem inscrição nem emblema.
- **Pose** (`render/mgRig.ts`, chamada pela `UnitVisual.poseSquad`): em marcha, o atirador leva a arma no ombro e o municiador
  leva o tripé e a caixa; montada, o atirador senta atrás, com as pernas em volta do tripé, e o municiador ajoelha à direita, sentado no
  calcanhar (`HEEL`), para a arma aparecer. A caixa sai das costas pelo lado do corpo, nas mãos dele.
  A fita anda um cartucho por tiro. Uma equipe tem ~4,9 mil triângulos.
- **IA:** até quatro por nação, cerca de uma a cada quatro tropas a pé; nunca nos grupos de assédio.
- **Inventado** (as fotos não mostram): o municiador e sua pose, o jeito de carregar, a faixa da nação na caixa. Todos os países
  usam a mesma arma; só a farda muda.
- Teste do desenho: `src/test/metralhadora.test.ts`.

## 5. Animações (24/12)

- **Ferrolho** (`render/boltCycle.ts`, tabela `BOLT` em `models/soldiers.ts`): depois de cada tiro a mão direita larga o
  punho, vai ao manejo, abre, puxa, empurra e volta. O Mannlicher M1895 é de puxar reto (sem levantar o manejo) e o Godsal
  tem curso próprio. O ciclo não muda a cadência nem o dano: é só desenho.
- **Coice só de quem atira**: `UnitVisual.fireSquad(cb, ritmo, quem?)`. Antes os dois homens da equipe antitanque davam o
  coice quando só um atirava (acontecia também no jogo normal).
- **Vapor da Vickers** (`MgRig.steam`, `Effects.vapor`): a camisa de água esquenta a cada tiro e esfria devagar; depois de
  umas três rajadas seguidas ela ferve e solta um fio de vapor perto da boca. Não afeta a regra (não há superaquecimento).
- **Cidadãos de 1914** (`civilianMotion('epoch')`): camisa crua de manga arregaçada, colete de lã e lenço na cor da nação,
  calça escura e boina, no lugar do colete refletivo e do capacete de obra. Iguais em todos os países; a miniatura do
  painel acompanha (`citizenModel(true)`).
- Teste em `src/test/animacoesEpoca.test.ts`.

### Quem cai em combate (25/12, "tom mais sério e cinematográfico")
Cada soldado cai no seu tempo (`soldierFall`, `kneesGive`, `layDown` no `UnitVisuals.ts`): os joelhos cedem, o corpo gira em torno deles
para a frente ou de lado (nunca de costas: o fuzil ficava apontado para o céu) e assenta. Antes a esquadra inteira girava em bloco. Quem leva a metralhadora cai de lado, para a arma
deitar com ele. Ficam 7 s no campo e somem na terra. Nada explode onde só caiu um soldado, e não há sangue. Só no modo; teste em
`animacoesEpoca.test.ts`.

## Ninho de Metralhadora (24/12, pedido do responsável: "a móvel e a torreta", mesma arma e mesmo som)

Construção só do modo (`BUILDINGS.mg_nest`, 1 célula, aba Militares, `epochMgNest.ts`): anel de sacos de areia, estrado, caixas
e a lata de água. A arma **é a da Equipe de Metralhadora** (`UNITS.machine_gun.weapon`: mesmo dano, alcance, rajada e som), e a
dupla que se vê é a mesma, animada pelo `MgRig` (`render/NestCrews.ts`, uma `UnitVisual` por ninho).

- Diferenças: não anda, já nasce montada, atira para todos os lados (a equipe móvel cobre ±40°) e tem 380 de vida (90 a móvel).
- O dano das construções armadas passou a respeitar o tipo do alvo (`targetMultiplier`): 12% contra veículo. Torre e Centro de
  Comando não têm esses números na arma, então nada mudou neles.
- O rumo da dupla vem dos tiros que o jogador vê; o snapshot não ganhou campo. O ninho lembrado na névoa aparece vazio.
- A IA constrói até 3 quando está em guerra. Inventado por nós: vida, custo e o desenho do anel (não há foto de referência).

## Arame Farpado (24/12, pelas duas fotos do responsável; "algo bem farpado mesmo")

Construção só do modo (`BUILDINGS.barbed_wire`, 1 célula, aba Militares e botão do Engenheiro de Combate). Modelo em
`epochWire.ts`: estacas de tronco tortas, fios frouxos em três alturas, voltas soltas, rolos no meio e farpas de quatro pontas,
maiores que as reais para lerem na câmera do jogo (ficam na camada de detalhe e somem de longe).

- **Não fecha a passagem**: ocupa a célula (`Grid.wire`), mas deixa passar (`WIRE`). Inimigo a pé anda a 22%, veículo de roda a
  35%; as próprias tropas e as aliadas, a 75%. O tanque inimigo esmaga a célula enquanto passa (0,35 s em cima dela). O caminho das tropas dá a volta
  quando compensa (`wireCost`) e a linha reta nunca corta por cima do arame (`avoidWire`). Não fecha a saída de quartel nem de fábrica.
- Ninguém atira nele sozinho (só por ordem). Até 60 células por nação. Fora do território, só com o engenheiro por perto.
- O modo de construir continua ligado depois de cada célula; segurar o botão e arrastar faz a linha (`GameRuntime.wireMove`).
- `render/WireLayer.ts` estica os fios entre células vizinhas (uma malha para o mapa) e gira cada célula para não repetir.
- A IA põe até cinco células à frente de cada ninho pronto. Inventado por nós: vida, custo e as velocidades.

## Canhão de Costa (24/12, pelas fotos do responsável: 6 polegadas Mk VII, Bermudas e Forte Newhaven)

Construção só do modo (`BUILDINGS.coast_gun`, 2×2, na beira do mar; lagoa pequena não serve). Modelo em `epochCoastGun.ts`: poço
redondo com mureta larga de concreto, degrau dos carregadores, nichos com granadas, escudo curvo alto e o tubo comprido. A casamata
de concreto da foto de 1943 (Forte Nepean) fica para a Segunda Guerra.

- Só atira em navios (`shipsOnly`), nunca em submarino, tropa ou avião. Alcance 20 (contratorpedeiro 17, encouraçado 21), 130 de dano
  a cada 4 s, 1.100 de vida.
- A peça é desenhada à parte (`render/CoastGuns.ts`): acompanha o navio de outra nação à vista, eleva pela distância, recua no tiro e
  tem três artilheiros que andam pelo degrau. Só usa o que o jogador já vê; nada novo no snapshot. Som: gravação enviada pelo responsável (`coast_gun`).
- A IA faz até dois quando a guerra é por mar. Inventado por nós: números, custo e as granadas nos nichos.

## Canhão de Costa de 1939 (26/12, fotos do responsável)
`render/models/epochCoastGun16.ts`: peça de 16 polegadas (406 mm) M1919 em montagem de barbeta, como a do Fort Duvall, igual para todos
os países. Laje redonda de concreto aberta (sem o poço do de 1914), culatra larga, cano longo e degrau de serviço da guarnição.
- `CoastSpec` (em `epochCoastGun.ts`) guarda o que muda de uma peça para a outra (munhão, boca, recuo, postos, giro e elevação);
  `render/CoastGuns.ts` monta a da guerra do dono e troca na virada.
- **Regras iguais às do de 1914** (alcance, dano, só navios). ~5,6 mil triângulos com a peça.
- **Som provisório:** o tiro ainda é a gravação do canhão de 6 polegadas.

## Espião de 1939 (26/12, foto e texto do responsável)
`render/models/epochSpy.ts`, só na guerra de 1939; em 1914 o espião segue o do jogo. Agente à paisana, que passa por gente do lugar.
- Da foto: paletó aberto escuro, camisa clara, suéter de tricô com decote em V, calça larga com a barra virada, sapato, cachimbo e a mão
  no bolso.
- Do texto: a roupa precisa parecer do país. Cada país tem a sua combinação em `SPY_LOOKS`: chapéu de feltro, boina ou boné chato, cores,
  gravata ou lenço, com ou sem cachimbo. As combinações por país são **escolha de jogo**, não documento histórico.
- Escolha minha: a mala de couro na mão direita, no lugar da pasta do espião do jogo.
- A cor da nação fica na fita do chapéu, na barra e no decote do suéter e na gravata ou lenço.
- Rosto facetado de pele, sem olho, sobrancelha nem boca, como o do atirador de 1939 (`epochSmock.face`). É a segunda exceção à
  regra (escolha minha, a confirmar com o responsável) dos soldados sem rosto: de máscara, um homem à paisana não passaria por ninguém.
- Regras do espião iguais. O paletó e a calça usam o pano com molas (`TECIDO_DOS_TRAJES.md`).

## Metralhadora e Explorador de 1939 (26/12, escolhas do responsável)
**Browning M2 calibre .50** (`render/models/epochBrowning.ts`), na Equipe e no Ninho, igual para todos os países. Medidas da arma real: 1,65 m no
total, cano de 1,14 m, 450 a 600 tiros por minuto (a rajada do jogo, `MG_BURST`, já dá uns 520).
- Cano pesado à mostra, luva perfurada, caixa reta, manivela na direita, punhos de madeira, alça de carregar o cano, tripé com a barra entre as
  pernas de trás, elos de metal e caixa de aço. Refrigerada a ar: sem vapor. A fita entra pela esquerda, então o municiador trabalha desse lado.
- `MachineGunModel` ganhou `tripod`, `side`, `air` e `kick`: a `mgRig.ts` monta as duas armas com a mesma animação.
- **Regras iguais** às da Vickers. Só mudam desenho, traçante (mais forte) e som. O tripé é mais alto que o de verdade, por causa da pose sentada.
- No ninho, a lata de água sai e entram caixas de aço (`epochMgNest(2)`); na virada a dupla e o prédio são refeitos.
- **Som provisório** (`browning_m2`): oito tiros únicos do acervo, mais graves. Falta a gravação própria.

**Explorador** (desenho nosso, sem foto): farda do país com gorro de lã (`EpochHelmet` `knit`) no lugar do capacete, sem capote nem mochila, binóculo com
estojo, porta-mapas, lenço liso na cor da nação e o M1 nas costas. Sem símbolo nem rosto; regras iguais.

Prédios de cidade e de indústria: ficam os de 1914 também em 1939 (decisão do responsável, 26/12).
Teste: `src/test/metralhadora.test.ts`.
