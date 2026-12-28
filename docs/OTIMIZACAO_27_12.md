# Menos engasgos (27/12, dentro da 3.3.1)

Pedido do responsável: jogo mais fluido, **sem reduzir qualidade, resolução, física nem detalhes**. Só cliente; nada em `shared/` ou
`server/` mudou e nenhum preset perdeu nada.

A telemetria dos jogadores mostra média de FPS alta com o 1% pior bem abaixo dela: o incômodo é o quadro que trava, não a média. O alvo
desta rodada foi o trabalho que caía inteiro num quadro só.

## O que mudou

| Onde | Antes | Agora |
|---|---|---|
| Caixas de aresta redonda (`models/kit.ts`, `roundedBox`) | o three.js calculava coordenadas de textura (arco-cosseno por vértice) jogadas fora em seguida | mesma forma, sem esse cálculo |
| Colisor do prédio (`vfx/modelCollider.ts`; fogo, dano, flare) | 9 ms na fábrica | 3 ms, dados idênticos |
| Árvores e pedras que somem sob a obra (`TerrainFactory`, `rectGrid.ts`) | cada planta contra cada obra: 12 ms com 400, 57 ms com 900 | grade: 0,6 e 1,1 ms |
| Cidadãos numa obra nova (`CitizenLayer.stepRoutes`) | todos refaziam a rota no mesmo quadro | só quem teve o caminho cortado, até 1 ms por quadro |
| Lavouras e marcas de coleta (`BuildingVisual.stepFields`) | a fazenda inteira de uma vez | canteiro a canteiro durante a obra; se ela já estiver pronta, até 5 ms por quadro |
| Modelo da reforma (`nextModel`) e da obra pedida (`expectBuilding`) | montado na hora de aparecer | pedido antes, na `ModelQueue` |
| Globo da diplomacia (`GlobeView.load`) | texturas, países e nuvens num bloco | uma parte por quadro; desenha quando está pronto |
| Minimapa | um retângulo por célula | um por faixa da mesma cor |
| Programas de vídeo | conferidos um a um | conferência só em desenvolvimento |

## Medidas (CPU, máquina de teste sem placa de vídeo)

- Montar os 50 prédios do jogo no Ultra+: 911 → 391 ms no total; o pior, de 80 para 27 ms. No Ultra: 447 → 271 ms.
- O quadro comum, sem nada acontecendo, custa o mesmo. A média de FPS não deve mudar; o que diminui são as travadas.
- A roteirização completa (obras, globo, batalha) variou mais entre uma rodada e outra do que entre as versões; por isso os números acima
  são os das partes medidas isoladas.
- Falta confirmar em aparelho de verdade: comparar `low1` e os engasgos do `client_diag` `perf` antes e depois de publicar.

## Como se sabe que a imagem é a mesma

- Todos os prédios (níveis 1 e 6) e tropas, em Ultra e Ultra+, saem com posição, normal e cor **iguais número por número** (66 milhões
  de números).
- Mesma partida gravada nas duas versões, com relógio e sorteio fixos: a diferença entre a antiga e a nova é do mesmo tamanho que a
  diferença entre duas rodadas da antiga (partículas). Teste em `src/test/picos.test.ts`.

## Tentado e descartado

- Guardar as matrizes de mundo entre quadros (só refazer o que se mexeu): não ganhou nada medível e saiu.
- Ordenar os sólidos por programa de vídeo (27/12): 130 → 123 trocas por quadro, dentro do ruído, e mexia na ordem de desenho. Saiu.

## Tempo de resposta (27/12)

Medido no jogo com servidor local, do comando até a tela (mediana / pior):

| Ação | Antes | Agora |
|---|---|---|
| Selecionar tropa → painel e som | 90 / 146 ms | 13 / 30 ms |
| Produzir ou cancelar → fila no painel | 125 / 176 ms | 41 / 58 ms (mais a rede, em partida online) |
| Pedir uma obra → algo no lugar (120 ms de rede simulados) | 167 / 177 ms | no mesmo quadro |
| Passo da roda do mouse: maior salto num quadro | 12% | 4% |

- **Painel** (`GameRuntime.publishHud`): a cadência de 150 ms continua, mas o painel também sai no quadro em que a seleção muda
  (`selectionChanged`) e a cada estado novo do servidor por 0,8 s depois de uma ordem que mexe em painel (`hudEagerUntil`; as de `MAP_ORDERS` não contam).
- **Obra pedida** (`placed`): a prévia fica no lugar até a obra chegar no snapshot, o servidor recusar ou passarem 2,5 s. É só desenho: não
  reserva a célula nem gasta recurso.
- **Zoom** (`CameraController.zoomStep`): mesma distância final, percorrida em ~0,1 s. A pinça segue direta no dedo (`zoom`).
- Servidor e simulação não mudaram: a ordem segue esperando o próximo tick (até 50 ms), igual para todos.

## Quadro leve (3.3.2, 27/12)

Medido numa partida avançada de verdade (24 min, 144 prédios; Grande Guerra aos 18 min), no build de produção. O que se achou: aplicar o
snapshot custa pouco (1 a 4 ms); o peso está nas ~300 chamadas de desenho por passe, em 4 ou 5 passes.

