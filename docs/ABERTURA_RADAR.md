# Abertura: a mesa de radar (26/12)

Pedido do responsável: trocar o radar simples (anéis de CSS com um cone girando) por uma animação mais profissional, com profundidade e vida, e um som
sutil. A abertura toca uma vez por sessão, antes do login ou do menu, e dura 7,2 s mais 2,7 s de
passagem para o planeta do menu (`docs/PLANETA_CARTOGRAFICO.md`), com a tela de entrada já surgindo no meio dela.

## O que se vê
- Uma mesa de radar em 3D, low poly como o jogo. O feixe ergue o relevo facetado na primeira volta; o brilho apaga atrás dele, como fósforo.
- Contatos (quatro aviões e dois navios) que acendem na passagem do feixe, com haste, rastro e etiqueta. O lugar é inventado: nenhum país.
- As letras de "NATIONS COMMANDER" nascem quando o feixe passa atrás delas e douram de novo a cada volta.
- Na saída os textos somem primeiro e a mesa se fecha no planeta do menu, no lugar e no tamanho de `globeFraming` (`src/globe/framing.ts`).

## Código
- `src/ui/intro/radarScore.ts`: a partitura. Um relógio só (funções puras do tempo) para imagem, letras e som. Mudar tempo é aqui.
- `src/ui/intro/radarScene.ts`: a cena em WebGL 2 direto, sem three.js (que ainda está sendo baixado nessa hora). Sem estado: quadro perdido não atrasa nada.
- `src/ui/intro/introSound.ts`: som sintetizado, com contexto próprio (o `AudioService` baixa as gravações do combate ao abrir). Obedece ao mudo e aos
  volumes geral e de ambiente. Cerca de −28 LUFS nos volumes de fábrica.
- `src/ui/screens/IntroOverlay.tsx`: a tela. Estilos `.intro-*` no `index.css`.
- `GlobeBackdrop`: dono da cena, da abertura ao menu; a `IntroOverlay` fica por cima só com os textos.

## Regras
- **Som e navegador:** sem um gesto, o navegador só deixa tocar em sites que a pessoa já usa com som. Se estiver bloqueado, aparece "Toque para ligar o som":
  o primeiro toque liga, o segundo pula. O botão "Pular" e qualquer tecla sempre pulam.
- "Reduzir animações" do jogo: 2,6 s, sem movimento de câmera. Sem WebGL 2 ou se a placa falhar: volta o radar simples em CSS.
- No GLSL, a escala usa a derivada da grandeza contínua (`every(…, f)`): a do `fract` salta e desenha círculos pontilhados falsos.
- Teste em `src/test/abertura.test.ts` (toques no instante do contato, navios na água, letras em ordem).

## Fluidez (26/12, 3.1.1)
A imagem é a mesma (comparada pixel a pixel com a anterior em 14 instantes: nenhuma diferença). O que mudou:
- **Preparo antes do começo** (`RadarScene.prepare`, `stage.ready`): programas, mapa, malha do planeta, fontes e som ficam prontos com a tela ainda preta, por no
  máximo 1,5 s (`HOLD`). O relógio só parte depois. Trabalho novo e pesado entra ali, nunca no meio da abertura.
- **Um quadro por atualização da tela** na abertura; o limite antigo pulava quadros em telas de 75, 90, 100 e 144 Hz (75 Hz virava 37 fps). O limite do menu ganhou folga.
- **Nada de layout por quadro:** posição das letras medida uma vez (`measure`) e barra de progresso por `transform`.
- **A tela do menu monta aos pedaços** (`startTransition` no `App`), para não travar a mesa enquanto ela se fecha no planeta.
