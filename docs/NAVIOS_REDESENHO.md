# Reforma naval: modelos e movimento (14/12)

Só visual: nenhuma regra, alcance, velocidade ou tamanho de colisão mudou.

## 1. Diagnóstico (auditoria)

- **Cascos de caixa.** Todos saíam do mesmo polígono em planta extrudado na vertical (`plan()` + `side()`). O costado
  era reto, a proa tinha o mesmo chanfro em todos os navios e a popa era chata. Não havia alargamento, tosamento
  (só um degrau no castelo), bojo nem forma de fundo. Na lateral, todos tinham o mesmo perfil.
- **Porta-aviões pequeno.** Tinha 7,2 de comprimento, contra 4,8 da fragata, e o convés tinha o mesmo tom do casco. A
  pista angulada lia mal e uma caixa de rede saía da popa.
- **Fragatas parecidas.** As das eras 2 e 4 eram pilhas de blocos quase iguais.
- **Submarinos genéricos.** Eram um cilindro com duas esferas e uma vela de caixa.
- **Material único por navio.** Não havia separação entre tinta, convés, metal e borracha.
- **Movimento.** O rumo trocava de uma vez para o rumo da simulação, sem inércia na guinada. A flutuação só mudava
  com o comprimento do casco, a descida do submarino era linear e não havia luz de navegação à noite.

## 2. Casco em seções (`render/models/navalKit.ts`)

`shipHull(b, lines, paint)` monta o casco a partir de linhas (`Lines`). Em cada estação do comprimento há uma meia
seção de 8 pontos: quilha, fundo, bojo, costado submerso, linha d'água, faixa da linha d'água, costado e borda do convés.

| Linha | O que faz |
| --- | --- |
| `bow`, `bowFull` | trecho em que a proa afina e o cheio da linha d'água (1,6 fina, 3 cheia) |
| `flare` | o convés fica mais cheio que a linha d'água na proa (alargamento) |
| `rake` | avanço da roda de proa no convés; negativo = proa invertida (fragata da era 4) |
| `sheerFwd`, `sheerAft` | tosamento (o convés sobe na proa e na popa) |
| `stern`, `transom`, `sternRake` | popa de painel (1) ou redonda (0,4), com balanço |
| `flat` | fundo chato (cargueiro, porta-aviões) ou em V (traineira) |
| `knuckle`, `tumble` | quina furtiva (eras 2 e 3, L402) e costado que fecha para dentro (era 4) |

- **Sombreamento.** O costado é liso entre estações e entre faixas, com normais médias. A borda do convés, a roda de
  proa e a quina furtiva ficam de quina viva.
- **Detalhe.** As estações ficam mais densas nas pontas: 18 no detalhe padrão, 26 no Ultra e 34 no Ultra+.
- **Consultas de assentamento.** `deckY(x)`, `beam(x)` e `sideZ(x, y)` dizem onde a peça vai: guarda-corpos, vigias,
  âncoras e faixas acompanham o tosamento e o alargamento.
- **Faixas no casco.** `hullBand` cola faixas ao casco: faixa da nação, número de costado e aberturas do hangar.
- **Formas de revolução.** `hullLathe` e `smoothProfile` fazem os corpos de revolução (casco do submarino, bulbo de
  proa, botes). `frustum` faz os blocos de faces inclinadas.

## 3. Navios

| Navio | Silhueta |
| --- | --- |
| Pesqueiro | traineira de proa alta, amurada clara, timoneira à vante com janelas inclinadas, tangones abertos, pórtico de popa |
| Cargueiro | casco cheio de fundo chato, bulbo, popa redonda em balanço, superestrutura à ré, 6 baias com pontes de peação, 2 guindastes, bote de queda livre |
| L402 | borda livre alta com quina, bloco de faces inclinadas, mastro integrado, pórtico com lanchas, convoo e porta da doca |
| Fragata (era 1) | proa lançada e alargada, tosamento forte, degraus, chaminé, mastro treliçado, torre dupla |
| Fragata (eras 2–3) | quina furtiva, popa de painel, mastro fechado com antenas planas, botes em nichos |
| Fragata (era 4) | costado que fecha para dentro, proa invertida, superestrutura única, mastro-pirâmide com antenas nas 4 faces |
| Submarino | gota curta, vela em perfil de asa com lemes, leme em X, hélice carenado |
| Lançador | corpo longo paralelo, corcova com rampas e tampas, leme em cruz com placas, hélice de 7 pás |
| Porta-aviões | 7,6 de linha d'água e convés de 8,3 × 2,3, mais que 1,5× a fragata; flare forte até o convés de voo em balanço; pista angulada com marcas e cabos de parada; elevadores nas bordas; aberturas do hangar; ilha de 4 níveis; 8 caças (7 de asa dobrada) |

