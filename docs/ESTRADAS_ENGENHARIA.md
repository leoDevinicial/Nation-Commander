# Estradas do jogador e Engenharia de Combate

Lote 3 de [`BALANCEAMENTO_E_PROGRESSAO.md`](BALANCEAMENTO_E_PROGRESSAO.md): estradas construídas pelo jogador, o
Engenheiro de Combate, minas antitanque e obstáculos antitanque.

## Estradas

O botão **Estrada** fica na aba Cívicas do Centro de Comando e no painel do Engenheiro de Combate. A construção tem
duas etapas: primeiro o jogador **marca** as células, depois **confirma**.

**Marcar**
- **Clique** numa célula: marca. Clique de novo numa célula marcada: desmarca.
- **Clique e arraste**: marca um caminho em L do ponto inicial até o ponteiro. O caminho vai primeiro pelo eixo mais
  longo e depois pelo outro, sempre em linhas retas, como numa grade de cidade.
- **Toque** (celular e tablet): cada toque marca ou desmarca uma célula.
- As marcações se acumulam: dá para arrastar vários trechos e acrescentar células soltas antes de construir.

**Prévia**
- verde: a célula pode virar estrada;
- cinza: a célula já é estrada;
- vermelho: a célula não pode virar estrada (o painel diz o motivo e quantas ficam de fora);
- branco: a célula sob o ponteiro, antes de clicar.

O painel mostra quantas células serão pavimentadas, a pedra e a verba de obras.

**Confirmar:** o botão **Construir** (ou Enter) pavimenta as células verdes, até 40 por obra. As vermelhas ficam de
fora. A ferramenta continua aberta para o próximo trecho. **Limpar** desmarca tudo e **Cancelar** (Esc) sai. As
células não precisam formar uma linha contínua. A regra é `Simulation.roadPlan`, conferida de novo pelo servidor.

**Aparência:** cada célula vira uma peça de asfalto (`src/game/render/RoadLayer.ts`) que se encaixa pelas vizinhas
(norte, sul, leste e oeste):

| Peça | Como fica |
|---|---|
| Reta | faixa central tracejada; calçada com meio-fio dos dois lados |
| Curva | a faixa central dobra de uma saída para a outra; calçada no lado de fora e no canto de dentro |
| Fim de linha | faixa só até a saída; calçada nos três lados fechados |
| Cruzamento em T e em cruz | faixas de pedestres em cada saída; calçada nos cantos |

As passagens que o mapa gera sobre rios e serras contam como vizinhas: o asfalto encosta nelas sem calçada.

| Regra | Valor |
|---|---|
| Exploração | fora do próprio território, só em célula que o país já viu alguma vez (05/11, KAC-15): a recusa vem antes de qualquer outra checagem, com o mesmo motivo, para não revelar o que há lá. Vale para estrada e rodovia, e para a IA |
| Terreno | planície, solo fértil ou mata, sem construção. Na mata (05/11) a árvore é derrubada: a célula vira planície, a floresta perde a madeira daquela célula e a serraria procura outra |
| Onde | no próprio território; fora dele (terra neutra ou de país em guerra), com um Engenheiro de Combate a até 6 células |
| Custo | 10 de pedra por célula e 0,2% do teto anual da verba de obras por célula |
| Manutenção | 0,004 suprimento/s por célula |
| Efeito | tropas mais rápidas (o terreno Estrada já valia 1,3× e o A* já preferia estradas), comboios rodoviários do comércio e caravanas internas ([`CARAVANAS.md`](CARAVANAS.md)) 30% mais rápidos sobre a estrada |
| Aprovação | moradias (Casa e Prédio Residencial) encostadas numa estrada formam o "bairro pavimentado": até +4 pontos com todas ligadas |
| Produção | coletas (fazenda, serraria, pedreira, mina, poço), Refinaria e Siderúrgica ligadas por estrada contínua ao Centro de Comando ou a uma prefeitura própria produzem **+15%** (`ROAD.productionMul`); o painel do edifício mostra se está ligado |
| Caravanas | só andam por estrada contínua entre o QG e a prefeitura ([`CARAVANAS.md`](CARAVANAS.md)) |

As estradas entram no salvamento e vão para os clientes junto com o território. O cliente desenha as peças de asfalto,
limpa o solo embaixo (`TerrainHandle.repaint`) e tira a vegetação de cima da estrada.

