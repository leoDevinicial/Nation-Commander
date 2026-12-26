# Filme da virada: de 1914 a 1939 (25/12)

Pedido do responsável: um filme curto, de cinema, com imagens históricas das ruínas de 1918, da reconstrução e do começo da Segunda, em que os
últimos segundos viram low poly e entram no jogo. Aprovado por ele antes de entrar.

**Decisões:** a virada é por tempo e para todos ao mesmo tempo (aos 26:07); as músicas são as mesmas nas duas eras.
Publicado em 26/12 (3.0.0).

## No jogo
- `src/ui/epoch/cinema.ts`: tempos, legendas (quatro línguas), escolha do arquivo e facetas. `EpochCinema.tsx`: a tela. Estilo em `epoch.css` (`.ep-cinema`).
- Arquivos em `public/epoca/filme/`: vídeo de 57 s, mudo e **sem letras**, em 1080p (18 MB) e 720p (9 MB; celular, tela pequena, internet lenta ou
  economia de dados), e o som à parte (1,1 MB, 60,5 s).
- Desenhado por cima, ao vivo: legendas, grão da película (até 51,6 s) e as facetas brancas (56 a 58 s), que cobrem tudo em 56,68 s. Nessa hora o jogo volta
  por baixo, já na abertura de 1939 com a capital do jogador (`EpochOpening`), e o navegador manda `epoch_ready`.
- Som pelo `AudioService` (`beginFilm`, `syncFilm`, `endFilm`): o jogo cala, o som segue o vídeo e a cauda acaba já dentro da partida. Obedece ao
  mudo, à música desligada (M) e aos volumes geral e da música. O vídeo é mudo de propósito: assim toca sem toque novo no celular.
- A cena 3D não é desenhada entre 6 e 54 s (`STILL`): as tropas trocam de época antes disso e tudo está pronto na volta.
- **Pular só da segunda vez em diante** (26/12, decisão do responsável; `useMaySkip`, `sceneSeen`/`markSceneSeen`): na primeira não há botão e Esc e Espaço não fazem nada.
  Conta como visto quem chega ao fim, por navegador (`localStorage`; filme e cena do mapa separados). Exceção: passados os 95 s a partida já voltou, e aí dá para sair.
- **Botão em película** (`EpochSkip.tsx`, conta em `skipReel.ts`; 26/12, pedido do responsável: nada genérico): segurar 1 s (mouse, dedo, Esc ou Espaço) faz o
  filme correr nas perfurações e a contagem 3-2-1 girar; soltar antes rebobina. Enter e leitores de tela pulam direto. Vale também na cena do mapa.
- Pular vai direto às facetas. A partida só volta quando todos terminam ou em 95 s (`EPOCH_TURN.showMs`).
- Sem vídeo (erro, ou 8 s sem começar) ou com movimento reduzido, entra a cena do mapa-múndi de antes. É ela também o "Rever de 1914 a 1939".
- `prepareFilm()` baixa o filme antes da hora. É chamado no primeiro aviso do armistício (`EpochCountdown.tsx`, quase 4 min antes) e na escolha Áustria/Hungria.
- Ver em desenvolvimento: `window.__epochTurn()`; `window.__film` dá o relógio e o vídeo. Testes em `src/test/filmeVirada.test.ts` e `server/filmeVirada.test.ts`.

## Roteiro e fontes
Tudo do Arquivo Nacional dos EUA (NARA), exceto os dois mapas, o low poly e o jogo. O número é o do catálogo (`catalog.archives.gov/id/…`).

| Tempo (s) | Imagem | Fonte |
|---|---|---|
| 1,0 | Ruínas, 1918–19 | 24745 |
| 5,0 / 8,1 / 11,1 | Tanque abandonado, carroça, silhuetas em Ypres | 24775 |
| 13,9 | Arco em ruínas, do ar | 24926 |
| 17 | Versalhes, 28/6/1919 | 24746 (111-H-1243) |
| 19,4 | Multidão (manifestação, provavelmente em Berlim) | 24754 (111-H-1251) |
| 21,1 | Fronteiras de 1914 que queimam | mapa do jogo |
| 26,1 | Rua de Nova York, 1918 | 7418986 (FC-219) |
| 29,1 / 33,6 / 35,1 / 35,9 | Aço, montagem, faíscas, gancho | 93466 (FC-4339) |
| 31,4 | Chaminés | 92506 |
| 36,6 | Biplanos | 24691 |
| 38,7 | 1º/9/1939: a brasa nasce na fronteira oeste da Polônia | mapa do jogo (`m39.py`) |
| 48 | B-17 decolando, em cores, por volta de 1943 | 65930 (342-USAF-19510) |
| 49,5–52 | O B-17 filmado vira o B-17 do jogo, no mesmo lugar da tela | filmagem + modelo do jogo |

