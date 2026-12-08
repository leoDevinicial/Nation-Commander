# Som dos tiros, flare e incêndio dos prédios (08/12, 1.8.8)

Pedido do responsável pelo projeto: pós-processamento nos sons de tiros e explosões, flare nos disparos e no fogo,
prédios que pegam fogo antes de cair e um fogo cinematográfico, que se reflete na água e brilha à noite. Tudo é só de
apresentação: nenhuma regra da simulação mudou (`sim-escala hash` não se aplica).

## 1. Pós-processamento do som de combate (`src/game/audio/AudioService.ts`)

Cada som de combate com posição (`playAt`, `playWide`) passa por um tratamento que depende da distância de quem ouve.
`spatialMix` devolve agora também `far` (0 em cima, 1 no limite de audição; a câmera alta também afasta), e
`combatPost(som, far)` (função pura, testada em `src/test/audio.test.ts`) dá os parâmetros:

| Parâmetro | O que faz | Perto → longe |
|---|---|---|
| `cutoff` | passa-baixa do ar (o ar come os agudos) | 17 kHz → 2,5 kHz |
| `wet` | mandada para a reverberação de campo aberto (`outdoorReverb`) | 35% → 145% do valor da classe |
| `echo` | mandada para o eco do terreno (`echoBus`) | 40% → 120% do valor da classe |
| `sub` | subgrave somado às explosões gravadas (`subBoom`, 58 → 24 Hz em ~1 s) | 100% → 70% |
| `delay` | atraso da velocidade do som: o clarão chega antes do estrondo | 0 → 0,18 s (só tiros e explosões) |

As classes ficam na tabela `POST`: fuzis e metralhadoras (`GUN`, pouco eco, sem subgrave), canhões (`CANNON`),
explosões (`BLAST`, mais eco e subgrave; o impacto de míssil é o mais forte), lançamentos (`LAUNCH`, sem atraso) e
passagens de avião e drone (`PASS`, só ar e um pouco de reverberação). Sons sem posição (alerta do silo, nuclear,
foguete espacial) não passam pelo tratamento.

- **Eco do terreno** (`echoBus`, um só para o combate todo): dois rebatimentos em lados opostos (230 ms à esquerda,
  410 ms à direita) que se realimentam cruzados (27%) e perdem agudo a cada volta.
- **Cola do canal de combate** (`combatGlue`): +2,5 dB abaixo de 110 Hz e um compressor com ataque de 5 ms (deixa
  passar o estalo de cada tiro e segura o corpo). Atenção: o `DynamicsCompressorNode` do Web Audio aplica um ganho de
  compensação automático; com limiar −18 dB ele levantava os tiros fracos em ~6 dB e achatava a diferença para as
  explosões. Os valores finais (limiar −10 dB, razão 2,5, ganho 0,7) foram medidos no Chromium contra a versão
  anterior: tiros ~+1 dB (mais a cauda de reverberação), explosões iguais.
- O sintetizado (quando a gravação ainda não carregou) recebe o ar, a reverberação e o eco, mas não o subgrave: ele já
  tem o próprio grave.

## 2. Flare de lente (`src/game/render/Effects.ts`, `streakTexture` em `textures.ts`)

`Effects.lensFlare(ponto, largura, cor, vida, força)`: raio horizontal na tela (sprite aditivo com a textura
`streakTexture`), que acende de uma vez e some. A força e a largura crescem com a noite (`climateUniforms.uNight`).
Entra em todo clarão de boca (`muzzleFlash`), nas explosões (`explosion`), nos clarões grandes (`softFlash`: ignição,
impacto de míssil, interceptação) e, contínuo e tremulante, em cada incêndio.

## 3. Incêndio dos prédios (`src/game/render/FireLayer.ts`)