A estrada vale para os dois lados: o inimigo em guerra também a usa.

**Ligação por estrada** (caravanas e bônus de produção, `roadNetwork` e `roadLink` em `shared/sim/caravans.ts`): o
edifício precisa encostar (inclusive na diagonal) numa célula de estrada, e essa estrada precisa chegar ao QG ou a uma
prefeitura pronta do dono por células de estrada vizinhas pelo norte, sul, leste ou oeste, sem atravessar território
de quem está em guerra com ele. Vale a estrada do jogador e a de terra que o mapa gera. A rede é recalculada a cada
segundo de jogo e quando estradas ou fronteiras mudam.

**IA:** liga as prefeituras ao QG e, depois, as coletas e usinas mais produtivas, só em trechos de até 10 células novas e
deixando 200 de pedra de reserva. O traçado evita plantações e prefere planície a solo fértil (ver
[`CARAVANAS.md`](CARAVANAS.md)).

## Rodovia (02/11)

Pista dupla que sai do território sem engenheiro (nunca em país inimigo), liga-se às estradas e rodovias dos outros
jogadores, não leva energia e dá o dobro de velocidade aos caminhões de carga e às caravanas (tropas ×1,7). Regras,
custos e desenho em [`COMERCIO.md`](COMERCIO.md).

## Engenheiro de Combate

O Engenheiro de Combate sai da Base Militar a partir da era Pós-Guerra Fria. Ele é liberado pela pesquisa militar
**Engenharia de combate** (100 suprimentos, 70 ferro, 40 pedra, 35 s).

É uma unidade fraca em combate: 80 de vida e 5 de dano. Suas funções, pelo painel quando há engenheiros selecionados:
- **Instalar mina**: o próximo clique no chão marca o ponto. Shift mantém a ferramenta para várias minas.
- **Estrada**: pavimentar fora do território.
- **Obstáculo Antitanque**: ouriços de aço e sacos de areia, 1×1, 25 pedra e 10 ferro, 350 de vida. Bloqueia a
  passagem. Com o engenheiro por perto, pode ser erguido fora do território.
- **Detectar e remover minas inimigas**: é automático, sem botão (veja abaixo).

## Minas antitanque

As regras ficam em `shared/sim/mines.ts` e os números em `MINE`, em `shared/sim/config.ts`.

**Instalação**
- Custa 15 de ferro e 10 de suprimentos. O limite é de 24 minas por nação.
- O engenheiro mais próximo vai até o ponto e fica 3 s parado instalando, então não dá para minar no meio do combate.
- Uma nova ordem de movimento cancela a instalação e devolve o custo.

**Detonação**
- Só veículos inimigos detonam a mina; a infantaria passa por cima.
- O veículo que passa sobre ela leva 260 de dano. Quem estiver a até 2,2 em volta leva metade.

**Visibilidade**
- O dono vê as próprias minas.
- O inimigo só vê uma mina depois que um Engenheiro ou Forças Especiais dele chega a até 7 dela, ou depois de um
  reconhecimento aéreo sobre a área.
- O satélite do Programa Espacial não revela minas. Elas não são entidades, e o snapshot só envia ao jogador as
  próprias e as que ele já detectou.

**Remoção**
- Um engenheiro inimigo parado a até 1,8 de uma mina que o lado dele já viu a remove em 2,5 s.
- No mapa, o anel em volta da mina encolhe durante a remoção.

**No mapa:** a mina aparece como um disco meio enterrado, com anel na cor da facção (as próprias) ou um anel vermelho
piscando (as inimigas detectadas). A explosão tem cratera, coluna de terra, tremor e som. As mensagens do painel de
eventos são "mina instalada", "mina inimiga removida", "uma das nossas minas foi removida" e "mina detonada".

**Camada geopolítica:** minas que sobram no mapa quando o país não está em guerra com ninguém reduzem a aprovação
nacional (fator "Minas esquecidas no território", −0,25 por mina, até −5) até serem removidas.

## IA

A partir da dificuldade Normal, a IA pesquisa Engenharia de combate depois das armas antitanque. Ela mantém
engenheiros (1 no Normal, 2 no Difícil e no Brutal) e minas na defesa (4, 8 e 12), num arco a 15 e 18 do QG voltado
para o inimigo.

