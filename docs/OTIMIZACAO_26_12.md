# Otimização profunda e agenda de quadros do KGPS (26/12)

Pedido do responsável: jogo liso mesmo na qualidade mais alta, **sem reduzir resolução, gráficos, detalhes nem física**.
Nada em `shared/` ou `server/` mudou e nenhum preset perdeu nada. O que saiu é trabalho repetido, que não aparecia, ou feito na
hora errada.

## O que mudou

1. **Uma volta pela cena por quadro** (`render/FrameScene.ts`). Cada passe (reflexo, cena, oclusão, raios de sol, sombra, exposição)
   percorria e ordenava a cena inteira. Agora `collect` faz isso uma vez, na mesma ordem do three.js, e cada passe recebe a lista
   dele. A árvore volta inteira no fim, mesmo com erro. **Nada pode entrar na cena durante `run`** (dentro dos passes).
   As luzes vão em todas as listas: com outro conjunto de luzes o three.js refaria os programas a cada passe.
2. **Clarões, fumaças e manchas em lote** (`render/QuadBatch.ts`): só os vizinhos na ordem de profundidade, com a mesma conta de cor.
3. **Luz apagada não custa** (`render/lightCost.ts`): as luzes de tiro e explosão ficam prontas e apagadas; a placa fazia a conta
   completa de cada uma em cada pixel para somar zero.
4. **Reflexo só atrás da água à vista** (`render/water/mirror.ts`): a câmera espelhada é apertada no pedaço da textura que a água
   lê, mais a folga das ondulações. A malha de ondas do Ultra é dividida em blocos, e a água some fora do quadro também nele.
5. **Pós-processamento sem cópias** (`render/PassChain.ts`): MSAA só no alvo da cena, sem profundidade nos alvos intermediários;
   a oclusão é multiplicada dentro do passe dos raios de sol. O mapa do sol reaproveita a profundidade da sombra
   (`render/sunDepth.ts`; se a placa recusar, desenha como antes).
6. **Exposição pela imagem pronta**: sem água na vista, lê o quadro que acabou de sair em vez de desenhar a cena de novo.
7. **Materiais dos tiros reaproveitados** (`render/effectMaterials.ts`): cada disparo criava de quatro a sete materiais novos. Efeito novo
   e curto usa `this.mats.sprite/basic` e devolve com `this.mats.free`.
8. **Brilho de lente atrás do morro** (`GameRuntime.flareBlocked`): o raio testava os triângulos do mapa inteiro; agora usa a altura do
   chão e o colisor dos prédios.
9. **Barra do topo** (`TopBar.tsx`): só `ResourceStrip` acompanha cada atualização do servidor, e cada recurso redesenha quando muda.

## Agenda de quadros do KGPS

`perf/scheduler.ts` (`FrameScheduler`) e `GameRuntime.setupAgenda`. Trabalhos pesados que não precisam de um quadro exato entram
numa agenda: no máximo um por quadro, no quadro que tem folga, com prazo (vencido, roda assim mesmo). A agenda vale também com o
KGPS desligado e age antes de qualquer redução de qualidade. O relatório copiável do KGPS traz a lista em `agenda`.

| Trabalho | O que faz | Prazo |
|---|---|---|
| `probe` | reflexo do cenário, uma face do cubo por quadro (antes, as seis de uma vez) | 250 ms |
| `exposure` | medição da luz quando há água na vista | 400 ms |
| `borders` | fronteiras no chão | 200 ms |
| `models` | próximo modelo da fila | 4 s |

**Fila de modelos** (`render/modelQueue.ts`, `GameRuntime.queueModels`): cada tropa e prédio é gerado por código na primeira vez que
aparece, e cada um leva de 5 a 90 ms. Na Grande Guerra cada país tem a própria farda, então a primeira tropa de um inimigo parava o
jogo no pior momento. Os modelos de cada país e era são pedidos antes: no carregamento, quando um país avança de era e na virada
para 1939 (durante o cessar-fogo e o filme). Não roda no Mobile/Baixo, por memória. É a causa **provável** das travadas de
~150 ms que os relatórios mostravam na chegada de mensagens do servidor; só os relatórios `perf` da próxima versão confirmam.

`GRAPHICS_REVISION` subiu para 5: o ajuste que o KGPS aprendeu com o custo antigo é descartado.

## Medidas

Mesma batalha no sandbox, Ultra+, 1280×720, versão anterior (`d0c671b`) e nova, uma depois da outra na mesma máquina. **O ambiente
de teste não tem placa de vídeo**: o desenho em si foi desligado e os números são só do processador (o que o jogo gasta por quadro). O ganho
na placa e o FPS em aparelhos reais só se sabem pelos relatórios `perf`.

| | Partida normal | Grande Guerra (1914) |
|---|---|---|
| Processador por quadro (mediana) | 17,4 → 10,5 ms | 13,3 → 11,0 ms |
| Processador nos 5% piores | 28,7 → 13,4 ms | 19,1 → 17,4 ms |
| Quadros acima de 20 ms | 137 de 557 → 2 de 717 | 21 de 702 → 9 de 704 |
| Pior quadro | 50 → 23 ms | 41 → 48 ms (um só) |
| Desenhos: reflexo / cena / sol | 684 / 683 / 264 → 266 / 334 / 63 | 382 / 401 / 281 → 290 / 300 / 75 |

As batalhas não são idênticas (28 a 36 tropas vivas no fim); a ordem de grandeza é o que vale.

## A imagem é a mesma

As mesmas mensagens de uma partida gravada, com relógio e sorteio fixos, foram desenhadas nas duas versões no Alto, no Ultra e no
Ultra+, no Ultra com a câmera num lago e na Grande Guerra no Ultra+. Cenário, prédios, sombras, água e veículos: diferença mediana zero e 94% ou mais dos pontos a
até 2 níveis de 255. O resto são bichos, civis e fumaça, que andam por sorteio. Os lotes de clarões foram conferidos no mesmo
instante congelado, com e sem lote: diferença máxima de 1 nível, com 209 desenhos a menos. O mapa Deserto não entrou nessa comparação.

Testes: `src/test/agenda.test.ts`.

## Travada na primeira tropa produzida (3.1.2)

Relato do responsável: 1 a 2 s de congelamento ao produzir tropas. Reproduzido no sandbox, pondo uma tropa de cada tipo em campo: o primeiro
**veículo** da partida parava o jogo (1.449 ms no Equilibrado, 593 ms no Alto e 516 ms no Baixo, sem placa de vídeo). Dois motivos:
- o pré-aquecimento (`GameRuntime.prewarm`) só existia do Alto para cima. Agora vale para todas as qualidades; no Baixo e no Equilibrado, com um modelo por
  conjunto de materiais (`WARM_LIGHT`; material novo de tropa entra ali);
- compilar não bastava: a placa ainda preparava o primeiro desenho de cada peça. `rehearse` desenha cada modelo uma vez, um por quadro, com um milésimo
  do tamanho e debaixo do chão, por todos os passes (sombra, reflexo, oclusão, cena).

A tropa em produção também passa à frente na fila de modelos (`ModelQueue.first`). Só visual; nenhuma regra mudou.
