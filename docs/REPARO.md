# Reparo por cidadãos (05/12, versão 1.8.2)

Construções prontas e danificadas voltam à vida inteira pelas mãos dos cidadãos, como as obras (`docs/CONSTRUTORES.md`).

## Regra (`REPAIR` em `shared/sim/config.ts`)

| Campo | Valor | O que faz |
|---|---|---|
| `max` | 4 | cidadãos por edifício; cada um rende 1/4 do ritmo |
| `timeFrac` | 0,5 | com 4, a vida inteira volta em metade do `buildSeconds` do prédio |
| `minSeconds` | 20 | piso desse tempo |
| `costFrac` | 0,25 | o reparo de 0 a 100% custa um quarto do `BUILDINGS[t].cost`, pago a cada segundo |

- Comando `repair { buildingId, count }` (0 a 4): soma `count` ao alvo do prédio (`repairTarget`, teto 4); `count = 0`
  encerra. Recusa obra em andamento, prédio inteiro, prédio alheio e capital ocupada (`fallenUntil`).
- `Simulation.staff()` aloca os reparadores (`repairers`) depois dos construtores, com a mesma reserva: saem dos ociosos e,
  se faltar gente, dos empregos mais novos. Em `population()` contam como construtores.
- `updateRepairs()` (1×/s, depois da construção): cura `maxHp / tempo × repairers / 4` e cobra o custo proporcional; sem
  recursos marca `repairStalled` e espera. Vida cheia: evento `repaired` (só o dono) e os cidadãos voltam aos postos. Prédio
  destruído, em obra de novo ou capital ocupada também encerram.
- Snapshot: `repairers`, `repairTarget` e `repairStalled` só para o dono (KAC).

## Interface

- Civis selecionados + botão direito num prédio próprio danificado: `GameRuntime.orderCitizens` manda `repair` com quantos
  cabem (4 menos o alvo atual); quem está numa obra não sai dela, os excedentes ficam e recebem um aviso.
  `CitizenLayer.orderRepair` marca os civis escolhidos (handoff) para que sejam eles a caminhar até o prédio; no roster,
  cada reparador é um posto `build` em volta do prédio.
- Painel do prédio (`RepairLine` em `CommandPanel.tsx`): "Danificado" + **Reparar** (chama até 4 livres), ou o andamento
  (n/alvo, ritmo, "parado: sem recursos") com **+** e **Parar**.
- Evento `repaired`: texto "Reparo concluído" e som de sucesso.

## IA

`TacticalAI.planRepair`: com cidadãos ociosos e sem outro reparo esperando gente, conserta o prédio próprio mais
danificado abaixo de 60% da vida que não tenha inimigo a até 14 células (2 cidadãos por vez).

## Testes

`shared/test/repair.test.ts`: ritmo e custo, conclusão e devolução dos cidadãos, teto de 4, espera sem recursos e snapshot só
do dono, recusas e falta de cidadãos.
