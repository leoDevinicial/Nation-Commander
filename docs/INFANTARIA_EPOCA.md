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
- `boltRifle`: em 1914 o fuzil curto britânico escolhido; em 1939 uma versão provisória com a ponta do cano à mostra. Com
  luneta, é a arma provisória do atirador em 1939.
- `mannlicherRifle`: Mannlicher M1895 com luneta do atirador de 1914, pelas duas fotos enviadas pelo responsável.
- `antiTankRifle`: fuzil antitanque Godsal pela foto enviada pelo responsável (cano comprido e nu, punho reto de madeira, boca em
  corneta com dois discos, sem bipé), no lugar do foguete. Em 1939 ainda é o mesmo, até a escolha da arma da Segunda. O dano chega na velocidade da bala
  (`shotImpacts(..., epoch)`); o valor do dano não mudou.
- Um tiro por soldado, sem rajada; o `heavy_rifle` é a gravação do Godsal enviada pelo responsável; o `bolt_rifle` reaproveita uma que já existia.
- Engenheiro: vara de sondagem no lugar do detector, pá e picareta nas costas.

Orçamento: até 6.300 triângulos por esquadra. Teste em `src/test/soldadosEpoca.test.ts`.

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

## Ninho de Metralhadora (24/12, pedido do responsável: "a móvel e a torreta", mesma arma e mesmo som)

Construção só do modo (`BUILDINGS.mg_nest`, 1 célula, aba Militares, `epochMgNest.ts`): anel de sacos de areia, estrado, caixas
e a lata de água. A arma **é a da Equipe de Metralhadora** (`UNITS.machine_gun.weapon`: mesmo dano, alcance, rajada e som), e a
dupla que se vê é a mesma, animada pelo `MgRig` (`render/NestCrews.ts`, uma `UnitVisual` por ninho).

- Diferenças: não anda, já nasce montada, atira para todos os lados (a equipe móvel cobre ±40°) e tem 380 de vida (90 a móvel).
- O dano das construções armadas passou a respeitar o tipo do alvo (`targetMultiplier`): 12% contra veículo. Torre e Centro de
  Comando não têm esses números na arma, então nada mudou neles.
- O rumo da dupla vem dos tiros que o jogador vê; o snapshot não ganhou campo. O ninho lembrado na névoa aparece vazio.
- A IA constrói até 3 quando está em guerra. Inventado por nós: vida, custo e o desenho do anel (não há foto de referência).
