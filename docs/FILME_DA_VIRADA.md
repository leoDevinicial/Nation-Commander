# Filme da virada: de 1914 a 1939 (25/12)

Pedido do responsável: um filme curto, de cinema, com imagens históricas das ruínas de 1918, da reconstrução e do começo da Segunda, em que os
últimos segundos viram low poly e entram no jogo. Aprovado por ele antes de entrar.

**Decisões:** a virada é por tempo e para todos ao mesmo tempo (o minuto ainda não foi escolhido); as músicas são as mesmas nas duas eras.
**Continua fechada** nas partidas de verdade até ele dizer "faz a virada" (`docs/GRANDE_GUERRA_INTERFACE.md`, "Virada de era").

## No jogo
- `src/ui/epoch/cinema.ts`: tempos, legendas (quatro línguas), escolha do arquivo e facetas. `EpochCinema.tsx`: a tela. Estilo em `epoch.css` (`.ep-cinema`).
- Arquivos em `public/epoca/filme/`: vídeo de 57 s, mudo e **sem letras**, em 1080p (21 MB) e 720p (11 MB; celular, tela pequena, internet lenta ou
  economia de dados), e o som à parte (1,1 MB, 60,5 s).
- Desenhado por cima, ao vivo: legendas, grão da película (até 51,6 s) e as facetas brancas (56 a 58 s), que cobrem tudo em 56,68 s. Nessa hora o jogo volta
  por baixo, já na abertura de 1939 com a capital do jogador (`EpochOpening`), e o navegador manda `epoch_ready`.
- Som pelo `AudioService` (`beginFilm`, `syncFilm`, `endFilm`): o jogo cala, o som segue o vídeo e a cauda acaba já dentro da partida. Obedece ao
  mudo, à música desligada (M) e aos volumes geral e da música. O vídeo é mudo de propósito: assim toca sem toque novo no celular.
- A cena 3D não é desenhada entre 6 e 54 s (`STILL`): as tropas trocam de época antes disso e tudo está pronto na volta.
- Pular: botão, Esc ou Espaço vão direto às facetas. A partida só volta quando todos terminam ou em 95 s (`EPOCH_TURN.showMs`).
- Sem vídeo (erro, ou 8 s sem começar) ou com movimento reduzido, entra a cena do mapa-múndi de antes. É ela também o "Rever de 1914 a 1939".
- `prepareFilm()` baixa o filme antes da hora. É chamado no primeiro aviso do armistício (`EpochCountdown.tsx`, quase 4 min antes) e na escolha Áustria/Hungria.
- Ver em desenvolvimento: `window.__epochTurn()`; `window.__film` dá o relógio e o vídeo. Testes em `src/test/filmeVirada.test.ts` e `server/filmeVirada.test.ts`.

## Roteiro e fontes
Tudo do Arquivo Nacional dos EUA (NARA), exceto o mapa, o low poly e o jogo. O número é o do catálogo (`catalog.archives.gov/id/…`).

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
| 38,7 / 40,9 / 44,6 | Stukas, fumaça, Varsóvia destruída | 36068 ("The Nazis Strike") |
| 48 | B-17 decolando, em cores, por volta de 1943 | 65930 (342-USAF-19510) |
| 51,4 | B-17 em low poly, no mesmo lugar da tela | modelo do jogo |

**Direitos, conferir antes de publicar o modo.** Filmes feitos pelo governo dos EUA são de domínio público lá, mas o catálogo marca os do Signal Corps
(111-H) como "Restricted – Possibly" e o das sobras do Memphis Belle como "Undetermined". O caso menos claro são os três planos de 1939: estão dentro de um
filme do Exército, mas parecem material alemão capturado.

**Cuidados:** nenhuma suástica, nenhum morto, nenhum líder em destaque. A letra e a estrela do B-17 foram apagadas, e as marcas dos biplanos, escurecidas. A
rua de 1918 e o B-17 de 1943 nunca levam data própria (há teste). Música e efeitos são os do próprio jogo.

## Refazer
Os programas da montagem estão em `docs/filme_virada/` (restauração `rest.py`, cor `cor.py`/`limpa.py`, câmera do B-17 `cam.py`/`linha.py`, cena low poly
`pal.cjs.txt` + `cena-b17.ts.txt`, mapa `mapa.cjs.txt` + `cena-mapa.ts.txt`, som `som.py`, montagem `comp.py`). `JOGO=1` no `comp.py` tira letras, grão e facetas. Os
filmes de origem e os quadros intermediários não estão no repositório: baixar do catálogo pelos números acima. Os caminhos são os da máquina em que foi feito.
