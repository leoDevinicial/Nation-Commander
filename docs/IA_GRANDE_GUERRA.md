# IA da Grande Guerra (26/12)

Vale só no modo Grande Guerra, nas duas guerras (`sim.greatWar` 1 ou 2). O jogo normal não muda: a assinatura do
`npx tsx scripts/sim-escala.ts hash` é a mesma de antes.

## O que mudou

Antes, a onda recebia uma ordem só ("avance até o QG inimigo") e cada tropa chegava na sua hora, uma por uma. Agora a ofensiva é uma
operação com fases (`shared/sim/warStaff.ts`, guardada em `TacticalAI.op` e no salvamento da partida):

| Fase | O que a IA faz |
| --- | --- |
| Reunião (`gather`) | Junta a onda num ponto do caminho por terra, fora do alcance das defesas. |
| Barragem (`barrage`) | A artilharia atira na frente (primeiro torre, ninho e QG) e a força aérea ataca o mesmo setor. |
| Assalto (`assault`) | O grosso avança; com gente bastante, um terço dá a volta pelo flanco. Quem fica sem alvo recebe o próximo; reforços saem em grupos. |
| Retirada (`withdraw`) | Vencida na frente, recua para casa em vez de morrer aos poucos. |

- **Dificuldade** (`STAFF`): o Fácil não flanqueia nem recua. Do Normal ao Brutal, flanco com menos gente, reforço mais rápido, barragem mais longa
  e menos descanso entre ofensivas.
- **Armas combinadas:** a IA compra artilharia para acompanhar a infantaria (`wantGuns`), ergue ninhos e arame, e canhão de costa no mapa com mar.
- **Mar:** desembarque com fogo dos navios de escolta (`navalGunfire`); a tropa que desce na praia vira uma operação própria (`landOperation`) e não recua.
- **Sem trapaça:** só usa o que a IA vê (`canSee`) e os prédios que já descobriu (`air.isKnown`), por comandos comuns. A trégua da virada continua valendo.

## Medição

Reino Unido contra Alemanha, mapa Europa, 40 min, sementes 1 a 3 (`EPOCH=1 MAP_TYPE=europe ARMY_LOG=1 npx tsx scripts/sim-economia.ts 1,2,3 40`):

| Dificuldade | Primeira ofensiva antes | Depois |
| --- | --- | --- |
| Normal | 16:59 a 18:02 | 12:49 a 13:38 |
| Difícil | 17:26 a 19:38 | 13:09 a 17:52 |
| Brutal | 12:40, 17:39 e 18:44 | 11:39, 12:03 e 12:05 |

No Normal, a IA tem de 6 a 20 tropas aos 15 min (antes, 3 a 6).

## Ritmo e equilíbrio (26/12, segunda parte)

Pedido do responsável: "deixa ela realmente equilibrada". A medição com mais países mostrou que a de cima não contava a história toda: **por terra** a
IA atacava cedo demais e com tudo (Brutal aos 6:00, Difícil aos 8:00, Normal aos 10:00) e **pelo mar**, tarde demais ou nunca. A tabela `PACE`
(`shared/sim/warStaff.ts`) dá a mesma hora para as duas:

| | Fácil | Normal | Difícil | Brutal |
| --- | --- | --- | --- | --- |
| Primeira ofensiva (min) | 15:30 | 12 | 10 | 8 |
| Tropas da primeira / quanto o limite cresce | 5 / +2 | 6 / +3 | 14 / +5 | 24 / +8 |
| Reforços (vezes o limite) | 1 | 1,2 | 1,5 | 1,5 |
| Descanso máximo antes de sair com o que tem (min) | 9 | 7 | 5 | 4 |
| Espera pela ofensiva de outra IA no mesmo país (s) | 180 | 100 | não espera | não espera |

- **Uma de cada vez** (Fácil e Normal, `markFront`/`underAttack`): ninguém abre ofensiva contra quem já está sob a de outra IA, nem logo depois.
- **Alvo** (`enemyObjective`): antes vem quem dá para alcançar por terra; no Fácil e no Normal, quem já está em guerra não atrai mais um; depois de um
  recuo, a IA procura outro por 8 min (`repelled`).
- **IA parada:** quem descansou demais sai com um grupo pequeno (`smallWave`), sem gastar o exército todo.
- **Países de ilha e península:** o Porto entra antes das outras obras perto da hora; o lugar na praia fica guardado (`portKeep`); capital longe do mar
  ergue uma torre rumo à costa (`nearestCoast`); a Logística Naval vem primeiro; e a reserva do lanchão não deixa mais o saldo negativo (isso barrava
  qualquer compra e a IA parava por 10 min).
- Nada de recurso ou tropa de graça. No jogo normal nada muda (hash do `sim-escala` igual).

**Primeira ofensiva medida** (mapa Europa, 19 min, semente 1; a hora de cada uma das duas IAs):

| Países | Fácil | Normal | Difícil | Brutal |
| --- | --- | --- | --- | --- |
| Alemanha × França (terra) | 16:00 e 16:00 | 12:01 e 12:00 | 10:01 e 10:00 | 8:01 e 8:00 |
| Rússia × Áustria-Hungria (terra) | 15:31 e 15:31 | 12:01 e 12:00 | 10:01 e 10:00 | 8:01 e 8:01 |
| Reino Unido × Alemanha (mar) | 18:44 e 18:43 | 13:38 e 13:15 | 14:06 e 13:04 | 10:46 e 14:33 |
| Itália × Império Otomano (mar) | 15:31 e 15:31 | 12:12 e 13:02 | 14:55 e 13:01 | 10:19 e 13:50 |

**Humano parado contra três IAs** (`npx tsx scripts/sim-sala.ts <dificuldade> <país> <seed> 21 1`: a sala de verdade, só com quatro infantarias e duas
metralhadoras aos 9 min): no Fácil e no Normal ele chega vivo aos 21 min nas cinco partidas medidas, sempre com uma IA por vez; no Difícil resistiu numa e a
partida acabou aos 19:58 na outra; no Brutal acabou aos 14:56.

**O que ainda falta:** pelo mar, o Difícil sai na mesma hora do Normal (ou até uns 2 min depois), porque a economia do começo não paga antes o Porto, o
lanchão e a tropa; compensa com ofensivas maiores. E a sensação de jogo só se confirma jogando.

**Testes:** `shared/test/warStaff.test.ts`.

## Prazo do assalto (28/12, 3.5.4)

Sem derrubar um prédio inimigo por 4 minutos (`ASSAULT_STALE_TICKS`) ou depois de 12 no total (`ASSAULT_MAX_TICKS`), a ofensiva acaba e a tropa volta para
casa. No Fácil, que nunca recua, uma tropa presa no caminho deixava a operação aberta para sempre, e o revezamento segurava as outras IAs. A tropa
desembarcada fica onde está e se junta à próxima leva.
