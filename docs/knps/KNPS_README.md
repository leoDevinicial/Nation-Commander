# KNPS — Kaiser Network Performance System

Sistema da série Kaiser para a rede do Nation Commander: transporte, cadência de estado, fila de saída, reconexão e
medição de conexão. Objetivo: o menor atraso **evitável** para todos os jogadores, sem mudar as regras da partida para
ninguém e sem tirar autoridade do servidor nem do KAC.

O KNPS não elimina distância física. O que ele faz é tirar o atraso que o próprio jogo criava (dados demais, fila,
cadência) e medir o resto. A parte que depende de onde o servidor está (região) é decisão de infraestrutura: ver
[KNPS_REGIONAL_INFRASTRUCTURE.md](KNPS_REGIONAL_INFRASTRUCTURE.md).

## Nomes

- **KACS** (nome usado no documento do KNPS) = **KAC — Kaiser Anti Cheat** no código (`server/kac/`, `docs/kac/`).
  Os identificadores do KAC não foram renomeados.
- **KGPS / KAICS**: qualidade gráfica adaptativa (`src/game/perf/`). O KNPS não mexe neles; o painel de rede fica ao
  lado do painel de desempenho, separado.

## Estado das capacidades

Legenda: **feito** (código + teste + medição), **parcial**, **proposto**, **fora do alcance do código**.

