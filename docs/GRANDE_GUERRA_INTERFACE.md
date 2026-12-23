# Grande Guerra (1914–1945): HUD e interface

22/12: a pele da interface e o mapa-múndi. **23/12: o modo entrou na sala** (seção "Na sala e na partida"): os 24 países de 1914 já são
jogáveis; tropas, prédios e a virada para a Segunda ainda não existem. O jogo normal segue com a "Sala de Situação".

**Ver:** criar uma sala (contra a IA ou multijogador) e escolher **Época → Grande Guerra (1914)**. Só para testar a pele numa partida comum,
`?epoca=1` ou `?epoca=2` no endereço (`?epoca=0` volta). Em desenvolvimento, `__setEpoch(0 | 1 | 2)` troca na hora.

| Primeira (bronze) | Segunda (aço) |
| --- | --- |
| ![](grande_guerra/1_hud_bronze.webp) | ![](grande_guerra/3_hud_aco.webp) |
| ![](grande_guerra/2_mapa_1914.webp) | ![](grande_guerra/4_mapa_1939.webp) |

Celular: `grande_guerra/5_celular_hud.webp` e `6_celular_mapa.webp`.

## Na sala e na partida (23/12)
![](grande_guerra/14_sala_1914.webp)

- **Época** é uma opção do anfitrião (`set_room.epoch`, `Room.epoch`), fora do Sandbox, do tutorial e do torneio. Ao trocar, cada comandante
  segue com o mesmo país na outra época (Turquia ↔ Império Otomano); sem correspondente, recebe um livre. Os outros confirmam de novo.
- **Código próprio por etapa** (`greatWarId`): `W1-DEU` é o Império Alemão, `W2-SUN` a União Soviética; `DEU` continua a Alemanha de hoje.
  Nome, capital, cidades, bônus e dados saem só do código, em qualquer tela e no salvamento, e a virada de era será trocar um pelo outro.
  Na insígnia aparece só a sigla (`countryCode`). O servidor só aceita na sala países da época dela (nunca `W2-`).
- **Dados de partida** em `shared/data/greatWarPlay.ts`: capital, 16 cidades com nome e fronteiras de 1914, região inicial e bônus (só coleta, obra e
  formação, nada ligado a tropa de hoje). Todos começam iguais.
- **Regras:** vitória só por eliminação; os países de fora são os outros da época; **sem avanço de era** (`Simulation.maxEra`), para não haver
  míssil, satélite ou arma nuclear em 1914. IA conferida com `EPOCH=1 npx tsx scripts/sim-economia.ts 2 25` (os critérios de era 3, pesquisa e
  armazém cheio não valem nesse modo).
- **Aparência** segue a sala e a partida (`followEpoch`) e volta ao normal ao sair. Ficha do país em `EpochFacts.tsx` (mapa, sala e aba Dados).
- **Falta:** virada para a Segunda (com a escolha Áustria/Hungria), tropas, veículos, navios, aviões e prédios de época, pesquisas da época e o aviso de
  repúdio. O mapa das operações contra países de fora ainda usa as fronteiras de hoje e só a região da capital.

## Decisões do responsável
- Tudo no mesmo lugar e com a mesma função; só mudam material, cor e letra. Moldura de metal em todos os painéis.
- Primeira: bronze gasto e fino, mapa envelhecido. Segunda: aço, moldura mais pesada, mapa com jeito de globo e fio de luz.
- Molduras mais finas que as da referência, poucas nuvens, mais fino ainda no celular.
- Bandeira só na ficha do país, a oficial da época; tropa, veículo e prédio nunca levam símbolo. Alemanha: tricolor imperial nas
  duas eras.
- 24 países coloridos e com nome; o resto do mundo em cinza. Só números verdadeiros (ver "Dados, estudo e jornal").

## Os países (lista do responsável, confirmada em 22/12)
Império Alemão → Alemanha (Terceiro Reich); Áustria-Hungria → **Áustria ou Hungria, à escolha do jogador**; Império Otomano → Turquia; Bulgária; Reino Unido; França;
Império Russo → União Soviética; Itália; Estados Unidos; Japão; Sérvia → Iugoslávia; Bélgica; Romênia; Grécia; Portugal; Brasil;
Canadá; Austrália; China; Sião → Tailândia. Mais Polônia, Finlândia e
Albânia, pedidas depois, e a Espanha (23/12): 24 ao todo. A Espanha não entrou em nenhuma das duas guerras; na partida joga como as outras.

