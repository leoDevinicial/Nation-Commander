# Petróleo no mar, gemas como renda e termelétrica a combustível (3.6.0, 28/12)

Pedido do responsável, em quatro itens: gemas que deem lucro mesmo sem vender, "igual o poço de petróleo só que mais", e virem alvo de
disputa; campos de petróleo no mar com plataforma; a usina a carvão virar termelétrica a combustível depois da pesquisa de refino; e menos
avisos de armazém cheio (este já saiu na 3.5.4: um a cada 3 minutos).

## 1. Gemas que rendem todo dia

- **Renda:** cada unidade extraída entra no caixa do dia pelo preço do país (`TREASURY.price`: diamante 680 mil, jade 230 mil). Já sem a
  operação: diamante perto de US$ 95 mil/dia, jade perto de US$ 70 mil/dia; um poço de petróleo rende uns US$ 55 mil/dia.
- **Cofre cheio não para a mina:** a extração segue e continua rendendo. O que está guardado ainda pode ser exportado no Terminal, como ganho a mais.
- **Reservas maiores:** `GEM_DEPOSIT_AMOUNT` (560 e 1.400). Partidas salvas guardam a reserva que já tinham.
- **Saque:** quem destrói uma mina leva metade das pedras guardadas pelo dono (`GEM_PLUNDER`, evento `plunder`, só para os dois lados). O que não
  cabe no cofre se perde. Demolir a própria mina não conta.

## 2. Campos de petróleo no mar

- **Onde:** `shared/sim/seaOil.ts` escolhe os campos (`MapData.seaNodes`) pela semente, na água e a distâncias parecidas de todos: Oceano Central,
  Arquipélago e Europa. Os outros mapas não têm mar que sirva. Os ids dos depósitos antigos não mudam.
- **Plataforma (`oil_platform`, `BuildingDef.offshore`):** pede a pesquisa Logística naval e um Porto pronto. Nas próprias águas, basta isso; fora delas,
  um navio do país a até 8 células (`OFFSHORE.rangeCells`). Nas águas de quem não está em guerra com você, não pode.
- **Rende 50% mais que um poço** (5,4/s), com gerador próprio (não entra na rede) e envio direto para qualquer Tanque de Petróleo do país. O campo
  acaba (24 mil).
- **Disputa:** navios, submarinos, aviões e mísseis a acertam; destruída, afunda sem deixar ruína e o campo fica livre.
- **Na tela:** mancha de óleo com boia (`render/SeaOilLayer.ts`, sobre a mesma onda da água), marca no minimapa, modelos em `models/offshore.ts`
  (aço nas eras normais, madeira na Grande Guerra) e explosão com coluna de água no lugar de poeira.

## 3. Termelétrica a combustível

- **Conversão:** nível 2 da Termelétrica a Carvão (`UPGRADES.coal_plant`), só com a pesquisa Refino de petróleo.
- **Números (`FUEL_PLANT`):** 60 de energia no lugar de 24; até 0,3 de Combustível por segundo, conforme a carga; US$ 9 mil de operação por dia e mais
  suprimento. Uma Refinaria trabalhando abastece duas usinas; veículos e navios usam o mesmo Combustível.
- **Sem Combustível** ela volta sozinha ao carvão e só religa com 12 guardados (`restart`), para a luz não piscar a cada unidade refinada.
- **A Refinaria recebe luz primeiro** quando o país tem uma usina convertida. Sem isso, um apagão pararia a Refinaria e levaria a usina junto.
- O cartão de apagão oferece a conversão quando a pesquisa está pronta.

## 4. IA

- Abre a primeira mina de gemas depois do Centro de Pesquisa e leva a fronteira com torres até uma jazida próxima.
- Com campos no mapa: pesquisa Logística naval cedo, ergue torres até a costa quando ela está longe, faz o Porto junto delas, manda um navio ao campo,
  ergue até 2 plataformas e usa navios de guerra contra as do inimigo (no Fácil, não ataca plataformas).
- Pesquisa o refino a partir da quinta pesquisa, ergue a Refinaria com um poço só se sobra petróleo e converte usinas quando falta luz. A espera pelo refino só vale fora
  da Grande Guerra, onde ela junta conhecimento para a aviação.

## 5. Medições

`sim-economia` nas sementes 1 a 7, 25 min, contra a 3.5.6: os mesmos dois critérios de ritmo que já falhavam continuam falhando (primeira pesquisa e
primeira ofensiva) e nenhum outro piorou; os de armazém cheio e de era 3 passaram a ser cumpridos nas sementes 5 a 7. Em partidas de 40 min, a IA tinha plataformas no
Oceano e no Arquipélago até os 20 min e, em três de quatro partidas, usinas convertidas até os 40.
Testes em `shared/test/petroleoNoMar.test.ts` e `server/gems.test.ts`.

Jogador simulado no Normal (`sim-jogador`, novato, sementes 5 e 6, 45 min): 1 de 4 caiu, contra 3 de 4 na 3.5.6. No Fácil (semente 5), os dois ficam vivos.

`sim-escala hash` novo: `50de3dcaf86cf98e 98201ec46ac18f59 dacef855fb35d121 73ccd863c754980c 6dc6e51c7d7fb1de` (as duas batalhas sem mapa de partida não mudaram).
