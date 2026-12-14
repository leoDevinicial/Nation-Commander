# KNPS — Fase 0 de 13/12: auditoria, linha de base e plano

Pedido: "MASTER PROMPT — KNPS", que pede só a Fase 0 na primeira execução (auditar, medir, planejar; sem mexer no
jogo). Nada do comportamento do jogo mudou nesta entrega. O único código novo é o script de medição
`scripts/knps-fase0.ts`, para repetir a linha de base antes e depois de cada fase.

Classificação usada: **medido** (número de uma execução descrita aqui), **confirmado** (lido no código, com o
lugar), **dado real** (banco de produção, só agregados), **inferido** (conta feita a partir do que foi medido),
**não medido**.

## 1. Resumo

O KNPS não começa do zero. Desde 06/11 já existem, com testes, compressão do transporte, fila de saída limitada,
snapshot extra no tick da ordem, laço de 10 ms, delta, formato binário, leitura num Web Worker, envio por área da
câmera, retomada da conexão, interpolação adaptativa à oscilação, trajetórias de mísseis e aviões, várias regiões
prontas para ligar e reserva automática (Railway → Render). Os 12 arquivos de teste de rede passam (122 testes).

A auditoria não achou motivo para trocar o transporte, o modelo de autoridade nem o delta. Achou cinco problemas
com evidência, por ordem de impacto:

| # | Problema | Evidência | Gravidade |
|---|---|---|---|
| P1 | Ordens somem sem aviso durante quedas curtas, e o jogo mostra a confirmação visual mesmo assim | código + dado real: 20 de 26 partidas tiveram queda; metade das quedas durou menos de 1 s | alta |
| P2 | O salvamento periódico trava o servidor inteiro por ~40–60 ms a cada 30 s numa partida pesada | medido | média |
| P3 | Orçamento e pesquisa aplicados voltam a mostrar o valor antigo por até 1 s | medido: p50 750 ms, máx. 950 ms | média |
| P4 | O laço do servidor acorda por sondagem a cada 10 ms: 0–10 ms de espera evitável em toda ordem | medido | baixa |
| P5 | Faltam as medições que permitiriam ver P1–P4 em produção | confirmado | média (bloqueia validar o resto) |

## 2. Arquitetura real (o que mudou desde a auditoria de 06/11)

A auditoria original está em [KNPS_ARCHITECTURE_AUDIT.md](KNPS_ARCHITECTURE_AUDIT.md). Continua válida, com estas
mudanças:

- **Hospedagem:** servidor principal no Railway, região `iad` (US East), perto do Supabase (`us-east-1`). O Render
  free virou reserva, e `src/net/failover.ts` troca de servidor depois de 20 s sem conexão, nunca no meio de uma sala
  por escolha própria. Confirmado em `src/net/servers.ts` e `docs/DEPLOY_RAILWAY.md`.
- **Transporte:** um WebSocket (TCP + TLS) por jogador. Snapshot em delta (`shared/net/delta.ts`), tropas em binário
  (`shared/net/wire.ts`), compressão pelo transporte ou pelo servidor (`Connection.sendRaw`), leitura num Web Worker
  (`src/net/wireDecode.ts`). Confirmado.
- **Simulação:** servidor autoritativo, 20 ticks/s, laço com acumulador (`Room.onLoop`). As ordens entram em
  `Room.pending`, com no máximo 20 por jogador por tick, e são aplicadas no começo do tick seguinte. Snapshot a cada
  2 ticks, mais um extra para quem deu ordem no tick (`sendQuickSnapshot`). Confirmado.
- **Camada nacional:** as decisões (`set_areas`, `set_budget`, `set_research`, decretos e diplomacia) entram em
  `pendingNational` e são aplicadas no tick seguinte. A mensagem `national` só sai na virada do dia (20 ticks = 1 s
  a 1×), exceto diplomacia, decreto e resposta a pedido (`Room.advanceNational`, linhas 1150–1153). Confirmado.
- **Partida contra a IA no navegador:** o mesmo servidor roda num Web Worker (`server/local/`). Ali não há rede: nada
  deste documento vale para ela, a não ser P2 e P3 (o travamento e o atraso acontecem dentro do Worker).
- **Perda de pacotes:** o TCP retransmite sozinho, então o jogo nunca vê um pacote perdido; vê atraso ou queda. O
  equivalente medido são os "pings sem resposta" (`NetStats`). Confiabilidade feita pelo próprio jogo por cima disso
  seria duplicada: não recomendada.
- **Rollback e lockstep:** continuam sem sentido aqui, pela simulação grande, pela IA e pelos eventos irreversíveis
  (auditoria de 06/11, seção 2). O servidor autoritativo é o que sustenta o KAC.

### O que o pedido descreve e já existe

