# Deterioração dos prédios (15/12, 1.8.28)

Só visual (cliente). Código em `src/game/render/buildingDamage.ts`, ligado pela `BuildingVisual` (`noteHit`,
`damageLevel`) e pelo `GameRuntime` (`noteBuildingHits`, `blastNearBuildings`). Teste em `src/test/danoPredios.test.ts`.

## 1. Progressiva (a cada 25% de vida perdida)
`damageStage(frac, prev)`: 0 inteiro, 1 até 75%, 2 até 50%, 3 até 25%. Reparado, só desce de estágio com 3% de folga
acima do limite (não pisca). Só no prédio pronto; na obra o andaime já diz o estado. O fogo abaixo de 60%
(`FireLayer`) continua por cima.

| Estágio | O que aparece |
|---|---|
| 1 | fuligem no ponto atingido e em volta, uma lasca pequena, poucos pedaços no chão |
| 2 | buraco com lascas na borda, rachaduras, segundo buraco perto, monte de entulho com poeira |
| 3 | rombo com vergalhões tortos, rachaduras grandes, telhado afundado com entulho em cima, entulho pesado e fuligem nos outros lados |

Cada estágio é uma malha própria (cor por vértice, material único com `polygonOffset`), somada às anteriores; o
reparo tira as malhas dos estágios acima e esquece os impactos delas.

## 2. Direcional e localizada
O `GameRuntime` passa cada impacto visto ao prédio: tiro direto (`shot` com `targetId` do prédio, vindo do atirador),
tiro com área (`shot` sem alvo, salva `salvo_impact`) e, de cima, bomba (`air_strike`) e míssil (`missile` em
`impact`). O prédio guarda de que lado veio (`Impact.ang`) e se caiu de cima (`roof`). Ao subir de estágio, o dano
novo usa os impactos desde o estágio anterior: um raio do lado do impacto contra o modelo (`targets` = as peças do
prédio) acha o ponto exato da parede ou do telhado e a normal; a marca é assentada ali. `fit` mede quanto cabe (sondas
em volta), para a mancha plana não passar da borda de uma parede curva ou estreita. Sem impacto visto (dano fora da
vista da câmera), o lado sai da semente do prédio.

## 3. Variação procedural determinística
Tudo (raio, contorno, rachadura, pedaços, cor) sai de `rngOf(seedOf(id, estágio, índice, ângulo))`. O mesmo prédio com os
mesmos impactos fica sempre igual, e trocar o modelo (nível, era) refaz o mesmo dano (`refresh`). Prédios diferentes
quebram diferente. Os ids são os da partida (iguais para todos os jogadores).

## 4. Custo
Até ~1.200 triângulos no estágio 3 (teste: abaixo de 2.500). Montar um estágio leva ~2–11 ms (raios contra o modelo);
`damageBudget` deixa um prédio montar por quadro, e um bombardeio largo se espalha por alguns quadros.

## 5. Pedaços que caem (física, 15/12, 1.8.29)
Cada estágio novo solta pedaços do ponto onde o dano apareceu (`BuildingDamage.takeBreaks` → `GameRuntime.dropChunks`, 2 + 3×estágio).
Eles vivem em `render/vfx/RubbleField.ts`: uma malha instanciada (até 480 pedaços, os mais antigos são reaproveitados) com
gravidade, arrasto, quique com perda (0,3), atrito no chão, rotação que freia ao rolar e repouso. Parado, o pedaço deita na
face, espera e afunda no chão. O chão é o terreno, o telhado dos prédios prontos (`rubbleGround`) e o monte das ruínas.
Paredes escuras mostram o concreto claro por baixo da marca de fogo (`Surface.lum`), para o dano aparecer em prédio escuro.

## 6. Desabamento e ruína
O prédio pronto que cai (evento `destroyed`) não some mais: `render/vfx/Collapse.ts` (`BuildingCollapse`) separa o modelo
(`BuildingVisual.detachForCollapse`), treme, tomba para o lado de onde veio o último golpe (pivô na base), afunda e achata em
2–3 s, solta pedaços com a cor do próprio prédio (`paletteOf`) e levanta poeira em três ondas. No lugar fica uma ruína
determinística (`ruinGeometry`: chão queimado, monte de entulho, tocos de parede de topo serrilhado e ferragem; menos de 3 mil
triângulos) por 150 s, que afunda e some; obra nova no lugar a remove na hora. Só visual; teste em `src/test/destruicao.test.ts`.
