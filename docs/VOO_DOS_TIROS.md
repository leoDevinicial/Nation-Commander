# O dano entra quando o tiro chega (22/12, 2.6.2)

Relato do responsável: "o dano das tropas conta antes de a bala chegar". Era verdade: a simulação tirava a vida no
instante do disparo e o projétil era só desenho. Só a salva do Lança-Foguetes esperava o voo.

- **Regra:** `Simulation.fire` e o tiro em estrada põem o tiro no ar (`launchShot`, `shots`, salvo com a partida) e
  `updateShots` aplica o dano no tick do impacto. Vale para tropas, veículos, navios, torre e Centro de Comando.
- **Tempos:** `shared/sim/ballistics.ts` (`SHOT_SPEED`, `howitzerFlight`, `TORPEDO_SECONDS`), as mesmas constantes que
  `Projectiles.ts` e `Effects.ts` desenham. Arredonda para cima e soma 1 tick, por causa do intervalo entre snapshots.
  Mudou a velocidade de um projétil, mude ali. Partida acelerada: `Effects.shotRate`.
- **Blindado:** um terço do dano em cada uma das três rajadas (`APC_BURST`).
- **Casos:** o tiro sempre acerta o alvo, mesmo em movimento (como antes); vale se quem atirou morrer; não fere quem já
  caiu, saiu do mapa ou fez a paz durante o voo.
- **Efeito no equilíbrio:** dano, alcance e recarga não mudaram. Tiros já no ar contra um alvo que cai se perdem, então
  batalhas grandes duram um pouco mais (300 tropas no `sim-escala`: 28 vivas no fim, antes 7). Na IA × IA (9 sementes, 25 min)
  nada relevante mudou: 1ª ofensiva 12,1 → 12,15 min, perdas até 15 min 8,3 → 8,8 por nação.
- **Testes:** `shared/test/voo.test.ts`.