| Pedido (seção) | No código | Estado |
|---|---|---|
| Telemetria (5.2, 19) | `NetStats` (ping da página e de rede, oscilação, pings sem resposta, cadência, kbit/s), `RttTracker`, `/health` (`knps`, `rttBuckets`, `compression`), painel de conexão | feito; faltas em P5 |
| Classificação da conexão (17) | `NetStats.summary().quality`: boa, instável, ruim ou medindo, com o motivo | feito, sem histerese e sem ninguém que reaja a ela além do painel |
| Jitter e interpolação adaptativa (6.3, 7) | `SnapshotClock` (`src/game/net/interp.ts`): folga de 8 a 160 ms pela oscilação; sobe rápido (0,25) e desce devagar (0,04), um tipo de histerese | feito e testado |
| Fila com prioridade e descarte seguro (9) | só o snapshot é descartável (`Connection.congested`, `KNPS_SEND_QUEUE_LIMIT` 192 KB); ordens, chat e eventos nunca | feito e testado |
| Snapshot incremental com recuperação (10) | delta + keyframe a cada 150 envios + retomada por ponto (`resume`) | feito e testado |
| Banda (11) | compressão, binário, câmera; nenhum tráfego extra de medição | feito e medido |
| Regiões (12) | KNPS-08 pronto para ligar; uma região em uso | feito; ligar é decisão de infraestrutura |
| Continuidade da sessão (13) | troca da sessão anterior (`replaced`), vaga guardada (60 s contra a IA, 3 min entre humanos), pausa por queda, retomada | feito; falta o que P1 descreve |
| Feedback imediato (6.1) | clarão e rádio na ordem; snapshot extra no tick | feito, mas ver P1: o feedback aparece mesmo quando a ordem não saiu |
| Versionamento (23) | `PROTOCOL_VERSION`, recusa de versão diferente, campos opcionais negociados no `hello` (`bin`, `inflate`, `resume`) | feito |

## 3. Linha de base medida

Tudo com `npx tsx scripts/knps-fase0.ts <modo>` e os scripts antigos, servidor real sem rede, nesta máquina (sem
GPU). O tempo da rede (o RTT de cada jogador) se soma a tudo.

| Medida | Valor | Como |
|---|---|---|
| Ordem chega ao servidor → sai o snapshot com o resultado | p50 26 ms · média 25 ms · p95 49 ms · máx. 57 ms | `ordem 300`, laço e relógio reais |
| "Aplicar orçamento" → chega o `national` com o valor novo (1×) | p50 750 ms · média 706 ms · p95 950 ms | `nacional` |
| Salvamento periódico, 505 tropas | `sim.serialize` 38 ms (p50) · `toSave` 42 ms · gzip 6 ms · 56 KB | `salvamento 250`, 1 min de partida |
| Mesmo, 509 tropas depois de 6 min de batalha | `toSave` 44–59 ms + gzip 8–10 ms = 53–69 ms; `sim` 47–55 ms dele | variação do `knps-banda` com o salvamento no fim |
| Tráfego no fio, partida comum (4 nações, 12 min, humano jogado pela IA) | 22 kbit/s · 9,9 MB/h: snapshot 13,8 · `national` 7,8 · `operations` 0,4 kbit/s | `trafego 12` |
| Tráfego no fio, batalha de 500 tropas | 52 MB/h binário; 21 MB/h com a câmera longe (antigo: 267) | `knps-banda.ts 6 250 [2]` |
| Custo do tick, batalha de 500 tropas | ~8,9 ms (medição de 22/11) | `KNPS_TRAJETORIAS.md` |
| Testes de rede | 12 arquivos, 122 testes, todos passando | vitest |

**Dado real** (tabela `matches`, campo `report.connection`, 26 partidas registradas de 20/11 a 10/12; só contagens,
sem jogador nem sala):

| | |
|---|---|
| Partidas com pelo menos uma queda | 20 de 26 |
| Quedas | 46, de 26 jogadores, em 812 min de partida |
| Motivo | "conexão perdida" (1006) 28 · "cliente saiu" (1000/1001) 13 · "cliente refez a conexão" 5 |
| Tempo fora mais longo de cada jogador | menos de 1 s: 13 · 1–5 s: 6 · 5–30 s: 4 · 30 s ou mais: 3 (mediana 0,5 s) |

**Não medido nesta fase:**
- Ping real dos jogadores: o `/health` de produção (`rttBuckets`) não é alcançável desta sessão (o proxy recusa o
  host do Railway).
- Custo do snapshot na página (`GameRuntime.onSnapshot`) num aparelho real.
- Banda real por jogador em produção.

## 4. Problemas

### P1 — Ordens perdidas em silêncio nas quedas curtas

