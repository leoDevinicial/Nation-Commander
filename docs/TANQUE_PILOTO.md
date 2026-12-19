# Tanque-piloto: o padrão novo levado aos veículos (19/12)

Pedido do responsável pelo projeto: depois dos soldados (`docs/SOLDADO_PILOTO.md`), fazer um tanque no mesmo padrão,
com a referência de forma de um tanque de verdade "levemente menos realista", e mandar a imagem para aprovação antes de
levar aos outros veículos. **Estado: aguardando aprovação.** Só o `tank` mudou; Tanque Moderno, blindado, artilharia,
lança-foguetes e antiaérea seguem como eram.

## O que mudou

- Modelo em `src/game/render/models/pilotTank.ts` (desenho próprio, sem insígnia nem modelo real), ligado em
  `buildTank` (`unitModels.ts`). Pontos de montagem iguais: pivô da torre, boca do canhão, recuo, rodas com o pivô no
  eixo e elos animados.
- Forma: casco e torre em cascos convexos com chanfros, glacis longo, saias laterais em painéis, mantelete grosso, cesto
  traseiro, caixas laterais, freio de boca de duas câmaras e evacuador de gases.
- Rodagem: rodas de apoio com aro, disco e cubo; motriz dentada e tensora; esteira em sapatas (ramo de baixo animado, a
  volta na motriz e na tensora em sapatas inclinadas). Saiu a faixa maciça: as rodas aparecem dentro da esteira.
  `finishRig` usa `finishPilotRig` quando o modelo marca `rig.pilot` (um jogo de rodas por lado, detalhe só para fora).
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

## Para levar aos outros veículos (se aprovado)

Mesmo kit (`crate`, `convex`, `lathe`, `shoe`, `finishArmor`, `pilotRoadWheel`...), uma página de forma por veículo,
rodagem pelo `finishPilotRig` e o mesmo material. Pintura de deserto dos veículos é uma decisão à parte (hoje só a
infantaria troca no mapa Deserto, `src/test/uniformeDeserto.test.ts`).
