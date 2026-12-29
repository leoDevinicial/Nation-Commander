# Rostos da abertura (29/12/2026, 3.10.0)

Três pessoas falam na abertura jogável (`docs/ABERTURA_JOGAVEL.md`): em tela cheia na cena e num retrato ao lado do cartão durante as ordens.
**É a única exceção à regra "soldados sem rosto"**, autorizada pelo responsável em 29/12 para cenas de perto. As tropas do mapa seguem sem olho, boca nem pele.

| Quem | Onde | Marca | Jeito de falar |
| --- | --- | --- | --- |
| General Henderson, 61 | sala do estado-maior, abajur e mapa | nariz longo, bigode grisalho, pálpebra pesada | firme, sem pressa, mexe pouco o rosto, uma sobrancelha só |
| Cabo Wùfēi, 25 | abrigo do rádio, uma lâmpada nua | maçã e maxilar definidos, cicatriz fina no rosto, cabelo curto de lado, fones de campanha | sério além da idade: segura o que sente; a tensão só escapa no cenho e no maxilar |
| Sargento Alarcón, 45 | linha de frente, fim da tarde | nariz curvo quebrado, bochecha funda, cicatrizes na sobrancelha e no rosto, barba curta que branqueia no queixo, capacete | de rádio de tropa, pelo canto da boca, queixo para a frente |

Nos arquivos e no código o General Henderson segue com o id `vidal`, o Cabo Wùfēi com o id `lin` e o Sargento Alarcón com o id `moreno` (os nomes mudaram em 29/12, a pedido do responsável).

Gente inventada, sem relação com pessoa real. Nenhum símbolo na farda nem no capacete; a cor da nação fica só na alça do ombro. Cabo Wùfēi é homem, do Leste Asiático (refeito em 29/12, a pedido do responsável: marcante, sério, maduro para a idade e sem clichê): os olhos
são os da malha, sem puxar canto, nada de sobrancelha de vilão, cabelo espetado de desenho nem pele amarelada; o que o marca é o osso, o olhar e a postura.

## Direção de arte

Duas versões foram recusadas em 29/12: a facetada caía no vale da estranheza; a de planos grandes ficou "triangular", "plastificada" e genérica. O pedido do responsável:
natural, puxado para o realismo, cada um com a sua marca, seriedade de Grande Guerra. A regra que ficou:

- **Forma de gente:** proporções humanas de uma malha anatômica, sem queixo pontudo, mandíbula angulosa nem maçã saliente. Lados sempre desiguais (`asym/*` e os pares em `pessoas.py`).
- **Pele com história:** poros, rugas que aprofundam quando o rosto se dobra, manchas, sarda, olheira, sujeira. Nunca lisa e brilhante.
- **Fio a fio:** cabelo, sobrancelha, cílio, bigode e barba são fios presos à pele.
- **Atuação contida, mas viva:** ninguém arregala os olhos nem sorri aberto. O General Henderson aprova com um canto da boca, que chega aos olhos.
- **Lugar sério:** luz de uma fonte só, cores baixas, fundo desfocado.

## De onde vem

`scripts/rostos/` gera `public/rostos/` (2,2 MB ao todo, baixados só na abertura). Nada disso roda no jogo:

| Script | Faz |
| --- | --- |
| `malha.py` | lê a malha e as formas de partida (CC0) |
| `pessoas.py` | **quem é cada um**: idade, formas do rosto, pele, olhos, cores dos fios |
| `pele.py`, `pelos.py` | pintura e relevo da pele; fios |
| `exportar.py [quem] [px]` | `cabeca.bin` (o que é comum) e `<quem>.bin`, `-cor.webp`, `-relevo.webp` |
| `exportar.py <quem> pelos` | só o penteado e os pelos, em segundos e sem Blender (reaproveita a sombra gravada) |
| `fardas.py <quem>` | farda com o pano simulado no Blender, fones, capacete: `<quem>-farda.bin` |
| `cenarios.py <quem>` | o lugar, renderizado e desfocado: `<quem>-lugar.webp` |

Pedem Python com `bpy` 4.5, scipy, Pillow e a pasta de dados do pacote `anny` em `ANNY`. **Crédito (CC0):** malha e formas do MakeHuman e do MPFB2, reunidas no `anny` (Naver Labs);
as 52 expressões são as "Face Units" de Mika Suominen. As peles do MakeHuman 1.1.1 são AGPL e não foram usadas.

Os `.bin` são gravados em gzip e abertos no navegador (`DecompressionStream`).

