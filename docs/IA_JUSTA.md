# IA justa no Fácil e no Normal (28/12, 3.5.5)

Pedido do responsável: a IA derrotava os jogadores rápido demais (menos de 30 minutos no Normal). Difícil e Brutal não mudaram.

## O que os dados mostraram

- Contra a IA, 12 partidas em três semanas e nenhuma vitória humana.
- Numa partida real da Grande Guerra no servidor: aos 15 min, 11 a 12 mil recursos coletados por pessoa contra 19 a 21 mil por IA; 1 ou 2 tropas contra 16 a 18. Aos 20 min,
  uma das IAs tinha 41 tropas. Entre pessoas, o exército costuma crescer só depois dos 25 min.
- **O Fácil não era o mais fácil:** `armyPerMinute` é um piso, não um teto. Como a IA do Fácil ataca pouco, ela juntava mais tropas que a do Normal (até 32 aos 20 min).
- O revezamento e a medida das ofensivas (`PACE`) só existiam na Grande Guerra. No jogo normal a IA mandava tudo, e um país atacado atraía as outras IAs.

## Regras (`shared/sim/difficulty.ts`, só Fácil e Normal)

| | Fácil | Normal |
| --- | --- | --- |
| Teto do exército (`army`) | 3 + 0,3 por minuto, até 14 | 4 + 0,45 por minuto, até 22 |
| Incursões (`raids`): volta depois de derrubar | 2 construções | 3 construções |
| Passa a tomar capitais | 35 min | 32 min |
| Intervalo entre ataques aéreos (`airRest`) | (sem aviões) | o dobro |

- **No teto**, a IA não forma tropa nem recruta e investe na economia; os navios do Porto continuam.
- **Incursão:** antes da hora da conquista, a ofensiva volta para casa (`TacticalAI.recall`) ao derrubar o combinado ou quando vê o Centro de Comando inimigo abaixo de
  40% de vida. O descanso conta da volta, o próximo alvo tende a ser outro país, e a infantaria não ocupa capitais (`planHold`).
- **Jogo normal:** as ofensivas seguem `waveCap` (a primeira com 5 ou 6 tropas), levam no máximo 60% do exército (`AI_WAVE_SHARE`), as IAs se revezam
  (`waitTurn`) e um país em guerra deixa de atrair as outras. No Normal, `capStep` passou de 3 para 2, também na Grande Guerra.
- Nada depende do que a IA não vê: os limites são por tempo, e a conta das construções é a dela própria.

## Medição

`npx tsx scripts/sim-jogador.ts <dificuldade> <novato|comum|bom> <seed> <min> [humanos] [1 = Grande Guerra]` (com `LOG=1`, a evolução a cada 5 min): a sala de verdade, dois jogadores
simulados contra duas IAs. O jogador simulado segue o ritmo de construção e de exército medido nas partidas reais, pensa devagar e **nunca ataca**. Minuto da queda, 45 min de partida:

| | Antes | Depois |
| --- | --- | --- |
| Normal, novato, jogo normal | 24, 28, 29 (1 de 4 vivo) | 36, 39, 39, 40, 42 (3 de 8 vivos; 4 sementes) |
| Normal, comum, jogo normal | 4 de 4 vivos | 38, 40, 41 (5 de 8 vivos; 4 sementes) |
| Normal, novato, Grande Guerra | 19, 25 (antes da virada para 1939) | 4 de 4 vivos aos 43 |
| Fácil, novato, jogo normal | 17, 34 (2 de 4 vivos) | 4 de 4 vivos |
| Fácil, comum, jogo normal | 22, 27 (2 de 4 vivos) | 4 de 4 vivos |

As sementes são poucas e o jogador simulado não é uma pessoa: vale como comparação, não como promessa de duração. O comum do Normal cai um pouco mais no fim porque a IA,
que antes gastava o exército em ataques seguidos, chega inteira à hora da conquista. `sim-economia`: mesmos critérios de antes. Testes: `shared/test/iaJusta.test.ts`.
