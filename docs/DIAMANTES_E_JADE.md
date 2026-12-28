# Diamantes e jade: recursos de luxo (2.5.0)

> **Mudou na 3.6.0** (`docs/PETROLEO_NO_MAR_E_ENERGIA.md`, seção 1): as minas rendem todo dia mais que um poço de petróleo, mesmo sem vender e com o
> cofre cheio, as reservas cresceram e quem destrói uma mina leva metade das pedras. Os preços do país, a operação, as reservas e a regra
> "só dá lucro vendido" das seções 2 e 5 abaixo são os da 2.5.0.

Ideia e documento de **CommanderChad** ("Luxury Resources System — Diamonds & Jade"). O pedido: dois bens de luxo com
identidades econômicas diferentes, ligados à extração, ao armazenamento, ao comércio e à aprovação, sem riqueza
automática, sem sistema paralelo, compatíveis com o KGPS/KAICS e com os salvamentos antigos.

## 1. Como foi encaixado (arquitetura)

Nada de sistema novo: as gemas são dois `ResourceType` a mais (`'diamond' | 'jade'`, `GemType`, `isGem` em
`shared/sim/config.ts`). Com isso, estoque, capacidade, coleta, eventos de armazém, snapshot, salvamento, caixa e
comércio funcionam pelos caminhos que já existiam.

| Peça | Onde | O que faz |
|---|---|---|
| Jazidas | `shared/sim/matchMap.ts` (`gemNodes`), `MapData.gemNodes`, `MatchStartInfo.gemNodes` | Lista à parte de `resourceNodes` (que segue só com petróleo). |
| Depósitos | `shared/sim/deposits.ts` (`Deposit.gem`, `GEM_DEPOSIT_AMOUNT`) | Depósitos finitos acrescentados **depois** dos de petróleo: os ids antigos não mudam e o `depositsRemaining` dos salvamentos antigos continua batendo. |
| Extração | `BUILDINGS.diamond_mine`, `BUILDINGS.jade_quarry`; `GatherDef.node` | O laço de coleta de sempre (trabalhadores, energia, armazém cheio, esgotamento). `chooseClaims` confere o tipo da jazida. |
| Obra | `shared/sim/placement.ts` (`PlacementWorld.gemNodes`, `anchorForCursor`) | Cada jazida só aceita a extração do seu tipo; o cursor encaixa na jazida certa. |
| Caixa | `shared/strategic/treasury.ts` (`TREASURY.price`, `idleOpShare`, `TreasuryInputs.operations`), `treasuryInputs` no `Room` | Produção paga pelo preço do país; linha de despesa "Operação das minas de gemas" (`BuildingDef.opUsd`). |
| Mercado mundial | `shared/sim/trade.ts` (`GEM_MARKET`, `gemCycle`, `TradeSystem.gemPressure`, `worldCap`) | Ciclo de preço determinístico pela semente do mapa e pressão de venda comum a todas as nações. |
| Aprovação | `TheaterStats.gems`, `NationalSimulation.updateMapApproval`, `MAP_APPROVAL` | Fatores contextuais (seção 4). |
| IA | `shared/sim/TacticalAI.ts` (`freeNode(type)`, `AI_GEM_LOT`, plano de obras) | Constrói e vende no momento bom (seção 5). |

O mercado interno (`market.ts`) não troca gemas (`MarketResource` exclui as duas): o Terminal Comercial as leva ao
comércio entre nações e ao mercado mundial.

## 2. Identidades

| | Diamante | Jade |
|---|---|---|
| Onde está | Chaminé de kimberlito na terra neutra **entre** as nações (disputada), uma por setor | Veio na encosta perto de cada nação (um por nação; a região Serrana ganha outro) |
| Reserva | 420 (finita) | 1.100 (finita) |
| Extração | Mina de Diamante, QG nível 2, tecla X | Pedreira de Jade, tecla V |
| Gente e máquina | 4 empregos, 6 de energia (para sem luz) | 10 empregos, 1 de energia (sem luz, desacelera) |
| Ritmo | 0,14/s | 0,32/s |
| Operação | US$ 30 mil/dia | US$ 6 mil/dia |
| Preço no país | US$ 80 mil (0,14 × 80 mil ≈ 11 mil/dia: **não paga a operação**) | US$ 18 mil (≈ 5,8 mil/dia: quase empata) |
| Referência mundial | US$ 450 mil | US$ 60 mil |
| Ciclo mundial | 540 dias, ±35% | 900 dias, ±8% |
| Profundidade | 90 unidades vendidas zeram o preço (linear, piso 40%) | 260 |
| Limite por dia | 12 por país | 30 por país |

