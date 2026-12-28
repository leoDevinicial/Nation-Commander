# PC Update (28/12, 3.8.0)

Pedido do responsável: otimização profunda e brusca para o computador, com mais fluidez e resposta, **sem mudar qualidade, resolução, física, detalhes nem
efeitos**. Só cliente: em `shared/` mudou apenas o número da versão. O celular segue no caminho da 3.7.0 (`isComputer()`, `lib/graphics.ts`).

A telemetria do computador mostrou o limite no processador: numa partida longa, o tempo por quadro ia de 4,9 para 11,3 ms enquanto as chamadas de desenho iam de
428 para 1.211. O custo crescia com a variedade de peças na tela.

## O que mudou

| Onde | Antes | Agora |
|---|---|---|
| Poço de desenho (`render/drawPool.ts`) | uma chamada por peça diferente (roda, telhado, capacete) e por passe | as geometrias do mesmo material moram num buffer, as matrizes de todas as peças numa textura, e uma chamada (`WEBGL_multi_draw`) desenha todas |
| Sombra, oclusão e sol (`DrawPool.shapes`, `FrameScene.shapes`) | separados por material, que esses passes nem usam | as mesmas peças juntas, só pela forma |
| Prédios fora do quadro, cidadãos, guarnições e trânsito | desenho próprio | no poço; o que está fora do quadro fica em lotes à parte (`aside`), que a câmera descarta inteiros |
| Luzes de fogo e explosão (`render/lightBlock.ts`) | reenviadas a cada troca de programa (~500 comandos por quadro) | um bloco só, escrito uma vez por câmera |
| Lotes vazios (`FrameScene`, `empty`) | trocavam de programa para desenhar zero peças | ficam fora da lista |
| Barra de recursos (`ScrollStrip`) | media a própria largura no meio do quadro, e o navegador refazia a página duas vezes | um observador avisa quando a largura de um item muda |

Os dois últimos valem também para o celular.

## A imagem é a mesma

Quadro congelado, desenhado com os lotes antigos e com o poço, 960×540:

| Cena | Pontos diferentes (de 518 mil) |
|---|---|
| Oceano, Alto; normal, Alto, de perto e depois de perder e recuperar o contexto; Grande Guerra, Alto, longe da base | 0 |
| Jogo normal, Alto, batalha | 0 a 26 (diferença de até 3 em 255) |
| Grande Guerra, Alto, batalha | 1 a 8 (um deles acima de 8 em 255) |
| Deserto, Ultra; Grande Guerra, Ultra | a mesma variação que o Ultra já tem entre dois quadros iguais (o granulado); 2 pontos acima de 8 na Grande Guerra |

A explicação provável dos pontos soltos são faces no mesmo lugar, em que vale quem é desenhado por último, e a ordem mudou. As luzes em bloco foram comparadas numa cena à parte, com 12 luzes andando,
três tipos de material e duas câmeras: zero ponto diferente (fora o primeiro desenho de todos, que a abertura da partida cobre).

## Medidas (produção lado a lado, 1920×1080, câmera andando, partida avançada em batalha, desenho simulado)

| Cenário (1 par) | Processador por quadro | Desenhos |
|---|---|---|
| Jogo normal, Alto | 10,0 → 7,8 ms (−22%) | 1.123 → 374 (−67%) |
| Grande Guerra, Alto | 11,5 → 9,2 ms (−20%) | 1.472 → 428 (−71%) |
| Jogo normal, Ultra | 12,3 → 9,7 ms (−21%) | 1.252 → 476 (−62%) |

- Quadros acima de 25 ms nos primeiros 10 s de partida: 66 → 40 (1 par, com as duas versões disputando a mesma máquina).
- Triângulos desenhados por quadro: iguais (de −0,2% a +2%). Vértices: +0,3% (o poço não usa índice, mas quase nenhuma peça facetada reaproveitava vértice).
- **O que não dá para medir aqui:** a máquina de teste não tem placa de vídeo. O processo gráfico do navegador gasta mais no novo (9 → 21 ms no par do Alto), em boa parte pela
  cópia da textura de matrizes (~1 MB por quadro), lenta na placa emulada: sem ela, cai cerca de 10 ms. Desenhando de verdade, em 640×360 e a menos de 1 quadro por segundo, o total
  oscilou demais para concluir (1.473 e 1.540 ms no antigo; 1.428 e 1.790 no novo). O FPS real só se sabe jogando, e placa integrada é o caso a olhar primeiro.
- Tempo de resposta: não há atalho novo. O clique e a câmera entram no quadro seguinte, como antes; o que melhora é esse quadro ficar pronto antes.

## Regras para quem mexer aqui

- O poço só liga no computador, com `WEBGL_multi_draw` e com a prova de `poolSupported` certa. `localStorage['nc.perf.pool'] = 'off'` (ou `'on'`) força.
- Material com textura pelo mapa da peça (`map`, `normalMap`...) fica no lote comum (`DrawPool.fits`). Atributo novo de geometria que nem toda peça tem entra em `OPTIONAL`.
- Dentro do shader, a peça do poço passa pelo caminho das instanciadas: `instanceMatrix` e `aPartX/Y/Z` existem como variáveis, nunca como atributo.
- `isBatchedMesh` no jogo é só a malha do poço: `BatchedMesh` do three.js não funciona mais (os dois trechos do shader foram trocados).
- Ao atualizar o three.js, conferir `batching_pars_vertex`, `batching_vertex` e `lights_pars_begin`; `src/test/pocoDeDesenho.test.ts` avisa se a declaração das luzes mudar.

## 3.8.1: o zepelim e a primeira obra (28/12)

Relato: "Produzir o zepelim ainda dá aquele crash momentâneo". O painel da partida mostrava 7 paradas por programa de vídeo montado na hora, a pior de 515 ms. Causa: o casco usa um programa
quando está opaco e outro quando está translúcido, e o pré-aquecimento só preparava o segundo. O hangar e a planta na mão tinham o mesmo problema.

- `Airships.warmer`: duas amostras, opaca e translúcida, fora da frota (dentro dela, sumiam em 1,6 s).
- `buildingWarmers` (`BuildingVisuals.ts`): uma caixinha de cada material que uma obra pode estrear, solta e em lote (são programas diferentes). Material novo de prédio entra ali.
- `CityTraffic` e `RoadPreview`: a cor por instância existe desde a criação; a primeira `setColorAt` no meio da partida trocava o programa.

Programas montados durante a sequência planta → hangar → zepelim → missão → segundo zepelim (Ultra+, Grande Guerra): 3 a 8 antes, 0 depois, com e sem o poço de desenho. Num giro pelos prédios e
pelas tropas dos dois modos, sobrou um caso, na serraria, que não se repetiu. A máquina de teste não tem placa de vídeo: o tempo ganho só se confirma jogando.
