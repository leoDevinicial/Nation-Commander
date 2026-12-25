# Placa integrada e Chromebook (25/12)

Pedido do responsável: deixar o jogo mais leve em placa integrada e Chromebook **sem mudar qualidade, detalhes nem a física**.
Nenhum preset perdeu nada e nada em `shared/` ou `server/` foi tocado. O que saiu era trabalho que não aparecia na tela.

## O que mudou

1. **Veículos e navios em lote** (`render/SolidBatch.ts`): cada veículo eram ~17 chamadas de desenho por passe. Agora a mesma peça
   de todas as tropas sai numa chamada. As malhas continuam na árvore da `UnitVisual` (poses, torre, rodas e recuo iguais), com
   `layers.mask = 0`; o lote copia a matriz de mundo delas a cada quadro. Peça transparente, espelhada ou com ordem própria
   (`batchable`) segue desenhada sozinha.
2. **Chão e relevo em blocos** (`render/chunkedMesh.ts`): eram malhas únicas do mapa inteiro, processadas em todo passe. Os blocos
   dividem os mesmos vértices (`levelRoads` continua mexendo num buffer só) e o three.js recorta os que estão fora da vista.
3. **Água e reflexo só com água no quadro** (`WetBlocks`, `WaterHandle.show`): o reflexo redesenha a cena inteira, e isso acontecia
   mesmo olhando só para terra. Ao voltar a ver água, ele é refeito no mesmo quadro. Com ondas na malha (Ultra), fica sempre ligado.
4. **Fundo por último** (`BACKDROP_ORDER`): chão, relevo e céu são desenhados depois do que os cobre, então a placa não pinta o que
   vai ser tapado. O céu já ficava na profundidade máxima.
5. **Sombra só do que se vê** (`DecorView.shadowSeen`): sai do mapa de sombra a mata cuja sombra não cai em nada visível.
6. **Matrizes uma vez por quadro**: `scene.matrixWorldAutoUpdate = false` e um `updateMatrixWorld` em `cullUnits`; antes cada passe
   (reflexo, cena, medição de luz) refazia tudo. Quem mover algo da cena depois de `cullUnits` precisa atualizar a matriz.
7. **HUD sem desfoque invisível** (`.nc-frame` em `index.css`): o `clip-path` da moldura isola o fundo, então o `backdrop-filter` de
   dentro nunca via o jogo; só repetia o degradê da moldura, lendo a tela a cada quadro. Um pseudo-elemento faz essa repetição.

`GRAPHICS_REVISION` subiu para 4: o ajuste que o KGPS aprendeu com o custo antigo é descartado e o aparelho mede de novo.

## Medidas

Mesma cena (68 tropas, 33 prédios), 1280×720. **O ambiente de teste não tem placa de vídeo**: o tempo é de uma placa simulada no
processador e só serve para comparar antes e depois. O ganho em FPS num Chromebook real só se sabe pelos relatórios `perf`.

| Vista da base | Chamadas | Triângulos | Quadro simulado |
|---|---|---|---|
| Mobile/Baixo | 639 → 296 | 750 → 666 mil | 481 → 402 ms |
| Equilibrado | 2.047 → 726 | 3,99 → 2,17 milhões | 1.323 → 867 ms |

Processador na linha principal (Mobile/Baixo): 4,1 → 3,5 ms por quadro. Composição da HUD (teste isolado, 5 painéis): 10,0 → 7,0 ms.

**Imagem:** comparada pixel a pixel, com relógio e sorteio fixos, em mapas continental, arquipélago (navios e carcaças) e deserto. Diferem
menos de 0,02% dos pixels, em bordas de triângulo (arredondamento da matriz). Na HUD, no máximo 4 níveis em 255.

## Como repetir a comparação

Fixar `performance.now` e `requestAnimationFrame`; no sorteio, deixar `generateUUID` de fora (cada malha nova consome
`Math.random` e muda as animações); desligar `exposureLive` (a exposição lê a placa em tempo real e varia entre execuções).

## Prédios (25/12, segunda parte)

- **Prédios à vista em lote** (`BuildingVisual.toBatch`, mesmo `SolidBatch`): modelo, peças de era, animações, andaime e guindaste. O prédio
  fora do quadro volta ao desenho próprio (`SolidBatch.release`), porque a sombra ou o reflexo dele ainda pode aparecer; o que desaba também
  (`detachForCollapse`). Lavoura e dano ficam de fora: são únicos de cada prédio.
- **Fumaça simples num desenho por prédio** (`render/ChimneySmoke.ts`): eram 7 sprites por chaminé, cada um com material próprio. Mesma cor
  e textura em todas, então a ordem entre as baforadas não muda a transparência. Ultra e Ultra+ seguem com sprites (cores diferentes).
- **Rua vazia** (`CityTraffic`): 12 malhas sem nenhum carro ainda gastavam uma chamada cada, em cada passe.

Chamadas por quadro com a base inteira à vista (960×540):

| Cena | Mobile/Baixo | Equilibrado |
|---|---|---|
| 33 prédios | 438 → 356 | 875 → 667 |
| 93 prédios | 530 → 377 | 1.078 → 720 |

De perto, com poucos prédios no quadro, quase não muda (243 → 246 no pior caso). Processador com 93 prédios: 4,2 → 3,7 ms por quadro (mediana, sem
contar o driver). Imagem: menos de 0,02% dos pixels diferem. Casa e residencial repetem pouco, porque cada uma sorteia fachada, telhado e paleta.

## O que ainda pesa

- Esquadras: metade dos triângulos do Mobile/Baixo.

Testes: `src/test/placaIntegrada.test.ts`.
