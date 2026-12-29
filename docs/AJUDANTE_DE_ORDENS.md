# Ajudante de ordens (29/12/2026, 3.10.0)

O rosto que fala na abertura jogável (`docs/ABERTURA_JOGAVEL.md`): recebe o comandante, reage ao clarão, avisa da guerra e dá as ordens num retrato ao lado do cartão.
**É a única exceção à regra "soldados sem rosto"**, autorizada pelo responsável em 29/12 para cenas de perto. As tropas do mapa seguem sem olho, boca nem pele.

## Direção de arte

A primeira amostra tinha 1.374 triângulos só na pele, íris com anéis, cílios e dentes contados: caía no vale da estranheza e foi recusada. A regra que ficou:

- **É desenho, não retrato.** Planos grandes de escultura (testa, órbita, malar, queixo), modelados à mão ponto por ponto em `face.ts`; ~300 triângulos no rosto, ~1.500 no
  busto inteiro com o cenário.
- **Um plano, uma cor, uma luz.** A luz é calculada por plano, não por triângulo: nada de mosaico. Paleta curta em `TONES` (`Bust.ts`).
- **Olho de duas formas** (branco apagado e íris escura) e um ponto de luz. Sem pupila, veia, cílio ou reflexo do cenário. Lábio quase da cor da pele. Dentes em faixa lisa.
- **Personagem, não modelo genérico:** veterano de têmpora grisalha, sobrancelhas em bloco, uma delas com a falha de uma cicatriz, boina caída para um lado e gola alta. Boina e
  ombreiras na cor da nação. Rosto inventado, sem relação com pessoa real; nenhum símbolo.
- **Fundo de cartaz** em cores chapadas: a alvorada sobre as serras e o mesmo horizonte em chamas.

## Boca

`scripts/labios.py` acha quando sai cada som em cada gravação (pt, en, es, fr) e escreve `lips.ts`. Dois métodos se corrigem: o retrato acústico de cada som e a mesma frase
dita pelo espeak-ng, que sabe a hora de cada som, casada quadro a quadro com a gravação. Trocar uma gravação ou um corte (`CUT`) pede rodar de novo.

- A boca é função direta do segundo da voz (`mouthAt`), lido do relógio do áudio (`audio.speaking()`, já sem o atraso da saída de som). Nenhum filtro no meio, então ela não atrasa.
- Cada som só exige o que é dele: M, P e B colam os lábios; F e V põem o dente no lábio; T, N e L sobem a língua; o resto vem dos vizinhos (num "tu", o T já sai de bico).
- A força da gravação manda na abertura. Com o som travado pelo navegador, a fala corre pelo relógio, junto com a legenda.

## Atuação

`SCORES` em `acting.ts`: cada fala tem uma pose por trecho entre pausas e uma que fica depois. A expressão chega um pouco antes da palavra; os olhos chegam antes da cabeça; um aceno
por trecho, na sílaba mais forte; pisca quando muda de ideia, nunca ao acaso no meio da palavra. Nada balança sem motivo. Com animações reduzidas não há susto nem tremor.

## No jogo

- Desenhado pelo mesmo renderizador (nenhum contexto a mais). Em tela cheia ocupa o lugar do quadro do mapa, que não é desenhado; o retrato entra num retângulo por cima do quadro
  pronto, sob uma moldura vazada (`.op-aide`), e só existe enquanto ele fala.
- `GameRuntime`: `loadAide` (só na abertura; carrega e aquece atrás da cobertura; se falhar, a cena segue sem ele), `openingFilm` (as tomadas `greet` e `alarm` trocam no mesmo quadro
  que a câmera), `aideSay`, `aideFrame`.
- Fala nova: texto em sons (`SAY`) e em letras (`TEXT`) no script, e a atuação em `SCORES`.

Testes: `src/test/ajudante.test.ts`.
