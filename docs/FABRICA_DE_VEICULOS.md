# Fábrica de veículos: modelo novo e saída pelo portão (14/12, 1.8.25)

Pedido do jogador: os veículos apareciam prontos ao lado da fábrica, e o modelo tinha miniaturas de tanque e blindado
no pátio, em escala de brinquedo perto dos veículos de verdade (um carro de combate tem ~2,6–3,2 de comprimento,
~1,9 de largura e até 2,6 de altura; as paredes da fábrica antiga tinham 1,6).

## Modelo (`buildFactory` em `render/models/buildingModels.ts`)
- **Nave de montagem** à esquerda (`FACTORY_BAY`: x de −1,75 a 0,55, paredes até 2,75, teto plano com platibanda),
  com o **portão** de 1,98 × 2,5 (cabe o maior veículo, inclusive o mastro do Phalanx). O vão tem fundo escuro
  (`back` = 0,45), paredes e teto internos, luz da linha de montagem e a viga da ponte rolante; portão de enrolar
  recolhido em cima, batentes zebrados, balizadores e a pista de saída pintada no pátio. Faixa da nação na platibanda.
- **Anexo** baixo à direita, com telhado em dente de serra, escritório, porta de pessoal e as chaminés atrás.
- Sem miniaturas. Os módulos de melhoria foram ajustados à nave (`FACTORY_NAVE_TOP`, `factoryRoof` em
  `upgradeModules.ts`): exaustores, solar e ar-condicionado sobem para o teto dela; o pórtico do nível 5 ficou alto o
  bastante para o veículo passar por baixo; o letreiro do nível 10 foi para o anexo; a especialização "avançada"
  troca o blindado de brinquedo por uma rampa de ensaio.

## Saída (`GameRuntime.rollOutOfFactory`, `VehicleMotion.rollOut`)
- No evento `unit_produced` de uma tropa da fábrica, o veículo começa parado lá dentro, com a frente no fundo do vão
  (o resto do casco fica dentro da nave, escondido), e sai dirigindo: linha reta pelo portão até 1,5 além da laje e,
  se o lugar dele na simulação fica do lado ou atrás do prédio, um ponto ao lado da quina antes de ir até ele.
- Durante a manobra não há teto de folga em relação à simulação; ao terminar, a folga só encolhe (o motorista de
  `docs/VEICULOS_ANIMACAO.md` segue dali). Sem o "crescer" da entrada em cena. Velocidade da manobra: metade da
  velocidade da tropa, entre 1,4 e 2,6 unidades/s.
- Só visual: a simulação continua pondo a tropa no anel em volta da fábrica (`spawnUnitNear`), no mesmo tick.

Teste: "saída da fábrica" em `src/test/veiculos.test.ts` (reto no portão, não atravessa o anexo, chega no lugar).
