# Diário da partida, tropas com história e o mundo que reage (27/12, 3.4.0)

Pedido do responsável: um jogo mais vivo, sem parecer genérico. A regra de tudo aqui: **só entra o que aconteceu de verdade
na partida**, as frases são escritas à mão nas quatro línguas (nada de texto gerado na hora) e nada muda a força de ninguém.

## 1. O diário (servidor)

`shared/sim/chronicle.ts`, um `Chronicle` por sala (`Room.chronicle`; o tutorial não tem). A cada tick ele lê os eventos que
já existem (`SimEvent`, `NationalEvent`) e os abates (`Simulation.feats`, só preenchido quando há diário) e guarda **fatos**
(`Fact`: dia, tipo, país, outra parte, o quê). Tem sorteio próprio e nunca escreve na simulação: o hash do `sim-escala` é o mesmo
com e sem ele. Custo medido em partida de IAs: ~2 µs por tick; o salvamento cresce de 2 a 4 KB (`RoomSave.chronicle`).

- **Quando sai:** de 1 a 2 minutos depois do fato, com sorteio, para ninguém calcular a hora exata. No máximo uma por minuto; a
  mais fraca, se passar de 2 minutos sem vez, não sai (mas pode entrar na edição do fim).
- **O que diz:** o quê, nunca onde nem quantos. `Chronicle.open` tira os números e o prédio atingido antes de mandar.
- **Segredos** (`SECRET`): silo ou base de foguetes, caixa vazio, falta de comida, luz e combustível, sabotagem e tropas com nome
  só vão para o dono. No fim da partida todos leem. O número da notícia tem saltos sorteados: em sequência, um buraco denunciaria um segredo.
- Mensagens: `news` e `legends` (com `all` = arquivo de quem volta de uma queda), `match_end.chronicle` = edição do fim.

Fato novo: acrescentar em `FactKind` e `WEIGHT` (e em `SECRET`, se decide a partida) e a frase em `headlines.ts`.
Ver o que uma partida conta: `npx tsx scripts/sim-diario.ts <1914|hoje> <seed> <minutos>`.

## 2. O jornalzinho (cliente)

`src/ui/chronicle/`: `headlines.ts` (frases; `[um|dois]` = verbo no plural em português; nunca "de {A}" ou "em {A}" em português,
porque o artigo do país quebra), `MatchPaper.tsx` (acima do minimapa, ~13 s; clicar abre as anteriores; depois fica a aba do jornal), `date.ts`
(calendário da época ou da partida). No jogo normal é um boletim da Sala de Situação; na Grande Guerra, papel. Espera a vez da
"Gazeta do Mundo" (`usePaperStore.showing`): a história real e a da partida nunca se misturam. Desliga em Configurações (`matchNews`).

## 3. A edição do fim

`FinalEdition.tsx` (tela) e `edition.ts` (o mesmo conteúdo desenhado num canvas para "Salvar imagem"). Quem venceu, foto do campo
(`photo.ts`: o quadro do jogo em retícula de jornal, tirado 0,9 s depois do fim, sem seleção), até 14 fatos com os segredos e as
tropas que ficaram na história. Não leva nome de jogador, só o país.

## 4. Tropas com história

Até 5 por nação, só por feitos raros (`FeatKind`: lutou contra muitos, foi a última de pé, escapou por um triz, chegou a tantos
abates, entrou na capital, derrubou um gigante, vitórias no ar, zepelim). Vale para tropa a pé, veículo, navio e esquadrilha (a base
aérea). Ganham nome ("3ª Blindada", navio com nome próprio), aparecem na placa e no painel com os feitos e a data, e os veículos
e navios levam uma flâmula na cor da nação com uma faixa por feito (`render/pennant.ts`: sem símbolo, letra ou travessa; sempre
de lado para a câmera). **Sem bônus nenhum:** é memória. O inimigo não vê.

"Na história real" (`records.ts`, só na Grande Guerra): um parágrafo sobre o veículo, navio ou avião verdadeiro, recolhido e separado
do que a tropa fez. Só fato com fonte; o que a pesquisa mostrou ser discutido ficou de fora (o "milhão de tiros" das Vickers em High Wood).

Fontes principais: Delaunay-Belleville ([Wikipedia](https://en.wikipedia.org/wiki/Delaunay-Belleville_armoured_car)), BL de 9,2
polegadas ([Wikipedia](https://en.wikipedia.org/wiki/BL_9.2-inch_howitzer), [IWM](https://www.iwm.org.uk/collections/item/object/30025230)), Vickers
([vickersmg.blog](https://vickersmg.blog/in-use/myths/)), T40 ([Wikipedia](https://en.wikipedia.org/wiki/T40/M17_Whizbang)), Handley Page V/1500
([Wikipedia](https://en.wikipedia.org/wiki/Handley_Page_V/1500), [RAF Museum](https://collections.rafmuseum.org.uk/collection/object/object-132774)), Yukikaze
([Wikipedia](https://en.wikipedia.org/wiki/Japanese_destroyer_Yukikaze_(1939))). Os demais seguem as fontes de `docs/VEICULOS_EPOCA.md`.

## 5. O mundo reage (só no desenho)

- **Rua vazia:** perto de um combate os carros fogem e nenhum novo aparece até o perigo passar (`CityTraffic.setDanger`).
- **Janelas apagadas:** com o inimigo à vista perto da base, quase todas as luzes se apagam à noite (`climateUniforms.uAlarm`). Conta só o que o jogador já vê.
- **Fila do pão:** sem comida, os cidadãos sem trabalho fazem fila diante do centro de comando (`CitizenLayer.crisis`).
- **Silêncio antes do combate:** a música calma some, há um respiro de ~1 s e a de guerra entra (`MUSIC_HUSH`). Só quando a ameaça já
  apareceu: não entrega a ofensiva inimiga.
- **Marcas que ficam:** onde um veículo morreu o chão fica marcado até o fim (`Effects.scar`, no `CraterField`, um desenho só; agora também no jogo normal).
- **Festa:** na vitória, 45 s de fogos na cor da nação sobre a cidade (`Effects.firework`, `GameRuntime.fete`).

Testes: `src/test/diario.test.ts`, `src/test/mundoReage.test.ts` e `server/diario.test.ts` (o caminho pelo servidor: atraso, segredo só do dono, volta de queda).
