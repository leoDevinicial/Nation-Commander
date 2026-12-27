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

## Virada de era (25/12): de 1914 a 1939
Pedido do responsável: transição de capitais e bandeiras, escolha entre Áustria e Hungria e tom de cinema, no mapa de diplomacia.

**Aberta nas partidas do modo** (25/12, pedido do responsável: "faz a virada sem virar algo seco, mal feito ou jogado"); o modo segue sem
publicar. Vale em partida contra a IA e entre jogadores (`turnsByTime`); no Sandbox, não. Tudo sai de `shared/sim/epochClock.ts`:

| Partida | Data | O que acontece |
|---|---|---|
| 22:12 | 21/3/1918, última grande ofensiva | aviso e contagem "Armistício em 3:55"; o filme começa a baixar |
| 26:07 | 11/11/1918 | cessa o fogo: 18 s sem tiros, música que se cala, onze badaladas e tela que escurece |
| 26:25 | — | escolha Áustria/Hungria (se houver), filme e abertura de 1939; o tempo de partida fica parado |
| depois | 1º/9/1939 | 45 s de trégua com contagem e o cartão "O que chegou com 1939"; então a guerra recomeça |

**Por que 26:07:** o calendário anda um dia por segundo desde 28/7/1914, e o armistício cai exatamente aí. Medido: IA contra IA acabava entre 25 e
41 min; de 5 min para cima, partidas reais contra a IA terminam em mediana aos 23–34 min e as entre jogadores, aos 60–75. Quem vence antes vence na
Primeira; as longas passam pelas duas. São ticks de partida: pausa não conta e 2× chega antes.

**Trégua** (`Simulation.startTruce`, `truceHold`): ninguém atira nem entra em terra inimiga; sair pode; a ordem fica guardada e volta sozinha. O prazo
da capital ocupada, o atrito, os espiões, as minas e a vitória por território esperam. `Simulation.rebuild`: em vinte anos tudo é reconstruído (vida
cheia), menos capital ocupada e obra pela metade. As tropas ficam onde estão.

**Arsenal de 1939** (`epochArsenal.ts`, `EpochWar`): abre Lança-Foguetes, Forças Especiais e a Base de Foguetes V-2. O que não tem versão de 1939
usa a de 1914, nunca a de hoje. A IA melhora o Centro de Pesquisa e pesquisa as novidades primeiro; nas simulações ela treinou as duas tropas e
pesquisou o V-2, mas não juntou os US$ 300 mi da base. Simular: `EPOCH=1 MAP_TYPE=europe WAR=GBR,DEU ARSENAL_LOG=1 npx tsx scripts/sim-economia.ts 5 50 brutal`.

**Na tela:** `EpochCountdown.tsx` (contagem, cessar-fogo, sinos) e `EpochArsenal.tsx` (cartão), calculados do tick e de `truceUntil` no snapshot: quem
reconecta vê o mesmo. Em desenvolvimento, `window.__epochTurn()` vira na hora e `window.__epochTurn(1331)` pula para esse dia da partida.

1. **Escolha.** A partida para e a Áustria-Hungria escolhe Áustria ou Hungria (`epoch_choice`/`epoch_path`, 45 s; sem resposta, a
   primeira). O servidor só aceita as opções do país da própria conexão (KAC). Os bots escolhem na hora.
2. **Troca.** `Room.applyEpochTurn`: país, capital e cidades (`citiesAfterTurn`: cidade que virou capital de outro perde o nome), nome
   do bônus e a diplomacia. Exército, território, recursos e prédios continuam (desde 26/12, os prédios com modelo de 1939 mudam de aparência). O calendário recomeça em 1º/9/1939 (`epochSince`, salvo
   com a partida). Pausar é recusado enquanto a virada corre; quem reconecta recebe a escolha de novo.
3. **Filme de arquivo** (`EpochCinema.tsx`, `docs/FILME_DA_VIRADA.md`): 57 s de imagens de 1918 a 1939 que viram low poly e se abrem no jogo, na capital do
   jogador. A cena do mapa, abaixo, ficou para quando o vídeo não toca, para movimento reduzido e para "Rever".
   **Cena do mapa** (`EpochTurn.tsx`, `turnFilm.ts`, roteiro em `turnScript.ts`, quatro línguas): 1914, 1918, 1922, 1923, 1929, 1937, junho de 1939
   e 1º/9/1939, com a câmera andando pelo mapa, fronteira que se redesenha, capital que muda de cidade e as duas bandeiras. Só fatos, sem
   líder. "Pular" (segurar o botão em película, Esc ou Espaço), só da segunda vez em diante (26/12); com movimento reduzido, os planos trocam sem câmera. A partida volta quando todos terminam ou em 95 s.
4. **Sua nação em 1939**: bandeira e capital de antes e de agora, e "Ver o mundo de 1939" abre o mapa. Na ficha ficam a capital e a
   bandeira de 1914, e no próprio país o botão "Rever de 1914 a 1939".

Tropa ou avião sem modelo de 1939 usa o de 1914 (`epochVehicle`, `AirLayer.vintage`), nunca o de hoje.

### Abertura de cada guerra (`EpochOpening.tsx`)
Faixas de cinema, a data e a capital do jogador, com a câmera descendo devagar do alto (`GameRuntime.openingShot`). Entra no começo da
partida e de novo em 1939. Qualquer toque ou tecla encerra; quem volta no meio da partida não vê, e com movimento reduzido a câmera não anda.