| Id | Capacidade | Estado | Onde | Prova |
|---|---|---|---|---|
| KNPS-01 | Compressão do transporte (permessage-deflate com contexto) | feito | `server/knps/transport.ts`, `server/index.ts` | `server/knps.test.ts` (negociação real e bytes no fio < 20%); navegador negociou a extensão (`.audit/knps_e2e.cjs`) |
| KNPS-02 | Fila de saída limitada: snapshot substituível é pulado na conexão congestionada, eventos guardados | feito | `Connection.congested`, `Room.broadcastSnapshot` | `server/knps.test.ts` |
| KNPS-03 | Resposta imediata: snapshot extra no tick em que a ordem do jogador é aplicada | feito | `Room.advance` / `sendQuickSnapshot`; interpolação por ticks em `GameRuntime` | `server/knps.test.ts` |
| KNPS-04 | Laço do servidor mais fino (10 ms em vez de 25 ms) e medição do tick | feito | `Room.startLoop/onLoop`, `server/knps/stats.ts`, `/health` | partida real: tick p95 2 ms, atraso do laço p95 9 ms |
| KNPS-05 | Medição no cliente (ping, p95, oscilação, pings sem resposta, cadência, dados) e painel | feito | `src/net/netStats.ts`, `src/ui/hud/NetPanel.tsx` | `src/test/netStats.test.ts`; painel visto no jogo |
| KNPS-06 | Reconexão rápida (pings sem resposta, tentativas curtas, rede de volta) | feito (entrega anterior) | `src/net/GameClient.ts` | `src/test/gameClient.test.ts` |
| KNPS-07 | Servidor numa região mais perto dos jogadores | fora do alcance do código (decisão de infraestrutura) | Render | ver regional |
| KNPS-08 | Várias regiões: salas marcadas pela letra da região, escolha pelo menor ping, troca de servidor ao entrar por código, lista pública somando todas as regiões | feito (pronto para ligar) | `server/knps/region.ts`, `src/net/regions.ts`, `regionState.ts`, `regionFlow.ts`, `RegionPicker` | `server/knps.test.ts`, `src/test/regions.test.ts`; duas regiões locais (`.audit/knps_regions.cjs`): sala criada na região F, jogador da região V viu na lista, entrou e trocou de servidor sozinho |
| KNPS-11 | Ping de rede medido pelo servidor (ping de protocolo, sem o tempo da página), enviado ao jogador e usado na classificação | feito | `server/index.ts`, `RttTracker`, `NetStats.network` | testes acima |
| KNPS-12 | Ping de cada jogador no lobby (justiça: todos veem a conexão de todos antes de começar) | feito | `RoomPlayerInfo.ping`, `LobbyScreen` | `server/knps.test.ts` |
| KNPS-13 | Agregado do ping real dos jogadores por servidor (faixas, sem identidade nem IP) | feito | `RegionTelemetry`, `/health` → `rttBuckets` | `server/knps.test.ts` |
| KNPS-09 | Snapshot por diferença (delta): só as unidades, prédios, nações e campos que mudaram; keyframe a cada 150 envios e na reconexão | feito (15/11) | `shared/net/delta.ts`, `Room.snapshotJson`, `GameClient` | `shared/test/delta.test.ts` (600 snapshots aleatórios idênticos, ordem inclusive), testes de servidor lendo pelo decodificador; ver `KNPS_DELTA_E_FLUIDEZ.md` |
| KNPS-14 | Compressão pelo servidor quando o WebSocket chega sem permessage-deflate (proxy no caminho): o navegador avisa no `hello` (`inflate`) e recebe binário deflate-raw | feito (15/11) | `Connection.sendRaw`, `GameClient` (`DecompressionStream`), `/health` → `compression`, painel → "Compressão" | `server/appDeflate.test.ts`, `src/test/gameClient.test.ts`; navegador com `KNPS_NO_DEFLATE=1` |
| KNPS-15 | Interpolação sem engasgo: parte do ponto desenhado e folga pela oscilação medida na chegada | feito (15/11) | `src/game/net/interp.ts`, `GameRuntime`, `AirLayer`, `CargoLayer` | `src/test/interp.test.ts` (rede irregular: 61 quadros parados e salto de 0,94 → 0 e 0,21) |
| KNPS-16 | Medições da Fase 1 de 13/12: ordem → resultado (p50, p95, maior), maior atraso do laço, fila de saída (p95, maior), mensagens barradas pelo limite de ritmo e ordens não enviadas no painel | feito (13/12), falta ler em produção | `server/knps/stats.ts`, `Room` (`orderQueued`/`orderApplied`), `/health` → `knps`, `NetStats.orderUnsent`, painel → "Ordens não enviadas" | `server/knps.test.ts`, `src/test/gameClient.test.ts`, `src/test/netStats.test.ts`; `knps-fase0.ts ordem` (medida externa e interna iguais) |
| KNPS-17 | Fases 2a, 2c, 3 e 5 de 13/12: decisão do governo no tick seguinte, salvamento sem travar (laço parado ~50 → ~11 ms), ordens numeradas com reenvio na volta de uma queda (10 s) e aviso das vencidas, reconexão com espera ±20% | feito (13/12), falta validar em produção | `Room.advanceNational`, `Simulation.serialize`, `encodeSaveAsync`, `Room.freshOrder`, `orders_seen`, `GameClient.sendOrder/releaseOrders` | `server/knps.test.ts`, `server/persistence.test.ts`, `src/test/gameClient.test.ts`; ver [Fase 0 de 13/12, seção 9](KNPS_FASE0_13_12.md#9-fases-2a-2c-3-e-5-1312) |
| KNPS-10 | WebTransport (UDP/QUIC) | não viável na hospedagem atual | — | precisa de HTTP/3 com UDP no servidor; o Render não oferece para serviços web |
| — | Rollback / lockstep | não se aplica | — | simulação grande com IA, economia e eventos irreversíveis; servidor autoritativo é o modelo certo (auditoria, seção 2) |

## Qualidade da conexão (painel)

Critérios fixos, mostrados com o motivo (não é nota científica nem é usada pelo KAC):

| Classificação | Quando |
|---|---|
| ruim | ping p95 > 250 ms **ou** mais de 10% dos pings sem resposta em 5 s |
| instável | oscilação média > 40 ms, **ou** intervalo p95 entre snapshots > 300 ms, **ou** ping p95 entre 150 e 250 ms |
| boa | nenhum dos casos acima |
| medindo | menos de 3 amostras de ping |

O ping inclui o tempo que a página leva para ler a resposta: com o jogo a poucos quadros por segundo ele sobe junto.

## Regras que o KNPS segue

- O servidor continua sendo a única autoridade. Nada do KNPS muda a velocidade, o tick, o dano ou a ordem de execução
  para um jogador específico. O snapshot extra (KNPS-03) é só uma foto do mesmo estado, mais cedo.
- Só se descarta o que é substituível (snapshot inteiro, o próximo traz tudo). Ordens, confirmações, mensagens de sala,
  chat e eventos nunca são descartados.
- O snapshot extra sai pelo mesmo filtro de névoa do KAC (`makeSnapshot` com o visualizador); não há caminho novo de dados.
- Ping alto ou conexão instável nunca é sinal de trapaça (KAC: `docs/kac/KAC_ENFORCEMENT_POLICY.md`).
- Nenhum teste de velocidade nem tráfego extra: as medições usam o ping de vida que já existia e os snapshots.

## Como medir

```bash
npx tsx scripts/knps-baseline.ts 12 3
```

Partida contra bots no servidor, sem rede: tamanho dos snapshots, kbit/s, ganho da compressão e custo do tick.

```bash
curl -s http://localhost:8787/health
```

Inclui `knps`: pior tick p95, atraso do laço p95 e maior, ordem → resultado (p50, p95, maior), fila de saída (p95 e
maior, em bytes), snapshots enviados, extras e pulados, e as mensagens barradas pelo limite de ritmo desde que o
processo subiu (`rateLimitedMsgs`, `rateLimitedConns`). Ver [Fase 0 de 13/12, seção 8](KNPS_FASE0_13_12.md#8-fase-1-1312-medições-p5).

Configuração de várias regiões: [guia regional](KNPS_REGIONAL_INFRASTRUCTURE.md#como-ligar-várias-regiões-knps-08).

Documentos: [auditoria](KNPS_ARCHITECTURE_AUDIT.md) · [linha de base](KNPS_LATENCY_BASELINE.md) ·
[regiões](KNPS_REGIONAL_INFRASTRUCTURE.md) · [riscos e próximos passos](KNPS_RISKS_AND_ROADMAP.md) ·
[Fase 0 de 13/12: auditoria, linha de base e plano](KNPS_FASE0_13_12.md) (`scripts/knps-fase0.ts`).