1. **Onde:** `src/game/GameRuntime.ts` `send()` (linha ~2815) e `orderAt()` (~4605–4622); `src/net/GameClient.ts`
   `send()` (~188–201).
2. **Hoje:** `GameClient.send` devolve `false` quando a conexão não está aberta, está reconectando ou parece morta
   (2 pings sem resposta), e a mensagem é jogada fora. O `GameRuntime.send` ignora o retorno. Logo depois, `orderAt`
   mostra o clarão verde e toca o rádio "movendo". Uma ordem mandada num socket que morreu sem avisar fica no buffer
   do navegador e se perde quando ele fecha. As ordens não têm número, então ninguém sabe o que chegou.
3. **Impacto:** o jogador dá a ordem, vê e ouve a confirmação, e a tropa não anda. Numa queda de 0,5 s, as ordens
   desse meio segundo (e as que estavam no socket morto) somem. O servidor pausa a partida quando percebe a queda
   (contra a IA sempre; entre humanos até 3 vezes por jogador, `Room.onDisconnect`), mas a pausa só começa quando ele
   percebe. As ordens dadas antes disso, no socket já morto, foram dadas com o jogo correndo, e nenhuma volta depois
   da retomada.
4. **Evidência:** o código acima; dado real: 20 de 26 partidas com queda, 33 das 46 involuntárias, metade com menos
   de 1 s fora. O selo "Reconectando…" (`ConnectionBadge`) não bloqueia o clique.
5. **Gravidade:** alta. Fere a regra do pedido de nunca mostrar como feito o que não foi feito.
6. **Correção:**
   - número de sequência opcional na ordem (`seq`, crescente por jogador e partida);
   - o servidor guarda o último aplicado por jogador e ignora repetido ou mais velho, o que também protege contra
     replay (KAC);
   - o servidor confirma o `seq` dentro do snapshot que já vai para o jogador (campo pequeno, só quando muda);
   - o navegador guarda as ordens sem confirmação numa fila limitada (32 ordens, 3 s);
   - na volta, o servidor diz o último `seq` aplicado e o navegador reenvia só as posteriores ainda dentro do prazo;
   - as vencidas viram aviso "ordem não enviada";
   - enquanto a ordem espera, a marca na tela fica em "enviando" em vez de "confirmada";
   - tudo só com o servidor anunciando a capacidade no `welcome`; navegador e servidor antigos seguem como hoje.
7. **Riscos:**
   - ordem aplicada duas vezes, se a deduplicação falhar (gastaria recursos em dobro);
   - ordem velha aplicada fora de hora;
   - reenvio na pausa: entre humanos, as ordens na pausa são recusadas (KAC-02), então o reenvio tem de esperar a
     partida voltar ou virar aviso;
   - ordens da batalha local (`scope: 'battle'`) e do manche do drone, que não devem ser reenviadas.
8. **Teste:**
   - queda simulada no meio de uma rajada de ordens: cada ordem aplicada exatamente uma vez;
   - `seq` repetido ou fora de ordem ignorado;
   - ordem vencida vira aviso;
   - cliente sem `seq` segue igual;
   - `server/kac.test.ts` com o replay de `cmd`.

### P2 — O salvamento periódico trava o laço de todas as salas

1. **Onde:** `server/index.ts` (~286–290, a cada `SAVE_INTERVAL_MS` = 30 s) → `RoomManager.persistAll` →
   `Room.toSave` (`sim.serialize()`) → `encodeSave` (`gzipSync`). Tudo síncrono.
2. **Hoje:** numa partida de ~500 tropas, 40–70 ms de bloqueio, ~85% em `sim.serialize()`. Nesse tempo nenhuma sala
   do processo avança, nenhuma ordem é lida e nenhum snapshot sai. Com várias partidas pesadas, cada uma trava uma
   vez (há um `await` de rede entre elas).
3. **Impacto:**
   - a cada 30 s, um tick sai atrasado e dois snapshots chegam colados;
   - a ordem dada nesse instante espera até +60 ms;
   - **inferido:** a interpolação mede esse buraco como oscilação (sobe 25% do desvio na hora e desce 4% por
     snapshot), então numa partida pesada a folga visual fica ~10–20 ms maior que o necessário quase o tempo todo.
4. **Evidência:** `salvamento 250` e a variação do `knps-banda` (seção 3). O atraso do laço no `/health` é um p95, e
   um travamento a cada 30 s (1 em ~3.000 voltas) não aparece nele.
5. **Gravidade:** média. Só em partidas grandes, mas pega todo mundo do servidor.
6. **Correção:**
   - medir antes onde o `sim.serialize` gasta (o texto tem 473 KB) e cortar o desperdício, sem mudar o formato do
     salvamento;
   - se não bastar, salvar em partes ao longo de alguns ticks, ou guardar menos estado derivável;
   - incluir no `/health` o maior atraso do laço da janela, não só o p95.
