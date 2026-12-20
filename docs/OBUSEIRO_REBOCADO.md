# Obuseiro Rebocado (2.6.0, 19–20/12/2026)

Pedido do responsável pelo projeto: artilharia rebocada no lugar do antigo Phalanx móvel, com o **D-30 (2A18)** nas
eras antigas e o **M777** nas novas, puxada por caminhão e com guarnição a pé. Visual aprovado em 20/12.

## Regra (`shared/sim`)

| | Clássico (eras 1–2) | Moderno (era 3+, `TOWED.modernEra`) |
|---|---|---|
| Arma | `UNITS.towed_artillery.weapon`: 42 de dano, alcance 14, 4,5 s | `TOWED.modern.weapon`: 58, alcance 18, 4,5 s |
| Montar/desmontar | 3,5 s (`laySeconds`) | 2 s |
| Setor de tiro | gira inteiro (`arc` = π) | ±45° em volta da carreta (`arc` = π/4) |
| Guarnição | 3 (sai um abaixo de 60% e 30% da vida) | 4 (abaixo de 75%, 50% e 25%) |

- Sai da Fábrica desde a era 1 (`UNIT_ERA`), atalho H. A arma efetiva vem sempre de `unitWeapon(type, era)`.
- Para atirar, a tropa para e monta (`Unit.lay` sobe até `towedLayTicks`); para andar, desmonta antes (`followPath`).
  Alvo fora do setor do moderno: desmonta, vira a peça (`Unit.aim`) e monta de novo. Montada, não é empurrada pela
  separação das tropas.
- Com menos guarnição, a recarga é `mul` vezes mais lenta (`towedCrew`). O reparo devolve a guarnição com a vida.
- Snapshot: `lay` (fração −1..1, negativa ao desmontar) e `aim` (rumo da carreta).
- IA: entra no `factoryMix` da Fábrica. Teste: `shared/test/towed.test.ts`.

## Visual (`src/game/render`)

- Modelos em `models/towedGuns.ts` (`towedClassic`, `towedModern`, caminhões `towTruckClassic`/`towTruckModern`),
  ligados em `models/unitModels.ts` (`towedUnit`, `shot: 'howitzer'`, peça em `BuiltUnit.towed`).
- `towedRig.ts`: `TowedRig` faz o reboque por perseguição (olhal no gancho, arfagem), a montagem em fases (caminhão
  avança `PARK.dist` = 0,9, carreta gira, pernas abrem, cano apruma), o giro do cano no setor, o recuo e a munição.
  A guarnição (chefe `spotter`, demais `gunner`) desce pela traseira do caminhão e vai aos postos; quem a vida levou
  não aparece. Desenhada em lote (`TowedCrewLayer`, um `WalkerBatch` por aparência), aberta e fechada pelo
  `GameRuntime` em volta do laço das tropas (`setTowedCrewLayer`).
- Leque do setor do M777 (`sectorFan`): aparece com a peça selecionada e montada (`TowedRig.setSelected`).
- Miniatura e placa: a peça entra na pose de marcha atrás do caminhão (`Thumbnails.unitPieces`).
- Painel: números pela era da tropa (`unitStatLines(..., era)`, `SelectedUnitInfo.era`).

## Som

Gravações enviadas pelo responsável (`assets/sfx/originais/obuseiro-rebocado/`), recortadas em
`public/sfx/obuseiro-d30.mp3` e `obuseiro-m777.mp3` (`towed_d30`/`towed_m777` no `AudioService`, mesmo nível e
tratamento pela distância do `howitzer`); o tiro escolhe pela peça (`UnitVisual.towedVariant`).

## Pendências conhecidas

- Triângulos acima do teto de ~6 mil com a guarnição (D-30 ~12 mil, M777 ~13 mil); peça e caminhão sozinhos cabem.
- A guarnição some ao cair (sem animação de queda) e usa o tom cáqui, não o uniforme do Deserto.
