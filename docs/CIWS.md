# Phalanx CIWS Móvel (removido)

**Saiu do jogo em 19/12 (2.5.14), a pedido do responsável pelo projeto.** Era uma tropa da Era Digital: um 8×8
blindado com um Gatling de 20 mm que derrubava 40% de cada salva do Lança-Foguetes que caísse perto dele e contava
como defesa antiaérea. A página completa de antes está no histórico do git (`git log -- docs/CIWS.md`).

## O que saiu

| Parte | Onde estava |
|---|---|
| Tropa `ciws` (Fábrica, atalho G) e pesquisa `point_defense` (Centro de Pesquisa, atalho G) | `shared/sim/config.ts`, `UNIT_ERA` em `eras.ts` |
| Interceptação pelo Gatling (`CIWS_INTERCEPT`) e o campo `gun` do evento `salvo_intercepted` | `shared/sim/Simulation.ts`, `types.ts` |
| Arma em rajada (`WeaponDef.burst`, `Unit.burstShots`, `burstStart` no tiro), usada só por ele | `Simulation.fire` |
| IA: produzia o CIWS ao ver lança-foguetes e pesquisava a defesa de ponto | `shared/sim/TacticalAI.ts` |
| Modelo `buildCiws`, feixe de canos que girava (`spin`), cano erguido (`lift`) e mira forçada (`aimToward`) | `unitModels.ts`, `UnitVisuals.ts` |
| Perfil de movimento `ciws` | `render/vehicleMotion.ts` |
| Traçantes `gatling` e rajadas de interceptação (`RocketLayer.gunIntercept`) | `Projectiles.ts`, `RocketLayer.ts` |
| Som `gatling` (sintetizado e as gravações `public/sfx/ciws-gatling-*.mp3`) | `AudioService.ts`, `scripts/sfx-preparar.py` |
| Textos (pt, en, es, fr), ícone do painel, mapa operacional e o guia em PDF | `src/i18n/`, `CommandPanel.tsx`, `OperationalMap.tsx`, `docs/guia/` |

Os originais das gravações seguem guardados em `assets/sfx/originais/ciws-gatling/` (catálogo, lote 18).

Ficam no jogo:
- os CIWS desenhados nos navios (fragatas e porta-aviões), que são só parte do modelo do navio (`naval.ts`);
- a interceptação de salvas pela Antiaérea Móvel do Futuro Próximo (`ROCKET_INTERCEPT`, `docs/ERAS.md`).

## Partidas salvas

Partidas salvas pelo jogador e partidas em andamento que voltam depois de reiniciar o servidor passam por
`Simulation.retireCiws` ao carregar:

- CIWS em campo ou a bordo de um navio viram Antiaérea Móvel, com a mesma fração de vida;
- CIWS na fila da fábrica viram Antiaérea Móvel (o custo já pago não volta; a antiaérea é mais barata);
- a pesquisa Defesa de ponto concluída some da lista;
- a que estava em andamento é cancelada e devolve inteiros os recursos e o conhecimento. O US$ dela não volta, porque
  o caixa do país ainda não está ligado quando a simulação carrega.

O servidor recusa a pesquisa `point_defense` e a produção de `ciws` vindas de um navegador antigo (`parseCommand`).

## IA

Sem o CIWS, a IA responde ao lança-foguetes inimigo com a Antiaérea Móvel, mas só a partir do Futuro Próximo, quando
ela intercepta salvas. Na Era Digital, a antiaérea segue só contra ameaça aérea, como antes.

## Testes

- `shared/test/military.test.ts`: um salvamento antigo com CIWS ferido em campo, outro a bordo, um na fila e a
  pesquisa carrega com Antiaérea Móvel e a devolução certa, e a partida segue.
- `npx tsx scripts/sim-escala.ts hash` deu o mesmo resultado antes e depois da remoção.