Quando a IA conhece uma mina inimiga a até 40 de um engenheiro dela, o engenheiro mais próximo vai até a mina e a
remove. Os engenheiros também acompanham as ondas e detectam as minas pelo caminho.

## Onde está

| O quê | Onde |
|---|---|
| Regra das estradas, custo e manutenção | `Simulation.roadPlan`, comando `build_road`, `ROAD` em `config.ts` |
| Comboios mais rápidos na estrada | `TradeSystem.moveShipment` |
| Bairro pavimentado e minas esquecidas | `Simulation.pavedHomes`, `theaterStats` (sala), `ROAD_APPROVAL` em `params.ts` |
| Minas | `shared/sim/mines.ts`, comando `lay_mine` |
| Obstáculo fora do território | `BuildingDef.engineerOutside`, `placementError(outsideOk)` |
| IA | `TacticalAI.planEngineers`, `DIFFICULTY[*].engineers/mines` |
| Cliente | `MineLayer`, `RoadPreview`, modos `lay_mine` e `road` no `GameRuntime`, `EngineerButtons` no painel |
| Testes | `shared/test/engineering.test.ts` |

## Correções de 23/11

- **Diagonal (pedido do usuário: "conectada pela quina, vire uma estrada bonitinha na diagonal"):** arrastar na
  diagonal (as duas distâncias ≥ 2, proporção até 2,5) traça uma linha de células que se tocam pela quina (`roadLine`,
  Bresenham). Reto ou quase reto, segue em L.
  - **Regra:** estrada liga pela quina (`ROAD_STEPS`, 8 vizinhas): rede elétrica (`solvePower`), caminhões do comércio
    e caravanas (`roadNetwork`) passam pela diagonal.
  - **Desenho** (`RoadLayer`): célula ligada só pela quina vira pista inclinada (`diagonalTile`): um braço do centro até
    cada quina com saída (`diagonalExits`: a vizinha da quina que não se liga por nenhum dos dois lados), calçada e
    meio-fio dos dois lados e a faixa tracejada; o braço da vizinha começa na mesma quina, e a pista segue contínua.
    Célula reta com uma saída na diagonal ganha só o braço. O solo dessas células fica de terra (sem o quadrado de
    asfalto), e elas não têm poste.
- **Túnel:** a estrada atravessa rocha e minério (`TUNNEL_TERRAIN`), de uma ponta a outra.
  - **Custo:** cada célula vale `ROAD.tunnelMul` (3) células comuns, em pedra e verba; no minério, a célula sai do veio
    (`digOreCell`).
  - **Registro:** a estrada guarda a rocha em `prev` (`isTunnel`); demolida ou destruída, a rocha volta.
  - **Restrições:** nada se constrói em cima (como em toda estrada construída), e o túnel não conta para o zoneamento
    (o lote ficaria dentro da pedra).
  - **Cliente:** o servidor manda o túnel sempre com a rocha no terreno do `match_start` (`terrainFor`). O cliente guarda
    o terreno do começo (`baseTerrain`) e trata estrada sobre rocha como túnel: a montanha e as pedras ficam por
    cima, sem asfalto, e nas bocas fica um portal de concreto (`RoadLayer.portal`). A altura usa o terreno de agora,
    e as tropas dentro do túnel ficam no nível da estrada, por baixo da montanha (somem de vista). O tráfego da
    cidade não entra.
- **Lavoura sobre o asfalto:** a célula pavimentada sai da lista da fazenda (`releaseRoadClaim`), que repõe com outra
  célula fértil ao alcance; salvamentos antigos são limpos ao carregar.
- **Poça de petróleo sobre a estrada:** a decoração da jazida (`TerrainFactory`, `buildOil`) some quando uma estrada,
  lote ou construção passa por cima do centro dela.

