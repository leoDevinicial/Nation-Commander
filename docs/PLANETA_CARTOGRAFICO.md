# O planeta cartográfico do menu (26/12)

Pedido do responsável: o planeta do menu inteiro no estilo da mesa de radar da abertura, com uma passagem fluida de uma coisa para a outra. Vale para todas
as telas fora da partida. O globo da diplomacia (`src/globe/GlobeView.ts`) é outro e não mudou.

## A ideia
A mesa de radar já é um mapa visto do polo norte: os círculos são paralelos e os raios, meridianos. Por isso não existe troca de cena, é **uma tela só**:
1. aos 6 s, ainda com o título, o relevo inventado desce atrás do feixe e o mundo real aparece no lugar;
2. a mesa vira uma cúpula com a borda presa ao aro, e a cúpula se fecha na esfera;
3. o aro graduado não sai do lugar: fica como o anel do planeta;
4. o feixe é o mesmo do começo ao fim: acelera um pouco na passagem, fecha a volta e se acalma (uma volta a cada 15 s no menu).

A tela de entrada aparece por cima quando a esfera está quase pronta. Quem pula vê a mesma passagem, de onde estiver.

## Código
- `src/ui/intro/planet.ts`: `wrapOf`/`wrapPoint`/`WRAP` (disco → esfera), os shaders do planeta, das capitais e do halo, e a malha facetada.
- `src/ui/intro/radarScene.ts`: `RadarScene.render(t, outAt, land)` desenha tudo, da mesa ao menu. Vista final em `VIEW`.
- `src/ui/intro/radarScore.ts`: `beamAngle` (o feixe), `worldFrom`, `WORLD_AT` e `OUT`.
- `src/ui/components/GlobeBackdrop.tsx`: dono da cena e do laço. `src/ui/intro/stage.ts` é a ponte com a `IntroOverlay`, que só tem textos, som e tempos.
- Cores: as da abertura (grafite, latão, azul-aço quase preto). As capitais acendem com o feixe; o país do jogador tem um anel que pulsa.

## Mapa
`src/ui/intro/planet-map.webp` (81 KB) guarda distância até a costa, distância até a fronteira e altura. Fontes em domínio público: Natural Earth 1:50m e
ETOPO1 (NOAA). Refazer com `python3 scripts/planeta-mapa.py <pasta>` (instruções no arquivo). O relevo é exagerado de propósito.

## Regras
- Sem o mapa (rede falhou), o planeta fica só com a grade; sem WebGL 2, o fundo é CSS. O menu nunca espera.
- "Reduzir animações": a mesa apaga e o planeta acende já pronto, sem nada andar, e gira a 1/4 da velocidade.
- Na placa fraca (perfil Mobile/Baixo) as facetas são maiores; o desenho é o mesmo.
- No celular em pé o menu passa por cima do planeta: `.backdrop-planet` baixa a luz dele.
- Teste em `src/test/abertura.test.ts`.