## Voz

`scripts/abertura-vozes.py` faz `public/narration/<língua>/abertura-<fala>.mp3` recortando gravações limpas, uma voz real por pessoa: Henderson tem gravação própria nas quatro línguas
(`henderson-<língua>.mp3`, ElevenLabs v4, homem idoso de voz grave: "Sergio" em português, "Victor" em inglês, "Augusto" em espanhol e "Alain" em francês); o tempo de cada palavra
veio com a gravação (`henderson-<língua>.palavras.json` → `scripts/abertura-palavras.json`) e a boca se guia por ele; Wùfēi, a voz do rádio de 1914 antes do efeito; Alarcón, a voz militar do rádio das tropas ("Jerry B."), também antes do efeito (não existe em francês: lá é a de Wùfēi).

**Nunca mudar altura, garganta ou ritmo da voz.** A primeira versão engrossava e afinava as gravações e soava como testemunha com a voz disfarçada no jornal: recusada pelo
responsável em 29/12. Só entram recorte, volume e um pouco do lugar. **Sotaque de verdade pede gravação nova.**

## Boca

`scripts/labios.py` acha quando sai cada som em cada gravação e escreve `lips.ts`. Dois métodos se corrigem: o retrato acústico de cada som e a mesma frase dita pelo espeak-ng,
casada quadro a quadro com a gravação. Trocar uma voz pede rodar de novo e conferir `WELCOME`, `WAR` e `READY` em `openingVoice.ts`.

- A boca é função direta do segundo da voz (`mouthAt`), lido do relógio do áudio (`audio.speaking()`). Nenhum filtro no meio, então ela não atrasa.
- **O relógio é contínuo** (3.10.3, `audio/voiceClock.ts`): no celular o som sai em blocos de 100 ms e o `currentTime` fica parado e salta, e a boca saltava junto (28 ms de erro
  médio por quadro, 85 no pior; agora 0 a 2). A voz sai com hora marcada além do bloco em preparo, e a boca é calculada 1,5 quadro à frente, que é a demora da tela (`AideStage.lag`).
- Cada som só exige o que é dele: M, P e B colam os lábios; F e V põem o dente no lábio; o resto vem dos vizinhos.
- **Quem abre o queixo é a gravação.** `labios.py` mede, a cada 20 ms, quanto a voz passa pela boca aberta (faixa de 450 a 1300 Hz, comparada com a sílaba forte vizinha) e grava em
  `open`; o som diz só a forma (larga, em bico, fechada). A mesma medida ajuda a achar onde cada som cai. Correlação entre queixo e voz nas 40 falas: 0,64 no começo, 0,86 na 3.10.0 e acima de 0,88 na 3.10.3 (o teste cobra).
- Cada parte tem o próprio tempo: o lábio que encosta é o mais rápido, o bico se arma antes do som, o queixo é o mais lento.

## Olhar e atuação (29/12, segunda rodada)

Pedido do responsável: "Detroit Become Human low poly", menos artificial, olhar condizente com a reação, sem perder a contenção.

- **O olho salta e para** (`Acting.gaze`): 25 a 70 ms por salto, depois segura o ponto enquanto a cabeça anda (o giro dela é descontado). Parado, passeia entre os olhos e a boca de quem
  encara, no ritmo de cada um (`dart`). Nunca desliza.
- **Encara quem joga** (`you` na pose, `Direction.lens` = onde está a câmera): os olhos chegam primeiro, a cabeça vai metade do caminho. Desvia quando a pose pede (mapa, linha de frente, medo).
- **Piscada** (`blink`): desce num golpe, sobe devagar, um olho um nada na frente do outro; algumas não fecham de todo, algumas vêm em par; acompanha os saltos grandes e a troca de ideia.
- **Momentos** (`SCORES.beats`): a cara muda dentro da frase (altura da fala de 0 a 1, puxada para a pausa mais próxima, então vale nas quatro línguas). Sílabas fortes mexem a testa e a cabeça.
- Enche o peito e abre os lábios antes de falar e nas pausas; junta os lábios ao terminar; a pupila abre no medo e fecha no clarão.
- **Olho** (`eyeMaterial`): sombra da pálpebra e fio de lágrima seguem a beira real da pele (`lidEdge`); a córnea é mais curva e traz o reflexo da lâmpada. Sem esse ponto de luz o olhar morre.
- **Fio** (`hair.ts`): luz de cabelo de verdade (um brilho da lâmpada, um segundo mais largo da cor do fio, e a luz que atravessa contra a claridade), sombra do cabelo nele mesmo e na
  testa, mechas que se juntam na ponta, fios que escapam, pontas que somem. O brilho liso de antes era o "plástico".
