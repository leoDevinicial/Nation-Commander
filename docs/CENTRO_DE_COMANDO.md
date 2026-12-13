# Centro de Comando: novo modelo e +350 de vida (14/12)

Pedido: aperfeiçoar o desenho do Centro de Comando (QG) em todas as eras e aumentar a vida em +350.

## Vida
`BUILDINGS.hq.maxHp`: 1500 → **1850** (`shared/sim/config.ts`). A regra de capital ocupada (`CAPITAL`) não mudou:
o QG continua só caindo com infantaria inimiga perto.

## Modelo (`src/game/render/models/hq.ts`)
Desenhado por arquitetura e hierarquia, não por peças soltas:

1. **Silhueta:** pódio chanfrado (`HQ_PODIUM`), duas alas baixas assimétricas, bloco central de três andares, torre de
   comando com sala de operações envidraçada (tronco de pirâmide inclinado para fora, com montantes e viseira) e o
   mastro treliçado de comunicações como ponto mais alto.
2. **Estrutura:** bases inclinadas contra explosão (oliva nas alas), cornija e platibanda em cada bloco, manta escura no
   telhado (contraste visto de cima), pilastras na fachada central, faixas de janela recuadas com peitoril, verga e aletas.
3. **Comando:** pórtico blindado (muros em cunha, marquise com faixa da nação, portas oliva, luzes sob a marquise,
   balizadores), brasão da nação na fachada.
4. **Comunicações:** mastro de três pernas com plataforma, tambores de micro-ondas e farol vermelho; prato giratório
   numa base própria na ala direita; antenas de chicote ligadas por fio na ala esquerda.
5. **Detalhes:** casa de máquinas oliva com venezianas, casa de escada, heliponto com luzes de borda, posto de tiro,
   barreiras New Jersey, postes de luz, bandeiras, tubos de descida.

Paleta contida: concreto (três tons), oliva, cinza escuro, metal; a cor da nação só em faixas, brasão e bandeiras.
Superfícies `concrete` e `painted` no `SURFACE` (`soldierPrims.ts`) dão rugosidade diferente via `withSurf`, agora
também em `bodyMaterial`/`eraBodyMaterial`; `finishPart` escurece as faces de baixo (oclusão).

### Âncoras (`HQ_ANCHORS`)
As peças de era (`eraProps.ts`) e os módulos de melhoria (`upgradeModules.ts`) usam pontos desenhados, não a
amostragem do telhado: radar (era 2), mesas solares e antenas setoriais no mastro (era 3), faixas de LED (era 4).
Módulos antigos desenhados no chão (y 0,16) entram pelo `onPodium`, que os sobe para o pódio.

### Melhorias (níveis 2–10)
Holofotes (2), antena log-periódica (3), anexo do gerador (4), segundo convés de comando (5), especialização no 6
(administração: faixas e bandeiras; logística: contêineres; fortificado: venezianas oliva, sacos de areia e barreiras),
cruzeta com dipolos no mastro (7), cerca e biruta do heliponto (8), radome na torre (9), faixa na viseira e torres de
holofote (10).

### Orçamento
Detalhe padrão: 4,2 mil triângulos no nível 1 (base + prato), até 6,1 mil no nível 10 com especialização.

## Correção junto
`mergeLayer` (`buildingModels.ts`) completa com zero os atributos que só um lado tem (a base tem `aSurf`, os módulos
não); sem isso, fundir os módulos de melhoria falhava.

## Teste
`src/test/hq.test.ts`: vida 1850, todos os níveis e especializações montam dentro do orçamento com `aSurf`, âncoras
sobre o telhado e dentro do terreno, peças de era nas quatro eras.
