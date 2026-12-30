# Quedas de conexão e reconexão (20/11)

## Por que
Um feedback de 19/11 pediu para "consertar a conexão": três amigos jogavam partidas de ~1 h e, no histórico, as duas
partidas longas do grupo (11/11 e 19/11) terminaram por `disconnect`, com os dois convidados perdendo por abandono, um
deles à frente no placar. O KAC não registrou nada (quedas comuns não vão para o diário).

## O que estava errado
1. **Conexão antiga derrubava quem já tinha voltado.** O navegador reconecta antes de o servidor perceber que a conexão
   antiga morreu (o servidor só nota em 10–15 s, ou no fim do aperto de mão do fechamento). Quando a antiga finalmente
   fechava, `Room.onDisconnect` achava o jogador pelo id e o marcava como caído: a partida parava de chegar na conexão
   nova (tela congelada) e, passado o prazo, ele "abandonava" sem ter saído. Agora a conexão que fecha só conta se for a
   atual do jogador.
2. **Falha passageira do Supabase virava "sessão inválida".** Qualquer erro do `getUser` (rede, 429, 5xx) fazia o
   servidor responder `auth`; o cliente parava de reconectar e saía da conta. Agora `verifyAccessToken` devolve
   `'retry'` nesses casos (`isTransientAuthError`) e o servidor fecha com 1013, que o cliente tenta de novo.
3. **Token não renovado na volta.** Se a renovação do token falhasse (aba em segundo plano mais de 1 h, rede voltando),
   o cliente mandava o `hello` sem token e caía no mesmo `auth`. Agora `currentToken` (`src/app/session.ts`) renova o
   token perto do vencimento e lança se não conseguir; o `GameClient` tenta de novo em vez de entrar sem token.

## Partidas entre humanos
`DISCONNECT_POLICY` (`server/kac/policy.ts`):
- a queda pausa a partida por até 90 s, no máximo 3 vezes por jogador (os outros podem retomar antes);
- o prazo para voltar antes de perder por abandono é `RECONNECT_GRACE_PVP_MS` (padrão 3 min); contra a IA continua
  `RECONNECT_GRACE_MS` (60 s, com a partida pausada; desde 26/12, 10 min sem ninguém conectado, ver a última seção).

## Diagnóstico
- Log do servidor: `Conexão encerrada` (código, motivo, ping, tempo de conexão), `Jogador caiu`, `Jogador reconectou`
  (tempo fora) e `Abandono por queda`.
- Histórico: `matches.report.connection` traz, por jogador que caiu, quantas quedas, a mais longa e os motivos
  (`ping sem resposta`, `conexão perdida`, `cliente saiu`, `servidor: ...`). Não vai para a tela dos jogadores e não é
  gravado no salvamento (uma partida retomada recomeça a contagem).

Testes: `server/reconnect.test.ts` e `src/test/gameClient.test.ts` ("token na reconexão").

## Diagnóstico do navegador e modo leve (21/11)
Num relato de 20/11 (sala `WMKDK`), um jogador teve 8 quedas "conexão perdida" (código 1006) e a tela ficou branca com a
interface viva; os outros três não caíram nenhuma vez. O servidor estava bem: era a página dele que morria. Agora:
- **`client_diag`** (`src/lib/clientDiag.ts` → `server/messages.ts` → tabela `client_diagnostics`): o navegador avisa
  `context_lost`, `context_restored`, `context_failed` (não voltou em 6 s), `abrupt_end` (a página anterior morreu no
  meio de uma partida com a aba visível), `safe_mode` e os 5 primeiros erros da página, com placa de vídeo, memória,
  núcleos, tela, toque, qualidade e navegador. O servidor valida cada campo, põe a conta pela conexão e aceita até 20
  por conexão. Aparece no log ("Diagnóstico do navegador") e no banco.
- **Modo leve automático**: depois de um `abrupt_end` ou `context_failed`, a qualidade vai para Mobile/Baixo sem sombras;
  a anterior fica guardada e as Configurações mostram "Voltar para …". Escolher a qualidade à mão desliga o automático.
- **Aviso na partida**: gráficos perdidos sem volta mostram "Os gráficos pararam" com "Recarregar no modo leve"; a
  reconexão leva à mesma partida.
- **Derrota por abandono**: `RoomPlayerInfo.abandoned`; a tela de derrota diz que o jogador ficou fora além do prazo
  (antes dizia que o Centro de Comando caiu).

