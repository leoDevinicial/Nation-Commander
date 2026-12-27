# Patentes do jogador (27/12)

**Estado: publicado na 3.2.0 (27/12).** Pranchas em `docs/patentes/` (`00-quadro.jpg` tem todas).

## Como funciona
Quem conta é o servidor, sempre. Os números estão em `RANK_RULES` (`shared/rank.ts`); do primeiro ao último degrau são 8.470 de experiência, umas 120 partidas.
- **Conta:** partida online de 5 minutos ou mais entre pessoas com conta em lados opostos, com jogo de verdade dos dois lados (5 obras ou tropas). Contra a IA,
  local, tutorial e Sandbox não contam.
- **Presença:** 40, ganhando ou perdendo. Quem sai antes leva pela parte que ficou (cheio aos 20 min). Quem foi derrotado leva tudo.
- **Vitória:** 120 × (1 − chance de vencer). Num duelo igual são 60; contra alguém muito mais forte, perto de 120; contra iniciante, quase nada. A chance vem de um
  nível de habilidade só do servidor (`skillAfter`), que nunca aparece nem vai ao cliente. Vencer sempre a mesma pessoa rende cada vez menos.
- **Nunca cai.** O valor de cada partida fica gravado com ela (`matches.report.rank`): mudar uma regra depois não tira nada de ninguém.
- **Partidas antigas contam:** o servidor refaz a conta das que já estavam no banco.

## Cuidado com quem tem dificuldade de parar
- **Descanso:** em 18 horas, três partidas valem inteiras, a quarta metade e as outras nada. Jogar sem parar não adianta, e a tela diz isso com calma.
- Sem missão diária, sequência de dias, horário de bônus, sorteio, compra, contagem regressiva, "falta pouco" ou aviso para voltar. Faltar não custa nada.
- O único bônus é o do torneio diário (metade a mais, fora da conta do descanso).
- **Esconder:** `showRank` nas Configurações (e na tela da patente) tira as patentes do menu, das salas e do fim da partida. A experiência segue contando.
- A estrada acaba em Nations Commander: não há contagem infinita depois do topo.

## Na tela
| Onde | O quê |
|---|---|
| Menu, ao lado do Multijogador (`RankPlaque`) | Insígnia, nome e barra. Fica junto do botão onde a patente se ganha e aparece sem rolar no computador e no celular |
| Tela Patente (`RankScreen`) | Insígnia grande, próxima, estado do descanso, as 26, regras e últimas partidas |
| Fim da partida (`RankResult`) | Quanto rendeu e por quê; a barra corre e a insígnia nova aparece. Quando não conta, uma frase diz o motivo |
| Lobby e lista de salas (`RankIcon`) | Ícone pequeno próprio (a insígnia vira borrão abaixo de 40 px). Salas do nível do jogador vêm antes; nenhuma é fechada a ninguém |

Não há fila de partidas (a comunidade ainda é pequena): "adversários do seu nível" é a ordem e a marca nas salas públicas. As salas do torneio não mudaram.

## Onde está no código
- `shared/rank.ts`: patentes, regras e contas puras (`awardFor`, `rankProgress`, `roomFit`). Testes em `shared/test/rank.test.ts`.
- `server/ranks.ts`: `RankBook` (lê as partidas do banco e refaz a conta) e `rankDesk` (o que a sala usa). Sem migração. Testes em `server/ranks.test.ts`.
- `Room.settleRanks` calcula antes de gravar; mensagem `rank` leva só a patente da própria conexão. Partida que o banco não gravou volta com `unsaved`.
- `src/ui/ranks/` (textos em `lore.ts`), `src/state/useRankStore.ts`, imagens em `public/patentes/`. Teste em `src/test/patentes.test.ts`.
- Conferido em 27/12 com as 29 partidas reais do banco (12 contas): os três jogadores mais assíduos começam em Baluarte. Falta ver uma partida nova entre duas contas.

## As 26 patentes
| Nº | Patente | Metal | Do jogo | O que muda no grau |
|---|---|---|---|---|
| 1–2 | Sentinela I · II | ferro bruto | torre de guarda, furo de bala | a luz da torre acende |
| 3–4 | Guardião I · II | aço e ferro | obstáculo antitanque | chapa rebitada no cruzamento |
| 5–6 | Veterano I · II | aço riscado | T26 Pershing, elos de esteira | um elo novo, de latão |
| 7–9 | Baluarte I · II · III | aço em camadas | canhão de costa de 16 pol., mapa Montanhoso | racha; no III, remendo |
| 10–11 | Capitão I · II | aço temperado | Renault FT-17 | mais uma divisa |
| 12–13 | Armistício I · II | bronze de canhão | zepelim, Vickers | a marca das 11 horas acende |
| 14–15 | Versalhes I · II | bronze e prata | obuseiro de 9,2 pol., mapa Europa | mais um grampo |
| 16–17 | Marechal I · II | prata escura | King George V, B-17, canos do M777 | cintas de ouro |
| 18–19 | Uzaq Yollar I · II | latão lixado | caminhão com o M777, mapa Deserto | o aro do sol entra em brasa |
| 20–21 | Grão-Mestre I · II | latão e aço negro | D-30 visto de cima (a agulha da bússola) | as lanças de aço viram ouro |
| 22–23 | Vestfália I · II | prata maciça | ponte, mapa Rios e Pontes | a pedra de ouro fecha a ponte |
| 24–25 | Soberano I · II | ouro velho | oito V-2 como pontas da coroa | brasa nas fendas |
| 26 | Nations Commander | aço negro e ouro | planeta, satélite, doze lâminas | única |

História (inventada para o jogo), o **Primeiro Aço**: a placa do primeiro posto, com um furo de bala, volta à forja a cada patente.
O furo aparece aberto na Sentinela, no Guardião, na Vestfália, no Soberano e no centro do mundo do Nations Commander.

## Decidido em conversa com o responsável
- Só contam partidas online entre humanos; contra a IA e sandbox não dão experiência. Bônus só no torneio diário, nunca por horário.
- A patente não cai. Nomes sérios, ligados ao jogo, às músicas e à diplomacia; não homenageiam jogadores.
- O grau muda a insígnia de forma singela (mesma silhueta, um detalhe) e aparece nos frisos da plaqueta.
- Quanto maior a patente, mais experientes os adversários.
- Patente só de prestígio, sem vantagem na partida.
- Ideia guardada, sem decisão: medalhas para o jogo solo.

## Como refazer as imagens
Os modelos vêm do próprio código do jogo; o metal e a luz são do Blender (Cycles, em Python).
1. `npx tsx scripts/patentes/exportar.ts <pecas>` exporta os modelos montados.
2. Continentes: `land-110m.json` e `land-50m.json` do `world-atlas` em listas de polígonos (`terra110m.json`, `terra50m.json`; `topojson-client`).
3. Python 3.11 com `bpy==4.5.0 numpy pillow shapely`: `PECAS=<pecas> TERRA=<pasta> python scripts/patentes/forjar.py <saida> todas 960 30`
   (~20 min em 4 núcleos, dividindo os ids em 4 processos; prévia: `460 16`).
4. `python scripts/patentes/brilho.py <saida> <pronto>` (halo da brasa) e `node scripts/patentes/pranchas.mjs <pronto> <pranchas>`.

As insígnias soltas, com fundo transparente (960 px), estão em `docs/patentes/insignias/`; as do jogo (`public/patentes/`, 560 e 176 px em WebP) saem delas.

Sem bandeira nem símbolo de exército real, como no resto do jogo.
