# Abertura jogável, "Primeiro comando" (29/12/2026, 3.9.0)

Quem entra pela primeira vez sai do login direto para o campo. Em cerca de um minuto e meio: uma cena, três ordens, a primeira onda e uma escolha. É uma camada
por cima da Batalha Rápida (`docs/BATALHA_RAPIDA.md`): mesma base, mesmas tropas, roda no aparelho. O tutorial de 49 passos continua inteiro e opcional.

## Os passos

| Passo | O que a pessoa vê | O que ela faz | Se não fizer nada |
|---|---|---|---|
| `scene` | o General Henderson recebe, a capital, a cabo do rádio avisa da guerra, a patrulha marchando, o sargento responde da linha e as tropas, com faixas de cinema (`docs/AJUDANTE_DE_ORDENS.md`, 3.10.0) | assiste; clique, toque, Enter ou espaço assumem o comando | acaba sozinha (~17 s) |
| `order` | anel dourado na patrulha, tropas já selecionadas | manda atacar | 28 s: a patrulha avança e as tropas se defendem |
| `look` | seta para o anel no flanco | move o mapa até ele | 25 s: segue |
| `reinforce` | câmera na Base Militar, moldura no cartão Infantaria | treina duas | 40 s: elas chegam |
| `stand` | câmera nas tropas e no inimigo | manda as tropas | elas se defendem |
| `choice` | "Linha mantida" | Continuar a batalha, Aprender a construir ou Ir para o menu | espera o tempo que for, sem inimigo a caminho |

Continuar segue da segunda onda. Aprender a construir abre o tutorial. Depois de 12 s no mesmo passo, a ajuda muda de cor.
A interface entra aos poucos (`stage` no `GameScreen`): painel da seleção, depois minimapa, depois barra de recursos, e o resto só quando a batalha continua.

## Quem vê

`openingDue` (`src/state/useOpeningStore.ts`): aparelho sem partida, sem Batalha Rápida e sem tutorial, convidado ou conta com menos de 7 dias, sem convite de amigo
esperando (esse vai direto à sala). Uma vez só, mesmo para quem pula. Se a partida não abrir em 14 s, o menu aparece no lugar.
**Pular abertura** fica à vista desde o primeiro quadro: segurar por 1 s (ou Esc); Enter e leitor de tela pulam direto. Quem pula cai no menu de quem está chegando
(a abertura não conta como partida) e não recebe a pergunta "por que parou". **Quem já joga** (3.10.2, `openingOnBattle`): passa uma vez, ao pedir a Batalha Rápida; pular leva direto à batalha. Rever: Configurações, "Rever a abertura do jogo".

## Peças

- `shared/skirmish/opening.ts`: passos, tempos e textos. `server/skirmish/Opening.ts`: quem conduz; a sala cria com `create_room.opening` (só vale na Batalha Rápida).
- O cliente manda só três avisos, pela mensagem do tutorial: `scene_on` (a cena apareceu; antes disso a patrulha não anda, para o aparelho lento não perder nada),
  `camera_moved` e `skip: 'step'`. Fora do passo certo, não valem.
- `src/ui/hud/OpeningOverlay.tsx` (cena, cartão, escolha), `FieldPointer.tsx` (seta no mapa ou na borda), `OpeningSkip.tsx`.
- Câmera: `GameRuntime.openingFilm/endFilm/glideTo/frameArmy`. A cena anda pelo relógio, junto com a legenda, e só começa com quatro quadros firmes (ou 3 s).
  Com animações reduzidas, as tomadas ficam paradas. Entre os passos, o passeio da câmera espera a tecla ou o dedo sossegar e vai até o fim (`firm`): o passo muda
  justamente quando a pessoa está movendo o mapa, e antes o embalo do gesto o cancelava.
- Relatório de saída: modo `abertura` e o passo (`abertura order`), para o painel mostrar onde as pessoas param.

## Voz

O som liga ao entrar na cena (`GameRuntime.wakeAudio`), com o clique do login como permissão; se o navegador não deixar, liga no primeiro toque.

Falam três pessoas, com arquivos próprios feitos das gravações que já existiam (`scripts/abertura-vozes.py`, `docs/AJUDANTE_DE_ORDENS.md`) e escolhidos em `openingVoice.ts`.
As legendas da cena dizem o que a voz diz e o nome de quem fala. Os cortes da cena seguem os tempos medidos por língua: trocar uma gravação pede medir de novo.

## Conferir

`server/skirmish-opening.test.ts` (caminho inteiro, quem não faz nada, pedidos fora de hora) e `src/test/aberturaJogavel.test.ts` (quem vê, traduções, gravações).
Medir depois: quantos chegam a `choice`, o que escolhem e o tempo da primeira visita, contra os 18 a 93 s de 28/12.