Consulta útil: `select created_at, display_name, kind, detail, device->>'gpu', device->>'memoryGb', room_code from
client_diagnostics order by created_at desc limit 50;`

## 22/11 — reconexão que tirava da conta e tela preta (1.5.4)

Partida de 50 min contra a IA (sala GTTZ7, 8 quedas): ao reconectar, o navegador mandava a área da câmera (`view`,
1.5.2) antes de o `hello` terminar; o servidor respondia `error` com código `auth` ("Identifique-se primeiro.") e o
cliente, ao ver `auth`, saía da conta. Correções: o `GameClient.send` só manda o `hello` antes do `welcome`; o servidor
ignora `view` antes da identificação e responde `not_ready` (nunca `auth`) ao resto; retângulo vazio de câmera vale
como `null` (antes era "Mensagem inválida"). Testes em `server/wire.test.ts` e `src/test/gameClient.test.ts`.

A tela preta era o erro 185 do React (laço de atualização): seletores do zustand 5 com `?? []` criavam uma lista nova a
cada leitura quando a partida ainda não estava carregada (TopBar, painel nacional, inspeção de rota). Viraram uma
constante fixa, e `src/test/storeSelectors.test.ts` barra o padrão.

Travamento ("o míssil parando e andando no ar"): no vídeo, o relógio da partida andou 4 s em 12 s reais. O servidor
estava rodando a partida a 1/3 da velocidade (3,2 snapshots/s em vez de 10; o laço limita o atraso a 250 ms e a
partida desacelera em vez de pular ticks; o `duration_seconds` do relatório conta ticks, por isso parecia normal).
As mudanças de comunicação de 21/11 não pesam: numa partida com 505 tropas, 8,58 ms/tick antes e 8,95 ms/tick depois.
É a CPU do servidor contratado em partida longa. No navegador, o relógio da interpolação (`src/game/net/interp.ts`)
passou a usar o intervalo real médio de chegada: com o servidor lento, tropas, aviões e mísseis andam devagar mas
sem parar (teste em `src/test/interp.test.ts`: 239 quadros parados antes, menos de 65 agora). A solução de fundo é um
servidor com mais CPU (ou deixar o tick de fim de partida mais barato).

## 10/12 — "erro de OpenGL" ao voltar e derrota (1.8.10)

Relato de 09/12 (v1.8.9): um jogador tinha "erros de OpenGL" e o jogo caía ao tentar voltar às partidas; depois saía
como derrotado. Nos logs do Railway, o diagnóstico do navegador (`client_diag`) trouxe o erro exato em dois aparelhos da
mesma sala, 20 s depois de reconectar numa partida salva de 58 min: `Cannot read properties of undefined (reading
'count')` em `GameScreen-*.js:675:44074`, que no arquivo publicado é `equipmentFit` (`UnitVisuals.ts`). Um segundo
depois, a partida acabou por rendição.

Causa: desde a 1.8.7 os soldados são articulados e o casco (`hull.body`) da infantaria, antitanque, forças especiais,
engenheiro, batedor e espião fica sem geometria. `setEquipment` media esse casco para encaixar as peças de modernização
(que só existem em veículo) antes de saber se ia usá-las. No fim da partida toda infantaria nova sai com pacotes
(`productionStandard`), e a primeira esquadra modernizada à vista quebrava:
- durante o jogo, a aplicação de cada snapshot parava nela (tropas e prédios seguintes sem atualizar);
- ao reconectar ou recarregar, o construtor do `GameRuntime` aplica o último snapshot e falhava; a tela de erro dizia
  "Não foi possível iniciar o WebGL" e o único botão era "Abandonar partida", que manda `surrender`: a nação caía.

Correção: `setEquipment` só mede o casco de veículo com pacote, e `equipmentFit` não quebra com casco vazio (teste em
`src/test/unitAnim.test.ts`, que passa por todas as tropas e eras com todos os pacotes). A tela de falha da cena agora
manda o erro ao diagnóstico, só cita o WebGL quando o navegador não abre um contexto, tem "Recarregar" como botão
principal e pede confirmação para abandonar ("conta como derrota").

Os três jogadores da sala usavam Chromebooks (Intel ADL-N, AMD Stoney, ARM Mali-G72) na mesma rede, com 4 GB de memória;
o Mali também teve uma perda de contexto gráfico de verdade, que voltou sozinha em 2 s.

