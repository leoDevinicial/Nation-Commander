# Sniper (17/12, 2.2.0)

Pedido do responsável: uma tropa de sniper equilibrada, com a imagem de referência "Sniper + Observer // long range
reconnaissance unit" como inspiração de design (dupla de atirador e observador, fuzil de luneta com supressor e bipé,
binóculo e rádio, os dois ajoelhados para mirar).

## Regra (`UNITS.sniper`, `SNIPER` em `shared/sim/config.ts`)

| | Infantaria | Forças Especiais | Sniper |
|---|---|---|---|
| Vida | 70 | 115 | 60 |
| Alcance | 6 | 7,5 | **13** |
| Visão | 11 | 15 | 15 (12 sem o observador) |
| Dano | 9 | 17 | **60** |
| Entre tiros | 1 s | 0,85 s | **4,5 s** |
| Dano/s | 9 | 20 | ~13 |
| Contra veículo | 35% | 80% | 10% (30% no Futuro Próximo) |
| Contra prédio | 100% | 140% | 20% |
| Velocidade | 3,2 | 3,9 | 3,0 |
| Custo (base) | 55 comida | 90 comida, 60 sup., 20 ferro | 80 comida, 90 sup., 30 ferro |

- Quartel, era 3, pesquisa Operações Especiais (a mesma das forças especiais e do espião); tecla T.
- **Limite**: 3 por nação, prontos (inclusive embarcados) e na fila (`Simulation.sniperCount`, `ProduceContext.snipers`,
  `snipers` no snapshot do dono para o botão).
- **Camuflagem** (`UnitDef.camo`, `Simulation.camouflaged`): parado há 3 s (`Unit.still`, ticks fora de `moving` e
  `chasing`) e sem atirar há 4 s (`Unit.revealUntil`, marcado em `fire`). Camuflado, o inimigo só o vê de perto
  (`camoDetected`): 2 células de qualquer tropa ou construção, 5 de um explorador, 8 de uma torre ou delegacia. É a
  mesma ideia do espião, mas o espião é sempre furtivo e o sniper só parado. Nem o satélite o vê camuflado (`canSee`).
- **Revelação**: cada tiro o deixa visível por 4 s. Como o intervalo entre tiros é 4,5 s, há meio segundo camuflado
  entre um tiro e o outro; o jogo pedido é "atirar e trocar de posição".
- **Alvos**: na busca automática, snipers, espiões, engenheiros, antitanque e forças especiais ganham de até 3
  células de vantagem; veículos ficam por último (`acquireTarget` com `attacker === 'sniper'`).
- **Observador**: abaixo de 50% da vida, a visão cai para 12 (`sightOf`).
- **Antimaterial**: com a era da unidade 4 (Futuro Próximo), o multiplicador contra veículos passa a 0,3 (`engage`).
- **IA**: mantém 0/1/2/2 snipers (Fácil/Normal/Difícil/Brutal; `level.snipers`), na vaga das forças especiais do
  quartel.

Duelos (conta simples): o sniper vence 1 infantaria se atirar primeiro (mata em 4,5 s; ela leva 2,2 s para chegar e
precisaria de 6,7 s); perde para 3 infantarias e para forças especiais (chegam em 1,4 s e o matam em ~2,5 s); é
inofensivo contra blindados.

O snapshot leva `camo` em quem o vê (dono, aliados e quem está perto). O KAC não muda: quem não o vê não recebe nada
dele; o tiro o revela antes do evento `shot` sair.

## Visual

- Modelo em `render/models/unitModels.ts` (`buildSniper`): o atirador à frente (kit `sniper`) e o observador ao lado,
  um pouco atrás (kit `spotter`). Capacete de combate, balaclava e óculos, sem rosto (decisão de arte).
- Fuzil de desenho próprio em `render/models/weapons.ts` (`marksmanRifle`, ≈ 1,3 m na escala): coronha com apoio de
  rosto, ferrolho à direita, carregador curto, luneta grande com torres e objetiva, guarda-mão longo, bipé dobrado e
  supressor. Perfil de arma `WEAPON_PROFILES.marksman` (pesado na ponta, coice forte).
- Observador: rádio com antena (ponta na cor da nação), carabina pendurada e o binóculo (`binocularArms`, o mesmo do
  explorador): no peito andando, nos olhos quando o atirador mira.
- **Ajoelhados** (`SoldierPose.kneel`, `KNEEL` em `UnitVisuals.ts`): mirando ou camuflados (`UnitVisual.setCamo`,
  do snapshot), pé esquerdo à frente e joelho direito no chão, pela mesma cinemática inversa da marcha.
- Triângulos: 4,2 mil no padrão, 7,9 mil no Ultra, 11,8 mil no Ultra+ (`npx tsx scripts/tris-tropas.ts sniper`).
- Som próprio `sniper` (`AudioService`, sintetizado): estalo supersônico, boca abafada pelo supressor, ferrolho e eco
  longo.
- Painel da tropa: linha "Camuflagem" (Camuflado/Visível).

Testes: `shared/test/sniper.test.ts` (camuflagem, revelação, alvos, observador, antimaterial, limite).

## Tiro e impactos (17/12)
O sniper dispara uma bala só, rápida (`Effects.bullet` com `suppressed`: clarão de boca pequeno, do supressor), em vez
da rajada da infantaria. No mesmo lote, o impacto das armas leves ficou menor: faísca de 0,07 e poeira translúcida
(`Effects.flash(..., alpha)`), porque o sopro opaco tapava o soldado atingido na câmera próxima. Só visual.

## Som do tiro (18/12, 2.2.1)
O som é feito das gravações reais do fuzil (lote 6, `assets/sfx/originais/metralhadora-tiro/`) por
`scripts/sfx-sniper.py`, sem síntese: o estampido original com o transiente intacto, a faixa aguda dos primeiros 70 ms
realçada, o corpo grave tirado da mesma gravação tocada mais devagar (calibre maior) e uma resposta de impulso de campo
aberto (reflexo do chão, árvores, morro e serra, com os agudos morrendo antes dos graves). Saem 3 variações em
`assets/sfx/gerados/sniper-tiro-N.wav` (48 kHz, 24 bits, estéreo, 4,2 s) e as versões do jogo em
versões mono de 2,4 s (hoje de reserva, em `assets/sfx/gerados/`). Sem os arquivos, toca o sintetizado.

Ainda em 18/12 o responsável mandou a gravação definitiva (`assets/sfx/originais/sniper-tiro/sniper-tiro-gravado.wav`), que é a que toca
(`public/sfx/sniper-gravado.mp3`, ganho 1,75, "minimamente mais fraco" que a montada). A montada fica de reserva em `assets/sfx/gerados/`.

## Nome na tela (19/12, 2.5.10)

Pedido do responsável, para fugir do genérico: `UNITS.sniper.label` é **Franco Atirador**; os dicionários traduzem
para **Francotirador** (es) e **Sniper** (en). O id `sniper`, o código e os documentos seguem com "sniper". O guia em
português foi regerado; o espanhol e o inglês já usavam esses nomes.