| O quê | Antes | Agora |
|---|---|---|
| Matrizes de mundo (`render/worldMatrices.ts`) | a árvore inteira, com o que está escondido (mais da metade) | só o visível; quem reaparece é recalculado |
| Lotes de veículos e prédios (`SolidBatch`) | todas as matrizes reenviadas à placa em todo quadro | só o trecho que mudou |
| Lotes de esquadras (`SquadBatch`) | 3 envios por peça para `aPartX/Y/Z` | 1 (buffer intercalado) |
| Lotes nos passes (`render/laneBounds.ts`) | desenhados sempre, também no reflexo e na sonda | descartados onde nada deles aparece |
| Lotes aposentados | os 17 de um tanque devolvidos no mesmo quadro | um por quadro |
| Tradução do painel (`i18n/translate.ts`; só fora do português) | ~97 µs por texto novo | ~14 µs, resultado idêntico em 77 mil textos |
| `ModelQueue.step` | um item por quadro, mesmo já pronto | passa direto pelos prontos |
| Painel e agenda | podiam cair no quadro que aplica o snapshot | cedem até 50 ms (`HUD_YIELD_MS`); a agenda conta o snapshot no orçamento |

- **Ganho no quadro comum: pequeno.** Tempo de processador por quadro, três pares de rodadas simultâneas: 11,4 → 10,8 ms no jogo normal
  (−5%) e 14,1 → 13,9 ms na Grande Guerra (−1%, dentro do ruído). Não prometer mais FPS.
- **Como medir:** rodadas separadas oscilam ±30% nesta máquina e o p95 do relógio de parede engana. Usar pares simultâneos e o tempo de
  processador da linha principal (`Performance.enable({ timeDomain: 'threadTicks' })`).
- **Mesma imagem:** no mesmo instante congelado, o caminho novo e o antigo (tudo recalculado, reenviado e sem descarte) diferem tanto quanto
  dois desenhos seguidos do mesmo caminho (granulado do acabamento, até 3 em 255), em 8 vistas, com e sem água.
- **Câmera** (`CameraController.drive`): teclado e borda da tela arrancam e param em ~0,1 s, com a mesma velocidade e a mesma distância.
- **Ordem dada** (`UnitVisual.ackOrder`): o anel de seleção pulsa no quadro do clique. A tropa segue andando só quando o servidor confirma.
- Teste em `src/test/quadroLeve.test.ts`.

Sobra para o futuro: menos chamadas de desenho (127 lotes usam só 13 materiais). Pediria desenho múltiplo (`BatchedMesh`), que muda os shaders de
todos os modelos e só dá para julgar em placa de vídeo de verdade.

## Painel sem trabalho à toa (3.5.1)

- `publishHud` entregava listas e objetos novos a cada atualização, mesmo iguais, e os painéis se refaziam. Agora `keepSame` (`src/game/keepSame.ts`)
  devolve a referência antiga quando o conteúdo é o mesmo, e a ficha das tropas (`UnitsInfo`) é `memo`.
- O corpo do `CommandPanel` lê o runtime (planos de melhoria, ogivas) e por isso assina o `tick`: painel novo que leia o runtime precisa do mesmo.
- Medida (versão de desenvolvimento, 150 atualizações por rodada): com tropas selecionadas, de 1,3–1,9 ms para 1,0–1,5 ms por atualização. Sem seleção, igual (~0,57 ms).
- Não muda o FPS médio nem a imagem. Teste em `src/test/painelSemRefazer.test.ts`.

## Travada ao criar tropas e aviões (3.5.2, 28/12)

Medido registrando cada `linkProgram` depois do carregamento. O pré-aquecimento só conhecia tropas e veículos, então a partida ainda criava
programas de vídeo na hora: 3 na primeira placa de tropa (a placa e o ícone) e 4 no primeiro avião.
- `AirLayer.warmers` e `Airships.warmer` dão as amostras de aeronave ao `prewarm`; `warmPlates` cria as placas; o ícone de cada tropa ensaiada sai no `rehearse`.
- O modelo do que entrou em produção é pedido na hora (`models.want` + `first`), também para aeronaves (`AirLayer.nextModel`) e no Baixo, que não monta nada de véspera.
- Resultado: 7 programas durante a partida → 0 (Baixo, Equilibrado e Grande Guerra de 1914). Primeiro avião no Baixo: 674 → 95 ms, igual ao quadro comum da máquina de teste.
- Camada nova com material próprio que apareça no meio da partida precisa entrar no `prewarm`.

## Entrada na partida (3.5.3, 28/12)

O painel mostrou 16 das 18 travadas e um congelamento de mais de 1 s nos primeiros 20 s. O primeiro quadro era desenhado com os programas de vídeo
ainda compilando, e a página parava até o último ficar pronto; depois vinham, com o jogo já à vista, o ensaio dos modelos, a fila de modelos e as miniaturas.
- `holdDraw`: nada é desenhado enquanto a placa compila (a espera não prende a página). Prazo de sempre: 8 s.
- `whenOpen`/`tryOpen`: a cobertura `MatchLoading` só sai com ensaio, fila, miniaturas e arbustos prontos, ou após 4 s de tempo de quadro
  (`OPEN_LIMIT_MS`; cada quadro conta no máximo 250 ms, para uma pausa longa não gastar o prazo). O que faltar segue na agenda, como antes.
- Abertura da Grande Guerra, tutorial, Batalha Rápida e a descida da câmera só começam com a cena aberta. Coisa nova que comece na entrada deve esperar `open`.
- O relatório de FPS (`perfProbe`) começa quando a cena aparece; o tempo de carregamento passa a incluir a cobertura. **Ao comparar com versões anteriores,
  parte da queda das travadas da abertura é essa mudança de lugar.** O congelamento de fato não acontece com o jogo à vista.
- Medido com o desenho simulado (só processador), tarefas acima de 40 ms nos 18 a 20 s depois de a cena aparecer: 0 no Ultra+, no Baixo e na Grande Guerra no Ultra+.
  A espera na placa de vídeo real só dá para confirmar no computador de quem joga.
