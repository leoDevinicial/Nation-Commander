# Otimização e caça a defeitos (24/12)

Pedido do responsável: procurar defeitos e deixar o jogo mais leve **sem mudar a física, as regras nem a qualidade da imagem**.
Vale para o jogo normal e para a Grande Guerra. Não publicado (sai junto com a Segunda Guerra).

## 1. Como foi medido

O computador de teste não tem placa de vídeo. Por isso os números abaixo contam o trabalho do processador (tempo de
`render` com a placa simulada) e as chamadas de desenho; o ganho em FPS num PC de verdade ainda precisa ser visto.

| O quê | Antes | Depois |
|---|---|---|
| Minimapa no mapa Europa, por desenho (10 por segundo) | 33 ms | 0,4 ms |
| Chamadas de desenho com ~59 tropas **fora** da tela | 1.619 | 187 |
| Chamadas de desenho com ~59 tropas **na** tela | 1.619 | 824 |
| Programas de vídeo recompilados em 15 s de combate (Médio, Baixo e celular) | 114 | 0 |
| Ordem para um destino impossível | ~100 ms | ~8 ms |
| IA, 25 min simulados: Arquipélago / Europa / Oceano | 38,5 / 49,6 / 25,2 s | 8,5 / 8,5 / 7,1 s |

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
  farda usam a matriz da peça no modelo (`aPart*`, `OBJ_WORLD` no `unitPartMaterial(era, true)`). Diferença para o desenho
  antigo: ~0,02% dos pixels, só em bordas. Teste: `src/test/esquadrasLote.test.ts`.
- **IA**: mesmas decisões, com menos buscas de caminho repetidas.

## 3. Defeitos corrigidos

Os marcados com ★ existem também na versão publicada (2.7.1).

- ★ **Começo de partida lavado, às vezes com recorte preto** (`lib/frameDt.ts`): o horário que o navegador passa ao quadro pode
  ser anterior ao do carregamento, e o primeiro passo saía negativo, de vários segundos. O clarão do relâmpago crescia em
  vez de apagar (luz do céu 30 vezes acima do normal, caindo aos poucos por quadro). Num PC rápido era um clarão curto; num aparelho
  lento durava bastante. Use sempre `frameDt` para o passo do quadro. Teste em `programas.test.ts`.
- ★ Partida reaberta: jazidas renumeradas depois de um túnel, fronteira pendente perdida, lotes e indústrias sem luz, times
  perdidos, estradas inimigas já vistas e a opção de eventos globais esquecidas.
- ★ Destino impossível travava o servidor por ~100 ms a cada ordem.
- ★ Textos sem tradução em inglês, espanhol e francês. O maior: as **dicas dos prédios e das eras** (várias linhas) eram tratadas
  como uma frase só, e saíam metade traduzidas. Agora cada linha é uma frase (`Translator.multi`), listas de nomes e de custos
  também (", ", " + ", " — "), e os rótulos do minimapa entram na tradução. Varrendo os painéis em inglês: 48 → 0.
- ★ Em tablet e janela estreita (até ~1.000 px), o painel do Centro de Comando não mostrava nome, nível nem vida: os cartões
  tomavam a largura toda. Agora são 2 ou 3 colunas nessas telas, e nome comprido de prédio não é mais cortado ("Armaz…").
- Escapamento e vapor de 1914 existiam, mas ninguém via: mais fortes (`Effects.exhaust`, `vapor`), conferidos na tela.
- Só o atirador antitanque que dispara sofre o coice (antes, os dois).

## 4. Em aberto

- Trilha do Deserto: 168 MB em WAV; em FLAC ficam 80 MB com o **mesmo som, bit a bit**. O autor pediu para não recomprimir
  (`docs/TRILHA_SONORA.md`), então nada foi trocado: falta o aval.
- Veículos ainda gastam ~17 chamadas de desenho cada um; dá para juntar do mesmo jeito que as esquadras.
