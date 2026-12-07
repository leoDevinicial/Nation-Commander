# Torneio diário (07/12, versão 1.8.5)

Pedido: "Cria um modo torneio onde todo dia ficam partidas pré-programadas pra ocorrer às 8pm horário de Washington DC
e os jogadores que entrarem durante o dia no site podem clicar lá e se inscrever na partida. A ideia é juntar jogadores
porque são poucos players agora no começo."

## Como funciona para o jogador

- **Cartão "Torneio diário" no menu** (`src/ui/components/TournamentCard.tsx`): mostra o próximo torneio no relógio do
  jogador ("Hoje · 22:00"), a contagem regressiva, quantos e quais comandantes já se inscreveram (até 24 nomes) e quem
  venceu o torneio anterior.
- **Inscrever-me / Desistir** a qualquer hora do dia. Ao se inscrever, o navegador pede permissão de notificação.
- **Agenda**: baixa um `.ics` com evento diário às 20h de `America/New_York` (com o fuso e as regras de horário de verão
  embutidos), repetição diária e alarme 15 min antes. Funciona no Google, Apple e Outlook.
- **15 minutos antes** a sala abre (fase `open`): o botão vira "Entrar na sala". Quem se inscreveu e está no site recebe
  um aviso na tela e, se a aba estiver em segundo plano, uma notificação do sistema. Quem não se inscreveu também pode
  entrar (e fica inscrito): o objetivo é juntar gente.
- **No lobby do torneio** não há anfitrião, código de convite, times, bots manuais nem botão de iniciar: o jogador escolhe o
  país e conversa. Um relógio mostra o início no horário local e a contagem regressiva.
- **No horário** a partida começa sozinha com quem estiver conectado na sala; bots completam até 3 nações.

## Regras fixas (`shared/tournament.ts`, `TOURNAMENT`)

| Regra | Valor |
| --- | --- |
| Horário | 20:00 em `America/New_York` (21h de Brasília no horário de verão dos EUA, 22h no resto do ano) |
| Sala abre | 15 min antes |
| Comandantes por sala | até 4; passou disso, abre "Sala 2", "Sala 3"… |
| Nações mínimas | 3 (bots completam) |
| Mapa / vitória / eventos | sorteado / eliminação ou território / eventos globais ligados / dificuldade normal |
| Inscrições por dia | até 500 |

O "dia" do torneio é a data em Washington (`zonedDay`). Às 20h em ponto o próximo torneio passa a ser o de amanhã.
O cálculo do fuso usa `Intl.DateTimeFormat` (duas passagens em `zonedTime`), então a troca do horário de verão dos EUA
é tratada sem tabela fixa; os testes cobrem dezembro, julho e os dois dias da troca.

## Servidor

- `server/tournament.ts`, `TournamentDesk`: guarda as inscrições do dia na memória e no Supabase
  (`tournament_signups`), responde ao cartão, abre as salas e as inicia no horário (`tick`, a cada 5 s em `server/index.ts`).
- Mensagens novas (`shared/protocol.ts`): `tournament` (pedir o estado; a conexão passa a receber atualizações enquanto não
  estiver numa partida em andamento), `tournament_signup {on}`, `tournament_enter {countryId}`; resposta
  `tournament {info}`. `RoomInfo.tournament = {day, startsAt}` marca a sala.
- KAC: o dono vem sempre da conexão (`conn.user`), nunca do payload. Ninguém entra numa sala do torneio por código
  (`join_room` responde que a entrada é pelo cartão), e as ações de anfitrião (`set_room`, bots, times, `start`) são
  recusadas na sala do torneio (`Room.hostCan`).
- `Room.beginTournament(3)`: exige um humano conectado, completa com bots em países livres, marca todos como prontos e
  começa. A sala vazia some sozinha (quem cai no lobby sai da sala).
- O resultado é gravado como qualquer partida, com `report.tournament = day`; o "último torneio" do cartão vem da memória
  (`onTournamentEnd`) ou, depois de reinício, do banco (`matches.report->>tournament` + `match_players.result = 'win'`).
- **Banco fora do ar ou sem a tabela:** a inscrição vale na memória do servidor; o `tick` tenta ler de novo a cada minuto,
  soma o que vier do banco e grava quem se inscreveu só na memória.
- **Várias regiões / failover:** cada servidor tem o seu torneio e as suas salas; a lista de inscritos é a mesma (vem do
  Supabase). Quem está em regiões diferentes joga em salas diferentes.
- O torneio não existe na partida local do navegador (`server/local/`): o cartão só pede o estado ao servidor remoto, e
  só quando ele é 1.8.5 ou mais novo (`serverKnowsTournament`, pelo `serverVersion` do `welcome`), para um servidor antigo
  (reserva do Render) não responder "Mensagem inválida".

## Banco

Migração `supabase/migrations/20261207000000_tournament_signups.sql`: tabela `tournament_signups (day, user_id,
display_name, created_at)`, chave `(day, user_id)`, RLS ligada sem políticas (só o servidor acessa). `user_id` é texto
porque convidados também se inscrevem. **Precisa ser aplicada no projeto do jogo (`vzzzfseliawtnodsysrn`)**; até lá o
torneio funciona com as inscrições só na memória do servidor.

## Testes

`server/tournament.test.ts`: horário com e sem horário de verão; inscrição e desistência gravadas e vistas por todos;
banco fora do ar; sala que só abre 15 min antes e não aceita código nem ações de anfitrião; numeração das salas;
divisão em salas de 4 e início com bots; jogador em partida ou em lobby comum; último vencedor; servidor sem torneio.

## Ideias para depois

- Ranking próprio do torneio (pontos por vitória e participação) no `RankingScreen`.
- Mais de um horário por dia (por exemplo, um para a Europa e outro para as Américas).
- Aviso por e-mail para quem se inscreveu (precisa de serviço de e-mail).