**Direitos (conferidos em 26/12, antes de publicar; não é parecer de advogado).** O catálogo marca quase tudo como "Restricted – Possibly", um aviso geral
("pode haver direitos de terceiros"), não uma restrição concreta. Os filmes de 1918–1919 são do Exército dos EUA e passam de 95 anos. Os da Ford (7418986, 93466,
92506) tiveram os direitos cedidos ao governo dos EUA em 1962, segundo o próprio catálogo. O 24691 é do Exército. O 65930 (sobras do Memphis Belle) está como
"Undetermined": foi filmado pela Força Aérea do Exército, e obra do governo dos EUA é de domínio público lá; fora dos EUA a regra pode mudar.
**Saíram** os três planos de 1939 ("The Nazis Strike", 36068: Stukas, fumaça e Varsóvia): estão num filme do governo, mas parecem material alemão capturado, e
ninguém garante o uso. No lugar entrou o mapa de 1939 do jogo, com a Áustria já anexada (no jogo ela é jogável; no filme a data manda). O som é o mesmo.

**Cuidados:** nenhuma suástica, nenhum morto, nenhum líder em destaque. A letra e a estrela do B-17 foram apagadas, e as marcas dos biplanos, escurecidas. A
rua de 1918 e o B-17 de 1943 nunca levam data própria (há teste). Música e efeitos são os do próprio jogo.

## Da filmagem ao low poly (26/12, pedido do responsável)
Antes, triângulos soltos cobriam a tela em 1 s, com clarão, e a cor mudava de uma vez; as hélices ficavam paradas no ar por 1 s. Agora a passagem dura 2,5 s,
sem mosaico, sem clarão e sem corte (quadros 1188 a 1250; o avião em low poly foi refeito até o fim do filme, 1367):
1. **49,5–50,2:** o avião filmado assenta sobre o modelo. Quinze pontos (motores, rodas, pontas, deriva, nariz) são seguidos em cada quadro, e a diferença some aos
   poucos; com ela some o tremor da câmera de mão. Depois do último quadro limpo (1208), a filmagem segue o movimento do modelo enquanto se apaga.
2. **49,7–50,9:** do nariz para a cauda, cada plano do modelo recebe a cor média do que foi filmado ali, e só então dá lugar ao modelo.
3. **50,45–52:** a cena do jogo começa com a luz da filmagem (céu creme, névoa azul nas árvores, prata no avião) e ela vira a luz do jogo, sem pressa.
4. **51,4:** a câmera parada da filmagem vira a que acompanha o avião sem soltar o embalo (`embalo` na cena); antes o fundo freava de um quadro para o outro.

As hélices giram borradas do começo ao fim (obturador de 180°, 15 instantes por quadro). O som, as legendas e os tempos não mudaram.

## Refazer
Os programas da montagem estão em `docs/filme_virada/` (restauração `rest.py`, cor `cor.py`/`limpa.py`, câmera do B-17 `cam.py`/`linha.py`, cena low poly
`pal.cjs.txt` + `cena-b17.ts.txt`, mapa `mapa.cjs.txt` + `cena-mapa.ts.txt`, som `som.py`, montagem `comp.py`, 1939 no mapa `m39.py`, que troca só os quadros 929 a 1151). A passagem do B-17 é feita sobre o filme pronto,
sem precisar da filmagem de origem: `passagem/` (ver o LEIA.md de lá). A função `passagem` do `comp.py` é a antiga. `JOGO=1` no `comp.py` tira letras, grão e facetas. Os
filmes de origem e os quadros intermediários não estão no repositório: baixar do catálogo pelos números acima. Os caminhos são os da máquina em que foi feito.
