# Grande Guerra (1914–1945): HUD e interface

22/12. Primeira entrega do modo **Grande Guerra**: só a pele da interface e o mapa-múndi. O modo ainda não existe na criação da
sala; nenhuma regra, tropa ou prédio mudou, e o jogo normal segue com a "Sala de Situação".

**Ver:** abrir o jogo com `?epoca=1` (Primeira, bronze) ou `?epoca=2` (Segunda, aço) e entrar numa partida; `?epoca=0` volta. Vale
para a aba. Em desenvolvimento, `__setEpoch(0 | 1 | 2)` troca na hora.

| Primeira (bronze) | Segunda (aço) |
| --- | --- |
| ![](grande_guerra/1_hud_bronze.webp) | ![](grande_guerra/3_hud_aco.webp) |
| ![](grande_guerra/2_mapa_1914.webp) | ![](grande_guerra/4_mapa_1939.webp) |

Celular: `grande_guerra/5_celular_hud.webp` e `6_celular_mapa.webp`.

## Decisões do responsável
- Tudo no mesmo lugar e com a mesma função; só mudam material, cor e letra. Moldura de metal em todos os painéis.
- Primeira: bronze gasto e fino, mapa envelhecido. Segunda: aço, moldura mais pesada, mapa com jeito de globo e fio de luz.
- Molduras mais finas que as da referência, poucas nuvens, mais fino ainda no celular.
- Bandeira só na ficha do país, a oficial da época; tropa, veículo e prédio nunca levam símbolo. Alemanha: tricolor imperial nas
  duas eras.
- 22 países coloridos e com nome; o resto do mundo em cinza. Só números verdadeiros: a ficha mostra capital, governo e entrada na guerra.

## Os países (lista do responsável, confirmada em 22/12)
Império Alemão → Alemanha (Terceiro Reich); Áustria-Hungria → **Áustria ou Hungria, à escolha do jogador**; Império Otomano → Turquia; Bulgária; Reino Unido; França;
Império Russo → União Soviética; Itália; Estados Unidos; Japão; Sérvia → Iugoslávia; Bélgica; Romênia; Grécia; Portugal; Brasil;
Canadá; Austrália; China; Sião → Tailândia. Mais Polônia e Finlândia, pedidas depois: 22 ao todo. A Albânia (não joga) tem nome nas duas épocas: independente em 1914, sob a Itália em 1939.

A escolha da Áustria-Hungria (decisão do responsável, 22/12) já está nos dados (`choice`, `secondWarPaths`), na ficha e no mapa de 1939;
a tela que pergunta ao jogador entra com o avanço de era do modo.

## Onde está
- `src/ui/epoch/epoch.ts`: época ligada, datas (28/07/1914 e 01/09/1939 + dia de jogo; `formatDate` acompanha por `setScenarioStart`).
- `src/ui/epoch/epoch.css`: a pele, toda sob `:root[data-epoch]`. Carregada só quando usada, com as fontes (Besley na Primeira, League
  Gothic na Segunda, OFL). Números sempre em Barlow Semi Condensed.
- `EpochHud.tsx` (placa da nação, mostrador de agulha da aprovação, `EpochOr`), `EpochIcon.tsx` (ícones maciços),
  `EpochFlag.tsx` (bandeiras em SVG), `EpochMap.tsx` + `worldMap.ts` (mapa em canvas 2D).
- `shared/data/greatWar.ts`: os 22 países nas duas eras.
- `public/epoca/`: metal (`scripts/epoca-texturas.py`: mapa de altura iluminado, sem foto) e fronteiras
  (`scripts/epoca-fronteiras.py PASTA_DOS_ZIPS SAÍDA 1|2`, com os zips `ne_50m_admin_0_countries` e
  `ne_10m_admin_1_states_provinces` do Natural Earth, domínio público). Teste: `src/test/epoca.test.ts`.

## Nomes no mapa
O lugar e o tamanho dos nomes são calculados, não postos à mão: `scripts/epoca-nomes.py public/epoca src/ui/epoch/mapLabels.json`
acha, para cada país, a maior caixa que cabe dentro do desenho dele (uma ou duas linhas, girada só onde o país pede). O
`drawLabels` escolhe a quebra, respeita um teto por degrau (4 tamanhos) e deixa folga até a borda; nome que não cabe legível só
aparece ao aproximar. Rússia e URSS vão em uma linha só, inclinadas 8° no eixo do território (pedido do responsável). Mudou a fronteira, rode o script de novo.

## Limites conhecidos
- As fronteiras são aproximadas: juntam países e províncias atuais, com alguns recortes à mão (Corredor Polonês, Carélia, Petsamo).
- Só os países que existem no jogo de hoje têm diplomacia na ficha; os outros dizem "Fora desta partida".
- O nome da capital sobre o mapa 3D, os nomes das eras nos botões, os prédios e as tropas ainda são os do jogo normal.
- As fichas históricas (líderes, crimes, fontes) e o aviso de repúdio ainda não foram feitos.
