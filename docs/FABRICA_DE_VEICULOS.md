# Fábrica de veículos: modelo novo e saída pelo portão (14/12, 1.8.25)

> A seção "Refeita pela imagem de referência" no fim substitui a descrição do modelo logo abaixo.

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


## Refeita pela imagem de referência (14/12, mesma versão)

O responsável mandou uma imagem de como quer a fábrica, e o modelo foi refeito por ela (`buildFactory`):
- Bloco único de concreto escuro (`FACTORY_BAY`: x de −1,85 a 1,6, z ±1,65, paredes até 3,25) sobre laje de borda
  chanfrada; pilastras com capitel na frente e nos lados; faixa da nação no alto das paredes; platibanda.
- Telhado com três dentes de serra grandes (`FACTORY_TEETH`: sobem da esquerda, face íngreme clara à direita) com um
  respiro redondo deitado em cada metade; faixa plana no fundo para o equipamento; chaminé de canto com faixa.
- Portão à esquerda (1,95 × 2,72; passa até o mastro do Phalanx), com pórtico amarelo (colunas
  com placa de base e viga sob a platibanda), faixa, marquise escura e luminárias; interior claro com piso de
  concreto, luzes e treliça. Escritório à direita: janelas azuis com moldura, a estreita do canto e a porta de pessoal.
  Lateral direita com tubulação, quadros e caixas de máquinas.
- **Portão de enrolar animado** (`BuildingModel.shutter`, `BuildingVisual.setProducing/openShutter`): fecha enquanto a
  fila da fábrica tem algo; no `unit_produced` sobe (~0,8 s), o veículo espera ele abrir (`rollOut(..., wait)`) e sai;
  depois de ~4 s desce de novo se ainda houver produção. Parada, a fábrica fica de portão aberto, como na imagem.
  O veículo nasce com a frente logo atrás do portão fechado (escondido dentro do bloco).
- Módulos de melhoria refeitos para o telhado novo (exaustores, ar-condicionado e radar na faixa do fundo, painéis
  solares deitados nos dentes, talha no pórtico, letreiro no escritório, mastro de luz no lado esquerdo).
- Altura sólida para o drone (`BUILDING_SOLID_HEIGHT.factory`) passou de 2,8 para 3,85, acompanhando o modelo.

- Ajuste: o veículo anda sobre a laje da fábrica (`FACTORY_SLAB_TOP`, somado no chão de `GameRuntime.vehicleGround` dentro de `FACTORY_SLAB_HALF`), sem afundar no concreto.

## 3×3 (15/12, 1.8.27)
A pedido do responsável, a fábrica passou de 2×2 para 3×3 células (`BUILDINGS.factory.size = 3`, regra: ocupa mais
terreno). O bloco vai de x −2,85 a 2,6 e de z −2,85 a 1,35 (`FACTORY_BAY.cz`, `depth`), com quatro dentes de serra
(`FACTORY_TEETH.n`, centro em z −0,75) e um pátio de 1,6 na frente do portão (faixas de rolagem em `factoryDetail`). Os
módulos de melhoria seguem as constantes `FAC_*`. Correção junto: as variantes de nível (`buildingModel` com módulos)
perdiam o `shutter`.
