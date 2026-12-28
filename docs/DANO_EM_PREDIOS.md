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
Até ~1.200 triângulos no estágio 3 (teste: abaixo de 2.500). Montar um estágio leva ~0,1–2 ms com o colisor do modelo
(seção 8; antes, ~2–11 ms); `damageBudget` deixa dois prédios montarem por quadro, um estágio de cada vez.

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
triângulos) por 95 s (150 s até a 3.8.1; o fogo do rescaldo sempre acaba antes), que afunda em 5 s e some; obra nova no lugar a remove na hora. Só visual; teste em `src/test/destruicao.test.ts`.

## 7. Apoio real dos pedaços e queda com peso (16/12, 1.8.32)
**Blocos no ar.** O apoio dos pedaços era uma caixa invisível em 42% do lado do prédio a 85% da altura do tipo: no QG
(altura 6) o "telhado" ficava a 5,1, acima das alas, e os blocos paravam no ar ao lado da torre. Além disso, um
pedaço parado nunca conferia o apoio de novo: se o prédio de baixo caía, ele ficava flutuando.

- `render/vfx/surfaceField.ts` (`SurfaceField`): grade de raios verticais (5×5 a 9×9) contra o próprio modelo, feita
  uma vez por modelo (`BuildingVisual.surfaceAt`; uma por quadro no `rubbleGround`, e já no quadro em que o prédio
  solta pedaços).
- O apoio depende da altura do pedaço (`Ground(x, z, y)`): só conta a superfície que está embaixo dele. Quem vem de
  cima pousa no telhado; quem está ao lado da parede cai até o chão.
- Parado, o pedaço confere o apoio a cada 0,3 s e volta a cair se ele sumiu; deita na face em 0,35 s, sem tranco.
- Contato: quica com perda e sai tombando de novo (giro novo a cada quique); no chão desliza freando (atrito pelo
  tempo) e rola (giro acompanha o deslocamento) antes de parar.
- Choque forte (`RubbleField.onImpact`): baforada de pó (`Effects.puff`) e, nos pedaços grandes, duas lascas; no
  máximo ~8 por segundo.
- Fim da queda do prédio (última onda de poeira): tremor de câmera e estrondo grave (`carpet_rumble`) pelo tamanho.

Conferido: 200 pedaços sobre QG, quartel e prefeitura, todos parados rente à superfície (vão máximo 0,000). Testes
em `src/test/destruicao.test.ts`.

## 8. Colisor do modelo e destruição sem engasgo (16/12, 1.8.33)
Medido no Node, nos 44 tipos de prédio: os três estágios de uma vez levavam 9,1 ms em média (pior 37 ms), a grade de
altura 8,1 ms (pior 34 ms) e os pontos do fogo 2,6 ms (pior 7,4 ms). O frame em que um prédio quebrava somava os dois
primeiros: mais de 70 ms. O custo era o `Raycaster` do three.js, que testa todos os triângulos de cada malha.

- **`render/vfx/modelCollider.ts`** (`ModelCollider.from(raiz)`): os triângulos do modelo, no mundo, numa grade 3D
  uniforme (células de ~0,45, até 24 por eixo); o raio anda célula a célula (Amanatides–Woo) e para no primeiro acerto.
  Acerta os dois lados da face (a normal vem sem orientação: vire contra o raio). ~46× mais rápido que o `Raycaster`.
- Um colisor por modelo (`BuildingVisual.collider`, refeito em `applyModel` e quando a altura da obra muda), dividido pelo
  dano (`DamageHost.collider`), pelos pontos do fogo (`findFireAnchors`) e pela grade de altura (`SurfaceField.build`);
  os dois últimos aceitam um colisor ou um `Object3D`.
- Um estágio por quadro: um golpe que tira 75% de uma vez monta os estágios 1, 2 e 3 em três quadros seguidos.
- Orçamentos por quadro: 2 prédios de dano, 3 pontos de fogo, 2 grades de altura.

Depois: colisor 1,4 ms (pior 3,6, uma vez por modelo), estágio 0,1–0,6 ms (pior ~2), grade 0,1 ms, fogo 0,1 ms.
Teste em `src/test/colisor.test.ts` (mesma superfície que o `Raycaster` em ~2.600 raios, um estágio por quadro).

## 9. Só do Alto para cima (2.0.5)

A destruição detalhada (estágios de dano no modelo, pedaços com física, desabamento com ruína) é cara para celular e
placa integrada. Ela virou uma opção do perfil gráfico, `GraphicsProfile.destruction`: desligada no Mobile/Baixo e no
Equilibrado e ligada no Alto, Ultra e Ultra+. Sem ela, o `GameRuntime`:

- não anota o lado dos impactos (`noteBuildingHits` sai na hora);
- zera `damageBudget.left` a cada quadro, então o prédio nunca sobe de estágio nem solta pedaços;
- não chama `collapseBuilding`: o prédio destruído some na explosão (`Effects.burst` pelo tamanho), com o fogo do
  rescaldo como antes.

O fogo nos prédios abaixo de 60% de vida continua em todos os presets. Teste em `src/test/ultra.test.ts`.

