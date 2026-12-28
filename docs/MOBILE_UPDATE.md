# Mobile Update (3.7.0, 28/12)

Pedido do responsável: tempo de resposta, menos atraso, fluidez e prazer de jogar no celular, sem mudar qualidade, resolução nem física. **Só cliente**: nenhuma regra, mensagem ou número da simulação mudou.

## Dedo e câmera
- **Mapa preso no dedo** (`CameraController.drag`): antes, 1 px de dedo valia um passo fixo, que não batia com o chão. Agora a conta sai da pose da câmera, e o ponto tocado continua sob o dedo em
  qualquer zoom, giro e canto da tela. A pinça (`pinch`) amplia e gira em volta do ponto entre os dedos, não do centro da tela.
- **Deslize ao soltar** (`glide`): velocidade dos últimos 90 ms, cai a um terço em 0,26 s, mesma distância a 30, 60 ou 120 quadros. Para com um toque, teclado, minimapa, borda do mapa. Nada com "Reduzir animações".
- **Sem saltos** (`TouchGestures`): arrasto, zoom e giro partem da borda do limiar. No meio de um zoom só um giro decidido vira a câmera. Tirar um dedo da pinça deixa o outro arrastando.
- **Toque longo em 420 ms** (era 550), sem intervalo morto entre ele e o toque curto.
- **Folga do dedo** (`FINGER_PX`, `pickNear`): toque até 22 px ao lado de uma tropa a seleciona; com tropas selecionadas, vale como ataque ao inimigo ao lado. Prédio e tropa bem embaixo do dedo vêm antes. O mouse não muda.
- Na visão aproximada, arrastar solta a tropa acompanhada de verdade (antes ela voltava no quadro seguinte).

## Resposta
- **Vibração curta** (`lib/haptics.ts`): seleção, ordem, obra e local inválido; opção nas Configurações. O iPhone não deixa a página vibrar.
- **Botões**: entram apertados no mesmo quadro; o realce do mouse (`:hover`) só existe para quem tem mouse, e não fica preso depois do toque. Regra nova de `:hover` vai dentro de `@media (hover: hover)`.
- **Minimapa**: o quadro da vista acompanha o dedo; território e névoa só são reenviados quando mudam.
- Tela acesa na partida (`lib/wakeLock.ts`), sem recarregar ao puxar um painel para baixo, sem zoom da página nem menu de copiar.

## Comando numa mão (segunda parte)
- **Toque curto é ordem** (`quickOrder`): com tropas selecionadas, o toque no chão move e o toque no inimigo ataca, sem os 420 ms da espera. O que é seu continua sendo selecionado; país sem guerra mostra a
  ficha (`withoutWar`), nunca abre fogo por engano. Opção `tapOrders` (ligada de fábrica). O toque longo segue igual e é o único que ordena cidadãos e ponto de reunião.
- **Anel do toque longo** (`.hold-ring`): fecha em volta do dedo; latão = vai dar ordem, verde = vai marcar área.
- **Área sem ferramenta**: segurar sem ordem a dar e arrastar, ou tocar e arrastar logo em seguida. **✕** acima do painel solta a seleção; **Tropas**, nos controles, seleciona todas as de terra.
- **Planta no dedo** (`ghostPin`, `carryGhost`): fica presa ao chão quando o mapa anda, vai com o dedo quando ele a pega e rola o mapa na beira da tela. Toque nela constrói; toque fora a leva para lá.
- **Estrada**: um dedo desenha, dois movem o mapa; o segundo dedo desfaz o traço em andamento, sem apagar o que já estava marcado.
- **Roda num gesto só**: abre ao encostar, realça o que está sob o dedo e escolhe ao soltar. O toque simples ainda a deixa aberta.
- **Celular em pé**: painel na largura toda, minimapa e roda logo acima (`--dock-h`, medido por `trackDock`). Abas de 38 px, fora da rolagem dos cartões.
- **Dedo tem prioridade** (`moving`): enquanto ele move o mapa, o trabalho sem hora marcada espera, os painéis se atualizam a cada 320 ms e o KGPS não troca a resolução (espera até 3 s; `hold` em `Kgps.sample`).

## Ritmo e paradas
- **Leitura da placa** (`perf/calmReads.ts`): no painel, a espera do three.js por pixels ocupou 23 s de uma partida de 149 s num celular (Mali-G615, Ultra+, 3.1.2; é a função `a` do pacote `TouchGestures.js`,
  que na verdade é o `probeAsync` do three.js). Agora a pergunta sai no máximo uma vez por quadro e não empurra a fila.
- **Miniaturas numa folha** (`Thumbnails.ts`): 4×4 por leitura. As leituras na entrada caíram de 90 para 17, com as 74 imagens idênticas pixel a pixel.
  3.8.0: o PNG sai de um Web Worker (`thumbs.worker.ts`, `thumbSheet.ts`) e, com a partida já aberta, fotografa uma por quadro (`shotsNow`). Motivo: no único registro real da 3.7.0 num celular, virar PNG na página
  somou 5,3 s de trabalho dentro dos quadros travados. No celular simulado 4× mais lento, as imagens não ficavam prontas nem em 60 s; agora, em 18 s. 150 imagens (jogo normal e Grande Guerra) idênticas pixel a pixel.
  Sem `OffscreenCanvas`, a página faz como antes, com o canvas na CPU. Teste: `miniaturas.test.ts`.
- **Exposição** (`AdaptiveExposure`): com a vista parada e a luz igual, mede a cada 2 s em vez de 0,6 s (só celular). Mexeu a câmera, volta a 0,6 s.
- **Ritmo constante** (`perf/pacer.ts`, só celular): em tela de 108 Hz ou mais, se menos de 55% dos quadros saem no tempo da tela, o jogo desenha um sim, um não (60 certinhos em 120 Hz). A média mostrada pode
  **cair** (de 70 para 60) e mesmo assim o movimento fica mais liso. Testa sem a trava depois de 1 min e, se não deu, espera o dobro (até 8 min). Telas de 60 e 90 Hz nunca são travadas.
- **Painéis sem `backdrop-filter`** sobre o mapa (só toque): o desfoque era refeito a cada quadro atrás de um fundo quase opaco. O fundo ficou um pouco mais fechado para compensar.
- **Tamanho igual não refaz a imagem**: o navegador do celular avisa "mudou" várias vezes sem mudar, e cada aviso apagava e recriava as telas.

## Conferido
Celular emulado (844×390, toques reais do navegador), versão 3.6.3 contra esta:

| | 3.6.3 | 3.7.0 |
|---|---|---|
| Pinça fora do centro: o ponto entre os dedos foge | 7,1 a 7,5 unidades | 0 a 0,2 |
| Toque longo até a ordem sair | 551 a 555 ms | 421 a 439 ms |
| Toque 19 px ao lado da tropa | nada | seleciona |
| Leituras da placa na entrada | 90 | 17 |

Gestos novos conferidos em pé e deitado: área, ordem, ataque (Sandbox e Batalha Rápida), ✕, planta, estrada e roda.

Testes: `kgps.test.ts`, `paz.test.ts`, `touch.test.ts`, `cameraToque.test.ts`, `ritmo.test.ts`.
**Falta aparelho de verdade**: aqui não há placa de vídeo, então quadros por segundo, travadas, calor e bateria não foram medidos. Conferir no painel depois de publicar (tempo de `TouchGestures.js:a` e travadas por minuto).
