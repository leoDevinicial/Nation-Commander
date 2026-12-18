# Arquitetura evolutiva e personalização das construções (18/12, versão 2.3.0)

Sugestão da comunidade (SeaMan): casas modernas, fazendas sofisticadas, escolas avançadas e personalização. O objetivo
é que o mapa mostre o desenvolvimento de cada nação e de cada região. Este documento é a análise do que já existe e a
estratégia proposta; as fases 1 a 6 foram feitas no mesmo dia (seção 4, "Implementado").

## 1. O que já existe e pode ser reaproveitado

| Sistema | Onde | O que faz hoje | Papel no sistema novo |
|---|---|---|---|
| Nível de melhoria 1–10 e especialização | `shared/sim/upgrades.ts`, `Building.level/spec` | função: produção, vida, capacidade; custa recursos, US$ e obra | continua sendo a **função**. Não muda |
| Módulos de melhoria | `render/models/upgradeModules.ts` (`modulesFor`) | peças coladas no modelo por nível (fazenda: luz, silo, estufa no nv 4, caixa-d'água no 5; casa: puxadinho e 2º andar) | continuam; passam a ser desenhados no acabamento do estágio |
| Peças de era | `render/models/eraProps.ts` | radar, painel solar, LED e drone por cima do modelo, iguais em toda a nação | continuam como camada de era (tecnologia nacional) |
| Desenvolvimento da cidade (0–1,1) | `shared/sim/zoning.ts` (`CityZoneStats.development`) | serviços (polícia, escola, hospital), empregos, prédios do governo, era e estátua; já aparece no painel | **base da regionalização**: cada cidade tem o seu |
| Cidades | `shared/sim/cities.ts` (`citySeat`) | cada construção pertence ao QG ou prefeitura mais próxima | define a região de cada prédio |
| Lotes privados | `zoning.ts` (`Lot.level` 1–2, `variant`), `ZoneLayers.ts` (`LotLayer`, InstancedMesh) | casas e prédios privados crescem com a demanda, desenhados em lote | ganham estágio por cidade, mantendo o desenho em lote |
| Orçamento por área | `shared/strategic/areas.ts` | Infraestrutura e Educação de 50% a 150% | entra no cálculo (investimento) |
| Tradições do Deserto | `desertStyle.ts`, `desertDress.ts` | modelo próprio por tradição (Golfo / tajique) | cada estágio precisa existir nas duas tradições, sem misturar |
| Cache de modelos | `buildingModel()` (`variants`, chave `tipo|nível|spec`) | geometria mesclada e compartilhada entre prédios iguais | chave ganha o estágio e a variante |
| LOD e qualidade | `BuildingVisuals` (`detail`, `lodDistance`), KGPS/KAICS | peças pequenas somem de longe; qualidade adaptativa | detalhe de fachada vai na camada `detail` |
| Salvamento | `Simulation.saveData` | a entidade inteira vai para o JSON | campo novo na construção é salvo sem migração |

Conclusões da análise:
- **A separação entre aparência e função já existe em parte**: o nível de melhoria é a função, a era é a tecnologia.
  Falta o eixo de **qualidade arquitetônica regional**, que é o que o pedido descreve.
- A fazenda já tem evolução funcional (estufa e irrigação são melhorias de verdade, com efeito na produção). O
  sistema novo não deve inventar outro bônus: a aparência da fazenda moderna vem do estágio, a produtividade continua
  vindo da melhoria.
- A escola **não tem** níveis de melhoria. Ligar a escola à educação com efeito real exige criar melhorias da escola
  (mais conhecimento), o que muda o balanceamento e passa pelo `sim-economia`. Fica como fase separada e opcional.
- O desenvolvimento da cidade hoje só vai ao dono (painel). O estágio de cada prédio, que é visível no modelo, precisa
  ir a todos, como o nível de melhoria já vai.

## 2. Estratégia proposta

### 2.1 Estágio arquitetônico (1–5), calculado pela simulação
Básico, Intermediário, Desenvolvido, Moderno e Avançado. Guardado em cada construção (`Building.arch`) e recalculado
uma vez por dia de jogo para a cidade inteira, numa função pura (`shared/sim/architecture.ts`):

- **desenvolvimento da cidade** (serviços, empregos, governo): o peso maior, e é o que faz duas regiões do mesmo país
  ficarem diferentes;
- **era da nação** como teto tecnológico: Guerra Fria até o estágio 2, Pós-Guerra Fria até 3, Era Digital até 4,
  Futuro Próximo até 5;
- **orçamento de Infraestrutura** (e de Educação, para escola e universidade): acelera ou freia;
- **nível de melhoria do próprio prédio**: um prédio melhorado fica um estágio à frente da média da cidade, no máximo.

Nada sobe pelo tempo. Sem serviços e empregos, a cidade fica no estágio baixo em qualquer era. Para não piscar, o
estágio só sobe depois de alguns dias acima do limite (histerese) e cai só se a cidade perder muito (bombardeio,
abandono). A subida é uma **reforma visível**: andaime por alguns segundos e troca do modelo. Ela não custa nada e não
para o prédio, porque é só aparência.

Vai no snapshot como `arch` (inteiro de 1 a 5, só quando > 1), público como o nível de melhoria. Não muda nenhuma regra:
nenhum efeito lê `arch`.

### 2.2 Modelos por estágio (kit modular, low poly)
Um kit de fachada em `render/models/archKit.ts` monta cada prédio a partir de peças: corpo, telhado, aberturas,
acabamento e terreno. Por estágio:

| Estágio | Materiais e forma |
|---|---|
| 1 Básico | alvenaria simples, telhado de telha, janelas pequenas, cerca de madeira |
| 2 Intermediário | reboco pintado, beiral, varanda, calçada, cerca baixa |
| 3 Desenvolvido | dois pavimentos, garagem, telhado de duas cores, muro com portão |
| 4 Moderno | volumes retos, laje plana, vidro grande, brise, painel solar |
| 5 Avançado | balanço, fachada ventilada, telhado verde, faixa de luz, carregador elétrico |

Tipos da primeira entrega: **casa, residencial, fazenda e escola**, mais os **lotes residenciais** do zoneamento.
Fazenda: galpão de madeira e cerca no 1; armazém e silos no 2–3; estufas, processamento e silos metálicos no 4–5.
Escola: bloco único no 1; pátio e ala administrativa no 2–3; laboratório, biblioteca e quadra no 4–5. Depois,
os demais prédios civis (mercado, hospital, prefeitura, universidade, armazém).

Variedade controlada: cada prédio sorteia, pela própria semente (`seedOf`), uma de 3 ou 4 fachadas, 2 ou 3 telhados e
uma paleta dentro do estágio. A cor da nação continua na camada `accent`. No Deserto, cada estágio tem a sua versão em
cada tradição (Golfo e tajique), seguindo as regras do `desertStyle.ts`.

### 2.3 Personalização pelo jogador
No painel da construção, um cartão "Arquitetura" mostra o estágio, o que falta para o próximo e as opções de
**fachada, telhado e paleta** liberadas até o estágio atual. A escolha vai para o servidor num comando novo
(`set_style`), validado pelo KAC (dono pela conexão, opção existente, liberada no estágio, intervalo mínimo entre
trocas) e guardada em `Building.style`. Não tem efeito em nenhuma regra. Opcional: "aplicar a todas as casas desta
cidade".

### 2.4 Desempenho (KGPS/KAICS)
- Geometria compartilhada por chave `tipo|estágio|fachada|telhado|nível|spec`, criada sob demanda (o que ninguém usa
  não é montado) e com limite de variantes vivas.
- Paleta por cor de vértice dentro das 3 camadas (`body`, `accent`, `glass`): nenhum material novo por prédio.
- Detalhes de fachada (vasos, aparelhos, cercas) na camada `detail`, que já some de longe e no Mobile/Baixo.
- Lotes continuam em InstancedMesh (um por modelo e camada); o estágio entra na chave do modelo.
- Orçamento: até ~6 mil triângulos no estágio 5 do prédio mais rico; medido com um script como o `tris-tropas`.
- Sombra só no corpo principal.

### 2.5 Validação
Testes de regra (estágio por cidade, teto da era, histerese, nada sobe pelo tempo, `arch` no snapshot para todos,
`set_style` recusado nos casos do KAC, salvar e carregar mantendo estilo e estágio); `sim-escala hash` igual (o estágio
não muda regra); testes de modelo (triângulos por estágio, peças apoiadas, tradição sem mistura); bancada visual dos 5
estágios e partida real com duas cidades em níveis diferentes.

## 3. Fases

1. Regra: `architecture.ts`, `Building.arch`, snapshot, histerese, testes.
2. Kit e casa/residencial nos 5 estágios (+ variantes), lotes residenciais.
3. Fazenda e escola nos 5 estágios; versões do Deserto.
4. Reforma visível, cartão "Arquitetura" e personalização (`set_style`, KAC, salvamento).
5. Desempenho, guia, traduções, changelog e documentação.
6. (Opcional, muda balanceamento) melhorias da escola ligadas à educação.

Exige o Railway ao publicar (campo novo na simulação e comando novo).

## 4. Implementado (18/12, 2.3.0)

### Regra (fase 1): `shared/sim/architecture.ts`
- `Building.arch` (1..5) em casa, residencial, fazenda e escola; `Lot.arch` nos lotes residenciais. Recalculado a
  cada avaliação do zoneamento (4 s, `Simulation.updateArchitecture`), com histerese (`archStep`: sobe um estágio
  depois de 4 avaliações pedindo, cai um depois de 15). Prédio novo nasce no estágio da cidade, sem reforma.
- Pontuação (`archParts`): cidade (serviços 0..3, empregos até 100, prédios do governo até 30, estátua), investimento
  do país (`infrastructureIndex`; na escola, `(infra + 2 × capital humano) / 3`) e nível de melhoria do prédio. A era é
  o teto (`archCap`: Guerra Fria 2, Pós-Guerra Fria 3, Era Digital 4, Futuro Próximo 5). Nada sobe com o tempo.
- Nenhuma regra lê o estágio. Confirmado: `npx tsx scripts/sim-escala.ts hash` igual ao da base tirando os campos novos
  do salvamento (`arch`, `archHold`, `archParts`, `style`, `styleTick`); o hash cru muda porque o salvamento leva esses
  campos. Teste "o estágio não muda nenhuma regra" em `shared/test/architecture.test.ts`.
- Snapshot: `arch` e `style` públicos (aparecem no prédio de todos); `archParts` só para o dono. Lotes: 10 números
  por lote (`LOT_STRIDE`; o 10º é o estágio).

### Modelos (fases 2 e 3): `render/models/archKit.ts` e `archBuildings.ts`
- Kit próprio (janela, faixa de vidro, porta, telhados de 4 águas, meia-água, laje com telhado verde, árvores, cerca
  viva, cercas, carro, painéis, ar-condicionado, caixa-d'água, piscina, pergolado, abóbada, varal, horta, poste de
  jardim) sobre o `PartBuilder` de sempre; 4 paletas (`ARCH_PALETTES`).
- Casa, residencial, fazenda e escola em 5 estágios cada (`archModel`), com fachada (3), telhado (3) e paleta (4).
  Triângulos (padrão): casa 690–1.150, residencial 2.200–3.900, fazenda 1.500–2.200, escola 900–2.050.
- Lotes residenciais (`zoneLots.lotModelStaged`): estágio 1 casa básica com quintal de terra; 2 e 3 os modelos de
  sempre; 4 e 5 casa moderna/avançada e prédio de vidro (`archLotHouse`, `archLotApartment`), com o fundo virando
  jardim, deque, piscina e estacionamento arborizado (`archLotBack`). Comércio e indústria não mudam.
- Deserto: a tradição da nação (Golfo ou tajique) vale em todos os estágios; o estilo não se aplica. O estágio 1 puxa
  as cores para a poeira (`dusty`); do 3 em diante entram peças de uso na laje ou, sem laje (tajique), no pátio
  (`desertArchExtras`: caixa-d'água e antena; aquecedor solar e ar-condicionado; placas e floreiras). O residencial
  do Golfo chega a 6,6 mil triângulos no estágio 5 (6,1 mil sem as peças).
- Peças de era: com o estágio 4 ou 5 o prédio já tem painéis próprios e a era não põe outros (`buildEraProps(..., ownSolar)`).

### Reforma, cartão e estilo (fase 4)
- `BuildingVisual.setArch`: subir de estágio liga a reforma (andaime por `ARCH.renovationSeconds` = 6 s, depois o modelo
  novo com o brilho de era); queda e troca de estilo trocam na hora. Prédio lembrado na névoa troca sem reforma.
- Cartão "Arquitetura" no painel do prédio (`CommandPanel.ArchInfo`): estágio em marcadores (os além do teto da era
  apagados), barras de cidade/investimento/melhorias, o que falta e o que mais pesa, e "Estilo" com as opções
  (bloqueadas até o estágio que as libera), "Aplicar à cidade" e Shift+clique para todos os iguais da cidade.
- Comando `set_style` (`buildingIds` até 60, `style {f, r, p}` com exatamente essas chaves inteiras): o servidor confere
  o dono pela conexão, o tipo, a opção liberada no estágio (`archStyleValid`) e o intervalo de 3 s por prédio
  (`ARCH_STYLE_COOLDOWN_TICKS`). Teste de ataque em `server/kac.test.ts` (KAC-02). Estágio e estilo vão no salvamento
  (o `Building` inteiro já ia); teste de salvar e carregar em `architecture.test.ts`.

### Desempenho (fase 5)
- Um modelo por (tipo, estágio, estilo) em cache, compartilhado; lotes continuam em InstancedMesh, agrupados também
  pelo estágio. Todos os modelos abaixo de 6 mil triângulos (teste `src/test/arquitetura.test.ts`), menos o
  residencial do Golfo, citado acima. A reavaliação roda junto com o zoneamento, sem custo novo por tick.

### Escola (fase 6, muda balanceamento)
- A escola ganhou melhorias até o nível 5 (`UPGRADES.school`; o nível 4 pede Ensino Superior): +20% de conhecimento por
  nível (`BuildingEffects.knowledgeMul`, 1,8× no nível 5). O nível da escola também pesa no estágio dela.
- `npx tsx scripts/sim-economia.ts 1,2,3,4,5,6,7 25`: saída idêntica à da base (as 3 falhas de critério já existiam
  antes: armazém cheio, 1ª pesquisa militar e 1ª ofensiva do Normal). A IA pode melhorar a escola (ordem 6 da lista de
  melhorias), mas nessas partidas não chegou a fazê-lo.

