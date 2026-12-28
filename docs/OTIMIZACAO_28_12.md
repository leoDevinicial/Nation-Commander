# Desenho direto (28/12, 3.5.6)

Pedido do responsável: otimização profunda, com mais fluidez e resposta, **sem mudar resolução, qualidade, física nem detalhes**. Só cliente: nada em
`shared/` (além do número da versão) ou `server/` mudou, e os resultados do `sim-escala hash` são os mesmos.

O perfil de uma batalha no Ultra+ mostrou onde estava o tempo: cerca de mil chamadas de desenho por quadro, em quatro ou cinco passes. Quase todas repetem o
material e a câmera da anterior, e o three.js refazia todas as conferências em cada uma.

## O que mudou

| Onde | Antes | Agora |
|---|---|---|
| Desenho (`render/directDraw.ts`, `DirectDraw`) | cada malha passava por programa, luzes, estado da placa e atributos | se o desenho anterior foi igual em tudo isso, só troca a peça (VAO), manda a matriz e desenha: ~75% a 88% das chamadas |
| Escolha do programa (`recall`/`remember`) | material usado na tela e no reflexo, ou em malha comum e lote, montava a descrição do programa a cada troca | a escolha de cada situação fica guardada e volta para o lugar; o three.js confere por cima |
| Envio dos dados (`FrameNumber`) | cada geometria era conferida em todo passe | uma vez por quadro: nada muda na cena entre os passes |
| Listas da câmera (`FrameScene.view`) | os ~970 objetos eram recortados em cada passe | o recorte é feito uma vez, na volta da cena; a câmera recebe ~370. Reflexo e mapa de ambiente seguem com a lista inteira (`everything`) |
| Mapa de ambiente (`EnvironmentProbe`) | textura nova a cada captura: todos os materiais escolhiam o programa de novo no mesmo quadro | a mesma textura, reescrita |
| Memória por quadro (`Bag`, `SolidBatch`, `SquadBatch`, `reliefHeight`, `AmbientLife`, `armRig`) | listas e vetores criados e jogados fora em todo quadro | reaproveitados |

## A imagem é a mesma

Quadro congelado, com o desenho direto ligado e desligado e com a lista nova e a completa: **zero ponto diferente**, sem erro do WebGL. Conferido no jogo normal (Baixo e
Ultra), na Grande Guerra (Equilibrado, e Ultra+ com água) e no Deserto (Ultra+), quatro lugares do mapa em cada um, e também depois de perder e recuperar o contexto
gráfico. Numa batalha viva, com tropas nascendo e morrendo e prédios desabando, 59 comparações seguidas também sem diferença (nesse caso, só o desenho direto).

## Medidas (processador da linha principal por quadro, versões de produção lado a lado, câmera andando, desenho simulado)

| Cenário | 3.5.5 | 3.5.6 | |
|---|---|---|---|
| Jogo normal, Ultra+ (2 pares) | 13,2 ms | 12,0 ms | −10% |
| Grande Guerra, Ultra+ (2 pares) | 20,5 ms | 18,3 ms | −11% |
| Jogo normal, Alto (1 par) | 12,9 ms | 10,6 ms | −18% |
| Grande Guerra, Equilibrado (2 pares) | 12,2 ms | 10,5 ms | −14% |
| Jogo normal, Baixo (2 pares) | 7,6 ms | 7,2 ms | −6% |

- Memória jogada fora por quadro (Grande Guerra, Ultra+): 764 → 544 KB.
- O ganho é de processador. Quem está limitado pela placa de vídeo quase não vê diferença na média de FPS. A máquina de teste não tem placa: falta comparar `low1` e
  engasgos no `client_diag` `perf` depois de publicar.
- Tempo de resposta: o painel e a seleção já respondiam no mesmo quadro desde a 3.3.1, e a ordem segue esperando o próximo tick, igual para todos. O que melhora agora é
  o quadro ficar pronto antes.

## Regras para quem mexer aqui

- **Nunca trocar um atributo** (`setAttribute` ou `deleteAttribute` em cor, normal ou atributo próprio) **de uma geometria já desenhada**: a peça guardada seguiria com o antigo.
  Reescrever os valores e marcar `needsUpdate` pode; para trocar, geometria nova ou `dispose()`. Posição, índice, matrizes e cores de instância são conferidos.
- **Nada na cena muda durante `FrameScene.run`** (já era regra): dados alterados entre dois passes só sairiam no quadro seguinte.
- Ao atualizar o three.js, conferir `renderBufferDirect`, `getProgram` e `updateCommonMaterialProperties`: `CHOICE` lista o que ele guarda de cada material.
- Para comparar imagens, `runtime.direct.enabled = false` devolve tudo ao three.js.
- Testes em `src/test/desenhoDireto.test.ts`.
- Deixado de fora: ler a rolagem das faixas do painel (`ScrollStrip`) fora do React. A conta de layout só mudaria de lugar.