**Ninguém começa anexado** (decisão do responsável, 23/12): Áustria e Albânia são países próprios no mapa de 1939, com cor própria, e Polônia e
Finlândia são independentes no jogo já em 1914 (`FREE_IN_GAME`). O texto de estudo conta o que aconteceu de verdade e a ficha avisa
que no jogo é diferente. A Sérvia continua como Iugoslávia na Segunda (bandeira escolhida pelo responsável), com a capital em Belgrado.

A escolha da Áustria-Hungria (decisão do responsável, 22/12) já está nos dados (`choice`, `secondWarPaths`), na ficha e no mapa de 1939;
a tela que pergunta ao jogador entra com o avanço de era do modo.

## Onde está
- `src/ui/epoch/epoch.ts`: época ligada, datas (28/07/1914 e 01/09/1939 + dia de jogo; `formatDate` acompanha por `setScenarioStart`).
- `src/ui/epoch/epoch.css`: a pele, toda sob `:root[data-epoch]`. Carregada só quando usada, com as fontes (Besley na Primeira, League
  Gothic na Segunda, OFL). Números sempre em Barlow Semi Condensed.
- `EpochHud.tsx` (placa da nação, mostrador de agulha da aprovação, `EpochOr`), `EpochIcon.tsx` (ícones maciços),
  `EpochFlag.tsx` (bandeiras em SVG), `EpochMap.tsx` + `worldMap.ts` (mapa em canvas 2D).
- `shared/data/greatWar.ts`: os 24 países nas duas eras.
- `public/epoca/`: metal (`scripts/epoca-texturas.py`: mapa de altura iluminado, sem foto) e fronteiras
  (`scripts/epoca-fronteiras.py PASTA_DOS_ZIPS SAÍDA 1|2`, com os zips `ne_50m_admin_0_countries` e
  `ne_10m_admin_1_states_provinces` do Natural Earth, domínio público). Teste: `src/test/epoca.test.ts`.

## Dados, estudo e jornal (23/12)
Pedido do responsável: dados de verdade de cada país na época, trocados na virada para a Segunda; **nenhum líder em destaque**, só o
fato histórico, para estudo; e um jornal que sai conforme o tempo passa. Prints: `9_ficha_1914`, `10_ficha_1939`, `11_jornal`, `12_arquivo`.
- `src/ui/epoch/historia.ts` guarda tudo nas quatro línguas (fora dos dicionários, para só baixar no modo): `FIGURES` (população e
  PIB), `STUDY` (parágrafo "Para estudar", no fim da ficha) e `NEWS` (22 edições na Primeira, 27 na Segunda).
- Regra do texto: tom neutro, frase curta, crime dito pelo nome. Quem governava aparece no meio do texto; nunca em campo próprio,
  com foto, elogio ou bônus.
- Jornal (`EpochPaper.tsx`): a edição aparece acima do minimapa quando o calendário chega à data; fica 14 s (8 s se houver outra na
  fila), não pausa e não cobre alerta. Clicar abre o arquivo, que também está no menu do mapa. Conta a história real, não a partida,
  e a folha diz isso. Dá para desligar o aviso no próprio arquivo.
- Virada de época: `setEpoch(2, diaDaVirada)` recomeça o calendário em 1º de setembro de 1939 naquele dia (`since`) e troca pele,
  mapa, nomes, bandeiras, dados e jornal de uma vez.
- País sem número confiável não mostra a linha (ex.: PIB da Sérvia, da Bélgica e do Canadá em 1913). A população da Polônia de 1914 é só a da parte
  russa, e a da China de 1938 não conta a Manchúria; o texto da ficha avisa.

