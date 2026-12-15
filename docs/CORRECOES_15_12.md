# Caça a bugs de 15/12 (1.8.42)

Pedido do responsável: procurar erros de design e bugs para deixar o jogo mais consertado e fluido.

## O que foi testado
- `scripts/qa-invariantes.ts 1,2,3,4 25 4`: 4 partidas de 25 min com 4 nações, nenhuma invariante quebrada.
- `scripts/qa-fuzz-ordens.ts 30000` e `scripts/qa-fuzz.ts 20000`: nenhuma exceção nem recurso surgindo do nada.
- `scripts/qa-salvamento.ts 1,2 8 4`: retomada idêntica.
- Navegador (Playwright, dev e build de produção, convidado com `VITE_ALLOW_GUESTS`/`ALLOW_GUESTS`): partida contra a
  IA no Deserto e no Continental, atalhos, painéis do topo, roda de ferramentas, globo, painel nacional; nenhum erro
  de página nem do servidor. Medição de memória entrando e saindo de 4 partidas (`HeapProfiler`, foto da memória).

## Corrigido
1. **Esc engolido** (`UpgradePanel.tsx`): o painel de melhoria fica montado a partida inteira e registrava, em fase de
   captura, um ouvinte que parava o Esc sempre (`stopImmediatePropagation`), mesmo fechado. Desde 21/11 o Esc não
   cancelava construção, estrada ou zona nem limpava a seleção. Agora o ouvinte só existe com o painel aberto.
2. **Partida fechada presa na memória** (`GameRuntime.dispose`, `releaseCanvas`): recursos de módulo do three.js (a
   geometria única dos sprites, a textura `lut` do material físico) guardam cada renderizador que os usou; do
   renderizador se chega ao contexto, ao canvas e aos ouvintes de contexto perdido/restaurado do canvas, que apontam
   para a cena. Esses ouvintes nunca eram removidos, e o `gfxEvents` guardava o último contexto. Agora os ouvintes
   usam um `AbortController` solto no `dispose`, o `gfxEvents.detach` larga o contexto e as geometrias de Sprite, Line
   e Points são liberadas. Build de produção, memória depois de fechar cada partida: antes 19,6 → 24,2 → 28,6 → 32,9 MB;
   depois 19,4 → 21,0 → 23,1 → 23,7 MB.
3. **Contra a IA sem servidor** (`MenuScreen.tsx`): o botão exigia o servidor remoto conectado, embora a partida rode
   no aparelho (`wantsLocal`). Com o servidor fora do ar ou atualizando, ninguém jogava nem contra a IA. Agora fica
   ativo quando a partida local está disponível (testado com o servidor desligado).
4. Pedras de arenito do Deserto num tom menos claro (`DESERT_ROCK`).

## Visto e mantido (por desenho)
- O calendário do cenário anda 1 dia por segundo (globo e painel nacional batem).
- PIB do cenário em US$ 0 no começo: conta só a produção dos trabalhadores e dos lotes.
- O destaque fixo da 1.8.0 no menu foi pedido pelo responsável (`CommsNotice`).