- **Material por superfície.** Superfícies novas em `SURFACE` (`soldierPrims.ts`): `hull`, `deck` e `antifoul`. O
  navio também usa as que já existiam: `metal` nas ferragens, `rubber` no revestimento anecoico, botes e boias, e
  `fabric` em lonas e redes. O material naval lê `aSurf` (`withSurf` em `materials.ts`, o mesmo do soldado). O
  costado escurece um pouco perto da linha d'água.
- **Orçamento.** No detalhe padrão: 1,5 mil (submarino) a 4,2 mil (porta-aviões). No Ultra+, até 8 mil (o porta-aviões).
- **Tampa do tubo do Lançador.** A posição saiu do código solto para `SSBN_FRONT_TUBE` (`naval.ts`); o teste confere
  que a tampa do `UnitVisual` fica sobre a corcova.

## 4. Movimento por classe (`water/ShipFloat.ts`, `UnitVisuals.ts`)

`SHIP_PROFILES` (`boat`, `ship`, `carrier`, `sub`; ver `shipClass(type)`):

| | barco | navio | porta-aviões | submarino |
| --- | --- | --- | --- | --- |
| mola (freq.) | 1,2 | 1 | 0,8 | 0,85 |
| amortecimento | 0,42 | 0,55 | 0,8 | 0,72 |
| sente a onda | 1,1 | 1 | 0,6 | 0,9 |
| proa sobe / aderna / caturra | 1,8 / 1,5 / 1,4 | 1 / 1 / 1 | 0,45 / 0,45 / 0,5 | 0,6 / 0,6 / 0,7 |
| balanço parado | 0,018 rad, 3,2 s | 0,008, 5,5 s | 0,003, 9 s | 0,004, 7 s |
| guinada (tempo) | 0,35 s | 0,7 s | 1,3 s | 0,95 s |

- **Guinada com inércia.** `UnitVisual.drawnFacing` é uma mola atrás do rumo da simulação, então o navio gira em arco.
  A flutuação, a esteira, a janela de água do submarino, a mira da torre, a boca do canhão e o torpedo usam esse rumo.
- **Mergulho em curva suave.** A fração da descida anda em linha e a cota segue um smoothstep. A proa embica pela
  velocidade da descida: para baixo no meio do mergulho e zero no começo e no fim.
- **Esteira.** Continua só andando e proporcional à velocidade; o perfil multiplica a espuma (porta-aviões 1,25,
  barco 0,85).
- **Luzes de navegação** (`navLights` no modelo). Acendem com `climateUniforms.uNight`: branca no tope do mastro,
  encarnada a bombordo, verde a boreste e branca na popa. São um núcleo com halo aditivo sem textura de arquivo. No
  submarino, só acendem na superfície.

## 5. Verificação

- **Testes.** `src/test/navios.test.ts` confere:
  - orçamento de triângulos;
  - superfícies gravadas;
  - linha d'água;
  - silhuetas sem proporções repetidas e porta-aviões como o maior;
  - proa lançada, proa invertida, tosamento e alargamento;
  - tampa do tubo do Lançador;
  - luzes de navegação;
  - perfis (o barco balança mais que o navio, e o navio mais que o porta-aviões);
  - mergulho suave;
  - guinada com inércia.
- **Testes antigos de água.** Os de `src/test/agua.test.ts` seguem valendo.
- **Revisão em imagens.** Os navios foram renderizados de lado, em 3/4, de cima, de frente, pela popa e rente à água;
  também em frota, de dia, ao entardecer, à noite (luzes acesas) e com o submarino submerso, nos detalhes padrão e Ultra+.
