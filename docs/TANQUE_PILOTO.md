# Tanque-piloto: o padrão novo levado aos veículos (19/12)

Pedido do responsável pelo projeto: depois dos soldados (`docs/SOLDADO_PILOTO.md`), fazer um tanque no mesmo padrão,
com a referência de forma de um tanque de verdade "levemente menos realista", e mandar a imagem para aprovação antes de
levar aos outros veículos. **Estado: aprovado e levado a todos os veículos no mesmo dia** (seção "Todos os veículos",
no fim).

## O que mudou

- Modelo em `src/game/render/models/pilotTank.ts` (desenho próprio, sem insígnia nem modelo real), ligado em
  `buildTank` (`unitModels.ts`). Pontos de montagem iguais: pivô da torre, boca do canhão, recuo, rodas com o pivô no
  eixo e elos animados.
- Forma: casco e torre em cascos convexos com chanfros, glacis longo, saias laterais em painéis, mantelete grosso, cesto
  traseiro, caixas laterais, freio de boca de duas câmaras e evacuador de gases.
- Rodagem: rodas de apoio com aro, disco e cubo; motriz dentada e tensora; esteira em sapatas (ramo de baixo animado, a
  volta na motriz e na tensora em sapatas inclinadas). Saiu a faixa maciça: as rodas aparecem dentro da esteira.
  O `finishRig` monta a rodagem pelo `rig.pilot` (um jogo de rodas por lado, detalhe só para fora).
- Peças de uso: escotilhas, cúpula com blocos de visão e metralhadora, mira do atirador, fumígenos, faróis com grade,
  grades do motor, escapes, galões, caixas de ferramenta, pá e picareta, cabo de reboque e sapatas de reserva no glacis.
  Alças, parafusos das saias e guias das sapatas só no Alto e no Ultra.
- Acabamento: normal por face, superfície por cor (`armor`, `tread` no `SURFACE`), tom levemente próprio por chapa
  (mesmo tom em todo o plano, sem emenda) e camuflagem em manchas grandes (`aCamo` = escala, 0,11; o tom claro pesa
  metade no veículo, `CAMO.vehicleLight`).
- Material: `eraUnitCamoMaterial(era, raised)` (só para geometrias com `aCamo`, escolhido em `UnitVisual`); torre e
  canhão usam `raised`, sem a lama pela altura local (o shader sujava a torre e o cano inteiros de barro, porque ficam
  perto de y = 0 no próprio referencial; o tanque antigo tinha o cano bege por isso).
- Cor da nação só como faixa: laterais da torre, faixa no teto (lê de cima) e chapa de trás.

## Orçamento

| Detalhe | Antes | Piloto |
|---|---|---|
| Padrão | 5.920 | 5.940 |
| Ultra | 10.600 | 8.440 |
| Ultra+ | 22.572 | 9.492 |

Medido com casco, torre, canhão, rodas (instâncias) e elos.

## Todos os veículos (19/12)

Pedido do responsável pelo projeto depois de aprovar o tanque: "Agora pode levar o padrão para os outros veículos".
Todos os veículos terrestres passaram para o padrão novo, em todas as eras:

| Tropa | Eras 1–3 | Futuro Próximo |
|---|---|---|
| Tanque (`tank`) | `pilotTank.ts` | o mesmo |
| Tanque Moderno (`mbt`) | `pilotMbt()`: casco baixo, glacis em cunha, saias pesadas na frente, torre com bochechas, mira panorâmica, estação remota e cestos | `pilotMbt(true)`: maior, blocos reativos no glacis e nas saias, grade de barras atrás, torre em flecha com proteção ativa e gaiola |
| Blindado (`apc`) | `pilotApc.ts`: 8×8, fundo em V, prancha na cunha, placas laterais, rampa, torre de 30 mm com o comandante na escotilha | o mesmo |
| Artilharia (`artillery`) | `pilotArtillery()` (`pilotTracked.ts`): lagartas, pá traseira, torre grande, obus com freio de boca | `pilotArtilleryFuture()` (`pilotTrucks.ts`): caminhão 6×6 blindado, torre em cunha, patolas |
| Lança-Foguetes (`rocket_artillery`) | `pilotRocket()`: 6×6, casulo de 12 tubos com lona, macacos atrás | `pilotRocketFuture()`: 8×8 blindado, 12 tubos na armação |
| Antiaérea (`mobile_aa`) | `pilotMobileAa()`: lagartas, casamatas com os dois canhões, radar de busca e radome | `pilotMobileAaFuture()`: 8×8 blindado, casulos de mísseis, canhões gêmeos e radar |

Kit comum em `render/models/vehicleKit.ts` (o `pilotTank.ts` passou a usá-lo, com o mesmo número de triângulos):

- Cores por superfície (`ARMOR`, `ARMOR_DK`, `TRACK`, `STEEL`, `GUN`, `RUBBER`, `CANVAS`, `CREW`...), primitivas
  (`box`, `cyl`, `convex`, `mirrored`, `prism`, `crate`, `lathe`, `bore`, `shoe`) e acabamento (`finishArmor` com a
  camuflagem, `finishGear` sem ela).
- Esteira por medida (`trackSpec`: comprimento, bitola, altura, raio e posição das rodas, roletes de retorno) e as
  peças dela (`wrapTrack`, `trackRoadWheel`, `trackSprocket`, `trackIdler`, `trackLinks`, `trackGear`). O
  `finishRig` de `unitModels.ts` monta a rodagem animada só por esse `TrackSpec`.
- Pneu com garras inclinadas, aro e cubo (`tire(r, w, lado)`), um jogo por lado; os veículos sobre rodas dão os eixos
  em `gear.tires` e o `pilotUnit` os registra.
- Peças de uso: tripulante na escotilha sem rosto (`hatchCrew`: balaclava, capacete e fone), galão, fumígenos, antena e
  farol.
- Cada veículo devolve um `PilotVehicle` (casco, torre, canos, casulo, brilho, lançadores e `gear`), e
  `pilotUnit(v)` o transforma no modelo do jogo. As funções antigas (`t90`, `buildApc`, `trackedHull`, `tracks`,
  `roadWheels`...) saíram.

Material: rodas e elos com `aCamo` zerado vão para `eraUnitCamoMaterial(era, 'gear')`, com um pó leve por igual (a
lama pela altura local cobria a roda inteira, porque o referencial dela é o do eixo). No Futuro Próximo, o material
camuflado usa `#aeb6c1` (o mesmo tom da farda): o cinza-azulado da lataria antiga (`#8e97a4`) multiplicava a tinta até
quase o preto.

Triângulos no detalhe padrão (casco, torre, canos, rodas e elos):

| Tropa | Eras 1–3 (antes → agora) | Futuro Próximo (antes → agora) |
|---|---|---|
| Tanque | 5.940 → 5.940 | 5.940 → 5.940 |
| Tanque Moderno | 6.100 → 6.092 | 7.076 → 6.164 |
| Blindado | 4.190 → 4.604 | 4.190 → 4.604 |
| Artilharia | 5.490 → 5.944 | 3.104 → 3.460 |
| Lança-Foguetes | 2.660 → 3.840 | 5.608 → 4.952 |
| Antiaérea | 5.440 → 5.424 | 5.404 → 4.548 |

Todos dentro do orçamento de tropa (até ~6 mil, `CLAUDE.md`).

Pintura de deserto dos veículos segue fora (hoje só a infantaria troca no mapa Deserto,
`src/test/uniformeDeserto.test.ts`). Teste: `src/test/veiculos.test.ts` (elos, rodas simétricas e centradas no eixo,
pneus) e `src/test/unitAnim.test.ts`.
