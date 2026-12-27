# Kaiser Analysis Panel (KAP, 24/12)

O painel `/painel` virou parte do sistema Kaiser (KAC, KNPS, KGPS/KAICS, KAP). O KAC protege, o KNPS cuida da rede, o KGPS e o
KAICS ajustam o desempenho; o KAP **explica**: junta o que o jogo já registra e diz o que está errado, por que, a quem
atinge, desde quando, se já parou e o que consertar primeiro. Acesso, chaves e privacidade seguem como em
[`PAINEL_DE_NUMEROS.md`](PAINEL_DE_NUMEROS.md): com a chave pública só há a visão geral; tudo abaixo pede a chave de detalhes.

## 1. O que se coleta a mais

Nada disso precisa de migração no banco: vai em `client_diagnostics` (coluna `device.ctx` e relatórios `perf` com `ev`) e no
`report` das partidas.

| O quê | Onde | Para quê |
|---|---|---|
| Contexto de cada relatório: versão, visita, tela, mapa, minuto, memória, servidor, idioma, tradutor, últimos 12 passos | `DiagContext` (`shared/kap/telemetry.ts`), `clientDiag.ts`, `kapTrail.ts` | repetir o problema e achar o grupo afetado |
| Causa de cada engasgo (abertura, efeito novo, cena, estado do servidor, interface, outro código, placa) e tempos de CPU e placa | `PerfProbe` (`src/lib/perfProbe.ts`) | saber se o conserto é nos gráficos ou no código |
| Cada queda vista pelo jogador (`ev: 'drop'`): código, silêncio, ping antes, aba escondida, sem internet, página travada, tempo fora | `GameClient.onDrop` | separar jogador, caminho e servidor |
| Cada queda vista pelo servidor (`connection[].events`) e a saúde dele na partida (`report.tech`) | `Room.ts` | cruzar com o atraso do laço |
| Jornada da partida (`ev: 'play'`): carregou, primeira ordem, obra, tropa, como saiu | `Journey` | onde o jogador novo desiste |
| Último aviso ao fechar a página | `navigator.sendBeacon` → `POST /diag` (`server/kap/beacon.ts`) | não perder o relatório de quem fechou por causa do problema |

Relatórios sem conexão ficam guardados no aparelho e vão na próxima visita (`ago` diz o atraso). A trilha nunca leva posição,
alvo nem texto de chat. O `/diag` só aceita as origens do jogo, tem teto por IP e tamanho, e nunca grava em nome de uma
conta (o dono vem da conexão, nunca do corpo): entra como convidado "página fechada".

## 2. O motor (`server/kap/`)

- `analyze.ts`: puro; recebe as linhas do banco e devolve o `KapReport` de 7, 14 e 30 dias, dentro do `GET /stats/insights`
  (campo `kap`, cache de 5 min). Os ids das contas nunca saem.
- `rules.ts`: o que se sabe de cada sinal → causa, confiança, o que fazer e onde. Problema novo entendido? Acrescente a regra
  ali, com teste.
- `stats.ts`: teste exato de Fisher, Mann-Whitney e a conta do silêncio.

Regras de honestidade:

1. **Certeza alta** só quando o próprio sinal prova a causa; sem prova, o texto diz o que falta.
2. **Grupo afetado** só com teste de Fisher (p < 0,05), pelo menos 3 pessoas de cada lado e correção para muitos testes
   (Benjamini-Hochberg, 10%).
3. **Resolvido** só se quem tinha o problema, no mesmo aparelho, jogou versões novas o bastante para o silêncio não ser sorte
   (< 5%). Se essas pessoas pararam de jogar, continua aberto: outra gente jogando bem não prova conserto.
4. **Versão melhor ou pior** só no mesmo tipo de aparelho e qualidade, com 8 relatórios ou mais de cada lado.
5. **Página a menos de 15 FPS** não responde nem ao servidor: a queda vira "o jogo estava lento demais" e o ping daquela hora
   não entra na conta da rede.
6. Quedas de pessoas diferentes em até 15 s são coletivas: suspeita do servidor.

Prioridade: P1 = gravidade 4 ou 5, aberto, em mais de uma pessoa (ou 10% de quem mandou relatório); P2 = gravidade 3 ou mais;
P3 = acompanhar. Dentro de cada uma: gravidade × raiz das pessoas × fração atingida × repetição, com menos peso para o que
parou e mais para o que é novo ou voltou.

**Quedas na hora (26/12):** o servidor grava cada queda (`ev: 'cut'`) e cada volta (`ev: 'back'`) no instante em que acontecem. O motor junta a volta à
última queda aberta da pessoa e não conta de novo a que também está no `report.connection` (mesma hora, `at`) ou no relato do navegador.
"Sem volta à partida" passa a incluir quem nunca mais abriu o jogo.

## 3. Como consertar com ele

1. Abra o **Diagnóstico** e o primeiro P1. Leia a causa, a certeza e o que sustenta.
2. **Copiar relatório para conserto** leva tudo (sem nomes) para colar na conversa.
3. Se houver posição no código (`GameScreen-….js:675:44074`):

   ```bash
   npx tsx scripts/kap-decodifica.ts "GameScreen-BD_YAFvC.js:675:44074" --versao 2.7.2
   ```

   Ele monta aquela versão numa pasta temporária e mostra o arquivo e a linha. Enquanto a versão está no ar, confere a posição
   com o código publicado (exato); depois, é aproximado, e ele avisa. Os mapas de código nunca são publicados.
4. Depois de publicar, a situação do problema diz se acabou ou se ainda falta amostra.

## 4. Por que param (27/12, 3.3.1)

- **Últimos momentos:** o `ev: 'play'` ganhou `at` (o que estava aberto, em nomes fixos de `whereNow`), `idle`, `gap` (maior pausa sem tocar em nada; o tempo
  fora da aba não conta) e `fps`. `end` novos: `saved` (salvou e saiu) e `gone` (a página sumiu sem avisar: a marca `nc.kapplay.v1`, regravada a cada
  10 s, é mandada na visita seguinte). Render-se conta como sair, não como derrota.
- **Pergunta no menu** (`StopQuestion`, `lib/stopAsk.ts`, `ev: 'why'`): a quem larga uma das três primeiras partidas do aparelho com 15 s ou mais. Uma vez por aparelho,
  respondida ou não; nunca no sandbox nem depois do tutorial concluído. Quem volta a jogar antes disso não é perguntado.
- **Painel:** aba Jogadores, cartões "Por que pararam", "Sinais antes de sair" e "Últimos momentos". Quem volta a jogar em até 15 min (recarregou, começou outra) não conta como quem largou. Sem nomes. Nunca vai o que foi digitado.

## 5. Limites

- Com pouca gente, porcentagem é pista: o painel avisa abaixo de 20 pessoas.
- Relatórios de antes da versão 2.8.0 contam os problemas, mas não trazem causa de engasgo, passos nem detalhe da queda.
- O tempo da placa de vídeo só existe onde o navegador deixa medir; o código que travou, só no Chrome e no Edge.
- Convidado que limpa o navegador ou troca de nome conta como outra pessoa.

Testes: `server/kap/analyze.test.ts`, `src/test/perfProbe.test.ts`, `src/test/gameClient.test.ts` (relato das quedas).
