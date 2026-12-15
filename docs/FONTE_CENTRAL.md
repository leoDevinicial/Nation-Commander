# Fonte Central (2.1.0, mapa Deserto)

Estação de tratamento e bombeamento de água no **centro exato** do mapa Deserto. Faz parte do mapa: ninguém
constrói nem demole ali, ela **não dá vitória** e só serve para uma coisa: **comida** para o dono, o recurso que
falta no Deserto. Quem a controla é quem tem tropas por perto.

Nome nas outras línguas: *Central Spring* (en), *Fuente Central* (es).

## 1. Onde fica e por que é justa

- `springSite(size)` (`shared/sim/spring.ts`): bloco de `SPRING.size` = 8 × 8 células centrado no mapa
  (`cx = cy = size/2 − 4`). Só o Deserto chama (`shared/sim/matchMap.ts`); os outros tipos de mapa não têm a fonte, e
  o hash de `npx tsx scripts/sim-escala.ts hash` fora do Deserto não muda.
- O gerador do Deserto já é simétrico em N partes. Por cima disso, `matchMap` abre um corredor de areia lisa de cada
  base até o centro e, no fim, limpa um disco de raio `SPRING.clearCells` = 13 (vira planície). As jazidas mais
  perto ficam a mais de 16 células do centro.
- Conferência: `shared/test/spring.test.ts` mede a distância em linha reta (diferença < 1 célula) e o custo do
  caminho em 16 direções (`shared/sim/springFairness.ts`, Dijkstra com o custo real de cada terreno): diferença
  < 0,5% com 2 e 4 nações e < 4% com 3, 5 e 6 (a pior medida foi 2,8%). `npx tsx scripts/fonte-justica.ts [sementes]`
  imprime a pior diferença de 2 a 6 nações (20 sementes por padrão).
- Na grade, o bloco é ocupado por `SPRING_OCCUPANT` (−9): nada anda nem constrói por dentro. O território ao redor
  (até `captureCells + 1` células do muro) fica sempre sem dono (`recomputeTerritory`), e a obra ali é recusada com
  `SPRING_AREA_ERROR` (`placement.ts`, igual no cliente pela prévia).

## 2. Regra (`SpringSystem`, um passo por segundo de jogo)

| | Valor | Constante |
|---|---|---|
| Raio de presença | 4 células a partir do muro (distância circular, `springGap`) | `captureCells` |
| Tempo de captura | 30 s | `captureSeconds` |
| Comida | 2,4 por segundo ao dono (vai ao estoque como as fazendas; resto fracionário guardado) | `foodPerSecond` |
| Manutenção por míssil ou espião | 180 s | `maintSeconds` |
| Manutenção por ogiva nuclear | 420 s | `nuclearSeconds` |
| Equipe de reparo | até 4 cidadãos do dono, +50% de ritmo cada (com 4: 3×, 1 min no míssil) | `repairers`, `repairPerCitizen` |
| Proteção depois de voltar | 60 s sem novos ataques | `guardSeconds` |
| Raio do impacto de míssil que conta | 2 células do muro | `strikeCells` |

**Posse.** Contam só tropas vivas, de terra, não furtivas (`springCounts`: espião e navio não contam).
- Sem ninguém: o progresso de captura cai 1 s por segundo.
- Dono (ou aliado, ou o time dele) presente: segura a posse (`held`). Se houver também alguém em guerra com o dono,
  fica `contested`.
- Sem o dono: se há duas nações em guerra entre si no local, `contested` (impasse). Senão, a nação com mais tropas
  avança a captura; trocar de pretendente não amigo zera o progresso. Ao completar, a posse muda (`captured`).
- Dono derrotado: a fonte volta a ficar sem dono.
- Só rende comida (`producing`) com dono, fora da manutenção, sem disputa e sem captura em andamento.

