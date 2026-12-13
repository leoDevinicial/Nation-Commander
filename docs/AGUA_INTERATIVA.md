# Água interativa (14/12)

Pedido: transformar a água de superfície animada em ambiente que responde ao mundo. Navios apoiados na onda,
submarino que mergulha e emerge, esteira que segue o caminho, explosões na água com coluna, anéis e espuma. Tudo
dentro da estética low poly e do orçamento do navegador. É só visual: a simulação (onde o navio está, quem acerta quem)
não muda.

## 1. Auditoria (antes)

| Peça | Como era | Problema |
|---|---|---|
| Superfície (`Water.ts`) | `ShaderMaterial` próprio, 4 ondas de Gerstner no vertex shader (só com a malha de ondas, Alto e acima), normal de ruído no fragmento, reflexo planar ou do céu, espuma da margem | A onda só existia na GPU; nada no jogo sabia a altura do mar |
| Navios (`UnitVisual.update`) | `y = −0,25 + sen(t)·0,035` e jogo/caturro por senos próprios | O casco balançava fora de fase com a onda desenhada; porta-aviões e pesqueiro iguais |
| Esteira | Fórmula no fragmento a partir da posição e do rumo **atuais** (12 navios) | Sempre reta (não fazia curva), sumia na hora ao parar, faixa sem relação com o caminho |
| Submarino | Navio com outro modelo, sempre na superfície | Sem mergulho, sem emersão, sem nada embaixo d'água |
| Explosão no mar | A mesma de terra, em `y = 0` (25 cm acima da água) | Fogo e poeira flutuando sobre o mar, cratera desenhada na água |
| Tiro naval | Fragata e submarino caíam no ramo genérico de tiro | Balas de fuzil saindo da fragata e do submarino |
| Física | Não há motor de física (nem Rapier, nem Cannon); movimento é da simulação no servidor | Nada a integrar: a flutuação precisa ser aproximação visual |
| Câmera | RTS, sempre acima da água | Câmera submersa não se aplica |

## 2. Arquitetura

```
water/waves.ts      modelo único: ondas, perturbações, constantes; gera o GLSL (wavesGlsl, disturbGlsl)
water/WaterField.ts consulta do jogo: height / normal / verticalVelocity / disturb / isWater; estado do mar
water/FoamField.ts  mapa de espuma (render target do mapa inteiro): carimbos com deriva, idade e vida
water/WaterFx.ts    borrifo e bolhas (InstancedMesh fixo) e os eventos: splash, surfaceBlast, underwaterBlast,
                    bubbles, diving, surfacing, torpedo
water/ShipFloat.ts  flutuação e esteira de um navio (sondagem do casco, molas, submarino)
water/WaterDebug.ts depuração (só desenvolvimento)
Water.ts            shader: lê o GLSL gerado, as perturbações, o mapa de espuma e a janela dos submarinos
Effects.ts          WaterHook: explosão rente ao chão sobre o mar vira explosão na água; sem cratera no mar
```

- **Sincronia GPU/CPU.** O GLSL das ondas é gerado de `WATER.waves` (direção, comprimento, amplitude,
  inclinação), e `WaterField.height` usa os mesmos números e as mesmas texturas (solo e costa, lidas com o mesmo
  filtro bilinear). Gerstner desloca o vértice também na horizontal; a consulta desfaz isso com duas iterações (erro
  menor que 2 mm, teste "a altura consultada é a do vértice desenhado"). O relógio da água (`waterField.time`) é
  marcado no início de cada quadro e vale para o shader e para os navios do quadro.
- **Divisão.** Física aproximada (`WaterField`, `ShipFloat`) não depende de espuma nem de partícula; espuma
  (`FoamField`) e borrifo (`WaterFx`) são só visuais; a regra do jogo segue no servidor.
- **Sem malha de ondas** (Baixo e Equilibrado): o plano é liso; o casco sente 30% da onda (`flatFactor`) para não
  ficar duro, e anéis, espuma e esteira funcionam igual (estão no mapa de espuma).

## 3. Superfície

- Cinco ondas com direções espalhadas e comprimentos sem múltiplos simples (9,3 / 6,7 / 4,1 / 2,9 / 1,85 u); a
  menor fica acima de 3× o espaçamento da malha (sem serrilhado). O que é menor vai só na normal do fragmento.
- Amplitude por lugar: morre no raso (como antes), cresce em mar aberto (distância da costa) e com o tempo
  (`WATER.sea`: 0,85 tempo bom, 1,15 chuva, 1,75 tempestade, seguindo devagar).
- Mar grosso: água mais cinza e carneiros em fiapos só nas cristas mais altas.
- Espuma do mapa em placas recortadas por ruído em três escalas (muita espuma fica branca com furos; pouca vira
  flocos) e água aerada turquesa por baixo; a agitação (canal G) entorta a normal do reflexo.

## 4. Navios (`ShipFloat`)

- Sondagem em quatro pontos (proa e popa a 42% do comprimento, costados a meia boca), medidas do casco tiradas do
  modelo. A média dá a altura; proa−popa o caturro; bombordo−boreste o jogo. Casco longo filtra onda curta sozinho.