7. **Riscos:** o salvamento retomado precisa continuar idêntico (`server/persistence.test.ts`, `savedMatches.test.ts`,
   hash do `sim-escala`).
8. **Teste:**
   - critério: `salvamento 250` com bloqueio abaixo de 15 ms;
   - salvar e retomar dá o mesmo estado, byte a byte;
   - `npx tsx scripts/sim-escala.ts hash` sem mudança.

### P3 — Decisões do governo demoram a aparecer

1. **Onde:** `server/Room.ts` `advanceNational` (1133–1153); `src/ui/national/BudgetTab.tsx` (o rascunho é limpo no
   clique, `setEdited(null)`, ~170).
2. **Hoje:** o servidor aplica `set_areas`, `set_budget` e `set_research` no tick seguinte, mas só manda o estado na
   virada do dia. O painel descarta o rascunho no clique e volta a mostrar o valor antigo até lá.
3. **Impacto:** o controle "volta" e depois "pula" para o valor novo; a pesquisa escolhida só aparece como ativa até
   1 s depois. A 0,5× de velocidade, até 2 s.
4. **Evidência:** `nacional`: p50 750 ms, p95 950 ms (1×).
5. **Gravidade:** média para a sensação de resposta; não muda regra nenhuma.
6. **Correção:** depois de uma decisão aceita, mandar o `national` só a quem decidiu, no mesmo tick (no máximo um por
   tick, como a diplomacia já faz). Custo: uma mensagem a mais por decisão.
7. **Riscos:** nenhum de regra (só antecipa a mesma informação, e só ao dono); `national` a mais se alguém mexer sem
   parar (limitado a um por tick e ao ritmo de mensagens que já existe).
8. **Teste:** critério: `nacional` com p95 de no máximo 100 ms; e um teste de sala em que a decisão aparece no tick
   seguinte.

### P4 — Laço do servidor por sondagem

1. **Onde:** `Room.startLoop` (`setInterval` de 10 ms, linha ~748).
2. **Hoje:** o tick sai até 10 ms depois da hora (p95 9 ms, medição de 06/11). Faz parte dos 26 ms medidos de ordem
   até o resultado.
3. **Impacto:** em média ~5 ms a mais em toda ordem, para todo jogador.
4. **Evidência:** `ordem`; atraso do laço no `/health`.
5. **Gravidade:** baixa.
6. **Correção:** agendar a próxima volta para a hora exata do próximo tick (`setTimeout` com o tempo que falta),
   mantendo o acumulador e o limite de 8 ticks por volta.
7. **Riscos:** ritmo da partida (ticks por segundo) e partidas com velocidade diferente de 1×.
8. **Teste:**
   - critério: `ordem` com p50 pelo menos 4 ms menor;
   - 20,0 ticks/s em 10 min a 0,5×, 1× e 2×;
   - testes de sala.

### P5 — Medições que faltam para validar em produção

1. **Onde:** `server/knps/stats.ts`, `/health`, `src/net/netStats.ts`.
2. **Hoje:**
   - não há medida de ordem até o resultado em produção;
   - não há medida do tempo na fila de saída (só o limite);
   - não há medida do maior atraso do laço;
   - não há contagem de mensagens recusadas pelo limite de ritmo: a 1ª violação é "baixa" e não vai para
     `kac_events`, que está vazia;
   - no navegador, não há contagem de ordens não enviadas.
3. **Impacto:** P1–P4 só são vistos em bancada; depois de corrigir não há como provar a melhora com jogadores reais.
4. **Evidência:** código acima; `kac_events` sem nenhuma linha.
5. **Gravidade:** média, porque bloqueia a validação das outras.
6. **Correção:**
   - no `/health`: ordem até o snapshot (p50 e p95), maior atraso do laço, quantas mensagens foram recusadas pelo
     ritmo e a fila de saída das conexões (p95);
   - no painel de conexão: "ordens não enviadas";
   - só agregados, sem identidade nem IP.
7. **Riscos:** custo de medir no tick: amostragem e janelas fixas, como as que já existem.
8. **Teste:** `server/knps.test.ts` lê os campos novos do `/health`; `netStats.test.ts`.

### Itens menores (fora do top 5)

- **Reconexão sem aleatoriedade:** `RETRY_DELAYS` é fixo. Depois de um reinício do servidor (1012), todos os
  navegadores tentam juntos em 250 ms. Na escala de hoje não pesa; somar ±20% aleatórios é trivial (Fase 5).
- **`national` é 35% do fio na partida comum** (7,8 kbit/s). Um delta seria possível, mas o ganho absoluto é pequeno;
  só vale se a banda voltar a ser problema.