**Ataques.** Tropas nunca danificam a estação (não é entidade). Só a param:
- **Míssil / ogiva** (`air.ts`): mirar perto dela exige guerra com o dono (`prepareBlocker`: "Esse alvo é a sua
  própria Fonte Central", "Sem estado de guerra com a nação que controla a Fonte Central"); o `targetOwner` do
  lançamento passa a ser o dono, então a defesa antimíssil dele reage. No impacto, `spring.strike`.
- **Espião** (`spy_spring`): no modo **Sabotar usina**, o clique na estação manda o espião até a borda
  (`spring.approach`); ele fica `SPY.sabotageSeconds` ao lado e é consumido. O aviso não diz quem mandou. Se a
  fonte estiver protegida, o espião espera.
- Durante a manutenção, só a ogiva estende o prazo (nunca encurta). Na proteção, nada pega.
- A manutenção sempre termina: o evento `restored` sai, a equipe volta ao trabalho e começa a proteção.

**Equipe.** `spring_crew` (0–4, só o dono, só na manutenção). A equipe sai dos ociosos, como os construtores e o
reparo (`Simulation.staff`: construtores → reparo → fonte → empregos) e conta como empregada em `population()`.

**Energia.** A estação tem energia própria: não entra na rede elétrica.

## 3. O que cada jogador vê (KAC)

`SpringView` no snapshot (`snapshot.ts`, `springFor`):
- Públicos: dono, manutenção (fração e segundos que faltam, causa) e proteção. Ninguém precisa ver o centro para
  saber quem é o dono: o aviso mundial já conta.
- Estado e progresso da captura: só para quem vê o centro, e para o dono quando está sendo tomada ou disputada
  (ele recebe o aviso `threatened`, só dele).
- Quem está capturando (`claimant`): só para quem vê o centro.
- Equipe, se está rendendo e quanto já entregou: só para o dono.
- Eventos `spring`: `captured`, `maintenance` e `restored` vão a todos; `threatened` só ao dono. O `by` (quem atirou)
  vai no míssil e na ogiva, nunca no espião.

Comandos novos validados no servidor (`commands.ts` + `Simulation`): `spy_spring {unitId}` (espião próprio, fonte com
dono hostil) e `spring_crew {count}` (inteiro 0–4, dono, manutenção, ociosos).

## 4. IA (`TacticalAI.planSpring`)

| Dificuldade | Começa aos | Grupo | Guarda (dona) | Só vai com força ≥ |
|---|---|---|---|---|
| Fácil | 14 min | 2 | 1 | 2,5 × a inimiga vista |
| Normal | 9 min | 3 | 2 | 2 × |
| Difícil | 5 min | 4 | 3 | 1,5 × |
| Brutal | 3 min | 6 | 4 | 1,2 × |

Dona: mantém a guarda no local e manda a equipe de 4 na manutenção. Não dona: manda tropas paradas (sem explorador,
engenheiro nem artilharia), as mais próximas primeiro, sempre deixando `AI_MIN_DEFENSE` em casa, e nunca disputa a
fonte de quem está em paz com ela. `SPRING_LOG=1 npx tsx scripts/sim-economia.ts 1,2,3 25` mostra os eventos e, a cada
5 min, dono, estado e comida entregue. No Deserto (sementes 1–5, Normal), os critérios da recalibragem deram o mesmo
resultado com a IA da fonte ligada e desligada.

## 5. Visual (`src/game/render/`)

- Modelo `models/springStation.ts` (≈ 4,8 mil triângulos; 5,6 mil com os andaimes da manutenção): 80% inspirado
  numa estação de tratamento real do Novo Delta egípcio (planta murada, ruas em grade, fileira de decantadores
  circulares, dois blocos de filtros, galpões brancos, gramados em quadradinhos, canteiro de cultivo) e 20% na imagem
  de referência do responsável (faixas de plantio em volta do muro, detalhes azuis nos telhados, subestação com torres,
  tamareiras na entrada). Sem lago, rio nem canal. Nada religioso, nenhuma escrita, nenhuma bandeira de país real: a
  bandeira do mastro é um pano na cor da nação dona.
- `SpringLayer.ts`: faixas e bandeira na cor do dono (cinza sem dono), pontes raspadoras girando, anel do raio de
  presença no chão (pisca na disputa). Manutenção: comportas descem, a água baixa um pouco e fica turva, sobem
  andaimes, giroflex âmbar pisca e o verde amarela; ao voltar, tudo se desfaz devagar.
- A decoração do Deserto não nasce na área (`desertScape.ts`, `SPRING_GROUND_CELLS`).
- Minimapa: gota na cor do dono, contorno âmbar piscando na manutenção e pulso branco na disputa.
- Clique na estação: painel `SpringPanel` no lugar do cartão de comando (dono, disputa, manutenção, equipe 0–4).
- Avisos: faixa mundial (`springAlertText`, ícone `spring`) na troca de dono e na manutenção; registro de eventos.

## 6. Testes

- `shared/test/spring.test.ts`: só o Deserto tem a fonte, no centro; distâncias justas; área limpa e jazidas longe.
- `shared/test/springRules.test.ts`: ocupação e território, captura e comida, espião não conta, segurar e disputar,
  impasse a três, manutenção e proteção, equipe, míssil com silo, espião anônimo, visibilidade do snapshot e
  salvar/carregar idênticos.

## 7. Publicar

Muda a simulação e o servidor: publicar a Fonte Central exige **atualizar o servidor no Railway** (com autorização e
sem derrubar partidas em andamento). O protocolo é compatível nos dois sentidos (campos e comandos opcionais), então
`PROTOCOL_VERSION` não mudou.