## 13/12 — ordens dadas na queda (KNPS Fase 3)

As ordens têm número (`seq`) e o navegador guarda as de até 10 s. Na volta, o servidor diz a última que recebeu
(`orders_seen`) e o navegador reenvia só as seguintes; as mais velhas viram aviso e entram em "Ordens não enviadas" no
painel de conexão. Detalhes em [`knps/KNPS_FASE0_13_12.md`](knps/KNPS_FASE0_13_12.md#9-fases-2a-2c-3-e-5-1312).


## 16/12 — FPS e quedas: o que os dados dizem (1.8.36)
**FPS no relatório do navegador.** `src/lib/frameMeter.ts` (`FrameMeter`) mede os quadros da partida num histograma de
1 ms (memória fixa; quadro de mais de 1 s não conta). Ao sair da partida e a cada 10 min, `clientDiag.setInMatch` manda
um `client_diag` do tipo `perf` com `detail` em JSON: `avgFps`, `low1Fps` (média do 1% de quadros mais lentos),
`worstMs`, `hitchesPerMin` (quadros acima de 50 ms), `secs`, qualidade, sombras, ping p50/p95 e ordens não enviadas;
o aparelho (placa, memória, núcleos, tela) vai em `device`. Migração `20261216000000_client_diagnostics_perf.sql`
(aplicada em 16/12). Consulta:

```sql
select created_at::date, device->>'gpu' gpu, (detail::jsonb->>'avgFps')::numeric fps,
       (detail::jsonb->>'low1Fps')::numeric low1, detail::jsonb->>'quality' q
from client_diagnostics where kind = 'perf' order by created_at desc;
```

**Quedas (matches.report.connection, 40 dias até 16/12).** 28 "conexão perdida" em 12 partidas, mas:
- 7 dessas partidas são contra a IA de 1–5 min com 1 queda e 0 s fora (20–22/11): a página fechada no fim, antes de a
  partida contra a IA ir para o navegador (22/11). Não é lag.
- 2 partidas com 8 quedas (20/11 e 22/11) vieram com a página morrendo por gráficos (`abrupt_end`, `error`): o caso que
  originou o modo leve automático.
- Desde 27/11: 21 partidas, 10 com registro de conexão e **1** com perda (09/12, PvP, 9 s fora), junto de `context_lost`
  no mesmo aparelho: os gráficos travaram a página e o socket caiu junto.

Conclusão: hoje as quedas vêm de aparelho no limite (placa de vídeo), não da rede nem do servidor. O FPS por partida
diz quais aparelhos e em que qualidade; as melhorias da Fase 3 (reenvio de ordens) cobrem as quedas curtas que sobram.

## 22/12 — Quedas em computador lento, partida salva e tela que sumia (2.6.1)
**O que os dados disseram (7 dias, 34 quedas).** 12 "cliente refez a conexão", 10 "ping sem resposta", 10 "cliente
saiu" e 2 "conexão perdida"; 6 abandonos depois de 60 s fora de partidas entre humanos. O servidor estava folgado
(no máximo 0,16 de 8 núcleos). A maior parte veio de computadores muito fracos, a 4–9 FPS já na qualidade Baixa.

**Causas no jogo e correções**
1. **Fila de snapshots.** Cada snapshot atrasado era aplicado inteiro; a 4 FPS a fila só crescia (ping de até 38 s) e o
   sinal de vida só contava depois de ler a mensagem. Agora `GameClient` conta a vida na chegada (`onmessage`), entrega
   no máximo um snapshot por quadro (`mergeSnapshots`: estado mais novo, eventos de todos) e dá uma volta de tolerância
   quando a própria página travou (`STALL_MS`); a sonda espera 5 s. `DEAD_AFTER_PINGS*` não mudou: silêncio total é queda.
2. **Servidor.** Só o pong contava. Agora qualquer mensagem conta (`RttTracker.heard`) e a conexão só é encerrada com 2
   pongs perdidos **e** 20 s de silêncio (`DEAD_SILENCE_MS`).
3. **Contra a IA, 60 s fora não é mais derrota.** `Room.autoSave` → `RoomManager.autoSuspend` põe a partida nas salvas
   (`docs/PARTIDAS_SALVAS.md`). Entre humanos, tutorial e torneio, nada mudou.
4. **Desempenho.** Níveis de colapso no KAICS (`collapseFloor`, só acima de 66 ms por quadro) e modo leve automático com
   2 blocos seguidos abaixo de 12 FPS (`VerySlowWatch`; vale depois de recarregar).
5. **Tela que sumia (erro de 20/12, `Uncaught ` vazio).** O ponto do erro era o `insertBefore` interno do React: algo de
   fora tinha trocado os textos da página. Simulando o tradutor do navegador na 2.5.15, abrir e pausar uma pesquisa duas
   vezes apaga a tela com a mesma mensagem. Agora `lib/domGuard.ts` tolera o nó trocado, a tela da partida tem
   `notranslate` (nunca `translate="no"`, que desliga o i18n do jogo) e o `ErrorBoundary` remonta a interface. Que o
   jogador usava o tradutor é muito provável, não confirmado: o `client_diag` agora manda nome, mensagem e pilha.

O `perf` mandava a preferência de sombras do jogador; agora manda se elas estão mesmo ligadas (no Baixo já ficavam
desligadas). Sem explicação ainda: o erro `promessa: Ma` de um iPhone.

**Verificação.** Testes: `gameClient.test.ts`, `knps.test.ts`, `savedMatches.test.ts`, `paginaLenta.test.ts`. No navegador,
o tradutor simulado foi reproduzido e corrigido. Com a CPU freada (2 FPS por 45 s) nem a versão antiga caiu: a queda por
fila foi coberta só pelos testes, e o efeito real se confere nos dados depois de publicar.

## 24/12 — Investigação completa das quedas (publicada na 2.7.2)
Leitura de todo o código de rede (navegador, servidor, salvamento) e reprodução com servidores de verdade e uma rede ruim
simulada. Sem acesso ao Supabase nem ao Railway nesta rodada: os números de produção se conferem depois de publicar.

### O que derrubava os jogadores
1. **Partida duplicada nos dois servidores (a pior).** Com 20 s sem conexão, o navegador trocava do Railway para o Render
   mesmo quando a internet do próprio jogador é que tinha caído. O Render abria uma cópia pelo salvamento (o banco é o
   mesmo): ele jogava sozinho na cópia e os amigos o viam como caído até perder por abandono. *Reproduzido no navegador.*
   Agora `failover.ts` (`pickServer`) sonda os dois e só troca se o atual não responde **e** o outro responde; e a partida
   salva tem dono (`RoomSave.host`, `RoomManager.serverId`, prazo `HOST_LEASE_MS`): o outro servidor recusa com 4010 e o
   navegador volta ao certo. No desligamento normal o dono libera (`released`) e a reserva assume na hora.
2. **Cada piscada da rede parava a partida de todos.** Aviso no chat, pausa e uma das 3 pausas gastas; na 4ª queda, uma
   queda longa já não tinha pausa. Agora quem volta em `DISCONNECT_POLICY.quietMs` (4 s) não é notado.
3. **Queda na sala de espera desfazia a sala.** O anfitrião no celular trocava de aplicativo para mandar o código e a sala
   sumia ("Sala não encontrada"). A vaga agora espera 90 s (5 min se não sobrou ninguém conectado; `Room.sweepLobby`).
4. **Convite que não entrava.** Quem abria `/sala/CÓDIGO` mandava o `join_room` logo depois do `welcome` e o "sem sala" da
   busca no banco chegava em seguida e o tirava do lobby. A busca agora vem antes do `welcome`.
5. **Ser mandado ao menu ou deslogado na volta.** Banco sem responder virava "não há partida" (agora 1013 e nova
   tentativa: `StoreUnavailable`); token recusado saía da conta na hora, e em todos os aparelhos (agora renova o token e
   tenta de novo; `signOut` só neste aparelho); partida que acabou durante a queda jogava no menu sem dizer o resultado
   (`takeMissedEnd`).
6. **O navegador desistia** depois de 18 tentativas e só recarregar resolvia. Na partida não desiste mais; fora dela
   continua a cada 30 s. Acorda também na troca Wi-Fi ↔ 4G e ao voltar do segundo plano (sonda de 1,5 s se estava mudo).
7. **Partida contra a IA no aparelho** podia mostrar "reconectando" por o computador ser lento: não há rede ali, e os pings
   não derrubam mais o `local:`.
8. **Jogo congelado com a conexão aberta.** O celular mata o Web Worker da leitura sem avisar (agora 4,6 s sem resposta e a
   leitura passa para a página); mensagem ilegível deixava a cena sobre uma base errada (agora retoma do último ponto).
9. **Entrada lenta.** Três consultas ao Supabase em fila e sem prazo a cada volta: agora juntas, com 4 s de prazo, e o token
   conferido há menos de 10 min não consulta o Supabase Auth de novo.
10. **Limites do servidor.** Mensagem acima de 16 KB fechava a conexão, e o resultado de uma partida longa era reenviado a
    cada volta (agora 64 KB); 50 excessos de ritmo somados na partida inteira fechavam (agora a conta zera em 10 s); o IP no
    Railway vinha do último `X-Forwarded-For`, que pode ser o da borda e juntar todos no mesmo teto (agora `X-Real-IP`);
    `keepAliveTimeout` de 5 s atrás de um proxy de 60 s dava 502 esporádico (agora 65 s).
11. **Depois de um reinício**, a partida entre humanos andava com quem voltasse primeiro, e ordens já aplicadas podiam se
    repetir (a numeração não ia no salvamento). As duas corrigidas.
12. **Ninguém conectado**: a partida andava sozinha e os dois podiam perder. Agora espera e, vencido o prazo, vai para as
    partidas salvas, também entre humanos.
13. **Avisos.** `ConnectionAlert` na sala e na partida (sem internet, servidor atualizando, conta aberta em outra aba com
    "Jogar aqui"). A barra dizia "Servidor atualizando" em qualquer queda. As mensagens do servidor não tinham tradução
    ("Room não encontrada"): o `i18n-faltando.ts` nunca leu `server/*.ts`; corrigido e traduzido.
14. **Versão nova publicada com o jogo aberto**: a página velha recarrega sozinha uma vez (`lib/freshPage.ts`).
15. **Voz**: volta sozinha ao canal depois da queda e refaz a ligação que falhou (não testada com áudio de verdade).
16. **Rede lenta**: com o ping sem resposta há 1,5 s, o servidor manda 1 snapshot por segundo em vez de 10
    (`Connection.lagging`), e cada nova tentativa espera mais para abrir (9 a 18 s).

### Antes e depois (servidor de verdade, rede simulada)
| Situação | 2.7.1 | Agora |
|---|---|---|
| Um jogador cai 8 vezes em 42 s: avisos na tela do outro | 16 (e a partida pausa) | 0 (sem pausa) |
| Os dois caem juntos 8 vezes | 10 avisos | 0 avisos |
| Anfitrião 5 s fora na sala de espera | "Sala não encontrada" | amigo entra, anfitrião volta |
| Internet de um jogador fora por 27 s | cópia da partida na reserva | mesma partida |
| Servidor principal desligado | reserva assume | reserva assume em 22 s |
| Volta depois do corte | ~0,5 s | ~0,5 s |

Testes: `server/quedas.test.ts` e `src/test/quedasCliente.test.ts` (13 dos 16 primeiros testes do servidor falhavam na
2.7.1).

### O que não está no nosso código
A borda do Railway corta às vezes todas as conexões ao mesmo tempo com o servidor saudável (relatos públicos da comunidade,
inclusive no US East, sem causa confirmada por eles). Não dá para impedir: o que mudou é que o corte passa despercebido
(~0,5 s). Falta uma configuração no painel, ver [`DEPLOY_RAILWAY.md`](DEPLOY_RAILWAY.md#tempo-para-salvar-ao-atualizar-2412).

**Conferir depois de publicar:** `matches.report.connection` (motivos e segundos fora) e abandonos por semana.

## 26/12: volta direta em até 10 minutos e registro de cada queda na hora

**Por quê.** Numa partida no Sandbox de 26/12, o celular trocou de aplicativo aos 65 s, o sistema cortou a conexão e a pessoa voltou
97 s depois: passava dos 60 s, a partida já tinha ido para as salvas e ela caiu no menu. E quem caía e desistia do jogo não
deixava rastro (o relato do navegador só chega na volta; `report.connection` só existe se a partida termina).

**1. Volta direta** (`RECONNECT_AWAY_MS`, 10 min; `RoomDeps.reconnectAwayMs`).
- Sem ninguém conectado, a partida já ficava pausada; agora fica assim 10 min antes de ir para as salvas (ou, no tutorial, acabar). Quem volta
  nesse tempo cai na partida, no mesmo ponto, mesmo com a página recarregada ou o servidor reiniciado.
- Entre humanos com alguém ainda jogando nada mudou: 3 min (`RECONNECT_GRACE_PVP_MS`), para ninguém ficar preso a quem sumiu.
- Todos caíram: o tempo em que não havia ninguém não conta contra quem ainda está fora (`RoomPlayer.graceFrom`,
  `Room.emptySince`), e quem pisca a conexão não dá prazo novo ao outro.
- Torneio: prazos de sempre. Partida contra a IA no aparelho: não usa rede, nada muda.

**2. Registro na hora** (`Room.noteCut` → `RoomDeps.onDrop` → `server/kap/dropNotes.ts`).
- Cada queda grava uma linha em `client_diagnostics` (`perf`, `{"ev":"cut",...}`: motivo, código, segundos de partida, ping, atraso do laço, modo) no
  instante em que acontece, na partida e na sala de espera; a volta grava `{"ev":"back"}`. Sem migração, sem IP; até 40 por pessoa e sala.
- O navegador avisa quando a página é escondida (`{t:'away'}`, só se o servidor anuncia `awayNotes`): é o que separa "trocou de
  aplicativo" de "internet caiu" para quem nunca volta.
- KAC: `cut` e `back` vindos do navegador são recusados. Banco fora do ar não atrapalha a partida; o desligamento espera até 1,5 s.

Testes: `server/quedasRegistro.test.ts`. No navegador, com a página fechada no meio da partida e reaberta depois do prazo antigo: antes, menu; agora, a mesma partida.

**Conferir depois de publicar:** no `/painel`, aba Rede, "sem volta à partida" e "Por que caiu".

## 30/12: perda da imagem 3D (3.10.4)

**Achados** (diagnósticos de produção). De 18 perdas, 11 foram num celular com chip Mali-G615, todas com o jogo **escondido** há mais de 3 minutos: o Android tomava a
placa, o navegador devolvia, o Android tomava de novo, a cada 2 ou 3 s, até na qualidade Baixa. Uma foi num PC (placa reiniciada perto de uma explosão grande; o Chrome
recusou 3D por ~50 s depois). As seis de um Mali-G72 antigo (dezembro, versões 1.8) seguem sem causa provada.

**O que era erro nosso**
1. A contagem de 6 s ("não voltou") seguia com o jogo escondido e até depois de a partida fechar: a qualidade caía para o modo leve à toa.
2. Depois de uma perda, o mapa voltava 28% mais escuro até o fim da partida (medido: 88 → 63 de luz média, na qualidade Baixa): a luz do céu é desenhada pela placa uma vez só.
3. Com o 3D recusado, só havia uma tela de erro com o botão de recarregar.
4. Uma cena montada no meio da partida recebia as rodovias como estradas comuns (`snapshotBuffer`).

**O que mudou**
- `src/game/perf/contextGuard.ts` (`ContextGuard`): escondido, o jogo solta a imagem (celular: após 90 s; ou se ela for devolvida com o jogo escondido) e só a pede de volta
  quando a pessoa retorna. A contagem só corre à vista e morre com a cena. Vale também para o globo da diplomacia. **Nada é desenhado enquanto `guard.gone`.**
- `GameRuntime.rebuildAfterLoss`: refaz a luz do céu, a sonda, a luz dos rostos da abertura e o cronômetro da placa, e compila os programas atrás da cobertura.
  **Textura desenhada pela própria placa uma vez só precisa entrar aqui**, senão volta vazia.
- `GameScreen`: 3D recusado ou imagem que não voltou, tenta de novo a cada 4 s e remonta a cena sozinha (até 3 vezes), sem recarregar a página.
- Diagnóstico: `context_lost`/`context_failed` dizem se o jogo estava à vista, FPS, formas, texturas, tropas e a última explosão grande; `context_restored`, em quanto tempo voltou.
  No painel, perda com o jogo escondido é um aviso leve e não conta como queda.

Testes: `src/test/contextGuard.test.ts`, `clientDiag.test.ts`, `reconnect.test.ts`, `server/kap/analyze.test.ts`. No navegador (placa simulada por software): perda escondida, volta e 3D recusado
por 9 s, com a cena refeita na mesma partida. **Não testado num celular de verdade.**

**Conferir depois de publicar:** se o Mali-G615 deixa de mandar perdas em série e o que diz a próxima perda à vista num PC.