Ter a jazida não é riqueza: a mina de diamante dá prejuízo se o país só guarda, e o armazém enche (cofre do QG 60,
mina 40). O lucro está em vender, no momento certo e em lotes pequenos. Mina parada (armazém cheio, sem gente, sem
luz) ainda paga 30% da operação (`TREASURY.idleOpShare`).

O jade é o oposto: renda estável, muitos empregos, estoque grande (Armazéns 300, pedreira 150).

## 3. Comércio

- **Mercado mundial:** compra 1,6× e venda 0,8× sobre a referência, como os outros recursos, vezes o ciclo do dia.
  Na venda, entra também a pressão: cada unidade vendida por **qualquer** nação soma à pressão, que perde 1,2% por
  dia (meia-vida perto de 1 min). Despejar 40 diamantes derruba o preço uns 44% para todos.
- O ciclo usa a semente do mapa (`gemCycle(r, dia, seed)`): igual para todos na partida, diferente entre partidas.
  O snapshot leva `trend` (subindo ou caindo) só para as gemas; o Terminal Comercial mostra a seta.
- Entre nações, anúncio, contrato e presente a aliado funcionam como para qualquer recurso (`TRADE_RESOURCES`).
- Salvamento: `TradeSave.gemPressure` é opcional (ausente nos salvamentos antigos = sem pressão).

## 4. Aprovação contextual

Só na nação do mapa (`updateMapApproval`), a partir de `TheaterStats.gems`:

- **Empregos nas pedreiras de jade:** +0,25 por trabalhador, até +3.
- **Diamante:** por mina produzindo (`status === 'ok'`):
  - Assistência ≥ 110%: "Renda do diamante distribuída às regiões", +1,5 por mina, até +3.
  - Assistência < 90%: "Concentração da renda do diamante", −2 por mina, até −4.
  - Entre 90% e 110%: nada.

Nada é automático: o mesmo diamante agrada ou divide conforme o orçamento.

## 5. IA

- Constrói a Pedreira de Jade depois do Centro de Pesquisa e a Mina de Diamante só com Terminal Comercial (sem vender,
  a mina só custa). Com 30 ou mais gemas e sem terminal, constrói um.
- No planejamento de comércio (a cada 10 s), vende ao mercado mundial em lotes de 8 diamantes ou 20 de jade quando a
  venda está acima de 105% (diamante) ou 95% (jade) da venda de referência, ou quando o armazém passa de 80%.
- Nunca compra gemas e não as põe nos anúncios genéricos.

## 6. Visual e interface

- Jazidas no chão (`TerrainFactory.gemOutcrop`): kimberlito azul-escuro com cascalho claro e brilhos azul-gelo; lajes
  cinza-esverdeadas com blocos de jade. Estacas de prospecção com bandeirola na cor da gema. Somem sob uma obra, como
  a poça de petróleo. Minimapa: quadrado azul-gelo ou verde-jade.
- Modelos (`render/models/gemMines.ts`): a cava em bancadas (perfil girado, normais por face), fundo de kimberlito,
  rampa com caminhão (`shuttle`), esteira com minério (`slide`), usina de triagem com telhado em serra e claraboias,
  chaminé do britador, cofre e cerca; a encosta cortada em degraus com o veio verde, blocos em paletes, oficina aberta
  e cábrea com o bloco balançando (`swing`). Faixa da nação na fachada e no beiral.
- Ícones `DiamondIcon` e `JadeIcon` (`Resources.tsx`), cores fixas em `RESOURCE_STYLE`. As gemas só aparecem na barra
  de recursos depois da primeira extração. O painel da mina mostra reserva restante, custo de operação e a regra da
  aprovação; o caixa mostra a linha de operação.

## 7. Testes e medições

- `server/gems.test.ts`: jazidas em todos os tipos de mapa, depósitos depois do petróleo, obra só na jazida certa,
  extração/armazém cheio/esgotamento, operação no caixa (inteira e parada), identidades opostas, ciclo, pressão e
  limite do mercado, aprovação contextual, IA vendendo só no preço bom e salvamento (novo e antigo).
- `scripts/sim-economia.ts`: as gemas ficam fora do critério "nenhum recurso abaixo de 40 por mais de 60% do tempo"
  (só existem para quem tem jazida e não são gastas na produção).
- O hash do `sim-escala` muda porque o gerador de mapa ganhou as jazidas (esperado).
