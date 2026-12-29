# "A Próxima Ordem": o filme

Curta de 4 a 5 minutos sobre o mundo do Nations Commander, **sem nenhuma cena do jogo**. Pedido e roteiro aprovados em 29/12/2026. Feito em Blender
(Cycles), com as pessoas da abertura (`docs/AJUDANTE_DE_ORDENS.md`) refeitas em qualidade de cinema. Nada do filme entra em `public/` nem no pacote do jogo.

## Regras
- Tom sério, câmera quase parada, tomadas longas, luz só do que existe na cena, sem música até a cena 6. A guerra se ouve, nunca se vê.
- Diálogo de gente: ninguém explica o que sente nem fala em frase de efeito.
- **Henderson é o Comandante** no filme (no jogo segue General, e "Comandante" é quem joga). Sério, rabugento, ácido. O humor é dele, raro e no tempo certo:
  só o rapaz da fila e o "É o registro". Ele nunca percebe que foi engraçado, e na cena 5 não há piada.
- Alejandro Alarcón, 45, veterano chamado de volta, manca. Amanda Winston, a mulher dele. O medalhão abre e fecha, e dentro está a foto que ela detesta.
- Vozes sem nenhum tratamento de altura, timbre ou andamento. A da Amanda ainda não existe.
- Gente inventada, sem semelhança com pessoa real; nenhum símbolo em farda. Todo mundo sempre vestido: abaixo da gola a pele nem é montada.
- O rapaz da cena 2 é visto de costas.

## Roteiro
**1. Cozinha, antes do amanhecer.** Uma lâmpada; a torneira pinga. Alarcón, de farda, toma café em pé.
> AMANDA: Ficou fraco. Acabou o pó. · ALARCÓN: Tá bom. · AMANDA: Não tá.
> ALARCÓN: Se a torneira piorar, é só a borracha. Tem outra na gaveta. · AMANDA: Você já falou. · ALARCÓN: Falei? · AMANDA: Ontem. Duas vezes.

Ela põe o medalhão na mesa. Ele abre e demora na foto.
> ALARCÓN: Você detesta essa foto. · AMANDA: Detesto. *(ele espera o resto)* · AMANDA: Vai perder o trem.

A porta fecha. Ela fica sentada. A torneira pinga.

**2. QG, manhã.** Fila de rapazes; Henderson preenche ficha.
> HENDERSON: Idade. · RAPAZ: Dezoito, senhor. · HENDERSON: Desde quando? · RAPAZ: Desde... hoje, senhor. · HENDERSON: Parabéns. Vai comemorar em casa. Próximo. *(rasga a ficha)*
> HENDERSON *(sem levantar os olhos)*: Alejandro Alarcón. Já serviu? · ALARCÓN: Já, senhor. · Com quem? · Com o senhor. · Foi muita gente. · Foi.
> HENDERSON: Avisar quem, se for preciso? · ALARCÓN *(pausa)*: Amanda Winston. · Com W? · Com W. · HENDERSON: Isso brilha. Por dentro da farda.

Alarcón sai mancando. Henderson olha a perna.
> HENDERSON: Alarcón. Você é o da mula. · ALARCÓN: Sou. · HENDERSON: Eu mandei deixar aquela mula. · ALARCÓN: Mandou. *(silêncio)* · HENDERSON: E ela? · ALARCÓN: Viveu mais onze anos. · HENDERSON: Próximo.

**3. Sala de rádio.**
> WÙFĒI: Fala alguma coisa. · ALARCÓN: O quê? · WÙFĒI: Qualquer coisa. É só pra regular. · ALARCÓN: A torneira lá de casa tá pingando. · WÙFĒI: De novo, mais longe. *(repete)* · WÙFĒI: Pegou bem. *(vira-se)* É a borracha, isso.

Silêncio. Henderson na porta.
> HENDERSON: É o registro.

E vai embora.

**4. Linha de frente, noite, chuva.**
> WÙFĒI *(rádio)*: Alarcón. O pessoal da ponte parou de responder. · ALARCÓN: Faz tempo? · WÙFĒI: Vinte minutos. Deve ser a chuva. · ALARCÓN: Deve. *(abre o medalhão, limpa a água da foto com o polegar)* Vou lá ver. · WÙFĒI: Ninguém mandou ir. *(o medalhão fecha)* · WÙFĒI: Alarcón?

**5. Abrigo de comando.** Henderson com o mapa; Wùfēi entra.
> WÙFĒI: O Alarcón foi até a ponte. · HENDERSON: Quem mandou? · WÙFĒI: Ninguém, senhor. · HENDERSON: Sozinho? · WÙFĒI: Sozinho. *(pausa)*
> HENDERSON: Esse homem voltou por uma mula. · WÙFĒI: Senhor? *(ele não explica)* · WÙFĒI: Chamo de volta? Ou mando gente atrás? *(a lâmpada balança, Henderson tira os óculos)* · WÙFĒI: Comandante?

Ele puxa o ar para responder. Corta.

**6. Cozinha.** A borracha nova em cima da mesa; ela não trocou. A torneira pinga. Preto. NATIONS COMMANDER.

## Como é feito (`scripts/filme/`)
- `elenco.py`: quem só existe no filme. `pessoa.py`: monta a pessoa (pele em folha pintada, olho com córnea, cabelo e penugem fio a fio, água de chuva). `dentes.py`: dente por dente.
- `roupa.py`: pano simulado. `cozinha.py`: o cenário das cenas 1 e 6. `medalhao.py`, `mesa.py`: o medalhão (dobradiça de verdade, `abre` em graus) e o tampo.
- `provas.py`: as imagens de aparência. Primeiro `monta-amanda` e `monta-foto`, depois `cozinha`, `perto`, `foto`, `aberto`, `fechado`.
- Unidades: gente e cozinha em 10 cm, medalhão em 1 cm; o diafragma da câmera se divide pela mesma escala. O foco vai no olho (ponto `(.05, -.12, 0)`), nunca na ponta do nariz.
- Dados: malha CC0 em `ANNY` e `bpy` 4.5, como nos rostos da abertura.

## Andamento
- 29/12: aparência da Amanda e do medalhão prontas para aprovação. **Nada animado antes do sim do responsável.**
- Falta: mãos, Alarcón, Henderson e Wùfēi nesta qualidade, QG, sala de rádio, linha de frente, abrigo, voz da Amanda, sons, montagem.
