# Soldado-piloto: padrão low poly semirrealista (19/12, 2.5.14)

Pedido do responsável pelo projeto ("NATIONS COMMANDER — Semi-realistic low-poly military character system"):
reformular os soldados em low poly facetado e semirrealista, **começando por uma única unidade-piloto**, avaliar e só
depois levar o padrão às outras classes. Este documento registra as etapas A–D e o padrão que a expansão (etapa E)
deve seguir.

Estado: **aprovado e expandido (19/12, etapa E).** O piloto foi aprovado pelo responsável pelo projeto e o padrão vale
para todas as tropas a pé militares: infantaria, antitanque, forças especiais, engenheiros, explorador, sniper e
observador e os recrutas do quartel. O espião (roupa civil) e os cidadãos ficaram só facetados, sem camuflagem. Ver a
seção E no fim.

## A. Análise do soldado anterior

O soldado de 13/12–14/12 (`soldiers.ts`, seções 5–12 de `INFANTARIA_EFEITOS_E_GPU.md`) já tinha rig completo e
nenhum rosto, mas lia como "manequim" ou "soldadinho de brinquedo":

| Causa | Efeito na tela |
| --- | --- |
| Tubos e elipsoides com sombreamento suave | superfície de plástico moldado, sem plano que pegue a luz |
| Farda de cor chapada | uma peça só, sem tecido |
| Tronco e membros finos (raio do peito 0,123) | silhueta de boneco, ombro caído |
| Mãos e botas pequenas | membros terminam em ponta |
| Colete e mochila em caixas simples | equipamento colado, sem espessura |
| Sem camuflagem | nada diz "militar" de longe além do capacete |

O rig não era o problema e foi preservado inteiro: pivô do quadril, pescoço (`NECK`, `HEAD_LIFT`), ossos e IK dos
braços (`armRig.ts`, `SHOULDER_JOINT`, mãos na arma), comprimentos da perna (`LEG`), pé como peça própria, a arma
(`hk416`, `RIFLE_BUTT`) e toda a animação (`squadGait.ts`, `poseSquad`, `fireSquad`, sway).

## B. O piloto (`src/game/render/models/pilotSoldier.ts`)

Na fase do piloto, só o soldado 0 da infantaria usava estas peças (com chaves de lote próprias). Desde a etapa E,
`kitBase` em `soldiers.ts` monta todo militar com `pilotTorso` (colete, mochila e o equipamento da tropa em
`extras`), `pilotArms` (por `armsWith`), `pilotLegs` (por farda) e `pilotHead` (`headPart`).

### 1. Facetado, não liso
- Toda peça do piloto passa por `finishSoldierPart(g, { facet: true })`: normais por face, cada plano pega a luz
  sozinho. É isso que tira o "plástico".
- Poucos lados em volta: `SIDES = 6` no tronco e nos membros. As facetas são o estilo; não subir para 8–12 para
  "arredondar".
- Volumes de equipamento em **troncos de pirâmide** (`chamfer`: caixa com a face de fora recuada, 12 triângulos), não
  em caixas chanfradas de 24 pontos (~44 triângulos cada; a primeira versão passou de 3,7 mil por isso).
- Peças rígidas curvas (joelheira, cotoveleira) em casca de 10 pontos (`shell`), com a quina na frente.

### 2. Proporções de adulto equipado
- Tronco mais largo e mais fundo: raios `[0.1, 0.112, 0.104, 0.13, 0.114]` com seção `ell [0.7, 1]` (antes
  `[0.092 … 0.123 …]`, `ell [0.66, 1]`), trapézio largo até os ombros e gola alta.
- Braço com deltoide e manga cheia; coxa cheia com bolso de fole; luva com dorso, dedos, polegar e reforço dos nós;
  bota de cano alto com biqueira e sola grossa (garras só no Alto/Ultra).
- Altura, pivôs e comprimentos de osso **iguais** aos do rig: o piloto anima com o mesmo código, sem ajuste.

### 3. Equipamento em peças próprias
- **Capacete:** casco torneado de 9 lados na cor da cobertura (camuflado), borda de borracha, trilhos rentes, suporte
  de visão noturna, contrapeso e jugular. Mesma posição do crânio do rig (`[-0.006, 0.43, 0]`, inclinação 0,1).
- **Rosto:** continua coberto (`buildFace`: balaclava e óculos de `headgear.ts`). Nunca olho, boca ou pele.
- **Porta-placas:** placas da frente e das costas com 0,04 de espessura e recorte de ombro (`PLATE_CUT`), faixa
  lateral com placas dos lados, três porta-carregadores com aba, bolsa administrativa, rádio. Sem mochila, alças
  acolchoadas nos ombros; com mochila, as alças dela cobrem as do colete e estas saem.
