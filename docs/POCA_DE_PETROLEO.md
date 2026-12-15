# Poça de petróleo das jazidas (2.0.8)

Só visual. Vale para todos os mapas (as jazidas são `map.resourceNodes`). Código em `src/game/render/oilPool.ts`,
ligado em `TerrainFactory.ts` (`buildOil`); teste em `src/test/oleo.test.ts`.

## Os seis pontos pedidos

1. **Material.** `MeshPhysicalMaterial` com verniz (clearcoat) e iridescência, sem textura nem mapa (diretriz low poly).
   Cor, aspereza, verniz, reflexo e arco-íris vêm da espessura (`aThick`): o óleo grosso é quase preto e espelhado; a
   película fina é marrom-escura, fosca e reflete pouco (`specularColor`/`specularF90` reduzidos), com um arco-íris
   fraco cuja espessura de filme varia devagar pelo chão.
2. **Profundidade.** `aThick` vai de 1 (ponto mais fundo) a 0 (fim da película). O ponto mais fundo fica fora do centro
   (o óleo escorreu para um lado) e o menisco é mais alto desse lado.
3. **Geometria.** Anéis polares (`RINGS`) com contorno por semente (`oilOutline`: alongamento de 1,12 a 1,47 e três
   harmônicos), menisco de topo quase plano que cai arredondado na borda e película até `OIL_HALO` (1,2 × raio). Cada
   jazida tem a poça principal e três pocinhas satélites. Todas viram uma malha só (`mergeOilPools`).
4. **Terreno.** Cada vértice é assentado no chão desenhado (`surfaceAt`) e a normal é refeita depois, então a poça
   acompanha declive e irregularidades. A normal usa o menisco achatado (`NORMAL_FLATTEN`): com a parede de verdade
   (3 cm, quase vertical) a borda refletia o céu de lado e virava um anel claro.
5. **Viscosidade.** No pixel, sem malha a mais: ondulação larga de amplitude baixa e períodos de dezenas de segundos,
   só onde o óleo é grosso, e bolhas raras (uma no máximo por casa de 0,6) que incham devagar e somem. Usa
   `windUniforms.uWindTime`, que para com movimento reduzido; no gráfico Baixo o movimento vem desligado
   (`oilPoolMaterial(false)`, outro programa).
6. **Desempenho.** Um material por terreno para todas as poças, uma malha e um desenho. 48 divisões do contorno
   (28 no Baixo). Na bancada (SwiftShader, só relativo) o quadro ficou no mesmo custo da poça antiga.

## Teste visual

A bancada isolada do chão (terreno do Deserto sem o pós-processamento) mostrou antes/depois de perto, de meia distância
e de longe. Ajustes que saíram dela: menisco baixo (`h` 0,028; a primeira versão parecia uma bolha), película acima da
mancha de solo (`base` 0,05; antes serrilhava), e o anel claro na borda (aspereza média na transição: agora a transição
fosco→espelho é curta, de `aThick` 0,2 a 0,34, e a película reflete 10% do normal).
