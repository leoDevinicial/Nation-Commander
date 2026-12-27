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

Guardar as matrizes de mundo entre quadros (só refazer o que se mexeu): não ganhou nada medível e saiu.