- **Limite de 30 mensagens/s descarta ordens em silêncio.** Não há evidência de que já tenha disparado com jogadores
  reais (ver P5). Com o `seq` de P1, a ordem descartada fica visível no navegador.
- **Folga mínima de 8 ms na interpolação:** fica, porque é o que evita o "anda, para" com oscilação pequena.

## 5. Ecossistema Kaiser

- **KAC:** nada aqui muda a autoridade. O `seq` de P1 reforça o KAC (replay de ordem passa a ser ignorado). O dono
  continua vindo da conexão. O reenvio passa pela mesma validação de qualquer ordem.
- **KGPS e KAICS** (`src/game/perf/`): o KNPS não escreve em nenhum botão gráfico. Se um dia a qualidade da conexão
  for usada pelo KGPS (por exemplo, para não culpar a placa por um engasgo da rede), entra como uma evidência
  somente leitura registrada no KAICS, nunca como escrita direta.
- **Contrato de versão:** campos novos são opcionais e anunciados no `welcome`; o `PROTOCOL_VERSION` só sobe se algo
  deixar de ser compatível.

## 6. Plano

Cada etapa é pequena, entra com teste, e o critério é medido com o mesmo script antes e depois.

| Fase | O que | Hipótese | Critério de aceite |
|---|---|---|---|
| 1 (feita 13/12, seção 8) | P5: medições no `/health` e no painel | sem elas nada se prova em produção | campos no `/health`, testados; custo do tick igual (±3%) |
| 2a (feita 13/12, seção 9) | P3: `national` imediato para quem decidiu | a espera é só da cadência | `nacional` p95 ≤ 100 ms |
| 2b (não será feita: decisão de 13/12) | P4: laço agendado na hora do tick | os 0–10 ms são só da sondagem | `ordem` p50 −4 ms ou mais; 20,0 ticks/s em 0,5×, 1× e 2× |
| 2c (feita 13/12, seção 9) | P2: salvamento sem travar | o custo está no `serialize` | `salvamento 250` < 15 ms; salvar e retomar idêntico; hash igual |
| 3 e 5 (feitas 13/12, seção 9) | P1: `seq`, confirmação na volta, fila limitada e reenvio | as ordens perdidas são as da queda | queda simulada: cada ordem exatamente uma vez; replay ignorado; cliente antigo igual |
| 5 (feita 13/12, seção 9) | reconexão com aleatoriedade | — | testes do `GameClient` |
| 4 (não será feita: decisão de 13/12) | delta da `national` | só se o tráfego voltar a pesar | reavaliar com o `trafego` |
| 6 (não será feita agora: decisão de 13/12) | regiões | depende do ping real dos jogadores (`rttBuckets`) | decisão de infraestrutura |
| 7–8 | conferência KAC, KGPS e KAICS; ativação | — | `server/kac.test.ts`; uma etapa por vez, com reversão (cada etapa pode ser desligada por variável de ambiente) |

Não estão no plano, por não terem evidência de benefício:
- WebTransport/UDP: a hospedagem não oferece UDP para serviço web;
- rollback e lockstep;
- confiabilidade feita pelo próprio jogo sobre o TCP;
- uma "máquina de estados" separada sem ninguém que reaja a ela: a classificação atual ganha histerese só quando a
  fila de P1 passar a usá-la.

## 7. Pendências

- Ler o `rttBuckets` de `https://nation-commander-server-production.up.railway.app/health` (bloqueado desta sessão).
  Ele diz se vale uma segunda região.
- Medir o custo do `onSnapshot` num aparelho real e num celular (a bancada daqui não tem GPU).
- ~~A Fase 1 começa só com a aprovação deste plano.~~ Aprovada em 13/12 ("começa"); ver seção 8.
- Ler os campos novos do `/health` de produção depois de publicar e de algumas partidas reais (seção 8).

## 8. Fase 1 (13/12): medições (P5)

Estado: **implementada e testada**. **Não validada em produção** (precisa publicar e ler o `/health` depois de partidas
reais). Nada muda na regra, na velocidade nem no que o jogador recebe; só passa a medir.

### O que entrou