- Com o som travado pelo navegador, a fala corre pelo relógio, junto com a legenda.

## Movimento sem cara de máquina (29/12, terceira rodada)

Pedido do responsável: "mais natural, menos travado ou robótico". Medido antes: cabeça e tronco saíam no mesmo instante e a cabeça ficava congelada de 26% a 56% da fala.

- **Arranque macio** (`EASE`): cada pedido passa por um amaciador antes da mola, então nada parte de uma vez, e as partes saem em fila: olhos, testa, cabeça, ombros. O tranco da cabeça caiu
  de 8 a 9 vezes; o tempo congelada foi para 4% a 11%.
- **Pescoço e tronco próprios:** a cabeça anda com o pescoço em vez de girar num ponto só; o tronco (`turn`) vai atrás, só um terço e mais tarde; o peso passa de um lado para o outro (`sway`).
- **Curva no giro:** no meio da virada a cabeça baixa um pouco e tomba para dentro.
- **Gestos que não se repetem:** o aceno na sílaba forte toma impulso antes e cada um pega o seu caminho (`chance`, sorteio fixo pela fala: sai igual toda vez, mas nenhum igual ao outro).
- **Respiração** (`air`): enche rápido, solta devagar, gasta o ar falando e recupera na pausa.
- Rosto calado também mexe, com os dois lados diferentes. O queixo tem peso, os lábios seguem rápidos. No retrato, abaixo de 45 quadros por segundo o rosto é calculado em todos os quadros.


## Do rosto ao mapa, sem corte (29/12, quarta rodada)

- **Sala → nação:** o general olha para a carta na parede ao dizer "Esta é sua nação"; a câmera passa por ele e entra na carta (`WALL_MAP`, `leaving.dive`),
  que se desfaz sobre o mapa vivo. Ele sai do quadro **antes** de o mapa aparecer: rosto gigante transparente em cima da cidade fica assombrado.
- **Rádio → inimigo:** o escuro do abrigo cede primeiro e as luzes do painel ficam por último sobre o campo. **Linha de frente → tropas:** em poeira.
- **A pessoa nunca se mistura com o mapa** (3.10.1, `AideStage.away`): na saída a câmera desliza e ela deixa o quadro antes; na chegada o lugar aparece vazio e a câmera a encontra.
- **Mapa → rosto:** 0,3 s, por cima da tomada anterior, que segue andando (`stepFilm`).
- **Mesma luz:** o mapa começa na cor do lugar de onde a câmera veio e clareia em 1,7 s (`LEAVE[...].tint`).
- `passage.ts`: o quadro do rosto é copiado da tela (`FramebufferTexture`, formato `RGB8` exato, senão o navegador recusa) e desfeito por cima do mapa. Só nessas
  passagens rosto e mapa são desenhados no mesmo quadro. Movimento reduzido ou sem os rostos: o corte simples de antes.
- Dentes do Alarcón mais escuros que os dos outros (`TEETH`, `Person.ts`).

## No código (`src/game/render/aide/`)

- `acting.ts`: `SCORES` diz quem fala cada linha, com que cara em cada trecho. `express.ts`: `MANNERS` é o jeito de cada um; `weigh` traduz boca e expressão para os 52 músculos.
- `Person.ts` monta a pessoa (`head.ts` alisa a malha a cada quadro, ~2 ms; `skin.ts` pele, olho e dentes; `hair.ts`; `gear.ts`). `AideStage.ts` põe em cena: lugar, luz, câmera, retrato.
- Mesmo renderizador do jogo. Em tela cheia ocupa o lugar do quadro do mapa; o retrato entra num retângulo por cima do quadro pronto, sob uma moldura vazada (`.op-aide`). Onde o jogo
  não suaviza bordas, só o rosto passa por um quadro suavizado (`crisp`).
- `GameRuntime`: `loadAide` (só na abertura; se falhar, ou se faltarem 8 s depois de todo o resto pronto, a cena segue sem eles), `openingFilm` (tomadas `greet`, `alarm` e `post`), `aideSay`, `aideFrame`.
- Fala nova: gravação em `abertura-vozes.py`, sons (`SAY`) e letras (`TEXT`) em `labios.py`, atuação em `SCORES`.

Testes: `src/test/ajudante.test.ts`.
