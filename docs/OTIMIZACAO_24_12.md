# Otimização e caça a defeitos (24/12, 2.7.2)

Pedido do responsável: procurar defeitos e deixar o jogo mais leve **sem mudar a física, as regras nem a qualidade da imagem**.

## 1. Como foi medido

O computador de teste não tem placa de vídeo. Por isso os números abaixo contam o trabalho do processador (tempo de
`render` com a placa simulada) e as chamadas de desenho; o ganho em FPS num PC de verdade ainda precisa ser visto.

| O quê | Antes | Depois |
|---|---|---|
| Minimapa num mapa grande, por desenho (10 por segundo) | 33 ms | 0,4 ms |
| Chamadas de desenho com ~59 tropas **fora** da tela | 1.619 | 187 |
| Chamadas de desenho com ~59 tropas **na** tela | 1.619 | 824 |
| Programas de vídeo recompilados em 15 s de combate (Médio, Baixo e celular) | 114 | 0 |
| Ordem para um destino impossível | ~100 ms | ~8 ms |
| IA, 13 a 14 min simulados com 6 nações: Arquipélago / Oceano | 38,5 / 25,2 s | 8,5 / 7,1 s |

## 2. O que mudou

- **Minimapa** (`ui/hud/minimapCells.ts`): território e névoa viram uma imagem de um pixel por célula, em vez de milhares
  de retângulos. Teste: `src/test/minimapa.test.ts`.
- **Programas de vídeo presos** (`game/perf/programKeeper.ts`): o three.js apaga o programa quando o último objeto que o usa
  some; a explosão seguinte compilava tudo de novo, com engasgo. Agora ficam até o fim da partida. Teste: `programas.test.ts`.
- **Tropas fora do quadro** (`GameRuntime.cullUnits`, `UnitVisual.setOffscreen`): não são desenhadas e animam a cada 3 quadros.
  Selecionada, descendo de paraquedas ou caindo, nunca é cortada.
- **Esquadras em lote** (`render/SquadBatch.ts`): cada esquadra tem ~20 malhas; as peças iguais de todas as tropas saem numa
  chamada só. A `UnitVisual` segue escrevendo a pose nas malhas dela, que ficam **fora da cena** e só guardam as matrizes:
  quem precisa da posição no mundo usa `this.body.matrixWorld`, nunca o `matrixWorld` da malha. A sujeira e a poeira da
  farda usam a matriz da peça no modelo (`aPart*`, `OBJ_WORLD` no `unitPartMaterial(era, true)`). Teste: `src/test/esquadrasLote.test.ts`.
- **IA**: mesmas decisões, com menos buscas de lugar repetidas (`docs/ESCALA_DA_SIMULACAO.md`).
- **Viagens longas** (`Simulation.longPath`): a busca de caminho comum para em 6.000 células e a ordem era recusada sem aviso
  nos mapas grandes; agora vai até o fim, e o grupo aproveita a rota do primeiro. Teste: `shared/test/viagemLonga.test.ts`.

## 3. Defeitos corrigidos

- **Começo de partida lavado, às vezes com recorte preto** (`lib/frameDt.ts`): o horário que o navegador passa ao quadro pode
  ser anterior ao do carregamento, e o primeiro passo saía negativo, de vários segundos. O clarão do relâmpago crescia em
  vez de apagar. Use sempre `frameDt` para o passo do quadro.
- Partida reaberta: jazidas renumeradas depois de um túnel, fronteira pendente perdida, lotes e indústrias sem luz, times
  perdidos, estradas inimigas já vistas e a opção de eventos globais esquecidas (`docs/PARTIDAS_SALVAS.md`).
- Boca do túnel torta e pista coberta pelo chão (`docs/ESTRADAS_ENGENHARIA.md`).
- Textos sem tradução em inglês, espanhol e francês: as **dicas dos prédios e das eras** (várias linhas) eram tratadas como
  uma frase só. Agora cada linha é uma frase (`Translator.multi`), listas de nomes e de custos também, e os rótulos do
  minimapa e as mensagens do servidor entram na tradução.
- Em tablet e janela estreita (até ~1.000 px), o painel do Centro de Comando não mostrava nome, nível nem vida.