- **Cinto de guarnição** acolchoado com dois carregadores, bolsa de descarte e primeiros socorros.
- **Mochila de assalto** afunilada (casco convexo de 10 pontos) com tampa, bolso da frente, garrafas e alças.
- Ferragens miúdas (fivelas, presilhas, antena, alça de resgate, tiras e alça de mão da mochila) só no Alto e no Ultra
  (`fine()`): na câmera do jogo ficam abaixo de um pixel.

### 4. Materiais e camuflagem
- Mesmo material das tropas (`unitPartMaterial`, fosco desde a 2.5.14) e as mesmas superfícies (`paint(hex,
  surface)` → `aSurf`): tecido, borracha, metal das ferragens, a arma em `gunmetal`/`polymer`.
- **Camuflagem por atributo**, não por textura: `finishSoldierPart(..., { camo })` grava `aCamo = 1` nos vértices
  das cores da farda (tecido, tecido escuro, mochila e cobertura do capacete). O `withCamo` do `unitPartMaterial`
  estampa um ruído de valor com domínio torcido na posição **local** da peça (`vCamoP`, antes da instância: a
  mancha não escorrega quando o soldado anda), com três tons tirados da própria cor do tecido (`CAMO`: marrom
  `[0.66, 0.58, 0.47]`, fundo `0.46`, claro `[1.24, 1.2, 1.06]`), bordas com antisserrilhado por `fwidth`.
- Como os tons saem da cor do tecido, a mesma estampa vira floresta no uniforme verde e areia no uniforme de deserto
  (`setSoldierTheater`, `DESERT_UNIFORMS`), sem código a mais. Sem `aCamo`, o material não muda nada: os outros
  soldados, veículos e cidadãos continuam iguais.
- Colete, bolsas, cinto, botas e luvas **não** levam camuflagem: tons lisos coiote, couro e borracha separam o
  equipamento da farda.

### 5. Identidade
A cor da nação fica só nas faixas, como em todo o jogo: faixa do capacete, bandeira da bolsa administrativa, bolso
da manga e etiqueta da mochila (camada `accent`). Nada copiado de outro jogo, nada de país real.

### 6. Orçamento (triângulos)

Medido no fuzileiro da ponta, na fase do piloto (antes dos cortes da etapa E, que tiraram mais ~140 no padrão):

| Peça | Soldado anterior | Piloto (padrão) | Piloto (Ultra) |
| --- | ---: | ---: | ---: |
| Tronco (com mochila) | 474 | 548 | 850 |
| Cabeça e capacete | 532 | 454 | 620 |
| Arma e luvas | 542 | 598 | 1 248 |
| Braço + antebraço (×2) | 208 | 280 | 364 |
| Perna inteira (×2) | 584 | 488 | 632 |
| **Total** | **2 340** | **2 368** | **3 714** |

A esquadra de infantaria fica em ~7,1 mil no padrão (limite do teste `soldados.test.ts`: 7,2 mil; diretriz: ~6 mil por
tropa, hoje 5,4–6,2 mil nas outras esquadras). Conta por peça com o script de bancada
`unitModel('infantry').motion.soldiers` (mesmo cálculo do teste) ou `npx tsx scripts/tris-tropas.ts`.

## C. Avaliação

Bancada própria (fora do repositório) com o soldado 0 de perto (frente, perfil e costas), closes do tronco e das
botas, e a esquadra na câmera do jogo (fov 40, inclinação 0,95 rad) nas distâncias 16 e 48 (padrão) e em escala real
a 48. Conferido:

- **Perto:** facetas legíveis, equipamento com espessura, camuflagem nítida e sem serrilhado, faixa da nação visível.
- **Câmera do jogo (16 e 48):** o piloto se destaca dos dois soldados antigos ao lado (estampa, volume do colete,
  mochila); a silhueta segue lendo como fuzileiro com capacete e arma; a faixa da nação continua o que identifica o
  dono.
- **Luz:** dia, entardecer (luz baixa e quente): as facetas guardam o volume sem estourar; nada brilha.
- **Biomas:** verde (floresta) e Deserto (areia, pelo `DESERT_UNIFORMS`), na era 1 e na era 3.
- **Detalhe:** padrão e Ultra com a mesma silhueta; o Ultra só soma ferragens e garras.
- **Rig:** testes de soldado (`soldados`, `unitAnim`, `bracos`, `armas`, `caminhantes`) passam sem mudar a animação.

## D. Padrão para a expansão