## Limites conhecidos
- O protetorado espanhol no norte do Marrocos não está separado no mapa-múndi (aparece com o Marrocos francês).
- As fronteiras são aproximadas: juntam países e províncias atuais, com alguns recortes à mão (Corredor Polonês, Carélia, Petsamo).
- Só os países que existem no jogo de hoje têm diplomacia na ficha; os outros dizem "Fora desta partida".
- O nome da capital sobre o mapa 3D, os nomes das eras nos botões, os prédios e as tropas ainda são os do jogo normal.
- O aviso de repúdio da primeira abertura ainda não foi feito.
- A virada acontece sozinha aos 26:07 de partida (seção "Virada de era").

Moradias por região e tom acinzentado do mapa (23/12): `docs/ARQUITETURA_EPOCA.md`.

**26/12:** IA em `docs/IA_GRANDE_GUERRA.md`; explosões e animações em `docs/EFEITOS_GRANDE_GUERRA.md`.

## Sandbox (26/12, 3.0.1)
A opção Época também vale no Sandbox (pedido do responsável, que testa por lá). Não há relógio (`turnsByTime`): o botão "Ir para 1939" do painel manda
`sandbox_epoch` (`Room.sandboxEpoch`), que passa o filme e volta sem trégua. O painel só cria tropas que existem na guerra atual. Teste em `server/sandbox.test.ts`.

## Mapa fluido (26/12)

Pedido do responsável: o mapa diplomático das duas guerras travava ao arrastar e aproximar. Cada movimento do mouse redesenhava a carta
inteira (sombra borrada do litoral, recorte da terra, papel, nuvens) e a miniatura.

- **Folhas prontas** (`mapSheet.ts`, `map.worker.ts`, `sheetPrinter.ts`): um Web Worker desenha a carta sem nomes, uma vez com o mundo inteiro e outra
  de perto, com 36% de sobra em volta da tela, refeita quando a mão para (90 ms) ou a sobra acaba. Sem Worker, a própria página desenha.
- **Quadro** (`MapSurface.ts`): cola as folhas (pixel a pixel quando a escala é a mesma), o contorno do país escolhido, guardado à parte, e escreve
  nomes e capitais com larguras já medidas. A folha nova aparece em 150 ms.
- **Movimento**: roda e botões aproximam com suavização, presos ao ponto do cursor; soltar o arraste desliza; pinça com dois dedos arrasta e aproxima.
  "Reduzir movimento" desliga a suavização.
- **Medida** (navegador sem placa de vídeo, 1440×810 em densidade 2, mesmo roteiro): bloqueios acima de 50 ms no arraste, de 60 para 1; na roda, de 12 para 1;
  quadro de 95% no arraste, de 100 ms para 33 ms. Teste do movimento em `src/test/mapaFluido.test.ts`.

## Placa da tropa e vida (27/12, 3.4.0)

Pedido do responsável: a informação de vida e dano com a aparência de cada guerra. Cada uma tem o próprio instrumento, na mesma posição e largura da placa normal
(`PlateSkin` em `render/UnitPlate.ts`; desenhos em `render/plateEpoch.ts`):

- **1914:** chapa de latão gravada com cantos recortados, retrato da tropa como gravura num mostrador esmaltado (o anel é a cor da nação), vida como líquido num tubo
  de vidro com escala (nível de caldeira), número numa plaqueta esmaltada e um fio de prumo como ponteiro. No golpe o líquido balança e solta bolhas; o que se perdeu escorre no vidro.
- **1939:** painel de aço pintado e lascado, letreiro preto gravado, retrato num visor escuro, vida em doze janelas acesas, número num contador de tambores e uma
  agulha luminosa como ponteiro. No golpe as lâmpadas tremem; as perdidas queimam em laranja e se apagam.

Essas duas são das tropas a pé. **Veículos e navios** (`armor: 'vehicle'`) usam um velocímetro antigo (`render/plateDial.ts`, escolha em `epochPlate`): o ponteiro marca a
vida de 0 a 100, a faixa em volta tem a cor dela e o número fica num hodômetro de tambores.

- **1914:** chapa de blindagem rebitada, mostrador de esmalte claro com aro de latão, anel na cor da nação e ponteiro de aço azulado.
- **1939:** painel de tanque, mostrador preto com tinta luminosa e uma lâmpada vermelha que pisca com menos de 30% de vida.

No golpe o ponteiro treme e cai, e um ponteiro vermelho fino mostra por um instante onde a vida estava. No painel de baixo é a mesma peça em meia-lua (`HpDial`). As peças
de metal, letra e tinta comuns às quatro placas ficam em `render/plateKit.ts`.

A cor continua dizendo a vida (verde, âmbar, vermelho). A barra dos prédios segue a época por um uniforme só (`healthBarEra`) e a do painel, por CSS (`.hp-gauge`, `.hp-count`).
Na virada, `GameRuntime.updatePlates` refaz as placas. O quadro parado fica guardado por tropa (`Still`); cada golpe só redesenha o número. Nunca símbolo de país; o jogo normal não muda.
Teste em `src/test/placaEpoca.test.ts`.
