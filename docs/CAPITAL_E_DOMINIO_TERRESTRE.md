# Capital ocupada e domínio terrestre (05/12, versão 1.8.1)

Pedido do responsável: QG destruído não elimina na hora se o país ainda luta, e QG e prefeitura não podem ser tomados
só com bomba nuclear, míssil ou ataque aéreo — é preciso infantaria atacando junto ("domínio terrestre no território").

## Regras (`shared/sim/Simulation.ts`, `CAPITAL` em `shared/sim/config.ts`)

| Constante | Valor | Uso |
| --- | --- | --- |
| `CAPITAL.holdCells` | 6 | distância (até a borda do prédio) em que a infantaria conta como presente |
| `CAPITAL.fallSeconds` | 180 | prazo para retomar a capital ocupada |
| `CAPITAL.retakeHpFrac` | 0,25 | vida com que o QG volta ao ser retomado |

- **Domínio terrestre** (`markDestroyed`): QG ou prefeitura pronta que chegaria a 0 de vida fica com 1 se não houver
  infantaria armada (`armor === 'infantry'`, dano > 0, nem naval nem furtiva — o espião não conta) de quem está em
  guerra com o dono a até `holdCells` (`groundHold`). Vale para qualquer fonte de dano: nuclear, míssil, avião,
  artilharia, tanque. Quem causou o dano recebe o evento `capital` com `phase: 'needs_ground'` (no máximo a cada 20 s
  por prédio; só para ele).
- **Capital ocupada** (`capitalFalls`): com infantaria por perto, o QG que cai não elimina o dono se ele ainda luta
  (`stillFighting`: alguma tropa ou prefeitura pronta). O QG fica com 1 de vida, perde fila e melhoria,
  `fallenUntil = tick + 180 s`, e sai o evento `capital` `fallen`. Enquanto ocupado, não toma dano, não produz
  (`produce` recusado) e não cai de novo.
- **Retomada** (`updateCapitals`, a cada segundo): nenhuma infantaria inimiga por perto e alguma tropa armada de terra
  do dono por perto (`ownGroundNear`) → `fallenUntil` some, vida a 25% e evento `retaken`.
- **Eliminação**: prazo vencido, ou o dono sem tropa nem prefeitura → `defeat(owner)` como antes.
- Prefeitura não tem prazo: com infantaria por perto, a captura segue a regra antiga das cidades.
- Sandbox e tutorial ficam fora (o tutorial termina ao destruir o QG inimigo com qualquer tropa; `Room.start`).
- Testes antigos rodam sem a regra (`Simulation.groundRuleByDefault = false` em `shared/test/setup.ts`); os da regra
  passam `groundRule: true` (`shared/test/capital.test.ts`). Salvamentos antigos voltam com a regra ligada.

## IA (`shared/sim/TacticalAI.ts`)

- `planHold`: QG ou prefeitura inimiga à vista com 1 de vida (ou capital ocupada) recebe até 4 infantes; os que já
  estão a até `holdCells` ficam (saem da reunião na base e não seguram a próxima onda), e os ociosos mais próximos (até
  40 células) vão completar. Sem isso, depois da onda as tropas voltavam para casa e ninguém segurava os 3 minutos.
- Exército com menos de 40% de infantaria: o quartel produz antes da fábrica e a fábrica espera (exército de 8+). No
  fim de partida a IA juntava dezenas de blindados de transporte, que não tomam nada.
- `CAPITAL_LOG=1 npx tsx scripts/sim-economia.ts 3,4 50` mostra os eventos de capital e quem está junto de cada QG.

## Snapshot e KAC

- `PlayerSnapshot.capitalLeft` (segundos) só vai ao dono e a quem está em guerra com ele.
- O evento `capital` (`fallen`/`retaken`) vai ao dono, a quem derrubou e a quem é hostil ao dono; `needs_ground` só a
  quem causou o dano. Nenhum deles cita posição de tropa.

## Interface

- `src/ui/hud/CapitalAlert.tsx`: faixa no topo com o relógio (vermelha para o dono, âmbar para quem ataca) e o botão
  que leva a câmera ao QG (`GameRuntime.focusHq`).
- Textos do registro em `src/game/eventText.ts`; som de alerta/sucesso e trilha em estado de ameaça em `GameRuntime`.
- Guia do Comandante: capítulo da guerra, "Domínio terrestre e capital ocupada" (pt/en/es).
