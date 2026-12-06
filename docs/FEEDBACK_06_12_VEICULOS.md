# Lote de feedback de 06/12: veículos, teclas, prefeitura, estrada diagonal, espião e cogumelo nuclear (1.8.4)

Pedidos de um testador depois da 1.8.3. Cada item diz o que estava errado, o que mudou e onde está o código.

## 1. Peças "voando" no blindado (e nos outros veículos)

**Causa:** os pacotes de modernização (`body_armor`, `composite_armor`, `guided_munitions`, `digital_radio`,
`thermal_optics`, `efficient_engine`) eram caixas soltas posicionadas pela caixa envolvente do modelo inteiro. Antenas,
retrovisores e o comandante na escotilha inflavam essa caixa, e as placas e a ótica ficavam no ar.

**Agora** (`src/game/render/UnitVisuals.ts`, `equipmentParts` e `EquipmentFit`):
- cada modelo é medido uma vez (`equipmentFit`): convés (percentil 92 da altura do casco), laterais só até a altura do
  convés, esteiras e teto da torre por sondagem com raio (`hullTop`, `hullSide`, `turretRoof`);
- as peças são geradas com o kit (`PartBuilder`), na cor de corpo da era (`eraUnitBodyMaterial`, troca junto com a era)
  e no vidro, e ficam em cache por modelo + pacotes (`disposeEquipmentModels` no fim da partida);
- só veículos recebem peças (a infantaria mostra a modernização no próprio uniforme); navios não recebem saia nem escape.

## 2. Veículos mais encorpados

`src/game/render/models/unitModels.ts`:
- **Blindado (`buildApc`):** casco facetado (`convex`) com glacis, placas aparafusadas inclinadas (`sidePlates`), 8 rodas,
  rampa traseira, torre facetada aberta com o comandante (`hatchCrew`), lança-granadas de fumaça e canhão automático.
  Tiraram-se os mastros altos que pareciam peças soltas.
- **Artilharia (`buildArtillery`):** casco de esteira (`trackedHull`) com pá traseira, torre grande fechada que passa da
  traseira (o cano agora sai de um mantelete com fundo), cúpula com metralhadora, portas, cesto de carga.
- **Antiaérea (`buildMobileAa`):** mesma base de esteira, torre com dois canhões em casamatas laterais, radar de busca
  curvo no mastro de trás e domo de tiro na frente.
- Triângulos (padrão / ultra / cinema): blindado 4,2k / 6,7k / 13,8k; artilharia 5,0k / 8,9k / 17,9k; antiaérea
  5,0k / 8,7k / 16,2k (o tanque é 5,4k / 10,1k / 22k).

## 3. Tecla E da câmera

E girava a câmera e também ligava a visão da rede elétrica; com o quartel selecionado, treinava engenheiro. S também
fazia fila de submarino no porto.
- `CAMERA_KEYS` (`GameRuntime.ts`): W A S D Q E nunca viram atalho de produção ou de visão.
- Visão da rede elétrica: **P** (`ToolWheel`). Engenheiro: **C**. Submarino: **U**. Pesquisa "Engenharia de combate": **C**.
- `shared/test/hotkeys.test.ts` garante que nenhuma tropa, prédio ou pesquisa usa essas teclas e que as teclas das
  tropas não se repetem no mesmo produtor. Guia (pt/en/es) atualizado.

## 4. Prefeitura

`src/game/render/models/civic.ts` (`buildCityHallModel`):
- **O defeito:** o espelho d'água do chafariz estava na camada de vidro, que recebe as vidraças e acende à noite; virava
  um quadriculado de janelas acesas no meio da praça. Agora a água é cor chapada no corpo.
- Os mostradores laterais do relógio estavam girados errado e saíam da parede como roda; agora deitam no plano da
  parede, com marcas das horas.
- Polimento: chafariz octogonal com taça em dois andares, jato e bicas, recuado para não encostar na escadaria;
  balaustrada nas alas; muretas com vasos nas laterais da escadaria; bancos de pedra; peitoris e vergas nas janelas
  laterais.

## 5. Estrada diagonal atravessando lote

A pista diagonal (ligação pela quina, `ROAD_STEPS`) corta as duas células do lado da ligação. Os lotes de zoneamento
cresciam nelas e a pista passava por dentro do prédio.
- `ZoneSystem.crossedByDiagonal(i, roads)` (`shared/sim/zoning.ts`): a célula é cortada quando as duas vizinhas que se
  tocam pela quina são estrada e a outra célula do lado da ligação não é (a curva em L não corta nada; é a mesma regra de
  `diagonalExits` no `RoadLayer`).
- O crescimento ignora essas células (frente e fundo do lote) e pintar zona nelas dá o aviso "A estrada diagonal passa
  pela quina desta célula". A IA usa o mesmo `cellProblem`. Teste em `shared/test/zoning.test.ts`.
- Lotes que já existiam numa célula cortada (partida salva) continuam onde estão; a regra vale para os novos.

## 6. Espião

O espião era um bloco único, sem pose. Agora usa o soldado articulado (`render/models/soldiers.ts`, kit `'spy'`):
sobretudo até o meio da coxa, cinto, gravata na cor da nação, chapéu com fita, maleta na mão; anda e vira como a
infantaria (`UnitVisual.poseSquad`).

## 7. Cogumelo nuclear

`src/game/render/NuclearBlast.ts`, refeito (antes um bloco facetado que ficava rosado: marrom claro com brilho laranja
forte e cor lida em espaço linear):
- **Chapéu em anel que rola:** 20 colunas × 4 bolhas giram em volta do tubo do anel (sobem por dentro, abrem por cima,
  descem por fora); coroa no alto para não ficar oco.
- **Cor por faixa do anel:** topo (pega sol) esfria do laranja-ferrugem ao cinza-areia; meio; baixo escuro que guarda o
  brilho laranja-vermelho do fogo por mais tempo. Cores em sRGB.
- **Bola de fogo** com halo aditivo, do branco ao amarelo e ao laranja.
- **Coluna:** miolo facetado mais 30 bolhas subindo em espiral; parte da poeira do chão é sugada para a base.
- **Colar de condensação** em volta da coluna (1,5 a 6 s), **poeira rasteira** em bolhas (não mais placas) e um véu
  macio de fumaça em volta do chapéu.
- **Fim (16 a 32 s):** o chapéu espalha, achata, é levado pelo vento e some. A forma sorteia pelo ponto do impacto (igual
  em todos os clientes). Só visual: dano, raio e tempo de onda de choque não mudaram.
