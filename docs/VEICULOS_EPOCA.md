# Veículos da Grande Guerra (23/12)

Modelos por código, no mesmo kit dos veículos de hoje (`render/models/vehicleKit.ts`). Um veículo por tipo e por guerra, **igual
para todos os países**: só a cor da nação muda. Nunca insígnia, número ou símbolo. O jogo normal não muda.

O modelo segue o dono da tropa: em `unitModels.ts`, `EPOCH_VEHICLES[tipo][guerra]`; a chave ganha `~w1` ou `~w2`. Tipo sem
versão da época usa o de hoje.

## 1. Tanque de 1914: Renault FT-17 (`render/models/epochTank.ts`)
Feito pela imagem do responsável pelo projeto.
- Silhueta: tensora enorme na frente, motriz pequena atrás, casco estreito, torre cônica com moldura quadrada, canhão curto com o
  cilindro do recuo e cúpula em cogumelo.
- Portas do motorista e da torre abertas, como na imagem. Viga lateral rebitada, trilho de cima com mola, nove rodinhas por lado.
- Sem a cauda de trincheira do carro real: não está na imagem de referência e saiu por decisão do responsável.
- Escala dos soldados (1 m ≈ 0,61, reduzida em 8%): cerca de 2 de comprimento e 1,3 de altura.
- Cor da nação: anel no teto da torre, faixa no capô e um painel na viga de cada lado.
- Pintura: areia com ondas verde-acinzentadas e um pouco de marrom. É um segundo desenho dentro de `withCamo`, ligado por
  `aCamo` ≥ 1,5; a estampa dos veículos de hoje continua a mesma.

### Esteira que circula (`render/models/trackLoop.ts`)
Nos tanques de hoje a saia esconde a esteira. Aqui ela fica à vista, então cada placa anda pela volta inteira e dobra nas rodas
(`UnitMotion.treads.loop`, uma malha instanciada por lado). As placas de baixo ficam paradas no chão enquanto o carro avança.

### Movimento, tiro e som
- Classe `light_tank`: quase sem suspensão, cabeceia e treme mais. A velocidade na partida é a mesma do tanque.
- Disparo `light_gun`: clarão e recuo menores; a granada chega no mesmo tempo da simulação (`SHOT_SPEED.apfsds`). Dano igual.
- Som `light_gun`: gravação do canhão do tanque, mais aguda e mais fraca. Sem a voz da tripulação no rádio.
- Pacotes de modernização não aparecem no modelo (rádio digital e mira térmica não cabem em 1917).

Orçamento: 6,4 mil triângulos no padrão, pouco acima da meta de 6 mil: a esteira inteira à vista custa 1,7 mil. Teste em
`src/test/tanqueEpoca.test.ts`.

## 2. Blindado de 1914: Delaunay-Belleville (`render/models/epochArmoredCar.ts`)
Feito pelas duas vistas (lateral e frente) do responsável pelo projeto.
- Silhueta: capô comprido entre para-lamas em arco, cabine alta com a rampa do para-brisa e costas redondas, torre em tambor,
  caçamba baixa atrás (com caixas e lona) e quatro rodas grandes de raios, vazadas de verdade.
- O letreiro "R.N.A.S" da referência **não entrou** (nada de letra ou insígnia): no lugar, uma faixa lisa com a cor da nação. Também
  no teto da torre (o que se lê na câmera do jogo) e atravessada no capô.
- Pintura: a mesma de 1917, com mais verde (`finish1917(l, green)`; a parte decimal do `aCamo` ≥ 2 baixa o corte no shader).
- Classe `armored_car`: chassi de automóvel, mola mole, rola na curva; só o eixo da frente esterça.
- Arma: metralhadora pesada com camisa de água, em rajada. As três rajadas, o dano e a velocidade do blindado são os mesmos.
- Som `vickers`: gravação de metralhadora em rajada compassada de nove tiros.
- Teste em `src/test/blindadoEpoca.test.ts` (limite de 6,5 mil triângulos).

Paleta, rebites e pintura comuns aos veículos de 1914 em `render/models/epochVehicleKit.ts`: o próximo veículo parte dali.

## 3. Falta
Obuseiro BL de 9,2 polegadas, antiaérea Krupp-Daimler e as versões de 1939.