| Medida | Onde | Como |
|---|---|---|
| Ordem → resultado (p50, p95, maior) | `Room.command` / `advance` / `orderDelivered`, `KnpsRoomStats.orderMs` (300 amostras) | da primeira ordem do jogador entrar na fila (relógio real do processo) até sair para ele o primeiro snapshot com ela aplicada, o extra do KNPS-03 ou o normal. Várias ordens no mesmo tick contam uma vez. Fora da medida: pilotagem do drone (10/s, de propósito), ordens com o jogo pausado (e as que ainda esperavam quando a partida pausou: o tempo parado não é atraso) e ordens das batalhas de operação. Se a fila de saída estiver cheia, a ordem espera o primeiro snapshot que sai de fato. A queda do jogador descarta a ordem em espera (a medida é do servidor, não da rede dele) |
| Maior atraso do laço | `RollingSamples.max`, `loopLagMaxMs` | o travamento raro (salvamento, coleta de lixo) que o p95 esconde (P2) |
| Fila de saída (p95 e maior, em bytes) | `Connection.queuedBytes`, `KnpsRoomStats.queueBytes` | amostrada a cada snapshot normal de cada conexão; acima de `KNPS_SEND_QUEUE_LIMIT` (192 KB) o snapshot é pulado |
| Mensagens barradas pelo limite de ritmo | `noteRateLimited`, `rateLimited` | toda mensagem acima do limite (30/s, rajada de 60) e quantas conexões passaram dele, desde que o processo subiu; o diário do KAC continua registrando só a 1ª, a 10ª e a 50ª |
| Ordens não enviadas (navegador) | `GameClient.send` → `NetStats.orderUnsent`; painel → "Ordens não enviadas" | `cmd` (menos a pilotagem do drone) e `national` que o `GameClient` recusou: conexão fechada, reconectando ou dada como morta. Conta a sessão inteira (uma reconexão não zera). Acima de 0, o número fica em latão e aparece uma frase dizendo que o servidor não recebeu essas ordens |

No `/health` (pior caso entre as partidas em andamento, como os campos que já existiam): `knps.loopLagMaxMs`,
`orderP50Ms`, `orderP95Ms`, `orderMaxMs`, `queueP95Bytes`, `queueMaxBytes`, `rateLimitedMsgs`, `rateLimitedConns`.
Só agregados: sem nome, id, IP nem sala.

### Testes

- `server/knps.test.ts` (7 novos):
  - uma amostra por ordem entregue, pelo snapshot extra ou pelo normal; várias ordens no mesmo tick contam uma vez;
  - drone, ordem com o jogo pausado e ordem de antes da pausa ficam fora;
  - com a fila cheia, a ordem espera o snapshot que sai de fato;
  - a queda descarta a ordem em espera;
  - o agregado do `/health` (`RoomManager.stats`) traz os campos novos;
  - `RollingSamples.max`;
  - contagem do limite de ritmo.
- `src/test/gameClient.test.ts` (1 novo): a ordem recusada com a conexão caindo é contada (drone e `view` não), e a conta
  sobrevive à reconexão. `src/test/netStats.test.ts` (teste existente ampliado): o `reset` de conexão não zera a conta.
- Prova de que o teste pega o erro: tirando a condição de pausa e drone do `Room.command`, ou o descarte no laço pausado, o
  teste correspondente falha.
- Suíte inteira: 981 testes passam (973 + 8); lint e typecheck sem erro; build do navegador ok (o `Room` também roda no
  Worker da partida local; `performance.now` existe lá).

### Conferência da medida

`npx tsx scripts/knps-fase0.ts ordem 300` (laço e relógio reais) agora imprime também a medida interna:

| | amostras | p50 | p95 | maior |
|---|---|---|---|---|
| externa (script: da mensagem chegar ao snapshot sair) | 300 | 31,9 ms | 49,3 ms | 59,7 ms |
| interna (`room.knps.summary().orderMs`, o que vai ao `/health`) | 300 | 31,95 ms | 49,29 ms | 59,61 ms |

As duas batem (a interna começa um pouco depois, já dentro do `Room.command`). O p50 desta execução (31,9 ms) ficou
acima do da Fase 0 (26 ms). A medida em si custa microssegundos (abaixo), e a ordem cai num ponto aleatório da
sondagem de 10 ms (P4) e do tick de 50 ms, então a diferença é variação entre execuções, não efeito da mudança. A
comparação justa de P4 será feita com várias execuções antes e depois da Fase 2b.

### Custo do tick (critério ±3%)

Bancada: `advance()` da sala com 4 nações (1 humana, 3 bots) e uma ordem a cada 2 ticks, ignorando os 500 primeiros.
O código de antes vem de uma cópia de `ffc4dc8`. Foram 7 pares; a ordem de quem roda primeiro alterna, porque quem
roda primeiro no par sai mais lento.

| | média do tick (média dos 7) |
|---|---|
| antes (`ffc4dc8`) | 0,559 ms |
| depois | 0,561 ms (+0,4%) |

Dentro do critério. Por execução a média varia cerca de ±7%, então a diferença real é menor que o ruído. O trabalho
novo por tick são algumas operações de `Map` por jogador, uma leitura de `bufferedAmount` e uma amostra por snapshot.

### Riscos e reversão

