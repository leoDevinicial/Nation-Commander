# Infantaria da Grande Guerra (23/12)

Tropas a pé do modo Grande Guerra, pela imagem de exemplo do responsável (soldado de 1914 e soldado de 1939). Tudo em
`src/game/render/models/epochSoldier.ts`; os kits de `soldiers.ts` chamam `epochKit` quando há farda da época.

## 1. O que muda e o que não muda
- **Não muda:** esqueleto, marcha, mira, coice, queda e regras. O jogo normal e o Deserto ficam iguais (mesmas chaves de modelo).
- **Muda:** farda lisa facetada (sem camuflagem), gola de lapela, correame em Y, cartucheiras, bornal, cantil, luvas escuras.
- **1914:** mochila de couro com manta, perneira enrolada ou bota; capote em França, Bélgica, Romênia, Sérvia e Rússia (a aba
  é presa à coxa, abre na frente e acompanha o passo).
- **1939:** cartucheiras triplas, marmita, rolo no cinto e estojo da máscara. **Só aparece com a virada de era**; armamento
  e detalhes de cada país ainda serão escolhidos pelo responsável.
- **Nenhum símbolo** (os emblemas dos capacetes da imagem saíram). Sem olhos, boca ou pele: placa lisa na máscara.
- Cor da nação: faixa do capacete, braçadeiras nos dois braços e rolo da mochila, para ler de cima.
- O espião segue de sobretudo e chapéu.

## 2. Países
`EPOCH_UNIFORMS[1 | 2]`: capacete, cor da farda e opções (capote, bota, correame). Cores de tom aproximado, não medidas.

| Capacete em 1914 | Países |
|---|---|
| Aço com crista | França, Itália, Bélgica, Romênia, Grécia, Sérvia |
| Aço com saia | Alemanha, Áustria-Hungria, Bulgária |
| Prato de aba larga | Reino Unido, Estados Unidos, Canadá, Portugal |
| Gorro de pelo | Rússia, Finlândia |
| Turbante de pano armado | Otomano |
| Feltro de aba dobrada | Austrália |
| Gorro de quatro pontas | Polônia |
| Quepe | Japão, Brasil, China, Sião, Espanha (cáqui de 1914; o capacete de aço só veio depois da guerra) |
| Gorro de feltro claro | Albânia (escolha provisória) |

A farda segue o **dono** da tropa: `setEpochArmies` recebe os países por vaga no começo da partida e a chave do modelo ganha
`~w1-FRA`. Vale para tropa, recrutas do quartel, guarnição do obuseiro, miniaturas e ícone da placa.

## 3. Armas e tiro
- `boltRifle`: em 1914 o fuzil curto britânico escolhido; em 1939 uma versão provisória com a ponta do cano à mostra. Com
  luneta, é a arma provisória do atirador em 1939.
- `mannlicherRifle`: Mannlicher M1895 com luneta do atirador de 1914, pelas duas fotos enviadas pelo responsável.
- `antiTankRifle`: fuzil antitanque Godsal pela foto enviada pelo responsável (cano comprido e nu, punho reto de madeira, boca em
  corneta com dois discos, sem bipé), no lugar do foguete. Em 1939 ainda é o mesmo, até a escolha da arma da Segunda. O dano chega na velocidade da bala
  (`shotImpacts(..., epoch)`); o valor do dano não mudou.
- Um tiro por soldado, sem rajada; o `heavy_rifle` é a gravação do Godsal enviada pelo responsável; o `bolt_rifle` reaproveita uma que já existia.
- Engenheiro: vara de sondagem no lugar do detector, pá e picareta nas costas.

Orçamento: até 6.300 triângulos por esquadra. Teste em `src/test/soldadosEpoca.test.ts`.
