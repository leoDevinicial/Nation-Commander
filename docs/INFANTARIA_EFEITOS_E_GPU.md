# Infantaria articulada, efeitos de imagem e placa de vídeo (06/12, versão 1.8.3)

Pedido do usuário: melhorar o desenho e o movimento dos soldados ("ainda têm cara de slop", armas incluídas), efeitos de
pós-processamento opcionais para gráfico e luz, e descobrir por que o jogo rodava na placa integrada mesmo com uma
GTX 1650 (outros jogadores relataram o mesmo).

## 1. Placa de vídeo

**Causa provável:** o globo do menu (`src/globe/GlobeView.ts`) era o primeiro contexto WebGL da página e pedia
`powerPreference: 'low-power'`. Em notebooks com duas placas, o Chrome/Edge escolhe a GPU pelo primeiro pedido e o
Windows tende a manter o navegador na integrada. A sonda do diagnóstico (`clientDiag.ts`) também abria um contexto
sem preferência.

**O que mudou:**
- Todos os contextos pedem `'high-performance'` (globo, jogo, sonda do diagnóstico, `lib/gpuInfo.ts`).
- `lib/gpuInfo.ts`: `classifyGpu` separa dedicada, integrada, software (SwiftShader, llvmpipe, Microsoft Basic Render) e
  celular pelo nome que o WebGL informa; `gpuLabel` limpa o "ANGLE (...)".
- Configurações → Qualidade gráfica → cartão `GpuCard`: mostra a placa em uso. Na integrada, explica como mandar o
  navegador para a dedicada (Windows → Tela → Elementos gráficos → Alto desempenho; Painel NVIDIA → Configurações do
  programa); sem aceleração de hardware, como ligá-la no Chrome/Edge/Firefox.
- Na partida, um aviso único por sessão quando a placa é integrada ou por software.

O pedido do jogo é só uma preferência: quem decide a placa é o sistema. Por isso o cartão e o aviso.

## 2. Efeitos de imagem (pós-processamento opcional)

Configurações → **Efeitos de imagem**: cada efeito liga e desliga à parte, em qualquer preset. Começa no que o preset
liga (`presetFx`); o que o jogador muda fica em `Settings.imageFx` (só as diferenças; "Voltar ao padrão do preset" limpa).

| Efeito | Custo | Quando vale |
|---|---|---|
| Oclusão de ambiente (GTAO) | pesado | próxima partida |
| Feixes de luz do sol + exposição local | pesado | próxima partida (usa a profundidade da oclusão) |
| Brilho (bloom) | médio | próxima partida |
| Cor cinematográfica, vinheta, nitidez, miniatura | leve | na hora |

- `render/PostFx.ts` monta só os passes ligados. Grupos na ordem em que o KGPS os mantém: acabamento → oclusão →
  feixes → brilho (o nível n liga os n primeiros; o brilho sai primeiro). Sem nada ligado, o jogo desenha direto.
- `render/FinishPass.ts`: um passe só, depois do `OutputPass` (imagem em sRGB), com os quatro efeitos leves:
  curva em S + vivacidade + sombras frias/luz quente, vinheta, nitidez com limite (sem halos) e desfoque em disco de
  16 amostras no alto e na base (miniatura), mais um pontilhado de 1/255 contra faixas.
- `GameRuntime.setImageFx` troca o acabamento durante a partida (o `GameScreen` assina as Configurações).
- Nada disso muda regra, névoa ou resultado: é só imagem.

## 3. Infantaria articulada

`render/models/soldiers.ts`. Cada soldado é montado em quatro peças: tronco (origem no quadril), braços com a arma
(origem no meio dos ombros), coxa e canela com a bota (origem no joelho). Peças iguais são compartilhadas e a unidade
desenha cada uma em lote (`InstancedMesh`, uma instância por soldado).

- **Desenho:** cascos convexos facetados (quadril, tronco mais largo no peito, colete com porta-carregadores),
  capacete em calota com a faixa na cor da nação, mochila com saco de dormir e aba na cor da nação, cantil, joelheira e
  bota. Armas nas proporções reais: fuzil (coronha, culatra, carregador curvo, guarda-mão, mira com lente), metralhadora
  (caixa de munição, camisa do cano, bipé recolhido), lança-rojão no ombro (abertura traseira, protetor de madeira,
  ogiva), carabina com supressor.
- **Funções (kits):** infantaria = 2 fuzileiros + metralhador; antitanque = 2 lança-rojões + municiador com rojões nas
  costas; forças especiais = uniforme escuro, capacete de corte alto com visão noturna; engenheiros = detector de minas,
  sapador (cargas e pá), fita de demarcação; explorador = binóculo, rádio com antena, fuzil pendurado. O espião segue
  com o modelo próprio.
- **Animação (`UnitVisual.poseSquad`):** coxa balança no quadril e a canela dobra no balanço do passo (quase reta no
  apoio); o quadril desce quando as pernas abrem; o tronco inclina na marcha, balança com o passo, respira parado e gira
  até ~50° para o alvo; os braços baixam a arma na marcha sem alvo (o lança-rojão vai apoiado no ombro, para o alto) e
  sobem para mirar; no tiro, cada soldado dá o seu coice com um atraso próprio.
- **Material:** `unitPartMaterial(era)` = o material da tropa na era, com a define `OBJ_INSTANCED`: o desgaste e a poeira
  do chão usam a posição da peça dentro da tropa (matriz da instância). Sem isso, a lama pintava a peça inteira (as
  pernas antigas, também em lote, saíam bege).
- **Orçamento:** infantaria ≈ 2,9 mil triângulos no padrão, 4,5 mil no Ultra e 6,3 mil no Ultra+ (as esferas, cilindros
  e caixas do soldado não usam o arredondamento do kit, que custava centenas de triângulos por peça pequena).
  De 5 a 10 chamadas de desenho por esquadra (era 3), conforme as funções.
- Recruta da reserva (`recruitModel`, desenhado em lote pela camada de cidadãos) usa o mesmo soldado, fundido parado.
  Miniaturas: `stillSoldiers`.

## Testes

- `src/test/gpuInfo.test.ts`: classificação das placas, nomes, `presetFx`/`resolveFx` e leitura do `imageFx` salvo.
- `src/test/unitAnim.test.ts` ("soldados articulados"): o joelho dobra na marcha, a arma baixa e volta na mira, o
  tronco gira para o alvo e os tiros têm atrasos diferentes.