Fontes: [Broadberry e Harrison, *The Economics of World War I*](https://warwick.ac.uk/markharrison/public/ww1overview2005.pdf) (1913);
[Harrison, *The Economics of World War II*](https://warwick.ac.uk/markharrison/public/ww2overview1998.pdf) (1938); população que falta nelas e
datas do jornal: Wikipédia em inglês, [baixas da Primeira](https://en.wikipedia.org/wiki/World_War_I_casualties),
[baixas da Segunda](https://en.wikipedia.org/wiki/World_War_II_casualties),
[cronologia da Primeira](https://en.wikipedia.org/wiki/Timeline_of_World_War_I) e
[da Segunda](https://en.wikipedia.org/wiki/Timeline_of_World_War_II) (uma página por ano). Os textos de estudo são redação própria sobre
fatos de conhecimento geral; antes de publicar o modo, vale a revisão de alguém da área.

## Bandeiras (escolhidas pelo responsável, 23/12)
Todas juntas em `grande_guerra/13_bandeiras.webp`. Vinte e dois países usam as imagens que o responsável enviou, em `public/epoca/bandeiras` (480 px,
sem borda, na proporção de cada uma; tabela `PHOTO` em `EpochFlag.tsx`):
- **Mudam na Segunda:** Espanha (reino; depois a da ditadura, com a águia), Canadá, Sião/Tailândia, Rússia/URSS, Áustria-Hungria → Hungria (ou Áustria), Albânia, China, Polônia (a da Segunda com a águia; a da Primeira é desenho, só as faixas) e Sérvia/Iugoslávia (a da
  Iugoslávia leva a estrela vermelha, dos anos finais da guerra; decisão do responsável).
- **Iguais nas duas:** Reino Unido, Grécia, Austrália, Brasil (21 estrelas, contadas na imagem), França, Itália, Bélgica, Estados Unidos, Turquia,
  Portugal, Bulgária, Romênia e Finlândia.
- **Em desenho próprio:** Alemanha (tricolor), Japão e a Polônia da Primeira.
- Conferir a licença das imagens antes de publicar o modo.

## Capitais no mapa (23/12, lista do responsável)
`CAPITALS` em `greatWar.ts`, desenho em `drawCapitals` (`worldMap.ts`): anel e ponto, como nos atlas; a do país escolhido em latão e
sempre com nome, as outras com nome ao aproximar, onde houver espaço. Tocar no ponto abre a ficha (`pickCapital`). A Áustria-Hungria
tem duas. Pela lista: Petrogrado (São Petersburgo até setembro de 1914) e Camberra (o Parlamento ainda ficava em Melbourne); a ficha
explica as duas. Polônia (Varsóvia) e Finlândia (Helsinque) não estavam na lista e entraram pelo mesmo critério.

## Nomes no mapa
Os nomes desviam do ponto da capital (`DOTS` no script).
O lugar e o tamanho dos nomes são calculados, não postos à mão: `scripts/epoca-nomes.py public/epoca src/ui/epoch/mapLabels.json`
acha, para cada país, a maior caixa que cabe dentro do desenho dele (uma ou duas linhas, girada só onde o país pede). O
`drawLabels` escolhe a quebra, respeita um teto por degrau (4 tamanhos) e deixa folga até a borda; nome que não cabe legível só
aparece ao aproximar. Rússia e URSS vão em uma linha só, inclinadas 8° no eixo do território (pedido do responsável). Mudou a fronteira, rode o script de novo.

## Mapa da partida
Mapa Europa, só desta época: `docs/MAPA_EUROPA.md`.

## Limites conhecidos
- O protetorado espanhol no norte do Marrocos não está separado no mapa-múndi (aparece com o Marrocos francês).
- As fronteiras são aproximadas: juntam países e províncias atuais, com alguns recortes à mão (Corredor Polonês, Carélia, Petsamo).
- Só os países que existem no jogo de hoje têm diplomacia na ficha; os outros dizem "Fora desta partida".
- O nome da capital sobre o mapa 3D, os nomes das eras nos botões, os prédios e as tropas ainda são os do jogo normal.
- O aviso de repúdio da primeira abertura ainda não foi feito.
- A virada da Primeira para a Segunda ainda não existe na partida: `setEpoch(2, dia)` já troca tudo, falta quem o chame.

Moradias por região e tom acinzentado do mapa (23/12): `docs/ARQUITETURA_EPOCA.md`.