- Molas por eixo com frequência caindo com √comprimento (porta-aviões lento, pesqueiro rápido), amortecimento abaixo
  do crítico (passa um pouco e assenta) e limites de 0,16 rad (caturro) e 0,2 rad (jogo).
- Andando: proa sobe pouco com a velocidade, aderna para fora na curva, caturra na aceleração. Guinada por fora do
  jogo e do caturro (`rotation.order = 'YXZ'`).
- Esteira por carimbos no caminho real: turbilhão da hélice que se abre, braços de Kelvin nascidos nos ombros da proa
  com deriva para fora, onda da proa. Parado: nada novo (a esteira antiga se desfaz em 5–11 s) e só a água batendo no
  costado de vez em quando.
- Explosão perto: a perturbação entra na altura consultada, então o casco sobe, caturra e assenta sozinho, mais
  perto mais forte.
- Naufrágio: aderna, embica e afunda devagar com bolhas e espuma no lugar.

## 5. Submarino

- Na superfície: mais fundo e mais pesado que um navio.
- Andando mais de 1,2 s: mergulha à cota de periscópio em 2,8 s (proa para baixo), só a vela fora; sente 25% da onda.
  Parado 2,6 s: emerge (proa para cima).
- Mergulho: espuma pelos costados, bolhas, cratera leve. Emersão: fervura e domo largo, depois lâminas de espuma
  escorrendo pelos lados e anel largo.
- Submerso: rastro fino da vela e fervura da hélice (sem o "V" de Kelvin); a água por cima do casco fica mais rala
  (`uSubs`, até 8 perto da câmera), e o casco aparece como sombra escura.

## 6. Explosões e impactos (`WaterFx`)

| Evento | O que aparece |
|---|---|
| `splash` (pequeno, médio, grande) | coroa de borrifo, anel e espuma pelo tamanho |
| `surfaceBlast` | clarão rente à água, coluna em feixe irregular, coroa, névoa clara, espuma, dois anéis, fervura |
| `underwaterBlast` | domo que incha e ferve, coluna branca mais alta e larga 0,28 s depois, bolhas por 3 s, anel lento; sem fogo |
| `torpedo` | rastro de água mexida e bolhas até o alvo (no tempo do som) e explosão submersa |
| navio destruído | fogo no convés + `surfaceBlast` + fumaça; submarino destruído: só `underwaterBlast` |
| míssil no mar | coluna grande, vapor no lugar da poeira, sem cratera |
| saída do míssil do submarino | `splash` grande junto do borrifo que já existia |

Borrifo e bolhas são icosaedros facetados num único `InstancedMesh` (um desenho por quadro, sem transparência
sobreposta); somem encolhendo. Gota que volta ao mar deixa respingo de espuma (até 6 por quadro); bolha na
superfície deixa fervura.

## 7. Desempenho

| Peça | Custo | Limite |
|---|---|---|
| Mapa de espuma | 1 passada extra por quadro, um desenho instanciado, textura RGBA8 | 512 px e 1.536 carimbos (Baixo), 1.024 px e 4.096 (Equilibrado a Ultra), 2.048 px e 6.144 (Ultra+) |
| Borrifo e bolhas | 1 desenho | 160 / 600 / 900 pedaços |
| Perturbações | 16 uniformes, laço no vertex shader só com a malha de ondas | a mais velha dá lugar |
| Flutuação | 4 consultas por navio por quadro | sem limite (barato) |

O borrifo não nasce a mais de 140 u da câmera (a espuma e o anel continuam). O orçamento de efeitos do KGPS
(`fx`) também corta borrifo e espuma nova. Mapa sem mar: nada é criado.

## 8. Depuração

Em desenvolvimento, `localStorage.ncWaterDebug = '1'` e recarregar: grade de pontos amarelos na altura que o jogo
calcula (a malha deve passar por eles), sondas dos cascos em vermelho e a frente de cada perturbação em ciano.

## 9. Validação

- `src/test/agua.test.ts` (11 testes): GLSL gerado das mesmas constantes; altura consultada = vértice desenhado;
  calmaria no raso e mar grosso; anel que se abre e some, vagas limitadas; casco acompanha a onda sem descolar;
  casco grande mexe menos; explosão perto mexe, longe não; submarino mergulha e emerge com as duas transições;
  esteira só andando e em curva; borrifo nunca passa da capacidade e some; torpedo chega e explode submerso.
- Cena de teste no navegador (fragata em curva, pesqueiro parado, submarino mergulhando e emergindo, porta-aviões,
  explosões na superfície e submersa, torpedo, borrifo), em mar calmo, tempestade e sem malha de ondas.
- Partida real (servidor local, mapa Oceano, preset Alto): água, espuma, perturbações e borrifo ligados, sem erro
  no console. A validação pegou a água sendo montada antes dos efeitos (corrigido).

## 10. Fora do escopo

- Câmera embaixo d'água e transição de câmera: a câmera do RTS nunca entra na água.
- Dinâmica de fluidos de verdade (a água não é simulada em grade): ondas analíticas + perturbações + carimbos.
- Mudar a regra (o submarino submerso já é invisível para quem não é submarino na simulação; o mergulho aqui é só
  a leitura visual disso).