- Reverter a Fase 1 é reverter o commit. Nenhum dado salvo, protocolo ou campo do snapshot mudou.
- A janela de `orderMs` é de 300 amostras por sala; numa partida longa ela mostra as últimas ordens, não a partida
  inteira (como o `tickMs`).
- O `/health` é público, como antes: os campos novos são números agregados, sem identidade.

### Próximo passo

Publicar só com "publica" e então ler o `/health` de produção (o proxy desta sessão recusa o endereço do Railway; o
usuário consegue abrir no navegador). Fase 2 (2a `national` imediato, 2b laço agendado, 2c salvamento sem travar) só
com a aprovação.

## 9. Fases 2a, 2c, 3 e 5 (13/12)

Decisão do responsável em 13/12: fazer só as importantes (2a, 2c, 3+5 e a espera aleatória da reconexão) e **não** fazer
a 2b (laço agendado: até 10 ms por ordem, imperceptível), a 4 (delta da `national`: o tráfego já é baixo) e a 6
(regiões: depende do ping real em produção).

Estado: **implementadas e testadas**. **Não validadas em produção.**

### 2a — decisão do governo na hora (P3)

- `Room.advanceNational`: depois de `set_areas`, `set_budget` ou `set_research` aceito fora da virada do dia, quem
  decidiu recebe o `national` já naquele tick, só ele e sem eventos (os eventos seguem na fila e vão no próximo envio a
  todos, sem repetir). O navegador já guardava o histórico quando ele vem sem (`applyNationalMessage`).
- Medido (`knps-fase0.ts nacional`, relógio em ticks): antes, p50 750 ms e p95 950 ms; agora a mensagem sai no tick
  seguinte à decisão (0 tick de espera na medida; no relógio real, até 50 ms a 1× mais o atraso do laço). Critério
  (p95 ≤ 100 ms) atendido.
- Teste: `server/knps.test.ts` "orçamento aplicado fora da virada do dia…"; sem a mudança, ele falha.

### 2c — salvamento sem travar (P2)

Medição antes de mexer: o `Simulation.serialize()` fazia `stringify(toSave())`, e o `toSave()` já fazia uma cópia por
`stringify` + `parse` com reviver. O `parse` com reviver era quase todo o custo (12,9 ms contra 0,8 ms sem ele, numa
partida de 515 entidades).

- `Simulation.serialize()` agora faz o texto direto do estado (`saveData`, sem a cópia). O texto sai **idêntico**
  (teste: `serialize() === stringify(toSave())`, com `-Infinity` no meio, e retomar e salvar de novo dá o mesmo texto).
  O `toSave()` continua devolvendo uma cópia para quem precisa do objeto.
- A compressão do salvamento roda fora do laço (`encodeSaveAsync`, `zlib.gzip` no pool de threads do Node; o mesmo
  formato). O `persistAll` guarda o tick de antes da compressão, para uma sala que avança durante ela não ficar sem
  salvar o último estado. A partida local continua com o próprio codec (sem gzip).
- Medido (`knps-fase0.ts salvamento 250`, 505 tropas depois de 1 min de batalha):

| | antes | depois |
|---|---|---|
| `sim.serialize` | 38–42 ms | 7 ms |
| `Room.toSave` | 40–49 ms | 10 ms |
| gzip | 6 ms no laço | fora do laço |
| laço parado no salvamento | ~50 ms | p50 11 ms, maior 14,1 ms |

  Critério (< 15 ms) atendido nesta bancada.
- Os testes de "Salvar e sair" (`savedMatches.test.ts`) passam a usar o codec síncrono: eles esperam uma volta do laço
  (`flush`) e o gzip no pool de threads pode levar mais. O assíncrono tem teste próprio (mesmo salvamento).

### 3 e 5 — ordens que não se perdem nas quedas curtas (P1)

- **Protocolo (compatível):** `cmd` e `national` ganham `seq` opcional; o `welcome` anuncia `orderSeq: true`; na volta
  de uma queda, o servidor manda `orders_seen` com a última ordem numerada que recebeu do jogador nesta partida.
  Servidor antigo: o navegador não numera (como antes). Navegador antigo: manda sem `seq` e o servidor aplica como
  antes. O `PROTOCOL_VERSION` não mudou.
- **Servidor (`Room.freshOrder`):** ordem com número igual ou menor que o último recebido é ignorada (registro
  `protocol.order_repeated`, só informativo). O número vale ao chegar, mesmo que a ordem seja recusada depois (pausa
  entre humanos, recursos): o jogador já recebeu a recusa. A contagem zera em cada partida e não vai no salvamento.
  Não numerados: a pilotagem do drone e as ordens da batalha local das operações.