- **Quando:** prédio pronto, visível (o lembrado na névoa não) e com a vida abaixo de `FIRE_START` (60%). A força
  (`fireLevel`) vai de 0,18 a 1 até 10% da vida; os focos (`fireSpots`) vão de 1 a 3–5 conforme o tamanho. O fogo
  acende em ~2 s, cresce com o dano e apaga em menos de 1 s quando o prédio some.
- **Chamas:** quadros voltados para a câmera com shader próprio (ruído subindo, língua que se curva e se parte,
  núcleo amarelo-claro, corpo laranja, ponta vermelha), todos num só `InstancedMesh` (até 5 por incêndio). O "para
  cima" da chama fica entre o vertical do mundo e o da tela, para ter altura na câmera alta do RTS.
- **Em volta:** halo aditivo que pulsa, flare horizontal, poça de luz laranja no chão, brasas (`THREE.Points`, uma
  reserva circular de 90 a 360) e fumaça preta de fuligem deitada pelo vento.
- **Escala:** o efeito cresce com o prédio só até 3 unidades de lado (`vs`); um QG grande não ganha chamas gigantes.
- **Luz:** `min(4, dynamicLights / 2)` luzes pontuais próprias (0 no Mobile, 1 no Equilibrado, 2 no Alto, 3 no Ultra,
  4 no Ultra+), criadas no início (número fixo, sem recompilar shaders), dadas aos incêndios mais perto da câmera e
  tremulando com eles.
- **Água** (`fireUniforms` em `Water.ts`, ligados por referência como a névoa): os 8 incêndios mais perto da câmera.
  O reflexo é uma faixa estreita na lateral e longa na elevação (como uma luz refletida em água ondulada), partida
  pelas ondulações e com cintilação; onde é forte, cobre o azul (somado, laranja sobre azul saía rosado). Mais um
  brilho laranja fraco na superfície perto do fogo. No reflexo planar (Alto+) as chamas também aparecem no espelho.
- **Noite:** chama, brasas, halo, flare, poça de luz, luz pontual e reflexo crescem com `uNight`.
- **Orçamento:** até 12/20/28 incêndios desenhados (básico/Ultra/Ultra+), os mais perto da câmera; 1 desenho para
  todas as chamas e 1 para todas as brasas.

## 4. Como conferir

- Prévia isolada: `.preview/fire.html?night=1&q=cinematic&az=0.15&el=0.32&dist=30&tx=14` (4 prédios, um sem fogo, água
  na frente; `shots=1` acrescenta disparos e uma explosão com flare). Fora do jogo é preciso dar à água uma névoa
  branca (`fogUniforms.uFogMap`) e as cores do céu da noite (`SKY`).
- No jogo: forçar `snap.hp` dos próprios prédios num `requestAnimationFrame` e a hora pela `weather.update` (ver o roteiro
  de captura usado na 1.8.8).
- Níveis de áudio: tocar `playAt` perto e longe com um `AnalyserNode` ligado ao `master` (Chromium com
  `--autoplay-policy=no-user-gesture-required`) e comparar com a versão anterior.

## 5. Tremor de explosão e teclado do QG (08/12, 1.8.9)

- `Effects.onExplosion` avisa o runtime a cada explosão (inclusive as de dentro dos impactos de míssil), e
  `GameRuntime.blastShake` treme a câmera pela distância **da própria câmera** à explosão (`blastShakeAmount` em
  `CameraController.ts`, testado em `src/test/fire.test.ts`): alcance 30 (pequena) e 45 (grande), força
  0,45/0,75 × (1 − d/alcance)^1,5 e teto 0,55/0,8 no acúmulo. Como a amplitude do tremor é o quadrado do trauma, na
  visão aproximada uma explosão ao lado sacode bem, no zoom mínimo do RTS só a grande mexe e com a câmera alta nada.
  Respeita pausa, partida suspensa e Movimento reduzido, como os outros tremores (`shakeNear`).
- Teclado dos escritórios (`PRODUCTION_GAIN.office`, QG, quartel, mercado, hospital, escola, polícia): 0,2 → 0,1.
