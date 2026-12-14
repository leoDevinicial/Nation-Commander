# Vaga de carga das caravanas e formação dos recrutas (14/12, 1.8.22)

Pedido do jogador: o caminhão da caravana saía de dentro do QG e entrava dentro da prefeitura; recrutas de um quartel
atrás de outro prédio formavam em cima dele. As duas correções são **só visuais**: a simulação (`shared/sim/caravans.ts`,
rota, renda e tempo de viagem) não mudou.

## 1. Vaga de carga (`src/game/render/caravanDock.ts`)

- A simulação continua levando a caravana do centro do QG ao centro da prefeitura. O cliente desenha o caminhão
  estacionado numa **vaga** sobre a estrada, do lado por onde ela chega, de frente para a porta, com o para-choque
  colado à borda do terreno do prédio (`bayPoint`: `half + 0,08` e mais meio caminhão, `TRUCK_HALF`). Chegando, o
  caminhão para ali sem salto (a doca começa no ponto da vaga).
- `dockPose(x, y, heading, dock, mem)`: dentro do quadrado do prédio (meia largura + meia célula) devolve a pose na
  vaga (validado numa cena com o QG: nada do caminhão sobre o pódio, nem na manobra); fora, `null` (segue a simulação). O lado (`DockSide`, 8 direções por `snapSide`) é lembrado em `mem` e só
  muda quando o caminhão ainda está longe do centro, então a descarga (rumo 0 na simulação) não gira o caminhão.
- Saída: enquanto o caminhão da simulação vai do centro até a borda, o desenhado dá ré num arco curto girando 180°
  e termina na vaga apontado para a estrada, sem salto (teste).
- Modelo `loadingBay()` em `render/models/logistics.ts`: piso escuro, moldura e hachura amarelas, faixa na cor da
  nação junto ao prédio, dois balizadores e placa. A `CargoLayer` cria a vaga quando aparece um caminhão ligado ao
  prédio (`CargoItem.docks`, montado em `GameRuntime.caravanDocks`) e a remove quando o prédio some.
- Por que não uma garagem no modelo do QG/prefeitura: a estrada é do jogador e pode chegar por qualquer lado; o
  lote 4×4 da prefeitura não tem folga. A vaga nasce do lado certo.

## 2. Formação dos recrutas (`src/game/render/CitizenLayer.ts`)

- `formationSlots(site, cellSize, free, max)`: testa os 4 lados do quartel; cada coluna para no primeiro lugar
  bloqueado (o ponto e as 4 quinas a ±0,3 precisam cair em células livres da grade). Usa o lado com mais lugares
  (empate: a frente, +y) e passa para o próximo quando enche. Até `FORMATION_MAX` (40) lugares, 5 por fileira.
- Sem nenhum lugar livre, um único lugar na porta. Cache por quartel (`formations`), limpo quando a grade muda.
- O recruta olha para fora do lado em que está (`CitizenAgent.formationHeading`).

Teste: `src/test/formacao_doca.test.ts`.

## 3. Cidadãos sem atravessar prédios (1.8.23)

Mesmo com a formação certa, civis e recrutas ainda subiam nos prédios (relato com usina solar):
- `CitizenLayer.route`: quando o A* falhava (destino ocupado, limite de busca), o caminho ficava vazio e o civil ia em
  linha reta até o destino, por cima do que houvesse. Agora o destino ocupado vai para a célula livre mais perto
  (`nearestPassable`), a busca vai até 6000 nós e, sem caminho, o civil fica parado e tenta de novo em 1,5–3,5 s.
- Os lotes do zoneamento não são entidades e não entravam na grade: agora entram como `Grid.blocker`
  (`sync(..., lots)`, as células de `GameRuntime.lotCells`).
- Grade nova (prédio ou lote surgiu): quem estava andando refaz a rota até o mesmo destino (`rerouteAll`).
- Teste em `src/test/citizens.test.ts` ("nunca passa por cima de prédio nem de lote"), que falha no código antigo.

## 4. Baia ao lado da estrada (14/12, 1.8.26)
- A vaga saiu de cima da estrada: `bayPoint` desloca o caminhão para o lado da pista (`DockSide.lat` = +1/−1,
  afastamento `bayOffset` = meia célula + 0,7). O lado é escolhido uma vez por `pickLat`, testando o chão em
  `Dock.free` (dado por `GameRuntime.bayFree`: dentro do mapa, sem água, estrada, lote do zoneamento nem prédio).
- Sem chão livre nos dois lados, `lat = 0`: a vaga antiga, sobre a estrada.
- Nos `BAY_RAMP` (2,6) antes da vaga o caminhão sai da pista em curva suave (smoothstep, rumo pela tangente) chegando,
  e volta a ela saindo; a ré de manobra gira para o lado da baia. Teste: "baia ao lado da estrada... sem salto".

## 5. Vaga por célula (15/12, 1.8.27)
Substitui a baia da seção 4 (que ficava solta no gramado quando a estrada chegava pela quina ou corria ao lado do
prédio). `GameRuntime.caravanDocks` passa as estradas coladas ao prédio (`Dock.roads`, como o `roadRing` da simulação).
Quando a caravana chega a uma delas, `chooseBay` escolhe uma célula livre vizinha dessa estrada e encostada numa borda do
prédio (de preferência com a célula de trás livre) e estaciona o caminhão nela, de frente para o prédio; sem nenhuma,
a vaga fica na própria estrada. Chegando, curva de Hermite da estrada até a vaga; saindo, ré em curva e volta à mesma
estrada. Teste: "chega pela estrada, estaciona na vaga e sai de volta à estrada, sem salto".
