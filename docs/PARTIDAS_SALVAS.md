# Partidas salvas no servidor

> **24/11 — "Salvar e sair" (pedido dos jogadores):** além da gravação automática descrita abaixo (que só serve para
> reinícios e quedas), o jogador pode guardar a partida e continuar outro dia. Ver a seção "Salvar e sair" no fim.

As partidas vivem na memória do servidor de jogo. Sem gravação, qualquer reinício as perderia:
- uma publicação nova (cada envio ao repositório publica o servidor);
- uma queda;
- o plano gratuito do Render, que adormece.

Agora cada partida em andamento é gravada e retomada.

## O que é gravado (`RoomSave`, `server/Room.ts`)
- **Sala:** código, modo, anfitrião, regra do teatro, seed, início, velocidade e jogadores (id,
  nome, país, IA).
- **Simulação tática:** `Simulation.serialize()`, com entidades, território, comércio, força aérea,
  militares destacados e ±Infinity preservado.
- **Camada nacional:** `NationalSimulation.toSave()`, com economia, pesquisa, verba de obras,
  histórico, gerador aleatório e diplomacia (`Diplomacy.toSave()`: tratados, memória, contatos,
  missões e guerras).
- **Operações expedicionárias:** inclui as batalhas locais em andamento.
- **IA tática:** tamanho da onda, ataque em curso e pedido de guerra.
- **Névoa:** edifícios inimigos lembrados por cada jogador.

Os vínculos entre as camadas (guerra nacional → combate no teatro, verba de obras, comércio) não
são dados: são refeitos pelo mesmo código da partida nova (`Room.wire`).

Continuar de um salvamento é **idêntico** a continuar da partida original. Os testes comparam o
estado completo depois de centenas de ticks, inclusive no meio de uma batalha local.

## Quando grava
- **A cada 30 s** (`SAVE_INTERVAL_MS`), só as partidas que avançaram desde a última gravação.
- **No encerramento do servidor (SIGTERM):**
  1. congela todas as partidas;
  2. grava o estado final;
  3. só então derruba as conexões, com o código 1012.
- **Fim da partida:** o salvamento é apagado.

## Onde grava (`server/matchStore.ts`)
| Ambiente | Armazenamento |
|---|---|
| Produção (com `SUPABASE_SERVICE_ROLE_KEY`) | tabela `active_matches` (migração `20261026000000_active_matches.sql`): uma linha por sala, ids dos jogadores e estado em JSON com gzip + base64 (~16 KB numa partida média). RLS ligada e nenhuma política: só a service role do servidor acessa |
| Sem Supabase, com `MATCH_STORE_DIR` | um arquivo por sala, gravado com troca atômica |
| Nenhum dos dois | não grava (aviso no log ao iniciar) |

## Como retoma
A retomada é **sob demanda**, quando o jogador volta (`RoomManager.findOrRestore`), e não na
partida do servidor. Numa publicação sem interrupção, o servidor novo entra no ar antes de o antigo
gravar o estado final; ler tudo na partida pegaria salvamentos velhos.

1. **Reconexão:** o cliente reconecta sozinho. Na queda 1012 ele mostra "Servidor atualizando… a
   partida será retomada" e tenta por cerca de 2 minutos.
2. **Busca:** sem a sala em memória, o servidor busca o salvamento mais recente daquele jogador.
3. **Ensaio:** o servidor roda 40 ticks numa cópia. Um salvamento que não roda nesta versão é
   descartado sem afetar ninguém, e o jogador vai para o menu.
4. **Retomada:** a sala volta com todos desconectados.
   - **Prazo de reconexão:** os humanos têm 5 minutos para voltar (`RESTORE_GRACE_MS`), além do
     prazo normal.
   - **Contra a IA:** a partida fica pausada e volta sozinha quando o jogador reconecta.
   - **Batalha local em andamento:** reabre para o dono.
5. **PvP:** o segundo jogador encontra a mesma sala já em memória.

Salvamentos com mais de 12 horas são descartados.

## Robustez
- **Erro na simulação:** um erro durante o tick é registrado e pausa só aquela partida. Antes, ele
  derrubaria o processo e todas as outras partidas.
- **Pausa automática:** a pausa por queda de conexão passou a ser automática também fora da
  retomada. Antes, na reconexão contra a IA o jogo ficava "PAUSADO" até o jogador retomar.

## Testes
`server/persistence.test.ts` cobre:
- reinício com continuação idêntica (simulação, economia, diplomacia, operações e IA);
- reinício no meio de uma batalha local;
- PvP com prazo estendido, abandono e salvamento apagado;
- salvamento ilegível descartado;
- sala pausada sem regravação, e compressão;
- salvar e carregar a camada nacional e a IA tática;
- armazenamento em arquivos.

Um teste ponta a ponta no navegador (servidor real, SIGTERM, servidor novo) confirmou a retomada
com o aviso na tela.