## Diagonal em faixa contínua (16/12, 1.8.37)
Feedback com imagem: a pista diagonal era uma placa mais estreita (62% da célula) posta por cima da peça reta, com a
calçada e o meio-fio da reta cruzando por baixo e as pontas soltas na emenda. Agora toda célula com saída pela quina é
desenhada por `RoadLayer.ribbonTile`: faixa do centro até cada saída (meio da borda nas retas, quina nas diagonais) com
o mesmo corte da peça reta (pista de 70%, calçada de 15% e meio-fio de cada lado); entre saídas vizinhas, calçada e
meio-fio dobram em esquadro (`miter`), e o fim de linha fecha com calçada. A vizinha reta encaixa na borda como sempre.
Os polígonos são subdivididos até o passo da malha do terreno (`TessellateModifier`), para o `drape` deitar a faixa
no morro como faz com a placa das retas.
Só visual; teste em `src/test/estradaDiagonal.test.ts`.

## Leito na costa e nas ilhotas (16/12, 1.8.38)

Pedido do usuário: "ajusta o jeito que as estradas ficam na parte de areia da costa e etc, ou quando tem uma leve ilhota
com poça de petróleo, faça que a estrada adapte nela em vez da estrada entrar na areia ou ficar tudo jogado esquisito".

**Causa.** Perto da água, o chão desenhado segue a costa orgânica (`render/coast.ts`): desce em rampa até o fundo, e o
ruído da margem chega a pôr parte de uma célula de terra abaixo da linha d'água. A estrada era assentada em
`GameRuntime.groundHeight` (`reliefHeight`), que não conhece a costa e ainda puxa a altura da água (−0,7) das células
vizinhas: a pista ficava torta, boiava sobre o mar ou afundava na areia. A poça de petróleo ficava numa altura fixa
(0,032), sem olhar o chão: na ilhota rebaixada, boiava ou sumia por baixo.

**Correção** (`render/roadBed.ts`, só visual):
- `TerrainHandle.levelRoads(células)` levanta a malha do chão sob cada estrada (sem os túneis) até o leito (`BED` = 0),
  com um talude que desce `DROP` (0,75) em `MARGIN` (0,6 célula) em volta; nunca rebaixa o que está mais alto (pé de
  montanha). Guarda a altura original e devolve o chão quando a estrada some. Atualiza só as normais em volta e a
  textura de altura do chão que a água usa (`groundTexel`). Chamado no `applyRoads` antes do `RoadLayer.set`.
- `TerrainHandle.heightAt(x, z)` é a altura exata dos triângulos desenhados (`surfaceAt`, mesma diagonal do
  `PlaneGeometry`). `GameRuntime.surfaceHeight` usa essa altura (dentro do túnel segue a conta antiga) para a
  estrada, a prévia da estrada, o trânsito e os veículos sobre a estrada.
- A poça de petróleo é dividida no passo da malha e deitada nessa superfície (`drapeOil`); as estacas que caem sobre
  estrada, lote ou prédio somem.

Teste em `src/test/leitoEstrada.test.ts`.

## Curva na dobra diagonal (2.0.9)

Célula com duas saídas em que uma é pela quina (diagonal reta ou dobra de 45°): o eixo é uma Bézier da borda de uma
saída, pelo centro, à borda da outra (`RoadLayer.curveTile`, `CURVE_SEG` divisões); pista, calçada e meio-fio são faixas
paralelas ao eixo com o mesmo corte das retas, então a vizinha encaixa sem quebra. Antes, o canto em esquadro deixava
um bico do lado de fora da dobra. Os traços da faixa central seguem o comprimento do eixo, no passo das retas (dois por
célula). Cruzamentos com saída pela quina e o "V" de duas diagonais em 90° continuam na emenda em esquadro.
Teste em `src/test/estradaDiagonal.test.ts`.

## Boca do túnel (24/12)

Três defeitos vistos de perto, nos dois modos:
- **A pista sumia antes da boca.** Na borda do túnel a estrada usava a conta antiga de altura e o chão desenhado passava
  por cima da última célula (até 0,15). Agora só o interior do túnel (as quatro células em volta do ponto são túnel) usa a
  conta antiga; a borda segue a malha desenhada.
- **O portal entortava.** Ele era assentado vértice por vértice, como a pista, e deformava na encosta. Agora é uma peça
  reta na altura da pista, com a base enterrada (`BURY`).
- **Pedra no vão.** As pedras da montanha que caem na boca saem (`clearDecorUnderBuildings`); as de cima do túnel ficam.

Na Grande Guerra a boca é um arco de cantaria (`epochTunnelPortal`), no lugar do concreto com faixa amarela e preta.
Teste em `src/test/obrasEpoca.test.ts`.