1. Cada classe ganha as próprias funções `pilot*` (ou um `kitDef` piloto por kit) e o piloto passa a valer para os
   três soldados da esquadra; manter as chaves de lote separadas por kit.
2. Facetado (`facet: true`), `SIDES = 6`, volumes em `chamfer`/`shell`/convexos; nada de caixa chanfrada de 24 pontos.
3. Proporções e pivôs do rig intocados; equipamento por cima, com espessura.
4. Camuflagem só no tecido (`camo` com as cores do uniforme da classe); equipamento em tons lisos.
5. Cor da nação só nas faixas. Sem rosto.
6. Ferragens miúdas no `fine()`. Medir: cada esquadra ≤ 7,2 mil no padrão (teste) e mirar ~6 mil.
7. Avaliar perto, a 16 e a 48, ao entardecer e no Deserto antes de seguir para a próxima classe.

Ordem sugerida: os dois outros fuzileiros da infantaria → antitanque → forças especiais → engenheiro → explorador →
sniper e observador → espião (furtivo, roupa civil, sem camuflagem) → recrutas e cidadãos em lote (`walkers.ts`).

## E. Expansão (19/12, depois da aprovação)

Pedido: "Sim, lógico" à pergunta de levar o padrão às outras classes. Feito de uma vez, classe por classe na bancada:

- **Tronco** (`pilotTorso(u, { vest, pack, pouch }, extras)`): o colete vem da posição (`lookFor`): `plate`
  (porta-placas comum), `heavy` (metralhador: protetor de pescoço, aba da virilha, bolsa grande de munição no quadril,
  ombreiras nos braços), `sf` (placas mais finas, carregadores juntos, bolsa canguru, rádio com antena sempre e coldre
  na coxa) e `rig` (colete de peito com quatro bolsas e o arnês cruzado, sem placas). O equipamento de cada tropa
  (estojos de rojão do municiador, cargas e pá do sapador, fita do demarcador, rádio do explorador e do observador,
  capa da arma do sniper, bolsa de hidratação das forças especiais, fuzil pendurado) entra em `extras` e fica
  facetado com o tronco.
- **Cabeça** (`pilotHead(look)`): o capacete de combate é o do padrão novo, com as opções da posição (rede com tiras,
  óculos erguidos, abafadores; `helmetOptions` e `earPro` de `headgear.ts`, as mesmas peças de antes). As outras
  coberturas (corte alto das forças especiais, chapéu de abas do explorador, capuz do municiador) saem de
  `buildCover`, facetadas e camufladas; o chapéu do espião, só facetado.
- **Braços e pernas**: `pilotArms` e `pilotLegs` para as fardas `army` e `sf`, no verde e no Deserto. A farda das
  forças especiais (cinza) vira uma camuflagem cinza e escura pela mesma estampa.
- **Espião**: sobretudo, mangas, calça e sapato com as peças de `soldiers.ts`, facetados (`FACET`), sem camuflagem.
- **Recrutas** (`recruitMotion`, `recruitModel`): saem do mesmo `soldier(..., 'rifle')`, então já usam o padrão; o
  material dos caminhantes (`walkerPartMaterial`) ganhou o `withCamo`.
- **Cidadãos** (`civilianMotion`): só o acabamento facetado; roupas, cores e tradições do Deserto iguais.
- Código antigo retirado: `buildTorso` e `vest` de `soldiers.ts` (o espião e os cidadãos seguem com `buildArms` e
  `buildLegs`).

Cortes para caber no orçamento, só no detalhe padrão (no Alto e no Ultra ficam): polegar e reforço dos nós da luva,
punho da manga, trilhos do capacete e casco de 7 lados (9 nos altos), borda de borracha e jugular do capacete, tira do
peito e alça de mão da mochila e as ferragens miúdas.

Triângulos por esquadra (padrão / Ultra), antes → depois:

| Esquadra | Padrão antes | Padrão depois | Ultra antes | Ultra depois |
| --- | ---: | ---: | ---: | ---: |
| Infantaria | 7 076 | 6 792 | 12 568 | 11 802 |
| Antitanque | 6 922 | 6 916 | 12 158 | 11 162 |
| Forças especiais | 7 048 | 7 126 | 12 470 | 11 594 |
| Engenheiros | 7 088 | 7 048 | 13 012 | 11 936 |
| Explorador | 2 386 | 2 360 | 4 276 | 3 928 |
| Sniper e observador | 4 628 | 4 652 | 8 364 | 7 732 |
| Espião | 1 418 | 1 418 | 1 990 | 1 990 |

("Antes" na infantaria já com o piloto na ponta.) Avaliado na bancada: todas as esquadras de frente e de costas, no
verde e no Deserto, e os recrutas e cidadãos.
