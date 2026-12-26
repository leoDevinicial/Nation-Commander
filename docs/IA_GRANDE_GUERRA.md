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

**O que ainda falta:** a primeira ofensiva segue depois da janela ideal (Normal 9 a 12 min, Difícil 7 a 10, Brutal 5 a 8), por causa da economia do
começo, e parte das IAs ainda se segura: nas partidas medidas, uma no Normal não atacou e uma no Difícil só atacou aos 31:30.

**Teste:** `shared/test/warStaff.test.ts`.