## Salvar e sair (24/11)

Pedido dos jogadores no feedback ("save and load", "não ter que se render toda vez que preciso sair").

- **Onde:** menu de pausa → "Salvar e sair" (contra a IA) ou "Propor salvar e sair" (entre humanos). No menu inicial,
  o quadro **Partidas salvas** lista as partidas, com Continuar e Apagar.
- **Contra a IA:** salva na hora. Com a partida rodando no aparelho (`server/local/`), vai para o IndexedDB; no
  servidor, para o Supabase.
- **Entre humanos:** quem pede pausa a partida e abre uma votação de 30 s (`SAVED_MATCHES.voteMs`); todos os humanos
  ainda na disputa precisam aceitar e estar conectados. Recusa ou prazo: a partida continua e o pedido espera 60 s.
- **Gravação:** a mesma loja das partidas em andamento, com a chave `~CÓDIGO` (`server/savedKeys.ts`). Sem migração no
  banco; a retomada automática (`findByUser`) nunca pega uma delas. A linha de partida em andamento é apagada.
- **Reabrir:** `saved_resume` ensaia 40 ticks numa cópia (salvamento de versão antiga que não roda é recusado com
  aviso), restaura com `fromSaved` e a sala fica **pausada esperando todos os comandantes** (`Room.awaitingAll`):
  ninguém perde por ausência. Quem está no menu recebe `saved_invite` ("Fulano reabriu… Entrar"). Se nem todos voltam
  em 10 min (`SAVED_MATCHES.waitMs`), a partida é salva de novo. O código antigo em uso vira um código novo.
- **Limites:** 30 dias (`maxAgeMs`; vencidas somem da lista), 5 por jogador (`maxPerUser`), só quem jogou vê, reabre
  ou apaga (`userIds` da linha). Apagar apaga para todos os comandantes (sem um deles, ela não reabre).
- **Convidados:** valem pelo id de convidado do navegador (o mesmo aparelho).
- **Código:** `Room.suspendAction`/`doSuspend`/`checkAllBack`, `RoomManager.suspend`/`listSaved`/`resumeSaved`/
  `deleteSaved`, mensagens em `shared/protocol.ts` (`suspend`, `saved_*`, `suspend_vote*`, `suspended`), cliente em
  `src/ui/components/SavedMatches.tsx`, `src/ui/hud/SuspendVote.tsx`, `src/net/savedLocal.ts` (lista do aparelho) e
  `src/state/useSavedStore.ts`.
- **Testes:** `server/savedMatches.test.ts` (contra a IA, votação, reabrir esperando todos, nova gravação depois de
  10 min, limites) e `server/local/LocalServer.test.ts` (servidor local novo reabrindo do aparelho).
- **Salvamento automático (22/12, 2.6.1):** contra a IA, quem cai e não volta em 60 s (10 min desde 26/12, `RECONNECT_AWAY_MS`) não perde: a partida vai para as
  salvas e o jogador é avisado ao voltar (`suspended` com `auto: true`). Pode passar do limite em até 3
  (`SAVED_MATCHES.autoExtra`); com o banco fora do ar tenta a cada 30 s por 10 min; sem vaga, sem loja ou esgotado o
  tempo, vale a regra antiga (derrota). Não vale entre humanos, no tutorial nem no torneio.

## 24/12: reabrir continua idêntico

Teste novo (`shared/test/salvarReabrir.test.ts`): a partida reaberta segue igual à original, ordem por ordem e evento por
evento. Três coisas se perdiam, também ao reiniciar o servidor com partidas em andamento:

- **Depósitos trocados.** Um túnel que cortava uma montanha em duas fazia os depósitos serem numerados de novo ao
  reabrir: minas e pedreiras passavam a explorar o depósito errado. Agora o mapa é refeito como era antes dos túneis
  (`roads[].prev`, `dugOre`), como já se fazia com a mata derrubada. Salvamentos antigos também abrem certo.
- **Fronteira parada.** Salvar no instante em que uma obra terminava deixava o território sem recalcular
  (`territoryDirty`).
- **Lotes no escuro.** Casas e indústrias privadas voltavam sem luz até a conta seguinte da rede (`zoning.lit`, `indCount`).
- **Times perdidos.** O salvamento da sala não levava o time de cada jogador: uma partida em times voltava sem aliança
  fixa, sem vitória do time e sem o canal de voz e chat do time. Vale para os salvamentos antigos também (o time sai da
  simulação).
- **Estradas alheias já vistas** e a opção de eventos globais da sala também voltam (`fogRoads`).

Conferido com a sala inteira (governo, comércio, operações, IA): partidas de 14 a 16 minutos, reabertas a cada 2, nos
mapas Continental, Arquipélago, Deserto e Europa (Grande Guerra), continuam idênticas.