- **Navegador (`GameClient`):** toda ordem numerada fica guardada (até 32). Na volta:
  - já chegou (número até o `orders_seen`): descartada;
  - dada há até 10 s (`ORDER_RESEND_MS`): reenviada, na ordem, antes das novas (as novas esperam o `orders_seen`);
  - mais velha: aviso "Ordens dadas durante a queda da conexão não chegaram ao servidor…" e entra na conta "Ordens não
    enviadas" do painel.
  O prazo é 8 s, e não os 3 s do plano, porque uma conexão que morre sem avisar só é percebida depois de 2 pings sem
  resposta (5 a 7,5 s); com 3 s, justamente essas quedas perderiam tudo.
- **Página recarregada:** o navegador segue a numeração do servidor (`max(local, orders_seen)`), e a ordem que nunca
  saiu ganha número novo; sem isso, as ordens novas seriam ignoradas como repetidas.
- **Sem resposta em 5 s:** reenvia o que está no prazo com o mesmo número (o servidor ignora as repetidas).
- **Fora de sala na volta** (a partida acabou durante a queda): as guardadas são descartadas sem aviso.
- **Não feito:** a marca "enviando" na tela enquanto a ordem espera. A ordem da queda agora é reenviada sozinha, e a
  que não dá para reenviar vira aviso; a marca fica para se aparecer necessidade.
- **KAC:** o número protege contra a repetição honesta (reenvio, socket velho). Não é defesa contra trapaça: o número
  é opcional por compatibilidade, e repetir as próprias ordens não dá vantagem (cada uma passa pela mesma validação).
  O dono continua vindo da conexão.
- **Reconexão (Fase 5):** a espera de cada tentativa varia ±20% (`Math.random`), para os navegadores não voltarem todos
  no mesmo instante depois de um reinício do servidor.

Testes:
- `server/knps.test.ts`:
  - anúncio no `welcome`;
  - repetida e mais velha ignoradas; sem número, como antes;
  - número inválido recusado na leitura;
  - queda no meio de uma rajada: 7 ordens, reenvio de 3 a 7 numa conexão nova, cada uma aplicada uma vez;
  - decisão do governo numerada não se repete.
- `src/test/gameClient.test.ts`:
  - quem é numerado;
  - reenvio na ordem, antes das novas;
  - a vencida vira aviso;
  - página recarregada;
  - ordem antes do `orders_seen`;
  - espera de 5 s;
  - servidor antigo;
  - fora de sala;
  - espera aleatória da reconexão.

Suíte: 997 testes passam; lint, typecheck e build do navegador sem erro. `ordem` depois das mudanças: p50 25 ms, p95
48,5 ms (igual à linha de base).

### Teste de ponta a ponta (13/12, servidor real + proxy TCP + navegador)

Servidor de verdade (`server/index.ts`), um proxy TCP no meio que derruba (`reset`) ou cala a conexão sem fechar
(`mute`), o `GameClient` real em Node e o Chromium pelo menu do jogo, contra a IA:

| Cenário | Resultado |
|---|---|
| Sem queda: 20 ordens | 20 aplicadas, 0 repetidas |
| Queda com reset no meio de 15 ordens | 15 aplicadas, 0 repetidas |
| Conexão calada (sem aviso) no meio de 7 ordens | **antes da correção: 5 perdidas**; depois: 7 aplicadas |
| Queda de 11 s | 2 vencidas, aviso e contador "Ordens não enviadas" = 2 |
| Governo (orçamento) ida e volta, sem queda e depois de uma queda | 682/819 ms (p50/p95, código antigo) → 21/53 ms; 47–52 ms depois da queda |
| Laço parado com salvamento a cada 2 s, 504 tropas (sonda externa) | 47 → 20 ms |
| Navegador: queda calada | percebida em ~5,4 s; a tropa chegou ao destino; queda de 12 s mostra o aviso e o painel |

O teste achou um problema: a conexão calada só era percebida em ~9 s (3 pings), depois da janela de reenvio de 8 s, e
as ordens vencidas se perdiam. Correção: na partida (snapshots chegando) a conexão é dada como morta depois de 2 pings
sem resposta (`DEAD_AFTER_PINGS_IN_MATCH`, ~5,4–6,6 s medidos) e a janela de reenvio subiu para 10 s.

No navegador sem placa de vídeo (swiftshader) o governo levou ~0,7–0,9 s, contra 4–50 ms do mesmo servidor com o
cliente em Node: provavelmente o quadro lento do renderizador por software atrasando a leitura da mensagem (não
medido em máquina com GPU).

### O que falta para dizer "validado"

- Publicar e acompanhar no `/health` o `knps` (o maior atraso do laço deve cair) e, nas partidas com queda, o registro
  `protocol.order_repeated` (mostra reenvios que chegaram em dobro e foram ignorados).
- Uma queda real no navegador (desligar o Wi-Fi por 1–2 s no meio de uma ordem) para ver a tropa obedecer depois da
  volta.

