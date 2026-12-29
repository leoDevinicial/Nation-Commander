# Rostos da abertura (29/12/2026, 3.10.0)

Três pessoas falam na abertura jogável (`docs/ABERTURA_JOGAVEL.md`): em tela cheia na cena e num retrato ao lado do cartão durante as ordens.
**É a única exceção à regra "soldados sem rosto"**, autorizada pelo responsável em 29/12 para cenas de perto. As tropas do mapa seguem sem olho, boca nem pele.

| Quem | Onde | Marca | Jeito de falar |
| --- | --- | --- | --- |
| General Henderson, 61 | sala do estado-maior, abajur e mapa | nariz longo, bigode grisalho, pálpebra pesada | firme, sem pressa, mexe pouco o rosto, uma sobrancelha só |
| Cabo Lin, 23 | abrigo do rádio, uma lâmpada nua | sardas, franja curta, fones de campanha | leve e rápido; a testa entrega a tensão, pisca muito |
| Sargento Moreno, 43 | linha de frente, fim da tarde | cicatriz na sobrancelha, nariz quebrado, barba por fazer, capacete | de rádio de tropa, pelo canto da boca, queixo para a frente |

Nos arquivos e no código o General Henderson segue com o id `vidal` (o nome mudou em 29/12, a pedido do responsável).

Gente inventada, sem relação com pessoa real. Nenhum símbolo na farda nem no capacete; a cor da nação fica só na alça do ombro. O gênero de Cabo Lin não é dito no jogo.

## Direção de arte

Duas versões foram recusadas em 29/12: a facetada caía no vale da estranheza; a de planos grandes ficou "triangular", "plastificada" e genérica. O pedido do responsável:
natural, puxado para o realismo, cada um com a sua marca, seriedade de Grande Guerra. A regra que ficou:

- **Forma de gente:** proporções humanas de uma malha anatômica, sem queixo pontudo, mandíbula angulosa nem maçã saliente. Lados sempre desiguais (`asym/*` e os pares em `pessoas.py`).
- **Pele com história:** poros, rugas que aprofundam quando o rosto se dobra, manchas, sarda, olheira, sujeira. Nunca lisa e brilhante.
- **Fio a fio:** cabelo, sobrancelha, cílio, bigode e barba são fios presos à pele.
- **Atuação contida:** ninguém arregala os olhos nem sorri aberto. O General Henderson aprova com um canto da boca.
- **Lugar sério:** luz de uma fonte só, cores baixas, fundo desfocado.

## De onde vem

`scripts/rostos/` gera `public/rostos/` (1,9 MB ao todo, baixados só na abertura). Nada disso roda no jogo:

| Script | Faz |
| --- | --- |
| `malha.py` | lê a malha e as formas de partida (CC0) |
| `pessoas.py` | **quem é cada um**: idade, formas do rosto, pele, olhos, cores dos fios |
| `pele.py`, `pelos.py` | pintura e relevo da pele; fios |
| `exportar.py [quem] [px]` | `cabeca.bin` (o que é comum) e `<quem>.bin`, `-cor.webp`, `-relevo.webp` |
| `fardas.py <quem>` | farda com o pano simulado no Blender, fones, capacete: `<quem>-farda.bin` |
| `cenarios.py <quem>` | o lugar, renderizado e desfocado: `<quem>-lugar.webp` |

Pedem Python com `bpy` 4.5, scipy, Pillow e a pasta de dados do pacote `anny` em `ANNY`. **Crédito (CC0):** malha e formas do MakeHuman e do MPFB2, reunidas no `anny` (Naver Labs);
as 52 expressões são as "Face Units" de Mika Suominen. As peles do MakeHuman 1.1.1 são AGPL e não foram usadas.

Os `.bin` são gravados em gzip e abertos no navegador (`DecompressionStream`).

## Voz

`scripts/abertura-vozes.py` faz `public/narration/<língua>/abertura-<fala>.mp3` recortando gravações limpas que o jogo já tinha, uma voz real por pessoa: Henderson tem gravação própria em
português (`henderson-pt.mp3`, ElevenLabs v4, voz "Sergio", idosa e grave) e em inglês (`henderson-en.mp3`, voz "Victor"; es e fr ainda são o narrador do tutorial e falta gravar, já com "nação" no lugar de "país"); o tempo de cada palavra
veio com a gravação (`henderson-<língua>.palavras.json` → `scripts/abertura-palavras.json`) e a boca se guia por ele; Lin, a voz do rádio de 1914 antes do efeito; Moreno, a voz militar do rádio das tropas ("Jerry B."), também antes do efeito (não existe em francês: lá é a de Lin).

**Nunca mudar altura, garganta ou ritmo da voz.** A primeira versão engrossava e afinava as gravações e soava como testemunha com a voz disfarçada no jornal: recusada pelo
responsável em 29/12. Só entram recorte, volume e um pouco do lugar. **Sotaque de verdade pede gravação nova.** O francês não tem o capítulo 5: nele, a primeira ordem é do sargento.

## Boca

`scripts/labios.py` acha quando sai cada som em cada gravação e escreve `lips.ts`. Dois métodos se corrigem: o retrato acústico de cada som e a mesma frase dita pelo espeak-ng,
casada quadro a quadro com a gravação. Trocar uma voz pede rodar de novo e conferir `WELCOME`, `WAR` e `READY` em `openingVoice.ts`.

- A boca é função direta do segundo da voz (`mouthAt`), lido do relógio do áudio (`audio.speaking()`). Nenhum filtro no meio, então ela não atrasa.
- Cada som só exige o que é dele: M, P e B colam os lábios; F e V põem o dente no lábio; o resto vem dos vizinhos.
- Com o som travado pelo navegador, a fala corre pelo relógio, junto com a legenda.

## No código (`src/game/render/aide/`)

- `acting.ts`: `SCORES` diz quem fala cada linha, com que cara em cada trecho. `express.ts`: `MANNERS` é o jeito de cada um; `weigh` traduz boca e expressão para os 52 músculos.
- `Person.ts` monta a pessoa (`head.ts` alisa a malha a cada quadro, ~2 ms; `skin.ts` pele, olho e dentes; `hair.ts`; `gear.ts`). `AideStage.ts` põe em cena: lugar, luz, câmera, retrato.
- Mesmo renderizador do jogo. Em tela cheia ocupa o lugar do quadro do mapa; o retrato entra num retângulo por cima do quadro pronto, sob uma moldura vazada (`.op-aide`). Onde o jogo
  não suaviza bordas, só o rosto passa por um quadro suavizado (`crisp`).
- `GameRuntime`: `loadAide` (só na abertura; se falhar, ou se faltarem 8 s depois de todo o resto pronto, a cena segue sem eles), `openingFilm` (tomadas `greet`, `alarm` e `post`), `aideSay`, `aideFrame`.
- Fala nova: gravação em `abertura-vozes.py`, sons (`SAY`) e letras (`TEXT`) em `labios.py`, atuação em `SCORES`.

Testes: `src/test/ajudante.test.ts`.
